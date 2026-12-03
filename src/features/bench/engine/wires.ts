// Geometria dos fios: cor automática, desenho (curva de jumper ou trechos
// retos com cantos arredondados) e roteamento ortogonal automático.
import { clamp } from '../../../lib/format';
import { ALL_PINS, roleOf } from './parts';
import type { Dir, PartPositions, Point } from './types';

export function autoWireColor(a: string, b: string): string {
  const roles = [roleOf(a), roleOf(b)];
  const keys = [ALL_PINS[a].key, ALL_PINS[b].key];
  const has = (...r: string[]) => r.some((x) => (roles as string[]).includes(x));
  if (has('gnd', 'bat-', 'rail-')) return '#1f2937';
  if (has('bat+', 'pwr5', 'pwr33', 'vin', 'vin12', 'vcc', 'rail+')) return '#dc2626';
  if (has('motor', 'mout')) return '#f97316';
  if (has('sout')) return '#06b6d4';
  if (keys.some((k) => k === 'ENA' || k === 'ENB')) return '#eab308';
  if (keys.includes('CTRL')) return '#9333ea';
  return '#16a34a';
}

/** Cor do contorno do fio: mais escura; fios escuros ganham contorno claro para aparecer no tapete. */
export function shadeColor(hex: string, amt = -0.45): string {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (lum < 0.22) return '#7c8a9e';
  r = Math.round(r * (1 + amt));
  g = Math.round(g * (1 + amt));
  b = Math.round(b * (1 + amt));
  return `rgb(${clamp(r, 0, 255)},${clamp(g, 0, 255)},${clamp(b, 0, 255)})`;
}

export function roundedPolyline(P: Point[], r: number): string {
  let d = `M ${P[0].x} ${P[0].y}`;
  for (let i = 1; i < P.length - 1; i++) {
    const p0 = P[i - 1], p1 = P[i], p2 = P[i + 1];
    const l1 = Math.hypot(p1.x - p0.x, p1.y - p0.y), l2 = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const rr = Math.min(r, l1 / 2, l2 / 2);
    if (!(rr > 0.5)) {
      d += ` L ${p1.x} ${p1.y}`;
      continue;
    }
    const a = { x: p1.x + ((p0.x - p1.x) / l1) * rr, y: p1.y + ((p0.y - p1.y) / l1) * rr };
    const b = { x: p1.x + ((p2.x - p1.x) / l2) * rr, y: p1.y + ((p2.y - p1.y) / l2) * rr };
    d += ` L ${a.x} ${a.y} Q ${p1.x} ${p1.y} ${b.x} ${b.y}`;
  }
  const last = P[P.length - 1];
  return `${d} L ${last.x} ${last.y}`;
}

/** Fio sem dobras = curva de jumper "assentada"; com dobras = trechos retos (estilo Tinkercad). */
export function wirePathD(A: Point, da: Dir, B: Point, db: Dir, pts?: Point[]): string {
  if (!pts?.length) {
    const dist = Math.hypot(B.x - A.x, B.y - A.y);
    const c = clamp(dist * 0.4, 18, 110);
    return `M ${A.x} ${A.y} C ${A.x + da[0] * c} ${A.y + da[1] * c} ${B.x + db[0] * c} ${B.y + db[1] * c} ${B.x} ${B.y}`;
  }
  return roundedPolyline([A, ...pts, B], 7);
}

/** Insere uma dobra no segmento mais próximo do ponto clicado. */
export function insertWaypoint(A: Point, B: Point, pts: Point[], p: Point): Point[] {
  const P = [A, ...pts, B];
  let best = 0, bestD = Infinity;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1];
    const dx = b.x - a.x, dy = b.y - a.y;
    const L2 = dx * dx + dy * dy || 1;
    const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / L2, 0, 1);
    const d = Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  const next = [...pts];
  next.splice(best, 0, p);
  return next;
}

export const pinWorld = (id: string, pos: PartPositions): Point => {
  const p = ALL_PINS[id];
  const o = pos[p.part];
  return { x: o.x + p.x, y: o.y + p.y };
};

const sideKey = (id: string): string => {
  const p = ALL_PINS[id];
  return `${p.part}:${p.dir[0]},${p.dir[1]}`;
};

export function routePts(A: Point, da: Dir, B: Point, db: Dir, offA: number, offB: number): Point[] {
  const ha = da[0] !== 0, hb = db[0] !== 0;
  const a1 = { x: A.x + da[0] * offA, y: A.y + da[1] * offA };
  const b1 = { x: B.x + db[0] * offB, y: B.y + db[1] * offB };
  if (ha && !hb) return [a1, { x: a1.x, y: b1.y }, b1];
  if (!ha && hb) return [a1, { x: b1.x, y: a1.y }, b1];
  if (!ha && !hb) {
    const facing = da[1] === -db[1] && (B.y - A.y) * da[1] > 0;
    const y = facing ? (A.y + B.y) / 2 : da[1] > 0 ? Math.max(a1.y, b1.y) : Math.min(a1.y, b1.y);
    return Math.abs(A.x - B.x) < 1 ? [] : [{ x: A.x, y }, { x: B.x, y }];
  }
  const facing = da[0] === -db[0] && (B.x - A.x) * da[0] > 0;
  const x = facing ? (A.x + B.x) / 2 : da[0] > 0 ? Math.max(a1.x, b1.x) : Math.min(a1.x, b1.x);
  return Math.abs(A.y - B.y) < 1 ? [] : [{ x, y: A.y }, { x, y: B.y }];
}

/**
 * Distribui pistas por "canal" (lado de cada placa) para os fios não se
 * sobreporem; dentro de um grupo o vizinho mais próximo usa a pista interna.
 */
export function autoRouteWires(pairs: { a: string; b: string }[], pos: PartPositions): Point[][] {
  const P = (id: string) => pinWorld(id, pos);
  type Item = { i: number; a: string; b: string };
  const groups: Record<string, Item[]> = {};
  pairs.forEach((w, i) => {
    let a = w.a, b = w.b;
    if (sideKey(a) > sideKey(b)) [a, b] = [b, a];
    const key = `${sideKey(a)}>${sideKey(b)}`;
    (groups[key] ??= []).push({ i, a, b });
  });
  const counters: Record<string, number> = {};
  const result: Point[][] = new Array(pairs.length);
  const glen = (g: Item[]) => g.reduce((s, x) => s + Math.hypot(P(x.a).x - P(x.b).x, P(x.a).y - P(x.b).y), 0) / g.length;
  Object.values(groups)
    .sort((g1, g2) => glen(g1) - glen(g2))
    .forEach((g) => {
      const da = ALL_PINS[g[0].a].dir, db = ALL_PINS[g[0].b].dir;
      const ha = da[0] !== 0, hb = db[0] !== 0;
      const kA = (x: Item) => (ha && !hb ? Math.abs(P(x.a).y - P(x.b).y) : !ha && hb ? Math.abs(P(x.a).x - P(x.b).x) : 0);
      const kB = (x: Item) => (ha && !hb ? Math.abs(P(x.b).x - P(x.a).x) : !ha && hb ? Math.abs(P(x.b).y - P(x.a).y) : 0);
      const rankA = [...g].sort((p, q) => kA(p) - kA(q));
      const rankB = [...g].sort((p, q) => kB(p) - kB(q));
      const sa = sideKey(g[0].a), sb = sideKey(g[0].b);
      const baseA = counters[sa] ?? 0, baseB = counters[sb] ?? 0;
      counters[sa] = baseA + g.length;
      counters[sb] = sa === sb ? counters[sa] : baseB + g.length;
      g.forEach((x) => {
        const la = baseA + rankA.indexOf(x);
        const lb = (sa === sb ? baseA : baseB) + rankB.indexOf(x);
        const pts = routePts(P(x.a), da, P(x.b), db, 12 + la * 6, 12 + lb * 6).map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }));
        result[x.i] = x.a === pairs[x.i].a ? pts : pts.reverse();
      });
    });
  return result;
}
