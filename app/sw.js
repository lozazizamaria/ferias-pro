/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v211";
const DATA_CACHE = "my-plan-data-v211";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=211",
  "/qt-planning.css?v=211",
  "/report-studio.css?v=211",
  "/sobre.css?v=211",
  "/sobre.js?v=211",
  "/i18n.js?v=211",
  "/save-feedback.js?v=211",
  "/card-share.js?v=211",
  "/locales/pt-BR.json?v=211",
  "/locales/en-US.json?v=211",
  "/locales/es.json?v=211",
  "/locales/fr.json?v=211",
  "/locales/it.json?v=211",
  "/locales/de.json?v=211",
  "/locales/zh-CN.json?v=211",
  "/portal-layer.js?v=211",
  "/shared-utils.js?v=211",
  "/user-identity-resolver.js?v=211",
  "/user-associations-ui.js?v=211",
  "/travel-engine.js?v=211",
  "/qt-planning-engine.js?v=211",
  "/qt-planning-export.js?v=211",
  "/qt-planning-f39.js?v=211",
  "/report-studio.js?v=211",
  "/vehicles.js?v=211",
  "/countries.js?v=211",
  "/data.js?v=211",
  "/maps.js?v=211",
  "/calendar.js?v=211",
  "/drive.js?v=211",
  "/report.js?v=211",
  "/report-sections.js?v=211",
  "/api.js?v=211",
  "/audio-source.js?v=211",
  "/field-dictation.js?v=211",
  "/minutes.js?v=211",
  "/pro-annual.js?v=211",
  "/date-range-picker.js?v=211",
  "/diagram-share.js?v=211",
  "/checklists.js?v=211",
  "/pro-bi.js?v=211",
  "/actions-log.js?v=211",
  "/card-relations.js?v=211",
  "/linked-items.js?v=211",
  "/user-admin.js?v=211",
  "/pro.js?v=211",
  "/personal-map.js?v=211",
  "/splitwise.js?v=211",
  "/journey.js?v=211",
  "/mobile-export.js?v=211",
  "/notifications.js?v=211",
  "/card-presentation.js?v=211",
  "/mobile-shell.js?v=211",
  "/doc-editor.js?v=211",
  "/event-hovercard.js?v=211",
  "/pm.css?v=211",
  "/pm-hub.js?v=211",
  "/bizagi-core.js?v=211",
  "/bizagi-pro.js?v=211",
  "/bizagi-pro.css?v=211",
  "/mindmap-core.js?v=211",
  "/mindmap.js?v=211",
  "/mindmap.css?v=211",
  "/agenda-core.js?v=211",
  "/agenda.js?v=211",
  "/rec-guard.js?v=211",
  "/agenda.css?v=211",
  "/notebook-core.js?v=211",
  "/meeting-notebook.js?v=211",
  "/notebook.css?v=211",
  "/pm-hub-filters.js?v=211",
  "/desktop-sidebar.js?v=211",
  "/desktop-sidebar.css?v=211",
  "/board-columns.js?v=211",
  "/board-columns.css?v=211",
  "/billing.js?v=211",
  "/billing.css?v=211",
  "/whatsapp.css?v=211",
  "/nova.css?v=211",
  "/nova.js?v=211",
  "/whatsapp-copilot.js?v=211",
  "/ai-chat.js?v=211",
  "/ai-chat.css?v=211",
  "/field-dictation.css?v=211",
  "/gcal-auto.js?v=211",
  "/storage-meter.js?v=211",
  "/billing-admin.js?v=211",
  "/brand-admin.js?v=211",
  "/ziza-look-admin.js?v=211",
  "/landing-pricing.js?v=211",
  "/pm-deps.js?v=211",
  "/pm-calendar.js?v=211",
  "/pm-templates.js?v=211",
  "/pm-capacity.js?v=211",
  "/pm-myday.js?v=211",
  "/pm-automations.js?v=211",
  "/pm-ai.js?v=211",
  "/pm-raid.js?v=211",
  "/pm-trash.js?v=211",
  "/admin-profile-edit.js?v=211",
  "/app.js?v=211",
  "/manifest.webmanifest?v=211",
  "/icons/icon-192.png?v=211",
  "/icons/icon-512.png?v=211",
  "/icons/icon.svg?v=211"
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
