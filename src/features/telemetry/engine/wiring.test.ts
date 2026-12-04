import { describe, expect, it } from 'vitest';
import { DEFAULT_JUMPERS, LAB_TASK_GROUPS } from '../../bench/engine/parts';
import type { Jumpers, Wire } from '../../bench/engine/types';
import { hwProblems, wiringFromCircuit } from './wiring';

/** Gabarito do Lab 04 (as mesmas ligações do botão "Montar gabarito" da Bancada). */
function gabarito(): { wires: Wire[]; jumpers: Jumpers } {
  const pairs: { a: string; b: string }[] = [];
  for (const [, list] of LAB_TASK_GROUPS[4]) {
    for (const t of list) {
      if (t.jumper) continue;
      const [a, b] = t.any ? t.any[0] : [t.a!, t.b!];
      if (!pairs.some((w) => (w.a === a && w.b === b) || (w.a === b && w.b === a))) pairs.push({ a, b });
    }
  }
  return {
    wires: pairs.map((p, i) => ({ id: `w${i}`, a: p.a, b: p.b, color: '#000000', pts: [] })),
    jumpers: { ...DEFAULT_JUMPERS, ENA: false, ENB: false },
  };
}
const without = (c: { wires: Wire[]; jumpers: Jumpers }, a: string, b: string) => ({
  ...c,
  wires: c.wires.filter((w) => !((w.a === a && w.b === b) || (w.a === b && w.b === a))),
});
const rewire = (c: { wires: Wire[]; jumpers: Jumpers }, from: [string, string], to: [string, string]) => ({
  ...c,
  wires: c.wires.map((w) => (w.a === from[0] && w.b === from[1] ? { ...w, a: to[0], b: to[1] } : w)),
});

describe('fiação vinda da Bancada', () => {
  it('gabarito do Lab 04 forma um carro sem defeitos', () => {
    const r = wiringFromCircuit(gabarito());
    expect(r.hw.loose.size).toBe(0);
    expect(r.nanoPowered).toBe(true);
    expect(hwProblems(r.hw)).toEqual([]);
  });
  it('fio A2 → IN1 esquecido vira IN1 solto', () => {
    const r = wiringFromCircuit(without(gabarito(), 'nano.A2', 'l298.IN1'));
    expect([...r.hw.loose]).toEqual(['IN1']);
  });
  it('canal S3 esquecido vira S3 solto', () => {
    const r = wiringFromCircuit(without(gabarito(), 'nano.D4', 'qre.S3'));
    expect([...r.hw.loose]).toEqual(['S3']);
  });
  it('M+ e M− trocados no motor esquerdo viram polaridade invertida', () => {
    let c = rewire(gabarito(), ['l298.OUT1', 'motorL.P'], ['l298.OUT1', 'motorL.N']);
    c = rewire(c, ['l298.OUT2', 'motorL.N'], ['l298.OUT2', 'motorL.P']);
    const r = wiringFromCircuit(c);
    expect(r.hw.invA).toBe(true);
    expect(r.hw.invB).toBe(false);
    expect(r.hw.loose.size).toBe(0);
  });
  it('OUT1/OUT2 no motor direito e OUT3/OUT4 no esquerdo = motores trocados', () => {
    let c = rewire(gabarito(), ['l298.OUT1', 'motorL.P'], ['l298.OUT1', 'motorR.P']);
    c = rewire(c, ['l298.OUT2', 'motorL.N'], ['l298.OUT2', 'motorR.N']);
    c = rewire(c, ['l298.OUT3', 'motorR.P'], ['l298.OUT3', 'motorL.P']);
    c = rewire(c, ['l298.OUT4', 'motorR.N'], ['l298.OUT4', 'motorL.N']);
    const r = wiringFromCircuit(c);
    expect(r.hw.swapMotors).toBe(true);
    expect(r.hw.loose.size).toBe(0);
  });
  it('S1..S8 ligados na ordem invertida = sensor ao contrário', () => {
    const g = gabarito();
    const pins = ['D2', 'D3', 'D4', 'D7', 'D8', 'D12', 'A0', 'A1'];
    const c = { ...g, wires: g.wires.map((w) => {
      const m = /^qre\.S(\d)$/.exec(w.b);
      return m && w.a.startsWith('nano.') ? { ...w, a: `nano.${pins[8 - Number(m[1])]}` } : w;
    }) };
    const r = wiringFromCircuit(c);
    expect(r.hw.sensorReversed).toBe(true);
    expect(r.hw.loose.size).toBe(0);
  });
  it('jumper ENA esquecido é avisado', () => {
    const r = wiringFromCircuit({ ...gabarito(), jumpers: { ...DEFAULT_JUMPERS, ENA: true, ENB: false } });
    expect(r.hw.jumperENA).toBe(true);
    expect(r.notes.join(' ')).toMatch(/jumper ENA/);
  });
  it('sem GND comum e sem bateria', () => {
    expect([...wiringFromCircuit(without(gabarito(), 'l298.GND', 'nano.GND1')).hw.loose]).toContain('GNDC');
    expect([...wiringFromCircuit(without(gabarito(), 'bat.POS', 'l298.V12')).hw.loose]).toContain('V12');
  });
  it('bancada vazia: nada ligado e o Nano sem energia', () => {
    const r = wiringFromCircuit({ wires: [], jumpers: DEFAULT_JUMPERS });
    expect(r.nanoPowered).toBe(false);
    expect(r.hw.loose.has('IN1')).toBe(true);
    expect(r.hw.loose.has('S1')).toBe(true);
  });
});
