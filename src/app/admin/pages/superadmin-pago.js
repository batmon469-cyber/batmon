// Panel Súper Admin: anotar un pago recibido, aprobar uno enviado o corregirlo, con fechas y adjuntos.
import { me } from '../state.js';
import { esc } from '../../core/dom.js';
import { closeButton, notify } from '../../core/common.js';
import { openSheet } from '../../ui/sheet.js';
import { confirmDanger } from '../../ui/billing-watch.js';
import { sw } from '../shared.js';
import { listAppPlans, removeAppReceipts, saveAppPayment, uploadAppReceipt } from '../../core/billing/data.js';
import { availablePlans, duePreview, lastUsableDay, money, periodEnd, shortDate, suggestPeriod } from '../../core/billing/rules.js';
import { UPGRADE_HINT, bindProofs, niceDate } from '../app-billing-shared.js';

const KINDS = [['plan', 'Mensualidad (plan)'], ['development', 'Desarrollo de la app'], ['other', 'Otro']];
const NAMES = { development: 'Desarrollo de la app', other: '' };
const TYPES = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
const MAX_FILES = 6;
const options = (list, chosen) => list.map(([value, label]) => `<option value="${value}" ${value === chosen ? 'selected' : ''}>${label}</option>`).join('');
const dayOf = (stamp) => new Date(Date.parse(stamp) - 4 * 3600000).toISOString().slice(0, 10); // hora de Bolivia

/** `payment` vacío = pago nuevo; pendiente = se aprueba; aprobado = se corrige. */
export async function paymentForm({ status, payments, payment, done }) {
  const { data } = await listAppPlans();
  const plans = availablePlans(data || [], status.today);
  const approved = payment?.status === 'approved';
  const kind = payment?.kind || 'plan';
  // al editar, la primera opción conserva el plan que ya tenía el pago
  const choices = [...(payment && kind === 'plan' ? [{ id: '', name: payment.plan_name, months: payment.months, price: payment.amount }] : []), ...plans];
  const paidOn = payment ? dayOf(payment.created_at) : status.today;
  let kept = [...(payment?.files || [])];
  const title = !payment ? 'Registrar pago recibido' : approved ? 'Editar pago' : 'Revisar y aprobar';

  const m = openSheet(`<div class="sheet-h"><b>${title}</b>${closeButton()}</div>
    ${payment?.proof_path ? `<button type="button" class="btn ghost" data-app-proof="${esc(payment.proof_path)}">Ver el comprobante que envió el club</button>` : ''}
    <form class="adm-form" novalidate>
    <label>Concepto<select name="kind">${options(KINDS, kind)}</select></label>
    <label data-only="plan">Plan<select name="plan">${options(choices.map((p) => [p.id, `${esc(p.name)} — ${money(p.price)}`]), choices[0]?.id)}</select></label>
    <label data-only="free">Detalle<input name="concept" maxlength="60" value="${esc(payment && kind !== 'plan' ? payment.plan_name : '')}"></label>
    <div class="row"><label>Monto (Bs)<input name="amount" type="number" inputmode="decimal" min="1" step="0.01" value="${payment ? Number(payment.amount) : choices[0] ? Number(choices[0].price) : ''}"></label>
    <label>Forma<select name="method">${options([['cash', 'Efectivo'], ['qr', 'QR']], payment?.method || 'cash')}</select></label></div>
    <label>Pagó el<input name="paid_on" type="date" max="${status.today}" value="${paidOn}"></label>
    ${sw('name="covers"', approved ? Boolean(payment.period_to) : true, 'Cubre un tiempo', 'Mueve la fecha de vencimiento')}
    <div data-period><div class="row"><label>Desde<input name="from" type="date" value="${payment?.period_from || ''}"></label>
    <label>Hasta (vence)<input name="to" type="date" value="${payment?.period_to || ''}"></label></div>
    <button type="button" class="btn sm ghost" data-auto>Calcular automático</button></div>
    <p class="card" data-preview aria-live="polite"></p>
    <div data-exact>${sw('name="exact"', false, 'Adelantar el vencimiento', 'Quita días: pone la fecha «Hasta»')}</div>
    ${status.manual !== 'auto' ? sw('name="resume"', true, 'Volver a Automático', 'La app está pausada o cortada a mano') : ''}
    <label>Adjuntar comprobantes (foto o PDF)<input name="files" type="file" multiple accept="${TYPES.join(',')}" data-no-upload-field></label>
    <ul class="bil-files" data-files></ul>
    <button class="btn" type="submit">${payment && !approved ? 'Aprobar pago' : 'Guardar'}</button><p class="msg" aria-live="polite"></p></form>`, { sheetClass: 'bil-sheet', dialog: true });
  bindProofs(m);

  const form = m.querySelector('form'), f = form.elements, msg = form.querySelector('.msg');
  // las fechas son automáticas hasta que se escriben a mano (las ya guardadas no se tocan solas)
  let typedFrom = Boolean(payment?.period_from), typedTo = Boolean(payment?.period_to);
  const plan = () => choices.find((p) => p.id === f.plan.value);
  const months = () => (f.kind.value === 'plan' ? plan()?.months : null) || 1;
  const others = payments.filter((p) => p.status === 'approved' && p.id !== payment?.id && p.period_to).map((p) => p.period_to).sort().at(-1) || null;
  const autoFrom = () => (approved && payment.period_from) || suggestPeriod(status, f.paid_on.value || status.today, months()).from;
  const values = () => {
    const covers = f.covers.checked, from = covers ? f.from.value || null : null, to = covers ? f.to.value || null : null;
    const next = duePreview({ due: status.paid_until, others, prior: payment, from, to, exact: f.exact.checked });
    return { covers, from, to, next };
  };

  function paint() {
    const isPlan = f.kind.value === 'plan';
    form.querySelector('[data-only="plan"]').hidden = !isPlan;
    form.querySelector('[data-only="free"]').hidden = isPlan;
    if (!typedFrom) f.from.value = autoFrom();
    if (!typedTo && f.from.value) f.to.value = periodEnd(f.from.value, months());
    const { covers, to, next } = values();
    form.querySelector('[data-period]').hidden = !covers;
    const due = status.paid_until;
    form.querySelector('[data-exact]').hidden = !(covers && to && due && to < due && payment?.period_to !== due);
    form.querySelector('[data-preview]').innerHTML = next
      ? `El vencimiento ${next === due ? 'sigue' : 'quedará'} en <b>${niceDate(next)}</b>. Se puede usar hasta el <b>${niceDate(lastUsableDay({ ...status, paid_until: next }))}</b>.`
      : 'No se fija ninguna fecha de vencimiento.';
  }

  function paintFiles() {
    const list = form.querySelector('[data-files]');
    list.innerHTML = kept.map((path, i) => `<li><span>Adjunto ${i + 1} (guardado)</span><button type="button" class="btn sm ghost" data-drop="${i}">Quitar</button></li>`).join('')
      + [...f.files.files].map((file) => `<li><span>${esc(file.name)} (nuevo)</span></li>`).join('');
    list.querySelectorAll('[data-drop]').forEach((b) => (b.onclick = () => { kept.splice(Number(b.dataset.drop), 1); paintFiles(); }));
  }

  f.kind.onchange = () => {
    if (f.kind.value !== 'plan' && Object.values(NAMES).includes(f.concept.value)) f.concept.value = NAMES[f.kind.value];
    f.amount.value = f.kind.value === 'plan' && plan() ? Number(plan().price) : '';
    typedTo = false; paint();
  };
  f.plan.onchange = () => { if (plan()) f.amount.value = Number(plan().price); typedTo = false; paint(); };
  f.from.onchange = () => { typedFrom = true; paint(); };
  f.to.onchange = () => { typedTo = true; paint(); };
  f.paid_on.onchange = f.covers.onchange = f.exact.onchange = paint;
  f.files.onchange = paintFiles;
  form.querySelector('[data-auto]').onclick = () => { typedFrom = typedTo = false; paint(); };
  if (kind !== 'plan') f.concept.value = payment.plan_name;
  paint(); paintFiles();

  form.onsubmit = async (e) => {
    e.preventDefault();
    const isPlan = f.kind.value === 'plan', amount = Number(f.amount.value), added = [...f.files.files];
    const name = isPlan ? plan()?.name : f.concept.value.trim();
    const { covers, from, to, next } = values();
    const wrong = !name ? (isPlan ? 'Elige un plan.' : 'Escribe el detalle.')
      : !(amount > 0) ? 'Pon el monto.'
        : !f.paid_on.value || f.paid_on.value > status.today ? 'Revisa la fecha en que pagó.'
          : covers && (!from || !to || from > to) ? 'Revisa las fechas «Desde» y «Hasta».'
            : kept.length + added.length > MAX_FILES ? `Máximo ${MAX_FILES} adjuntos.`
              : added.some((file) => !TYPES.includes(file.type)) ? 'Solo fotos (JPG, PNG, WebP) o PDF.'
                : added.some((file) => file.size > 5 * 1024 * 1024) ? 'Cada archivo debe pesar menos de 5 MB.' : '';
    if (wrong) { msg.textContent = wrong; return; }

    const resume = Boolean(f.resume?.checked), due = status.paid_until;
    const end = lastUsableDay({ ...status, paid_until: next });
    if (!payment && status.pending && !(await confirmDanger({ title: 'Hay un pago en revisión', text: 'Si es este mismo pago, apruébalo en «Por confirmar» para no contarlo dos veces.' }))) return;
    if (due && next < due && !(await confirmDanger({ title: '¿Quitar días pagados?', text: `El vencimiento pasa del ${shortDate(due)} al ${shortDate(next)}.` }))) return;
    if (next !== due && end && end < status.today && (resume || status.manual === 'auto') && !(await confirmDanger({ title: '¿Cortar la app?', text: 'Con estas fechas se corta ahora mismo para todos.' }))) return;

    const button = form.querySelector('[type=submit]');
    button.disabled = true; msg.textContent = added.length ? 'Subiendo adjuntos…' : 'Guardando…';
    const uploaded = [];
    const fail = async (error) => {
      if (uploaded.length) await removeAppReceipts(uploaded);
      button.disabled = false;
      msg.textContent = error.code === 'PGRST202' ? UPGRADE_HINT : `No se pudo guardar: ${error.message}`;
    };
    for (const [i, file] of added.entries()) {
      const path = `${me.id}/${Date.now()}-${i}-${file.name.replace(/[^\w.\-]/g, '_').slice(-80)}`;
      const up = await uploadAppReceipt(path, file);
      if (up.error) { await fail(up.error); return; }
      uploaded.push(path);
    }
    const { error } = await saveAppPayment({
      p_id: payment?.id || null, p_kind: f.kind.value, p_name: name, p_months: isPlan ? plan().months : null, p_amount: amount, p_method: f.method.value,
      p_paid_on: f.paid_on.value, p_from: from, p_to: to, p_files: [...kept, ...uploaded], p_resume: resume, p_exact: !form.querySelector('[data-exact]').hidden && f.exact.checked,
    });
    if (error) { await fail(error); return; }
    const removed = (payment?.files || []).filter((path) => !kept.includes(path));
    if (removed.length) await removeAppReceipts(removed);
    m.remove(); notify('Pago guardado.', 'success'); done();
  };
}
