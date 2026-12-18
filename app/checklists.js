/* ==========================================================================
   Ziza — Motor Unificado de Checklists (Global + Drag & Drop Desktop/Mobile)
   Agregação automática dos itens de todos os cartões ativos (Pro e Pessoal),
   Filtros completos, Classificação, Drag & Drop de prioridade e Sincronização.
   ========================================================================== */
(() => {
  const PRIO_RANK = { Alta: 1, "Média": 2, Baixa: 3 };
  /* v192: prazo ou período do item via seletor com semana do ano (fallback: campo de data nativo). */
  const chkDateCtl = (e, idx) => {
    const DR = window.MyPlanDateRange;
    const tgt = e.kind === "card-subtask" ? e.subtask : e.manualItem;
    const st = (tgt && tgt.startDate) || "";
    if (!DR) return `<input type="date" class="chk-inline-date ${e.ownDate ? "has-date" : ""}" data-chk-edit-date="${idx}" value="${esc(e.ownDate)}" aria-label="Prazo do item">`;
    const lbl = e.ownDate ? DR.label(st, e.ownDate) : "";
    return `<button type="button" class="chk-inline-date chk-date-btn ${e.ownDate ? "has-date" : ""} ${st && e.ownDate ? "has-range" : ""}" data-chk-date-btn="${idx}" title="${esc(DR.title(st, e.ownDate))}"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/></svg>${lbl ? `<span>${esc(lbl)}</span>` : ""}</button>`;
  };
  const esc = s => (window.MyPlanUtils?.esc ? window.MyPlanUtils.esc(s) : String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));

  const stateByScope = {
    personal: {
      sort: "manual",
      filters: { search: "", status: "", prio: "", type: "", list: "", assignee: "", tag: "", dateFrom: "", dateTo: "" }
    },
    pro: {
      sort: "manual",
      filters: { search: "", status: "", prio: "", type: "", list: "", assignee: "", tag: "", dateFrom: "", dateTo: "" }
    }
  };

  function normScope(scope) {
    return scope === "pro" ? "pro" : "personal";
  }

  function normPrio(p) {
    if (p === "Alta" || p === "Baixa" || p === "Média") return p;
    return "Média";
  }
  /* v212: prioridade efetiva do item = a escolhida manualmente ou, por padrão, a do cartão */
  const U = () => window.MyPlanUtils || {};
  const isPrioManual = st => (U().isChecklistPrioManual ? U().isChecklistPrioManual(st) : Boolean(st && st.prio && st.prio !== "Média"));
  const itemPrio = (st, cardPrio) => (U().checklistItemPrio ? U().checklistItemPrio(st, cardPrio) : normPrio(isPrioManual(st) ? st.prio : cardPrio));
  const setItemPrio = (st, v) => { if (U().setChecklistItemPrio) U().setChecklistItemPrio(st, v); else if (v) { st.prio = v; st.prioManual = true; } else { delete st.prio; delete st.prioManual; } };
  const tPrio = p => (p === "Alta" ? tChkSafe("prioHigh", "Alta") : p === "Baixa" ? tChkSafe("prioLow", "Baixa") : tChkSafe("prioMedium", "Média"));
  function tChkSafe(k, fb) { return window.MyPlanI18n?.t ? window.MyPlanI18n.t(`chkOpt.${k}`, null, fb) : fb; }
  /** Seletor de prioridade do menu Checklist (item de cartão ganha a opção "Do cartão"). */
  function prioSelectOpen(e, idx, cls) {
    const opts = ["Alta", "Média", "Baixa"].map(p => `<option value="${p}" ${!e.prioInherited && e.prio === p ? "selected" : ""}>${esc(tPrio(p))}</option>`).join("");
    const inherit = e.kind === "card-subtask"
      ? `<option value="" ${e.prioInherited ? "selected" : ""}>${esc(tChkSafe("prioCard", "Do cartão ({p})").replace("{p}", tPrio(e.cardPrio)))}</option>`
      : "";
    return `<select class="chk-prio-sel ${cls} ${e.prioInherited ? "is-inherited" : ""}" data-chk-prio="${idx}" aria-label="${esc(tChkSafe("prio", "Prioridade"))}" title="${esc(e.prioInherited ? tChkSafe("prioInheritedHint", "Prioridade herdada do cartão. Escolha outra para mudar só este item.") : tChkSafe("prio", "Prioridade"))}">${inherit}${opts}`;
  }

  function countActiveFilters(f) {
    let n = 0;
    if (f.search) n++;
    if (f.status) n++;
    if (f.prio) n++;
    if (f.type) n++;
    if (f.list) n++;
    if (f.assignee) n++;
    if (f.tag) n++;
    if (f.dateFrom || f.dateTo) n++;
    return n;
  }

  /* ---------- DRAG & DROP UNIFICADO (DESKTOP HTML5 + MOBILE TOUCH/POINTER) ---------- */
  function bindDragReorder(container, itemSelector, handleSelector, onReorder) {
    if (!container || typeof onReorder !== "function") return;
    let dragFromIdx = -1;

    const getItems = () => [...container.querySelectorAll(itemSelector)];
    const clearClasses = () => getItems().forEach(el => el.classList.remove("dragging-row", "drag-over"));

    // 1. Desktop HTML5 Drag & Drop
    getItems().forEach((el, idx) => {
      el.setAttribute("draggable", "true");
      el.dataset.dndIdx = String(idx);

      el.addEventListener("dragstart", ev => {
        if (ev.target && ev.target.closest("input, select, textarea, button, a")) {
          ev.preventDefault();
          return;
        }
        dragFromIdx = parseInt(el.dataset.dndIdx, 10);
        el.classList.add("dragging-row");
        if (ev.dataTransfer) {
          ev.dataTransfer.effectAllowed = "move";
          ev.dataTransfer.setData("text/plain", String(dragFromIdx));
        }
      });

      el.addEventListener("dragover", ev => {
        ev.preventDefault();
        if (ev.dataTransfer) ev.dataTransfer.dropEffect = "move";
        const targetIdx = parseInt(el.dataset.dndIdx, 10);
        if (dragFromIdx >= 0 && dragFromIdx !== targetIdx) {
          clearClasses();
          const src = getItems()[dragFromIdx];
          if (src) src.classList.add("dragging-row");
          el.classList.add("drag-over");
        }
      });

      el.addEventListener("dragleave", () => el.classList.remove("drag-over"));

      el.addEventListener("drop", ev => {
        ev.preventDefault();
        const toIdx = parseInt(el.dataset.dndIdx, 10);
        const fromIdx = dragFromIdx >= 0 ? dragFromIdx : parseInt(ev.dataTransfer?.getData("text/plain") || "-1", 10);
        dragFromIdx = -1;
        clearClasses();
        if (fromIdx >= 0 && toIdx >= 0 && fromIdx !== toIdx) {
          onReorder(fromIdx, toIdx);
        }
      });

      el.addEventListener("dragend", () => {
        dragFromIdx = -1;
        clearClasses();
      });

      // 2. Mobile / Touch Pointer Drag via alça ⋮⋮
      const handle = handleSelector ? el.querySelector(handleSelector) : el;
      if (handle) {
        handle.addEventListener("touchstart", ev => {
          if (ev.touches.length !== 1) return;
          const fromIdx = parseInt(el.dataset.dndIdx, 10);
          let currentTargetIdx = fromIdx;
          el.classList.add("dragging-row");

          const onMove = mv => {
            if (!mv.touches || !mv.touches.length) return;
            mv.preventDefault();
            const touch = mv.touches[0];
            const items = getItems();
            let hitIdx = currentTargetIdx;
            for (let i = 0; i < items.length; i++) {
              const r = items[i].getBoundingClientRect();
              if (touch.clientY >= r.top && touch.clientY <= r.bottom) {
                hitIdx = i;
                break;
              }
            }
            if (hitIdx !== currentTargetIdx) {
              currentTargetIdx = hitIdx;
              items.forEach((it, i) => it.classList.toggle("drag-over", i === hitIdx && i !== fromIdx));
            }
          };

          const onEnd = () => {
            document.removeEventListener("touchmove", onMove);
            document.removeEventListener("touchend", onEnd);
            document.removeEventListener("touchcancel", onEnd);
            clearClasses();
            if (currentTargetIdx >= 0 && currentTargetIdx !== fromIdx) {
              onReorder(fromIdx, currentTargetIdx);
            }
          };

          document.addEventListener("touchmove", onMove, { passive: false });
          document.addEventListener("touchend", onEnd);
          document.addEventListener("touchcancel", onEnd);
        }, { passive: true });
      }
    });
  }

  /* ---------- AGREGAÇÃO DE ITENS DE TODOS OS CARTÕES ATIVOS + AVULSOS ---------- */
  function buildEntries({ activities, manualChecklist, getTypeInfo, getListName, getAssignees }) {
    const entries = [];
    let fallbackSeq = 0;

    (activities || []).forEach(card => {
      if (!card || card.archived) return;
      const subs = Array.isArray(card.subtasks) ? card.subtasks : [];
      if (!subs.length) return;
      const typeInfo = getTypeInfo ? getTypeInfo(card.type) : { id: card.type || "Outro", short: card.type || "Outro", color: "#2563eb" };
      const listName = getListName ? getListName(card) : "";
      const listId = card.columnId || card.personalColId || "";
      const assignees = getAssignees ? getAssignees(card) : [];
      const tags = Array.isArray(card.tags) ? card.tags : [];
      const cardDate = card.start || card.end || "";

      subs.forEach((st, subIdx) => {
        if (!st || !String(st.text || "").trim()) return;
        if (!st.id) st.id = `sub_${card.id}_${subIdx}_${Date.now().toString(36)}`;
        const orderVal = Number.isFinite(Number(st.globalOrder)) ? Number(st.globalOrder) : (100000 + fallbackSeq++);
        entries.push({
          uid: `card::${card.id}::${st.id}`,
          kind: "card-subtask",
          card,
          cardId: card.id,
          cardName: card.name || "Sem título",
          cardTypeId: typeInfo.id || card.type || "Outro",
          cardTypeLabel: typeInfo.short || typeInfo.id || card.type || "Outro",
          cardTypeColor: typeInfo.color || "#2563eb",
          listId,
          listName,
          assignees,
          tags,
          subtask: st,
          subtaskId: st.id,
          subtaskIdx: subIdx,
          text: String(st.text || "").trim(),
          done: Boolean(st.done),
          prio: itemPrio(st, card.priority),
          prioInherited: !isPrioManual(st),
          cardPrio: normPrio(card.priority),
          ownDate: String(st.dueDate || "").slice(0, 10),
          cardDate: String(cardDate || "").slice(0, 10),
          date: st.dueDate || cardDate || "",
          notes: "",
          globalOrder: orderVal
        });
      });
    });

    (manualChecklist || []).forEach((it, idx) => {
      if (!it) return;
      const orderVal = Number.isFinite(Number(it.globalOrder)) ? Number(it.globalOrder) : (200000 + idx);
      entries.push({
        uid: `manual::${it.id}`,
        kind: "manual",
        manualItem: it,
        manualId: it.id,
        card: null,
        cardId: "",
        cardName: it.cat ? `Avulso · ${it.cat}` : "Item Avulso",
        cardTypeId: "__manual__",
        cardTypeLabel: it.cat || "Checklist",
        cardTypeColor: "#64748b",
        listId: "",
        listName: "",
        assignees: [],
        tags: [],
        text: String(it.item || "").trim(),
        done: it.status === "Concluído",
        prio: normPrio(it.prio),
        ownDate: String(it.dueDate || "").slice(0, 10),
        cardDate: "",
        date: it.dueDate || "",
        notes: it.notes || "",
        globalOrder: orderVal
      });
    });

    return entries;
  }

  function applyFilters(entries, f) {
    const q = String(f.search || "").trim().toLowerCase();
    const personQ = String(f.person || "").trim().toLowerCase();
    return entries.filter(e => {
      if (q) {
        const hay = `${e.text} ${e.cardName} ${e.cardTypeLabel} ${e.listName} ${e.notes} ${e.assignees.join(" ")} ${e.tags.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (f.status === "pending" && e.done) return false;
      if (f.status === "done" && !e.done) return false;
      if (f.prio && e.prio !== f.prio) return false;
      if (f.kind && e.kind !== f.kind) return false;
      if (f.type && e.cardTypeId !== f.type) return false;
      if (f.list && e.listId !== f.list) return false;
      if (f.assignee && !e.assignees.some(a => a.toLowerCase() === f.assignee.toLowerCase())) return false;
      if (personQ) {
        const pHay = `${e.assignees.join(" ")} ${e.text} ${e.cardName} ${e.notes}`.toLowerCase();
        if (!pHay.includes(personQ)) return false;
      }
      if (f.tag && !e.tags.some(t => t.toLowerCase() === f.tag.toLowerCase())) return false;
      if (f.year && (!e.date || !String(e.date).startsWith(f.year))) return false;
      if (f.month && (!e.date || String(e.date).slice(5, 7) !== f.month)) return false;
      if (f.dateFrom && (!e.date || e.date < f.dateFrom)) return false;
      if (f.dateTo && (!e.date || e.date > f.dateTo)) return false;
      return true;
    });
  }

  function sortEntries(entries, sortMode) {
    const list = entries.slice();
    const cmpText = (a, b) => String(a || "").localeCompare(String(b || ""), "pt-BR", { sensitivity: "base" });
    const cmpDateAsc = (a, b) => {
      if (!a && !b) return 0;
      if (!a) return 1;
      if (!b) return -1;
      return a.localeCompare(b);
    };
    const cmpDateDesc = (a, b) => {
      if (!a && !b) return 0;
      if (!a) return 1;
      if (!b) return -1;
      return b.localeCompare(a);
    };
    list.sort((a, b) => {
      switch (sortMode) {
        case "prio_desc":
          return (PRIO_RANK[a.prio] || 2) - (PRIO_RANK[b.prio] || 2) || a.globalOrder - b.globalOrder;
        case "prio_asc":
          return (PRIO_RANK[b.prio] || 2) - (PRIO_RANK[a.prio] || 2) || a.globalOrder - b.globalOrder;
        case "date_asc":
          return cmpDateAsc(a.date, b.date) || (PRIO_RANK[a.prio] || 2) - (PRIO_RANK[b.prio] || 2);
        case "date_desc":
          return cmpDateDesc(a.date, b.date) || (PRIO_RANK[a.prio] || 2) - (PRIO_RANK[b.prio] || 2);
        case "type_asc":
          return cmpText(a.cardTypeLabel, b.cardTypeLabel) || cmpText(a.cardName, b.cardName) || a.globalOrder - b.globalOrder;
        case "card_asc":
          return cmpText(a.cardName, b.cardName) || a.globalOrder - b.globalOrder;
        case "status_pending":
          return (a.done === b.done ? 0 : (a.done ? 1 : -1)) || (PRIO_RANK[a.prio] || 2) - (PRIO_RANK[b.prio] || 2) || a.globalOrder - b.globalOrder;
        case "manual":
        default:
          return a.globalOrder - b.globalOrder || (PRIO_RANK[a.prio] || 2) - (PRIO_RANK[b.prio] || 2);
      }
    });
    return list;
  }

  function populateSelect(sel, defaultLabel, options, currentVal) {
    if (!sel) return;
    const html = [`<option value="">${esc(defaultLabel)}</option>`]
      .concat(options.map(([v, lbl]) => `<option value="${esc(v)}"${v === currentVal ? " selected" : ""}>${esc(lbl)}</option>`))
      .join("");
    sel.innerHTML = html;
    if (currentVal && !options.some(([v]) => v === currentVal)) sel.value = "";
    else sel.value = currentVal || "";
  }

  /* ---------- RENDERIZAÇÃO GLOBAL DO MENU CHECKLIST ---------- */
  function renderGlobalChecklist(opts) {
    const {
      scope = "personal",
      rootEl,
      activities,
      manualChecklist,
      allTypes = [],
      allLists = [],
      allAssignees = [],
      allTags = [],
      getTypeInfo,
      getListName,
      getAssignees,
      fmtBR,
      onOpenCard,
      onPromoteSubtask,
      onEditManual,
      onDeleteManual,
      onSyncCardProgress,
      onSave
    } = opts;

    if (!rootEl) return;
    const sc = normScope(scope);
    const stScope = stateByScope[sc];
    const f = stScope.filters;

    const allEntries = buildEntries({ activities, manualChecklist, getTypeInfo, getListName, getAssignees });
    const doneTotal = allEntries.filter(e => e.done).length;
    const totalCount = allEntries.length;

    const progEl = rootEl.querySelector("[data-chk-progress]");
    const barEl = rootEl.querySelector("[data-chk-bar]");
    if (progEl) progEl.textContent = `${doneTotal}/${totalCount}`;
    if (barEl) barEl.style.width = `${totalCount ? Math.round((doneTotal / totalCount) * 100) : 0}%`;

    // Popular selects do popover de filtros
    const typeOpts = allTypes.map(t => [t.id, t.short || t.label || t.id]);
    if (allEntries.some(e => e.kind === "manual")) typeOpts.push(["__manual__", "Item Avulso"]);
    populateSelect(rootEl.querySelector("[data-chk-f='type']"), "Todos os tipos", typeOpts, f.type);
    populateSelect(rootEl.querySelector("[data-chk-f='list']"), "Todas as listas", allLists.map(l => [l.id, l.title || l.name || l.id]), f.list);
    if (sc === "pro") {
      populateSelect(rootEl.querySelector("[data-chk-f='assignee']"), "Todos os responsáveis", allAssignees.map(a => [a, a]), f.assignee);
    }
    populateSelect(rootEl.querySelector("[data-chk-f='tag']"), "Todas as tags", allTags.map(t => [t, t]), f.tag);

    // Sincronizar inputs de filtro com estado atual
    const syncField = (k, val) => {
      const el = rootEl.querySelector(`[data-chk-f='${k}']`);
      if (el && el.value !== (val || "")) el.value = val || "";
    };
    syncField("search", f.search);
    syncField("status", f.status);
    syncField("prio", f.prio);
    syncField("dateFrom", f.dateFrom);
    syncField("dateTo", f.dateTo);

    const sortSel = rootEl.querySelector("[data-chk-sort]");
    if (sortSel && sortSel.value !== stScope.sort) sortSel.value = stScope.sort;

    const activeCnt = countActiveFilters(f);
    const fBtn = rootEl.querySelector("[data-chk-filter-btn]");
    const fCnt = rootEl.querySelector("[data-chk-filter-count]");
    const fClr = rootEl.querySelector("[data-chk-clear-filters]");
    if (fBtn) fBtn.classList.toggle("has-active", activeCnt > 0);
    if (fCnt) { fCnt.textContent = activeCnt ? String(activeCnt) : ""; fCnt.hidden = !activeCnt; }
    if (fClr) fClr.hidden = !activeCnt;

    // Filtrar e ordenar
    const filtered = applyFilters(allEntries, f);
    const sorted = sortEntries(filtered, stScope.sort);

    // Helper para persistir ordem manual após Drag & Drop ou ▲/▼
    const persistReorder = (fromIdx, toIdx) => {
      if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx || fromIdx >= sorted.length || toIdx >= sorted.length) return;
      const reorderedVisible = sorted.slice();
      const [moved] = reorderedVisible.splice(fromIdx, 1);
      reorderedVisible.splice(toIdx, 0, moved);

      // Reconstruir lista global completa mantendo itens ocultos pelo filtro nas suas posições relativas
      const visibleSet = new Set(reorderedVisible.map(x => x.uid));
      const fullCurrent = sortEntries(allEntries, stScope.sort);
      let visCursor = 0;
      const finalOrder = fullCurrent.map(item => (visibleSet.has(item.uid) ? reorderedVisible[visCursor++] : item));

      finalOrder.forEach((item, orderIdx) => {
        if (item.kind === "card-subtask" && item.subtask) {
          item.subtask.globalOrder = orderIdx;
        } else if (item.kind === "manual" && item.manualItem) {
          item.manualItem.globalOrder = orderIdx;
        }
      });

      stScope.sort = "manual";
      onSave?.("Prioridade do checklist atualizada!");
    };

    const prioClass = p => (p === "Alta" ? "is-alta" : p === "Baixa" ? "is-baixa" : "is-media");
    const fmtDate = iso => (iso && fmtBR ? fmtBR(iso) : (iso || "—"));

    // Tabela Desktop
    const tb = rootEl.querySelector("table");
    if (tb) {
      if (!sorted.length) {
        tb.innerHTML = `<tbody><tr><td colspan="7" class="muted" style="text-align:center;padding:28px">
          ${totalCount ? "Nenhum item de checklist corresponde aos filtros selecionados." : "Nenhum item de checklist encontrado. Adicione itens dentro dos seus cartões ou clique em Item."}
        </td></tr></tbody>`;
      } else {
        let html = `<thead><tr>
          <th style="width:32px" title="Arraste para alterar prioridade"></th>
          <th style="width:36px"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></th>
          <th>Item do Checklist</th>
          <th style="width:112px">Prioridade</th>
          <th style="width:104px">Data</th>
          <th style="width:128px">Tipo</th>
          <th>Cartão de Origem</th>
          <th style="width:118px">Ações</th>
        </tr></thead><tbody>`;

        sorted.forEach((e, idx) => {
          const originBtn = e.kind === "card-subtask"
            ? `<button type="button" class="chk-origin-badge" data-chk-open-card="${esc(e.cardId)}" title="Abrir cartão: ${esc(e.cardName)}">
                 <span class="chk-origin-dot" style="background:${esc(e.cardTypeColor)}"></span>
                 <span class="chk-origin-txt">${esc(e.cardName)}</span>
                 <span class="chk-origin-arrow" aria-hidden="true"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><line x1='7' y1='17' x2='17' y2='7'/><polyline points='7 7 17 7 17 17'/></svg></span>
               </button>`
            : `<span class="chk-origin-badge is-manual">${esc(e.cardName)}</span>`;

          const promoteBtn = onPromoteSubtask
            ? `<button type="button" class="icon-btn chk-promote-btn" data-chk-promote="${idx}" title="Transformar em cartão" aria-label="Transformar em cartão"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><line x1='7' y1='17' x2='17' y2='7'/><polyline points='7 7 17 7 17 17'/></svg></button>`
            : "";

          const manualBtns = e.kind === "manual"
            ? `<button type="button" class="icon-btn" data-chk-medit="${esc(e.manualId)}" title="Editar"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'/></svg></button>
               <button type="button" class="icon-btn" data-chk-mdel="${esc(e.manualId)}" title="Excluir"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='3 6 5 6 21 6'/><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/><path d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/></svg></button>`
            : `<button type="button" class="icon-btn" data-chk-sdel="${idx}" title="Remover item do cartão"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='3 6 5 6 21 6'/><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/><path d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/></svg></button>`;

          const dateFallbackHint = (!e.ownDate && e.cardDate)
            ? `<div class="chk-date-inherited" title="Herdado da data do cartão">Cartão: ${esc(fmtDate(e.cardDate))}</div>`
            : "";

          html += `<tr class="chk-row chk-global-row ${e.done ? "done" : ""}" data-chk-idx="${idx}">
            <td><span class="drag-handle chk-drag-handle" title="Arraste para alterar prioridade">⋮⋮</span></td>
            <td><input type="checkbox" data-chk-toggle="${idx}" ${e.done ? "checked" : ""} aria-label="Concluir ${esc(e.text)}"></td>
            <td class="chk-text-cell">
              <textarea rows="1" class="chk-inline-text pm-checklist-autogrow" data-chk-edit-text="${idx}" aria-label="Editar item do checklist" title="Clique para editar diretamente">${esc(e.text)}</textarea>
              <div class="chk-inline-meta">
                ${e.listName ? `<span class="chk-meta-chip"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='8' y='2' width='8' height='4' rx='1'/><path d='M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2'/><path d='M9 12h6'/><path d='M9 16h6'/></svg> ${esc(e.listName)}</span>` : ""}
                ${e.assignees.length ? `<span class="chk-meta-chip"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='8' r='4'/><path d='M4 20c0-3.8 3.6-6 8-6s8 2.2 8 6'/></svg> ${esc(e.assignees.join(", "))}</span>` : ""}
              </div>
              ${e.notes ? `<div class="muted small">${esc(e.notes)}</div>` : ""}
            </td>
            <td>
              ${prioSelectOpen(e, idx, prioClass(e.prio))}
              </select>
            </td>
            <td class="chk-date-cell">
              ${chkDateCtl(e, idx)}
              ${dateFallbackHint}
            </td>
            <td><span class="chk-type-pill" style="--chk-type-c:${esc(e.cardTypeColor)}">${esc(e.cardTypeLabel)}</span></td>
            <td>${originBtn}</td>
            <td class="chk-actions-cell">
              <button type="button" class="icon-btn" data-chk-move="${idx}:-1" ${idx === 0 ? "disabled" : ""} title="Subir prioridade">▲</button>
              <button type="button" class="icon-btn" data-chk-move="${idx}:1" ${idx === sorted.length - 1 ? "disabled" : ""} title="Descer prioridade">▼</button>
              ${promoteBtn}
              ${manualBtns}
            </td>
          </tr>`;
        });
        tb.innerHTML = html + "</tbody>";
      }
    }

    // Cards Mobile
    const mc = rootEl.querySelector(".mobile-cards");
    if (mc) {
      if (!sorted.length) {
        mc.innerHTML = `<p class="muted" style="text-align:center;padding:18px 8px">${totalCount ? "Nenhum item corresponde aos filtros." : "Nenhum item de checklist encontrado."}</p>`;
      } else {
        mc.innerHTML = sorted.map((e, idx) => {
          const originBtn = e.kind === "card-subtask"
            ? `<button type="button" class="chk-origin-badge" data-chk-open-card="${esc(e.cardId)}">
                 <span class="chk-origin-dot" style="background:${esc(e.cardTypeColor)}"></span>
                 <span class="chk-origin-txt">${esc(e.cardName)}</span>
                 <span class="chk-origin-arrow"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><line x1='7' y1='17' x2='17' y2='7'/><polyline points='7 7 17 7 17 17'/></svg></span>
               </button>`
            : `<span class="chk-origin-badge is-manual">${esc(e.cardName)}</span>`;
          const promoteBtn = onPromoteSubtask
            ? `<button type="button" class="icon-btn chk-promote-btn" data-chk-promote="${idx}" title="Transformar em cartão"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><line x1='7' y1='17' x2='17' y2='7'/><polyline points='7 7 17 7 17 17'/></svg></button>`
            : "";
          const delBtn = e.kind === "manual"
            ? `<button type="button" class="icon-btn" data-chk-medit="${esc(e.manualId)}" title="Editar"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'/></svg></button>
               <button type="button" class="icon-btn" data-chk-mdel="${esc(e.manualId)}" title="Excluir"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='3 6 5 6 21 6'/><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/><path d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/></svg></button>`
            : `<button type="button" class="icon-btn" data-chk-sdel="${idx}" title="Remover item"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='3 6 5 6 21 6'/><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/><path d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/></svg></button>`;

          return `<div class="m-card chk-mobile-card ${e.done ? "done" : ""}" data-chk-idx="${idx}">
            <div class="m-card-head">
              <div class="chk-mobile-main">
                <span class="drag-handle chk-drag-handle" title="Arraste para reordenar">⋮⋮</span>
                <input type="checkbox" data-chk-toggle="${idx}" ${e.done ? "checked" : ""} aria-label="Concluir ${esc(e.text)}">
                <textarea rows="1" class="chk-inline-text chk-inline-text-mobile pm-checklist-autogrow" data-chk-edit-text="${idx}" aria-label="Editar item do checklist">${esc(e.text)}</textarea>
              </div>
              <div class="inline-actions">
                <button type="button" class="icon-btn" data-chk-move="${idx}:-1" ${idx === 0 ? "disabled" : ""} title="Subir">▲</button>
                <button type="button" class="icon-btn" data-chk-move="${idx}:1" ${idx === sorted.length - 1 ? "disabled" : ""} title="Descer">▼</button>
                ${promoteBtn}
                ${delBtn}
              </div>
            </div>
            <div class="chk-mobile-meta">
              ${prioSelectOpen(e, idx, prioClass(e.prio))}
              </select>
              <span class="chk-type-pill" style="--chk-type-c:${esc(e.cardTypeColor)}">${esc(e.cardTypeLabel)}</span>
              ${chkDateCtl(e, idx)}
            </div>
            <div class="chk-mobile-origin">${originBtn}</div>
          </div>`;
        }).join("");
      }
    }

    // Bind eventos de linha (desktop + mobile)
    const bindListEvents = host => {
      if (!host) return;
      host.querySelectorAll("[data-chk-toggle]").forEach(cb => {
        cb.onchange = () => {
          const entry = sorted[parseInt(cb.dataset.chkToggle, 10)];
          if (!entry) return;
          if (entry.kind === "card-subtask" && entry.subtask) {
            entry.subtask.done = cb.checked;
            onSyncCardProgress?.(entry.card);
            onSave?.(cb.checked ? "Item concluído e sincronizado com o cartão!" : "Item reaberto no cartão.");
          } else if (entry.kind === "manual" && entry.manualItem) {
            entry.manualItem.status = cb.checked ? "Concluído" : "Pendente";
            onSave?.(cb.checked ? "Item concluído!" : "");
          }
        };
      });

      host.querySelectorAll("[data-chk-prio]").forEach(sel => {
        sel.onchange = () => {
          const entry = sorted[parseInt(sel.dataset.chkPrio, 10)];
          if (!entry) return;
          if (entry.kind === "card-subtask" && entry.subtask) setItemPrio(entry.subtask, sel.value); // "" = volta a herdar do cartão
          else if (entry.kind === "manual" && entry.manualItem) entry.manualItem.prio = normPrio(sel.value);
          onSave?.(tChkSafe("prioSaved", "Prioridade atualizada!"));
        };
      });

      host.querySelectorAll("[data-chk-open-card]").forEach(btn => {
        btn.onclick = () => onOpenCard?.(btn.dataset.chkOpenCard);
      });

      host.querySelectorAll("[data-chk-move]").forEach(btn => {
        btn.onclick = () => {
          const [idxStr, deltaStr] = btn.dataset.chkMove.split(":");
          const idx = parseInt(idxStr, 10);
          const delta = parseInt(deltaStr, 10);
          persistReorder(idx, idx + delta);
        };
      });

      host.querySelectorAll("[data-chk-edit-text]").forEach(inp => {
        const commitText = () => {
          const entry = sorted[parseInt(inp.dataset.chkEditText, 10)];
          if (!entry) return;
          const nextText = String(inp.value || "").trim();
          if (!nextText) {
            inp.value = entry.text;
            return;
          }
          if (nextText === entry.text) return;
          if (entry.kind === "card-subtask" && entry.subtask) {
            entry.subtask.text = nextText;
            onSave?.("Item atualizado e sincronizado com o cartão!");
          } else if (entry.kind === "manual" && entry.manualItem) {
            entry.manualItem.item = nextText;
            onSave?.("Item atualizado!");
          }
        };
        inp.onchange = commitText;
        inp.onkeydown = ev => {
          if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); inp.blur(); }
        };
      });
      window.MyPlanUtils?.bindChecklistAutogrow?.(host);

      host.querySelectorAll("[data-chk-date-btn]").forEach(btn => {
        btn.onclick = () => {
          const entry = sorted[parseInt(btn.dataset.chkDateBtn, 10)];
          const target = entry && (entry.kind === "card-subtask" ? entry.subtask : entry.manualItem);
          if (!target || !window.MyPlanDateRange) return;
          window.MyPlanDateRange.open({ anchor: btn, start: target.startDate || "", end: target.dueDate || "", onApply: (st, due) => {
            target.dueDate = due;
            if (st) target.startDate = st; else delete target.startDate;
            const synced = entry.kind === "card-subtask";
            onSave?.(due ? (synced ? "Prazo atualizado e sincronizado com o cartão!" : "Prazo atualizado!") : (synced ? "Prazo removido do item." : "Prazo removido."));
          } });
        };
      });
      host.querySelectorAll("[data-chk-edit-date]").forEach(inp => {
        inp.onchange = () => {
          const entry = sorted[parseInt(inp.dataset.chkEditDate, 10)];
          if (!entry) return;
          const nextDate = String(inp.value || "").slice(0, 10);
          if (entry.kind === "card-subtask" && entry.subtask) {
            entry.subtask.dueDate = nextDate;
            onSave?.(nextDate ? "Prazo atualizado e sincronizado com o cartão!" : "Prazo removido do item.");
          } else if (entry.kind === "manual" && entry.manualItem) {
            entry.manualItem.dueDate = nextDate;
            onSave?.(nextDate ? "Prazo atualizado!" : "Prazo removido.");
          }
        };
      });

      host.querySelectorAll("[data-chk-promote]").forEach(btn => {
        btn.onclick = () => {
          const entry = sorted[parseInt(btn.dataset.chkPromote, 10)];
          if (entry) {
            onPromoteSubtask?.({
              kind: entry.kind,
              cardId: entry.cardId,
              cardName: entry.cardName,
              subtaskId: entry.subtaskId,
              manualId: entry.manualId,
              text: entry.text,
              dueDate: entry.ownDate || entry.date || "",
              prio: entry.prio,
              notes: entry.notes || ""
            });
          }
        };
      });

      host.querySelectorAll("[data-chk-sdel]").forEach(btn => {
        btn.onclick = () => {
          const entry = sorted[parseInt(btn.dataset.chkSdel, 10)];
          if (!entry || entry.kind !== "card-subtask" || !entry.card) return;
          if (!confirm(`Remover o item "${entry.text}" do cartão "${entry.cardName}"?`)) return;
          entry.card.subtasks = (entry.card.subtasks || []).filter(s => s.id !== entry.subtaskId);
          onSyncCardProgress?.(entry.card);
          onSave?.("Item removido do checklist do cartão.");
        };
      });

      host.querySelectorAll("[data-chk-medit]").forEach(btn => {
        btn.onclick = () => onEditManual?.(btn.dataset.chkMedit);
      });

      host.querySelectorAll("[data-chk-mdel]").forEach(btn => {
        btn.onclick = () => onDeleteManual?.(btn.dataset.chkMdel);
      });
    };

    bindListEvents(tb);
    bindListEvents(mc);

    // Drag & Drop Desktop + Mobile
    if (tb && sorted.length > 1) {
      bindDragReorder(tb.querySelector("tbody"), "tr.chk-global-row", ".chk-drag-handle", persistReorder);
    }
    if (mc && sorted.length > 1) {
      bindDragReorder(mc, ".chk-mobile-card", ".chk-drag-handle", persistReorder);
    }

    // Bind controles de filtro e ordenação (idempotente por container)
    if (!rootEl.dataset.chkControlsBound) {
      rootEl.dataset.chkControlsBound = "1";
      const popBtn = rootEl.querySelector("[data-chk-filter-btn]");
      const popPanel = rootEl.querySelector("[data-chk-filter-panel]");
      if (popBtn && popPanel) {
        popBtn.onclick = ev => {
          ev.stopPropagation();
          const willOpen = popPanel.hidden;
          popPanel.hidden = !willOpen;
          popBtn.setAttribute("aria-expanded", String(willOpen));
        };
        document.addEventListener("click", ev => {
          if (!popPanel.hidden && !popPanel.contains(ev.target) && !popBtn.contains(ev.target) && !window.MyPlanDateRange?.owns?.(ev.target)) {
            popPanel.hidden = true;
            popBtn.setAttribute("aria-expanded", "false");
          }
        });
      }

      const rerender = () => {
        if (rootEl._lastRenderCb) rootEl._lastRenderCb();
      };

      rootEl.querySelectorAll("[data-chk-f]").forEach(el => {
        const key = el.dataset.chkF;
        const evt = el.tagName === "INPUT" && el.type === "search" ? "input" : "change";
        el.addEventListener(evt, () => {
          stateByScope[sc].filters[key] = el.value || "";
          rerender();
        });
      });

      const clrBtn = rootEl.querySelector("[data-chk-clear-filters]");
      if (clrBtn) {
        clrBtn.onclick = () => {
          stateByScope[sc].filters = { search: "", status: "", prio: "", type: "", list: "", assignee: "", tag: "", dateFrom: "", dateTo: "" };
          rerender();
        };
      }

      const srtEl = rootEl.querySelector("[data-chk-sort]");
      if (srtEl) {
        srtEl.onchange = () => {
          stateByScope[sc].sort = srtEl.value || "manual";
          rerender();
        };
      }
    }
    rootEl._lastRenderCb = () => renderGlobalChecklist(opts);
  }

  /* ---------- v194: OPÇÕES POR ITEM DO CHECKLIST DO CARTÃO ----------
     Cada item pode receber etiqueta (labels), responsável (assignee), tags (tags)
     e vincular anexos do próprio cartão (attachIds). Usado pelo modal Pro e Pessoal. */
  const tChk = (k, fb) => (window.MyPlanI18n?.t ? window.MyPlanI18n.t(`chkOpt.${k}`, null, fb) : fb);
  const SUB_OPTS_ICO = `<svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>`;
  const SUB_PERSON_ICO = `<svg class="mp-ico" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-3.8 3.6-6 8-6s8 2.2 8 6"/></svg>`;
  const SUB_LINK_ICO = `<svg class="mp-ico" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`;
  const SUB_CLIP_ICO = `<svg class="mp-ico" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>`;

  /* ctx = { labels?: [{id,name,color}], assignees?: [name], tags: [name], attachments: [{id,fileName}], onAttach?: fn } */
  const PRIO_COLOR = { Alta: "#dc2626", "Média": "#d97706", Baixa: "#16a34a" };
  function subMetaHtml(st, ctx) {
    const chips = [];
    // v212: prioridade própria do item (a herdada do cartão não ocupa espaço)
    if (isPrioManual(st)) chips.push(`<span class="chk-sub-chip is-prio" title="${esc(tChk("prioOwnHint", "Prioridade própria deste item (diferente do padrão do cartão)"))}" style="--lc:${PRIO_COLOR[st.prio]}"><i></i>${esc(tPrio(st.prio))}</span>`);
    (st.labels || []).forEach(id => {
      const l = (ctx.labels || []).find(x => x.id === id);
      if (l) chips.push(`<span class="chk-sub-chip" title="${esc(l.name)}" style="--lc:${esc(l.color || "#64748b")}"><i></i>${esc(l.name)}</span>`);
    });
    if (st.assignee) chips.push(`<span class="chk-sub-chip">${SUB_PERSON_ICO} ${esc(st.assignee)}</span>`);
    (st.tags || []).forEach(t => chips.push(`<span class="chk-sub-chip is-tag">#${esc(t)}</span>`));
    (st.dependsOn || []).forEach(id => {
      const d = (ctx.siblings || []).find(x => x && x.id === id);
      if (d) chips.push(`<span class="chk-sub-chip is-dep ${d.done ? "is-met" : "is-pending"}" title="${esc(d.text || "")}">⛓ ${esc(d.text || "")}</span>`);
    });
    (st.attachIds || []).forEach(id => {
      const a = (ctx.attachments || []).find(x => x.id === id);
      if (a) chips.push(`<span class="chk-sub-chip is-attach" title="${esc(a.fileName)}">${SUB_CLIP_ICO} ${esc(a.fileName)}</span>`);
    });
    // v199: item que veio de um cartão unido em checklist (vínculo nos dois sentidos)
    if (st.linkedCardId) chips.push(`<button type="button" class="chk-sub-chip is-linked" data-sub-open-linked="${esc(st.linkedCardId)}" title="${esc(tChk("linkedHint", "Item vinculado a um cartão arquivado: concluir, mudar a data ou a observação aqui atualiza o cartão também."))}">${SUB_LINK_ICO} ${esc(tChk("linked", "Cartão vinculado"))}</button>`);
    const notes = String(st.notes || "").trim();
    const meta = chips.length ? `<div class="chk-sub-meta">${chips.join("")}</div>` : "";
    return meta + (notes ? `<div class="chk-sub-notes muted small" title="${esc(notes)}">${esc(notes.length > 160 ? notes.slice(0, 159) + "…" : notes)}</div>` : "");
  }

  function subOptsBtnHtml(idx, attr, st) {
    const has = Boolean(isPrioManual(st) || (st.labels || []).length || st.assignee || (st.tags || []).length || (st.attachIds || []).length || (st.dependsOn || []).length || String(st.notes || "").trim());
    return `<button type="button" class="icon-btn subtask-opts-btn ${has ? "has-opts" : ""}" ${attr}="${idx}" title="${esc(tChk("btn", "Opções do item"))}" aria-label="${esc(tChk("btn", "Opções do item"))}">${SUB_OPTS_ICO}</button>`;
  }

  let openSubMenuState = null;
  function closeSubMenu() {
    if (!openSubMenuState) return;
    const s = openSubMenuState;
    openSubMenuState = null;
    s.el.remove();
    document.removeEventListener("mousedown", s.outside, true);
    document.removeEventListener("keydown", s.onKey, true);
  }

  function openSubMenu({ anchor, st, ctx, onChange }) {
    if (openSubMenuState && openSubMenuState.st === st) { closeSubMenu(); return; }
    closeSubMenu();
    const el = document.createElement("div");
    el.className = "chk-sub-menu";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", tChk("btn", "Opções do item"));
    // Dentro de <dialog> aberto (top layer), o menu precisa ficar no mesmo host; senão fica atrás do modal.
    const host = (anchor.closest && anchor.closest("dialog[open]")) || document.body;
    host.appendChild(el);

    const sec = (title, body) => `<div class="chk-sub-sec"><div class="chk-sub-h">${esc(title)}</div>${body}</div>`;
    const draw = () => {
      // v212: prioridade do item — por padrão a do cartão; pode ser trocada só para este item
      const manual = isPrioManual(st);
      const cardP = normPrio(ctx.cardPrio);
      const prioBtns = [`<button type="button" class="chk-sub-opt ${manual ? "" : "on"}" data-som-prio="">${esc(tChk("prioCard", "Do cartão ({p})").replace("{p}", tPrio(cardP)))}</button>`]
        .concat(["Alta", "Média", "Baixa"].map(p => `<button type="button" class="chk-sub-opt ${manual && st.prio === p ? "on" : ""}" data-som-prio="${p}"><i style="--lc:${PRIO_COLOR[p]}"></i>${esc(tPrio(p))}</button>`));
      let html = sec(tChk("prio", "Prioridade"), `<div class="chk-sub-opts">${prioBtns.join("")}</div>`);
      html += sec(tChk("notes", "Observação"), `<textarea class="chk-sub-notes-input" data-som-notes rows="3" maxlength="4000" placeholder="${esc(tChk("notesPh", "Anotações deste item..."))}">${esc(st.notes || "")}</textarea>`);
      if (ctx.labels) {
        html += sec(tChk("label", "Etiqueta"), ctx.labels.length
          ? `<div class="chk-sub-opts">${ctx.labels.map((l, i) => `<button type="button" class="chk-sub-opt ${(st.labels || []).includes(l.id) ? "on" : ""}" data-som-label="${i}"><i style="--lc:${esc(l.color || "#64748b")}"></i>${esc(l.name)}</button>`).join("")}</div>`
          : `<div class="chk-sub-empty">${esc(tChk("noLabels", "Nenhuma etiqueta criada"))}</div>`);
      }
      if (ctx.assignees) {
        html += sec(tChk("assignee", "Responsável"), ctx.assignees.length
          ? `<div class="chk-sub-opts">${ctx.assignees.map((a, i) => `<button type="button" class="chk-sub-opt ${st.assignee === a ? "on" : ""}" data-som-asg="${i}">${SUB_PERSON_ICO} ${esc(a)}</button>`).join("")}</div>`
          : `<div class="chk-sub-empty">${esc(tChk("noAssignees", "Nenhum responsável no cartão"))}</div>`);
      }
      html += sec(tChk("tags", "Tags"), ctx.tags.length
        ? `<div class="chk-sub-opts">${ctx.tags.map((t, i) => `<button type="button" class="chk-sub-opt ${(st.tags || []).includes(t) ? "on" : ""}" data-som-tag="${i}">#${esc(t)}</button>`).join("")}</div>`
        : `<div class="chk-sub-empty">${esc(tChk("noTags", "Nenhuma tag criada"))}</div>`);
      html += sec(tChk("attachments", "Anexos"), ctx.attachments.length
        ? ctx.attachments.map((a, i) => `<label class="chk-sub-att"><input type="checkbox" data-som-att="${i}" ${(st.attachIds || []).includes(a.id) ? "checked" : ""}><span>${esc(a.fileName)}</span></label>`).join("")
        : `<div class="chk-sub-empty">${esc(tChk("noAttach", "Nenhum anexo no cartão"))}</div>`);
      const others = (ctx.siblings || []).filter(x => x && x !== st && x.id);
      html += sec(tChk("dependsOn", "Depende de"), others.length
        ? `<div class="chk-sub-opts">${others.map((x, i) => `<button type="button" class="chk-sub-opt ${(st.dependsOn || []).includes(x.id) ? "on" : ""}" data-som-dep="${i}">${x.done ? "✓ " : ""}${esc(x.text || "")}</button>`).join("")}</div>`
        : `<div class="chk-sub-empty">${esc(tChk("noDeps", "Nenhum outro item neste cartão"))}</div>`);
      if (ctx.onAttach) html += `<button type="button" class="btn ghost small chk-sub-new" data-som-new="1">${esc(tChk("attachNew", "Anexar arquivo ao cartão"))}</button>`;
      el.innerHTML = html;
      bind();
    };
    const commit = () => { draw(); onChange?.(); };
    const toggleIn = (key, val) => {
      const arr = Array.isArray(st[key]) ? st[key].slice() : [];
      const i = arr.indexOf(val);
      if (i >= 0) arr.splice(i, 1); else arr.push(val);
      st[key] = arr;
    };
    const bind = () => {
      const notesEl = el.querySelector("[data-som-notes]");
      if (notesEl) {
        notesEl.oninput = () => { const v = notesEl.value; if (v.trim()) st.notes = v; else delete st.notes; };
        notesEl.onchange = () => onChange?.();
      }
      el.querySelectorAll("[data-som-prio]").forEach(b => b.onclick = () => { setItemPrio(st, b.dataset.somPrio); commit(); });
      el.querySelectorAll("[data-som-label]").forEach(b => b.onclick = () => { toggleIn("labels", ctx.labels[+b.dataset.somLabel].id); commit(); });
      el.querySelectorAll("[data-som-asg]").forEach(b => b.onclick = () => {
        const name = ctx.assignees[+b.dataset.somAsg];
        st.assignee = st.assignee === name ? "" : name;
        commit();
      });
      el.querySelectorAll("[data-som-tag]").forEach(b => b.onclick = () => { toggleIn("tags", ctx.tags[+b.dataset.somTag]); commit(); });
      el.querySelectorAll("[data-som-att]").forEach(cb => cb.onchange = () => { toggleIn("attachIds", ctx.attachments[+cb.dataset.somAtt].id); commit(); });
      const others = (ctx.siblings || []).filter(x => x && x !== st && x.id);
      el.querySelectorAll("[data-som-dep]").forEach(b => b.onclick = () => { toggleIn("dependsOn", others[+b.dataset.somDep].id); commit(); });
      el.querySelector("[data-som-new]")?.addEventListener("click", () => { closeSubMenu(); ctx.onAttach?.(); });
    };
    // ids estáveis para poder depender de outro item (itens antigos podem não ter id)
    const newId = () => `sub_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
    if (!st.id) st.id = newId();
    (ctx.siblings || []).forEach(x => { if (x && !x.id) x.id = newId(); });
    draw();

    const r = anchor.getBoundingClientRect();
    const W = Math.min(300, window.innerWidth - 16);
    el.style.width = `${W}px`;
    el.style.left = `${Math.min(Math.max(8, r.right - W), window.innerWidth - W - 8)}px`;
    const h = el.offsetHeight;
    el.style.top = `${(r.bottom + 6 + h > window.innerHeight - 8) ? Math.max(8, r.top - h - 6) : r.bottom + 6}px`;

    const outside = ev => { if (!el.contains(ev.target) && !window.MyPlanDateRange?.owns?.(ev.target)) closeSubMenu(); };
    const onKey = ev => { if (ev.key === "Escape") closeSubMenu(); };
    document.addEventListener("mousedown", outside, true);
    document.addEventListener("keydown", onKey, true);
    openSubMenuState = { el, st, outside, onKey };
  }

  window.MyPlanChecklists = {
    bindDragReorder,
    subMetaHtml,
    subOptsBtnHtml,
    openSubMenu,
    closeSubMenu,
    renderGlobalChecklist,
    getScopeState: scope => stateByScope[normScope(scope)],
    setExternalFilters: (scope, partial = {}) => {
      const sc = normScope(scope);
      stateByScope[sc].filters = {
        search: "", status: "", prio: "", kind: "", type: "", list: "",
        assignee: "", person: "", tag: "", year: "", month: "", dateFrom: "", dateTo: "",
        ...(partial || {})
      };
    }
  };
})();
