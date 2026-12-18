/* ==========================================================================
   Ziza — Bizagi Pro: núcleo puro (sem DOM).
   Modelo BPMN 2.0 (piscina, raias, eventos, tarefas, gateways, artefatos),
   auto-layout, roteamento ortogonal, sincronização bidirecional com o
   Checklist do cartão, simulação passo a passo, materialização no Gantt,
   templates e saneamento do grafo devolvido pela IA.
   Usado pelo navegador (window.MyPlanBizagiCore) e pelo servidor (require).

   Coordenadas: cada nó guarda x (eixo do fluxo, a partir do início da área
   útil) e y (deslocamento dentro da raia). A orientação Horizontal/Vertical
   só transpõe na hora de desenhar — trocar de orientação é 1 clique, sem
   recalcular nada.
   ========================================================================== */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root && typeof root === "object") root.MyPlanBizagiCore = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  const VERSION = 1;
  const POOL_HDR = 40;        // faixa do nome da piscina
  const LANE_HDR = 36;        // faixa do nome da raia
  const LANE_MIN = 150;       // espessura mínima de raia
  const LANE_DEFAULT = 170;
  const COL = 200;            // passo no eixo do fluxo
  const ROW = 112;            // passo entre nós empilhados na mesma raia
  const FLOW_START = 70;      // centro do 1º nó a partir do início da área útil
  const LIMITS = { lanes: 30, nodes: 400, edges: 800, label: 600, title: 200 };

  const NODE_TYPES = {
    start:        { w: 44,  h: 44, kind: "event" },
    intermediate: { w: 44,  h: 44, kind: "event" },
    timer:        { w: 44,  h: 44, kind: "event" },
    message:      { w: 44,  h: 44, kind: "event" },
    end:          { w: 44,  h: 44, kind: "event" },
    task:         { w: 160, h: 72, kind: "activity" },
    xor:          { w: 56,  h: 56, kind: "gateway" },
    and:          { w: 56,  h: 56, kind: "gateway" },
    note:         { w: 160, h: 64, kind: "artifact" },
    doc:          { w: 46,  h: 58, kind: "artifact" }
  };
  const TYPE_LIST = Object.keys(NODE_TYPES);
  const isFlowNode = n => n && NODE_TYPES[n.type] && NODE_TYPES[n.type].kind !== "artifact";

  /* Padrão Profissional (Dia) e equivalente Noite. Estilos do usuário sobrepõem. */
  const PALETTES = {
    light: {
      canvas: "#F8FAFC", grid: "#CBD5E1",
      pool: { fill: "#1B365D", text: "#FFFFFF", stroke: "#1B365D" },
      laneA: { fill: "#FFFFFF", text: "#1B365D", stroke: "#CBD5E1" },
      laneB: { fill: "#F1F5F9", text: "#1B365D", stroke: "#CBD5E1" },
      laneHdr: "#E2E8F0",
      start: { fill: "#F0FDF4", stroke: "#15803D", text: "#14532D" },
      intermediate: { fill: "#F0F9FF", stroke: "#0369A1", text: "#0C4A6E" },
      timer: { fill: "#F0F9FF", stroke: "#0369A1", text: "#0C4A6E" },
      message: { fill: "#F0F9FF", stroke: "#0369A1", text: "#0C4A6E" },
      end: { fill: "#FEF2F2", stroke: "#B91C1C", text: "#7F1D1D" },
      task: { fill: "#EFF6FF", stroke: "#1D4ED8", text: "#0F172A" },
      xor: { fill: "#FEF3C7", stroke: "#B45309", text: "#78350F" },
      and: { fill: "#FEF3C7", stroke: "#B45309", text: "#78350F" },
      note: { fill: "#FEFCE8", stroke: "#A16207", text: "#422006" },
      doc: { fill: "#FFFFFF", stroke: "#475569", text: "#1E293B" },
      edge: { stroke: "#334155", text: "#334155" },
      done: "#15803D", muted: "#64748B", sim: "#F59E0B", select: "#2563EB"
    },
    dark: {
      canvas: "#0F172A", grid: "#334155",
      pool: { fill: "#1B365D", text: "#FFFFFF", stroke: "#3B5B8C" },
      laneA: { fill: "#111C33", text: "#E2E8F0", stroke: "#334155" },
      laneB: { fill: "#0B1528", text: "#E2E8F0", stroke: "#334155" },
      laneHdr: "#1E293B",
      start: { fill: "#052E16", stroke: "#22C55E", text: "#DCFCE7" },
      intermediate: { fill: "#082F49", stroke: "#38BDF8", text: "#E0F2FE" },
      timer: { fill: "#082F49", stroke: "#38BDF8", text: "#E0F2FE" },
      message: { fill: "#082F49", stroke: "#38BDF8", text: "#E0F2FE" },
      end: { fill: "#450A0A", stroke: "#F87171", text: "#FEE2E2" },
      task: { fill: "#172554", stroke: "#60A5FA", text: "#F1F5F9" },
      xor: { fill: "#451A03", stroke: "#F59E0B", text: "#FEF3C7" },
      and: { fill: "#451A03", stroke: "#F59E0B", text: "#FEF3C7" },
      note: { fill: "#422006", stroke: "#EAB308", text: "#FEF9C3" },
      doc: { fill: "#1E293B", stroke: "#94A3B8", text: "#F1F5F9" },
      edge: { stroke: "#CBD5E1", text: "#E2E8F0" },
      done: "#22C55E", muted: "#94A3B8", sim: "#FBBF24", select: "#60A5FA"
    }
  };

  /* v121: famílias de fonte disponíveis (texto de todo o fluxo ou de cada elemento) */
  const FONT_FAMILIES = {
    sans: "Outfit, 'Segoe UI', Roboto, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    mono: "'JetBrains Mono', Consolas, 'Courier New', monospace",
    condensed: "'Arial Narrow', 'Roboto Condensed', 'Segoe UI', sans-serif",
    rounded: "'Nunito', 'Segoe UI Rounded', 'Arial Rounded MT Bold', sans-serif"
  };
  /* v121: chaves da paleta que o usuário pode sobrescrever por fluxo (menu "Cores do fluxo") */
  const PALETTE_KEYS = ["pool", "laneA", "laneB", "start", "intermediate", "timer", "message", "end", "task", "xor", "and", "note", "doc", "edge", "sim"];

  /* Paleta curada de cores executivas para o inspetor. */
  const SWATCHES = [
    "#1B365D", "#1D4ED8", "#0369A1", "#0E7490", "#15803D", "#4D7C0F",
    "#B45309", "#C2410C", "#B91C1C", "#BE185D", "#7C3AED", "#334155",
    "#FFFFFF", "#F8FAFC", "#F1F5F9", "#EFF6FF", "#F0FDF4", "#FEF3C7",
    "#FEF2F2", "#FDF4FF", "#E2E8F0", "#94A3B8", "#0F172A", "#000000"
  ];

  /* ---------- utilidades ---------- */
  let seq = 0;
  function uid(prefix = "bz") {
    seq = (seq + 1) % 1679616;
    return `${prefix}_${Date.now().toString(36)}${seq.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  }
  const clone = o => JSON.parse(JSON.stringify(o));
  const str = (v, max) => String(v == null ? "" : v).replace(/\u0000/g, "").slice(0, max || LIMITS.label);
  const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
  const ISO = /^\d{4}-\d{2}-\d{2}$/;
  const normKey = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

  function sanitizeStyle(st) {
    if (!st || typeof st !== "object") return {};
    const out = {};
    ["fill", "stroke", "text"].forEach(k => { if (HEX.test(String(st[k] || ""))) out[k] = String(st[k]).toUpperCase(); });
    if (Number.isFinite(Number(st.width))) out.width = clamp(Number(st.width), 0.5, 8);
    if (st.dash === "dashed" || st.dash === "dotted" || st.dash === "solid") out.dash = st.dash;
    if (Number(st.fontSize) > 0) out.fontSize = clamp(Math.round(Number(st.fontSize) * 2) / 2, 6, 48);
    if (FONT_FAMILIES[st.font]) out.font = st.font;
    if (st.bold === true) out.bold = true;
    return out;
  }
  function sanitizePalette(p) {
    const out = {};
    if (!p || typeof p !== "object") return out;
    PALETTE_KEYS.forEach(k => {
      const v = p[k];
      if (!v || typeof v !== "object") return;
      const c = {};
      ["fill", "stroke", "text"].forEach(x => { if (HEX.test(String(v[x] || ""))) c[x] = String(v[x]).toUpperCase(); });
      if (Object.keys(c).length) out[k] = c;
    });
    return out;
  }
  function sanitizeSimSettings(v) {
    const o = v && typeof v === "object" ? v : {};
    return {
      mode: o.mode === "total" ? "total" : "each",
      each: clamp(num(o.each, 1.2), 0.2, 60),
      total: clamp(num(o.total, 30), 2, 3600)
    };
  }

  function nodeSize(type) {
    const d = NODE_TYPES[type] || NODE_TYPES.task;
    return { w: d.w, h: d.h };
  }

  function createNode(type, props = {}) {
    const t = NODE_TYPES[type] ? type : "task";
    const sz = nodeSize(t);
    return Object.assign({
      id: uid("n"), type: t, laneId: "", x: FLOW_START, y: LANE_DEFAULT / 2,
      w: sz.w, h: sz.h, label: "", done: false, duration: 0, dueDate: "", style: {}
    }, props, { type: t });
  }

  function createLane(name, props = {}) {
    return Object.assign({ id: uid("l"), name: str(name, 120), assignee: "", size: LANE_DEFAULT, style: {} }, props);
  }

  function createEdge(from, to, props = {}) {
    return Object.assign({ id: uid("e"), from, to, label: "", bend: 0, style: {} }, props);
  }

  /** Fluxo novo: 1 Piscina, 1 Raia, Início → 1ª Tarefa. */
  function createDiagram(opts = {}) {
    const lane = createLane(opts.laneName || "Raia 1");
    const s = createNode("start", { laneId: lane.id, x: FLOW_START, y: lane.size / 2, label: opts.startLabel || "" });
    const tk = createNode("task", { laneId: lane.id, x: FLOW_START + COL, y: lane.size / 2, label: opts.taskLabel || "" });
    const now = new Date().toISOString();
    return {
      v: VERSION,
      id: uid("bz"),
      title: str(opts.title || "", LIMITS.title),
      subtitle: str(opts.subtitle || "", LIMITS.title),
      status: "draft",
      orientation: opts.orientation === "vertical" ? "vertical" : "horizontal",
      cardId: str(opts.cardId || "", 80),
      cardIds: [],
      source: opts.source || "blank",
      pool: { name: str(opts.poolName || opts.title || "", LIMITS.title), style: {} },
      lanes: [lane],
      nodes: [s, tk],
      edges: [createEdge(s.id, tk.id)],
      createdAt: now,
      updatedAt: now,
      updatedBy: str(opts.author || "", 160),
      print: {}
    };
  }

  /* ---------- geometria ---------- */
  function laneStarts(d) {
    const out = [];
    let acc = 0;
    (d.lanes || []).forEach(l => { out.push(acc); acc += Math.max(LANE_MIN, num(l.size, LANE_DEFAULT)); });
    return { starts: out, total: acc };
  }
  function laneIndex(d, laneId) {
    const i = (d.lanes || []).findIndex(l => l.id === laneId);
    return i < 0 ? 0 : i;
  }
  /** Extensão do fluxo (comprimento útil) — maior x + folga. */
  function flowExtent(d) {
    let max = FLOW_START + COL;
    (d.nodes || []).forEach(n => { max = Math.max(max, num(n.x) + (n.w || 160) / 2 + 90); });
    return Math.max(720, max);
  }
  const contentOffset = () => POOL_HDR + LANE_HDR;

  /** Centro do nó no referencial lógico (x = eixo do fluxo, y = eixo transversal). */
  function logicalCenter(d, n) {
    const { starts } = laneStarts(d);
    const li = laneIndex(d, n.laneId);
    return { x: contentOffset() + num(n.x), y: (starts[li] || 0) + num(n.y) };
  }
  /** Converte ponto lógico → tela conforme a orientação. */
  function toScreen(d, p) {
    return d.orientation === "vertical" ? { x: p.y, y: p.x } : { x: p.x, y: p.y };
  }
  function fromScreen(d, p) {
    return d.orientation === "vertical" ? { x: p.y, y: p.x } : { x: p.x, y: p.y };
  }
  /** Caixa do nó na tela: centro + meia largura/altura. */
  function screenBox(d, n) {
    const c = toScreen(d, logicalCenter(d, n));
    const w = n.w || nodeSize(n.type).w;
    const h = n.h || nodeSize(n.type).h;
    return { cx: c.x, cy: c.y, w, h, x: c.x - w / 2, y: c.y - h / 2, type: n.type };
  }
  /** Tamanho total do desenho (tela). */
  function canvasSize(d) {
    const { total } = laneStarts(d);
    const L = contentOffset() + flowExtent(d);
    return d.orientation === "vertical" ? { w: total, h: L } : { w: L, h: total };
  }
  /** Raia sob o eixo transversal lógico y. */
  function laneAt(d, ly) {
    const { starts, total } = laneStarts(d);
    if (!d.lanes.length) return null;
    const y = clamp(ly, 0, Math.max(0, total - 1));
    for (let i = starts.length - 1; i >= 0; i--) if (y >= starts[i]) return { lane: d.lanes[i], index: i, start: starts[i] };
    return { lane: d.lanes[0], index: 0, start: 0 };
  }

  /* ---------- roteamento ortogonal ---------- */
  /**
   * Rota em ângulos retos entre duas caixas de tela.
   * vertical=true → o fluxo corre para baixo; senão para a direita.
   * Devolve a lista de pontos (sem repetir) — use roundedPath para o SVG.
   */
  function routeEdge(a, b, opts = {}) {
    const V = Boolean(opts.vertical);
    // trabalha num referencial em que o fluxo sempre corre em +X
    const T = p => (V ? { x: p.y, y: p.x } : p);
    const box = s => (V
      ? { cx: s.cy, cy: s.cx, hw: s.h / 2, hh: s.w / 2, type: s.type }
      : { cx: s.cx, cy: s.cy, hw: s.w / 2, hh: s.h / 2, type: s.type });
    const A = box(a), B = box(b);
    const bend = num(opts.bend);
    const gwA = NODE_TYPES[A.type]?.kind === "gateway";
    const dy = B.cy - A.cy;
    let pts;
    if (B.cx - B.hw >= A.cx + A.hw + 12) {
      if (Math.abs(dy) < 2) {
        pts = [{ x: A.cx + A.hw, y: A.cy }, { x: B.cx - B.hw, y: B.cy }];
      } else if (gwA && Math.abs(dy) > A.hh) {
        // ramo de gateway: sai pelo vértice de cima/baixo e segue reto até o destino
        const sy = A.cy + Math.sign(dy) * A.hh;
        pts = [{ x: A.cx, y: sy }, { x: A.cx, y: B.cy }, { x: B.cx - B.hw, y: B.cy }];
      } else {
        const mx = (A.cx + A.hw + B.cx - B.hw) / 2 + bend;
        pts = [{ x: A.cx + A.hw, y: A.cy }, { x: mx, y: A.cy }, { x: mx, y: B.cy }, { x: B.cx - B.hw, y: B.cy }];
      }
    } else if (Math.abs(B.cx - A.cx) < 4 && Math.abs(dy) > A.hh + B.hh) {
      // empilhados no mesmo eixo: reto pelo lado transversal
      const s = Math.sign(dy);
      pts = [{ x: A.cx, y: A.cy + s * A.hh }, { x: B.cx, y: B.cy - s * B.hh }];
    } else {
      // retorno (loop para trás): contorna por baixo/cima das duas caixas
      const below = dy >= 0;
      const off = 34 + Math.abs(bend);
      const yy = below ? Math.max(A.cy + A.hh, B.cy + B.hh) + off : Math.min(A.cy - A.hh, B.cy - B.hh) - off;
      const sA = below ? A.hh : -A.hh;
      const sB = below ? B.hh : -B.hh;
      pts = [{ x: A.cx, y: A.cy + sA }, { x: A.cx, y: yy }, { x: B.cx, y: yy }, { x: B.cx, y: B.cy + sB }];
    }
    const out = [];
    pts.map(T).forEach(p => {
      const last = out[out.length - 1];
      if (!last || Math.abs(last.x - p.x) > 0.01 || Math.abs(last.y - p.y) > 0.01) out.push({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 });
    });
    return out;
  }

  /** Caminho SVG com cantos arredondados (raio r) em cada dobra. */
  function roundedPath(pts, r = 6) {
    if (!pts || !pts.length) return "";
    if (pts.length < 3) return `M${pts[0].x},${pts[0].y}` + pts.slice(1).map(p => ` L${p.x},${p.y}`).join("");
    let d = `M${pts[0].x},${pts[0].y}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const p0 = pts[i - 1], p1 = pts[i], p2 = pts[i + 1];
      const l1 = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      const l2 = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const rr = Math.min(r, l1 / 2, l2 / 2);
      if (rr < 0.5) { d += ` L${p1.x},${p1.y}`; continue; }
      const a = { x: p1.x - (p1.x - p0.x) / l1 * rr, y: p1.y - (p1.y - p0.y) / l1 * rr };
      const b = { x: p1.x + (p2.x - p1.x) / l2 * rr, y: p1.y + (p2.y - p1.y) / l2 * rr };
      d += ` L${a.x.toFixed(1)},${a.y.toFixed(1)} Q${p1.x},${p1.y} ${b.x.toFixed(1)},${b.y.toFixed(1)}`;
    }
    const last = pts[pts.length - 1];
    return d + ` L${last.x},${last.y}`;
  }

  /** Ponto para o rótulo: meio do maior segmento. */
  function labelPoint(pts) {
    if (!pts || pts.length < 2) return pts && pts[0] ? pts[0] : { x: 0, y: 0 };
    let best = 0, bi = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const l = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
      if (l > best) { best = l; bi = i; }
    }
    return { x: (pts[bi].x + pts[bi + 1].x) / 2, y: (pts[bi].y + pts[bi + 1].y) / 2, horizontal: Math.abs(pts[bi + 1].y - pts[bi].y) < 0.5 };
  }

  /* ---------- ordem do fluxo ---------- */
  function adjacency(d) {
    const out = new Map(), inc = new Map();
    (d.nodes || []).forEach(n => { out.set(n.id, []); inc.set(n.id, []); });
    (d.edges || []).forEach(e => {
      if (!out.has(e.from) || !inc.has(e.to)) return;
      out.get(e.from).push(e);
      inc.get(e.to).push(e);
    });
    return { out, inc };
  }

  /** Arestas de retorno (ciclos) encontradas por DFS a partir dos inícios. */
  function backEdges(d) {
    const { out } = adjacency(d);
    const byId = new Map(d.nodes.map(n => [n.id, n]));
    const color = new Map();
    const back = new Set();
    const roots = d.nodes.filter(n => n.type === "start").sort((a, b) => a.x - b.x || a.y - b.y);
    const rest = d.nodes.filter(isFlowNode).sort((a, b) => a.x - b.x || a.y - b.y);
    const visit = (id) => {
      const stack = [[id, 0]];
      color.set(id, 1);
      while (stack.length) {
        const top = stack[stack.length - 1];
        const edges = (out.get(top[0]) || []).slice().sort((e1, e2) => (byId.get(e1.to)?.x || 0) - (byId.get(e2.to)?.x || 0));
        if (top[1] >= edges.length) { color.set(top[0], 2); stack.pop(); continue; }
        const e = edges[top[1]++];
        const c = color.get(e.to) || 0;
        if (c === 1) back.add(e.id);
        else if (c === 0) { color.set(e.to, 1); stack.push([e.to, 0]); }
      }
    };
    [...roots, ...rest].forEach(n => { if (!color.get(n.id)) visit(n.id); });
    return back;
  }

  /** Nível (rank) de cada nó de fluxo: maior distância a partir de um início, ignorando retornos. */
  function ranks(d) {
    const back = backEdges(d);
    const flow = d.nodes.filter(isFlowNode);
    const ids = new Set(flow.map(n => n.id));
    const indeg = new Map(flow.map(n => [n.id, 0]));
    const outs = new Map(flow.map(n => [n.id, []]));
    d.edges.forEach(e => {
      if (back.has(e.id) || !ids.has(e.from) || !ids.has(e.to) || e.from === e.to) return;
      outs.get(e.from).push(e.to);
      indeg.set(e.to, indeg.get(e.to) + 1);
    });
    const rank = new Map();
    const byX = (a, b) => (a.x - b.x) || (a.y - b.y);
    const queue = flow.filter(n => indeg.get(n.id) === 0).sort((a, b) => (a.type === "start" ? -1 : 0) - (b.type === "start" ? -1 : 0) || byX(a, b)).map(n => n.id);
    queue.forEach(id => rank.set(id, 0));
    const order = [];
    const byId = new Map(flow.map(n => [n.id, n]));
    while (queue.length) {
      const id = queue.shift();
      order.push(id);
      const children = outs.get(id).slice().sort((a, b) => byX(byId.get(a), byId.get(b)));
      children.forEach(to => {
        rank.set(to, Math.max(rank.get(to) || 0, (rank.get(id) || 0) + 1));
        indeg.set(to, indeg.get(to) - 1);
        if (indeg.get(to) === 0) queue.push(to);
      });
    }
    flow.forEach(n => { if (!rank.has(n.id)) { rank.set(n.id, 0); order.push(n.id); } });
    return { rank, order, back };
  }

  /** Ordem do fluxo (para Checklist, simulação e materialização). */
  function flowOrder(d) {
    const { rank } = ranks(d);
    return d.nodes.filter(isFlowNode).slice().sort((a, b) =>
      (rank.get(a.id) - rank.get(b.id)) || (laneIndex(d, a.laneId) - laneIndex(d, b.laneId)) || (a.y - b.y) || (a.x - b.x)
    ).map(n => n.id);
  }
  function tasksInOrder(d) {
    const byId = new Map(d.nodes.map(n => [n.id, n]));
    return flowOrder(d).map(id => byId.get(id)).filter(n => n && n.type === "task");
  }
  const countSteps = d => (d && Array.isArray(d.nodes) ? d.nodes.filter(n => n.type === "task").length : 0);

  /* ---------- auto-layout ---------- */
  /** Reorganiza o fluxo com espaçamento uniforme e zero sobreposição. */
  function autoLayout(d) {
    if (!d || !Array.isArray(d.nodes)) return d;
    const { rank } = ranks(d);
    const groups = new Map(); // "lane|rank" → [nós]
    const byId = new Map(d.nodes.map(n => [n.id, n]));
    flowOrder(d).forEach(id => {
      const n = byId.get(id);
      const key = `${n.laneId}|${rank.get(id)}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(n);
    });
    const maxStack = new Map(d.lanes.map(l => [l.id, 1]));
    groups.forEach((list, key) => {
      const laneId = key.split("|")[0];
      maxStack.set(laneId, Math.max(maxStack.get(laneId) || 1, list.length));
    });
    // artefatos ficam acima do nó associado (ou mantêm o x atual)
    const artifacts = d.nodes.filter(n => !isFlowNode(n));
    const extraTop = new Map();
    artifacts.forEach(a => {
      const assoc = d.edges.find(e => e.from === a.id || e.to === a.id);
      if (assoc) extraTop.set(a.laneId, true);
    });
    d.lanes.forEach(l => {
      const k = maxStack.get(l.id) || 1;
      l.size = Math.max(LANE_MIN, k * ROW + 58 + (extraTop.get(l.id) ? 70 : 0));
    });
    groups.forEach((list, key) => {
      const lane = d.lanes.find(l => l.id === key.split("|")[0]) || d.lanes[0];
      const top = extraTop.get(lane.id) ? 70 : 0;
      const mid = top + (lane.size - top) / 2;
      list.forEach((n, i) => {
        n.x = FLOW_START + rank.get(n.id) * COL;
        n.y = Math.round(mid + (i - (list.length - 1) / 2) * ROW);
      });
    });
    artifacts.forEach((a, i) => {
      const assoc = d.edges.find(e => e.from === a.id || e.to === a.id);
      const target = assoc ? byId.get(assoc.from === a.id ? assoc.to : assoc.from) : null;
      if (target) {
        a.laneId = target.laneId;
        a.x = target.x + 40;
        a.y = 40;
      } else {
        a.y = clamp(num(a.y, 40), 30, (d.lanes.find(l => l.id === a.laneId)?.size || LANE_DEFAULT) - 30);
        if (!Number.isFinite(a.x)) a.x = FLOW_START + i * COL;
      }
    });
    d.edges.forEach(e => { e.bend = 0; });
    return d;
  }

  /* ---------- edição estrutural ---------- */
  /** Remove um nó; se tinha exatamente 1 entrada e 1 saída, reconecta o antes→depois. */
  function removeNode(d, nodeId, opts = {}) {
    const node = d.nodes.find(n => n.id === nodeId);
    if (!node) return null;
    const ins = d.edges.filter(e => e.to === nodeId && e.from !== nodeId);
    const outs = d.edges.filter(e => e.from === nodeId && e.to !== nodeId);
    d.edges = d.edges.filter(e => e.from !== nodeId && e.to !== nodeId);
    d.nodes = d.nodes.filter(n => n.id !== nodeId);
    if (opts.bridge !== false && ins.length === 1 && outs.length === 1 && ins[0].from !== outs[0].to) {
      if (!d.edges.some(e => e.from === ins[0].from && e.to === outs[0].to)) {
        d.edges.push(createEdge(ins[0].from, outs[0].to, { label: ins[0].label || outs[0].label || "" }));
      }
    }
    return node;
  }

  /** Empurra no eixo do fluxo todos os nós com x >= fromX (abre espaço para inserção). */
  function shiftFrom(d, fromX, delta, exceptIds = []) {
    const skip = new Set(exceptIds);
    d.nodes.forEach(n => { if (!skip.has(n.id) && n.x >= fromX - 1) n.x += delta; });
  }

  /**
   * Cria um nó conectado a partir de outro (Quick-Connect "+").
   * dir: "forward" | "backward" | "side-" | "side+" (relativo ao fluxo).
   * Com splice (padrão para "forward"), se a origem tem 1 saída, o novo nó entra no meio.
   */
  function addConnected(d, fromId, type, dir = "forward", opts = {}) {
    const src = d.nodes.find(n => n.id === fromId);
    if (!src) return null;
    const node = createNode(type, { laneId: src.laneId, label: opts.label || "" });
    let lane = d.lanes.find(l => l.id === src.laneId) || d.lanes[0];
    if (dir === "forward") {
      node.x = src.x + COL;
      node.y = src.y;
      const outs = d.edges.filter(e => e.from === src.id);
      const splice = opts.splice !== false && outs.length === 1 && src.type !== "xor" && src.type !== "and";
      const blocking = d.nodes.some(n => n.id !== src.id && n.laneId === src.laneId && Math.abs(n.x - node.x) < COL * 0.6 && Math.abs(n.y - node.y) < ROW * 0.6);
      if (splice || blocking) shiftFrom(d, src.x + COL * 0.5, COL, [src.id]);
      d.nodes.push(node);
      if (splice) {
        const old = outs[0];
        d.edges = d.edges.filter(e => e.id !== old.id);
        d.edges.push(createEdge(src.id, node.id, { label: old.label || "" }));
        d.edges.push(createEdge(node.id, old.to));
      } else {
        d.edges.push(createEdge(src.id, node.id));
      }
      return node;
    }
    if (dir === "backward") {
      node.x = Math.max(FLOW_START, src.x - COL);
      node.y = src.y;
      if (src.x - COL < FLOW_START || d.nodes.some(n => n.laneId === src.laneId && Math.abs(n.x - node.x) < COL * 0.6 && Math.abs(n.y - node.y) < ROW * 0.6)) {
        shiftFrom(d, src.x - 1, COL);
        node.x = src.x - COL;
      }
      d.nodes.push(node);
      d.edges.push(createEdge(src.id, node.id));
      return node;
    }
    // lateral (eixo transversal): pode atravessar para a raia vizinha
    const sign = dir === "side-" ? -1 : 1;
    const { starts } = laneStarts(d);
    const li = laneIndex(d, src.laneId);
    let absY = starts[li] + src.y + sign * ROW * 1.15;
    const total = laneStarts(d).total;
    if (absY < 30) {
      const target = d.lanes[li - 1];
      if (target) { lane = target; absY = null; }
      else { lane.size += ROW; d.nodes.forEach(n => { if (n.laneId === lane.id) n.y += ROW; }); absY = starts[li] + src.y + ROW - ROW * 1.15; }
    } else if (absY > total - 30) {
      const target = d.lanes[li + 1];
      if (target) { lane = target; absY = null; }
      else { lane.size += ROW; absY = starts[li] + src.y + ROW * 1.15; }
    }
    if (absY == null) {
      node.laneId = lane.id;
      node.y = Math.round(lane.size / 2);
    } else {
      const hit = laneAt(d, absY);
      node.laneId = hit.lane.id;
      node.y = Math.round(absY - laneStarts(d).starts[hit.index]);
    }
    node.x = src.x + (NODE_TYPES[src.type].kind === "gateway" ? COL : 0);
    d.nodes.push(node);
    d.edges.push(createEdge(src.id, node.id, { label: opts.edgeLabel || "" }));
    return node;
  }

  /** Insere um nó no fim da sequência (antes do Fim, se houver). */
  function appendInSequence(d, type, props = {}) {
    const node = createNode(type, props);
    const ends = d.nodes.filter(n => n.type === "end");
    const end = ends.sort((a, b) => b.x - a.x)[0];
    if (end) {
      const inc = d.edges.filter(e => e.to === end.id);
      const pred = inc.length === 1 ? d.nodes.find(n => n.id === inc[0].from) : null;
      if (!node.laneId) node.laneId = (pred || end).laneId;
      node.x = end.x;
      node.y = node.laneId === end.laneId ? end.y : (d.lanes.find(l => l.id === node.laneId)?.size || LANE_DEFAULT) / 2;
      shiftFrom(d, end.x, COL);
      d.nodes.push(node);
      if (pred) {
        d.edges = d.edges.filter(e => e.id !== inc[0].id);
        d.edges.push(createEdge(pred.id, node.id, { label: inc[0].label || "" }));
      }
      d.edges.push(createEdge(node.id, end.id));
      return node;
    }
    const flow = flowOrder(d).map(id => d.nodes.find(n => n.id === id));
    const last = flow[flow.length - 1];
    if (!node.laneId) node.laneId = last ? last.laneId : d.lanes[0].id;
    node.x = last ? Math.max(...d.nodes.map(n => n.x)) + COL : FLOW_START;
    node.y = last && last.laneId === node.laneId ? last.y : (d.lanes.find(l => l.id === node.laneId)?.size || LANE_DEFAULT) / 2;
    d.nodes.push(node);
    if (last) d.edges.push(createEdge(last.id, node.id));
    return node;
  }

  /* ---------- responsáveis ---------- */
  function cardAssigneeNames(card) {
    const out = [];
    const push = v => {
      const nm = String((v && typeof v === "object") ? v.name : v || "").trim();
      if (nm && !out.some(x => normKey(x) === normKey(nm))) out.push(nm);
    };
    if (Array.isArray(card?.assigneesList) && card.assigneesList.length) card.assigneesList.forEach(push);
    else if (card?.assignee) push(card.assignee);
    return out;
  }
  function laneForAssignee(d, name) {
    const k = normKey(name);
    if (!k) return null;
    return d.lanes.find(l => normKey(l.assignee) === k || normKey(l.name) === k) || null;
  }

  /* ---------- Cartão → Bizagi ---------- */
  /**
   * Fluxo pré-preenchido a partir de um cartão:
   * Piscina = nome do cartão; Raias = responsáveis (apelido resolvido);
   * Início → 1 tarefa por item do checklist (concluídas marcadas) → Fim.
   * Itens sem responsável vão para a raia do responsável principal; uma raia
   * "Geral" só é criada quando o cartão não tem responsável.
   */
  function diagramFromCard(card, opts = {}) {
    const resolve = typeof opts.resolveName === "function" ? opts.resolveName : (x => x);
    const tr = typeof opts.tr === "function" ? opts.tr : ((k, fb) => fb);
    const d = createDiagram({ title: card?.name || "", poolName: card?.name || "", cardId: card?.id || "", source: "card", author: opts.author });
    d.lanes = [];
    d.nodes = [];
    d.edges = [];
    const names = cardAssigneeNames(card);
    names.forEach(nm => d.lanes.push(createLane(resolve(nm) || nm, { assignee: nm })));
    const subs = (Array.isArray(card?.subtasks) ? card.subtasks : []).filter(s => s && String(s.text || "").trim() && !String(s.bizagiNodeId || "").startsWith("detached:"));
    const needsGeneral = !d.lanes.length || subs.some(s => s.assignee && !laneForAssignee(d, s.assignee) && !names.length);
    if (needsGeneral || !d.lanes.length) d.lanes.push(createLane(tr("bizagi.lane.general", "Geral")));
    const first = d.lanes[0];
    const start = createNode("start", { laneId: first.id, label: tr("bizagi.node.start", "Início") });
    d.nodes.push(start);
    let prev = start;
    subs.forEach(s => {
      const lane = (s.assignee && laneForAssignee(d, s.assignee)) || first;
      const n = createNode("task", {
        laneId: lane.id, label: str(s.text), done: Boolean(s.done),
        dueDate: ISO.test(String(s.dueDate || "")) ? s.dueDate : "", subtaskId: String(s.id || "")
      });
      d.nodes.push(n);
      d.edges.push(createEdge(prev.id, n.id));
      prev = n;
    });
    const end = createNode("end", { laneId: prev.laneId, label: tr("bizagi.node.end", "Fim") });
    d.nodes.push(end);
    d.edges.push(createEdge(prev.id, end.id));
    return autoLayout(d);
  }

  /* ---------- Vários cartões → macro-fluxo ---------- */
  function daysBetween(a, b) {
    if (!ISO.test(String(a || "")) || !ISO.test(String(b || ""))) return 0;
    return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
  }
  function diagramFromCards(cards, opts = {}) {
    const resolve = typeof opts.resolveName === "function" ? opts.resolveName : (x => x);
    const tr = typeof opts.tr === "function" ? opts.tr : ((k, fb) => fb);
    const isDone = typeof opts.isDone === "function" ? opts.isDone : (c => Boolean(c?.completed));
    const list = (cards || []).filter(Boolean);
    const d = createDiagram({ title: opts.title || "", poolName: opts.title || "", source: "cards", author: opts.author });
    d.cardIds = list.map(c => String(c.id));
    d.lanes = [];
    d.nodes = [];
    d.edges = [];
    const ids = new Set(d.cardIds);
    const laneOf = (c) => {
      const nm = cardAssigneeNames(c)[0] || "";
      const label = nm ? (resolve(nm) || nm) : tr("bizagi.lane.general", "Geral");
      let lane = d.lanes.find(l => normKey(l.name) === normKey(label));
      if (!lane) { lane = createLane(label, { assignee: nm }); d.lanes.push(lane); }
      return lane;
    };
    const preds = new Map(list.map(c => [String(c.id), (Array.isArray(c.deps) ? c.deps : []).map(x => String(x?.id || x)).filter(x => ids.has(x) && x !== String(c.id))]));
    const hasDeps = [...preds.values()].some(p => p.length);
    const byDate = (a, b) => String(a.start || "9999").localeCompare(String(b.start || "9999")) || String(a.name || "").localeCompare(String(b.name || ""));
    // ordem topológica por dependência, desempate por data
    const indeg = new Map(list.map(c => [String(c.id), (preds.get(String(c.id)) || []).length]));
    const ready = list.filter(c => !indeg.get(String(c.id))).sort(byDate);
    const order = [];
    const seen = new Set();
    while (ready.length) {
      const c = ready.shift();
      if (seen.has(String(c.id))) continue;
      seen.add(String(c.id));
      order.push(c);
      list.forEach(o => {
        if ((preds.get(String(o.id)) || []).includes(String(c.id))) {
          indeg.set(String(o.id), indeg.get(String(o.id)) - 1);
          if (indeg.get(String(o.id)) === 0) { ready.push(o); ready.sort(byDate); }
        }
      });
    }
    list.filter(c => !seen.has(String(c.id))).sort(byDate).forEach(c => order.push(c)); // ciclos: ordem por data
    order.forEach(c => laneOf(c));
    if (!d.lanes.length) d.lanes.push(createLane(tr("bizagi.lane.general", "Geral")));
    const start = createNode("start", { laneId: d.lanes[0].id, label: tr("bizagi.node.start", "Início") });
    d.nodes.push(start);
    const nodeOf = new Map();
    order.forEach(c => {
      const dur = c.start && c.end ? Math.max(1, daysBetween(c.start, c.end) + 1) : 0;
      const n = createNode("task", {
        laneId: laneOf(c).id, label: str(c.name || ""), cardId: String(c.id), done: Boolean(isDone(c)),
        duration: dur, dueDate: ISO.test(String(c.end || "")) ? c.end : ""
      });
      nodeOf.set(String(c.id), n);
      d.nodes.push(n);
    });
    const firstNode = order.length ? nodeOf.get(String(order[0].id)) : null;
    const end = createNode("end", { laneId: (order.length ? nodeOf.get(String(order[order.length - 1].id)) : start).laneId, label: tr("bizagi.node.end", "Fim") });
    d.nodes.push(end);
    if (!order.length) d.edges.push(createEdge(start.id, end.id));
    else if (!hasDeps) {
      let prev = start;
      order.forEach(c => { const n = nodeOf.get(String(c.id)); d.edges.push(createEdge(prev.id, n.id)); prev = n; });
      d.edges.push(createEdge(prev.id, end.id));
    } else {
      const hasSucc = new Set();
      order.forEach(c => {
        const n = nodeOf.get(String(c.id));
        const p = preds.get(String(c.id)) || [];
        if (!p.length) d.edges.push(createEdge(start.id, n.id));
        p.forEach(pid => { d.edges.push(createEdge(nodeOf.get(pid).id, n.id)); hasSucc.add(pid); });
      });
      order.forEach(c => { if (!hasSucc.has(String(c.id))) d.edges.push(createEdge(nodeOf.get(String(c.id)).id, end.id)); });
      if (!firstNode) d.edges.push(createEdge(start.id, end.id));
    }
    return autoLayout(d);
  }

  /* ---------- Sincronização Bizagi ↔ Checklist ---------- */
  const isDetached = s => String(s?.bizagiNodeId || "").startsWith("detached:");

  /**
   * Bizagi → Checklist: cada Tarefa vira (ou atualiza) um item 1:1 (bizagiNodeId),
   * texto e responsável (pela raia) seguem o diagrama e a ordem segue o fluxo.
   * Muta card.subtasks e os nós (subtaskId). Devolve o resumo das mudanças.
   */
  function syncDiagramToCard(d, card, opts = {}) {
    const makeId = typeof opts.uid === "function" ? opts.uid : (() => uid("st"));
    const res = { changed: false, added: 0, updated: 0, reordered: false };
    if (!d || !card) return res;
    if (!Array.isArray(card.subtasks)) card.subtasks = [];
    const subs = card.subtasks;
    const tasks = tasksInOrder(d);
    const laneById = new Map(d.lanes.map(l => [l.id, l]));
    const linked = [];
    tasks.forEach(n => {
      let s = subs.find(x => x && x.bizagiNodeId === n.id) || (n.subtaskId ? subs.find(x => x && String(x.id) === String(n.subtaskId) && !isDetached(x)) : null);
      const label = str(n.label).trim();
      const lane = laneById.get(n.laneId);
      const who = lane ? String(lane.assignee || "").trim() : "";
      if (!s) {
        s = { id: makeId(), text: label || "Tarefa", done: Boolean(n.done), bizagiNodeId: n.id }; // v212: prioridade herdada do cartão
        if (who) s.assignee = who;
        if (ISO.test(String(n.dueDate || ""))) s.dueDate = n.dueDate;
        subs.push(s);
        res.added++;
      } else {
        let upd = false;
        if (s.bizagiNodeId !== n.id) { s.bizagiNodeId = n.id; upd = true; }
        if (label && s.text !== label) { s.text = label; upd = true; }
        if (Boolean(s.done) !== Boolean(n.done)) { s.done = Boolean(n.done); upd = true; }
        if ((s.assignee || "") !== who) { if (who) s.assignee = who; else delete s.assignee; upd = true; }
        const due = ISO.test(String(n.dueDate || "")) ? n.dueDate : "";
        if ((s.dueDate || "") !== due) { if (due) s.dueDate = due; else delete s.dueDate; upd = true; }
        if (upd) res.updated++;
      }
      n.subtaskId = String(s.id);
      linked.push(s);
    });
    // reordena: os itens vinculados ocupam suas posições na ordem do fluxo; os demais ficam onde estão
    const linkedSet = new Set(linked);
    const slots = [];
    subs.forEach((s, i) => { if (linkedSet.has(s)) slots.push(i); });
    const next = subs.slice();
    const flowSorted = linked.slice();
    let k = 0;
    slots.forEach(i => { next[i] = flowSorted[k++]; });
    const before = subs.map(s => s && s.id).join("|");
    const after = next.map(s => s && s.id).join("|");
    if (before !== after) { card.subtasks = next; res.reordered = true; }
    if (res.added || res.updated || res.reordered) {
      res.changed = true;
      const all = card.subtasks.filter(Boolean);
      if (all.length) card.progress = Math.round(all.filter(s => s.done).length / all.length * 100 / 5) * 5;
    }
    return res;
  }

  /**
   * Checklist → Bizagi: concluído/texto/prazo do cartão aparecem nos blocos;
   * itens novos do checklist entram no fim da sequência; itens excluídos do
   * cartão saem do diagrama. knownNodeIds = nós de OUTROS diagramas (para não
   * puxar itens que pertencem a outro fluxo do mesmo cartão).
   */
  function syncCardToDiagram(d, card, opts = {}) {
    const res = { changed: false, cardChanged: false, added: 0, updated: 0, removed: 0 };
    if (!d || !card) return res;
    const subs = (Array.isArray(card.subtasks) ? card.subtasks : []).filter(Boolean);
    const known = opts.knownNodeIds instanceof Set ? opts.knownNodeIds : new Set(opts.knownNodeIds || []);
    const byNode = new Map(d.nodes.map(n => [n.id, n]));
    const subById = new Map(subs.map(s => [String(s.id), s]));
    subs.forEach(s => {
      if (isDetached(s)) return;
      const n = s.bizagiNodeId ? byNode.get(s.bizagiNodeId) : null;
      if (n) {
        let upd = false;
        const txt = str(s.text).trim();
        if (txt && n.label !== txt) { n.label = txt; upd = true; }
        if (Boolean(n.done) !== Boolean(s.done)) { n.done = Boolean(s.done); upd = true; }
        const due = ISO.test(String(s.dueDate || "")) ? s.dueDate : "";
        if ((n.dueDate || "") !== due) { n.dueDate = due; upd = true; }
        if (n.subtaskId !== String(s.id)) { n.subtaskId = String(s.id); upd = true; }
        if (s.assignee) {
          const lane = laneForAssignee(d, s.assignee);
          if (lane && lane.id !== n.laneId) { n.laneId = lane.id; upd = true; }
        }
        if (upd) res.updated++;
        return;
      }
      if (s.bizagiNodeId && known.has(s.bizagiNodeId)) return; // pertence a outro diagrama
      if (opts.addNew === false) return;
      const lane = (s.assignee && laneForAssignee(d, s.assignee)) || null;
      const node = appendInSequence(d, "task", { label: str(s.text), done: Boolean(s.done), laneId: lane ? lane.id : "", subtaskId: String(s.id), dueDate: ISO.test(String(s.dueDate || "")) ? s.dueDate : "" });
      s.bizagiNodeId = node.id;
      byNode.set(node.id, node);
      res.added++;
      res.cardChanged = true;
    });
    // tarefas vinculadas cujo item foi excluído do checklist
    d.nodes.filter(n => n.type === "task" && n.subtaskId).forEach(n => {
      const s = subById.get(String(n.subtaskId));
      if (!s || (s.bizagiNodeId && s.bizagiNodeId !== n.id) || isDetached(s)) {
        if (s && isDetached(s)) return; // mantido no checklist por escolha do usuário; o nó já saiu
        if (!s) { removeNode(d, n.id); res.removed++; }
        else if (s.bizagiNodeId !== n.id) { delete n.subtaskId; }
      }
    });
    res.changed = Boolean(res.added || res.updated || res.removed);
    return res;
  }

  /* ---------- simulação passo a passo ---------- */
  function simStart(d) {
    const starts = d.nodes.filter(n => n.type === "start").sort((a, b) => a.x - b.x);
    const first = starts[0] || d.nodes.filter(isFlowNode).sort((a, b) => a.x - b.x)[0];
    const tokens = first ? [{ id: 1, nodeId: first.id, time: num(first.duration) }] : [];
    return { tokens, nextTok: 2, visited: first ? [first.id] : [], edges: [], pending: null, joins: {}, finished: [], steps: 0, done: !first, log: first ? [{ nodeId: first.id, time: 0 }] : [] };
  }
  function simMove(d, st, tok, edge) {
    const target = d.nodes.find(n => n.id === edge.to);
    if (!target) { st.tokens = st.tokens.filter(t => t !== tok); return; }
    st.edges.push(edge.id);
    const time = tok.time + Math.max(0, num(target.duration));
    const incoming = d.edges.filter(e => e.to === target.id).length;
    if (target.type === "and" && incoming > 1) {
      const arr = st.joins[target.id] || (st.joins[target.id] = []);
      arr.push(tok.time);
      st.tokens = st.tokens.filter(t => t !== tok);
      if (arr.length >= incoming) {
        st.tokens.push({ id: st.nextTok++, nodeId: target.id, time: Math.max(...arr) + Math.max(0, num(target.duration)) });
        delete st.joins[target.id];
        st.visited.push(target.id);
        st.log.push({ nodeId: target.id, time: Math.max(...arr) });
      }
      return;
    }
    tok.nodeId = target.id;
    tok.time = time;
    st.visited.push(target.id);
    st.log.push({ nodeId: target.id, time });
  }
  /** Avança um passo. Em gateway exclusivo com mais de 1 saída, devolve pending (pergunte ao usuário). */
  function simStep(d, st, choiceEdgeId) {
    if (!st || st.done) return st;
    st.steps++;
    if (st.steps > 2000) { st.done = true; return st; }
    if (st.pending) {
      if (!choiceEdgeId) return st;
      const tok = st.tokens.find(t => t.id === st.pending.tokenId);
      const edge = d.edges.find(e => e.id === choiceEdgeId);
      st.pending = null;
      if (tok && edge) simMove(d, st, tok, edge);
      st.done = !st.tokens.length;
      return st;
    }
    const tok = st.tokens[0];
    if (!tok) { st.done = true; return st; }
    const node = d.nodes.find(n => n.id === tok.nodeId);
    const outs = d.edges.filter(e => e.from === tok.nodeId && d.nodes.some(n => n.id === e.to && isFlowNode(n)));
    if (!node || node.type === "end" || !outs.length) {
      st.finished.push(tok.time);
      st.tokens = st.tokens.filter(t => t !== tok);
      st.done = !st.tokens.length;
      return st;
    }
    if (node.type === "xor" && outs.length > 1) {
      st.pending = { tokenId: tok.id, nodeId: node.id, options: outs.map(e => e.id) };
      return st;
    }
    if (node.type === "and" && outs.length > 1) {
      st.tokens = st.tokens.filter(t => t !== tok);
      outs.forEach(e => {
        const nt = { id: st.nextTok++, nodeId: node.id, time: tok.time };
        st.tokens.push(nt);
        simMove(d, st, nt, e);
      });
      return st;
    }
    // rotação: o próximo passo avança outra frente paralela
    st.tokens = st.tokens.filter(t => t !== tok).concat([tok]);
    simMove(d, st, tok, outs[0]);
    return st;
  }
  function simSummary(d, st) {
    const total = Math.max(0, ...(st.finished.length ? st.finished : st.tokens.map(t => t.time)), 0);
    const tasks = [...new Set(st.visited)].map(id => d.nodes.find(n => n.id === id)).filter(n => n && n.type === "task");
    const bottleneck = tasks.filter(n => num(n.duration) > 0).sort((a, b) => num(b.duration) - num(a.duration))[0] || null;
    return { total, tasksVisited: tasks.length, bottleneck: bottleneck ? { id: bottleneck.id, label: bottleneck.label, duration: num(bottleneck.duration) } : null };
  }

  /* ---------- materializar no Gantt ---------- */
  function addDaysIso(iso, n) {
    const t = Date.parse(String(iso) + "T00:00:00Z");
    if (!Number.isFinite(t)) return "";
    return new Date(t + n * 86400000).toISOString().slice(0, 10);
  }
  /** Tarefas → especificação de cartões com dependências FS entre tarefas (atravessando gateways/eventos). */
  function materializePlan(d, opts = {}) {
    const startIso = ISO.test(String(opts.startDate || "")) ? opts.startDate : new Date().toISOString().slice(0, 10);
    const back = backEdges(d);
    const byId = new Map(d.nodes.map(n => [n.id, n]));
    const inc = new Map(d.nodes.map(n => [n.id, []]));
    d.edges.forEach(e => { if (!back.has(e.id) && inc.has(e.to)) inc.get(e.to).push(e.from); });
    const taskPreds = (id) => {
      const out = new Set();
      const seen = new Set([id]);
      const stack = [...(inc.get(id) || [])];
      while (stack.length) {
        const p = stack.pop();
        if (seen.has(p)) continue;
        seen.add(p);
        const pn = byId.get(p);
        if (!pn) continue;
        if (pn.type === "task") out.add(p);
        else stack.push(...(inc.get(p) || []));
      }
      return [...out];
    };
    const laneById = new Map(d.lanes.map(l => [l.id, l]));
    const plan = [];
    const endOf = new Map();
    tasksInOrder(d).forEach(n => {
      const preds = taskPreds(n.id);
      const dur = Math.max(1, Math.round(num(n.duration, 1)) || 1);
      let s = startIso;
      preds.forEach(p => { const e = endOf.get(p); if (e && addDaysIso(e, 1) > s) s = addDaysIso(e, 1); });
      let e = addDaysIso(s, dur - 1);
      // v209: prazo definido na etapa (dueDate) vira o término do cartão; nunca antes do início
      const due = ISO.test(String(n.dueDate || "")) ? n.dueDate : "";
      if (due) e = due >= s ? due : s;
      endOf.set(n.id, e);
      const lane = laneById.get(n.laneId);
      plan.push({ nodeId: n.id, name: str(n.label).trim() || "Tarefa", assignee: lane ? String(lane.assignee || lane.name || "") : "", start: s, end: e, preds, done: Boolean(n.done), cardId: n.cardId || "" });
    });
    return plan;
  }

  /* ---------- grafo genérico (IA / templates) → diagrama ---------- */
  const TYPE_ALIASES = {
    start: "start", startevent: "start", inicio: "start", begin: "start",
    end: "end", endevent: "end", fim: "end", finish: "end",
    task: "task", activity: "task", usertask: "task", servicetask: "task", tarefa: "task", atividade: "task", subprocess: "task", step: "task",
    xor: "xor", exclusive: "xor", exclusivegateway: "xor", gateway: "xor", decision: "xor", decisao: "xor",
    and: "and", parallel: "and", parallelgateway: "and", paralelo: "and",
    intermediate: "intermediate", intermediateevent: "intermediate", event: "intermediate",
    timer: "timer", timerevent: "timer", prazo: "timer", wait: "timer",
    message: "message", messageevent: "message", mensagem: "message",
    note: "note", annotation: "note", textannotation: "note", anotacao: "note", comment: "note",
    doc: "doc", document: "doc", dataobject: "doc", artifact: "doc", documento: "doc"
  };
  function mapType(t) {
    const k = normKey(t).replace(/[^a-z]/g, "");
    return TYPE_ALIASES[k] || (NODE_TYPES[k] ? k : "task");
  }

  /**
   * Converte um grafo {title, pools/lanes, nodes, edges} (formato da IA ou de
   * template) num diagrama válido com auto-layout. Garante Início e Fim.
   */
  function fromGraph(raw, opts = {}) {
    const tr = typeof opts.tr === "function" ? opts.tr : ((k, fb) => fb);
    const g = raw && typeof raw === "object" ? raw : {};
    const pool0 = Array.isArray(g.pools) && g.pools[0] && typeof g.pools[0] === "object" ? g.pools[0] : null;
    const title = str(g.title || pool0?.name || opts.title || "", LIMITS.title);
    const d = createDiagram({ title, poolName: str(pool0?.name || g.poolName || title, LIMITS.title), source: opts.source || "ai", author: opts.author });
    d.subtitle = str(g.subtitle || g.summary || "", LIMITS.title);
    d.lanes = [];
    d.nodes = [];
    d.edges = [];
    const rawLanes = (Array.isArray(pool0?.lanes) ? pool0.lanes : (Array.isArray(g.lanes) ? g.lanes : [])).slice(0, LIMITS.lanes);
    rawLanes.forEach(l => {
      const name = str(typeof l === "string" ? l : (l?.name || l?.title || ""), 120).trim();
      if (!name || d.lanes.some(x => normKey(x.name) === normKey(name))) return;
      d.lanes.push(createLane(name, { assignee: str(typeof l === "object" ? (l.assignee || "") : "", 160) }));
    });
    const laneByKey = (key) => {
      const k = normKey(key);
      if (!k) return null;
      return d.lanes.find(l => normKey(l.name) === k || normKey(l.id) === k || normKey(l.assignee) === k) || null;
    };
    const idMap = new Map();
    (Array.isArray(g.nodes) ? g.nodes : []).slice(0, LIMITS.nodes).forEach((rn, i) => {
      if (!rn || typeof rn !== "object") return;
      const type = mapType(rn.type);
      let lane = laneByKey(rn.lane || rn.laneId || rn.swimlane || rn.assignee);
      if (!lane && (rn.lane || rn.assignee) && d.lanes.length < LIMITS.lanes) {
        const nm = str(rn.lane || rn.assignee, 120).trim();
        if (nm) { lane = createLane(nm); d.lanes.push(lane); }
      }
      const n = createNode(type, {
        label: str(rn.label || rn.name || rn.text || "").trim(),
        laneId: lane ? lane.id : "",
        duration: clamp(num(rn.duration ?? rn.durationDays, 0), 0, 3650),
        dueDate: ISO.test(String(rn.dueDate || "")) ? rn.dueDate : "",
        done: Boolean(rn.done)
      });
      const key = str(rn.id || `n${i}`, 80);
      if (idMap.has(key)) return;
      idMap.set(key, n.id);
      d.nodes.push(n);
    });
    if (!d.lanes.length) d.lanes.push(createLane(tr("bizagi.lane.general", "Geral")));
    d.nodes.forEach(n => { if (!n.laneId) n.laneId = d.lanes[0].id; });
    const seen = new Set();
    (Array.isArray(g.edges) ? g.edges : []).slice(0, LIMITS.edges).forEach(re => {
      if (!re || typeof re !== "object") return;
      const a = idMap.get(str(re.from || re.source, 80));
      const b = idMap.get(str(re.to || re.target, 80));
      if (!a || !b || a === b) return;
      const k = `${a}>${b}`;
      if (seen.has(k)) return;
      seen.add(k);
      d.edges.push(createEdge(a, b, { label: str(re.label || re.condition || "", 120) }));
    });
    // nenhum vínculo informado: encadeia na ordem recebida
    if (!d.edges.length && d.nodes.length > 1) {
      const flow = d.nodes.filter(isFlowNode);
      for (let i = 0; i < flow.length - 1; i++) d.edges.push(createEdge(flow[i].id, flow[i + 1].id));
    }
    // garante Início e Fim
    const flowNodes = d.nodes.filter(isFlowNode);
    const hasIn = new Set(d.edges.map(e => e.to));
    const hasOut = new Set(d.edges.map(e => e.from));
    if (!flowNodes.some(n => n.type === "start")) {
      const s = createNode("start", { laneId: (flowNodes[0] || { laneId: d.lanes[0].id }).laneId, label: tr("bizagi.node.start", "Início") });
      const roots = flowNodes.filter(n => !hasIn.has(n.id));
      (roots.length ? roots : flowNodes.slice(0, 1)).forEach(r => d.edges.push(createEdge(s.id, r.id)));
      d.nodes.unshift(s);
    }
    if (!flowNodes.some(n => n.type === "end")) {
      const leaves = flowNodes.filter(n => !hasOut.has(n.id) && n.type !== "start");
      const last = leaves[leaves.length - 1] || flowNodes[flowNodes.length - 1];
      const e = createNode("end", { laneId: last ? last.laneId : d.lanes[0].id, label: tr("bizagi.node.end", "Fim") });
      d.nodes.push(e);
      (leaves.length ? leaves : (last ? [last] : [])).forEach(l => d.edges.push(createEdge(l.id, e.id)));
      if (!flowNodes.length) d.edges.push(createEdge(d.nodes[0].id, e.id));
    }
    return autoLayout(d);
  }

  /* ---------- saneamento de diagrama salvo/recebido ---------- */
  function sanitizeDiagram(raw) {
    if (!raw || typeof raw !== "object") return null;
    const d = {
      v: VERSION,
      id: str(raw.id || uid("bz"), 80),
      title: str(raw.title, LIMITS.title),
      subtitle: str(raw.subtitle, LIMITS.title),
      status: ["draft", "review", "approved", "active", "done"].includes(raw.status) ? raw.status : "draft",
      orientation: raw.orientation === "vertical" ? "vertical" : "horizontal",
      cardId: str(raw.cardId, 80),
      cardIds: Array.isArray(raw.cardIds) ? raw.cardIds.map(x => str(x, 80)).filter(Boolean).slice(0, 200) : [],
      source: str(raw.source || "blank", 20),
      pool: { name: str(raw.pool?.name ?? raw.title, LIMITS.title), style: sanitizeStyle(raw.pool?.style) },
      lanes: [],
      nodes: [],
      edges: [],
      createdAt: str(raw.createdAt || new Date().toISOString(), 40),
      updatedAt: str(raw.updatedAt || new Date().toISOString(), 40),
      updatedBy: str(raw.updatedBy, 160),
      print: raw.print && typeof raw.print === "object" ? JSON.parse(JSON.stringify(raw.print, (k, v) => (typeof v === "string" ? v.slice(0, 400) : v))) : {}
    };
    if (Number(raw.fontScale) && Number(raw.fontScale) !== 1) d.fontScale = clamp(num(raw.fontScale, 1), 0.6, 2.5);
    if (FONT_FAMILIES[raw.font]) d.font = raw.font;
    const pal = sanitizePalette(raw.palette);
    if (Object.keys(pal).length) d.palette = pal;
    if (raw.sim && typeof raw.sim === "object") d.sim = sanitizeSimSettings(raw.sim);
    if (raw.templateId) d.templateId = str(raw.templateId, 80);
    if (raw.hideDates === true) d.hideDates = true;
    (Array.isArray(raw.lanes) ? raw.lanes : []).slice(0, LIMITS.lanes).forEach(l => {
      if (!l || typeof l !== "object") return;
      const id = str(l.id || uid("l"), 80);
      if (d.lanes.some(x => x.id === id)) return;
      d.lanes.push({ id, name: str(l.name, 120), assignee: str(l.assignee, 160), size: clamp(num(l.size, LANE_DEFAULT), LANE_MIN, 2400), style: sanitizeStyle(l.style) });
    });
    if (!d.lanes.length) d.lanes.push(createLane(""));
    const laneIds = new Set(d.lanes.map(l => l.id));
    (Array.isArray(raw.nodes) ? raw.nodes : []).slice(0, LIMITS.nodes).forEach(n => {
      if (!n || typeof n !== "object" || !NODE_TYPES[n.type]) return;
      const id = str(n.id || uid("n"), 80);
      if (d.nodes.some(x => x.id === id)) return;
      const sz = nodeSize(n.type);
      const out = {
        id, type: n.type,
        laneId: laneIds.has(n.laneId) ? n.laneId : d.lanes[0].id,
        x: clamp(num(n.x, FLOW_START), 0, 200000), y: clamp(num(n.y, LANE_DEFAULT / 2), 0, 2400),
        w: clamp(num(n.w, sz.w), 24, 600), h: clamp(num(n.h, sz.h), 24, 400),
        label: str(n.label), done: Boolean(n.done),
        duration: clamp(num(n.duration, 0), 0, 3650),
        dueDate: ISO.test(String(n.dueDate || "")) ? n.dueDate : "",
        style: sanitizeStyle(n.style)
      };
      if (n.subtaskId) out.subtaskId = str(n.subtaskId, 80);
      if (n.cardId) out.cardId = str(n.cardId, 80);
      if (n.note) out.note = str(n.note, 2000);
      if (Number(n.simSec) > 0) out.simSec = clamp(num(n.simSec, 0), 0.2, 600);
      d.nodes.push(out);
    });
    const nodeIds = new Set(d.nodes.map(n => n.id));
    (Array.isArray(raw.edges) ? raw.edges : []).slice(0, LIMITS.edges).forEach(e => {
      if (!e || typeof e !== "object" || !nodeIds.has(e.from) || !nodeIds.has(e.to) || e.from === e.to) return;
      const id = str(e.id || uid("e"), 80);
      if (d.edges.some(x => x.id === id)) return;
      d.edges.push({ id, from: e.from, to: e.to, label: str(e.label, 160), bend: clamp(num(e.bend, 0), -2000, 2000), style: sanitizeStyle(e.style) });
    });
    return d;
  }

  /* ---------- templates prontos ---------- */
  const TEMPLATE_DEFS = [
    {
      id: "tpl_document", key: "document", fb: "Tramitação e Aprovação de Documento/Ofício",
      graph: {
        lanes: [{ k: "author", fb: "Elaboração" }, { k: "review", fb: "Revisão" }, { k: "approval", fb: "Aprovação" }, { k: "protocol", fb: "Protocolo" }],
        nodes: [
          ["s", "start", "author", "start", "Demanda recebida"],
          ["t1", "task", "author", "draft", "Redigir minuta do documento", 2],
          ["t2", "task", "review", "review", "Revisar conteúdo e forma", 1],
          ["g1", "xor", "review", "ok", "Ajustes necessários?"],
          ["t3", "task", "approval", "sign", "Aprovar e assinar", 1],
          ["g2", "xor", "approval", "approved", "Aprovado?"],
          ["t4", "task", "protocol", "send", "Protocolar e enviar ofício", 1],
          ["m1", "timer", "protocol", "wait", "Aguardar resposta (prazo)", 5],
          ["e", "end", "protocol", "end", "Documento tramitado"]
        ],
        edges: [["s", "t1"], ["t1", "t2"], ["t2", "g1"], ["g1", "t1", "yes", "Sim"], ["g1", "t3", "no", "Não"], ["t3", "g2"], ["g2", "t4", "yes", "Sim"], ["g2", "t1", "no", "Não"], ["t4", "m1"], ["m1", "e"]]
      }
    },
    {
      id: "tpl_operation", key: "operation", fb: "Planejamento de Operação / Exercício",
      graph: {
        lanes: [{ k: "command", fb: "Coordenação" }, { k: "planning", fb: "Planejamento" }, { k: "logistics", fb: "Logística" }, { k: "execution", fb: "Execução" }],
        nodes: [
          ["s", "start", "command", "start", "Diretriz recebida"],
          ["t1", "task", "command", "kickoff", "Reunião de abertura e escopo", 1],
          ["p1", "and", "planning", "split", ""],
          ["t2", "task", "planning", "plan", "Elaborar plano e cronograma", 5],
          ["t3", "task", "logistics", "log", "Levantar recursos e logística", 4],
          ["p2", "and", "planning", "join", ""],
          ["t4", "task", "command", "approve", "Aprovar plano", 1],
          ["t5", "task", "execution", "exec", "Executar operação/exercício", 3],
          ["t6", "task", "planning", "aar", "Relatório pós-ação (lições aprendidas)", 2],
          ["e", "end", "command", "end", "Operação concluída"]
        ],
        edges: [["s", "t1"], ["t1", "p1"], ["p1", "t2"], ["p1", "t3"], ["t2", "p2"], ["t3", "p2"], ["p2", "t4"], ["t4", "t5"], ["t5", "t6"], ["t6", "e"]]
      }
    },
    {
      id: "tpl_procurement", key: "procurement", fb: "Processo de Aquisição / Contratação",
      graph: {
        lanes: [{ k: "requester", fb: "Requisitante" }, { k: "purchasing", fb: "Compras" }, { k: "legal", fb: "Jurídico" }, { k: "finance", fb: "Financeiro" }],
        nodes: [
          ["s", "start", "requester", "start", "Necessidade identificada"],
          ["t1", "task", "requester", "tor", "Elaborar Termo de Referência", 3],
          ["t2", "task", "purchasing", "quote", "Pesquisa de preços / cotações", 5],
          ["t3", "task", "legal", "legal", "Análise jurídica", 3],
          ["g1", "xor", "legal", "ok", "Parecer favorável?"],
          ["t4", "task", "purchasing", "contract", "Contratar / emitir empenho", 2],
          ["t5", "task", "requester", "receive", "Receber e atestar", 1],
          ["t6", "task", "finance", "pay", "Liquidar e pagar", 2],
          ["e", "end", "finance", "end", "Aquisição concluída"]
        ],
        edges: [["s", "t1"], ["t1", "t2"], ["t2", "t3"], ["t3", "g1"], ["g1", "t4", "yes", "Sim"], ["g1", "t1", "no", "Não"], ["t4", "t5"], ["t5", "t6"], ["t6", "e"]]
      }
    }
  ];

  function builtinTemplates(tr) {
    const T = typeof tr === "function" ? tr : ((k, fb) => fb);
    return TEMPLATE_DEFS.map(def => ({ id: def.id, builtin: true, name: T(`bizagi.tpl.${def.key}.name`, def.fb), steps: def.graph.nodes.filter(n => n[1] === "task").length }));
  }

  function diagramFromTemplate(tplOrId, opts = {}) {
    const T = typeof opts.tr === "function" ? opts.tr : ((k, fb) => fb);
    if (tplOrId && typeof tplOrId === "object" && tplOrId.diagram) {
      const d = sanitizeDiagram(clone(tplOrId.diagram));
      // novos ids para não colidir com o original
      const map = new Map();
      d.id = uid("bz");
      d.lanes.forEach(l => { const nid = uid("l"); map.set(l.id, nid); l.id = nid; });
      d.nodes.forEach(n => { const nid = uid("n"); map.set(n.id, nid); n.id = nid; n.laneId = map.get(n.laneId) || d.lanes[0].id; n.done = false; delete n.subtaskId; delete n.cardId; });
      d.edges.forEach(e => { e.id = uid("e"); e.from = map.get(e.from); e.to = map.get(e.to); });
      d.cardId = ""; d.cardIds = []; d.source = "template"; d.templateId = tplOrId.id || "";
      d.createdAt = d.updatedAt = new Date().toISOString();
      return d;
    }
    const def = TEMPLATE_DEFS.find(x => x.id === tplOrId) || TEMPLATE_DEFS[0];
    const k = def.key;
    const graph = {
      title: T(`bizagi.tpl.${k}.name`, def.fb),
      lanes: def.graph.lanes.map(l => ({ name: T(`bizagi.tpl.${k}.lane.${l.k}`, l.fb) })),
      nodes: def.graph.nodes.map(n => ({ id: n[0], type: n[1], lane: T(`bizagi.tpl.${k}.lane.${n[2]}`, def.graph.lanes.find(l => l.k === n[2]).fb), label: n[4] ? T(`bizagi.tpl.${k}.node.${n[3]}`, n[4]) : "", duration: n[5] || 0 })),
      edges: def.graph.edges.map(e => ({ from: e[0], to: e[1], label: e[2] ? T(`bizagi.edge.${e[2]}`, e[3]) : "" }))
    };
    const d = fromGraph(graph, { tr: T, source: "template" });
    d.templateId = def.id;
    return d;
  }

  /* ---------- estilo efetivo (padrão + usuário) ---------- */
  /** Chave da paleta usada por um elemento (para sobrescrever cores por fluxo). */
  function paletteKeyOf(kind, item, laneIdx) {
    if (kind === "pool") return "pool";
    if (kind === "lane") return (laneIdx || 0) % 2 ? "laneB" : "laneA";
    if (kind === "edge") return "edge";
    return PALETTES.light[item?.type] ? item.type : "task";
  }
  function effectiveStyle(d, kind, item, theme, laneIdx) {
    const P = PALETTES[theme === "dark" ? "dark" : "light"];
    const key = paletteKeyOf(kind, item, laneIdx);
    const base = Object.assign({}, P[key], (d && d.palette && d.palette[key]) || {});
    const st = Object.assign({ width: kind === "edge" ? 1.6 : (item?.type === "end" ? 3.2 : 1.75), dash: "solid" }, base, sanitizeStyle(item?.style));
    if (kind === "edge" && !st.text) st.text = st.stroke;
    return st;
  }

  return {
    VERSION, POOL_HDR, LANE_HDR, LANE_MIN, LANE_DEFAULT, COL, ROW, FLOW_START, LIMITS,
    NODE_TYPES, TYPE_LIST, PALETTES, SWATCHES, FONT_FAMILIES, PALETTE_KEYS,
    sanitizePalette, sanitizeSimSettings, paletteKeyOf,
    uid, clone, isFlowNode, sanitizeStyle, nodeSize,
    createNode, createLane, createEdge, createDiagram,
    laneStarts, laneIndex, laneAt, flowExtent, contentOffset, logicalCenter, toScreen, fromScreen, screenBox, canvasSize,
    routeEdge, roundedPath, labelPoint,
    adjacency, backEdges, ranks, flowOrder, tasksInOrder, countSteps,
    autoLayout, removeNode, shiftFrom, addConnected, appendInSequence,
    cardAssigneeNames, laneForAssignee,
    diagramFromCard, diagramFromCards, syncDiagramToCard, syncCardToDiagram, isDetached,
    simStart, simStep, simSummary,
    materializePlan, addDaysIso,
    mapType, fromGraph, sanitizeDiagram,
    TEMPLATE_DEFS, builtinTemplates, diagramFromTemplate,
    effectiveStyle
  };
});
