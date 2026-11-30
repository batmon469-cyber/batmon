import { ctx } from '../../shell/state.js';
// Mi perfil, edición, mis datos y ajustes.
import { initialsOf, avatarImg, openPhotoViewer } from '../../ui/avatar.js';
import { openRankInfo } from './ranks.js';
import { mountBestFriends } from './social.js';
import { TAB_ICONS, mountProgress, mountMediaGrid, mountMediaManager, mountPrivacy } from './profile-ui.js';
import { notify } from '../../core/common.js';
import { decorateBackButton } from '../../ui/back-button.js';
import { applyTheme } from './theme.js';
import { openScreen } from '../../core/router.js';
import { avatarSrc } from '../../core/avatar.js';
import { computeLogros, logrosPoints, logrosMarkup } from '../../core/logros.js';
import { rankFor } from '../../core/ranks.js';
import { reportProgress } from '../../core/progress.js';
import { esc, $ } from '../../core/dom.js';
import { signOut, updateUser } from '../../core/session/data.js';
import { profileById, updateMyAccount, updateProfile, usernameAvailable } from '../../core/profile/data.js';
import { uploadPhoto } from '../../core/media/data.js';
import { friendshipStatuses, myPosts, profileActivities, profileWorkouts, setMyUsername } from './data.js';
import { unreadEventCount, unreadUserCount } from '../../core/notifications/data.js';
import { challengeLogros, sharedActivityCount } from '../../core/progress/data.js';

export async function renderProfile(v) {
  const [activityRes, workoutRes, friendRes, sharedRes, challengeRes, notifCountRes, evCountRes, postsRes] = await Promise.all([
    profileActivities(),
    profileWorkouts(),
    friendshipStatuses(ctx.user.id),
    sharedActivityCount(ctx.user.id),
    challengeLogros(),
    unreadUserCount(),
    unreadEventCount(ctx.user.id),
    myPosts(ctx.user.id),
  ]);
  const failed = [activityRes, workoutRes, friendRes, sharedRes, challengeRes, postsRes].some((r) => r?.error);
  if (failed) notify('Parte de tu perfil no se pudo cargar. Revisa tu conexión y vuelve a abrirlo.');
  const activities = activityRes.data || [], workouts = workoutRes.data || [], friendships = friendRes.data || [];
  const sharedCount = sharedRes?.count || 0;
  const challengeRows = (challengeRes?.data || []);
  const challengeExtra = { points: challengeRows.reduce((n, r) => n + (r.reward || 0), 0), items: challengeRows };
  const mediaKey = `profile_view_${ctx.user.id}`, catKey = `profile_cat_${ctx.user.id}`;
  const saved = localStorage.getItem(mediaKey);
  const tab = ['posts','videos','progress','logros'].includes(saved) ? saved : 'posts';
  const initials = initialsOf(ctx.profile?.full_name);
  const avatarUrl = await avatarSrc(ctx.profile);
  const logroList = computeLogros({activities,workouts,shared:sharedCount}), accountPts = logrosPoints(logroList,0), myRank = rankFor(accountPts + challengeExtra.points);
  const pendingRequests = Math.max(friendships.filter(f=>f.status==='pending'&&f.addressee===ctx.user.id).length, (notifCountRes?.count||0)+(evCountRes?.count||0));
  if (!failed) reportProgress(ctx, activities, workouts); // con datos incompletos se avisaría un rango menor
  const acceptedCount = friendships.filter(f=>f.status==='accepted').length;
  const postCount = (postsRes.data||[]).filter(p=>p.published!==false).length;
  const tabs = [['posts',TAB_ICONS.photos,'Fotos'],['videos',TAB_ICONS.videos,'Videos'],['progress',TAB_ICONS.progress,'Progreso'],['logros',TAB_ICONS.logros,'Logros']];
  v.innerHTML = `<section class="profile-page"><header class="pf-top"><span class="pf-top__spacer" aria-hidden="true"></span><h1 class="pf-fullname">${esc(ctx.profile?.full_name || 'Socio Batmon')}</h1><div class="profile-tools"><button id="notifications-open" class="notifications-open" aria-label="Abrir notificaciones" title="Notificaciones"><svg viewBox="0 0 448 512" class="bell" aria-hidden="true"><path d="M224 0c-17.7 0-32 14.3-32 32V49.9C119.5 61.4 64 124.2 64 200v33.4c0 45.4-15.5 89.5-43.8 124.9L5.3 377c-5.8 7.2-6.9 17.1-2.9 25.4S14.8 416 24 416H424c9.2 0 17.6-5.3 21.6-13.6s2.9-18.2-2.9-25.4l-14.9-18.6C399.5 322.9 384 278.8 384 233.4V200c0-75.8-55.5-138.6-128-150.1V32c0-17.7-14.3-32-32-32zm0 96h8c57.4 0 104 46.6 104 104v33.4c0 47.9 13.9 94.6 39.7 134.6H72.3C98.1 328 112 281.3 112 233.4V200c0-57.4 46.6-104 104-104h8zm64 352H224 160c0 17 6.7 33.3 18.7 45.3s28.3 18.7 45.3 18.7s33.3-6.7 45.3-18.7s18.7-28.3 18.7-45.3z"/></svg>${pendingRequests?`<span class="notification-badge">${pendingRequests}</span>`:''}</button><button id="settings-open" class="settings-hamburger" aria-label="Abrir configuración"><span class="line1"></span><span class="line2"></span><span class="line3"></span></button></div></header>
    <div class="pf-stats"><div class="pf-avatar-wrap"><button type="button" class="profile-avatar" id="avatar-view" aria-label="Ver foto de perfil">${avatarUrl?avatarImg(avatarUrl,'Foto de perfil'):initials}</button><button type="button" class="rank-mini" id="rank-open" aria-label="Rango ${esc(myRank.name)}. Ver información"><img src="${myRank.icon}" alt="" width="30" height="30"></button></div><div class="pf-side">${ctx.profile?.username?`<span class="pf-user">${esc(ctx.profile.username)}</span>`:''}<div class="pf-counts"><div><b>${postCount}</b><span>publicaciones</span></div><div><b>${acceptedCount}</b><span>amigos</span></div></div></div></div>
    <div class="profile-actions"><button id="edit-profile" class="btn ghost">Editar perfil</button><button id="membership-open" class="btn ghost">Membresía</button></div>
    <nav class="profile-media-tabs" aria-label="Fotos, videos, progreso y logros">${tabs.map(([k,ic,t])=>`<button data-media="${k}" class="${tab===k?'on':''}" aria-label="${t}" title="${t}">${ic}</button>`).join('')}</nav>
    <div id="pf-body"></div></section>`;
  const body = $('#pf-body',v);
  if (tab === 'progress') mountProgress(body,{activities,workouts});
  else if (tab === 'logros') body.innerHTML = logrosMarkup(logroList,challengeExtra);
  else {
    const isVideo = tab === 'videos', list = (postsRes.data||[]).filter(p=>(p.media_type==='video')===isVideo);
    const cats = [...new Set(list.map(p=>p.module_key).filter(Boolean))];
    const cat = cats.includes(localStorage.getItem(catKey)) ? localStorage.getItem(catKey) : 'all';
    body.innerHTML = `${cats.length>1?`<div class="pf-chips pf-chips--scroll"><button type="button" class="${cat==='all'?'on':''}" data-cat="all">Todo</button>${cats.map(k=>`<button type="button" class="${cat===k?'on':''}" data-cat="${k}">${esc(({running:'Running',cycling:'Ciclismo',swimming:'Natación',plyo:'Pliometría',training:'Gym'})[k]||k)}</button>`).join('')}</div>`:''}<div id="pf-grid"></div>`;
    body.querySelectorAll('[data-cat]').forEach(b=>b.onclick=()=>{localStorage.setItem(catKey,b.dataset.cat);renderProfile(v);});
    mountMediaGrid($('#pf-grid',body),ctx,{posts:list.filter(p=>cat==='all'||p.module_key===cat),own:true,onChange:()=>renderProfile(v),emptyText:isVideo?'Aún no tienes videos. Grábalos al terminar una sesión o súbelos desde Editar perfil.':'Aún no tienes fotos. Toma una al terminar una sesión o súbela desde Editar perfil.'});
  }
  $('#avatar-view',v).onclick=()=>avatarUrl?openPhotoViewer(avatarUrl,ctx.profile?.full_name||''):notify('Aún no tienes foto. Súbela en Editar perfil.','info');
  $('#settings-open',v).onclick=e=>{const button=e.currentTarget;button.classList.add('is-opening');button.disabled=true;setTimeout(()=>renderProfileSettings(v),320);};
  $('#notifications-open',v).onclick=()=>openScreen('notifications', v);
  v.querySelectorAll('[data-media]').forEach(b=>b.onclick=()=>{localStorage.setItem(mediaKey,b.dataset.media);renderProfile(v);});
  $('#membership-open',v).onclick=()=>openScreen('membership', v);
  $('#rank-open',v).onclick=()=>openRankInfo(myRank,accountPts,challengeExtra.points);
  $('#edit-profile',v).onclick=()=>renderEditProfile(v,avatarUrl,initials);
}

function renderEditProfile(v, avatarUrl, initials) {
  v.innerHTML=`<div class="pf-edit-head"><button class="link" id="edit-back" type="button">← Volver al perfil</button><h1>Editar perfil</h1></div>
    <div class="pf-accs">
    <details class="card pf-acc"><summary><b>Foto y nombre</b><small>Cómo te ven los demás</small></summary><form id="profile-form"><div class="edit-avatar"><span class="community-avatar edit-avatar__img">${avatarUrl?avatarImg(avatarUrl,'Foto actual'):esc(initials)}</span><div><b>Foto de perfil</b><small class="muted">Si entraste con Google se usa tu foto de Google hasta que subas otra.</small></div></div><label>Cambiar foto<input id="profile-photo" type="file" accept="image/jpeg,image/png,image/webp"></label><label for="profile-name">Nombre</label><input id="profile-name" value="${esc(ctx.profile?.full_name||'')}" required><label for="profile-username">Nombre de usuario</label><input id="profile-username" value="${esc(ctx.profile?.username||'')}" minlength="3" maxlength="24" pattern="[a-zA-Z0-9_.\-]{3,24}" autocapitalize="none" autocomplete="off" spellcheck="false"><small class="muted" id="username-note">Único en el club. Letras, números, punto, guion y guion bajo.</small><button class="btn">Guardar</button><p class="msg" id="profile-msg"></p></form></details>
    <details class="card pf-acc" id="acc-media"><summary><b>Mis fotos y videos</b><small>Publica, oculta y elige categoría</small></summary><div class="pf-acc__body" data-body></div></details>
    <details class="card pf-acc" id="acc-privacy"><summary><b>Qué pueden ver de mí</b><small>Fotos, videos, progreso y logros</small></summary><div class="pf-acc__body" data-body></div></details>
    <details class="card pf-acc" id="acc-bf"><summary><b>Mejores amigos</b><small>Tu círculo cercano</small></summary><div class="pf-acc__body" data-body></div></details>
    </div>`;
  const lazy=(id,mount)=>{const d=$(id,v);let done=false;d.addEventListener('toggle',()=>{if(d.open&&!done){done=true;mount($('[data-body]',d));}});};
  lazy('#acc-media',box=>mountMediaManager(box,ctx));
  lazy('#acc-privacy',box=>mountPrivacy(box,ctx));
  lazy('#acc-bf',box=>mountBestFriends(box,ctx));
  decorateBackButton($('#edit-back',v));
  $('#edit-back',v).onclick=()=>renderProfile(v);
  $('#profile-form',v).onsubmit=async e=>{e.preventDefault();const msg=$('#profile-msg',v),btn=e.currentTarget.querySelector('.btn');const name=$('#profile-name',v).value.trim(),file=$('#profile-photo',v).files[0];btn.disabled=true;const patch={full_name:name};
    const uname=$('#profile-username',v).value.trim().toLowerCase();let newUser=null;
    if(uname&&uname!==(ctx.profile?.username||'').toLowerCase()){
      if(!/^[a-z0-9_.-]{3,24}$/.test(uname)){msg.textContent='El usuario debe tener de 3 a 24 caracteres: letras, números, punto, guion o guion bajo.';btn.disabled=false;return;}
      const {data:free,error:ue}=await usernameAvailable(uname);
      if(ue){msg.textContent='No se pudo comprobar el usuario: '+ue.message;btn.disabled=false;return;}
      if(free===false){msg.textContent='Ese nombre de usuario ya existe. Elige otro.';btn.disabled=false;return;}
      const {error:se}=await setMyUsername(uname);
      if(se){msg.textContent=/Could not find|does not exist|schema/i.test(se.message)?'Aplica la migración 0030 para cambiar el usuario.':se.message;btn.disabled=false;return;}
      newUser=uname;
    }
    if(file){if(!/^image\/(jpeg|png|webp)$/.test(file.type)){msg.textContent='Usa una imagen JPG, PNG o WebP.';btn.disabled=false;return;}if(file.size>8*1024*1024){msg.textContent='La foto debe pesar menos de 8 MB.';btn.disabled=false;return;}
      const path=`${ctx.user.id}/avatar-${Date.now()}.${file.name.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g,'')||'jpg'}`;const up=await uploadPhoto(path, file);if(up.error){msg.textContent=up.error.message;btn.disabled=false;return;}patch.avatar_path=path;}
    const {error}=await updateProfile(ctx.user.id, patch);if(error){msg.textContent=error.message;btn.disabled=false;return;}Object.assign(ctx.profile,patch);if(newUser)ctx.profile.username=newUser;notify('Perfil actualizado.','success');renderProfile(v);};
  let unTimer=null;const unInput=$('#profile-username',v),unNote=$('#username-note',v);
  unInput.oninput=()=>{clearTimeout(unTimer);const val=unInput.value.trim().toLowerCase();if(!val||val===(ctx.profile?.username||'').toLowerCase()){unNote.textContent='Único en el club. Letras, números, punto, guion y guion bajo.';return;}if(!/^[a-z0-9_.-]{3,24}$/.test(val)){unNote.textContent='De 3 a 24 caracteres: letras, números, punto, guion o guion bajo.';return;}unNote.textContent='Comprobando…';unTimer=setTimeout(async()=>{const {data:free}=await usernameAvailable(val);if(unInput.value.trim().toLowerCase()!==val)return;unNote.textContent=free===false?'Ese nombre de usuario ya existe.':'Disponible.';},350);};
}

function renderMyData(v) {
  const pf=ctx.profile||{};const at=x=>esc(x||'');
  v.innerHTML=`<div class="profile-settings"><button class="link" id="my-data-back">← Volver a Configuración</button><h1>Mis datos</h1><form id="account-data-form" class="card account-login-settings"><h2>Datos personales</h2><label for="ad-name">Nombre completo</label><input id="ad-name" value="${at(pf.full_name)}" maxlength="100" required><label for="ad-user">Usuario</label><input id="ad-user" value="${at(pf.username)}" minlength="3" maxlength="24" pattern="[a-zA-Z0-9_.-]{3,24}" autocomplete="username" required><label for="ad-carnet">Carnet</label><input id="ad-carnet" value="${at(pf.carnet_number)}" maxlength="32" required><label for="ad-phone">Teléfono (8 dígitos)</label><input id="ad-phone" value="${at(pf.recovery_phone)}" inputmode="numeric" maxlength="8" pattern="[0-9]{8}" required><label for="ad-mail">Correo de contacto (opcional)</label><input id="ad-mail" type="email" value="${at(pf.contact_email)}"><button class="btn ghost" type="submit">Guardar datos</button><p class="msg" id="ad-msg" aria-live="polite"></p></form><form id="account-pass-form" class="card account-login-settings"><h2>Cambiar contraseña</h2><label for="ap-new">Nueva contraseña</label><input id="ap-new" type="password" minlength="8" autocomplete="new-password" placeholder="Al menos 8 caracteres" required><button class="btn ghost" type="submit">Cambiar contraseña</button><p class="msg" id="ap-msg" aria-live="polite"></p></form></div>`;
  decorateBackButton($('#my-data-back',v));
  $('#my-data-back',v).onclick=()=>renderProfileSettings(v);
  $('#account-data-form',v).onsubmit=async e=>{
    e.preventDefault();const msg=$('#ad-msg',v);const button=$('#account-data-form button',v);button.disabled=true;msg.className='msg';msg.textContent='Guardando…';
    const row={p_full_name:$('#ad-name',v).value,p_username:$('#ad-user',v).value,p_carnet_number:$('#ad-carnet',v).value,p_recovery_phone:$('#ad-phone',v).value,p_contact_email:$('#ad-mail',v).value};
    const {error}=await updateMyAccount(row);
    button.disabled=false;
    if(error){msg.textContent=/profiles_username_unique|duplicate key/i.test(error.message)?'Ese nombre de usuario ya existe. Elige otro.':error.message;return;}
    const {data:fresh}=await profileById(ctx.user.id);if(fresh)ctx.profile=fresh;
    msg.className='msg ok';msg.textContent='Datos guardados.';
  };
  $('#account-pass-form',v).onsubmit=async e=>{
    e.preventDefault();const msg=$('#ap-msg',v);const button=$('#account-pass-form button',v);button.disabled=true;msg.className='msg';
    const {error}=await updateUser({password:$('#ap-new',v).value});
    button.disabled=false;
    if(error){msg.textContent=error.message;return;}
    $('#ap-new',v).value='';msg.className='msg ok';msg.textContent='Contraseña actualizada.';
  };
}

function renderProfileSettings(v) {
  const saved=localStorage.getItem(`batmon_theme_${ctx.user.id}`)||'light';
  const forced=ctx.themePolicy!=='choice';
  const isDark=(forced?ctx.themePolicy:saved)==='dark';
  v.innerHTML=`<div class="profile-settings"><button class="link" id="settings-back">← Volver al perfil</button><h1>Configuración</h1><section class="theme-preference"><h2 class="theme-setting-title">Tema</h2><label class="theme-switch" aria-label="Cambiar entre tema claro de día y tema oscuro de noche"><input id="user-theme" class="theme-switch__checkbox" type="checkbox" ${isDark?'checked':''} ${forced?'disabled':''}><span class="theme-switch__container" aria-hidden="true"><span class="theme-switch__clouds"></span><span class="theme-switch__stars-container"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 55" fill="none"><path fill-rule="evenodd" clip-rule="evenodd" d="M135.831 3.00688C135.055 3.85027 134.111 4.29946 133 4.35447C134.111 4.40947 135.055 4.85867 135.831 5.71123C136.607 6.55462 136.996 7.56303 136.996 8.72727C136.996 7.95722 137.172 7.25134 137.525 6.59129C137.886 5.93124 138.372 5.39954 138.98 5.00535C139.598 4.60199 140.268 4.39114 141 4.35447C139.88 4.2903 138.936 3.85027 138.16 3.00688C137.384 2.16348 136.996 1.16425 136.996 0C136.996 1.16425 136.607 2.16348 135.831 3.00688ZM31 23.3545C32.1114 23.2995 33.0551 22.8503 33.8313 22.0069C34.6075 21.1635 34.9956 20.1642 34.9956 19C34.9956 20.1642 35.3837 21.1635 36.1599 22.0069C36.9361 22.8503 37.8798 23.2903 39 23.3545C38.2679 23.3911 37.5976 23.602 36.9802 24.0053C36.3716 24.3995 35.8864 24.9312 35.5248 25.5913C35.172 26.2513 34.9956 26.9572 34.9956 27.7273C34.9956 26.563 34.6075 25.5546 33.8313 24.7112C33.0551 23.8587 32.1114 23.4095 31 23.3545ZM0 36.3545C1.11136 36.2995 2.05513 35.8503 2.83131 35.0069C3.6075 34.1635 3.99559 33.1642 3.99559 32C3.99559 33.1642 4.38368 34.1635 5.15987 35.0069C5.93605 35.8503 6.87982 36.2903 8 36.3545C7.26792 36.3911 6.59757 36.602 5.98015 37.0053C5.37155 37.3995 4.88644 37.9312 4.52481 38.5913C4.172 39.2513 3.99559 39.9572 3.99559 40.7273C3.99559 39.563 3.6075 38.5546 2.83131 37.7112C2.05513 36.8587 1.11136 36.4095 0 36.3545ZM56.8313 24.0069C56.0551 24.8503 55.1114 25.2995 54 25.3545C55.1114 25.4095 56.0551 25.8587 56.8313 26.7112C57.6075 27.5546 57.9956 28.563 57.9956 29.7273C57.9956 28.9572 58.172 28.2513 58.5248 27.5913C58.8864 26.9312 59.3716 26.3995 59.9802 26.0053C60.5976 25.602 61.2679 25.3911 62 25.3545C60.8798 25.2903 59.9361 24.8503 59.1599 24.0069C58.3837 23.1635 57.9956 22.1642 57.9956 21C57.9956 22.1642 58.3837 23.1635 59.1599 24.0069C59.9361 24.8503 60.8798 25.2903 62 25.3545ZM81 25.3545C82.1114 25.2995 83.0551 24.8503 83.8313 24.0069C84.6075 23.1635 84.9956 22.1642 84.9956 21C84.9956 22.1642 85.3837 23.1635 86.1599 24.0069C86.9361 24.8503 87.8798 25.2903 89 25.3545C88.2679 25.3911 87.5976 25.602 86.9802 26.0053C86.3716 26.3995 85.8864 26.9312 85.5248 27.5913C85.172 28.2513 84.9956 28.9572 84.9956 29.7273C84.9956 28.563 85.172 28.2513 85.5248 27.5913ZM136 36.3545C137.111 36.2995 138.055 35.8503 138.831 35.0069C139.607 34.1635 139.996 33.1642 139.996 32C139.996 33.1642 140.384 34.1635 141.16 35.0069C141.936 35.8503 142.88 36.2903 144 36.3545C143.268 36.3911 142.598 36.602 141.98 37.0053C141.372 37.3995 140.886 37.9312 140.525 38.5913C140.172 39.2513 139.996 39.9572 139.996 40.7273C139.996 39.563 139.607 38.5546 138.831 37.7112C138.055 36.8587 137.111 36.4095 136 36.3545ZM101.831 49.0069C101.055 49.8503 100.111 50.2995 99 50.3545C100.111 50.4095 101.055 50.8587 101.831 51.7112C102.607 52.5546 102.996 53.563 102.996 54.7273C102.996 53.9572 103.172 53.2513 103.525 52.5913C103.886 51.9312 104.372 51.3995 104.98 51.0053C105.598 50.602 106.268 50.3911 107 50.3545C105.88 50.2903 104.936 49.8503 104.16 49.0069C103.384 48.1635 102.996 47.1642 102.996 46C102.996 47.1642 102.607 48.1635 101.831 49.0069Z" fill="currentColor"/></svg></span><span class="theme-switch__circle-container"><span class="theme-switch__sun-moon-container"><span class="theme-switch__moon"><i class="theme-switch__spot"></i><i class="theme-switch__spot"></i><i class="theme-switch__spot"></i></span></span></span></span></label></section>${ctx.isAdmin?'<a class="btn ghost settings-admin" href="/admin.html">Administración</a>':''}<button id="settings-logout" class="btn ghost settings-logout">Cerrar sesión</button><a class="link" style="display:block;text-align:center;margin-top:16px" href="/privacidad.html" target="_blank" rel="noopener">Política de privacidad</a></div>`;
  decorateBackButton($('#settings-back',v));
  $('#settings-back',v).onclick=()=>renderProfile(v);
  $('#user-theme',v).onchange=e=>{const theme=e.target.checked?'dark':'light';localStorage.setItem(`batmon_theme_${ctx.user.id}`,theme);applyTheme(theme);};
  const dataButton=document.createElement('button');dataButton.type='button';dataButton.id='settings-my-data';dataButton.className='btn ghost settings-my-data';dataButton.textContent='Mis datos';
  $('h1',v).insertAdjacentElement('afterend',dataButton);
  dataButton.onclick=()=>renderMyData(v);
  if(ctx.isSuper){ // solo el dueño de la app
    const owner=document.createElement('a');owner.className='btn settings-my-data';owner.href='/admin.html#superadmin';owner.textContent='Súper Admin';
    dataButton.insertAdjacentElement('afterend',owner);
  }
  $('#settings-logout',v).onclick=async()=>{if(window.confirm('¿Seguro que quieres cerrar sesión?')) await signOut();};
}
