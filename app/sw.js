/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v182";
const DATA_CACHE = "my-plan-data-v182";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=182",
  "/qt-planning.css?v=182",
  "/report-studio.css?v=182",
  "/sobre.css?v=182",
  "/sobre.js?v=182",
  "/i18n.js?v=182",
  "/save-feedback.js?v=182",
  "/card-share.js?v=182",
  "/locales/pt-BR.json?v=182",
  "/locales/en-US.json?v=182",
  "/locales/es.json?v=182",
  "/locales/fr.json?v=182",
  "/locales/it.json?v=182",
  "/locales/de.json?v=182",
  "/locales/zh-CN.json?v=182",
  "/portal-layer.js?v=182",
  "/shared-utils.js?v=182",
  "/user-identity-resolver.js?v=182",
  "/user-associations-ui.js?v=182",
  "/travel-engine.js?v=182",
  "/qt-planning-engine.js?v=182",
  "/qt-planning-export.js?v=182",
  "/qt-planning-f39.js?v=182",
  "/report-studio.js?v=182",
  "/vehicles.js?v=182",
  "/countries.js?v=182",
  "/data.js?v=182",
  "/maps.js?v=182",
  "/calendar.js?v=182",
  "/drive.js?v=182",
  "/report.js?v=182",
  "/report-sections.js?v=182",
  "/api.js?v=182",
  "/audio-source.js?v=182",
  "/field-dictation.js?v=182",
  "/minutes.js?v=182",
  "/pro-annual.js?v=182",
  "/checklists.js?v=182",
  "/pro-bi.js?v=182",
  "/actions-log.js?v=182",
  "/card-relations.js?v=182",
  "/user-admin.js?v=182",
  "/pro.js?v=182",
  "/personal-map.js?v=182",
  "/splitwise.js?v=182",
  "/journey.js?v=182",
  "/mobile-export.js?v=182",
  "/notifications.js?v=182",
  "/card-presentation.js?v=182",
  "/mobile-shell.js?v=182",
  "/doc-editor.js?v=182",
  "/event-hovercard.js?v=182",
  "/pm.css?v=182",
  "/pm-hub.js?v=182",
  "/bizagi-core.js?v=182",
  "/bizagi-pro.js?v=182",
  "/bizagi-pro.css?v=182",
  "/mindmap-core.js?v=182",
  "/mindmap.js?v=182",
  "/mindmap.css?v=182",
  "/agenda-core.js?v=182",
  "/agenda.js?v=182",
  "/rec-guard.js?v=182",
  "/agenda.css?v=182",
  "/notebook-core.js?v=182",
  "/meeting-notebook.js?v=182",
  "/notebook.css?v=182",
  "/pm-hub-filters.js?v=182",
  "/desktop-sidebar.js?v=182",
  "/desktop-sidebar.css?v=182",
  "/board-columns.js?v=182",
  "/board-columns.css?v=182",
  "/billing.js?v=182",
  "/billing.css?v=182",
  "/whatsapp.css?v=182",
  "/nova.css?v=182",
  "/nova.js?v=182",
  "/whatsapp-copilot.js?v=182",
  "/ai-chat.js?v=182",
  "/ai-chat.css?v=182",
  "/field-dictation.css?v=182",
  "/gcal-auto.js?v=182",
  "/storage-meter.js?v=182",
  "/billing-admin.js?v=182",
  "/brand-admin.js?v=182",
  "/landing-pricing.js?v=182",
  "/pm-deps.js?v=182",
  "/pm-calendar.js?v=182",
  "/pm-templates.js?v=182",
  "/pm-capacity.js?v=182",
  "/pm-myday.js?v=182",
  "/pm-automations.js?v=182",
  "/pm-ai.js?v=182",
  "/pm-raid.js?v=182",
  "/pm-trash.js?v=182",
  "/admin-profile-edit.js?v=182",
  "/app.js?v=182",
  "/manifest.webmanifest?v=182",
  "/icons/icon-192.png?v=182",
  "/icons/icon-512.png?v=182",
  "/icons/icon.svg?v=182"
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
