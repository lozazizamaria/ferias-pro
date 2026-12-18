/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v215";
const DATA_CACHE = "my-plan-data-v215";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=215",
  "/qt-planning.css?v=215",
  "/report-studio.css?v=215",
  "/sobre.css?v=215",
  "/sobre.js?v=215",
  "/i18n.js?v=215",
  "/save-feedback.js?v=215",
  "/card-share.js?v=215",
  "/locales/pt-BR.json?v=215",
  "/locales/en-US.json?v=215",
  "/locales/es.json?v=215",
  "/locales/fr.json?v=215",
  "/locales/it.json?v=215",
  "/locales/de.json?v=215",
  "/locales/zh-CN.json?v=215",
  "/portal-layer.js?v=215",
  "/shared-utils.js?v=215",
  "/user-identity-resolver.js?v=215",
  "/user-associations-ui.js?v=215",
  "/travel-engine.js?v=215",
  "/qt-planning-engine.js?v=215",
  "/qt-planning-export.js?v=215",
  "/qt-planning-f39.js?v=215",
  "/report-studio.js?v=215",
  "/vehicles.js?v=215",
  "/countries.js?v=215",
  "/data.js?v=215",
  "/maps.js?v=215",
  "/calendar.js?v=215",
  "/drive.js?v=215",
  "/report.js?v=215",
  "/report-sections.js?v=215",
  "/api.js?v=215",
  "/audio-source.js?v=215",
  "/field-dictation.js?v=215",
  "/minutes.js?v=215",
  "/pro-annual.js?v=215",
  "/date-range-picker.js?v=215",
  "/diagram-share.js?v=215",
  "/checklists.js?v=215",
  "/pro-bi.js?v=215",
  "/actions-log.js?v=215",
  "/card-relations.js?v=215",
  "/linked-items.js?v=215",
  "/user-admin.js?v=215",
  "/pro.js?v=215",
  "/personal-map.js?v=215",
  "/splitwise.js?v=215",
  "/journey.js?v=215",
  "/mobile-export.js?v=215",
  "/notifications.js?v=215",
  "/card-presentation.js?v=215",
  "/mobile-shell.js?v=215",
  "/doc-editor.js?v=215",
  "/event-hovercard.js?v=215",
  "/pm.css?v=215",
  "/pm-hub.js?v=215",
  "/bizagi-core.js?v=215",
  "/bizagi-pro.js?v=215",
  "/bizagi-pro.css?v=215",
  "/mindmap-core.js?v=215",
  "/mindmap.js?v=215",
  "/mindmap.css?v=215",
  "/agenda-core.js?v=215",
  "/agenda.js?v=215",
  "/rec-guard.js?v=215",
  "/agenda.css?v=215",
  "/notebook-core.js?v=215",
  "/meeting-notebook.js?v=215",
  "/notebook.css?v=215",
  "/pm-hub-filters.js?v=215",
  "/desktop-sidebar.js?v=215",
  "/desktop-sidebar.css?v=215",
  "/board-columns.js?v=215",
  "/board-columns.css?v=215",
  "/billing.js?v=215",
  "/billing.css?v=215",
  "/whatsapp.css?v=215",
  "/nova.css?v=215",
  "/nova.js?v=215",
  "/whatsapp-copilot.js?v=215",
  "/ai-chat.js?v=215",
  "/ai-chat.css?v=215",
  "/field-dictation.css?v=215",
  "/gcal-auto.js?v=215",
  "/storage-meter.js?v=215",
  "/billing-admin.js?v=215",
  "/brand-admin.js?v=215",
  "/ziza-look-admin.js?v=215",
  "/landing-pricing.js?v=215",
  "/pm-deps.js?v=215",
  "/pm-calendar.js?v=215",
  "/pm-templates.js?v=215",
  "/pm-capacity.js?v=215",
  "/pm-myday.js?v=215",
  "/pm-automations.js?v=215",
  "/pm-ai.js?v=215",
  "/pm-raid.js?v=215",
  "/pm-trash.js?v=215",
  "/admin-profile-edit.js?v=215",
  "/app.js?v=215",
  "/manifest.webmanifest?v=215",
  "/icons/icon-192.png?v=215",
  "/icons/icon-512.png?v=215",
  "/icons/icon.svg?v=215"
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
