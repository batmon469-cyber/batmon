// Panel Súper Admin: mis QR de cobro, planes y descuentos, y el control de la app (pausar, cortar, fechas).
import { esc } from '../../core/dom.js';
import { closeButton, confirmDialog, notify } from '../../core/common.js';
import { openSheet } from '../../ui/sheet.js';
import { sw } from '../shared.js';
import { openQrEditor } from '../qr-editor.js';
import { appQrPublicUrl, createAppQr, deleteAppPlan, deleteAppQr, listAppPlans, listAppQrs, removeAppQrImages, saveAppPlan, updateAppQr, updateBilling, uploadAppQrImage } from '../../core/billing/data.js';
import { currentQr, money, monthlyPrice, planInfo, qrState } from '../../core/billing/rules.js';
import { MIGRATION_HINT, niceDate } from '../app-billing-shared.js';

/* ---------- Mis QR ---------- */
function qrBadge(qr, today, shown) {
  const { state, days } = qrState(qr, today);
  if (state === 'off') return ['off', 'Desactivado'];
  if (state === 'expired') return ['danger', 'Vencido'];
  if (state === 'soon') return ['off', `Empieza en ${days} d`];
  if (state === 'warn') return ['warn', days === 0 ? 'Vence hoy' : `Vence en ${days} d`];
  return shown ? ['', 'En uso'] : ['off', 'Vigente'];
}

export async function qrSection(box, status, done) {
  const { data: qrs, error } = await listAppQrs();
  if (error) { box.innerHTML = `<p class="card alertbox">${MIGRATION_HINT}</p>`; return; }
  const shown = currentQr(qrs, status.today);
  box.innerHTML = `<p class="muted">Es el QR con el que te pagan la app. El club ve el que está activo y dentro de fechas.</p>
    ${shown ? '' : '<p class="card alertbox">No tienes ningún QR vigente: no te pueden pagar con QR.</p>'}<button type="button" class="btn" data-add>Agregar QR</button>
    <div class="bil-list">${qrs.map((q) => { const [level, label] = qrBadge(q, status.today, q.id === shown?.id); return `<article class="card bil-qr"><img src="${appQrPublicUrl(q.image_path)}" alt="Mi QR de cobro"><div><span class="bil-tag" data-level="${level}">${label}</span><small>Del ${niceDate(q.valid_from)} al ${niceDate(q.expires_on)}</small></div>${sw(`data-qr-on="${q.id}"`, q.active, 'Activo', 'Si lo apagas, no se muestra')}<div class="bil-actions"><button type="button" class="btn sm" data-qr-edit="${q.id}">Cambiar</button><button type="button" class="btn sm ghost" data-qr-del="${q.id}">Eliminar</button></div></article>`; }).join('')}</div>`;

  const edit = (row) => openQrEditor({
    title: row ? 'Cambiar mi QR' : 'Agregar mi QR', row, preview: row ? appQrPublicUrl(row.image_path) : '', withFrom: true, hint: MIGRATION_HINT,
    upload: uploadAppQrImage, remove: removeAppQrImages,
    persist: ({ path, from, expires, animation, animationOn }) => {
      const values = { image_path: path, valid_from: from, expires_on: expires, animation, animation_on: animationOn };
      return row ? updateAppQr(row.id, values) : createAppQr(values);
    },
    done,
  });
  box.querySelector('[data-add]').onclick = () => edit(null);
  box.querySelectorAll('[data-qr-edit]').forEach((b) => (b.onclick = () => edit(qrs.find((q) => q.id === b.dataset.qrEdit))));
  box.querySelectorAll('[data-qr-on]').forEach((input) => (input.onchange = async () => {
    const { error: failed } = await updateAppQr(input.dataset.qrOn, { active: input.checked });
    if (failed) notify(failed.message); done();
  }));
  box.querySelectorAll('[data-qr-del]').forEach((b) => (b.onclick = async () => {
    const qr = qrs.find((q) => q.id === b.dataset.qrDel);
    if (!(await confirmDialog('¿Eliminar este QR? No se puede deshacer.', 'Eliminar QR'))) return;
    const { error: failed } = await deleteAppQr(qr.id);
    if (failed) { notify(failed.message); return; }
    await removeAppQrImages([qr.image_path]); done();
  }));
}

/* ---------- Planes y descuentos ---------- */
function editPlan(plan, monthly, done) {
  const m = openSheet(`<div class="sheet-h"><b>${plan ? 'Editar plan' : 'Nuevo precio'}</b>${closeButton()}</div><form class="adm-form">
    <label>Nombre<input name="name" required maxlength="40" value="${esc(plan?.name || '')}" placeholder="p. ej. 3 meses"></label>
    <div class="row"><label>Meses<input name="months" type="number" inputmode="numeric" min="1" max="60" required value="${plan?.months || 1}"></label>
    <label>Precio total (Bs)<input name="price" type="number" inputmode="decimal" min="1" step="0.01" required value="${plan ? Number(plan.price) : monthly}"></label></div>
    <p class="card" data-calc aria-live="polite"></p>
    <label>Texto que verá el club (opcional)<input name="note" maxlength="120" value="${esc(plan?.note || '')}"></label>
    ${sw('name="special"', plan ? plan.special : true, 'Precio personalizado', 'Se destaca como «Oferta para ti»')}
    <label>Disponible hasta (opcional)<input name="valid_until" type="date" value="${plan?.valid_until || ''}"></label>
    ${sw('name="active"', plan ? plan.active : true, 'Visible', 'El club puede elegirlo')}
    <button class="btn" type="submit">Guardar</button><p class="msg" aria-live="polite"></p></form>`, { sheetClass: 'bil-sheet' });
  const form = m.querySelector('form'), f = form.elements;
  const calc = () => {
    const months = Number(f.months.value) || 0, price = Number(f.price.value) || 0;
    if (!months || !price) { m.querySelector('[data-calc]').textContent = 'Pon los meses y el precio.'; return; }
    const info = planInfo({ months, price }, monthly);
    m.querySelector('[data-calc]').textContent = `${money(info.perMonth)} por mes. ${info.saving ? `Descuento: ${money(info.saving)} (−${info.percent}%).` : price > info.full ? `Es ${money(price - info.full)} más caro que pagar mes a mes.` : 'Sin descuento.'}`;
  };
  f.months.oninput = f.price.oninput = calc; calc();
  form.onsubmit = async (e) => {
    e.preventDefault();
    const { error } = await saveAppPlan({ ...(plan ? { id: plan.id } : {}), name: f.name.value.trim(), months: Number(f.months.value), price: Number(f.price.value), note: f.note.value.trim() || null, special: f.special.checked, valid_until: f.valid_until.value || null, active: f.active.checked });
    if (error) { m.querySelector('.msg').textContent = error.message; return; }
    m.remove(); notify('Plan guardado.', 'success'); done();
  };
}

export async function planSection(box, status, done) {
  const { data: plans, error } = await listAppPlans();
  if (error) { box.innerHTML = `<p class="card alertbox">${MIGRATION_HINT}</p>`; return; }
  const monthly = monthlyPrice(plans);
  box.innerHTML = `<p class="muted">El precio de referencia es el plan de 1 mes (${money(monthly)}). Los descuentos se calculan contra ese valor.</p><button type="button" class="btn" data-add>Nuevo precio o descuento</button>
    <div class="bil-list">${[...plans].sort((a, b) => a.months - b.months).map((p) => {
    const info = planInfo(p, monthly), gone = p.valid_until && p.valid_until < status.today;
    const [level, label] = !p.active ? ['off', 'Oculto'] : gone ? ['danger', 'Terminó'] : p.special ? ['warn', 'Personalizado'] : ['', 'Visible'];
    return `<article class="card bil-row"><div class="bil-row__top"><b>${esc(p.name)} · ${money(p.price)}</b><span class="bil-tag" data-level="${level}">${label}</span></div><small>${p.months} ${p.months === 1 ? 'mes' : 'meses'} · ${money(info.perMonth)} por mes${info.saving ? ` · ahorra ${money(info.saving)} (−${info.percent}%)` : ''}${p.valid_until ? ` · hasta el ${niceDate(p.valid_until)}` : ''}</small><div class="bil-actions"><button type="button" class="btn sm" data-edit="${p.id}">Editar</button><button type="button" class="btn sm ghost" data-del="${p.id}">Eliminar</button></div></article>`;
  }).join('')}</div>`;
  box.querySelector('[data-add]').onclick = () => editPlan(null, monthly, done);
  box.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => editPlan(plans.find((p) => p.id === b.dataset.edit), monthly, done)));
  box.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => {
    if (!(await confirmDialog('¿Eliminar este plan? Los pagos ya hechos se conservan.', 'Eliminar plan'))) return;
    const { error: failed } = await deleteAppPlan(b.dataset.del);
    if (failed) notify(failed.message); else done();
  }));
}

/* ---------- Control ---------- */
const MODES = [
  ['auto', 'Automático', 'Según la fecha: avisa, da los días extra y luego corta sola.'],
  ['paused', 'En pausa', 'Todos pueden ver, nadie puede anotar nada.'],
  ['blocked', 'Cortada', 'Nadie entra. El club solo ve la pantalla para pagar.'],
];

export function controlSection(box, status, done) {
  box.innerHTML = `<form class="adm-form" id="bil-control"><div class="bil-modes" role="radiogroup" aria-label="Estado de la app">${MODES.map(([key, label, hint]) => `<label><input type="radio" name="mode" value="${key}" ${status.manual === key ? 'checked' : ''}><b>${label}</b><small>${hint}</small></label>`).join('')}</div>
    <label>Fecha de vencimiento (último día pagado)<input type="date" name="paid_until" value="${status.paid_until || ''}"></label>
    <p class="muted">Déjala vacía mientras no quieras cobrar: no habrá avisos ni cortes.</p>
    <div class="row"><label>Avisar desde (días antes)<input type="number" inputmode="numeric" name="warn_days" min="1" max="60" required value="${status.warn_days}"></label>
    <label>Días extra antes del corte<input type="number" inputmode="numeric" name="grace_days" min="0" max="60" required value="${status.grace_days}"></label></div>
    <button class="btn" type="submit">Guardar</button><p class="msg" aria-live="polite"></p></form>`;
  const form = box.querySelector('form'), f = form.elements;
  form.onsubmit = async (e) => {
    e.preventDefault();
    const mode = f.mode.value, due = f.paid_until.value || null, grace = Number(f.grace_days.value);
    const cuts = mode === 'auto' && due && (Date.parse(status.today) - Date.parse(due)) / 86400000 > grace;
    const warning = mode === 'blocked' || cuts ? 'Se va a CORTAR la app: nadie del club podrá entrar.' : mode === 'paused' ? 'Se va a PAUSAR la app: nadie del club podrá anotar.' : '';
    if (warning && !(await confirmDialog(`${warning} ¿Continuar?`, 'Sí, continuar'))) return;
    const { error } = await updateBilling({ mode, paid_until: due, grace_days: grace, warn_days: Number(f.warn_days.value) });
    if (error) { box.querySelector('.msg').textContent = error.message; return; }
    notify('Guardado.', 'success'); done();
  };
}
