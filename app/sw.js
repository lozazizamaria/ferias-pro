/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v161";
const DATA_CACHE = "my-plan-data-v161";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=161",
  "/qt-planning.css?v=161",
  "/report-studio.css?v=161",
  "/sobre.css?v=161",
  "/sobre.js?v=161",
  "/i18n.js?v=161",
  "/save-feedback.js?v=161",
  "/card-share.js?v=161",
  "/locales/pt-BR.json?v=161",
  "/locales/en-US.json?v=161",
  "/locales/es.json?v=161",
  "/locales/fr.json?v=161",
  "/locales/it.json?v=161",
  "/locales/de.json?v=161",
  "/locales/zh-CN.json?v=161",
  "/portal-layer.js?v=161",
  "/shared-utils.js?v=161",
  "/user-identity-resolver.js?v=161",
  "/user-associations-ui.js?v=161",
  "/travel-engine.js?v=161",
  "/qt-planning-engine.js?v=161",
  "/qt-planning-export.js?v=161",
  "/qt-planning-f39.js?v=161",
  "/report-studio.js?v=161",
  "/vehicles.js?v=161",
  "/countries.js?v=161",
  "/data.js?v=161",
  "/maps.js?v=161",
  "/calendar.js?v=161",
  "/drive.js?v=161",
  "/report.js?v=161",
  "/report-sections.js?v=161",
  "/api.js?v=161",
  "/minutes.js?v=161",
  "/pro-annual.js?v=161",
  "/checklists.js?v=161",
  "/pro-bi.js?v=161",
  "/actions-log.js?v=161",
  "/card-relations.js?v=161",
  "/user-admin.js?v=161",
  "/pro.js?v=161",
  "/personal-map.js?v=161",
  "/splitwise.js?v=161",
  "/journey.js?v=161",
  "/mobile-export.js?v=161",
  "/notifications.js?v=161",
  "/card-presentation.js?v=161",
  "/mobile-shell.js?v=161",
  "/doc-editor.js?v=161",
  "/event-hovercard.js?v=161",
  "/pm.css?v=161",
  "/pm-hub.js?v=161",
  "/bizagi-core.js?v=161",
  "/bizagi-pro.js?v=161",
  "/bizagi-pro.css?v=161",
  "/mindmap-core.js?v=161",
  "/mindmap.js?v=161",
  "/mindmap.css?v=161",
  "/agenda-core.js?v=161",
  "/agenda.js?v=161",
  "/agenda.css?v=161",
  "/pm-hub-filters.js?v=161",
  "/desktop-sidebar.js?v=161",
  "/desktop-sidebar.css?v=161",
  "/board-columns.js?v=161",
  "/board-columns.css?v=161",
  "/billing.js?v=161",
  "/billing.css?v=161",
  "/whatsapp.css?v=161",
  "/nova.css?v=161",
  "/nova.js?v=161",
  "/whatsapp-copilot.js?v=161",
  "/gcal-auto.js?v=161",
  "/storage-meter.js?v=161",
  "/billing-admin.js?v=161",
  "/brand-admin.js?v=161",
  "/landing-pricing.js?v=161",
  "/pm-deps.js?v=161",
  "/pm-calendar.js?v=161",
  "/pm-templates.js?v=161",
  "/pm-capacity.js?v=161",
  "/pm-myday.js?v=161",
  "/pm-automations.js?v=161",
  "/pm-ai.js?v=161",
  "/pm-raid.js?v=161",
  "/pm-trash.js?v=161",
  "/admin-profile-edit.js?v=161",
  "/app.js?v=161",
  "/manifest.webmanifest?v=161",
  "/icons/icon-192.png?v=161",
  "/icons/icon-512.png?v=161",
  "/icons/icon.svg?v=161"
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
