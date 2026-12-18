/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v202";
const DATA_CACHE = "my-plan-data-v202";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=202",
  "/qt-planning.css?v=202",
  "/report-studio.css?v=202",
  "/sobre.css?v=202",
  "/sobre.js?v=202",
  "/i18n.js?v=202",
  "/save-feedback.js?v=202",
  "/card-share.js?v=202",
  "/locales/pt-BR.json?v=202",
  "/locales/en-US.json?v=202",
  "/locales/es.json?v=202",
  "/locales/fr.json?v=202",
  "/locales/it.json?v=202",
  "/locales/de.json?v=202",
  "/locales/zh-CN.json?v=202",
  "/portal-layer.js?v=202",
  "/shared-utils.js?v=202",
  "/user-identity-resolver.js?v=202",
  "/user-associations-ui.js?v=202",
  "/travel-engine.js?v=202",
  "/qt-planning-engine.js?v=202",
  "/qt-planning-export.js?v=202",
  "/qt-planning-f39.js?v=202",
  "/report-studio.js?v=202",
  "/vehicles.js?v=202",
  "/countries.js?v=202",
  "/data.js?v=202",
  "/maps.js?v=202",
  "/calendar.js?v=202",
  "/drive.js?v=202",
  "/report.js?v=202",
  "/report-sections.js?v=202",
  "/api.js?v=202",
  "/audio-source.js?v=202",
  "/field-dictation.js?v=202",
  "/minutes.js?v=202",
  "/pro-annual.js?v=202",
  "/date-range-picker.js?v=202",
  "/diagram-share.js?v=202",
  "/checklists.js?v=202",
  "/pro-bi.js?v=202",
  "/actions-log.js?v=202",
  "/card-relations.js?v=202",
  "/linked-items.js?v=202",
  "/user-admin.js?v=202",
  "/pro.js?v=202",
  "/personal-map.js?v=202",
  "/splitwise.js?v=202",
  "/journey.js?v=202",
  "/mobile-export.js?v=202",
  "/notifications.js?v=202",
  "/card-presentation.js?v=202",
  "/mobile-shell.js?v=202",
  "/doc-editor.js?v=202",
  "/event-hovercard.js?v=202",
  "/pm.css?v=202",
  "/pm-hub.js?v=202",
  "/bizagi-core.js?v=202",
  "/bizagi-pro.js?v=202",
  "/bizagi-pro.css?v=202",
  "/mindmap-core.js?v=202",
  "/mindmap.js?v=202",
  "/mindmap.css?v=202",
  "/agenda-core.js?v=202",
  "/agenda.js?v=202",
  "/rec-guard.js?v=202",
  "/agenda.css?v=202",
  "/notebook-core.js?v=202",
  "/meeting-notebook.js?v=202",
  "/notebook.css?v=202",
  "/pm-hub-filters.js?v=202",
  "/desktop-sidebar.js?v=202",
  "/desktop-sidebar.css?v=202",
  "/board-columns.js?v=202",
  "/board-columns.css?v=202",
  "/billing.js?v=202",
  "/billing.css?v=202",
  "/whatsapp.css?v=202",
  "/nova.css?v=202",
  "/nova.js?v=202",
  "/whatsapp-copilot.js?v=202",
  "/ai-chat.js?v=202",
  "/ai-chat.css?v=202",
  "/field-dictation.css?v=202",
  "/gcal-auto.js?v=202",
  "/storage-meter.js?v=202",
  "/billing-admin.js?v=202",
  "/brand-admin.js?v=202",
  "/ziza-look-admin.js?v=202",
  "/landing-pricing.js?v=202",
  "/pm-deps.js?v=202",
  "/pm-calendar.js?v=202",
  "/pm-templates.js?v=202",
  "/pm-capacity.js?v=202",
  "/pm-myday.js?v=202",
  "/pm-automations.js?v=202",
  "/pm-ai.js?v=202",
  "/pm-raid.js?v=202",
  "/pm-trash.js?v=202",
  "/admin-profile-edit.js?v=202",
  "/app.js?v=202",
  "/manifest.webmanifest?v=202",
  "/icons/icon-192.png?v=202",
  "/icons/icon-512.png?v=202",
  "/icons/icon.svg?v=202"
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
