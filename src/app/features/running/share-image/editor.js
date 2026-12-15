// Editor «Compartir en Instagram» de una carrera: elegir o tomar una foto, mover y colorear los datos,
// y descargar o compartir la imagen. Todo ocurre en el teléfono: la foto no se sube a ningún sitio.
import './share-image.css';
import { openOverlay } from '../../../ui/sheet.js';
import { closeButton } from '../../../ui/back-button.js';
import { esc, $ } from '../../../core/dom.js';
import { notify } from '../../../core/common.js';
import { signedMediaUrl } from '../../../core/media/data.js';
import { FORMATS, LAYOUTS, SWATCHES, applyLayout, buildElements, hitElement, measure, render } from './draw.js';

const TABS = { foto: 'Foto', datos: 'Datos', orden: 'Diseño', color: 'Color' };
const styleKey = (userId) => `batmon_share_style_${userId}`;
const readStyle = (userId) => { try { return JSON.parse(localStorage.getItem(styleKey(userId))) || {}; } catch { return {}; } };

/**
 * @param run     { name, date, distanceKm, durationSec, elevation, segments, photos, photo }
 * @param userId  para recordar el estilo elegido
 * @param host    ventana <dialog> abierta sobre la que debe verse el editor
 */
export function openShareImage(run, userId, { host } = {}) {
  const saved = readStyle(userId);
  const state = {
    format: FORMATS[saved.format] ? saved.format : 'historia',
    layout: LAYOUTS[saved.layout] ? saved.layout : 'columna',
    color: saved.color || '#ffffff', routeColor: saved.routeColor || '#ff5a1f',
    labels: saved.labels !== false, shadow: saved.shadow !== false, group: saved.group === true,
    photo: { img: null, zoom: 1, dx: 0, dy: 0 },
    elements: buildElements(run),
  };
  state.elements.forEach((el) => { if (el.id !== 'text' && saved.on?.[el.id] !== undefined) el.on = saved.on[el.id]; });

  const modal = openOverlay(`<section class="share-studio__box" role="dialog" aria-modal="true" aria-label="Compartir carrera">
    <header class="share-studio__head">${closeButton()}<b>Compartir carrera</b></header>
    <div class="share-studio__stage">
      <div class="share-studio__frame"><canvas aria-label="Vista previa de la imagen"></canvas>
        <div class="share-studio__empty"><button type="button" class="btn" data-pick="camera">Tomar foto</button><button type="button" class="btn ghost" data-pick="gallery">Elegir foto</button></div>
      </div>
    </div>
    <p class="share-studio__hint">Arrastra cada dato para moverlo, o todos juntos con «Mover todo junto». Con dos dedos cambias su tamaño.</p>
    <nav class="share-studio__tabs">${Object.entries(TABS).map(([id, name]) => `<button type="button" data-tab="${id}">${name}</button>`).join('')}</nav>
    <div class="share-studio__panel"></div>
    <footer class="share-studio__actions"><button type="button" class="btn ghost" data-download>Descargar foto</button><button type="button" class="btn" data-send>Compartir</button></footer>
    <input type="file" accept="image/*" capture="environment" data-file="camera" hidden>
    <input type="file" accept="image/*" data-file="gallery" hidden>
  </section>`, { className: 'share-studio', backdrop: false });
  host?.append(modal); // sobre un <dialog> abierto, fuera de él quedaría tapado

  const canvas = $('canvas', modal), ctx = canvas.getContext('2d'), panel = $('.share-studio__panel', modal);
  let tab = 'foto', selected = null, guide = false, frame = 0;
  const size = () => ({ W: FORMATS[state.format][1], H: FORMATS[state.format][2] });
  const byId = (id) => state.elements.find((el) => el.id === id);
  const draw = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; render(ctx, state, { selected, guide }); }); };
  const save = () => localStorage.setItem(styleKey(userId), JSON.stringify({
    format: state.format, layout: state.layout, color: state.color, routeColor: state.routeColor, labels: state.labels, shadow: state.shadow, group: state.group,
    on: Object.fromEntries(state.elements.map((el) => [el.id, el.on])),
  }));
  // reacomoda según el diseño, salvo que la persona ya haya movido cosas a mano
  let custom = false;
  const arrange = (force = false) => { if (force) custom = false; if (!custom) applyLayout(ctx, state); draw(); };
  const resize = () => { const { W, H } = size(); canvas.width = W; canvas.height = H; canvas.parentElement.style.setProperty('--ratio', W / H); };

  /* ---------- Foto ---------- */
  function usePhoto(blob) {
    const url = URL.createObjectURL(blob), img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      state.photo = { img, zoom: 1, dx: 0, dy: 0 };
      $('.share-studio__empty', modal).hidden = true;
      showPanel(); draw();
    };
    img.onerror = () => { URL.revokeObjectURL(url); notify('No se pudo abrir esa imagen. Prueba con otra.', 'error'); };
    img.src = url;
  }
  async function useActivityPhoto(path) {
    try {
      const { data, error } = await signedMediaUrl(path, 600);
      if (error) throw error;
      const response = await fetch(data.signedUrl);
      if (!response.ok) throw new Error(response.statusText);
      usePhoto(await response.blob());
    } catch { notify('No se pudo cargar la foto de la actividad.', 'error'); }
  }
  modal.querySelectorAll('[data-file]').forEach((input) => { input.onchange = () => { if (input.files[0]) usePhoto(input.files[0]); input.value = ''; }; });

  /* ---------- Paneles ---------- */
  const chip = (attrs, label, on) => `<button type="button" class="share-chip" ${attrs} aria-pressed="${on}">${esc(label)}</button>`;
  const dots = (attr, current) => `<div class="share-swatches">${SWATCHES.map(([name, hex]) => `<button type="button" ${attr}="${hex}" style="--swatch:${hex}" aria-label="${name}" aria-pressed="${hex === current}"></button>`).join('')}<label class="share-swatch-custom" title="Otro color">+<input type="color" ${attr}-custom value="${current}" aria-label="Otro color"></label></div>`;
  const sizeSlider = (label, value, min, max) => `<label class="share-range">${label}<input type="range" data-size min="${min}" max="${max}" step="0.02" value="${value}"></label>`;

  function showPanel() {
    modal.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)));
    const el = byId(selected);
    if (tab === 'foto') {
      const own = (run.photos || []).map((path, i) => chip(`data-own="${esc(path)}"`, `Foto de la carrera ${i + 1}`, false)).join('');
      panel.innerHTML = `<div class="share-row">${chip('data-pick="camera"', 'Tomar foto', false)}${chip('data-pick="gallery"', 'Elegir foto', false)}${own}</div>
        ${state.photo.img ? sizeSlider('Acercar la foto (arrástrala para encuadrar)', state.photo.zoom, 1, 3) : '<p class="muted">Sin foto la imagen sale con fondo oscuro.</p>'}`;
    } else if (tab === 'datos') {
      panel.innerHTML = `<div class="share-row">${state.elements.map((item) => chip(`data-toggle="${item.id}"`, item.name, item.on)).join('')}</div>
        ${byId('text').on ? `<input class="share-text" data-text maxlength="40" placeholder="Escribe tu frase" value="${esc(byId('text').value)}">` : ''}
        <div class="share-row">${chip('data-labels', 'Títulos de los datos', state.labels)}${chip('data-group', 'Mover todo junto', state.group)}</div>`;
    } else if (tab === 'orden') {
      panel.innerHTML = `<div class="share-row">${Object.entries(LAYOUTS).map(([id, name]) => chip(`data-layout="${id}"`, name, !custom && state.layout === id)).join('')}</div>
        <div class="share-row">${Object.entries(FORMATS).map(([id, [name]]) => chip(`data-format="${id}"`, name, state.format === id)).join('')}</div>
        <div class="share-row">${chip('data-group', 'Mover todo junto', state.group)}</div>
        ${el ? sizeSlider(`Tamaño de «${esc(el.name)}»`, el.scale, 0.35, 2.4) : '<p class="muted">Toca un dato en la imagen para cambiar su tamaño.</p>'}`;
    } else {
      const route = byId('route');
      panel.innerHTML = el
        ? `<p class="share-label">Color de «${esc(el.name)}»</p>${dots('data-one', el.color || (el.kind === 'route' ? state.routeColor : state.color))}<div class="share-row">${chip('data-unselect', 'Volver a color general', false)}</div>`
        : `<p class="share-label">Color de la letra</p>${dots('data-all', state.color)}${route ? `<p class="share-label">Color de la ruta</p>${dots('data-route', state.routeColor)}` : ''}<div class="share-row">${chip('data-shadow', 'Sombra para leer mejor', state.shadow)}</div>`;
    }
  }

  function paint(attr, value) {
    if (attr === 'one') byId(selected).color = value;
    else if (attr === 'all') { state.color = value; state.elements.forEach((item) => { if (item.kind !== 'route') item.color = null; }); }
    else { state.routeColor = value; byId('route').color = null; }
    save(); draw();
  }

  modal.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    const d = button.dataset;
    if (d.pick) { $(`[data-file="${d.pick}"]`, modal).click(); return; }
    if (d.own) { useActivityPhoto(d.own); return; }
    if (d.tab) tab = d.tab;
    else if (d.toggle) { const item = byId(d.toggle); item.on = !item.on; if (selected === item.id && !item.on) selected = null; arrange(); save(); }
    else if (d.labels !== undefined) { state.labels = !state.labels; arrange(); save(); }
    else if (d.shadow !== undefined) { state.shadow = !state.shadow; save(); draw(); }
    else if (d.group !== undefined) { state.group = !state.group; save(); }
    else if (d.layout) { state.layout = d.layout; selected = null; arrange(true); save(); }
    else if (d.format) { state.format = d.format; state.photo.dx = state.photo.dy = 0; resize(); arrange(true); save(); }
    else if (d.one) paint('one', d.one);
    else if (d.all) paint('all', d.all);
    else if (d.route) paint('route', d.route);
    else if (d.unselect !== undefined) { byId(selected).color = null; selected = null; draw(); }
    else if (d.download !== undefined) { output(false); return; }
    else if (d.send !== undefined) { output(true); return; }
    else return;
    showPanel();
  });
  panel.addEventListener('input', (event) => {
    const input = event.target;
    if (input.matches('[data-size]')) {
      if (tab === 'foto') state.photo.zoom = Number(input.value);
      else { const item = byId(selected); item.scale = Number(input.value); keepInside(item); custom = true; }
    } else if (input.matches('[data-text]')) { byId('text').value = input.value; arrange(); return; }
    else if (input.matches('[data-one-custom]')) { paint('one', input.value); return; }
    else if (input.matches('[data-all-custom]')) { paint('all', input.value); return; }
    else if (input.matches('[data-route-custom]')) { paint('route', input.value); return; }
    draw();
  });

  /* ---------- Mover y cambiar tamaño con los dedos ---------- */
  const pointers = new Map();
  let drag = null, pinch = null;
  const toImage = (event) => {
    const box = canvas.getBoundingClientRect(), { W, H } = size();
    return { x: ((event.clientX - box.left) / box.width) * W, y: ((event.clientY - box.top) / box.height) * H };
  };
  // un dato nunca queda cortado por el borde de la imagen
  const keepInside = (el) => {
    const { w, h } = measure(ctx, state, el), { W, H } = size(), m = W * 0.02;
    const fit = (v, len, total) => (len + m * 2 >= total ? 0.5 : Math.max((len / 2 + m) / total, Math.min(1 - (len / 2 + m) / total, v)));
    el.x = fit(el.x, w, W); el.y = fit(el.y, h, H);
  };
  const gap = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  canvas.addEventListener('pointerdown', (event) => {
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, toImage(event));
    if (pointers.size === 2) {
      const el = byId(selected);
      pinch = { gap: gap(), from: el ? el.scale : state.photo.zoom, el };
      drag = null;
      return;
    }
    const at = pointers.get(event.pointerId), el = hitElement(ctx, state, at.x, at.y);
    selected = el?.id || null;
    const shown = state.elements.filter((item) => item.on && (item.kind !== 'line' || item.value));
    drag = !el ? { photo: true, x: at.x, y: at.y }
      : state.group ? { el, group: shown.map((item) => ({ item, x: item.x, y: item.y })), x: at.x, y: at.y }
        : { el, dx: el.x * size().W - at.x, dy: el.y * size().H - at.y };
    draw(); showPanel();
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!pointers.has(event.pointerId)) return;
    const at = toImage(event), { W, H } = size();
    pointers.set(event.pointerId, at);
    if (pinch && pointers.size === 2) {
      const factor = gap() / pinch.gap;
      if (pinch.el) { pinch.el.scale = Math.max(0.35, Math.min(2.4, pinch.from * factor)); keepInside(pinch.el); custom = true; }
      else state.photo.zoom = Math.max(1, Math.min(3, pinch.from * factor));
    } else if (drag?.group) {
      // todos los datos se mueven juntos y el conjunto no se sale de la imagen
      const m = W * 0.02, rects = drag.group.map(({ item, x, y }) => { const s = measure(ctx, state, item); return { l: x * W - s.w / 2, r: x * W + s.w / 2, t: y * H - s.h / 2, b: y * H + s.h / 2 }; });
      const dx = Math.max(m - Math.min(...rects.map((r) => r.l)), Math.min(W - m - Math.max(...rects.map((r) => r.r)), at.x - drag.x));
      const dy = Math.max(m - Math.min(...rects.map((r) => r.t)), Math.min(H - m - Math.max(...rects.map((r) => r.b)), at.y - drag.y));
      drag.group.forEach(({ item, x, y }) => { item.x = x + dx / W; item.y = y + dy / H; });
      custom = true;
    } else if (drag?.el) {
      let x = at.x + drag.dx;
      const y = at.y + drag.dy;
      guide = Math.abs(x - W / 2) < 22;          // imán al centro
      if (guide) x = W / 2;
      drag.el.x = x / W; drag.el.y = y / H;
      keepInside(drag.el);
      custom = true;
    } else if (drag?.photo) {
      state.photo.dx += at.x - drag.x; state.photo.dy += at.y - drag.y;
      drag.x = at.x; drag.y = at.y;
    }
    draw();
  });
  const release = (event) => {
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinch = null;
    if (!pointers.size) { drag = null; guide = false; draw(); showPanel(); }
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  /* ---------- Descargar / compartir ---------- */
  const toGallery = matchMedia('(pointer: coarse)').matches && !!navigator.canShare && navigator.canShare({ files: [new File([''], 'a.jpg', { type: 'image/jpeg' })] });
  if (toGallery) $('[data-download]', modal).textContent = 'Guardar en galería';
  async function output(share) {
    const buttons = modal.querySelectorAll('[data-download],[data-send]');
    buttons.forEach((b) => { b.disabled = true; });
    try {
      render(ctx, state);                          // sin marcas de selección
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.94));
      if (!blob) throw new Error('sin imagen');
      const file = new File([blob], `batmon-crowd-${run.date || 'carrera'}.jpg`, { type: 'image/jpeg' });
      // En el teléfono la hoja de compartir trae «Guardar imagen» / Fotos / Galería; una descarga normal iría a Archivos.
      if ((share || toGallery) && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
      } else {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(file); link.download = file.name;
        document.body.append(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 4000);
        notify(share ? 'Este navegador no comparte imágenes: se descargó para que la subas donde quieras.' : 'Imagen descargada.', 'success');
      }
    } catch (error) {
      if (error.name !== 'AbortError') notify('No se pudo crear la imagen. Inténtalo de nuevo.', 'error');
    } finally {
      buttons.forEach((b) => { b.disabled = false; });
      draw();
    }
  }

  // si cambias de pantalla, el editor se cierra
  const onHash = () => modal.remove();
  window.addEventListener('hashchange', onHash, { once: true });
  modal.addEventListener('click', (event) => { if (event.target.closest('[data-close]')) window.removeEventListener('hashchange', onHash); });

  resize(); arrange(true); showPanel();
  // se abre ya con la foto elegida en el formulario o con la de la carrera
  if (run.photo) usePhoto(run.photo);
  else if (run.photos?.[0]) useActivityPhoto(run.photos[0]);
  // las letras se redibujan cuando terminan de cargar las tipografías
  Promise.all([document.fonts.load('400 96px Anton'), document.fonts.load('700 100px Inter'), document.fonts.load('600 38px Inter')])
    .then(() => arrange()).catch(() => {});
}

/** Pregunta, al terminar de guardar una carrera, si quiere crear su imagen. */
export function offerShareImage(run, userId, onEdit) {
  const modal = openOverlay(`<section class="sheet" role="dialog" aria-modal="true" aria-label="Compartir carrera">
    <div class="sheet-h"><b>¡Carrera guardada!</b>${closeButton()}</div>
    <p>Crea una imagen con tu foto, tus datos y tu ruta para subirla a Instagram.</p>
    <button type="button" class="btn" data-create>Crear y descargar foto</button>
    ${onEdit ? '<button type="button" class="btn ghost" data-edit-run>Editar o publicar</button>' : ''}
  </section>`);
  $('[data-create]', modal).onclick = () => { modal.remove(); openShareImage(run, userId); };
  if (onEdit) $('[data-edit-run]', modal).onclick = () => { modal.remove(); onEdit(); };
}
