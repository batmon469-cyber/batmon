// Consultas a Supabase de features/running. Las pantallas piden datos aquí; no usan el cliente.
import { myId } from '../../core/session/data.js';
import { fetchAll } from '../../core/paging.js';
import { supabase } from '../../../supabase.js';
import { deleteWithShare } from '../../core/share/data.js';

export const routesWithDistance = (userId, km) => supabase.from('club_routes').select('points').eq('user_id', userId).eq('distance_km', km).limit(20);
export const saveRoute = (userId, name, km, pts) => supabase.from('club_routes').insert({ user_id: userId, name, distance_km: km, points: pts, shared: false });
export const myRoutes = (userId) => supabase.from('club_routes').select('id,name,description,difficulty,surface,distance_km,elevation_gain_m,points,shared,created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(60);
export const deleteMyRoute = (id, userId) => supabase.from('club_routes').delete().eq('id', id).eq('user_id', userId);
export const clubRoutes = async () => supabase.from('club_routes').select('*').or(`shared.eq.true,user_id.eq.${await myId()}`).order('created_at', { ascending: false }).limit(300);
export const deleteClubRoute = (id) => supabase.from('club_routes').delete().eq('id', id);
export const createClubRoute = (row) => supabase.from('club_routes').insert(row).select().single();
export const runActivities = async () => { const id = await myId(); return fetchAll(() => supabase.from('activities').select('*').eq('user_id', id).eq('discipline','running').order('performed_on',{ascending:false}).order('created_at',{ascending:false}).order('id')); };
export const updateActivity = (row, id, userId) => supabase.from('activities').update(row).eq('id',id).eq('user_id',userId);
export const createActivity = (row) => supabase.from('activities').insert(row);
export const createActivityReturningId = (row) => supabase.from('activities').insert(row).select('id').single();
export const runByStart = (userId, startedAt) => supabase.from('activities').select('id').eq('user_id',userId).eq('started_at',startedAt).limit(1).maybeSingle();
export const deleteActivity = (id, userId, photos) => deleteWithShare(() => supabase.from('activities').delete().eq('id',id).eq('user_id',userId), id, photos);
export const disciplineActivities = async (discipline) => { const id = await myId(); return fetchAll(() => supabase.from('activities').select('*').eq('user_id', id).eq('discipline', discipline).order('performed_on', { ascending: false }).order('created_at', { ascending: false }).order('id')); };
export const createMyActivity = (userId, row) => supabase.from('activities').insert({ ...row, user_id: userId });
