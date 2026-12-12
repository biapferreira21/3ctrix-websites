// Only an offline navigation fallback. No catalogue, account, API response,
// credentials or browsing history is cached or stored by this worker.
const offlinePage = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#f8f6f0"><title>You're offline | 3C Trix Atlas</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f8f6f0;color:#16392b;font:16px/1.6 system-ui,sans-serif}main{max-width:420px;padding:32px}span{font-size:14px}h1{font-size:32px;line-height:1.2}p{color:#4d594a}a{display:inline-block;background:#245b46;color:white;padding:11px 20px;border-radius:10px;text-decoration:none}</style></head><body><main><span>3C Trix / Atlas</span><h1>You're offline.</h1><p>Reconnect to check current event dates and information.</p><a href="/events">Try again</a></main></body></html>`;
self.addEventListener("install", (event) =>
  event.waitUntil(self.skipWaiting()),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("fetch", (event) => {
  const request = event.request,
    url = new URL(request.url);
  if (
    request.method !== "GET" ||
    request.mode !== "navigate" ||
    url.origin !== self.location.origin ||
    !(url.pathname === "/events" || url.pathname.startsWith("/events/"))
  )
    return;
  event.respondWith(
    fetch(request).catch(
      () =>
        new Response(offlinePage, {
          status: 503,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store",
          },
        }),
    ),
  );
});
