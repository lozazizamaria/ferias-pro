/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v181";
const DATA_CACHE = "my-plan-data-v181";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=181",
  "/qt-planning.css?v=181",
  "/report-studio.css?v=181",
  "/sobre.css?v=181",
  "/sobre.js?v=181",
  "/i18n.js?v=181",
  "/save-feedback.js?v=181",
  "/card-share.js?v=181",
  "/locales/pt-BR.json?v=181",
  "/locales/en-US.json?v=181",
  "/locales/es.json?v=181",
  "/locales/fr.json?v=181",
  "/locales/it.json?v=181",
  "/locales/de.json?v=181",
  "/locales/zh-CN.json?v=181",
  "/portal-layer.js?v=181",
  "/shared-utils.js?v=181",
  "/user-identity-resolver.js?v=181",
  "/user-associations-ui.js?v=181",
  "/travel-engine.js?v=181",
  "/qt-planning-engine.js?v=181",
  "/qt-planning-export.js?v=181",
  "/qt-planning-f39.js?v=181",
  "/report-studio.js?v=181",
  "/vehicles.js?v=181",
  "/countries.js?v=181",
  "/data.js?v=181",
  "/maps.js?v=181",
  "/calendar.js?v=181",
  "/drive.js?v=181",
  "/report.js?v=181",
  "/report-sections.js?v=181",
  "/api.js?v=181",
  "/audio-source.js?v=181",
  "/field-dictation.js?v=181",
  "/minutes.js?v=181",
  "/pro-annual.js?v=181",
  "/checklists.js?v=181",
  "/pro-bi.js?v=181",
  "/actions-log.js?v=181",
  "/card-relations.js?v=181",
  "/user-admin.js?v=181",
  "/pro.js?v=181",
  "/personal-map.js?v=181",
  "/splitwise.js?v=181",
  "/journey.js?v=181",
  "/mobile-export.js?v=181",
  "/notifications.js?v=181",
  "/card-presentation.js?v=181",
  "/mobile-shell.js?v=181",
  "/doc-editor.js?v=181",
  "/event-hovercard.js?v=181",
  "/pm.css?v=181",
  "/pm-hub.js?v=181",
  "/bizagi-core.js?v=181",
  "/bizagi-pro.js?v=181",
  "/bizagi-pro.css?v=181",
  "/mindmap-core.js?v=181",
  "/mindmap.js?v=181",
  "/mindmap.css?v=181",
  "/agenda-core.js?v=181",
  "/agenda.js?v=181",
  "/rec-guard.js?v=181",
  "/agenda.css?v=181",
  "/notebook-core.js?v=181",
  "/meeting-notebook.js?v=181",
  "/notebook.css?v=181",
  "/pm-hub-filters.js?v=181",
  "/desktop-sidebar.js?v=181",
  "/desktop-sidebar.css?v=181",
  "/board-columns.js?v=181",
  "/board-columns.css?v=181",
  "/billing.js?v=181",
  "/billing.css?v=181",
  "/whatsapp.css?v=181",
  "/nova.css?v=181",
  "/nova.js?v=181",
  "/whatsapp-copilot.js?v=181",
  "/ai-chat.js?v=181",
  "/ai-chat.css?v=181",
  "/field-dictation.css?v=181",
  "/gcal-auto.js?v=181",
  "/storage-meter.js?v=181",
  "/billing-admin.js?v=181",
  "/brand-admin.js?v=181",
  "/landing-pricing.js?v=181",
  "/pm-deps.js?v=181",
  "/pm-calendar.js?v=181",
  "/pm-templates.js?v=181",
  "/pm-capacity.js?v=181",
  "/pm-myday.js?v=181",
  "/pm-automations.js?v=181",
  "/pm-ai.js?v=181",
  "/pm-raid.js?v=181",
  "/pm-trash.js?v=181",
  "/admin-profile-edit.js?v=181",
  "/app.js?v=181",
  "/manifest.webmanifest?v=181",
  "/icons/icon-192.png?v=181",
  "/icons/icon-512.png?v=181",
  "/icons/icon.svg?v=181"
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
