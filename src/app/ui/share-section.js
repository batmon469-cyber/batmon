import { esc } from '../core/dom.js';
import { removeMedia, uploadPhoto } from '../core/media/data.js';
import { createSharedActivity } from '../core/share/data.js';

const EFFORT = [[2, 'Muy fácil'], [4, 'Fácil'], [6, 'Moderado'], [8, 'Duro'], [10, 'Máximo esfuerzo']];
export const EFFORT_LABEL = Object.fromEntries(EFFORT);
/* ───────────── Formulario "Compartir" (preguntas al terminar) ───────────── */

export function shareSectionMarkup({ titlePlaceholder = 'Mi actividad' } = {}) {
  return `<section class="share-box" data-share>
    <label class="share-toggle"><span><b>Compartir actividad</b><small>Tus amigos del club la verán en Actividades. Solo se comparte si lo activas.</small></span><input type="checkbox" class="share-switch" data-share-on><span><i></i></span></label>
    <div class="share-fields" data-share-fields hidden>
      <label>Título<input data-share-title maxlength="100" placeholder="${esc(titlePlaceholder)}"></label>
      <label>Descripción<textarea data-share-desc rows="3" maxlength="1000" placeholder="¿Cómo te ha ido? Comparte más detalles sobre tu actividad."></textarea></label>
      <label>Lugar<input data-share-place maxlength="120" placeholder="Ej. Sucre, Chuquisaca"></label>
      <figure class="share-photo" data-share-preview hidden><img alt="Foto elegida"><figcaption>Se publicará esta foto. Si quieres otra, elígela abajo.</figcaption></figure>
      <label>Subir foto<input type="file" data-share-photos accept="image/jpeg,image/png,image/webp"></label>
      <label>¿Cómo autoevalúas esta actividad?<select data-share-effort><option value="">Elegir</option>${EFFORT.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('')}</select></label>
      <label>¿Quién puede verlo?<select data-share-vis><option value="friends">Mis amigos</option><option value="close">Solo mejores amigos</option></select></label>
      
    </div>
  </section>`;
}

export function bindShareSection(root, { route = [], onPlace } = {}) {
  const box = root.querySelector('[data-share]');
  if (!box) return;
  const toggle = box.querySelector('[data-share-on]'), fields = box.querySelector('[data-share-fields]');
  let guessed = false;
  const host = (sel) => root.querySelector(sel);
  const hide = (sel, on) => { const el = box.querySelector(sel)?.closest('label'); if (el) el.hidden = on; };
  hide('[data-share-effort]', !!host('[name=rpe]'));
  // La foto que ya elegiste arriba aparece aquí lista para publicar; si subes otra, esa manda.
  const hostPhoto = host('[name=photos],[name=sess_media]'), own = box.querySelector('[data-share-photos]'), preview = box.querySelector('[data-share-preview]');
  let url = '';
  const showPhoto = () => {
    if (url) URL.revokeObjectURL(url);
    const file = [...(hostPhoto?.files || [])].find((f) => f.type.startsWith('image/'));
    url = file && !own.files?.length ? URL.createObjectURL(file) : '';
    preview.hidden = !url; if (url) preview.querySelector('img').src = url;
  };
  hostPhoto?.addEventListener('change', showPhoto); own.addEventListener('change', showPhoto);
  toggle.onchange = () => {
    fields.hidden = !toggle.checked;
    if (toggle.checked) showPhoto();
    if (toggle.checked) { // lo que ya escribiste arriba se trae solo (puedes editarlo)
      const t = box.querySelector('[data-share-title]'), d = box.querySelector('[data-share-desc]');
      if (!t.value) t.value = host('[name=activity_name]')?.value.trim() || '';
      if (!d.value) d.value = host('[name=notes]')?.value.trim() || '';
    }
    if (toggle.checked && !guessed && route.length) {
      guessed = true;
      guessPlace(route).then((place) => { const input = box.querySelector('[data-share-place]'); if (place && input && !input.value) input.value = place; });
    }
  };
}

export function readShare(root, fallbackTitle) {
  const box = root.querySelector('[data-share]');
  if (!box || !box.querySelector('[data-share-on]').checked) return null;
  const effort = Number(box.querySelector('[data-share-effort]').value) || Number(root.querySelector('[name=rpe]')?.value) || null;
  const own = Array.from(box.querySelector('[data-share-photos]').files || []), hostFiles = Array.from(root.querySelector('[name=photos],[name=sess_media]')?.files || []).filter((f) => f.type.startsWith('image/'));
  return {
    title: box.querySelector('[data-share-title]').value.trim() || root.querySelector('[name=activity_name]')?.value.trim() || fallbackTitle,
    description: box.querySelector('[data-share-desc]').value.trim() || root.querySelector('[name=notes]')?.value.trim() || '',
    place: box.querySelector('[data-share-place]').value.trim(),
    effort,
    visibility: box.querySelector('[data-share-vis]').value === 'close' ? 'close' : 'friends',
    files: (own.length ? own : hostFiles).slice(0, 1), custom: own.length > 0,
  };
}

async function guessPlace(route) {
  const first = route.flat().find((p) => Number.isFinite(+p.lat) && Number.isFinite(+p.lon));
  if (!first) return '';
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=12&accept-language=es&lat=${(+first.lat).toFixed(3)}&lon=${(+first.lon).toFixed(3)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return '';
    const a = (await res.json()).address || {};
    return [a.city || a.town || a.village || a.municipality || a.county, a.state].filter(Boolean).join(', ');
  } catch { return ''; }
}
export function compactRoute(route) {
  const segs = (Array.isArray(route?.[0]) ? route : [route || []]).filter((s) => s?.length);
  const total = segs.reduce((n, s) => n + s.length, 0), step = Math.max(1, Math.ceil(total / 240));
  return segs.map((s) => s.filter((_, i) => i % step === 0 || i === s.length - 1)
    .filter((p) => Number.isFinite(+p.lat) && Number.isFinite(+p.lon))
    .map((p) => [Number((+p.lat).toFixed(5)), Number((+p.lon).toFixed(5))])).filter((s) => s.length > 1);
}

async function uploadSharePhotos(userId, files) {
  if (!files.length) return [];
  const out = [];
  for (const [i, file] of files.entries()) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Usa imágenes JPG, PNG o WebP.');
    if (file.size > 25 * 1024 * 1024) throw new Error('Cada foto debe pesar menos de 25 MB.');
    const ext = file.name.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
    const path = `${userId}/shared-${Date.now()}-${i}.${ext}`;
    const { error } = await uploadPhoto(path, file);
    if (error) { if (out.length) await removeMedia(out); throw new Error(error.message); }
    out.push(path);
  }
  return out;
}

/** Comparte con la foto que la actividad ya tiene guardada, sin subir otra copia. */
export const reusePhoto = (share, paths) => (share && !share.custom && paths?.length ? { ...share, files: [], paths: paths.slice(0, 1) } : share);

/** Publica la actividad ya guardada. Devuelve { error } sin lanzar nunca: la actividad privada no debe perderse. */
export async function publishShare(userId, { kind, sourceId, performedOn, stats, route = [], share }) {
  let photos = share.paths || [];
  try { if (!share.paths) photos = await uploadSharePhotos(userId, share.files); } catch (e) { return { error: e }; }
  const { error } = await createSharedActivity(compactRoute(route), kind, sourceId, share, performedOn, stats, photos);
  if (error && !share.paths && photos.length) await removeMedia(photos);
  return { error };
}
