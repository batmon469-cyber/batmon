// Consultas a Supabase de core/profile. Las pantallas piden datos aquí; no usan el cliente.
import { fetchAll } from '../paging.js';
import { supabase } from '../../../supabase.js';

export const profileById = (userId) => supabase.from('profiles').select('*').eq('id', userId).single();
export const saveAvatarUrl = (userId, url) => supabase.from('profiles').update({ avatar_url: url }).eq('id', userId);
export const usernameAvailable = (username) => supabase.rpc('username_available', { p_username: username });
export const updateMyAccount = (fields) => supabase.rpc('update_my_account', fields);
export const profileDirectory = () => fetchAll(() => supabase.rpc('profile_directory'));
export const updateProfile = (userId, patch) => supabase.from('profiles').update(patch).eq('id',userId);
