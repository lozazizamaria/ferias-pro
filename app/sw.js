/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v141";
const DATA_CACHE = "my-plan-data-v141";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=141",
  "/qt-planning.css?v=141",
  "/report-studio.css?v=141",
  "/sobre.css?v=141",
  "/sobre.js?v=141",
  "/i18n.js?v=141",
  "/save-feedback.js?v=141",
  "/locales/pt-BR.json?v=141",
  "/locales/en-US.json?v=141",
  "/locales/es.json?v=141",
  "/locales/fr.json?v=141",
  "/locales/it.json?v=141",
  "/locales/de.json?v=141",
  "/locales/zh-CN.json?v=141",
  "/portal-layer.js?v=141",
  "/shared-utils.js?v=141",
  "/user-identity-resolver.js?v=141",
  "/user-associations-ui.js?v=141",
  "/travel-engine.js?v=141",
  "/qt-planning-engine.js?v=141",
  "/qt-planning-export.js?v=141",
  "/qt-planning-f39.js?v=141",
  "/report-studio.js?v=141",
  "/vehicles.js?v=141",
  "/countries.js?v=141",
  "/data.js?v=141",
  "/maps.js?v=141",
  "/calendar.js?v=141",
  "/drive.js?v=141",
  "/report.js?v=141",
  "/report-sections.js?v=141",
  "/api.js?v=141",
  "/minutes.js?v=141",
  "/pro-annual.js?v=141",
  "/checklists.js?v=141",
  "/pro-bi.js?v=141",
  "/actions-log.js?v=141",
  "/card-relations.js?v=141",
  "/user-admin.js?v=141",
  "/pro.js?v=141",
  "/personal-map.js?v=141",
  "/splitwise.js?v=141",
  "/journey.js?v=141",
  "/mobile-export.js?v=141",
  "/notifications.js?v=141",
  "/card-presentation.js?v=141",
  "/mobile-shell.js?v=141",
  "/doc-editor.js?v=141",
  "/event-hovercard.js?v=141",
  "/pm.css?v=141",
  "/pm-hub.js?v=141",
  "/bizagi-core.js?v=141",
  "/bizagi-pro.js?v=141",
  "/bizagi-pro.css?v=141",
  "/pm-hub-filters.js?v=141",
  "/desktop-sidebar.js?v=141",
  "/desktop-sidebar.css?v=141",
  "/board-columns.js?v=141",
  "/board-columns.css?v=141",
  "/billing.js?v=141",
  "/billing.css?v=141",
  "/whatsapp.css?v=141",
  "/nova.css?v=141",
  "/nova.js?v=141",
  "/whatsapp-copilot.js?v=141",
  "/gcal-auto.js?v=141",
  "/storage-meter.js?v=141",
  "/billing-admin.js?v=141",
  "/landing-pricing.js?v=141",
  "/pm-deps.js?v=141",
  "/pm-templates.js?v=141",
  "/pm-capacity.js?v=141",
  "/pm-myday.js?v=141",
  "/pm-automations.js?v=141",
  "/pm-ai.js?v=141",
  "/pm-raid.js?v=141",
  "/pm-trash.js?v=141",
  "/admin-profile-edit.js?v=141",
  "/app.js?v=141",
  "/manifest.webmanifest?v=141",
  "/icons/icon-192.png?v=141",
  "/icons/icon-512.png?v=141",
  "/icons/icon.svg?v=141"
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
