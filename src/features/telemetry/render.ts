// Desenho em canvas da aba Telemetria (fora do React, chamado no
// requestAnimationFrame). Cores lidas dos tokens do tema (@theme em index.css).
import { clamp } from '../../lib/format';
import type { Track } from '../track/engine/tracks';
import type { CarPose } from './engine/virtualCar';

export interface Pt { x: number; y: number; v: number }

/** Histórico dos gráficos (janela fixa de amostras). */
export interface TraceHistory {
  e: number[];
  u: number[];
  pl: number[];
  pr: number[];
  v: number[];
}
export const TRACE_LEN = 250; // 10 s a 25 Hz

const css = (name: string, fallback: string): string => {
  if (typeof document === 'undefined') return fallback;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
};
const theme = () => ({
  poco: css('--color-poco', '#141920'),
  line: css('--color-line', '#364151'),
  soft: css('--color-line-soft', '#2a3341'),
  chalk: css('--color-chalk', '#eef2f6'),
  fog: css('--color-fog', '#a6b1be'),
  dim: css('--color-dim', '#738090'),
  go: css('--color-go', '#35d07f'),
  zebra: css('--color-zebra', '#e5383b'),
  cobre: css('--color-cobre', '#e5914c'),
  roxo: css('--color-roxo', '#b47cff'),
  sinal: css('--color-sinal', '#ffc23d'),
});
const FONT = "600 12px 'Barlow', system-ui, sans-serif";
const NUM = "700 13px 'Saira Condensed', 'Arial Narrow', sans-serif";

/** Ajusta o canvas ao tamanho na tela (nítido em telas de alta densidade). */
export function fitCanvas(c: HTMLCanvasElement): [CanvasRenderingContext2D, number, number] | null {
  const w = c.clientWidth, h = c.clientHeight;
  if (!w || !h) return null;
  const r = window.devicePixelRatio || 1;
  if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) {
    c.width = Math.round(w * r);
    c.height = Math.round(h * r);
  }
  const g = c.getContext('2d');
  if (!g) return null;
  g.setTransform(r, 0, 0, r, 0, 0);
  g.clearRect(0, 0, w, h);
  return [g, w, h];
}

/** Cor do rastro pela fração da velocidade máxima do motor: verde devagar, âmbar médio, zebra no limite. */
function speedColor(v: number, vmax: number, T: ReturnType<typeof theme>): string {
  const t = clamp(v / Math.max(vmax, 1e-6), 0, 1);
  return t < 0.5 ? T.go : t < 0.8 ? T.sinal : T.zebra;
}

/**
 * Mapa da pista. Com o simulador: o traçado verdadeiro + o carro.
 * Com o carro real: o caminho estimado pela odometria (`trail`) e a volta anterior (`ref`).
 */
export function drawMap(c: HTMLCanvasElement, o: { track?: Track | null; pose?: CarPose | null; trail: Pt[]; ref: Pt[] | null; vmax: number; emptyText: string }): void {
  const fit = fitCanvas(c);
  if (!fit) return;
  const [g, w, h] = fit;
  const T = theme();
  const pts: { x: number; y: number }[] = o.track ? o.track.pts : [...(o.ref ?? []), ...o.trail];
  if (pts.length < 2) {
    g.fillStyle = T.dim;
    g.font = FONT;
    g.textAlign = 'center';
    g.fillText(o.emptyText, w / 2, h / 2);
    return;
  }
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  const pad = 18;
  const s = Math.min((w - 2 * pad) / Math.max(x1 - x0, 1e-3), (h - 2 * pad) / Math.max(y1 - y0, 1e-3));
  const ox = (w - (x1 - x0) * s) / 2, oy = (h - (y1 - y0) * s) / 2;
  // Simulador: coordenadas da Pista (y para baixo). Odometria: y para cima.
  const flip = !o.track;
  const X = (p: { x: number }) => ox + (p.x - x0) * s;
  const Y = (p: { y: number }) => (flip ? h - (oy + (p.y - y0) * s) : oy + (p.y - y0) * s);
  const path = (arr: { x: number; y: number }[], color: string, width: number, closed = false) => {
    if (arr.length < 2) return;
    g.strokeStyle = color;
    g.lineWidth = width;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    arr.forEach((p, i) => (i ? g.lineTo(X(p), Y(p)) : g.moveTo(X(p), Y(p))));
    if (closed) g.closePath();
    g.stroke();
  };
  if (o.track) {
    path(o.track.pts, T.soft, 12, true);
    path(o.track.pts, T.chalk, 1.5, true);
    // faixa de chegada (onde o carro conta a volta)
    const a = o.track.pts[0], b = o.track.pts[3 % o.track.n];
    const ang = Math.atan2(Y(b) - Y(a), X(b) - X(a)) + Math.PI / 2;
    g.save();
    g.translate(X(a), Y(a));
    g.rotate(ang);
    for (let i = -2; i < 2; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? T.chalk : '#000'; g.fillRect(i * 4, -4 + j * 4, 4, 4); }
    g.restore();
  } else if (o.ref) {
    path(o.ref, T.soft, 12);
    path(o.ref, T.line, 2);
  }
  const vmax = o.vmax;
  g.lineWidth = 3;
  for (let i = 1; i < o.trail.length; i++) {
    g.strokeStyle = speedColor(o.trail[i].v, vmax, T);
    g.beginPath();
    g.moveTo(X(o.trail[i - 1]), Y(o.trail[i - 1]));
    g.lineTo(X(o.trail[i]), Y(o.trail[i]));
    g.stroke();
  }
  const car = o.pose ?? (o.trail.length ? o.trail[o.trail.length - 1] : null);
  if (car) {
    g.fillStyle = T.chalk;
    g.shadowColor = T.roxo;
    g.shadowBlur = 12;
    g.beginPath();
    g.arc(X(car), Y(car), 5.5, 0, Math.PI * 2);
    g.fill();
    g.shadowBlur = 0;
  }
}

/** Gráficos empilhados de telemetria (velocidade, PWM, erro, PID). */
export function drawTraces(c: HTMLCanvasElement, H: TraceHistory): void {
  const fit = fitCanvas(c);
  if (!fit) return;
  const [g, w, h] = fit;
  const T = theme();
  const vmax = Math.max(0.2, ...H.v) * 1.15;
  const lanes: { t: string; unit: string; s: [number[], string][]; a: number; b: number; fmt: (v: number) => string }[] = [
    { t: 'Velocidade', unit: 'm/s', s: [[H.v, T.go]], a: 0, b: vmax, fmt: (v) => v.toFixed(2).replace('.', ',') },
    { t: 'PWM', unit: 'esq / dir', s: [[H.pl, T.cobre], [H.pr, T.sinal]], a: -255, b: 255, fmt: (v) => String(Math.round(v)) },
    { t: 'Erro', unit: 'posição − 3500', s: [[H.e, T.chalk]], a: -3500, b: 3500, fmt: (v) => String(Math.round(v)) },
    { t: 'PID', unit: 'correção', s: [[H.u, T.roxo]], a: -300, b: 300, fmt: (v) => v.toFixed(0) },
  ];
  const lh = h / lanes.length;
  g.strokeStyle = T.soft;
  g.lineWidth = 1;
  for (let k = 1; k < 10; k++) {
    const x = Math.round((w * k) / 10) + 0.5;
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
  }
  lanes.forEach((l, k) => {
    const top = k * lh, pad = 18;
    const y = (v: number) => top + pad + (1 - (clamp(v, l.a, l.b) - l.a) / (l.b - l.a)) * (lh - pad - 6);
    g.strokeStyle = T.line;
    g.beginPath(); g.moveTo(0, top + 0.5); g.lineTo(w, top + 0.5); g.stroke();
    if (l.a < 0) {
      g.setLineDash([3, 4]);
      g.strokeStyle = T.soft;
      g.beginPath(); g.moveTo(0, y(0)); g.lineTo(w, y(0)); g.stroke();
      g.setLineDash([]);
    }
    for (const [arr, color] of l.s) {
      if (arr.length < 2) continue;
      g.strokeStyle = color;
      g.lineWidth = 1.7;
      g.beginPath();
      const off = TRACE_LEN - arr.length;
      arr.forEach((v, i) => {
        const x = ((off + i) / (TRACE_LEN - 1)) * w;
        if (i) g.lineTo(x, y(v)); else g.moveTo(x, y(v));
      });
      g.stroke();
    }
    g.font = FONT;
    g.textAlign = 'left';
    g.fillStyle = T.fog;
    g.fillText(w < 420 ? l.t : `${l.t} · ${l.unit}`, 6, top + 13);
    g.textAlign = 'right';
    g.font = NUM;
    let xr = w - 6;
    for (let i = l.s.length - 1; i >= 0; i--) {
      const [arr, color] = l.s[i];
      const txt = arr.length ? l.fmt(arr[arr.length - 1]) : '—';
      g.fillStyle = color;
      g.fillText(txt, xr, top + 14);
      xr -= g.measureText(txt).width + 10;
    }
  });
}
