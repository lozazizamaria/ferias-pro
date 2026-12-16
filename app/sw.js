/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v184";
const DATA_CACHE = "my-plan-data-v184";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=184",
  "/qt-planning.css?v=184",
  "/report-studio.css?v=184",
  "/sobre.css?v=184",
  "/sobre.js?v=184",
  "/i18n.js?v=184",
  "/save-feedback.js?v=184",
  "/card-share.js?v=184",
  "/locales/pt-BR.json?v=184",
  "/locales/en-US.json?v=184",
  "/locales/es.json?v=184",
  "/locales/fr.json?v=184",
  "/locales/it.json?v=184",
  "/locales/de.json?v=184",
  "/locales/zh-CN.json?v=184",
  "/portal-layer.js?v=184",
  "/shared-utils.js?v=184",
  "/user-identity-resolver.js?v=184",
  "/user-associations-ui.js?v=184",
  "/travel-engine.js?v=184",
  "/qt-planning-engine.js?v=184",
  "/qt-planning-export.js?v=184",
  "/qt-planning-f39.js?v=184",
  "/report-studio.js?v=184",
  "/vehicles.js?v=184",
  "/countries.js?v=184",
  "/data.js?v=184",
  "/maps.js?v=184",
  "/calendar.js?v=184",
  "/drive.js?v=184",
  "/report.js?v=184",
  "/report-sections.js?v=184",
  "/api.js?v=184",
  "/audio-source.js?v=184",
  "/field-dictation.js?v=184",
  "/minutes.js?v=184",
  "/pro-annual.js?v=184",
  "/checklists.js?v=184",
  "/pro-bi.js?v=184",
  "/actions-log.js?v=184",
  "/card-relations.js?v=184",
  "/user-admin.js?v=184",
  "/pro.js?v=184",
  "/personal-map.js?v=184",
  "/splitwise.js?v=184",
  "/journey.js?v=184",
  "/mobile-export.js?v=184",
  "/notifications.js?v=184",
  "/card-presentation.js?v=184",
  "/mobile-shell.js?v=184",
  "/doc-editor.js?v=184",
  "/event-hovercard.js?v=184",
  "/pm.css?v=184",
  "/pm-hub.js?v=184",
  "/bizagi-core.js?v=184",
  "/bizagi-pro.js?v=184",
  "/bizagi-pro.css?v=184",
  "/mindmap-core.js?v=184",
  "/mindmap.js?v=184",
  "/mindmap.css?v=184",
  "/agenda-core.js?v=184",
  "/agenda.js?v=184",
  "/rec-guard.js?v=184",
  "/agenda.css?v=184",
  "/notebook-core.js?v=184",
  "/meeting-notebook.js?v=184",
  "/notebook.css?v=184",
  "/pm-hub-filters.js?v=184",
  "/desktop-sidebar.js?v=184",
  "/desktop-sidebar.css?v=184",
  "/board-columns.js?v=184",
  "/board-columns.css?v=184",
  "/billing.js?v=184",
  "/billing.css?v=184",
  "/whatsapp.css?v=184",
  "/nova.css?v=184",
  "/nova.js?v=184",
  "/whatsapp-copilot.js?v=184",
  "/ai-chat.js?v=184",
  "/ai-chat.css?v=184",
  "/field-dictation.css?v=184",
  "/gcal-auto.js?v=184",
  "/storage-meter.js?v=184",
  "/billing-admin.js?v=184",
  "/brand-admin.js?v=184",
  "/landing-pricing.js?v=184",
  "/pm-deps.js?v=184",
  "/pm-calendar.js?v=184",
  "/pm-templates.js?v=184",
  "/pm-capacity.js?v=184",
  "/pm-myday.js?v=184",
  "/pm-automations.js?v=184",
  "/pm-ai.js?v=184",
  "/pm-raid.js?v=184",
  "/pm-trash.js?v=184",
  "/admin-profile-edit.js?v=184",
  "/app.js?v=184",
  "/manifest.webmanifest?v=184",
  "/icons/icon-192.png?v=184",
  "/icons/icon-512.png?v=184",
  "/icons/icon.svg?v=184"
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
