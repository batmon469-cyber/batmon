import { ctx } from '../../shell/state.js';
// Membresía y pagos.
import { monthStart, closeButton } from '../../core/common.js';
import { decorateBackButton } from '../../ui/back-button.js';
import { mountPaymentQr } from '../../ui/qr-pay.js';
import { openSheet } from '../../ui/sheet.js';
import { openScreen } from '../../core/router.js';
import { $ } from '../../core/dom.js';
import { createCashPayment, createQrPayment, myMemberships, uploadReceipt } from './data.js';

const STATUS = { pending: 'Pendiente', approved: 'Aprobado', rejected: 'Rechazado' };
/* ---------------- Membresía (pago por QR manual) ---------------- */
export async function renderMembership(v) {
  const { data: mems = [] } = await myMemberships(ctx.user.id);
  const cur = mems.find((m) => m.period === monthStart() && m.status !== 'rejected') || mems.find((m) => m.period === monthStart());
  const approved = mems.find((m) => m.status === 'approved');
  const membershipStart = approved ? new Date(approved.approved_at || approved.created_at || `${approved.period}T00:00:00`) : null;
  const daysLeft = membershipStart && !Number.isNaN(membershipStart.getTime()) ? Math.max(0, Math.ceil((membershipStart.getTime() + 30 * 86400000 - Date.now()) / 86400000)) : null;
  const progress = daysLeft === null ? 0 : Math.min(100, daysLeft / 30 * 100);
  const expiresOn = membershipStart ? new Date(membershipStart.getTime() + 30 * 86400000).toLocaleDateString('es-BO') : '';
  const status = cur ? `<p>Estado de este mes: <span class="pill ${cur.status}">${STATUS[cur.status]}</span></p>` : '<p class="muted">Aún no pagaste este mes.</p>';
  const canPay = !cur || cur.status === 'rejected';
  v.innerHTML = `<button class="link" id="membership-back">← Volver al perfil</button><h1>Membresía</h1><p class="muted">200 Bs / mes</p><div class="card membership-page-card" id="mem">${status}${daysLeft !== null ? `<div class="membership-full-status"><b>${daysLeft ? `Quedan ${daysLeft} días` : 'Membresía vencida'}</b><span>Vence el ${expiresOn}</span><div class="membership-progress ${daysLeft <= 3 ? 'urgent' : ''}" role="progressbar" aria-label="Días restantes de membresía" aria-valuemin="0" aria-valuemax="30" aria-valuenow="${daysLeft}"><i style="width:${progress}%"></i></div></div>` : '<p class="muted">Cuando se apruebe tu pago tendrás 30 días de membresía.</p>'}${cur?.status === 'pending' ? '<p class="muted">Recibimos tu solicitud. El administrador confirmará el pago pronto.</p>' : ''}</div>
    <section class="payment-methods"><h2>Formas de pago</h2><div class="wallet payment-wallet" aria-label="Selecciona una forma de pago">
      <div class="wallet-back"></div>
      <button class="wallet-method method-qr" type="button" data-payment="qr" aria-label="Pagar con QR"><span class="method-top"><b>QR</b><span class="method-chip qr-mark">▦</span></span><span class="method-bottom"><span class="method-label">ESCANEA Y PAGA</span><strong>Subir comprobante</strong></span></button>
      <button class="wallet-method method-credit" type="button" data-payment="card" aria-label="Pagar con tarjeta"><span class="method-top"><b>Tarjeta</b><span class="method-chip">▤</span></span><span class="method-bottom"><span class="method-label">CRÉDITO / DÉBITO</span><strong>200 Bs · Pagar</strong></span><span class="mini-mastercard"><i></i><i></i></span></button>
      <button class="wallet-method method-cash" type="button" data-payment="cash" aria-label="Solicitar pago en efectivo"><span class="method-top"><b>Efectivo</b><span class="method-chip bill-mark">Bs</span></span><span class="method-bottom"><span class="method-label">PAGO EN PERSONA</span><strong>200 Bs · Confirmar</strong></span></button>
      <div class="wallet-pocket"><svg viewBox="0 0 280 160" aria-hidden="true"><path d="M0 20C0 10 5 10 10 10c10 0 15 15 30 15h200c15 0 20-15 30-15 5 0 10 0 10 10v100c0 35-20 40-40 40H40C20 160 0 155 0 120Z" fill="#242424"/><path d="M8 22c0-6 4-6 7-6 8 0 12 13 25 13h200c13 0 17-13 25-13 3 0 7 0 7 6v98c0 30-17 32-32 32H40c-15 0-32-2-32-32Z" stroke="#a3a3a3" stroke-width="1.5" stroke-dasharray="6 4"/></svg><div class="wallet-pocket-content"><strong>200 Bs</strong><span>Membresía mensual</span><small>Elige tu forma de pago</small></div></div>
    </div></section>
    ${mems.length ? `<h2>Mis pagos</h2><div class="activity-list">${mems.map((m) => `<div class="card activity-card"><b>${m.period.slice(0, 7)} · ${m.payment_method === 'cash' ? 'Efectivo' : 'QR'}</b><span class="pill ${m.status}">${STATUS[m.status]}</span></div>`).join('')}</div>` : ''}`;
  decorateBackButton($('#membership-back',v));
  $('#membership-back',v).onclick=()=>{ if (location.hash === '#membresia') location.hash = '#perfil'; else openScreen('profile', v); };
  const blocked='Ya tienes un pago registrado este mes; no se puede enviar otro.';
  const openModal=(html)=>{const modal=openSheet(html,{className:'payment-modal',tag:'section',sheetClass:'payment-sheet',dialog:true});modal.addEventListener('click',e=>{if(e.target.closest('[data-payment-close]'))modal.remove();});return modal;};
  const showCardUnavailable=()=>{
    const modal=openModal(`<div class="sheet-h"><h2>Pago con tarjeta</h2>${closeButton('data-payment-close')}</div><p class="muted">Paga <b>200 Bs</b> de tu membresía mensual. <b>Modo demostración:</b> no se realiza ningún cobro y los datos no se guardan ni se envían.</p><div class="card-payment-layout"><div class="flip-card" aria-label="Vista previa de tarjeta"><div class="flip-card-inner"><div class="flip-card-front"><span class="credit-brand">BATMON CROWD</span><span class="credit-chip"></span><span class="credit-contactless">)))</span><b class="credit-number" data-card-number>•••• &nbsp; •••• &nbsp; •••• &nbsp; ••••</b><span class="credit-date" data-card-expiry>MM/YY</span><span class="credit-holder" data-card-holder>NOMBRE DEL TITULAR</span><span class="credit-logo"><i></i><i></i></span></div><div class="flip-card-back"><span class="credit-strip"></span><span class="credit-signature"><small>CVV</small><b data-card-cvv>•••</b></span><small>Reverso de la tarjeta</small></div></div></div><form class="card-preview-form" autocomplete="off"><label for="preview-holder">Nombre del titular</label><input id="preview-holder" type="text" maxlength="26" placeholder="NOMBRE Y APELLIDO" autocomplete="off"><label for="preview-number">Número de tarjeta</label><input id="preview-number" type="text" inputmode="numeric" maxlength="19" placeholder="0000 0000 0000 0000" autocomplete="off"><div class="card-preview-fields"><div><label for="preview-expiry">Vencimiento</label><input id="preview-expiry" type="text" inputmode="numeric" maxlength="5" placeholder="MM/AA" autocomplete="off"></div><div><label for="preview-cvv">CVV</label><input id="preview-cvv" type="password" inputmode="numeric" maxlength="4" placeholder="•••" autocomplete="off"></div></div><button class="btn" type="submit">Pagar 200 Bs</button><p class="msg" id="card-msg"></p></form></div>`);
    modal.querySelector('.payment-sheet').classList.add('card-payment-sheet');
    const form=modal.querySelector('.card-preview-form'),flip=modal.querySelector('.flip-card');
    form.onsubmit=e=>{e.preventDefault();const g=(i)=>form.querySelector(i).value.trim(),msg=form.querySelector('#card-msg');
      const num=g('#preview-number').replace(/\D/g,''),exp=g('#preview-expiry'),cvv=g('#preview-cvv');
      if(g('#preview-holder').length<3)msg.textContent='Escribe el nombre del titular.';
      else if(num.length!==16)msg.textContent='El número debe tener 16 dígitos.';
      else if(!/^(0[1-9]|1[0-2])\/\d{2}$/.test(exp))msg.textContent='Vencimiento inválido (MM/AA).';
      else if(cvv.length<3)msg.textContent='CVV inválido.';
      else{msg.textContent='✔ Datos válidos. Modo demostración: aquí se conectaría la pasarela de pago; no se cobró nada.';}};
    const setText=(selector,value,fallback)=>{modal.querySelector(selector).textContent=value||fallback;};
    form.querySelector('#preview-holder').oninput=e=>setText('[data-card-holder]',e.target.value.toUpperCase(),'NOMBRE DEL TITULAR');
    form.querySelector('#preview-number').oninput=e=>{const digits=e.target.value.replace(/\D/g,'').slice(0,16);e.target.value=digits.replace(/(\d{4})(?=\d)/g,'$1 ').trim();setText('[data-card-number]',digits?digits.replace(/(\d{4})(?=\d)/g,'$1 ').trim():'','••••  ••••  ••••  ••••');};
    form.querySelector('#preview-expiry').oninput=e=>{const digits=e.target.value.replace(/\D/g,'').slice(0,4);e.target.value=digits.replace(/^(\d{2})(\d)/,'$1/$2');setText('[data-card-expiry]',e.target.value,'MM/YY');};
    form.querySelector('#preview-cvv').onfocus=()=>flip.classList.add('is-flipped');
    form.querySelector('#preview-cvv').oninput=e=>{e.target.value=e.target.value.replace(/\D/g,'').slice(0,4);setText('[data-card-cvv]',e.target.value,'•••');flip.classList.add('is-flipped');};
    form.querySelectorAll('input:not(#preview-cvv)').forEach(input=>input.onfocus=()=>flip.classList.remove('is-flipped'));
  };
  const submitReceipt=async(modal)=>{const form=modal.querySelector('#qr-payment-form');const file=form.querySelector('input[type=file]').files[0];const msg=form.querySelector('.msg');const submit=form.querySelector('button[type=submit]');if(!file)return;if(!canPay){msg.textContent=blocked;return;}if(file.size>5*1024*1024){msg.textContent='La foto pesa más de 5 MB.';return;}submit.disabled=true;msg.textContent='Subiendo comprobante…';const path=`${ctx.user.id}/${Date.now()}-${file.name.replace(/[^\w.\-]/g,'_')}`;const up=await uploadReceipt(path, file);if(up.error){submit.disabled=false;msg.textContent='Error subiendo: '+up.error.message;return;}const ins=await createQrPayment(path);if(ins.error){submit.disabled=false;msg.textContent='Error: '+ins.error.message;return;}modal.remove();await renderMembership(v);};
  v.querySelector('[data-payment="qr"]').onclick=()=>{const modal=openModal(`<div class="sheet-h"><h2>Pago con QR</h2>${closeButton('data-payment-close')}</div><p class="muted">Escanea el código y paga <b>200 Bs</b>.</p><ol class="pay-steps"><li>Realiza el pago con tu aplicación bancaria.</li><li>Sube una foto del comprobante.</li><li>El administrador revisará tu pago.</li></ol><div data-qr-live></div><form id="qr-payment-form"><label for="receipt-file">Comprobante (foto)</label><input id="receipt-file" type="file" accept="image/*" required><button class="btn" type="submit">Enviar comprobante</button><p class="msg"></p></form>`);modal.querySelector('#qr-payment-form').onsubmit=e=>{e.preventDefault();void submitReceipt(modal);};void mountPaymentQr(modal.querySelector('[data-qr-live]'));};
  v.querySelector('[data-payment="card"]').onclick=showCardUnavailable;
  v.querySelector('[data-payment="cash"]').onclick=()=>{const modal=openModal(`<div class="sheet-h"><h2>Pago en efectivo</h2>${closeButton('data-payment-close')}</div><div class="cash-bill"><span>BATMON CROWD</span><strong>200 <small>Bs</small></strong><i>MEMBRESÍA MENSUAL</i></div><p>Se enviará una solicitud para confirmar el pago de <b>200 Bs</b> en efectivo. El administrador la marcará como aprobada después de recibirlo.</p><p class="msg" id="cash-message"></p><div class="quick-actions"><button class="btn ghost" type="button" data-payment-close>Cancelar</button><button class="btn" id="cash-confirm" type="button">Enviar a confirmar</button></div>`);modal.querySelector('#cash-confirm').onclick=async e=>{const button=e.currentTarget;if(!canPay){modal.querySelector('#cash-message').textContent=blocked;return;}button.disabled=true;modal.querySelector('#cash-message').textContent='Enviando solicitud…';const {error}=await createCashPayment();if(error){button.disabled=false;modal.querySelector('#cash-message').textContent='No se pudo enviar: '+error.message;return;}modal.remove();await renderMembership(v);};};
}
