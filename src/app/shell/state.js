// Estado compartido de la app: la pantalla y la sesión actual.
import { $ } from '../../supabase.js';

export const view = $('#view');

/** Usuario, perfil, permisos y módulos activos. Solo se cambia con setCtx. */
export let ctx = null;
export const setCtx = (value) => { ctx = value; };
