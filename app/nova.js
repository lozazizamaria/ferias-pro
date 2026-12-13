/* Ziza — Visual "Nova" (v138)
   Menu "Todas as funções", WhatsApp em destaque no menu e no celular, e as
   interações da landing pública. Só aparência: cada ação apenas aciona botões
   que já existem no app; nenhuma regra de negócio mora aqui. */
(function () {
  "use strict";
  const doc = document;
  const root = window;

  const T = (key, fb, vars) => {
    try { const v = root.MyPlanI18n?.t ? root.MyPlanI18n.t(key, vars, fb) : fb; return v == null ? fb : String(v); } catch { return fb; }
  };
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = id => doc.getElementById(id);
  const SVG = (inner, sz = 18) => `<svg class="mp-ico" viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  const ICO = {
    grid: '<rect width="7" height="7" x="3" y="3" rx="1.5"/><rect width="7" height="7" x="14" y="3" rx="1.5"/><rect width="7" height="7" x="14" y="14" rx="1.5"/><rect width="7" height="7" x="3" y="14" rx="1.5"/>',
    chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    sim: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M9 7h6"/><rect x="8" y="11" width="8" height="7" rx="1"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    chevron: '<path d="m9 18 6-6-6-6"/>',
    external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    sparkles: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    swap: '<path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
    book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
    dot: '<circle cx="12" cy="12" r="1"/>'
  };

  /* ---------------- Estado do WhatsApp ---------------- */
  const wa = { st: null, at: 0, loading: null };
  function appVisible() { const s = $("appShell"); return Boolean(s && !s.hidden); }
  async function loadWa(force) {
    if (!appVisible()) return null;
    if (!force && wa.st && Date.now() - wa.at < 60000) return wa.st;
    if (wa.loading) return wa.loading;
    wa.loading = (async () => {
      try {
        const r = await fetch("/api/whatsapp/status", { credentials: "same-origin", headers: { Accept: "application/json" } });
        if (!r.ok) return wa.st;
        wa.st = await r.json();
        wa.at = Date.now();
      } catch { /* sem rede: mantém o último estado */ }
      return wa.st;
    })();
    try { return await wa.loading; } finally { wa.loading = null; paintWa(); }
  }
  function waState() {
    const st = wa.st;
    if (!st || st.configured === false) return null;
    if (st.link) return st.notify && st.notify.enabled ? "on" : "linked";
    if (st.pending) return "pending";
    return "off";
  }
  function waChatUrl() {
    const n = String(wa.st?.masterNumber || "").replace(/\D/g, "");
    return n ? `https://wa.me/${n}` : "";
  }
  function waTexts(state) {
    return {
      off: { badge: T("nova.wa.stOff", "Não conectado"), txt: T("nova.wa.txtOff", "Crie cartões e receba avisos de prazos direto no WhatsApp."), cta: T("nova.wa.ctaOff", "Conectar em 1 minuto") },
      pending: { badge: T("nova.wa.stPending", "Código enviado"), txt: T("nova.wa.txtPending", "Digite o código de 6 dígitos que chegou no seu WhatsApp."), cta: T("nova.wa.ctaPending", "Confirmar código") },
      linked: { badge: T("nova.wa.stOn", "Conectado"), txt: T("nova.wa.txtLinked", "Ative o resumo diário e os lembretes de prazos."), cta: T("nova.wa.ctaNotify", "Ativar notificações") },
      on: { badge: T("nova.wa.stOn", "Conectado"), txt: T("nova.wa.txtOn", "Avisos ativos. Mande uma mensagem para criar um cartão."), cta: T("nova.wa.ctaChat", "Abrir conversa") }
    }[state];
  }

  /* Abre Perfil > Copiloto WhatsApp (e, se pedido, rola até as notificações). */
  function waitFor(fn, ms = 4000) {
    return new Promise(resolve => {
      const t0 = Date.now();
      const tick = () => { const v = fn(); if (v) return resolve(v); if (Date.now() - t0 > ms) return resolve(null); setTimeout(tick, 80); };
      tick();
    });
  }
  async function openWaProfile(focus) {
    const btn = $("btnMenuProfile") || $("btnSbUser");
    if (!btn) return;
    btn.click();
    const det = await waitFor(() => $("profWaCopilotDetails"));
    if (!det) return;
    if (!det.open) det.open = true;
    det.scrollIntoView({ behavior: "smooth", block: "start" });
    if (focus === "notify") {
      const box = await waitFor(() => $("waNotify"));
      if (box) box.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      const input = await waitFor(() => $("waOtpInput") || $("waPhoneInput"), 2500);
      try { input?.focus({ preventScroll: true }); } catch {}
    }
  }
  function waPrimary(state) {
    if (state === "on") {
      const url = waChatUrl();
      if (url) { root.open(url, "_blank", "noopener"); return; }
    }
    openWaProfile(state === "linked" || state === "on" ? "notify" : "");
  }

  /* ---------------- Menu lateral: botão, rótulo e cartão WhatsApp ---------------- */
  function mountSidebar() {
    const shell = $("appNavShell");
    if (!shell || $("nvLaunchBtn")) return;
    const cmdk = $("btnSidebarCmdk");
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.id = "nvLaunchBtn";
    btn.className = "nv-launch-btn";
    btn.addEventListener("click", openLauncher);
    if (cmdk && cmdk.parentNode) cmdk.insertAdjacentElement("afterend", btn);
    else shell.appendChild(btn);

    const tabs = $("tabs");
    if (tabs && tabs.parentNode === shell) {
      const lbl = doc.createElement("span");
      lbl.className = "nv-sec-label";
      lbl.id = "nvNavLabel";
      lbl.setAttribute("aria-hidden", "true");
      shell.insertBefore(lbl, tabs);
    }
    const last = $("tabsPro") || tabs;
    const card = doc.createElement("div");
    card.className = "nv-wa-card";
    card.id = "nvWaCard";
    card.hidden = true;
    card.addEventListener("click", e => {
      const b = e.target.closest("[data-nv-wa]");
      if (!b) return;
      const act = b.dataset.nvWa;
      if (act === "main") waPrimary(waState());
      else if (act === "settings") openWaProfile("notify");
    });
    if (last && last.parentNode === shell) last.insertAdjacentElement("afterend", card);
    else shell.appendChild(card);
    paintSidebar();
  }
  function paintSidebar() {
    const btn = $("nvLaunchBtn");
    if (btn) {
      const label = T("nova.launch", "Todas as funções");
      btn.innerHTML = `<span class="nv-lb-ico">${SVG(ICO.grid, 15)}</span><span class="nv-lb-txt">${esc(label)}</span><span class="nv-lb-new">${esc(T("nova.new", "Novo"))}</span>`;
      btn.title = label;
      btn.setAttribute("data-sb-tip", label);
      btn.setAttribute("aria-label", label);
    }
    const lbl = $("nvNavLabel");
    if (lbl) {
      const pro = doc.documentElement.getAttribute("data-mode") === "professional";
      lbl.textContent = pro ? T("nova.secPro", "Profissional") : T("nova.secPersonal", "Pessoal");
    }
    paintWa();
  }
  function paintWa() {
    const card = $("nvWaCard");
    const state = waState();
    if (card) {
      if (!state) { card.hidden = true; }
      else {
        const x = waTexts(state);
        card.hidden = false;
        card.dataset.state = state === "on" || state === "linked" ? "on" : state;
        const title = T("nova.wa.title", "Copiloto WhatsApp");
        card.innerHTML = `<div class="nv-wa-head">
            <button type="button" class="nv-wa-ico" data-nv-wa="main" title="${esc(title)}" aria-label="${esc(title)}">${SVG(ICO.chat, 16)}</button>
            <span class="nv-wa-hd"><span class="nv-wa-title">${esc(title)}</span><span class="nv-wa-state">${esc(x.badge)}</span></span>
          </div>
          <p class="nv-wa-txt">${esc(x.txt)}</p>
          <div class="nv-wa-actions">
            <button type="button" class="nv-wa-cta" data-nv-wa="main">${state === "on" ? SVG(ICO.external, 14) : SVG(state === "linked" ? ICO.bell : ICO.chat, 14)}<span>${esc(x.cta)}</span></button>
            ${state === "on" ? `<button type="button" class="nv-wa-cta is-ghost" data-nv-wa="settings" title="${esc(T("nova.wa.adjust", "Ajustar avisos"))}" aria-label="${esc(T("nova.wa.adjust", "Ajustar avisos"))}">${SVG(ICO.bell, 14)}</button>` : ""}
          </div>`;
      }
    }
    const sheetWa = doc.querySelector(".nv-sheet-wa");
    if (sheetWa) paintSheetWa(sheetWa);
  }

  /* ---------------- Painel "Todas as funções" ---------------- */
  let launcher = null;
  function labelOf(el) {
    if (!el) return "";
    const lab = el.querySelector?.(".tab-label, .btn-text, [data-i18n]:not(svg)");
    const src = (lab && lab !== el ? lab : el).cloneNode(true);
    src.querySelectorAll?.("svg, [class*=\"badge\"], [class*=\"count\"], [data-mpb-badge]").forEach(n => n.remove());
    const txt = src.textContent || el.getAttribute("title") || el.getAttribute("aria-label") || "";
    return txt.replace(/\s+/g, " ").trim();
  }
  function iconOf(el, fallback) {
    const svg = el?.querySelector?.("svg.mp-ico, svg");
    if (svg) {
      const c = svg.cloneNode(true);
      c.setAttribute("width", "20"); c.setAttribute("height", "20");
      c.removeAttribute("class"); c.setAttribute("class", "mp-ico");
      return c.outerHTML;
    }
    return SVG(fallback || ICO.dot, 20);
  }
  const usable = el => Boolean(el && !el.hidden && !el.closest("[hidden]:not(#menu):not(.menu)") && el.style.display !== "none" && !el.disabled);
  function fromButton(id, extra) {
    const el = $(id);
    if (!usable(el)) return null;
    return Object.assign({ label: labelOf(el), icon: iconOf(el), run: () => el.click() }, extra || {});
  }
  function viewTiles() {
    const pro = doc.documentElement.getAttribute("data-mode") === "professional";
    const nav = $(pro ? "tabsPro" : "tabs");
    if (!nav) return [];
    return [...nav.querySelectorAll(".tab")].filter(b => !b.hidden && b.style.display !== "none" && getComputedStyle(b).display !== "none")
      .map(b => ({ label: labelOf(b), icon: iconOf(b), run: () => b.click(), active: b.classList.contains("active") }))
      .filter(x => x.label);
  }
  function groups() {
    const st = waState();
    const pro = doc.documentElement.getAttribute("data-mode") === "professional";
    const waGroup = [];
    if (st) {
      waGroup.push({ cls: "is-wa", icon: SVG(ICO.chat, 20), label: T("nova.l.waCopilot", "Copiloto WhatsApp"), desc: st === "off" ? T("nova.l.waCopilotOff", "Conecte em 1 minuto e converse com seus projetos.") : T("nova.l.waCopilotOn", "Crie, edite e consulte cartões por mensagem."), run: () => waPrimary(st === "on" ? "linked" : st) });
      waGroup.push({ cls: "is-wa", icon: SVG(ICO.bell, 20), label: T("nova.l.waNotify", "Notificações no WhatsApp"), desc: T("nova.l.waNotifyD", "Resumo diário, prazos, atrasados e lembretes."), run: () => openWaProfile(st === "off" || st === "pending" ? "" : "notify") });
      if (root.MyPlanWhatsApp?.openChipModal) waGroup.push({ cls: "is-wa", icon: SVG(ICO.sim, 20), label: T("nova.l.waChip", "Número exclusivo do projeto"), desc: T("nova.l.waChipD", "Mensagens do número viram cartões do projeto."), run: () => root.MyPlanWhatsApp.openChipModal() });
    }
    const share = fromButton("btnMenuWhatsApp", { cls: "is-wa" });
    if (share) waGroup.push(share);

    const create = [
      fromButton("btnAdd", { icon: SVG(ICO.plus, 20), label: T("nova.l.newItem", "Novo: {item}", { item: labelOf($("btnAdd")) }) }),
      fromButton("btnAddMinuteTop"),
      fromButton("btnMenuAiPlan", { cls: "is-ai", desc: T("nova.l.aiD", "Fale, fotografe ou cole um texto: a IA monta o plano.") }),
      fromButton("btnMenuImportCalImg", { cls: "is-ai" }),
      fromButton("btnNewTrip", { label: T("nova.l.newPlan", "Novo planejamento"), icon: SVG(ICO.plus, 20) })
    ];
    const integ = [fromButton("btnMenuCalendarAll"), fromButton("btnMenuSyncDrive"), fromButton("btnShareTrip"), fromButton("btnMenuInstall"), fromButton("btnMenuCrossings")];
    const data = ["btnPrintReport", "btnMenuMobileExport", "btnExportXlsx", "btnExportIcs", "btnExportJson", "btnImportPlan", "btnImportJson", "btnImportXlsx", "btnMenuAllCards", "btnMenuArchivedCards", "btnMenuArchivedCols"].map(id => fromButton(id));
    const modeBtn = $("btnModeSwitch");
    const account = [
      fromButton("btnMenuProfile"),
      fromButton("btnMenuParams"),
      fromButton("btnMenuPlans"),
      usable(modeBtn) ? { icon: SVG(ICO.swap, 20), label: pro ? T("nova.l.toPersonal", "Ir para o Modo Pessoal") : T("nova.l.toPro", "Ir para o Modo Profissional"), run: () => modeBtn.click() } : null,
      $("btnTheme") ? { icon: SVG(ICO.sun, 20), label: T("nova.l.theme", "Alternar Dia / Noite"), run: () => $("btnTheme").click() } : null,
      fromButton("btnMenuUserAdmin"),
      fromButton("btnMenuAdmin"),
      { icon: SVG(ICO.book, 20), label: T("nova.l.howTo", "Como usar o Ziza"), run: () => { root.location.href = "/como-usar.html"; } }
    ];
    return [
      { id: "wa", title: T("nova.g.wa", "WhatsApp"), items: waGroup },
      { id: "create", title: T("nova.g.create", "Criar e planejar"), items: create },
      { id: "views", title: pro ? T("nova.g.viewsPro", "Telas do Modo Profissional") : T("nova.g.viewsPersonal", "Telas do Modo Pessoal"), items: viewTiles() },
      { id: "integ", title: T("nova.g.integ", "Integrações e compartilhamento"), items: integ },
      { id: "data", title: T("nova.g.data", "Relatórios e dados"), items: data },
      { id: "account", title: T("nova.g.account", "Conta e ajustes"), items: account }
    ].map(g => ({ ...g, items: g.items.filter(x => x && x.label) })).filter(g => g.items.length);
  }
  const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  function ensureLauncher() {
    if (launcher) return launcher;
    launcher = doc.createElement("dialog");
    launcher.className = "nv-launch";
    launcher.id = "nvLaunch";
    launcher.setAttribute("aria-labelledby", "nvLaunchTitle");
    launcher.addEventListener("click", e => {
      if (e.target === launcher) { launcher.close(); return; }
      if (e.target.closest("[data-nv-close]")) { launcher.close(); return; }
      const tile = e.target.closest("[data-nv-tile]");
      if (!tile) return;
      const item = launcher._items?.[Number(tile.dataset.nvTile)];
      launcher.close();
      if (item) setTimeout(() => { try { item.run(); } catch (err) { console.warn("[nova] ação", err); } }, 30);
    });
    launcher.addEventListener("input", e => { if (e.target.id === "nvLaunchQ") filterLauncher(e.target.value); });
    launcher.addEventListener("keydown", e => {
      if (e.key === "Enter" && e.target.id === "nvLaunchQ") {
        const first = launcher.querySelector(".nv-tile:not([hidden])");
        if (first) { e.preventDefault(); first.click(); }
      }
    });
    doc.body.appendChild(launcher);
    return launcher;
  }
  function renderLauncher() {
    const dlg = ensureLauncher();
    const gs = groups();
    const items = [];
    const body = gs.map(g => `<section class="nv-launch-grp" data-grp="${esc(g.id)}"><h3>${esc(g.title)}</h3><div class="nv-launch-grid">${g.items.map(it => {
      const i = items.push(it) - 1;
      return `<button type="button" class="nv-tile ${esc(it.cls || "")}" data-nv-tile="${i}" data-q="${esc(norm(it.label + " " + (it.desc || "") + " " + g.title))}"><span class="nv-tile-ico">${it.icon || SVG(ICO.dot, 20)}</span><span><b>${esc(it.label)}</b>${it.desc ? `<small>${esc(it.desc)}</small>` : ""}</span></button>`;
    }).join("")}</div></section>`).join("");
    dlg._items = items;
    dlg.innerHTML = `<div class="nv-launch-head">
        <div class="nv-launch-top">
          <div><h2 class="nv-launch-title" id="nvLaunchTitle">${esc(T("nova.launch", "Todas as funções"))}</h2><p class="nv-launch-sub">${esc(T("nova.launchSub", "Tudo o que o Ziza faz, a um toque."))}</p></div>
          <button type="button" class="btn ghost icon-only" data-nv-close aria-label="${esc(T("nova.close", "Fechar"))}" title="${esc(T("nova.close", "Fechar"))}">${SVG(ICO.close, 18)}</button>
        </div>
        <label class="nv-launch-search">${SVG(ICO.search, 18)}<input type="search" id="nvLaunchQ" autocomplete="off" placeholder="${esc(T("nova.searchPh", "Buscar função..."))}" aria-label="${esc(T("nova.searchPh", "Buscar função..."))}"></label>
      </div>
      <div class="nv-launch-body">${body}<p class="nv-launch-empty" hidden>${esc(T("nova.noResults", "Nenhuma função encontrada."))}</p></div>`;
  }
  function filterLauncher(q) {
    const dlg = launcher;
    if (!dlg) return;
    const n = norm(q).trim();
    let any = false;
    dlg.querySelectorAll(".nv-launch-grp").forEach(sec => {
      let vis = 0;
      sec.querySelectorAll(".nv-tile").forEach(t => { const ok = !n || t.dataset.q.includes(n); t.hidden = !ok; if (ok) vis++; });
      sec.hidden = !vis;
      if (vis) any = true;
    });
    const empty = dlg.querySelector(".nv-launch-empty");
    if (empty) empty.hidden = any;
  }
  function openLauncher() {
    renderLauncher();
    const dlg = launcher;
    if (!dlg.open) dlg.showModal();
    setTimeout(() => { try { $("nvLaunchQ")?.focus({ preventScroll: true }); } catch {} }, 30);
    loadWa(false).then(() => { if (dlg.open && !$("nvLaunchQ")?.value) { renderLauncher(); } });
  }

  /* ---------------- Folha "Mais" do celular ---------------- */
  function paintSheetWa(btn) {
    const state = waState();
    btn.hidden = !state;
    if (!state) return;
    const x = waTexts(state);
    btn.innerHTML = `<span class="nv-wa-ico" aria-hidden="true">${SVG(ICO.chat, 16)}</span><span><b>${esc(T("nova.wa.title", "Copiloto WhatsApp"))} · ${esc(x.badge)}</b><small>${esc(x.txt)}</small></span>${SVG(ICO.chevron, 18)}`;
  }
  function decorateSheet(dlg) {
    if (!dlg) return;
    const head = dlg.querySelector(".mb-sheet-head");
    if (!head || dlg.querySelector(".nv-sheet-promo")) return;
    const box = doc.createElement("div");
    box.className = "nv-sheet-promo";
    box.innerHTML = `<button type="button" class="nv-sheet-wa" hidden></button>
      <button type="button" class="nv-sheet-all">${SVG(ICO.grid, 18)}<span>${esc(T("nova.launch", "Todas as funções"))}</span></button>`;
    head.insertAdjacentElement("afterend", box);
    const waBtn = box.querySelector(".nv-sheet-wa");
    paintSheetWa(waBtn);
    waBtn.addEventListener("click", () => { const s = waState(); dlg.close(); waPrimary(s); });
    box.querySelector(".nv-sheet-all").addEventListener("click", () => { dlg.close(); openLauncher(); });
    loadWa(false);
  }

  /* ---------------- Landing pública ---------------- */
  function mountLanding() {
    const view = $("authView");
    if (!view || !view.classList.contains("nv-landing") || view.dataset.nvReady) return;
    view.dataset.nvReady = "1";
    const nav = $("nvLandNav");
    /* v147: idioma, "Saiba mais" e Dia/Noite saem do cartão de login e vão para o cabeçalho.
       Movemos os mesmos elementos (ids e eventos preservados); o visual anterior não é afetado. */
    const navAct = nav && nav.querySelector(".nv-lnav-act");
    const authTools = view.querySelector(".auth-top-actions");
    if (navAct && authTools && !navAct.contains(authTools)) {
      authTools.classList.add("nv-lnav-tools");
      navAct.prepend(authTools);
    }
    const onScroll = () => {
      const y = Math.max(root.scrollY || 0, doc.documentElement.scrollTop || 0, view.scrollTop || 0);
      nav?.classList.toggle("is-scrolled", y > 8);
    };
    root.addEventListener("scroll", onScroll, { passive: true });
    view.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    view.addEventListener("click", e => {
      const a = e.target.closest('a[href^="#nv"]');
      if (a) {
        const target = doc.getElementById(a.getAttribute("href").slice(1));
        if (target) { e.preventDefault(); target.scrollIntoView({ behavior: "smooth", block: "start" }); }
        return;
      }
      const b = e.target.closest("[data-nv-auth]");
      if (!b) return;
      e.preventDefault();
      const mode = b.dataset.nvAuth === "register" ? "register" : "login";
      const panel = $("authLoginPanel");
      if (panel && panel.hidden) {
        panel.hidden = false;
        const fb = $("forgotBox"); if (fb) fb.hidden = true;
        const rb = $("resetBox"); if (rb) rb.hidden = true;
      }
      doc.querySelector(`#authModeTabs [data-amode="${mode}"]`)?.click();
      $("nvAuthBox")?.scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(() => {
        const input = doc.querySelector(mode === "register" ? "#authForm input:not([type=hidden]):not([hidden])" : "#authForm input[type=email]");
        try { input?.focus({ preventScroll: true }); } catch {}
      }, 380);
    });

    const items = view.querySelectorAll(".nv-reveal");
    if (!("IntersectionObserver" in root)) { items.forEach(el => el.classList.add("is-in")); return; }
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    items.forEach(el => io.observe(el));
  }

  /* ---------------- Inicialização ---------------- */
  function onAppShown() {
    if (!appVisible()) return;
    mountSidebar();
    loadWa(false);
  }
  function init() {
    mountLanding();
    mountSidebar();
    const shell = $("appShell");
    if (shell) new MutationObserver(onAppShown).observe(shell, { attributes: true, attributeFilter: ["hidden"] });
    new MutationObserver(() => paintSidebar()).observe(doc.documentElement, { attributes: true, attributeFilter: ["data-mode", "lang"] });
    root.addEventListener("myplan:langchange", () => { paintSidebar(); if (launcher?.open) renderLauncher(); });
    doc.addEventListener("myplan:i18n", () => paintSidebar());
    doc.addEventListener("visibilitychange", () => { if (doc.visibilityState === "visible") loadWa(false); });
    doc.addEventListener("close", e => {
      const d = e.target;
      if (d && d.tagName === "DIALOG" && d.querySelector?.("#waProfBody")) loadWa(true);
    }, true);
    root.addEventListener("keydown", e => {
      if (!appVisible()) return;
      if ((e.ctrlKey || e.metaKey) && e.key === "/" && !e.altKey) { e.preventDefault(); openLauncher(); }
    });
    root.MyPlanI18n?.ready?.then?.(() => paintSidebar()).catch?.(() => {});
    onAppShown();
  }

  root.MyPlanNova = { decorateSheet, openLauncher, refreshWhatsApp: () => loadWa(true) };
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", init);
  else init();
})();
