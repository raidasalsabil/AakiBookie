// Service worker: makes the app load offline. Bump VERSION whenever you change files in CORE.
const VERSION = 'aaki-v27';
const CORE = [
  './', 'index.html', 'manifest.webmanifest', 'css/styles.css',
  'js/main.js', 'js/stickers.js', 'js/artStore.js', 'js/ui.js', 'js/state.js', 'js/config.js', 'js/api.js', 'js/audio.js', 'js/voice.js',
  'js/engine.js', 'js/lessons.js', 'js/script.js', 'js/screens.js', 'js/levelScreen.js', 'js/offlineQueue.js', 'js/teacher.js', 'js/classApi.js', 'js/timeline.js', 'js/replay.js', 'js/drawingApi.js', 'js/progressScreen.js',
  'js/paint.js', 'js/drawingEngine.js', 'js/freestyle.js', 'js/freestyleLines.js', 'js/artReplay.js', 'js/artApi.js',
  'js/course/elements.js', 'js/course/backdrop.js', 'js/course/colours.js', 'js/course/placement.js', 'js/course/recognize.js', 'js/course/nlu.js',
  'js/course/tutor.js', 'js/course/catalog.js', 'js/course/courseApi.js', 'js/course/studio.js', 'js/course/coursePage.js', 'js/course/scenarios/village.js',
  'assets/logo-loop.webp', 'assets/logo-loop-small.webp', 'assets/logo-still.webp', 'assets/logo-still-small.webp',
  'data/levels.json', 'audio/manifest.json', 'icons/icon-192.png', 'icons/icon-512.png',
];
const DEV = ['localhost', '127.0.0.1'].includes(self.location.hostname);

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  if (!same) return;                                           // External services use the browser network directly
  if (DEV && same) {                                              // on localhost: always fresh files while coding
    e.respondWith(fetch(req).catch(() => caches.match(req)));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => {
    const net = fetch(req).then((res) => {
      if (res.status === 200) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => hit || (req.mode === 'navigate' ? caches.match('./') : undefined));
    return hit || net;
  }));
});
