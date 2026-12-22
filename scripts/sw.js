// Lets the game open with no signal. The build fills in VERSION and FILES (see vite.config.ts).
const VERSION = '__VERSION__';
const FILES = __FILES__;
const CACHE = `letter-riot-${VERSION}`;
/** How long a weak signal gets before the saved copy of the page is used. */
const PATIENCE_MS = 3000;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // 'reload' skips the browser's ordinary cache, which may still hold the previous version.
      .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('letter-riot-') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

// The page comes from the network when it can, so a new version shows at once.
async function page(request) {
  const saved = await caches.match('./', { cacheName: CACHE });
  if (!saved) return fetch(request);
  try {
    // 'no-cache' asks the server even while the browser's own copy still counts as fresh.
    const fresh = await fetch(request, { cache: 'no-cache', signal: AbortSignal.timeout(PATIENCE_MS) });
    return fresh.ok ? fresh : saved;
  } catch {
    return saved;
  }
}

// Everything else belongs to one version of the game, so the saved copy is as good as the server's.
async function file(request) {
  return (await caches.match(request, { cacheName: CACHE, ignoreVary: true })) ?? fetch(request);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  // The room server and leaderboard live elsewhere and are left alone.
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(request.mode === 'navigate' ? page(request) : file(request));
});
