/* ==========================================================================
   My Plan — v118: Colunas do Quadro (Kanban) no desktop
   - Reordenar colunas arrastando o cabeçalho (pointer events, sem conflito
     com o drag & drop nativo dos cartões).
   - Arquivar coluna / Arquivar e recriar com o mesmo nome / Restaurar /
     Excluir permanentemente.
   Vale nos Modos Profissional (data.columns) e Pessoal (data.personalColumns).

   Modelo de dados (nada é apagado ao arquivar):
     data.archivedColumns / data.archivedPersonalColumns: [{ id, title, color,
       archived: true, archivedAt: ISO, archivedIndex, wasDoneColumn? }]
     cartão: archivedColumnId = id da coluna; se estava ativo ao arquivar,
       também archived: true + archivedAt + archivedViaColumn: true — assim
       Timeline, Gantt, Dashboard, relatórios e IA (que já ignoram
       cartões arquivados) não os mostram como ativos.
   Funções puras exportadas para os testes em Node (server/v118-*.test.mjs).
   ========================================================================== */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root && root.document) {
    root.MyPlanBoardColumns = api;
    api.init();
  }
})(typeof window !== "undefined" ? window : null, function (root) {
  "use strict";

  const DESK_MIN = 1024;
  const MODES = {
    professional: { cols: "columns", arch: "archivedColumns", cardKey: "columnId", doneKey: "doneColumnId", prefix: "col_", fallbackFirst: false },
    personal: { cols: "personalColumns", arch: "archivedPersonalColumns", cardKey: "personalColId", doneKey: "personalDoneColumnId", prefix: "pcol_", fallbackFirst: true }
  };
  const cfgOf = (mode) => MODES[mode === "personal" ? "personal" : "professional"];
  const defaultUid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  function activeCols(data, mode) {
    const c = cfgOf(mode);
    if (!data) return [];
    if (!Array.isArray(data[c.cols])) data[c.cols] = [];
    return data[c.cols];
  }
  function archivedCols(data, mode) {
    const c = cfgOf(mode);
    if (!data) return [];
    if (!Array.isArray(data[c.arch])) data[c.arch] = [];
    return data[c.arch];
  }

  /** O cartão pertence à coluna? No Pessoal, cartão sem lista válida cai na 1ª coluna (mesma regra do quadro). */
  function cardInColumn(card, colId, cols, mode) {
    if (!card) return false;
    const c = cfgOf(mode);
    const cid = card[c.cardKey];
    if (cid === colId) return true;
    if (!c.fallbackFirst) return false;
    const valid = Boolean(cid) && cols.some(x => x.id === cid);
    return !valid && Boolean(cols[0]) && cols[0].id === colId;
  }

  /** Cartões que seguem a coluna ao arquivar (ativos e já arquivados individualmente). */
  function columnCards(data, colId, mode) {
    const cols = activeCols(data, mode);
    return (Array.isArray(data?.activities) ? data.activities : [])
      .filter(a => a && !a.archivedColumnId && cardInColumn(a, colId, cols, mode));
  }
  function countColumnCards(data, colId, mode) {
    return columnCards(data, colId, mode).length;
  }

  /**
   * Arquiva a coluna. opts: { mode, recreate, now, uid }
   * Retorna { ok, error?, column, created, count }.
   */
  function archiveColumn(data, colId, opts = {}) {
    const mode = opts.mode === "personal" ? "personal" : "professional";
    const c = cfgOf(mode);
    if (!data) return { ok: false, error: "no_data" };
    const cols = activeCols(data, mode);
    const idx = cols.findIndex(x => x && x.id === colId);
    if (idx < 0) return { ok: false, error: "not_found" };
    if (!opts.recreate && cols.length <= 1) return { ok: false, error: "last_column" };
    const nowIso = opts.now || new Date().toISOString();
    const uid = typeof opts.uid === "function" ? opts.uid : defaultUid;
    const col = cols[idx];
    const params = data.params && typeof data.params === "object" ? data.params : (data.params = {});
    const wasDone = String(params[c.doneKey] || "") === String(colId);

    const cards = columnCards(data, colId, mode);
    cards.forEach(a => {
      a[c.cardKey] = colId;
      a.archivedColumnId = colId;
      if (!a.archived) {
        a.archived = true;
        a.archivedAt = nowIso;
        a.archivedViaColumn = true;
      }
    });

    const archivedCol = Object.assign({}, col, { archived: true, archivedAt: nowIso, archivedIndex: idx });
    if (wasDone) archivedCol.wasDoneColumn = true;
    cols.splice(idx, 1);
    archivedCols(data, mode).push(archivedCol);

    let created = null;
    if (opts.recreate) {
      let newId = c.prefix + uid();
      while (cols.some(x => x.id === newId) || archivedCols(data, mode).some(x => x.id === newId)) newId = c.prefix + uid();
      created = { id: newId, title: col.title, color: col.color };
      cols.splice(idx, 0, created);
      if (wasDone) params[c.doneKey] = newId;
    } else if (wasDone) {
      params[c.doneKey] = "";
    }
    return { ok: true, column: archivedCol, created, count: cards.length };
  }

  /** Restaura a coluna arquivada na posição original (ou no fim) e reativa seus cartões. */
  function restoreColumn(data, colId, opts = {}) {
    const mode = opts.mode === "personal" ? "personal" : "professional";
    const c = cfgOf(mode);
    if (!data) return { ok: false, error: "no_data" };
    const arch = archivedCols(data, mode);
    const aIdx = arch.findIndex(x => x && x.id === colId);
    if (aIdx < 0) return { ok: false, error: "not_found" };
    const [stored] = arch.splice(aIdx, 1);
    const clean = Object.assign({}, stored);
    const wasDone = Boolean(clean.wasDoneColumn);
    const pos = Number.isFinite(Number(clean.archivedIndex)) ? Number(clean.archivedIndex) : Infinity;
    delete clean.archived; delete clean.archivedAt; delete clean.archivedIndex; delete clean.wasDoneColumn;
    const cols = activeCols(data, mode);
    const oldId = clean.id;
    if (cols.some(x => x.id === clean.id)) clean.id = c.prefix + (typeof opts.uid === "function" ? opts.uid() : defaultUid());
    cols.splice(Math.max(0, Math.min(pos, cols.length)), 0, clean);

    let count = 0;
    (Array.isArray(data.activities) ? data.activities : []).forEach(a => {
      if (!a || a.archivedColumnId !== oldId) return;
      count++;
      a[c.cardKey] = clean.id;
      delete a.archivedColumnId;
      if (a.archivedViaColumn) {
        a.archived = false;
        a.archivedAt = "";
        delete a.archivedViaColumn;
      }
    });
    const params = data.params && typeof data.params === "object" ? data.params : (data.params = {});
    if (wasDone && !params[c.doneKey]) params[c.doneKey] = clean.id;
    return { ok: true, column: clean, count };
  }

  /** Exclui de vez a coluna arquivada e os cartões que foram com ela. */
  function deleteArchivedColumn(data, colId, opts = {}) {
    const mode = opts.mode === "personal" ? "personal" : "professional";
    if (!data) return { ok: false, error: "no_data" };
    const arch = archivedCols(data, mode);
    const aIdx = arch.findIndex(x => x && x.id === colId);
    if (aIdx < 0) return { ok: false, error: "not_found" };
    const [col] = arch.splice(aIdx, 1);
    const acts = Array.isArray(data.activities) ? data.activities : [];
    const removedIds = new Set(acts.filter(a => a && a.archivedColumnId === colId).map(a => String(a.id)));
    data.activities = acts.filter(a => !(a && a.archivedColumnId === colId));
    data.activities.forEach(a => {
      if (Array.isArray(a.relatedCardIds)) a.relatedCardIds = a.relatedCardIds.filter(id => !removedIds.has(String(id)));
      if (Array.isArray(a.deps)) a.deps = a.deps.filter(d => !removedIds.has(String(d && d.id)));
    });
    return { ok: true, column: col, removed: removedIds.size };
  }

  function listArchivedColumns(data, mode) {
    const acts = Array.isArray(data?.activities) ? data.activities : [];
    return (Array.isArray(data?.[cfgOf(mode).arch]) ? data[cfgOf(mode).arch] : [])
      .map(c => ({
        id: c.id,
        title: c.title || "",
        color: c.color || "#2563eb",
        archivedAt: c.archivedAt || "",
        count: acts.filter(a => a && a.archivedColumnId === c.id).length
      }))
      .sort((a, b) => String(b.archivedAt).localeCompare(String(a.archivedAt)));
  }
  function archivedColumnCards(data, colId) {
    return (Array.isArray(data?.activities) ? data.activities : []).filter(a => a && a.archivedColumnId === colId);
  }

  /**
   * Cartão desarquivado individualmente cuja coluna segue arquivada: volta
   * para a 1ª coluna ativa (senão ficaria invisível). Retorna true se mudou.
   */
  function detachCardFromArchivedColumn(data, card, mode) {
    if (!card || !card.archivedColumnId) return false;
    const c = cfgOf(mode);
    const stillArchived = archivedCols(data, mode).some(x => x.id === card.archivedColumnId);
    delete card.archivedColumnId;
    delete card.archivedViaColumn;
    if (stillArchived) {
      const first = activeCols(data, mode)[0];
      card[c.cardKey] = first ? first.id : "";
    }
    return true;
  }

  /** Move colId para antes (ou depois) de refId. Retorna true se a ordem mudou. */
  function moveColumn(cols, colId, refId, after = false) {
    if (!Array.isArray(cols) || !colId || !refId || colId === refId) return false;
    const from = cols.findIndex(c => c && c.id === colId);
    if (from < 0 || !cols.some(c => c && c.id === refId)) return false;
    const before = cols.map(c => c.id).join("|");
    const [item] = cols.splice(from, 1);
    let to = cols.findIndex(c => c.id === refId);
    if (after) to += 1;
    cols.splice(to, 0, item);
    return cols.map(c => c.id).join("|") !== before;
  }

  /** Vaga (0..n) de inserção para o ponteiro x, dadas as faixas [left,right] das colunas visíveis. */
  function computeDropSlot(rects, x) {
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      if (x < (r.left + r.right) / 2) return i;
    }
    return rects.length;
  }
  /** Converte a vaga em { refId, after } ou null quando não há mudança. */
  function slotToTarget(ids, fromId, slot) {
    const from = ids.indexOf(fromId);
    if (from < 0 || !ids.length) return null;
    if (slot === from || slot === from + 1) return null;
    if (slot >= ids.length) return { refId: ids[ids.length - 1], after: true };
    return { refId: ids[slot], after: false };
  }

  const pure = {
    MODES, DESK_MIN, cfgOf, cardInColumn, columnCards, countColumnCards, archiveColumn, restoreColumn,
    deleteArchivedColumn, listArchivedColumns, archivedColumnCards, detachCardFromArchivedColumn,
    moveColumn, computeDropSlot, slotToTarget
  };
  if (!root || !root.document) return Object.assign({ init() {}, register() {} }, pure);

  /* ======================= Navegador ======================= */
  const doc = root.document;
  const adapters = {};
  const t = (k, fb, vars) => (root.MyPlanI18n?.t ? root.MyPlanI18n.t(k, vars || null, fb) : String(fb).replace(/\{(\w+)\}/g, (_, n) => (vars && vars[n] != null ? vars[n] : `{${n}}`)));
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const SVG = (inner, sz = 15) => `<svg class="mp-ico" viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  const ICO = {
    archive: '<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    restore: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    card: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10"/><path d="M7 13h6"/>'
  };

  const isDesktop = () => root.innerWidth >= DESK_MIN;
  const curMode = () => {
    const m = root.MyPlanAppearanceApi?.getMode?.() || doc.documentElement.getAttribute("data-mode");
    return m === "professional" ? "professional" : "personal";
  };
  const toast = (msg) => {
    const ad = adapters[curMode()];
    if (ad?.toast) ad.toast(msg);
    else if (root.MyPlanUtils?.toast) root.MyPlanUtils.toast(msg);
  };
  function portalRoot() {
    return root.MyPlanPortalLayer?.getRoot?.() || doc.getElementById("myplan-portal-root") || (() => {
      const r = doc.createElement("div");
      r.id = "myplan-portal-root";
      doc.body.appendChild(r);
      return r;
    })();
  }

  /** adapter: { getData(), save(msg), canEdit(), openCard(id), uid(), toast(msg) } */
  function register(mode, adapter) {
    adapters[mode === "personal" ? "personal" : "professional"] = adapter || null;
  }

  /* ---------- Reordenar colunas (arrastar o cabeçalho) ---------- */
  const bound = new WeakSet();
  let drag = null;

  /**
   * opts: { mode, colSelector, getId(colEl) }
   * Liga uma única vez por container (o quadro re-renderiza só o innerHTML).
   */
  function attachReorder(boardEl, opts) {
    if (!boardEl || bound.has(boardEl)) return;
    bound.add(boardEl);
    boardEl.addEventListener("pointerdown", (e) => onPointerDown(e, boardEl, opts));
  }

  function onPointerDown(e, boardEl, opts) {
    if (!isDesktop() || drag) return;
    if (e.button !== 0 || e.pointerType === "touch") return;
    const head = e.target.closest(".pro-col-head");
    if (!head || !boardEl.contains(head)) return;
    if (e.target.closest("button, input, select, textarea, a, label, [contenteditable], .inline-actions")) return;
    const colEl = head.closest(opts.colSelector);
    if (!colEl) return;
    const ad = adapters[opts.mode];
    if (!ad || (ad.canEdit && !ad.canEdit())) return;
    drag = {
      boardEl, opts, colEl, head,
      id: opts.getId(colEl),
      startX: e.clientX, startY: e.clientY, x: e.clientX,
      started: false, indicator: null, raf: 0, slot: -1
    };
    root.addEventListener("pointermove", onPointerMove, true);
    root.addEventListener("pointerup", onPointerUp, true);
    root.addEventListener("pointercancel", cancelDrag, true);
    root.addEventListener("keydown", onKeyDown, true);
  }

  function visibleColumns() {
    return Array.from(drag.boardEl.querySelectorAll(drag.opts.colSelector)).filter(el => el.offsetParent !== null);
  }
  function scrollerOf(el) {
    let n = el;
    while (n && n !== doc.body) {
      const cs = root.getComputedStyle(n);
      if (/(auto|scroll)/.test(cs.overflowX) && n.scrollWidth > n.clientWidth) return n;
      n = n.parentElement;
    }
    return drag.boardEl.parentElement || drag.boardEl;
  }

  function startDrag() {
    drag.started = true;
    drag.colEl.classList.add("bcol-dragging");
    doc.documentElement.classList.add("bcol-drag-active");
    const ind = doc.createElement("div");
    ind.className = "bcol-drop-indicator";
    ind.setAttribute("aria-hidden", "true");
    portalRoot().appendChild(ind);
    drag.indicator = ind;
    drag.scroller = scrollerOf(drag.boardEl);
    const loop = () => {
      if (!drag || !drag.started) return;
      const sr = drag.scroller.getBoundingClientRect();
      const edge = 70;
      let dx = 0;
      if (drag.x < sr.left + edge) dx = -Math.ceil((sr.left + edge - drag.x) / 5);
      else if (drag.x > sr.right - edge) dx = Math.ceil((drag.x - (sr.right - edge)) / 5);
      if (dx) { drag.scroller.scrollLeft += dx; updateIndicator(); }
      drag.raf = root.requestAnimationFrame(loop);
    };
    drag.raf = root.requestAnimationFrame(loop);
  }

  function updateIndicator() {
    if (!drag || !drag.indicator) return;
    const cols = visibleColumns();
    const rects = cols.map(el => el.getBoundingClientRect());
    const slot = computeDropSlot(rects, drag.x);
    drag.slot = slot;
    const ids = cols.map(el => drag.opts.getId(el));
    const target = slotToTarget(ids, drag.id, slot);
    const ind = drag.indicator;
    if (!target || !rects.length) { ind.style.display = "none"; return; }
    let x;
    if (slot <= 0) x = rects[0].left - 7;
    else if (slot >= rects.length) x = rects[rects.length - 1].right + 7;
    else x = (rects[slot - 1].right + rects[slot].left) / 2;
    const br = drag.boardEl.getBoundingClientRect();
    const sr = drag.scroller.getBoundingClientRect();
    const top = Math.max(br.top, sr.top, 0);
    const bottom = Math.min(Math.max(...rects.map(r => r.bottom)), sr.bottom, root.innerHeight);
    ind.style.display = "block";
    ind.style.left = `${Math.round(x - 2)}px`;
    ind.style.top = `${Math.round(top)}px`;
    ind.style.height = `${Math.max(40, Math.round(bottom - top))}px`;
  }

  function onPointerMove(e) {
    if (!drag) return;
    drag.x = e.clientX;
    if (!drag.started) {
      if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 6) return;
      startDrag();
    }
    e.preventDefault();
    updateIndicator();
  }

  function cleanup() {
    if (!drag) return;
    root.removeEventListener("pointermove", onPointerMove, true);
    root.removeEventListener("pointerup", onPointerUp, true);
    root.removeEventListener("pointercancel", cancelDrag, true);
    root.removeEventListener("keydown", onKeyDown, true);
    if (drag.raf) root.cancelAnimationFrame(drag.raf);
    drag.colEl.classList.remove("bcol-dragging");
    doc.documentElement.classList.remove("bcol-drag-active");
    drag.indicator?.remove();
    drag = null;
  }
  function cancelDrag() { cleanup(); }
  function onKeyDown(e) { if (e.key === "Escape" && drag) { e.preventDefault(); cleanup(); } }

  function onPointerUp(e) {
    if (!drag) return;
    const d = drag;
    if (!d.started) { cleanup(); return; }
    d.x = e.clientX;
    updateIndicator();
    const ids = visibleColumns().map(el => d.opts.getId(el));
    const target = slotToTarget(ids, d.id, d.slot);
    // o clique que encerra o arraste não deve abrir nada
    const swallow = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
    root.addEventListener("click", swallow, { capture: true, once: true });
    setTimeout(() => root.removeEventListener("click", swallow, true), 0);
    cleanup();
    if (target) reorder(d.opts.mode, d.id, target.refId, target.after);
  }

  function reorder(mode, colId, refId, after) {
    const ad = adapters[mode];
    if (!ad) return false;
    if (ad.canEdit && !ad.canEdit()) { toast(t("bcol.viewerOnly", "Projeto compartilhado somente para visualização.")); return false; }
    const data = ad.getData();
    const changed = moveColumn(activeCols(data, mode), colId, refId, after);
    if (changed) ad.save(t("bcol.toastReordered", "Ordem das colunas salva."));
    return changed;
  }

  /* ---------- Arquivar a partir do modal da coluna ---------- */
  function runArchive(mode, colId, recreate) {
    const m = mode === "personal" ? "personal" : "professional";
    const ad = adapters[m];
    if (!ad || !colId) return false;
    if (ad.canEdit && !ad.canEdit()) { toast(t("bcol.viewerOnly", "Projeto compartilhado somente para visualização.")); return false; }
    const data = ad.getData();
    const col = activeCols(data, m).find(c => c.id === colId);
    if (!col) return false;
    if (!recreate && activeCols(data, m).length <= 1) {
      toast(t("bcol.lastColumn", "Mantenha ao menos 1 coluna ativa no quadro."));
      return false;
    }
    const count = countColumnCards(data, colId, m);
    const vars = { name: col.title, count };
    const msg = recreate
      ? t("bcol.confirmArchiveRecreate", "Arquivar a coluna \"{name}\" com {count} cartão(ões) e criar no mesmo lugar uma nova coluna vazia \"{name}\"? Nada é excluído.", vars)
      : t("bcol.confirmArchive", "Arquivar a coluna \"{name}\"? {count} cartão(ões) serão arquivados junto. Nada é excluído e você pode restaurar depois.", vars);
    if (!root.confirm(msg)) return false;
    const res = archiveColumn(data, colId, { mode: m, recreate, uid: ad.uid });
    if (!res.ok) {
      toast(t("bcol.lastColumn", "Mantenha ao menos 1 coluna ativa no quadro."));
      return false;
    }
    ad.save(recreate
      ? t("bcol.toastRecreated", "Coluna \"{name}\" arquivada e recriada vazia.", vars)
      : t("bcol.toastArchived", "Coluna \"{name}\" arquivada ({count} cartões).", vars));
    return true;
  }

  /** Mostra/oculta as ações de arquivar no modal da coluna (só ao editar uma coluna existente). */
  function syncModalButtons(mode, boxId, archiveBtnId, colId) {
    const box = doc.getElementById(boxId);
    if (!box) return;
    const ad = adapters[mode];
    const data = ad?.getData?.();
    const cols = data ? activeCols(data, mode) : [];
    const exists = Boolean(colId) && cols.some(c => c.id === colId);
    box.hidden = !exists;
    const archBtn = doc.getElementById(archiveBtnId);
    if (archBtn) archBtn.disabled = cols.length <= 1;
    const cnt = box.querySelector("[data-bcol-count]");
    if (cnt) cnt.textContent = exists ? t("bcol.cardsCount", "{count} cartão(ões)", { count: countColumnCards(data, colId, mode) }) : "";
  }

  /* ---------- Modal "Quadros / Colunas Arquivados" ---------- */
  let modalEl = null;
  let modalMode = "professional";
  const expanded = new Set();

  function fmtDateTime(iso) {
    const d = new Date(iso);
    if (!iso || Number.isNaN(d.getTime())) return "—";
    const lang = root.MyPlanI18n?.getLang?.() || "pt-BR";
    try { return d.toLocaleString(lang, { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }); }
    catch { return d.toLocaleString(); }
  }

  function closeArchivedModal() {
    if (!modalEl) return;
    modalEl.remove();
    modalEl = null;
    doc.removeEventListener("keydown", onModalKey, true);
  }
  function onModalKey(e) {
    if (e.key !== "Escape" || !modalEl) return;
    if (doc.querySelector("dialog[open]")) return; // um cartão aberto por cima fecha primeiro
    e.preventDefault();
    closeArchivedModal();
  }

  function openArchivedModal(mode) {
    modalMode = mode === "personal" || mode === "professional" ? mode : curMode();
    if (!adapters[modalMode]) return;
    closeArchivedModal();
    expanded.clear();
    modalEl = doc.createElement("div");
    modalEl.className = "bcol-overlay";
    modalEl.innerHTML = `<div class="bcol-modal" role="dialog" aria-modal="true" aria-labelledby="bcolModalTitle"></div>`;
    modalEl.addEventListener("mousedown", (e) => { if (e.target === modalEl) closeArchivedModal(); });
    modalEl.addEventListener("click", onModalClick);
    portalRoot().appendChild(modalEl);
    doc.addEventListener("keydown", onModalKey, true);
    renderArchivedModal();
    modalEl.querySelector("[data-bcol-close]")?.focus();
  }

  function renderArchivedModal() {
    if (!modalEl) return;
    const ad = adapters[modalMode];
    const data = ad?.getData?.() || {};
    const list = listArchivedColumns(data, modalMode);
    const canEdit = !ad?.canEdit || ad.canEdit();
    const rows = list.map(c => {
      const open = expanded.has(c.id);
      const cards = open ? archivedColumnCards(data, c.id) : [];
      const cardsHtml = open
        ? (cards.length
          ? `<ul class="bcol-cards">${cards.map(a => `<li><button type="button" class="bcol-card-btn" data-bcol-open-card="${esc(a.id)}">${SVG(ICO.card, 14)}<span>${esc(a.name || a.title || t("common.untitled", "Sem título"))}</span></button></li>`).join("")}</ul>`
          : `<p class="bcol-cards-empty muted small">${esc(t("bcol.noCards", "Nenhum cartão nesta coluna."))}</p>`)
        : "";
      return `<li class="bcol-row" style="--bcol-c:${esc(c.color)}">
        <div class="bcol-row-main">
          <span class="bcol-dot" aria-hidden="true"></span>
          <div class="bcol-row-txt">
            <strong>${esc(c.title)}</strong>
            <span class="muted small">${esc(t("bcol.archivedAt", "Arquivada em {date}", { date: fmtDateTime(c.archivedAt) }))} · ${esc(t("bcol.cardsCount", "{count} cartão(ões)", { count: c.count }))}</span>
          </div>
        </div>
        <div class="bcol-row-actions">
          <button type="button" class="btn ghost small" data-bcol-toggle="${esc(c.id)}" aria-expanded="${open ? "true" : "false"}">${SVG(ICO.eye)} ${esc(open ? t("bcol.hideCards", "Ocultar Cartões") : t("bcol.viewCards", "Ver Cartões"))}</button>
          <button type="button" class="btn ghost small" data-bcol-restore="${esc(c.id)}" ${canEdit ? "" : "disabled"}>${SVG(ICO.restore)} ${esc(t("bcol.restore", "Restaurar"))}</button>
          <button type="button" class="btn danger-ghost small" data-bcol-delete="${esc(c.id)}" ${canEdit ? "" : "disabled"}>${SVG(ICO.trash)} ${esc(t("bcol.deleteForever", "Excluir Permanentemente"))}</button>
        </div>
        ${cardsHtml}
      </li>`;
    }).join("");
    modalEl.querySelector(".bcol-modal").innerHTML = `
      <div class="bcol-head">
        <div class="bcol-head-txt">
          <h2 id="bcolModalTitle">${SVG(ICO.archive, 17)} ${esc(t("bcol.modalTitle", "Quadros / Colunas Arquivados"))}</h2>
          <span class="muted small">${esc(t("bcol.modalSub", "Colunas arquivadas não aparecem no quadro, na Timeline, no Gantt, no Dashboard nem nos relatórios."))}</span>
        </div>
        <button type="button" class="icon-btn" data-bcol-close aria-label="${esc(t("bcol.close", "Fechar"))}" title="${esc(t("bcol.close", "Fechar"))}">${SVG(ICO.close, 15)}</button>
      </div>
      <div class="bcol-body">
        ${list.length ? `<ul class="bcol-list">${rows}</ul>` : `<div class="bcol-empty muted">${SVG(ICO.archive, 22)}<span>${esc(t("bcol.empty", "Nenhuma coluna arquivada."))}</span></div>`}
      </div>`;
  }

  function onModalClick(e) {
    const ad = adapters[modalMode];
    if (!ad) return;
    const btn = e.target.closest("button");
    if (!btn) return;
    if (btn.hasAttribute("data-bcol-close")) return closeArchivedModal();
    const data = ad.getData();
    if (btn.dataset.bcolToggle) {
      const id = btn.dataset.bcolToggle;
      if (expanded.has(id)) expanded.delete(id); else expanded.add(id);
      return renderArchivedModal();
    }
    if (btn.dataset.bcolOpenCard) return ad.openCard(btn.dataset.bcolOpenCard);
    if (btn.dataset.bcolRestore) {
      if (ad.canEdit && !ad.canEdit()) return toast(t("bcol.viewerOnly", "Projeto compartilhado somente para visualização."));
      const res = restoreColumn(data, btn.dataset.bcolRestore, { mode: modalMode, uid: ad.uid });
      if (res.ok) {
        ad.save(t("bcol.toastRestored", "Coluna \"{name}\" restaurada.", { name: res.column.title }));
        renderArchivedModal();
      }
      return undefined;
    }
    if (btn.dataset.bcolDelete) {
      if (ad.canEdit && !ad.canEdit()) return toast(t("bcol.viewerOnly", "Projeto compartilhado somente para visualização."));
      const id = btn.dataset.bcolDelete;
      const info = listArchivedColumns(data, modalMode).find(c => c.id === id);
      if (!info) return undefined;
      const vars = { name: info.title, count: info.count };
      if (!root.confirm(t("bcol.confirmDelete1", "Excluir permanentemente a coluna \"{name}\" e seus {count} cartão(ões)?", vars))) return undefined;
      if (!root.confirm(t("bcol.confirmDelete2", "Esta ação não pode ser desfeita. Confirmar a exclusão definitiva?", vars))) return undefined;
      const res = deleteArchivedColumn(data, id, { mode: modalMode });
      if (res.ok) {
        expanded.delete(id);
        ad.save(t("bcol.toastDeleted", "Coluna \"{name}\" excluída permanentemente.", vars));
        renderArchivedModal();
      }
    }
    return undefined;
  }

  /** O quadro foi salvo/re-renderizado: mantém o modal em dia. */
  function refresh() { if (modalEl) renderArchivedModal(); }

  function init() {
    doc.addEventListener("click", (e) => {
      const trg = e.target.closest("[data-bcol-open-archived]");
      if (!trg) return;
      e.preventDefault();
      doc.getElementById("menu")?.classList.remove("open");
      const m = trg.getAttribute("data-bcol-open-archived");
      openArchivedModal(m === "personal" || m === "professional" ? m : curMode());
    });
  }

  return Object.assign({
    init, register, attachReorder, reorder, runArchive, syncModalButtons,
    openArchivedModal, closeArchivedModal, refresh
  }, pure);
});
