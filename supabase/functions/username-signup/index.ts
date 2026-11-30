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

function publicClient() {
  if (!supabaseUrl || !anonKey) throw new Error('Falta la clave pública de Supabase.');
  return createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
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
    const fullName = typeof payload?.full_name === 'string' ? payload.full_name.trim() : '';
    const username = normalizeUsername(payload?.username);
    const carnet = typeof payload?.carnet_number === 'string' ? payload.carnet_number.trim().toUpperCase() : '';
    const phone = typeof payload?.recovery_phone === 'string' ? payload.recovery_phone.replace(/\D/g, '') : '';
    const contactEmail = typeof payload?.contact_email === 'string' ? payload.contact_email.trim().toLowerCase() : '';
    const password = typeof payload?.password === 'string' ? payload.password : '';

    if (fullName.length < 2 || fullName.length > 100) return json({ error: 'Escribe tu nombre completo.' }, 400);
    if (!/^[a-z0-9_.-]{3,24}$/.test(username)) return json({ error: 'El usuario debe tener entre 3 y 24 caracteres: letras, números, punto, guion o guion bajo.' }, 400);
    if (carnet.length < 3 || carnet.length > 32) return json({ error: 'Revisa el número de carnet.' }, 400);
    if (!/^\d{8}$/.test(phone)) return json({ error: 'El número debe tener exactamente 8 dígitos.' }, 400);
    if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) return json({ error: 'Escribe un correo válido o deja el campo vacío.' }, 400);
    if (password.length < 8 || password.length > 128) return json({ error: 'La contraseña debe tener al menos 8 caracteres.' }, 400);

    let email = authEmailForUsername(username);
    const admin = adminClient();
    // Comprobación previa: si no, el trigger falla y Auth devuelve un "Database error" confuso.
    for (const [column, value, label] of [['username', username, 'usuario'], ['carnet_number', carnet, 'carnet'], ['recovery_phone', phone, 'número']]) {
      const { data: taken } = await admin.from('profiles').select('id').eq(column, value).maybeSingle();
      if (taken) return json({ error: column === 'username' ? 'Ese nombre de usuario ya existe.' : `Ese ${label} ya está registrado en otra cuenta.` }, 409);
    }
    // El correo de contacto sirve para entrar: no puede estar en dos cuentas.
    if (contactEmail) {
      const { data: used } = await admin.from('profiles').select('id').eq('contact_email', contactEmail).limit(1);
      if (used?.length) return json({ error: 'Ese correo ya está registrado en otra cuenta.' }, 409);
    }
    const createAccount = () => admin.auth.admin.createUser({
      email,
      email_confirm: true,
      password,
      user_metadata: {
        auth_mode: 'username',
        full_name: fullName,
        username,
        carnet_number: carnet,
        recovery_phone: phone,
        contact_email: contactEmail || null,
      },
    });
    let { data: created, error: createError } = await createAccount();
    // El usuario está libre pero su alias interno sigue en la cuenta de quien se lo cambió: se usa otro alias.
    if (createError && /already.*registered|email.*exists/i.test(createError.message)) {
      const [local, domain] = email.split('@');
      email = `${local}.${crypto.randomUUID().slice(0, 8)}@${domain}`;
      ({ data: created, error: createError } = await createAccount());
    }

    if (createError || !created.user) {
      const authError = createError?.message || '';
      const duplicate = /already|registered|unique|duplicate/i.test(authError);
      const schemaNotReady = /database error|schema cache|column .* does not exist|relation .* does not exist/i.test(authError);
      const errorMessage = duplicate
        ? 'Ese usuario, carnet o número ya está registrado.'
        : schemaNotReady
          ? 'Falta actualizar la base de datos de Batmon. Ejecuta las migraciones 0008 y 0009 en Supabase.'
          : 'No se pudo crear la cuenta. Revisa los datos e inténtalo de nuevo.';
      console.error('No se pudo crear usuario Auth:', authError);
      return json({ error: errorMessage }, duplicate ? 409 : schemaNotReady ? 503 : 400);
    }

    const { data: signedIn, error: signInError } = await publicClient().auth.signInWithPassword({ email, password });
    if (signInError || !signedIn.session) {
      await admin.auth.admin.deleteUser(created.user.id);
      console.error('No se pudo iniciar sesión después del registro:', signInError?.message);
      return json({ error: 'La cuenta no pudo iniciar sesión. Inténtalo de nuevo.' }, 503);
    }
    return json({ access_token: signedIn.session.access_token, refresh_token: signedIn.session.refresh_token });
  } catch (error) {
    console.error('Error al crear cuenta:', error instanceof Error ? error.message : 'error desconocido');
    return json({ error: 'No se pudo crear la cuenta. Revisa los datos e inténtalo de nuevo.' }, 503);
  }
});
