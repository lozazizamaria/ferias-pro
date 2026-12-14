/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v157";
const DATA_CACHE = "my-plan-data-v157";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=157",
  "/qt-planning.css?v=157",
  "/report-studio.css?v=157",
  "/sobre.css?v=157",
  "/sobre.js?v=157",
  "/i18n.js?v=157",
  "/save-feedback.js?v=157",
  "/locales/pt-BR.json?v=157",
  "/locales/en-US.json?v=157",
  "/locales/es.json?v=157",
  "/locales/fr.json?v=157",
  "/locales/it.json?v=157",
  "/locales/de.json?v=157",
  "/locales/zh-CN.json?v=157",
  "/portal-layer.js?v=157",
  "/shared-utils.js?v=157",
  "/user-identity-resolver.js?v=157",
  "/user-associations-ui.js?v=157",
  "/travel-engine.js?v=157",
  "/qt-planning-engine.js?v=157",
  "/qt-planning-export.js?v=157",
  "/qt-planning-f39.js?v=157",
  "/report-studio.js?v=157",
  "/vehicles.js?v=157",
  "/countries.js?v=157",
  "/data.js?v=157",
  "/maps.js?v=157",
  "/calendar.js?v=157",
  "/drive.js?v=157",
  "/report.js?v=157",
  "/report-sections.js?v=157",
  "/api.js?v=157",
  "/minutes.js?v=157",
  "/pro-annual.js?v=157",
  "/checklists.js?v=157",
  "/pro-bi.js?v=157",
  "/actions-log.js?v=157",
  "/card-relations.js?v=157",
  "/user-admin.js?v=157",
  "/pro.js?v=157",
  "/personal-map.js?v=157",
  "/splitwise.js?v=157",
  "/journey.js?v=157",
  "/mobile-export.js?v=157",
  "/notifications.js?v=157",
  "/card-presentation.js?v=157",
  "/mobile-shell.js?v=157",
  "/doc-editor.js?v=157",
  "/event-hovercard.js?v=157",
  "/pm.css?v=157",
  "/pm-hub.js?v=157",
  "/bizagi-core.js?v=157",
  "/bizagi-pro.js?v=157",
  "/bizagi-pro.css?v=157",
  "/mindmap-core.js?v=157",
  "/mindmap.js?v=157",
  "/mindmap.css?v=157",
  "/agenda-core.js?v=157",
  "/agenda.js?v=157",
  "/agenda.css?v=157",
  "/pm-hub-filters.js?v=157",
  "/desktop-sidebar.js?v=157",
  "/desktop-sidebar.css?v=157",
  "/board-columns.js?v=157",
  "/board-columns.css?v=157",
  "/billing.js?v=157",
  "/billing.css?v=157",
  "/whatsapp.css?v=157",
  "/nova.css?v=157",
  "/nova.js?v=157",
  "/whatsapp-copilot.js?v=157",
  "/gcal-auto.js?v=157",
  "/storage-meter.js?v=157",
  "/billing-admin.js?v=157",
  "/brand-admin.js?v=157",
  "/landing-pricing.js?v=157",
  "/pm-deps.js?v=157",
  "/pm-templates.js?v=157",
  "/pm-capacity.js?v=157",
  "/pm-myday.js?v=157",
  "/pm-automations.js?v=157",
  "/pm-ai.js?v=157",
  "/pm-raid.js?v=157",
  "/pm-trash.js?v=157",
  "/admin-profile-edit.js?v=157",
  "/app.js?v=157",
  "/manifest.webmanifest?v=157",
  "/icons/icon-192.png?v=157",
  "/icons/icon-512.png?v=157",
  "/icons/icon.svg?v=157"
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
