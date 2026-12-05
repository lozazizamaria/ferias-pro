/* ==========================================================================
   My Plan — Mapa de Calor de Capacidade por pessoa.
   Reaproveita o motor de viagens (travel-engine.js: responsáveis, trechos e
   períodos) e o resolvedor de identidade (user-identity-resolver.js) — sem
   duplicar regras. Lazy: loadLazyModule("capacity").
   ========================================================================== */
(function (root, factory) {
  let TE = root && root.MyPlanTravelEngine;
  let IR = root && root.MyPlanIdentityResolver;
  if ((!TE || !IR) && typeof module !== "undefined" && typeof require === "function") {
    try { TE = TE || require("./travel-engine.js"); } catch {}
    try { IR = IR || require("./user-identity-resolver.js"); } catch {}
  }
  const api = factory(root, TE, IR);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root && root.document) root.MyPlanCapacity = api;
})(typeof window !== "undefined" ? window : globalThis, function (root, TE, IR) {
  "use strict";

  const DEFAULT_TASK_ALLOC = 50;   // % do dia de uma tarefa comum
  const TRAVEL_ALLOC = 100;        // em viagem a pessoa está 100% alocada
  const CAPACITY = 100;

  function resolverFrom(ctx) {
    if (!IR || !ctx) return name => ({ key: String(name || "").trim().toLowerCase(), name: String(name || "").trim() });
    return name => {
      const r = IR.resolveCanonicalUser(name, ctx);
      const nm = r?.canonicalName || String(name || "").trim();
      return { key: r?.canonicalKey || IR.normalizeText(nm), name: nm };
    };
  }

  function allocOf(card) {
    const v = Number(card?.allocation);
    return Number.isFinite(v) && v > 0 ? Math.min(100, v) : DEFAULT_TASK_ALLOC;
  }

  /**
   * Carga diária por pessoa (canônica).
   * opts: { from, to, identityContext, doneFilter(card)->bool (true = ignorar), includeDone }
   * Retorna { days:[iso], people:[{key,name,days:{iso:{load,cards:[id],travel}},total,peak,overDays}] }
   */
  function computeCapacity(cards, opts = {}) {
    if (!TE) throw new Error("TRAVEL_ENGINE_MISSING");
    const from = TE.toIso(opts.from);
    const to = TE.toIso(opts.to);
    const resolve = resolverFrom(opts.identityContext);
    const skip = typeof opts.isDone === "function" && !opts.includeDone ? opts.isDone : null;
    const people = new Map();
    const touch = (pn) => {
      if (!people.has(pn.key)) people.set(pn.key, { key: pn.key, name: pn.name, days: {}, total: 0, peak: 0, overDays: 0 });
      return people.get(pn.key);
    };
    (cards || []).forEach(card => {
      if (!card || card.archived || !card.start) return;
      if (skip && skip(card)) return;
      const entries = TE.getCardAssignees(card);
      // Mesma pessoa com nomes/aliases diferentes no cartão conta uma vez por dia
      const perPersonDays = new Map();
      entries.forEach(entry => {
        const pn = resolve(entry.name);
        if (!pn.key) return;
        const isTrip = TE.isTravelAssignment(entry);
        const range = isTrip ? TE.getPersonTravelRange(card, entry) : { start: TE.toIso(card.start), end: TE.toIso(card.end) || TE.toIso(card.start) };
        const alloc = isTrip ? TRAVEL_ALLOC : allocOf(card);
        TE.expandDays(range.start, range.end).forEach(iso => {
          if ((from && iso < from) || (to && iso > to)) return;
          if (!perPersonDays.has(pn.key)) perPersonDays.set(pn.key, { pn, days: new Map() });
          const bucket = perPersonDays.get(pn.key).days;
          const prev = bucket.get(iso);
          if (!prev || alloc > prev.alloc) bucket.set(iso, { alloc, travel: isTrip || Boolean(prev?.travel) });
          else if (isTrip) prev.travel = true;
        });
      });
      perPersonDays.forEach(({ pn, days }) => {
        const p = touch(pn);
        days.forEach((v, iso) => {
          const d = p.days[iso] || (p.days[iso] = { load: 0, cards: [], travel: false });
          d.load += v.alloc;
          d.cards.push(String(card.id));
          if (v.travel) d.travel = true;
        });
      });
    });
    const allDays = new Set();
    const list = [...people.values()].map(p => {
      Object.entries(p.days).forEach(([iso, d]) => {
        allDays.add(iso);
        p.total += d.load;
        if (d.load > p.peak) p.peak = d.load;
        if (d.load > CAPACITY) p.overDays++;
      });
      return p;
    }).sort((a, b) => b.overDays - a.overDays || b.total - a.total || a.name.localeCompare(b.name));
    let days = [...allDays].sort();
    if (from && to) days = TE.expandDays(from, to);
    return { days, people: list, capacity: CAPACITY };
  }

  function heatLevel(load) {
    if (!load) return 0;
    if (load <= 50) return 1;
    if (load <= 100) return 2;
    if (load <= 150) return 3;
    return 4;
  }

  /** Agrega a carga diária em semanas (segunda a domingo), média sobre dias úteis com carga. */
  function weeklyBuckets(days) {
    const out = [];
    const byWeek = new Map();
    (days || []).forEach(iso => {
      const [y, m, d] = iso.split("-").map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d));
      const dow = (dt.getUTCDay() + 6) % 7;
      const mon = new Date(dt.getTime() - dow * 86400000).toISOString().slice(0, 10);
      if (!byWeek.has(mon)) { byWeek.set(mon, []); out.push(mon); }
      byWeek.get(mon).push(iso);
    });
    return out.map(mon => ({ start: mon, days: byWeek.get(mon) }));
  }

  const engine = { computeCapacity, heatLevel, weeklyBuckets, DEFAULT_TASK_ALLOC, TRAVEL_ALLOC, CAPACITY };
  if (!root || !root.document) return engine;

  /* ======================= UI ======================= */
  const t = (k, v, fb) => (root.MyPlanI18n ? root.MyPlanI18n.t(k, v || null, fb) : fb);
  const esc = s => root.MyPlanUtils.esc(s);
  const ico = (n, s = 14) => root.MyPlanIcons.icon(n, s);
  let ui = { weeks: 8, gran: "week" };

  function render(host, hub) {
    const cards = hub.getCards();
    const U = root.MyPlanUtils;
    const today = U.todayIso();
    const startIso = U.addDaysIso(today, -((new Date().getDay() + 6) % 7));
    const endIso = U.addDaysIso(startIso, ui.weeks * 7 - 1);
    const cap = computeCapacity(cards, { from: startIso, to: endIso, identityContext: hub.identityContext(), isDone: c => hub.isDone(c) });
    const cols = ui.gran === "day" ? cap.days.map(d => ({ start: d, days: [d] })) : weeklyBuckets(cap.days);
    const lvlName = [t("pm.cap.l0", null, "Livre"), t("pm.cap.l1", null, "Leve"), t("pm.cap.l2", null, "Cheio"), t("pm.cap.l3", null, "Sobrecarga"), t("pm.cap.l4", null, "Crítico")];
    const cell = (p, col) => {
      const loads = col.days.map(d => p.days[d]?.load || 0);
      const peak = Math.max(0, ...loads);
      const avg = Math.round(loads.reduce((s, x) => s + x, 0) / Math.max(1, col.days.length));
      const shown = ui.gran === "day" ? peak : avg;
      const lvl = heatLevel(ui.gran === "day" ? peak : Math.max(avg, peak > 100 ? 101 : 0));
      const travel = col.days.some(d => p.days[d]?.travel);
      const ids = [...new Set(col.days.flatMap(d => p.days[d]?.cards || []))];
      const tip = `${p.name} · ${col.start}${ui.gran === "week" ? "+" : ""} · ${lvlName[lvl]} · ${shown}%${travel ? " · " + t("pm.cap.travel", null, "em viagem") : ""}`;
      return `<td class="pm-heat pm-heat-${lvl}${travel ? " is-travel" : ""}" ${ids.length ? `data-cap-cards="${esc(ids.join(","))}" data-cap-who="${esc(p.name)}" tabindex="0" role="button"` : ""} title="${esc(tip)}" aria-label="${esc(tip)}"><span class="pm-tabnum">${shown ? shown + "%" : ""}</span></td>`;
    };
    const label = col => {
      const [, m, d] = col.start.split("-");
      return ui.gran === "day" ? `${d}/${m}` : `${d}/${m}`;
    };
    host.innerHTML = `
      <div class="pm-sec-head">
        <div><h3>${ico("users", 16)} ${esc(t("pm.cap.title", null, "Capacidade da equipe"))}</h3>
        <p class="muted small">${esc(t("pm.cap.lead", { task: DEFAULT_TASK_ALLOC }, `Tarefa comum conta ${DEFAULT_TASK_ALLOC}% do dia; viagem conta 100%. Acima de 100% = sobrecarga. Nomes e apelidos associados são somados na mesma pessoa.`))}</p></div>
        <div class="seg" role="group" aria-label="${esc(t("pm.cap.granularity", null, "Granularidade"))}">
          <button type="button" class="${ui.gran === "week" ? "active" : ""}" data-cap-gran="week">${esc(t("pm.cap.weeks", null, "Semanas"))}</button>
          <button type="button" class="${ui.gran === "day" ? "active" : ""}" data-cap-gran="day">${esc(t("pm.cap.days", null, "Dias"))}</button>
        </div>
        <label class="pm-inline">${esc(t("pm.cap.horizon", null, "Horizonte"))}
          <select data-cap-weeks>${[4, 8, 12, 26].map(n => `<option value="${n}" ${n === ui.weeks ? "selected" : ""}>${esc(t("pm.cap.nWeeks", { n }, `${n} semanas`))}</option>`).join("")}</select></label>
      </div>
      ${cap.people.length ? `
      <div class="pm-heat-legend" aria-hidden="true">${lvlName.map((n, i) => `<span><i class="pm-heat-${i}"></i>${esc(n)}</span>`).join("")}<span><i class="pm-heat-2 is-travel"></i>${esc(t("pm.cap.travel", null, "em viagem"))}</span></div>
      <div class="table-wrap pm-heat-wrap"><table class="pm-heat-table">
        <thead><tr><th scope="col">${esc(t("pm.cap.person", null, "Pessoa"))}</th>${cols.map(c => `<th scope="col" class="pm-tabnum">${esc(label(c))}</th>`).join("")}<th scope="col">${esc(t("pm.cap.overDays", null, "Dias acima"))}</th></tr></thead>
        <tbody>${cap.people.map(p => `<tr><th scope="row">${esc(p.name)}</th>${cols.map(c => cell(p, c)).join("")}<td class="pm-tabnum ${p.overDays ? "pm-bad" : ""}">${p.overDays}</td></tr>`).join("")}</tbody>
      </table></div>
      <div id="pmCapDetail" class="pm-cap-detail" hidden></div>` : hub.emptyState("users", t("pm.cap.empty", null, "Nenhum responsável com cartões datados neste período."))}`;
    host.querySelectorAll("[data-cap-gran]").forEach(b => { b.onclick = () => { ui.gran = b.dataset.capGran; if (ui.gran === "day" && ui.weeks > 8) ui.weeks = 4; render(host, hub); }; });
    host.querySelector("[data-cap-weeks]").onchange = e => { ui.weeks = Number(e.target.value) || 8; render(host, hub); };
    const showDetail = el => {
      const box = host.querySelector("#pmCapDetail");
      const ids = el.dataset.capCards.split(",");
      const list = cards.filter(c => ids.includes(String(c.id)));
      box.hidden = false;
      box.innerHTML = `<strong>${esc(el.dataset.capWho)}</strong> · <span class="muted small">${esc(el.title)}</span>
        <ul>${list.map(c => `<li><button type="button" class="linklike" data-open-card="${esc(c.id)}">${esc(c.name)}</button> <span class="muted small pm-tabnum">${esc(c.start)} → ${esc(c.end || c.start)}</span></li>`).join("")}</ul>`;
      box.querySelectorAll("[data-open-card]").forEach(b => { b.onclick = () => hub.openCard(b.dataset.openCard); });
    };
    host.querySelectorAll("[data-cap-cards]").forEach(el => {
      el.onclick = () => showDetail(el);
      el.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); showDetail(el); } };
    });
  }

  return Object.assign({}, engine, { render });
});
