// Arnés de desarrollo: la app completa con datos falsos (no entra en el build ni toca Supabase).
// Uso: npm run dev → /tests/harness/ (app) o /tests/harness/?admin (panel).
// Comprobar que un cambio no altera la interfaz:
//   antes:   await snapshot('antes')
//   después: await compare('antes')
import { supabase } from '/src/supabase.js';
import { fixtures, rpcs, session, user } from './fixtures.js';

const admin = location.search.includes('admin');
// Alquiler de la app: ?club entra como administrador sin ser el dueño; ?dias=-3 mueve el vencimiento; ?modo=paused|blocked.
const params = new URLSearchParams(location.search);
if (params.has('club')) rpcs.is_super_admin = false;
if (params.has('dias')) rpcs.app_status.paid_until = new Date(Date.parse(rpcs.app_status.today) + Number(params.get('dias')) * 86400000).toISOString().slice(0, 10);
if (params.has('prorroga')) rpcs.app_status.extended_until = new Date(Date.parse(rpcs.app_status.today) + Number(params.get('prorroga')) * 86400000).toISOString().slice(0, 10);
if (params.has('modo')) rpcs.app_status.mode = rpcs.app_status.manual = params.get('modo');
// Cada consulta que la pantalla ejecuta queda anotada: así se comprueba que mover código no cambió lo que se pide.
let log = [];
const text = (v) => JSON.stringify(v, (_, x) => (x instanceof Blob ? 'blob' : typeof x === 'function' ? 'fn' : x));
const query = (data, trace) => {
  const proxy = new Proxy(function () {}, {
    get(_, key) {
      if (key === 'then') return (resolve) => { log.push(trace); resolve({ data, error: null, count: Array.isArray(data) ? data.length : 0 }); };
      return (...args) => query(key === 'single' || key === 'maybeSingle' ? (Array.isArray(data) ? data[0] || null : data) : data, `${trace}.${String(key)}(${args.map(text).join(',')})`);
    },
  });
  return proxy;
};
supabase.from = (table) => query(fixtures[table] || [], `from(${table})`);
supabase.rpc = (name, args) => query(name in rpcs ? rpcs[name] : name === 'admin_member_overview' ? fixtures.profiles.map((p) => ({ ...p, total_km: 10, plyo_sessions: 2, membership: 'approved' })) : [], `rpc(${name},${text(args)})`);
Object.defineProperty(supabase, 'storage', { value: { from: (bucket) => query(null, `storage(${bucket})`) }, configurable: true });
Object.defineProperty(supabase, 'functions', { value: query(null, 'functions'), configurable: true });
supabase.auth.getSession = async () => ({ data: { session }, error: null });
supabase.auth.getUser = async () => ({ data: { user }, error: null });
supabase.auth.onAuthStateChange = (cb) => { setTimeout(() => cb('INITIAL_SESSION', session), 0); return { data: { subscription: { unsubscribe() {} } } }; };

// El mismo armazón HTML que las páginas reales.
const page = new DOMParser().parseFromString(await (await fetch(admin ? '/admin.html' : '/app.html')).text(), 'text/html');
page.querySelectorAll('script').forEach((s) => s.remove());
document.body.insertAdjacentHTML('afterbegin', page.body.innerHTML);
await import(/* @vite-ignore */ admin ? '/src/app/admin.js' : '/src/app/app.js');

/* ---------- Fotografía de estilos ---------- */
const PROPS = ['display', 'position', 'width', 'height', 'top', 'left', 'right', 'bottom', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
  'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'border-top-width', 'border-top-style', 'border-top-color', 'border-bottom-width', 'border-bottom-color',
  'border-top-left-radius', 'border-bottom-right-radius', 'box-shadow', 'background-color', 'background-image', 'color', 'font-family', 'font-size', 'font-weight',
  'line-height', 'letter-spacing', 'text-transform', 'text-align', 'opacity', 'z-index', 'flex', 'align-items', 'justify-content', 'gap', 'grid-template-columns',
  'transform', 'filter', 'overflow-x', 'overflow-y', 'outline-style', 'fill', 'stroke'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Espera a que la pantalla deje de cambiar. */
const settle = (quiet = 350, max = 3500) => new Promise((resolve) => {
  let timer = setTimeout(done, quiet);
  const limit = setTimeout(done, max);
  const watch = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(done, quiet); });
  watch.observe(document.body, { childList: true, subtree: true });
  function done() { watch.disconnect(); clearTimeout(timer); clearTimeout(limit); resolve(); }
});
const freeze = document.createElement('style');
freeze.textContent = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}';

/** Quita diferencias que no se ven (URLs temporales, comillas y respaldo de la fuente). */
function clean(prop, value) {
  const text = value.replace(/blob:[^")]+/g, 'blob');
  return prop === 'font-family' ? text.replace(/["']/g, '').replace(/, sans-serif$/, '') : text;
}

function photo() {
  const out = {};
  const seen = {};
  document.querySelectorAll('body, body *').forEach((el) => {
    if (el.closest('.leaflet-container > *, .loading-state, canvas, .toast-host') || ['SCRIPT', 'STYLE'].includes(el.tagName)) return;
    const chain = [];
    for (let n = el; n && n !== document.body; n = n.parentElement) chain.unshift(`${n.tagName.toLowerCase()}${n.id ? `#${n.id}` : ''}.${[...n.classList].join('.')}:${[...n.parentElement.children].indexOf(n)}`);
    const key = chain.join('>') || 'body';
    for (const pseudo of ['', '::before', '::after']) {
      const css = getComputedStyle(el, pseudo || null);
      if (pseudo && (css.content === 'none' || css.content === 'normal')) continue;
      let id = key + pseudo;
      if (seen[id]) id += `~${seen[id]++}`; else seen[id] = 1;
      out[id] = PROPS.map((p) => clean(p, css.getPropertyValue(p)));
    }
  });
  return out;
}

// Pantallas y ventanas que se fotografían. Una pantalla o ventana nueva = una línea.
// Cada línea: ruta y, si hace falta, los clics para llegar (selector CSS o "text=Texto").
const CLUB = '#club-page-activity';
const APP = [['inicio'], ['club', CLUB], ['club', '#club-page-events'], ['club', '#club-page-challenges'], ['club', '#club-page-members'], ['club', CLUB, '[data-share-open]'],
  ['training'], ['running'], ['plyo'], ['swimming'], ['swimming', '#other-manual-tab'], ['cycling'], ['gym'], ['perfil'], ['perfil', '.profile-media-tabs button:nth-child(3), .pf-tabs button:nth-child(3)'],
  ['membresia'], ['membresia', '[data-payment="qr"]'], ['membresia', '[data-payment="cash"]'],
  ['notificaciones'], ['evento/e1'], ['reto/c1'], ['perfil/u2']];
const ADMIN = [['pagos'], ['pagos', '[data-qr-edit]'], ['pagos', '.pay-card button:text(Editar)'], ['clientes'], ['clientes', '.cl-acc button'], ['clientes', '.cl-acc button', '#newpass-user'], ['socios'], ['modulos'], ['ejercicios'], ['ejercicios', 'text=Agregar ejercicio'], ['ejercicios', 'text=Agregar en masa'], ['eventos'], ['eventos', 'text=Nuevo evento'], ['retos'], ['retos', 'text=Nuevo reto'], ['pagos/app'], ['pagos/app', '[data-payment="qr"]'], ['pagos/app', '[data-payment="cash"]'], ['superadmin'], ['superadmin/cobros'], ['superadmin/cobros', '[data-register]'], ['superadmin/cobros', '[data-pay]'], ['superadmin/qr'], ['superadmin/qr', '[data-add]'], ['superadmin/planes'], ['superadmin/planes', '[data-add]'], ['superadmin/control']];

function find(selector) {
  const byText = selector.match(/^(?:(.*) )?(?:button)?:?text[=(]([^)]*)\)?$/);
  if (byText) {
    const [, scope, label] = byText;
    return [...document.querySelectorAll(scope ? `${scope.replace(/ button$/, '')} button` : 'button, a')].find((n) => n.textContent.trim().toLowerCase().includes(label.toLowerCase()));
  }
  return document.querySelector(selector);
}

async function shoot() {
  await Promise.all([import('gsap'), import('gsap/EasePack')]); // los campos de archivo se mejoran con GSAP: cargarlo antes
  document.head.append(freeze);
  const shots = {}, calls = {}, missing = [], errors = [];
  const onError = (e) => errors.push(String(e.reason?.stack || e.message || e.reason));
  addEventListener('error', onError); addEventListener('unhandledrejection', onError);
  for (const [route, ...clicks] of admin ? ADMIN : APP) {
    const name = [route, ...clicks].join(' » ');
    document.querySelectorAll('.modal').forEach((m) => m.remove());
    location.hash = 'zz'; await sleep(60);
    log = [];
    location.hash = route; await settle();
    document.querySelectorAll('#view details').forEach((d) => (d.open = true));
    let lost = false;
    for (const click of clicks) { const target = find(click); if (!target) { lost = true; break; } target.click(); await settle(); }
    if (lost) { missing.push(name); continue; }
    calls[name] = [...log].sort();
    for (const theme of ['light', 'dark']) {
      document.body.dataset.theme = theme; window.scrollTo(0, 0); await sleep(120);
      shots[`${name} [${theme}]`] = photo();
    }
  }
  removeEventListener('error', onError); removeEventListener('unhandledrejection', onError);
  document.querySelectorAll('.modal').forEach((m) => m.remove());
  freeze.remove();
  return { shots, calls, missing, errors };
}

const store = (mode, run) => new Promise((resolve, reject) => {
  const open = indexedDB.open('batmon-harness', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('shots');
  open.onsuccess = () => { const req = run(open.result.transaction('shots', mode).objectStore('shots')); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); };
  open.onerror = () => reject(open.error);
});
const keyOf = (name) => `${name}|${admin ? 'admin' : 'app'}|${innerWidth}`;

window.snapshot = async (name) => {
  const result = await shoot();
  await store('readwrite', (s) => s.put(result.shots, keyOf(name)));
  await store('readwrite', (s) => s.put(result.calls, `${keyOf(name)}|calls`));
  return { key: keyOf(name), screens: Object.keys(result.shots).length, elements: Object.values(result.shots).reduce((n, s) => n + Object.keys(s).length, 0), missing: result.missing, errors: result.errors };
};
window.compare = async (name, limit = 40) => {
  const before = await store('readonly', (s) => s.get(keyOf(name)));
  if (!before) return `No hay foto "${keyOf(name)}"`;
  const { shots, calls, missing, errors } = await shoot();
  const asked = await store('readonly', (s) => s.get(`${keyOf(name)}|calls`)) || {};
  const queryChanges = Object.keys({ ...asked, ...calls }).filter((screen) => JSON.stringify(asked[screen]) !== JSON.stringify(calls[screen]));
  const queries = Object.values(calls).reduce((n, c) => n + c.length, 0);
  const diffs = [];
  let total = 0;
  for (const screen of new Set([...Object.keys(before), ...Object.keys(shots)])) {
    const a = before[screen] || {}, b = shots[screen] || {};
    for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const changed = !a[id] ? 'elemento nuevo' : !b[id] ? 'elemento perdido' : PROPS.map((p, i) => (clean(p, a[id][i]) === b[id][i] ? null : `${p}: ${a[id][i]} → ${b[id][i]}`)).filter(Boolean).join(' ; ');
      if (changed) { total++; if (diffs.length < limit) diffs.push(`${screen} | ${id.split('>').slice(-3).join('>')} | ${changed}`); }
    }
  }
  return { screens: Object.keys(shots).length, differences: total, sample: diffs, queries, queryChanges, missing, errors };
};

/** Abre cada ventana, la cierra con "Cerrar" y la vuelve a probar tocando fuera. */
window.smoke = async () => {
  await Promise.all([import('gsap'), import('gsap/EasePack')]);
  const out = [], errors = [];
  const onError = (e) => errors.push(String(e.reason?.stack || e.message || e.reason));
  addEventListener('error', onError); addEventListener('unhandledrejection', onError);
  const open = async (route, clicks) => {
    document.querySelectorAll('.modal').forEach((m) => m.remove());
    location.hash = 'zz'; await sleep(60); location.hash = route; await settle();
    document.querySelectorAll('#view details').forEach((d) => (d.open = true));
    for (const click of clicks) { find(click)?.click(); await settle(); }
    return document.querySelector('.modal');
  };
  for (const [route, ...clicks] of admin ? ADMIN : APP) {
    if (!clicks.length || !(await open(route, clicks))) continue;
    const name = [route, ...clicks].join(' » ');
    const button = document.querySelector('.modal .close-btn');
    button?.click(); await sleep(80);
    const byButton = !!button && !document.querySelector('.modal');
    const modal = await open(route, clicks);
    modal?.click(); await sleep(80);
    out.push({ name, byButton, byBackdrop: !document.querySelector('.modal') });
  }
  removeEventListener('error', onError); removeEventListener('unhandledrejection', onError);
  document.querySelectorAll('.modal').forEach((m) => m.remove());
  return { windows: out, errors };
};
