/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v205";
const DATA_CACHE = "my-plan-data-v205";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=205",
  "/qt-planning.css?v=205",
  "/report-studio.css?v=205",
  "/sobre.css?v=205",
  "/sobre.js?v=205",
  "/i18n.js?v=205",
  "/save-feedback.js?v=205",
  "/card-share.js?v=205",
  "/locales/pt-BR.json?v=205",
  "/locales/en-US.json?v=205",
  "/locales/es.json?v=205",
  "/locales/fr.json?v=205",
  "/locales/it.json?v=205",
  "/locales/de.json?v=205",
  "/locales/zh-CN.json?v=205",
  "/portal-layer.js?v=205",
  "/shared-utils.js?v=205",
  "/user-identity-resolver.js?v=205",
  "/user-associations-ui.js?v=205",
  "/travel-engine.js?v=205",
  "/qt-planning-engine.js?v=205",
  "/qt-planning-export.js?v=205",
  "/qt-planning-f39.js?v=205",
  "/report-studio.js?v=205",
  "/vehicles.js?v=205",
  "/countries.js?v=205",
  "/data.js?v=205",
  "/maps.js?v=205",
  "/calendar.js?v=205",
  "/drive.js?v=205",
  "/report.js?v=205",
  "/report-sections.js?v=205",
  "/api.js?v=205",
  "/audio-source.js?v=205",
  "/field-dictation.js?v=205",
  "/minutes.js?v=205",
  "/pro-annual.js?v=205",
  "/date-range-picker.js?v=205",
  "/diagram-share.js?v=205",
  "/checklists.js?v=205",
  "/pro-bi.js?v=205",
  "/actions-log.js?v=205",
  "/card-relations.js?v=205",
  "/linked-items.js?v=205",
  "/user-admin.js?v=205",
  "/pro.js?v=205",
  "/personal-map.js?v=205",
  "/splitwise.js?v=205",
  "/journey.js?v=205",
  "/mobile-export.js?v=205",
  "/notifications.js?v=205",
  "/card-presentation.js?v=205",
  "/mobile-shell.js?v=205",
  "/doc-editor.js?v=205",
  "/event-hovercard.js?v=205",
  "/pm.css?v=205",
  "/pm-hub.js?v=205",
  "/bizagi-core.js?v=205",
  "/bizagi-pro.js?v=205",
  "/bizagi-pro.css?v=205",
  "/mindmap-core.js?v=205",
  "/mindmap.js?v=205",
  "/mindmap.css?v=205",
  "/agenda-core.js?v=205",
  "/agenda.js?v=205",
  "/rec-guard.js?v=205",
  "/agenda.css?v=205",
  "/notebook-core.js?v=205",
  "/meeting-notebook.js?v=205",
  "/notebook.css?v=205",
  "/pm-hub-filters.js?v=205",
  "/desktop-sidebar.js?v=205",
  "/desktop-sidebar.css?v=205",
  "/board-columns.js?v=205",
  "/board-columns.css?v=205",
  "/billing.js?v=205",
  "/billing.css?v=205",
  "/whatsapp.css?v=205",
  "/nova.css?v=205",
  "/nova.js?v=205",
  "/whatsapp-copilot.js?v=205",
  "/ai-chat.js?v=205",
  "/ai-chat.css?v=205",
  "/field-dictation.css?v=205",
  "/gcal-auto.js?v=205",
  "/storage-meter.js?v=205",
  "/billing-admin.js?v=205",
  "/brand-admin.js?v=205",
  "/ziza-look-admin.js?v=205",
  "/landing-pricing.js?v=205",
  "/pm-deps.js?v=205",
  "/pm-calendar.js?v=205",
  "/pm-templates.js?v=205",
  "/pm-capacity.js?v=205",
  "/pm-myday.js?v=205",
  "/pm-automations.js?v=205",
  "/pm-ai.js?v=205",
  "/pm-raid.js?v=205",
  "/pm-trash.js?v=205",
  "/admin-profile-edit.js?v=205",
  "/app.js?v=205",
  "/manifest.webmanifest?v=205",
  "/icons/icon-192.png?v=205",
  "/icons/icon-512.png?v=205",
  "/icons/icon.svg?v=205"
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
