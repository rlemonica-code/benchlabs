// Pistas de F1 em miniatura para seguidor de linha.
// Traçados tirados das coordenadas reais dos circuitos (dataset aberto
// bacinger/f1-circuits, licença MIT), com norte para cima e o sentido de corrida
// real. Só as curvas mais fechadas que o raio mínimo foram abertas, para caber
// numa fita preta de 19 mm com raio mínimo ≈ 10 cm (regra de competição).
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
    pts: [[6.1, 71.9], [7.1, 75.8], [8.1, 79.7], [9.1, 83.6], [10.1, 87.5], [11.1, 91.5], [12.2, 95.4], [14.5, 98.3], [17.6, 99.1], [20.9, 97.6], [24.2, 96.3], [27.8, 97], [31.5, 98.5], [35.5, 98.9], [39.5, 98.1], [43, 96.1], [45.8, 93.2], [47.7, 89.6], [48.9, 85.8], [50.1, 81.9], [51.1, 78], [52.1, 74.1], [53.1, 70.2], [54.1, 66.3], [55.1, 62.3], [56.1, 58.4], [57.1, 54.5], [58.1, 50.6], [59.1, 46.7], [60.2, 42.8], [61.2, 38.9], [62.2, 35], [62.6, 31.1], [61.3, 28], [58, 26.2], [54.1, 25.3], [50.1, 24.9], [46.2, 25.6], [42.8, 27.8], [40.1, 30.9], [37.7, 34.1], [35.3, 37.3], [32.9, 40.6], [30.6, 43.9], [28.3, 47.2], [25.8, 50.4], [23.4, 53.7], [20.7, 56.6], [16.8, 57.4], [12.8, 56.7], [9.3, 54.7], [7.5, 51.2], [6.6, 47.3], [6.6, 43.5], [7.6, 40.5], [10.1, 39.3], [13.5, 39.2], [16.4, 38.4], [17.8, 36], [17.7, 32.7], [14.9, 29.9], [12.2, 26.9], [12.3, 24], [13.1, 21.9], [14.7, 20.8], [17, 21.1], [19.7, 23], [23.2, 25.1], [27.2, 25.4], [31, 24.2], [33.9, 21.5], [36.2, 18.1], [38.3, 14.7], [40.4, 11.2], [41.8, 7.7], [41.1, 4.5], [38.2, 2.3], [34.5, 0.8], [30.6, 0], [26.6, 0.6], [22.6, 1.4], [18.9, 2.9], [15.2, 4.6], [11.7, 6.6], [8.8, 9.4], [6.7, 12.8], [5.4, 16.6], [4.4, 20.6], [3.6, 24.5], [2.9, 28.5], [1.8, 32.4], [0.9, 36.3], [0.1, 40.3], [0, 44.3], [0.4, 48.3], [1.3, 52.3], [2.3, 56.2], [3.2, 60.1], [4.2, 64], [5.1, 68]],
    labels: [[8, 'S do Senna'], [13, 'Curva do Sol'], [22, 'Reta Oposta'], [34, 'Descida do Lago'], [48, 'Ferradura'], [54, 'Laranjinha'], [57, 'Pinheirinho'], [63, 'Bico de Pato'], [68, 'Mergulho'], [75, 'Junção'], [82, 'Subida dos Boxes']],
  },
  {
    id: 'monza', name: 'Monza', country: 'Itália', minR: 0.2, start: 0, realM: 5793, dir: 'horário',
    pts: [[1.9, 63.5], [2.1, 60.9], [2.3, 58.2], [2.5, 55.6], [2.8, 52.9], [3, 50.3], [3.2, 47.6], [3.4, 45], [3.7, 42.3], [3.9, 39.7], [4.2, 37.1], [5.3, 34.8], [5.9, 32.4], [5.3, 29.8], [5, 27.2], [5.1, 24.5], [5.3, 21.9], [5.6, 19.2], [6.4, 16.7], [7.6, 14.4], [9.3, 12.3], [11.3, 10.6], [13.6, 9.2], [16, 8.2], [18.6, 7.6], [21.2, 7.3], [23.9, 7], [26.5, 6.8], [29.2, 6.6], [31.8, 6.4], [34.5, 6.3], [37, 5.8], [39.2, 4.7], [41.5, 3.6], [44.1, 2.9], [46.6, 2], [49.1, 1.2], [51.6, 0.3], [54.1, 0.5], [56, 1.8], [56.9, 4], [57.3, 6.6], [57.5, 9.3], [57.7, 11.9], [57.3, 14.3], [55.7, 16.1], [53.5, 17.5], [51.2, 18.8], [48.9, 20.1], [46.5, 21.4], [44.2, 22.6], [42, 24.1], [39.9, 25.7], [37.9, 27.4], [35.8, 29.1], [33.9, 30.9], [31.9, 32.7], [29.9, 34.4], [27.9, 36.2], [25.9, 37.9], [23.9, 39.7], [21.9, 41.4], [20.1, 43.3], [18.9, 45.5], [18.4, 48], [17.4, 50.2], [16, 52.4], [15.2, 54.8], [14.9, 57.5], [14.6, 60.1], [14.3, 62.7], [14, 65.4], [13.7, 68], [13.5, 70.7], [13.2, 73.3], [12.9, 75.9], [12.7, 78.6], [12.4, 81.2], [12.1, 83.9], [11.8, 86.5], [11.6, 89.1], [11.3, 91.8], [11, 94.4], [10.7, 97.1], [9.3, 99.2], [6.8, 100], [4.3, 99.2], [2.3, 97.5], [1.1, 95.1], [0.3, 92.6], [0.1, 90], [0.1, 87.3], [0, 84.6], [0, 82], [0.2, 79.3], [0.4, 76.7], [0.7, 74.1], [1, 71.4], [1.2, 68.8], [1.5, 66.1]],
    labels: [[19, 'Rettifilo'], [23, 'Curva Grande'], [30, 'Roggia'], [38, 'Lesmo 1'], [44, 'Lesmo 2'], [54, 'Serraglio'], [64, 'Ascari'], [85, 'Parabolica']],
  },
  {
    id: 'monaco', name: 'Mônaco', country: 'Mônaco', minR: 0.1, start: 97, realM: 3337, dir: 'horário',
    pts: [[49.7, 19], [50.2, 16], [52.1, 13.4], [54, 10.9], [55.9, 8.3], [57.8, 5.8], [59.7, 3.2], [61.8, 1.3], [64.5, 1], [67.4, 1.4], [70.3, 1], [73.2, 0.7], [75.2, 2.1], [75.8, 4.9], [75.8, 8], [75.3, 11.2], [74.8, 14.3], [74.2, 17.4], [73.3, 20.5], [72, 23.4], [70.5, 26.2], [68.5, 28.7], [66.5, 31.1], [64.2, 33.4], [61.6, 35.1], [58.8, 36.7], [55.9, 38.1], [53.1, 39.5], [50.2, 40.7], [47.2, 41.8], [44.1, 42.5], [41, 43.3], [37.8, 43.8], [35.1, 45.3], [32.4, 46.4], [29.2, 46.3], [26.1, 46.7], [22.9, 47.1], [19.8, 47.5], [16.6, 48], [13.5, 48.5], [10.3, 49], [7.7, 50.5], [6.3, 53.4], [5.3, 56.4], [4.9, 59.6], [4.9, 62.8], [6, 65.6], [8.2, 67.8], [8.8, 70.9], [9.3, 74.1], [9.8, 77.2], [9.6, 80.2], [9.1, 83.2], [9.3, 86.2], [10.5, 89.1], [12.2, 91.8], [13.9, 93.9], [14.1, 95.6], [13.6, 96.8], [12.5, 97.5], [11, 97.5], [9.2, 96.3], [7.4, 93.6], [5.7, 90.9], [4.6, 88], [3.7, 84.9], [2.8, 81.9], [1.9, 78.8], [1.3, 75.7], [0.8, 72.6], [0.4, 69.4], [0.1, 66.2], [0, 63], [0.1, 59.9], [0.4, 56.7], [1.1, 53.6], [1.9, 50.5], [3.2, 48.1], [5.7, 46.8], [8.8, 46.2], [12, 45.8], [15.1, 45.1], [18.1, 44.2], [21.2, 43.3], [24.3, 42.5], [27.4, 42], [30.6, 41.6], [33.5, 40.4], [36.4, 39], [39.3, 37.8], [42.4, 36.9], [45.5, 36.4], [48.6, 35.9], [51.5, 34.7], [53.9, 32.6], [55.3, 29.8], [55.1, 26.6], [53.9, 23.7], [51.6, 21.5]],
    labels: [[0, 'Sainte Dévote'], [4, 'Beau Rivage'], [10, 'Casino'], [12, 'Grand Hotel'], [20, 'Portier'], [26, 'Túnel'], [33, 'Nouvelle Chicane'], [42, 'Tabac'], [48, 'Piscine'], [59, 'La Rascasse'], [78, 'Anthony Noghès']],
  },
  {
    id: 'suzuka', name: 'Suzuka', country: 'Japão', minR: 0.14, start: 0, realM: 5807, dir: 'em 8',
    pts: [[85.4, 28.6], [87.2, 30.8], [89.1, 33], [90.9, 35.1], [92.7, 37.3], [94.5, 39.5], [96.3, 41.7], [98.1, 43.9], [99.7, 46.2], [100, 49], [98.6, 51], [96.8, 52], [94.8, 51.7], [92.8, 50.4], [91.3, 48], [89.7, 45.7], [87.7, 43.9], [84.9, 43.5], [82.7, 42.2], [81.3, 40], [80.5, 37.2], [78.6, 35.2], [75.9, 34.6], [73.1, 34.3], [70.9, 32.6], [70.3, 29.8], [71.1, 27.1], [71.9, 24.4], [70.9, 21.8], [68.6, 20.3], [65.9, 19.2], [63.2, 18.8], [60.4, 19.2], [57.8, 20.4], [55.6, 22.2], [53.7, 24.3], [51.9, 26.5], [50.1, 28.7], [47.4, 29.3], [44.6, 29.4], [42.2, 28.7], [40.8, 26.6], [40, 24], [39.5, 21.2], [39, 18.4], [38.2, 16], [36.9, 14.4], [35.2, 14], [33.1, 14.7], [30.8, 16.4], [28.1, 17], [25.2, 17.1], [22.5, 16.6], [19.7, 15.7], [17.1, 14.6], [14.8, 13], [12.8, 10.9], [11.3, 8.5], [10.3, 5.9], [9.2, 3.3], [7.6, 1.3], [5.2, 0.3], [2.7, 1], [1, 2.5], [0.6, 4.7], [1.7, 7], [3.8, 8.9], [6, 10.6], [8.3, 12.3], [10.7, 13.8], [13.3, 15.1], [15.8, 16.3], [18.5, 17.3], [21.2, 18.2], [23.8, 19.2], [26.5, 20.2], [29.2, 21.1], [31.9, 22], [34.6, 22.9], [37.2, 23.8], [39.9, 24.8], [42.6, 25.6], [45.4, 25.1], [48, 24], [50.4, 22.5], [52.5, 20.6], [54.6, 18.7], [56.7, 16.8], [58.8, 15], [61.5, 14.8], [64.2, 14.6], [66.6, 13.1], [69.4, 13.1], [72.1, 14.1], [74.5, 15.6], [76.4, 17.6], [78.2, 19.8], [80, 22], [81.8, 24.2], [83.6, 26.4]],
    labels: [[10, 'Curva 1'], [20, 'Esses'], [32, 'Dunlop'], [38, 'Degner'], [46, 'Hairpin'], [53, '200R'], [62, 'Spoon'], [80, 'Cruzamento'], [86, '130R'], [92, 'Chicane Casio']],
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
    // só as curvas mais fechadas da pista (até 1,8× o raio mínimo)
    const tight = i < n && radius[i] < minR * 1.8;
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
