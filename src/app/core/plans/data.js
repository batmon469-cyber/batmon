// Consultas a Supabase de core/plans. Las pantallas piden datos aquí; no usan el cliente.
import { supabase } from '../../../supabase.js';

export const trainingPlanRow = (userId) => supabase.from('training_plans').select('plan').eq('user_id', userId).maybeSingle();
export const plyoPlanRow = (userId) => supabase.from('plyo_plans').select('plan').eq('user_id', userId).maybeSingle();
