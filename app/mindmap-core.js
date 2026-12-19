/* ==========================================================================
   Ziza — Mapa Mental (motor puro, sem DOM).
   Estrutura em árvore guardada em data.mindmaps do projeto:
     { id, title, createdAt, updatedAt, author, source, root: Node }
     Node = { id, text, note, color, cardId, subtaskId, collapsed, dx, dy, children: [] }
   Funções: sanitização, criação a partir de cartões/checklists, layout
   bilateral (tema central com ramos à esquerda e à direita), contorno em texto
   e conversão de ramos em cartões/itens de checklist.
   Usado no navegador (window.MyPlanMindmapCore) e no servidor/testes (require).
   ========================================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root && root.document) root.MyPlanMindmapCore = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  const MAX_NODES = 600;
  const MAX_DEPTH = 8;
  const MAX_TEXT = 240;
  const MAX_NOTE = 4000;
  const PALETTE = ["#6366F1", "#0EA5E9", "#10B981", "#F59E0B", "#EF4444", "#EC4899", "#8B5CF6", "#14B8A6", "#F97316", "#64748B"];
  const COLOR_RE = /^#[0-9a-fA-F]{6}$/;

  let seq = 0;
  function uid(prefix = "mn") {
    seq = (seq + 1) % 1e6;
    return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}${seq.toString(36)}`;
  }
  const str = (v, max) => String(v == null ? "" : v).replace(/\u0000/g, "").slice(0, max);
  const oneLine = (v, max) => str(v, max * 2).replace(/\s+/g, " ").trim().slice(0, max);

  /* ---------------- Nós ---------------- */
  function makeNode(text, extra = {}) {
    return {
      id: uid(),
      text: oneLine(text, MAX_TEXT) || "",
      note: str(extra.note, MAX_NOTE),
      color: COLOR_RE.test(extra.color || "") ? extra.color : "",
      cardId: extra.cardId ? String(extra.cardId) : "",
      subtaskId: extra.subtaskId ? String(extra.subtaskId) : "",
      collapsed: Boolean(extra.collapsed),
      dx: 0,
      dy: 0,
      children: []
    };
  }

  /** Normaliza uma árvore vinda do usuário, da IA ou do armazenamento. */
  function sanitizeNode(raw, depth, budget, seen) {
    if (!raw || typeof raw !== "object" || budget.n >= MAX_NODES) return null;
    budget.n++;
    let id = String(raw.id || "").slice(0, 80);
    if (!id || seen.has(id)) id = uid();
    seen.add(id);
    const n = {
      id,
      text: oneLine(raw.text ?? raw.label ?? raw.title ?? raw.name, MAX_TEXT),
      note: str(raw.note ?? raw.notes ?? raw.description, MAX_NOTE),
      color: COLOR_RE.test(String(raw.color || "")) ? String(raw.color) : "",
      cardId: raw.cardId ? String(raw.cardId).slice(0, 80) : "",
      subtaskId: raw.subtaskId ? String(raw.subtaskId).slice(0, 80) : "",
      collapsed: Boolean(raw.collapsed),
      dx: clampNum(raw.dx, -4000, 4000),
      dy: clampNum(raw.dy, -4000, 4000),
      children: []
    };
    if (depth < MAX_DEPTH && Array.isArray(raw.children)) {
      for (const c of raw.children) {
        const s = sanitizeNode(c, depth + 1, budget, seen);
        if (s) n.children.push(s);
        if (budget.n >= MAX_NODES) break;
      }
    }
    return n;
  }
  function clampNum(v, min, max) {
    const x = Math.round(Number(v) || 0);
    return Math.max(min, Math.min(max, x));
  }

  function sanitizeMap(raw) {
    if (!raw || typeof raw !== "object") return null;
    const rootRaw = raw.root && typeof raw.root === "object" ? raw.root : (raw.text || raw.children ? raw : null);
    const rootNode = sanitizeNode(rootRaw || { text: raw.title || "" }, 0, { n: 0 }, new Set());
    if (!rootNode) return null;
    if (!rootNode.text) rootNode.text = oneLine(raw.title, MAX_TEXT) || "Tema central";
    const now = new Date().toISOString();
    return {
      id: String(raw.id || "").slice(0, 80) || uid("mm"),
      title: oneLine(raw.title, 200) || rootNode.text,
      createdAt: String(raw.createdAt || now).slice(0, 40),
      updatedAt: String(raw.updatedAt || now).slice(0, 40),
      author: oneLine(raw.author, 120),
      source: oneLine(raw.source, 40) || "manual",
      root: rootNode
    };
  }

  function newMap(title, author) {
    const r = makeNode(title || "Tema central");
    return sanitizeMap({ title: r.text, author, source: "manual", root: r });
  }

  /* ---------------- Percursos ---------------- */
  function walk(node, fn, parent = null, depth = 0) {
    if (!node) return;
    if (fn(node, parent, depth) === false) return;
    (node.children || []).forEach(c => walk(c, fn, node, depth + 1));
  }
  function findNode(rootNode, id) {
    let hit = null;
    walk(rootNode, (n, p, d) => { if (n.id === id) { hit = { node: n, parent: p, depth: d }; return false; } return !hit; });
    return hit;
  }
  function countNodes(rootNode) { let k = 0; walk(rootNode, () => { k++; }); return k; }
  function pathTo(rootNode, id) {
    const out = [];
    const rec = n => {
      out.push(n);
      if (n.id === id) return true;
      for (const c of n.children || []) if (rec(c)) return true;
      out.pop();
      return false;
    };
    return rec(rootNode) ? out : [];
  }
  /** Cor efetiva: a do próprio nó ou a herdada do ramo de 1º nível. */
  function branchColor(rootNode, id) {
    const p = pathTo(rootNode, id);
    for (let i = p.length - 1; i >= 1; i--) if (p[i].color) return p[i].color;
    if (p.length >= 2) {
      const idx = rootNode.children.indexOf(p[1]);
      return PALETTE[(idx < 0 ? 0 : idx) % PALETTE.length];
    }
    return p[0]?.color || PALETTE[0];
  }
  function nearestCardId(rootNode, id) {
    const p = pathTo(rootNode, id);
    for (let i = p.length - 1; i >= 0; i--) if (p[i].cardId) return p[i].cardId;
    return "";
  }

  /* ---------------- Edição ---------------- */
  function addChild(rootNode, parentId, text, extra) {
    const hit = findNode(rootNode, parentId);
    if (!hit || countNodes(rootNode) >= MAX_NODES) return null;
    const n = makeNode(text, extra);
    hit.node.children.push(n);
    hit.node.collapsed = false;
    return n;
  }
  function addSibling(rootNode, id, text) {
    const hit = findNode(rootNode, id);
    if (!hit || !hit.parent || countNodes(rootNode) >= MAX_NODES) return null;
    const n = makeNode(text);
    const arr = hit.parent.children;
    arr.splice(arr.indexOf(hit.node) + 1, 0, n);
    return n;
  }
  function removeNode(rootNode, id) {
    const hit = findNode(rootNode, id);
    if (!hit || !hit.parent) return null;
    const arr = hit.parent.children;
    arr.splice(arr.indexOf(hit.node), 1);
    return hit.parent;
  }
  /** Move um nó para outro pai (sem permitir mover para dentro de si mesmo). */
  function moveNode(rootNode, id, newParentId, index) {
    if (id === newParentId) return false;
    const hit = findNode(rootNode, id);
    if (!hit || !hit.parent) return false;
    if (findNode(hit.node, newParentId)) return false;
    const dest = findNode(rootNode, newParentId);
    if (!dest) return false;
    hit.parent.children.splice(hit.parent.children.indexOf(hit.node), 1);
    const arr = dest.node.children;
    const at = Number.isInteger(index) ? Math.max(0, Math.min(arr.length, index)) : arr.length;
    arr.splice(at, 0, hit.node);
    hit.node.dx = 0; hit.node.dy = 0;
    dest.node.collapsed = false;
    return true;
  }

  /* ---------------- Criação a partir do projeto ---------------- */
  const cardTitle = c => oneLine(c && (c.name || c.title), MAX_TEXT) || "Cartão";
  const subtasksOf = c => (Array.isArray(c && c.subtasks) ? c.subtasks : []).filter(s => s && oneLine(s.text, 10));
  function assigneeNames(c) {
    const out = [];
    // v219 (A-21): assigneesList (modelo atual) primeiro; assignees/assignee só em dados antigos
    const fromList = list => (Array.isArray(list) ? list : []).forEach(a => {
      const nm = oneLine(typeof a === "string" ? a : (a && (a.name || a.email)), 80);
      if (nm && !out.includes(nm)) out.push(nm);
    });
    fromList(c && c.assigneesList);
    if (!out.length) fromList(c && c.assignees);
    if (!out.length && c && c.assignee) out.push(oneLine(c.assignee, 80));
    return out.filter(Boolean);
  }
  function noteLines(text, max = 10) {
    return String(text || "")
      .replace(/<[^>]+>/g, " ")
      .split(/\r?\n|(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ])/)
      .map(s => s.replace(/^[\s*\-•·\d.)]+/, "").trim())
      .filter(s => s.length > 1)
      .slice(0, max);
  }
  const L = (labels, key, fb) => (labels && labels[key]) || fb;

  /** Mapa estruturado de 1 cartão: checklist, observações e responsáveis. */
  function fromCard(card, labels) {
    const r = makeNode(cardTitle(card), { cardId: card && card.id, note: str(card && card.notes, MAX_NOTE) });
    const subs = subtasksOf(card);
    if (subs.length) {
      const b = makeNode(L(labels, "checklist", "Checklist"));
      subs.forEach(s => b.children.push(makeNode(s.text, { cardId: card.id, subtaskId: s.id })));
      r.children.push(b);
    }
    const notes = noteLines(card && card.notes);
    if (notes.length) {
      const b = makeNode(L(labels, "notes", "Observações"));
      notes.forEach(t => b.children.push(makeNode(t)));
      r.children.push(b);
    }
    const people = assigneeNames(card);
    if (people.length) {
      const b = makeNode(L(labels, "people", "Responsáveis"));
      people.forEach(p => b.children.push(makeNode(p)));
      r.children.push(b);
    }
    const dates = [card && card.start, card && card.end].filter(Boolean);
    if (dates.length) {
      const b = makeNode(L(labels, "dates", "Datas"));
      b.children.push(makeNode(dates[0] === dates[dates.length - 1] ? dates[0] : `${dates[0]} → ${dates[dates.length - 1]}`));
      r.children.push(b);
    }
    return sanitizeMap({ title: r.text, source: "card", root: r });
  }

  /**
   * Mapa de vários cartões, agrupados por lista/tipo/etiqueta/responsável (ou sem grupo).
   * opts: { title, groupBy: "none"|"column"|"type"|"tag"|"assignee", columns: [{id,title}],
   *         checklist: bool (itens como sub-ramos), onlyChecklist: bool (pula cartões sem itens),
   *         notes: bool (observações como nota do nó) }
   */
  function fromCards(cards, opts = {}) {
    const list = (Array.isArray(cards) ? cards : []).filter(Boolean);
    const r = makeNode(opts.title || "Projeto");
    const colTitle = new Map((opts.columns || []).map(c => [String(c.id), oneLine(c.title, 80)]));
    const other = L(opts.labels, "other", "Outros");
    const groups = new Map();
    const push = (key, card) => { if (!groups.has(key)) groups.set(key, []); groups.get(key).push(card); };
    list.forEach(c => {
      if (opts.onlyChecklist && !subtasksOf(c).length) return;
      switch (opts.groupBy) {
        case "column": push(colTitle.get(String(c.columnId)) || other, c); break;
        case "type": push(oneLine(c.type, 80) || other, c); break;
        case "tag": {
          const tags = (Array.isArray(c.tags) ? c.tags : []).map(t => oneLine(t, 60)).filter(Boolean);
          if (tags.length) tags.forEach(t => push(t, c)); else push(other, c);
          break;
        }
        case "assignee": {
          const ppl = assigneeNames(c);
          if (ppl.length) ppl.forEach(p => push(p, c)); else push(L(opts.labels, "noOwner", "Sem responsável"), c);
          break;
        }
        default: push("", c);
      }
    });
    const cardNode = c => {
      const n = makeNode(cardTitle(c), { cardId: c.id, note: opts.notes ? str(c.notes, MAX_NOTE) : "" });
      if (opts.checklist || opts.onlyChecklist) {
        subtasksOf(c).forEach(s => n.children.push(makeNode(s.text, { cardId: c.id, subtaskId: s.id })));
        if (n.children.length > 6) n.collapsed = false;
      }
      return n;
    };
    groups.forEach((arr, key) => {
      if (!key) { arr.forEach(c => r.children.push(cardNode(c))); return; }
      const g = makeNode(key);
      arr.forEach(c => g.children.push(cardNode(c)));
      r.children.push(g);
    });
    return sanitizeMap({ title: r.text, source: opts.onlyChecklist ? "checklist" : "cards", root: r });
  }

  /* ---------------- Layout bilateral ---------------- */
  /**
   * Calcula posições. measure(node, depth) -> {w, h}.
   * Retorna { nodes: Map(id -> {x, y, w, h, side, depth, node}), bounds }.
   * x/y = centro do nó. Ramos de 1º nível alternam entre direita e esquerda
   * equilibrando a altura total de cada lado.
   */
  function layout(rootNode, measure, opt = {}) {
    const GAP_X = opt.gapX || 56;
    const GAP_Y = opt.gapY || 14;
    const pos = new Map();
    const size = new Map();
    walk(rootNode, (n, p, d) => { size.set(n.id, measure(n, d)); });
    const visibleKids = n => (n.collapsed ? [] : n.children || []);
    const subH = new Map();
    const calcH = n => {
      const kids = visibleKids(n);
      const own = size.get(n.id).h;
      if (!kids.length) { subH.set(n.id, own); return own; }
      const sum = kids.reduce((s, c) => s + calcH(c), 0) + GAP_Y * (kids.length - 1);
      const h = Math.max(own, sum);
      subH.set(n.id, h);
      return h;
    };
    const rs = size.get(rootNode.id);
    const kids = visibleKids(rootNode);
    kids.forEach(calcH);
    const right = [], left = [];
    let hr = 0, hl = 0;
    kids.forEach((c, i) => {
      const h = subH.get(c.id);
      const goRight = opt.oneSide ? true : (i === 0 ? true : hr <= hl);
      if (goRight) { right.push(c); hr += h + GAP_Y; } else { left.push(c); hl += h + GAP_Y; }
    });
    pos.set(rootNode.id, { x: 0, y: 0, w: rs.w, h: rs.h, side: 0, depth: 0, node: rootNode });
    const place = (n, side, depth, parentEdgeX, top, offX, offY) => {
      const s = size.get(n.id);
      const h = subH.get(n.id);
      const ox = offX + (n.dx || 0), oy = offY + (n.dy || 0);
      const x = parentEdgeX + side * (GAP_X + s.w / 2) + ox;
      const y = top + h / 2 + oy;
      pos.set(n.id, { x, y, w: s.w, h: s.h, side, depth, node: n });
      const ks = visibleKids(n);
      if (!ks.length) return;
      const sum = ks.reduce((a, c) => a + subH.get(c.id), 0) + GAP_Y * (ks.length - 1);
      let t = top + (h - sum) / 2 + oy;
      const edge = x + side * s.w / 2;
      ks.forEach(c => { place(c, side, depth + 1, edge, t, ox, 0); t += subH.get(c.id) + GAP_Y; });
    };
    const column = (arr, side, total) => {
      let t = -(total - GAP_Y) / 2;
      arr.forEach(c => { place(c, side, 1, side * rs.w / 2, t, 0, 0); t += subH.get(c.id) + GAP_Y; });
    };
    column(right, 1, hr);
    column(left, -1, hl);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    pos.forEach(p => {
      minX = Math.min(minX, p.x - p.w / 2); maxX = Math.max(maxX, p.x + p.w / 2);
      minY = Math.min(minY, p.y - p.h / 2); maxY = Math.max(maxY, p.y + p.h / 2);
    });
    return { nodes: pos, bounds: { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY } };
  }

  /* ---------------- Texto / conversões ---------------- */
  /** Contorno indentado (para IA, cópia e relatórios). */
  function outline(rootNode, maxNodes = 400) {
    const lines = [];
    walk(rootNode, (n, p, d) => {
      if (lines.length >= maxNodes) return false;
      lines.push(`${"  ".repeat(d)}- ${n.text}${n.note ? ` (${oneLine(n.note, 160)})` : ""}`);
      return true;
    });
    return lines.join("\n");
  }

  /**
   * Converte os filhos de um nó em novos cartões.
   * Cada filho vira um cartão; os netos viram itens do checklist; a nota vira observação.
   * makeId: () => id. Retorna { cards, links: [{nodeId, cardId}] }.
   */
  function branchToCards(node, makeId, base = {}) {
    const cards = [];
    const links = [];
    (node && node.children ? node.children : []).forEach(ch => {
      if (ch.cardId) return;
      const id = makeId();
      const subtasks = (ch.children || []).map(g => ({ id: makeId(), text: oneLine(g.text, 300), done: false })).filter(s => s.text);
      const deeper = [];
      (ch.children || []).forEach(g => walk(g, (n, p, d) => { if (d >= 1) deeper.push(`${"  ".repeat(d - 1)}- ${n.text}`); }));
      const notes = [ch.note, deeper.length ? deeper.join("\n") : ""].filter(Boolean).join("\n\n");
      cards.push({ ...base, id, name: oneLine(ch.text, 200) || "Cartão", notes, subtasks });
      links.push({ nodeId: ch.id, cardId: id });
    });
    return { cards, links };
  }
  /** Itens de checklist a partir dos filhos (texto único, sem duplicar o que já existe). */
  function branchToSubtasks(node, existing, makeId) {
    const have = new Set((Array.isArray(existing) ? existing : []).map(s => oneLine(s && s.text, 300).toLowerCase()));
    const out = [];
    const links = [];
    (node && node.children ? node.children : []).forEach(ch => {
      const text = oneLine(ch.text, 300);
      if (!text || have.has(text.toLowerCase())) return;
      have.add(text.toLowerCase());
      const id = makeId();
      out.push({ id, text, done: false });
      links.push({ nodeId: ch.id, subtaskId: id });
    });
    return { subtasks: out, links };
  }

  return {
    PALETTE, MAX_NODES,
    uid, makeNode, sanitizeMap, newMap,
    walk, findNode, countNodes, pathTo, branchColor, nearestCardId,
    addChild, addSibling, removeNode, moveNode,
    fromCard, fromCards, layout, outline, branchToCards, branchToSubtasks
  };
});
