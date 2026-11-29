// Administración: piezas comunes del pago de la app (las usan el club y el dueño).
import { esc } from '../core/dom.js';
import { money } from '../core/billing/rules.js';
import { signedAppReceipt } from '../core/billing/data.js';
import { openProof } from './proof.js';
import { notify } from '../core/common.js';

export const MIGRATION_HINT = 'Falta aplicar la migración 0035 en Supabase.';
export const APP_METHOD = { qr: 'QR', cash: 'Efectivo' };
const STATE = { pending: ['warn', 'En revisión'], approved: ['', 'Aprobado'], rejected: ['danger', 'Rechazado'] };

export const niceDate = (iso) => (iso ? new Date(`${String(iso).slice(0, 10)}T12:00:00`).toLocaleDateString('es-BO', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
export const when = (stamp) => new Date(stamp).toLocaleDateString('es-BO', { day: 'numeric', month: 'short', year: 'numeric' });

/** Fila de un pago de la app. `actions` es HTML extra (aprobar, borrar…). */
export function paymentRow(p, actions = '') {
  const [level, label] = STATE[p.status] || ['', p.status];
  const buttons = `${p.proof_path ? `<button type="button" class="btn sm ghost" data-app-proof="${esc(p.proof_path)}">Ver comprobante</button>` : ''}${actions}`;
  return `<article class="card bil-row"><div class="bil-row__top"><b>${money(p.amount)} · ${esc(p.plan_name)}</b><span class="bil-tag" data-level="${level}">${label}</span></div>
    <small>Enviado el ${when(p.created_at)} · ${APP_METHOD[p.method] || esc(p.method)}${p.payer_name ? ` · ${esc(p.payer_name)}` : ''}${p.period_to ? `<br>Cubre del ${niceDate(p.period_from)} al ${niceDate(p.period_to)}` : ''}</small>
    ${buttons ? `<div class="bil-actions">${buttons}</div>` : ''}</article>`;
}

export function bindProofs(root) {
  root.querySelectorAll('[data-app-proof]').forEach((b) => (b.onclick = async () => {
    const { data, error } = await signedAppReceipt(b.dataset.appProof);
    if (error) notify('No se pudo abrir el comprobante.'); else openProof(data.signedUrl);
  }));
}
