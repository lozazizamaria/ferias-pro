/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v165";
const DATA_CACHE = "my-plan-data-v165";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=165",
  "/qt-planning.css?v=165",
  "/report-studio.css?v=165",
  "/sobre.css?v=165",
  "/sobre.js?v=165",
  "/i18n.js?v=165",
  "/save-feedback.js?v=165",
  "/card-share.js?v=165",
  "/locales/pt-BR.json?v=165",
  "/locales/en-US.json?v=165",
  "/locales/es.json?v=165",
  "/locales/fr.json?v=165",
  "/locales/it.json?v=165",
  "/locales/de.json?v=165",
  "/locales/zh-CN.json?v=165",
  "/portal-layer.js?v=165",
  "/shared-utils.js?v=165",
  "/user-identity-resolver.js?v=165",
  "/user-associations-ui.js?v=165",
  "/travel-engine.js?v=165",
  "/qt-planning-engine.js?v=165",
  "/qt-planning-export.js?v=165",
  "/qt-planning-f39.js?v=165",
  "/report-studio.js?v=165",
  "/vehicles.js?v=165",
  "/countries.js?v=165",
  "/data.js?v=165",
  "/maps.js?v=165",
  "/calendar.js?v=165",
  "/drive.js?v=165",
  "/report.js?v=165",
  "/report-sections.js?v=165",
  "/api.js?v=165",
  "/minutes.js?v=165",
  "/pro-annual.js?v=165",
  "/checklists.js?v=165",
  "/pro-bi.js?v=165",
  "/actions-log.js?v=165",
  "/card-relations.js?v=165",
  "/user-admin.js?v=165",
  "/pro.js?v=165",
  "/personal-map.js?v=165",
  "/splitwise.js?v=165",
  "/journey.js?v=165",
  "/mobile-export.js?v=165",
  "/notifications.js?v=165",
  "/card-presentation.js?v=165",
  "/mobile-shell.js?v=165",
  "/doc-editor.js?v=165",
  "/event-hovercard.js?v=165",
  "/pm.css?v=165",
  "/pm-hub.js?v=165",
  "/bizagi-core.js?v=165",
  "/bizagi-pro.js?v=165",
  "/bizagi-pro.css?v=165",
  "/mindmap-core.js?v=165",
  "/mindmap.js?v=165",
  "/mindmap.css?v=165",
  "/agenda-core.js?v=165",
  "/agenda.js?v=165",
  "/rec-guard.js?v=165",
  "/agenda.css?v=165",
  "/notebook-core.js?v=165",
  "/meeting-notebook.js?v=165",
  "/notebook.css?v=165",
  "/pm-hub-filters.js?v=165",
  "/desktop-sidebar.js?v=165",
  "/desktop-sidebar.css?v=165",
  "/board-columns.js?v=165",
  "/board-columns.css?v=165",
  "/billing.js?v=165",
  "/billing.css?v=165",
  "/whatsapp.css?v=165",
  "/nova.css?v=165",
  "/nova.js?v=165",
  "/whatsapp-copilot.js?v=165",
  "/gcal-auto.js?v=165",
  "/storage-meter.js?v=165",
  "/billing-admin.js?v=165",
  "/brand-admin.js?v=165",
  "/landing-pricing.js?v=165",
  "/pm-deps.js?v=165",
  "/pm-calendar.js?v=165",
  "/pm-templates.js?v=165",
  "/pm-capacity.js?v=165",
  "/pm-myday.js?v=165",
  "/pm-automations.js?v=165",
  "/pm-ai.js?v=165",
  "/pm-raid.js?v=165",
  "/pm-trash.js?v=165",
  "/admin-profile-edit.js?v=165",
  "/app.js?v=165",
  "/manifest.webmanifest?v=165",
  "/icons/icon-192.png?v=165",
  "/icons/icon-512.png?v=165",
  "/icons/icon.svg?v=165"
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
