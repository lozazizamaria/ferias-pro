/* ==========================================================================
   My Plan — Meu Dia / Caixa de Entrada e Roadmap de Portfólio.
   Lazy: loadLazyModule("myday").
   ========================================================================== */
(function (root, factory) {
  let IR = root && root.MyPlanIdentityResolver;
  if (!IR && typeof module !== "undefined" && typeof require === "function") {
    try { IR = require("./user-identity-resolver.js"); } catch {}
  }
  const api = factory(root, IR);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root && root.document) root.MyPlanMyDay = api;
})(typeof window !== "undefined" ? window : globalThis, function (root, IR) {
  "use strict";

  function dIdx(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
    return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) : null;
  }
  const norm = s => (IR ? IR.normalizeText(s) : String(s || "").toLowerCase().trim());

  /** Conjunto de chaves canônicas que representam o usuário atual (nome, e-mail e aliases associados). */
  function buildMeKeys(user, ctx) {
    const keys = new Set();
    const add = raw => {
      const k = norm(raw);
      if (!k) return;
      keys.add(k);
      if (IR && ctx) {
        const r = IR.resolveCanonicalUser(raw, ctx);
        if (r?.canonicalKey) keys.add(r.canonicalKey);
        if (r?.canonicalName) keys.add(norm(r.canonicalName));
      }
    };
    if (user) { add(user.name); add(user.email); (user.secondaryEmails || []).forEach(e => add(e?.email || e)); }
    return keys;
  }

  function isMine(card, meKeys, ctx) {
    const list = Array.isArray(card?.assigneesList) && card.assigneesList.length
      ? card.assigneesList.map(x => x?.name || x)
      : (card?.assignee ? [card.assignee] : []);
    return list.some(n => {
      const k = norm(n);
      if (meKeys.has(k)) return true;
      if (IR && ctx) {
        const r = IR.resolveCanonicalUser(n, ctx);
        return Boolean((r?.canonicalKey && meKeys.has(r.canonicalKey)) || (r?.canonicalName && meKeys.has(norm(r.canonicalName))));
      }
      return false;
    });
  }

  /**
   * Agenda pessoal: atrasados, hoje, próximos N dias, subtarefas com vencimento e caixa de entrada.
   * opts: { meKeys:Set, ctx, today, horizonDays=7, isDone(card) }
   */
  function buildMyDay(cards, opts = {}) {
    const today = dIdx(opts.today);
    const horizon = Number(opts.horizonDays) || 7;
    const isDone = typeof opts.isDone === "function" ? opts.isDone : (c => Boolean(c.completed));
    const out = { overdue: [], today: [], upcoming: [], subtasks: [], inbox: [] };
    (cards || []).forEach(c => {
      if (!c || c.archived) return;
      const done = isDone(c);
      const mine = opts.meKeys ? isMine(c, opts.meKeys, opts.ctx) : false;
      const hasAssignee = (Array.isArray(c.assigneesList) && c.assigneesList.length) || c.assignee;
      if (!done && (!c.start || !hasAssignee || c.columnId === "" || c.source === "email")) out.inbox.push(c);
      if (!mine || done) return;
      const s = dIdx(c.start), e = dIdx(c.end) ?? s;
      if (e != null && today != null) {
        if (e < today) out.overdue.push(c);
        else if (s <= today && e >= today) out.today.push(c);
        else if (s > today && s <= today + horizon) out.upcoming.push(c);
      }
      (c.subtasks || []).forEach(st => {
        if (!st || st.done || !st.dueDate) return;
        const di = dIdx(st.dueDate);
        if (di != null && di <= today + horizon) out.subtasks.push({ card: c, subtask: st, overdue: di < today });
      });
    });
    const byEnd = (a, b) => String(a.end || a.start || "").localeCompare(String(b.end || b.start || ""));
    out.overdue.sort(byEnd);
    out.today.sort(byEnd);
    out.upcoming.sort((a, b) => String(a.start).localeCompare(String(b.start)));
    out.subtasks.sort((a, b) => String(a.subtask.dueDate).localeCompare(String(b.subtask.dueDate)));
    out.inbox.sort((a, b) => String(b.createdAt || b.id).localeCompare(String(a.createdAt || a.id)));
    return out;
  }

  /** Linha de portfólio por projeto: período, progresso, atraso e saúde. */
  function buildPortfolio(projects, opts = {}) {
    const today = dIdx(opts.today);
    const isDone = typeof opts.isDone === "function" ? opts.isDone : ((c) => Boolean(c.completed));
    return (projects || []).map(p => {
      const cards = (p.data?.activities || []).filter(c => c && !c.archived);
      const dated = cards.filter(c => dIdx(c.start) != null);
      const starts = dated.map(c => dIdx(c.start));
      const ends = dated.map(c => dIdx(c.end) ?? dIdx(c.start));
      const done = cards.filter(c => isDone(c, p.data)).length;
      const overdue = dated.filter(c => !isDone(c, p.data) && (dIdx(c.end) ?? dIdx(c.start)) < today).length;
      const progress = cards.length ? Math.round(cards.reduce((s, c) => s + (isDone(c, p.data) ? 100 : (Number(c.progress) || 0)), 0) / cards.length) : 0;
      const openRisks = (p.data?.raid || []).filter(r => r && r.kind === "risk" && r.status !== "closed" && (Number(r.probability ?? r.prob) || 0) * (Number(r.impact) || 0) >= 15).length;
      const ratio = dated.length ? overdue / dated.length : 0;
      const health = (ratio > 0.2 || openRisks > 1) ? "red" : ((ratio > 0 || openRisks) ? "amber" : "green");
      const next = dated.filter(c => !isDone(c, p.data) && (dIdx(c.start) >= today) && (c.type === "Marco" || c.priority === "Crítica"))
        .sort((a, b) => String(a.start).localeCompare(String(b.start)))[0];
      const iso = i => new Date(i * 86400000).toISOString().slice(0, 10);
      return {
        id: p.id,
        name: p.name || p.data?.title || "",
        start: starts.length ? iso(Math.min(...starts)) : "",
        end: ends.length ? iso(Math.max(...ends)) : "",
        total: cards.length,
        done,
        overdue,
        progress,
        openRisks,
        health,
        nextMilestone: next ? { id: next.id, name: next.name, start: next.start } : null
      };
    }).sort((a, b) => String(a.start || "9").localeCompare(String(b.start || "9")));
  }

  const engine = { buildMeKeys, isMine, buildMyDay, buildPortfolio };
  if (!root || !root.document) return engine;

  /* ======================= UI ======================= */
  const t = (k, v, fb) => (root.MyPlanI18n ? root.MyPlanI18n.t(k, v || null, fb) : fb);
  const esc = s => root.MyPlanUtils.esc(s);
  const ico = (n, s = 14) => root.MyPlanIcons.icon(n, s);

  function cardRow(c, hub, extra = "") {
    const fmt = hub.fmtDate;
    return `<li class="pm-md-item">
      <button type="button" class="pm-md-open" data-open-card="${esc(c.id)}">
        <span class="pm-md-name">${esc(c.name || "")}</span>
        <span class="pm-md-meta muted small pm-tabnum">${c.start ? esc(fmt(c.start)) + (c.end && c.end !== c.start ? " → " + esc(fmt(c.end)) : "") : esc(t("pm.md.noDate", null, "Sem data"))}${extra}</span>
      </button>
      <span class="pm-prio pm-prio-${esc(String(c.priority || "Média").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase())}">${esc(hub.prioLabel(c.priority))}</span>
    </li>`;
  }

  function renderMyDay(host, hub) {
    const user = hub.getUser();
    const ctx = hub.identityContext();
    const meKeys = buildMeKeys(user, ctx);
    const md = buildMyDay(hub.getCards(), { meKeys, ctx, today: root.MyPlanUtils.todayIso(), isDone: c => hub.isDone(c) });
    const sec = (title, icon, list, cls = "") => `<section class="pm-md-sec ${cls}">
      <h4>${ico(icon, 15)} ${esc(title)} <span class="pill pm-tabnum">${list.length}</span></h4>
      ${list.length ? `<ul class="pm-md-list">${list.map(c => cardRow(c, hub)).join("")}</ul>` : `<p class="muted small">${esc(t("pm.md.nothing", null, "Nada por aqui."))}</p>`}
    </section>`;
    host.innerHTML = `
      <div class="pm-sec-head"><div><h3>${ico("sun", 16)} ${esc(t("pm.md.title", { name: (user?.name || "").split(" ")[0] }, "Meu Dia"))}</h3>
      <p class="muted small">${esc(user ? t("pm.md.lead", null, "Seus cartões atribuídos a você (incluindo nomes e apelidos associados), por urgência.") : t("pm.md.leadNoUser", null, "Entre na sua conta para ver os cartões atribuídos a você."))}</p></div></div>
      <div class="pm-md-grid">
        ${sec(t("pm.md.overdue", null, "Atrasados"), "alertTriangle", md.overdue, md.overdue.length ? "is-bad" : "")}
        ${sec(t("pm.md.today", null, "Hoje"), "target", md.today)}
        ${sec(t("pm.md.upcoming", null, "Próximos 7 dias"), "calendar", md.upcoming)}
        <section class="pm-md-sec">
          <h4>${ico("checkSquare", 15)} ${esc(t("pm.md.subtasks", null, "Subtarefas com prazo"))} <span class="pill pm-tabnum">${md.subtasks.length}</span></h4>
          ${md.subtasks.length ? `<ul class="pm-md-list">${md.subtasks.map(x => `<li class="pm-md-item${x.overdue ? " is-bad" : ""}"><button type="button" class="pm-md-open" data-open-card="${esc(x.card.id)}"><span class="pm-md-name">${esc(x.subtask.text)}</span><span class="pm-md-meta muted small pm-tabnum">${esc(x.card.name)} · ${esc(hub.fmtDate(x.subtask.dueDate))}</span></button></li>`).join("")}</ul>` : `<p class="muted small">${esc(t("pm.md.nothing", null, "Nada por aqui."))}</p>`}
        </section>
      </div>
      <section class="pm-md-sec pm-inbox">
        <h4>${ico("mail", 15)} ${esc(t("pm.md.inbox", null, "Caixa de entrada"))} <span class="pill pm-tabnum">${md.inbox.length}</span></h4>
        <p class="muted small">${esc(t("pm.md.inboxLead", null, "Cartões sem data, sem responsável ou fora de lista — precisam de triagem."))}</p>
        ${md.inbox.length ? `<ul class="pm-md-list">${md.inbox.slice(0, 40).map(c => cardRow(c, hub, c.source === "email" ? ` · ${esc(t("pm.md.fromEmail", null, "via e-mail"))}` : "")).join("")}</ul>` : `<p class="muted small">${ico("checkCircle")} ${esc(t("pm.md.inboxZero", null, "Caixa de entrada zerada."))}</p>`}
      </section>`;
    host.querySelectorAll("[data-open-card]").forEach(b => { b.onclick = () => hub.openCard(b.dataset.openCard); });
  }

  let portfolioCache = null;
  async function renderPortfolio(host, hub) {
    host.innerHTML = `<div class="pm-sec-head"><div><h3>${ico("briefcase", 16)} ${esc(t("pm.pf.title", null, "Roadmap do portfólio"))}</h3>
      <p class="muted small">${esc(t("pm.pf.lead", null, "Todos os seus projetos profissionais em uma linha do tempo, com saúde e próximo marco."))}</p></div>
      <button type="button" class="btn ghost small" data-pf-refresh>${ico("refresh")} ${esc(t("pm.common.refresh", null, "Atualizar"))}</button></div>
      <div class="pm-pf-body"><div class="skeleton" style="height:18px;margin:8px 0"></div><div class="skeleton" style="height:18px;margin:8px 0;width:80%"></div><div class="skeleton" style="height:18px;margin:8px 0;width:60%"></div></div>`;
    host.querySelector("[data-pf-refresh]").onclick = () => { portfolioCache = null; renderPortfolio(host, hub); };
    let projects = portfolioCache;
    if (!projects) {
      projects = await hub.loadAllProProjects();
      portfolioCache = projects;
    }
    const rows = buildPortfolio(projects, { today: root.MyPlanUtils.todayIso(), isDone: (c, data) => hub.isDone(c, data) });
    const body = host.querySelector(".pm-pf-body");
    const dated = rows.filter(r => r.start);
    if (!rows.length) { body.innerHTML = hub.emptyState("briefcase", t("pm.pf.empty", null, "Nenhum projeto profissional encontrado.")); return; }
    const U = root.MyPlanUtils;
    const minI = dated.length ? Math.min(...dated.map(r => U.isoToDayIdx(r.start))) : U.isoToDayIdx(U.todayIso());
    const maxI = dated.length ? Math.max(...dated.map(r => U.isoToDayIdx(r.end))) : minI + 30;
    const spanD = Math.max(30, maxI - minI + 1);
    const todayPct = ((U.isoToDayIdx(U.todayIso()) - minI) / spanD) * 100;
    const months = [];
    const d0 = new Date(minI * 86400000);
    for (let d = new Date(Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), 1)); d.getTime() / 86400000 <= maxI; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) {
      const pct = ((d.getTime() / 86400000 - minI) / spanD) * 100;
      if (pct >= 0) months.push({ pct, label: d.toLocaleDateString(root.MyPlanI18n?.getLang?.() || "pt-BR", { month: "short", year: "2-digit", timeZone: "UTC" }) });
    }
    const healthLbl = { green: t("pm.pf.green", null, "No prazo"), amber: t("pm.pf.amber", null, "Atenção"), red: t("pm.pf.red", null, "Crítico") };
    body.innerHTML = `
      <div class="pm-pf-roadmap" role="table" aria-label="${esc(t("pm.pf.title", null, "Roadmap do portfólio"))}">
        <div class="pm-pf-axis" role="row"><span role="columnheader">${esc(t("pm.pf.project", null, "Projeto"))}</span><div class="pm-pf-track">${months.map(m => `<span class="pm-pf-month" style="left:${m.pct}%">${esc(m.label)}</span>`).join("")}</div><span></span></div>
        ${rows.map(r => {
          const l = r.start ? ((U.isoToDayIdx(r.start) - minI) / spanD) * 100 : 0;
          const w = r.start ? Math.max(1.5, ((U.isoToDayIdx(r.end) - U.isoToDayIdx(r.start) + 1) / spanD) * 100) : 0;
          return `<div class="pm-pf-row" role="row">
            <div class="pm-pf-name" role="cell"><button type="button" class="linklike" data-pf-open="${esc(r.id)}">${esc(r.name)}</button>
              <span class="muted small pm-tabnum">${r.done}/${r.total} · ${r.progress}%${r.overdue ? ` · <b class="pm-bad">${esc(t("pm.pf.overdueN", { n: r.overdue }, `${r.overdue} atrasados`))}</b>` : ""}</span></div>
            <div class="pm-pf-track" role="cell">
              ${todayPct >= 0 && todayPct <= 100 ? `<span class="pm-pf-today" style="left:${todayPct}%" aria-hidden="true"></span>` : ""}
              ${r.start ? `<div class="pm-pf-bar pm-h-${r.health}" style="left:${l}%;width:${w}%" title="${esc(`${r.name}: ${r.start} → ${r.end} · ${healthLbl[r.health]}`)}"><span style="width:${r.progress}%"></span></div>` : `<span class="muted small">${esc(t("pm.md.noDate", null, "Sem data"))}</span>`}
              ${r.nextMilestone ? `<span class="pm-pf-ms" style="left:${((U.isoToDayIdx(r.nextMilestone.start) - minI) / spanD) * 100}%" title="${esc(r.nextMilestone.name + " · " + r.nextMilestone.start)}">${ico("flag", 12)}</span>` : ""}
            </div>
            <span class="pm-health pm-h-${r.health}" role="cell">${esc(healthLbl[r.health])}</span>
          </div>`;
        }).join("")}
      </div>`;
    body.querySelectorAll("[data-pf-open]").forEach(b => { b.onclick = () => hub.openProject(b.dataset.pfOpen); });
  }

  return Object.assign({}, engine, { renderMyDay, renderPortfolio, clearCache: () => { portfolioCache = null; } });
});
