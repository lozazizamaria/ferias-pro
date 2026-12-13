/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v147";
const DATA_CACHE = "my-plan-data-v147";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=147",
  "/qt-planning.css?v=147",
  "/report-studio.css?v=147",
  "/sobre.css?v=147",
  "/sobre.js?v=147",
  "/i18n.js?v=147",
  "/save-feedback.js?v=147",
  "/locales/pt-BR.json?v=147",
  "/locales/en-US.json?v=147",
  "/locales/es.json?v=147",
  "/locales/fr.json?v=147",
  "/locales/it.json?v=147",
  "/locales/de.json?v=147",
  "/locales/zh-CN.json?v=147",
  "/portal-layer.js?v=147",
  "/shared-utils.js?v=147",
  "/user-identity-resolver.js?v=147",
  "/user-associations-ui.js?v=147",
  "/travel-engine.js?v=147",
  "/qt-planning-engine.js?v=147",
  "/qt-planning-export.js?v=147",
  "/qt-planning-f39.js?v=147",
  "/report-studio.js?v=147",
  "/vehicles.js?v=147",
  "/countries.js?v=147",
  "/data.js?v=147",
  "/maps.js?v=147",
  "/calendar.js?v=147",
  "/drive.js?v=147",
  "/report.js?v=147",
  "/report-sections.js?v=147",
  "/api.js?v=147",
  "/minutes.js?v=147",
  "/pro-annual.js?v=147",
  "/checklists.js?v=147",
  "/pro-bi.js?v=147",
  "/actions-log.js?v=147",
  "/card-relations.js?v=147",
  "/user-admin.js?v=147",
  "/pro.js?v=147",
  "/personal-map.js?v=147",
  "/splitwise.js?v=147",
  "/journey.js?v=147",
  "/mobile-export.js?v=147",
  "/notifications.js?v=147",
  "/card-presentation.js?v=147",
  "/mobile-shell.js?v=147",
  "/doc-editor.js?v=147",
  "/event-hovercard.js?v=147",
  "/pm.css?v=147",
  "/pm-hub.js?v=147",
  "/bizagi-core.js?v=147",
  "/bizagi-pro.js?v=147",
  "/bizagi-pro.css?v=147",
  "/pm-hub-filters.js?v=147",
  "/desktop-sidebar.js?v=147",
  "/desktop-sidebar.css?v=147",
  "/board-columns.js?v=147",
  "/board-columns.css?v=147",
  "/billing.js?v=147",
  "/billing.css?v=147",
  "/whatsapp.css?v=147",
  "/nova.css?v=147",
  "/nova.js?v=147",
  "/whatsapp-copilot.js?v=147",
  "/gcal-auto.js?v=147",
  "/storage-meter.js?v=147",
  "/billing-admin.js?v=147",
  "/landing-pricing.js?v=147",
  "/pm-deps.js?v=147",
  "/pm-templates.js?v=147",
  "/pm-capacity.js?v=147",
  "/pm-myday.js?v=147",
  "/pm-automations.js?v=147",
  "/pm-ai.js?v=147",
  "/pm-raid.js?v=147",
  "/pm-trash.js?v=147",
  "/admin-profile-edit.js?v=147",
  "/app.js?v=147",
  "/manifest.webmanifest?v=147",
  "/icons/icon-192.png?v=147",
  "/icons/icon-512.png?v=147",
  "/icons/icon.svg?v=147"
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
