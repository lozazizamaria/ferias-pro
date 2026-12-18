/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v210";
const DATA_CACHE = "my-plan-data-v210";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=210",
  "/qt-planning.css?v=210",
  "/report-studio.css?v=210",
  "/sobre.css?v=210",
  "/sobre.js?v=210",
  "/i18n.js?v=210",
  "/save-feedback.js?v=210",
  "/card-share.js?v=210",
  "/locales/pt-BR.json?v=210",
  "/locales/en-US.json?v=210",
  "/locales/es.json?v=210",
  "/locales/fr.json?v=210",
  "/locales/it.json?v=210",
  "/locales/de.json?v=210",
  "/locales/zh-CN.json?v=210",
  "/portal-layer.js?v=210",
  "/shared-utils.js?v=210",
  "/user-identity-resolver.js?v=210",
  "/user-associations-ui.js?v=210",
  "/travel-engine.js?v=210",
  "/qt-planning-engine.js?v=210",
  "/qt-planning-export.js?v=210",
  "/qt-planning-f39.js?v=210",
  "/report-studio.js?v=210",
  "/vehicles.js?v=210",
  "/countries.js?v=210",
  "/data.js?v=210",
  "/maps.js?v=210",
  "/calendar.js?v=210",
  "/drive.js?v=210",
  "/report.js?v=210",
  "/report-sections.js?v=210",
  "/api.js?v=210",
  "/audio-source.js?v=210",
  "/field-dictation.js?v=210",
  "/minutes.js?v=210",
  "/pro-annual.js?v=210",
  "/date-range-picker.js?v=210",
  "/diagram-share.js?v=210",
  "/checklists.js?v=210",
  "/pro-bi.js?v=210",
  "/actions-log.js?v=210",
  "/card-relations.js?v=210",
  "/linked-items.js?v=210",
  "/user-admin.js?v=210",
  "/pro.js?v=210",
  "/personal-map.js?v=210",
  "/splitwise.js?v=210",
  "/journey.js?v=210",
  "/mobile-export.js?v=210",
  "/notifications.js?v=210",
  "/card-presentation.js?v=210",
  "/mobile-shell.js?v=210",
  "/doc-editor.js?v=210",
  "/event-hovercard.js?v=210",
  "/pm.css?v=210",
  "/pm-hub.js?v=210",
  "/bizagi-core.js?v=210",
  "/bizagi-pro.js?v=210",
  "/bizagi-pro.css?v=210",
  "/mindmap-core.js?v=210",
  "/mindmap.js?v=210",
  "/mindmap.css?v=210",
  "/agenda-core.js?v=210",
  "/agenda.js?v=210",
  "/rec-guard.js?v=210",
  "/agenda.css?v=210",
  "/notebook-core.js?v=210",
  "/meeting-notebook.js?v=210",
  "/notebook.css?v=210",
  "/pm-hub-filters.js?v=210",
  "/desktop-sidebar.js?v=210",
  "/desktop-sidebar.css?v=210",
  "/board-columns.js?v=210",
  "/board-columns.css?v=210",
  "/billing.js?v=210",
  "/billing.css?v=210",
  "/whatsapp.css?v=210",
  "/nova.css?v=210",
  "/nova.js?v=210",
  "/whatsapp-copilot.js?v=210",
  "/ai-chat.js?v=210",
  "/ai-chat.css?v=210",
  "/field-dictation.css?v=210",
  "/gcal-auto.js?v=210",
  "/storage-meter.js?v=210",
  "/billing-admin.js?v=210",
  "/brand-admin.js?v=210",
  "/ziza-look-admin.js?v=210",
  "/landing-pricing.js?v=210",
  "/pm-deps.js?v=210",
  "/pm-calendar.js?v=210",
  "/pm-templates.js?v=210",
  "/pm-capacity.js?v=210",
  "/pm-myday.js?v=210",
  "/pm-automations.js?v=210",
  "/pm-ai.js?v=210",
  "/pm-raid.js?v=210",
  "/pm-trash.js?v=210",
  "/admin-profile-edit.js?v=210",
  "/app.js?v=210",
  "/manifest.webmanifest?v=210",
  "/icons/icon-192.png?v=210",
  "/icons/icon-512.png?v=210",
  "/icons/icon.svg?v=210"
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
