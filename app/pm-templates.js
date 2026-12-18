/* ==========================================================================
   Ziza — Modelos de Projeto com datas relativas (D-60, D, D+5…)
   Motor puro (Node) + UI na Central de Gestão. Lazy: loadLazyModule("templates").
   ========================================================================== */
(function (root, factory) {
  const api = factory(root);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root && root.document) root.MyPlanTemplates = api;
})(typeof window !== "undefined" ? window : globalThis, function (root) {
  "use strict";

  function dIdx(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
    return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) : null;
  }
  function dIso(idx) {
    const d = new Date(idx * 86400000);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
  }

  /** "D-60" → -60, "D+5" → 5, "D" → 0, "-3" → -3. Inválido → null. */
  function parseOffset(raw) {
    const s = String(raw ?? "").trim().toUpperCase().replace(/\s+/g, "");
    if (s === "D" || s === "D0" || s === "0") return 0;
    const m = /^D?([+-]?)(\d{1,4})$/.exec(s);
    if (!m) return null;
    const n = Number(m[2]);
    return m[1] === "-" ? -n : n;
  }
  function formatOffset(n) {
    const v = Math.round(Number(n) || 0);
    return v === 0 ? "D" : (v > 0 ? `D+${v}` : `D${v}`);
  }

  function normalizeTemplate(tpl) {
    const items = (Array.isArray(tpl?.items) ? tpl.items : []).map((it, i) => {
      const os = Number.isFinite(Number(it?.offsetStart)) ? Math.round(Number(it.offsetStart)) : (parseOffset(it?.offsetStart) ?? 0);
      let oe = Number.isFinite(Number(it?.offsetEnd)) ? Math.round(Number(it.offsetEnd)) : (parseOffset(it?.offsetEnd) ?? os);
      if (oe < os) oe = os;
      return {
        key: String(it?.key || `k${i + 1}`),
        name: String(it?.name || "").trim() || `Item ${i + 1}`,
        nameKey: String(it?.nameKey || ""),
        type: String(it?.type || "Tarefa"),
        priority: ["Crítica", "Alta", "Média", "Baixa"].includes(it?.priority) ? it.priority : "Média",
        columnTitle: String(it?.columnTitle || ""),
        offsetStart: os,
        offsetEnd: oe,
        subtasks: (Array.isArray(it?.subtasks) ? it.subtasks : []).map(s => String(s || "").trim()).filter(Boolean),
        tags: (Array.isArray(it?.tags) ? it.tags : []).map(s => String(s || "").trim()).filter(Boolean),
        deps: (Array.isArray(it?.deps) ? it.deps : []).map(d => ({ key: String(d?.key || ""), type: ["FS", "SS", "FF"].includes(d?.type) ? d.type : "FS", lag: Math.round(Number(d?.lag) || 0) })).filter(d => d.key)
      };
    });
    return {
      id: String(tpl?.id || ""),
      name: String(tpl?.name || "").trim() || "Modelo",
      nameKey: String(tpl?.nameKey || ""),
      description: String(tpl?.description || ""),
      builtIn: Boolean(tpl?.builtIn),
      items
    };
  }

  /**
   * Cria cartões a partir do modelo ancorado em anchorIso (dia D).
   * opts: { uid(), columns:[{id,title}], translate(key, fallback) }
   */
  function instantiateTemplate(tplRaw, anchorIso, opts = {}) {
    const tpl = normalizeTemplate(tplRaw);
    const anchor = dIdx(anchorIso);
    if (anchor == null) throw new Error("INVALID_ANCHOR");
    const uid = typeof opts.uid === "function" ? opts.uid : (() => "c_" + Math.random().toString(36).slice(2, 10));
    const cols = Array.isArray(opts.columns) ? opts.columns : [];
    const tr = typeof opts.translate === "function" ? opts.translate : ((k, fb) => fb);
    const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
    const keyToId = new Map();
    tpl.items.forEach(it => keyToId.set(it.key, uid()));
    return tpl.items.map((it, i) => {
      const col = it.columnTitle ? cols.find(c => norm(c.title) === norm(it.columnTitle)) : null;
      return {
        id: keyToId.get(it.key),
        name: it.nameKey ? tr(it.nameKey, it.name) : it.name,
        type: it.type,
        priority: it.priority,
        columnId: (col || cols[0] || { id: "" }).id,
        start: dIso(anchor + it.offsetStart),
        end: dIso(anchor + it.offsetEnd),
        progress: 0,
        completed: false,
        order: i,
        tags: [...it.tags],
        subtasks: it.subtasks.map((txt, j) => ({ id: uid(), text: txt, done: false, order: j })), // v212: prioridade herdada do cartão
        deps: it.deps.filter(d => keyToId.has(d.key)).map(d => ({ id: keyToId.get(d.key), type: d.type, lag: d.lag })),
        templateRef: { templateId: tpl.id, key: it.key, offset: formatOffset(it.offsetStart) },
        assigneesList: [],
        attachments: [],
        labels: [],
        notes: ""
      };
    });
  }

  /** Gera um modelo a partir de cartões existentes, com offsets relativos ao dia D (anchorIso). */
  function templateFromCards(cards, anchorIso, name, columns = []) {
    const anchor = dIdx(anchorIso);
    if (anchor == null) throw new Error("INVALID_ANCHOR");
    const colTitle = new Map((columns || []).map(c => [c.id, c.title]));
    const list = (cards || []).filter(c => c && dIdx(c.start) != null && !c.archived);
    const idToKey = new Map(list.map((c, i) => [String(c.id), `k${i + 1}`]));
    return normalizeTemplate({
      id: "tpl_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      name,
      items: list.map(c => ({
        key: idToKey.get(String(c.id)),
        name: c.name,
        type: c.type,
        priority: c.priority,
        columnTitle: colTitle.get(c.columnId) || "",
        offsetStart: dIdx(c.start) - anchor,
        offsetEnd: (dIdx(c.end) ?? dIdx(c.start)) - anchor,
        subtasks: (c.subtasks || []).map(s => s?.text).filter(Boolean),
        tags: c.tags || [],
        deps: (c.deps || []).filter(d => idToKey.has(String(d.id))).map(d => ({ key: idToKey.get(String(d.id)), type: d.type, lag: d.lag }))
      }))
    });
  }

  const BUILT_INS = [
    {
      id: "builtin_mission", builtIn: true, name: "Missão / viagem oficial", nameKey: "pm.tpl.b.mission",
      items: [
        { key: "auth", name: "Solicitar autorização da missão", nameKey: "pm.tpl.b.m1", offsetStart: -60, offsetEnd: -55, type: "Tarefa", priority: "Alta", subtasks: ["Ofício de solicitação", "Aprovação da chefia"] },
        { key: "tickets", name: "Emitir passagens e reservas", nameKey: "pm.tpl.b.m2", offsetStart: -45, offsetEnd: -40, type: "Tarefa", deps: [{ key: "auth", type: "FS" }] },
        { key: "docs", name: "Conferir documentos e vistos", nameKey: "pm.tpl.b.m3", offsetStart: -30, offsetEnd: -25, type: "Tarefa", deps: [{ key: "auth", type: "FS" }] },
        { key: "brief", name: "Briefing da equipe", nameKey: "pm.tpl.b.m4", offsetStart: -7, offsetEnd: -7, type: "Reunião", deps: [{ key: "tickets", type: "FS" }, { key: "docs", type: "FS" }] },
        { key: "event", name: "Execução da missão", nameKey: "pm.tpl.b.m5", offsetStart: 0, offsetEnd: 3, type: "Marco", priority: "Crítica", deps: [{ key: "brief", type: "FS" }] },
        { key: "report", name: "Relatório pós-missão", nameKey: "pm.tpl.b.m6", offsetStart: 5, offsetEnd: 7, type: "Tarefa", deps: [{ key: "event", type: "FS", lag: 1 }] }
      ]
    },
    {
      id: "builtin_event", builtIn: true, name: "Evento / conferência", nameKey: "pm.tpl.b.event",
      items: [
        { key: "venue", name: "Reservar local", nameKey: "pm.tpl.b.e1", offsetStart: -90, offsetEnd: -80, type: "Tarefa", priority: "Alta" },
        { key: "speakers", name: "Confirmar palestrantes", nameKey: "pm.tpl.b.e2", offsetStart: -60, offsetEnd: -45, type: "Tarefa", deps: [{ key: "venue", type: "SS", lag: 5 }] },
        { key: "invites", name: "Enviar convites", nameKey: "pm.tpl.b.e3", offsetStart: -40, offsetEnd: -35, type: "Tarefa", deps: [{ key: "speakers", type: "FS" }] },
        { key: "rehearsal", name: "Ensaio geral", nameKey: "pm.tpl.b.e4", offsetStart: -1, offsetEnd: -1, type: "Reunião", deps: [{ key: "invites", type: "FS" }] },
        { key: "day", name: "Dia do evento", nameKey: "pm.tpl.b.e5", offsetStart: 0, offsetEnd: 0, type: "Marco", priority: "Crítica", deps: [{ key: "rehearsal", type: "FS" }] },
        { key: "survey", name: "Pesquisa de satisfação", nameKey: "pm.tpl.b.e6", offsetStart: 2, offsetEnd: 5, type: "Tarefa", deps: [{ key: "day", type: "FS", lag: 1 }] }
      ]
    },
    {
      id: "builtin_project", builtIn: true, name: "Projeto padrão (início ao encerramento)", nameKey: "pm.tpl.b.project",
      items: [
        { key: "kick", name: "Kickoff", nameKey: "pm.tpl.b.p1", offsetStart: 0, offsetEnd: 0, type: "Reunião", priority: "Alta" },
        { key: "plan", name: "Planejamento detalhado", nameKey: "pm.tpl.b.p2", offsetStart: 1, offsetEnd: 10, type: "Tarefa", deps: [{ key: "kick", type: "FS" }] },
        { key: "exec", name: "Execução", nameKey: "pm.tpl.b.p3", offsetStart: 11, offsetEnd: 50, type: "Tarefa", deps: [{ key: "plan", type: "FS" }] },
        { key: "review", name: "Revisão de qualidade", nameKey: "pm.tpl.b.p4", offsetStart: 45, offsetEnd: 55, type: "Tarefa", deps: [{ key: "exec", type: "FF", lag: 5 }] },
        { key: "close", name: "Encerramento e lições aprendidas", nameKey: "pm.tpl.b.p5", offsetStart: 56, offsetEnd: 58, type: "Marco", deps: [{ key: "review", type: "FS" }] }
      ]
    }
  ].map(normalizeTemplate);

  const engine = { parseOffset, formatOffset, normalizeTemplate, instantiateTemplate, templateFromCards, BUILT_INS };
  if (!root || !root.document) return engine;

  /* ======================= UI ======================= */
  const t = (k, v, fb) => (root.MyPlanI18n ? root.MyPlanI18n.t(k, v || null, fb) : fb);
  const esc = s => root.MyPlanUtils.esc(s);
  const ico = (n, s = 14) => root.MyPlanIcons.icon(n, s);
  const fmt = iso => (root.MyPlanHubCore?.fmtDate ? root.MyPlanHubCore.fmtDate(iso) : iso);

  function render(host, hub) {
    const data = hub.getData();
    if (!data) { host.innerHTML = hub.emptyState("layers", t("pm.common.noProject", null, "Abra um projeto profissional para usar este recurso.")); return; }
    const saved = (Array.isArray(data.templates) ? data.templates : []).map(normalizeTemplate);
    const all = [...BUILT_INS, ...saved];
    const cardTpl = tp => {
      const offs = tp.items.map(i => i.offsetStart);
      const range = offs.length ? `${formatOffset(Math.min(...offs))} … ${formatOffset(Math.max(...tp.items.map(i => i.offsetEnd)))}` : "";
      return `<article class="pm-tpl-card">
        <header><strong>${esc(tp.nameKey ? t(tp.nameKey, null, tp.name) : tp.name)}</strong>${tp.builtIn ? `<span class="pill">${esc(t("pm.tpl.builtIn", null, "Padrão"))}</span>` : ""}</header>
        <p class="muted small pm-tabnum">${esc(t("pm.tpl.itemsCount", { n: tp.items.length }, `${tp.items.length} cartões`))} · ${esc(range)}</p>
        <ol class="pm-tpl-items">${tp.items.slice(0, 6).map(it => `<li><span class="pm-off pm-tabnum">${esc(formatOffset(it.offsetStart))}</span> ${esc(it.nameKey ? t(it.nameKey, null, it.name) : it.name)}</li>`).join("")}${tp.items.length > 6 ? `<li class="muted">+${tp.items.length - 6}</li>` : ""}</ol>
        <footer class="pm-row">
          <button type="button" class="btn primary small" data-tpl-apply="${esc(tp.id)}">${ico("plus")} ${esc(t("pm.tpl.apply", null, "Aplicar"))}</button>
          ${tp.builtIn ? "" : `<button type="button" class="btn ghost small" data-tpl-del="${esc(tp.id)}" aria-label="${esc(t("pm.common.delete", null, "Excluir"))}">${ico("trash")}</button>`}
        </footer>
      </article>`;
    };
    host.innerHTML = `
      <div class="pm-sec-head">
        <div><h3>${ico("layers", 16)} ${esc(t("pm.tpl.title", null, "Modelos com datas relativas"))}</h3>
        <p class="muted small">${esc(t("pm.tpl.lead", null, "Escolha o dia D (evento, missão ou entrega) e todos os cartões são criados com datas D-60, D-7, D+5… e dependências já ligadas."))}</p></div>
        <button type="button" class="btn ghost small" data-tpl-save>${ico("save")} ${esc(t("pm.tpl.saveCurrent", null, "Salvar projeto como modelo"))}</button>
      </div>
      <div class="pm-tpl-grid">${all.map(cardTpl).join("")}</div>
      <div class="pm-tpl-preview" id="pmTplPreview" hidden></div>`;

    host.querySelectorAll("[data-tpl-apply]").forEach(b => {
      b.onclick = () => openApply(host, hub, all.find(x => x.id === b.dataset.tplApply));
    });
    host.querySelectorAll("[data-tpl-del]").forEach(b => {
      b.onclick = () => {
        if (!confirm(t("pm.tpl.confirmDel", null, "Excluir este modelo?"))) return;
        data.templates = (data.templates || []).filter(x => x.id !== b.dataset.tplDel);
        hub.save(t("pm.tpl.deleted", null, "Modelo excluído"));
        render(host, hub);
      };
    });
    host.querySelector("[data-tpl-save]").onclick = async () => {
      const cards = (data.activities || []).filter(c => c.start && !c.archived);
      if (!cards.length) return hub.toast(t("pm.tpl.noDatedCards", null, "O projeto não tem cartões com datas."));
      const milestone = cards.find(c => c.type === "Marco") || cards.slice().sort((a, b) => a.start.localeCompare(b.start))[0];
      const res = await root.MyPlanUtils.myplanPromptDialog({
        title: t("pm.tpl.saveCurrent", null, "Salvar projeto como modelo"),
        label: t("pm.common.name", null, "Nome"),
        value: data.title || "",
        secondLabel: t("pm.tpl.anchorDate", null, "Dia D (AAAA-MM-DD)"),
        secondValue: milestone.start,
        submitLabel: t("pm.common.save", null, "Salvar")
      });
      if (!res) return;
      const anchor = /^\d{4}-\d{2}-\d{2}$/.test(res.secondValue) ? res.secondValue : milestone.start;
      const tpl = templateFromCards(cards, anchor, res.value, data.columns);
      if (!Array.isArray(data.templates)) data.templates = [];
      data.templates.unshift(tpl);
      hub.save(t("pm.tpl.saved", null, "Modelo salvo"));
      render(host, hub);
    };
  }

  function openApply(host, hub, tpl) {
    if (!tpl) return;
    const data = hub.getData();
    const box = host.querySelector("#pmTplPreview");
    const today = root.MyPlanUtils.todayIso();
    const draw = anchor => {
      let preview = [];
      try { preview = instantiateTemplate(tpl, anchor, { columns: data.columns, translate: (k, fb) => t(k, null, fb) }); } catch {}
      box.hidden = false;
      box.innerHTML = `
        <div class="pm-sec-head"><h4>${esc(tpl.nameKey ? t(tpl.nameKey, null, tpl.name) : tpl.name)}</h4></div>
        <div class="pm-row">
          <label>${esc(t("pm.tpl.anchorLabel", null, "Dia D"))} <input type="date" data-tpl-anchor value="${esc(anchor)}"></label>
          <span class="spacer"></span>
          <button type="button" class="btn ghost small" data-tpl-cancel>${esc(t("pm.common.cancel", null, "Cancelar"))}</button>
          <button type="button" class="btn primary small" data-tpl-confirm ${preview.length ? "" : "disabled"}>${ico("check")} ${esc(t("pm.tpl.create", { n: preview.length }, `Criar ${preview.length} cartões`))}</button>
        </div>
        <div class="table-wrap"><table class="pm-table"><thead><tr><th>${esc(t("pm.tpl.offset", null, "Offset"))}</th><th>${esc(t("pm.common.card", null, "Cartão"))}</th><th>${esc(t("pm.common.start", null, "Início"))}</th><th>${esc(t("pm.common.end", null, "Fim"))}</th></tr></thead>
        <tbody>${preview.map(c => `<tr><td class="pm-tabnum">${esc(c.templateRef.offset)}</td><td>${esc(c.name)}</td><td class="pm-tabnum">${esc(fmt(c.start))}</td><td class="pm-tabnum">${esc(fmt(c.end))}</td></tr>`).join("")}</tbody></table></div>`;
      box.querySelector("[data-tpl-anchor]").onchange = e => draw(e.target.value || today);
      box.querySelector("[data-tpl-cancel]").onclick = () => { box.hidden = true; box.innerHTML = ""; };
      box.querySelector("[data-tpl-confirm]").onclick = () => {
        const cards = instantiateTemplate(tpl, anchor, { uid: hub.uid, columns: data.columns, translate: (k, fb) => t(k, null, fb) });
        if (!Array.isArray(data.activities)) data.activities = [];
        data.activities.push(...cards);
        hub.save(t("pm.tpl.applied", { n: cards.length }, `${cards.length} cartões criados a partir do modelo`));
        box.hidden = true;
      };
      box.scrollIntoView({ behavior: "smooth", block: "nearest" });
    };
    draw(today);
  }

  return Object.assign({}, engine, { render });
});
