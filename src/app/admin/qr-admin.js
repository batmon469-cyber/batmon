// Administración → Pagos: tarjeta del QR de la membresía (el editor está en qr-editor.js).
import { loadPaymentQr, qrExpired, qrDate, qrUrl, QR_ANIMS } from '../ui/qr-pay.js';
import { today } from '../core/common.js';
import { qrState } from '../core/billing/rules.js';
import { esc } from '../core/dom.js';
import { openQrEditor } from './qr-editor.js';
import { billingChanged } from '../ui/billing-watch.js';
import { removeQrImages, savePaymentQr, uploadQrImage } from './data.js';

const HINT = 'Falta aplicar la migración 0034 en Supabase.';

/** Tarjeta resumen al inicio de Pagos. */
export async function mountQrAdmin(box) {
  const { row, error } = await loadPaymentQr();
  if (!box.isConnected) return;
  const { state, days } = qrState(row, today());
  const soon = state === 'warn' ? ` (${days === 0 ? 'hoy' : `en ${days} ${days === 1 ? 'día' : 'días'}`})` : '';
  const text = !row?.expires_on ? 'Sin fecha de vencimiento' : qrExpired(row) ? `Venció el ${qrDate(row.expires_on)}` : `Vence el ${qrDate(row.expires_on)}${soon}`;
  box.innerHTML = `<article class="card qr-admin"><img src="${qrUrl(row?.image_path)}" alt="QR de pago actual"><div><b>QR de pago</b><small class="${state === 'expired' ? 'is-bad' : state === 'warn' ? 'is-warn' : ''}">${error ? HINT : text}</small>${row ? `<small>Animación ${row.animation_on ? `activada: ${esc(QR_ANIMS.find(([k]) => k === row.animation)?.[1] || '')}` : 'desactivada'}</small>` : ''}</div><button type="button" class="btn sm" data-qr-edit>Cambiar QR</button></article>`;
  box.querySelector('[data-qr-edit]').onclick = () => openQrEditor({
    row, preview: qrUrl(row?.image_path), hint: HINT, upload: uploadQrImage, remove: removeQrImages,
    persist: ({ path, expires, animation, animationOn }) => savePaymentQr(expires, animation, animationOn, path),
    done: () => { void mountQrAdmin(box); billingChanged(); },
  });
}
