// Tela "Pista F1 & PID": física + firmware rodando num laço de animação
// (fora do React), canvas desenhado direto, e o React só recebe o placar
// 10× por segundo e os eventos (volta, saída de pista, janela de telemetria).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize, Minimize, Pause, Play, RotateCcw, Scan, ZoomIn, ZoomOut } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Segmented } from '../../components/ui/Segmented';
import { copyText } from '../../lib/browser';
import { clamp, fmtLap, fmtNum } from '../../lib/format';
import { useEvent, useLatest } from '../../hooks/useLatest';
import { useFlash } from '../../hooks/useFlash';
import { usePersistentState } from '../../hooks/usePersistentState';
import { useGains, useProgress } from '../../state/labState';
import { useSerial } from '../../state/serial';
import { getTrack, isTrackId, type TrackId } from './engine/tracks';
import { TRACK_MOTORS, isMotorId, newRun, trackStep, type GainPreset, type GainSet, type Lap, type MotorId, type RunState, type SimEvent, type StatSummary, type TrackConfig } from './engine/physics';
import {
  COACH_LIMITS, GUIDE_STEPS, coachAdvice, gainsSnippet, guideCheckLap, guideCheckWindow, guidePrepDone, lapScore, oscValue, roundGain,
  type Advice, type CoachAction, type GuideStepId, type OffInfo,
} from './engine/coach';
import { drawChart, drawScene, type Camera } from './render';
import { TrackSettings, type RealismOpts } from './TrackSettings';
import { EMPTY_HUD, LapTable, TrackHud, type HudState } from './TrackHud';
import { CoachPanel, type CoachTab, type GuideState } from './CoachPanel';

interface TrackPrefs {
  trackId: TrackId;
  motor: MotorId;
  sensorD: number;
  brake: number;
  opts: RealismOpts;
  onOff: 'recover' | 'stop';
}
const DEFAULT_PREFS: TrackPrefs = {
  trackId: 'interlagos', motor: 'n20_1000', sensorD: 0.08, brake: 0,
  opts: { noise: false, mismatch: false, dusty: false, estop: false }, onOff: 'recover',
};
const isPrefs = (v: unknown): v is TrackPrefs => {
  if (!v || typeof v !== 'object') return false;
  const p = v as TrackPrefs;
  return isTrackId(p.trackId) && isMotorId(p.motor) && typeof p.sensorD === 'number' && typeof p.brake === 'number'
    && !!p.opts && typeof p.opts === 'object' && (p.onOff === 'recover' || p.onOff === 'stop');
};

type Banner = { type: 'off' | 'best' | 'lap'; text: string };
const SPEEDS = [0.25, 0.5, 1, 2, 4];

export default function TrackView({ active }: { active: boolean }) {
  const { gains: g, setGains } = useGains();
  const { setTrack } = useProgress();
  const serial = useSerial();
  const [prefs, setPrefs] = usePersistentState<TrackPrefs>('track', DEFAULT_PREFS, isPrefs);
  const { trackId, motor, sensorD, brake, opts, onOff } = prefs;
  const gains = useMemo<GainSet>(() => ({ kp: g.kp, ki: g.ki, kd: g.kd, base: g.base, brake }), [g.kp, g.ki, g.kd, g.base, brake]);

  const [running, setRunning] = useState(false);
  const [simSpeed, setSimSpeed] = useState(1);
  const [cam, setCam] = useState<'overview' | 'follow'>('overview');
  const [showTrail, setShowTrail] = useState(true);
  const [showGhost, setShowGhost] = useState(true);
  const [showLabels, setShowLabels] = usePersistentState('track-labels', true, (v): v is boolean => typeof v === 'boolean');
  const [hud, setHud] = useState<HudState>(EMPTY_HUD);
  const [laps, setLaps] = useState<Lap[]>([]);
  const [banner, showBanner, clearBanner] = useFlash<Banner>(2600);
  const [copied, flashCopied] = useFlash<boolean>(1800);
  const [lastOff, setLastOff] = useState<OffInfo | null>(null);
  const [coachTab, setCoachTab] = useState<CoachTab>('live');
  const [held, setHeld] = useState<(Advice & { until: number; offT: number | null }) | null>(null);
  const [live, setLive] = useState<StatSummary | null>(null);
  const [guide, setGuideState] = useState<GuideState>({ on: false, step: 0, kpOsc: null });
  const [cleanLapT, setCleanLapT] = useState(-1);
  const [skidCeil, setSkidCeil] = useState<number | null>(null);

  const T = useMemo(() => getTrack(trackId), [trackId]);
  const M = TRACK_MOTORS[motor];
  const simRef = useRef<RunState | null>(null);
  if (!simRef.current) simRef.current = newRun(T);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const camRef = useRef<Camera>({ cx: 0, cy: 0, zoom: 560, init: false, uz: 1, panX: 0, panY: 0 });
  const sectionRef = useRef<HTMLElement>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const cfg: TrackConfig = { ...gains, motor, sensorD, onOff, ...opts };
  const cfgRef = useLatest(cfg);
  const uiRef = useRef({ running, simSpeed, cam, showTrail, showGhost, showLabels });
  uiRef.current = { ...uiRef.current, simSpeed, cam, showTrail, showGhost, showLabels };
  const guideRef = useRef(guide);
  const lastOffRef = useRef<OffInfo | null>(null);
  const skidCeilRef = useLatest(skidCeil);

  const setGuide = useCallback((next: GuideState) => {
    guideRef.current = next;
    setGuideState(next);
  }, []);
  const setRun = useCallback((r: boolean) => {
    uiRef.current.running = r;
    setRunning(r);
  }, []);
  const patchPrefs = useCallback((patch: Partial<TrackPrefs>) => setPrefs((p) => ({ ...p, ...patch })), [setPrefs]);

  const setGain = useEvent((key: keyof GainSet, v: number) => {
    if (key === 'brake') patchPrefs({ brake: v });
    else setGains({ [key]: v });
  });

  const publishSummary = useEvent(() => {
    const S = simRef.current!;
    setTrack({ track: T.def.name, best: S.best ? S.best.time : null, laps: S.laps.length, offs: S.offs });
  });

  const resetRun = useEvent((msg = true) => {
    simRef.current = newRun(T);
    setRun(false); // o laço não avança um quadro antes do novo render
    setLaps([]);
    clearBanner();
    setLastOff(null);
    lastOffRef.current = null;
    setLive(null);
    setCleanLapT(-1);
    setSkidCeil(null);
    setHud(EMPTY_HUD);
    camRef.current.init = false;
    if (msg) serial.push(`[PISTA] Grid montado: ${T.def.name} · ${fmtNum(T.L, 1)} m · motor ${M.name}.`, 'sys');
  });
  useEffect(() => {
    resetRun(false);
  }, [T, motor, sensorD, resetRun]);
  useEffect(() => {
    if (!active) setRun(false);
  }, [active, setRun]);
  // O teto de aderência só vale para a mesma combinação de freio/motor/piso
  useEffect(() => {
    setSkidCeil(null);
  }, [brake, motor, opts.dusty]);

  // ---------------- Instrutor: aplicar sugestões e avançar o assistente ----------------
  const advanceGuide = useEvent((fromId: GuideStepId, patch: Partial<GuideState> = {}) => {
    const cur = guideRef.current;
    const st = GUIDE_STEPS[cur.step];
    if (!cur.on || !st || st.id !== fromId) return;
    setGuide({ ...cur, ...patch, step: cur.step + 1 });
    serial.push(`[INSTRUTOR] ✔ Passo ${cur.step + 1} concluído: ${st.title}.`, 'sys');
    showBanner({ type: 'best', text: `✔ Passo ${cur.step + 1} concluído: ${st.title}` });
  });
  useEffect(() => {
    if (guide.on && GUIDE_STEPS[guide.step]?.id === 'prep' && guidePrepDone(gains)) advanceGuide('prep');
  }, [gains, guide.on, guide.step, advanceGuide]);

  const applyAction = useEvent((a: CoachAction) => {
    setGain(a.key, a.to);
    setHeld(null);
    serial.push(`[INSTRUTOR] Ajuste aplicado: ${a.label}`, 'sys');
  });
  const applyPreset = useEvent((p: GainPreset) => {
    setGains({ kp: p.kp, ki: p.ki, kd: p.kd, base: p.base });
    patchPrefs({ brake: p.brake });
  });
  const copyGains = useEvent(async () => {
    await copyText(gainsSnippet(gains, T.def.name, M.name));
    serial.push(`[PISTA] Ganhos para o firmware: Kp=${gains.kp} Ki=${gains.ki} Kd=${gains.kd} velBase=${gains.base}${brake ? ` freio=${brake}` : ''}`, 'sys');
    flashCopied(true);
    advanceGuide('copy');
  });

  // ---------------- Eventos do simulador ----------------
  const handleEvents = useEvent((evs: SimEvent[]) => {
    const S = simRef.current!;
    for (const ev of evs) {
      if (ev.type === 'window') {
        setLive(ev.live);
        const cur = guideRef.current;
        const st = cur.on ? GUIDE_STEPS[cur.step] : undefined;
        if (st && guideCheckWindow(st.id, ev.live, cfgRef.current)) advanceGuide(st.id, st.id === 'kp' ? { kpOsc: cfgRef.current.kp } : {});
      } else if (ev.type === 'lap') {
        const l = ev.lap;
        setLaps(S.laps.slice());
        const cur = guideRef.current;
        const st = cur.on ? GUIDE_STEPS[cur.step] : undefined;
        if (st && guideCheckLap(st.id, l)) advanceGuide(st.id, st.id === 'speed' ? { speedLap: l.time } : {});
        if (l.valid) setCleanLapT(S.t);
        const sc = lapScore(l.stats);
        const lapAdv = coachAdvice(l.stats, cfgRef.current, { started: true, off: l.offs ? lastOffRef.current : null, skidCeil: skidCeilRef.current });
        serial.push(`[PISTA] Volta ${l.n}: ${fmtLap(l.time)}${l.valid ? '' : ' (inválida: saiu da pista)'}${ev.isBest ? ' ★ melhor volta' : ''}`, l.valid ? 'rx' : 'sys');
        serial.push(`[INSTRUTOR] Volta ${l.n}: nota ${sc}/100 · ${lapAdv.title}${lapAdv.actions[0] ? ` → ${lapAdv.actions[0].label}` : ''}`, 'sys');
        showBanner({ type: ev.isBest ? 'best' : 'lap', text: `Volta ${l.n} em ${fmtLap(l.time)}${ev.isBest ? ', melhor volta ★' : l.valid ? '' : ' (inválida)'}` });
        publishSummary();
      } else if (ev.type === 'off') {
        const c = cfgRef.current;
        const off: OffInfo = {
          t: ev.t, corner: ev.corner, v: ev.v, skid: ev.skid, reason: ev.reason,
          osc: S.live ? oscValue(S.live) >= COACH_LIMITS.osc[1] : false,
          cfg: { kp: c.kp, ki: c.ki, kd: c.kd, base: c.base, brake: c.brake },
        };
        setLastOff(off);
        lastOffRef.current = off;
        if (ev.skid) setSkidCeil((cur) => Math.min(cur ?? 999, c.base));
        serial.push(`[PISTA] Saiu da pista${ev.corner ? ` em ${ev.corner}` : ''} a ${fmtNum(ev.v)} m/s — ${ev.reason}`, 'sys');
        showBanner({ type: 'off', text: `Fora da pista${ev.corner ? ` em ${ev.corner}` : ''}, a ${fmtNum(ev.v)} m/s` }, 3500);
        publishSummary();
      } else if (ev.type === 'dnf') {
        setRun(false);
        showBanner({ type: 'off', text: 'Corrida encerrada: o robô saiu da pista (modo competição).' }, 3500);
      }
    }
  });

  // ---------------- Laço de simulação + desenho ----------------
  useEffect(() => {
    if (!active) return undefined;
    let raf = 0;
    let last = performance.now();
    let hudAcc = 1;
    const loop = (now: number) => {
      const dtReal = Math.min(0.05, (now - last) / 1000);
      last = now;
      const S = simRef.current!;
      const ui = uiRef.current;
      if (ui.running && !S.finished) trackStep(S, T, cfgRef.current, dtReal * ui.simSpeed);
      if (S.events.length) handleEvents(S.events.splice(0));
      if (canvasRef.current && wrapRef.current) drawScene(canvasRef.current, wrapRef.current, S, T, cfgRef.current, ui, camRef.current);
      if (chartRef.current) drawChart(chartRef.current, S);
      hudAcc += dtReal;
      if (hudAcc > 0.1) {
        hudAcc = 0;
        setHud({
          t: S.t, lap: S.lap + 1, lapT: S.t - S.lapStartT, last: S.laps[S.laps.length - 1] ?? null, best: S.best, bestSplits: S.bestSplits.slice(),
          splits: S.splits.slice(), v: S.v, status: S.status, onLine: S.onLine, skidding: S.skidding, pos: S.pos,
          pwmL: S.pwmL, pwmR: S.pwmR, sensors: S.sensors.slice(), offs: S.offs, lost: S.lostEvents, finished: S.finished,
          progress: clamp((S.dist - S.lapStartDist) / T.L, 0, 1),
        });
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [active, T, cfgRef, handleEvents]);

  // Zoom e arraste no mapa: roda do mouse, pinça (2 dedos) e arrastar.
  // Na visão geral muda o zoom do aluno; seguindo o robô muda a aproximação.
  const zoomAt = useCallback((f: number, px?: number, py?: number) => {
    const cr = camRef.current;
    if (uiRef.current.cam === 'follow') {
      cr.zoom = clamp(cr.zoom * f, 150, 2000);
      return;
    }
    const uz = clamp(cr.uz * f, 1, 8);
    const g = uz / cr.uz;
    const c = cr.last ?? { cx: 0, cy: 0 };
    const x = px ?? c.cx, y = py ?? c.cy;
    cr.panX = x - c.cx - g * (x - c.cx - cr.panX);
    cr.panY = y - c.cy - g * (y - c.cy - cr.panY);
    cr.uz = uz;
    if (uz === 1) { cr.panX = 0; cr.panY = 0; }
  }, []);
  const fitView = useCallback(() => {
    const cr = camRef.current;
    cr.uz = 1; cr.panX = 0; cr.panY = 0;
  }, []);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const rel = (e: { clientX: number; clientY: number }) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = rel(e);
      zoomAt(Math.exp(-e.deltaY * 0.0015), p.x, p.y);
    };
    const pts = new Map<number, { x: number; y: number }>();
    let pinch = 0;
    const onDown = (e: PointerEvent) => {
      el.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, rel(e));
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = Math.hypot(a.x - b.x, a.y - b.y);
      }
    };
    const onMove = (e: PointerEvent) => {
      const prev = pts.get(e.pointerId);
      if (!prev) return;
      const p = rel(e);
      pts.set(e.pointerId, p);
      const cr = camRef.current;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch > 0) zoomAt(d / pinch, (a.x + b.x) / 2, (a.y + b.y) / 2);
        pinch = d;
      } else if (uiRef.current.cam === 'overview' && cr.uz > 1) {
        cr.panX += p.x - prev.x;
        cr.panY += p.y - prev.y;
      }
    };
    const onUp = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = 0;
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    el.addEventListener('dblclick', fitView);
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      el.removeEventListener('dblclick', fitView);
    };
  }, [zoomAt, fitView]);
  // Tela cheia (Fullscreen API) só da área da pista
  useEffect(() => {
    const on = () => setFullscreen(document.fullscreenElement === sectionRef.current);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  const toggleFullscreen = useEvent(() => {
    const el = sectionRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (el.requestFullscreen) void el.requestFullscreen().catch(() => undefined);
  });
  useEffect(() => { fitView(); }, [T, fitView]);

  const toggleRun = useEvent(() => {
    const S = simRef.current!;
    if (S.finished) {
      resetRun(false);
      setRun(true);
      return;
    }
    if (!running && S.t === 0) serial.push(`[PISTA] 🏁 Largada em ${T.def.name}! Kp=${gains.kp} Ki=${gains.ki} Kd=${gains.kd} velBase=${gains.base}${brake ? ` freio=${brake}` : ''}`, 'sys');
    setRun(!running);
  });

  // Atalho: barra de espaço larga/pausa (com a pista visível e fora de campos de texto)
  useEffect(() => {
    if (!active) return undefined;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.code !== 'Space' || ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(el?.tagName ?? '')) return;
      e.preventDefault();
      toggleRun();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, toggleRun]);

  // ---------------- Instrutor ----------------
  const relevantOff = lastOff && lastOff.t > cleanLapT ? lastOff : null;
  const liveAdvice = coachAdvice(live, gains, { started: running || hud.t > 0, off: relevantOff, skidCeil });
  // Segura a sugestão por até 6 s enquanto o mouse/foco está no cartão (dá tempo de clicar)
  const advice = held && held.until > Date.now() && held.offT === (relevantOff?.t ?? null) ? held : liveAdvice;
  const onHold = useEvent((hold: boolean) => {
    if (!hold) setHeld(null);
    else if (liveAdvice.actions.length) setHeld({ ...liveAdvice, until: Date.now() + 6000, offT: relevantOff?.t ?? null });
  });

  const guideStart = useEvent(() => {
    resetRun(false);
    setGuide({ on: true, step: 0, kpOsc: null });
    serial.push('[INSTRUTOR] Assistente de ajuste iniciado.', 'sys');
  });
  const guideStop = useEvent(() => setGuide({ on: false, step: 0, kpOsc: null }));
  const onPrep = useEvent(() => {
    setGains({ kp: 0.02, kd: 0, ki: 0, base: 120 });
    patchPrefs({ brake: 0 });
  });
  const onKpStep = useEvent(() => setGains({ kp: Number(roundGain('kp', gains.kp + 0.01).toFixed(3)) }));
  const onKdStep = useEvent(() => setGains({ kd: Number(roundGain('kd', gains.kd + 0.5).toFixed(2)) }));
  const onSpeedStep = useEvent(() => setGains({ base: Math.min(255, gains.base + 10) }));

  const onTrack = useCallback((id: TrackId) => patchPrefs({ trackId: id }), [patchPrefs]);
  const onMotor = useCallback((m: MotorId) => patchPrefs({ motor: m }), [patchPrefs]);
  const onSensorD = useCallback((v: number) => patchPrefs({ sensorD: v }), [patchPrefs]);
  const onOpt = useEvent((k: keyof RealismOpts, v: boolean) => patchPrefs({ opts: { ...opts, [k]: v } }));
  const onOnOff = useCallback((v: 'recover' | 'stop') => patchPrefs({ onOff: v }), [patchPrefs]);

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0">
      <TrackSettings
        T={T}
        trackId={trackId}
        onTrack={onTrack}
        gains={gains}
        onGain={setGain}
        onPreset={applyPreset}
        copied={!!copied}
        onCopy={copyGains}
        motor={motor}
        onMotor={onMotor}
        sensorD={sensorD}
        onSensorD={onSensorD}
        opts={opts}
        onOpt={onOpt}
        onOff={onOff}
        onOnOff={onOnOff}
      />

      <section ref={sectionRef} className="order-1 lg:order-2 flex-1 flex flex-col min-h-0 min-w-0 bg-asfalto" aria-label="Pista">
        <div className="flex items-center gap-2 flex-wrap px-3 py-2 border-b border-line-soft bg-box" role="toolbar" aria-label="Controles da corrida">
          <Button size="md" variant={running ? 'warn' : 'go'} onClick={toggleRun} title="Atalho: barra de espaço" icon={running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}>
            {running ? 'Pausar' : hud.t > 0 && !hud.finished ? 'Continuar' : 'Largar'}
          </Button>
          <Button size="md" variant="outline" onClick={() => resetRun(true)} icon={<RotateCcw className="w-4 h-4" />}>Reiniciar</Button>
          <Segmented
            label="Velocidade da simulação"
            value={simSpeed}
            onChange={setSimSpeed}
            options={SPEEDS.map((s) => ({ value: s, label: <span className="num text-[14px]">{String(s).replace('.', ',')}×</span> }))}
          />
          <Segmented
            label="Câmera"
            value={cam}
            onChange={setCam}
            options={[{ value: 'overview', label: 'Visão geral' }, { value: 'follow', label: 'Seguir robô' }]}
          />
          <div className="flex items-center gap-1" role="group" aria-label="Zoom do mapa">
            <Button size="icon" variant="outline" onClick={() => zoomAt(1 / 1.3)} title="Afastar (ou role o mouse)" aria-label="Afastar" icon={<ZoomOut className="w-4 h-4" />} />
            <Button size="icon" variant="outline" onClick={() => zoomAt(1.3)} title="Aproximar (ou role o mouse / pinça)" aria-label="Aproximar" icon={<ZoomIn className="w-4 h-4" />} />
            <Button size="icon" variant="outline" onClick={fitView} title="Pista inteira (ou duplo clique no mapa)" aria-label="Mostrar a pista inteira" icon={<Scan className="w-4 h-4" />} />
            <Button size="icon" variant="outline" onClick={toggleFullscreen} title={fullscreen ? 'Sair da tela cheia' : 'Tela cheia'} aria-label={fullscreen ? 'Sair da tela cheia' : 'Tela cheia'} icon={fullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />} />
          </div>
          <div className="flex items-center gap-3 ml-1 text-[13px] text-fog">
            <label className="flex items-center gap-1.5 cursor-pointer hover:text-chalk"><input type="checkbox" checked={showTrail} onChange={(e) => setShowTrail(e.target.checked)} className="w-4 h-4 accent-roxo" /> Rastro</label>
            <label className="flex items-center gap-1.5 cursor-pointer hover:text-chalk"><input type="checkbox" checked={showGhost} onChange={(e) => setShowGhost(e.target.checked)} className="w-4 h-4 accent-roxo" /> Fantasma da melhor volta</label>
            <label className="flex items-center gap-1.5 cursor-pointer hover:text-chalk"><input type="checkbox" checked={showLabels} onChange={(e) => setShowLabels(e.target.checked)} className="w-4 h-4 accent-roxo" /> Nomes das curvas</label>
          </div>
        </div>

        <TrackHud h={hud} running={running} banner={banner} trackName={T.def.name} />
        <div ref={wrapRef} className="relative flex-1 min-h-[360px] h-[62vh] lg:h-auto overflow-hidden bg-poco touch-none cursor-grab active:cursor-grabbing select-none">
          <canvas ref={canvasRef} className="absolute inset-0 block" role="img" aria-label={`Pista ${T.def.name} com o robô seguidor de linha`} />
        </div>

        <div className="h-44 shrink-0 border-t border-line-soft bg-box flex flex-col md:flex-row min-h-0">
          <div className="flex-1 min-w-0 p-2">
            <canvas ref={chartRef} className="w-full h-full block rounded-md ring-1 ring-line-soft" role="img" aria-label="Gráfico de erro e PWM dos últimos 8 segundos" />
          </div>
          <div className="md:w-80 shrink-0 px-3 py-2 overflow-y-auto">
            <LapTable laps={laps} bestN={hud.best?.n ?? null} />
          </div>
        </div>
      </section>

      <CoachPanel
        tab={coachTab}
        onTab={setCoachTab}
        advice={advice}
        onHold={onHold}
        onApply={applyAction}
        live={live}
        lastLap={laps.length ? laps[laps.length - 1] : null}
        guide={guide}
        gains={gains}
        running={running}
        onGuideStart={guideStart}
        onGuideStop={guideStop}
        onPrep={onPrep}
        onKpStep={onKpStep}
        onKdStep={onKdStep}
        onSpeedStep={onSpeedStep}
        onCopy={copyGains}
        onRun={toggleRun}
      />
    </div>
  );
}
