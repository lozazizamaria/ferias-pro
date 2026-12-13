/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v150";
const DATA_CACHE = "my-plan-data-v150";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=150",
  "/qt-planning.css?v=150",
  "/report-studio.css?v=150",
  "/sobre.css?v=150",
  "/sobre.js?v=150",
  "/i18n.js?v=150",
  "/save-feedback.js?v=150",
  "/locales/pt-BR.json?v=150",
  "/locales/en-US.json?v=150",
  "/locales/es.json?v=150",
  "/locales/fr.json?v=150",
  "/locales/it.json?v=150",
  "/locales/de.json?v=150",
  "/locales/zh-CN.json?v=150",
  "/portal-layer.js?v=150",
  "/shared-utils.js?v=150",
  "/user-identity-resolver.js?v=150",
  "/user-associations-ui.js?v=150",
  "/travel-engine.js?v=150",
  "/qt-planning-engine.js?v=150",
  "/qt-planning-export.js?v=150",
  "/qt-planning-f39.js?v=150",
  "/report-studio.js?v=150",
  "/vehicles.js?v=150",
  "/countries.js?v=150",
  "/data.js?v=150",
  "/maps.js?v=150",
  "/calendar.js?v=150",
  "/drive.js?v=150",
  "/report.js?v=150",
  "/report-sections.js?v=150",
  "/api.js?v=150",
  "/minutes.js?v=150",
  "/pro-annual.js?v=150",
  "/checklists.js?v=150",
  "/pro-bi.js?v=150",
  "/actions-log.js?v=150",
  "/card-relations.js?v=150",
  "/user-admin.js?v=150",
  "/pro.js?v=150",
  "/personal-map.js?v=150",
  "/splitwise.js?v=150",
  "/journey.js?v=150",
  "/mobile-export.js?v=150",
  "/notifications.js?v=150",
  "/card-presentation.js?v=150",
  "/mobile-shell.js?v=150",
  "/doc-editor.js?v=150",
  "/event-hovercard.js?v=150",
  "/pm.css?v=150",
  "/pm-hub.js?v=150",
  "/bizagi-core.js?v=150",
  "/bizagi-pro.js?v=150",
  "/bizagi-pro.css?v=150",
  "/pm-hub-filters.js?v=150",
  "/desktop-sidebar.js?v=150",
  "/desktop-sidebar.css?v=150",
  "/board-columns.js?v=150",
  "/board-columns.css?v=150",
  "/billing.js?v=150",
  "/billing.css?v=150",
  "/whatsapp.css?v=150",
  "/nova.css?v=150",
  "/nova.js?v=150",
  "/whatsapp-copilot.js?v=150",
  "/gcal-auto.js?v=150",
  "/storage-meter.js?v=150",
  "/billing-admin.js?v=150",
  "/brand-admin.js?v=150",
  "/landing-pricing.js?v=150",
  "/pm-deps.js?v=150",
  "/pm-templates.js?v=150",
  "/pm-capacity.js?v=150",
  "/pm-myday.js?v=150",
  "/pm-automations.js?v=150",
  "/pm-ai.js?v=150",
  "/pm-raid.js?v=150",
  "/pm-trash.js?v=150",
  "/admin-profile-edit.js?v=150",
  "/app.js?v=150",
  "/manifest.webmanifest?v=150",
  "/icons/icon-192.png?v=150",
  "/icons/icon-512.png?v=150",
  "/icons/icon.svg?v=150"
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
