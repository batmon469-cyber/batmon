// Notificaciones.
import { decorateBackButton } from '../../ui/back-button.js';
import { $, supabase, esc } from '../../../supabase.js';
import { renderProfile } from '../profile/own-profile.js';
import { ctx } from '../../shell/state.js';
import { avatarSrc, avatarImg, initialsOf } from '../profile/avatar.js';
import { openProfileCard } from '../profile/social.js';
import { notify } from '../../core/common.js';

export async function renderNotifications(v) {
  v.innerHTML='<section class="community-notifications"><button class="link" id="notifications-back">← Volver al perfil</button><h1>Notificaciones</h1><p class="muted">Novedades y actividad de tu comunidad.</p><div id="notifications-list" class="notifications-list"><p class="muted">Cargando notificaciones…</p></div></section>';
  decorateBackButton($('#notifications-back',v));
  $('#notifications-back',v).onclick=()=>renderProfile(v);
  const list=$('#notifications-list',v);
  const [{data:friendships=[],error:friendError},{data:directory=[],error:directoryError}]=await Promise.all([
    supabase.from('friendships').select('id,requester,addressee,status,created_at').or(`requester.eq.${ctx.user.id},addressee.eq.${ctx.user.id}`).order('created_at',{ascending:false}),
    supabase.rpc('profile_directory'),
  ]);
  if(friendError||directoryError){list.innerHTML='<div class="card profile-empty">No se pudieron cargar las notificaciones. Inténtalo de nuevo.</div>';return;}
  const people=new Map(directory.map(p=>[p.id,p.full_name||'Socio Batmon']));
  const requests=friendships.filter(f=>f.status==='pending'&&f.addressee===ctx.user.id);
  const friendIds=friendships.filter(f=>f.status==='accepted').map(f=>f.requester===ctx.user.id?f.addressee:f.requester);
  let posts=[];
  if(friendIds.length){const result=await supabase.from('profile_posts').select('id,user_id,module_key,media_type,caption,created_at').in('user_id',friendIds).order('created_at',{ascending:false}).limit(30);posts=result.data||[];}
  const requestCards=requests.map(f=>`<article class="card notification-card"><span class="notification-kind">Nuevo seguidor</span><b>${esc(people.get(f.requester)||'Un socio')}</b><p>Quiere seguirte.</p><button class="btn sm" type="button" data-accept-request="${f.id}">Aceptar solicitud</button></article>`);
  const postCards=posts.map(p=>`<article class="card notification-card"><span class="notification-kind">${p.media_type==='video'?'Nuevo video':'Nueva foto'} · ${esc(p.module_key)}</span><b>${esc(people.get(p.user_id)||'Un socio')}</b><p>${esc(p.caption||'Compartió una publicación con la comunidad.')}</p><small>${new Date(p.created_at).toLocaleDateString('es-BO',{day:'numeric',month:'long'})}</small></article>`);
  const [unRes,evRes]=await Promise.all([
    supabase.from('user_notifications').select('id,actor_id,kind,ref_id,payload,is_read,created_at').order('created_at',{ascending:false}).limit(60),
    supabase.from('event_notifications').select('id,event_id,message,is_read,created_at,events(id,title,event_date)').eq('user_id',ctx.user.id).order('created_at',{ascending:false}).limit(30),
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
        follow:['Nuevo seguidor',`<b>${who}</b> te comenzó a seguir`,(pendingFrom.has(n.actor_id)?`<button class="btn sm" type="button" data-accept-request="${pendingFrom.get(n.actor_id)}">Aceptar</button>`:'')+`<button class="btn sm ghost" type="button" data-view-profile="${n.actor_id}">Ver perfil</button>`],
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
  const requestOnly=requests.filter(f=>!followActors.has(f.requester)).map(f=>`<article class="card notification-card"><span class="notification-kind">Nuevo seguidor</span><b>${esc(people.get(f.requester)||'Un socio')}</b><p>Te comenzó a seguir.</p><div class="notif-actions"><button class="btn sm" type="button" data-accept-request="${f.id}">Aceptar</button><button class="btn sm ghost" type="button" data-view-profile="${f.requester}">Ver perfil</button></div></article>`);
  list.innerHTML=socialCards.concat(requestOnly,postCards).join('')||'<div class="card profile-empty">Aún no hay novedades de tu comunidad.</div>';
  list.querySelectorAll('[data-view-profile]').forEach(b=>b.onclick=()=>openProfileCard(ctx,b.dataset.viewProfile));
  list.querySelectorAll('[data-open-hash]').forEach(b=>b.onclick=()=>{sessionStorage.setItem('batmon_event_from','perfil');location.hash=b.dataset.openHash;});
  if(unRows.some(n=>!n.is_read))supabase.from('user_notifications').update({is_read:true}).eq('is_read',false).then(()=>{},()=>{});
  if(evRows.some(n=>!n.is_read))supabase.from('event_notifications').update({is_read:true}).eq('user_id',ctx.user.id).eq('is_read',false).then(()=>{},()=>{});
  list.querySelectorAll('[data-accept-request]').forEach(button=>button.onclick=async()=>{button.disabled=true;const {error}=await supabase.from('friendships').update({status:'accepted'}).eq('id',button.dataset.acceptRequest).eq('addressee',ctx.user.id);if(error){button.disabled=false;notify('No se pudo aceptar la solicitud: '+error.message);return;}notify('Solicitud aceptada.');await renderNotifications(v);});
}
