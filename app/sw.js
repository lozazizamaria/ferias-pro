/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v113";
const DATA_CACHE = "my-plan-data-v113";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=113",
  "/qt-planning.css?v=113",
  "/report-studio.css?v=113",
  "/sobre.css?v=113",
  "/sobre.js?v=113",
  "/i18n.js?v=113",
  "/locales/pt-BR.json?v=113",
  "/locales/en-US.json?v=113",
  "/locales/es.json?v=113",
  "/locales/fr.json?v=113",
  "/locales/it.json?v=113",
  "/locales/de.json?v=113",
  "/locales/zh-CN.json?v=113",
  "/portal-layer.js?v=113",
  "/shared-utils.js?v=113",
  "/user-identity-resolver.js?v=113",
  "/user-associations-ui.js?v=113",
  "/travel-engine.js?v=113",
  "/qt-planning-engine.js?v=113",
  "/qt-planning-export.js?v=113",
  "/qt-planning-f39.js?v=113",
  "/report-studio.js?v=113",
  "/vehicles.js?v=113",
  "/countries.js?v=113",
  "/data.js?v=113",
  "/maps.js?v=113",
  "/calendar.js?v=113",
  "/drive.js?v=113",
  "/report.js?v=113",
  "/api.js?v=113",
  "/minutes.js?v=113",
  "/pro-annual.js?v=113",
  "/checklists.js?v=113",
  "/pro-bi.js?v=113",
  "/actions-log.js?v=113",
  "/card-relations.js?v=113",
  "/user-admin.js?v=113",
  "/pro.js?v=113",
  "/personal-map.js?v=113",
  "/splitwise.js?v=113",
  "/journey.js?v=113",
  "/mobile-export.js?v=113",
  "/notifications.js?v=113",
  "/card-presentation.js?v=113",
  "/mobile-shell.js?v=113",
  "/doc-editor.js?v=113",
  "/event-hovercard.js?v=113",
  "/pm.css?v=113",
  "/pm-hub.js?v=113",
  "/pm-hub-filters.js?v=113",
  "/pm-deps.js?v=113",
  "/pm-templates.js?v=113",
  "/pm-capacity.js?v=113",
  "/pm-myday.js?v=113",
  "/pm-automations.js?v=113",
  "/pm-ai.js?v=113",
  "/pm-raid.js?v=113",
  "/pm-trash.js?v=113",
  "/app.js?v=113",
  "/manifest.webmanifest?v=113",
  "/icons/icon-192.png?v=113",
  "/icons/icon-512.png?v=113",
  "/icons/icon.svg?v=113"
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
