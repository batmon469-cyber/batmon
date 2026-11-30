import { showLoadError, startResilience } from './core/resilience.js';
import { initDropdowns } from './core/dropdown.js';
import './app.css';
import { autoEnhanceFileInputs } from './ui/upload-field.js';
import { showDelayedLoading } from './core/common.js';
import { TABS } from './admin/sections.js';
import { isOwner, can } from './admin/shared.js';
import { view, setMe, me, billing } from './admin/state.js';
import { startBillingWatch } from './ui/billing-watch.js';
import { showLockScreen } from './ui/lock-screen.js';
import { appStatus, isSuperAdmin } from './core/billing/data.js';
import { initialsOf } from './ui/avatar.js';
import { $, esc } from './core/dom.js';
import { getProfile, getSession, signOut } from './core/session/data.js';
import { signedMediaUrl } from './core/media/data.js';
import { themePolicy } from './core/settings/data.js';
import { lazy } from './core/lazy.js';

// Cada sección se descarga al abrirla.
const pagos = lazy(() => import('./admin/pages/pagos.js'), 'pagos');
const clientes = lazy(() => import('./admin/pages/personas.js'), 'clientes');
const socios = lazy(() => import('./admin/pages/personas.js'), 'socios');
const modulos = lazy(() => import('./admin/pages/modulos.js'), 'modulos');
const ejercicios = lazy(() => import('./admin/pages/ejercicios.js'), 'ejercicios');
const eventos = lazy(() => import('./admin/pages/eventos.js'), 'eventos');
const retos = lazy(() => import('./admin/pages/retos.js'), 'retos');
const superadmin = lazy(() => import('./admin/pages/superadmin.js'), 'superadmin');
const appPago = lazy(() => import('./admin/pages/app-pago.js'), 'appPago');

/* ------------------------------- Shell ------------------------------- */
const PAGES = { pagos, clientes, socios, modulos, ejercicios, eventos, superadmin, retos };

const isStaff = () => ['admin', 'socio'].includes(me?.role);
const allowedTabs = () => TABS.filter(([h]) => (h === 'superadmin' ? billing.isSuper : isStaff() && (h === 'socios' ? isOwner() : can(h))));

function route() {
  const allowed = allowedTabs().map(([h]) => h);
  if (!allowed.length) { $('#body').innerHTML = '<h2>Sin permisos</h2><p class="muted">Aún no tienes permisos asignados en el panel. Pídele al administrador que te los active.</p>'; return; }
  const asked = location.hash.slice(1).split('/')[0], t = PAGES[asked] && allowed.includes(asked) ? asked : allowed[0];
  document.querySelectorAll('#tabs a').forEach((a) => {
    const active = a.getAttribute('href') === '#' + t;
    a.classList.toggle('on', active);
    a.setAttribute('aria-current', active ? 'page' : 'false');
  });
  const stopLoading=showDelayedLoading($('#body'));
  PAGES[t]().then(stopLoading).catch((e) => { stopLoading();$('#body').innerHTML = `<p class="msg">Error: ${esc(e.message)}</p>`; });
}
initDropdowns();

async function init() {
  const stopLoading=showDelayedLoading(view);
  try {
    const { data: { session } } = await getSession();
    if (!session) { stopLoading();location.href = '/app.html'; return; }
    const { data: appearance } = await themePolicy();
    const theme = appearance?.theme_policy === 'choice' ? localStorage.getItem(`batmon_theme_${session.user.id}`) || 'light' : appearance?.theme_policy || 'light';
    document.body.dataset.theme = theme;
    const [profile, status, isSuper] = await Promise.all([getProfile(session.user.id), appStatus(), isSuperAdmin()]);
    if (!profile) throw new Error('No llegó tu perfil.');
    setMe(profile);
    Object.assign(billing, { status, isSuper });
    if (!isStaff() && !isSuper) { stopLoading();view.innerHTML = '<h1>Sin acceso</h1><p class="muted">Esta sección es solo para el equipo del club.</p>'; return; }
    const adminName=me.full_name||session.user.user_metadata?.full_name||session.user.email||'Administrador';
    const nameNode=$('#admin-header-name');
    const avatarNode=$('#admin-header-avatar');
    if(nameNode)nameNode.textContent=adminName;
    if(avatarNode){
      const initials=initialsOf(adminName);
      avatarNode.textContent=initials;
      let photo='';
      if(me.avatar_path){
        const {data:avatar}=await signedMediaUrl(me.avatar_path, 3600);
        photo=avatar?.signedUrl||'';
      }
      const um=session.user.user_metadata||{};
      if(!photo)photo=um.avatar_url||um.picture||'';
      if(photo)avatarNode.innerHTML=`<img src="${esc(photo)}" alt="Foto de ${esc(adminName)}" referrerpolicy="no-referrer">`;
    }
    stopLoading();
    // App cortada: quien paga solo ve la pantalla de pago; el resto del equipo, el aviso.
    if (status?.mode === 'blocked' && !isSuper) { showLocked(session.user.id); return; }
    view.innerHTML = '<div id="body"></div>';
    $('#tabs').hidden = false;
    $('#tabs').innerHTML = allowedTabs().map(([h, t, icon]) => `<a href="#${h}" aria-label="${t}" aria-current="false"><span class="tab-icon">${icon}</span><span class="tab-label">${t}</span></a>`).join('');
    window.addEventListener('hashchange', route);
    route();
    watch(session.user.id);
  } catch (error) {
    stopLoading();
    showLoadError(view, 'Administración', error);
  }
}
const watch = (userId) => startBillingWatch({ userId, status: billing.status, manager: isStaff() && can('pagos'), isSuper: billing.isSuper, anchor: view, goTo: (hash) => { location.hash = hash; } });

function showLocked(userId) {
  const manager = isStaff() && can('pagos');
  const pay = () => { view.innerHTML = '<div id="body"></div>'; void appPago($('#body')); };
  if (manager && location.hash === '#pagos/app') pay();
  else showLockScreen(view, { manager, onPay: pay, onSignOut: async () => { await signOut(); location.href = '/app.html'; } });
  startBillingWatch({ userId, status: billing.status, manager, isSuper: false, anchor: view, goTo: pay });
}
init();
autoEnhanceFileInputs();
startResilience();
