// ALMO Service Worker - Pass-through (pas de cache pour éviter les conflits)
const CACHE = 'almo-v10';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.map(k => caches.delete(k))))
  );
  self.clients.claim();
});
// Pas de cache fetch : toujours récupérer depuis le réseau
self.addEventListener('fetch', e => {
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
