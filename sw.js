// Guarda todo en el teléfono para que funcione sin internet después de abrirla una vez.
const V = 'padel-1';
const FILES = ['./', './app.js', './engine.js', './signs.js', './link.js', './code.js', './lib/qr.mjs', './manifest.webmanifest', './icon.svg', './lib/font.woff2',
  './lib/vision_bundle.mjs', './lib/wasm/vision_wasm_internal.js', './lib/wasm/vision_wasm_internal.wasm', './lib/hand_landmarker.task'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  const mem = () => caches.match(e.request, { ignoreSearch: true });
  // Si el servidor contesta con un error (por ejemplo, la cuenta en pausa), vale la copia guardada
  const net = () => fetch(e.request).then(async r => {
    if (!r.ok) return (await mem()) || r;
    const c = r.clone(); caches.open(V).then(x => x.put(e.request, c));
    return r;
  });
  e.respondWith(u.pathname.includes('/lib/') ? mem().then(r => r || net()) : net().catch(mem));
});
