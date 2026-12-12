/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v122";
const DATA_CACHE = "my-plan-data-v122";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=122",
  "/qt-planning.css?v=122",
  "/report-studio.css?v=122",
  "/sobre.css?v=122",
  "/sobre.js?v=122",
  "/i18n.js?v=122",
  "/locales/pt-BR.json?v=122",
  "/locales/en-US.json?v=122",
  "/locales/es.json?v=122",
  "/locales/fr.json?v=122",
  "/locales/it.json?v=122",
  "/locales/de.json?v=122",
  "/locales/zh-CN.json?v=122",
  "/portal-layer.js?v=122",
  "/shared-utils.js?v=122",
  "/user-identity-resolver.js?v=122",
  "/user-associations-ui.js?v=122",
  "/travel-engine.js?v=122",
  "/qt-planning-engine.js?v=122",
  "/qt-planning-export.js?v=122",
  "/qt-planning-f39.js?v=122",
  "/report-studio.js?v=122",
  "/vehicles.js?v=122",
  "/countries.js?v=122",
  "/data.js?v=122",
  "/maps.js?v=122",
  "/calendar.js?v=122",
  "/drive.js?v=122",
  "/report.js?v=122",
  "/report-sections.js?v=122",
  "/api.js?v=122",
  "/minutes.js?v=122",
  "/pro-annual.js?v=122",
  "/checklists.js?v=122",
  "/pro-bi.js?v=122",
  "/actions-log.js?v=122",
  "/card-relations.js?v=122",
  "/user-admin.js?v=122",
  "/pro.js?v=122",
  "/personal-map.js?v=122",
  "/splitwise.js?v=122",
  "/journey.js?v=122",
  "/mobile-export.js?v=122",
  "/notifications.js?v=122",
  "/card-presentation.js?v=122",
  "/mobile-shell.js?v=122",
  "/doc-editor.js?v=122",
  "/event-hovercard.js?v=122",
  "/pm.css?v=122",
  "/pm-hub.js?v=122",
  "/bizagi-core.js?v=122",
  "/bizagi-pro.js?v=122",
  "/bizagi-pro.css?v=122",
  "/pm-hub-filters.js?v=122",
  "/desktop-sidebar.js?v=122",
  "/desktop-sidebar.css?v=122",
  "/board-columns.js?v=122",
  "/board-columns.css?v=122",
  "/billing.js?v=122",
  "/billing.css?v=122",
  "/billing-admin.js?v=122",
  "/landing-pricing.js?v=122",
  "/pm-deps.js?v=122",
  "/pm-templates.js?v=122",
  "/pm-capacity.js?v=122",
  "/pm-myday.js?v=122",
  "/pm-automations.js?v=122",
  "/pm-ai.js?v=122",
  "/pm-raid.js?v=122",
  "/pm-trash.js?v=122",
  "/app.js?v=122",
  "/manifest.webmanifest?v=122",
  "/icons/icon-192.png?v=122",
  "/icons/icon-512.png?v=122",
  "/icons/icon.svg?v=122"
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
