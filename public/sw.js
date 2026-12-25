// Offline cache: network first, fall back to the last good copy. Every build has a cache of its own.
// The build writes the next three lines (scripts/serviceWorkerStamp.ts).
const BUILD = 'dev';
const CORE = []; // what the game needs to start, fetched when a new build installs
const FILES = []; // every file of this build

const PREFIX = 'last-light-';
const CACHE = PREFIX + BUILD;
const full = (file) => new URL(file, self.location).href;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(CORE.map(full)))
      .then(() => self.skipWaiting()),
  );
});

// Older builds' caches go. What they hold of this build's files is carried over first, so an update never leaves the
// game unable to run offline; the rest is dropped with them.
async function retire() {
  const cache = await caches.open(CACHE);
  const wanted = new Set(FILES.map(full));
  const old = (await caches.keys()).filter((k) => k.startsWith(PREFIX) && k !== CACHE);
  for (const name of old) {
    const from = await caches.open(name);
    for (const req of await from.keys()) {
      if (wanted.has(req.url) && !(await cache.match(req))) {
        await cache.put(req, await from.match(req));
      }
    }
    await caches.delete(name);
  }
}

self.addEventListener('activate', (event) => {
  event.waitUntil(retire().then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() =>
        caches
          // Offline, the page is the page whatever its query says; a file is the same file whoever asked for it.
          .match(req, { cacheName: CACHE, ignoreSearch: req.mode === 'navigate', ignoreVary: true })
          .then((hit) => hit ?? Response.error()),
      ),
  );
});
