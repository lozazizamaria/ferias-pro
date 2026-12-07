/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v107";
const DATA_CACHE = "my-plan-data-v107";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=107",
  "/qt-planning.css?v=107",
  "/report-studio.css?v=107",
  "/sobre.css?v=107",
  "/sobre.js?v=107",
  "/i18n.js?v=107",
  "/locales/pt-BR.json?v=107",
  "/locales/en-US.json?v=107",
  "/locales/es.json?v=107",
  "/locales/fr.json?v=107",
  "/locales/it.json?v=107",
  "/locales/de.json?v=107",
  "/locales/zh-CN.json?v=107",
  "/portal-layer.js?v=107",
  "/shared-utils.js?v=107",
  "/user-identity-resolver.js?v=107",
  "/user-associations-ui.js?v=107",
  "/travel-engine.js?v=107",
  "/qt-planning-engine.js?v=107",
  "/qt-planning-export.js?v=107",
  "/qt-planning-f39.js?v=107",
  "/report-studio.js?v=107",
  "/vehicles.js?v=107",
  "/countries.js?v=107",
  "/data.js?v=107",
  "/maps.js?v=107",
  "/calendar.js?v=107",
  "/drive.js?v=107",
  "/report.js?v=107",
  "/api.js?v=107",
  "/minutes.js?v=107",
  "/pro-annual.js?v=107",
  "/checklists.js?v=107",
  "/pro-bi.js?v=107",
  "/actions-log.js?v=107",
  "/card-relations.js?v=107",
  "/user-admin.js?v=107",
  "/pro.js?v=107",
  "/personal-map.js?v=107",
  "/splitwise.js?v=107",
  "/journey.js?v=107",
  "/mobile-export.js?v=107",
  "/notifications.js?v=107",
  "/card-presentation.js?v=107",
  "/mobile-shell.js?v=107",
  "/doc-editor.js?v=107",
  "/pm.css?v=107",
  "/pm-hub.js?v=107",
  "/pm-hub-filters.js?v=107",
  "/pm-deps.js?v=107",
  "/pm-templates.js?v=107",
  "/pm-capacity.js?v=107",
  "/pm-myday.js?v=107",
  "/pm-automations.js?v=107",
  "/pm-ai.js?v=107",
  "/pm-raid.js?v=107",
  "/pm-trash.js?v=107",
  "/app.js?v=107",
  "/manifest.webmanifest?v=107",
  "/icons/icon-192.png?v=107",
  "/icons/icon-512.png?v=107",
  "/icons/icon.svg?v=107"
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
