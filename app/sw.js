/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v151";
const DATA_CACHE = "my-plan-data-v151";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=151",
  "/qt-planning.css?v=151",
  "/report-studio.css?v=151",
  "/sobre.css?v=151",
  "/sobre.js?v=151",
  "/i18n.js?v=151",
  "/save-feedback.js?v=151",
  "/locales/pt-BR.json?v=151",
  "/locales/en-US.json?v=151",
  "/locales/es.json?v=151",
  "/locales/fr.json?v=151",
  "/locales/it.json?v=151",
  "/locales/de.json?v=151",
  "/locales/zh-CN.json?v=151",
  "/portal-layer.js?v=151",
  "/shared-utils.js?v=151",
  "/user-identity-resolver.js?v=151",
  "/user-associations-ui.js?v=151",
  "/travel-engine.js?v=151",
  "/qt-planning-engine.js?v=151",
  "/qt-planning-export.js?v=151",
  "/qt-planning-f39.js?v=151",
  "/report-studio.js?v=151",
  "/vehicles.js?v=151",
  "/countries.js?v=151",
  "/data.js?v=151",
  "/maps.js?v=151",
  "/calendar.js?v=151",
  "/drive.js?v=151",
  "/report.js?v=151",
  "/report-sections.js?v=151",
  "/api.js?v=151",
  "/minutes.js?v=151",
  "/pro-annual.js?v=151",
  "/checklists.js?v=151",
  "/pro-bi.js?v=151",
  "/actions-log.js?v=151",
  "/card-relations.js?v=151",
  "/user-admin.js?v=151",
  "/pro.js?v=151",
  "/personal-map.js?v=151",
  "/splitwise.js?v=151",
  "/journey.js?v=151",
  "/mobile-export.js?v=151",
  "/notifications.js?v=151",
  "/card-presentation.js?v=151",
  "/mobile-shell.js?v=151",
  "/doc-editor.js?v=151",
  "/event-hovercard.js?v=151",
  "/pm.css?v=151",
  "/pm-hub.js?v=151",
  "/bizagi-core.js?v=151",
  "/bizagi-pro.js?v=151",
  "/bizagi-pro.css?v=151",
  "/pm-hub-filters.js?v=151",
  "/desktop-sidebar.js?v=151",
  "/desktop-sidebar.css?v=151",
  "/board-columns.js?v=151",
  "/board-columns.css?v=151",
  "/billing.js?v=151",
  "/billing.css?v=151",
  "/whatsapp.css?v=151",
  "/nova.css?v=151",
  "/nova.js?v=151",
  "/whatsapp-copilot.js?v=151",
  "/gcal-auto.js?v=151",
  "/storage-meter.js?v=151",
  "/billing-admin.js?v=151",
  "/brand-admin.js?v=151",
  "/landing-pricing.js?v=151",
  "/pm-deps.js?v=151",
  "/pm-templates.js?v=151",
  "/pm-capacity.js?v=151",
  "/pm-myday.js?v=151",
  "/pm-automations.js?v=151",
  "/pm-ai.js?v=151",
  "/pm-raid.js?v=151",
  "/pm-trash.js?v=151",
  "/admin-profile-edit.js?v=151",
  "/app.js?v=151",
  "/manifest.webmanifest?v=151",
  "/icons/icon-192.png?v=151",
  "/icons/icon-512.png?v=151",
  "/icons/icon.svg?v=151"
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
