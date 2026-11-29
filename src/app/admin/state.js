// Estado compartido del panel.
import { $ } from '../core/dom.js';

export const view = $('#view');

/** Perfil de quien administra. Solo se cambia con setMe. */
export let me = null;
export const setMe = (value) => { me = value; };

/** Alquiler de la app: estado (null sin la migración 0035) y si quien entra es el dueño. */
export const billing = { status: null, isSuper: false };
