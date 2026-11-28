// Consultas a Supabase de core/settings. Las pantallas piden datos aquí; no usan el cliente.
import { supabase } from '../../../supabase.js';

export const themePolicy = () => supabase.from('site_settings').select('theme_policy').eq('id',true).maybeSingle();
export const appModules = () => supabase.from('app_modules').select('module_key,enabled');
export const userModules = (userId) => supabase.from('profile_modules').select('module_key, enabled').eq('user_id', userId);
