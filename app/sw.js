/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v174";
const DATA_CACHE = "my-plan-data-v174";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=174",
  "/qt-planning.css?v=174",
  "/report-studio.css?v=174",
  "/sobre.css?v=174",
  "/sobre.js?v=174",
  "/i18n.js?v=174",
  "/save-feedback.js?v=174",
  "/card-share.js?v=174",
  "/locales/pt-BR.json?v=174",
  "/locales/en-US.json?v=174",
  "/locales/es.json?v=174",
  "/locales/fr.json?v=174",
  "/locales/it.json?v=174",
  "/locales/de.json?v=174",
  "/locales/zh-CN.json?v=174",
  "/portal-layer.js?v=174",
  "/shared-utils.js?v=174",
  "/user-identity-resolver.js?v=174",
  "/user-associations-ui.js?v=174",
  "/travel-engine.js?v=174",
  "/qt-planning-engine.js?v=174",
  "/qt-planning-export.js?v=174",
  "/qt-planning-f39.js?v=174",
  "/report-studio.js?v=174",
  "/vehicles.js?v=174",
  "/countries.js?v=174",
  "/data.js?v=174",
  "/maps.js?v=174",
  "/calendar.js?v=174",
  "/drive.js?v=174",
  "/report.js?v=174",
  "/report-sections.js?v=174",
  "/api.js?v=174",
  "/audio-source.js?v=174",
  "/field-dictation.js?v=174",
  "/minutes.js?v=174",
  "/pro-annual.js?v=174",
  "/checklists.js?v=174",
  "/pro-bi.js?v=174",
  "/actions-log.js?v=174",
  "/card-relations.js?v=174",
  "/user-admin.js?v=174",
  "/pro.js?v=174",
  "/personal-map.js?v=174",
  "/splitwise.js?v=174",
  "/journey.js?v=174",
  "/mobile-export.js?v=174",
  "/notifications.js?v=174",
  "/card-presentation.js?v=174",
  "/mobile-shell.js?v=174",
  "/doc-editor.js?v=174",
  "/event-hovercard.js?v=174",
  "/pm.css?v=174",
  "/pm-hub.js?v=174",
  "/bizagi-core.js?v=174",
  "/bizagi-pro.js?v=174",
  "/bizagi-pro.css?v=174",
  "/mindmap-core.js?v=174",
  "/mindmap.js?v=174",
  "/mindmap.css?v=174",
  "/agenda-core.js?v=174",
  "/agenda.js?v=174",
  "/rec-guard.js?v=174",
  "/agenda.css?v=174",
  "/notebook-core.js?v=174",
  "/meeting-notebook.js?v=174",
  "/notebook.css?v=174",
  "/pm-hub-filters.js?v=174",
  "/desktop-sidebar.js?v=174",
  "/desktop-sidebar.css?v=174",
  "/board-columns.js?v=174",
  "/board-columns.css?v=174",
  "/billing.js?v=174",
  "/billing.css?v=174",
  "/whatsapp.css?v=174",
  "/nova.css?v=174",
  "/nova.js?v=174",
  "/whatsapp-copilot.js?v=174",
  "/ai-chat.js?v=174",
  "/ai-chat.css?v=174",
  "/field-dictation.css?v=174",
  "/gcal-auto.js?v=174",
  "/storage-meter.js?v=174",
  "/billing-admin.js?v=174",
  "/brand-admin.js?v=174",
  "/landing-pricing.js?v=174",
  "/pm-deps.js?v=174",
  "/pm-calendar.js?v=174",
  "/pm-templates.js?v=174",
  "/pm-capacity.js?v=174",
  "/pm-myday.js?v=174",
  "/pm-automations.js?v=174",
  "/pm-ai.js?v=174",
  "/pm-raid.js?v=174",
  "/pm-trash.js?v=174",
  "/admin-profile-edit.js?v=174",
  "/app.js?v=174",
  "/manifest.webmanifest?v=174",
  "/icons/icon-192.png?v=174",
  "/icons/icon-512.png?v=174",
  "/icons/icon.svg?v=174"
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
