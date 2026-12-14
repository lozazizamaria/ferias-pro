/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v159";
const DATA_CACHE = "my-plan-data-v159";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=159",
  "/qt-planning.css?v=159",
  "/report-studio.css?v=159",
  "/sobre.css?v=159",
  "/sobre.js?v=159",
  "/i18n.js?v=159",
  "/save-feedback.js?v=159",
  "/locales/pt-BR.json?v=159",
  "/locales/en-US.json?v=159",
  "/locales/es.json?v=159",
  "/locales/fr.json?v=159",
  "/locales/it.json?v=159",
  "/locales/de.json?v=159",
  "/locales/zh-CN.json?v=159",
  "/portal-layer.js?v=159",
  "/shared-utils.js?v=159",
  "/user-identity-resolver.js?v=159",
  "/user-associations-ui.js?v=159",
  "/travel-engine.js?v=159",
  "/qt-planning-engine.js?v=159",
  "/qt-planning-export.js?v=159",
  "/qt-planning-f39.js?v=159",
  "/report-studio.js?v=159",
  "/vehicles.js?v=159",
  "/countries.js?v=159",
  "/data.js?v=159",
  "/maps.js?v=159",
  "/calendar.js?v=159",
  "/drive.js?v=159",
  "/report.js?v=159",
  "/report-sections.js?v=159",
  "/api.js?v=159",
  "/minutes.js?v=159",
  "/pro-annual.js?v=159",
  "/checklists.js?v=159",
  "/pro-bi.js?v=159",
  "/actions-log.js?v=159",
  "/card-relations.js?v=159",
  "/user-admin.js?v=159",
  "/pro.js?v=159",
  "/personal-map.js?v=159",
  "/splitwise.js?v=159",
  "/journey.js?v=159",
  "/mobile-export.js?v=159",
  "/notifications.js?v=159",
  "/card-presentation.js?v=159",
  "/mobile-shell.js?v=159",
  "/doc-editor.js?v=159",
  "/event-hovercard.js?v=159",
  "/pm.css?v=159",
  "/pm-hub.js?v=159",
  "/bizagi-core.js?v=159",
  "/bizagi-pro.js?v=159",
  "/bizagi-pro.css?v=159",
  "/mindmap-core.js?v=159",
  "/mindmap.js?v=159",
  "/mindmap.css?v=159",
  "/agenda-core.js?v=159",
  "/agenda.js?v=159",
  "/agenda.css?v=159",
  "/pm-hub-filters.js?v=159",
  "/desktop-sidebar.js?v=159",
  "/desktop-sidebar.css?v=159",
  "/board-columns.js?v=159",
  "/board-columns.css?v=159",
  "/billing.js?v=159",
  "/billing.css?v=159",
  "/whatsapp.css?v=159",
  "/nova.css?v=159",
  "/nova.js?v=159",
  "/whatsapp-copilot.js?v=159",
  "/gcal-auto.js?v=159",
  "/storage-meter.js?v=159",
  "/billing-admin.js?v=159",
  "/brand-admin.js?v=159",
  "/landing-pricing.js?v=159",
  "/pm-deps.js?v=159",
  "/pm-templates.js?v=159",
  "/pm-capacity.js?v=159",
  "/pm-myday.js?v=159",
  "/pm-automations.js?v=159",
  "/pm-ai.js?v=159",
  "/pm-raid.js?v=159",
  "/pm-trash.js?v=159",
  "/admin-profile-edit.js?v=159",
  "/app.js?v=159",
  "/manifest.webmanifest?v=159",
  "/icons/icon-192.png?v=159",
  "/icons/icon-512.png?v=159",
  "/icons/icon.svg?v=159"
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
