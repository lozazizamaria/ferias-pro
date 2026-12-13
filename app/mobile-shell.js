/* ============================================================================
   Ziza — Shell Mobile (v100)
   Carregado sob demanda (≤768px). Barra inferior com 4 destinos + "Mais",
   FAB "+" e gaveta (bottom sheet) com os demais destinos e ações rápidas.
   Não duplica lógica: cada botão apenas aciona o controle original do app.
   ============================================================================ */
(function () {
  "use strict";
  if (window.MyPlanMobileShell) return;

  const MQ = window.matchMedia("(max-width: 768px)");
  const MAX_PRIMARY = 4;
  const esc = (s) => (window.MyPlanUtils?.esc ? window.MyPlanUtils.esc(s) : String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])));
  const t = (k, fb) => (window.MyPlanI18n?.t ? window.MyPlanI18n.t(`mshell.${k}`, undefined, fb) : fb);
  const SVG = (inner, sz = 22) => `<svg class="mp-ico" viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  const ICO = {
    more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
    plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    swap: '<path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/>',
    sparkles: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>',
    globe: '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
    book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
    minute: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/>',
    cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>'
  };

  let bar = null;
  let fab = null;
  let sheet = null;
  let observer = null;
  let active = false;

  function activeNav() {
    const pro = document.getElementById("tabsPro");
    if (pro && !pro.hidden) return pro;
    return document.getElementById("tabs");
  }

  function navTabs() {
    const nav = activeNav();
    if (!nav) return [];
    return [...nav.querySelectorAll("button.tab")].filter(b => !b.hidden && b.style.display !== "none");
  }

  const BADGE_SEL = '[class*="badge"], [class*="count"], .pill';
  function tabLabel(btn) {
    const clone = btn.cloneNode(true);
    clone.querySelectorAll(BADGE_SEL).forEach(n => n.remove());
    return (clone.textContent || btn.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim();
  }
  function tabBadge(btn) {
    const b = btn.querySelector(BADGE_SEL);
    const txt = b && !b.hidden ? b.textContent.trim() : "";
    return txt ? `<em class="mb-badge">${esc(txt)}</em>` : "";
  }

  function tabIcon(btn) {
    const svg = btn.querySelector("svg");
    if (!svg) return SVG(ICO.more);
    const clone = svg.cloneNode(true);
    clone.setAttribute("width", "22");
    clone.setAttribute("height", "22");
    clone.setAttribute("stroke-width", "1.75");
    return clone.outerHTML;
  }

  function renderBar() {
    if (!bar) return;
    const tabs = navTabs();
    const primary = tabs.slice(0, MAX_PRIMARY);
    const activeTab = tabs.find(b => b.classList.contains("active"));
    const moreActive = Boolean(activeTab && !primary.includes(activeTab));
    bar.innerHTML = primary.map((b, i) => {
      const on = b === activeTab;
      return `<button type="button" class="mb-tab${on ? " active" : ""}" data-mb-idx="${i}" ${on ? 'aria-current="page"' : ""}>${tabIcon(b)}<span>${esc(tabLabel(b))}</span>${tabBadge(b)}</button>`;
    }).join("") + `<button type="button" class="mb-tab${moreActive ? " active" : ""}" data-mb-more aria-haspopup="dialog" aria-expanded="${sheet?.open ? "true" : "false"}">${SVG(ICO.more)}<span>${esc(moreActive ? tabLabel(activeTab) : t("more", "Mais"))}</span></button>`;
    bar.querySelectorAll("[data-mb-idx]").forEach(el => {
      el.onclick = () => { primary[Number(el.dataset.mbIdx)]?.click(); scheduleRender(); };
    });
    const moreBtn = bar.querySelector("[data-mb-more]");
    if (moreBtn) moreBtn.onclick = openSheet;
    if (fab) {
      const lbl = (document.getElementById("btnAddLabel")?.textContent || t("add", "Adicionar")).trim();
      fab.setAttribute("aria-label", lbl);
      fab.title = lbl;
    }
  }

  let raf = 0;
  function scheduleRender() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(renderBar);
  }

  function quickActions() {
    const items = [];
    const push = (id, icon, fallbackLabel, opts = {}) => {
      const el = document.getElementById(id);
      if (!el || (el.hidden && !opts.allowHidden)) return;
      const lbl = (opts.label || el.getAttribute("aria-label") || el.title || el.textContent || fallbackLabel).replace(/\s+/g, " ").trim() || fallbackLabel;
      items.push({ el, icon, label: lbl });
    };
    const modeBtn = document.getElementById("btnModeSwitch");
    if (modeBtn) items.push({ el: modeBtn, icon: ICO.swap, label: (modeBtn.querySelector(".mode-switch-full")?.textContent || modeBtn.textContent || "").trim() });
    push("btnAiPlan", ICO.sparkles, t("ai", "Planejar com IA"), { label: document.getElementById("btnAiPlan")?.title });
    push("btnAddMinuteTop", ICO.minute, t("minute", "Nova Ata"), { label: document.getElementById("btnAddMinuteTop")?.title });
    push("btnTopLang", ICO.globe, t("language", "Idioma"), { label: t("language", "Idioma") });
    push("btnTheme", ICO.sun, t("theme", "Dia / Noite"), { label: t("theme", "Dia / Noite") });
    push("syncBadge", ICO.cloud, t("sync", "Sincronização"), { label: t("sync", "Sincronização") });
    const learn = document.getElementById("btnTopLearnMore");
    if (learn) items.push({ el: learn, icon: ICO.book, label: t("learn", "Como usar") });
    return items.filter(i => i.label);
  }

  function ensureSheet() {
    if (sheet) return sheet;
    sheet = document.createElement("dialog");
    sheet.className = "mb-sheet";
    sheet.setAttribute("aria-labelledby", "mbSheetTitle");
    sheet.addEventListener("click", e => { if (e.target === sheet) sheet.close(); });
    sheet.addEventListener("close", () => scheduleRender());
    document.body.appendChild(sheet);
    return sheet;
  }

  function openSheet() {
    const dlg = ensureSheet();
    const tabs = navTabs();
    const rest = tabs.slice(MAX_PRIMARY);
    const actions = quickActions();
    dlg.innerHTML = `
      <div class="mb-sheet-handle" aria-hidden="true"><span></span></div>
      <div class="mb-sheet-head">
        <h2 id="mbSheetTitle">${esc(t("moreTitle", "Mais opções"))}</h2>
        <button type="button" class="mb-sheet-close" data-mb-close aria-label="${esc(t("close", "Fechar"))}">${SVG(ICO.close, 20)}</button>
      </div>
      ${rest.length ? `<p class="mb-sheet-sec">${esc(t("destinations", "Destinos"))}</p>
      <div class="mb-sheet-grid">${rest.map((b, i) => `<button type="button" class="mb-sheet-item${b.classList.contains("active") ? " active" : ""}" data-mb-rest="${i}">${tabIcon(b)}<span>${esc(tabLabel(b))}</span>${tabBadge(b)}</button>`).join("")}</div>` : ""}
      ${actions.length ? `<p class="mb-sheet-sec">${esc(t("quick", "Ações rápidas"))}</p>
      <div class="mb-sheet-list">${actions.map((a, i) => `<button type="button" class="mb-sheet-row" data-mb-act="${i}">${SVG(a.icon, 20)}<span>${esc(a.label)}</span></button>`).join("")}</div>` : ""}
    `;
    dlg.querySelector("[data-mb-close]").onclick = () => dlg.close();
    dlg.querySelectorAll("[data-mb-rest]").forEach(el => {
      el.onclick = () => { dlg.close(); rest[Number(el.dataset.mbRest)]?.click(); scheduleRender(); };
    });
    dlg.querySelectorAll("[data-mb-act]").forEach(el => {
      el.onclick = () => { dlg.close(); actions[Number(el.dataset.mbAct)]?.el.click(); };
    });
    try { window.MyPlanNova?.decorateSheet?.(dlg); } catch { /* visual Nova opcional */ }
    if (!dlg.open) dlg.showModal();
    scheduleRender();
  }

  function mount() {
    if (active) return;
    active = true;
    document.body.classList.add("mb-shell");
    bar = document.createElement("nav");
    bar.className = "mb-tabbar";
    bar.setAttribute("aria-label", t("navLabel", "Navegação principal"));
    document.body.appendChild(bar);
    fab = document.createElement("button");
    fab.type = "button";
    fab.className = "mb-fab";
    fab.innerHTML = SVG(ICO.plus, 26);
    fab.onclick = () => document.getElementById("btnAdd")?.click();
    document.body.appendChild(fab);
    observer = new MutationObserver(scheduleRender);
    ["tabs", "tabsPro"].forEach(id => {
      const n = document.getElementById(id);
      if (n) observer.observe(n, { attributes: true, subtree: true, attributeFilter: ["class", "hidden", "style"] });
    });
    const addLbl = document.getElementById("btnAddLabel");
    if (addLbl) observer.observe(addLbl, { childList: true, characterData: true, subtree: true });
    window.addEventListener("myplan:langchange", scheduleRender);
    document.addEventListener("myplan:i18n", scheduleRender);
    renderBar();
  }

  function unmount() {
    if (!active) return;
    active = false;
    document.body.classList.remove("mb-shell");
    observer?.disconnect();
    observer = null;
    bar?.remove();
    fab?.remove();
    if (sheet?.open) sheet.close();
    bar = null;
    fab = null;
  }

  function sync() {
    // Só no app principal (páginas públicas/ajuda não têm navegação por abas)
    if (MQ.matches && document.getElementById("tabs")) mount();
    else unmount();
  }
  /* v149: teclado virtual aberto — esconde barra inferior e "+" e dá espaço
     extra no fim da rolagem, para alcançar os últimos campos e o "Salvar"
     (ex.: nova regra em Gestão › Automações). No Android o viewport já
     encolhe (interactive-widget=resizes-content); no iPhone usamos o
     visualViewport para medir a área coberta pelo teclado. */
  const TYPING_SEL = 'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="range"]):not([type="color"]):not([type="file"]), textarea, [contenteditable="true"]';
  let fullH = window.innerHeight;
  function keyboardCheck() {
    const vv = window.visualViewport;
    const ae = document.activeElement;
    const typing = Boolean(ae && ae.matches?.(TYPING_SEL));
    if (!typing) fullH = Math.max(window.innerHeight, vv ? vv.height : 0);
    const visible = vv ? vv.height : window.innerHeight;
    const open = active && typing && visible < fullH * 0.8;
    const inset = open && vv ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0;
    document.documentElement.classList.toggle("kb-open", open);
    document.documentElement.style.setProperty("--kb-inset", `${inset}px`);
    // v154: mantém o campo em foco visível acima do teclado (checklist, buscas, formulários)
    if (open && ae && ae !== kbLastScrolled) {
      kbLastScrolled = ae;
      requestAnimationFrame(() => { try { ae.scrollIntoView({ block: "center", inline: "nearest" }); } catch {} });
    }
    if (!open) kbLastScrolled = null;
  }
  let kbLastScrolled = null;
  let kbTimer = 0;
  const scheduleKb = () => { clearTimeout(kbTimer); kbTimer = setTimeout(keyboardCheck, 60); };
  window.visualViewport?.addEventListener("resize", scheduleKb, { passive: true });
  document.addEventListener("focusin", scheduleKb, true);
  document.addEventListener("focusout", () => setTimeout(keyboardCheck, 120), true);
  window.addEventListener("orientationchange", () => { fullH = 0; setTimeout(keyboardCheck, 300); });

  MQ.addEventListener?.("change", sync);
  let resizeTimer = 0;
  window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(sync, 150); }, { passive: true });
  sync();

  window.MyPlanMobileShell = { mount, unmount, refresh: scheduleRender, openSheet };
})();
