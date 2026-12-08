// 물섬(MULSEOM) 정적 자산 캐시 & 오프라인 보조 서비스 워커 (v773)
// - 운영계(mulseom.pages.dev) 전용으로 등록되며 API·인증·관리자·실시간 통신은 절대 가로채지 않습니다.

const SW_VERSION = (() => {
  try {
    const sp = new URL(self.location.href).searchParams;
    const v = String(sp.get('v') || '').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 24);
    return v || '773';
  } catch (e) {
    return '773';
  }
})();

const CACHE_PREFIX = 'mulseom-static-';
const CACHE_NAME = `${CACHE_PREFIX}${SW_VERSION}`;
const MAX_CACHE_ENTRIES = 60;
const MAX_ENTRY_BYTES = 3 * 1024 * 1024; // 3MB
const NAVIGATE_TIMEOUT_MS = 2500;
const STATIC_EXT_RE = /\.(?:js|css|json|png|webp|jpg|jpeg|svg|m4a|mp3|woff2)$/i;

async function precacheOfflinePage(cache) {
  try {
    const res = await fetch('/offline.html', { redirect: 'follow', cache: 'no-cache' });
    if (res && res.ok) {
      const body = await res.arrayBuffer();
      const cleanRes = new Response(body, {
        status: 200,
        statusText: 'OK',
        headers: {
          'Content-Type': res.headers.get('Content-Type') || 'text/html; charset=utf-8'
        }
      });
      await cache.put('/offline.html', cleanRes);
    }
  } catch (e) {}
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => precacheOfflinePage(cache))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .catch(() => {})
      .then(() => self.clients.claim())
  );
});

function shouldBypassRequest(request, url) {
  if (!request || request.method !== 'GET') return true;
  if (url.origin !== self.location.origin) return true;
  if (request.headers && String(request.headers.get('upgrade') || '').toLowerCase() === 'websocket') return true;
  if (url.searchParams.has('og_preview')) return true;

  const p = url.pathname || '/';
  if (p === '/sw.js') return true;
  if (p.startsWith('/api/')) return true;
  if (p === '/admin' || p.startsWith('/admin/') || p === '/admin.html' || p === '/js/admin.js' || p === '/css/admin.css') {
    return true;
  }
  return false;
}

function isCacheableStaticAsset(url) {
  const p = url.pathname || '';
  if (!STATIC_EXT_RE.test(p)) return false;
  if (url.searchParams.has('v')) return true;
  if (p.startsWith('/js/vendor/')) return true;
  return false;
}

async function trimCacheEntries(cache) {
  try {
    const keys = await cache.keys();
    if (keys.length <= MAX_CACHE_ENTRIES) return;
    const overflow = keys.length - MAX_CACHE_ENTRIES;
    for (let i = 0; i < overflow; i++) {
      await cache.delete(keys[i]);
    }
  } catch (e) {}
}

async function putWithLimits(cache, request, response) {
  try {
    if (!response || response.status !== 200 || response.type !== 'basic' || response.redirected) return;
    if (request.headers && request.headers.has('range')) return;
    const lenHeader = response.headers ? response.headers.get('content-length') : null;
    if (lenHeader !== null && lenHeader !== '') {
      const len = Number(lenHeader);
      if (Number.isFinite(len) && len > MAX_ENTRY_BYTES) return;
      await cache.put(request, response);
      await trimCacheEntries(cache);
      return;
    }
    const buf = await response.clone().arrayBuffer();
    if (buf.byteLength > MAX_ENTRY_BYTES) return;
    await cache.put(request, response);
    await trimCacheEntries(cache);
  } catch (e) {}
}

async function handleStaticCacheFirst(request, event) {
  const isRange = Boolean(request.headers && request.headers.has('range'));
  if (isRange) {
    return fetch(request);
  }
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) {
    return cached;
  }
  const networkRes = await fetch(request);
  if (networkRes && networkRes.status === 200 && networkRes.type === 'basic') {
    event.waitUntil(putWithLimits(cache, request, networkRes.clone()));
  }
  return networkRes;
}

async function handleNavigateNetworkFirst(request, event) {
  const cache = await caches.open(CACHE_NAME);
  let timeoutId = null;
  let controller = null;
  try {
    if (typeof AbortController === 'function') {
      controller = new AbortController();
    }
    const fetchPromise = fetch(
      request,
      controller ? { signal: controller.signal, cache: 'no-cache' } : { cache: 'no-cache' }
    );
    const timeoutPromise = new Promise((_, reject) => {
      timeoutId = setTimeout(() => {
        if (controller) {
          try { controller.abort(); } catch (e) {}
        }
        reject(new Error('navigate_timeout'));
      }, NAVIGATE_TIMEOUT_MS);
    });
    const networkRes = await Promise.race([fetchPromise, timeoutPromise]);
    if (timeoutId) clearTimeout(timeoutId);
    if (networkRes && networkRes.status === 200 && networkRes.type === 'basic') {
      const url = new URL(request.url);
      if (url.pathname === '/' || url.pathname === '/index.html') {
        event.waitUntil(putWithLimits(cache, new Request('/index.html'), networkRes.clone()));
      }
      return networkRes;
    }
    if (networkRes) return networkRes;
  } catch (e) {
    if (timeoutId) clearTimeout(timeoutId);
  }

  const cachedIndex = (await cache.match('/index.html')) || (await cache.match('/'));
  if (cachedIndex) return cachedIndex;

  const cachedOffline = (await cache.match('offline.html')) || (await cache.match('/offline.html'));
  if (cachedOffline) return cachedOffline;

  return new Response('Offline', {
    status: 503,
    statusText: 'Service Unavailable',
    headers: { 'Content-Type': 'text/plain; charset=utf-8' }
  });
}

async function handleUpdatesNetworkFirst(request, event) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const freshRes = await fetch(request, { cache: 'no-store' });
    if (freshRes && freshRes.status === 200 && freshRes.type === 'basic') {
      event.waitUntil(putWithLimits(cache, request, freshRes.clone()));
    }
    return freshRes;
  } catch (e) {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw e;
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  let url;
  try {
    url = new URL(request.url);
  } catch (e) {
    return;
  }

  if (shouldBypassRequest(request, url)) {
    return;
  }

  if ((url.pathname || '').startsWith('/updates/')) {
    event.respondWith(handleUpdatesNetworkFirst(request, event));
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigateNetworkFirst(request, event));
    return;
  }

  if (isCacheableStaticAsset(url)) {
    event.respondWith(handleStaticCacheFirst(request, event));
  }
});
