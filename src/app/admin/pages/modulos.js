// Administración → Módulos y apariencia.
import { supabase, $ } from '../../../supabase.js';
import { sw } from '../shared.js';
import { me } from '../state.js';
import { notify } from '../../core/common.js';

/* ------------------------------- Módulos ------------------------------- */
const MODULES = [['running', 'Running'], ['cycling', 'Ciclismo'], ['swimming', 'Natación'], ['plyo', 'Pliometría'], ['training', 'Entrenamiento']];

export async function modulos() {
  const [{ data: globalRows = [], error: globalError }, { data: appearance }] = await Promise.all([
    supabase.from('app_modules').select('module_key,enabled'), supabase.from('site_settings').select('theme_policy').eq('id', true).maybeSingle(),
  ]);
  if (globalError) { $('#body').innerHTML = '<h2>Módulos</h2><p class="msg">Aplica la migración 0004 para configurar módulos.</p>'; return; }
  const globals = Object.fromEntries(globalRows.map((r) => [r.module_key, r.enabled]));
  $('#body').innerHTML = `<h1>Módulos y apariencia</h1><p class="muted">Ajustes generales del club. Los módulos de cada cliente se configuran dentro de su ficha, en Clientes.</p>
    <h2>Tema para todo el club</h2><label for="theme-policy">Apariencia</label><select id="theme-policy"><option value="choice" ${appearance?.theme_policy === 'choice' ? 'selected' : ''}>Cada socio puede elegir</option><option value="dark" ${appearance?.theme_policy === 'dark' ? 'selected' : ''}>Forzar modo oscuro</option><option value="light" ${appearance?.theme_policy === 'light' ? 'selected' : ''}>Forzar modo claro</option></select><p class="muted">Los fondos de textura se aplicarán en ambos modos.</p>
    <h2>Disponibilidad general</h2><div class="module-settings">${MODULES.map(([key, title]) => sw(`data-global="${key}"`, globals[key] !== false, title, 'Para todos los clientes')).join('')}</div>`;
  $('#theme-policy').onchange = async (e) => { const { error } = await supabase.from('site_settings').upsert({ id: true, theme_policy: e.target.value, updated_by: me.id, updated_at: new Date().toISOString() }, { onConflict: 'id' }); if (error) notify(error.message); };
  $('#body').querySelectorAll('[data-global]').forEach((input) => (input.onchange = async () => { const { error } = await supabase.from('app_modules').upsert({ module_key: input.dataset.global, enabled: input.checked, updated_by: me.id, updated_at: new Date().toISOString() }, { onConflict: 'module_key' }); if (error) { input.checked = !input.checked; notify(error.message); } }));
}
