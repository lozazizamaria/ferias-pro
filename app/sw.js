/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v198";
const DATA_CACHE = "my-plan-data-v198";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=198",
  "/qt-planning.css?v=198",
  "/report-studio.css?v=198",
  "/sobre.css?v=198",
  "/sobre.js?v=198",
  "/i18n.js?v=198",
  "/save-feedback.js?v=198",
  "/card-share.js?v=198",
  "/locales/pt-BR.json?v=198",
  "/locales/en-US.json?v=198",
  "/locales/es.json?v=198",
  "/locales/fr.json?v=198",
  "/locales/it.json?v=198",
  "/locales/de.json?v=198",
  "/locales/zh-CN.json?v=198",
  "/portal-layer.js?v=198",
  "/shared-utils.js?v=198",
  "/user-identity-resolver.js?v=198",
  "/user-associations-ui.js?v=198",
  "/travel-engine.js?v=198",
  "/qt-planning-engine.js?v=198",
  "/qt-planning-export.js?v=198",
  "/qt-planning-f39.js?v=198",
  "/report-studio.js?v=198",
  "/vehicles.js?v=198",
  "/countries.js?v=198",
  "/data.js?v=198",
  "/maps.js?v=198",
  "/calendar.js?v=198",
  "/drive.js?v=198",
  "/report.js?v=198",
  "/report-sections.js?v=198",
  "/api.js?v=198",
  "/audio-source.js?v=198",
  "/field-dictation.js?v=198",
  "/minutes.js?v=198",
  "/pro-annual.js?v=198",
  "/date-range-picker.js?v=198",
  "/diagram-share.js?v=198",
  "/checklists.js?v=198",
  "/pro-bi.js?v=198",
  "/actions-log.js?v=198",
  "/card-relations.js?v=198",
  "/user-admin.js?v=198",
  "/pro.js?v=198",
  "/personal-map.js?v=198",
  "/splitwise.js?v=198",
  "/journey.js?v=198",
  "/mobile-export.js?v=198",
  "/notifications.js?v=198",
  "/card-presentation.js?v=198",
  "/mobile-shell.js?v=198",
  "/doc-editor.js?v=198",
  "/event-hovercard.js?v=198",
  "/pm.css?v=198",
  "/pm-hub.js?v=198",
  "/bizagi-core.js?v=198",
  "/bizagi-pro.js?v=198",
  "/bizagi-pro.css?v=198",
  "/mindmap-core.js?v=198",
  "/mindmap.js?v=198",
  "/mindmap.css?v=198",
  "/agenda-core.js?v=198",
  "/agenda.js?v=198",
  "/rec-guard.js?v=198",
  "/agenda.css?v=198",
  "/notebook-core.js?v=198",
  "/meeting-notebook.js?v=198",
  "/notebook.css?v=198",
  "/pm-hub-filters.js?v=198",
  "/desktop-sidebar.js?v=198",
  "/desktop-sidebar.css?v=198",
  "/board-columns.js?v=198",
  "/board-columns.css?v=198",
  "/billing.js?v=198",
  "/billing.css?v=198",
  "/whatsapp.css?v=198",
  "/nova.css?v=198",
  "/nova.js?v=198",
  "/whatsapp-copilot.js?v=198",
  "/ai-chat.js?v=198",
  "/ai-chat.css?v=198",
  "/field-dictation.css?v=198",
  "/gcal-auto.js?v=198",
  "/storage-meter.js?v=198",
  "/billing-admin.js?v=198",
  "/brand-admin.js?v=198",
  "/landing-pricing.js?v=198",
  "/pm-deps.js?v=198",
  "/pm-calendar.js?v=198",
  "/pm-templates.js?v=198",
  "/pm-capacity.js?v=198",
  "/pm-myday.js?v=198",
  "/pm-automations.js?v=198",
  "/pm-ai.js?v=198",
  "/pm-raid.js?v=198",
  "/pm-trash.js?v=198",
  "/admin-profile-edit.js?v=198",
  "/app.js?v=198",
  "/manifest.webmanifest?v=198",
  "/icons/icon-192.png?v=198",
  "/icons/icon-512.png?v=198",
  "/icons/icon.svg?v=198"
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
