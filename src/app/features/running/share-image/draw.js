// Dibuja la imagen para compartir una carrera: foto, datos, mapa de la ruta y la firma BATMON CROWD.
// La vista previa y el archivo que se descarga salen de la misma función `render`.
//
// PENDIENTE (idea para más adelante, todavía no se muestra en la app): FILTROS DE FOTO.
// Se pueden añadir en `drawPhoto` con `ctx.filter` (p. ej. 'grayscale(1)', 'contrast(1.2)',
// 'brightness(.8)') guardando la elección en `state.photo.filter`. Ojo: Safari antiguo ignora
// `ctx.filter`; ahí habría que procesar los píxeles con getImageData.
import { fmt, paceStr } from '../../../core/common.js';

export const FORMATS = { historia: ['Historia', 1080, 1920], retrato: ['Publicación', 1080, 1350], cuadrado: ['Cuadrado', 1080, 1080] };
export const LAYOUTS = { columna: 'Columna', centro: 'Centrado', fila: 'Horizontal', cuadricula: 'Cuadrícula' };
export const SWATCHES = [['Blanco', '#ffffff'], ['Negro', '#0d0d0d'], ['Gris', '#b9b9b6'], ['Naranja', '#ff5a1f'], ['Amarillo', '#ffd21f'], ['Rojo', '#a3162e'], ['Verde', '#7fd36b'], ['Azul', '#4da3ff']];
const TITLE = 'Anton, Impact, sans-serif';
const BODY = 'Inter, system-ui, sans-serif';

const duration = (sec) => {
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = Math.floor(sec % 60);
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m ${String(s).padStart(2, '0')}s`;
};

/** Segmentos de la ruta como [[x, y], …] en un cuadro de 1×1, respetando la forma real. */
function projectRoute(segments) {
  const point = (p) => (Array.isArray(p) ? [Number(p[1]), Number(p[0])] : [Number(p.lon), Number(p.lat)]);
  const groups = (segments || []).map((g) => g.map(point).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))).filter((g) => g.length > 1);
  if (!groups.length) return null;
  const all = groups.flat(), lats = all.map((p) => p[1]);
  const shrink = Math.cos(((Math.min(...lats) + Math.max(...lats)) / 2) * Math.PI / 180);
  const xs = all.map((p) => p[0] * shrink);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...lats), maxY = Math.max(...lats);
  const span = Math.max(maxX - minX, maxY - minY) || 1e-6;
  const w = (maxX - minX) / span, h = (maxY - minY) / span;
  return { w, h, lines: groups.map((g) => g.map(([x, y]) => [(x * shrink - minX) / span, (maxY - y) / span])) };
}

/** Elementos que se pueden poner en la imagen, según los datos que tenga la carrera. */
export function buildElements(run) {
  const km = Number(run.distanceKm) || 0, sec = Number(run.durationSec) || 0;
  const date = run.date ? new Date(`${run.date}T12:00:00`).toLocaleDateString('es-BO', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const route = projectRoute(run.segments);
  const list = [
    { id: 'brand', name: 'Batmon Crowd', kind: 'brand', value: 'BATMON CROWD', on: true },
    km > 0 && { id: 'distance', name: 'Distancia', kind: 'stat', value: `${fmt(km, 2)} km`, on: true },
    km > 0 && sec > 0 && { id: 'pace', name: 'Ritmo', kind: 'stat', value: paceStr(km, sec / 60), on: true },
    sec > 0 && { id: 'time', name: 'Duración', kind: 'stat', value: duration(sec), on: true },
    Number.isFinite(run.elevation) && { id: 'elevation', name: 'Desnivel', kind: 'stat', value: `${Math.round(run.elevation)} m`, on: false },
    route && { id: 'route', name: 'Mapa de ruta', kind: 'route', route, on: true },
    run.name && { id: 'title', name: 'Nombre', kind: 'line', value: run.name, size: 54, on: false },
    date && { id: 'date', name: 'Fecha', kind: 'line', value: date, size: 38, on: false },
    { id: 'text', name: 'Tu frase', kind: 'line', value: '', size: 50, on: false },
  ];
  return list.filter(Boolean).map((el) => ({ x: 0.5, y: 0.5, scale: 1, color: null, ...el }));
}

const unit = (state) => Math.max(0.62, FORMATS[state.format][2] / 1920);

/** Ancho y alto que ocupa un elemento, en píxeles de la imagen. */
export function measure(ctx, state, el) {
  const k = el.scale * unit(state);
  if (el.kind === 'route') { const side = 380 * k; return { w: Math.max(el.route.w * side, 60 * k) + 24 * k, h: Math.max(el.route.h * side, 60 * k) + 24 * k }; }
  if (el.kind === 'brand') { ctx.font = `400 ${96 * k}px ${TITLE}`; return { w: ctx.measureText(el.value).width + 8 * k, h: 112 * k }; }
  if (el.kind === 'line') { ctx.font = `700 ${el.size * k}px ${BODY}`; return { w: ctx.measureText(el.value || ' ').width, h: el.size * 1.3 * k }; }
  ctx.font = `700 ${100 * k}px ${BODY}`;
  const value = ctx.measureText(el.value).width;
  ctx.font = `600 ${38 * k}px ${BODY}`;
  return { w: Math.max(value, state.labels ? ctx.measureText(el.name).width : 0), h: (state.labels ? 160 : 112) * k };
}

/** Acomoda los elementos visibles según el diseño elegido. */
export function applyLayout(ctx, state) {
  const [, W, H] = FORMATS[state.format];
  const on = state.elements.filter((el) => el.on && (el.kind !== 'line' || el.value));
  const of = (...kinds) => on.filter((el) => kinds.includes(el.kind));
  state.elements.forEach((el) => { el.scale = 1; });
  const margin = H * 0.05;
  // apila filas (cada fila es una lista de elementos) centradas alrededor de `middle`
  const stack = (rows, middle, columns) => {
    const filled = rows.filter((row) => row.length);
    const gap = H * 0.014;
    let heights = filled.map((row) => Math.max(...row.map((el) => measure(ctx, state, el).h)));
    const total = () => heights.reduce((a, b) => a + b, 0) + gap * (filled.length - 1);
    if (total() > H - margin * 2) {                       // no entra: se achica todo junto
      const fit = (H - margin * 2) / total();
      filled.flat().forEach((el) => { el.scale *= fit; });
      heights = heights.map((h) => h * fit);
    }
    let y = Math.max(margin, Math.min(H - margin - total(), H * middle - total() / 2));
    filled.forEach((row, i) => {
      row.forEach((el, j) => { el.x = columns(row.length, j); el.y = (y + heights[i] / 2) / H; });
      y += heights[i] + gap;
    });
  };
  const one = (list) => list.map((el) => [el]);
  const spread = (centre) => (n, j) => (n === 1 ? centre : (j + 0.5) / n);
  const chunk = (list, size) => list.reduce((rows, el, i) => (i % size ? rows[rows.length - 1].push(el) : rows.push([el]), rows), []);
  const lines = one(of('line'));

  if (state.layout === 'fila') {
    const stats = of('stat');
    stats.forEach((el) => { el.scale = stats.length > 2 ? 0.66 : 0.85; });
    stack([...one(of('route')), ...lines, ...chunk(stats, 3), of('brand')], 0.8, spread(0.5));
  } else if (state.layout === 'cuadricula') {
    of('stat').forEach((el) => { el.scale = 0.82; });
    stack([...one(of('route')), ...lines, ...chunk(of('stat'), 2), of('brand')], 0.66, spread(0.5));
  } else {
    const side = state.layout === 'columna';
    of('stat', 'route').forEach((el) => { el.scale = 0.86; });
    if (side) of('brand').forEach((el) => { el.scale = 0.86; });
    if (side) of('line').forEach((el) => { el.scale = 0.72; });
    const rows = [...one(of('stat')), ...one(of('route')), ...lines];
    stack(side ? [...rows, of('brand')] : [of('brand'), ...rows], side ? 0.42 : 0.5, () => (side ? 0.27 : 0.5));
  }
  // que nada quede cortado por los costados
  on.forEach((el) => {
    let { w } = measure(ctx, state, el);
    if (w > W * 0.94) { el.scale *= (W * 0.94) / w; w = W * 0.94; }
    const half = (w / 2 + W * 0.03) / W;
    el.x = Math.max(half, Math.min(1 - half, el.x));
  });
}

function drawPhoto(ctx, state, W, H) {
  ctx.fillStyle = '#161616';
  ctx.fillRect(0, 0, W, H);
  const { img, zoom } = state.photo;
  if (!img) return;
  const cover = Math.max(W / img.width, H / img.height) * zoom;
  const w = img.width * cover, h = img.height * cover;
  const limitX = (w - W) / 2, limitY = (h - H) / 2;    // la foto siempre cubre todo el lienzo
  state.photo.dx = Math.max(-limitX, Math.min(limitX, state.photo.dx));
  state.photo.dy = Math.max(-limitY, Math.min(limitY, state.photo.dy));
  ctx.drawImage(img, (W - w) / 2 + state.photo.dx, (H - h) / 2 + state.photo.dy, w, h);
}

function drawElement(ctx, state, el, x, y) {
  const k = el.scale * unit(state), color = el.color || (el.kind === 'route' ? state.routeColor : state.color);
  const dark = /^#(0|1|2|3)/.test(color);
  ctx.save();
  ctx.fillStyle = ctx.strokeStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // sombra suave para que se lea sobre cualquier foto (clara si la letra es oscura)
  if (state.shadow) { ctx.shadowColor = dark ? 'rgba(255,255,255,.75)' : 'rgba(0,0,0,.55)'; ctx.shadowBlur = 18 * k; ctx.shadowOffsetY = 3 * k; }
  if (el.kind === 'route') {
    const side = 380 * k, { w, h, lines } = el.route;
    ctx.lineWidth = 11 * k; ctx.lineCap = ctx.lineJoin = 'round';
    for (const line of lines) {
      ctx.beginPath();
      line.forEach(([px, py], i) => ctx[i ? 'lineTo' : 'moveTo'](x + (px - w / 2) * side, y + (py - h / 2) * side));
      ctx.stroke();
    }
  } else if (el.kind === 'brand') {
    ctx.font = `400 ${96 * k}px ${TITLE}`;
    ctx.fillText(el.value, x, y);
  } else if (el.kind === 'line') {
    ctx.font = `700 ${el.size * k}px ${BODY}`;
    ctx.fillText(el.value, x, y);
  } else {
    if (state.labels) { ctx.font = `600 ${38 * k}px ${BODY}`; ctx.fillText(el.name, x, y - 52 * k); }
    ctx.font = `700 ${100 * k}px ${BODY}`;
    ctx.fillText(el.value, x, y + (state.labels ? 24 * k : 0));
  }
  ctx.restore();
}

/** Pinta todo. `selected` solo se usa en la vista previa para marcar lo que se está moviendo. */
export function render(ctx, state, { selected = null, guide = false } = {}) {
  const [, W, H] = FORMATS[state.format];
  drawPhoto(ctx, state, W, H);
  for (const el of state.elements) {
    if (!el.on || (el.kind === 'line' && !el.value)) continue;
    drawElement(ctx, state, el, el.x * W, el.y * H);
    if (el.id === selected) {
      const { w, h } = measure(ctx, state, el);
      ctx.save();
      ctx.setLineDash([18, 12]); ctx.lineWidth = 4; ctx.strokeStyle = '#fff'; ctx.shadowColor = '#000'; ctx.shadowBlur = 6;
      ctx.strokeRect(el.x * W - w / 2 - 16, el.y * H - h / 2 - 8, w + 32, h + 16);
      ctx.restore();
    }
  }
  if (guide) { ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillRect(W / 2 - 1.5, 0, 3, H); ctx.restore(); }
}

/** El elemento que está bajo el punto (px de la imagen), empezando por el de más arriba. */
export function hitElement(ctx, state, px, py) {
  const [, W, H] = FORMATS[state.format];
  return [...state.elements].reverse().find((el) => {
    if (!el.on || (el.kind === 'line' && !el.value)) return false;
    const { w, h } = measure(ctx, state, el);
    return Math.abs(px - el.x * W) <= Math.max(w / 2 + 24, 60) && Math.abs(py - el.y * H) <= Math.max(h / 2 + 12, 50);
  });
}
