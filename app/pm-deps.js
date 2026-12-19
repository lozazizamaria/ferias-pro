/* ==========================================================================
   Ziza — Dependências (FS/SS/FF + lag), Caminho Crítico, Autoagendamento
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

  /**
   * Motor puro: faz exatamente os cartões de `succ` dependerem de `selfId`
   * (tipo e defasagem de cada um) e remove a dependência dos demais.
   * `aliasId` cobre o id provisório de um cartão novo. Retorna quantos mudaram.
   */
  function setSuccessors(activities, selfId, succ, aliasId) {
    const self = String(selfId || "");
    const alias = String(aliasId || self);
    if (!self || !Array.isArray(activities)) return 0;
    const want = new Map((succ || []).map(s => [String(s.id), s]));
    let changed = 0;
    activities.forEach(c => {
      if (!c || String(c.id) === self) return;
      const id = String(c.id);
      const cur = normalizeDeps(c.deps, id);
      const had = cur.find(d => d.id === self || d.id === alias);
      const w = want.get(id);
      let next = cur.filter(d => d.id !== self && d.id !== alias);
      if (w) next = [...next, { id: self, type: w.type, lag: w.lag }];
      const norm = normalizeDeps(next, id);
      const wantDep = norm.find(d => d.id === self);
      const same = had && wantDep ? (had.id === self && had.type === wantDep.type && had.lag === wantDep.lag) : (!had && !wantDep);
      if (same) return;
      c.deps = norm;
      changed++;
    });
    return changed;
  }

  const engine = {
    DEP_TYPES,
    setSuccessors,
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
      critOnly: Boolean(g.critOnly),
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

  /* ---------- Geometria compartilhada: rotas ortogonais arredondadas ---------- */
  const NS_SVG = "http://www.w3.org/2000/svg";
  const CRIT_COLOR = "#dc2626";
  const DEP_COLOR = "#ef4444";

  /** Caminho SVG ortogonal com cantos arredondados (raio ~6px). */
  function roundedOrthoPath(pts, r = 6) {
    const p = [];
    (pts || []).forEach(pt => {
      const last = p[p.length - 1];
      if (!last || Math.abs(pt[0] - last[0]) > 0.5 || Math.abs(pt[1] - last[1]) > 0.5) p.push(pt);
    });
    if (p.length < 2) return "";
    const f = v => Math.round(v * 10) / 10;
    let d = `M${f(p[0][0])} ${f(p[0][1])}`;
    for (let i = 1; i < p.length - 1; i++) {
      const prev = p[i - 1], cur = p[i], next = p[i + 1];
      const d1 = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
      const d2 = Math.hypot(next[0] - cur[0], next[1] - cur[1]);
      if (!d1 || !d2) continue;
      const rr = Math.max(1, Math.min(r, d1 / 2, d2 / 2));
      const ax = cur[0] + ((prev[0] - cur[0]) / d1) * rr;
      const ay = cur[1] + ((prev[1] - cur[1]) / d1) * rr;
      const bx = cur[0] + ((next[0] - cur[0]) / d2) * rr;
      const by = cur[1] + ((next[1] - cur[1]) / d2) * rr;
      d += ` L${f(ax)} ${f(ay)} Q${f(cur[0])} ${f(cur[1])} ${f(bx)} ${f(by)}`;
    }
    const last = p[p.length - 1];
    d += ` L${f(last[0])} ${f(last[1])}`;
    return d;
  }

  /**
   * Rota ortogonal entre duas barras horizontais (Gantt / Calendário Anual).
   * Sai pela borda Fim (ou Início em SS) do predecessor e contorna pelo canal
   * livre entre as linhas até a borda de entrada do sucessor — nunca por dentro
   * das barras.
   */
  function orthoBarRoute(a, b, type) {
    const STUB = 11, GAP = 7;
    const sx = type === "SS" ? a.l : a.r;
    const dirOut = type === "SS" ? -1 : 1;
    const ex = type === "FF" ? b.r : b.l;
    const dirIn = type === "FF" ? 1 : -1;
    const x1 = sx + dirOut * STUB;
    const x2 = ex + dirIn * STUB;
    const forward = dirIn < 0 ? ex - sx : sx - ex;
    if (forward > 2) {
      // Há avanço real: desce no vão logo após a barra do predecessor (ou no
      // meio do caminho, quando as barras estão quase coladas).
      const vx = forward >= 2 * STUB ? x1 : (sx + ex) / 2;
      return [[sx, a.y], [vx, a.y], [vx, b.y], [ex, b.y]];
    }
    // Ligação "para trás": contorna pelo canal horizontal entre as linhas.
    const chY = b.y >= a.y ? a.y + a.h / 2 + GAP : a.y - a.h / 2 - GAP;
    return [[sx, a.y], [x1, a.y], [x1, chY], [x2, chY], [x2, b.y], [ex, b.y]];
  }

  let depLayerSeq = 0;
  const ARROW = `viewBox="0 0 10 10" refX="9.4" refY="5" markerWidth="8.5" markerHeight="8.5" markerUnits="userSpaceOnUse" orient="auto-start-reverse"`;
  /** Seta discreta no destino. Os IDs levam sufixo por camada porque Gantt,
   *  Linha do Tempo e Calendário Anual convivem no mesmo documento — com IDs
   *  repetidos, url(#pmArrow) resolvia sempre para a primeira camada. */
  function depMarkerDefs(uid) {
    return `<marker id="pmArrow-${uid}" ${ARROW}><path d="M0.6 1.4 9.4 5 0.6 8.6z" fill="${DEP_COLOR}"/></marker>
      <marker id="pmArrowCrit-${uid}" ${ARROW}><path d="M0.6 1.4 9.4 5 0.6 8.6z" fill="${CRIT_COLOR}"/></marker>
      <marker id="pmArrowLate-${uid}" ${ARROW}><path d="M0.6 1.4 9.4 5 0.6 8.6z" fill="${CRIT_COLOR}"/></marker>`;
  }

  /** Um "caminho crítico" de um cartão só não informa nada — o evento mais
   *  tardio sempre tem folga zero — e aparece como um anel vermelho solto.
   *  Só destacamos cadeias de verdade (2+ cartões). */
  function critChain(cp) {
    const ids = (cp && Array.isArray(cp.ids)) ? cp.ids : [];
    return ids.length >= 2 ? ids : [];
  }

  function depTooltip(predName, succName, type, lag, isCrit) {
    const rel = t(`pm.deps.types.${type}`, null, type);
    const lagTxt = lag ? ` ${lag > 0 ? "+" : ""}${lag}d` : "";
    const critTxt = isCrit ? ` | ${t("pm.deps.criticalTag", null, "Caminho Crítico")}` : "";
    return `${predName || "?"} → ${succName || "?"} (${rel}${lagTxt}${critTxt})`;
  }

  /** Desenha um conector (halo branco + traço colorido + ponta de seta). */
  function appendDepPath(svg, pts, opts) {
    const d = roundedOrthoPath(pts, 6);
    if (!d) return;
    const halo = document.createElementNS(NS_SVG, "path");
    halo.setAttribute("d", d);
    halo.setAttribute("class", "pm-dep-halo");
    svg.appendChild(halo);
    const path = document.createElementNS(NS_SVG, "path");
    path.setAttribute("d", d);
    path.setAttribute("class", `pm-dep-path${opts.late ? " is-late" : ""}${opts.crit ? " is-critical" : ""}`);
    const uid = opts.uid || "0";
    const mk = opts.crit ? "pmArrowCrit" : (opts.late ? "pmArrowLate" : "pmArrow");
    path.setAttribute("marker-end", `url(#${mk}-${uid})`);
    const title = document.createElementNS(NS_SVG, "title");
    title.textContent = opts.tip || "";
    path.appendChild(title);
    svg.appendChild(path);
  }

  /** Marca cartões do caminho crítico com anel vermelho + badge "Crítico". */
  function markCriticalNodes(host, critIds, selector, badgeHost) {
    critIds.forEach(id => {
      const el = host.querySelector(`${selector}[data-id="${CSS.escape(id)}"], ${selector}[data-pa-card="${CSS.escape(id)}"]`);
      if (!el) return;
      el.classList.add("pm-critical");
      if (!badgeHost) return;
      const slot = el.querySelector(badgeHost) || el;
      if (slot.querySelector(".pm-crit-badge")) return;
      const badge = document.createElement("span");
      badge.className = "pm-crit-badge";
      badge.textContent = t("pm.deps.criticalBadge", null, "Crítico");
      badge.title = t("pm.deps.criticalTag", null, "Caminho Crítico");
      slot.appendChild(badge);
    });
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
    g.querySelectorAll(".pm-crit-badge").forEach(n => n.remove());
    g.querySelectorAll(".pm-critical").forEach(n => n.classList.remove("pm-critical"));
    g.querySelectorAll(".g-bar.pm-dep-late").forEach(n => n.classList.remove("pm-dep-late"));
    const prm = getPmParams(data);
    const list = (cards || []).filter(Boolean);
    const byId = indexCards(list);
    const hasDeps = list.some(c => Array.isArray(c.deps) && c.deps.length);
    const cp = prm.showCritical ? criticalPath(list) : { ids: [] };
    const critIds = critChain(cp);
    const critSet = new Set(critIds.map(String));
    if (prm.showDeps && prm.showCritical) {
      markCriticalNodes(g, critIds, ".g-bar", null);
      markCriticalNodes(g, critIds, ".g-name", ".g-name-title");
    }
    const viol = findViolations(list);
    if (prm.showDeps) {
      viol.deps.forEach(v => g.querySelector(`.g-bar[data-id="${CSS.escape(v.cardId)}"]`)?.classList.add("pm-dep-late"));
    }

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
    const svg = document.createElementNS(NS_SVG, "svg");
    svg.setAttribute("class", "pm-dep-layer");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("width", String(g.scrollWidth));
    svg.setAttribute("height", String(g.scrollHeight));
    const uid = "g" + (++depLayerSeq);
    const defs = document.createElementNS(NS_SVG, "defs");
    defs.innerHTML = depMarkerDefs(uid);
    svg.appendChild(defs);
    const lateSet = new Set(viol.deps.map(v => `${v.predId}>${v.cardId}`));
    list.forEach(c => {
      predsOf(c, byId).forEach(d => {
        const crit = critSet.has(d.id) && critSet.has(String(c.id));
        if (prm.critOnly && !crit) return;
        const a = rectOf(d.id), b = rectOf(String(c.id));
        if (!a || !b) return;
        appendDepPath(svg, orthoBarRoute(a, b, d.type), {
          uid,
          crit,
          late: lateSet.has(`${d.id}>${c.id}`),
          tip: depTooltip(byId.get(d.id)?.name, c.name, d.type, d.lag, crit)
        });
      });
    });
    g.appendChild(svg);
  }

  /* ---------- Linha do Tempo: conectores no canal esquerdo ---------- */
  function decorateTimeline(host, cards, data) {
    if (!host) return;
    host.querySelector(":scope > svg.pm-dep-layer")?.remove();
    host.querySelectorAll(".pm-crit-badge").forEach(n => n.remove());
    host.querySelectorAll(".pm-critical").forEach(n => n.classList.remove("pm-critical"));
    const prm = getPmParams(data);
    const list = (cards || []).filter(Boolean);
    const byId = indexCards(list);
    const hasDeps = list.some(c => Array.isArray(c.deps) && c.deps.length);
    host.classList.toggle("pm-has-deps", Boolean(prm.showDeps && hasDeps));
    if (!prm.showDeps || !hasDeps) return;
    const cp = prm.showCritical ? criticalPath(list) : { ids: [] };
    const critIds = critChain(cp);
    const critSet = new Set(critIds.map(String));
    if (prm.showCritical) markCriticalNodes(host, critIds, ".tl-item", ".tl-title");

    const hRect = host.getBoundingClientRect();
    const rectOf = id => {
      const el = host.querySelector(`.tl-item[data-id="${CSS.escape(id)}"]`);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        l: r.left - hRect.left + host.scrollLeft,
        r: r.right - hRect.left + host.scrollLeft,
        y: r.top - hRect.top + host.scrollTop + r.height / 2,
        h: r.height
      };
    };
    const links = [];
    list.forEach(c => {
      predsOf(c, byId).forEach(d => {
        const crit = critSet.has(d.id) && critSet.has(String(c.id));
        if (prm.critOnly && !crit) return;
        const a = rectOf(d.id), b = rectOf(String(c.id));
        if (!a || !b) return;
        links.push({ a, b, d, c, crit });
      });
    });
    if (!links.length) return;
    const svg = document.createElementNS(NS_SVG, "svg");
    svg.setAttribute("class", "pm-dep-layer");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("width", String(host.scrollWidth));
    svg.setAttribute("height", String(host.scrollHeight));
    const uid = "t" + (++depLayerSeq);
    const defs = document.createElementNS(NS_SVG, "defs");
    defs.innerHTML = depMarkerDefs(uid);
    svg.appendChild(defs);
    links.sort((x, y) => Math.abs(x.a.y - x.b.y) - Math.abs(y.a.y - y.b.y));
    const baseX = Math.max(4, (links[0].a.l || 0) + 5);
    links.forEach((lk, i) => {
      const chX = baseX + (i % 4) * 5;
      appendDepPath(svg, [
        [lk.a.l, lk.a.y],
        [chX, lk.a.y],
        [chX, lk.b.y],
        [lk.b.l - 1, lk.b.y]
      ], {
        uid,
        crit: lk.crit,
        late: false,
        tip: depTooltip(byId.get(lk.d.id)?.name, lk.c.name, lk.d.type, lk.d.lag, lk.crit)
      });
    });
    host.appendChild(svg);
  }

  /* ---------- Calendário Anual: conectores cross-raia e cross-tipo ---------- */
  /* ---------- Calendário Anual: roteamento que desvia de barras e rótulos ---------- */
  const OBST_PAD = 2;

  /** Retângulos a evitar: todas as barras e TODOS os rótulos, inclusive os
   *  dos dois cartões ligados — passar por cima do próprio nome é o que mais
   *  suja o desenho. Só as duas barras das pontas ficam de fora, porque a
   *  seta precisa encostar nelas. */
  function annualObstacles(sheet, sRect, skipBarIds) {
    const out = [];
    sheet.querySelectorAll(".pa-bar-item, .pa-bar-txt-out").forEach(el => {
      const id = el.getAttribute("data-pa-card");
      const isBar = el.classList.contains("pa-bar-item");
      if (isBar && id && skipBarIds.has(String(id))) return;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      out.push({
        l: r.left - sRect.left - OBST_PAD,
        r: r.right - sRect.left + OBST_PAD,
        t: r.top - sRect.top - OBST_PAD,
        b: r.bottom - sRect.top + OBST_PAD
      });
    });
    return out;
  }

  function segHitsRect(x1, y1, x2, y2, rc) {
    return Math.max(x1, x2) >= rc.l && Math.min(x1, x2) <= rc.r
      && Math.max(y1, y2) >= rc.t && Math.min(y1, y2) <= rc.b;
  }

  function routeClear(pts, obs) {
    for (let i = 1; i < pts.length; i++) {
      const [x1, y1] = pts[i - 1], [x2, y2] = pts[i];
      for (let k = 0; k < obs.length; k++) {
        if (segHitsRect(x1, y1, x2, y2, obs[k])) return false;
      }
    }
    return true;
  }

  /** Faixas horizontais livres (os vãos entre as linhas de eventos). */
  function freeLanes(obs, sheetH) {
    const iv = obs.map(o => [o.t, o.b]).sort((a, b) => a[0] - b[0]);
    const merged = [];
    iv.forEach(([t, b]) => {
      const last = merged[merged.length - 1];
      if (last && t <= last[1] + 0.5) last[1] = Math.max(last[1], b);
      else merged.push([t, b]);
    });
    const lanes = [];
    let prev = 0;
    merged.forEach(([t, b]) => {
      if (t - prev > 9) lanes.push((prev + t) / 2);
      prev = Math.max(prev, b);
    });
    if (sheetH - prev > 9) lanes.push((prev + sheetH) / 2);
    return lanes;
  }

  /**
   * Rota ortogonal de a até b que não cruza nenhum obstáculo.
   * Tenta primeiro o traçado simples (um degrau vertical); se algum evento
   * estiver no caminho, desce para um vão livre entre linhas, anda na
   * horizontal por ali e sobe de novo na entrada do destino.
   */
  function annualRoute(a, b, obs, lanes) {
    const STUB = 2.5;
    // Lados preferidos primeiro: sai pela direita da origem, entra pela
    // esquerda do destino. Os outros só entram em jogo se tudo estiver bloqueado.
    const sides = [
      [{ x: a.r, dir: 1 }, { x: b.l - 1, dir: -1 }],
      [{ x: a.r, dir: 1 }, { x: b.r + 1, dir: 1 }],
      [{ x: a.l, dir: -1 }, { x: b.l - 1, dir: -1 }],
      [{ x: a.l, dir: -1 }, { x: b.r + 1, dir: 1 }]
    ];
    const near = lanes.slice().sort((p, q) => Math.abs(p - a.y) - Math.abs(q - a.y));
    const cands = [];
    sides.forEach(([out, into]) => {
      const sx = out.x, tx = into.x;
      const sOut = sx + out.dir * STUB;
      const tIn = tx + into.dir * STUB;

      // 1) degrau vertical simples, preferindo descer perto do destino
      const lo = Math.min(sx, tx) + 5, hi = Math.max(sx, tx) - 5;
      const xs = [];
      for (let x = hi; x > lo; x -= 7) xs.push(x);
      xs.push(sOut, tIn);
      xs.forEach(vx => cands.push([[sx, a.y], [vx, a.y], [vx, b.y], [tx, b.y]]));

      // 2) contorno por uma faixa livre entre as linhas
      near.forEach(yL => cands.push([
        [sx, a.y], [sOut, a.y], [sOut, yL],
        [tIn, yL], [tIn, b.y], [tx, b.y]
      ]));
    });

    for (let i = 0; i < cands.length; i++) {
      if (routeClear(cands[i], obs)) return cands[i];
    }
    return null;
  }

  function decorateAnnual(host, cards, data) {
    if (!host) return;
    const sheet = host.querySelector(".pa-sheet") || host;
    sheet.querySelector(":scope > svg.pm-dep-layer")?.remove();
    sheet.querySelectorAll(".pm-crit-badge").forEach(n => n.remove());
    sheet.querySelectorAll(".pm-critical").forEach(n => n.classList.remove("pm-critical"));
    const prm = getPmParams(data);
    const list = (cards || []).filter(Boolean);
    const byId = indexCards(list);
    const hasDeps = list.some(c => Array.isArray(c.deps) && c.deps.length);
    if (!prm.showDeps || !hasDeps) return;
    const cp = prm.showCritical ? criticalPath(list) : { ids: [] };
    const critIds = critChain(cp);
    const critSet = new Set(critIds.map(String));
    if (prm.showCritical) markCriticalNodes(sheet, critIds, ".pa-bar-item", null);

    const sRect = sheet.getBoundingClientRect();
    const rectOf = id => {
      const el = sheet.querySelector(`.pa-bar-item[data-pa-card="${CSS.escape(id)}"]`);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (!r.width && !r.height) return null;
      return {
        l: r.left - sRect.left,
        r: r.right - sRect.left,
        y: r.top - sRect.top + r.height / 2,
        h: r.height
      };
    };
    const links = [];
    list.forEach(c => {
      predsOf(c, byId).forEach(d => {
        const crit = critSet.has(d.id) && critSet.has(String(c.id));
        if (prm.critOnly && !crit) return;
        const a = rectOf(d.id), b = rectOf(String(c.id));
        if (!a || !b) return;
        links.push({ a, b, d, c, crit });
      });
    });
    if (!links.length) return;
    const svg = document.createElementNS(NS_SVG, "svg");
    svg.setAttribute("class", "pm-dep-layer pm-dep-layer-annual");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("width", String(sheet.scrollWidth || sheet.clientWidth));
    svg.setAttribute("height", String(sheet.scrollHeight || sheet.clientHeight));
    const uid = "a" + (++depLayerSeq);
    const defs = document.createElementNS(NS_SVG, "defs");
    defs.innerHTML = depMarkerDefs(uid);
    svg.appendChild(defs);
    const sheetH = sheet.scrollHeight || sheet.clientHeight;
    links.forEach(lk => {
      const skipBars = new Set([String(lk.d.id), String(lk.c.id)]);
      const obs = annualObstacles(sheet, sRect, skipBars);
      const pts = annualRoute(lk.a, lk.b, obs, freeLanes(obs, sheetH))
        || orthoBarRoute(lk.a, lk.b, lk.d.type);
      appendDepPath(svg, pts, {
        uid,
        crit: lk.crit,
        late: false,
        tip: depTooltip(byId.get(lk.d.id)?.name, lk.c.name, lk.d.type, lk.d.lag, lk.crit)
      });
    });
    sheet.appendChild(svg);
  }

  /* ---------- Gantt: controle unificado "Dependências" ---------- */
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
    const datedCards = cards
      .filter(c => c && c.start)
      .sort((a, b) => String(a.start).localeCompare(String(b.start)) || String(a.name || "").localeCompare(String(b.name || "")));
    const cardOpts = datedCards.map(c => `<option value="${esc(c.id)}">${esc(c.name || "")} · ${esc(String(c.start).slice(0, 10))}</option>`).join("");
    const pop = document.createElement("div");
    pop.id = "pmGanttMenu";
    pop.className = "gantt-pop-panel pm-gantt-menu";
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", t("pm.deps.menuTitle", null, "Dependências e caminho crítico"));
    pop.innerHTML = `
      <div class="gantt-pop-head"><strong>${esc(t("pm.deps.menuTitle", null, "Dependências e caminho crítico"))}</strong>
        <button type="button" class="icon-btn" data-pm-close aria-label="${esc(t("common.close", null, "Fechar"))}">${ico("x")}</button></div>
      <label class="pm-check pm-check-master"><input type="checkbox" data-pm-opt="showDeps" ${prm.showDeps ? "checked" : ""}> <b>${esc(t("pm.deps.masterSwitch", null, "Mostrar Dependências"))}</b></label>
      <div class="pm-menu-sub${prm.showDeps ? "" : " is-off"}">
        <label class="pm-check"><input type="checkbox" data-pm-opt="showCritical" ${prm.showCritical ? "checked" : ""} ${prm.showDeps ? "" : "disabled"}> ${esc(t("pm.deps.showCriticalRed", null, "Destacar Caminho Crítico em Vermelho"))} <span class="pill">${cp.ids.length}</span></label>
        <label class="pm-check"><input type="checkbox" data-pm-opt-inv="critOnly" ${prm.critOnly ? "" : "checked"} ${prm.showDeps ? "" : "disabled"}> ${esc(t("pm.deps.showAllLinks", null, "Mostrar Todas as Dependências"))}</label>
        <p class="muted small pm-sub-hint">${esc(prm.critOnly ? t("pm.deps.onlyCriticalOn", null, "Exibindo somente o caminho crítico.") : t("pm.deps.allLinksOn", null, "Exibindo todas as ligações, inclusive entre tipos e listas diferentes."))}</p>
      </div>
      <div class="pm-menu-sec">
        <span class="gantt-pop-lbl">${esc(t("pm.deps.newLink", null, "+ Nova Dependência"))}</span>
        <p class="muted small pm-newdep-hint">${esc(t("pm.deps.newLinkHint", null, "O sucessor só pode começar depois que o predecessor cumprir a regra do tipo escolhido (ex.: Término → Início)."))}</p>
        <input type="search" class="pm-newdep-search" data-pm-new-search autocomplete="off" placeholder="${esc(t("pm.deps.searchCards", null, "Buscar cartão pelo nome…"))}" aria-label="${esc(t("pm.deps.searchCards", null, "Buscar cartão pelo nome…"))}">
        <div class="pm-row pm-newdep-row">
          <select data-pm-new-pred aria-label="${esc(t("pm.deps.predecessor", null, "Predecessor"))}"><option value="">${esc(t("pm.deps.predecessor", null, "Predecessor"))}…</option>${cardOpts}</select>
          <select data-pm-new-succ aria-label="${esc(t("pm.deps.successor", null, "Sucessor"))}"><option value="">${esc(t("pm.deps.successor", null, "Sucessor"))}…</option>${cardOpts}</select>
          <select data-pm-new-type aria-label="${esc(t("pm.deps.type", null, "Tipo"))}">${DEP_TYPES.map(tp => `<option value="${tp}">${esc(t(`pm.deps.types.${tp}`, null, tp))}</option>`).join("")}</select>
          <button type="button" class="btn primary small" data-pm-new-go>${ico("link")} ${esc(t("pm.deps.linkBtn", null, "Vincular"))}</button>
        </div>
      </div>
      <div class="pm-menu-sec">
        <label class="pm-check"><input type="checkbox" data-pm-opt="autoSchedule" ${prm.autoSchedule ? "checked" : ""}> ${esc(t("pm.deps.autoScheduleOpt", null, "Autoagendar sucessores ao mover datas"))}</label>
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
      const outside = ev => { if (!pop.contains(ev.target) && ev.target !== anchor && !anchor.contains(ev.target) && !root.MyPlanDateRange?.owns?.(ev.target)) close(); };
      close = () => { pop.remove(); root.removeEventListener("resize", place); document.removeEventListener("pointerdown", outside, true); };
      setTimeout(() => document.addEventListener("pointerdown", outside, true), 0);
    }
    pop.querySelector("[data-pm-close]").onclick = close;
    pop.querySelectorAll("[data-pm-opt]").forEach(inp => {
      inp.onchange = () => { setPmParam(data, inp.dataset.pmOpt, inp.checked); save(); rerender(); close(); };
    });
    pop.querySelectorAll("[data-pm-opt-inv]").forEach(inp => {
      inp.onchange = () => { setPmParam(data, inp.dataset.pmOptInv, !inp.checked); save(); rerender(); close(); };
    });
    // v220 (M-05): a busca filtra os dois selects ao mesmo tempo, sem perder a
    // escolha já feita (a opção selecionada continua visível).
    const searchInp = pop.querySelector("[data-pm-new-search]");
    if (searchInp) {
      const fold = v => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      searchInp.oninput = () => {
        const q = fold(searchInp.value.trim());
        pop.querySelectorAll("[data-pm-new-pred], [data-pm-new-succ]").forEach(sel => {
          Array.from(sel.options).forEach(opt => {
            if (!opt.value) return;
            const show = !q || opt.selected || fold(opt.textContent).includes(q);
            opt.hidden = !show;
            opt.disabled = !show && !opt.selected;
          });
        });
      };
    }
    pop.querySelector("[data-pm-new-go]").onclick = () => {
      const predId = pop.querySelector("[data-pm-new-pred]").value;
      const succId = pop.querySelector("[data-pm-new-succ]").value;
      const type = pop.querySelector("[data-pm-new-type]").value || "FS";
      const toastFn = root.MyPlanHubCore?.toast;
      if (!predId || !succId || predId === succId) {
        toastFn?.(t("pm.deps.pickTwoCards", null, "Escolha dois cartões diferentes para vincular."));
        return;
      }
      if (wouldCreateCycle(cards, succId, predId)) {
        toastFn?.(t("pm.deps.cycleBlocked", null, "Bloqueado: essa dependência criaria um ciclo."));
        return;
      }
      const succ = cards.find(c => String(c.id) === String(succId));
      if (!succ) return;
      succ.deps = normalizeDeps([...(Array.isArray(succ.deps) ? succ.deps : []), { id: predId, type, lag: 0 }], succ.id);
      setPmParam(data, "showDeps", true);
      save(t("pm.deps.linkCreated", null, "Dependência criada!"));
      rerender();
      close();
    };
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

  /* ---------- Modal do cartão: predecessores, sucessores (v154) e prazo final ---------- */
  let modalState = null;
  const foldTxt = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  /** Grafo com as edições pendentes do modal (deps do próprio cartão + sucessores escolhidos). */
  function pendingGraph(st) {
    const succIds = new Map(st.succ.map(s => [s.id, s]));
    const others = st.cards.map(c => {
      const id = String(c.id);
      const base = normalizeDeps(c.deps, id).filter(d => d.id !== st.selfId);
      const s = succIds.get(id);
      return { id, deps: s ? [...base, { id: st.selfId, type: s.type, lag: s.lag }] : base };
    });
    return [...others, { id: st.selfId, deps: st.deps }];
  }
  function mountCardPanel(host, opts) {
    if (!host) return;
    const { card, cards, cardId, onOpenCard } = opts;
    const selfId = String(cardId || card?.id || "");
    const pool = (cards || []).filter(c => c && String(c.id) !== selfId && !c.archived);
    const initialSucc = pool
      .map(c => ({ c, d: normalizeDeps(c.deps, c.id).find(x => x.id === selfId) }))
      .filter(x => x.d)
      .map(x => ({ id: String(x.c.id), type: x.d.type, lag: x.d.lag }));
    modalState = {
      dirty: false,
      succDirty: false,
      selfId,
      deps: normalizeDeps(card?.deps, selfId),
      succ: initialSucc,
      initialSucc: initialSucc.map(s => ({ ...s })),
      deadline: String(card?.deadline || ""),
      cards: pool
    };
    const toast = msg => root.MyPlanHubCore?.toast?.(msg);
    const depRow = (kind, d, i, byId) => `
            <div class="pm-dep-row">
              <button type="button" class="linklike pm-dep-name" data-pm-open="${esc(d.id)}">${esc(byId.get(d.id)?.name || d.id)}</button>
              <select data-pm-type="${kind}:${i}" aria-label="${esc(t("pm.deps.type", null, "Tipo"))}">
                ${DEP_TYPES.map(tp => `<option value="${tp}" ${tp === d.type ? "selected" : ""}>${esc(t(`pm.deps.types.${tp}`, null, tp))}</option>`).join("")}
              </select>
              <label class="pm-lag">${esc(t("pm.deps.lag", null, "Defasagem"))} <input type="number" inputmode="numeric" min="-365" max="365" step="1" value="${d.lag}" data-pm-lag="${kind}:${i}" aria-label="${esc(t("pm.deps.lagDays", null, "Defasagem em dias"))}"></label>
              <button type="button" class="icon-btn" data-pm-del="${kind}:${i}" aria-label="${esc(t("pm.common.remove", null, "Remover"))}">${ico("x")}</button>
            </div>`;
    const picker = kind => `
        <div class="pm-pick" data-pm-pick="${kind}">
          <input type="search" enterkeyhint="search" autocomplete="off" data-pm-q="${kind}"
            placeholder="${esc(kind === "pred" ? t("pm.deps.searchPred", null, "Buscar cartão que vem antes…") : t("pm.deps.searchSucc", null, "Buscar cartão que vem depois…"))}"
            aria-label="${esc(kind === "pred" ? t("pm.deps.addPred", null, "Adicionar predecessor") : t("pm.deps.addSucc", null, "Adicionar sucessor"))}">
          <div class="pm-pick-list" data-pm-list="${kind}" role="listbox" hidden></div>
        </div>`;
    const render = () => {
      const st = modalState;
      const byId = indexCards(st.cards);
      const fakeAll = [...st.cards, { ...(card || {}), id: selfId, deps: st.deps, start: card?.start, end: card?.end }];
      const viol = findViolations(fakeAll);
      const mine = viol.deps.filter(v => v.cardId === selfId);
      host.innerHTML = `
        <div class="route-head-row"><span class="route-title">${ico("link", 15)} ${esc(t("pm.deps.cardTitle", null, "Dependências e prazo"))}</span></div>
        <div class="pm-dep-sec">
          <p class="pm-dep-lbl"><b>${esc(t("pm.deps.predTitle", null, "Predecessores"))}</b> <span class="muted small">${esc(t("pm.deps.predHint", null, "este cartão só começa depois deles"))}</span></p>
          <div class="pm-dep-rows">
            ${st.deps.length ? st.deps.map((d, i) => depRow("pred", d, i, byId)).join("") : `<p class="muted small">${esc(t("pm.deps.none", null, "Sem predecessores. Este cartão pode começar a qualquer momento."))}</p>`}
          </div>
          ${picker("pred")}
        </div>
        <div class="pm-dep-sec">
          <p class="pm-dep-lbl"><b>${esc(t("pm.deps.succTitle", null, "Sucessores"))}</b> <span class="muted small">${esc(t("pm.deps.succHint", null, "eles só começam depois deste cartão"))}</span></p>
          <div class="pm-dep-rows">
            ${st.succ.length ? st.succ.map((d, i) => depRow("succ", d, i, byId)).join("") : `<p class="muted small">${esc(t("pm.deps.noneSucc", null, "Nenhum cartão depende deste."))}</p>`}
          </div>
          ${picker("succ")}
        </div>
        <div class="pm-row pm-dep-add">
          <label class="pm-deadline">${esc(t("pm.deps.deadline", null, "Prazo final"))} <input type="date" data-pm-deadline value="${esc(st.deadline)}"></label>
        </div>
        ${mine.length ? `<p class="pm-alert is-warn">${ico("alertTriangle")} ${esc(t("pm.deps.cardViolation", { date: mine.reduce((m, v) => v.requiredStart > m ? v.requiredStart : m, "") }, `Pelas dependências, este cartão só pode começar em ${mine[0].requiredStart}.`))}</p>` : ""}
        ${st.deadline && card?.end && card.end > st.deadline ? `<p class="pm-alert is-bad">${ico("alertTriangle")} ${esc(t("pm.deps.cardDeadlineOver", { deadline: st.deadline }, `Término após o prazo final (${st.deadline}).`))}</p>` : ""}`;
      const listOf = kind => kind === "pred" ? st.deps : st.succ;
      const touch = kind => { if (kind === "pred") st.dirty = true; else st.succDirty = true; };
      const at = v => { const [kind, i] = String(v).split(":"); return { kind, i: +i }; };
      host.querySelectorAll("[data-pm-type]").forEach(sel => { sel.onchange = () => { const { kind, i } = at(sel.dataset.pmType); listOf(kind)[i].type = sel.value; touch(kind); render(); }; });
      host.querySelectorAll("[data-pm-lag]").forEach(inp => { inp.onchange = () => { const { kind, i } = at(inp.dataset.pmLag); listOf(kind)[i].lag = Math.max(-365, Math.min(365, Math.round(Number(inp.value) || 0))); touch(kind); render(); }; });
      host.querySelectorAll("[data-pm-del]").forEach(b => { b.onclick = () => { const { kind, i } = at(b.dataset.pmDel); listOf(kind).splice(i, 1); touch(kind); render(); }; });
      host.querySelectorAll("[data-pm-open]").forEach(b => { b.onclick = () => onOpenCard && onOpenCard(b.dataset.pmOpen); });
      host.querySelector("[data-pm-deadline]").onchange = e => { st.deadline = e.target.value || ""; st.dirty = true; render(); };
      const add = (kind, id) => {
        const graph = pendingGraph(st);
        const cyc = kind === "pred" ? wouldCreateCycle(graph, selfId, id) : wouldCreateCycle(graph, id, selfId);
        if (cyc) { toast(t("pm.deps.cycleBlocked", null, "Bloqueado: essa dependência criaria um ciclo.")); return false; }
        listOf(kind).push({ id, type: "FS", lag: 0 });
        touch(kind);
        render();
        const q = host.querySelector(`[data-pm-q="${kind}"]`);
        if (q) q.focus({ preventScroll: true });
        return true;
      };
      host.querySelectorAll("[data-pm-pick]").forEach(box => {
        const kind = box.dataset.pmPick;
        const q = box.querySelector("[data-pm-q]");
        const list = box.querySelector("[data-pm-list]");
        const fill = () => {
          const taken = new Set([...st.deps, ...st.succ].map(d => d.id));
          const needle = foldTxt(q.value);
          const hits = st.cards
            .filter(c => !taken.has(String(c.id)) && (!needle || foldTxt(c.name).includes(needle)))
            .sort((a, b) => String(a.start || "9").localeCompare(String(b.start || "9")))
            .slice(0, 8);
          list.innerHTML = hits.length
            ? hits.map(c => `<button type="button" role="option" class="pm-pick-opt" data-pm-pick-id="${esc(c.id)}"><span>${esc(c.name || "")}</span>${c.start ? `<small class="muted">${esc(c.start)}</small>` : ""}</button>`).join("")
            : `<p class="muted small pm-pick-empty">${esc(t("pm.deps.noMatch", null, "Nenhum cartão encontrado."))}</p>`;
          list.hidden = false;
          list.querySelectorAll("[data-pm-pick-id]").forEach(b => {
            b.onpointerdown = ev => ev.preventDefault();
            b.onclick = () => add(kind, b.dataset.pmPickId);
          });
        };
        q.onfocus = fill;
        q.oninput = fill;
        q.onkeydown = ev => {
          if (ev.key === "Enter") { ev.preventDefault(); const first = list.querySelector("[data-pm-pick-id]"); if (first) add(kind, first.dataset.pmPickId); }
          else if (ev.key === "Escape") { ev.stopPropagation(); q.value = ""; list.hidden = true; }
        };
        q.onblur = () => setTimeout(() => { if (!box.contains(document.activeElement)) list.hidden = true; }, 150);
      });
    };
    render();
  }
  /** Retorna {deps, deadline} se o usuário editou o painel; senão null (não altera o snapshot de “não salvo”). */
  function readModalExtras() {
    if (!modalState || !modalState.dirty) return null;
    return { deps: normalizeDeps(modalState.deps, modalState.selfId), deadline: modalState.deadline };
  }
  /** true se os sucessores foram alterados no modal (para o aviso de "não salvo"). */
  function hasSuccessorEdits() { return Boolean(modalState && modalState.succDirty); }
  /**
   * v154: grava os sucessores escolhidos no modal nos outros cartões (a dependência
   * fica no cartão sucessor). Retorna a quantidade de cartões alterados.
   */
  function applySuccessorEdits(activities, savedId) {
    const st = modalState;
    if (!st || !st.succDirty || !Array.isArray(activities)) return 0;
    return setSuccessors(activities, String(savedId || st.selfId), st.succ, st.selfId);
  }
  function resetModal() { modalState = null; }

  return Object.assign({}, engine, {
    decorateGantt,
    decorateTimeline,
    decorateAnnual,
    openGanttMenu,
    mountCardPanel,
    readModalExtras,
    hasSuccessorEdits,
    applySuccessorEdits,
    resetModal,
    getPmParams
  });
});
