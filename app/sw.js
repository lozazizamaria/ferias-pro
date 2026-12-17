/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v192";
const DATA_CACHE = "my-plan-data-v192";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=192",
  "/qt-planning.css?v=192",
  "/report-studio.css?v=192",
  "/sobre.css?v=192",
  "/sobre.js?v=192",
  "/i18n.js?v=192",
  "/save-feedback.js?v=192",
  "/card-share.js?v=192",
  "/locales/pt-BR.json?v=192",
  "/locales/en-US.json?v=192",
  "/locales/es.json?v=192",
  "/locales/fr.json?v=192",
  "/locales/it.json?v=192",
  "/locales/de.json?v=192",
  "/locales/zh-CN.json?v=192",
  "/portal-layer.js?v=192",
  "/shared-utils.js?v=192",
  "/user-identity-resolver.js?v=192",
  "/user-associations-ui.js?v=192",
  "/travel-engine.js?v=192",
  "/qt-planning-engine.js?v=192",
  "/qt-planning-export.js?v=192",
  "/qt-planning-f39.js?v=192",
  "/report-studio.js?v=192",
  "/vehicles.js?v=192",
  "/countries.js?v=192",
  "/data.js?v=192",
  "/maps.js?v=192",
  "/calendar.js?v=192",
  "/drive.js?v=192",
  "/report.js?v=192",
  "/report-sections.js?v=192",
  "/api.js?v=192",
  "/audio-source.js?v=192",
  "/field-dictation.js?v=192",
  "/minutes.js?v=192",
  "/pro-annual.js?v=192",
  "/date-range-picker.js?v=192",
  "/diagram-share.js?v=192",
  "/checklists.js?v=192",
  "/pro-bi.js?v=192",
  "/actions-log.js?v=192",
  "/card-relations.js?v=192",
  "/user-admin.js?v=192",
  "/pro.js?v=192",
  "/personal-map.js?v=192",
  "/splitwise.js?v=192",
  "/journey.js?v=192",
  "/mobile-export.js?v=192",
  "/notifications.js?v=192",
  "/card-presentation.js?v=192",
  "/mobile-shell.js?v=192",
  "/doc-editor.js?v=192",
  "/event-hovercard.js?v=192",
  "/pm.css?v=192",
  "/pm-hub.js?v=192",
  "/bizagi-core.js?v=192",
  "/bizagi-pro.js?v=192",
  "/bizagi-pro.css?v=192",
  "/mindmap-core.js?v=192",
  "/mindmap.js?v=192",
  "/mindmap.css?v=192",
  "/agenda-core.js?v=192",
  "/agenda.js?v=192",
  "/rec-guard.js?v=192",
  "/agenda.css?v=192",
  "/notebook-core.js?v=192",
  "/meeting-notebook.js?v=192",
  "/notebook.css?v=192",
  "/pm-hub-filters.js?v=192",
  "/desktop-sidebar.js?v=192",
  "/desktop-sidebar.css?v=192",
  "/board-columns.js?v=192",
  "/board-columns.css?v=192",
  "/billing.js?v=192",
  "/billing.css?v=192",
  "/whatsapp.css?v=192",
  "/nova.css?v=192",
  "/nova.js?v=192",
  "/whatsapp-copilot.js?v=192",
  "/ai-chat.js?v=192",
  "/ai-chat.css?v=192",
  "/field-dictation.css?v=192",
  "/gcal-auto.js?v=192",
  "/storage-meter.js?v=192",
  "/billing-admin.js?v=192",
  "/brand-admin.js?v=192",
  "/landing-pricing.js?v=192",
  "/pm-deps.js?v=192",
  "/pm-calendar.js?v=192",
  "/pm-templates.js?v=192",
  "/pm-capacity.js?v=192",
  "/pm-myday.js?v=192",
  "/pm-automations.js?v=192",
  "/pm-ai.js?v=192",
  "/pm-raid.js?v=192",
  "/pm-trash.js?v=192",
  "/admin-profile-edit.js?v=192",
  "/app.js?v=192",
  "/manifest.webmanifest?v=192",
  "/icons/icon-192.png?v=192",
  "/icons/icon-512.png?v=192",
  "/icons/icon.svg?v=192"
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
