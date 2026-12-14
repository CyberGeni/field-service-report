const CACHE_NAME = 'trackah-v3';

// Only precache genuinely static, build-independent assets. Never precache
// application source or the HTML shell — those change on every build.
const urlsToCache = [
  '/manifest.json',
  '/favicon.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/badge-96.png'
];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(urlsToCache))
      .catch(err => console.warn('SW precache failed:', err))
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

// Requests the SW must never serve from cache: dev-server source and tooling.
const isDevRequest = url =>
  url.pathname.startsWith('/src/') ||
  url.pathname.startsWith('/@') ||
  url.pathname.startsWith('/node_modules/');

self.addEventListener('fetch', event => {
  const { request } = event;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (isDevRequest(url)) return;

  // Navigations: network-first so a new deploy is picked up immediately,
  // falling back to cache only when offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(response => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Static assets: serve from cache, but refresh the entry in the background.
  event.respondWith(
    caches.match(request).then(cached => {
      const network = fetch(request)
        .then(response => {
          if (response && response.status === 200 && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);

      return cached || network;
    })
  );
});

// ---- Notifications ----
// A push carries JSON: { title, body, tag?, url?, actions?: [{ action, title }] }. Each kind
// of reminder uses its own tag, so a newer one replaces an older one of the same kind
// rather than piling up.
self.addEventListener('push', event => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'trackah', body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'trackah';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      icon: '/icon-192.png',
      badge: '/badge-96.png',
      tag: data.tag,
      renotify: Boolean(data.tag),
      actions: Array.isArray(data.actions) ? data.actions.slice(0, 2) : [],
      data: { url: data.url || '/', actions: data.actionUrls || {} }
    })
  );
});

// Tapping a notification, or one of its buttons, brings the app forward on the screen it
// points to. An open window is reused rather than opening a second copy of the app.
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const { url = '/', actions = {} } = event.notification.data || {};
  const target = new URL((event.action && actions[event.action]) || url, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windows => {
      const open = windows.find(w => new URL(w.url).origin === self.location.origin);
      if (open) {
        open.postMessage({ type: 'notification-open', url: target });
        return open.focus();
      }
      return self.clients.openWindow(target);
    })
  );
});
