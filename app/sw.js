/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v152";
const DATA_CACHE = "my-plan-data-v152";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=152",
  "/qt-planning.css?v=152",
  "/report-studio.css?v=152",
  "/sobre.css?v=152",
  "/sobre.js?v=152",
  "/i18n.js?v=152",
  "/save-feedback.js?v=152",
  "/locales/pt-BR.json?v=152",
  "/locales/en-US.json?v=152",
  "/locales/es.json?v=152",
  "/locales/fr.json?v=152",
  "/locales/it.json?v=152",
  "/locales/de.json?v=152",
  "/locales/zh-CN.json?v=152",
  "/portal-layer.js?v=152",
  "/shared-utils.js?v=152",
  "/user-identity-resolver.js?v=152",
  "/user-associations-ui.js?v=152",
  "/travel-engine.js?v=152",
  "/qt-planning-engine.js?v=152",
  "/qt-planning-export.js?v=152",
  "/qt-planning-f39.js?v=152",
  "/report-studio.js?v=152",
  "/vehicles.js?v=152",
  "/countries.js?v=152",
  "/data.js?v=152",
  "/maps.js?v=152",
  "/calendar.js?v=152",
  "/drive.js?v=152",
  "/report.js?v=152",
  "/report-sections.js?v=152",
  "/api.js?v=152",
  "/minutes.js?v=152",
  "/pro-annual.js?v=152",
  "/checklists.js?v=152",
  "/pro-bi.js?v=152",
  "/actions-log.js?v=152",
  "/card-relations.js?v=152",
  "/user-admin.js?v=152",
  "/pro.js?v=152",
  "/personal-map.js?v=152",
  "/splitwise.js?v=152",
  "/journey.js?v=152",
  "/mobile-export.js?v=152",
  "/notifications.js?v=152",
  "/card-presentation.js?v=152",
  "/mobile-shell.js?v=152",
  "/doc-editor.js?v=152",
  "/event-hovercard.js?v=152",
  "/pm.css?v=152",
  "/pm-hub.js?v=152",
  "/bizagi-core.js?v=152",
  "/bizagi-pro.js?v=152",
  "/bizagi-pro.css?v=152",
  "/pm-hub-filters.js?v=152",
  "/desktop-sidebar.js?v=152",
  "/desktop-sidebar.css?v=152",
  "/board-columns.js?v=152",
  "/board-columns.css?v=152",
  "/billing.js?v=152",
  "/billing.css?v=152",
  "/whatsapp.css?v=152",
  "/nova.css?v=152",
  "/nova.js?v=152",
  "/whatsapp-copilot.js?v=152",
  "/gcal-auto.js?v=152",
  "/storage-meter.js?v=152",
  "/billing-admin.js?v=152",
  "/brand-admin.js?v=152",
  "/landing-pricing.js?v=152",
  "/pm-deps.js?v=152",
  "/pm-templates.js?v=152",
  "/pm-capacity.js?v=152",
  "/pm-myday.js?v=152",
  "/pm-automations.js?v=152",
  "/pm-ai.js?v=152",
  "/pm-raid.js?v=152",
  "/pm-trash.js?v=152",
  "/admin-profile-edit.js?v=152",
  "/app.js?v=152",
  "/manifest.webmanifest?v=152",
  "/icons/icon-192.png?v=152",
  "/icons/icon-512.png?v=152",
  "/icons/icon.svg?v=152"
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
