/* ==========================================================================
   Ziza — Lixeira (soft delete 30 dias) e Trilha de Auditoria do cartão.
   Os cartões excluídos ficam em data.trash com anexos preservados; o servidor
   mantém o histórico append-only por cartão em /api/trips/:id/audit.
   ========================================================================== */
(function (root) {
  "use strict";
  const t = (k, v, fb) => (root.MyPlanI18n ? root.MyPlanI18n.t(k, v || null, fb) : fb);
  const U = () => root.MyPlanUtils;
  const esc = s => U().esc(s);
  const ico = (n, s = 15) => root.MyPlanIcons.icon(n, s);
  const C = () => root.MyPlanHubCore || {};

  function render(host, hub) {
    const data = hub.getData();
    if (!data) { host.innerHTML = hub.emptyState("trash", t("pm.common.noProject", null, "Abra um projeto profissional para usar este recurso.")); return; }
    const viewer = hub.isViewer();
    if (!viewer && U().purgeExpiredTrash(data) > 0) hub.save(null);
    const items = (Array.isArray(data.trash) ? data.trash : []).filter(e => e && e.card);
    const cols = Array.isArray(data.columns) ? data.columns : [];
    const colName = id => cols.find(c => c.id === id)?.title || "";

    host.innerHTML = `
      <div class="pm-sec-head">
        <div><h3>${ico("trash", 16)} ${esc(t("pm.trash.title", null, "Lixeira"))}</h3>
        <p class="muted small">${esc(t("pm.trash.lead", null, "Cartões excluídos ficam aqui por 30 dias com anexos e dependências. Depois disso são removidos definitivamente."))}</p></div>
        ${items.length && !viewer ? `<button type="button" class="btn ghost small" data-trash-empty>${ico("trash")} ${esc(t("pm.trash.emptyNow", null, "Esvaziar lixeira"))}</button>` : ""}
      </div>
      ${items.length ? `<div class="pm-trash-list">${items.map(e => {
        const left = U().trashDaysLeft(e);
        const nAtt = Array.isArray(e.card.attachments) ? e.card.attachments.length : 0;
        const nSub = Array.isArray(e.card.subtasks) ? e.card.subtasks.length : 0;
        return `<div class="pm-trash-item">
          <div>
            <strong>${esc(e.card.name || t("pm.common.card", null, "Cartão"))}</strong>
            <span class="muted small">${esc(colName(e.columnId) || e.card.type || "")}${e.card.start ? ` · ${esc(hub.fmtDate(e.card.start))}` : ""}${nAtt ? ` · ${esc(t("pm.trash.attN", { n: nAtt }, `${nAtt} anexos`))}` : ""}${nSub ? ` · ${esc(t("pm.trash.subN", { n: nSub }, `${nSub} itens`))}` : ""}</span>
            <span class="muted small pm-tabnum">${esc(t("pm.trash.deletedBy", { who: e.deletedBy || "—", when: hub.fmtDate(String(e.deletedAt || "").slice(0, 10)) }, `Excluído por ${e.deletedBy || "—"} em ${String(e.deletedAt || "").slice(0, 10)}`))} · ${esc(t("pm.trash.daysLeft", { n: left }, `${left} dias restantes`))}</span>
          </div>
          ${viewer ? "<span></span>" : `<div class="pm-row">
            <button type="button" class="btn primary small" data-restore="${esc(e.id)}">${ico("rotateCcw")} ${esc(t("pm.trash.restore", null, "Restaurar"))}</button>
            <button type="button" class="btn ghost small is-danger" data-purge="${esc(e.id)}" title="${esc(t("pm.trash.purge", null, "Excluir definitivamente"))}">${ico("trash")} ${esc(t("pm.trash.purgeNow", null, "Excluir agora"))}</button>
          </div>`}
        </div>`;
      }).join("")}</div>` : hub.emptyState("trash", t("pm.trash.empty", null, "A lixeira está vazia."))}`;

    host.querySelectorAll("[data-restore]").forEach(b => {
      b.onclick = () => {
        const card = U().restoreFromTrash(data, b.dataset.restore);
        if (!card) return;
        hub.save(t("pm.trash.restored", null, "Cartão restaurado"));
        C().renderAll?.();
        render(host, hub);
      };
    });
    host.querySelectorAll("[data-purge]").forEach(b => {
      b.onclick = () => {
        if (!confirm(t("pm.trash.confirmPurge", null, "Excluir este cartão definitivamente? Esta ação não pode ser desfeita."))) return;
        if (!(U().purgeTrashEntry && U().purgeTrashEntry(data, b.dataset.purge))) data.trash = (data.trash || []).filter(e => e && e.id !== b.dataset.purge);
        hub.save(t("pm.trash.purged", null, "Cartão excluído definitivamente"));
        render(host, hub);
      };
    });
    host.querySelector("[data-trash-empty]")?.addEventListener("click", () => {
      if (!confirm(t("pm.trash.confirmEmpty", { n: items.length }, `Excluir definitivamente ${items.length} cartão(ões)? Esta ação não pode ser desfeita.`))) return;
      const all = (data.trash || []).map(e => e && e.id).filter(Boolean);
      if (U().purgeTrashEntry) all.forEach(id => U().purgeTrashEntry(data, id));
      data.trash = [];
      hub.save(t("pm.trash.purged", null, "Cartão excluído definitivamente"));
      render(host, hub);
    });
  }

  /* ---------- Trilha de auditoria no modal do cartão ---------- */
  const FIELD_KEYS = {
    name: "pm.common.name", columnId: "pm.ai.list", start: "pm.common.start", end: "pm.common.end",
    deadline: "pm.deps.deadline", priority: "pm.ai.priority", type: "pm.audit.type", progress: "pm.audit.progress",
    completed: "pm.audit.completed", location: "pm.audit.location", assignees: "pm.ai.assignees",
    tags: "pm.audit.tags", checklist: "pm.audit.checklist", attachments: "pm.audit.attachments"
  };
  const fieldLabel = f => t(FIELD_KEYS[f] || `pm.audit.${f}`, null, f);

  function showValue(field, v) {
    const s = String(v == null ? "" : v);
    if (!s) return t("pm.audit.blank", null, "(vazio)");
    if (field === "completed") return s === "1" ? t("pm.audit.yes", null, "sim") : t("pm.audit.no", null, "não");
    if (field === "progress") return `${s}%`;
    if (field === "columnId") {
      const data = C().getActiveTrip?.()?.data;
      return (data?.columns || []).find(c => c.id === s)?.title || s;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return C().fmtDate ? C().fmtDate(s) : s;
    return s.replace(/\|/g, ", ");
  }

  function entryText(e) {
    if (e.action === "created") return t("pm.audit.created", null, "Cartão criado");
    if (e.action === "trashed") return t("pm.audit.trashed", null, "Movido para a lixeira");
    if (e.action === "deleted") return t("pm.audit.deleted", null, "Cartão excluído");
    return t("pm.audit.changed", { field: fieldLabel(e.field), from: showValue(e.field, e.from), to: showValue(e.field, e.to) },
      `${fieldLabel(e.field)}: ${showValue(e.field, e.from)} → ${showValue(e.field, e.to)}`);
  }

  async function mountAuditTrail(host, tripId, cardId) {
    if (!host || !tripId || !cardId) return;
    host.innerHTML = `<div class="pm-card-sec"><h4>${ico("clock", 14)} ${esc(t("pm.audit.title", null, "Histórico de alterações"))}</h4><p class="muted small">${esc(t("pm.audit.loading", null, "Carregando…"))}</p></div>`;
    let entries = [];
    try {
      const r = await root.FeriasApi.enterpriseCall("GET", `/api/trips/${encodeURIComponent(tripId)}/audit?cardId=${encodeURIComponent(cardId)}&limit=40`);
      entries = Array.isArray(r.entries) ? r.entries : [];
    } catch {
      host.innerHTML = `<div class="pm-card-sec"><h4>${ico("clock", 14)} ${esc(t("pm.audit.title", null, "Histórico de alterações"))}</h4><p class="muted small">${esc(t("pm.audit.failed", null, "Não foi possível carregar o histórico."))}</p></div>`;
      return;
    }
    const fmtWhen = iso => {
      const s = String(iso || "");
      const d = C().fmtDate ? C().fmtDate(s.slice(0, 10)) : s.slice(0, 10);
      return `${d} ${s.slice(11, 16)}`;
    };
    host.innerHTML = `<div class="pm-card-sec">
      <h4>${ico("clock", 14)} ${esc(t("pm.audit.title", null, "Histórico de alterações"))}</h4>
      ${entries.length ? `<ul class="pm-log pm-audit-log">${entries.map(e => `<li>
        <span class="muted pm-tabnum">${esc(fmtWhen(e.at))}</span>
        <span>${esc(entryText(e))}${e.by ? ` <span class="muted">— ${esc(e.by)}</span>` : ""}</span>
      </li>`).join("")}</ul>` : `<p class="muted small">${esc(t("pm.audit.empty", null, "Nenhuma alteração registrada ainda."))}</p>`}
    </div>`;
  }

  root.MyPlanTrash = { render, mountAuditTrail };
})(window);
