/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v91";
const DATA_CACHE = "my-plan-data-v91";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=91",
  "/qt-planning.css?v=91",
  "/sobre.css?v=91",
  "/sobre.js?v=91",
  "/i18n.js?v=91",
  "/locales/pt-BR.json?v=91",
  "/locales/en-US.json?v=91",
  "/locales/es.json?v=91",
  "/locales/fr.json?v=91",
  "/locales/it.json?v=91",
  "/locales/de.json?v=91",
  "/locales/zh-CN.json?v=91",
  "/shared-utils.js?v=91",
  "/travel-engine.js?v=91",
  "/qt-planning-engine.js?v=91",
  "/qt-planning-export.js?v=91",
  "/qt-planning-f39.js?v=91",
  "/vehicles.js?v=91",
  "/countries.js?v=91",
  "/data.js?v=91",
  "/maps.js?v=91",
  "/calendar.js?v=91",
  "/drive.js?v=91",
  "/report.js?v=91",
  "/api.js?v=91",
  "/minutes.js?v=91",
  "/pro-annual.js?v=91",
  "/checklists.js?v=91",
  "/pro-bi.js?v=91",
  "/actions-log.js?v=91",
  "/card-relations.js?v=91",
  "/user-admin.js?v=91",
  "/pro.js?v=91",
  "/personal-map.js?v=91",
  "/splitwise.js?v=91",
  "/journey.js?v=91",
  "/mobile-export.js?v=91",
  "/notifications.js?v=91",
  "/card-presentation.js?v=91",
  "/doc-editor.js?v=91",
  "/app.js?v=91",
  "/manifest.webmanifest?v=91",
  "/icons/icon-192.png?v=91",
  "/icons/icon-512.png?v=91",
  "/icons/icon.svg?v=91"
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
