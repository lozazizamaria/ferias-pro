/* ============================================================================
   Ziza — Interface Executiva 5 Abas: Planejamento QT F-39 & F-5 (v87)
   Acesso exclusivo: Modo Profissional + Conta Super Admin.
   ============================================================================ */
(function () {
  "use strict";

  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => window.MyPlanUtils?.esc ? window.MyPlanUtils.esc(s) : String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const toast = (msg) => window.MyPlanUtils?.toast?.(msg);

  const ICON_SVG = {
    gauge: '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
    sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="3.5"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.25a3.5 3.5 0 0 1 0 6.5"/>',
    layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
    chart: '<path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
    building: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01"/><path d="M16 6h.01"/><path d="M12 6h.01"/><path d="M12 10h.01"/><path d="M12 14h.01"/><path d="M16 10h.01"/><path d="M16 14h.01"/><path d="M8 10h.01"/><path d="M8 14h.01"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    edit: '<path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
    trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>',
    sparkles: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>',
    alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    compare: '<rect x="3" y="4" width="7" height="16" rx="1"/><rect x="14" y="4" width="7" height="16" rx="1"/>',
    refresh: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    filter: '<path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="15" y2="17"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>',
    up: '<polyline points="18 15 12 9 6 15"/>',
    down: '<polyline points="6 9 12 15 18 9"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'
  };

  /** Opções de origem do piloto: F-5M, A-29, A-1M e Outro. */
  function originOptionsHtml(current) {
    const E = getEng();
    const opts = (E && E.ORIGIN_OPTIONS) || ["F-5", "A-29", "A-1M", "OUTRO"];
    const labels = (E && E.ORIGIN_LABELS) || {};
    const cur = E && E.normalizeOrigin ? E.normalizeOrigin(current) : String(current || "F-5");
    return opts
      .map(o => `<option value="${esc(o)}"${cur === o ? " selected" : ""}>${esc(labels[o] || o)}</option>`)
      .join("");
  }

  function ico(name, sz = 15) {
    const inner = ICON_SVG[name] || ICON_SVG.gauge;
    return `<svg class="mp-ico" viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  }

  const RANK_HEX = {
    "2T": "#64748B",
    "1T": "#0EA5E9",
    "TEN": "#0284C7",
    "CP": "#2563EB",
    "MJ": "#7C3AED",
    "TC": "#334155",
    "CL": "#D97706"
  };

  const LOCAL_STORAGE_KEY = "myplan_qt_f39_superadmin_v1";

  let store = {
    loaded: false,
    loading: false,
    saving: false,
    dirty: false,
    scenarios: [],
    activeScenarioId: ""
  };

  let ui = {
    activeSubTab: "simple", // simple | premises | f5 | f39 | dashboard | base2
    simpleYear: 2035,
    simpleSnapshots: {},
    simpleRaf: 0,
    horizonEnd: 2040,         // 2035 | 2036 | 2040
    rankChartMode: "stacked", // stacked | grouped
    showTargetLine: true,
    f5ChartMode: "role",      // role | rank | unit
    f5ExpandTo2040: false,
    f5FilterUae: "all",
    f5Search: "",
    saveTimer: null,
    // Slot ÚNICO de saída IA — gerar qualquer novo elemento apaga imediatamente o anterior
    activeAi: null,
    aiLoadingTarget: null
  };

  function getEng() {
    return window.MyPlanQtPlanningEngine;
  }

  function isAuthorized() {
    const Eng = getEng();
    const u = window.FeriasApi?.getUser?.();
    const mode = document.documentElement.getAttribute("data-mode") || "personal";
    return Boolean(Eng && window.FeriasApi?.isServer?.() && Eng.canAccessQtModule(u, mode));
  }

  function getActiveScenario() {
    const found = store.scenarios.find(s => s.id === store.activeScenarioId);
    return found || store.scenarios[0] || null;
  }

  function getHorizonYears(sim) {
    return sim.years.filter(y => y <= ui.horizonEnd);
  }

  /* ---------- Cabeçalho de Coluna com Edição em Lote (Coluna Inteira) ---------- */
  function thBulk(label, bulkKey, extraCls = "") {
    const clsAttr = extraCls ? ` class="${extraCls}"` : "";
    return `<th${clsAttr}><span class="qtp-th-inner"><span>${label}</span><button type="button" class="qtp-col-bulk-btn" data-qtp-bulk="${esc(bulkKey)}" title="Editar coluna inteira de uma vez" aria-label="Editar coluna ${esc(label)} em lote">${ico("edit", 11)}</button></span></th>`;
  }

  /* ---------- Dados-semente privados (v217: só chegam do servidor, cache local do Super Admin) ---------- */
  const QT_DEFAULTS_CACHE_KEY = "myplan-qt-defaults-v1";
  function restoreCachedDefaults() {
    const Eng = getEng();
    if (!Eng || typeof Eng.setDefaultData !== "function") return;
    if (typeof Eng.hasDefaultData === "function" && Eng.hasDefaultData()) return;
    try {
      const raw = localStorage.getItem(QT_DEFAULTS_CACHE_KEY);
      if (raw) Eng.setDefaultData(JSON.parse(raw));
    } catch {}
  }

  /* ---------- Persistência (Servidor Super Admin + Fallback Local) ---------- */
  async function loadStoreFromServer() {
    const Eng = getEng();
    if (!Eng || store.loading) return;
    store.loading = true;
    try {
      const res = await fetch("/api/admin/qt-planning", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        if (data?.defaults && typeof Eng.setDefaultData === "function") {
          Eng.setDefaultData(data.defaults);
          try { localStorage.setItem(QT_DEFAULTS_CACHE_KEY, JSON.stringify(data.defaults)); } catch {}
        }
        const payload = data?.qtPlanningF39;
        if (payload && Array.isArray(payload.scenarios) && payload.scenarios.length) {
          store.scenarios = payload.scenarios.map(s => Eng.createDefaultScenario(s.name, s));
          store.activeScenarioId = payload.activeScenarioId || store.scenarios[0].id;
          store.loaded = true;
          return;
        }
      }
    } catch {}

    restoreCachedDefaults();
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.scenarios) && parsed.scenarios.length) {
          store.scenarios = parsed.scenarios.map(s => Eng.createDefaultScenario(s.name, s));
          store.activeScenarioId = parsed.activeScenarioId || store.scenarios[0].id;
          store.loaded = true;
          return;
        }
      }
    } catch {}

    store.scenarios = Eng.createPresetScenarios();
    store.activeScenarioId = store.scenarios[0].id;
    store.loaded = true;
  }

  async function persistStore(showToastMsg = false) {
    if (!isAuthorized() || !store.scenarios.length) return;
    store.saving = true;
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify({
        activeScenarioId: store.activeScenarioId,
        scenarios: store.scenarios
      }));
    } catch {}

    try {
      const res = await fetch("/api/admin/qt-planning", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activeScenarioId: store.activeScenarioId,
          scenarios: store.scenarios
        })
      });
      if (!res.ok) throw new Error("Falha ao salvar no servidor.");
      store.dirty = false;
      if (showToastMsg) toast("Cenário QT F-39 salvo com sucesso.");
    } catch (err) {
      if (showToastMsg) toast(err.message || "Erro ao salvar cenário QT F-39.");
    } finally {
      store.saving = false;
      updateSaveBadge();
    }
  }

  function markDirtyAndScheduleSave() {
    store.dirty = true;
    const sc = getActiveScenario();
    if (sc) sc.updatedAt = Date.now();
    updateSaveBadge();
    clearTimeout(ui.saveTimer);
    ui.saveTimer = setTimeout(() => { persistStore(false); }, 1100);
  }

  function updateSaveBadge() {
    const badge = $("#qtpSaveState");
    if (!badge) return;
    if (store.saving) {
      badge.textContent = "Salvando...";
      badge.className = "qtp-badge warn";
    } else if (store.dirty) {
      badge.textContent = "Alterações pendentes";
      badge.className = "qtp-badge warn";
    } else {
      badge.textContent = "Sincronizado";
      badge.className = "qtp-badge ok";
    }
  }

  /* ---------- Motor de IA (Slot Único: gerar novo apaga imediatamente anteriores) ---------- */
  function buildCompactAiContext(sc, sim, years) {
    const f39Rows = sim.f39Yearly.filter(r => years.includes(r.year));
    const f5Rows = sim.f5Yearly.filter(r => years.includes(r.year));
    return {
      scenarioName: sc.name,
      horizon: `${years[0]}-${years[years.length - 1]}`,
      premises: {
        basePfoYear: sc.basePfoYear,
        bipostoDelayYears: sc.bipostoDelayYears,
        effectivePfoYear: sim.effectivePfoYear,
        minHoursPerPilot: sc.minHoursPerPilot,
        idealMaxHoursPerPilot: sc.idealMaxHoursPerPilot,
        attritionPct: sc.attritionPct,
        f39Stay: `${sc.f39StandardStayYears}-${sc.f39MaxStayYears || 8}a`,
        f5Stay: `${sc.f5StandardStayYears}-${sc.f5MaxStayYears || 8}a`,
        enforceLeadership: Boolean(sc.enforceLeadership),
        pyramidTargets: sim.pyramidTargets
      },
      secondBase: {
        openingYear: sim.secondBase.openingYear,
        triggerReason: sim.secondBase.triggerReason,
        why: sim.secondBase.whyExplanation
      },
      f39Timeline: f39Rows.map(r => ({
        y: r.year,
        anv: r.fleet.totalAnv,
        h: r.fleet.totalHours,
        pil: r.totalPilots,
        hPil: r.realHoursPerPilot,
        inF5: r.intakeF5,
        inA29: r.intakeA29,
        exits: r.exitsCount,
        tc: r.byRank.TC || 0,
        mj: r.byRank.MJ || 0,
        cp: r.byRank.CP || 0,
        ten: (r.byRank.TEN || 0) + (r.byRank["1T"] || 0) + (r.byRank["2T"] || 0)
      })),
      f5Timeline: f5Rows.map(r => ({
        y: r.year,
        qt: r.qtTarget,
        act: r.activeCount,
        nat: r.naturalExits,
        drn: r.drainedToF39,
        pfoSug: r.suggestedPfos,
        bal: r.balance
      })),
      skippedTurmas: sim.skippedTurmas,
      bottlenecksCount: sim.bottlenecks.length
    };
  }

  async function requestAiFor(targetId, sc, sim, years) {
    const Eng = getEng();
    // Regra absoluta: apagar imediatamente qualquer elemento IA gerado anteriormente
    ui.activeAi = null;
    ui.aiLoadingTarget = targetId;
    render();

    const fallback = Eng.buildDeterministicAiAnalysis(sim, targetId, years);
    let result = null;
    try {
      const res = await fetch("/api/admin/qt-planning/ai", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetId,
          context: buildCompactAiContext(sc, sim, years)
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.ok && !data.usedFallback && data.analysis && data.analysis.summary) {
          result = {
            targetId,
            title: data.analysis.title || fallback.title,
            summary: data.analysis.summary,
            bullets: Array.isArray(data.analysis.bullets) && data.analysis.bullets.length ? data.analysis.bullets : fallback.bullets,
            recommendations: Array.isArray(data.analysis.recommendations) && data.analysis.recommendations.length ? data.analysis.recommendations : fallback.recommendations,
            source: "gemini"
          };
        }
      }
    } catch {}

    // Só aplica se este ainda for o alvo ativo (evita corrida se o usuário clicar em outro)
    if (ui.aiLoadingTarget !== targetId) return;
    ui.aiLoadingTarget = null;
    ui.activeAi = result || fallback;
    render();
  }

  function renderAiSlot(targetId) {
    if (ui.aiLoadingTarget === targetId) {
      return `
        <div class="qtp-ai-panel" data-qtp-ai-slot="${esc(targetId)}">
          <div class="qtp-ai-panel-head">
            <strong>${ico("sparkles", 15)} Gerando análise com IA...</strong>
            <span class="qtp-badge info">Processando</span>
          </div>
          <p>Analisando efetivos F-39 e F-5, entradas/saídas, liderança (TC/MJ), atrito e abertura da 2ª Base...</p>
        </div>
      `;
    }
    if (!ui.activeAi || ui.activeAi.targetId !== targetId) return "";

    const ai = ui.activeAi;
    let applyBtnHtml = "";
    if (targetId === "premises") {
      applyBtnHtml = `<button type="button" class="btn primary small" data-qtp-ai-apply="premises">${ico("check", 13)} Aplicar Padrão Sugerido</button>`;
    } else if (targetId === "f5") {
      applyBtnHtml = `<button type="button" class="btn primary small" data-qtp-ai-apply="f5">${ico("check", 13)} Aplicar PFOs Sugeridos pela IA</button>`;
    } else if (targetId === "f39") {
      applyBtnHtml = `<button type="button" class="btn primary small" data-qtp-ai-apply="f39">${ico("check", 13)} Aplicar Escalonamento Sugerido pela IA</button>`;
    }

    return `
      <div class="qtp-ai-panel" data-qtp-ai-slot="${esc(targetId)}">
        <div class="qtp-ai-panel-head">
          <strong>${ico("sparkles", 15)} ${esc(ai.title)}</strong>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <span class="qtp-badge ${ai.source === "gemini" ? "ok" : "info"}">${ai.source === "gemini" ? "Gemini IA" : "Motor Analítico IA"}</span>
            ${applyBtnHtml}
            <button type="button" class="btn ghost small" data-qtp-ai-close aria-label="Fechar explicação IA">${ico("x", 13)} Fechar</button>
          </div>
        </div>
        <p>${esc(ai.summary)}</p>
        ${ai.bullets?.length ? `<ul class="qtp-ai-list">${ai.bullets.map(b => `<li>${esc(b)}</li>`).join("")}</ul>` : ""}
        ${ai.recommendations?.length ? `
          <div class="qtp-ai-recs">
            ${ai.recommendations.map(r => `<div class="qtp-ai-rec-item">${ico("sparkles", 13)}<span>${esc(r)}</span></div>`).join("")}
          </div>
        ` : ""}
      </div>
    `;
  }

  function renderChartAiBar(targetId, caption) {
    const busy = ui.aiLoadingTarget === targetId;
    return `
      <div class="qtp-chart-ai-bar">
        <span class="qtp-hint">${esc(caption)}</span>
        <button type="button" class="qtp-ai-btn" data-qtp-ai-btn="${esc(targetId)}" ${busy ? "disabled" : ""}>
          ${ico("sparkles", 14)} ${busy ? "Gerando..." : "Gerar explicação com IA"}
        </button>
      </div>
      ${renderAiSlot(targetId)}
    `;
  }

  /* ---------- Tooltip Flutuante dos Gráficos SVG ---------- */
  function ensureTooltipEl() {
    let el = $("#qtpChartTooltip");
    if (!el) {
      el = document.createElement("div");
      el.id = "qtpChartTooltip";
      el.className = "qtp-tooltip";
      el.hidden = true;
      document.body.appendChild(el);
    }
    return el;
  }

  function bindChartTooltips(root) {
    const tip = ensureTooltipEl();
    root.querySelectorAll("[data-qtp-tip]").forEach(node => {
      node.addEventListener("mouseenter", e => {
        tip.innerHTML = node.getAttribute("data-qtp-tip") || "";
        tip.hidden = false;
        moveTip(e);
      });
      node.addEventListener("mousemove", moveTip);
      node.addEventListener("mouseleave", () => { tip.hidden = true; });
    });
    function moveTip(e) {
      const pad = 14;
      const x = Math.min(window.innerWidth - 290, e.clientX + pad);
      const y = Math.min(window.innerHeight - 160, e.clientY + pad);
      tip.style.left = `${Math.max(8, x)}px`;
      tip.style.top = `${Math.max(8, y)}px`;
    }
  }

  /* ---------- Renderização dos Gráficos SVG Interativos ---------- */
  /* ==========================================================================
     FILTRO DE SERIES DOS GRAFICOS — chips persistidos junto com o cenario
     ========================================================================== */
  function visibleSeries(sc, chartId, defs) {
    return getEng().filterVisibleSeries(sc, chartId, defs);
  }

  function renderSeriesFilter(sc, chartId, defs, label) {
    const Eng = getEng();
    const hidden = new Set(Eng.getHiddenChartSeries(sc, chartId));
    const allOn = defs.every(d => !hidden.has(String(d.key)));
    const allOff = defs.every(d => hidden.has(String(d.key)));
    return `
      <div class="qtp-series-filter" role="group" aria-label="${esc(label || tq("seriesFilter", null, "Filtrar series do grafico"))}">
        <span class="qtp-series-filter-lbl">${ico("filter", 13)} ${esc(label || tq("seriesFilter", null, "Series exibidas"))}</span>
        ${defs.map(d => {
          const off = hidden.has(String(d.key));
          return `<button type="button" class="qtp-series-chip${off ? " off" : ""}" data-qtp-series="${esc(d.key)}" data-qtp-series-chart="${esc(chartId)}" aria-pressed="${off ? "false" : "true"}" title="${esc(off ? tq("seriesShow", null, "Exibir") : tq("seriesHide", null, "Ocultar"))}: ${esc(d.label)}">
            <span class="qtp-series-chip-dot" style="background:${d.kind === "line" ? "transparent" : d.color};${d.kind === "line" ? `border-color:${d.color}` : ""}"></span>
            <span>${esc(d.label)}</span>
            ${off ? ico("x", 11) : ico("check", 11)}
          </button>`;
        }).join("")}
        <span class="qtp-series-filter-acts">
          <button type="button" class="btn ghost small" data-qtp-series-all="on" data-qtp-series-chart="${esc(chartId)}"${allOn ? " disabled" : ""}>${esc(tq("seriesAll", null, "Todos"))}</button>
          <button type="button" class="btn ghost small" data-qtp-series-all="off" data-qtp-series-chart="${esc(chartId)}"${allOff ? " disabled" : ""}>${esc(tq("seriesNone", null, "Nenhum"))}</button>
        </span>
      </div>
    `;
  }

  /** Series do Grafico 1 (F-39 por posto) + linha de teto logistico. */
  function buildChart1Series(sim, rows) {
    const Eng = getEng();
    const activeRanks = Eng.filterNonZeroRanks(rows, sim.groupTenentes);
    const defs = activeRanks.map(rk => ({
      key: `rank:${rk}`,
      rank: rk,
      label: Eng.RANK_LABELS[rk] || rk,
      color: RANK_HEX[rk] || "#2563EB",
      kind: "stack",
      get: r => Number(r.byRank[rk]) || 0
    }));
    defs.push({
      key: "targetLine",
      label: tq("capLine", null, "Capacidade Logistica (QT Max)"),
      color: "#F59E0B",
      kind: "line",
      get: r => Number(r.fleet.qtMaxSupported) || 0
    });
    return defs;
  }

  /** Series do Grafico 2 (origem dos pilotos). */
  function buildChart2Series() {
    return [
      { key: "origin:F-5", label: tq("originF5", null, "Origem F-5"), color: "#2563EB", kind: "stack", get: r => Number(r.byOrigin["F-5"]) || 0 },
      { key: "origin:A-29", label: tq("originA29", null, "Origem A-29"), color: "#0D9488", kind: "stack", get: r => Number(r.byOrigin["A-29"]) || 0 },
      { key: "origin:A-1M", label: tq("originA1M", null, "Origem A-1M"), color: "#D97706", kind: "stack", get: r => Number(r.byOrigin["A-1M"]) || 0 },
      { key: "origin:OUTRO", label: tq("originOutro", null, "Origem Outro"), color: "#7C3AED", kind: "stack", get: r => Number(r.byOrigin.OUTRO) || 0 }
    ];
  }

  /** Series do Grafico 3 (impacto no F-5): pilha + barras satelite + linha alvo. */
  function buildChart3Series(sim, rows, mode) {
    const Eng = getEng();
    let stacks = [];
    if (mode === "unit") {
      stacks = [
        { key: "unit:1° GAVCA", label: "1° GAVCA", color: "#2563EB", kind: "stack", get: r => Number(r.byUnit["1° GAVCA"]) || 0 },
        { key: "unit:1°/14° GAV", label: "1°/14° GAV", color: "#0EA5E9", kind: "stack", get: r => Number(r.byUnit["1°/14° GAV"]) || 0 }
      ];
    } else if (mode === "rank") {
      stacks = Eng.filterNonZeroRanks(rows, sim.groupTenentes).map(rk => ({
        key: `rank:${rk}`,
        label: Eng.RANK_LABELS[rk] || rk,
        color: RANK_HEX[rk] || "#2563EB",
        kind: "stack",
        get: r => Number(r.byRank[rk]) || 0
      }));
    } else {
      stacks = [
        { key: "role:operational", label: tq("roleOperational", null, "Operacionais"), color: "#2563EB", kind: "stack", get: r => Number(r.byRole.operational) || 0 },
        { key: "role:pfo", label: tq("rolePfo", null, "PFOs (1o ano)"), color: "#F59E0B", kind: "stack", get: r => Number(r.byRole.pfo) || 0 },
        { key: "role:op", label: tq("roleOp", null, "Operacoes"), color: "#0EA5E9", kind: "stack", get: r => Number(r.byRole.op) || 0 },
        { key: "role:cmt", label: tq("roleCmt", null, "Comandantes"), color: "#7C3AED", kind: "stack", get: r => Number(r.byRole.cmt) || 0 }
      ];
    }
    return stacks.concat([
      { key: "naturalExits", label: tq("naturalExits", null, "Saida Natural"), color: "#64748B", kind: "sat", get: r => Number(r.naturalExits) || 0 },
      { key: "drainedToF39", label: tq("drained", null, "Drenado p/ F-39"), color: "#EF4444", kind: "sat", get: r => Number(r.drainedToF39) || 0 },
      { key: "suggestedPfos", label: tq("pfosSuggested", null, "PFOs Sugeridos"), color: "#F59E0B", kind: "bar", get: r => Number(r.suggestedPfos) || 0 },
      { key: "qtTarget", label: tq("qtTargetF5", null, "QT Alvo F-5"), color: "#10B981", kind: "line", get: r => Number(r.qtTarget) || 0 }
    ]);
  }

  function renderSvgRankChart(sim, years) {
    const Eng = getEng();
    const sc = sim.scenario;
    const rows = sim.f39Yearly.filter(r => years.includes(r.year));
    const allDefs = buildChart1Series(sim, rows);
    const vis = visibleSeries(sc, "chart1", allDefs);
    const rankDefs = vis.filter(d => d.kind === "stack");
    const showTarget = ui.showTargetLine && vis.some(d => d.key === "targetLine");
    const W = 940, H = 330, padL = 44, padR = 20, padT = 36, padB = 38;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    /* Eixo Y reescalado apenas com as séries visíveis. */
    const maxY = Math.max(
      1,
      ...rows.map(r => {
        const stackSum = rankDefs.reduce((acc, d) => acc + d.get(r), 0);
        const stackMax = rankDefs.reduce((acc, d) => Math.max(acc, d.get(r)), 0);
        const base = ui.rankChartMode === "grouped" ? stackMax : stackSum;
        return Math.max(base, showTarget ? Number(r.fleet.qtMaxSupported) || 0 : 0);
      })
    );
    const niceMax = Math.max(5, Math.ceil(maxY / 10) * 10);
    const slotW = plotW / Math.max(1, rows.length);

    let gridSvg = "";
    for (let i = 0; i <= 5; i++) {
      const v = Math.round((niceMax * i) / 5);
      const y = padT + plotH - (plotH * i) / 5;
      gridSvg += `<line x1="${padL}" y1="${y}" x2="${padL + plotW}" y2="${y}" stroke="currentColor" stroke-opacity="0.1"/>`;
      gridSvg += `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="currentColor" opacity="0.65">${v}</text>`;
    }

    let barsSvg = "";
    rows.forEach((r, idx) => {
      const xCenter = padL + idx * slotW + slotW / 2;
      const visibleTotal = rankDefs.reduce((acc, d) => acc + d.get(r), 0);
      const tipHtml = `<strong>${r.year} · Total: ${r.totalPilots} pil</strong><br>`
        + `Postos: ${rankDefs.map(d => `${d.label}: ${d.get(r)}`).join(" | ")}<br>`
        + `CMT: ${r.roles.cmt} · OP: ${r.roles.op} · Bases: ${r.leadership?.bases || 1}<br>`
        + `ANV: ${r.fleet.totalAnv} (${r.fleet.mono}M+${r.fleet.bi}B) · ${r.realHoursPerPilot}h/pil`;

      if (ui.rankChartMode === "grouped") {
        const subCount = Math.max(1, rankDefs.length);
        const bw = Math.max(6, Math.min(18, (slotW * 0.72) / subCount));
        const startX = xCenter - (bw * subCount) / 2;
        rankDefs.forEach((d, ri) => {
          const val = d.get(r);
          if (val <= 0) return;
          const bh = (val / niceMax) * plotH;
          const bx = startX + ri * bw;
          const by = padT + plotH - bh;
          barsSvg += `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${(bw - 1).toFixed(1)}" height="${bh.toFixed(1)}" rx="2" fill="${d.color}" data-qtp-tip="${esc(tipHtml)}"/>`;
          barsSvg += `<text x="${(bx + bw / 2).toFixed(1)}" y="${(by - 3).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="700" fill="currentColor">${val}</text>`;
        });
      } else {
        const bw = Math.min(34, slotW * 0.58);
        const bx = xCenter - bw / 2;
        let acc = 0;
        rankDefs.forEach(d => {
          const val = d.get(r);
          if (val <= 0) return;
          const bh = (val / niceMax) * plotH;
          const by = padT + plotH - acc - bh;
          barsSvg += `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="${d.color}" data-qtp-tip="${esc(tipHtml)}"/>`;
          if (bh >= 14) {
            barsSvg += `<text x="${xCenter.toFixed(1)}" y="${(by + bh / 2 + 3).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="#ffffff" pointer-events="none">${val}</text>`;
          }
          acc += bh;
        });
        if (rankDefs.length) {
          barsSvg += `<text x="${xCenter.toFixed(1)}" y="${(padT + plotH - acc - 6).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="800" fill="currentColor">${visibleTotal}</text>`;
        }
      }
      barsSvg += `<text x="${xCenter.toFixed(1)}" y="${padT + plotH + 18}" text-anchor="middle" font-size="11" font-weight="600" fill="currentColor">${r.year}</text>`;
    });

    let lineSvg = "";
    if (showTarget) {
      const pts = rows.map((r, idx) => {
        const cx = padL + idx * slotW + slotW / 2;
        const cy = padT + plotH - (r.fleet.qtMaxSupported / niceMax) * plotH;
        return `${cx.toFixed(1)},${cy.toFixed(1)}`;
      }).join(" ");
      lineSvg += `<polyline fill="none" stroke="#F59E0B" stroke-width="2.5" points="${pts}"/>`;
      rows.forEach((r, idx) => {
        const cx = padL + idx * slotW + slotW / 2;
        const cy = padT + plotH - (r.fleet.qtMaxSupported / niceMax) * plotH;
        lineSvg += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3.5" fill="#F59E0B" data-qtp-tip="Teto Logístico ${r.year}: ${r.fleet.qtMaxSupported} pil (${r.fleet.totalHours}h)"/>`;
      });
    }

    let markersSvg = "";
    const a29Yr = sim.actualFirstA29Year || sim.effectivePfoYear;
    const a29Idx = rows.findIndex(r => r.year === a29Yr);
    if (a29Idx >= 0) {
      const mx = padL + a29Idx * slotW + slotW / 2;
      markersSvg += `<line x1="${mx}" y1="${padT}" x2="${mx}" y2="${padT + plotH}" stroke="#14B8A6" stroke-width="2" stroke-dasharray="5 4"/>`;
      markersSvg += `<text x="${mx}" y="${padT - 18}" text-anchor="middle" font-size="10" font-weight="700" fill="#14B8A6">Início A-29 (${a29Yr})</text>`;
    }
    const b2Yr = sim.secondBase.openingYear;
    const b2Idx = rows.findIndex(r => r.year === b2Yr);
    if (b2Idx >= 0) {
      const bx = padL + b2Idx * slotW + slotW / 2;
      markersSvg += `<line x1="${bx}" y1="${padT}" x2="${bx}" y2="${padT + plotH}" stroke="#10B981" stroke-width="2" stroke-dasharray="4 4"/>`;
      markersSvg += `<text x="${bx}" y="${padT - 5}" text-anchor="middle" font-size="10" font-weight="700" fill="#10B981">2ª Base (${b2Yr})</text>`;
    }

    const emptyMsg = rankDefs.length || showTarget
      ? ""
      : `<div class="qtp-alert info">${ico("filter", 15)}<span>${esc(tq("seriesEmpty", null, "Todas as séries foram ocultadas. Use \"Todos\" para exibi-las novamente."))}</span></div>`;

    return `${renderSeriesFilter(sc, "chart1", allDefs)}${emptyMsg}<div class="qtp-chart-wrap"><svg class="qtp-chart-svg" viewBox="0 0 ${W} ${H}">${gridSvg}${barsSvg}${lineSvg}${markersSvg}</svg></div>`;
  }

  function renderSvgOriginChart(sim, years) {
    const sc = sim.scenario;
    const rows = sim.f39Yearly.filter(r => years.includes(r.year));
    const allDefs = buildChart2Series();
    const vis = visibleSeries(sc, "chart2", allDefs);
    const W = 940, H = 300, padL = 44, padR = 20, padT = 32, padB = 38;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxY = Math.max(1, ...rows.map(r => vis.reduce((acc, d) => acc + d.get(r), 0)));
    const niceMax = Math.max(5, Math.ceil(maxY / 10) * 10);
    const slotW = plotW / Math.max(1, rows.length);

    let gridSvg = "";
    for (let i = 0; i <= 5; i++) {
      const v = Math.round((niceMax * i) / 5);
      const y = padT + plotH - (plotH * i) / 5;
      gridSvg += `<line x1="${padL}" y1="${y}" x2="${padL + plotW}" y2="${y}" stroke="currentColor" stroke-opacity="0.1"/>`;
      gridSvg += `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="currentColor" opacity="0.65">${v}</text>`;
    }

    let barsSvg = "";
    rows.forEach((r, idx) => {
      const cx = padL + idx * slotW + slotW / 2;
      const bw = Math.min(34, slotW * 0.58);
      const bx = cx - bw / 2;
      const turmasStr = r.intakeTurmas.map(it => `${it.count}× ${it.origin} T${it.turmaAfa}`).join("<br>");
      const visTotal = vis.reduce((acc, d) => acc + d.get(r), 0);
      const tip = `<strong>${r.year} · Total: ${r.totalPilots} pil</strong><br>Efetivo F-5: ${r.byOrigin["F-5"] || 0} · Efetivo A-29: ${r.byOrigin["A-29"] || 0}<br>Ingressos no ano: +${r.intakeF5} F-5 / +${r.intakeA29} A-29${turmasStr ? `<br>${turmasStr}` : ""}`;
      let acc = 0;
      vis.forEach(d => {
        const val = d.get(r);
        if (val <= 0) return;
        const bh = (val / niceMax) * plotH;
        const by = padT + plotH - acc - bh;
        barsSvg += `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="${d.color}" data-qtp-tip="${esc(tip)}"/>`;
        if (bh >= 14) barsSvg += `<text x="${cx}" y="${by + bh / 2 + 3}" text-anchor="middle" font-size="10" font-weight="700" fill="#fff" pointer-events="none">${val}</text>`;
        acc += bh;
      });
      const inLbl = (r.intakeF5 || r.intakeA29) ? `+${r.intakeF5}/${r.intakeA29}` : "";
      if (vis.length) {
        barsSvg += `<text x="${cx}" y="${padT + plotH - acc - 6}" text-anchor="middle" font-size="10" font-weight="700" fill="currentColor">${visTotal}${inLbl ? ` (${inLbl})` : ""}</text>`;
      }
      barsSvg += `<text x="${cx}" y="${padT + plotH + 18}" text-anchor="middle" font-size="11" font-weight="600" fill="currentColor">${r.year}</text>`;
    });

    const a29Yr = sim.actualFirstA29Year || sim.effectivePfoYear;
    const a29Idx = rows.findIndex(r => r.year === a29Yr);
    let mk = "";
    if (a29Idx >= 0) {
      const mx = padL + a29Idx * slotW + slotW / 2;
      mk = `<line x1="${mx}" y1="${padT}" x2="${mx}" y2="${padT + plotH}" stroke="#14B8A6" stroke-width="2" stroke-dasharray="5 4"/>`
        + `<text x="${mx}" y="${padT - 8}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#14B8A6">Entrada A-29 (${a29Yr})</text>`;
    }

    return `
      ${renderSeriesFilter(sc, "chart2", allDefs)}
      <div class="qtp-legend"><span class="qtp-badge info">Marco Efetivo A-29: ${a29Yr}</span></div>
      <div class="qtp-chart-wrap"><svg class="qtp-chart-svg" viewBox="0 0 ${W} ${H}">${gridSvg}${barsSvg}${mk}</svg></div>
    `;
  }

  function renderSvgF5ImpactChart(sim, years) {
    const sc = sim.scenario;
    const rows = sim.f5Yearly.filter(r => years.includes(r.year));
    const allDefs = buildChart3Series(sim, rows, ui.f5ChartMode);
    const vis = visibleSeries(sc, "chart3", allDefs);
    const stacks = vis.filter(d => d.kind === "stack");
    const sats = vis.filter(d => d.kind === "sat");
    const bars = vis.filter(d => d.kind === "bar");
    const lines = vis.filter(d => d.kind === "line");

    const W = 940, H = 315, padL = 44, padR = 20, padT = 32, padB = 38;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    /* Reescala do eixo Y considerando SOMENTE as séries visíveis. */
    const maxY = Math.max(
      1,
      ...rows.map(r => Math.max(
        stacks.reduce((acc, d) => acc + d.get(r), 0),
        sats.reduce((acc, d) => acc + d.get(r), 0),
        bars.reduce((acc, d) => Math.max(acc, d.get(r)), 0),
        lines.reduce((acc, d) => Math.max(acc, d.get(r)), 0)
      ))
    );
    const niceMax = Math.max(5, Math.ceil(maxY / 5) * 5);
    const slotW = plotW / Math.max(1, rows.length);

    let gridSvg = "";
    for (let i = 0; i <= 5; i++) {
      const v = Math.round((niceMax * i) / 5);
      const y = padT + plotH - (plotH * i) / 5;
      gridSvg += `<line x1="${padL}" y1="${y}" x2="${padL + plotW}" y2="${y}" stroke="currentColor" stroke-opacity="0.1"/>`;
      gridSvg += `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="currentColor" opacity="0.65">${v}</text>`;
    }

    let barsSvg = "";
    rows.forEach((r, idx) => {
      const cx = padL + idx * slotW + slotW / 2;
      const bwMain = Math.min(24, slotW * 0.38);
      const bxMain = cx - bwMain - 3;
      const bwSub = Math.min(11, slotW * 0.16);

      const tip = `<strong>F-5 em ${r.year}</strong><br>`
        + `Efetivo Ativo: ${r.activeCount} (QT Alvo: ${r.qtTarget})<br>`
        + `CMT: ${r.byRole.cmt} · OP: ${r.byRole.op} · Op: ${r.byRole.operational} · PFO: ${r.byRole.pfo}<br>`
        + `Saída Natural: ${r.naturalExits} · Drenado F-39: ${r.drainedToF39}<br>`
        + `PFOs Sugeridos: ${r.suggestedPfos} · Planejados: ${r.plannedPfos}`;

      let acc = 0;
      stacks.forEach(d => {
        const val = d.get(r);
        if (val <= 0) return;
        const bh = (val / niceMax) * plotH;
        const by = padT + plotH - acc - bh;
        barsSvg += `<rect x="${bxMain.toFixed(1)}" y="${by.toFixed(1)}" width="${bwMain.toFixed(1)}" height="${bh.toFixed(1)}" fill="${d.color}" data-qtp-tip="${esc(tip)}"/>`;
        acc += bh;
      });
      if (stacks.length) {
        const stackSum = stacks.reduce((a2, d) => a2 + d.get(r), 0);
        barsSvg += `<text x="${(bxMain + bwMain / 2).toFixed(1)}" y="${(padT + plotH - acc - 5).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="800" fill="currentColor">${stackSum}</text>`;
      }

      /* Barra satélite empilhada: saída natural + drenagem (só o que estiver visível). */
      const bxExit = cx + 1;
      let accSat = 0;
      sats.forEach(d => {
        const val = d.get(r);
        if (val <= 0) return;
        const bh = (val / niceMax) * plotH;
        barsSvg += `<rect x="${bxExit}" y="${padT + plotH - accSat - bh}" width="${bwSub}" height="${bh}" fill="${d.color}" data-qtp-tip="${esc(tip)}"/>`;
        accSat += bh;
      });

      let bxBar = bxExit + (sats.length ? bwSub + 2 : 0);
      bars.forEach(d => {
        const val = d.get(r);
        if (val > 0) {
          const bh = (val / niceMax) * plotH;
          barsSvg += `<rect x="${bxBar}" y="${padT + plotH - bh}" width="${bwSub}" height="${bh}" fill="${d.color}" opacity="0.88" data-qtp-tip="${esc(tip)}"/>`;
        }
        bxBar += bwSub + 2;
      });

      barsSvg += `<text x="${cx}" y="${padT + plotH + 18}" text-anchor="middle" font-size="11" font-weight="600" fill="currentColor">${r.year}</text>`;
    });

    const lineSvg = lines.map(d => {
      const pts = rows.map((r, idx) => {
        const cx = padL + idx * slotW + slotW / 2;
        const cy = padT + plotH - (d.get(r) / niceMax) * plotH;
        return `${cx.toFixed(1)},${cy.toFixed(1)}`;
      }).join(" ");
      return `<polyline fill="none" stroke="${d.color}" stroke-width="2.5" points="${pts}"/>`;
    }).join("");

    const emptyMsg = vis.length
      ? ""
      : `<div class="qtp-alert info">${ico("filter", 15)}<span>${esc(tq("seriesEmpty", null, "Todas as séries foram ocultadas. Use \"Todos\" para exibi-las novamente."))}</span></div>`;

    return `${renderSeriesFilter(sc, "chart3", allDefs)}${emptyMsg}<div class="qtp-chart-wrap"><svg class="qtp-chart-svg" viewBox="0 0 ${W} ${H}">${gridSvg}${barsSvg}${lineSvg}</svg></div>`;
  }

  /* ---------- Renderização Principal ---------- */
  function render() {
    const root = $("#view-pro-qt-f39");
    if (!root) return;
    if (!isAuthorized()) {
      root.innerHTML = "";
      return;
    }
    const Eng = getEng();
    const sc = getActiveScenario();
    if (!sc) return;

    const sim = Eng.simulateScenario(sc);
    const years = getHorizonYears(sim);

    const subTabs = [
      { id: "simple", label: tq("tab", null, "Visão Simplificada"), icon: "gauge" },
      { id: "premises", label: "Premissas", icon: "sliders" },
      { id: "f5", label: "Pilotos de F-5", icon: "users" },
      { id: "f39", label: "Espelho F-39 & Escalonamento", icon: "layers" },
      { id: "dashboard", label: "Dashboard & Cronograma", icon: "chart" },
      { id: "base2", label: "2ª Base de F-39", icon: "building" },
      { id: "report", label: tq("tabReport", null, "Relatório"), icon: "file" }
    ];

    const topBarHtml = `
      <header class="qtp-topbar">
        <div class="qtp-topbar-row">
          <div class="qtp-brand">
            <span class="qtp-brand-ico">${ico("gauge", 19)}</span>
            <div>
              <h2>Planejamento Estratégico QT F-39 &amp; F-5</h2>
              <p>Motor único QOAv · Acoplamento F-5 ↔ F-39 · Liderança TC/MJ · Assistente IA</p>
            </div>
          </div>
          <div class="qtp-scenario-bar">
            <select id="qtpScenarioSelect" class="qtp-scenario-select" aria-label="Selecionar cenário salvo">
              ${store.scenarios.map(s => `<option value="${esc(s.id)}"${s.id === sc.id ? " selected" : ""}>${esc(s.name)}</option>`).join("")}
            </select>
            <button type="button" class="btn ghost small" id="qtpBtnResetStd" title="Reiniciar cenário com o padrão de referência (52 ANV, 130h/anv, 90h/pil, Biposto 2030, 5-8a, 5%, 1TC:2MJ:8CP:7TEN)">${ico("refresh", 14)} Reiniciar Padrão</button>
            <button type="button" class="btn ghost small" id="qtpBtnRecalcBase" title="Recalcular os ingressos deste cenário salvo com a progressão de carreira corrigida (Tenentes do A-29 a partir do Biposto), preservando frota, parâmetros e metas">${ico("refresh", 14)} Recalcular / Restaurar Cenário-Base Atualizado</button>
            <button type="button" class="btn ghost small" id="qtpBtnNewScn" title="Criar novo cenário">${ico("plus", 14)} Novo</button>
            <button type="button" class="btn ghost small" id="qtpBtnDupScn" title="Duplicar cenário">${ico("copy", 14)} Duplicar</button>
            <button type="button" class="btn ghost small" id="qtpBtnRenScn" title="Renomear cenário">${ico("edit", 14)} Renomear</button>
            <button type="button" class="btn ghost small" id="qtpBtnDelScn" title="Excluir cenário">${ico("trash", 14)}</button>
            <button type="button" class="btn ghost small" id="qtpBtnCompare" title="Comparar todos os cenários">${ico("compare", 14)} Comparar</button>
            <button type="button" class="btn ghost small" id="qtpBtnSaveScn" title="Salvar cenários no servidor">${ico("save", 14)} Salvar</button>
            <span id="qtpSaveState" class="qtp-badge ${store.dirty ? "warn" : "ok"}">${store.dirty ? "Alterações pendentes" : "Sincronizado"}</span>
            <button type="button" class="btn primary small" id="qtpBtnExport">${ico("download", 14)} Baixar / Exportar</button>
          </div>
        </div>
        <nav class="qtp-subtabs" role="tablist" aria-label="Abas do Planejamento QT F-39">
          ${subTabs.map(tb => `
            <button type="button" class="qtp-subtab${ui.activeSubTab === tb.id ? " active" : ""}" data-qtp-subtab="${tb.id}" role="tab" aria-selected="${ui.activeSubTab === tb.id ? "true" : "false"}">
              ${ico(tb.icon, 15)}<span>${esc(tb.label)}</span>
            </button>
          `).join("")}
        </nav>
      </header>
    `;

    const diag = Eng.diagnoseScenarioSchedule(sc);
    const scheduleBannerHtml = diag.needsUpgrade ? `
      <div class="qtp-upgrade-banner" role="alert">
        <span class="qtp-upgrade-ico">${ico("alert", 18)}</span>
        <div class="qtp-upgrade-txt">
          <strong>${esc(tq("upgradeTitle", null, "Escalonamento antigo detectado: nenhum Tenente (1T) no QT de 2026 a 2040."))}</strong>
          <span>${esc(diag.reason)}</span>
        </div>
        <button type="button" class="btn primary small" id="qtpBtnUpgradeSchedule">
          ${ico("refresh", 14)} ${esc(tq("upgradeBtn", null, "Atualizar para Escalonamento Corrigido (com 1T / A-29)"))}
        </button>
      </div>
    ` : "";

    let bodyHtml = "";
    if (ui.activeSubTab === "simple") bodyHtml = renderTabSimple(sc, sim, years);
    else if (ui.activeSubTab === "premises") bodyHtml = renderTabPremises(sc, sim);
    else if (ui.activeSubTab === "f5") bodyHtml = renderTabF5(sc, sim);
    else if (ui.activeSubTab === "f39") bodyHtml = renderTabF39(sc, sim);
    else if (ui.activeSubTab === "dashboard") bodyHtml = renderTabDashboard(sc, sim, years);
    else if (ui.activeSubTab === "base2") bodyHtml = renderTabSecondBase(sc, sim);
    else if (ui.activeSubTab === "report") bodyHtml = renderTabReport(sc);

    root.innerHTML = `<div class="qtp-shell">${topBarHtml}${scheduleBannerHtml}${bodyHtml}</div>`;
    bindEvents(sc, sim, years);
    bindChartTooltips(root);
  }

  /* ---------- Aba 0: Visão Simplificada (Simulador Rápido) ---------- */
  function tq(key, vars, fallback) {
    const I = window.MyPlanI18n;
    if (I?.t) return I.t(`qts.${key}`, vars || undefined, fallback);
    return String(fallback ?? key).replace(/\{(\w+)\}/g, (_, k) => (vars && vars[k] !== undefined ? vars[k] : `{${k}}`));
  }
  const fmtInt = (n) => Math.round(Number(n) || 0).toLocaleString(document.documentElement.lang || "pt-BR");

  function cloneScenario(sc) {
    return JSON.parse(JSON.stringify(sc));
  }

  function ensureSimpleSnapshot(sc) {
    if (!ui.simpleSnapshots[sc.id]) ui.simpleSnapshots[sc.id] = cloneScenario(sc);
    return ui.simpleSnapshots[sc.id];
  }

  function getSimpleHoursPerAnv(sc, year) {
    const row = (sc.fleetByYear || {})[year];
    return Math.round(Number(row?.hoursPerAnv ?? 150));
  }

  function clampSimpleYear(years) {
    if (!years.includes(ui.simpleYear)) ui.simpleYear = years.includes(2035) ? 2035 : years[years.length - 1];
    return ui.simpleYear;
  }

  function renderSimpleEquation(sim, years) {
    const year = clampSimpleYear(years);
    const row = sim.f39Yearly.find(r => r.year === year) || sim.f39Yearly[0];
    const f = row.fleet;
    const hPil = f.totalHours && f.qtMaxSupported ? Math.round(f.totalHours / Math.max(1, f.qtMaxSupported)) : 0;
    const real = row.totalPilots;
    const delta = real - f.qtMaxSupported;
    let tone = "ok";
    let toneLabel = tq("deltaOk", null, "Dentro da capacidade");
    if (real > f.qtMaxSupported) { tone = "bad"; toneLabel = tq("deltaOver", null, "Acima da capacidade — horas insuficientes"); }
    else if (real < f.qtMinSupported) { tone = "warn"; toneLabel = tq("deltaUnder", null, "Abaixo do ideal — sobram horas"); }
    const sign = delta > 0 ? "+" : "";
    return `
      <div class="qts-eq-head">
        <strong>${esc(tq("eqTitle", null, "Equação de capacidade"))}</strong>
        <label class="qts-year-pick"><span>${esc(tq("refYear", null, "Ano"))}</span>
          <select id="qtsYear" class="qtp-select">${years.map(y => `<option value="${y}"${y === year ? " selected" : ""}>${y}</option>`).join("")}</select>
        </label>
      </div>
      <div class="qts-eq" role="group" aria-label="${esc(tq("eqTitle", null, "Equação de capacidade"))}">
        <div class="qts-eq-term"><b>${fmtInt(f.totalAnv)}</b><span>${esc(tq("anv", null, "ANV"))}</span></div>
        <span class="qts-eq-op" aria-hidden="true">×</span>
        <div class="qts-eq-term"><b>${fmtInt(f.hoursPerAnv)}</b><span>${esc(tq("hPerAnv", null, "h/anv"))}</span></div>
        <span class="qts-eq-op" aria-hidden="true">=</span>
        <div class="qts-eq-term"><b>${fmtInt(f.totalHours)}</b><span>${esc(tq("hAvail", null, "h disponíveis"))}</span></div>
        <span class="qts-eq-op" aria-hidden="true">÷</span>
        <div class="qts-eq-term"><b>${fmtInt(hPil || 0)}</b><span>${esc(tq("hPerPilot", null, "h/piloto"))}</span></div>
        <span class="qts-eq-op" aria-hidden="true">=</span>
        <div class="qts-eq-term qts-eq-result"><b>${fmtInt(f.qtMaxSupported)}</b><span>${esc(tq("supported", null, "pilotos suportados"))}</span></div>
      </div>
      <div class="qts-eq-foot">
        <div class="qts-eq-term"><b>${fmtInt(real)}</b><span>${esc(tq("qtReal", null, "QT real"))}</span></div>
        <div class="qts-delta ${tone}"><b>${sign}${fmtInt(delta)}</b><span>${esc(tq("delta", null, "Delta"))} · ${esc(toneLabel)}</span></div>
      </div>
    `;
  }

  /* Gráfico B: efetivo do F-39 por origem (F-5 âmbar × A-29 azul-petróleo) com turmas AFA ingressando */
  function renderSimpleOriginChart(sim, years) {
    const rows = sim.f39Yearly.filter(r => years.includes(r.year));
    const W = 940, H = 300, padL = 44, padR = 20, padT = 36, padB = 52;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const niceMax = Math.ceil(Math.max(10, ...rows.map(r => r.totalPilots)) / 10) * 10;
    const slotW = plotW / Math.max(1, rows.length);
    const C_F5 = "#D97706";
    const C_A29 = "#0D9488";
    const firstA29 = sim.actualFirstA29Year || sim.effectivePfoYear;
    let svg = "";
    for (let i = 0; i <= 5; i++) {
      const v = Math.round((niceMax * i) / 5);
      const y = padT + plotH - (plotH * i) / 5;
      svg += `<line x1="${padL}" y1="${y}" x2="${padL + plotW}" y2="${y}" stroke="currentColor" stroke-opacity="0.1"/>`;
      svg += `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="currentColor" opacity="0.7">${v}</text>`;
    }
    rows.forEach((r, idx) => {
      const cx = padL + idx * slotW + slotW / 2;
      const bw = Math.min(34, slotW * 0.58);
      const bx = cx - bw / 2;
      const vF5 = r.byOrigin["F-5"] || 0;
      const vA29 = r.byOrigin["A-29"] || 0;
      const hF5 = (vF5 / niceMax) * plotH;
      const hA29 = (vA29 / niceMax) * plotH;
      const a29Turmas = [...new Set(r.intakeTurmas.filter(t => t.origin === "A-29").map(t => t.turmaAfa))].sort((a, b) => a - b);
      const tip = `<strong>${r.year} · ${r.totalPilots}</strong><br>F-5: ${vF5} · A-29: ${vA29}`
        + (a29Turmas.length ? `<br>${esc(tq("afaIn", null, "Turmas AFA ingressando"))}: ${a29Turmas.join(", ")}` : "");
      if (r.year === firstA29) {
        svg += `<rect x="${(cx - slotW / 2 + 2).toFixed(1)}" y="${padT}" width="${(slotW - 4).toFixed(1)}" height="${plotH}" rx="6" fill="${C_A29}" fill-opacity="0.1"/>`;
      }
      if (vF5 > 0) svg += `<rect x="${bx.toFixed(1)}" y="${(padT + plotH - hF5).toFixed(1)}" width="${bw.toFixed(1)}" height="${hF5.toFixed(1)}" fill="${C_F5}" data-qtp-tip="${esc(tip)}"/>`;
      if (vA29 > 0) svg += `<rect x="${bx.toFixed(1)}" y="${(padT + plotH - hF5 - hA29).toFixed(1)}" width="${bw.toFixed(1)}" height="${hA29.toFixed(1)}" fill="${C_A29}" data-qtp-tip="${esc(tip)}"/>`;
      svg += `<text x="${cx.toFixed(1)}" y="${(padT + plotH - hF5 - hA29 - 6).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="800" fill="currentColor">${r.totalPilots}</text>`;
      svg += `<text x="${cx.toFixed(1)}" y="${padT + plotH + 17}" text-anchor="middle" font-size="11" font-weight="600" fill="currentColor">${r.year}</text>`;
      if (a29Turmas.length) {
        const lbl = a29Turmas.length > 1 ? `T${String(a29Turmas[0]).slice(-2)}–${String(a29Turmas[a29Turmas.length - 1]).slice(-2)}` : `T${String(a29Turmas[0]).slice(-2)}`;
        svg += `<text x="${cx.toFixed(1)}" y="${padT + plotH + 33}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${C_A29}">${lbl}</text>`;
      }
    });
    const idx = rows.findIndex(r => r.year === firstA29);
    if (idx >= 0) {
      const mx = padL + idx * slotW + slotW / 2;
      svg += `<text x="${mx.toFixed(1)}" y="${padT - 12}" text-anchor="middle" font-size="10.5" font-weight="700" fill="${C_A29}">${esc(tq("firstA29", { year: firstA29 }, "1º ano A-29: {year}"))}</text>`;
    }
    return `
      <div class="qtp-legend">
        <span class="qtp-legend-item"><span class="qtp-legend-dot" style="background:${C_F5}"></span>${esc(tq("originF5", null, "Origem F-5"))}</span>
        <span class="qtp-legend-item"><span class="qtp-legend-dot" style="background:${C_A29}"></span>${esc(tq("originA29", null, "Origem A-29"))}</span>
        <span class="qtp-legend-item">${esc(tq("afaLegend", null, "Tnn = turma AFA ingressando"))}</span>
      </div>
      <div class="qtp-chart-wrap"><svg class="qtp-chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(tq("chartB", null, "F-5 × A-29 por ano"))}">${svg}</svg></div>
    `;
  }

  function renderSimpleImpact(sc, sim) {
    const delay = Math.max(0, Math.round(Number(sc.bipostoDelayYears) || 0));
    const rows = sim.f5Yearly.filter(r => r.year > 2026 && r.year <= 2035);
    const drained = rows.reduce((s, r) => s + (r.drainedToF39 || 0), 0);
    const req = sim.kpis.pfoRequirement || { total: 0, perYear: 0, years: 0 };
    const pfos = req.total;
    const dPfo = Number(sim.kpis.pfoDeltaFromBipostoDelay) || 0;
    const extra = `${pfos} PFOs em ${req.years} anos • ~${req.perYear}/ano${dPfo ? ` • ${dPfo > 0 ? "+" : ""}${dPfo} por causa do atraso` : ""}`;
    return `${ico("alert", 15)}<span>${esc(tq("impact", { delay, drained, pfos }, "Com {delay} anos de atraso no Biposto: {drained} pilotos drenados do F-5 até 2035 • Reposição necessária: {pfos} PFOs no F-5"))} — ${esc(extra)}</span>`;
  }

  function renderSimpleCharts(sc, sim, years) {
    return `
      <section class="qtp-card qts-chart-card">
        <div class="qts-card-head">
          <h3>${esc(tq("chartA", null, "Pilotos por posto × ano"))}</h3>
          <div class="qtp-seg" role="group" aria-label="${esc(tq("chartMode", null, "Modo do gráfico"))}">
            <button type="button" class="${ui.rankChartMode !== "grouped" ? "active" : ""}" data-qts-mode="stacked" aria-pressed="${ui.rankChartMode !== "grouped"}">${esc(tq("stacked", null, "Empilhado"))}</button>
            <button type="button" class="${ui.rankChartMode === "grouped" ? "active" : ""}" data-qts-mode="grouped" aria-pressed="${ui.rankChartMode === "grouped"}">${esc(tq("grouped", null, "Agrupado"))}</button>
          </div>
        </div>
        ${renderSvgRankChart(sim, years)}
      </section>
      <section class="qtp-card qts-chart-card">
        <div class="qts-card-head"><h3>${esc(tq("chartB", null, "F-5 × A-29 por ano"))}</h3></div>
        ${renderSimpleOriginChart(sim, years)}
        <div class="qts-impact" id="qtsImpact">${renderSimpleImpact(sc, sim)}</div>
      </section>
    `;
  }

  function renderSimpleFleetStrip(sc, sim, years) {
    return years.map(y => {
      const row = sim.f39Yearly.find(r => r.year === y);
      return `<label class="qts-fleet-cell"><span>${y}</span><input type="number" inputmode="numeric" min="0" max="200" class="qtp-input" data-qts-fleet="${y}" value="${row ? row.fleet.totalAnv : 0}" aria-label="${esc(tq("fleetYear", { year: y }, "ANV em {year}"))}"></label>`;
    }).join("");
  }

  function renderTabSimple(sc, sim, years) {
    ensureSimpleSnapshot(sc);
    const year = clampSimpleYear(years);
    const hAnv = getSimpleHoursPerAnv(sc, year);
    const hPil = Math.round(Number(sc.minHoursPerPilot) || 100);
    const delay = Math.max(0, Math.round(Number(sc.bipostoDelayYears) || 0));
    const stay = Math.max(1, Math.round(Number(sc.f39StandardStayYears) || 7));
    const a29Start = (Number(sc.basePfoYear) || 2030) + delay;
    const slider = (id, label, min, max, step, value, out) => `
      <label class="qts-slider" for="${id}">
        <span class="qts-slider-top"><span>${esc(label)}</span><output id="${id}Out">${out}</output></span>
        <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}">
      </label>`;
    return `
      <div class="qts-layout">
        <aside class="qtp-card qts-panel" aria-label="${esc(tq("panel", null, "Parâmetros do simulador"))}">
          <h3>${ico("sliders", 15)} ${esc(tq("panel", null, "Parâmetros do simulador"))}</h3>
          ${slider("qtsHAnv", tq("sHAnv", null, "Horas por aeronave/ano"), 80, 200, 5, Math.min(200, Math.max(80, hAnv)), `${hAnv} h`)}
          ${slider("qtsHPil", tq("sHPil", null, "Horas por piloto/ano"), 70, 160, 5, Math.min(160, Math.max(70, hPil)), `${hPil} h`)}
          ${slider("qtsDelay", tq("sDelay", null, "Atraso do Biposto (anos)"), 0, 5, 1, Math.min(5, delay), `${delay}`)}
          <span class="qtp-badge info qts-a29-badge" id="qtsA29Badge">${esc(tq("a29Start", { year: a29Start }, "Início A-29: {year}"))}</span>
          ${slider("qtsStay", tq("sStay", null, "Permanência na UAe (anos)"), 5, 10, 1, Math.min(10, Math.max(5, stay)), `${stay}`)}
          <div class="qts-field">
            <span>${esc(tq("horizon", null, "Horizonte"))}</span>
            <div class="qtp-seg" role="group" aria-label="${esc(tq("horizon", null, "Horizonte"))}">
              ${[2035, 2040].map(h => `<button type="button" class="${ui.horizonEnd === h ? "active" : ""}" data-qts-horizon="${h}" aria-pressed="${ui.horizonEnd === h}">2026–${h}</button>`).join("")}
            </div>
          </div>
          <div class="qts-actions">
            <button type="button" class="btn ghost small" id="qtsRestore">${ico("refresh", 14)} ${esc(tq("restore", null, "Restaurar cenário salvo"))}</button>
            <button type="button" class="btn ghost small" id="qtsGoPremises">${ico("sliders", 14)} ${esc(tq("goPremises", null, "Abrir Premissas completas"))}</button>
          </div>
          <p class="qtp-hint">${esc(tq("syncHint", null, "Os controles alteram as mesmas Premissas do cenário e são salvos automaticamente."))}</p>
        </aside>
        <div class="qts-main">
          <section class="qtp-card qts-eq-card" id="qtsEq" aria-live="polite">${renderSimpleEquation(sim, years)}</section>
          <section class="qtp-card qts-fleet-card">
            <div class="qts-card-head"><h3>${esc(tq("fleet", null, "Frota F-39 por ano (ANV)"))}</h3><span class="qtp-hint">${esc(tq("fleetHint", null, "Edite direto na faixa"))}</span></div>
            <div class="qts-fleet-strip" id="qtsFleet">${renderSimpleFleetStrip(sc, sim, years)}</div>
          </section>
          <div id="qtsCharts" class="qts-charts">${renderSimpleCharts(sc, sim, years)}</div>
        </div>
      </div>
    `;
  }

  /* Recalcula somente as saídas (sem recriar os sliders) — mantém o arrasto fluido */
  function refreshSimpleOutputs(root, sc) {
    const Eng = getEng();
    const sim = Eng.simulateScenario(sc);
    const years = getHorizonYears(sim);
    const eq = $("#qtsEq", root);
    if (eq) eq.innerHTML = renderSimpleEquation(sim, years);
    const charts = $("#qtsCharts", root);
    if (charts) charts.innerHTML = renderSimpleCharts(sc, sim, years);
    const fleet = $("#qtsFleet", root);
    if (fleet && !fleet.contains(document.activeElement)) fleet.innerHTML = renderSimpleFleetStrip(sc, sim, years);
    const badge = $("#qtsA29Badge", root);
    if (badge) badge.textContent = tq("a29Start", { year: (Number(sc.basePfoYear) || 2030) + (Number(sc.bipostoDelayYears) || 0) }, "Início A-29: {year}");
    bindSimpleOutputs(root, sc);
    bindChartTooltips(charts || root);
  }

  function scheduleSimpleRefresh(root, sc) {
    cancelAnimationFrame(ui.simpleRaf);
    clearTimeout(ui.simpleTimer);
    const run = () => {
      cancelAnimationFrame(ui.simpleRaf);
      clearTimeout(ui.simpleTimer);
      refreshSimpleOutputs(root, sc);
    };
    // rAF agrupa eventos do arrasto; o timer garante a atualização mesmo com a aba em segundo plano
    ui.simpleRaf = requestAnimationFrame(run);
    ui.simpleTimer = setTimeout(run, 60);
  }

  function bindSimpleOutputs(root, sc) {
    $("#qtsYear", root)?.addEventListener("change", e => {
      ui.simpleYear = Number(e.target.value) || 2035;
      const hAnv = getSimpleHoursPerAnv(sc, ui.simpleYear);
      const s = $("#qtsHAnv", root);
      if (s) { s.value = hAnv; const o = $("#qtsHAnvOut", root); if (o) o.textContent = `${hAnv} h`; }
      scheduleSimpleRefresh(root, sc);
    });
    root.querySelectorAll("[data-qts-mode]").forEach(b => {
      b.onclick = () => { ui.rankChartMode = b.dataset.qtsMode; scheduleSimpleRefresh(root, sc); };
    });
  }

  function bindSimpleView(root, sc) {
    const sliders = [
      ["qtsHAnv", v => { YEARS_OF(sc).forEach(y => { sc.fleetByYear[y] = { ...(sc.fleetByYear[y] || {}), hoursPerAnv: v }; }); }, v => `${v} h`],
      ["qtsHPil", v => { sc.minHoursPerPilot = v; if (Number(sc.idealMaxHoursPerPilot) < v) sc.idealMaxHoursPerPilot = v; }, v => `${v} h`],
      ["qtsDelay", v => { sc.bipostoDelayYears = v; }, v => `${v}`],
      ["qtsStay", v => { sc.f39StandardStayYears = v; if (Number(sc.f39MaxStayYears) < v) sc.f39MaxStayYears = v; }, v => `${v}`]
    ];
    sliders.forEach(([id, apply, fmt]) => {
      const el = $(`#${id}`, root);
      if (!el) return;
      el.addEventListener("input", () => {
        const v = Number(el.value);
        apply(v);
        const out = $(`#${id}Out`, root);
        if (out) out.textContent = fmt(v);
        scheduleSimpleRefresh(root, sc);
      });
      el.addEventListener("change", () => markDirtyAndScheduleSave());
    });
    root.querySelectorAll("[data-qts-horizon]").forEach(b => {
      b.onclick = () => { ui.horizonEnd = Number(b.dataset.qtsHorizon) || 2040; render(); };
    });
    $("#qtsFleet", root)?.addEventListener("change", e => {
      const inp = e.target.closest("[data-qts-fleet]");
      if (!inp) return;
      const y = Number(inp.dataset.qtsFleet);
      const v = Math.max(0, Math.min(200, Math.round(Number(inp.value) || 0)));
      sc.fleetByYear[y] = { ...(sc.fleetByYear[y] || {}), totalManual: v };
      markDirtyAndScheduleSave();
      scheduleSimpleRefresh(root, sc);
    });
    $("#qtsRestore", root)?.addEventListener("click", () => {
      const snap = ui.simpleSnapshots[sc.id];
      if (!snap) return;
      const idx = store.scenarios.findIndex(s => s.id === sc.id);
      if (idx >= 0) store.scenarios[idx] = getEng().createDefaultScenario(snap.name, cloneScenario(snap));
      markDirtyAndScheduleSave();
      render();
      toast(tq("restored", null, "Cenário salvo restaurado."));
    });
    $("#qtsGoPremises", root)?.addEventListener("click", () => { ui.activeSubTab = "premises"; render(); });
    bindSimpleOutputs(root, sc);
  }

  function YEARS_OF(sc) {
    const Eng = getEng();
    return (Eng?.YEARS || Object.keys(sc.fleetByYear || {}).map(Number));
  }

  /* ---------- Aba 1: Premissas ---------- */
  function renderTabPremises(sc, sim) {
    const Eng = getEng();
    const m = Eng.getCareerMilestones(sc.tmpp);
    const targets = sim.pyramidTargets;
    const pyrKeys = sc.groupTenentes ? ["TEN", "CP", "MJ", "TC", "CL"] : ["2T", "1T", "CP", "MJ", "TC", "CL"];
    const sbOpen = sim.secondBase.openingYear;

    return `
      <div class="qtp-card qtp-seg-indigo">
        <div class="qtp-card-head">
          <div>
            <h3>${ico("sparkles", 16)} Ações Rápidas &amp; Padrão de Referência (52 ANV · 130h · 90h · 2ª Base 18×2 / 22 ANV)</h3>
            <span class="qtp-hint">Reinicie para o padrão operacional (52 ANV, Biposto 2030, 130h/anv, 90h/pil, 5–8 anos, 5% atrito, 1 TC : 2 MJ : 8 CP : 7 TEN, sem pular turmas) ou peça sugestões de IA.</span>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <button type="button" class="btn ghost small" id="qtpBtnResetStdCard">${ico("refresh", 14)} Reiniciar Padrão</button>
            <button type="button" class="qtp-ai-btn" data-qtp-ai-btn="premises" ${ui.aiLoadingTarget === "premises" ? "disabled" : ""}>
              ${ico("sparkles", 14)} ${ui.aiLoadingTarget === "premises" ? "Analisando..." : "Sugerir Premissas com IA"}
            </button>
          </div>
        </div>
        ${renderAiSlot("premises")}
      </div>

      <div class="qtp-grid-2">
        <div class="qtp-card qtp-seg-indigo">
          <div class="qtp-card-head">
            <h3>${ico("sliders", 16)} Carreira, Postos &amp; Exibição (TMPP QOAv)</h3>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button type="button" class="btn ${sc.tmppPreset === "qoav_default" ? "primary" : "ghost"} small" data-qtp-preset="qoav_default">Preset A (QOAv)</button>
              <button type="button" class="btn ${sc.tmppPreset === "ref_5_5" ? "primary" : "ghost"} small" data-qtp-preset="ref_5_5">Preset B (5+5)</button>
            </div>
          </div>
          <div class="qtp-table-wrap">
            <table class="qtp-table qtp-table-wrap-text">
              <thead>
                <tr><th>Posto</th><th>Anos</th><th>Marco Promoção</th></tr>
              </thead>
              <tbody>
                <tr><td>ASP / 2º Ten</td><td><input type="number" min="0" max="5" class="qtp-input-sm" data-qtp-tmpp="asp2t" value="${m.asp2t}"></td><td>Turma + ${m.asp2t}</td></tr>
                <tr><td>2º Ten (2T)</td><td><input type="number" min="1" max="8" class="qtp-input-sm" data-qtp-tmpp="t2" value="${m.t2}"></td><td>2T/1T em Turma + ${m.promo2t1t}</td></tr>
                <tr><td>1º Ten (1T)</td><td><input type="number" min="1" max="10" class="qtp-input-sm" data-qtp-tmpp="t1" value="${m.t1}"></td><td>1T/CP em Turma + ${m.promo1tcp}</td></tr>
                <tr><td>Capitão (CP)</td><td><input type="number" min="1" max="10" class="qtp-input-sm" data-qtp-tmpp="cp" value="${m.cp}"></td><td>CP/MJ em Turma + ${m.promocpmj}</td></tr>
                <tr><td>Major (MJ)</td><td><input type="number" min="1" max="10" class="qtp-input-sm" data-qtp-tmpp="mj" value="${m.mj}"></td><td>MJ/TC em Turma + ${m.promomjtc}</td></tr>
                <tr><td>Ten Cel (TC)</td><td><input type="number" min="1" max="10" class="qtp-input-sm" data-qtp-tmpp="tc" value="${m.tc}"></td><td>TC/CL em Turma + ${m.promotccl}</td></tr>
                <tr><td>Coronel (CL)</td><td><input type="number" min="1" max="10" class="qtp-input-sm" data-qtp-tmpp="cl" value="${m.cl}"></td><td>Até Turma + ${m.endCl}</td></tr>
              </tbody>
            </table>
          </div>
          <label class="qtp-toggle-row"><input type="checkbox" id="qtpChkGroupTen" ${sc.groupTenentes ? "checked" : ""}> Agrupar Tenentes ("Tenente") em vez de separar "2º Ten" e "1º Ten"</label>
          <label class="qtp-toggle-row"><input type="checkbox" id="qtpChkExpCurve" ${sc.showExperienceCurve ? "checked" : ""}> Exibir Curva de Experiência Acumulada (faixas de horas no F-39)</label>
        </div>

        <div style="display:grid;grid-template-columns:minmax(0,1fr);gap:14px">
          <div class="qtp-card qtp-seg-violet">
            <div class="qtp-card-head">
              <h3>${ico("layers", 16)} Meta Hierárquica F-39 (Pirâmide Ideal)</h3>
              <div class="qtp-seg">
                <button type="button" class="${sc.pyramidMode === "percent" ? "active" : ""}" data-qtp-pyrmode="percent">Porcentagem (%)</button>
                <button type="button" class="${sc.pyramidMode === "ratio" ? "active" : ""}" data-qtp-pyrmode="ratio">Proporção Direta</button>
              </div>
            </div>
            <div class="qtp-grid-3">
              ${pyrKeys.map(rk => {
                const rawVal = sc.pyramidMode === "ratio" ? (sc.pyramidRatios?.[rk] ?? 0) : (sc.pyramidPercents?.[rk] ?? 0);
                return `
                  <label class="qtp-field">
                    <span>${esc(Eng.RANK_LABELS[rk] || rk)} (${targets[rk] || 0}%)</span>
                    <input type="number" min="0" step="${sc.pyramidMode === "ratio" ? "0.5" : "1"}" class="qtp-input" data-qtp-pyrval="${rk}" value="${rawVal}">
                  </label>
                `;
              }).join("")}
            </div>
            <div class="qtp-pyr-bar" title="Distribuição visual da meta hierárquica">
              ${pyrKeys.map(rk => {
                const pct = targets[rk] || 0;
                if (pct <= 0) return "";
                return `<div class="qtp-pyr-seg" style="width:${pct}%;background:${RANK_HEX[rk] || "#2563EB"}" title="${esc(Eng.RANK_LABELS[rk] || rk)}: ${pct}%"></div>`;
              }).join("")}
            </div>
            <span class="qtp-hint">Padrão de referência por esquadrão (18 pilotos): 1 TC (Comandante), 2 MJ (1 Operações + 1 MJ adicional), 8 CP e 7 TEN.</span>
          </div>

          <div class="qtp-card qtp-seg-emerald">
            <div class="qtp-card-head">
              <h3>${ico("building", 16)} Parâmetros da 2ª Base de F-39</h3>
              <span class="qtp-badge ${sbOpen ? "ok" : "warn"}">${sbOpen ? `Abre em ${sbOpen}` : "Não atingida no horizonte"}</span>
            </div>
            <div class="qtp-grid-2">
              <label class="qtp-field">
                <span>Critério de Abertura</span>
                <select class="qtp-select" id="qtpSbCriteria">
                  <option value="pilots"${sc.secondBase.criteriaMode === "pilots" ? " selected" : ""}>Somente Pilotos</option>
                  <option value="aircraft"${sc.secondBase.criteriaMode === "aircraft" ? " selected" : ""}>Somente Aeronaves</option>
                  <option value="both"${sc.secondBase.criteriaMode === "both" ? " selected" : ""}>Pilotos E Aeronaves (ambos)</option>
                </select>
              </label>
              <label class="qtp-field">
                <span>Escopo da Divisão 50/50</span>
                <select class="qtp-select" id="qtpSbSplit">
                  <option value="full"${sc.secondBase.splitScope === "full" ? " selected" : ""}>Completa (Pilotos + ANV + Esforço)</option>
                  <option value="pilots_only"${sc.secondBase.splitScope === "pilots_only" ? " selected" : ""}>Somente Pilotos</option>
                </select>
              </label>
              ${sc.secondBase.criteriaMode !== "aircraft" ? `
                <label class="qtp-field">
                  <span>Meta de Pilotos (${sim.secondBase.requiredTotalPilots} no total)</span>
                  <div style="display:flex;gap:6px">
                    <input type="number" min="1" class="qtp-input" id="qtpSbPilotsVal" value="${sc.secondBase.pilotsThreshold}">
                    <select class="qtp-select" id="qtpSbPilotsScope">
                      <option value="per_base"${sc.secondBase.pilotsScope === "per_base" ? " selected" : ""}>Por Base (×2)</option>
                      <option value="total"${sc.secondBase.pilotsScope === "total" ? " selected" : ""}>Total Projeto</option>
                    </select>
                  </div>
                </label>
              ` : ""}
              ${sc.secondBase.criteriaMode !== "pilots" ? `
                <label class="qtp-field">
                  <span>Meta de Aeronaves (${sim.secondBase.requiredTotalAircraft} ANV)</span>
                  <div style="display:flex;gap:6px">
                    <input type="number" min="1" class="qtp-input" id="qtpSbAnvVal" value="${sc.secondBase.aircraftThreshold}">
                    <select class="qtp-select" id="qtpSbAnvScope">
                      <option value="per_base"${sc.secondBase.aircraftScope === "per_base" ? " selected" : ""}>Por Base (×2)</option>
                      <option value="total"${sc.secondBase.aircraftScope === "total" ? " selected" : ""}>Total Projeto</option>
                    </select>
                  </div>
                </label>
              ` : ""}
            </div>
            <span class="qtp-hint">${esc(sim.secondBase.triggerReason)}</span>
          </div>
        </div>
      </div>

      <div class="qtp-card qtp-seg-sky">
        <div class="qtp-card-head">
          <h3>${ico("chart", 16)} Frota F-39 (Aeronaves por Ano), Logística, Atrito &amp; Liderança (2026–2040)</h3>
          <span class="qtp-badge info">Início Efetivo Biposto / A-29: ${sim.effectivePfoYear}</span>
        </div>
        <div class="qtp-grid-3">
          <div class="qtp-field">
            <span>Atraso do Biposto (anos)</span>
            <div class="qtp-stepper">
              <button type="button" class="btn ghost small" id="qtpDelayMinus">-</button>
              <input type="number" min="0" max="15" class="qtp-input" id="qtpDelayYears" value="${sc.bipostoDelayYears}">
              <button type="button" class="btn ghost small" id="qtpDelayPlus">+</button>
            </div>
            <span class="qtp-hint">Desloca a chegada dos Bipostos e o início do ingresso A-29.</span>
          </div>
          <label class="qtp-field">
            <span>Impacto do Atraso do Biposto</span>
            <select class="qtp-select" id="qtpDelayMode">
              <option value="full"${sc.bipostoDelayMode === "full" ? " selected" : ""}>Impacto Completo (Frota + A-29)</option>
              <option value="origin_only"${sc.bipostoDelayMode === "origin_only" ? " selected" : ""}>Isolar Origem (Manter Frota Fixa)</option>
            </select>
          </label>
          <label class="qtp-field">
            <span>Ano Base Início Biposto / A-29</span>
            <input type="number" min="2026" max="2040" class="qtp-input" id="qtpBasePfoYear" value="${sc.basePfoYear}">
          </label>

          <label class="qtp-field">
            <span>Esforço por Piloto — Mínimo / Teto Ideal (h/ano)</span>
            <div style="display:flex;gap:6px">
              <input type="number" min="30" max="300" class="qtp-input" id="qtpMinHPil" value="${sc.minHoursPerPilot}" title="Horas mínimas por piloto/ano">
              <input type="number" min="40" max="400" class="qtp-input" id="qtpMaxHPil" value="${sc.idealMaxHoursPerPilot}" title="Teto ideal de horas por piloto/ano">
            </div>
            <span class="qtp-hint">Padrão: 90h mín. / 130h teto ideal por piloto ao ano.</span>
          </label>

          <label class="qtp-field">
            <span>Regra de Arredondamento do QT Suportado</span>
            <select class="qtp-select" id="qtpRoundMode">
              <option value="floor"${sc.roundingMode === "floor" ? " selected" : ""}>Conservador — arredondar para baixo (ex.: 19,8 → 19 pil)</option>
              <option value="round"${sc.roundingMode === "round" ? " selected" : ""}>Equilibrado — arredondar para o mais próximo (ex.: 19,6 → 20 pil)</option>
              <option value="ceil"${sc.roundingMode === "ceil" ? " selected" : ""}>Arrojado — arredondar para cima (ex.: 19,2 → 20 pil)</option>
            </select>
            <span class="qtp-hint">Define como o sistema arredonda a divisão (Horas Totais ÷ Horas/Piloto) ao calcular quantos pilotos cabem no esforço aéreo.</span>
          </label>

          <label class="qtp-field">
            <span>Taxa de Atrito Anual (%)</span>
            <input type="number" min="0" max="50" step="1" class="qtp-input" id="qtpAttritionPct" value="${sc.attritionPct}">
            <span class="qtp-hint">Margem de baixas, cursos ou indisponibilidade prevista sobre o efetivo (padrão: 5%).</span>
          </label>

          <label class="qtp-field">
            <span>Permanência F-39 — Padrão / Máxima (anos)</span>
            <div style="display:flex;gap:6px">
              <input type="number" min="1" max="15" class="qtp-input" id="qtpF39Stay" value="${sc.f39StandardStayYears}" title="Permanência padrão na Unidade (anos)">
              <input type="number" min="1" max="15" class="qtp-input" id="qtpF39MaxStay" value="${sc.f39MaxStayYears || 8}" title="Permanência máxima com prorrogação (anos)">
            </div>
            <span class="qtp-hint">Padrão: 5 anos na Unidade, até 8 anos no máximo para retenção de liderança.</span>
          </label>

          <label class="qtp-field">
            <span>Máximo de Pilotos por Turma AFA</span>
            <input type="number" min="1" max="25" class="qtp-input" id="qtpMaxTurma" value="${sc.maxPerTurma}">
          </label>

          <label class="qtp-field">
            <span>Pipeline A-29 — anos da formatura AFA ao F-39</span>
            <input type="number" min="3" max="12" class="qtp-input" id="qtpA29Pipeline" value="${Eng.getA29PipelineYears(sc)}">
            <span class="qtp-hint">Após o Biposto, cada ano recebe a turma (Ano − pipeline). Padrão 7: a Turma 2024 entra em 2031 como 1T.</span>
          </label>

          <div class="qtp-field" style="justify-content:center">
            <label class="qtp-toggle-row"><input type="checkbox" id="qtpChkNoSkip" ${sc.noSkipTurmas ? "checked" : ""}> Não pular Turmas AFA (alertar e bloquear saltos)</label>
            <label class="qtp-toggle-row"><input type="checkbox" id="qtpChkEnforceLead" ${sc.enforceLeadership ? "checked" : ""}> Garantir Liderança Obrigatória (1 TC CMT + ≥1 MJ OP, ideal 2 MJ/base)</label>
          </div>
        </div>

        <div class="qtp-table-wrap">
          <table class="qtp-table">
            <thead>
              <tr>
                <th>Ano</th>
                ${thBulk("Mono", "fleet:mono")}
                ${thBulk("Bi (Base)", "fleet:bi")}
                <th>Bi (Efet.)</th>
                <th>Total ANV</th>
                ${thBulk("Qtd. ANV (Override)", "fleet:totalManual")}
                ${thBulk("h / Anv / Ano", "fleet:hoursPerAnv")}
                <th>Horas Totais</th>
                <th>QT Suportado (Mín–Máx)</th>
              </tr>
            </thead>
            <tbody>
              ${sim.years.map(y => {
                const raw = sc.fleetByYear[y] || {};
                const ef = sim.fleetByYear[y];
                return `
                  <tr>
                    <td><strong>${y}</strong></td>
                    <td><input type="number" min="0" class="qtp-input-sm" data-qtp-fleet="${y}:mono" value="${raw.mono ?? 0}"></td>
                    <td><input type="number" min="0" class="qtp-input-sm" data-qtp-fleet="${y}:bi" value="${raw.bi ?? 0}"></td>
                    <td class="num">${ef.bi}</td>
                    <td class="num"><strong>${ef.totalAnv}</strong></td>
                    <td><input type="number" min="0" placeholder="${ef.mono + ef.bi}" class="qtp-input-sm" data-qtp-fleet="${y}:totalManual" value="${raw.totalManual ?? ""}" title="Preencha para definir manualmente o total de aeronaves neste ano (deixe vazio para somar Mono + Bi)"></td>
                    <td><input type="number" min="0" class="qtp-input-sm" data-qtp-fleet="${y}:hoursPerAnv" value="${raw.hoursPerAnv ?? 130}"></td>
                    <td class="num">${ef.totalHours}h</td>
                    <td class="num"><span class="qtp-badge info">${ef.qtMinSupported} – ${ef.qtMaxSupported}</span></td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  /* ---------- Aba 2: Pilotos de F-5 ---------- */
  function renderTabF5(sc, sim) {
    const f5Years = ui.f5ExpandTo2040 ? sim.years : sim.years.filter(y => y <= 2035);
    const searchNorm = ui.f5Search.trim().toLowerCase();
    const rows = sim.f5RosterResolved.filter(p => {
      if (ui.f5FilterUae !== "all" && p.uae !== ui.f5FilterUae) return false;
      if (searchNorm && !`${p.warName} ${p.fullName} ${p.turmaAfa} ${p.uae}`.toLowerCase().includes(searchNorm)) return false;
      return true;
    });

    const f5Now = sim.f5Yearly[0] || { activeCount: 0, qtTarget: 0 };
    const totalDrained = sim.f5Yearly.reduce((s, r) => s + r.drainedToF39, 0);
    // Necessidade REAL de PFOs: simulação estoque-e-fluxo com retroalimentação
    // (os PFOs que entram no ano Y ficam ativos de Y a Y + permanência − 1).
    const pfoReq = sim.kpis.pfoRequirement || { total: 0, perYear: 0, years: 0 };
    const pfoDelta = Number(sim.kpis.pfoDeltaFromBipostoDelay) || 0;

    return `
      <div class="qtp-card qtp-seg-amber">
        <div class="qtp-card-head">
          <div>
            <h3>${ico("sliders", 16)} Bloco A — Parâmetros e Planejamento Anual do F-5</h3>
            <span class="qtp-hint">Clique no ícone de lápis em qualquer cabeçalho para editar toda a coluna de uma vez.</span>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <button type="button" class="qtp-ai-btn" data-qtp-ai-btn="f5" ${ui.aiLoadingTarget === "f5" ? "disabled" : ""}>
              ${ico("sparkles", 14)} ${ui.aiLoadingTarget === "f5" ? "Analisando..." : "Sugerir Planejamento F-5 com IA"}
            </button>
            <button type="button" class="btn ghost small" id="qtpBtnApplyAutoPfos">${ico("check", 14)} Aplicar PFOs Sugeridos</button>
            <button type="button" class="btn ghost small" id="qtpBtnToggleF5Horizon">${ui.f5ExpandTo2040 ? "Recolher p/ 2035" : "Expandir até 2040"}</button>
          </div>
        </div>
        ${renderAiSlot("f5")}
        <div class="qtp-kpi-grid">
          <div class="qtp-kpi kpi-amber"><span class="qtp-kpi-lbl">Efetivo F-5 (2026)</span><span class="qtp-kpi-val">${f5Now.activeCount}</span><span class="qtp-kpi-sub">QT Alvo: ${f5Now.qtTarget} pil</span></div>
          <div class="qtp-kpi kpi-sky"><span class="qtp-kpi-lbl">Drenados p/ F-39</span><span class="qtp-kpi-val">${totalDrained}</span><span class="qtp-kpi-sub">Transferências 2027–2040</span></div>
          <div class="qtp-kpi kpi-teal"><span class="qtp-kpi-lbl">PFOs necessários (27–35)</span><span class="qtp-kpi-val">${pfoReq.total}</span><span class="qtp-kpi-sub">${pfoReq.total} PFOs em ${pfoReq.years} anos • ~${pfoReq.perYear}/ano${pfoDelta ? ` • ${pfoDelta > 0 ? "+" : ""}${pfoDelta} pelo atraso do Biposto` : ""}</span></div>
          <div class="qtp-kpi kpi-violet"><span class="qtp-kpi-lbl">Permanência F-5</span><span class="qtp-kpi-val">${sc.f5StandardStayYears}–${sc.f5MaxStayYears || 8}a</span><span class="qtp-kpi-sub">Padrão / Máx. c/ prorrog.</span></div>
        </div>
        <div class="qtp-grid-3">
          <label class="qtp-field">
            <span>Permanência Padrão no F-5 (anos)</span>
            <input type="number" min="1" max="12" class="qtp-input" id="qtpF5Stay" value="${sc.f5StandardStayYears}">
          </label>
          <label class="qtp-field">
            <span>Permanência Máxima no F-5 (anos)</span>
            <input type="number" min="1" max="15" class="qtp-input" id="qtpF5MaxStay" value="${sc.f5MaxStayYears || 8}">
          </label>
          <div class="qtp-field" style="align-self:end">
            <label class="qtp-toggle-row"><input type="checkbox" id="qtpChkIncludeNonOrg" ${sc.includeNonOrganicF5 ? "checked" : ""}> Incluir "Não Orgânicos" no saldo elegível p/ F-39</label>
          </div>
        </div>
        <div class="qtp-table-wrap">
          <table class="qtp-table">
            <thead>
              <tr>
                <th>Ano</th>
                ${thBulk("Esforço Desejado (h)", "f5ann:effortHours")}
                ${thBulk("h/Piloto Desejada", "f5ann:hoursPerPilot")}
                <th>QT Alvo F-5</th>
                <th>Efetivo Ativo</th>
                <th>Saídas Naturais</th>
                <th>Drenados p/ F-39</th>
                <th>PFOs Sugeridos</th>
                ${thBulk("PFOs Planejados", "f5ann:plannedPfos")}
              </tr>
            </thead>
            <tbody>
              ${f5Years.map(y => {
                const r = sim.f5Yearly.find(x => x.year === y);
                const rawAnn = sc.f5Annual[y] || {};
                return `
                  <tr>
                    <td><strong>${y}</strong></td>
                    <td><input type="number" min="0" step="50" class="qtp-input-sm" data-qtp-f5ann="${y}:effortHours" value="${rawAnn.effortHours ?? 2800}"></td>
                    <td><input type="number" min="10" step="5" class="qtp-input-sm" data-qtp-f5ann="${y}:hoursPerPilot" value="${rawAnn.hoursPerPilot ?? 100}"></td>
                    <td class="num"><strong>${r.qtTarget}</strong></td>
                    <td class="num">${r.activeCount}</td>
                    <td class="num">${r.naturalExits}</td>
                    <td class="num">${r.drainedToF39 > 0 ? `<span class="qtp-badge danger">${r.drainedToF39}</span>` : "0"}</td>
                    <td class="num"><span class="qtp-badge warn">${r.suggestedPfos}</span></td>
                    <td><input type="number" min="0" placeholder="Auto" class="qtp-input-sm" data-qtp-f5ann="${y}:plannedPfos" value="${rawAnn.plannedPfos ?? ""}"></td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>

      <div class="qtp-card qtp-seg-amber">
        <div class="qtp-card-head">
          <h3>${ico("users", 16)} Bloco B — Relação Nominal F-5 (${rows.length} de ${sim.f5RosterResolved.length} registros) &amp; PFOs Simulados</h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <select class="qtp-select" id="qtpF5FilterUae" style="width:auto">
              <option value="all"${ui.f5FilterUae === "all" ? " selected" : ""}>Todas UAEs</option>
              <option value="1° GAVCA"${ui.f5FilterUae === "1° GAVCA" ? " selected" : ""}>1° GAVCA</option>
              <option value="1°/14° GAV"${ui.f5FilterUae === "1°/14° GAV" ? " selected" : ""}>1°/14° GAV</option>
            </select>
            <input type="search" class="qtp-input" id="qtpF5Search" style="width:190px" placeholder="Filtrar nome ou turma..." value="${esc(ui.f5Search)}">
            <button type="button" class="btn ghost small" id="qtpBtnAddF5Pilot">${ico("plus", 14)} Piloto Nominal</button>
            <button type="button" class="btn primary small" id="qtpBtnAddSimPfos">${ico("plus", 14)} Adicionar PFOs Simulados</button>
          </div>
        </div>
        <div class="qtp-table-wrap" style="max-height:520px;overflow-y:auto">
          <table class="qtp-table">
            <thead>
              <tr>
                ${thBulk("UAE", "f5row:uae")}
                <th>Nome de Guerra</th>
                <th>Nome Completo</th>
                ${thBulk("Turma AFA", "f5row:turmaAfa")}
                ${thBulk("Posto 2026", "f5row:manualRankOverride")}
                ${thBulk("Entrada", "f5row:entryYear")}
                ${thBulk("Prorrog. (+a)", "f5row:prorrogacaoAnos")}
                ${thBulk("CMT", "f5row:isComandante")}
                ${thBulk("OP", "f5row:isOperacoes")}
                ${thBulk("PFO", "f5row:isPfo")}
                ${thBulk("Não Org.", "f5row:isNaoOrganico")}
                ${thBulk("Saída / Destino", "f5row:expectedExitYear")}
                <th>Ação</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map(p => `
                <tr>
                  <td>
                    <select class="qtp-select" style="width:118px;padding:4px 6px" data-qtp-f5row="${esc(p.id)}:uae" ${p.isVirtualPfo ? "disabled" : ""}>
                      <option value="1° GAVCA"${p.uae === "1° GAVCA" ? " selected" : ""}>1° GAVCA</option>
                      <option value="1°/14° GAV"${p.uae === "1°/14° GAV" ? " selected" : ""}>1°/14° GAV</option>
                    </select>
                  </td>
                  <td><input type="text" class="qtp-input" style="width:130px;padding:4px 6px" data-qtp-f5row="${esc(p.id)}:warName" value="${esc(p.warName)}" ${p.isVirtualPfo ? "disabled" : ""}></td>
                  <td><input type="text" class="qtp-input" style="width:190px;padding:4px 6px" data-qtp-f5row="${esc(p.id)}:fullName" value="${esc(p.fullName || "")}" ${p.isVirtualPfo ? "disabled" : ""}></td>
                  <td><input type="number" min="1995" max="2035" class="qtp-input-sm" data-qtp-f5row="${esc(p.id)}:turmaAfa" value="${p.turmaAfa}" ${p.isVirtualPfo ? "disabled" : ""}></td>
                  <td>
                    <select class="qtp-select" style="width:94px;padding:4px 6px" data-qtp-f5row="${esc(p.id)}:manualRankOverride" ${p.isVirtualPfo ? "disabled" : ""}>
                      <option value="">Auto (${esc(p.stageLabel2026)})</option>
                      ${["2T", "1T", "CP", "MJ", "TC", "CL"].map(rk => `<option value="${rk}"${p.manualRankOverride === rk ? " selected" : ""}>${rk}</option>`).join("")}
                    </select>
                  </td>
                  <td><input type="number" min="2005" max="2040" class="qtp-input-sm" data-qtp-f5row="${esc(p.id)}:entryYear" value="${p.entryYear}" ${p.isVirtualPfo ? "disabled" : ""}></td>
                  <td><input type="number" min="0" max="10" class="qtp-input-sm" data-qtp-f5row="${esc(p.id)}:prorrogacaoAnos" value="${p.prorrogacaoAnos || 0}" ${p.isVirtualPfo ? "disabled" : ""}></td>
                  <td><input type="checkbox" data-qtp-f5chk="${esc(p.id)}:isComandante" ${p.isComandante ? "checked" : ""} ${p.isVirtualPfo ? "disabled" : ""}></td>
                  <td><input type="checkbox" data-qtp-f5chk="${esc(p.id)}:isOperacoes" ${p.isOperacoes ? "checked" : ""} ${p.isVirtualPfo ? "disabled" : ""}></td>
                  <td><input type="checkbox" data-qtp-f5chk="${esc(p.id)}:isPfo" ${p.isPfo ? "checked" : ""} ${p.isVirtualPfo ? "disabled" : ""}></td>
                  <td><input type="checkbox" data-qtp-f5chk="${esc(p.id)}:isNaoOrganico" ${p.isNaoOrganico ? "checked" : ""} ${p.isVirtualPfo ? "disabled" : ""}></td>
                  <td>
                    ${(p.isComandante || p.isOperacoes)
                      ? `<input type="number" min="2027" max="2040" class="qtp-input-sm" data-qtp-f5row="${esc(p.id)}:expectedExitYear" value="${p.expectedExitYear || 2028}">`
                      : `<span class="qtp-badge ${p.transferredToF39Year ? "danger" : ""}">${esc(p.exitReason)}</span>`}
                  </td>
                  <td>
                    ${!p.isVirtualPfo ? `<button type="button" class="btn ghost small" data-qtp-f5del="${esc(p.id)}" title="Remover">${ico("trash", 13)}</button>` : `<span class="qtp-badge">Auto</span>`}
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  /* ---------- Aba 3: Espelho F-39 & Escalonamento ---------- */
  function renderTabF39(sc, sim) {
    const intakeYears = sim.years.filter(y => y >= 2027);
    const leadOkAll = sim.f39Yearly.every(r => r.leadership?.ok !== false);
    const leadIdealAll = sim.f39Yearly.every(r => r.leadership?.ideal !== false);

    const alertsHtml = [...sim.bottlenecks, ...sim.warnings].length
      ? `<div class="qtp-alert-list">
          ${sim.bottlenecks.map(b => `<div class="qtp-alert danger">${ico("alert", 16)}<span>${esc(b.message)}</span></div>`).join("")}
          ${sim.warnings.map(w => `<div class="qtp-alert warn">${ico("alert", 16)}<span>${esc(w.message)}</span></div>`).join("")}
        </div>`
      : `<div class="qtp-alert info">${ico("shield", 16)}<span>Escalonamento F-39 compatível com o saldo orgânico do F-5, Biposto em ${sim.effectivePfoYear} e cobertura de liderança ${leadIdealAll ? "ideal (1 TC CMT + 2 MJ/base)" : (leadOkAll ? "atendida (1 TC CMT + ≥1 MJ OP/base)" : "com alertas")}.</span></div>`;

    return `
      ${alertsHtml}
      <div class="qtp-card qtp-seg-teal">
        <div class="qtp-card-head">
          <div>
            <h3>${ico("users", 16)} Espelho Atual do 1º GDA (Ano Base 2026 — ${sim.f39BaseResolved.length} pilotos)</h3>
            <span class="qtp-hint">Edite pilotos individualmente ou clique no lápis no cabeçalho para ajustar toda uma coluna de uma vez.</span>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="qtp-ai-btn" data-qtp-ai-btn="f39" ${ui.aiLoadingTarget === "f39" ? "disabled" : ""}>
              ${ico("sparkles", 14)} ${ui.aiLoadingTarget === "f39" ? "Otimizando..." : "Otimizar Escalonamento com IA"}
            </button>
            <button type="button" class="btn ghost small" id="qtpBtnAddF39Base">${ico("plus", 14)} Piloto 1º GDA</button>
            <button type="button" class="btn ghost small" id="qtpBtnBatchF39Base">${ico("plus", 14)} Em Lote</button>
          </div>
        </div>
        ${renderAiSlot("f39")}
        <div class="qtp-table-wrap" style="max-height:360px;overflow-y:auto">
          <table class="qtp-table">
            <thead>
              <tr>
                <th>Identificação</th>
                ${thBulk("Turma AFA", "f39row:turmaAfa")}
                ${thBulk("Posto 2026", "f39row:manualRankOverride")}
                ${thBulk("Origem", "f39row:origin")}
                ${thBulk("Entrada", "f39row:entryYear")}
                ${thBulk("Saída Prev.", "f39row:expectedExitYear")}
                ${thBulk("Horas Ant.", "f39row:priorF39Hours")}
                ${thBulk("CMT", "f39row:isComandante")}
                ${thBulk("OP", "f39row:isOperacoes")}
                ${thBulk("PFO", "f39row:isPfo")}
                ${thBulk("Não Org.", "f39row:isNaoOrganico")}
                <th>Ação</th>
              </tr>
            </thead>
            <tbody>
              ${sim.f39BaseResolved.map(p => `
                <tr>
                  <td><input type="text" class="qtp-input" style="width:140px;padding:4px 6px" data-qtp-f39row="${esc(p.id)}:warName" value="${esc(p.warName || "")}"></td>
                  <td><input type="number" min="1995" max="2035" class="qtp-input-sm" data-qtp-f39row="${esc(p.id)}:turmaAfa" value="${p.turmaAfa}"></td>
                  <td>
                    <select class="qtp-select" style="width:94px;padding:4px 6px" data-qtp-f39row="${esc(p.id)}:manualRankOverride">
                      <option value="">Auto (${esc(p.stageLabel2026)})</option>
                      ${["2T", "1T", "CP", "MJ", "TC", "CL"].map(rk => `<option value="${rk}"${p.manualRankOverride === rk ? " selected" : ""}>${rk}</option>`).join("")}
                    </select>
                  </td>
                  <td>
                    <select class="qtp-select" style="width:92px;padding:4px 6px" data-qtp-f39row="${esc(p.id)}:origin">
                      ${originOptionsHtml(p.origin)}
                    </select>
                  </td>
                  <td><input type="number" min="2015" max="2035" class="qtp-input-sm" data-qtp-f39row="${esc(p.id)}:entryYear" value="${p.entryYear}"></td>
                  <td><input type="number" min="2026" max="2045" class="qtp-input-sm" data-qtp-f39row="${esc(p.id)}:expectedExitYear" value="${p.expectedExitYear || (p.entryYear + sc.f39StandardStayYears)}"></td>
                  <td><input type="number" min="0" step="10" class="qtp-input-sm" data-qtp-f39row="${esc(p.id)}:priorF39Hours" value="${p.priorF39Hours || 0}"></td>
                  <td><input type="checkbox" data-qtp-f39chk="${esc(p.id)}:isComandante" ${p.isComandante ? "checked" : ""}></td>
                  <td><input type="checkbox" data-qtp-f39chk="${esc(p.id)}:isOperacoes" ${p.isOperacoes ? "checked" : ""}></td>
                  <td><input type="checkbox" data-qtp-f39chk="${esc(p.id)}:isPfo" ${p.isPfo ? "checked" : ""}></td>
                  <td><input type="checkbox" data-qtp-f39chk="${esc(p.id)}:isNaoOrganico" ${p.isNaoOrganico ? "checked" : ""}></td>
                  <td><button type="button" class="btn ghost small" data-qtp-f39del="${esc(p.id)}" title="Remover">${ico("trash", 13)}</button></td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>

      <div class="qtp-card qtp-seg-teal">
        <div class="qtp-card-head">
          <h3>${ico("layers", 16)} Planejador Flexível de Ingressos F-39 (2027–2040)</h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <span class="qtp-badge info">Biposto / A-29 Liberado em: ${sim.effectivePfoYear}</span>
            <button type="button" class="btn primary small" id="qtpBtnSuggestIntakes">${ico("sparkles", 14)} Gerar Sugestão Automática</button>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:minmax(0,1fr);gap:10px">
          ${intakeYears.map(y => {
            const yrInfo = sim.f39Yearly.find(r => r.year === y);
            const blocks = (sc.f39Intakes || []).filter(b => Number(b.year) === y);
            const preBip = y < sim.effectivePfoYear;
            const isBase2Yr = sim.secondBase.openingYear && y >= sim.secondBase.openingYear;
            const stateCls = isBase2Yr ? "is-base2-open" : (preBip ? "is-pre-bip" : "is-a29-open");
            const ld = yrInfo.leadership;
            return `
              <div class="qtp-intake-year ${stateCls}">
                <div class="qtp-card-head">
                  <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                    <strong>${y}</strong>
                    <span class="qtp-badge">QT: ${yrInfo.totalPilots} pil (Banda: ${yrInfo.fleet.qtMinSupported}–${yrInfo.fleet.qtMaxSupported})</span>
                    <span class="qtp-badge ${yrInfo.bandStatus.startsWith("Dentro") ? "ok" : "warn"}">${esc(yrInfo.bandStatus)}</span>
                    ${ld ? `<span class="qtp-badge ${ld.ideal ? "ok" : (ld.ok ? "info" : "danger")}">Liderança (${ld.bases}B): ${ld.tc} TC / ${ld.mj} MJ</span>` : ""}
                    ${isBase2Yr ? `<span class="qtp-badge ok">${y === sim.secondBase.openingYear ? "Abertura 2ª Base" : "2 Bases Ativas"}</span>` : (preBip ? `<span class="qtp-badge warn">Pré-Biposto</span>` : `<span class="qtp-badge info">A-29 Liberado</span>`)}
                  </div>
                  <button type="button" class="btn ghost small" data-qtp-add-intake="${y}">${ico("plus", 13)} Sub-bloco</button>
                </div>
                ${blocks.length ? blocks.map(blk => {
                  const availF5 = sim.getF5AvailableByTurmaYear(y, blk.turmaAfa);
                  const isBlockedA29 = blk.origin === "A-29" && preBip && !blk.allowPreBiposto;
                  return `
                    <div class="qtp-intake-block">
                      <select class="qtp-select" style="width:105px" data-qtp-in="${esc(blk.id)}:origin">
                        ${originOptionsHtml(blk.origin)}
                      </select>
                      <label style="display:inline-flex;align-items:center;gap:6px;font-size:0.8rem">
                        Turma AFA:
                        <input type="number" min="2010" max="2038" class="qtp-input-sm" data-qtp-in="${esc(blk.id)}:turmaAfa" value="${blk.turmaAfa}">
                      </label>
                      <label style="display:inline-flex;align-items:center;gap:6px;font-size:0.8rem">
                        Qtd.:
                        <input type="number" min="0" max="30" class="qtp-input-sm" data-qtp-in="${esc(blk.id)}:count" value="${blk.count}">
                      </label>
                      ${blk.origin === "F-5" ? `<span class="qtp-badge ${blk.count > availF5 + blk.count ? "danger" : "info"}">Saldo F-5 restante T${blk.turmaAfa}: ${availF5}</span>` : ""}
                      ${isBlockedA29 ? `<span class="qtp-badge warn">Auto-desviado p/ F-5 pelo atraso</span>` : ""}
                      ${(blk.origin === "A-29" && preBip) ? `
                        <label class="qtp-toggle-row" style="font-size:0.75rem">
                          <input type="checkbox" data-qtp-in-chk="${esc(blk.id)}:allowPreBiposto" ${blk.allowPreBiposto ? "checked" : ""}> Override pré-Biposto
                        </label>
                      ` : ""}
                      <button type="button" class="btn ghost small" data-qtp-del-in="${esc(blk.id)}" style="margin-left:auto" title="Remover sub-bloco">${ico("trash", 13)}</button>
                    </div>
                  `;
                }).join("") : `<div style="font-size:0.78rem;color:var(--muted)">Sem ingressos manuais configurados para ${y}.</div>`}
              </div>
            `;
          }).join("")}
        </div>
      </div>
    `;
  }

  /* ---------- Aba 4: Dashboard Integrado & Cronograma Anual ---------- */
  function renderTabDashboard(sc, sim, years) {
    const Eng = getEng();
    const firstYr = sim.f39Yearly.find(r => r.year === years[0]);
    const lastYr = sim.f39Yearly.find(r => r.year === years[years.length - 1]);
    const drainedHorizon = sim.f5Yearly.filter(r => years.includes(r.year)).reduce((s, r) => s + r.drainedToF39, 0);
    const pfoReqDash = sim.kpis.pfoRequirement || { total: 0, perYear: 0, years: 0 };
    const pfosHorizon = pfoReqDash.total;
    const mYears = years;

    return `
      <div class="qtp-card qtp-seg-sky">
        <div class="qtp-card-head">
          <h3>${ico("chart", 16)} Horizonte Analítico &amp; Indicadores Executivos</h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <button type="button" class="qtp-ai-btn" data-qtp-ai-btn="dashboard" ${ui.aiLoadingTarget === "dashboard" ? "disabled" : ""}>
              ${ico("sparkles", 14)} ${ui.aiLoadingTarget === "dashboard" ? "Analisando..." : "Análise Executiva com IA"}
            </button>
            <div class="qtp-seg">
              ${[2035, 2036, 2040].map(h => `<button type="button" class="${ui.horizonEnd === h ? "active" : ""}" data-qtp-horizon="${h}">2026–${h}</button>`).join("")}
            </div>
          </div>
        </div>
        ${renderAiSlot("dashboard")}
        <div class="qtp-kpi-grid">
          <div class="qtp-kpi kpi-sky"><span class="qtp-kpi-lbl">QT F-39 (${years[0]} → ${years[years.length - 1]})</span><span class="qtp-kpi-val">${firstYr.totalPilots} → ${lastYr.totalPilots}</span><span class="qtp-kpi-sub">${lastYr.realHoursPerPilot}h/pil em ${lastYr.year} (${lastYr.fleet.totalAnv} ANV)</span></div>
          <div class="qtp-kpi kpi-teal"><span class="qtp-kpi-lbl">Entrada A-29 (Biposto)</span><span class="qtp-kpi-val">${sim.actualFirstA29Year || sim.effectivePfoYear}</span><span class="qtp-kpi-sub">Atraso Biposto: ${sc.bipostoDelayYears} ano(s)</span></div>
          <div class="qtp-kpi kpi-amber"><span class="qtp-kpi-lbl">Total Drenado F-5</span><span class="qtp-kpi-val">${drainedHorizon}</span><span class="qtp-kpi-sub">Transferidos F-5 → F-39</span></div>
          <div class="qtp-kpi kpi-violet"><span class="qtp-kpi-lbl">PFOs Necessários F-5</span><span class="qtp-kpi-val">${pfosHorizon}</span><span class="qtp-kpi-sub">${pfosHorizon} em ${pfoReqDash.years} anos • ~${pfoReqDash.perYear}/ano</span></div>
          <div class="qtp-kpi kpi-emerald"><span class="qtp-kpi-lbl">Abertura 2ª Base</span><span class="qtp-kpi-val">${sim.secondBase.openingYear || "N/A"}</span><span class="qtp-kpi-sub">${sim.secondBase.requiredTotalPilots} pil · ${sim.secondBase.requiredTotalAircraft} ANV</span></div>
        </div>
        ${sim.bottlenecks.length ? `<div class="qtp-alert danger">${ico("alert", 16)}<span>${sim.bottlenecks.length} alerta(s) de gargalo F-5 → F-39 detectado(s). Verifique a aba Espelho F-39 &amp; Escalonamento.</span></div>` : ""}
      </div>

      <div class="qtp-card qtp-seg-sky">
        <div class="qtp-card-head">
          <h3>${ico("chart", 16)} Gráfico 1 — F-39: Pilotos por Posto × Ano</h3>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <label class="qtp-toggle-row" style="font-size:0.78rem"><input type="checkbox" id="qtpChkTargetLine" ${ui.showTargetLine ? "checked" : ""}> Teto Logístico</label>
            <div class="qtp-seg">
              <button type="button" class="${ui.rankChartMode === "stacked" ? "active" : ""}" data-qtp-rmode="stacked">Empilhadas</button>
              <button type="button" class="${ui.rankChartMode === "grouped" ? "active" : ""}" data-qtp-rmode="grouped">Agrupadas</button>
            </div>
          </div>
        </div>
        ${renderSvgRankChart(sim, years)}
        ${renderChartAiBar("chart1", "Evolução anual da pirâmide de postos F-39 frente ao teto logístico e marcos A-29 / 2ª Base.")}
      </div>

      <div class="qtp-card qtp-seg-teal">
        <div class="qtp-card-head">
          <h3>${ico("layers", 16)} Gráfico 2 — Origem dos Pilotos (F-5 vs. A-29) &amp; Entrada do A-29</h3>
        </div>
        ${renderSvgOriginChart(sim, years)}
        ${renderChartAiBar("chart2", "Transição de origem dos pilotos do F-5 para o ingresso direto via A-29 com o Biposto.")}
      </div>

      <div class="qtp-card qtp-seg-amber">
        <div class="qtp-card-head">
          <h3>${ico("users", 16)} Gráfico 3 — Impacto no F-5: Efetivo, Drenagem &amp; PFOs</h3>
          <div class="qtp-seg">
            <button type="button" class="${ui.f5ChartMode === "role" ? "active" : ""}" data-qtp-f5cmode="role">Por Papel</button>
            <button type="button" class="${ui.f5ChartMode === "rank" ? "active" : ""}" data-qtp-f5cmode="rank">Por Posto</button>
            <button type="button" class="${ui.f5ChartMode === "unit" ? "active" : ""}" data-qtp-f5cmode="unit">Por Unidade</button>
          </div>
        </div>
        ${renderSvgF5ImpactChart(sim, years)}
        ${renderChartAiBar("chart3", "Impacto das transferências ao F-39 sobre o efetivo ativo do F-5 e necessidade anual de PFOs.")}
      </div>

      <div class="qtp-grid-2">
        <div class="qtp-card qtp-seg-violet">
          <div class="qtp-card-head"><h3>${ico("chart", 16)} Gráfico 4 — Aderência à Pirâmide Ideal (${lastYr.year})</h3></div>
          <div class="qtp-table-wrap">
            <table class="qtp-table">
              <thead><tr><th>Posto</th><th>Qtd</th><th>% Real</th><th>% Meta</th><th>Visual</th><th>Desvio</th></tr></thead>
              <tbody>
                ${sim.pyramidComparison.map(p => `
                  <tr>
                    <td><strong>${esc(p.label)}</strong></td>
                    <td class="num">${p.actualCount}</td>
                    <td class="num">${p.actualPct}%</td>
                    <td class="num">${p.targetPct}%</td>
                    <td>
                      <div class="qtp-pyr-comp-bar" title="Real ${p.actualPct}% vs Meta ${p.targetPct}%">
                        <div class="qtp-pyr-comp-track">
                          <div style="width:${Math.min(100, p.actualPct)}%;height:100%;background:${RANK_HEX[p.rank] || "#2563EB"}"></div>
                        </div>
                      </div>
                    </td>
                    <td class="num"><span class="qtp-badge ${Math.abs(p.deviationPct) <= 5 ? "ok" : "warn"}">${p.deviationPct > 0 ? "+" : ""}${p.deviationPct}%</span></td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
          ${renderChartAiBar("chart4", "Comparativo percentual entre o perfil real e a meta 1 TC : 2 MJ : 8 CP : 7 TEN.")}
        </div>

        <div class="qtp-card qtp-seg-indigo">
          <div class="qtp-card-head"><h3>${ico("chart", 16)} Antiguidade Média no F-39 (anos de formado)</h3></div>
          <div class="qtp-table-wrap">
            <table class="qtp-table">
              <thead><tr>${years.map(y => `<th>${y}</th>`).join("")}</tr></thead>
              <tbody><tr>${sim.f39Yearly.filter(r => years.includes(r.year)).map(r => `<td class="num"><strong>${r.avgSeniority}</strong></td>`).join("")}</tr></tbody>
            </table>
          </div>
          ${sc.showExperienceCurve ? `
            <h4 style="margin:6px 0 0;font-size:0.84rem">Curva de Experiência Acumulada (Faixas de Horas em ${lastYr.year})</h4>
            <div class="qtp-table-wrap">
              <table class="qtp-table">
                <thead><tr>${Eng.EXP_BANDS.map(b => `<th>${esc(b.label)}</th>`).join("")}</tr></thead>
                <tbody><tr>${Eng.EXP_BANDS.map(b => `<td class="num"><strong>${lastYr.expBands[b.id] || 0}</strong></td>`).join("")}</tr></tbody>
              </table>
            </div>
          ` : ""}
          ${renderChartAiBar("chart_seniority", "Evolução da maturidade operacional média (anos desde a formação na AFA).")}
        </div>
      </div>

      <div class="qtp-card qtp-seg-teal">
        <div class="qtp-card-head">
          <h3>${ico("layers", 16)} Matriz 5A — Turma AFA × Ano (F-39)</h3>
          ${sim.skippedTurmas.length ? `<span class="qtp-badge warn">Turmas puladas: ${sim.skippedTurmas.join(", ")}</span>` : `<span class="qtp-badge ok">Sequência contínua (sem saltos)</span>`}
        </div>
        <div class="qtp-table-wrap">
          <table class="qtp-table">
            <thead>
              <tr><th>Turma AFA</th><th>Origem</th>${mYears.map(y => `<th>${y}</th>`).join("")}<th>Total</th></tr>
            </thead>
            <tbody>
              ${sim.turmaMatrix.map(tm => `
                <tr>
                  <td><strong>${tm.turmaAfa}</strong></td>
                  <td><span class="qtp-badge ${tm.primaryOrigin === "A-29" ? "ok" : "info"}">${esc(tm.primaryOrigin)}</span></td>
                  ${mYears.map(y => {
                    const c = tm.cells[y];
                    if (!c || c.count <= 0) return `<td></td>`;
                    const cls = c.origin === "A-29" ? "qtp-cell-a29" : (c.origin === "Misto" ? "qtp-cell-mix" : "qtp-cell-f5");
                    return `<td class="${cls}" title="${esc(`${c.stageLabel} · ${c.origin}`)}">${c.count}</td>`;
                  }).join("")}
                  <td class="num"><strong>${tm.totalUnique}</strong></td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
        ${renderChartAiBar("matrix5a", "Rastreabilidade completa de cada Turma AFA no F-39 sem pular gerações.")}
      </div>

      <div class="qtp-card qtp-seg-violet">
        <div class="qtp-card-head"><h3>${ico("layers", 16)} Matriz 5B — Evolução de Postos por Bloco/Turma</h3></div>
        <div class="qtp-table-wrap">
          <table class="qtp-table">
            <thead>
              <tr><th>Bloco</th>${mYears.map(y => `<th>${y}</th>`).join("")}</tr>
              <tr><th>Total ANV / Horas</th>${mYears.map(y => {
                const yr = sim.f39Yearly.find(x => x.year === y);
                return `<th>${yr.fleet.totalAnv} / ${yr.fleet.totalHours}h</th>`;
              }).join("")}</tr>
              <tr><th>QT / h-Pil</th>${mYears.map(y => {
                const yr = sim.f39Yearly.find(x => x.year === y);
                return `<th>${yr.totalPilots} / ${yr.realHoursPerPilot}h</th>`;
              }).join("")}</tr>
            </thead>
            <tbody>
              ${sim.evolutionBlocks.map(eb => `
                <tr>
                  <td><strong>T${eb.turmaAfa}</strong> (${eb.totalPilots})</td>
                  ${mYears.map(y => {
                    const c = eb.cells[y];
                    if (!c || c.activeCount <= 0) return `<td></td>`;
                    const badges = [
                      c.cmt ? `<span class="qtp-badge cmt">CMT</span>` : "",
                      c.op ? `<span class="qtp-badge op">OP</span>` : "",
                      c.pfo ? `<span class="qtp-badge pfo">PFO</span>` : ""
                    ].filter(Boolean).join(" ");
                    return `<td class="${c.isPromoYear ? "qtp-cell-promo" : ""}">${esc(c.stageLabel)} (${c.activeCount}) ${badges}</td>`;
                  }).join("")}
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
        ${renderChartAiBar("matrix5b", "Promoções anuais por Turma AFA e continuidade de Comando (CMT) e Operações (OP).")}
      </div>

      <div class="qtp-card qtp-seg-sky">
        <div class="qtp-card-head"><h3>${ico("chart", 16)} Tabela 6 — Cronograma Consolidado Ano a Ano (F-39 + F-5)</h3></div>
        <div class="qtp-table-wrap">
          <table class="qtp-table">
            <thead>
              <tr>
                <th>Ano</th>
                <th class="qtp-th-f39">ANV (M/B)</th>
                <th class="qtp-th-f39">Esforço F-39</th>
                <th class="qtp-th-f39">In F-5/A-29</th>
                <th class="qtp-th-f39">Turmas Entr.</th>
                <th class="qtp-th-f39">Saídas F-39</th>
                <th class="qtp-th-f39">QT F-39</th>
                <th class="qtp-th-f39">h/Pil</th>
                <th class="qtp-th-f39">Liderança</th>
                <th class="qtp-th-f39">Status Banda</th>
                <th class="qtp-th-f5">Esforço F-5</th>
                <th class="qtp-th-f5">QT Alvo F-5</th>
                <th class="qtp-th-f5">Efetivo F-5</th>
                <th class="qtp-th-f5">Saídas Nat.</th>
                <th class="qtp-th-f5">Cedidos F-39</th>
                <th class="qtp-th-f5">PFO Sug.</th>
                ${thBulk("PFO Plan.", "f5ann:plannedPfos", "qtp-th-f5")}
                <th class="qtp-th-f5">Saldo F-5</th>
              </tr>
            </thead>
            <tbody>
              ${sim.consolidatedSchedule.filter(r => years.includes(r.year)).map(r => {
                const turmasStr = r.f39.intakeTurmas.map(t => `${t.count}×T${String(t.turmaAfa).slice(-2)}`).join(", ") || "—";
                const ld = r.f39.leadership;
                return `
                  <tr>
                    <td><strong>${r.year}</strong></td>
                    <td>${r.f39.fleet.totalAnv} (${r.f39.fleet.mono}/${r.f39.fleet.bi})</td>
                    <td class="num">${r.f39.fleet.totalHours}h</td>
                    <td class="num">${r.f39.intakeF5}/${r.f39.intakeA29}</td>
                    <td>${esc(turmasStr)}</td>
                    <td class="num">${r.f39.exitsCount}</td>
                    <td class="num"><strong>${r.f39.totalPilots}</strong></td>
                    <td class="num">${r.f39.realHoursPerPilot}h</td>
                    <td>${ld ? `<span class="qtp-badge ${ld.ideal ? "ok" : (ld.ok ? "info" : "danger")}">${ld.tc}TC/${ld.mj}MJ</span>` : "—"}</td>
                    <td><span class="qtp-badge ${r.f39.bandStatus.startsWith("Dentro") ? "ok" : "warn"}">${esc(r.f39.bandStatus)}</span></td>
                    <td class="num">${r.f5.effortHours}h</td>
                    <td class="num">${r.f5.qtTarget}</td>
                    <td class="num">${r.f5.activeCount}</td>
                    <td class="num">${r.f5.naturalExits}</td>
                    <td class="num">${r.f5.drainedToF39}</td>
                    <td class="num"><span class="qtp-badge warn">${r.f5.suggestedPfos}</span></td>
                    <td><input type="number" min="0" placeholder="Auto" class="qtp-input-sm" data-qtp-f5ann-inline="${r.year}" value="${sc.f5Annual?.[r.year]?.plannedPfos ?? ""}"></td>
                    <td class="num"><span class="qtp-badge ${r.f5.balance >= 0 ? "ok" : "danger"}">${r.f5.balance > 0 ? "+" : ""}${r.f5.balance}</span></td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
        ${renderChartAiBar("table6", "Síntese anual completa unindo frota, ingressos, liderança F-39 e reposição de PFOs no F-5.")}
      </div>
    `;
  }

  /* ---------- Aba 5: 2ª Base de F-39 ---------- */
  function renderTabSecondBase(sc, sim) {
    const Eng = getEng();
    const sb = sim.secondBase;
    const why = sb.whyExplanation;

    return `
      <div class="qtp-hero qtp-seg-emerald">
        <div class="qtp-card-head">
          <div>
            <span class="qtp-badge info" style="width:fit-content;margin-bottom:6px">Estudo de Expansão Operacional</span>
            <div class="qtp-hero-year">Abertura Operacional da 2ª Base: ${sb.openingYear || "Critério não atingido no horizonte"}</div>
          </div>
          <button type="button" class="qtp-ai-btn" data-qtp-ai-btn="base2" ${ui.aiLoadingTarget === "base2" ? "disabled" : ""}>
            ${ico("sparkles", 14)} ${ui.aiLoadingTarget === "base2" ? "Analisando..." : "Analisar 2ª Base com IA"}
          </button>
        </div>
        <p style="margin:0;color:var(--text)">${esc(sb.triggerReason)}</p>

        ${why ? `
          <div class="qtp-why-box">
            <strong style="font-size:0.94rem;color:var(--text-strong)">${ico("building", 16)} ${esc(why.headline)}</strong>
            <p style="margin:0;font-size:0.84rem;line-height:1.5;color:var(--text)">${esc(why.prevYearSummary)} ${esc(why.openYearSummary)}</p>
            ${why.leadershipSummary ? `<div class="qtp-badge ok" style="width:fit-content">${ico("shield", 13)} ${esc(why.leadershipSummary)}</div>` : ""}
            <div class="qtp-why-grid">
              ${(why.criteriaBreakdown || []).filter(c => c.active).map(c => `
                <div class="qtp-why-metric">
                  <span style="font-size:0.74rem;font-weight:700;text-transform:uppercase;color:var(--muted)">${esc(c.label)}</span>
                  <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px">
                    <strong style="font-size:1.15rem;color:var(--text-strong)">${c.actual} / ${c.required}</strong>
                    <span class="qtp-badge ${c.met ? "ok" : "warn"}">${c.met ? "Critério Atingido" : `Faltam ${Math.max(0, c.required - c.actual)}`}</span>
                  </div>
                  ${c.prevActual !== null ? `<span class="qtp-hint">No ano anterior (${why.year - 1}): ${c.prevActual} / ${c.required}</span>` : ""}
                </div>
              `).join("")}
            </div>
          </div>
        ` : ""}

        ${sb.bipostoSensitivity?.message ? `
          <div class="qtp-alert warn" style="margin-top:6px">${ico("alert", 16)}<span><strong>Sensibilidade ao Biposto:</strong> ${esc(sb.bipostoSensitivity.message)}</span></div>
        ` : ""}
        ${renderAiSlot("base2")}
      </div>

      <div class="qtp-card qtp-seg-emerald">
        <div class="qtp-card-head">
          <h3>${ico("building", 16)} Comparativo 1ª Base vs. 2ª Base (Divisão Igualitária 50/50 · Liderança por Base)</h3>
          <span class="qtp-badge">Escopo: ${sb.splitScope === "full" ? "Pilotos + Aeronaves + Esforço" : "Somente Pilotos"}</span>
        </div>
        ${sb.timeline.length ? `
          <div class="qtp-table-wrap">
            <table class="qtp-table">
              <thead>
                <tr>
                  <th>Ano</th>
                  <th>QT Total</th>
                  <th class="qtp-th-b1">1ª Base (Pilotos / Postos / Liderança)</th>
                  <th class="qtp-th-b1">1ª Base (Origem)</th>
                  <th class="qtp-th-b2">2ª Base (Pilotos / Postos / Liderança)</th>
                  <th class="qtp-th-b2">2ª Base (Origem)</th>
                  ${sb.splitScope === "full" ? `<th class="qtp-th-b1">1ª Base (ANV / Esforço)</th><th class="qtp-th-b2">2ª Base (ANV / Esforço)</th>` : ""}
                </tr>
              </thead>
              <tbody>
                ${sb.timeline.map(r => {
                  const fmtRanks = (obj) => sim.f39ActiveRanks.filter(rk => (obj[rk] || 0) > 0).map(rk => `${Eng.RANK_LABELS[rk] || rk}: ${obj[rk]}`).join(" · ");
                  return `
                    <tr>
                      <td><strong>${r.year}</strong></td>
                      <td class="num"><strong>${r.totalPilots}</strong></td>
                      <td><strong>${r.base1.pilots}</strong> (${esc(fmtRanks(r.base1.byRank))}) <span class="qtp-badge cmt">CMT ${r.base1.cmt}</span> <span class="qtp-badge op">OP ${r.base1.op}</span></td>
                      <td>${r.base1.origin["F-5"]} F-5 / ${r.base1.origin["A-29"]} A-29</td>
                      <td><strong>${r.base2.pilots}</strong> (${esc(fmtRanks(r.base2.byRank))}) <span class="qtp-badge cmt">CMT ${r.base2.cmt}</span> <span class="qtp-badge op">OP ${r.base2.op}</span></td>
                      <td>${r.base2.origin["F-5"]} F-5 / ${r.base2.origin["A-29"]} A-29</td>
                      ${sb.splitScope === "full" ? `<td>${r.base1.totalAnv} ANV (${r.base1.mono}M/${r.base1.bi}B) · ${r.base1.hours}h</td><td>${r.base2.totalAnv} ANV (${r.base2.mono}M/${r.base2.bi}B) · ${r.base2.hours}h</td>` : ""}
                    </tr>
                  `;
                }).join("")}
              </tbody>
            </table>
          </div>
        ` : `<p style="color:var(--muted);margin:0">Ajuste a frota, os ingressos ou os critérios na aba Premissas para atingir a abertura da 2ª Base.</p>`}
      </div>
    `;
  }

  /* ---------- Modais (Edição em Lote de Coluna, PFOs Simulados, Comparar, Exportar) ---------- */
  function openGenericDialog(title, innerHtml, onMount, footerHtml = "") {
    let dlg = $("#qtpDynamicDialog");
    if (!dlg) {
      dlg = document.createElement("dialog");
      dlg.id = "qtpDynamicDialog";
      dlg.className = "qtp-dialog";
      document.body.appendChild(dlg);
    }
    dlg.innerHTML = `
      <div class="modal-head" style="padding:14px 18px;border-bottom:1px solid var(--border);flex:0 0 auto">
        <h2 style="margin:0;font-size:1rem">${esc(title)}</h2>
        <button type="button" class="icon-btn" id="qtpDynClose" aria-label="Fechar">${ico("x", 16)}</button>
      </div>
      <div class="qtp-dialog-body">${innerHtml}</div>
      ${footerHtml ? `<div class="qtp-dialog-foot">${footerHtml}</div>` : ""}
    `;
    $("#qtpDynClose", dlg).onclick = () => dlg.close();
    if (onMount) onMount(dlg);
    if (!dlg.open) dlg.showModal();
  }

  const BULK_COLUMN_SPECS = {
    "fleet:mono": { label: "Aeronaves Mono (2026–2040)", type: "number", min: 0, max: 120, defaultVal: 36 },
    "fleet:bi": { label: "Aeronaves Bi — Base (2026–2040)", type: "number", min: 0, max: 40, defaultVal: 8 },
    "fleet:totalManual": { label: "Qtd. ANV Manual (Override)", type: "number", min: 0, max: 150, nullable: true, defaultVal: "" },
    "fleet:hoursPerAnv": { label: "Horas por Aeronave / Ano (h/Anv)", type: "number", min: 0, max: 500, defaultVal: 130 },
    "f5ann:effortHours": { label: "Esforço Desejado F-5 (h/ano)", type: "number", min: 0, max: 10000, defaultVal: 2800 },
    "f5ann:hoursPerPilot": { label: "h/Piloto Desejada F-5", type: "number", min: 10, max: 300, defaultVal: 100 },
    "f5ann:plannedPfos": { label: "PFOs Planejados F-5", type: "number", min: 0, max: 30, nullable: true, defaultVal: "" },
    "f5row:uae": { label: "UAE (Unidade F-5)", type: "select", options: [{ v: "1° GAVCA", l: "1° GAVCA" }, { v: "1°/14° GAV", l: "1°/14° GAV" }], filterableF5: true },
    "f5row:turmaAfa": { label: "Turma AFA (Pilotos F-5)", type: "number", min: 1995, max: 2038, defaultVal: 2018, filterableF5: true },
    "f5row:manualRankOverride": { label: "Posto 2026 (Pilotos F-5)", type: "select", options: [{ v: "", l: "Automático (TMPP)" }, { v: "2T", l: "2T" }, { v: "1T", l: "1T" }, { v: "CP", l: "CP" }, { v: "MJ", l: "MJ" }, { v: "TC", l: "TC" }, { v: "CL", l: "CL" }], filterableF5: true },
    "f5row:entryYear": { label: "Ano de Entrada (Pilotos F-5)", type: "number", min: 2005, max: 2040, defaultVal: 2024, filterableF5: true },
    "f5row:prorrogacaoAnos": { label: "Prorrogação (+anos) F-5", type: "number", min: 0, max: 10, defaultVal: 0, filterableF5: true },
    "f5row:isComandante": { label: "Flag Comandante (CMT) F-5", type: "boolean", filterableF5: true },
    "f5row:isOperacoes": { label: "Flag Operações (OP) F-5", type: "boolean", filterableF5: true },
    "f5row:isPfo": { label: "Flag PFO F-5", type: "boolean", filterableF5: true },
    "f5row:isNaoOrganico": { label: "Flag Não Orgânico F-5", type: "boolean", filterableF5: true },
    "f5row:expectedExitYear": { label: "Ano de Saída Prevista (Pilotos F-5)", type: "number", min: 2026, max: 2045, nullable: true, defaultVal: "", filterableF5: true },
    "f39row:turmaAfa": { label: "Turma AFA (1º GDA)", type: "number", min: 1995, max: 2038, defaultVal: 2014 },
    "f39row:manualRankOverride": { label: "Posto 2026 (1º GDA)", type: "select", options: [{ v: "", l: "Automático (TMPP)" }, { v: "2T", l: "2T" }, { v: "1T", l: "1T" }, { v: "CP", l: "CP" }, { v: "MJ", l: "MJ" }, { v: "TC", l: "TC" }, { v: "CL", l: "CL" }] },
    "f39row:origin": { label: "Origem (1º GDA)", type: "select", options: [{ v: "F-5", l: "F-5M" }, { v: "A-29", l: "A-29" }, { v: "A-1M", l: "A-1M" }, { v: "OUTRO", l: "Outro" }] },
    "f39row:entryYear": { label: "Ano de Entrada (1º GDA)", type: "number", min: 2015, max: 2035, defaultVal: 2024 },
    "f39row:expectedExitYear": { label: "Saída Prevista (1º GDA)", type: "number", min: 2026, max: 2045, defaultVal: 2030 },
    "f39row:priorF39Hours": { label: "Horas Anteriores no F-39 (1º GDA)", type: "number", min: 0, max: 3000, defaultVal: 150 },
    "f39row:isComandante": { label: "Flag Comandante (CMT) 1º GDA", type: "boolean" },
    "f39row:isOperacoes": { label: "Flag Operações (OP) 1º GDA", type: "boolean" },
    "f39row:isPfo": { label: "Flag PFO 1º GDA", type: "boolean" },
    "f39row:isNaoOrganico": { label: "Flag Não Orgânico 1º GDA", type: "boolean" }
  };

  function openBulkColumnModal(bulkKey, sc, sim) {
    const spec = BULK_COLUMN_SPECS[bulkKey];
    if (!spec) return;

    let controlHtml = "";
    if (spec.type === "number") {
      controlHtml = `
        <div class="qtp-grid-2">
          <label class="qtp-field">
            <span>Ação na Coluna</span>
            <select id="qtpBulkOp" class="qtp-select">
              <option value="set">Definir valor fixo para todos</option>
              <option value="add">Somar / Subtrair (+/-) ao valor atual</option>
              ${spec.nullable ? `<option value="clear">Limpar para Automático</option>` : ""}
            </select>
          </label>
          <label class="qtp-field">
            <span>Valor</span>
            <input type="number" id="qtpBulkVal" class="qtp-input" value="${spec.defaultVal ?? 0}" placeholder="Informe o número">
          </label>
        </div>
      `;
    } else if (spec.type === "select") {
      controlHtml = `
        <label class="qtp-field">
          <span>Novo valor para toda a coluna</span>
          <select id="qtpBulkVal" class="qtp-select">
            ${spec.options.map(o => `<option value="${esc(o.v)}">${esc(o.l)}</option>`).join("")}
          </select>
        </label>
      `;
    } else if (spec.type === "boolean") {
      controlHtml = `
        <label class="qtp-field">
          <span>Ação para toda a coluna</span>
          <select id="qtpBulkVal" class="qtp-select">
            <option value="true">Marcar todos (Ativar)</option>
            <option value="false">Desmarcar todos (Desativar)</option>
          </select>
        </label>
      `;
    }

    const scopeHtml = spec.filterableF5 ? `
      <label class="qtp-field">
        <span>Escopo da Alteração</span>
        <select id="qtpBulkScope" class="qtp-select">
          <option value="filtered">Somente linhas visíveis no filtro atual</option>
          <option value="all">Todos os pilotos nominais do F-5</option>
        </select>
      </label>
    ` : "";

    openGenericDialog(`Editar Coluna Inteira — ${spec.label}`, `
      <p style="margin:0;font-size:0.83rem;color:var(--muted)">Aplica a alteração em todas as linhas desta coluna de uma só vez e recalcula imediatamente toda a simulação.</p>
      ${controlHtml}
      ${scopeHtml}
    `, (dlg) => {
      $("#qtpBulkCancel", dlg).onclick = () => dlg.close();
      $("#qtpBulkApply", dlg).onclick = () => {
        const [group, field] = bulkKey.split(":");
        const op = $("#qtpBulkOp", dlg)?.value || "set";
        const rawVal = $("#qtpBulkVal", dlg)?.value;
        const clamp = (v) => {
          let n = Number(v);
          if (!Number.isFinite(n)) n = 0;
          if (spec.min !== undefined) n = Math.max(spec.min, n);
          if (spec.max !== undefined) n = Math.min(spec.max, n);
          return n;
        };

        let affected = 0;
        if (group === "fleet") {
          sim.years.forEach(y => {
            if (!sc.fleetByYear[y]) sc.fleetByYear[y] = {};
            if (op === "clear") sc.fleetByYear[y][field] = null;
            else if (op === "add") {
              const cur = Number(sc.fleetByYear[y][field] ?? (field === "totalManual" ? sim.fleetByYear[y].totalAnv : 0)) || 0;
              sc.fleetByYear[y][field] = clamp(cur + (Number(rawVal) || 0));
            } else {
              sc.fleetByYear[y][field] = rawVal === "" && spec.nullable ? null : clamp(rawVal);
            }
            affected++;
          });
        } else if (group === "f5ann") {
          const targetYears = ui.f5ExpandTo2040 ? sim.years : sim.years.filter(y => y <= 2035);
          targetYears.forEach(y => {
            if (!sc.f5Annual[y]) sc.f5Annual[y] = {};
            if (op === "clear") sc.f5Annual[y][field] = null;
            else if (op === "add") {
              const cur = Number(sc.f5Annual[y][field] ?? 0) || 0;
              sc.f5Annual[y][field] = clamp(cur + (Number(rawVal) || 0));
            } else {
              sc.f5Annual[y][field] = rawVal === "" && spec.nullable ? null : clamp(rawVal);
            }
            affected++;
          });
        } else if (group === "f5row") {
          const scope = $("#qtpBulkScope", dlg)?.value || "filtered";
          const searchNorm = ui.f5Search.trim().toLowerCase();
          const targets = sc.f5Roster.filter(p => {
            if (scope === "all") return true;
            if (ui.f5FilterUae !== "all" && p.uae !== ui.f5FilterUae) return false;
            if (searchNorm && !`${p.warName} ${p.fullName} ${p.turmaAfa} ${p.uae}`.toLowerCase().includes(searchNorm)) return false;
            return true;
          });
          targets.forEach(p => {
            if (spec.type === "boolean") {
              p[field] = rawVal === "true";
              if ((field === "isComandante" || field === "isOperacoes") && p[field]) {
                p.isPfo = false;
                if (!p.expectedExitYear) p.expectedExitYear = 2028;
              }
            } else if (spec.type === "select") {
              p[field] = rawVal;
            } else if (op === "clear") {
              p[field] = null;
            } else if (op === "add") {
              p[field] = clamp((Number(p[field]) || 0) + (Number(rawVal) || 0));
            } else {
              p[field] = rawVal === "" && spec.nullable ? null : clamp(rawVal);
            }
            affected++;
          });
        } else if (group === "f39row") {
          sc.f39BaseRoster.forEach(p => {
            if (spec.type === "boolean") p[field] = rawVal === "true";
            else if (spec.type === "select") p[field] = rawVal;
            else if (op === "clear") p[field] = null;
            else if (op === "add") p[field] = clamp((Number(p[field]) || 0) + (Number(rawVal) || 0));
            else p[field] = rawVal === "" && spec.nullable ? null : clamp(rawVal);
            affected++;
          });
        }

        dlg.close();
        markDirtyAndScheduleSave();
        render();
        toast(`Coluna "${spec.label}" atualizada em ${affected} linha(s).`);
      };
    }, `
      <button type="button" class="btn ghost small" id="qtpBulkCancel">Cancelar</button>
      <button type="button" class="btn primary small" id="qtpBulkApply">${ico("check", 14)} Aplicar na Coluna Inteira</button>
    `);
  }

  function openAddSimPfosModal(sc) {
    openGenericDialog("Adicionar PFOs Simulados (1 por linha)", `
      <div class="qtp-grid-2">
        <label class="qtp-field"><span>Ano de Ingresso no F-5</span><input type="number" min="2027" max="2040" id="qtpSimPfoYear" class="qtp-input" value="2027"></label>
        <label class="qtp-field"><span>Turma AFA</span><input type="number" min="2015" max="2038" id="qtpSimPfoTurma" class="qtp-input" value="2020"></label>
        <label class="qtp-field"><span>Unidade (UAE)</span>
          <select id="qtpSimPfoUae" class="qtp-select"><option value="1° GAVCA">1° GAVCA</option><option value="1°/14° GAV">1°/14° GAV</option></select>
        </label>
        <label class="qtp-field"><span>Quantidade de PFOs</span><input type="number" min="1" max="20" id="qtpSimPfoQty" class="qtp-input" value="3"></label>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:6px">
        <button type="button" class="btn ghost small" id="qtpSimPfoCancel">Cancelar</button>
        <button type="button" class="btn primary small" id="qtpSimPfoConfirm">Inserir Linhas</button>
      </div>
    `, (dlg) => {
      $("#qtpSimPfoCancel", dlg).onclick = () => dlg.close();
      $("#qtpSimPfoConfirm", dlg).onclick = () => {
        const yr = Math.max(2027, Math.min(2040, parseInt($("#qtpSimPfoYear", dlg).value, 10) || 2027));
        const turma = parseInt($("#qtpSimPfoTurma", dlg).value, 10) || (yr - 7);
        const uae = $("#qtpSimPfoUae", dlg).value || "1° GAVCA";
        const qty = Math.max(1, Math.min(25, parseInt($("#qtpSimPfoQty", dlg).value, 10) || 1));
        for (let i = 0; i < qty; i++) {
          sc.f5Roster.push({
            id: `f5_sim_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 5)}`,
            uae,
            turmaAfa: turma,
            tempoUae2026: 1,
            entryYear: yr,
            fullName: `PFO Simulado (${yr}) — Turma ${turma}`,
            warName: `PFO — Turma ${turma}`,
            isComandante: false,
            isOperacoes: false,
            isPfo: true,
            isNaoOrganico: false,
            prorrogacaoAnos: 0,
            expectedExitYear: null,
            rankShiftYears: 0,
            manualRankOverride: ""
          });
        }
        dlg.close();
        markDirtyAndScheduleSave();
        render();
        toast(`${qty} linha(s) individual(is) de PFO adicionada(s).`);
      };
    });
  }

  function openCompareModal() {
    const Eng = getEng();
    const rows = Eng.compareScenarios(store.scenarios);
    openGenericDialog("Comparativo Executivo de Cenários Salvos", `
      <div class="qtp-table-wrap">
        <table class="qtp-table">
          <thead>
            <tr><th>Cenário</th><th>Atraso Bi</th><th>Início A-29</th><th>QT 2026</th><th>QT 2030</th><th>QT 2035</th><th>QT 2040</th><th>Dren. F-5</th><th>PFOs F-5</th><th>2ª Base</th><th>Gargalos</th></tr>
          </thead>
          <tbody>
            ${rows.map(r => `
              <tr>
                <td><strong>${esc(r.name)}</strong></td>
                <td class="num">+${r.bipostoDelayYears}a</td>
                <td class="num">${r.actualFirstA29Year || r.effectivePfoYear}</td>
                <td class="num">${r.qt2026}</td>
                <td class="num">${r.qt2030}</td>
                <td class="num">${r.qt2035}</td>
                <td class="num">${r.qt2040}</td>
                <td class="num">${r.totalDrainedF5}</td>
                <td class="num">${r.totalSuggestedPfosF5}</td>
                <td class="num"><strong>${r.secondBaseOpeningYear || "N/A"}</strong></td>
                <td class="num"><span class="qtp-badge ${r.bottlenecksCount ? "danger" : "ok"}">${r.bottlenecksCount}</span></td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `);
  }

  async function openExportModal(sim, years) {
    // E3: exportador PPTX/PDF carregado sob demanda
    const Exp = window.MyPlanQtPlanningExport || await window.MyPlanUtils?.loadLazyModule?.("qtExport");
    if (!Exp) return toast(window.MyPlanI18n?.t?.("common.moduleLoadError", null, "Não foi possível carregar este recurso. Verifique a conexão.") || "Não foi possível carregar este recurso. Verifique a conexão.");
    openGenericDialog("Baixar / Exportar Briefing Executivo (Fundo Branco Clean)", `
      <p style="margin:0;font-size:0.83rem;color:var(--muted)">Selecione os blocos desejados. Os arquivos (.pptx editável 16:9 e .pdf 16:9) são gerados com fundo branco puro (#FFFFFF) e texto preto (#000000).</p>
      <div class="qtp-check-list">
        ${Exp.EXPORT_SECTIONS.map(sec => `
          <label class="qtp-check-row">
            <input type="checkbox" data-qtp-exp-sec="${esc(sec.id)}" ${(sec.id === "experience" ? Boolean(sim.scenario.showExperienceCurve) : sec.defaultChecked) ? "checked" : ""}>
            <span>${esc(sec.label)}</span>
          </label>
        `).join("")}
      </div>
      <div id="qtpExpProgress" style="font-size:0.8rem;color:var(--accent2)" hidden></div>
    `, (dlg) => {
      const readSelection = () => {
        const sel = {};
        dlg.querySelectorAll("[data-qtp-exp-sec]").forEach(cb => { sel[cb.dataset.qtpExpSec] = cb.checked; });
        return sel;
      };
      const prog = $("#qtpExpProgress", dlg);
      $("#qtpDoPptx", dlg).onclick = async () => {
        prog.hidden = false;
        prog.textContent = "Gerando PowerPoint (.pptx) editável em fundo branco...";
        try {
          const n = await Exp.exportPptx(sim, readSelection(), years);
          toast(`PowerPoint (.pptx) baixado com ${n} slide(s).`);
          dlg.close();
        } catch (err) {
          prog.textContent = err.message || "Erro ao exportar .pptx";
        }
      };
      $("#qtpDoPdf", dlg).onclick = async () => {
        prog.hidden = false;
        prog.textContent = "Renderizando PDF Widescreen 16:9 em fundo branco...";
        try {
          const n = await Exp.exportPdf16x9(sim, readSelection(), years);
          toast(`PDF 16:9 baixado com ${n} slide(s).`);
          dlg.close();
        } catch (err) {
          prog.textContent = err.message || "Erro ao exportar .pdf";
        }
      };
    }, `
      <button type="button" class="btn ghost small" id="qtpDoPdf">${ico("download", 14)} Baixar PDF (16:9 Clean)</button>
      <button type="button" class="btn primary small" id="qtpDoPptx">${ico("download", 14)} Baixar PowerPoint (.pptx)</button>
    `);
  }

  /* ---------- Aba 6: Estudio de Relatorios (.docx) ----------
     Mesma blindagem Super Admin do modulo: o host so e montado por
     render(), que ja aborta quando isAuthorized() e falso.             */
  function renderTabReport(sc) {
    return `
      <div class="qtp-card qtp-seg-indigo">
        <div class="qtp-card-head">
          <h3>${ico("file", 16)} ${esc(tq("reportTitle", null, "Estúdio de Relatórios — Word (.docx) do cenário vivo"))}</h3>
          <span class="qtp-badge info">${esc(sc.name)}</span>
        </div>
        <p style="margin:0;font-size:0.79rem;color:var(--muted);line-height:1.5">
          ${esc(tq("reportHint", null, "O estúdio abre já carregado com este cenário, o horizonte selecionado e o filtro de séries dos gráficos. Monte as seções, escolha os visuais e baixe um .docx institucional 100% editável."))}
        </p>
      </div>
      <div id="qtpReportHost"></div>
    `;
  }

  /** Cenários expostos ao Estúdio de Relatórios (somente leitura). */
  function getScenariosForReport() {
    return store.scenarios.map(s => JSON.parse(JSON.stringify(s)));
  }

  function mountReportStudio(sc) {
    const Studio = window.MyPlanReportStudio;
    if (!Studio || !isAuthorized()) return;
    Studio.mountAndRender({
      host: "qtpReportHost",
      source: "qt",
      lockSource: true,
      scenarioId: sc.id,
      horizon: ui.horizonEnd,
      scenarioProvider: getScenariosForReport
    });
  }

  /* ---------- Reiniciar Padrão de Referência ---------- */
  function resetScenarioToStandard(sc) {
    const Eng = getEng();
    const fresh = Eng.createStandardReferenceScenario(sc.name, { id: sc.id });
    const idx = store.scenarios.findIndex(s => s.id === sc.id);
    if (idx >= 0) store.scenarios[idx] = fresh;
    ui.activeAi = null;
    ui.aiLoadingTarget = null;
    markDirtyAndScheduleSave();
    render();
    toast("Padrão reiniciado: 52 ANV, Biposto 2030, 130h/anv, 90h/pil, 2ª Base 18×2/22 ANV, 1TC:2MJ:8CP:7TEN, 5–8a, 5% atrito.");
  }

  /**
   * Recalcula os ingressos de um cenário JÁ SALVO com a progressão corrigida
   * (pipeline AFA→F-39 de 7 anos ⇒ Tenentes a partir do Biposto), preservando
   * frota, parâmetros, metas hierárquicas e efetivos iniciais.
   */
  function recalcScenarioBase(sc) {
    const Eng = getEng();
    const before = Array.isArray(sc.f39Intakes) ? sc.f39Intakes.length : 0;
    sc.a29PipelineYears = Eng.DEFAULT_A29_PIPELINE_YEARS;
    sc.noSkipTurmas = sc.noSkipTurmas !== false;
    sc.autoAdaptToBipostoDelay = true;
    sc.f39Intakes = Eng.generateSuggestedIntakes(sc);
    ui.activeAi = null;
    ui.aiLoadingTarget = null;
    markDirtyAndScheduleSave();
    render();
    const sim = Eng.simulateScenario(sc);
    const tenYears = sim.f39Yearly.filter(r => ((r.byRank.TEN || 0) + (r.byRank["1T"] || 0) + (r.byRank["2T"] || 0)) > 0).map(r => r.year);
    toast(tenYears.length
      ? `Cenário-base recalculado: ${before} → ${sc.f39Intakes.length} ingressos · Tenentes de ${tenYears[0]} a ${tenYears[tenYears.length - 1]}.`
      : `Cenário-base recalculado: ${before} → ${sc.f39Intakes.length} ingressos.`);
  }

  /* ---------- Vinculação de Eventos ---------- */
  function bindEvents(sc, sim, years) {
    const Eng = getEng();
    const root = $("#view-pro-qt-f39");
    if (!root) return;

    root.querySelectorAll("[data-qtp-subtab]").forEach(b => {
      b.onclick = () => { ui.activeSubTab = b.dataset.qtpSubtab; render(); };
    });
    if (ui.activeSubTab === "simple") bindSimpleView(root, sc);
    if (ui.activeSubTab === "report") mountReportStudio(sc);

    /* Filtro de series dos graficos: chips + Todos / Nenhum (persistido no cenario) */
    root.querySelectorAll("[data-qtp-series]").forEach(btn => {
      btn.onclick = () => {
        Eng.toggleChartSeries(sc, btn.dataset.qtpSeriesChart, btn.dataset.qtpSeries);
        markDirtyAndScheduleSave();
        render();
      };
    });
    root.querySelectorAll("[data-qtp-series-all]").forEach(btn => {
      btn.onclick = () => {
        const chartId = btn.dataset.qtpSeriesChart;
        if (btn.dataset.qtpSeriesAll === "on") {
          Eng.setHiddenChartSeries(sc, chartId, []);
        } else {
          const keys = [...root.querySelectorAll(`[data-qtp-series][data-qtp-series-chart="${chartId}"]`)]
            .map(b => b.dataset.qtpSeries);
          Eng.setHiddenChartSeries(sc, chartId, keys);
        }
        markDirtyAndScheduleSave();
        render();
      };
    });

    // Botões de IA (qualquer clique limpa o slot anterior e gera o novo)
    root.querySelectorAll("[data-qtp-ai-btn]").forEach(btn => {
      btn.onclick = () => requestAiFor(btn.dataset.qtpAiBtn, sc, sim, years);
    });
    root.querySelectorAll("[data-qtp-ai-close]").forEach(btn => {
      btn.onclick = () => { ui.activeAi = null; ui.aiLoadingTarget = null; render(); };
    });
    root.querySelectorAll("[data-qtp-ai-apply]").forEach(btn => {
      btn.onclick = () => {
        const mode = btn.dataset.qtpAiApply;
        if (mode === "premises") {
          resetScenarioToStandard(sc);
        } else if (mode === "f5") {
          sim.f5Yearly.forEach(r => {
            if (r.year >= 2027) sc.f5Annual[r.year].plannedPfos = r.suggestedPfos;
          });
          markDirtyAndScheduleSave();
          render();
          toast("PFOs sugeridos pela IA aplicados ao planejamento F-5.");
        } else if (mode === "f39") {
          sc.f39Intakes = Eng.generateSuggestedIntakes(sc);
          markDirtyAndScheduleSave();
          render();
          toast("Escalonamento otimizado pela IA aplicado (sem pular turmas).");
        }
      };
    });

    // Edição de Coluna Inteira (em qualquer aba)
    root.querySelectorAll("[data-qtp-bulk]").forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        openBulkColumnModal(btn.dataset.qtpBulk, sc, sim);
      };
    });

    const sel = $("#qtpScenarioSelect", root);
    if (sel) sel.onchange = () => {
      store.activeScenarioId = sel.value;
      ui.activeAi = null;
      markDirtyAndScheduleSave();
      render();
    };

    $("#qtpBtnResetStd", root)?.addEventListener("click", () => resetScenarioToStandard(sc));
    $("#qtpBtnRecalcBase", root)?.addEventListener("click", () => recalcScenarioBase(sc));
    $("#qtpBtnUpgradeSchedule", root)?.addEventListener("click", () => recalcScenarioBase(sc));
    $("#qtpBtnResetStdCard", root)?.addEventListener("click", () => resetScenarioToStandard(sc));

    $("#qtpBtnNewScn", root)?.addEventListener("click", async () => {
      const name = await (window.myplanPromptDialog?.({ title: "Novo Cenário QT F-39", label: "Nome do cenário", value: "Novo Cenário F-39 (52 ANV)" }) || Promise.resolve(null));
      if (!name || !String(name).trim()) return;
      const created = Eng.createStandardReferenceScenario(String(name).trim());
      store.scenarios.push(created);
      store.activeScenarioId = created.id;
      ui.activeAi = null;
      markDirtyAndScheduleSave();
      render();
    });

    $("#qtpBtnDupScn", root)?.addEventListener("click", () => {
      const copy = Eng.createDefaultScenario(`${sc.name} (Cópia)`, JSON.parse(JSON.stringify(sc)));
      copy.id = `scn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      store.scenarios.push(copy);
      store.activeScenarioId = copy.id;
      ui.activeAi = null;
      markDirtyAndScheduleSave();
      render();
    });

    $("#qtpBtnRenScn", root)?.addEventListener("click", async () => {
      const name = await (window.myplanPromptDialog?.({ title: "Renomear Cenário", label: "Novo nome", value: sc.name }) || Promise.resolve(null));
      if (!name || !String(name).trim()) return;
      sc.name = String(name).trim();
      markDirtyAndScheduleSave();
      render();
    });

    $("#qtpBtnDelScn", root)?.addEventListener("click", () => {
      if (store.scenarios.length <= 1) return toast("Mantenha ao menos 1 cenário salvo.");
      store.scenarios = store.scenarios.filter(s => s.id !== sc.id);
      store.activeScenarioId = store.scenarios[0].id;
      ui.activeAi = null;
      markDirtyAndScheduleSave();
      render();
    });

    $("#qtpBtnCompare", root)?.addEventListener("click", openCompareModal);
    $("#qtpBtnSaveScn", root)?.addEventListener("click", () => persistStore(true));
    $("#qtpBtnExport", root)?.addEventListener("click", () => openExportModal(sim, years));

    // Aba Premissas
    root.querySelectorAll("[data-qtp-preset]").forEach(b => {
      b.onclick = () => {
        const pid = b.dataset.qtpPreset;
        sc.tmppPreset = pid;
        sc.tmpp = { ...Eng.CAREER_PRESETS[pid] };
        markDirtyAndScheduleSave();
        render();
      };
    });
    root.querySelectorAll("[data-qtp-tmpp]").forEach(inp => {
      inp.onchange = () => { sc.tmpp[inp.dataset.qtpTmpp] = Math.max(0, Number(inp.value) || 0); markDirtyAndScheduleSave(); render(); };
    });
    $("#qtpChkGroupTen", root)?.addEventListener("change", e => { sc.groupTenentes = e.target.checked; markDirtyAndScheduleSave(); render(); });
    $("#qtpChkExpCurve", root)?.addEventListener("change", e => { sc.showExperienceCurve = e.target.checked; markDirtyAndScheduleSave(); render(); });
    root.querySelectorAll("[data-qtp-pyrmode]").forEach(b => {
      b.onclick = () => { sc.pyramidMode = b.dataset.qtpPyrmode; markDirtyAndScheduleSave(); render(); };
    });
    root.querySelectorAll("[data-qtp-pyrval]").forEach(inp => {
      inp.onchange = () => {
        const k = inp.dataset.qtpPyrval;
        const val = Math.max(0, Number(inp.value) || 0);
        if (sc.pyramidMode === "ratio") sc.pyramidRatios[k] = val;
        else sc.pyramidPercents[k] = val;
        markDirtyAndScheduleSave();
        render();
      };
    });
    $("#qtpSbCriteria", root)?.addEventListener("change", e => { sc.secondBase.criteriaMode = e.target.value; markDirtyAndScheduleSave(); render(); });
    $("#qtpSbSplit", root)?.addEventListener("change", e => { sc.secondBase.splitScope = e.target.value; markDirtyAndScheduleSave(); render(); });
    $("#qtpSbPilotsVal", root)?.addEventListener("change", e => { sc.secondBase.pilotsThreshold = Math.max(1, Number(e.target.value) || 1); markDirtyAndScheduleSave(); render(); });
    $("#qtpSbPilotsScope", root)?.addEventListener("change", e => { sc.secondBase.pilotsScope = e.target.value; markDirtyAndScheduleSave(); render(); });
    $("#qtpSbAnvVal", root)?.addEventListener("change", e => { sc.secondBase.aircraftThreshold = Math.max(1, Number(e.target.value) || 1); markDirtyAndScheduleSave(); render(); });
    $("#qtpSbAnvScope", root)?.addEventListener("change", e => { sc.secondBase.aircraftScope = e.target.value; markDirtyAndScheduleSave(); render(); });

    $("#qtpDelayMinus", root)?.addEventListener("click", () => { sc.bipostoDelayYears = Math.max(0, (sc.bipostoDelayYears || 0) - 1); markDirtyAndScheduleSave(); render(); });
    $("#qtpDelayPlus", root)?.addEventListener("click", () => { sc.bipostoDelayYears = Math.min(15, (sc.bipostoDelayYears || 0) + 1); markDirtyAndScheduleSave(); render(); });
    $("#qtpDelayYears", root)?.addEventListener("change", e => { sc.bipostoDelayYears = Math.max(0, Math.round(Number(e.target.value) || 0)); markDirtyAndScheduleSave(); render(); });
    $("#qtpDelayMode", root)?.addEventListener("change", e => { sc.bipostoDelayMode = e.target.value; markDirtyAndScheduleSave(); render(); });
    $("#qtpBasePfoYear", root)?.addEventListener("change", e => { sc.basePfoYear = Math.max(2026, Math.round(Number(e.target.value) || 2030)); markDirtyAndScheduleSave(); render(); });
    $("#qtpMinHPil", root)?.addEventListener("change", e => { sc.minHoursPerPilot = Math.max(20, Number(e.target.value) || 90); markDirtyAndScheduleSave(); render(); });
    $("#qtpMaxHPil", root)?.addEventListener("change", e => { sc.idealMaxHoursPerPilot = Math.max(sc.minHoursPerPilot, Number(e.target.value) || 130); markDirtyAndScheduleSave(); render(); });
    $("#qtpRoundMode", root)?.addEventListener("change", e => { sc.roundingMode = e.target.value; markDirtyAndScheduleSave(); render(); });
    $("#qtpAttritionPct", root)?.addEventListener("change", e => { sc.attritionPct = Math.max(0, Math.min(50, Number(e.target.value) || 0)); markDirtyAndScheduleSave(); render(); });
    $("#qtpF39Stay", root)?.addEventListener("change", e => { sc.f39StandardStayYears = Math.max(1, Number(e.target.value) || 5); markDirtyAndScheduleSave(); render(); });
    $("#qtpF39MaxStay", root)?.addEventListener("change", e => { sc.f39MaxStayYears = Math.max(sc.f39StandardStayYears, Number(e.target.value) || 8); markDirtyAndScheduleSave(); render(); });
    $("#qtpMaxTurma", root)?.addEventListener("change", e => { sc.maxPerTurma = Math.max(1, Number(e.target.value) || 10); markDirtyAndScheduleSave(); render(); });
    $("#qtpA29Pipeline", root)?.addEventListener("change", e => { sc.a29PipelineYears = Math.max(3, Math.min(12, Math.round(Number(e.target.value)) || Eng.DEFAULT_A29_PIPELINE_YEARS)); markDirtyAndScheduleSave(); render(); });
    $("#qtpChkNoSkip", root)?.addEventListener("change", e => { sc.noSkipTurmas = e.target.checked; markDirtyAndScheduleSave(); render(); });
    $("#qtpChkEnforceLead", root)?.addEventListener("change", e => { sc.enforceLeadership = e.target.checked; markDirtyAndScheduleSave(); render(); });

    root.querySelectorAll("[data-qtp-fleet]").forEach(inp => {
      inp.onchange = () => {
        const [yr, field] = inp.dataset.qtpFleet.split(":");
        if (!sc.fleetByYear[yr]) sc.fleetByYear[yr] = {};
        sc.fleetByYear[yr][field] = inp.value === "" ? null : Math.max(0, Number(inp.value) || 0);
        markDirtyAndScheduleSave();
        render();
      };
    });

    // Aba F-5
    $("#qtpF5Stay", root)?.addEventListener("change", e => { sc.f5StandardStayYears = Math.max(1, Number(e.target.value) || 5); markDirtyAndScheduleSave(); render(); });
    $("#qtpF5MaxStay", root)?.addEventListener("change", e => { sc.f5MaxStayYears = Math.max(sc.f5StandardStayYears, Number(e.target.value) || 8); markDirtyAndScheduleSave(); render(); });
    $("#qtpChkIncludeNonOrg", root)?.addEventListener("change", e => { sc.includeNonOrganicF5 = e.target.checked; markDirtyAndScheduleSave(); render(); });
    $("#qtpBtnToggleF5Horizon", root)?.addEventListener("click", () => { ui.f5ExpandTo2040 = !ui.f5ExpandTo2040; render(); });
    $("#qtpBtnApplyAutoPfos", root)?.addEventListener("click", () => {
      sim.f5Yearly.forEach(r => {
        if (r.year >= 2027) sc.f5Annual[r.year].plannedPfos = r.suggestedPfos;
      });
      markDirtyAndScheduleSave();
      render();
      toast("Sugestão automática de PFOs aplicada ao planejamento do F-5.");
    });
    root.querySelectorAll("[data-qtp-f5ann]").forEach(inp => {
      inp.onchange = () => {
        const [yr, field] = inp.dataset.qtpF5ann.split(":");
        if (!sc.f5Annual[yr]) sc.f5Annual[yr] = {};
        sc.f5Annual[yr][field] = inp.value === "" ? null : Math.max(0, Number(inp.value) || 0);
        markDirtyAndScheduleSave();
        render();
      };
    });
    $("#qtpF5FilterUae", root)?.addEventListener("change", e => { ui.f5FilterUae = e.target.value; render(); });
    $("#qtpF5Search", root)?.addEventListener("input", e => { ui.f5Search = e.target.value; render(); });
    $("#qtpBtnAddSimPfos", root)?.addEventListener("click", () => openAddSimPfosModal(sc));
    $("#qtpBtnAddF5Pilot", root)?.addEventListener("click", () => {
      sc.f5Roster.push({
        id: `f5_man_${Date.now()}`,
        uae: "1° GAVCA",
        turmaAfa: 2019,
        tempoUae2026: 1,
        entryYear: 2026,
        fullName: "NOVO PILOTO F-5",
        warName: "NOVO F-5",
        isComandante: false,
        isOperacoes: false,
        isPfo: false,
        isNaoOrganico: false,
        prorrogacaoAnos: 0,
        expectedExitYear: null,
        rankShiftYears: 0,
        manualRankOverride: ""
      });
      markDirtyAndScheduleSave();
      render();
    });
    root.querySelectorAll("[data-qtp-f5row]").forEach(el => {
      el.onchange = () => {
        const [id, field] = el.dataset.qtpF5row.split(":");
        const p = sc.f5Roster.find(x => x.id === id);
        if (!p) return;
        p[field] = ["turmaAfa", "entryYear", "prorrogacaoAnos", "expectedExitYear"].includes(field)
          ? (el.value === "" ? null : Number(el.value))
          : el.value;
        markDirtyAndScheduleSave();
        render();
      };
    });
    root.querySelectorAll("[data-qtp-f5chk]").forEach(el => {
      el.onchange = () => {
        const [id, field] = el.dataset.qtpF5chk.split(":");
        const p = sc.f5Roster.find(x => x.id === id);
        if (!p) return;
        p[field] = el.checked;
        if ((field === "isComandante" || field === "isOperacoes") && el.checked) {
          p.isPfo = false;
          if (!p.expectedExitYear) p.expectedExitYear = 2028;
        }
        markDirtyAndScheduleSave();
        render();
      };
    });
    root.querySelectorAll("[data-qtp-f5del]").forEach(btn => {
      btn.onclick = () => {
        sc.f5Roster = sc.f5Roster.filter(x => x.id !== btn.dataset.qtpF5del);
        markDirtyAndScheduleSave();
        render();
      };
    });

    // Aba F-39
    $("#qtpBtnAddF39Base", root)?.addEventListener("click", () => {
      sc.f39BaseRoster.push({
        id: `f39_man_${Date.now()}`,
        warName: "NOVO GDA",
        turmaAfa: 2015,
        origin: "F-5",
        entryYear: 2026,
        expectedExitYear: 2026 + sc.f39StandardStayYears,
        isComandante: false,
        isOperacoes: false,
        isPfo: false,
        isNaoOrganico: false,
        priorF39Hours: 0,
        rankShiftYears: 0,
        manualRankOverride: ""
      });
      markDirtyAndScheduleSave();
      render();
    });
    $("#qtpBtnBatchF39Base", root)?.addEventListener("click", async () => {
      const res = await (window.myplanPromptDialog?.({ title: "Adicionar em Lote (1º GDA)", label: "Turma AFA", value: "2016", secondLabel: "Quantidade", secondValue: "2" }) || Promise.resolve(null));
      if (!res) return;
      const turma = parseInt(typeof res === "object" ? res.value : res, 10) || 2016;
      const qty = Math.max(1, Math.min(20, parseInt(typeof res === "object" ? res.secondValue : 2, 10) || 1));
      for (let i = 0; i < qty; i++) {
        sc.f39BaseRoster.push({
          id: `f39_bat_${Date.now()}_${i}`,
          warName: `GDA T${String(turma).slice(-2)}-${i + 1}`,
          turmaAfa: turma,
          origin: "F-5",
          entryYear: 2026,
          expectedExitYear: 2026 + sc.f39StandardStayYears,
          isComandante: false,
          isOperacoes: false,
          isPfo: false,
          isNaoOrganico: false,
          priorF39Hours: 0,
          rankShiftYears: 0,
          manualRankOverride: ""
        });
      }
      markDirtyAndScheduleSave();
      render();
    });
    root.querySelectorAll("[data-qtp-f39row]").forEach(el => {
      el.onchange = () => {
        const [id, field] = el.dataset.qtpF39row.split(":");
        const p = sc.f39BaseRoster.find(x => x.id === id);
        if (!p) return;
        p[field] = ["turmaAfa", "entryYear", "expectedExitYear", "priorF39Hours"].includes(field)
          ? Number(el.value || 0)
          : el.value;
        markDirtyAndScheduleSave();
        render();
      };
    });
    root.querySelectorAll("[data-qtp-f39chk]").forEach(el => {
      el.onchange = () => {
        const [id, field] = el.dataset.qtpF39chk.split(":");
        const p = sc.f39BaseRoster.find(x => x.id === id);
        if (!p) return;
        p[field] = el.checked;
        markDirtyAndScheduleSave();
        render();
      };
    });
    root.querySelectorAll("[data-qtp-f39del]").forEach(btn => {
      btn.onclick = () => {
        sc.f39BaseRoster = sc.f39BaseRoster.filter(x => x.id !== btn.dataset.qtpF39del);
        markDirtyAndScheduleSave();
        render();
      };
    });

    $("#qtpBtnSuggestIntakes", root)?.addEventListener("click", () => {
      sc.f39Intakes = Eng.generateSuggestedIntakes(sc);
      markDirtyAndScheduleSave();
      render();
      toast("Sugestão automática de escalonamento F-39 gerada (sem pular turmas).");
    });
    root.querySelectorAll("[data-qtp-add-intake]").forEach(btn => {
      btn.onclick = () => {
        const yr = Number(btn.dataset.qtpAddIntake);
        const defOrigin = yr < sim.effectivePfoYear ? "F-5" : "A-29";
        sc.f39Intakes.push({
          id: `in_${yr}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          year: yr,
          origin: defOrigin,
          turmaAfa: defOrigin === "A-29" ? Eng.getIdealA29Turma(yr, sc) : yr - 9,
          count: 2,
          allowPreBiposto: false
        });
        markDirtyAndScheduleSave();
        render();
      };
    });
    root.querySelectorAll("[data-qtp-in]").forEach(el => {
      el.onchange = () => {
        const [id, field] = el.dataset.qtpIn.split(":");
        const blk = sc.f39Intakes.find(x => x.id === id);
        if (!blk) return;
        blk[field] = (field === "turmaAfa" || field === "count") ? Math.max(0, Number(el.value) || 0) : el.value;
        markDirtyAndScheduleSave();
        render();
      };
    });
    root.querySelectorAll("[data-qtp-in-chk]").forEach(el => {
      el.onchange = () => {
        const [id, field] = el.dataset.qtpInChk.split(":");
        const blk = sc.f39Intakes.find(x => x.id === id);
        if (!blk) return;
        blk[field] = el.checked;
        markDirtyAndScheduleSave();
        render();
      };
    });
    root.querySelectorAll("[data-qtp-del-in]").forEach(btn => {
      btn.onclick = () => {
        sc.f39Intakes = sc.f39Intakes.filter(x => x.id !== btn.dataset.qtpDelIn);
        markDirtyAndScheduleSave();
        render();
      };
    });

    // Aba Dashboard
    root.querySelectorAll("[data-qtp-horizon]").forEach(b => {
      b.onclick = () => { ui.horizonEnd = Number(b.dataset.qtpHorizon) || 2040; render(); };
    });
    root.querySelectorAll("[data-qtp-rmode]").forEach(b => {
      b.onclick = () => { ui.rankChartMode = b.dataset.qtpRmode; render(); };
    });
    $("#qtpChkTargetLine", root)?.addEventListener("change", e => { ui.showTargetLine = e.target.checked; render(); });
    root.querySelectorAll("[data-qtp-f5cmode]").forEach(b => {
      b.onclick = () => { ui.f5ChartMode = b.dataset.qtpF5cmode; render(); };
    });
    root.querySelectorAll("[data-qtp-f5ann-inline]").forEach(inp => {
      inp.onchange = () => {
        const yr = inp.dataset.qtpF5annInline;
        if (!sc.f5Annual[yr]) sc.f5Annual[yr] = {};
        sc.f5Annual[yr].plannedPfos = inp.value === "" ? null : Math.max(0, Number(inp.value) || 0);
        markDirtyAndScheduleSave();
        render();
      };
    });
  }

  async function mountAndRender() {
    if (!isAuthorized()) return;
    if (!store.loaded) await loadStoreFromServer();
    render();
  }

  restoreCachedDefaults();
  window.MyPlanQtF39 = {
    mountAndRender,
    render,
    isAuthorized,
    getScenariosForReport,
    getStore: () => store
  };
})();
