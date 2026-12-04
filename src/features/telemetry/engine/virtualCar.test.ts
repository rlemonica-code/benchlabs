import { describe, expect, it } from 'vitest';
import { seeded } from '../../../test/rng';
import { TRACK_MOTORS } from '../../track/engine/physics';
import { getTrack } from '../../track/engine/tracks';
import { parseMessage, type DiagReport, type TeleFrame, type WireId } from './protocol';
import { VirtualCar } from './virtualCar';
import { PERFECT_HW, type HwState } from './wiring';

const car = (hw: Partial<HwState> = {}, seed = 7) =>
  new VirtualCar({ track: getTrack('oval'), motor: TRACK_MOTORS.n20_600, hw: { ...PERFECT_HW, ...hw }, rng: seeded(seed) });
const loose = (...w: WireId[]): Partial<HwState> => ({ loose: new Set<WireId>(w) });

/** Roda o check de box como o painel faz (com "estou aqui" e respondendo a pergunta com a verdade). */
function check(c: VirtualCar): DiagReport {
  c.command('check');
  for (let i = 0; i < 6000; i++) {
    c.command('hb');
    c.advance(0.004);
    for (const line of c.drain()) {
      const m = parseMessage(line);
      if (m?.kind === 'question') c.command(`frente=${c.forwardTruth() ?? 1}`);
      if (m?.kind === 'diag') return m.report;
    }
  }
  throw new Error('o check de box não terminou');
}
const problems = (r: DiagReport) => r.items.filter((i) => i.level > 0);
const frame = (c: VirtualCar): TeleFrame => {
  const m = parseMessage(c.frameLine());
  if (m?.kind !== 'frame') throw new Error('frame inválido');
  return m.frame;
};
/** Corre `s` segundos e devolve as paradas (eventos "PAROU"). */
function race(c: VirtualCar, s: number): string[] {
  const stops: string[] = [];
  c.command('start');
  for (let i = 0; i < s / 0.004; i++) {
    c.command('hb');
    c.advance(0.004);
    for (const line of c.drain()) {
      const m = parseMessage(line);
      if (m?.kind === 'event' && m.text.startsWith('PAROU')) stops.push(m.text);
    }
  }
  return stops;
}

describe('carro virtual: fala o protocolo do carro real', () => {
  it('começa mandando a configuração com a versão do protocolo', () => {
    const m = parseMessage(car().drain()[0]);
    expect(m?.kind).toBe('config');
    if (m?.kind === 'config') expect(m.config.v).toBe(1);
  });
  it('largar → telemetria em pista; parar → modo parado', () => {
    const c = car();
    c.command('start');
    c.advance(0.5);
    expect(frame(c).m).toBe(1);
    c.command('stop');
    c.advance(0.01);
    expect(frame(c).m).toBe(0);
  });
  it('sem o "estou aqui" do painel o carro para sozinho', () => {
    const c = car();
    c.command('start');
    let stopped = false;
    for (let i = 0; i < 600; i++) {
      c.advance(0.004);
      if (c.drain().some((l) => l.includes('perdeu o link'))) stopped = true;
    }
    expect(stopped).toBe(true);
  });
});

describe('carro virtual: corrida', () => {
  it('fiação perfeita: completa voltas no Oval sem parar', () => {
    const c = car();
    expect(race(c, 30)).toEqual([]);
    const f = frame(c);
    expect(f.lp).toBeGreaterThanOrEqual(1);
    expect(f.lt).toBeGreaterThan(0);
    expect(f.fh & 1).toBe(0);
  });
});

describe('carro virtual: o check de box aponta o fio certo', () => {
  it('fiação perfeita: nenhum problema e polaridade correta', () => {
    const r = check(car());
    expect(problems(r)).toEqual([]);
    expect(r.items.map((i) => i.text)).toContain('Polaridade dos dois motores correta');
  });
  const cases: [string, Partial<HwState>, WireId[]][] = [
    ['IN1 solto → IN1 (A2)', loose('IN1'), ['IN1']],
    ['IN4 solto → IN4 (A5)', loose('IN4'), ['IN4']],
    ['ENA solto → ENA ou fio do motor', loose('ENA'), ['ENA', 'OUTE']],
    ['canal S3 solto → S3', loose('S3'), ['S3']],
    ['VCC do sensor solto → VCC/GND do sensor', loose('SVCC'), ['SVCC', 'SGND']],
    ['bateria desligada da L298N → 12V', loose('V12'), ['V12']],
    ['sem GND comum → 12V/GND comum', loose('GNDC'), ['V12', 'GNDC']],
    ['divisor da bateria solto → A7', loose('A7'), ['A7']],
    ['mau contato no S6 → S6', { badContact: 5 }, ['S6']],
  ];
  for (const [name, hw, wires] of cases) {
    it(name, () => {
      const p = problems(check(car(hw)));
      expect(p.length).toBeGreaterThan(0);
      expect(p[0].wires).toEqual(wires);
    });
  }
});

describe('carro virtual: o check de box corrige a polaridade', () => {
  it('motor esquerdo invertido: corrige no software e depois corre', () => {
    const c = car({ invA: true });
    const r = check(c);
    expect(r.invE).toBe(true);
    expect(r.correction).toMatch(/Motor esquerdo/);
    expect(race(c, 30)).toEqual([]);
    expect(frame(c).lp).toBeGreaterThanOrEqual(1);
  });
  it('os dois motores invertidos: pergunta "andou para a frente?" e corrige', () => {
    const c = car({ invA: true, invB: true });
    const r = check(c);
    expect(r.invE && r.invD).toBe(true);
    expect(race(c, 20)).toEqual([]);
  });
  it('sensor ao contrário: corrige invertendo a ordem dos canais', () => {
    const c = car({ sensorReversed: true });
    const r = check(c);
    expect(r.invS).toBe(true);
    expect(race(c, 20)).toEqual([]);
  });
});
