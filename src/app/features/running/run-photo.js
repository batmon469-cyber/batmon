// La única foto de una carrera: subirla y el atajo (lápiz) para ponerle los datos encima y descargarla.
// La misma foto sirve para la actividad, para compartirla en el Club y para el perfil.
import { removeMedia, uploadMedia } from '../../core/media/data.js';
import { openShareImage } from './share-image/editor.js';

const PENCIL = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 013 3L8 19z"/><path d="M14.5 6.5l3 3"/></svg>';

export const photoFieldMarkup = () => `<div class="run-photo-field"><label>Subir foto<input name="photos" type="file" accept="image/jpeg,image/png,image/webp"></label><button type="button" class="run-photo-edit" data-edit-photo aria-label="Editar foto" title="Editar foto">${PENCIL}</button></div>`;

/** `getRun()` devuelve los datos que se ven en el formulario en ese momento. */
export function bindPhotoEdit(form, userId, getRun) {
  const button = form.querySelector('[data-edit-photo]');
  if (!button) return;
  button.onclick = () => openShareImage({ ...getRun(), photo: form.elements.photos.files[0] || null }, userId, { host: form.closest('dialog') });
}

/** Sube la foto elegida y devuelve la lista para `activity_photos`. Sin foto nueva se conserva lo que había. */
export async function uploadRunPhoto(userId, files, existing = []) {
  const file = files?.[0];
  if (!file) return existing || [];
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Usa una imagen JPG, PNG o WebP.');
  if (file.size > 25 * 1024 * 1024) throw new Error('La foto debe pesar menos de 25 MB.');
  const ext = file.name.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  const path = `${userId}/running/${crypto.randomUUID()}.${ext}`;
  const { error } = await uploadMedia(path, file);
  if (error) { await removeMedia([path]); throw new Error(`No se pudo subir la foto: ${error.message}`); }
  return [path];
}
