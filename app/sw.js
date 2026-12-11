/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v119";
const DATA_CACHE = "my-plan-data-v119";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=119",
  "/qt-planning.css?v=119",
  "/report-studio.css?v=119",
  "/sobre.css?v=119",
  "/sobre.js?v=119",
  "/i18n.js?v=119",
  "/locales/pt-BR.json?v=119",
  "/locales/en-US.json?v=119",
  "/locales/es.json?v=119",
  "/locales/fr.json?v=119",
  "/locales/it.json?v=119",
  "/locales/de.json?v=119",
  "/locales/zh-CN.json?v=119",
  "/portal-layer.js?v=119",
  "/shared-utils.js?v=119",
  "/user-identity-resolver.js?v=119",
  "/user-associations-ui.js?v=119",
  "/travel-engine.js?v=119",
  "/qt-planning-engine.js?v=119",
  "/qt-planning-export.js?v=119",
  "/qt-planning-f39.js?v=119",
  "/report-studio.js?v=119",
  "/vehicles.js?v=119",
  "/countries.js?v=119",
  "/data.js?v=119",
  "/maps.js?v=119",
  "/calendar.js?v=119",
  "/drive.js?v=119",
  "/report.js?v=119",
  "/api.js?v=119",
  "/minutes.js?v=119",
  "/pro-annual.js?v=119",
  "/checklists.js?v=119",
  "/pro-bi.js?v=119",
  "/actions-log.js?v=119",
  "/card-relations.js?v=119",
  "/user-admin.js?v=119",
  "/pro.js?v=119",
  "/personal-map.js?v=119",
  "/splitwise.js?v=119",
  "/journey.js?v=119",
  "/mobile-export.js?v=119",
  "/notifications.js?v=119",
  "/card-presentation.js?v=119",
  "/mobile-shell.js?v=119",
  "/doc-editor.js?v=119",
  "/event-hovercard.js?v=119",
  "/pm.css?v=119",
  "/pm-hub.js?v=119",
  "/bizagi-core.js?v=119",
  "/bizagi-pro.js?v=119",
  "/bizagi-pro.css?v=119",
  "/pm-hub-filters.js?v=119",
  "/desktop-sidebar.js?v=119",
  "/desktop-sidebar.css?v=119",
  "/board-columns.js?v=119",
  "/board-columns.css?v=119",
  "/billing.js?v=119",
  "/billing.css?v=119",
  "/billing-admin.js?v=119",
  "/landing-pricing.js?v=119",
  "/pm-deps.js?v=119",
  "/pm-templates.js?v=119",
  "/pm-capacity.js?v=119",
  "/pm-myday.js?v=119",
  "/pm-automations.js?v=119",
  "/pm-ai.js?v=119",
  "/pm-raid.js?v=119",
  "/pm-trash.js?v=119",
  "/app.js?v=119",
  "/manifest.webmanifest?v=119",
  "/icons/icon-192.png?v=119",
  "/icons/icon-512.png?v=119",
  "/icons/icon.svg?v=119"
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
