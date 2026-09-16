/* Service worker — network-first so Natasha always gets the latest lessons,
   with an offline cache fallback. Bump CACHE on each release.
   Only ever delete OUR OWN old caches (PREFIX match): Cache Storage is per-ORIGIN, and
   Spanish Quest (orsag87.github.io/spanish-quest/) shares this origin. Deleting
   "everything that isn't CACHE" wiped its offline copy on every release here. */
const PREFIX = "czech-quest-";
const CACHE = PREFIX + "v14";
const ASSETS = ["./", "./index.html", "./app.js", "./content.js", "./manifest.json"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    fetch(e.request)
      .then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request).then(r => r || caches.match("./index.html")))
  );
});
