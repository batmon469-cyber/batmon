// Consultas a Supabase de features/training. Las pantallas piden datos aquí; no usan el cliente.
import { supabase } from '../../../supabase.js';
import { num } from '../../core/common.js';

export const listTrainingExercises = () => supabase.from('exercises').select('*').eq('category', 'training').eq('is_active', true).order('name_es');
export const saveTrainingPlan = (userId, currentPlan) => supabase.from('training_plans').upsert({ user_id: userId, plan: currentPlan, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
export const recentTrainingWorkouts = () => supabase.from('workouts').select('id, performed_on, workout_sets(*)').eq('kind', 'training').order('performed_on', { ascending: false }).limit(40);
export const createTrainingWorkout = (W) => supabase.from('workouts').insert({ kind: 'training', performed_on: W.date, duration_min: num(W.duration), rpe: num(W.rpe), notes: W.notes.trim() || null }).select('id').single();
export const createWorkoutSets = (rows) => supabase.from('workout_sets').insert(rows);
export const deleteWorkout = (id) => supabase.from('workouts').delete().eq('id', id);
export const trainingHistory = () => supabase.from('workouts').select('id, performed_on, duration_min, rpe, notes, workout_sets(*, exercises(name,name_es))').eq('kind', 'training').order('performed_on', { ascending: false }).limit(60);
