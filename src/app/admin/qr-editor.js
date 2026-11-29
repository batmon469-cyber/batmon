// Administración: ventana para subir un QR (recortando solo el código), sus fechas y su animación.
import { closeButton, today, notify } from '../core/common.js';
import { detectQr } from '../core/qr-detect.js';
import { QR_ANIMS, qrFrame } from '../ui/qr-pay.js';
import { openSheet } from '../ui/sheet.js';
import { esc } from '../core/dom.js';

const loadImage = (file) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file), img = new Image();
  img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la imagen. Usa PNG o JPG.')); };
  img.src = url;
});

/**
 * Ventana para subir o cambiar un QR: recorte, fechas y animación.
 * La usan el QR de la membresía (Pagos) y los QR del dueño de la app (Súper Admin).
 * @param o.row      fila actual (o null si es un QR nuevo)
 * @param o.preview  imagen actual ('' si aún no hay)
 * @param o.withFrom pide también desde qué día sirve (QR del dueño)
 * @param o.upload   (blob, ruta) → { error }
 * @param o.remove   (rutas) → void
 * @param o.persist  ({ path, from, expires, animation, animationOn }) → { error }
 */
export function openQrEditor({ title = 'Cambiar QR', row = null, preview = '', withFrom = false, hint = '', upload, remove, persist, done }) {
  const state = { anim: row?.animation || 'scan', on: row ? row.animation_on : true, source: null, crop: null, blob: null, preview };
  const needsFile = !row?.image_path && !preview;
  // Solo se cierra con el botón, para no perder el recorte por un toque fuera.
  const m = openSheet(`<div class="sheet-h"><b>${esc(title)}</b>${closeButton()}</div>
    <form class="adm-form" id="qr-form">
      <label>Foto del QR nuevo<input type="file" name="photo" accept="image/*"></label>
      <div data-editor hidden><p class="muted" data-found></p><div class="qr-crop"><canvas class="qr-crop__src"></canvas><div class="qr-crop__box"><i data-c="nw"></i><i data-c="ne"></i><i data-c="sw"></i><i data-c="se"></i></div></div><button type="button" class="btn sm ghost" data-auto>Detectar otra vez</button></div>
      <div class="qr-dates">${withFrom ? `<label>Sirve desde<input type="date" name="from" value="${row?.valid_from || today()}"></label>` : ''}<label>Este QR vence el (último día)<input type="date" name="expires" value="${row?.expires_on || ''}"></label></div>
      <label class="adm-sw"><span><b>Animación</b><small>Lo que se ve al pagar con QR</small></span><input type="checkbox" class="share-switch" name="on" ${state.on ? 'checked' : ''} aria-label="Activar animación"><span><i></i></span></label>
      <div class="qr-anims" role="group" aria-label="Tipo de animación">${QR_ANIMS.map(([k, t]) => `<button type="button" class="btn ghost sm" data-anim="${k}">${t}</button>`).join('')}</div>
      <p class="muted">Así se verá al pagar:</p><div class="qr-preview" data-preview></div>
      <div class="qr-save"><p class="msg" aria-live="polite"></p><button class="btn" type="submit">Guardar QR</button></div>
    </form>`, { backdrop: false, sheetClass: 'qr-sheet' });
  const $ = (s) => m.querySelector(s), form = $('#qr-form'), msg = $('.msg'), canvas = $('.qr-crop__src'), box = $('.qr-crop__box');

  const paintPreview = () => {
    $('[data-preview]').innerHTML = state.preview ? qrFrame(state.preview, state.on ? state.anim : '') : '<p class="muted qr-note">Sube la foto del QR para verlo aquí.</p>';
    $('.qr-anims').classList.toggle('is-off', !state.on);
    m.querySelectorAll('[data-anim]').forEach((b) => { b.classList.toggle('on', b.dataset.anim === state.anim); b.setAttribute('aria-pressed', b.dataset.anim === state.anim); });
  };
  m.querySelectorAll('[data-anim]').forEach((b) => (b.onclick = () => { state.anim = b.dataset.anim; paintPreview(); }));
  form.elements.on.onchange = (e) => { state.on = e.target.checked; paintPreview(); };

  // Recorte: solo el cuadrado elegido, sobre un margen blanco (nada del fondo de la foto).
  const render = () => {
    const { x, y, size } = state.crop, img = state.source;
    const side = Math.round(Math.min(1000, Math.max(600, size))), pad = Math.round(side * 0.07);
    const out = document.createElement('canvas'); out.width = out.height = side + pad * 2;
    const g = out.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, out.width, out.height);
    g.imageSmoothingEnabled = size >= side;
    const sx = Math.max(0, x), sy = Math.max(0, y), ex = Math.min(img.naturalWidth, x + size), ey = Math.min(img.naturalHeight, y + size), k = side / size;
    g.drawImage(img, sx, sy, ex - sx, ey - sy, pad + (sx - x) * k, pad + (sy - y) * k, (ex - sx) * k, (ey - sy) * k);
    state.preview = out.toDataURL('image/png');
    state.blob = new Promise((resolve) => out.toBlob(resolve, 'image/png'));
    paintPreview();
  };
  const placeBox = () => {
    const { x, y, size } = state.crop, W = state.source.naturalWidth, H = state.source.naturalHeight;
    Object.assign(box.style, { left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`, width: `${(size / W) * 100}%`, height: `${(size / H) * 100}%` });
  };
  const auto = () => {
    const img = state.source, W = img.naturalWidth, H = img.naturalHeight, k = Math.min(1, 1400 / Math.max(W, H));
    const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k);
    const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    const hit = detectQr(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
    const side = Math.min(W, H) * 0.7;
    state.crop = hit ? { x: hit.x / k, y: hit.y / k, size: hit.size / k } : { x: (W - side) / 2, y: (H - side) / 2, size: side };
    $('[data-found]').textContent = hit ? 'QR encontrado. Solo se guarda lo que está dentro del recuadro; ajústalo si hace falta.' : 'No encontré el QR solo: mueve el recuadro y sus esquinas hasta enmarcarlo exacto.';
    placeBox(); render();
  };
  $('[data-auto]').onclick = auto;

  form.elements.photo.onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    msg.textContent = '';
    try { state.source = await loadImage(file); } catch (err) { msg.textContent = err.message; return; }
    canvas.width = state.source.naturalWidth; canvas.height = state.source.naturalHeight;
    canvas.getContext('2d').drawImage(state.source, 0, 0);
    $('[data-editor]').hidden = false;
    // Un QR nuevo necesita su propia fecha: solo se borra la heredada del anterior, nunca la que ya escribiste.
    if (row?.expires_on && form.elements.expires.value === row.expires_on) { form.elements.expires.value = ''; msg.textContent = 'Pon la fecha en que vence el QR nuevo.'; }
    auto();
  };

  box.onpointerdown = (e) => {
    e.preventDefault();
    const corner = e.target.dataset.c, start = { ...state.crop }, px = e.clientX, py = e.clientY;
    const W = state.source.naturalWidth, H = state.source.naturalHeight, k = W / canvas.getBoundingClientRect().width;
    box.setPointerCapture(e.pointerId);
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    box.onpointermove = (ev) => {
      const dx = (ev.clientX - px) * k, dy = (ev.clientY - py) * k;
      if (!corner) state.crop = { size: start.size, x: clamp(start.x + dx, 0, W - start.size), y: clamp(start.y + dy, 0, H - start.size) };
      else {
        const sx = corner.includes('e') ? 1 : -1, sy = corner.includes('s') ? 1 : -1;
        const ax = sx > 0 ? start.x : start.x + start.size, ay = sy > 0 ? start.y : start.y + start.size; // esquina opuesta fija
        const room = Math.min(sx > 0 ? W - ax : ax, sy > 0 ? H - ay : ay);
        const size = clamp(start.size + (dx * sx + dy * sy) / 2, Math.min(40, room), room);
        state.crop = { size, x: sx > 0 ? ax : ax - size, y: sy > 0 ? ay : ay - size };
      }
      placeBox();
    };
    box.onpointerup = box.onpointercancel = () => { box.onpointermove = null; render(); };
  };

  form.onsubmit = async (e) => {
    e.preventDefault();
    const expires = form.elements.expires.value || null, from = form.elements.from?.value || null, submit = form.querySelector('[type="submit"]');
    if (needsFile && !state.source) { msg.textContent = 'Sube la foto del QR.'; return; }
    if ((state.source || withFrom) && !expires) { msg.textContent = `Falta «Este QR vence el»: es la fecha del QR${withFrom ? ', distinta del vencimiento de la app' : ''}.`; form.elements.expires.focus(); return; }
    if (expires && expires < today() && expires !== row?.expires_on) { msg.textContent = 'Esa fecha ya pasó.'; return; }
    if (withFrom && (!from || from > expires)) { msg.textContent = 'La fecha de inicio debe ser anterior al vencimiento.'; return; }
    submit.disabled = true; msg.textContent = 'Guardando…';
    let path = row?.image_path || null;
    if (state.source) {
      path = `qr-${Date.now()}.png`;
      const up = await upload(await state.blob, path);
      if (up.error) { submit.disabled = false; msg.textContent = `No se pudo subir: ${up.error.message}. ${hint}`; return; }
    }
    const { error } = await persist({ path, from, expires, animation: state.anim, animationOn: state.on });
    if (error) {
      if (state.source) await remove([path]);
      submit.disabled = false; msg.textContent = `No se pudo guardar: ${error.message}. ${hint}`; return;
    }
    if (state.source && row?.image_path) await remove([row.image_path]);
    notify('QR guardado.', 'success'); m.remove(); done();
  };
  paintPreview();
}
