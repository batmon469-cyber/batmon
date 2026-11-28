import './app.css';
import { initDropdowns } from './core/dropdown.js';
import { decorateBackButton } from './ui/back-button.js';
import { supabase, $, esc } from '../supabase.js';
import { showDelayedLoading, monthStart, today } from './core/common.js';
import { renderRunning } from './features/running/running.js';
import { renderPlyo } from './features/plyo/plyo.js';
import { renderTraining } from './features/training/training.js';
import { renderCommunity } from './features/club/community.js';
import { renderEventPage, renderChallengePage } from './features/club/club-pages.js';
import { hasMemberIdentity, showProfileSetup, enablePasswordToggles, showLogin } from './features/auth/auth.js';
import { renderPublicProfile } from './features/profile/profile-ui.js';
import { autoEnhanceFileInputs } from './ui/upload-field.js';
import { syncGoogleAvatar } from './features/profile/avatar.js';
import { view, setCtx, ctx } from './shell/state.js';
import { applyTheme } from './features/profile/theme.js';
import { TABS, TRAINING_MODULES } from './config/navigation.js';
import { renderTrainingHub } from './features/training/hub.js';
import { renderMembership } from './features/membership/membership.js';
import { renderHome } from './features/home/home.js';
import { renderProfile } from './features/profile/own-profile.js';
import { showNewPassword } from './features/auth/new-password.js';

/* ---------------- Shell con pestañas ---------------- */
async function boot(user) {
  const stopLoading=showDelayedLoading(view);
  try {
  const [{ data: profile }, { data: membership }, { data: moduleRows }, { data: globalRows }, { data: appearance }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).single(),
    supabase.from('memberships').select('status').eq('user_id', user.id).eq('period', monthStart()).order('created_at', { ascending: false }).limit(1).maybeSingle(),
    supabase.from('profile_modules').select('module_key, enabled').eq('user_id', user.id),
    supabase.from('app_modules').select('module_key,enabled'),
    supabase.from('site_settings').select('theme_policy').eq('id',true).maybeSingle(),
  ]);
  const globals = Object.fromEntries(['running','cycling','swimming','plyo','training'].map(key => [key, true]));
  (globalRows || []).forEach(row => { globals[row.module_key] = row.enabled; });
  const members = Object.fromEntries((moduleRows || []).map(row => [row.module_key, row.enabled]));
  const modules = Object.fromEntries(Object.keys(globals).map(key => [key, globals[key] && members[key] !== false]));
  await syncGoogleAvatar(user, profile);
  setCtx({ user, profile, isAdmin: ['admin', 'socio'].includes(profile?.role), canRegister: ['admin', 'socio'].includes(profile?.role) || membership?.status === 'approved' || (!!profile?.access_override && (!profile?.access_until || profile.access_until >= new Date().toISOString().slice(0, 10))), modules, themePolicy: appearance?.theme_policy || 'choice' });
  applyTheme();
  if (!hasMemberIdentity(profile)) {
    $('#tabs').hidden = true;
    stopLoading();
    showProfileSetup(view, user, profile || {}, () => boot(user));
    return;
  }
  $('#tabs').hidden = false;
  renderTabs();
  stopLoading();
  route();
  } catch (error) {
    stopLoading();
    view.innerHTML=`<p class="msg">No se pudo cargar la app: ${esc(error.message)}</p>`;
  }
}

function renderTabs() {
  $('#tabs').innerHTML = TABS.filter(([key]) => key !== 'training' || TRAINING_MODULES.some(({ key: moduleKey }) => ctx.modules[moduleKey]))
    .map(([h, t, icon]) => `<a href="#${h}" aria-label="${t}" aria-current="false"><span class="tab-icon">${icon}</span><span class="tab-label">${t}</span></a>`).join('');
}

let moduleBack = null;

new MutationObserver(() => { if (moduleBack && view.firstElementChild !== moduleBack) view.prepend(moduleBack); }).observe(view, { childList: true });

function route() {
  if (!ctx) return;
  if (location.hash.slice(1) !== 'running') document.body.classList.remove('run-takeover');
  moduleBack = null;
  const rawHash = (location.hash.slice(1) || 'inicio');
  const pageMatch = rawHash.match(/^(evento|reto|perfil)\/([\w-]+)$/);
  if (pageMatch) {
    const origin = pageMatch[1] === 'reto' ? 'club' : pageMatch[1] === 'perfil' ? (sessionStorage.getItem('batmon_profile_from') || 'club') : (sessionStorage.getItem('batmon_event_from') || 'club');
    document.querySelectorAll('#tabs a').forEach((a) => { const on = a.getAttribute('href') === '#' + origin; a.classList.toggle('on', on); a.setAttribute('aria-current', on ? 'page' : 'false'); });
    const stop = showDelayedLoading(view);
    window.scrollTo(0, 0);
    Promise.resolve().then(() => (pageMatch[1] === 'evento' ? renderEventPage : pageMatch[1] === 'perfil' ? renderPublicProfile : renderChallengePage)(view, ctx, pageMatch[2])).then(stop);
    return;
  }
  const tab = rawHash;
  const isTrainingRoute = tab === 'training' || TRAINING_MODULES.some((item) => item.route === tab);
  document.querySelectorAll('#tabs a').forEach((a) => {
    const href = a.getAttribute('href');
    const active = href === '#' + (tab === 'membresia' ? 'perfil' : tab) || (href === '#training' && isTrainingRoute);
    a.classList.toggle('on', active);
    a.setAttribute('aria-current', active ? 'page' : 'false');
  });
  if (tab === 'training') {
    const stopLoading = showDelayedLoading(view);
    Promise.resolve().then(renderTrainingHub).then(stopLoading);
    return;
  }
  const moduleKey = { running: 'running', cycling: 'cycling', swimming: 'swimming', plyo: 'plyo', gym: 'training' }[tab];
  if (moduleKey && !ctx.modules[moduleKey]) {
    const title = TRAINING_MODULES.find(({ route }) => route === tab)?.title || 'Entrenamiento';
    view.innerHTML = `<h1>${title}</h1><div class="card warn">Este módulo está desactivado para tu cuenta. Consulta con el administrador del club.</div><a class="btn ghost" href="#training">Ver disciplinas disponibles</a>`;
    return;
  }
  const fn = { membresia: renderMembership, inicio: renderHome, club: renderCommunity, running: () => renderRunning(view, ctx, 'running'), cycling: () => renderRunning(view, ctx, 'cycling'), swimming: () => renderRunning(view, ctx, 'swimming'), plyo: renderPlyo, gym: renderTraining, perfil: renderProfile }[tab] || renderHome;
  const stopLoading=showDelayedLoading(view);
  Promise.resolve().then(()=>fn(view, ctx)).then(() => {
    if (moduleKey && !['running', 'cycling', 'swimming'].includes(tab)) {
      const back = document.createElement('button');
      back.type = 'button';
      back.className = 'training-back-button module-back';
      back.id = 'module-back';
      back.textContent = '← Todas las disciplinas';
      decorateBackButton(back, 'Todas las disciplinas', true);
      back.addEventListener('click', () => { location.hash = '#training'; });
      // El módulo vuelve a dibujar su contenido muchas veces y borraría el botón: se repone si desaparece.
      moduleBack = back;
      view.prepend(back);
    }
    stopLoading();
  }).catch((e) => { stopLoading();view.innerHTML = `<p class="msg">Error: ${esc(e.message)}</p>`; });
}

/* ---------------- Arranque: sesión persistente ---------------- */
$('#tabs').innerHTML = TABS.map(([h, t, icon]) => `<a href="#${h}" aria-label="${t}" aria-current="false"><span class="tab-icon">${icon}</span><span class="tab-label">${t}</span></a>`).join('');

window.addEventListener('hashchange', route);

enablePasswordToggles(view);

initDropdowns();

let booted = null;

supabase.auth.onAuthStateChange((_ev, session) => {
  if (!session) { booted = null; setCtx(null); showLogin(view); return; }
  if (booted !== session.user.id) { booted = session.user.id; boot(session.user); }  // evita recargar en cada refresh de token
});

supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY' && session) showNewPassword();
});

void today;

autoEnhanceFileInputs();
