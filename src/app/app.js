import { showLoadError, startResilience } from './core/resilience.js';
import './app.css';
import { initDropdowns } from './core/dropdown.js';
import { decorateBackButton } from './ui/back-button.js';
import { showDelayedLoading, monthStart, today } from './core/common.js';
import { renderRunning } from './features/running/ui.js';
import { renderPlyo } from './features/plyo/ui.js';
import { renderTraining } from './features/training/training.js';
import { renderCommunity } from './features/club/community.js';
import { renderEventPage, renderChallengePage } from './features/club/club-pages.js';
import { hasMemberIdentity, showProfileSetup, enablePasswordToggles, showLogin } from './features/auth/auth.js';
import { renderPublicProfile } from './features/profile/profile-ui.js';
import { autoEnhanceFileInputs } from './ui/upload-field.js';
import { view, setCtx, ctx } from './shell/state.js';
import { applyTheme } from './features/profile/theme.js';
import { TABS, TRAINING_MODULES } from './config/navigation.js';
import { renderTrainingHub } from './features/training/hub.js';
import { renderMembership } from './features/membership/membership.js';
import { renderHome } from './features/home/home.js';
import { renderProfile } from './features/profile/own-profile.js';
import { showNewPassword } from './features/auth/new-password.js';
import { syncGoogleAvatar } from './core/avatar.js';
import { $, esc } from './core/dom.js';
import { registerScreens } from './core/router.js';
import { renderNotifications } from './features/notifications/notifications.js';
import { membershipStatus, onAuthChange, signOut } from './core/session/data.js';
import { appStatus, isSuperAdmin } from './core/billing/data.js';
import { startBillingWatch } from './ui/billing-watch.js'; // trae también ui/billing.css
import { showLockScreen } from './ui/lock-screen.js';
import { appModules, themePolicy, userModules } from './core/settings/data.js';
import { profileById } from './core/profile/data.js';

// Pantallas que una función puede pedir a otra.
registerScreens({ profile: renderProfile, notifications: renderNotifications, membership: renderMembership });

/* ---------------- Shell con pestañas ---------------- */
let stopWatch = () => {};
const goAdmin = (hash) => { location.href = `/admin.html#${hash}`; };
async function boot(user) {
  const stopLoading=showDelayedLoading(view);
  try {
  const [{ data: profile, error: profileError }, { data: membership, error: membershipError }, { data: moduleRows }, { data: globalRows }, { data: appearance }, status, isSuper] = await Promise.all([
    profileById(user.id),
    membershipStatus(user.id),
    userModules(user.id),
    appModules(),
    themePolicy(),
    appStatus(),
    isSuperAdmin(),
  ]);
  // Sin esto, un fallo de red mandaba a un socio ya registrado a «completar su perfil».
  if (profileError && profileError.code !== 'PGRST116') throw profileError;
  if (membershipError) throw membershipError;
  // Alquiler de la app: cortada = no se entra; en pausa = se ve pero no se anota. El dueño nunca queda fuera.
  const mode = isSuper ? 'open' : status?.mode || 'open';
  const manager = Boolean(status?.today) && !isSuper;
  const watch = () => { stopWatch(); stopWatch = startBillingWatch({ userId: user.id, status, manager, isSuper, anchor: view, goTo: goAdmin }); };
  if (mode === 'blocked') {
    setCtx(null);
    $('#tabs').hidden = true;
    stopLoading();
    showLockScreen(view, { manager, onPay: () => goAdmin('pagos/app'), onSignOut: () => signOut() });
    watch();
    return;
  }
  const globals = Object.fromEntries(['running','cycling','swimming','plyo','training'].map(key => [key, true]));
  (globalRows || []).forEach(row => { globals[row.module_key] = row.enabled; });
  const members = Object.fromEntries((moduleRows || []).map(row => [row.module_key, row.enabled]));
  const modules = Object.fromEntries(Object.keys(globals).map(key => [key, globals[key] && members[key] !== false]));
  await syncGoogleAvatar(user, profile);
  const paused = mode === 'paused';
  setCtx({ user, profile, isSuper, paused, isAdmin: ['admin', 'socio'].includes(profile?.role), canRegister: !paused && (['admin', 'socio'].includes(profile?.role) || membership?.status === 'approved' || (!!profile?.access_override && (!profile?.access_until || profile.access_until >= new Date().toISOString().slice(0, 10)))), modules, themePolicy: appearance?.theme_policy || 'choice' });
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
  watch();
  } catch (error) {
    stopLoading();
    showLoadError(view, 'la app', error);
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
onAuthChange((_ev, session) => {
  if (!session) { booted = null; stopWatch(); setCtx(null); showLogin(view); return; }
  if (booted !== session.user.id) { booted = session.user.id; boot(session.user); }  // evita recargar en cada refresh de token
});
onAuthChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY' && session) showNewPassword();
});
void today;
autoEnhanceFileInputs();
startResilience();
