// Menos viajes al servidor: una misma lectura de la base de datos se reutiliza unos segundos.
// Solo se recuerdan lecturas (GET de /rest/v1/). Cualquier cambio hecho desde este teléfono vacía la memoria al instante.
// Vive en la memoria de la pestaña: al recargar la página se pide todo de nuevo.

// Funciones del servidor que no cambian nada de lo que esta persona lee: no vacían la memoria.
const HARMLESS_RPC = ['admin_member_overview', 'app_status', 'club_challenge_leaderboard', 'is_super_admin', 'my_challenge_logros', 'notify_profile_view', 'profile_directory', 'profile_stats', 'public_profile', 'username_available'];
const KEY_HEADERS = ['authorization', 'accept', 'accept-profile', 'prefer', 'range'];
const CATALOG = '/rest/v1/exercises?'; // cambia muy poco: se recuerda más tiempo

const changesData = (url) => {
  if (url.includes('/rest/v1/rpc/')) return !HARMLESS_RPC.includes(url.split('/rest/v1/rpc/')[1].split('?')[0]);
  if (url.includes('/auth/v1/')) return !url.includes('/auth/v1/token'); // renovar la sesión no cambia datos
  return url.includes('/rest/v1/') || url.includes('/functions/v1/'); // pedir direcciones de fotos tampoco
};

/** `send` es el fetch real. Devuelve otro fetch con memoria corta. */
export function cachedFetch(send, { ttl = 30_000, catalogTtl = 600_000, max = 80, now = Date.now } = {}) {
  const store = new Map();
  const clear = () => store.clear();
  globalThis.addEventListener?.('online', clear);
  globalThis.addEventListener?.('offline', clear);

  return async (input, init = {}) => {
    const url = String(input?.url || input);
    const method = String(init.method || input?.method || 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') {
      if (!changesData(url)) return send(input, init);
      clear();
      try { return await send(input, init); } finally { clear(); } // lo leído mientras se guardaba puede ser viejo
    }
    if (method === 'HEAD' || init.signal || !url.includes('/rest/v1/')) return send(input, init);

    const headers = new Headers(init.headers);
    const key = [url, ...KEY_HEADERS.map((name) => headers.get(name) || '')].join('\n');
    let entry = store.get(key);
    if (!entry || entry.until <= now()) {
      entry = { until: Infinity }; // mientras llega, las peticiones iguales comparten el mismo viaje
      store.delete(key);
      store.set(key, entry);
      if (store.size > max) store.delete(store.keys().next().value);
      const mine = entry;
      entry.response = Promise.resolve(send(input, init)).then((response) => {
        if (response.ok) mine.until = now() + (url.includes(CATALOG) ? catalogTtl : ttl);
        else if (response.status >= 500) clear();
        else if (store.get(key) === mine) store.delete(key);
        return response;
      }, (error) => { clear(); throw error; });
    }
    return (await entry.response).clone();
  };
}
