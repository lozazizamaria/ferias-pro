/* ===== Service Worker PWA — Ziza (Network-First Shell + Leituras Offline) ===== */
const CACHE = "my-plan-v220";
const DATA_CACHE = "my-plan-data-v220";
const SHELL = [
  "/",
  "/index.html",
  "/como-usar.html",
  "/styles.css?v=220",
  "/qt-planning.css?v=220",
  "/report-studio.css?v=220",
  "/sobre.css?v=220",
  "/sobre.js?v=220",
  "/i18n.js?v=220",
  "/save-feedback.js?v=220",
  "/card-share.js?v=220",
  "/locales/pt-BR.json?v=220",
  "/locales/en-US.json?v=220",
  "/locales/es.json?v=220",
  "/locales/fr.json?v=220",
  "/locales/it.json?v=220",
  "/locales/de.json?v=220",
  "/locales/zh-CN.json?v=220",
  "/portal-layer.js?v=220",
  "/shared-utils.js?v=220",
  "/user-identity-resolver.js?v=220",
  "/user-associations-ui.js?v=220",
  "/travel-engine.js?v=220",
  "/qt-planning-engine.js?v=220",
  "/qt-planning-export.js?v=220",
  "/qt-planning-f39.js?v=220",
  "/report-studio.js?v=220",
  "/vehicles.js?v=220",
  "/countries.js?v=220",
  "/data.js?v=220",
  "/maps.js?v=220",
  "/calendar.js?v=220",
  "/drive.js?v=220",
  "/report.js?v=220",
  "/report-sections.js?v=220",
  "/api.js?v=220",
  "/audio-source.js?v=220",
  "/field-dictation.js?v=220",
  "/minutes.js?v=220",
  "/pro-annual.js?v=220",
  "/date-range-picker.js?v=220",
  "/diagram-share.js?v=220",
  "/checklists.js?v=220",
  "/pro-bi.js?v=220",
  "/actions-log.js?v=220",
  "/card-relations.js?v=220",
  "/linked-items.js?v=220",
  "/user-admin.js?v=220",
  "/pro.js?v=220",
  "/personal-map.js?v=220",
  "/splitwise.js?v=220",
  "/journey.js?v=220",
  "/mobile-export.js?v=220",
  "/notifications.js?v=220",
  "/card-presentation.js?v=220",
  "/mobile-shell.js?v=220",
  "/doc-editor.js?v=220",
  "/event-hovercard.js?v=220",
  "/pm.css?v=220",
  "/pm-hub.js?v=220",
  "/bizagi-core.js?v=220",
  "/bizagi-pro.js?v=220",
  "/bizagi-pro.css?v=220",
  "/mindmap-core.js?v=220",
  "/mindmap.js?v=220",
  "/mindmap.css?v=220",
  "/agenda-core.js?v=220",
  "/agenda.js?v=220",
  "/rec-guard.js?v=220",
  "/agenda.css?v=220",
  "/notebook-core.js?v=220",
  "/meeting-notebook.js?v=220",
  "/notebook.css?v=220",
  "/pm-hub-filters.js?v=220",
  "/desktop-sidebar.js?v=220",
  "/desktop-sidebar.css?v=220",
  "/board-columns.js?v=220",
  "/board-columns.css?v=220",
  "/billing.js?v=220",
  "/billing.css?v=220",
  "/whatsapp.css?v=220",
  "/nova.css?v=220",
  "/nova.js?v=220",
  "/whatsapp-copilot.js?v=220",
  "/ai-chat.js?v=220",
  "/ai-chat.css?v=220",
  "/field-dictation.css?v=220",
  "/gcal-auto.js?v=220",
  "/storage-meter.js?v=220",
  "/billing-admin.js?v=220",
  "/brand-admin.js?v=220",
  "/ziza-look-admin.js?v=220",
  "/landing-pricing.js?v=220",
  "/pm-deps.js?v=220",
  "/pm-calendar.js?v=220",
  "/pm-templates.js?v=220",
  "/pm-capacity.js?v=220",
  "/pm-myday.js?v=220",
  "/pm-automations.js?v=220",
  "/pm-ai.js?v=220",
  "/pm-raid.js?v=220",
  "/pm-trash.js?v=220",
  "/admin-profile-edit.js?v=220",
  "/app.js?v=220",
  "/manifest.webmanifest?v=220",
  "/icons/icon-192.png?v=220",
  "/icons/icon-512.png?v=220",
  "/icons/icon.svg?v=220",
  "/icons/apple-touch-icon.png?v=220",
  "/card-merge-ui.js?v=220",
  "/project-merge.js?v=220",
  "/trello-import.js?v=220"
];

/* v220 (A-25): pré-cache resiliente — um arquivo ausente não derruba o resto.
   Baixa em lotes pequenos com Promise.allSettled e ignora as falhas individuais. */
const PRECACHE_BATCH = 8;
async function precacheShell() {
  const cache = await caches.open(CACHE);
  for (let i = 0; i < SHELL.length; i += PRECACHE_BATCH) {
    const batch = SHELL.slice(i, i + PRECACHE_BATCH);
    await Promise.allSettled(batch.map(url => cache.add(url)));
  }
}

/* Locales e ícones mudam só o ?v=NN: offline, aceitamos a cópia de outra versão. */
function ignoreSearchAllowed(url) {
  return url.pathname.startsWith("/locales/") || url.pathname.startsWith("/icons/");
}

/* Apenas leituras essenciais GET ficam disponíveis em fallback offline read-only. */
const OFFLINE_API = [
  "/api/auth/me",
  "/api/auth/config",
  "/api/trips",
  "/api/crossings"
];

self.addEventListener("install", event => {
  event.waitUntil(precacheShell().catch(() => {}));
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
        if (ignoreSearchAllowed(url)) {
          const loose = await caches.match(request, { ignoreSearch: true });
          if (loose) return loose;
        }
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
