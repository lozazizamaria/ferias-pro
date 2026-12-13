/* ============================================================================
   Ziza — Sidebar Desktop (v117)
   Somente desktop (>= 1024px) com o menu em Lateral Esquerda/Direita, nos
   Modos Profissional e Pessoal. No mobile/tablet nada muda: este módulo não
   toca a bottom bar, o cabeçalho nem o menu original.

   - Rodapé em 3 linhas: Mudar de modo | "+ Criar" | nickname · sino · IA · ...
   - "+ Criar" abre um menu em #myplan-portal-root.
   - "..." abre um popover no portal (position: fixed, top 12px, ao lado da
     sidebar) com as preferências que saíram da área exposta e as ações do
     menu original.
   Não duplica lógica: cada item aciona o controle/handler que já existe.
   ============================================================================ */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root && root.document) {
    root.MyPlanDeskSidebar = api;
    api.init();
  }
})(typeof window !== "undefined" ? window : globalThis, function (root) {
  "use strict";

  const DESK_MIN = 1024;
  const POP_W = 290;
  const CREATE_W = 248;
  const GAP = 8;
  const EDGE = 12;

  /* ---------- Funções puras (testadas em server/v117-desktop-sidebar.test.mjs) ---------- */

  /** Posição do popover "..." ancorado ao lado da sidebar, sempre no topo (12px). */
  function computeMorePosition(sidebarRect, navPos, innerWidth, width = POP_W) {
    const r = sidebarRect || { left: 0, right: 0 };
    if (navPos === "right") {
      return { top: EDGE, right: Math.max(GAP, Math.round(innerWidth - r.left + GAP)), width };
    }
    return { top: EDGE, left: Math.max(GAP, Math.round(r.right + GAP)), width };
  }

  /** Menu "+ Criar": mesma ancoragem lateral; vertical alinhada ao botão e presa à viewport. */
  function computeCreatePosition(sidebarRect, anchorRect, navPos, innerWidth, innerHeight, popHeight, width = CREATE_W) {
    const pos = computeMorePosition(sidebarRect, navPos, innerWidth, width);
    const h = Math.max(0, Number(popHeight) || 0);
    const a = anchorRect || { top: EDGE, bottom: EDGE };
    let top = Math.round(a.bottom - h);
    top = Math.min(top, Math.round(innerHeight - h - EDGE));
    top = Math.max(EDGE, top);
    pos.top = top;
    return pos;
  }

  /** Nickname do próprio usuário, resolvido pelo resolvedor unificado de identidades. */
  function resolveSelfNickname(user, resolver) {
    if (!user) return "";
    const nick = String(user.nickname || "").trim();
    const name = String(user.name || "").trim();
    const email = String(user.email || "").trim();
    const fallback = nick || String(user.displayName || "").trim() || name || email;
    if (!resolver || typeof resolver.createContext !== "function" || typeof resolver.resolveDisplayName !== "function") return fallback;
    try {
      const ctx = resolver.createContext({
        participants: [{ userId: user.id || "", email, name, nickname: nick, displayName: nick || user.displayName || name }]
      });
      const resolved = String(resolver.resolveDisplayName(email || nick || name, ctx) || "").trim();
      return resolved || fallback;
    } catch {
      return fallback;
    }
  }

  /** Iniciais (até 2 letras) para o avatar. "PER" -> "PE", "Maria Souza" -> "MS". */
  function initialsOf(name) {
    const clean = String(name || "").replace(/@.*$/, "").trim();
    if (!clean) return "?";
    const parts = clean.split(/[\s._-]+/).filter(Boolean);
    const letters = parts.length > 1
      ? parts[0].charAt(0) + parts[parts.length - 1].charAt(0)
      : Array.from(parts[0] || clean).slice(0, 2).join("");
    return letters.toUpperCase();
  }

  /** Itens do menu "+ Criar" por modo (Bizagi e Ata só existem no Profissional). */
  function createMenuItems(mode) {
    const pro = mode === "professional";
    return [
      { id: "card", key: pro ? "dsb.newCard" : "dsb.newEvent", fb: pro ? "Novo Cartão" : "Novo Evento", ico: "card" },
      pro ? { id: "minute", key: "dsb.newMinute", fb: "Nova Ata de Reunião", ico: "minute" } : null,
      { id: "doc", key: "dsb.newDoc", fb: "Novo Documento", ico: "doc" },
      pro ? { id: "bizagi", key: "dsb.newBizagi", fb: "Novo Bizagi (Fluxograma)", ico: "flow" } : null,
      pro ? { id: "mindmap", key: "dsb.newMindmap", fb: "Novo Mapa Mental", ico: "mind" } : null,
      { id: "project", key: pro ? "dsb.newProject" : "dsb.newPlan", fb: pro ? "Novo Projeto" : "Novo Planejamento", ico: "folder" }
    ].filter(Boolean);
  }

  /** Itens do menu original reaproveitados no popover, por seção e nesta ordem. */
  const MENU_SECTIONS = {
    account: ["btnMenuPlans", "btnMenuParams", "btnMenuProfile", "btnMenuUserAdmin", "btnMenuAdmin"],
    project: ["btnShareTrip", "btnPrintReport", "btnMenuMobileExport", "btnMenuAllCards", "btnMenuArchivedCards", "btnMenuArchivedCols", "btnMenuSyncDrive", "btnMenuWhatsApp"]
  };

  const pure = { computeMorePosition, computeCreatePosition, resolveSelfNickname, initialsOf, createMenuItems, MENU_SECTIONS, DESK_MIN, POP_W };
  if (!root || !root.document) return Object.assign({ init() {} }, pure);

  /* ---------- Navegador ---------- */
  const doc = root.document;
  const $ = (s) => doc.querySelector(s);
  const byId = (id) => doc.getElementById(id);
  const t = (k, fb, vars) => (root.MyPlanI18n?.t ? root.MyPlanI18n.t(k, vars || null, fb) : fb);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const App = () => root.MyPlanAppearanceApi || null;

  const SVG = (inner, sz = 16) => `<svg class="mp-ico" viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  const ICO = {
    plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
    card: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10"/><path d="M7 13h6"/>',
    minute: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M8 13h8"/><path d="M8 17h5"/>',
    doc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M12 12v6"/><path d="M9 15h6"/>',
    flow: '<rect x="3" y="3" width="6" height="6" rx="1.5"/><rect x="15" y="15" width="6" height="6" rx="1.5"/><path d="M6 9v4a2 2 0 0 0 2 2h7"/><path d="M9 6h9a2 2 0 0 1 2 2v3"/>',
    mind: '<circle cx="12" cy="12" r="3"/><circle cx="4" cy="6" r="2"/><circle cx="20" cy="6" r="2"/><circle cx="4" cy="18" r="2"/><circle cx="20" cy="18" r="2"/><path d="M6 7l3.5 3"/><path d="M18 7l-3.5 3"/><path d="M6 17l3.5-3"/><path d="M18 17l-3.5-3"/>',
    folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/><path d="M12 10v6"/><path d="M9 13h6"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    palette: '<circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2a10 10 0 0 0 0 20 2 2 0 0 0 2-2v-.5a2 2 0 0 1 2-2h1.5A4.5 4.5 0 0 0 22 13 10 10 0 0 0 12 2Z"/>',
    globe: '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
    book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
    zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
    panelLeft: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/>',
    panelRight: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M15 4v16"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>'
  };

  let morePop = null;
  let createPop = null;
  let subPop = null;
  let subKind = "";
  let mounted = false;

  function navPos() { return doc.documentElement.getAttribute("data-nav-pos") || "left"; }
  function isDeskSidebar() {
    const p = navPos();
    return root.innerWidth >= DESK_MIN && (p === "left" || p === "right");
  }
  function appMode() {
    const m = App()?.getMode?.() || doc.documentElement.getAttribute("data-mode");
    return m === "professional" ? "professional" : "personal";
  }
  function portalRoot() {
    return root.MyPlanPortalLayer?.getRoot?.() || byId("myplan-portal-root") || (() => {
      const r = doc.createElement("div");
      r.id = "myplan-portal-root";
      doc.body.appendChild(r);
      return r;
    })();
  }
  function sidebarRect() { return (byId("appNavShell") || doc.body).getBoundingClientRect(); }
  function isShown(el) {
    if (!el || el.hidden || el.style.display === "none") return false;
    try { return root.getComputedStyle(el).display !== "none"; } catch { return true; }
  }
  function applyPos(el, pos) {
    el.style.top = `${pos.top}px`;
    el.style.width = `${pos.width}px`;
    if (pos.right != null) { el.style.right = `${pos.right}px`; el.style.left = "auto"; }
    else { el.style.left = `${pos.left}px`; el.style.right = "auto"; }
  }

  /* ---------- Rodapé: nickname ---------- */
  function refreshUserChip() {
    const chip = byId("btnSbUser");
    if (!chip) return;
    const u = root.FeriasApi?.getUser?.() || null;
    const nick = u ? resolveSelfNickname(u, root.MyPlanIdentityResolver) : t("dsb.offline", "Modo Offline");
    const ini = byId("sbUserInitials");
    const lbl = byId("sbUserNick");
    if (ini) ini.textContent = initialsOf(nick);
    if (lbl) lbl.textContent = nick;
    const tip = u ? t("nav.menu.profile", "Meu Perfil & Credenciais") : t("auth.goLogin", "Entrar / Criar conta");
    chip.title = `${nick} — ${tip}`;
    chip.setAttribute("aria-label", `${nick} — ${tip}`);
    chip.dataset.sbTip = nick;
  }

  /* ---------- Menu "+ Criar" ---------- */
  function runCreate(id) {
    closeAll();
    if (id === "card") return byId("btnAdd")?.click();
    if (id === "minute") return byId("btnAddMinuteTop")?.click();
    if (id === "doc") return root.MyPlanDocEditor?.openNew?.({});
    if (id === "project") return byId("btnNewTrip")?.click();
    if (id === "mindmap") {
      const loader = root.MyPlanMindmapLoader;
      if (!loader?.load) return byId("tab-pro-mindmap")?.click();
      return loader.load().then(m => {
        if (m?.createBlank) m.createBlank();
        else byId("tab-pro-mindmap")?.click();
      });
    }
    if (id === "bizagi") {
      const loader = root.MyPlanBizagiLoader;
      if (!loader?.load) return byId("tab-pro-bizagi")?.click();
      return loader.load().then(m => {
        if (m?.createBlank) m.createBlank();
        else byId("tab-pro-bizagi")?.click();
      });
    }
    return undefined;
  }

  function openCreate() {
    closeAll();
    const btn = byId("btnSbCreate");
    const pop = doc.createElement("div");
    pop.className = "dsb-pop dsb-create-pop";
    pop.id = "dsbCreatePop";
    pop.setAttribute("role", "menu");
    pop.setAttribute("aria-label", t("dsb.create", "Criar"));
    pop.innerHTML = `<div class="dsb-pop-title">${esc(t("dsb.createTitle", "Criar novo"))}</div>` +
      createMenuItems(appMode()).map(it => `<button type="button" class="dsb-item" role="menuitem" data-dsb-create="${it.id}">${SVG(ICO[it.ico], 16)}<span>${esc(t(it.key, it.fb))}</span></button>`).join("");
    portalRoot().appendChild(pop);
    pop.querySelectorAll("[data-dsb-create]").forEach(b => { b.onclick = (e) => { e.stopPropagation(); runCreate(b.dataset.dsbCreate); }; });
    createPop = pop;
    btn?.setAttribute("aria-expanded", "true");
    positionCreate();
    root.requestAnimationFrame?.(() => pop.querySelector("button")?.focus({ preventScroll: true }));
  }
  function positionCreate() {
    if (!createPop) return;
    const btn = byId("btnSbCreate");
    const h = createPop.getBoundingClientRect().height;
    applyPos(createPop, computeCreatePosition(sidebarRect(), btn?.getBoundingClientRect(), navPos(), root.innerWidth, root.innerHeight, h));
  }

  /* ---------- Popover "..." ---------- */
  function proxyItem(id) {
    const el = byId(id);
    if (!el || !isShown(el)) return "";
    const danger = el.classList.contains("danger") ? " is-danger" : "";
    let inner = el.innerHTML;
    if (!el.querySelector("svg")) inner = `<span class="dsb-ico-gap" aria-hidden="true"></span><span>${esc(el.textContent.trim())}</span>`;
    return `<button type="button" class="dsb-item${danger}" role="menuitem" data-dsb-proxy="${esc(id)}">${inner}</button>`;
  }
  function remainingMenuIds() {
    const menu = byId("menu");
    if (!menu) return [];
    const used = new Set([...MENU_SECTIONS.account, ...MENU_SECTIONS.project]);
    return [...menu.querySelectorAll("button[id]")].map(b => b.id).filter(id => !used.has(id));
  }
  function roleLabel(u) {
    if (!u) return "";
    if (u.isSuperAdmin) return "Super Admin";
    if (u.isAdmin) return "Admin";
    return t("dsb.roleUser", "Usuário");
  }

  function moreHtml() {
    const A = App();
    const u = root.FeriasApi?.getUser?.() || null;
    const nick = u ? resolveSelfNickname(u, root.MyPlanIdentityResolver) : t("dsb.offline", "Modo Offline");
    const syncStatus = byId("syncBadge")?.getAttribute("data-status") || "synced";
    const syncTxt = (byId("syncText")?.textContent || t("common.syncSynced", "Sincronizado na nuvem")).trim();
    const dark = A?.isDark ? A.isDark() : doc.documentElement.getAttribute("data-theme") !== "light";
    const style = A?.getUiStyle?.() || "default";
    const loc = root.MyPlanI18n?.getLocaleInfo?.() || { shortCode: "PT" };
    const auto = Boolean(A?.getLayout?.().autoCollapseHeavy);
    const side = navPos() === "right" ? "right" : "left";
    const sideTxt = side === "right" ? t("nav.posRight", "Lateral Dir.") : t("nav.posLeft", "Lateral Esq.");
    const themeTip = t("dsb.themeTip", "Alternar Dia / Noite");
    const styleTip = t("dsb.styleTip", "Estilo Visual");
    const langTip = t("dsb.langTip", "Idioma / Language");
    const guideTip = t("dsb.guideTip", "Guia / Manual");

    const sec = (ids) => ids.map(proxyItem).filter(Boolean).join("");
    const more = remainingMenuIds().map(proxyItem).filter(Boolean).join("");
    const role = roleLabel(u);

    return `
      <div class="dsb-pop-head">
        <span class="dsb-avatar dsb-avatar-lg" aria-hidden="true">${esc(initialsOf(nick))}</span>
        <div class="dsb-head-txt">
          <strong>${esc(nick)}${role ? ` <span class="dsb-role">· ${esc(role)}</span>` : ""}</strong>
          ${u?.email ? `<span class="dsb-email">${esc(u.email)}</span>` : ""}
          <span class="dsb-sync" data-status="${esc(syncStatus)}"><span class="dsb-sync-dot" aria-hidden="true"></span>${esc(syncTxt)}</span>
        </div>
      </div>
      <div class="dsb-row-a" role="group" aria-label="${esc(t("dsb.prefs", "Preferências"))}">
        <button type="button" class="dsb-ibtn${dark ? " is-active" : ""}" data-dsb-act="theme" aria-pressed="${dark}" title="${esc(themeTip)}" aria-label="${esc(themeTip)}">${SVG(dark ? ICO.moon : ICO.sun, 17)}<span>${esc(dark ? t("dsb.night", "Noite") : t("dsb.day", "Dia"))}</span></button>
        <button type="button" class="dsb-ibtn${style !== "default" ? " is-active" : ""}${subKind === "style" ? " is-open" : ""}" data-dsb-act="style" aria-haspopup="menu" aria-expanded="${subKind === "style"}" title="${esc(styleTip)}" aria-label="${esc(styleTip)}">${SVG(ICO.palette, 17)}<span>${esc(t("dsb.style", "Estilo"))}</span></button>
        <button type="button" class="dsb-ibtn is-active${subKind === "lang" ? " is-open" : ""}" data-dsb-act="lang" aria-haspopup="menu" aria-expanded="${subKind === "lang"}" title="${esc(langTip)}" aria-label="${esc(langTip)}">${SVG(ICO.globe, 17)}<span>${esc(loc.shortCode || "PT")}</span></button>
        <button type="button" class="dsb-ibtn" data-dsb-act="guide" title="${esc(guideTip)}" aria-label="${esc(guideTip)}">${SVG(ICO.book, 17)}<span>${esc(t("dsb.guide", "Guia"))}</span></button>
      </div>
      <div class="dsb-row-b">
        <button type="button" class="dsb-pill${auto ? " is-on" : ""}" data-dsb-act="auto" aria-pressed="${auto}" title="${esc(t("appearance.autoCollapseSub", "Recolhe automaticamente ao abrir Gantt, Calendário Anual ou Mapa"))}">${SVG(ICO.zap, 14)}<span>${esc(t("nav.autoCollapse", "Auto-recolher"))}</span><em>${auto ? "ON" : "OFF"}</em></button>
        <button type="button" class="dsb-pill" data-dsb-act="side" title="${esc(t("dsb.sideTip", "Alternar entre Lateral Esquerda e Lateral Direita"))}">${SVG(side === "right" ? ICO.panelRight : ICO.panelLeft, 14)}<span>${esc(sideTxt)}</span></button>
      </div>
      <hr class="dsb-sep">
      ${sec(MENU_SECTIONS.account)}
      <hr class="dsb-sep">
      ${sec(MENU_SECTIONS.project)}
      ${more ? `<details class="dsb-more-acc"><summary>${SVG(ICO.chevron, 14)}<span>${esc(t("dsb.moreActions", "Mais ações"))}</span></summary><div class="dsb-more-body">${more}</div></details>` : ""}`;
  }

  function bindMore(pop) {
    pop.querySelectorAll("[data-dsb-proxy]").forEach(b => {
      b.onclick = (e) => {
        e.stopPropagation();
        const target = byId(b.dataset.dsbProxy);
        closeAll();
        target?.click();
      };
    });
    pop.querySelectorAll("[data-dsb-act]").forEach(b => {
      b.onclick = (e) => {
        e.stopPropagation();
        const act = b.dataset.dsbAct;
        const A = App();
        if (act === "theme") { (A?.toggleTheme ? A.toggleTheme() : byId("btnTheme")?.click()); renderMore(); }
        else if (act === "style") toggleSub("style", b);
        else if (act === "lang") toggleSub("lang", b);
        else if (act === "guide") { closeAll(); byId("btnTopLearnMore")?.click(); }
        else if (act === "auto") { A?.toggleAutoCollapse?.(); renderMore(); }
        else if (act === "side") { A?.setNavPosition?.(navPos() === "right" ? "left" : "right"); renderMore(); }
      };
    });
  }

  function renderMore() {
    if (!morePop) return;
    const scroll = morePop.scrollTop;
    const openAcc = morePop.querySelector(".dsb-more-acc")?.open;
    morePop.innerHTML = moreHtml();
    const acc = morePop.querySelector(".dsb-more-acc");
    if (acc && openAcc) acc.open = true;
    bindMore(morePop);
    morePop.scrollTop = scroll;
    positionMore();
    if (subPop) positionSub();
  }

  function openMore() {
    closeAll();
    const pop = doc.createElement("div");
    pop.className = "dsb-pop dsb-more-pop";
    pop.id = "dsbMorePop";
    pop.setAttribute("role", "menu");
    pop.setAttribute("aria-label", t("dsb.moreTitle", "Mais opções"));
    portalRoot().appendChild(pop);
    morePop = pop;
    App()?.setLayoutFrozen?.(true);
    byId("btnMenu")?.setAttribute("aria-expanded", "true");
    renderMore();
    root.requestAnimationFrame?.(() => pop.querySelector("button")?.focus({ preventScroll: true }));
  }
  function positionMore() {
    if (!morePop) return;
    applyPos(morePop, computeMorePosition(sidebarRect(), navPos(), root.innerWidth));
  }

  /* ---------- Sub-popovers: Estilo Visual e Idioma ---------- */
  function subHtml(kind) {
    if (kind === "lang") {
      const cur = root.MyPlanI18n?.getLang?.() || "pt-BR";
      return (root.MyPlanI18n?.SUPPORTED_LOCALES || []).map(l => {
        const on = l.code === cur;
        return `<button type="button" class="dsb-item dsb-opt${on ? " is-active" : ""}" role="menuitemradio" aria-checked="${on}" data-dsb-lang="${esc(l.code)}"><span class="dsb-code">${esc(l.shortCode)}</span><span>${esc(l.nativeName)}</span>${on ? SVG(ICO.check, 15) : ""}</button>`;
      }).join("");
    }
    const A = App();
    const cur = A?.getUiStyle?.() || "default";
    return (A?.getUiStyles?.() || []).map(s => {
      const on = s.id === cur;
      const dots = Array.isArray(s.swatches) && s.swatches.length
        ? `<span class="dsb-swatches" aria-hidden="true">${s.swatches.map(c => `<i style="background:${esc(c)}"></i>`).join("")}</span>` : "";
      return `<button type="button" class="dsb-item dsb-opt${on ? " is-active" : ""}" role="menuitemradio" aria-checked="${on}" data-dsb-style="${esc(s.id)}" title="${esc(s.desc)}"><span class="dsb-opt-name">${esc(s.name)}</span>${dots}${on ? SVG(ICO.check, 15) : ""}</button>`;
    }).join("");
  }
  function toggleSub(kind, anchor) {
    if (subPop && subKind === kind) { closeSub(); renderMore(); return; }
    closeSub();
    subKind = kind;
    const sp = doc.createElement("div");
    sp.className = "dsb-pop dsb-sub-pop";
    sp.id = "dsbSubPop";
    if (kind === "lang") sp.setAttribute("data-i18n-skip", "");
    sp.setAttribute("role", "menu");
    sp.setAttribute("aria-label", kind === "lang" ? t("dsb.langTip", "Idioma / Language") : t("dsb.styleTip", "Estilo Visual"));
    sp.innerHTML = `<div class="dsb-pop-title">${esc(kind === "lang" ? t("dsb.langTip", "Idioma / Language") : t("dsb.styleTip", "Estilo Visual"))}</div>${subHtml(kind)}`;
    portalRoot().appendChild(sp);
    subPop = sp;
    sp.querySelectorAll("[data-dsb-lang]").forEach(b => {
      b.onclick = async (e) => {
        e.stopPropagation();
        const code = b.dataset.dsbLang;
        closeSub();
        await root.MyPlanI18n?.setLang?.(code, { persist: true });
        renderMore();
      };
    });
    bindStyleOptions();
    renderMore();
    anchor = morePop?.querySelector(`[data-dsb-act="${kind}"]`) || anchor;
    positionSub(anchor);
  }
  /* Estilo: aplica sem fechar o sub-popover, para comparar estilos em sequência. */
  function bindStyleOptions() {
    if (!subPop) return;
    subPop.querySelectorAll("[data-dsb-style]").forEach(b => {
      b.onclick = (e) => {
        e.stopPropagation();
        App()?.applyUiStyle?.(b.dataset.dsbStyle);
        subPop.innerHTML = `<div class="dsb-pop-title">${esc(t("dsb.styleTip", "Estilo Visual"))}</div>${subHtml("style")}`;
        bindStyleOptions();
        renderMore();
      };
    });
  }
  function positionSub(anchor) {
    if (!subPop || !morePop) return;
    const a = (anchor || morePop.querySelector(`[data-dsb-act="${subKind}"]`))?.getBoundingClientRect();
    const p = morePop.getBoundingClientRect();
    const w = 250;
    const h = subPop.getBoundingClientRect().height;
    const vw = root.innerWidth;
    const vh = root.innerHeight;
    // Ao lado do popover principal (lado oposto à sidebar); se não couber, sobrepõe abaixo do botão.
    let left = navPos() === "right" ? p.left - GAP - w : p.right + GAP;
    if (left < GAP || left + w > vw - GAP) left = Math.min(Math.max(GAP, p.left + 12), vw - w - GAP);
    let top = a ? a.top : p.top;
    if (top + h > vh - EDGE) top = Math.max(EDGE, vh - h - EDGE);
    subPop.style.left = `${Math.round(left)}px`;
    subPop.style.top = `${Math.round(top)}px`;
    subPop.style.width = `${w}px`;
  }
  function closeSub() {
    subPop?.remove();
    subPop = null;
    subKind = "";
  }

  /* ---------- Fechamento ---------- */
  function closeAll() {
    closeSub();
    if (createPop) {
      createPop.remove();
      createPop = null;
      byId("btnSbCreate")?.setAttribute("aria-expanded", "false");
    }
    if (morePop) {
      morePop.remove();
      morePop = null;
      byId("btnMenu")?.setAttribute("aria-expanded", "false");
      App()?.setLayoutFrozen?.(false);
    }
  }
  function isOpen() { return Boolean(morePop || createPop); }

  /* ---------- Montagem ---------- */
  function onClickCapture(e) {
    const tgt = e.target;
    if (!tgt || !tgt.closest) return;
    const menuBtn = tgt.closest("#btnMenu");
    const createBtn = tgt.closest("#btnSbCreate");
    const userBtn = tgt.closest("#btnSbUser");
    if (!menuBtn && !createBtn && !userBtn) return;
    if (!isDeskSidebar()) return; // mobile/tablet/topo: comportamento original intacto
    e.preventDefault();
    e.stopImmediatePropagation();
    if (menuBtn) { if (morePop) closeAll(); else openMore(); return; }
    if (createBtn) { if (createPop) closeAll(); else openCreate(); return; }
    if (userBtn) {
      closeAll();
      if (!root.FeriasApi?.getUser?.() && root.MyPlanOpenLogin) { root.MyPlanOpenLogin(); return; }
      byId("btnMenuProfile")?.click();
    }
  }
  function onPointerDown(e) {
    if (!isOpen()) return;
    const tgt = e.target;
    if ([morePop, createPop, subPop].some(p => p && p.contains(tgt))) return;
    if (tgt.closest?.("#btnMenu, #btnSbCreate")) return;
    closeAll();
  }

  function init() {
    if (mounted) return;
    mounted = true;
    root.addEventListener("click", onClickCapture, true);
    doc.addEventListener("pointerdown", onPointerDown, true);
    doc.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || !isOpen()) return;
      if (subPop) { closeSub(); renderMore(); return; }
      const back = morePop ? byId("btnMenu") : byId("btnSbCreate");
      closeAll();
      back?.focus?.();
    });
    root.addEventListener("resize", () => {
      if (!isOpen()) return;
      if (!isDeskSidebar()) return closeAll();
      positionMore();
      positionCreate();
      positionSub();
    }, { passive: true });
    root.addEventListener("myplan:langchange", () => { refreshUserChip(); if (morePop) renderMore(); });
    // Re-ancora quando a largura da sidebar muda (animação de recolher/expandir, Lateral Esq./Dir.)
    const shell = byId("appNavShell");
    const reanchor = () => {
      if (!isOpen()) return;
      positionMore();
      positionCreate();
      positionSub();
    };
    if (shell && typeof root.ResizeObserver === "function") new root.ResizeObserver(reanchor).observe(shell);
    shell?.addEventListener("transitionend", reanchor);
    const go = () => refreshUserChip();
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", go);
    else go();
  }

  return Object.assign({
    init,
    refresh: () => { refreshUserChip(); if (morePop) renderMore(); },
    close: closeAll,
    isOpen,
    isDeskSidebar,
    openMore,
    openCreate
  }, pure);
});
