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
  const paths = [...new Set([...(photos || []), ...rows.flatMap((r) => r.photos || [])])];
  if (cards.error || !paths.length) return { ...result, cleanupError: cards.error };
  const used = await supabase.from('profile_posts').select('media_path').in('media_path', paths);
  if (used.error) return { ...result, cleanupError: used.error };
  const inUse = new Set(used.data.map((p) => p.media_path)), unused = paths.filter((p) => !inUse.has(p));
  const { error } = unused.length ? await removeMedia(unused) : { error: null };
  return { ...result, cleanupError: error };
}

export const createSharedActivity = (shape, kind, sourceId, share, performedOn, stats, photos) => supabase.from('shared_activities').insert({
    kind, source_id: sourceId || null, title: share.title, description: share.description, place: share.place || null,
    performed_on: performedOn, stats, route: shape, photos, effort: share.effort,
    ...(share.visibility === 'close' ? { visibility: 'close' } : {}), // sin la migración 0024 la columna no existe
  });
