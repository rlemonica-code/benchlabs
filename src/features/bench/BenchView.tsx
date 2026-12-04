// Bancada de Circuitos (editor estilo Tinkercad + simulador elétrico).
// A lógica elétrica vive em ./engine (funções puras e testadas); aqui fica só
// a interação. Camadas pesadas do SVG são memoizadas para a simulação a
// 60 quadros/s redesenhar apenas o que muda (LEDs, motores, corrente).
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as RME, type PointerEvent as RPE } from 'react';
import { TriangleAlert } from 'lucide-react';
import { beep, downloadText } from '../../lib/browser';
import { clamp, fmtNum, fmtV, snap } from '../../lib/format';
import { useEvent, useLatest } from '../../hooks/useLatest';
import { useFlash } from '../../hooks/useFlash';
import { useGains, useLab, useProgress } from '../../state/labState';
import { useSerial } from '../../state/serial';
import { buildNets, evalTasks, lintCircuit, sensorPhysics, solvePower } from './engine/circuit';
import { ALL_PINS, BOARDS, BOOT_MSGS, CAL_TIME, INITIAL_POS, PART_DEFS, PART_ORDER, labTaskGroups, partDef, pinShort } from './engine/parts';
import { simulateFrame } from './engine/simulate';
import { autoRouteWires, autoWireColor, insertWaypoint, pinWorld, roundedPolyline, shadeColor } from './engine/wires';
import type { BoardId, Circuit, JumperKey, PartId, Point, Wire } from './engine/types';
import { BatteryGraphic, DamageMark, L298Graphic, MotorGraphic, NanoGraphic, QreGraphic, RailGraphic } from './PartGraphics';
import { PinLayer, WireLayer, type FlowMap } from './CanvasLayers';
import { BenchSidePanel, type PanelTab } from './BenchSidePanel';
import { BenchToolbar, type Tool } from './BenchToolbar';
import { Multimeter, PartInspector, PinTooltip, WireInspector, meterReading, type MeterState } from './BenchOverlays';
import { sanitizeCircuit, useCircuit } from './useCircuit';

type Drag =
  | { type: 'pan'; sx: number; sy: number; vx: number; vy: number }
  | { type: 'part'; id: PartId; ox: number; oy: number; before: Circuit; moved: boolean }
  | { type: 'wp'; wid: string; idx: number; before: Circuit; moved: boolean }
  | { type: 'tape' };

interface SimClock {
  running: boolean;
  t: number;
  angL: number;
  angR: number;
}
interface View {
  x: number;
  y: number;
  k: number;
}
type Toast = { text: string; type: 'ok' | 'warn' | 'info' };

const PART_TOP = (usb: boolean): Record<PartId, number> => ({ qre: 58, nano: usb ? 104 : 14, l298: 40, motorL: 18, motorR: 18, bat: 14, rail: 6 });
const LABEL_Y = (id: PartId) => (id === 'qre' ? -50 : id === 'l298' ? -30 : PART_DEFS[id].h + 15);

export default function BenchView({ active }: { active: boolean }) {
  const { activeLab, setActiveLab, robotPos, setRobotPos } = useLab();
  const { gains } = useGains();
  const { setBench } = useProgress();
  const serial = useSerial();
  const { circ, canUndo, canRedo, commit, preview, checkpoint, undo, redo } = useCircuit();
  const circRef = useLatest(circ);

  const svgRef = useRef<SVGSVGElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [batOn, setBatOn] = useState(false);
  const [usb, setUsb] = useState(false);
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const viewRef = useLatest(view);
  const fittedRef = useRef(false);
  const [tool, setTool] = useState<Tool>('select');
  const [wireColor, setWireColor] = useState('auto');
  const [drawing, setDrawing] = useState<{ from: string; pts: Point[] } | null>(null);
  const [cursor, setCursor] = useState<Point | null>(null);
  const [selWire, setSelWire] = useState<string | null>(null);
  const [selPart, setSelPart] = useState<PartId | null>(null);
  const [hoverPin, setHoverPin] = useState<string | null>(null);
  const [flashPins, setFlashPins] = useState<string[]>([]);
  const flashTimer = useRef<number | undefined>(undefined);
  const [panelTab, setPanelTab] = useState<PanelTab>('tasks');
  const [toast, showToast] = useFlash<Toast>(3400);
  const [sim, setSim] = useState<SimClock>({ running: false, t: 0, angL: 0, angR: 0 });
  const [meter, setMeter] = useState<MeterState>({ mode: 'V', red: null, black: null, next: 'red' });
  const dragRef = useRef<Drag | null>(null);
  const pressRef = useRef({ down: false, moved: false, x: 0, y: 0 });
  const simRef = useRef({ spL: 0, spR: 0, booted: false, bootT: 0, calDone: false, lastPrint: 0, txAt: -9 });
  const idRef = useRef(1);

  // ---------------- Análise elétrica ----------------
  const nets = useMemo(() => buildNets(circ.wires, circ.jumpers), [circ.wires, circ.jumpers]);
  const board = circ.board;
  const issues = useMemo(() => lintCircuit(nets, circ.jumpers, activeLab, board), [nets, circ.jumpers, activeLab, board]);
  const power = useMemo(() => solvePower(nets, { batOn, usb, jumpers: circ.jumpers, board }), [nets, batOn, usb, circ.jumpers, board]);
  const taskGroups = useMemo(() => evalTasks(nets, circ.jumpers, activeLab, board), [nets, circ.jumpers, activeLab, board]);
  const phys = useMemo(() => sensorPhysics(robotPos), [robotPos]);
  const ft = simRef.current.booted ? sim.t - simRef.current.bootT : 0;
  const frame = sim.running ? simulateFrame({ nets, power, lab: activeLab, ft, robotPos, gains, board }) : null;
  simRef.current.spL = frame ? frame.motors.motorL.rpm : 0;
  simRef.current.spR = frame ? frame.motors.motorR.rpm : 0;

  const allTasks = useMemo(() => taskGroups.flatMap((g) => g.items), [taskGroups]);
  const doneCount = allTasks.filter((t) => t.done).length;
  const errorCount = issues.filter((i) => i.level === 'error').length;
  const warnCount = issues.filter((i) => i.level === 'warn').length;
  const approved = allTasks.length > 0 && doneCount === allTasks.length && errorCount === 0;

  // Diagnóstico de execução muda a cada quadro só no conteúdo; estabiliza por chave
  const runtimeDiag = frame?.diag ?? [];
  const runtimeKey = runtimeDiag.map((d) => `${d.level}:${d.title}`).join('|');
  const runtimeErrorCount = runtimeDiag.filter((d) => d.level === 'error').length;
  const firstRuntimeError = runtimeDiag.find((d) => d.level === 'error')?.title ?? null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const diagnostics = useMemo(() => [...runtimeDiag, ...issues], [runtimeKey, issues]);

  const blinkNets = useMemo(() => {
    const s = new Set<string>();
    for (const i of issues) if (i.blink) for (const p of i.pins) s.add(nets.netOf[p]);
    return s;
  }, [issues, nets]);

  // Mapa de corrente (animação dos fios) — estável enquanto nada muda
  const flowKey = frame
    ? Array.from(new Set(circ.wires.map((w) => nets.netOf[w.a])))
        .map((net) => {
          const lv = frame.netV(net);
          return lv && lv.v > 0.4 ? `${net}=${lv.v > 6 ? 2 : 1}` : '';
        })
        .filter(Boolean)
        .join('|')
    : '';
  const flow = useMemo<FlowMap>(() => {
    const m: FlowMap = {};
    for (const part of flowKey.split('|')) {
      if (!part) continue;
      const [net, lvl] = part.split('=');
      m[net] = lvl === '2' ? 2 : 1;
    }
    return m;
  }, [flowKey]);

  // ---------------- Resumo para as outras telas ----------------
  const summaryKey = `${activeLab}|${allTasks.map((t) => (t.done ? 1 : 0)).join('')}|${errorCount}|${warnCount}|${sim.running}`;
  useEffect(() => {
    setBench({ done: doneCount, total: allTasks.length, errors: errorCount, warns: warnCount, approved, running: sim.running, items: allTasks.map((t) => ({ label: t.label, done: t.done })) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summaryKey, setBench]);

  // ---------------- Relógio da simulação ----------------
  useEffect(() => {
    if (!sim.running) return undefined;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setSim((s) => (s.running ? { ...s, t: s.t + dt, angL: (s.angL + simRef.current.spL * 3 * dt) % 360, angR: (s.angR - simRef.current.spR * 3 * dt) % 360 } : s));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [sim.running]);

  // Ao sair da aba, a simulação pausa (não gasta CPU escondida)
  useEffect(() => {
    if (!active) setSim((s) => (s.running ? { ...s, running: false } : s));
  }, [active]);

  // Trocar de Lab = gravar outro firmware
  const prevLab = useRef(activeLab);
  useEffect(() => {
    if (prevLab.current === activeLab) return;
    prevLab.current = activeLab;
    if (sim.running) {
      simRef.current.booted = false;
      serial.push(`[SIM] Novo firmware gravado no Nano: firmware_lab0${activeLab}.ino`, 'sys');
    }
  }, [activeLab, sim.running, serial]);

  // Mensagens do firmware no Monitor Serial
  useEffect(() => {
    if (!sim.running || !frame) return;
    const s = simRef.current;
    if (frame.nanoOn && !s.booted) {
      Object.assign(s, { booted: true, bootT: sim.t, calDone: false, lastPrint: 0, txAt: sim.t });
      for (const [txt, type] of BOOT_MSGS[activeLab] ?? []) serial.push(txt, type);
    } else if (!frame.nanoOn && s.booted) {
      s.booted = false;
      serial.push('[SIM] O Nano perdeu a alimentação e desligou.', 'sys');
    }
    if (!s.booted) return;
    const t = sim.t - s.bootT;
    if (activeLab === 1 && t >= CAL_TIME) {
      if (!s.calDone) {
        s.calDone = true;
        s.txAt = sim.t;
        serial.push('Calibracao Concluida!');
      }
      if (sim.t - s.lastPrint >= 0.6) {
        s.lastPrint = sim.t;
        s.txAt = sim.t;
        serial.push(`${frame.sensors.list.map((r) => r.v).join('\t')} | Posicao: ${frame.sensors.position}`);
      }
    }
    if ((activeLab === 3 || activeLab === 4) && t >= CAL_TIME && !s.calDone) {
      s.calDone = true;
      serial.push('[SIM] Calibração concluída — seguidor de linha ativo. Mova a fita no piso do QRE-8D.', 'sys');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim.t]);

  const startSim = useEvent(() => {
    simRef.current = { spL: 0, spR: 0, booted: false, bootT: 0, calDone: false, lastPrint: 0, txAt: -9 };
    setSim({ running: true, t: 0, angL: 0, angR: 0 });
    setDrawing(null);
    serial.push(`[SIM] ▶ Simulação iniciada — firmware_lab0${activeLab}.ino gravado no Nano.`, 'sys');
    if (!batOn && !usb) showToast({ text: 'Dica: ligue a chave da bateria ou conecte o USB do Nano para energizar o circuito.', type: 'warn' });
  });
  const stopSim = useEvent(() => {
    setSim((s) => ({ ...s, running: false }));
    serial.push('[SIM] ■ Simulação parada.', 'sys');
  });

  // ---------------- Utilidades ----------------
  const toWorld = (e: { clientX: number; clientY: number }): Point => {
    const r = svgRef.current!.getBoundingClientRect();
    const v = viewRef.current;
    return { x: (e.clientX - r.left - v.x) / v.k, y: (e.clientY - r.top - v.y) / v.k };
  };
  const newWireId = () => `w${Date.now().toString(36)}${idRef.current++}`;
  const capture = (pointerId: number) => {
    try {
      svgRef.current?.setPointerCapture(pointerId);
    } catch {
      /* navegador sem captura de ponteiro */
    }
  };

  const flash = useCallback((pins: string[], ms = 0) => {
    setFlashPins(pins);
    window.clearTimeout(flashTimer.current);
    if (ms) flashTimer.current = window.setTimeout(() => setFlashPins([]), ms);
  }, []);
  useEffect(() => () => window.clearTimeout(flashTimer.current), []);

  // Continuidade: apita quando as pontas estão no mesmo ponto elétrico
  useEffect(() => {
    if (tool !== 'meter' || meter.mode !== 'R' || !meter.red || !meter.black) return;
    if (nets.netOf[meter.red] === nets.netOf[meter.black]) beep();
  }, [meter.red, meter.black, meter.mode, tool, nets]);

  // ---------------- Zoom e enquadramento ----------------
  const fitView = useEvent((): boolean => {
    const el = wrapRef.current;
    if (!el) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 80 || r.height < 80) return false;
    const c = circRef.current;
    const top = PART_TOP(usb);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const id of PART_ORDER) {
      const p = c.pos[id], d = PART_DEFS[id];
      x0 = Math.min(x0, p.x - 12);
      y0 = Math.min(y0, p.y - top[id] - 2);
      x1 = Math.max(x1, p.x + d.w + 12);
      y1 = Math.max(y1, p.y + d.h + 22);
    }
    for (const w of c.wires) for (const p of w.pts) {
      x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
    }
    const pad = 24, padTop = 48, padBottom = 44; // espaço do status (topo) e da barra de dicas (rodapé)
    const k = clamp(Math.min((r.width - pad * 2) / (x1 - x0), (r.height - padTop - padBottom) / (y1 - y0)), 0.3, 1.8);
    setView({ k, x: (r.width - (x1 - x0) * k) / 2 - x0 * k, y: padTop + (r.height - padTop - padBottom - (y1 - y0) * k) / 2 - y0 * k });
    return true;
  });
  const zoomAt = (sx: number, sy: number, f: number) =>
    setView((v) => {
      const k2 = clamp(v.k * f, 0.3, 3);
      const wx = (sx - v.x) / v.k, wy = (sy - v.y) / v.k;
      return { k: k2, x: sx - wx * k2, y: sy - wy * k2 };
    });
  const zoomBy = useEvent((f: number) => {
    const el = wrapRef.current;
    if (el) zoomAt(el.clientWidth / 2, el.clientHeight / 2, f);
  });

  // Enquadra na primeira vez que a bancada fica visível (ela pode montar escondida)
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => {
      if (!fittedRef.current && fitView()) fittedRef.current = true;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fitView]);

  // Roda do mouse = zoom (listener não-passivo para impedir a rolagem da página)
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return undefined;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0015));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // ---------------- Operações com fios ----------------
  const finishWire = (toId: string) => {
    const d = drawing;
    if (!d || toId === d.from) return;
    setDrawing(null);
    setCursor(null);
    const dup = circ.wires.some((w) => (w.a === d.from && w.b === toId) || (w.a === toId && w.b === d.from));
    if (dup) {
      showToast({ text: 'Esses dois pinos já têm um fio entre eles.', type: 'warn' });
      return;
    }
    const color = wireColor === 'auto' ? autoWireColor(d.from, toId) : wireColor;
    const w: Wire = { id: newWireId(), a: d.from, b: toId, color, pts: d.pts };
    commit((c) => ({ ...c, wires: [...c.wires, w] }));
    setSelWire(w.id);
  };
  const mapWire = (id: string, f: (w: Wire) => Wire) => commit((c) => ({ ...c, wires: c.wires.map((w) => (w.id === id ? f(w) : w)) }));
  const deleteWire = useEvent((id: string) => {
    commit((c) => ({ ...c, wires: c.wires.filter((w) => w.id !== id) }));
    setSelWire(null);
  });
  const recolorWire = useEvent((id: string, color: string) => mapWire(id, (w) => ({ ...w, color })));
  const changeBoard = useEvent((b: BoardId) => {
    if (b === board) return;
    commit((c) => ({ ...c, board: b }));
    showToast({ text: `Placa trocada para ${BOARDS[b].name}. As ligações de alimentação mudam: veja as tarefas.`, type: 'info' });
  });
  const toggleJumper = useEvent((k: JumperKey) => {
    const name = k === 'EN5V' ? '5V-EN' : k;
    showToast({ text: `Jumper ${name} ${circ.jumpers[k] ? 'retirado' : 'colocado'}.`, type: 'info' });
    commit((c) => ({ ...c, jumpers: { ...c.jumpers, [k]: !c.jumpers[k] } }));
  });
  const tidyAll = useEvent(() => {
    commit((c) => {
      const routes = autoRouteWires(c.wires, c.pos);
      return { ...c, wires: c.wires.map((w, i) => ({ ...w, pts: routes[i] })) };
    });
    showToast({ text: 'Fios reorganizados em ângulo reto (Ctrl+Z desfaz).', type: 'info' });
  });
  const autoWire = useEvent(() => {
    const pairs: { a: string; b: string }[] = [];
    for (const [, list] of labTaskGroups(activeLab, board)) {
      for (const t of list) {
        if (t.jumper) continue;
        const [a, b] = t.any ? t.any[0] : [t.a!, t.b!];
        if (!pairs.some((w) => (w.a === a && w.b === b) || (w.a === b && w.b === a))) pairs.push({ a, b });
      }
    }
    const routes = autoRouteWires(pairs, circ.pos);
    const wires = pairs.map((p, i) => ({ id: newWireId(), a: p.a, b: p.b, color: autoWireColor(p.a, p.b), pts: routes[i] }));
    commit((c) => ({ ...c, wires, jumpers: { ...c.jumpers, ...(activeLab >= 2 ? { ENA: false, ENB: false } : {}) } }));
    setSelWire(null);
    setDrawing(null);
    showToast({ text: `Gabarito do Lab 0${activeLab} montado: ${wires.length} fios. Agora ligue a bateria e inicie a simulação.`, type: 'ok' });
  });
  const clearWires = useEvent(() => {
    commit((c) => ({ ...c, wires: [] }));
    setSelWire(null);
    setDrawing(null);
    showToast({ text: 'Todos os fios foram retirados (Ctrl+Z desfaz).', type: 'info' });
  });
  const resetLayout = () => {
    commit((c) => ({ ...c, pos: { ...INITIAL_POS } }));
    window.setTimeout(fitView, 30);
  };
  const exportCircuit = useEvent(() => {
    downloadText(`bancada_lab0${activeLab}.json`, JSON.stringify({ app: 'CURUMIM RACING BENCH LABS', version: 2, lab: activeLab, circuit: circ }, null, 2));
  });
  const importCircuit = useEvent(async (file: File) => {
    try {
      const data: unknown = JSON.parse(await file.text());
      const raw = data && typeof data === 'object' && 'circuit' in data ? (data as { circuit: unknown }).circuit : data;
      const next = sanitizeCircuit(raw);
      commit(() => next);
      setSelWire(null);
      setDrawing(null);
      window.setTimeout(fitView, 30);
      showToast({ text: `Montagem "${file.name}" aberta: ${next.wires.length} fios (Ctrl+Z desfaz).`, type: 'ok' });
    } catch {
      showToast({ text: 'Arquivo inválido: escolha um .json exportado pela bancada.', type: 'warn' });
    }
  });

  // ---------------- Eventos de ponteiro (Tinkercad) ----------------
  const addWaypointAt = (e: { clientX: number; clientY: number }) => {
    const w = toWorld(e);
    setDrawing((d) => (d ? { ...d, pts: [...d.pts, { x: snap(w.x), y: snap(w.y) }] } : d));
  };
  const cancelDrawing = () => {
    setDrawing(null);
    setCursor(null);
  };
  const onSvgPointerDown = (e: RPE<SVGSVGElement>) => {
    if (e.button === 2) return;
    if (drawing) {
      addWaypointAt(e);
      return;
    }
    setSelWire(null);
    setSelPart(null);
    dragRef.current = { type: 'pan', sx: e.clientX, sy: e.clientY, vx: viewRef.current.x, vy: viewRef.current.y };
    capture(e.pointerId);
  };
  const onSvgPointerMove = (e: { clientX: number; clientY: number }) => {
    const pr = pressRef.current;
    if (pr.down && !pr.moved && Math.hypot(e.clientX - pr.x, e.clientY - pr.y) > 6) pr.moved = true;
    if (drawing) setCursor(toWorld(e));
    const d = dragRef.current;
    if (!d) return;
    const w = toWorld(e);
    if (d.type === 'pan') {
      setView((v) => ({ ...v, x: d.vx + (e.clientX - d.sx), y: d.vy + (e.clientY - d.sy) }));
    } else if (d.type === 'part') {
      const nx = snap(w.x - d.ox), ny = snap(w.y - d.oy);
      const cur = circRef.current.pos[d.id];
      if (cur.x !== nx || cur.y !== ny) {
        d.moved = true;
        preview((c) => ({ ...c, pos: { ...c.pos, [d.id]: { x: nx, y: ny } } }));
      }
    } else if (d.type === 'wp') {
      d.moved = true;
      preview((c) => ({ ...c, wires: c.wires.map((x) => (x.id !== d.wid ? x : { ...x, pts: x.pts.map((p, i) => (i === d.idx ? { x: snap(w.x), y: snap(w.y) } : p)) })) }));
    } else {
      const lx = w.x - circRef.current.pos.qre.x;
      setRobotPos(clamp(Math.round(((lx - 35) / 50) * 20) * 50, 0, 7000));
    }
  };
  const onSvgPointerUp = () => {
    pressRef.current.down = false;
    const d = dragRef.current;
    dragRef.current = null;
    if (d && (d.type === 'part' || d.type === 'wp') && d.moved) checkpoint(d.before);
  };
  const onPinDown = useEvent((e: RPE<SVGCircleElement>, id: string) => {
    e.stopPropagation();
    if (e.button === 2) return;
    if (tool === 'meter') {
      setMeter((m) => (m.next === 'red' ? { ...m, red: id, next: 'black' } : { ...m, black: id, next: 'red' }));
      return;
    }
    if (drawing) {
      if (id === drawing.from) cancelDrawing();
      else finishWire(id);
      return;
    }
    setSelWire(null);
    setSelPart(null);
    pressRef.current = { down: true, moved: false, x: e.clientX, y: e.clientY };
    setDrawing({ from: id, pts: [] });
    setCursor(pinWorld(id, circ.pos));
  });
  const onPinUp = useEvent((_e: RPE<SVGCircleElement>, id: string) => {
    if (drawing && pressRef.current.down && pressRef.current.moved && id !== drawing.from && drawing.pts.length === 0) finishWire(id);
  });
  const onHover = useCallback((id: string, entering: boolean) => setHoverPin((h) => (entering ? id : h === id ? null : h)), []);
  const onPartPointerDown = (e: RPE<SVGGElement>, id: PartId) => {
    e.stopPropagation();
    if (e.button === 2) return;
    if (drawing) {
      addWaypointAt(e);
      return;
    }
    setSelPart(id);
    setSelWire(null);
    if (tool === 'meter') return;
    const w = toWorld(e);
    const p = circRef.current.pos[id];
    dragRef.current = { type: 'part', id, ox: w.x - p.x, oy: w.y - p.y, before: circRef.current, moved: false };
    capture(e.pointerId);
  };
  const onTapeDown = useEvent((e: RPE<SVGGElement>) => {
    e.stopPropagation();
    if (drawing) {
      addWaypointAt(e);
      return;
    }
    dragRef.current = { type: 'tape' };
    capture(e.pointerId);
    onSvgPointerMove(e);
  });
  const onWireDown = useEvent((e: RPE<SVGGElement>, wid: string) => {
    e.stopPropagation();
    if (drawing) {
      addWaypointAt(e);
      return;
    }
    if (tool === 'meter') return;
    setSelWire(wid);
    setSelPart(null);
  });
  const onWireDouble = useEvent((e: RME<SVGGElement>, wid: string) => {
    e.stopPropagation();
    const w = toWorld(e);
    commit((c) => ({ ...c, wires: c.wires.map((x) => (x.id !== wid ? x : { ...x, pts: insertWaypoint(pinWorld(x.a, c.pos), pinWorld(x.b, c.pos), x.pts, { x: snap(w.x), y: snap(w.y) }) })) }));
  });
  const onWpDown = useEvent((e: RPE<SVGRectElement>, wid: string, idx: number) => {
    e.stopPropagation();
    dragRef.current = { type: 'wp', wid, idx, before: circRef.current, moved: false };
    capture(e.pointerId);
  });
  const onWpDouble = useEvent((e: RME<SVGRectElement>, wid: string, idx: number) => {
    e.stopPropagation();
    mapWire(wid, (x) => ({ ...x, pts: x.pts.filter((_, i) => i !== idx) }));
  });

  // Teclado: Esc, Delete, Ctrl+Z / Ctrl+Y (só com a bancada visível)
  const onKey = useEvent((e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName ?? '';
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
    if (e.key === 'Escape') {
      cancelDrawing();
      setSelWire(null);
      setSelPart(null);
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && selWire) {
      e.preventDefault();
      deleteWire(selWire);
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      redo();
    }
  });
  useEffect(() => {
    if (!active) return undefined;
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, onKey]);

  const doUndo = useEvent(() => {
    undo();
    setSelWire(null);
    setDrawing(null);
  });
  const doRedo = useEvent(() => {
    redo();
    setSelWire(null);
    setDrawing(null);
  });

  // ---------------- Renderização ----------------
  const reading = meterReading(meter, nets, frame, sim.running, board);
  const selWireObj = selWire ? circ.wires.find((w) => w.id === selWire) ?? null : null;
  const txOn = sim.running && sim.t - simRef.current.txAt < 0.09;
  const partTop = PART_TOP(usb);
  const toggleUsb = useCallback(() => setUsb((u) => !u), []);
  const toggleBat = useCallback(() => setBatOn((b) => !b), []);
  const pickTool = useCallback((t: Tool) => {
    setTool(t);
    if (t === 'meter') setDrawing(null);
  }, []);
  const pickColor = useEvent((c: string) => {
    if (selWireObj) {
      if (c !== 'auto') recolorWire(selWireObj.id, c);
    } else setWireColor(c);
  });
  const deleteSelected = useEvent(() => {
    if (selWire) deleteWire(selWire);
  });
  const sidePanelSensors = sim.running && frame && panelTab === 'serial' ? frame.sensors : null;

  const renderPart = (id: PartId) => {
    const def = partDef(id, board);
    switch (id) {
      case 'nano':
        return <NanoGraphic def={def} esp={board === 'esp32'} pwr={!!frame?.leds.nanoPwr} l={!!frame?.leds.nanoL} tx={txOn} usb={usb} onUsb={toggleUsb} />;
      case 'l298':
        return <L298Graphic def={def} jumpers={circ.jumpers} onJumper={toggleJumper} pwr={!!frame?.leds.l298Pwr} />;
      case 'qre':
        return <QreGraphic def={def} robotPos={robotPos} emit={!!frame?.emitOn} phys={frame?.emitOn ? phys : null} onTapeDown={onTapeDown} />;
      case 'bat':
        return <BatteryGraphic def={def} on={batOn} onToggle={toggleBat} />;
      case 'motorL':
      case 'motorR':
        return <MotorGraphic def={def} angle={id === 'motorL' ? sim.angL : sim.angR} rpm={frame ? frame.motors[id].rpm : 0} running={sim.running} />;
      default:
        return <RailGraphic def={def} />;
    }
  };

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0">
      <BenchSidePanel
        board={board}
        onBoard={changeBoard}
        activeLab={activeLab}
        onChangeLab={setActiveLab}
        tab={panelTab}
        onTab={setPanelTab}
        taskGroups={taskGroups}
        doneCount={doneCount}
        totalCount={allTasks.length}
        errorCount={errorCount}
        warnCount={warnCount}
        approved={approved}
        wireCount={circ.wires.length}
        diagnostics={diagnostics}
        hasRuntimeError={runtimeErrorCount > 0}
        running={sim.running}
        sensors={sidePanelSensors}
        robotPos={robotPos}
        setRobotPos={setRobotPos}
        onFlash={flash}
        onAutoWire={autoWire}
        onClearWires={clearWires}
      />

      <section className="order-1 lg:order-2 flex-1 flex flex-col min-h-0 min-w-0" aria-label="Área de montagem">
        <BenchToolbar
          running={sim.running}
          onStart={startSim}
          onStop={stopSim}
          tool={tool}
          onTool={pickTool}
          selectedColor={selWireObj?.color ?? null}
          wireColor={wireColor}
          onPickColor={pickColor}
          canUndo={canUndo}
          canRedo={canRedo}
          hasSelection={!!selWire}
          hasWires={circ.wires.length > 0}
          onUndo={doUndo}
          onRedo={doRedo}
          onDelete={deleteSelected}
          onTidy={tidyAll}
          zoom={view.k}
          onZoom={zoomBy}
          onFit={fitView}
          batOn={batOn}
          usb={usb}
          onBat={toggleBat}
          onUsb={toggleUsb}
          onExport={exportCircuit}
          onImport={importCircuit}
        />

        <div ref={wrapRef} className="relative flex-1 min-h-[480px] h-[68vh] lg:h-auto overflow-hidden">
          <svg
            ref={svgRef}
            className="absolute inset-0 w-full h-full select-none"
            role="application"
            aria-label="Bancada de montagem: clique num pino e depois em outro para ligar um fio"
            style={{ touchAction: 'none', cursor: drawing ? 'crosshair' : tool === 'meter' ? 'help' : 'grab' }}
            onPointerDown={onSvgPointerDown}
            onPointerMove={onSvgPointerMove}
            onPointerUp={onSvgPointerUp}
            onPointerCancel={onSvgPointerUp}
            onContextMenu={(e) => {
              e.preventDefault();
              if (drawing) cancelDrawing();
            }}
          >
            <defs>
              {/* Tapete antiestático da bancada: grade de 10 e marcas em cruz a cada 50 */}
              <pattern id="benchMinor" width="10" height="10" patternUnits="userSpaceOnUse">
                <path d="M 10 0 L 0 0 0 10" fill="none" stroke="#2e3b4a" strokeWidth="0.6" />
              </pattern>
              <pattern id="benchMajor" width="50" height="50" patternUnits="userSpaceOnUse">
                <rect width="50" height="50" fill="url(#benchMinor)" />
                <path d="M 50 0 L 0 0 0 50" fill="none" stroke="#38475a" strokeWidth="0.9" />
                <path d="M -4 0 L 4 0 M 0 -4 L 0 4" stroke="#55657a" strokeWidth="1.1" />
              </pattern>
              <radialGradient id="benchLight" cx="50%" cy="40%" r="75%">
                <stop offset="0%" stopColor="#2b3746" />
                <stop offset="100%" stopColor="#1e2733" />
              </radialGradient>
              <filter id="ledGlow" x="-150%" y="-150%" width="400%" height="400%"><feGaussianBlur stdDeviation="2.4" /></filter>
            </defs>
            <rect width="100%" height="100%" fill="url(#benchLight)" />
            <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
              <rect x={-3000} y={-3000} width={7000} height={7000} fill="url(#benchMajor)" />

              {PART_ORDER.map((id) => {
                const def = partDef(id, board);
                const p = circ.pos[id];
                return (
                  <g key={id} transform={`translate(${p.x} ${p.y})`} onPointerDown={(e) => onPartPointerDown(e, id)} style={{ cursor: tool === 'meter' ? 'default' : 'move' }}>
                    {renderPart(id)}
                    {selPart === id && (
                      <rect x={-8} y={-8 - partTop[id]} width={def.w + 16} height={def.h + 16 + partTop[id]} rx={8} fill="none" stroke="#ffc23d" strokeDasharray="6 4" strokeWidth={1.4} pointerEvents="none" />
                    )}
                    <text x={def.w / 2} y={LABEL_Y(id)} textAnchor="middle" fontSize={10.5} fill="#a6b1be" fontWeight={600} fontFamily="var(--font-display)" pointerEvents="none">{def.name}</text>
                    {sim.running && power.damaged[id] && <DamageMark x={def.w / 2} y={def.h / 2} />}
                  </g>
                );
              })}

              <WireLayer
                wires={circ.wires}
                pos={circ.pos}
                netOf={nets.netOf}
                selWire={selWire}
                blinkNets={blinkNets}
                flow={flow}
                onWireDown={onWireDown}
                onWireDouble={onWireDouble}
                onWpDown={onWpDown}
                onWpDouble={onWpDouble}
              />

              {drawing && cursor && (() => {
                const A = pinWorld(drawing.from, circ.pos);
                const target = hoverPin && hoverPin !== drawing.from ? hoverPin : null;
                const end = target ? pinWorld(target, circ.pos) : cursor;
                const d = roundedPolyline([A, ...drawing.pts, end], 7);
                const col = wireColor === 'auto' ? (target ? autoWireColor(drawing.from, target) : '#e2e8f0') : wireColor;
                return (
                  <g pointerEvents="none">
                    <path d={d} stroke={shadeColor(col)} strokeWidth={5.4} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={0.9} />
                    <path d={d} stroke={col} strokeWidth={3.4} fill="none" strokeDasharray="7 5" strokeLinecap="round" strokeLinejoin="round" />
                    {drawing.pts.map((p, i) => <rect key={i} x={p.x - 3.5} y={p.y - 3.5} width={7} height={7} fill="#fff" stroke="#0f172a" />)}
                    <circle cx={end.x} cy={end.y} r={target ? 6 : 4} fill={col} stroke="#fff" strokeWidth={1.2} />
                  </g>
                );
              })()}

              {flashPins.map((id) => {
                if (!ALL_PINS[id]) return null;
                const P = pinWorld(id, circ.pos);
                return <circle key={`f${id}`} cx={P.x} cy={P.y} r={9} fill="#ffc23d" fillOpacity={0.15} stroke="#ffc23d" strokeWidth={2.4} className="bench-pulse" pointerEvents="none" />;
              })}

              <PinLayer pos={circ.pos} nets={nets} hoverPin={hoverPin} drawingFrom={drawing?.from ?? null} meterMode={tool === 'meter'} onPinDown={onPinDown} onPinUp={onPinUp} onHover={onHover} />

              {tool === 'meter' && ([['red', '#ef4444', '+'], ['black', '#0f172a', 'COM']] as const).map(([k, col, lab]) => {
                const id = meter[k];
                if (!id) return null;
                const P = pinWorld(id, circ.pos);
                const dx = k === 'red' ? -18 : 18;
                return (
                  <g key={k} pointerEvents="none">
                    <path d={`M ${P.x} ${P.y} L ${P.x + dx} ${P.y - 30}`} stroke={col} strokeWidth={4.5} strokeLinecap="round" />
                    <path d={`M ${P.x} ${P.y} L ${P.x + dx} ${P.y - 30}`} stroke="#ffffff" strokeOpacity={0.35} strokeWidth={1} />
                    <circle cx={P.x} cy={P.y} r={4.5} fill={col} stroke="#fff" strokeWidth={1.3} />
                    <text x={P.x + dx} y={P.y - 34} fontSize={8} textAnchor="middle" fill="#fff" fontWeight={900} stroke="#000" strokeWidth={2} paintOrder="stroke">{lab}</text>
                  </g>
                );
              })}
            </g>
          </svg>

          {/* Status da simulação */}
          <div className="absolute top-3 left-3 z-20 flex flex-col gap-1.5 pointer-events-none max-w-[60%]" aria-live="polite">
            <div className={`h-7 px-2.5 rounded-md text-[13px] font-semibold ring-1 w-fit inline-flex items-center gap-2 backdrop-blur ${sim.running ? 'bg-go/15 ring-go/50 text-chalk' : 'bg-poco/85 ring-line text-fog'}`}>
              <span className={`w-2 h-2 rounded-full ${sim.running ? 'bg-go animate-pulse' : 'bg-dim'}`} />
              {sim.running ? <>Simulando <b className="num text-[15px]">{fmtNum(sim.t, 1)} s</b></> : 'Simulação parada'}
              <span className="hidden sm:inline font-mono text-[12px] text-dim">firmware_lab0{activeLab}.ino</span>
            </div>
            {sim.running && frame && (
              <div className="h-7 px-2.5 rounded-md text-[13px] ring-1 bg-poco/85 ring-line text-fog w-fit inline-flex items-center gap-3 backdrop-blur">
                <span>Nano <b className={frame.nanoOn ? 'text-go' : 'text-zebra'}>{frame.nanoOn ? 'ligado' : 'desligado'}</b></span>
                <span>Ponte H <b className={power.l298Vs >= 3 ? 'text-go num text-[15px]' : 'text-dim'}>{power.l298Vs >= 3 ? fmtV(power.l298Vs) : 'sem 12V'}</b></span>
                <span>QRE <b className={power.qreOn ? 'text-go' : 'text-dim'}>{power.qreOn ? 'ok' : 'sem energia'}</b></span>
                {frame.calibrating && frame.nanoOn && <span className="text-sinal">calibrando…</span>}
              </div>
            )}
          </div>

          {sim.running && firstRuntimeError && (
            <div role="alert" className="absolute top-3 left-1/2 -translate-x-1/2 z-20 bg-zebra text-white text-[14px] font-semibold pl-3 pr-4 py-2 rounded-lg shadow-[0_10px_24px_rgb(0_0_0/0.4)] flex items-center gap-2 max-w-[60%]">
              <TriangleAlert className="w-5 h-5 shrink-0" />
              <span>{firstRuntimeError}{runtimeErrorCount > 1 ? ` (+${runtimeErrorCount - 1})` : ''}. Veja a aba Diagnóstico.</span>
            </div>
          )}

          {selWireObj && (
            <WireInspector
              board={board}
              wire={selWireObj}
              onClose={() => setSelWire(null)}
              onColor={(c) => recolorWire(selWireObj.id, c)}
              onRoute={() => mapWire(selWireObj.id, (w) => ({ ...w, pts: autoRouteWires([w], circ.pos)[0] }))}
              onStraighten={() => mapWire(selWireObj.id, (w) => ({ ...w, pts: [] }))}
              onDelete={() => deleteWire(selWireObj.id)}
            />
          )}

          {selPart && !selWireObj && (
            <PartInspector
              part={selPart}
              board={board}
              onClose={() => setSelPart(null)}
              batOn={batOn}
              usb={usb}
              onBat={toggleBat}
              onUsb={toggleUsb}
              jumpers={circ.jumpers}
              onJumper={toggleJumper}
              robotPos={robotPos}
              setRobotPos={setRobotPos}
              motor={(selPart === 'motorL' || selPart === 'motorR') && frame ? frame.motors[selPart] : null}
              onResetLayout={resetLayout}
            />
          )}

          {hoverPin && (() => {
            const P = pinWorld(hoverPin, circ.pos);
            return (
              <PinTooltip
                pinId={hoverPin}
                board={board}
                nets={nets}
                screen={{ x: P.x * view.k + view.x, y: P.y * view.k + view.y }}
                box={{ w: wrapRef.current?.clientWidth ?? 900, h: wrapRef.current?.clientHeight ?? 600 }}
                running={sim.running}
                voltage={frame ? frame.netV(nets.netOf[hoverPin]) : null}
              />
            );
          })()}

          {tool === 'meter' && (
            <Multimeter
              meter={meter}
              reading={reading}
              onMode={(mode) => setMeter((m) => ({ ...m, mode }))}
              onRelease={() => setMeter((m) => ({ ...m, red: null, black: null, next: 'red' }))}
            />
          )}

          {toast && (
            <div role="status" className={`absolute bottom-14 left-1/2 -translate-x-1/2 z-30 px-3.5 py-2 rounded-lg text-[14px] font-semibold shadow-[0_10px_24px_rgb(0_0_0/0.4)] max-w-[80%] text-center ${toast.type === 'ok' ? 'bg-go text-asfalto' : toast.type === 'warn' ? 'bg-sinal text-asfalto' : 'bg-chalk text-asfalto'}`}>
              {toast.text}
            </div>
          )}

          <div className={`absolute bottom-3 left-3 z-10 text-[12.5px] text-fog bg-poco/85 backdrop-blur ring-1 ring-line-soft rounded-md px-2.5 py-1.5 pointer-events-none ${tool === 'meter' ? 'max-w-[calc(100%-320px)]' : 'max-w-[90%]'}`}>
            {drawing ? (
              <span className="text-chalk">Fio saindo de <b className="text-cobre">{pinShort(drawing.from, board)}</b>. Clique no vazio para dobrar, em outro pino para terminar; Esc cancela.</span>
            ) : tool === 'meter' ? (
              'Multímetro: clique num pino para a ponta vermelha e em outro para a preta.'
            ) : (
              'Clique num pino para puxar um fio. Arraste peças e o fundo; roda do mouse dá zoom; Del exclui; Ctrl+Z desfaz.'
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
