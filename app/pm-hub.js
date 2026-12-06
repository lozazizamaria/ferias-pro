/* ==========================================================================
   My Plan — Central de Gestão (Modo Profissional).
   Abas: Meu Dia · Portfólio · Capacidade · Riscos & Decisões · Automações ·
   Modelos · IA · Lixeira · Agenda. Cada aba carrega seu módulo sob demanda.
   ========================================================================== */
(function (root) {
  "use strict";
  const t = (k, v, fb) => (root.MyPlanI18n ? root.MyPlanI18n.t(k, v || null, fb) : fb);
  const U = () => root.MyPlanUtils;
  const esc = s => U().esc(s);
  const ico = (n, s = 15) => root.MyPlanIcons.icon(n, s);
  const C = () => root.MyPlanHubCore || {};

  const TABS = [
    { id: "myday", icon: "sun", mod: "myday", fn: "renderMyDay", key: "pm.hub.tabs.myday", fb: "Meu Dia" },
    { id: "portfolio", icon: "briefcase", mod: "myday", fn: "renderPortfolio", key: "pm.hub.tabs.portfolio", fb: "Portfólio" },
    { id: "capacity", icon: "users", mod: "capacity", fn: "render", key: "pm.hub.tabs.capacity", fb: "Capacidade" },
    { id: "raid", icon: "shield", mod: "raid", fn: "render", key: "pm.hub.tabs.raid", fb: "Riscos & Decisões" },
    { id: "automations", icon: "zap", mod: "automations", fn: "render", key: "pm.hub.tabs.automations", fb: "Automações" },
    { id: "templates", icon: "layers", mod: "templates", fn: "render", key: "pm.hub.tabs.templates", fb: "Modelos" },
    { id: "ai", icon: "sparkles", mod: "pmAi", fn: "render", key: "pm.hub.tabs.ai", fb: "IA do Projeto" },
    { id: "calendar", icon: "calendar", mod: "calendarLinks", fn: "renderHub", key: "pm.hub.tabs.calendar", fb: "Agenda" },
    { id: "trash", icon: "trash", mod: "trash", fn: "render", key: "pm.hub.tabs.trash", fb: "Lixeira" }
  ];
  let active = "myday";
  let renderSeq = 0;

  /* ---------- Filtros compartilhados por todas as abas da Gestão ---------- */
  const FILTER_KEY = "myplan.hub.filters.v1";
  const F = () => root.MyPlanHubFilters || null;
  let filters = null;
  let filterUi = null;

  function loadFilters() {
    const base = F() ? F().defaults() : {};
    try {
      const raw = localStorage.getItem(FILTER_KEY);
      if (raw) return Object.assign(base, JSON.parse(raw) || {});
    } catch {}
    return base;
  }
  function getFilters() {
    if (!filters) filters = loadFilters();
    return filters;
  }
  function setFilters(patch) {
    filters = Object.assign(getFilters(), patch || {});
    try { localStorage.setItem(FILTER_KEY, JSON.stringify(filters)); } catch {}
    renderActive(document.getElementById("view-pro-hub"));
  }
  function resetFilters() {
    filters = F() ? F().defaults() : {};
    try { localStorage.removeItem(FILTER_KEY); } catch {}
    renderActive(document.getElementById("view-pro-hub"));
  }
  /** Cartões de todos os projetos selecionados, com o id do projeto anotado. */
  function rawCards(opts = {}) {
    const trips = C().getSelectedTrips?.() || [];
    const out = [];
    trips.forEach(tr => (tr?.data?.activities || []).forEach(a => {
      if (!a || (!opts.includeArchived && a.archived)) return;
      if (!a.__tripId) { try { Object.defineProperty(a, "__tripId", { value: tr.id, enumerable: false, configurable: true }); } catch { a.__tripId = tr.id; } }
      out.push(a);
    }));
    return out;
  }

  function emptyState(icon, text) {
    return `<div class="empty-state">${ico(icon, 28)}<p>${esc(text)}</p></div>`;
  }

  /** API compartilhada pelas abas (isola os módulos do app.js/pro.js). */
  const hub = {
    getTrip: () => C().getActiveTrip?.() || null,
    getData: () => {
      const tr = C().getActiveTrip?.();
      return tr ? (tr.data || C().getState?.()) : (C().getState?.() || null);
    },
    /** Cartões já filtrados pelos Filtros da Gestão (passe {raw:true} para ignorá-los). */
    getCards: (opts = {}) => {
      const list = rawCards(opts);
      const mod = F();
      if (opts.raw || !mod) return list;
      return mod.filterCards(list, getFilters(), {
        user: root.FeriasApi?.getUser?.() || null,
        ctx: C().identityContext?.() || null,
        today: root.MyPlanUtils.todayIso(),
        isDone: c => (C().isCardDone ? C().isCardDone(c) : Boolean(c?.completed)),
        tripIdOf: c => c?.__tripId || ""
      });
    },
    getFilters: () => Object.assign({}, getFilters()),
    setFilters,
    getSelectedTrips: () => C().getSelectedTrips?.() || [],
    save: (msg) => C().save?.(msg || null),
    saveTrip: (trip, msg) => C().saveTripRecord?.(trip, msg || null),
    toast: (m) => C().toast?.(m),
    uid: () => (C().uid ? C().uid() : "c_" + Math.random().toString(36).slice(2, 10)),
    openCard: (id) => C().openCard?.(id),
    openProject: (id) => C().openProject?.(id),
    isDone: (card, data) => (C().isCardDone ? C().isCardDone(card, data) : Boolean(card?.completed)),
    identityContext: () => C().identityContext?.() || null,
    getUser: () => root.FeriasApi?.getUser?.() || null,
    fmtDate: (iso) => (C().fmtDate ? C().fmtDate(iso) : iso),
    prioLabel: (p) => t(`pm.prio.${String(p || "Média").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()}`, null, p || "Média"),
    isViewer: () => (C().getActiveTrip?.()?.role === "viewer"),
    emptyState,
    loadAllProProjects: async () => {
      const api = root.FeriasApi;
      const only = getFilters().project;
      const selected = C().getSelectedTrips?.() || [];
      const byId = new Map(selected.map(tr => [tr.id, tr]));
      try {
        const list = await api.listTrips();
        const all = [...(list.ownTrips || []), ...(list.sharedTrips || [])].filter(x => x.mode === "professional").slice(0, 40);
        const missing = all.filter(x => !byId.has(x.id));
        const results = await Promise.all(missing.map(x => api.getTrip(x.id).then(r => r?.trip || null).catch(() => null)));
        results.forEach(tr => { if (tr) byId.set(tr.id, tr); });
        const out = all.map(x => byId.get(x.id)).filter(Boolean);
        return (only && only !== "all") ? out.filter(tr => tr.id === only) : out;
      } catch {
        return (only && only !== "all") ? selected.filter(tr => tr.id === only) : selected;
      }
    }
  };

  async function renderActive(view) {
    const seq = ++renderSeq;
    const tab = TABS.find(x => x.id === active) || TABS[0];
    const panel = view.querySelector("#pmHubPanel");
    panel.setAttribute("aria-labelledby", `pmHubTab-${tab.id}`);
    if (!panel.firstElementChild) panel.innerHTML = `<div class="skeleton" style="height:120px"></div>`;
    const mod = await U().loadLazyModule(tab.mod);
    if (seq !== renderSeq) return;
    if (!mod || typeof mod[tab.fn] !== "function") {
      panel.innerHTML = emptyState("alertTriangle", t("pm.hub.loadError", null, "Não foi possível carregar este módulo. Verifique a conexão."));
      return;
    }
    try { await mod[tab.fn](panel, hub); }
    catch (err) {
      console.error(err);
      panel.innerHTML = emptyState("alertTriangle", t("pm.hub.loadError", null, "Não foi possível carregar este módulo. Verifique a conexão."));
    }
  }

  function render(view) {
    if (!view) view = document.getElementById("view-pro-hub");
    if (!view) return;
    if (!view.querySelector(".pm-hub")) {
      view.innerHTML = `
        <div class="card pm-hub">
          <div class="card-head pm-hub-head">
            <h2>${ico("compass", 17)} <span>${esc(t("pm.hub.title", null, "Central de Gestão"))}</span></h2>
            <div class="pm-hub-head-actions" id="pmHubFilterHost"></div>
          </div>
          <div class="pm-hub-tabs" role="tablist" aria-label="${esc(t("pm.hub.title", null, "Central de Gestão"))}"></div>
          <div class="pm-hub-panel" id="pmHubPanel" role="tabpanel" tabindex="0"></div>
        </div>`;
    }
    const tabsEl = view.querySelector(".pm-hub-tabs");
    view.querySelector(".pm-hub-head h2 span").textContent = t("pm.hub.title", null, "Central de Gestão");
    tabsEl.innerHTML = TABS.map(x => `<button type="button" role="tab" class="pm-hub-tab${x.id === active ? " active" : ""}" id="pmHubTab-${x.id}" data-hub-tab="${x.id}" aria-selected="${x.id === active}" tabindex="${x.id === active ? 0 : -1}">${ico(x.icon, 15)}<span>${esc(t(x.key, null, x.fb))}</span></button>`).join("");
    tabsEl.querySelectorAll("[data-hub-tab]").forEach(b => {
      b.onclick = () => { active = b.dataset.hubTab; render(view); };
      b.onkeydown = e => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        const i = TABS.findIndex(x => x.id === active);
        active = TABS[(i + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length].id;
        render(view);
        view.querySelector(`#pmHubTab-${active}`)?.focus();
      };
    });
    mountFilters(view);
    renderActive(view);
  }

  /** Botão "Filtros" no cabeçalho da Gestão (carregado sob demanda). */
  function mountFilters(view) {
    const host = view.querySelector("#pmHubFilterHost");
    if (!host) return;
    const paint = () => {
      const mod = F();
      if (!mod || typeof mod.mountButton !== "function") return;
      filterUi = mod.mountButton(host, {
        get: getFilters,
        set: setFilters,
        reset: resetFilters,
        options: () => mod.buildOptions(rawCards({ includeArchived: true }), C().getSelectedTrips?.() || [], C().identityContext?.() || null)
      });
    };
    if (F()) paint();
    else U().loadLazyModule("hubFilters").then(() => paint()).catch(() => {});
  }

  function open(tabId) {
    if (tabId && TABS.some(x => x.id === tabId)) active = tabId;
    if (C().switchProView) C().switchProView("pro-hub");
    render();
  }

  root.MyPlanHub = { render, open, hub, TABS, getActive: () => active };
})(window);
