/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v146";
const DATA_CACHE = "my-plan-data-v146";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=146",
  "/qt-planning.css?v=146",
  "/report-studio.css?v=146",
  "/sobre.css?v=146",
  "/sobre.js?v=146",
  "/i18n.js?v=146",
  "/save-feedback.js?v=146",
  "/locales/pt-BR.json?v=146",
  "/locales/en-US.json?v=146",
  "/locales/es.json?v=146",
  "/locales/fr.json?v=146",
  "/locales/it.json?v=146",
  "/locales/de.json?v=146",
  "/locales/zh-CN.json?v=146",
  "/portal-layer.js?v=146",
  "/shared-utils.js?v=146",
  "/user-identity-resolver.js?v=146",
  "/user-associations-ui.js?v=146",
  "/travel-engine.js?v=146",
  "/qt-planning-engine.js?v=146",
  "/qt-planning-export.js?v=146",
  "/qt-planning-f39.js?v=146",
  "/report-studio.js?v=146",
  "/vehicles.js?v=146",
  "/countries.js?v=146",
  "/data.js?v=146",
  "/maps.js?v=146",
  "/calendar.js?v=146",
  "/drive.js?v=146",
  "/report.js?v=146",
  "/report-sections.js?v=146",
  "/api.js?v=146",
  "/minutes.js?v=146",
  "/pro-annual.js?v=146",
  "/checklists.js?v=146",
  "/pro-bi.js?v=146",
  "/actions-log.js?v=146",
  "/card-relations.js?v=146",
  "/user-admin.js?v=146",
  "/pro.js?v=146",
  "/personal-map.js?v=146",
  "/splitwise.js?v=146",
  "/journey.js?v=146",
  "/mobile-export.js?v=146",
  "/notifications.js?v=146",
  "/card-presentation.js?v=146",
  "/mobile-shell.js?v=146",
  "/doc-editor.js?v=146",
  "/event-hovercard.js?v=146",
  "/pm.css?v=146",
  "/pm-hub.js?v=146",
  "/bizagi-core.js?v=146",
  "/bizagi-pro.js?v=146",
  "/bizagi-pro.css?v=146",
  "/pm-hub-filters.js?v=146",
  "/desktop-sidebar.js?v=146",
  "/desktop-sidebar.css?v=146",
  "/board-columns.js?v=146",
  "/board-columns.css?v=146",
  "/billing.js?v=146",
  "/billing.css?v=146",
  "/whatsapp.css?v=146",
  "/nova.css?v=146",
  "/nova.js?v=146",
  "/whatsapp-copilot.js?v=146",
  "/gcal-auto.js?v=146",
  "/storage-meter.js?v=146",
  "/billing-admin.js?v=146",
  "/landing-pricing.js?v=146",
  "/pm-deps.js?v=146",
  "/pm-templates.js?v=146",
  "/pm-capacity.js?v=146",
  "/pm-myday.js?v=146",
  "/pm-automations.js?v=146",
  "/pm-ai.js?v=146",
  "/pm-raid.js?v=146",
  "/pm-trash.js?v=146",
  "/admin-profile-edit.js?v=146",
  "/app.js?v=146",
  "/manifest.webmanifest?v=146",
  "/icons/icon-192.png?v=146",
  "/icons/icon-512.png?v=146",
  "/icons/icon.svg?v=146"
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
