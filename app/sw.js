/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v110";
const DATA_CACHE = "my-plan-data-v110";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=110",
  "/qt-planning.css?v=110",
  "/report-studio.css?v=110",
  "/sobre.css?v=110",
  "/sobre.js?v=110",
  "/i18n.js?v=110",
  "/locales/pt-BR.json?v=110",
  "/locales/en-US.json?v=110",
  "/locales/es.json?v=110",
  "/locales/fr.json?v=110",
  "/locales/it.json?v=110",
  "/locales/de.json?v=110",
  "/locales/zh-CN.json?v=110",
  "/portal-layer.js?v=110",
  "/shared-utils.js?v=110",
  "/user-identity-resolver.js?v=110",
  "/user-associations-ui.js?v=110",
  "/travel-engine.js?v=110",
  "/qt-planning-engine.js?v=110",
  "/qt-planning-export.js?v=110",
  "/qt-planning-f39.js?v=110",
  "/report-studio.js?v=110",
  "/vehicles.js?v=110",
  "/countries.js?v=110",
  "/data.js?v=110",
  "/maps.js?v=110",
  "/calendar.js?v=110",
  "/drive.js?v=110",
  "/report.js?v=110",
  "/api.js?v=110",
  "/minutes.js?v=110",
  "/pro-annual.js?v=110",
  "/checklists.js?v=110",
  "/pro-bi.js?v=110",
  "/actions-log.js?v=110",
  "/card-relations.js?v=110",
  "/user-admin.js?v=110",
  "/pro.js?v=110",
  "/personal-map.js?v=110",
  "/splitwise.js?v=110",
  "/journey.js?v=110",
  "/mobile-export.js?v=110",
  "/notifications.js?v=110",
  "/card-presentation.js?v=110",
  "/mobile-shell.js?v=110",
  "/doc-editor.js?v=110",
  "/pm.css?v=110",
  "/pm-hub.js?v=110",
  "/pm-hub-filters.js?v=110",
  "/pm-deps.js?v=110",
  "/pm-templates.js?v=110",
  "/pm-capacity.js?v=110",
  "/pm-myday.js?v=110",
  "/pm-automations.js?v=110",
  "/pm-ai.js?v=110",
  "/pm-raid.js?v=110",
  "/pm-trash.js?v=110",
  "/app.js?v=110",
  "/manifest.webmanifest?v=110",
  "/icons/icon-192.png?v=110",
  "/icons/icon-512.png?v=110",
  "/icons/icon.svg?v=110"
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
