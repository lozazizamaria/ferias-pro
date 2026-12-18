/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v216";
const DATA_CACHE = "my-plan-data-v216";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=216",
  "/qt-planning.css?v=216",
  "/report-studio.css?v=216",
  "/sobre.css?v=216",
  "/sobre.js?v=216",
  "/i18n.js?v=216",
  "/save-feedback.js?v=216",
  "/card-share.js?v=216",
  "/locales/pt-BR.json?v=216",
  "/locales/en-US.json?v=216",
  "/locales/es.json?v=216",
  "/locales/fr.json?v=216",
  "/locales/it.json?v=216",
  "/locales/de.json?v=216",
  "/locales/zh-CN.json?v=216",
  "/portal-layer.js?v=216",
  "/shared-utils.js?v=216",
  "/user-identity-resolver.js?v=216",
  "/user-associations-ui.js?v=216",
  "/travel-engine.js?v=216",
  "/qt-planning-engine.js?v=216",
  "/qt-planning-export.js?v=216",
  "/qt-planning-f39.js?v=216",
  "/report-studio.js?v=216",
  "/vehicles.js?v=216",
  "/countries.js?v=216",
  "/data.js?v=216",
  "/maps.js?v=216",
  "/calendar.js?v=216",
  "/drive.js?v=216",
  "/report.js?v=216",
  "/report-sections.js?v=216",
  "/api.js?v=216",
  "/audio-source.js?v=216",
  "/field-dictation.js?v=216",
  "/minutes.js?v=216",
  "/pro-annual.js?v=216",
  "/date-range-picker.js?v=216",
  "/diagram-share.js?v=216",
  "/checklists.js?v=216",
  "/pro-bi.js?v=216",
  "/actions-log.js?v=216",
  "/card-relations.js?v=216",
  "/linked-items.js?v=216",
  "/user-admin.js?v=216",
  "/pro.js?v=216",
  "/personal-map.js?v=216",
  "/splitwise.js?v=216",
  "/journey.js?v=216",
  "/mobile-export.js?v=216",
  "/notifications.js?v=216",
  "/card-presentation.js?v=216",
  "/mobile-shell.js?v=216",
  "/doc-editor.js?v=216",
  "/event-hovercard.js?v=216",
  "/pm.css?v=216",
  "/pm-hub.js?v=216",
  "/bizagi-core.js?v=216",
  "/bizagi-pro.js?v=216",
  "/bizagi-pro.css?v=216",
  "/mindmap-core.js?v=216",
  "/mindmap.js?v=216",
  "/mindmap.css?v=216",
  "/agenda-core.js?v=216",
  "/agenda.js?v=216",
  "/rec-guard.js?v=216",
  "/agenda.css?v=216",
  "/notebook-core.js?v=216",
  "/meeting-notebook.js?v=216",
  "/notebook.css?v=216",
  "/pm-hub-filters.js?v=216",
  "/desktop-sidebar.js?v=216",
  "/desktop-sidebar.css?v=216",
  "/board-columns.js?v=216",
  "/board-columns.css?v=216",
  "/billing.js?v=216",
  "/billing.css?v=216",
  "/whatsapp.css?v=216",
  "/nova.css?v=216",
  "/nova.js?v=216",
  "/whatsapp-copilot.js?v=216",
  "/ai-chat.js?v=216",
  "/ai-chat.css?v=216",
  "/field-dictation.css?v=216",
  "/gcal-auto.js?v=216",
  "/storage-meter.js?v=216",
  "/billing-admin.js?v=216",
  "/brand-admin.js?v=216",
  "/ziza-look-admin.js?v=216",
  "/landing-pricing.js?v=216",
  "/pm-deps.js?v=216",
  "/pm-calendar.js?v=216",
  "/pm-templates.js?v=216",
  "/pm-capacity.js?v=216",
  "/pm-myday.js?v=216",
  "/pm-automations.js?v=216",
  "/pm-ai.js?v=216",
  "/pm-raid.js?v=216",
  "/pm-trash.js?v=216",
  "/admin-profile-edit.js?v=216",
  "/app.js?v=216",
  "/manifest.webmanifest?v=216",
  "/icons/icon-192.png?v=216",
  "/icons/icon-512.png?v=216",
  "/icons/icon.svg?v=216"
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
