/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v132";
const DATA_CACHE = "my-plan-data-v132";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=132",
  "/qt-planning.css?v=132",
  "/report-studio.css?v=132",
  "/sobre.css?v=132",
  "/sobre.js?v=132",
  "/i18n.js?v=132",
  "/locales/pt-BR.json?v=132",
  "/locales/en-US.json?v=132",
  "/locales/es.json?v=132",
  "/locales/fr.json?v=132",
  "/locales/it.json?v=132",
  "/locales/de.json?v=132",
  "/locales/zh-CN.json?v=132",
  "/portal-layer.js?v=132",
  "/shared-utils.js?v=132",
  "/user-identity-resolver.js?v=132",
  "/user-associations-ui.js?v=132",
  "/travel-engine.js?v=132",
  "/qt-planning-engine.js?v=132",
  "/qt-planning-export.js?v=132",
  "/qt-planning-f39.js?v=132",
  "/report-studio.js?v=132",
  "/vehicles.js?v=132",
  "/countries.js?v=132",
  "/data.js?v=132",
  "/maps.js?v=132",
  "/calendar.js?v=132",
  "/drive.js?v=132",
  "/report.js?v=132",
  "/report-sections.js?v=132",
  "/api.js?v=132",
  "/minutes.js?v=132",
  "/pro-annual.js?v=132",
  "/checklists.js?v=132",
  "/pro-bi.js?v=132",
  "/actions-log.js?v=132",
  "/card-relations.js?v=132",
  "/user-admin.js?v=132",
  "/pro.js?v=132",
  "/personal-map.js?v=132",
  "/splitwise.js?v=132",
  "/journey.js?v=132",
  "/mobile-export.js?v=132",
  "/notifications.js?v=132",
  "/card-presentation.js?v=132",
  "/mobile-shell.js?v=132",
  "/doc-editor.js?v=132",
  "/event-hovercard.js?v=132",
  "/pm.css?v=132",
  "/pm-hub.js?v=132",
  "/bizagi-core.js?v=132",
  "/bizagi-pro.js?v=132",
  "/bizagi-pro.css?v=132",
  "/pm-hub-filters.js?v=132",
  "/desktop-sidebar.js?v=132",
  "/desktop-sidebar.css?v=132",
  "/board-columns.js?v=132",
  "/board-columns.css?v=132",
  "/billing.js?v=132",
  "/billing.css?v=132",
  "/whatsapp.css?v=132",
  "/whatsapp-copilot.js?v=132",
  "/storage-meter.js?v=132",
  "/billing-admin.js?v=132",
  "/landing-pricing.js?v=132",
  "/pm-deps.js?v=132",
  "/pm-templates.js?v=132",
  "/pm-capacity.js?v=132",
  "/pm-myday.js?v=132",
  "/pm-automations.js?v=132",
  "/pm-ai.js?v=132",
  "/pm-raid.js?v=132",
  "/pm-trash.js?v=132",
  "/app.js?v=132",
  "/manifest.webmanifest?v=132",
  "/icons/icon-192.png?v=132",
  "/icons/icon-512.png?v=132",
  "/icons/icon.svg?v=132"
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
