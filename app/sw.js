/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v217";
const DATA_CACHE = "my-plan-data-v217";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=217",
  "/qt-planning.css?v=217",
  "/report-studio.css?v=217",
  "/sobre.css?v=217",
  "/sobre.js?v=217",
  "/i18n.js?v=217",
  "/save-feedback.js?v=217",
  "/card-share.js?v=217",
  "/locales/pt-BR.json?v=217",
  "/locales/en-US.json?v=217",
  "/locales/es.json?v=217",
  "/locales/fr.json?v=217",
  "/locales/it.json?v=217",
  "/locales/de.json?v=217",
  "/locales/zh-CN.json?v=217",
  "/portal-layer.js?v=217",
  "/shared-utils.js?v=217",
  "/user-identity-resolver.js?v=217",
  "/user-associations-ui.js?v=217",
  "/travel-engine.js?v=217",
  "/qt-planning-engine.js?v=217",
  "/qt-planning-export.js?v=217",
  "/qt-planning-f39.js?v=217",
  "/report-studio.js?v=217",
  "/vehicles.js?v=217",
  "/countries.js?v=217",
  "/data.js?v=217",
  "/maps.js?v=217",
  "/calendar.js?v=217",
  "/drive.js?v=217",
  "/report.js?v=217",
  "/report-sections.js?v=217",
  "/api.js?v=217",
  "/audio-source.js?v=217",
  "/field-dictation.js?v=217",
  "/minutes.js?v=217",
  "/pro-annual.js?v=217",
  "/date-range-picker.js?v=217",
  "/diagram-share.js?v=217",
  "/checklists.js?v=217",
  "/pro-bi.js?v=217",
  "/actions-log.js?v=217",
  "/card-relations.js?v=217",
  "/linked-items.js?v=217",
  "/user-admin.js?v=217",
  "/pro.js?v=217",
  "/personal-map.js?v=217",
  "/splitwise.js?v=217",
  "/journey.js?v=217",
  "/mobile-export.js?v=217",
  "/notifications.js?v=217",
  "/card-presentation.js?v=217",
  "/mobile-shell.js?v=217",
  "/doc-editor.js?v=217",
  "/event-hovercard.js?v=217",
  "/pm.css?v=217",
  "/pm-hub.js?v=217",
  "/bizagi-core.js?v=217",
  "/bizagi-pro.js?v=217",
  "/bizagi-pro.css?v=217",
  "/mindmap-core.js?v=217",
  "/mindmap.js?v=217",
  "/mindmap.css?v=217",
  "/agenda-core.js?v=217",
  "/agenda.js?v=217",
  "/rec-guard.js?v=217",
  "/agenda.css?v=217",
  "/notebook-core.js?v=217",
  "/meeting-notebook.js?v=217",
  "/notebook.css?v=217",
  "/pm-hub-filters.js?v=217",
  "/desktop-sidebar.js?v=217",
  "/desktop-sidebar.css?v=217",
  "/board-columns.js?v=217",
  "/board-columns.css?v=217",
  "/billing.js?v=217",
  "/billing.css?v=217",
  "/whatsapp.css?v=217",
  "/nova.css?v=217",
  "/nova.js?v=217",
  "/whatsapp-copilot.js?v=217",
  "/ai-chat.js?v=217",
  "/ai-chat.css?v=217",
  "/field-dictation.css?v=217",
  "/gcal-auto.js?v=217",
  "/storage-meter.js?v=217",
  "/billing-admin.js?v=217",
  "/brand-admin.js?v=217",
  "/ziza-look-admin.js?v=217",
  "/landing-pricing.js?v=217",
  "/pm-deps.js?v=217",
  "/pm-calendar.js?v=217",
  "/pm-templates.js?v=217",
  "/pm-capacity.js?v=217",
  "/pm-myday.js?v=217",
  "/pm-automations.js?v=217",
  "/pm-ai.js?v=217",
  "/pm-raid.js?v=217",
  "/pm-trash.js?v=217",
  "/admin-profile-edit.js?v=217",
  "/app.js?v=217",
  "/manifest.webmanifest?v=217",
  "/icons/icon-192.png?v=217",
  "/icons/icon-512.png?v=217",
  "/icons/icon.svg?v=217"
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
