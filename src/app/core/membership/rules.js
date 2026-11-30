// Regla de la membresía: cada pago aprobado da 30 días desde su aprobación.
// Si se renueva antes de vencer, los 30 días nuevos se suman al final de los que quedan.
export const MEMBERSHIP_DAYS = 30;
export const RENEW_DAYS = 5; // se puede volver a pagar cuando quedan estos días o menos
const DAY = 86400000;

const approvedTime = (m) => new Date(m.approved_at || m.created_at || `${m.period}T00:00:00`).getTime();

/** Estado de la membresía de una persona a partir de todos sus pagos. */
export function membershipState(rows, now = Date.now()) {
  const list = rows || [];
  let end = 0;
  list.filter((m) => m.status === 'approved').map(approvedTime).filter(Number.isFinite).sort((a, b) => a - b)
    .forEach((t) => { end = Math.max(t, end) + MEMBERSHIP_DAYS * DAY; });
  const active = end > now;
  const daysLeft = end ? Math.max(0, Math.ceil((end - now) / DAY)) : null;
  // Una solicitud olvidada hace más de 30 días ya no impide volver a pagar.
  const pending = list.some((m) => m.status === 'pending' && !(now - new Date(m.created_at).getTime() > MEMBERSHIP_DAYS * DAY));
  const latest = [...list].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0] || null;
  return { active, until: end ? new Date(end) : null, daysLeft, pending, latest, canPay: !pending && (!active || daysLeft <= RENEW_DAYS) };
}

/** Resumen para la lista de clientes del panel. */
export function membershipLabel(rows, now) {
  const s = membershipState(rows, now);
  if (s.active) return 'approved';
  if (s.pending) return 'pending';
  return s.latest?.status === 'rejected' ? 'rejected' : null;
}
