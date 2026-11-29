// Administración: visor a pantalla completa de un comprobante de pago.
import { closeButton } from '../core/common.js';

export function openProof(url) {
  const overlay = document.createElement('div'); overlay.className = 'proof-v2';
  overlay.innerHTML = `<div class="proof-v2__bar">${closeButton()}<a class="btn sm ghost" href="${url}" target="_blank" rel="noopener">Abrir en pestaña</a></div><div class="proof-v2__stage">${/\.pdf(\?|$)/i.test(url) ? '<p>Es un PDF: ábrelo con «Abrir en pestaña».</p>' : `<img src="${url}" alt="Comprobante de pago">`}</div>`;
  overlay.onclick = (e) => { if (e.target === overlay || e.target.classList.contains('proof-v2__stage') || e.target.closest('[data-close]')) overlay.remove(); };
  document.body.append(overlay);
}
