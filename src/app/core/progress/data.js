// Consultas a Supabase de core/progress. Las pantallas piden datos aquí; no usan el cliente.
import { supabase } from '../../../supabase.js';

export const sharedActivityCount = (userId) => supabase.from('shared_activities').select('id', { count: 'exact', head: true }).eq('user_id', userId);
export const challengeLogros = () => supabase.rpc('my_challenge_logros');
export const reportRank = (rank) => supabase.rpc('report_rank', { p_rank: rank });
export const reportChallengeDone = (challengeId) => supabase.rpc('report_challenge_done', { p_challenge: challengeId });
