// Recuerda las direcciones firmadas de fotos y videos. Sin esto cada pantalla pide una nueva, el navegador
// vuelve a descargar la misma imagen y se gasta la transferencia del plan de Supabase.
const KEY = 'batmon_signed_urls';
const MAX = 300;
const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch { return {}; } };
const write = (map) => { try { sessionStorage.setItem(KEY, JSON.stringify(map)); } catch { /* sin espacio: se pide otra vez */ } };

/** `sign` pide la dirección a Supabase y devuelve { data: { signedUrl }, error }. */
export async function cachedSign(key, seconds, sign) {
  const hit = read()[key];
  if (hit && hit.until > Date.now()) return { data: { signedUrl: hit.url }, error: null };
  const result = await sign();
  const url = result.data?.signedUrl;
  if (url) {
    const map = read();
    // se deja de reutilizar antes de que venza, para que nunca se muestre una dirección caducada
    map[key] = { url, until: Date.now() + (seconds - Math.min(300, seconds / 2)) * 1000 };
    const keys = Object.keys(map);
    keys.slice(0, Math.max(0, keys.length - MAX)).forEach((old) => delete map[old]);
    write(map);
  }
  return result;
}

export function forgetSigned(...keys) {
  const map = read();
  keys.forEach((key) => delete map[key]);
  write(map);
}

export function clearSigned() {
  try { sessionStorage.removeItem(KEY); } catch { /* sin almacenamiento */ }
}
