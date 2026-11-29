// El administrador pone una contraseña nueva a un cliente o socio que olvidó la suya.
import { modal } from './shared.js';
import { closeButton, notify } from '../core/common.js';
import { esc, $ } from '../core/dom.js';
import { resetPassword } from './data.js';

async function errorText(error) {
  try { return (await error.context.clone().json()).error || error.message; } catch { return error.message; }
}

export function openPasswordReset(user) {
  const m = modal(`<div class="sheet-h"><b>Nueva contraseña</b>${closeButton()}</div>
    <p class="muted">${esc(user.full_name)}${user.username ? ' · @' + esc(user.username) : ''}</p>
    <form id="reset-form"><label for="reset-pass">Contraseña nueva (mínimo 8 caracteres)</label><input id="reset-pass" type="text" minlength="8" maxlength="128" autocomplete="off" autocapitalize="none" spellcheck="false" required>
    <p class="muted">Dásela en persona o por mensaje privado y pídele que la cambie en su perfil.</p><button class="btn" type="submit">Cambiar contraseña</button><p class="msg" id="reset-msg" aria-live="polite"></p></form>`);
  $('#reset-form', m).onsubmit = async (event) => {
    event.preventDefault();
    const button = $('#reset-form button', m);
    const message = $('#reset-msg', m);
    button.disabled = true;
    message.textContent = 'Guardando…';
    const { data, error } = await resetPassword(user.id, $('#reset-pass', m).value);
    if (error || !data?.ok) {
      message.textContent = error ? await errorText(error) : data?.error || 'No se pudo cambiar la contraseña.';
      button.disabled = false;
      return;
    }
    m.remove();
    notify(`Contraseña de ${user.full_name} actualizada.`, 'success');
  };
}
