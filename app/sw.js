/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v134";
const DATA_CACHE = "my-plan-data-v134";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=134",
  "/qt-planning.css?v=134",
  "/report-studio.css?v=134",
  "/sobre.css?v=134",
  "/sobre.js?v=134",
  "/i18n.js?v=134",
  "/locales/pt-BR.json?v=134",
  "/locales/en-US.json?v=134",
  "/locales/es.json?v=134",
  "/locales/fr.json?v=134",
  "/locales/it.json?v=134",
  "/locales/de.json?v=134",
  "/locales/zh-CN.json?v=134",
  "/portal-layer.js?v=134",
  "/shared-utils.js?v=134",
  "/user-identity-resolver.js?v=134",
  "/user-associations-ui.js?v=134",
  "/travel-engine.js?v=134",
  "/qt-planning-engine.js?v=134",
  "/qt-planning-export.js?v=134",
  "/qt-planning-f39.js?v=134",
  "/report-studio.js?v=134",
  "/vehicles.js?v=134",
  "/countries.js?v=134",
  "/data.js?v=134",
  "/maps.js?v=134",
  "/calendar.js?v=134",
  "/drive.js?v=134",
  "/report.js?v=134",
  "/report-sections.js?v=134",
  "/api.js?v=134",
  "/minutes.js?v=134",
  "/pro-annual.js?v=134",
  "/checklists.js?v=134",
  "/pro-bi.js?v=134",
  "/actions-log.js?v=134",
  "/card-relations.js?v=134",
  "/user-admin.js?v=134",
  "/pro.js?v=134",
  "/personal-map.js?v=134",
  "/splitwise.js?v=134",
  "/journey.js?v=134",
  "/mobile-export.js?v=134",
  "/notifications.js?v=134",
  "/card-presentation.js?v=134",
  "/mobile-shell.js?v=134",
  "/doc-editor.js?v=134",
  "/event-hovercard.js?v=134",
  "/pm.css?v=134",
  "/pm-hub.js?v=134",
  "/bizagi-core.js?v=134",
  "/bizagi-pro.js?v=134",
  "/bizagi-pro.css?v=134",
  "/pm-hub-filters.js?v=134",
  "/desktop-sidebar.js?v=134",
  "/desktop-sidebar.css?v=134",
  "/board-columns.js?v=134",
  "/board-columns.css?v=134",
  "/billing.js?v=134",
  "/billing.css?v=134",
  "/whatsapp.css?v=134",
  "/whatsapp-copilot.js?v=134",
  "/storage-meter.js?v=134",
  "/billing-admin.js?v=134",
  "/landing-pricing.js?v=134",
  "/pm-deps.js?v=134",
  "/pm-templates.js?v=134",
  "/pm-capacity.js?v=134",
  "/pm-myday.js?v=134",
  "/pm-automations.js?v=134",
  "/pm-ai.js?v=134",
  "/pm-raid.js?v=134",
  "/pm-trash.js?v=134",
  "/app.js?v=134",
  "/manifest.webmanifest?v=134",
  "/icons/icon-192.png?v=134",
  "/icons/icon-512.png?v=134",
  "/icons/icon.svg?v=134"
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
