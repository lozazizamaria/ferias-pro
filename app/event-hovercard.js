/* My Plan — Cartão flutuante de resumo (v113)
   Ao parar o mouse sobre um evento no Gantt, na Linha do Tempo ou no
   Calendário Anual (modos Profissional e Pessoal), mostra um cartão compacto
   com datas, status, responsáveis, local, dependências e demais dados.
   - Só com mouse/caneta (no toque o clique já abre o cartão completo).
   - Atraso para abrir, troca imediata entre barras vizinhas, some ao clicar,
     arrastar, rolar ou apertar Esc — não atrapalha arrastar/redimensionar.
   - Os fatos vêm de MyPlanPro.describeCardForHover(id); aqui só se traduz e
     desenha. Ícones SVG outline (stroke-width 1.75), sem emojis. */
(function () {
  "use strict";

  const TARGETS = [
    ".g-bar[data-id]",
    ".g-summary[data-id]",
    ".tl-item[data-id]",
    ".pa-bar-item[data-pa-card]",
    ".pa-bar-txt-out[data-pa-card]"
  ].join(",");
  const SHOW_DELAY = 380;
  const HIDE_DELAY = 110;
  const GAP = 10;
  const EDGE = 8;

  let card = null;
  let current = null;      // elemento-alvo atual
  let currentId = "";
  let showTimer = 0;
  let hideTimer = 0;
  let suppressed = false;  // durante clique/arraste
  let lastX = 0;
  let lastY = 0;

  const esc = v => String(v == null ? "" : v)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

  function t(key, vars, fb) {
    const api = window.MyPlanI18n;
    return api && api.t ? api.t(`hovercard.${key}`, vars, fb) : fb;
  }

  const ICO = {
    calendar: '<rect x="3" y="4.5" width="18" height="16.5" rx="2"/><path d="M16 2.5v4M8 2.5v4M3 10h18"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    users: '<path d="M16 20v-1.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V20"/><circle cx="9.5" cy="7.5" r="3.5"/><path d="M21 20v-1.5a4 4 0 0 0-3-3.87M15.5 4.13a3.5 3.5 0 0 1 0 6.75"/>',
    pin: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    route: '<circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M8.5 19H16a3.5 3.5 0 0 0 0-7H8a3.5 3.5 0 0 1 0-7h7.5"/>',
    briefcase: '<rect x="2.5" y="7" width="19" height="13" rx="2"/><path d="M16 20V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v15"/>',
    flag: '<path d="M4 22V4M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1"/>',
    columns: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18"/>',
    wallet: '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3v3a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V5"/>',
    list: '<path d="m3 17 2 2 4-4M3 7l2 2 4-4M13 6h8M13 12h8M13 18h8"/>',
    clip: '<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
    linkIn: '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"/>',
    linkOut: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    folder: '<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
    plane: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
    critical: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4M12 17h.01"/>',
    dot: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>'
  };
  const ico = (name, size = 14) =>
    `<svg class="mp-ico" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[name] || ""}</svg>`;

  function todayISO() {
    const d = new Date();
    const p = n => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  function fmtDate(iso) {
    const api = window.MyPlanI18n;
    if (!iso) return "";
    if (api && api.formatEditorialDate) return api.formatEditorialDate(iso) || iso;
    return iso;
  }

  function weekday(iso) {
    const api = window.MyPlanI18n;
    if (!iso || !api || !api.getWeekdayNames) return "";
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    const names = api.getWeekdayNames("short") || [];
    return names[dt.getDay()] || "";
  }

  function statusOf(m) {
    const today = todayISO();
    if (m.done) return { key: "done", tone: "ok", label: t("done", null, "Concluído") };
    if (m.end && m.end < today) return { key: "overdue", tone: "bad", label: t("overdue", null, "Atrasado") };
    if (m.start && m.start <= today && (!m.end || m.end >= today)) return { key: "now", tone: "info", label: t("inProgress", null, "Em andamento") };
    if (m.start && m.start > today) {
      const [y, mo, d] = m.start.split("-").map(Number);
      const diff = Math.round((new Date(y, mo - 1, d) - new Date(today.replace(/-/g, "/"))) / 86400000);
      const lbl = diff === 1 ? t("tomorrow", null, "Amanhã") : t("inDays", { n: diff }, `Em ${diff} dias`);
      return { key: "next", tone: "muted", label: lbl };
    }
    return null;
  }

  const PRIO = {
    "Crítica": ["prioCritical", "Crítica", "bad"],
    "Alta": ["prioHigh", "Alta", "warn"],
    "Média": ["prioMedium", "Média", "muted"],
    "Baixa": ["prioLow", "Baixa", "muted"]
  };

  function isCritical(id) {
    if (!id) return false;
    const q = window.CSS && CSS.escape ? CSS.escape(id) : id.replace(/"/g, '\\"');
    return Boolean(document.querySelector(`.pm-critical[data-id="${q}"], .pm-critical[data-pa-card="${q}"]`));
  }

  function nameList(names, max = 2) {
    const clean = names.filter(Boolean);
    const head = clean.slice(0, max).map(esc).join(", ");
    return clean.length > max ? `${head} <span class="ehc-more">${esc(t("more", { n: clean.length - max }, `+${clean.length - max}`))}</span>` : head;
  }

  function row(icon, label, valueHtml) {
    return `<div class="ehc-row"><span class="ehc-row-ico">${ico(icon)}</span><span class="ehc-row-lbl">${esc(label)}</span><span class="ehc-row-val">${valueHtml}</span></div>`;
  }

  function build(m, accent) {
    const st = statusOf(m);
    const crit = isCritical(m.id);
    const pills = [];
    if (st) pills.push(`<span class="ehc-pill is-${st.tone}">${esc(st.label)}</span>`);
    if (crit) pills.push(`<span class="ehc-pill is-bad">${ico("critical", 11)}${esc(t("critical", null, "Caminho crítico"))}</span>`);
    if (m.priority && PRIO[m.priority] && m.priority !== "Média" && m.priority !== "Baixa") {
      const [k, fb, tone] = PRIO[m.priority];
      pills.push(`<span class="ehc-pill is-${tone}">${ico("flag", 11)}${esc(t(k, null, fb))}</span>`);
    }

    // Datas: "seg 12/mar/27 → qui 15/mar/27 · 4 dias"
    const single = !m.end || m.end === m.start;
    const startTxt = `${weekday(m.start)} ${fmtDate(m.start)}`.trim();
    const endTxt = `${weekday(m.end)} ${fmtDate(m.end)}`.trim();
    const durTxt = m.days > 1 ? t("days", { n: m.days }, `${m.days} dias`) : t("oneDay", null, "1 dia");
    const datesHtml = m.start
      ? `<div class="ehc-dates">${ico("calendar")}<span><strong>${esc(startTxt)}</strong>${single ? "" : ` <span class="ehc-arrow">${ico("arrow", 12)}</span> <strong>${esc(endTxt)}</strong>`}</span><span class="ehc-dur">${esc(durTxt)}</span></div>`
      : "";
    const timeTxt = m.startTime ? (m.endTime ? `${m.startTime} – ${m.endTime}` : m.startTime) : "";

    const rows = [];
    if (timeTxt) rows.push(row("clock", t("time", null, "Horário"), esc(timeTxt)));
    if (m.column) rows.push(row("columns", t("column", null, "Lista"), esc(m.column)));
    if (m.assignees && m.assignees.length) {
      const names = m.assignees.slice(0, 3).map(a => `${esc(a.name)}${a.travels ? ` <span class="ehc-travel" title="${esc(t("travels", null, "Viaja"))}">${ico("plane", 11)}</span>` : ""}`).join(", ");
      const extra = m.assignees.length > 3 ? ` <span class="ehc-more">${esc(t("more", { n: m.assignees.length - 3 }, `+${m.assignees.length - 3}`))}</span>` : "";
      rows.push(row("users", t("assignees", null, "Responsáveis"), names + extra));
    }
    if (m.client) rows.push(row("briefcase", t("client", null, "Cliente"), esc(m.client)));
    if (m.location) rows.push(row("pin", t("location", null, "Local"), esc(m.location)));
    if (m.route) rows.push(row("route", t("route", null, "Trajeto"), `${esc(m.route.from || "?")} <span class="ehc-arrow">${ico("arrow", 11)}</span> ${esc(m.route.to || "?")}`));
    if (m.money) rows.push(row("wallet", t("value", null, "Valor"), esc(m.money)));
    if (m.preds && m.preds.length) rows.push(row("linkIn", t("dependsOn", null, "Depende de"), nameList(m.preds)));
    if (m.succs && m.succs.length) rows.push(row("linkOut", t("unlocks", null, "Libera"), nameList(m.succs)));
    if (m.project) rows.push(row("folder", t("project", null, "Projeto"), esc(m.project)));

    const progress = m.progress != null
      ? `<div class="ehc-progress" role="img" aria-label="${esc(t("progress", null, "Progresso"))} ${m.progress}%"><div class="ehc-progress-top"><span>${esc(t("progress", null, "Progresso"))}</span><strong>${m.progress}%</strong></div><div class="ehc-bar"><i style="width:${m.progress}%"></i></div></div>`
      : "";

    const foot = [];
    if (m.subtasks) foot.push(`<span class="ehc-chip">${ico("list", 12)}${m.subtasks.done}/${m.subtasks.total} ${esc(t("subtasks", null, "subtarefas"))}</span>`);
    if (m.attachments) foot.push(`<span class="ehc-chip">${ico("clip", 12)}${m.attachments}</span>`);
    (m.tags || []).slice(0, 3).forEach(tg => foot.push(`<span class="ehc-chip is-tag">${esc(tg)}</span>`));
    if ((m.tags || []).length > 3) foot.push(`<span class="ehc-more">${esc(t("more", { n: m.tags.length - 3 }, `+${m.tags.length - 3}`))}</span>`);

    return `<div class="ehc-accent" style="--ehc-accent:${esc(accent)}"></div>
      <div class="ehc-head">
        <span class="ehc-type-ico" style="--ehc-accent:${esc(accent)}">${/^\s*<svg/i.test(m.typeIcon || "") ? m.typeIcon : ico("dot", 15)}</span>
        <div class="ehc-head-txt">
          ${m.typeLabel ? `<div class="ehc-kicker">${esc(m.typeLabel)}</div>` : ""}
          <div class="ehc-title">${esc(m.title || t("untitled", null, "Sem título"))}</div>
        </div>
      </div>
      ${pills.length ? `<div class="ehc-pills">${pills.join("")}</div>` : ""}
      ${datesHtml}
      ${progress}
      ${rows.length ? `<div class="ehc-rows">${rows.join("")}</div>` : ""}
      ${m.notes ? `<p class="ehc-notes">${esc(m.notes)}</p>` : ""}
      ${foot.length ? `<div class="ehc-foot">${foot.join("")}</div>` : ""}
      <div class="ehc-hint">${esc(t("hint", null, "Clique para abrir o cartão"))}</div>`;
  }

  function ensureCard() {
    if (card && card.isConnected) return card;
    card = document.createElement("div");
    card.className = "event-hovercard";
    card.setAttribute("role", "tooltip");
    card.id = "eventHoverCard";
    card.hidden = true;
    document.body.appendChild(card);
    return card;
  }

  function accentFor(el, m) {
    if (m.typeColor && /^#|^rgb|^hsl/i.test(m.typeColor)) return m.typeColor;
    const bar = el.matches(".pa-bar-txt-out")
      ? document.querySelector(`.pa-bar-item[data-pa-card="${window.CSS && CSS.escape ? CSS.escape(m.id) : m.id}"]`)
      : el;
    const bg = bar ? getComputedStyle(bar).backgroundColor : "";
    if (bg && !/rgba\(0, 0, 0, 0\)|transparent/.test(bg)) return bg;
    return "var(--accent, #2563eb)";
  }

  // Tira o title nativo enquanto o cartão estiver ativo (evita dois balões)
  function muteTitle(el) {
    if (el && el.hasAttribute("title")) {
      el.setAttribute("data-ehc-title", el.getAttribute("title"));
      el.removeAttribute("title");
    }
  }
  function restoreTitle(el) {
    if (el && el.hasAttribute("data-ehc-title")) {
      el.setAttribute("title", el.getAttribute("data-ehc-title"));
      el.removeAttribute("data-ehc-title");
    }
  }

  function place(el) {
    const c = ensureCard();
    const r = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    c.style.left = "0px";
    c.style.top = "0px";
    const w = c.offsetWidth;
    const h = c.offsetHeight;
    // Horizontal: perto do ponteiro, dentro da barra e da tela
    const anchorX = Math.min(Math.max(lastX || r.left + 16, r.left), r.right);
    let left = anchorX - 28;
    left = Math.max(EDGE, Math.min(left, vw - w - EDGE));
    // Vertical: abaixo da barra; se não couber, acima; senão, onde der
    let top = r.bottom + GAP;
    let side = "below";
    if (top + h > vh - EDGE) {
      if (r.top - GAP - h >= EDGE) { top = r.top - GAP - h; side = "above"; }
      else top = Math.max(EDGE, vh - h - EDGE);
    }
    c.style.left = `${Math.round(left)}px`;
    c.style.top = `${Math.round(top)}px`;
    c.dataset.side = side;
  }

  function show(el) {
    const id = el.getAttribute("data-id") || el.getAttribute("data-pa-card") || "";
    const api = window.MyPlanPro;
    const m = id && api && typeof api.describeCardForHover === "function" ? api.describeCardForHover(id) : null;
    if (!m) return;
    const c = ensureCard();
    if (current && current !== el) restoreTitle(current);
    current = el;
    currentId = id;
    muteTitle(el);
    c.innerHTML = build(m, accentFor(el, m));
    c.hidden = false;
    c.classList.remove("is-in");
    place(el);
    // força o reflow para a transição de entrada
    void c.offsetWidth;
    c.classList.add("is-in");
  }

  function hide() {
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    if (current) restoreTitle(current);
    current = null;
    currentId = "";
    if (card) { card.classList.remove("is-in"); card.hidden = true; }
  }

  function targetOf(node) {
    if (!node || !node.closest) return null;
    const el = node.closest(TARGETS);
    if (!el) return null;
    // nada de cartão sobre botões internos (ocultar, concluir) nem na alça de redimensionar
    if (node.closest(".pa-bar-hide, .g-resize, .g-done-btn, button, a, input, select")) {
      if (node.closest("button, a, input, select, .g-resize") !== el) return null;
    }
    return el;
  }

  function onOver(ev) {
    if (ev.pointerType && ev.pointerType !== "mouse" && ev.pointerType !== "pen") return;
    lastX = ev.clientX; lastY = ev.clientY;
    if (suppressed) return;
    const el = targetOf(ev.target);
    if (!el) return;
    clearTimeout(hideTimer);
    if (el === current) return;
    clearTimeout(showTimer);
    const visible = card && !card.hidden;
    // Já aberto: troca quase na hora ao passar para a barra vizinha
    showTimer = setTimeout(() => show(el), visible ? 60 : SHOW_DELAY);
  }

  function onOut(ev) {
    if (ev.pointerType && ev.pointerType !== "mouse" && ev.pointerType !== "pen") return;
    const el = targetOf(ev.target);
    if (!el) return;
    const to = targetOf(ev.relatedTarget);
    if (to === el) return;
    clearTimeout(showTimer);
    if (el === current) hideTimer = setTimeout(hide, HIDE_DELAY);
  }

  function onMove(ev) {
    lastX = ev.clientX; lastY = ev.clientY;
  }

  function onDown() {
    suppressed = true;
    hide();
  }
  function onUp() {
    // pequena folga: o soltar de um arraste não deve reabrir na hora
    setTimeout(() => { suppressed = false; }, 250);
  }

  function init() {
    document.addEventListener("pointerover", onOver, true);
    document.addEventListener("pointerout", onOut, true);
    document.addEventListener("pointermove", onMove, { capture: true, passive: true });
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("pointerup", onUp, true);
    document.addEventListener("pointercancel", onUp, true);
    document.addEventListener("scroll", () => { if (card && !card.hidden) hide(); }, true);
    window.addEventListener("wheel", () => { if (card && !card.hidden) hide(); }, { passive: true });
    window.addEventListener("resize", hide);
    window.addEventListener("blur", hide);
    document.addEventListener("keydown", ev => { if (ev.key === "Escape") hide(); });
    document.addEventListener("visibilitychange", hide);
    // Se a barra sumir (re-render), o cartão sai junto
    const mo = new MutationObserver(() => {
      if (current && !current.isConnected) hide();
    });
    mo.observe(document.body, { childList: true, subtree: true });
    if (window.MyPlanI18n && window.MyPlanI18n.onChange) window.MyPlanI18n.onChange(hide);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();

  window.MyPlanHoverCard = { hide, _build: build, _statusOf: statusOf };
})();
