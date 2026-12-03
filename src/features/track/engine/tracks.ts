// Pistas de F1 em miniatura para seguidor de linha.
// Traçados inspirados nos circuitos reais, simplificados: fita preta de 19 mm
// e raio mínimo ≈ 8–10 cm (regra de competição).
import { clamp } from '../../../lib/format';

export type TrackId = 'oval' | 'interlagos' | 'monza' | 'monaco' | 'suzuka';

export interface TrackDef {
  id: TrackId;
  name: string;
  country: string;
  /** Raio mínimo desejado (m) — define a escala do traçado. */
  minR: number;
  /** Índice do ponto de controle da largada. */
  start: number;
  /** Comprimento do circuito real (m), para mostrar a escala. */
  realM: number;
  dir: string;
  pts: [number, number][];
  labels: [number, string][];
}

export interface TrackPoint {
  x: number;
  y: number;
}

export interface TrackLabel {
  i: number;
  text: string;
  x: number;
  y: number;
}

export interface Track {
  id: TrackId;
  def: TrackDef;
  pts: TrackPoint[];
  /** Distância acumulada até cada ponto (m). */
  s: Float64Array;
  /** Comprimento da volta (m). */
  L: number;
  W: number;
  H: number;
  n: number;
  step: number;
  radius: Float64Array;
  minR: number;
  minRi: number;
  grid: Map<number, number[]>;
  labels: TrackLabel[];
  curbs: [number, number][];
  sectorIdx: [number, number];
  scale: number;
}

// Constantes físicas do robô e da pista (metros / segundos)
export const LINE_W = 0.019; // largura da fita preta
export const SENSOR_PITCH = 0.0095; // distância entre sensores do QRE-8D
export const SENSOR_VIEW = 0.0045; // raio da "mancha" que cada sensor enxerga
export const WHEEL_BASE = 0.13; // distância entre as rodas
export const LOOP_DT = 0.004; // loop do firmware ≈ 4 ms (leitura RC + cálculo)
export const PHYS_DT = 0.001; // passo da física
export const GRID_CELL = 0.05;

export const TRACK_DEFS: TrackDef[] = [
  {
    id: 'oval', name: 'Oval de Treino', country: 'Bancada', minR: 0.3, start: 12, realM: 0, dir: 'anti-horário',
    pts: Array.from({ length: 16 }, (_, i): [number, number] => {
      const a = (i / 16) * Math.PI * 2;
      return [5 + 4.2 * Math.cos(a), 3 - 2.0 * Math.sin(a)];
    }),
    labels: [[4, 'Curva 1'], [12, 'Reta'], [0, 'Curva 2']],
  },
  {
    id: 'interlagos', name: 'Interlagos', country: 'Brasil', minR: 0.1, start: 0, realM: 4309, dir: 'anti-horário',
    pts: [[7.6, 0.7], [5.6, 0.6], [4.2, 0.75], [3.45, 1.2], [3.35, 1.85], [2.85, 2.2], [2.2, 2.55], [1.85, 3.3], [1.55, 4.3], [1.35, 5.2], [1.6, 5.85], [2.3, 6.1], [3.0, 5.85], [3.7, 5.4], [4.0, 4.6], [4.6, 4.1], [5.4, 4.2], [5.75, 3.6], [5.3, 2.95], [5.95, 2.3], [6.65, 2.95], [6.7, 3.8], [6.9, 4.9], [7.5, 5.6], [8.4, 5.4], [8.9, 4.2], [8.9, 2.6], [8.6, 1.3]],
    labels: [[3, 'S do Senna'], [6, 'Curva do Sol'], [8, 'Reta Oposta'], [10, 'Descida do Lago'], [13, 'Ferradura'], [17, 'Pinheirinho'], [19, 'Bico de Pato'], [21, 'Mergulho'], [23, 'Junção'], [25, 'Subida dos Boxes']],
  },
  {
    id: 'monza', name: 'Monza', country: 'Itália', minR: 0.1, start: 0, realM: 5793, dir: 'horário',
    pts: [[3.0, 1.0], [5.0, 1.0], [7.0, 1.0], [7.9, 1.0], [8.4, 1.35], [8.9, 1.05], [9.3, 1.2], [9.8, 1.8], [9.85, 2.8], [9.55, 3.3], [9.9, 3.75], [9.55, 4.2], [9.4, 4.6], [8.8, 4.85], [8.2, 5.25], [7.2, 5.35], [5.6, 5.3], [5.0, 5.15], [4.5, 5.55], [3.9, 5.3], [3.5, 5.2], [2.0, 5.1], [1.0, 4.9], [0.45, 4.0], [0.4, 2.8], [0.8, 1.6], [1.7, 1.05]],
    labels: [[4, 'Rettifilo'], [7, 'Curva Grande'], [10, 'Roggia'], [12, 'Lesmo 1'], [14, 'Lesmo 2'], [16, 'Serraglio'], [18, 'Ascari'], [23, 'Parabolica']],
  },
  {
    id: 'monaco', name: 'Mônaco', country: 'Mônaco', minR: 0.1, start: 0, realM: 3337, dir: 'horário',
    pts: [[1.2, 4.8], [1.15, 3.2], [1.3, 2.2], [1.6, 1.6], [2.4, 1.35], [3.6, 0.8], [4.6, 0.45], [5.5, 0.5], [6.0, 0.95], [6.4, 1.6], [6.1, 2.2], [5.6, 2.35], [5.55, 2.85], [6.1, 3.0], [6.75, 2.9], [7.6, 3.2], [8.4, 3.8], [8.5, 4.7], [8.0, 5.4], [7.1, 5.6], [6.6, 5.25], [6.1, 5.6], [5.3, 5.5], [4.6, 5.15], [4.0, 5.5], [3.45, 5.2], [2.9, 5.6], [2.4, 5.7], [2.05, 5.95], [1.55, 5.75]],
    labels: [[3, 'Sainte Dévote'], [5, 'Beau Rivage'], [7, 'Casino'], [9, 'Mirabeau'], [11, 'Grand Hotel'], [14, 'Portier'], [16, 'Túnel'], [20, 'Nouvelle Chicane'], [23, 'Tabac'], [25, 'Piscine'], [28, 'La Rascasse']],
  },
  {
    id: 'suzuka', name: 'Suzuka (cruzamento)', country: 'Japão', minR: 0.1, start: 6, realM: 5807, dir: 'em 8',
    pts: [[5.0, 3.2], [5.6, 2.6], [6.0, 2.0], [6.05, 1.5], [6.45, 1.3], [6.8, 0.85], [7.7, 0.7], [8.7, 0.75], [9.4, 1.2], [9.6, 1.9], [9.2, 2.5], [9.5, 3.1], [9.15, 3.7], [9.4, 4.3], [9.0, 5.0], [8.3, 5.3], [7.2, 5.1], [6.2, 4.4], [5.6, 3.8], [5.0, 3.2], [4.4, 2.6], [3.6, 1.7], [3.1, 1.1], [2.4, 0.85], [1.95, 1.3], [2.5, 1.95], [2.7, 2.6], [2.2, 3.4], [1.4, 4.0], [0.9, 4.7], [1.3, 5.4], [2.2, 5.5], [3.0, 5.1], [4.0, 4.2]],
    labels: [[8, 'Curva 1'], [11, 'Esses'], [13, 'Dunlop'], [15, 'Degner'], [19, 'Cruzamento'], [23, 'Hairpin'], [26, '200R'], [29, 'Spoon'], [2, '130R'], [4, 'Chicane Casio']],
  },
];

type P2 = [number, number];

/** Spline Catmull-Rom centrípeta fechada (curvas suaves, sem laços). */
export function catmullClosed(P: P2[], per = 40): P2[] {
  const n = P.length;
  const out: P2[] = [];
  const tj = (ti: number, a: P2, b: P2) => ti + (Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.5) || 1e-4);
  for (let i = 0; i < n; i++) {
    const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
    const t0 = 0, t1 = tj(t0, p0, p1), t2 = tj(t1, p1, p2), t3 = tj(t2, p2, p3);
    for (let k = 0; k < per; k++) {
      const t = t1 + ((t2 - t1) * k) / per;
      const L = (a: P2, b: P2, ta: number, tb: number): P2 => [
        ((tb - t) / (tb - ta)) * a[0] + ((t - ta) / (tb - ta)) * b[0],
        ((tb - t) / (tb - ta)) * a[1] + ((t - ta) / (tb - ta)) * b[1],
      ];
      const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3);
      const B1 = L(A1, A2, t0, t2), B2 = L(A2, A3, t1, t3);
      out.push(L(B1, B2, t1, t2));
    }
  }
  return out;
}

export function minRadiusOf(P: P2[]): number {
  const w = Math.max(2, Math.round(0.007 * P.length));
  let m = Infinity;
  for (let i = 0; i < P.length; i++) {
    const a = P[(i - w + P.length) % P.length], b = P[i], c = P[(i + w) % P.length];
    const ab = Math.hypot(b[0] - a[0], b[1] - a[1]), bc = Math.hypot(c[0] - b[0], c[1] - b[1]), ca = Math.hypot(a[0] - c[0], a[1] - c[1]);
    const cr = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    if (cr > 1e-12) m = Math.min(m, (ab * bc * ca) / (2 * cr));
  }
  return m;
}

export function buildTrackGeometry(def: TrackDef, step = 0.004, margin = 0.35): Track {
  const raw = catmullClosed(def.pts, 40);
  let Lu = 0;
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i], b = raw[(i + 1) % raw.length];
    Lu += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const r1 = minRadiusOf(raw.map(([x, y]): P2 => [x / Lu, y / Lu]));
  const k = def.minR / r1 / Lu; // escala: raio mínimo do traçado ≈ def.minR
  const sc = raw.map(([x, y]): P2 => [x * k, y * k]);
  // reamostra com passo constante
  const pts: TrackPoint[] = [{ x: sc[0][0], y: sc[0][1] }];
  let acc = 0;
  for (let i = 0; i < sc.length; i++) {
    const a = sc[i], b = sc[(i + 1) % sc.length];
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let d = step - acc;
    while (d <= seg) {
      const t = d / seg;
      pts.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t });
      d += step;
    }
    acc = seg - (d - step);
  }
  if (Math.hypot(pts[pts.length - 1].x - pts[0].x, pts[pts.length - 1].y - pts[0].y) < step * 0.5) pts.pop();
  // índice 0 = linha de largada
  {
    const [sx, sy] = def.pts[def.start || 0];
    let bi = 0, bd = Infinity;
    pts.forEach((p, i) => {
      const d = (p.x - sx * k) ** 2 + (p.y - sy * k) ** 2;
      if (d < bd) { bd = d; bi = i; }
    });
    pts.push(...pts.splice(0, bi));
  }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
  }
  for (const p of pts) {
    p.x += margin - x0;
    p.y += margin - y0;
  }
  const W = x1 - x0 + margin * 2, H = y1 - y0 + margin * 2;
  const n = pts.length;
  const s = new Float64Array(n);
  for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  const L = s[n - 1] + Math.hypot(pts[0].x - pts[n - 1].x, pts[0].y - pts[n - 1].y);
  // raio de curvatura local (janela ≈ 3 cm)
  const w = Math.max(2, Math.round(0.03 / step));
  const radius = new Float64Array(n);
  let minR = Infinity, minRi = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[(i - w + n) % n], b = pts[i], c = pts[(i + w) % n];
    const ab = Math.hypot(b.x - a.x, b.y - a.y), bc = Math.hypot(c.x - b.x, c.y - b.y), ca = Math.hypot(a.x - c.x, a.y - c.y);
    const cr = Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
    const R = cr < 1e-9 ? 99 : (ab * bc * ca) / (2 * cr);
    radius[i] = R;
    if (R < minR) { minR = R; minRi = i; }
  }
  // grade espacial para medir rápido a distância dos sensores até a fita
  const grid = new Map<number, number[]>();
  const M = 0.03;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const cx0 = Math.floor((Math.min(a.x, b.x) - M) / GRID_CELL), cx1 = Math.floor((Math.max(a.x, b.x) + M) / GRID_CELL);
    const cy0 = Math.floor((Math.min(a.y, b.y) - M) / GRID_CELL), cy1 = Math.floor((Math.max(a.y, b.y) + M) / GRID_CELL);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cy = cy0; cy <= cy1; cy++) {
        const key = cx * 100000 + cy;
        const list = grid.get(key);
        if (list) list.push(i);
        else grid.set(key, [i]);
      }
    }
  }
  // rótulos das curvas (empurrados para fora do traçado)
  let gx = 0, gy = 0;
  for (const p of pts) { gx += p.x; gy += p.y; }
  gx /= n;
  gy /= n;
  const labels = def.labels.map(([ci, text]): TrackLabel => {
    const [cx, cy] = def.pts[ci];
    const X = cx * k + margin - x0, Y = cy * k + margin - y0;
    let bi = 0, bd = Infinity;
    pts.forEach((p, i) => {
      const d = (p.x - X) ** 2 + (p.y - Y) ** 2;
      if (d < bd) { bd = d; bi = i; }
    });
    const p = pts[bi], q = pts[(bi + 2) % n];
    const tx = q.x - p.x, ty = q.y - p.y, tl = Math.hypot(tx, ty) || 1;
    let nx = -ty / tl, ny = tx / tl;
    if (nx * (p.x - gx) + ny * (p.y - gy) < 0) { nx = -nx; ny = -ny; }
    return { i: bi, text, x: p.x + nx * 0.22, y: p.y + ny * 0.22 };
  });
  // zebras (curbs) onde a curva é fechada
  const curbs: [number, number][] = [];
  let runStart: number | null = null;
  for (let i = 0; i <= n; i++) {
    const tight = i < n && radius[i] < 0.45;
    if (tight && runStart == null) runStart = i;
    else if (!tight && runStart != null) {
      curbs.push([runStart, i]);
      runStart = null;
    }
  }
  const idxAt = (dist: number) => {
    let lo = 0, hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (s[mid] < dist) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  return {
    id: def.id, def, pts, s, L, W, H, n, step: L / n, radius, minR, minRi, grid, labels, curbs,
    sectorIdx: [idxAt(L / 3), idxAt((2 * L) / 3)],
    scale: def.realM ? Math.round(def.realM / L) : 0,
  };
}

const TRACK_CACHE = new Map<TrackId, Track>();
export function getTrack(id: TrackId): Track {
  let t = TRACK_CACHE.get(id);
  if (!t) {
    t = buildTrackGeometry(TRACK_DEFS.find((d) => d.id === id) ?? TRACK_DEFS[0]);
    TRACK_CACHE.set(id, t);
  }
  return t;
}
export const isTrackId = (v: unknown): v is TrackId => TRACK_DEFS.some((d) => d.id === v);

/** Distância (m) de um ponto até a fita, usando a grade espacial. */
export function trackLineDist(T: Track, x: number, y: number): number {
  const list = T.grid.get(Math.floor(x / GRID_CELL) * 100000 + Math.floor(y / GRID_CELL));
  if (!list) return Infinity;
  let best = Infinity;
  for (let j = 0; j < list.length; j++) {
    const i = list[j];
    const a = T.pts[i], b = T.pts[(i + 1) % T.n];
    const dx = b.x - a.x, dy = b.y - a.y;
    const L2 = dx * dx + dy * dy || 1e-12;
    const t = clamp(((x - a.x) * dx + (y - a.y) * dy) / L2, 0, 1);
    const d = Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy));
    if (d < best) best = d;
  }
  return best;
}

/** Ponto do traçado mais próximo, procurando numa janela ao redor do palpite. */
export function trackNearest(T: Track, x: number, y: number, guess: number, win: number): { i: number; d: number } {
  let bi = guess, bd = Infinity;
  for (let k = -win; k <= win; k++) {
    const i = (guess + k + T.n) % T.n;
    const p = T.pts[i];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bd) { bd = d; bi = i; }
  }
  return { i: bi, d: Math.sqrt(bd) };
}

/** Nome da curva mais próxima (até 1,2 m), para as mensagens de saída de pista. */
export function cornerNameAt(T: Track, idx: number): string | null {
  let best: string | null = null, bd = Infinity;
  for (const l of T.labels) {
    let d = Math.abs(l.i - idx);
    d = Math.min(d, T.n - d);
    if (d < bd) { bd = d; best = l.text; }
  }
  return bd * T.step < 1.2 ? best : null;
}
