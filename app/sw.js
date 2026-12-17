/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v199";
const DATA_CACHE = "my-plan-data-v199";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=199",
  "/qt-planning.css?v=199",
  "/report-studio.css?v=199",
  "/sobre.css?v=199",
  "/sobre.js?v=199",
  "/i18n.js?v=199",
  "/save-feedback.js?v=199",
  "/card-share.js?v=199",
  "/locales/pt-BR.json?v=199",
  "/locales/en-US.json?v=199",
  "/locales/es.json?v=199",
  "/locales/fr.json?v=199",
  "/locales/it.json?v=199",
  "/locales/de.json?v=199",
  "/locales/zh-CN.json?v=199",
  "/portal-layer.js?v=199",
  "/shared-utils.js?v=199",
  "/user-identity-resolver.js?v=199",
  "/user-associations-ui.js?v=199",
  "/travel-engine.js?v=199",
  "/qt-planning-engine.js?v=199",
  "/qt-planning-export.js?v=199",
  "/qt-planning-f39.js?v=199",
  "/report-studio.js?v=199",
  "/vehicles.js?v=199",
  "/countries.js?v=199",
  "/data.js?v=199",
  "/maps.js?v=199",
  "/calendar.js?v=199",
  "/drive.js?v=199",
  "/report.js?v=199",
  "/report-sections.js?v=199",
  "/api.js?v=199",
  "/audio-source.js?v=199",
  "/field-dictation.js?v=199",
  "/minutes.js?v=199",
  "/pro-annual.js?v=199",
  "/date-range-picker.js?v=199",
  "/diagram-share.js?v=199",
  "/checklists.js?v=199",
  "/pro-bi.js?v=199",
  "/actions-log.js?v=199",
  "/card-relations.js?v=199",
  "/linked-items.js?v=199",
  "/user-admin.js?v=199",
  "/pro.js?v=199",
  "/personal-map.js?v=199",
  "/splitwise.js?v=199",
  "/journey.js?v=199",
  "/mobile-export.js?v=199",
  "/notifications.js?v=199",
  "/card-presentation.js?v=199",
  "/mobile-shell.js?v=199",
  "/doc-editor.js?v=199",
  "/event-hovercard.js?v=199",
  "/pm.css?v=199",
  "/pm-hub.js?v=199",
  "/bizagi-core.js?v=199",
  "/bizagi-pro.js?v=199",
  "/bizagi-pro.css?v=199",
  "/mindmap-core.js?v=199",
  "/mindmap.js?v=199",
  "/mindmap.css?v=199",
  "/agenda-core.js?v=199",
  "/agenda.js?v=199",
  "/rec-guard.js?v=199",
  "/agenda.css?v=199",
  "/notebook-core.js?v=199",
  "/meeting-notebook.js?v=199",
  "/notebook.css?v=199",
  "/pm-hub-filters.js?v=199",
  "/desktop-sidebar.js?v=199",
  "/desktop-sidebar.css?v=199",
  "/board-columns.js?v=199",
  "/board-columns.css?v=199",
  "/billing.js?v=199",
  "/billing.css?v=199",
  "/whatsapp.css?v=199",
  "/nova.css?v=199",
  "/nova.js?v=199",
  "/whatsapp-copilot.js?v=199",
  "/ai-chat.js?v=199",
  "/ai-chat.css?v=199",
  "/field-dictation.css?v=199",
  "/gcal-auto.js?v=199",
  "/storage-meter.js?v=199",
  "/billing-admin.js?v=199",
  "/brand-admin.js?v=199",
  "/landing-pricing.js?v=199",
  "/pm-deps.js?v=199",
  "/pm-calendar.js?v=199",
  "/pm-templates.js?v=199",
  "/pm-capacity.js?v=199",
  "/pm-myday.js?v=199",
  "/pm-automations.js?v=199",
  "/pm-ai.js?v=199",
  "/pm-raid.js?v=199",
  "/pm-trash.js?v=199",
  "/admin-profile-edit.js?v=199",
  "/app.js?v=199",
  "/manifest.webmanifest?v=199",
  "/icons/icon-192.png?v=199",
  "/icons/icon-512.png?v=199",
  "/icons/icon.svg?v=199"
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
