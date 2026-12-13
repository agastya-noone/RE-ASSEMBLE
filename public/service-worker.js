const CACHE_NAME = 'reassemble-static-__CACHE_VERSION__';
const ESSENTIAL_URLS = __ESSENTIAL_URLS__;
const OPTIONAL_URLS = __OPTIONAL_URLS__;
const CACHE_PREFIX = 'reassemble-static-';

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(ESSENTIAL_URLS.map(async (url) => {
      const response = await fetch(url, { cache: 'reload' });
      if (!response.ok) {
        throw new Error(`Failed to fetch essential offline asset ${url}: ${response.status}`);
      }
      await cache.put(url, response);
    }));
    await Promise.all(OPTIONAL_URLS.map(async (url) => {
      try {
        await cache.add(url);
      } catch (error) {
        console.warn('[RE:ASSEMBLE] Optional offline asset was not cached:', url, error);
      }
    }));

    if (!self.registration.active) {
      await self.skipWaiting();
    }
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

async function respondWithRange(request, response) {
  const range = request.headers.get('range');
  if (!range || !response.headers.get('content-type')?.startsWith('video/')) {
    return response;
  }

  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!match) return new Response(null, { status: 416 });

  const body = await response.arrayBuffer();
  const length = body.byteLength;
  const suffixLength = Number(match[2]) || 0;
  const start = match[1] ? Number(match[1]) : Math.max(0, length - suffixLength);
  const end = match[2] && match[1]
    ? Math.min(Number(match[2]), length - 1)
    : length - 1;
  if (start >= length || start > end) {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${length}` },
    });
  }

  const headers = new Headers(response.headers);
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Content-Range', `bytes ${start}-${end}/${length}`);
  headers.set('Content-Length', String(end - start + 1));
  return new Response(body.slice(start, end + 1), {
    status: 206,
    statusText: 'Partial Content',
    headers,
  });
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response.ok) {
          await cache.put('/', response.clone());
          await cache.put('/index.html', response.clone());
        }
        return response;
      } catch {
        return await cache.match(request)
          || await cache.match('/')
          || await cache.match('/index.html')
          || new Response('RE:ASSEMBLE is offline and the application shell is not cached yet.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
      }
    })());
    return;
  }

  const isStaticAsset =
    ['manifest', 'script', 'style', 'image', 'font', 'audio', 'video', 'worker'].includes(request.destination)
    || /^\/(assets|audio|videos)\//.test(url.pathname);
  if (!isStaticAsset) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const versionedCacheKey = url.searchParams.has('v')
      ? `${url.origin}${url.pathname}`
      : null;
    const cached = await cache.match(url.href)
      || (versionedCacheKey ? await cache.match(versionedCacheKey) : null)
      || await cache.match(request);
    if (cached) return respondWithRange(request, cached);

    try {
      const response = await fetch(request);
      if (response.ok && response.type === 'basic' && !request.headers.has('range')) {
        await cache.put(url.href, response.clone());
      }
      return response;
    } catch {
      return new Response('This RE:ASSEMBLE asset is not available offline yet.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
  })());
});
