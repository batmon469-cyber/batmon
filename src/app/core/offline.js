// Para que Running funcione con el servidor apagado: recuerda lo mínimo del último arranque correcto
// y pide al navegador que guarde los archivos de la app en el teléfono.
const KEY = 'batmon_arranque';

/** Solo lo necesario para correr: sin correo, teléfono ni otros datos del perfil. */
export function saveSnapshot({ user, profile, isAdmin, canRegister, paused, modules, themePolicy }) {
  try {
    localStorage.setItem(KEY, JSON.stringify({
      user: { id: user.id, user_metadata: { full_name: user.user_metadata?.full_name || '' } },
      profile: { id: user.id, full_name: profile?.full_name || '', role: profile?.role || null },
      isAdmin, canRegister, paused, modules, themePolicy,
    }));
  } catch { /* sin espacio: simplemente no habrá modo sin conexión */ }
}
export function readSnapshot() { try { const value = JSON.parse(localStorage.getItem(KEY)); return value?.user?.id ? value : null; } catch { return null; } }
export function clearSnapshot() { try { localStorage.removeItem(KEY); } catch { /* nada */ } }

/** ¿Sigue la sesión guardada en el teléfono? Supabase la borra al cerrar sesión, no cuando falla la red. */
export function hasStoredSession() { try { return Object.keys(localStorage).some((key) => /^sb-.+-auth-token$/.test(key)); } catch { return false; } }

export const withTimeout = (promise, ms) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('El servidor no responde')), ms);
  Promise.resolve(promise).then(resolve, reject).finally(() => clearTimeout(timer));
});

/** Envía al service worker la lista de archivos ya cargados para que los guarde. */
export async function keepForOffline() {
  if (!import.meta.env?.PROD || !('serviceWorker' in navigator)) return;
  try {
    const registration = await navigator.serviceWorker.ready;
    const tags = [...document.querySelectorAll('script[src],link[rel="stylesheet"],link[rel="modulepreload"]')].map((el) => el.src || el.href);
    const loaded = performance.getEntriesByType('resource').map((entry) => entry.name);
    const urls = [...new Set([...tags, ...loaded])].filter((url) => url.startsWith(location.origin) && url.includes('/assets/'));
    registration.active?.postMessage({ tipo: 'guardar', urls });
  } catch { /* sin service worker: no hay modo sin conexión */ }
}
