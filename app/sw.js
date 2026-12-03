/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v89";
const DATA_CACHE = "my-plan-data-v89";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=89",
  "/qt-planning.css?v=89",
  "/sobre.css?v=89",
  "/sobre.js?v=89",
  "/i18n.js?v=89",
  "/locales/pt-BR.json?v=89",
  "/locales/en-US.json?v=89",
  "/locales/es.json?v=89",
  "/locales/fr.json?v=89",
  "/locales/it.json?v=89",
  "/locales/de.json?v=89",
  "/locales/zh-CN.json?v=89",
  "/shared-utils.js?v=89",
  "/travel-engine.js?v=89",
  "/qt-planning-engine.js?v=89",
  "/qt-planning-export.js?v=89",
  "/qt-planning-f39.js?v=89",
  "/vehicles.js?v=89",
  "/countries.js?v=89",
  "/data.js?v=89",
  "/maps.js?v=89",
  "/calendar.js?v=89",
  "/drive.js?v=89",
  "/report.js?v=89",
  "/api.js?v=89",
  "/minutes.js?v=89",
  "/pro-annual.js?v=89",
  "/checklists.js?v=89",
  "/pro-bi.js?v=89",
  "/actions-log.js?v=89",
  "/card-relations.js?v=89",
  "/user-admin.js?v=89",
  "/pro.js?v=89",
  "/personal-map.js?v=89",
  "/splitwise.js?v=89",
  "/journey.js?v=89",
  "/mobile-export.js?v=89",
  "/notifications.js?v=89",
  "/card-presentation.js?v=89",
  "/app.js?v=89",
  "/manifest.webmanifest?v=89",
  "/icons/icon-192.png?v=89",
  "/icons/icon-512.png?v=89",
  "/icons/icon.svg?v=89"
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
