/* ============================================================================
   Ziza — Unificar cartões vinculados (v186)
   Diálogo usado pelo painel "Cartões Relacionados" (Modo Profissional e Pessoal).
   Você escolhe o cartão principal; os outros são arquivados e todo o conteúdo
   (notas, atas, checklist, anexos, tags) passa para ele. Dá para desfazer.
   ============================================================================ */
(function (root) {
  "use strict";

  const esc = s => (root.MyPlanUtils?.esc ? root.MyPlanUtils.esc(s) : String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m])));
  const tt = (key, fallback, vars) => {
    try {
      const v = root.MyPlanI18n?.t?.(key, vars, fallback);
      return v && v !== key ? v : fallback;
    } catch { return fallback; }
  };
  const say = msg => {
    if (typeof root.showToast === "function") root.showToast(msg);
    else if (typeof root.toast === "function") root.toast(msg);
    else if (typeof root.MyPlanUtils?.toast === "function") root.MyPlanUtils.toast(msg);
    else if (typeof root.MyPlanStateBridge?.toast === "function") root.MyPlanStateBridge.toast(msg);
  };
  const fmtDate = iso => {
    const d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleDateString();
  };

  function findTripOf(trips, cardId) {
    return (trips || []).find(t => (t?.data?.activities || []).some(a => a && a.id === cardId)) || null;
  }
  function cardIn(trip, cardId) {
    return (trip?.data?.activities || []).find(a => a && a.id === cardId) || null;
  }

  /**
   * Abre o diálogo para o cartão `cardId`.
   * trips: lista de projetos visíveis (o diálogo acha o projeto do cartão).
   * onDone(tripId): chamado depois de unificar ou desfazer, para recarregar a tela.
   */
  async function open({ cardId, trips, onDone }) {
    const api = root.FeriasApi;
    const trip = findTripOf(trips, cardId);
    if (!api || !trip) { say(tt("merge.noTrip", "Não encontrei o projeto deste cartão.")); return; }
    const card = cardIn(trip, cardId);
    let group = [];
    try {
      group = await api.linkedCardGroup(trip.id, cardId);
    } catch (err) {
      say(err.message || tt("merge.err", "Não foi possível unificar agora."));
      return;
    }
    const others = group.filter(c => c.id !== cardId);

    // Desfazer: fusões feitas neste cartão (principal) ou este cartão já arquivado dentro de outro
    const undoItems = [];
    (Array.isArray(card?.merges) ? card.merges : []).forEach(m => {
      undoItems.push({ principalId: cardId, mergeId: m.mergeId, label: tt("merge.undoLabel", "Desfazer unificação de {n} cartão(ões) — {d}", { n: (m.absorbed || []).length, d: fmtDate(m.at) }) });
    });
    if (card?.archived && card.mergedInto && card.mergeId) {
      undoItems.push({ principalId: card.mergedInto, mergeId: card.mergeId, label: tt("merge.undoThis", "Desfazer: este cartão foi unificado em outro") });
    }

    const dlg = root.document.createElement("dialog");
    dlg.className = "cm-dialog";
    dlg.innerHTML = `
      <form method="dialog" class="cm-form">
        <h3>${esc(tt("merge.title", "Unificar cartões vinculados"))}</h3>
        ${others.length
          ? `<p class="cm-intro">${esc(tt("merge.intro", "Escolha o cartão que vai ficar. Os outros serão arquivados, e todo o conteúdo (notas, atas, checklist, anexos e etiquetas) passa para ele. Você pode desfazer depois."))}</p>
             <div class="cm-list" role="radiogroup" aria-label="${esc(tt("merge.principal", "Cartão principal"))}">
               ${group.map(c => `<label class="cm-item">
                   <input type="radio" name="cm-principal" value="${esc(c.id)}" ${c.id === cardId ? "checked" : ""}>
                   <span><strong>${esc(c.name || tt("merge.untitled", "Sem título"))}</strong>${c.start ? `<small>${esc(c.start)}</small>` : ""}</span>
                 </label>`).join("")}
             </div>`
          : `<p class="cm-intro">${esc(tt("merge.needTwo", "Este cartão não tem outros cartões vinculados. Vincule um cartão antes de unificar."))}</p>`}
        ${undoItems.length ? `<div class="cm-undo"><h4>${esc(tt("merge.undoTitle", "Desfazer unificação"))}</h4>
          ${undoItems.map((u, i) => `<button type="button" class="btn ghost small" data-cm-undo="${i}">${esc(u.label)}</button>`).join("")}</div>` : ""}
        <div class="cm-actions">
          <button value="cancel" class="btn ghost">${esc(tt("merge.cancel", "Cancelar"))}</button>
          ${others.length ? `<button type="button" class="btn primary" data-cm-go>${esc(tt("merge.confirm", "Unificar"))}</button>` : ""}
        </div>
      </form>`;
    root.document.body.appendChild(dlg);
    const close = () => { try { dlg.close(); } catch {} dlg.remove(); };
    dlg.addEventListener("close", () => dlg.remove());
    dlg.querySelector("[data-cm-go]")?.addEventListener("click", async () => {
      const principalId = dlg.querySelector('input[name="cm-principal"]:checked')?.value || cardId;
      const absorbedIds = group.map(c => c.id).filter(id => id !== principalId);
      if (!absorbedIds.length) return;
      try {
        await api.mergeLinkedCards(trip.id, principalId, absorbedIds);
        close();
        say(tt("merge.done", "Cartões unificados. Os outros ficaram arquivados e podem ser desfeitos."));
        if (typeof onDone === "function") onDone(trip.id);
      } catch (err) {
        say(err.message || tt("merge.err", "Não foi possível unificar agora."));
      }
    });
    dlg.querySelectorAll("[data-cm-undo]").forEach(btn => btn.addEventListener("click", async () => {
      const u = undoItems[Number(btn.dataset.cmUndo)];
      if (!u) return;
      try {
        await api.unmergeLinkedCards(trip.id, u.principalId, u.mergeId);
        close();
        say(tt("merge.undone", "Unificação desfeita. Os cartões voltaram ao estado anterior."));
        if (typeof onDone === "function") onDone(trip.id);
      } catch (err) {
        say(err.message || tt("merge.err", "Não foi possível desfazer agora."));
      }
    }));
    try { dlg.showModal(); } catch { dlg.setAttribute("open", ""); }
  }

  root.MyPlanCardMerge = { open };
})(typeof window !== "undefined" ? window : globalThis);
