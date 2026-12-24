// Keeps the app usable with poor signal: the page, its libraries and any terrain already viewed.
const APP = 'kaprun-app-v1', TILES = 'kaprun-terrain-v1', MAX_TILES = 1500;
const LIBS = [
  'https://unpkg.com/maplibre-gl@5.24.0/dist/maplibre-gl.js',
  'https://unpkg.com/maplibre-gl@5.24.0/dist/maplibre-gl.css',
  'https://unpkg.com/clipper-lib@6.4.2/clipper.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'
];
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(APP).then(c => Promise.allSettled(['./', 'manifest.json', 'ski-trail-icon.png', ...LIBS].map(u => c.add(u)))));
});
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('kaprun-') && k !== APP && k !== TILES) await caches.delete(k);
  await self.clients.claim();
})()));

async function cacheFirst(req, name){
  const c = await caches.open(name), hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok || r.type === 'opaque') c.put(req, r.clone()).then(() => name === TILES && trim(c)).catch(() => {});
  return r;
}
let puts = 0;
async function trim(c){
  if (++puts % 50) return;
  const keys = await c.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_TILES))) await c.delete(k);
}
// newest version when online, saved copy when offline or very slow
async function networkFirst(req){
  const c = await caches.open(APP), stop = new AbortController(), t = setTimeout(() => stop.abort(), 6000);
  try {
    const r = await fetch(req.url, {cache:'no-cache', signal:stop.signal});
    if (r.ok) c.put(req.mode === 'navigate' ? './' : req, r.clone()).catch(() => {});
    return r;
  } catch (err) {
    const hit = await c.match(req.mode === 'navigate' ? './' : req);
    if (hit) return hit;
    throw err;
  } finally { clearTimeout(t); }
}
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || r.cache === 'no-store') return; // no-store: the update check
  if (u.origin === location.origin) e.respondWith(networkFirst(r));
  else if (u.pathname.includes('/elevation-tiles-prod/')) e.respondWith(cacheFirst(r, TILES));
  else if (/(^|\.)(unpkg\.com|cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(u.hostname)) e.respondWith(cacheFirst(r, APP));
});
