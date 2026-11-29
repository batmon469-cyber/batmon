// Billetera de formas de pago (QR, tarjeta y efectivo): la usan la membresía y el pago de la app.
// Tarjeta se ve pero está deshabilitada. Los botones se identifican con data-payment="qr" | "cash".

/**
 * @param o.amount  texto del monto ya formateado, p. ej. "200 Bs"
 * @param o.caption qué se paga
 */
export const payWallet = ({ amount, caption }) => `<div class="wallet payment-wallet" aria-label="Selecciona una forma de pago">
  <div class="wallet-back"></div>
  <button class="wallet-method method-qr" type="button" data-payment="qr" aria-label="Pagar con QR"><span class="method-top"><b>QR</b><span class="method-chip qr-mark">▦</span></span><span class="method-bottom"><span class="method-label">ESCANEA Y PAGA</span><strong>Subir comprobante</strong></span></button>
  <button class="wallet-method method-credit" type="button" data-payment="card" disabled aria-label="Pago con tarjeta: todavía no está habilitado"><span class="method-top"><b>Tarjeta</b><span class="method-off">No disponible</span></span><span class="method-bottom"><span class="method-label">CRÉDITO / DÉBITO</span><strong>Próximamente</strong></span><span class="mini-mastercard"><i></i><i></i></span></button>
  <button class="wallet-method method-cash" type="button" data-payment="cash" aria-label="Solicitar pago en efectivo"><span class="method-top"><b>Efectivo</b><span class="method-chip bill-mark">Bs</span></span><span class="method-bottom"><span class="method-label">PAGO EN PERSONA</span><strong>${amount} · Confirmar</strong></span></button>
  <div class="wallet-pocket"><svg viewBox="0 0 280 160" aria-hidden="true"><path d="M0 20C0 10 5 10 10 10c10 0 15 15 30 15h200c15 0 20-15 30-15 5 0 10 0 10 10v100c0 35-20 40-40 40H40C20 160 0 155 0 120Z" fill="#242424"/><path d="M8 22c0-6 4-6 7-6 8 0 12 13 25 13h200c13 0 17-13 25-13 3 0 7 0 7 6v98c0 30-17 32-32 32H40c-15 0-32-2-32-32Z" stroke="#a3a3a3" stroke-width="1.5" stroke-dasharray="6 4"/></svg><div class="wallet-pocket-content"><strong>${amount}</strong><span>${caption}</span><small>Elige tu forma de pago</small></div></div>
</div>`;
