import { enabledModules, MOD } from '../core/modules.js';
import { createSessionMediaPost, removeMedia, uploadMedia } from '../core/media/data.js';

/* ───────────────────────── Foto/video al terminar una sesión ───────────────────────── */

export function sessionMediaMarkup(ctx, kind, { reuse = false } = {}) {
  const mods = enabledModules(ctx), cur = mods.includes(kind) ? kind : mods[0];
  // reuse: el archivo ya se subió en el campo de fotos del formulario; aquí solo se decide si va al perfil.
  if (reuse) return `<label class="sess-media__row sess-media__row--solo"><span>Publicar en mi perfil</span><input type="checkbox" class="share-switch" name="sess_pub" aria-label="Publicar en mi perfil"><span><i></i></span></label><input type="hidden" name="sess_cat" value="${cur}">`;
  return `<fieldset class="sess-media"><legend>Foto o video de la sesión</legend>
    <label class="sess-media__pick">Tomar o elegir<input type="file" name="sess_media" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime"></label>
    <label class="sess-media__row"><span>Publicar en mi perfil</span><input type="checkbox" class="share-switch" name="sess_pub" aria-label="Publicar en mi perfil"><span><i></i></span></label>
    ${mods.includes(kind) ? `<input type="hidden" name="sess_cat" value="${cur}">` : `<label>Categoría<select name="sess_cat">${mods.map((k) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${MOD[k]}</option>`).join('')}</select></label>`}
    <small class="muted">Si no la publicas, queda guardada y podrás publicarla después desde Editar perfil.</small></fieldset>`;
}

export function readSessionMedia(root) {
  const publish = !!root.querySelector('[name=sess_pub]')?.checked;
  // Si quieres publicar y ya subiste fotos de la actividad, se usa la primera: no hay que subirla otra vez.
  const file = root.querySelector('[name=sess_media]')?.files?.[0] || (publish ? root.querySelector('[name=photos]')?.files?.[0] : null);
  if (!file) return null;
  return { file, publish, category: root.querySelector('[name=sess_cat]')?.value || 'running' };
}

export async function saveSessionMedia(ctx, sm, { kind, ref }) {
  if (!sm) return { error: null };
  const { file } = sm;
  if (!['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime'].includes(file.type)) return { error: { message: 'Formato no permitido (JPG, PNG, WebP, MP4 o MOV).' } };
  if (file.size > 30 * 1024 * 1024) return { error: { message: 'El archivo supera 30 MB.' } };
  const ext = file.name.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  const path = `${ctx.user.id}/session/${crypto.randomUUID()}.${ext}`;
  const up = await uploadMedia(path, file);
  if (up.error) return { error: up.error };
  const { error } = await createSessionMediaPost(ctx.user.id, sm, path, file, kind, ref);
  if (error) await removeMedia([path]);
  return { error };
}
