/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v142";
const DATA_CACHE = "my-plan-data-v142";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=142",
  "/qt-planning.css?v=142",
  "/report-studio.css?v=142",
  "/sobre.css?v=142",
  "/sobre.js?v=142",
  "/i18n.js?v=142",
  "/save-feedback.js?v=142",
  "/locales/pt-BR.json?v=142",
  "/locales/en-US.json?v=142",
  "/locales/es.json?v=142",
  "/locales/fr.json?v=142",
  "/locales/it.json?v=142",
  "/locales/de.json?v=142",
  "/locales/zh-CN.json?v=142",
  "/portal-layer.js?v=142",
  "/shared-utils.js?v=142",
  "/user-identity-resolver.js?v=142",
  "/user-associations-ui.js?v=142",
  "/travel-engine.js?v=142",
  "/qt-planning-engine.js?v=142",
  "/qt-planning-export.js?v=142",
  "/qt-planning-f39.js?v=142",
  "/report-studio.js?v=142",
  "/vehicles.js?v=142",
  "/countries.js?v=142",
  "/data.js?v=142",
  "/maps.js?v=142",
  "/calendar.js?v=142",
  "/drive.js?v=142",
  "/report.js?v=142",
  "/report-sections.js?v=142",
  "/api.js?v=142",
  "/minutes.js?v=142",
  "/pro-annual.js?v=142",
  "/checklists.js?v=142",
  "/pro-bi.js?v=142",
  "/actions-log.js?v=142",
  "/card-relations.js?v=142",
  "/user-admin.js?v=142",
  "/pro.js?v=142",
  "/personal-map.js?v=142",
  "/splitwise.js?v=142",
  "/journey.js?v=142",
  "/mobile-export.js?v=142",
  "/notifications.js?v=142",
  "/card-presentation.js?v=142",
  "/mobile-shell.js?v=142",
  "/doc-editor.js?v=142",
  "/event-hovercard.js?v=142",
  "/pm.css?v=142",
  "/pm-hub.js?v=142",
  "/bizagi-core.js?v=142",
  "/bizagi-pro.js?v=142",
  "/bizagi-pro.css?v=142",
  "/pm-hub-filters.js?v=142",
  "/desktop-sidebar.js?v=142",
  "/desktop-sidebar.css?v=142",
  "/board-columns.js?v=142",
  "/board-columns.css?v=142",
  "/billing.js?v=142",
  "/billing.css?v=142",
  "/whatsapp.css?v=142",
  "/nova.css?v=142",
  "/nova.js?v=142",
  "/whatsapp-copilot.js?v=142",
  "/gcal-auto.js?v=142",
  "/storage-meter.js?v=142",
  "/billing-admin.js?v=142",
  "/landing-pricing.js?v=142",
  "/pm-deps.js?v=142",
  "/pm-templates.js?v=142",
  "/pm-capacity.js?v=142",
  "/pm-myday.js?v=142",
  "/pm-automations.js?v=142",
  "/pm-ai.js?v=142",
  "/pm-raid.js?v=142",
  "/pm-trash.js?v=142",
  "/admin-profile-edit.js?v=142",
  "/app.js?v=142",
  "/manifest.webmanifest?v=142",
  "/icons/icon-192.png?v=142",
  "/icons/icon-512.png?v=142",
  "/icons/icon.svg?v=142"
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
