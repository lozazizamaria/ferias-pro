/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v120";
const DATA_CACHE = "my-plan-data-v120";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=120",
  "/qt-planning.css?v=120",
  "/report-studio.css?v=120",
  "/sobre.css?v=120",
  "/sobre.js?v=120",
  "/i18n.js?v=120",
  "/locales/pt-BR.json?v=120",
  "/locales/en-US.json?v=120",
  "/locales/es.json?v=120",
  "/locales/fr.json?v=120",
  "/locales/it.json?v=120",
  "/locales/de.json?v=120",
  "/locales/zh-CN.json?v=120",
  "/portal-layer.js?v=120",
  "/shared-utils.js?v=120",
  "/user-identity-resolver.js?v=120",
  "/user-associations-ui.js?v=120",
  "/travel-engine.js?v=120",
  "/qt-planning-engine.js?v=120",
  "/qt-planning-export.js?v=120",
  "/qt-planning-f39.js?v=120",
  "/report-studio.js?v=120",
  "/vehicles.js?v=120",
  "/countries.js?v=120",
  "/data.js?v=120",
  "/maps.js?v=120",
  "/calendar.js?v=120",
  "/drive.js?v=120",
  "/report.js?v=120",
  "/report-sections.js?v=120",
  "/api.js?v=120",
  "/minutes.js?v=120",
  "/pro-annual.js?v=120",
  "/checklists.js?v=120",
  "/pro-bi.js?v=120",
  "/actions-log.js?v=120",
  "/card-relations.js?v=120",
  "/user-admin.js?v=120",
  "/pro.js?v=120",
  "/personal-map.js?v=120",
  "/splitwise.js?v=120",
  "/journey.js?v=120",
  "/mobile-export.js?v=120",
  "/notifications.js?v=120",
  "/card-presentation.js?v=120",
  "/mobile-shell.js?v=120",
  "/doc-editor.js?v=120",
  "/event-hovercard.js?v=120",
  "/pm.css?v=120",
  "/pm-hub.js?v=120",
  "/bizagi-core.js?v=120",
  "/bizagi-pro.js?v=120",
  "/bizagi-pro.css?v=120",
  "/pm-hub-filters.js?v=120",
  "/desktop-sidebar.js?v=120",
  "/desktop-sidebar.css?v=120",
  "/board-columns.js?v=120",
  "/board-columns.css?v=120",
  "/billing.js?v=120",
  "/billing.css?v=120",
  "/billing-admin.js?v=120",
  "/landing-pricing.js?v=120",
  "/pm-deps.js?v=120",
  "/pm-templates.js?v=120",
  "/pm-capacity.js?v=120",
  "/pm-myday.js?v=120",
  "/pm-automations.js?v=120",
  "/pm-ai.js?v=120",
  "/pm-raid.js?v=120",
  "/pm-trash.js?v=120",
  "/app.js?v=120",
  "/manifest.webmanifest?v=120",
  "/icons/icon-192.png?v=120",
  "/icons/icon-512.png?v=120",
  "/icons/icon.svg?v=120"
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
