/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v101";
const DATA_CACHE = "my-plan-data-v101";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=101",
  "/qt-planning.css?v=101",
  "/sobre.css?v=101",
  "/sobre.js?v=101",
  "/i18n.js?v=101",
  "/locales/pt-BR.json?v=101",
  "/locales/en-US.json?v=101",
  "/locales/es.json?v=101",
  "/locales/fr.json?v=101",
  "/locales/it.json?v=101",
  "/locales/de.json?v=101",
  "/locales/zh-CN.json?v=101",
  "/shared-utils.js?v=101",
  "/user-identity-resolver.js?v=101",
  "/user-associations-ui.js?v=101",
  "/travel-engine.js?v=101",
  "/qt-planning-engine.js?v=101",
  "/qt-planning-export.js?v=101",
  "/qt-planning-f39.js?v=101",
  "/vehicles.js?v=101",
  "/countries.js?v=101",
  "/data.js?v=101",
  "/maps.js?v=101",
  "/calendar.js?v=101",
  "/drive.js?v=101",
  "/report.js?v=101",
  "/api.js?v=101",
  "/minutes.js?v=101",
  "/pro-annual.js?v=101",
  "/checklists.js?v=101",
  "/pro-bi.js?v=101",
  "/actions-log.js?v=101",
  "/card-relations.js?v=101",
  "/user-admin.js?v=101",
  "/pro.js?v=101",
  "/personal-map.js?v=101",
  "/splitwise.js?v=101",
  "/journey.js?v=101",
  "/mobile-export.js?v=101",
  "/notifications.js?v=101",
  "/card-presentation.js?v=101",
  "/mobile-shell.js?v=101",
  "/doc-editor.js?v=101",
  "/app.js?v=101",
  "/manifest.webmanifest?v=101",
  "/icons/icon-192.png?v=101",
  "/icons/icon-512.png?v=101",
  "/icons/icon.svg?v=101"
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
