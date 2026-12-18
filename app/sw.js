/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v208";
const DATA_CACHE = "my-plan-data-v208";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=208",
  "/qt-planning.css?v=208",
  "/report-studio.css?v=208",
  "/sobre.css?v=208",
  "/sobre.js?v=208",
  "/i18n.js?v=208",
  "/save-feedback.js?v=208",
  "/card-share.js?v=208",
  "/locales/pt-BR.json?v=208",
  "/locales/en-US.json?v=208",
  "/locales/es.json?v=208",
  "/locales/fr.json?v=208",
  "/locales/it.json?v=208",
  "/locales/de.json?v=208",
  "/locales/zh-CN.json?v=208",
  "/portal-layer.js?v=208",
  "/shared-utils.js?v=208",
  "/user-identity-resolver.js?v=208",
  "/user-associations-ui.js?v=208",
  "/travel-engine.js?v=208",
  "/qt-planning-engine.js?v=208",
  "/qt-planning-export.js?v=208",
  "/qt-planning-f39.js?v=208",
  "/report-studio.js?v=208",
  "/vehicles.js?v=208",
  "/countries.js?v=208",
  "/data.js?v=208",
  "/maps.js?v=208",
  "/calendar.js?v=208",
  "/drive.js?v=208",
  "/report.js?v=208",
  "/report-sections.js?v=208",
  "/api.js?v=208",
  "/audio-source.js?v=208",
  "/field-dictation.js?v=208",
  "/minutes.js?v=208",
  "/pro-annual.js?v=208",
  "/date-range-picker.js?v=208",
  "/diagram-share.js?v=208",
  "/checklists.js?v=208",
  "/pro-bi.js?v=208",
  "/actions-log.js?v=208",
  "/card-relations.js?v=208",
  "/linked-items.js?v=208",
  "/user-admin.js?v=208",
  "/pro.js?v=208",
  "/personal-map.js?v=208",
  "/splitwise.js?v=208",
  "/journey.js?v=208",
  "/mobile-export.js?v=208",
  "/notifications.js?v=208",
  "/card-presentation.js?v=208",
  "/mobile-shell.js?v=208",
  "/doc-editor.js?v=208",
  "/event-hovercard.js?v=208",
  "/pm.css?v=208",
  "/pm-hub.js?v=208",
  "/bizagi-core.js?v=208",
  "/bizagi-pro.js?v=208",
  "/bizagi-pro.css?v=208",
  "/mindmap-core.js?v=208",
  "/mindmap.js?v=208",
  "/mindmap.css?v=208",
  "/agenda-core.js?v=208",
  "/agenda.js?v=208",
  "/rec-guard.js?v=208",
  "/agenda.css?v=208",
  "/notebook-core.js?v=208",
  "/meeting-notebook.js?v=208",
  "/notebook.css?v=208",
  "/pm-hub-filters.js?v=208",
  "/desktop-sidebar.js?v=208",
  "/desktop-sidebar.css?v=208",
  "/board-columns.js?v=208",
  "/board-columns.css?v=208",
  "/billing.js?v=208",
  "/billing.css?v=208",
  "/whatsapp.css?v=208",
  "/nova.css?v=208",
  "/nova.js?v=208",
  "/whatsapp-copilot.js?v=208",
  "/ai-chat.js?v=208",
  "/ai-chat.css?v=208",
  "/field-dictation.css?v=208",
  "/gcal-auto.js?v=208",
  "/storage-meter.js?v=208",
  "/billing-admin.js?v=208",
  "/brand-admin.js?v=208",
  "/ziza-look-admin.js?v=208",
  "/landing-pricing.js?v=208",
  "/pm-deps.js?v=208",
  "/pm-calendar.js?v=208",
  "/pm-templates.js?v=208",
  "/pm-capacity.js?v=208",
  "/pm-myday.js?v=208",
  "/pm-automations.js?v=208",
  "/pm-ai.js?v=208",
  "/pm-raid.js?v=208",
  "/pm-trash.js?v=208",
  "/admin-profile-edit.js?v=208",
  "/app.js?v=208",
  "/manifest.webmanifest?v=208",
  "/icons/icon-192.png?v=208",
  "/icons/icon-512.png?v=208",
  "/icons/icon.svg?v=208"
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
