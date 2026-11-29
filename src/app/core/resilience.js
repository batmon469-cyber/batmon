// Para que la app no se quede colgada: versión nueva publicada, internet que se corta y errores al arrancar.
import { notify } from './common.js';
import { esc } from './dom.js';

export function startResilience() {
  // Tras publicar una versión, una pestaña abierta pide archivos que ya no existen: se recarga una sola vez.
  addEventListener('vite:preloadError', (event) => {
    if (Date.now() - Number(sessionStorage.getItem('batmon_reload') || 0) < 60000) return;
    sessionStorage.setItem('batmon_reload', String(Date.now()));
    event.preventDefault();
    location.reload();
  });
  addEventListener('offline', () => notify('Sin conexión a internet. Lo que guardes ahora puede fallar.'));
  addEventListener('online', () => notify('Conexión recuperada.', 'success'));
  if (import.meta.env?.PROD && 'serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}), { once: true });
}

/** Pantalla de «no cargó» con botón para volver a intentar. */
export function showLoadError(target, what, error) {
  target.innerHTML = `<div class="card warn"><p>No se pudo cargar ${esc(what)}. Revisa tu conexión.</p><p class="muted">${esc(error?.message || '')}</p><button type="button" class="btn" data-retry>Reintentar</button></div>`;
  target.querySelector('[data-retry]').onclick = () => location.reload();
}
