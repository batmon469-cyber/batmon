import { showLoadError, startResilience } from './core/resilience.js';
import './app.css';
import { initDropdowns } from './core/dropdown.js';
import { decorateBackButton } from './ui/back-button.js';
import { showDelayedLoading, monthStart, today, notify } from './core/common.js';
import { lazy } from './core/lazy.js';
import { hasMemberIdentity, showProfileSetup, enablePasswordToggles, showLogin } from './features/auth/auth.js';
import { autoEnhanceFileInputs } from './ui/upload-field.js';
import { view, setCtx, ctx } from './shell/state.js';
import { applyTheme } from './features/profile/theme.js';
import { TABS, TRAINING_MODULES } from './config/navigation.js';
import { renderTrainingHub } from './features/training/hub.js';
import { renderHome } from './features/home/home.js';
import { showNewPassword } from './features/auth/new-password.js';
import { syncGoogleAvatar } from './core/avatar.js';
import { $, esc } from './core/dom.js';
import { registerScreens } from './core/router.js';
import { hasFreeAccess, membershipState } from './core/membership/rules.js';
import { membershipRows, onAuthChange, signOut } from './core/session/data.js';
import { appStatus, isSuperAdmin } from './core/billing/data.js';
import { startBillingWatch } from './ui/billing-watch.js'; // trae también ui/billing.css
import { showLockScreen } from './ui/lock-screen.js';
import { appModules, themePolicy, userModules } from './core/settings/data.js';
import { clearSnapshot, hasStoredSession, keepForOffline, readSnapshot, saveSnapshot, withTimeout } from './core/offline.js';
import { getSession } from './core/session/data.js';
import { hasActiveRun } from './features/running/running-tracker.js';
import { flushPending } from './features/running/run-outbox.js';
import { profileById } from './core/profile/data.js';

// Inicio y acceso van en la descarga inicial; el resto llega al abrirlo.
const runningScreen = () => import('./features/running/ui.js');
const renderRunning = lazy(runningScreen, 'renderRunning');
const renderPlyo = lazy(() => import('./features/plyo/ui.js'), 'renderPlyo');
const renderTraining = lazy(() => import('./features/training/training.js'), 'renderTraining');
const renderCommunity = lazy(() => import('./features/club/community.js'), 'renderCommunity');
const renderEventPage = lazy(() => import('./features/club/club-pages.js'), 'renderEventPage');
const renderChallengePage = lazy(() => import('./features/club/club-pages.js'), 'renderChallengePage');
const renderPublicProfile = lazy(() => import('./features/profile/profile-ui.js'), 'renderPublicProfile');
const renderProfile = lazy(() => import('./features/profile/own-profile.js'), 'renderProfile');
const renderMembership = lazy(() => import('./features/membership/membership.js'), 'renderMembership');
const renderNotifications = lazy(() => import('./features/notifications/notifications.js'), 'renderNotifications');

// Pantallas que una función puede pedir a otra.
registerScreens({ profile: renderProfile, notifications: renderNotifications, membership: renderMembership });

/* ---------------- Shell con pestañas ---------------- */
let stopWatch = () => {};
const goAdmin = (hash) => { location.href = `/admin.html#${hash}`; };
async function boot(user) {
  leaveOffline();
  const stopLoading=showDelayedLoading(view);
  const remembered = readSnapshot()?.user.id === user.id ? readSnapshot() : null;
  try {
  const requests = Promise.all([
    profileById(user.id),
    membershipRows(user.id),
    userModules(user.id),
    appModules(),
    themePolicy(),
    appStatus(),
    isSuperAdmin(),
  ]);
  // Con datos recordados no se espera para siempre a un servidor que no contesta.
  const [{ data: profile, error: profileError }, { data: memberships, error: membershipError }, { data: moduleRows }, { data: globalRows }, { data: appearance }, status, isSuper] = await (remembered ? withTimeout(requests, 12000) : requests);
  // Sin esto, un fallo de red mandaba a un socio ya registrado a «completar su perfil».
  if (profileError && profileError.code !== 'PGRST116') throw profileError;
  if (membershipError) throw membershipError;
  // Alquiler de la app: cortada = no se entra; en pausa = se ve pero no se anota. El dueño nunca queda fuera.
  const mode = isSuper ? 'open' : status?.mode || 'open';
  const manager = Boolean(status?.today) && !isSuper;
  const watch = () => { stopWatch(); stopWatch = startBillingWatch({ userId: user.id, status, manager, isSuper, anchor: view, goTo: goAdmin }); };
  if (mode === 'blocked') {
    clearSnapshot();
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
  setCtx({ user, profile, isSuper, paused, isAdmin: ['admin', 'socio'].includes(profile?.role), canRegister: !paused && (['admin', 'socio'].includes(profile?.role) || membershipState(memberships).active || hasFreeAccess(profile, today())), modules, themePolicy: appearance?.theme_policy || 'choice' });
  applyTheme();
  if (!hasMemberIdentity(profile)) {
    $('#tabs').hidden = true;
    stopLoading();
    showProfileSetup(view, user, profile || {}, () => boot(user));
    return;
  }
  saveSnapshot(ctx);
  $('#tabs').hidden = false;
  renderTabs();
  stopLoading();
  openLiveRun(user.id, modules.running);
  route();
  watch();
  // Running se descarga por adelantado para que se pueda correr aunque después no haya servidor.
  (modules.running ? runningScreen() : Promise.resolve()).then(keepForOffline).catch(() => {});
  flushPending(user.id);
  } catch (error) {
    stopLoading();
    if (remembered) startOffline(remembered);
    else showLoadError(view, 'la app', error);
  }
}

// Si el teléfono cerró la app en plena carrera, se vuelve directo a Running para seguir contando.
function openLiveRun(userId, enabled) {
  if (enabled && hasActiveRun(userId) && location.hash !== '#running') history.replaceState(null, '', '#running');
}

/* ---------------- Sin servidor: solo Running, con lo recordado del último arranque ---------------- */
let offlineBar = null, offlineRetry = null;
function startOffline(snapshot) {
  stopWatch();
  leaveOffline();
  setCtx({ ...snapshot, isSuper: false, offline: true });
  applyTheme();
  $('#tabs').hidden = true;
  offlineBar = document.createElement('div');
  offlineBar.className = 'card warn offline-bar';
  offlineBar.setAttribute('role', 'status');
  offlineBar.innerHTML = '<p><b>Sin conexión con el servidor.</b> Puedes correr: todo se guarda en este teléfono y se sube cuando vuelva.</p><button type="button" class="btn sm">Reintentar</button>';
  offlineBar.querySelector('button').onclick = () => reconnect(true);
  view.before(offlineBar);
  history.replaceState(null, '', '#running');
  route();
  offlineRetry = setInterval(reconnect, 30000);
}
function leaveOffline() { clearInterval(offlineRetry); offlineBar?.remove(); offlineBar = null; }
async function reconnect(asked = false) {
  // No se redibuja mientras estás rellenando la revisión de una carrera.
  if (!ctx?.offline || (!asked && busyReviewing())) return;
  try {
    const { data } = await withTimeout(getSession(), 10000);
    const user = data.session?.user;
    const check = user ? await withTimeout(profileById(user.id), 8000) : null;
    if (check && !check.error && ctx?.offline) { booted = user.id; boot(user); return; }
  } catch { /* sigue sin servidor */ }
  if (asked) notify('El servidor todavía no responde. Se vuelve a intentar solo.', 'info');
}
const busyReviewing = () => Boolean(view.querySelector('#run-review-form, dialog[open]'));
window.addEventListener('online', () => reconnect());

function renderTabs() {
  $('#tabs').innerHTML = TABS.filter(([key]) => key !== 'training' || TRAINING_MODULES.some(({ key: moduleKey }) => ctx.modules[moduleKey]))
    .map(([h, t, icon]) => `<a href="#${h}" aria-label="${t}" aria-current="false"><span class="tab-icon">${icon}</span><span class="tab-label">${t}</span></a>`).join('');
}

let moduleBack = null;
new MutationObserver(() => { if (moduleBack && view.firstElementChild !== moduleBack) view.prepend(moduleBack); }).observe(view, { childList: true });

function route() {
  if (!ctx) return;
  if (ctx.offline) { renderRunning(view, ctx, 'running').catch((e) => showLoadError(view, 'Running', e)); return; }
  if (location.hash.slice(1) !== 'running') document.body.classList.remove('run-takeover');
  moduleBack = null;
  const rawHash = (location.hash.slice(1) || 'inicio');
  const pageMatch = rawHash.match(/^(evento|reto|perfil)\/([\w-]+)$/);
  if (pageMatch) {
    const origin = pageMatch[1] === 'reto' ? 'club' : pageMatch[1] === 'perfil' ? (sessionStorage.getItem('batmon_profile_from') || 'club') : (sessionStorage.getItem('batmon_event_from') || 'club');
    document.querySelectorAll('#tabs a').forEach((a) => { const on = a.getAttribute('href') === '#' + origin; a.classList.toggle('on', on); a.setAttribute('aria-current', on ? 'page' : 'false'); });
    const stop = showDelayedLoading(view);
    window.scrollTo(0, 0);
    Promise.resolve().then(() => (pageMatch[1] === 'evento' ? renderEventPage : pageMatch[1] === 'perfil' ? renderPublicProfile : renderChallengePage)(view, ctx, pageMatch[2])).then(stop).catch((e) => { stop(); showLoadError(view, 'la página', e); });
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
  const asked = location.hash;
  Promise.resolve().then(()=>fn(view, ctx)).then(() => {
    stopLoading();
    if (location.hash !== asked) return;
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
  }).catch((e) => { stopLoading();view.innerHTML = `<p class="msg">Error: ${esc(e.message)}</p>`; });
}
/* ---------------- Arranque: sesión persistente ---------------- */
$('#tabs').innerHTML = TABS.map(([h, t, icon]) => `<a href="#${h}" aria-label="${t}" aria-current="false"><span class="tab-icon">${icon}</span><span class="tab-label">${t}</span></a>`).join('');
window.addEventListener('hashchange', route);
enablePasswordToggles(view);
initDropdowns();

let booted = null;
onAuthChange((event, session) => {
  if (!session) {
    booted = null;
    const snapshot = readSnapshot();
    // Sin sesión pero con ella aún guardada: no se pudo renovar por falta de servidor, no es un cierre de sesión.
    if (event !== 'SIGNED_OUT' && snapshot && hasStoredSession()) { if (!ctx?.offline) startOffline(snapshot); return; }
    clearSnapshot(); leaveOffline(); stopWatch(); setCtx(null); showLogin(view); return;
  }
  if (ctx?.offline && busyReviewing()) return;                    // no borrar lo que estás escribiendo
  if (booted !== session.user.id) { booted = session.user.id; boot(session.user); }  // evita recargar en cada refresh de token
});
// Renovar la sesión sin servidor puede tardar medio minuto: se abre antes el modo sin conexión.
setTimeout(() => { const snapshot = readSnapshot(); if (!booted && !ctx && snapshot && hasStoredSession()) startOffline(snapshot); }, navigator.onLine ? 7000 : 800);
onAuthChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY' && session) showNewPassword();
});
autoEnhanceFileInputs();
startResilience();
