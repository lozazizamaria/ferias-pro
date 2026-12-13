/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v148";
const DATA_CACHE = "my-plan-data-v148";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=148",
  "/qt-planning.css?v=148",
  "/report-studio.css?v=148",
  "/sobre.css?v=148",
  "/sobre.js?v=148",
  "/i18n.js?v=148",
  "/save-feedback.js?v=148",
  "/locales/pt-BR.json?v=148",
  "/locales/en-US.json?v=148",
  "/locales/es.json?v=148",
  "/locales/fr.json?v=148",
  "/locales/it.json?v=148",
  "/locales/de.json?v=148",
  "/locales/zh-CN.json?v=148",
  "/portal-layer.js?v=148",
  "/shared-utils.js?v=148",
  "/user-identity-resolver.js?v=148",
  "/user-associations-ui.js?v=148",
  "/travel-engine.js?v=148",
  "/qt-planning-engine.js?v=148",
  "/qt-planning-export.js?v=148",
  "/qt-planning-f39.js?v=148",
  "/report-studio.js?v=148",
  "/vehicles.js?v=148",
  "/countries.js?v=148",
  "/data.js?v=148",
  "/maps.js?v=148",
  "/calendar.js?v=148",
  "/drive.js?v=148",
  "/report.js?v=148",
  "/report-sections.js?v=148",
  "/api.js?v=148",
  "/minutes.js?v=148",
  "/pro-annual.js?v=148",
  "/checklists.js?v=148",
  "/pro-bi.js?v=148",
  "/actions-log.js?v=148",
  "/card-relations.js?v=148",
  "/user-admin.js?v=148",
  "/pro.js?v=148",
  "/personal-map.js?v=148",
  "/splitwise.js?v=148",
  "/journey.js?v=148",
  "/mobile-export.js?v=148",
  "/notifications.js?v=148",
  "/card-presentation.js?v=148",
  "/mobile-shell.js?v=148",
  "/doc-editor.js?v=148",
  "/event-hovercard.js?v=148",
  "/pm.css?v=148",
  "/pm-hub.js?v=148",
  "/bizagi-core.js?v=148",
  "/bizagi-pro.js?v=148",
  "/bizagi-pro.css?v=148",
  "/pm-hub-filters.js?v=148",
  "/desktop-sidebar.js?v=148",
  "/desktop-sidebar.css?v=148",
  "/board-columns.js?v=148",
  "/board-columns.css?v=148",
  "/billing.js?v=148",
  "/billing.css?v=148",
  "/whatsapp.css?v=148",
  "/nova.css?v=148",
  "/nova.js?v=148",
  "/whatsapp-copilot.js?v=148",
  "/gcal-auto.js?v=148",
  "/storage-meter.js?v=148",
  "/billing-admin.js?v=148",
  "/landing-pricing.js?v=148",
  "/pm-deps.js?v=148",
  "/pm-templates.js?v=148",
  "/pm-capacity.js?v=148",
  "/pm-myday.js?v=148",
  "/pm-automations.js?v=148",
  "/pm-ai.js?v=148",
  "/pm-raid.js?v=148",
  "/pm-trash.js?v=148",
  "/admin-profile-edit.js?v=148",
  "/app.js?v=148",
  "/manifest.webmanifest?v=148",
  "/icons/icon-192.png?v=148",
  "/icons/icon-512.png?v=148",
  "/icons/icon.svg?v=148"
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
