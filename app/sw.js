/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v104";
const DATA_CACHE = "my-plan-data-v104";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=104",
  "/qt-planning.css?v=104",
  "/sobre.css?v=104",
  "/sobre.js?v=104",
  "/i18n.js?v=104",
  "/locales/pt-BR.json?v=104",
  "/locales/en-US.json?v=104",
  "/locales/es.json?v=104",
  "/locales/fr.json?v=104",
  "/locales/it.json?v=104",
  "/locales/de.json?v=104",
  "/locales/zh-CN.json?v=104",
  "/shared-utils.js?v=104",
  "/user-identity-resolver.js?v=104",
  "/user-associations-ui.js?v=104",
  "/travel-engine.js?v=104",
  "/qt-planning-engine.js?v=104",
  "/qt-planning-export.js?v=104",
  "/qt-planning-f39.js?v=104",
  "/vehicles.js?v=104",
  "/countries.js?v=104",
  "/data.js?v=104",
  "/maps.js?v=104",
  "/calendar.js?v=104",
  "/drive.js?v=104",
  "/report.js?v=104",
  "/api.js?v=104",
  "/minutes.js?v=104",
  "/pro-annual.js?v=104",
  "/checklists.js?v=104",
  "/pro-bi.js?v=104",
  "/actions-log.js?v=104",
  "/card-relations.js?v=104",
  "/user-admin.js?v=104",
  "/pro.js?v=104",
  "/personal-map.js?v=104",
  "/splitwise.js?v=104",
  "/journey.js?v=104",
  "/mobile-export.js?v=104",
  "/notifications.js?v=104",
  "/card-presentation.js?v=104",
  "/mobile-shell.js?v=104",
  "/doc-editor.js?v=104",
  "/pm.css?v=104",
  "/pm-hub.js?v=104",
  "/pm-deps.js?v=104",
  "/pm-templates.js?v=104",
  "/pm-capacity.js?v=104",
  "/pm-myday.js?v=104",
  "/pm-automations.js?v=104",
  "/pm-ai.js?v=104",
  "/pm-raid.js?v=104",
  "/pm-trash.js?v=104",
  "/app.js?v=104",
  "/manifest.webmanifest?v=104",
  "/icons/icon-192.png?v=104",
  "/icons/icon-512.png?v=104",
  "/icons/icon.svg?v=104"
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
