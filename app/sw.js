/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v170";
const DATA_CACHE = "my-plan-data-v170";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=170",
  "/qt-planning.css?v=170",
  "/report-studio.css?v=170",
  "/sobre.css?v=170",
  "/sobre.js?v=170",
  "/i18n.js?v=170",
  "/save-feedback.js?v=170",
  "/card-share.js?v=170",
  "/locales/pt-BR.json?v=170",
  "/locales/en-US.json?v=170",
  "/locales/es.json?v=170",
  "/locales/fr.json?v=170",
  "/locales/it.json?v=170",
  "/locales/de.json?v=170",
  "/locales/zh-CN.json?v=170",
  "/portal-layer.js?v=170",
  "/shared-utils.js?v=170",
  "/user-identity-resolver.js?v=170",
  "/user-associations-ui.js?v=170",
  "/travel-engine.js?v=170",
  "/qt-planning-engine.js?v=170",
  "/qt-planning-export.js?v=170",
  "/qt-planning-f39.js?v=170",
  "/report-studio.js?v=170",
  "/vehicles.js?v=170",
  "/countries.js?v=170",
  "/data.js?v=170",
  "/maps.js?v=170",
  "/calendar.js?v=170",
  "/drive.js?v=170",
  "/report.js?v=170",
  "/report-sections.js?v=170",
  "/api.js?v=170",
  "/audio-source.js?v=170",
  "/minutes.js?v=170",
  "/pro-annual.js?v=170",
  "/checklists.js?v=170",
  "/pro-bi.js?v=170",
  "/actions-log.js?v=170",
  "/card-relations.js?v=170",
  "/user-admin.js?v=170",
  "/pro.js?v=170",
  "/personal-map.js?v=170",
  "/splitwise.js?v=170",
  "/journey.js?v=170",
  "/mobile-export.js?v=170",
  "/notifications.js?v=170",
  "/card-presentation.js?v=170",
  "/mobile-shell.js?v=170",
  "/doc-editor.js?v=170",
  "/event-hovercard.js?v=170",
  "/pm.css?v=170",
  "/pm-hub.js?v=170",
  "/bizagi-core.js?v=170",
  "/bizagi-pro.js?v=170",
  "/bizagi-pro.css?v=170",
  "/mindmap-core.js?v=170",
  "/mindmap.js?v=170",
  "/mindmap.css?v=170",
  "/agenda-core.js?v=170",
  "/agenda.js?v=170",
  "/rec-guard.js?v=170",
  "/agenda.css?v=170",
  "/notebook-core.js?v=170",
  "/meeting-notebook.js?v=170",
  "/notebook.css?v=170",
  "/pm-hub-filters.js?v=170",
  "/desktop-sidebar.js?v=170",
  "/desktop-sidebar.css?v=170",
  "/board-columns.js?v=170",
  "/board-columns.css?v=170",
  "/billing.js?v=170",
  "/billing.css?v=170",
  "/whatsapp.css?v=170",
  "/nova.css?v=170",
  "/nova.js?v=170",
  "/whatsapp-copilot.js?v=170",
  "/ai-chat.js?v=170",
  "/ai-chat.css?v=170",
  "/gcal-auto.js?v=170",
  "/storage-meter.js?v=170",
  "/billing-admin.js?v=170",
  "/brand-admin.js?v=170",
  "/landing-pricing.js?v=170",
  "/pm-deps.js?v=170",
  "/pm-calendar.js?v=170",
  "/pm-templates.js?v=170",
  "/pm-capacity.js?v=170",
  "/pm-myday.js?v=170",
  "/pm-automations.js?v=170",
  "/pm-ai.js?v=170",
  "/pm-raid.js?v=170",
  "/pm-trash.js?v=170",
  "/admin-profile-edit.js?v=170",
  "/app.js?v=170",
  "/manifest.webmanifest?v=170",
  "/icons/icon-192.png?v=170",
  "/icons/icon-512.png?v=170",
  "/icons/icon.svg?v=170"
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
