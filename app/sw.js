/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v186";
const DATA_CACHE = "my-plan-data-v186";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=186",
  "/qt-planning.css?v=186",
  "/report-studio.css?v=186",
  "/sobre.css?v=186",
  "/sobre.js?v=186",
  "/i18n.js?v=186",
  "/save-feedback.js?v=186",
  "/card-share.js?v=186",
  "/locales/pt-BR.json?v=186",
  "/locales/en-US.json?v=186",
  "/locales/es.json?v=186",
  "/locales/fr.json?v=186",
  "/locales/it.json?v=186",
  "/locales/de.json?v=186",
  "/locales/zh-CN.json?v=186",
  "/portal-layer.js?v=186",
  "/shared-utils.js?v=186",
  "/user-identity-resolver.js?v=186",
  "/user-associations-ui.js?v=186",
  "/travel-engine.js?v=186",
  "/qt-planning-engine.js?v=186",
  "/qt-planning-export.js?v=186",
  "/qt-planning-f39.js?v=186",
  "/report-studio.js?v=186",
  "/vehicles.js?v=186",
  "/countries.js?v=186",
  "/data.js?v=186",
  "/maps.js?v=186",
  "/calendar.js?v=186",
  "/drive.js?v=186",
  "/report.js?v=186",
  "/report-sections.js?v=186",
  "/api.js?v=186",
  "/audio-source.js?v=186",
  "/field-dictation.js?v=186",
  "/minutes.js?v=186",
  "/pro-annual.js?v=186",
  "/checklists.js?v=186",
  "/pro-bi.js?v=186",
  "/actions-log.js?v=186",
  "/card-relations.js?v=186",
  "/user-admin.js?v=186",
  "/pro.js?v=186",
  "/personal-map.js?v=186",
  "/splitwise.js?v=186",
  "/journey.js?v=186",
  "/mobile-export.js?v=186",
  "/notifications.js?v=186",
  "/card-presentation.js?v=186",
  "/mobile-shell.js?v=186",
  "/doc-editor.js?v=186",
  "/event-hovercard.js?v=186",
  "/pm.css?v=186",
  "/pm-hub.js?v=186",
  "/bizagi-core.js?v=186",
  "/bizagi-pro.js?v=186",
  "/bizagi-pro.css?v=186",
  "/mindmap-core.js?v=186",
  "/mindmap.js?v=186",
  "/mindmap.css?v=186",
  "/agenda-core.js?v=186",
  "/agenda.js?v=186",
  "/rec-guard.js?v=186",
  "/agenda.css?v=186",
  "/notebook-core.js?v=186",
  "/meeting-notebook.js?v=186",
  "/notebook.css?v=186",
  "/pm-hub-filters.js?v=186",
  "/desktop-sidebar.js?v=186",
  "/desktop-sidebar.css?v=186",
  "/board-columns.js?v=186",
  "/board-columns.css?v=186",
  "/billing.js?v=186",
  "/billing.css?v=186",
  "/whatsapp.css?v=186",
  "/nova.css?v=186",
  "/nova.js?v=186",
  "/whatsapp-copilot.js?v=186",
  "/ai-chat.js?v=186",
  "/ai-chat.css?v=186",
  "/field-dictation.css?v=186",
  "/gcal-auto.js?v=186",
  "/storage-meter.js?v=186",
  "/billing-admin.js?v=186",
  "/brand-admin.js?v=186",
  "/landing-pricing.js?v=186",
  "/pm-deps.js?v=186",
  "/pm-calendar.js?v=186",
  "/pm-templates.js?v=186",
  "/pm-capacity.js?v=186",
  "/pm-myday.js?v=186",
  "/pm-automations.js?v=186",
  "/pm-ai.js?v=186",
  "/pm-raid.js?v=186",
  "/pm-trash.js?v=186",
  "/admin-profile-edit.js?v=186",
  "/app.js?v=186",
  "/manifest.webmanifest?v=186",
  "/icons/icon-192.png?v=186",
  "/icons/icon-512.png?v=186",
  "/icons/icon.svg?v=186"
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
