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

// Solo un administrador pone contraseñas nuevas. No hay recuperación pública: quien llama debe traer su sesión.
Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Método no permitido.' }, 405);

  try {
    const payload = await request.json();
    if (payload?.action !== 'reset') return json({ error: 'Pide al administrador del club que te ponga una contraseña nueva.' }, 400);
    const target = typeof payload?.user_id === 'string' ? payload.user_id : '';
    const password = typeof payload?.new_password === 'string' ? payload.new_password : '';
    if (!target) return json({ error: 'Falta la cuenta.' }, 400);
    if (password.length < 8 || password.length > 128) return json({ error: 'La contraseña debe tener al menos 8 caracteres.' }, 400);

    const admin = adminClient();
    const token = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: auth, error: authError } = await admin.auth.getUser(token);
    const callerId = auth?.user?.id;
    if (authError || !callerId) return json({ error: 'Vuelve a iniciar sesión.' }, 401);

    const [caller, callerOwner, profile, targetOwner] = await Promise.all([
      admin.from('profiles').select('role').eq('id', callerId).maybeSingle(),
      admin.from('app_owner').select('user_id').eq('user_id', callerId).maybeSingle(),
      admin.from('profiles').select('id, role').eq('id', target).maybeSingle(),
      admin.from('app_owner').select('user_id').eq('user_id', target).maybeSingle(),
    ]);
    const failed = [caller, callerOwner, profile, targetOwner].find((result) => result.error);
    if (failed) {
      console.error('No se pudieron verificar los permisos:', failed.error?.message);
      return json({ error: 'No se pudo verificar tu permiso. Inténtalo de nuevo.' }, 503);
    }
    const isOwner = Boolean(callerOwner.data);
    if (!isOwner && caller.data?.role !== 'admin') return json({ error: 'Solo el administrador puede cambiar contraseñas.' }, 403);
    if (!profile.data) return json({ error: 'La cuenta no existe.' }, 404);
    // La propia se cambia desde el perfil; la de la cuenta dueña y la de otro administrador solo las toca la dueña.
    if (target === callerId) return json({ error: 'Cambia tu contraseña desde tu Perfil → Configuración.' }, 403);
    if (!isOwner && (targetOwner.data || profile.data.role === 'admin')) return json({ error: 'No puedes cambiar la contraseña de esta cuenta.' }, 403);

    const { error: updateError } = await admin.auth.admin.updateUserById(target, { password });
    if (updateError) {
      console.error('No se pudo actualizar la contraseña:', updateError.message);
      return json({ error: 'No se pudo cambiar la contraseña. Inténtalo de nuevo.' }, 503);
    }
    return json({ ok: true });
  } catch (error) {
    console.error('Error al restablecer contraseña:', error instanceof Error ? error.message : 'error desconocido');
    return json({ error: 'No se pudo procesar la solicitud. Inténtalo de nuevo.' }, 503);
  }
});
