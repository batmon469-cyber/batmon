// Administración → Pagos.
import { closeButton, notify, confirmDialog } from '../../core/common.js';
import { fold, modal } from '../shared.js';
import { me, billing } from '../state.js';
import { can } from '../shared.js';
import { appPago } from './app-pago.js';
import { openProof } from '../proof.js';
import '../../ui/billing.css';
import { mountQrAdmin } from '../qr-admin.js';
import { esc, $ } from '../../core/dom.js';
import { deleteMembership, listMemberships, listProfileNames, setMembershipStatus, signedReceipt, updateMembership } from '../data.js';

/* ------------------------------- Pagos ------------------------------- */
const PAY_STATUS = { approved: 'Aprobado', pending: 'Pendiente', rejected: 'Rechazado' };

const PAY_METHOD = { qr: 'QR', cash: 'Efectivo' };

const monthLabel = (period) => { const [y, mo] = String(period).slice(0, 7).split('-'); return `${['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][+mo - 1] || mo} ${y}`; };

/* Tarjeta de pago: sirve para la pestaña Pagos y para la ficha del cliente. */
export function payCard(x, { who = '' } = {}) {
  const proof = x.proof_path ? `<button class="btn sm ghost" data-proof="${x.id}">Ver comprobante</button>` : `<span class="muted">${x.payment_method === 'cash' ? 'Pago en efectivo (sin comprobante)' : 'Sin comprobante'}</span>`;
  const b = (a, t, cls = 'ghost') => `<button class="btn sm ${cls}" data-ma="${a}" data-id="${x.id}">${t}</button>`;
  return fold(who ? esc(who) : esc(monthLabel(x.period)), `${who ? esc(monthLabel(x.period)) + ' · ' : ''}${PAY_METHOD[x.payment_method] || '—'} · <span class="pill ${x.status}">${PAY_STATUS[x.status]}</span>`,
    `<div>${proof}</div><div class="quick-actions">${x.status !== 'approved' ? b('approved', 'Aprobar pago', '') : ''}${x.status === 'pending' ? b('rejected', 'Rechazar') : ''}${x.status !== 'pending' ? b('pending', 'Volver a pendiente') : ''}${b('edit', 'Editar')}${b('delete', 'Eliminar')}</div>`,
    `data-pq="${esc((who + ' ' + monthLabel(x.period) + ' ' + PAY_STATUS[x.status] + ' ' + PAY_METHOD[x.payment_method]).toLowerCase())}" data-st="${x.status}" data-mt="${x.payment_method}" data-mo="${x.period.slice(0, 7)}"`, 'pay-card');
}
/* Edita mes, método y estado de un pago. */
function editPayment(x, done) {
  const m = modal(`<div class="sheet-h"><b>Editar pago</b>${closeButton()}</div>
    <form class="adm-form" id="pay-form">
      <label>Mes que cubre<input type="month" name="period" required value="${x.period.slice(0, 7)}"></label>
      <label>Forma de pago<select name="payment_method">${Object.entries(PAY_METHOD).map(([k, v]) => `<option value="${k}" ${x.payment_method === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label>Estado<select name="status">${Object.entries(PAY_STATUS).map(([k, v]) => `<option value="${k}" ${x.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <button class="btn" type="submit">Guardar cambios</button><p class="msg" aria-live="polite"></p>
    </form>`);
  $('#pay-form', m).onsubmit = async (e) => {
    e.preventDefault(); const f = e.target.elements, st = f.status.value;
    const { error } = await updateMembership(f.period.value, f.payment_method.value, x.approved_at, me.id, x.id, st, x);
    if (error) { m.querySelector('.msg').textContent = error.message; return; }
    notify('Pago actualizado.', 'success'); m.remove(); done();
  };
}
/* Conecta los botones de las tarjetas de pago dentro de `root`. */
export function bindPayCards(root, mems, done) {
  // La dirección del comprobante se pide al tocar el botón, no al abrir la pantalla.
  root.querySelectorAll('[data-proof]').forEach((b) => (b.onclick = async () => {
    b.disabled = true;
    const { data, error } = await signedReceipt(mems.find((r) => r.id === b.dataset.proof).proof_path);
    b.disabled = false;
    if (data?.signedUrl) openProof(data.signedUrl); else notify('No se pudo abrir el comprobante: ' + (error?.message || 'archivo no disponible'));
  }));
  root.querySelectorAll('[data-ma]').forEach((b) => (b.onclick = async () => {
    const a = b.dataset.ma, id = b.dataset.id, x = mems.find((r) => r.id === id);
    if (a === 'edit') { editPayment(x, done); return; }
    if (a === 'delete' && !(await confirmDialog('¿Eliminar este pago? No se puede deshacer.', 'Eliminar pago'))) return;
    if (a === 'approved' && !(await confirmDialog('¿Aprobar este pago? El cliente podrá registrar entrenamientos.', 'Aprobar pago'))) return;
    if (a === 'rejected' && !(await confirmDialog('¿Rechazar este pago?', 'Rechazar pago'))) return;
    b.disabled = true;
    const { error } = a === 'delete' ? await deleteMembership(id)
      : await setMembershipStatus(a, me.id, id);
    if (error) { notify(error.message); b.disabled = false; } else done();
  }));
}

/* Membresías de los clientes | Pago de la app (el alquiler). */
const sections = (onApp) => (billing.status ? `<nav class="bil-seg" aria-label="Tipo de pagos"><a href="#pagos" ${onApp ? '' : 'aria-current="page"'}>Membresías</a><a href="#pagos/app" ${onApp ? 'aria-current="page"' : ''}>Pago de la app</a></nav>` : '');

export async function pagos() {
  if (location.hash === '#pagos/app' && billing.status && can('pagos')) {
    $('#body').innerHTML = `${sections(true)}<div id="app-pago"></div>`;
    await appPago($('#app-pago'));
    return;
  }
  const [{ data: mems, error: memError }, { data: profs, error: profError }] = await Promise.all([
    listMemberships(),
    listProfileNames(),
  ]);
  if (memError || profError) { $('#body').innerHTML = `${sections(false)}<p class="card warn">No se pudieron cargar los pagos: ${esc((memError || profError).message)}</p>`; return; }
  const name = Object.fromEntries(profs.map((p) => [p.id, p.full_name]));
  const pending = mems.filter((m) => m.status === 'pending');
  const rest = mems.filter((m) => m.status !== 'pending');
  const months = [...new Set(rest.map((m) => m.period.slice(0, 7)))].sort().reverse();
  const count = (st) => rest.filter((m) => m.status === st).length;

  $('#body').innerHTML = `${sections(false)}
    <div id="qr-admin"></div>
    <h2>Por revisar (${pending.length})</h2><p class="muted">Pagos que los clientes enviaron y aún no aprobaste.</p>
    <div class="admin-cards">${pending.length ? pending.map((m) => payCard(m, { who: name[m.user_id] || '?' })).join('') : '<p class="card muted">No hay pagos por revisar.</p>'}</div>
    <h2>Historial de pagos (<span id="pay-count">${rest.length}</span>)</h2>
    <label class="sr-only" for="pay-search">Buscar pago</label><input id="pay-search" type="search" placeholder="Buscar por cliente o mes…">
    <div class="adm-chips" id="pay-chips"><button class="on" data-st="">Todos<small>${rest.length}</small></button><button data-st="approved">Aprobados<small>${count('approved')}</small></button><button data-st="rejected">Rechazados<small>${count('rejected')}</small></button></div>
    <div class="adm-filters"><select id="pay-method" aria-label="Forma de pago"><option value="">Toda forma de pago</option><option value="qr">QR</option><option value="cash">Efectivo</option></select>
    <select id="pay-month" aria-label="Mes"><option value="">Todos los meses</option>${months.map((mo) => `<option value="${mo}">${esc(monthLabel(mo + '-01'))}</option>`).join('')}</select></div>
    <div class="admin-cards" id="pay-list">${rest.length ? rest.map((m) => payCard(m, { who: name[m.user_id] || '?' })).join('') : '<p class="card muted">Sin historial.</p>'}</div><p class="card muted" id="pay-none" hidden>Ningún pago coincide con la búsqueda.</p>`;

  let st = '';
  const apply = () => {
    const q = $('#pay-search').value.trim().toLowerCase(), mt = $('#pay-method').value, mo = $('#pay-month').value; let n = 0;
    $('#pay-list').querySelectorAll('.pay-card').forEach((c) => { const ok = (!q || c.dataset.pq.includes(q)) && (!st || c.dataset.st === st) && (!mt || c.dataset.mt === mt) && (!mo || c.dataset.mo === mo); c.hidden = !ok; if (ok) n++; });
    $('#pay-count').textContent = n; $('#pay-none').hidden = n > 0 || !rest.length;
  };
  $('#pay-search').oninput = apply; $('#pay-method').onchange = apply; $('#pay-month').onchange = apply;
  $('#pay-chips').querySelectorAll('button').forEach((c) => (c.onclick = () => { st = c.dataset.st; $('#pay-chips').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === c)); apply(); }));
  bindPayCards($('#body'), mems, pagos);
  void mountQrAdmin($('#qr-admin'));
}
