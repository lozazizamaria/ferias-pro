/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v112";
const DATA_CACHE = "my-plan-data-v112";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=112",
  "/qt-planning.css?v=112",
  "/report-studio.css?v=112",
  "/sobre.css?v=112",
  "/sobre.js?v=112",
  "/i18n.js?v=112",
  "/locales/pt-BR.json?v=112",
  "/locales/en-US.json?v=112",
  "/locales/es.json?v=112",
  "/locales/fr.json?v=112",
  "/locales/it.json?v=112",
  "/locales/de.json?v=112",
  "/locales/zh-CN.json?v=112",
  "/portal-layer.js?v=112",
  "/shared-utils.js?v=112",
  "/user-identity-resolver.js?v=112",
  "/user-associations-ui.js?v=112",
  "/travel-engine.js?v=112",
  "/qt-planning-engine.js?v=112",
  "/qt-planning-export.js?v=112",
  "/qt-planning-f39.js?v=112",
  "/report-studio.js?v=112",
  "/vehicles.js?v=112",
  "/countries.js?v=112",
  "/data.js?v=112",
  "/maps.js?v=112",
  "/calendar.js?v=112",
  "/drive.js?v=112",
  "/report.js?v=112",
  "/api.js?v=112",
  "/minutes.js?v=112",
  "/pro-annual.js?v=112",
  "/checklists.js?v=112",
  "/pro-bi.js?v=112",
  "/actions-log.js?v=112",
  "/card-relations.js?v=112",
  "/user-admin.js?v=112",
  "/pro.js?v=112",
  "/personal-map.js?v=112",
  "/splitwise.js?v=112",
  "/journey.js?v=112",
  "/mobile-export.js?v=112",
  "/notifications.js?v=112",
  "/card-presentation.js?v=112",
  "/mobile-shell.js?v=112",
  "/doc-editor.js?v=112",
  "/pm.css?v=112",
  "/pm-hub.js?v=112",
  "/pm-hub-filters.js?v=112",
  "/pm-deps.js?v=112",
  "/pm-templates.js?v=112",
  "/pm-capacity.js?v=112",
  "/pm-myday.js?v=112",
  "/pm-automations.js?v=112",
  "/pm-ai.js?v=112",
  "/pm-raid.js?v=112",
  "/pm-trash.js?v=112",
  "/app.js?v=112",
  "/manifest.webmanifest?v=112",
  "/icons/icon-192.png?v=112",
  "/icons/icon-512.png?v=112",
  "/icons/icon.svg?v=112"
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
