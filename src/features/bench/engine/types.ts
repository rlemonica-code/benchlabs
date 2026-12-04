// Tipos do simulador elétrico da bancada.

export type PartId = 'qre' | 'l298' | 'nano' | 'motorL' | 'motorR' | 'bat' | 'rail';

/** Placa na bancada: Nano clássico (5 V) ou Nano ESP32 (3,3 V, Wi-Fi e Bluetooth — a do carro de telemetria). */
export type BoardId = 'nano' | 'esp32';

export type PinRole =
  | 'io' | 'ain' | 'rst' | 'aref'           // Arduino Nano
  | 'boot' | 'vbus'                        // Nano ESP32 (B0/B1 e VBUS)
  | 'pwr5' | 'pwr33' | 'vin' | 'vin12' | 'vcc' // alimentação
  | 'lin' | 'sout'                          // entradas lógicas / saídas de sensor
  | 'gnd' | 'bat+' | 'bat-'                 // terra e bateria
  | 'mout' | 'motor'                        // potência dos motores
  | 'rail+' | 'rail-';                      // barramento (passivo)

export type Dir = readonly [number, number];

export interface Point {
  x: number;
  y: number;
}

export interface PinDef {
  key: string;
  label: string;
  x: number;
  y: number;
  dir: Dir;
  role: PinRole;
  desc: string;
}

export interface PartDef {
  id: PartId;
  short: string;
  name: string;
  w: number;
  h: number;
  desc: string;
  mirror?: boolean;
  pins: PinDef[];
}

export interface PinInfo extends PinDef {
  id: string;
  part: PartId;
  partName: string;
}

export interface Wire {
  id: string;
  a: string;
  b: string;
  color: string;
  pts: Point[];
}

export interface Jumpers {
  EN5V: boolean;
  ENA: boolean;
  ENB: boolean;
}
export type JumperKey = keyof Jumpers;

export type PartPositions = Record<PartId, Point>;

export interface Circuit {
  wires: Wire[];
  jumpers: Jumpers;
  pos: PartPositions;
  board: BoardId;
}

export interface Nets {
  netOf: Record<string, string>;
  members: Record<string, string[]>;
}

export type IssueLevel = 'error' | 'warn' | 'info';

export interface Issue {
  level: IssueLevel;
  title: string;
  detail: string;
  pins: string[];
  blink?: boolean;
}

export interface Task {
  id: string;
  label: string;
  a?: string;
  b?: string;
  any?: [string, string][];
  jumper?: JumperKey;
  want?: boolean;
}

export interface TaskResult extends Task {
  done: boolean;
  pins: string[];
}

export interface TaskGroup {
  title: string;
  items: TaskResult[];
}

export interface Potential {
  v: number;
  ref: string;
  src: string[];
}

export type PowerEvent =
  | { kind: 'short'; net: string; src: string }
  | { kind: 'clash'; net: string; a: string; b: string; va: number; vb: number };

export interface PowerState {
  pot: Record<string, Potential>;
  events: PowerEvent[];
  damaged: Partial<Record<PartId, string>>;
  nanoOn: boolean;
  nanoWhy: string;
  qreOn: boolean;
  l298Logic: boolean;
  dualSupply: boolean;
  l298Vs: number;
  batShort: boolean;
}

export type PinOutput = number | { pwm: number };

export type SensorStatus = 'gnd' | 'vcc' | 'float' | 'off' | 'noref' | 'ir' | 'mix' | 'ok' | 'swap';

export interface SensorReading {
  v: number;
  st: SensorStatus;
  ch?: number;
}

export interface NetVoltage {
  v: number;
  ref: string;
  pwm?: number | null;
}

export interface InputLevel {
  d: number | null;
  src?: string;
  why?: string;
}

export interface MotorState {
  v: number;
  rpm: number;
}

export interface Frame {
  nanoOn: boolean;
  outs: Record<string, PinOutput>;
  emitOn: boolean;
  sensors: { list: SensorReading[]; position: number; phys: number[] };
  L: Record<string, InputLevel>;
  outV: Record<string, number | null>;
  motors: { motorL: MotorState; motorR: MotorState };
  netV: (net: string) => NetVoltage | null;
  diag: Issue[];
  calibrating: boolean;
  leds: { nanoPwr: boolean; nanoL: boolean; l298Pwr: boolean };
  cmd: { vL: number; vR: number };
}

export interface Gains {
  kp: number;
  ki: number;
  kd: number;
  base: number;
}
