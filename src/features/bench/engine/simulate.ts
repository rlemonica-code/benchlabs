// Simulação em tempo real: firmware do Lab + L298N + motores, seguindo a
// fiação REAL montada pelo aluno.
import { clamp, fmtV } from '../../../lib/format';
import { sensorPhysics } from './circuit';
import { ALL_PINS, CAL_TIME, SENSOR_PINS, isGnd, isPwr, partDef, roleOf } from './parts';
import type { BoardId, Frame, Gains, InputLevel, Issue, MotorState, NetVoltage, Nets, PartId, PinOutput, PowerState, SensorReading } from './types';

export const dutyOf = (o: PinOutput | undefined): number => (o && typeof o === 'object' ? o.pwm : o ?? 0);

const L298_INPUTS = ['ENA', 'IN1', 'IN2', 'IN3', 'IN4', 'ENB'] as const;

export interface FrameInput {
  nets: Nets;
  power: PowerState;
  lab: number;
  /** Tempo de firmware desde o boot (s). */
  ft: number;
  /** Posição da fita sob os sensores (0..7000). */
  robotPos: number;
  gains: Gains;
  /** Placa na bancada (muda o nível lógico HIGH: 5 V ou 3,3 V). */
  board?: BoardId;
}

export function simulateFrame({ nets, power, lab, ft, robotPos, gains, board = 'nano' }: FrameInput): Frame {
  const vHigh = board === 'esp32' ? 3.3 : 5;
  const gndPin = (id: string) => isGnd(id, board);
  const pwrPin = (id: string) => isPwr(id, board);
  const N = (id: string) => nets.netOf[id];
  const mem = (net: string) => nets.members[net] ?? [];
  const nanoOn = power.nanoOn;
  const diag: Issue[] = [];
  const outs: Record<string, PinOutput> = {};
  const calibrating = (lab === 1 || lab >= 3) && ft < CAL_TIME;
  const nanoKey = (id: string) => ALL_PINS[id].key;
  const drivenByNano = (id: string) => ALL_PINS[id].part === 'nano' && outs[nanoKey(id)] !== undefined;

  if (nanoOn && lab === 0) {
    outs.D11 = 1;
    outs.D13 = Math.floor(ft * 2) % 2 === 0 ? 1 : 0;
  }
  if (nanoOn && lab === 1) outs.D11 = 1;

  // --- LEDs IR do QRE-8D (CTRL)
  const commonQ = N('qre.GND') === N('nano.GND1');
  const cm = mem(N('qre.CTRL'));
  const ctrlDrv = nanoOn ? cm.find(drivenByNano) : undefined;
  let emitOn = true; // pull-up interno: CTRL solto = LEDs ligados
  if (cm.some(gndPin)) emitOn = false;
  else if (ctrlDrv && commonQ) emitOn = dutyOf(outs[nanoKey(ctrlDrv)]) > 0.5;
  emitOn = emitOn && power.qreOn;

  // --- Leitura dos 8 canais pelo Nano
  const phys = sensorPhysics(robotPos);
  const noise = (k: number) => Math.round((Math.sin(ft * 41 + k * 7.3) * 0.5 + 0.5) * 1000);
  const list: SensorReading[] = SENSOR_PINS.map((pk, k) => {
    const m = mem(N(`nano.${pk}`));
    const s = m.filter((id) => roleOf(id) === 'sout');
    if (m.some(gndPin)) return { v: 0, st: 'gnd' };
    if (m.some(pwrPin)) return { v: 1000, st: 'vcc' };
    if (!s.length) return { v: noise(k), st: 'float' };
    if (!power.qreOn) return { v: 1000, st: 'off' };
    if (!commonQ) return { v: noise(k), st: 'noref' };
    if (!emitOn) return { v: 1000, st: 'ir' };
    const chans = s.map((id) => Number(nanoKey(id).slice(1)) - 1);
    const v = Math.round(chans.reduce((acc, j) => acc + phys[j], 0) / chans.length);
    return { v, st: chans.length > 1 ? 'mix' : chans[0] === k ? 'ok' : 'swap', ch: chans[0] };
  });
  let num = 0, den = 0;
  list.forEach((r, i) => {
    num += r.v * i * 1000;
    den += r.v;
  });
  const position = den > 50 ? Math.round(num / den) : robotPos < 3500 ? 0 : 7000;

  // --- Firmware dos motores
  let vL = 0, vR = 0;
  if (nanoOn && lab >= 2) {
    if (!calibrating) {
      if (lab === 2) {
        const c = ft % 3.3;
        if (c < 1.5) {
          vL = 180;
          vR = 180;
        } else if (c < 2.3) {
          vL = -150;
          vR = 150;
        }
      } else {
        const e = position - 3500;
        if (lab === 3) {
          const corr = Math.trunc(0.05 * e);
          vL = 150 + corr;
          vR = 150 - corr;
        } else {
          const I = clamp(e * 1000, -10000, 10000);
          const pid = gains.kp * e + gains.ki * I;
          vL = gains.base + pid;
          vR = gains.base - pid;
        }
      }
    }
    vL = clamp(Math.round(vL), -255, 255);
    vR = clamp(Math.round(vR), -255, 255);
    outs.A2 = vL >= 0 ? 1 : 0;
    outs.A3 = vL >= 0 ? 0 : 1;
    outs.D5 = { pwm: Math.abs(vL) / 255 };
    outs.A4 = vR >= 0 ? 1 : 0;
    outs.A5 = vR >= 0 ? 0 : 1;
    outs.D6 = { pwm: Math.abs(vR) / 255 };
  }

  // --- Ponte H L298N
  const commonNL = N('l298.GND') === N('nano.GND1');
  const inLevel = (key: string): InputLevel => {
    const net = N(`l298.${key}`);
    const m = mem(net);
    const p = power.pot[net];
    if (p && p.ref === N('l298.GND')) return { d: p.v > 2.5 ? 1 : 0, src: p.v > 2.5 ? '5V fixo' : 'GND' };
    const drv = nanoOn ? m.filter(drivenByNano) : [];
    if (drv.length) {
      if (!commonNL) return { d: null, why: 'sem GND comum' };
      return { d: dutyOf(outs[nanoKey(drv[0])]), src: ALL_PINS[drv[0]].label };
    }
    if (m.some(gndPin)) return { d: 0, src: 'GND' };
    return { d: null, why: 'flutuante (sem sinal)' };
  };
  const L: Record<string, InputLevel> = {};
  for (const k of L298_INPUTS) L[k] = inLevel(k);
  const Vs = power.l298Vs;
  const chan = (en: string, a: string, b: string): [number | null, number | null] => {
    if (!power.l298Logic || Vs < 3) return [null, null];
    const d = L[en].d ?? 0;
    if (d <= 0.001) return [null, null]; // ponte desabilitada: saídas em aberto
    const vm = Math.max(0, Vs - 1.8) * d; // queda típica do L298 ≈ 1,8V
    return [(L[a].d ?? 0) > 0.5 ? vm : 0, (L[b].d ?? 0) > 0.5 ? vm : 0];
  };
  const [o1, o2] = chan('ENA', 'IN1', 'IN2');
  const [o3, o4] = chan('ENB', 'IN3', 'IN4');
  const outV: Record<string, number | null> = { OUT1: o1, OUT2: o2, OUT3: o3, OUT4: o4 };
  const outOf = (id: string) => outV[nanoKey(id)];

  // --- Motores (tensão entre M+ e M−)
  const termV = (id: string): { v: number; ref: string } | null => {
    const net = N(id);
    const o = mem(net).filter((x) => roleOf(x) === 'mout' && outOf(x) != null);
    if (o.length) return { v: outOf(o[0])!, ref: N('l298.GND') };
    const p = power.pot[net];
    return p ? { v: p.v, ref: p.ref } : null;
  };
  const motor = (mm: 'motorL' | 'motorR'): MotorState => {
    const a = termV(`${mm}.P`), b = termV(`${mm}.N`);
    const v = a && b && a.ref === b.ref ? a.v - b.v : 0;
    return { v, rpm: Math.round(clamp((v / 6) * 200, -260, 260)) };
  };
  const motors = { motorL: motor('motorL'), motorR: motor('motorR') };

  // --- Tensão de cada rede (tooltip, multímetro e animação dos fios)
  const netV = (net: string): NetVoltage | null => {
    const p = power.pot[net];
    if (p) return { v: p.v, ref: p.ref };
    const m = mem(net);
    if (nanoOn) {
      const drv = m.find(drivenByNano);
      if (drv) {
        const o = outs[nanoKey(drv)];
        const d = dutyOf(o);
        return { v: vHigh * d, ref: N('nano.GND1'), pwm: typeof o === 'object' ? d : null };
      }
    }
    const om = m.find((id) => roleOf(id) === 'mout' && outOf(id) != null);
    if (om) return { v: outOf(om)!, ref: N('l298.GND') };
    return null;
  };

  // --- Diagnóstico de funcionamento (o que o aluno veria na bancada real)
  if (power.batShort) diag.push({ level: 'error', title: 'BATERIA EM CURTO!', detail: 'BAT+ e BAT− estão no mesmo ponto. Uma Li-ion em curto esquenta e pode pegar fogo. Desligue e corrija já.', pins: ['bat.POS', 'bat.NEG'] });
  for (const ev of power.events) {
    if (ev.kind === 'short') diag.push({ level: 'error', title: `Fonte em curto: ${ev.src}`, detail: 'A saída desta fonte está ligada direto no próprio GND. Ela desliga (ou queima) e nada recebe energia.', pins: mem(ev.net).slice(0, 6) });
    else diag.push({ level: 'error', title: 'Duas fontes diferentes no mesmo fio', detail: `${ev.a} (${fmtV(ev.va)}) está brigando com ${ev.b} (${fmtV(ev.vb)}).`, pins: mem(ev.net).slice(0, 6) });
  }
  for (const [part, why] of Object.entries(power.damaged)) {
    diag.push({ level: 'error', title: `💥 ${partDef(part as PartId, board).name} danificado`, detail: `${why}. Na bancada real esta peça teria queimado.`, pins: [] });
  }
  if (power.dualSupply) diag.push({ level: 'info', title: 'Nano com duas fontes no 5V', detail: 'USB e 5V externo ao mesmo tempo. Funciona, mas o checklist pede desconectar o USB antes de ligar a bateria.', pins: ['nano.V5'] });
  if (!nanoOn) diag.push({ level: 'warn', title: `${partDef('nano', board).short} desligado`, detail: power.nanoWhy, pins: board === 'esp32' ? ['nano.VIN', 'nano.GND1'] : ['nano.V5', 'nano.GND1'] });
  if (lab !== 1) {
    if (Vs < 3) diag.push({ level: 'warn', title: 'Ponte H sem tensão de potência', detail: 'O borne 12V não recebe a bateria (ou o GND não fecha). Confira a chave ON/OFF e os bornes 12V/GND.', pins: ['l298.V12', 'l298.GND'] });
    else if (!power.l298Logic) diag.push({ level: 'warn', title: 'L298N sem 5V lógico', detail: 'Sem o jumper 5V-EN, o borne 5V precisa receber 5V externos.', pins: ['l298.V5'] });
  }
  if (lab >= 2 && nanoOn) {
    for (const k of L298_INPUTS) {
      if (L[k].d == null) diag.push({ level: 'warn', title: `${k} ${L[k].why}`, detail: k.startsWith('EN') ? 'Sem habilitação a ponte fica desligada e o motor não gira.' : 'Sem sinal de sentido, o motor fica parado ou imprevisível.', pins: [`l298.${k}`] });
    }
    if (lab === 2 && !calibrating) {
      for (const [mm, cmd] of [['motorL', vL], ['motorR', vR]] as const) {
        const r = motors[mm].rpm;
        if (cmd !== 0 && r !== 0 && Math.sign(r) !== Math.sign(cmd)) diag.push({ level: 'warn', title: `${partDef(mm, board).name} girando ao contrário`, detail: 'O firmware manda FRENTE e a roda gira para trás: inverta M+ e M− (ou IN1/IN2 / IN3/IN4).', pins: [`${mm}.P`, `${mm}.N`] });
      }
    }
  }
  if (lab !== 2) {
    if (!power.qreOn) diag.push({ level: 'warn', title: 'QRE-8D sem alimentação', detail: 'VCC e GND do sensor precisam receber 5V e GND.', pins: ['qre.VCC', 'qre.GND'] });
    else if (!emitOn) diag.push({ level: 'warn', title: 'LEDs IR do QRE-8D apagados', detail: 'O CTRL está em LOW/GND. Ligue o CTRL no D11.', pins: ['qre.CTRL'] });
  }
  if (lab === 1 || lab >= 3) {
    list.forEach((r, k) => {
      const pk = SENSOR_PINS[k];
      if (r.st === 'swap' && r.ch != null) diag.push({ level: 'warn', title: `Canal trocado: ${pk} está lendo S${r.ch + 1}`, detail: `O firmware espera S${k + 1} no pino ${pk}. A posição da linha sai errada.`, pins: [`nano.${pk}`, `qre.S${r.ch + 1}`] });
      if (r.st === 'float') diag.push({ level: 'info', title: `${pk} flutuando (sem sensor)`, detail: 'Pino de entrada solto lê valores aleatórios (ruído).', pins: [`nano.${pk}`] });
    });
  }

  return {
    nanoOn, outs, emitOn, sensors: { list, position, phys }, L, outV, motors, netV, diag, calibrating,
    leds: { nanoPwr: nanoOn, nanoL: nanoOn && outs.D13 === 1, l298Pwr: power.l298Logic },
    cmd: { vL, vR },
  };
}
