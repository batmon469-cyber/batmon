// Administración → Pagos → Pago de la app: cuánto se pagó, cuándo vence y pagar un plan.
import '../../ui/billing.css';
import { billing, me } from '../state.js';
import { $, esc } from '../../core/dom.js';
import { closeButton, notify } from '../../core/common.js';
import { openSheet } from '../../ui/sheet.js';
import { payWallet } from '../../ui/pay-wallet.js';
import { qrDate, qrFrame } from '../../ui/qr-pay.js';
import { billingChanged } from '../../ui/billing-watch.js';
import { appQrPublicUrl, appStatus, listAppPayments, listAppPlans, listAppQrs, submitAppPayment, uploadAppReceipt } from '../../core/billing/data.js';
import { availablePlans, billingStage, currentQr, money, monthlyPrice, planInfo } from '../../core/billing/rules.js';
import { MIGRATION_HINT, bindProofs, niceDate, paymentRow } from '../app-billing-shared.js';

const LABEL = { ok: ['', 'Al día'], warn: ['warn', 'Por vencer'], due: ['danger', 'Vence hoy'], grace: ['danger', 'Vencida'], cut: ['danger', 'Cortada'], paused: ['danger', 'En pausa'], blocked: ['danger', 'Cortada'] };
const days = (n) => `${n} ${n === 1 ? 'día' : 'días'}`;

function stateCard(status, paid) {
  const { stage, daysLeft, graceLeft, extendedUntil } = billingStage(status);
  const [level, label] = daysLeft === null && stage === 'ok' ? ['off', 'Sin cobro todavía'] : LABEL[stage];
  let big = 'Sin fecha';
  if (daysLeft !== null) big = daysLeft > 0 ? `Quedan ${days(daysLeft)}` : daysLeft === 0 ? 'Vence hoy' : graceLeft >= 0 ? `Corte en ${days(graceLeft + 1)}` : 'Vencida';
  if (stage === 'paused' || stage === 'blocked') big = stage === 'paused' ? 'App en pausa' : 'App cortada';
  const total = paid.reduce((a, p) => a + Number(p.amount), 0);
  const meter = daysLeft === null || stage === 'paused' || stage === 'blocked' ? '' : `<div class="bil-meter" data-level="${level}"><i style="width:${daysLeft > 0 ? Math.min(100, (daysLeft / 30) * 100) : 100}%"></i></div>`;
  return `<article class="card bil-state"><span class="bil-tag" data-level="${level}">${label}</span><span class="bil-state__big">${big}</span>${meter}
    <small>${status.paid_until ? `Fecha de vencimiento: <b>${niceDate(status.paid_until)}</b>. ${extendedUntil ? `Tienes plazo extra hasta el <b>${niceDate(extendedUntil)}</b>.` : `Después hay ${days(status.grace_days)} más antes del corte.`}` : 'Aún no se fijó la primera fecha de pago.'}</small>
    <small>Pagado hasta ahora: <b>${money(total)}</b> en ${paid.length} ${paid.length === 1 ? 'pago' : 'pagos'}.</small></article>`;
}

function planCards(plans, monthly) {
  const best = plans.find((p) => !p.special && p.months === 12);
  return plans.map((p, i) => {
    const info = planInfo(p, monthly);
    const tag = p.special ? '<span class="bil-tag" data-level="danger">Oferta para ti</span>' : p === best ? '<span class="bil-tag">Recomendado</span>' : '';
    return `<label class="${p.special ? 'bil-wide' : ''}"><input type="radio" name="plan" value="${p.id}" ${(best ? p === best : i === 0) ? 'checked' : ''}>${tag}<b>${esc(p.name)}</b><strong>${money(p.price)}</strong>
      <small>${money(info.perMonth)} por mes${info.saving ? `<br><b>Ahorras ${money(info.saving)} (−${info.percent}%)</b>` : ''}${p.note ? `<br>${esc(p.note)}` : ''}${p.valid_until ? `<br>Hasta el ${niceDate(p.valid_until)}` : ''}</small></label>`;
  }).join('');
}

function payWithQr(plan, qr, done) {
  const url = qr ? appQrPublicUrl(qr.image_path) : '';
  const m = openSheet(`<div class="sheet-h"><b>Pago con QR</b>${closeButton()}</div>
    <div class="bil-total"><span>Plan ${esc(plan.name)}</span><strong>${money(plan.price)}</strong></div>
    ${qr ? `${qrFrame(url, qr.animation_on ? qr.animation : '')}<p class="muted qr-note">Válido hasta el <b>${qrDate(qr.expires_on)}</b></p><a class="btn ghost" href="${url}?download=qr-batmon.png" download="qr-batmon.png">Guardar imagen del QR</a>
    <ol class="pay-steps"><li>Paga <b>${money(plan.price)}</b> desde tu banco.</li><li>Sube la foto del comprobante.</li><li>Cuando se confirme, se suman los meses.</li></ol>
    <form id="app-qr-form"><label for="app-receipt">Comprobante (foto)</label><input id="app-receipt" type="file" accept="image/png,image/jpeg,image/webp" required><button class="btn" type="submit">Enviar comprobante</button><p class="msg" aria-live="polite"></p></form>`
    : '<p class="card alertbox">Ahora no hay un QR vigente. Pide uno nuevo o paga en efectivo.</p>'}`, { sheetClass: 'bil-sheet', dialog: true });
  const form = m.querySelector('#app-qr-form');
  if (!form) return;
  form.onsubmit = async (e) => {
    e.preventDefault();
    const file = form.querySelector('input[type=file]').files[0], msg = form.querySelector('.msg'), button = form.querySelector('[type=submit]');
    if (!file) { msg.textContent = 'Sube la foto del comprobante.'; return; }
    if (file.size > 5 * 1024 * 1024) { msg.textContent = 'La foto pesa más de 5 MB.'; return; }
    button.disabled = true; msg.textContent = 'Subiendo comprobante…';
    const path = `${me.id}/${Date.now()}-${file.name.replace(/[^\w.\-]/g, '_')}`;
    const up = await uploadAppReceipt(path, file);
    const sent = up.error ? up : await submitAppPayment(plan.id, 'qr', path);
    if (sent.error) { button.disabled = false; msg.textContent = `No se pudo enviar: ${sent.error.message}`; return; }
    m.remove(); notify('Comprobante enviado. Falta que lo confirmen.', 'success'); done();
  };
}

function payWithCash(plan, done) {
  const m = openSheet(`<div class="sheet-h"><b>Pago en efectivo</b>${closeButton()}</div>
    <div class="bil-total"><span>Plan ${esc(plan.name)}</span><strong>${money(plan.price)}</strong></div>
    <p>Entrega <b>${money(plan.price)}</b> en persona. El pago queda en revisión hasta que confirmen que lo recibieron.</p><p class="msg" aria-live="polite"></p>
    <button type="button" class="btn" data-send>Enviar a confirmar</button>`, { sheetClass: 'bil-sheet', dialog: true });
  const button = m.querySelector('[data-send]');
  button.onclick = async () => {
    button.disabled = true;
    const { error } = await submitAppPayment(plan.id, 'cash');
    if (error) { button.disabled = false; m.querySelector('.msg').textContent = `No se pudo enviar: ${error.message}`; return; }
    m.remove(); notify('Solicitud enviada.', 'success'); done();
  };
}

/** Dibuja la pantalla dentro de `box`. */
export async function appPago(box = $('#body')) {
  const status = await appStatus();
  billing.status = status || billing.status;
  if (!status) { box.innerHTML = `<p class="card alertbox">${MIGRATION_HINT}</p>`; return; }
  const [{ data: plans = [] }, { data: payments = [] }, { data: qrs = [] }] = await Promise.all([listAppPlans(), listAppPayments(), listAppQrs()]);
  const list = availablePlans(plans || [], status.today), monthly = monthlyPrice(plans || []);
  const pending = (payments || []).find((p) => p.status === 'pending');
  const qr = currentQr(qrs || [], status.today);
  const done = async () => { await appPago(box); billingChanged(); };

  box.innerHTML = `<h2>Pago de la app</h2>${stateCard(status, (payments || []).filter((p) => p.status === 'approved'))}
    ${pending ? '<p class="card muted">Tienes un pago en revisión. Cuando se confirme podrás enviar otro.</p>'
    : list.length ? `<h2>Elige tu plan</h2><p class="muted">El mes vale ${money(monthly)}. Mientras más meses pagas, menos cuesta cada uno.</p><div class="bil-plans" role="radiogroup" aria-label="Planes">${planCards(list, monthly)}</div>
      <section class="payment-methods"><h2>Formas de pago</h2><div data-wallet></div></section>` : '<p class="card muted">No hay planes disponibles.</p>'}
    <h2>Mis pagos de la app</h2><div class="bil-list">${(payments || []).length ? payments.map((p) => paymentRow(p)).join('') : '<p class="card muted">Todavía no hay pagos.</p>'}</div>`;
  bindProofs(box);

  const wallet = box.querySelector('[data-wallet]');
  if (!wallet) return;
  const chosen = () => list.find((p) => p.id === box.querySelector('input[name=plan]:checked')?.value) || list[0];
  const paintWallet = () => {
    const plan = chosen();
    wallet.innerHTML = payWallet({ amount: money(plan.price), caption: `Plan ${esc(plan.name)}` });
    wallet.querySelector('[data-payment="qr"]').onclick = () => payWithQr(chosen(), qr, done);
    wallet.querySelector('[data-payment="cash"]').onclick = () => payWithCash(chosen(), done);
  };
  box.querySelectorAll('input[name=plan]').forEach((input) => (input.onchange = paintWallet));
  paintWallet();
}
