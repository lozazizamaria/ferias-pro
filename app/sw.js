/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v194";
const DATA_CACHE = "my-plan-data-v194";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=193",
  "/qt-planning.css?v=193",
  "/report-studio.css?v=193",
  "/sobre.css?v=193",
  "/sobre.js?v=193",
  "/i18n.js?v=193",
  "/save-feedback.js?v=193",
  "/card-share.js?v=193",
  "/locales/pt-BR.json?v=193",
  "/locales/en-US.json?v=193",
  "/locales/es.json?v=193",
  "/locales/fr.json?v=193",
  "/locales/it.json?v=193",
  "/locales/de.json?v=193",
  "/locales/zh-CN.json?v=193",
  "/portal-layer.js?v=193",
  "/shared-utils.js?v=193",
  "/user-identity-resolver.js?v=193",
  "/user-associations-ui.js?v=193",
  "/travel-engine.js?v=193",
  "/qt-planning-engine.js?v=193",
  "/qt-planning-export.js?v=193",
  "/qt-planning-f39.js?v=193",
  "/report-studio.js?v=193",
  "/vehicles.js?v=193",
  "/countries.js?v=193",
  "/data.js?v=193",
  "/maps.js?v=193",
  "/calendar.js?v=193",
  "/drive.js?v=193",
  "/report.js?v=193",
  "/report-sections.js?v=193",
  "/api.js?v=193",
  "/audio-source.js?v=193",
  "/field-dictation.js?v=193",
  "/minutes.js?v=193",
  "/pro-annual.js?v=193",
  "/date-range-picker.js?v=193",
  "/diagram-share.js?v=193",
  "/checklists.js?v=193",
  "/pro-bi.js?v=193",
  "/actions-log.js?v=193",
  "/card-relations.js?v=193",
  "/user-admin.js?v=193",
  "/pro.js?v=193",
  "/personal-map.js?v=193",
  "/splitwise.js?v=193",
  "/journey.js?v=193",
  "/mobile-export.js?v=193",
  "/notifications.js?v=193",
  "/card-presentation.js?v=193",
  "/mobile-shell.js?v=193",
  "/doc-editor.js?v=193",
  "/event-hovercard.js?v=193",
  "/pm.css?v=193",
  "/pm-hub.js?v=193",
  "/bizagi-core.js?v=193",
  "/bizagi-pro.js?v=193",
  "/bizagi-pro.css?v=193",
  "/mindmap-core.js?v=193",
  "/mindmap.js?v=193",
  "/mindmap.css?v=193",
  "/agenda-core.js?v=193",
  "/agenda.js?v=193",
  "/rec-guard.js?v=193",
  "/agenda.css?v=193",
  "/notebook-core.js?v=193",
  "/meeting-notebook.js?v=193",
  "/notebook.css?v=193",
  "/pm-hub-filters.js?v=193",
  "/desktop-sidebar.js?v=193",
  "/desktop-sidebar.css?v=193",
  "/board-columns.js?v=193",
  "/board-columns.css?v=193",
  "/billing.js?v=193",
  "/billing.css?v=193",
  "/whatsapp.css?v=193",
  "/nova.css?v=193",
  "/nova.js?v=193",
  "/whatsapp-copilot.js?v=193",
  "/ai-chat.js?v=193",
  "/ai-chat.css?v=193",
  "/field-dictation.css?v=193",
  "/gcal-auto.js?v=193",
  "/storage-meter.js?v=193",
  "/billing-admin.js?v=193",
  "/brand-admin.js?v=193",
  "/landing-pricing.js?v=193",
  "/pm-deps.js?v=193",
  "/pm-calendar.js?v=193",
  "/pm-templates.js?v=193",
  "/pm-capacity.js?v=193",
  "/pm-myday.js?v=193",
  "/pm-automations.js?v=193",
  "/pm-ai.js?v=193",
  "/pm-raid.js?v=193",
  "/pm-trash.js?v=193",
  "/admin-profile-edit.js?v=193",
  "/app.js?v=193",
  "/manifest.webmanifest?v=193",
  "/icons/icon-192.png?v=193",
  "/icons/icon-512.png?v=193",
  "/icons/icon.svg?v=193"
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
