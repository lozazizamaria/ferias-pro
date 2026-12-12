/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v129";
const DATA_CACHE = "my-plan-data-v129";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=129",
  "/qt-planning.css?v=129",
  "/report-studio.css?v=129",
  "/sobre.css?v=129",
  "/sobre.js?v=129",
  "/i18n.js?v=129",
  "/locales/pt-BR.json?v=129",
  "/locales/en-US.json?v=129",
  "/locales/es.json?v=129",
  "/locales/fr.json?v=129",
  "/locales/it.json?v=129",
  "/locales/de.json?v=129",
  "/locales/zh-CN.json?v=129",
  "/portal-layer.js?v=129",
  "/shared-utils.js?v=129",
  "/user-identity-resolver.js?v=129",
  "/user-associations-ui.js?v=129",
  "/travel-engine.js?v=129",
  "/qt-planning-engine.js?v=129",
  "/qt-planning-export.js?v=129",
  "/qt-planning-f39.js?v=129",
  "/report-studio.js?v=129",
  "/vehicles.js?v=129",
  "/countries.js?v=129",
  "/data.js?v=129",
  "/maps.js?v=129",
  "/calendar.js?v=129",
  "/drive.js?v=129",
  "/report.js?v=129",
  "/report-sections.js?v=129",
  "/api.js?v=129",
  "/minutes.js?v=129",
  "/pro-annual.js?v=129",
  "/checklists.js?v=129",
  "/pro-bi.js?v=129",
  "/actions-log.js?v=129",
  "/card-relations.js?v=129",
  "/user-admin.js?v=129",
  "/pro.js?v=129",
  "/personal-map.js?v=129",
  "/splitwise.js?v=129",
  "/journey.js?v=129",
  "/mobile-export.js?v=129",
  "/notifications.js?v=129",
  "/card-presentation.js?v=129",
  "/mobile-shell.js?v=129",
  "/doc-editor.js?v=129",
  "/event-hovercard.js?v=129",
  "/pm.css?v=129",
  "/pm-hub.js?v=129",
  "/bizagi-core.js?v=129",
  "/bizagi-pro.js?v=129",
  "/bizagi-pro.css?v=129",
  "/pm-hub-filters.js?v=129",
  "/desktop-sidebar.js?v=129",
  "/desktop-sidebar.css?v=129",
  "/board-columns.js?v=129",
  "/board-columns.css?v=129",
  "/billing.js?v=129",
  "/billing.css?v=129",
  "/whatsapp.css?v=129",
  "/whatsapp-copilot.js?v=129",
  "/billing-admin.js?v=129",
  "/landing-pricing.js?v=129",
  "/pm-deps.js?v=129",
  "/pm-templates.js?v=129",
  "/pm-capacity.js?v=129",
  "/pm-myday.js?v=129",
  "/pm-automations.js?v=129",
  "/pm-ai.js?v=129",
  "/pm-raid.js?v=129",
  "/pm-trash.js?v=129",
  "/app.js?v=129",
  "/manifest.webmanifest?v=129",
  "/icons/icon-192.png?v=129",
  "/icons/icon-512.png?v=129",
  "/icons/icon.svg?v=129"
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
