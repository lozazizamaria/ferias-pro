/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v139";
const DATA_CACHE = "my-plan-data-v139";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=139",
  "/qt-planning.css?v=139",
  "/report-studio.css?v=139",
  "/sobre.css?v=139",
  "/sobre.js?v=139",
  "/i18n.js?v=139",
  "/save-feedback.js?v=139",
  "/locales/pt-BR.json?v=139",
  "/locales/en-US.json?v=139",
  "/locales/es.json?v=139",
  "/locales/fr.json?v=139",
  "/locales/it.json?v=139",
  "/locales/de.json?v=139",
  "/locales/zh-CN.json?v=139",
  "/portal-layer.js?v=139",
  "/shared-utils.js?v=139",
  "/user-identity-resolver.js?v=139",
  "/user-associations-ui.js?v=139",
  "/travel-engine.js?v=139",
  "/qt-planning-engine.js?v=139",
  "/qt-planning-export.js?v=139",
  "/qt-planning-f39.js?v=139",
  "/report-studio.js?v=139",
  "/vehicles.js?v=139",
  "/countries.js?v=139",
  "/data.js?v=139",
  "/maps.js?v=139",
  "/calendar.js?v=139",
  "/drive.js?v=139",
  "/report.js?v=139",
  "/report-sections.js?v=139",
  "/api.js?v=139",
  "/minutes.js?v=139",
  "/pro-annual.js?v=139",
  "/checklists.js?v=139",
  "/pro-bi.js?v=139",
  "/actions-log.js?v=139",
  "/card-relations.js?v=139",
  "/user-admin.js?v=139",
  "/pro.js?v=139",
  "/personal-map.js?v=139",
  "/splitwise.js?v=139",
  "/journey.js?v=139",
  "/mobile-export.js?v=139",
  "/notifications.js?v=139",
  "/card-presentation.js?v=139",
  "/mobile-shell.js?v=139",
  "/doc-editor.js?v=139",
  "/event-hovercard.js?v=139",
  "/pm.css?v=139",
  "/pm-hub.js?v=139",
  "/bizagi-core.js?v=139",
  "/bizagi-pro.js?v=139",
  "/bizagi-pro.css?v=139",
  "/pm-hub-filters.js?v=139",
  "/desktop-sidebar.js?v=139",
  "/desktop-sidebar.css?v=139",
  "/board-columns.js?v=139",
  "/board-columns.css?v=139",
  "/billing.js?v=139",
  "/billing.css?v=139",
  "/whatsapp.css?v=139",
  "/nova.css?v=139",
  "/nova.js?v=139",
  "/whatsapp-copilot.js?v=139",
  "/gcal-auto.js?v=139",
  "/storage-meter.js?v=139",
  "/billing-admin.js?v=139",
  "/landing-pricing.js?v=139",
  "/pm-deps.js?v=139",
  "/pm-templates.js?v=139",
  "/pm-capacity.js?v=139",
  "/pm-myday.js?v=139",
  "/pm-automations.js?v=139",
  "/pm-ai.js?v=139",
  "/pm-raid.js?v=139",
  "/pm-trash.js?v=139",
  "/admin-profile-edit.js?v=139",
  "/app.js?v=139",
  "/manifest.webmanifest?v=139",
  "/icons/icon-192.png?v=139",
  "/icons/icon-512.png?v=139",
  "/icons/icon.svg?v=139"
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
