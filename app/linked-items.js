/* ============================================================================
   Ziza — Itens de checklist vinculados a cartões (v199)
   Quando vários cartões são unidos em checklist, cada cartão vira um item
   (st.linkedCardId) do cartão principal e fica arquivado (mergedInto = principal).
   syncLinked() mantém os dois lados iguais, campo a campo:
     - o que mudou no item vai para o cartão arquivado;
     - o que mudou no cartão arquivado (e não no item) volta para o item.
   st.linkSnap guarda os valores da última sincronização, para saber quem mudou
   sem depender do relógio de cada aparelho. Usado no app (antes de salvar) e no
   servidor (ao gravar o projeto). Sem dependências.
   ============================================================================ */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.MyPlanLinkedItems = api;
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : null), function () {
  "use strict";

  const ISO = /^\d{4}-\d{2}-\d{2}$/;
  const PRIO_TO_ITEM = { "Crítica": "Alta", "Alta": "Alta", "Média": "Média", "Baixa": "Baixa" };
  const KEYS = ["text", "done", "dates", "assignee", "notes", "prio"];
  const iso = v => { const s = String(v || "").slice(0, 10); return ISO.test(s) ? s : ""; };
  const isCardDone = c => Boolean(c && (c.completed || Number(c.progress) >= 100));

  /** Campos comparáveis de um cartão, no formato de item. */
  function fromCard(c) {
    const end = iso(c.end) || iso(c.start);
    const start = iso(c.start);
    return {
      text: String(c.name || "").trim(),
      done: isCardDone(c),
      dates: `${start && end && start < end ? start : ""}|${end}`,
      assignee: String(c.assignee || "").trim(),
      notes: String(c.notes || ""),
      prio: PRIO_TO_ITEM[c.priority] || "Média"
    };
  }
  /** Campos comparáveis de um item. */
  function fromItem(st) {
    const due = iso(st.dueDate);
    const start = iso(st.startDate);
    return {
      text: String(st.text || "").trim(),
      done: Boolean(st.done),
      dates: `${due && start && start < due ? start : ""}|${due}`,
      assignee: String(st.assignee || "").trim(),
      notes: String(st.notes || ""),
      prio: ["Alta", "Média", "Baixa"].includes(st.prio) ? st.prio : "Média"
    };
  }
  function parseSnap(s) {
    if (!s) return null;
    try { const o = typeof s === "string" ? JSON.parse(s) : s; return o && typeof o === "object" ? o : null; } catch { return null; }
  }

  function writeCard(c, key, f) {
    if (key === "text") { if (f.text) c.name = f.text; }
    else if (key === "done") {
      if (f.done) {
        if (!isCardDone(c)) c.prevProgress = Number(c.progress) < 100 ? (Number(c.progress) || 0) : 0;
        c.completed = true; c.progress = 100;
      } else {
        c.completed = false;
        if (Number(c.progress) >= 100) c.progress = (c.prevProgress != null && c.prevProgress < 100) ? c.prevProgress : 0;
      }
    } else if (key === "dates") {
      const [s, e] = f.dates.split("|");
      c.start = s || e || "";
      c.end = e || "";
    } else if (key === "assignee") c.assignee = f.assignee;
    else if (key === "notes") c.notes = f.notes;
    else if (key === "prio") { if ((PRIO_TO_ITEM[c.priority] || "Média") !== f.prio) c.priority = f.prio; }
  }
  function writeItem(st, key, f) {
    if (key === "text") { if (f.text) st.text = f.text; }
    else if (key === "done") st.done = f.done;
    else if (key === "dates") {
      const [s, e] = f.dates.split("|");
      if (e) st.dueDate = e; else delete st.dueDate;
      if (s && e) st.startDate = s; else delete st.startDate;
    } else if (key === "assignee") { if (f.assignee) st.assignee = f.assignee; else delete st.assignee; }
    else if (key === "notes") { if (f.notes) st.notes = f.notes; else delete st.notes; }
    else if (key === "prio") { st.prio = f.prio; st.prioManual = true; } // v212: veio do cartão vinculado = escolha explícita
  }

  /**
   * Sincroniza todos os itens vinculados de uma lista de cartões.
   * Retorna o número de pares alterados (0 = nada mudou).
   */
  function syncLinked(activities, nowIso) {
    const list = Array.isArray(activities) ? activities : [];
    const byId = new Map(list.filter(a => a && a.id).map(a => [String(a.id), a]));
    let changed = 0;
    for (const p of list) {
      if (!p || !Array.isArray(p.subtasks)) continue;
      for (const st of p.subtasks) {
        if (!st || !st.linkedCardId) continue;
        const c = byId.get(String(st.linkedCardId));
        if (!c || c === p || String(c.mergedInto || "") !== String(p.id)) continue;
        const I = fromItem(st);
        const K = fromCard(c);
        const S = parseSnap(st.linkSnap) || I;
        let touched = false;
        for (const k of KEYS) {
          if (I[k] !== S[k]) { if (K[k] !== I[k]) { writeCard(c, k, I); touched = true; } }
          else if (K[k] !== S[k]) { writeItem(st, k, K); touched = true; }
        }
        const snap = JSON.stringify(fromItem(st));
        if (touched || st.linkSnap !== snap) {
          st.linkSnap = snap;
          if (touched) { c.updatedAt = nowIso || new Date().toISOString(); changed++; }
        }
      }
    }
    return changed;
  }

  /** Item novo a partir de um cartão (usado ao unir em checklist). */
  function itemFromCard(c, id) {
    const f = fromCard(c);
    const st = { id, text: f.text || "-", done: f.done, prio: f.prio, linkedCardId: String(c.id) };
    writeItem(st, "dates", f);
    if (f.assignee) st.assignee = f.assignee;
    if (f.notes) st.notes = f.notes;
    st.linkSnap = JSON.stringify(fromItem(st));
    return st;
  }

  return { syncLinked, itemFromCard, fromCard, fromItem, PRIO_TO_ITEM };
});
