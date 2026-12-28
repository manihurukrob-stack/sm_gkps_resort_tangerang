/* Service worker GSM Planner — membuat aplikasi bisa dipasang (install) dan tetap terbuka saat sinyal lemah.
 * Ganti VERSION setiap kali file ini diubah. index.html selalu diambil dari internet lebih dulu,
 * jadi perubahan aplikasi langsung terlihat; salinan tersimpan hanya dipakai saat offline. */
const VERSION = 'gsm-2026-12-28-1';
const SHELL_CACHE = 'gsm-shell-' + VERSION;
const RUNTIME_CACHE = 'gsm-runtime-' + VERSION;
const SHELL = ['/', '/manifest.webmanifest', '/LOGO-GKPS-ASLI-1.png'];
// Pustaka dari CDN yang boleh disimpan (nama file berversi, jadi aman disimpan lama)
const CDN_HOSTS = ['cdnjs.cloudflare.com', 'www.gstatic.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(SHELL_CACHE).then(c => c.addAll(SHELL)).catch(() => {}));
  // Versi pertama langsung aktif; versi berikutnya menunggu pengguna menekan "Muat ulang"
  if (!self.registration.active) self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('gsm-') && k !== SHELL_CACHE && k !== RUNTIME_CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

async function networkFirst(request, cacheKey) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const fresh = await fetch(request, { cache: 'no-store', signal: controller.signal });
    clearTimeout(timer);
    if (fresh && fresh.ok) cache.put(cacheKey || request, fresh.clone());
    return fresh;
  } catch (e) {
    const cached = await cache.match(cacheKey || request);
    if (cached) return cached;
    throw e;
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(RUNTIME_CACHE);
  const cached = await cache.match(request);
  const network = fetch(request).then(res => {
    if (res && (res.ok || res.type === 'opaque')) cache.put(request, res.clone());
    return res;
  }).catch(() => cached);
  return cached || network;
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Data Firebase, login, dan WhatsApp selalu langsung ke internet
  if (url.origin === self.location.origin) {
    if (req.mode === 'navigate') { event.respondWith(networkFirst(req, '/')); return; }
    if (url.pathname === '/sw.js') return;
    event.respondWith(staleWhileRevalidate(req));
    return;
  }
  if (CDN_HOSTS.includes(url.hostname) && !url.pathname.includes('/v0/')) {
    event.respondWith(staleWhileRevalidate(req));
  }
});
