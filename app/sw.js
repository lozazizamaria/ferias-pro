/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v140";
const DATA_CACHE = "my-plan-data-v140";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=140",
  "/qt-planning.css?v=140",
  "/report-studio.css?v=140",
  "/sobre.css?v=140",
  "/sobre.js?v=140",
  "/i18n.js?v=140",
  "/save-feedback.js?v=140",
  "/locales/pt-BR.json?v=140",
  "/locales/en-US.json?v=140",
  "/locales/es.json?v=140",
  "/locales/fr.json?v=140",
  "/locales/it.json?v=140",
  "/locales/de.json?v=140",
  "/locales/zh-CN.json?v=140",
  "/portal-layer.js?v=140",
  "/shared-utils.js?v=140",
  "/user-identity-resolver.js?v=140",
  "/user-associations-ui.js?v=140",
  "/travel-engine.js?v=140",
  "/qt-planning-engine.js?v=140",
  "/qt-planning-export.js?v=140",
  "/qt-planning-f39.js?v=140",
  "/report-studio.js?v=140",
  "/vehicles.js?v=140",
  "/countries.js?v=140",
  "/data.js?v=140",
  "/maps.js?v=140",
  "/calendar.js?v=140",
  "/drive.js?v=140",
  "/report.js?v=140",
  "/report-sections.js?v=140",
  "/api.js?v=140",
  "/minutes.js?v=140",
  "/pro-annual.js?v=140",
  "/checklists.js?v=140",
  "/pro-bi.js?v=140",
  "/actions-log.js?v=140",
  "/card-relations.js?v=140",
  "/user-admin.js?v=140",
  "/pro.js?v=140",
  "/personal-map.js?v=140",
  "/splitwise.js?v=140",
  "/journey.js?v=140",
  "/mobile-export.js?v=140",
  "/notifications.js?v=140",
  "/card-presentation.js?v=140",
  "/mobile-shell.js?v=140",
  "/doc-editor.js?v=140",
  "/event-hovercard.js?v=140",
  "/pm.css?v=140",
  "/pm-hub.js?v=140",
  "/bizagi-core.js?v=140",
  "/bizagi-pro.js?v=140",
  "/bizagi-pro.css?v=140",
  "/pm-hub-filters.js?v=140",
  "/desktop-sidebar.js?v=140",
  "/desktop-sidebar.css?v=140",
  "/board-columns.js?v=140",
  "/board-columns.css?v=140",
  "/billing.js?v=140",
  "/billing.css?v=140",
  "/whatsapp.css?v=140",
  "/nova.css?v=140",
  "/nova.js?v=140",
  "/whatsapp-copilot.js?v=140",
  "/gcal-auto.js?v=140",
  "/storage-meter.js?v=140",
  "/billing-admin.js?v=140",
  "/landing-pricing.js?v=140",
  "/pm-deps.js?v=140",
  "/pm-templates.js?v=140",
  "/pm-capacity.js?v=140",
  "/pm-myday.js?v=140",
  "/pm-automations.js?v=140",
  "/pm-ai.js?v=140",
  "/pm-raid.js?v=140",
  "/pm-trash.js?v=140",
  "/admin-profile-edit.js?v=140",
  "/app.js?v=140",
  "/manifest.webmanifest?v=140",
  "/icons/icon-192.png?v=140",
  "/icons/icon-512.png?v=140",
  "/icons/icon.svg?v=140"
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
