import { describe, expect, it } from 'vitest';
import { coachAct, coachAdvice, gainsSnippet, guideCheckWindow, guidePrepDone, lapScore, roundGain, type OffInfo } from './coach';
import type { GainSet, StatSummary } from './physics';

const calm: StatSummary = { t: 2.5, straightT: 1.5, absE: 200, straightAbsE: 150, straightBias: 0, curveAbsE: 300, oscRate: 0, flipRate: 0, satPct: 0, jitter: 80, lostPct: 0, skidPct: 0, offs: 0 };
const g = (patch: Partial<GainSet> = {}): GainSet => ({ kp: 0.1, ki: 0, kd: 1.5, base: 150, brake: 0, ...patch });
const ctx = { started: true, off: null, skidCeil: null };

describe('instrutor de PID', () => {
  it('antes de largar não dá conselho', () => {
    expect(coachAdvice(null, g(), { ...ctx, started: false }).tone).toBe('idle');
  });
  it('zig-zag com Kd baixo → subir Kd até ≈ 15×Kp', () => {
    const a = coachAdvice({ ...calm, oscRate: 2 }, g({ kd: 0.2 }), ctx);
    expect(a.title).toBe('Zig-zag: falta Kd');
    expect(a.actions[0].key).toBe('kd');
    expect(a.actions[0].to).toBeCloseTo(1.5, 5);
  });
  it('zig-zag com Kd já proporcional → baixar Kp', () => {
    const a = coachAdvice({ ...calm, oscRate: 2 }, g(), ctx);
    expect(a.title).toBe('Zig-zag: Kp alto demais');
    expect(a.actions[0].key).toBe('kp');
  });
  it('erro alto nas curvas → subir Kp', () => {
    expect(coachAdvice({ ...calm, curveAbsE: 1000 }, g(), ctx).actions[0].key).toBe('kp');
  });
  it('PWM tremendo → baixar Kd', () => {
    expect(coachAdvice({ ...calm, jitter: 300 }, g({ kd: 4 }), ctx).title).toBe('PWM tremendo: Kd alto demais');
  });
  it('tudo limpo → acelerar', () => {
    const a = coachAdvice(calm, g(), ctx);
    expect(a.tone).toBe('good');
    expect(a.actions[0]).toEqual({ key: 'base', to: 160, label: '↑ velBase 150 → 160' });
  });
  it('derrapou e nada mudou → menos velBase ou freio em curva', () => {
    const off: OffInfo = { t: 5, corner: 'Ferradura', v: 1.2, skid: true, osc: false, reason: '', cfg: g({ base: 190 }) };
    const a = coachAdvice(calm, g({ base: 190 }), { ...ctx, off });
    expect(a.title).toBe('Derrapou em Ferradura');
    expect(a.actions.map((x) => x.key)).toEqual(['base', 'brake']);
  });
  it('depois de ajustar, pede uma volta limpa para confirmar', () => {
    const off: OffInfo = { t: 5, corner: null, v: 1.2, skid: true, osc: false, reason: '', cfg: g({ base: 190 }) };
    expect(coachAdvice(calm, g({ base: 175 }), { ...ctx, off }).title).toBe('Ajuste feito — confirme com uma volta limpa');
  });
  it('no teto de aderência sugere o freio em curva', () => {
    expect(coachAdvice(calm, g({ base: 180 }), { ...ctx, skidCeil: 185 }).actions[0].key).toBe('brake');
  });
});

describe('utilitários do instrutor', () => {
  it('arredonda e limita os ganhos', () => {
    expect(roundGain('kp', 0.1234)).toBeCloseTo(0.125, 6);
    expect(coachAct('kp', 0.29, 0.5).to).toBe(0.3);
    expect(coachAct('base', 10, -20).to).toBe(0);
  });
  it('nota da volta', () => {
    const perfeita = { ...calm, curveAbsE: 200 };
    expect(lapScore(perfeita)).toBe(100);
    expect(lapScore({ ...perfeita, offs: 2 })).toBe(60);
    expect(lapScore(null)).toBeNull();
  });
  it('assistente: passos de preparo e de Kp', () => {
    expect(guidePrepDone(g({ kp: 0.02, kd: 0, base: 120 }))).toBe(true);
    expect(guidePrepDone(g())).toBe(false);
    expect(guideCheckWindow('kp', { ...calm, oscRate: 2, straightT: 2 }, g({ kp: 0.06, kd: 0 }))).toBe(true);
    expect(guideCheckWindow('kp', calm, g({ kp: 0.06, kd: 0 }))).toBe(false);
  });
  it('gera o trecho de código para o firmware', () => {
    const s = gainsSnippet(g({ brake: 0.5 }), 'Interlagos', 'N20');
    expect(s).toContain('float Kd = 1.5;');
    expect(s).toContain('int baseCurva');
  });
});
