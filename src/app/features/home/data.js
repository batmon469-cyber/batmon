// Consultas a Supabase de features/home. Las pantallas piden datos aquí; no usan el cliente.
import { myId } from '../../core/session/data.js';
import { fetchAll } from '../../core/paging.js';
import { cachedSign } from '../../core/media/signed.js';
import { supabase } from '../../../supabase.js';
import { monthStart } from '../../core/common.js';

export const unreadEventNotifications = (userId) => supabase.from('event_notifications').select('id,event_id').eq('user_id', userId).eq('is_read', false);
export const recentActivities = async () => supabase.from('activities').select('*').eq('user_id', await myId()).order('performed_on', { ascending: false }).limit(300);
export const recentWorkouts = async () => supabase.from('workouts').select('id, kind, performed_on, duration_min, workout_sets(id, exercise_id, reps, weight_kg)').eq('user_id', await myId()).order('performed_on', { ascending: false }).limit(150);
export const monthMemberships = async () => supabase.from('memberships').select('*').eq('user_id', await myId()).eq('period', monthStart()).order('created_at', { ascending: false });
export const homeEvents = () => supabase.from('events').select('id,title,description,event_date,location,image_path,category').order('event_date');
export const homeExercises = () => fetchAll(() => supabase.from('exercises').select('id,name,name_es,category,images').in('category', ['training', 'plyometrics']).eq('is_active', true).order('id'));
export const homeChallenges = () => supabase.from('club_challenges').select('id,title,discipline,starts_on,ends_on').order('starts_on');
export const homeRoutines = (userId) => supabase.from('plyo_routines').select('id,name,items').eq('user_id', userId);
export const signedEventImage = (path) => cachedSign(`event-media/${path}`, 3600, () => supabase.storage.from('event-media').createSignedUrl(path, 3600));
