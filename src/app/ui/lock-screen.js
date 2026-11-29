// Pantalla cuando la app está cortada por falta de pago.
import './billing.css';

/**
 * @param o.manager   puede pagar: se le ofrece el botón
 * @param o.onPay     abre el pago de la app
 * @param o.onSignOut cierra la sesión
 */
export function showLockScreen(view, { manager, onPay, onSignOut }) {
  view.innerHTML = `<section class="bil-lock"><span class="bil-tag" data-level="danger">Servicio cortado</span><h1>App no disponible</h1>
    <p class="muted">${manager ? 'El pago de la app está vencido. Nadie del club puede entrar hasta que se confirme el pago.' : 'La app del club está suspendida por ahora. Avisa al administrador.'}</p>
    ${manager ? '<button type="button" class="btn" data-lock-pay>Pagar la app</button>' : ''}<button type="button" class="btn ghost" data-lock-out>Cerrar sesión</button></section>`;
  const pay = view.querySelector('[data-lock-pay]');
  if (pay) pay.onclick = onPay;
  view.querySelector('[data-lock-out]').onclick = onSignOut;
}
