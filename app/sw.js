/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v180";
const DATA_CACHE = "my-plan-data-v180";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=180",
  "/qt-planning.css?v=180",
  "/report-studio.css?v=180",
  "/sobre.css?v=180",
  "/sobre.js?v=180",
  "/i18n.js?v=180",
  "/save-feedback.js?v=180",
  "/card-share.js?v=180",
  "/locales/pt-BR.json?v=180",
  "/locales/en-US.json?v=180",
  "/locales/es.json?v=180",
  "/locales/fr.json?v=180",
  "/locales/it.json?v=180",
  "/locales/de.json?v=180",
  "/locales/zh-CN.json?v=180",
  "/portal-layer.js?v=180",
  "/shared-utils.js?v=180",
  "/user-identity-resolver.js?v=180",
  "/user-associations-ui.js?v=180",
  "/travel-engine.js?v=180",
  "/qt-planning-engine.js?v=180",
  "/qt-planning-export.js?v=180",
  "/qt-planning-f39.js?v=180",
  "/report-studio.js?v=180",
  "/vehicles.js?v=180",
  "/countries.js?v=180",
  "/data.js?v=180",
  "/maps.js?v=180",
  "/calendar.js?v=180",
  "/drive.js?v=180",
  "/report.js?v=180",
  "/report-sections.js?v=180",
  "/api.js?v=180",
  "/audio-source.js?v=180",
  "/field-dictation.js?v=180",
  "/minutes.js?v=180",
  "/pro-annual.js?v=180",
  "/checklists.js?v=180",
  "/pro-bi.js?v=180",
  "/actions-log.js?v=180",
  "/card-relations.js?v=180",
  "/user-admin.js?v=180",
  "/pro.js?v=180",
  "/personal-map.js?v=180",
  "/splitwise.js?v=180",
  "/journey.js?v=180",
  "/mobile-export.js?v=180",
  "/notifications.js?v=180",
  "/card-presentation.js?v=180",
  "/mobile-shell.js?v=180",
  "/doc-editor.js?v=180",
  "/event-hovercard.js?v=180",
  "/pm.css?v=180",
  "/pm-hub.js?v=180",
  "/bizagi-core.js?v=180",
  "/bizagi-pro.js?v=180",
  "/bizagi-pro.css?v=180",
  "/mindmap-core.js?v=180",
  "/mindmap.js?v=180",
  "/mindmap.css?v=180",
  "/agenda-core.js?v=180",
  "/agenda.js?v=180",
  "/rec-guard.js?v=180",
  "/agenda.css?v=180",
  "/notebook-core.js?v=180",
  "/meeting-notebook.js?v=180",
  "/notebook.css?v=180",
  "/pm-hub-filters.js?v=180",
  "/desktop-sidebar.js?v=180",
  "/desktop-sidebar.css?v=180",
  "/board-columns.js?v=180",
  "/board-columns.css?v=180",
  "/billing.js?v=180",
  "/billing.css?v=180",
  "/whatsapp.css?v=180",
  "/nova.css?v=180",
  "/nova.js?v=180",
  "/whatsapp-copilot.js?v=180",
  "/ai-chat.js?v=180",
  "/ai-chat.css?v=180",
  "/field-dictation.css?v=180",
  "/gcal-auto.js?v=180",
  "/storage-meter.js?v=180",
  "/billing-admin.js?v=180",
  "/brand-admin.js?v=180",
  "/landing-pricing.js?v=180",
  "/pm-deps.js?v=180",
  "/pm-calendar.js?v=180",
  "/pm-templates.js?v=180",
  "/pm-capacity.js?v=180",
  "/pm-myday.js?v=180",
  "/pm-automations.js?v=180",
  "/pm-ai.js?v=180",
  "/pm-raid.js?v=180",
  "/pm-trash.js?v=180",
  "/admin-profile-edit.js?v=180",
  "/app.js?v=180",
  "/manifest.webmanifest?v=180",
  "/icons/icon-192.png?v=180",
  "/icons/icon-512.png?v=180",
  "/icons/icon.svg?v=180"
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
