/* Rupya service worker.
 * - Caches the app shell and its fonts so the app opens without a connection.
 * - Only handles same-origin GET requests. Firebase / Google APIs are never
 *   intercepted, so no customer data is ever stored by this worker. (Firestore
 *   keeps its own offline cache in IndexedDB, which is cleared on sign-out.)
 */
const VERSION = 'v6';
const FONTS = []; // filled in at build time
const SHELL = `rupya-shell-${VERSION}`;
const ASSETS = `rupya-assets-${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((c) => c.addAll(['/', '/manifest.webmanifest', '/favicon.svg', '/icons/icon-192.png', ...FONTS]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== ASSETS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** The app page: fresh from the server if possible, otherwise the saved copy. */
function shell() {
  return fetch('/', { cache: 'no-cache', credentials: 'same-origin' })
    .then((res) => (res.ok ? res : Promise.reject(new Error('shell'))))
    .catch(() => caches.match('/').then((r) => r || Response.error()));
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/__/')) return; // Firebase Hosting reserved (auth handler)
  if (url.pathname === '/pay' || url.pathname.startsWith('/pay/')) return; // customers' pay page: always fresh, never stored as the app shell
  if (url.pathname === '/s' || url.pathname.startsWith('/s/')) return; // customers' status page: the same

  // Page navigations: network first, fall back to the cached shell offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      // Always ask the server for the latest page (never a copy the browser kept), so a new
      // release shows up on the next open even if the host sends no caching headers.
      fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
        .then((res) => (res.redirected ? new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers }) : res))
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(SHELL).then((c) => c.put('/', copy));
            return res;
          }
          // Every app path is the same single page. If the host answers "Not Found" for a deep
          // link (after a refresh or going back), open the app instead of a blank error page.
          if (res.status === 404) return shell();
          return res;
        })
        .catch(() => caches.match('/').then((r) => r || Response.error())),
    );
    return;
  }

  // Hashed build assets and icons: cache first (they never change in place).
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/') || url.pathname === '/favicon.svg') {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(ASSETS).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
  }
});
