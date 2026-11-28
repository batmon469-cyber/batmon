// Estado compartido del panel.
import { $ } from '../../supabase.js';

export const view = $('#view');

/** Perfil de quien administra. Solo se cambia con setMe. */
export let me = null;
export const setMe = (value) => { me = value; };
