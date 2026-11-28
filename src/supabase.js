import { createClient } from '@supabase/supabase-js';

// Sesión persistente: guarda el token en localStorage y lo renueva solo,
// así el usuario nunca vuelve a ver el login mientras no cierre sesión.
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }
);
