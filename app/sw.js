/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v213";
const DATA_CACHE = "my-plan-data-v213";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=213",
  "/qt-planning.css?v=213",
  "/report-studio.css?v=213",
  "/sobre.css?v=213",
  "/sobre.js?v=213",
  "/i18n.js?v=213",
  "/save-feedback.js?v=213",
  "/card-share.js?v=213",
  "/locales/pt-BR.json?v=213",
  "/locales/en-US.json?v=213",
  "/locales/es.json?v=213",
  "/locales/fr.json?v=213",
  "/locales/it.json?v=213",
  "/locales/de.json?v=213",
  "/locales/zh-CN.json?v=213",
  "/portal-layer.js?v=213",
  "/shared-utils.js?v=213",
  "/user-identity-resolver.js?v=213",
  "/user-associations-ui.js?v=213",
  "/travel-engine.js?v=213",
  "/qt-planning-engine.js?v=213",
  "/qt-planning-export.js?v=213",
  "/qt-planning-f39.js?v=213",
  "/report-studio.js?v=213",
  "/vehicles.js?v=213",
  "/countries.js?v=213",
  "/data.js?v=213",
  "/maps.js?v=213",
  "/calendar.js?v=213",
  "/drive.js?v=213",
  "/report.js?v=213",
  "/report-sections.js?v=213",
  "/api.js?v=213",
  "/audio-source.js?v=213",
  "/field-dictation.js?v=213",
  "/minutes.js?v=213",
  "/pro-annual.js?v=213",
  "/date-range-picker.js?v=213",
  "/diagram-share.js?v=213",
  "/checklists.js?v=213",
  "/pro-bi.js?v=213",
  "/actions-log.js?v=213",
  "/card-relations.js?v=213",
  "/linked-items.js?v=213",
  "/user-admin.js?v=213",
  "/pro.js?v=213",
  "/personal-map.js?v=213",
  "/splitwise.js?v=213",
  "/journey.js?v=213",
  "/mobile-export.js?v=213",
  "/notifications.js?v=213",
  "/card-presentation.js?v=213",
  "/mobile-shell.js?v=213",
  "/doc-editor.js?v=213",
  "/event-hovercard.js?v=213",
  "/pm.css?v=213",
  "/pm-hub.js?v=213",
  "/bizagi-core.js?v=213",
  "/bizagi-pro.js?v=213",
  "/bizagi-pro.css?v=213",
  "/mindmap-core.js?v=213",
  "/mindmap.js?v=213",
  "/mindmap.css?v=213",
  "/agenda-core.js?v=213",
  "/agenda.js?v=213",
  "/rec-guard.js?v=213",
  "/agenda.css?v=213",
  "/notebook-core.js?v=213",
  "/meeting-notebook.js?v=213",
  "/notebook.css?v=213",
  "/pm-hub-filters.js?v=213",
  "/desktop-sidebar.js?v=213",
  "/desktop-sidebar.css?v=213",
  "/board-columns.js?v=213",
  "/board-columns.css?v=213",
  "/billing.js?v=213",
  "/billing.css?v=213",
  "/whatsapp.css?v=213",
  "/nova.css?v=213",
  "/nova.js?v=213",
  "/whatsapp-copilot.js?v=213",
  "/ai-chat.js?v=213",
  "/ai-chat.css?v=213",
  "/field-dictation.css?v=213",
  "/gcal-auto.js?v=213",
  "/storage-meter.js?v=213",
  "/billing-admin.js?v=213",
  "/brand-admin.js?v=213",
  "/ziza-look-admin.js?v=213",
  "/landing-pricing.js?v=213",
  "/pm-deps.js?v=213",
  "/pm-calendar.js?v=213",
  "/pm-templates.js?v=213",
  "/pm-capacity.js?v=213",
  "/pm-myday.js?v=213",
  "/pm-automations.js?v=213",
  "/pm-ai.js?v=213",
  "/pm-raid.js?v=213",
  "/pm-trash.js?v=213",
  "/admin-profile-edit.js?v=213",
  "/app.js?v=213",
  "/manifest.webmanifest?v=213",
  "/icons/icon-192.png?v=213",
  "/icons/icon-512.png?v=213",
  "/icons/icon.svg?v=213"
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
