/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v123";
const DATA_CACHE = "my-plan-data-v123";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=123",
  "/qt-planning.css?v=123",
  "/report-studio.css?v=123",
  "/sobre.css?v=123",
  "/sobre.js?v=123",
  "/i18n.js?v=123",
  "/locales/pt-BR.json?v=123",
  "/locales/en-US.json?v=123",
  "/locales/es.json?v=123",
  "/locales/fr.json?v=123",
  "/locales/it.json?v=123",
  "/locales/de.json?v=123",
  "/locales/zh-CN.json?v=123",
  "/portal-layer.js?v=123",
  "/shared-utils.js?v=123",
  "/user-identity-resolver.js?v=123",
  "/user-associations-ui.js?v=123",
  "/travel-engine.js?v=123",
  "/qt-planning-engine.js?v=123",
  "/qt-planning-export.js?v=123",
  "/qt-planning-f39.js?v=123",
  "/report-studio.js?v=123",
  "/vehicles.js?v=123",
  "/countries.js?v=123",
  "/data.js?v=123",
  "/maps.js?v=123",
  "/calendar.js?v=123",
  "/drive.js?v=123",
  "/report.js?v=123",
  "/report-sections.js?v=123",
  "/api.js?v=123",
  "/minutes.js?v=123",
  "/pro-annual.js?v=123",
  "/checklists.js?v=123",
  "/pro-bi.js?v=123",
  "/actions-log.js?v=123",
  "/card-relations.js?v=123",
  "/user-admin.js?v=123",
  "/pro.js?v=123",
  "/personal-map.js?v=123",
  "/splitwise.js?v=123",
  "/journey.js?v=123",
  "/mobile-export.js?v=123",
  "/notifications.js?v=123",
  "/card-presentation.js?v=123",
  "/mobile-shell.js?v=123",
  "/doc-editor.js?v=123",
  "/event-hovercard.js?v=123",
  "/pm.css?v=123",
  "/pm-hub.js?v=123",
  "/bizagi-core.js?v=123",
  "/bizagi-pro.js?v=123",
  "/bizagi-pro.css?v=123",
  "/pm-hub-filters.js?v=123",
  "/desktop-sidebar.js?v=123",
  "/desktop-sidebar.css?v=123",
  "/board-columns.js?v=123",
  "/board-columns.css?v=123",
  "/billing.js?v=123",
  "/billing.css?v=123",
  "/billing-admin.js?v=123",
  "/landing-pricing.js?v=123",
  "/pm-deps.js?v=123",
  "/pm-templates.js?v=123",
  "/pm-capacity.js?v=123",
  "/pm-myday.js?v=123",
  "/pm-automations.js?v=123",
  "/pm-ai.js?v=123",
  "/pm-raid.js?v=123",
  "/pm-trash.js?v=123",
  "/app.js?v=123",
  "/manifest.webmanifest?v=123",
  "/icons/icon-192.png?v=123",
  "/icons/icon-512.png?v=123",
  "/icons/icon.svg?v=123"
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
