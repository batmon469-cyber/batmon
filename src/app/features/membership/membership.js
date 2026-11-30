import { ctx } from '../../shell/state.js';
// Membresía y pagos.
import { closeButton } from '../../core/common.js';
import { MEMBERSHIP_DAYS, MEMBERSHIP_PRICE_BS, RENEW_DAYS, membershipState } from '../../core/membership/rules.js';
import { decorateBackButton } from '../../ui/back-button.js';
import { mountPaymentQr } from '../../ui/qr-pay.js';
import { openSheet } from '../../ui/sheet.js';
import { payWallet } from '../../ui/pay-wallet.js';
import { openScreen } from '../../core/router.js';
import { $ } from '../../core/dom.js';
import { createCashPayment, createQrPayment, myMemberships, uploadReceipt } from './data.js';

const PRICE = `${MEMBERSHIP_PRICE_BS} Bs`;
const STATUS = { pending: 'Pendiente', approved: 'Aprobado', rejected: 'Rechazado' };
/* ---------------- Membresía (pago por QR manual) ---------------- */
export async function renderMembership(v) {
  const { data, error: loadError } = await myMemberships(ctx.user.id);
  if (loadError) { v.innerHTML = '<h1>Membresía</h1><div class="card warn">No se pudo consultar tu membresía. Revisa tu conexión y vuelve a intentarlo.</div>'; return; }
  const mems = data || [];
  const { daysLeft, until, pending, latest, canPay } = membershipState(mems);
  const progress = daysLeft === null ? 0 : Math.min(100, daysLeft / MEMBERSHIP_DAYS * 100);
  const expiresOn = until ? until.toLocaleDateString('es-BO') : '';
  const status = latest ? `<p>Estado de tu último pago: <span class="pill ${latest.status}">${STATUS[latest.status]}</span></p>` : '<p class="muted">Aún no registraste ningún pago.</p>';
  v.innerHTML = `<button class="link" id="membership-back">← Volver al perfil</button><h1>Membresía</h1><p class="muted">${PRICE} / mes</p><div class="card membership-page-card" id="mem">${status}${daysLeft !== null ? `<div class="membership-full-status"><b>${daysLeft ? `Quedan ${daysLeft} días` : 'Membresía vencida'}</b><span>Vence el ${expiresOn}</span><div class="membership-progress ${daysLeft <= 3 ? 'urgent' : ''}" role="progressbar" aria-label="Días restantes de membresía" aria-valuemin="0" aria-valuemax="${MEMBERSHIP_DAYS}" aria-valuenow="${Math.min(daysLeft, MEMBERSHIP_DAYS)}"><i style="width:${progress}%"></i></div></div>` : '<p class="muted">Cuando se apruebe tu pago tendrás 30 días de membresía.</p>'}${pending ? '<p class="muted">Recibimos tu solicitud. El administrador confirmará el pago pronto.</p>' : ''}</div>
    <section class="payment-methods"><h2>Formas de pago</h2>${payWallet({ amount: PRICE, caption: 'Membresía mensual' })}</section>
    ${mems.length ? `<h2>Mis pagos</h2><div class="activity-list">${mems.map((m) => `<div class="card activity-card"><b>${m.period.slice(0, 7)} · ${m.payment_method === 'cash' ? 'Efectivo' : 'QR'}</b><span class="pill ${m.status}">${STATUS[m.status]}</span></div>`).join('')}</div>` : ''}`;
  decorateBackButton($('#membership-back',v));
  $('#membership-back',v).onclick=()=>{ if (location.hash === '#membresia') location.hash = '#perfil'; else openScreen('profile', v); };
  const blocked=pending?'Ya tienes un pago esperando aprobación; no se puede enviar otro.':`Tu membresía sigue activa. Podrás renovarla cuando falten ${RENEW_DAYS} días o menos.`;
  const openModal=(html)=>{const modal=openSheet(html,{className:'payment-modal',tag:'section',sheetClass:'payment-sheet',dialog:true});modal.addEventListener('click',e=>{if(e.target.closest('[data-payment-close]'))modal.remove();});return modal;};
  const submitReceipt=async(modal)=>{const form=modal.querySelector('#qr-payment-form');const file=form.querySelector('input[type=file]').files[0];const msg=form.querySelector('.msg');const submit=form.querySelector('button[type=submit]');if(!file)return;if(!canPay){msg.textContent=blocked;return;}if(file.size>5*1024*1024){msg.textContent='La foto pesa más de 5 MB.';return;}submit.disabled=true;msg.textContent='Subiendo comprobante…';const path=`${ctx.user.id}/${Date.now()}-${file.name.replace(/[^\w.\-]/g,'_')}`;const up=await uploadReceipt(path, file);if(up.error){submit.disabled=false;msg.textContent='Error subiendo: '+up.error.message;return;}const ins=await createQrPayment(path);if(ins.error){submit.disabled=false;msg.textContent='Error: '+ins.error.message;return;}modal.remove();await renderMembership(v);};
  v.querySelector('[data-payment="qr"]').onclick=()=>{const modal=openModal(`<div class="sheet-h"><h2>Pago con QR</h2>${closeButton('data-payment-close')}</div><p class="muted">Escanea el código y paga <b>${PRICE}</b>.</p><ol class="pay-steps"><li>Realiza el pago con tu aplicación bancaria.</li><li>Sube una foto del comprobante.</li><li>El administrador revisará tu pago.</li></ol><div data-qr-live></div><form id="qr-payment-form"><label for="receipt-file">Comprobante (foto)</label><input id="receipt-file" type="file" accept="image/*" required><button class="btn" type="submit" disabled>Enviar comprobante</button><p class="msg"></p></form>`);modal.querySelector('#qr-payment-form').onsubmit=e=>{e.preventDefault();void submitReceipt(modal);};void mountPaymentQr(modal.querySelector('[data-qr-live]')).then((valid)=>{modal.querySelector('#qr-payment-form button[type=submit]').disabled=!valid;});};
  v.querySelector('[data-payment="cash"]').onclick=()=>{const modal=openModal(`<div class="sheet-h"><h2>Pago en efectivo</h2>${closeButton('data-payment-close')}</div><div class="cash-bill"><span>BATMON CROWD</span><strong>${MEMBERSHIP_PRICE_BS} <small>Bs</small></strong><i>MEMBRESÍA MENSUAL</i></div><p>Se enviará una solicitud para confirmar el pago de <b>${PRICE}</b> en efectivo. El administrador la marcará como aprobada después de recibirlo.</p><p class="msg" id="cash-message"></p><div class="quick-actions"><button class="btn ghost" type="button" data-payment-close>Cancelar</button><button class="btn" id="cash-confirm" type="button">Enviar a confirmar</button></div>`);modal.querySelector('#cash-confirm').onclick=async e=>{const button=e.currentTarget;if(!canPay){modal.querySelector('#cash-message').textContent=blocked;return;}button.disabled=true;modal.querySelector('#cash-message').textContent='Enviando solicitud…';const {error}=await createCashPayment();if(error){button.disabled=false;modal.querySelector('#cash-message').textContent='No se pudo enviar: '+error.message;return;}modal.remove();await renderMembership(v);};};
}
