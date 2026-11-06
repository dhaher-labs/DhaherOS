// service-worker.js v4 — kill-switch.
// The previous SW ("dhaher-labs-v3", cache-first, pre-cached the old design)
// kept serving stale pages to returning visitors. This replacement installs
// once in old browsers, deletes EVERY cache, unregisters itself, and reloads
// open tabs so they fall back to the network. New visitors never register it.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    } catch (err) { /* no-op */ }
    try { await self.registration.unregister(); } catch (err) { /* no-op */ }
    try {
      const cs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      cs.forEach((c) => { if (c.navigate) c.navigate(c.url); });
    } catch (err) { /* no-op */ }
  })());
});
