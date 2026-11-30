// Social: mejores amigos (en Editar perfil).
import { notify } from '../../core/common.js';
import { avatarImg, initialsOf } from '../../ui/avatar.js';
import { avatarSrc } from '../../core/avatar.js';
import { esc } from '../../core/dom.js';
import { acceptedFriends, addCloseFriend, closeFriends, removeCloseFriend } from '../../core/social/data.js';
import { profileDirectory } from '../../core/profile/data.js';

/** Lista para elegir mejores amigos entre las personas que son tus amigos (se usa en Editar perfil). */
export async function mountBestFriends(box, ctx) {
  if (!box) return;
  const me = ctx.user.id;
  const [{ data: edges, error: edgeError }, { data: dir, error: dirError }, { data: closeRows, error }] = await Promise.all([
    acceptedFriends(me),
    profileDirectory(),
    closeFriends(),
  ]);
  if (edgeError || dirError) { box.innerHTML = '<p class="muted">No se pudo cargar. Revisa tu conexión.</p>'; return; }
  if (error) { box.innerHTML = '<p class="muted">Aplica la migración 0024 para usar mejores amigos.</p>'; return; }
  const ids = edges.map((e) => (e.requester === me ? e.addressee : e.requester)), closeSet = new Set(closeRows.map((r) => r.friend));
  const people = dir.filter((p) => ids.includes(p.id));
  const avatars = new Map(await Promise.all(people.map(async (p) => [p.id, await avatarSrc(p, 1800)])));
  box.innerHTML = `<h2>Mejores amigos</h2><p class="muted">Elige entre tus amigos. Solo ellos verán lo que compartas como “Mejores amigos” y recibirás avisos cuando suban de rango o completen un reto, y ellos los tuyos.</p>
    ${people.length ? `<div class="bf-list">${people.map((p) => `<label class="bf-row"><span class="community-avatar bf-avatar">${avatars.get(p.id) ? avatarImg(avatars.get(p.id)) : esc(initialsOf(p.full_name))}</span><b>${esc(p.full_name || 'Socio Batmon')}</b><input type="checkbox" class="share-switch" data-bf="${p.id}" ${closeSet.has(p.id) ? 'checked' : ''} aria-label="Mejor amigo: ${esc(p.full_name || '')}"><span><i></i></span></label>`).join('')}</div>` : '<p class="card muted">Aún no tienes amigos agregados. Búscalos en Club → Miembros.</p>'}`;
  box.querySelectorAll('[data-bf]').forEach((input) => {
    input.onchange = async () => {
      const id = input.dataset.bf, on = input.checked; input.disabled = true;
      const { error: e } = on ? await addCloseFriend(id) : await removeCloseFriend(me, id);
      input.disabled = false;
      if (e) { input.checked = !on; notify('No se pudo actualizar: ' + e.message); return; }
      notify(on ? 'Añadido a mejores amigos.' : 'Quitado de mejores amigos.', 'success');
    };
  });
}
