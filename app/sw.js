/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v124";
const DATA_CACHE = "my-plan-data-v124";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=124",
  "/qt-planning.css?v=124",
  "/report-studio.css?v=124",
  "/sobre.css?v=124",
  "/sobre.js?v=124",
  "/i18n.js?v=124",
  "/locales/pt-BR.json?v=124",
  "/locales/en-US.json?v=124",
  "/locales/es.json?v=124",
  "/locales/fr.json?v=124",
  "/locales/it.json?v=124",
  "/locales/de.json?v=124",
  "/locales/zh-CN.json?v=124",
  "/portal-layer.js?v=124",
  "/shared-utils.js?v=124",
  "/user-identity-resolver.js?v=124",
  "/user-associations-ui.js?v=124",
  "/travel-engine.js?v=124",
  "/qt-planning-engine.js?v=124",
  "/qt-planning-export.js?v=124",
  "/qt-planning-f39.js?v=124",
  "/report-studio.js?v=124",
  "/vehicles.js?v=124",
  "/countries.js?v=124",
  "/data.js?v=124",
  "/maps.js?v=124",
  "/calendar.js?v=124",
  "/drive.js?v=124",
  "/report.js?v=124",
  "/report-sections.js?v=124",
  "/api.js?v=124",
  "/minutes.js?v=124",
  "/pro-annual.js?v=124",
  "/checklists.js?v=124",
  "/pro-bi.js?v=124",
  "/actions-log.js?v=124",
  "/card-relations.js?v=124",
  "/user-admin.js?v=124",
  "/pro.js?v=124",
  "/personal-map.js?v=124",
  "/splitwise.js?v=124",
  "/journey.js?v=124",
  "/mobile-export.js?v=124",
  "/notifications.js?v=124",
  "/card-presentation.js?v=124",
  "/mobile-shell.js?v=124",
  "/doc-editor.js?v=124",
  "/event-hovercard.js?v=124",
  "/pm.css?v=124",
  "/pm-hub.js?v=124",
  "/bizagi-core.js?v=124",
  "/bizagi-pro.js?v=124",
  "/bizagi-pro.css?v=124",
  "/pm-hub-filters.js?v=124",
  "/desktop-sidebar.js?v=124",
  "/desktop-sidebar.css?v=124",
  "/board-columns.js?v=124",
  "/board-columns.css?v=124",
  "/billing.js?v=124",
  "/billing.css?v=124",
  "/billing-admin.js?v=124",
  "/landing-pricing.js?v=124",
  "/pm-deps.js?v=124",
  "/pm-templates.js?v=124",
  "/pm-capacity.js?v=124",
  "/pm-myday.js?v=124",
  "/pm-automations.js?v=124",
  "/pm-ai.js?v=124",
  "/pm-raid.js?v=124",
  "/pm-trash.js?v=124",
  "/app.js?v=124",
  "/manifest.webmanifest?v=124",
  "/icons/icon-192.png?v=124",
  "/icons/icon-512.png?v=124",
  "/icons/icon.svg?v=124"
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
