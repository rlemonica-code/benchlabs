// Carro virtual da aba Telemetria: o MESMO firmware do carro real
// (firmware/telemetria/telemetria.ino) reescrito em TypeScript, rodando sobre a
// física e as pistas da tela Pista. Ele fala o protocolo de verdade: recebe os
// comandos em texto e devolve as mesmas linhas JSON — por isso o painel não
// sabe (nem precisa saber) se está falando com o simulador ou com o carro.
//
// Duas camadas, como no carro real:
//   firmware → PID, estados, falhas, check de box, calibração, voltas, odometria
//   física   → fiação (com defeitos), ponte H, motores, rodas, sensor RC, pista
import { clamp } from '../../../lib/format';
import type { MotorSpec } from '../../track/engine/physics';
import { LINE_W, SENSOR_PITCH, SENSOR_VIEW, WHEEL_BASE, trackLineDist, trackNearest, type Track } from '../../track/engine/tracks';
import { SENSOR_MAP } from '../../bench/engine/parts';
import { PROTOCOL_VERSION, type WireId } from './protocol';
import { PERFECT_HW, type HwState } from './wiring';

// ---------------------------------------------------------------------------
// Constantes do firmware (as mesmas do .ino)
// ---------------------------------------------------------------------------
export const FW_LOOP_MS = 4;
const RC_TIMEOUT = 1000;
const RC_FAST = 8;
const RC_JUMP = 600;
const LOST_STOP_MS = 600;
const BLACK_STOP_MS = 300;
const FINISH_MAX_MS = 150;
const LINK_TIMEOUT_MS = 1500;
const CALIB_MS = 3000;
const VBAT_MIN = 6.8;
const PHYS_DT = 0.001;
const SENSOR_PINS = SENSOR_MAP.map(([, p]) => p);

const F = { LP: 1, TP: 2, ST: 4, LA: 8, BT: 16, ME: 32, MD: 64, SL: 128, RU: 256, MC: 512, FS: 1024, BI: 2048 } as const;

const EVENTS = {
  largou: 'Largou',
  parouCmd: 'Parado pelo painel',
  parouPerdida: 'PAROU: linha perdida',
  parouPreto: 'PAROU: todos os sensores no preto',
  parouLink: 'PAROU: perdeu o link com o painel',
  calibOk: 'Calibracao concluida e salva',
  calibFalha: 'Calibracao reprovada: algum canal nao variou',
  volta: 'Volta completa',
  checkIni: 'Check de box iniciado',
  checkFim: 'Check de box concluido',
  batDesc: 'Bateria desconectada (rodando so pelo USB?)',
  salvo: 'Configuracao salva no carro',
} as const;

interface FwConfig {
  kp: number; ki: number; kd: number; base: number; max: number; failsafe: boolean;
  invE: boolean; invD: boolean; invS: boolean; zmE: number; zmD: number;
  calMin: number[]; calMax: number[];
}

type CheckPhase = 'sensor' | 'motor' | 'volta' | 'pausa' | 'frente' | 'espera' | 'fim';
const PHASES: CheckPhase[] = ['sensor', 'motor', 'volta', 'pausa', 'frente', 'espera', 'fim'];

interface Check {
  phase: CheckPhase; t0: number; tStep: number;
  n: number; fast: number[]; timeouts: number[]; jumps: number[]; sum: number[]; sum2: number[]; rawPrev: number[] | null;
  nLine: number; posSum: number; base: number; posF: number; posDet: number;
  m: 0 | 1; dir: 1 | -1; pwm: number; fr: [boolean, boolean]; tr: [boolean, boolean]; sign: [number, number]; zm: [number, number];
  ignore: number; noise: number[]; items: [number, string, string][]; correction: string;
  /** Simulador: quanto o carro andou no pulso "para a frente" (para a dica da pergunta). */
  ds: number; truth: 0 | 1 | null;
}

export interface VirtualCarOptions {
  track: Track;
  motor: MotorSpec;
  /** Distância do eixo até a barra de sensores (m). */
  sensorD?: number;
  hw?: HwState;
  rng?: () => number;
  /** Diferença física entre os motores (zona morta e ganho), como num carro de verdade. */
  motorMismatch?: { zmE: number; zmD: number; gE: number; gD: number };
}

/** Pose do carro na pista (para desenhar). */
export interface CarPose { x: number; y: number; th: number; v: number }

export class VirtualCar {
  readonly track: Track;
  readonly motor: MotorSpec;
  hw: HwState;
  private readonly sensorD: number;
  private readonly rng: () => number;
  private readonly phys: { zmE: number; zmD: number; gE: number; gD: number; noise: number[] };

  // ---- mundo físico ----
  private x = 0; private y = 0; private th = 0; private vL = 0; private vR = 0; private idx = 0;
  private cmdQ: [number, number][] = [];
  private physAcc = 0;
  private dropT = 0;
  private badState = 0;
  private badT = 0;

  // ---- firmware ----
  private cfg: FwConfig;
  private t = 0; // ms do carro
  private mode: 0 | 1 | 2 | 3 = 0;
  private integ = 0; private erroAnt = 0; private erro = 0; private u = 0; private side = 1;
  private pwmE = 0; private pwmD = 0; private useZM = true;
  private lostSince = 0; private blackSince = 0; private noiseSince = 0; private lateUntil = 0;
  private fh = 0; private fixed = 0; private loopMax = 0; private sensBad = 0;
  private vbat = 0; private vPrev = 0; private tBat = 0; private batUnstableUntil = 0;
  private laps = 0; private lapStart = 0; private lastLap = 0;
  private ox = 0; private oy = 0; private oh = 0;
  private winStart = 0; private winN = 0; private winJumps = new Array<number>(8).fill(0); private winFast = new Array<number>(8).fill(0);
  private rawPrev = new Array<number>(8).fill(0); private badContactMask = 0; private looseMask = 0;
  private calibStart = 0; private tmpMin: number[] = []; private tmpMax: number[] = [];
  private lastHb = 0; private answer: -1 | 0 | 1 = -1;
  private ck: Check | null = null;
  private loopUs = 700;

  // ---- última leitura (para a telemetria) ----
  private n = new Array<number>(8).fill(0);
  private bits = 0; private pos = 3500; private faults = 0;
  private out: string[] = [];

  constructor(opts: VirtualCarOptions) {
    this.track = opts.track;
    this.motor = opts.motor;
    this.sensorD = opts.sensorD ?? 0.08;
    this.rng = opts.rng ?? Math.random;
    this.hw = opts.hw ?? PERFECT_HW;
    const mm = opts.motorMismatch ?? { zmE: -3, zmD: 4, gE: 1, gD: 0.97 };
    this.phys = { zmE: opts.motor.dead + mm.zmE, zmD: opts.motor.dead + mm.zmD, gE: mm.gE, gD: mm.gD, noise: [22, 25, 20, 24, 23, 21, 26, 22] };
    this.cfg = {
      kp: 0.085, ki: 0.0002, kd: 0.45, base: 180, max: 255, failsafe: true,
      invE: false, invD: false, invS: false, zmE: 40, zmD: 40,
      calMin: new Array<number>(8).fill(0), calMax: new Array<number>(8).fill(RC_TIMEOUT),
    };
    this.placeAt(this.track.n - 40); // logo antes da faixa de chegada
    this.out.push(this.configLine());
  }

  // =========================================================================
  // Interface do "carro": comandos entram, linhas JSON saem
  // =========================================================================

  /** Recebe um comando de texto (mesmo formato da USB/Bluetooth). */
  command(raw: string): void {
    const c = raw.trim();
    if (!c) return;
    this.lastHb = this.t;
    if (c === 'hb') return;
    if (c === 'cfg?') { this.out.push(this.configLine()); return; }
    if (c === 'start') { this.start(); return; }
    if (c === 'stop') { if (this.mode !== 0) { this.mode = 0; this.event(EVENTS.parouCmd); } return; }
    if (c === 'calib') {
      if (this.mode === 0) { this.mode = 2; this.calibStart = this.t; this.tmpMin = new Array<number>(8).fill(1e9); this.tmpMax = new Array<number>(8).fill(0); }
      return;
    }
    if (c === 'check') { if (this.mode === 0) { this.mode = 3; this.ck = this.newCheck(); this.event(EVENTS.checkIni); } return; }
    if (c === 'clear') { this.fh = 0; this.loopMax = 0; return; }
    if (c === 'save') { if (this.mode === 0) { this.event(EVENTS.salvo); this.out.push(this.configLine()); } return; }
    const eq = c.indexOf('=');
    if (eq < 0) return;
    const k = c.slice(0, eq), v = Number(c.slice(eq + 1));
    if (!Number.isFinite(v)) return;
    const C = this.cfg;
    switch (k) {
      case 'kp': C.kp = v; break;
      case 'ki': C.ki = v; break;
      case 'kd': C.kd = v; break;
      case 'base': C.base = clamp(Math.round(v), 0, 255); break;
      case 'max': C.max = clamp(Math.round(v), 0, 255); break;
      case 'failsafe': C.failsafe = v !== 0; break;
      case 'frente': this.answer = v !== 0 ? 1 : 0; return;
      case 'ie': C.invE = v !== 0; break;
      case 'id': C.invD = v !== 0; break;
      case 'is': C.invS = v !== 0; break;
      default: return;
    }
    this.out.push(this.configLine());
  }

  /** Avança o tempo (s). Física a 1 ms, firmware a 4 ms. */
  advance(seconds: number): void {
    let rem = Math.min(seconds, 0.25);
    while (rem > 1e-9) {
      const dt = Math.min(PHYS_DT, rem);
      rem -= dt;
      this.physAcc += dt;
      if (this.physAcc >= FW_LOOP_MS / 1000 - 1e-9) {
        this.physAcc -= FW_LOOP_MS / 1000;
        this.firmwareLoop();
      }
      this.physics(dt);
    }
  }

  /** Linhas pendentes (eventos, configuração, diagnóstico, perguntas). */
  drain(): string[] {
    const o = this.out;
    this.out = [];
    return o;
  }

  /** Linha de telemetria do momento (o painel pede 25 por segundo). */
  frameLine(): string {
    const voltaAtual = this.mode === 1 && this.lapStart ? this.t - this.lapStart : -1;
    const dp = this.mode === 3 && this.ck ? Math.min(99, Math.round((PHASES.indexOf(this.ck.phase) * 100) / 6)) : -1;
    return JSON.stringify({
      t: this.t, s: this.bits, n: this.n, pos: Math.round(this.pos), e: Math.round(this.erro), u: +this.u.toFixed(1),
      pl: this.pwmE, pr: this.pwmD, vb: +this.vbat.toFixed(2), lu: this.loopUs, lm: this.loopMax,
      f: this.faults, fh: this.fh, m: this.mode, sr: this.sensBad, sx: this.looseMask, mc: this.badContactMask,
      rl: -1, rr: -1, lp: this.laps, lt: this.lastLap, lc: voltaAtual,
      ox: Math.round(this.ox), oy: Math.round(this.oy), dp,
    });
  }

  /** Pose real na pista (o painel do simulador desenha o carro de verdade). */
  pose(): CarPose {
    return { x: this.x, y: this.y, th: this.th, v: (this.vL + this.vR) / 2 };
  }

  /** Só no simulador: o carro andou para a frente no pulso do check de box? */
  forwardTruth(): 0 | 1 | null {
    return this.ck?.truth ?? null;
  }

  /** Leva o carro parado para um ponto do traçado, alinhado com a fita. */
  placeAt(i: number): void {
    const T = this.track;
    const j = ((i % T.n) + T.n) % T.n;
    const p = T.pts[j], q = T.pts[(j + 3) % T.n];
    this.x = p.x; this.y = p.y; this.th = Math.atan2(q.y - p.y, q.x - p.x);
    this.vL = 0; this.vR = 0; this.cmdQ = []; this.idx = j;
  }

  // =========================================================================
  // Física
  // =========================================================================

  private lineDistAt(lat: number, onFinish: boolean): number {
    if (onFinish) return 0;
    const c = Math.cos(this.th), s = Math.sin(this.th);
    const fx = this.x + c * this.sensorD, fy = this.y + s * this.sensorD;
    return trackLineDist(this.track, fx + s * lat, fy - c * lat);
  }

  /** Leitura RC (µs) dos 8 canais físicos, com ruído e defeitos de fiação. */
  private readSensors(): number[] {
    const T = this.track;
    const look = (this.idx + Math.round(this.sensorD / T.step)) % T.n;
    const onFinish = look * T.step < LINE_W && Math.abs(this.vL + this.vR) > 0; // faixa transversal de chegada
    const hw = this.hw;
    const raw: number[] = [];
    for (let j = 0; j < 8; j++) {
      const slot = hw.sensorReversed ? 7 - j : j;
      const d = this.lineDistAt((3.5 - slot) * SENSOR_PITCH, onFinish);
      const refl = clamp((LINE_W / 2 + SENSOR_VIEW - d) / (2 * SENSOR_VIEW), 0, 1);
      let r = 100 + 900 * refl + this.gauss() * this.phys.noise[j];
      r = clamp(Math.round(r), 12, RC_TIMEOUT);
      if (hw.loose.has('SVCC') || hw.loose.has('SGND')) r = RC_TIMEOUT;
      if (hw.loose.has(`S${j + 1}` as WireId)) r = 2 + Math.floor(this.rng() * 4);
      if (hw.badContact === j && this.badState) r = this.rng() < 0.5 ? 3 : RC_TIMEOUT;
      raw.push(r);
    }
    return raw;
  }

  /** Ponte H: comando do firmware → PWM que chega em cada roda. */
  private bridge(pE: number, pD: number): [number, number] {
    const hw = this.hw, L = hw.loose;
    const channel = (p: number, en: WireId, inA: WireId, inB: WireId, out: WireId, jumper: boolean): number => {
      if (L.has('V12') || L.has('GNDC') || L.has(out)) return 0;
      if (p > 0 && L.has(inA)) return 0; // entrada solta fica em nível baixo: aquele sentido vira freio
      if (p < 0 && L.has(inB)) return 0;
      if (jumper) return p >= 0 ? 255 : -255; // ENA preso no 5V: ignora o PWM
      if (L.has(en)) return 0;
      return p;
    };
    // O firmware escreve IN1=HIGH para comando ≥ 0, então um "0" com jumper anda!
    let a = channel(pE, 'ENA', 'IN1', 'IN2', 'OUTE', hw.jumperENA);
    let b = channel(pD, 'ENB', 'IN3', 'IN4', 'OUTD', hw.jumperENB);
    if (hw.invA) a = -a;
    if (hw.invB) b = -b;
    return hw.swapMotors ? [b, a] : [a, b];
  }

  private physics(dt: number): void {
    // atraso real entre o firmware decidir e o motor responder (≈ 2 loops)
    const [L, R] = this.cmdQ.length > 2 ? this.cmdQ[0] : [0, 0];
    const M = this.motor;
    // cada motor tem a sua zona morta e o seu ganho (nenhum par de N20 é idêntico)
    const dead = (p: number, zm: number, g: number) => (Math.abs(p) <= zm ? 0 : (Math.sign(p) * M.vmax * g * (Math.abs(p) - zm)) / (255 - zm));
    const tgtL = dead(L, this.phys.zmE, this.phys.gE);
    const tgtR = dead(R, this.phys.zmD, this.phys.gD);
    const a = Math.min(1, dt / M.tau);
    const cap = M.acc * dt;
    this.vL += clamp((tgtL - this.vL) * a, -cap, cap);
    this.vR += clamp((tgtR - this.vR) * a, -cap, cap);
    const v = (this.vL + this.vR) / 2;
    const w = (this.vL - this.vR) / WHEEL_BASE; // > 0 = virando à direita
    this.th += w * dt;
    this.x += v * Math.cos(this.th) * dt;
    this.y += v * Math.sin(this.th) * dt;
    if (this.ck && this.ck.phase === 'frente') this.ck.ds += v * dt;
    // mau contato: o canal abre e fecha em rajadas
    if (this.hw.badContact >= 0) {
      this.badT -= dt;
      if (this.badT <= 0) { this.badState ^= 1; this.badT = this.badState ? 0.008 + this.rng() * 0.03 : 0.02 + this.rng() * 0.06; }
    }
  }

  private gauss(): number {
    let u = 0, v = 0;
    while (!u) u = this.rng();
    while (!v) v = this.rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  // =========================================================================
  // Firmware (o mesmo laço do .ino)
  // =========================================================================

  private event(text: string): void {
    this.out.push(JSON.stringify({ msg: text }));
  }

  private configLine(): string {
    const C = this.cfg;
    return JSON.stringify({
      cfg: 1, v: PROTOCOL_VERSION, kp: C.kp, ki: C.ki, kd: C.kd, base: C.base, max: C.max, fs: C.failsafe ? 1 : 0,
      rst: 'simulador da aba Telemetria', ie: +C.invE, id: +C.invD, is: +C.invS, ze: C.zmE, zd: C.zmD,
      mmpwm: +((this.motor.vmax * 1000) / (255 - this.motor.dead)).toFixed(2), bitola: Math.round(WHEEL_BASE * 1000),
    });
  }

  private start(): void {
    if (this.mode !== 0) return;
    const nr = trackNearest(this.track, this.x, this.y, this.idx, this.track.n >> 1);
    if (nr.d > 0.03) this.placeAt(nr.i); // carro fora da fita: recoloca, como o aluno faria
    this.mode = 1; this.integ = 0; this.erroAnt = 0; this.lostSince = 0; this.blackSince = 0;
    this.laps = 0; this.lapStart = 0; this.lastLap = 0; this.ox = 0; this.oy = 0; this.oh = 0;
    this.lastHb = this.t;
    this.event(EVENTS.largou);
  }

  private firmwareLoop(): void {
    this.t += FW_LOOP_MS;
    const now = this.t;
    let f = this.fixed;
    const C = this.cfg;

    // progresso na pista (para a faixa de chegada)
    this.idx = trackNearest(this.track, this.x, this.y, this.idx, 40).i;

    const raw = this.readSensors();
    let bits = 0, active = 0, sum = 0, weight = 0;
    const n: number[] = [];
    for (let k = 0; k < 8; k++) {
      const i = C.invS ? 7 - k : k;
      const span = C.calMax[i] - C.calMin[i];
      const v = clamp(span > 0 ? Math.round(((raw[i] - C.calMin[i]) * 1000) / span) : 0, 0, 1000);
      n.push(v);
      if (v > 500) { bits |= 1 << k; active++; sum += v * k * 1000; weight += v; }
    }
    let groups = 0;
    for (let i = 0; i < 8; i++) if ((bits >> i) & 1 && (i === 0 || !((bits >> (i - 1)) & 1))) groups++;
    const pos = active ? sum / weight : this.side > 0 ? 7000 : 0;

    // monitor de fiação do sensor (janelas de 250 ms)
    if (this.mode !== 3) {
      this.winN++;
      for (let i = 0; i < 8; i++) {
        if (raw[i] < RC_FAST) this.winFast[i]++;
        if (Math.abs(raw[i] - this.rawPrev[i]) > RC_JUMP) this.winJumps[i]++;
      }
      this.rawPrev = raw;
      if (now - this.winStart >= 250) {
        this.badContactMask = 0;
        this.looseMask = 0;
        for (let i = 0; i < 8; i++) {
          const near = Math.max(i > 0 ? this.winJumps[i - 1] : 0, i < 7 ? this.winJumps[i + 1] : 0);
          if (this.winJumps[i] >= 6 && near <= 2) this.badContactMask |= 1 << i;
          if (this.winN && this.winFast[i] > this.winN * 0.8) this.looseMask |= 1 << i;
        }
        this.winJumps.fill(0); this.winFast.fill(0); this.winN = 0; this.winStart = now;
      }
      if (this.badContactMask) f |= F.MC;
      if (this.looseMask) f |= F.FS;
    }

    // bateria (2S): cai um pouco com a carga; conector frouxo dá quedas bruscas
    if (now - this.tBat >= 100) {
      this.tBat = now;
      const load = (Math.abs(this.pwmE) + Math.abs(this.pwmD)) / 510;
      let v = 7.9 - 0.35 * load + this.gauss() * 0.02;
      if (this.hw.loose.has('V12')) v = 0.05;
      else if (this.hw.loose.has('A7')) v = 0.02;
      else if (this.hw.batteryConnector) {
        this.dropT -= 0.1;
        if (this.dropT <= 0) { v -= 2.6; this.dropT = 1.2 + this.rng() * 1.5; }
      }
      if (this.vPrev > 5 && v < 1) { this.batUnstableUntil = now + 3000; this.event(EVENTS.batDesc); }
      else if (this.vPrev > 5 && v < this.vPrev - 1) this.batUnstableUntil = now + 3000;
      this.vPrev = v;
      this.vbat = this.vbat < 0.1 ? v : this.vbat * 0.8 + v * 0.2;
    }
    if (this.vbat > 1 && this.vbat < VBAT_MIN) f |= F.BT;
    if (this.batUnstableUntil > now) f |= F.BI;

    this.u = 0;
    this.useZM = true;
    if (this.mode === 2) {
      for (let i = 0; i < 8; i++) { this.tmpMin[i] = Math.min(this.tmpMin[i], raw[i]); this.tmpMax[i] = Math.max(this.tmpMax[i], raw[i]); }
      const s = Math.floor((now - this.calibStart + 250) / 500) % 2 ? 90 : -90;
      this.pwmE = s; this.pwmD = -s;
      if (now - this.calibStart >= CALIB_MS) {
        this.mode = 0;
        this.sensBad = 0;
        for (let i = 0; i < 8; i++) if (this.tmpMax[i] - this.tmpMin[i] < 150) this.sensBad |= 1 << i;
        if (!this.sensBad) {
          C.calMin = this.tmpMin.slice(); C.calMax = this.tmpMax.slice();
          this.fixed &= ~F.ST;
          this.event(EVENTS.calibOk);
          this.out.push(this.configLine());
        } else {
          this.fixed |= F.ST;
          this.event(EVENTS.calibFalha);
        }
      }
    } else if (this.mode === 3 && this.ck) {
      [this.pwmE, this.pwmD] = this.checkStep(raw, n, active, pos);
      this.useZM = false;
      if (this.ck.phase === 'fim') this.finishCheck();
    } else if (this.mode === 1) {
      const linkOk = now - this.lastHb < LINK_TIMEOUT_MS;
      if (!linkOk) f |= F.SL;
      if (active === 0) {
        f |= F.LP;
        if (!this.lostSince) this.lostSince = now;
        this.erro = this.side > 0 ? 3500 : -3500;
        if (now - this.lostSince > LOST_STOP_MS) { this.mode = 0; this.event(EVENTS.parouPerdida); }
      } else {
        this.lostSince = 0;
        this.erro = pos - 3500;
        if (this.erro > 300) this.side = 1;
        else if (this.erro < -300) this.side = -1;
      }
      if (active === 8) {
        if (!this.blackSince) this.blackSince = now;
        if (now - this.blackSince >= FINISH_MAX_MS) f |= F.TP;
        if (now - this.blackSince > BLACK_STOP_MS) { this.mode = 0; this.event(EVENTS.parouPreto); }
      } else {
        if (this.blackSince && now - this.blackSince < FINISH_MAX_MS) {
          if (this.lapStart) { this.lastLap = now - this.lapStart; this.laps++; this.event(EVENTS.volta); }
          this.lapStart = now;
          this.ox = 0; this.oy = 0; this.oh = 0;
        }
        this.blackSince = 0;
      }
      if (groups > 1) { if (!this.noiseSince) this.noiseSince = now; if (now - this.noiseSince > 50) f |= F.RU; } else this.noiseSince = 0;
      if (this.mode === 1 && C.failsafe && !linkOk) { this.mode = 0; this.event(EVENTS.parouLink); }
      if (this.mode === 1) {
        this.integ = clamp(this.integ + this.erro, -10000, 10000);
        this.u = C.kp * this.erro + C.ki * this.integ + C.kd * (this.erro - this.erroAnt);
        this.erroAnt = this.erro;
        this.pwmE = clamp(Math.round(C.base + this.u), -C.max, C.max);
        this.pwmD = clamp(Math.round(C.base - this.u), -C.max, C.max);
      }
    }
    if (this.mode === 0) { this.pwmE = 0; this.pwmD = 0; }

    // ponte H (com a fiação real) → fila de atraso dos motores
    const zE = this.useZM ? C.zmE : 0, zD = this.useZM ? C.zmD : 0;
    const cmd = (p: number, inv: boolean, zm: number) => { let q = clamp(p, -255, 255); if (Math.abs(q) < zm) q = 0; return inv ? -q : q; };
    this.cmdQ.push(this.bridge(cmd(this.pwmE, C.invE, zE), cmd(this.pwmD, C.invD, zD)));
    while (this.cmdQ.length > 3) this.cmdQ.shift();

    // odometria estimada pelo PWM (o que o carro real consegue calcular)
    if (this.mode === 1) {
      const k = (this.motor.vmax * 1000) / (255 - this.motor.dead), dt = FW_LOOP_MS / 1000;
      const ve = (Math.abs(this.pwmE) < C.zmE ? 0 : this.pwmE) * k, vd = (Math.abs(this.pwmD) < C.zmD ? 0 : this.pwmD) * k;
      const vv = (ve + vd) / 2;
      this.oh += ((vd - ve) / (WHEEL_BASE * 1000)) * dt;
      this.ox += vv * Math.cos(this.oh) * dt;
      this.oy += vv * Math.sin(this.oh) * dt;
    }

    this.loopUs = Math.round(620 + this.rng() * 260);
    if (this.loopUs > this.loopMax) this.loopMax = this.loopUs;
    if (this.lateUntil > now) f |= F.LA;
    this.fh |= f;
    this.faults = f;
    this.n = n;
    this.bits = bits;
    this.pos = pos;
  }

  // =========================================================================
  // Check de box (mesmo algoritmo do firmware)
  // =========================================================================

  private newCheck(): Check {
    const z = () => new Array<number>(8).fill(0);
    return {
      phase: 'sensor', t0: this.t, tStep: this.t, n: 0, fast: z(), timeouts: z(), jumps: z(), sum: z(), sum2: z(), rawPrev: null,
      nLine: 0, posSum: 0, base: 0, posF: 0, posDet: 0, m: 0, dir: 1, pwm: 25,
      fr: [false, false], tr: [false, false], sign: [0, 0], zm: [0, 0], ignore: 0, noise: z(), items: [], correction: 'nenhuma', ds: 0, truth: null,
    };
  }

  private item(level: 0 | 1 | 2, text: string, wires = ''): void {
    this.ck?.items.push([level, text, wires]);
  }

  private ramp(m: 0 | 1, dir: 1 | -1): void {
    const c = this.ck!;
    c.m = m; c.dir = dir; c.pwm = 25; c.phase = 'motor'; c.t0 = c.tStep = this.t;
  }

  private checkStep(raw: number[], n: number[], activeIn: number, posIn: number): [number, number] {
    const c = this.ck!;
    const now = this.t;
    let pe = 0, pd = 0, active = activeIn, pos = posIn;
    if (c.ignore) {
      let sm = 0, pw = 0;
      active = 0;
      for (let k = 0; k < 8; k++) {
        const i = this.cfg.invS ? 7 - k : k;
        if ((c.ignore >> i) & 1) continue;
        if (n[k] > 500) { active++; sm += n[k] * k * 1000; pw += n[k]; }
      }
      if (active) pos = sm / pw;
    }
    if (active > 0 && active < 8) c.posF = c.posF * 0.8 + pos * 0.2;

    switch (c.phase) {
      case 'sensor': {
        c.n++;
        for (let i = 0; i < 8; i++) {
          if (raw[i] < RC_FAST) c.fast[i]++;
          if (raw[i] >= RC_TIMEOUT) c.timeouts[i]++;
          c.sum[i] += raw[i]; c.sum2[i] += raw[i] * raw[i];
          if (c.rawPrev && Math.abs(raw[i] - c.rawPrev[i]) > RC_JUMP) c.jumps[i]++;
        }
        c.rawPrev = raw;
        if (active > 0 && active < 8) { c.nLine++; c.posSum += pos; }
        if (now - c.t0 < 600) break;
        let loose = 0, black = 0;
        for (let i = 0; i < 8; i++) {
          const mean = c.sum[i] / c.n, v = c.sum2[i] / c.n - mean * mean;
          c.noise[i] = v > 0 ? Math.round(Math.sqrt(v)) : 0;
          if (c.fast[i] > c.n * 0.8) { loose |= 1 << i; this.item(2, `S${i + 1} sem leitura: fio do canal S${i + 1} (pino ${SENSOR_PINS[i]}) solto ou desconectado`, `S${i + 1}`); }
          if (c.timeouts[i] > c.n * 0.9) black++;
          if (c.jumps[i] > 4) this.item(1, `S${i + 1} oscilando sozinho: mau contato no fio S${i + 1} (pino ${SENSOR_PINS[i]}) ou na solda`, `S${i + 1}`);
          else if (c.noise[i] > 80 && !((loose >> i) & 1)) this.item(1, `S${i + 1} com ruído alto (${c.noise[i]} µs)`, `S${i + 1}`);
        }
        if (black === 8) {
          this.item(2, 'Os 8 canais no preto: fio VCC ou GND do sensor solto (ou carro levantado/fora da pista)', 'SVCC,SGND');
          c.phase = 'fim';
          break;
        }
        c.ignore = loose;
        for (let i = 0; i < 8; i++) if (c.jumps[i] > 4) c.ignore |= 1 << i;
        if (!loose) this.item(0, 'Sensor: os 8 canais respondendo');
        if (c.ignore) this.item(1, 'Canais com defeito foram ignorados no teste dos motores');
        if (c.nLine < c.n * 0.8) {
          this.item(2, 'Linha não encontrada: coloque o carro parado sobre a linha e repita');
          c.phase = 'fim';
          break;
        }
        c.base = c.posSum / c.nLine;
        c.posF = c.base;
        this.ramp(0, 1);
        break;
      }
      case 'motor': {
        if (active === 0) { this.item(2, `Perdeu a linha durante o teste do motor ${c.m ? 'direito' : 'esquerdo'}`); c.phase = 'fim'; break; }
        if (now - c.tStep >= 40) { c.tStep = now; c.pwm += 2; }
        const p = c.pwm * c.dir;
        if (c.m === 0) pe = p; else pd = p;
        const dp = c.posF - c.base;
        if (Math.abs(dp) > 200) {
          if (c.dir > 0) c.fr[c.m] = true; else c.tr[c.m] = true;
          if (!c.zm[c.m]) c.zm[c.m] = Math.max(0, c.pwm - 4);
          c.sign[c.m] = (dp > 0 ? 1 : -1) * c.dir;
          c.posDet = c.posF;
          c.phase = 'volta'; c.t0 = now; pe = 0; pd = 0;
        } else if (c.pwm > 200) {
          pe = 0; pd = 0;
          if (c.dir > 0) this.ramp(c.m, -1);
          else { c.phase = 'pausa'; c.t0 = now; }
        }
        break;
      }
      case 'volta': {
        const p = -(c.zm[c.m] + 20) * c.dir;
        if (c.m === 0) pe = p; else pd = p;
        const back = (c.posDet - c.posF) * (c.posDet > c.base ? 1 : -1);
        if (back > 120) {
          if (c.dir > 0) c.tr[c.m] = true; else c.fr[c.m] = true;
          pe = 0; pd = 0; c.phase = 'pausa'; c.t0 = now;
        } else if (now - c.t0 > 1500 || active === 0) {
          pe = 0; pd = 0; c.phase = 'pausa'; c.t0 = now;
        }
        break;
      }
      case 'pausa':
        if (now - c.t0 < 300) break;
        if (c.m === 0) { c.base = c.posF; this.ramp(1, 1); } else this.analyzeMotors();
        break;
      case 'frente': {
        const p = Math.max(c.zm[0], c.zm[1]) + 40;
        pe = p; pd = p;
        if (now - c.t0 > 250) {
          pe = 0; pd = 0; this.answer = -1; c.phase = 'espera'; c.t0 = now; c.truth = c.ds > 0 ? 1 : 0;
          this.out.push(JSON.stringify({ pergunta: 'frente' }));
        }
        break;
      }
      case 'espera':
        if (this.answer === 1) {
          this.cfg.invS = !this.cfg.invS;
          this.item(1, 'Sensor montado ao contrário OU fios dos motores trocados entre esquerdo e direito', 'OUTE,OUTD');
          c.correction = 'Ordem dos sensores invertida no software (mesmo efeito para os dois casos)';
          c.phase = 'fim';
        } else if (this.answer === 0) {
          this.cfg.invE = !this.cfg.invE; this.cfg.invD = !this.cfg.invD;
          this.item(1, 'Os dois motores com polaridade invertida', 'OUTE,OUTD');
          c.correction = 'Os dois motores invertidos no software (ou troque OUT1/OUT2 e OUT3/OUT4)';
          c.phase = 'fim';
        } else if (now - c.t0 > 20000) {
          this.item(1, 'Sem resposta à pergunta: polaridade não corrigida. Rode o check de novo');
          c.phase = 'fim';
        }
        break;
      case 'fim':
        break;
    }
    return [pe, pd];
  }

  private analyzeMotors(): void {
    const c = this.ck!;
    const C = this.cfg;
    const name = ['esquerdo', 'direito'], en = ['ENA', 'ENB'], enPin = ['D5', 'D6'];
    const inA = ['IN1', 'IN3'], inB = ['IN2', 'IN4'], pinA = ['A2', 'A4'], pinB = ['A3', 'A5'];
    const out = ['OUTE', 'OUTD'], outTxt = ['OUT1/OUT2', 'OUT3/OUT4'], inv = [C.invE, C.invD];
    const spins = [c.fr[0] || c.tr[0], c.fr[1] || c.tr[1]];
    if (!spins[0] && !spins[1]) {
      if (this.vbat < 1) this.item(2, 'Nenhum motor gira e a bateria lê 0 V: bateria desconectada ou fio 12V da L298N solto', 'V12');
      else this.item(2, 'Nenhum motor gira: alimentação da L298N (12V / GND da bateria) ou GND comum entre Nano e L298N solto', 'V12,GNDC');
      c.phase = 'fim';
      return;
    }
    for (const m of [0, 1] as const) {
      if (!spins[m]) {
        this.item(2, `Motor ${name[m]} não gira em nenhum sentido: fio ${en[m]} (${enPin[m]}) solto, fio do motor ${outTxt[m]} solto ou motor queimado`, `${en[m]},${out[m]}`);
      } else if (c.fr[m] !== c.tr[m]) {
        const useA = !c.fr[m] !== inv[m];
        const wire = useA ? inA[m] : inB[m];
        this.item(2, `Motor ${name[m]} só gira em um sentido: fio ${wire} (pino ${useA ? pinA[m] : pinB[m]} do Nano) solto ou com mau contato`, wire);
      } else {
        this.item(0, `Motor ${name[m]} gira nos dois sentidos`);
      }
    }
    if (this.vbat < 1) this.item(1, 'Motores giram mas a bateria lê 0 V: divisor resistivo do A7 solto', 'A7');
    if (spins[0]) C.zmE = c.zm[0];
    if (spins[1]) C.zmD = c.zm[1];
    if (!(spins[0] && spins[1])) { c.phase = 'fim'; return; }
    this.item(0, `Zona morta medida: esquerdo ${c.zm[0]}, direito ${c.zm[1]}`);
    if (Math.abs(c.zm[0] - c.zm[1]) > 25) this.item(1, `Motores bem diferentes entre si (zona morta ${c.zm[0]} x ${c.zm[1]}): o carro tende a puxar para um lado`);
    // Motor esquerdo com comando positivo deve levar a linha para o lado do S1
    const [sE, sD] = c.sign;
    if (sE < 0 && sD > 0) { this.item(0, 'Polaridade dos dois motores correta'); c.phase = 'fim'; }
    else if (sE > 0 && sD > 0) {
      C.invE = !C.invE;
      this.item(1, 'Motor esquerdo com polaridade invertida', 'OUTE');
      c.correction = 'Motor esquerdo invertido no software (ou troque os fios OUT1/OUT2)';
      c.phase = 'fim';
    } else if (sE < 0 && sD < 0) {
      C.invD = !C.invD;
      this.item(1, 'Motor direito com polaridade invertida', 'OUTD');
      c.correction = 'Motor direito invertido no software (ou troque os fios OUT3/OUT4)';
      c.phase = 'fim';
    } else if (c.fr[0] && c.fr[1]) { c.phase = 'frente'; c.t0 = this.t; c.ds = 0; }
    else { this.item(1, 'Polaridade não verificada: um motor só gira em um sentido'); c.phase = 'fim'; }
  }

  private finishCheck(): void {
    const c = this.ck!;
    const C = this.cfg;
    this.mode = 0;
    this.pwmE = 0;
    this.pwmD = 0;
    this.out.push(JSON.stringify({
      diag: 1, itens: c.items, correcao: c.correction, ze: C.zmE, zd: C.zmD, ie: +C.invE, id: +C.invD, is: +C.invS, ruido: c.noise,
    }));
    this.event(EVENTS.checkFim);
    this.out.push(this.configLine());
  }
}
