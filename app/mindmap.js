/* ==========================================================================
   Ziza — Mapa Mental (Modo Profissional). Carregado sob demanda.
   Tela de mapas do projeto + editor SVG (arrastar, zoom, pinça, atalhos),
   criação manual, a partir de 1 ou vários cartões, de checklists e com IA
   (ideia, áudio e documentos), vínculo com cartões, ramos -> cartões/checklist
   e exportação PNG/PDF. Dados em data.mindmaps (salvamento normal do projeto).
   ========================================================================== */
(function (root) {
  "use strict";

  const K = () => root.MyPlanMindmapCore;
  const C = () => root.MyPlanHubCore || {};
  const T = (key, fb, vars) => (root.MyPlanI18n ? root.MyPlanI18n.t(key, vars || null, fb) : String(fb).replace(/\{(\w+)\}/g, (_, k) => (vars && vars[k] != null ? vars[k] : `{${k}}`)));
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = m => C().toast?.(m);
  const FONT = "Outfit, 'Segoe UI', Roboto, Arial, sans-serif";
  const fold = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

  /* ---------- ícones outline (stroke 1.75) ---------- */
  const IP = {
    mind: '<circle cx="12" cy="12" r="3"/><circle cx="4" cy="6" r="2"/><circle cx="20" cy="6" r="2"/><circle cx="4" cy="18" r="2"/><circle cx="20" cy="18" r="2"/><path d="M6 7l3.5 3"/><path d="M18 7l-3.5 3"/><path d="M6 17l3.5-3"/><path d="M18 17l-3.5-3"/>',
    plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    child: '<rect x="3" y="4" width="8" height="6" rx="1.5"/><rect x="13" y="14" width="8" height="6" rx="1.5"/><path d="M7 10v4a3 3 0 0 0 3 3h3"/>',
    sibling: '<rect x="4" y="3" width="10" height="6" rx="1.5"/><rect x="4" y="15" width="10" height="6" rx="1.5"/><path d="M19 9v6"/><path d="M16 12h6"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
    trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    palette: '<circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.9 0 1.6-.7 1.6-1.7 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.7-1.7 1.7-1.7h2c3 0 5.5-2.5 5.5-5.5C22 6 17.5 2 12 2z"/>',
    note: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    open: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
    fold: '<path d="m7 15 5-5 5 5"/>',
    unfold: '<path d="m7 10 5 5 5-5"/>',
    cards: '<rect x="2" y="7" width="14" height="13" rx="2"/><path d="M6 4h12a2 2 0 0 1 2 2v11"/><path d="M6 12h6"/>',
    check: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="m8 12 3 3 5-6"/>',
    back: '<path d="m15 18-6-6 6-6"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
    redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/>',
    zoomIn: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/><path d="M11 8v6"/><path d="M8 11h6"/>',
    zoomOut: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/><path d="M8 11h6"/>',
    fit: '<path d="M3 8V5a2 2 0 0 1 2-2h3"/><path d="M16 3h3a2 2 0 0 1 2 2v3"/><path d="M21 16v3a2 2 0 0 1-2 2h-3"/><path d="M8 21H5a2 2 0 0 1-2-2v-3"/><rect x="8" y="8" width="8" height="8" rx="1"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    sparkles: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>',
    card: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10"/><path d="M7 13h6"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>',
    layout: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/><path d="M9 9h12"/><path d="M9 15h12"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>'
  };
  const ico = (n, s = 16) => `<svg class="mp-ico" viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IP[n] || ""}</svg>`;

  /* ---------- estado ---------- */
  const S = {
    host: null, mode: "list", mapId: "", sel: "", zoom: 1, panX: 0, panY: 0,
    hist: [], fut: [], editing: null, saveTimer: 0, lay: null, oneSide: false
  };

  /* ---------- dados do projeto ---------- */
  const activeTrip = () => C().getActiveTrip?.() || null;
  function dataOf() { return C().getState?.() || activeTrip()?.data || {}; }
  function mapsOf() {
    const d = dataOf();
    if (!Array.isArray(d.mindmaps)) d.mindmaps = [];
    return d.mindmaps;
  }
  const curMap = () => mapsOf().find(m => m && m.id === S.mapId) || null;
  const isViewer = () => activeTrip()?.role === "viewer";
  const cardsAll = () => (dataOf().activities || []).filter(a => a && !a.archived);
  const findCard = id => (dataOf().activities || []).find(a => a && String(a.id) === String(id)) || null;
  const columns = () => (C().getMergedColumns?.() || dataOf().columns || []).filter(c => c && c.id);
  const uidFn = () => (C().uid ? C().uid() : K().uid("c"));
  function userName() {
    const u = root.FeriasApi?.getUser?.();
    return String(u?.nickname || u?.name || u?.email || "").trim();
  }
  function persist(msg) {
    clearTimeout(S.saveTimer);
    S.saveTimer = 0;
    C().save?.(msg || null);
  }
  function scheduleSave() {
    clearTimeout(S.saveTimer);
    S.saveTimer = setTimeout(() => persist(null), 700);
  }
  const fmtWhen = iso => { try { return new Date(iso).toLocaleDateString(root.MyPlanI18n?.getLang?.() || undefined, { day: "2-digit", month: "short", year: "numeric" }); } catch { return ""; } };
  const labels = () => ({
    checklist: T("mm.lbl.checklist", "Checklist"), notes: T("mm.lbl.notes", "Observações"), people: T("mm.lbl.people", "Responsáveis"),
    dates: T("mm.lbl.dates", "Datas"), other: T("mm.lbl.other", "Outros"), noOwner: T("mm.lbl.noOwner", "Sem responsável")
  });

  /* ---------- diálogos ---------- */
  function openDialog({ title, icon = "mind", body = "", footer = "", wide = false, cls = "" }) {
    const dlg = document.createElement("dialog");
    dlg.className = `mm-dialog${wide ? " wide" : ""} ${cls}`;
    dlg.innerHTML = `<div class="mm-dlg-head"><h3>${ico(icon, 18)}<span>${esc(title)}</span></h3><button type="button" class="icon-btn" data-dlg-close aria-label="${esc(T("mm.close", "Fechar"))}">${ico("x", 16)}</button></div>
      <div class="mm-dlg-body">${body}</div>${footer ? `<div class="mm-dlg-foot">${footer}</div>` : ""}`;
    document.body.appendChild(dlg);
    dlg.addEventListener("close", () => setTimeout(() => dlg.remove(), 0));
    dlg.addEventListener("click", e => {
      if (e.target === dlg) dlg.close();
      if (e.target.closest("[data-dlg-close]")) dlg.close();
    });
    dlg.showModal();
    return dlg;
  }
  function confirmDialog(text, okLabel, danger) {
    return new Promise(resolve => {
      const dlg = openDialog({
        title: T("mm.confirmTitle", "Confirmar"), icon: danger ? "alert" : "mind",
        body: `<p class="mm-dlg-text">${esc(text)}</p>`,
        footer: `<button type="button" class="btn ghost" data-dlg-close>${esc(T("mm.cancel", "Cancelar"))}</button><button type="button" class="btn ${danger ? "danger" : "primary"}" data-ok>${esc(okLabel || T("mm.confirm", "Confirmar"))}</button>`
      });
      let done = false;
      dlg.querySelector("[data-ok]").onclick = () => { done = true; resolve(true); dlg.close(); };
      dlg.addEventListener("close", () => { if (!done) resolve(false); });
    });
  }
  function promptText(title, label, value = "", multiline = false) {
    return new Promise(resolve => {
      const field = multiline
        ? `<textarea data-in rows="6" maxlength="4000">${esc(value)}</textarea>`
        : `<input type="text" data-in maxlength="240" value="${esc(value)}">`;
      const dlg = openDialog({
        title, icon: multiline ? "note" : "edit",
        body: `<label class="mm-field"><span>${esc(label)}</span>${field}</label>`,
        footer: `<button type="button" class="btn ghost" data-dlg-close>${esc(T("mm.cancel", "Cancelar"))}</button><button type="button" class="btn primary" data-ok>${esc(T("mm.save", "Salvar"))}</button>`
      });
      const inp = dlg.querySelector("[data-in]");
      let done = false;
      const ok = () => { done = true; resolve(inp.value); dlg.close(); };
      dlg.querySelector("[data-ok]").onclick = ok;
      if (!multiline) inp.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); ok(); } };
      dlg.addEventListener("close", () => { if (!done) resolve(null); });
      setTimeout(() => { inp.focus(); if (!multiline) inp.select(); }, 30);
    });
  }
  /** Seletor de cartões com busca. multi=false devolve 1 id; true devolve array. */
  function pickCards({ title, multi = false, preselect = [], okLabel } = {}) {
    return new Promise(resolve => {
      const cards = cardsAll();
      const cols = new Map(columns().map(c => [String(c.id), c.title || ""]));
      const chosen = new Set(preselect.map(String));
      const dlg = openDialog({
        title, icon: "cards", wide: multi,
        body: `<div class="mm-search">${ico("search", 15)}<input type="search" data-q placeholder="${esc(T("mm.pick.search", "Buscar cartão…"))}" autocomplete="off"></div>
          <div class="mm-pick-list" data-list role="listbox"></div>`,
        footer: multi ? `<span class="muted small" data-count></span><button type="button" class="btn ghost" data-dlg-close>${esc(T("mm.cancel", "Cancelar"))}</button><button type="button" class="btn primary" data-ok>${esc(okLabel || T("mm.confirm", "Confirmar"))}</button>` : ""
      });
      const listEl = dlg.querySelector("[data-list]");
      const q = dlg.querySelector("[data-q]");
      let done = false;
      const paint = () => {
        const needle = fold(q.value.trim());
        const hits = cards.filter(c => !needle || fold(`${c.name} ${c.type} ${cols.get(String(c.columnId)) || ""}`).includes(needle)).slice(0, 300);
        listEl.innerHTML = hits.length ? hits.map(c => `<button type="button" class="mm-pick-row${chosen.has(String(c.id)) ? " on" : ""}" data-id="${esc(c.id)}">
            ${multi ? `<span class="mm-cbx">${chosen.has(String(c.id)) ? ico("check", 16) : ""}</span>` : ico("card", 15)}
            <span class="mm-pick-main"><b>${esc(c.name || "")}</b><small class="muted">${esc([c.type, cols.get(String(c.columnId)), (c.subtasks || []).length ? T("mm.pick.items", "{n} itens", { n: c.subtasks.length }) : ""].filter(Boolean).join(" · "))}</small></span></button>`).join("")
          : `<p class="muted small">${esc(T("mm.pick.none", "Nenhum cartão encontrado."))}</p>`;
        const cnt = dlg.querySelector("[data-count]");
        if (cnt) cnt.textContent = T("mm.pick.selected", "{n} selecionado(s)", { n: chosen.size });
        listEl.querySelectorAll("[data-id]").forEach(b => {
          b.onclick = () => {
            const id = b.dataset.id;
            if (!multi) { done = true; resolve(id); dlg.close(); return; }
            if (chosen.has(id)) chosen.delete(id); else chosen.add(id);
            paint();
          };
        });
      };
      q.oninput = paint;
      const okBtn = dlg.querySelector("[data-ok]");
      if (okBtn) okBtn.onclick = () => { done = true; resolve([...chosen]); dlg.close(); };
      dlg.addEventListener("close", () => { if (!done) resolve(null); });
      paint();
      setTimeout(() => q.focus(), 30);
    });
  }

  /* ---------- ciclo de vida do mapa ---------- */
  function addMap(map, msg) {
    if (!map) return null;
    map.author = map.author || userName();
    mapsOf().unshift(map);
    persist(msg || T("mm.created", "Mapa mental criado!"));
    openEditor(map.id);
    return map;
  }
  function snapshot() { const m = curMap(); return m ? JSON.stringify(m.root) : ""; }
  /** Aplica uma alteração ao mapa atual com histórico (desfazer/refazer). */
  function commit(fn, opts = {}) {
    const m = curMap();
    if (!m || isViewer()) return;
    const before = snapshot();
    const res = fn(m);
    if (res === false) return;
    const after = JSON.stringify(m.root);
    if (after === before && !opts.force) return;
    S.hist.push(before);
    if (S.hist.length > 60) S.hist.shift();
    S.fut = [];
    m.updatedAt = new Date().toISOString();
    if (m.root && m.title === "" ) m.title = m.root.text;
    if (opts.saveNow) persist(opts.msg || null); else scheduleSave();
    draw();
  }
  function undo() {
    const m = curMap();
    if (!m || !S.hist.length) return;
    S.fut.push(JSON.stringify(m.root));
    m.root = JSON.parse(S.hist.pop());
    if (!K().findNode(m.root, S.sel)) S.sel = "";
    scheduleSave();
    draw();
  }
  function redo() {
    const m = curMap();
    if (!m || !S.fut.length) return;
    S.hist.push(JSON.stringify(m.root));
    m.root = JSON.parse(S.fut.pop());
    if (!K().findNode(m.root, S.sel)) S.sel = "";
    scheduleSave();
    draw();
  }

  /* ---------- tela: lista de mapas ---------- */
  function render(host) {
    if (host) S.host = host;
    if (!S.host) return;
    if (S.mode === "editor" && curMap()) return renderEditor();
    S.mode = "list";
    renderList();
  }
  function renderList() {
    const maps = mapsOf();
    S.host.innerHTML = `<div class="mm-wrap">
      <div class="mm-list-head">
        <div><h2>${ico("mind", 20)} ${esc(T("mm.title", "Mapas mentais"))}</h2>
        <p class="muted small">${esc(T("mm.subtitle", "Organize ideias, cartões e checklists do projeto em ramos visuais."))}</p></div>
        ${isViewer() ? "" : `<button type="button" class="btn primary" data-new>${ico("plus", 16)} ${esc(T("mm.new", "Novo mapa"))}</button>`}
      </div>
      <div data-dsh-host></div>
      ${maps.length ? `<div class="mm-grid">${maps.map(m => `<article class="mm-tile" data-open="${esc(m.id)}" tabindex="0">
          <div class="mm-tile-thumb">${thumbSvg(m)}</div>
          <div class="mm-tile-body"><b>${esc(m.title || m.root?.text || "")}</b>
            <small class="muted">${esc(T("mm.tileMeta", "{n} blocos · {date}", { n: K().countNodes(m.root), date: fmtWhen(m.updatedAt) }))}</small></div>
          ${isViewer() ? "" : `<div class="mm-tile-actions">
            <button type="button" class="icon-btn" data-share="${esc(m.id)}" title="${esc(T("dshare.sendHint", "Enviar cópia para outra pessoa"))}" aria-label="${esc(T("dshare.sendHint", "Enviar cópia para outra pessoa"))}">${ico("send", 15)}</button>
            <button type="button" class="icon-btn" data-dup="${esc(m.id)}" title="${esc(T("mm.duplicate", "Duplicar"))}" aria-label="${esc(T("mm.duplicate", "Duplicar"))}">${ico("copy", 15)}</button>
            <button type="button" class="icon-btn" data-del="${esc(m.id)}" title="${esc(T("mm.delete", "Excluir"))}" aria-label="${esc(T("mm.delete", "Excluir"))}">${ico("trash", 15)}</button></div>`}
        </article>`).join("")}</div>`
      : `<div class="mm-empty">${ico("mind", 40)}<p>${esc(T("mm.empty", "Nenhum mapa mental neste projeto ainda."))}</p>
          ${isViewer() ? "" : `<button type="button" class="btn primary" data-new>${ico("plus", 16)} ${esc(T("mm.new", "Novo mapa"))}</button>`}</div>`}
    </div>`;
    S.host.querySelectorAll("[data-new]").forEach(b => { b.onclick = openCreateMenu; });
    S.host.querySelectorAll("[data-open]").forEach(el => {
      el.onclick = e => { if (!e.target.closest("button")) openEditor(el.dataset.open); };
      el.onkeydown = e => { if (e.key === "Enter") openEditor(el.dataset.open); };
    });
    S.host.querySelectorAll("[data-share]").forEach(b => {
      b.onclick = ev => {
        ev.stopPropagation();
        const src = mapsOf().find(m => m.id === b.dataset.share);
        if (src && root.MyPlanDiagramShare) root.MyPlanDiagramShare.send({ kind: "mindmap", item: JSON.parse(JSON.stringify(src)) });
      };
    });
    if (root.MyPlanDiagramShare) {
      root.MyPlanDiagramShare.mountInbox(S.host.querySelector("[data-dsh-host]"), "mindmap", async raw => {
        if (isViewer()) return;
        const copy = K().sanitizeMap({ ...JSON.parse(JSON.stringify(raw)), id: "" });
        if (!copy) return;
        K().walk(copy.root, n => { n.id = K().uid(); n.cardId = ""; n.subtaskId = ""; });
        mapsOf().unshift(copy);
        persist(T("dshare.imported", "Cópia importada para este projeto!"));
        renderList();
      }, { readOnly: isViewer() });
    }
    S.host.querySelectorAll("[data-dup]").forEach(b => {
      b.onclick = () => {
        const src = mapsOf().find(m => m.id === b.dataset.dup);
        if (!src) return;
        const copy = K().sanitizeMap({ ...JSON.parse(JSON.stringify(src)), id: "", title: T("mm.copyOf", "{name} (cópia)", { name: src.title }) });
        K().walk(copy.root, n => { n.id = K().uid(); });
        mapsOf().unshift(copy);
        persist(T("mm.duplicated", "Mapa duplicado"));
        renderList();
      };
    });
    S.host.querySelectorAll("[data-del]").forEach(b => {
      b.onclick = async () => {
        const m = mapsOf().find(x => x.id === b.dataset.del);
        if (!m || !(await confirmDialog(T("mm.confirmDelete", "Excluir o mapa \"{name}\"? Os cartões vinculados não são apagados.", { name: m.title }), T("mm.delete", "Excluir"), true))) return;
        const arr = mapsOf();
        arr.splice(arr.indexOf(m), 1);
        persist(T("mm.deleted", "Mapa excluído"));
        renderList();
      };
    });
  }
  /** Miniatura simples (sem texto) para a lista. */
  function thumbSvg(m) {
    try {
      const lay = K().layout(m.root, (n, d) => ({ w: d === 0 ? 70 : 46, h: d === 0 ? 22 : 14 }), { gapX: 18, gapY: 6 });
      const b = lay.bounds;
      const pad = 10;
      let paths = "", rects = "";
      lay.nodes.forEach(p => {
        const n = p.node;
        const col = K().branchColor(m.root, n.id);
        (n.collapsed ? [] : n.children).forEach(c => {
          const q = lay.nodes.get(c.id);
          if (!q) return;
          const x1 = p.x + q.side * p.w / 2, x2 = q.x - q.side * q.w / 2, mx = (x1 + x2) / 2;
          paths += `<path d="M${x1} ${p.y}C${mx} ${p.y} ${mx} ${q.y} ${x2} ${q.y}" stroke="${K().branchColor(m.root, c.id)}" stroke-width="2" fill="none" opacity=".8"/>`;
        });
        rects += `<rect x="${p.x - p.w / 2}" y="${p.y - p.h / 2}" width="${p.w}" height="${p.h}" rx="${p.depth ? 5 : 8}" fill="${p.depth ? "none" : col}" stroke="${col}" stroke-width="2"/>`;
      });
      return `<svg viewBox="${b.minX - pad} ${b.minY - pad} ${b.w + pad * 2} ${b.h + pad * 2}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${paths}${rects}</svg>`;
    } catch { return ""; }
  }

  /* ---------- criação ---------- */
  function openCreateMenu() {
    const opt = (id, icon, title, sub) => `<button type="button" class="mm-create-opt" data-k="${id}">${ico(icon, 22)}<span><b>${esc(title)}</b><small class="muted">${esc(sub)}</small></span></button>`;
    const dlg = openDialog({
      title: T("mm.new", "Novo mapa"), icon: "plus", wide: true,
      body: `<div class="mm-create-grid">
        ${opt("blank", "mind", T("mm.c.blank", "Em branco"), T("mm.c.blankSub", "Comece pelo tema central e puxe os ramos."))}
        ${opt("ai", "sparkles", T("mm.c.ai", "Com IA"), T("mm.c.aiSub", "A partir de uma ideia, áudio ou documentos."))}
        ${opt("card", "card", T("mm.c.card", "De um cartão"), T("mm.c.cardSub", "Título, observações, checklist e responsáveis."))}
        ${opt("cards", "cards", T("mm.c.cards", "De vários cartões"), T("mm.c.cardsSub", "Escolha um por um ou por tipo, lista ou etiqueta."))}
        ${opt("checklist", "check", T("mm.c.checklist", "De checklists"), T("mm.c.checklistSub", "Itens de alguns cartões ou de todo o projeto."))}
      </div>`
    });
    dlg.querySelectorAll("[data-k]").forEach(b => {
      b.onclick = async () => {
        const k = b.dataset.k;
        dlg.close();
        if (k === "blank") {
          const name = await promptText(T("mm.new", "Novo mapa"), T("mm.centralTopic", "Tema central"), dataOf().title || "");
          if (name == null) return;
          addMap(K().newMap(name.trim() || T("mm.centralTopic", "Tema central"), userName()));
        } else if (k === "card") {
          const id = await pickCards({ title: T("mm.c.card", "De um cartão") });
          if (id) createFromCard(id);
        } else if (k === "cards") openFromCardsDialog(false);
        else if (k === "checklist") openFromCardsDialog(true);
        else if (k === "ai") openAiDialog();
      };
    });
  }
  function createFromCard(cardId) {
    const card = findCard(cardId);
    if (!card) return toast(T("mm.cardMissing", "Cartão não encontrado neste projeto."));
    const map = K().fromCard(card, labels());
    addMap(map, T("mm.createdFromCard", "Mapa criado a partir do cartão \"{name}\"", { name: card.name || "" }));
  }
  /** Diálogo "vários cartões" / "checklists": seleção manual ou por filtro, agrupamento e opções. */
  function openFromCardsDialog(checklistMode) {
    const cards = cardsAll();
    const cols = columns();
    const types = [...new Set(cards.map(c => String(c.type || "").trim()).filter(Boolean))].sort();
    const tags = [...new Set(cards.flatMap(c => (Array.isArray(c.tags) ? c.tags : []).map(t => String(t).trim())).filter(Boolean))].sort();
    const chosen = new Set(checklistMode ? cards.filter(c => (c.subtasks || []).length).map(c => String(c.id)) : []);
    const optList = (arr, map = x => [x, x]) => arr.map(x => { const [v, l] = map(x); return `<option value="${esc(v)}">${esc(l)}</option>`; }).join("");
    const dlg = openDialog({
      title: checklistMode ? T("mm.c.checklist", "De checklists") : T("mm.c.cards", "De vários cartões"), icon: checklistMode ? "check" : "cards", wide: true,
      body: `<div class="mm-fc">
        ${checklistMode ? `<div class="mm-seg" role="tablist">
            <button type="button" class="on" data-scope="all">${esc(T("mm.fc.allProject", "Checklist de todo o projeto"))}</button>
            <button type="button" data-scope="pick">${esc(T("mm.fc.someCards", "Só de alguns cartões"))}</button></div>` : ""}
        <div class="mm-fc-filter" ${checklistMode ? "hidden" : ""} data-pickzone>
          <div class="mm-fc-row">
            <label class="mm-field"><span>${esc(T("mm.fc.selectBy", "Marcar por"))}</span>
              <select data-fk><option value="">${esc(T("mm.fc.manual", "Escolha manual"))}</option>
                ${types.length ? `<option value="type">${esc(T("mm.fc.byType", "Tipo"))}</option>` : ""}
                ${cols.length ? `<option value="column">${esc(T("mm.fc.byColumn", "Lista"))}</option>` : ""}
                ${tags.length ? `<option value="tag">${esc(T("mm.fc.byTag", "Etiqueta"))}</option>` : ""}</select></label>
            <label class="mm-field" data-fvwrap hidden><span>${esc(T("mm.fc.value", "Qual"))}</span><select data-fv></select></label>
            <button type="button" class="btn ghost small" data-fapply hidden>${ico("check", 15)} ${esc(T("mm.fc.mark", "Marcar"))}</button>
          </div>
          <div class="mm-search">${ico("search", 15)}<input type="search" data-q placeholder="${esc(T("mm.pick.search", "Buscar cartão…"))}" autocomplete="off"></div>
          <div class="mm-fc-tools"><button type="button" class="linklike" data-all>${esc(T("mm.fc.markAll", "Marcar todos"))}</button> · <button type="button" class="linklike" data-none>${esc(T("mm.fc.clear", "Limpar"))}</button> <span class="muted small" data-count></span></div>
          <div class="mm-pick-list" data-list></div>
        </div>
        <div class="mm-fc-row">
          <label class="mm-field"><span>${esc(T("mm.fc.groupBy", "Agrupar ramos por"))}</span>
            <select data-group>
              <option value="none">${esc(T("mm.fc.gNone", "Sem grupos (um ramo por cartão)"))}</option>
              <option value="column" ${checklistMode ? "" : "selected"}>${esc(T("mm.fc.byColumn", "Lista"))}</option>
              <option value="type">${esc(T("mm.fc.byType", "Tipo"))}</option>
              <option value="tag">${esc(T("mm.fc.byTag", "Etiqueta"))}</option>
              <option value="assignee">${esc(T("mm.fc.byAssignee", "Responsável"))}</option></select></label>
          <label class="mm-field"><span>${esc(T("mm.centralTopic", "Tema central"))}</span><input type="text" data-title maxlength="200" value="${esc(dataOf().title || activeTrip()?.name || "")}"></label>
        </div>
        ${checklistMode ? "" : `<label class="mm-check"><input type="checkbox" data-sub checked> <span>${esc(T("mm.fc.withChecklist", "Incluir os itens do checklist como sub-ramos"))}</span></label>`}
        <label class="mm-check"><input type="checkbox" data-notes> <span>${esc(T("mm.fc.withNotes", "Guardar as observações do cartão como nota do bloco"))}</span></label>
      </div>`,
      footer: `<button type="button" class="btn ghost" data-dlg-close>${esc(T("mm.cancel", "Cancelar"))}</button><button type="button" class="btn primary" data-ok>${ico("mind", 15)} ${esc(T("mm.create", "Criar mapa"))}</button>`
    });
    let scope = checklistMode ? "all" : "pick";
    const listEl = dlg.querySelector("[data-list]");
    const q = dlg.querySelector("[data-q]");
    const colName = new Map(cols.map(c => [String(c.id), c.title || ""]));
    const pool = () => (checklistMode ? cards.filter(c => (c.subtasks || []).length) : cards);
    const paint = () => {
      const needle = fold(q.value.trim());
      const hits = pool().filter(c => !needle || fold(`${c.name} ${c.type} ${colName.get(String(c.columnId)) || ""}`).includes(needle)).slice(0, 400);
      listEl.innerHTML = hits.map(c => `<button type="button" class="mm-pick-row${chosen.has(String(c.id)) ? " on" : ""}" data-id="${esc(c.id)}">
          <span class="mm-cbx">${chosen.has(String(c.id)) ? ico("check", 16) : ""}</span>
          <span class="mm-pick-main"><b>${esc(c.name || "")}</b><small class="muted">${esc([c.type, colName.get(String(c.columnId)), (c.subtasks || []).length ? T("mm.pick.items", "{n} itens", { n: c.subtasks.length }) : ""].filter(Boolean).join(" · "))}</small></span></button>`).join("")
        || `<p class="muted small">${esc(T("mm.pick.none", "Nenhum cartão encontrado."))}</p>`;
      dlg.querySelector("[data-count]").textContent = T("mm.pick.selected", "{n} selecionado(s)", { n: chosen.size });
      listEl.querySelectorAll("[data-id]").forEach(b => { b.onclick = () => { const id = b.dataset.id; if (chosen.has(id)) chosen.delete(id); else chosen.add(id); paint(); }; });
    };
    q.oninput = paint;
    dlg.querySelector("[data-all]").onclick = () => { pool().forEach(c => chosen.add(String(c.id))); paint(); };
    dlg.querySelector("[data-none]").onclick = () => { chosen.clear(); paint(); };
    const fk = dlg.querySelector("[data-fk]"), fv = dlg.querySelector("[data-fv]");
    fk.onchange = () => {
      const k = fk.value;
      dlg.querySelector("[data-fvwrap]").hidden = !k;
      dlg.querySelector("[data-fapply]").hidden = !k;
      fv.innerHTML = k === "type" ? optList(types) : k === "column" ? optList(cols, c => [c.id, c.title || ""]) : k === "tag" ? optList(tags) : "";
    };
    dlg.querySelector("[data-fapply]").onclick = () => {
      const k = fk.value, v = fv.value;
      pool().forEach(c => {
        const hit = k === "type" ? String(c.type || "").trim() === v
          : k === "column" ? String(c.columnId) === v
            : k === "tag" ? (Array.isArray(c.tags) ? c.tags : []).map(String).includes(v) : false;
        if (hit) chosen.add(String(c.id));
      });
      paint();
    };
    dlg.querySelectorAll("[data-scope]").forEach(b => {
      b.onclick = () => {
        scope = b.dataset.scope;
        dlg.querySelectorAll("[data-scope]").forEach(x => x.classList.toggle("on", x === b));
        dlg.querySelector("[data-pickzone]").hidden = scope === "all";
      };
    });
    dlg.querySelector("[data-ok]").onclick = () => {
      const sel = scope === "all" ? pool() : pool().filter(c => chosen.has(String(c.id)));
      if (!sel.length) return toast(checklistMode ? T("mm.fc.noChecklist", "Nenhum cartão com checklist selecionado.") : T("mm.fc.noneSelected", "Selecione pelo menos um cartão."));
      const order = new Map(cols.map((c, i) => [String(c.id), i]));
      sel.sort((a, b) => (order.get(String(a.columnId)) ?? 99) - (order.get(String(b.columnId)) ?? 99) || (a.order || 0) - (b.order || 0));
      const map = K().fromCards(sel, {
        title: dlg.querySelector("[data-title]").value.trim() || T("mm.centralTopic", "Tema central"),
        groupBy: dlg.querySelector("[data-group]").value,
        columns: cols.map(c => ({ id: c.id, title: c.title })),
        checklist: checklistMode || Boolean(dlg.querySelector("[data-sub]")?.checked),
        onlyChecklist: checklistMode,
        notes: Boolean(dlg.querySelector("[data-notes]").checked),
        labels: labels()
      });
      dlg.close();
      addMap(map, T("mm.createdFromCards", "Mapa criado com {n} cartão(ões)", { n: sel.length }));
    };
    paint();
  }

  /* ---------- IA ---------- */
  const fmtSize = b => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
  const fmtDur = s => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  function fileToBase64(blob) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || "").split(",")[1] || "");
      r.onerror = () => reject(r.error);
      r.readAsDataURL(blob);
    });
  }
  function projectContextText(maxChars = 12000) {
    const cols = new Map(columns().map(c => [String(c.id), c.title || ""]));
    const lines = [];
    cardsAll().forEach(c => {
      lines.push(`- ${c.name || ""}${c.type ? ` [${c.type}]` : ""}${cols.get(String(c.columnId)) ? ` (${cols.get(String(c.columnId))})` : ""}`);
      (c.subtasks || []).slice(0, 12).forEach(s => lines.push(`  - ${s.text}${s.done ? " (feito)" : ""}`));
    });
    return lines.join("\n").slice(0, maxChars);
  }
  function openAiDialog() {
    const sources = [];
    let rec = null;
    const dlg = openDialog({
      title: T("mm.ai.title", "Criar mapa mental com IA"), icon: "sparkles", wide: true,
      body: `<label class="mm-field"><span>${esc(T("mm.ai.idea", "Ideia, tema ou texto"))}</span>
          <textarea data-idea rows="4" maxlength="20000" placeholder="${esc(T("mm.ai.ideaPh", "Ex.: lançamento do novo produto em março, com evento, imprensa e redes sociais"))}"></textarea></label>
        <div class="mm-ai-tools">
          <button type="button" class="btn ghost small" data-rec>${ico("mic", 15)} <span>${esc(T("mm.ai.record", "Gravar áudio"))}</span></button>
          <span class="mm-ai-time muted small" data-time hidden>00:00</span>
          <label class="btn ghost small mm-file-btn">${ico("upload", 15)} ${esc(T("mm.ai.attach", "Anexar arquivos"))}
            <input type="file" data-files multiple hidden accept=".pdf,.doc,.docx,.xlsx,.pptx,.txt,.md,.csv,image/*,audio/*"></label>
        </div>
        <ul class="mm-ai-src" data-src></ul>
        <label class="mm-check"><input type="checkbox" data-ctx> <span>${esc(T("mm.ai.useProject", "Usar os cartões e checklists deste projeto como contexto"))}</span></label>
        <p class="muted small">${esc(T("mm.ai.hint", "Aceita PDF, Word, Excel, PowerPoint, imagens e áudios (até 20 MB no total). Usa créditos de IA."))}</p>
        <p class="mm-ai-status small" data-status aria-live="polite"></p>`,
      footer: `<button type="button" class="btn ghost" data-dlg-close>${esc(T("mm.cancel", "Cancelar"))}</button><button type="button" class="btn primary" data-go>${ico("sparkles", 15)} ${esc(T("mm.ai.generate", "Gerar mapa"))}</button>`
    });
    const srcEl = dlg.querySelector("[data-src]");
    const status = dlg.querySelector("[data-status]");
    const paintSrc = () => {
      srcEl.innerHTML = sources.map((s, i) => `<li>${ico(s.kind === "audio" ? "mic" : "file", 14)} <span>${esc(s.label)}</span> <small class="muted">${esc(fmtSize(s.blob.size))}</small>
        <button type="button" class="icon-btn" data-rm="${i}" aria-label="${esc(T("mm.remove", "Remover"))}">${ico("x", 13)}</button></li>`).join("");
      srcEl.querySelectorAll("[data-rm]").forEach(b => { b.onclick = () => { sources.splice(+b.dataset.rm, 1); paintSrc(); }; });
    };
    dlg.querySelector("[data-files]").onchange = e => {
      [...(e.target.files || [])].forEach(f => sources.push({ kind: (f.type || "").startsWith("audio/") ? "audio" : "file", blob: f, name: f.name, mimeType: f.type, label: f.name }));
      e.target.value = "";
      paintSrc();
    };
    const recBtn = dlg.querySelector("[data-rec]");
    const timeEl = dlg.querySelector("[data-time]");
    recBtn.onclick = async () => {
      if (rec) { try { rec.mr.stop(); } catch {} return; }
      if (!navigator.mediaDevices?.getUserMedia || !root.MediaRecorder) return toast(T("mm.ai.noMic", "Este navegador não permite gravar áudio."));
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mr = root.MyPlanRecGuard?.makeRecorder ? root.MyPlanRecGuard.makeRecorder(stream, "") : new MediaRecorder(stream);
        const chunks = [];
        const t0 = Date.now();
        rec = { mr, stream, timer: setInterval(() => { timeEl.textContent = fmtDur((Date.now() - t0) / 1000); if (Date.now() - t0 > 300000) mr.stop(); }, 250) };
        timeEl.hidden = false;
        recBtn.classList.add("on");
        recBtn.innerHTML = `${ico("stop", 15)} <span>${esc(T("mm.ai.stop", "Parar"))}</span>`;
        mr.ondataavailable = ev => { if (ev.data && ev.data.size) chunks.push(ev.data); };
        mr.onstop = () => {
          clearInterval(rec.timer);
          stream.getTracks().forEach(tk => tk.stop());
          const secs = (Date.now() - t0) / 1000;
          rec = null;
          timeEl.hidden = true;
          recBtn.classList.remove("on");
          recBtn.innerHTML = `${ico("mic", 15)} <span>${esc(T("mm.ai.record", "Gravar áudio"))}</span>`;
          const blob = new Blob(chunks, { type: (mr.mimeType || "audio/webm").split(";")[0] });
          if (blob.size < 800) return;
          const ext = blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg" : "webm";
          sources.push({ kind: "audio", blob, name: `audio_${Date.now()}.${ext}`, mimeType: blob.type, label: T("mm.ai.audioItem", "Áudio gravado ({d})", { d: fmtDur(secs) }) });
          paintSrc();
        };
        mr.start(1000);
        root.MyPlanRecGuard?.attach(mr, stream, { source: "mindmap", autoDone: true });
      } catch {
        rec = null;
        toast(T("mm.ai.micDenied", "Não foi possível acessar o microfone."));
      }
    };
    dlg.addEventListener("close", () => { if (rec) { try { rec.mr.stop(); } catch {} } });
    dlg.querySelector("[data-go]").onclick = async () => {
      const idea = dlg.querySelector("[data-idea]").value.trim();
      const useCtx = dlg.querySelector("[data-ctx]").checked;
      if (!idea && !sources.length && !useCtx) return toast(T("mm.ai.needSource", "Escreva uma ideia ou adicione um áudio ou arquivo."));
      const total = sources.reduce((s, x) => s + x.blob.size, 0);
      if (total > 20 * 1048576) return toast(T("mm.ai.tooBig", "Os arquivos somam mais de 20 MB. Remova ou reduza algum."));
      if (!root.FeriasApi?.mindmapGenerateAi) return toast(T("mm.ai.offline", "A IA precisa de conexão com o servidor."));
      const go = dlg.querySelector("[data-go]");
      go.disabled = true;
      status.innerHTML = `<span class="mm-spin"></span> ${esc(T("mm.ai.working", "A IA está organizando as ideias…"))}`;
      try {
        const payload = {
          tripId: activeTrip()?.id || "",
          lang: root.MyPlanI18n?.getLang?.() || "",
          contextText: useCtx ? projectContextText() : "",
          sources: [
            ...(idea ? [{ kind: "text", name: "ideia", text: idea }] : []),
            ...(await Promise.all(sources.map(async s => ({ kind: s.kind, name: s.name, mimeType: s.mimeType, dataBase64: await fileToBase64(s.blob) }))))
          ]
        };
        const res = await root.FeriasApi.mindmapGenerateAi(payload);
        const map = K().sanitizeMap(res.map);
        if (!map) throw new Error(T("mm.ai.fail", "A IA não conseguiu montar o mapa."));
        map.source = "ai";
        dlg.close();
        addMap(map, T("mm.ai.done", "Mapa criado pela IA"));
      } catch (err) {
        go.disabled = false;
        const msg = err?.code === "GEMINI_NOT_CONFIGURED" ? T("mm.ai.noKey", "A IA não está configurada. Cadastre sua chave do Gemini em Meu Perfil & Credenciais.")
          : (err?.status === 402 ? T("mm.ai.noCredits", "Créditos de IA insuficientes.") : (err?.message || T("mm.ai.fail", "A IA não conseguiu montar o mapa.")));
        status.innerHTML = `${ico("alert", 15)} ${esc(msg)}`;
      }
    };
  }

  /* ---------- editor ---------- */
  let measureCtx = null;
  function textWidth(t, font) {
    if (!measureCtx) measureCtx = document.createElement("canvas").getContext("2d");
    measureCtx.font = font;
    return measureCtx.measureText(t).width;
  }
  const fontFor = d => (d === 0 ? `700 17px ${FONT}` : d === 1 ? `600 14.5px ${FONT}` : `500 13.5px ${FONT}`);
  const lineH = d => (d === 0 ? 22 : d === 1 ? 19 : 18);
  /** Quebra o texto em linhas de até maxW px. */
  function wrap(text, d) {
    const maxW = d === 0 ? 240 : 210;
    const font = fontFor(d);
    const words = String(text || " ").split(/\s+/);
    const lines = [];
    let cur = "";
    words.forEach(w => {
      const t = cur ? `${cur} ${w}` : w;
      if (textWidth(t, font) <= maxW || !cur) cur = t;
      else { lines.push(cur); cur = w; }
    });
    if (cur) lines.push(cur);
    return lines.slice(0, 6);
  }
  const wrapCache = new Map();
  function nodeBox(n, d) {
    const key = `${d}|${n.text}`;
    let lines = wrapCache.get(key);
    if (!lines) { lines = wrap(n.text || " ", d); wrapCache.set(key, lines); if (wrapCache.size > 3000) wrapCache.clear(); }
    const font = fontFor(d);
    const tw = Math.max(...lines.map(l => textWidth(l, font)), d === 0 ? 80 : 40);
    const padX = d === 0 ? 22 : 14;
    const extra = (n.cardId ? 22 : 0) + (n.note ? 18 : 0);
    return { w: Math.ceil(tw + padX * 2 + extra), h: lines.length * lineH(d) + (d === 0 ? 24 : 16), lines };
  }

  function openEditor(id) {
    const m = mapsOf().find(x => x.id === id);
    if (!m) return;
    S.mode = "editor";
    S.mapId = id;
    S.sel = m.root.id;
    S.hist = [];
    S.fut = [];
    S.fitPending = true;
    if (S.host && document.getElementById("view-pro-mindmap")?.classList.contains("active")) renderEditor();
    else if (C().switchProView) C().switchProView("pro-mindmap");
    else renderEditor();
  }
  function backToList() {
    if (S.saveTimer) persist(null);
    S.mode = "list";
    S.mapId = "";
    renderList();
  }

  function renderEditor() {
    const m = curMap();
    if (!m) return renderList();
    const ro = isViewer();
    S.host.innerHTML = `<div class="mm-editor${ro ? " is-ro" : ""}">
      <div class="mm-toolbar">
        <button type="button" class="icon-btn" data-act="back" title="${esc(T("mm.back", "Voltar aos mapas"))}" aria-label="${esc(T("mm.back", "Voltar aos mapas"))}">${ico("back", 18)}</button>
        <button type="button" class="mm-title-btn" data-act="rename" ${ro ? "disabled" : ""} title="${esc(T("mm.rename", "Renomear mapa"))}"><b data-title>${esc(m.title || m.root.text)}</b></button>
        <span class="mm-tb-spacer"></span>
        ${ro ? "" : `<button type="button" class="icon-btn" data-act="undo" title="${esc(T("mm.undo", "Desfazer"))} (Ctrl+Z)" aria-label="${esc(T("mm.undo", "Desfazer"))}">${ico("undo", 17)}</button>
        <button type="button" class="icon-btn" data-act="redo" title="${esc(T("mm.redo", "Refazer"))} (Ctrl+Y)" aria-label="${esc(T("mm.redo", "Refazer"))}">${ico("redo", 17)}</button>`}
        <button type="button" class="icon-btn" data-act="zoomOut" aria-label="${esc(T("mm.zoomOut", "Diminuir zoom"))}" title="${esc(T("mm.zoomOut", "Diminuir zoom"))}">${ico("zoomOut", 17)}</button>
        <button type="button" class="icon-btn" data-act="fit" aria-label="${esc(T("mm.fit", "Ajustar à tela"))}" title="${esc(T("mm.fit", "Ajustar à tela"))}">${ico("fit", 17)}</button>
        <button type="button" class="icon-btn" data-act="zoomIn" aria-label="${esc(T("mm.zoomIn", "Aumentar zoom"))}" title="${esc(T("mm.zoomIn", "Aumentar zoom"))}">${ico("zoomIn", 17)}</button>
        <button type="button" class="icon-btn${S.oneSide ? " on" : ""}" data-act="side" aria-label="${esc(T("mm.oneSide", "Ramos só à direita"))}" title="${esc(T("mm.oneSide", "Ramos só à direita"))}">${ico("layout", 17)}</button>
        <button type="button" class="btn ghost small" data-act="export">${ico("download", 15)} <span>${esc(T("mm.export", "Baixar"))}</span></button>
      </div>
      <div class="mm-stage" tabindex="0" aria-label="${esc(T("mm.canvasLabel", "Mapa mental. Use Tab para criar um ramo filho, Enter para um ramo irmão e F2 para editar."))}">
        <svg class="mm-svg" xmlns="http://www.w3.org/2000/svg"><g class="mm-world"><g class="mm-edges"></g><g class="mm-nodes"></g></g></svg>
      </div>
      <div class="mm-nodebar" data-nodebar hidden></div>
      <p class="mm-hint muted small">${esc(ro ? T("mm.roHint", "Somente leitura. Clique no ícone de link de um bloco para abrir o cartão.") : T("mm.hint", "Duplo clique edita · Tab cria filho · Enter cria irmão · arraste para mover ou soltar sobre outro bloco"))}</p>
    </div>`;
    const ed = S.host.querySelector(".mm-editor");
    ed.querySelectorAll("[data-act]").forEach(b => { b.onclick = () => toolbarAction(b.dataset.act); });
    bindStage(ed.querySelector(".mm-stage"));
    draw();
  }
  async function toolbarAction(a) {
    const m = curMap();
    if (!m) return;
    if (a === "back") return backToList();
    if (a === "undo") return undo();
    if (a === "redo") return redo();
    if (a === "zoomIn") return zoomBy(1.2);
    if (a === "zoomOut") return zoomBy(1 / 1.2);
    if (a === "fit") return fit();
    if (a === "side") { S.oneSide = !S.oneSide; S.host.querySelector('[data-act="side"]')?.classList.toggle("on", S.oneSide); draw(); fit(); return; }
    if (a === "export") return openExportDialog();
    if (a === "rename") {
      const v = await promptText(T("mm.rename", "Renomear mapa"), T("mm.name", "Nome do mapa"), m.title || "");
      if (v == null || !v.trim()) return;
      m.title = v.trim().slice(0, 200);
      m.updatedAt = new Date().toISOString();
      persist(null);
      const el = S.host.querySelector("[data-title]");
      if (el) el.textContent = m.title;
    }
  }

  /* ---------- desenho ---------- */
  function draw() {
    const m = curMap();
    const svg = S.host?.querySelector(".mm-svg");
    if (!m || !svg) return;
    const boxes = new Map();
    S.lay = K().layout(m.root, (n, d) => { const b = nodeBox(n, d); boxes.set(n.id, b); return { w: b.w, h: b.h }; }, { oneSide: S.oneSide });
    const edges = [], nodes = [];
    const doneOf = n => {
      if (!n.subtaskId || !n.cardId) return null;
      const c = findCard(n.cardId);
      const st = c && (c.subtasks || []).find(s => String(s.id) === String(n.subtaskId));
      return st ? Boolean(st.done) : null;
    };
    S.lay.nodes.forEach(p => {
      const n = p.node;
      const col = K().branchColor(m.root, n.id);
      (n.collapsed ? [] : n.children).forEach(c => {
        const q = S.lay.nodes.get(c.id);
        if (!q) return;
        const x1 = p.x + q.side * p.w / 2, x2 = q.x - q.side * q.w / 2, mx = x1 + (x2 - x1) * 0.5;
        const ccol = K().branchColor(m.root, c.id);
        edges.push(`<path d="M${x1} ${p.y}C${mx} ${p.y} ${mx} ${q.y} ${x2} ${q.y}" stroke="${ccol}" stroke-width="${q.depth <= 1 ? 3.2 : q.depth === 2 ? 2.2 : 1.6}" fill="none" stroke-linecap="round"/>`);
      });
      const b = boxes.get(n.id);
      const x = p.x - p.w / 2, y = p.y - p.h / 2;
      const d = p.depth;
      const sel = n.id === S.sel;
      const done = doneOf(n);
      const fill = d === 0 ? col : d === 1 ? `color-mix(in srgb, ${col} 16%, var(--bg2))` : "var(--bg2)";
      const tcol = d === 0 ? "#FFFFFF" : "var(--text-strong)";
      const padX = d === 0 ? 22 : 14;
      const tx = x + padX;
      const ty = y + (d === 0 ? 12 : 8) + lineH(d) * 0.78;
      const text = b.lines.map((l, i) => `<tspan x="${tx}" y="${ty + i * lineH(d)}">${esc(l)}</tspan>`).join("");
      let badgeX = x + p.w - 10;
      let badges = "";
      if (n.cardId) {
        badges += `<g class="mm-badge mm-link" data-card="${esc(n.cardId)}" transform="translate(${badgeX - 14} ${p.y - 8})"><rect x="-3" y="-3" width="22" height="22" rx="6" fill="transparent"/><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${d === 0 ? "#fff" : col}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${IP.link}</svg><title>${esc(T("mm.openCard", "Abrir cartão"))}</title></g>`;
        badgeX -= 22;
      }
      if (n.note) {
        badges += `<g class="mm-badge" transform="translate(${badgeX - 13} ${p.y - 7})"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" style="stroke:${d === 0 ? "#fff" : "var(--muted)"}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${IP.note}</svg><title>${esc(n.note.slice(0, 300))}</title></g>`;
      }
      const toggle = n.children.length && d > 0
        ? `<g class="mm-toggle" data-toggle="${esc(n.id)}" transform="translate(${p.side > 0 ? x + p.w + 9 : x - 9} ${p.y})"><circle r="9" style="fill:var(--bg2)" stroke="${col}" stroke-width="1.6"/><text text-anchor="middle" y="4" font-size="10" font-weight="700" fill="${col}">${n.collapsed ? n.children.length : "−"}</text></g>`
        : "";
      nodes.push(`<g class="mm-node${sel ? " sel" : ""}${done ? " done" : ""}" data-id="${esc(n.id)}" data-depth="${d}">
        <rect x="${x}" y="${y}" width="${p.w}" height="${p.h}" rx="${d === 0 ? 16 : 10}" style="fill:${fill}" stroke="${col}" stroke-width="${sel ? 3 : d === 0 ? 0 : 1.6}" ${sel ? 'class="mm-sel-ring"' : ""}/>
        ${d >= 2 ? `<rect x="${x}" y="${y + 6}" width="3.5" height="${p.h - 12}" rx="1.75" fill="${col}"/>` : ""}
        <text font-family="${FONT}" font-size="${d === 0 ? 17 : d === 1 ? 14.5 : 13.5}" font-weight="${d === 0 ? 700 : d === 1 ? 600 : 500}" style="fill:${tcol}"${done ? ' text-decoration="line-through" opacity=".6"' : ""}>${text}</text>
        ${badges}${toggle}</g>`);
    });
    svg.querySelector(".mm-edges").innerHTML = edges.join("");
    svg.querySelector(".mm-nodes").innerHTML = nodes.join("");
    if (S.fitPending) { S.fitPending = false; fit(); } else applyTransform();
    renderNodeBar();
  }
  function applyTransform() {
    const g = S.host?.querySelector(".mm-world");
    if (g) g.setAttribute("transform", `translate(${S.panX} ${S.panY}) scale(${S.zoom})`);
  }
  function fit() {
    const stage = S.host?.querySelector(".mm-stage");
    if (!stage || !S.lay) return;
    const r = stage.getBoundingClientRect();
    const b = S.lay.bounds;
    const pad = 40;
    const z = Math.max(0.25, Math.min(1.4, Math.min((r.width - pad * 2) / Math.max(1, b.w), (r.height - pad * 2) / Math.max(1, b.h))));
    S.zoom = z;
    S.panX = r.width / 2 - (b.minX + b.w / 2) * z;
    S.panY = r.height / 2 - (b.minY + b.h / 2) * z;
    applyTransform();
  }
  function zoomBy(f, cx, cy) {
    const stage = S.host?.querySelector(".mm-stage");
    if (!stage) return;
    const r = stage.getBoundingClientRect();
    const px = cx == null ? r.width / 2 : cx, py = cy == null ? r.height / 2 : cy;
    const nz = Math.max(0.2, Math.min(3, S.zoom * f));
    S.panX = px - (px - S.panX) * (nz / S.zoom);
    S.panY = py - (py - S.panY) * (nz / S.zoom);
    S.zoom = nz;
    applyTransform();
  }
  /** Garante que o nó selecionado fique visível. */
  function reveal(id) {
    const stage = S.host?.querySelector(".mm-stage");
    const p = S.lay?.nodes.get(id);
    if (!stage || !p) return;
    const r = stage.getBoundingClientRect();
    const sx = p.x * S.zoom + S.panX, sy = p.y * S.zoom + S.panY;
    const m = 60;
    if (sx < m) S.panX += m - sx; else if (sx > r.width - m) S.panX -= sx - (r.width - m);
    if (sy < m) S.panY += m - sy; else if (sy > r.height - m) S.panY -= sy - (r.height - m);
    applyTransform();
  }

  /* ---------- barra de ações do bloco ---------- */
  function renderNodeBar() {
    const bar = S.host?.querySelector("[data-nodebar]");
    const m = curMap();
    if (!bar || !m) return;
    const hit = S.sel ? K().findNode(m.root, S.sel) : null;
    if (!hit) { bar.hidden = true; return; }
    const n = hit.node;
    const ro = isViewer();
    const b = (act, icon, label, extra = "") => `<button type="button" class="mm-nb-btn${extra}" data-nb="${act}" title="${esc(label)}" aria-label="${esc(label)}">${ico(icon, 17)}<span>${esc(label)}</span></button>`;
    bar.innerHTML = ro
      ? (n.cardId ? b("openCard", "open", T("mm.openCard", "Abrir cartão")) : `<span class="muted small">${esc(n.text)}</span>`)
      : [
        b("child", "child", T("mm.nb.child", "Filho")),
        hit.parent ? b("sibling", "sibling", T("mm.nb.sibling", "Irmão")) : "",
        b("edit", "edit", T("mm.nb.edit", "Editar")),
        b("color", "palette", T("mm.nb.color", "Cor")),
        b("note", "note", T("mm.nb.note", "Nota"), n.note ? " on" : ""),
        n.cardId ? b("openCard", "open", T("mm.openCard", "Abrir cartão")) : b("link", "link", T("mm.nb.link", "Vincular cartão")),
        n.children.length && hit.parent ? b("fold", n.collapsed ? "unfold" : "fold", n.collapsed ? T("mm.nb.expand", "Expandir") : T("mm.nb.collapse", "Recolher")) : "",
        n.children.length ? b("toCards", "cards", T("mm.nb.toCards", "Ramos → cartões")) : "",
        n.children.length ? b("toChecklist", "check", T("mm.nb.toChecklist", "Ramos → checklist")) : "",
        hit.parent ? b("delete", "trash", T("mm.nb.delete", "Excluir"), " danger") : ""
      ].join("");
    bar.hidden = false;
    bar.querySelectorAll("[data-nb]").forEach(el => { el.onclick = () => nodeAction(el.dataset.nb, el); });
  }
  async function nodeAction(act, anchor) {
    const m = curMap();
    const hit = m && S.sel ? K().findNode(m.root, S.sel) : null;
    if (!hit) return;
    const n = hit.node;
    switch (act) {
      case "child": {
        let created = null;
        commit(mm => { created = K().addChild(mm.root, n.id, T("mm.newIdea", "Nova ideia")); return Boolean(created); });
        if (created) { S.sel = created.id; draw(); reveal(created.id); startEdit(created.id, true); }
        else if (K().countNodes(m.root) >= K().MAX_NODES) toast(T("mm.tooMany", "Limite de blocos deste mapa atingido."));
        break;
      }
      case "sibling": {
        let created = null;
        commit(mm => { created = K().addSibling(mm.root, n.id, T("mm.newIdea", "Nova ideia")); return Boolean(created); });
        if (created) { S.sel = created.id; draw(); reveal(created.id); startEdit(created.id, true); }
        break;
      }
      case "edit": startEdit(n.id); break;
      case "delete": {
        const many = K().countNodes(n) - 1;
        if (many > 0 && !(await confirmDialog(T("mm.confirmDeleteNode", "Excluir \"{name}\" e os {n} bloco(s) dentro dele?", { name: n.text, n: many }), T("mm.delete", "Excluir"), true))) return;
        let parent = null;
        commit(mm => { parent = K().removeNode(mm.root, n.id); return Boolean(parent); });
        if (parent) { S.sel = parent.id; draw(); }
        break;
      }
      case "fold": commit(() => { n.collapsed = !n.collapsed; }); break;
      case "note": {
        const v = await promptText(T("mm.nb.note", "Nota"), n.text, n.note || "", true);
        if (v == null) return;
        commit(() => { n.note = v.slice(0, 4000); });
        break;
      }
      case "color": openColorPop(anchor, n); break;
      case "link": {
        const id = await pickCards({ title: T("mm.nb.link", "Vincular cartão") });
        if (!id) return;
        commit(() => { n.cardId = String(id); n.subtaskId = ""; });
        break;
      }
      case "openCard": openLinkedCard(n.cardId); break;
      case "toCards": return branchToCards(n);
      case "toChecklist": return branchToChecklist(n);
    }
  }
  function openLinkedCard(cardId) {
    if (!findCard(cardId)) return toast(T("mm.cardMissing", "Cartão não encontrado neste projeto."));
    if (S.saveTimer) persist(null);
    C().openCard?.(cardId);
  }
  function openColorPop(anchor, n) {
    document.querySelector(".mm-color-pop")?.remove();
    const pop = document.createElement("div");
    pop.className = "mm-color-pop";
    pop.innerHTML = `${K().PALETTE.map(c => `<button type="button" style="--c:${c}" data-c="${c}" aria-label="${c}"></button>`).join("")}<button type="button" class="mm-c-auto" data-c="" title="${esc(T("mm.autoColor", "Cor automática"))}">A</button>`;
    document.body.appendChild(pop);
    const r = anchor.getBoundingClientRect();
    pop.style.left = `${Math.max(8, Math.min(root.innerWidth - 230, r.left))}px`;
    pop.style.top = `${Math.max(8, r.top - 58)}px`;
    const close = () => { pop.remove(); document.removeEventListener("pointerdown", outside, true); };
    const outside = e => { if (!pop.contains(e.target)) close(); };
    setTimeout(() => document.addEventListener("pointerdown", outside, true), 0);
    pop.querySelectorAll("[data-c]").forEach(b => { b.onclick = () => { commit(() => { n.color = b.dataset.c; }); close(); }; });
  }

  /* ---------- ramos -> cartões / checklist ---------- */
  async function branchToCards(n) {
    const cols = columns();
    const free = n.children.filter(c => !c.cardId);
    if (!free.length) return toast(T("mm.allLinked", "Todos os ramos deste bloco já viraram cartões."));
    const dlg = openDialog({
      title: T("mm.nb.toCards", "Ramos → cartões"), icon: "cards",
      body: `<p class="mm-dlg-text">${esc(T("mm.toCardsText", "Cada um dos {n} ramos de \"{name}\" vira um cartão. Os sub-ramos viram itens do checklist e as notas vão para as observações.", { n: free.length, name: n.text }))}</p>
        ${cols.length ? `<label class="mm-field"><span>${esc(T("mm.toList", "Criar na lista"))}</span><select data-col>${cols.map(c => `<option value="${esc(c.id)}">${esc(c.title || "")}</option>`).join("")}</select></label>` : ""}
        <label class="mm-field"><span>${esc(T("mm.startDate", "Data de início"))}</span><input type="date" data-start value="${new Date().toISOString().slice(0, 10)}"></label>`,
      footer: `<button type="button" class="btn ghost" data-dlg-close>${esc(T("mm.cancel", "Cancelar"))}</button><button type="button" class="btn primary" data-ok>${ico("cards", 15)} ${esc(T("mm.createCards", "Criar {n} cartão(ões)", { n: free.length }))}</button>`
    });
    dlg.querySelector("[data-ok]").onclick = () => {
      const columnId = dlg.querySelector("[data-col]")?.value || (cols[0] && cols[0].id) || "";
      const start = dlg.querySelector("[data-start]").value || new Date().toISOString().slice(0, 10);
      const data = dataOf();
      if (!Array.isArray(data.activities)) data.activities = [];
      const base = {
        type: "Tarefa", columnId, start, end: start, priority: "Média", progress: 0, completed: false, client: "",
        assignee: "", assigneesList: [], location: "", coverColor: "", labels: [], tags: [], finDirection: "none",
        amount: 0, actualAmount: 0, finStatus: "Previsto", attachments: [], deps: [], createdAt: new Date().toISOString(), mindmapId: S.mapId
      };
      const res = K().branchToCards(n, uidFn, base);
      let order = data.activities.filter(a => a && a.columnId === columnId).length;
      res.cards.forEach(c => { c.order = order++; data.activities.push(c); });
      dlg.close();
      commit(() => { res.links.forEach(l => { const h = K().findNode(n, l.nodeId); if (h) h.node.cardId = l.cardId; }); }, { saveNow: true, msg: T("mm.cardsCreated", "{n} cartão(ões) criado(s) no quadro", { n: res.cards.length }) });
      C().markAllDirty?.();
    };
  }
  async function branchToChecklist(n) {
    const m = curMap();
    const def = K().nearestCardId(m.root, n.id);
    let cardId = def && findCard(def) ? def : "";
    if (!cardId) {
      cardId = await pickCards({ title: T("mm.pickTargetCard", "Adicionar ao checklist de qual cartão?") });
      if (!cardId) return;
    } else {
      const card = findCard(cardId);
      const ok = await confirmDialog(T("mm.toChecklistText", "Adicionar os {n} ramos de \"{name}\" ao checklist do cartão \"{card}\"? Itens repetidos são ignorados.", { n: n.children.length, name: n.text, card: card?.name || "" }), T("mm.add", "Adicionar"));
      if (!ok) return;
    }
    const card = findCard(cardId);
    if (!card) return;
    if (!Array.isArray(card.subtasks)) card.subtasks = [];
    const res = K().branchToSubtasks(n, card.subtasks, uidFn);
    if (!res.subtasks.length) return toast(T("mm.nothingNew", "Esses itens já estão no checklist do cartão."));
    card.subtasks.push(...res.subtasks);
    commit(() => {
      res.links.forEach(l => { const h = K().findNode(n, l.nodeId); if (h) { h.node.cardId = String(card.id); h.node.subtaskId = l.subtaskId; } });
    }, { saveNow: true, force: true, msg: T("mm.itemsAdded", "{n} item(ns) adicionado(s) ao checklist de \"{card}\"", { n: res.subtasks.length, card: card.name || "" }) });
  }

  /* ---------- edição inline ---------- */
  function startEdit(id, isNew) {
    if (isViewer()) return;
    const m = curMap();
    const stage = S.host?.querySelector(".mm-stage");
    const g = stage?.querySelector(`.mm-node[data-id="${CSS.escape(id)}"]`);
    const hit = m && K().findNode(m.root, id);
    if (!g || !hit) return;
    finishEdit(false);
    const gr = g.querySelector("rect").getBoundingClientRect();
    const sr = stage.getBoundingClientRect();
    const ta = document.createElement("textarea");
    ta.className = "mm-inline-edit";
    ta.value = hit.node.text;
    ta.maxLength = 240;
    ta.setAttribute("aria-label", T("mm.nb.edit", "Editar"));
    ta.style.left = `${gr.left - sr.left}px`;
    ta.style.top = `${gr.top - sr.top}px`;
    ta.style.width = `${Math.max(160, gr.width)}px`;
    ta.style.minHeight = `${Math.max(34, gr.height)}px`;
    ta.style.fontSize = `${Math.max(13, Math.min(20, (hit.depth === 0 ? 17 : 14) * S.zoom))}px`;
    stage.appendChild(ta);
    S.editing = { id, ta, isNew };
    ta.focus();
    ta.select();
    ta.onkeydown = e => {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); finishEdit(true); stage.focus({ preventScroll: true }); }
      else if (e.key === "Escape") { e.preventDefault(); finishEdit(false, true); stage.focus({ preventScroll: true }); }
      else if (e.key === "Tab") { e.preventDefault(); finishEdit(true); nodeAction("child"); }
      e.stopPropagation();
    };
    ta.onblur = () => setTimeout(() => { if (S.editing && S.editing.ta === ta) finishEdit(true); }, 60);
  }
  function finishEdit(save, cancelled) {
    const ed = S.editing;
    if (!ed) return;
    S.editing = null;
    const v = ed.ta.value.replace(/\s+/g, " ").trim();
    ed.ta.remove();
    const m = curMap();
    const hit = m && K().findNode(m.root, ed.id);
    if (!hit) return;
    if (save && v && v !== hit.node.text) {
      commit(() => { hit.node.text = v; if (!hit.parent && (!m.title || m.title === hit.node.text)) m.title = v; });
      if (!hit.parent) { const el = S.host?.querySelector("[data-title]"); if (el) el.textContent = m.title; }
    } else if (cancelled && ed.isNew && hit.parent && !hit.node.children.length) {
      undo();
    }
  }

  /* ---------- interação no palco ---------- */
  function bindStage(stage) {
    const pts = new Map();
    let drag = null, pinch = null, lastTap = { id: "", t: 0 };
    const local = e => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const toWorld = p => ({ x: (p.x - S.panX) / S.zoom, y: (p.y - S.panY) / S.zoom });
    const nodeAt = w => {
      let hit = null;
      S.lay?.nodes.forEach(p => { if (Math.abs(w.x - p.x) <= p.w / 2 && Math.abs(w.y - p.y) <= p.h / 2) hit = p; });
      return hit;
    };
    stage.addEventListener("pointerdown", e => {
      if (e.target.closest(".mm-inline-edit")) return;
      stage.focus({ preventScroll: true });
      try { stage.setPointerCapture?.(e.pointerId); } catch {}
      pts.set(e.pointerId, local(e));
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: S.zoom, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, px: S.panX, py: S.panY };
        drag = null;
        return;
      }
      const badge = e.target.closest(".mm-link");
      if (badge) { drag = { kind: "badge", card: badge.dataset.card, start: local(e) }; return; }
      const tog = e.target.closest("[data-toggle]");
      if (tog) { drag = { kind: "toggle", id: tog.dataset.toggle, start: local(e) }; return; }
      const g = e.target.closest(".mm-node");
      if (g) {
        const id = g.dataset.id;
        const now = Date.now();
        const dbl = lastTap.id === id && now - lastTap.t < 380;
        lastTap = { id, t: now };
        if (S.sel !== id) { S.sel = id; draw(); }
        if (dbl) { drag = null; startEdit(id); return; }
        const m = curMap();
        const hit = K().findNode(m.root, id);
        if (!hit?.depth) { drag = { kind: "pan", start: local(e), px: S.panX, py: S.panY, moved: true }; return; }
        drag = { kind: "node", id, start: local(e), moved: false, depth: hit?.depth || 0, ox: hit?.node.dx || 0, oy: hit?.node.dy || 0, before: snapshot() };
      } else {
        drag = { kind: "pan", start: local(e), px: S.panX, py: S.panY, moved: false };
      }
    });
    stage.addEventListener("pointermove", e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, local(e));
      if (pinch && pts.size >= 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const nz = Math.max(0.2, Math.min(3, pinch.z * d / Math.max(1, pinch.d)));
        S.panX = pinch.cx - (pinch.cx - pinch.px) * (nz / pinch.z);
        S.panY = pinch.cy - (pinch.cy - pinch.py) * (nz / pinch.z);
        S.zoom = nz;
        applyTransform();
        return;
      }
      if (!drag) return;
      const p = local(e);
      const dx = p.x - drag.start.x, dy = p.y - drag.start.y;
      if (Math.hypot(dx, dy) > 4) drag.moved = true;
      if (drag.kind === "pan") { S.panX = drag.px + dx; S.panY = drag.py + dy; applyTransform(); }
      else if (drag.kind === "node" && drag.moved && drag.depth > 0 && !isViewer()) {
        const hit = K().findNode(curMap().root, drag.id);
        if (!hit) return;
        hit.node.dx = Math.round(drag.ox + dx / S.zoom);
        hit.node.dy = Math.round(drag.oy + dy / S.zoom);
        draw();
        const target = nodeAt(toWorld(p));
        stage.querySelectorAll(".mm-node.drop").forEach(x => x.classList.remove("drop"));
        if (target && target.node.id !== drag.id && !K().findNode(hit.node, target.node.id)) {
          stage.querySelector(`.mm-node[data-id="${CSS.escape(target.node.id)}"]`)?.classList.add("drop");
          drag.target = target.node.id;
        } else drag.target = "";
      }
    });
    const end = e => {
      pts.delete(e.pointerId);
      if (pinch) { if (pts.size < 2) pinch = null; return; }
      const dr = drag;
      drag = null;
      if (!dr) return;
      if (dr.kind === "badge" && Math.hypot(local(e).x - dr.start.x, local(e).y - dr.start.y) < 6) return openLinkedCard(dr.card);
      if (dr.kind === "toggle") { const m = curMap(); const h = K().findNode(m.root, dr.id); if (h) commit(() => { h.node.collapsed = !h.node.collapsed; }); return; }
      if (dr.kind === "pan" && !dr.moved && S.sel) { S.sel = ""; draw(); return; }
      if (dr.kind === "node" && dr.moved && dr.depth > 0 && !isViewer()) {
        const m = curMap();
        const hit = K().findNode(m.root, dr.id);
        if (!hit) return;
        const fdx = hit.node.dx, fdy = hit.node.dy;
        // restaura o estado anterior e grava a mudança como 1 passo do histórico
        m.root = JSON.parse(dr.before);
        if (dr.target) commit(mm => K().moveNode(mm.root, dr.id, dr.target));
        else commit(mm => { const h = K().findNode(mm.root, dr.id); if (!h) return false; h.node.dx = fdx; h.node.dy = fdy; });
      }
    };
    stage.addEventListener("pointerup", end);
    stage.addEventListener("pointercancel", end);
    stage.addEventListener("wheel", e => {
      e.preventDefault();
      const p = local(e);
      if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > Math.abs(e.deltaX) * 2 && !e.shiftKey) zoomBy(Math.exp(-e.deltaY * 0.0015), p.x, p.y);
      else { S.panX -= e.deltaX; S.panY -= e.deltaY; applyTransform(); }
    }, { passive: false });
    stage.addEventListener("keydown", e => {
      if (S.editing || e.target.closest(".mm-inline-edit")) return;
      const m = curMap();
      if (!m) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); return e.shiftKey ? redo() : undo(); }
      if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); return redo(); }
      if (!S.sel) { if (e.key.startsWith("Arrow")) { S.sel = m.root.id; draw(); } return; }
      const hit = K().findNode(m.root, S.sel);
      if (!hit) return;
      const p = S.lay?.nodes.get(hit.node.id);
      const go = id => { if (id) { e.preventDefault(); S.sel = id; draw(); reveal(id); } };
      switch (e.key) {
        case "Tab": e.preventDefault(); return nodeAction("child");
        case "Enter": e.preventDefault(); return nodeAction(hit.parent ? "sibling" : "child");
        case "F2": e.preventDefault(); return startEdit(hit.node.id);
        case "Delete": case "Backspace": if (hit.parent) { e.preventDefault(); nodeAction("delete"); } return;
        case " ": if (hit.node.children.length && hit.parent) { e.preventDefault(); commit(() => { hit.node.collapsed = !hit.node.collapsed; }); } return;
        case "Escape": S.sel = ""; draw(); return;
        case "ArrowUp": case "ArrowDown": {
          if (!hit.parent) return;
          const arr = hit.parent.children;
          const i = arr.indexOf(hit.node) + (e.key === "ArrowUp" ? -1 : 1);
          return go(arr[i]?.id);
        }
        case "ArrowLeft": case "ArrowRight": {
          const dir = e.key === "ArrowRight" ? 1 : -1;
          if (!hit.parent) {
            const kid = m.root.children.find(c => S.lay.nodes.get(c.id)?.side === dir);
            return go(kid?.id);
          }
          if (p && p.side === dir) return go(!hit.node.collapsed ? hit.node.children[0]?.id : "");
          return go(hit.parent.id);
        }
      }
    });
    if (!S.resizeBound) {
      S.resizeBound = true;
      let t = 0;
      root.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => { if (S.mode === "editor" && S.host?.querySelector(".mm-stage")) applyTransform(); }, 150); }, { passive: true });
    }
  }

  /* ---------- exportação ---------- */
  function buildSheet(m) {
    const boxes = new Map();
    const lay = K().layout(m.root, (n, d) => { const b = nodeBox(n, d); boxes.set(n.id, b); return { w: b.w, h: b.h }; }, { oneSide: S.oneSide });
    const pad = 40;
    const b = lay.bounds;
    const W = Math.ceil(b.w + pad * 2), H = Math.ceil(b.h + pad * 2 + 30);
    const ox = pad - b.minX, oy = pad + 30 - b.minY;
    let out = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="#FFFFFF"/>`;
    out += `<text x="${pad}" y="28" font-family="${FONT}" font-size="14" font-weight="600" fill="#475569">${esc(m.title || "")}</text><g transform="translate(${ox} ${oy})">`;
    lay.nodes.forEach(p => {
      (p.node.collapsed ? [] : p.node.children).forEach(c => {
        const q = lay.nodes.get(c.id);
        if (!q) return;
        const x1 = p.x + q.side * p.w / 2, x2 = q.x - q.side * q.w / 2, mx = (x1 + x2) / 2;
        out += `<path d="M${x1} ${p.y}C${mx} ${p.y} ${mx} ${q.y} ${x2} ${q.y}" stroke="${K().branchColor(m.root, c.id)}" stroke-width="${q.depth <= 1 ? 3.2 : 2}" fill="none" stroke-linecap="round"/>`;
      });
    });
    lay.nodes.forEach(p => {
      const n = p.node, d = p.depth, col = K().branchColor(m.root, n.id), bx = boxes.get(n.id);
      const x = p.x - p.w / 2, y = p.y - p.h / 2;
      const fill = d === 0 ? col : d === 1 ? mix(col, 0.16) : "#FFFFFF";
      out += `<rect x="${x}" y="${y}" width="${p.w}" height="${p.h}" rx="${d === 0 ? 16 : 10}" fill="${fill}" stroke="${col}" stroke-width="${d === 0 ? 0 : 1.6}"/>`;
      if (d >= 2) out += `<rect x="${x}" y="${y + 6}" width="3.5" height="${p.h - 12}" rx="1.75" fill="${col}"/>`;
      const tx = x + (d === 0 ? 22 : 14), ty = y + (d === 0 ? 12 : 8) + lineH(d) * 0.78;
      out += `<text font-family="${FONT}" font-size="${d === 0 ? 17 : d === 1 ? 14.5 : 13.5}" font-weight="${d === 0 ? 700 : d === 1 ? 600 : 500}" fill="${d === 0 ? "#FFFFFF" : "#0F172A"}">${bx.lines.map((l, i) => `<tspan x="${tx}" y="${ty + i * lineH(d)}">${esc(l)}</tspan>`).join("")}</text>`;
    });
    out += "</g></svg>";
    return { svg: out, W, H };
  }
  function mix(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    const f = v => Math.round(v * a + 255 * (1 - a)).toString(16).padStart(2, "0");
    return `#${f(r)}${f(g)}${f(b)}`;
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
  const safeScale = (W, H, want) => Math.max(0.5, Math.min(want, 16000 / W, 16000 / H, Math.sqrt(120e6 / (W * H))));
  function downloadBlob(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }
  const fileBase = m => (String(m.title || "Mapa_mental").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60) || "Mapa_mental");
  /** PDF 1.4 de uma página (paisagem) com a imagem JPEG do mapa ajustada à folha. */
  function buildPdf(canvas, PW, PH, M) {
    const enc = new TextEncoder();
    const chunks = [];
    const offsets = [0];
    let cursor = 0;
    const push = b => { const u = typeof b === "string" ? enc.encode(b) : b; chunks.push(u); cursor += u.length; };
    const dataUrl = canvas.toDataURL("image/jpeg", 0.93);
    const bin = atob(dataUrl.split(",")[1] || "");
    const jpg = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) jpg[i] = bin.charCodeAt(i);
    const fit = Math.min((PW - M * 2) / canvas.width, (PH - M * 2) / canvas.height);
    const w = canvas.width * fit, h = canvas.height * fit, x = (PW - w) / 2, y = (PH - h) / 2;
    const cmd = enc.encode(`q\n${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm\n/Im0 Do\nQ\n`);
    push("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");
    offsets.push(cursor); push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
    offsets.push(cursor); push("2 0 obj\n<< /Type /Pages /Kids [ 3 0 R ] /Count 1 >>\nendobj\n");
    offsets.push(cursor); push(`3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>\nendobj\n`);
    offsets.push(cursor); push(`4 0 obj\n<< /Length ${cmd.length} >>\nstream\n`); push(cmd); push("\nendstream\nendobj\n");
    offsets.push(cursor); push(`5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`); push(jpg); push("\nendstream\nendobj\n");
    const xref = cursor;
    push("xref\n0 6\n0000000000 65535 f \n");
    for (let i = 1; i <= 5; i++) push(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
    push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
    return new Blob(chunks, { type: "application/pdf" });
  }
  function openExportDialog() {
    const m = curMap();
    if (!m) return;
    const dlg = openDialog({
      title: T("mm.export", "Baixar"), icon: "download",
      body: `<div class="mm-create-grid one">
        <button type="button" class="mm-create-opt" data-x="png">${ico("file", 22)}<span><b>${esc(T("mm.x.png", "Imagem PNG"))}</b><small class="muted">${esc(T("mm.x.pngSub", "Alta resolução, fundo branco"))}</small></span></button>
        <button type="button" class="mm-create-opt" data-x="a4">${ico("file", 22)}<span><b>PDF A4</b><small class="muted">${esc(T("mm.x.pdfSub", "Página única, paisagem"))}</small></span></button>
        <button type="button" class="mm-create-opt" data-x="a3">${ico("file", 22)}<span><b>PDF A3</b><small class="muted">${esc(T("mm.x.pdfSub", "Página única, paisagem"))}</small></span></button>
        <button type="button" class="mm-create-opt" data-x="txt">${ico("copy", 22)}<span><b>${esc(T("mm.x.copy", "Copiar como texto"))}</b><small class="muted">${esc(T("mm.x.copySub", "Tópicos indentados para colar em e-mail ou documento"))}</small></span></button>
      </div>`
    });
    dlg.querySelectorAll("[data-x]").forEach(b => {
      b.onclick = async () => {
        const k = b.dataset.x;
        try {
          if (k === "txt") {
            await navigator.clipboard.writeText(K().outline(m.root, 600));
            toast(T("mm.x.copied", "Mapa copiado como texto"));
          } else {
            const sheet = buildSheet(m);
            const cv = await svgToCanvas(sheet.svg, sheet.W, sheet.H, safeScale(sheet.W, sheet.H, k === "png" ? 3 : 2.5));
            if (k === "png") {
              const blob = await new Promise(r => cv.toBlob(r, "image/png"));
              downloadBlob(blob, `${fileBase(m)}.png`);
            } else {
              const [PW, PH] = k === "a3" ? [1190.55, 841.89] : [841.89, 595.28];
              downloadBlob(buildPdf(cv, PW, PH, 24), `${fileBase(m)}_${k.toUpperCase()}.pdf`);
            }
          }
          dlg.close();
        } catch {
          toast(T("mm.x.fail", "Não foi possível gerar o arquivo."));
        }
      };
    });
  }

  /* ---------- entradas externas ---------- */
  /** Botão do cartão: abre o mapa já criado a partir dele ou cria um novo. */
  function openForCard(cardId) {
    const existing = mapsOf().find(m => m && m.source === "card" && m.root && String(m.root.cardId) === String(cardId));
    if (existing) return openEditor(existing.id);
    if (isViewer()) return toast(T("mm.roNoCreate", "Projeto somente para visualização."));
    createFromCard(cardId);
  }
  function createBlank() {
    if (C().switchProView) C().switchProView("pro-mindmap");
    setTimeout(openCreateMenu, 60);
  }
  root.addEventListener?.("myplan:langchange", () => {
    if (S.host && document.getElementById("view-pro-mindmap")?.classList.contains("active")) render();
  });

  root.MyPlanMindmap = { render, openForCard, createBlank, openEditor, mapsCount: () => mapsOf().length };
})(typeof window !== "undefined" ? window : globalThis);
