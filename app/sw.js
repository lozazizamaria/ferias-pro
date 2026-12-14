/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v160";
const DATA_CACHE = "my-plan-data-v160";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=160",
  "/qt-planning.css?v=160",
  "/report-studio.css?v=160",
  "/sobre.css?v=160",
  "/sobre.js?v=160",
  "/i18n.js?v=160",
  "/save-feedback.js?v=160",
  "/card-share.js?v=160",
  "/locales/pt-BR.json?v=160",
  "/locales/en-US.json?v=160",
  "/locales/es.json?v=160",
  "/locales/fr.json?v=160",
  "/locales/it.json?v=160",
  "/locales/de.json?v=160",
  "/locales/zh-CN.json?v=160",
  "/portal-layer.js?v=160",
  "/shared-utils.js?v=160",
  "/user-identity-resolver.js?v=160",
  "/user-associations-ui.js?v=160",
  "/travel-engine.js?v=160",
  "/qt-planning-engine.js?v=160",
  "/qt-planning-export.js?v=160",
  "/qt-planning-f39.js?v=160",
  "/report-studio.js?v=160",
  "/vehicles.js?v=160",
  "/countries.js?v=160",
  "/data.js?v=160",
  "/maps.js?v=160",
  "/calendar.js?v=160",
  "/drive.js?v=160",
  "/report.js?v=160",
  "/report-sections.js?v=160",
  "/api.js?v=160",
  "/minutes.js?v=160",
  "/pro-annual.js?v=160",
  "/checklists.js?v=160",
  "/pro-bi.js?v=160",
  "/actions-log.js?v=160",
  "/card-relations.js?v=160",
  "/user-admin.js?v=160",
  "/pro.js?v=160",
  "/personal-map.js?v=160",
  "/splitwise.js?v=160",
  "/journey.js?v=160",
  "/mobile-export.js?v=160",
  "/notifications.js?v=160",
  "/card-presentation.js?v=160",
  "/mobile-shell.js?v=160",
  "/doc-editor.js?v=160",
  "/event-hovercard.js?v=160",
  "/pm.css?v=160",
  "/pm-hub.js?v=160",
  "/bizagi-core.js?v=160",
  "/bizagi-pro.js?v=160",
  "/bizagi-pro.css?v=160",
  "/mindmap-core.js?v=160",
  "/mindmap.js?v=160",
  "/mindmap.css?v=160",
  "/agenda-core.js?v=160",
  "/agenda.js?v=160",
  "/agenda.css?v=160",
  "/pm-hub-filters.js?v=160",
  "/desktop-sidebar.js?v=160",
  "/desktop-sidebar.css?v=160",
  "/board-columns.js?v=160",
  "/board-columns.css?v=160",
  "/billing.js?v=160",
  "/billing.css?v=160",
  "/whatsapp.css?v=160",
  "/nova.css?v=160",
  "/nova.js?v=160",
  "/whatsapp-copilot.js?v=160",
  "/gcal-auto.js?v=160",
  "/storage-meter.js?v=160",
  "/billing-admin.js?v=160",
  "/brand-admin.js?v=160",
  "/landing-pricing.js?v=160",
  "/pm-deps.js?v=160",
  "/pm-templates.js?v=160",
  "/pm-capacity.js?v=160",
  "/pm-myday.js?v=160",
  "/pm-automations.js?v=160",
  "/pm-ai.js?v=160",
  "/pm-raid.js?v=160",
  "/pm-trash.js?v=160",
  "/admin-profile-edit.js?v=160",
  "/app.js?v=160",
  "/manifest.webmanifest?v=160",
  "/icons/icon-192.png?v=160",
  "/icons/icon-512.png?v=160",
  "/icons/icon.svg?v=160"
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
