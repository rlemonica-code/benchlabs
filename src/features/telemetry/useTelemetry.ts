// Estado da telemetria: conexão, mensagens do carro, voltas, falhas e rádio.
// Os dados quentes (gráficos, mapa) ficam em refs e são desenhados no canvas;
// o React só re-renderiza 10× por segundo (ou na hora, para eventos).
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLatest } from '../../hooks/useLatest';
import {
  FAULTS, HEARTBEAT_MS, parseMessage,
  type DiagReport, type TeleConfig, type TeleFrame,
} from './engine/protocol';
import type { CarPose } from './engine/virtualCar';
import { TeamRadio, speakSeconds, type RadioMessage } from './radio';
import { TRACE_LEN, type Pt, type TraceHistory } from './render';
import { BleTransport } from './transports/ble';
import { SimTransport, type SimOptions } from './transports/simulator';
import { UsbTransport } from './transports/usb';
import type { LinkStatus, Transport, TransportHandlers, TransportKind } from './transports/types';

export type FeedTone = 'go' | 'zebra' | 'sinal' | 'roxo' | 'chalk' | 'fog';
export interface FeedItem { id: number; time: string; tone: FeedTone; text: string }
export interface LapRow { n: number; ms: number }

export interface TelemetryUi {
  status: LinkStatus;
  detail: string;
  kind: TransportKind | null;
  hz: number;
  frame: TeleFrame | null;
  config: TeleConfig | null;
  diag: DiagReport | null;
  laps: LapRow[];
  bestMs: number | null;
  feed: FeedItem[];
  question: boolean;
  radio: RadioMessage | null;
}

const EMPTY: TelemetryUi = {
  status: 'off', detail: '', kind: null, hz: 0, frame: null, config: null, diag: null,
  laps: [], bestMs: null, feed: [], question: false, radio: null,
};

/** Cria o transporte de cada tipo (USB e Bluetooth entram aqui). */
export type TransportFactory = (kind: TransportKind, h: TransportHandlers, sim: SimOptions) => Transport | null;
const defaultFactory: TransportFactory = (kind, h, sim) =>
  kind === 'sim' ? new SimTransport(sim, h) : kind === 'usb' ? new UsbTransport(h) : new BleTransport(h);

export interface TelemetryRefs {
  hist: TraceHistory;
  trail: Pt[];
  ref: Pt[] | null;
}

export function useTelemetry(active: boolean, onFaults: (connected: boolean, faults: number) => void, factory: TransportFactory = defaultFactory) {
  const store = useRef<TelemetryUi>({ ...EMPTY });
  const [ui, setUi] = useState<TelemetryUi>(EMPTY);
  const refs = useRef<TelemetryRefs>({ hist: { e: [], u: [], pl: [], pr: [], v: [] }, trail: [], ref: null });
  const transport = useRef<Transport | null>(null);
  const counters = useRef({ pk: 0, prevF: 0, prevLp: -1, prevLc: -1, prevM: -1, feedId: 1, lastT: 0 });
  const onFaultsRef = useLatest(onFaults);
  const dirty = useRef(false);

  const publish = useCallback(() => {
    dirty.current = false;
    setUi({ ...store.current });
  }, []);

  const radio = useRef<TeamRadio | null>(null);
  radio.current ??= new TeamRadio((m) => {
    store.current.radio = m;
    publish();
  });

  const feed = useCallback((tone: FeedTone, text: string) => {
    const c = counters.current;
    const item: FeedItem = { id: c.feedId++, time: new Date().toLocaleTimeString('pt-BR'), tone, text };
    store.current.feed = [item, ...store.current.feed].slice(0, 80);
    dirty.current = true;
  }, []);

  const push = (arr: number[], v: number) => {
    arr.push(v);
    if (arr.length > TRACE_LEN) arr.shift();
  };

  /** Velocidade (m/s): no simulador vem da física; no carro real, estimada pelo PWM ou encoder. */
  const speedOf = useCallback((f: TeleFrame, pose: CarPose | null): number => {
    if (pose) return Math.abs(pose.v);
    const cfg = store.current.config;
    if (f.rl >= 0) return ((f.rl + f.rr) / 2) * ((Math.PI * 0.032) / 60);
    const k = (cfg?.mmPerPwm ?? 2) / 1000;
    const dz = (p: number, z: number) => (Math.abs(p) < z ? 0 : p);
    return Math.abs((dz(f.pl, cfg?.zmE ?? 40) + dz(f.pr, cfg?.zmD ?? 40)) / 2) * k;
  }, []);

  const onFrame = useCallback((f: TeleFrame) => {
    const s = store.current, c = counters.current, R = refs.current, r = radio.current!;
    c.pk++;
    const sim = transport.current instanceof SimTransport ? transport.current : null;
    const pose = sim?.car?.pose() ?? null;
    const v = speedOf(f, pose);

    if (c.prevM >= 0 && f.m !== c.prevM) {
      const names = ['Parado', 'Em pista', 'Calibrando', 'Check de box'];
      feed(f.m === 1 ? 'go' : 'fog', `Modo: ${names[f.m]}`);
    }
    if (f.m === 1 && c.prevM !== 1 && !sim) { R.trail = []; }
    c.prevM = f.m;

    // voltas: a primeira passagem pela faixa só liga o cronômetro
    if (f.lp < c.prevLp) { s.laps = []; s.bestMs = null; R.ref = null; }
    const crossed = f.lc >= 0 && (c.prevLc < 0 || f.lc < c.prevLc);
    if (crossed) {
      if (f.lp > c.prevLp && c.prevLp >= 0 && f.lt > 0) {
        const best = s.bestMs == null || f.lt < s.bestMs;
        const prevBest = s.bestMs;
        s.laps = [{ n: f.lp, ms: f.lt }, ...s.laps].slice(0, 50);
        s.bestMs = best ? f.lt : s.bestMs;
        const txt = `Volta ${f.lp}: ${(f.lt / 1000).toFixed(3).replace('.', ',')} s`;
        feed(best ? 'roxo' : 'sinal', best ? `${txt} · melhor volta` : txt);
        if (best && f.lp > 1) r.say({ text: `Melhor volta! ${txt}`, tone: 'best', speech: `Melhor volta! ${speakSeconds(f.lt)}.` }, `v${f.lp}`);
        else r.say({ text: txt, tone: 'info', speech: `Volta ${f.lp}. ${speakSeconds(f.lt)}.${prevBest != null && !best ? ` Mais ${speakSeconds(f.lt - prevBest)} da melhor.` : ''}` }, `v${f.lp}`);
        if (!sim) R.ref = R.trail.slice();
      } else if (c.prevLc < 0) feed('chalk', 'Cruzou a faixa de chegada: cronômetro ligado');
      if (!sim) R.trail = [];
    }
    c.prevLp = f.lp;
    c.prevLc = f.lc;

    // falhas que acabaram de aparecer
    const fresh = f.f & ~c.prevF;
    for (const def of FAULTS) {
      if (!((fresh >> def.bit) & 1)) continue;
      feed(def.critical ? 'zebra' : 'sinal', `Falha: ${def.label}`);
      const ch = (mask: number) => { for (let i = 0; i < 8; i++) if ((mask >> i) & 1) return i + 1; return 0; };
      const extra = def.id === 'mau' ? `, canal S${ch(f.mc)}` : def.id === 'fio' ? `, canal S${ch(f.sx)}` : '';
      r.say({ text: `${def.label}${extra}!`, tone: def.critical ? 'crit' : 'info' }, `f${def.bit}`);
    }
    if (f.f !== c.prevF) {
      const n = FAULTS.filter((d) => (f.f >> d.bit) & 1).length;
      onFaultsRef.current(true, n);
    }
    c.prevF = f.f;

    // gráficos e mapa
    const H = R.hist;
    push(H.e, f.e); push(H.u, f.u); push(H.pl, f.pl); push(H.pr, f.pr); push(H.v, v);
    if (pose) {
      if (f.m === 1 || f.m === 3 || f.m === 2) R.trail.push({ x: pose.x, y: pose.y, v });
      if (R.trail.length > 900) R.trail.splice(0, R.trail.length - 900);
    } else if (f.m === 1) {
      R.trail.push({ x: f.ox / 1000, y: f.oy / 1000, v });
      if (R.trail.length > 4000) R.trail.shift();
    }
    s.frame = f;
    c.lastT = performance.now();
  }, [feed, onFaultsRef, speedOf]);

  const onLine = useCallback((line: string) => {
    const m = parseMessage(line);
    if (!m) return;
    const s = store.current, r = radio.current!;
    switch (m.kind) {
      case 'frame':
        onFrame(m.frame);
        return;
      case 'config':
        s.config = m.config;
        dirty.current = true;
        return;
      case 'event': {
        if (m.text.startsWith('Volta')) return;
        const stop = m.text.startsWith('PAROU');
        feed(stop || /reprovada|desconectada/i.test(m.text) ? 'zebra' : 'chalk', m.text);
        if (stop) r.say({ text: `Carro parado: ${m.text.replace(/^PAROU: /, '')}.`, tone: 'crit' }, 'parou');
        dirty.current = true;
        return;
      }
      case 'diag': {
        s.diag = m.report;
        const worst = Math.max(0, ...m.report.items.map((i) => i.level));
        const fails = m.report.items.filter((i) => i.level === 2);
        feed(worst === 2 ? 'zebra' : worst === 1 ? 'sinal' : 'go', `Check de box: ${['tudo certo', 'com avisos', 'com falhas'][worst]}`);
        if (worst === 2) {
          const wire = fails[0].wires[0];
          r.say({ text: `Check de box: ${fails[0].text.split(':')[0]}.${wire ? ` Verifique o fio ${wire}.` : ''}`, tone: 'crit' }, `ck${Date.now()}`);
        } else r.say({ text: worst ? 'Check de box concluído com avisos.' : 'Check de box concluído. Tudo certo, carro pronto.', tone: 'info' }, `ck${Date.now()}`);
        publish();
        return;
      }
      case 'question':
        s.question = true;
        r.say({ text: 'O carro andou para a frente? Responda na tela.', tone: 'info' }, `q${Date.now()}`);
        publish();
        return;
    }
  }, [feed, onFrame, publish]);

  const onStatus = useCallback((st: LinkStatus, detail = '') => {
    const s = store.current;
    s.status = st;
    s.detail = detail;
    if (st === 'on') feed('go', detail || 'Conectado ao carro');
    if (st === 'error') feed('zebra', detail || 'Falha na conexão');
    if (st === 'off' || st === 'error') {
      onFaultsRef.current(false, 0);
      counters.current.prevF = 0;
    }
    publish();
  }, [feed, onFaultsRef, publish]);

  const handlers = useLatest<TransportHandlers>({ onLine, onStatus });

  const disconnect = useCallback(async () => {
    const t = transport.current;
    transport.current = null;
    if (t) await t.disconnect();
    store.current.kind = null;
    radio.current?.stop();
    publish();
  }, [publish]);

  const connect = useCallback(async (kind: TransportKind, sim: SimOptions) => {
    await disconnect();
    const c = counters.current;
    Object.assign(c, { prevF: 0, prevLp: -1, prevLc: -1, prevM: -1 });
    refs.current = { hist: { e: [], u: [], pl: [], pr: [], v: [] }, trail: [], ref: null };
    Object.assign(store.current, { frame: null, config: null, diag: null, laps: [], bestMs: null, question: false, kind });
    const t = factory(kind, { onLine: (l) => handlers.current.onLine(l), onStatus: (st, d) => handlers.current.onStatus(st, d) }, sim);
    if (!t) {
      onStatus('error', 'Este tipo de conexão não está disponível.');
      return;
    }
    transport.current = t;
    try {
      await t.connect();
    } catch (e) {
      transport.current = null;
      onStatus('error', e instanceof Error ? e.message : 'Não foi possível conectar.');
    }
  }, [disconnect, factory, handlers, onStatus]);

  const send = useCallback((cmd: string) => {
    transport.current?.send(cmd);
  }, []);

  const answer = useCallback((forward: boolean) => {
    store.current.question = false;
    send(`frente=${forward ? 1 : 0}`);
    feed('chalk', forward ? 'Resposta: andou para a frente' : 'Resposta: andou para trás');
    publish();
  }, [feed, publish, send]);

  // "estou aqui" a cada 300 ms (sem ele o carro real para sozinho)
  useEffect(() => {
    const id = window.setInterval(() => {
      if (store.current.status === 'on') transport.current?.send('hb');
    }, HEARTBEAT_MS);
    return () => window.clearInterval(id);
  }, []);

  // placar 10× por segundo e pacotes/s; o simulador pausa fora da tela
  useEffect(() => {
    const t = transport.current;
    if (t instanceof SimTransport) t.setPaused(!active);
    if (!active) return undefined;
    let lastHz = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      if (now - lastHz >= 1000) {
        store.current.hz = Math.round((counters.current.pk * 1000) / (now - lastHz));
        counters.current.pk = 0;
        lastHz = now;
        dirty.current = true;
      }
      if (store.current.frame && now - counters.current.lastT < 150) dirty.current = true;
      if (dirty.current) publish();
    }, 100);
    return () => window.clearInterval(id);
  }, [active, publish]);

  useEffect(() => () => {
    void transport.current?.disconnect();
    radio.current?.stop();
  }, []);

  const simCar = useCallback(() => (transport.current instanceof SimTransport ? transport.current : null), []);

  return { ui, refs, connect, disconnect, send, answer, radio: radio.current, simCar, feed };
}
