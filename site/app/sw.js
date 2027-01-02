// Brew lab service worker: keeps the app shell available offline.
// Bump VERSION whenever any file in FILES changes, so devices pick up the new version.
const VERSION = 'brewlab-1.24.3';
const FILES = [
  './', 'index.html', 'app.js', 'chem.js', 'strains.js', 'grains.js', 'yeast.js', 'styles.js', 'safety.js', 'records.js', 'store.js', 'drive.js', 'config.js', 'manifest.webmanifest',
  '../fonts/fonts.css', '../fonts/barlow-400.woff2', '../fonts/barlow-500.woff2', '../fonts/barlow-600.woff2',
  '../fonts/barlowcond-600.woff2', '../fonts/barlowcond-700.woff2',
  '../icons/icon.svg', '../icons/icon-192.png', '../icons/icon-512.png', '../icons/maskable-512.png',
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('brewlab-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });
// Same-origin GETs: cache first, so the app opens offline. Files only change when VERSION changes
// (a new worker installs, the app offers a reload). Google sign-in and Drive are other origins: always network.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    const hit = await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' ? await c.match('index.html') : null);
    return hit || fetch(e.request);
  })());
});
