/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v135";
const DATA_CACHE = "my-plan-data-v135";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=135",
  "/qt-planning.css?v=135",
  "/report-studio.css?v=135",
  "/sobre.css?v=135",
  "/sobre.js?v=135",
  "/i18n.js?v=135",
  "/locales/pt-BR.json?v=135",
  "/locales/en-US.json?v=135",
  "/locales/es.json?v=135",
  "/locales/fr.json?v=135",
  "/locales/it.json?v=135",
  "/locales/de.json?v=135",
  "/locales/zh-CN.json?v=135",
  "/portal-layer.js?v=135",
  "/shared-utils.js?v=135",
  "/user-identity-resolver.js?v=135",
  "/user-associations-ui.js?v=135",
  "/travel-engine.js?v=135",
  "/qt-planning-engine.js?v=135",
  "/qt-planning-export.js?v=135",
  "/qt-planning-f39.js?v=135",
  "/report-studio.js?v=135",
  "/vehicles.js?v=135",
  "/countries.js?v=135",
  "/data.js?v=135",
  "/maps.js?v=135",
  "/calendar.js?v=135",
  "/drive.js?v=135",
  "/report.js?v=135",
  "/report-sections.js?v=135",
  "/api.js?v=135",
  "/minutes.js?v=135",
  "/pro-annual.js?v=135",
  "/checklists.js?v=135",
  "/pro-bi.js?v=135",
  "/actions-log.js?v=135",
  "/card-relations.js?v=135",
  "/user-admin.js?v=135",
  "/pro.js?v=135",
  "/personal-map.js?v=135",
  "/splitwise.js?v=135",
  "/journey.js?v=135",
  "/mobile-export.js?v=135",
  "/notifications.js?v=135",
  "/card-presentation.js?v=135",
  "/mobile-shell.js?v=135",
  "/doc-editor.js?v=135",
  "/event-hovercard.js?v=135",
  "/pm.css?v=135",
  "/pm-hub.js?v=135",
  "/bizagi-core.js?v=135",
  "/bizagi-pro.js?v=135",
  "/bizagi-pro.css?v=135",
  "/pm-hub-filters.js?v=135",
  "/desktop-sidebar.js?v=135",
  "/desktop-sidebar.css?v=135",
  "/board-columns.js?v=135",
  "/board-columns.css?v=135",
  "/billing.js?v=135",
  "/billing.css?v=135",
  "/whatsapp.css?v=135",
  "/whatsapp-copilot.js?v=135",
  "/storage-meter.js?v=135",
  "/billing-admin.js?v=135",
  "/landing-pricing.js?v=135",
  "/pm-deps.js?v=135",
  "/pm-templates.js?v=135",
  "/pm-capacity.js?v=135",
  "/pm-myday.js?v=135",
  "/pm-automations.js?v=135",
  "/pm-ai.js?v=135",
  "/pm-raid.js?v=135",
  "/pm-trash.js?v=135",
  "/app.js?v=135",
  "/manifest.webmanifest?v=135",
  "/icons/icon-192.png?v=135",
  "/icons/icon-512.png?v=135",
  "/icons/icon.svg?v=135"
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
