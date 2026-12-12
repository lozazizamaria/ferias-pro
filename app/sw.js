/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v128";
const DATA_CACHE = "my-plan-data-v128";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=128",
  "/qt-planning.css?v=128",
  "/report-studio.css?v=128",
  "/sobre.css?v=128",
  "/sobre.js?v=128",
  "/i18n.js?v=128",
  "/locales/pt-BR.json?v=128",
  "/locales/en-US.json?v=128",
  "/locales/es.json?v=128",
  "/locales/fr.json?v=128",
  "/locales/it.json?v=128",
  "/locales/de.json?v=128",
  "/locales/zh-CN.json?v=128",
  "/portal-layer.js?v=128",
  "/shared-utils.js?v=128",
  "/user-identity-resolver.js?v=128",
  "/user-associations-ui.js?v=128",
  "/travel-engine.js?v=128",
  "/qt-planning-engine.js?v=128",
  "/qt-planning-export.js?v=128",
  "/qt-planning-f39.js?v=128",
  "/report-studio.js?v=128",
  "/vehicles.js?v=128",
  "/countries.js?v=128",
  "/data.js?v=128",
  "/maps.js?v=128",
  "/calendar.js?v=128",
  "/drive.js?v=128",
  "/report.js?v=128",
  "/report-sections.js?v=128",
  "/api.js?v=128",
  "/minutes.js?v=128",
  "/pro-annual.js?v=128",
  "/checklists.js?v=128",
  "/pro-bi.js?v=128",
  "/actions-log.js?v=128",
  "/card-relations.js?v=128",
  "/user-admin.js?v=128",
  "/pro.js?v=128",
  "/personal-map.js?v=128",
  "/splitwise.js?v=128",
  "/journey.js?v=128",
  "/mobile-export.js?v=128",
  "/notifications.js?v=128",
  "/card-presentation.js?v=128",
  "/mobile-shell.js?v=128",
  "/doc-editor.js?v=128",
  "/event-hovercard.js?v=128",
  "/pm.css?v=128",
  "/pm-hub.js?v=128",
  "/bizagi-core.js?v=128",
  "/bizagi-pro.js?v=128",
  "/bizagi-pro.css?v=128",
  "/pm-hub-filters.js?v=128",
  "/desktop-sidebar.js?v=128",
  "/desktop-sidebar.css?v=128",
  "/board-columns.js?v=128",
  "/board-columns.css?v=128",
  "/billing.js?v=128",
  "/billing.css?v=128",
  "/whatsapp.css?v=128",
  "/whatsapp-copilot.js?v=128",
  "/billing-admin.js?v=128",
  "/landing-pricing.js?v=128",
  "/pm-deps.js?v=128",
  "/pm-templates.js?v=128",
  "/pm-capacity.js?v=128",
  "/pm-myday.js?v=128",
  "/pm-automations.js?v=128",
  "/pm-ai.js?v=128",
  "/pm-raid.js?v=128",
  "/pm-trash.js?v=128",
  "/app.js?v=128",
  "/manifest.webmanifest?v=128",
  "/icons/icon-192.png?v=128",
  "/icons/icon-512.png?v=128",
  "/icons/icon.svg?v=128"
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
