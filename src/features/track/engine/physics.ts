// Motor físico + firmware do seguidor de linha (o mesmo PID do Lab 04,
// rodando a cada 4 ms) com atraso de atuação, ruído nos sensores, inércia dos
// motores e limite de aderência (o robô derrapa e sai da pista).
import { clamp } from '../../../lib/format';
import {
  LINE_W, LOOP_DT, PHYS_DT, SENSOR_PITCH, SENSOR_VIEW, WHEEL_BASE,
  cornerNameAt, trackLineDist, trackNearest, type Track,
} from './tracks';

export type MotorId = 'tt' | 'n20_600' | 'n20_1000';
export interface MotorSpec {
  name: string;
  /** Velocidade máxima (m/s). */
  vmax: number;
  /** Constante de tempo do motor (s). */
  tau: number;
  /** Zona morta da ponte H (PWM). */
  dead: number;
  /** Aceleração máxima pelo torque (m/s²). */
  acc: number;
}

export const TRACK_MOTORS: Record<MotorId, MotorSpec> = {
  tt: { name: 'TT 1:48 amarelo (roda 65 mm)', vmax: 0.62, tau: 0.13, dead: 45, acc: 2.5 },
  n20_600: { name: 'N20 600 RPM (roda 32 mm)', vmax: 0.95, tau: 0.08, dead: 35, acc: 3.5 },
  n20_1000: { name: 'N20 1000 RPM (roda 32 mm)', vmax: 1.55, tau: 0.06, dead: 30, acc: 4.0 },
};
export const isMotorId = (v: unknown): v is MotorId => typeof v === 'string' && v in TRACK_MOTORS;

export interface GainSet {
  kp: number;
  ki: number;
  kd: number;
  base: number;
  brake: number;
}

export interface GainPreset extends GainSet {
  id: string;
  name: string;
  note: string;
}

export const GAIN_PRESETS: GainPreset[] = [
  { id: 'lab3', name: 'Só P (Lab 03)', kp: 0.05, ki: 0, kd: 0, base: 150, brake: 0, note: 'Firmware do Lab 03: apenas proporcional. Sem derivativo o robô faz zig-zag e escapa.' },
  { id: 'lab4', name: 'Original do Lab 04', kp: 0.085, ki: 0.0002, kd: 0.45, base: 180, brake: 0, note: 'Ganhos do firmware do Lab 04: Kd baixo para este motor rápido.' },
  { id: 'seguro', name: 'Ajustado (Kd ≈ 15×Kp)', kp: 0.1, ki: 0, kd: 1.5, base: 150, brake: 0, note: 'Kd proporcional ao Kp: limpo em todas as pistas. Depois acelere seguindo o instrutor.' },
  { id: 'corrida', name: 'Corrida (no limite)', kp: 0.12, ki: 0, kd: 2.0, base: 175, brake: 0.5, note: 'Rápido com freio em curva: limpo no Oval, Interlagos e Monza; escapa em Mônaco e Suzuka.' },
];

export interface TrackConfig extends GainSet {
  motor: MotorId;
  /** Distância do eixo até a barra de sensores (m). */
  sensorD: number;
  onOff: 'recover' | 'stop';
  noise?: boolean;
  mismatch?: boolean;
  dusty?: boolean;
  estop?: boolean;
  /** Aceleração lateral máxima antes de derrapar (m/s²). */
  grip?: number;
  /** Loops de atraso entre leitura e motor. */
  delayLoops?: number;
  /** Gerador aleatório (injetável para testes determinísticos). */
  rng?: () => number;
}

// ---------------------------------------------------------------------------
// Estatísticas usadas pelo Instrutor de PID
// ---------------------------------------------------------------------------
export interface Stat {
  n: number; abs: number; sn: number; sAbs: number; sSum: number; cn: number; cAbs: number;
  sFlips: number; flips: number; lastSign: number; sat: number; jit: number; lastDiff: number;
  lost: number; skid: number; offs: number;
}
export interface StatSummary {
  t: number;
  straightT: number;
  absE: number;
  straightAbsE: number;
  straightBias: number;
  curveAbsE: number;
  /** Trocas de lado por segundo nas retas. */
  oscRate: number;
  /** Trocas de lado por segundo (pista toda). */
  flipRate: number;
  satPct: number;
  jitter: number;
  lostPct: number;
  skidPct: number;
  offs: number;
}

export const newStat = (): Stat => ({ n: 0, abs: 0, sn: 0, sAbs: 0, sSum: 0, cn: 0, cAbs: 0, sFlips: 0, flips: 0, lastSign: 0, sat: 0, jit: 0, lastDiff: 0, lost: 0, skid: 0, offs: 0 });

export function statAdd(st: Stat, erro: number, straight: boolean, L: number, R: number, onLine: boolean, skidding: boolean): void {
  const ae = Math.abs(erro);
  st.n++;
  st.abs += ae;
  if (straight) {
    st.sn++;
    st.sAbs += ae;
    st.sSum += erro;
  } else {
    st.cn++;
    st.cAbs += ae;
  }
  // troca de lado da linha (com histerese): zig-zag
  const sg = erro > 450 ? 1 : erro < -450 ? -1 : 0;
  if (sg && sg !== st.lastSign) {
    if (st.lastSign) {
      st.flips++;
      if (straight) st.sFlips++;
    }
    st.lastSign = sg;
  }
  if (Math.abs(L) >= 255 || Math.abs(R) >= 255) st.sat++;
  const diff = L - R;
  st.jit += Math.abs(diff - st.lastDiff);
  st.lastDiff = diff;
  if (!onLine) st.lost++;
  if (skidding) st.skid++;
}

export function statSummary(st: Stat): StatSummary {
  const n = Math.max(1, st.n), sn = Math.max(1, st.sn), cn = Math.max(1, st.cn);
  return {
    t: st.n * LOOP_DT,
    straightT: st.sn * LOOP_DT,
    absE: st.abs / n,
    straightAbsE: st.sAbs / sn,
    straightBias: st.sSum / sn,
    curveAbsE: st.cAbs / cn,
    oscRate: st.sn ? st.sFlips / (st.sn * LOOP_DT) : 0,
    flipRate: st.flips / Math.max(LOOP_DT, st.n * LOOP_DT),
    satPct: st.sat / n,
    jitter: st.jit / n,
    lostPct: st.lost / n,
    skidPct: st.skid / n,
    offs: st.offs,
  };
}

// ---------------------------------------------------------------------------
// Estado da corrida
// ---------------------------------------------------------------------------
export interface Lap {
  n: number;
  time: number;
  sectors: (number | null)[];
  valid: boolean;
  offs: number;
  vmax: number;
  stats: StatSummary;
  cfg: GainSet;
}

export type SimEvent =
  | { type: 'window'; live: StatSummary }
  | { type: 'lap'; lap: Lap; isBest: boolean; prevBest: Lap | null }
  | { type: 'off'; reason: string; corner: string | null; v: number; t: number; skid: boolean; lostEvents: number }
  | { type: 'recover' }
  | { type: 'dnf' };

export interface TelePoint { t: number; e: number; L: number; R: number; v: number; on: boolean }
export interface GhostPoint { t: number; x: number; y: number; th: number }

export interface RunState {
  t: number; x: number; y: number; th: number;
  vL: number; vR: number; tgtL: number; tgtR: number; v: number; w: number; vlat: number;
  pwmL: number; pwmR: number; integral: number; lastErr: number; lastPos: number; pos: number; onLine: boolean;
  sensors: number[]; ctrlAcc: number; tick: number;
  idx: number; dist: number; maxDist: number; lineDist: number; lapStartDist: number; lapStartT: number; lap: number;
  splits: number[]; lapInvalid: boolean; lapOffs: number; lapVmax: number;
  laps: Lap[]; best: Lap | null; bestSplits: (number | null)[]; ghost: GhostPoint[] | null; ghostRec: GhostPoint[];
  lostT: number; lostEvents: number; wasLost: boolean; offs: number; status: 'line' | 'off'; skidding: boolean;
  offTimer: number; offAt: { x: number; y: number } | null;
  trail: { x: number; y: number; v: number }[]; skids: { x: number; y: number }[]; tele: TelePoint[]; events: SimEvent[]; finished: boolean;
  cmdQ: [number, number][]; stat: Stat; total: Stat; win: Stat; winT: number; live: StatSummary | null; lastSkidT: number;
}

export function newRun(T: Track): RunState {
  const p0 = T.pts[0], p1 = T.pts[3];
  return {
    t: 0, x: p0.x, y: p0.y, th: Math.atan2(p1.y - p0.y, p1.x - p0.x),
    vL: 0, vR: 0, tgtL: 0, tgtR: 0, v: 0, w: 0, vlat: 0,
    pwmL: 0, pwmR: 0, integral: 0, lastErr: 0, lastPos: 3500, pos: 3500, onLine: true,
    sensors: [0, 0, 0, 0, 0, 0, 0, 0], ctrlAcc: 0, tick: 0,
    idx: 0, dist: 0, maxDist: 0, lineDist: 0, lapStartDist: 0, lapStartT: 0, lap: 0, splits: [], lapInvalid: false, lapOffs: 0, lapVmax: 0,
    laps: [], best: null, bestSplits: [null, null, null], ghost: null, ghostRec: [],
    lostT: 0, lostEvents: 0, wasLost: false, offs: 0, status: 'line', skidding: false, offTimer: 0, offAt: null,
    trail: [], skids: [], tele: [], events: [], finished: false,
    cmdQ: [], stat: newStat(), total: newStat(), win: newStat(), winT: 0, live: null, lastSkidT: -9,
  };
}

/** Converte PWM em velocidade-alvo da roda (zona morta + velocidade máxima). */
export const pwmToSpeed = (pwm: number, M: MotorSpec, scale = 1): number => {
  const a = Math.abs(pwm);
  return a <= M.dead ? 0 : Math.sign(pwm) * M.vmax * scale * ((a - M.dead) / (255 - M.dead));
};

/** Um ciclo do firmware (4 ms): ler sensores → PID → motores → voltas → saída de pista. */
export function trackControlStep(S: RunState, T: Track, cfg: TrackConfig, M: MotorSpec): void {
  const rnd = cfg.rng ?? Math.random;
  const c = Math.cos(S.th), s = Math.sin(S.th);
  // 1) Leitura dos 8 sensores (S1 = mais à esquerda). Esquerda do robô = (s, −c) na tela.
  const fx = S.x + c * cfg.sensorD, fy = S.y + s * cfg.sensorD;
  let onLine = false, num = 0, den = 0;
  for (let i = 0; i < 8; i++) {
    const lat = (3.5 - i) * SENSOR_PITCH;
    const d = trackLineDist(T, fx + s * lat, fy - c * lat);
    let val = clamp((LINE_W / 2 + SENSOR_VIEW - d) / (2 * SENSOR_VIEW), 0, 1) * 1000;
    // ruído natural da leitura RC (±15) e, opcional, luz ambiente (±50)
    val = Math.round(clamp(val + (rnd() - 0.5) * (cfg.noise ? 100 : 30), 0, 1000));
    S.sensors[i] = val;
    if (val > 200) onLine = true;
    if (val > 50) {
      num += val * i * 1000;
      den += val;
    }
  }
  // 2) qtr.readLineBlack(): sem linha devolve 0 ou 7000 (lado em que ela foi vista por último)
  let pos: number;
  if (!onLine) pos = S.lastPos < 3500 ? 0 : 7000;
  else {
    pos = Math.round(num / den);
    S.lastPos = pos;
  }
  S.pos = pos;
  S.onLine = onLine;
  // 3) PID exatamente como no firmware
  const erro = pos - 3500;
  S.integral = clamp(S.integral + erro, -10000, 10000);
  const derivativo = erro - S.lastErr;
  S.lastErr = erro;
  const PID = cfg.kp * erro + cfg.ki * S.integral + cfg.kd * derivativo;
  // (opcional) freio em curva: velBase reduzida conforme o tamanho do erro
  const base = cfg.brake ? cfg.base * (1 - cfg.brake * Math.min(1, Math.abs(erro) / 3500)) : cfg.base;
  let L = clamp(Math.round(base + PID), -255, 255);
  let R = clamp(Math.round(base - PID), -255, 255);
  if (!onLine) S.lostT += LOOP_DT;
  else S.lostT = 0;
  if (cfg.estop && S.lostT > 0.3) {
    L = 0;
    R = 0;
  }
  if (S.t < 0.05) {
    L = 0;
    R = 0;
  }
  // atraso real entre ler os sensores e o motor responder (leitura RC + ponte H ≈ 2 loops)
  S.cmdQ.push([L, R]);
  const delayLoops = cfg.delayLoops ?? 2;
  while (S.cmdQ.length > delayLoops + 1) S.cmdQ.shift();
  const applied = S.cmdQ.length > delayLoops ? S.cmdQ[0] : [0, 0];
  S.pwmL = L;
  S.pwmR = R;
  {
    const look = (S.idx + Math.round(cfg.sensorD / T.step)) % T.n;
    const straight = T.radius[look] > 0.6 && T.radius[S.idx] > 0.6;
    statAdd(S.stat, erro, straight, L, R, onLine, S.skidding);
    statAdd(S.total, erro, straight, L, R, onLine, S.skidding);
    statAdd(S.win, erro, straight, L, R, onLine, S.skidding);
    S.winT += LOOP_DT;
    if (S.winT >= 2.5) {
      S.live = statSummary(S.win);
      S.win = newStat();
      S.winT = 0;
      S.events.push({ type: 'window', live: S.live });
    }
  }
  // 4) Ponte H + motor
  S.tgtL = pwmToSpeed(applied[0], M);
  S.tgtR = pwmToSpeed(applied[1], M, cfg.mismatch ? 0.93 : 1);

  // 5) Progresso na pista, voltas, setores
  const nr = trackNearest(T, S.x, S.y, S.idx, 60);
  let delta = nr.i - S.idx;
  if (delta > T.n / 2) delta -= T.n;
  if (delta < -T.n / 2) delta += T.n;
  S.idx = nr.i;
  S.dist += delta * T.step;
  S.lineDist = nr.d;
  S.maxDist = Math.max(S.maxDist, S.dist);
  S.lapVmax = Math.max(S.lapVmax, Math.abs(S.v));
  if (!onLine && !S.wasLost) S.lostEvents++;
  S.wasLost = !onLine;
  const lapDist = S.dist - S.lapStartDist;
  if (S.splits.length < 2 && lapDist >= (T.L * (S.splits.length + 1)) / 3) S.splits.push(S.t - S.lapStartT);
  if (lapDist >= T.L) {
    const time = S.t - S.lapStartT;
    const sp = S.splits.length === 2 ? [S.splits[0], S.splits[1] - S.splits[0], time - S.splits[1]] : [null, null, null];
    const lap: Lap = { n: S.lap + 1, time, sectors: sp, valid: !S.lapInvalid, offs: S.lapOffs, vmax: S.lapVmax, stats: statSummary(S.stat), cfg: { kp: cfg.kp, ki: cfg.ki, kd: cfg.kd, base: cfg.base, brake: cfg.brake || 0 } };
    S.stat = newStat();
    const prevBest = S.best;
    S.laps.push(lap);
    if (lap.valid && (!S.best || time < S.best.time)) {
      S.best = lap;
      S.ghost = S.ghostRec.slice();
    }
    if (lap.valid) {
      sp.forEach((v, i) => {
        if (v != null && (S.bestSplits[i] == null || v < S.bestSplits[i]!)) S.bestSplits[i] = v;
      });
    }
    S.events.push({ type: 'lap', lap, isBest: lap.valid && S.best === lap, prevBest });
    S.lap++;
    S.lapStartDist += T.L;
    S.lapStartT = S.t;
    S.splits = [];
    S.lapInvalid = false;
    S.lapOffs = 0;
    S.lapVmax = 0;
    S.ghostRec = [];
  }
  // 6) Telemetria (a cada 20 ms)
  S.tick++;
  if (S.tick % 5 === 0) {
    S.tele.push({ t: S.t, e: pos - 3500, L, R, v: S.v, on: onLine });
    if (S.tele.length > 700) S.tele.splice(0, S.tele.length - 700);
    S.trail.push({ x: S.x, y: S.y, v: S.v });
    if (S.trail.length > 2500) S.trail.splice(0, S.trail.length - 2500);
    S.ghostRec.push({ t: S.t - S.lapStartT, x: S.x, y: S.y, th: S.th });
  }
  // 7) Saída de pista: longe da fita, linha perdida por muito tempo ou na contramão
  let reason: string | null = null;
  if (nr.d > 0.11) reason = 'O robô se afastou mais de 11 cm da fita.';
  else if (S.lostT > 1.0) reason = 'Nenhum sensor viu a linha por mais de 1 s.';
  else if (S.maxDist - S.dist > 0.4) reason = 'O robô deu meia-volta e seguiu na contramão.';
  if (reason) {
    S.status = 'off';
    S.offTimer = 0;
    S.offs++;
    S.lapOffs++;
    S.lapInvalid = true;
    S.stat.offs++;
    S.win.offs++;
    S.total.offs++;
    S.offAt = { x: S.x, y: S.y };
    S.events.push({ type: 'off', reason, corner: cornerNameAt(T, S.idx), v: Math.abs(S.v), t: S.t, skid: S.t - S.lastSkidT < 0.5, lostEvents: S.lostEvents });
    S.vL = 0;
    S.vR = 0;
    S.tgtL = 0;
    S.tgtR = 0;
    S.v = 0;
  }
}

/** Recoloca o robô 12 cm antes do ponto onde saiu (volta fica inválida). */
export function trackRecover(S: RunState, T: Track): void {
  const back = Math.round(0.12 / T.step);
  const i = (S.idx - back + T.n) % T.n;
  const p = T.pts[i], q = T.pts[(i + 3) % T.n];
  S.dist -= back * T.step;
  S.maxDist = S.dist;
  S.idx = i;
  S.x = p.x;
  S.y = p.y;
  S.th = Math.atan2(q.y - p.y, q.x - p.x);
  S.vL = 0; S.vR = 0; S.tgtL = 0; S.tgtR = 0; S.integral = 0; S.lastErr = 0; S.lastPos = 3500; S.lostT = 0; S.wasLost = false;
  S.cmdQ = [];
  S.status = 'line';
  S.offAt = null;
  S.events.push({ type: 'recover' });
}

/** Avança a simulação `dtTotal` segundos (física a 1 ms, firmware a 4 ms). */
export function trackStep(S: RunState, T: Track, cfg: TrackConfig, dtTotal: number): void {
  const M = TRACK_MOTORS[cfg.motor] ?? TRACK_MOTORS.tt;
  const aMax = (cfg.grip ?? 7.5) * (cfg.dusty ? 0.5 : 1); // aceleração lateral máxima antes de derrapar (m/s²)
  let rem = dtTotal;
  while (rem > 1e-9) {
    const dt = Math.min(PHYS_DT, rem);
    rem -= dt;
    S.t += dt;
    if (S.status === 'off') {
      S.offTimer += dt;
      if (cfg.onOff === 'recover' && S.offTimer > 0.9) trackRecover(S, T);
      else if (cfg.onOff === 'stop' && S.offTimer > 0.05 && !S.finished) {
        S.finished = true;
        S.events.push({ type: 'dnf' });
      }
      continue;
    }
    S.ctrlAcc += dt;
    if (S.ctrlAcc >= LOOP_DT) {
      S.ctrlAcc -= LOOP_DT;
      trackControlStep(S, T, cfg, M);
      if (S.status !== 'line') continue;
    }
    // Inércia dos motores (1ª ordem) limitada pelo torque e pelo "círculo de aderência":
    // o grip gasto fazendo a curva não sobra para acelerar/frear.
    const aLatPrev = Math.min(aMax, Math.abs(S.v * S.w));
    const aCap = Math.min(M.acc, Math.max(0.25, Math.sqrt(aMax * aMax - aLatPrev * aLatPrev)));
    const a1 = Math.min(1, dt / M.tau);
    S.vL += clamp((S.tgtL - S.vL) * a1, -aCap * dt, aCap * dt);
    S.vR += clamp((S.tgtR - S.vR) * a1, -aCap * dt, aCap * dt);
    // Cinemática diferencial + limite de aderência
    const v = (S.vL + S.vR) / 2;
    let w = (S.vL - S.vR) / WHEEL_BASE; // > 0 = virando à direita
    let vlat = 0;
    const alat = v * w;
    S.skidding = false;
    if (Math.abs(alat) > aMax && Math.abs(v) > 0.02) {
      const excess = (Math.abs(alat) - aMax) / aMax;
      w = Math.sign(w) * (aMax / Math.abs(v));
      vlat = Math.sign(w) * Math.min(0.6, excess * 0.35) * Math.abs(v); // escorrega para FORA da curva
      S.skidding = true;
      S.lastSkidT = S.t;
    }
    S.th += w * dt;
    const c = Math.cos(S.th), s = Math.sin(S.th);
    S.x += (v * c + vlat * s) * dt;
    S.y += (v * s - vlat * c) * dt;
    S.v = v;
    S.w = w;
    S.vlat = vlat;
    if (S.skidding && Math.round(S.t * 1000) % 8 === 0) {
      S.skids.push({ x: S.x - s * 0.072, y: S.y + c * 0.072 }, { x: S.x + s * 0.072, y: S.y - c * 0.072 });
      if (S.skids.length > 3000) S.skids.splice(0, S.skids.length - 3000);
    }
  }
}

/** Velocidade aproximada (m/s) que uma velBase dá com o motor escolhido. */
export const baseToSpeed = (base: number, M: MotorSpec): number => (base <= M.dead ? 0 : (M.vmax * (base - M.dead)) / (255 - M.dead));
