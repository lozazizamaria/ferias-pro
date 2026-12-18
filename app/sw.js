/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v207";
const DATA_CACHE = "my-plan-data-v207";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=207",
  "/qt-planning.css?v=207",
  "/report-studio.css?v=207",
  "/sobre.css?v=207",
  "/sobre.js?v=207",
  "/i18n.js?v=207",
  "/save-feedback.js?v=207",
  "/card-share.js?v=207",
  "/locales/pt-BR.json?v=207",
  "/locales/en-US.json?v=207",
  "/locales/es.json?v=207",
  "/locales/fr.json?v=207",
  "/locales/it.json?v=207",
  "/locales/de.json?v=207",
  "/locales/zh-CN.json?v=207",
  "/portal-layer.js?v=207",
  "/shared-utils.js?v=207",
  "/user-identity-resolver.js?v=207",
  "/user-associations-ui.js?v=207",
  "/travel-engine.js?v=207",
  "/qt-planning-engine.js?v=207",
  "/qt-planning-export.js?v=207",
  "/qt-planning-f39.js?v=207",
  "/report-studio.js?v=207",
  "/vehicles.js?v=207",
  "/countries.js?v=207",
  "/data.js?v=207",
  "/maps.js?v=207",
  "/calendar.js?v=207",
  "/drive.js?v=207",
  "/report.js?v=207",
  "/report-sections.js?v=207",
  "/api.js?v=207",
  "/audio-source.js?v=207",
  "/field-dictation.js?v=207",
  "/minutes.js?v=207",
  "/pro-annual.js?v=207",
  "/date-range-picker.js?v=207",
  "/diagram-share.js?v=207",
  "/checklists.js?v=207",
  "/pro-bi.js?v=207",
  "/actions-log.js?v=207",
  "/card-relations.js?v=207",
  "/linked-items.js?v=207",
  "/user-admin.js?v=207",
  "/pro.js?v=207",
  "/personal-map.js?v=207",
  "/splitwise.js?v=207",
  "/journey.js?v=207",
  "/mobile-export.js?v=207",
  "/notifications.js?v=207",
  "/card-presentation.js?v=207",
  "/mobile-shell.js?v=207",
  "/doc-editor.js?v=207",
  "/event-hovercard.js?v=207",
  "/pm.css?v=207",
  "/pm-hub.js?v=207",
  "/bizagi-core.js?v=207",
  "/bizagi-pro.js?v=207",
  "/bizagi-pro.css?v=207",
  "/mindmap-core.js?v=207",
  "/mindmap.js?v=207",
  "/mindmap.css?v=207",
  "/agenda-core.js?v=207",
  "/agenda.js?v=207",
  "/rec-guard.js?v=207",
  "/agenda.css?v=207",
  "/notebook-core.js?v=207",
  "/meeting-notebook.js?v=207",
  "/notebook.css?v=207",
  "/pm-hub-filters.js?v=207",
  "/desktop-sidebar.js?v=207",
  "/desktop-sidebar.css?v=207",
  "/board-columns.js?v=207",
  "/board-columns.css?v=207",
  "/billing.js?v=207",
  "/billing.css?v=207",
  "/whatsapp.css?v=207",
  "/nova.css?v=207",
  "/nova.js?v=207",
  "/whatsapp-copilot.js?v=207",
  "/ai-chat.js?v=207",
  "/ai-chat.css?v=207",
  "/field-dictation.css?v=207",
  "/gcal-auto.js?v=207",
  "/storage-meter.js?v=207",
  "/billing-admin.js?v=207",
  "/brand-admin.js?v=207",
  "/ziza-look-admin.js?v=207",
  "/landing-pricing.js?v=207",
  "/pm-deps.js?v=207",
  "/pm-calendar.js?v=207",
  "/pm-templates.js?v=207",
  "/pm-capacity.js?v=207",
  "/pm-myday.js?v=207",
  "/pm-automations.js?v=207",
  "/pm-ai.js?v=207",
  "/pm-raid.js?v=207",
  "/pm-trash.js?v=207",
  "/admin-profile-edit.js?v=207",
  "/app.js?v=207",
  "/manifest.webmanifest?v=207",
  "/icons/icon-192.png?v=207",
  "/icons/icon-512.png?v=207",
  "/icons/icon.svg?v=207"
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
