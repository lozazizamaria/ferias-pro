/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v176";
const DATA_CACHE = "my-plan-data-v176";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=176",
  "/qt-planning.css?v=176",
  "/report-studio.css?v=176",
  "/sobre.css?v=176",
  "/sobre.js?v=176",
  "/i18n.js?v=176",
  "/save-feedback.js?v=176",
  "/card-share.js?v=176",
  "/locales/pt-BR.json?v=176",
  "/locales/en-US.json?v=176",
  "/locales/es.json?v=176",
  "/locales/fr.json?v=176",
  "/locales/it.json?v=176",
  "/locales/de.json?v=176",
  "/locales/zh-CN.json?v=176",
  "/portal-layer.js?v=176",
  "/shared-utils.js?v=176",
  "/user-identity-resolver.js?v=176",
  "/user-associations-ui.js?v=176",
  "/travel-engine.js?v=176",
  "/qt-planning-engine.js?v=176",
  "/qt-planning-export.js?v=176",
  "/qt-planning-f39.js?v=176",
  "/report-studio.js?v=176",
  "/vehicles.js?v=176",
  "/countries.js?v=176",
  "/data.js?v=176",
  "/maps.js?v=176",
  "/calendar.js?v=176",
  "/drive.js?v=176",
  "/report.js?v=176",
  "/report-sections.js?v=176",
  "/api.js?v=176",
  "/audio-source.js?v=176",
  "/field-dictation.js?v=176",
  "/minutes.js?v=176",
  "/pro-annual.js?v=176",
  "/checklists.js?v=176",
  "/pro-bi.js?v=176",
  "/actions-log.js?v=176",
  "/card-relations.js?v=176",
  "/user-admin.js?v=176",
  "/pro.js?v=176",
  "/personal-map.js?v=176",
  "/splitwise.js?v=176",
  "/journey.js?v=176",
  "/mobile-export.js?v=176",
  "/notifications.js?v=176",
  "/card-presentation.js?v=176",
  "/mobile-shell.js?v=176",
  "/doc-editor.js?v=176",
  "/event-hovercard.js?v=176",
  "/pm.css?v=176",
  "/pm-hub.js?v=176",
  "/bizagi-core.js?v=176",
  "/bizagi-pro.js?v=176",
  "/bizagi-pro.css?v=176",
  "/mindmap-core.js?v=176",
  "/mindmap.js?v=176",
  "/mindmap.css?v=176",
  "/agenda-core.js?v=176",
  "/agenda.js?v=176",
  "/rec-guard.js?v=176",
  "/agenda.css?v=176",
  "/notebook-core.js?v=176",
  "/meeting-notebook.js?v=176",
  "/notebook.css?v=176",
  "/pm-hub-filters.js?v=176",
  "/desktop-sidebar.js?v=176",
  "/desktop-sidebar.css?v=176",
  "/board-columns.js?v=176",
  "/board-columns.css?v=176",
  "/billing.js?v=176",
  "/billing.css?v=176",
  "/whatsapp.css?v=176",
  "/nova.css?v=176",
  "/nova.js?v=176",
  "/whatsapp-copilot.js?v=176",
  "/ai-chat.js?v=176",
  "/ai-chat.css?v=176",
  "/field-dictation.css?v=176",
  "/gcal-auto.js?v=176",
  "/storage-meter.js?v=176",
  "/billing-admin.js?v=176",
  "/brand-admin.js?v=176",
  "/landing-pricing.js?v=176",
  "/pm-deps.js?v=176",
  "/pm-calendar.js?v=176",
  "/pm-templates.js?v=176",
  "/pm-capacity.js?v=176",
  "/pm-myday.js?v=176",
  "/pm-automations.js?v=176",
  "/pm-ai.js?v=176",
  "/pm-raid.js?v=176",
  "/pm-trash.js?v=176",
  "/admin-profile-edit.js?v=176",
  "/app.js?v=176",
  "/manifest.webmanifest?v=176",
  "/icons/icon-192.png?v=176",
  "/icons/icon-512.png?v=176",
  "/icons/icon.svg?v=176"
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
