/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v98";
const DATA_CACHE = "my-plan-data-v98";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=98",
  "/qt-planning.css?v=98",
  "/sobre.css?v=98",
  "/sobre.js?v=98",
  "/i18n.js?v=98",
  "/locales/pt-BR.json?v=98",
  "/locales/en-US.json?v=98",
  "/locales/es.json?v=98",
  "/locales/fr.json?v=98",
  "/locales/it.json?v=98",
  "/locales/de.json?v=98",
  "/locales/zh-CN.json?v=98",
  "/shared-utils.js?v=98",
  "/user-identity-resolver.js?v=98",
  "/user-associations-ui.js?v=98",
  "/travel-engine.js?v=98",
  "/qt-planning-engine.js?v=98",
  "/qt-planning-export.js?v=98",
  "/qt-planning-f39.js?v=98",
  "/vehicles.js?v=98",
  "/countries.js?v=98",
  "/data.js?v=98",
  "/maps.js?v=98",
  "/calendar.js?v=98",
  "/drive.js?v=98",
  "/report.js?v=98",
  "/api.js?v=98",
  "/minutes.js?v=98",
  "/pro-annual.js?v=98",
  "/checklists.js?v=98",
  "/pro-bi.js?v=98",
  "/actions-log.js?v=98",
  "/card-relations.js?v=98",
  "/user-admin.js?v=98",
  "/pro.js?v=98",
  "/personal-map.js?v=98",
  "/splitwise.js?v=98",
  "/journey.js?v=98",
  "/mobile-export.js?v=98",
  "/notifications.js?v=98",
  "/card-presentation.js?v=98",
  "/doc-editor.js?v=98",
  "/app.js?v=98",
  "/manifest.webmanifest?v=98",
  "/icons/icon-192.png?v=98",
  "/icons/icon-512.png?v=98",
  "/icons/icon.svg?v=98"
];

/* Apenas leituras essenciais GET ficam disponíveis em fallback offline read-only. */
const OFFLINE_API = [
  "/api/auth/me",
  "/api/auth/config",
  "/api/trips",
  "/api/crossings"
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(k => k !== CACHE && k !== DATA_CACHE).map(k => caches.delete(k))
    ))
  );
  self.clients.claim();
});

async function networkFirstApi(request) {
  try {
    const res = await fetch(request);
    if (res && res.ok) {
      const copy = res.clone();
      caches.open(DATA_CACHE).then(c => c.put(request, copy)).catch(() => {});
    }
    return res;
  } catch {
    const cached = await caches.match(request);
    if (cached) {
      const headers = new Headers(cached.headers);
      headers.set("X-Offline-Cache", "1");
      return new Response(await cached.blob(), { status: cached.status, headers });
    }
    return new Response(
      JSON.stringify({ ok: false, offline: true, error: "Sem conexão e sem dados em cache offline para esta consulta." }),
      { status: 503, headers: { "Content-Type": "application/json; charset=utf-8" } }
    );
  }
}

self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== location.origin) return;

  if (url.pathname.startsWith("/api/")) {
    if (url.pathname.includes("/attachments/") || url.pathname.includes("/download") || url.pathname.includes("/pkpass")) return;
    if (!OFFLINE_API.some(p => url.pathname === p || url.pathname.startsWith(p + "/"))) return;
    event.respondWith(networkFirstApi(request));
    return;
  }

  event.respondWith(
    fetch(request)
      .then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(request, copy)).catch(() => {});
        }
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (request.mode === "navigate") {
          const fallback = await caches.match("/index.html");
          if (fallback) return fallback;
        }
        throw new Error("offline");
      })
  );
});
