/* ==========================================================================
   My Plan — RAID (Riscos, Premissas, Problemas, Dependências) com matriz
   Probabilidade × Impacto 5×5 e Registro de Decisões. Carregado sob demanda.
   ========================================================================== */
(function (root, factory) {
  const api = factory(root);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root && root.document) root.MyPlanRaid = api;
})(typeof window !== "undefined" ? window : globalThis, function (root) {
  "use strict";

  const KINDS = ["risk", "assumption", "issue", "dependency"];
  const STATUSES = ["open", "mitigating", "closed"];
  const DEC_STATUSES = ["proposed", "approved", "superseded"];

  const clamp15 = v => Math.max(1, Math.min(5, Math.round(Number(v) || 1)));
  function raidScore(r) { return clamp15(r?.probability ?? r?.prob) * clamp15(r?.impact); }
  function raidLevel(score) {
    if (score >= 15) return "critical";
    if (score >= 10) return "high";
    if (score >= 5) return "medium";
    return "low";
  }
  function normalizeRaid(r) {
    const s = r && typeof r === "object" ? r : {};
    return {
      id: String(s.id || "rk_" + Math.random().toString(36).slice(2, 10)),
      kind: KINDS.includes(s.kind) ? s.kind : "risk",
      title: String(s.title || "").slice(0, 200),
      description: String(s.description || "").slice(0, 4000),
      probability: clamp15(s.probability ?? s.prob ?? 3),
      impact: clamp15(s.impact ?? 3),
      status: STATUSES.includes(s.status) ? s.status : "open",
      owner: String(s.owner || "").slice(0, 120),
      cardId: String(s.cardId || ""),
      mitigation: String(s.mitigation || "").slice(0, 4000),
      dueDate: /^\d{4}-\d{2}-\d{2}$/.test(String(s.dueDate || "")) ? s.dueDate : "",
      createdAt: s.createdAt || "",
      updatedAt: s.updatedAt || ""
    };
  }
  function normalizeDecision(d) {
    const s = d && typeof d === "object" ? d : {};
    return {
      id: String(s.id || "dc_" + Math.random().toString(36).slice(2, 10)),
      title: String(s.title || "").slice(0, 200),
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(s.date || "")) ? s.date : "",
      owner: String(s.owner || "").slice(0, 120),
      status: DEC_STATUSES.includes(s.status) ? s.status : "approved",
      rationale: String(s.rationale || "").slice(0, 4000),
      cardId: String(s.cardId || ""),
      createdAt: s.createdAt || ""
    };
  }
  /** Contagem por célula [prob][impact] dos riscos/problemas abertos. */
  function matrixCounts(items) {
    const m = Array.from({ length: 6 }, () => Array(6).fill(0));
    (items || []).map(normalizeRaid).forEach(r => {
      if (r.status === "closed" || (r.kind !== "risk" && r.kind !== "issue")) return;
      m[r.probability][r.impact] += 1;
    });
    return m;
  }
  function summarizeRaid(items) {
    const list = (items || []).map(normalizeRaid);
    const open = list.filter(r => r.status !== "closed");
    return {
      total: list.length,
      open: open.length,
      critical: open.filter(r => (r.kind === "risk" || r.kind === "issue") && raidLevel(raidScore(r)) === "critical").length,
      byKind: KINDS.reduce((o, k) => (o[k] = open.filter(r => r.kind === k).length, o), {})
    };
  }

  /* ======================================================================
     UI
     ====================================================================== */
  const t = (k, v, fb) => (root.MyPlanI18n ? root.MyPlanI18n.t(k, v || null, fb) : fb);
  const U = () => root.MyPlanUtils || {};
  const esc = s => (U().esc ? U().esc(s) : String(s == null ? "" : s));
  const ico = (n, s = 15) => (root.MyPlanIcons ? root.MyPlanIcons.icon(n, s) : "");

  const kindLabel = k => t(`pm.raid.kind.${k}`, null, k);
  const statusLabel = s => t(`pm.raid.status.${s}`, null, s);
  const levelLabel = l => t(`pm.raid.level.${l}`, null, l);
  const ui = { kind: "all", showClosed: false, cell: null };

  function render(host, hub) {
    const data = hub.getData();
    if (!data) { host.innerHTML = hub.emptyState("shield", t("pm.common.noProject", null, "Abra um projeto profissional para usar este recurso.")); return; }
    const viewer = hub.isViewer();
    const items = (Array.isArray(data.raid) ? data.raid : []).map(normalizeRaid);
    const decisions = (Array.isArray(data.decisions) ? data.decisions : []).map(normalizeDecision).sort((a, b) => String(b.date || b.createdAt).localeCompare(String(a.date || a.createdAt)));
    const cards = Array.isArray(data.activities) ? data.activities : [];
    const cardName = id => cards.find(c => String(c.id) === String(id))?.name || "";
    const counts = matrixCounts(items);
    const sum = summarizeRaid(items);

    let list = items.filter(r => (ui.showClosed || r.status !== "closed") && (ui.kind === "all" || r.kind === ui.kind));
    if (ui.cell) list = list.filter(r => r.probability === ui.cell.p && r.impact === ui.cell.i && (r.kind === "risk" || r.kind === "issue") && r.status !== "closed");
    list.sort((a, b) => raidScore(b) - raidScore(a) || a.title.localeCompare(b.title));

    let matrix = "";
    for (let p = 5; p >= 1; p--) {
      matrix += `<span class="pm-matrix-axis pm-tabnum" aria-hidden="true">${p}</span>`;
      for (let i = 1; i <= 5; i++) {
        const sc = p * i;
        const n = counts[p][i];
        const active = ui.cell && ui.cell.p === p && ui.cell.i === i;
        matrix += `<button type="button" class="pm-matrix-cell pm-lvl-${raidLevel(sc)}${active ? " is-active" : ""}" data-cell="${p}:${i}" aria-pressed="${active}" aria-label="${esc(t("pm.raid.cellAria", { p, i, n }, `Probabilidade ${p}, impacto ${i}: ${n} itens`))}">${n || ""}</button>`;
      }
    }
    matrix += `<span></span>${[1, 2, 3, 4, 5].map(i => `<span class="pm-matrix-axis pm-tabnum" aria-hidden="true">${i}</span>`).join("")}`;

    const itemHtml = r => {
      const sc = raidScore(r);
      const scored = r.kind === "risk" || r.kind === "issue";
      return `<div class="pm-raid-item${r.status === "closed" ? " is-closed" : ""}">
        <span class="pm-raid-score pm-tabnum ${scored ? `pm-lvl-${raidLevel(sc)}` : ""}" title="${esc(scored ? levelLabel(raidLevel(sc)) : kindLabel(r.kind))}">${scored ? sc : esc(kindLabel(r.kind).slice(0, 1))}</span>
        <div class="pm-raid-main">
          <strong>${esc(r.title)}</strong>
          <span class="muted small">${esc(kindLabel(r.kind))} · ${esc(statusLabel(r.status))}${r.owner ? ` · ${esc(r.owner)}` : ""}${r.dueDate ? ` · ${esc(hub.fmtDate(r.dueDate))}` : ""}</span>
          ${r.mitigation ? `<span class="small">${esc(t("pm.raid.mitigation", null, "Mitigação"))}: ${esc(r.mitigation.slice(0, 160))}${r.mitigation.length > 160 ? "…" : ""}</span>` : ""}
          ${r.cardId && cardName(r.cardId) ? `<button type="button" class="linklike small" data-open-card="${esc(r.cardId)}">${ico("link", 12)} ${esc(cardName(r.cardId))}</button>` : ""}
        </div>
        ${viewer ? "<span></span>" : `<div class="pm-row">
          <button type="button" class="btn ghost small" data-raid-edit="${esc(r.id)}" aria-label="${esc(t("pm.common.edit", null, "Editar"))}">${ico("edit")}</button>
          <button type="button" class="btn ghost small" data-raid-del="${esc(r.id)}" aria-label="${esc(t("pm.common.delete", null, "Excluir"))}">${ico("trash")}</button>
        </div>`}
      </div>`;
    };

    host.innerHTML = `
      <div class="pm-sec-head">
        <div><h3>${ico("shield", 16)} ${esc(t("pm.raid.title", null, "Riscos, Premissas, Problemas e Dependências"))}</h3>
        <p class="muted small pm-tabnum">${esc(t("pm.raid.summary", { open: sum.open, critical: sum.critical }, `${sum.open} abertos · ${sum.critical} críticos`))}</p></div>
        ${viewer ? "" : `<div class="pm-row">
          <button type="button" class="btn ghost small" data-raid-ai>${ico("sparkles")} ${esc(t("pm.raid.aiBtn", null, "Sugerir com IA"))}</button>
          <button type="button" class="btn primary small" data-raid-new>${ico("plus")} ${esc(t("pm.raid.new", null, "Novo item"))}</button>
        </div>`}
      </div>
      <div class="pm-raid-layout">
        <div>
          <div class="pm-matrix-wrap">
            <div class="pm-matrix-ylabel-wrap"><span class="pm-matrix-axis pm-matrix-ylabel">${esc(t("pm.raid.probability", null, "Probabilidade"))}</span></div>
            <div class="pm-matrix" role="group" aria-label="${esc(t("pm.raid.matrix", null, "Matriz de probabilidade e impacto"))}">${matrix}</div>
          </div>
          <p class="pm-matrix-axis" style="margin:4px 0 0 22px">${esc(t("pm.raid.impact", null, "Impacto"))}</p>
          <div class="pm-row pm-raid-legend">${["low", "medium", "high", "critical"].map(l => `<span class="pm-inline"><span class="pm-legend-dot pm-lvl-${l}"></span>${esc(levelLabel(l))}</span>`).join("")}</div>
          ${ui.cell ? `<button type="button" class="btn ghost small" data-cell-clear>${ico("x")} ${esc(t("pm.raid.clearCell", null, "Limpar filtro da matriz"))}</button>` : ""}
        </div>
        <div>
          <div class="pm-row" role="group" aria-label="${esc(t("pm.raid.filter", null, "Filtrar por tipo"))}">
            ${["all", ...KINDS].map(k => `<button type="button" class="pm-chip${ui.kind === k ? " active" : ""}" data-kind="${k}" aria-pressed="${ui.kind === k}">${esc(k === "all" ? t("pm.raid.all", null, "Todos") : kindLabel(k))}${k !== "all" ? ` <span class="pm-tabnum">${sum.byKind[k] || 0}</span>` : ""}</button>`).join("")}
            <label class="pm-check"><input type="checkbox" data-show-closed ${ui.showClosed ? "checked" : ""}> ${esc(t("pm.raid.showClosed", null, "Mostrar encerrados"))}</label>
          </div>
          <div class="pm-raid-list" style="margin-top:10px">${list.length ? list.map(itemHtml).join("") : `<p class="muted small">${esc(t("pm.raid.empty", null, "Nenhum item neste filtro."))}</p>`}</div>
        </div>
      </div>
      <div class="pm-sec-head" style="margin-top:20px">
        <div><h3>${ico("flag", 16)} ${esc(t("pm.dec.title", null, "Registro de Decisões"))}</h3>
        <p class="muted small">${esc(t("pm.dec.lead", null, "Quem decidiu o quê, quando e por quê — histórico auditável do projeto."))}</p></div>
        ${viewer ? "" : `<button type="button" class="btn ghost small" data-dec-new>${ico("plus")} ${esc(t("pm.dec.new", null, "Nova decisão"))}</button>`}
      </div>
      ${decisions.length ? `<div class="table-wrap"><table class="pm-table pm-dec-table">
        <thead><tr><th scope="col">${esc(t("pm.dec.date", null, "Data"))}</th><th scope="col">${esc(t("pm.dec.decision", null, "Decisão"))}</th><th scope="col">${esc(t("pm.dec.owner", null, "Responsável"))}</th><th scope="col">${esc(t("pm.dec.statusCol", null, "Situação"))}</th>${viewer ? "" : `<th scope="col"><span class="sr-only">${esc(t("pm.common.edit", null, "Editar"))}</span></th>`}</tr></thead>
        <tbody>${decisions.map(d => `<tr>
          <td class="pm-tabnum">${esc(d.date ? hub.fmtDate(d.date) : "—")}</td>
          <td><strong>${esc(d.title)}</strong>${d.rationale ? `<div class="muted small">${esc(d.rationale.slice(0, 220))}${d.rationale.length > 220 ? "…" : ""}</div>` : ""}${d.cardId && cardName(d.cardId) ? `<button type="button" class="linklike small" data-open-card="${esc(d.cardId)}">${esc(cardName(d.cardId))}</button>` : ""}</td>
          <td>${esc(d.owner || "—")}</td>
          <td><span class="pill">${esc(t(`pm.dec.status.${d.status}`, null, d.status))}</span></td>
          ${viewer ? "" : `<td><div class="pm-row"><button type="button" class="btn ghost small" data-dec-edit="${esc(d.id)}" aria-label="${esc(t("pm.common.edit", null, "Editar"))}">${ico("edit")}</button><button type="button" class="btn ghost small" data-dec-del="${esc(d.id)}" aria-label="${esc(t("pm.common.delete", null, "Excluir"))}">${ico("trash")}</button></div></td>`}
        </tr>`).join("")}</tbody></table></div>` : `<p class="muted small">${esc(t("pm.dec.empty", null, "Nenhuma decisão registrada."))}</p>`}`;

    const rerender = () => render(host, hub);
    const persist = msg => { hub.save(msg || null); rerender(); };
    host.querySelectorAll("[data-cell]").forEach(b => {
      b.onclick = () => {
        const [p, i] = b.dataset.cell.split(":").map(Number);
        ui.cell = ui.cell && ui.cell.p === p && ui.cell.i === i ? null : { p, i };
        rerender();
      };
    });
    host.querySelector("[data-cell-clear]")?.addEventListener("click", () => { ui.cell = null; rerender(); });
    host.querySelectorAll("[data-kind]").forEach(b => { b.onclick = () => { ui.kind = b.dataset.kind; rerender(); }; });
    host.querySelector("[data-show-closed]")?.addEventListener("change", e => { ui.showClosed = e.target.checked; rerender(); });
    host.querySelectorAll("[data-open-card]").forEach(b => { b.onclick = () => hub.openCard(b.dataset.openCard); });
    const upsert = (key, norm, item, msg) => {
      if (!Array.isArray(data[key])) data[key] = [];
      const i = data[key].findIndex(x => x && x.id === item.id);
      const n = norm(item);
      if (i >= 0) data[key][i] = n; else data[key].push(n);
      persist(msg);
    };
    host.querySelector("[data-raid-new]")?.addEventListener("click", () => openRaidDialog(hub, null, cards, it => upsert("raid", normalizeRaid, it, t("pm.raid.saved", null, "Item salvo"))));
    host.querySelector("[data-raid-ai]")?.addEventListener("click", () => openAiSuggestDialog(hub, data, cards, rerender));
    host.querySelectorAll("[data-raid-edit]").forEach(b => {
      b.onclick = () => openRaidDialog(hub, items.find(x => x.id === b.dataset.raidEdit), cards, it => upsert("raid", normalizeRaid, it, t("pm.raid.saved", null, "Item salvo")));
    });
    host.querySelectorAll("[data-raid-del]").forEach(b => {
      b.onclick = () => {
        if (!confirm(t("pm.raid.confirmDel", null, "Excluir este item?"))) return;
        data.raid = (data.raid || []).filter(x => x && x.id !== b.dataset.raidDel);
        persist(t("pm.raid.deleted", null, "Item excluído"));
      };
    });
    host.querySelector("[data-dec-new]")?.addEventListener("click", () => openDecisionDialog(hub, null, cards, d => upsert("decisions", normalizeDecision, d, t("pm.dec.saved", null, "Decisão registrada"))));
    host.querySelectorAll("[data-dec-edit]").forEach(b => {
      b.onclick = () => openDecisionDialog(hub, decisions.find(x => x.id === b.dataset.decEdit), cards, d => upsert("decisions", normalizeDecision, d, t("pm.dec.saved", null, "Decisão registrada")));
    });
    host.querySelectorAll("[data-dec-del]").forEach(b => {
      b.onclick = () => {
        if (!confirm(t("pm.dec.confirmDel", null, "Excluir esta decisão?"))) return;
        data.decisions = (data.decisions || []).filter(x => x && x.id !== b.dataset.decDel);
        persist(t("pm.raid.deleted", null, "Item excluído"));
      };
    });
  }

  /* ---------- Diálogos ---------- */
  function ensureDialog(id) {
    let dlg = document.getElementById(id);
    if (!dlg) {
      dlg = document.createElement("dialog");
      dlg.id = id;
      dlg.className = "pm-form-dialog";
      document.body.appendChild(dlg);
    }
    return dlg;
  }
  function cardOptions(cards, sel) {
    return `<option value="">—</option>${cards.filter(c => c && !c.archived).slice(0, 400).map(c => `<option value="${esc(c.id)}" ${String(c.id) === String(sel) ? "selected" : ""}>${esc(String(c.name || "").slice(0, 80))}</option>`).join("")}`;
  }
  function dialogShell(dlg, title, fields, onSubmit) {
    dlg.innerHTML = `
      <form method="dialog" class="pm-dlg-form">
        <div class="modal-head"><h2>${esc(title)}</h2>
          <button type="button" class="icon-btn modal-close" data-close aria-label="${esc(t("pm.common.close", null, "Fechar"))}">${ico("x", 14)}</button></div>
        <div class="pm-form-grid">${fields}</div>
        <div class="modal-actions"><span class="spacer" style="flex:1"></span>
          <button type="button" class="btn ghost small" data-close>${esc(t("pm.common.cancel", null, "Cancelar"))}</button>
          <button type="submit" class="btn primary small">${ico("check")} ${esc(t("pm.common.save", null, "Salvar"))}</button>
        </div>
      </form>`;
    dlg.querySelectorAll("[data-close]").forEach(b => { b.onclick = () => dlg.close(); });
    dlg.querySelector("form").onsubmit = e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const obj = Object.fromEntries(fd.entries());
      if (!String(obj.title || "").trim()) { dlg.querySelector('[name="title"]').focus(); return; }
      onSubmit(obj);
      dlg.close();
    };
    dlg.showModal();
    dlg.querySelector('[name="title"]')?.focus();
  }

  function openRaidDialog(hub, item, cards, onSave) {
    const r = normalizeRaid(item || { createdAt: new Date().toISOString() });
    const dlg = ensureDialog("pmRaidDialog");
    const opt = (vals, sel, lbl) => vals.map(v => `<option value="${v}" ${String(v) === String(sel) ? "selected" : ""}>${esc(lbl(v))}</option>`).join("");
    const scaleLbl = v => `${v} — ${t(`pm.raid.scale.${v}`, null, String(v))}`;
    dialogShell(dlg, t(item ? "pm.raid.edit" : "pm.raid.new", null, item ? "Editar item" : "Novo item"), `
      <label>${esc(t("pm.raid.kindLbl", null, "Tipo"))}<select name="kind">${opt(KINDS, r.kind, kindLabel)}</select></label>
      <label>${esc(t("pm.raid.statusLbl", null, "Situação"))}<select name="status">${opt(STATUSES, r.status, statusLabel)}</select></label>
      <label class="span2">${esc(t("pm.raid.titleLbl", null, "Título"))}<input type="text" name="title" value="${esc(r.title)}" maxlength="200" required></label>
      <label>${esc(t("pm.raid.probability", null, "Probabilidade"))}<select name="probability">${opt([1, 2, 3, 4, 5], r.probability, scaleLbl)}</select></label>
      <label>${esc(t("pm.raid.impact", null, "Impacto"))}<select name="impact">${opt([1, 2, 3, 4, 5], r.impact, scaleLbl)}</select></label>
      <label>${esc(t("pm.raid.owner", null, "Dono"))}<input type="text" name="owner" value="${esc(r.owner)}" maxlength="120"></label>
      <label>${esc(t("pm.raid.due", null, "Revisar até"))}<input type="date" name="dueDate" value="${esc(r.dueDate)}"></label>
      <label class="span2">${esc(t("pm.raid.linkCard", null, "Cartão relacionado"))}<select name="cardId">${cardOptions(cards, r.cardId)}</select></label>
      <label class="span2">${esc(t("pm.raid.description", null, "Descrição"))}<textarea name="description" rows="3" maxlength="4000">${esc(r.description)}</textarea></label>
      <label class="span2">${esc(t("pm.raid.mitigation", null, "Mitigação"))}<textarea name="mitigation" rows="3" maxlength="4000">${esc(r.mitigation)}</textarea></label>`,
    obj => onSave({ ...r, ...obj, probability: Number(obj.probability), impact: Number(obj.impact), updatedAt: new Date().toISOString() }));
  }

  function openDecisionDialog(hub, dec, cards, onSave) {
    const d = normalizeDecision(dec || { date: U().todayIso ? U().todayIso() : "", createdAt: new Date().toISOString() });
    const dlg = ensureDialog("pmDecDialog");
    dialogShell(dlg, t(dec ? "pm.dec.edit" : "pm.dec.new", null, dec ? "Editar decisão" : "Nova decisão"), `
      <label class="span2">${esc(t("pm.dec.decision", null, "Decisão"))}<input type="text" name="title" value="${esc(d.title)}" maxlength="200" required></label>
      <label>${esc(t("pm.dec.date", null, "Data"))}<input type="date" name="date" value="${esc(d.date)}"></label>
      <label>${esc(t("pm.dec.statusCol", null, "Situação"))}<select name="status">${DEC_STATUSES.map(s => `<option value="${s}" ${s === d.status ? "selected" : ""}>${esc(t(`pm.dec.status.${s}`, null, s))}</option>`).join("")}</select></label>
      <label>${esc(t("pm.dec.owner", null, "Responsável"))}<input type="text" name="owner" value="${esc(d.owner)}" maxlength="120"></label>
      <label>${esc(t("pm.raid.linkCard", null, "Cartão relacionado"))}<select name="cardId">${cardOptions(cards, d.cardId)}</select></label>
      <label class="span2">${esc(t("pm.dec.rationale", null, "Justificativa"))}<textarea name="rationale" rows="4" maxlength="4000">${esc(d.rationale)}</textarea></label>`,
    obj => onSave({ ...d, ...obj }));
  }

  /* ---------- Sugestão por IA (projeto inteiro, cartão ou assunto) ----------
     Flexível e sempre aditiva: nada do que já existe é sobreposto. O usuário
     escolhe item por item o que entra no registro. */
  const aiState = { scope: "project", cardId: "", topic: "", kinds: [], decisions: true, instructions: "" };

  function openAiSuggestDialog(hub, data, cards, onDone) {
    const dlg = ensureDialog("pmRaidAiDialog");
    let result = null;
    let busy = false;
    const chosen = new Set();

    const scopeFields = () => `
      <label class="span2">${esc(t("pm.raid.ai.scope", null, "Base da análise"))}
        <select name="scope">
          <option value="project" ${aiState.scope === "project" ? "selected" : ""}>${esc(t("pm.raid.ai.scopeProject", null, "Todo o projeto"))}</option>
          <option value="card" ${aiState.scope === "card" ? "selected" : ""}>${esc(t("pm.raid.ai.scopeCard", null, "Um cartão específico"))}</option>
          <option value="topic" ${aiState.scope === "topic" ? "selected" : ""}>${esc(t("pm.raid.ai.scopeTopic", null, "Um assunto / palavra-chave"))}</option>
        </select>
      </label>
      <label class="span2" data-when="card"${aiState.scope === "card" ? "" : " hidden"}>${esc(t("pm.raid.linkCard", null, "Cartão relacionado"))}
        <select name="cardId">${cardOptions(cards, aiState.cardId)}</select></label>
      <label class="span2" data-when="topic"${aiState.scope === "topic" ? "" : " hidden"}>${esc(t("pm.raid.ai.topic", null, "Assunto"))}
        <input type="text" name="topic" value="${esc(aiState.topic)}" maxlength="300" placeholder="${esc(t("pm.raid.ai.topicPh", null, "ex.: logística, contrato, manutenção"))}"></label>
      <fieldset class="span2 pm-raid-ai-kinds">
        <legend>${esc(t("pm.raid.ai.kinds", null, "Tipos a sugerir (vazio = todos)"))}</legend>
        ${KINDS.map(k => `<label class="pm-check"><input type="checkbox" name="kind" value="${k}" ${aiState.kinds.includes(k) ? "checked" : ""}> ${esc(kindLabel(k))}</label>`).join("")}
      </fieldset>
      <label class="span2 pm-check"><input type="checkbox" name="decisions" ${aiState.decisions ? "checked" : ""}> ${esc(t("pm.raid.ai.withDecisions", null, "Sugerir também decisões a registrar"))}</label>
      <label class="span2">${esc(t("pm.raid.ai.instructions", null, "Orientação adicional (opcional)"))}
        <textarea name="instructions" rows="2" maxlength="600" placeholder="${esc(t("pm.raid.ai.instructionsPh", null, "ex.: foque em riscos de prazo e de fornecedor"))}">${esc(aiState.instructions)}</textarea></label>`;

    const sugRow = (x, kind, idx) => {
      const id = `${kind}:${idx}`;
      const sc = kind === "item" ? clamp15(x.probability) * clamp15(x.impact) : 0;
      return `<label class="pm-raid-sug${x.duplicate ? " is-dup" : ""}">
        <input type="checkbox" data-sug="${esc(id)}" ${chosen.has(id) ? "checked" : ""}>
        <span class="pm-raid-sug-main">
          <strong>${esc(x.title)}</strong>
          <span class="muted small">${kind === "item"
            ? `${esc(kindLabel(x.kind))} · ${esc(t("pm.raid.probability", null, "Probabilidade"))} ${x.probability} × ${esc(t("pm.raid.impact", null, "Impacto"))} ${x.impact} = <span class="pm-tabnum">${sc}</span>`
            : esc(t(`pm.dec.status.${x.status}`, null, x.status))}${x.duplicate ? ` · ${esc(t("pm.raid.ai.dup", null, "parecido com um item já registrado"))}` : ""}</span>
          ${x.description || x.rationale ? `<span class="small">${esc(String(x.description || x.rationale).slice(0, 220))}</span>` : ""}
          ${x.mitigation ? `<span class="small">${esc(t("pm.raid.mitigation", null, "Mitigação"))}: ${esc(x.mitigation.slice(0, 180))}</span>` : ""}
        </span>
      </label>`;
    };

    const paint = () => {
      const total = result ? result.items.length + result.decisions.length : 0;
      dlg.innerHTML = `
        <div class="pm-dlg-form">
          <div class="modal-head"><h2>${ico("sparkles", 16)} ${esc(t("pm.raid.ai.title", null, "Sugerir riscos e decisões com IA"))}</h2>
            <button type="button" class="icon-btn modal-close" data-close aria-label="${esc(t("pm.common.close", null, "Fechar"))}">${ico("x", 14)}</button></div>
          <p class="muted small">${esc(t("pm.raid.ai.lead", null, "A IA analisa o projeto e propõe itens novos. Nada do que já está registrado é alterado ou substituído — você escolhe o que entra."))}</p>
          <div class="pm-form-grid" data-ai-form>${scopeFields()}</div>
          ${busy ? `<div class="skeleton" style="height:14px;margin:10px 0"></div><div class="skeleton" style="height:14px;margin:0 0 10px;width:70%"></div>` : ""}
          ${result ? (total ? `
            <div class="pm-raid-sug-head">
              <strong>${esc(t("pm.raid.ai.found", { n: total, cards: result.cardsAnalyzed }, `${total} sugestões a partir de ${result.cardsAnalyzed} cartões`))}</strong>
              <button type="button" class="btn ghost small" data-sug-all>${esc(t("pm.raid.ai.selectAll", null, "Marcar todas"))}</button>
            </div>
            <div class="pm-raid-sug-list">
              ${result.items.map((x, i) => sugRow(x, "item", i)).join("")}
              ${result.decisions.length ? `<p class="pm-dd-sec-title">${esc(t("pm.dec.title", null, "Registro de Decisões"))}</p>` : ""}
              ${result.decisions.map((x, i) => sugRow(x, "dec", i)).join("")}
            </div>` : `<p class="muted small">${esc(t("pm.raid.ai.none", null, "A IA não encontrou nada novo a propor neste escopo."))}</p>`) : ""}
          <div class="modal-actions"><span style="flex:1"></span>
            <button type="button" class="btn ghost small" data-close>${esc(t("pm.common.cancel", null, "Cancelar"))}</button>
            <button type="button" class="btn ghost small" data-ai-run ${busy ? "disabled" : ""}>${ico("sparkles", 14)} ${esc(result ? t("pm.raid.ai.again", null, "Analisar de novo") : t("pm.raid.ai.run", null, "Analisar"))}</button>
            ${result && total ? `<button type="button" class="btn primary small" data-ai-add ${chosen.size ? "" : "disabled"}>${ico("plus", 14)} ${esc(t("pm.raid.ai.add", { n: chosen.size }, `Adicionar ${chosen.size} selecionados`))}</button>` : ""}
          </div>
        </div>`;
      wire();
    };

    const readForm = () => {
      const f = dlg.querySelector("[data-ai-form]");
      if (!f) return;
      aiState.scope = f.querySelector('[name="scope"]').value;
      aiState.cardId = f.querySelector('[name="cardId"]')?.value || "";
      aiState.topic = f.querySelector('[name="topic"]')?.value || "";
      aiState.kinds = [...f.querySelectorAll('[name="kind"]:checked')].map(x => x.value);
      aiState.decisions = Boolean(f.querySelector('[name="decisions"]')?.checked);
      aiState.instructions = f.querySelector('[name="instructions"]')?.value || "";
    };

    const run = async () => {
      readForm();
      const trip = hub.getTrip();
      if (!trip) { hub.toast(t("pm.common.noProject", null, "Abra um projeto profissional para usar este recurso.")); return; }
      if (aiState.scope === "card" && !aiState.cardId) { hub.toast(t("pm.raid.ai.needCard", null, "Escolha o cartão.")); return; }
      if (aiState.scope === "topic" && aiState.topic.trim().length < 2) { hub.toast(t("pm.raid.ai.needTopic", null, "Informe o assunto.")); return; }
      busy = true; result = null; chosen.clear(); paint();
      try {
        const out = await root.FeriasApi.aiRaidSuggest({
          tripId: trip.id,
          scope: aiState.scope,
          cardId: aiState.cardId,
          topic: aiState.topic,
          kinds: aiState.kinds,
          decisions: aiState.decisions,
          instructions: aiState.instructions,
          today: U().todayIso ? U().todayIso() : undefined
        });
        result = {
          items: Array.isArray(out.items) ? out.items : [],
          decisions: Array.isArray(out.decisions) ? out.decisions : [],
          cardsAnalyzed: Number(out.cardsAnalyzed) || 0
        };
        result.items.forEach((x, i) => { if (!x.duplicate) chosen.add(`item:${i}`); });
        result.decisions.forEach((x, i) => { if (!x.duplicate) chosen.add(`dec:${i}`); });
      } catch (err) {
        hub.toast(err?.message || t("pm.raid.ai.fail", null, "Falha ao consultar a IA."));
      } finally {
        busy = false; paint();
      }
    };

    const add = () => {
      const now = new Date().toISOString();
      if (!Array.isArray(data.raid)) data.raid = [];
      if (!Array.isArray(data.decisions)) data.decisions = [];
      let n = 0;
      result.items.forEach((x, i) => {
        if (!chosen.has(`item:${i}`)) return;
        data.raid.push(normalizeRaid({ ...x, id: "", createdAt: now, updatedAt: now, aiSuggested: true }));
        n++;
      });
      result.decisions.forEach((x, i) => {
        if (!chosen.has(`dec:${i}`)) return;
        data.decisions.push(normalizeDecision({ ...x, id: "", createdAt: now, date: x.date || (U().todayIso ? U().todayIso() : "") }));
        n++;
      });
      dlg.close();
      hub.save(t("pm.raid.ai.added", { n }, `${n} sugestões adicionadas`));
      onDone?.();
    };

    const wire = () => {
      dlg.querySelectorAll("[data-close]").forEach(b => { b.onclick = () => dlg.close(); });
      const f = dlg.querySelector("[data-ai-form]");
      f.querySelector('[name="scope"]').onchange = e => {
        aiState.scope = e.target.value;
        f.querySelectorAll("[data-when]").forEach(el => { el.hidden = el.dataset.when !== aiState.scope; });
      };
      dlg.querySelector("[data-ai-run]").onclick = run;
      dlg.querySelector("[data-ai-add]")?.addEventListener("click", add);
      dlg.querySelector("[data-sug-all]")?.addEventListener("click", () => {
        const all = result.items.length + result.decisions.length;
        if (chosen.size >= all) chosen.clear();
        else {
          result.items.forEach((x, i) => chosen.add(`item:${i}`));
          result.decisions.forEach((x, i) => chosen.add(`dec:${i}`));
        }
        paint();
      });
      dlg.querySelectorAll("[data-sug]").forEach(cb => {
        cb.onchange = () => {
          if (cb.checked) chosen.add(cb.dataset.sug); else chosen.delete(cb.dataset.sug);
          const addBtn = dlg.querySelector("[data-ai-add]");
          if (addBtn) {
            addBtn.disabled = !chosen.size;
            addBtn.innerHTML = `${ico("plus", 14)} ${esc(t("pm.raid.ai.add", { n: chosen.size }, `Adicionar ${chosen.size} selecionados`))}`;
          }
        };
      });
    };

    paint();
    dlg.showModal();
  }

  return { KINDS, STATUSES, raidScore, raidLevel, normalizeRaid, normalizeDecision, matrixCounts, summarizeRaid, render };
});
