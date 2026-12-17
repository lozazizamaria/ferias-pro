/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v201";
const DATA_CACHE = "my-plan-data-v201";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=201",
  "/qt-planning.css?v=201",
  "/report-studio.css?v=201",
  "/sobre.css?v=201",
  "/sobre.js?v=201",
  "/i18n.js?v=201",
  "/save-feedback.js?v=201",
  "/card-share.js?v=201",
  "/locales/pt-BR.json?v=201",
  "/locales/en-US.json?v=201",
  "/locales/es.json?v=201",
  "/locales/fr.json?v=201",
  "/locales/it.json?v=201",
  "/locales/de.json?v=201",
  "/locales/zh-CN.json?v=201",
  "/portal-layer.js?v=201",
  "/shared-utils.js?v=201",
  "/user-identity-resolver.js?v=201",
  "/user-associations-ui.js?v=201",
  "/travel-engine.js?v=201",
  "/qt-planning-engine.js?v=201",
  "/qt-planning-export.js?v=201",
  "/qt-planning-f39.js?v=201",
  "/report-studio.js?v=201",
  "/vehicles.js?v=201",
  "/countries.js?v=201",
  "/data.js?v=201",
  "/maps.js?v=201",
  "/calendar.js?v=201",
  "/drive.js?v=201",
  "/report.js?v=201",
  "/report-sections.js?v=201",
  "/api.js?v=201",
  "/audio-source.js?v=201",
  "/field-dictation.js?v=201",
  "/minutes.js?v=201",
  "/pro-annual.js?v=201",
  "/date-range-picker.js?v=201",
  "/diagram-share.js?v=201",
  "/checklists.js?v=201",
  "/pro-bi.js?v=201",
  "/actions-log.js?v=201",
  "/card-relations.js?v=201",
  "/linked-items.js?v=201",
  "/user-admin.js?v=201",
  "/pro.js?v=201",
  "/personal-map.js?v=201",
  "/splitwise.js?v=201",
  "/journey.js?v=201",
  "/mobile-export.js?v=201",
  "/notifications.js?v=201",
  "/card-presentation.js?v=201",
  "/mobile-shell.js?v=201",
  "/doc-editor.js?v=201",
  "/event-hovercard.js?v=201",
  "/pm.css?v=201",
  "/pm-hub.js?v=201",
  "/bizagi-core.js?v=201",
  "/bizagi-pro.js?v=201",
  "/bizagi-pro.css?v=201",
  "/mindmap-core.js?v=201",
  "/mindmap.js?v=201",
  "/mindmap.css?v=201",
  "/agenda-core.js?v=201",
  "/agenda.js?v=201",
  "/rec-guard.js?v=201",
  "/agenda.css?v=201",
  "/notebook-core.js?v=201",
  "/meeting-notebook.js?v=201",
  "/notebook.css?v=201",
  "/pm-hub-filters.js?v=201",
  "/desktop-sidebar.js?v=201",
  "/desktop-sidebar.css?v=201",
  "/board-columns.js?v=201",
  "/board-columns.css?v=201",
  "/billing.js?v=201",
  "/billing.css?v=201",
  "/whatsapp.css?v=201",
  "/nova.css?v=201",
  "/nova.js?v=201",
  "/whatsapp-copilot.js?v=201",
  "/ai-chat.js?v=201",
  "/ai-chat.css?v=201",
  "/field-dictation.css?v=201",
  "/gcal-auto.js?v=201",
  "/storage-meter.js?v=201",
  "/billing-admin.js?v=201",
  "/brand-admin.js?v=201",
  "/landing-pricing.js?v=201",
  "/pm-deps.js?v=201",
  "/pm-calendar.js?v=201",
  "/pm-templates.js?v=201",
  "/pm-capacity.js?v=201",
  "/pm-myday.js?v=201",
  "/pm-automations.js?v=201",
  "/pm-ai.js?v=201",
  "/pm-raid.js?v=201",
  "/pm-trash.js?v=201",
  "/admin-profile-edit.js?v=201",
  "/app.js?v=201",
  "/manifest.webmanifest?v=201",
  "/icons/icon-192.png?v=201",
  "/icons/icon-512.png?v=201",
  "/icons/icon.svg?v=201"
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
