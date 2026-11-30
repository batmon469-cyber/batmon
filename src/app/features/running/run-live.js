// Lo que debe existir UNA sola vez aunque la pantalla de Running se abra muchas: la carrera viva,
// los avisos del navegador y el bloqueo de pantalla.
import { createRunningTracker } from './running-tracker.js';

const trackers = new Map();
/** Si ya hay una carrera en marcha se devuelve la misma: dos copias se pisaban y borraban metros. */
export function trackerFor(userId) {
  const current = trackers.get(userId);
  if (current?.state) return current;
  const tracker = createRunningTracker(userId);
  trackers.set(userId, tracker);
  return tracker;
}

let screen = {};
let listening = false;
/** La pantalla más reciente es la que atiende «volver a la app» y el primer toque. */
export function bindScreenEvents(handlers) {
  screen = handlers;
  if (listening) return;
  listening = true;
  document.addEventListener('visibilitychange', () => screen.visibility?.());
  document.addEventListener('pointerdown', () => screen.touch?.(), { passive: true });
  addEventListener('online', () => screen.online?.());
  addEventListener('batmon:runs-uploaded', () => screen.uploaded?.());
}

let lock = null;
/** Mantiene la pantalla encendida mientras `wanted` sea true. */
export async function keepAwake(wanted) {
  try {
    if (wanted && 'wakeLock' in navigator && document.visibilityState === 'visible') {
      if (!lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); }
    } else if (!wanted && lock) { const old = lock; lock = null; await old.release().catch(() => {}); }
  } catch { lock = null; /* pantalla encendida es una comodidad, no algo crítico */ }
}
