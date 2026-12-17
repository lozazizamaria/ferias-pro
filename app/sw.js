/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v190";
const DATA_CACHE = "my-plan-data-v190";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=190",
  "/qt-planning.css?v=190",
  "/report-studio.css?v=190",
  "/sobre.css?v=190",
  "/sobre.js?v=190",
  "/i18n.js?v=190",
  "/save-feedback.js?v=190",
  "/card-share.js?v=190",
  "/locales/pt-BR.json?v=190",
  "/locales/en-US.json?v=190",
  "/locales/es.json?v=190",
  "/locales/fr.json?v=190",
  "/locales/it.json?v=190",
  "/locales/de.json?v=190",
  "/locales/zh-CN.json?v=190",
  "/portal-layer.js?v=190",
  "/shared-utils.js?v=190",
  "/user-identity-resolver.js?v=190",
  "/user-associations-ui.js?v=190",
  "/travel-engine.js?v=190",
  "/qt-planning-engine.js?v=190",
  "/qt-planning-export.js?v=190",
  "/qt-planning-f39.js?v=190",
  "/report-studio.js?v=190",
  "/vehicles.js?v=190",
  "/countries.js?v=190",
  "/data.js?v=190",
  "/maps.js?v=190",
  "/calendar.js?v=190",
  "/drive.js?v=190",
  "/report.js?v=190",
  "/report-sections.js?v=190",
  "/api.js?v=190",
  "/audio-source.js?v=190",
  "/field-dictation.js?v=190",
  "/minutes.js?v=190",
  "/pro-annual.js?v=190",
  "/checklists.js?v=190",
  "/pro-bi.js?v=190",
  "/actions-log.js?v=190",
  "/card-relations.js?v=190",
  "/user-admin.js?v=190",
  "/pro.js?v=190",
  "/personal-map.js?v=190",
  "/splitwise.js?v=190",
  "/journey.js?v=190",
  "/mobile-export.js?v=190",
  "/notifications.js?v=190",
  "/card-presentation.js?v=190",
  "/mobile-shell.js?v=190",
  "/doc-editor.js?v=190",
  "/event-hovercard.js?v=190",
  "/pm.css?v=190",
  "/pm-hub.js?v=190",
  "/bizagi-core.js?v=190",
  "/bizagi-pro.js?v=190",
  "/bizagi-pro.css?v=190",
  "/mindmap-core.js?v=190",
  "/mindmap.js?v=190",
  "/mindmap.css?v=190",
  "/agenda-core.js?v=190",
  "/agenda.js?v=190",
  "/rec-guard.js?v=190",
  "/agenda.css?v=190",
  "/notebook-core.js?v=190",
  "/meeting-notebook.js?v=190",
  "/notebook.css?v=190",
  "/pm-hub-filters.js?v=190",
  "/desktop-sidebar.js?v=190",
  "/desktop-sidebar.css?v=190",
  "/board-columns.js?v=190",
  "/board-columns.css?v=190",
  "/billing.js?v=190",
  "/billing.css?v=190",
  "/whatsapp.css?v=190",
  "/nova.css?v=190",
  "/nova.js?v=190",
  "/whatsapp-copilot.js?v=190",
  "/ai-chat.js?v=190",
  "/ai-chat.css?v=190",
  "/field-dictation.css?v=190",
  "/gcal-auto.js?v=190",
  "/storage-meter.js?v=190",
  "/billing-admin.js?v=190",
  "/brand-admin.js?v=190",
  "/landing-pricing.js?v=190",
  "/pm-deps.js?v=190",
  "/pm-calendar.js?v=190",
  "/pm-templates.js?v=190",
  "/pm-capacity.js?v=190",
  "/pm-myday.js?v=190",
  "/pm-automations.js?v=190",
  "/pm-ai.js?v=190",
  "/pm-raid.js?v=190",
  "/pm-trash.js?v=190",
  "/admin-profile-edit.js?v=190",
  "/app.js?v=190",
  "/manifest.webmanifest?v=190",
  "/icons/icon-192.png?v=190",
  "/icons/icon-512.png?v=190",
  "/icons/icon.svg?v=190"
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
