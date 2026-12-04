// Tela "Telemetria": o muro dos boxes do carro real. Conecta no carro (ou no
// carro virtual, que usa a física da Pista e a fiação montada na Bancada),
// mostra cronometragem, mapa, gráficos e falhas ao vivo, roda o check de box
// e envia os ganhos PID — os mesmos da tela Pista.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Cable, CircleCheck, CircleX, Plug, PlugZap, RefreshCw, Save, Send, Square, Stethoscope, TriangleAlert, Volume2, VolumeX,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Panel, Progress, Stat } from '../../components/ui/Panel';
import { Segmented } from '../../components/ui/Segmented';
import { cx } from '../../components/ui/cx';
import { RangeField } from '../../components/RangeField';
import { readStorage } from '../../lib/browser';
import { fmtLap, fmtNum } from '../../lib/format';
import { useEvent } from '../../hooks/useLatest';
import { usePersistentState } from '../../hooks/usePersistentState';
import { useGains, useProgress } from '../../state/labState';
import { BENCH_STORAGE_KEY, sanitizeCircuit } from '../bench/useCircuit';
import { TRACK_DEFS, getTrack, isTrackId, type TrackId } from '../track/engine/tracks';
import { WIRE_LABEL, faultsIn, paramCommand, type WireId } from './engine/protocol';
import { PERFECT_HW, hwProblems, wiringFromCircuit, type WiringReport } from './engine/wiring';
import { drawMap, drawTraces } from './render';
import { TRANSPORTS } from './transports';
import type { TransportKind } from './transports/types';
import { FaultTiles, Feed, ForwardQuestion, PwmBars, RadioBanner, SensorStrip, StartLights } from './TelemetryParts';
import { useTelemetry } from './useTelemetry';

type Tab = 'corrida' | 'diagnostico' | 'setup';
interface TelePrefs {
  source: TransportKind;
  wiring: 'bancada' | 'perfeita';
  trackId: TrackId;
  radio: boolean;
  radioLevel: 1 | 2;
  tab: Tab;
}
const DEFAULT_PREFS: TelePrefs = { source: 'sim', wiring: 'bancada', trackId: 'oval', radio: false, radioLevel: 2, tab: 'corrida' };
const isPrefs = (v: unknown): v is TelePrefs => {
  if (!v || typeof v !== 'object') return false;
  const p = v as TelePrefs;
  return ['sim', 'usb', 'ble'].includes(p.source) && (p.wiring === 'bancada' || p.wiring === 'perfeita') && isTrackId(p.trackId)
    && typeof p.radio === 'boolean' && (p.radioLevel === 1 || p.radioLevel === 2) && ['corrida', 'diagnostico', 'setup'].includes(p.tab);
};

const STATUS: Record<string, [string, string]> = {
  off: ['Desconectado', 'bg-raised text-fog'],
  connecting: ['Conectando…', 'bg-sinal text-asfalto'],
  on: ['Conectado', 'bg-go text-asfalto'],
  error: ['Erro', 'bg-zebra text-white'],
};
const MODES = ['Parado', 'Em pista', 'Calibrando', 'Check de box'];
const SHORT_KIND: Record<TransportKind, string> = { sim: 'Sim.', usb: 'USB', ble: 'BLE' };

interface BenchWiring extends WiringReport {
  /** Quantos fios há na montagem (0 = Bancada vazia). */
  wires: number;
}
function readBenchWiring(): BenchWiring {
  const c = sanitizeCircuit(readStorage<unknown>(BENCH_STORAGE_KEY, null));
  return { ...wiringFromCircuit(c), wires: c.wires.length };
}

export default function TelemetryView({ active }: { active: boolean }) {
  const [prefs, setPrefs] = usePersistentState<TelePrefs>('telemetria', DEFAULT_PREFS, isPrefs);
  const patch = useCallback((p: Partial<TelePrefs>) => setPrefs((s) => ({ ...s, ...p })), [setPrefs]);
  const { gains, setGains } = useGains();
  const { setTele } = useProgress();
  const onFaults = useCallback((connected: boolean, faults: number) => setTele({ connected, faults }), [setTele]);
  const tele = useTelemetry(active, onFaults);
  const { ui, refs, simCar } = tele;
  const [bench, setBench] = useState<BenchWiring>(() => readBenchWiring());
  const [blocked, setBlocked] = useState(false);
  const [lights, setLights] = useState(0);
  const lightTimers = useRef<number[]>([]);

  const transportInfo = TRANSPORTS.find((t) => t.kind === prefs.source) ?? TRANSPORTS[0];
  const connected = ui.status === 'on';
  const isSim = ui.kind === 'sim' || (!ui.kind && prefs.source === 'sim');
  const track = useMemo(() => getTrack(prefs.trackId), [prefs.trackId]);
  // Bancada vazia: o carro virtual usa a fiação perfeita até o aluno montar alguma coisa
  const useBench = prefs.wiring === 'bancada' && bench.wires > 0;
  const hw = useBench ? bench.hw : PERFECT_HW;

  // A Bancada pode ter mudado enquanto o aluno estava lá: relê ao voltar para esta aba
  useEffect(() => {
    if (active) setBench(readBenchWiring());
  }, [active]);
  useEffect(() => {
    simCar()?.setHw(hw);
  }, [hw, simCar]);
  const radio = tele.radio;
  useEffect(() => {
    if (radio) {
      radio.enabled = prefs.radio;
      radio.level = prefs.radioLevel;
    }
  }, [prefs.radio, prefs.radioLevel, radio]);

  const sendGains = useEvent(() => {
    tele.send(paramCommand('kp', gains.kp));
    tele.send(paramCommand('ki', gains.ki));
    tele.send(paramCommand('kd', gains.kd));
    tele.send(paramCommand('base', gains.base));
    tele.feed('chalk', `Ganhos enviados: Kp ${fmtNum(gains.kp, 3)} · Ki ${fmtNum(gains.ki, 4)} · Kd ${fmtNum(gains.kd, 2)} · velBase ${gains.base}`);
  });

  const connect = useEvent(async () => {
    if (prefs.source === 'sim' && useBench && !bench.nanoPowered) {
      setBlocked(true);
      return;
    }
    setBlocked(false);
    await tele.connect(prefs.source, { trackId: prefs.trackId, motor: 'n20_600', hw });
    if (prefs.source === 'sim') sendGains(); // o carro virtual usa os mesmos ganhos da Pista
  });

  const stopLights = useCallback(() => {
    lightTimers.current.forEach((t) => window.clearTimeout(t));
    lightTimers.current = [];
    setLights(0);
  }, []);
  const start = useEvent(() => {
    stopLights();
    setLights(1);
    for (let i = 2; i <= 5; i++) lightTimers.current.push(window.setTimeout(() => setLights(i), 500 * (i - 1)));
    lightTimers.current.push(window.setTimeout(() => {
      setLights(6);
      tele.send('start');
      tele.radio?.say({ text: 'Luzes apagadas, vai, vai, vai!', tone: 'info' }, `larg${Date.now()}`);
      lightTimers.current.push(window.setTimeout(() => setLights(0), 450));
    }, 2600 + Math.random() * 700));
  });
  const stop = useEvent(() => {
    stopLights();
    tele.send('stop');
  });
  useEffect(() => () => lightTimers.current.forEach((t) => window.clearTimeout(t)), []);

  // Barra de espaço = PARAR (segurança: funciona de qualquer lugar da aba)
  useEffect(() => {
    if (!active) return undefined;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName ?? '';
      if (e.code !== 'Space' || /INPUT|TEXTAREA|SELECT|BUTTON/.test(tag)) return;
      e.preventDefault();
      if (connected) stop();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, connected, stop]);

  // Desenho: mapa e gráficos no ritmo da tela, fora do React
  const mapRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!active) return undefined;
    let raf = 0;
    const loop = () => {
      const R = refs.current;
      const sim = simCar()?.car ?? null;
      if (mapRef.current && prefs.tab === 'corrida') {
        drawMap(mapRef.current, {
          track: sim ? sim.track : null,
          pose: sim ? sim.pose() : null,
          trail: R.trail,
          ref: R.ref,
          vmax: sim ? sim.motor.vmax : 1,
          emptyText: connected ? 'Largue o carro: a pista se desenha aqui' : 'Conecte o carro para ver o mapa',
        });
      }
      if (chartRef.current && prefs.tab === 'corrida') drawTraces(chartRef.current, R.hist);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [active, connected, prefs.tab, refs, simCar]);

  const f = ui.frame;
  const cfg = ui.config;
  const running = f?.m === 1;
  const checking = f?.m === 3;
  const lapNow = f && f.lc >= 0 ? f.lc / 1000 : null;
  const lastLap = ui.laps[0]?.ms ?? null;
  const delta = lastLap != null && ui.bestMs != null && ui.laps.length > 1 ? lastLap - ui.bestMs : null;
  const speed = refs.current.hist.v.length ? refs.current.hist.v[refs.current.hist.v.length - 1] : 0;
  const battPct = f && f.vb > 1 ? Math.max(0, Math.min(1, (f.vb - 6.6) / (8.4 - 6.6))) : 0;
  const activeFaults = f ? faultsIn(f.f).length : 0;
  const forwardHint = ui.question && isSim ? tele.simCar()?.car?.forwardTruth() : null;
  const benchIssues = hwProblems(bench.hw);

  return (
    <section aria-label="Telemetria do carro" className="flex-1 min-h-0 overflow-y-auto">
      {/* ---------- barra de conexão ---------- */}
      <div className="sticky top-0 z-20 flex items-center gap-2 flex-wrap px-3 py-2 border-b border-line-soft bg-box" role="toolbar" aria-label="Conexão com o carro">
        <Segmented
          label="Como falar com o carro"
          value={prefs.source}
          onChange={(v) => patch({ source: v })}
          options={TRANSPORTS.map((t) => ({ value: t.kind, label: t.label, title: t.title }))}
        />
        {prefs.source === 'sim' && (
          <label className="flex items-center gap-1.5 text-[13px] text-fog">
            Pista
            <select
              value={prefs.trackId}
              onChange={(e) => isTrackId(e.target.value) && patch({ trackId: e.target.value })}
              className="h-8 rounded-md bg-poco ring-1 ring-line-soft px-2 text-chalk text-[13px]"
            >
              {TRACK_DEFS.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </label>
        )}
        {connected ? (
          <Button variant="outline" size="md" onClick={() => void tele.disconnect()} icon={<Plug className="w-4 h-4" />}>Desconectar</Button>
        ) : (
          <Button variant="primary" size="md" onClick={() => void connect()} disabled={ui.status === 'connecting' || !transportInfo.available()} icon={<PlugZap className="w-4 h-4" />}>
            Conectar
          </Button>
        )}
        <span className={cx('rounded px-2 py-0.5 text-[12px] font-bold', STATUS[ui.status][1])} role="status">
          {STATUS[ui.status][0]}{connected && <span className="num font-semibold"> · {ui.hz} Hz</span>}
        </span>
        {!transportInfo.available() && <span className="text-[12px] text-sinal">{transportInfo.unsupported}</span>}
        {blocked && !connected && (
          <span role="alert" className="flex items-center gap-2 text-[13px] text-zebra">
            Na Bancada o Nano está sem energia: o carro não liga.
            <Button variant="outline" size="xs" onClick={() => { patch({ wiring: 'perfeita' }); setBlocked(false); }}>Usar fiação perfeita</Button>
            <Button variant="cobre" size="xs" onClick={() => { window.location.hash = 'bancada'; }}>Abrir a Bancada</Button>
          </span>
        )}
        {!connected && transportInfo.available() && prefs.source !== 'sim' && ui.status !== 'connecting' && (
          <span className="text-[12px] text-dim">
            {prefs.source === 'usb' ? 'Ligue o carro no cabo USB e escolha a porta dele.' : 'Ligue o carro e escolha “CurumimRacing” na lista.'}
          </span>
        )}
        {ui.status === 'connecting' && ui.detail && <span className="text-[12px] text-sinal">{ui.detail}</span>}
        {ui.status === 'error' && ui.detail && <span role="alert" className="text-[12px] text-zebra">{ui.detail}</span>}
        {connected && isSim && (
          <span className="text-[12px] text-dim">{useBench ? 'fiação da Bancada' : 'fiação perfeita'}</span>
        )}
        <div className="ml-auto flex items-center gap-2">
          <Button
            variant={prefs.radio ? 'roxo' : 'ghost'}
            size="md"
            onClick={() => {
              const on = !prefs.radio;
              patch({ radio: on });
              if (tele.radio) {
                tele.radio.enabled = on;
                if (on) tele.radio.say({ text: 'Rádio ligado. Estamos te ouvindo.', tone: 'info' }, `on${Date.now()}`);
                else tele.radio.stop();
              }
            }}
            aria-pressed={prefs.radio}
            title="Rádio da equipe: o engenheiro fala os alertas em voz alta"
            icon={prefs.radio ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          >
            Rádio
          </Button>
          <Button variant="go" size="md" onClick={start} disabled={!connected || running || checking}>▶ Largar</Button>
          <Button variant="stop" size="md" onClick={stop} disabled={!connected} title="Atalho: barra de espaço" icon={<Square className="w-4 h-4" />}>Parar</Button>
        </div>
      </div>

      <div className="p-3 sm:p-4 space-y-3 max-w-[1600px] mx-auto">
        <Segmented
          label="Seções da telemetria"
          variant="tabs"
          tone="go"
          value={prefs.tab}
          onChange={(v) => patch({ tab: v })}
          controls="tele-panel"
          options={[
            { value: 'corrida', label: 'Corrida' },
            { value: 'diagnostico', label: 'Diagnóstico', badge: activeFaults > 0 ? <span className="num ml-1 min-w-5 h-5 px-1 rounded-full bg-zebra text-white text-[11px] grid place-items-center">{activeFaults}</span> : undefined },
            { value: 'setup', label: 'Setup' },
          ]}
        />

        <div id="tele-panel" role="tabpanel">
          {/* ======================= CORRIDA ======================= */}
          {prefs.tab === 'corrida' && (
            <div className="grid gap-3 lg:grid-cols-12">
              <Panel title="Cronometragem" className="lg:col-span-4" actions={<span className="num text-[13px] text-dim">volta {(f?.lp ?? 0) + (f && f.lc >= 0 ? 1 : 0)}</span>}>
                <div className="num text-[48px] font-bold leading-none text-chalk" aria-label="Volta atual">{fmtLap(lapNow)}</div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <Stat label="Última" value={fmtLap(lastLap != null ? lastLap / 1000 : null)} />
                  <Stat label="Melhor" tone="text-roxo" value={fmtLap(ui.bestMs != null ? ui.bestMs / 1000 : null)} />
                  <Stat label="Delta" tone={delta == null ? 'text-dim' : delta <= 0 ? 'text-roxo' : 'text-zebra'} value={delta == null ? '—' : `${delta > 0 ? '+' : '−'}${fmtNum(Math.abs(delta) / 1000, 3)}`} />
                </div>
                {ui.laps.length ? (
                  <table className="mt-3 w-full text-[14px]">
                    <caption className="sr-only">Voltas</caption>
                    <tbody className="divide-y divide-line-soft">
                      {ui.laps.map((l) => (
                        <tr key={l.n}>
                          <td className="py-1 text-dim">V{l.n}</td>
                          <td className={cx('num py-1 text-right', l.ms === ui.bestMs ? 'text-roxo font-bold' : 'text-chalk')}>{fmtLap(l.ms / 1000)}</td>
                          <td className="num py-1 text-right text-dim">{l.ms === ui.bestMs ? 'melhor' : `+${fmtNum((l.ms - (ui.bestMs ?? l.ms)) / 1000, 3)}`}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="mt-3 text-[13px] text-dim">A volta conta quando o carro cruza a faixa preta transversal da pista.</p>
                )}
              </Panel>

              <Panel title="Mapa da pista" className="lg:col-span-5" actions={<span className="text-[12px] text-dim">{isSim ? track.def.name : 'odometria estimada'}</span>} bodyClassName="px-4 pb-4">
                <div className="relative h-72">
                  <canvas ref={mapRef} className="absolute inset-0 w-full h-full" role="img" aria-label="Mapa da pista com a posição do carro" />
                </div>
              </Panel>

              <Panel title="Carro" className="lg:col-span-3" actions={<span className="text-[12px] text-dim">{f ? MODES[f.m] : '—'}</span>}>
                <div className="flex items-baseline gap-1">
                  <span className="num text-[48px] font-bold leading-none text-chalk">{fmtNum(speed, 2)}</span>
                  <span className="text-fog font-semibold">m/s</span>
                </div>
                <div className="mt-3 flex items-end gap-4">
                  <PwmBars pl={f?.pl ?? 0} pr={f?.pr ?? 0} />
                  <div className="flex-1 grid gap-2">
                    <Stat label="Correção do PID" value={fmtNum(f?.u ?? 0, 0)} tone="text-roxo" />
                    <Stat label="Erro" value={f?.e ?? 0} />
                  </div>
                </div>
              </Panel>

              <Panel title="Telemetria" className="lg:col-span-8" actions={<span className="text-[12px] text-dim">últimos 10 s</span>}>
                <div className="relative h-80">
                  <canvas ref={chartRef} className="absolute inset-0 w-full h-full rounded-md ring-1 ring-line-soft" role="img" aria-label="Gráficos de velocidade, PWM, erro e PID dos últimos 10 segundos" />
                </div>
              </Panel>

              <Panel title="Race control" className="lg:col-span-4" actions={<span className="text-[12px] text-dim">zebra = agora · âmbar = já ocorreu</span>}>
                <FaultTiles f={f?.f ?? 0} fh={f?.fh ?? 0} compact />
                <div className="mt-3"><Feed items={ui.feed} /></div>
              </Panel>

              <Panel title="Linha · sensor QRE-8D" className="lg:col-span-6" actions={<span className="text-[12px] text-dim">S1 à esquerda</span>}>
                <SensorStrip frame={f} invS={!!cfg?.invS} />
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <Stat label="Posição (0–7000)" value={f ? Math.round(f.pos) : '—'} />
                  <Stat label="Canais na linha" value={f ? [0, 1, 2, 3, 4, 5, 6, 7].filter((i) => (f.s >> i) & 1).length : '—'} />
                  <Stat label="Pior laço" value={f ? `${f.lm} µs` : '—'} tone={f && f.lm > 4000 ? 'text-zebra' : 'text-chalk'} />
                </div>
              </Panel>

              <Panel title="Sistema" className="lg:col-span-6" actions={<span className="text-[12px] text-dim">{cfg?.reset ? `último reset: ${cfg.reset}` : ''}</span>}>
                <div className="flex items-baseline justify-between">
                  <span className="num text-[30px] font-bold text-chalk">{f && f.vb > 1 ? `${fmtNum(f.vb, 2)} V` : '—'}</span>
                  <span className="text-[13px] text-fog">{f && f.vb > 1 ? `${Math.round(battPct * 100)}% de carga` : 'sem leitura da bateria'}</span>
                </div>
                <Progress value={battPct * 100} max={100} label="Carga da bateria" tone={battPct > 0.4 ? 'bg-go' : battPct > 0.15 ? 'bg-sinal' : 'bg-zebra'} className="mt-2 h-2" />
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <Stat label="Laço de controle" value={f ? `${f.lu} µs` : '—'} />
                  <Stat label="Pacotes por segundo" value={connected ? ui.hz : '—'} />
                  <Stat label="Conexão" value={ui.kind ? SHORT_KIND[ui.kind] : '—'} />
                </div>
              </Panel>
            </div>
          )}

          {/* ======================= DIAGNÓSTICO ======================= */}
          {prefs.tab === 'diagnostico' && (
            <div className="grid gap-3 lg:grid-cols-12">
              <Panel title="Check de box" icon={<Stethoscope className="w-4 h-4 text-sinal" />} className="lg:col-span-7" actions={<span className="text-[12px] text-dim">carro parado sobre a linha</span>}>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="warn" size="md" disabled={!connected || running || checking} onClick={() => tele.send('check')} icon={<Stethoscope className="w-4 h-4" />}>
                    {checking ? 'Testando… não toque no carro' : 'Rodar check de box'}
                  </Button>
                  <Button variant="cobre" size="md" onClick={() => { window.location.hash = 'bancada'; }} icon={<Cable className="w-4 h-4" />}>Ver na Bancada</Button>
                </div>
                <Progress value={checking ? Math.max(0, f?.dp ?? 0) : ui.diag ? 100 : 0} max={100} label="Progresso do check de box" tone="bg-sinal" className="mt-3 h-2" />
                {ui.diag ? (
                  <ul className="mt-3 divide-y divide-line-soft">
                    {ui.diag.items.map((it, i) => (
                      <li key={i} className="flex gap-2.5 py-2 text-[14px]">
                        {it.level === 2 ? <CircleX className="w-5 h-5 shrink-0 text-zebra" aria-label="Falha" />
                          : it.level === 1 ? <TriangleAlert className="w-5 h-5 shrink-0 text-sinal" aria-label="Aviso" />
                            : <CircleCheck className="w-5 h-5 shrink-0 text-go" aria-label="Ok" />}
                        <div className="min-w-0">
                          <p className="text-chalk">{it.text}</p>
                          {it.wires.length > 0 && (
                            <p className="mt-1 flex flex-wrap gap-1">
                              {it.wires.map((w) => <WireChip key={w} id={w} />)}
                            </p>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-[14px] text-fog">
                    Testa cada canal do sensor (fio solto, VCC/GND, mau contato) e cada motor nos dois sentidos. Cada problema aponta o fio
                    pelo nome do pino, o mesmo da Bancada. Motores com polaridade invertida são corrigidos no software.
                  </p>
                )}
                {ui.diag?.correction && <p className="mt-3 text-[13px] text-go">Correção aplicada: {ui.diag.correction}.</p>}
              </Panel>

              <Panel title="Fiação" icon={<Cable className="w-4 h-4 text-cobre" />} className="lg:col-span-5">
                {prefs.source === 'sim' ? (
                  <>
                    <Segmented
                      label="Fiação do carro virtual"
                      tone="cobre"
                      value={prefs.wiring}
                      onChange={(v) => patch({ wiring: v })}
                      options={[{ value: 'bancada', label: 'Montagem da Bancada' }, { value: 'perfeita', label: 'Fiação perfeita' }]}
                    />
                    {prefs.wiring === 'bancada' && bench.wires === 0 ? (
                      <div className="mt-3 space-y-2 text-[14px]">
                        <p className="text-fog">A Bancada está vazia, então o carro virtual está com a fiação perfeita. Monte o circuito do Lab 04 na Bancada (ou use “Montar gabarito”) e erre um fio de propósito para ver o check de box apontar qual foi.</p>
                        <Button variant="cobre" size="sm" onClick={() => { window.location.hash = 'bancada'; }} icon={<Cable className="w-3.5 h-3.5" />}>Abrir a Bancada</Button>
                      </div>
                    ) : prefs.wiring === 'bancada' ? (
                      <div className="mt-3 space-y-2 text-[14px]">
                        <p className="text-fog">O carro virtual usa os fios que você ligou na Bancada (pinagem do Lab 04). Um fio esquecido lá é um fio solto aqui.</p>
                        {!bench.nanoPowered && <p className="text-zebra">O Nano está sem energia na montagem: o carro não liga.</p>}
                        {benchIssues.length ? (
                          <p className="text-sinal">Na montagem: {benchIssues.join(', ')}.</p>
                        ) : (
                          bench.nanoPowered && <p className="text-go">A montagem da Bancada está completa.</p>
                        )}
                        {bench.hw.loose.size > 0 && (
                          <p className="flex flex-wrap gap-1">{[...bench.hw.loose].map((w) => <WireChip key={w} id={w} />)}</p>
                        )}
                        {bench.notes.map((n) => <p key={n} className="text-[13px] text-fog">• {n}</p>)}
                        <Button variant="outline" size="sm" onClick={() => setBench(readBenchWiring())} icon={<RefreshCw className="w-3.5 h-3.5" />}>Ler a Bancada de novo</Button>
                      </div>
                    ) : (
                      <p className="mt-3 text-[14px] text-fog">Todos os fios no lugar certo: bom para treinar o PID sem se preocupar com a montagem.</p>
                    )}
                  </>
                ) : (
                  <div className="space-y-2 text-[14px] text-fog">
                    <p>Carro real: o check de box descobre a fiação medindo o próprio carro, com a mesma pinagem da Bancada (Lab 04).</p>
                    <p className="text-[13px]">No <span className="text-chalk">Nano ESP32</span> (3,3 V) o QRE-8D vai no <span className="font-mono text-chalk">3V3</span> e o Nano é alimentado por <span className="font-mono text-chalk">BAT+ → VIN</span>, não pelo 5V da L298N.</p>
                  </div>
                )}
                <p className="mt-4 text-[12px] font-bold text-dim">CORREÇÕES SALVAS NO CARRO</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5 text-[12px] font-semibold">
                  {cfg ? (
                    <>
                      <Flag on={cfg.invE}>Motor esq invertido</Flag>
                      <Flag on={cfg.invD}>Motor dir invertido</Flag>
                      <Flag on={cfg.invS}>Sensor invertido</Flag>
                      <span className="rounded bg-poco px-2 py-1 text-fog ring-1 ring-line-soft">Zona morta: esq {cfg.zmE} · dir {cfg.zmD}</span>
                    </>
                  ) : <span className="text-dim">Conecte o carro para ver.</span>}
                </div>
              </Panel>

              <Panel title="Falhas agora" className="lg:col-span-12" actions={<span className="text-[12px] text-dim">monitor contínuo, também durante a corrida</span>}>
                <FaultTiles f={f?.f ?? 0} fh={f?.fh ?? 0} />
              </Panel>
            </div>
          )}

          {/* ======================= SETUP ======================= */}
          {prefs.tab === 'setup' && (
            <div className="grid gap-3 lg:grid-cols-12">
              <Panel title="Controle (PID)" className="lg:col-span-6" actions={<span className="text-[12px] text-dim">os mesmos ganhos da Pista</span>}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <RangeField label="Kp" value={gains.kp} min={0} max={0.3} step={0.005} onChange={(v) => setGains({ kp: v })} format={(v) => fmtNum(v, 3)} />
                  <RangeField label="Ki" value={gains.ki} min={0} max={0.002} step={0.0001} onChange={(v) => setGains({ ki: v })} format={(v) => fmtNum(v, 4)} />
                  <RangeField label="Kd" value={gains.kd} min={0} max={6} step={0.05} onChange={(v) => setGains({ kd: v })} format={(v) => fmtNum(v, 2)} />
                  <RangeField label="velBase" value={gains.base} min={0} max={255} step={5} onChange={(v) => setGains({ base: v })} />
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button variant="primary" size="md" disabled={!connected} onClick={sendGains} icon={<Send className="w-4 h-4" />}>Enviar para o carro</Button>
                  <Button variant="outline" size="md" disabled={!connected} onClick={() => { sendGains(); tele.send('save'); }} icon={<Save className="w-4 h-4" />}>Enviar e salvar</Button>
                  {cfg && (
                    <Button variant="ghost" size="md" onClick={() => setGains({ kp: cfg.kp, ki: cfg.ki, kd: cfg.kd, base: cfg.base })}>Trazer do carro</Button>
                  )}
                </div>
                {cfg && (
                  <p className="mt-3 text-[13px] text-fog">
                    No carro agora: Kp <span className="num text-chalk">{fmtNum(cfg.kp, 3)}</span> · Ki <span className="num text-chalk">{fmtNum(cfg.ki, 4)}</span> ·
                    Kd <span className="num text-chalk">{fmtNum(cfg.kd, 2)}</span> · velBase <span className="num text-chalk">{cfg.base}</span>
                  </p>
                )}
              </Panel>

              <Panel title="Carro e equipe" className="lg:col-span-6">
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="md" disabled={!connected || running} onClick={() => tele.send('calib')}>Calibrar sensor</Button>
                  <Button variant="outline" size="md" disabled={!connected} onClick={() => tele.send('clear')}>Limpar falhas</Button>
                </div>
                <label className="mt-4 flex items-center gap-2 text-[14px] text-chalk cursor-pointer">
                  <input
                    type="checkbox"
                    className="w-4 h-4 accent-zebra"
                    checked={cfg?.failsafe ?? true}
                    disabled={!connected}
                    onChange={(e) => tele.send(paramCommand('failsafe', e.target.checked))}
                  />
                  Parar o carro se perder o link com o painel
                </label>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <span className="text-[13px] text-fog">Rádio da equipe fala</span>
                  <Segmented
                    label="O que o rádio fala"
                    tone="roxo"
                    value={prefs.radioLevel}
                    onChange={(v) => patch({ radioLevel: v })}
                    options={[{ value: 2, label: 'erros, voltas e eventos' }, { value: 1, label: 'só erros' }]}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (!prefs.radio) patch({ radio: true });
                      if (tele.radio) {
                        tele.radio.enabled = true;
                        tele.radio.say({ text: 'Box, box! Teste de rádio, um, dois, três.', tone: 'crit' }, `t${Date.now()}`);
                      }
                    }}
                  >
                    Testar rádio
                  </Button>
                </div>
                <p className="mt-4 text-[13px] text-fog">
                  Protocolo, pinagem e firmware do carro real: <span className="font-mono text-[12px] text-chalk">docs/TELEMETRIA.md</span> e{' '}
                  <span className="font-mono text-[12px] text-chalk">firmware/telemetria</span> no repositório.
                </p>
              </Panel>
            </div>
          )}
        </div>
      </div>

      {lights > 0 && <StartLights step={lights} onAbort={stopLights} />}
      {ui.question && (
        <ForwardQuestion
          hint={forwardHint == null ? null : `No simulador, o carro andou para ${forwardHint ? 'a FRENTE' : 'TRÁS'}.`}
          onAnswer={tele.answer}
        />
      )}
      <RadioBanner msg={ui.radio} />
    </section>
  );
}

function WireChip({ id }: { id: WireId }) {
  return (
    <span className="rounded bg-poco px-1.5 py-0.5 font-mono text-[12px] text-cobre ring-1 ring-cobre/40" title={WIRE_LABEL[id]}>
      {WIRE_LABEL[id]}
    </span>
  );
}

function Flag({ on, children }: { on: boolean; children: string }) {
  return (
    <span className={cx('rounded px-2 py-1 ring-1', on ? 'bg-sinal/10 text-sinal ring-sinal/40' : 'bg-poco text-fog ring-line-soft')}>
      {children}: {on ? 'sim' : 'não'}
    </span>
  );
}
