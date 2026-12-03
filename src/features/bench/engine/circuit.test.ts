import { describe, expect, it } from 'vitest';
import { buildNets, evalTasks, lintCircuit, solvePower } from './circuit';
import { DEFAULT_JUMPERS, INITIAL_POS, LAB_TASK_GROUPS } from './parts';
import { simulateFrame } from './simulate';
import { autoRouteWires } from './wires';
import type { Jumpers, Wire } from './types';

/** Monta o gabarito de um Lab (as mesmas ligações do botão "Auto-montar"). */
function gabarito(lab: number): { wires: Wire[]; jumpers: Jumpers } {
  const pairs: { a: string; b: string }[] = [];
  for (const [, list] of LAB_TASK_GROUPS[lab]) {
    for (const t of list) {
      if (t.jumper) continue;
      const [a, b] = t.any ? t.any[0] : [t.a!, t.b!];
      if (!pairs.some((w) => (w.a === a && w.b === b) || (w.a === b && w.b === a))) pairs.push({ a, b });
    }
  }
  return {
    wires: pairs.map((p, i) => ({ id: `w${i}`, a: p.a, b: p.b, color: '#000000', pts: [] })),
    jumpers: { ...DEFAULT_JUMPERS, ...(lab >= 2 ? { ENA: false, ENB: false } : {}) },
  };
}
const wire = (a: string, b: string, id = `${a}-${b}`): Wire => ({ id, a, b, color: '#000000', pts: [] });
const GAINS = { kp: 0.085, ki: 0, kd: 0.45, base: 180 };

describe('redes elétricas', () => {
  it('barramento liga todos os furos da mesma trilha', () => {
    const nets = buildNets([], DEFAULT_JUMPERS);
    expect(nets.netOf['rail.P0']).toBe(nets.netOf['rail.P9']);
    expect(nets.netOf['rail.P0']).not.toBe(nets.netOf['rail.N0']);
  });
  it('jumper ENA liga ENA ao 5V da L298N', () => {
    expect(buildNets([], DEFAULT_JUMPERS).netOf['l298.ENA']).toBe(buildNets([], DEFAULT_JUMPERS).netOf['l298.V5']);
    const off = buildNets([], { ...DEFAULT_JUMPERS, ENA: false });
    expect(off.netOf['l298.ENA']).not.toBe(off.netOf['l298.V5']);
  });
});

describe('gabaritos dos Labs', () => {
  for (const lab of [0, 1, 2, 3, 4]) {
    it(`Lab 0${lab}: todas as tarefas feitas e nenhum erro`, () => {
      const { wires, jumpers } = gabarito(lab);
      const nets = buildNets(wires, jumpers);
      const tasks = evalTasks(nets, jumpers, lab).flatMap((g) => g.items);
      expect(tasks.filter((t) => !t.done).map((t) => t.label)).toEqual([]);
      expect(lintCircuit(nets, jumpers, lab).filter((i) => i.level === 'error')).toHaveLength(0);
    });
  }

  it('com a bateria ligada, a L298N alimenta o Nano e o sensor', () => {
    const { wires, jumpers } = gabarito(4);
    const p = solvePower(buildNets(wires, jumpers), { batOn: true, usb: false, jumpers });
    expect(p.nanoOn).toBe(true);
    expect(p.qreOn).toBe(true);
    expect(p.l298Logic).toBe(true);
    expect(p.l298Vs).toBeCloseTo(7.4, 2);
    expect(Object.keys(p.damaged)).toHaveLength(0);
  });
});

describe('inspeção da montagem', () => {
  it('acusa curto entre BAT+ e BAT−', () => {
    const w = [wire('bat.POS', 'bat.NEG')];
    const nets = buildNets(w, DEFAULT_JUMPERS);
    expect(lintCircuit(nets, DEFAULT_JUMPERS, 0).some((i) => i.title.startsWith('Curto-circuito'))).toBe(true);
    expect(solvePower(nets, { batOn: true, usb: false, jumpers: DEFAULT_JUMPERS }).batShort).toBe(true);
  });
  it('7,4V no pino 5V do Nano: sobretensão e Nano queimado', () => {
    const w = [wire('bat.POS', 'nano.V5'), wire('bat.NEG', 'nano.GND1')];
    const nets = buildNets(w, DEFAULT_JUMPERS);
    expect(lintCircuit(nets, DEFAULT_JUMPERS, 0).some((i) => i.title.startsWith('Sobretensão'))).toBe(true);
    const p = solvePower(nets, { batOn: true, usb: false, jumpers: DEFAULT_JUMPERS });
    expect(p.damaged.nano).toBeTruthy();
    expect(p.nanoOn).toBe(false);
  });
  it('sem GND comum entre Nano e L298N', () => {
    const { wires, jumpers } = gabarito(2);
    const semGnd = wires.filter((w) => !(w.a === 'l298.GND' && w.b === 'nano.GND1'));
    const issues = lintCircuit(buildNets(semGnd, jumpers), jumpers, 2);
    expect(issues.some((i) => i.title === 'Falta GND COMUM entre Nano e L298N')).toBe(true);
  });
  it('motor direto no Arduino', () => {
    const issues = lintCircuit(buildNets([wire('nano.D5', 'motorL.P')], DEFAULT_JUMPERS), DEFAULT_JUMPERS, 2);
    expect(issues.some((i) => i.title === 'Motor ligado direto no Arduino')).toBe(true);
  });
});

describe('simulação do firmware', () => {
  it('Lab 02: motores vão para frente e depois giram em tanque', () => {
    const { wires, jumpers } = gabarito(2);
    const nets = buildNets(wires, jumpers);
    const power = solvePower(nets, { batOn: true, usb: false, jumpers });
    const fwd = simulateFrame({ nets, power, lab: 2, ft: 0.5, robotPos: 3500, gains: GAINS });
    expect(fwd.motors.motorL.rpm).toBeGreaterThan(0);
    expect(fwd.motors.motorR.rpm).toBeGreaterThan(0);
    const turn = simulateFrame({ nets, power, lab: 2, ft: 1.8, robotPos: 3500, gains: GAINS });
    expect(turn.motors.motorL.rpm).toBeLessThan(0);
    expect(turn.motors.motorR.rpm).toBeGreaterThan(0);
  });
  it('Lab 04: linha à direita faz a roda esquerda acelerar', () => {
    const { wires, jumpers } = gabarito(4);
    const nets = buildNets(wires, jumpers);
    const power = solvePower(nets, { batOn: true, usb: false, jumpers });
    const centro = simulateFrame({ nets, power, lab: 4, ft: 3, robotPos: 3500, gains: GAINS });
    expect(Math.abs(centro.cmd.vL - centro.cmd.vR)).toBeLessThan(5);
    const dir = simulateFrame({ nets, power, lab: 4, ft: 3, robotPos: 6000, gains: GAINS });
    expect(dir.sensors.position).toBeGreaterThan(5000);
    expect(dir.cmd.vL).toBeGreaterThan(dir.cmd.vR);
    expect(dir.diag.filter((d) => d.level === 'error')).toHaveLength(0);
  });
  it('canal trocado aparece no diagnóstico', () => {
    const { wires, jumpers } = gabarito(1);
    const trocado = wires.map((w) => (w.b === 'qre.S1' ? { ...w, b: 'qre.S2' } : w.b === 'qre.S2' ? { ...w, b: 'qre.S1' } : w));
    const nets = buildNets(trocado, jumpers);
    const power = solvePower(nets, { batOn: true, usb: false, jumpers });
    const f = simulateFrame({ nets, power, lab: 1, ft: 3, robotPos: 3500, gains: GAINS });
    expect(f.diag.some((d) => d.title.startsWith('Canal trocado'))).toBe(true);
  });
});

describe('roteamento automático', () => {
  it('gera fios só com trechos horizontais/verticais', () => {
    const { wires } = gabarito(4);
    const routes = autoRouteWires(wires, INITIAL_POS);
    expect(routes).toHaveLength(wires.length);
    for (const pts of routes) {
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        expect(a.x === b.x || a.y === b.y).toBe(true);
      }
    }
  });
});
