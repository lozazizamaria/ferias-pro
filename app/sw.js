/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v185";
const DATA_CACHE = "my-plan-data-v185";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=185",
  "/qt-planning.css?v=185",
  "/report-studio.css?v=185",
  "/sobre.css?v=185",
  "/sobre.js?v=185",
  "/i18n.js?v=185",
  "/save-feedback.js?v=185",
  "/card-share.js?v=185",
  "/locales/pt-BR.json?v=185",
  "/locales/en-US.json?v=185",
  "/locales/es.json?v=185",
  "/locales/fr.json?v=185",
  "/locales/it.json?v=185",
  "/locales/de.json?v=185",
  "/locales/zh-CN.json?v=185",
  "/portal-layer.js?v=185",
  "/shared-utils.js?v=185",
  "/user-identity-resolver.js?v=185",
  "/user-associations-ui.js?v=185",
  "/travel-engine.js?v=185",
  "/qt-planning-engine.js?v=185",
  "/qt-planning-export.js?v=185",
  "/qt-planning-f39.js?v=185",
  "/report-studio.js?v=185",
  "/vehicles.js?v=185",
  "/countries.js?v=185",
  "/data.js?v=185",
  "/maps.js?v=185",
  "/calendar.js?v=185",
  "/drive.js?v=185",
  "/report.js?v=185",
  "/report-sections.js?v=185",
  "/api.js?v=185",
  "/audio-source.js?v=185",
  "/field-dictation.js?v=185",
  "/minutes.js?v=185",
  "/pro-annual.js?v=185",
  "/checklists.js?v=185",
  "/pro-bi.js?v=185",
  "/actions-log.js?v=185",
  "/card-relations.js?v=185",
  "/user-admin.js?v=185",
  "/pro.js?v=185",
  "/personal-map.js?v=185",
  "/splitwise.js?v=185",
  "/journey.js?v=185",
  "/mobile-export.js?v=185",
  "/notifications.js?v=185",
  "/card-presentation.js?v=185",
  "/mobile-shell.js?v=185",
  "/doc-editor.js?v=185",
  "/event-hovercard.js?v=185",
  "/pm.css?v=185",
  "/pm-hub.js?v=185",
  "/bizagi-core.js?v=185",
  "/bizagi-pro.js?v=185",
  "/bizagi-pro.css?v=185",
  "/mindmap-core.js?v=185",
  "/mindmap.js?v=185",
  "/mindmap.css?v=185",
  "/agenda-core.js?v=185",
  "/agenda.js?v=185",
  "/rec-guard.js?v=185",
  "/agenda.css?v=185",
  "/notebook-core.js?v=185",
  "/meeting-notebook.js?v=185",
  "/notebook.css?v=185",
  "/pm-hub-filters.js?v=185",
  "/desktop-sidebar.js?v=185",
  "/desktop-sidebar.css?v=185",
  "/board-columns.js?v=185",
  "/board-columns.css?v=185",
  "/billing.js?v=185",
  "/billing.css?v=185",
  "/whatsapp.css?v=185",
  "/nova.css?v=185",
  "/nova.js?v=185",
  "/whatsapp-copilot.js?v=185",
  "/ai-chat.js?v=185",
  "/ai-chat.css?v=185",
  "/field-dictation.css?v=185",
  "/gcal-auto.js?v=185",
  "/storage-meter.js?v=185",
  "/billing-admin.js?v=185",
  "/brand-admin.js?v=185",
  "/landing-pricing.js?v=185",
  "/pm-deps.js?v=185",
  "/pm-calendar.js?v=185",
  "/pm-templates.js?v=185",
  "/pm-capacity.js?v=185",
  "/pm-myday.js?v=185",
  "/pm-automations.js?v=185",
  "/pm-ai.js?v=185",
  "/pm-raid.js?v=185",
  "/pm-trash.js?v=185",
  "/admin-profile-edit.js?v=185",
  "/app.js?v=185",
  "/manifest.webmanifest?v=185",
  "/icons/icon-192.png?v=185",
  "/icons/icon-512.png?v=185",
  "/icons/icon.svg?v=185"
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
