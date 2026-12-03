// Utilitários numéricos e de formatação (pt-BR: vírgula decimal).

export const clamp = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v));

export const snap = (n: number, step = 5): number => Math.round(n / step) * step;

/** 3,14 — número com vírgula decimal. */
export const fmtNum = (v: number, digits = 2): string => v.toFixed(digits).replace('.', ',');

/** "5,00 V" */
export const fmtV = (v: number): string => `${fmtNum(v, 2)} V`;

/** Tempo de volta: "12,345 s" ou "1:02,345". */
export const fmtLap = (t: number | null | undefined): string => {
  if (t == null || !Number.isFinite(t)) return '—';
  if (t >= 60) {
    const m = Math.floor(t / 60);
    return `${m}:${(t - m * 60).toFixed(3).padStart(6, '0').replace('.', ',')}`;
  }
  return `${t.toFixed(3).replace('.', ',')} s`;
};

/** Carimbo de tempo do Monitor Serial: "mm:ss.mmm". */
export const serialStamp = (date = new Date()): string => {
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  const ms = String(date.getMilliseconds()).padStart(3, '0');
  return `${mm}:${ss}.${ms}`;
};
