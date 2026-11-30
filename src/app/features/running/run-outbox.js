// Carreras terminadas cuando el servidor no responde: se quedan en el teléfono y se suben solas después.
// Nunca se borra una carrera pendiente hasta que el servidor confirma que la tiene.
import { notify, confirmDialog, fmt } from '../../core/common.js';
import { esc, $ } from '../../core/dom.js';
import { myId } from '../../core/session/data.js';
import { createActivityReturningId, runByStart } from './data.js';

const WAIT_MS = 25000;
const key = (userId) => `batmon_running_pending_${userId}`;
let flushing = null;

export function pendingRuns(userId) {
  try { const list = JSON.parse(localStorage.getItem(key(userId))); return Array.isArray(list) ? list : []; } catch { return []; }
}
function write(userId, list) {
  try { if (list.length) localStorage.setItem(key(userId), JSON.stringify(list)); else localStorage.removeItem(key(userId)); return true; } catch { return false; }
}
/** Deja la carrera en la cola del teléfono. Devuelve false si no hay espacio. */
export function queueRun(userId, row) {
  const list = pendingRuns(userId);
  return list.some((item) => item.row.started_at === row.started_at) ? true : write(userId, [...list, { row }]);
}
const drop = (userId, startedAt) => write(userId, pendingRuns(userId).filter((item) => item.row.started_at !== startedAt));

const within = (promise) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('El servidor no responde')), WAIT_MS);
  Promise.resolve(promise).then(resolve, reject).finally(() => clearTimeout(timer));
});
/** ¿El fallo es de conexión o del servidor (se puede reintentar) y no de los datos? */
export function canRetry(error, status) {
  if (globalThis.navigator?.onLine === false || status === 0 || status === 401 || status === 408 || status === 429 || status >= 500) return true;
  return /fetch|network|load failed|timeout|abort|no responde|jwt/i.test(error?.message || '');
}

/** Sube una carrera sin duplicarla (si un intento anterior sí llegó, se reconoce por su hora de salida). */
export async function uploadRun(userId, row) {
  try {
    if (await within(myId()) !== userId) return { error: { message: 'No hay conexión con tu sesión' }, retry: true };
    const found = await within(runByStart(userId, row.started_at));
    if (found.error) return { error: found.error, retry: canRetry(found.error, found.status) };
    if (found.data) return { id: found.data.id };
    const saved = await within(createActivityReturningId({ ...row, user_id: userId }));
    if (saved.error) return { error: saved.error, retry: canRetry(saved.error, saved.status) };
    return { id: saved.data?.id };
  } catch (error) { return { error, retry: true }; }
}

/** Intenta subir todo lo pendiente. Devuelve cuántas carreras llegaron al servidor. */
export function flushPending(userId) {
  if (flushing) return flushing;
  if (!pendingRuns(userId).length) return Promise.resolve(0);
  flushing = (async () => {
    let sent = 0;
    for (const item of pendingRuns(userId)) {
      const result = await uploadRun(userId, item.row);
      if (!result.error) { drop(userId, item.row.started_at); sent += 1; continue; }
      if (result.retry) break;                                    // sin servidor: se intentará más tarde
      write(userId, pendingRuns(userId).map((x) => (x.row.started_at === item.row.started_at ? { ...x, problem: result.error.message } : x)));
    }
    if (sent) { notify(sent === 1 ? 'Tu carrera guardada en el teléfono ya se subió.' : `${sent} carreras guardadas en el teléfono ya se subieron.`, 'success'); globalThis.dispatchEvent?.(new Event('batmon:runs-uploaded')); }
    return sent;
  })().finally(() => { flushing = null; });
  return flushing;
}

/** Aviso con las carreras que esperan en el teléfono. */
export function mountPending(host, userId) {
  const list = pendingRuns(userId);
  if (!host) return;
  host.innerHTML = list.length ? `<section class="card warn run-pending"><b>${list.length === 1 ? '1 carrera guardada' : `${list.length} carreras guardadas`} en este teléfono</b><p>Se sube${list.length === 1 ? '' : 'n'} sola${list.length === 1 ? '' : 's'} cuando vuelva la conexión. No borres los datos del navegador.</p>${list.map((item, i) => `<p>${esc(item.row.performed_on)} · ${fmt(item.row.distance_km, 2)} km${item.problem ? `<br><small>No se pudo subir: ${esc(item.problem)}</small> <button type="button" class="link" data-drop="${i}">Eliminar</button>` : ''}</p>`).join('')}<button type="button" class="btn sm" data-send>Subir ahora</button></section>` : '';
  const send = $('[data-send]', host);
  if (send) send.onclick = async () => {
    send.disabled = true;
    if (!(await flushPending(userId))) notify('Todavía no se pudo subir. Se volverá a intentar solo.', 'info');
    if (host.isConnected) mountPending(host, userId);
  };
  host.querySelectorAll('[data-drop]').forEach((button) => {
    button.onclick = async () => {
      if (!(await confirmDialog('Esta carrera todavía no está en el servidor: si la eliminas se pierde.', 'Eliminar carrera'))) return;
      drop(userId, list[Number(button.dataset.drop)].row.started_at); mountPending(host, userId);
    };
  });
}
