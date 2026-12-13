/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v144";
const DATA_CACHE = "my-plan-data-v144";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=144",
  "/qt-planning.css?v=144",
  "/report-studio.css?v=144",
  "/sobre.css?v=144",
  "/sobre.js?v=144",
  "/i18n.js?v=144",
  "/save-feedback.js?v=144",
  "/locales/pt-BR.json?v=144",
  "/locales/en-US.json?v=144",
  "/locales/es.json?v=144",
  "/locales/fr.json?v=144",
  "/locales/it.json?v=144",
  "/locales/de.json?v=144",
  "/locales/zh-CN.json?v=144",
  "/portal-layer.js?v=144",
  "/shared-utils.js?v=144",
  "/user-identity-resolver.js?v=144",
  "/user-associations-ui.js?v=144",
  "/travel-engine.js?v=144",
  "/qt-planning-engine.js?v=144",
  "/qt-planning-export.js?v=144",
  "/qt-planning-f39.js?v=144",
  "/report-studio.js?v=144",
  "/vehicles.js?v=144",
  "/countries.js?v=144",
  "/data.js?v=144",
  "/maps.js?v=144",
  "/calendar.js?v=144",
  "/drive.js?v=144",
  "/report.js?v=144",
  "/report-sections.js?v=144",
  "/api.js?v=144",
  "/minutes.js?v=144",
  "/pro-annual.js?v=144",
  "/checklists.js?v=144",
  "/pro-bi.js?v=144",
  "/actions-log.js?v=144",
  "/card-relations.js?v=144",
  "/user-admin.js?v=144",
  "/pro.js?v=144",
  "/personal-map.js?v=144",
  "/splitwise.js?v=144",
  "/journey.js?v=144",
  "/mobile-export.js?v=144",
  "/notifications.js?v=144",
  "/card-presentation.js?v=144",
  "/mobile-shell.js?v=144",
  "/doc-editor.js?v=144",
  "/event-hovercard.js?v=144",
  "/pm.css?v=144",
  "/pm-hub.js?v=144",
  "/bizagi-core.js?v=144",
  "/bizagi-pro.js?v=144",
  "/bizagi-pro.css?v=144",
  "/pm-hub-filters.js?v=144",
  "/desktop-sidebar.js?v=144",
  "/desktop-sidebar.css?v=144",
  "/board-columns.js?v=144",
  "/board-columns.css?v=144",
  "/billing.js?v=144",
  "/billing.css?v=144",
  "/whatsapp.css?v=144",
  "/nova.css?v=144",
  "/nova.js?v=144",
  "/whatsapp-copilot.js?v=144",
  "/gcal-auto.js?v=144",
  "/storage-meter.js?v=144",
  "/billing-admin.js?v=144",
  "/landing-pricing.js?v=144",
  "/pm-deps.js?v=144",
  "/pm-templates.js?v=144",
  "/pm-capacity.js?v=144",
  "/pm-myday.js?v=144",
  "/pm-automations.js?v=144",
  "/pm-ai.js?v=144",
  "/pm-raid.js?v=144",
  "/pm-trash.js?v=144",
  "/admin-profile-edit.js?v=144",
  "/app.js?v=144",
  "/manifest.webmanifest?v=144",
  "/icons/icon-192.png?v=144",
  "/icons/icon-512.png?v=144",
  "/icons/icon.svg?v=144"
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
