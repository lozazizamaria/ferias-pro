/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v158";
const DATA_CACHE = "my-plan-data-v158";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=158",
  "/qt-planning.css?v=158",
  "/report-studio.css?v=158",
  "/sobre.css?v=158",
  "/sobre.js?v=158",
  "/i18n.js?v=158",
  "/save-feedback.js?v=158",
  "/locales/pt-BR.json?v=158",
  "/locales/en-US.json?v=158",
  "/locales/es.json?v=158",
  "/locales/fr.json?v=158",
  "/locales/it.json?v=158",
  "/locales/de.json?v=158",
  "/locales/zh-CN.json?v=158",
  "/portal-layer.js?v=158",
  "/shared-utils.js?v=158",
  "/user-identity-resolver.js?v=158",
  "/user-associations-ui.js?v=158",
  "/travel-engine.js?v=158",
  "/qt-planning-engine.js?v=158",
  "/qt-planning-export.js?v=158",
  "/qt-planning-f39.js?v=158",
  "/report-studio.js?v=158",
  "/vehicles.js?v=158",
  "/countries.js?v=158",
  "/data.js?v=158",
  "/maps.js?v=158",
  "/calendar.js?v=158",
  "/drive.js?v=158",
  "/report.js?v=158",
  "/report-sections.js?v=158",
  "/api.js?v=158",
  "/minutes.js?v=158",
  "/pro-annual.js?v=158",
  "/checklists.js?v=158",
  "/pro-bi.js?v=158",
  "/actions-log.js?v=158",
  "/card-relations.js?v=158",
  "/user-admin.js?v=158",
  "/pro.js?v=158",
  "/personal-map.js?v=158",
  "/splitwise.js?v=158",
  "/journey.js?v=158",
  "/mobile-export.js?v=158",
  "/notifications.js?v=158",
  "/card-presentation.js?v=158",
  "/mobile-shell.js?v=158",
  "/doc-editor.js?v=158",
  "/event-hovercard.js?v=158",
  "/pm.css?v=158",
  "/pm-hub.js?v=158",
  "/bizagi-core.js?v=158",
  "/bizagi-pro.js?v=158",
  "/bizagi-pro.css?v=158",
  "/mindmap-core.js?v=158",
  "/mindmap.js?v=158",
  "/mindmap.css?v=158",
  "/agenda-core.js?v=158",
  "/agenda.js?v=158",
  "/agenda.css?v=158",
  "/pm-hub-filters.js?v=158",
  "/desktop-sidebar.js?v=158",
  "/desktop-sidebar.css?v=158",
  "/board-columns.js?v=158",
  "/board-columns.css?v=158",
  "/billing.js?v=158",
  "/billing.css?v=158",
  "/whatsapp.css?v=158",
  "/nova.css?v=158",
  "/nova.js?v=158",
  "/whatsapp-copilot.js?v=158",
  "/gcal-auto.js?v=158",
  "/storage-meter.js?v=158",
  "/billing-admin.js?v=158",
  "/brand-admin.js?v=158",
  "/landing-pricing.js?v=158",
  "/pm-deps.js?v=158",
  "/pm-templates.js?v=158",
  "/pm-capacity.js?v=158",
  "/pm-myday.js?v=158",
  "/pm-automations.js?v=158",
  "/pm-ai.js?v=158",
  "/pm-raid.js?v=158",
  "/pm-trash.js?v=158",
  "/admin-profile-edit.js?v=158",
  "/app.js?v=158",
  "/manifest.webmanifest?v=158",
  "/icons/icon-192.png?v=158",
  "/icons/icon-512.png?v=158",
  "/icons/icon.svg?v=158"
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
