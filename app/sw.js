/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v116";
const DATA_CACHE = "my-plan-data-v116";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=116",
  "/qt-planning.css?v=116",
  "/report-studio.css?v=116",
  "/sobre.css?v=116",
  "/sobre.js?v=116",
  "/i18n.js?v=116",
  "/locales/pt-BR.json?v=116",
  "/locales/en-US.json?v=116",
  "/locales/es.json?v=116",
  "/locales/fr.json?v=116",
  "/locales/it.json?v=116",
  "/locales/de.json?v=116",
  "/locales/zh-CN.json?v=116",
  "/portal-layer.js?v=116",
  "/shared-utils.js?v=116",
  "/user-identity-resolver.js?v=116",
  "/user-associations-ui.js?v=116",
  "/travel-engine.js?v=116",
  "/qt-planning-engine.js?v=116",
  "/qt-planning-export.js?v=116",
  "/qt-planning-f39.js?v=116",
  "/report-studio.js?v=116",
  "/vehicles.js?v=116",
  "/countries.js?v=116",
  "/data.js?v=116",
  "/maps.js?v=116",
  "/calendar.js?v=116",
  "/drive.js?v=116",
  "/report.js?v=116",
  "/api.js?v=116",
  "/minutes.js?v=116",
  "/pro-annual.js?v=116",
  "/checklists.js?v=116",
  "/pro-bi.js?v=116",
  "/actions-log.js?v=116",
  "/card-relations.js?v=116",
  "/user-admin.js?v=116",
  "/pro.js?v=116",
  "/personal-map.js?v=116",
  "/splitwise.js?v=116",
  "/journey.js?v=116",
  "/mobile-export.js?v=116",
  "/notifications.js?v=116",
  "/card-presentation.js?v=116",
  "/mobile-shell.js?v=116",
  "/doc-editor.js?v=116",
  "/event-hovercard.js?v=116",
  "/pm.css?v=116",
  "/pm-hub.js?v=116",
  "/bizagi-core.js?v=116",
  "/bizagi-pro.js?v=116",
  "/bizagi-pro.css?v=116",
  "/pm-hub-filters.js?v=116",
  "/pm-deps.js?v=116",
  "/pm-templates.js?v=116",
  "/pm-capacity.js?v=116",
  "/pm-myday.js?v=116",
  "/pm-automations.js?v=116",
  "/pm-ai.js?v=116",
  "/pm-raid.js?v=116",
  "/pm-trash.js?v=116",
  "/app.js?v=116",
  "/manifest.webmanifest?v=116",
  "/icons/icon-192.png?v=116",
  "/icons/icon-512.png?v=116",
  "/icons/icon.svg?v=116"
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
