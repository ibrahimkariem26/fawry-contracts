const VERSION = 'v12';
const CACHE = 'fawry-' + VERSION;
const ASSETS = 'fawry-assets-' + VERSION;
const BUNDLE_PATTERN = /\/pwa\/fawry\/(app|ocr)-[^/]*\.js$/;
const TESS_PATTERN = /\/pwa\/fawry\/tess\//;
const SHELL = ['./', './manifest.json'];
const TESS_BASE = 'https://fxhdhqjrtnbbqqrxsuue.supabase.co/storage/v1/object/public/pwa/fawry/tess/';
const OCR_ASSETS = ['tesseract.min.js', 'worker.min.js', 'tesseract-core-simd-lstm.wasm.js',
  'tesseract-core-simd.wasm.js', 'ara.traineddata.gz', 'pdf-lib.min.js']
  .map(function (name) { return TESS_BASE + name; });

// تحميل أدوات القراءة في الخلفية بعد أول فتح أونلاين — مش وقت التثبيت ومش بيوقف الواجهة
async function warmOcr() {
  const cache = await caches.open(ASSETS);
  for (const url of OCR_ASSETS) {
    try {
      if (await cache.match(url)) continue;
      const res = await fetch(new Request(url, { cache: 'no-store' }));
      if (res && res.ok) await cache.put(url, res.clone());
    } catch (err) {
      /* عنصر مش متاح دلوقتي — هيتحاول تاني في الفتحة الجاية */
    }
  }
}

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || data.type !== 'warm-ocr') return;
  const job = warmOcr();
  if (event.waitUntil) event.waitUntil(job);
});


self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    for (const url of SHELL) {
      try {
        await cache.add(new Request(url, { cache: 'reload' }));
      } catch (err) {
        /* عنصر واءد مش متاح مش هيوقف التثبيت */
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
  const isBundle = BUNDLE_PATTERN.test(request.url.split('?')[0]) || TESS_PATTERN.test(request.url.split('?')[0]);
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
