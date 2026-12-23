// Service worker: the game works offline once it has been opened.
// Strategy: network first (online you always get the latest version, and the copy is refreshed),
// the cached copy when offline.
const CACHE = 'slovo-zakon-v12';
const CORE = [
  './',
  'index.html',
  'style.css',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-512.png',
  'icons/apple-touch-icon.png',
  'icons/favicon-64.png',
  'fonts/rubik-cyrillic.woff2',
  'fonts/rubik-latin.woff2',
  'fonts/rubik-latin-ext.woff2',
  'src/main.js',
  'src/attempt.js',
  'src/progress.js',
  'src/share.js',
  'src/own.js',
  'src/workshop.js',
  'src/engine.js',
  'src/render.js',
  'src/sound.js',
  'src/levels.js',
  'src/levels/ch1.js',
  'src/levels/ch2.js',
  'src/levels/ch3.js',
  'src/levels/ch4.js',
  'src/levels/ch5.js',
  'src/levels/ch6.js',
  'src/levels/ch7.js',
  'src/levels/ch8.js',
  'src/levels/ch9.js',
];

// Path of the game's folder (e.g. "/slovo-zakon/"); sw.js sits at its root.
const ROOT = new URL('./', self.location).pathname;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(CORE.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      // Other games share this origin (ifurs.github.io): delete only our own older caches.
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('slovo-zakon-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // Opening the game ("./", "./?foo", "./index.html") is stored as the start page "./".
    // Any other navigation (e.g. opening style.css directly) keeps its own URL, so it can't replace it.
    const start = req.mode === 'navigate' && (url.pathname === ROOT || url.pathname === ROOT + 'index.html');
    const key = start ? './' : req;
    const fromCache = () => cache.match(key, { ignoreSearch: start });
    try {
      // 'no-cache' revalidates with the server, so the browser's HTTP cache can't hand us a stale file.
      const res = await fetch(req, { cache: 'no-cache' });
      if (res.ok) cache.put(key, res.clone());
      return res;
    } catch {
      return (await fromCache()) || new Response('Офлайн: цей файл ще не збережено.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }
  })());
});
