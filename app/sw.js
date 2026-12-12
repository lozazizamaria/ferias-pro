/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v138";
const DATA_CACHE = "my-plan-data-v138";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=138",
  "/qt-planning.css?v=138",
  "/report-studio.css?v=138",
  "/sobre.css?v=138",
  "/sobre.js?v=138",
  "/i18n.js?v=138",
  "/save-feedback.js?v=138",
  "/locales/pt-BR.json?v=138",
  "/locales/en-US.json?v=138",
  "/locales/es.json?v=138",
  "/locales/fr.json?v=138",
  "/locales/it.json?v=138",
  "/locales/de.json?v=138",
  "/locales/zh-CN.json?v=138",
  "/portal-layer.js?v=138",
  "/shared-utils.js?v=138",
  "/user-identity-resolver.js?v=138",
  "/user-associations-ui.js?v=138",
  "/travel-engine.js?v=138",
  "/qt-planning-engine.js?v=138",
  "/qt-planning-export.js?v=138",
  "/qt-planning-f39.js?v=138",
  "/report-studio.js?v=138",
  "/vehicles.js?v=138",
  "/countries.js?v=138",
  "/data.js?v=138",
  "/maps.js?v=138",
  "/calendar.js?v=138",
  "/drive.js?v=138",
  "/report.js?v=138",
  "/report-sections.js?v=138",
  "/api.js?v=138",
  "/minutes.js?v=138",
  "/pro-annual.js?v=138",
  "/checklists.js?v=138",
  "/pro-bi.js?v=138",
  "/actions-log.js?v=138",
  "/card-relations.js?v=138",
  "/user-admin.js?v=138",
  "/pro.js?v=138",
  "/personal-map.js?v=138",
  "/splitwise.js?v=138",
  "/journey.js?v=138",
  "/mobile-export.js?v=138",
  "/notifications.js?v=138",
  "/card-presentation.js?v=138",
  "/mobile-shell.js?v=138",
  "/doc-editor.js?v=138",
  "/event-hovercard.js?v=138",
  "/pm.css?v=138",
  "/pm-hub.js?v=138",
  "/bizagi-core.js?v=138",
  "/bizagi-pro.js?v=138",
  "/bizagi-pro.css?v=138",
  "/pm-hub-filters.js?v=138",
  "/desktop-sidebar.js?v=138",
  "/desktop-sidebar.css?v=138",
  "/board-columns.js?v=138",
  "/board-columns.css?v=138",
  "/billing.js?v=138",
  "/billing.css?v=138",
  "/whatsapp.css?v=138",
  "/nova.css?v=138",
  "/nova.js?v=138",
  "/whatsapp-copilot.js?v=138",
  "/gcal-auto.js?v=138",
  "/storage-meter.js?v=138",
  "/billing-admin.js?v=138",
  "/landing-pricing.js?v=138",
  "/pm-deps.js?v=138",
  "/pm-templates.js?v=138",
  "/pm-capacity.js?v=138",
  "/pm-myday.js?v=138",
  "/pm-automations.js?v=138",
  "/pm-ai.js?v=138",
  "/pm-raid.js?v=138",
  "/pm-trash.js?v=138",
  "/app.js?v=138",
  "/manifest.webmanifest?v=138",
  "/icons/icon-192.png?v=138",
  "/icons/icon-512.png?v=138",
  "/icons/icon.svg?v=138"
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
