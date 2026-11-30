import { decorateBackButton } from '../../ui/back-button.js';
// Notificaciones.
import { ctx } from '../../shell/state.js';
import { avatarImg, initialsOf } from '../../ui/avatar.js';
import { notify } from '../../core/common.js';
import { openScreen, openPublicProfile } from '../../core/router.js';
import { $, esc } from '../../core/dom.js';
import { avatarSrc } from '../../core/avatar.js';
import { acceptFriendRequest } from '../../core/social/data.js';
import { markEventNotificationsRead } from '../../core/notifications/data.js';
import { eventNotifications, friendEdgesByDate, friendPosts, markUserNotificationsRead, userNotifications } from './data.js';
import { profileDirectory } from '../../core/profile/data.js';

export async function renderNotifications(v) {
  v.innerHTML='<section class="community-notifications"><button class="link" id="notifications-back">← Volver al perfil</button><h1>Notificaciones</h1><p class="muted">Novedades y actividad de tu comunidad.</p><div id="notifications-list" class="notifications-list"><p class="muted">Cargando notificaciones…</p></div></section>';
  decorateBackButton($('#notifications-back',v));
  $('#notifications-back',v).onclick=()=>openScreen('profile', v);
  const list=$('#notifications-list',v);
  const [{data:friendships=[],error:friendError},{data:directory=[],error:directoryError}]=await Promise.all([
    friendEdgesByDate(ctx.user.id),
    profileDirectory(),
  ]);
  if(friendError||directoryError){list.innerHTML='<div class="card profile-empty">No se pudieron cargar las notificaciones. Inténtalo de nuevo.</div>';return;}
  const people=new Map(directory.map(p=>[p.id,p.full_name||'Socio Batmon']));
  const requests=friendships.filter(f=>f.status==='pending'&&f.addressee===ctx.user.id);
  const friendIds=friendships.filter(f=>f.status==='accepted').map(f=>f.requester===ctx.user.id?f.addressee:f.requester);
  let posts=[];
  if(friendIds.length){const result=await friendPosts(friendIds);posts=result.data||[];}
  const requestCards=requests.map(f=>`<article class="card notification-card"><span class="notification-kind">Solicitud de amistad</span><b>${esc(people.get(f.requester)||'Un socio')}</b><p>Quiere agregarte como amigo.</p><button class="btn sm" type="button" data-accept-request="${f.id}">Aceptar solicitud</button></article>`);
  const postCards=posts.map(p=>`<article class="card notification-card"><span class="notification-kind">${p.media_type==='video'?'Nuevo video':'Nueva foto'} · ${esc(p.module_key)}</span><b>${esc(people.get(p.user_id)||'Un socio')}</b><p>${esc(p.caption||'Compartió una publicación con la comunidad.')}</p><small>${new Date(p.created_at).toLocaleDateString('es-BO',{day:'numeric',month:'long'})}</small></article>`);
  const [unRes,evRes]=await Promise.all([
    userNotifications(),
    eventNotifications(ctx.user.id),
  ]);
  const unRows=unRes.data||[],evRows=evRes.data||[];
  const actorAvatar=new Map(await Promise.all([...new Set(unRows.map(n=>n.actor_id).filter(Boolean))].map(async id=>[id,await avatarSrc(directory.find(x=>x.id===id),1800)])));
  const when=d=>new Date(d).toLocaleDateString('es-BO',{day:'numeric',month:'short'});
  const pendingFrom=new Map(requests.map(f=>[f.requester,f.id]));
  const face=id=>`<span class="community-avatar notif-avatar">${actorAvatar.get(id)?avatarImg(actorAvatar.get(id)):esc(initialsOf(people.get(id)||'BC'))}</span>`;
  const socialCards=[
    ...unRows.map(n=>{
      const who=esc(people.get(n.actor_id)||'Un socio');
      const kinds={
        follow:['Solicitud de amistad',`<b>${who}</b> te envió una solicitud de amistad`,(pendingFrom.has(n.actor_id)?`<button class="btn sm" type="button" data-accept-request="${pendingFrom.get(n.actor_id)}">Aceptar</button>`:'')+`<button class="btn sm ghost" type="button" data-view-profile="${n.actor_id}">Ver perfil</button>`],
        profile_view:['Visita a tu perfil',`<b>${who}</b> vio tu perfil`,`<button class="btn sm ghost" type="button" data-view-profile="${n.actor_id}">Ver perfil</button>`],
        rank_up:['Mejor amigo · rango',`<b>${who}</b> subió a <b>${esc(n.payload?.rank||'un nuevo rango')}</b>`,`<button class="btn sm ghost" type="button" data-view-profile="${n.actor_id}">Ver perfil</button>`],
        comment_like:['Me gusta en tu comentario',`<b>${who}</b> le dio me gusta a tu comentario${n.payload?.body?`: “${esc(n.payload.body)}”`:''}`,''],
        activity_comment:['Comentario en tu actividad',`<b>${who}</b> comentó tu actividad${n.payload?.body?`: “${esc(n.payload.body)}”`:''}`,''],
        post_comment:['Comentario en tu publicación',`<b>${who}</b> comentó tu publicación${n.payload?.body?`: “${esc(n.payload.body)}”`:''}`,''],
        activity_like:['Me gusta en tu actividad',`<b>${who}</b> le dio me gusta a tu actividad${n.payload?.title?` <b>${esc(n.payload.title)}</b>`:''}`,''],
        post_like:['Me gusta en tu publicación',`<b>${who}</b> le dio me gusta a tu publicación`,''],
        event_going:['Amigo · evento',`<b>${who}</b> irá al evento <b>${esc(n.payload?.title||'')}</b>`,`<button class="btn sm" type="button" data-open-hash="#evento/${n.ref_id}">Ver evento</button>`],
        challenge_done:['Mejor amigo · reto',`<b>${who}</b> completó el reto <b>${esc(n.payload?.title||'')}</b>`,`<button class="btn sm" type="button" data-open-hash="#reto/${n.ref_id}">Hacer el reto</button><button class="btn sm ghost" type="button" data-view-profile="${n.actor_id}">Ver perfil</button>`],
      }[n.kind];
      if(!kinds)return null;
      return {t:n.created_at,html:`<article class="card notification-card notif-card ${n.is_read?'':'is-unread'}">${face(n.actor_id)}<div class="notif-body"><span class="notification-kind">${kinds[0]}</span><p>${kinds[1]}</p><small>${when(n.created_at)}</small><div class="notif-actions">${kinds[2]}</div></div></article>`};
    }).filter(Boolean),
    ...evRows.filter(e=>e.events).map(e=>({t:e.created_at,html:`<article class="card notification-card notif-card ${e.is_read?'':'is-unread'}"><span class="community-avatar notif-avatar notif-avatar--event">BC</span><div class="notif-body"><span class="notification-kind">Nuevo evento</span><p><b>${esc(e.events.title)}</b> · ${when(e.events.event_date)}</p><small>${when(e.created_at)}</small><div class="notif-actions"><button class="btn sm" type="button" data-open-hash="#evento/${e.events.id}">Ver evento</button></div></div></article>`})),
  ].sort((a,b)=>String(b.t).localeCompare(String(a.t))).map(x=>x.html);
  const followActors=new Set(unRows.filter(n=>n.kind==='follow').map(n=>n.actor_id));
  const requestOnly=requests.filter(f=>!followActors.has(f.requester)).map(f=>`<article class="card notification-card"><span class="notification-kind">Solicitud de amistad</span><b>${esc(people.get(f.requester)||'Un socio')}</b><p>Te envió una solicitud de amistad.</p><div class="notif-actions"><button class="btn sm" type="button" data-accept-request="${f.id}">Aceptar</button><button class="btn sm ghost" type="button" data-view-profile="${f.requester}">Ver perfil</button></div></article>`);
  list.innerHTML=socialCards.concat(requestOnly,postCards).join('')||'<div class="card profile-empty">Aún no hay novedades de tu comunidad.</div>';
  list.querySelectorAll('[data-view-profile]').forEach(b=>b.onclick=()=>openPublicProfile(b.dataset.viewProfile));
  list.querySelectorAll('[data-open-hash]').forEach(b=>b.onclick=()=>{sessionStorage.setItem('batmon_event_from','perfil');location.hash=b.dataset.openHash;});
  if(unRows.some(n=>!n.is_read))markUserNotificationsRead();
  if(evRows.some(n=>!n.is_read))markEventNotificationsRead(ctx.user.id);
  list.querySelectorAll('[data-accept-request]').forEach(button=>button.onclick=async()=>{button.disabled=true;const {error}=await acceptFriendRequest(button.dataset.acceptRequest, ctx.user.id);if(error){button.disabled=false;notify('No se pudo aceptar la solicitud: '+error.message);return;}notify('Solicitud aceptada.');await renderNotifications(v);});
}
