// Protocolo de telemetria do carro real (versão 1). O firmware em
// firmware/telemetria manda as MESMAS linhas JSON pelo Wi-Fi, pela USB e pelo
// Bluetooth; o simulador da aba Telemetria fala exatamente o mesmo protocolo.
// Documentação completa: docs/TELEMETRIA.md
import { SENSOR_MAP } from '../../bench/engine/parts';

export const PROTOCOL_VERSION = 1;

// ---------------------------------------------------------------------------
// Falhas (campo "f" = ativas agora, "fh" = já ocorreram)
// ---------------------------------------------------------------------------
export interface FaultDef {
  bit: number;
  id: string;
  label: string;
  /** Falha grave: o rádio interrompe o que estiver falando. */
  critical: boolean;
}

export const FAULTS: readonly FaultDef[] = [
  { bit: 0, id: 'linha', label: 'Linha perdida', critical: true },
  { bit: 1, id: 'preto', label: 'Tudo preto', critical: true },
  { bit: 2, id: 'sensor', label: 'Sensor reprovado', critical: true },
  { bit: 3, id: 'laco', label: 'Laço atrasado', critical: false },
  { bit: 4, id: 'bateria', label: 'Bateria baixa', critical: true },
  { bit: 5, id: 'motorE', label: 'Motor esq travado', critical: true },
  { bit: 6, id: 'motorD', label: 'Motor dir travado', critical: true },
  { bit: 7, id: 'link', label: 'Sem link', critical: true },
  { bit: 8, id: 'ruido', label: 'Ruído no sensor', critical: false },
  { bit: 9, id: 'mau', label: 'Mau contato', critical: true },
  { bit: 10, id: 'fio', label: 'Fio do sensor', critical: true },
  { bit: 11, id: 'batInst', label: 'Bateria instável', critical: true },
];
export const FAULT_LINE_LOST = 1 << 0;
export const FAULT_ALL_BLACK = 1 << 1;
export const FAULT_SENSOR_REJECTED = 1 << 2;
export const FAULT_LOOP_LATE = 1 << 3;
export const FAULT_BATTERY_LOW = 1 << 4;
export const FAULT_LINK = 1 << 7;
export const FAULT_NOISE = 1 << 8;
export const FAULT_BAD_CONTACT = 1 << 9;
export const FAULT_SENSOR_WIRE = 1 << 10;
export const FAULT_BATTERY_UNSTABLE = 1 << 11;

export const faultsIn = (mask: number): FaultDef[] => FAULTS.filter((f) => (mask >> f.bit) & 1);

/** Modo do carro (campo "m"). */
export type CarMode = 0 | 1 | 2 | 3;
export const MODE_NAMES: Record<CarMode, string> = { 0: 'Parado', 1: 'Em pista', 2: 'Calibrando', 3: 'Check de box' };

// ---------------------------------------------------------------------------
// Fios: nomes curtos usados pelo check de box ↔ pinos da Bancada
// ---------------------------------------------------------------------------
export const WIRE_IDS = [
  'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'SVCC', 'SGND',
  'ENA', 'IN1', 'IN2', 'ENB', 'IN3', 'IN4', 'OUTE', 'OUTD', 'V12', 'GNDC', 'A7',
] as const;
export type WireId = (typeof WIRE_IDS)[number];
export const isWireId = (v: string): v is WireId => (WIRE_IDS as readonly string[]).includes(v);

const sensorPin = (ch: number): string => SENSOR_MAP[ch - 1][1];

/** Pinos da Bancada (`peça.CHAVE`) que cada fio liga. */
export const WIRE_PINS: Record<WireId, string[]> = {
  S1: ['qre.S1', `nano.${sensorPin(1)}`],
  S2: ['qre.S2', `nano.${sensorPin(2)}`],
  S3: ['qre.S3', `nano.${sensorPin(3)}`],
  S4: ['qre.S4', `nano.${sensorPin(4)}`],
  S5: ['qre.S5', `nano.${sensorPin(5)}`],
  S6: ['qre.S6', `nano.${sensorPin(6)}`],
  S7: ['qre.S7', `nano.${sensorPin(7)}`],
  S8: ['qre.S8', `nano.${sensorPin(8)}`],
  SVCC: ['qre.VCC', 'nano.V5'],
  SGND: ['qre.GND', 'nano.GND2'],
  ENA: ['l298.ENA', 'nano.D5'],
  IN1: ['l298.IN1', 'nano.A2'],
  IN2: ['l298.IN2', 'nano.A3'],
  ENB: ['l298.ENB', 'nano.D6'],
  IN3: ['l298.IN3', 'nano.A4'],
  IN4: ['l298.IN4', 'nano.A5'],
  OUTE: ['l298.OUT1', 'l298.OUT2', 'motorL.P', 'motorL.N'],
  OUTD: ['l298.OUT3', 'l298.OUT4', 'motorR.P', 'motorR.N'],
  V12: ['bat.POS', 'l298.V12', 'bat.NEG', 'l298.GND'],
  GNDC: ['l298.GND', 'nano.GND1'],
  A7: ['nano.A7'],
};

/** Nome do fio para o aluno, com o pino do Nano. */
export const WIRE_LABEL: Record<WireId, string> = {
  S1: `S1 (${sensorPin(1)})`, S2: `S2 (${sensorPin(2)})`, S3: `S3 (${sensorPin(3)})`, S4: `S4 (${sensorPin(4)})`,
  S5: `S5 (${sensorPin(5)})`, S6: `S6 (${sensorPin(6)})`, S7: `S7 (${sensorPin(7)})`, S8: `S8 (${sensorPin(8)})`,
  SVCC: 'VCC do sensor', SGND: 'GND do sensor',
  ENA: 'ENA (D5)', IN1: 'IN1 (A2)', IN2: 'IN2 (A3)', ENB: 'ENB (D6)', IN3: 'IN3 (A4)', IN4: 'IN4 (A5)',
  OUTE: 'Fios do motor esq (OUT1/OUT2)', OUTD: 'Fios do motor dir (OUT3/OUT4)',
  V12: 'Bateria → 12V/GND da L298N', GNDC: 'GND comum Nano ↔ L298N', A7: 'Divisor da bateria (A7)',
};

// ---------------------------------------------------------------------------
// Mensagens do carro
// ---------------------------------------------------------------------------
export interface TeleFrame {
  /** Tempo do carro (ms). */
  t: number;
  /** Canais que veem a linha (bit 0 = S1). */
  s: number;
  /** Leitura normalizada 0..1000 de S1..S8. */
  n: number[];
  pos: number;
  e: number;
  u: number;
  pl: number;
  pr: number;
  vb: number;
  lu: number;
  lm: number;
  f: number;
  fh: number;
  m: CarMode;
  /** Canais reprovados na calibração / sem leitura / com mau contato (bit = canal físico). */
  sr: number;
  sx: number;
  mc: number;
  /** RPM das rodas (−1 = sem encoder). */
  rl: number;
  rr: number;
  /** Voltas completas, última volta (ms), volta atual (ms, −1 = sem cronômetro). */
  lp: number;
  lt: number;
  lc: number;
  /** Posição estimada (mm) desde a linha de chegada. */
  ox: number;
  oy: number;
  /** Progresso do check de box (0..99, −1 fora do check). */
  dp: number;
}

export interface TeleConfig {
  v: number;
  kp: number;
  ki: number;
  kd: number;
  base: number;
  max: number;
  failsafe: boolean;
  reset: string;
  invE: boolean;
  invD: boolean;
  invS: boolean;
  zmE: number;
  zmD: number;
  mmPerPwm: number;
  wheelBase: number;
}

export type DiagLevel = 0 | 1 | 2;
export interface DiagItem {
  level: DiagLevel;
  text: string;
  wires: WireId[];
}
export interface DiagReport {
  items: DiagItem[];
  correction: string | null;
  zmE: number;
  zmD: number;
  invE: boolean;
  invD: boolean;
  invS: boolean;
  noise: number[];
}

export type TeleMessage =
  | { kind: 'frame'; frame: TeleFrame }
  | { kind: 'config'; config: TeleConfig }
  | { kind: 'event'; text: string }
  | { kind: 'diag'; report: DiagReport }
  | { kind: 'question'; question: 'frente' };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const flag = (v: unknown): boolean => v === true || v === 1;
const nums = (v: unknown, len: number): number[] => {
  const a = Array.isArray(v) ? v : [];
  return Array.from({ length: len }, (_, i) => num(a[i]));
};
const asMode = (v: unknown): CarMode => {
  const m = num(v);
  return m === 1 || m === 2 || m === 3 ? m : 0;
};

function parseFrame(o: Obj): TeleFrame {
  return {
    t: num(o.t), s: num(o.s), n: nums(o.n, 8), pos: num(o.pos, 3500), e: num(o.e), u: num(o.u),
    pl: num(o.pl), pr: num(o.pr), vb: num(o.vb), lu: num(o.lu), lm: num(o.lm), f: num(o.f), fh: num(o.fh),
    m: asMode(o.m), sr: num(o.sr), sx: num(o.sx), mc: num(o.mc), rl: num(o.rl, -1), rr: num(o.rr, -1),
    lp: num(o.lp), lt: num(o.lt), lc: num(o.lc, -1), ox: num(o.ox), oy: num(o.oy), dp: num(o.dp, -1),
  };
}

function parseConfig(o: Obj): TeleConfig {
  return {
    v: num(o.v, 1), kp: num(o.kp), ki: num(o.ki), kd: num(o.kd), base: num(o.base), max: num(o.max, 255),
    failsafe: flag(o.fs), reset: typeof o.rst === 'string' ? o.rst : '',
    invE: flag(o.ie), invD: flag(o.id), invS: flag(o.is), zmE: num(o.ze), zmD: num(o.zd),
    mmPerPwm: num(o.mmpwm, 2), wheelBase: num(o.bitola, 100),
  };
}

function parseDiag(o: Obj): DiagReport {
  const items: DiagItem[] = [];
  if (Array.isArray(o.itens)) {
    for (const it of o.itens) {
      if (!Array.isArray(it) || typeof it[1] !== 'string') continue;
      const lv = num(it[0]);
      const wires = typeof it[2] === 'string' ? it[2].split(',').map((w) => w.trim()).filter(isWireId) : [];
      items.push({ level: lv === 2 ? 2 : lv === 1 ? 1 : 0, text: it[1], wires });
    }
  }
  const corr = typeof o.correcao === 'string' && o.correcao !== 'nenhuma' ? o.correcao : null;
  return {
    items, correction: corr, zmE: num(o.ze), zmD: num(o.zd),
    invE: flag(o.ie), invD: flag(o.id), invS: flag(o.is), noise: nums(o.ruido, 8),
  };
}

/**
 * Interpreta uma linha recebida do carro. Linhas que não são JSON do protocolo
 * (mensagens de boot na USB, por exemplo) devolvem null e são ignoradas.
 */
export function parseMessage(line: string): TeleMessage | null {
  const txt = line.trim();
  if (!txt.startsWith('{')) return null;
  let o: unknown;
  try {
    o = JSON.parse(txt);
  } catch {
    return null;
  }
  if (!isObj(o)) return null;
  if (o.cfg !== undefined) return { kind: 'config', config: parseConfig(o) };
  if (o.diag !== undefined) return { kind: 'diag', report: parseDiag(o) };
  if (o.pergunta === 'frente') return { kind: 'question', question: 'frente' };
  if (typeof o.msg === 'string') return { kind: 'event', text: o.msg };
  if (typeof o.t === 'number' && Array.isArray(o.n)) return { kind: 'frame', frame: parseFrame(o) };
  return null;
}

// ---------------------------------------------------------------------------
// Comandos para o carro (texto curto; na USB e no Bluetooth terminam em '\n')
// ---------------------------------------------------------------------------
export type CarAction = 'hb' | 'cfg?' | 'start' | 'stop' | 'calib' | 'clear' | 'check' | 'save';
export type CarParam = 'kp' | 'ki' | 'kd' | 'base' | 'max' | 'failsafe' | 'frente' | 'ie' | 'id' | 'is';

export const paramCommand = (key: CarParam, value: number | boolean): string =>
  `${key}=${typeof value === 'boolean' ? (value ? 1 : 0) : Number(value.toFixed(5))}`;

/** Intervalo do "estou aqui" do painel: sem ele o carro para sozinho (failsafe). */
export const HEARTBEAT_MS = 300;

/**
 * Junta pedaços recebidos (o Bluetooth entrega de 20 a 244 bytes por vez)
 * e devolve as linhas completas.
 */
export class LineFramer {
  private buf = '';
  constructor(private readonly maxLen = 8192) {}

  push(chunk: string): string[] {
    this.buf += chunk;
    const parts = this.buf.split(/\r?\n/);
    this.buf = parts.pop() ?? '';
    if (this.buf.length > this.maxLen) this.buf = ''; // lixo sem fim de linha: descarta
    return parts.filter((p) => p.trim().length > 0);
  }

  reset(): void {
    this.buf = '';
  }
}
