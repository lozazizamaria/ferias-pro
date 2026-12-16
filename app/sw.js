/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v188";
const DATA_CACHE = "my-plan-data-v188";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=188",
  "/qt-planning.css?v=188",
  "/report-studio.css?v=188",
  "/sobre.css?v=188",
  "/sobre.js?v=188",
  "/i18n.js?v=188",
  "/save-feedback.js?v=188",
  "/card-share.js?v=188",
  "/locales/pt-BR.json?v=188",
  "/locales/en-US.json?v=188",
  "/locales/es.json?v=188",
  "/locales/fr.json?v=188",
  "/locales/it.json?v=188",
  "/locales/de.json?v=188",
  "/locales/zh-CN.json?v=188",
  "/portal-layer.js?v=188",
  "/shared-utils.js?v=188",
  "/user-identity-resolver.js?v=188",
  "/user-associations-ui.js?v=188",
  "/travel-engine.js?v=188",
  "/qt-planning-engine.js?v=188",
  "/qt-planning-export.js?v=188",
  "/qt-planning-f39.js?v=188",
  "/report-studio.js?v=188",
  "/vehicles.js?v=188",
  "/countries.js?v=188",
  "/data.js?v=188",
  "/maps.js?v=188",
  "/calendar.js?v=188",
  "/drive.js?v=188",
  "/report.js?v=188",
  "/report-sections.js?v=188",
  "/api.js?v=188",
  "/audio-source.js?v=188",
  "/field-dictation.js?v=188",
  "/minutes.js?v=188",
  "/pro-annual.js?v=188",
  "/checklists.js?v=188",
  "/pro-bi.js?v=188",
  "/actions-log.js?v=188",
  "/card-relations.js?v=188",
  "/user-admin.js?v=188",
  "/pro.js?v=188",
  "/personal-map.js?v=188",
  "/splitwise.js?v=188",
  "/journey.js?v=188",
  "/mobile-export.js?v=188",
  "/notifications.js?v=188",
  "/card-presentation.js?v=188",
  "/mobile-shell.js?v=188",
  "/doc-editor.js?v=188",
  "/event-hovercard.js?v=188",
  "/pm.css?v=188",
  "/pm-hub.js?v=188",
  "/bizagi-core.js?v=188",
  "/bizagi-pro.js?v=188",
  "/bizagi-pro.css?v=188",
  "/mindmap-core.js?v=188",
  "/mindmap.js?v=188",
  "/mindmap.css?v=188",
  "/agenda-core.js?v=188",
  "/agenda.js?v=188",
  "/rec-guard.js?v=188",
  "/agenda.css?v=188",
  "/notebook-core.js?v=188",
  "/meeting-notebook.js?v=188",
  "/notebook.css?v=188",
  "/pm-hub-filters.js?v=188",
  "/desktop-sidebar.js?v=188",
  "/desktop-sidebar.css?v=188",
  "/board-columns.js?v=188",
  "/board-columns.css?v=188",
  "/billing.js?v=188",
  "/billing.css?v=188",
  "/whatsapp.css?v=188",
  "/nova.css?v=188",
  "/nova.js?v=188",
  "/whatsapp-copilot.js?v=188",
  "/ai-chat.js?v=188",
  "/ai-chat.css?v=188",
  "/field-dictation.css?v=188",
  "/gcal-auto.js?v=188",
  "/storage-meter.js?v=188",
  "/billing-admin.js?v=188",
  "/brand-admin.js?v=188",
  "/landing-pricing.js?v=188",
  "/pm-deps.js?v=188",
  "/pm-calendar.js?v=188",
  "/pm-templates.js?v=188",
  "/pm-capacity.js?v=188",
  "/pm-myday.js?v=188",
  "/pm-automations.js?v=188",
  "/pm-ai.js?v=188",
  "/pm-raid.js?v=188",
  "/pm-trash.js?v=188",
  "/admin-profile-edit.js?v=188",
  "/app.js?v=188",
  "/manifest.webmanifest?v=188",
  "/icons/icon-192.png?v=188",
  "/icons/icon-512.png?v=188",
  "/icons/icon.svg?v=188"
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
