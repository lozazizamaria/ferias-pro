/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v137";
const DATA_CACHE = "my-plan-data-v137";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=137",
  "/qt-planning.css?v=137",
  "/report-studio.css?v=137",
  "/sobre.css?v=137",
  "/sobre.js?v=137",
  "/i18n.js?v=137",
  "/save-feedback.js?v=137",
  "/locales/pt-BR.json?v=137",
  "/locales/en-US.json?v=137",
  "/locales/es.json?v=137",
  "/locales/fr.json?v=137",
  "/locales/it.json?v=137",
  "/locales/de.json?v=137",
  "/locales/zh-CN.json?v=137",
  "/portal-layer.js?v=137",
  "/shared-utils.js?v=137",
  "/user-identity-resolver.js?v=137",
  "/user-associations-ui.js?v=137",
  "/travel-engine.js?v=137",
  "/qt-planning-engine.js?v=137",
  "/qt-planning-export.js?v=137",
  "/qt-planning-f39.js?v=137",
  "/report-studio.js?v=137",
  "/vehicles.js?v=137",
  "/countries.js?v=137",
  "/data.js?v=137",
  "/maps.js?v=137",
  "/calendar.js?v=137",
  "/drive.js?v=137",
  "/report.js?v=137",
  "/report-sections.js?v=137",
  "/api.js?v=137",
  "/minutes.js?v=137",
  "/pro-annual.js?v=137",
  "/checklists.js?v=137",
  "/pro-bi.js?v=137",
  "/actions-log.js?v=137",
  "/card-relations.js?v=137",
  "/user-admin.js?v=137",
  "/pro.js?v=137",
  "/personal-map.js?v=137",
  "/splitwise.js?v=137",
  "/journey.js?v=137",
  "/mobile-export.js?v=137",
  "/notifications.js?v=137",
  "/card-presentation.js?v=137",
  "/mobile-shell.js?v=137",
  "/doc-editor.js?v=137",
  "/event-hovercard.js?v=137",
  "/pm.css?v=137",
  "/pm-hub.js?v=137",
  "/bizagi-core.js?v=137",
  "/bizagi-pro.js?v=137",
  "/bizagi-pro.css?v=137",
  "/pm-hub-filters.js?v=137",
  "/desktop-sidebar.js?v=137",
  "/desktop-sidebar.css?v=137",
  "/board-columns.js?v=137",
  "/board-columns.css?v=137",
  "/billing.js?v=137",
  "/billing.css?v=137",
  "/whatsapp.css?v=137",
  "/whatsapp-copilot.js?v=137",
  "/gcal-auto.js?v=137",
  "/storage-meter.js?v=137",
  "/billing-admin.js?v=137",
  "/landing-pricing.js?v=137",
  "/pm-deps.js?v=137",
  "/pm-templates.js?v=137",
  "/pm-capacity.js?v=137",
  "/pm-myday.js?v=137",
  "/pm-automations.js?v=137",
  "/pm-ai.js?v=137",
  "/pm-raid.js?v=137",
  "/pm-trash.js?v=137",
  "/app.js?v=137",
  "/manifest.webmanifest?v=137",
  "/icons/icon-192.png?v=137",
  "/icons/icon-512.png?v=137",
  "/icons/icon.svg?v=137"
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
