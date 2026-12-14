/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v166";
const DATA_CACHE = "my-plan-data-v166";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=166",
  "/qt-planning.css?v=166",
  "/report-studio.css?v=166",
  "/sobre.css?v=166",
  "/sobre.js?v=166",
  "/i18n.js?v=166",
  "/save-feedback.js?v=166",
  "/card-share.js?v=166",
  "/locales/pt-BR.json?v=166",
  "/locales/en-US.json?v=166",
  "/locales/es.json?v=166",
  "/locales/fr.json?v=166",
  "/locales/it.json?v=166",
  "/locales/de.json?v=166",
  "/locales/zh-CN.json?v=166",
  "/portal-layer.js?v=166",
  "/shared-utils.js?v=166",
  "/user-identity-resolver.js?v=166",
  "/user-associations-ui.js?v=166",
  "/travel-engine.js?v=166",
  "/qt-planning-engine.js?v=166",
  "/qt-planning-export.js?v=166",
  "/qt-planning-f39.js?v=166",
  "/report-studio.js?v=166",
  "/vehicles.js?v=166",
  "/countries.js?v=166",
  "/data.js?v=166",
  "/maps.js?v=166",
  "/calendar.js?v=166",
  "/drive.js?v=166",
  "/report.js?v=166",
  "/report-sections.js?v=166",
  "/api.js?v=166",
  "/minutes.js?v=166",
  "/pro-annual.js?v=166",
  "/checklists.js?v=166",
  "/pro-bi.js?v=166",
  "/actions-log.js?v=166",
  "/card-relations.js?v=166",
  "/user-admin.js?v=166",
  "/pro.js?v=166",
  "/personal-map.js?v=166",
  "/splitwise.js?v=166",
  "/journey.js?v=166",
  "/mobile-export.js?v=166",
  "/notifications.js?v=166",
  "/card-presentation.js?v=166",
  "/mobile-shell.js?v=166",
  "/doc-editor.js?v=166",
  "/event-hovercard.js?v=166",
  "/pm.css?v=166",
  "/pm-hub.js?v=166",
  "/bizagi-core.js?v=166",
  "/bizagi-pro.js?v=166",
  "/bizagi-pro.css?v=166",
  "/mindmap-core.js?v=166",
  "/mindmap.js?v=166",
  "/mindmap.css?v=166",
  "/agenda-core.js?v=166",
  "/agenda.js?v=166",
  "/rec-guard.js?v=166",
  "/agenda.css?v=166",
  "/notebook-core.js?v=166",
  "/meeting-notebook.js?v=166",
  "/notebook.css?v=166",
  "/pm-hub-filters.js?v=166",
  "/desktop-sidebar.js?v=166",
  "/desktop-sidebar.css?v=166",
  "/board-columns.js?v=166",
  "/board-columns.css?v=166",
  "/billing.js?v=166",
  "/billing.css?v=166",
  "/whatsapp.css?v=166",
  "/nova.css?v=166",
  "/nova.js?v=166",
  "/whatsapp-copilot.js?v=166",
  "/gcal-auto.js?v=166",
  "/storage-meter.js?v=166",
  "/billing-admin.js?v=166",
  "/brand-admin.js?v=166",
  "/landing-pricing.js?v=166",
  "/pm-deps.js?v=166",
  "/pm-calendar.js?v=166",
  "/pm-templates.js?v=166",
  "/pm-capacity.js?v=166",
  "/pm-myday.js?v=166",
  "/pm-automations.js?v=166",
  "/pm-ai.js?v=166",
  "/pm-raid.js?v=166",
  "/pm-trash.js?v=166",
  "/admin-profile-edit.js?v=166",
  "/app.js?v=166",
  "/manifest.webmanifest?v=166",
  "/icons/icon-192.png?v=166",
  "/icons/icon-512.png?v=166",
  "/icons/icon.svg?v=166"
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
