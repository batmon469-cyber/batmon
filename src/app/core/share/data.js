// Consultas a Supabase de core/share. Las pantallas piden datos aquí; no usan el cliente.
import { supabase } from '../../../supabase.js';

export const sharedBySource = (kind, sourceId) => supabase.from('shared_activities').select('id,stats').eq('kind', kind).eq('source_id', sourceId).maybeSingle();
export const updateSharedActivity = (id, changes) => supabase.from('shared_activities').update(changes).eq('id', id);
export const createSharedActivity = (shape, kind, sourceId, share, performedOn, stats, photos) => supabase.from('shared_activities').insert({
    kind, source_id: sourceId || null, title: share.title, description: share.description, place: share.place || null,
    performed_on: performedOn, stats, route: shape, photos, effort: share.effort,
    ...(share.visibility === 'close' ? { visibility: 'close' } : {}), // sin la migración 0024 la columna no existe
  });
