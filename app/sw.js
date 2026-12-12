/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v125";
const DATA_CACHE = "my-plan-data-v125";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=125",
  "/qt-planning.css?v=125",
  "/report-studio.css?v=125",
  "/sobre.css?v=125",
  "/sobre.js?v=125",
  "/i18n.js?v=125",
  "/locales/pt-BR.json?v=125",
  "/locales/en-US.json?v=125",
  "/locales/es.json?v=125",
  "/locales/fr.json?v=125",
  "/locales/it.json?v=125",
  "/locales/de.json?v=125",
  "/locales/zh-CN.json?v=125",
  "/portal-layer.js?v=125",
  "/shared-utils.js?v=125",
  "/user-identity-resolver.js?v=125",
  "/user-associations-ui.js?v=125",
  "/travel-engine.js?v=125",
  "/qt-planning-engine.js?v=125",
  "/qt-planning-export.js?v=125",
  "/qt-planning-f39.js?v=125",
  "/report-studio.js?v=125",
  "/vehicles.js?v=125",
  "/countries.js?v=125",
  "/data.js?v=125",
  "/maps.js?v=125",
  "/calendar.js?v=125",
  "/drive.js?v=125",
  "/report.js?v=125",
  "/report-sections.js?v=125",
  "/api.js?v=125",
  "/minutes.js?v=125",
  "/pro-annual.js?v=125",
  "/checklists.js?v=125",
  "/pro-bi.js?v=125",
  "/actions-log.js?v=125",
  "/card-relations.js?v=125",
  "/user-admin.js?v=125",
  "/pro.js?v=125",
  "/personal-map.js?v=125",
  "/splitwise.js?v=125",
  "/journey.js?v=125",
  "/mobile-export.js?v=125",
  "/notifications.js?v=125",
  "/card-presentation.js?v=125",
  "/mobile-shell.js?v=125",
  "/doc-editor.js?v=125",
  "/event-hovercard.js?v=125",
  "/pm.css?v=125",
  "/pm-hub.js?v=125",
  "/bizagi-core.js?v=125",
  "/bizagi-pro.js?v=125",
  "/bizagi-pro.css?v=125",
  "/pm-hub-filters.js?v=125",
  "/desktop-sidebar.js?v=125",
  "/desktop-sidebar.css?v=125",
  "/board-columns.js?v=125",
  "/board-columns.css?v=125",
  "/billing.js?v=125",
  "/billing.css?v=125",
  "/billing-admin.js?v=125",
  "/landing-pricing.js?v=125",
  "/pm-deps.js?v=125",
  "/pm-templates.js?v=125",
  "/pm-capacity.js?v=125",
  "/pm-myday.js?v=125",
  "/pm-automations.js?v=125",
  "/pm-ai.js?v=125",
  "/pm-raid.js?v=125",
  "/pm-trash.js?v=125",
  "/app.js?v=125",
  "/manifest.webmanifest?v=125",
  "/icons/icon-192.png?v=125",
  "/icons/icon-512.png?v=125",
  "/icons/icon.svg?v=125"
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
