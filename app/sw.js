/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v214";
const DATA_CACHE = "my-plan-data-v214";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=214",
  "/qt-planning.css?v=214",
  "/report-studio.css?v=214",
  "/sobre.css?v=214",
  "/sobre.js?v=214",
  "/i18n.js?v=214",
  "/save-feedback.js?v=214",
  "/card-share.js?v=214",
  "/locales/pt-BR.json?v=214",
  "/locales/en-US.json?v=214",
  "/locales/es.json?v=214",
  "/locales/fr.json?v=214",
  "/locales/it.json?v=214",
  "/locales/de.json?v=214",
  "/locales/zh-CN.json?v=214",
  "/portal-layer.js?v=214",
  "/shared-utils.js?v=214",
  "/user-identity-resolver.js?v=214",
  "/user-associations-ui.js?v=214",
  "/travel-engine.js?v=214",
  "/qt-planning-engine.js?v=214",
  "/qt-planning-export.js?v=214",
  "/qt-planning-f39.js?v=214",
  "/report-studio.js?v=214",
  "/vehicles.js?v=214",
  "/countries.js?v=214",
  "/data.js?v=214",
  "/maps.js?v=214",
  "/calendar.js?v=214",
  "/drive.js?v=214",
  "/report.js?v=214",
  "/report-sections.js?v=214",
  "/api.js?v=214",
  "/audio-source.js?v=214",
  "/field-dictation.js?v=214",
  "/minutes.js?v=214",
  "/pro-annual.js?v=214",
  "/date-range-picker.js?v=214",
  "/diagram-share.js?v=214",
  "/checklists.js?v=214",
  "/pro-bi.js?v=214",
  "/actions-log.js?v=214",
  "/card-relations.js?v=214",
  "/linked-items.js?v=214",
  "/user-admin.js?v=214",
  "/pro.js?v=214",
  "/personal-map.js?v=214",
  "/splitwise.js?v=214",
  "/journey.js?v=214",
  "/mobile-export.js?v=214",
  "/notifications.js?v=214",
  "/card-presentation.js?v=214",
  "/mobile-shell.js?v=214",
  "/doc-editor.js?v=214",
  "/event-hovercard.js?v=214",
  "/pm.css?v=214",
  "/pm-hub.js?v=214",
  "/bizagi-core.js?v=214",
  "/bizagi-pro.js?v=214",
  "/bizagi-pro.css?v=214",
  "/mindmap-core.js?v=214",
  "/mindmap.js?v=214",
  "/mindmap.css?v=214",
  "/agenda-core.js?v=214",
  "/agenda.js?v=214",
  "/rec-guard.js?v=214",
  "/agenda.css?v=214",
  "/notebook-core.js?v=214",
  "/meeting-notebook.js?v=214",
  "/notebook.css?v=214",
  "/pm-hub-filters.js?v=214",
  "/desktop-sidebar.js?v=214",
  "/desktop-sidebar.css?v=214",
  "/board-columns.js?v=214",
  "/board-columns.css?v=214",
  "/billing.js?v=214",
  "/billing.css?v=214",
  "/whatsapp.css?v=214",
  "/nova.css?v=214",
  "/nova.js?v=214",
  "/whatsapp-copilot.js?v=214",
  "/ai-chat.js?v=214",
  "/ai-chat.css?v=214",
  "/field-dictation.css?v=214",
  "/gcal-auto.js?v=214",
  "/storage-meter.js?v=214",
  "/billing-admin.js?v=214",
  "/brand-admin.js?v=214",
  "/ziza-look-admin.js?v=214",
  "/landing-pricing.js?v=214",
  "/pm-deps.js?v=214",
  "/pm-calendar.js?v=214",
  "/pm-templates.js?v=214",
  "/pm-capacity.js?v=214",
  "/pm-myday.js?v=214",
  "/pm-automations.js?v=214",
  "/pm-ai.js?v=214",
  "/pm-raid.js?v=214",
  "/pm-trash.js?v=214",
  "/admin-profile-edit.js?v=214",
  "/app.js?v=214",
  "/manifest.webmanifest?v=214",
  "/icons/icon-192.png?v=214",
  "/icons/icon-512.png?v=214",
  "/icons/icon.svg?v=214"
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
