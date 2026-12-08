const CACHE_NAME = "optical-crm-shell-__SW_BUILD_ID__";
const SHELL_ASSETS = [
  "/",
  "/manifest.webmanifest",
  "/favicon.ico",
  "/icons/favicon-32x32.png",
  "/icons/apple-touch-icon-180.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

const OFFLINE_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>Offline — Harshu Opticals CRM</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 0; min-height: 100dvh; display: grid; place-items: center; background: #0f172a; color: #f8fafc; padding: 24px; text-align: center; }
    .card { max-width: 380px; background: #1e293b; border: 1px solid #334155; border-radius: 16px; padding: 28px 24px; }
    h1 { font-size: 1.25rem; margin: 0 0 8px; }
    p { font-size: 0.92rem; color: #cbd5e1; margin: 0 0 20px; line-height: 1.5; }
    button { background: #0f766e; color: #fff; border: 0; border-radius: 10px; padding: 12px 20px; font-weight: 700; font-size: 0.95rem; cursor: pointer; }
  </style>
</head>
<body>
  <div class="card">
    <h1>You're currently offline</h1>
    <p>Harshu Opticals CRM needs an internet connection to load live customer records. Your login session is preserved.</p>
    <button onclick="window.location.reload()">Try Again</button>
  </div>
</body>
</html>`;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS).catch(() => undefined)),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Strictly NetworkOnly for API endpoints and public /r/:slug short-link redirects.
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname === "/r" ||
    url.pathname.startsWith("/r/")
  ) {
    return;
  }

  // App navigation requests: network-first, fallback to cached shell or offline page.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cached = await caches.match("/");
        return (
          cached ||
          new Response(OFFLINE_HTML, {
            status: 503,
            headers: { "Content-Type": "text/html; charset=utf-8" },
          })
        );
      }),
    );
    return;
  }

  // Hashed static assets & icons: cache-first with background fill.
  if (
    url.pathname.startsWith("/assets/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/favicon.ico" ||
    url.pathname === "/manifest.webmanifest"
  ) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
  }
});
