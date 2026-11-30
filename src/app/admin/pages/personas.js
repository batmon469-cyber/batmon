// Administración → Clientes y Socios.
import { STATUS, isOwner, sw, fold, modal } from '../shared.js';
import { fmt, notify, confirmDialog, closeButton, DISC, RUN_TYPE, paceStr } from '../../core/common.js';
import { signedProofs, payCard, bindPayCards } from './pagos.js';
import { me } from '../state.js';
import { esc, $ } from '../../core/dom.js';
import { deleteActivity, deleteUser, deleteWorkout, listMemberships, listUserFiles, memberOverview, removeFiles, saveUserModule, setAccess, setRole as dbSetRole, setStaffPermissions, userActivities, userMemberships, userWorkouts } from '../data.js';
import { openPasswordReset } from '../password-reset.js';
import { membershipLabel } from '../../core/membership/rules.js';
import { appModules, userModules } from '../../core/settings/data.js';

/* ------------------------- Clientes, socios y fichas ------------------------- */
const PERMS = [['pagos', 'Pagos'], ['clientes', 'Clientes'], ['modulos', 'Módulos y apariencia'], ['ejercicios', 'Ejercicios'], ['eventos', 'Eventos'], ['retos', 'Retos']];

const ROLE_LABEL = { member: 'Cliente', socio: 'Socio', admin: 'Administrador' };

const MIGRATION_HINT = '¿Aplicaste la migración 0031?';
const CLEANUP_HINT = 'Borrado, pero no se pudo quitar del Club o borrar sus fotos. ¿Aplicaste la migración 0038?';

const clientCard = (u) => `<details class="card adm-fold cl-acc" data-q="${esc(((u.full_name || '') + ' ' + (u.username || '') + ' ' + (u.email || '')).toLowerCase())}"><summary><b>${esc(u.full_name)}</b><small>${u.username ? '@' + esc(u.username) + ' · ' : ''}${u.membership ? STATUS[u.membership] : 'Sin pago'}${u.access_override ? ' · Acceso sin pago' : ''}</small></summary><div class="adm-fold__body"><span class="muted">${esc(u.email)}</span><span>${fmt(u.total_km)} km · ${u.plyo_sessions} sesiones · Última actividad: ${u.last_activity || '—'}</span>${u.access_override ? `<span><b>Acceso sin pago${u.access_until ? ' hasta ' + u.access_until : ''}</b></span>` : ''}<button class="btn sm" data-d="${u.id}">Editar perfil</button></div></details>`;

export async function clientes() {
  const [{ data, error }, { data: mems, error: memError }] = await Promise.all([memberOverview(), listMemberships()]);
  if (error || memError) { $('#body').innerHTML = `<p class="msg">${esc((error || memError).message)}<br>${MIGRATION_HINT}</p>`; return; }
  // El estado se calcula aquí con la regla de 30 días (la base de datos solo mira el mes calendario).
  const list = data.filter((u) => u.role === 'member').map((u) => ({ ...u, membership: membershipLabel(mems.filter((m) => m.user_id === u.id)) }));
  const FILTERS = [['', 'Todos', () => true], ['approved', 'Pagaron', (u) => u.membership === 'approved'], ['pending', 'Por aprobar', (u) => u.membership === 'pending'], ['none', 'Sin pago', (u) => !u.membership || u.membership === 'rejected'], ['free', 'Acceso sin pago', (u) => !!u.access_override]];
  const SORTS = { name: ['Nombre (A–Z)', (a, b) => (a.full_name || '').localeCompare(b.full_name || '')], new: ['Más recientes', (a, b) => String(b.created_at).localeCompare(String(a.created_at))], act: ['Última actividad', (a, b) => String(b.last_activity || '').localeCompare(String(a.last_activity || ''))], km: ['Más kilómetros', (a, b) => (b.total_km || 0) - (a.total_km || 0)] };
  $('#body').innerHTML = `<h2>Clientes (<span id="cl-count">${list.length}</span>)</h2>
    <label class="sr-only" for="member-search">Buscar cliente</label><input id="member-search" type="search" placeholder="Buscar por nombre, usuario o correo…">
    <div class="adm-chips" id="cl-chips">${FILTERS.map(([k, t, fn], i) => `<button data-f="${k}" class="${i ? '' : 'on'}">${t}<small>${list.filter(fn).length}</small></button>`).join('')}</div>
    <div class="adm-filters"><select id="cl-sort" aria-label="Ordenar">${Object.entries(SORTS).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select></div>
    <div class="admin-cards" id="member-cards"></div>`;
  let f = '';
  const paint = () => {
    const q = $('#member-search').value.trim().toLowerCase(), fn = FILTERS.find((x) => x[0] === f)[2], sorted = list.filter((u) => fn(u) && (`${u.full_name || ''} ${u.username || ''} ${u.email || ''}`.toLowerCase().includes(q))).sort(SORTS[$('#cl-sort').value][1]);
    $('#cl-count').textContent = sorted.length;
    $('#member-cards').innerHTML = sorted.map(clientCard).join('') || '<p class="card muted">Ningún cliente coincide.</p>';
    $('#member-cards').querySelectorAll('[data-d]').forEach((b) => (b.onclick = () => detalle(list.find((u) => u.id === b.dataset.d))));
  };
  $('#member-search').oninput = paint; $('#cl-sort').onchange = paint;
  $('#cl-chips').querySelectorAll('button').forEach((c) => (c.onclick = () => { f = c.dataset.f; $('#cl-chips').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === c)); paint(); }));
  paint();
}

export async function socios() {
  if (!isOwner()) { $('#body').innerHTML = '<p class="card muted">Solo el administrador puede gestionar a los socios.</p>'; return; }
  const { data = [], error } = await memberOverview();
  if (error) { $('#body').innerHTML = `<p class="msg">${esc(error.message)}<br>${MIGRATION_HINT}</p>`; return; }
  const staff = data.filter((u) => u.role !== 'member');
  $('#body').innerHTML = `
    <div class="admin-cards">${staff.map((u) => `<article class="card admin-item" data-uid="${u.id}"><b>${esc(u.full_name)}</b><span>${esc(u.email)} · <span class="pill ${u.role === 'admin' ? 'approved' : 'pending'}">${ROLE_LABEL[u.role]}</span></span>
      ${u.role === 'admin' ? '<span class="muted">Administrador: acceso total.</span>' : `<div class="adm-perms">${PERMS.map(([k, t]) => sw(`data-perm="${k}"`, u.staff_permissions?.[k] === true, t)).join('')}</div><button class="btn sm ghost" data-pass="${u.id}">Nueva contraseña</button><button class="btn sm ghost" data-demote="${u.id}">Bajar a cliente</button>`}</article>`).join('') || '<p class="card muted">Aún no hay socios.</p>'}</div>`;
  $('#body').querySelectorAll('[data-perm]').forEach((input) => (input.onchange = async () => {
    const card = input.closest('[data-uid]'), perms = {};
    card.querySelectorAll('[data-perm]').forEach((i) => { perms[i.dataset.perm] = i.checked; });
    const { error: er } = await setStaffPermissions(card.dataset.uid, perms);
    if (er) { input.checked = !input.checked; notify(er.message); } else notify('Permisos actualizados.', 'success');
  }));
  $('#body').querySelectorAll('[data-pass]').forEach((b) => (b.onclick = () => openPasswordReset(staff.find((u) => u.id === b.dataset.pass))));
  $('#body').querySelectorAll('[data-demote]').forEach((b) => (b.onclick = async () => {
    if (!(await confirmDialog('¿Bajar a este socio a cliente? Perderá sus permisos del panel.', 'Bajar a cliente'))) return;
    const { error: er } = await dbSetRole(b.dataset.demote, 'member');
    if (er) notify(er.message); else socios();
  }));
}

async function detalle(u) {
  const [{ data: acts = [] }, { data: ws = [] }, { data: moduleRows, error: moduleError }, { data: mems = [] }, { data: globalRows = [] }] = await Promise.all([
    userActivities(u.id),
    userWorkouts(u.id),
    userModules(u.id),
    userMemberships(u.id),
    appModules(),
  ]);
  const globalOn = Object.fromEntries(globalRows.map((r) => [r.module_key, r.enabled]));
  const proofUrls = await signedProofs(mems);
  const moduleState = { running: true, cycling: true, swimming: true, plyo: true, training: true };
  (moduleRows || []).forEach((row) => { moduleState[row.module_key] = row.enabled; });
  const plyoSessions = ws.filter((w) => w.kind === 'plyometrics'), trainingSessions = ws.filter((w) => w.kind === 'training');
  const self = u.id === me.id;
  const acc = (title, hint, inner) => fold(title, hint, inner);
  const payRows = mems.map((x) => payCard(x, { url: proofUrls[x.id] })).join('');
  const m = modal(`<div class="sheet-h"><b>${esc(u.full_name)}</b>${closeButton()}</div>
    <p class="muted">${u.username ? '@' + esc(u.username) + ' · ' : ''}${esc(u.email)} · alta ${u.created_at.slice(0, 10)} · <b>${ROLE_LABEL[u.role]}</b></p>
    <div class="pf-accs">
    ${acc('Acceso y pagos', 'Pagos del cliente y acceso sin pago', `${sw('id="acc-on"', u.access_override, 'Dar acceso sin pago', 'Puede registrar entrenamientos aunque no haya pagado')}<label class="adm-date">Acceso hasta (opcional)<input id="acc-until" type="date" value="${u.access_until || ''}"></label><button class="btn sm" id="acc-save">Guardar acceso</button><h3 class="pf-sub">Pagos de este cliente</h3><div class="admin-cards">${payRows || '<p class="card muted">Sin pagos registrados.</p>'}</div>`)}
    ${acc('Módulos de este cliente', 'Qué disciplinas ve este cliente', moduleError ? '<p class="msg">No disponible: aplica la migración 0004.</p>' : `<div class="module-settings">${[['running', 'Running'], ['cycling', 'Ciclismo'], ['swimming', 'Natación'], ['plyo', 'Pliometría'], ['training', 'Entrenamiento']].map(([key, title]) => globalOn[key] === false ? sw(`data-module="${key}" disabled`, false, title, 'Apagado para todo el club (Módulos y apariencia). Nadie lo ve.') : sw(`data-module="${key}"`, moduleState[key], title)).join('')}</div>`)}
    ${acc(`Actividades (${acts.length})`, 'Running, ciclismo y natación', `<div class="admin-cards">${acts.length ? acts.map((a) => fold(`${a.performed_on} · ${DISC[a.discipline]}${a.run_type ? ' · ' + RUN_TYPE[a.run_type] : ''}`, `${fmt(a.distance_km)} km · ${fmt(a.duration_min)} min${a.discipline === 'running' ? ' · ' + paceStr(a.distance_km, a.duration_min) : ''}`, `<button class="btn sm ghost" data-da="${a.id}">Borrar actividad</button>`)).join('') : '<p class="card muted">Sin datos.</p>'}</div>`)}
    ${acc(`Pliometría (${plyoSessions.length})`, 'Sesiones registradas', `<div class="admin-cards">${plyoSessions.length ? plyoSessions.map((w) => fold(w.performed_on, `${w.workout_sets.length} series${w.duration_min ? ' · ' + fmt(w.duration_min, 0) + ' min' : ''}`, `<button class="btn sm ghost" data-dw="${w.id}">Borrar sesión</button>`)).join('') : '<p class="card muted">Sin datos.</p>'}</div>`)}
    ${acc(`Entrenamiento (${trainingSessions.length})`, 'Sesiones de gimnasio', `<div class="admin-cards">${trainingSessions.length ? trainingSessions.map((w) => fold(w.performed_on, `${w.workout_sets.length} series${w.duration_min ? ' · ' + fmt(w.duration_min, 0) + ' min' : ''}`, `<button class="btn sm ghost" data-dw="${w.id}">Borrar entrenamiento</button>`)).join('') : '<p class="card muted">Sin datos.</p>'}</div>`)}
    ${acc('Cuenta', 'Nivel y eliminación', self ? '<p class="muted">Eres tú: no puedes cambiar tu nivel ni borrarte.</p>' : `${isOwner() && u.role !== 'admin' ? '<button class="btn sm" id="newpass-user">Nueva contraseña</button>' : ''}${isOwner() && u.role === 'member' ? '<button class="btn sm" id="promote">Subir a socio</button><p class="muted">Un socio podrá usar el panel solo con los permisos que le actives en la sección Socios.</p>' : ''}${isOwner() && u.role === 'socio' ? '<button class="btn sm ghost" id="demote">Bajar a cliente</button>' : ''}${u.role === 'member' || isOwner() ? '<button class="btn sm" id="rmuser" style="background:#a00;border-color:#a00">Eliminar cuenta y sus datos</button>' : ''}`)}
    </div>`);
  const refresh = () => { m.remove(); (location.hash === '#socios' ? socios : clientes)(); };
  bindPayCards(m, mems, proofUrls, () => { m.remove(); detalle(u); });
  $('#acc-save', m).onclick = async () => {
    const { error } = await setAccess(u.id, $('#acc-on', m).checked, $('#acc-until', m).value || null);
    if (error) notify(error.message + ' ' + MIGRATION_HINT); else { u.access_override = $('#acc-on', m).checked; u.access_until = $('#acc-until', m).value || null; notify('Acceso actualizado.', 'success'); }
  };
  m.querySelectorAll('[data-da]').forEach((b) => (b.onclick = async () => { if (!(await confirmDialog('¿Borrar esta actividad?', 'Borrar actividad'))) return; const { error, cleanupError } = await deleteActivity(b.dataset.da, acts.find((a) => a.id === b.dataset.da)?.activity_photos); if (error) notify(error.message); else { if (cleanupError) notify(CLEANUP_HINT); m.remove(); detalle(u); } }));
  m.querySelectorAll('[data-dw]').forEach((b) => (b.onclick = async () => { if (!(await confirmDialog('¿Borrar esta sesión?', 'Borrar sesión'))) return; const { error, cleanupError } = await deleteWorkout(b.dataset.dw); if (error) notify(error.message); else { if (cleanupError) notify(CLEANUP_HINT); m.remove(); detalle(u); } }));
  m.querySelectorAll('[data-module]').forEach((input) => (input.onchange = async () => {
    const key = input.dataset.module; const { error } = await saveUserModule(u.id, key, input.checked, me.id);
    if (error) { input.checked = !input.checked; notify(`No se pudo actualizar el módulo: ${error.message}`); }
    else notify(`Módulo ${input.checked ? 'activado' : 'oculto'} para ${u.full_name}`, 'success');
  }));
  const setRole = (id, next, text, ok) => { const b = $(id, m); if (b) b.onclick = async () => { if (!(await confirmDialog(text, ok))) return; const { error } = await dbSetRole(u.id, next); if (error) notify(error.message + ' ' + MIGRATION_HINT); else { notify(next === 'socio' ? 'Ahora es socio. Configura sus permisos en la sección Socios.' : 'Ahora es cliente.', 'success'); refresh(); } }; };
  setRole('#promote', 'socio', `¿Subir a ${u.full_name} de cliente a socio?`, 'Subir a socio');
  setRole('#demote', 'member', `¿Bajar a ${u.full_name} a cliente?`, 'Bajar a cliente');
  const np = $('#newpass-user', m); if (np) np.onclick = () => openPasswordReset(u);
  const rm = $('#rmuser', m); if (rm) rm.onclick = async () => {
    if (!(await confirmDialog(`Se borrará la cuenta de ${u.full_name} y todos sus datos.`, 'Eliminar cuenta'))) return;
    // Primero se anotan los archivos y se borra la cuenta: si eso falla, no se pierde nada.
    const files = await Promise.all(['receipts', 'profile-media'].map(async (bucket) => ({ bucket, ...(await listUserFiles(u.id, bucket)) })));
    const unlisted = files.find((f) => f.error);
    if (unlisted) { notify('No se pudieron revisar sus archivos; no se borró nada: ' + unlisted.error.message); return; }
    const { error } = await deleteUser(u.id);
    if (error) notify(error.message); else {
      const gone = [];
      for (const { bucket, paths } of files) {
        for (let i = 0; i < paths.length; i += 100) { const { error: rmError } = await removeFiles(bucket, paths.slice(i, i + 100)); if (rmError) gone.push(rmError.message); }
      } notify(gone.length ? 'Cuenta borrada; algunos archivos no se pudieron borrar: ' + gone[0] : 'Cuenta y datos eliminados.', gone.length ? undefined : 'success'); refresh(); }
  };
}
