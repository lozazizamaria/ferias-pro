/* ============================================================================
   My Plan — Interface Executiva 5 Abas: Planejamento QT F-39 & F-5 (v86)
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
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'
  };

  function ico(name, sz = 15) {
    const inner = ICON_SVG[name] || ICON_SVG.gauge;
    return `<svg class="mp-ico" viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  }

  const RANK_HEX = {
    "2T": "#64748B",
    "1T": "#0EA5E9",
    "TEN": "#0284C7",
    "CP": "#2563EB",
    "MJ": "#1D4ED8",
    "TC": "#334155",
    "CL": "#7C3AED"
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
    activeSubTab: "premises", // premises | f5 | f39 | dashboard | base2
    horizonEnd: 2040,         // 2035 | 2036 | 2040
    rankChartMode: "stacked", // stacked | grouped
    showTargetLine: true,
    f5ChartMode: "role",      // role | rank | unit
    f5ExpandTo2040: false,
    f5FilterUae: "all",
    f5Search: "",
    saveTimer: null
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

  /* ---------- Persistência (Servidor Super Admin + Fallback Local) ---------- */
  async function loadStoreFromServer() {
    const Eng = getEng();
    if (!Eng || store.loading) return;
    store.loading = true;
    try {
      const res = await fetch("/api/admin/qt-planning", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        const payload = data?.qtPlanningF39;
        if (payload && Array.isArray(payload.scenarios) && payload.scenarios.length) {
          store.scenarios = payload.scenarios.map(s => Eng.createDefaultScenario(s.name, s));
          store.activeScenarioId = payload.activeScenarioId || store.scenarios[0].id;
          store.loaded = true;
          return;
        }
      }
    } catch {}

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
  function renderSvgRankChart(sim, years) {
    const Eng = getEng();
    const rows = sim.f39Yearly.filter(r => years.includes(r.year));
    const activeRanks = Eng.filterNonZeroRanks(rows, sim.groupTenentes);
    const W = 940, H = 330, padL = 44, padR = 20, padT = 36, padB = 38;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxY = Math.max(10, ...rows.map(r => Math.max(r.totalPilots, ui.showTargetLine ? r.fleet.qtMaxSupported : 0)));
    const niceMax = Math.ceil(maxY / 10) * 10;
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
      const tipHtml = `<strong>${r.year} · Total: ${r.totalPilots} pil</strong><br>`
        + `Postos: ${activeRanks.map(rk => `${Eng.RANK_LABELS[rk] || rk}: ${r.byRank[rk] || 0}`).join(" | ")}<br>`
        + `CMT: ${r.roles.cmt} · OP: ${r.roles.op} · PFO: ${r.roles.pfo}<br>`
        + `ANV: ${r.fleet.totalAnv} (${r.fleet.mono}M+${r.fleet.bi}B) · ${r.realHoursPerPilot}h/pil`;

      if (ui.rankChartMode === "grouped") {
        const subCount = Math.max(1, activeRanks.length);
        const bw = Math.max(6, Math.min(18, (slotW * 0.72) / subCount));
        const startX = xCenter - (bw * subCount) / 2;
        activeRanks.forEach((rk, ri) => {
          const val = r.byRank[rk] || 0;
          if (val <= 0) return;
          const bh = (val / niceMax) * plotH;
          const bx = startX + ri * bw;
          const by = padT + plotH - bh;
          barsSvg += `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${(bw - 1).toFixed(1)}" height="${bh.toFixed(1)}" rx="2" fill="${RANK_HEX[rk] || "#2563EB"}" data-qtp-tip="${esc(tipHtml)}"/>`;
          barsSvg += `<text x="${(bx + bw / 2).toFixed(1)}" y="${(by - 3).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="700" fill="currentColor">${val}</text>`;
        });
      } else {
        const bw = Math.min(34, slotW * 0.58);
        const bx = xCenter - bw / 2;
        let acc = 0;
        activeRanks.forEach(rk => {
          const val = r.byRank[rk] || 0;
          if (val <= 0) return;
          const bh = (val / niceMax) * plotH;
          const by = padT + plotH - acc - bh;
          barsSvg += `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="${RANK_HEX[rk] || "#2563EB"}" data-qtp-tip="${esc(tipHtml)}"/>`;
          if (bh >= 14) {
            barsSvg += `<text x="${xCenter.toFixed(1)}" y="${(by + bh / 2 + 3).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="#ffffff" pointer-events="none">${val}</text>`;
          }
          acc += bh;
        });
        const leadMark = (r.roles.cmt || r.roles.op) ? ` (${r.roles.cmt}C/${r.roles.op}O)` : "";
        barsSvg += `<text x="${xCenter.toFixed(1)}" y="${(padT + plotH - acc - 6).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="800" fill="currentColor">${r.totalPilots}</text>`;
        if (leadMark && rows.length <= 12) {
          barsSvg += `<title>${r.year}${leadMark}</title>`;
        }
      }
      barsSvg += `<text x="${xCenter.toFixed(1)}" y="${padT + plotH + 18}" text-anchor="middle" font-size="11" font-weight="600" fill="currentColor">${r.year}</text>`;
    });

    let lineSvg = "";
    if (ui.showTargetLine) {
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

    // Marcadores verticais (Início A-29 e 2ª Base)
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

    const legendHtml = `
      <div class="qtp-legend">
        ${activeRanks.map(rk => `<span class="qtp-legend-item"><span class="qtp-legend-dot" style="background:${RANK_HEX[rk] || "#2563EB"}"></span>${esc(Eng.RANK_LABELS[rk] || rk)}</span>`).join("")}
        ${ui.showTargetLine ? `<span class="qtp-legend-item"><span class="qtp-legend-dot" style="background:#F59E0B"></span>Capacidade Logística (QT Máx)</span>` : ""}
      </div>
    `;

    return `${legendHtml}<div class="qtp-chart-wrap"><svg class="qtp-chart-svg" viewBox="0 0 ${W} ${H}">${gridSvg}${barsSvg}${lineSvg}${markersSvg}</svg></div>`;
  }

  function renderSvgOriginChart(sim, years) {
    const rows = sim.f39Yearly.filter(r => years.includes(r.year));
    const W = 940, H = 300, padL = 44, padR = 20, padT = 32, padB = 38;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxY = Math.max(10, ...rows.map(r => r.totalPilots));
    const niceMax = Math.ceil(maxY / 10) * 10;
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
      const vF5 = r.byOrigin["F-5"] || 0;
      const vA29 = r.byOrigin["A-29"] || 0;
      const hF5 = (vF5 / niceMax) * plotH;
      const hA29 = (vA29 / niceMax) * plotH;
      const turmasStr = r.intakeTurmas.map(it => `${it.count}× ${it.origin} T${it.turmaAfa}`).join("<br>");
      const tip = `<strong>${r.year} · Total: ${r.totalPilots} pil</strong><br>Efetivo F-5: ${vF5} · Efetivo A-29: ${vA29}<br>Ingressos no ano: +${r.intakeF5} F-5 / +${r.intakeA29} A-29${turmasStr ? `<br>${turmasStr}` : ""}`;

      if (vF5 > 0) {
        barsSvg += `<rect x="${bx}" y="${padT + plotH - hF5}" width="${bw}" height="${hF5}" fill="#2563EB" data-qtp-tip="${esc(tip)}"/>`;
        if (hF5 >= 14) barsSvg += `<text x="${cx}" y="${padT + plotH - hF5 / 2 + 3}" text-anchor="middle" font-size="10" font-weight="700" fill="#fff" pointer-events="none">${vF5}</text>`;
      }
      if (vA29 > 0) {
        barsSvg += `<rect x="${bx}" y="${padT + plotH - hF5 - hA29}" width="${bw}" height="${hA29}" fill="#0D9488" data-qtp-tip="${esc(tip)}"/>`;
        if (hA29 >= 14) barsSvg += `<text x="${cx}" y="${padT + plotH - hF5 - hA29 / 2 + 3}" text-anchor="middle" font-size="10" font-weight="700" fill="#fff" pointer-events="none">${vA29}</text>`;
      }
      const inLbl = (r.intakeF5 || r.intakeA29) ? `+${r.intakeF5}/${r.intakeA29}` : "";
      barsSvg += `<text x="${cx}" y="${padT + plotH - hF5 - hA29 - 6}" text-anchor="middle" font-size="10" font-weight="700" fill="currentColor">${r.totalPilots}${inLbl ? ` (${inLbl})` : ""}</text>`;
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
      <div class="qtp-legend">
        <span class="qtp-legend-item"><span class="qtp-legend-dot" style="background:#2563EB"></span>Origem F-5</span>
        <span class="qtp-legend-item"><span class="qtp-legend-dot" style="background:#0D9488"></span>Origem A-29</span>
        <span class="qtp-badge info">Marco Efetivo A-29: ${a29Yr}</span>
      </div>
      <div class="qtp-chart-wrap"><svg class="qtp-chart-svg" viewBox="0 0 ${W} ${H}">${gridSvg}${barsSvg}${mk}</svg></div>
    `;
  }

  function renderSvgF5ImpactChart(sim, years) {
    const Eng = getEng();
    const rows = sim.f5Yearly.filter(r => years.includes(r.year));
    const W = 940, H = 315, padL = 44, padR = 20, padT = 32, padB = 38;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxY = Math.max(10, ...rows.map(r => Math.max(r.activeCount, r.qtTarget, r.drainedToF39 + r.naturalExits, r.suggestedPfos)));
    const niceMax = Math.ceil(maxY / 5) * 5;
    const slotW = plotW / Math.max(1, rows.length);

    let gridSvg = "";
    for (let i = 0; i <= 5; i++) {
      const v = Math.round((niceMax * i) / 5);
      const y = padT + plotH - (plotH * i) / 5;
      gridSvg += `<line x1="${padL}" y1="${y}" x2="${padL + plotW}" y2="${y}" stroke="currentColor" stroke-opacity="0.1"/>`;
      gridSvg += `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="currentColor" opacity="0.65">${v}</text>`;
    }

    let stacks = [];
    if (ui.f5ChartMode === "unit") {
      stacks = [
        { key: "1° GAVCA", label: "1° GAVCA", color: "#2563EB", get: r => r.byUnit["1° GAVCA"] || 0 },
        { key: "1°/14° GAV", label: "1°/14° GAV", color: "#0EA5E9", get: r => r.byUnit["1°/14° GAV"] || 0 }
      ];
    } else if (ui.f5ChartMode === "rank") {
      const activeF5Ranks = Eng.filterNonZeroRanks(rows, sim.groupTenentes);
      stacks = activeF5Ranks.map(rk => ({
        key: rk,
        label: Eng.RANK_LABELS[rk] || rk,
        color: RANK_HEX[rk] || "#2563EB",
        get: r => r.byRank[rk] || 0
      }));
    } else {
      stacks = [
        { key: "operational", label: "Operacionais", color: "#2563EB", get: r => r.byRole.operational },
        { key: "pfo", label: "PFOs (1º ano)", color: "#F59E0B", get: r => r.byRole.pfo },
        { key: "op", label: "Operações", color: "#0EA5E9", get: r => r.byRole.op },
        { key: "cmt", label: "Comandantes", color: "#7C3AED", get: r => r.byRole.cmt }
      ];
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
      stacks.forEach(st => {
        const val = st.get(r);
        if (val <= 0) return;
        const bh = (val / niceMax) * plotH;
        const by = padT + plotH - acc - bh;
        barsSvg += `<rect x="${bxMain.toFixed(1)}" y="${by.toFixed(1)}" width="${bwMain.toFixed(1)}" height="${bh.toFixed(1)}" fill="${st.color}" data-qtp-tip="${esc(tip)}"/>`;
        acc += bh;
      });
      barsSvg += `<text x="${(bxMain + bwMain / 2).toFixed(1)}" y="${(padT + plotH - acc - 5).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="800" fill="currentColor">${r.activeCount}</text>`;

      // Barra paralela: Drenados F-39 (vermelho) + Saída Natural (cinza)
      const hNat = (r.naturalExits / niceMax) * plotH;
      const hDrn = (r.drainedToF39 / niceMax) * plotH;
      const bxExit = cx + 1;
      if (hNat > 0) barsSvg += `<rect x="${bxExit}" y="${padT + plotH - hNat}" width="${bwSub}" height="${hNat}" fill="#64748B" data-qtp-tip="${esc(tip)}"/>`;
      if (hDrn > 0) barsSvg += `<rect x="${bxExit}" y="${padT + plotH - hNat - hDrn}" width="${bwSub}" height="${hDrn}" fill="#EF4444" data-qtp-tip="${esc(tip)}"/>`;

      // Barra PFOs Sugeridos
      const hSug = (r.suggestedPfos / niceMax) * plotH;
      const bxPfo = bxExit + bwSub + 2;
      if (hSug > 0) {
        barsSvg += `<rect x="${bxPfo}" y="${padT + plotH - hSug}" width="${bwSub}" height="${hSug}" fill="#F59E0B" opacity="0.88" data-qtp-tip="${esc(tip)}"/>`;
      }

      barsSvg += `<text x="${cx}" y="${padT + plotH + 18}" text-anchor="middle" font-size="11" font-weight="600" fill="currentColor">${r.year}</text>`;
    });

    const targetPts = rows.map((r, idx) => {
      const cx = padL + idx * slotW + slotW / 2;
      const cy = padT + plotH - (r.qtTarget / niceMax) * plotH;
      return `${cx.toFixed(1)},${cy.toFixed(1)}`;
    }).join(" ");
    const lineSvg = `<polyline fill="none" stroke="#10B981" stroke-width="2.5" points="${targetPts}"/>`;

    const legend = `
      <div class="qtp-legend">
        ${stacks.map(s => `<span class="qtp-legend-item"><span class="qtp-legend-dot" style="background:${s.color}"></span>${esc(s.label)}</span>`).join("")}
        <span class="qtp-legend-item"><span class="qtp-legend-dot" style="background:#64748B"></span>Saída Natural (5º ano)</span>
        <span class="qtp-legend-item"><span class="qtp-legend-dot" style="background:#EF4444"></span>Drenado p/ F-39</span>
        <span class="qtp-legend-item"><span class="qtp-legend-dot" style="background:#F59E0B"></span>PFOs Sugeridos</span>
        <span class="qtp-legend-item"><span class="qtp-legend-dot" style="background:#10B981"></span>QT Alvo F-5</span>
      </div>
    `;

    return `${legend}<div class="qtp-chart-wrap"><svg class="qtp-chart-svg" viewBox="0 0 ${W} ${H}">${gridSvg}${barsSvg}${lineSvg}</svg></div>`;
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
      { id: "premises", label: "Premissas", icon: "sliders" },
      { id: "f5", label: "Pilotos de F-5", icon: "users" },
      { id: "f39", label: "Espelho F-39 & Escalonamento", icon: "layers" },
      { id: "dashboard", label: "Dashboard & Cronograma", icon: "chart" },
      { id: "base2", label: "2ª Base de F-39", icon: "building" }
    ];

    const topBarHtml = `
      <header class="qtp-topbar">
        <div class="qtp-topbar-row">
          <div class="qtp-brand">
            <span class="qtp-brand-ico">${ico("gauge", 19)}</span>
            <div>
              <h2>Planejamento Estratégico QT F-39 &amp; F-5</h2>
              <p>Motor único de evolução QOAv · Acoplamento F-5 ↔ F-39 · Exclusivo Super Admin</p>
            </div>
          </div>
          <div class="qtp-scenario-bar">
            <select id="qtpScenarioSelect" class="qtp-scenario-select" aria-label="Selecionar cenário salvo">
              ${store.scenarios.map(s => `<option value="${esc(s.id)}"${s.id === sc.id ? " selected" : ""}>${esc(s.name)}</option>`).join("")}
            </select>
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

    let bodyHtml = "";
    if (ui.activeSubTab === "premises") bodyHtml = renderTabPremises(sc, sim);
    else if (ui.activeSubTab === "f5") bodyHtml = renderTabF5(sc, sim);
    else if (ui.activeSubTab === "f39") bodyHtml = renderTabF39(sc, sim);
    else if (ui.activeSubTab === "dashboard") bodyHtml = renderTabDashboard(sc, sim, years);
    else if (ui.activeSubTab === "base2") bodyHtml = renderTabSecondBase(sc, sim);

    root.innerHTML = `<div class="qtp-shell">${topBarHtml}${bodyHtml}</div>`;
    bindEvents(sc, sim, years);
    bindChartTooltips(root);
  }

  /* ---------- Aba 1: Premissas ---------- */
  function renderTabPremises(sc, sim) {
    const Eng = getEng();
    const m = Eng.getCareerMilestones(sc.tmpp);
    const targets = sim.pyramidTargets;

    return `
      <div class="qtp-grid-2">
        <div class="qtp-card">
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
          <div class="qtp-card">
            <div class="qtp-card-head">
              <h3>${ico("layers", 16)} Meta de Distribuição Hierárquica F-39</h3>
              <div class="qtp-seg">
                <button type="button" class="${sc.pyramidMode === "percent" ? "active" : ""}" data-qtp-pyrmode="percent">Porcentagem (%)</button>
                <button type="button" class="${sc.pyramidMode === "ratio" ? "active" : ""}" data-qtp-pyrmode="ratio">Proporção Direta</button>
              </div>
            </div>
            <div class="qtp-grid-3">
              ${(sc.groupTenentes ? ["TEN", "CP", "MJ", "TC", "CL"] : ["2T", "1T", "CP", "MJ", "TC", "CL"]).map(rk => {
                const rawVal = sc.pyramidMode === "ratio" ? (sc.pyramidRatios?.[rk] ?? 0) : (sc.pyramidPercents?.[rk] ?? 0);
                return `
                  <label class="qtp-field">
                    <span>${esc(Eng.RANK_LABELS[rk] || rk)} (${targets[rk] || 0}%)</span>
                    <input type="number" min="0" step="${sc.pyramidMode === "ratio" ? "0.5" : "1"}" class="qtp-input" data-qtp-pyrval="${rk}" value="${rawVal}">
                  </label>
                `;
              }).join("")}
            </div>
          </div>

          <div class="qtp-card">
            <div class="qtp-card-head">
              <h3>${ico("building", 16)} Parâmetros Flexíveis da 2ª Base de F-39</h3>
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
                  <span>Meta de Pilotos</span>
                  <div style="display:flex;gap:6px">
                    <input type="number" min="1" class="qtp-input" id="qtpSbPilotsVal" value="${sc.secondBase.pilotsThreshold}">
                    <select class="qtp-select" id="qtpSbPilotsScope">
                      <option value="per_base"${sc.secondBase.pilotsScope === "per_base" ? " selected" : ""}>Mín. por Base (×2)</option>
                      <option value="total"${sc.secondBase.pilotsScope === "total" ? " selected" : ""}>Total no Projeto</option>
                    </select>
                  </div>
                </label>
              ` : ""}
              ${sc.secondBase.criteriaMode !== "pilots" ? `
                <label class="qtp-field">
                  <span>Meta de Aeronaves (ANV)</span>
                  <div style="display:flex;gap:6px">
                    <input type="number" min="1" class="qtp-input" id="qtpSbAnvVal" value="${sc.secondBase.aircraftThreshold}">
                    <select class="qtp-select" id="qtpSbAnvScope">
                      <option value="per_base"${sc.secondBase.aircraftScope === "per_base" ? " selected" : ""}>Mín. por Base (×2)</option>
                      <option value="total"${sc.secondBase.aircraftScope === "total" ? " selected" : ""}>Total no Projeto</option>
                    </select>
                  </div>
                </label>
              ` : ""}
            </div>
          </div>
        </div>
      </div>

      <div class="qtp-card">
        <div class="qtp-card-head">
          <h3>${ico("chart", 16)} Frota F-39, Logística &amp; Atraso do Biposto (2026–2040)</h3>
          <span class="qtp-badge info">Início Efetivo PFO / A-29: ${sim.effectivePfoYear}</span>
        </div>
        <div class="qtp-grid-3">
          <div class="qtp-field">
            <span>Atraso do Biposto (anos)</span>
            <div class="qtp-stepper">
              <button type="button" class="btn ghost small" id="qtpDelayMinus">-</button>
              <input type="number" min="0" max="15" class="qtp-input" id="qtpDelayYears" value="${sc.bipostoDelayYears}">
              <button type="button" class="btn ghost small" id="qtpDelayPlus">+</button>
            </div>
          </div>
          <label class="qtp-field">
            <span>Impacto do Atraso do Biposto</span>
            <select class="qtp-select" id="qtpDelayMode">
              <option value="full"${sc.bipostoDelayMode === "full" ? " selected" : ""}>Impacto Completo (Frota + A-29)</option>
              <option value="origin_only"${sc.bipostoDelayMode === "origin_only" ? " selected" : ""}>Isolar Origem (Manter Frota Fixa)</option>
            </select>
          </label>
          <label class="qtp-field">
            <span>Ano Base Início PFO / A-29</span>
            <input type="number" min="2026" max="2040" class="qtp-input" id="qtpBasePfoYear" value="${sc.basePfoYear}">
          </label>
          <label class="qtp-field">
            <span>Esforço Mínimo / Teto por Piloto (h/ano)</span>
            <div style="display:flex;gap:6px">
              <input type="number" min="30" max="300" class="qtp-input" id="qtpMinHPil" value="${sc.minHoursPerPilot}">
              <input type="number" min="40" max="400" class="qtp-input" id="qtpMaxHPil" value="${sc.idealMaxHoursPerPilot}">
            </div>
          </label>
          <label class="qtp-field">
            <span>Arredondamento QT / Atrito (%)</span>
            <div style="display:flex;gap:6px">
              <select class="qtp-select" id="qtpRoundMode">
                <option value="floor"${sc.roundingMode === "floor" ? " selected" : ""}>floor (piso)</option>
                <option value="round"${sc.roundingMode === "round" ? " selected" : ""}>round</option>
                <option value="ceil"${sc.roundingMode === "ceil" ? " selected" : ""}>ceil</option>
              </select>
              <input type="number" min="0" max="50" step="1" class="qtp-input" id="qtpAttritionPct" value="${sc.attritionPct}" title="Fator de atrito eventual (%)">
            </div>
          </label>
          <label class="qtp-field">
            <span>Perm. F-39 (anos) / Máx. por Turma AFA</span>
            <div style="display:flex;gap:6px">
              <input type="number" min="1" max="15" class="qtp-input" id="qtpF39Stay" value="${sc.f39StandardStayYears}">
              <input type="number" min="1" max="25" class="qtp-input" id="qtpMaxTurma" value="${sc.maxPerTurma}">
            </div>
          </label>
        </div>
        <label class="qtp-toggle-row"><input type="checkbox" id="qtpChkNoSkip" ${sc.noSkipTurmas ? "checked" : ""}> Alertar automaticamente caso alguma Turma AFA seja pulada (não pular turmas)</label>

        <div class="qtp-table-wrap">
          <table class="qtp-table">
            <thead>
              <tr>
                <th>Ano</th><th>Mono</th><th>Bi (Base)</th><th>Bi (Efet.)</th><th>Total ANV</th><th>ANV Manual</th><th>h/Anv</th><th>Horas Totais</th><th>QT Suportado (Mín–Máx)</th>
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
                    <td><input type="number" min="0" placeholder="Auto" class="qtp-input-sm" data-qtp-fleet="${y}:totalManual" value="${raw.totalManual ?? ""}"></td>
                    <td><input type="number" min="0" class="qtp-input-sm" data-qtp-fleet="${y}:hoursPerAnv" value="${raw.hoursPerAnv ?? 150}"></td>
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

    return `
      <div class="qtp-card">
        <div class="qtp-card-head">
          <h3>${ico("sliders", 16)} Bloco A — Parâmetros e Planejamento Anual do F-5</h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <button type="button" class="btn ghost small" id="qtpBtnApplyAutoPfos">${ico("sparkles", 14)} Aplicar sugestão automática</button>
            <button type="button" class="btn ghost small" id="qtpBtnToggleF5Horizon">${ui.f5ExpandTo2040 ? "Recolher p/ 2035" : "Expandir até 2040"}</button>
          </div>
        </div>
        <div class="qtp-grid-2">
          <label class="qtp-field">
            <span>Permanência Padrão no F-5 (anos — 5º ano é o último ativo)</span>
            <input type="number" min="1" max="12" class="qtp-input" id="qtpF5Stay" value="${sc.f5StandardStayYears}">
          </label>
          <div class="qtp-field" style="align-self:end">
            <label class="qtp-toggle-row"><input type="checkbox" id="qtpChkIncludeNonOrg" ${sc.includeNonOrganicF5 ? "checked" : ""}> Incluir Pilotos "Não Orgânicos" no efetivo elegível para drenagem ao F-39</label>
          </div>
        </div>
        <div class="qtp-table-wrap">
          <table class="qtp-table">
            <thead>
              <tr>
                <th>Ano</th><th>Esforço Desejado (h)</th><th>h/Piloto Desejada</th><th>QT Alvo F-5</th><th>Efetivo Ativo</th><th>Saídas Naturais</th><th>Drenados p/ F-39</th><th>PFOs Sugeridos</th><th>PFOs Planejados (Manual)</th>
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

      <div class="qtp-card">
        <div class="qtp-card-head">
          <h3>${ico("users", 16)} Bloco B — Relação Nominal F-5 (${sim.f5RosterResolved.length} registros) &amp; PFOs Simulados</h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <select class="qtp-select" id="qtpF5FilterUae" style="width:auto">
              <option value="all"${ui.f5FilterUae === "all" ? " selected" : ""}>Todas UAEs</option>
              <option value="1° GAVCA"${ui.f5FilterUae === "1° GAVCA" ? " selected" : ""}>1° GAVCA</option>
              <option value="1°/14° GAV"${ui.f5FilterUae === "1°/14° GAV" ? " selected" : ""}>1°/14° GAV</option>
            </select>
            <input type="search" class="qtp-input" id="qtpF5Search" style="width:190px" placeholder="Filtrar nome ou turma..." value="${esc(ui.f5Search)}">
            <button type="button" class="btn ghost small" id="qtpBtnAddF5Pilot">${ico("plus", 14)} Piloto Nominal</button>
            <button type="button" class="btn primary small" id="qtpBtnAddSimPfos">${ico("plus", 14)} Adicionar PFOs Simulados (1 por linha)</button>
          </div>
        </div>
        <div class="qtp-table-wrap" style="max-height:520px;overflow-y:auto">
          <table class="qtp-table">
            <thead>
              <tr>
                <th>UAE</th><th>Nome de Guerra</th><th>Nome Completo</th><th>Turma AFA</th><th>Posto 2026</th><th>Entrada</th><th>Prorrog. (+a)</th><th>CMT</th><th>OP</th><th>PFO</th><th>Não Org.</th><th>Saída / Destino</th><th></th>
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
                  <td style="text-align:center"><input type="checkbox" data-qtp-f5chk="${esc(p.id)}:isComandante" ${p.isComandante ? "checked" : ""} ${p.isVirtualPfo ? "disabled" : ""}></td>
                  <td style="text-align:center"><input type="checkbox" data-qtp-f5chk="${esc(p.id)}:isOperacoes" ${p.isOperacoes ? "checked" : ""} ${p.isVirtualPfo ? "disabled" : ""}></td>
                  <td style="text-align:center"><input type="checkbox" data-qtp-f5chk="${esc(p.id)}:isPfo" ${p.isPfo ? "checked" : ""} ${p.isVirtualPfo ? "disabled" : ""}></td>
                  <td style="text-align:center"><input type="checkbox" data-qtp-f5chk="${esc(p.id)}:isNaoOrganico" ${p.isNaoOrganico ? "checked" : ""} ${p.isVirtualPfo ? "disabled" : ""}></td>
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
    const alertsHtml = [...sim.bottlenecks, ...sim.warnings].length
      ? `<div class="qtp-alert-list">
          ${sim.bottlenecks.map(b => `<div class="qtp-alert danger">${ico("alert", 16)}<span>${esc(b.message)}</span></div>`).join("")}
          ${sim.warnings.map(w => `<div class="qtp-alert warn">${ico("alert", 16)}<span>${esc(w.message)}</span></div>`).join("")}
        </div>`
      : `<div class="qtp-alert info">${ico("gauge", 16)}<span>Escalonamento F-39 100% compatível com o saldo orgânico do F-5 e com o início efetivo do Biposto (${sim.effectivePfoYear}).</span></div>`;

    return `
      ${alertsHtml}
      <div class="qtp-card">
        <div class="qtp-card-head">
          <h3>${ico("users", 16)} Espelho Atual do 1º GDA (Ano Base 2026 — ${sim.f39BaseResolved.length} pilotos)</h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn ghost small" id="qtpBtnAddF39Base">${ico("plus", 14)} Adicionar Piloto 1º GDA</button>
            <button type="button" class="btn ghost small" id="qtpBtnBatchF39Base">${ico("plus", 14)} Adicionar em Lote</button>
          </div>
        </div>
        <div class="qtp-table-wrap" style="max-height:360px;overflow-y:auto">
          <table class="qtp-table">
            <thead>
              <tr><th>Identificação</th><th>Turma AFA</th><th>Posto 2026</th><th>Origem</th><th>Entrada</th><th>Saída Prev.</th><th>Horas Ant.</th><th>CMT</th><th>OP</th><th>PFO</th><th>Não Org.</th><th></th></tr>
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
                    <select class="qtp-select" style="width:82px;padding:4px 6px" data-qtp-f39row="${esc(p.id)}:origin">
                      <option value="F-5"${p.origin === "F-5" ? " selected" : ""}>F-5</option>
                      <option value="A-29"${p.origin === "A-29" ? " selected" : ""}>A-29</option>
                    </select>
                  </td>
                  <td><input type="number" min="2015" max="2035" class="qtp-input-sm" data-qtp-f39row="${esc(p.id)}:entryYear" value="${p.entryYear}"></td>
                  <td><input type="number" min="2026" max="2045" class="qtp-input-sm" data-qtp-f39row="${esc(p.id)}:expectedExitYear" value="${p.expectedExitYear || (p.entryYear + sc.f39StandardStayYears)}"></td>
                  <td><input type="number" min="0" step="10" class="qtp-input-sm" data-qtp-f39row="${esc(p.id)}:priorF39Hours" value="${p.priorF39Hours || 0}"></td>
                  <td style="text-align:center"><input type="checkbox" data-qtp-f39chk="${esc(p.id)}:isComandante" ${p.isComandante ? "checked" : ""}></td>
                  <td style="text-align:center"><input type="checkbox" data-qtp-f39chk="${esc(p.id)}:isOperacoes" ${p.isOperacoes ? "checked" : ""}></td>
                  <td style="text-align:center"><input type="checkbox" data-qtp-f39chk="${esc(p.id)}:isPfo" ${p.isPfo ? "checked" : ""}></td>
                  <td style="text-align:center"><input type="checkbox" data-qtp-f39chk="${esc(p.id)}:isNaoOrganico" ${p.isNaoOrganico ? "checked" : ""}></td>
                  <td><button type="button" class="btn ghost small" data-qtp-f39del="${esc(p.id)}">${ico("trash", 13)}</button></td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>

      <div class="qtp-card">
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
            return `
              <div class="qtp-intake-year">
                <div class="qtp-card-head">
                  <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                    <strong>${y}</strong>
                    <span class="qtp-badge">QT: ${yrInfo.totalPilots} pil (Banda: ${yrInfo.fleet.qtMinSupported}–${yrInfo.fleet.qtMaxSupported})</span>
                    <span class="qtp-badge ${yrInfo.bandStatus.startsWith("Dentro") ? "ok" : "warn"}">${esc(yrInfo.bandStatus)}</span>
                    ${preBip ? `<span class="qtp-badge warn">Pré-Biposto (A-29 bloqueado)</span>` : `<span class="qtp-badge ok">A-29 Liberado</span>`}
                  </div>
                  <button type="button" class="btn ghost small" data-qtp-add-intake="${y}">${ico("plus", 13)} Sub-bloco</button>
                </div>
                ${blocks.length ? blocks.map(blk => {
                  const availF5 = sim.getF5AvailableByTurmaYear(y, blk.turmaAfa);
                  const isBlockedA29 = blk.origin === "A-29" && preBip && !blk.allowPreBiposto;
                  return `
                    <div class="qtp-intake-block">
                      <select class="qtp-select" style="width:95px" data-qtp-in="${esc(blk.id)}:origin">
                        <option value="F-5"${blk.origin === "F-5" ? " selected" : ""}>F-5</option>
                        <option value="A-29"${blk.origin === "A-29" ? " selected" : ""}>A-29</option>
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
                      <button type="button" class="btn ghost small" data-qtp-del-in="${esc(blk.id)}" style="margin-left:auto">${ico("trash", 13)}</button>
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
    const pfosHorizon = sim.f5Yearly.filter(r => years.includes(r.year) && r.year >= 2027).reduce((s, r) => s + r.suggestedPfos, 0);
    const mYears = years;

    return `
      <div class="qtp-card">
        <div class="qtp-card-head">
          <h3>${ico("chart", 16)} Horizonte Analítico &amp; Indicadores Executivos</h3>
          <div class="qtp-seg">
            ${[2035, 2036, 2040].map(h => `<button type="button" class="${ui.horizonEnd === h ? "active" : ""}" data-qtp-horizon="${h}">2026–${h}</button>`).join("")}
          </div>
        </div>
        <div class="qtp-kpi-grid">
          <div class="qtp-kpi"><span class="qtp-kpi-lbl">QT F-39 (${years[0]} → ${years[years.length - 1]})</span><span class="qtp-kpi-val">${firstYr.totalPilots} → ${lastYr.totalPilots}</span><span class="qtp-kpi-sub">${lastYr.realHoursPerPilot}h/pil em ${lastYr.year}</span></div>
          <div class="qtp-kpi"><span class="qtp-kpi-lbl">Entrada A-29 (c/ atraso)</span><span class="qtp-kpi-val">${sim.actualFirstA29Year || sim.effectivePfoYear}</span><span class="qtp-kpi-sub">Atraso Biposto: ${sc.bipostoDelayYears} ano(s)</span></div>
          <div class="qtp-kpi"><span class="qtp-kpi-lbl">Total Drenado F-5</span><span class="qtp-kpi-val">${drainedHorizon}</span><span class="qtp-kpi-sub">Transferidos F-5 → F-39</span></div>
          <div class="qtp-kpi"><span class="qtp-kpi-lbl">PFOs Necessários F-5</span><span class="qtp-kpi-val">${pfosHorizon}</span><span class="qtp-kpi-sub">Reposição sugerida no período</span></div>
          <div class="qtp-kpi"><span class="qtp-kpi-lbl">Abertura 2ª Base</span><span class="qtp-kpi-val">${sim.secondBase.openingYear || "N/A"}</span><span class="qtp-kpi-sub">${sc.secondBase.criteriaMode === "pilots" ? `Meta ${sim.secondBase.requiredTotalPilots} pil` : sc.secondBase.criteriaMode === "aircraft" ? `Meta ${sim.secondBase.requiredTotalAircraft} ANV` : "Pilotos + ANV"}</span></div>
        </div>
        ${sim.bottlenecks.length ? `<div class="qtp-alert danger">${ico("alert", 16)}<span>${sim.bottlenecks.length} alerta(s) de gargalo F-5 → F-39 detectado(s). Verifique a aba Espelho F-39 &amp; Escalonamento.</span></div>` : ""}
      </div>

      <div class="qtp-card">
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
      </div>

      <div class="qtp-card">
        <div class="qtp-card-head">
          <h3>${ico("layers", 16)} Gráfico 2 — Origem dos Pilotos (F-5 vs. A-29) &amp; Entrada do A-29</h3>
        </div>
        ${renderSvgOriginChart(sim, years)}
      </div>

      <div class="qtp-card">
        <div class="qtp-card-head">
          <h3>${ico("users", 16)} Gráfico 3 — Impacto no F-5: Efetivo, Drenagem &amp; PFOs</h3>
          <div class="qtp-seg">
            <button type="button" class="${ui.f5ChartMode === "role" ? "active" : ""}" data-qtp-f5cmode="role">Por Papel</button>
            <button type="button" class="${ui.f5ChartMode === "rank" ? "active" : ""}" data-qtp-f5cmode="rank">Por Posto</button>
            <button type="button" class="${ui.f5ChartMode === "unit" ? "active" : ""}" data-qtp-f5cmode="unit">Por Unidade</button>
          </div>
        </div>
        ${renderSvgF5ImpactChart(sim, years)}
      </div>

      <div class="qtp-grid-2">
        <div class="qtp-card">
          <div class="qtp-card-head"><h3>${ico("chart", 16)} Gráfico 4 — Aderência à Pirâmide Ideal (${lastYr.year})</h3></div>
          <div class="qtp-table-wrap">
            <table class="qtp-table">
              <thead><tr><th>Posto</th><th class="num">Qtd</th><th class="num">% Real</th><th class="num">% Meta</th><th class="num">Desvio</th></tr></thead>
              <tbody>
                ${sim.pyramidComparison.map(p => `
                  <tr>
                    <td><strong>${esc(p.label)}</strong></td>
                    <td class="num">${p.actualCount}</td>
                    <td class="num">${p.actualPct}%</td>
                    <td class="num">${p.targetPct}%</td>
                    <td class="num"><span class="qtp-badge ${Math.abs(p.deviationPct) <= 5 ? "ok" : "warn"}">${p.deviationPct > 0 ? "+" : ""}${p.deviationPct}%</span></td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>

        <div class="qtp-card">
          <div class="qtp-card-head"><h3>${ico("chart", 16)} Antiguidade Média no F-39 (anos de formado)</h3></div>
          <div class="qtp-table-wrap">
            <table class="qtp-table">
              <thead><tr>${years.map(y => `<th class="num">${y}</th>`).join("")}</tr></thead>
              <tbody><tr>${sim.f39Yearly.filter(r => years.includes(r.year)).map(r => `<td class="num"><strong>${r.avgSeniority}</strong></td>`).join("")}</tr></tbody>
            </table>
          </div>
          ${sc.showExperienceCurve ? `
            <h4 style="margin:6px 0 0;font-size:0.84rem">Curva de Experiência Acumulada (Faixas de Horas em ${lastYr.year})</h4>
            <div class="qtp-table-wrap">
              <table class="qtp-table">
                <thead><tr>${Eng.EXP_BANDS.map(b => `<th class="num">${esc(b.label)}</th>`).join("")}</tr></thead>
                <tbody><tr>${Eng.EXP_BANDS.map(b => `<td class="num"><strong>${lastYr.expBands[b.id] || 0}</strong></td>`).join("")}</tr></tbody>
              </table>
            </div>
          ` : ""}
        </div>
      </div>

      <div class="qtp-card">
        <div class="qtp-card-head">
          <h3>${ico("layers", 16)} Matriz 5A — Turma AFA × Ano (F-39)</h3>
          ${sim.skippedTurmas.length ? `<span class="qtp-badge warn">Turmas puladas: ${sim.skippedTurmas.join(", ")}</span>` : `<span class="qtp-badge ok">Sequência contínua</span>`}
        </div>
        <div class="qtp-table-wrap">
          <table class="qtp-table">
            <thead>
              <tr><th>Turma AFA</th><th>Origem</th>${mYears.map(y => `<th class="num">${y}</th>`).join("")}<th class="num">Total</th></tr>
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
      </div>

      <div class="qtp-card">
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
      </div>

      <div class="qtp-card">
        <div class="qtp-card-head"><h3>${ico("chart", 16)} Tabela 6 — Cronograma Consolidado Ano a Ano (F-39 + F-5)</h3></div>
        <div class="qtp-table-wrap">
          <table class="qtp-table">
            <thead>
              <tr>
                <th>Ano</th><th>ANV (M/B)</th><th>Esforço F-39</th><th>In F-5/A-29</th><th>Turmas Entr.</th><th>Saídas F-39</th><th>QT F-39</th><th>h/Pil</th><th>Status Banda</th>
                <th>Esforço F-5</th><th>QT Alvo F-5</th><th>Efetivo F-5</th><th>Saídas Nat.</th><th>Cedidos F-39</th><th>PFO Sug.</th><th>PFO Plan.</th><th>Saldo F-5</th>
              </tr>
            </thead>
            <tbody>
              ${sim.consolidatedSchedule.filter(r => years.includes(r.year)).map(r => {
                const turmasStr = r.f39.intakeTurmas.map(t => `${t.count}×T${String(t.turmaAfa).slice(-2)}`).join(", ") || "—";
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
      </div>
    `;
  }

  /* ---------- Aba 5: 2ª Base de F-39 ---------- */
  function renderTabSecondBase(sc, sim) {
    const Eng = getEng();
    const sb = sim.secondBase;
    return `
      <div class="qtp-hero">
        <span class="qtp-badge info" style="width:fit-content">Estudo de Expansão Operacional</span>
        <div class="qtp-hero-year">Abertura Operacional da 2ª Base: ${sb.openingYear || "Critério não atingido no horizonte"}</div>
        <p style="margin:0;color:var(--text)">${esc(sb.triggerReason)}</p>
        ${sb.bipostoSensitivity?.message ? `
          <div class="qtp-alert warn" style="margin-top:6px">${ico("alert", 16)}<span><strong>Sensibilidade ao Biposto:</strong> ${esc(sb.bipostoSensitivity.message)}</span></div>
        ` : ""}
      </div>

      <div class="qtp-card">
        <div class="qtp-card-head">
          <h3>${ico("building", 16)} Comparativo 1ª Base vs. 2ª Base (Divisão Igualitária 50/50)</h3>
          <span class="qtp-badge">Escopo: ${sb.splitScope === "full" ? "Pilotos + Aeronaves + Esforço" : "Somente Pilotos"}</span>
        </div>
        ${sb.timeline.length ? `
          <div class="qtp-table-wrap">
            <table class="qtp-table">
              <thead>
                <tr>
                  <th>Ano</th><th class="num">QT Total</th>
                  <th>1ª Base (Pilotos / Postos / Liderança)</th><th>1ª Base (Origem)</th>
                  <th>2ª Base (Pilotos / Postos / Liderança)</th><th>2ª Base (Origem)</th>
                  ${sb.splitScope === "full" ? `<th>1ª Base (ANV / Esforço)</th><th>2ª Base (ANV / Esforço)</th>` : ""}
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

  /* ---------- Modais (PFOs Simulados, Comparar Cenários, Exportar Seletivo) ---------- */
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
            <tr><th>Cenário</th><th class="num">Atraso Bi</th><th class="num">Início A-29</th><th class="num">QT 2026</th><th class="num">QT 2030</th><th class="num">QT 2035</th><th class="num">QT 2040</th><th class="num">Dren. F-5</th><th class="num">PFOs F-5</th><th class="num">2ª Base</th><th class="num">Gargalos</th></tr>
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

  function openExportModal(sim, years) {
    const Exp = window.MyPlanQtPlanningExport;
    if (!Exp) return toast("Exportador ainda não carregado.");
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

  /* ---------- Vinculação de Eventos ---------- */
  function bindEvents(sc, sim, years) {
    const Eng = getEng();
    const root = $("#view-pro-qt-f39");
    if (!root) return;

    root.querySelectorAll("[data-qtp-subtab]").forEach(b => {
      b.onclick = () => { ui.activeSubTab = b.dataset.qtpSubtab; render(); };
    });

    const sel = $("#qtpScenarioSelect", root);
    if (sel) sel.onchange = () => { store.activeScenarioId = sel.value; markDirtyAndScheduleSave(); render(); };

    $("#qtpBtnNewScn", root)?.addEventListener("click", async () => {
      const name = await (window.myplanPromptDialog?.({ title: "Novo Cenário QT F-39", label: "Nome do cenário", value: "Novo Cenário F-39" }) || Promise.resolve(null));
      if (!name || !String(name).trim()) return;
      const created = Eng.createDefaultScenario(String(name).trim());
      store.scenarios.push(created);
      store.activeScenarioId = created.id;
      markDirtyAndScheduleSave();
      render();
    });

    $("#qtpBtnDupScn", root)?.addEventListener("click", () => {
      const copy = Eng.createDefaultScenario(`${sc.name} (Cópia)`, JSON.parse(JSON.stringify(sc)));
      copy.id = `scn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      store.scenarios.push(copy);
      store.activeScenarioId = copy.id;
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
    $("#qtpMinHPil", root)?.addEventListener("change", e => { sc.minHoursPerPilot = Math.max(20, Number(e.target.value) || 100); markDirtyAndScheduleSave(); render(); });
    $("#qtpMaxHPil", root)?.addEventListener("change", e => { sc.idealMaxHoursPerPilot = Math.max(sc.minHoursPerPilot, Number(e.target.value) || 130); markDirtyAndScheduleSave(); render(); });
    $("#qtpRoundMode", root)?.addEventListener("change", e => { sc.roundingMode = e.target.value; markDirtyAndScheduleSave(); render(); });
    $("#qtpAttritionPct", root)?.addEventListener("change", e => { sc.attritionPct = Math.max(0, Math.min(50, Number(e.target.value) || 0)); markDirtyAndScheduleSave(); render(); });
    $("#qtpF39Stay", root)?.addEventListener("change", e => { sc.f39StandardStayYears = Math.max(1, Number(e.target.value) || 7); markDirtyAndScheduleSave(); render(); });
    $("#qtpMaxTurma", root)?.addEventListener("change", e => { sc.maxPerTurma = Math.max(1, Number(e.target.value) || 10); markDirtyAndScheduleSave(); render(); });
    $("#qtpChkNoSkip", root)?.addEventListener("change", e => { sc.noSkipTurmas = e.target.checked; markDirtyAndScheduleSave(); render(); });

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
      toast("Sugestão automática de escalonamento F-39 gerada.");
    });
    root.querySelectorAll("[data-qtp-add-intake]").forEach(btn => {
      btn.onclick = () => {
        const yr = Number(btn.dataset.qtpAddIntake);
        const defOrigin = yr < sim.effectivePfoYear ? "F-5" : "A-29";
        sc.f39Intakes.push({
          id: `in_${yr}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          year: yr,
          origin: defOrigin,
          turmaAfa: yr - 9,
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

  window.MyPlanQtF39 = {
    mountAndRender,
    render,
    isAuthorized,
    getStore: () => store
  };
})();
