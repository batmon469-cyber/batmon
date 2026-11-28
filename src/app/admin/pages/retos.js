// Administración → Retos.
import { supabase, $, esc } from '../../../supabase.js';
import { fold, modal } from '../shared.js';
import { closeButton, notify, confirmDialog } from '../../core/common.js';
import { routeSummary, openRoutePicker } from '../../features/running/route-picker.js';
import { me } from '../state.js';

export async function retos() {
  const { data: rows = [], error } = await supabase.from('club_challenges').select('*').order('starts_on', { ascending: false });
  const body = $('#body');
  if (error) { body.innerHTML = `<h1>Retos del club</h1><div class="card warn">No se pudieron cargar. Aplica la migración 0015 cuando esté lista: ${esc(error.message)}</div>`; return; }
  const disciplineLabel = { running: 'Running', cycling: 'Ciclismo', swimming: 'Natación', plyo: 'Pliometría', training: 'Entrenamiento' };
  body.innerHTML = `<div class="adm-head"><h1>Retos del club</h1><button class="btn sm" id="ch-new">+ Nuevo reto</button></div><p class="muted">Las clasificaciones usan sesiones y distancias reales guardadas en la app.</p>
    <h2>Retos publicados (${rows.length})</h2><div class="admin-cards">${rows.map((row) => fold(esc(row.title), `${disciplineLabel[row.discipline]} · ${row.metric === 'distance_km' ? 'Km' : 'Sesiones'} · meta ${row.goal_value} · ${row.starts_on} – ${row.ends_on}`, `${row.description ? `<p>${esc(row.description)}</p>` : ''}<div class="quick-actions"><button class="btn sm ghost" data-edit-challenge="${row.id}">Editar</button><button class="btn sm ghost" data-delete-challenge="${row.id}">Eliminar</button></div>`)).join('') || '<p class="card muted">Aún no hay retos. Pulsa “Nuevo reto” para crear el primero.</p>'}</div>`;

  function openForm(row) {
    const v = (k) => esc(row?.[k] ?? '');
    const m = modal(`<div class="sheet-h"><b>${row ? 'Editar reto' : 'Nuevo reto'}</b>${closeButton()}</div>
      <form class="admin-challenge-form adm-form" id="challenge-form"><input type="hidden" name="id" value="${v('id')}">
        <label>Título<input name="title" maxlength="100" required value="${v('title')}"></label>
        <label>Descripción<textarea name="description" maxlength="500" rows="3">${v('description')}</textarea></label>
        <div class="row"><label>Disciplina<select name="discipline">${Object.entries(disciplineLabel).map(([value, label]) => `<option value="${value}" ${row?.discipline === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
        <label>Medición<select name="metric"><option value="sessions" ${row?.metric === 'sessions' ? 'selected' : ''}>Sesiones</option><option value="distance_km" ${row?.metric === 'distance_km' ? 'selected' : ''}>Distancia (km)</option></select></label></div>
        <div class="route-field route-field--full"><span><b>Ruta</b> <small class="muted" id="ch-route-info">Sin ruta</small></span><button type="button" class="btn ghost sm" id="ch-route-btn">Marcar de dónde a dónde</button><input type="hidden" name="route_json"></div>
        <div class="row"><label>Meta<input name="goal_value" type="number" min="1" step="0.1" required value="${v('goal_value')}"></label>
        <label>Logros de recompensa<input name="reward_logros" type="number" min="0" max="5000" step="1" placeholder="50" value="${v('reward_logros')}"></label></div>
        <label>Insignia (máx. 6 caracteres)<input name="badge" maxlength="6" placeholder="400'" value="${v('badge')}"></label>
        <div class="row"><label>Inicio<input name="starts_on" type="date" required value="${v('starts_on')}"></label><label>Fin<input name="ends_on" type="date" required value="${v('ends_on')}"></label></div>
        <div class="quick-actions"><button class="btn" type="submit">${row ? 'Guardar cambios' : 'Crear reto'}</button></div><p class="msg" aria-live="polite"></p></form>`);
    const form = $('#challenge-form', m);
    form.elements.route_json.value = row?.route ? JSON.stringify(row.route) : '';
    const readRoute = () => { try { return JSON.parse(form.elements.route_json.value || 'null'); } catch { return null; } };
    const paintRoute = () => { const r = readRoute(), d = form.elements.discipline.value; $('#ch-route-info', m).textContent = r ? routeSummary(r) : d === 'running' ? 'Obligatoria en retos de running' : 'Opcional'; };
    $('#ch-route-btn', m).onclick = async () => { const d = form.elements.discipline.value, out = await openRoutePicker({ route: readRoute(), profile: d === 'cycling' ? 'bike' : 'foot', title: 'Ruta del reto', allowRemove: true }); if (!out) return; form.elements.route_json.value = out.route ? JSON.stringify(out.route) : ''; if (out.route && form.elements.metric.value === 'distance_km' && !form.elements.goal_value.value) form.elements.goal_value.value = out.route.distance_km; paintRoute(); };
    const syncMetric = () => { const d = form.elements.discipline.value, dist = form.elements.metric.querySelector('[value="distance_km"]'); if (d === 'plyo' || d === 'training') { form.elements.metric.value = 'sessions'; dist.disabled = true; } else dist.disabled = false; paintRoute(); };
    form.elements.discipline.onchange = syncMetric; syncMetric();
    form.onsubmit = async (event) => {
      event.preventDefault(); const data = new FormData(form), id = data.get('id'), start = data.get('starts_on'), end = data.get('ends_on'), metric = data.get('metric'), discipline = data.get('discipline'), msg = form.querySelector('.msg'), button = form.querySelector('[type="submit"]');
      if (end < start) { msg.textContent = 'La fecha final debe ser igual o posterior al inicio.'; return; }
      const routeObj = readRoute(); if (discipline === 'running' && !routeObj) { msg.textContent = 'En los retos de running la ruta es obligatoria: márcala de dónde a dónde.'; return; }
      if ((discipline === 'plyo' || discipline === 'training') && metric === 'distance_km') { msg.textContent = 'Pliometría y Entrenamiento solo admiten retos por sesiones.'; return; }
      button.disabled = true;
      const payload = { title: String(data.get('title')).trim(), description: String(data.get('description') || '').trim() || null, discipline, metric, goal_value: Number(data.get('goal_value')), starts_on: start, ends_on: end };
      if (routeObj || row?.route) payload.route = routeObj;
      { const r = String(data.get('reward_logros') || '').trim(), bd = String(data.get('badge') || '').trim(); if (r !== '') payload.reward_logros = Number(r); if (bd || row?.badge) payload.badge = bd || null; }
      const result = id ? await supabase.from('club_challenges').update(payload).eq('id', id) : await supabase.from('club_challenges').insert({ ...payload, created_by: me.id });
      button.disabled = false; if (result.error) { msg.textContent = `No se guardó el reto: ${result.error.message}`; return; }
      notify(id ? 'Reto actualizado.' : 'Reto creado.', 'success'); m.remove(); retos();
    };
  }

  $('#ch-new', body).onclick = () => openForm(null);
  body.querySelectorAll('[data-edit-challenge]').forEach((button) => (button.onclick = () => { const row = rows.find((item) => item.id === button.dataset.editChallenge); if (row) openForm(row); }));
  body.querySelectorAll('[data-delete-challenge]').forEach((button) => (button.onclick = async () => {
    if (!(await confirmDialog('¿Eliminar el reto? También se borrará la participación asociada.', 'Eliminar reto'))) return;
    const { error: deleteError } = await supabase.from('club_challenges').delete().eq('id', button.dataset.deleteChallenge);
    if (deleteError) notify(deleteError.message); else { notify('Reto eliminado.', 'success'); retos(); }
  }));
}
