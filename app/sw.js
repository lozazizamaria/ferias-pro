/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v102";
const DATA_CACHE = "my-plan-data-v102";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=102",
  "/qt-planning.css?v=102",
  "/sobre.css?v=102",
  "/sobre.js?v=102",
  "/i18n.js?v=102",
  "/locales/pt-BR.json?v=102",
  "/locales/en-US.json?v=102",
  "/locales/es.json?v=102",
  "/locales/fr.json?v=102",
  "/locales/it.json?v=102",
  "/locales/de.json?v=102",
  "/locales/zh-CN.json?v=102",
  "/shared-utils.js?v=102",
  "/user-identity-resolver.js?v=102",
  "/user-associations-ui.js?v=102",
  "/travel-engine.js?v=102",
  "/qt-planning-engine.js?v=102",
  "/qt-planning-export.js?v=102",
  "/qt-planning-f39.js?v=102",
  "/vehicles.js?v=102",
  "/countries.js?v=102",
  "/data.js?v=102",
  "/maps.js?v=102",
  "/calendar.js?v=102",
  "/drive.js?v=102",
  "/report.js?v=102",
  "/api.js?v=102",
  "/minutes.js?v=102",
  "/pro-annual.js?v=102",
  "/checklists.js?v=102",
  "/pro-bi.js?v=102",
  "/actions-log.js?v=102",
  "/card-relations.js?v=102",
  "/user-admin.js?v=102",
  "/pro.js?v=102",
  "/personal-map.js?v=102",
  "/splitwise.js?v=102",
  "/journey.js?v=102",
  "/mobile-export.js?v=102",
  "/notifications.js?v=102",
  "/card-presentation.js?v=102",
  "/mobile-shell.js?v=102",
  "/doc-editor.js?v=102",
  "/pm.css?v=102",
  "/pm-hub.js?v=102",
  "/pm-deps.js?v=102",
  "/pm-templates.js?v=102",
  "/pm-capacity.js?v=102",
  "/pm-myday.js?v=102",
  "/app.js?v=102",
  "/manifest.webmanifest?v=102",
  "/icons/icon-192.png?v=102",
  "/icons/icon-512.png?v=102",
  "/icons/icon.svg?v=102"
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
