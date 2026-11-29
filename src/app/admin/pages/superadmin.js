// Panel Súper Admin (solo el dueño de la app): resumen de cobros y revisión de pagos.
import '../../ui/billing.css';
import { billing } from '../state.js';
import { $, esc } from '../../core/dom.js';
import { closeButton, confirmDialog, notify } from '../../core/common.js';
import { openSheet } from '../../ui/sheet.js';
import { billingChanged } from '../../ui/billing-watch.js';
import { appStatus, deleteAppPayment, listAppPayments, listAppPlans, reviewAppPayment, submitAppPayment } from '../../core/billing/data.js';
import { availablePlans, billingStage, money, paymentStats } from '../../core/billing/rules.js';
import { APP_METHOD, MIGRATION_HINT, bindProofs, niceDate, paymentRow, when } from '../app-billing-shared.js';
import { qrSection, planSection, controlSection } from './superadmin-ajustes.js';

const TABS = [['resumen', 'Resumen'], ['cobros', 'Cobros'], ['qr', 'QR'], ['planes', 'Planes'], ['control', 'Control']];
const days = (n) => `${n} ${n === 1 ? 'día' : 'días'}`;
const stat = (label, value, hint = '') => `<article class="card"><small>${label}</small><strong>${value}</strong>${hint ? `<small>${hint}</small>` : ''}</article>`;
const STAGE = { ok: 'Al día', warn: 'Por vencer', due: 'Vence hoy', grace: 'En días de gracia', cut: 'Cortada por falta de pago', paused: 'Pausada por ti', blocked: 'Cortada por ti' };

function resumen(box, status, payments) {
  const s = paymentStats(payments, status.today);
  const { stage, daysLeft } = billingStage(status);
  const top = Math.max(1, ...s.byMonth.map((m) => m.total));
  const month = (key) => new Date(`${key}-15T12:00:00`).toLocaleDateString('es-BO', { month: 'short' }).replace('.', '');
  const state = !status.paid_until && stage === 'ok' ? 'Sin fecha de cobro' : STAGE[stage];
  box.innerHTML = `<article class="card bil-hero"><small>Te han pagado en total</small><strong>${money(s.total)}</strong><small>${money(s.year)} este año · ${money(s.pendingAmount)} esperando tu confirmación</small></article>
    <div class="bil-stats">
      ${stat('Estado de la app', state, status.paid_until ? `Vence el ${niceDate(status.paid_until)}${daysLeft < 0 ? ` (hace ${days(-daysLeft)})` : ` (en ${days(daysLeft)})`}` : 'Fíjala en Control')}
      ${stat('Veces que pagó', s.count, `${s.months} ${s.months === 1 ? 'mes cobrado' : 'meses cobrados'}${s.rejected ? ` · ${s.rejected} rechazados` : ''}`)}
      ${stat('Pagos con retraso', s.lateCount, s.lateCount ? `Promedio ${days(s.lateAverage)} · máximo ${days(s.lateMax)}` : 'Sin retrasos')}
      ${stat('Pagos a tiempo', s.onTimeCount, s.onTimeCount ? `En promedio ${days(s.earlyAverage)} antes` : 'Aún no hay')}
      ${stat('Plan actual', s.last ? esc(s.last.plan_name) : '—', s.last ? `${money(s.last.amount)} · hasta el ${niceDate(s.last.period_to)}` : 'Sin pagos')}
      ${stat('Plan que más elige', s.plans[0] ? esc(s.plans[0][0]) : '—', s.plans.map(([name, n]) => `${esc(name)}: ${n}`).join(' · '))}
      ${stat('Cómo paga', s.methods[0] ? APP_METHOD[s.methods[0][0]] : '—', s.methods.map(([m, n]) => `${APP_METHOD[m]}: ${n}`).join(' · '))}
      ${stat('Último pago', s.last ? when(s.last.created_at) : '—', s.last ? money(s.last.amount) : '')}
    </div>
    <h2>Últimos 6 meses</h2><div class="card bil-bars">${s.byMonth.map((m) => `<div><i style="height:${(m.total / top) * 100}%"></i><b>${m.total ? Math.round(m.total) : '0'}</b><span>${month(m.key)}</span></div>`).join('')}</div>`;
}

/** Anotar un pago que ya recibiste en la mano: se crea y se aprueba de una vez. */
async function registerPayment(status, done) {
  const { data: plans } = await listAppPlans();
  const list = availablePlans(plans || [], status.today);
  const m = openSheet(`<div class="sheet-h"><b>Registrar pago recibido</b>${closeButton()}</div><form class="adm-form">
    <label>Plan que pagó<select name="plan">${list.map((p) => `<option value="${p.id}">${esc(p.name)} — ${money(p.price)}</option>`).join('')}</select></label>
    <p class="muted">Se anota como efectivo, ya aprobado, y se mueve la fecha de vencimiento.</p><button class="btn" type="submit">Registrar</button><p class="msg" aria-live="polite"></p></form>`, { sheetClass: 'bil-sheet' });
  m.querySelector('form').onsubmit = async (e) => {
    e.preventDefault();
    const button = e.target.querySelector('[type=submit]'), msg = m.querySelector('.msg');
    button.disabled = true;
    const sent = await submitAppPayment(e.target.elements.plan.value, 'cash');
    const result = sent.error ? sent : await reviewAppPayment(sent.data, true);
    if (result.error) { button.disabled = false; msg.textContent = result.error.message; return; }
    m.remove(); notify('Pago registrado.', 'success'); done();
  };
}

function cobros(box, status, payments, done) {
  const pending = payments.filter((p) => p.status === 'pending'), rest = payments.filter((p) => p.status !== 'pending');
  box.innerHTML = `<h2>Por confirmar (${pending.length})</h2><div class="bil-list">${pending.length
    ? pending.map((p) => paymentRow(p, `<button type="button" class="btn sm" data-review="yes" data-id="${p.id}">Aprobar</button><button type="button" class="btn sm ghost" data-review="no" data-id="${p.id}">Rechazar</button>`)).join('')
    : '<p class="card muted">No hay pagos esperando.</p><button type="button" class="btn" data-register>Registrar pago recibido</button>'}</div>
    <h2>Historial (${rest.length})</h2><div class="bil-list">${rest.length ? rest.map((p) => paymentRow(p, `<button type="button" class="btn sm ghost" data-del="${p.id}">Eliminar</button>`)).join('') : '<p class="card muted">Sin historial.</p>'}</div>`;
  bindProofs(box);
  const register = box.querySelector('[data-register]');
  if (register) register.onclick = () => registerPayment(status, done);
  box.querySelectorAll('[data-review]').forEach((b) => (b.onclick = async () => {
    const yes = b.dataset.review === 'yes';
    if (!(await confirmDialog(yes ? '¿Confirmas que recibiste este pago? Se suman los meses al vencimiento.' : '¿Rechazar este pago?', yes ? 'Aprobar pago' : 'Rechazar pago'))) return;
    b.disabled = true;
    const { error } = await reviewAppPayment(b.dataset.id, yes);
    if (error) { b.disabled = false; notify(error.message); return; }
    notify(!yes ? 'Pago rechazado.' : status.manual === 'auto' ? 'Pago aprobado.' : 'Pago aprobado. La app sigue pausada o cortada: cámbiala a Automático en Control.', 'success'); done();
  }));
  box.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => {
    if (!(await confirmDialog('¿Eliminar este pago del historial? No se puede deshacer y no cambia la fecha de vencimiento (se ajusta en Control).', 'Eliminar pago'))) return;
    const { error } = await deleteAppPayment(b.dataset.del);
    if (error) notify(error.message); else done();
  }));
}

export async function superadmin() {
  const body = $('#body');
  if (!billing.isSuper) { body.innerHTML = '<p class="card muted">Solo el dueño de la app puede ver esto.</p>'; return; }
  const [status, { data: payments, error }] = await Promise.all([appStatus(), listAppPayments()]);
  if (!status || error) { body.innerHTML = `<h2>Súper Admin</h2><p class="card alertbox">${MIGRATION_HINT}</p>`; return; }
  const asked = location.hash.split('/')[1];
  const tab = TABS.some(([key]) => key === asked) ? asked : 'resumen';
  const waiting = (payments || []).filter((p) => p.status === 'pending').length;
  body.innerHTML = `<h2>Súper Admin</h2><nav class="bil-seg" aria-label="Secciones">${TABS.map(([key, label]) => `<a href="#superadmin/${key}" ${key === tab ? 'aria-current="page"' : ''}>${label}${key === 'cobros' && waiting ? `<small>${waiting}</small>` : ''}</a>`).join('')}</nav><div id="super-box"></div>`;
  body.querySelector('.bil-seg [aria-current]').scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const box = $('#super-box');
  const done = async () => { await superadmin(); billingChanged(); };
  if (tab === 'resumen') resumen(box, status, payments || []);
  else if (tab === 'cobros') cobros(box, status, payments || [], done);
  else if (tab === 'qr') await qrSection(box, status, done);
  else if (tab === 'planes') await planSection(box, status, done);
  else controlSection(box, status, done);
}
