/*
 * ADV employee attendance app - service worker (scope /staff/).
 *
 * Caches ONLY the app shell's static files (build assets, icons, the offline
 * page). Pages, salary slips, attendance data, login responses and every
 * POST (punch in / out) always go to the server and are never cached: a
 * punch is saved only when the server confirms it. There is no offline queue.
 *
 * Bump VERSION to roll out a new worker; old caches are deleted on activate.
 */
const VERSION = "adv-staff-v2";
const SHELL = ["/staff/offline.html", "/staff/icon-192.png", "/staff/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "skip-waiting") self.skipWaiting();
});

// a punch reminder was tapped: open the app
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => new URL(c.url).pathname.startsWith("/staff"));
      return open ? open.focus() : self.clients.openWindow("/staff");
    }),
  );
});

function isStaticAsset(url) {
  return url.origin === self.location.origin && (url.pathname.startsWith("/_next/static/") || SHELL.includes(url.pathname));
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return; // punches and other actions: straight to the server
  const url = new URL(req.url);

  if (req.mode === "navigate") {
    // always the live page; when the phone is offline show the offline notice (nothing stored)
    event.respondWith(fetch(req).catch(() => caches.match("/staff/offline.html")));
    return;
  }
  if (isStaticAsset(url)) {
    // build files have unique names, so the cached copy is always right
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(VERSION).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
  }
  // everything else (data, PDFs, slips): network only, not cached
});
