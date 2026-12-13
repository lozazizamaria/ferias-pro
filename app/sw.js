/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v154";
const DATA_CACHE = "my-plan-data-v154";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=154",
  "/qt-planning.css?v=154",
  "/report-studio.css?v=154",
  "/sobre.css?v=154",
  "/sobre.js?v=154",
  "/i18n.js?v=154",
  "/save-feedback.js?v=154",
  "/locales/pt-BR.json?v=154",
  "/locales/en-US.json?v=154",
  "/locales/es.json?v=154",
  "/locales/fr.json?v=154",
  "/locales/it.json?v=154",
  "/locales/de.json?v=154",
  "/locales/zh-CN.json?v=154",
  "/portal-layer.js?v=154",
  "/shared-utils.js?v=154",
  "/user-identity-resolver.js?v=154",
  "/user-associations-ui.js?v=154",
  "/travel-engine.js?v=154",
  "/qt-planning-engine.js?v=154",
  "/qt-planning-export.js?v=154",
  "/qt-planning-f39.js?v=154",
  "/report-studio.js?v=154",
  "/vehicles.js?v=154",
  "/countries.js?v=154",
  "/data.js?v=154",
  "/maps.js?v=154",
  "/calendar.js?v=154",
  "/drive.js?v=154",
  "/report.js?v=154",
  "/report-sections.js?v=154",
  "/api.js?v=154",
  "/minutes.js?v=154",
  "/pro-annual.js?v=154",
  "/checklists.js?v=154",
  "/pro-bi.js?v=154",
  "/actions-log.js?v=154",
  "/card-relations.js?v=154",
  "/user-admin.js?v=154",
  "/pro.js?v=154",
  "/personal-map.js?v=154",
  "/splitwise.js?v=154",
  "/journey.js?v=154",
  "/mobile-export.js?v=154",
  "/notifications.js?v=154",
  "/card-presentation.js?v=154",
  "/mobile-shell.js?v=154",
  "/doc-editor.js?v=154",
  "/event-hovercard.js?v=154",
  "/pm.css?v=154",
  "/pm-hub.js?v=154",
  "/bizagi-core.js?v=154",
  "/bizagi-pro.js?v=154",
  "/bizagi-pro.css?v=154",
  "/pm-hub-filters.js?v=154",
  "/desktop-sidebar.js?v=154",
  "/desktop-sidebar.css?v=154",
  "/board-columns.js?v=154",
  "/board-columns.css?v=154",
  "/billing.js?v=154",
  "/billing.css?v=154",
  "/whatsapp.css?v=154",
  "/nova.css?v=154",
  "/nova.js?v=154",
  "/whatsapp-copilot.js?v=154",
  "/gcal-auto.js?v=154",
  "/storage-meter.js?v=154",
  "/billing-admin.js?v=154",
  "/brand-admin.js?v=154",
  "/landing-pricing.js?v=154",
  "/pm-deps.js?v=154",
  "/pm-templates.js?v=154",
  "/pm-capacity.js?v=154",
  "/pm-myday.js?v=154",
  "/pm-automations.js?v=154",
  "/pm-ai.js?v=154",
  "/pm-raid.js?v=154",
  "/pm-trash.js?v=154",
  "/admin-profile-edit.js?v=154",
  "/app.js?v=154",
  "/manifest.webmanifest?v=154",
  "/icons/icon-192.png?v=154",
  "/icons/icon-512.png?v=154",
  "/icons/icon.svg?v=154"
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
