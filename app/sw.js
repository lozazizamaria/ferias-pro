/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v109";
const DATA_CACHE = "my-plan-data-v109";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=109",
  "/qt-planning.css?v=109",
  "/report-studio.css?v=109",
  "/sobre.css?v=109",
  "/sobre.js?v=109",
  "/i18n.js?v=109",
  "/locales/pt-BR.json?v=109",
  "/locales/en-US.json?v=109",
  "/locales/es.json?v=109",
  "/locales/fr.json?v=109",
  "/locales/it.json?v=109",
  "/locales/de.json?v=109",
  "/locales/zh-CN.json?v=109",
  "/portal-layer.js?v=109",
  "/shared-utils.js?v=109",
  "/user-identity-resolver.js?v=109",
  "/user-associations-ui.js?v=109",
  "/travel-engine.js?v=109",
  "/qt-planning-engine.js?v=109",
  "/qt-planning-export.js?v=109",
  "/qt-planning-f39.js?v=109",
  "/report-studio.js?v=109",
  "/vehicles.js?v=109",
  "/countries.js?v=109",
  "/data.js?v=109",
  "/maps.js?v=109",
  "/calendar.js?v=109",
  "/drive.js?v=109",
  "/report.js?v=109",
  "/api.js?v=109",
  "/minutes.js?v=109",
  "/pro-annual.js?v=109",
  "/checklists.js?v=109",
  "/pro-bi.js?v=109",
  "/actions-log.js?v=109",
  "/card-relations.js?v=109",
  "/user-admin.js?v=109",
  "/pro.js?v=109",
  "/personal-map.js?v=109",
  "/splitwise.js?v=109",
  "/journey.js?v=109",
  "/mobile-export.js?v=109",
  "/notifications.js?v=109",
  "/card-presentation.js?v=109",
  "/mobile-shell.js?v=109",
  "/doc-editor.js?v=109",
  "/pm.css?v=109",
  "/pm-hub.js?v=109",
  "/pm-hub-filters.js?v=109",
  "/pm-deps.js?v=109",
  "/pm-templates.js?v=109",
  "/pm-capacity.js?v=109",
  "/pm-myday.js?v=109",
  "/pm-automations.js?v=109",
  "/pm-ai.js?v=109",
  "/pm-raid.js?v=109",
  "/pm-trash.js?v=109",
  "/app.js?v=109",
  "/manifest.webmanifest?v=109",
  "/icons/icon-192.png?v=109",
  "/icons/icon-512.png?v=109",
  "/icons/icon.svg?v=109"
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
