/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v168";
const DATA_CACHE = "my-plan-data-v168";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=168",
  "/qt-planning.css?v=168",
  "/report-studio.css?v=168",
  "/sobre.css?v=168",
  "/sobre.js?v=168",
  "/i18n.js?v=168",
  "/save-feedback.js?v=168",
  "/card-share.js?v=168",
  "/locales/pt-BR.json?v=168",
  "/locales/en-US.json?v=168",
  "/locales/es.json?v=168",
  "/locales/fr.json?v=168",
  "/locales/it.json?v=168",
  "/locales/de.json?v=168",
  "/locales/zh-CN.json?v=168",
  "/portal-layer.js?v=168",
  "/shared-utils.js?v=168",
  "/user-identity-resolver.js?v=168",
  "/user-associations-ui.js?v=168",
  "/travel-engine.js?v=168",
  "/qt-planning-engine.js?v=168",
  "/qt-planning-export.js?v=168",
  "/qt-planning-f39.js?v=168",
  "/report-studio.js?v=168",
  "/vehicles.js?v=168",
  "/countries.js?v=168",
  "/data.js?v=168",
  "/maps.js?v=168",
  "/calendar.js?v=168",
  "/drive.js?v=168",
  "/report.js?v=168",
  "/report-sections.js?v=168",
  "/api.js?v=168",
  "/minutes.js?v=168",
  "/pro-annual.js?v=168",
  "/checklists.js?v=168",
  "/pro-bi.js?v=168",
  "/actions-log.js?v=168",
  "/card-relations.js?v=168",
  "/user-admin.js?v=168",
  "/pro.js?v=168",
  "/personal-map.js?v=168",
  "/splitwise.js?v=168",
  "/journey.js?v=168",
  "/mobile-export.js?v=168",
  "/notifications.js?v=168",
  "/card-presentation.js?v=168",
  "/mobile-shell.js?v=168",
  "/doc-editor.js?v=168",
  "/event-hovercard.js?v=168",
  "/pm.css?v=168",
  "/pm-hub.js?v=168",
  "/bizagi-core.js?v=168",
  "/bizagi-pro.js?v=168",
  "/bizagi-pro.css?v=168",
  "/mindmap-core.js?v=168",
  "/mindmap.js?v=168",
  "/mindmap.css?v=168",
  "/agenda-core.js?v=168",
  "/agenda.js?v=168",
  "/rec-guard.js?v=168",
  "/agenda.css?v=168",
  "/notebook-core.js?v=168",
  "/meeting-notebook.js?v=168",
  "/notebook.css?v=168",
  "/pm-hub-filters.js?v=168",
  "/desktop-sidebar.js?v=168",
  "/desktop-sidebar.css?v=168",
  "/board-columns.js?v=168",
  "/board-columns.css?v=168",
  "/billing.js?v=168",
  "/billing.css?v=168",
  "/whatsapp.css?v=168",
  "/nova.css?v=168",
  "/nova.js?v=168",
  "/whatsapp-copilot.js?v=168",
  "/ai-chat.js?v=168",
  "/ai-chat.css?v=168",
  "/gcal-auto.js?v=168",
  "/storage-meter.js?v=168",
  "/billing-admin.js?v=168",
  "/brand-admin.js?v=168",
  "/landing-pricing.js?v=168",
  "/pm-deps.js?v=168",
  "/pm-calendar.js?v=168",
  "/pm-templates.js?v=168",
  "/pm-capacity.js?v=168",
  "/pm-myday.js?v=168",
  "/pm-automations.js?v=168",
  "/pm-ai.js?v=168",
  "/pm-raid.js?v=168",
  "/pm-trash.js?v=168",
  "/admin-profile-edit.js?v=168",
  "/app.js?v=168",
  "/manifest.webmanifest?v=168",
  "/icons/icon-192.png?v=168",
  "/icons/icon-512.png?v=168",
  "/icons/icon.svg?v=168"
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
