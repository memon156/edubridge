const CACHE_VERSION = 'v5';
const APP_SHELL_CACHE = `edubridge-shell-${CACHE_VERSION}`;
const STATIC_CACHE = `edubridge-static-${CACHE_VERSION}`;
const DATA_CACHE = `edubridge-data-${CACHE_VERSION}`;
// Keep existing PDF cache name intact so previously saved offline PDFs are preserved across updates.
const PDF_CACHE = 'edubridge-pdfs-v3';

const KEEP_CACHES = new Set([APP_SHELL_CACHE, STATIC_CACHE, DATA_CACHE, PDF_CACHE]);

const APP_SHELL_ASSETS = [
  '/',
  '/offline.html',
  '/manifest.json',
  '/favicon.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(APP_SHELL_CACHE)
      .then((cache) =>
        Promise.allSettled(
          APP_SHELL_ASSETS.map((asset) =>
            cache.add(new Request(asset, { cache: 'reload' })).catch(() => {})
          )
        )
      )
      .then(() => {
        // Activate immediately only on first install when no previous worker controls pages.
        // On updates, wait for user confirmation via SKIP_WAITING message so we can show a refresh prompt.
        if (!self.registration.active) {
          return self.skipWaiting();
        }
        return undefined;
      })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => !KEEP_CACHES.has(k))
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

function isPdfAssetRequest(pathname) {
  return (
    pathname.startsWith('/api/papers/file/') ||
    pathname.startsWith('/api/textbooks/file/') ||
    pathname.startsWith('/api/notes/file/') ||
    (pathname.startsWith('/assets/') && pathname.toLowerCase().endsWith('.pdf'))
  );
}

function isCacheableDataRequest(pathname) {
  return (
    pathname === '/api/content' ||
    pathname === '/api/papers' ||
    pathname === '/api/exams/scheduled' ||
    pathname === '/api/health'
  );
}

function isStaticAssetRequest(pathname) {
  if (pathname.startsWith('/api/')) return false;
  return (
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/pdfjs/') ||
    pathname.endsWith('.js') ||
    pathname.endsWith('.mjs') ||
    pathname.endsWith('.css') ||
    pathname.endsWith('.png') ||
    pathname.endsWith('.jpg') ||
    pathname.endsWith('.jpeg') ||
    pathname.endsWith('.webp') ||
    pathname.endsWith('.svg') ||
    pathname.endsWith('.ico') ||
    pathname.endsWith('.woff') ||
    pathname.endsWith('.woff2') ||
    pathname === '/manifest.json'
  );
}

function normalizePdfCacheKey(url) {
  const clean = new URL(url.href);
  clean.searchParams.delete('mode');
  clean.searchParams.delete('download');
  return `${clean.pathname}${clean.search}`;
}

async function buildRangeResponse(cachedResponse, rangeHeader) {
  const blob = await cachedResponse.blob();
  const total = blob.size;
  const firstSpec = rangeHeader.trim().replace(/^bytes=/i, '').split(',')[0].trim();
  const match = /^(\d*)-(\d*)$/.exec(firstSpec);
  if (!match || (!match[1] && !match[2])) {
    return new Response(blob, {
      status: 200,
      headers: cachedResponse.headers,
    });
  }
  let start = 0;
  let end = total - 1;
  if (!match[1] && match[2]) {
    const suffix = parseInt(match[2], 10);
    if (!Number.isFinite(suffix) || suffix <= 0 || total <= 0) {
      return new Response(null, {
        status: 416,
        headers: { 'Content-Range': `bytes */${total}` },
      });
    }
    start = Math.max(0, total - suffix);
    end = total - 1;
  } else {
    start = parseInt(match[1], 10);
    end = match[2] ? Math.min(total - 1, parseInt(match[2], 10)) : total - 1;
  }
  if (Number.isNaN(start) || Number.isNaN(end) || start < 0 || start > end || start >= total) {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${total}` },
    });
  }
  const sliceBuf = await blob.slice(start, end + 1).arrayBuffer();
  return new Response(sliceBuf, {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': 'application/pdf',
      'Accept-Ranges': 'bytes',
      'Vary': 'Range',
      'Cache-Control': 'no-transform',
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Content-Length': String(sliceBuf.byteLength),
    },
  });
}

async function networkFirstData(req) {
  const cache = await caches.open(DATA_CACHE);
  try {
    const res = await fetch(req);
    if (res && res.ok) {
      void cache.put(req, res.clone());
    }
    return res;
  } catch {
    const cached = await cache.match(req);
    if (cached) return cached;
    return new Response(
      JSON.stringify({ offline: true, error: 'You are offline and no cached copy is available yet.' }),
      {
        status: 503,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }
    );
  }
}

async function staleWhileRevalidate(req, event) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(req);
  const networkPromise = fetch(req)
    .then((res) => {
      if (res && res.ok && res.type === 'basic') {
        void cache.put(req, res.clone());
      }
      return res;
    })
    .catch(() => cached);

  if (cached) {
    event.waitUntil(networkPromise);
    return cached;
  }
  const fresh = await networkPromise;
  return (
    fresh ||
    new Response('', {
      status: 504,
      statusText: 'Offline',
    })
  );
}

async function handleNavigation(req) {
  const shellCache = await caches.open(APP_SHELL_CACHE);
  try {
    const res = await fetch(req);
    if (res && res.ok && res.type === 'basic') {
      void shellCache.put('/', res.clone());
    }
    return res;
  } catch {
    const cachedShell = await shellCache.match('/');
    if (cachedShell) return cachedShell;
    const offlinePage = await shellCache.match('/offline.html');
    if (offlinePage) return offlinePage;
    return new Response('Offline', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 1. Saved offline PDFs with HTTP 206 byte-range support
  if (isPdfAssetRequest(url.pathname)) {
    if (url.searchParams.get('download') === '1') return;
    const cacheKey = normalizePdfCacheKey(url);
    const rangeHeader = req.headers.get('range');
    event.respondWith(
      caches.open(PDF_CACHE).then(async (cache) => {
        const cached = await cache.match(cacheKey);
        if (cached) {
          return rangeHeader ? buildRangeResponse(cached, rangeHeader) : cached;
        }
        return fetch(req);
      })
    );
    return;
  }

  // 2. Navigation requests: network-first with cached app shell and offline.html fallback
  if (req.mode === 'navigate') {
    event.respondWith(handleNavigation(req));
    return;
  }

  // 3. Public read-only API data requests: network-first with cache fallback
  if (isCacheableDataRequest(url.pathname)) {
    event.respondWith(networkFirstData(req));
    return;
  }

  // 4. Static assets: stale-while-revalidate
  if (isStaticAssetRequest(url.pathname)) {
    event.respondWith(staleWhileRevalidate(req, event));
  }
});
