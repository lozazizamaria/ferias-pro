/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v218";
const DATA_CACHE = "my-plan-data-v218";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=218",
  "/qt-planning.css?v=218",
  "/report-studio.css?v=218",
  "/sobre.css?v=218",
  "/sobre.js?v=218",
  "/i18n.js?v=218",
  "/save-feedback.js?v=218",
  "/card-share.js?v=218",
  "/locales/pt-BR.json?v=218",
  "/locales/en-US.json?v=218",
  "/locales/es.json?v=218",
  "/locales/fr.json?v=218",
  "/locales/it.json?v=218",
  "/locales/de.json?v=218",
  "/locales/zh-CN.json?v=218",
  "/portal-layer.js?v=218",
  "/shared-utils.js?v=218",
  "/user-identity-resolver.js?v=218",
  "/user-associations-ui.js?v=218",
  "/travel-engine.js?v=218",
  "/qt-planning-engine.js?v=218",
  "/qt-planning-export.js?v=218",
  "/qt-planning-f39.js?v=218",
  "/report-studio.js?v=218",
  "/vehicles.js?v=218",
  "/countries.js?v=218",
  "/data.js?v=218",
  "/maps.js?v=218",
  "/calendar.js?v=218",
  "/drive.js?v=218",
  "/report.js?v=218",
  "/report-sections.js?v=218",
  "/api.js?v=218",
  "/audio-source.js?v=218",
  "/field-dictation.js?v=218",
  "/minutes.js?v=218",
  "/pro-annual.js?v=218",
  "/date-range-picker.js?v=218",
  "/diagram-share.js?v=218",
  "/checklists.js?v=218",
  "/pro-bi.js?v=218",
  "/actions-log.js?v=218",
  "/card-relations.js?v=218",
  "/linked-items.js?v=218",
  "/user-admin.js?v=218",
  "/pro.js?v=218",
  "/personal-map.js?v=218",
  "/splitwise.js?v=218",
  "/journey.js?v=218",
  "/mobile-export.js?v=218",
  "/notifications.js?v=218",
  "/card-presentation.js?v=218",
  "/mobile-shell.js?v=218",
  "/doc-editor.js?v=218",
  "/event-hovercard.js?v=218",
  "/pm.css?v=218",
  "/pm-hub.js?v=218",
  "/bizagi-core.js?v=218",
  "/bizagi-pro.js?v=218",
  "/bizagi-pro.css?v=218",
  "/mindmap-core.js?v=218",
  "/mindmap.js?v=218",
  "/mindmap.css?v=218",
  "/agenda-core.js?v=218",
  "/agenda.js?v=218",
  "/rec-guard.js?v=218",
  "/agenda.css?v=218",
  "/notebook-core.js?v=218",
  "/meeting-notebook.js?v=218",
  "/notebook.css?v=218",
  "/pm-hub-filters.js?v=218",
  "/desktop-sidebar.js?v=218",
  "/desktop-sidebar.css?v=218",
  "/board-columns.js?v=218",
  "/board-columns.css?v=218",
  "/billing.js?v=218",
  "/billing.css?v=218",
  "/whatsapp.css?v=218",
  "/nova.css?v=218",
  "/nova.js?v=218",
  "/whatsapp-copilot.js?v=218",
  "/ai-chat.js?v=218",
  "/ai-chat.css?v=218",
  "/field-dictation.css?v=218",
  "/gcal-auto.js?v=218",
  "/storage-meter.js?v=218",
  "/billing-admin.js?v=218",
  "/brand-admin.js?v=218",
  "/ziza-look-admin.js?v=218",
  "/landing-pricing.js?v=218",
  "/pm-deps.js?v=218",
  "/pm-calendar.js?v=218",
  "/pm-templates.js?v=218",
  "/pm-capacity.js?v=218",
  "/pm-myday.js?v=218",
  "/pm-automations.js?v=218",
  "/pm-ai.js?v=218",
  "/pm-raid.js?v=218",
  "/pm-trash.js?v=218",
  "/admin-profile-edit.js?v=218",
  "/app.js?v=218",
  "/manifest.webmanifest?v=218",
  "/icons/icon-192.png?v=218",
  "/icons/icon-512.png?v=218",
  "/icons/icon.svg?v=218"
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
