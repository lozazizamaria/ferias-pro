/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v115";
const DATA_CACHE = "my-plan-data-v115";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=115",
  "/qt-planning.css?v=115",
  "/report-studio.css?v=115",
  "/sobre.css?v=115",
  "/sobre.js?v=115",
  "/i18n.js?v=115",
  "/locales/pt-BR.json?v=115",
  "/locales/en-US.json?v=115",
  "/locales/es.json?v=115",
  "/locales/fr.json?v=115",
  "/locales/it.json?v=115",
  "/locales/de.json?v=115",
  "/locales/zh-CN.json?v=115",
  "/portal-layer.js?v=115",
  "/shared-utils.js?v=115",
  "/user-identity-resolver.js?v=115",
  "/user-associations-ui.js?v=115",
  "/travel-engine.js?v=115",
  "/qt-planning-engine.js?v=115",
  "/qt-planning-export.js?v=115",
  "/qt-planning-f39.js?v=115",
  "/report-studio.js?v=115",
  "/vehicles.js?v=115",
  "/countries.js?v=115",
  "/data.js?v=115",
  "/maps.js?v=115",
  "/calendar.js?v=115",
  "/drive.js?v=115",
  "/report.js?v=115",
  "/api.js?v=115",
  "/minutes.js?v=115",
  "/pro-annual.js?v=115",
  "/checklists.js?v=115",
  "/pro-bi.js?v=115",
  "/actions-log.js?v=115",
  "/card-relations.js?v=115",
  "/user-admin.js?v=115",
  "/pro.js?v=115",
  "/personal-map.js?v=115",
  "/splitwise.js?v=115",
  "/journey.js?v=115",
  "/mobile-export.js?v=115",
  "/notifications.js?v=115",
  "/card-presentation.js?v=115",
  "/mobile-shell.js?v=115",
  "/doc-editor.js?v=115",
  "/event-hovercard.js?v=115",
  "/pm.css?v=115",
  "/pm-hub.js?v=115",
  "/pm-hub-filters.js?v=115",
  "/pm-deps.js?v=115",
  "/pm-templates.js?v=115",
  "/pm-capacity.js?v=115",
  "/pm-myday.js?v=115",
  "/pm-automations.js?v=115",
  "/pm-ai.js?v=115",
  "/pm-raid.js?v=115",
  "/pm-trash.js?v=115",
  "/app.js?v=115",
  "/manifest.webmanifest?v=115",
  "/icons/icon-192.png?v=115",
  "/icons/icon-512.png?v=115",
  "/icons/icon.svg?v=115"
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
