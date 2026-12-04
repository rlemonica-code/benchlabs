// Catálogo de peças da bancada (estilo Tinkercad): cada pino tem posição local,
// direção de saída do fio e um "papel" elétrico usado pelo simulador.
import type { BoardId, Jumpers, PartDef, PartId, PartPositions, PinDef, PinInfo, PinRole, Task } from './types';

export const PIN_PITCH = 12;
export const PWM_PINS = ['D3', 'D5', 'D6', 'D9', 'D10', 'D11'];

/** Tensão máxima suportada por papel de pino (acima disso a peça queima). */
export const ROLE_MAXV: Partial<Record<PinRole, number>> = {
  io: 5.5, ain: 5.5, rst: 5.5, aref: 5.5, pwr5: 5.6, pwr33: 3.6, vin: 20, vin12: 35, vcc: 5.6, lin: 5.5, sout: 5.5,
  boot: 3.6, vbus: 5.6,
};
export const PWR_ROLES: PinRole[] = ['bat+', 'pwr5', 'pwr33', 'vin', 'vin12', 'vcc', 'vbus'];
export const GND_ROLES: PinRole[] = ['gnd', 'bat-'];

type PinTuple = readonly [key: string, label: string, role: PinRole];

const NANO_LEFT: PinTuple[] = [
  ['D12', 'D12', 'io'], ['D11', 'D11~', 'io'], ['D10', 'D10~', 'io'], ['D9', 'D9~', 'io'],
  ['D8', 'D8', 'io'], ['D7', 'D7', 'io'], ['D6', 'D6~', 'io'], ['D5', 'D5~', 'io'],
  ['D4', 'D4', 'io'], ['D3', 'D3~', 'io'], ['D2', 'D2', 'io'], ['GND1', 'GND', 'gnd'],
  ['RST1', 'RST', 'rst'], ['D0', 'RX0', 'io'], ['D1', 'TX1', 'io'],
];
const NANO_RIGHT: PinTuple[] = [
  ['D13', 'D13', 'io'], ['V33', '3V3', 'pwr33'], ['AREF', 'REF', 'aref'], ['A0', 'A0', 'io'],
  ['A1', 'A1', 'io'], ['A2', 'A2', 'io'], ['A3', 'A3', 'io'], ['A4', 'A4', 'io'],
  ['A5', 'A5', 'io'], ['A6', 'A6', 'ain'], ['A7', 'A7', 'ain'], ['V5', '5V', 'pwr5'],
  ['RST2', 'RST', 'rst'], ['GND2', 'GND', 'gnd'], ['VIN', 'VIN', 'vin'],
];

export const nanoPinDesc = (key: string, role: PinRole): string => {
  if (role === 'gnd') return 'Terra (0V) — referência comum de todo o circuito.';
  if (role === 'pwr5') return 'Linha de 5V: é SAÍDA quando o Nano está no USB/VIN, ou ENTRADA de 5V externos (ex.: 5V da L298N).';
  if (role === 'pwr33') return 'Saída de 3,3V (máx. ~50 mA). Nunca ligue em 5V.';
  if (role === 'vin') return 'Entrada de 7–12V para o regulador interno do Nano.';
  if (role === 'rst') return 'Reset: nível LOW reinicia a placa.';
  if (role === 'aref') return 'Referência de tensão do conversor analógico.';
  if (role === 'ain') return 'Somente entrada ANALÓGICA — não funciona como pino digital!';
  if (key === 'D0' || key === 'D1') return 'Serial (RX/TX) — compartilhado com o USB. Evite usar.';
  if (key.startsWith('A')) return `Entrada analógica / E/S digital (D${14 + Number(key.slice(1))}).`;
  if (PWM_PINS.includes(key)) return 'E/S digital com PWM (~): aceita analogWrite(0..255).';
  if (key === 'D13') return 'E/S digital — ligado ao LED "L" da placa.';
  return 'E/S digital (pinMode / digitalWrite / digitalRead).';
};

const QRE_HEADER: [string, string, PinRole, string][] = [
  ['VCC', 'VCC', 'vcc', 'Alimentação 5V do sensor.'],
  ['GND', 'GND', 'gnd', 'Terra do sensor — precisa ser COMUM com o GND do Nano.'],
  ['CTRL', 'CTRL', 'lin', 'Controle dos LEDs IR (LEDON). Desconectado = LEDs ligados (pull-up).'],
  ...Array.from({ length: 8 }, (_, i): [string, string, PinRole, string] => [
    `S${i + 1}`, `S${i + 1}`, 'sout',
    `Canal ${i + 1}${i === 0 ? ' (extremo esquerdo)' : i === 7 ? ' (extremo direito)' : ''} — saída RC (tempo de descarga).`,
  ]),
];

function motorPart(id: PartId, short: string, name: string, mirror: boolean): PartDef {
  const w = 160;
  const mx = (x: number) => (mirror ? w - x : x);
  const dx = mirror ? -1 : 1;
  return {
    id, short, name, w, h: 78, mirror,
    desc: 'Motor DC com caixa de redução 1:48 (3–6V, ~200 mA). Ligue SEMPRE nas saídas OUT da Ponte H — nunca direto no Arduino.',
    pins: [
      { key: 'P', label: 'M+', x: mx(157), y: 31, dir: [dx, 0], role: 'motor', desc: 'Terminal + do motor (fio vermelho).' },
      { key: 'N', label: 'M−', x: mx(157), y: 47, dir: [dx, 0], role: 'motor', desc: 'Terminal − do motor (fio preto).' },
    ],
  };
}

const nanoPins = (side: PinTuple[], x: number, dx: number): PinDef[] =>
  side.map(([key, label, role], i) => ({ key, label, role, desc: nanoPinDesc(key, role), x, y: 36 + i * PIN_PITCH, dir: [dx, 0] as const }));

export const PART_DEFS: Record<PartId, PartDef> = {
  qre: {
    id: 'qre', short: 'QRE-8D', name: 'Barra QRE-8D Digital (RoboCore)', w: 400, h: 70,
    desc: '8 sensores de refletância IR com leitura digital por tempo de descarga (RC). Alimentação 5V. Arraste a fita preta no piso para mudar o que os sensores "veem".',
    pins: QRE_HEADER.map(([key, label, role, desc], i) => ({ key, label, role, desc, x: 130 + i * 14, y: 64, dir: [0, 1] as const })),
  },
  l298: {
    id: 'l298', short: 'L298N', name: 'Driver Ponte H L298N', w: 176, h: 190,
    desc: 'Ponte H dupla. Bornes 12V/GND recebem a bateria; OUT1/OUT2 vão ao Motor A e OUT3/OUT4 ao Motor B. Clique nos jumpers (5V-EN, ENA, ENB) para colocar/retirar.',
    pins: [
      { key: 'OUT1', label: 'OUT1', x: 4, y: 88, dir: [-1, 0], role: 'mout', desc: 'Saída 1 do Motor A (tensão da bateria).' },
      { key: 'OUT2', label: 'OUT2', x: 4, y: 108, dir: [-1, 0], role: 'mout', desc: 'Saída 2 do Motor A (tensão da bateria).' },
      { key: 'OUT3', label: 'OUT3', x: 172, y: 88, dir: [1, 0], role: 'mout', desc: 'Saída 3 do Motor B (tensão da bateria).' },
      { key: 'OUT4', label: 'OUT4', x: 172, y: 108, dir: [1, 0], role: 'mout', desc: 'Saída 4 do Motor B (tensão da bateria).' },
      { key: 'V12', label: '12V', x: 22, y: 186, dir: [0, 1], role: 'vin12', desc: 'Entrada de potência dos motores (5–35V). A bateria (+) vem aqui.' },
      { key: 'GND', label: 'GND', x: 44, y: 186, dir: [0, 1], role: 'gnd', desc: 'Terra da Ponte H — precisa ser COMUM com o GND do Nano.' },
      { key: 'V5', label: '5V', x: 66, y: 186, dir: [0, 1], role: 'pwr5', desc: 'Com jumper 5V-EN: SAÍDA 5V regulada (pode alimentar o Nano). Sem o jumper: ENTRADA de 5V lógica.' },
      { key: 'ENA', label: 'ENA', x: 100, y: 184, dir: [0, 1], role: 'lin', desc: 'Habilita/velocidade do Motor A (PWM). Retire o jumper ENA para controlar pelo Nano.' },
      { key: 'IN1', label: 'IN1', x: 112, y: 184, dir: [0, 1], role: 'lin', desc: 'Sentido do Motor A (com IN2).' },
      { key: 'IN2', label: 'IN2', x: 124, y: 184, dir: [0, 1], role: 'lin', desc: 'Sentido do Motor A (com IN1).' },
      { key: 'IN3', label: 'IN3', x: 136, y: 184, dir: [0, 1], role: 'lin', desc: 'Sentido do Motor B (com IN4).' },
      { key: 'IN4', label: 'IN4', x: 148, y: 184, dir: [0, 1], role: 'lin', desc: 'Sentido do Motor B (com IN3).' },
      { key: 'ENB', label: 'ENB', x: 160, y: 184, dir: [0, 1], role: 'lin', desc: 'Habilita/velocidade do Motor B (PWM). Retire o jumper ENB para controlar pelo Nano.' },
    ],
  },
  nano: {
    id: 'nano', short: 'Nano', name: 'Arduino Nano (ATmega328P)', w: 96, h: 216,
    desc: 'Microcontrolador da equipe. Clique no conector USB para ligar/desligar o cabo. Os pinos ficam exatamente na ordem da placa real.',
    pins: [...nanoPins(NANO_LEFT, 9, -1), ...nanoPins(NANO_RIGHT, 87, 1)],
  },
  motorL: motorPart('motorL', 'Motor Esq', 'Motor Esquerdo (A)', false),
  motorR: motorPart('motorR', 'Motor Dir', 'Motor Direito (B)', true),
  bat: {
    id: 'bat', short: 'Bateria', name: 'Bateria 2S Li-ion 7,4V', w: 160, h: 92,
    desc: 'Pack 2S (2× 18650). Use a chave ON/OFF: monte sempre com a bateria DESLIGADA e só ligue depois de conferir.',
    pins: [
      { key: 'POS', label: 'BAT+', x: 26, y: 2, dir: [0, -1], role: 'bat+', desc: 'Polo positivo (+7,4V). Vai no borne 12V da L298N (ou no VIN do Nano).' },
      { key: 'NEG', label: 'BAT−', x: 54, y: 2, dir: [0, -1], role: 'bat-', desc: 'Polo negativo (0V) — o GND de todo o robô.' },
    ],
  },
  rail: {
    id: 'rail', short: 'Barramento', name: 'Barramento de Alimentação (mini protoboard)', w: 196, h: 52,
    desc: 'Todos os furos da linha + são o mesmo ponto elétrico; o mesmo vale para a linha −. Ótimo para distribuir 5V e GND.',
    pins: [
      ...Array.from({ length: 10 }, (_, i): PinDef => ({ key: `P${i}`, label: '+', x: 22 + i * 17, y: 14, dir: [0, -1], role: 'rail+', desc: 'Trilha + (todos os furos desta linha estão ligados entre si).' })),
      ...Array.from({ length: 10 }, (_, i): PinDef => ({ key: `N${i}`, label: '−', x: 22 + i * 17, y: 38, dir: [0, 1], role: 'rail-', desc: 'Trilha − (todos os furos desta linha estão ligados entre si).' })),
    ],
  },
};

export const PART_ORDER: PartId[] = ['rail', 'bat', 'motorL', 'motorR', 'l298', 'qre', 'nano'];

export const ALL_PINS: Record<string, PinInfo> = {};
for (const def of Object.values(PART_DEFS)) {
  for (const p of def.pins) {
    const id = `${def.id}.${p.key}`;
    ALL_PINS[id] = { ...p, id, part: def.id, partName: def.name };
  }
}
export const PIN_IDS = Object.keys(ALL_PINS);

/** Ligações internas fixas das placas (cobre/trilhas). */
export const INTERNAL_LINKS: [string, string][] = [
  ['nano.GND1', 'nano.GND2'], ['nano.RST1', 'nano.RST2'],
  ...Array.from({ length: 9 }, (_, i): [string, string] => [`rail.P${i}`, `rail.P${i + 1}`]),
  ...Array.from({ length: 9 }, (_, i): [string, string] => [`rail.N${i}`, `rail.N${i + 1}`]),
];

export const INITIAL_POS: PartPositions = {
  qre: { x: 300, y: 60 }, l298: { x: 200, y: 250 }, motorL: { x: 16, y: 290 }, motorR: { x: 396, y: 290 },
  nano: { x: 640, y: 200 }, bat: { x: 190, y: 540 }, rail: { x: 430, y: 560 },
};
export const DEFAULT_JUMPERS: Jumpers = { EN5V: true, ENA: true, ENB: true };

export const WIRE_COLORS: { c: string; n: string }[] = [
  { c: '#1f2937', n: 'Preto (GND)' }, { c: '#dc2626', n: 'Vermelho (VCC)' }, { c: '#f97316', n: 'Laranja (Motores)' },
  { c: '#eab308', n: 'Amarelo (PWM)' }, { c: '#16a34a', n: 'Verde (Direção)' }, { c: '#06b6d4', n: 'Ciano (Sensores)' },
  { c: '#2563eb', n: 'Azul' }, { c: '#9333ea', n: 'Roxo (Controle)' }, { c: '#ec4899', n: 'Rosa' },
  { c: '#92400e', n: 'Marrom' }, { c: '#9ca3af', n: 'Cinza' }, { c: '#f8fafc', n: 'Branco' },
];

// ---------------------------------------------------------------------------
// Tarefas de ligação por Lab — validadas por PONTO ELÉTRICO (rede), não por fio.
// ---------------------------------------------------------------------------
const TASKS_POWER: Task[] = [
  { id: 'p1', a: 'bat.POS', b: 'l298.V12', label: 'Bateria (+) → borne 12V da L298N' },
  { id: 'p2', a: 'bat.NEG', b: 'l298.GND', label: 'Bateria (−) → borne GND da L298N' },
  { id: 'p3', a: 'l298.GND', b: 'nano.GND1', label: 'GND COMUM: GND da L298N → GND do Nano' },
  { id: 'p4', any: [['l298.V5', 'nano.V5'], ['bat.POS', 'nano.VIN']], label: 'Alimentar o Nano: 5V da L298N → 5V do Nano (ou BAT+ → VIN)' },
];
const TASKS_QRE_PWR: Task[] = [
  { id: 'q1', a: 'nano.V5', b: 'qre.VCC', label: '5V → VCC do QRE-8D' },
  { id: 'q2', a: 'nano.GND2', b: 'qre.GND', label: 'GND → GND do QRE-8D' },
  { id: 'q3', a: 'nano.D11', b: 'qre.CTRL', label: 'D11 → CTRL (LEDs IR)' },
];
export const SENSOR_MAP: [string, string][] = [['S1', 'D2'], ['S2', 'D3'], ['S3', 'D4'], ['S4', 'D7'], ['S5', 'D8'], ['S6', 'D12'], ['S7', 'A0'], ['S8', 'A1']];
export const SENSOR_PINS = SENSOR_MAP.map(([, p]) => p);
const TASKS_SENSORS: Task[] = SENSOR_MAP.map(([s, p], i) => ({ id: `s${i + 1}`, a: `nano.${p}`, b: `qre.${s}`, label: `Canal ${s} → pino ${p}` }));
const TASKS_MOTORS: Task[] = [
  { id: 'm1', a: 'nano.D5', b: 'l298.ENA', label: 'D5 (PWM) → ENA (velocidade Motor A)' },
  { id: 'm2', a: 'nano.A2', b: 'l298.IN1', label: 'A2 → IN1' },
  { id: 'm3', a: 'nano.A3', b: 'l298.IN2', label: 'A3 → IN2' },
  { id: 'm4', a: 'nano.A4', b: 'l298.IN3', label: 'A4 → IN3' },
  { id: 'm5', a: 'nano.A5', b: 'l298.IN4', label: 'A5 → IN4' },
  { id: 'm6', a: 'nano.D6', b: 'l298.ENB', label: 'D6 (PWM) → ENB (velocidade Motor B)' },
  { id: 'j1', jumper: 'ENA', want: false, label: 'Retirar o jumper ENA da L298N' },
  { id: 'j2', jumper: 'ENB', want: false, label: 'Retirar o jumper ENB da L298N' },
  { id: 'w1', a: 'l298.OUT1', b: 'motorL.P', label: 'OUT1 → Motor Esquerdo (M+)' },
  { id: 'w2', a: 'l298.OUT2', b: 'motorL.N', label: 'OUT2 → Motor Esquerdo (M−)' },
  { id: 'w3', a: 'l298.OUT3', b: 'motorR.P', label: 'OUT3 → Motor Direito (M+)' },
  { id: 'w4', a: 'l298.OUT4', b: 'motorR.N', label: 'OUT4 → Motor Direito (M−)' },
];
export type Group = [title: string, tasks: Task[]];
const G_POWER: Group = ['Alimentação & GND comum', TASKS_POWER];
const G_QRE: Group = ['Alimentação do sensor', TASKS_QRE_PWR];
const G_SENS: Group = ['Canais S1..S8 do QRE-8D', TASKS_SENSORS];
const G_MOT: Group = ['Ponte H & motores', TASKS_MOTORS];
export const LAB_TASK_GROUPS: Record<number, Group[]> = {
  0: [G_POWER, G_QRE],
  1: [G_POWER, G_QRE, G_SENS],
  2: [G_POWER, G_MOT],
  3: [G_POWER, G_QRE, G_SENS, G_MOT],
  4: [G_POWER, G_QRE, G_SENS, G_MOT],
};

/** O que o firmware de cada Lab configura como SAÍDA no Nano. */
const MOTOR_OUT_PINS = ['D5', 'D6', 'A2', 'A3', 'A4', 'A5'];
export const FIRMWARE_OUTPUTS: Record<number, string[]> = { 0: ['D13', 'D11'], 1: ['D11'], 2: MOTOR_OUT_PINS, 3: MOTOR_OUT_PINS, 4: MOTOR_OUT_PINS };
export const CAL_TIME = 2.0; // calibração acelerada no simulador (s)

export const BOOT_MSGS: Record<number, [text: string, type: 'rx' | 'sys'][]> = {
  0: [
    ['====================================', 'rx'],
    ['  BANCADA INICIALIZADA COM SUCESSO  ', 'rx'],
    ['  Verifique se o GND eh Comum!     ', 'rx'],
    ['====================================', 'rx'],
  ],
  1: [
    ['Iniciando Calibracao... Passe o robo sobre a linha preta/branca!', 'rx'],
    ['[SIM] Calibração acelerada: 2 s (no robô real ≈ 10 s).', 'sys'],
  ],
  2: [['[SIM] firmware_lab02: frente 1,5 s → giro tank 0,8 s → parado 1 s (este firmware não usa a Serial).', 'sys']],
  3: [['[SIM] Calibrando sensores (acelerado: 2 s)...', 'sys']],
  4: [['[SIM] Calibrando sensores (acelerado: 2 s)... ganhos PID vêm da aba Pista F1 & PID.', 'sys']],
};

// ---------------------------------------------------------------------------
// Placas: Nano clássico (5 V) × Nano ESP32 (3,3 V). Mesmo formato e mesmas
// posições de pino; mudam a tensão lógica, o pino 5V (vira VBUS), REF/RST
// (viram B0/B1) e A6/A7 (no ESP32 também são digitais).
// ---------------------------------------------------------------------------
export const BOARDS: Record<BoardId, { name: string; short: string; logic: string; desc: string }> = {
  nano: {
    name: 'Arduino Nano (ATmega328P)', short: 'Nano', logic: '5 V',
    desc: 'Microcontrolador dos Labs 00–04 (lógica de 5 V). Clique no conector USB para ligar/desligar o cabo. Os pinos ficam exatamente na ordem da placa real.',
  },
  esp32: {
    name: 'Arduino Nano ESP32 (ESP32-S3)', short: 'Nano ESP32', logic: '3,3 V',
    desc: 'A placa do carro de telemetria: Wi-Fi e Bluetooth, lógica de 3,3 V (os pinos NÃO toleram 5 V). Alimente pelo VIN (6–21 V); o VBUS só tem 5 V quando o cabo USB está ligado.',
  },
};
export const isBoardId = (v: unknown): v is BoardId => v === 'nano' || v === 'esp32';

const ESP32_IO_DESC = 'E/S digital de 3,3 V (não tolera 5 V). No ESP32, qualquer pino faz PWM.';
const ESP32_PINS: Record<string, Partial<Pick<PinDef, 'label' | 'role' | 'desc'>>> = {
  AREF: { label: 'B0', role: 'boot', desc: 'B0 (BOOT0): pino de modo de inicialização do ESP32. Deixe livre ou use só como saída.' },
  RST2: { label: 'B1', role: 'boot', desc: 'B1 (BOOT1): ligado ao GND no reset, o ESP32 entra em modo de gravação e não roda o programa. Deixe livre.' },
  V5: { label: 'VBUS', role: 'vbus', desc: 'VBUS: os 5 V da USB, só quando o cabo está ligado. NÃO é entrada de alimentação: não ligue o 5V da L298N aqui.' },
  V33: { desc: 'Saída de 3,3 V do regulador do Nano ESP32: é aqui que o QRE-8D é alimentado.' },
  VIN: { desc: 'Entrada de 6–21 V: no carro, a bateria (+) vai aqui.' },
  A6: { role: 'io', desc: `Entrada analógica / ${ESP32_IO_DESC}` },
  A7: { role: 'io', desc: `Entrada analógica / ${ESP32_IO_DESC}` },
};

/** Informação de um pino conforme a placa escolhida na bancada. */
export function pinOf(id: string, board: BoardId = 'nano'): PinInfo {
  const p = ALL_PINS[id];
  if (board !== 'esp32' || !p || p.part !== 'nano') return p;
  const o = ESP32_PINS[p.key];
  const role = o?.role ?? p.role;
  const label = o?.label ?? p.label.replace('~', '');
  const desc = o?.desc ?? (role === 'io' ? (p.key.startsWith('A') ? `Entrada analógica / ${ESP32_IO_DESC}` : ESP32_IO_DESC) : p.desc);
  return { ...p, label, role, desc, partName: BOARDS[board].name };
}

const DEF_CACHE = new Map<string, PartDef>();
/** Definição da peça conforme a placa (só o Nano muda). */
export function partDef(id: PartId, board: BoardId = 'nano'): PartDef {
  if (id !== 'nano' || board !== 'esp32') return PART_DEFS[id];
  const k = `${id}:${board}`;
  let d = DEF_CACHE.get(k);
  if (!d) {
    const base = PART_DEFS.nano;
    d = { ...base, name: BOARDS[board].name, short: BOARDS[board].short, desc: BOARDS[board].desc, pins: base.pins.map((p) => ({ ...p, ...pinOf(`nano.${p.key}`, board), x: p.x, y: p.y })) };
    DEF_CACHE.set(k, d);
  }
  return d;
}

/** Tensão máxima que o pino aguenta (no ESP32, os pinos de sinal param em 3,6 V). */
export function maxVOf(id: string, board: BoardId = 'nano'): number | undefined {
  const p = pinOf(id, board);
  if (board === 'esp32' && p.part === 'nano' && (['io', 'ain', 'rst', 'aref', 'boot'] as PinRole[]).includes(p.role)) return 3.6;
  return ROLE_MAXV[p.role];
}

/** Tarefas do Lab conforme a placa: no ESP32 o Nano vai no VIN e o QRE-8D no 3V3. */
export function labTaskGroups(lab: number, board: BoardId = 'nano'): Group[] {
  const groups = LAB_TASK_GROUPS[lab] ?? [];
  if (board !== 'esp32') return groups;
  return groups.map(([title, list]): Group => [title, list.map((t) => {
    if (t.id === 'p4') return { id: 'p4', a: 'bat.POS', b: 'nano.VIN', label: 'Alimentar o Nano ESP32: BAT+ → VIN (6–21 V)' };
    if (t.id === 'q1') return { id: 'q1', a: 'nano.V33', b: 'qre.VCC', label: '3V3 → VCC do QRE-8D (lógica de 3,3 V)' };
    return t;
  })]);
}

// ---------------------------------------------------------------------------
// Utilitários de pinos
// ---------------------------------------------------------------------------
export const roleOf = (id: string, board: BoardId = 'nano'): PinRole => pinOf(id, board).role;
export const isGnd = (id: string, board: BoardId = 'nano'): boolean => GND_ROLES.includes(roleOf(id, board));
export const isPwr = (id: string, board: BoardId = 'nano'): boolean => PWR_ROLES.includes(roleOf(id, board));
export const pinShort = (id: string, board: BoardId = 'nano'): string => {
  const p = pinOf(id, board);
  if (!p) return id;
  if (p.part === 'rail') return `Barramento ${p.label}`;
  return `${partDef(p.part, board).short} ${p.label}`;
};
export const pinNames = (ids: string[], board: BoardId = 'nano'): string => Array.from(new Set(ids.map((id) => pinShort(id, board)))).join(', ');
