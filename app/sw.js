/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v189";
const DATA_CACHE = "my-plan-data-v189";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=189",
  "/qt-planning.css?v=189",
  "/report-studio.css?v=189",
  "/sobre.css?v=189",
  "/sobre.js?v=189",
  "/i18n.js?v=189",
  "/save-feedback.js?v=189",
  "/card-share.js?v=189",
  "/locales/pt-BR.json?v=189",
  "/locales/en-US.json?v=189",
  "/locales/es.json?v=189",
  "/locales/fr.json?v=189",
  "/locales/it.json?v=189",
  "/locales/de.json?v=189",
  "/locales/zh-CN.json?v=189",
  "/portal-layer.js?v=189",
  "/shared-utils.js?v=189",
  "/user-identity-resolver.js?v=189",
  "/user-associations-ui.js?v=189",
  "/travel-engine.js?v=189",
  "/qt-planning-engine.js?v=189",
  "/qt-planning-export.js?v=189",
  "/qt-planning-f39.js?v=189",
  "/report-studio.js?v=189",
  "/vehicles.js?v=189",
  "/countries.js?v=189",
  "/data.js?v=189",
  "/maps.js?v=189",
  "/calendar.js?v=189",
  "/drive.js?v=189",
  "/report.js?v=189",
  "/report-sections.js?v=189",
  "/api.js?v=189",
  "/audio-source.js?v=189",
  "/field-dictation.js?v=189",
  "/minutes.js?v=189",
  "/pro-annual.js?v=189",
  "/checklists.js?v=189",
  "/pro-bi.js?v=189",
  "/actions-log.js?v=189",
  "/card-relations.js?v=189",
  "/user-admin.js?v=189",
  "/pro.js?v=189",
  "/personal-map.js?v=189",
  "/splitwise.js?v=189",
  "/journey.js?v=189",
  "/mobile-export.js?v=189",
  "/notifications.js?v=189",
  "/card-presentation.js?v=189",
  "/mobile-shell.js?v=189",
  "/doc-editor.js?v=189",
  "/event-hovercard.js?v=189",
  "/pm.css?v=189",
  "/pm-hub.js?v=189",
  "/bizagi-core.js?v=189",
  "/bizagi-pro.js?v=189",
  "/bizagi-pro.css?v=189",
  "/mindmap-core.js?v=189",
  "/mindmap.js?v=189",
  "/mindmap.css?v=189",
  "/agenda-core.js?v=189",
  "/agenda.js?v=189",
  "/rec-guard.js?v=189",
  "/agenda.css?v=189",
  "/notebook-core.js?v=189",
  "/meeting-notebook.js?v=189",
  "/notebook.css?v=189",
  "/pm-hub-filters.js?v=189",
  "/desktop-sidebar.js?v=189",
  "/desktop-sidebar.css?v=189",
  "/board-columns.js?v=189",
  "/board-columns.css?v=189",
  "/billing.js?v=189",
  "/billing.css?v=189",
  "/whatsapp.css?v=189",
  "/nova.css?v=189",
  "/nova.js?v=189",
  "/whatsapp-copilot.js?v=189",
  "/ai-chat.js?v=189",
  "/ai-chat.css?v=189",
  "/field-dictation.css?v=189",
  "/gcal-auto.js?v=189",
  "/storage-meter.js?v=189",
  "/billing-admin.js?v=189",
  "/brand-admin.js?v=189",
  "/landing-pricing.js?v=189",
  "/pm-deps.js?v=189",
  "/pm-calendar.js?v=189",
  "/pm-templates.js?v=189",
  "/pm-capacity.js?v=189",
  "/pm-myday.js?v=189",
  "/pm-automations.js?v=189",
  "/pm-ai.js?v=189",
  "/pm-raid.js?v=189",
  "/pm-trash.js?v=189",
  "/admin-profile-edit.js?v=189",
  "/app.js?v=189",
  "/manifest.webmanifest?v=189",
  "/icons/icon-192.png?v=189",
  "/icons/icon-512.png?v=189",
  "/icons/icon.svg?v=189"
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
