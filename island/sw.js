const CACHE_NAME = 'nizamy-island-static-v60';
const PRECACHE_URLS = [
  './assets/nizamy_island_logo.png',
  './assets/icons/favicon.png',
  './assets/icons/favicon-admin.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/fonts/cairo.css',
  './assets/fonts/Amiri-Bold.ttf',
  './manifest.webmanifest',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((k) => k.startsWith('nizamy-island-static-') && k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch { return; }

  // Never cache cross-origin API calls or live.json endpoints
  if (url.origin !== self.location.origin || url.hostname.endsWith('workers.dev') || url.pathname.toLowerCase().endsWith('/live.json')) return;

  const p = url.pathname.toLowerCase();
  const isNetworkFirst =
    req.mode === 'navigate' ||
    p.endsWith('.html') ||
    p.endsWith('/') ||
    p.endsWith('island_app.js') ||
    p.endsWith('observatory.js') ||
    p.endsWith('live_island.json') ||
    p.endsWith('sw.js');

  if (isNetworkFirst) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  const isCacheFirst =
    p.endsWith('.glb') ||
    p.endsWith('.wasm') ||
    p.endsWith('.ogg') ||
    p.endsWith('.ttf') ||
    p.endsWith('.woff2') ||
    p.endsWith('.css') ||
    p.endsWith('.png') ||
    p.endsWith('.jpg') ||
    p.endsWith('.webp') ||
    p.endsWith('plots_data.json') ||
    p.endsWith('sky_catalog.json') ||
    p.includes('/vendor/') ||
    p.includes('/assets/fonts/') ||
    p.includes('/assets/sfx/') ||
    p.includes('/assets/icons/');

  if (isCacheFirst) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.ok && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        });
      })
    );
  }
});
