// Fiação do carro virtual. Ela pode vir da montagem que o aluno fez na
// Bancada: um fio esquecido lá vira um fio solto no carro, e o check de box da
// aba Telemetria aponta o mesmo fio — assim as duas telas contam a mesma história.
import { buildNets } from '../../bench/engine/circuit';
import { SENSOR_MAP } from '../../bench/engine/parts';
import type { BoardId, Jumpers, Wire } from '../../bench/engine/types';
import type { WireId } from './protocol';

/** Estado físico da fiação (o que está de fato ligado no carro). */
export interface HwState {
  /** Fios soltos ou desconectados. */
  loose: ReadonlySet<WireId>;
  /** Fios do motor ligados ao contrário nas saídas OUT1/OUT2 (A) e OUT3/OUT4 (B). */
  invA: boolean;
  invB: boolean;
  /** Saídas A e B da ponte H ligadas aos motores trocados (A → motor direito). */
  swapMotors: boolean;
  /** Barra de sensores com a ordem invertida (S1 onde deveria estar o S8). */
  sensorReversed: boolean;
  /** Jumper ENA/ENB esquecido na L298N: motor sempre na velocidade máxima. */
  jumperENA: boolean;
  jumperENB: boolean;
  /** Canal físico (0..7) com mau contato intermitente; −1 = nenhum. */
  badContact: number;
  /** Conector da bateria com mau contato (tensão cai de vez em quando). */
  batteryConnector: boolean;
}

export const PERFECT_HW: HwState = {
  loose: new Set(), invA: false, invB: false, swapMotors: false, sensorReversed: false,
  jumperENA: false, jumperENB: false, badContact: -1, batteryConnector: false,
};

export interface WiringReport {
  hw: HwState;
  /** O que o aluno precisa saber sobre a montagem (em português, para a tela). */
  notes: string[];
  /** O Nano está alimentado na montagem (sem isso o carro nem liga). */
  nanoPowered: boolean;
  /** Placa montada na Bancada (o carro de telemetria usa o Nano ESP32). */
  board: BoardId;
}

type Match = 'ok' | 'inv' | null;

/**
 * Lê a montagem da Bancada (mesma pinagem do Lab 04) e descreve o carro
 * que ela formaria. Compara por PONTO ELÉTRICO, como os gabaritos da Bancada.
 */
export function wiringFromCircuit(circuit: { wires: Wire[]; jumpers: Jumpers; board?: BoardId }): WiringReport {
  const board: BoardId = circuit.board === 'esp32' ? 'esp32' : 'nano';
  const nets = buildNets(circuit.wires, circuit.jumpers);
  const same = (a: string, b: string): boolean => nets.netOf[a] !== undefined && nets.netOf[a] === nets.netOf[b];
  const loose = new Set<WireId>();
  const notes: string[] = [];

  // Canais do sensor: na ordem certa, na ordem invertida (barra ao contrário) ou soltos
  const direct = SENSOR_MAP.map(([s, p]) => same(`qre.${s}`, `nano.${p}`));
  const reversed = SENSOR_MAP.every(([s], i) => same(`qre.${s}`, `nano.${SENSOR_MAP[7 - i][1]}`));
  const sensorReversed = reversed && !direct.every(Boolean);
  if (sensorReversed) notes.push('Os canais S1…S8 estão ligados na ordem invertida.');
  else SENSOR_MAP.forEach(([s], i) => { if (!direct[i]) loose.add(s as WireId); });

  if (!(same('qre.VCC', 'nano.V5') || same('qre.VCC', 'nano.V33'))) loose.add('SVCC');
  if (!same('qre.GND', 'nano.GND1')) loose.add('SGND');

  // Linhas de controle Nano → L298N
  const jumperENA = circuit.jumpers.ENA;
  const jumperENB = circuit.jumpers.ENB;
  if (jumperENA) notes.push('O jumper ENA continua na L298N: o motor esquerdo ignora o PWM.');
  else if (!same('nano.D5', 'l298.ENA')) loose.add('ENA');
  if (jumperENB) notes.push('O jumper ENB continua na L298N: o motor direito ignora o PWM.');
  else if (!same('nano.D6', 'l298.ENB')) loose.add('ENB');
  const ctrl: [WireId, string, string][] = [['IN1', 'nano.A2', 'l298.IN1'], ['IN2', 'nano.A3', 'l298.IN2'], ['IN3', 'nano.A4', 'l298.IN3'], ['IN4', 'nano.A5', 'l298.IN4']];
  for (const [id, a, b] of ctrl) if (!same(a, b)) loose.add(id);

  // Motores: polaridade e lado
  const match = (o1: string, o2: string, m: 'motorL' | 'motorR'): Match =>
    same(o1, `${m}.P`) && same(o2, `${m}.N`) ? 'ok' : same(o1, `${m}.N`) && same(o2, `${m}.P`) ? 'inv' : null;
  const aL = match('l298.OUT1', 'l298.OUT2', 'motorL'), aR = match('l298.OUT1', 'l298.OUT2', 'motorR');
  const bR = match('l298.OUT3', 'l298.OUT4', 'motorR'), bL = match('l298.OUT3', 'l298.OUT4', 'motorL');
  let invA = false, invB = false, swapMotors = false;
  if (aL && bR) {
    invA = aL === 'inv';
    invB = bR === 'inv';
  } else if (aR && bL) {
    swapMotors = true;
    invA = aR === 'inv';
    invB = bL === 'inv';
    notes.push('OUT1/OUT2 vão no motor direito e OUT3/OUT4 no esquerdo (motores trocados).');
  } else {
    if (aL ?? aR) invA = (aL ?? aR) === 'inv';
    else loose.add('OUTE');
    if (bR ?? bL) invB = (bR ?? bL) === 'inv';
    else loose.add('OUTD');
  }
  if (invA) notes.push('Os fios do motor em OUT1/OUT2 estão invertidos (M+ ↔ M−).');
  if (invB) notes.push('Os fios do motor em OUT3/OUT4 estão invertidos (M+ ↔ M−).');

  // Potência
  if (!(same('bat.POS', 'l298.V12') && same('bat.NEG', 'l298.GND'))) loose.add('V12');
  if (!same('l298.GND', 'nano.GND1')) loose.add('GNDC');
  let nanoPowered: boolean;
  if (board === 'esp32') {
    // Nano ESP32: só o VIN (6–21 V) alimenta a placa; o VBUS não é entrada
    nanoPowered = same('bat.POS', 'nano.VIN') && same('bat.NEG', 'nano.GND1');
    if (!nanoPowered) notes.push('O Nano ESP32 não recebe alimentação na montagem: ligue BAT+ → VIN (e o GND comum).');
    if (same('l298.V5', 'nano.V5')) notes.push('O 5V da L298N está no VBUS do Nano ESP32: o VBUS não é entrada, retire esse fio.');
    if (same('qre.VCC', 'l298.V5') || same('qre.VCC', 'nano.V5')) notes.push('O QRE-8D está no 5V: com o Nano ESP32 ele precisa ir no 3V3.');
  } else {
    nanoPowered = same('bat.POS', 'nano.VIN') || (circuit.jumpers.EN5V && same('l298.V5', 'nano.V5') && !loose.has('V12'));
    if (!nanoPowered) notes.push('O Nano não recebe alimentação na montagem (5V da L298N ou BAT+ → VIN).');
    notes.push('A Bancada está com o Nano clássico, mas o carro de telemetria usa o Nano ESP32 (Wi-Fi/BLE, 3,3 V). Troque a placa na Bancada para montar como no carro.');
  }

  return {
    hw: { ...PERFECT_HW, loose, invA, invB, swapMotors, sensorReversed, jumperENA, jumperENB },
    notes,
    nanoPowered,
    board,
  };
}

/** Lista curta do que há de errado na fiação (para resumos na tela). */
export function hwProblems(hw: HwState): string[] {
  const out: string[] = [];
  if (hw.loose.size) out.push(`${hw.loose.size} fio${hw.loose.size > 1 ? 's' : ''} solto${hw.loose.size > 1 ? 's' : ''}`);
  if (hw.invA || hw.invB) out.push('motor com polaridade invertida');
  if (hw.swapMotors) out.push('motores trocados');
  if (hw.sensorReversed) out.push('sensor ao contrário');
  if (hw.jumperENA || hw.jumperENB) out.push('jumper ENA/ENB esquecido');
  if (hw.badContact >= 0) out.push('mau contato no sensor');
  if (hw.batteryConnector) out.push('conector da bateria frouxo');
  return out;
}
