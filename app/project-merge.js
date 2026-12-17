/* ==========================================================================
   Ziza — v197: juntar o conteúdo de um projeto em outro
   Função pura usada por:
     - Unificar projetos (servidor: POST /api/trips/:id/absorb);
     - Importar do Trello para um projeto que já existe.
   Listas com o mesmo nome viram uma só; etiquetas iguais (nome) também.
   Cartões mantêm datas, checklist, anexos, vínculos e dependências; se o id já
   existir no destino, ganha um id novo e os vínculos são remapeados.
   Vale nos Modos Profissional (columns/columnId) e Pessoal
   (personalColumns/personalColId).
   ========================================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root && root.document) root.MyPlanProjectMerge = api;
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";

  const KEYS = {
    professional: { cols: "columns", arch: "archivedColumns", cardKey: "columnId", doneKey: "doneColumnId", prefix: "col_" },
    personal: { cols: "personalColumns", arch: "archivedPersonalColumns", cardKey: "personalColId", doneKey: "personalDoneColumnId", prefix: "pcol_" }
  };
  const CONCAT_KEYS = ["trash", "templates", "automations", "automationLog", "raid", "decisions", "baselines", "bizagi", "bizagiTemplates", "mindmaps", "cardPresentations", "richDocs", "checklist"];
  const ID_LIST_FIELDS = ["relatedCardIds"];

  const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase().replace(/\s+/g, " ");
  function makeUid(prefix) {
    return (prefix || "") + Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  }
  function modeOf(data, fallback) {
    const m = fallback || data?.mode;
    return m === "professional" ? "professional" : "personal";
  }

  /**
   * Junta `source` em `target` (mutado). Retorna estatísticas.
   * opts: { mode, dedupeKey (ex.: "trelloId"), sourceName, uid }
   */
  function mergeProjectData(target, source, opts = {}) {
    if (!target || typeof target !== "object") throw new Error("Projeto de destino inválido.");
    const src = clone(source && typeof source === "object" ? source : {});
    const mode = modeOf(target, opts.mode);
    const K = KEYS[mode];
    const uid = typeof opts.uid === "function" ? opts.uid : makeUid;
    const stats = { added: 0, skipped: 0, columnsAdded: 0, labelsAdded: 0 };

    if (!Array.isArray(target.activities)) target.activities = [];
    if (!Array.isArray(target[K.cols])) target[K.cols] = [];
    if (!Array.isArray(target[K.arch])) target[K.arch] = [];
    if (!target.params || typeof target.params !== "object") target.params = {};

    /* ---------- listas (colunas) ---------- */
    const usedColIds = new Set([...target[K.cols], ...target[K.arch]].map(c => String(c?.id || "")));
    const colMap = new Map();
    const freshColId = id => {
      let out = id && !usedColIds.has(String(id)) ? String(id) : uid(K.prefix);
      while (usedColIds.has(out)) out = uid(K.prefix);
      usedColIds.add(out);
      return out;
    };
    (Array.isArray(src[K.cols]) ? src[K.cols] : []).forEach(c => {
      if (!c) return;
      const hit = target[K.cols].find(t => norm(t.title) === norm(c.title));
      if (hit) { colMap.set(String(c.id), String(hit.id)); return; }
      const nc = { ...c, id: freshColId(c.id) };
      target[K.cols].push(nc);
      colMap.set(String(c.id), nc.id);
      stats.columnsAdded++;
    });
    (Array.isArray(src[K.arch]) ? src[K.arch] : []).forEach(c => {
      if (!c) return;
      const hit = target[K.arch].find(t => norm(t.title) === norm(c.title));
      if (hit) { colMap.set(String(c.id), String(hit.id)); return; }
      const nc = { ...c, id: freshColId(c.id) };
      target[K.arch].push(nc);
      colMap.set(String(c.id), nc.id);
    });
    const srcDone = String(src.params?.[K.doneKey] || "");
    if (srcDone && colMap.has(srcDone) && !target.params[K.doneKey]) target.params[K.doneKey] = colMap.get(srcDone);
    const fallbackCol = target[K.cols][0]?.id || "";

    /* ---------- etiquetas (Profissional) ---------- */
    const labelMap = new Map();
    if (Array.isArray(src.labels) && src.labels.length) {
      if (!Array.isArray(target.labels)) target.labels = [];
      const usedLbl = new Set(target.labels.map(l => String(l?.id || "")));
      src.labels.forEach(l => {
        if (!l) return;
        const hit = norm(l.name)
          ? target.labels.find(t => norm(t.name) === norm(l.name))
          : target.labels.find(t => !norm(t.name) && String(t.color || "").toLowerCase() === String(l.color || "").toLowerCase());
        if (hit) { labelMap.set(String(l.id), String(hit.id)); return; }
        let id = l.id && !usedLbl.has(String(l.id)) ? String(l.id) : uid("lbl_");
        while (usedLbl.has(id)) id = uid("lbl_");
        usedLbl.add(id);
        target.labels.push({ ...l, id });
        labelMap.set(String(l.id), id);
        stats.labelsAdded++;
      });
    }

    /* ---------- listas simples (união) ---------- */
    const unionStrings = key => {
      if (!Array.isArray(src[key]) || !src[key].length) return;
      const cur = Array.isArray(target[key]) ? target[key] : [];
      const seen = new Set(cur.map(x => norm(x)));
      src[key].forEach(x => { const s = String(x || "").trim(); if (s && !seen.has(norm(s))) { seen.add(norm(s)); cur.push(s); } });
      target[key] = cur;
    };
    unionStrings("customTags");
    unionStrings("assignees");
    if (Array.isArray(src.customCardTypes) && src.customCardTypes.length) {
      const cur = Array.isArray(target.customCardTypes) ? target.customCardTypes : [];
      src.customCardTypes.forEach(ct => { if (ct && !cur.some(x => String(x.id) === String(ct.id))) cur.push(ct); });
      target.customCardTypes = cur;
    }

    /* ---------- cartões ---------- */
    const existingIds = new Set(target.activities.map(a => String(a?.id || "")));
    const dedupe = opts.dedupeKey ? new Set(target.activities.map(a => a && a[opts.dedupeKey]).filter(Boolean).map(String)) : null;
    const orderBase = new Map();
    target.activities.forEach(a => {
      if (!a) return;
      const col = String(a[K.cardKey] || "");
      orderBase.set(col, Math.max(orderBase.get(col) ?? -1, Number(a.order) || 0));
    });
    const incoming = [];
    const idMap = new Map();
    (Array.isArray(src.activities) ? src.activities : []).forEach(a => {
      if (!a || typeof a !== "object") return;
      if (dedupe && a[opts.dedupeKey] && dedupe.has(String(a[opts.dedupeKey]))) { stats.skipped++; return; }
      const oldId = String(a.id || "");
      let id = oldId && !existingIds.has(oldId) ? oldId : uid("a_");
      while (existingIds.has(id)) id = uid("a_");
      existingIds.add(id);
      if (oldId) idMap.set(oldId, id);
      incoming.push({ ...a, id });
    });
    const remapId = x => idMap.get(String(x)) || String(x);
    incoming.forEach(a => {
      ID_LIST_FIELDS.forEach(f => { if (Array.isArray(a[f])) a[f] = a[f].map(remapId).filter(x => x !== a.id); });
      if (Array.isArray(a.deps)) a.deps = a.deps.map(d => (d && typeof d === "object" ? { ...d, id: remapId(d.id) } : d));
      if (a.mergedInto) a.mergedInto = remapId(a.mergedInto);
      const srcCol = String(a[K.cardKey] || "");
      if (srcCol) a[K.cardKey] = colMap.get(srcCol) || (usedColIds.has(srcCol) ? srcCol : fallbackCol);
      if (a.archivedColumnId) a.archivedColumnId = colMap.get(String(a.archivedColumnId)) || a.archivedColumnId;
      if (a.prevColumnId) a.prevColumnId = colMap.get(String(a.prevColumnId)) || "";
      if (Array.isArray(a.labels) && labelMap.size) a.labels = [...new Set(a.labels.map(l => labelMap.get(String(l)) || String(l)))];
      if (opts.sourceName && !a.originProject) a.originProject = String(opts.sourceName).slice(0, 160);
    });
    // ordem: depois dos cartões que já estavam em cada lista, mantendo a ordem de origem
    const byCol = new Map();
    incoming.forEach(a => { const c = String(a[K.cardKey] || ""); if (!byCol.has(c)) byCol.set(c, []); byCol.get(c).push(a); });
    byCol.forEach((list, col) => {
      list.sort((x, y) => (Number(x.order) || 0) - (Number(y.order) || 0));
      let next = (orderBase.get(col) ?? -1) + 1;
      list.forEach(a => { a.order = next++; });
    });
    target.activities.push(...incoming);
    stats.added = incoming.length;

    /* ---------- demais conteúdos do projeto ---------- */
    CONCAT_KEYS.forEach(k => {
      if (!Array.isArray(src[k]) || !src[k].length) return;
      const cur = Array.isArray(target[k]) ? target[k] : [];
      const ids = new Set(cur.map(x => String(x?.id || "")).filter(Boolean));
      src[k].forEach(x => {
        if (x && typeof x === "object" && x.id && ids.has(String(x.id))) x = { ...x, id: uid("m_") };
        if (x && typeof x === "object" && x.cardId) x = { ...x, cardId: remapId(x.cardId) };
        cur.push(x);
      });
      target[k] = cur;
    });
    const srcDaily = src.finance?.dailyRecords;
    if (srcDaily && typeof srcDaily === "object") {
      if (!target.finance || typeof target.finance !== "object") target.finance = {};
      const dst = target.finance.dailyRecords && typeof target.finance.dailyRecords === "object" ? target.finance.dailyRecords : {};
      Object.entries(srcDaily).forEach(([day, rec]) => {
        if (!(day in dst)) dst[day] = rec;
        else if (Array.isArray(dst[day]) && Array.isArray(rec)) dst[day] = dst[day].concat(rec);
      });
      target.finance.dailyRecords = dst;
    }
    if (mode === "personal" && src.splitwise && typeof src.splitwise === "object") {
      const sw = target.splitwise && typeof target.splitwise === "object" ? target.splitwise : {};
      ["participants", "expenses", "settlements"].forEach(k => { if (!Array.isArray(sw[k])) sw[k] = []; });
      (src.splitwise.participants || []).forEach(p => {
        const nm = norm(p?.name || p);
        if (nm && !sw.participants.some(x => norm(x?.name || x) === nm)) sw.participants.push(p);
      });
      (src.splitwise.expenses || []).forEach(e => sw.expenses.push(e));
      (src.splitwise.settlements || []).forEach(e => sw.settlements.push(e));
      target.splitwise = sw;
    }
    return stats;
  }

  return { mergeProjectData, normTitle: norm, KEYS };
});
