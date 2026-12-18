/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v209";
const DATA_CACHE = "my-plan-data-v209";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=209",
  "/qt-planning.css?v=209",
  "/report-studio.css?v=209",
  "/sobre.css?v=209",
  "/sobre.js?v=209",
  "/i18n.js?v=209",
  "/save-feedback.js?v=209",
  "/card-share.js?v=209",
  "/locales/pt-BR.json?v=209",
  "/locales/en-US.json?v=209",
  "/locales/es.json?v=209",
  "/locales/fr.json?v=209",
  "/locales/it.json?v=209",
  "/locales/de.json?v=209",
  "/locales/zh-CN.json?v=209",
  "/portal-layer.js?v=209",
  "/shared-utils.js?v=209",
  "/user-identity-resolver.js?v=209",
  "/user-associations-ui.js?v=209",
  "/travel-engine.js?v=209",
  "/qt-planning-engine.js?v=209",
  "/qt-planning-export.js?v=209",
  "/qt-planning-f39.js?v=209",
  "/report-studio.js?v=209",
  "/vehicles.js?v=209",
  "/countries.js?v=209",
  "/data.js?v=209",
  "/maps.js?v=209",
  "/calendar.js?v=209",
  "/drive.js?v=209",
  "/report.js?v=209",
  "/report-sections.js?v=209",
  "/api.js?v=209",
  "/audio-source.js?v=209",
  "/field-dictation.js?v=209",
  "/minutes.js?v=209",
  "/pro-annual.js?v=209",
  "/date-range-picker.js?v=209",
  "/diagram-share.js?v=209",
  "/checklists.js?v=209",
  "/pro-bi.js?v=209",
  "/actions-log.js?v=209",
  "/card-relations.js?v=209",
  "/linked-items.js?v=209",
  "/user-admin.js?v=209",
  "/pro.js?v=209",
  "/personal-map.js?v=209",
  "/splitwise.js?v=209",
  "/journey.js?v=209",
  "/mobile-export.js?v=209",
  "/notifications.js?v=209",
  "/card-presentation.js?v=209",
  "/mobile-shell.js?v=209",
  "/doc-editor.js?v=209",
  "/event-hovercard.js?v=209",
  "/pm.css?v=209",
  "/pm-hub.js?v=209",
  "/bizagi-core.js?v=209",
  "/bizagi-pro.js?v=209",
  "/bizagi-pro.css?v=209",
  "/mindmap-core.js?v=209",
  "/mindmap.js?v=209",
  "/mindmap.css?v=209",
  "/agenda-core.js?v=209",
  "/agenda.js?v=209",
  "/rec-guard.js?v=209",
  "/agenda.css?v=209",
  "/notebook-core.js?v=209",
  "/meeting-notebook.js?v=209",
  "/notebook.css?v=209",
  "/pm-hub-filters.js?v=209",
  "/desktop-sidebar.js?v=209",
  "/desktop-sidebar.css?v=209",
  "/board-columns.js?v=209",
  "/board-columns.css?v=209",
  "/billing.js?v=209",
  "/billing.css?v=209",
  "/whatsapp.css?v=209",
  "/nova.css?v=209",
  "/nova.js?v=209",
  "/whatsapp-copilot.js?v=209",
  "/ai-chat.js?v=209",
  "/ai-chat.css?v=209",
  "/field-dictation.css?v=209",
  "/gcal-auto.js?v=209",
  "/storage-meter.js?v=209",
  "/billing-admin.js?v=209",
  "/brand-admin.js?v=209",
  "/ziza-look-admin.js?v=209",
  "/landing-pricing.js?v=209",
  "/pm-deps.js?v=209",
  "/pm-calendar.js?v=209",
  "/pm-templates.js?v=209",
  "/pm-capacity.js?v=209",
  "/pm-myday.js?v=209",
  "/pm-automations.js?v=209",
  "/pm-ai.js?v=209",
  "/pm-raid.js?v=209",
  "/pm-trash.js?v=209",
  "/admin-profile-edit.js?v=209",
  "/app.js?v=209",
  "/manifest.webmanifest?v=209",
  "/icons/icon-192.png?v=209",
  "/icons/icon-512.png?v=209",
  "/icons/icon.svg?v=209"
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
