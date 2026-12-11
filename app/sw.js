/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v121";
const DATA_CACHE = "my-plan-data-v121";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=121",
  "/qt-planning.css?v=121",
  "/report-studio.css?v=121",
  "/sobre.css?v=121",
  "/sobre.js?v=121",
  "/i18n.js?v=121",
  "/locales/pt-BR.json?v=121",
  "/locales/en-US.json?v=121",
  "/locales/es.json?v=121",
  "/locales/fr.json?v=121",
  "/locales/it.json?v=121",
  "/locales/de.json?v=121",
  "/locales/zh-CN.json?v=121",
  "/portal-layer.js?v=121",
  "/shared-utils.js?v=121",
  "/user-identity-resolver.js?v=121",
  "/user-associations-ui.js?v=121",
  "/travel-engine.js?v=121",
  "/qt-planning-engine.js?v=121",
  "/qt-planning-export.js?v=121",
  "/qt-planning-f39.js?v=121",
  "/report-studio.js?v=121",
  "/vehicles.js?v=121",
  "/countries.js?v=121",
  "/data.js?v=121",
  "/maps.js?v=121",
  "/calendar.js?v=121",
  "/drive.js?v=121",
  "/report.js?v=121",
  "/report-sections.js?v=121",
  "/api.js?v=121",
  "/minutes.js?v=121",
  "/pro-annual.js?v=121",
  "/checklists.js?v=121",
  "/pro-bi.js?v=121",
  "/actions-log.js?v=121",
  "/card-relations.js?v=121",
  "/user-admin.js?v=121",
  "/pro.js?v=121",
  "/personal-map.js?v=121",
  "/splitwise.js?v=121",
  "/journey.js?v=121",
  "/mobile-export.js?v=121",
  "/notifications.js?v=121",
  "/card-presentation.js?v=121",
  "/mobile-shell.js?v=121",
  "/doc-editor.js?v=121",
  "/event-hovercard.js?v=121",
  "/pm.css?v=121",
  "/pm-hub.js?v=121",
  "/bizagi-core.js?v=121",
  "/bizagi-pro.js?v=121",
  "/bizagi-pro.css?v=121",
  "/pm-hub-filters.js?v=121",
  "/desktop-sidebar.js?v=121",
  "/desktop-sidebar.css?v=121",
  "/board-columns.js?v=121",
  "/board-columns.css?v=121",
  "/billing.js?v=121",
  "/billing.css?v=121",
  "/billing-admin.js?v=121",
  "/landing-pricing.js?v=121",
  "/pm-deps.js?v=121",
  "/pm-templates.js?v=121",
  "/pm-capacity.js?v=121",
  "/pm-myday.js?v=121",
  "/pm-automations.js?v=121",
  "/pm-ai.js?v=121",
  "/pm-raid.js?v=121",
  "/pm-trash.js?v=121",
  "/app.js?v=121",
  "/manifest.webmanifest?v=121",
  "/icons/icon-192.png?v=121",
  "/icons/icon-512.png?v=121",
  "/icons/icon.svg?v=121"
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
