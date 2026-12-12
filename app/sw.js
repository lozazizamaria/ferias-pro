/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v133";
const DATA_CACHE = "my-plan-data-v133";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=133",
  "/qt-planning.css?v=133",
  "/report-studio.css?v=133",
  "/sobre.css?v=133",
  "/sobre.js?v=133",
  "/i18n.js?v=133",
  "/locales/pt-BR.json?v=133",
  "/locales/en-US.json?v=133",
  "/locales/es.json?v=133",
  "/locales/fr.json?v=133",
  "/locales/it.json?v=133",
  "/locales/de.json?v=133",
  "/locales/zh-CN.json?v=133",
  "/portal-layer.js?v=133",
  "/shared-utils.js?v=133",
  "/user-identity-resolver.js?v=133",
  "/user-associations-ui.js?v=133",
  "/travel-engine.js?v=133",
  "/qt-planning-engine.js?v=133",
  "/qt-planning-export.js?v=133",
  "/qt-planning-f39.js?v=133",
  "/report-studio.js?v=133",
  "/vehicles.js?v=133",
  "/countries.js?v=133",
  "/data.js?v=133",
  "/maps.js?v=133",
  "/calendar.js?v=133",
  "/drive.js?v=133",
  "/report.js?v=133",
  "/report-sections.js?v=133",
  "/api.js?v=133",
  "/minutes.js?v=133",
  "/pro-annual.js?v=133",
  "/checklists.js?v=133",
  "/pro-bi.js?v=133",
  "/actions-log.js?v=133",
  "/card-relations.js?v=133",
  "/user-admin.js?v=133",
  "/pro.js?v=133",
  "/personal-map.js?v=133",
  "/splitwise.js?v=133",
  "/journey.js?v=133",
  "/mobile-export.js?v=133",
  "/notifications.js?v=133",
  "/card-presentation.js?v=133",
  "/mobile-shell.js?v=133",
  "/doc-editor.js?v=133",
  "/event-hovercard.js?v=133",
  "/pm.css?v=133",
  "/pm-hub.js?v=133",
  "/bizagi-core.js?v=133",
  "/bizagi-pro.js?v=133",
  "/bizagi-pro.css?v=133",
  "/pm-hub-filters.js?v=133",
  "/desktop-sidebar.js?v=133",
  "/desktop-sidebar.css?v=133",
  "/board-columns.js?v=133",
  "/board-columns.css?v=133",
  "/billing.js?v=133",
  "/billing.css?v=133",
  "/whatsapp.css?v=133",
  "/whatsapp-copilot.js?v=133",
  "/storage-meter.js?v=133",
  "/billing-admin.js?v=133",
  "/landing-pricing.js?v=133",
  "/pm-deps.js?v=133",
  "/pm-templates.js?v=133",
  "/pm-capacity.js?v=133",
  "/pm-myday.js?v=133",
  "/pm-automations.js?v=133",
  "/pm-ai.js?v=133",
  "/pm-raid.js?v=133",
  "/pm-trash.js?v=133",
  "/app.js?v=133",
  "/manifest.webmanifest?v=133",
  "/icons/icon-192.png?v=133",
  "/icons/icon-512.png?v=133",
  "/icons/icon.svg?v=133"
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
