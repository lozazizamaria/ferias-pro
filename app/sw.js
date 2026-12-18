/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v206";
const DATA_CACHE = "my-plan-data-v206";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=206",
  "/qt-planning.css?v=206",
  "/report-studio.css?v=206",
  "/sobre.css?v=206",
  "/sobre.js?v=206",
  "/i18n.js?v=206",
  "/save-feedback.js?v=206",
  "/card-share.js?v=206",
  "/locales/pt-BR.json?v=206",
  "/locales/en-US.json?v=206",
  "/locales/es.json?v=206",
  "/locales/fr.json?v=206",
  "/locales/it.json?v=206",
  "/locales/de.json?v=206",
  "/locales/zh-CN.json?v=206",
  "/portal-layer.js?v=206",
  "/shared-utils.js?v=206",
  "/user-identity-resolver.js?v=206",
  "/user-associations-ui.js?v=206",
  "/travel-engine.js?v=206",
  "/qt-planning-engine.js?v=206",
  "/qt-planning-export.js?v=206",
  "/qt-planning-f39.js?v=206",
  "/report-studio.js?v=206",
  "/vehicles.js?v=206",
  "/countries.js?v=206",
  "/data.js?v=206",
  "/maps.js?v=206",
  "/calendar.js?v=206",
  "/drive.js?v=206",
  "/report.js?v=206",
  "/report-sections.js?v=206",
  "/api.js?v=206",
  "/audio-source.js?v=206",
  "/field-dictation.js?v=206",
  "/minutes.js?v=206",
  "/pro-annual.js?v=206",
  "/date-range-picker.js?v=206",
  "/diagram-share.js?v=206",
  "/checklists.js?v=206",
  "/pro-bi.js?v=206",
  "/actions-log.js?v=206",
  "/card-relations.js?v=206",
  "/linked-items.js?v=206",
  "/user-admin.js?v=206",
  "/pro.js?v=206",
  "/personal-map.js?v=206",
  "/splitwise.js?v=206",
  "/journey.js?v=206",
  "/mobile-export.js?v=206",
  "/notifications.js?v=206",
  "/card-presentation.js?v=206",
  "/mobile-shell.js?v=206",
  "/doc-editor.js?v=206",
  "/event-hovercard.js?v=206",
  "/pm.css?v=206",
  "/pm-hub.js?v=206",
  "/bizagi-core.js?v=206",
  "/bizagi-pro.js?v=206",
  "/bizagi-pro.css?v=206",
  "/mindmap-core.js?v=206",
  "/mindmap.js?v=206",
  "/mindmap.css?v=206",
  "/agenda-core.js?v=206",
  "/agenda.js?v=206",
  "/rec-guard.js?v=206",
  "/agenda.css?v=206",
  "/notebook-core.js?v=206",
  "/meeting-notebook.js?v=206",
  "/notebook.css?v=206",
  "/pm-hub-filters.js?v=206",
  "/desktop-sidebar.js?v=206",
  "/desktop-sidebar.css?v=206",
  "/board-columns.js?v=206",
  "/board-columns.css?v=206",
  "/billing.js?v=206",
  "/billing.css?v=206",
  "/whatsapp.css?v=206",
  "/nova.css?v=206",
  "/nova.js?v=206",
  "/whatsapp-copilot.js?v=206",
  "/ai-chat.js?v=206",
  "/ai-chat.css?v=206",
  "/field-dictation.css?v=206",
  "/gcal-auto.js?v=206",
  "/storage-meter.js?v=206",
  "/billing-admin.js?v=206",
  "/brand-admin.js?v=206",
  "/ziza-look-admin.js?v=206",
  "/landing-pricing.js?v=206",
  "/pm-deps.js?v=206",
  "/pm-calendar.js?v=206",
  "/pm-templates.js?v=206",
  "/pm-capacity.js?v=206",
  "/pm-myday.js?v=206",
  "/pm-automations.js?v=206",
  "/pm-ai.js?v=206",
  "/pm-raid.js?v=206",
  "/pm-trash.js?v=206",
  "/admin-profile-edit.js?v=206",
  "/app.js?v=206",
  "/manifest.webmanifest?v=206",
  "/icons/icon-192.png?v=206",
  "/icons/icon-512.png?v=206",
  "/icons/icon.svg?v=206"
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
