const VERSION = 'v7';
const CACHE = 'fawry-' + VERSION;
const ASSETS = 'fawry-assets-' + VERSION;
const BUNDLE = 'https://fxhdhqjrtnbbqqrxsuue.supabase.co/storage/v1/object/public/pwa/fawry/app-16.js';
const SHELL = ['./', './manifest.json', BUNDLE];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    for (const url of SHELL) {
      try {
        await cache.add(new Request(url, { cache: 'reload' }));
      } catch (err) {
        /* عنصر واحد مش متاح مش هيوقف التثبيت */
      }
    }
  })());
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key !== CACHE && key !== ASSETS).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function staleWhileRevalidate(event, request) {
  const cache = await caches.open(ASSETS);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (response && (response.ok || response.type === 'opaque')) cache.put(request, response.clone());
      return response;
    })
    .catch(() => null);
  if (cached) return cached;
  const fresh = await network;
  if (fresh) return fresh;
  const shell = await caches.match(request, { ignoreSearch: true });
  return shell || Response.error();
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const isBundle = request.url.split('?')[0] === BUNDLE;
  const accept = request.headers.get('accept') || '';
  const isNavigation = request.mode === 'navigate' || accept.includes('text/html');

  if (isNavigation) {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(request, { cache: 'no-store' });
        const cache = await caches.open(CACHE);
        cache.put('./', fresh.clone());
        return fresh;
      } catch (err) {
        const cached = await caches.match('./');
        return cached || Response.error();
      }
    })());
    return;
  }

  if (isBundle || url.origin === self.location.origin) {
    event.respondWith(staleWhileRevalidate(event, request));
    return;
  }

  event.respondWith((async () => {
    try {
      return await fetch(request);
    } catch (err) {
      return (await caches.match(request)) || Response.error();
    }
  })());
});
