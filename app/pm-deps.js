/* ==========================================================================
   My Plan — Dependências (FS/SS/FF + lag), Caminho Crítico, Autoagendamento
   e Linhas de Base. Carregado sob demanda (MyPlanUtils.loadLazyModule("deps")).
   Motor puro exportado para Node (testes) + UI (Gantt e modal do cartão).
   ========================================================================== */
(function (root, factory) {
  const api = factory(root);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root && root.document) root.MyPlanDeps = api;
})(typeof window !== "undefined" ? window : globalThis, function (root) {
  "use strict";

  const DEP_TYPES = ["FS", "SS", "FF"];
  const MAX_LAG = 365;

  /* ---------------- Datas ---------------- */
  function dIdx(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
    return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) : null;
  }
  function dIso(idx) {
    const d = new Date(idx * 86400000);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
  }
  function span(card) {
    const s = dIdx(card?.start);
    if (s == null) return null;
    let e = dIdx(card?.end);
    if (e == null || e < s) e = s;
    return { s, e, dur: e - s + 1 };
  }

  /* ---------------- Normalização ---------------- */
  function normalizeDeps(raw, selfId) {
    if (!Array.isArray(raw)) return [];
    const seen = new Set();
    const out = [];
    raw.forEach(d => {
      const id = String(d?.id || "").trim();
      if (!id || id === String(selfId || "") || seen.has(id)) return;
      seen.add(id);
      const type = DEP_TYPES.includes(String(d?.type || "").toUpperCase()) ? String(d.type).toUpperCase() : "FS";
      let lag = Math.round(Number(d?.lag) || 0);
      lag = Math.max(-MAX_LAG, Math.min(MAX_LAG, lag));
      out.push({ id, type, lag });
    });
    return out;
  }

  function indexCards(cards) {
    const byId = new Map();
    (cards || []).forEach(c => { if (c && c.id) byId.set(String(c.id), c); });
    return byId;
  }
  function predsOf(card, byId) {
    return normalizeDeps(card?.deps, card?.id).filter(d => byId.has(d.id));
  }
  function successorsMap(cards, byId) {
    const succ = new Map();
    (cards || []).forEach(c => {
      predsOf(c, byId).forEach(d => {
        if (!succ.has(d.id)) succ.set(d.id, []);
        succ.get(d.id).push({ id: String(c.id), type: d.type, lag: d.lag });
      });
    });
    return succ;
  }

  /* ---------------- Ciclos ---------------- */
  /** true se adicionar "predId → succId" criaria um ciclo (succId já é ancestral de predId). */
  function wouldCreateCycle(cards, succId, predId) {
    const s = String(succId || ""), p = String(predId || "");
    if (!s || !p) return false;
    if (s === p) return true;
    const byId = indexCards(cards);
    const stack = [p];
    const seen = new Set();
    while (stack.length) {
      const cur = stack.pop();
      if (cur === s) return true;
      if (seen.has(cur)) continue;
      seen.add(cur);
      const c = byId.get(cur);
      if (!c) continue;
      predsOf(c, byId).forEach(d => stack.push(d.id));
    }
    return false;
  }

  /** Lista de ciclos existentes (cada ciclo = array de ids). */
  function detectCycles(cards) {
    const byId = indexCards(cards);
    const color = new Map();
    const cycles = [];
    const path = [];
    const visit = (id) => {
      color.set(id, 1);
      path.push(id);
      const c = byId.get(id);
      predsOf(c, byId).forEach(d => {
        const st = color.get(d.id) || 0;
        if (st === 1) {
          const i = path.indexOf(d.id);
          if (i >= 0) cycles.push(path.slice(i));
        } else if (st === 0) visit(d.id);
      });
      path.pop();
      color.set(id, 2);
    };
    byId.forEach((_, id) => { if (!color.get(id)) visit(id); });
    return cycles;
  }

  /** Ordem topológica (predecessores primeiro). Cartões em ciclo ficam no fim, na ordem original. */
  function topoOrder(cards) {
    const byId = indexCards(cards);
    const indeg = new Map();
    const succ = successorsMap(cards, byId);
    byId.forEach((c, id) => indeg.set(id, predsOf(c, byId).length));
    const queue = [...byId.keys()].filter(id => indeg.get(id) === 0);
    const out = [];
    while (queue.length) {
      const id = queue.shift();
      out.push(id);
      (succ.get(id) || []).forEach(s => {
        indeg.set(s.id, indeg.get(s.id) - 1);
        if (indeg.get(s.id) === 0) queue.push(s.id);
      });
    }
    if (out.length < byId.size) byId.forEach((_, id) => { if (!out.includes(id)) out.push(id); });
    return out;
  }

  /* ---------------- Restrições ---------------- */
  /** Menor início permitido para o sucessor dado o predecessor (em índice de dia). */
  function constraintStart(predSpan, succDur, dep) {
    const lag = Number(dep.lag) || 0;
    if (dep.type === "SS") return predSpan.s + lag;
    if (dep.type === "FF") return predSpan.e + lag - (succDur - 1);
    return predSpan.e + 1 + lag; // FS
  }

  function earliestAllowedStart(card, byId) {
    const sp = span(card);
    if (!sp) return null;
    let req = null;
    predsOf(card, byId).forEach(d => {
      const ps = span(byId.get(d.id));
      if (!ps) return;
      const v = constraintStart(ps, sp.dur, d);
      if (req == null || v > req) req = v;
    });
    return req;
  }

  /** Violações de dependência (sucessor começa antes do permitido) e de prazo (deadline). */
  function findViolations(cards) {
    const byId = indexCards(cards);
    const deps = [];
    const deadlines = [];
    byId.forEach(c => {
      const sp = span(c);
      if (sp) {
        predsOf(c, byId).forEach(d => {
          const ps = span(byId.get(d.id));
          if (!ps) return;
          const req = constraintStart(ps, sp.dur, d);
          if (sp.s < req) deps.push({ cardId: String(c.id), predId: d.id, type: d.type, lag: d.lag, requiredStart: dIso(req), actualStart: dIso(sp.s), daysLate: req - sp.s });
        });
      }
      const dl = dIdx(c.deadline);
      if (dl != null && sp && sp.e > dl) deadlines.push({ cardId: String(c.id), deadline: c.deadline, end: dIso(sp.e), daysOver: sp.e - dl });
    });
    return { deps, deadlines, total: deps.length + deadlines.length };
  }

  /**
   * Autoagendamento: empurra sucessores para frente até satisfazer todas as restrições,
   * preservando a duração. Com opts.pullBack também antecipa sucessores com folga.
   * Retorna as mudanças [{id, from:{start,end}, to:{start,end}}]. opts.apply=false só simula.
   */
  function autoSchedule(cards, opts = {}) {
    const apply = opts.apply !== false;
    const byId = indexCards(cards);
    const order = topoOrder(cards);
    const cyc = new Set(detectCycles(cards).flat());
    const temp = new Map();
    byId.forEach((c, id) => { const sp = span(c); if (sp) temp.set(id, { ...sp }); });
    const changes = [];
    order.forEach(id => {
      if (cyc.has(id)) return;
      const c = byId.get(id);
      const sp = temp.get(id);
      if (!sp) return;
      let req = null;
      predsOf(c, byId).forEach(d => {
        const ps = temp.get(d.id);
        if (!ps || cyc.has(d.id)) return;
        const v = constraintStart(ps, sp.dur, d);
        if (req == null || v > req) req = v;
      });
      if (req == null) return;
      const shouldMove = req > sp.s || (opts.pullBack && req < sp.s);
      if (!shouldMove) return;
      const from = { start: dIso(sp.s), end: dIso(sp.e) };
      sp.s = req;
      sp.e = req + sp.dur - 1;
      changes.push({ id, from, to: { start: dIso(sp.s), end: dIso(sp.e) } });
    });
    if (apply) {
      changes.forEach(ch => {
        const c = byId.get(ch.id);
        c.start = ch.to.start;
        c.end = ch.to.end;
        if (c.finDueDate && c.finDueDate === ch.from.end) c.finDueDate = ch.to.end;
      });
    }
    return changes;
  }

  /** Prazos que serão estourados após propagar as dependências (simulação). */
  function projectDeadlineViolations(cards) {
    const clone = (cards || []).map(c => ({ ...c }));
    autoSchedule(clone, { apply: true });
    return findViolations(clone).deadlines;
  }

  /* ---------------- Caminho crítico (CPM) ---------------- */
  function criticalPath(cards) {
    const byId = indexCards(cards);
    const cyc = new Set(detectCycles(cards).flat());
    const order = topoOrder(cards).filter(id => !cyc.has(id) && span(byId.get(id)));
    if (!order.length) return { ids: [], projectEnd: "", slack: {} };
    const succ = successorsMap(cards, byId);
    const es = new Map(), ef = new Map(), dur = new Map();
    order.forEach(id => {
      const c = byId.get(id);
      const sp = span(c);
      dur.set(id, sp.dur);
      let start = sp.s;
      predsOf(c, byId).forEach(d => {
        if (!ef.has(d.id)) return;
        const v = constraintStart({ s: es.get(d.id), e: ef.get(d.id) }, sp.dur, d);
        if (v > start) start = v;
      });
      es.set(id, start);
      ef.set(id, start + sp.dur - 1);
    });
    const projectEnd = Math.max(...order.map(id => ef.get(id)));
    const lf = new Map(), ls = new Map();
    [...order].reverse().forEach(id => {
      const du = dur.get(id);
      let latestFinish = projectEnd;
      (succ.get(id) || []).forEach(sx => {
        if (!ls.has(sx.id)) return;
        const lag = Number(sx.lag) || 0;
        let v;
        if (sx.type === "SS") v = ls.get(sx.id) - lag + du - 1;
        else if (sx.type === "FF") v = lf.get(sx.id) - lag;
        else v = ls.get(sx.id) - 1 - lag;
        if (v < latestFinish) latestFinish = v;
      });
      lf.set(id, latestFinish);
      ls.set(id, latestFinish - du + 1);
    });
    const slack = {};
    const ids = [];
    order.forEach(id => {
      const sl = lf.get(id) - ef.get(id);
      slack[id] = sl;
      if (sl <= 0) ids.push(id);
    });
    return { ids, projectEnd: dIso(projectEnd), slack };
  }

  /* ---------------- Linhas de base ---------------- */
  function captureBaseline(cards, name, now = Date.now()) {
    const items = {};
    (cards || []).forEach(c => {
      if (c && c.id && c.start) items[String(c.id)] = { start: c.start, end: c.end || c.start };
    });
    return {
      id: "bl_" + now.toString(36) + Math.random().toString(36).slice(2, 6),
      name: String(name || "").trim() || "Baseline",
      createdAt: new Date(now).toISOString(),
      items
    };
  }

  /** Desvio de cada cartão contra a linha de base (dias; positivo = atraso). */
  function baselineDeviation(cards, baseline) {
    const rows = [];
    const items = baseline?.items || {};
    (cards || []).forEach(c => {
      if (!c || !c.id) return;
      const b = items[String(c.id)];
      const sp = span(c);
      if (!b) { rows.push({ id: String(c.id), status: "new", startDelta: 0, endDelta: 0 }); return; }
      if (!sp) return;
      const bs = dIdx(b.start), be = dIdx(b.end) ?? bs;
      const startDelta = sp.s - bs;
      const endDelta = sp.e - be;
      rows.push({ id: String(c.id), status: endDelta > 0 ? "late" : (endDelta < 0 ? "early" : "on"), startDelta, endDelta, baseStart: b.start, baseEnd: b.end });
    });
    const tracked = rows.filter(r => r.status !== "new");
    const late = tracked.filter(r => r.status === "late");
    return {
      rows,
      summary: {
        tracked: tracked.length,
        late: late.length,
        early: tracked.filter(r => r.status === "early").length,
        onTrack: tracked.filter(r => r.status === "on").length,
        maxSlip: late.reduce((m, r) => Math.max(m, r.endDelta), 0),
        avgSlip: late.length ? Math.round((late.reduce((s, r) => s + r.endDelta, 0) / late.length) * 10) / 10 : 0
      }
    };
  }

  const engine = {
    DEP_TYPES,
    normalizeDeps,
    wouldCreateCycle,
    detectCycles,
    topoOrder,
    findViolations,
    autoSchedule,
    projectDeadlineViolations,
    criticalPath,
    captureBaseline,
    baselineDeviation
  };

  if (!root || !root.document) return engine;

  /* ======================= UI (navegador) ======================= */
  const t = (k, v, fb) => (root.MyPlanI18n ? root.MyPlanI18n.t(k, v || null, fb) : fb);
  const U = () => root.MyPlanUtils || {};
  const esc = s => (U().esc ? U().esc(s) : String(s ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch])));
  const ico = (n, s = 14) => (root.MyPlanIcons ? root.MyPlanIcons.icon(n, s) : "");
  const core = () => root.MyPlanHubCore || null;

  function getPmParams(data) {
    const p = data?.params || {};
    const g = p.pmGantt && typeof p.pmGantt === "object" ? p.pmGantt : {};
    return {
      showDeps: g.showDeps !== false,
      showCritical: Boolean(g.showCritical),
      baselineId: String(g.baselineId || ""),
      autoSchedule: g.autoSchedule !== false
    };
  }
  function setPmParam(data, key, val) {
    if (!data) return;
    if (!data.params) data.params = {};
    if (!data.params.pmGantt || typeof data.params.pmGantt !== "object") data.params.pmGantt = {};
    data.params.pmGantt[key] = val;
  }

  /* ---------- Gantt: setas, caminho crítico e linha de base ---------- */
  function buildDateToX(g) {
    const heads = [...g.querySelectorAll(".g-head[data-date]")];
    const unit = Number(g.dataset.unitDays) || 1;
    const colW = Number(g.dataset.colW) || 40;
    const gRect = g.getBoundingClientRect();
    let first = heads[0];
    if (!first) first = g.querySelector(".g-week-head[data-date]");
    if (!first) return null;
    const x0 = first.getBoundingClientRect().left - gRect.left + g.scrollLeft;
    const d0 = dIdx(first.dataset.date);
    return iso => {
      const i = dIdx(iso);
      if (i == null || d0 == null) return null;
      return x0 + ((i - d0) / unit) * colW;
    };
  }

  function decorateGantt(g, cards, data) {
    if (!g) return;
    g.querySelector(":scope > svg.pm-dep-layer")?.remove();
    g.querySelectorAll(".pm-baseline-ghost").forEach(n => n.remove());
    g.querySelectorAll(".g-bar.pm-critical").forEach(n => n.classList.remove("pm-critical"));
    g.querySelectorAll(".g-bar.pm-dep-late").forEach(n => n.classList.remove("pm-dep-late"));
    const prm = getPmParams(data);
    const list = (cards || []).filter(Boolean);
    const byId = indexCards(list);
    const hasDeps = list.some(c => Array.isArray(c.deps) && c.deps.length);
    if (prm.showCritical) {
      const cp = criticalPath(list);
      cp.ids.forEach(id => g.querySelector(`.g-bar[data-id="${CSS.escape(id)}"]`)?.classList.add("pm-critical"));
    }
    const viol = findViolations(list);
    viol.deps.forEach(v => g.querySelector(`.g-bar[data-id="${CSS.escape(v.cardId)}"]`)?.classList.add("pm-dep-late"));

    const gRect = g.getBoundingClientRect();
    const rectOf = id => {
      const el = g.querySelector(`.g-bar[data-id="${CSS.escape(id)}"]`);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { l: r.left - gRect.left + g.scrollLeft, r: r.right - gRect.left + g.scrollLeft, y: r.top - gRect.top + g.scrollTop + r.height / 2, h: r.height, el };
    };

    // Linha de base: barra-fantasma sob a barra atual
    const bl = prm.baselineId && Array.isArray(data?.baselines) ? data.baselines.find(b => b.id === prm.baselineId) : null;
    if (bl) {
      const toX = buildDateToX(g);
      if (toX) {
        list.forEach(c => {
          const b = bl.items?.[String(c.id)];
          const rc = rectOf(String(c.id));
          if (!b || !rc) return;
          const x1 = toX(b.start), x2 = toX(dIso((dIdx(b.end) ?? dIdx(b.start)) + 1));
          if (x1 == null || x2 == null) return;
          const ghost = document.createElement("div");
          ghost.className = "pm-baseline-ghost";
          ghost.style.left = `${x1}px`;
          ghost.style.width = `${Math.max(4, x2 - x1 - 4)}px`;
          ghost.style.top = `${rc.y + rc.h / 2 + 1}px`;
          ghost.title = t("pm.deps.baselineGhost", { start: b.start, end: b.end }, `Linha de base: ${b.start} → ${b.end}`);
          g.appendChild(ghost);
        });
      }
    }

    if (!prm.showDeps || !hasDeps) return;
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "pm-dep-layer");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("width", String(g.scrollWidth));
    svg.setAttribute("height", String(g.scrollHeight));
    const defs = document.createElementNS(NS, "defs");
    defs.innerHTML = `<marker id="pmArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" fill="currentColor"/></marker>
      <marker id="pmArrowLate" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" fill="#dc2626"/></marker>`;
    svg.appendChild(defs);
    const lateSet = new Set(viol.deps.map(v => `${v.predId}>${v.cardId}`));
    const critSet = prm.showCritical ? new Set(criticalPath(list).ids) : new Set();
    list.forEach(c => {
      predsOf(c, byId).forEach(d => {
        const a = rectOf(d.id), b = rectOf(String(c.id));
        if (!a || !b) return;
        const fromX = d.type === "SS" ? a.l : a.r;
        const toX = d.type === "FF" ? b.r : b.l;
        const midX = d.type === "FF" ? Math.max(fromX, toX) + 12 : (d.type === "SS" ? Math.min(fromX, toX) - 12 : fromX + 10);
        const path = document.createElementNS(NS, "path");
        const dPath = d.type === "FS" && toX - 12 > fromX
          ? `M${fromX} ${a.y} H${fromX + 8} V${b.y} H${toX - 1}`
          : `M${fromX} ${a.y} H${midX} V${b.y} H${toX + (d.type === "FF" ? 1 : -1)}`;
        path.setAttribute("d", dPath);
        const late = lateSet.has(`${d.id}>${c.id}`);
        const crit = critSet.has(d.id) && critSet.has(String(c.id));
        path.setAttribute("class", `pm-dep-path${late ? " is-late" : ""}${crit ? " is-critical" : ""}`);
        path.setAttribute("marker-end", late ? "url(#pmArrowLate)" : "url(#pmArrow)");
        const title = document.createElementNS(NS, "title");
        title.textContent = `${byId.get(d.id)?.name || ""} → ${c.name || ""} (${d.type}${d.lag ? (d.lag > 0 ? "+" : "") + d.lag + "d" : ""})`;
        path.appendChild(title);
        svg.appendChild(path);
      });
    });
    g.appendChild(svg);
  }

  /* ---------- Gantt: menu de dependências/linha de base ---------- */
  function openGanttMenu(anchor, ctx) {
    const { getData, getCards, save, rerender, openCard } = ctx;
    document.getElementById("pmGanttMenu")?.remove();
    const data = getData();
    if (!data) return;
    const prm = getPmParams(data);
    const cards = getCards();
    const viol = findViolations(cards);
    const proj = projectDeadlineViolations(cards);
    const cycles = detectCycles(cards);
    const cp = criticalPath(cards);
    const baselines = Array.isArray(data.baselines) ? data.baselines : [];
    const bl = baselines.find(b => b.id === prm.baselineId);
    const dev = bl ? baselineDeviation(cards, bl) : null;
    const nameOf = id => esc(cards.find(c => String(c.id) === String(id))?.name || id);
    const pop = document.createElement("div");
    pop.id = "pmGanttMenu";
    pop.className = "gantt-pop-panel pm-gantt-menu";
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", t("pm.deps.menuTitle", null, "Dependências e linha de base"));
    pop.innerHTML = `
      <div class="gantt-pop-head"><strong>${esc(t("pm.deps.menuTitle", null, "Dependências e linha de base"))}</strong>
        <button type="button" class="icon-btn" data-pm-close aria-label="${esc(t("common.close", null, "Fechar"))}">${ico("x")}</button></div>
      <label class="pm-check"><input type="checkbox" data-pm-opt="showDeps" ${prm.showDeps ? "checked" : ""}> ${esc(t("pm.deps.showArrows", null, "Mostrar setas de dependência"))}</label>
      <label class="pm-check"><input type="checkbox" data-pm-opt="showCritical" ${prm.showCritical ? "checked" : ""}> ${esc(t("pm.deps.showCritical", null, "Destacar caminho crítico"))} <span class="pill">${cp.ids.length}</span></label>
      <label class="pm-check"><input type="checkbox" data-pm-opt="autoSchedule" ${prm.autoSchedule ? "checked" : ""}> ${esc(t("pm.deps.autoScheduleOpt", null, "Autoagendar sucessores ao mover datas"))}</label>
      <div class="pm-menu-sec">
        <span class="gantt-pop-lbl">${esc(t("pm.deps.baseline", null, "Linha de base"))}</span>
        <div class="pm-row">
          <select data-pm-bl aria-label="${esc(t("pm.deps.baseline", null, "Linha de base"))}">
            <option value="">${esc(t("pm.deps.noBaseline", null, "Sem comparação"))}</option>
            ${baselines.map(b => `<option value="${esc(b.id)}" ${b.id === prm.baselineId ? "selected" : ""}>${esc(b.name)} · ${esc(String(b.createdAt || "").slice(0, 10))}</option>`).join("")}
          </select>
          <button type="button" class="btn ghost small" data-pm-bl-save>${ico("save")} ${esc(t("pm.deps.saveBaseline", null, "Salvar atual"))}</button>
          ${bl ? `<button type="button" class="btn ghost small" data-pm-bl-del title="${esc(t("pm.common.delete", null, "Excluir"))}">${ico("trash")}</button>` : ""}
        </div>
        ${dev ? `<p class="muted small pm-tabnum">${esc(t("pm.deps.baselineSummary", { late: dev.summary.late, tracked: dev.summary.tracked, max: dev.summary.maxSlip, avg: dev.summary.avgSlip }, `${dev.summary.late} de ${dev.summary.tracked} atrasados · maior atraso ${dev.summary.maxSlip}d · média ${dev.summary.avgSlip}d`))}</p>` : ""}
      </div>
      <div class="pm-menu-sec">
        <span class="gantt-pop-lbl">${esc(t("pm.deps.health", null, "Saúde do cronograma"))}</span>
        ${cycles.length ? `<p class="pm-alert is-bad">${ico("alertTriangle")} ${esc(t("pm.deps.cycleFound", { n: cycles.length }, `${cycles.length} ciclo(s) de dependência`))}</p>` : ""}
        ${viol.deps.length ? `<ul class="pm-viol-list">${viol.deps.slice(0, 8).map(v => `<li><button type="button" class="linklike" data-pm-open="${esc(v.cardId)}">${nameOf(v.cardId)}</button> — ${esc(t("pm.deps.violDep", { pred: cards.find(c => String(c.id) === v.predId)?.name || "", days: v.daysLate }, `começa ${v.daysLate}d antes do permitido`))}</li>`).join("")}</ul>` : ""}
        ${proj.length ? `<ul class="pm-viol-list">${proj.slice(0, 8).map(v => `<li><button type="button" class="linklike" data-pm-open="${esc(v.cardId)}">${nameOf(v.cardId)}</button> — ${esc(t("pm.deps.violDeadline", { days: v.daysOver, deadline: v.deadline }, `estoura o prazo ${v.deadline} em ${v.daysOver}d`))}</li>`).join("")}</ul>` : ""}
        ${!cycles.length && !viol.deps.length && !proj.length ? `<p class="muted small">${ico("checkCircle")} ${esc(t("pm.deps.allGood", null, "Nenhuma violação de dependência ou prazo."))}</p>` : ""}
        <button type="button" class="btn primary small" data-pm-autosched ${viol.deps.length ? "" : "disabled"}>${ico("refresh")} ${esc(t("pm.deps.runAutoSchedule", null, "Corrigir datas (autoagendar)"))}</button>
      </div>`;
    // Camada global de portais: o menu sobe para #myplan-portal-root, acima do
    // cabeçalho temporal fixo, da coluna "Cartões" e de qualquer overflow.
    const portal = root.MyPlanPortalLayer;
    let close;
    if (portal) {
      document.body.appendChild(pop);
      pop.hidden = true;
      const dispose = portal.openFloatingMenu(anchor, pop, { hostClass: "gantt-pop-host" });
      close = () => { dispose(); pop.remove(); };
    } else {
      document.body.appendChild(pop);
      const place = () => {
        const r = anchor.getBoundingClientRect();
        const w = pop.offsetWidth || 380;
        pop.style.position = "fixed";
        pop.style.top = `${Math.round(r.bottom + 6)}px`;
        pop.style.left = `${Math.round(Math.max(12, Math.min(r.left, root.innerWidth - w - 12)))}px`;
      };
      place();
      root.addEventListener("resize", place, { passive: true });
      const outside = ev => { if (!pop.contains(ev.target) && ev.target !== anchor && !anchor.contains(ev.target)) close(); };
      close = () => { pop.remove(); root.removeEventListener("resize", place); document.removeEventListener("pointerdown", outside, true); };
      setTimeout(() => document.addEventListener("pointerdown", outside, true), 0);
    }
    pop.querySelector("[data-pm-close]").onclick = close;
    pop.querySelectorAll("[data-pm-opt]").forEach(inp => {
      inp.onchange = () => { setPmParam(data, inp.dataset.pmOpt, inp.checked); save(); rerender(); };
    });
    pop.querySelector("[data-pm-bl]").onchange = e => { setPmParam(data, "baselineId", e.target.value); save(); rerender(); close(); };
    pop.querySelector("[data-pm-bl-save]").onclick = async () => {
      const ask = U().myplanPromptDialog;
      const def = t("pm.deps.baselineDefault", { date: new Date().toISOString().slice(0, 10) }, `Linha de base ${new Date().toISOString().slice(0, 10)}`);
      const name = ask ? await ask({ title: t("pm.deps.saveBaseline", null, "Salvar linha de base"), label: t("pm.common.name", null, "Nome"), value: def }) : def;
      if (name == null) return;
      const b = captureBaseline(cards, name);
      if (!Array.isArray(data.baselines)) data.baselines = [];
      data.baselines.unshift(b);
      data.baselines = data.baselines.slice(0, 12);
      setPmParam(data, "baselineId", b.id);
      save(t("pm.deps.baselineSaved", null, "Linha de base salva"));
      rerender();
      close();
    };
    pop.querySelector("[data-pm-bl-del]")?.addEventListener("click", () => {
      if (!confirm(t("pm.deps.confirmDelBaseline", null, "Excluir esta linha de base?"))) return;
      data.baselines = baselines.filter(b => b.id !== prm.baselineId);
      setPmParam(data, "baselineId", "");
      save();
      rerender();
      close();
    });
    pop.querySelector("[data-pm-autosched]").onclick = () => {
      const changes = autoSchedule(cards, { apply: true });
      save(t("pm.deps.autoScheduled", { n: changes.length }, `${changes.length} cartão(ões) reagendado(s)`));
      rerender();
      close();
    };
    pop.querySelectorAll("[data-pm-open]").forEach(b => { b.onclick = () => { close(); openCard(b.dataset.pmOpen); }; });
  }

  /* ---------- Gancho de salvamento: autoagendamento ao mover datas ---------- */
  function autoScheduleHook(trip, prev, next) {
    const data = trip?.data;
    if (!data || !getPmParams(data).autoSchedule) return false;
    const cards = Array.isArray(data.activities) ? data.activities : [];
    if (!cards.some(c => Array.isArray(c.deps) && c.deps.length)) return false;
    const moved = Object.keys(next).filter(id => prev[id] && (prev[id].start !== next[id].start || prev[id].end !== next[id].end));
    if (!moved.length) return false;
    const changes = autoSchedule(cards.filter(c => !c.archived), { apply: true });
    if (changes.length && root.MyPlanHubCore?.toast) {
      root.MyPlanHubCore.toast(t("pm.deps.autoScheduled", { n: changes.length }, `${changes.length} cartão(ões) reagendado(s)`));
    }
    return changes.length > 0;
  }
  if (U().registerSaveHook) U().registerSaveHook(autoScheduleHook);

  /* ---------- Modal do cartão: predecessores e prazo final ---------- */
  let modalState = null;
  function mountCardPanel(host, opts) {
    if (!host) return;
    const { card, cards, cardId, onOpenCard } = opts;
    const selfId = String(cardId || card?.id || "");
    modalState = {
      dirty: false,
      selfId,
      deps: normalizeDeps(card?.deps, selfId),
      deadline: String(card?.deadline || ""),
      cards: (cards || []).filter(c => c && String(c.id) !== selfId && !c.archived)
    };
    const render = () => {
      const st = modalState;
      const byId = indexCards(st.cards);
      const optList = st.cards
        .filter(c => !st.deps.some(d => d.id === String(c.id)))
        .sort((a, b) => String(a.start || "9").localeCompare(String(b.start || "9")))
        .map(c => `<option value="${esc(c.id)}">${esc(c.name || "")}${c.start ? ` · ${esc(c.start)}` : ""}</option>`).join("");
      const fakeAll = [...st.cards, { ...(card || {}), id: selfId, deps: st.deps, start: card?.start, end: card?.end }];
      const viol = findViolations(fakeAll);
      const mine = viol.deps.filter(v => v.cardId === selfId);
      host.innerHTML = `
        <div class="route-head-row"><span class="route-title">${ico("link", 15)} ${esc(t("pm.deps.cardTitle", null, "Dependências e prazo"))}</span></div>
        <div class="pm-dep-rows">
          ${st.deps.length ? st.deps.map((d, i) => `
            <div class="pm-dep-row">
              <button type="button" class="linklike pm-dep-name" data-pm-open="${esc(d.id)}">${esc(byId.get(d.id)?.name || d.id)}</button>
              <select data-pm-type="${i}" aria-label="${esc(t("pm.deps.type", null, "Tipo"))}">
                ${DEP_TYPES.map(tp => `<option value="${tp}" ${tp === d.type ? "selected" : ""}>${esc(t(`pm.deps.types.${tp}`, null, tp))}</option>`).join("")}
              </select>
              <label class="pm-lag">${esc(t("pm.deps.lag", null, "Defasagem"))} <input type="number" inputmode="numeric" min="-365" max="365" step="1" value="${d.lag}" data-pm-lag="${i}" aria-label="${esc(t("pm.deps.lagDays", null, "Defasagem em dias"))}"></label>
              <button type="button" class="icon-btn" data-pm-del="${i}" aria-label="${esc(t("pm.common.remove", null, "Remover"))}">${ico("x")}</button>
            </div>`).join("") : `<p class="muted small">${esc(t("pm.deps.none", null, "Sem predecessores. Este cartão pode começar a qualquer momento."))}</p>`}
        </div>
        <div class="pm-row pm-dep-add">
          <select data-pm-add aria-label="${esc(t("pm.deps.addPred", null, "Adicionar predecessor"))}"><option value="">${esc(t("pm.deps.addPred", null, "Adicionar predecessor"))}…</option>${optList}</select>
          <label class="pm-deadline">${esc(t("pm.deps.deadline", null, "Prazo final"))} <input type="date" data-pm-deadline value="${esc(st.deadline)}"></label>
        </div>
        ${mine.length ? `<p class="pm-alert is-warn">${ico("alertTriangle")} ${esc(t("pm.deps.cardViolation", { date: mine.reduce((m, v) => v.requiredStart > m ? v.requiredStart : m, "") }, `Pelas dependências, este cartão só pode começar em ${mine[0].requiredStart}.`))}</p>` : ""}
        ${st.deadline && card?.end && card.end > st.deadline ? `<p class="pm-alert is-bad">${ico("alertTriangle")} ${esc(t("pm.deps.cardDeadlineOver", { deadline: st.deadline }, `Término após o prazo final (${st.deadline}).`))}</p>` : ""}`;
      host.querySelectorAll("[data-pm-type]").forEach(sel => { sel.onchange = () => { st.deps[+sel.dataset.pmType].type = sel.value; st.dirty = true; render(); }; });
      host.querySelectorAll("[data-pm-lag]").forEach(inp => { inp.onchange = () => { st.deps[+inp.dataset.pmLag].lag = Math.max(-365, Math.min(365, Math.round(Number(inp.value) || 0))); st.dirty = true; render(); }; });
      host.querySelectorAll("[data-pm-del]").forEach(b => { b.onclick = () => { st.deps.splice(+b.dataset.pmDel, 1); st.dirty = true; render(); }; });
      host.querySelectorAll("[data-pm-open]").forEach(b => { b.onclick = () => onOpenCard && onOpenCard(b.dataset.pmOpen); });
      host.querySelector("[data-pm-deadline]").onchange = e => { st.deadline = e.target.value || ""; st.dirty = true; render(); };
      host.querySelector("[data-pm-add]").onchange = e => {
        const pid = e.target.value;
        if (!pid) return;
        const graph = [...st.cards, { id: selfId, deps: st.deps }];
        if (wouldCreateCycle(graph, selfId, pid)) {
          root.MyPlanHubCore?.toast?.(t("pm.deps.cycleBlocked", null, "Bloqueado: essa dependência criaria um ciclo."));
          e.target.value = "";
          return;
        }
        st.deps.push({ id: pid, type: "FS", lag: 0 });
        st.dirty = true;
        render();
      };
    };
    render();
  }
  /** Retorna {deps, deadline} se o usuário editou o painel; senão null (não altera o snapshot de “não salvo”). */
  function readModalExtras() {
    if (!modalState || !modalState.dirty) return null;
    return { deps: normalizeDeps(modalState.deps, modalState.selfId), deadline: modalState.deadline };
  }
  function resetModal() { modalState = null; }

  return Object.assign({}, engine, {
    decorateGantt,
    openGanttMenu,
    mountCardPanel,
    readModalExtras,
    resetModal,
    getPmParams
  });
});
