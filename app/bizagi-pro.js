/* ==========================================================================
   Ziza — Bizagi Pro (Modo Profissional).
   Estúdio de fluxogramas BPMN/Bizagi: tela de diagramas do projeto, editor
   SVG (paleta, Quick-Connect, guias magnéticas, zoom/pan, mini-mapa,
   inspetor de cores), simulação passo a passo, materialização no Gantt,
   templates, exportação PNG/PDF e criação com IA multi-fonte.
   Sincroniza com o Checklist do cartão vinculado (MyPlanBizagiCore).
   Carregado sob demanda: MyPlanUtils.loadLazyModule("bizagi").
   Menus, popovers e seletores vão para #myplan-portal-root (position: fixed).
   ========================================================================== */
(function (root) {
  "use strict";

  const K = () => root.MyPlanBizagiCore;
  const C = () => root.MyPlanHubCore || {};
  const T = (key, fb, vars) => (root.MyPlanI18n ? root.MyPlanI18n.t(key, vars || null, fb) : String(fb).replace(/\{(\w+)\}/g, (_, k) => (vars && vars[k] != null ? vars[k] : `{${k}}`)));
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = m => C().toast?.(m);
  const FONT = "Outfit, 'Segoe UI', Roboto, Arial, sans-serif";
  const MARGIN = 24;

  /* ---------- ícones SVG outline (stroke 1.75) ---------- */
  const IP = {
    send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
    workflow: '<circle cx="6" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><path d="M6 9v3a3 3 0 0 0 3 3h6"/><path d="M18 9V6"/><circle cx="18" cy="6" r="0.5"/>',
    plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>',
    card: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10"/><path d="M7 13h6"/>',
    cards: '<rect x="2" y="7" width="14" height="13" rx="2"/><path d="M6 4h12a2 2 0 0 1 2 2v11"/><path d="M6 12h6"/>',
    layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
    back: '<path d="m15 18-6-6 6-6"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
    redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/>',
    zoomIn: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/><path d="M11 8v6"/><path d="M8 11h6"/>',
    zoomOut: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/><path d="M8 11h6"/>',
    fit: '<path d="M3 8V5a2 2 0 0 1 2-2h3"/><path d="M16 3h3a2 2 0 0 1 2 2v3"/><path d="M21 16v3a2 2 0 0 1-2 2h-3"/><path d="M8 21H5a2 2 0 0 1-2-2v-3"/><rect x="8" y="8" width="8" height="8" rx="1"/>',
    align: '<rect x="3" y="4" width="6" height="5" rx="1"/><rect x="15" y="4" width="6" height="5" rx="1"/><rect x="9" y="15" width="6" height="5" rx="1"/><path d="M9 6.5h6"/><path d="M18 9v3H6V9"/><path d="M12 12v3"/>',
    rotate: '<rect x="3" y="10" width="11" height="11" rx="2"/><path d="M10 3h3a8 8 0 0 1 8 8v1"/><path d="m18 9 3 3 3-3"/>',
    play: '<polygon points="6 4 20 12 6 20 6 4"/>',
    pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
    stepFwd: '<polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/>',
    restart: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    gantt: '<path d="M3 3v18h18"/><rect x="7" y="6" width="8" height="3" rx="1"/><rect x="10" y="11" width="9" height="3" rx="1"/><rect x="6" y="16" width="6" height="3" rx="1"/>',
    sparkles: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>',
    bookmark: '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    expand: '<path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/>',
    shrink: '<path d="M4 14h6v6"/><path d="M20 10h-6V4"/><path d="M14 10l7-7"/><path d="M3 21l7-7"/>',
    trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
    text: '<path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    up: '<path d="m18 15-6-6-6 6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    palette: '<circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.9 0 1.6-.7 1.6-1.7 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.7-1.7 1.7-1.7h2c3 0 5.5-2.5 5.5-5.5C22 6 17.5 2 12 2z"/>',
    map: '<rect x="3" y="3" width="18" height="18" rx="2"/><rect x="13" y="13" width="6" height="6" rx="1"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 20c0-3.8 3.6-6 8-6s8 2.2 8 6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    open: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
    sync: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/><path d="M3 21v-5h5"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    lane: '<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M3 12h18"/><path d="M7 4v16"/>',
    panelRight: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M15 3v18"/>',
    next: '<path d="m9 18 6-6-6-6"/>',
    prev: '<path d="m15 18-6-6 6-6"/>',
    video: '<rect x="2" y="6" width="14" height="12" rx="2"/><path d="m22 8-6 4 6 4V8Z"/>',
    eyeOff: '<path d="M9.9 4.2A10 10 0 0 1 12 4c6.4 0 10 8 10 8a17 17 0 0 1-2.2 3.2"/><path d="M6.6 6.6A17 17 0 0 0 2 12s3.6 8 10 8a9.7 9.7 0 0 0 5.4-1.6"/><path d="m2 2 20 20"/>'
  };
  const ico = (n, s = 16) => `<svg class="mp-ico bz-ico" viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IP[n] || IP.workflow}</svg>`;

  /* Miniaturas BPMN da paleta (mesmo traço outline). */
  function shapeIcon(type, s = 26) {
    const a = `width="${s}" height="${s}" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"`;
    switch (type) {
      case "start": return `<svg ${a} stroke-width="1.5"><circle cx="14" cy="14" r="10"/></svg>`;
      case "intermediate": return `<svg ${a} stroke-width="1.4"><circle cx="14" cy="14" r="10"/><circle cx="14" cy="14" r="7.4"/></svg>`;
      case "timer": return `<svg ${a} stroke-width="1.4"><circle cx="14" cy="14" r="10"/><circle cx="14" cy="14" r="7.4"/><path d="M14 9.5V14l3 2"/></svg>`;
      case "message": return `<svg ${a} stroke-width="1.4"><circle cx="14" cy="14" r="10"/><circle cx="14" cy="14" r="7.4"/><rect x="9.5" y="11" width="9" height="6.5" rx="1"/><path d="m9.8 11.4 4.2 3.2 4.2-3.2"/></svg>`;
      case "end": return `<svg ${a} stroke-width="3"><circle cx="14" cy="14" r="9.5"/></svg>`;
      case "task": return `<svg ${a} stroke-width="1.6"><rect x="3" y="7" width="22" height="14" rx="3.5"/></svg>`;
      case "xor": return `<svg ${a} stroke-width="1.6"><path d="M14 3 25 14 14 25 3 14Z"/><path d="m10.5 10.5 7 7M17.5 10.5l-7 7"/></svg>`;
      case "and": return `<svg ${a} stroke-width="1.6"><path d="M14 3 25 14 14 25 3 14Z"/><path d="M14 8.5v11M8.5 14h11"/></svg>`;
      case "note": return `<svg ${a} stroke-width="1.6"><path d="M10 5H5v18h5"/><path d="M9 11h12M9 15h10M9 19h8"/></svg>`;
      case "doc": return `<svg ${a} stroke-width="1.6"><path d="M7 3h10l5 5v17H7Z"/><path d="M17 3v5h5"/></svg>`;
      case "lane": return `<svg ${a} stroke-width="1.6"><rect x="3" y="5" width="22" height="18" rx="1.5"/><path d="M3 14h22M8 5v18"/></svg>`;
      default: return "";
    }
  }

  /* ---------- estado do estúdio ---------- */
  const S = {
    host: null, mode: "home", diagramId: "",
    sel: null, zoom: 1, panX: 30, panY: 30, fitPending: true,
    hist: [], fut: [], fullscreen: false, sim: null, minimap: true,
    paletteOpen: false, inspectorOpen: true, saving: false, homeQuery: "",
    space: false, guides: [], drag: null, typeBar: null, lastTheme: "",
    inspCollapsed: (() => { try { return localStorage.getItem("myplan-bz-insp-collapsed") === "1"; } catch { return false; } })(),
    inspForce: false, simBarHidden: false, rec: null
  };

  /* ---------- acesso aos dados do projeto ---------- */
  function activeTrip() { return C().getActiveTrip?.() || null; }
  function ctxTrips() {
    const a = activeTrip();
    const out = [];
    if (a) out.push(a);
    else out.push({ id: "__local", __local: true, role: "owner", data: C().getState?.() || {} });
    (C().getSelectedTrips?.() || []).forEach(tr => { if (tr && !out.some(x => x.id === tr.id)) out.push(tr); });
    return out;
  }
  function dataOf(tr) {
    if (!tr) return {};
    if (tr.__local || tr === activeTrip() || (activeTrip() && tr.id === activeTrip().id)) return C().getState?.() || tr.data || {};
    if (!tr.data) tr.data = {};
    return tr.data;
  }
  function diagramsOf(tr) {
    const d = dataOf(tr);
    if (!Array.isArray(d.bizagi)) d.bizagi = [];
    return d.bizagi;
  }
  function findDiagram(id) {
    for (const tr of ctxTrips()) {
      const d = diagramsOf(tr).find(x => x && x.id === id);
      if (d) return { tr, d };
    }
    return null;
  }
  const cur = () => (S.diagramId ? findDiagram(S.diagramId) : null);
  function findCard(cardId) {
    if (!cardId) return null;
    for (const tr of ctxTrips()) {
      const data = dataOf(tr);
      const card = (data.activities || []).find(a => a && String(a.id) === String(cardId));
      if (card) return { tr, data, card };
    }
    return null;
  }
  function allCards() {
    const out = [];
    ctxTrips().forEach(tr => (dataOf(tr).activities || []).forEach(a => { if (a && !a.archived) out.push({ tr, card: a }); }));
    return out;
  }
  const isViewer = tr => Boolean(tr && tr.role === "viewer");
  function saveTrip(tr, msg) {
    if (!tr || tr.__local || (activeTrip() && tr.id === activeTrip().id)) return C().save?.(msg || null);
    return C().saveTripRecord?.(tr, msg || null);
  }
  function userName() {
    const u = root.FeriasApi?.getUser?.();
    return String(u?.nickname || u?.name || u?.email || "").trim();
  }
  function resolveName(nm) {
    const R = root.MyPlanIdentityResolver;
    const ctx = C().identityContext?.();
    try { return (R && ctx) ? (R.resolveDisplayName(nm, ctx) || nm) : nm; } catch { return nm; }
  }
  const theme = () => (document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark");
  const tr = (k, fb) => T(k, fb);
  const isMobile = () => root.matchMedia?.("(max-width: 768px)").matches;
  const fmtDate = iso => (iso ? (C().fmtDate ? C().fmtDate(iso) : iso) : "");
  const isDoneCard = (card, data) => (C().isCardDone ? C().isCardDone(card, data) : Boolean(card?.completed));
  const uidFn = () => (C().uid ? C().uid() : K().uid("st"));

  function nodeIdsOfOthers(exceptId) {
    const set = new Set();
    ctxTrips().forEach(tr => diagramsOf(tr).forEach(d => { if (d.id !== exceptId) (d.nodes || []).forEach(n => set.add(n.id)); }));
    return set;
  }
  function stepsLabel(n) { return T("bizagi.steps", "{n} etapas", { n }); }

  /* ---------- sincronização com o cartão ---------- */
  /** Checklist → Bizagi (ao abrir/voltar ao editor). Salva em silêncio se algo mudou. */
  function pullFromCard(hit) {
    if (!hit || !hit.d.cardId || isViewer(hit.tr)) return false;
    const c = findCard(hit.d.cardId);
    if (!c) return false;
    const r = K().syncCardToDiagram(hit.d, c.card, { knownNodeIds: nodeIdsOfOthers(hit.d.id) });
    if (!r.changed && !r.cardChanged) return false;
    if (r.cardChanged) K().syncDiagramToCard(hit.d, c.card, { uid: uidFn });
    S.saving = true;
    try {
      if (c.tr.id !== hit.tr.id) saveTrip(c.tr, null);
      saveTrip(hit.tr, null);
    } finally { S.saving = false; }
    return true;
  }

  /** Bizagi → Checklist + salvamento. prevTaskIds: tarefas antes da mudança (remoções). */
  function persist(hit, opts = {}) {
    if (!hit) return;
    const d = hit.d;
    d.updatedAt = new Date().toISOString();
    d.updatedBy = userName();
    let msg = opts.msg || null;
    let cardTrip = null;
    if (d.cardId) {
      const c = findCard(d.cardId);
      if (c && !isViewer(c.tr)) {
        let removed = 0;
        if (opts.prevTaskIds) {
          const now = new Set(d.nodes.filter(n => n.type === "task").map(n => n.id));
          const gone = [...opts.prevTaskIds].filter(id => !now.has(id));
          if (gone.length && Array.isArray(c.card.subtasks)) {
            const before = c.card.subtasks.length;
            c.card.subtasks = c.card.subtasks.filter(s => !(s && gone.includes(s.bizagiNodeId)));
            removed = before - c.card.subtasks.length;
          }
        }
        if (c.card.bizagiFlowId === d.id && d.title && c.card.name !== d.title) { c.card.name = d.title; if (c.tr.id !== hit.tr.id) cardTrip = c.tr; }
        const r = K().syncDiagramToCard(d, c.card, { uid: uidFn });
        if (r.added && !msg) msg = T("bizagi.sync.added", "{n} tarefa(s) adicionada(s) ao Checklist do cartão", { n: r.added });
        if ((r.changed || removed) && c.tr.id !== hit.tr.id) cardTrip = c.tr;
      }
    }
    S.saving = true;
    try {
      if (cardTrip) saveTrip(cardTrip, null);
      saveTrip(hit.tr, msg);
    } finally { S.saving = false; }
  }

  const taskIds = d => new Set((d.nodes || []).filter(n => n.type === "task").map(n => n.id));
  function snapshot(d) { return JSON.stringify({ lanes: d.lanes, nodes: d.nodes, edges: d.edges, pool: d.pool, orientation: d.orientation, hideDates: Boolean(d.hideDates), title: d.title, subtitle: d.subtitle, status: d.status, fontScale: d.fontScale || 1, font: d.font || "", palette: d.palette || {}, sim: d.sim || null }); }
  function restore(d, snap) {
    const o = JSON.parse(snap);
    Object.assign(d, o);
    if (!o.sim) delete d.sim;
  }
  /** Aplica uma mudança com Desfazer/Refazer, sincronização e salvamento. */
  function commit(mutator, opts = {}) {
    const hit = cur();
    if (!hit) return null;
    if (isViewer(hit.tr)) { toast(T("bizagi.viewerOnly", "Projeto compartilhado somente para visualização.")); return null; }
    const before = opts.before || snapshot(hit.d);
    const prevTaskIds = opts.prevTaskIds || taskIds(hit.d);
    const out = mutator ? mutator(hit.d) : null;
    if (out === false) return null;
    S.hist.push(before);
    if (S.hist.length > 80) S.hist.shift();
    S.fut = [];
    persist(hit, { prevTaskIds, msg: opts.msg });
    paint();
    return out;
  }
  function undo() {
    const hit = cur();
    if (!hit || !S.hist.length || isViewer(hit.tr)) return;
    const prev = taskIds(hit.d);
    S.fut.push(snapshot(hit.d));
    restore(hit.d, S.hist.pop());
    S.sel = null;
    persist(hit, { prevTaskIds: prev });
    paint();
  }
  function redo() {
    const hit = cur();
    if (!hit || !S.fut.length || isViewer(hit.tr)) return;
    const prev = taskIds(hit.d);
    S.hist.push(snapshot(hit.d));
    restore(hit.d, S.fut.pop());
    S.sel = null;
    persist(hit, { prevTaskIds: prev });
    paint();
  }

  /* ---------- texto em SVG ---------- */
  function wrapLines(text, maxW, fs, maxLines) {
    const cw = fs * 0.56;
    const maxChars = Math.max(4, Math.floor(maxW / cw));
    const lines = [];
    String(text || "").replace(/\r/g, "").split("\n").forEach(par => {
      const words = par.split(/\s+/).filter(Boolean);
      if (!words.length) { lines.push(""); return; }
      let line = "";
      words.forEach(w => {
        while (w.length > maxChars) {
          if (line) { lines.push(line); line = ""; }
          lines.push(w.slice(0, maxChars - 1) + "-");
          w = w.slice(maxChars - 1);
        }
        const nx = line ? `${line} ${w}` : w;
        if (nx.length > maxChars) { lines.push(line); line = w; }
        else line = nx;
      });
      if (line) lines.push(line);
    });
    while (lines.length && !lines[lines.length - 1]) lines.pop();
    if (maxLines && lines.length > maxLines) {
      const cut = lines.slice(0, maxLines);
      cut[maxLines - 1] = cut[maxLines - 1].replace(/.{0,2}$/, "") + "…";
      return cut;
    }
    return lines;
  }
  function svgText(lines, x, y, fs, color, anchor = "middle", weight = 500, lh = 1.25, family = FONT) {
    if (!lines.length) return "";
    const step = fs * lh;
    return `<text x="${x}" y="${y}" font-family="${family}" font-size="${fs}" font-weight="${weight}" fill="${color}" text-anchor="${anchor}">${lines.map((l, i) => `<tspan x="${x}" dy="${i ? step : 0}">${esc(l)}</tspan>`).join("")}</text>`;
  }

  /* ---------- renderização SVG (editor, mini-mapa e exportação) ---------- */
  const markerId = color => `bzArr${String(color).replace(/[^0-9a-z]/gi, "")}`;
  function laneLabel(l) { return l.name || (l.assignee ? resolveName(l.assignee) : ""); }

  /** Medidas efetivas (tarefas crescem para caber o texto). */
  /** v121: fonte de um elemento — tamanho próprio, ou o tamanho-base × escala do fluxo; família e negrito. */
  function fontOf(d, item, base, weight) {
    const st = item && item.style ? item.style : {};
    const scale = Math.max(0.6, Math.min(2.5, Number(d && d.fontScale) || 1));
    const fs = Number(st.fontSize) > 0 ? Number(st.fontSize) : Math.round(base * scale * 10) / 10;
    const fams = K().FONT_FAMILIES || {};
    return { fs, fam: fams[st.font] || fams[d && d.font] || FONT, w: st.bold ? 800 : weight };
  }
  function layoutBoxes(d) {
    const map = new Map();
    d.nodes.forEach(n => {
      const b = K().screenBox(d, n);
      if (n.type === "task") {
        const f = fontOf(d, n, 12.5, 600);
        const lines = wrapLines(n.label, b.w - 18, f.fs, 8);
        const need = Math.max(b.h, lines.length * f.fs * 1.25 + 36);
        b.h = need; b.y = b.cy - need / 2; b.lines = lines;
      } else if (n.type === "note") {
        const f = fontOf(d, n, 12, 500);
        const lines = wrapLines(n.label, b.w - 18, f.fs, 10);
        const need = Math.max(b.h, lines.length * f.fs * 1.25 + 18);
        b.h = need; b.y = b.cy - need / 2; b.lines = lines;
      }
      map.set(n.id, b);
    });
    return map;
  }

  /**
   * Monta o SVG do diagrama.
   * o = { theme, interactive, sel, sim, guides, print:{pool,edgeLabels,badges,status,notes}, bg }
   */
  function buildSvg(d, o = {}) {
    const Kc = K();
    const th = o.theme || theme();
    const P = Object.assign({}, Kc.PALETTES[th]);
    if (d.palette && d.palette.sim && d.palette.sim.stroke) P.sim = d.palette.sim.stroke;
    const pr = Object.assign({ pool: true, edgeLabels: true, badges: true, status: true, notes: true }, o.print || {});
    const size = Kc.canvasSize(d);
    const V = d.orientation === "vertical";
    const { starts, total } = Kc.laneStarts(d);
    const L = Kc.contentOffset() + Kc.flowExtent(d);
    const M = o.margin != null ? o.margin : MARGIN;
    const W = size.w + M * 2, H = size.h + M * 2;
    const R = (lx, ly, lw, lh) => (V ? { x: ly, y: lx, w: lh, h: lw } : { x: lx, y: ly, w: lw, h: lh });
    const boxes = layoutBoxes(d);
    const hidden = new Set(pr.notes ? [] : d.nodes.filter(n => n.type === "note" || n.type === "doc").map(n => n.id));
    const simVisited = new Set(o.sim ? o.sim.visited : []);
    const simEdges = new Set(o.sim ? o.sim.edges : []);
    const simActive = new Set(o.sim ? o.sim.tokens.map(t => t.nodeId) : []);
    const sel = o.sel || null;
    const out = [];
    const markers = new Set();

    // piscina
    const ps = Kc.effectiveStyle(d, "pool", d.pool, th);
    // raias
    d.lanes.forEach((l, i) => {
      const ls = Kc.effectiveStyle(d, "lane", l, th, i);
      const sz = Math.max(Kc.LANE_MIN, Number(l.size) || Kc.LANE_DEFAULT);
      const body = R(Kc.POOL_HDR, starts[i], L - Kc.POOL_HDR, sz);
      const hdr = R(Kc.POOL_HDR, starts[i], Kc.LANE_HDR, sz);
      const isSel = sel && sel.kind === "lane" && sel.id === l.id;
      out.push(`<rect x="${body.x}" y="${body.y}" width="${body.w}" height="${body.h}" fill="${ls.fill}" stroke="${ls.stroke}" stroke-width="1"/>`);
      if (pr.pool) {
        const lt = laneLabel(l);
        const lf = fontOf(d, l, 12, 600);
        const lines = wrapLines(lt, sz - 16, lf.fs, 2);
        const cx = hdr.x + hdr.w / 2, cy = hdr.y + hdr.h / 2;
        const off = -(lines.length - 1) * lf.fs * 0.625 + lf.fs * 0.33;
        const tx = V ? svgText(lines, cx, cy + off, lf.fs, ls.text, "middle", lf.w, 1.25, lf.fam)
          : `<g transform="translate(${cx},${cy}) rotate(-90)">${svgText(lines, 0, off, lf.fs, ls.text, "middle", lf.w, 1.25, lf.fam)}</g>`;
        out.push(`<g class="bz-lane-hdr${isSel ? " sel" : ""}" ${o.interactive ? `data-lane-hdr="${esc(l.id)}"` : ""}><rect x="${hdr.x}" y="${hdr.y}" width="${hdr.w}" height="${hdr.h}" fill="${l.style?.fill ? ls.fill : P.laneHdr}" fill-opacity="${l.style?.fill ? 1 : 0.9}" stroke="${ls.stroke}" stroke-width="1"/>${tx}</g>`);
      } else {
        out.push(`<rect x="${hdr.x}" y="${hdr.y}" width="${hdr.w}" height="${hdr.h}" fill="${ls.fill}" stroke="${ls.stroke}" stroke-width="1"/>`);
      }
      if (isSel) out.push(`<rect x="${body.x + 1}" y="${body.y + 1}" width="${body.w - 2}" height="${body.h - 2}" fill="none" stroke="${P.select}" stroke-width="2" stroke-dasharray="6 4" pointer-events="none"/>`);
      if (o.interactive) {
        const rz = V ? { x: body.x + body.w - 4, y: body.y, w: 8, h: body.h } : { x: body.x, y: body.y + body.h - 4, w: body.w, h: 8 };
        out.push(`<rect class="bz-lane-resize ${V ? "v" : "h"}" data-resize-lane="${esc(l.id)}" x="${rz.x}" y="${rz.y}" width="${rz.w}" height="${rz.h}" fill="transparent"/>`);
      }
    });
    // cabeçalho da piscina
    const ph = R(0, 0, Kc.POOL_HDR, total);
    const poolSel = sel && sel.kind === "pool";
    {
      const pf = fontOf(d, d.pool, 14, 700);
      const lines = wrapLines(d.pool?.name || d.title || "", Math.max(60, total - 20), pf.fs, 2);
      const cx = ph.x + ph.w / 2, cy = ph.y + ph.h / 2;
      const off = -(lines.length - 1) * pf.fs * 0.6 + pf.fs * 0.36;
      const tx = !pr.pool ? "" : (V ? svgText(lines, cx, cy + off, pf.fs, ps.text, "middle", pf.w, 1.25, pf.fam)
        : `<g transform="translate(${cx},${cy}) rotate(-90)">${svgText(lines, 0, off, pf.fs, ps.text, "middle", pf.w, 1.25, pf.fam)}</g>`);
      out.push(`<g class="bz-pool-hdr${poolSel ? " sel" : ""}" ${o.interactive ? 'data-pool-hdr="1"' : ""}><rect x="${ph.x}" y="${ph.y}" width="${ph.w}" height="${ph.h}" fill="${ps.fill}" stroke="${ps.stroke}" stroke-width="1"/>${tx}</g>`);
      out.push(`<rect x="0" y="0" width="${size.w}" height="${size.h}" fill="none" stroke="${poolSel ? P.select : ps.stroke}" stroke-width="${poolSel ? 2.5 : 1.5}" pointer-events="none"/>`);
    }

    // conectores
    const edgeSvg = [];
    d.edges.forEach(e => {
      if (hidden.has(e.from) || hidden.has(e.to)) return;
      const a = boxes.get(e.from), b = boxes.get(e.to);
      if (!a || !b) return;
      const na = d.nodes.find(n => n.id === e.from), nb = d.nodes.find(n => n.id === e.to);
      const assoc = !Kc.isFlowNode(na) || !Kc.isFlowNode(nb);
      const pts = Kc.routeEdge(a, b, { vertical: V, bend: e.bend });
      const es = Kc.effectiveStyle(d, "edge", e, th);
      const isSel = sel && sel.kind === "edge" && sel.id === e.id;
      const simOn = simEdges.has(e.id);
      const color = isSel ? P.select : (simOn ? P.sim : es.stroke);
      const dash = assoc ? "2 4" : (es.dash === "dashed" ? "7 5" : es.dash === "dotted" ? "2 4" : "");
      if (!assoc) markers.add(color);
      const path = Kc.roundedPath(pts, 6);
      edgeSvg.push(`<g class="bz-edge${isSel ? " sel" : ""}" ${o.interactive ? `data-edge="${esc(e.id)}"` : ""}>`
        + (o.interactive ? `<path d="${path}" fill="none" stroke="transparent" stroke-width="14" class="bz-edge-hit"/>` : "")
        + `<path d="${path}" fill="none" stroke="${color}" stroke-width="${simOn ? Math.max(3, es.width + 1.2) : es.width}" ${dash ? `stroke-dasharray="${dash}"` : ""} ${assoc ? "" : `marker-end="url(#${markerId(color)})"`} stroke-linejoin="round"/>`);
      const lp = Kc.labelPoint(pts);
      if (e.label && pr.edgeLabels) {
        const ef = fontOf(d, e, 11.5, 600);
        const k = ef.fs / 11.5;
        const lines = wrapLines(e.label, 130 * k, ef.fs, 3);
        const wMax = Math.max(...lines.map(s => s.length)) * 6.6 * k + 12;
        const hh = lines.length * 14 * k + 6;
        const lx = lp.horizontal ? lp.x : lp.x + wMax / 2 + 4;
        const ly = lp.horizontal ? lp.y - hh / 2 - 4 : lp.y;
        edgeSvg.push(`<rect x="${lx - wMax / 2}" y="${ly - hh / 2}" width="${wMax}" height="${hh}" rx="5" fill="${o.bg || P.canvas}" fill-opacity="0.92" stroke="${es.stroke}" stroke-opacity="0.18"/>`);
        edgeSvg.push(svgText(lines, lx, ly - (lines.length - 1) * 7 * k + 4 * k, ef.fs, isSel ? P.select : es.text, "middle", ef.w, 1.2, ef.fam));
      }
      if (o.interactive && isSel && pts.length >= 4) {
        edgeSvg.push(`<circle class="bz-bend" data-bend="${esc(e.id)}" cx="${lp.x}" cy="${lp.y}" r="6" fill="#fff" stroke="${P.select}" stroke-width="2"/>`);
      }
      edgeSvg.push("</g>");
    });

    // nós
    const nodeSvg = [];
    const laneById = new Map(d.lanes.map(l => [l.id, l]));
    d.nodes.forEach(n => {
      if (hidden.has(n.id)) return;
      const b = boxes.get(n.id);
      const st = Kc.effectiveStyle(d, "node", n, th);
      const isSel = sel && sel.kind === "node" && sel.id === n.id;
      const dash = st.dash === "dashed" ? 'stroke-dasharray="7 5"' : st.dash === "dotted" ? 'stroke-dasharray="2 4"' : "";
      const g = [];
      const simCls = simActive.has(n.id) ? " sim-active" : (simVisited.has(n.id) ? " sim-visited" : "");
      if (simVisited.has(n.id) || simActive.has(n.id)) {
        const pad = 7;
        g.push(n.type === "task" || n.type === "note" || n.type === "doc"
          ? `<rect class="bz-sim-ring" x="${b.x - pad}" y="${b.y - pad}" width="${b.w + pad * 2}" height="${b.h + pad * 2}" rx="14" fill="none" stroke="${P.sim}" stroke-width="${simActive.has(n.id) ? 4 : 2.5}" stroke-opacity="${simActive.has(n.id) ? 1 : 0.55}"/>`
          : `<circle class="bz-sim-ring" cx="${b.cx}" cy="${b.cy}" r="${Math.max(b.w, b.h) / 2 + pad + 2}" fill="none" stroke="${P.sim}" stroke-width="${simActive.has(n.id) ? 4 : 2.5}" stroke-opacity="${simActive.has(n.id) ? 1 : 0.55}"/>`);
      }
      const kind = Kc.NODE_TYPES[n.type].kind;
      if (kind === "event") {
        const r = b.w / 2;
        const sw = n.type === "end" ? Math.max(3, st.width) : (n.type === "start" ? Math.min(st.width, 2) : st.width);
        g.push(`<circle cx="${b.cx}" cy="${b.cy}" r="${r}" fill="${st.fill}" stroke="${st.stroke}" stroke-width="${sw}" ${dash}/>`);
        if (n.type === "intermediate" || n.type === "timer" || n.type === "message") {
          g.push(`<circle cx="${b.cx}" cy="${b.cy}" r="${r - 4}" fill="none" stroke="${st.stroke}" stroke-width="1.4"/>`);
        }
        if (n.type === "timer") g.push(`<circle cx="${b.cx}" cy="${b.cy}" r="${r - 9}" fill="none" stroke="${st.stroke}" stroke-width="1.4"/><path d="M${b.cx} ${b.cy - 8}V${b.cy}l5 3" fill="none" stroke="${st.stroke}" stroke-width="1.6" stroke-linecap="round"/>`);
        if (n.type === "message") g.push(`<rect x="${b.cx - 8}" y="${b.cy - 5.5}" width="16" height="11" rx="1.5" fill="none" stroke="${st.stroke}" stroke-width="1.5"/><path d="M${b.cx - 7.5} ${b.cy - 4.8}l7.5 5.6 7.5-5.6" fill="none" stroke="${st.stroke}" stroke-width="1.5" stroke-linejoin="round"/>`);
        const nf = fontOf(d, n, 11.5, 600);
        const lines = wrapLines(n.label, Math.max(150, nf.fs * 13), nf.fs, 3);
        g.push(svgText(lines, b.cx, b.cy + r + nf.fs * 1.3, nf.fs, st.text, "middle", nf.w, 1.25, nf.fam));
      } else if (kind === "gateway") {
        const hw = b.w / 2, hh = b.h / 2;
        g.push(`<path d="M${b.cx} ${b.cy - hh}L${b.cx + hw} ${b.cy}L${b.cx} ${b.cy + hh}L${b.cx - hw} ${b.cy}Z" fill="${st.fill}" stroke="${st.stroke}" stroke-width="${st.width}" stroke-linejoin="round" ${dash}/>`);
        const k = 10;
        if (n.type === "xor") g.push(`<path d="M${b.cx - k} ${b.cy - k}l${k * 2} ${k * 2}M${b.cx + k} ${b.cy - k}l${-k * 2} ${k * 2}" stroke="${st.stroke}" stroke-width="3" stroke-linecap="round"/>`);
        else g.push(`<path d="M${b.cx} ${b.cy - k - 2}v${k * 2 + 4}M${b.cx - k - 2} ${b.cy}h${k * 2 + 4}" stroke="${st.stroke}" stroke-width="3" stroke-linecap="round"/>`);
        const nf = fontOf(d, n, 11.5, 600);
        const lines = wrapLines(n.label, Math.max(150, nf.fs * 13), nf.fs, 3);
        if (lines.length) g.push(svgText(lines, b.cx, b.cy - hh - 8 - (lines.length - 1) * nf.fs * 1.25, nf.fs, st.text, "middle", nf.w, 1.25, nf.fam));
      } else if (n.type === "task") {
        g.push(`<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="10" fill="${st.fill}" stroke="${st.stroke}" stroke-width="${st.width}" ${dash}/>`);
        g.push(`<g transform="translate(${b.x + 7},${b.y + 6}) scale(0.58)" fill="none" stroke="${st.stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${n.cardId ? IP.link : IP.user}</g>`);
        const lines = b.lines || [];
        const nf = fontOf(d, n, 12.5, 600);
        g.push(svgText(lines, b.cx, b.cy - (lines.length - 1) * nf.fs * 0.625 + nf.fs * 0.32, nf.fs, st.text, "middle", nf.w, 1.25, nf.fam));
        if (pr.status && n.done) {
          const lbl = T("bizagi.done", "Concluído");
          const w = lbl.length * 5.6 + 22;
          g.push(`<g><rect x="${b.x + b.w - w - 6}" y="${b.y - 9}" width="${w}" height="18" rx="9" fill="${P.done}"/><path d="M${b.x + b.w - w + 1} ${b.y}l3 3 5-6" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><text x="${b.x + b.w - w + 13}" y="${b.y + 4}" font-family="${FONT}" font-size="10" font-weight="700" fill="#fff">${esc(lbl)}</text></g>`);
        }
        if (pr.badges) {
          const bits = [];
          if (Number(n.duration) > 0) bits.push(T("bizagi.durShort", "{n}d", { n: Math.round(Number(n.duration) * 10) / 10 }));
          if (n.dueDate && !d.hideDates && pr.dates !== false) bits.push(fmtDate(n.dueDate));
          if (bits.length) {
            const txt = bits.join(" · ");
            const w = txt.length * 5.7 + 24;
            g.push(`<g><rect x="${b.x + b.w - w - 6}" y="${b.y + b.h - 20}" width="${w}" height="16" rx="8" fill="${st.stroke}" fill-opacity="0.12"/><g transform="translate(${b.x + b.w - w},${b.y + b.h - 18.5}) scale(0.5)" fill="none" stroke="${st.stroke}" stroke-width="2.4" stroke-linecap="round">${IP.clock}</g><text x="${b.x + b.w - w + 14}" y="${b.y + b.h - 8.5}" font-family="${FONT}" font-size="9.5" font-weight="600" fill="${st.text}">${esc(txt)}</text></g>`);
          }
          const lane = laneById.get(n.laneId);
          if (lane && lane.assignee) {
            const who = String(laneLabel(lane)).slice(0, 14);
            const w = who.length * 5.6 + 12;
            g.push(`<g><rect x="${b.x + 6}" y="${b.y + b.h - 20}" width="${w}" height="16" rx="8" fill="${st.stroke}" fill-opacity="0.1"/><text x="${b.x + 6 + w / 2}" y="${b.y + b.h - 8.5}" font-family="${FONT}" font-size="9.5" font-weight="700" fill="${st.stroke}" text-anchor="middle">${esc(who)}</text></g>`);
          }
        }
      } else if (n.type === "note") {
        g.push(`<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="${st.fill}" fill-opacity="0.85"/>`);
        g.push(`<path d="M${b.x + 14} ${b.y}H${b.x}V${b.y + b.h}H${b.x + 14}" fill="none" stroke="${st.stroke}" stroke-width="${st.width}" ${dash}/>`);
        const nf = fontOf(d, n, 12, 500);
        g.push(svgText(b.lines || [], b.x + 10, b.y + nf.fs * 1.5, nf.fs, st.text, "start", nf.w, 1.25, nf.fam));
      } else if (n.type === "doc") {
        const f = 11;
        g.push(`<path d="M${b.x} ${b.y}H${b.x + b.w - f}L${b.x + b.w} ${b.y + f}V${b.y + b.h}H${b.x}Z" fill="${st.fill}" stroke="${st.stroke}" stroke-width="${st.width}" stroke-linejoin="round" ${dash}/><path d="M${b.x + b.w - f} ${b.y}V${b.y + f}H${b.x + b.w}" fill="none" stroke="${st.stroke}" stroke-width="${st.width}"/>`);
        const nf = fontOf(d, n, 11.5, 600);
        const lines = wrapLines(n.label, Math.max(140, nf.fs * 12), nf.fs, 3);
        g.push(svgText(lines, b.cx, b.y + b.h + nf.fs * 1.3, nf.fs, st.text, "middle", nf.w, 1.25, nf.fam));
      }
      if (o.interactive && isSel) {
        const pad = 6;
        g.push(`<rect x="${b.x - pad}" y="${b.y - pad}" width="${b.w + pad * 2}" height="${b.h + pad * 2}" rx="12" fill="none" stroke="${P.select}" stroke-width="2" stroke-dasharray="6 4" pointer-events="none"/>`);
      }
      if (o.interactive && o.handles !== false) {
        const off = 20;
        [["right", b.x + b.w + off, b.cy], ["down", b.cx, b.y + b.h + off + (kind === "event" || n.type === "doc" ? 22 : 0)], ["left", b.x - off, b.cy], ["up", b.cx, b.y - off - (kind === "gateway" && n.label ? 22 : 0)]].forEach(([dir, x, y]) => {
          g.push(`<g class="bz-h" data-handle="${dir}" data-node-h="${esc(n.id)}" transform="translate(${x},${y})"><circle r="11" fill="${P.select}"/><path d="M-5 0h10M0 -5v10" stroke="#fff" stroke-width="2" stroke-linecap="round"/></g>`);
        });
      }
      nodeSvg.push(`<g class="bz-node${isSel ? " sel" : ""}${simCls}" ${o.interactive ? `data-node="${esc(n.id)}"` : ""} data-type="${n.type}">${g.join("")}</g>`);
    });

    const guides = (o.guides || []).map(gd => gd.axis === "x"
      ? `<line x1="${gd.v}" y1="-${M}" x2="${gd.v}" y2="${size.h + M}" stroke="#2563EB" stroke-width="1" stroke-dasharray="4 3" pointer-events="none"/>`
      : `<line x1="-${M}" y1="${gd.v}" x2="${size.w + M}" y2="${gd.v}" stroke="#2563EB" stroke-width="1" stroke-dasharray="4 3" pointer-events="none"/>`).join("");
    const temp = o.tempLine ? `<path d="M${o.tempLine.x1} ${o.tempLine.y1}L${o.tempLine.x2} ${o.tempLine.y2}" stroke="${P.select}" stroke-width="2" stroke-dasharray="6 4" fill="none" pointer-events="none"/>` : "";
    const defs = `<defs>${[...markers].map(c => `<marker id="${markerId(c)}" viewBox="0 0 10 10" refX="9.2" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0.8L10 5L0 9.2Z" fill="${c}"/></marker>`).join("")}</defs>`;
    const body = `<g transform="translate(${M},${M})">${out.join("")}${edgeSvg.join("")}${nodeSvg.join("")}${guides}${temp}</g>`;
    if (o.bodyOnly) return { defs, body, W, H };
    return `<svg xmlns="http://www.w3.org/2000/svg" class="bz-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${FONT}">${defs}${o.bg ? `<rect width="${W}" height="${H}" fill="${o.bg}"/>` : ""}${body}</svg>`;
  }

  /* ---------- diálogos (top layer) e popovers (camada de portais) ---------- */
  function openDialog({ title, icon = "workflow", body = "", footer = "", wide = false, cls = "" }) {
    const dlg = document.createElement("dialog");
    dlg.className = `bz-dialog${wide ? " wide" : ""} ${cls}`;
    dlg.innerHTML = `<div class="bz-dlg-head"><h3>${ico(icon, 18)}<span>${esc(title)}</span></h3><button type="button" class="icon-btn bz-dlg-x" data-dlg-close aria-label="${esc(T("bizagi.close", "Fechar"))}">${ico("x", 16)}</button></div>
      <div class="bz-dlg-body">${body}</div>${footer ? `<div class="bz-dlg-foot">${footer}</div>` : ""}`;
    document.body.appendChild(dlg);
    dlg.addEventListener("close", () => setTimeout(() => dlg.remove(), 0));
    dlg.addEventListener("click", e => {
      if (e.target === dlg) dlg.close();
      if (e.target.closest("[data-dlg-close]")) dlg.close();
    });
    dlg.showModal();
    return dlg;
  }
  function confirmDialog({ title, text, okLabel, danger = false, checkbox = null }) {
    return new Promise(resolve => {
      const dlg = openDialog({
        title, icon: danger ? "alert" : "workflow",
        body: `<p class="bz-dlg-text">${esc(text)}</p>${checkbox ? `<label class="bz-check"><input type="checkbox" data-cb ${checkbox.checked ? "checked" : ""}> <span>${esc(checkbox.label)}</span></label>` : ""}`,
        footer: `<button type="button" class="btn ghost" data-dlg-close>${esc(T("bizagi.cancel", "Cancelar"))}</button><button type="button" class="btn ${danger ? "danger" : "primary"}" data-ok>${esc(okLabel || T("bizagi.confirm", "Confirmar"))}</button>`
      });
      let done = false;
      dlg.querySelector("[data-ok]").onclick = () => { done = true; resolve({ ok: true, checked: Boolean(dlg.querySelector("[data-cb]")?.checked) }); dlg.close(); };
      dlg.addEventListener("close", () => { if (!done) resolve({ ok: false }); });
    });
  }
  function promptText(title, label, value = "") {
    return new Promise(resolve => {
      const dlg = openDialog({
        title, icon: "text",
        body: `<label class="bz-field"><span>${esc(label)}</span><input type="text" data-in maxlength="200" value="${esc(value)}"></label>`,
        footer: `<button type="button" class="btn ghost" data-dlg-close>${esc(T("bizagi.cancel", "Cancelar"))}</button><button type="button" class="btn primary" data-ok>${esc(T("bizagi.confirm", "Confirmar"))}</button>`
      });
      const inp = dlg.querySelector("[data-in]");
      let done = false;
      const ok = () => { done = true; resolve(inp.value.trim()); dlg.close(); };
      dlg.querySelector("[data-ok]").onclick = ok;
      inp.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); ok(); } };
      dlg.addEventListener("close", () => { if (!done) resolve(null); });
      setTimeout(() => { inp.focus(); inp.select(); }, 30);
    });
  }

  function portalRoot() { return root.MyPlanPortalLayer?.getRoot?.() || document.getElementById("myplan-portal-root") || document.body; }
  let openPop = null;
  function closePopover() {
    if (openPop) { openPop.remove(); openPop = null; }
    document.removeEventListener("pointerdown", popOutside, true);
  }
  function popOutside(e) {
    if (openPop && !openPop.contains(e.target) && !(openPop.__anchor && openPop.__anchor.contains?.(e.target))) closePopover();
  }
  /** Popover em position: fixed dentro de #myplan-portal-root (z-index ≥ 5000). */
  function popover(anchorRectOrEl, html, opts = {}) {
    closePopover();
    const el = document.createElement("div");
    el.className = `myplan-portal-item bz-pop ${opts.cls || ""}`;
    el.setAttribute("role", opts.role || "dialog");
    el.innerHTML = html;
    portalRoot().appendChild(el);
    const r = anchorRectOrEl && anchorRectOrEl.getBoundingClientRect ? anchorRectOrEl.getBoundingClientRect() : anchorRectOrEl;
    el.__anchor = anchorRectOrEl && anchorRectOrEl.getBoundingClientRect ? anchorRectOrEl : null;
    const vw = root.innerWidth, vh = root.innerHeight;
    const pw = el.offsetWidth, ph = el.offsetHeight;
    let left = (r ? r.left : vw / 2) + (opts.alignRight && r ? r.width - pw : 0);
    let top = r ? r.bottom + 6 : vh / 2 - ph / 2;
    if (top + ph > vh - 8 && r) top = Math.max(8, r.top - ph - 6);
    left = Math.max(8, Math.min(left, vw - pw - 8));
    top = Math.max(8, Math.min(top, vh - ph - 8));
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    openPop = el;
    setTimeout(() => document.addEventListener("pointerdown", popOutside, true), 0);
    return el;
  }

  /* ---------- tela inicial: diagramas do projeto ---------- */
  function listAll() {
    const out = [];
    ctxTrips().forEach(tr => diagramsOf(tr).forEach(d => { if (d && d.id) out.push({ tr, d }); }));
    return out.sort((a, b) => String(b.d.updatedAt || "").localeCompare(String(a.d.updatedAt || "")));
  }
  const STATUS = () => ({
    draft: T("bizagi.status.draft", "Rascunho"), review: T("bizagi.status.review", "Em revisão"),
    approved: T("bizagi.status.approved", "Aprovado"), active: T("bizagi.status.active", "Em execução"), done: T("bizagi.status.done", "Concluído")
  });
  function linkedLabel(d) {
    if (d.cardId) {
      const c = findCard(d.cardId);
      return { icon: "card", text: c ? c.card.name : T("bizagi.home.cardMissing", "Cartão não encontrado") };
    }
    if (d.cardIds && d.cardIds.length) return { icon: "cards", text: T("bizagi.home.nEvents", "{n} eventos do projeto", { n: d.cardIds.length }) };
    return { icon: "file", text: d.source === "ai" ? T("bizagi.home.fromAi", "Criado com IA") : d.source === "template" ? T("bizagi.home.fromTemplate", "A partir de template") : T("bizagi.home.fromBlank", "Criado do zero") };
  }
  function fmtStamp(iso) {
    const t = Date.parse(iso || "");
    if (!Number.isFinite(t)) return "";
    const lang = root.MyPlanI18n?.getLang?.() || "pt-BR";
    try { return new Date(t).toLocaleString(lang, { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }); } catch { return new Date(t).toISOString().slice(0, 16).replace("T", " "); }
  }

  function renderHome() {
    const host = S.host;
    const q = S.homeQuery.trim().toLowerCase();
    const items = listAll().filter(x => !q || `${x.d.title} ${x.d.pool?.name} ${linkedLabel(x.d).text}`.toLowerCase().includes(q));
    const st = STATUS();
    const viewer = isViewer(ctxTrips()[0]);
    const tpls = templatesList();
    host.innerHTML = `
      <div class="card bz-home">
        <div class="bz-home-head">
          <div>
            <h2>${ico("workflow", 20)} <span>${esc(T("bizagi.title", "Bizagi Pro"))}</span></h2>
            <p class="muted small">${esc(T("bizagi.home.subtitle", "Modele, simule e exporte fluxogramas BPMN sincronizados com o Checklist dos cartões."))}</p>
          </div>
          <button type="button" class="btn ai-pill" data-act="ai" ${viewer ? "disabled" : ""}>${ico("sparkles", 16)} <span>${esc(T("bizagi.ai.btn", "Criar / Enriquecer com IA"))}</span></button>
        </div>
        <div data-dsh-host></div>
        <div class="bz-create-row">
          <button type="button" class="bz-create" data-act="blank" ${viewer ? "disabled" : ""}><span class="bz-create-ico">${ico("plus", 22)}</span><span><b>${esc(T("bizagi.home.blank", "Criar do Zero"))}</b><small>${esc(T("bizagi.home.blankHint", "Piscina, raia, Início e a primeira Tarefa prontos para editar"))}</small></span></button>
          <button type="button" class="bz-create" data-act="blankCard" ${viewer ? "disabled" : ""}><span class="bz-create-ico">${ico("check", 22)}</span><span><b>${esc(T("bizagi.home.blankCard", "Fluxo + Cartão"))}</b><small>${esc(T("bizagi.home.blankCardHint", "Cria o fluxo já como um cartão: cada tarefa vira item do Checklist"))}</small></span></button>
          <button type="button" class="bz-create" data-act="card" ${viewer ? "disabled" : ""}><span class="bz-create-ico">${ico("card", 22)}</span><span><b>${esc(T("bizagi.home.fromCard", "Criar a partir de um Cartão"))}</b><small>${esc(T("bizagi.home.fromCardHint", "Importa checklist, responsáveis e contexto do cartão"))}</small></span></button>
          <button type="button" class="bz-create" data-act="cards" ${viewer ? "disabled" : ""}><span class="bz-create-ico">${ico("cards", 22)}</span><span><b>${esc(T("bizagi.home.fromCards", "Criar a partir de Múltiplos Eventos"))}</b><small>${esc(T("bizagi.home.fromCardsHint", "Macro-fluxo sequencial ordenado por data e dependência"))}</small></span></button>
        </div>
        <div class="bz-home-tools">
          <label class="bz-search">${ico("search", 15)}<input type="search" data-home-q value="${esc(S.homeQuery)}" placeholder="${esc(T("bizagi.home.search", "Buscar diagramas..."))}" aria-label="${esc(T("bizagi.home.search", "Buscar diagramas..."))}"></label>
          <span class="muted small">${esc(T("bizagi.home.count", "{n} diagrama(s)", { n: items.length }))}</span>
        </div>
        ${items.length ? `<div class="bz-list">${items.map(({ tr: trp, d }) => {
          const lk = linkedLabel(d);
          const steps = K().countSteps(d);
          const doneN = d.nodes.filter(n => n.type === "task" && n.done).length;
          return `<article class="bz-item" data-open="${esc(d.id)}" tabindex="0">
            <div class="bz-item-top"><span class="bz-thumb">${ico("workflow", 18)}</span><div class="bz-item-title"><b>${esc(d.title || d.pool?.name || T("bizagi.untitled", "Fluxo sem título"))}</b><span class="muted small">${ico(lk.icon, 13)} ${esc(lk.text)}</span></div><span class="bz-status s-${esc(d.status)}">${esc(st[d.status] || st.draft)}</span></div>
            <div class="bz-item-meta"><span>${ico("check", 13)} ${esc(stepsLabel(steps))}${steps ? ` · ${doneN}/${steps}` : ""}</span><span>${ico("clock", 13)} ${esc(fmtStamp(d.updatedAt))}</span>${trp.name && ctxTrips().length > 1 ? `<span>${ico("layers", 13)} ${esc(trp.name)}</span>` : ""}</div>
            <div class="bz-item-actions">
              <button type="button" class="btn primary small" data-open-btn="${esc(d.id)}">${ico("open", 14)} ${esc(T("bizagi.open", "Abrir"))}</button>
              <button type="button" class="btn ghost small" data-share="${esc(d.id)}" title="${esc(T("dshare.sendHint", "Enviar cópia para outra pessoa"))}" aria-label="${esc(T("dshare.sendHint", "Enviar cópia para outra pessoa"))}">${ico("send", 14)}</button>
              <button type="button" class="btn ghost small" data-dup="${esc(d.id)}" ${isViewer(trp) ? "disabled" : ""} title="${esc(T("bizagi.duplicate", "Duplicar"))}">${ico("copy", 14)}</button>
              <button type="button" class="btn ghost small" data-del="${esc(d.id)}" ${isViewer(trp) ? "disabled" : ""} title="${esc(T("bizagi.delete", "Excluir"))}">${ico("trash", 14)}</button>
            </div>
          </article>`;
        }).join("")}</div>` : `<div class="empty-state bz-empty">${ico("workflow", 30)}<p>${esc(q ? T("bizagi.home.noMatch", "Nenhum diagrama corresponde à busca.") : T("bizagi.home.empty", "Nenhum fluxo ainda. Crie do zero, a partir de um cartão, de vários eventos ou com IA."))}</p></div>`}
        <div class="bz-tpl-section">
          <h3>${ico("layers", 16)} <span>${esc(T("bizagi.tpl.title", "Biblioteca de Templates BPMN"))}</span></h3>
          <div class="bz-tpl-list">${tpls.map(tp => `<div class="bz-tpl" data-tpl="${esc(tp.id)}">
            <span class="bz-tpl-ico">${ico(tp.builtin ? "bookmark" : "layers", 16)}</span>
            <span class="bz-tpl-name"><b>${esc(tp.name)}</b><small class="muted">${esc(stepsLabel(tp.steps))}${tp.builtin ? ` · ${esc(T("bizagi.tpl.builtin", "Pronto"))}` : ""}</small></span>
            <button type="button" class="btn ghost small" data-use-tpl="${esc(tp.id)}" ${viewer ? "disabled" : ""}>${ico("plus", 14)} ${esc(T("bizagi.tpl.use", "Usar"))}</button>
            ${tp.builtin ? "" : `<button type="button" class="icon-btn" data-del-tpl="${esc(tp.id)}" ${viewer ? "disabled" : ""} title="${esc(T("bizagi.delete", "Excluir"))}" aria-label="${esc(T("bizagi.delete", "Excluir"))}">${ico("trash", 14)}</button>`}
          </div>`).join("")}</div>
        </div>
      </div>`;
    const qi = host.querySelector("[data-home-q]");
    qi.oninput = () => { S.homeQuery = qi.value; const pos = qi.selectionStart; renderHome(); const n = S.host.querySelector("[data-home-q]"); n.focus(); try { n.setSelectionRange(pos, pos); } catch {} };
    host.querySelector('[data-act="blank"]').onclick = createBlank;
    host.querySelector('[data-act="blankCard"]').onclick = () => createBlank({ asCard: true });
    host.querySelector('[data-act="card"]').onclick = pickCardDialog;
    host.querySelector('[data-act="cards"]').onclick = pickCardsDialog;
    host.querySelector('[data-act="ai"]').onclick = () => openAiDialog({ fromHome: true });
    host.querySelectorAll("[data-open]").forEach(el => {
      el.onclick = e => { if (e.target.closest("button")) return; openEditor(el.dataset.open); };
      el.onkeydown = e => { if (e.key === "Enter" && e.target === el) openEditor(el.dataset.open); };
    });
    host.querySelectorAll("[data-open-btn]").forEach(b => { b.onclick = () => openEditor(b.dataset.openBtn); });
    host.querySelectorAll("[data-dup]").forEach(b => { b.onclick = () => duplicateDiagram(b.dataset.dup); });
    host.querySelectorAll("[data-share]").forEach(b => {
      b.onclick = ev => {
        ev.stopPropagation();
        const hit = findDiagram(b.dataset.share);
        if (hit && root.MyPlanDiagramShare) root.MyPlanDiagramShare.send({ kind: "bizagi", item: JSON.parse(JSON.stringify(hit.d)) });
      };
    });
    if (root.MyPlanDiagramShare) {
      const tr0 = homeTrip();
      root.MyPlanDiagramShare.mountInbox(host.querySelector("[data-dsh-host]"), "bizagi", async raw => {
        const trp = homeTrip();
        if (!trp || isViewer(trp)) return;
        const copy = K().diagramFromTemplate({ id: "", diagram: K().sanitizeDiagram(raw) || raw }, { tr: trp });
        copy.title = raw.title || copy.title;
        diagramsOf(trp).push(copy);
        persist({ tr: trp, d: copy }, { msg: T("dshare.imported", "Cópia importada para este projeto!") });
        renderHome();
      }, { readOnly: !tr0 || isViewer(tr0) });
    }
    host.querySelectorAll("[data-del]").forEach(b => { b.onclick = () => deleteDiagram(b.dataset.del); });
    host.querySelectorAll("[data-use-tpl]").forEach(b => { b.onclick = () => createFromTemplate(b.dataset.useTpl); });
    host.querySelectorAll("[data-del-tpl]").forEach(b => { b.onclick = () => deleteTemplate(b.dataset.delTpl); });
  }

  /* ---------- criação ---------- */
  function homeTrip() { return ctxTrips()[0]; }
  function addDiagram(tr0, d, msg) {
    const list = diagramsOf(tr0);
    list.push(d);
    S.diagramId = d.id;
    S.hist = []; S.fut = []; S.sel = null; S.fitPending = true;
    persist({ tr: tr0, d }, { msg: msg || T("bizagi.created", "Fluxo Bizagi criado!") });
    openEditor(d.id);
  }
  function createBlank(opts = {}) {
    const tr0 = homeTrip();
    if (isViewer(tr0)) return toast(T("bizagi.viewerOnly", "Projeto compartilhado somente para visualização."));
    const d = K().createDiagram({
      title: T("bizagi.newTitle", "Novo fluxo"), poolName: T("bizagi.newTitle", "Novo fluxo"),
      laneName: T("bizagi.lane.default", "Raia 1"), startLabel: T("bizagi.node.start", "Início"),
      taskLabel: T("bizagi.node.firstTask", "Primeira tarefa"), author: userName()
    });
    if (opts.asCard) {
      const card = newFlowCard(tr0, d, { name: d.title });
      d.cardId = card.id;
      addDiagram(tr0, d, T("bizagi.home.blankCardDone", "Fluxo e cartão criados: as tarefas entram no Checklist do cartão."));
    } else addDiagram(tr0, d);
    setTimeout(() => { const t1 = cur()?.d.nodes.find(n => n.type === "task"); if (t1) { S.sel = { kind: "node", id: t1.id }; paint(); startInlineEdit("node", t1.id); } }, 60);
  }
  /** Cria (ou abre) o fluxo vinculado a um cartão, pré-preenchido. */
  function createFromCard(cardId, opts = {}) {
    const c = findCard(cardId);
    if (!c) { toast(T("bizagi.home.cardMissing", "Cartão não encontrado")); return null; }
    if (!opts.forceNew) {
      const existing = diagramsOf(c.tr).filter(d => d.cardId === String(cardId)).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))[0];
      if (existing) { openEditor(existing.id); return existing; }
    }
    if (isViewer(c.tr)) { toast(T("bizagi.viewerOnly", "Projeto compartilhado somente para visualização.")); return null; }
    const d = K().diagramFromCard(c.card, { resolveName, tr, author: userName() });
    addDiagram(c.tr, d, T("bizagi.createdFromCard", "Fluxo Bizagi criado a partir do cartão!"));
    return d;
  }
  function createFromCards(ids, title) {
    const found = ids.map(findCard).filter(Boolean);
    if (!found.length) return;
    const tr0 = found[0].tr;
    if (isViewer(tr0)) return toast(T("bizagi.viewerOnly", "Projeto compartilhado somente para visualização."));
    const d = K().diagramFromCards(found.map(f => f.card), { title, resolveName, tr, author: userName(), isDone: cd => isDoneCard(cd, found.find(f => f.card === cd)?.data) });
    addDiagram(tr0, d);
  }
  function createFromTemplate(id) {
    const tr0 = homeTrip();
    if (isViewer(tr0)) return toast(T("bizagi.viewerOnly", "Projeto compartilhado somente para visualização."));
    const saved = (dataOf(tr0).bizagiTemplates || []).find(x => x.id === id);
    const d = K().diagramFromTemplate(saved || id, { tr });
    d.updatedBy = userName();
    if (saved) d.title = d.pool.name = saved.name;
    addDiagram(tr0, d);
  }
  function duplicateDiagram(id) {
    const hit = findDiagram(id);
    if (!hit || isViewer(hit.tr)) return;
    const copy = K().diagramFromTemplate({ id: "", diagram: hit.d }, { tr });
    copy.title = `${hit.d.title || ""} (${T("bizagi.copySuffix", "cópia")})`;
    copy.source = hit.d.source;
    diagramsOf(hit.tr).push(copy);
    persist({ tr: hit.tr, d: copy }, { msg: T("bizagi.duplicated", "Fluxo duplicado!") });
    renderHome();
  }
  async function deleteDiagram(id) {
    const hit = findDiagram(id);
    if (!hit || isViewer(hit.tr)) return;
    const r = await confirmDialog({ title: T("bizagi.delete", "Excluir"), text: T("bizagi.deleteConfirm", "Excluir o fluxo \"{name}\"? O Checklist do cartão é mantido.", { name: hit.d.title || "" }), okLabel: T("bizagi.delete", "Excluir"), danger: true });
    if (!r.ok) return;
    const data = dataOf(hit.tr);
    data.bizagi = (data.bizagi || []).filter(x => x.id !== id);
    // desvincula itens do checklist (o vínculo 1:1 deixa de existir)
    if (hit.d.cardId) {
      const c = findCard(hit.d.cardId);
      const ids = new Set(hit.d.nodes.map(n => n.id));
      (c?.card.subtasks || []).forEach(s => { if (s && ids.has(s.bizagiNodeId)) delete s.bizagiNodeId; });
      if (c && c.tr.id !== hit.tr.id) saveTrip(c.tr, null);
    }
    S.saving = true;
    try { saveTrip(hit.tr, T("bizagi.deleted", "Fluxo excluído.")); } finally { S.saving = false; }
    if (S.diagramId === id) { S.diagramId = ""; S.mode = "home"; }
    renderHome();
  }

  /* Seletor pesquisável de cartões (1 ou vários) */
  function cardRowsHtml(list, multi) {
    return list.map(({ card }) => {
      const steps = (card.subtasks || []).filter(Boolean).length;
      const who = K().cardAssigneeNames(card).map(resolveName).join(", ");
      const dt = card.start ? `${fmtDate(card.start)}${card.end && card.end !== card.start ? ` → ${fmtDate(card.end)}` : ""}` : "";
      return `<label class="bz-pick-row" data-name="${esc(String(card.name || "").toLowerCase())} ${esc(who.toLowerCase())}">
        <input type="${multi ? "checkbox" : "radio"}" name="bzPick" value="${esc(card.id)}">
        <span class="bz-pick-main"><b>${esc(card.name || T("bizagi.untitled", "Fluxo sem título"))}</b>
        <small class="muted">${dt ? `${ico("calendar", 12)} ${esc(dt)} ` : ""}${who ? `${ico("user", 12)} ${esc(who)} ` : ""}${ico("check", 12)} ${esc(T("bizagi.pick.items", "{n} itens", { n: steps }))}</small></span>
      </label>`;
    }).join("");
  }
  function sortedCards() {
    return allCards().sort((a, b) => String(a.card.start || "9999").localeCompare(String(b.card.start || "9999")) || String(a.card.name || "").localeCompare(String(b.card.name || "")));
  }
  function bindPickFilter(dlg) {
    const q = dlg.querySelector("[data-pick-q]");
    q.oninput = () => {
      const v = q.value.trim().toLowerCase();
      dlg.querySelectorAll(".bz-pick-row").forEach(r => { r.hidden = Boolean(v) && !r.dataset.name.includes(v); });
    };
    setTimeout(() => q.focus(), 30);
  }
  function pickCardDialog() {
    const list = sortedCards();
    const dlg = openDialog({
      title: T("bizagi.home.fromCard", "Criar a partir de um Cartão"), icon: "card",
      body: `<label class="bz-search">${ico("search", 15)}<input type="search" data-pick-q placeholder="${esc(T("bizagi.pick.search", "Buscar cartão..."))}"></label>
        <div class="bz-pick-list">${list.length ? cardRowsHtml(list, false) : `<p class="muted">${esc(T("bizagi.pick.none", "Nenhum cartão neste projeto."))}</p>`}</div>`,
      footer: `<button type="button" class="btn ghost" data-dlg-close>${esc(T("bizagi.cancel", "Cancelar"))}</button><button type="button" class="btn primary" data-ok>${ico("workflow", 15)} ${esc(T("bizagi.pick.create", "Criar fluxo"))}</button>`
    });
    bindPickFilter(dlg);
    dlg.querySelector("[data-ok]").onclick = () => {
      const v = dlg.querySelector('input[name="bzPick"]:checked')?.value;
      if (!v) return toast(T("bizagi.pick.chooseOne", "Selecione um cartão."));
      dlg.close();
      createFromCard(v, { forceNew: true });
    };
    dlg.querySelector(".bz-pick-list").addEventListener("dblclick", e => {
      const r = e.target.closest(".bz-pick-row");
      if (r) { r.querySelector("input").checked = true; dlg.querySelector("[data-ok]").click(); }
    });
  }
  function pickCardsDialog() {
    const list = sortedCards();
    const dlg = openDialog({
      title: T("bizagi.home.fromCards", "Criar a partir de Múltiplos Eventos"), icon: "cards", wide: true,
      body: `<label class="bz-field"><span>${esc(T("bizagi.pick.flowTitle", "Título do macro-fluxo"))}</span><input type="text" data-title maxlength="200" value="${esc(T("bizagi.pick.macroDefault", "Macro-fluxo do projeto"))}"></label>
        <div class="bz-pick-tools"><label class="bz-search">${ico("search", 15)}<input type="search" data-pick-q placeholder="${esc(T("bizagi.pick.search", "Buscar cartão..."))}"></label>
        <button type="button" class="btn ghost small" data-all>${esc(T("bizagi.pick.selectVisible", "Marcar visíveis"))}</button><button type="button" class="btn ghost small" data-none>${esc(T("bizagi.pick.clear", "Limpar"))}</button></div>
        <p class="muted small">${esc(T("bizagi.pick.orderHint", "A sequência segue as dependências entre os cartões e, depois, a data de início."))}</p>
        <div class="bz-pick-list">${list.length ? cardRowsHtml(list, true) : `<p class="muted">${esc(T("bizagi.pick.none", "Nenhum cartão neste projeto."))}</p>`}</div>`,
      footer: `<span class="muted small" data-count></span><button type="button" class="btn ghost" data-dlg-close>${esc(T("bizagi.cancel", "Cancelar"))}</button><button type="button" class="btn primary" data-ok>${ico("workflow", 15)} ${esc(T("bizagi.pick.create", "Criar fluxo"))}</button>`
    });
    bindPickFilter(dlg);
    const count = () => { dlg.querySelector("[data-count]").textContent = T("bizagi.pick.selected", "{n} selecionado(s)", { n: dlg.querySelectorAll('input[name="bzPick"]:checked').length }); };
    dlg.querySelector(".bz-pick-list").addEventListener("change", count);
    dlg.querySelector("[data-all]").onclick = () => { dlg.querySelectorAll(".bz-pick-row:not([hidden]) input").forEach(i => { i.checked = true; }); count(); };
    dlg.querySelector("[data-none]").onclick = () => { dlg.querySelectorAll(".bz-pick-row input").forEach(i => { i.checked = false; }); count(); };
    count();
    dlg.querySelector("[data-ok]").onclick = () => {
      const ids = [...dlg.querySelectorAll('input[name="bzPick"]:checked')].map(i => i.value);
      if (ids.length < 2) return toast(T("bizagi.pick.chooseTwo", "Selecione pelo menos 2 cartões/eventos."));
      const title = dlg.querySelector("[data-title]").value.trim() || T("bizagi.pick.macroDefault", "Macro-fluxo do projeto");
      dlg.close();
      createFromCards(ids, title);
    };
  }

  /* ---------- templates ---------- */
  function templatesList() {
    const saved = (dataOf(homeTrip()).bizagiTemplates || []).filter(x => x && x.id && x.diagram).map(x => ({ id: x.id, name: x.name, steps: K().countSteps(x.diagram), builtin: false }));
    return [...K().builtinTemplates(tr), ...saved];
  }
  async function saveAsTemplate() {
    const hit = cur();
    if (!hit || isViewer(hit.tr)) return;
    const name = await promptText(T("bizagi.tpl.save", "Salvar como Template"), T("bizagi.tpl.name", "Nome do template"), hit.d.title || "");
    if (!name) return;
    const data = dataOf(hit.tr);
    if (!Array.isArray(data.bizagiTemplates)) data.bizagiTemplates = [];
    const copy = K().sanitizeDiagram(JSON.parse(JSON.stringify(hit.d)));
    copy.nodes.forEach(n => { n.done = false; delete n.subtaskId; delete n.cardId; });
    copy.cardId = ""; copy.cardIds = [];
    data.bizagiTemplates.push({ id: K().uid("tpl"), name: name.slice(0, 200), createdAt: new Date().toISOString(), createdBy: userName(), diagram: copy });
    S.saving = true;
    try { saveTrip(hit.tr, T("bizagi.tpl.saved", "Template salvo na biblioteca do projeto!")); } finally { S.saving = false; }
  }
  async function deleteTemplate(id) {
    const tr0 = homeTrip();
    const data = dataOf(tr0);
    const tp = (data.bizagiTemplates || []).find(x => x.id === id);
    if (!tp) return;
    const r = await confirmDialog({ title: T("bizagi.delete", "Excluir"), text: T("bizagi.tpl.deleteConfirm", "Excluir o template \"{name}\"?", { name: tp.name }), okLabel: T("bizagi.delete", "Excluir"), danger: true });
    if (!r.ok) return;
    data.bizagiTemplates = data.bizagiTemplates.filter(x => x.id !== id);
    S.saving = true;
    try { saveTrip(tr0, null); } finally { S.saving = false; }
    renderHome();
  }

  /* ---------- editor ---------- */
  const PALETTE_ITEMS = [
    { type: "lane", key: "bizagi.el.lane", fb: "Raia (Swimlane)" },
    { type: "start", key: "bizagi.el.start", fb: "Evento de Início" },
    { type: "intermediate", key: "bizagi.el.intermediate", fb: "Evento Intermediário" },
    { type: "timer", key: "bizagi.el.timer", fb: "Timer / Prazo" },
    { type: "message", key: "bizagi.el.message", fb: "Mensagem / Ofício" },
    { type: "end", key: "bizagi.el.end", fb: "Evento de Fim" },
    { type: "task", key: "bizagi.el.task", fb: "Tarefa / Atividade" },
    { type: "xor", key: "bizagi.el.xor", fb: "Gateway Exclusivo (Decisão)" },
    { type: "and", key: "bizagi.el.and", fb: "Gateway Paralelo" },
    { type: "note", key: "bizagi.el.note", fb: "Anotação" },
    { type: "doc", key: "bizagi.el.doc", fb: "Documento / Anexo" }
  ];
  const typeName = type => { const it = PALETTE_ITEMS.find(x => x.type === type); return it ? T(it.key, it.fb) : type; };

  function openEditor(id) {
    const hit = findDiagram(id);
    if (!hit) { S.mode = "home"; if (S.host) renderHome(); return; }
    if (S.diagramId !== id) { S.hist = []; S.fut = []; S.sel = null; S.fitPending = true; stopSim(); }
    S.diagramId = id;
    S.mode = "editor";
    const view = document.getElementById("view-pro-bizagi");
    if (view && !view.classList.contains("active") && C().switchProView) C().switchProView("pro-bizagi");
    S.host = document.getElementById("view-pro-bizagi") || S.host;
    pullFromCard(hit);
    renderEditor();
  }
  function backHome() {
    stopSim();
    closePopover();
    setFullscreen(false);
    S.mode = "home";
    S.diagramId = "";
    renderHome();
  }

  function tbBtn(act, icon, label, opts = {}) {
    return `<button type="button" class="bz-tb-btn${opts.primary ? " primary" : ""}${opts.cls ? ` ${opts.cls}` : ""}" data-tb="${act}" title="${esc(opts.title || label)}" aria-label="${esc(opts.title || label)}" ${opts.disabled ? "disabled" : ""}>${ico(icon, 16)}${opts.text === false ? "" : `<span class="bz-tb-lbl">${esc(label)}</span>`}</button>`;
  }
  function renderEditor() {
    const hit = cur();
    if (!hit || !S.host) return;
    const viewer = isViewer(hit.tr);
    let studio = S.host.querySelector(".bz-studio");
    if (!studio || studio.dataset.diagram !== hit.d.id) {
      S.host.innerHTML = `
      <div class="bz-studio" data-diagram="${esc(hit.d.id)}">
        <div class="bz-toolbar" role="toolbar" aria-label="${esc(T("bizagi.title", "Bizagi Pro"))}">
          <div class="bz-tb-group">
            ${tbBtn("back", "back", T("bizagi.tb.back", "Diagramas"))}
            <input class="bz-title-in" data-title-in maxlength="200" aria-label="${esc(T("bizagi.insp.title", "Título do fluxo"))}" ${viewer ? "readonly" : ""}>
            <span class="bz-link-chip" data-link-chip hidden></span>
          </div>
          <div class="bz-tb-group">
            ${tbBtn("palette", "grid", T("bizagi.tb.elements", "Elementos"), { cls: "bz-only-mobile" })}
            ${tbBtn("undo", "undo", T("bizagi.tb.undo", "Desfazer (Ctrl+Z)"), { text: false })}
            ${tbBtn("redo", "redo", T("bizagi.tb.redo", "Refazer (Ctrl+Y)"), { text: false })}
            <span class="bz-tb-sep"></span>
            ${tbBtn("zoomOut", "zoomOut", T("bizagi.tb.zoomOut", "Diminuir zoom"), { text: false })}
            <button type="button" class="bz-tb-btn bz-zoom-pct" data-tb="zoom100" title="${esc(T("bizagi.tb.zoom100", "Zoom 100%"))}">100%</button>
            ${tbBtn("zoomIn", "zoomIn", T("bizagi.tb.zoomIn", "Aumentar zoom"), { text: false })}
            ${tbBtn("fit", "fit", T("bizagi.tb.fit", "Ajustar à tela"), { text: false })}
            <span class="bz-tb-sep"></span>
            ${tbBtn("align", "align", T("bizagi.tb.align", "Auto-Alinhar Fluxo"), { disabled: viewer })}
            ${tbBtn("orient", "rotate", T("bizagi.tb.orient", "Horizontal / Vertical"), { text: false, disabled: viewer })}
            ${tbBtn("dates", "calendar", T("bizagi.tb.dates", "Mostrar / ocultar datas nas tarefas"), { text: false, disabled: viewer })}
            ${tbBtn("sim", "play", T("bizagi.tb.sim", "Simular"))}
          </div>
          <div class="bz-tb-group">
            ${tbBtn("ai", "sparkles", T("bizagi.tb.ai", "IA"), { cls: "ai", disabled: viewer, title: T("bizagi.ai.btn", "Criar / Enriquecer com IA") })}
            ${tbBtn("gantt", "gantt", T("bizagi.tb.gantt", "Gerar Cartões no Gantt"), { text: false, disabled: viewer })}
            ${tbBtn("tpl", "bookmark", T("bizagi.tpl.save", "Salvar como Template"), { text: false, disabled: viewer })}
            ${tbBtn("export", "download", T("bizagi.tb.export", "Baixar / Imprimir"), { primary: true })}
            ${tbBtn("panel", "panelRight", T("bizagi.tb.panel", "Recolher / mostrar painel lateral"), { text: false })}
            ${tbBtn("full", "expand", T("bizagi.tb.full", "Tela Cheia"), { text: false })}
          </div>
        </div>
        <div class="bz-body">
          <aside class="bz-palette" aria-label="${esc(T("bizagi.tb.elements", "Elementos"))}">
            <div class="bz-pal-head"><b>${esc(T("bizagi.tb.elements", "Elementos"))}</b><button type="button" class="icon-btn bz-only-mobile" data-pal-close aria-label="${esc(T("bizagi.close", "Fechar"))}">${ico("x", 15)}</button></div>
            <div class="bz-pal-list">${PALETTE_ITEMS.map(it => `<button type="button" class="bz-pal-item" draggable="${viewer ? "false" : "true"}" data-pal="${it.type}" title="${esc(T(it.key, it.fb))}" ${viewer ? "disabled" : ""}><span class="bz-pal-shape t-${it.type}">${shapeIcon(it.type, 26)}</span><span class="bz-pal-lbl">${esc(T(it.key, it.fb))}</span></button>`).join("")}</div>
            <p class="bz-pal-hint muted">${esc(T("bizagi.pal.hint", "Arraste para o canvas ou clique para inserir após o elemento selecionado."))}</p>
          </aside>
          <div class="bz-canvas-wrap">
            <div class="bz-viewport" tabindex="0" aria-label="${esc(T("bizagi.canvas", "Canvas do fluxo"))}">
              <div class="bz-world"><div class="bz-svg-host"></div><textarea class="bz-inline" hidden aria-label="${esc(T("bizagi.inlineEdit", "Editar texto"))}"></textarea></div>
            </div>
            <div class="bz-simbar" hidden></div>
            <div class="bz-minimap${S.minimap ? "" : " collapsed"}">
              <button type="button" class="bz-mm-toggle" data-mm-toggle title="${esc(T("bizagi.minimap", "Mini-mapa"))}" aria-label="${esc(T("bizagi.minimap", "Mini-mapa"))}">${ico("map", 14)}</button>
              <div class="bz-mm-body"></div>
            </div>
            <div class="bz-full-exit"><button type="button" class="btn small" data-tb="full">${ico("shrink", 15)} ${esc(T("bizagi.tb.exitFull", "Sair da Tela Cheia (Esc)"))}</button></div>
          </div>
          <aside class="bz-inspector" aria-label="${esc(T("bizagi.insp.title2", "Propriedades"))}"></aside>
        </div>
      </div>`;
      bindEditorEvents();
    }
    S.host.querySelector(".bz-studio")?.classList.toggle("insp-collapsed", Boolean(S.inspCollapsed));
    fitStudioHeight();
    const ti = S.host.querySelector("[data-title-in]");
    if (document.activeElement !== ti) ti.value = hit.d.title || "";
    paint();
    if (S.fitPending) { S.fitPending = false; requestAnimationFrame(() => fitView()); }
  }

  function paint(opts = {}) {
    if (S.mode !== "editor" || !S.host) return;
    const hit = cur();
    const hostEl = S.host.querySelector(".bz-svg-host");
    if (!hit || !hostEl) return;
    const viewer = isViewer(hit.tr);
    hostEl.innerHTML = buildSvg(hit.d, {
      theme: theme(), interactive: true, sel: S.sel, sim: S.sim ? S.sim.st : null,
      guides: S.guides, tempLine: S.tempLine, handles: !viewer && !S.sim
    });
    const studio = S.host.querySelector(".bz-studio");
    studio.dataset.orient = hit.d.orientation;
    studio.classList.toggle("is-viewer", viewer);
    studio.classList.toggle("is-sim", Boolean(S.sim));
    applyTransform();
    updateToolbar(hit);
    if (S.rec) S.rec.dirty = true;
    if (!opts.keepInspector) renderInspector();
    renderMinimap();
  }

  function applyTransform() {
    const vp = S.host?.querySelector(".bz-viewport");
    const world = S.host?.querySelector(".bz-world");
    if (!vp || !world) return;
    world.style.transform = `translate(${S.panX}px, ${S.panY}px) scale(${S.zoom})`;
    const g = 22 * S.zoom;
    vp.style.backgroundSize = `${g}px ${g}px`;
    vp.style.backgroundPosition = `${S.panX}px ${S.panY}px`;
    const pct = S.host.querySelector(".bz-zoom-pct");
    if (pct) pct.textContent = `${Math.round(S.zoom * 100)}%`;
    renderMinimapViewport();
  }
  function updateToolbar(hit) {
    const q = s => S.host.querySelector(s);
    const set = (act, dis) => { const b = q(`[data-tb="${act}"]`); if (b) b.disabled = dis; };
    const viewer = isViewer(hit.tr);
    set("undo", viewer || !S.hist.length);
    set("redo", viewer || !S.fut.length);
    const chip = q("[data-link-chip]");
    if (chip) {
      const c = hit.d.cardId ? findCard(hit.d.cardId) : null;
      chip.hidden = !c;
      if (c) chip.innerHTML = `<button type="button" class="bz-chip-btn" data-open-card="${esc(c.card.id)}" title="${esc(T("bizagi.openCard", "Abrir cartão vinculado"))}">${ico("sync", 13)}<span>${esc(T("bizagi.linkedTo", "Sincronizado com"))} <b>${esc(c.card.name || "")}</b></span></button>`;
    }
    const simBtn = q('[data-tb="sim"]');
    if (simBtn) simBtn.classList.toggle("on", Boolean(S.sim));
    const datesBtn = q('[data-tb="dates"]');
    if (datesBtn) { datesBtn.classList.toggle("on", !hit.d.hideDates); datesBtn.setAttribute("aria-pressed", hit.d.hideDates ? "false" : "true"); }
    const panelBtn = q('[data-tb="panel"]');
    if (panelBtn) { panelBtn.classList.toggle("on", !S.inspCollapsed); panelBtn.setAttribute("aria-pressed", S.inspCollapsed ? "false" : "true"); }
    const fullBtn = q('.bz-toolbar [data-tb="full"]');
    if (fullBtn) fullBtn.innerHTML = ico(S.fullscreen ? "shrink" : "expand", 16);
  }

  function viewportSize() {
    const vp = S.host?.querySelector(".bz-viewport");
    return vp ? { w: vp.clientWidth, h: vp.clientHeight } : { w: 800, h: 500 };
  }
  function fitView() {
    const hit = cur();
    if (!hit) return;
    const sz = K().canvasSize(hit.d);
    const W = sz.w + MARGIN * 2, H = sz.h + MARGIN * 2;
    const vp = viewportSize();
    if (!vp.w || !vp.h) return;
    S.zoom = Math.max(0.25, Math.min(1.2, Math.min((vp.w - 20) / W, (vp.h - 20) / H)));
    S.panX = Math.round((vp.w - W * S.zoom) / 2);
    S.panY = Math.round(Math.max(10, (vp.h - H * S.zoom) / 2));
    applyTransform();
  }
  function zoomAt(next, cx, cy) {
    const z = Math.max(0.25, Math.min(2, next));
    const vp = viewportSize();
    const px = cx == null ? vp.w / 2 : cx, py = cy == null ? vp.h / 2 : cy;
    S.panX = px - (px - S.panX) * (z / S.zoom);
    S.panY = py - (py - S.panY) * (z / S.zoom);
    S.zoom = z;
    applyTransform();
  }

  /* ---------- mini-mapa ---------- */
  function renderMinimap() {
    const hit = cur();
    const body = S.host?.querySelector(".bz-mm-body");
    if (!hit || !body || !S.minimap) return;
    const Kc = K();
    const sz = Kc.canvasSize(hit.d);
    const W = sz.w + MARGIN * 2, H = sz.h + MARGIN * 2;
    const P = Kc.PALETTES[theme()];
    const { starts } = Kc.laneStarts(hit.d);
    const V = hit.d.orientation === "vertical";
    const L = Kc.contentOffset() + Kc.flowExtent(hit.d);
    const lanes = hit.d.lanes.map((l, i) => {
      const s = Math.max(Kc.LANE_MIN, l.size);
      const r = V ? { x: starts[i], y: 0, w: s, h: L } : { x: 0, y: starts[i], w: L, h: s };
      return `<rect x="${r.x + MARGIN}" y="${r.y + MARGIN}" width="${r.w}" height="${r.h}" fill="${i % 2 ? P.laneB.fill : P.laneA.fill}" stroke="${P.laneA.stroke}" stroke-width="4"/>`;
    }).join("");
    const nodes = hit.d.nodes.map(n => {
      const b = Kc.screenBox(hit.d, n);
      const st = Kc.effectiveStyle(hit.d, "node", n, theme());
      return `<rect x="${b.x + MARGIN}" y="${b.y + MARGIN}" width="${b.w}" height="${b.h}" rx="8" fill="${st.stroke}"/>`;
    }).join("");
    body.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" data-mm>${lanes}${nodes}<rect class="bz-mm-view" fill="${P.select}" fill-opacity="0.12" stroke="${P.select}" stroke-width="${Math.max(3, W / 160)}"/></svg>`;
    renderMinimapViewport();
  }
  function renderMinimapViewport() {
    const rect = S.host?.querySelector(".bz-mm-view");
    if (!rect) return;
    const vp = viewportSize();
    rect.setAttribute("x", String(-S.panX / S.zoom));
    rect.setAttribute("y", String(-S.panY / S.zoom));
    rect.setAttribute("width", String(vp.w / S.zoom));
    rect.setAttribute("height", String(vp.h / S.zoom));
  }
  function minimapNavigate(e) {
    const svg = S.host.querySelector("[data-mm]");
    if (!svg) return;
    const vb = svg.viewBox.baseVal;
    const r = svg.getBoundingClientRect();
    const scale = Math.min(r.width / vb.width, r.height / vb.height);
    const offX = (r.width - vb.width * scale) / 2, offY = (r.height - vb.height * scale) / 2;
    const wx = (e.clientX - r.left - offX) / scale, wy = (e.clientY - r.top - offY) / scale;
    const vp = viewportSize();
    S.panX = vp.w / 2 - wx * S.zoom;
    S.panY = vp.h / 2 - wy * S.zoom;
    applyTransform();
  }

  /* ---------- inspetor contextual ---------- */
  function selected(hit) {
    if (!S.sel || !hit) return null;
    const d = hit.d;
    if (S.sel.kind === "node") return d.nodes.find(n => n.id === S.sel.id) || null;
    if (S.sel.kind === "edge") return d.edges.find(e => e.id === S.sel.id) || null;
    if (S.sel.kind === "lane") return d.lanes.find(l => l.id === S.sel.id) || null;
    if (S.sel.kind === "pool") return d.pool;
    return null;
  }
  function peopleOptions() {
    const set = new Map();
    allCards().forEach(({ card }) => K().cardAssigneeNames(card).forEach(nm => { if (!set.has(nm.toLowerCase())) set.set(nm.toLowerCase(), nm); }));
    return [...set.values()].sort((a, b) => a.localeCompare(b));
  }
  function colorRow(prop, label, value) {
    return `<div class="bz-color-row"><span>${esc(label)}</span><button type="button" class="bz-swatch-btn" data-color-for="${prop}" style="--c:${esc(value)}" aria-label="${esc(label)}: ${esc(value)}"><i></i><code>${esc(value)}</code></button></div>`;
  }
  function styleSection(hit, kind, item, laneIdx) {
    const st = K().effectiveStyle(hit.d, kind, item, theme(), laneIdx);
    const rows = [];
    if (kind !== "edge") rows.push(colorRow("fill", T("bizagi.style.fill", "Preenchimento"), st.fill));
    rows.push(colorRow("stroke", kind === "edge" ? T("bizagi.style.line", "Cor da linha") : T("bizagi.style.stroke", "Borda"), st.stroke));
    rows.push(colorRow("text", T("bizagi.style.text", "Texto"), st.text));
    const viewer = isViewer(hit.tr);
    const baseFs = kind === "pool" ? 14 : kind === "lane" ? 12 : kind === "edge" ? 11.5 : item.type === "task" ? 12.5 : item.type === "note" ? 12 : 11.5;
    const ff = fontOf(hit.d, item, baseFs, 600);
    const own = item.style || {};
    return `<section class="bz-insp-sec"><h4>${ico("palette", 14)} ${esc(T("bizagi.style.title", "Cores e Estilo"))}</h4>
      ${rows.join("")}
      <div class="bz-grid2">
        <label class="bz-field"><span>${esc(T("bizagi.style.fontSize", "Tamanho da fonte"))}</span><input type="number" min="6" max="48" step="0.5" data-style-fs value="${esc(own.fontSize || "")}" placeholder="${esc(T("bizagi.style.fontAuto", "{n} (auto)", { n: ff.fs }))}" ${viewer ? "disabled" : ""}></label>
        <label class="bz-field"><span>${esc(T("bizagi.style.font", "Fonte"))}</span><select data-style-font ${viewer ? "disabled" : ""}>${fontOptions(own.font || "", T("bizagi.font.inherit", "Igual ao fluxo"))}</select></label>
      </div>
      <label class="bz-check"><input type="checkbox" data-style-bold ${own.bold ? "checked" : ""} ${viewer ? "disabled" : ""}> <span>${esc(T("bizagi.style.bold", "Negrito"))}</span></label>
      <label class="bz-field inline"><span>${esc(T("bizagi.style.width", "Espessura"))}</span><input type="range" min="0.5" max="6" step="0.25" data-style-width value="${esc(st.width)}" ${viewer ? "disabled" : ""}><output>${esc(st.width)}</output></label>
      <label class="bz-field inline"><span>${esc(T("bizagi.style.dash", "Estilo da linha"))}</span><select data-style-dash ${viewer ? "disabled" : ""}>
        <option value="solid" ${st.dash === "solid" ? "selected" : ""}>${esc(T("bizagi.style.solid", "Sólida"))}</option>
        <option value="dashed" ${st.dash === "dashed" ? "selected" : ""}>${esc(T("bizagi.style.dashed", "Tracejada"))}</option>
        <option value="dotted" ${st.dash === "dotted" ? "selected" : ""}>${esc(T("bizagi.style.dotted", "Pontilhada"))}</option></select></label>
      <div class="bz-insp-btns">
        <button type="button" class="btn ghost small" data-style-all ${viewer ? "disabled" : ""}>${ico("layers", 14)} ${esc(T("bizagi.style.applyAll", "Aplicar estilo a todos deste tipo"))}</button>
        <button type="button" class="btn ghost small" data-style-reset ${viewer ? "disabled" : ""}>${ico("restart", 14)} ${esc(T("bizagi.style.reset", "Restaurar Padrão Profissional"))}</button>
      </div></section>`;
  }
  function cardContextSection(d) {
    const c = d.cardId ? findCard(d.cardId) : null;
    if (!c) return "";
    const a = c.card;
    const rel = [...new Set([...(Array.isArray(a.deps) ? a.deps.map(x => String(x?.id || x)) : []), ...(Array.isArray(a.relatedCardIds) ? a.relatedCardIds.map(String) : [])])]
      .map(id => findCard(id)).filter(Boolean);
    const who = K().cardAssigneeNames(a).map(resolveName);
    const subs = (a.subtasks || []).filter(Boolean);
    return `<section class="bz-insp-sec"><h4>${ico("card", 14)} ${esc(T("bizagi.insp.context", "Contexto do cartão"))}</h4>
      <div class="bz-ctx"><b>${esc(a.name || "")}</b>
        ${a.start ? `<span>${ico("calendar", 13)} ${esc(fmtDate(a.start))}${a.end && a.end !== a.start ? ` → ${esc(fmtDate(a.end))}` : ""}</span>` : ""}
        ${a.location ? `<span>${ico("pin", 13)} ${esc(a.location)}</span>` : ""}
        ${who.length ? `<span>${ico("user", 13)} ${esc(who.join(", "))}</span>` : ""}
        <span>${ico("check", 13)} ${esc(T("bizagi.insp.checklist", "Checklist: {d}/{n}", { d: subs.filter(s => s.done).length, n: subs.length }))}</span>
        ${rel.length ? `<div class="bz-rel"><small class="muted">${esc(T("bizagi.insp.related", "Dependências e relacionados"))}</small>${rel.map(r => `<button type="button" class="bz-chip-btn" data-open-card="${esc(r.card.id)}">${ico("link", 12)}<span>${esc(r.card.name || "")}</span></button>`).join("")}</div>` : ""}
        <button type="button" class="btn ghost small" data-open-card="${esc(a.id)}">${ico("open", 14)} ${esc(T("bizagi.openCard", "Abrir cartão vinculado"))}</button>
      </div></section>`;
  }
  function renderInspector() {
    const insp = S.host?.querySelector(".bz-inspector");
    const hit = cur();
    if (!insp || !hit) return;
    if (insp.contains(document.activeElement) && document.activeElement.matches("input[type=text],textarea,input[type=number],input[type=date]") && insp.dataset.selKey === selKey()) return;
    insp.dataset.selKey = selKey();
    const d = hit.d;
    const viewer = isViewer(hit.tr);
    const dis = viewer ? "disabled" : "";
    const it = selected(hit);
    const st = STATUS();
    let html = "";
    const head = (icon, title) => `<div class="bz-insp-head"><h3>${ico(icon, 16)} <span>${esc(title)}</span></h3><button type="button" class="icon-btn bz-only-desktop" data-insp-collapse title="${esc(T("bizagi.tb.panelHide", "Recolher painel"))}" aria-label="${esc(T("bizagi.tb.panelHide", "Recolher painel"))}">${ico("panelRight", 15)}</button><button type="button" class="icon-btn bz-only-mobile" data-insp-close aria-label="${esc(T("bizagi.close", "Fechar"))}">${ico("x", 15)}</button></div>`;
    if (!it) {
      const steps = K().countSteps(d);
      const doneN = d.nodes.filter(n => n.type === "task" && n.done).length;
      html = head("sliders", T("bizagi.insp.diagram", "Fluxo")) + `
        <section class="bz-insp-sec">
          <label class="bz-field"><span>${esc(T("bizagi.insp.title", "Título do fluxo"))}</span><input type="text" data-f="title" value="${esc(d.title)}" maxlength="200" ${dis}></label>
          <label class="bz-field"><span>${esc(T("bizagi.insp.subtitle", "Subtítulo / objetivo"))}</span><input type="text" data-f="subtitle" value="${esc(d.subtitle)}" maxlength="200" ${dis}></label>
          <label class="bz-field"><span>${esc(T("bizagi.insp.status", "Status"))}</span><select data-f="status" ${dis}>${Object.keys(st).map(k => `<option value="${k}" ${d.status === k ? "selected" : ""}>${esc(st[k])}</option>`).join("")}</select></label>
          <div class="bz-field"><span>${esc(T("bizagi.insp.orientation", "Orientação"))}</span><div class="bz-seg"><button type="button" data-orient-set="horizontal" class="${d.orientation !== "vertical" ? "on" : ""}" ${dis}>${esc(T("bizagi.insp.horizontal", "Horizontal"))}</button><button type="button" data-orient-set="vertical" class="${d.orientation === "vertical" ? "on" : ""}" ${dis}>${esc(T("bizagi.insp.vertical", "Vertical"))}</button></div></div>
          <div class="bz-stats"><span><b>${steps}</b> ${esc(T("bizagi.insp.tasks", "tarefas"))}</span><span><b>${doneN}</b> ${esc(T("bizagi.insp.doneCount", "concluídas"))}</span><span><b>${d.lanes.length}</b> ${esc(T("bizagi.insp.lanes", "raias"))}</span></div>
          <p class="muted small">${esc(T("bizagi.insp.updated", "Última edição: {when} {who}", { when: fmtStamp(d.updatedAt), who: d.updatedBy ? `· ${d.updatedBy}` : "" }))}</p>
          <button type="button" class="btn ghost small" data-reset-all ${dis}>${ico("restart", 14)} ${esc(T("bizagi.style.resetAll", "Restaurar Padrão Profissional em todo o fluxo"))}</button>
        </section>${appearanceSection(d, viewer)}${cardContextSection(d)}
        <section class="bz-insp-sec"><h4>${ico("info", 14)} ${esc(T("bizagi.insp.tips", "Atalhos"))}</h4><ul class="bz-tips">
          <li>${esc(T("bizagi.tip.handles", "Passe o mouse num bloco e clique em + para criar o próximo já conectado."))}</li>
          <li>${esc(T("bizagi.tip.dbl", "Duplo clique edita o texto (Enter confirma, Shift+Enter quebra linha)."))}</li>
          <li>${esc(T("bizagi.tip.pan", "Arraste o fundo ou segure Espaço para mover; Ctrl + roda para zoom."))}</li>
        </ul></section>`;
    } else if (S.sel.kind === "node") {
      const n = it;
      const flow = K().isFlowNode(n);
      const sameKind = K().TYPE_LIST.filter(tp => K().NODE_TYPES[tp].kind === K().NODE_TYPES[n.type].kind || (flow && K().isFlowNode({ type: tp })));
      html = head("workflow", typeName(n.type)) + `
        <section class="bz-insp-sec">
          <label class="bz-field"><span>${esc(T("bizagi.insp.label", "Texto"))}</span><textarea data-n="label" rows="3" maxlength="600" ${dis}>${esc(n.label)}</textarea></label>
          <label class="bz-field"><span>${esc(T("bizagi.insp.type", "Tipo"))}</span><select data-n="type" ${dis}>${sameKind.map(tp => `<option value="${tp}" ${n.type === tp ? "selected" : ""}>${esc(typeName(tp))}</option>`).join("")}</select></label>
          <label class="bz-field"><span>${esc(T("bizagi.insp.lane", "Raia / Responsável"))}</span><select data-n="laneId" ${dis}>${d.lanes.map(l => `<option value="${esc(l.id)}" ${n.laneId === l.id ? "selected" : ""}>${esc(laneLabel(l) || T("bizagi.lane.unnamed", "Raia sem nome"))}</option>`).join("")}</select></label>
          ${n.type === "task" ? `<label class="bz-check"><input type="checkbox" data-n="done" ${n.done ? "checked" : ""} ${dis}> <span>${esc(T("bizagi.done", "Concluído"))}</span></label>` : ""}
          ${flow ? `<div class="bz-grid2"><label class="bz-field"><span>${esc(T("bizagi.insp.duration", "Duração (dias)"))}</span><input type="number" min="0" max="3650" step="0.5" data-n="duration" value="${esc(n.duration || 0)}" ${dis}></label>
          <label class="bz-field"><span>${esc(T("bizagi.insp.due", "Prazo"))}</span><input type="date" data-n="dueDate" value="${esc(n.dueDate || "")}" ${dis}></label></div>` : ""}
          ${flow ? `<label class="bz-field"><span>${esc(T("bizagi.insp.simSec", "Tempo na simulação automática (segundos)"))}</span><input type="number" min="0" max="600" step="0.1" data-n="simSec" value="${esc(n.simSec || "")}" placeholder="${esc(T("bizagi.insp.simSecAuto", "Automático"))}" ${dis}></label>` : ""}
          ${n.subtaskId && d.cardId ? `<p class="bz-sync-note">${ico("sync", 13)} ${esc(T("bizagi.insp.synced", "Sincronizado com o item do Checklist do cartão."))}</p>` : ""}
          ${n.cardId && findCard(n.cardId) ? `<button type="button" class="btn ghost small" data-open-card="${esc(n.cardId)}">${ico("open", 14)} ${esc(T("bizagi.insp.openNodeCard", "Abrir cartão deste bloco"))}</button>` : ""}
          <div class="bz-insp-btns"><button type="button" class="btn ghost small" data-del-sel ${dis}>${ico("trash", 14)} ${esc(T("bizagi.delete", "Excluir"))}</button></div>
        </section>${styleSection(hit, "node", n)}`;
    } else if (S.sel.kind === "edge") {
      const e = it;
      const from = d.nodes.find(n => n.id === e.from), to = d.nodes.find(n => n.id === e.to);
      html = head("link", T("bizagi.insp.edge", "Conector")) + `
        <section class="bz-insp-sec">
          <p class="muted small">${esc(from?.label || typeName(from?.type))} → ${esc(to?.label || typeName(to?.type))}</p>
          <label class="bz-field"><span>${esc(T("bizagi.insp.edgeLabel", "Rótulo / condição"))}</span><input type="text" data-e="label" value="${esc(e.label)}" maxlength="160" placeholder="${esc(T("bizagi.insp.edgePh", "Ex.: Sim, Não, Prazo 5 dias"))}" ${dis}></label>
          <div class="bz-quick-labels">${["yes", "no"].map(k => `<button type="button" class="bz-chip-btn" data-quick-label="${esc(T(`bizagi.edge.${k}`, k === "yes" ? "Sim" : "Não"))}" ${dis}>${esc(T(`bizagi.edge.${k}`, k === "yes" ? "Sim" : "Não"))}</button>`).join("")}</div>
          <div class="bz-insp-btns"><button type="button" class="btn ghost small" data-reverse ${dis}>${ico("sync", 14)} ${esc(T("bizagi.insp.reverse", "Inverter sentido"))}</button><button type="button" class="btn ghost small" data-del-sel ${dis}>${ico("trash", 14)} ${esc(T("bizagi.delete", "Excluir"))}</button></div>
        </section>${styleSection(hit, "edge", e)}`;
    } else if (S.sel.kind === "lane") {
      const l = it;
      const idx = d.lanes.indexOf(l);
      const people = peopleOptions();
      html = head("lane", T("bizagi.insp.laneTitle", "Raia")) + `
        <section class="bz-insp-sec">
          <label class="bz-field"><span>${esc(T("bizagi.insp.laneName", "Nome da raia"))}</span><input type="text" data-l="name" value="${esc(l.name)}" maxlength="120" ${dis}></label>
          <label class="bz-field"><span>${esc(T("bizagi.insp.laneWho", "Responsável / setor vinculado"))}</span><select data-l="assignee" ${dis}><option value="">${esc(T("bizagi.insp.none", "— Nenhum —"))}</option>${[...new Set([...(l.assignee ? [l.assignee] : []), ...people])].map(p => `<option value="${esc(p)}" ${l.assignee === p ? "selected" : ""}>${esc(resolveName(p))}${resolveName(p) !== p ? ` (${esc(p)})` : ""}</option>`).join("")}</select></label>
          <p class="muted small">${esc(T("bizagi.insp.laneHint", "Arrastar uma tarefa para esta raia atualiza o responsável do item no Checklist do cartão."))}</p>
          <label class="bz-field"><span>${esc(d.orientation === "vertical" ? T("bizagi.insp.laneWidth", "Largura") : T("bizagi.insp.laneHeight", "Altura"))}</span><input type="number" min="${K().LANE_MIN}" max="2400" step="10" data-l="size" value="${esc(l.size)}" ${dis}></label>
          <div class="bz-insp-btns">
            <button type="button" class="btn ghost small" data-lane-move="-1" ${idx <= 0 || viewer ? "disabled" : ""}>${ico("up", 14)} ${esc(T("bizagi.insp.moveUp", "Subir"))}</button>
            <button type="button" class="btn ghost small" data-lane-move="1" ${idx >= d.lanes.length - 1 || viewer ? "disabled" : ""}>${ico("down", 14)} ${esc(T("bizagi.insp.moveDown", "Descer"))}</button>
            <button type="button" class="btn ghost small" data-lane-add ${dis}>${ico("plus", 14)} ${esc(T("bizagi.insp.addLane", "Nova raia"))}</button>
            <button type="button" class="btn ghost small" data-del-sel ${d.lanes.length <= 1 || viewer ? "disabled" : ""}>${ico("trash", 14)} ${esc(T("bizagi.delete", "Excluir"))}</button>
          </div>
        </section>${styleSection(hit, "lane", l, idx)}`;
    } else if (S.sel.kind === "pool") {
      html = head("lane", T("bizagi.insp.pool", "Piscina (Pool)")) + `
        <section class="bz-insp-sec">
          <label class="bz-field"><span>${esc(T("bizagi.insp.poolName", "Nome da piscina"))}</span><input type="text" data-pool-name value="${esc(d.pool?.name || "")}" maxlength="200" ${dis}></label>
          <div class="bz-insp-btns"><button type="button" class="btn ghost small" data-lane-add ${dis}>${ico("plus", 14)} ${esc(T("bizagi.insp.addLane", "Nova raia"))}</button></div>
        </section>${styleSection(hit, "pool", d.pool)}`;
    }
    insp.innerHTML = html;
    S.host.querySelector(".bz-studio")?.classList.toggle("insp-open", Boolean(S.sel || S.inspForce) && S.inspectorOpen);
    bindInspector(insp, hit);
  }
  const selKey = () => (S.sel ? `${S.sel.kind}:${S.sel.id}` : "none");

  /* ---------- ações do inspetor ---------- */
  function styleTarget(d) {
    if (!S.sel) return null;
    if (S.sel.kind === "pool") return d.pool;
    if (S.sel.kind === "node") return d.nodes.find(n => n.id === S.sel.id);
    if (S.sel.kind === "edge") return d.edges.find(e => e.id === S.sel.id);
    if (S.sel.kind === "lane") return d.lanes.find(l => l.id === S.sel.id);
    return null;
  }
  function setStyle(prop, value) {
    commit(d => {
      const tgt = styleTarget(d);
      if (!tgt) return false;
      tgt.style = Object.assign({}, tgt.style || {});
      if (value == null || value === "") delete tgt.style[prop];
      else tgt.style[prop] = value;
      tgt.style = K().sanitizeStyle(tgt.style);
    });
  }
  function openColorPopover(btn, prop) {
    const hit = cur();
    if (!hit || isViewer(hit.tr)) return;
    const curVal = btn.style.getPropertyValue("--c").trim() || "#1D4ED8";
    const pop = popover(btn, `
      <div class="bz-pop-title">${esc(T("bizagi.style.pick", "Escolher cor"))}</div>
      <div class="bz-swatches">${K().SWATCHES.map(c => `<button type="button" class="bz-sw" data-sw="${c}" style="--c:${c}" title="${c}" aria-label="${c}"></button>`).join("")}</div>
      <div class="bz-hex-row"><input type="color" data-native value="${esc(curVal.length === 7 ? curVal : "#1D4ED8")}" aria-label="${esc(T("bizagi.style.custom", "Cor personalizada"))}"><input type="text" data-hex value="${esc(curVal)}" maxlength="9" spellcheck="false" aria-label="HEX"><button type="button" class="btn primary small" data-apply>${esc(T("bizagi.apply", "Aplicar"))}</button></div>
      <button type="button" class="btn ghost small bz-pop-reset" data-default>${ico("restart", 13)} ${esc(T("bizagi.style.default", "Usar cor padrão"))}</button>`, { cls: "bz-color-pop" });
    const apply = v => { const hex = String(v || "").trim(); if (/^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(hex)) { closePopover(); setStyle(prop, hex.toUpperCase()); } else toast(T("bizagi.style.badHex", "Cor inválida. Use #RRGGBB.")); };
    pop.querySelectorAll("[data-sw]").forEach(b => { b.onclick = () => apply(b.dataset.sw); });
    const hexIn = pop.querySelector("[data-hex]");
    pop.querySelector("[data-native]").oninput = e => { hexIn.value = e.target.value.toUpperCase(); };
    pop.querySelector("[data-native]").onchange = e => apply(e.target.value);
    pop.querySelector("[data-apply]").onclick = () => apply(hexIn.value);
    hexIn.onkeydown = e => { if (e.key === "Enter") apply(hexIn.value); };
    pop.querySelector("[data-default]").onclick = () => { closePopover(); setStyle(prop, null); };
  }
  function bindInspector(insp, hit) {
    insp.querySelector("[data-insp-close]")?.addEventListener("click", () => { S.inspForce = false; S.inspectorOpen = false; S.host.querySelector(".bz-studio")?.classList.remove("insp-open"); });
    insp.querySelectorAll("[data-open-card]").forEach(b => { b.onclick = () => C().openCard?.(b.dataset.openCard); });
    insp.querySelectorAll("[data-f]").forEach(el => {
      el.onchange = () => commit(dd => {
        const k = el.dataset.f;
        const v = String(el.value).slice(0, 200);
        if (k === "title" && (!dd.pool.name || dd.pool.name === dd.title)) dd.pool.name = v;
        dd[k] = v;
      });
    });
    insp.querySelectorAll("[data-orient-set]").forEach(b => { b.onclick = () => setOrientation(b.dataset.orientSet); });
    insp.querySelector("[data-reset-all]")?.addEventListener("click", () => commit(dd => {
      dd.pool.style = {};
      dd.lanes.forEach(l => { l.style = {}; });
      dd.nodes.forEach(n => { n.style = {}; });
      dd.edges.forEach(e => { e.style = {}; });
      delete dd.palette; delete dd.fontScale; delete dd.font;
    }, { msg: T("bizagi.style.resetDone", "Padrão Profissional restaurado.") }));
    insp.querySelectorAll("[data-n]").forEach(el => {
      el.onchange = () => {
        const k = el.dataset.n;
        commit(dd => {
          const n = dd.nodes.find(x => x.id === S.sel?.id);
          if (!n) return false;
          if (k === "done") n.done = el.checked;
          else if (k === "duration") n.duration = Math.max(0, Math.min(3650, Number(el.value) || 0));
          else if (k === "simSec") { const v = Number(el.value); if (v > 0) n.simSec = Math.max(0.2, Math.min(600, v)); else delete n.simSec; }
          else if (k === "type") changeType(n, el.value);
          else if (k === "laneId") n.laneId = el.value;
          else n[k] = String(el.value);
        });
      };
    });
    insp.querySelectorAll("[data-e]").forEach(el => {
      el.onchange = () => commit(dd => { const e = dd.edges.find(x => x.id === S.sel?.id); if (!e) return false; e.label = String(el.value).slice(0, 160); });
    });
    insp.querySelectorAll("[data-quick-label]").forEach(b => {
      b.onclick = () => commit(dd => { const e = dd.edges.find(x => x.id === S.sel?.id); if (!e) return false; e.label = b.dataset.quickLabel; });
    });
    insp.querySelector("[data-reverse]")?.addEventListener("click", () => commit(dd => { const e = dd.edges.find(x => x.id === S.sel?.id); if (!e) return false; const f = e.from; e.from = e.to; e.to = f; e.bend = 0; }));
    insp.querySelectorAll("[data-l]").forEach(el => {
      el.onchange = () => commit(dd => {
        const l = dd.lanes.find(x => x.id === S.sel?.id);
        if (!l) return false;
        const k = el.dataset.l;
        if (k === "size") l.size = Math.max(K().LANE_MIN, Math.min(2400, Number(el.value) || K().LANE_DEFAULT));
        else if (k === "assignee") { l.assignee = String(el.value); if (!l.name && l.assignee) l.name = resolveName(l.assignee); }
        else l[k] = String(el.value).slice(0, 120);
      });
    });
    insp.querySelectorAll("[data-lane-move]").forEach(b => { b.onclick = () => moveLane(S.sel.id, Number(b.dataset.laneMove)); });
    insp.querySelectorAll("[data-lane-add]").forEach(b => { b.onclick = () => addLane(); });
    insp.querySelector("[data-pool-name]")?.addEventListener("change", e => commit(dd => { dd.pool.name = String(e.target.value).slice(0, 200); }));
    insp.querySelector("[data-del-sel]")?.addEventListener("click", deleteSelection);
    insp.querySelectorAll("[data-color-for]").forEach(b => { b.onclick = () => openColorPopover(b, b.dataset.colorFor); });
    const wIn = insp.querySelector("[data-style-width]");
    if (wIn) {
      wIn.oninput = () => { const o = wIn.nextElementSibling; if (o) o.textContent = wIn.value; };
      wIn.onchange = () => setStyle("width", Number(wIn.value));
    }
    insp.querySelector("[data-style-dash]")?.addEventListener("change", e => setStyle("dash", e.target.value));
    insp.querySelector("[data-style-fs]")?.addEventListener("change", e => { const v = Number(e.target.value); setStyle("fontSize", v > 0 ? v : null); });
    insp.querySelector("[data-style-font]")?.addEventListener("change", e => setStyle("font", e.target.value || null));
    insp.querySelector("[data-style-bold]")?.addEventListener("change", e => setStyle("bold", e.target.checked ? true : null));
    const fsIn = insp.querySelector("[data-fs-scale]");
    if (fsIn) {
      fsIn.oninput = () => { const o = insp.querySelector("[data-fs-out]"); if (o) o.textContent = `${fsIn.value}%`; };
      fsIn.onchange = () => setFontScale(Number(fsIn.value));
    }
    insp.querySelectorAll("[data-fs-step]").forEach(b => { b.onclick = () => setFontScale(Math.round((Number(cur()?.d.fontScale) || 1) * 100) + Number(b.dataset.fsStep)); });
    insp.querySelector("[data-d-font]")?.addEventListener("change", e => commit(dd => { if (e.target.value) dd.font = e.target.value; else delete dd.font; }));
    insp.querySelector("[data-open-colors]")?.addEventListener("click", openColorsDialog);
    insp.querySelector("[data-fs-reset]")?.addEventListener("click", () => commit(dd => {
      delete dd.fontScale; delete dd.font;
      const clr = it => { if (it && it.style) { delete it.style.fontSize; delete it.style.font; delete it.style.bold; } };
      clr(dd.pool); dd.lanes.forEach(clr); dd.nodes.forEach(clr); dd.edges.forEach(clr);
    }, { msg: T("bizagi.font.resetDone", "Texto do fluxo restaurado ao padrão.") }));
    insp.querySelector("[data-insp-collapse]")?.addEventListener("click", () => toggleInspectorPanel(true));
    insp.querySelector("[data-style-reset]")?.addEventListener("click", () => commit(dd => { const tgt = styleTarget(dd); if (!tgt) return false; tgt.style = {}; }));
    insp.querySelector("[data-style-all]")?.addEventListener("click", () => commit(dd => {
      const src = styleTarget(dd);
      if (!src) return false;
      const st = Object.assign({}, src.style || {});
      if (S.sel.kind === "node") dd.nodes.forEach(n => { if (n.type === src.type) n.style = Object.assign({}, st); });
      else if (S.sel.kind === "edge") dd.edges.forEach(e => { e.style = Object.assign({}, st); });
      else if (S.sel.kind === "lane") dd.lanes.forEach(l => { l.style = Object.assign({}, st); });
      return true;
    }, { msg: T("bizagi.style.appliedAll", "Estilo aplicado a todos os elementos deste tipo.") }));
  }

  /* ---------- operações estruturais ---------- */
  function changeType(n, type) {
    if (!K().NODE_TYPES[type] || n.type === type) return;
    const sz = K().nodeSize(type);
    n.type = type; n.w = sz.w; n.h = sz.h;
    if (type !== "task") n.done = false;
  }
  function setOrientation(o) {
    commit(d => { if (d.orientation === o) return false; d.orientation = o === "vertical" ? "vertical" : "horizontal"; return true; });
    requestAnimationFrame(fitView);
  }
  function addLane() {
    let created = null;
    commit(d => {
      if (d.lanes.length >= K().LIMITS.lanes) return false;
      created = K().createLane(T("bizagi.lane.n", "Raia {n}", { n: d.lanes.length + 1 }));
      d.lanes.push(created);
      return true;
    });
    if (created) { S.sel = { kind: "lane", id: created.id }; paint(); startInlineEdit("lane", created.id); }
  }
  function moveLane(id, delta) {
    commit(d => {
      const i = d.lanes.findIndex(l => l.id === id);
      const j = i + delta;
      if (i < 0 || j < 0 || j >= d.lanes.length) return false;
      const [l] = d.lanes.splice(i, 1);
      d.lanes.splice(j, 0, l);
      return true;
    });
  }
  async function deleteSelection() {
    const hit = cur();
    if (!hit || !S.sel || isViewer(hit.tr)) return;
    const d = hit.d;
    if (S.sel.kind === "node") {
      const n = d.nodes.find(x => x.id === S.sel.id);
      if (!n) return;
      let detach = false;
      if (n.type === "task" && d.cardId) {
        const c = findCard(d.cardId);
        const sub = c?.card.subtasks?.find(s => s && s.bizagiNodeId === n.id);
        if (sub) {
          const r = await confirmDialog({
            title: T("bizagi.delTask.title", "Excluir tarefa"),
            text: T("bizagi.delTask.text", "Excluir \"{name}\" do fluxo?", { name: n.label || typeName(n.type) }),
            okLabel: T("bizagi.delete", "Excluir"), danger: true,
            checkbox: { label: T("bizagi.delTask.alsoChecklist", "Remover também do Checklist do cartão"), checked: true }
          });
          if (!r.ok) return;
          if (!r.checked) { sub.bizagiNodeId = `detached:${n.id}`; detach = true; }
        }
      }
      const before = snapshot(d);
      const prev = taskIds(d);
      if (detach) prev.delete(n.id);
      S.sel = null;
      commit(dd => { K().removeNode(dd, n.id); return true; }, { before, prevTaskIds: prev });
    } else if (S.sel.kind === "edge") {
      const id = S.sel.id;
      S.sel = null;
      commit(dd => { dd.edges = dd.edges.filter(e => e.id !== id); return true; });
    } else if (S.sel.kind === "lane") {
      if (d.lanes.length <= 1) return;
      const id = S.sel.id;
      const count = d.nodes.filter(n => n.laneId === id).length;
      if (count) {
        const r = await confirmDialog({ title: T("bizagi.delLane.title", "Excluir raia"), text: T("bizagi.delLane.text", "Os {n} elemento(s) desta raia serão movidos para a raia vizinha.", { n: count }), okLabel: T("bizagi.delete", "Excluir"), danger: true });
        if (!r.ok) return;
      }
      S.sel = null;
      commit(dd => {
        const i = dd.lanes.findIndex(l => l.id === id);
        const target = dd.lanes[i - 1] || dd.lanes[i + 1];
        dd.nodes.forEach(n => { if (n.laneId === id) { n.laneId = target.id; n.y = Math.min(n.y, target.size - 30); } });
        dd.lanes.splice(i, 1);
        return true;
      });
    }
  }
  /** Insere a partir da paleta (clique): após o selecionado, ou no fim da sequência. */
  function insertFromPalette(type) {
    const hit = cur();
    if (!hit || isViewer(hit.tr)) return;
    if (type === "lane") { addLane(); return; }
    let created = null;
    commit(d => {
      const selNode = S.sel?.kind === "node" ? d.nodes.find(n => n.id === S.sel.id) : null;
      if (type === "note" || type === "doc") {
        const anchor = selNode || K().tasksInOrder(d).slice(-1)[0] || d.nodes[0];
        created = K().createNode(type, { laneId: anchor ? anchor.laneId : d.lanes[0].id, x: anchor ? anchor.x + 40 : K().FLOW_START, y: 40, label: type === "note" ? T("bizagi.node.note", "Nota explicativa") : T("bizagi.node.doc", "Documento") });
        d.nodes.push(created);
        if (anchor) d.edges.push(K().createEdge(created.id, anchor.id));
      } else if (selNode && K().isFlowNode(selNode) && selNode.type !== "end") {
        created = K().addConnected(d, selNode.id, type, "forward");
      } else {
        created = K().appendInSequence(d, type, {});
      }
      if (created && type === "task" && !created.label) created.label = T("bizagi.node.newTask", "Nova tarefa");
      return Boolean(created);
    });
    if (created) {
      S.sel = { kind: "node", id: created.id };
      paint();
      ensureVisible(created.id);
      if (created.type === "task" || created.type === "note" || created.type === "xor") startInlineEdit("node", created.id);
    }
  }
  function dropFromPalette(type, clientX, clientY) {
    const hit = cur();
    if (!hit || isViewer(hit.tr)) return;
    if (type === "lane") { addLane(); return; }
    const p = toWorld(clientX, clientY);
    let created = null;
    commit(d => {
      const L = K().fromScreen(d, p);
      const hitLane = K().laneAt(d, L.y);
      if (!hitLane) return false;
      created = K().createNode(type, {
        laneId: hitLane.lane.id,
        x: Math.max(40, Math.round(L.x - K().contentOffset())),
        y: Math.max(30, Math.round(L.y - hitLane.start)),
        label: type === "task" ? T("bizagi.node.newTask", "Nova tarefa") : ""
      });
      d.nodes.push(created);
      return true;
    });
    if (created) { S.sel = { kind: "node", id: created.id }; paint(); if (created.type === "task") startInlineEdit("node", created.id); }
  }
  function ensureVisible(nodeId) {
    const hit = cur();
    const n = hit?.d.nodes.find(x => x.id === nodeId);
    if (!n) return;
    const b = K().screenBox(hit.d, n);
    const vp = viewportSize();
    const sx = (b.cx + MARGIN) * S.zoom + S.panX, sy = (b.cy + MARGIN) * S.zoom + S.panY;
    if (sx < 60 || sx > vp.w - 60 || sy < 60 || sy > vp.h - 60) {
      S.panX = vp.w / 2 - (b.cx + MARGIN) * S.zoom;
      S.panY = vp.h / 2 - (b.cy + MARGIN) * S.zoom;
      applyTransform();
    }
  }

  /* ---------- coordenadas ---------- */
  function toWorld(clientX, clientY) {
    const vp = S.host.querySelector(".bz-viewport");
    const r = vp.getBoundingClientRect();
    return { x: (clientX - r.left - S.panX) / S.zoom - MARGIN, y: (clientY - r.top - S.panY) / S.zoom - MARGIN };
  }

  /* ---------- edição inline ---------- */
  let inline = null;
  function startInlineEdit(kind, id) {
    const hit = cur();
    if (!hit || isViewer(hit.tr) || S.sim) return;
    const ta = S.host.querySelector(".bz-inline");
    if (!ta) return;
    const d = hit.d;
    let box, value, multi = true, align = "center";
    if (kind === "node") {
      const n = d.nodes.find(x => x.id === id);
      if (!n) return;
      const b = layoutBoxes(d).get(id);
      value = n.label || "";
      const ev = K().NODE_TYPES[n.type].kind;
      if (n.type === "task" || n.type === "note") box = { x: b.x + 4, y: b.y + 4, w: b.w - 8, h: Math.max(b.h - 8, 40) };
      else if (ev === "gateway") box = { x: b.cx - 85, y: b.y - 58, w: 170, h: 50 };
      else box = { x: b.cx - 85, y: b.y + b.h + 4, w: 170, h: 50 };
      if (n.type === "note") align = "left";
    } else if (kind === "edge") {
      const e = d.edges.find(x => x.id === id);
      if (!e) return;
      const bx = layoutBoxes(d);
      if (!bx.get(e.from) || !bx.get(e.to)) return;
      const pts = K().routeEdge(bx.get(e.from), bx.get(e.to), { vertical: d.orientation === "vertical", bend: e.bend });
      const lp = K().labelPoint(pts);
      value = e.label || "";
      box = { x: lp.x - 70, y: lp.y - 18, w: 140, h: 36 };
      multi = false;
    } else if (kind === "lane" || kind === "pool") {
      const sz = K().canvasSize(d);
      const { starts } = K().laneStarts(d);
      if (kind === "lane") {
        const i = d.lanes.findIndex(l => l.id === id);
        if (i < 0) return;
        value = d.lanes[i].name || "";
        box = d.orientation === "vertical"
          ? { x: starts[i] + 6, y: K().POOL_HDR + 2, w: Math.max(120, d.lanes[i].size - 12), h: 32 }
          : { x: K().POOL_HDR + 2, y: starts[i] + d.lanes[i].size / 2 - 16, w: 200, h: 32 };
      } else {
        value = d.pool?.name || "";
        box = d.orientation === "vertical" ? { x: 8, y: 4, w: Math.min(sz.w - 16, 420), h: 32 } : { x: 4, y: 8, w: 280, h: 32 };
      }
      multi = false;
    } else return;
    inline = { kind, id, value };
    ta.hidden = false;
    ta.value = value;
    ta.style.left = `${box.x + MARGIN}px`;
    ta.style.top = `${box.y + MARGIN}px`;
    ta.style.width = `${box.w}px`;
    ta.style.height = `${box.h}px`;
    ta.style.textAlign = align;
    ta.dataset.multi = multi ? "1" : "";
    setTimeout(() => { ta.focus(); ta.select(); }, 0);
  }
  function finishInline(save) {
    const ta = S.host?.querySelector(".bz-inline");
    if (!ta || !inline) return;
    const ed = inline;
    inline = null;
    const val = ta.value.replace(/\s+$/, "");
    ta.hidden = true;
    if (!save || val === ed.value) { S.host.querySelector(".bz-viewport")?.focus({ preventScroll: true }); return; }
    commit(d => {
      if (ed.kind === "node") { const n = d.nodes.find(x => x.id === ed.id); if (!n) return false; n.label = val.slice(0, 600); }
      else if (ed.kind === "edge") { const e = d.edges.find(x => x.id === ed.id); if (!e) return false; e.label = val.slice(0, 160); }
      else if (ed.kind === "lane") { const l = d.lanes.find(x => x.id === ed.id); if (!l) return false; l.name = val.slice(0, 120); }
      else if (ed.kind === "pool") { d.pool.name = val.slice(0, 200); if (!d.title) d.title = d.pool.name; }
      return true;
    });
    S.host.querySelector(".bz-viewport")?.focus({ preventScroll: true });
  }

  /* ---------- Quick-Connect ---------- */
  function screenDirToFlow(d, dir) {
    const V = d.orientation === "vertical";
    const map = V ? { down: "forward", up: "backward", right: "side+", left: "side-" } : { right: "forward", left: "backward", down: "side+", up: "side-" };
    return map[dir] || "forward";
  }
  function quickCreate(nodeId, dir, type = "task") {
    let created = null;
    commit(d => {
      const src = d.nodes.find(n => n.id === nodeId);
      if (!src) return false;
      const fdir = screenDirToFlow(d, dir);
      created = K().addConnected(d, nodeId, type, fdir, { label: type === "task" ? T("bizagi.node.newTask", "Nova tarefa") : "", edgeLabel: (src.type === "xor" && fdir.startsWith("side")) ? T("bizagi.edge.no", "Não") : "" });
      return Boolean(created);
    });
    if (!created) return;
    S.sel = { kind: "node", id: created.id };
    paint();
    ensureVisible(created.id);
    showTypeBar(created.id);
    if (created.type === "task") startInlineEdit("node", created.id);
  }
  /** Mini-barra (portal) para trocar o tipo do bloco recém-criado em 1 clique. */
  function showTypeBar(nodeId) {
    const g = S.host.querySelector(`[data-node="${CSS.escape(nodeId)}"]`);
    if (!g) return;
    const r = g.getBoundingClientRect();
    const types = ["task", "xor", "and", "timer", "message", "end"];
    const pop = popover({ left: r.left, right: r.right, top: r.top, bottom: r.bottom + 54, width: r.width, height: r.height }, `<div class="bz-typebar" role="toolbar" aria-label="${esc(T("bizagi.insp.type", "Tipo"))}">${types.map(tp => `<button type="button" data-tt="${tp}" title="${esc(typeName(tp))}" aria-label="${esc(typeName(tp))}">${shapeIcon(tp, 22)}</button>`).join("")}</div>`, { cls: "bz-typebar-pop", role: "toolbar" });
    pop.querySelectorAll("[data-tt]").forEach(b => {
      b.onpointerdown = e => e.preventDefault();
      b.onclick = () => {
        if (inline) finishInline(true);
        closePopover();
        commit(d => {
          const n = d.nodes.find(x => x.id === nodeId);
          if (!n) return false;
          changeType(n, b.dataset.tt);
          if (b.dataset.tt !== "task" && n.label === T("bizagi.node.newTask", "Nova tarefa")) n.label = b.dataset.tt === "xor" ? T("bizagi.node.decision", "Aprovado?") : "";
          return true;
        });
      };
    });
  }

  /* ---------- eventos do editor ---------- */
  function bindEditorEvents() {
    const studio = S.host.querySelector(".bz-studio");
    const vp = studio.querySelector(".bz-viewport");
    const ta = studio.querySelector(".bz-inline");
    studio.querySelector(".bz-toolbar").addEventListener("click", e => {
      const b = e.target.closest("[data-tb]");
      if (b && !b.disabled) toolbarAction(b.dataset.tb, b);
      const oc = e.target.closest("[data-open-card]");
      if (oc) C().openCard?.(oc.dataset.openCard);
    });
    studio.querySelector(".bz-full-exit").addEventListener("click", () => setFullscreen(false));
    const ti = studio.querySelector("[data-title-in]");
    ti.onchange = () => commit(d => { const v = ti.value.trim().slice(0, 200); if (v === d.title) return false; if (!d.pool.name || d.pool.name === d.title) d.pool.name = v; d.title = v; return true; });
    ti.onkeydown = e => { if (e.key === "Enter") ti.blur(); };
    // paleta
    studio.querySelectorAll("[data-pal]").forEach(b => {
      b.onclick = () => { insertFromPalette(b.dataset.pal); if (isMobile()) togglePalette(false); };
      b.ondragstart = e => { e.dataTransfer.setData("text/plain", `bz:${b.dataset.pal}`); e.dataTransfer.effectAllowed = "copy"; };
    });
    studio.querySelector("[data-pal-close]")?.addEventListener("click", () => togglePalette(false));
    vp.addEventListener("dragover", e => { if ([...(e.dataTransfer?.types || [])].includes("text/plain")) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; } });
    vp.addEventListener("drop", e => {
      const v = e.dataTransfer?.getData("text/plain") || "";
      if (!v.startsWith("bz:")) return;
      e.preventDefault();
      dropFromPalette(v.slice(3), e.clientX, e.clientY);
    });
    // mini-mapa
    studio.querySelector("[data-mm-toggle]").onclick = () => {
      S.minimap = !S.minimap;
      studio.querySelector(".bz-minimap").classList.toggle("collapsed", !S.minimap);
      renderMinimap();
    };
    const mmBody = studio.querySelector(".bz-mm-body");
    let mmDrag = false;
    mmBody.addEventListener("pointerdown", e => { mmDrag = true; try { mmBody.setPointerCapture(e.pointerId); } catch {} minimapNavigate(e); });
    mmBody.addEventListener("pointermove", e => { if (mmDrag) minimapNavigate(e); });
    mmBody.addEventListener("pointerup", () => { mmDrag = false; });
    // edição inline
    ta.addEventListener("keydown", e => {
      if (e.key === "Enter" && (!e.shiftKey || !ta.dataset.multi)) { e.preventDefault(); finishInline(true); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finishInline(false); }
    });
    ta.addEventListener("blur", () => finishInline(true));
    ta.addEventListener("pointerdown", e => e.stopPropagation());
    // canvas
    vp.addEventListener("pointerdown", onPointerDown);
    vp.addEventListener("pointermove", onPointerMove);
    vp.addEventListener("pointerup", onPointerUp);
    vp.addEventListener("pointercancel", onPointerUp);
    vp.addEventListener("dblclick", onDblClick);
    vp.addEventListener("wheel", onWheel, { passive: false });
    vp.addEventListener("contextmenu", e => { if (e.target.closest("[data-handle]")) e.preventDefault(); });
    if (!S.keysBound) {
      // atalhos valem com o editor ativo, mesmo após clicar na barra de ferramentas
      S.keysBound = true;
      document.addEventListener("keydown", e => {
        if (S.mode !== "editor" || !S.host || !document.getElementById("view-pro-bizagi")?.classList.contains("active")) return;
        if (document.querySelector("dialog[open]") || inline || !e.target || !e.target.closest) return;
        if (e.target.closest("input,textarea,select,[contenteditable='true']")) return;
        if (e.target !== document.body && !S.host.contains(e.target)) return;
        onKey(e);
      });
    }
  }
  function togglePalette(open) {
    S.paletteOpen = open == null ? !S.paletteOpen : open;
    S.host.querySelector(".bz-studio")?.classList.toggle("pal-open", S.paletteOpen);
  }
  function toolbarAction(act) {
    switch (act) {
      case "back": backHome(); break;
      case "palette": togglePalette(); break;
      case "undo": undo(); break;
      case "redo": redo(); break;
      case "zoomIn": zoomAt(S.zoom * 1.2); break;
      case "zoomOut": zoomAt(S.zoom / 1.2); break;
      case "zoom100": zoomAt(1); break;
      case "fit": fitView(); break;
      case "align": commit(d => { K().autoLayout(d); return true; }, { msg: T("bizagi.aligned", "Fluxo alinhado automaticamente.") }); requestAnimationFrame(fitView); break;
      case "orient": { const hit = cur(); if (hit) setOrientation(hit.d.orientation === "vertical" ? "horizontal" : "vertical"); break; }
      case "dates": {
        const hit = cur();
        if (!hit) break;
        const willHide = !hit.d.hideDates;
        commit(d => { if (willHide) d.hideDates = true; else delete d.hideDates; return true; },
          { msg: willHide ? T("bizagi.datesHidden", "Datas ocultas nas tarefas.") : T("bizagi.datesShown", "Datas visíveis nas tarefas.") });
        break;
      }
      case "sim":
        if (S.sim) stopSim();
        else if (root.MyPlanBilling) root.MyPlanBilling.requireFeature("bizagiSimulation").then(ok => { if (ok) startSim(); });
        else startSim();
        break;
      case "gantt":
        if (root.MyPlanBilling) root.MyPlanBilling.requireFeature("bizagiSimulation").then(ok => { if (ok) materializeDialog(); });
        else materializeDialog();
        break;
      case "ai": openAiDialog({}); break;
      case "tpl": saveAsTemplate(); break;
      case "export": openExportDialog(); break;
      case "full": setFullscreen(!S.fullscreen); break;
      case "panel": toggleInspectorPanel(); break;
      default: break;
    }
  }
  /* ---------- v121: aparência do fluxo (fontes e cores) e painel lateral ---------- */
  const FONT_CHOICES = () => [
    ["sans", T("bizagi.font.sans", "Outfit (padrão)")],
    ["serif", T("bizagi.font.serif", "Serifada (Georgia)")],
    ["mono", T("bizagi.font.mono", "Monoespaçada")],
    ["condensed", T("bizagi.font.condensed", "Condensada")],
    ["rounded", T("bizagi.font.rounded", "Arredondada")]
  ];
  function fontOptions(selected, emptyLabel) {
    return `<option value="">${esc(emptyLabel)}</option>` + FONT_CHOICES().map(([k, l]) => `<option value="${k}" ${selected === k ? "selected" : ""}>${esc(l)}</option>`).join("");
  }
  function appearanceSection(d, viewer) {
    const dis = viewer ? "disabled" : "";
    const pct = Math.round((Number(d.fontScale) || 1) * 100);
    const custom = d.palette && Object.keys(d.palette).length;
    return `<section class="bz-insp-sec"><h4>${ico("text", 14)} ${esc(T("bizagi.look.title", "Aparência do fluxo"))}</h4>
      <div class="bz-field"><span>${esc(T("bizagi.look.fontScale", "Tamanho do texto (todos os elementos)"))}</span>
        <div class="bz-fs-row">
          <button type="button" class="btn ghost small" data-fs-step="-10" ${dis} title="${esc(T("bizagi.look.smaller", "Diminuir texto"))}" aria-label="${esc(T("bizagi.look.smaller", "Diminuir texto"))}">A−</button>
          <input type="range" min="60" max="250" step="5" data-fs-scale value="${pct}" ${dis} aria-label="${esc(T("bizagi.look.fontScale", "Tamanho do texto (todos os elementos)"))}">
          <output data-fs-out>${pct}%</output>
          <button type="button" class="btn ghost small" data-fs-step="10" ${dis} title="${esc(T("bizagi.look.bigger", "Aumentar texto"))}" aria-label="${esc(T("bizagi.look.bigger", "Aumentar texto"))}">A+</button>
        </div></div>
      <label class="bz-field"><span>${esc(T("bizagi.look.font", "Fonte do fluxo"))}</span><select data-d-font ${dis}>${fontOptions(d.font || "", T("bizagi.font.sans", "Outfit (padrão)"))}</select></label>
      <p class="muted small">${esc(T("bizagi.look.hint", "Para mudar um elemento só, selecione-o: tamanho, fonte, negrito, fundo e borda ficam em Cores e Estilo."))}</p>
      <div class="bz-insp-btns">
        <button type="button" class="btn ghost small" data-open-colors ${dis}>${ico("palette", 14)} ${esc(T("bizagi.look.colors", "Cores do fluxo"))}${custom ? " •" : ""}</button>
        <button type="button" class="btn ghost small" data-fs-reset ${dis}>${ico("restart", 14)} ${esc(T("bizagi.look.resetText", "Texto padrão"))}</button>
      </div></section>`;
  }
  function setFontScale(pct) {
    const v = Math.max(60, Math.min(250, Math.round(Number(pct) || 100)));
    commit(dd => {
      const cur0 = Math.round((Number(dd.fontScale) || 1) * 100);
      if (cur0 === v) return false;
      if (v === 100) delete dd.fontScale; else dd.fontScale = v / 100;
      return true;
    });
  }

  /** Cores do fluxo: troca as cores-padrão de cada tipo de elemento (prévia ao vivo). */
  const PAL_ROWS = () => [
    ["pool", T("bizagi.colors.pool", "Piscina (cabeçalho)")],
    ["laneA", T("bizagi.colors.laneA", "Raias (1ª, 3ª, ...)")],
    ["laneB", T("bizagi.colors.laneB", "Raias (2ª, 4ª, ...)")],
    ["start", T("bizagi.el.start", "Evento de Início")],
    ["intermediate", T("bizagi.el.intermediate", "Evento Intermediário")],
    ["timer", T("bizagi.el.timer", "Timer / Prazo")],
    ["message", T("bizagi.el.message", "Mensagem / Ofício")],
    ["end", T("bizagi.el.end", "Evento de Fim")],
    ["task", T("bizagi.el.task", "Tarefa / Atividade")],
    ["xor", T("bizagi.el.xor", "Gateway Exclusivo (Decisão)")],
    ["and", T("bizagi.el.and", "Gateway Paralelo")],
    ["note", T("bizagi.el.note", "Anotação")],
    ["doc", T("bizagi.el.doc", "Documento / Anexo")],
    ["edge", T("bizagi.colors.edge", "Conectores (setas)")],
    ["sim", T("bizagi.colors.sim", "Destaque da simulação")]
  ];
  const PAL_PRESETS = {
    mono: { pool: { fill: "#334155", stroke: "#334155", text: "#FFFFFF" }, laneA: { fill: "#FFFFFF", stroke: "#CBD5E1", text: "#334155" }, laneB: { fill: "#F8FAFC", stroke: "#CBD5E1", text: "#334155" }, start: { fill: "#FFFFFF", stroke: "#334155", text: "#0F172A" }, intermediate: { fill: "#FFFFFF", stroke: "#334155", text: "#0F172A" }, timer: { fill: "#FFFFFF", stroke: "#334155", text: "#0F172A" }, message: { fill: "#FFFFFF", stroke: "#334155", text: "#0F172A" }, end: { fill: "#FFFFFF", stroke: "#0F172A", text: "#0F172A" }, task: { fill: "#FFFFFF", stroke: "#334155", text: "#0F172A" }, xor: { fill: "#FFFFFF", stroke: "#334155", text: "#0F172A" }, and: { fill: "#FFFFFF", stroke: "#334155", text: "#0F172A" }, edge: { stroke: "#475569", text: "#334155" } },
    pastel: { pool: { fill: "#6366F1", stroke: "#6366F1", text: "#FFFFFF" }, laneA: { fill: "#FFFFFF", stroke: "#E0E7FF", text: "#4338CA" }, laneB: { fill: "#F5F7FF", stroke: "#E0E7FF", text: "#4338CA" }, start: { fill: "#ECFDF5", stroke: "#10B981", text: "#065F46" }, intermediate: { fill: "#F0F9FF", stroke: "#0EA5E9", text: "#075985" }, timer: { fill: "#F0F9FF", stroke: "#0EA5E9", text: "#075985" }, message: { fill: "#F0F9FF", stroke: "#0EA5E9", text: "#075985" }, end: { fill: "#FFF1F2", stroke: "#F43F5E", text: "#9F1239" }, task: { fill: "#EEF2FF", stroke: "#6366F1", text: "#1E1B4B" }, xor: { fill: "#FFFBEB", stroke: "#F59E0B", text: "#78350F" }, and: { fill: "#FFFBEB", stroke: "#F59E0B", text: "#78350F" }, edge: { stroke: "#6366F1", text: "#4338CA" }, sim: { stroke: "#EC4899" } },
    contrast: { pool: { fill: "#000000", stroke: "#000000", text: "#FFFFFF" }, laneA: { fill: "#FFFFFF", stroke: "#000000", text: "#000000" }, laneB: { fill: "#FFFFFF", stroke: "#000000", text: "#000000" }, start: { fill: "#FFFFFF", stroke: "#000000", text: "#000000" }, intermediate: { fill: "#FFFFFF", stroke: "#000000", text: "#000000" }, timer: { fill: "#FFFFFF", stroke: "#000000", text: "#000000" }, message: { fill: "#FFFFFF", stroke: "#000000", text: "#000000" }, end: { fill: "#FFFFFF", stroke: "#000000", text: "#000000" }, task: { fill: "#FFFFFF", stroke: "#000000", text: "#000000" }, xor: { fill: "#FFFFFF", stroke: "#000000", text: "#000000" }, and: { fill: "#FFFFFF", stroke: "#000000", text: "#000000" }, note: { fill: "#FFFFFF", stroke: "#000000", text: "#000000" }, doc: { fill: "#FFFFFF", stroke: "#000000", text: "#000000" }, edge: { stroke: "#000000", text: "#000000" }, sim: { stroke: "#DC2626" } }
  };
  function openColorsDialog() {
    const hit = cur();
    if (!hit || isViewer(hit.tr)) return;
    const d = hit.d;
    const th = theme();
    const P = K().PALETTES[th];
    const original = JSON.parse(JSON.stringify(d.palette || {}));
    let draft = JSON.parse(JSON.stringify(original));
    const propsOf = k => (k === "edge" ? ["stroke", "text"] : k === "sim" ? ["stroke"] : ["fill", "stroke", "text"]);
    const baseOf = (k, p) => (k === "sim" ? P.sim : (P[k] && P[k][p])) || "#000000";
    const valOf = (k, p) => (draft[k] && draft[k][p]) || baseOf(k, p);
    const PROP_LBL = { fill: T("bizagi.style.fill", "Preenchimento"), stroke: T("bizagi.style.stroke", "Borda"), text: T("bizagi.style.text", "Texto") };
    const rowsHtml = () => PAL_ROWS().map(([k, label]) => `<tr data-pk="${k}"><th scope="row">${esc(label)}</th>${["fill", "stroke", "text"].map(p => propsOf(k).includes(p)
      ? `<td><label class="bz-pal-cell${draft[k] && draft[k][p] ? " is-custom" : ""}"><input type="color" data-k="${k}" data-p="${p}" value="${esc(String(valOf(k, p)).slice(0, 7))}" aria-label="${esc(label)} — ${esc(PROP_LBL[p])}"><code>${esc(String(valOf(k, p)).slice(0, 7))}</code></label></td>`
      : "<td></td>").join("")}<td><button type="button" class="icon-btn" data-row-reset="${k}" title="${esc(T("bizagi.style.default", "Usar cor padrão"))}" aria-label="${esc(T("bizagi.style.default", "Usar cor padrão"))}" ${draft[k] ? "" : "disabled"}>${ico("restart", 14)}</button></td></tr>`).join("");
    const dlg = openDialog({
      title: T("bizagi.look.colors", "Cores do fluxo"), icon: "palette", wide: true, cls: "bz-colors-dlg",
      body: `<p class="bz-dlg-text">${esc(T("bizagi.colors.text", "As cores-padrão continuam como estão; aqui você troca a cor de cada tipo de elemento em todo o fluxo. Cores escolhidas num elemento específico continuam valendo para ele."))}</p>
        <div class="bz-pal-presets"><span class="muted small">${esc(T("bizagi.colors.presets", "Modelos:"))}</span>
          <button type="button" class="btn ghost small" data-preset="">${esc(T("bizagi.colors.pDefault", "Padrão Profissional"))}</button>
          <button type="button" class="btn ghost small" data-preset="mono">${esc(T("bizagi.colors.pMono", "Monocromático"))}</button>
          <button type="button" class="btn ghost small" data-preset="pastel">${esc(T("bizagi.colors.pPastel", "Pastel"))}</button>
          <button type="button" class="btn ghost small" data-preset="contrast">${esc(T("bizagi.colors.pContrast", "Alto contraste"))}</button></div>
        <div class="bz-pal-table-wrap"><table class="bz-pal-table"><thead><tr><th>${esc(T("bizagi.colors.element", "Elemento"))}</th><th>${esc(PROP_LBL.fill)}</th><th>${esc(PROP_LBL.stroke)}</th><th>${esc(PROP_LBL.text)}</th><th></th></tr></thead><tbody data-rows>${rowsHtml()}</tbody></table></div>`,
      footer: `<button type="button" class="btn ghost" data-cancel>${esc(T("bizagi.cancel", "Cancelar"))}</button><button type="button" class="btn primary" data-ok>${ico("check", 15)} ${esc(T("bizagi.apply", "Aplicar"))}</button>`
    });
    let applied = false;
    const preview = () => {
      const clean = K().sanitizePalette(draft);
      if (Object.keys(clean).length) d.palette = clean; else delete d.palette;
      paint({ keepInspector: true });
    };
    const rerender = () => { dlg.querySelector("[data-rows]").innerHTML = rowsHtml(); bindRows(); };
    const bindRows = () => {
      dlg.querySelectorAll("input[type=color][data-k]").forEach(inp => {
        inp.oninput = () => {
          const k = inp.dataset.k, p = inp.dataset.p;
          draft[k] = Object.assign({}, draft[k] || {}, { [p]: inp.value.toUpperCase() });
          const cell = inp.closest(".bz-pal-cell");
          cell?.classList.add("is-custom");
          const code = cell?.querySelector("code");
          if (code) code.textContent = inp.value.toUpperCase();
          const rb = dlg.querySelector(`[data-row-reset="${k}"]`);
          if (rb) rb.disabled = false;
          preview();
        };
      });
      dlg.querySelectorAll("[data-row-reset]").forEach(b => { b.onclick = () => { delete draft[b.dataset.rowReset]; rerender(); preview(); }; });
    };
    bindRows();
    dlg.querySelectorAll("[data-preset]").forEach(b => {
      b.onclick = () => { draft = b.dataset.preset ? JSON.parse(JSON.stringify(PAL_PRESETS[b.dataset.preset])) : {}; rerender(); preview(); };
    });
    const restoreOriginal = () => { if (Object.keys(original).length) d.palette = original; else delete d.palette; };
    dlg.querySelector("[data-cancel]").onclick = () => dlg.close();
    dlg.querySelector("[data-ok]").onclick = () => {
      const next = K().sanitizePalette(draft);
      applied = true;
      restoreOriginal();
      const before = snapshot(d);
      if (Object.keys(next).length) d.palette = next; else delete d.palette;
      dlg.close();
      commit(() => true, { before, msg: T("bizagi.colors.done", "Cores do fluxo atualizadas.") });
    };
    dlg.addEventListener("close", () => { if (!applied) { restoreOriginal(); paint(); } });
  }

  /** v121: o estúdio ocupa exatamente a altura livre da página (até o fim da tela, sem sobrar nem passar). */
  function fitStudioHeight() {
    const st = S.host?.querySelector(".bz-studio");
    if (!st) return;
    if (S.fullscreen) { st.style.height = ""; return; }
    const main = st.closest("main") || document.scrollingElement;
    const mr = main.getBoundingClientRect ? main.getBoundingClientRect() : { bottom: root.innerHeight };
    const padB = parseFloat(getComputedStyle(main).paddingBottom) || 0;
    const top = st.getBoundingClientRect().top + (main.scrollTop || 0);
    const bottom = Math.min(mr.bottom, root.innerHeight) - padB;
    const h = Math.floor(bottom - top - 2);
    st.style.height = h >= 380 ? `${h}px` : "";
  }
  /** Recolhe/mostra o painel da direita (no celular/tablet abre e fecha a gaveta). */
  function toggleInspectorPanel(forceCollapse) {
    const studio = S.host?.querySelector(".bz-studio");
    if (!studio) return;
    const overlay = S.fullscreen || root.matchMedia?.("(max-width: 1180px)").matches;
    if (overlay) {
      const open = !studio.classList.contains("insp-open");
      S.inspectorOpen = open;
      S.inspForce = open;
      studio.classList.toggle("insp-open", open);
      if (open) renderInspector();
      return;
    }
    S.inspCollapsed = forceCollapse == null ? !S.inspCollapsed : Boolean(forceCollapse);
    try { localStorage.setItem("myplan-bz-insp-collapsed", S.inspCollapsed ? "1" : "0"); } catch {}
    studio.classList.toggle("insp-collapsed", S.inspCollapsed);
    const hit = cur();
    if (hit) updateToolbar(hit);
    requestAnimationFrame(() => { renderMinimap(); renderMinimapViewport(); });
  }

  function setFullscreen(on) {
    S.fullscreen = Boolean(on);
    const studio = S.host?.querySelector(".bz-studio");
    document.documentElement.classList.toggle("bz-fs-lock", S.fullscreen);
    if (!studio) return;
    studio.classList.toggle("bz-fullscreen", S.fullscreen);
    fitStudioHeight();
    const hit = cur();
    if (hit) updateToolbar(hit);
    requestAnimationFrame(() => { fitView(); renderMinimap(); });
  }

  const pointers = new Map();
  let pinch = null;
  function onPointerDown(e) {
    const hit = cur();
    if (!hit || e.target.closest(".bz-inline")) return;
    if (inline) finishInline(true);
    closePopover();
    const vp = e.currentTarget;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom: S.zoom };
      S.drag = null;
      return;
    }
    if (e.pointerType === "mouse" && e.button !== 0 && e.button !== 1) return;
    const viewer = isViewer(hit.tr);
    const start = { x: e.clientX, y: e.clientY, before: snapshot(hit.d), prevTasks: taskIds(hit.d), moved: false };
    const handle = e.target.closest("[data-handle]");
    const bend = e.target.closest("[data-bend]");
    const resize = e.target.closest("[data-resize-lane]");
    const nodeEl = e.target.closest("[data-node]");
    const edgeEl = e.target.closest("[data-edge]");
    const laneEl = e.target.closest("[data-lane-hdr]");
    const poolEl = e.target.closest("[data-pool-hdr]");
    if (S.space || (e.pointerType === "mouse" && e.button === 1)) {
      S.drag = Object.assign(start, { kind: "pan", panX: S.panX, panY: S.panY });
    } else if (handle && !viewer && !S.sim) {
      S.drag = Object.assign(start, { kind: "handle", nodeId: handle.dataset.nodeH, dir: handle.dataset.handle });
    } else if (bend && !viewer) {
      const ed = hit.d.edges.find(x => x.id === bend.dataset.bend);
      S.drag = Object.assign(start, { kind: "bend", edgeId: bend.dataset.bend, bend0: ed ? ed.bend || 0 : 0 });
    } else if (resize && !viewer) {
      const l = hit.d.lanes.find(x => x.id === resize.dataset.resizeLane);
      S.drag = Object.assign(start, { kind: "lane", laneId: resize.dataset.resizeLane, size0: l ? l.size : K().LANE_DEFAULT });
    } else if (nodeEl) {
      const n = hit.d.nodes.find(x => x.id === nodeEl.dataset.node);
      S.sel = { kind: "node", id: nodeEl.dataset.node };
      if (S.sim || !n) { S.drag = Object.assign(start, { kind: "none" }); paint(); return; }
      S.drag = Object.assign(start, { kind: viewer ? "none" : "node", nodeId: n.id, lc0: K().logicalCenter(hit.d, n) });
      paint();
    } else if (edgeEl) {
      S.sel = { kind: "edge", id: edgeEl.dataset.edge };
      S.drag = Object.assign(start, { kind: "none" });
      paint();
    } else if (laneEl) {
      S.sel = { kind: "lane", id: laneEl.dataset.laneHdr };
      S.drag = Object.assign(start, { kind: "none" });
      paint();
    } else if (poolEl) {
      S.sel = { kind: "pool", id: "pool" };
      S.drag = Object.assign(start, { kind: "none" });
      paint();
    } else {
      S.drag = Object.assign(start, { kind: "pan", panX: S.panX, panY: S.panY, clear: true });
    }
    S.inspectorOpen = true;
    try { vp.setPointerCapture(e.pointerId); } catch {}
    vp.focus({ preventScroll: true });
  }
  let raf = 0;
  function onPointerMove(e) {
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const r = e.currentTarget.getBoundingClientRect();
      zoomAt(pinch.zoom * dist / Math.max(1, pinch.dist), (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
      return;
    }
    const dr = S.drag;
    if (!dr) return;
    const dx = e.clientX - dr.x, dy = e.clientY - dr.y;
    if (!dr.moved && Math.hypot(dx, dy) < 4) return;
    dr.moved = true;
    const hit = cur();
    if (!hit) return;
    const d = hit.d;
    if (dr.kind === "pan") {
      S.panX = dr.panX + dx; S.panY = dr.panY + dy;
      applyTransform();
      return;
    }
    if (dr.kind === "node") {
      const n = d.nodes.find(x => x.id === dr.nodeId);
      if (!n) return;
      const sc0 = K().toScreen(d, dr.lc0);
      let cx = sc0.x + dx / S.zoom, cy = sc0.y + dy / S.zoom;
      // guias magnéticas: alinha ao centro de outros blocos
      S.guides = [];
      const th = 7 / S.zoom;
      let bestX = null, bestY = null;
      d.nodes.forEach(o => {
        if (o.id === n.id) return;
        const b = K().screenBox(d, o);
        if (Math.abs(b.cx - cx) < th && (bestX == null || Math.abs(b.cx - cx) < Math.abs(bestX - cx))) bestX = b.cx;
        if (Math.abs(b.cy - cy) < th && (bestY == null || Math.abs(b.cy - cy) < Math.abs(bestY - cy))) bestY = b.cy;
      });
      if (bestX != null) { cx = bestX; S.guides.push({ axis: "x", v: cx }); }
      if (bestY != null) { cy = bestY; S.guides.push({ axis: "y", v: cy }); }
      const L = K().fromScreen(d, { x: cx, y: cy });
      const lh = K().laneAt(d, L.y);
      if (lh) {
        n.laneId = lh.lane.id;
        n.y = Math.round(Math.max(24, Math.min(lh.lane.size - 24, L.y - lh.start)));
      }
      n.x = Math.round(Math.max(30, L.x - K().contentOffset()));
      schedulePaint();
      return;
    }
    if (dr.kind === "bend") {
      const e2 = d.edges.find(x => x.id === dr.edgeId);
      if (!e2) return;
      const along = d.orientation === "vertical" ? dy : dx;
      e2.bend = Math.round(dr.bend0 + along / S.zoom);
      schedulePaint();
      return;
    }
    if (dr.kind === "lane") {
      const l = d.lanes.find(x => x.id === dr.laneId);
      if (!l) return;
      const cross = d.orientation === "vertical" ? dx : dy;
      l.size = Math.round(Math.max(K().LANE_MIN, Math.min(2400, dr.size0 + cross / S.zoom)));
      schedulePaint();
      return;
    }
    if (dr.kind === "handle") {
      const n = d.nodes.find(x => x.id === dr.nodeId);
      if (!n) return;
      const b = K().screenBox(d, n);
      const p = toWorld(e.clientX, e.clientY);
      S.tempLine = { x1: b.cx, y1: b.cy, x2: p.x, y2: p.y };
      schedulePaint();
    }
  }
  function schedulePaint() {
    if (raf) return;
    raf = requestAnimationFrame(() => { raf = 0; paint({ keepInspector: true }); });
  }
  function onPointerUp(e) {
    pointers.delete(e.pointerId);
    if (pinch) { if (pointers.size < 2) pinch = null; return; }
    const dr = S.drag;
    S.drag = null;
    if (!dr) return;
    const hit = cur();
    if (!hit) return;
    S.guides = [];
    S.tempLine = null;
    if (dr.kind === "pan") {
      if (!dr.moved && dr.clear) { S.sel = null; paint(); }
      return;
    }
    if (dr.kind === "handle") {
      if (!dr.moved) { quickCreate(dr.nodeId, dr.dir, "task"); return; }
      const under = document.elementFromPoint(e.clientX, e.clientY)?.closest?.("[data-node]");
      const targetId = under?.dataset.node;
      if (targetId && targetId !== dr.nodeId) {
        commit(d => {
          if (d.edges.some(x => x.from === dr.nodeId && x.to === targetId)) return false;
          d.edges.push(K().createEdge(dr.nodeId, targetId));
          return true;
        }, { before: dr.before });
        paint();
      } else if (!targetId) {
        let created = null;
        const p = toWorld(e.clientX, e.clientY);
        commit(d => {
          const L = K().fromScreen(d, p);
          const lh = K().laneAt(d, L.y);
          if (!lh) return false;
          created = K().createNode("task", { laneId: lh.lane.id, x: Math.max(40, Math.round(L.x - K().contentOffset())), y: Math.max(30, Math.round(L.y - lh.start)), label: T("bizagi.node.newTask", "Nova tarefa") });
          d.nodes.push(created);
          d.edges.push(K().createEdge(dr.nodeId, created.id));
          return true;
        }, { before: dr.before });
        if (created) { S.sel = { kind: "node", id: created.id }; paint(); startInlineEdit("node", created.id); }
      } else paint();
      return;
    }
    if (dr.moved && (dr.kind === "node" || dr.kind === "bend" || dr.kind === "lane")) {
      commit(() => true, { before: dr.before, prevTaskIds: dr.prevTasks });
    }
  }
  function onDblClick(e) {
    const hit = cur();
    if (!hit || isViewer(hit.tr) || S.sim) return;
    const nodeEl = e.target.closest("[data-node]");
    const edgeEl = e.target.closest("[data-edge]");
    const laneEl = e.target.closest("[data-lane-hdr]");
    const poolEl = e.target.closest("[data-pool-hdr]");
    if (e.target.closest("[data-handle]")) return;
    if (nodeEl) { startInlineEdit("node", nodeEl.dataset.node); return; }
    if (edgeEl) { startInlineEdit("edge", edgeEl.dataset.edge); return; }
    if (laneEl) { startInlineEdit("lane", laneEl.dataset.laneHdr); return; }
    if (poolEl) { startInlineEdit("pool", "pool"); return; }
    // duplo clique no vazio: nova tarefa ali
    dropFromPalette("task", e.clientX, e.clientY);
  }
  function onWheel(e) {
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    if (e.ctrlKey || e.metaKey) {
      zoomAt(S.zoom * Math.exp(-e.deltaY * 0.0022), e.clientX - r.left, e.clientY - r.top);
    } else {
      S.panX -= e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
      S.panY -= e.shiftKey && !e.deltaX ? 0 : e.deltaY;
      applyTransform();
    }
  }
  function onKey(e) {
    if (e.target.closest("input,textarea,select")) return;
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    if ((k === "enter" || k === " ") && e.target.closest("button,a,summary")) return;
    if (mod && k === "z" && !e.shiftKey) { e.preventDefault(); undo(); return; }
    if (mod && (k === "y" || (k === "z" && e.shiftKey))) { e.preventDefault(); redo(); return; }
    if (k === "delete" || k === "backspace") { if (S.sel && !S.sim) { e.preventDefault(); deleteSelection(); } return; }
    if (S.sim && !mod) {
      if (k === "arrowright") { e.preventDefault(); simAdvance(); return; }
      if (k === "arrowleft") { e.preventDefault(); simBack(); return; }
      if (k === "h") { e.preventDefault(); setSimBarHidden(!S.sim.barHidden); return; }
      if (k === " ") { e.preventDefault(); toggleSimAuto(); return; }
    }
    if (k === "escape") { if (S.sim) stopSim(); else if (S.fullscreen) setFullscreen(false); else { S.sel = null; paint(); } return; }
    if ((k === "enter" || k === "f2") && S.sel) { e.preventDefault(); startInlineEdit(S.sel.kind, S.sel.id); return; }
    if (k === " " && !S.space) {
      S.space = true;
      e.preventDefault();
      S.host.querySelector(".bz-viewport")?.classList.add("panning");
      const up = ev => { if (ev.key === " ") { S.space = false; S.host?.querySelector(".bz-viewport")?.classList.remove("panning"); root.removeEventListener("keyup", up); } };
      root.addEventListener("keyup", up);
      return;
    }
    if (!mod && (k === "+" || k === "=")) { zoomAt(S.zoom * 1.2); return; }
    if (!mod && k === "-") { zoomAt(S.zoom / 1.2); return; }
    if (!mod && k === "0") { fitView(); return; }
    if (S.sel?.kind === "node" && ["arrowleft", "arrowright", "arrowup", "arrowdown"].includes(k) && !S.sim) {
      e.preventDefault();
      const step = e.shiftKey ? 40 : 10;
      commit(d => {
        const n = d.nodes.find(x => x.id === S.sel.id);
        if (!n) return false;
        const V = d.orientation === "vertical";
        const dxs = k === "arrowleft" ? -step : k === "arrowright" ? step : 0;
        const dys = k === "arrowup" ? -step : k === "arrowdown" ? step : 0;
        const dl = V ? { x: dys, y: dxs } : { x: dxs, y: dys };
        n.x = Math.max(30, n.x + dl.x);
        const lane = d.lanes.find(l => l.id === n.laneId);
        n.y = Math.max(24, Math.min((lane?.size || 170) - 24, n.y + dl.y));
        return true;
      });
    }
  }

  /* ---------- simulação passo a passo ---------- */
  function simSettings(d) {
    return K().sanitizeSimSettings ? K().sanitizeSimSettings(d && d.sim) : { mode: "each", each: 1.2, total: 30 };
  }
  function startSim(opts = {}) {
    const hit = cur();
    if (!hit) return;
    if (inline) finishInline(true);
    S.sel = null;
    if (S.sim) clearTimeout(S.sim.timer);
    S.sim = { st: K().simStart(hit.d), auto: false, timer: 0, hist: [], barHidden: Boolean(S.simBarHidden), resumeAfterChoice: false };
    renderSimBar();
    paint();
    if (opts.auto) toggleSimAuto(true);
  }
  function stopSim() {
    if (!S.sim) return;
    if (S.rec) stopRecording(true);
    clearTimeout(S.sim.timer);
    S.sim = null;
    closePopover();
    const bar = S.host?.querySelector(".bz-simbar");
    if (bar) { bar.hidden = true; bar.classList.remove("is-mini"); }
    S.host?.querySelector(".bz-sim-tb")?.remove();
    S.host?.querySelector(".bz-studio")?.classList.remove("bz-sim-on");
    paint();
  }
  function simAdvance(choice) {
    const hit = cur();
    if (!hit || !S.sim) return;
    const st = S.sim.st;
    if (st.done || (st.pending && !choice)) return;
    S.sim.hist.push(JSON.stringify(st));
    if (S.sim.hist.length > 600) S.sim.hist.shift();
    K().simStep(hit.d, st, choice);
    paint();
    renderSimBar();
    if (st.pending) {
      if (S.sim.auto) toggleSimAuto(false, true);
      askSimChoice(hit, st.pending);
    } else if (st.done) {
      if (S.sim.auto) toggleSimAuto(false);
      if (S.rec) { const rec = S.rec; setTimeout(() => { if (S.rec === rec) stopRecording(true); }, 1800); }
    }
  }
  /** Volta um passo (seta ←). */
  function simBack() {
    if (!S.sim || !S.sim.hist.length) return;
    if (S.sim.auto) toggleSimAuto(false);
    closePopover();
    S.sim.st = JSON.parse(S.sim.hist.pop());
    paint();
    renderSimBar();
    const hit = cur();
    if (hit && S.sim.st.pending) askSimChoice(hit, S.sim.st.pending);
  }
  /** Tempo até o próximo passo no modo automático: do elemento atual, por elemento ou total ÷ elementos. */
  function simDelayMs() {
    const hit = cur();
    if (!hit || !S.sim) return 1200;
    const cfg = simSettings(hit.d);
    const tok = S.sim.st.tokens[0];
    const node = tok ? hit.d.nodes.find(n => n.id === tok.nodeId) : null;
    let sec = Number(node && node.simSec) > 0 ? Number(node.simSec) : 0;
    if (!sec) {
      if (cfg.mode === "total") sec = cfg.total / Math.max(1, hit.d.nodes.filter(n => K().isFlowNode(n)).length - 1);
      else sec = cfg.each;
    }
    return Math.max(150, Math.min(600000, Math.round(sec * 1000)));
  }
  function scheduleSimAuto() {
    if (!S.sim) return;
    clearTimeout(S.sim.timer);
    if (!S.sim.auto) return;
    S.sim.timer = setTimeout(() => {
      if (!S.sim || !S.sim.auto) return;
      simAdvance();
      scheduleSimAuto();
    }, simDelayMs());
  }
  function toggleSimAuto(force, resumeAfterChoice) {
    if (!S.sim) return;
    S.sim.auto = force == null ? !S.sim.auto : Boolean(force);
    S.sim.resumeAfterChoice = Boolean(resumeAfterChoice);
    if (S.sim.auto && S.sim.st.done) { startSim({ auto: true }); return; }
    scheduleSimAuto();
    renderSimBar();
  }
  function setSimBarHidden(v) {
    S.simBarHidden = Boolean(v);
    if (S.sim) S.sim.barHidden = S.simBarHidden;
    renderSimBar();
  }
  function askSimChoice(hit, pending) {
    const g = S.host.querySelector(`[data-node="${CSS.escape(pending.nodeId)}"]`);
    const gw = hit.d.nodes.find(n => n.id === pending.nodeId);
    const opts = pending.options.map(id => {
      const e = hit.d.edges.find(x => x.id === id);
      const to = hit.d.nodes.find(n => n.id === e?.to);
      return { id, label: e?.label || to?.label || typeName(to?.type) };
    });
    const pop = popover(g || null, `<div class="bz-pop-title">${ico("workflow", 14)} ${esc(gw?.label || T("bizagi.sim.decision", "Decisão"))}</div>
      <p class="muted small">${esc(T("bizagi.sim.which", "Qual caminho seguir?"))}</p>
      <div class="bz-sim-choices">${opts.map(o => `<button type="button" class="btn ${/^(sim|yes|sí|oui|ja|是)/i.test(o.label) ? "primary" : "ghost"} small" data-choice="${esc(o.id)}">${esc(o.label)}</button>`).join("")}</div>`, { cls: "bz-sim-pop" });
    pop.querySelectorAll("[data-choice]").forEach(b => {
      b.onclick = () => {
        closePopover();
        const resume = Boolean(S.sim?.resumeAfterChoice || S.rec);
        simAdvance(b.dataset.choice);
        if (resume && S.sim && !S.sim.st.done && !S.sim.st.pending) toggleSimAuto(true);
      };
    });
  }
  function openSimTiming(btn) {
    const hit = cur();
    if (!hit || !S.sim) return;
    const cfg = simSettings(hit.d);
    const pop = popover(btn, `<div class="bz-pop-title">${ico("clock", 14)} ${esc(T("bizagi.sim.timing", "Tempo do modo automático"))}</div>
      <label class="bz-check"><input type="radio" name="bzSimMode" value="each" ${cfg.mode !== "total" ? "checked" : ""}> <span>${esc(T("bizagi.sim.timingEach", "Mesmo tempo para cada elemento"))}</span></label>
      <label class="bz-field inline"><span>${esc(T("bizagi.sim.timingEachSec", "Segundos por elemento"))}</span><input type="number" min="0.2" max="60" step="0.1" data-each value="${esc(cfg.each)}"></label>
      <label class="bz-check"><input type="radio" name="bzSimMode" value="total" ${cfg.mode === "total" ? "checked" : ""}> <span>${esc(T("bizagi.sim.timingTotal", "Duração total da simulação"))}</span></label>
      <label class="bz-field inline"><span>${esc(T("bizagi.sim.timingTotalSec", "Total em segundos"))}</span><input type="number" min="2" max="3600" step="1" data-total value="${esc(cfg.total)}"></label>
      <p class="muted small">${esc(T("bizagi.sim.timingNode", "Tempo próprio de um elemento: saia da simulação, selecione-o e preencha \"Tempo na simulação automática\"."))}</p>
      <button type="button" class="btn primary small" data-apply>${esc(T("bizagi.apply", "Aplicar"))}</button>`, { cls: "bz-sim-timing-pop" });
    const pick = v => { const r = pop.querySelector(`input[name="bzSimMode"][value="${v}"]`); if (r) r.checked = true; };
    pop.querySelector("[data-each]").oninput = () => pick("each");
    pop.querySelector("[data-total]").oninput = () => pick("total");
    pop.querySelector("[data-apply]").onclick = () => {
      const next = K().sanitizeSimSettings({
        mode: pop.querySelector('input[name="bzSimMode"]:checked')?.value,
        each: pop.querySelector("[data-each]").value,
        total: pop.querySelector("[data-total]").value
      });
      closePopover();
      if (isViewer(hit.tr)) hit.d.sim = next;
      else {
        const before = snapshot(hit.d);
        hit.d.sim = next;
        commit(() => true, { before, msg: T("bizagi.sim.timingSaved", "Tempo da simulação salvo neste fluxo.") });
      }
      if (S.sim && S.sim.auto) scheduleSimAuto();
      renderSimBar();
    };
  }
  function renderSimBar() {
    const bar = S.host?.querySelector(".bz-simbar");
    const hit = cur();
    if (!bar || !hit || !S.sim) return;
    const st = S.sim.st;
    const sum = K().simSummary(hit.d, st);
    const curNode = st.tokens[0] ? hit.d.nodes.find(n => n.id === st.tokens[0].nodeId) : null;
    const canBack = S.sim.hist.length > 0;
    const canNext = !st.done && !st.pending;
    const cfg = simSettings(hit.d);
    const timingLbl = cfg.mode === "total" ? T("bizagi.sim.timingTotalShort", "{n}s no total", { n: cfg.total }) : T("bizagi.sim.timingEachShort", "{n}s por elemento", { n: cfg.each });
    const recDot = S.rec ? `<span class="bz-rec-dot" title="${esc(T("bizagi.rec.on", "Gravando"))}"></span>` : "";
    S.host.querySelector(".bz-studio")?.classList.add("bz-sim-on");
    const tbEl = S.host.querySelector(".bz-toolbar");
    let grp = tbEl ? tbEl.querySelector(".bz-sim-tb") : null;
    let target = bar;
    if (S.sim.barHidden && tbEl) {
      bar.hidden = true;
      bar.classList.remove("is-mini");
      bar.innerHTML = "";
      if (!grp) { grp = document.createElement("div"); grp.className = "bz-tb-group bz-sim-tb"; grp.setAttribute("role", "group"); grp.setAttribute("aria-label", T("bizagi.sim.title", "Simulação")); tbEl.appendChild(grp); }
      target = grp;
      grp.innerHTML = `<span class="bz-tb-sep"></span>${recDot}
        <button type="button" class="bz-tb-btn bz-sim-mini-btn" data-sim="back" ${canBack ? "" : "disabled"} title="${esc(T("bizagi.sim.prev", "Passo anterior (←)"))}" aria-label="${esc(T("bizagi.sim.prev", "Passo anterior (←)"))}">${ico("prev", 16)}</button>
        <span class="bz-sim-mini-step" title="${esc(T("bizagi.sim.step", "Passo {n}", { n: st.steps }))}">${st.steps}</span>
        <button type="button" class="bz-tb-btn bz-sim-mini-btn" data-sim="step" ${canNext ? "" : "disabled"} title="${esc(T("bizagi.sim.next", "Próximo passo"))} (→)" aria-label="${esc(T("bizagi.sim.next", "Próximo passo"))}">${ico("next", 16)}</button>
        <button type="button" class="bz-tb-btn bz-sim-mini-btn" data-sim="auto" title="${esc(S.sim.auto ? T("bizagi.sim.pause", "Pausar") : T("bizagi.sim.auto", "Automático"))} (${esc(T("bizagi.key.space", "Espaço"))})" aria-label="${esc(S.sim.auto ? T("bizagi.sim.pause", "Pausar") : T("bizagi.sim.auto", "Automático"))}">${ico(S.sim.auto ? "pause" : "play", 15)}</button>
        <button type="button" class="bz-tb-btn bz-sim-mini-btn" data-sim="showbar" title="${esc(T("bizagi.sim.showBar", "Mostrar barra (H)"))}" aria-label="${esc(T("bizagi.sim.showBar", "Mostrar barra (H)"))}">${ico("eye", 15)}</button>`;
    } else {
      grp?.remove();
      bar.hidden = false;
      bar.classList.remove("is-mini");
      bar.innerHTML = `<div class="bz-sim-info">
          <b>${recDot}${ico("play", 14)} ${esc(T("bizagi.sim.title", "Simulação"))}</b>
          <span>${esc(T("bizagi.sim.step", "Passo {n}", { n: st.steps }))}</span>
          <span>${ico("clock", 13)} ${esc(T("bizagi.sim.time", "Tempo acumulado: {n} dia(s)", { n: Math.round(sum.total * 10) / 10 }))}</span>
          ${curNode && !st.done ? `<span class="bz-sim-cur">${esc(curNode.label || typeName(curNode.type))}</span>` : ""}
          ${st.done ? `<span class="bz-sim-done">${ico("check", 13)} ${esc(T("bizagi.sim.finished", "Fluxo concluído: {t} tarefa(s) executada(s)", { t: sum.tasksVisited }))}${sum.bottleneck ? ` · ${esc(T("bizagi.sim.bottleneck", "Gargalo: {name} ({n}d)", { name: sum.bottleneck.label, n: sum.bottleneck.duration }))}` : ""}</span>` : ""}
          <small class="bz-sim-keys muted">${esc(T("bizagi.sim.keys", "← → passos · Espaço automático · H ocultar barra"))}</small>
        </div>
        <div class="bz-sim-actions">
          <button type="button" class="btn ghost small" data-sim="back" ${canBack ? "" : "disabled"} title="${esc(T("bizagi.sim.prev", "Passo anterior (←)"))}">${ico("prev", 14)} ${esc(T("bizagi.sim.back", "Voltar"))}</button>
          <button type="button" class="btn primary small" data-sim="step" ${canNext ? "" : "disabled"} title="${esc(T("bizagi.sim.next", "Próximo passo"))} (→)">${ico("stepFwd", 14)} ${esc(T("bizagi.sim.next", "Próximo passo"))}</button>
          <button type="button" class="btn ghost small" data-sim="auto">${ico(S.sim.auto ? "pause" : "play", 14)} ${esc(S.sim.auto ? T("bizagi.sim.pause", "Pausar") : T("bizagi.sim.auto", "Automático"))}</button>
          <button type="button" class="btn ghost small" data-sim="timing" title="${esc(T("bizagi.sim.timing", "Tempo do modo automático"))}">${ico("clock", 14)} ${esc(timingLbl)}</button>
          <button type="button" class="btn ${S.rec ? "danger" : "ghost"} small" data-sim="rec" title="${esc(T("bizagi.rec.hint", "Grava só a área do fluxo em vídeo MP4, com a simulação automática do início ao fim"))}">${ico(S.rec ? "stop" : "video", 14)} ${esc(S.rec ? T("bizagi.rec.stop", "Parar e salvar vídeo") : T("bizagi.rec.start", "Gravar MP4"))}</button>
          <button type="button" class="btn ghost small" data-sim="restart">${ico("restart", 14)} ${esc(T("bizagi.sim.restart", "Reiniciar"))}</button>
          <button type="button" class="btn ghost small" data-sim="hidebar" title="${esc(T("bizagi.sim.hideBar", "Ocultar barra (H)"))}" aria-label="${esc(T("bizagi.sim.hideBar", "Ocultar barra (H)"))}">${ico("eyeOff", 14)}</button>
          <button type="button" class="btn ghost small" data-sim="exit">${ico("x", 14)} ${esc(T("bizagi.sim.exit", "Sair"))}</button>
        </div>`;
    }
    target.querySelectorAll("[data-sim]").forEach(b => {
      b.onclick = () => {
        const a = b.dataset.sim;
        if (a === "step") simAdvance();
        else if (a === "back") simBack();
        else if (a === "auto") toggleSimAuto();
        else if (a === "timing") openSimTiming(b);
        else if (a === "rec") { if (S.rec) stopRecording(true); else startRecording(); }
        else if (a === "restart") { if (S.rec) stopRecording(true); startSim(); }
        else if (a === "hidebar") setSimBarHidden(true);
        else if (a === "showbar") setSimBarHidden(false);
        else stopSim();
      };
    });
  }

  /* ---------- v121: gravar a simulação em vídeo (somente a área do fluxo) ---------- */
  function pickVideoMime() {
    if (typeof MediaRecorder === "undefined") return "";
    const list = ["video/mp4;codecs=avc1.42E01E", "video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
    return list.find(t => { try { return MediaRecorder.isTypeSupported(t); } catch { return false; } }) || "";
  }
  function startRecording() {
    const hit = cur();
    if (!hit || S.rec) return;
    const mime = pickVideoMime();
    const probe = document.createElement("canvas");
    if (!mime || typeof probe.captureStream !== "function") {
      toast(T("bizagi.rec.unsupported", "Este navegador não grava vídeo. Use o Chrome ou o Edge atualizados."));
      return;
    }
    startSim();
    const th = theme();
    const bg = K().PALETTES[th].canvas;
    const MARG = 28;
    const first = buildSvg(hit.d, { theme: th, sim: S.sim.st, margin: MARG, bg });
    const m = first.match(/width="([\d.]+)" height="([\d.]+)"/);
    const W = Number(m && m[1]) || 1280, H = Number(m && m[2]) || 720;
    const CAP = 54;
    const scale = Math.max(0.4, Math.min(2, 1920 / W, 1920 / (H + CAP)));
    const cw = Math.max(2, Math.round((W * scale) / 2) * 2);
    const chH = Math.max(2, Math.round(((H + CAP) * scale) / 2) * 2);
    const cv = document.createElement("canvas");
    cv.width = cw; cv.height = chH;
    const ctx = cv.getContext("2d");
    const rec = { cv, ctx, img: null, dirty: true, loading: false, chunks: [], mime, stopped: false, timer: 0, save: true, title: hit.d.title || "" };
    S.rec = rec;
    const loadFrame = () => {
      if (S.rec !== rec || rec.loading || !rec.dirty) return;
      const h = cur();
      if (!h || !S.sim) return;
      rec.dirty = false;
      rec.loading = true;
      const svg = buildSvg(h.d, { theme: th, sim: S.sim.st, margin: MARG, bg });
      const img = new Image();
      const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
      img.onload = () => { rec.img = img; rec.loading = false; URL.revokeObjectURL(url); };
      img.onerror = () => { rec.loading = false; URL.revokeObjectURL(url); };
      img.src = url;
    };
    const dark = th === "dark";
    const draw = () => {
      if (rec.stopped) return;
      loadFrame();
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, cw, chH);
      if (rec.img) ctx.drawImage(rec.img, 0, 0, W * scale, H * scale);
      const y0 = Math.round(H * scale);
      ctx.fillStyle = dark ? "#0B1220" : "#FFFFFF";
      ctx.fillRect(0, y0, cw, chH - y0);
      ctx.fillStyle = dark ? "#334155" : "#E2E8F0";
      ctx.fillRect(0, y0, cw, Math.max(1, Math.round(scale)));
      const st = S.sim && S.sim.st;
      const h = cur();
      const curN = st && st.tokens[0] && h ? h.d.nodes.find(n => n.id === st.tokens[0].nodeId) : null;
      const fs = Math.round(17 * scale);
      const midY = y0 + (chH - y0) / 2;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.font = `700 ${fs}px Outfit, 'Segoe UI', Arial, sans-serif`;
      ctx.fillStyle = dark ? "#F1F5F9" : "#0F172A";
      ctx.fillText(String(rec.title).slice(0, 70), Math.round(16 * scale), midY);
      const stepTxt = !st ? "" : st.done ? T("bizagi.rec.done", "Fluxo concluído") : `${T("bizagi.sim.step", "Passo {n}", { n: st.steps })}${curN ? ` · ${curN.label || typeName(curN.type)}` : ""}`;
      ctx.textAlign = "right";
      ctx.font = `600 ${Math.round(fs * 0.9)}px Outfit, 'Segoe UI', Arial, sans-serif`;
      ctx.fillStyle = (h && h.d.palette && h.d.palette.sim && h.d.palette.sim.stroke) || K().PALETTES[th].sim;
      ctx.fillText(stepTxt.slice(0, 80), cw - Math.round(16 * scale), midY);
      rec.timer = setTimeout(draw, 1000 / 30);
    };
    let mr;
    try {
      const stream = cv.captureStream(30);
      mr = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6000000 });
    } catch {
      S.rec = null;
      toast(T("bizagi.rec.unsupported", "Este navegador não grava vídeo. Use o Chrome ou o Edge atualizados."));
      return;
    }
    rec.mr = mr;
    mr.ondataavailable = ev => { if (ev.data && ev.data.size) rec.chunks.push(ev.data); };
    mr.onstop = () => {
      try { mr.stream.getTracks().forEach(t => t.stop()); } catch {}
      if (!rec.save) return;
      const type = mime.split(";")[0];
      const blob = new Blob(rec.chunks, { type });
      if (!blob.size) { toast(T("bizagi.rec.empty", "Nada foi gravado.")); return; }
      const ext = type.includes("mp4") ? "mp4" : "webm";
      const base = String(rec.title || "fluxo").replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 80) || "fluxo";
      downloadBlob(blob, `${base} - ${T("bizagi.rec.fileSuffix", "simulacao")}.${ext}`);
      toast(ext === "mp4" ? T("bizagi.rec.saved", "Vídeo MP4 da simulação salvo.") : T("bizagi.rec.savedWebm", "Vídeo salvo em WebM (este navegador não grava MP4)."));
    };
    draw();
    toast(T("bizagi.rec.started", "Gravando a simulação… o vídeo é salvo ao chegar no fim."));
    setTimeout(() => {
      if (S.rec !== rec) return;
      try { mr.start(500); } catch { stopRecording(false); return; }
      toggleSimAuto(true);
    }, 500);
    renderSimBar();
  }
  function stopRecording(save) {
    const rec = S.rec;
    if (!rec) return;
    S.rec = null;
    rec.save = save !== false;
    // último quadro fica na tela por um instante antes de encerrar
    setTimeout(() => {
      rec.stopped = true;
      clearTimeout(rec.timer);
      try { if (rec.mr && rec.mr.state !== "inactive") rec.mr.stop(); else if (rec.save) toast(T("bizagi.rec.empty", "Nada foi gravado.")); } catch {}
    }, 350);
    renderSimBar();
  }

  /* ---------- materializar no cronograma ---------- */
  /** v121: novo cartão que representa o fluxo inteiro (as tarefas viram itens do Checklist via sincronização). */
  function newFlowCard(tr0, d, opts = {}) {
    const data = dataOf(tr0);
    if (!Array.isArray(data.activities)) data.activities = [];
    const cols = (C().getMergedColumns?.() || data.columns || []).filter(c => c && c.id);
    const columnId = opts.columnId || (cols[0] && cols[0].id) || "";
    const startDate = opts.start || new Date().toISOString().slice(0, 10);
    const who = [...new Set((d.lanes || []).map(l => String(l.assignee || "").trim()).filter(Boolean))];
    const card = {
      id: uidFn(), type: "Tarefa", columnId, order: data.activities.filter(a => a && a.columnId === columnId).length,
      name: String(opts.name || d.title || T("bizagi.newTitle", "Novo fluxo")).slice(0, 200), start: startDate, end: opts.end || startDate,
      priority: "Média", progress: 0, completed: false, client: "",
      assignee: who[0] || "", assigneesList: who.map(n => ({ name: n, travels: false, travelMode: "", travelStart: "", travelEnd: "" })),
      location: "", coverColor: "", labels: [], tags: [], finDirection: "none", amount: 0, actualAmount: 0, finStatus: "Previsto",
      subtasks: [], notes: `${d.subtitle ? `${d.subtitle}\n\n` : ""}${T("bizagi.single.note", "Cartão do fluxo Bizagi \"{name}\": cada tarefa do fluxo é um item deste Checklist.", { name: d.title || "" })}`,
      attachments: [], deps: [], createdAt: new Date().toISOString(), bizagiFlowId: d.id
    };
    data.activities.push(card);
    return card;
  }

  /* ---------- materializar no cronograma ---------- */
  function materializeDialog() {
    const hit = cur();
    if (!hit || isViewer(hit.tr)) return;
    const data = dataOf(hit.tr);
    const cols = (C().getMergedColumns?.() || data.columns || []).filter(c => c && c.id);
    const today = new Date().toISOString().slice(0, 10);
    const plan = K().materializePlan(hit.d, { startDate: today });
    if (!plan.length) return toast(T("bizagi.gantt.noTasks", "Adicione tarefas ao fluxo antes de gerar cartões."));
    const linked = hit.d.cardId ? findCard(hit.d.cardId) : null;
    const nameOf = id => (plan.find(p => p.nodeId === id) || {}).name || "";
    const typeList = (() => {
      const isPro = (data.mode || "professional") !== "personal";
      const src = isPro ? (root.MyPlanPro?.getAllProTypes?.() || root.PRO_ACTIVITY_TYPES || {}) : (root.ACTIVITY_TYPES || {});
      const arr = Object.values(src).filter(t => t && t.id).map(t => ({ id: String(t.id), label: String(t.short || t.label || t.id).trim() }));
      return arr.length ? arr : [{ id: "Tarefa", label: "Tarefa" }];
    })();
    const defType = typeList.some(t => t.id === "Tarefa") ? "Tarefa" : typeList[0].id;
    const typeOpts = sel => typeList.map(t => `<option value="${esc(t.id)}"${t.id === sel ? " selected" : ""}>${esc(t.label)}</option>`).join("");
    const depTypes = [["FS", T("bizagi.gantt.typeFS", "Término → Início")], ["SS", T("bizagi.gantt.typeSS", "Início → Início")], ["FF", T("bizagi.gantt.typeFF", "Término → Término")]];
    const rows = plan.map(p => {
      const has = p.cardId && findCard(p.cardId);
      return `<tr data-row="${esc(p.nodeId)}">
        <td><input type="checkbox" data-inc ${has ? "" : "checked"} aria-label="${esc(T("bizagi.gantt.include", "Gerar este cartão"))}"></td>
        <td><input type="text" data-name value="${esc(p.name)}" maxlength="200" aria-label="${esc(T("bizagi.gantt.cardName", "Nome do cartão"))}">${has ? `<small class="muted">${esc(T("bizagi.gantt.exists", "Já tem cartão"))}</small>` : ""}</td>
        <td class="bz-mt-who">${esc(p.assignee ? resolveName(p.assignee) : "—")}</td>
        <td><select data-ctype aria-label="${esc(T("bizagi.gantt.cardType", "Tipo do cartão"))}">${typeOpts(defType)}</select></td>
        <td><select data-dep aria-label="${esc(T("bizagi.gantt.dep", "Dependência"))}">
          <option value="auto">${esc(p.preds.length ? T("bizagi.gantt.depAuto", "Do fluxo: {list}", { list: p.preds.map(nameOf).join(", ").slice(0, 70) }) : T("bizagi.gantt.depAutoNone", "Do fluxo (primeira etapa)"))}</option>
          <option value="none">${esc(T("bizagi.gantt.depNone", "Sem dependência"))}</option>
          ${plan.filter(q => q.nodeId !== p.nodeId).map(q => `<option value="${esc(q.nodeId)}">${esc(T("bizagi.gantt.depAfter", "Depois de: {name}", { name: q.name.slice(0, 50) }))}</option>`).join("")}
        </select></td>
        <td><select data-type aria-label="${esc(T("bizagi.gantt.depType", "Tipo"))}">${depTypes.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join("")}</select></td>
        <td><input type="number" data-lag value="0" min="-60" max="365" step="1" aria-label="${esc(T("bizagi.gantt.lag", "Folga (dias)"))}"></td>
      </tr>`;
    }).join("");
    const nTasks = plan.length;
    const dlg = openDialog({
      title: T("bizagi.gantt.title2", "Gerar cartões do fluxo"), icon: "gantt", wide: true, cls: "bz-mt-dlg",
      body: `<div class="bz-seg bz-mt-mode" role="group" aria-label="${esc(T("bizagi.gantt.modeLabel", "Como salvar"))}">
          <button type="button" data-mode="steps" class="on">${ico("cards", 14)} ${esc(T("bizagi.gantt.modeSteps", "Um cartão por passo"))}</button>
          <button type="button" data-mode="single">${ico("card", 14)} ${esc(T("bizagi.gantt.modeSingle", "Fluxo inteiro em um cartão"))}</button>
        </div>
        <div class="bz-mt-dest-wrap" data-dest-wrap>
          <span class="bz-mt-dest-lbl">${esc(T("bizagi.newProj.where", "Onde criar os cartões"))}</span>
          <div class="bz-seg bz-mt-dest" role="group" aria-label="${esc(T("bizagi.newProj.where", "Onde criar os cartões"))}">
            <button type="button" data-dest="here" class="on">${ico("cards", 14)} ${esc(T("bizagi.newProj.here", "Neste projeto"))}</button>
            <button type="button" data-dest="new">${ico("plus", 14)} ${esc(T("bizagi.newProj.new", "Em um projeto novo"))}</button>
          </div>
          <label class="bz-field" data-newproj-field hidden><span>${esc(T("bizagi.newProj.name", "Nome do projeto novo"))}</span><input type="text" data-newproj-name value="${esc(hit.d.title || "")}" maxlength="160"></label>
          <p class="muted small" data-newproj-hint hidden>${esc(T("bizagi.newProj.hint", "O projeto novo recebe uma cópia deste fluxo e um cartão por tarefa. O fluxo daqui continua igual."))}</p>
        </div>
        <div class="bz-grid2"><label class="bz-field"><span>${esc(T("bizagi.gantt.start", "Início do cronograma"))}</span><input type="date" data-start value="${today}"></label>
        <label class="bz-field" data-deftype-field><span>${esc(T("bizagi.gantt.defType", "Tipo dos cartões (padrão)"))}</span><select data-deftype>${typeOpts(defType)}</select></label>
        <label class="bz-field" data-col-field><span>${esc(T("bizagi.gantt.column", "Lista do Quadro"))}</span><select data-col>${cols.map(c => `<option value="${esc(c.id)}">${esc(c.title || c.name || c.id)}</option>`).join("")}</select></label></div>
        <div data-pane="steps">
          <p class="bz-dlg-text">${esc(T("bizagi.gantt.textSteps", "Cada tarefa vira um cartão no Quadro/Gantt, atribuído ao responsável da raia. Ajuste o nome e como cada cartão depende dos outros antes de salvar."))}</p>
          <div class="bz-mt-quick">
            <button type="button" class="btn ghost small" data-all-deps="auto">${ico("link", 13)} ${esc(T("bizagi.gantt.allAuto", "Todas com as dependências do fluxo"))}</button>
            <button type="button" class="btn ghost small" data-all-deps="none">${ico("x", 13)} ${esc(T("bizagi.gantt.allNone", "Nenhuma dependência"))}</button>
          </div>
          <div class="bz-mt-table-wrap"><table class="bz-mt-table">
            <thead><tr><th></th><th>${esc(T("bizagi.gantt.cardName", "Nome do cartão"))}</th><th>${esc(T("bizagi.gantt.who", "Responsável"))}</th><th>${esc(T("bizagi.gantt.cardType", "Tipo do cartão"))}</th><th>${esc(T("bizagi.gantt.dep", "Dependência"))}</th><th>${esc(T("bizagi.gantt.depType", "Tipo"))}</th><th>${esc(T("bizagi.gantt.lag", "Folga (dias)"))}</th></tr></thead>
            <tbody>${rows}</tbody></table></div>
          <p class="muted small" data-count></p>
        </div>
        <div data-pane="single" hidden>
          <p class="bz-dlg-text">${esc(T("bizagi.gantt.textSingle", "O fluxo inteiro vira um único cartão e cada tarefa vira um item do Checklist dele. Os dois ficam sincronizados: marcar no cartão marca no fluxo, e tarefas novas entram no Checklist."))}</p>
          ${linked ? `<p class="bz-sync-note">${ico("sync", 13)} ${esc(T("bizagi.gantt.alreadyLinked", "Este fluxo já está vinculado ao cartão \"{name}\" — o Checklist dele já acompanha as tarefas.", { name: linked.card.name || "" }))}</p>`
            : `<label class="bz-field"><span>${esc(T("bizagi.gantt.cardName", "Nome do cartão"))}</span><input type="text" data-single-name value="${esc(hit.d.title || "")}" maxlength="200"></label>
          <p class="muted small">${esc(T("bizagi.gantt.singleCount", "{n} tarefa(s) viram itens do Checklist.", { n: nTasks }))}</p>`}
        </div>`,
      footer: `<button type="button" class="btn ghost" data-dlg-close>${esc(T("bizagi.cancel", "Cancelar"))}</button><button type="button" class="btn primary" data-ok>${ico("gantt", 15)} <span data-ok-lbl>${esc(T("bizagi.gantt.go", "Gerar cartões"))}</span></button>`
    });
    let mode = "steps";
    const okBtn = dlg.querySelector("[data-ok]");
    const okLbl = dlg.querySelector("[data-ok-lbl]");
    const updCount = () => {
      const n = dlg.querySelectorAll("tr[data-row] [data-inc]:checked").length;
      const c = dlg.querySelector("[data-count]");
      if (c) c.textContent = T("bizagi.gantt.count", "{n} cartão(ões) serão criados ou vinculados.", { n });
      if (mode === "steps") okBtn.disabled = n === 0;
    };
    const setMode = m => {
      mode = m;
      dlg.querySelectorAll("[data-mode]").forEach(b => b.classList.toggle("on", b.dataset.mode === m));
      dlg.querySelector('[data-pane="steps"]').hidden = m !== "steps";
      dlg.querySelector('[data-pane="single"]').hidden = m !== "single";
      okLbl.textContent = m === "single" ? (linked ? T("bizagi.openCard", "Abrir cartão vinculado") : T("bizagi.gantt.goSingle", "Criar cartão do fluxo")) : T("bizagi.gantt.go", "Gerar cartões");
      okBtn.disabled = false;
      if (m === "steps") updCount();
    };
    dlg.querySelectorAll("[data-mode]").forEach(b => { b.onclick = () => { setMode(b.dataset.mode); applyDest(); }; });
    let dest = "here";
    const applyDest = () => {
      const isNew = dest === "new" && mode === "steps";
      dlg.querySelectorAll("[data-dest]").forEach(b => b.classList.toggle("on", b.dataset.dest === dest));
      const f = dlg.querySelector("[data-newproj-field]"); if (f) f.hidden = !isNew;
      const h = dlg.querySelector("[data-newproj-hint]"); if (h) h.hidden = !isNew;
      const cf = dlg.querySelector("[data-col-field]"); if (cf) cf.hidden = isNew;
      const dw = dlg.querySelector("[data-dest-wrap]"); if (dw) dw.hidden = mode !== "steps";
      const df = dlg.querySelector("[data-deftype-field]"); if (df) df.hidden = mode !== "steps";
      if (mode === "steps") okLbl.textContent = isNew ? T("bizagi.newProj.go", "Criar projeto") : T("bizagi.gantt.go", "Gerar cartões");
    };
    dlg.querySelectorAll("[data-dest]").forEach(b => { b.onclick = () => { dest = b.dataset.dest; applyDest(); }; });
    const defSel = dlg.querySelector("[data-deftype]");
    dlg.querySelectorAll("[data-ctype]").forEach(sel => { sel.addEventListener("change", () => { sel.dataset.touched = "1"; }); });
    if (defSel) defSel.onchange = () => dlg.querySelectorAll("[data-ctype]").forEach(sel => { if (!sel.dataset.touched) sel.value = defSel.value; });
    applyDest();
    dlg.querySelectorAll("[data-inc]").forEach(cb => { cb.onchange = updCount; });
    dlg.querySelectorAll("[data-all-deps]").forEach(b => { b.onclick = () => dlg.querySelectorAll("[data-dep]").forEach(s => { s.value = b.dataset.allDeps; }); });
    updCount();
    okBtn.onclick = () => {
      const startDate = dlg.querySelector("[data-start]").value || today;
      const columnId = dlg.querySelector("[data-col]").value || (cols[0] && cols[0].id) || "";
      if (mode === "single") {
        if (linked) { dlg.close(); C().openCard?.(linked.card.id); return; }
        const name = dlg.querySelector("[data-single-name]")?.value.trim() || hit.d.title || "";
        dlg.close();
        materializeSingle(startDate, columnId, name);
        return;
      }
      const cfg = new Map();
      dlg.querySelectorAll("tr[data-row]").forEach(tr => {
        cfg.set(tr.dataset.row, {
          include: tr.querySelector("[data-inc]").checked,
          name: tr.querySelector("[data-name]").value.trim(),
          dep: tr.querySelector("[data-dep]").value,
          type: tr.querySelector("[data-type]").value,
          lag: Math.max(-60, Math.min(365, Math.round(Number(tr.querySelector("[data-lag]").value) || 0))),
          cardType: tr.querySelector("[data-ctype]")?.value || defType
        });
      });
      if (dest === "new") {
        const pname = dlg.querySelector("[data-newproj-name]")?.value.trim() || hit.d.title || "";
        dlg.close();
        materializeToNewProject(pname, startDate, cfg);
        return;
      }
      dlg.close();
      materialize(startDate, columnId, cfg);
    };
  }
  function materializeSingle(startDate, columnId, name) {
    const hit = cur();
    if (!hit) return;
    if (hit.d.cardId && findCard(hit.d.cardId)) { C().openCard?.(hit.d.cardId); return; }
    const plan = K().materializePlan(hit.d, { startDate });
    const end = plan.reduce((m, p) => (p.end && p.end > m ? p.end : m), startDate);
    const before = snapshot(hit.d);
    const card = newFlowCard(hit.tr, hit.d, { name, columnId, start: startDate, end });
    hit.d.cardId = card.id;
    commit(() => true, { before, msg: T("bizagi.single.done", "Cartão \"{name}\" criado com {n} item(ns) no Checklist.", { name: card.name, n: plan.length }) });
  }
  /** cfgOrDeps: Map(nodeId → {include, name, dep: "auto"|"none"|nodeId, type, lag}) ou booleano (todas automáticas). */
  /** v192: transforma o plano do fluxo em cartões dentro de `activities` (projeto atual ou novo). */
  function buildCardsFromPlan(d, plan, activities, columnId, cfg, withDeps) {
    const cardOf = new Map();
    const createdIds = new Set();
    let created = 0;
    const data = { activities };
      plan.forEach(p => {
        const c = cfg ? cfg.get(p.nodeId) : null;
        const node = d.nodes.find(n => n.id === p.nodeId);
        const existing = p.cardId ? data.activities.find(a => a && String(a.id) === String(p.cardId)) : null;
        if (existing) { cardOf.set(p.nodeId, existing); return; }
        if (c && !c.include) return;
        const order = data.activities.filter(a => a && a.columnId === columnId).length;
        const card = {
          id: uidFn(), type: (c && c.cardType) || "Tarefa", columnId, order, name: (c && c.name) || p.name, start: p.start, end: p.end,
          priority: "Média", progress: p.done ? 100 : 0, completed: p.done, client: "",
          assignee: p.assignee, assigneesList: p.assignee ? [{ name: p.assignee, travels: false, travelMode: "", travelStart: "", travelEnd: "" }] : [],
          location: "", coverColor: "", labels: [], tags: [], finDirection: "none", amount: 0, actualAmount: 0, finStatus: "Previsto",
          subtasks: [], notes: T("bizagi.gantt.note", "Gerado pelo Bizagi Pro a partir do fluxo \"{name}\".", { name: d.title || "" }),
          attachments: [], deps: [], createdAt: new Date().toISOString()
        };
        data.activities.push(card);
        cardOf.set(p.nodeId, card);
        createdIds.add(card.id);
        if (node) node.cardId = card.id;
        created++;
      });
      if (withDeps) {
        plan.forEach(p => {
          const card = cardOf.get(p.nodeId);
          if (!card) return;
          const c = cfg ? cfg.get(p.nodeId) : null;
          if (c && !c.include && !createdIds.has(card.id)) return;
          const dep = c ? c.dep : "auto";
          if (dep === "none") return;
          const preds = dep === "auto" ? p.preds : [dep];
          const type = (c && ["FS", "SS", "FF"].includes(c.type)) ? c.type : "FS";
          const lag = c ? c.lag : 0;
          const deps = Array.isArray(card.deps) ? card.deps.slice() : [];
          preds.forEach(pid => {
            const pc = cardOf.get(pid);
            if (pc && pc.id !== card.id && !deps.some(x => String(x?.id) === String(pc.id))) deps.push({ id: pc.id, type, lag });
          });
          card.deps = deps;
        });
      }
    return created;
  }
  function materialize(startDate, columnId, cfgOrDeps) {
    const hit = cur();
    if (!hit) return;
    const data = dataOf(hit.tr);
    if (!Array.isArray(data.activities)) data.activities = [];
    const plan = K().materializePlan(hit.d, { startDate });
    const cfg = cfgOrDeps instanceof Map ? cfgOrDeps : null;
    const withDeps = cfg ? true : Boolean(cfgOrDeps);
    // A mensagem é montada antes do commit: conta aqui quantos cartões serão realmente criados.
    const willCreate = plan.filter(p => {
      if (p.cardId && data.activities.some(a => a && String(a.id) === String(p.cardId))) return false;
      const c = cfg ? cfg.get(p.nodeId) : null;
      return !(c && !c.include);
    }).length;
    commit(d => {
      buildCardsFromPlan(d, plan, data.activities, columnId, cfg, withDeps);
      return true;
    }, { msg: T("bizagi.gantt.done", "{n} cartão(ões) gerado(s) no Quadro/Gantt!", { n: willCreate }) });
  }
  /** v192: cria um PROJETO NOVO com uma cópia do fluxo e um cartão por tarefa (o original fica intacto). */
  async function materializeToNewProject(name, startDate, cfg) {
    const hit = cur();
    if (!hit) return;
    const Hub = C();
    if (typeof Hub.createProject !== "function") { toast(T("bizagi.newProj.unavailable", "Não foi possível criar o projeto agora.")); return; }
    const projName = String(name || hit.d.title || T("bizagi.newTitle", "Novo fluxo")).trim().slice(0, 160);
    const data = root.createBlankProData ? root.createBlankProData(projName) : { mode: "professional", title: projName, columns: [], activities: [], checklist: [] };
    if (!Array.isArray(data.activities)) data.activities = [];
    const columnId = (Array.isArray(data.columns) && data.columns[0] && data.columns[0].id) || "";
    const d2 = K().sanitizeDiagram(JSON.parse(JSON.stringify(hit.d))) || JSON.parse(JSON.stringify(hit.d));
    d2.id = K().uid("bz");
    delete d2.cardId;
    d2.cardIds = [];
    (d2.nodes || []).forEach(n => { delete n.cardId; delete n.subtaskId; });
    d2.createdAt = d2.updatedAt = new Date().toISOString();
    d2.updatedBy = userName();
    const plan = K().materializePlan(d2, { startDate });
    const created = buildCardsFromPlan(d2, plan, data.activities, columnId, cfg, true);
    data.bizagi = [d2];
    try {
      await Hub.createProject(projName, data);
      toast(T("bizagi.newProj.done", "Projeto \"{name}\" criado com {n} cartão(ões) e uma cópia do fluxo.", { name: projName, n: created }));
    } catch (err) {
      toast((err && err.message) || T("bizagi.newProj.unavailable", "Não foi possível criar o projeto agora."));
    }
  }

  /* ---------- exportação: PNG horizontal e PDF A4/A3 ---------- */
  function printDefaults(d) {
    const c = d.cardId ? findCard(d.cardId) : null;
    const proj = (c ? dataOf(c.tr).title : dataOf(homeTrip()).title) || "";
    const st = STATUS();
    return Object.assign({
      header: true, title: d.title || d.pool?.name || "",
      sub: true, subtitle: [d.subtitle, proj, c ? c.card.name : ""].filter(Boolean).join(" · "),
      meta: true, owner: c ? K().cardAssigneeNames(c.card).map(resolveName).join(", ") : userName(),
      date: new Date().toISOString().slice(0, 10), version: st[d.status] || st.draft,
      pool: true, edgeLabels: true, badges: true, status: true, notes: true, legend: true,
      footer: true, footerText: T("bizagi.exp.footerDefault", "Elaborado por {who} — Ziza · Bizagi Pro", { who: userName() || "Ziza" }),
      bg: "#FFFFFF"
    }, d.print || {});
  }
  function legendSvg(x, y, W) {
    const P = K().PALETTES.light;
    const items = [["start", T("bizagi.el.start", "Evento de Início")], ["intermediate", T("bizagi.el.intermediate", "Evento Intermediário")], ["end", T("bizagi.el.end", "Evento de Fim")], ["task", T("bizagi.el.task", "Tarefa / Atividade")], ["xor", T("bizagi.el.xorShort", "Decisão (XOR)")], ["and", T("bizagi.el.andShort", "Paralelo (AND)")], ["note", T("bizagi.el.note", "Anotação")]];
    let cx = x;
    const out = [`<text x="${x}" y="${y - 10}" font-family="${FONT}" font-size="11" font-weight="700" fill="#334155">${esc(T("bizagi.exp.legend", "Legenda BPMN"))}</text>`];
    items.forEach(([tp, lbl]) => {
      const st = P[tp];
      const s = 18, cy = y + 6;
      if (tp === "task") out.push(`<rect x="${cx}" y="${cy - 8}" width="26" height="16" rx="4" fill="${st.fill}" stroke="${st.stroke}" stroke-width="1.5"/>`);
      else if (tp === "xor" || tp === "and") out.push(`<path d="M${cx + 9} ${cy - 9}L${cx + 18} ${cy}L${cx + 9} ${cy + 9}L${cx} ${cy}Z" fill="${st.fill}" stroke="${st.stroke}" stroke-width="1.5"/>`);
      else if (tp === "note") out.push(`<path d="M${cx + 8} ${cy - 8}H${cx}V${cy + 8}H${cx + 8}" fill="none" stroke="${st.stroke}" stroke-width="1.5"/>`);
      else out.push(`<circle cx="${cx + 9}" cy="${cy}" r="8" fill="${st.fill}" stroke="${st.stroke}" stroke-width="${tp === "end" ? 3 : 1.5}"/>${tp === "intermediate" ? `<circle cx="${cx + 9}" cy="${cy}" r="5.5" fill="none" stroke="${st.stroke}" stroke-width="1.2"/>` : ""}`);
      const w = (tp === "task" ? 30 : s + 4);
      out.push(`<text x="${cx + w}" y="${cy + 4}" font-family="${FONT}" font-size="10.5" fill="#334155">${esc(lbl)}</text>`);
      cx += w + lbl.length * 5.6 + 18;
    });
    return { svg: out.join(""), width: Math.min(W, cx - x) };
  }
  /** Folha completa (cabeçalho + diagrama + legenda + rodapé) em SVG — tema claro. */
  function buildSheet(d, pr) {
    const diag = buildSvg(d, { theme: "light", interactive: false, print: pr, bodyOnly: true, margin: 18, bg: pr.bg });
    const PAD = 36;
    const W = Math.max(diag.W + PAD * 2, 760);
    let y = PAD;
    const head = [];
    if (pr.header && pr.title) { head.push(`<text x="${PAD}" y="${y + 22}" font-family="${FONT}" font-size="24" font-weight="800" fill="#0F172A">${esc(pr.title)}</text>`); y += 34; }
    if (pr.sub && pr.subtitle) { head.push(`<text x="${PAD}" y="${y + 14}" font-family="${FONT}" font-size="13.5" font-weight="500" fill="#475569">${esc(pr.subtitle)}</text>`); y += 24; }
    if (pr.meta) {
      const bits = [];
      if (pr.owner) bits.push(`${T("bizagi.exp.owner", "Responsável")}: ${pr.owner}`);
      if (pr.date) bits.push(`${T("bizagi.exp.date", "Data")}: ${fmtDate(pr.date) || pr.date}`);
      if (pr.version) bits.push(`${T("bizagi.exp.version", "Versão/Status")}: ${pr.version}`);
      if (bits.length) { head.push(`<text x="${PAD}" y="${y + 14}" font-family="${FONT}" font-size="11.5" font-weight="600" fill="#334155">${esc(bits.join("   ·   "))}</text>`); y += 24; }
    }
    if (head.length) { head.push(`<line x1="${PAD}" y1="${y + 6}" x2="${W - PAD}" y2="${y + 6}" stroke="#CBD5E1" stroke-width="1"/>`); y += 18; }
    const dx = Math.round((W - diag.W) / 2);
    const diagY = y;
    y += diag.H + 10;
    const foot = [];
    if (pr.legend) { const lg = legendSvg(PAD, y + 22, W - PAD * 2); foot.push(lg.svg); y += 44; }
    if (pr.footer && pr.footerText) { foot.push(`<text x="${PAD}" y="${y + 16}" font-family="${FONT}" font-size="10.5" fill="#64748B">${esc(pr.footerText)}</text>`); y += 26; }
    const H = y + PAD - 12;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" font-family="${FONT}" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${diag.defs}<rect width="${W}" height="${H}" fill="${esc(pr.bg || "#FFFFFF")}"/>${head.join("")}<g transform="translate(${dx},${diagY})">${diag.body}</g>${foot.join("")}</svg>`;
    return { svg, W, H };
  }
  function svgToCanvas(svg, W, H, scale) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
      img.onload = () => {
        const cv = document.createElement("canvas");
        cv.width = Math.max(1, Math.round(W * scale));
        cv.height = Math.max(1, Math.round(H * scale));
        const ctx = cv.getContext("2d");
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        resolve(cv);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("render")); };
      img.src = url;
    });
  }
  function safeScale(W, H, want) {
    return Math.max(0.5, Math.min(want, 16000 / W, 16000 / H, Math.sqrt(160e6 / (W * H))));
  }
  function downloadBlob(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }
  const fileBase = d => (String(d.title || "Bizagi").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60) || "Bizagi");
  /** PDF 1.4 com páginas JPEG (paisagem), ajustado à página ou dividido em páginas limpas. */
  function buildPdf(pages, PW, PH) {
    const enc = new TextEncoder();
    const chunks = [];
    const offsets = [0];
    let cursor = 0;
    const push = b => { const u = typeof b === "string" ? enc.encode(b) : b; chunks.push(u); cursor += u.length; };
    const b64 = s => { const bin = atob(s.split(",")[1] || ""); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
    push("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");
    const n = pages.length;
    offsets.push(cursor); push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
    offsets.push(cursor); push(`2 0 obj\n<< /Type /Pages /Kids [ ${pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ")} ] /Count ${n} >>\nendobj\n`);
    pages.forEach((pg, i) => {
      const jpg = b64(pg.canvas.toDataURL("image/jpeg", 0.95));
      const cmd = enc.encode(`q\n${pg.w.toFixed(2)} 0 0 ${pg.h.toFixed(2)} ${pg.x.toFixed(2)} ${pg.y.toFixed(2)} cm\n/Im0 Do\nQ\n`);
      offsets.push(cursor); push(`${3 + i * 3} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 ${5 + i * 3} 0 R >> >> /Contents ${4 + i * 3} 0 R >>\nendobj\n`);
      offsets.push(cursor); push(`${4 + i * 3} 0 obj\n<< /Length ${cmd.length} >>\nstream\n`); push(cmd); push("\nendstream\nendobj\n");
      offsets.push(cursor); push(`${5 + i * 3} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pg.canvas.width} /Height ${pg.canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`); push(jpg); push("\nendstream\nendobj\n");
    });
    const xref = cursor;
    const total = 2 + n * 3;
    push(`xref\n0 ${total + 1}\n0000000000 65535 f \n`);
    for (let i = 1; i <= total; i++) push(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
    push(`trailer\n<< /Size ${total + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
    return new Blob(chunks, { type: "application/pdf" });
  }
  async function exportPng(d, pr) {
    const sheet = buildSheet(d, pr);
    const cv = await svgToCanvas(sheet.svg, sheet.W, sheet.H, safeScale(sheet.W, sheet.H, 3));
    const blob = await new Promise(r => cv.toBlob(r, "image/png"));
    downloadBlob(blob, `${fileBase(d)}.png`);
  }
  async function exportPdf(d, pr, size, fitOne) {
    const sheet = buildSheet(d, pr);
    const [PW, PH] = size === "A3" ? [1190.55, 841.89] : [841.89, 595.28];
    const M = 24;
    const cw = PW - M * 2, ch = PH - M * 2;
    const cv = await svgToCanvas(sheet.svg, sheet.W, sheet.H, safeScale(sheet.W, sheet.H, 3));
    const fit = Math.min(cw / sheet.W, ch / sheet.H);
    const pages = [];
    if (fitOne || fit >= 0.55) {
      const w = sheet.W * fit, h = sheet.H * fit;
      pages.push({ canvas: cv, w, h, x: (PW - w) / 2, y: (PH - h) / 2 });
    } else {
      // fluxo muito extenso: escala pela altura e divide em páginas limpas na horizontal
      const s = Math.min(ch / sheet.H, 1.2);
      const sliceW = cw / s; // em unidades da folha
      const count = Math.ceil(sheet.W / sliceW);
      const px = cv.width / sheet.W;
      for (let i = 0; i < count; i++) {
        const sx = Math.round(i * sliceW * px);
        const sw = Math.min(cv.width - sx, Math.round(sliceW * px));
        const part = document.createElement("canvas");
        part.width = sw; part.height = cv.height;
        const ctx = part.getContext("2d");
        ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, sw, cv.height);
        ctx.drawImage(cv, sx, 0, sw, cv.height, 0, 0, sw, cv.height);
        const w = (sw / px) * s, h = sheet.H * s;
        pages.push({ canvas: part, w, h, x: M, y: PH - M - h });
      }
    }
    downloadBlob(buildPdf(pages, PW, PH), `${fileBase(d)}_${size}.pdf`);
  }
  function openExportDialog() {
    const hit = cur();
    if (!hit) return;
    const d = hit.d;
    const pr = printDefaults(d);
    const chk = (k, lbl, input) => `<div class="bz-exp-row"><label class="bz-check"><input type="checkbox" data-pk="${k}" ${pr[k] ? "checked" : ""}> <span>${esc(lbl)}</span></label>${input || ""}</div>`;
    const txt = (k, ph) => `<input type="text" class="bz-exp-in" data-pt="${k}" value="${esc(pr[k] || "")}" placeholder="${esc(ph || "")}" maxlength="300">`;
    const dlg = openDialog({
      title: T("bizagi.tb.export", "Baixar / Imprimir"), icon: "download", wide: true, cls: "bz-export",
      body: `<div class="bz-exp-grid">
        <div class="bz-exp-preview"><div class="bz-exp-canvas" data-preview></div><p class="muted small">${esc(T("bizagi.exp.previewHint", "Pré-visualização em tempo real — o arquivo inclui 100% do diagrama, mesmo o que está fora da tela."))}</p></div>
        <div class="bz-exp-side">
          <h4>${ico("eye", 14)} ${esc(T("bizagi.exp.elements", "Elementos visíveis e editáveis"))}</h4>
          ${chk("header", T("bizagi.exp.header", "Cabeçalho / Título do fluxo"), txt("title"))}
          ${chk("sub", T("bizagi.exp.sub", "Subtítulo / Projeto / Cartão de origem"), txt("subtitle"))}
          ${chk("meta", T("bizagi.exp.meta", "Bloco de metadados"), `<div class="bz-exp-meta">${txt("owner", T("bizagi.exp.owner", "Responsável"))}<input type="date" class="bz-exp-in" data-pt="date" value="${esc(pr.date)}">${txt("version", T("bizagi.exp.version", "Versão/Status"))}</div>`)}
          ${chk("pool", T("bizagi.exp.pool", "Piscina e nomes das raias"))}
          ${chk("edgeLabels", T("bizagi.exp.edgeLabels", "Rótulos das setas e condições dos gateways"))}
          ${chk("badges", T("bizagi.exp.badges", "Badges de prazo / duração nas tarefas"))}
          ${chk("status", T("bizagi.exp.status", "Selo de status (Concluído) nos blocos"))}
          ${chk("notes", T("bizagi.exp.notes", "Anotações / comentários no canvas"))}
          ${chk("legend", T("bizagi.exp.legendOpt", "Legenda BPMN compacta no rodapé"))}
          ${chk("footer", T("bizagi.exp.footer", "Rodapé institucional / Elaborado por"), txt("footerText"))}
          <div class="bz-exp-row"><label class="bz-field inline"><span>${esc(T("bizagi.exp.bg", "Cor de fundo"))}</span><input type="color" data-pt="bg" value="${esc(pr.bg || "#FFFFFF")}"></label></div>
          <label class="bz-check"><input type="checkbox" data-fit> <span>${esc(T("bizagi.exp.fitOne", "PDF: forçar 1 página (não dividir fluxos extensos)"))}</span></label>
        </div></div>`,
      footer: `<span class="muted small" data-exp-status></span>
        <button type="button" class="btn ghost" data-exp="pdfA3">${ico("file", 15)} ${esc(T("bizagi.exp.pdfA3", "PDF A3 paisagem"))}</button>
        <button type="button" class="btn ghost" data-exp="pdfA4">${ico("file", 15)} ${esc(T("bizagi.exp.pdfA4", "PDF A4 paisagem"))}</button>
        <button type="button" class="btn primary" data-exp="png">${ico("image", 15)} ${esc(T("bizagi.exp.png", "Baixar PNG (Horizontal)"))}</button>`
    });
    const read = () => {
      dlg.querySelectorAll("[data-pk]").forEach(i => { pr[i.dataset.pk] = i.checked; });
      dlg.querySelectorAll("[data-pt]").forEach(i => { pr[i.dataset.pt] = i.value; });
      return pr;
    };
    let pt = 0;
    const preview = () => {
      clearTimeout(pt);
      pt = setTimeout(() => {
        const sheet = buildSheet(d, read());
        const host = dlg.querySelector("[data-preview]");
        host.innerHTML = sheet.svg.replace("<svg ", '<svg style="width:100%;height:auto;display:block" ');
      }, 90);
    };
    dlg.addEventListener("input", preview);
    dlg.addEventListener("change", preview);
    preview();
    const status = dlg.querySelector("[data-exp-status]");
    dlg.querySelectorAll("[data-exp]").forEach(b => {
      b.onclick = async () => {
        const p = read();
        const kind = b.dataset.exp;
        dlg.querySelectorAll("[data-exp]").forEach(x => { x.disabled = true; });
        status.textContent = T("bizagi.exp.generating", "Gerando arquivo...");
        try {
          if (kind === "png") await exportPng(d, p);
          else await exportPdf(d, p, kind === "pdfA3" ? "A3" : "A4", dlg.querySelector("[data-fit]").checked);
          status.textContent = T("bizagi.exp.ready", "Arquivo gerado!");
          if (!isViewer(hit.tr)) {
            const keep = Object.assign({}, p);
            delete keep.date;
            d.print = keep;
            S.saving = true;
            try { saveTrip(hit.tr, null); } finally { S.saving = false; }
          }
        } catch (err) {
          console.error(err);
          status.textContent = T("bizagi.exp.fail", "Não foi possível gerar o arquivo.");
        } finally {
          dlg.querySelectorAll("[data-exp]").forEach(x => { x.disabled = false; });
        }
      };
    });
  }

  /* ---------- IA multi-fonte (fluxo iterativo) ---------- */
  function fileToBase64(blob) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result || ""));
      fr.onerror = reject;
      fr.readAsDataURL(blob);
    });
  }
  const fmtDur = s => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const fmtSize = b => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
  function pickAudioMime() {
    const list = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus", "audio/ogg"];
    try { return list.find(m => root.MediaRecorder && MediaRecorder.isTypeSupported(m)) || ""; } catch { return ""; }
  }
  function cardContextFor(cardId) {
    const c = findCard(cardId);
    if (!c) return null;
    const a = c.card;
    const strip = h => String(h || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
    return {
      name: a.name || "", start: a.start || "", end: a.end || "", location: a.location || "", notes: a.notes || "",
      assignees: K().cardAssigneeNames(a).map(resolveName),
      checklist: (a.subtasks || []).filter(Boolean).map(s => ({ text: s.text, done: Boolean(s.done) })),
      actions: (a.actionsLog || []).map(x => String(x?.text || "")).filter(Boolean),
      minutes: (a.minutes || []).map(m => `${m.title || ""}: ${strip(m.html).slice(0, 1500)}`)
    };
  }
  function openAiDialog(opts = {}) {
    const hit = opts.fromHome ? null : cur();
    if (hit && isViewer(hit.tr)) return;
    if (!root.FeriasApi?.isServer?.()) return toast(T("bizagi.ai.offline", "A IA precisa do servidor online."));
    const linkedCardId = hit?.d.cardId || opts.cardId || "";
    const sources = [];
    let rec = null;
    const dlg = openDialog({
      title: T("bizagi.ai.btn", "Criar / Enriquecer com IA"), icon: "sparkles", wide: true, cls: "bz-ai",
      body: `${hit ? `<div class="bz-seg bz-ai-mode"><button type="button" data-mode="enrich" class="on">${esc(T("bizagi.ai.enrich", "Enriquecer este fluxo"))}</button><button type="button" data-mode="create">${esc(T("bizagi.ai.create", "Criar novo fluxo"))}</button></div>` : ""}
        ${linkedCardId ? `<label class="bz-check"><input type="checkbox" data-ctx checked> <span>${esc(T("bizagi.ai.cardCtx", "Incluir contexto do cartão (título, observações, checklist, ações adotadas e atas)"))}</span></label>` : ""}
        <p class="muted small">${esc(T("bizagi.ai.intro", "Combine quantas fontes quiser: grave ou envie áudios, fotos de fluxogramas no quadro, prints, PDFs, documentos, planilhas e instruções em texto. A IA analisa tudo em conjunto."))}</p>
        <label class="bz-field bz-ai-enddate"><span>${esc(T("bizagi.ai.endDate", "Data final do evento (opcional)"))}</span><input type="date" data-enddate aria-label="${esc(T("bizagi.ai.endDate", "Data final do evento (opcional)"))}"></label>
        <div class="bz-ai-add">
          <button type="button" class="btn ghost" data-add="rec">${ico("mic", 16)} ${esc(T("bizagi.ai.addAudio", "+ Gravar / Inserir Áudio"))}</button>
          <button type="button" class="btn ghost" data-add="file">${ico("upload", 16)} ${esc(T("bizagi.ai.addFile", "+ Inserir Imagem / Arquivo"))}</button>
          <button type="button" class="btn ghost" data-add="text">${ico("text", 16)} ${esc(T("bizagi.ai.addText", "+ Adicionar Texto"))}</button>
          <input type="file" data-file hidden multiple accept="audio/*,image/*,.pdf,.docx,.xlsx,.pptx,.csv,.txt,.md,.json,.mp3,.wav,.m4a,.ogg,.webm">
        </div>
        <div class="bz-ai-rec" data-rec hidden>
          <button type="button" class="bz-rec-btn" data-rec-toggle aria-label="${esc(T("bizagi.ai.recStart", "Iniciar gravação"))}">${ico("mic", 22)}</button>
          <canvas width="260" height="44" data-wave></canvas>
          <span class="bz-rec-time" data-rec-time>00:00</span>
          <button type="button" class="btn ghost small" data-rec-pick>${ico("upload", 14)} ${esc(T("bizagi.ai.audioFile", "Subir arquivo de áudio"))}</button>
          <input type="file" data-audio-file hidden multiple accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm">
        </div>
        <div class="bz-ai-text" data-text-box hidden>
          <textarea rows="4" data-text placeholder="${esc(T("bizagi.ai.textPh", "Descreva o processo, etapas, responsáveis, decisões e prazos..."))}"></textarea>
          <button type="button" class="btn primary small" data-text-add>${ico("plus", 14)} ${esc(T("bizagi.ai.addTextBtn", "Adicionar texto"))}</button>
        </div>
        <div class="bz-ai-prompt" data-more hidden role="status" aria-live="polite"></div>
        <h4 class="bz-ai-list-title">${esc(T("bizagi.ai.sources", "Fontes preparadas"))}</h4>
        <ol class="bz-ai-list" data-list></ol>
        <div class="bz-ai-status" data-status role="status" aria-live="polite"></div>`,
      footer: `<button type="button" class="btn ghost" data-dlg-close>${esc(T("bizagi.cancel", "Cancelar"))}</button><button type="button" class="btn primary" data-go>${ico("sparkles", 15)} <span data-go-lbl></span></button>`
    });
    let mode = hit ? "enrich" : "create";
    dlg.querySelectorAll("[data-mode]").forEach(b => { b.onclick = () => { mode = b.dataset.mode; dlg.querySelectorAll("[data-mode]").forEach(x => x.classList.toggle("on", x === b)); }; });
    const listEl = dlg.querySelector("[data-list]");
    const more = dlg.querySelector("[data-more]");
    const goLbl = dlg.querySelector("[data-go-lbl]");
    const iconFor = s => (s.kind === "audio" ? "mic" : s.kind === "image" ? "image" : s.kind === "text" ? "text" : "file");
    const renderList = () => {
      listEl.innerHTML = sources.length ? sources.map((s, i) => `<li>${ico(iconFor(s), 15)}<span class="bz-src-name">${esc(s.label)}</span><small class="muted">${esc(s.meta || "")}</small><button type="button" class="icon-btn" data-rm="${i}" aria-label="${esc(T("bizagi.delete", "Excluir"))}">${ico("x", 14)}</button></li>`).join("") : `<li class="muted bz-ai-empty">${esc(T("bizagi.ai.noSources", "Nenhuma fonte adicionada ainda."))}</li>`;
      listEl.querySelectorAll("[data-rm]").forEach(b => { b.onclick = () => { sources.splice(Number(b.dataset.rm), 1); renderList(); }; });
      const n = sources.length + (dlg.querySelector("[data-ctx]")?.checked ? 1 : 0);
      goLbl.textContent = T("bizagi.ai.generate", "Gerar Bizagi Sugerido Agora ({n} fontes)", { n });
    };
    const added = () => {
      renderList();
      more.hidden = false;
      more.innerHTML = `<div>${ico("check", 16)} <b>${esc(T("bizagi.ai.addedTitle", "Conteúdo adicionado!"))}</b> ${esc(T("bizagi.ai.addedAsk", "Deseja inserir algo mais (outro áudio, imagem, documento ou observação) para a IA analisar em conjunto?"))}</div>
        <div class="bz-ai-more-btns"><button type="button" class="btn ghost small" data-add="rec">${ico("mic", 14)} ${esc(T("bizagi.ai.addAudio", "+ Gravar / Inserir Áudio"))}</button><button type="button" class="btn ghost small" data-add="file">${ico("upload", 14)} ${esc(T("bizagi.ai.addFile", "+ Inserir Imagem / Arquivo"))}</button><button type="button" class="btn ghost small" data-add="text">${ico("text", 14)} ${esc(T("bizagi.ai.addText", "+ Adicionar Texto"))}</button></div>`;
    };
    const addFiles = files => {
      [...files].forEach(f => {
        const mt = String(f.type || "");
        const kind = mt.startsWith("audio/") ? "audio" : mt.startsWith("image/") ? "image" : "doc";
        sources.push({ kind, blob: f, name: f.name, mimeType: mt, label: f.name, meta: fmtSize(f.size) });
      });
      if (files.length) added();
    };
    const fileIn = dlg.querySelector("[data-file]");
    fileIn.onchange = () => { addFiles(fileIn.files); fileIn.value = ""; };
    const audioIn = dlg.querySelector("[data-audio-file]");
    audioIn.onchange = () => { addFiles(audioIn.files); audioIn.value = ""; };
    dlg.querySelector("[data-rec-pick]").onclick = () => audioIn.click();
    const textBox = dlg.querySelector("[data-text-box]");
    const recBox = dlg.querySelector("[data-rec]");
    dlg.addEventListener("click", e => {
      const b = e.target.closest("[data-add]");
      if (!b) return;
      const a = b.dataset.add;
      if (a === "file") fileIn.click();
      else if (a === "text") { textBox.hidden = false; recBox.hidden = true; textBox.querySelector("textarea").focus(); }
      else { recBox.hidden = false; textBox.hidden = true; }
    });
    dlg.querySelector("[data-text-add]").onclick = () => {
      const ta = dlg.querySelector("[data-text]");
      const v = ta.value.trim();
      if (!v) return;
      sources.push({ kind: "text", text: v, label: T("bizagi.ai.textItem", "Texto: {t}", { t: v.slice(0, 60) + (v.length > 60 ? "…" : "") }), meta: T("bizagi.ai.chars", "{n} caracteres", { n: v.length }) });
      ta.value = "";
      textBox.hidden = true;
      added();
    };
    dlg.querySelector("[data-ctx]")?.addEventListener("change", renderList);
    // gravação de áudio com cronômetro e onda
    const recBtn = dlg.querySelector("[data-rec-toggle]");
    const timeEl = dlg.querySelector("[data-rec-time]");
    const wave = dlg.querySelector("[data-wave]");
    const stopRec = () => { if (rec && rec.mr && rec.mr.state !== "inactive") rec.mr.stop(); };
    recBtn.onclick = async () => {
      if (rec) { stopRec(); return; }
      if (!navigator.mediaDevices?.getUserMedia || !root.MediaRecorder) return toast(T("bizagi.ai.noMic", "Gravação de áudio indisponível neste navegador."));
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mime = pickAudioMime();
        const mr = root.MyPlanRecGuard?.makeRecorder ? root.MyPlanRecGuard.makeRecorder(stream, mime) : new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
        const chunks = [];
        const AC = root.AudioContext || root.webkitAudioContext;
        const ac = AC ? new AC() : null;
        const an = ac ? ac.createAnalyser() : null;
        if (ac) { ac.createMediaStreamSource(stream).connect(an); an.fftSize = 512; }
        const t0 = Date.now();
        rec = { mr, stream, ac, timer: 0, raf: 0 };
        recBtn.classList.add("on");
        recBtn.innerHTML = ico("stop", 22);
        recBtn.setAttribute("aria-label", T("bizagi.ai.recStop", "Parar gravação"));
        rec.timer = setInterval(() => { timeEl.textContent = fmtDur((Date.now() - t0) / 1000); }, 250);
        const ctx = wave.getContext("2d");
        const buf = an ? new Uint8Array(an.fftSize) : null;
        const draw = () => {
          if (!rec) return;
          ctx.clearRect(0, 0, wave.width, wave.height);
          ctx.strokeStyle = getComputedStyle(recBtn).color || "#DC2626";
          ctx.lineWidth = 2;
          ctx.beginPath();
          if (an) {
            an.getByteTimeDomainData(buf);
            for (let i = 0; i < buf.length; i++) { const x = i / buf.length * wave.width; const y = buf[i] / 255 * wave.height; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
          } else { ctx.moveTo(0, wave.height / 2); ctx.lineTo(wave.width, wave.height / 2); }
          ctx.stroke();
          rec.raf = requestAnimationFrame(draw);
        };
        draw();
        mr.ondataavailable = ev => { if (ev.data && ev.data.size) chunks.push(ev.data); };
        mr.onstop = () => {
          const secs = (Date.now() - t0) / 1000;
          clearInterval(rec.timer);
          cancelAnimationFrame(rec.raf);
          stream.getTracks().forEach(tk => tk.stop());
          try { ac?.close(); } catch {}
          rec = null;
          recBtn.classList.remove("on");
          recBtn.innerHTML = ico("mic", 22);
          recBtn.setAttribute("aria-label", T("bizagi.ai.recStart", "Iniciar gravação"));
          timeEl.textContent = "00:00";
          const blob = new Blob(chunks, { type: (mr.mimeType || "audio/webm").split(";")[0] });
          if (blob.size < 800) return;
          const ext = blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg" : "webm";
          sources.push({ kind: "audio", blob, name: `audio_${Date.now()}.${ext}`, mimeType: blob.type, label: T("bizagi.ai.audioItem", "Áudio gravado ({d})", { d: fmtDur(secs) }), meta: fmtSize(blob.size) });
          recBox.hidden = true;
          added();
        };
        mr.start(1000);
        root.MyPlanRecGuard?.attach(mr, stream, { source: "bizagi", autoDone: true });
      } catch {
        rec = null;
        toast(T("bizagi.ai.micDenied", "Não foi possível acessar o microfone."));
      }
    };
    dlg.addEventListener("close", () => { if (rec) { try { rec.mr.stop(); } catch {} } });
    renderList();
    const status = dlg.querySelector("[data-status]");
    dlg.querySelector("[data-go]").onclick = async () => {
      const useCtx = Boolean(dlg.querySelector("[data-ctx]")?.checked);
      if (!sources.length && !useCtx && mode !== "enrich") return toast(T("bizagi.ai.needSource", "Adicione pelo menos uma fonte."));
      const total = sources.reduce((s, x) => s + (x.blob ? x.blob.size : 0), 0);
      if (total > 20 * 1048576) return toast(T("bizagi.ai.tooBig", "As fontes somam mais de 20 MB. Remova ou reduza arquivos."));
      const go = dlg.querySelector("[data-go]");
      go.disabled = true;
      status.innerHTML = `<span class="bz-spin"></span> ${esc(T("bizagi.ai.working", "A IA está analisando {n} fonte(s) e montando o fluxo BPMN...", { n: sources.length + (useCtx ? 1 : 0) }))}`;
      try {
        const payload = {
          mode, tripId: (hit?.tr || homeTrip())?.id || "",
          title: hit ? hit.d.title : "",
          lang: root.MyPlanI18n?.getLang?.() || "",
          endDate: dlg.querySelector("[data-enddate]")?.value || "",
          cardContext: useCtx && linkedCardId ? cardContextFor(linkedCardId) : null,
          existing: mode === "enrich" && hit ? hit.d : null,
          sources: await Promise.all(sources.map(async s => (s.kind === "text"
            ? { kind: "text", name: s.label, text: s.text }
            : { kind: s.kind, name: s.name, mimeType: s.mimeType, dataBase64: await fileToBase64(s.blob) })))
        };
        const res = await root.FeriasApi.bizagiGenerateAi(payload);
        const gen = K().sanitizeDiagram(res.diagram);
        if (!gen) throw new Error("empty");
        dlg.close();
        applyAiResult(gen, { mode, hit, cardId: linkedCardId, summary: res.summary, warnings: res.warnings });
      } catch (err) {
        go.disabled = false;
        const msg = err?.code === "GEMINI_NOT_CONFIGURED" ? T("bizagi.ai.noKey", "Configure sua Gemini API Key na Central de Integrações.") : (err?.message || T("bizagi.ai.fail", "A IA não conseguiu gerar o fluxo."));
        status.innerHTML = `${ico("alert", 15)} ${esc(msg)}`;
      }
    };
  }
  function applyAiResult(gen, { mode, hit, cardId, summary, warnings }) {
    if (mode === "enrich" && hit) {
      // preserva vínculos: tarefas com o mesmo texto mantêm id e item do checklist
      const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
      const old = new Map(hit.d.nodes.filter(n => n.type === "task").map(n => [norm(n.label), n]));
      const remap = new Map();
      gen.nodes.forEach(n => {
        if (n.type !== "task") return;
        const o = old.get(norm(n.label));
        if (o && !remap.has(o.id)) { remap.set(n.id, o.id); n.subtaskId = o.subtaskId; n.done = o.done; if (o.cardId) n.cardId = o.cardId; old.delete(norm(n.label)); }
      });
      gen.nodes.forEach(n => { if (remap.has(n.id)) n.id = remap.get(n.id); });
      gen.edges.forEach(e => { if (remap.has(e.from)) e.from = remap.get(e.from); if (remap.has(e.to)) e.to = remap.get(e.to); });
      S.sel = null;
      commit(d => {
        d.lanes = gen.lanes; d.nodes = gen.nodes; d.edges = gen.edges;
        if (!d.subtitle && gen.subtitle) d.subtitle = gen.subtitle;
        return true;
      }, { msg: T("bizagi.ai.enriched", "Fluxo enriquecido pela IA!") });
      requestAnimationFrame(fitView);
    } else {
      const tr0 = (cardId && findCard(cardId)?.tr) || hit?.tr || homeTrip();
      gen.id = K().uid("bz");
      gen.cardId = cardId || "";
      gen.source = "ai";
      gen.updatedBy = userName();
      if (cardId && !gen.title) gen.title = findCard(cardId)?.card.name || "";
      addDiagram(tr0, gen, T("bizagi.ai.created", "Fluxo sugerido pela IA criado!"));
    }
    if (summary || (warnings && warnings.length)) {
      const dlg = openDialog({
        title: T("bizagi.ai.summary", "Resumo da IA"), icon: "sparkles",
        body: `${summary ? `<p class="bz-dlg-text">${esc(summary)}</p>` : ""}${warnings && warnings.length ? `<ul class="bz-warn">${warnings.map(w => `<li>${ico("alert", 13)} ${esc(w)}</li>`).join("")}</ul>` : ""}`,
        footer: `<button type="button" class="btn primary" data-dlg-close>${esc(T("bizagi.ok", "Entendi"))}</button>`
      });
      void dlg;
    }
  }

  /* ---------- API pública ---------- */
  function render(view) {
    const host = view || document.getElementById("view-pro-bizagi");
    if (!host) return;
    S.host = host;
    if (!K()) { host.innerHTML = `<div class="empty-state">${ico("alert", 28)}<p>${esc(T("bizagi.loadError", "Não foi possível carregar o Bizagi Pro."))}</p></div>`; return; }
    if (S.saving) { if (S.mode === "editor") paint({ keepInspector: true }); return; }
    if (S.mode === "editor" && cur()) {
      pullFromCard(cur());
      renderEditor();
    } else {
      S.mode = "home";
      renderHome();
    }
  }
  /** Abre o fluxo do cartão (cria pré-preenchido se não existir). forceNew cria um novo. */
  function openForCard(cardId, opts = {}) {
    const view = document.getElementById("view-pro-bizagi");
    S.host = view || S.host;
    if (C().switchProView) C().switchProView("pro-bizagi");
    S.host = document.getElementById("view-pro-bizagi") || S.host;
    const d = createFromCard(cardId, opts);
    if (!d && S.mode !== "editor") render(S.host);
  }
  function countForCard(cardId, data) {
    const list = Array.isArray(data?.bizagi) ? data.bizagi : [];
    const mine = list.filter(d => d && d.cardId === String(cardId));
    return { diagrams: mine.length, steps: mine.reduce((s, d) => s + K().countSteps(d), 0) };
  }

  // re-pinta ao trocar tema/idioma
  try {
    new MutationObserver(() => {
      const th = theme();
      if (th !== S.lastTheme) { S.lastTheme = th; if (S.mode === "editor") paint(); }
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  } catch {}
  root.addEventListener?.("myplan:langchange", () => { if (S.host && document.getElementById("view-pro-bizagi")?.classList.contains("active")) { const st = S.host.querySelector(".bz-studio"); if (st) st.dataset.diagram = ""; render(S.host); } });
  root.addEventListener?.("resize", () => { if (S.mode === "editor") { fitStudioHeight(); renderMinimapViewport(); } });
  S.lastTheme = theme();

  root.MyPlanBizagi = { render, openForCard, openEditor, createBlank, countForCard, buildSvg, buildSheet, _state: S };
})(typeof window !== "undefined" ? window : globalThis);
