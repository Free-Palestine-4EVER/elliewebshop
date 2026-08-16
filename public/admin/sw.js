/* Ellie admin — service worker.
 *
 * Scope is /admin and nothing else. It is registered from the admin page only and lives at
 * /admin/sw.js on purpose: a worker registered at the site root would take control of the
 * customer-facing storefront too, and a stale shop page is a much worse failure than a stale
 * dashboard.
 *
 * The rule that matters: NOTHING under /api/ is ever cached or ever served from cache. This
 * dashboard's whole job is telling Maryam which orders came in, what is in stock and what a
 * customer owes. A cached order list that is twenty minutes old is not a degraded experience,
 * it is wrong information she would act on. So the API is network-only, and when the network
 * is gone the request fails and the dashboard says so.
 *
 * What IS cached is the shell: the HTML, the logo, the icons. That is what makes it launch
 * instantly from the home screen instead of showing a white page while the phone wakes up its
 * radio. Bump SHELL when the admin HTML changes so the old shell is evicted.
 */
const SHELL = "ellie-admin-v1";
const SHELL_FILES = [
  "/admin",
  "/admin/manifest.webmanifest",
  "/assets/brand/ellie-mark.png",
  "/assets/brand/ellie-mark-cream.png",
  "/assets/brand/ellie-icon-512.png",
  "/assets/brand/ellie-favicon.png",
];

self.addEventListener("install", (e) => {
  // addAll rejects the whole install if any single file 404s, which would leave the admin
  // permanently uninstallable over one renamed icon. Each file is added on its own instead.
  e.waitUntil(
    caches.open(SHELL)
      .then((c) => Promise.all(SHELL_FILES.map((u) => c.add(u).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);

  // Never touch another origin, never touch a non-GET, and never touch the API.
  if (url.origin !== self.location.origin) return;
  if (req.method !== "GET") return;
  if (url.pathname.startsWith("/api/")) return;

  // Uploads are content-addressed by filename and can be served from cache once seen, but a
  // product photo Maryam just replaced must not stick around, so the cache copy is refreshed
  // in the background every time.
  const isShell = url.pathname === "/admin" || url.pathname.startsWith("/admin/") ||
                  url.pathname.startsWith("/assets/") || url.pathname.startsWith("/uploads/");
  if (!isShell) return;

  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(SHELL).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match("/admin")))
  );
});
