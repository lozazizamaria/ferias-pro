/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v156";
const DATA_CACHE = "my-plan-data-v156";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=156",
  "/qt-planning.css?v=156",
  "/report-studio.css?v=156",
  "/sobre.css?v=156",
  "/sobre.js?v=156",
  "/i18n.js?v=156",
  "/save-feedback.js?v=156",
  "/locales/pt-BR.json?v=156",
  "/locales/en-US.json?v=156",
  "/locales/es.json?v=156",
  "/locales/fr.json?v=156",
  "/locales/it.json?v=156",
  "/locales/de.json?v=156",
  "/locales/zh-CN.json?v=156",
  "/portal-layer.js?v=156",
  "/shared-utils.js?v=156",
  "/user-identity-resolver.js?v=156",
  "/user-associations-ui.js?v=156",
  "/travel-engine.js?v=156",
  "/qt-planning-engine.js?v=156",
  "/qt-planning-export.js?v=156",
  "/qt-planning-f39.js?v=156",
  "/report-studio.js?v=156",
  "/vehicles.js?v=156",
  "/countries.js?v=156",
  "/data.js?v=156",
  "/maps.js?v=156",
  "/calendar.js?v=156",
  "/drive.js?v=156",
  "/report.js?v=156",
  "/report-sections.js?v=156",
  "/api.js?v=156",
  "/minutes.js?v=156",
  "/pro-annual.js?v=156",
  "/checklists.js?v=156",
  "/pro-bi.js?v=156",
  "/actions-log.js?v=156",
  "/card-relations.js?v=156",
  "/user-admin.js?v=156",
  "/pro.js?v=156",
  "/personal-map.js?v=156",
  "/splitwise.js?v=156",
  "/journey.js?v=156",
  "/mobile-export.js?v=156",
  "/notifications.js?v=156",
  "/card-presentation.js?v=156",
  "/mobile-shell.js?v=156",
  "/doc-editor.js?v=156",
  "/event-hovercard.js?v=156",
  "/pm.css?v=156",
  "/pm-hub.js?v=156",
  "/bizagi-core.js?v=156",
  "/bizagi-pro.js?v=156",
  "/bizagi-pro.css?v=156",
  "/mindmap-core.js?v=156",
  "/mindmap.js?v=156",
  "/mindmap.css?v=156",
  "/agenda-core.js?v=156",
  "/agenda.js?v=156",
  "/agenda.css?v=156",
  "/pm-hub-filters.js?v=156",
  "/desktop-sidebar.js?v=156",
  "/desktop-sidebar.css?v=156",
  "/board-columns.js?v=156",
  "/board-columns.css?v=156",
  "/billing.js?v=156",
  "/billing.css?v=156",
  "/whatsapp.css?v=156",
  "/nova.css?v=156",
  "/nova.js?v=156",
  "/whatsapp-copilot.js?v=156",
  "/gcal-auto.js?v=156",
  "/storage-meter.js?v=156",
  "/billing-admin.js?v=156",
  "/brand-admin.js?v=156",
  "/landing-pricing.js?v=156",
  "/pm-deps.js?v=156",
  "/pm-templates.js?v=156",
  "/pm-capacity.js?v=156",
  "/pm-myday.js?v=156",
  "/pm-automations.js?v=156",
  "/pm-ai.js?v=156",
  "/pm-raid.js?v=156",
  "/pm-trash.js?v=156",
  "/admin-profile-edit.js?v=156",
  "/app.js?v=156",
  "/manifest.webmanifest?v=156",
  "/icons/icon-192.png?v=156",
  "/icons/icon-512.png?v=156",
  "/icons/icon.svg?v=156"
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
