/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v187";
const DATA_CACHE = "my-plan-data-v187";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=187",
  "/qt-planning.css?v=187",
  "/report-studio.css?v=187",
  "/sobre.css?v=187",
  "/sobre.js?v=187",
  "/i18n.js?v=187",
  "/save-feedback.js?v=187",
  "/card-share.js?v=187",
  "/locales/pt-BR.json?v=187",
  "/locales/en-US.json?v=187",
  "/locales/es.json?v=187",
  "/locales/fr.json?v=187",
  "/locales/it.json?v=187",
  "/locales/de.json?v=187",
  "/locales/zh-CN.json?v=187",
  "/portal-layer.js?v=187",
  "/shared-utils.js?v=187",
  "/user-identity-resolver.js?v=187",
  "/user-associations-ui.js?v=187",
  "/travel-engine.js?v=187",
  "/qt-planning-engine.js?v=187",
  "/qt-planning-export.js?v=187",
  "/qt-planning-f39.js?v=187",
  "/report-studio.js?v=187",
  "/vehicles.js?v=187",
  "/countries.js?v=187",
  "/data.js?v=187",
  "/maps.js?v=187",
  "/calendar.js?v=187",
  "/drive.js?v=187",
  "/report.js?v=187",
  "/report-sections.js?v=187",
  "/api.js?v=187",
  "/audio-source.js?v=187",
  "/field-dictation.js?v=187",
  "/minutes.js?v=187",
  "/pro-annual.js?v=187",
  "/checklists.js?v=187",
  "/pro-bi.js?v=187",
  "/actions-log.js?v=187",
  "/card-relations.js?v=187",
  "/user-admin.js?v=187",
  "/pro.js?v=187",
  "/personal-map.js?v=187",
  "/splitwise.js?v=187",
  "/journey.js?v=187",
  "/mobile-export.js?v=187",
  "/notifications.js?v=187",
  "/card-presentation.js?v=187",
  "/mobile-shell.js?v=187",
  "/doc-editor.js?v=187",
  "/event-hovercard.js?v=187",
  "/pm.css?v=187",
  "/pm-hub.js?v=187",
  "/bizagi-core.js?v=187",
  "/bizagi-pro.js?v=187",
  "/bizagi-pro.css?v=187",
  "/mindmap-core.js?v=187",
  "/mindmap.js?v=187",
  "/mindmap.css?v=187",
  "/agenda-core.js?v=187",
  "/agenda.js?v=187",
  "/rec-guard.js?v=187",
  "/agenda.css?v=187",
  "/notebook-core.js?v=187",
  "/meeting-notebook.js?v=187",
  "/notebook.css?v=187",
  "/pm-hub-filters.js?v=187",
  "/desktop-sidebar.js?v=187",
  "/desktop-sidebar.css?v=187",
  "/board-columns.js?v=187",
  "/board-columns.css?v=187",
  "/billing.js?v=187",
  "/billing.css?v=187",
  "/whatsapp.css?v=187",
  "/nova.css?v=187",
  "/nova.js?v=187",
  "/whatsapp-copilot.js?v=187",
  "/ai-chat.js?v=187",
  "/ai-chat.css?v=187",
  "/field-dictation.css?v=187",
  "/gcal-auto.js?v=187",
  "/storage-meter.js?v=187",
  "/billing-admin.js?v=187",
  "/brand-admin.js?v=187",
  "/landing-pricing.js?v=187",
  "/pm-deps.js?v=187",
  "/pm-calendar.js?v=187",
  "/pm-templates.js?v=187",
  "/pm-capacity.js?v=187",
  "/pm-myday.js?v=187",
  "/pm-automations.js?v=187",
  "/pm-ai.js?v=187",
  "/pm-raid.js?v=187",
  "/pm-trash.js?v=187",
  "/admin-profile-edit.js?v=187",
  "/app.js?v=187",
  "/manifest.webmanifest?v=187",
  "/icons/icon-192.png?v=187",
  "/icons/icon-512.png?v=187",
  "/icons/icon.svg?v=187"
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
