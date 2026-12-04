import { describe, expect, it } from 'vitest';
import { buildNets, evalTasks, lintCircuit, solvePower } from './circuit';
import { DEFAULT_JUMPERS, labTaskGroups, maxVOf, partDef, pinOf, pinShort } from './parts';
import { simulateFrame } from './simulate';
import { wiringFromCircuit } from '../../telemetry/engine/wiring';
import type { BoardId, Jumpers, Wire } from './types';

/** Gabarito de um Lab para a placa escolhida (as mesmas ligações do "Auto-montar"). */
function gabarito(lab: number, board: BoardId): { wires: Wire[]; jumpers: Jumpers } {
  const pairs: { a: string; b: string }[] = [];
  const jumpers: Jumpers = { ...DEFAULT_JUMPERS, ...(lab >= 2 ? { ENA: false, ENB: false } : {}) };
  for (const [, list] of labTaskGroups(lab, board)) {
    for (const t of list) {
      if (t.jumper) continue;
      const [a, b] = t.any ? t.any[0] : [t.a!, t.b!];
      if (!pairs.some((w) => (w.a === a && w.b === b) || (w.a === b && w.b === a))) pairs.push({ a, b });
    }
  }
  return { wires: pairs.map((p, i) => ({ id: `w${i}`, a: p.a, b: p.b, color: '#000000', pts: [] })), jumpers };
}
const wire = (a: string, b: string): Wire => ({ id: `${a}-${b}`, a, b, color: '#000000', pts: [] });
const errors = (wires: Wire[], jumpers: Jumpers, lab: number, board: BoardId) =>
  lintCircuit(buildNets(wires, jumpers), jumpers, lab, board).filter((i) => i.level === 'error');

describe('placa Nano ESP32 na Bancada', () => {
  it('pinos mudam de nome: REF → B0, RST → B1, 5V → VBUS', () => {
    expect(pinOf('nano.AREF', 'esp32').label).toBe('B0');
    expect(pinOf('nano.RST2', 'esp32').label).toBe('B1');
    expect(pinOf('nano.V5', 'esp32').label).toBe('VBUS');
    expect(pinShort('nano.V5', 'esp32')).toBe('Nano ESP32 VBUS');
    expect(partDef('nano', 'esp32').name).toMatch(/ESP32/);
    expect(pinOf('nano.V5').label).not.toBe('VBUS'); // Nano clássico continua igual
  });
  it('pinos de sinal aguentam só 3,3 V', () => {
    expect(maxVOf('nano.D2', 'esp32')).toBe(3.6);
    expect(maxVOf('nano.D2', 'nano')).toBe(5.5);
  });
  it('tarefas: bateria no VIN e QRE-8D no 3V3', () => {
    const tasks = labTaskGroups(4, 'esp32').flatMap(([, l]) => l);
    const p4 = tasks.find((t) => t.id === 'p4'), q1 = tasks.find((t) => t.id === 'q1');
    expect([p4?.a, p4?.b]).toEqual(['bat.POS', 'nano.VIN']);
    expect([q1?.a, q1?.b]).toEqual(['nano.V33', 'qre.VCC']);
  });
  for (const lab of [0, 1, 2, 3, 4]) {
    it(`gabarito do Lab 0${lab} com ESP32: sem erros e todas as tarefas feitas`, () => {
      const { wires, jumpers } = gabarito(lab, 'esp32');
      expect(errors(wires, jumpers, lab, 'esp32')).toEqual([]);
      const nets = buildNets(wires, jumpers);
      const tasks = evalTasks(nets, jumpers, lab, 'esp32').flatMap((g) => g.items);
      expect(tasks.filter((t) => !t.done).map((t) => t.label)).toEqual([]);
    });
  }
  it('gabarito do Lab 04 com ESP32 liga a placa só com a bateria', () => {
    const { wires, jumpers } = gabarito(4, 'esp32');
    const power = solvePower(buildNets(wires, jumpers), { batOn: true, usb: false, jumpers, board: 'esp32' });
    expect(power.nanoOn).toBe(true);
    expect(Object.keys(power.damaged)).toEqual([]);
  });
  it('saída HIGH do ESP32 tem 3,3 V', () => {
    const pins = ['A2', 'A3', 'A4', 'A5'];
    const vMax = (board: BoardId) => {
      const { wires, jumpers } = gabarito(2, board);
      const nets = buildNets(wires, jumpers);
      const power = solvePower(nets, { batOn: true, usb: true, jumpers, board });
      const f = simulateFrame({ nets, power, lab: 2, ft: 1, robotPos: 3500, gains: { kp: 0.08, ki: 0, kd: 0.6, base: 120 }, board });
      return Math.max(...pins.map((p) => f.netV(nets.netOf[`nano.${p}`])?.v ?? 0));
    };
    expect(vMax('esp32')).toBeCloseTo(3.3, 2);
    expect(vMax('nano')).toBeCloseTo(5, 2);
  });
  it('5V da L298N no VBUS é erro', () => {
    const { wires, jumpers } = gabarito(4, 'esp32');
    const e = errors([...wires, wire('l298.V5', 'nano.V5')], jumpers, 4, 'esp32');
    expect(e.some((i) => /VBUS/.test(i.title))).toBe(true);
  });
  it('5V da L298N no VBUS não liga o ESP32', () => {
    const { wires, jumpers } = gabarito(4, 'esp32');
    const sem = wires.filter((w) => !(w.a === 'bat.POS' && w.b === 'nano.VIN'));
    const nets = buildNets([...sem, wire('l298.V5', 'nano.V5')], jumpers);
    expect(solvePower(nets, { batOn: true, usb: false, jumpers, board: 'esp32' }).nanoOn).toBe(false);
  });
  it('QRE-8D no 5V com ESP32 é erro', () => {
    const { wires, jumpers } = gabarito(4, 'esp32');
    const w2 = wires.map((w) => (w.a === 'nano.V33' && w.b === 'qre.VCC' ? { ...w, a: 'l298.V5' } : w));
    const e = errors(w2, jumpers, 4, 'esp32');
    expect(e.some((i) => /QRE-8D no 5V/.test(i.title))).toBe(true);
  });
  it('A6 serve como saída digital no ESP32 (sem aviso de "só analógica")', () => {
    const j = { ...DEFAULT_JUMPERS };
    const ws = [wire('nano.A6', 'l298.IN1')];
    const all = (b: BoardId) => lintCircuit(buildNets(ws, j), j, 2, b);
    expect(all('nano').some((i) => /só funciona como entrada analógica/.test(i.title))).toBe(true);
    expect(all('esp32').some((i) => /só funciona como entrada analógica/.test(i.title))).toBe(false);
  });
  it('Telemetria lê a montagem com ESP32 como carro alimentado', () => {
    const c = gabarito(4, 'esp32');
    const r = wiringFromCircuit({ ...c, board: 'esp32' });
    expect(r.nanoPowered).toBe(true);
    expect(r.hw.loose.size).toBe(0);
    expect(r.notes).toEqual([]);
  });
  it('Telemetria avisa quando a Bancada está com o Nano clássico', () => {
    const r = wiringFromCircuit(gabarito(4, 'nano'));
    expect(r.notes.join(' ')).toMatch(/Nano ESP32/);
  });
});
