// Tela "Pista F1 & PID": física + firmware rodando num laço de animação
// (fora do React), canvas desenhado direto, e o React só recebe o placar
// 10× por segundo e os eventos (volta, saída de pista, janela de telemetria).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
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
  const camRef = useRef<Camera>({ cx: 0, cy: 0, zoom: 560, init: false });
  const cfg: TrackConfig = { ...gains, motor, sensorD, onOff, ...opts };
  const cfgRef = useLatest(cfg);
  const uiRef = useRef({ running, simSpeed, cam, showTrail, showGhost });
  uiRef.current = { ...uiRef.current, simSpeed, cam, showTrail, showGhost };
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
        showBanner({ type: ev.isBest ? 'best' : 'lap', text: `Volta ${l.n} · ${fmtLap(l.time)}${ev.isBest ? ' ★ MELHOR VOLTA' : l.valid ? '' : ' · inválida'}` });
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
        showBanner({ type: 'off', text: `FORA DA PISTA${ev.corner ? ` · ${ev.corner}` : ''} · ${fmtNum(ev.v)} m/s` }, 3500);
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

  // Zoom da câmera que segue o robô
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const onWheel = (e: WheelEvent) => {
      if (uiRef.current.cam !== 'follow') return;
      e.preventDefault();
      camRef.current.zoom = clamp(camRef.current.zoom * Math.exp(-e.deltaY * 0.0015), 150, 2000);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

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

      <section className="order-1 lg:order-2 flex-1 flex flex-col min-h-0 min-w-0" aria-label="Pista">
        <div className="flex items-center gap-2 flex-wrap px-3 py-2 border-b border-slate-800 bg-[#0c121e]" role="toolbar" aria-label="Controles da corrida">
          <button onClick={toggleRun} title="Atalho: barra de espaço" className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${running ? 'bg-amber-500 hover:bg-amber-400 text-slate-950' : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'}`}>
            {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {running ? 'Pausar' : hud.t > 0 && !hud.finished ? 'Continuar' : 'Largar'}
          </button>
          <button onClick={() => resetRun(true)} className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1.5 border border-slate-700">
            <RotateCcw className="w-3.5 h-3.5" /> Reiniciar
          </button>
          <div className="flex items-center bg-slate-900 p-0.5 rounded-lg border border-slate-800 text-[11px]" role="radiogroup" aria-label="Velocidade da simulação">
            {SPEEDS.map((s) => (
              <button key={s} role="radio" aria-checked={simSpeed === s} onClick={() => setSimSpeed(s)} className={`px-2 py-1 rounded-md font-mono ${simSpeed === s ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'}`}>{s}×</button>
            ))}
          </div>
          <div className="flex items-center bg-slate-900 p-0.5 rounded-lg border border-slate-800 text-[11px]" role="radiogroup" aria-label="Câmera">
            <button role="radio" aria-checked={cam === 'overview'} onClick={() => setCam('overview')} className={`px-2 py-1 rounded-md ${cam === 'overview' ? 'bg-slate-700 text-white' : 'text-slate-400'}`}>Visão geral</button>
            <button role="radio" aria-checked={cam === 'follow'} onClick={() => setCam('follow')} className={`px-2 py-1 rounded-md ${cam === 'follow' ? 'bg-slate-700 text-white' : 'text-slate-400'}`}>Seguir robô</button>
          </div>
          <label className="flex items-center gap-1 text-[11px] text-slate-400 cursor-pointer"><input type="checkbox" checked={showTrail} onChange={(e) => setShowTrail(e.target.checked)} className="accent-cyan-500" /> Rastro</label>
          <label className="flex items-center gap-1 text-[11px] text-slate-400 cursor-pointer"><input type="checkbox" checked={showGhost} onChange={(e) => setShowGhost(e.target.checked)} className="accent-cyan-500" /> Fantasma da melhor volta</label>
        </div>

        <div ref={wrapRef} className="relative flex-1 min-h-[420px] h-[60vh] lg:h-auto overflow-hidden">
          <canvas ref={canvasRef} className="absolute inset-0 block" role="img" aria-label={`Pista ${T.def.name} com o robô seguidor de linha`} />
          <TrackHud h={hud} running={running} />
          {banner && (
            <div role="status" className={`absolute top-3 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-xl text-sm font-black shadow-2xl border ${banner.type === 'off' ? 'bg-rose-600 border-rose-300 text-white' : banner.type === 'best' ? 'bg-violet-600 border-violet-300 text-white' : 'bg-slate-900 border-slate-600 text-slate-100'}`}>
              {banner.text}
            </div>
          )}
          {!running && hud.t === 0 && (
            <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
              <div className="bg-slate-950/85 border border-slate-700 rounded-2xl px-5 py-4 text-center shadow-2xl max-w-sm">
                <div className="text-amber-400 font-black tracking-wider text-sm">{T.def.name.toUpperCase()}</div>
                <div className="text-slate-300 text-xs mt-1">Ajuste Kp, Ki, Kd e velBase e clique em <b className="text-emerald-300">Largar</b> (ou aperte espaço). O robô lê a fita com os 8 sensores e roda o mesmo PID do firmware: se passar do limite, ele derrapa e sai da pista.</div>
              </div>
            </div>
          )}
        </div>

        <div className="h-44 shrink-0 border-t border-slate-800 bg-[#0a0f1a] flex flex-col md:flex-row min-h-0">
          <div className="flex-1 min-w-0 p-2">
            <canvas ref={chartRef} className="w-full h-full block rounded-lg border border-slate-800" role="img" aria-label="Gráfico de erro e PWM dos últimos 8 segundos" />
          </div>
          <div className="md:w-72 shrink-0 p-2 overflow-y-auto">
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
