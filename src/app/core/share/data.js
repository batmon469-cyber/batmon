// Consultas a Supabase de core/share. Las pantallas piden datos aquí; no usan el cliente.
import { supabase } from '../../../supabase.js';
import { removeMedia } from '../media/data.js';

export const sharedBySource = (kind, sourceId) => supabase.from('shared_activities').select('id,stats').eq('kind', kind).eq('source_id', sourceId).maybeSingle();
export const updateSharedActivity = (id, changes) => supabase.from('shared_activities').update(changes).eq('id', id);
/**
 * Borra un registro propio (carrera, actividad o sesión), su tarjeta del Club y las fotos que ya
 * nadie usa. Las fotos publicadas en el perfil se conservan. Si algo no se puede comprobar, no se borran.
 */
export async function deleteWithShare(remove, sourceId, photos = []) {
  const cards = await supabase.from('shared_activities').select('id,photos').eq('source_id', sourceId);
  const result = await remove();
  if (result.error) return result;
  const rows = cards.data || [];
  if (rows.length) {
    const { error } = await supabase.from('shared_activities').delete().in('id', rows.map((r) => r.id));
    if (error) return { ...result, cleanupError: error };
  }
  const paths = [...(photos || []), ...rows.flatMap((r) => r.photos || [])];
  if (cards.error) return { ...result, cleanupError: cards.error };
  const { error } = await removeUnusedPhotos(paths);
  return { ...result, cleanupError: error };
}

/** Borra solo las fotos que ya no usa ninguna actividad, tarjeta del Club ni publicación. Ante la duda, no borra. */
export async function removeUnusedPhotos(list = []) {
  const paths = [...new Set(list)];
  if (!paths.length) return { error: null };
  const checks = await Promise.all([
    supabase.from('profile_posts').select('media_path').in('media_path', paths),
    supabase.from('shared_activities').select('photos').overlaps('photos', paths),
    supabase.from('activities').select('activity_photos').overlaps('activity_photos', paths),
  ]);
  const failed = checks.find((c) => c.error);
  if (failed) return { error: failed.error };
  const [posts, cards, activities] = checks.map((c) => c.data || []);
  const inUse = new Set([...posts.map((p) => p.media_path), ...cards.flatMap((c) => c.photos || []), ...activities.flatMap((a) => a.activity_photos || [])]);
  const unused = paths.filter((p) => !inUse.has(p));
  return unused.length ? removeMedia(unused) : { error: null };
}

export const createSharedActivity = (shape, kind, sourceId, share, performedOn, stats, photos) => supabase.from('shared_activities').insert({
    kind, source_id: sourceId || null, title: share.title, description: share.description, place: share.place || null,
    performed_on: performedOn, stats, route: shape, photos, effort: share.effort,
    ...(share.visibility === 'close' ? { visibility: 'close' } : {}), // sin la migración 0024 la columna no existe
  });
