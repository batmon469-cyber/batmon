// Avisos del alquiler de la app y de los QR por vencer: franja fija, ventana grande con «Pagar» / «Omitir»
// y recarga si el dueño pausa o corta la app. Lo usan la app de socios y el panel.
import './billing.css';
import { openOverlay } from './sheet.js';
import { loadPaymentQr } from './qr-pay.js';
import { esc } from '../core/dom.js';
import { today } from '../core/common.js';
import { appStatus, listAppPayments, listAppQrs } from '../core/billing/data.js';
import { billingAlert, currentQr, qrAlert, qrState } from '../core/billing/rules.js';

const CHECK_EVERY = 5 * 60000;

/** Ventana grande. Devuelve la ventana abierta. */
export function openBillingAlert(alert, { action, onAction, onSkip }) {
  const modal = openOverlay(`<section class="bil-alert__box" data-level="${alert.level}" role="alertdialog" aria-modal="true" aria-label="${esc(alert.title)}">
    <span class="bil-alert__mark" aria-hidden="true">!</span><h2>${esc(alert.title)}</h2><p>${esc(alert.text)}</p>
    ${action ? `<button type="button" class="bil-alert__go">${esc(action)}</button>` : ''}<button type="button" class="bil-alert__skip">Omitir</button>
  </section>`, { className: 'bil-alert', backdrop: false });
  const go = modal.querySelector('.bil-alert__go');
  if (go) go.onclick = () => { modal.remove(); onSkip?.(); onAction(); };
  modal.querySelector('.bil-alert__skip').onclick = () => { modal.remove(); onSkip?.(); };
  return modal;
}

/** Pregunta en rojo antes de pausar, cortar o quitar días. Devuelve true solo si se acepta. */
export function confirmDanger({ title, text }, ok = 'Aceptar aún así') {
  return new Promise((resolve) => {
    const modal = openOverlay(`<section class="bil-alert__box" data-level="danger" role="alertdialog" aria-modal="true" aria-label="${esc(title)}">
      <span class="bil-alert__mark" aria-hidden="true">!</span><h2>${esc(title)}</h2><p>${esc(text)}</p>
      <button type="button" class="bil-alert__skip" data-no>Cancelar</button><button type="button" class="bil-alert__skip" data-yes>${esc(ok)}</button>
    </section>`, { className: 'bil-alert', backdrop: false });
    const finish = (value) => { modal.remove(); resolve(value); };
    modal.querySelector('[data-no]').onclick = () => finish(false);
    modal.querySelector('[data-yes]').onclick = () => finish(true);
    modal.querySelector('[data-no]').focus();
  });
}

/** Lo que hay que avisar a esta persona, lo más urgente primero. */
async function collect({ status, isSuper, goTo }) {
  const list = [];
  const day = status.today || today();
  if (isSuper) {
    const [{ data: qrs }, { data: payments }] = await Promise.all([listAppQrs(), listAppPayments()]);
    const waiting = (payments || []).filter((p) => p.status === 'pending').length;
    if (waiting) list.push({ kind: 'review', level: 'warn', title: 'Tienes un pago por confirmar', text: 'El club envió un pago de la app. Revísalo y apruébalo.', every: 3600000, action: 'Revisar', run: () => goTo('superadmin/cobros'), banner: true });
    if (qrs?.length) {
      const now = currentQr(qrs, day);
      const covered = now && qrs.some((q) => q.active && q.expires_on > now.expires_on);
      const alert = covered ? null : qrAlert(now ? qrState(now, day) : { state: 'expired' }, 'Tu QR de cobro');
      if (alert) list.push({ kind: 'owner-qr', ...alert, action: 'Cambiar mi QR', run: () => goTo('superadmin/qr'), banner: true });
    }
    return list;
  }
  const bill = billingAlert(status);
  if (bill) list.push({ kind: `bill-${bill.stage}`, ...bill, action: 'Pagar', run: () => goTo('pagos/app'), banner: true });
  const { row } = await loadPaymentQr();
  const club = row && qrAlert(qrState(row, day), 'El QR del club');
  if (club) list.push({ kind: 'club-qr', ...club, action: 'Cambiar QR', run: () => goTo('pagos') });
  return list;
}

/**
 * @param o.userId   para recordar cuándo se omitió cada aviso
 * @param o.status   resultado de appStatus() al arrancar
 * @param o.manager  gestiona los pagos del club
 * @param o.isSuper  dueño de la app
 * @param o.anchor   la franja se pone antes de este elemento
 * @param o.goTo     abre una sección del panel
 * @returns función para detener la vigilancia
 */
export function startBillingWatch({ userId, status, manager, isSuper, anchor, goTo }) {
  if (!status) return () => {};
  let current = status, alerts = [], banner = null, last = Date.now(), stopped = false;
  const key = (a) => `batmon_alert_${userId}_${a.kind}`;
  const snoozed = (a) => Date.now() - Number(localStorage.getItem(key(a)) || 0) < a.every;

  function paint() {
    const top = alerts.find((a) => a.banner)
      || (!manager && !isSuper && current.mode === 'paused' ? { level: 'danger', title: 'La app está en pausa', text: 'Por ahora no se puede registrar nada. Avisa al administrador del club.' } : null);
    banner?.remove(); banner = null;
    if (top) {
      banner = document.createElement('div');
      banner.className = 'bil-banner'; banner.dataset.level = top.level; banner.setAttribute('role', 'status');
      banner.innerHTML = `<span><b>${esc(top.title)}</b>${esc(top.text)}</span>${top.action ? `<button type="button" class="bil-banner__go">${esc(top.action)}</button>` : ''}`;
      if (top.action) banner.querySelector('button').onclick = top.run;
      anchor.before(banner);
    }
    const next = alerts.find((a) => !a.quiet && !snoozed(a));
    // no se interrumpe si ya hay una ventana abierta o se está corriendo
    if (!next || document.querySelector('.modal') || document.body.classList.contains('run-takeover')) return;
    openBillingAlert(next, { action: next.action, onAction: next.run, onSkip: () => localStorage.setItem(key(next), String(Date.now())) });
  }

  async function check(reload) {
    if (stopped) return;
    if (reload) {
      last = Date.now();
      const fresh = await appStatus();
      if (!fresh) return;
      // si se está corriendo no se recarga (se perdería la carrera): se aplica en la siguiente revisión
      if (!isSuper && fresh.mode !== current.mode) { if (!document.body.classList.contains('run-takeover')) location.reload(); return; }
      current = fresh;
    }
    if (manager || isSuper) alerts = await collect({ status: current, isSuper, goTo });
    if (!stopped) paint();
  }

  const timer = setInterval(() => { if (!document.hidden) check(Date.now() - last >= CHECK_EVERY); }, 60000);
  const onVisible = () => { if (!document.hidden && Date.now() - last >= 60000) check(true); };
  document.addEventListener('visibilitychange', onVisible);
  const onPaid = () => check(true);
  window.addEventListener('batmon-billing', onPaid); // tras pagar, aprobar o cambiar un QR
  check(false);
  return () => { stopped = true; clearInterval(timer); banner?.remove(); document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('batmon-billing', onPaid); };
}

export const billingChanged = () => window.dispatchEvent(new Event('batmon-billing'));
