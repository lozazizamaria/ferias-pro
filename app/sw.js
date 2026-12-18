/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v212";
const DATA_CACHE = "my-plan-data-v212";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=212",
  "/qt-planning.css?v=212",
  "/report-studio.css?v=212",
  "/sobre.css?v=212",
  "/sobre.js?v=212",
  "/i18n.js?v=212",
  "/save-feedback.js?v=212",
  "/card-share.js?v=212",
  "/locales/pt-BR.json?v=212",
  "/locales/en-US.json?v=212",
  "/locales/es.json?v=212",
  "/locales/fr.json?v=212",
  "/locales/it.json?v=212",
  "/locales/de.json?v=212",
  "/locales/zh-CN.json?v=212",
  "/portal-layer.js?v=212",
  "/shared-utils.js?v=212",
  "/user-identity-resolver.js?v=212",
  "/user-associations-ui.js?v=212",
  "/travel-engine.js?v=212",
  "/qt-planning-engine.js?v=212",
  "/qt-planning-export.js?v=212",
  "/qt-planning-f39.js?v=212",
  "/report-studio.js?v=212",
  "/vehicles.js?v=212",
  "/countries.js?v=212",
  "/data.js?v=212",
  "/maps.js?v=212",
  "/calendar.js?v=212",
  "/drive.js?v=212",
  "/report.js?v=212",
  "/report-sections.js?v=212",
  "/api.js?v=212",
  "/audio-source.js?v=212",
  "/field-dictation.js?v=212",
  "/minutes.js?v=212",
  "/pro-annual.js?v=212",
  "/date-range-picker.js?v=212",
  "/diagram-share.js?v=212",
  "/checklists.js?v=212",
  "/pro-bi.js?v=212",
  "/actions-log.js?v=212",
  "/card-relations.js?v=212",
  "/linked-items.js?v=212",
  "/user-admin.js?v=212",
  "/pro.js?v=212",
  "/personal-map.js?v=212",
  "/splitwise.js?v=212",
  "/journey.js?v=212",
  "/mobile-export.js?v=212",
  "/notifications.js?v=212",
  "/card-presentation.js?v=212",
  "/mobile-shell.js?v=212",
  "/doc-editor.js?v=212",
  "/event-hovercard.js?v=212",
  "/pm.css?v=212",
  "/pm-hub.js?v=212",
  "/bizagi-core.js?v=212",
  "/bizagi-pro.js?v=212",
  "/bizagi-pro.css?v=212",
  "/mindmap-core.js?v=212",
  "/mindmap.js?v=212",
  "/mindmap.css?v=212",
  "/agenda-core.js?v=212",
  "/agenda.js?v=212",
  "/rec-guard.js?v=212",
  "/agenda.css?v=212",
  "/notebook-core.js?v=212",
  "/meeting-notebook.js?v=212",
  "/notebook.css?v=212",
  "/pm-hub-filters.js?v=212",
  "/desktop-sidebar.js?v=212",
  "/desktop-sidebar.css?v=212",
  "/board-columns.js?v=212",
  "/board-columns.css?v=212",
  "/billing.js?v=212",
  "/billing.css?v=212",
  "/whatsapp.css?v=212",
  "/nova.css?v=212",
  "/nova.js?v=212",
  "/whatsapp-copilot.js?v=212",
  "/ai-chat.js?v=212",
  "/ai-chat.css?v=212",
  "/field-dictation.css?v=212",
  "/gcal-auto.js?v=212",
  "/storage-meter.js?v=212",
  "/billing-admin.js?v=212",
  "/brand-admin.js?v=212",
  "/ziza-look-admin.js?v=212",
  "/landing-pricing.js?v=212",
  "/pm-deps.js?v=212",
  "/pm-calendar.js?v=212",
  "/pm-templates.js?v=212",
  "/pm-capacity.js?v=212",
  "/pm-myday.js?v=212",
  "/pm-automations.js?v=212",
  "/pm-ai.js?v=212",
  "/pm-raid.js?v=212",
  "/pm-trash.js?v=212",
  "/admin-profile-edit.js?v=212",
  "/app.js?v=212",
  "/manifest.webmanifest?v=212",
  "/icons/icon-192.png?v=212",
  "/icons/icon-512.png?v=212",
  "/icons/icon.svg?v=212"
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
