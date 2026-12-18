/* ==========================================================================
   Ziza — Camada Global de Portais (v105)
   Regra arquitetural: TODO menu suspenso, popover ou dropdown é movido
   (portado) para #myplan-portal-root — filho direto de <body> — enquanto
   estiver aberto, com position: fixed e auto-ajuste de borda (flip/shift).
   Assim nenhum menu fica preso em stacking context de pai com overflow,
   transform, backdrop-filter ou z-index menor.

   Uso direto:   MyPlanPortalLayer.openFloatingMenu(triggerEl, menuEl, opts)
   Uso indireto: os seletores registrados abaixo são portados automaticamente
                 quando perdem [hidden] ou ganham a classe de abertura — as
                 chamadas antigas (panel.hidden = false) continuam valendo.
   ========================================================================== */
(function (root) {
  "use strict";

  const ROOT_ID = "myplan-portal-root";
  const MOBILE_MAX = 720;
  const GAP = 6;
  const EDGE = 8;

  /* Seletores geridos automaticamente.
     hostClass replica no wrapper as classes que o código legado procura com
     closest() (ex.: ".gantt-pop-host"), mantendo "clique dentro" funcionando. */
  const REGISTRY = [
    { sel: ".gantt-pop-panel", hostClass: "gantt-pop-host", trigger: ".gantt-pop-trigger", mode: "hidden" },
    { sel: ".msel-menu", hostClass: "msel open", trigger: ".msel-trigger, button", mode: "hidden", align: "auto" },
    { sel: "[data-unif-cal-menu]", hostClass: "unif-cal-host", trigger: "[data-unif-cal-trig]", mode: "hidden" },
    { sel: ".pm-dd-menu", hostClass: "pm-dd-host", trigger: ".pm-dd-trigger, button", mode: "hidden", align: "right" },
    { sel: ".pro-ico-dd-menu", hostClass: "pro-ico-dd-host", trigger: "button", mode: "hidden" },
    { sel: "#ctxProjectMenu", hostClass: "ctx-crumb-host", trigger: "#ctxProjectBtn", mode: "hidden" },
    { sel: "#menu", hostClass: "dropdown", trigger: "#btnMenu", mode: "class", openClass: "open", align: "right" }
  ];

  let portalRoot = null;
  const open = new Set();      // menus portados no momento
  let listening = false;

  function getRoot() {
    if (portalRoot && portalRoot.isConnected) return portalRoot;
    portalRoot = document.getElementById(ROOT_ID);
    if (!portalRoot) {
      portalRoot = document.createElement("div");
      portalRoot.id = ROOT_ID;
      document.body.appendChild(portalRoot);
    } else if (portalRoot.parentNode !== document.body) {
      document.body.appendChild(portalRoot);
    }
    return portalRoot;
  }

  const isVisible = (el, cfg) => (cfg && cfg.mode === "class" ? el.classList.contains(cfg.openClass || "open") : !el.hidden);

  /* O gatilho está dentro de uma barra vertical (sidebar esquerda/direita)?
     Medido pela geometria real — alta e estreita — e não por breakpoint ou
     atributo, para valer em qualquer tela, zoom ou densidade de pixels. */
  const VERTICAL_BAR_SEL = ".topbar, .sidebar, .app-sidebar, [data-portal-side]";
  function isVerticalBarTrigger(trigger, vw, vh) {
    if (!trigger || !trigger.closest) return false;
    const host = trigger.closest(VERTICAL_BAR_SEL);
    if (!host) return false;
    const hr = host.getBoundingClientRect();
    if (!hr.width || !hr.height) return false;
    return hr.height >= vh * 0.6 && hr.width <= vw * 0.42;
  }
  const matchCfg = el => REGISTRY.find(c => { try { return el.matches(c.sel); } catch { return false; } }) || null;

  function findTrigger(menu, cfg, explicit) {
    if (explicit) return explicit;
    const sel = cfg && cfg.trigger;
    if (!sel) return null;
    const anchor = menu.__portal ? menu.__portal.placeholder.parentNode : menu.parentNode;
    if (!anchor) return null;
    return anchor.querySelector(sel)
      || anchor.parentElement?.querySelector(sel)
      || document.querySelector(sel.startsWith("#") ? sel : "");
  }

  /** Move o menu para a camada de portais (idempotente). */
  function portIn(menu, trigger, cfg) {
    if (!menu || menu.__portal) return menu && menu.__portal;
    const parent = menu.parentNode;
    if (!parent) return null;
    const placeholder = document.createComment("myplan-portal");
    parent.insertBefore(placeholder, menu);
    const wrapper = document.createElement("div");
    wrapper.className = "myplan-portal-item" + (cfg?.hostClass ? " " + cfg.hostClass : "");
    wrapper.appendChild(menu);
    // Diálogos modais vivem na top layer do navegador: um menu portado para o
    // <body> ficaria atrás deles. Nesse caso o portal é o próprio <dialog>.
    const hostDialog = parent.closest ? parent.closest("dialog[open]") : null;
    if (hostDialog) {
      wrapper.classList.add("in-modal");
      hostDialog.appendChild(wrapper);
    } else {
      getRoot().appendChild(wrapper);
    }
    menu.__portal = { placeholder, wrapper, trigger: trigger || null, cfg: cfg || null, inModal: Boolean(hostDialog) };
    open.add(menu);
    ensureListeners();
    position(menu);
    return menu.__portal;
  }

  /** Devolve o menu ao lugar original. */
  function portOut(menu) {
    const p = menu && menu.__portal;
    if (!p) return;
    delete menu.__portal;
    open.delete(menu);
    menu.style.removeProperty("max-height");
    try {
      if (p.placeholder.parentNode) p.placeholder.parentNode.replaceChild(menu, p.placeholder);
      else p.wrapper.parentNode?.removeChild(menu);
    } catch {}
    p.wrapper.remove();
    if (p.trigger && p.trigger.hasAttribute("aria-expanded")) p.trigger.setAttribute("aria-expanded", "false");
  }

  /** Posiciona com flip (acima/abaixo) e shift (dentro da viewport). */
  function position(menu) {
    const p = menu && menu.__portal;
    if (!p) return;
    const { wrapper, trigger, cfg } = p;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (!trigger || !trigger.isConnected) return;
    const r = trigger.getBoundingClientRect();
    if (!r.width && !r.height) return;

    wrapper.style.visibility = "hidden";
    wrapper.style.top = "0px";
    wrapper.style.left = "0px";
    wrapper.style.maxHeight = "";
    menu.style.removeProperty("max-height");

    if (vw <= MOBILE_MAX) {
      wrapper.classList.add("is-mobile");
      const w = Math.min(vw - EDGE * 2, 420);
      wrapper.style.width = `${w}px`;
      const h = wrapper.offsetHeight;
      let left = Math.round(r.left + r.width / 2 - w / 2);
      left = Math.max(EDGE, Math.min(left, vw - w - EDGE));
      let top = Math.round(r.bottom + GAP);
      if (top + h > vh - EDGE) {
        const above = Math.round(r.top - GAP - h);
        top = above >= EDGE ? above : Math.max(EDGE, vh - h - EDGE);
      }
      const maxH = Math.max(160, vh - top - EDGE);
      menu.style.maxHeight = `${Math.min(maxH, Math.round(vh * 0.75))}px`;
      wrapper.style.left = `${left}px`;
      wrapper.style.top = `${top}px`;
    } else {
      wrapper.classList.remove("is-mobile");
      wrapper.style.width = "";
      const w = wrapper.offsetWidth;
      const h = wrapper.offsetHeight;
      const fitsBelow = r.bottom + GAP + h <= vh - EDGE;
      const fitsAbove = r.top - GAP - h >= EDGE;
      const roomRight = vw - EDGE - (r.right + GAP);
      const roomLeft = (r.left - GAP) - EDGE;
      const canSide = w <= roomRight || w <= roomLeft;
      let left;
      let top;

      /* Abertura lateral: obrigatória quando o gatilho vive numa barra
         vertical (sidebar esquerda/direita) e usada como salvaguarda quando o
         menu não cabe nem abaixo nem acima — assim ele nunca é cortado,
         qualquer que seja o tamanho da tela. */
      if (canSide && (isVerticalBarTrigger(trigger, vw, vh) || (!fitsBelow && !fitsAbove))) {
        const toRight = w <= roomRight && (roomRight >= roomLeft || w > roomLeft);
        left = toRight ? Math.round(r.right + GAP) : Math.round(r.left - GAP - w);
        const maxH = vh - EDGE * 2;
        if (h > maxH) menu.style.maxHeight = `${maxH}px`;
        top = Math.round(Math.min(Math.max(EDGE, r.top), vh - EDGE - Math.min(h, maxH)));
      } else {
        const align = cfg?.align === "right" ? "right" : (cfg?.align === "auto" ? (r.left + w > vw - EDGE ? "right" : "left") : "left");
        left = align === "right" ? Math.round(r.right - w) : Math.round(r.left);
        top = Math.round(r.bottom + GAP);
        if (!fitsBelow) {
          if (fitsAbove) top = Math.round(r.top - GAP - h);
          else menu.style.maxHeight = `${Math.max(160, vh - top - EDGE)}px`;
        }
      }
      left = Math.max(EDGE, Math.min(left, vw - w - EDGE));
      top = Math.max(EDGE, top);
      wrapper.style.left = `${left}px`;
      wrapper.style.top = `${top}px`;
    }
    wrapper.style.visibility = "";
  }

  function repositionAll() {
    open.forEach(menu => {
      if (!menu.isConnected || !menu.__portal) return;
      const cfg = menu.__portal.cfg;
      if (!isVisible(menu, cfg)) { portOut(menu); return; }
      position(menu);
    });
  }

  function closeMenu(menu) {
    const cfg = menu.__portal?.cfg;
    if (cfg && cfg.mode === "class") menu.classList.remove(cfg.openClass || "open");
    else menu.hidden = true;
    portOut(menu);
  }

  function ensureListeners() {
    if (listening) return;
    listening = true;
    const onMove = () => { if (open.size) repositionAll(); };
    window.addEventListener("resize", onMove, { passive: true });
    window.addEventListener("scroll", onMove, { passive: true, capture: true });
    document.addEventListener("keydown", ev => {
      if (ev.key !== "Escape" || !open.size) return;
      [...open].forEach(menu => {
        const trig = menu.__portal?.trigger;
        closeMenu(menu);
        trig?.focus?.();
      });
    });
    document.addEventListener("pointerdown", ev => {
      if (!open.size) return;
      if (window.MyPlanDateRange?.owns?.(ev.target)) return; // v211: seletor de datas aberto a partir do menu
      [...open].forEach(menu => {
        const p = menu.__portal;
        if (!p) return;
        if (p.wrapper.contains(ev.target) || (p.trigger && p.trigger.contains(ev.target))) return;
        closeMenu(menu);
      });
    }, true);
  }

  /* ---------- API pública ---------- */
  function openFloatingMenu(trigger, menu, opts = {}) {
    if (!menu) return () => {};
    const cfg = { hostClass: opts.hostClass || "", align: opts.align || "left", mode: opts.mode || "hidden", openClass: opts.openClass || "open", trigger: null };
    if (cfg.mode === "class") menu.classList.add(cfg.openClass);
    else menu.hidden = false;
    portIn(menu, trigger || null, cfg);
    if (trigger && trigger.hasAttribute("aria-expanded")) trigger.setAttribute("aria-expanded", "true");
    return () => closeFloatingMenu(menu);
  }
  function closeFloatingMenu(menu) {
    if (!menu) return;
    closeMenu(menu);
  }
  function closeAll() { [...open].forEach(closeMenu); }

  /* ---------- Observação automática dos menus legados ---------- */
  function syncElement(el) {
    const cfg = el.__portal?.cfg || matchCfg(el);
    if (!cfg) return;
    const visible = isVisible(el, cfg);
    if (visible && !el.__portal) portIn(el, findTrigger(el, cfg, null), cfg);
    else if (!visible && el.__portal) portOut(el);
    else if (visible && el.__portal) position(el);
  }

  function start() {
    getRoot();
    const obs = new MutationObserver(muts => {
      const seen = new Set();
      muts.forEach(m => {
        const el = m.target;
        if (!(el instanceof Element) || seen.has(el)) return;
        seen.add(el);
        syncElement(el);
      });
    });
    obs.observe(document.documentElement, { attributes: true, subtree: true, attributeFilter: ["hidden", "class"] });
    document.querySelectorAll(REGISTRY.map(c => c.sel).join(",")).forEach(syncElement);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();

  root.MyPlanPortalLayer = { openFloatingMenu, closeFloatingMenu, closeAll, repositionAll, getRoot, REGISTRY, isPorted: m => Boolean(m && m.__portal) };
  root.openFloatingMenu = openFloatingMenu;
})(window);
