/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v200";
const DATA_CACHE = "my-plan-data-v200";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=200",
  "/qt-planning.css?v=200",
  "/report-studio.css?v=200",
  "/sobre.css?v=200",
  "/sobre.js?v=200",
  "/i18n.js?v=200",
  "/save-feedback.js?v=200",
  "/card-share.js?v=200",
  "/locales/pt-BR.json?v=200",
  "/locales/en-US.json?v=200",
  "/locales/es.json?v=200",
  "/locales/fr.json?v=200",
  "/locales/it.json?v=200",
  "/locales/de.json?v=200",
  "/locales/zh-CN.json?v=200",
  "/portal-layer.js?v=200",
  "/shared-utils.js?v=200",
  "/user-identity-resolver.js?v=200",
  "/user-associations-ui.js?v=200",
  "/travel-engine.js?v=200",
  "/qt-planning-engine.js?v=200",
  "/qt-planning-export.js?v=200",
  "/qt-planning-f39.js?v=200",
  "/report-studio.js?v=200",
  "/vehicles.js?v=200",
  "/countries.js?v=200",
  "/data.js?v=200",
  "/maps.js?v=200",
  "/calendar.js?v=200",
  "/drive.js?v=200",
  "/report.js?v=200",
  "/report-sections.js?v=200",
  "/api.js?v=200",
  "/audio-source.js?v=200",
  "/field-dictation.js?v=200",
  "/minutes.js?v=200",
  "/pro-annual.js?v=200",
  "/date-range-picker.js?v=200",
  "/diagram-share.js?v=200",
  "/checklists.js?v=200",
  "/pro-bi.js?v=200",
  "/actions-log.js?v=200",
  "/card-relations.js?v=200",
  "/linked-items.js?v=200",
  "/user-admin.js?v=200",
  "/pro.js?v=200",
  "/personal-map.js?v=200",
  "/splitwise.js?v=200",
  "/journey.js?v=200",
  "/mobile-export.js?v=200",
  "/notifications.js?v=200",
  "/card-presentation.js?v=200",
  "/mobile-shell.js?v=200",
  "/doc-editor.js?v=200",
  "/event-hovercard.js?v=200",
  "/pm.css?v=200",
  "/pm-hub.js?v=200",
  "/bizagi-core.js?v=200",
  "/bizagi-pro.js?v=200",
  "/bizagi-pro.css?v=200",
  "/mindmap-core.js?v=200",
  "/mindmap.js?v=200",
  "/mindmap.css?v=200",
  "/agenda-core.js?v=200",
  "/agenda.js?v=200",
  "/rec-guard.js?v=200",
  "/agenda.css?v=200",
  "/notebook-core.js?v=200",
  "/meeting-notebook.js?v=200",
  "/notebook.css?v=200",
  "/pm-hub-filters.js?v=200",
  "/desktop-sidebar.js?v=200",
  "/desktop-sidebar.css?v=200",
  "/board-columns.js?v=200",
  "/board-columns.css?v=200",
  "/billing.js?v=200",
  "/billing.css?v=200",
  "/whatsapp.css?v=200",
  "/nova.css?v=200",
  "/nova.js?v=200",
  "/whatsapp-copilot.js?v=200",
  "/ai-chat.js?v=200",
  "/ai-chat.css?v=200",
  "/field-dictation.css?v=200",
  "/gcal-auto.js?v=200",
  "/storage-meter.js?v=200",
  "/billing-admin.js?v=200",
  "/brand-admin.js?v=200",
  "/landing-pricing.js?v=200",
  "/pm-deps.js?v=200",
  "/pm-calendar.js?v=200",
  "/pm-templates.js?v=200",
  "/pm-capacity.js?v=200",
  "/pm-myday.js?v=200",
  "/pm-automations.js?v=200",
  "/pm-ai.js?v=200",
  "/pm-raid.js?v=200",
  "/pm-trash.js?v=200",
  "/admin-profile-edit.js?v=200",
  "/app.js?v=200",
  "/manifest.webmanifest?v=200",
  "/icons/icon-192.png?v=200",
  "/icons/icon-512.png?v=200",
  "/icons/icon.svg?v=200"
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
