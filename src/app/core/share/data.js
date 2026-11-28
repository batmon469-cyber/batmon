// Consultas a Supabase de core/share. Las pantallas piden datos aquí; no usan el cliente.
import { supabase } from '../../../supabase.js';

export const createSharedActivity = (shape, kind, sourceId, share, performedOn, stats, photos) => supabase.from('shared_activities').insert({
    kind, source_id: sourceId || null, title: share.title, description: share.description, place: share.place || null,
    performed_on: performedOn, stats, route: shape, photos, effort: share.effort,
    ...(share.visibility === 'close' ? { visibility: 'close' } : {}), // sin la migración 0024 la columna no existe
  });
