// Desenho da pista e da telemetria em <canvas> (fora do React: roda a cada
// quadro dentro do requestAnimationFrame sem provocar re-render).
import { LINE_W, SENSOR_PITCH, type Track } from './engine/tracks';
import { TRACK_MOTORS, type RunState, type TrackConfig } from './engine/physics';

const pathCache = new WeakMap<Track, { path: Path2D; curbs: Path2D[] }>();
const miniCache = new WeakMap<Track, string>();

function trackPaths(T: Track) {
  let c = pathCache.get(T);
  if (!c) {
    const path = new Path2D();
    T.pts.forEach((p, i) => (i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y)));
    path.closePath();
    const curbs = T.curbs.map(([a, b]) => {
      const pp = new Path2D();
      for (let i = a - 3; i <= b + 3; i++) {
        const p = T.pts[(i + T.n) % T.n];
        if (i === a - 3) pp.moveTo(p.x, p.y);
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

export function drawRobot(ctx: CanvasRenderingContext2D, x: number, y: number, th: number, sensors: number[] | null, sensorD: number, ghost = false): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(th); // x local = frente, y local = lado direito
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
}

export interface SceneOptions {
  cam: 'overview' | 'follow';
  showTrail: boolean;
  showGhost: boolean;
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
  // câmera
  let k: number, ox: number, oy: number;
  if (ui.cam === 'follow') {
    const tx = S.x + Math.cos(S.th) * 0.12, ty = S.y + Math.sin(S.th) * 0.12;
    if (!cr.init) {
      cr.cx = tx;
      cr.cy = ty;
      cr.init = true;
    }
    cr.cx += (tx - cr.cx) * 0.12;
    cr.cy += (ty - cr.cy) * 0.12;
    k = cr.zoom;
    ox = cw / 2 - cr.cx * k;
    oy = ch / 2 - cr.cy * k;
  } else {
    cr.init = false;
    k = Math.min((cw - 30) / T.W, (ch - 30) / T.H);
    ox = (cw - T.W * k) / 2;
    oy = (ch - T.H * k) / 2;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#141920';
  ctx.fillRect(0, 0, cw, ch);
  ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy);
  // gramado com faixas de corte
  for (let x = 0, j = 0; x < T.W; x += 0.5, j++) {
    ctx.fillStyle = j % 2 ? '#24582f' : '#1f4f2b';
    ctx.fillRect(x, 0, Math.min(0.5, T.W - x), T.H);
  }
  ctx.lineWidth = 0.01;
  ctx.strokeStyle = '#14361d';
  ctx.strokeRect(0, 0, T.W, T.H);
  // zebras
  ctx.lineJoin = 'round';
  ctx.lineCap = 'butt';
  for (const pp of paths.curbs) {
    ctx.setLineDash([]);
    ctx.lineWidth = 0.19;
    ctx.strokeStyle = '#f8fafc';
    ctx.stroke(pp);
    ctx.setLineDash([0.025, 0.025]);
    ctx.strokeStyle = '#dc2626';
    ctx.stroke(pp);
  }
  ctx.setLineDash([]);
  // faixa da pista (impressa clara) + bordas
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.164;
  ctx.strokeStyle = '#8f99a6';
  ctx.stroke(paths.path);
  ctx.lineWidth = 0.15;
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
  across(0, () => {
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 6; c++) {
        ctx.fillStyle = (r + c) % 2 ? '#111827' : '#f8fafc';
        ctx.fillRect(-0.025 + r * 0.025, -0.075 + c * 0.025, 0.025, 0.025);
      }
    }
  });
  T.sectorIdx.forEach((si, j) => across(si, () => {
    ctx.fillStyle = j ? '#3b82f6' : '#facc15';
    ctx.fillRect(-0.004, -0.075, 0.008, 0.15);
  }));
  // fita preta (o que os sensores leem)
  ctx.lineWidth = LINE_W;
  ctx.strokeStyle = '#0a0a0a';
  ctx.stroke(paths.path);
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
    ctx.lineWidth = Math.max(0.006, 2.2 / k);
    ctx.lineCap = 'round';
    bins.forEach((pp, i) => {
      ctx.strokeStyle = `hsla(${210 - i * 30}, 95%, 55%, 0.85)`;
      ctx.stroke(pp);
    });
  }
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
    if (g) drawRobot(ctx, g.x, g.y, g.th, null, cfg.sensorD, true);
  }
  // robô
  drawRobot(ctx, S.x, S.y, S.th, S.sensors, cfg.sensorD, false);
  if (S.status === 'off' && S.offAt) {
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = Math.max(0.006, 3 / k);
    ctx.beginPath();
    ctx.arc(S.offAt.x, S.offAt.y, 0.12, 0, Math.PI * 2);
    ctx.stroke();
  }
  // nomes das curvas (coordenadas de tela)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.font = '700 13px "Saira Condensed", "Arial Narrow", ui-sans-serif, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const l of T.labels) {
    const sx = l.x * k + ox, sy = l.y * k + oy;
    if (sx < -60 || sy < -20 || sx > cw + 60 || sy > ch + 20) continue;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(20,25,32,0.9)';
    ctx.strokeText(l.text, sx, sy);
    ctx.fillStyle = '#eef2f6';
    ctx.fillText(l.text, sx, sy);
  }
  {
    const p = T.pts[0];
    const sx = p.x * k + ox, sy = p.y * k + oy;
    ctx.font = '800 13px "Saira Condensed", "Arial Narrow", ui-sans-serif, sans-serif';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(20,25,32,0.9)';
    ctx.strokeText('LARGADA', sx, sy - 0.16 * k - 6);
    ctx.fillStyle = '#ffc23d';
    ctx.fillText('LARGADA', sx, sy - 0.16 * k - 6);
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
