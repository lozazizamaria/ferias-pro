/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v108";
const DATA_CACHE = "my-plan-data-v108";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=108",
  "/qt-planning.css?v=108",
  "/report-studio.css?v=108",
  "/sobre.css?v=108",
  "/sobre.js?v=108",
  "/i18n.js?v=108",
  "/locales/pt-BR.json?v=108",
  "/locales/en-US.json?v=108",
  "/locales/es.json?v=108",
  "/locales/fr.json?v=108",
  "/locales/it.json?v=108",
  "/locales/de.json?v=108",
  "/locales/zh-CN.json?v=108",
  "/portal-layer.js?v=108",
  "/shared-utils.js?v=108",
  "/user-identity-resolver.js?v=108",
  "/user-associations-ui.js?v=108",
  "/travel-engine.js?v=108",
  "/qt-planning-engine.js?v=108",
  "/qt-planning-export.js?v=108",
  "/qt-planning-f39.js?v=108",
  "/report-studio.js?v=108",
  "/vehicles.js?v=108",
  "/countries.js?v=108",
  "/data.js?v=108",
  "/maps.js?v=108",
  "/calendar.js?v=108",
  "/drive.js?v=108",
  "/report.js?v=108",
  "/api.js?v=108",
  "/minutes.js?v=108",
  "/pro-annual.js?v=108",
  "/checklists.js?v=108",
  "/pro-bi.js?v=108",
  "/actions-log.js?v=108",
  "/card-relations.js?v=108",
  "/user-admin.js?v=108",
  "/pro.js?v=108",
  "/personal-map.js?v=108",
  "/splitwise.js?v=108",
  "/journey.js?v=108",
  "/mobile-export.js?v=108",
  "/notifications.js?v=108",
  "/card-presentation.js?v=108",
  "/mobile-shell.js?v=108",
  "/doc-editor.js?v=108",
  "/pm.css?v=108",
  "/pm-hub.js?v=108",
  "/pm-hub-filters.js?v=108",
  "/pm-deps.js?v=108",
  "/pm-templates.js?v=108",
  "/pm-capacity.js?v=108",
  "/pm-myday.js?v=108",
  "/pm-automations.js?v=108",
  "/pm-ai.js?v=108",
  "/pm-raid.js?v=108",
  "/pm-trash.js?v=108",
  "/app.js?v=108",
  "/manifest.webmanifest?v=108",
  "/icons/icon-192.png?v=108",
  "/icons/icon-512.png?v=108",
  "/icons/icon.svg?v=108"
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
