/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v155";
const DATA_CACHE = "my-plan-data-v155";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=155",
  "/qt-planning.css?v=155",
  "/report-studio.css?v=155",
  "/sobre.css?v=155",
  "/sobre.js?v=155",
  "/i18n.js?v=155",
  "/save-feedback.js?v=155",
  "/locales/pt-BR.json?v=155",
  "/locales/en-US.json?v=155",
  "/locales/es.json?v=155",
  "/locales/fr.json?v=155",
  "/locales/it.json?v=155",
  "/locales/de.json?v=155",
  "/locales/zh-CN.json?v=155",
  "/portal-layer.js?v=155",
  "/shared-utils.js?v=155",
  "/user-identity-resolver.js?v=155",
  "/user-associations-ui.js?v=155",
  "/travel-engine.js?v=155",
  "/qt-planning-engine.js?v=155",
  "/qt-planning-export.js?v=155",
  "/qt-planning-f39.js?v=155",
  "/report-studio.js?v=155",
  "/vehicles.js?v=155",
  "/countries.js?v=155",
  "/data.js?v=155",
  "/maps.js?v=155",
  "/calendar.js?v=155",
  "/drive.js?v=155",
  "/report.js?v=155",
  "/report-sections.js?v=155",
  "/api.js?v=155",
  "/minutes.js?v=155",
  "/pro-annual.js?v=155",
  "/checklists.js?v=155",
  "/pro-bi.js?v=155",
  "/actions-log.js?v=155",
  "/card-relations.js?v=155",
  "/user-admin.js?v=155",
  "/pro.js?v=155",
  "/personal-map.js?v=155",
  "/splitwise.js?v=155",
  "/journey.js?v=155",
  "/mobile-export.js?v=155",
  "/notifications.js?v=155",
  "/card-presentation.js?v=155",
  "/mobile-shell.js?v=155",
  "/doc-editor.js?v=155",
  "/event-hovercard.js?v=155",
  "/pm.css?v=155",
  "/pm-hub.js?v=155",
  "/bizagi-core.js?v=155",
  "/bizagi-pro.js?v=155",
  "/bizagi-pro.css?v=155",
  "/mindmap-core.js?v=155",
  "/mindmap.js?v=155",
  "/mindmap.css?v=155",
  "/pm-hub-filters.js?v=155",
  "/desktop-sidebar.js?v=155",
  "/desktop-sidebar.css?v=155",
  "/board-columns.js?v=155",
  "/board-columns.css?v=155",
  "/billing.js?v=155",
  "/billing.css?v=155",
  "/whatsapp.css?v=155",
  "/nova.css?v=155",
  "/nova.js?v=155",
  "/whatsapp-copilot.js?v=155",
  "/gcal-auto.js?v=155",
  "/storage-meter.js?v=155",
  "/billing-admin.js?v=155",
  "/brand-admin.js?v=155",
  "/landing-pricing.js?v=155",
  "/pm-deps.js?v=155",
  "/pm-templates.js?v=155",
  "/pm-capacity.js?v=155",
  "/pm-myday.js?v=155",
  "/pm-automations.js?v=155",
  "/pm-ai.js?v=155",
  "/pm-raid.js?v=155",
  "/pm-trash.js?v=155",
  "/admin-profile-edit.js?v=155",
  "/app.js?v=155",
  "/manifest.webmanifest?v=155",
  "/icons/icon-192.png?v=155",
  "/icons/icon-512.png?v=155",
  "/icons/icon.svg?v=155"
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
