/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v203";
const DATA_CACHE = "my-plan-data-v203";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=203",
  "/qt-planning.css?v=203",
  "/report-studio.css?v=203",
  "/sobre.css?v=203",
  "/sobre.js?v=203",
  "/i18n.js?v=203",
  "/save-feedback.js?v=203",
  "/card-share.js?v=203",
  "/locales/pt-BR.json?v=203",
  "/locales/en-US.json?v=203",
  "/locales/es.json?v=203",
  "/locales/fr.json?v=203",
  "/locales/it.json?v=203",
  "/locales/de.json?v=203",
  "/locales/zh-CN.json?v=203",
  "/portal-layer.js?v=203",
  "/shared-utils.js?v=203",
  "/user-identity-resolver.js?v=203",
  "/user-associations-ui.js?v=203",
  "/travel-engine.js?v=203",
  "/qt-planning-engine.js?v=203",
  "/qt-planning-export.js?v=203",
  "/qt-planning-f39.js?v=203",
  "/report-studio.js?v=203",
  "/vehicles.js?v=203",
  "/countries.js?v=203",
  "/data.js?v=203",
  "/maps.js?v=203",
  "/calendar.js?v=203",
  "/drive.js?v=203",
  "/report.js?v=203",
  "/report-sections.js?v=203",
  "/api.js?v=203",
  "/audio-source.js?v=203",
  "/field-dictation.js?v=203",
  "/minutes.js?v=203",
  "/pro-annual.js?v=203",
  "/date-range-picker.js?v=203",
  "/diagram-share.js?v=203",
  "/checklists.js?v=203",
  "/pro-bi.js?v=203",
  "/actions-log.js?v=203",
  "/card-relations.js?v=203",
  "/linked-items.js?v=203",
  "/user-admin.js?v=203",
  "/pro.js?v=203",
  "/personal-map.js?v=203",
  "/splitwise.js?v=203",
  "/journey.js?v=203",
  "/mobile-export.js?v=203",
  "/notifications.js?v=203",
  "/card-presentation.js?v=203",
  "/mobile-shell.js?v=203",
  "/doc-editor.js?v=203",
  "/event-hovercard.js?v=203",
  "/pm.css?v=203",
  "/pm-hub.js?v=203",
  "/bizagi-core.js?v=203",
  "/bizagi-pro.js?v=203",
  "/bizagi-pro.css?v=203",
  "/mindmap-core.js?v=203",
  "/mindmap.js?v=203",
  "/mindmap.css?v=203",
  "/agenda-core.js?v=203",
  "/agenda.js?v=203",
  "/rec-guard.js?v=203",
  "/agenda.css?v=203",
  "/notebook-core.js?v=203",
  "/meeting-notebook.js?v=203",
  "/notebook.css?v=203",
  "/pm-hub-filters.js?v=203",
  "/desktop-sidebar.js?v=203",
  "/desktop-sidebar.css?v=203",
  "/board-columns.js?v=203",
  "/board-columns.css?v=203",
  "/billing.js?v=203",
  "/billing.css?v=203",
  "/whatsapp.css?v=203",
  "/nova.css?v=203",
  "/nova.js?v=203",
  "/whatsapp-copilot.js?v=203",
  "/ai-chat.js?v=203",
  "/ai-chat.css?v=203",
  "/field-dictation.css?v=203",
  "/gcal-auto.js?v=203",
  "/storage-meter.js?v=203",
  "/billing-admin.js?v=203",
  "/brand-admin.js?v=203",
  "/ziza-look-admin.js?v=203",
  "/landing-pricing.js?v=203",
  "/pm-deps.js?v=203",
  "/pm-calendar.js?v=203",
  "/pm-templates.js?v=203",
  "/pm-capacity.js?v=203",
  "/pm-myday.js?v=203",
  "/pm-automations.js?v=203",
  "/pm-ai.js?v=203",
  "/pm-raid.js?v=203",
  "/pm-trash.js?v=203",
  "/admin-profile-edit.js?v=203",
  "/app.js?v=203",
  "/manifest.webmanifest?v=203",
  "/icons/icon-192.png?v=203",
  "/icons/icon-512.png?v=203",
  "/icons/icon.svg?v=203"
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
