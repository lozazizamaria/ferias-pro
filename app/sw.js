/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v219";
const DATA_CACHE = "my-plan-data-v219";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=219",
  "/qt-planning.css?v=219",
  "/report-studio.css?v=219",
  "/sobre.css?v=219",
  "/sobre.js?v=219",
  "/i18n.js?v=219",
  "/save-feedback.js?v=219",
  "/card-share.js?v=219",
  "/locales/pt-BR.json?v=219",
  "/locales/en-US.json?v=219",
  "/locales/es.json?v=219",
  "/locales/fr.json?v=219",
  "/locales/it.json?v=219",
  "/locales/de.json?v=219",
  "/locales/zh-CN.json?v=219",
  "/portal-layer.js?v=219",
  "/shared-utils.js?v=219",
  "/user-identity-resolver.js?v=219",
  "/user-associations-ui.js?v=219",
  "/travel-engine.js?v=219",
  "/qt-planning-engine.js?v=219",
  "/qt-planning-export.js?v=219",
  "/qt-planning-f39.js?v=219",
  "/report-studio.js?v=219",
  "/vehicles.js?v=219",
  "/countries.js?v=219",
  "/data.js?v=219",
  "/maps.js?v=219",
  "/calendar.js?v=219",
  "/drive.js?v=219",
  "/report.js?v=219",
  "/report-sections.js?v=219",
  "/api.js?v=219",
  "/audio-source.js?v=219",
  "/field-dictation.js?v=219",
  "/minutes.js?v=219",
  "/pro-annual.js?v=219",
  "/date-range-picker.js?v=219",
  "/diagram-share.js?v=219",
  "/checklists.js?v=219",
  "/pro-bi.js?v=219",
  "/actions-log.js?v=219",
  "/card-relations.js?v=219",
  "/linked-items.js?v=219",
  "/user-admin.js?v=219",
  "/pro.js?v=219",
  "/personal-map.js?v=219",
  "/splitwise.js?v=219",
  "/journey.js?v=219",
  "/mobile-export.js?v=219",
  "/notifications.js?v=219",
  "/card-presentation.js?v=219",
  "/mobile-shell.js?v=219",
  "/doc-editor.js?v=219",
  "/event-hovercard.js?v=219",
  "/pm.css?v=219",
  "/pm-hub.js?v=219",
  "/bizagi-core.js?v=219",
  "/bizagi-pro.js?v=219",
  "/bizagi-pro.css?v=219",
  "/mindmap-core.js?v=219",
  "/mindmap.js?v=219",
  "/mindmap.css?v=219",
  "/agenda-core.js?v=219",
  "/agenda.js?v=219",
  "/rec-guard.js?v=219",
  "/agenda.css?v=219",
  "/notebook-core.js?v=219",
  "/meeting-notebook.js?v=219",
  "/notebook.css?v=219",
  "/pm-hub-filters.js?v=219",
  "/desktop-sidebar.js?v=219",
  "/desktop-sidebar.css?v=219",
  "/board-columns.js?v=219",
  "/board-columns.css?v=219",
  "/billing.js?v=219",
  "/billing.css?v=219",
  "/whatsapp.css?v=219",
  "/nova.css?v=219",
  "/nova.js?v=219",
  "/whatsapp-copilot.js?v=219",
  "/ai-chat.js?v=219",
  "/ai-chat.css?v=219",
  "/field-dictation.css?v=219",
  "/gcal-auto.js?v=219",
  "/storage-meter.js?v=219",
  "/billing-admin.js?v=219",
  "/brand-admin.js?v=219",
  "/ziza-look-admin.js?v=219",
  "/landing-pricing.js?v=219",
  "/pm-deps.js?v=219",
  "/pm-calendar.js?v=219",
  "/pm-templates.js?v=219",
  "/pm-capacity.js?v=219",
  "/pm-myday.js?v=219",
  "/pm-automations.js?v=219",
  "/pm-ai.js?v=219",
  "/pm-raid.js?v=219",
  "/pm-trash.js?v=219",
  "/admin-profile-edit.js?v=219",
  "/app.js?v=219",
  "/manifest.webmanifest?v=219",
  "/icons/icon-192.png?v=219",
  "/icons/icon-512.png?v=219",
  "/icons/icon.svg?v=219"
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

/* v217 (A-20): ao sair da conta, a página pede para apagar as leituras em cache. */
self.addEventListener("message", event => {
  if (event?.data?.type !== "PURGE_USER_DATA") return;
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("my-plan-data-")).map(k => caches.delete(k))))
      .catch(() => {})
  );
});
