/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v143";
const DATA_CACHE = "my-plan-data-v143";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=143",
  "/qt-planning.css?v=143",
  "/report-studio.css?v=143",
  "/sobre.css?v=143",
  "/sobre.js?v=143",
  "/i18n.js?v=143",
  "/save-feedback.js?v=143",
  "/locales/pt-BR.json?v=143",
  "/locales/en-US.json?v=143",
  "/locales/es.json?v=143",
  "/locales/fr.json?v=143",
  "/locales/it.json?v=143",
  "/locales/de.json?v=143",
  "/locales/zh-CN.json?v=143",
  "/portal-layer.js?v=143",
  "/shared-utils.js?v=143",
  "/user-identity-resolver.js?v=143",
  "/user-associations-ui.js?v=143",
  "/travel-engine.js?v=143",
  "/qt-planning-engine.js?v=143",
  "/qt-planning-export.js?v=143",
  "/qt-planning-f39.js?v=143",
  "/report-studio.js?v=143",
  "/vehicles.js?v=143",
  "/countries.js?v=143",
  "/data.js?v=143",
  "/maps.js?v=143",
  "/calendar.js?v=143",
  "/drive.js?v=143",
  "/report.js?v=143",
  "/report-sections.js?v=143",
  "/api.js?v=143",
  "/minutes.js?v=143",
  "/pro-annual.js?v=143",
  "/checklists.js?v=143",
  "/pro-bi.js?v=143",
  "/actions-log.js?v=143",
  "/card-relations.js?v=143",
  "/user-admin.js?v=143",
  "/pro.js?v=143",
  "/personal-map.js?v=143",
  "/splitwise.js?v=143",
  "/journey.js?v=143",
  "/mobile-export.js?v=143",
  "/notifications.js?v=143",
  "/card-presentation.js?v=143",
  "/mobile-shell.js?v=143",
  "/doc-editor.js?v=143",
  "/event-hovercard.js?v=143",
  "/pm.css?v=143",
  "/pm-hub.js?v=143",
  "/bizagi-core.js?v=143",
  "/bizagi-pro.js?v=143",
  "/bizagi-pro.css?v=143",
  "/pm-hub-filters.js?v=143",
  "/desktop-sidebar.js?v=143",
  "/desktop-sidebar.css?v=143",
  "/board-columns.js?v=143",
  "/board-columns.css?v=143",
  "/billing.js?v=143",
  "/billing.css?v=143",
  "/whatsapp.css?v=143",
  "/nova.css?v=143",
  "/nova.js?v=143",
  "/whatsapp-copilot.js?v=143",
  "/gcal-auto.js?v=143",
  "/storage-meter.js?v=143",
  "/billing-admin.js?v=143",
  "/landing-pricing.js?v=143",
  "/pm-deps.js?v=143",
  "/pm-templates.js?v=143",
  "/pm-capacity.js?v=143",
  "/pm-myday.js?v=143",
  "/pm-automations.js?v=143",
  "/pm-ai.js?v=143",
  "/pm-raid.js?v=143",
  "/pm-trash.js?v=143",
  "/admin-profile-edit.js?v=143",
  "/app.js?v=143",
  "/manifest.webmanifest?v=143",
  "/icons/icon-192.png?v=143",
  "/icons/icon-512.png?v=143",
  "/icons/icon.svg?v=143"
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
