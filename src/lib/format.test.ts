import { describe, expect, it } from 'vitest';
import { clamp, fmtLap, fmtNum, fmtV, snap } from './format';

describe('format', () => {
  it('usa vírgula decimal (pt-BR)', () => {
    expect(fmtNum(3.14159)).toBe('3,14');
    expect(fmtNum(0.5, 1)).toBe('0,5');
    expect(fmtV(7.4)).toBe('7,40 V');
  });
  it('formata tempos de volta', () => {
    expect(fmtLap(12.3456)).toBe('12,346 s');
    expect(fmtLap(62.5)).toBe('1:02,500');
    expect(fmtLap(null)).toBe('—');
    expect(fmtLap(Number.NaN)).toBe('—');
  });
  it('clamp e snap', () => {
    expect(clamp(10, 0, 5)).toBe(5);
    expect(clamp(-1, 0, 5)).toBe(0);
    expect(snap(12)).toBe(10);
    expect(snap(13)).toBe(15);
  });
});
