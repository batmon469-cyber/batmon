// Caché para visitas repetidas (útil con internet lento). No toca las páginas HTML ni los datos de Supabase.
const CACHE = 'batmon-estaticos-v1';
const MAX = 220;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));

async function save(cache, request, response) {
  if (response.status !== 200) return;
  await cache.put(request, response);
  const keys = await cache.keys();
  for (const old of keys.slice(0, Math.max(0, keys.length - MAX))) await cache.delete(old);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || request.headers.has('range')) return;
  const hashed = url.pathname.includes('/assets/');                 // nombre único por versión: nunca cambia
  if (!hashed && !/\.(webp|png|jpe?g|glb)$/i.test(url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request);
    if (cached && hashed) return cached;
    const network = fetch(request).then((response) => { event.waitUntil(save(cache, request, response.clone())); return response; });
    if (!cached) return network;
    event.waitUntil(network.catch(() => {}));                       // se muestra la guardada y se actualiza por detrás
    return cached;
  })());
});
