// Actividades compartidas: formulario de "Compartir" al terminar, feed en tarjetas y logros.
import { fmt, paceStr, notify, confirmDialog } from '../../core/common.js';
import { openShredder } from '../../ui/shredder.js';
import { TALK_ICON } from '../../ui/talk-icon.js';
import { openComments } from '../../ui/comments-sheet.js';
import '../../ui/comments-sheet.css';
import { initialsOf, avatarImg, openPhotoViewer } from '../../ui/avatar.js';
import { likeMarkup, mountLike } from '../../ui/like-button.js';
import { EFFORT_LABEL, compactRoute } from '../../ui/share-section.js';
import { ICON } from '../../core/icons.js';
import { esc, $ } from '../../core/dom.js';
import { avatarSrc } from '../../core/avatar.js';
import { signedMediaUrl } from '../../core/media/data.js';
import { removeUnusedPhotos } from '../../core/share/data.js';
import { acceptedFriendPairs, activitiesByIds, activityComments, activityLikes, addActivityComment, deleteActivityComment, deleteSharedActivity, likeActivity, sharedActivitiesBy, unlikeActivity } from './data.js';
import { commentLikes as dbCommentLikes, likeComment, unlikeComment } from '../../core/social/data.js';
import { profileDirectory } from '../../core/profile/data.js';

/* ───────────── Feed de tarjetas ───────────── */

const dateLabel = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-BO', { day: 'numeric', month: 'long', year: 'numeric' });
const clock = (sec) => { sec = Math.round(sec || 0); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; return h ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min ${String(s).padStart(2, '0')} s`; };
const initials = initialsOf;

function statsMarkup(a) {
  const s = a.stats || {}, main = [], extra = [];
  if (a.kind === 'running') {
    main.push(['Distancia', `${fmt(s.distance_km, 2)} km`]);
    main.push(['Ritmo', s.distance_km && s.duration_sec ? `${paceStr(Number(s.distance_km), s.duration_sec / 60)} /km` : '—']);
    main.push(['Tiempo', clock(s.duration_sec)]);
    if (s.elevation_m) extra.push(['Desnivel', `${fmt(s.elevation_m, 0)} m`]);
  } else {
    main.push(['Tiempo', clock(s.duration_sec)]);
    if (s.sets) main.push(['Series', String(s.sets)]);
    if (s.exercises) main.push(['Ejercicios', String(s.exercises)]);
  }
  if (a.effort) extra.unshift(['Esfuerzo', EFFORT_LABEL[a.effort] || String(a.effort)]);
  const cell = ([k, v]) => `<div><small>${esc(k)}</small><b>${esc(v)}</b></div>`;
  return `<div class="act-stats">${main.map(cell).join('')}</div><div class="act-stats act-stats--sub">${extra.map(cell).join('')}</div>`;
}

async function mountRouteMap(el, route) {
  try {
    const [{ default: L }] = await Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')]);
    if (!el.isConnected) return;
    el.innerHTML = '';
    const map = L.map(el, { zoomControl: false, attributionControl: false, dragging: false, touchZoom: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);
    const lines = route.map((seg) => L.polyline(seg, { color: '#10100e', weight: 4, opacity: .95, lineJoin: 'round' }).addTo(map));
    map.fitBounds(L.featureGroup(lines).getBounds(), { padding: [24, 24], maxZoom: 16 });
  } catch { el.innerHTML = '<p class="muted act-map__err">No se pudo cargar el mapa.</p>'; }
}

export async function renderSharedFeed(box, ctx) {
  box.innerHTML = '<p class="muted">Cargando actividades…</p>';
  const me = ctx.user.id;
  const { data: edges = [], error: fe } = await acceptedFriendPairs(me);
  if (fe) { box.innerHTML = `<div class="card warn">No se pudieron cargar las actividades: ${esc(fe.message)}</div>`; return; }
  const owners = [me, ...edges.map((e) => (e.requester === me ? e.addressee : e.requester))];
  const [{ data: acts, error }, { data: directoryRows }] = await Promise.all([
    sharedActivitiesBy(owners),
    profileDirectory(),
  ]);
  if (error) { box.innerHTML = `<div class="card warn">Aún no se pueden mostrar actividades compartidas. Falta aplicar la migración 0023 en Supabase. (${esc(error.message)})</div>`; return; }
  const directory = directoryRows || [];
  if (!acts.length) { box.innerHTML = '<div class="card profile-empty">Todavía no hay actividades compartidas. Al terminar una carrera o sesión puedes activar «Compartir actividad» y aparecerá aquí para ti y tus amigos.</div>'; return; }

  // Las que compartiste antes pueden venir con datos incompletos: se completan con la carrera original (solo se puede leer la tuya).
  const srcIds = acts.filter((a) => a.user_id === me && a.kind === 'running' && a.source_id).map((a) => a.source_id);
  if (srcIds.length) {
    const { data: src = [] } = await activitiesByIds(srcIds);
    const byId = new Map((src || []).map((r) => [r.id, r]));
    acts.forEach((a) => {
      const r = byId.get(a.source_id); if (!r) return;
      const st = { ...(a.stats || {}) }, dur = st.duration_sec || r.duration_sec || r.duration_seconds || (r.duration_min ? Math.round(Number(r.duration_min) * 60) : 0);
      if (!st.distance_km && r.distance_km) st.distance_km = Number(r.distance_km);
      if (!st.duration_sec && dur) st.duration_sec = dur;
      if (!st.elevation_m && r.elevation_gain_m) st.elevation_m = r.elevation_gain_m;
      a.stats = st;
      if (!a.effort && r.rpe) a.effort = r.rpe;
      if (!a.route?.length) { const rc = compactRoute(Array.isArray(r.route_segments) && r.route_segments.length ? r.route_segments : r.route_points || []); if (rc.length) a.route = rc; }
      if (!(a.photos || []).length && (r.activity_photos || []).length) a._srcPhotos = r.activity_photos.slice(0, 3); // solo para mostrar: al quitar la actividad no se borran las fotos de la carrera
    });
  }

  const ids = acts.map((a) => a.id);
  const [likesRes, commentsRes] = await Promise.all([
    activityLikes(ids),
    activityComments(ids),
  ]);
  let likes = likesRes.data || [], comments = commentsRes.data || [];
  // Me gusta de comentarios (si aún no existe la tabla, simplemente no se muestran)
  const clRes = comments.length ? await dbCommentLikes('activity', comments.map((x) => x.id)) : { data: [] };
  let commentLikes = clRes.error ? null : clRes.data || [];
  const people = new Map(directory.map((p) => [p.id, p]));
  people.set(me, { id: me, full_name: ctx.profile?.full_name || 'Tú', avatar_path: ctx.profile?.avatar_path, avatar_url: ctx.profile?.avatar_url });
  const sign = async (path) => (path ? (await signedMediaUrl(path, 1800)).data?.signedUrl || '' : '');
  const avatars = new Map(await Promise.all([...new Set(acts.map((a) => a.user_id))].map(async (id) => [id, await avatarSrc(people.get(id), 1800)])));
  const photos = new Map(await Promise.all(acts.map(async (a) => [a.id, await Promise.all((a.photos?.length ? a.photos : a._srcPhotos || []).map(sign))])));
  const nameOf = (id) => people.get(id)?.full_name || 'Socio Batmon';

  // Se desliza hacia un lado: primero las fotos, después el mapa del recorrido.
  const mediaMarkup = (a) => {
    const pics = (photos.get(a.id) || []).filter(Boolean), hasMap = !!a.route?.length, n = pics.length + (hasMap ? 1 : 0);
    if (!n) return '';
    return `<div class="act-media"><div class="act-slides" data-slides>${pics.map((u) => `<div class="act-slide"><img src="${esc(u)}" alt="Foto de la actividad" loading="lazy"></div>`).join('')}${hasMap ? '<div class="act-slide"><div class="act-map" data-route aria-label="Mapa del recorrido"></div></div>' : ''}</div>${n > 1 ? `<div class="act-dots" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i${i ? '' : ' class="on"'}></i>`).join('')}</div>` : ''}</div>`;
  };

  const cardMarkup = (a) => {
    const own = a.user_id === me, name = nameOf(a.user_id), logros = a.stats?.logros || [];
    return `<article class="card act-card" data-act="${a.id}">
      <header class="act-head"><button type="button" class="act-avatar" data-avatar aria-label="Ver foto de ${esc(name)}">${avatars.get(a.user_id) ? avatarImg(avatars.get(a.user_id)) : esc(initialsOf(name))}</button>
        <div class="act-who"><b>${esc(own ? `${name} (tú)` : name)}</b><small>${esc(dateLabel(a.performed_on))}${a.visibility === 'close' ? ' · Mejores amigos' : ''}</small><small class="act-place"><span class="act-kind">${a.kind === 'running' ? ICON.run : ICON.dumbbell}</span>${a.place ? esc(a.place) : a.kind === 'running' ? 'Carrera' : 'Pliometría'}</small></div>
        <span class="act-tools">${own ? '<button type="button" class="act-del" data-del aria-label="Eliminar actividad" title="Eliminar"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g class="tr-lid"><path d="M4 6.5h16"/><path d="M9.5 6.5V4.25h5V6.5"/></g><path d="M6.2 6.5l.9 13.25h9.8l.9-13.25"/><path d="M10.25 10.5v5.5M13.75 10.5v5.5"/></svg></button>' : ''}</span></header>
      ${mediaMarkup(a)}
      <h2 class="act-title">${esc(a.title)}</h2>
      ${statsMarkup(a)}
      ${own && logros.length ? `<div class="act-logros">${logros.map((l) => `<div class="act-logro act-logro--${esc(l.tier)}"><span>${ICON.trophy}</span><b>${esc(l.text)}</b></div>`).join('')}</div>` : ''}
      ${a.description ? `<p class="act-desc">${esc(a.description)}</p>` : ''}
      <div class="act-foot" data-foot></div></article>`;
  };

  const likesLine = (a) => {
    const l = likes.filter((x) => x.activity_id === a.id), liked = l.some((x) => x.user_id === me), c = comments.filter((x) => x.activity_id === a.id);
    const others = l.filter((x) => x.user_id !== me).map((x) => nameOf(x.user_id).split(' ')[0]);
    const text = !l.length ? '' : liked ? (others.length ? `Te gusta a ti y a ${others.length} más` : 'Te gusta a ti') : `Les gusta a ${others.slice(0, 2).join(', ')}${others.length > 2 ? ` y ${others.length - 2} más` : ''}`;
    return text;
  };
  const footMarkup = (a) => {
    const l = likes.filter((x) => x.activity_id === a.id), liked = l.some((x) => x.user_id === me), c = comments.filter((x) => x.activity_id === a.id);
    return `<div class="act-actions">${likeMarkup(liked, l.length)}<button type="button" class="act-talk" data-comments aria-label="Comentarios">${TALK_ICON}<span class="act-count">${c.length || ''}</span></button><button type="button" data-native aria-label="Compartir">${ICON.share}</button></div>
      <p class="act-likes"${likesLine(a) ? '' : ' hidden'}>${esc(likesLine(a))}</p>`;
  };

  box.innerHTML = `<div class="act-list">${acts.map(cardMarkup).join('')}</div>`;
  const observer = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { observer.unobserve(e.target); const a = acts.find((x) => x.id === e.target.closest('[data-act]').dataset.act); mountRouteMap(e.target, a.route); } }), { rootMargin: '200px' }) : null;

  const paintFoot = (card) => {
    const a = acts.find((x) => x.id === card.dataset.act), foot = $('[data-foot]', card);
    foot.innerHTML = footMarkup(a);
    const likeBtn = foot.querySelector('[data-like]'), countOf = () => likes.filter((x) => x.activity_id === a.id).length, isLiked = () => likes.some((x) => x.activity_id === a.id && x.user_id === me);
    const ctl = mountLike(likeBtn, { liked: isLiked(), count: countOf() }), setLine = () => { const p = foot.querySelector('.act-likes'); p.textContent = likesLine(a); p.hidden = !p.textContent; };
    likeBtn.onclick = async () => {
      const was = isLiked();
      if (was) likes = likes.filter((x) => !(x.activity_id === a.id && x.user_id === me)); else likes.push({ activity_id: a.id, user_id: me });
      ctl.set(!was, countOf()); setLine(); // la animación corre sobre el mismo botón: no se vuelve a dibujar todo
      const { error: e } = was ? await unlikeActivity(a.id, me) : await likeActivity(a.id);
      if (e) { notify(e.message); if (was) likes.push({ activity_id: a.id, user_id: me }); else likes = likes.filter((x) => !(x.activity_id === a.id && x.user_id === me)); ctl.set(was, countOf()); setLine(); }
    };
    const openSheet = () => openComments({
      getList: () => comments.filter((x) => x.activity_id === a.id).map((x) => ({ id: x.id, name: nameOf(x.user_id), body: x.body, at: x.created_at, mine: x.user_id === me, ...(commentLikes ? { likes: commentLikes.filter((l) => l.comment_id === x.id).length, liked: commentLikes.some((l) => l.comment_id === x.id && l.user_id === me) } : {}) })),
      onLike: async (id, want) => {
        const { error: err } = want ? await likeComment('activity', id) : await unlikeComment('activity', me, id);
        if (err) { notify(err.message); return false; }
        commentLikes = want ? [...commentLikes, { comment_id: id, user_id: me }] : commentLikes.filter((l) => !(l.comment_id === id && l.user_id === me)); return true;
      },
      canDelete: (x) => x.mine || ctx.isAdmin,
      onSend: async (body) => {
        const { data, error: err } = await addActivityComment(a.id, body);
        if (err) { notify(err.message); return false; }
        comments.push(data); return true;
      },
      onDelete: async (id) => {
        const { error: err } = await deleteActivityComment(id);
        if (err) { notify(err.message); return false; }
        comments = comments.filter((x) => x.id !== id); return true;
      },
      onClose: () => paintFoot(card),
    });
    foot.querySelector('[data-comments]').onclick = openSheet;
    foot.querySelector('[data-native]').onclick = async () => {
      const text = `${a.title} · ${nameOf(a.user_id)} en Batmon Crowd`;
      try { if (navigator.share) await navigator.share({ title: a.title, text, url: location.origin }); else { await navigator.clipboard.writeText(`${text} ${location.origin}`); notify('Enlace listo para pegar.', 'success'); } } catch { /* cancelado */ }
    };
  };

  box.querySelectorAll('[data-act]').forEach((card) => {
    paintFoot(card);
    const slides = card.querySelector('[data-slides]');
    if (slides) slides.addEventListener('scroll', () => { const i = Math.round(slides.scrollLeft / slides.clientWidth); card.querySelectorAll('.act-dots i').forEach((d, k) => d.classList.toggle('on', k === i)); }, { passive: true });
    const mapEl = card.querySelector('[data-route]'), a = acts.find((x) => x.id === card.dataset.act);
    if (mapEl) { if (observer) observer.observe(mapEl); else mountRouteMap(mapEl, a.route); }
    const av = card.querySelector('[data-avatar]');
    if (av) av.onclick = () => openPhotoViewer(avatars.get(a.user_id), nameOf(a.user_id));
    const del = card.querySelector('[data-del]');
    if (del) del.onclick = async () => {
      const remove = async () => {
      const { error: err } = await deleteSharedActivity(a.id);
      if (err) { notify(err.message); return; }
      await removeUnusedPhotos(a.photos || []); // la foto puede ser la misma de la carrera o del perfil
      card.remove(); notify('Actividad quitada.', 'success');
      };
      const pic = (photos.get(a.id) || []).find(Boolean);
      if (pic) { openShredder({ name: 'actividad', image: pic, onCommit: remove }); return; } // con foto: se tritura la foto publicada
      if (await confirmDialog('La actividad dejará de verse en el club. Seguirá guardada en tu historial.', '¿Eliminar actividad?')) remove(); // sin foto: confirmación normal
    };
  });
}
