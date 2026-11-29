// Autocontenida (sin ../_shared) para poder pegarla en el editor web de Supabase, que no tiene archivos compartidos.
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

function secretKey(): string | undefined {
  const direct = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (direct) return direct;
  const raw = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (!raw) return undefined;
  try {
    const values = JSON.parse(raw);
    const selected = values.default ?? Object.values(values)[0];
    return typeof selected === 'string' ? selected : undefined;
  } catch {
    return raw;
  }
}

function adminClient() {
  const url = Deno.env.get('SUPABASE_URL');
  const key = secretKey();
  if (!url || !key) throw new Error('Faltan secretos de Supabase para el backend.');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Método no permitido.' }, 405);

  try {
    const payload = await request.json();
    const action = payload?.action;
    const username = typeof payload?.username === 'string' ? payload.username.trim().toLowerCase() : '';
    const phone = typeof payload?.phone === 'string' ? payload.phone.replace(/\D/g, '') : '';
    const password = typeof payload?.new_password === 'string' ? payload.new_password : '';
    if (action !== 'change') return json({ error: 'Acción no válida.' }, 400);
    if (!/^\d{8}$/.test(phone)) return json({ error: 'El número debe tener exactamente 8 dígitos.' }, 400);
    if (password.length < 8 || password.length > 128) return json({ error: 'La contraseña debe tener al menos 8 caracteres.' }, 400);

    const admin = adminClient();
    // Máximo 5 intentos por usuario en una hora, para que no se pueda adivinar el número (tabla de la migración 0037).
    const since = new Date(Date.now() - 3600000).toISOString();
    const { count, error: countError } = await admin.from('recovery_attempts').select('id', { count: 'exact', head: true }).eq('username', username.slice(0, 64)).gte('at', since);
    if (countError) console.error('Sin límite de intentos (¿falta la migración 0037?):', countError.message);
    else if ((count || 0) >= 5) return json({ error: 'Demasiados intentos. Prueba dentro de una hora o avisa al administrador.' }, 429);
    else await admin.from('recovery_attempts').insert({ username: username.slice(0, 64) });
    const { data: profile, error: lookupError } = await admin
      .from('profiles')
      .select('id, role')
      .eq('username', username)
      .eq('recovery_phone', phone)
      .maybeSingle();
    if (lookupError) {
      console.error('No se pudo buscar número de recuperación:', lookupError.message);
      return json({ error: 'No se pudo verificar el número. Inténtalo de nuevo.' }, 503);
    }
    if (!profile) return json({ error: 'El usuario y el número no coinciden con una cuenta registrada.' }, 404);
    // Para proteger el perfil administrativo, exige el proveedor con el que se creó.
    const { data: owner } = await admin.from('app_owner').select('user_id').eq('user_id', profile.id).maybeSingle();
    if (profile.role !== 'member' || owner) return json({ error: 'Las cuentas del equipo no se recuperan así. Entra con Google o pide ayuda al administrador.' }, 403);

    const { error: updateError } = await admin.auth.admin.updateUserById(profile.id, { password });
    if (updateError) {
      console.error('No se pudo actualizar la contraseña:', updateError.message);
      return json({ error: 'No se pudo cambiar la contraseña. Inténtalo de nuevo.' }, 503);
    }
    return json({ ok: true, message: 'Contraseña actualizada. Ya puedes iniciar sesión.' });
  } catch (error) {
    console.error('Error en recuperación de cuenta:', error instanceof Error ? error.message : 'error desconocido');
    return json({ error: 'No se pudo procesar la solicitud. Inténtalo de nuevo.' }, 503);
  }
});
