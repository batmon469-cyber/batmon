// Consultas a Supabase de core/session. Las pantallas piden datos aquí; no usan el cliente.
import { clearSigned } from '../media/signed.js';
import { supabase } from '../../../supabase.js';

export async function getProfile(userId) {
  const { data } = await supabase.from('profiles').select('*').eq('id', userId).single();
  return data;
}

export const getSession = () => supabase.auth.getSession();
/** Id de quien está usando la app. Las consultas «mías» lo filtran: el equipo del club puede leer los datos de todos. */
export const myId = async () => (await supabase.auth.getSession()).data.session?.user.id;
export const membershipRows = (userId) => supabase.from('memberships').select('status,period,created_at,approved_at').eq('user_id', userId).order('created_at', { ascending: false });
export const onAuthChange = (callback) => supabase.auth.onAuthStateChange(callback);
export const signOut = () => { clearSigned(); return supabase.auth.signOut(); };
export const updateUser = (changes) => supabase.auth.updateUser(changes);
