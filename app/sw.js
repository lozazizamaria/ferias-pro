/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v145";
const DATA_CACHE = "my-plan-data-v145";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=145",
  "/qt-planning.css?v=145",
  "/report-studio.css?v=145",
  "/sobre.css?v=145",
  "/sobre.js?v=145",
  "/i18n.js?v=145",
  "/save-feedback.js?v=145",
  "/locales/pt-BR.json?v=145",
  "/locales/en-US.json?v=145",
  "/locales/es.json?v=145",
  "/locales/fr.json?v=145",
  "/locales/it.json?v=145",
  "/locales/de.json?v=145",
  "/locales/zh-CN.json?v=145",
  "/portal-layer.js?v=145",
  "/shared-utils.js?v=145",
  "/user-identity-resolver.js?v=145",
  "/user-associations-ui.js?v=145",
  "/travel-engine.js?v=145",
  "/qt-planning-engine.js?v=145",
  "/qt-planning-export.js?v=145",
  "/qt-planning-f39.js?v=145",
  "/report-studio.js?v=145",
  "/vehicles.js?v=145",
  "/countries.js?v=145",
  "/data.js?v=145",
  "/maps.js?v=145",
  "/calendar.js?v=145",
  "/drive.js?v=145",
  "/report.js?v=145",
  "/report-sections.js?v=145",
  "/api.js?v=145",
  "/minutes.js?v=145",
  "/pro-annual.js?v=145",
  "/checklists.js?v=145",
  "/pro-bi.js?v=145",
  "/actions-log.js?v=145",
  "/card-relations.js?v=145",
  "/user-admin.js?v=145",
  "/pro.js?v=145",
  "/personal-map.js?v=145",
  "/splitwise.js?v=145",
  "/journey.js?v=145",
  "/mobile-export.js?v=145",
  "/notifications.js?v=145",
  "/card-presentation.js?v=145",
  "/mobile-shell.js?v=145",
  "/doc-editor.js?v=145",
  "/event-hovercard.js?v=145",
  "/pm.css?v=145",
  "/pm-hub.js?v=145",
  "/bizagi-core.js?v=145",
  "/bizagi-pro.js?v=145",
  "/bizagi-pro.css?v=145",
  "/pm-hub-filters.js?v=145",
  "/desktop-sidebar.js?v=145",
  "/desktop-sidebar.css?v=145",
  "/board-columns.js?v=145",
  "/board-columns.css?v=145",
  "/billing.js?v=145",
  "/billing.css?v=145",
  "/whatsapp.css?v=145",
  "/nova.css?v=145",
  "/nova.js?v=145",
  "/whatsapp-copilot.js?v=145",
  "/gcal-auto.js?v=145",
  "/storage-meter.js?v=145",
  "/billing-admin.js?v=145",
  "/landing-pricing.js?v=145",
  "/pm-deps.js?v=145",
  "/pm-templates.js?v=145",
  "/pm-capacity.js?v=145",
  "/pm-myday.js?v=145",
  "/pm-automations.js?v=145",
  "/pm-ai.js?v=145",
  "/pm-raid.js?v=145",
  "/pm-trash.js?v=145",
  "/admin-profile-edit.js?v=145",
  "/app.js?v=145",
  "/manifest.webmanifest?v=145",
  "/icons/icon-192.png?v=145",
  "/icons/icon-512.png?v=145",
  "/icons/icon.svg?v=145"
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
