const CACHE = "mystri-shell-BUILD_HASH";
const SHELL = ["/", "/manifest.webmanifest", "/mystri-mark.svg", /* ASSETS */];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith("mystri-shell-") && key !== CACHE)
    .map(key => caches.delete(key)))));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (!SHELL.includes(url.pathname)) return;
  const key = url.pathname;
  event.respondWith(caches.open(CACHE).then(async cache => {
    const saved = await cache.match(key);
    if (saved && key !== "/") return saved;
    try { return await fetch(request); }
    catch { return saved || Response.error(); }
  }));
});
