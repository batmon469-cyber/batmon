// Piezas que comparten las secciones del panel: ventanas, filas, interruptores y permisos.
import { me } from './state.js';
import { esc } from '../../supabase.js';

export const STATUS = { pending: 'Pendiente', approved: 'Aprobado', rejected: 'Rechazado' };

// Las ventanas del panel son la hoja estándar de la app.
export { openSheet as modal } from '../ui/sheet.js';

/* Fila desplegable compacta (mismo diseño que el historial de Running). */
export const fold = (title, sub, inner, attrs = '', cls = '') => `<details class="card adm-fold ${cls}" ${attrs}><summary><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</summary><div class="adm-fold__body">${inner}</div></details>`;

export const isOwner = () => me?.role === 'admin';

export const can = (key) => isOwner() || me?.staff_permissions?.[key] === true;

export const sw = (attrs, on, label, hint = '') => `<label class="adm-sw"><span><b>${esc(label)}</b>${hint ? `<small>${esc(hint)}</small>` : ''}</span><input type="checkbox" class="share-switch" ${attrs} ${on ? 'checked' : ''} aria-label="${esc(label)}"><span><i></i></span></label>`;
