/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v153";
const DATA_CACHE = "my-plan-data-v153";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=153",
  "/qt-planning.css?v=153",
  "/report-studio.css?v=153",
  "/sobre.css?v=153",
  "/sobre.js?v=153",
  "/i18n.js?v=153",
  "/save-feedback.js?v=153",
  "/locales/pt-BR.json?v=153",
  "/locales/en-US.json?v=153",
  "/locales/es.json?v=153",
  "/locales/fr.json?v=153",
  "/locales/it.json?v=153",
  "/locales/de.json?v=153",
  "/locales/zh-CN.json?v=153",
  "/portal-layer.js?v=153",
  "/shared-utils.js?v=153",
  "/user-identity-resolver.js?v=153",
  "/user-associations-ui.js?v=153",
  "/travel-engine.js?v=153",
  "/qt-planning-engine.js?v=153",
  "/qt-planning-export.js?v=153",
  "/qt-planning-f39.js?v=153",
  "/report-studio.js?v=153",
  "/vehicles.js?v=153",
  "/countries.js?v=153",
  "/data.js?v=153",
  "/maps.js?v=153",
  "/calendar.js?v=153",
  "/drive.js?v=153",
  "/report.js?v=153",
  "/report-sections.js?v=153",
  "/api.js?v=153",
  "/minutes.js?v=153",
  "/pro-annual.js?v=153",
  "/checklists.js?v=153",
  "/pro-bi.js?v=153",
  "/actions-log.js?v=153",
  "/card-relations.js?v=153",
  "/user-admin.js?v=153",
  "/pro.js?v=153",
  "/personal-map.js?v=153",
  "/splitwise.js?v=153",
  "/journey.js?v=153",
  "/mobile-export.js?v=153",
  "/notifications.js?v=153",
  "/card-presentation.js?v=153",
  "/mobile-shell.js?v=153",
  "/doc-editor.js?v=153",
  "/event-hovercard.js?v=153",
  "/pm.css?v=153",
  "/pm-hub.js?v=153",
  "/bizagi-core.js?v=153",
  "/bizagi-pro.js?v=153",
  "/bizagi-pro.css?v=153",
  "/pm-hub-filters.js?v=153",
  "/desktop-sidebar.js?v=153",
  "/desktop-sidebar.css?v=153",
  "/board-columns.js?v=153",
  "/board-columns.css?v=153",
  "/billing.js?v=153",
  "/billing.css?v=153",
  "/whatsapp.css?v=153",
  "/nova.css?v=153",
  "/nova.js?v=153",
  "/whatsapp-copilot.js?v=153",
  "/gcal-auto.js?v=153",
  "/storage-meter.js?v=153",
  "/billing-admin.js?v=153",
  "/brand-admin.js?v=153",
  "/landing-pricing.js?v=153",
  "/pm-deps.js?v=153",
  "/pm-templates.js?v=153",
  "/pm-capacity.js?v=153",
  "/pm-myday.js?v=153",
  "/pm-automations.js?v=153",
  "/pm-ai.js?v=153",
  "/pm-raid.js?v=153",
  "/pm-trash.js?v=153",
  "/admin-profile-edit.js?v=153",
  "/app.js?v=153",
  "/manifest.webmanifest?v=153",
  "/icons/icon-192.png?v=153",
  "/icons/icon-512.png?v=153",
  "/icons/icon.svg?v=153"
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
