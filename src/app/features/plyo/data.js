// Consultas a Supabase de features/plyo. Las pantallas piden datos aquí; no usan el cliente.
import { myId } from '../../core/session/data.js';
import { fetchAll } from '../../core/paging.js';
import { supabase } from '../../../supabase.js';
import { deleteWithShare } from '../../core/share/data.js';
import { num } from '../../core/common.js';

export const listPlyoExercises = () => fetchAll(() => supabase.from('exercises').select('*').eq('category', 'plyometrics').eq('is_active', true).order('name').order('id'));
export const myRoutines = (userId) => supabase.from('plyo_routines').select('*').eq('user_id', userId).order('created_at');
export const createPlyoWorkout = (W) => supabase.from('workouts').insert({
    kind: 'plyometrics', performed_on: W.date, duration_min: Math.min(999, Math.max(0.1, Math.round(((W.endedAt || Date.now()) - (W.startedAt || Date.now())) / 6000) / 10)), rpe: num(W.rpe) || null, notes: W.notes.trim() || null,
    source_routine_id: W.routineId || null, plan_day: W.planDay || null,
  }).select('id').single();
export const createWorkoutSets = (rows) => supabase.from('workout_sets').insert(rows);
export const deleteWorkout = (id) => deleteWithShare(() => supabase.from('workouts').delete().eq('id', id), id);
export const otherPlyoWorkouts = async (id) => supabase.from('workouts').select('kind').eq('user_id', await myId()).eq('kind', 'plyometrics').neq('id', id);
export const updateRoutineItems = (items, id) => supabase.from('plyo_routines').update({ items: items, updated_at: new Date().toISOString() }).eq('id', id);
export const saveWeekPlan = (userId, weekPlan) => supabase.from('plyo_plans').upsert({ user_id: userId, plan: weekPlan, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
export const copyRoutine = (userId, src) => supabase.from('plyo_routines').insert({ user_id: userId, name: src.name, focus: src.focus, items: JSON.parse(JSON.stringify(src.items)) }).select('*').single();
export const deleteRoutines = (ids2) => supabase.from('plyo_routines').delete().in('id', ids2);
export const recentPlyoWorkouts = async () => supabase.from('workouts').select('id, performed_on, workout_sets(*)').eq('user_id', await myId()).eq('kind', 'plyometrics').order('performed_on', { ascending: false }).order('created_at', { ascending: false }).limit(40);
export const copyNamedRoutine = (userId, src) => supabase.from('plyo_routines').insert({ user_id: userId, name: String(src.name).slice(0, 80), focus: src.focus, items: JSON.parse(JSON.stringify(src.items)) }).select('*').single();
export const updateRoutine = (row, routineId) => supabase.from('plyo_routines').update(row).eq('id', routineId).select('*').single();
export const createRoutine = (userId, row) => supabase.from('plyo_routines').insert({ user_id: userId, ...row }).select('*').single();
export const createRoutines = (rows) => supabase.from('plyo_routines').insert(rows).select('*');
export const deleteMyRoutines = (ids, userId) => supabase.from('plyo_routines').delete().in('id', ids).eq('user_id', userId);
export const plyoHistory = async () => { const id = await myId(); return fetchAll(() => supabase.from('workouts').select('*, workout_sets(*, exercises(name,name_es,images))').eq('user_id', id).eq('kind', 'plyometrics').order('performed_on', { ascending: false }).order('created_at', { ascending: false }).order('id')); };
export const myAssessments = (userId) => supabase.from('plyo_assessments').select('*').eq('user_id', userId).order('measured_on', { ascending: false }).limit(100);
export const updateWorkout = (date, duration, rpe, notes, id) => supabase.from('workouts').update({ performed_on: date, duration_min: num(duration) || null, rpe: num(rpe) || null, notes: notes }).eq('id', id);
export const createAssessment = (row) => supabase.from('plyo_assessments').insert(row);
export const deleteAssessment = (id, userId) => supabase.from('plyo_assessments').delete().eq('id', id).eq('user_id', userId);
export const createExercise = (row) => supabase.from('exercises').insert(row);
export const deleteExercise = (id) => supabase.from('exercises').delete().eq('id', id);
