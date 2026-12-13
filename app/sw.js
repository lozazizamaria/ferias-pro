/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v149";
const DATA_CACHE = "my-plan-data-v149";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=149",
  "/qt-planning.css?v=149",
  "/report-studio.css?v=149",
  "/sobre.css?v=149",
  "/sobre.js?v=149",
  "/i18n.js?v=149",
  "/save-feedback.js?v=149",
  "/locales/pt-BR.json?v=149",
  "/locales/en-US.json?v=149",
  "/locales/es.json?v=149",
  "/locales/fr.json?v=149",
  "/locales/it.json?v=149",
  "/locales/de.json?v=149",
  "/locales/zh-CN.json?v=149",
  "/portal-layer.js?v=149",
  "/shared-utils.js?v=149",
  "/user-identity-resolver.js?v=149",
  "/user-associations-ui.js?v=149",
  "/travel-engine.js?v=149",
  "/qt-planning-engine.js?v=149",
  "/qt-planning-export.js?v=149",
  "/qt-planning-f39.js?v=149",
  "/report-studio.js?v=149",
  "/vehicles.js?v=149",
  "/countries.js?v=149",
  "/data.js?v=149",
  "/maps.js?v=149",
  "/calendar.js?v=149",
  "/drive.js?v=149",
  "/report.js?v=149",
  "/report-sections.js?v=149",
  "/api.js?v=149",
  "/minutes.js?v=149",
  "/pro-annual.js?v=149",
  "/checklists.js?v=149",
  "/pro-bi.js?v=149",
  "/actions-log.js?v=149",
  "/card-relations.js?v=149",
  "/user-admin.js?v=149",
  "/pro.js?v=149",
  "/personal-map.js?v=149",
  "/splitwise.js?v=149",
  "/journey.js?v=149",
  "/mobile-export.js?v=149",
  "/notifications.js?v=149",
  "/card-presentation.js?v=149",
  "/mobile-shell.js?v=149",
  "/doc-editor.js?v=149",
  "/event-hovercard.js?v=149",
  "/pm.css?v=149",
  "/pm-hub.js?v=149",
  "/bizagi-core.js?v=149",
  "/bizagi-pro.js?v=149",
  "/bizagi-pro.css?v=149",
  "/pm-hub-filters.js?v=149",
  "/desktop-sidebar.js?v=149",
  "/desktop-sidebar.css?v=149",
  "/board-columns.js?v=149",
  "/board-columns.css?v=149",
  "/billing.js?v=149",
  "/billing.css?v=149",
  "/whatsapp.css?v=149",
  "/nova.css?v=149",
  "/nova.js?v=149",
  "/whatsapp-copilot.js?v=149",
  "/gcal-auto.js?v=149",
  "/storage-meter.js?v=149",
  "/billing-admin.js?v=149",
  "/landing-pricing.js?v=149",
  "/pm-deps.js?v=149",
  "/pm-templates.js?v=149",
  "/pm-capacity.js?v=149",
  "/pm-myday.js?v=149",
  "/pm-automations.js?v=149",
  "/pm-ai.js?v=149",
  "/pm-raid.js?v=149",
  "/pm-trash.js?v=149",
  "/admin-profile-edit.js?v=149",
  "/app.js?v=149",
  "/manifest.webmanifest?v=149",
  "/icons/icon-192.png?v=149",
  "/icons/icon-512.png?v=149",
  "/icons/icon.svg?v=149"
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
