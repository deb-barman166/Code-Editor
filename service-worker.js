/* =========================================================
   CodeFlow Editor — Service Worker
   Strategy:
     • App Shell  → Network-first, fallback to cache
     • Monaco CDN → Cache-first (large, rarely changes)
     • Everything else → Network-first, fallback to cache
   ========================================================= */

const APP_VERSION  = '1.0.0';
const CACHE_APP    = `codeflow-app-v${APP_VERSION}`;
const CACHE_MONACO = `codeflow-monaco-v1`;

const APP_SHELL = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.json',
  './icon.svg'
];

const MONACO_ORIGIN = 'https://cdnjs.cloudflare.com';

// ── Install ──────────────────────────────────────────────
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_APP)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
      .catch(err => console.warn('[SW] Shell cache failed:', err))
  );
});

// ── Activate ─────────────────────────────────────────────
self.addEventListener('activate', event => {
  const VALID_CACHES = [CACHE_APP, CACHE_MONACO];
  event.waitUntil(
    caches.keys()
      .then(keys =>
        Promise.all(
          keys
            .filter(k => !VALID_CACHES.includes(k))
            .map(k => {
              console.log('[SW] Deleting old cache:', k);
              return caches.delete(k);
            })
        )
      )
      .then(() => self.clients.claim())
  );
});

// ── Fetch ─────────────────────────────────────────────────
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET and chrome-extension requests
  if (request.method !== 'GET') return;
  if (url.protocol === 'chrome-extension:') return;
  if (url.protocol === 'moz-extension:') return;

  // Monaco CDN — Cache-first (these are large immutable assets)
  if (url.origin === MONACO_ORIGIN) {
    event.respondWith(cacheFirstStrategy(request, CACHE_MONACO));
    return;
  }

  // Google Fonts — Cache-first
  if (url.origin === 'https://fonts.googleapis.com' ||
      url.origin === 'https://fonts.gstatic.com') {
    event.respondWith(cacheFirstStrategy(request, CACHE_APP));
    return;
  }

  // App Shell — Network-first, cache fallback
  event.respondWith(networkFirstStrategy(request, CACHE_APP));
});

// ── Strategy: Cache-First ─────────────────────────────────
async function cacheFirstStrategy(request, cacheName) {
  const cached = await caches.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, response.clone());
    }
    return response;
  } catch (err) {
    console.warn('[SW] Cache-first fetch failed:', request.url);
    return new Response('Offline — resource not cached.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain' }
    });
  }
}

// ── Strategy: Network-First ───────────────────────────────
async function networkFirstStrategy(request, cacheName) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, response.clone());
    }
    return response;
  } catch (_) {
    const cached = await caches.match(request);
    if (cached) return cached;

    // Ultimate fallback for navigation requests — serve index.html
    if (request.mode === 'navigate') {
      const shell = await caches.match('./index.html');
      if (shell) return shell;
    }

    return new Response('You are offline and this resource is not cached.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain' }
    });
  }
}

// ── Message: skip waiting ────────────────────────────────
self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
