/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v172";
const DATA_CACHE = "my-plan-data-v172";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=172",
  "/qt-planning.css?v=172",
  "/report-studio.css?v=172",
  "/sobre.css?v=172",
  "/sobre.js?v=172",
  "/i18n.js?v=172",
  "/save-feedback.js?v=172",
  "/card-share.js?v=172",
  "/locales/pt-BR.json?v=172",
  "/locales/en-US.json?v=172",
  "/locales/es.json?v=172",
  "/locales/fr.json?v=172",
  "/locales/it.json?v=172",
  "/locales/de.json?v=172",
  "/locales/zh-CN.json?v=172",
  "/portal-layer.js?v=172",
  "/shared-utils.js?v=172",
  "/user-identity-resolver.js?v=172",
  "/user-associations-ui.js?v=172",
  "/travel-engine.js?v=172",
  "/qt-planning-engine.js?v=172",
  "/qt-planning-export.js?v=172",
  "/qt-planning-f39.js?v=172",
  "/report-studio.js?v=172",
  "/vehicles.js?v=172",
  "/countries.js?v=172",
  "/data.js?v=172",
  "/maps.js?v=172",
  "/calendar.js?v=172",
  "/drive.js?v=172",
  "/report.js?v=172",
  "/report-sections.js?v=172",
  "/api.js?v=172",
  "/audio-source.js?v=172",
  "/minutes.js?v=172",
  "/pro-annual.js?v=172",
  "/checklists.js?v=172",
  "/pro-bi.js?v=172",
  "/actions-log.js?v=172",
  "/card-relations.js?v=172",
  "/user-admin.js?v=172",
  "/pro.js?v=172",
  "/personal-map.js?v=172",
  "/splitwise.js?v=172",
  "/journey.js?v=172",
  "/mobile-export.js?v=172",
  "/notifications.js?v=172",
  "/card-presentation.js?v=172",
  "/mobile-shell.js?v=172",
  "/doc-editor.js?v=172",
  "/event-hovercard.js?v=172",
  "/pm.css?v=172",
  "/pm-hub.js?v=172",
  "/bizagi-core.js?v=172",
  "/bizagi-pro.js?v=172",
  "/bizagi-pro.css?v=172",
  "/mindmap-core.js?v=172",
  "/mindmap.js?v=172",
  "/mindmap.css?v=172",
  "/agenda-core.js?v=172",
  "/agenda.js?v=172",
  "/rec-guard.js?v=172",
  "/agenda.css?v=172",
  "/notebook-core.js?v=172",
  "/meeting-notebook.js?v=172",
  "/notebook.css?v=172",
  "/pm-hub-filters.js?v=172",
  "/desktop-sidebar.js?v=172",
  "/desktop-sidebar.css?v=172",
  "/board-columns.js?v=172",
  "/board-columns.css?v=172",
  "/billing.js?v=172",
  "/billing.css?v=172",
  "/whatsapp.css?v=172",
  "/nova.css?v=172",
  "/nova.js?v=172",
  "/whatsapp-copilot.js?v=172",
  "/ai-chat.js?v=172",
  "/ai-chat.css?v=172",
  "/gcal-auto.js?v=172",
  "/storage-meter.js?v=172",
  "/billing-admin.js?v=172",
  "/brand-admin.js?v=172",
  "/landing-pricing.js?v=172",
  "/pm-deps.js?v=172",
  "/pm-calendar.js?v=172",
  "/pm-templates.js?v=172",
  "/pm-capacity.js?v=172",
  "/pm-myday.js?v=172",
  "/pm-automations.js?v=172",
  "/pm-ai.js?v=172",
  "/pm-raid.js?v=172",
  "/pm-trash.js?v=172",
  "/admin-profile-edit.js?v=172",
  "/app.js?v=172",
  "/manifest.webmanifest?v=172",
  "/icons/icon-192.png?v=172",
  "/icons/icon-512.png?v=172",
  "/icons/icon.svg?v=172"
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
