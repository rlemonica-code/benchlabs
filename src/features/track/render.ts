// Desenho da pista e da telemetria em <canvas> (fora do React: roda a cada
// quadro dentro do requestAnimationFrame sem provocar re-render).
import { LINE_W, SENSOR_PITCH, type Track } from './engine/tracks';
import { TRACK_MOTORS, type RunState, type TrackConfig } from './engine/physics';

const pathCache = new WeakMap<Track, { path: Path2D; curbs: Path2D[] }>();
const miniCache = new WeakMap<Track, string>();
const labelCache = new WeakMap<Track, { key: string; placed: { r: { x: number; y: number; w: number; h: number }; text: string; main?: boolean }[] }>();

function trackPaths(T: Track) {
  let c = pathCache.get(T);
  if (!c) {
    const path = new Path2D();
    T.pts.forEach((p, i) => (i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y)));
    path.closePath();
    const curbs = T.curbs.filter(([a, b]) => b - a >= 4).map(([a, b]) => {
      const pp = new Path2D();
      for (let i = a - 2; i <= b + 2; i++) {
        const p = T.pts[(i + T.n) % T.n];
        if (i === a - 2) pp.moveTo(p.x, p.y);
        else pp.lineTo(p.x, p.y);
      }
      return pp;
    });
    c = { path, curbs };
    pathCache.set(T, c);
  }
  return c;
}

/** Polilinha simplificada (~160 pontos) para as miniaturas do seletor de pista. */
export function trackMini(T: Track): string {
  let m = miniCache.get(T);
  if (!m) {
    const step = Math.max(1, Math.floor(T.n / 160));
    m = T.pts.filter((_, i) => i % step === 0).map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(' ');
    miniCache.set(T, m);
  }
  return m;
}

export function drawRobot(ctx: CanvasRenderingContext2D, x: number, y: number, th: number, sensors: number[] | null, sensorD: number, ghost = false, scale = 1): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(th); // x local = frente, y local = lado direito
  if (scale !== 1) ctx.scale(scale, scale); // na visão geral o carrinho é desenhado maior para dar para ver
  ctx.globalAlpha = ghost ? 0.35 : 1;
  ctx.fillStyle = ghost ? '#e2e8f0' : '#334155'; // braço do sensor
  ctx.fillRect(0.04, -0.006, sensorD - 0.04, 0.012);
  ctx.fillStyle = ghost ? '#e2e8f0' : '#0b0f17'; // rodas
  ctx.fillRect(-0.033, -0.087, 0.066, 0.027);
  ctx.fillRect(-0.033, 0.06, 0.066, 0.027);
  if (!ghost) {
    ctx.fillStyle = '#475569';
    for (let k = -2; k <= 2; k++) {
      ctx.fillRect(k * 0.012 - 0.002, -0.087, 0.004, 0.027);
      ctx.fillRect(k * 0.012 - 0.002, 0.06, 0.004, 0.027);
    }
  }
  ctx.beginPath(); // chassi
  if (typeof ctx.roundRect === 'function') ctx.roundRect(-0.065, -0.058, 0.115, 0.116, 0.014);
  else ctx.rect(-0.065, -0.058, 0.115, 0.116);
  ctx.fillStyle = ghost ? 'rgba(226,232,240,0.6)' : 'rgba(6,95,70,0.92)';
  ctx.fill();
  ctx.lineWidth = 0.004;
  ctx.strokeStyle = ghost ? '#f8fafc' : '#34d399';
  ctx.stroke();
  if (!ghost) {
    ctx.fillStyle = '#f59e0b'; ctx.fillRect(-0.065, -0.012, 0.115, 0.024); // faixa da equipe
    ctx.fillStyle = '#1e293b'; ctx.fillRect(-0.06, -0.04, 0.03, 0.08); // bateria
    ctx.fillStyle = '#b91c1c'; ctx.fillRect(-0.024, -0.045, 0.03, 0.03); // L298N
    ctx.fillStyle = '#0e5aa7'; ctx.fillRect(0.012, 0.012, 0.03, 0.028); // Nano
  }
  ctx.fillStyle = ghost ? '#e2e8f0' : '#0f172a'; // barra de sensores
  ctx.fillRect(sensorD - 0.007, -0.04, 0.014, 0.08);
  for (let i = 0; i < 8; i++) {
    const ly = (i - 3.5) * SENSOR_PITCH;
    const on = !!sensors && sensors[i] > 200;
    ctx.beginPath();
    ctx.arc(sensorD, ly, 0.0032, 0, Math.PI * 2);
    ctx.fillStyle = ghost ? '#cbd5e1' : on ? '#ef4444' : '#52525b';
    ctx.fill();
  }
  ctx.restore();
}

export interface Camera {
  cx: number;
  cy: number;
  zoom: number;
  init: boolean;
  /** Zoom do usuário na visão geral (1 = pista inteira). */
  uz: number;
  /** Deslocamento do usuário na visão geral (px). */
  panX: number;
  panY: number;
  /** Última transformação usada (para o zoom na posição do mouse). */
  last?: { cx: number; cy: number };
}

/** Caixa do traçado (sem as margens vazias da pista). */
const bboxCache = new WeakMap<Track, { x0: number; y0: number; x1: number; y1: number }>();
function trackBox(T: Track) {
  let b = bboxCache.get(T);
  if (!b) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of T.pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
    const pad = 0.14;
    b = { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad };
    bboxCache.set(T, b);
  }
  return b;
}

/** Transformação mundo → tela: x' = a·x + c·y + e, y' = b·x + d·y + f. */
interface View { a: number; b: number; c: number; d: number; e: number; f: number; s: number }
const toScreen = (v: View, x: number, y: number) => ({ x: v.a * x + v.c * y + v.e, y: v.b * x + v.d * y + v.f });

export interface SceneOptions {
  cam: 'overview' | 'follow';
  showTrail: boolean;
  showGhost: boolean;
  showLabels: boolean;
}

interface Rect { x: number; y: number; w: number; h: number }
const overlaps = (a: Rect, b: Rect, pad = 0) =>
  a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;

/**
 * Câmera. Na visão geral a pista ocupa o máximo da tela: corta as margens
 * vazias e, se a pista for "em pé" numa tela larga (ou o contrário), gira 90°.
 * O aluno ainda pode dar zoom (roda/pinça) e arrastar.
 */
function computeView(T: Track, S: RunState, ui: SceneOptions, cr: Camera, cw: number, ch: number): View {
  const bb = trackBox(T);
  const bw = bb.x1 - bb.x0, bh = bb.y1 - bb.y0, M = 10;
  const kStraight = Math.min((cw - 2 * M) / bw, (ch - 2 * M) / bh);
  const kTurned = Math.min((cw - 2 * M) / bh, (ch - 2 * M) / bw);
  const turned = kTurned > kStraight * 1.08;
  const k0 = turned ? kTurned : kStraight;
  const cos = turned ? 0 : 1, sin = turned ? -1 : 0; // −90°: o "norte" vai para a esquerda
  let s: number, wx: number, wy: number, sx: number, sy: number;
  if (ui.cam === 'follow') {
    const tx = S.x + Math.cos(S.th) * 0.12, ty = S.y + Math.sin(S.th) * 0.12;
    if (!cr.init) { cr.cx = tx; cr.cy = ty; cr.init = true; }
    cr.cx += (tx - cr.cx) * 0.12;
    cr.cy += (ty - cr.cy) * 0.12;
    s = cr.zoom; wx = cr.cx; wy = cr.cy; sx = cw / 2; sy = ch / 2;
  } else {
    cr.init = false;
    s = k0 * cr.uz; wx = (bb.x0 + bb.x1) / 2; wy = (bb.y0 + bb.y1) / 2; sx = cw / 2 + cr.panX; sy = ch / 2 + cr.panY;
  }
  cr.last = { cx: cw / 2, cy: ch / 2 };
  const a = s * cos, b = s * sin, c = -s * sin, d = s * cos;
  return { a, b, c, d, e: sx - (a * wx + c * wy), f: sy - (b * wx + d * wy), s };
}

/**
 * Posiciona os nomes das curvas fora do traçado, sem se sobrepor entre si nem
 * aos painéis. Nome que não cabe em lugar nenhum fica de fora (menos poluição).
 */
function placeLabels(ctx: CanvasRenderingContext2D, T: Track, v: View, mat: Rect, cw: number, ch: number, items: { i: number; text: string; main?: boolean }[]) {
  const step = Math.max(1, Math.floor(T.n / 400));
  const sp: { x: number; y: number }[] = [];
  for (let i = 0; i < T.n; i += step) sp.push(toScreen(v, T.pts[i].x, T.pts[i].y));
  const clearOf = (r: Rect) => {
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    let m = Infinity;
    for (const p of sp) {
      const dx = Math.max(Math.abs(p.x - cx) - r.w / 2, 0), dy = Math.max(Math.abs(p.y - cy) - r.h / 2, 0);
      m = Math.min(m, Math.hypot(dx, dy));
    }
    return m;
  };
  const placed: { r: Rect; text: string; main?: boolean }[] = [];
  for (const it of items) {
    const p = toScreen(v, T.pts[it.i % T.n].x, T.pts[it.i % T.n].y), q = toScreen(v, T.pts[(it.i + 3) % T.n].x, T.pts[(it.i + 3) % T.n].y);
    const sx = p.x, sy = p.y;
    const tx = q.x - p.x, ty = q.y - p.y, tl = Math.hypot(tx, ty) || 1;
    const nx = -ty / tl, ny = tx / tl;
    const w = ctx.measureText(it.text).width + 6, h = 15;
    let best: Rect | null = null, bestScore = -Infinity;
    for (const side of [1, -1]) {
      for (const d of [10, 18, 28]) {
        const cx = sx + nx * side * (d + w / 2 * Math.abs(nx) + h / 2 * Math.abs(ny));
        const cy = sy + ny * side * (d + w / 2 * Math.abs(nx) + h / 2 * Math.abs(ny));
        const r = { x: cx - w / 2, y: cy - h / 2, w, h };
        // dentro da lona (e da tela)
        if (r.x < Math.max(2, mat.x + 3) || r.y < Math.max(2, mat.y + 3) || r.x + r.w > Math.min(cw - 2, mat.x + mat.w - 3) || r.y + r.h > Math.min(ch - 2, mat.y + mat.h - 3)) continue;
        if (placed.some((pl) => overlaps(pl.r, r, 3))) continue;
        const c = clearOf(r);
        if (c < 7) continue;
        const score = Math.min(c, 14) - d * 0.3;
        if (score > bestScore) { bestScore = score; best = r; }
      }
    }
    if (best) placed.push({ r: best, text: it.text, main: it.main });
  }
  return placed;
}

/** Ajusta o tamanho interno do canvas ao tamanho na tela (nitidez em telas retina). */
function fitCanvas(canvas: HTMLCanvasElement, w: number, h: number, dpr: number, setStyle: boolean) {
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    if (setStyle) {
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    }
  }
}

export function drawScene(canvas: HTMLCanvasElement, wrap: HTMLElement, S: RunState, T: Track, cfg: TrackConfig, ui: SceneOptions, cr: Camera): void {
  const dpr = window.devicePixelRatio || 1;
  const cw = wrap.clientWidth, ch = wrap.clientHeight;
  if (cw < 10 || ch < 10) return;
  fitCanvas(canvas, cw, ch, dpr, true);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const paths = trackPaths(T);
  const v = computeView(T, S, ui, cr, cw, ch);
  const k = v.s;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#141920';
  ctx.fillRect(0, 0, cw, ch);
  ctx.setTransform(dpr * v.a, dpr * v.b, dpr * v.c, dpr * v.d, dpr * v.e, dpr * v.f);
  const px = 1 / k; // 1 pixel de tela em metros
  const bb = trackBox(T);
  // gramado com faixas de corte
  ctx.save();
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') ctx.roundRect(bb.x0, bb.y0, bb.x1 - bb.x0, bb.y1 - bb.y0, 10 * px);
  else ctx.rect(bb.x0, bb.y0, bb.x1 - bb.x0, bb.y1 - bb.y0);
  ctx.clip();
  for (let x = bb.x0, j = 0; x < bb.x1; x += 0.5, j++) {
    ctx.fillStyle = j % 2 ? '#24582f' : '#1f4f2b';
    ctx.fillRect(x, bb.y0, Math.min(0.5, bb.x1 - x), bb.y1 - bb.y0);
  }
  ctx.restore();
  ctx.lineJoin = 'round';
  // faixa da pista estreita (não gruda nos trechos paralelos)
  const band = Math.max(0.075, 6 * px);
  // zebras só nas curvas mais fechadas
  ctx.lineCap = 'butt';
  for (const pp of paths.curbs) {
    ctx.lineWidth = band + Math.max(0.024, 3 * px);
    ctx.strokeStyle = '#f8fafc';
    ctx.stroke(pp);
    ctx.setLineDash([Math.max(0.025, 3 * px), Math.max(0.025, 3 * px)]);
    ctx.strokeStyle = '#dc2626';
    ctx.stroke(pp);
    ctx.setLineDash([]);
  }
  ctx.lineCap = 'round';
  ctx.lineWidth = band + 2 * px;
  ctx.strokeStyle = '#8f99a6';
  ctx.stroke(paths.path);
  ctx.lineWidth = band;
  ctx.strokeStyle = '#eef0f3';
  ctx.stroke(paths.path);
  // largada quadriculada e setores
  const across = (i: number, fn: () => void) => {
    const p = T.pts[i], q = T.pts[(i + 2) % T.n];
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(q.y - p.y, q.x - p.x));
    fn();
    ctx.restore();
  };
  const drawStart = () => across(0, () => {
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 6; c++) {
        ctx.fillStyle = (r + c) % 2 ? '#111827' : '#f8fafc';
        ctx.fillRect(-0.025 + r * 0.025, -0.075 + c * 0.025, 0.025, 0.025);
      }
    }
  });
  // fita preta (o que os sensores leem); nunca mais fina que 2,5 px na tela
  ctx.lineWidth = Math.max(LINE_W, 2.5 * px);
  ctx.strokeStyle = '#111317';
  ctx.stroke(paths.path);
  // marcas discretas de setor (S2 e S3)
  T.sectorIdx.forEach((si, j) => across(si, () => {
    const len = Math.max(0.07, 9 * px);
    ctx.fillStyle = j ? '#3b82f6' : '#d97706';
    ctx.fillRect(-1.5 * px, -len, 3 * px, 2 * len);
  }));
  drawStart();
  // marcas de derrapagem
  ctx.fillStyle = 'rgba(17,24,39,0.38)';
  for (const p of S.skids) ctx.fillRect(p.x - 0.005, p.y - 0.005, 0.01, 0.01);
  // rastro colorido pela velocidade
  if (ui.showTrail && S.trail.length > 1) {
    const bins = Array.from({ length: 8 }, () => new Path2D());
    const vmax = (TRACK_MOTORS[cfg.motor] ?? TRACK_MOTORS.tt).vmax;
    for (let i = 1; i < S.trail.length; i++) {
      const a = S.trail[i - 1], b = S.trail[i];
      if (Math.hypot(b.x - a.x, b.y - a.y) > 0.2) continue;
      const bi = Math.min(7, Math.max(0, Math.floor((Math.abs(b.v) / vmax) * 8)));
      bins[bi].moveTo(a.x, a.y);
      bins[bi].lineTo(b.x, b.y);
    }
    ctx.lineWidth = Math.max(0.006, 1.6 / k);
    ctx.lineCap = 'round';
    bins.forEach((pp, i) => {
      ctx.strokeStyle = `hsla(${210 - i * 30}, 95%, 55%, 0.85)`;
      ctx.stroke(pp);
    });
  }
  // carrinho com no mínimo ~30 px de comprimento na tela
  const robotScale = Math.max(1, 30 / (0.17 * k));
  // fantasma da melhor volta
  if (ui.showGhost && S.ghost && S.ghost.length > 2 && S.status !== 'off') {
    const lt = S.t - S.lapStartT;
    let lo = 0, hi = S.ghost.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (S.ghost[mid].t < lt) lo = mid + 1;
      else hi = mid;
    }
    const g = S.ghost[lo];
    if (g) drawRobot(ctx, g.x, g.y, g.th, null, cfg.sensorD, true, robotScale);
  }
  // robô
  drawRobot(ctx, S.x, S.y, S.th, S.sensors, cfg.sensorD, false, robotScale);
  if (S.status === 'off' && S.offAt) {
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = Math.max(0.006, 3 / k);
    ctx.beginPath();
    ctx.arc(S.offAt.x, S.offAt.y, Math.max(0.12, 22 * px), 0, Math.PI * 2);
    ctx.stroke();
  }
  // nomes das curvas (coordenadas de tela)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.font = '600 12px Barlow, ui-sans-serif, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const items = [{ i: 0, text: 'LARGADA', main: true }, ...(ui.showLabels ? T.labels.map((l) => ({ i: l.i, text: l.text })) : [])];
  const c0 = toScreen(v, bb.x0, bb.y0), c1 = toScreen(v, bb.x1, bb.y1);
  const mat = { x: Math.min(c0.x, c1.x), y: Math.min(c0.y, c1.y), w: Math.abs(c1.x - c0.x), h: Math.abs(c1.y - c0.y) };
  const key = `${ui.cam}|${ui.showLabels}|${[v.a, v.b, v.e, v.f].map((n) => n.toFixed(1)).join(',')}|${cw}x${ch}`;
  let lay = labelCache.get(T);
  if (ui.cam === 'follow') lay = { key, placed: [] }; // seguindo o robô a tela muda a cada quadro: sem nomes
  else if (!lay || lay.key !== key) {
    lay = { key, placed: placeLabels(ctx, T, v, mat, cw, ch, items) };
    labelCache.set(T, lay);
  }
  for (const l of lay.placed) {
    const cx = l.r.x + l.r.w / 2, cy = l.r.y + l.r.h / 2;
    ctx.font = l.main ? '700 12px Barlow, ui-sans-serif, sans-serif' : '600 12px Barlow, ui-sans-serif, sans-serif';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(12,30,18,0.85)';
    ctx.strokeText(l.text, cx, cy);
    ctx.fillStyle = l.main ? '#ffc23d' : '#eef2f6';
    ctx.fillText(l.text, cx, cy);
  }
  // minimapa na câmera que segue o carro
  if (ui.cam === 'follow') {
    const mw = 190, mk = mw / T.W, mh = T.H * mk, mx = cw - mw - 12, my = 12;
    ctx.fillStyle = 'rgba(20,25,32,0.88)';
    ctx.fillRect(mx - 6, my - 6, mw + 12, mh + 12);
    ctx.setTransform(dpr * mk, 0, 0, dpr * mk, dpr * mx, dpr * my);
    ctx.lineWidth = 2.5 / mk;
    ctx.strokeStyle = '#cbd5e1';
    ctx.stroke(paths.path);
    ctx.fillStyle = '#b47cff';
    ctx.beginPath();
    ctx.arc(S.x, S.y, 5 / mk, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Gráfico rolante de 8 s: erro (pos − 3500) e PWM dos dois motores. */
export function drawChart(c: HTMLCanvasElement, S: RunState): void {
  const dpr = window.devicePixelRatio || 1;
  const w = c.clientWidth, h = c.clientHeight;
  if (w < 10 || h < 10) return;
  fitCanvas(c, w, h, dpr, false);
  const ctx = c.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#141920';
  ctx.fillRect(0, 0, w, h);
  const tele = S.tele;
  const span = 8;
  const tEnd = Math.max(span, S.t), t0 = tEnd - span;
  const X = (t: number) => 34 + ((t - t0) / span) * (w - 42);
  const h1 = (h - 22) * 0.55, h2 = (h - 22) * 0.45;
  const Y1 = (e: number) => 8 + h1 / 2 - (e / 3500) * (h1 / 2 - 2);
  const Y2 = (p: number) => 16 + h1 + h2 / 2 - (p / 255) * (h2 / 2 - 2);
  // linha perdida (fundo vermelho)
  ctx.fillStyle = 'rgba(229,56,59,0.2)';
  for (let i = 1; i < tele.length; i++) {
    if (!tele[i].on && tele[i].t >= t0) ctx.fillRect(X(tele[i - 1].t), 6, Math.max(1, X(tele[i].t) - X(tele[i - 1].t)), h - 12);
  }
  ctx.strokeStyle = '#2a3341';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(34, Y1(0)); ctx.lineTo(w - 8, Y1(0));
  ctx.moveTo(34, Y2(0)); ctx.lineTo(w - 8, Y2(0));
  ctx.stroke();
  ctx.fillStyle = '#738090';
  ctx.font = '600 11px Barlow, ui-sans-serif, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('erro', 2, Y1(0));
  ctx.fillText('PWM', 2, Y2(0));
  ctx.fillText('+3500', 2, Y1(3500) + 4);
  ctx.fillText('−3500', 2, Y1(-3500) - 4);
  const line = (get: (d: RunState['tele'][number]) => number, Y: (v: number) => number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    let started = false, prevT = -1;
    for (const d of tele) {
      if (d.t < t0) continue;
      const x = X(d.t), y = Y(get(d));
      if (!started || d.t - prevT > 0.1) {
        ctx.moveTo(x, y);
        started = true;
      } else ctx.lineTo(x, y);
      prevT = d.t;
    }
    ctx.stroke();
  };
  line((d) => d.e, Y1, '#5ccfd6');
  line((d) => d.L, Y2, '#35d07f');
  line((d) => d.R, Y2, '#ffc23d');
  ctx.textAlign = 'right';
  ctx.fillStyle = '#5ccfd6';
  ctx.fillText('erro (pos − 3500)', w - 8, 10);
  ctx.fillStyle = '#35d07f';
  ctx.fillText('PWM esq', w - 70, h - 8);
  ctx.fillStyle = '#ffc23d';
  ctx.fillText('PWM dir', w - 8, h - 8);
}
