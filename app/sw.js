/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v204";
const DATA_CACHE = "my-plan-data-v204";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=204",
  "/qt-planning.css?v=204",
  "/report-studio.css?v=204",
  "/sobre.css?v=204",
  "/sobre.js?v=204",
  "/i18n.js?v=204",
  "/save-feedback.js?v=204",
  "/card-share.js?v=204",
  "/locales/pt-BR.json?v=204",
  "/locales/en-US.json?v=204",
  "/locales/es.json?v=204",
  "/locales/fr.json?v=204",
  "/locales/it.json?v=204",
  "/locales/de.json?v=204",
  "/locales/zh-CN.json?v=204",
  "/portal-layer.js?v=204",
  "/shared-utils.js?v=204",
  "/user-identity-resolver.js?v=204",
  "/user-associations-ui.js?v=204",
  "/travel-engine.js?v=204",
  "/qt-planning-engine.js?v=204",
  "/qt-planning-export.js?v=204",
  "/qt-planning-f39.js?v=204",
  "/report-studio.js?v=204",
  "/vehicles.js?v=204",
  "/countries.js?v=204",
  "/data.js?v=204",
  "/maps.js?v=204",
  "/calendar.js?v=204",
  "/drive.js?v=204",
  "/report.js?v=204",
  "/report-sections.js?v=204",
  "/api.js?v=204",
  "/audio-source.js?v=204",
  "/field-dictation.js?v=204",
  "/minutes.js?v=204",
  "/pro-annual.js?v=204",
  "/date-range-picker.js?v=204",
  "/diagram-share.js?v=204",
  "/checklists.js?v=204",
  "/pro-bi.js?v=204",
  "/actions-log.js?v=204",
  "/card-relations.js?v=204",
  "/linked-items.js?v=204",
  "/user-admin.js?v=204",
  "/pro.js?v=204",
  "/personal-map.js?v=204",
  "/splitwise.js?v=204",
  "/journey.js?v=204",
  "/mobile-export.js?v=204",
  "/notifications.js?v=204",
  "/card-presentation.js?v=204",
  "/mobile-shell.js?v=204",
  "/doc-editor.js?v=204",
  "/event-hovercard.js?v=204",
  "/pm.css?v=204",
  "/pm-hub.js?v=204",
  "/bizagi-core.js?v=204",
  "/bizagi-pro.js?v=204",
  "/bizagi-pro.css?v=204",
  "/mindmap-core.js?v=204",
  "/mindmap.js?v=204",
  "/mindmap.css?v=204",
  "/agenda-core.js?v=204",
  "/agenda.js?v=204",
  "/rec-guard.js?v=204",
  "/agenda.css?v=204",
  "/notebook-core.js?v=204",
  "/meeting-notebook.js?v=204",
  "/notebook.css?v=204",
  "/pm-hub-filters.js?v=204",
  "/desktop-sidebar.js?v=204",
  "/desktop-sidebar.css?v=204",
  "/board-columns.js?v=204",
  "/board-columns.css?v=204",
  "/billing.js?v=204",
  "/billing.css?v=204",
  "/whatsapp.css?v=204",
  "/nova.css?v=204",
  "/nova.js?v=204",
  "/whatsapp-copilot.js?v=204",
  "/ai-chat.js?v=204",
  "/ai-chat.css?v=204",
  "/field-dictation.css?v=204",
  "/gcal-auto.js?v=204",
  "/storage-meter.js?v=204",
  "/billing-admin.js?v=204",
  "/brand-admin.js?v=204",
  "/ziza-look-admin.js?v=204",
  "/landing-pricing.js?v=204",
  "/pm-deps.js?v=204",
  "/pm-calendar.js?v=204",
  "/pm-templates.js?v=204",
  "/pm-capacity.js?v=204",
  "/pm-myday.js?v=204",
  "/pm-automations.js?v=204",
  "/pm-ai.js?v=204",
  "/pm-raid.js?v=204",
  "/pm-trash.js?v=204",
  "/admin-profile-edit.js?v=204",
  "/app.js?v=204",
  "/manifest.webmanifest?v=204",
  "/icons/icon-192.png?v=204",
  "/icons/icon-512.png?v=204",
  "/icons/icon.svg?v=204"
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
