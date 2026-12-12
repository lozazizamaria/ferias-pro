/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v131";
const DATA_CACHE = "my-plan-data-v131";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=131",
  "/qt-planning.css?v=131",
  "/report-studio.css?v=131",
  "/sobre.css?v=131",
  "/sobre.js?v=131",
  "/i18n.js?v=131",
  "/locales/pt-BR.json?v=131",
  "/locales/en-US.json?v=131",
  "/locales/es.json?v=131",
  "/locales/fr.json?v=131",
  "/locales/it.json?v=131",
  "/locales/de.json?v=131",
  "/locales/zh-CN.json?v=131",
  "/portal-layer.js?v=131",
  "/shared-utils.js?v=131",
  "/user-identity-resolver.js?v=131",
  "/user-associations-ui.js?v=131",
  "/travel-engine.js?v=131",
  "/qt-planning-engine.js?v=131",
  "/qt-planning-export.js?v=131",
  "/qt-planning-f39.js?v=131",
  "/report-studio.js?v=131",
  "/vehicles.js?v=131",
  "/countries.js?v=131",
  "/data.js?v=131",
  "/maps.js?v=131",
  "/calendar.js?v=131",
  "/drive.js?v=131",
  "/report.js?v=131",
  "/report-sections.js?v=131",
  "/api.js?v=131",
  "/minutes.js?v=131",
  "/pro-annual.js?v=131",
  "/checklists.js?v=131",
  "/pro-bi.js?v=131",
  "/actions-log.js?v=131",
  "/card-relations.js?v=131",
  "/user-admin.js?v=131",
  "/pro.js?v=131",
  "/personal-map.js?v=131",
  "/splitwise.js?v=131",
  "/journey.js?v=131",
  "/mobile-export.js?v=131",
  "/notifications.js?v=131",
  "/card-presentation.js?v=131",
  "/mobile-shell.js?v=131",
  "/doc-editor.js?v=131",
  "/event-hovercard.js?v=131",
  "/pm.css?v=131",
  "/pm-hub.js?v=131",
  "/bizagi-core.js?v=131",
  "/bizagi-pro.js?v=131",
  "/bizagi-pro.css?v=131",
  "/pm-hub-filters.js?v=131",
  "/desktop-sidebar.js?v=131",
  "/desktop-sidebar.css?v=131",
  "/board-columns.js?v=131",
  "/board-columns.css?v=131",
  "/billing.js?v=131",
  "/billing.css?v=131",
  "/whatsapp.css?v=131",
  "/whatsapp-copilot.js?v=131",
  "/billing-admin.js?v=131",
  "/landing-pricing.js?v=131",
  "/pm-deps.js?v=131",
  "/pm-templates.js?v=131",
  "/pm-capacity.js?v=131",
  "/pm-myday.js?v=131",
  "/pm-automations.js?v=131",
  "/pm-ai.js?v=131",
  "/pm-raid.js?v=131",
  "/pm-trash.js?v=131",
  "/app.js?v=131",
  "/manifest.webmanifest?v=131",
  "/icons/icon-192.png?v=131",
  "/icons/icon-512.png?v=131",
  "/icons/icon.svg?v=131"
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
