/* ===== Service Worker PWA — My Plan (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v130";
const DATA_CACHE = "my-plan-data-v130";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=130",
  "/qt-planning.css?v=130",
  "/report-studio.css?v=130",
  "/sobre.css?v=130",
  "/sobre.js?v=130",
  "/i18n.js?v=130",
  "/locales/pt-BR.json?v=130",
  "/locales/en-US.json?v=130",
  "/locales/es.json?v=130",
  "/locales/fr.json?v=130",
  "/locales/it.json?v=130",
  "/locales/de.json?v=130",
  "/locales/zh-CN.json?v=130",
  "/portal-layer.js?v=130",
  "/shared-utils.js?v=130",
  "/user-identity-resolver.js?v=130",
  "/user-associations-ui.js?v=130",
  "/travel-engine.js?v=130",
  "/qt-planning-engine.js?v=130",
  "/qt-planning-export.js?v=130",
  "/qt-planning-f39.js?v=130",
  "/report-studio.js?v=130",
  "/vehicles.js?v=130",
  "/countries.js?v=130",
  "/data.js?v=130",
  "/maps.js?v=130",
  "/calendar.js?v=130",
  "/drive.js?v=130",
  "/report.js?v=130",
  "/report-sections.js?v=130",
  "/api.js?v=130",
  "/minutes.js?v=130",
  "/pro-annual.js?v=130",
  "/checklists.js?v=130",
  "/pro-bi.js?v=130",
  "/actions-log.js?v=130",
  "/card-relations.js?v=130",
  "/user-admin.js?v=130",
  "/pro.js?v=130",
  "/personal-map.js?v=130",
  "/splitwise.js?v=130",
  "/journey.js?v=130",
  "/mobile-export.js?v=130",
  "/notifications.js?v=130",
  "/card-presentation.js?v=130",
  "/mobile-shell.js?v=130",
  "/doc-editor.js?v=130",
  "/event-hovercard.js?v=130",
  "/pm.css?v=130",
  "/pm-hub.js?v=130",
  "/bizagi-core.js?v=130",
  "/bizagi-pro.js?v=130",
  "/bizagi-pro.css?v=130",
  "/pm-hub-filters.js?v=130",
  "/desktop-sidebar.js?v=130",
  "/desktop-sidebar.css?v=130",
  "/board-columns.js?v=130",
  "/board-columns.css?v=130",
  "/billing.js?v=130",
  "/billing.css?v=130",
  "/whatsapp.css?v=130",
  "/whatsapp-copilot.js?v=130",
  "/billing-admin.js?v=130",
  "/landing-pricing.js?v=130",
  "/pm-deps.js?v=130",
  "/pm-templates.js?v=130",
  "/pm-capacity.js?v=130",
  "/pm-myday.js?v=130",
  "/pm-automations.js?v=130",
  "/pm-ai.js?v=130",
  "/pm-raid.js?v=130",
  "/pm-trash.js?v=130",
  "/app.js?v=130",
  "/manifest.webmanifest?v=130",
  "/icons/icon-192.png?v=130",
  "/icons/icon-512.png?v=130",
  "/icons/icon.svg?v=130"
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
