// Service Worker PWA — Igreja Nova Aliança Esperança
// Navegação/HTML: network-first (nunca servir HTML antigo com bundle novo).
// Assets com hash (JS/CSS/imagens): cache-first. Activate limpa versões antigas.
const CACHE_NAME = 'ina-esperanca-v2';
const ASSETS_TO_CACHE = [
  '/manifest.json',
  '/logo.png',
  '/favicon.png',
  '/banner.png',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(ASSETS_TO_CACHE).catch((err) => {
        console.warn('Falha parcial ao pré-carregar cache PWA:', err);
      })
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  const isNavigation = event.request.mode === 'navigate' ||
    url.pathname === '/' || url.pathname.endsWith('.html');

  if (isNavigation) {
    // Network-first: HTML sempre fresco; cache só como fallback offline
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/', copy));
          }
          return networkResponse;
        })
        .catch(() => caches.match('/'))
    );
    return;
  }

  // Assets estáticos: cache-first com atualização em segundo plano
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      const network = fetch(event.request).then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
          const copy = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return networkResponse;
      }).catch(() => cachedResponse);
      return cachedResponse || network;
    })
  );
});
