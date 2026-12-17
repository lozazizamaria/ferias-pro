/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v197";
const DATA_CACHE = "my-plan-data-v197";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=197",
  "/qt-planning.css?v=197",
  "/report-studio.css?v=197",
  "/sobre.css?v=197",
  "/sobre.js?v=197",
  "/i18n.js?v=197",
  "/save-feedback.js?v=197",
  "/card-share.js?v=197",
  "/locales/pt-BR.json?v=197",
  "/locales/en-US.json?v=197",
  "/locales/es.json?v=197",
  "/locales/fr.json?v=197",
  "/locales/it.json?v=197",
  "/locales/de.json?v=197",
  "/locales/zh-CN.json?v=197",
  "/portal-layer.js?v=197",
  "/shared-utils.js?v=197",
  "/user-identity-resolver.js?v=197",
  "/user-associations-ui.js?v=197",
  "/travel-engine.js?v=197",
  "/qt-planning-engine.js?v=197",
  "/qt-planning-export.js?v=197",
  "/qt-planning-f39.js?v=197",
  "/report-studio.js?v=197",
  "/vehicles.js?v=197",
  "/countries.js?v=197",
  "/data.js?v=197",
  "/maps.js?v=197",
  "/calendar.js?v=197",
  "/drive.js?v=197",
  "/report.js?v=197",
  "/report-sections.js?v=197",
  "/api.js?v=197",
  "/audio-source.js?v=197",
  "/field-dictation.js?v=197",
  "/minutes.js?v=197",
  "/pro-annual.js?v=197",
  "/date-range-picker.js?v=197",
  "/diagram-share.js?v=197",
  "/checklists.js?v=197",
  "/pro-bi.js?v=197",
  "/actions-log.js?v=197",
  "/card-relations.js?v=197",
  "/user-admin.js?v=197",
  "/pro.js?v=197",
  "/personal-map.js?v=197",
  "/splitwise.js?v=197",
  "/journey.js?v=197",
  "/mobile-export.js?v=197",
  "/notifications.js?v=197",
  "/card-presentation.js?v=197",
  "/mobile-shell.js?v=197",
  "/doc-editor.js?v=197",
  "/event-hovercard.js?v=197",
  "/pm.css?v=197",
  "/pm-hub.js?v=197",
  "/bizagi-core.js?v=197",
  "/bizagi-pro.js?v=197",
  "/bizagi-pro.css?v=197",
  "/mindmap-core.js?v=197",
  "/mindmap.js?v=197",
  "/mindmap.css?v=197",
  "/agenda-core.js?v=197",
  "/agenda.js?v=197",
  "/rec-guard.js?v=197",
  "/agenda.css?v=197",
  "/notebook-core.js?v=197",
  "/meeting-notebook.js?v=197",
  "/notebook.css?v=197",
  "/pm-hub-filters.js?v=197",
  "/desktop-sidebar.js?v=197",
  "/desktop-sidebar.css?v=197",
  "/board-columns.js?v=197",
  "/board-columns.css?v=197",
  "/billing.js?v=197",
  "/billing.css?v=197",
  "/whatsapp.css?v=197",
  "/nova.css?v=197",
  "/nova.js?v=197",
  "/whatsapp-copilot.js?v=197",
  "/ai-chat.js?v=197",
  "/ai-chat.css?v=197",
  "/field-dictation.css?v=197",
  "/gcal-auto.js?v=197",
  "/storage-meter.js?v=197",
  "/billing-admin.js?v=197",
  "/brand-admin.js?v=197",
  "/landing-pricing.js?v=197",
  "/pm-deps.js?v=197",
  "/pm-calendar.js?v=197",
  "/pm-templates.js?v=197",
  "/pm-capacity.js?v=197",
  "/pm-myday.js?v=197",
  "/pm-automations.js?v=197",
  "/pm-ai.js?v=197",
  "/pm-raid.js?v=197",
  "/pm-trash.js?v=197",
  "/admin-profile-edit.js?v=197",
  "/app.js?v=197",
  "/manifest.webmanifest?v=197",
  "/icons/icon-192.png?v=197",
  "/icons/icon-512.png?v=197",
  "/icons/icon.svg?v=197"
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
