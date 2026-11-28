// Consultas a Supabase de core/coach. Las pantallas piden datos aquí; no usan el cliente.
import { supabase } from '../../../supabase.js';

export const athleteProfileRow = (userId) => supabase.from('athlete_profiles').select('data').eq('user_id', userId).maybeSingle();
export const saveAthleteRow = (userId, data) => supabase.from('athlete_profiles').upsert({ user_id: userId, data, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
export const runPlanRow = (userId) => supabase.from('run_plans').select('plan').eq('user_id', userId).maybeSingle();
export const saveRunPlanRow = (userId, plan) => supabase.from('run_plans').upsert({ user_id: userId, plan, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
