/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v117";
const DATA_CACHE = "my-plan-data-v117";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=117",
  "/qt-planning.css?v=117",
  "/report-studio.css?v=117",
  "/sobre.css?v=117",
  "/sobre.js?v=117",
  "/i18n.js?v=117",
  "/locales/pt-BR.json?v=117",
  "/locales/en-US.json?v=117",
  "/locales/es.json?v=117",
  "/locales/fr.json?v=117",
  "/locales/it.json?v=117",
  "/locales/de.json?v=117",
  "/locales/zh-CN.json?v=117",
  "/portal-layer.js?v=117",
  "/shared-utils.js?v=117",
  "/user-identity-resolver.js?v=117",
  "/user-associations-ui.js?v=117",
  "/travel-engine.js?v=117",
  "/qt-planning-engine.js?v=117",
  "/qt-planning-export.js?v=117",
  "/qt-planning-f39.js?v=117",
  "/report-studio.js?v=117",
  "/vehicles.js?v=117",
  "/countries.js?v=117",
  "/data.js?v=117",
  "/maps.js?v=117",
  "/calendar.js?v=117",
  "/drive.js?v=117",
  "/report.js?v=117",
  "/api.js?v=117",
  "/minutes.js?v=117",
  "/pro-annual.js?v=117",
  "/checklists.js?v=117",
  "/pro-bi.js?v=117",
  "/actions-log.js?v=117",
  "/card-relations.js?v=117",
  "/user-admin.js?v=117",
  "/pro.js?v=117",
  "/personal-map.js?v=117",
  "/splitwise.js?v=117",
  "/journey.js?v=117",
  "/mobile-export.js?v=117",
  "/notifications.js?v=117",
  "/card-presentation.js?v=117",
  "/mobile-shell.js?v=117",
  "/doc-editor.js?v=117",
  "/event-hovercard.js?v=117",
  "/pm.css?v=117",
  "/pm-hub.js?v=117",
  "/bizagi-core.js?v=117",
  "/bizagi-pro.js?v=117",
  "/bizagi-pro.css?v=117",
  "/pm-hub-filters.js?v=117",
  "/desktop-sidebar.js?v=117",
  "/desktop-sidebar.css?v=117",
  "/pm-deps.js?v=117",
  "/pm-templates.js?v=117",
  "/pm-capacity.js?v=117",
  "/pm-myday.js?v=117",
  "/pm-automations.js?v=117",
  "/pm-ai.js?v=117",
  "/pm-raid.js?v=117",
  "/pm-trash.js?v=117",
  "/app.js?v=117",
  "/manifest.webmanifest?v=117",
  "/icons/icon-192.png?v=117",
  "/icons/icon-512.png?v=117",
  "/icons/icon.svg?v=117"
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
