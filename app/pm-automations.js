/* ==========================================================================
   Ziza — Automações no-code (Modo Profissional).
   Gatilhos: cartão criado · movido de lista · concluído · prazo próximo ·
   responsável alterado · checklist concluído. Ações encadeáveis com
   proteção anti-loop (cada regra dispara no máximo 1× por cartão por execução,
   profundidade máxima de cascata e chave de deduplicação persistente).
   Motor puro exportado para Node (testes) + UI carregada sob demanda.
   ========================================================================== */
(function (root, factory) {
  const api = factory(root);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root && root.document) root.MyPlanAutomations = api;
})(typeof window !== "undefined" ? window : globalThis, function (root) {
  "use strict";

  const TRIGGERS = ["card_created", "card_moved", "card_completed", "due_soon", "assignee_changed", "checklist_completed"];
  const ACTIONS = ["move_to_column", "set_priority", "add_tag", "assign", "set_progress", "mark_complete", "add_subtask", "shift_dates", "create_followup", "notify"];
  const PRIORITIES = ["Crítica", "Alta", "Média", "Baixa"];
  const MAX_DEPTH = 5;
  const MAX_ACTIONS_PER_RUN = 200;
  const LOG_CAP = 200;
  const FIRED_KEYS_CAP = 500;

  /* ---------------- Datas ---------------- */
  function dIdx(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
    return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) : null;
  }
  function dIso(idx) {
    const d = new Date(idx * 86400000);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
  }
  function localToday(now) {
    const d = now instanceof Date ? now : new Date(now || Date.now());
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  const fold = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
  const rid = () => "r_" + Math.random().toString(36).slice(2, 10);

  /* ---------------- Snapshot (mesmo formato de MyPlanUtils.snapshotCards) ---------------- */
  function snapshotCards(data) {
    const out = {};
    (Array.isArray(data?.activities) ? data.activities : []).forEach(a => {
      if (!a || !a.id) return;
      out[a.id] = {
        columnId: a.columnId || "",
        start: a.start || "",
        end: a.end || "",
        completed: Boolean(a.completed),
        progress: Number(a.progress) || 0,
        priority: a.priority || "",
        assignees: (Array.isArray(a.assigneesList) ? a.assigneesList : []).map(x => String(x?.name || x || "")).filter(Boolean).sort(),
        tags: Array.isArray(a.tags) ? [...a.tags].sort() : [],
        subDone: Array.isArray(a.subtasks) ? a.subtasks.filter(s => s && s.done).length : 0,
        subTotal: Array.isArray(a.subtasks) ? a.subtasks.length : 0
      };
    });
    return out;
  }
  function snapDone(s, doneColId) {
    return Boolean(s && (s.completed || (doneColId && s.columnId === doneColId)));
  }

  /* ---------------- Normalização ---------------- */
  function normalizeRule(r) {
    const src = r && typeof r === "object" ? r : {};
    const trigger = src.trigger && typeof src.trigger === "object" ? src.trigger : { type: src.trigger };
    const type = TRIGGERS.includes(trigger.type) ? trigger.type : "card_created";
    const actions = (Array.isArray(src.actions) ? src.actions : [])
      .filter(a => a && ACTIONS.includes(a.type))
      .slice(0, 8)
      .map(a => ({ type: a.type, value: a.value == null ? "" : String(a.value).slice(0, 200), extra: a.extra == null ? "" : String(a.extra).slice(0, 40) }));
    const filter = src.filter && typeof src.filter === "object" ? src.filter : {};
    return {
      id: String(src.id || rid()),
      name: String(src.name || "").slice(0, 120),
      presetKey: src.presetKey ? String(src.presetKey) : "",
      enabled: src.enabled !== false,
      trigger: {
        type,
        columnId: String(trigger.columnId || ""),
        days: Math.max(0, Math.min(60, Number.isFinite(Number(trigger.days)) && trigger.days !== "" ? Number(trigger.days) : 2)),
        assignee: String(trigger.assignee || "")
      },
      filter: { priority: PRIORITIES.includes(filter.priority) ? filter.priority : "", tag: String(filter.tag || "").slice(0, 60), type: String(filter.type || "") },
      actions,
      runs: Number(src.runs) || 0,
      lastRunAt: src.lastRunAt || "",
      firedKeys: Array.isArray(src.firedKeys) ? src.firedKeys.slice(-FIRED_KEYS_CAP).map(String) : [],
      createdAt: src.createdAt || ""
    };
  }

  /* ---------------- Detecção de eventos ---------------- */
  function diffEvents(prev, next, doneColId) {
    const evs = [];
    Object.keys(next || {}).forEach(id => {
      const n = next[id];
      const p = prev ? prev[id] : null;
      if (!p) { evs.push({ type: "card_created", cardId: id }); return; }
      if (p.columnId !== n.columnId) evs.push({ type: "card_moved", cardId: id, from: p.columnId, to: n.columnId });
      if (!snapDone(p, doneColId) && snapDone(n, doneColId)) evs.push({ type: "card_completed", cardId: id });
      if (p.assignees.join("|") !== n.assignees.join("|")) {
        const added = n.assignees.filter(x => !p.assignees.includes(x));
        evs.push({ type: "assignee_changed", cardId: id, added });
      }
      if (n.subTotal > 0 && n.subDone === n.subTotal && !(p.subTotal > 0 && p.subDone === p.subTotal)) evs.push({ type: "checklist_completed", cardId: id });
    });
    return evs;
  }

  function dueSoonEvents(cards, rules, today, doneColId) {
    const t0 = dIdx(today);
    const evs = [];
    if (t0 == null) return evs;
    rules.filter(r => r.enabled && r.trigger.type === "due_soon").forEach(r => {
      cards.forEach(c => {
        if (!c || !c.id || c.archived) return;
        const due = dIdx(c.end || c.start);
        if (due == null) return;
        if (c.completed || (doneColId && c.columnId === doneColId)) return;
        const left = due - t0;
        if (left < 0 || left > r.trigger.days) return;
        evs.push({ type: "due_soon", cardId: c.id, ruleId: r.id, key: `${c.id}@${c.end || c.start}` });
      });
    });
    return evs;
  }

  function matchesFilter(rule, card) {
    const f = rule.filter || {};
    if (f.priority && card.priority !== f.priority) return false;
    if (f.type && String(card.type || "") !== f.type) return false;
    if (f.tag && !(Array.isArray(card.tags) ? card.tags : []).some(tg => fold(tg) === fold(f.tag))) return false;
    return true;
  }

  function triggerMatches(rule, ev) {
    if (rule.trigger.type !== ev.type) return false;
    if (ev.type === "card_moved" && rule.trigger.columnId && rule.trigger.columnId !== ev.to) return false;
    if (ev.type === "assignee_changed" && rule.trigger.assignee && !(ev.added || []).some(n => fold(n) === fold(rule.trigger.assignee))) return false;
    if (ev.type === "due_soon" && ev.ruleId !== rule.id) return false;
    return true;
  }

  /* ---------------- Ações ---------------- */
  function applyAction(action, card, ctx) {
    const { data, doneColId, uid, today } = ctx;
    switch (action.type) {
      case "move_to_column": {
        const col = (ctx.columns || []).find(c => c.id === action.value);
        if (!col || card.columnId === col.id) return false;
        if (card.columnId !== doneColId) card.prevColumnId = card.columnId;
        card.columnId = col.id;
        return true;
      }
      case "set_priority":
        if (!PRIORITIES.includes(action.value) || card.priority === action.value) return false;
        card.priority = action.value;
        return true;
      case "add_tag": {
        const tag = String(action.value || "").trim();
        if (!tag) return false;
        if (!Array.isArray(card.tags)) card.tags = [];
        if (card.tags.some(x => fold(x) === fold(tag))) return false;
        card.tags.push(tag);
        return true;
      }
      case "assign": {
        const name = String(action.value || "").trim();
        if (!name) return false;
        if (!Array.isArray(card.assigneesList)) card.assigneesList = [];
        if (card.assigneesList.some(x => fold(x?.name || x) === fold(name))) return false;
        card.assigneesList.push({ name, travels: false });
        // v219 (A-21): espelho legado acompanha o primeiro responsável
        card.assignee = String(card.assigneesList[0]?.name || card.assigneesList[0] || name);
        return true;
      }
      case "set_progress": {
        const v = Math.max(0, Math.min(100, Math.round(Number(action.value) || 0)));
        if ((Number(card.progress) || 0) === v) return false;
        card.progress = v;
        return true;
      }
      case "mark_complete": {
        if (card.completed && (!doneColId || card.columnId === doneColId)) return false;
        card.prevProgress = Number(card.progress) || 0;
        card.completed = true;
        card.progress = 100;
        if (doneColId && card.columnId !== doneColId) { card.prevColumnId = card.columnId; card.columnId = doneColId; }
        return true;
      }
      case "add_subtask": {
        const text = String(action.value || "").trim().slice(0, 200);
        if (!text) return false;
        if (!Array.isArray(card.subtasks)) card.subtasks = [];
        if (card.subtasks.some(s => fold(s?.text) === fold(text))) return false;
        card.subtasks.push({ id: uid(), text, done: false });
        return true;
      }
      case "shift_dates": {
        const n = Math.round(Number(action.value) || 0);
        if (!n || !card.start) return false;
        const s = dIdx(card.start);
        const e = dIdx(card.end || card.start);
        card.start = dIso(s + n);
        card.end = dIso((e == null ? s : e) + n);
        return true;
      }
      case "create_followup": {
        const offset = Math.round(Number(action.extra) || 7);
        const base = dIdx(card.end || card.start) ?? dIdx(today);
        const name = String(action.value || "").trim() || `${card.name || ""} — follow-up`;
        const nc = {
          id: uid(),
          name: name.slice(0, 200),
          type: card.type || "Tarefa",
          columnId: card.prevColumnId && card.prevColumnId !== doneColId ? card.prevColumnId : ((ctx.columns || []).find(c => c.id !== doneColId)?.id || card.columnId || ""),
          start: dIso(base + offset),
          end: dIso(base + offset),
          priority: card.priority || "Média",
          progress: 0,
          completed: false,
          assigneesList: (Array.isArray(card.assigneesList) ? card.assigneesList : []).map(a => ({ name: a?.name || String(a || ""), travels: false })).filter(a => a.name),
          tags: Array.isArray(card.tags) ? [...card.tags] : [],
          subtasks: [],
          attachments: [],
          deps: [{ id: card.id, type: "FS", lag: Math.max(0, offset - 1) }],
          createdAt: ctx.nowIso,
          source: "automation"
        };
        data.activities.push(nc);
        return true;
      }
      case "notify":
        ctx.notices.push(String(action.value || "").trim() || (card.name || ""));
        return true;
      default:
        return false;
    }
  }

  /**
   * Executa as automações de um projeto.
   * @param data   trip.data (mutado in-place)
   * @param prev   snapshot anterior ao salvamento (null = sem eventos de diff)
   * @param opts   { now, columns, uid, events, includeDueSoon }
   * @returns { fired:[{ruleId,cardId,trigger,actions}], changed, depth, truncated, notices }
   */
  function runAutomations(data, prev, opts = {}) {
    const result = { fired: [], changed: false, depth: 0, truncated: false, notices: [] };
    if (!data || !Array.isArray(data.automations) || !data.automations.length) return result;
    if (!Array.isArray(data.activities)) return result;
    data.automations = data.automations.map(normalizeRule);
    const rules = data.automations.filter(r => r.enabled && r.actions.length);
    if (!rules.length) return result;
    const now = opts.now instanceof Date ? opts.now : new Date(opts.now || Date.now());
    const today = opts.today || localToday(now);
    const doneColId = String(data.params?.doneColumnId || "");
    const ctx = {
      data,
      doneColId,
      today,
      nowIso: now.toISOString(),
      columns: Array.isArray(opts.columns) && opts.columns.length ? opts.columns : (Array.isArray(data.columns) ? data.columns : []),
      uid: typeof opts.uid === "function" ? opts.uid : () => "c_" + Math.random().toString(36).slice(2, 10),
      notices: result.notices
    };
    const firedPairs = new Set();
    let actionsRun = 0;
    let before = prev ? snapshotCards(data) : null;
    let events = Array.isArray(opts.events) ? opts.events.slice() : (prev ? diffEvents(prev, before, doneColId) : []);
    if (opts.includeDueSoon) events = events.concat(dueSoonEvents(data.activities, rules, today, doneColId));
    if (!before) before = snapshotCards(data);

    for (let depth = 0; depth < MAX_DEPTH && events.length; depth++) {
      result.depth = depth + 1;
      let mutated = false;
      for (const ev of events) {
        const card = data.activities.find(c => c && c.id === ev.cardId);
        if (!card || card.archived) continue;
        for (const rule of rules) {
          if (!triggerMatches(rule, ev) || !matchesFilter(rule, card)) continue;
          const pair = `${rule.id}::${card.id}`;
          if (firedPairs.has(pair)) continue;
          if (ev.key && rule.firedKeys.includes(ev.key)) continue;
          // Ação criada por automação não dispara "card_created" da própria regra que a criou
          if (ev.type === "card_created" && card.source === "automation" && card.createdByRule === rule.id) continue;
          firedPairs.add(pair);
          const done = [];
          for (const action of rule.actions) {
            if (actionsRun >= MAX_ACTIONS_PER_RUN) { result.truncated = true; break; }
            const lenBefore = data.activities.length;
            if (applyAction(action, card, ctx)) {
              actionsRun++;
              done.push(action.type);
              if (action.type !== "notify") mutated = true;
              if (data.activities.length > lenBefore) data.activities[data.activities.length - 1].createdByRule = rule.id;
            }
          }
          if (ev.key) {
            rule.firedKeys.push(ev.key);
            if (rule.firedKeys.length > FIRED_KEYS_CAP) rule.firedKeys = rule.firedKeys.slice(-FIRED_KEYS_CAP);
            result.changed = true;
          }
          if (!done.length) continue;
          rule.runs += 1;
          rule.lastRunAt = ctx.nowIso;
          result.changed = true;
          result.fired.push({ ruleId: rule.id, ruleName: rule.name, cardId: card.id, cardName: card.name || "", trigger: ev.type, actions: done, depth: depth + 1 });
        }
        if (result.truncated) break;
      }
      if (!mutated || result.truncated) { events = []; break; }
      const after = snapshotCards(data);
      events = diffEvents(before, after, doneColId);
      before = after;
      if (depth === MAX_DEPTH - 1 && events.length) result.truncated = true;
    }

    if (result.fired.length) {
      if (!Array.isArray(data.automationLog)) data.automationLog = [];
      result.fired.forEach(f => data.automationLog.push({ at: ctx.nowIso, ruleId: f.ruleId, ruleName: f.ruleName, cardId: f.cardId, cardName: f.cardName, trigger: f.trigger, actions: f.actions }));
      if (data.automationLog.length > LOG_CAP) data.automationLog = data.automationLog.slice(-LOG_CAP);
    }
    return result;
  }

  /* ---------------- Modelos prontos ---------------- */
  const PRESETS = [
    { key: "checklistDone", trigger: { type: "checklist_completed" }, actions: [{ type: "mark_complete" }] },
    { key: "dueSoonHigh", trigger: { type: "due_soon", days: 2 }, actions: [{ type: "set_priority", value: "Alta" }, { type: "notify", value: "" }] },
    { key: "doneProgress", trigger: { type: "card_completed" }, actions: [{ type: "set_progress", value: "100" }] },
    { key: "doneFollowup", trigger: { type: "card_completed" }, filter: { tag: "Follow-up" }, actions: [{ type: "create_followup", value: "", extra: "7" }] },
    { key: "newCardTriage", trigger: { type: "card_created" }, actions: [{ type: "add_tag", value: "Triagem", valueKey: "pm.auto.preset.newCardTriage.tag" }, { type: "add_subtask", value: "", valueKey: "pm.auto.preset.newCardTriage.subtask" }] },
    { key: "assigneeNotify", trigger: { type: "assignee_changed" }, actions: [{ type: "notify", value: "" }] }
  ];

  /* ======================================================================
     UI (somente navegador)
     ====================================================================== */
  const t = (k, v, fb) => (root.MyPlanI18n ? root.MyPlanI18n.t(k, v || null, fb) : fb);
  const U = () => root.MyPlanUtils || {};
  const esc = s => (U().esc ? U().esc(s) : String(s == null ? "" : s));
  const ico = (n, s = 15) => (root.MyPlanIcons ? root.MyPlanIcons.icon(n, s) : "");
  const C = () => root.MyPlanHubCore || {};

  const trigLabel = type => t(`pm.auto.trig.${type}`, null, type);
  const actLabel = type => t(`pm.auto.act.${type}`, null, type);
  const prioLabel = p => t(`pm.prio.${fold(p)}`, null, p);

  function columnsOf(data) {
    return Array.isArray(data?.columns) && data.columns.length ? data.columns : (C().getMergedColumns?.() || []);
  }

  function describeRule(r, cols) {
    const colName = id => cols.find(c => c.id === id)?.title || id;
    let trig = trigLabel(r.trigger.type);
    if (r.trigger.type === "card_moved" && r.trigger.columnId) trig += ` → ${colName(r.trigger.columnId)}`;
    if (r.trigger.type === "due_soon") trig += ` (${t("pm.auto.daysN", { n: r.trigger.days }, `${r.trigger.days} dias`)})`;
    if (r.trigger.type === "assignee_changed" && r.trigger.assignee) trig += `: ${r.trigger.assignee}`;
    const acts = r.actions.map(a => {
      let s = actLabel(a.type);
      if (a.type === "move_to_column") s += `: ${colName(a.value)}`;
      else if (a.type === "set_priority") s += `: ${prioLabel(a.value)}`;
      else if (a.type === "set_progress") s += `: ${a.value}%`;
      else if (a.type === "shift_dates") s += `: ${Number(a.value) > 0 ? "+" : ""}${a.value}d`;
      else if (a.type === "create_followup") s += ` (+${a.extra || 7}d)`;
      else if (a.value && a.type !== "notify") s += `: ${a.value}`;
      return s;
    });
    return { trig, acts: acts.join(" · ") };
  }

  function presetToRule(p) {
    const rule = normalizeRule({
      name: t(`pm.auto.preset.${p.key}.name`, null, p.key),
      presetKey: p.key,
      trigger: p.trigger,
      filter: p.filter || {},
      actions: p.actions.map(a => ({ type: a.type, extra: a.extra, value: a.valueKey ? t(a.valueKey, null, a.value) : a.value }))
    });
    return rule;
  }

  let editing = null;

  function render(host, hub) {
    const data = hub.getData();
    if (!data) { host.innerHTML = hub.emptyState("zap", t("pm.common.noProject", null, "Abra um projeto profissional para usar este recurso.")); return; }
    const viewer = hub.isViewer();
    const cols = columnsOf(data);
    const rules = (Array.isArray(data.automations) ? data.automations : []).map(normalizeRule);
    const log = (Array.isArray(data.automationLog) ? data.automationLog : []).slice(-30).reverse();
    const ruleHtml = r => {
      const d = describeRule(r, cols);
      return `<div class="pm-auto-rule${r.enabled ? "" : " is-off"}" data-rule="${esc(r.id)}">
        <label class="pm-switch" title="${esc(t("pm.auto.toggle", null, "Ativar/desativar"))}"><input type="checkbox" data-rule-toggle="${esc(r.id)}" ${r.enabled ? "checked" : ""} ${viewer ? "disabled" : ""} aria-label="${esc(t("pm.auto.toggle", null, "Ativar/desativar"))}: ${esc(r.name || d.trig)}"><span></span></label>
        <div class="pm-auto-desc">
          <strong>${esc(r.name || d.trig)}</strong>
          <span class="muted small">${esc(t("pm.auto.when", null, "Quando"))}: ${esc(d.trig)}</span>
          <span class="muted small">${esc(t("pm.auto.then", null, "Então"))}: ${esc(d.acts || "—")}</span>
          <span class="muted small pm-tabnum">${esc(t("pm.auto.runs", { n: r.runs }, `${r.runs} execuções`))}</span>
        </div>
        ${viewer ? "<span></span>" : `<div class="pm-row">
          <button type="button" class="btn ghost small" data-rule-edit="${esc(r.id)}" aria-label="${esc(t("pm.common.edit", null, "Editar"))}">${ico("edit")}</button>
          <button type="button" class="btn ghost small" data-rule-del="${esc(r.id)}" aria-label="${esc(t("pm.common.delete", null, "Excluir"))}">${ico("trash")}</button>
        </div>`}
      </div>`;
    };
    host.innerHTML = `
      <div class="pm-sec-head">
        <div><h3>${ico("zap", 16)} ${esc(t("pm.auto.title", null, "Automações"))}</h3>
        <p class="muted small">${esc(t("pm.auto.lead", null, "Regras \"quando… então…\" executadas a cada alteração do projeto. Cada regra dispara no máximo uma vez por cartão em cada alteração, evitando loops."))}</p></div>
        ${viewer ? "" : `<button type="button" class="btn primary small" data-rule-new>${ico("plus")} ${esc(t("pm.auto.new", null, "Nova regra"))}</button>`}
      </div>
      <div id="pmAutoBuilder"></div>
      <div class="pm-auto-list">${rules.length ? rules.map(ruleHtml).join("") : hub.emptyState("zap", t("pm.auto.empty", null, "Nenhuma automação ainda. Comece por um modelo pronto abaixo."))}</div>
      ${viewer ? "" : `<h4 class="pm-sub">${esc(t("pm.auto.presets", null, "Modelos prontos"))}</h4>
      <div class="pm-preset-grid">${PRESETS.map(p => `<button type="button" class="pm-preset" data-preset="${esc(p.key)}"><strong>${esc(t(`pm.auto.preset.${p.key}.name`, null, p.key))}</strong><span class="muted small">${esc(t(`pm.auto.preset.${p.key}.desc`, null, ""))}</span></button>`).join("")}</div>`}
      <h4 class="pm-sub">${esc(t("pm.auto.log", null, "Histórico recente"))}</h4>
      ${log.length ? `<ul class="pm-log">${log.map(l => `<li><span class="muted pm-tabnum">${esc(hub.fmtDate(String(l.at || "").slice(0, 10)))}</span><span><strong>${esc(l.ruleName || trigLabel(l.trigger))}</strong> — ${esc(l.cardName || "")} <span class="muted">(${esc((l.actions || []).map(actLabel).join(", "))})</span></span></li>`).join("")}</ul>` : `<p class="muted small">${esc(t("pm.auto.logEmpty", null, "Nenhuma execução registrada."))}</p>`}`;

    const persist = (msg) => {
      data.automations = rules;
      hub.save(msg || null);
      if (rules.some(r => r.enabled && r.trigger.type === "due_soon")) tick();
      render(host, hub);
    };
    host.querySelector("[data-rule-new]")?.addEventListener("click", () => openBuilder(host, hub, normalizeRule({}), rules, persist));
    host.querySelectorAll("[data-preset]").forEach(b => {
      b.onclick = () => openBuilder(host, hub, presetToRule(PRESETS.find(p => p.key === b.dataset.preset)), rules, persist);
    });
    host.querySelectorAll("[data-rule-edit]").forEach(b => {
      b.onclick = () => openBuilder(host, hub, normalizeRule(JSON.parse(JSON.stringify(rules.find(r => r.id === b.dataset.ruleEdit)))), rules, persist);
    });
    host.querySelectorAll("[data-rule-del]").forEach(b => {
      b.onclick = () => {
        if (!confirm(t("pm.auto.confirmDel", null, "Excluir esta automação?"))) return;
        const i = rules.findIndex(r => r.id === b.dataset.ruleDel);
        if (i >= 0) rules.splice(i, 1);
        persist(t("pm.auto.deleted", null, "Automação excluída"));
      };
    });
    host.querySelectorAll("[data-rule-toggle]").forEach(inp => {
      inp.onchange = () => {
        const r = rules.find(x => x.id === inp.dataset.ruleToggle);
        if (r) r.enabled = inp.checked;
        persist();
      };
    });
    if (editing && !viewer) openBuilder(host, hub, editing, rules, persist);
  }

  function openBuilder(host, hub, rule, rules, persist) {
    editing = rule;
    const box = host.querySelector("#pmAutoBuilder");
    if (!box) return;
    const data = hub.getData();
    const cols = columnsOf(data);
    const colOpts = (sel, blankKey) => `${blankKey ? `<option value="">${esc(t(blankKey, null, "Qualquer"))}</option>` : ""}${cols.map(c => `<option value="${esc(c.id)}" ${c.id === sel ? "selected" : ""}>${esc(c.title)}</option>`).join("")}`;
    const prioOpts = (sel, blank) => `${blank ? `<option value="">${esc(t("pm.auto.any", null, "Qualquer"))}</option>` : ""}${PRIORITIES.map(p => `<option value="${esc(p)}" ${p === sel ? "selected" : ""}>${esc(prioLabel(p))}</option>`).join("")}`;
    const valueField = (a, i) => {
      if (a.type === "move_to_column") return `<label>${esc(t("pm.auto.value", null, "Valor"))}<select data-act-val="${i}">${colOpts(a.value)}</select></label>`;
      if (a.type === "set_priority") return `<label>${esc(t("pm.auto.value", null, "Valor"))}<select data-act-val="${i}">${prioOpts(a.value)}</select></label>`;
      if (a.type === "mark_complete") return `<span></span>`;
      if (a.type === "set_progress" || a.type === "shift_dates") return `<label>${esc(a.type === "set_progress" ? "%" : t("pm.auto.days", null, "Dias (±)"))}<input type="number" data-act-val="${i}" value="${esc(a.value)}" ${a.type === "set_progress" ? 'min="0" max="100"' : 'min="-365" max="365"'}></label>`;
      if (a.type === "create_followup") return `<div class="pm-row"><label style="flex:1 1 140px">${esc(t("pm.auto.followName", null, "Nome do novo cartão"))}<input type="text" data-act-val="${i}" value="${esc(a.value)}" maxlength="200"></label><label style="flex:0 0 90px">${esc(t("pm.auto.afterDays", null, "Após (dias)"))}<input type="number" data-act-extra="${i}" value="${esc(a.extra || "7")}" min="0" max="365"></label></div>`;
      const ph = a.type === "notify" ? t("pm.auto.notifyPh", null, "Mensagem (opcional)") : "";
      return `<label>${esc(t("pm.auto.value", null, "Valor"))}<input type="text" data-act-val="${i}" value="${esc(a.value)}" maxlength="200" placeholder="${esc(ph)}"></label>`;
    };
    const tr = rule.trigger;
    box.innerHTML = `
      <form class="pm-builder" novalidate>
        <div class="pm-builder-grid">
          <label class="span2">${esc(t("pm.auto.name", null, "Nome da regra"))}<input type="text" name="name" value="${esc(rule.name)}" maxlength="120" required></label>
          <label>${esc(t("pm.auto.when", null, "Quando"))}<select name="trig">${TRIGGERS.map(x => `<option value="${x}" ${x === tr.type ? "selected" : ""}>${esc(trigLabel(x))}</option>`).join("")}</select></label>
          ${tr.type === "card_moved" ? `<label>${esc(t("pm.auto.toColumn", null, "Para a lista"))}<select name="trigCol">${colOpts(tr.columnId, "pm.auto.any")}</select></label>` : ""}
          ${tr.type === "due_soon" ? `<label>${esc(t("pm.auto.daysBefore", null, "Dias antes do prazo"))}<input type="number" name="trigDays" value="${esc(tr.days)}" min="0" max="60"></label>` : ""}
          ${tr.type === "assignee_changed" ? `<label>${esc(t("pm.auto.ifAssignee", null, "Somente se adicionar"))}<input type="text" name="trigAsg" value="${esc(tr.assignee)}" maxlength="80" placeholder="${esc(t("pm.auto.any", null, "Qualquer"))}"></label>` : ""}
          <label>${esc(t("pm.auto.onlyPrio", null, "Somente prioridade"))}<select name="fPrio">${prioOpts(rule.filter.priority, true)}</select></label>
          <label>${esc(t("pm.auto.onlyTag", null, "Somente com a tag"))}<input type="text" name="fTag" value="${esc(rule.filter.tag)}" maxlength="60" placeholder="${esc(t("pm.auto.any", null, "Qualquer"))}"></label>
        </div>
        <strong>${esc(t("pm.auto.then", null, "Então"))}</strong>
        <div class="pm-builder-actions">
          ${rule.actions.map((a, i) => `<div class="pm-builder-action">
            <label>${esc(t("pm.auto.action", null, "Ação"))} ${i + 1}<select data-act-type="${i}">${ACTIONS.map(x => `<option value="${x}" ${x === a.type ? "selected" : ""}>${esc(actLabel(x))}</option>`).join("")}</select></label>
            ${valueField(a, i)}
            <button type="button" class="btn ghost small" data-act-del="${i}" aria-label="${esc(t("pm.common.delete", null, "Excluir"))}">${ico("x")}</button>
          </div>`).join("")}
        </div>
        <div class="pm-row">
          ${rule.actions.length < 8 ? `<button type="button" class="btn ghost small" data-act-add>${ico("plus")} ${esc(t("pm.auto.addAction", null, "Adicionar ação"))}</button>` : ""}
          <span class="spacer"></span>
          <button type="button" class="btn ghost small" data-b-cancel>${esc(t("pm.common.cancel", null, "Cancelar"))}</button>
          <button type="submit" class="btn primary small">${ico("check")} ${esc(t("pm.common.save", null, "Salvar"))}</button>
        </div>
      </form>`;
    const form = box.querySelector("form");
    const readForm = () => {
      const fd = new FormData(form);
      rule.name = String(fd.get("name") || "").trim();
      rule.trigger.type = String(fd.get("trig") || rule.trigger.type);
      if (fd.has("trigCol")) rule.trigger.columnId = String(fd.get("trigCol") || "");
      if (fd.has("trigDays")) rule.trigger.days = Math.max(0, Math.min(60, Number(fd.get("trigDays")) || 0));
      if (fd.has("trigAsg")) rule.trigger.assignee = String(fd.get("trigAsg") || "").trim();
      rule.filter.priority = String(fd.get("fPrio") || "");
      rule.filter.tag = String(fd.get("fTag") || "").trim();
      form.querySelectorAll("[data-act-type]").forEach(sel => {
        const i = Number(sel.dataset.actType);
        const a = rule.actions[i];
        if (!a) return;
        if (a.type !== sel.value) { a.type = sel.value; a.value = sel.value === "set_priority" ? "Alta" : (sel.value === "move_to_column" ? (cols[0]?.id || "") : ""); a.extra = sel.value === "create_followup" ? "7" : ""; return; }
        const v = form.querySelector(`[data-act-val="${i}"]`);
        if (v) a.value = String(v.value || "");
        const x = form.querySelector(`[data-act-extra="${i}"]`);
        if (x) a.extra = String(x.value || "");
      });
    };
    const rerender = () => { readForm(); openBuilder(host, hub, rule, rules, persist); };
    form.querySelector('[name="trig"]').onchange = rerender;
    form.querySelectorAll("[data-act-type]").forEach(s => { s.onchange = rerender; });
    form.querySelector("[data-act-add]")?.addEventListener("click", () => { readForm(); rule.actions.push({ type: "add_tag", value: "", extra: "" }); openBuilder(host, hub, rule, rules, persist); });
    form.querySelectorAll("[data-act-del]").forEach(b => { b.onclick = () => { readForm(); rule.actions.splice(Number(b.dataset.actDel), 1); openBuilder(host, hub, rule, rules, persist); }; });
    form.querySelector("[data-b-cancel]").onclick = () => { editing = null; box.innerHTML = ""; };
    form.onsubmit = e => {
      e.preventDefault();
      readForm();
      if (!rule.name) { form.querySelector('[name="name"]').focus(); hub.toast(t("pm.auto.needName", null, "Dê um nome à regra.")); return; }
      if (!rule.actions.length) { hub.toast(t("pm.auto.needAction", null, "Adicione ao menos uma ação.")); return; }
      const norm = normalizeRule(rule);
      if (!norm.createdAt) norm.createdAt = new Date().toISOString();
      const i = rules.findIndex(r => r.id === norm.id);
      if (i >= 0) rules[i] = norm; else rules.push(norm);
      editing = null;
      persist(t("pm.auto.saved", null, "Automação salva"));
    };
    if (!box.dataset.scrolled) { box.dataset.scrolled = "1"; box.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
  }

  /* ---------- Gancho de salvamento ---------- */
  function automationHook(trip, prev, next) {
    const data = trip?.data;
    if (!data || trip.role === "viewer") return false;
    if (!Array.isArray(data.automations) || !data.automations.some(r => r && r.enabled !== false)) return false;
    const res = runAutomations(data, prev, { columns: columnsOf(data), uid: C().uid });
    announce(res);
    return res.changed;
  }

  function announce(res) {
    if (!res || !res.fired.length) return;
    const toast = C().toast;
    if (!toast) return;
    if (res.notices.length) res.notices.slice(0, 3).forEach(n => toast(`${t("pm.auto.notice", null, "Automação")}: ${n}`));
    else toast(t("pm.auto.firedToast", { n: res.fired.length }, `${res.fired.length} automação(ões) executada(s)`));
    if (res.truncated) toast(t("pm.auto.loopGuard", null, "Cadeia de automações interrompida para evitar loop."));
  }

  /** Verifica gatilhos temporais (prazo próximo) nos projetos abertos. */
  let tickTimer = null;
  function tick() {
    const trips = C().getSelectedTrips?.() || [];
    trips.forEach(trip => {
      const data = trip?.data;
      if (!data || trip.role === "viewer") return;
      if (!Array.isArray(data.automations) || !data.automations.some(r => r && r.enabled !== false && (r.trigger?.type || r.trigger) === "due_soon")) return;
      const res = runAutomations(data, null, { includeDueSoon: true, columns: columnsOf(data), uid: C().uid });
      if (!res.changed) return;
      announce(res);
      U().primeTripSnapshot?.(trip, true);
      C().saveTripRecord?.(trip, null, true);
      C().renderAll?.();
    });
    if (!tickTimer && root.setInterval) tickTimer = root.setInterval(tick, 30 * 60 * 1000);
  }

  if (U().registerSaveHook) U().registerSaveHook(automationHook);

  return {
    TRIGGERS, ACTIONS, PRESETS, MAX_DEPTH,
    normalizeRule, diffEvents, dueSoonEvents, runAutomations, snapshotCards, presetToRule,
    render, tick, automationHook
  };
});
