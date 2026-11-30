// Consultas a Supabase de features/training. Las pantallas piden datos aquí; no usan el cliente.
import { myId } from '../../core/session/data.js';
import { fetchAll } from '../../core/paging.js';
import { supabase } from '../../../supabase.js';
import { deleteWithShare } from '../../core/share/data.js';
import { num } from '../../core/common.js';

export const listTrainingExercises = () => fetchAll(() => supabase.from('exercises').select('*').eq('category', 'training').eq('is_active', true).order('name_es').order('id'));
export const saveTrainingPlan = (userId, currentPlan) => supabase.from('training_plans').upsert({ user_id: userId, plan: currentPlan, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
export const recentTrainingWorkouts = async () => supabase.from('workouts').select('id, performed_on, workout_sets(*)').eq('user_id', await myId()).eq('kind', 'training').order('performed_on', { ascending: false }).limit(40);
export const createTrainingWorkout = (W) => supabase.from('workouts').insert({ kind: 'training', performed_on: W.date, duration_min: num(W.duration), rpe: num(W.rpe), notes: W.notes.trim() || null }).select('id').single();
export const createWorkoutSets = (rows) => supabase.from('workout_sets').insert(rows);
export const deleteWorkout = (id) => deleteWithShare(() => supabase.from('workouts').delete().eq('id', id), id);
export const trainingHistory = async () => supabase.from('workouts').select('id, performed_on, duration_min, rpe, notes, workout_sets(*, exercises(name,name_es))').eq('user_id', await myId()).eq('kind', 'training').order('performed_on', { ascending: false }).limit(60);
