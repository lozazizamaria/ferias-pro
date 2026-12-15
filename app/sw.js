/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v171";
const DATA_CACHE = "my-plan-data-v171";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=171",
  "/qt-planning.css?v=171",
  "/report-studio.css?v=171",
  "/sobre.css?v=171",
  "/sobre.js?v=171",
  "/i18n.js?v=171",
  "/save-feedback.js?v=171",
  "/card-share.js?v=171",
  "/locales/pt-BR.json?v=171",
  "/locales/en-US.json?v=171",
  "/locales/es.json?v=171",
  "/locales/fr.json?v=171",
  "/locales/it.json?v=171",
  "/locales/de.json?v=171",
  "/locales/zh-CN.json?v=171",
  "/portal-layer.js?v=171",
  "/shared-utils.js?v=171",
  "/user-identity-resolver.js?v=171",
  "/user-associations-ui.js?v=171",
  "/travel-engine.js?v=171",
  "/qt-planning-engine.js?v=171",
  "/qt-planning-export.js?v=171",
  "/qt-planning-f39.js?v=171",
  "/report-studio.js?v=171",
  "/vehicles.js?v=171",
  "/countries.js?v=171",
  "/data.js?v=171",
  "/maps.js?v=171",
  "/calendar.js?v=171",
  "/drive.js?v=171",
  "/report.js?v=171",
  "/report-sections.js?v=171",
  "/api.js?v=171",
  "/audio-source.js?v=171",
  "/minutes.js?v=171",
  "/pro-annual.js?v=171",
  "/checklists.js?v=171",
  "/pro-bi.js?v=171",
  "/actions-log.js?v=171",
  "/card-relations.js?v=171",
  "/user-admin.js?v=171",
  "/pro.js?v=171",
  "/personal-map.js?v=171",
  "/splitwise.js?v=171",
  "/journey.js?v=171",
  "/mobile-export.js?v=171",
  "/notifications.js?v=171",
  "/card-presentation.js?v=171",
  "/mobile-shell.js?v=171",
  "/doc-editor.js?v=171",
  "/event-hovercard.js?v=171",
  "/pm.css?v=171",
  "/pm-hub.js?v=171",
  "/bizagi-core.js?v=171",
  "/bizagi-pro.js?v=171",
  "/bizagi-pro.css?v=171",
  "/mindmap-core.js?v=171",
  "/mindmap.js?v=171",
  "/mindmap.css?v=171",
  "/agenda-core.js?v=171",
  "/agenda.js?v=171",
  "/rec-guard.js?v=171",
  "/agenda.css?v=171",
  "/notebook-core.js?v=171",
  "/meeting-notebook.js?v=171",
  "/notebook.css?v=171",
  "/pm-hub-filters.js?v=171",
  "/desktop-sidebar.js?v=171",
  "/desktop-sidebar.css?v=171",
  "/board-columns.js?v=171",
  "/board-columns.css?v=171",
  "/billing.js?v=171",
  "/billing.css?v=171",
  "/whatsapp.css?v=171",
  "/nova.css?v=171",
  "/nova.js?v=171",
  "/whatsapp-copilot.js?v=171",
  "/ai-chat.js?v=171",
  "/ai-chat.css?v=171",
  "/gcal-auto.js?v=171",
  "/storage-meter.js?v=171",
  "/billing-admin.js?v=171",
  "/brand-admin.js?v=171",
  "/landing-pricing.js?v=171",
  "/pm-deps.js?v=171",
  "/pm-calendar.js?v=171",
  "/pm-templates.js?v=171",
  "/pm-capacity.js?v=171",
  "/pm-myday.js?v=171",
  "/pm-automations.js?v=171",
  "/pm-ai.js?v=171",
  "/pm-raid.js?v=171",
  "/pm-trash.js?v=171",
  "/admin-profile-edit.js?v=171",
  "/app.js?v=171",
  "/manifest.webmanifest?v=171",
  "/icons/icon-192.png?v=171",
  "/icons/icon-512.png?v=171",
  "/icons/icon.svg?v=171"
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
