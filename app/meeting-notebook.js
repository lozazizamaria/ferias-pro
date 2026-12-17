/* ==========================================================================
   Ziza — Caderno de Reunião em tela cheia (v163). Carregado sob demanda.
   Abre por cima de tudo enquanto a reunião é gravada (Agenda, Ata do cartão).
   - quantas páginas na tela você quiser (1, 2, 3, 4 ou todas, rolando);
   - edição completa: letra, tamanho, tinta, papel, folha, negrito, itálico,
     sublinhado, riscado, cor e marca-texto no trecho;
   - cada linha (ou várias selecionadas) vira cartão novo, um cartão com todas
     as linhas, itens de checklist, ações realizadas ou observação de um cartão,
     ou ganha a etiqueta Decisão / Pendência / Pergunta — com desfazer;
   - minimizar mantém a gravação e as anotações: navegue pelo app e volte.
   Quem controla a gravação é a Agenda (agenda.js); o caderno recebe um `ctl`.
   ========================================================================== */
(function (root) {
  "use strict";
  if (!root.document || root.MyPlanNotebook) return;
  const doc = root.document;
  const C = () => root.MyPlanNotebookCore;

  const T = (key, fb, vars) => (root.MyPlanI18n ? root.MyPlanI18n.t(key, vars || null, fb) : String(fb).replace(/\{(\w+)\}/g, (_, k) => (vars && vars[k] != null ? vars[k] : `{${k}}`)));
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const isMobile = () => (root.innerWidth || 1200) < 760;

  const IP = {
    mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/>',
    pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
    play: '<polygon points="6 3 20 12 6 21 6 3"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/>',
    minus: '<path d="M5 12h14"/>',
    clip: '<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    more: '<circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/>',
    card: '<rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/>',
    cardPlus: '<rect x="3" y="4" width="18" height="16" rx="2"/><line x1="12" y1="10" x2="12" y2="16"/><line x1="9" y1="13" x2="15" y2="13"/>',
    check: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    action: '<path d="M20 6 9 17l-5-5"/>',
    note: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    decision: '<path d="M12 2 2 7l10 5 10-5-10-5Z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
    pending: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    question: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
    left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>',
    page: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/>',
    expand: '<path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/>',
    eraser: '<path d="m7 21-4.3-4.3a1 1 0 0 1 0-1.4l10-10a1 1 0 0 1 1.4 0l5.6 5.6a1 1 0 0 1 0 1.4L13 19"/><path d="M22 21H7"/><path d="m5 11 9 9"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    selAll: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="m9 12 2 2 4-4"/>'
  };
  const ico = (n, s = 16) => `<svg class="mp-ico" viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IP[n] || ""}</svg>`;

  /* ---------- aparência do caderno (preferência do aparelho) ---------- */
  const LS = "ziza-notebook-v1";
  const OPT = {
    font: [["hand", "ag.f.hand", "Manuscrita"], ["quick", "ag.f.quick", "Caneta rápida"], ["script", "ag.f.script", "Cursiva elegante"], ["print", "ag.f.print", "Letra de forma"], ["serif", "ag.f.serif", "Clássica serifada"], ["type", "ag.f.type", "Máquina de escrever"]],
    size: [["s", "ag.s.s", "Pequeno"], ["m", "ag.s.m", "Médio"], ["l", "ag.s.l", "Grande"], ["xl", "nb.sizeXl", "Muito grande"]],
    ink: [["blue", "#1f3f99"], ["black", "#1d1d1f"], ["graphite", "#4a4f57"], ["green", "#1d6b4a"], ["purple", "#5b34a8"], ["brown", "#6b4423"], ["red", "#b42318"]],
    paper: [["auto", "ag.p.auto", "Automático (dia/noite)"], ["cream", "ag.p.cream", "Creme clássico"], ["white", "ag.p.white", "Branco"], ["aged", "ag.p.aged", "Envelhecido"], ["kraft", "ag.p.kraft", "Kraft"], ["modern", "ag.p.modern", "Moderno"], ["night", "ag.p.night", "Noturno"]],
    lines: [["ruled", "ag.l.ruled", "Pautado"], ["dotted", "ag.l.dotted", "Pontilhado"], ["grid", "ag.l.grid", "Quadriculado"], ["plain", "ag.l.plain", "Sem linhas"]],
    pages: [["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"], ["all", "nb.pagesAll"]]
  };
  const MARKS = [["#fff59d", "nb.hl.yellow", "Amarelo"], ["#c8f7c5", "nb.hl.green", "Verde"], ["#ffd6e7", "nb.hl.pink", "Rosa"], ["#cfe8ff", "nb.hl.blue", "Azul"]];
  const TEXT_COLORS = ["#1f3f99", "#b42318", "#1d6b4a", "#5b34a8", "#c2410c", "#1d1d1f"];
  function readCfg() {
    let c = {};
    try { c = JSON.parse(localStorage.getItem(LS) || "{}") || {}; } catch {}
    let agLook = {};
    try { agLook = JSON.parse(localStorage.getItem("ziza-agenda-look-v1") || "{}") || {}; } catch {}
    return { font: agLook.font || "hand", size: "m", ink: agLook.ink && agLook.ink !== "project" ? agLook.ink : "blue", paper: agLook.paper || "auto", lines: agLook.lines || "ruled", pages: isMobile() ? "1" : "2", ...c };
  }
  const saveCfg = () => { try { localStorage.setItem(LS, JSON.stringify(N.cfg)); } catch {} };

  function ensureAssets() {
    if (!doc.getElementById("agFonts")) {
      const l = doc.createElement("link");
      l.id = "agFonts"; l.rel = "stylesheet";
      l.href = "https://fonts.googleapis.com/css2?family=Caveat:wght@400;600;700&family=Kalam:wght@400;700&family=Dancing+Script:wght@500;700&family=Courier+Prime:wght@400;700&display=swap";
      doc.head.appendChild(l);
    }
    if (!doc.getElementById("nbCss")) {
      const l = doc.createElement("link");
      l.id = "nbCss"; l.rel = "stylesheet";
      const ver = (doc.querySelector('script[src*="rec-guard.js?v="]')?.getAttribute("src") || "").split("v=")[1] || "1";
      l.href = `notebook.css?v=${ver}`;
      doc.head.appendChild(l);
    }
  }

  /* ---------- estado ---------- */
  const N = { ctl: null, dlg: null, cfg: null, sel: new Set(), anchor: "", first: 0, focusId: "", undo: null, statusTimer: 0, tick: 0, modal: null, selMode: false };
  const lines = () => N.ctl.lines();
  const lineById = id => lines().find(l => l.id === id);
  const idxOf = id => lines().findIndex(l => l.id === id);
  const PER_PAGE = () => (isMobile() ? 18 : 24);

  function ensureTrailing() {
    const L = lines();
    if (!L.length || L[L.length - 1].text || L[L.length - 1].links.length || (L[L.length - 1].media || []).length) L.push(C().makeLine({ t: N.ctl.elapsed() }));
  }
  function changed() { N.ctl.changed(); }

  /* ---------- abrir / minimizar / fechar ---------- */
  function open(ctl) {
    if (!C()) return false;
    N.ctl = ctl;
    N.cfg = N.cfg || readCfg();
    ensureAssets();
    if (!N.dlg) {
      N.dlg = doc.createElement("dialog");
      N.dlg.className = "nb-dlg";
      N.dlg.setAttribute("aria-label", T("nb.title", "Caderno da reunião"));
      N.dlg.addEventListener("dragover", ev => { if (N.ctl?.addFiles && [...(ev.dataTransfer?.types || [])].includes("Files")) { ev.preventDefault(); N.dlg.classList.add("is-drop"); } });
      N.dlg.addEventListener("dragleave", ev => { if (ev.target === N.dlg) N.dlg.classList.remove("is-drop"); });
      N.dlg.addEventListener("drop", ev => { const files = [...(ev.dataTransfer?.files || [])]; N.dlg.classList.remove("is-drop"); if (!files.length || !N.ctl?.addFiles) return; ev.preventDefault(); addMedia(files, targetLineId()); });
      N.dlg.addEventListener("cancel", ev => { ev.preventDefault(); if (N.modal) closeModal(); else if (N.selMode) exitSel(); else minimize(); });
      doc.body.appendChild(N.dlg);
    }
    ensureTrailing();
    render(true);
    if (!N.dlg.open) { try { N.dlg.showModal(); } catch { N.dlg.setAttribute("open", ""); } }
    doc.body.classList.add("nb-open");
    clearInterval(N.tick);
    N.tick = setInterval(tick, 400);
    setTimeout(() => focusLine(N.focusId || lines()[lines().length - 1]?.id, "end"), 60);
    return true;
  }
  function minimize() {
    clearInterval(N.tick);
    closeModal();
    if (doc.fullscreenElement) doc.exitFullscreen?.().catch(() => {});
    if (N.dlg?.open) N.dlg.close();
    doc.body.classList.remove("nb-open");
    N.ctl?.onMinimize?.();
  }
  function close() {
    clearInterval(N.tick);
    closeModal();
    if (doc.fullscreenElement) doc.exitFullscreen?.().catch(() => {});
    if (N.dlg?.open) N.dlg.close();
    doc.body.classList.remove("nb-open");
    N.sel.clear();
  }
  const isOpen = () => Boolean(N.dlg?.open);

  function tick() {
    if (!N.dlg?.open) return;
    const st = N.ctl.state();
    if (st !== "rec" && st !== "paused") { close(); return; }
    const t = N.dlg.querySelector("[data-nb-time]");
    if (t) t.textContent = C().mmss(N.ctl.elapsed());
    const m = N.dlg.querySelector("[data-nb-meter]");
    if (m) m.style.width = `${Math.round(N.ctl.level?.() || 0)}%`;
    const dot = N.dlg.querySelector(".nb-dot");
    if (dot) dot.classList.toggle("on", st === "rec");
  }

  /* ---------- desenho ---------- */
  function paperOf() {
    const p = N.cfg.paper;
    return p === "auto" ? (doc.documentElement.getAttribute("data-theme") === "light" ? "cream" : "night") : p;
  }
  function render(keepFocus) {
    if (!N.dlg) return;
    const active = doc.activeElement?.closest?.(".nb-line")?.dataset.id || "";
    const prevScroll = N.dlg.querySelector(".nb-desk")?.scrollTop || 0;
    if (keepFocus && active) N.focusId = active;
    const L = lines();
    const pages = C().paginate(L, PER_PAGE());
    const shown = N.cfg.pages === "all" ? pages.length : Math.max(1, Math.min(4, Number(N.cfg.pages) || 1));
    if (N.first > pages.length - 1) N.first = Math.max(0, pages.length - shown);
    // segue a página onde está o cursor
    if (N.focusId && N.cfg.pages !== "all") {
      const pi = pages.findIndex(p => p.some(i => L[i].id === N.focusId));
      if (pi >= 0 && (pi < N.first || pi >= N.first + shown)) N.first = Math.max(0, pi - shown + 1);
    }
    const from = N.cfg.pages === "all" ? 0 : N.first;
    const vis = pages.slice(from, from + shown);
    const st = N.ctl.state();
    const sel = N.sel.size;
    const opt = (k, cur) => OPT[k].map(([v, key, fb]) => `<option value="${v}" ${String(cur) === v ? "selected" : ""}>${esc(fb ? T(key, fb) : (k === "pages" && v === "all" ? T("nb.pagesAll", "Todas (rolando)") : key))}</option>`).join("");
    const cls = ["nb-root", `nb-paper-${paperOf()}`, `nb-lines-${N.cfg.lines}`, `nb-font-${N.cfg.font}`, `nb-ink-${N.cfg.ink}`, `nb-size-${N.cfg.size}`, `nb-show-${N.cfg.pages}`, isMobile() ? "is-mobile" : "", sel ? "has-sel" : "", N.selMode ? "is-selmode" : ""].filter(Boolean).join(" ");
    N.dlg.innerHTML = `<div class="${cls}">
  <header class="nb-top">
    <div class="nb-rec"><i class="nb-dot ${st === "rec" ? "on" : ""}"></i><b data-nb-time>${C().mmss(N.ctl.elapsed())}</b><span class="nb-meter"><i data-nb-meter></i></span></div>
    <input class="nb-subject" data-nb-title maxlength="140" value="${esc(N.ctl.title())}" placeholder="${esc(T("nb.subjectPh", "Assunto da reunião"))}" aria-label="${esc(T("ag.r.title", "Assunto"))}">
    <div class="nb-top-acts">
      <button type="button" class="nb-btn" data-nb="${st === "rec" ? "pause" : "resume"}" title="${esc(st === "rec" ? T("ag.r.pause", "Pausar") : T("ag.r.resume", "Continuar"))}">${ico(st === "rec" ? "pause" : "play", 16)}<span>${esc(st === "rec" ? T("ag.r.pause", "Pausar") : T("ag.r.resume", "Continuar"))}</span></button>
      <button type="button" class="nb-btn" data-nb="mark" title="${esc(T("nb.markTip", "Nova linha marcada com o momento da gravação"))}">${ico("flag", 16)}<span>${esc(T("ag.r.mark", "Marcar momento"))}</span></button>
      ${N.ctl.attach ? `<button type="button" class="nb-btn nb-attach" data-nb="attach" title="${esc(T("nb.attachTip", "Anexar imagem, print, PDF ou documento. Também dá para arrastar ou colar (Ctrl+V)."))}">${ico("clip", 16)}<span>${esc(T("ag.r.attachFile", "Anexar arquivo"))}${(N.ctl.files?.() || []).length ? ` (${N.ctl.files().length})` : ""}</span></button>` : ""}
      <button type="button" class="nb-btn nb-ico-only" data-nb="sys-full" title="${esc(T("ag.full", "Tela cheia"))}" aria-label="${esc(T("ag.full", "Tela cheia"))}">${ico("expand", 16)}</button>
      <button type="button" class="nb-btn" data-nb="min" title="${esc(T("nb.minTip", "Minimizar: a gravação e as anotações continuam. Volte pelo botão flutuante."))}">${ico("minus", 16)}<span>${esc(T("ag.r.minimize", "Minimizar"))}</span></button>
      <button type="button" class="nb-btn nb-primary" data-nb="finish">${ico("stop", 15)}<span>${esc(T("ag.r.finish", "Concluir e gerar ata"))}</span></button>
      <button type="button" class="nb-btn nb-ico-only" data-nb="more" aria-label="${esc(T("nb.more", "Mais opções"))}" title="${esc(T("nb.more", "Mais opções"))}">${ico("more", 16)}</button>
    </div>
  </header>
  ${(N.ctl.files?.() || []).length ? `<div class="nb-files" aria-live="polite"><b>${esc(T("nb.filesTitle", "Anexos desta reunião"))}:</b>${N.ctl.files().map((f, i) => `<span class="nb-file">${ico("clip", 13)}${esc(f.name)}<button type="button" data-nb="rmfile" data-i="${i}" aria-label="${esc(T("nb.removeFile", "Remover"))}">${ico("x", 12)}</button></span>`).join("")}</div>` : ""}
  ${N.selMode ? selHead(sel) : ""}
  <div class="nb-fmt" ${N.selMode ? "hidden" : ""} role="toolbar" aria-label="${esc(T("nb.format", "Formatação"))}">
    <label class="nb-f"><span>${esc(T("ag.lk.font", "Letra"))}</span><select data-cfg="font">${opt("font", N.cfg.font)}</select></label>
    <label class="nb-f"><span>${esc(T("ag.lk.size", "Tamanho da letra"))}</span><select data-cfg="size">${opt("size", N.cfg.size)}</select></label>
    <span class="nb-sep"></span>
    <button type="button" class="nb-fb" data-cmd="bold" title="${esc(T("nb.bold", "Negrito"))} (Ctrl+B)" aria-label="${esc(T("nb.bold", "Negrito"))}"><b>B</b></button>
    <button type="button" class="nb-fb" data-cmd="italic" title="${esc(T("nb.italic", "Itálico"))} (Ctrl+I)" aria-label="${esc(T("nb.italic", "Itálico"))}"><i>I</i></button>
    <button type="button" class="nb-fb" data-cmd="underline" title="${esc(T("nb.underline", "Sublinhado"))} (Ctrl+U)" aria-label="${esc(T("nb.underline", "Sublinhado"))}"><u>U</u></button>
    <button type="button" class="nb-fb" data-cmd="strikeThrough" title="${esc(T("nb.strike", "Riscado"))}" aria-label="${esc(T("nb.strike", "Riscado"))}"><s>S</s></button>
    <span class="nb-sep"></span>
    <span class="nb-f nb-colors" title="${esc(T("nb.textColorTip", "Cor do trecho selecionado"))}"><span>${esc(T("nb.textColor", "Cor"))}</span>${TEXT_COLORS.map(c => `<button type="button" class="nb-sw" data-fore="${c}" style="--c:${c}" aria-label="${esc(T("nb.textColor", "Cor"))} ${c}"></button>`).join("")}</span>
    <span class="nb-f nb-colors" title="${esc(T("nb.markTipHl", "Marca-texto no trecho selecionado"))}"><span>${esc(T("nb.highlight", "Marca-texto"))}</span>${MARKS.map(([c, k, fb]) => `<button type="button" class="nb-sw nb-hl" data-hl="${c}" style="--c:${c}" aria-label="${esc(T(k, fb))}"></button>`).join("")}</span>
    <button type="button" class="nb-fb" data-cmd="removeFormat" title="${esc(T("nb.clearFmt", "Limpar formatação"))}" aria-label="${esc(T("nb.clearFmt", "Limpar formatação"))}">${ico("eraser", 15)}</button>
    <span class="nb-sep"></span>
    <span class="nb-f nb-colors" title="${esc(T("ag.lk.ink", "Cor da tinta"))}"><span>${esc(T("nb.ink", "Tinta"))}</span>${OPT.ink.map(([v, c]) => `<button type="button" class="nb-sw nb-ink ${N.cfg.ink === v ? "on" : ""}" data-ink="${v}" style="--c:${c}" aria-pressed="${N.cfg.ink === v}" aria-label="${esc(T("ag.lk.ink", "Cor da tinta"))} ${v}"></button>`).join("")}</span>
    <label class="nb-f"><span>${esc(T("ag.lk.paper", "Papel"))}</span><select data-cfg="paper">${opt("paper", N.cfg.paper)}</select></label>
    <label class="nb-f"><span>${esc(T("ag.lk.lines", "Folha"))}</span><select data-cfg="lines">${opt("lines", N.cfg.lines)}</select></label>
    <label class="nb-f"><span>${esc(T("nb.pages", "Páginas na tela"))}</span><select data-cfg="pages">${opt("pages", N.cfg.pages)}</select></label>
    <button type="button" class="nb-fb nb-fb-wide" data-nb="newpage">${ico("page", 15)}<span>${esc(T("nb.newPage", "Nova página"))}</span></button>
    <button type="button" class="nb-fb nb-fb-wide" data-nb="selall">${ico("selAll", 15)}<span>${esc(T("nb.select", "Selecionar linhas"))}</span></button>
  </div>
  <div class="nb-desk">
    <div class="nb-spread" style="--nb-cols:${N.cfg.pages === "all" ? 1 : shown}">
      ${vis.map((p, k) => pageHtml(p, from + k + 1, pages.length)).join("")}
    </div>
  </div>
  ${N.cfg.pages !== "all" && pages.length > shown ? `<nav class="nb-pager">
      <button type="button" class="nb-btn" data-nb="prev" ${from <= 0 ? "disabled" : ""} aria-label="${esc(T("ag.prev", "Página anterior"))}">${ico("left", 16)}</button>
      <span>${esc(T("nb.pageOf", "Páginas {a}–{b} de {n}", { a: from + 1, b: Math.min(pages.length, from + shown), n: pages.length }))}</span>
      <button type="button" class="nb-btn" data-nb="next" ${from + shown >= pages.length ? "disabled" : ""} aria-label="${esc(T("ag.next", "Próxima página"))}">${ico("right", 16)}</button>
    </nav>` : ""}
  ${N.selMode ? selActs(sel) : ""}
  <div class="nb-status" data-nb-status hidden></div>
  <div class="nb-modal-wrap" data-nb-modal hidden></div>
</div>`;
    bind();
    const desk = N.dlg.querySelector(".nb-desk");
    if (desk) desk.scrollTop = prevScroll;
    if (keepFocus && N.focusId && !N.selMode) {
      const el = N.dlg.querySelector(`.nb-line[data-id="${N.focusId}"] .nb-txt`);
      if (el && doc.activeElement !== el) { el.focus({ preventScroll: true }); placeCaret(el, "end", true); }
    }
  }

  /* modo seleção: cabeçalho com contador em cima + ações embaixo (ao alcance do polegar) */
  function selHead(n) {
    const total = lines().filter(l => l.text || l.links.length).length;
    const all = total > 0 && n >= total;
    return `<div class="nb-selhead" role="toolbar" aria-label="${esc(T("nb.selActions", "Ações nas linhas selecionadas"))}">
    <button type="button" class="nb-btn nb-selx" data-sa="clear" aria-label="${esc(T("nb.selExit", "Sair da seleção"))}" title="${esc(T("nb.selExit", "Sair da seleção"))}">${ico("x", 18)}</button>
    <div class="nb-selinfo" aria-live="polite"><b>${esc(n ? T("nb.selN", "{n} selecionada(s)", { n }) : T("nb.selNone", "Nenhuma linha selecionada"))}</b><small>${esc(T("nb.selHint", "Toque nas linhas para marcar ou desmarcar"))}</small></div>
    <button type="button" class="nb-btn nb-selall" data-sa="all" ${total ? "" : "disabled"}>${ico("selAll", 16)}<span>${esc(all ? T("nb.selClearAll", "Desmarcar todas") : T("nb.selAllBtn", "Marcar todas"))}</span></button>
  </div>`;
  }
  function selActs(n) {
    const dis = n ? "" : "disabled";
    const b = (a, ic, label, cls = "") => `<button type="button" class="nb-sa ${cls}" data-sa="${a}" ${dis}>${ico(ic, 20)}<span>${esc(label)}</span></button>`;
    return `<div class="nb-selacts" role="toolbar" aria-label="${esc(T("nb.selActions", "Ações nas linhas selecionadas"))}">
    ${b("newcard", "cardPlus", T("nb.s.newCard", "Cartão novo"))}
    ${b("check", "check", T("nb.s.check", "Checklist"))}
    ${b("action", "action", T("nb.s.action", "Ação"))}
    ${b("note", "note", T("nb.s.note", "Observação"))}
    ${b("tag:decision", "decision", T("nb.tag.decision", "Decisão"), "nb-sa-x")}
    ${b("tag:pending", "pending", T("nb.tag.pending", "Pendência"), "nb-sa-x")}
    ${b("tag:question", "question", T("nb.tag.question", "Pergunta"), "nb-sa-x")}
    ${b("copy", "copy", T("nb.a.copy", "Copiar"), "nb-sa-x")}
    ${b("delete", "trash", T("nb.s.delete", "Apagar"), "nb-sa-x nb-sa-danger")}
    ${b("more", "more", T("nb.s.more", "Mais"), "nb-sa-more")}
  </div>`;
  }
  function enterSel(id) {
    N.selMode = true;
    const l = id && lineById(id);
    if (l && (l.text || l.links.length)) { N.sel.add(id); N.anchor = id; }
    doc.activeElement?.blur?.(); // fecha o teclado do celular
    render();
  }
  function exitSel() {
    N.selMode = false;
    N.sel.clear();
    render(true);
  }

  const KIND_ICO = { card: "cardPlus", check: "check", action: "action", note: "note" };
  function chip(l, k, i) {
    const label = { card: T("nb.k.card", "Cartão"), check: T("nb.k.check", "Checklist"), action: T("nb.k.action", "Ação"), note: T("nb.k.note", "Observação") }[k.k] || "";
    return `<button type="button" class="nb-chip nb-chip-${k.k}" data-open="${esc(l.id)}:${i}" title="${esc(`${label}: ${k.name || ""}`)}">${ico(KIND_ICO[k.k], 12)}<span>${esc(k.name || label)}</span></button>`;
  }
  /* v190: prévia pequena do arquivo colado na linha (miniatura para imagem, cartão para o resto) */
  const fmtSize = n => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
  function mediaHtml(m) {
    const src = m.kind === "image" ? (N.zoomUrls?.get(m.mid) || m.thumb) : "";
    const x = `<button type="button" class="nb-med-x" data-nb="rmmedia" data-mid="${esc(m.mid)}" aria-label="${esc(T("nb.removeFile", "Remover"))}" title="${esc(T("nb.removeFile", "Remover"))}">${ico("x", 12)}</button>`;
    if (src) return `<figure class="nb-med nb-med-img"><button type="button" class="nb-med-open" data-nb="zoom" data-mid="${esc(m.mid)}" title="${esc(T("nb.zoomTip", "Ver em tamanho maior"))}" aria-label="${esc(T("nb.zoomTip", "Ver em tamanho maior"))}"><img src="${src}" alt="${esc(m.name)}" loading="lazy"></button><figcaption title="${esc(m.name)}">${esc(m.name)}</figcaption>${x}</figure>`;
    return `<span class="nb-med nb-med-file">${ico("file", 14)}<b title="${esc(m.name)}">${esc(m.name)}</b><small>${esc(fmtSize(m.size || 0))}</small>${x}</span>`;
  }
  function openZoom(mid) {
    const m = lines().flatMap(l => l.media || []).find(x => x.mid === mid);
    const src = N.zoomUrls?.get(mid) || m?.thumb;
    if (!m || !src || !N.dlg) return;
    const ov = doc.createElement("div");
    ov.className = "nb-zoom";
    ov.dataset.nb = "zoomclose";
    ov.innerHTML = `<img src="${src}" alt="${esc(m.name)}"><span>${esc(m.name)}</span>`;
    (N.dlg.querySelector(".nb-root") || N.dlg).appendChild(ov);
  }
  function targetLineId() {
    if (N.focusId && lineById(N.focusId)) return N.focusId;
    const L = lines();
    return L.length ? L[L.length - 1].id : "";
  }
  // tira a prévia de todas as linhas e o arquivo da fila (sai junto do cartão)
  function dropMedia(mid) {
    lines().forEach(l => { if ((l.media || []).length) l.media = l.media.filter(m => m.mid !== mid); });
    N.zoomUrls?.delete(mid);
    N.ctl.removeFileByMid?.(mid);
  }
  function thumbOf(file) {
    return new Promise(resolve => {
      const u = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, 220 / Math.max(img.naturalWidth, img.naturalHeight, 1));
        const c = doc.createElement("canvas");
        c.width = Math.max(1, Math.round(img.naturalWidth * k));
        c.height = Math.max(1, Math.round(img.naturalHeight * k));
        let out = "";
        try { c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); out = c.toDataURL("image/jpeg", 0.78); } catch { out = ""; }
        URL.revokeObjectURL(u);
        resolve(out);
      };
      img.onerror = () => { URL.revokeObjectURL(u); resolve(""); };
      img.src = u;
    });
  }
  // colar ou arrastar arquivos: entram na fila do cartão e aparecem como prévia na linha
  async function addMedia(files, lineId) {
    if (!N.ctl?.addFiles) return;
    const list = [...files].filter(Boolean).map((f, i) => (f.name ? f : new File([f], `colado-${Date.now()}-${i + 1}.${(String(f.type).split("/")[1] || "png").replace("jpeg", "jpg")}`, { type: f.type })));
    list.forEach(f => { f.__nbMid = C().uid(); });
    const accepted = N.ctl.addFiles(list) || [];
    const line = lineById(lineId) || lines()[lines().length - 1];
    if (!line || !accepted.length) return;
    for (const f of accepted) {
      const isImg = String(f.type).startsWith("image/");
      if (isImg) { N.zoomUrls = N.zoomUrls || new Map(); N.zoomUrls.set(f.__nbMid, URL.createObjectURL(f)); }
      const thumb = isImg ? await thumbOf(f) : "";
      line.media = (line.media || []).concat([{ mid: f.__nbMid, name: f.name, type: f.type, size: f.size, kind: isImg ? "image" : "file", thumb }]).slice(0, 6);
    }
    changed();
    render(true);
  }

  function pageHtml(idxs, n, total) {
    const L = lines();
    return `<section class="nb-page" aria-label="${esc(T("nb.pageN", "Página {n}", { n }))}">
      <div class="nb-page-n">${n}<small>/${total}</small></div>
      ${idxs.map(i => {
        const l = L[i];
        const todo = /^\[\s?\]/.test(l.text);
        return `<div class="nb-line ${N.sel.has(l.id) ? "is-sel" : ""} ${l.tag ? `nb-tag-${l.tag}` : ""} ${todo ? "is-todo" : ""} ${l.text || l.links.length ? "" : "is-empty"}" data-id="${esc(l.id)}">
          <button type="button" class="nb-hd" data-hd aria-pressed="${N.sel.has(l.id)}" aria-label="${esc(T("nb.selLine", "Selecionar linha"))}"><span class="nb-box"></span><span class="nb-ts">${l.text || l.links.length ? C().mmss(l.t) : ""}</span></button>
          ${l.tag ? `<span class="nb-tagb" title="${esc(T(`nb.tag.${l.tag}`, l.tag))}">${ico(l.tag, 13)}</span>` : ""}
          <div class="nb-txt" contenteditable="${N.selMode ? "false" : "true"}" spellcheck="true" role="textbox" aria-multiline="false" data-ph="${esc(i === L.length - 1 ? T("nb.writePh", "Escreva aqui… Enter para nova linha") : "")}">${l.html}</div>
          ${(l.media || []).length ? `<div class="nb-media">${l.media.map(m => mediaHtml(m)).join("")}</div>` : ""}
          ${l.links.length ? `<span class="nb-chips">${l.links.map((k, j) => chip(l, k, j)).join("")}</span>` : ""}
          <button type="button" class="nb-more" data-menu aria-label="${esc(T("nb.lineMenu", "Ações desta linha"))}">${ico("more", 15)}</button>
        </div>`;
      }).join("")}
    </section>`;
  }

  /* ---------- cursor ---------- */
  function placeCaret(el, where, noScroll) {
    if (!el) return;
    el.focus({ preventScroll: Boolean(noScroll) });
    const r = doc.createRange();
    r.selectNodeContents(el);
    r.collapse(where !== "end" ? true : false);
    const s = root.getSelection();
    s.removeAllRanges();
    s.addRange(r);
  }
  function focusLine(id, where) {
    if (!id || !N.dlg) return;
    N.focusId = id;
    let el = N.dlg.querySelector(`.nb-line[data-id="${id}"] .nb-txt`);
    if (!el) { render(); el = N.dlg.querySelector(`.nb-line[data-id="${id}"] .nb-txt`); }
    if (el) { placeCaret(el, where); el.scrollIntoView?.({ block: "nearest" }); }
  }
  function caretEdge(el) {
    const s = root.getSelection();
    if (!s || !s.rangeCount || !el.contains(s.anchorNode)) return { start: false, end: false, collapsed: false };
    const r = s.getRangeAt(0);
    const before = doc.createRange(); before.selectNodeContents(el); before.setEnd(r.startContainer, r.startOffset);
    const after = doc.createRange(); after.selectNodeContents(el); after.setStart(r.endContainer, r.endOffset);
    return { start: before.toString().length === 0, end: after.toString().length === 0, collapsed: r.collapsed };
  }
  const fragHtml = frag => { const d = doc.createElement("div"); d.appendChild(frag); return d.innerHTML; };

  function saveLineFromDom(el) {
    const row = el.closest(".nb-line");
    const l = row && lineById(row.dataset.id);
    if (!l) return null;
    const html = C().sanitizeLineHtml(el.innerHTML);
    const text = C().htmlToText(html);
    if (text && !l.text && !l.links.length) {
      l.t = N.ctl.elapsed();
      const ts = row.querySelector(".nb-ts");
      if (ts) ts.textContent = C().mmss(l.t);
    }
    l.html = html;
    l.text = text;
    row.classList.toggle("is-todo", /^\[\s?\]/.test(text));
    return l;
  }

  /* ---------- eventos ---------- */
  function bind() {
    const d = N.dlg;
    d.onclick = onClick;
    d.querySelector("[data-nb-title]").oninput = ev => { N.ctl.setTitle(ev.target.value); };
    d.querySelectorAll("[data-cfg]").forEach(s => { s.onchange = () => { N.cfg[s.dataset.cfg] = s.value; saveCfg(); if (s.dataset.cfg === "pages") N.first = Math.max(0, N.first); render(true); }; });
    d.querySelectorAll(".nb-fmt button, .nb-selbar button").forEach(b => b.addEventListener("mousedown", ev => ev.preventDefault())); // não tira o foco do texto
    d.querySelectorAll(".nb-txt").forEach(el => {
      el.addEventListener("input", () => { saveLineFromDom(el); changed(); });
      el.addEventListener("focus", () => { N.focusId = el.closest(".nb-line").dataset.id; });
      el.addEventListener("keydown", ev => onKey(ev, el));
      el.addEventListener("paste", ev => onPaste(ev, el));
    });
  }

  function onKey(ev, el) {
    const row = el.closest(".nb-line");
    const id = row.dataset.id;
    const L = lines();
    const i = idxOf(id);
    if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) {
      ev.preventDefault();
      const s = root.getSelection();
      let tail = "";
      if (s && s.rangeCount && el.contains(s.anchorNode)) {
        const r = s.getRangeAt(0);
        r.deleteContents();
        const rest = doc.createRange(); rest.selectNodeContents(el); rest.setStart(r.endContainer, r.endOffset);
        tail = fragHtml(rest.extractContents());
      }
      saveLineFromDom(el);
      const nl = C().makeLine({ html: tail, t: N.ctl.elapsed() });
      L.splice(i + 1, 0, nl);
      changed();
      N.focusId = nl.id;
      render();
      focusLine(nl.id, "start");
      return;
    }
    const edge = caretEdge(el);
    if (ev.key === "Backspace" && edge.start && edge.collapsed && i > 0) {
      ev.preventDefault();
      saveLineFromDom(el);
      const prev = L[i - 1], cur = L[i];
      prev.html = C().sanitizeLineHtml(`${prev.html}${prev.text && cur.text ? " " : ""}${cur.html}`);
      prev.text = C().htmlToText(prev.html);
      prev.links = prev.links.concat(cur.links);
      prev.media = (prev.media || []).concat(cur.media || []).slice(0, 6);
      if (!prev.tag) prev.tag = cur.tag;
      L.splice(i, 1);
      N.sel.delete(cur.id);
      ensureTrailing();
      changed();
      render();
      focusLine(prev.id, "end");
      return;
    }
    if (ev.key === "Delete" && edge.end && edge.collapsed && i < L.length - 1) {
      ev.preventDefault();
      saveLineFromDom(el);
      const cur = L[i], next = L[i + 1];
      cur.html = C().sanitizeLineHtml(`${cur.html}${cur.text && next.text ? " " : ""}${next.html}`);
      cur.text = C().htmlToText(cur.html);
      cur.links = cur.links.concat(next.links);
      cur.media = (cur.media || []).concat(next.media || []).slice(0, 6);
      L.splice(i + 1, 1);
      changed();
      render();
      focusLine(cur.id, "end");
      return;
    }
    if ((ev.key === "ArrowUp" && edge.start) || (ev.key === "ArrowDown" && edge.end)) {
      const j = ev.key === "ArrowUp" ? i - 1 : i + 1;
      if (L[j]) { ev.preventDefault(); focusLine(L[j].id, ev.key === "ArrowUp" ? "end" : "start"); }
      return;
    }
    if (ev.key === "Escape" && N.sel.size) { ev.preventDefault(); N.sel.clear(); render(true); }
  }

  function onPaste(ev, el) {
    // v189: imagem ou arquivo colado vira anexo da reunião (tratado pela Agenda)
    const pasted = [...(ev.clipboardData?.files || [])];
    if (pasted.length && N.ctl?.addFiles) {
      ev.preventDefault();
      ev.stopPropagation(); // não deixa a Agenda anexar de novo
      addMedia(pasted, el.closest(".nb-line").dataset.id);
      return;
    }
    const text = ev.clipboardData?.getData("text/plain");
    if (text == null) return;
    ev.preventDefault();
    const parts = String(text).replace(/\r/g, "").split("\n");
    doc.execCommand("insertText", false, parts.shift() || "");
    saveLineFromDom(el);
    if (!parts.length) { changed(); return; }
    const L = lines();
    let at = idxOf(el.closest(".nb-line").dataset.id);
    let lastId = "";
    parts.forEach(p => { const nl = C().makeLine({ text: p, t: N.ctl.elapsed() }); L.splice(++at, 0, nl); lastId = nl.id; });
    ensureTrailing();
    changed();
    render();
    focusLine(lastId, "end");
  }

  function onClick(ev) {
    const t = ev.target;
    const nb = t.closest("[data-nb]");
    if (nb) return topAction(nb.dataset.nb, nb);
    const cmd = t.closest("[data-cmd]");
    if (cmd) { doc.execCommand(cmd.dataset.cmd, false, null); afterFormat(); return; }
    const fore = t.closest("[data-fore]");
    if (fore) { doc.execCommand("styleWithCSS", false, true); doc.execCommand("foreColor", false, fore.dataset.fore); afterFormat(); return; }
    const hl = t.closest("[data-hl]");
    if (hl) { doc.execCommand("styleWithCSS", false, true); if (!doc.execCommand("hiliteColor", false, hl.dataset.hl)) doc.execCommand("backColor", false, hl.dataset.hl); afterFormat(); return; }
    const ink = t.closest("[data-ink]");
    if (ink) { N.cfg.ink = ink.dataset.ink; saveCfg(); render(true); return; }
    const sa = t.closest("[data-sa]");
    if (sa) return selAction(sa.dataset.sa, sa);
    if (N.selMode) { // no modo seleção, tocar em qualquer parte da linha marca/desmarca
      const row = t.closest(".nb-line");
      if (row) { ev.preventDefault(); toggleSel(row.dataset.id, ev.shiftKey); }
      return;
    }
    const hd = t.closest("[data-hd]");
    if (hd) return enterSel(hd.closest(".nb-line").dataset.id);
    const menu = t.closest("[data-menu]");
    if (menu) return lineMenu(menu.closest(".nb-line").dataset.id, menu);
    const op = t.closest("[data-open]");
    if (op) { const [lid, k] = op.dataset.open.split(":"); const l = lineById(lid); const link = l?.links[Number(k)]; if (link) { minimize(); N.ctl.openCard(link.cardId, link.tripId); } return; }
    const pg = t.closest(".nb-page");
    if (pg && !t.closest(".nb-line")) { // clique no papel vazio: escreve na última linha
      const last = lines()[lines().length - 1];
      if (last) focusLine(last.id, "end");
    }
  }
  function afterFormat() {
    const el = doc.activeElement?.closest?.(".nb-txt");
    if (el) { saveLineFromDom(el); changed(); }
  }

  function topAction(a, btn) {
    if (a === "pause") { N.ctl.pause(); render(true); }
    else if (a === "resume") { N.ctl.resume(); render(true); }
    else if (a === "attach") { N.ctl.attach?.(N.dlg); }
    else if (a === "rmfile") {
      const f = N.ctl.files?.()[Number(btn?.dataset.i)];
      if (f?.__nbMid) dropMedia(f.__nbMid); else N.ctl.removeFile?.(Number(btn?.dataset.i));
      changed(); render(true);
    }
    else if (a === "rmmedia") { dropMedia(btn?.dataset.mid); changed(); render(true); }
    else if (a === "zoom") openZoom(btn?.dataset.mid);
    else if (a === "zoomclose") N.dlg?.querySelector(".nb-zoom")?.remove();
    else if (a === "mark") {
      const L = lines();
      const last = L[L.length - 1];
      let target = last;
      if (last.text || last.links.length) { target = C().makeLine({ t: N.ctl.elapsed() }); L.push(target); }
      target.t = N.ctl.elapsed();
      changed();
      render();
      focusLine(target.id, "end");
      status(T("nb.marked", "Momento {t} marcado — escreva o que aconteceu.", { t: C().mmss(target.t) }));
    }
    else if (a === "min") minimize();
    else if (a === "finish") { close(); N.ctl.finish(); }
    else if (a === "more") moreMenu(btn);
    else if (a === "sys-full") {
      if (doc.fullscreenElement) doc.exitFullscreen?.().catch(() => {});
      else N.dlg.requestFullscreen?.().catch(() => {});
    }
    else if (a === "newpage") {
      const L = lines();
      const id = N.focusId && lineById(N.focusId) ? N.focusId : L[L.length - 1].id;
      const i = idxOf(id);
      const nl = C().makeLine({ t: N.ctl.elapsed(), page: true });
      L.splice(i + 1, 0, nl);
      changed();
      render();
      focusLine(nl.id, "start");
    }
    else if (a === "selall") {
      if (N.selMode) return exitSel();
      if (!lines().some(l => l.text || l.links.length)) return status(T("nb.nothing", "Escreva algo antes de selecionar."));
      enterSel();
    }
    else if (a === "prev") { N.first = Math.max(0, N.first - (Number(N.cfg.pages) || 1)); N.focusId = ""; render(); }
    else if (a === "next") { N.first += Number(N.cfg.pages) || 1; N.focusId = ""; render(); }
  }

  function moreMenu(anchor) {
    popMenu(anchor, [
      ["discard", "trash", T("ag.r.discard", "Descartar"), () => { if (N.ctl.discard()) close(); }]
    ]);
  }

  /* ---------- seleção ---------- */
  function toggleSel(id, shift) {
    const l = lineById(id);
    if (!l || !(l.text || l.links.length)) return;
    if (shift && N.anchor) C().rangeIds(lines(), N.anchor, id).forEach(x => N.sel.add(x));
    else if (N.sel.has(id)) N.sel.delete(id);
    else N.sel.add(id);
    N.anchor = id;
    root.navigator?.vibrate?.(8);
    render();
  }
  const selected = () => lines().filter(l => N.sel.has(l.id) && (l.text || l.links.length));

  function lineMenu(id, anchor) {
    if (!N.sel.has(id)) { N.sel.clear(); N.sel.add(id); N.anchor = id; }
    const one = lineById(id);
    popMenu(anchor, [
      ["newcard", "cardPlus", T("nb.a.newCard", "Cartão novo"), () => selAction("newcard")],
      ["check", "check", T("nb.a.check", "Checklist de um cartão"), () => selAction("check")],
      ["action", "action", T("nb.a.action", "Ação realizada"), () => selAction("action")],
      ["note", "note", T("nb.a.note", "Observação no cartão"), () => selAction("note")],
      ["tag:decision", "decision", T("nb.tag.decision", "Decisão"), () => selAction("tag:decision"), one?.tag === "decision"],
      ["tag:pending", "pending", T("nb.tag.pending", "Pendência"), () => selAction("tag:pending"), one?.tag === "pending"],
      ["tag:question", "question", T("nb.tag.question", "Pergunta"), () => selAction("tag:question"), one?.tag === "question"],
      ["sel", "selAll", T("nb.a.selectMore", "Selecionar várias linhas"), () => enterSel(id)],
      ["delete", "trash", T("nb.a.delete", "Apagar linhas"), () => selAction("delete")]
    ]);
  }
  function popMenu(anchor, items) {
    closeModal();
    const wrap = N.dlg.querySelector("[data-nb-modal]");
    wrap.hidden = false;
    wrap.className = "nb-modal-wrap is-menu";
    const r = anchor.getBoundingClientRect();
    const h = items.length * 40 + 14;
    const top = r.bottom + 4 + h > root.innerHeight ? Math.max(8, r.top - 4 - h) : r.bottom + 4; // perto da base, abre para cima
    wrap.innerHTML = `<div class="nb-menu" role="menu" style="top:${top}px;left:${Math.max(8, Math.min(r.left - 200, root.innerWidth - 268))}px">${items.map(([k, ic, label, , on]) => `<button type="button" role="menuitem" data-mi="${esc(k)}" class="${on ? "on" : ""}">${ico(ic, 15)}<span>${esc(label)}</span></button>`).join("")}</div>`;
    N.modal = "menu";
    wrap.onclick = ev => {
      const b = ev.target.closest("[data-mi]");
      closeModal();
      if (!b) return;
      const it = items.find(x => x[0] === b.dataset.mi);
      it?.[3]?.();
    };
  }
  function closeModal() {
    const wrap = N.dlg?.querySelector("[data-nb-modal]");
    if (wrap) { wrap.hidden = true; wrap.innerHTML = ""; wrap.onclick = null; }
    N.modal = null;
  }

  /* ---------- ações nas linhas ---------- */
  function selAction(a, btn) {
    const list = selected();
    if (a === "clear") return exitSel();
    if (a === "all") {
      const withText = lines().filter(l => l.text || l.links.length);
      if (withText.every(l => N.sel.has(l.id))) N.sel.clear(); else withText.forEach(l => N.sel.add(l.id));
      return render();
    }
    if (a === "more") {
      return popMenu(btn, [
        ["tag:decision", "decision", T("nb.tag.decision", "Decisão"), () => selAction("tag:decision")],
        ["tag:pending", "pending", T("nb.tag.pending", "Pendência"), () => selAction("tag:pending")],
        ["tag:question", "question", T("nb.tag.question", "Pergunta"), () => selAction("tag:question")],
        ["copy", "copy", T("nb.a.copy", "Copiar"), () => selAction("copy")],
        ["delete", "trash", T("nb.a.delete", "Apagar linhas"), () => selAction("delete")]
      ]);
    }
    if (!list.length) { status(T("nb.selectFirst", "Selecione uma ou mais linhas com texto (toque na margem da linha).")); return render(true); }
    if (a.startsWith("tag:")) {
      const tag = a.slice(4);
      const all = list.every(l => l.tag === tag);
      const before = list.map(l => [l, l.tag]);
      list.forEach(l => { l.tag = all ? "" : tag; });
      changed();
      N.sel.clear();
      N.selMode = false;
      render(true);
      return status(all ? T("nb.tagOff", "Etiqueta removida.") : T("nb.tagOn", "{n} linha(s) marcada(s) como {t}.", { n: list.length, t: T(`nb.tag.${tag}`, tag) }), () => { before.forEach(([l, tg]) => { l.tag = tg; }); changed(); render(true); });
    }
    if (a === "copy") {
      const txt = list.map(l => l.text).join("\n");
      (root.navigator?.clipboard?.writeText?.(txt) || Promise.reject()).then(() => status(T("nb.copied", "Linhas copiadas."))).catch(() => status(T("nb.copyFail", "Não foi possível copiar.")));
      return;
    }
    if (a === "delete") {
      if ((list.length > 1 || list.some(l => l.links.length)) && !root.confirm(T("nb.confirmDelete", "Apagar {n} linha(s) do caderno? Os cartões já criados continuam.", { n: list.length }))) return;
      const L = lines();
      const snap = L.slice();
      list.forEach(l => (l.media || []).forEach(m => dropMedia(m.mid)));
      list.forEach(l => { const i = L.indexOf(l); if (i >= 0) L.splice(i, 1); });
      ensureTrailing();
      N.sel.clear();
      N.selMode = false;
      changed();
      render();
      return status(T("nb.deleted", "{n} linha(s) apagada(s).", { n: list.length }), () => { L.splice(0, L.length, ...snap); changed(); render(); });
    }
    if (a === "newcard") return newCardDialog(list);
    if (a === "check" || a === "action" || a === "note") return pickCard(a, list);
  }

  /* ---------- janelas internas (cartão novo / escolher cartão) ---------- */
  function modal(html, onBind) {
    const wrap = N.dlg.querySelector("[data-nb-modal]");
    wrap.hidden = false;
    wrap.className = "nb-modal-wrap";
    wrap.innerHTML = `<div class="nb-modal" role="dialog" aria-modal="true">${html}</div>`;
    N.modal = "dialog";
    wrap.onclick = ev => { if (ev.target === wrap || ev.target.closest("[data-mclose]")) closeModal(); };
    onBind(wrap.querySelector(".nb-modal"));
    setTimeout(() => wrap.querySelector("input, select, button")?.focus(), 30);
  }

  function projectOptions(selId) {
    const ps = N.ctl.projects();
    const tg = N.ctl.target();
    const pick = selId || tg?.trip?.id || N.ctl.activeId?.() || ps[0]?.id;
    return ps.map(p => `<option value="${esc(p.id)}" ${p.id === pick ? "selected" : ""}>${esc(p.name || "—")}</option>`).join("");
  }
  const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

  function newCardDialog(list, presetKind) {
    const many = list.length > 1;
    const first = C().parseLineHints(list[0].text);
    const ps = N.ctl.projects();
    if (!ps.length) return status(T("ag.readOnly", "Nenhum projeto editável selecionado."));
    modal(`<h3>${ico("cardPlus", 18)} ${esc(T("nb.nc.title", "Criar cartão a partir das linhas"))}</h3>
      ${many ? `<div class="nb-radio">
        <label><input type="radio" name="nbMode" value="one" checked> <span><b>${esc(T("nb.nc.one", "Um cartão com todas as {n} linhas", { n: list.length }))}</b><small>${esc(T("nb.nc.oneHint", "A primeira linha vira o título; as outras vão para o cartão como você escolher abaixo."))}</small></span></label>
        <label><input type="radio" name="nbMode" value="each"> <span><b>${esc(T("nb.nc.each", "Um cartão para cada linha ({n} cartões)", { n: list.length }))}</b><small>${esc(T("nb.nc.eachHint", "@nome vira responsável, ! vira prioridade alta e datas/horários são reconhecidos."))}</small></span></label>
      </div>` : ""}
      <label class="nb-mf" data-one><span>${esc(T("nb.nc.cardTitle", "Título do cartão"))}</span><input type="text" data-title maxlength="200" value="${esc(first.title || list[0].text)}"></label>
      ${many ? `<label class="nb-mf" data-one><span>${esc(T("nb.nc.rest", "As outras linhas entram como"))}</span><select data-rest>
        <option value="check" ${presetKind === "check" || !presetKind ? "selected" : ""}>${esc(T("nb.nc.restCheck", "Itens de checklist"))}</option>
        <option value="action" ${presetKind === "action" ? "selected" : ""}>${esc(T("nb.nc.restAction", "Ações realizadas"))}</option>
        <option value="note" ${presetKind === "note" ? "selected" : ""}>${esc(T("nb.nc.restNote", "Descrição / observações"))}</option>
      </select></label>
      <label class="nb-mchk" data-one><input type="checkbox" data-all> ${esc(T("nb.nc.includeFirst", "Incluir também a primeira linha na lista"))}</label>` : ""}
      <div class="nb-mrow">
        <label class="nb-mf"><span>${esc(T("nb.nc.project", "Projeto"))}</span><select data-proj>${projectOptions()}</select></label>
        <label class="nb-mf"><span>${esc(T("nb.nc.date", "Data"))}</span><input type="date" data-date value="${esc(todayIso())}"></label>
      </div>
      <div class="nb-mfoot"><button type="button" class="nb-btn" data-mclose>${esc(T("common.cancel", "Cancelar"))}</button><button type="button" class="nb-btn nb-primary" data-ok>${ico("cardPlus", 15)}<span>${esc(T("nb.nc.create", "Criar"))}</span></button></div>`, m => {
      const sync = () => { const each = m.querySelector('input[name="nbMode"]:checked')?.value === "each"; m.querySelectorAll("[data-one]").forEach(x => { x.hidden = each; }); };
      m.querySelectorAll('input[name="nbMode"]').forEach(r => { r.onchange = sync; });
      sync();
      m.querySelector("[data-ok]").onclick = () => {
        const mode = m.querySelector('input[name="nbMode"]:checked')?.value || "one";
        const proj = ps.find(p => p.id === m.querySelector("[data-proj]").value) || ps[0];
        const date = m.querySelector("[data-date]").value || todayIso();
        closeModal();
        if (mode === "each") return createEach(list, proj, date);
        const titleIn = m.querySelector("[data-title]").value.trim();
        const rest = m.querySelector("[data-rest]")?.value || "check";
        const includeFirst = Boolean(m.querySelector("[data-all]")?.checked);
        createOne(list, proj, date, titleIn || first.title || list[0].text, rest, includeFirst);
      };
    });
  }

  function cardFromHints(trip, hint, date) {
    const q = root.MyPlanAgendaCore?.parseQuickLine ? root.MyPlanAgendaCore.parseQuickLine(hint.title) : { title: hint.title };
    let day = date;
    if (q.dayOffset && root.MyPlanAgendaCore?.addDays) day = root.MyPlanAgendaCore.addDays(date, q.dayOffset);
    const a = N.ctl.createCard(trip, { name: (q.title || hint.title).slice(0, 200), start: day, end: day, startTime: q.time || "", endTime: q.endTime || "", type: "Tarefa" });
    if (!a) return null;
    if (hint.assignee && "assignee" in a) a.assignee = hint.assignee;
    if (hint.priority && "priority" in a) a.priority = hint.priority;
    return a;
  }
  const linkName = a => String(a?.name || "").slice(0, 60);

  function addItems(a, kind, texts) {
    const done = [];
    if (kind === "check") {
      if (!Array.isArray(a.subtasks)) a.subtasks = [];
      texts.forEach(t => { const st = { id: C().uid(), text: t.slice(0, 200), done: false }; a.subtasks.push(st); done.push(() => { a.subtasks = a.subtasks.filter(x => x !== st); }); });
    } else if (kind === "action") {
      if (!Array.isArray(a.actionsLog)) a.actionsLog = [];
      const u = root.FeriasApi?.getUser?.() || {};
      texts.forEach(t => {
        const it = { id: `actlog_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, text: t.slice(0, 2000), authorId: u.id || "", authorEmail: String(u.email || "").toLowerCase(), authorName: String(u.nickname || u.name || u.email || ""), createdAt: new Date().toISOString(), attachments: [] };
        a.actionsLog.push(it);
        done.push(() => { a.actionsLog = a.actionsLog.filter(x => x !== it); });
      });
    } else if (kind === "note") {
      const prevNotes = a.notes, prevAg = Array.isArray(a.agendaNotes) ? a.agendaNotes.slice() : a.agendaNotes;
      N.ctl.appendNote(a, texts.join("\n"));
      done.push(() => { a.notes = prevNotes; a.agendaNotes = prevAg; });
    }
    a.updatedAt = new Date().toISOString();
    return () => done.reverse().forEach(f => f());
  }
  function linkLines(list, k, trip, a) {
    const added = list.map(l => { const lk = { k, tripId: trip.id, cardId: a.id, name: linkName(a) }; l.links.push(lk); return [l, lk]; });
    return () => added.forEach(([l, lk]) => { l.links = l.links.filter(x => x !== lk); });
  }
  function removeCard(trip, a) {
    const acts = trip.data?.activities;
    if (Array.isArray(acts)) { const i = acts.indexOf(a); if (i >= 0) acts.splice(i, 1); }
  }
  function finishAction(trip, msg, undoFns) {
    N.ctl.save(trip);
    changed();
    N.sel.clear();
    N.selMode = false;
    render(true);
    status(msg, () => { undoFns.reverse().forEach(f => f()); N.ctl.save(trip); changed(); render(true); status(T("nb.undone", "Desfeito.")); });
  }

  function createOne(list, proj, date, title, rest, includeFirst) {
    const trip = proj.trip;
    const hint = C().parseLineHints(list[0].text);
    const a = cardFromHints(trip, { ...hint, title }, date);
    if (!a) return;
    const items = (includeFirst ? list : list.slice(1)).map(l => C().parseLineHints(l.text).title || l.text).filter(Boolean);
    const undo = [() => removeCard(trip, a)];
    if (items.length) undo.push(addItems(a, rest, items));
    undo.push(linkLines(list, "card", trip, a));
    finishAction(trip, T("nb.done.one", "Cartão “{c}” criado com {n} linha(s).", { c: linkName(a), n: list.length }), undo);
  }
  function createEach(list, proj, date) {
    const trip = proj.trip;
    const undo = [];
    let n = 0;
    list.forEach(l => {
      const a = cardFromHints(trip, C().parseLineHints(l.text), date);
      if (!a) return;
      n++;
      undo.push(() => removeCard(trip, a));
      undo.push(linkLines([l], "card", trip, a));
    });
    if (n) finishAction(trip, T("nb.done.each", "{n} cartão(ões) criado(s).", { n }), undo);
  }

  function allCards() {
    const out = [];
    N.ctl.projects().forEach(p => (p.trip?.data?.activities || p.data?.activities || []).forEach(a => {
      if (!a || a.archived || a.deletedAt || a.trashedAt) return;
      out.push({ trip: p.trip, proj: p.name || "", a });
    }));
    return out.sort((x, y) => String(y.a.updatedAt || y.a.createdAt || "").localeCompare(String(x.a.updatedAt || x.a.createdAt || "")));
  }
  function pickCard(kind, list) {
    const titles = { check: T("nb.pc.check", "Adicionar como itens de checklist em…"), action: T("nb.pc.action", "Registrar como ação realizada em…"), note: T("nb.pc.note", "Adicionar como observação em…") };
    const tg = N.ctl.target();
    const cards = allCards();
    modal(`<h3>${ico(KIND_ICO[kind], 18)} ${esc(titles[kind])}</h3>
      <p class="nb-msub">${esc(T("nb.pc.count", "{n} linha(s) selecionada(s)", { n: list.length }))}</p>
      <label class="nb-search">${ico("search", 15)}<input type="search" data-q placeholder="${esc(T("nb.pc.search", "Buscar cartão…"))}"></label>
      <div class="nb-cards" data-list></div>
      <div class="nb-mfoot"><button type="button" class="nb-btn" data-mclose>${esc(T("common.cancel", "Cancelar"))}</button><button type="button" class="nb-btn" data-new>${ico("cardPlus", 15)}<span>${esc(T("nb.pc.newCard", "Num cartão novo"))}</span></button></div>`, m => {
      const box = m.querySelector("[data-list]");
      const paint = q => {
        const f = String(q || "").trim().toLowerCase();
        const items = cards.filter(c => !f || `${c.a.name} ${c.proj}`.toLowerCase().includes(f)).slice(0, 80);
        const top = tg && (!f || String(tg.a.name || "").toLowerCase().includes(f)) ? `<button type="button" class="nb-cardi is-target" data-pick="${esc(tg.trip.id)}|${esc(tg.a.id)}">${ico("mic", 14)}<span><b>${esc(tg.a.name || "")}</b><small>${esc(T("nb.pc.meeting", "Cartão desta reunião"))}</small></span></button>` : "";
        box.innerHTML = top + (items.length ? items.filter(c => !(tg && c.a === tg.a)).map(c => `<button type="button" class="nb-cardi" data-pick="${esc(c.trip.id)}|${esc(c.a.id)}">${ico("card", 14)}<span><b>${esc(c.a.name || "—")}</b><small>${esc(c.proj)}</small></span></button>`).join("") : `<p class="nb-msub">${esc(T("nb.pc.none", "Nenhum cartão encontrado."))}</p>`);
      };
      paint("");
      m.querySelector("[data-q]").oninput = ev => paint(ev.target.value);
      box.onclick = ev => {
        const b = ev.target.closest("[data-pick]");
        if (!b) return;
        const [tid, cid] = b.dataset.pick.split("|");
        const c = (tg && tg.trip.id === tid && tg.a.id === cid) ? { trip: tg.trip, a: tg.a } : cards.find(x => x.trip.id === tid && x.a.id === cid);
        if (!c) return;
        closeModal();
        const undo = [addItems(c.a, kind, list.map(l => C().parseLineHints(l.text).title || l.text)), linkLines(list, kind, c.trip, c.a)];
        const msgs = { check: T("nb.done.check", "{n} item(ns) no checklist de “{c}”.", { n: list.length, c: linkName(c.a) }), action: T("nb.done.action", "{n} ação(ões) registrada(s) em “{c}”.", { n: list.length, c: linkName(c.a) }), note: T("nb.done.note", "Observação adicionada em “{c}”.", { c: linkName(c.a) }) };
        finishAction(c.trip, msgs[kind], undo);
      };
      m.querySelector("[data-new]").onclick = () => { closeModal(); newCardDialog(list.length > 1 ? list : list, kind); };
    });
  }

  /* ---------- aviso com desfazer ---------- */
  function status(msg, undo) {
    const el = N.dlg?.querySelector("[data-nb-status]");
    if (!el) return;
    N.undo = undo || null;
    el.hidden = false;
    el.innerHTML = `<span>${esc(msg)}</span>${undo ? `<button type="button" data-undo>${esc(T("nb.undo", "Desfazer"))}</button>` : ""}`;
    const b = el.querySelector("[data-undo]");
    if (b) b.onclick = () => { const f = N.undo; N.undo = null; el.hidden = true; f?.(); };
    clearTimeout(N.statusTimer);
    N.statusTimer = setTimeout(() => { el.hidden = true; N.undo = null; }, undo ? 12000 : 5000);
  }

  // Só redesenha quando a LARGURA muda (girar o aparelho, janela). Abrir/fechar o teclado do
  // celular muda só a altura — redesenhar aí apagava o menu dos 3 pontinhos logo ao abrir.
  // Com menu ou janela aberta nunca redesenha: o ajuste acontece quando ela fechar.
  let lastW = root.innerWidth;
  root.addEventListener("resize", () => {
    const w = root.innerWidth;
    if (w === lastW) return;
    lastW = w;
    if (isOpen() && !N.modal && !doc.activeElement?.closest?.(".nb-txt")) render(true);
  });

  root.MyPlanNotebook = { open, minimize, close, isOpen, refresh: () => { if (isOpen()) render(true); } };
})(typeof window !== "undefined" ? window : this);
