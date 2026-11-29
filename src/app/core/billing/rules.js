// Reglas del alquiler de la app (sin pantalla ni base de datos): vencimientos, avisos, planes y resumen de cobros.
// Las fechas son 'AAAA-MM-DD'. El bloqueo de verdad lo aplica la base de datos (migraciones 0035 y 0036).

const DAY = 86400000;
const HOUR = 3600000;
export const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);

const latest = (...dates) => dates.filter(Boolean).sort().at(-1) || null;
export const shortDate = (iso) => iso.slice(0, 10).split('-').reverse().join('/');
export const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
/** Igual que la base de datos: 31 de enero + 1 mes = último día de febrero. */
export function addMonths(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}

/** Último día en que se puede usar la app (vencimiento + días extra, o la prórroga). null = no se cobra. */
export const lastUsableDay = ({ paid_until: due, grace_days: grace = 10, extended_until: extended }) => (due ? latest(addDays(due, grace), extended) : null);

export const periodEnd = (from, months) => addDays(addMonths(from, months), -1);

/** Fechas automáticas de un pago: sigue desde el vencimiento; si ya estaba cortada, empieza el día que pagó. */
export function suggestPeriod(status, paidOn, months) {
  const limit = lastUsableDay(status);
  const from = !limit || limit < paidOn ? paidOn : addDays(status.paid_until, 1);
  return { from, to: periodEnd(from, months) };
}

/**
 * Vencimiento que quedará al guardar un pago (la misma regla que `save_app_payment`).
 * `others` = hasta cuándo cubren los demás pagos aprobados; `prior` = el pago antes de editarlo.
 */
export function duePreview({ due, others, prior, from, to, exact }) {
  const changed = !prior || prior.status === 'pending' || (prior.period_from || null) !== (from || null) || (prior.period_to || null) !== (to || null);
  if (!changed) return due || null;
  const covered = latest(others, to);
  if (prior?.period_to && prior.period_to === due) return covered || due;
  if (to) return exact ? covered : latest(due, to);
  return due || null;
}

/** Cambio del panel Control que merece preguntar antes de guardar. null = sin riesgo. */
export function controlRisk(status, changes) {
  const after = { ...status, ...changes };
  if (after.extended_until && after.paid_until && after.extended_until <= after.paid_until) after.extended_until = null;
  const { paid_until: due, today } = status;
  const paid = due && due >= today ? `El club TIENE PAGADO hasta el ${shortDate(due)}. ` : '';
  if (after.manual === 'blocked' && status.manual !== 'blocked') return { title: '¿Cortar la app?', text: `${paid}Nadie del club podrá entrar.` };
  if (after.manual === 'paused' && status.manual !== 'paused') return { title: '¿Pausar la app?', text: `${paid}Nadie del club podrá anotar nada.` };
  if (after.manual !== 'auto') return null;
  const end = lastUsableDay(after), before = lastUsableDay(status);
  if (end && end < today) return { title: '¿Cortar la app?', text: `${paid}Con estas fechas se corta ahora mismo para todos.` };
  if (end && before && end < before) return { title: '¿Quitar días?', text: `${paid}El último día de uso pasaría del ${shortDate(before)} al ${shortDate(end)}.` };
  return null;
}

export const money = (n) => `${Math.round(Number(n) * 100) / 100}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' Bs';

/** Precio por mes, ahorro frente al precio de un mes y porcentaje de descuento. */
export function planInfo(plan, monthly) {
  const months = Number(plan.months), price = Number(plan.price), full = monthly * months;
  const saving = Math.max(0, full - price);
  return { perMonth: Math.round(price / months), saving, percent: full ? Math.round((saving / full) * 100) : 0, full };
}

/** El precio de referencia es el del plan normal de 1 mes (200 Bs si no existe). */
export const monthlyPrice = (plans) => Number(plans.find((p) => p.months === 1 && !p.special && p.active !== false)?.price) || 200;

/** Planes que el club puede elegir hoy, las ofertas especiales primero. */
export const availablePlans = (plans, today) => plans
  .filter((p) => p.active && (!p.valid_until || p.valid_until >= today))
  .sort((a, b) => Number(Boolean(b.special)) - Number(Boolean(a.special)) || a.months - b.months || a.price - b.price);

/**
 * Situación del alquiler.
 * ok · warn (amarillo, faltan pocos días) · due (rojo, vence hoy) · grace (rojo, vencido con días extra) · cut (cortada)
 * `paused` y `blocked` son los modos que pone el dueño a mano.
 */
export function billingStage(status) {
  if (!status) return { stage: 'ok', daysLeft: null, graceLeft: null };
  const { paid_until: due, today, warn_days: warn = 7, grace_days: grace = 10, manual } = status;
  const daysLeft = due && today ? daysBetween(today, due) : null;
  const normal = daysLeft === null ? null : grace + daysLeft; // días que quedan antes del corte
  const extra = daysLeft !== null && status.extended_until ? daysBetween(today, status.extended_until) : null; // prórroga
  const extendedUntil = extra !== null && extra >= 0 && extra > normal ? status.extended_until : null;
  const graceLeft = extendedUntil ? extra : normal;
  let stage = 'ok';
  if (daysLeft !== null) {
    if (graceLeft < 0) stage = 'cut';
    else if (daysLeft < 0) stage = 'grace';
    else if (daysLeft === 0) stage = 'due';
    else if (daysLeft <= warn) stage = 'warn';
  }
  if (manual === 'blocked') stage = 'blocked';
  else if (manual === 'paused') stage = 'paused';
  return { stage, daysLeft, graceLeft, extendedUntil };
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** Aviso de pago para quien gestiona los pagos del club. null = no hay nada que avisar. */
export function billingAlert(status) {
  const { stage, daysLeft, graceLeft, extendedUntil } = billingStage(status);
  if (stage === 'ok') return null;
  if (status.pending) return { level: 'warn', stage, title: 'Pago en revisión', text: 'Recibimos tu pago de la app. Falta que lo confirmen.', every: 24 * HOUR, quiet: true };
  if (stage === 'warn') return { level: 'warn', stage, title: `La app vence en ${plural(daysLeft, 'día', 'días')}`, text: 'Renueva a tiempo para que nadie del club se quede sin entrar.', every: (daysLeft <= 3 ? 8 : 24) * HOUR };
  if (stage === 'due') return { level: 'danger', stage, title: 'La app vence hoy', text: `No has pagado. Tienes ${plural(graceLeft, 'día', 'días')} más antes de que se corte para todos.`, every: 3 * HOUR };
  if (stage === 'grace' && extendedUntil) {
    return { level: 'danger', stage, title: 'Tienes plazo extra', text: `Venció hace ${plural(-daysLeft, 'día', 'días')}. Puedes usar la app hasta el ${shortDate(extendedUntil)}; después se corta para todos.`, every: (graceLeft <= 1 ? 1 : 24) * HOUR };
  }
  if (stage === 'grace') {
    const left = graceLeft === 0 ? 'Hoy es el último día: mañana se corta para todos.' : `En ${plural(graceLeft + 1, 'día', 'días')} se corta para todos.`;
    return { level: 'danger', stage, title: 'No has pagado la app', text: `Venció hace ${plural(-daysLeft, 'día', 'días')}. ${left}`, every: HOUR };
  }
  if (stage === 'paused') return { level: 'danger', stage, title: 'La app está en pausa', text: 'Nadie del club puede anotar hasta que se regularice el pago.', every: HOUR };
  return { level: 'danger', stage, title: 'La app está cortada', text: 'Nadie del club puede entrar hasta que se confirme el pago.', every: HOUR };
}

/** Estado de un QR: missing · off · soon (por empezar) · ok · warn (vence en ≤ 7 días) · expired. */
export function qrState(qr, today, warnDays = 7) {
  if (!qr) return { state: 'missing', days: null };
  if (qr.active === false) return { state: 'off', days: null };
  if (qr.valid_from && qr.valid_from > today) return { state: 'soon', days: daysBetween(today, qr.valid_from) };
  if (!qr.expires_on) return { state: 'ok', days: null };
  const days = daysBetween(today, qr.expires_on);
  return { state: days < 0 ? 'expired' : days <= warnDays ? 'warn' : 'ok', days };
}

/** El QR del dueño que se muestra hoy: activo, ya empezado, sin vencer; si hay varios, el que más dura. */
export const currentQr = (qrs, today) => qrs
  .filter((q) => ['ok', 'warn'].includes(qrState(q, today).state))
  .sort((a, b) => String(b.expires_on).localeCompare(String(a.expires_on)))[0] || null;

/** Aviso de QR por vencer. `state` viene de qrState; `whose` completa la frase. */
export function qrAlert({ state, days }, whose) {
  if (state === 'warn') return { level: days <= 2 ? 'danger' : 'warn', title: days === 0 ? `${whose} vence hoy` : `${whose} vence en ${plural(days, 'día', 'días')}`, text: 'Cámbialo antes para que se pueda seguir pagando.', every: (days <= 2 ? 6 : 24) * HOUR };
  if (state === 'expired') return { level: 'danger', title: `${whose} ya no es válido`, text: 'Venció: nadie puede pagar con QR hasta que subas uno nuevo.', every: 6 * HOUR };
  return null;
}

const localDay = (stamp) => new Date(Date.parse(stamp) - 4 * HOUR).toISOString().slice(0, 10); // hora de Bolivia
const average = (list) => (list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : 0);
const countBy = (list, key) => Object.entries(list.reduce((acc, item) => ({ ...acc, [key(item)]: (acc[key(item)] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);

/** Resumen de cobros para el panel del dueño. */
export function paymentStats(payments, today) {
  const paid = payments.filter((p) => p.status === 'approved');
  const sum = (list) => list.reduce((a, p) => a + Number(p.amount), 0);
  // días respecto al vencimiento que había al enviar el pago: positivo = tarde, negativo = antes
  const plans = paid.filter((p) => (p.kind || 'plan') === 'plan'); // «Desarrollo» y otros no cuentan como mensualidad
  const timing = plans.filter((p) => p.due_before).map((p) => daysBetween(p.due_before, localDay(p.created_at)));
  const late = timing.filter((d) => d > 0), early = timing.filter((d) => d <= 0).map((d) => -d);
  const byMonth = [];
  const [year, month] = today.split('-').map(Number);
  for (let back = 5; back >= 0; back--) {
    const key = new Date(Date.UTC(year, month - 1 - back, 1)).toISOString().slice(0, 7);
    byMonth.push({ key, total: sum(paid.filter((p) => localDay(p.created_at).startsWith(key))) });
  }
  const pending = payments.filter((p) => p.status === 'pending');
  const newestOf = (list) => [...list].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0] || null;
  return {
    total: sum(paid), year: sum(paid.filter((p) => localDay(p.created_at).startsWith(String(year)))),
    count: paid.length, months: plans.reduce((a, p) => a + (p.months || 0), 0), extra: sum(paid) - sum(plans),
    pending: pending.length, pendingAmount: sum(pending), rejected: payments.filter((p) => p.status === 'rejected').length,
    lateCount: late.length, lateAverage: average(late), lateMax: late.length ? Math.max(...late) : 0,
    onTimeCount: early.length, earlyAverage: average(early),
    plans: countBy(plans, (p) => p.plan_name), methods: countBy(paid, (p) => p.method),
    last: newestOf(paid), lastPlan: newestOf(plans), byMonth,
  };
}
