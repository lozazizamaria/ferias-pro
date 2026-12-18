/* Ziza — Seletor de datas com semana do ano e período (v192)
 * Regras do checklist:
 *  - só uma data preenchida (início OU fim) → vira o PRAZO (dueDate, um dia só);
 *  - as duas preenchidas → PERÍODO (startDate → dueDate), sempre em ordem;
 *  - nenhuma → sem data.
 * API: window.MyPlanDateRange = { normalize, label, isoWeek, open, close }
 */
(function (root) {
  "use strict";
  const ISO = /^\d{4}-\d{2}-\d{2}$/;
  const T = (k, vars, fb) => (root.MyPlanI18n && typeof root.MyPlanI18n.t === "function") ? root.MyPlanI18n.t(k, vars || null, fb) : String(fb || k).replace(/\{(\w+)\}/g, (_, n) => (vars && vars[n] != null ? vars[n] : ""));
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pad = n => String(n).padStart(2, "0");
  const toIso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = iso => { const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null; };
  const clean = v => { const s = String(v || "").slice(0, 10); return ISO.test(s) && parse(s) ? s : ""; };

  /** Aplica a regra prazo/período. Retorna { startDate, dueDate } (startDate só existe em período). */
  function normalize(start, end) {
    let s = clean(start), e = clean(end);
    if (s && !e) { e = s; s = ""; }
    if (s && e && s > e) { const x = s; s = e; e = x; }
    if (s && s === e) s = "";
    return { startDate: s, dueDate: e };
  }

  /** Semana ISO-8601 (segunda a domingo; semana 1 contém a 1ª quinta-feira do ano). */
  function isoWeek(dateOrIso) {
    const src = dateOrIso instanceof Date ? dateOrIso : parse(dateOrIso);
    if (!src) return 0;
    const d = new Date(Date.UTC(src.getFullYear(), src.getMonth(), src.getDate()));
    const day = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - day);
    const y0 = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil(((d - y0) / 86400000 + 1) / 7);
  }

  function shortDate(iso) { const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}` : ""; }
  /** Rótulo curto: "25/02" (prazo) ou "20/02 – 25/02" (período). */
  function label(start, end) {
    const n = normalize(start, end);
    if (!n.dueDate) return "";
    return n.startDate ? `${shortDate(n.startDate)} – ${shortDate(n.dueDate)}` : shortDate(n.dueDate);
  }
  function longDate(iso) { const d = parse(iso); if (!d) return ""; return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; }
  /** Texto do título (dica): "Prazo: 25/02/2027 · Sem 8" ou "Período: … → … · Sem 7–8". */
  function title(start, end) {
    const n = normalize(start, end);
    if (!n.dueDate) return T("dateRange.set", null, "Definir data");
    if (!n.startDate) return T("dateRange.titleDue", { d: longDate(n.dueDate), w: isoWeek(n.dueDate) }, "Prazo: {d} · Sem {w}");
    const w1 = isoWeek(n.startDate), w2 = isoWeek(n.dueDate);
    return T("dateRange.titleRange", { a: longDate(n.startDate), b: longDate(n.dueDate), w: w1 === w2 ? String(w1) : `${w1}–${w2}` }, "Período: {a} → {b} · Sem {w}");
  }

  function locale() { try { return (root.MyPlanI18n && root.MyPlanI18n.getLang && root.MyPlanI18n.getLang()) || "pt-BR"; } catch { return "pt-BR"; } }
  function monthTitle(y, m) {
    try { const s = new Intl.DateTimeFormat(locale(), { month: "long", year: "numeric" }).format(new Date(y, m, 1)); return s.charAt(0).toUpperCase() + s.slice(1); }
    catch { return `${pad(m + 1)}/${y}`; }
  }
  function weekdayInitials() {
    const out = [];
    let fmt;
    try { fmt = new Intl.DateTimeFormat(locale(), { weekday: "narrow" }); } catch { fmt = null; }
    for (let i = 0; i < 7; i++) { const d = new Date(2024, 0, 1 + i); out.push(fmt ? fmt.format(d) : "STQQSSD"[i]); } // 01/01/2024 = segunda
    return out;
  }

  const ICO = {
    prev: '<svg class="mp-ico" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>',
    next: '<svg class="mp-ico" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>',
    x: '<svg class="mp-ico" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>'
  };

  let cur = null; // { el, a, b, y, m, onApply, anchor, onKey, onDoc }

  function close() {
    if (!cur) return;
    const c = cur; cur = null;
    document.removeEventListener("keydown", c.onKey, true);
    document.removeEventListener("pointerdown", c.onDoc, true);
    window.removeEventListener("scroll", c.onMove, true);
    window.removeEventListener("resize", c.onMove);
    c.el.remove();
    if (c.backdrop) c.backdrop.remove();
    try { c.anchor && c.anchor.focus && c.anchor.focus({ preventScroll: true }); } catch {}
  }

  function render() {
    if (!cur) return;
    const { a, b, y, m } = cur;
    const n = normalize(a, b);
    const lo = n.startDate || n.dueDate, hi = n.dueDate;
    const today = toIso(new Date());
    const first = new Date(y, m, 1);
    const lead = (first.getDay() + 6) % 7; // segunda = 0
    const start = new Date(y, m, 1 - lead);
    const wd = weekdayInitials();
    let rows = "";
    for (let r = 0; r < 6; r++) {
      const rowStart = new Date(start.getFullYear(), start.getMonth(), start.getDate() + r * 7);
      if (r === 5 && rowStart.getMonth() !== m) break;
      let cells = `<span class="mdr-wk" title="${esc(T("dateRange.weekOfYear", null, "Semana do ano"))}">${isoWeek(rowStart)}</span>`;
      for (let c = 0; c < 7; c++) {
        const d = new Date(rowStart.getFullYear(), rowStart.getMonth(), rowStart.getDate() + c);
        const iso = toIso(d);
        const cls = ["mdr-day"];
        if (d.getMonth() !== m) cls.push("is-out");
        if (c >= 5) cls.push("is-weekend");
        if (iso === today) cls.push("is-today");
        if (lo && hi && iso >= lo && iso <= hi) cls.push("in-range");
        if (iso === lo) cls.push("is-start");
        if (iso === hi) cls.push("is-end");
        cells += `<button type="button" class="${cls.join(" ")}" data-mdr-day="${iso}" aria-pressed="${iso === lo || iso === hi}" aria-label="${esc(longDate(iso))}">${d.getDate()}</button>`;
      }
      rows += `<div class="mdr-row">${cells}</div>`;
    }
    const summary = !n.dueDate ? T("dateRange.none", null, "Sem data")
      : n.startDate ? T("dateRange.isRange", { n: Math.round((parse(n.dueDate) - parse(n.startDate)) / 86400000) + 1 }, "Período de {n} dias")
      : T("dateRange.isDue", null, "Prazo (um dia)");
    const single = Boolean(cur.single);
    const fields = single
      ? `<div class="mdr-fields mdr-fields-one"><label><span>${esc(T("dateRange.date", null, "Data"))}</span><input type="date" data-mdr-in="b" data-mdr-native value="${esc(b)}"></label></div>`
      : `<div class="mdr-fields">
        <label><span>${esc(T("dateRange.start", null, "Início"))}</span><input type="date" data-mdr-in="a" data-mdr-native value="${esc(a)}"></label>
        <label><span>${esc(T("dateRange.end", null, "Fim / prazo"))}</span><input type="date" data-mdr-in="b" data-mdr-native value="${esc(b)}"></label>
      </div>`;
    const summaryHtml = single ? "" : `<p class="mdr-summary"><span class="mdr-badge">${esc(summary)}</span>${n.dueDate ? ` <span class="muted">${esc(title(a, b))}</span>` : ""}</p>`;
    const hintHtml = single ? "" : `<p class="mdr-hint muted">${esc(T("dateRange.hint", null, "Toque em um dia para prazo; toque em outro dia para formar um período."))}</p>`;
    const actionsHtml = single
      ? `<div class="mdr-actions">
        <button type="button" class="btn ghost small" data-mdr="today">${esc(T("dateRange.today", null, "Hoje"))}</button>
        <button type="button" class="btn ghost small" data-mdr="clear">${esc(T("dateRange.clear", null, "Limpar"))}</button>
      </div>`
      : `<div class="mdr-actions">
        <button type="button" class="btn ghost small" data-mdr="today">${esc(T("dateRange.today", null, "Hoje"))}</button>
        ${n.startDate ? `<button type="button" class="btn ghost small" data-mdr="only-due">${esc(T("dateRange.onlyDue", null, "Só prazo"))}</button>` : ""}
        <button type="button" class="btn ghost small" data-mdr="clear">${esc(T("dateRange.clear", null, "Limpar"))}</button>
        <span class="mdr-spacer"></span>
        <button type="button" class="btn primary small" data-mdr="apply">${esc(T("dateRange.apply", null, "Aplicar"))}</button>
      </div>`;
    cur.el.innerHTML = `
      <div class="mdr-head">
        <strong>${esc(cur.heading || T("dateRange.title", null, "Data do item"))}</strong>
        <button type="button" class="mdr-icon" data-mdr="close" aria-label="${esc(T("common.close", null, "Fechar"))}">${ICO.x}</button>
      </div>
      ${fields}
      ${summaryHtml}
      <div class="mdr-nav">
        <button type="button" class="mdr-icon" data-mdr="prev" aria-label="${esc(T("dateRange.prev", null, "Mês anterior"))}">${ICO.prev}</button>
        <span class="mdr-month">${esc(monthTitle(y, m))}</span>
        <button type="button" class="mdr-icon" data-mdr="next" aria-label="${esc(T("dateRange.next", null, "Próximo mês"))}">${ICO.next}</button>
      </div>
      <div class="mdr-grid" role="grid">
        <div class="mdr-row mdr-wd"><span class="mdr-wk">${esc(T("dateRange.wk", null, "Sem"))}</span>${wd.map((w, i) => `<span class="${i >= 5 ? "is-weekend" : ""}">${esc(w)}</span>`).join("")}</div>
        ${rows}
      </div>
      ${hintHtml}
      ${actionsHtml}`;
    position();
  }

  function position() {
    if (!cur) return;
    const el = cur.el;
    const mobile = root.matchMedia && root.matchMedia("(max-width: 600px)").matches;
    el.classList.toggle("is-sheet", Boolean(mobile));
    if (cur.backdrop) cur.backdrop.hidden = !mobile;
    if (mobile) { el.style.left = ""; el.style.top = ""; return; }
    const r = cur.anchor && cur.anchor.getBoundingClientRect ? cur.anchor.getBoundingClientRect() : { left: innerWidth / 2 - 160, bottom: 120, top: 120 };
    // v211: âncora sumiu (painel re-renderizado/oculto) → mantém o popup onde está, nunca "pula" para o canto
    if (cur.anchor && el.style.top && (!cur.anchor.isConnected || (r.width === 0 && r.height === 0))) return;
    const w = el.offsetWidth || 320, h = el.offsetHeight || 420;
    let left = Math.min(Math.max(8, r.left), innerWidth - w - 8);
    let top;
    if (cur.single) {
      // v209 (filtros): colado no campo — logo abaixo; se não couber, logo acima. Segue o campo ao rolar.
      const below = r.bottom + 6;
      top = below + h <= innerHeight - 8 ? below : Math.max(8, r.top - h - 6);
    } else {
      // v201: intervalo do cartão abre sempre no topo da janela (nunca abaixo do campo).
      top = Math.max(8, Math.min(12, innerHeight - h - 8));
    }
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
  }

  function pick(iso) {
    if (!cur) return;
    if (cur.single) { cur.a = ""; cur.b = iso; apply(); return; }
    if (!cur.a && !cur.b) { cur.b = iso; }
    else if (cur.a && cur.b) { cur.a = ""; cur.b = iso; }
    else {
      const one = cur.a || cur.b;
      if (one === iso) { cur.a = ""; cur.b = iso; }
      else { cur.a = one < iso ? one : iso; cur.b = one < iso ? iso : one; }
    }
    render();
  }

  function apply() {
    if (!cur) return;
    const n = normalize(cur.a, cur.b);
    const fn = cur.onApply;
    close();
    if (typeof fn === "function") fn(n.startDate, n.dueDate);
  }

  /**
   * Abre o seletor.
   * @param {{anchor?:Element, start?:string, end?:string, heading?:string, onApply:(startDate:string, dueDate:string)=>void}} opts
   */
  function open(opts) {
    close();
    const o = opts || {};
    const n = normalize(o.start, o.end);
    const single = Boolean(o.single);
    if (single) { n.startDate = ""; n.dueDate = clean(o.end); }
    const base = parse(n.startDate || n.dueDate) || new Date();
    const el = document.createElement("div");
    el.className = "mdr-pop";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "false");
    const backdrop = document.createElement("div");
    backdrop.className = "mdr-backdrop";
    backdrop.hidden = true;
    // Acima de <dialog> modais: entra na mesma camada (top layer) quando houver popover nativo.
    const host = (o.anchor && o.anchor.closest && o.anchor.closest("dialog[open]")) || document.body;
    host.appendChild(backdrop);
    host.appendChild(el);
    cur = { el, backdrop, a: n.startDate, b: n.dueDate, y: base.getFullYear(), m: base.getMonth(), onApply: o.onApply, anchor: o.anchor || null, heading: o.heading || "", single };
    // v209: o campo acompanha a tela (rolagem/redimensionamento) em vez de ficar parado enquanto a página se move
    cur.onMove = () => { if (cur && cur.el === el) position(); };
    window.addEventListener("scroll", cur.onMove, true);
    window.addEventListener("resize", cur.onMove);
    el.addEventListener("click", ev => {
      const day = ev.target.closest("[data-mdr-day]");
      if (day) { pick(day.dataset.mdrDay); return; }
      const act = ev.target.closest("[data-mdr]");
      if (!act || !cur) return;
      const k = act.dataset.mdr;
      if (k === "close") close();
      else if (k === "prev" || k === "next") { const d = new Date(cur.y, cur.m + (k === "next" ? 1 : -1), 1); cur.y = d.getFullYear(); cur.m = d.getMonth(); render(); }
      else if (k === "today") { const t = toIso(new Date()); cur.a = ""; cur.b = t; const d = new Date(); cur.y = d.getFullYear(); cur.m = d.getMonth(); if (cur.single) apply(); else render(); }
      else if (k === "only-due") { cur.a = ""; render(); }
      else if (k === "clear") { cur.a = ""; cur.b = ""; if (cur.single) apply(); else render(); }
      else if (k === "apply") apply();
    });
    el.addEventListener("change", ev => {
      const inp = ev.target.closest("[data-mdr-in]");
      if (!inp || !cur) return;
      cur[inp.dataset.mdrIn] = clean(inp.value);
      const d = parse(inp.value);
      if (d) { cur.y = d.getFullYear(); cur.m = d.getMonth(); }
      const key = inp.dataset.mdrIn;
      render();
      // v209: o render recria os campos; devolve o foco ao campo editado (sem reabrir nem mover o popup)
      const again = cur && cur.el.querySelector(`[data-mdr-in="${key}"]`);
      if (again) { try { again.focus({ preventScroll: true }); } catch {} }
    });
    backdrop.addEventListener("click", close);
    // v211: cliques no seletor não chegam aos "clique fora = fechar" dos painéis/menus/cartões (fase de bolha);
    // os de captura consultam MyPlanDateRange.owns(alvo).
    ["pointerdown", "mousedown", "click", "touchstart"].forEach(type => {
      el.addEventListener(type, ev => ev.stopPropagation());
      backdrop.addEventListener(type, ev => ev.stopPropagation());
    });
    cur.onKey = ev => { if (ev.key === "Escape" && cur) { ev.stopPropagation(); ev.preventDefault(); close(); } };
    cur.onDoc = ev => { if (cur && ev.target && ev.target.isConnected && !cur.el.contains(ev.target) && !(cur.anchor && cur.anchor.contains(ev.target)) && ev.target !== cur.backdrop) close(); };
    document.addEventListener("keydown", cur.onKey, true);
    setTimeout(() => { if (cur && cur.el === el) document.addEventListener("pointerdown", cur.onDoc, true); }, 0);
    // v209: se o diálogo ainda estiver animando (transform), reposiciona quando a animação terminar
    const onHostAnim = () => { if (cur && cur.el === el) position(); };
    if (host !== document.body) host.addEventListener("animationend", onHostAnim, { once: true });
    render();
    try { el.querySelector(".mdr-day.is-end, .mdr-day.is-today, .mdr-day")?.focus({ preventScroll: true }); } catch {}
  }

  /* v194: todo <input type="date"> do app abre este mesmo seletor (com semana do ano).
     Em campos de data simples o valor gravado é o prazo (fim) da escolha. Delegação global. */
  function isNativeDate(el) {
    return !!el && el.tagName === "INPUT" && el.type === "date" && !el.disabled && !el.readOnly && !el.hasAttribute("data-mdr-native");
  }
  function openForNativeDate(inp) {
    inp.blur();
    // v209: campo de data comum (filtros, formulários) escolhe UM dia, colado no campo; intervalo só nos prazos do cartão.
    open({
      anchor: inp,
      single: true,
      start: "",
      end: inp.value,
      heading: inp.getAttribute("aria-label") || "",
      onApply: (startDate, dueDate) => {
        const v = dueDate || startDate || "";
        inp.value = v;
        inp.dispatchEvent(new Event("input", { bubbles: true }));
        inp.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });
  }
  function bindNativeDateInputs() {
    if (root.__mdrNativeBound || typeof document === "undefined") return;
    root.__mdrNativeBound = true;
    document.addEventListener("mousedown", ev => {
      if (ev.button !== 0) return;
      const inp = ev.target && ev.target.closest ? ev.target.closest("input[type=date]") : null;
      if (!isNativeDate(inp)) return;
      ev.preventDefault();
      openForNativeDate(inp);
    }, true);
    document.addEventListener("keydown", ev => {
      if (ev.key !== "Enter" && ev.key !== " ") return;
      const inp = document.activeElement;
      if (!isNativeDate(inp) || (cur && cur.el)) return;
      ev.preventDefault();
      openForNativeDate(inp);
    }, true);
  }
  bindNativeDateInputs();

  /** v211: o alvo pertence ao seletor de datas (popup ou fundo)? Usado pelos "clique fora = fechar". */
  function owns(target) {
    return !!(target && target.closest && target.closest(".mdr-pop, .mdr-backdrop"));
  }
  root.MyPlanDateRange = { normalize, label, title, isoWeek, open, close, owns, isOpen: () => Boolean(cur) };
})(typeof window !== "undefined" ? window : globalThis);
