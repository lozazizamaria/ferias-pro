/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v103";
const DATA_CACHE = "my-plan-data-v103";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=103",
  "/qt-planning.css?v=103",
  "/sobre.css?v=103",
  "/sobre.js?v=103",
  "/i18n.js?v=103",
  "/locales/pt-BR.json?v=103",
  "/locales/en-US.json?v=103",
  "/locales/es.json?v=103",
  "/locales/fr.json?v=103",
  "/locales/it.json?v=103",
  "/locales/de.json?v=103",
  "/locales/zh-CN.json?v=103",
  "/shared-utils.js?v=103",
  "/user-identity-resolver.js?v=103",
  "/user-associations-ui.js?v=103",
  "/travel-engine.js?v=103",
  "/qt-planning-engine.js?v=103",
  "/qt-planning-export.js?v=103",
  "/qt-planning-f39.js?v=103",
  "/vehicles.js?v=103",
  "/countries.js?v=103",
  "/data.js?v=103",
  "/maps.js?v=103",
  "/calendar.js?v=103",
  "/drive.js?v=103",
  "/report.js?v=103",
  "/api.js?v=103",
  "/minutes.js?v=103",
  "/pro-annual.js?v=103",
  "/checklists.js?v=103",
  "/pro-bi.js?v=103",
  "/actions-log.js?v=103",
  "/card-relations.js?v=103",
  "/user-admin.js?v=103",
  "/pro.js?v=103",
  "/personal-map.js?v=103",
  "/splitwise.js?v=103",
  "/journey.js?v=103",
  "/mobile-export.js?v=103",
  "/notifications.js?v=103",
  "/card-presentation.js?v=103",
  "/mobile-shell.js?v=103",
  "/doc-editor.js?v=103",
  "/pm.css?v=103",
  "/pm-hub.js?v=103",
  "/pm-deps.js?v=103",
  "/pm-templates.js?v=103",
  "/pm-capacity.js?v=103",
  "/pm-myday.js?v=103",
  "/pm-automations.js?v=103",
  "/pm-ai.js?v=103",
  "/app.js?v=103",
  "/manifest.webmanifest?v=103",
  "/icons/icon-192.png?v=103",
  "/icons/icon-512.png?v=103",
  "/icons/icon.svg?v=103"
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
