/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v178";
const DATA_CACHE = "my-plan-data-v178";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=178",
  "/qt-planning.css?v=178",
  "/report-studio.css?v=178",
  "/sobre.css?v=178",
  "/sobre.js?v=178",
  "/i18n.js?v=178",
  "/save-feedback.js?v=178",
  "/card-share.js?v=178",
  "/locales/pt-BR.json?v=178",
  "/locales/en-US.json?v=178",
  "/locales/es.json?v=178",
  "/locales/fr.json?v=178",
  "/locales/it.json?v=178",
  "/locales/de.json?v=178",
  "/locales/zh-CN.json?v=178",
  "/portal-layer.js?v=178",
  "/shared-utils.js?v=178",
  "/user-identity-resolver.js?v=178",
  "/user-associations-ui.js?v=178",
  "/travel-engine.js?v=178",
  "/qt-planning-engine.js?v=178",
  "/qt-planning-export.js?v=178",
  "/qt-planning-f39.js?v=178",
  "/report-studio.js?v=178",
  "/vehicles.js?v=178",
  "/countries.js?v=178",
  "/data.js?v=178",
  "/maps.js?v=178",
  "/calendar.js?v=178",
  "/drive.js?v=178",
  "/report.js?v=178",
  "/report-sections.js?v=178",
  "/api.js?v=178",
  "/audio-source.js?v=178",
  "/field-dictation.js?v=178",
  "/minutes.js?v=178",
  "/pro-annual.js?v=178",
  "/checklists.js?v=178",
  "/pro-bi.js?v=178",
  "/actions-log.js?v=178",
  "/card-relations.js?v=178",
  "/user-admin.js?v=178",
  "/pro.js?v=178",
  "/personal-map.js?v=178",
  "/splitwise.js?v=178",
  "/journey.js?v=178",
  "/mobile-export.js?v=178",
  "/notifications.js?v=178",
  "/card-presentation.js?v=178",
  "/mobile-shell.js?v=178",
  "/doc-editor.js?v=178",
  "/event-hovercard.js?v=178",
  "/pm.css?v=178",
  "/pm-hub.js?v=178",
  "/bizagi-core.js?v=178",
  "/bizagi-pro.js?v=178",
  "/bizagi-pro.css?v=178",
  "/mindmap-core.js?v=178",
  "/mindmap.js?v=178",
  "/mindmap.css?v=178",
  "/agenda-core.js?v=178",
  "/agenda.js?v=178",
  "/rec-guard.js?v=178",
  "/agenda.css?v=178",
  "/notebook-core.js?v=178",
  "/meeting-notebook.js?v=178",
  "/notebook.css?v=178",
  "/pm-hub-filters.js?v=178",
  "/desktop-sidebar.js?v=178",
  "/desktop-sidebar.css?v=178",
  "/board-columns.js?v=178",
  "/board-columns.css?v=178",
  "/billing.js?v=178",
  "/billing.css?v=178",
  "/whatsapp.css?v=178",
  "/nova.css?v=178",
  "/nova.js?v=178",
  "/whatsapp-copilot.js?v=178",
  "/ai-chat.js?v=178",
  "/ai-chat.css?v=178",
  "/field-dictation.css?v=178",
  "/gcal-auto.js?v=178",
  "/storage-meter.js?v=178",
  "/billing-admin.js?v=178",
  "/brand-admin.js?v=178",
  "/landing-pricing.js?v=178",
  "/pm-deps.js?v=178",
  "/pm-calendar.js?v=178",
  "/pm-templates.js?v=178",
  "/pm-capacity.js?v=178",
  "/pm-myday.js?v=178",
  "/pm-automations.js?v=178",
  "/pm-ai.js?v=178",
  "/pm-raid.js?v=178",
  "/pm-trash.js?v=178",
  "/admin-profile-edit.js?v=178",
  "/app.js?v=178",
  "/manifest.webmanifest?v=178",
  "/icons/icon-192.png?v=178",
  "/icons/icon-512.png?v=178",
  "/icons/icon.svg?v=178"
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
