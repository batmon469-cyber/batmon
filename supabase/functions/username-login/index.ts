// Autocontenida (sin ../_shared) para poder pegarla en el editor web de Supabase, que no tiene archivos compartidos.
import { createClient } from 'npm:@supabase/supabase-js@2';

function keyFromSet(name: string): string | undefined {
  const raw = Deno.env.get(name);
  if (!raw) return undefined;
  try {
    const values = JSON.parse(raw);
    const selected = values.default ?? Object.values(values)[0];
    return typeof selected === 'string' ? selected : undefined;
  } catch {
    return raw;
  }
}

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;

const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? keyFromSet('SUPABASE_PUBLISHABLE_KEYS');

const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? keyFromSet('SUPABASE_SECRET_KEYS');

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function adminClient() {
  if (!supabaseUrl || !serviceKey) throw new Error('Faltan secretos de Supabase para el backend.');
  return createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

function normalizeUsername(value: unknown) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

// Supabase Auth requires an email or phone for password sessions. New Batmon
// accounts use a deterministic internal email alias so signup never needs the
// Phone provider or an SMS. The member's real contact email stays in profiles.
function authEmailForUsername(username: string) {
  const domain = new URL(supabaseUrl).hostname;
  return `${normalizeUsername(username)}@${domain}`;
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Método no permitido.' }, 405);

  try {
    const payload = await request.json();
    const identifier = typeof payload?.username === 'string' ? payload.username.trim() : '';
    const username = normalizeUsername(identifier);
    const isEmail = identifier.includes('@');
    const validIdentifier = isEmail
      ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier) && identifier.length <= 254
      : /^[a-z0-9_.-]{3,24}$/.test(username);
    const password = payload?.password;
    if (!validIdentifier || typeof password !== 'string' || password.length < 1 || password.length > 256) {
      return json({ error: 'Usuario o contraseña incorrectos.' }, 401);
    }
    if (!anonKey) return json({ error: 'La autenticación no está configurada.' }, 503);

    const admin = adminClient();
    const profileQuery = admin.from('profiles').select('id,username');
    // Puede haber cuentas antiguas con el mismo correo de contacto: entra la que acepte la contraseña.
    const { data: profiles } = isEmail
      ? await profileQuery.eq('contact_email', identifier.toLowerCase()).limit(3)
      : await profileQuery.eq('username', username).limit(1);

    let authResponse: Response | null = null;
    for (const profile of profiles || []) {
      const { data: account, error: accountError } = await admin.auth.admin.getUserById(profile.id);
      if (accountError || !account?.user) continue;

      // Existing phone-auth accounts keep working while new accounts use a
      // project-local email alias and no longer depend on Phone Auth.
      const legacyPhone = account.user.phone && account.user.user_metadata?.auth_mode !== 'username';
      const credentials = legacyPhone
        ? { phone: account.user.phone, password }
        : { email: account.user.email || authEmailForUsername(profile.username), password };

      authResponse = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: { apikey: anonKey, 'Content-Type': 'application/json' },
        body: JSON.stringify(credentials),
      });
      if (authResponse.ok || authResponse.status === 429) break;
    }
    if (!authResponse?.ok) {
      const status = authResponse?.status === 429 ? 429 : 401;
      return json({ error: 'Usuario o contraseña incorrectos.' }, status);
    }
    const session = await authResponse.json();
    return json({ access_token: session.access_token, refresh_token: session.refresh_token });
  } catch (error) {
    console.error('Error al iniciar sesión por usuario:', error instanceof Error ? error.message : 'error desconocido');
    return json({ error: 'No se pudo iniciar sesión. Inténtalo de nuevo.' }, 503);
  }
});
