/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v92";
const DATA_CACHE = "my-plan-data-v92";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=92",
  "/qt-planning.css?v=92",
  "/sobre.css?v=92",
  "/sobre.js?v=92",
  "/i18n.js?v=92",
  "/locales/pt-BR.json?v=92",
  "/locales/en-US.json?v=92",
  "/locales/es.json?v=92",
  "/locales/fr.json?v=92",
  "/locales/it.json?v=92",
  "/locales/de.json?v=92",
  "/locales/zh-CN.json?v=92",
  "/shared-utils.js?v=92",
  "/travel-engine.js?v=92",
  "/qt-planning-engine.js?v=92",
  "/qt-planning-export.js?v=92",
  "/qt-planning-f39.js?v=92",
  "/vehicles.js?v=92",
  "/countries.js?v=92",
  "/data.js?v=92",
  "/maps.js?v=92",
  "/calendar.js?v=92",
  "/drive.js?v=92",
  "/report.js?v=92",
  "/api.js?v=92",
  "/minutes.js?v=92",
  "/pro-annual.js?v=92",
  "/checklists.js?v=92",
  "/pro-bi.js?v=92",
  "/actions-log.js?v=92",
  "/card-relations.js?v=92",
  "/user-admin.js?v=92",
  "/pro.js?v=92",
  "/personal-map.js?v=92",
  "/splitwise.js?v=92",
  "/journey.js?v=92",
  "/mobile-export.js?v=92",
  "/notifications.js?v=92",
  "/card-presentation.js?v=92",
  "/doc-editor.js?v=92",
  "/app.js?v=92",
  "/manifest.webmanifest?v=92",
  "/icons/icon-192.png?v=92",
  "/icons/icon-512.png?v=92",
  "/icons/icon.svg?v=92"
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
