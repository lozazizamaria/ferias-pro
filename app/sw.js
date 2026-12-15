/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v169";
const DATA_CACHE = "my-plan-data-v169";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=169",
  "/qt-planning.css?v=169",
  "/report-studio.css?v=169",
  "/sobre.css?v=169",
  "/sobre.js?v=169",
  "/i18n.js?v=169",
  "/save-feedback.js?v=169",
  "/card-share.js?v=169",
  "/locales/pt-BR.json?v=169",
  "/locales/en-US.json?v=169",
  "/locales/es.json?v=169",
  "/locales/fr.json?v=169",
  "/locales/it.json?v=169",
  "/locales/de.json?v=169",
  "/locales/zh-CN.json?v=169",
  "/portal-layer.js?v=169",
  "/shared-utils.js?v=169",
  "/user-identity-resolver.js?v=169",
  "/user-associations-ui.js?v=169",
  "/travel-engine.js?v=169",
  "/qt-planning-engine.js?v=169",
  "/qt-planning-export.js?v=169",
  "/qt-planning-f39.js?v=169",
  "/report-studio.js?v=169",
  "/vehicles.js?v=169",
  "/countries.js?v=169",
  "/data.js?v=169",
  "/maps.js?v=169",
  "/calendar.js?v=169",
  "/drive.js?v=169",
  "/report.js?v=169",
  "/report-sections.js?v=169",
  "/api.js?v=169",
  "/minutes.js?v=169",
  "/pro-annual.js?v=169",
  "/checklists.js?v=169",
  "/pro-bi.js?v=169",
  "/actions-log.js?v=169",
  "/card-relations.js?v=169",
  "/user-admin.js?v=169",
  "/pro.js?v=169",
  "/personal-map.js?v=169",
  "/splitwise.js?v=169",
  "/journey.js?v=169",
  "/mobile-export.js?v=169",
  "/notifications.js?v=169",
  "/card-presentation.js?v=169",
  "/mobile-shell.js?v=169",
  "/doc-editor.js?v=169",
  "/event-hovercard.js?v=169",
  "/pm.css?v=169",
  "/pm-hub.js?v=169",
  "/bizagi-core.js?v=169",
  "/bizagi-pro.js?v=169",
  "/bizagi-pro.css?v=169",
  "/mindmap-core.js?v=169",
  "/mindmap.js?v=169",
  "/mindmap.css?v=169",
  "/agenda-core.js?v=169",
  "/agenda.js?v=169",
  "/rec-guard.js?v=169",
  "/agenda.css?v=169",
  "/notebook-core.js?v=169",
  "/meeting-notebook.js?v=169",
  "/notebook.css?v=169",
  "/pm-hub-filters.js?v=169",
  "/desktop-sidebar.js?v=169",
  "/desktop-sidebar.css?v=169",
  "/board-columns.js?v=169",
  "/board-columns.css?v=169",
  "/billing.js?v=169",
  "/billing.css?v=169",
  "/whatsapp.css?v=169",
  "/nova.css?v=169",
  "/nova.js?v=169",
  "/whatsapp-copilot.js?v=169",
  "/ai-chat.js?v=169",
  "/ai-chat.css?v=169",
  "/gcal-auto.js?v=169",
  "/storage-meter.js?v=169",
  "/billing-admin.js?v=169",
  "/brand-admin.js?v=169",
  "/landing-pricing.js?v=169",
  "/pm-deps.js?v=169",
  "/pm-calendar.js?v=169",
  "/pm-templates.js?v=169",
  "/pm-capacity.js?v=169",
  "/pm-myday.js?v=169",
  "/pm-automations.js?v=169",
  "/pm-ai.js?v=169",
  "/pm-raid.js?v=169",
  "/pm-trash.js?v=169",
  "/admin-profile-edit.js?v=169",
  "/app.js?v=169",
  "/manifest.webmanifest?v=169",
  "/icons/icon-192.png?v=169",
  "/icons/icon-512.png?v=169",
  "/icons/icon.svg?v=169"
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
