// Caché para visitas repetidas (útil con internet lento) y para abrir la app sin servidor.
// Nunca guarda datos de Supabase.
const CACHE = 'batmon-estaticos-v1';
const PAGE = 'batmon-app-v1';       // la página de la app: solo se usa si el servidor no responde
const MAX = 220;
const FRESH = 24 * 60 * 60 * 1000; // una imagen guardada se vuelve a pedir como mucho una vez al día
const isApp = (url) => /\/app(\.html)?$/.test(url.pathname);
const appKey = () => new URL('app.html', self.registration.scope).href;
// El servidor responde «Vary: Origin»: sin esto, un archivo guardado no se reconoce al abrir sin conexión.
const SAME = { ignoreVary: true };

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name !== CACHE && name !== PAGE) await caches.delete(name);
  await self.clients.claim();
})()));

async function save(cache, request, response) {
  if (response.status !== 200) return;
  await cache.put(request, response);
  const keys = await cache.keys();
  for (const old of keys.slice(0, Math.max(0, keys.length - MAX))) await cache.delete(old);
}

// La app pide guardar sus archivos ya cargados (la primera visita ocurre antes de que este archivo controle la página).
self.addEventListener('message', (event) => {
  if (event.data?.tipo !== 'guardar') return;
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    for (const url of event.data.urls || []) {
      if (new URL(url).origin !== location.origin || await cache.match(url, SAME)) continue;
      await fetch(url).then((response) => save(cache, url, response)).catch(() => {});
    }
    const page = await fetch(appKey(), { cache: 'no-cache' }).catch(() => null);
    if (page?.ok) await (await caches.open(PAGE)).put(appKey(), page);
  })());
});

// Página de la app: primero la del servidor; si está caído o tarda demasiado, la guardada.
async function openApp(request) {
  const store = await caches.open(PAGE);
  const saved = await store.match(appKey(), SAME);
  const network = fetch(request).then(async (response) => {
    if (response.ok && !response.redirected) await store.put(appKey(), response.clone());
    return response.status >= 500 && saved ? saved : response;
  });
  if (!saved) return network;
  return Promise.race([network.catch(() => saved), new Promise((resolve) => setTimeout(() => resolve(saved), 8000))]);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || request.headers.has('range')) return;
  if (request.mode === 'navigate' && isApp(url)) { event.respondWith(openApp(request)); return; }
  const hashed = url.pathname.includes('/assets/');                 // nombre único por versión: nunca cambia
  if (!hashed && !/\.(webp|png|jpe?g|glb)$/i.test(url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request, SAME);
    if (cached && (hashed || Date.now() - Date.parse(cached.headers.get('date')) < FRESH)) return cached;
    const network = fetch(request).then((response) => { event.waitUntil(save(cache, request, response.clone())); return response; });
    if (!cached) return network;
    event.waitUntil(network.catch(() => {}));                       // se muestra la guardada y se actualiza por detrás
    return cached;
  })());
});
