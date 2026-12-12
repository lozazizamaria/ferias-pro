/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v136";
const DATA_CACHE = "my-plan-data-v136";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=136",
  "/qt-planning.css?v=136",
  "/report-studio.css?v=136",
  "/sobre.css?v=136",
  "/sobre.js?v=136",
  "/i18n.js?v=136",
  "/locales/pt-BR.json?v=136",
  "/locales/en-US.json?v=136",
  "/locales/es.json?v=136",
  "/locales/fr.json?v=136",
  "/locales/it.json?v=136",
  "/locales/de.json?v=136",
  "/locales/zh-CN.json?v=136",
  "/portal-layer.js?v=136",
  "/shared-utils.js?v=136",
  "/user-identity-resolver.js?v=136",
  "/user-associations-ui.js?v=136",
  "/travel-engine.js?v=136",
  "/qt-planning-engine.js?v=136",
  "/qt-planning-export.js?v=136",
  "/qt-planning-f39.js?v=136",
  "/report-studio.js?v=136",
  "/vehicles.js?v=136",
  "/countries.js?v=136",
  "/data.js?v=136",
  "/maps.js?v=136",
  "/calendar.js?v=136",
  "/drive.js?v=136",
  "/report.js?v=136",
  "/report-sections.js?v=136",
  "/api.js?v=136",
  "/minutes.js?v=136",
  "/pro-annual.js?v=136",
  "/checklists.js?v=136",
  "/pro-bi.js?v=136",
  "/actions-log.js?v=136",
  "/card-relations.js?v=136",
  "/user-admin.js?v=136",
  "/pro.js?v=136",
  "/personal-map.js?v=136",
  "/splitwise.js?v=136",
  "/journey.js?v=136",
  "/mobile-export.js?v=136",
  "/notifications.js?v=136",
  "/card-presentation.js?v=136",
  "/mobile-shell.js?v=136",
  "/doc-editor.js?v=136",
  "/event-hovercard.js?v=136",
  "/pm.css?v=136",
  "/pm-hub.js?v=136",
  "/bizagi-core.js?v=136",
  "/bizagi-pro.js?v=136",
  "/bizagi-pro.css?v=136",
  "/pm-hub-filters.js?v=136",
  "/desktop-sidebar.js?v=136",
  "/desktop-sidebar.css?v=136",
  "/board-columns.js?v=136",
  "/board-columns.css?v=136",
  "/billing.js?v=136",
  "/billing.css?v=136",
  "/whatsapp.css?v=136",
  "/whatsapp-copilot.js?v=136",
  "/gcal-auto.js?v=136",
  "/storage-meter.js?v=136",
  "/billing-admin.js?v=136",
  "/landing-pricing.js?v=136",
  "/pm-deps.js?v=136",
  "/pm-templates.js?v=136",
  "/pm-capacity.js?v=136",
  "/pm-myday.js?v=136",
  "/pm-automations.js?v=136",
  "/pm-ai.js?v=136",
  "/pm-raid.js?v=136",
  "/pm-trash.js?v=136",
  "/app.js?v=136",
  "/manifest.webmanifest?v=136",
  "/icons/icon-192.png?v=136",
  "/icons/icon-512.png?v=136",
  "/icons/icon.svg?v=136"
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
