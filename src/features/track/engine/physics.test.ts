import { describe, expect, it } from 'vitest';
import { seeded } from '../../../test/rng';
import { GAIN_PRESETS, newRun, pwmToSpeed, trackStep, TRACK_MOTORS, type TrackConfig } from './physics';
import { getTrack, TRACK_DEFS, trackLineDist, type TrackId } from './tracks';

const preset = (id: string) => GAIN_PRESETS.find((p) => p.id === id)!;
function race(trackId: TrackId, presetId: string, seconds = 40) {
  const T = getTrack(trackId);
  const S = newRun(T);
  const cfg: TrackConfig = { ...preset(presetId), motor: 'n20_1000', sensorD: 0.08, onOff: 'recover', rng: seeded(42) };
  for (let t = 0; t < seconds; t += 0.1) trackStep(S, T, cfg, 0.1);
  return S;
}

describe('geometria das pistas', () => {
  for (const d of TRACK_DEFS) {
    it(`${d.name}: tamanho e raio mínimo de seguidor de linha`, () => {
      const T = getTrack(d.id);
      expect(T.L).toBeGreaterThan(7);
      expect(T.L).toBeLessThan(20);
      expect(T.minR).toBeGreaterThan(0.07);
      expect(T.minR).toBeLessThan(0.32);
      // a fita passa exatamente pelos pontos do traçado
      expect(trackLineDist(T, T.pts[10].x, T.pts[10].y)).toBeLessThan(1e-9);
      expect(trackLineDist(T, -5, -5)).toBe(Infinity);
    });
  }
});

describe('motor e ponte H', () => {
  it('zona morta: PWM baixo não move a roda', () => {
    const M = TRACK_MOTORS.tt;
    expect(pwmToSpeed(M.dead, M)).toBe(0);
    expect(pwmToSpeed(255, M)).toBeCloseTo(M.vmax, 5);
    expect(pwmToSpeed(-255, M)).toBeCloseTo(-M.vmax, 5);
  });
});

describe('corrida (simulação determinística)', () => {
  it('ganhos ajustados (Kd ≈ 15×Kp) completam voltas limpas em todas as pistas', () => {
    for (const d of TRACK_DEFS) {
      const S = race(d.id, 'seguro');
      expect(S.offs).toBe(0);
      expect(S.laps.filter((l) => l.valid).length).toBeGreaterThanOrEqual(1);
    }
  });
  it('só P (Lab 03) faz zig-zag e perde a linha', () => {
    const S = race('interlagos', 'lab3', 20);
    expect(S.offs).toBeGreaterThan(0);
    expect(S.total.flips).toBeGreaterThan(10);
  });
  it('preset de corrida é mais rápido no Oval, mas escapa em Mônaco', () => {
    const seguro = race('oval', 'seguro');
    const corrida = race('oval', 'corrida');
    expect(corrida.best!.time).toBeLessThan(seguro.best!.time);
    expect(race('monaco', 'corrida').offs).toBeGreaterThan(0);
  });
  it('modo competição encerra a tentativa na primeira saída', () => {
    const T = getTrack('interlagos');
    const S = newRun(T);
    const cfg: TrackConfig = { ...preset('lab3'), motor: 'n20_1000', sensorD: 0.08, onOff: 'stop', rng: seeded(1) };
    for (let t = 0; t < 20 && !S.finished; t += 0.1) trackStep(S, T, cfg, 0.1);
    expect(S.finished).toBe(true);
    expect(S.events.some((e) => e.type === 'dnf')).toBe(true);
  });
});
