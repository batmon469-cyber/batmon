// Consultas a Supabase de features/auth. Las pantallas piden datos aquí; no usan el cliente.
import { supabase } from '../../../supabase.js';

export const signUpWithUsername = (payload) => supabase.functions.invoke('username-signup', { body: payload });
export const setSession = (data) => supabase.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token });
export const logInWithUsername = (username, password) => supabase.functions.invoke('username-login', { body: { username, password } });
export const logInWithEmail = (username, password) => supabase.auth.signInWithPassword({ email: username, password });
export const logInWithGoogle = () => supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${location.origin}/app.html` } });
export const recoverAccount = (username, phone, password) => supabase.functions.invoke('account-recovery', {
      body: { action: 'change', username, phone, new_password: password },
    });
