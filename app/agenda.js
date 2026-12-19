/* ==========================================================================
   Ziza — Minha Agenda (v156). Carregada sob demanda nos dois modos.
   Uma agenda de papel que se mantém sozinha: cada linha é um cartão (ou um
   item de checklist com data) de um ou de todos os projetos. Marcar conclui
   o cartão; escrever na margem vai para as observações; escrever numa linha
   vazia cria um cartão; arrastar remarca. Folhear dia a dia, semana ou mês,
   filtros, aparência configurável (papel, linhas, capa, fonte, tinta), tela
   cheia, impressão e gravação de reunião que vira ata (modo Profissional).
   ========================================================================== */
(function (root) {
  "use strict";
  if (!root.document || root.MyPlanAgenda) return;
  const doc = root.document;

  const K = () => root.MyPlanAgendaCore;
  const H = () => root.MyPlanAgendaHost || {};
  const T = (key, fb, vars) => (root.MyPlanI18n ? root.MyPlanI18n.t(key, vars || null, fb) : String(fb).replace(/\{(\w+)\}/g, (_, k) => (vars && vars[k] != null ? vars[k] : `{${k}}`)));
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = m => H().toast?.(m);
  const lang = () => root.MyPlanI18n?.getLang?.() || "pt-BR";

  /* ---------- ícones outline (stroke 1.75) ---------- */
  const IP = {
    left: '<path d="m15 18-6-6 6-6"/>',
    right: '<path d="m9 18 6-6-6-6"/>',
    cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
    book: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    filter: '<polygon points="22 3 2 3 10 12.5 10 19 14 21 14 12.5 22 3"/>',
    mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/>',
    palette: '<circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.9 0 1.6-.7 1.6-1.7 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.7-1.7 1.7-1.7h2c3 0 5.5-2.5 5.5-5.5C22 6 17.5 2 12 2z"/>',
    expand: '<path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/>',
    shrink: '<path d="M4 14h6v6"/><path d="M20 10h-6V4"/><path d="M14 10l7-7"/><path d="M3 21l7-7"/>',
    note: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    move: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/><path d="m10 16 2 2 4-4"/>',
    open: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    print: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
    play: '<polygon points="6 3 20 12 6 21 6 3"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/>',
    video: '<path d="m22 8-6 4 6 4V8Z"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    minus: '<path d="M5 12h14"/>',
    sparkles: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
    reset: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    decision: '<path d="M12 2 2 7l10 5 10-5-10-5Z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
    pending: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    pen: '<path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>'
  };
  const ico = (n, s = 16) => `<svg class="mp-ico" viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IP[n] || ""}</svg>`;
  /* Quadradinho desenhado à mão (cada um levemente diferente) */
  const BOXES = [
    "M3.6 4.2 C8 3.5 14.5 3.9 20.3 3.6 C20.7 9 20.2 14.6 20.6 20.4 C14.8 20.9 9.2 20.3 3.4 20.7 C3.9 15 3.2 9.6 3.6 4.2 Z",
    "M4 3.7 C9.6 4.1 15 3.4 20.1 4.1 C20.4 9.4 20.9 15.1 20.2 20.2 C15 20.6 9.1 20.1 3.8 20.4 C3.5 14.7 4.2 9.3 4 3.7 Z",
    "M3.4 3.9 C9.1 3.6 14.2 4.3 20.5 3.8 C20.1 9.2 20.6 14.4 20.3 20.5 C14.4 20.2 9.4 20.8 3.7 20.3 C3.2 15.2 3.8 9.1 3.4 3.9 Z"
  ];
  const CHECK = "M6.5 12.5 C8 14 9.3 15.4 10.4 17.2 C12.6 12.6 15.6 8.4 19.6 5.2";
  const chkSvg = (i, done) => `<svg class="ag-box" viewBox="0 0 24 24" aria-hidden="true"><path class="ag-box-b" d="${BOXES[i % BOXES.length]}"/>${done ? `<path class="ag-box-c" d="${CHECK}"/>` : ""}</svg>`;

  /* ---------- preferências (aparência e navegação) ---------- */
  const LS_LOOK = "ziza-agenda-look-v1";
  const LS_PREF = "ziza-agenda-pref-v1";
  const LOOK_DEF = { paper: "auto", lines: "ruled", cover: "leather", binding: "spiral", font: "hand", ink: "blue", size: "m", anim: true };
  const PREF_DEF = { view: "day", scope: "all", status: "all", onlyMine: false, showItems: true, showSpans: true, showCarry: true, types: [], tags: [], newProject: "" };
  const readJson = (k, def) => { try { return { ...def, ...(JSON.parse(localStorage.getItem(k) || "{}") || {}) }; } catch { return { ...def }; } };
  const writeJson = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

  const OPTS = {
    paper: [["auto", "ag.p.auto", "Automático (dia/noite)"], ["cream", "ag.p.cream", "Creme clássico"], ["white", "ag.p.white", "Branco"], ["aged", "ag.p.aged", "Envelhecido"], ["kraft", "ag.p.kraft", "Kraft"], ["modern", "ag.p.modern", "Moderno"], ["night", "ag.p.night", "Noturno"]],
    lines: [["ruled", "ag.l.ruled", "Pautado"], ["dotted", "ag.l.dotted", "Pontilhado"], ["grid", "ag.l.grid", "Quadriculado"], ["plain", "ag.l.plain", "Sem linhas"]],
    cover: [["leather", "ag.c.leather", "Couro marrom"], ["black", "ag.c.black", "Couro preto"], ["wine", "ag.c.wine", "Couro vinho"], ["navy", "ag.c.navy", "Tecido azul"], ["green", "ag.c.green", "Tecido verde"], ["kraft", "ag.c.kraft", "Papelão kraft"], ["minimal", "ag.c.minimal", "Contorno fino"], ["none", "ag.c.none", "Sem capa"]],
    binding: [["spiral", "ag.b.spiral", "Espiral"], ["sewn", "ag.b.sewn", "Costurada"], ["none", "ag.b.none", "Sem encadernação"]],
    font: [["hand", "ag.f.hand", "Manuscrita"], ["quick", "ag.f.quick", "Caneta rápida"], ["script", "ag.f.script", "Cursiva elegante"], ["print", "ag.f.print", "Letra de forma"], ["serif", "ag.f.serif", "Clássica serifada"], ["type", "ag.f.type", "Máquina de escrever"]],
    ink: [["blue", "ag.i.blue", "Azul caneta"], ["black", "ag.i.black", "Preto"], ["graphite", "ag.i.graphite", "Grafite"], ["green", "ag.i.green", "Verde"], ["purple", "ag.i.purple", "Roxo"], ["brown", "ag.i.brown", "Sépia"], ["project", "ag.i.project", "Cor do projeto"]],
    size: [["s", "ag.s.s", "Pequeno"], ["m", "ag.s.m", "Médio"], ["l", "ag.s.l", "Grande"]]
  };

  /* ---------- estado ---------- */
  const S = {
    host: null, root: null, date: "", look: null, pref: null, q: "", loading: false, loadTried: new Set(),
    lastRefresh: 0, turn: "", justDone: "", pendingRender: false, pop: null, noteKey: "", searchOpen: false,
    max: false, dragKey: "", fitBound: false, keysBound: false, map: new Map()
  };
  const today = () => K().todayIso();
  const isMobile = () => (root.innerWidth || 1200) < 760;
  const isPro = () => H().mode?.() === "professional";
  const prefs = () => S.pref || (S.pref = readJson(LS_PREF, PREF_DEF));
  const look = () => S.look || (S.look = readJson(LS_LOOK, LOOK_DEF));
  const savePref = () => writeJson(LS_PREF, prefs());
  const saveLook = () => writeJson(LS_LOOK, look());

  /* ---------- fontes manuscritas (Google Fonts, com alternativas do sistema) ---------- */
  function ensureFonts() {
    if (doc.getElementById("agFonts")) return;
    const l = doc.createElement("link");
    l.id = "agFonts";
    l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=Caveat:wght@400;600;700&family=Kalam:wght@400;700&family=Dancing+Script:wght@500;700&family=Courier+Prime:wght@400;700&display=swap";
    doc.head.appendChild(l);
  }

  /* ---------- datas no idioma do usuário ---------- */
  const dfmt = (iso, o) => { try { return new Intl.DateTimeFormat(lang(), o).format(K().parseIso(iso)); } catch { return iso; } };
  const cap = t => (t ? t.charAt(0).toLocaleUpperCase() + t.slice(1) : t);
  const wdLong = iso => cap(dfmt(iso, { weekday: "long" }));
  const monthYear = iso => cap(dfmt(iso, { month: "long", year: "numeric" }));
  const dayShort = iso => dfmt(iso, { day: "2-digit", month: "short" });
  const monthShort = iso => dfmt(iso, { month: "short" });

  /* ---------- projetos e entradas ---------- */
  function projectList() {
    const h = H();
    const list = (h.listProjects?.() || []).filter(p => p && p.id);
    const cur = h.mode?.();
    const current = list.filter(x => !cur || x.mode === cur || !x.mode).map(x => x.id);
    const p = prefs();
    let ids;
    if (p.scope === "selected") ids = h.selectedIds?.() || [];
    else if (Array.isArray(p.scope)) ids = p.scope.filter(id => list.some(x => x.id === id));
    else ids = current; // "todos": só os projetos do modo atual; o outro modo entra pela caixinha
    if (!ids.length) ids = h.selectedIds?.() || [];
    return { all: list, ids, current };
  }
  function projects() {
    const h = H();
    const { ids } = projectList();
    const out = [];
    for (const id of ids) {
      const tr = h.getProject?.(id);
      if (!tr || !tr.data) continue;
      out.push({
        id, trip: tr, name: tr.name || tr.data.title || "", data: tr.data,
        color: tr.data?.params?.agendaColor || K().colorFor(id),
        isDone: a => Boolean(h.isDone ? h.isDone(a, tr) : a.completed),
        canEdit: tr.role !== "viewer" && !h.otherMode?.(tr)
      });
    }
    return out;
  }
  async function ensureLoaded(force) {
    const h = H();
    if (!h.loadProject || S.loading) return;
    const { ids } = projectList();
    const activeId = h.activeId?.();
    const todo = ids.filter(id => (force ? id !== activeId : !h.getProject?.(id)) && (force || !S.loadTried.has(id)));
    if (!todo.length) return;
    S.loading = true;
    todo.forEach(id => S.loadTried.add(id));
    if (S.root) S.root.classList.add("is-loading");
    await Promise.all(todo.map(id => h.loadProject(id, Boolean(force)).catch(() => null)));
    S.loading = false;
    S.lastRefresh = Date.now();
    render();
  }
  function findEntry(key) { return S.map.get(key) || null; }
  function ctxOf(e) {
    const tr = H().getProject?.(e.tripId);
    const a = (tr?.data?.activities || []).find(x => x && String(x.id) === String(e.cardId));
    return tr && a ? { trip: tr, a } : null;
  }
  function userName() {
    const u = root.FeriasApi?.getUser?.();
    return String(u?.nickname || u?.name || "").trim();
  }
  function persist(trip, msg) {
    H().save?.(trip, msg || "");
    render();
  }

  /* ---------- intervalo visível ---------- */
  function range() {
    const d = S.date;
    const v = prefs().view;
    if (v === "week") { const s = K().weekStart(d); return { from: s, to: K().addDays(s, 6) }; }
    if (v === "month") { const g = K().monthGrid(d); return { from: g[0], to: g[41] }; }
    return { from: d, to: isMobile() ? d : K().addDays(d, 1) };
  }
  function step(dir) {
    const v = prefs().view;
    if (v === "week") S.date = K().addDays(S.date, 7 * dir);
    else if (v === "month") S.date = K().addMonths(S.date, dir);
    else S.date = K().addDays(S.date, (isMobile() ? 1 : 2) * dir);
    S.turn = dir > 0 ? "next" : "prev";
    render();
  }
  function goto(iso, view) {
    if (!K().validIso(iso)) return;
    S.turn = iso > S.date ? "next" : iso < S.date ? "prev" : "";
    S.date = iso;
    if (view) { prefs().view = view; savePref(); }
    render();
  }

  /* ---------- render principal ---------- */
  function render(hostEl) {
    if (hostEl) S.host = hostEl;
    if (!S.host || !K() || !H().mode) return;
    const ae = doc.activeElement;
    if (S.root && S.root.isConnected && ae && S.root.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && ae.value) {
      S.pendingRender = true; // não apaga o que a pessoa está escrevendo
      return;
    }
    S.pendingRender = false;
    if (!S.date) S.date = today();
    ensureFonts();
    const L = look(), P = prefs();
    const projs = projects();
    const { from, to } = range();
    const raw = K().buildEntries(projs, { from, to, showItems: P.showItems, showSpans: P.showSpans });
    const me = H().me?.() || [];
    const list = K().applyFilters(raw, { q: S.q, status: P.status, types: P.types, tags: P.tags, onlyMine: P.onlyMine, me }, today());
    S.map = new Map(list.map(e => [e.key, e]));
    const days = K().groupByDay(list);
    // v172: o filtro pode esconder o "Ficou para trás" para ver só o que é do dia
    const showCarry = P.view === "day" && P.showCarry !== false && from <= today() && to >= today();
    const carry = showCarry ? K().carryOver(projs, today()).filter(e => K().applyFilters([e], { types: P.types, tags: P.tags, onlyMine: P.onlyMine, me, q: S.q }).length) : [];
    carry.forEach(e => S.map.set(e.key, e));

    const paper = L.paper === "auto" ? (doc.documentElement.getAttribute("data-theme") === "light" ? "cream" : "night") : L.paper;
    const cls = [
      "ag-root", `ag-paper-${paper}`, `ag-lines-${L.lines}`, `ag-cover-${L.cover}`, `ag-bind-${L.binding}`,
      `ag-font-${L.font}`, `ag-ink-${L.ink}`, `ag-size-${L.size}`, `ag-view-${P.view}`,
      L.anim ? "ag-anim" : "", isMobile() ? "is-mobile" : "", S.max ? "ag-max" : "", S.loading ? "is-loading" : ""
    ].filter(Boolean).join(" ");

    let book = "";
    if (P.view === "week") book = weekSpread(days);
    else if (P.view === "month") book = monthSpread(days);
    else {
      const d1 = S.date, d2 = K().addDays(S.date, 1);
      book = pageWrap("left", dayPage(d1, days[d1], d1 === today() ? carry : []))
        + (isMobile() ? "" : `<div class="ag-spine" aria-hidden="true"></div>${pageWrap("right", dayPage(d2, days[d2], d2 === today() ? carry : []))}`);
    }

    S.host.innerHTML = `<div class="${cls}" tabindex="-1">
      ${toolbar(projs)}
      <div class="ag-desk">
        <div class="ag-book ${S.turn ? `ag-turn-${S.turn}` : ""}" data-swipe>
          ${book}
          ${ribbons()}
        </div>
      </div>
      ${S.loading ? `<div class="ag-loading">${esc(T("ag.loading", "Abrindo os projetos…"))}</div>` : ""}
    </div>`;
    S.root = S.host.querySelector(".ag-root");
    if (S.turn) {
      const b = S.root.querySelector(".ag-book");
      setTimeout(() => b && b.classList.remove("ag-turn-next", "ag-turn-prev"), 480);
      S.turn = "";
    }
    bind();
    fit();
    if (S.justDone) setTimeout(() => { S.justDone = ""; }, 900);
    if (S.noteKey) {
      const inp = S.root.querySelector(`[data-note-form="${cssEsc(S.noteKey)}"] input`);
      if (inp) inp.focus();
    }
    // projetos ainda não carregados (escopo "todos") chegam em segundo plano
    if (!S.loading) {
      const stale = Date.now() - S.lastRefresh > 120000;
      ensureLoaded(stale && S.lastRefresh > 0);
      if (!S.lastRefresh) S.lastRefresh = Date.now();
    }
  }
  const cssEsc = s => (root.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/"/g, '\\"'));

  function toolbar(projs) {
    const P = prefs();
    const v = P.view;
    let title;
    if (v === "week") { const s = K().weekStart(S.date), e = K().addDays(s, 6); title = `${dayShort(s)} – ${dayShort(e)} ${e.slice(0, 4)}`; }
    else if (v === "month") title = monthYear(S.date);
    else title = isMobile() ? dfmt(S.date, { day: "numeric", month: "long", year: "numeric" }) : `${dayShort(S.date)} – ${dfmt(K().addDays(S.date, 1), { day: "2-digit", month: "short", year: "numeric" })}`;
    const nFilters = (P.status !== "all" ? 1 : 0) + (P.onlyMine ? 1 : 0) + P.types.length + P.tags.length + (P.scope !== "all" ? 1 : 0) + (!P.showItems ? 1 : 0) + (P.showCarry === false ? 1 : 0);
    const seg = (id, label) => `<button type="button" class="${v === id ? "active" : ""}" data-view="${id}" aria-pressed="${v === id}">${esc(label)}</button>`;
    return `<div class="ag-bar" role="toolbar" aria-label="${esc(T("ag.title", "Minha Agenda"))}">
      <div class="ag-bar-l">
        <button type="button" class="btn ghost small ag-today" data-nav="today">${esc(T("ag.today", "Hoje"))}</button>
        <button type="button" class="icon-btn" data-nav="prev" aria-label="${esc(T("ag.prev", "Página anterior"))}">${ico("left", 18)}</button>
        <button type="button" class="icon-btn" data-nav="next" aria-label="${esc(T("ag.next", "Próxima página"))}">${ico("right", 18)}</button>
        <button type="button" class="ag-title-btn" data-act="pickdate" title="${esc(T("ag.goDate", "Ir para uma data"))}">${ico("cal", 16)}<span>${esc(title)}</span></button>
        <input type="date" class="ag-date-input" data-date-input value="${esc(S.date)}" tabindex="-1" aria-hidden="true">
      </div>
      <div class="seg ag-seg">${seg("day", T("ag.v.day", "Dia"))}${seg("week", T("ag.v.week", "Semana"))}${seg("month", T("ag.v.month", "Mês"))}</div>
      <div class="ag-bar-r">
        <div class="ag-search ${S.searchOpen || S.q ? "open" : ""}">
          <button type="button" class="icon-btn" data-act="search" aria-label="${esc(T("ag.search", "Buscar na agenda"))}">${ico("search", 17)}</button>
          <input type="search" data-q value="${esc(S.q)}" placeholder="${esc(T("ag.searchPh", "Buscar compromisso…"))}">
        </div>
        <button type="button" class="btn ghost small ${nFilters ? "has-badge" : ""}" data-act="filters">${ico("filter", 15)}<span>${esc(T("ag.filters", "Filtros"))}</span>${nFilters ? `<b class="ag-badge">${nFilters}</b>` : ""}</button>
        <button type="button" class="btn ghost small ag-rec-btn ${R.state === "rec" || R.state === "paused" ? "is-rec" : ""}" data-act="record">${ico("mic", 15)}<span>${esc(R.state === "rec" || R.state === "paused" ? T("ag.r.recording", "Gravando") : T("ag.r.btn", "Gravar reunião"))}</span></button>
        <button type="button" class="icon-btn" data-act="look" aria-label="${esc(T("ag.look", "Aparência da agenda"))}" title="${esc(T("ag.look", "Aparência da agenda"))}">${ico("palette", 17)}</button>
        <button type="button" class="icon-btn" data-act="print" aria-label="${esc(T("ag.print", "Imprimir"))}" title="${esc(T("ag.print", "Imprimir"))}">${ico("print", 17)}</button>
        <button type="button" class="icon-btn" data-act="fullscreen" aria-label="${esc(S.max ? T("ag.exitFull", "Sair da tela cheia") : T("ag.full", "Tela cheia"))}" title="${esc(S.max ? T("ag.exitFull", "Sair da tela cheia") : T("ag.full", "Tela cheia"))}">${ico(S.max ? "shrink" : "expand", 17)}</button>
      </div>
    </div>
    ${S.q ? searchResults(projs) : ""}`;
  }

  function searchResults(projs) {
    const from = K().addDays(today(), -180), to = K().addDays(today(), 365);
    const all = K().applyFilters(K().buildEntries(projs, { from, to, showSpans: false, showItems: prefs().showItems }), { q: S.q });
    const list = all.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0)).slice(0, 40);
    return `<div class="ag-results" role="listbox">
      ${list.length ? list.map(e => `<button type="button" class="ag-res" data-go="${e.day}"><span class="ag-res-d">${esc(dayShort(e.day))}${e.time ? ` · ${esc(e.time)}` : ""}</span><span class="ag-res-t">${esc(e.title)}</span><span class="ag-res-p" style="color:${esc(e.color)}">${esc(e.projectName)}</span></button>`).join("")
        : `<p class="ag-res-empty">${esc(T("ag.noResults", "Nada encontrado entre 6 meses atrás e 1 ano à frente."))}</p>`}
    </div>`;
  }

  function ribbons() {
    if (isMobile()) return "";
    const y = S.date.slice(0, 4);
    const cur = S.date.slice(0, 7);
    let html = `<nav class="ag-ribbons" aria-label="${esc(T("ag.months", "Meses"))}">`;
    html += `<button type="button" class="ag-rib ag-rib-today" data-nav="today" title="${esc(T("ag.today", "Hoje"))}">${esc(T("ag.todayShort", "Hoje"))}</button>`;
    for (let m = 1; m <= 12; m++) {
      const iso = `${y}-${String(m).padStart(2, "0")}-01`;
      html += `<button type="button" class="ag-rib ${iso.slice(0, 7) === cur ? "active" : ""}" data-month="${iso}">${esc(monthShort(iso).replace(".", ""))}</button>`;
    }
    return html + "</nav>";
  }

  const pageWrap = (side, inner) => `<section class="ag-page ag-${side}">${inner}</section>`;

  /* ---------- página do dia ---------- */
  function dayPage(iso, g, carry) {
    const lines = g?.lines || [];
    const spans = g?.spans || [];
    const ins = K().dayInsights(lines);
    const isToday = iso === today();
    const P = prefs();
    const sum = [];
    if (ins.total) sum.push(T("ag.sum.items", "{n} na página", { n: ins.total }));
    if (ins.done) sum.push(T("ag.sum.done", "{n} feito(s)", { n: ins.done }));
    if (ins.conflicts.size) sum.push(T("ag.sum.conflicts", "{n} horário(s) em conflito", { n: ins.conflicts.size }));
    if (ins.free.length && ins.total) sum.push(T("ag.sum.free", "livre {from}–{to}", ins.free[0]));
    const head = `<header class="ag-dayhead">
      <div class="ag-daynum">${Number(iso.slice(8, 10))}</div>
      <div class="ag-daytxt"><div class="ag-wd">${esc(wdLong(iso))}</div><div class="ag-my">${esc(monthYear(iso))}</div></div>
      ${isToday ? `<span class="ag-stamp">${esc(T("ag.today", "Hoje"))}</span>` : ""}
      <div class="ag-load ag-load-${ins.level}" title="${esc(T("ag.load", "Carga do dia"))}"><i style="width:${ins.pct}%"></i></div>
    </header>
    ${sum.length ? `<p class="ag-summary">${esc(sum.join(" · "))}</p>` : ""}`;
    const spanHtml = spans.length ? `<div class="ag-spans" aria-label="${esc(T("ag.ongoing", "Em andamento"))}">
      <span class="ag-spans-lbl">${esc(T("ag.ongoing", "Em andamento"))}</span>
      ${spans.map(e => `<button type="button" class="ag-span ${e.done ? "is-done" : ""}" data-open="${esc(e.key)}" style="--pc:${esc(e.color)}">${esc(e.title)}<small>${esc(T("ag.until", "até {d}", { d: dayShort(e.end) }))}</small></button>`).join("")}
    </div>` : "";
    const carryHtml = carry.length ? `<aside class="ag-postit" aria-label="${esc(T("ag.carry", "Ficou para trás"))}">
      <h4>${esc(T("ag.carry", "Ficou para trás"))} <small>(${carry.length})</small></h4>
      <ul>${carry.slice(0, 8).map(e => `<li>
        <button type="button" class="ag-chk sm" data-chk="${esc(e.key)}" role="checkbox" aria-checked="false" aria-label="${esc(T("ag.markDone", "Marcar como feito"))}">${chkSvg(0, false)}</button>
        <span class="ag-pi-t"><button type="button" class="ag-link" data-open="${esc(e.key)}">${esc(e.title)}</button><small>${esc(dayShort(e.day))} · ${esc(e.projectName)}</small></span>
        <span class="ag-pi-a"><button type="button" class="ag-mini" data-carry-today="${esc(e.key)}">${esc(T("ag.toToday", "Hoje"))}</button><button type="button" class="ag-mini" data-resched="${esc(e.key)}">${esc(T("ag.reschedule", "Remarcar"))}</button></span>
      </li>`).join("")}</ul>
      ${carry.length > 8 ? `<p class="ag-more">${esc(T("ag.carryMore", "+{n} pendência(s) mais antigas", { n: carry.length - 8 }))}</p>` : ""}
    </aside>` : "";
    const rows = lines.map((e, i) => lineHtml(e, i, ins.conflicts.has(e.key), iso)).join("");
    const canAdd = projects().some(p => p.canEdit);
    const empty = !lines.length && !spans.length && !carry.length
      ? `<p class="ag-empty">${esc(isToday ? T("ag.emptyToday", "Página em branco. Escreva abaixo o que precisa fazer hoje.") : T("ag.empty", "Nada marcado para este dia."))}</p>` : "";
    return `<div class="ag-page-in" data-day="${iso}">
      ${head}${spanHtml}${carryHtml}
      <ol class="ag-lines">${rows}</ol>
      ${empty}
      ${canAdd ? `<form class="ag-new" data-quick="${iso}" autocomplete="off">
        <span class="ag-new-plus" aria-hidden="true">+</span>
        <input type="text" maxlength="200" placeholder="${esc(T("ag.newPh", "Escreva aqui… ex.: 14h reunião com João"))}" aria-label="${esc(T("ag.newAria", "Novo compromisso neste dia"))}">
        ${projectPicker()}
      </form>` : ""}
      ${P.view === "day" && !isMobile() ? `<div class="ag-foot">${esc(dfmt(iso, { day: "numeric", month: "long" }))}</div>` : ""}
    </div>`;
  }

  function projectPicker() {
    const editable = projects().filter(p => p.canEdit);
    if (editable.length <= 1) return "";
    const cur = prefs().newProject && editable.some(p => p.id === prefs().newProject) ? prefs().newProject : (H().activeId?.() && editable.some(p => p.id === H().activeId()) ? H().activeId() : editable[0].id);
    return `<select class="ag-new-proj" data-new-proj aria-label="${esc(T("ag.newProj", "Projeto do novo cartão"))}">${editable.map(p => `<option value="${esc(p.id)}" ${p.id === cur ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select>`;
  }

  function lineHtml(e, i, conflict, iso) {
    const late = !e.done && e.day < today() && e.role !== "start";
    const prio = K().fold(e.priority);
    const hl = prio === "critica" ? "ag-hl-crit" : prio === "alta" ? "ag-hl-high" : "";
    const ctx = ctxOf(e);
    const notes = ctx ? K().notesForDay(ctx.a, iso) : [];
    const roleTxt = e.role === "start" ? T("ag.role.start", "começa") : e.role === "end" ? T("ag.role.end", "prazo") : "";
    const meta = [
      `<span class="ag-dot" style="background:${esc(e.color)}"></span>${esc(e.projectName)}`,
      e.kind === "item" ? esc(T("ag.itemOf", "checklist de “{c}”", { c: e.parentTitle })) : esc(e.type || ""),
      roleTxt ? `<em>${esc(roleTxt)}</em>` : "",
      e.location ? `${ico("pin", 12)}${esc(e.location)}` : "",
      e.assignees?.length ? esc(e.assignees.slice(0, 3).join(", ")) : ""
    ].filter(Boolean).join('<span class="ag-sep">·</span>');
    const k = esc(e.key);
    return `<li class="ag-line ${e.done ? "is-done" : ""} ${S.justDone === e.key ? "just-done" : ""} ${late ? "is-late" : ""} ${conflict ? "is-conflict" : ""} ${e.kind === "item" ? "is-item" : ""}" data-key="${k}" ${e.canEdit ? 'draggable="true"' : ""} style="--pc:${esc(e.color)}">
      <span class="ag-time">${e.time ? `<b>${esc(e.time)}</b>${e.endTime ? `<small>${esc(e.endTime)}</small>` : ""}` : ""}</span>
      <button type="button" class="ag-chk" data-chk="${k}" role="checkbox" aria-checked="${e.done}" ${e.canEdit ? "" : "disabled"} aria-label="${esc(e.done ? T("ag.markUndone", "Desmarcar") : T("ag.markDone", "Marcar como feito"))}">${chkSvg(i, e.done)}</button>
      <div class="ag-txt">
        <button type="button" class="ag-title ${hl}" data-open="${k}">${esc(e.title)}</button>
        ${late ? `<span class="ag-late-tag">${esc(T("ag.late", "atrasado"))}</span>` : ""}
        <div class="ag-meta">${meta}</div>
        ${notes.length ? `<ul class="ag-notes">${notes.slice(-4).map(n => {
          // v173: cada anotação pode ser editada ou excluída (muda junto nas observações do cartão)
          const ni = ctx.a.agendaNotes.indexOf(n);
          const nk = `${k}|${ni}`;
          if (S.noteEdit === `${e.key}|${ni}`) return `<li class="ag-note-edit"><form class="ag-note-form" data-note-edit="${nk}"><textarea rows="2" maxlength="2000" aria-label="${esc(T("ag.noteEdit", "Editar anotação"))}">${esc(n.text)}</textarea><span class="ag-note-btns"><button type="submit" class="ag-mini">${esc(T("ag.save", "Salvar"))}</button><button type="button" class="ag-mini" data-note-cancel>${esc(T("ag.noteCancel", "Cancelar"))}</button></span></form></li>`;
          return `<li><span class="ag-note-t">${esc(n.text)}</span>${e.canEdit ? `<span class="ag-note-acts"><button type="button" class="ag-note-b" data-note-ed="${nk}" title="${esc(T("ag.noteEdit", "Editar anotação"))}" aria-label="${esc(T("ag.noteEdit", "Editar anotação"))}">${ico("pen", 13)}</button><button type="button" class="ag-note-b" data-note-del="${nk}" title="${esc(T("ag.noteDel", "Excluir anotação"))}" aria-label="${esc(T("ag.noteDel", "Excluir anotação"))}">${ico("trash", 13)}</button></span>` : ""}</li>`;
        }).join("")}</ul>` : ""}
        ${S.noteKey === e.key ? `<form class="ag-note-form" data-note-form="${k}"><input type="text" maxlength="400" placeholder="${esc(T("ag.notePh", "Sua anotação vai para as observações do cartão…"))}"><button type="submit" class="ag-mini">${esc(T("ag.save", "Salvar"))}</button></form>` : ""}
      </div>
      <div class="ag-acts">
        ${e.meetingLink ? `<a class="ag-act" href="${esc(e.meetingLink)}" target="_blank" rel="noopener" title="${esc(T("ag.join", "Entrar na reunião"))}">${ico("video", 15)}</a>` : ""}
        ${e.canEdit ? `<button type="button" class="ag-act" data-note="${k}" title="${esc(T("ag.note", "Anotar"))}">${ico("note", 15)}</button>
        <button type="button" class="ag-act" data-resched="${k}" title="${esc(T("ag.reschedule", "Remarcar"))}">${ico("move", 15)}</button>
        ${e.kind === "card" ? `<button type="button" class="ag-act" data-time="${k}" title="${esc(T("ag.setTime", "Horário"))}">${ico("clock", 15)}</button>` : ""}` : ""}
        <button type="button" class="ag-act" data-open="${k}" title="${esc(T("ag.openCard", "Abrir cartão"))}">${ico("open", 15)}</button>
      </div>
    </li>`;
  }

  /* ---------- semana (página dupla de planner) ---------- */
  function weekSpread(days) {
    const s = K().weekStart(S.date);
    const cell = iso => {
      const g = days[iso] || { lines: [], spans: [] };
      const ins = K().dayInsights(g.lines);
      return `<div class="ag-wcell ${iso === today() ? "is-today" : ""}" data-day="${iso}">
        <button type="button" class="ag-wh" data-go-day="${iso}"><b>${Number(iso.slice(8))}</b><span>${esc(wdLong(iso))}</span>${ins.total ? `<small>${ins.done}/${ins.total}</small>` : ""}</button>
        ${g.spans.length ? `<div class="ag-wspans">${g.spans.slice(0, 3).map(e => `<span style="--pc:${esc(e.color)}">${esc(e.title)}</span>`).join("")}</div>` : ""}
        <ol class="ag-wlines">${g.lines.map((e, i) => `<li class="ag-wl ${e.done ? "is-done" : ""} ${ins.conflicts.has(e.key) ? "is-conflict" : ""}" data-key="${esc(e.key)}" ${e.canEdit ? 'draggable="true"' : ""} style="--pc:${esc(e.color)}">
          <button type="button" class="ag-chk sm" data-chk="${esc(e.key)}" role="checkbox" aria-checked="${e.done}" ${e.canEdit ? "" : "disabled"} aria-label="${esc(T("ag.markDone", "Marcar como feito"))}">${chkSvg(i, e.done)}</button>
          ${e.time ? `<span class="ag-wt">${esc(e.time)}</span>` : ""}<button type="button" class="ag-title" data-open="${esc(e.key)}">${esc(e.title)}</button>
        </li>`).join("")}</ol>
      </div>`;
    };
    const d = i => K().addDays(s, i);
    const weekLines = Array.from({ length: 7 }, (_, i) => days[d(i)]?.lines || []).flat();
    const done = weekLines.filter(e => e.done).length;
    const summary = `<div class="ag-wcell ag-wsum">
      <h4>${esc(T("ag.weekSum", "Resumo da semana"))}</h4>
      <p class="ag-big">${done}<small>/${weekLines.length}</small></p>
      <p>${esc(T("ag.weekDone", "compromissos concluídos"))}</p>
      ${weekLines.length ? `<div class="ag-load ag-load-${done === weekLines.length ? "light" : "medium"}"><i style="width:${Math.round((done / weekLines.length) * 100)}%"></i></div>` : ""}
    </div>`;
    if (isMobile()) return pageWrap("left", `<div class="ag-week-grid">${[0, 1, 2, 3, 4, 5, 6].map(i => cell(d(i))).join("")}</div>`);
    return pageWrap("left", `<div class="ag-week-grid">${cell(d(0))}${cell(d(1))}${cell(d(2))}${summary}</div>`)
      + `<div class="ag-spine" aria-hidden="true"></div>`
      + pageWrap("right", `<div class="ag-week-grid">${cell(d(3))}${cell(d(4))}${cell(d(5))}${cell(d(6))}</div>`);
  }

  /* ---------- mês ---------- */
  function monthSpread(days) {
    const grid = K().monthGrid(S.date);
    const m = S.date.slice(0, 7);
    const wdNames = grid.slice(0, 7).map(iso => dfmt(iso, { weekday: "short" }).replace(".", ""));
    const cells = grid.map(iso => {
      const g = days[iso] || { lines: [], spans: [] };
      const items = g.lines;
      return `<button type="button" class="ag-mcell ${iso.slice(0, 7) !== m ? "is-out" : ""} ${iso === today() ? "is-today" : ""}" data-go-day="${iso}" data-day="${iso}">
        <b>${Number(iso.slice(8))}</b>
        ${items.slice(0, 3).map(e => `<span class="ag-mi ${e.done ? "is-done" : ""}" style="--pc:${esc(e.color)}">${e.time ? `${esc(e.time)} ` : ""}${esc(e.title)}</span>`).join("")}
        ${items.length > 3 ? `<span class="ag-mmore">+${items.length - 3}</span>` : ""}
      </button>`;
    }).join("");
    const left = pageWrap("left", `<div class="ag-month"><h3 class="ag-mtitle">${esc(monthYear(S.date))}</h3>
      <div class="ag-mgrid">${wdNames.map(w => `<span class="ag-mwd">${esc(w)}</span>`).join("")}${cells}</div></div>`);
    if (isMobile()) return left;
    const upcoming = Object.entries(days).filter(([iso]) => iso.slice(0, 7) === m && iso >= today())
      .sort(([a], [b]) => (a < b ? -1 : 1)).flatMap(([, g]) => g.lines.filter(e => !e.done)).slice(0, 14);
    const late = Object.entries(days).filter(([iso]) => iso.slice(0, 7) === m && iso < today()).flatMap(([, g]) => g.lines.filter(e => !e.done && e.role !== "start"));
    const right = pageWrap("right", `<div class="ag-month-side">
      <h4>${esc(T("ag.nextUp", "Próximos neste mês"))}</h4>
      ${upcoming.length ? `<ul class="ag-up">${upcoming.map(e => `<li style="--pc:${esc(e.color)}"><button type="button" class="ag-link" data-go="${e.day}"><b>${esc(dayShort(e.day))}</b> ${e.time ? esc(e.time) + " · " : ""}${esc(e.title)}</button></li>`).join("")}</ul>` : `<p class="ag-empty">${esc(T("ag.nothingNext", "Nada pendente pela frente neste mês."))}</p>`}
      ${late.length ? `<h4 class="ag-late-h">${esc(T("ag.lateMonth", "Atrasados neste mês: {n}", { n: late.length }))}</h4>` : ""}
    </div>`);
    return left + `<div class="ag-spine" aria-hidden="true"></div>` + right;
  }

  /* ---------- ações (tudo volta para o cartão) ---------- */
  function toggleDone(key) {
    const e = findEntry(key);
    if (!e || !e.canEdit) return;
    const ctx = ctxOf(e);
    if (!ctx) return toast(T("ag.cardMissing", "Cartão não encontrado. Atualize a página."));
    if (e.kind === "item") {
      const sts = Array.isArray(ctx.a.subtasks) ? ctx.a.subtasks : [];
      const st = (e.subtaskId && sts.find(x => x && x.id === e.subtaskId)) || sts[e.subtaskIdx];
      if (!st) return;
      st.done = !st.done;
      if (st.done) st.doneAt = new Date().toISOString();
      S.justDone = st.done ? key : "";
      persist(ctx.trip, st.done ? T("ag.itemDone", "Item concluído no checklist de “{c}”", { c: ctx.a.name || "" }) : "");
      return;
    }
    S.justDone = e.done ? "" : key;
    if (H().toggleDone) { H().toggleDone(e.cardId, ctx.trip); render(); }
    else { ctx.a.completed = !e.done; persist(ctx.trip, ""); }
  }
  function openCard(key) {
    const e = findEntry(key);
    if (!e) return;
    if (S.max) exitMax();
    H().openCard?.(e.cardId, e.tripId);
  }
  function addNote(key, text) {
    const e = findEntry(key);
    const ctx = e && ctxOf(e);
    if (!ctx || !String(text || "").trim()) return;
    K().appendNote(ctx.a, text, { day: e.day, by: userName() });
    S.noteKey = "";
    persist(ctx.trip, T("ag.noteSaved", "Anotação salva no cartão “{c}”", { c: ctx.a.name || "" }));
  }
  /* v173: a anotação muda nos dois lugares — no dia da agenda e nas observações do cartão */
  function saveNoteEdit(key, idx, text) {
    const e = findEntry(key);
    const ctx = e && ctxOf(e);
    S.noteEdit = "";
    try { doc.activeElement?.blur?.(); } catch {}
    if (!ctx) return render();
    if (!String(text || "").trim()) return removeNote(key, idx);
    const n = ctx.a.agendaNotes?.[idx];
    if (n && n.text === String(text).trim()) return render();
    const res = K().editNote(ctx.a, idx, text);
    if (!res.ok) return render();
    ctx.a.updatedAt = new Date().toISOString();
    persist(ctx.trip, res.synced ? T("ag.noteEdited", "Anotação alterada também no cartão “{c}”", { c: ctx.a.name || "" })
      : T("ag.noteEditedOnly", "Anotação alterada. Ela já não estava nas observações do cartão “{c}”.", { c: ctx.a.name || "" }));
  }
  function removeNote(key, idx) {
    const e = findEntry(key);
    const ctx = e && ctxOf(e);
    const n = ctx?.a.agendaNotes?.[idx];
    if (!n) return;
    if (!root.confirm(T("ag.noteDelConfirm", "Excluir esta anotação? Ela também sai das observações do cartão."))) return;
    const res = K().deleteNote(ctx.a, idx);
    if (!res.ok) return;
    ctx.a.updatedAt = new Date().toISOString();
    persist(ctx.trip, T("ag.noteDeleted", "Anotação excluída do cartão “{c}”", { c: ctx.a.name || "" }));
  }
  function moveEntry(key, toDay, mode) {
    const e = findEntry(key);
    const ctx = e && ctxOf(e);
    if (!ctx || !K().validIso(toDay)) return;
    if (e.kind === "item") {
      const sts = Array.isArray(ctx.a.subtasks) ? ctx.a.subtasks : [];
      const st = (e.subtaskId && sts.find(x => x && x.id === e.subtaskId)) || sts[e.subtaskIdx];
      if (!st) return;
      st.dueDate = toDay;
    } else if (mode === "deadline") K().rescheduleTo(ctx.a, toDay);
    else if (!K().shiftCard(ctx.a, e.day, toDay)) return;
    ctx.a.updatedAt = new Date().toISOString();
    persist(ctx.trip, T("ag.moved", "“{c}” remarcado para {d}", { c: e.title, d: dayShort(toDay) }));
  }
  function setTime(key, start, end) {
    const e = findEntry(key);
    const ctx = e && ctxOf(e);
    if (!ctx) return;
    ctx.a.startTime = start || "";
    ctx.a.endTime = end && start && end > start ? end : "";
    ctx.a.updatedAt = new Date().toISOString();
    persist(ctx.trip, T("ag.timeSaved", "Horário atualizado"));
  }
  function quickAdd(iso, text, projId) {
    const parsed = K().parseQuickLine(text);
    if (!parsed.title) return;
    const editable = projects().filter(p => p.canEdit);
    const target = editable.find(p => p.id === projId) || editable.find(p => p.id === H().activeId?.()) || editable[0];
    if (!target) return toast(T("ag.readOnly", "Nenhum projeto editável selecionado."));
    const day = parsed.dayOffset ? K().addDays(iso, parsed.dayOffset) : iso;
    const card = H().createCard?.(target.trip, { name: parsed.title, start: day, end: day, startTime: parsed.time, endTime: parsed.endTime });
    if (!card) return;
    prefs().newProject = target.id;
    savePref();
    persist(target.trip, T("ag.created", "“{c}” anotado em {d}", { c: parsed.title, d: dayShort(day) }));
    if (day !== iso && prefs().view === "day" && (day < S.date || day > K().addDays(S.date, isMobile() ? 0 : 1))) goto(day);
  }

  /* ---------- popovers (remarcar, horário, filtros, aparência) ---------- */
  function closePop() {
    if (S.pop) { S.pop.remove(); S.pop = null; }
  }
  function popAt(anchor, html, cls = "") {
    closePop();
    const p = doc.createElement("div");
    p.className = `ag-pop ${cls}`;
    p.innerHTML = html;
    (S.root || doc.body).appendChild(p);
    const r = anchor.getBoundingClientRect();
    const host = (S.root || doc.body).getBoundingClientRect();
    const w = Math.min(p.offsetWidth || 300, (root.innerWidth || 400) - 16);
    let left = r.left - host.left;
    if (r.left + w > (root.innerWidth || 1200) - 8) left = Math.max(8, (root.innerWidth || 1200) - 8 - w - host.left);
    p.style.left = Math.max(8 - host.left, left) + "px";
    p.style.top = (r.bottom - host.top + 6) + "px";
    S.pop = p;
    setTimeout(() => {
      const off = ev => {
        if (!S.pop) return doc.removeEventListener("pointerdown", off, true);
        if (S.pop.contains(ev.target) || anchor.contains(ev.target)) return;
        closePop();
        doc.removeEventListener("pointerdown", off, true);
      };
      doc.addEventListener("pointerdown", off, true);
    }, 0);
    return p;
  }
  function openReschedule(anchor, key, deadlineMode) {
    const e = findEntry(key);
    if (!e) return;
    const base = deadlineMode ? today() : e.day;
    const nextMon = K().addDays(K().weekStart(today()), 7);
    const p = popAt(anchor, `<p class="ag-pop-h">${esc(T("ag.moveTo", "Remarcar “{c}” para", { c: e.title }))}</p>
      <div class="ag-pop-quick">
        <button type="button" class="ag-mini" data-d="${today()}">${esc(T("ag.toToday", "Hoje"))}</button>
        <button type="button" class="ag-mini" data-d="${K().addDays(today(), 1)}">${esc(T("ag.tomorrow", "Amanhã"))}</button>
        <button type="button" class="ag-mini" data-d="${nextMon}">${esc(T("ag.nextMonday", "Próxima segunda"))}</button>
        <button type="button" class="ag-mini" data-d="${K().addDays(base, 7)}">${esc(T("ag.plusWeek", "+1 semana"))}</button>
      </div>
      <label class="ag-pop-f"><span>${esc(T("ag.otherDate", "Outra data"))}</span><input type="date" value="${esc(base)}"></label>`);
    p.querySelectorAll("[data-d]").forEach(b => { b.onclick = () => { closePop(); moveEntry(key, b.dataset.d, deadlineMode ? "deadline" : ""); }; });
    const inp = p.querySelector("input");
    inp.onchange = () => { if (inp.value) { closePop(); moveEntry(key, inp.value, deadlineMode ? "deadline" : ""); } };
  }
  function openTime(anchor, key) {
    const e = findEntry(key);
    const ctx = e && ctxOf(e);
    if (!ctx) return;
    const p = popAt(anchor, `<p class="ag-pop-h">${esc(T("ag.setTime", "Horário"))}</p>
      <div class="ag-pop-row"><label class="ag-pop-f"><span>${esc(T("ag.from", "Das"))}</span><input type="time" data-s value="${esc(ctx.a.startTime || "")}"></label>
      <label class="ag-pop-f"><span>${esc(T("ag.to", "Até"))}</span><input type="time" data-e value="${esc(ctx.a.endTime || "")}"></label></div>
      <div class="ag-pop-foot"><button type="button" class="ag-mini" data-clear>${esc(T("ag.noTime", "Sem horário"))}</button><button type="button" class="btn primary small" data-ok>${esc(T("ag.save", "Salvar"))}</button></div>`);
    p.querySelector("[data-ok]").onclick = () => { const s = p.querySelector("[data-s]").value, en = p.querySelector("[data-e]").value; closePop(); setTime(key, s, en); };
    p.querySelector("[data-clear]").onclick = () => { closePop(); setTime(key, "", ""); };
  }
  function collectFacets() {
    const types = new Map(), tags = new Map();
    for (const p of projects()) {
      for (const a of p.data.activities || []) {
        if (!a || a.archived) continue;
        if (a.type) types.set(K().fold(a.type), a.type);
        (a.tags || []).forEach(t => { if (t) tags.set(K().fold(t), t); });
      }
    }
    const sort = m => [...m.values()].sort((a, b) => a.localeCompare(b)).slice(0, 40);
    return { types: sort(types), tags: sort(tags) };
  }
  function openFilters(anchor) {
    const P = prefs();
    const { all, current } = projectList();
    const f = collectFacets();
    const scopeIds = Array.isArray(P.scope) ? P.scope : null;
    const curMode = H().mode?.();
    const modeLbl = m => (m === "professional" ? T("nav.modePro", "Profissional") : T("nav.modePersonal", "Pessoal"));
    const other = all.filter(x => x.mode && curMode && x.mode !== curMode);
    const isOn = x => (scopeIds ? scopeIds.includes(x.id) : P.scope === "all" ? current.includes(x.id) : (H().selectedIds?.() || []).includes(x.id));
    const projRow = x => `<label class="ag-pop-chk"><input type="checkbox" data-fproj="${esc(x.id)}" ${isOn(x) ? "checked" : ""}><span class="ag-dot" style="background:${esc(K().colorFor(x.id))}"></span>${esc(x.name)}</label>`;
    const projHtml = other.length
      ? `<p class="ag-pop-h">${esc(modeLbl(curMode))}</p>${all.filter(x => !other.includes(x)).map(projRow).join("")}<p class="ag-pop-h">${esc(modeLbl(other[0].mode))}</p>${other.map(projRow).join("")}`
      : all.map(projRow).join("");
    const chip = (group, val, on) => `<button type="button" class="ag-chip ${on ? "on" : ""}" data-fchip="${group}" data-v="${esc(val)}" aria-pressed="${on}">${esc(val)}</button>`;
    const st = (id, label) => `<button type="button" class="ag-chip ${P.status === id ? "on" : ""}" data-fstatus="${id}">${esc(label)}</button>`;
    const p = popAt(anchor, `<div class="ag-pop-scroll">
      <p class="ag-pop-h">${esc(T("ag.f.projects", "Projetos"))}</p>
      <div class="ag-pop-seg">
        <button type="button" class="ag-chip ${P.scope === "all" ? "on" : ""}" data-fscope="all">${esc(T("ag.f.all", "Todos os meus projetos"))}</button>
        <button type="button" class="ag-chip ${P.scope === "selected" ? "on" : ""}" data-fscope="selected">${esc(T("ag.f.selected", "Os abertos no app"))}</button>
      </div>
      <div class="ag-pop-list">${projHtml}</div>
      <p class="ag-pop-h">${esc(T("ag.f.status", "Situação"))}</p>
      <div class="ag-pop-seg">${st("all", T("ag.f.sAll", "Tudo"))}${st("open", T("ag.f.sOpen", "Pendentes"))}${st("done", T("ag.f.sDone", "Feitos"))}${st("late", T("ag.f.sLate", "Atrasados"))}</div>
      <label class="ag-pop-chk"><input type="checkbox" data-fmine ${P.onlyMine ? "checked" : ""}> ${esc(T("ag.f.mine", "Só onde eu sou responsável"))}</label>
      <label class="ag-pop-chk"><input type="checkbox" data-fitems ${P.showItems ? "checked" : ""}> ${esc(T("ag.f.items", "Mostrar itens de checklist com data"))}</label>
      <label class="ag-pop-chk"><input type="checkbox" data-fspans ${P.showSpans ? "checked" : ""}> ${esc(T("ag.f.spans", "Mostrar cartões de vários dias em andamento"))}</label>
      <label class="ag-pop-chk"><input type="checkbox" data-fcarry ${P.showCarry !== false ? "checked" : ""}> ${esc(T("ag.f.carry", "Mostrar o que ficou para trás (pendentes de dias anteriores)"))}</label>
      ${f.types.length ? `<p class="ag-pop-h">${esc(T("ag.f.types", "Tipos"))}</p><div class="ag-pop-chips">${f.types.map(t => chip("types", t, P.types.some(x => K().fold(x) === K().fold(t)))).join("")}</div>` : ""}
      ${f.tags.length ? `<p class="ag-pop-h">${esc(T("ag.f.tags", "Etiquetas"))}</p><div class="ag-pop-chips">${f.tags.map(t => chip("tags", t, P.tags.some(x => K().fold(x) === K().fold(t)))).join("")}</div>` : ""}
    </div>
    <div class="ag-pop-foot"><button type="button" class="ag-mini" data-freset>${ico("reset", 13)} ${esc(T("ag.f.clear", "Limpar filtros"))}</button></div>`, "ag-pop-wide");
    const apply = () => { savePref(); S.loadTried.clear(); closePop(); render(); openFilters(S.root.querySelector('[data-act="filters"]')); };
    p.querySelectorAll("[data-fscope]").forEach(b => { b.onclick = () => { P.scope = b.dataset.fscope; apply(); }; });
    p.querySelectorAll("[data-fproj]").forEach(cb => {
      cb.onchange = () => {
        const ids = [...p.querySelectorAll("[data-fproj]")].filter(x => x.checked).map(x => x.dataset.fproj);
        const sameAsCurrent = ids.length === current.length && current.every(id => ids.includes(id));
        P.scope = sameAsCurrent ? "all" : (ids.length ? ids : "selected");
        apply();
      };
    });
    p.querySelectorAll("[data-fstatus]").forEach(b => { b.onclick = () => { P.status = b.dataset.fstatus; apply(); }; });
    p.querySelector("[data-fmine]").onchange = ev => { P.onlyMine = ev.target.checked; apply(); };
    p.querySelector("[data-fitems]").onchange = ev => { P.showItems = ev.target.checked; apply(); };
    p.querySelector("[data-fspans]").onchange = ev => { P.showSpans = ev.target.checked; apply(); };
    p.querySelector("[data-fcarry]").onchange = ev => { P.showCarry = ev.target.checked; apply(); };
    p.querySelectorAll("[data-fchip]").forEach(b => {
      b.onclick = () => {
        const g = b.dataset.fchip, v = b.dataset.v;
        const arr = P[g];
        const i = arr.findIndex(x => K().fold(x) === K().fold(v));
        if (i >= 0) arr.splice(i, 1); else arr.push(v);
        apply();
      };
    });
    p.querySelector("[data-freset]").onclick = () => { Object.assign(P, { scope: "all", status: "all", onlyMine: false, showItems: true, showSpans: true, showCarry: true, types: [], tags: [] }); apply(); };
  }
  function openLook(anchor) {
    const L = look();
    const group = (key, title) => `<p class="ag-pop-h">${esc(title)}</p><div class="ag-swatches ag-sw-${key}">${OPTS[key].map(([id, k, fb]) =>
      `<button type="button" class="ag-sw ${L[key] === id ? "on" : ""}" data-look="${key}" data-v="${id}" aria-pressed="${L[key] === id}"><i class="ag-swi ag-swi-${key}-${id}" aria-hidden="true">${key === "font" ? "Aa" : ""}</i><span>${esc(T(k, fb))}</span></button>`).join("")}</div>`;
    const p = popAt(anchor, `<div class="ag-pop-scroll">
      ${group("font", T("ag.lk.font", "Letra"))}
      ${group("paper", T("ag.lk.paper", "Papel"))}
      ${group("lines", T("ag.lk.lines", "Folha"))}
      ${group("cover", T("ag.lk.cover", "Capa e contorno"))}
      ${group("binding", T("ag.lk.binding", "Encadernação"))}
      ${group("ink", T("ag.lk.ink", "Cor da tinta"))}
      ${group("size", T("ag.lk.size", "Tamanho da letra"))}
      <label class="ag-pop-chk"><input type="checkbox" data-lanim ${L.anim ? "checked" : ""}> ${esc(T("ag.lk.anim", "Animação de virar a página"))}</label>
    </div>
    <div class="ag-pop-foot"><button type="button" class="ag-mini" data-lreset>${ico("reset", 13)} ${esc(T("ag.lk.reset", "Voltar ao padrão"))}</button></div>`, "ag-pop-wide ag-pop-look");
    const apply = () => { saveLook(); closePop(); render(); openLook(S.root.querySelector('[data-act="look"]')); };
    p.querySelectorAll("[data-look]").forEach(b => { b.onclick = () => { L[b.dataset.look] = b.dataset.v; apply(); }; });
    p.querySelector("[data-lanim]").onchange = ev => { L.anim = ev.target.checked; apply(); };
    p.querySelector("[data-lreset]").onclick = () => { Object.assign(L, LOOK_DEF); apply(); };
  }

  /* ---------- tela cheia ---------- */
  function toggleFull() {
    const el = S.host;
    if (S.max) return exitMax();
    S.max = true;
    if (el.requestFullscreen && !isIOS()) el.requestFullscreen().catch(() => {});
    doc.body.classList.add("ag-body-max");
    render();
  }
  function exitMax() {
    S.max = false;
    doc.body.classList.remove("ag-body-max");
    if (doc.fullscreenElement) doc.exitFullscreen?.().catch(() => {});
    render();
  }
  const isIOS = () => /iP(hone|od)/.test(root.navigator?.userAgent || "");

  /* ---------- altura: ocupa todo o espaço disponível ---------- */
  function fit() {
    if (!S.root) return;
    if (S.max) { S.root.style.height = ""; return; }
    const r = S.root.getBoundingClientRect();
    const tab = doc.querySelector(".mb-tabbar");
    const tabH = tab && tab.offsetParent !== null ? tab.getBoundingClientRect().height : 0;
    const h = Math.max(440, (root.innerHeight || 800) - Math.max(0, r.top) - tabH - 10);
    S.root.style.height = h + "px";
  }

  /* ---------- impressão ---------- */
  function printPages() {
    const book = S.root?.querySelector(".ag-book");
    if (!book) return;
    const sheet = doc.createElement("div");
    sheet.id = "agPrintSheet";
    sheet.className = S.root.className.replace(/\bag-max\b|\bis-mobile\b/g, "");
    sheet.innerHTML = book.outerHTML;
    doc.body.appendChild(sheet);
    doc.body.classList.add("ag-printing");
    const done = () => { doc.body.classList.remove("ag-printing"); sheet.remove(); root.removeEventListener("afterprint", done); };
    root.addEventListener("afterprint", done);
    setTimeout(() => root.print(), 50);
  }

  /* ---------- eventos ---------- */
  function bind() {
    const r = S.root;
    r.onclick = ev => {
      const t = ev.target.closest("button, a");
      if (!t || !r.contains(t)) return;
      const d = t.dataset;
      if (d.nav === "prev") return step(-1);
      if (d.nav === "next") return step(1);
      if (d.nav === "today") return goto(today());
      if (d.view) { prefs().view = d.view; savePref(); return render(); }
      if (d.month) return goto(d.month);
      if (d.go) { S.q = ""; S.searchOpen = false; return goto(d.go, "day"); }
      if (d.goDay) return goto(d.goDay, "day");
      if (d.chk) return toggleDone(d.chk);
      if (d.open) return openCard(d.open);
      if (d.note) { S.noteKey = S.noteKey === d.note ? "" : d.note; return render(); }
      if (d.resched) return openReschedule(t, d.resched, Boolean(t.closest(".ag-postit")));
      if (d.carryToday) return moveEntry(d.carryToday, today(), "deadline");
      if (d.time) return openTime(t, d.time);
      if (d.act === "pickdate") {
        const inp = r.querySelector("[data-date-input]");
        if (inp?.showPicker) { try { inp.showPicker(); return; } catch {} }
        inp?.focus(); inp?.click();
        return;
      }
      if (d.act === "search") { S.searchOpen = true; render(); r.ownerDocument && S.root.querySelector("[data-q]")?.focus(); return; }
      if (d.act === "filters") return S.pop?.classList.contains("ag-pop-wide") && !S.pop.classList.contains("ag-pop-look") ? closePop() : openFilters(t);
      if (d.act === "look") return S.pop?.classList.contains("ag-pop-look") ? closePop() : openLook(t);
      if (d.act === "fullscreen") return toggleFull();
      if (d.act === "print") return printPages();
      if (d.act === "record") return openRecorder();
    };
    r.addEventListener("focusout", () => { if (S.pendingRender) setTimeout(() => { if (S.pendingRender) render(); }, 80); });
    const dateInp = r.querySelector("[data-date-input]");
    if (dateInp) dateInp.onchange = () => goto(dateInp.value);
    const q = r.querySelector("[data-q]");
    if (q) {
      q.oninput = () => {
        S.q = q.value;
        clearTimeout(S.qTimer);
        S.qTimer = setTimeout(() => { const pos = q.selectionStart; render(); const n = S.root.querySelector("[data-q]"); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch {} } }, 220);
      };
      q.onkeydown = ev => { if (ev.key === "Escape") { S.q = ""; S.searchOpen = false; render(); } };
      q.onblur = () => { if (!q.value) setTimeout(() => { if (!S.q && S.searchOpen) { S.searchOpen = false; } }, 150); };
    }
    r.querySelectorAll("form[data-quick]").forEach(f => {
      const inp = f.querySelector("input");
      const sel = f.querySelector("[data-new-proj]");
      if (sel) sel.onchange = () => { prefs().newProject = sel.value; savePref(); };
      f.onsubmit = ev => {
        ev.preventDefault();
        const v = inp.value.trim();
        if (!v) return;
        inp.value = "";
        quickAdd(f.dataset.quick, v, sel?.value || "");
        setTimeout(() => S.root?.querySelector(`form[data-quick="${f.dataset.quick}"] input`)?.focus(), 30);
      };
      inp.onblur = () => { if (S.pendingRender && !inp.value) setTimeout(render, 60); };
    });
    r.querySelectorAll("form[data-note-form]").forEach(f => {
      const inp = f.querySelector("input");
      f.onsubmit = ev => { ev.preventDefault(); const v = inp.value; inp.value = ""; inp.blur(); addNote(f.dataset.noteForm, v); };
      inp.onkeydown = ev => { if (ev.key === "Escape") { S.noteKey = ""; render(); } };
    });
    // v173: editar e excluir anotações (sincroniza com as observações do cartão)
    const splitNk = nk => { const i = String(nk).lastIndexOf("|"); return [nk.slice(0, i), Number(nk.slice(i + 1))]; };
    r.querySelectorAll("[data-note-ed]").forEach(b => { b.onclick = ev => { ev.stopPropagation(); const [key, idx] = splitNk(b.dataset.noteEd); S.noteEdit = `${key}|${idx}`; render(); setTimeout(() => { const ta = S.root?.querySelector("form[data-note-edit] textarea"); if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } }, 30); }; });
    r.querySelectorAll("[data-note-del]").forEach(b => { b.onclick = ev => { ev.stopPropagation(); const [key, idx] = splitNk(b.dataset.noteDel); removeNote(key, idx); }; });
    r.querySelectorAll("form[data-note-edit]").forEach(f => {
      const ta = f.querySelector("textarea");
      const [key, idx] = splitNk(f.dataset.noteEdit);
      f.onsubmit = ev => { ev.preventDefault(); saveNoteEdit(key, idx, ta.value); };
      ta.onkeydown = ev => {
        if (ev.key === "Escape") { S.noteEdit = ""; ta.blur(); render(); }
        else if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); saveNoteEdit(key, idx, ta.value); }
      };
      f.querySelector("[data-note-cancel]").onclick = () => { S.noteEdit = ""; ta.blur(); render(); };
    });
    // arrastar para remarcar
    r.querySelectorAll("[draggable=true][data-key]").forEach(li => {
      li.ondragstart = ev => { S.dragKey = li.dataset.key; ev.dataTransfer.effectAllowed = "move"; try { ev.dataTransfer.setData("text/plain", li.dataset.key); } catch {} li.classList.add("is-drag"); };
      li.ondragend = () => { li.classList.remove("is-drag"); S.dragKey = ""; r.querySelectorAll(".is-drop").forEach(x => x.classList.remove("is-drop")); };
    });
    r.querySelectorAll("[data-day]").forEach(z => {
      z.ondragover = ev => { if (!S.dragKey) return; ev.preventDefault(); z.classList.add("is-drop"); };
      z.ondragleave = () => z.classList.remove("is-drop");
      z.ondrop = ev => { ev.preventDefault(); z.classList.remove("is-drop"); const k = S.dragKey; S.dragKey = ""; if (k) { const e = findEntry(k); if (e && e.day !== z.dataset.day) moveEntry(k, z.dataset.day); } };
    });
    // folhear com o dedo
    const book = r.querySelector("[data-swipe]");
    if (book) {
      let sx = 0, sy = 0, on = false;
      book.addEventListener("touchstart", ev => { const t0 = ev.touches[0]; sx = t0.clientX; sy = t0.clientY; on = !ev.target.closest("input, textarea, select"); }, { passive: true });
      book.addEventListener("touchend", ev => {
        if (!on) return;
        const t1 = ev.changedTouches[0];
        const dx = t1.clientX - sx, dy = t1.clientY - sy;
        if (Math.abs(dx) > 70 && Math.abs(dy) < 50) step(dx < 0 ? 1 : -1);
      }, { passive: true });
    }
    if (!S.fitBound) {
      S.fitBound = true;
      let tm = 0;
      root.addEventListener("resize", () => { clearTimeout(tm); tm = setTimeout(() => { if (visible()) render(); }, 160); });
      doc.addEventListener("fullscreenchange", () => { if (!doc.fullscreenElement && S.max && !isIOS()) { S.max = false; doc.body.classList.remove("ag-body-max"); render(); } });
    }
    if (!S.keysBound) {
      S.keysBound = true;
      doc.addEventListener("keydown", ev => {
        if (!visible() || ev.ctrlKey || ev.metaKey || ev.altKey) return;
        if (ev.target.closest && ev.target.closest("input, textarea, select, [contenteditable=true], dialog[open]")) return;
        if (ev.key === "Escape" && S.max) { ev.preventDefault(); return exitMax(); }
        if (ev.key === "ArrowLeft") { ev.preventDefault(); step(-1); }
        else if (ev.key === "ArrowRight") { ev.preventDefault(); step(1); }
        else if (ev.key === "t" || ev.key === "T") goto(today());
      });
    }
  }
  const visible = () => Boolean(S.root && S.root.isConnected && S.root.offsetParent !== null) || S.max;

  /* ==========================================================================
     Gravar reunião → ata (Profissional). A gravação continua enquanto a
     pessoa folheia a agenda e anota; ao concluir, a IA gera a ata no cartão.
     ========================================================================== */
  const R = {
    state: "idle", rec: null, stream: null, chunks: [], mime: "", startedAt: 0, acc: 0, segStart: 0, timer: 0,
    actx: null, analyser: null, raf: 0, cardKey: "", newProj: "", title: "", notes: "", wake: null, dock: null, min: false, result: null, err: "",
    lines: [], level: 0, markT: -1, presetTarget: null
  };
  /* ---------- v163: Caderno de Reunião (linhas + tela cheia) ---------- */
  const NC = () => root.MyPlanNotebookCore;
  const AS = () => root.MyPlanAudioSource; // v170: fonte do som da gravação
  async function nbLoad(withUi) {
    const U = root.MyPlanUtils;
    if (!NC()) await U?.loadLazyModule?.("notebookCore");
    if (withUi && !root.MyPlanNotebook) await U?.loadLazyModule?.("notebook");
    return withUi ? root.MyPlanNotebook : NC();
  }
  function notesFromLines() {
    if (NC()) return NC().notesText(R.lines, {
      tags: { decision: T("nb.tag.decision", "Decisão"), pending: T("nb.tag.pending", "Pendência"), question: T("nb.tag.question", "Pergunta") },
      kinds: { card: T("nb.k.cardLong", "cartão novo"), check: T("nb.k.checkLong", "checklist"), action: T("nb.k.actionLong", "ação realizada"), note: T("nb.k.noteLong", "observação") }
    });
    return R.lines.filter(l => l && l.text).map(l => l.text).join("\n");
  }
  function syncNotes() {
    R.notes = notesFromLines();
    R.guard?.setMeta({ notes: R.notes, lines: R.lines, title: R.title });
    if (R.dock && !R.min && (R.state === "rec" || R.state === "paused")) paintDockLines();
  }
  function addDockLine(text) {
    const t = String(text || "").trim();
    if (!t) return;
    const at = R.markT >= 0 ? R.markT : elapsed();
    R.markT = -1;
    const mk = NC() ? NC().makeLine({ text: t, t: at }) : { id: String(Date.now()), html: esc(t), text: t, t: at, tag: "", todo: false, page: false, links: [] };
    const L = R.lines;
    if (L.length && !L[L.length - 1].text && !L[L.length - 1].links?.length) L.splice(L.length - 1, 0, mk); else L.push(mk);
    syncNotes();
  }
  function paintDockLines() {
    const box = R.dock?.querySelector("[data-r-lines]");
    if (!box) return;
    const filled = R.lines.filter(l => l.text);
    box.innerHTML = filled.length
      ? filled.slice(-5).map(l => `<p><small>${mmss(l.t)}</small> ${esc(l.text)}</p>`).join("") + (filled.length > 5 ? `<p class="ag-dock-more">${esc(T("nb.moreLines", "+{n} linha(s) no caderno", { n: filled.length - 5 }))}</p>` : "")
      : `<p class="ag-dock-empty">${esc(T("nb.dockEmpty", "Nada anotado ainda."))}</p>`;
    box.scrollTop = box.scrollHeight;
  }
  async function openNotebook() {
    if (R.state !== "rec" && R.state !== "paused") return;
    const nb = await nbLoad(true);
    if (!nb) return toast(T("nb.loadFail", "Não foi possível abrir o caderno. Verifique a conexão."));
    R.min = true;
    renderDock();
    nb.open({
      lines: () => R.lines,
      changed: syncNotes,
      state: () => R.state,
      elapsed,
      level: () => R.level,
      title: () => R.title,
      setTitle: v => { R.title = String(v || ""); R.guard?.setMeta({ title: R.title }); },
      pause: pauseRec,
      resume: resumeRec,
      finish: () => { R.min = false; finishRec(); },
      discard: () => { discardRec(); return R.state === "idle"; },
      projects: () => projects().filter(p => p.canEdit),
      activeId: () => H().activeId?.() || "",
      target: () => (R.target ? ctxOf(R.target) : null),
      createCard: (trip, f) => H().createCard?.(trip, f),
      save: trip => H().save?.(trip, ""),
      appendNote: (a, text) => K().appendNote(a, text, { day: today(), by: userName() }),
      openCard: (cardId, tripId) => { if (S.max) exitMax(); H().openCard?.(cardId, tripId); },
      onMinimize: () => { R.min = true; renderDock(); },
      // v189: anexos durante a gravação também no Caderno (botão, arrastar e colar)
      files: () => R.extraFiles || [],
      attach: host => extraPicker(host).click(),
      addFiles: list => addExtraFiles(list),
      removeFile: i => { if (Array.isArray(R.extraFiles) && i >= 0) { R.extraFiles.splice(i, 1); renderDock(); } },
      removeFileByMid: mid => { if (Array.isArray(R.extraFiles)) R.extraFiles = R.extraFiles.filter(f => f.__nbMid !== mid); renderDock(); }
    });
  }
  const MAX_REC_MS = 2 * 3600 * 1000;
  const elapsed = () => R.acc + (R.state === "rec" ? Date.now() - R.segStart : 0);
  const mmss = ms => { const s = Math.floor(ms / 1000); const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); const x = s % 60; return (h ? `${h}:` : "") + `${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}`; };

  // v182: cartões de todos os dias visíveis na agenda (não só o dia selecionado)
  function dayCardsForRec() {
    const { from, to } = range();
    const projs = projects().filter(p => p.canEdit);
    const list = K().buildEntries(projs, { from, to, showItems: false, showSpans: false }).filter(e => e.kind === "card");
    return list.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : (a.time || "") < (b.time || "") ? -1 : (a.time || "") > (b.time || "") ? 1 : 0));
  }
  // lista do "A ata vai para", agrupada por dia, filtrada pela busca digitada
  function recCardOptions(cards, q) {
    const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    const term = norm(q).trim();
    const shown = term ? cards.filter(e => norm(e.title + " " + (e.projectName || "") + " " + (e.time || "") + " " + dayShort(e.day)).includes(term)) : cards;
    let html = `<option value="">${esc(T("ag.r.newCard", "Novo cartão de reunião ({d})", { d: dayShort(S.date) }))}</option>`;
    if (!shown.length) return html + `<option value="" disabled>${esc(T("ag.r.noCard", "Nenhum cartão encontrado nestes dias"))}</option>`;
    let curDay = null;
    shown.forEach(e => {
      if (e.day !== curDay) {
        if (curDay !== null) html += "</optgroup>";
        curDay = e.day;
        html += `<optgroup label="${esc(dayShort(e.day))}">`;
      }
      html += `<option value="${esc(e.key)}" ${R.cardKey === e.key ? "selected" : ""}>${esc((e.time ? e.time + " · " : "") + e.title)}</option>`;
    });
    return html + "</optgroup>";
  }
  // o cartão escolhido pode estar fora do filtro da agenda (ex.: outro dia visível): busca na mesma lista
  function findCardForRec(key) {
    return findEntry(key) || dayCardsForRec().find(e => e.key === key) || null;
  }
  function openRecorder() {
    nbLoad(false);
    if (R.state === "rec" || R.state === "paused") { if (prefs().nbFull !== false) return openNotebook(); }
    if (R.state === "idle" || R.state === "done") { R.state = "setup"; R.result = null; R.err = ""; R.notes = ""; R.title = ""; R.min = false; R.extraFiles = []; R.srcMode = AS()?.pref() || "mic"; }
    else R.min = false;
    renderDock();
  }
  /* v186: arquivos (imagens, PDF, Word...) enviados durante a reunião vão para o cartão ao concluir */
  const EXTRA_MAX_FILES = 20;
  const EXTRA_MAX_BYTES = 20 * 1024 * 1024;
  const EXTRA_ACCEPT = "image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.odp,.txt,.csv,.rtf";
  // Um único <input> fixo no body (fora do painel, que é redesenhado): no celular o seletor
  // não perde a escolha quando o painel muda de estado.
  let extraInput = null;
  function extraPicker(host) {
    if (!extraInput) {
      extraInput = doc.createElement("input");
      extraInput.type = "file";
      extraInput.multiple = true;
      extraInput.accept = EXTRA_ACCEPT;
      extraInput.style.cssText = "position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0";
      extraInput.onchange = () => { const list = [...(extraInput.files || [])]; extraInput.value = ""; addExtraFiles(list); };
    }
    // v189: dentro da janela aberta (o Caderno é modal; no celular um seletor fora dela não abre)
    const parent = host || doc.querySelector("dialog[open]") || doc.body;
    if (extraInput.parentNode !== parent) parent.appendChild(extraInput);
    return extraInput;
  }
  // Ctrl+V (print da tela, imagem copiada, arquivo copiado) enquanto a gravação está aberta
  doc.addEventListener("paste", ev => {
    if (!R.dock || !["setup", "rec", "paused"].includes(R.state)) return;
    const files = [...(ev.clipboardData?.files || [])];
    if (!files.length) return;
    if (root.MyPlanNotebook?.isOpen?.()) return; // o caderno trata a colagem e mostra a prévia na linha
    ev.preventDefault();
    addExtraFiles(files.map((f, i) => (f.name ? f : new File([f], `colado-${Date.now()}-${i + 1}.${(f.type.split("/")[1] || "png").replace("jpeg", "jpg")}`, { type: f.type }))));
  });
  function addExtraFiles(files) {
    R.extraFiles = Array.isArray(R.extraFiles) ? R.extraFiles : [];
    let added = 0, skipped = 0;
    const accepted = [];
    for (const f of files) {
      if (!f || f.size > EXTRA_MAX_BYTES || R.extraFiles.length >= EXTRA_MAX_FILES) { skipped++; continue; }
      R.extraFiles.push(f);
      accepted.push(f);
      added++;
    }
    if (added) toast(T("ag.r.filesQueued", "{n} arquivo(s) entram no cartão ao concluir a reunião.", { n: added }));
    if (skipped) toast(T("ag.r.filesSkipped", "Alguns arquivos não couberam: máximo de {max} arquivos de até 20 MB.", { max: EXTRA_MAX_FILES }));
    renderDock();
    root.MyPlanNotebook?.refresh?.();
    return accepted;
  }
  function renderDock() {
    if (!R.dock) {
      R.dock = doc.createElement("div");
      R.dock.className = "ag-dock";
      R.dock.setAttribute("role", "dialog");
      R.dock.setAttribute("aria-label", T("ag.r.btn", "Gravar reunião"));
      doc.body.appendChild(R.dock);
    }
    const d = R.dock;
    d.classList.toggle("is-min", R.min);
    d.classList.toggle("is-rec", R.state === "rec");
    if (R.state === "idle") { d.remove(); R.dock = null; return; }
    if (R.min) {
      const live = R.state === "rec" || R.state === "paused";
      d.innerHTML = `<div class="ag-dock-pillrow"><button type="button" class="ag-dock-pill" data-r="restore"><i class="ag-rec-dot ${R.state === "rec" ? "on" : ""}"></i><span data-r-time>${mmss(elapsed())}</span><b>${esc(R.state === "paused" ? T("ag.r.paused", "Pausado") : T("ag.r.recording", "Gravando"))}</b></button>${live ? `<button type="button" class="ag-dock-pill ag-dock-pill-nb" data-r="notebook" title="${esc(T("nb.backTip", "Voltar ao caderno"))}">${ico("note", 15)}<b>${esc(T("nb.back", "Caderno"))}</b></button>` : ""}</div>`;
      d.querySelector("[data-r=restore]").onclick = () => { R.min = false; renderDock(); };
      const nbb = d.querySelector("[data-r=notebook]");
      if (nbb) nbb.onclick = () => openNotebook();
      return;
    }
    const head = `<div class="ag-dock-h"><b>${ico("mic", 16)} ${esc(T("ag.r.btn", "Gravar reunião"))}</b>
      <span>${R.state === "rec" || R.state === "paused" ? `<button type="button" class="icon-btn" data-r="min" aria-label="${esc(T("ag.r.minimize", "Minimizar"))}">${ico("minus", 16)}</button>` : ""}
      ${R.state === "setup" || R.state === "done" || R.state === "srcask" ? `<button type="button" class="icon-btn" data-r="close" aria-label="${esc(T("ag.close", "Fechar"))}">${ico("x", 16)}</button>` : ""}</span></div>`;
    let body = "";
    if (R.state === "setup") {
      const cards = dayCardsForRec();
      const editable = projects().filter(p => p.canEdit);
      body = `<label class="ag-pop-f"><span>${esc(T("ag.r.linkTo", "A ata vai para"))}</span>
          <input type="search" class="ag-rec-cardq" data-r-cardq value="${esc(R.cardQ || "")}" placeholder="${esc(T("ag.r.cardSearch", "Buscar cartão…"))}" autocomplete="off">
          <select data-r-card>${recCardOptions(cards, R.cardQ || "")}</select>
        </label>
        ${editable.length > 1 ? `<label class="ag-pop-f" data-r-projwrap><span>${esc(T("ag.r.project", "Projeto do novo cartão"))}</span><select data-r-proj>${editable.map(p => `<option value="${esc(p.id)}" ${p.id === (R.newProj || prefs().newProject || H().activeId?.()) ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></label>` : ""}
        <label class="ag-pop-f"><span>${esc(T("ag.r.title", "Assunto"))}</span><input type="text" data-r-title maxlength="140" value="${esc(R.title)}" placeholder="${esc(T("ag.r.titlePh", "Ex.: Alinhamento semanal"))}"></label>
        ${detailPickerHtml()}
        ${AS()?.pickerHtml(R.srcMode) || ""}
        <label class="ag-pop-chk ag-dock-chk"><input type="checkbox" data-r-nbfull ${prefs().nbFull !== false ? "checked" : ""}> ${esc(T("nb.openFull", "Abrir o caderno em tela cheia ao começar"))}</label>
        <p class="ag-dock-hint">${esc(T("ag.r.hint", "Grave enquanto anota. Você pode folhear a agenda, minimizar este painel e continuar escrevendo. Ao concluir, a IA escreve a ata no cartão e o áudio fica anexado. Usa créditos de IA."))}</p>
        <div class="ag-dock-foot"><button type="button" class="btn ghost" data-r="file" title="${esc(T("ag.r.fileHint", "Use um áudio já gravado (por exemplo, o que você baixou): a IA gera a ata e o áudio fica anexado ao cartão."))}">${ico("upload", 15)} ${esc(T("ag.r.fromFile", "Gerar ata de um arquivo de áudio"))}</button><input type="file" hidden data-r-file accept="audio/*,.webm,.mp3,.m4a,.wav,.ogg,.aac,.flac"><button type="button" class="btn primary" data-r="start">${ico("mic", 15)} ${esc(T("ag.r.start", "Começar a gravar"))}</button></div>`;
    } else if (R.state === "srcask") {
      // v170: gravação começada pelo botão da Ata — escolhe a fonte do som antes (o compartilhar precisa de um toque)
      body = `${AS()?.pickerHtml(R.srcMode) || ""}
        <div class="ag-dock-foot"><button type="button" class="btn ghost" data-r="close">${esc(T("recsrc.cancelBtn", "Cancelar"))}</button><button type="button" class="btn primary" data-r="start">${ico("mic", 15)} ${esc(T("ag.r.start", "Começar a gravar"))}</button></div>`;
    } else if (R.state === "rec" || R.state === "paused") {
      body = `<div class="ag-rec-top"><i class="ag-rec-dot ${R.state === "rec" ? "on" : ""}"></i><span class="ag-rec-time" data-r-time>${mmss(elapsed())}</span><span class="ag-meter"><i data-r-meter></i></span></div>
        ${R.srcUsed && R.srcUsed !== "mic" || AS()?.canSystem() ? `<div class="ag-rec-src">${esc(AS()?.label(R.srcUsed || "mic") || "")}</div>` : ""}
        <div class="ag-dock-lines" data-r-lines></div>
        ${R.extraFiles?.length ? `<div class="ag-rec-files">${R.extraFiles.map(f => `<span>${ico("paperclip", 12)} ${esc(f.name)}</span>`).join("")}</div>` : ""}
        <small class="ag-dock-hint">${esc(T("ag.r.dropHint", "Arraste arquivos para este painel ou cole com Ctrl+V."))}</small>

        <input type="text" class="ag-rec-line" data-r-line maxlength="2000" placeholder="${esc(T("nb.dockPh", "Escreva uma linha e tecle Enter…"))}">
        <button type="button" class="btn ghost small ag-dock-nb" data-r="notebook">${ico("expand", 14)} ${esc(T("nb.openBtn", "Caderno em tela cheia"))}</button>
        <div class="ag-dock-row">
          <button type="button" class="btn ghost small" data-r="mark">${ico("flag", 14)} ${esc(T("ag.r.mark", "Marcar momento"))}</button>
          <button type="button" class="btn ghost small" data-r="attachfile">${ico("paperclip", 14)} ${esc(T("ag.r.attachFile", "Anexar arquivo"))}</button>
          <button type="button" class="btn ghost small" data-r="${R.state === "rec" ? "pause" : "resume"}">${ico(R.state === "rec" ? "pause" : "play", 14)} ${esc(R.state === "rec" ? T("ag.r.pause", "Pausar") : T("ag.r.resume", "Continuar"))}</button>
        </div>
        ${detailPickerHtml()}
        <div class="ag-dock-foot"><button type="button" class="btn ghost small danger-text" data-r="discard">${esc(T("ag.r.discard", "Descartar"))}</button><button type="button" class="btn primary" data-r="finish">${ico("stop", 14)} ${esc(T("ag.r.finish", "Concluir e gerar ata"))}</button></div>`;
    } else if (R.state === "busy") {
      body = `<div class="ag-dock-busy"><span class="mm-spin ag-spin"></span><p>${esc(R.busyMsg || T("ag.r.working", "A IA está escrevendo a ata…"))}</p><small>${esc(T("ag.r.workingHint", "Pode continuar usando a agenda."))}</small></div>`;
    } else if (R.state === "done") {
      body = `<div class="ag-dock-done">${ico("check", 22)}<p>${esc(R.result?.msg || "")}</p>${R.err ? `<small class="ag-dock-err">${esc(R.err)}</small>` : ""}</div>
        ${tagBoxes(R.result)}
        <div class="ag-dock-foot">${R.result?.minId ? `<button type="button" class="btn primary" data-r="openMin">${ico("file", 14)} ${esc(T("ag.r.openMin", "Abrir a ata"))}</button>` : ""}<button type="button" class="btn ghost" data-r="close">${esc(T("ag.close", "Fechar"))}</button></div>`;
    }
    d.innerHTML = head + `<div class="ag-dock-b">${body}</div>`;
    d.onclick = ev => {
      const b = ev.target.closest("[data-r]");
      if (!b) return;
      const a = b.dataset.r;
      if (a === "close") { if (R.state === "setup" || R.state === "done" || R.state === "srcask") { R.state = "idle"; renderDock(); refreshBar(); } }
      else if (a === "min") { R.min = true; renderDock(); }
      else if (a === "start") startRec();
      else if (a === "file") d.querySelector("[data-r-file]")?.click();
      else if (a === "pause") pauseRec();
      else if (a === "resume") resumeRec();
      else if (a === "mark") markMoment();
      else if (a === "attachfile") extraPicker().click();
      else if (a === "discard") discardRec();
      else if (a === "finish") finishRec();
      else if (a === "openMin") openMinute();
      else if (a === "notebook") openNotebook();
      else if (a === "openDec") openDecisions();
      else if (a === "pendCreate") createPending(d);
    };
    // Arrastar arquivos para o painel (computador)
    d.ondragover = ev => { if (ev.dataTransfer && [...ev.dataTransfer.types].includes("Files")) { ev.preventDefault(); d.classList.add("is-drop"); } };
    d.ondragleave = () => d.classList.remove("is-drop");
    d.ondrop = ev => {
      d.classList.remove("is-drop");
      const list = [...(ev.dataTransfer?.files || [])];
      if (!list.length) return;
      ev.preventDefault();
      addExtraFiles(list);
    };
    const fin = d.querySelector("[data-r-file]");
    if (fin) fin.onchange = () => { const f = fin.files && fin.files[0]; fin.value = ""; if (f) minutesFromFile(f, d); };
    AS()?.bindPicker(d, m => { R.srcMode = m; });
    const dt = d.querySelector("[data-r-detail]");
    if (dt) dt.onchange = () => setMinutesDetail(dt.value);
    const nf = d.querySelector("[data-r-nbfull]");
    if (nf) nf.onchange = () => { prefs().nbFull = nf.checked; savePref(); };
    const ql = d.querySelector("[data-r-line]");
    if (ql) ql.onkeydown = ev => { if (ev.key === "Enter" && !ev.isComposing) { ev.preventDefault(); addDockLine(ql.value); ql.value = ""; } };
    if (d.querySelector("[data-r-lines]")) paintDockLines();
    const sc = d.querySelector("[data-r-card]");
    if (sc) sc.onchange = () => { R.cardKey = sc.value; const w = d.querySelector("[data-r-projwrap]"); if (w) w.hidden = Boolean(sc.value); };
    const sq = d.querySelector("[data-r-cardq]");
    if (sq && sc) sq.oninput = () => { R.cardQ = sq.value; sc.innerHTML = recCardOptions(dayCardsForRec(), R.cardQ); };
    const sp = d.querySelector("[data-r-proj]");
    if (sp) sp.onchange = () => { R.newProj = sp.value; };
    const ti = d.querySelector("[data-r-title]");
    if (ti) ti.oninput = () => { R.title = ti.value; R.guard?.setMeta({ title: R.title }); };

  }
  /* v181: tipo de ata (reduzida, média ou super completa) — lembrado neste aparelho */
  function minutesDetail() {
    try { const v = localStorage.getItem("myplan.minutesDetail"); return ["summary", "standard", "complete"].includes(v) ? v : "standard"; } catch { return "standard"; }
  }
  function setMinutesDetail(v) { try { localStorage.setItem("myplan.minutesDetail", v); } catch {} }
  function detailPickerHtml() {
    const cur = minutesDetail();
    const opt = (v, k, fb) => `<option value="${v}" ${cur === v ? "selected" : ""}>${esc(T(k, fb))}</option>`;
    return `<label class="ag-pop-f"><span>${esc(T("minutes.detail.label", "Tipo de ata"))}</span><select data-r-detail>
        ${opt("summary", "minutes.detail.summary", "Reduzida — cerca de 1 página")}
        ${opt("standard", "minutes.detail.standard", "Média — resumo, assuntos, decisões e ações")}
        ${opt("complete", "minutes.detail.complete", "Super completa — tudo o que foi dito, sem limite de páginas")}
      </select></label>`;
  }
  function refreshBar() {
    const b = S.root?.querySelector(".ag-rec-btn");
    if (!b) return;
    const on = R.state === "rec" || R.state === "paused";
    b.classList.toggle("is-rec", on);
    const sp = b.querySelector("span");
    if (sp) sp.textContent = on ? T("ag.r.recording", "Gravando") : T("ag.r.btn", "Gravar reunião");
  }
  async function startRec() {
    if (!root.navigator?.mediaDevices?.getUserMedia || typeof root.MediaRecorder === "undefined") return toast(T("ag.r.noMic", "Este navegador não permite gravar áudio."));
    // v170: fonte do som — só microfone, só computador ou os dois juntos
    try {
      if (AS()) {
        const src = await AS().open(R.srcMode || AS().pref(), { onSystemEnded: msg => toast(msg) });
        R.stream = src.stream;
        R.srcCleanup = src.cleanup;
        R.srcUsed = src.mode;
        if (src.warn) setTimeout(() => toast(src.warn), 400);
      } else {
        R.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        R.srcUsed = "mic";
      }
    } catch (err) {
      return toast(err?.code ? String(err.message) : T("ag.r.micDenied", "Não foi possível acessar o microfone."));
    }
    const types = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4", "audio/webm"];
    R.mime = types.find(t => { try { return MediaRecorder.isTypeSupported(t); } catch { return false; } }) || "";
    try {
      R.rec = new MediaRecorder(R.stream, { ...(R.mime ? { mimeType: R.mime } : {}), audioBitsPerSecond: 24000 });
    } catch {
      R.rec = new MediaRecorder(R.stream);
    }
    R.mime = (R.rec.mimeType || R.mime || "audio/webm").split(";")[0];
    // o cartão escolhido é guardado agora: folhear a agenda durante a gravação não muda o destino
    const picked = R.cardKey ? findCardForRec(R.cardKey) : null;
    R.target = picked ? { tripId: picked.tripId, cardId: picked.cardId } : (R.presetTarget || null);
    R.presetTarget = null;
    R.lines = [];
    R.markT = -1;
    R.chunks = [];
    R.rec.ondataavailable = ev => { if (ev.data && ev.data.size) R.chunks.push(ev.data); };
    R.rec.start(5000);
    // v162: cada pedaço do áudio fica salvo no aparelho; se o celular fechar o app, a gravação é recuperada
    R.guard = root.MyPlanRecGuard?.attach(R.rec, R.stream, {
      source: "agenda", hint: true,
      meta: { target: R.target, title: R.title, notes: "", lines: [], newProj: R.newProj }
    }) || null;
    R.startedAt = Date.now();
    R.acc = 0;
    R.segStart = Date.now();
    R.state = "rec";
    meterStart();
    wakeLock(true);
    root.addEventListener("beforeunload", beforeUnload);
    R.timer = setInterval(tick, 500);
    renderDock();
    refreshBar();
    if (prefs().nbFull !== false) openNotebook();
  }
  /* v163: começa uma reunião já ligada a um cartão (botão da Ata) */
  async function startMeeting(o = {}) {
    if (R.state === "rec" || R.state === "paused") return openNotebook();
    await nbLoad(false);
    R.state = "setup"; R.result = null; R.err = ""; R.notes = ""; R.min = false;
    R.cardKey = "";
    R.title = String(o.title || "");
    R.presetTarget = o.target && o.target.tripId && o.target.cardId ? { tripId: o.target.tripId, cardId: o.target.cardId } : null;
    if (o.notebook !== false) { prefs().nbFull = true; savePref(); }
    // v170: no computador, pergunta de onde vem o som antes de gravar (o compartilhar precisa de um toque)
    if (AS()?.canSystem()) { R.srcMode = AS().pref(); R.state = "srcask"; renderDock(); refreshBar(); return; }
    await startRec();
    if (R.state !== "rec") { R.state = "idle"; renderDock(); }
  }
  function tick() {
    const ms = elapsed();
    R.dock?.querySelectorAll("[data-r-time]").forEach(x => { x.textContent = mmss(ms); });
    if (ms >= MAX_REC_MS && R.state === "rec") { toast(T("ag.r.limit", "Limite de 2 horas atingido. Gerando a ata.")); finishRec(); }
  }
  function pauseRec() {
    if (R.state !== "rec") return;
    try { R.rec.pause(); } catch {}
    R.acc += Date.now() - R.segStart;
    R.state = "paused";
    renderDock();
  }
  function resumeRec() {
    if (R.state !== "paused") return;
    try { R.rec.resume(); } catch {}
    R.segStart = Date.now();
    R.state = "rec";
    renderDock();
  }
  function markMoment() {
    R.markT = elapsed();
    const ql = R.dock?.querySelector("[data-r-line]");
    if (ql) { ql.placeholder = T("nb.markedPh", "Momento {t}: o que aconteceu?", { t: mmss(R.markT) }); ql.focus(); }
  }
  function meterStart() {
    try {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return;
      R.actx = new AC();
      const src = R.actx.createMediaStreamSource(R.stream);
      R.analyser = R.actx.createAnalyser();
      R.analyser.fftSize = 512;
      src.connect(R.analyser);
      const buf = new Uint8Array(R.analyser.fftSize);
      const loop = () => {
        if (!R.analyser) return;
        R.analyser.getByteTimeDomainData(buf);
        let peak = 0;
        for (let i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i] - 128));
        R.level = Math.min(100, Math.round((peak / 64) * 100));
        const m = R.dock?.querySelector("[data-r-meter]");
        if (m) m.style.width = `${R.level}%`;
        R.raf = requestAnimationFrame(loop);
      };
      loop();
    } catch {}
  }
  function stopHardware() {
    clearInterval(R.timer);
    cancelAnimationFrame(R.raf);
    R.analyser = null;
    try { R.actx?.close(); } catch {}
    R.actx = null;
    try { R.stream?.getTracks().forEach(t => t.stop()); } catch {}
    try { R.srcCleanup?.(); } catch {}
    R.srcCleanup = null;
    R.stream = null;
    wakeLock(false);
    root.removeEventListener("beforeunload", beforeUnload);
  }
  function beforeUnload(ev) { ev.preventDefault(); ev.returnValue = ""; return ""; }
  async function wakeLock(on) {
    try {
      if (on && root.navigator?.wakeLock) R.wake = await navigator.wakeLock.request("screen");
      else if (!on && R.wake) { await R.wake.release(); R.wake = null; }
    } catch {}
  }
  function stopRecorder() {
    return new Promise(resolve => {
      if (!R.rec || R.rec.state === "inactive") return resolve(new Blob(R.chunks, { type: R.mime }));
      R.rec.onstop = () => resolve(new Blob(R.chunks, { type: R.mime }));
      try { R.rec.stop(); } catch { resolve(new Blob(R.chunks, { type: R.mime })); }
    });
  }
  async function discardRec() {
    if (!root.confirm(T("ag.r.confirmDiscard", "Descartar a gravação? O áudio e as anotações serão perdidos."))) return;
    await stopRecorder();
    stopHardware();
    R.guard?.done();
    R.guard = null;
    R.chunks = [];
    R.lines = [];
    R.notes = "";
    R.extraFiles = [];
    root.MyPlanNotebook?.close?.();
    R.state = "idle";
    renderDock();
    refreshBar();
  }
  const blobToDataUrl = blob => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result || "")); fr.onerror = rej; fr.readAsDataURL(blob); });

  /* v175: sem internet a gravação não vira uma ata pela metade — fica inteira no aparelho
     (com título, anotações e o cartão de destino) e a ata é gerada sozinha quando a conexão voltar. */
  const offlineNow = () => root.navigator && root.navigator.onLine === false;
  const isNetErr = err => offlineNow() || err?.name === "AbortError" || err?.name === "TimeoutError"
    || /failed to fetch|networkerror|network error|load failed|timeout|tempo esgotado|tempo limite|offline|err_internet|err_network/i.test(String(err?.message || err || ""));
  function keepOffline(durMs, ctx) {
    const meta = { offline: true, notes: R.notes, lines: R.lines, title: R.title, newProj: R.newProj };
    if (ctx) { meta.target = { tripId: ctx.trip.id, cardId: ctx.a.id }; H().save?.(ctx.trip, ""); }
    else if (R.target) meta.target = R.target;
    if (R.guard) { R.guard.setMeta(meta); R.guard.keep(); }
    else if (R.recId) root.MyPlanRecGuard?.patchMeta?.(R.recId, meta);
    R.guard = null;
    R.recId = "";
    R.chunks = [];
    R.lines = [];
    R.state = "done";
    R.err = "";
    R.result = { msg: T("ag.r.offline", "Sem internet: a gravação de {dur} ficou guardada neste aparelho. A ata será gerada sozinha quando a internet voltar.", { dur: mmss(durMs) }) };
    renderDock();
    render();
    return false;
  }

  async function finishRec() {
    if (R.state !== "rec" && R.state !== "paused") return;
    if (R.state === "rec") R.acc += Date.now() - R.segStart;
    const durMs = R.acc;
    root.MyPlanNotebook?.close?.();
    await nbLoad(false).catch(() => null);
    if (R.lines.length) R.notes = notesFromLines();
    const blob = await stopRecorder();
    stopHardware();
    R.state = "busy";
    R.min = false;
    renderDock();
    refreshBar();
    const startedAt = new Date(R.startedAt);
    const hhmm = `${String(startedAt.getHours()).padStart(2, "0")}:${String(startedAt.getMinutes()).padStart(2, "0")}`;
    const day = S.date === today() ? today() : K().isoOf(startedAt);
    if (blob.size && offlineNow()) return keepOffline(durMs, null);
    // 1) cartão de destino
    let ctx = R.target ? ctxOf(R.target) : null;
    if (!ctx) {
      const editable = projects().filter(p => p.canEdit);
      const target = editable.find(p => p.id === (R.newProj || prefs().newProject)) || editable.find(p => p.id === H().activeId?.()) || editable[0];
      if (!target) { R.guard?.keep(); R.guard = null; R.state = "done"; R.err = T("ag.readOnly", "Nenhum projeto editável selecionado."); R.result = { msg: T("ag.r.failed", "Não foi possível salvar a gravação.") }; return renderDock(); }
      const name = R.title.trim() || T("ag.r.defaultTitle", "Reunião {d}", { d: dayShort(day) });
      const a = H().createCard?.(target.trip, { name, start: day, end: day, startTime: hhmm, type: "Reunião" });
      if (!a) { R.guard?.keep(); R.guard = null; R.state = "done"; R.result = { msg: T("ag.r.failed", "Não foi possível salvar a gravação.") }; return renderDock(); }
      ctx = { trip: target.trip, a };
    }
    const a = ctx.a;
    // 2) ata pela IA (áudio + anotações); se falhar, a ata guarda as anotações
    let html = "", details = "", title = R.title.trim(), aiErr = "";
    // v179: áudio grande (reunião longa) sobe em partes, é anexado inteiro ao cartão antes da IA
    // (fica salvo mesmo se a IA falhar) e a ata é gerada em segundo plano no servidor
    const ext = /ogg/.test(R.mime) ? "ogg" : /mp4/.test(R.mime) ? "m4a" : /mpeg|mp3/.test(R.mime) ? "mp3" : /wav/.test(R.mime) ? "wav" : "webm";
    const audioName = R.fileName || `${T("ag.r.fileName", "Gravacao")}-${day}-${hhmm.replace(":", "h")}.${ext}`;
    const BIG = 7 * 1024 * 1024;
    let audioMsg = "", attOk = false;
    const busy = m => { R.busyMsg = m; renderDock(); };
    try {
      if (!blob.size) throw new Error(T("ag.r.empty", "Nenhum áudio foi captado."));
      const meta = { cardName: a.name || "", title, meetingDate: `${day} ${hhmm}`, participants: K().assigneeNames(a), notes: R.notes, detail: minutesDetail(), durationSec: Math.round((durMs || 0) / 1000) };
      const workingMsg = meta.detail === "complete" ? T("minutes.detail.completeWorking", "Ata super completa: a IA ouve a reunião inteira e escreve cada parte em detalhes… pode levar de 5 a 15 minutos. Pode continuar usando o app.") : "";
      if (workingMsg) busy(workingMsg);
      let res;
      if (blob.size > BIG && root.FeriasApi.uploadMedia) {
        let lastPct = -1;
        busy(T("ag.r.uploading", "Enviando o áudio para o servidor… {p}%", { p: 0 }));
        const uploadId = await root.FeriasApi.uploadMedia(blob, { fileName: audioName, mimeType: R.mime, onProgress: f => { const pc = Math.floor(f * 100); if (pc !== lastPct) { lastPct = pc; busy(T("ag.r.uploading", "Enviando o áudio para o servidor… {p}%", { p: pc })); } } });
        try {
          const att = await root.FeriasApi.attachUpload(uploadId, ctx.trip.id, a.id, audioName, { keep: true });
          if (att) { if (!Array.isArray(a.attachments)) a.attachments = []; a.attachments.push(att); attOk = true; H().save?.(ctx.trip); }
        } catch (err) { audioMsg = String(err?.message || ""); }
        busy(workingMsg || T("ag.r.workingLong", "A IA está ouvindo a reunião e escrevendo a ata… em reuniões longas pode levar alguns minutos."));
        res = await root.FeriasApi.aiAudioToMinutes({ uploadId, ...meta });
      } else {
        const dataBase64 = await blobToDataUrl(blob);
        res = await root.FeriasApi.aiAudioToMinutes({ audio: { dataBase64, mimeType: R.mime || "audio/webm" }, ...meta });
      }
      if (res?.partsFailed) aiErr = T("minutes.detail.partsFailed", "{n} trecho(s) da reunião não puderam ser detalhados; estão marcados na ata. Gere de novo para completar.", { n: res.partsFailed });
      // v218 (A-11): a ata da IA é limpa também no app (o servidor já limpa; isto cobre versões antigas)
      html = root.MyPlanUtils?.sanitizeMinutesHtml ? root.MyPlanUtils.sanitizeMinutesHtml(String(res?.html || "")) : String(res?.html || "");
      details = String(res?.details || "").trim();
      if (!title && res?.title) title = String(res.title);
    } catch (err) {
      R.busyMsg = "";
      if (blob.size && isNetErr(err) && !attOk) return keepOffline(durMs, ctx);
      aiErr = /402|créditos|credits/i.test(String(err?.message)) ? T("ag.r.noCredits", "Créditos de IA insuficientes — a ata ficou só com as suas anotações.")
        : `${T("ag.r.aiFail", "A IA não gerou a ata")}: ${String(err?.message || "").slice(0, 140)}`;
    }
    const filled = R.lines.filter(l => l && l.text);
    const TAGN = { decision: T("nb.tag.decision", "Decisão"), pending: T("nb.tag.pending", "Pendência"), question: T("nb.tag.question", "Pergunta") };
    const KN = { card: T("nb.k.cardLong", "cartão novo"), check: T("nb.k.checkLong", "checklist"), action: T("nb.k.actionLong", "ação realizada"), note: T("nb.k.noteLong", "observação") };
    let notesHtml = "";
    if (filled.length) {
      notesHtml = `<h2>${esc(T("ag.r.notesTitle", "Anotações feitas durante a reunião"))}</h2>` + filled.map(l =>
        `<p><small>[${mmss(l.t)}]</small> ${l.tag ? `<strong>${esc(TAGN[l.tag] || "")}:</strong> ` : ""}${NC() ? NC().sanitizeLineHtml(l.html) : esc(l.text)}</p>`).join("");
      const acts = NC() ? NC().createdActions(R.lines) : [];
      if (acts.length) notesHtml += `<h2>${esc(T("nb.createdTitle", "Ações criadas durante a reunião"))}</h2><ul>${acts.map(x => `<li>${esc(x.text)} → ${esc(KN[x.kind] || x.kind)}: <strong>${esc(x.name)}</strong></li>`).join("")}</ul>`;
    } else if (R.notes.trim()) {
      notesHtml = `<h2>${esc(T("ag.r.notesTitle", "Anotações feitas durante a reunião"))}</h2>${R.notes.trim().split(/\n+/).map(l => `<p>${esc(l)}</p>`).join("")}`;
    }
    const finalHtml = (html || `<p>${esc(T("ag.r.noAiBody", "Ata registrada a partir da gravação."))}</p>`) + notesHtml
      + `<p><em>${esc(T("ag.r.footer", "Gravação de {dur} feita pela Agenda em {d} às {h}.", { dur: mmss(durMs), d: dayShort(day), h: hhmm }))}</em></p>`;
    const rawMin = { id: H().uid?.() || Math.random().toString(36).slice(2, 10), title: title || T("ag.r.defaultTitle", "Reunião {d}", { d: dayShort(day) }), meetingDate: `${day}T${hhmm}`, location: a.meetingLink || a.location || "", participants: K().assigneeNames(a), html: finalHtml };
    const min = root.MyPlanMinutes?.normalizeMinute ? root.MyPlanMinutes.normalizeMinute(rawMin, a.name) : { ...rawMin, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    if (!Array.isArray(a.minutes)) a.minutes = [];
    a.minutes.unshift(min);
    // v169: o resumo detalhado também vai para Descrição / Escopo / Pauta do cartão
    if (html && root.MyPlanMinutes?.mergeMeetingIntoCardNotes) {
      root.MyPlanMinutes.mergeMeetingIntoCardNotes(a, details || root.MyPlanMinutes.minuteHtmlToText(html), `${dayShort(day)} ${hhmm}`);
    }
    R.busyMsg = "";
    // 3) áudio anexado ao cartão (pequeno: anexo comum; grande: já foi anexado acima)
    if (!attOk && blob.size && blob.size <= BIG && root.FeriasApi?.uploadAttachment) {
      try {
        const file = new File([blob], audioName, { type: R.mime || "audio/webm" });
        const att = await root.FeriasApi.uploadAttachment(ctx.trip.id, a.id, file);
        if (att) { if (!Array.isArray(a.attachments)) a.attachments = []; a.attachments.push(att); attOk = true; }
      } catch (err) { audioMsg = String(err?.message || ""); }
    }
    // v186: arquivos enviados durante a reunião (imagens, PDF, Word...) vão para o mesmo cartão
    if (R.extraFiles?.length && root.FeriasApi?.uploadAttachment) {
      const failedFiles = [];
      for (const f of R.extraFiles) {
        try {
          const att = await root.FeriasApi.uploadAttachment(ctx.trip.id, a.id, f);
          if (att) { if (!Array.isArray(a.attachments)) a.attachments = []; a.attachments.push(att); }
          else failedFiles.push(f.name);
        } catch { failedFiles.push(f.name); }
      }
      R.extraFiles = [];
      if (failedFiles.length) audioMsg = [audioMsg, T("ag.r.filesFailed", "Não foi possível anexar: {f}", { f: failedFiles.join(", ") })].filter(Boolean).join(" ");
    }
    // sem lugar no cartão (ex.: espaço do plano cheio): baixa uma cópia no aparelho antes de liberar a gravação
    if (!attOk && blob.size && html) {
      try {
        const u = URL.createObjectURL(blob);
        const dl = document.createElement("a");
        dl.href = u; dl.download = audioName; document.body.appendChild(dl); dl.click(); dl.remove();
        setTimeout(() => URL.revokeObjectURL(u), 60000);
        audioMsg = T("ag.r.audioSavedLocal", "O áudio não coube no cartão ({e}); uma cópia foi baixada neste aparelho.", { e: (audioMsg || "").slice(0, 80) });
      } catch {}
    }
    // v166: etiquetas do caderno viram destino real (Decisão → registro do projeto; Pendência → sugestão de tarefa)
    const tagOut = tagDestinations(ctx.trip, a, day, hhmm, min.title);
    a.updatedAt = new Date().toISOString();
    const savePromise = H().save?.(ctx.trip, "");
    // v162: o áudio só sai do aparelho depois de virar ata ou ficar anexado ao cartão.
    // v219 (M-03): sem ata (IA falhou), só libera depois que o cartão com o anexo foi salvo.
    let cardSaved = true;
    if (!html && attOk) {
      try { cardSaved = (await savePromise) !== false; } catch { cardSaved = false; }
    }
    const kept = Boolean(html) || (attOk && cardSaved);
    if (R.guard) {
      if (kept) R.guard.done();
      else { R.guard.keep(); setTimeout(() => root.MyPlanRecGuard?.offer(), 4000); }
    }
    R.guard = null;
    R.recId = "";
    R.chunks = [];
    R.lines = [];
    R.state = "done";
    R.err = [aiErr, audioMsg].filter(Boolean).join(" ");
    R.result = { cardId: a.id, tripId: ctx.trip.id, minId: min.id, msg: T("ag.r.saved", "Ata salva no cartão “{c}”.", { c: a.name || "" }), decN: tagOut.decN, pending: tagOut.pending, meeting: min.title, pendDone: "" };
    renderDock();
    render();
    return kept;
  }
  /* v166: caixas da tela final — decisões registradas e pendências para virar tarefa */
  function tagBoxes(r) {
    if (!r) return "";
    let out = "";
    if (r.decN) {
      out += `<div class="ag-tagbox ag-tagbox-dec"><div class="ag-tagbox-h">${ico("decision", 16)}<b>${esc(T("ag.r.decDone", "{n} decisão(ões) registrada(s) em Riscos & Decisões do projeto.", { n: r.decN }))}</b></div>
        ${isPro() ? `<button type="button" class="btn ghost small" data-r="openDec">${esc(T("ag.r.decOpen", "Ver decisões"))}</button>` : `<small>${esc(T("ag.r.decWhere", "Aparecem no modo Profissional, em Gestão › Riscos & Decisões."))}</small>`}</div>`;
    }
    if (r.pending?.length) {
      out += `<div class="ag-tagbox ag-tagbox-pend"><div class="ag-tagbox-h">${ico("pending", 16)}<b>${esc(T("ag.r.pendTitle", "Pendências da reunião ({n}) — criar como tarefas?", { n: r.pending.length }))}</b></div>
        <div class="ag-pend-list">${r.pending.map(p => `<label class="ag-pend"><input type="checkbox" data-r-pend="${esc(p.id)}" checked><span>${esc(p.text)}</span></label>`).join("")}</div>
        <div class="ag-pend-mode" role="radiogroup">
          <label><input type="radio" name="ag-pend-mode" value="each" checked><span>${esc(T("ag.r.pendEach", "Uma tarefa para cada"))}</span></label>
          <label><input type="radio" name="ag-pend-mode" value="check"><span>${esc(T("ag.r.pendCheck", "Checklist no cartão da reunião"))}</span></label>
        </div>
        <button type="button" class="btn primary small" data-r="pendCreate">${ico("check", 14)} ${esc(T("ag.r.pendCreate", "Criar tarefas"))}</button></div>`;
    }
    if (r.pendDone) out += `<div class="ag-tagbox ag-tagbox-ok">${ico("check", 16)}<span>${esc(r.pendDone)}</span></div>`;
    return out;
  }
  /* v166: Decisões entram no registro "Riscos & Decisões" do projeto; Pendências ficam para o usuário revisar. */
  function tagDestinations(trip, a, day, hhmm, meeting) {
    const filled = (R.lines || []).filter(l => l && l.text);
    const hints = t => (NC() ? NC().parseLineHints(t) : { title: t, assignee: "", priority: "" });
    let decN = 0;
    const decL = filled.filter(l => l.tag === "decision");
    if (decL.length && trip?.data) {
      if (!Array.isArray(trip.data.decisions)) trip.data.decisions = [];
      const have = new Set(trip.data.decisions.map(d => `${String(d?.title || "").trim().toLowerCase()}|${d?.cardId || ""}`));
      const now = new Date().toISOString();
      decL.forEach(l => {
        const h = hints(l.text);
        const title = String(h.title || l.text).trim().slice(0, 200);
        const key = `${title.toLowerCase()}|${a.id}`;
        if (!title || have.has(key)) return;
        have.add(key);
        trip.data.decisions.push({
          id: "dc_" + Math.random().toString(36).slice(2, 10),
          title, date: day, owner: String(h.assignee || "").slice(0, 120), status: "approved",
          rationale: T("ag.r.decWhy", "Registrada na reunião “{m}” ({d} às {h}), aos {t} da gravação.", { m: meeting || a.name || "", d: dayShort(day), h: hhmm, t: mmss(l.t || 0) }),
          cardId: String(a.id), createdAt: now
        });
        decN++;
      });
    }
    const pending = filled
      .filter(l => l.tag === "pending" && !(l.links || []).some(k => k.k === "card" || k.k === "check"))
      .map(l => ({ id: String(l.id), text: String(l.text).slice(0, 300) }));
    return { decN, pending };
  }
  function createPending(d) {
    const r = R.result;
    if (!r || !r.pending?.length) return;
    const ctx = ctxOf({ tripId: r.tripId, cardId: r.cardId });
    if (!ctx) { r.pendDone = T("ag.r.pendFail", "Não encontrei o cartão da reunião para criar as tarefas."); return renderDock(); }
    const ids = new Set([...d.querySelectorAll("[data-r-pend]:checked")].map(x => x.dataset.rPend));
    const list = r.pending.filter(p => ids.has(p.id));
    if (!list.length) return toast(T("ag.r.pendNone", "Marque ao menos uma pendência."));
    const mode = d.querySelector('[name="ag-pend-mode"]:checked')?.value || "each";
    const a = ctx.a;
    if (mode === "check") {
      if (!Array.isArray(a.subtasks)) a.subtasks = [];
      list.forEach(p => a.subtasks.push({ id: NC()?.uid ? NC().uid() : Math.random().toString(36).slice(2, 10), text: ((NC() ? NC().parseLineHints(p.text).title : "") || p.text).slice(0, 200), done: false }));
      r.pendDone = T("ag.r.pendDoneCheck", "{n} pendência(s) adicionada(s) ao checklist do cartão “{c}”.", { n: list.length, c: a.name || "" });
    } else {
      let n = 0;
      list.forEach(p => {
        const h = NC() ? NC().parseLineHints(p.text) : { title: p.text };
        const q = K()?.parseQuickLine ? K().parseQuickLine(h.title || p.text) : { title: h.title || p.text };
        let dd = today();
        if (q.dayOffset && K()?.addDays) dd = K().addDays(dd, q.dayOffset);
        const c = H().createCard?.(ctx.trip, { name: String(q.title || h.title || p.text).slice(0, 200), start: dd, end: dd, startTime: q.time || "", endTime: q.endTime || "", type: "Tarefa" });
        if (!c) return;
        if (h.assignee && "assignee" in c) c.assignee = h.assignee;
        if (h.priority && "priority" in c) c.priority = h.priority;
        K()?.appendNote?.(c, T("ag.r.pendNote", "Pendência da reunião “{m}”.", { m: r.meeting || a.name || "" }), { day: today(), by: userName() });
        n++;
      });
      r.pendDone = T("ag.r.pendDoneEach", "{n} tarefa(s) criada(s) no projeto.", { n });
    }
    a.updatedAt = new Date().toISOString();
    H().save?.(ctx.trip, "");
    r.pending = [];
    renderDock();
    render();
  }
  async function openDecisions() {
    R.state = "idle";
    renderDock();
    if (!isPro()) return toast(T("ag.r.decWhere", "Aparecem no modo Profissional, em Gestão › Riscos & Decisões."));
    if (S.max) exitMax();
    try { if (!root.MyPlanHub) await root.MyPlanUtils?.loadLazyModule?.("hub"); } catch {}
    if (root.MyPlanHub?.open) root.MyPlanHub.open("raid");
    else toast(T("ag.r.decWhere", "Aparecem no modo Profissional, em Gestão › Riscos & Decisões."));
  }
  /* v162: gera a ata a partir de uma gravação recuperada (o app tinha fechado no meio). */
  async function recoverRec(rc) {
    if (R.state === "rec" || R.state === "paused" || R.state === "busy") { toast(T("rg.busy", "Termine a gravação atual antes de recuperar outra.")); return false; }
    const meta = rc.meta || {};
    if (meta.target?.tripId) { try { await H().loadProject?.(meta.target.tripId); } catch {} }
    if (meta.newProj) { try { await H().loadProject?.(meta.newProj); } catch {} }
    Object.assign(R, {
      recId: String(rc.id || ""),
      rec: null, stream: null, chunks: [rc.blob], mime: String(rc.mime || "audio/webm"), guard: null,
      startedAt: Number(rc.startedAt) || Date.now(), acc: Number(rc.durMs) || 0, segStart: Date.now(),
      target: meta.target || null, title: String(meta.title || ""), notes: String(meta.notes || ""),
      newProj: String(meta.newProj || ""), state: "paused", result: null, err: ""
    });
    await nbLoad(false).catch(() => null);
    R.lines = Array.isArray(meta.lines) && meta.lines.length && NC() ? NC().normalizeLines(meta.lines) : (NC() ? NC().fromText(R.notes) : []);
    try { return Boolean(await finishRec()); } catch { R.state = "done"; renderDock(); return false; }
  }
  /* v179: ata a partir de um arquivo de áudio (ex.: o que foi baixado da janela de recuperação) */
  function audioMimeOf(f) {
    const ext = String(f.name || "").toLowerCase().split(".").pop();
    const by = { webm: "audio/webm", mp3: "audio/mpeg", m4a: "audio/mp4", mp4: "audio/mp4", wav: "audio/wav", ogg: "audio/ogg", oga: "audio/ogg", aac: "audio/aac", flac: "audio/flac" };
    const t = String(f.type || "");
    return by[ext] || (t.startsWith("audio/") ? t.split(";")[0] : "audio/webm");
  }
  function audioDurationMs(f) {
    return new Promise(resolve => {
      try {
        const u = URL.createObjectURL(f);
        const el = new Audio();
        const done = v => { try { URL.revokeObjectURL(u); } catch {} resolve(v); };
        el.preload = "metadata";
        el.onloadedmetadata = () => {
          if (Number.isFinite(el.duration) && el.duration > 0) return done(Math.round(el.duration * 1000));
          el.currentTime = 1e7; // webm sem duração no cabeçalho
          el.ontimeupdate = () => { el.ontimeupdate = null; done(Number.isFinite(el.duration) ? Math.round(el.duration * 1000) : 0); };
        };
        el.onerror = () => done(0);
        setTimeout(() => done(0), 8000);
        el.src = u;
      } catch { resolve(0); }
    });
  }
  async function minutesFromFile(file, d) {
    if (!file || !file.size) return;
    if (offlineNow()) { toast(T("ag.r.fileOffline", "Sem internet agora. Envie o arquivo quando a conexão voltar.")); return; }
    const picked = R.cardKey ? findCardForRec(R.cardKey) : null;
    const title =String(d?.querySelector("[data-r-title]")?.value || R.title || "").trim();
    const newProj = String(d?.querySelector("[data-r-proj]")?.value || R.newProj || prefs().newProject || "");
    const durMs = await audioDurationMs(file);
    R.fileName = file.name;
    try {
      await recoverRec({ id: "", blob: file, mime: audioMimeOf(file), durMs, startedAt: file.lastModified || Date.now(), source: "file",
        meta: { target: picked ? { tripId: picked.tripId, cardId: picked.cardId } : null, title, newProj } });
    } finally { R.fileName = ""; }
  }
  function openMinute() {
    const r = R.result;
    if (!r) return;
    R.state = "idle";
    renderDock();
    if (S.max) exitMax();
    if (root.MyPlanMinutes?.openMinuteEditor) root.MyPlanMinutes.openMinuteEditor(r.cardId, r.minId);
    else H().openCard?.(r.cardId, r.tripId);
  }

  /* ---------- API ---------- */
  root.MyPlanAgenda = {
    render,
    open(hostEl) {
      S.lastRefresh = S.lastRefresh || 0;
      render(hostEl);
      if (S.lastRefresh && Date.now() - S.lastRefresh > 60000) ensureLoaded(true);
    },
    goto: iso => goto(iso, "day"),
    isRecording: () => R.state === "rec" || R.state === "paused",
    recover: recoverRec,
    startMeeting,
    openNotebook
  };
})(typeof window !== "undefined" ? window : this);
