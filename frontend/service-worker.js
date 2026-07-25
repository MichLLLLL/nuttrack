/* ══ GoonTracker — Service Worker (PWA + Notifications) ══ */
const CACHE = 'goontracker-v1';
const ASSETS = ['/', '/index.html', '/styles.css', '/app.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
  ));
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  e.respondWith(
    caches.match(e.request).then(cached => cached || fetch(e.request))
  );
});

// Réception d'une notification push depuis le serveur
self.addEventListener('push', e => {
  const data = e.data?.json() || {};
  e.waitUntil(
    self.registration.showNotification(data.title || 'GoonTracker 🍆', {
      body: data.body || 'Un rappel de ton tracker préféré.',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      data: { url: data.url || '/' },
      vibrate: [200, 100, 200],
    })
  );
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.openWindow(e.notification.data?.url || '/'));
});

// Notification locale planifiée (pas de push server nécessaire)
// Le client envoie un message { type:'schedule', delay, title, body }
self.addEventListener('message', e => {
  if (e.data?.type === 'schedule') {
    const { delay, title, body } = e.data;
    setTimeout(() => {
      self.registration.showNotification(title || 'GoonTracker 🍆', {
        body: body || '',
        icon: '/icon-192.png',
        vibrate: [200, 100, 200],
      });
    }, delay || 0);
  }
});
