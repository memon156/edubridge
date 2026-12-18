const STATIC_CACHE = 'edubridge-static-v4';
const PDF_CACHE = 'edubridge-pdfs-v3';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== PDF_CACHE)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

function isPdfAssetRequest(pathname) {
  return (
    pathname.startsWith('/api/papers/file/') ||
    pathname.startsWith('/api/textbooks/file/') ||
    pathname.startsWith('/api/notes/file/') ||
    (pathname.startsWith('/assets/') && pathname.toLowerCase().endsWith('.pdf'))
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
  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
  if (!match) {
    return new Response(blob, {
      status: 200,
      headers: cachedResponse.headers,
    });
  }
  const start = match[1] ? Math.max(0, parseInt(match[1], 10)) : 0;
  const end = match[2] ? Math.min(total - 1, parseInt(match[2], 10)) : total - 1;
  if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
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
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Content-Length': String(sliceBuf.byteLength),
    },
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Only intercept saved offline PDFs (never intercept HTML navigation, Vite dev scripts, or iframe cookie checks)
  if (!isPdfAssetRequest(url.pathname)) return;
  if (url.searchParams.get('download') === '1') return;

  const cacheKey = normalizePdfCacheKey(url);
  const rangeHeader = req.headers.get('range');
  event.respondWith(
    caches.open(PDF_CACHE).then(async (cache) => {
      const cached = await cache.match(cacheKey);
      if (cached) {
        if (rangeHeader) {
          return buildRangeResponse(cached, rangeHeader);
        }
        return cached;
      }
      return fetch(req);
    })
  );
});
