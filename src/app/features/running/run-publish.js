// En «Editar actividad» de una carrera guardada: publicarla en el club y crear su foto para descargar.
import { bindShareSection, publishShare, readShare, reusePhoto, shareSectionMarkup } from '../../ui/share-section.js';
import { sharedBySource, updateSharedActivity } from '../../core/share/data.js';
import { activityLogros } from '../../core/logros.js';

/** Añade al formulario de edición el apartado «Publicar» y el botón de la foto. */
export function decorateEditForm(form, { route, onImage }) {
  const actions = form.querySelector('.quick-actions');
  actions.insertAdjacentHTML('beforebegin', '<div data-run-publish><p class="muted">Comprobando si ya está publicada…</p></div><button type="button" class="btn ghost" data-run-image>Crear y descargar foto</button>');
  form.querySelector('[data-run-image]').onclick = onImage;
  const slot = form.querySelector('[data-run-publish]');
  sharedBySource('running', form.elements.id.value).then(({ data, error }) => {
    if (error) { slot.innerHTML = '<p class="muted">No se pudo comprobar la publicación. Revisa tu conexión y vuelve a abrir.</p>'; return; }
    if (data) { slot.innerHTML = '<p class="card">Ya está publicada en el club. Al guardar se actualizan sus datos allí.</p>'; return; }
    slot.innerHTML = shareSectionMarkup({ titlePlaceholder: 'Mi carrera' });
    slot.querySelector('.share-toggle b').textContent = 'Publicar en el club';
    bindShareSection(form, { route });
  });
}

/** Tras guardar los cambios: publica (si se activó) o actualiza lo ya publicado. Devuelve { published, error }. */
export async function publishEdited(form, { userId, id, row, route, previous }) {
  const share = reusePhoto(readShare(form, row.activity_name), row.activity_photos);
  const numbers = { distance_km: Number(row.distance_km), duration_sec: row.duration_seconds, elevation_m: row.elevation_m };
  if (share) {
    const stats = { ...numbers, moving_sec: row.moving_time_sec, logros: activityLogros({ kind: 'running', distanceKm: numbers.distance_km, durationMin: row.duration_seconds / 60, previous }) };
    const { error } = await publishShare(userId, { kind: 'running', sourceId: id, performedOn: row.performed_on, stats, route, share });
    return { published: !error, error };
  }
  const { data } = await sharedBySource('running', id);
  if (!data) return { published: false, error: null };
  const { error } = await updateSharedActivity(data.id, { performed_on: row.performed_on, stats: { ...data.stats, ...numbers } });
  return { published: false, error };
}
