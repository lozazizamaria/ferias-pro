/* ==========================================================================
   My Plan — Filtros da Central de Gestão (Modo Profissional).
   Um único conjunto de filtros aplicado a TODAS as abas da Gestão
   (Meu Dia, Portfólio, Capacidade, Riscos & Decisões, Modelos, IA, Lixeira):
   · Responsável: todos os usuários, só os meus cartões ou uma pessoa
   · Projeto, situação, prioridade, tipo, prazo e etiquetas
   O motor (`filterCards`) é puro e testável em Node; a UI só é montada no
   navegador. Lazy: loadLazyModule("hubFilters").
   ========================================================================== */
(function (root, factory) {
  let IR = root && root.MyPlanIdentityResolver;
  if (!IR && typeof module !== "undefined" && typeof require === "function") {
    try { IR = require("./user-identity-resolver.js"); } catch {}
  }
  const api = factory(root, IR);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root && root.document) root.MyPlanHubFilters = api;
})(typeof window !== "undefined" ? window : globalThis, function (root, IR) {
  "use strict";

  const norm = s => (IR ? IR.normalizeText(s) : String(s == null ? "" : s).toLowerCase().trim());

  function dIdx(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
    return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) : null;
  }

  /** Filtros neutros: nada escondido. */
  function defaults() {
    return {
      scope: "all",       // all | me | person
      person: "",         // chave do responsável quando scope === "person"
      project: "all",     // all | <tripId>
      status: "all",      // all | open | done
      priority: "all",    // all | Alta | Média | Baixa
      type: "all",        // all | <tipo do cartão>
      due: "all",         // all | overdue | d7 | d30 | nodate
      tag: "all"          // all | <etiqueta>
    };
  }

  function isActive(f) {
    const d = defaults();
    return Object.keys(d).some(k => String((f || {})[k] ?? d[k]) !== String(d[k]));
  }

  function activeCount(f) {
    const d = defaults();
    return Object.keys(d).filter(k => k !== "person" && String((f || {})[k] ?? d[k]) !== String(d[k])).length;
  }

  /** Nomes de responsáveis de um cartão (lista moderna ou campo legado). */
  function assigneeNames(card) {
    const list = Array.isArray(card?.assigneesList) && card.assigneesList.length
      ? card.assigneesList.map(x => (x && typeof x === "object" ? x.name : x))
      : (card?.assignee ? [card.assignee] : []);
    return list.map(x => String(x == null ? "" : x).trim()).filter(Boolean);
  }

  /** Conjunto de chaves que representam o usuário atual (nome, e-mails e apelidos do grupo). */
  function meKeysFor(user, ctx) {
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
    if (user) {
      add(user.name);
      add(user.nickname);
      add(user.email);
      (Array.isArray(user.secondaryEmails) ? user.secondaryEmails : []).forEach(e => add(e && typeof e === "object" ? e.email : e));
    }
    return keys;
  }

  /** Chaves canônicas de um responsável (para comparar pessoas associadas). */
  function personKeys(raw, ctx) {
    const out = new Set();
    const k = norm(raw);
    if (k) out.add(k);
    if (IR && ctx) {
      const r = IR.resolveCanonicalUser(raw, ctx);
      if (r?.canonicalKey) out.add(r.canonicalKey);
      if (r?.canonicalName) out.add(norm(r.canonicalName));
    }
    return out;
  }

  function matchesPerson(card, wanted, ctx) {
    if (!wanted || !wanted.size) return false;
    return assigneeNames(card).some(n => {
      const ks = personKeys(n, ctx);
      for (const k of ks) if (wanted.has(k)) return true;
      return false;
    });
  }

  /**
   * Aplica os filtros a uma lista de cartões.
   * opts: { user, ctx, today, isDone(card), tripIdOf(card) }
   */
  function filterCards(cards, filters, opts = {}) {
    const f = Object.assign(defaults(), filters || {});
    const list = Array.isArray(cards) ? cards : [];
    if (!isActive(f)) return list.slice();

    const ctx = opts.ctx || null;
    const isDone = typeof opts.isDone === "function" ? opts.isDone : (c => Boolean(c && c.completed));
    const tripIdOf = typeof opts.tripIdOf === "function" ? opts.tripIdOf : (c => (c && (c.__tripId || c.tripId)) || "");
    const today = dIdx(opts.today) ?? Math.round(Date.now() / 86400000);
    const mine = f.scope === "me" ? meKeysFor(opts.user, ctx) : null;
    const who = f.scope === "person" ? personKeys(f.person, ctx) : null;
    const wantTag = f.tag === "all" ? "" : norm(f.tag);
    const wantType = f.type === "all" ? "" : norm(f.type);
    const wantPrio = f.priority === "all" ? "" : norm(f.priority);

    return list.filter(c => {
      if (!c) return false;

      if (f.scope === "me" && !matchesPerson(c, mine, ctx)) return false;
      if (f.scope === "person" && !matchesPerson(c, who, ctx)) return false;
      if (f.scope === "unassigned" && assigneeNames(c).length) return false;

      if (f.project !== "all" && String(tripIdOf(c)) !== String(f.project)) return false;

      const done = isDone(c);
      if (f.status === "open" && done) return false;
      if (f.status === "done" && !done) return false;

      if (wantPrio && norm(c.priority || "Média") !== wantPrio) return false;
      if (wantType && norm(c.type) !== wantType) return false;

      if (wantTag) {
        const tags = Array.isArray(c.tags) ? c.tags : (c.tag ? [c.tag] : []);
        if (!tags.some(tg => norm(tg && typeof tg === "object" ? tg.name : tg) === wantTag)) return false;
      }

      if (f.due !== "all") {
        const ref = dIdx(c.deadline) ?? dIdx(c.end) ?? dIdx(c.start);
        if (f.due === "nodate") { if (ref != null) return false; }
        else if (ref == null) return false;
        else if (f.due === "overdue") { if (ref >= today || done) return false; }
        else if (f.due === "d7") { if (ref < today || ref > today + 7) return false; }
        else if (f.due === "d30") { if (ref < today || ref > today + 30) return false; }
      }

      return true;
    });
  }

  /** Opções disponíveis nos seletores, derivadas dos cartões reais. */
  function buildOptions(cards, trips, ctx) {
    const people = new Map();   // chave canônica -> rótulo exibido
    const types = new Set();
    const tags = new Set();
    (Array.isArray(cards) ? cards : []).forEach(c => {
      if (!c) return;
      assigneeNames(c).forEach(n => {
        let label = n;
        let key = norm(n);
        if (IR && ctx) {
          const r = IR.resolveCanonicalUser(n, ctx);
          if (r?.canonicalName) label = r.canonicalName;
          if (r?.canonicalKey) key = r.canonicalKey;
        }
        if (key && !people.has(key)) people.set(key, label);
      });
      if (c.type) types.add(String(c.type));
      (Array.isArray(c.tags) ? c.tags : (c.tag ? [c.tag] : [])).forEach(tg => {
        const v = String((tg && typeof tg === "object" ? tg.name : tg) || "").trim();
        if (v) tags.add(v);
      });
    });
    const coll = (a, b) => String(a).localeCompare(String(b), "pt-BR");
    return {
      people: [...people.entries()].map(([key, label]) => ({ key, label })).sort((a, b) => coll(a.label, b.label)),
      types: [...types].sort(coll),
      tags: [...tags].sort(coll),
      projects: (Array.isArray(trips) ? trips : []).map(tr => ({ id: tr?.id || "", label: tr?.data?.name || tr?.name || tr?.id || "" })).filter(x => x.id)
    };
  }

  const engine = { defaults, isActive, activeCount, filterCards, buildOptions, assigneeNames, meKeysFor };
  if (!root || !root.document) return engine;

  /* ======================= UI ======================= */
  const t = (k, v, fb) => (root.MyPlanI18n ? root.MyPlanI18n.t(k, v || null, fb) : fb);
  const esc = s => root.MyPlanUtils.esc(s);
  const ico = (n, s = 15) => root.MyPlanIcons.icon(n, s);

  function opt(value, label, cur) {
    return `<option value="${esc(value)}"${String(cur) === String(value) ? " selected" : ""}>${esc(label)}</option>`;
  }

  function fieldsHtml(f, options) {
    const row = (id, labelTxt, inner) => `<label class="pm-hf-row"><span class="pm-hf-lbl">${esc(labelTxt)}</span>${inner}</label>`;
    const scopeSel = `<select class="input small" data-hf="scope">
      ${opt("all", t("pm.hf.scope.all", null, "Todos os usuários"), f.scope)}
      ${opt("me", t("pm.hf.scope.me", null, "Somente meus cartões"), f.scope)}
      ${opt("person", t("pm.hf.scope.person", null, "Uma pessoa específica"), f.scope)}
      ${opt("unassigned", t("pm.hf.scope.unassigned", null, "Sem responsável"), f.scope)}
    </select>`;
    const personSel = `<select class="input small" data-hf="person"${f.scope === "person" ? "" : " disabled"}>
      ${options.people.length ? options.people.map(p => opt(p.key, p.label, f.person)).join("") : opt("", t("pm.hf.noPeople", null, "Nenhum responsável"), "")}
    </select>`;
    return `
      ${row("scope", t("pm.hf.scope.title", null, "Responsável"), scopeSel)}
      ${row("person", t("pm.hf.person", null, "Pessoa"), personSel)}
      ${options.projects.length > 1 ? row("project", t("pm.hf.project", null, "Projeto"), `<select class="input small" data-hf="project">${opt("all", t("pm.hf.allProjects", null, "Todos os projetos"), f.project)}${options.projects.map(p => opt(p.id, p.label, f.project)).join("")}</select>`) : ""}
      ${row("status", t("pm.hf.status", null, "Situação"), `<select class="input small" data-hf="status">
        ${opt("all", t("pm.hf.statusAll", null, "Tudo"), f.status)}
        ${opt("open", t("pm.hf.statusOpen", null, "Em aberto"), f.status)}
        ${opt("done", t("pm.hf.statusDone", null, "Concluídos"), f.status)}
      </select>`)}
      ${row("priority", t("pm.hf.priority", null, "Prioridade"), `<select class="input small" data-hf="priority">
        ${opt("all", t("pm.hf.any", null, "Qualquer"), f.priority)}
        ${["Alta", "Média", "Baixa"].map(p => opt(p, t(`pm.prio.${norm(p)}`, null, p), f.priority)).join("")}
      </select>`)}
      ${options.types.length ? row("type", t("pm.hf.type", null, "Tipo"), `<select class="input small" data-hf="type">${opt("all", t("pm.hf.any", null, "Qualquer"), f.type)}${options.types.map(x => opt(x, x, f.type)).join("")}</select>`) : ""}
      ${row("due", t("pm.hf.due", null, "Prazo"), `<select class="input small" data-hf="due">
        ${opt("all", t("pm.hf.any", null, "Qualquer"), f.due)}
        ${opt("overdue", t("pm.hf.dueOverdue", null, "Atrasados"), f.due)}
        ${opt("d7", t("pm.hf.due7", null, "Próximos 7 dias"), f.due)}
        ${opt("d30", t("pm.hf.due30", null, "Próximos 30 dias"), f.due)}
        ${opt("nodate", t("pm.hf.dueNone", null, "Sem data"), f.due)}
      </select>`)}
      ${options.tags.length ? row("tag", t("pm.hf.tag", null, "Etiqueta"), `<select class="input small" data-hf="tag">${opt("all", t("pm.hf.any", null, "Qualquer"), f.tag)}${options.tags.map(x => opt(x, x, f.tag)).join("")}</select>`) : ""}`;
  }

  /**
   * Monta o botão "Filtros" + menu suspenso (portado pela camada global).
   * host: elemento onde o botão é inserido. ctl: { get(), set(patch), reset(), options() }
   */
  function mountButton(host, ctl) {
    if (!host) return null;
    host.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.className = "pm-dd pm-hf";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn ghost small pm-dd-trigger pm-hf-trigger";
    btn.setAttribute("aria-haspopup", "true");
    btn.setAttribute("aria-expanded", "false");

    const menu = document.createElement("div");
    menu.className = "pm-dd-menu pm-hf-menu";
    menu.hidden = true;
    menu.setAttribute("role", "dialog");
    menu.setAttribute("aria-label", t("pm.hf.title", null, "Filtros da Gestão"));

    const paint = () => {
      const f = ctl.get();
      const n = activeCount(f);
      btn.innerHTML = `${ico("filter", 15)} <span>${esc(t("pm.hf.btn", null, "Filtros"))}</span>${n ? ` <span class="pill pm-tabnum pm-hf-badge">${n}</span>` : ""}`;
      btn.classList.toggle("is-on", n > 0);
      btn.title = n
        ? t("pm.hf.btnOnTitle", { n }, `${n} filtro(s) ativo(s) — clique para ajustar`)
        : t("pm.hf.btnTitle", null, "Filtrar todas as abas da Gestão por responsável, projeto, situação, prioridade, prazo e etiquetas");
    };

    const paintMenu = () => {
      const f = ctl.get();
      menu.innerHTML = `
        <div class="pm-hf-head">${ico("filter", 15)} <strong>${esc(t("pm.hf.title", null, "Filtros da Gestão"))}</strong></div>
        <p class="muted small pm-hf-lead">${esc(t("pm.hf.lead", null, "Valem para todas as abas desta central."))}</p>
        <div class="pm-hf-grid">${fieldsHtml(f, ctl.options())}</div>
        <div class="pm-hf-foot">
          <button type="button" class="btn ghost small" data-hf-clear>${ico("rotateCcw", 14)} ${esc(t("pm.hf.clear", null, "Limpar filtros"))}</button>
          <button type="button" class="btn small" data-hf-close>${esc(t("pm.common.done", null, "Pronto"))}</button>
        </div>`;
      menu.querySelectorAll("[data-hf]").forEach(sel => {
        sel.onchange = () => {
          const patch = { [sel.dataset.hf]: sel.value };
          if (sel.dataset.hf === "scope" && sel.value === "person" && !ctl.get().person) {
            const first = ctl.options().people[0];
            if (first) patch.person = first.key;
          }
          ctl.set(patch);
          paint();
          paintMenu();
        };
      });
      menu.querySelector("[data-hf-clear]").onclick = () => { ctl.reset(); paint(); paintMenu(); };
      menu.querySelector("[data-hf-close]").onclick = () => closeMenu();
    };

    const closeMenu = () => {
      if (root.MyPlanPortalLayer) root.MyPlanPortalLayer.closeFloatingMenu(menu);
      else menu.hidden = true;
      btn.setAttribute("aria-expanded", "false");
    };

    btn.onclick = () => {
      if (!menu.hidden) { closeMenu(); return; }
      paintMenu();
      if (root.MyPlanPortalLayer) root.MyPlanPortalLayer.openFloatingMenu(btn, menu, { hostClass: "pm-dd-host", align: "right" });
      else menu.hidden = false;
      btn.setAttribute("aria-expanded", "true");
    };

    paint();
    wrap.appendChild(btn);
    wrap.appendChild(menu);
    host.appendChild(wrap);
    return { refresh: paint, close: closeMenu };
  }

  return Object.assign(engine, { mountButton });
});
