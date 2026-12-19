/* ==========================================================================
   Ziza — Central de Inteligência Analítica BI (v78)
   8 Abas Analíticas · 62 Cards Nativos + Explorador Dinâmico (Pivot / Custom)
   Cross-Filtering Power BI · Lazy Rendering · Cache Memoizado · 0 Emojis
   ========================================================================== */
(() => {
  const $ = s => document.querySelector(s);
  const esc = s => (window.MyPlanUtils?.esc ? window.MyPlanUtils.esc(s) : String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])));
  const ico = (name, size = 14) => (window.MyPlanIcons?.icon ? window.MyPlanIcons.icon(name, size) : "");
  const t = (key, fallback) => {
    if (window.MyPlanI18n?.t) {
      const v = window.MyPlanI18n.t(key, null, "");
      if (v && v !== key) return v;
    }
    return fallback;
  };

  const PALETTE = ["#2563eb", "#0ea5e9", "#10b981", "#8b5cf6", "#f59e0b", "#ec4899", "#14b8a6", "#6366f1", "#ef4444", "#64748b"];

  const TABS = [
    { id: "exec",      icon: "chart",         labelKey: "ui.bi_tab_exec",      fallback: "Visão Executiva" },
    { id: "ops",       icon: "calendar",      labelKey: "ui.bi_tab_ops",       fallback: "Operações & Cronograma" },
    { id: "travels",   icon: "plane",         labelKey: "ui.bi_tab_travels",   fallback: "Viagens & Destinos" },
    { id: "team",      icon: "users",         labelKey: "ui.bi_tab_team",      fallback: "Equipe & Carga" },
    { id: "checklist", icon: "checkSquare",   labelKey: "ui.bi_tab_checklist", fallback: "Checklist & Prazos" },
    { id: "risks",     icon: "shield",        labelKey: "ui.bi_tab_risks",     fallback: "Riscos & Governança" },
    { id: "finance",   icon: "dollar",        labelKey: "ui.bi_tab_finance",   fallback: "Financeiro & Custos" },
    { id: "explorer",  icon: "sliders",       labelKey: "ui.bi_tab_explorer",  fallback: "Explorador BI" }
  ];

  // Estado da Central BI
  let activeTab = "exec";
  const tableModeCards = new Set(); // cardIds alternados para modo Tabela
  let lastCtx = null;
  let memoKey = "";
  let memoData = null;

  // Estado do Explorador Dinâmico (Aba 8)
  const explorerState = {
    dimX: "month",
    dimSeries: "",
    metric: "count",
    viz: "vbars",
    title: ""
  };

  /* ---------- HELPERS DE DATA, SEMANA E DEDUPLICAÇÃO ---------- */
  /** v219 (M-02): quantas atas o cartão tem (lista c.minutes; c.minutesHtml legado). */
  function cardMinutesCount(c) {
    const list = Array.isArray(c && c.minutes) ? c.minutes.filter(m => m && typeof m === "object") : [];
    if (list.length) return list.length;
    return c && c.minutesHtml && String(c.minutesHtml).replace(/<[^>]+>/g, "").trim().length > 10 ? 1 : 0;
  }

  function isoWeekNumber(iso) {
    const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return 0;
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  }

  function isoQuarter(iso) {
    const m = String(iso || "").match(/^(\d{4})-(\d{2})/);
    if (!m) return "";
    const q = Math.ceil(parseInt(m[2], 10) / 3);
    return `Q${q}/${m[1].slice(2)}`;
  }

  function csvSafeCell(v) {
    const s = String(v ?? "").replace(/"/g, '""');
    const safe = /^[=+\-@]/.test(s) ? "'" + s : s;
    return `"${safe}"`;
  }

  function downloadCsv(filename, headers, rows) {
    const lines = [headers.map(csvSafeCell).join(",")];
    rows.forEach(r => lines.push(r.map(csvSafeCell).join(",")));
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }

  function exportCardPng(title, headers, rows) {
    const cv = document.createElement("canvas");
    cv.width = 1200;
    const rowH = 38;
    const maxRows = Math.min(rows.length, 22);
    cv.height = Math.max(460, 150 + (maxRows + 1) * rowH + 60);
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, cv.width, 76);
    ctx.font = "700 24px Outfit, Arial, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(title, 32, 48);

    const colW = (cv.width - 64) / Math.max(1, headers.length);
    let y = 114;
    ctx.fillStyle = "#eff6ff";
    ctx.fillRect(32, y - 24, cv.width - 64, rowH);
    ctx.font = "700 15px Outfit, Arial, sans-serif";
    ctx.fillStyle = "#1e3a8a";
    headers.forEach((h, i) => ctx.fillText(String(h).slice(0, 26), 42 + i * colW, y));
    y += rowH;

    ctx.font = "500 14px Outfit, Arial, sans-serif";
    rows.slice(0, maxRows).forEach((r, idx) => {
      if (idx % 2 === 1) {
        ctx.fillStyle = "#f8fafc";
        ctx.fillRect(32, y - 24, cv.width - 64, rowH);
      }
      ctx.fillStyle = "#0f172a";
      r.forEach((cell, i) => ctx.fillText(String(cell ?? "").slice(0, 28), 42 + i * colW, y));
      y += rowH;
    });

    const a = document.createElement("a");
    a.href = cv.toDataURL("image/png");
    a.download = `${title.replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 40)}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  /* ---------- AGREGAÇÃO MEMOIZADA (< 15ms) ---------- */
  function computeBiDataset(ctx) {
    const cards = ctx.cards || [];
    const baseCards = ctx.baseCards || cards;
    const cols = ctx.cols || [];
    const today = ctx.today;
    const trSig = ctx.travelRep ? `${ctx.travelRep.projectTotalDays}|${ctx.travelRep.projectTotalTrips}|${ctx.travelRep.finance?.total || 0}|${ctx.travelRep.teamCount || 0}` : "";
    const key = `${cards.length}|${baseCards.length}|${ctx.crossSignature || ""}|${ctx.state?.title || ""}|${activeTab}|${trSig}`;
    if (memoKey === key && memoData) return memoData;

    const u = window.MyPlanUtils || {};
    const tObj = ctx.totals;
    const tr = ctx.travelRep;
    const colMap = new Map(cols.map(c => [c.id, c]));

    // Saúde dos prazos
    let doneCount = 0, onTrackCount = 0, dueSoonCount = 0, overdueCount = 0;
    const overdueSeverity = { d1_7: 0, d8_30: 0, d30p: 0 };
    const byMonth = new Map();
    const byWeek = new Map();
    const byDow = new Array(7).fill(0);
    const byQuarterType = new Map();
    const byTag = new Map();
    const byDayLoad = new Map();
    const schedQuality = { complete: 0, startOnly: 0, undated: 0 };
    const transportModes = { air: 0, ground: 0, other: 0 };
    let totalKm = 0;
    const tripDurBuckets = { d1: 0, d2_4: 0, d5_10: 0, d10p: 0 };
    let seatCards = 0, travelCardsCount = 0;
    let withAttach = 0, withMeet = 0, meetDone = 0, withMinutes = 0;
    const meetByMonth = new Map();
    const minutesByMonth = new Map();
    const hygiene = { noAssignee: 0, noType: 0, noDate: 0, noLocation: 0 };

    // Checklist global agregado
    const chkItems = [];
    const chkByPrio = { Alta: { done: 0, pend: 0 }, "Média": { done: 0, pend: 0 }, Baixa: { done: 0, pend: 0 } };
    const chkByDue = { overdue: 0, today: 0, next7: 0, future: 0, undated: 0 };
    const chkByType = new Map();
    const chkAging = { d0_7: 0, d8_30: 0, d30p: 0 };
    const chkDoneByWeek = new Map();

    // Financeiro
    const finByMonth = new Map();
    const finByCity = new Map();
    const finByAssignee = new Map();
    const finByType = new Map();

    const todayMs = new Date(today + "T00:00:00").getTime();

    cards.forEach(c => {
      const done = ctx.isCardDone(c, cols);
      const start = String(c.start || "").slice(0, 10);
      const end = String(c.end || start).slice(0, 10);
      const dur = ctx.cardDurationDays(c);
      const asgList = ctx.getCardAssigneesList(c);
      const rawLoc = String(c.location || "").trim();
      const city = rawLoc ? ctx.shortLocationCityName(rawLoc) : "";
      const isTravel = ctx.isTravelCard ? ctx.isTravelCard(c) : asgList.some(a => a.travels);

      if (isTravel) travelCardsCount++;
      else seatCards++;

      if (done) doneCount++;
      else if (end && end < today) {
        overdueCount++;
        const lateDays = Math.max(1, Math.round((todayMs - new Date(end + "T00:00:00").getTime()) / 86400000));
        if (lateDays <= 7) overdueSeverity.d1_7++;
        else if (lateDays <= 30) overdueSeverity.d8_30++;
        else overdueSeverity.d30p++;
      } else if (end) {
        const diff = Math.round((new Date(end + "T00:00:00").getTime() - todayMs) / 86400000);
        if (diff >= 0 && diff <= 7) dueSoonCount++;
        else onTrackCount++;
      } else {
        onTrackCount++;
      }

      // Qualidade de agendamento & Higiene
      if (start && c.end) schedQuality.complete++;
      else if (start) schedQuality.startOnly++;
      else schedQuality.undated++;

      if (!asgList.length) hygiene.noAssignee++;
      if (!c.type) hygiene.noType++;
      if (!start) hygiene.noDate++;
      if (!rawLoc) hygiene.noLocation++;

      // Governança: Anexos, Meet, Atas
      if ((Array.isArray(c.attachments) && c.attachments.length) || (Array.isArray(c.links) && c.links.length)) withAttach++;
      const hasMeet = Boolean(c.meetUrl || c.meetingLink || c.type === "Reunião" || c.type === "Reunião Online");
      const ym = start.length >= 7 ? start.slice(0, 7) : "";
      if (hasMeet) {
        withMeet++;
        if (done) meetDone++;
        if (ym) {
          if (!meetByMonth.has(ym)) meetByMonth.set(ym, { ym, scheduled: 0, done: 0 });
          const mm = meetByMonth.get(ym);
          mm.scheduled++;
          if (done) mm.done++;
        }
      }
      // v219 (M-02): atas vivem em c.minutes (lista); c.minutesHtml é o formato antigo
      const minutesCount = cardMinutesCount(c);
      if (minutesCount) {
        withMinutes += minutesCount;
        if (ym) minutesByMonth.set(ym, (minutesByMonth.get(ym) || 0) + minutesCount);
      }

      // Séries temporais
      if (ym) {
        if (!byMonth.has(ym)) byMonth.set(ym, { ym, total: 0, done: 0, income: 0, expense: 0 });
        const bm = byMonth.get(ym);
        bm.total++;
        if (done) bm.done++;
      }
      if (start) {
        const wk = isoWeekNumber(start);
        if (wk > 0) byWeek.set(wk, (byWeek.get(wk) || 0) + 1);
        const dt = new Date(start + "T00:00:00");
        if (!isNaN(dt)) byDow[dt.getDay()]++;
        const q = isoQuarter(start);
        if (q) {
          if (!byQuarterType.has(q)) byQuarterType.set(q, new Map());
          const qm = byQuarterType.get(q);
          const tp = c.type || "Outro";
          qm.set(tp, (qm.get(tp) || 0) + 1);
        }
        // Simultaneidade por dia
        const spanDays = u.expandDateRangeDays ? u.expandDateRangeDays(start, end) : [start];
        spanDays.forEach(dIso => byDayLoad.set(dIso, (byDayLoad.get(dIso) || 0) + 1));
      }

      // Tags
      (Array.isArray(c.tags) ? c.tags : []).forEach(tg => {
        const clean = String(tg || "").trim();
        if (clean) byTag.set(clean, (byTag.get(clean) || 0) + 1);
      });

      // Transporte & Histograma de Viagens
      if (isTravel) {
        const modeLow = String(c.transportMode || c.travelMode || "").toLowerCase();
        if (modeLow.includes("aér") || modeLow.includes("voo") || modeLow.includes("avi") || modeLow.includes("air")) transportModes.air++;
        else if (modeLow.includes("carr") || modeLow.includes("terrest") || modeLow.includes("ônib") || modeLow.includes("trem")) transportModes.ground++;
        else transportModes.other++;
        if (Number(c.distanceKm) > 0) totalKm += Number(c.distanceKm);
        if (dur <= 1) tripDurBuckets.d1++;
        else if (dur <= 4) tripDurBuckets.d2_4++;
        else if (dur <= 10) tripDurBuckets.d5_10++;
        else tripDurBuckets.d10p++;
      }

      // Checklist de subtarefas
      const subs = Array.isArray(c.subtasks) ? c.subtasks : [];
      if (subs.length) {
        const tp = c.type || "Outro";
        if (!chkByType.has(tp)) chkByType.set(tp, { done: 0, total: 0 });
        const ct = chkByType.get(tp);
        subs.forEach(st => {
          if (!st || !String(st.text || "").trim()) return;
          const isD = Boolean(st.done);
          ct.total++;
          if (isD) ct.done++;
          const pr = window.MyPlanUtils?.checklistItemPrio ? window.MyPlanUtils.checklistItemPrio(st, c.priority) : (st.prio === "Alta" || st.prio === "Baixa" ? st.prio : "Média"); // v212: herda do cartão
          if (isD) chkByPrio[pr].done++;
          else chkByPrio[pr].pend++;

          const due = String(st.dueDate || start || "").slice(0, 10);
          if (!isD) {
            if (!due) chkByDue.undated++;
            else if (due < today) chkByDue.overdue++;
            else if (due === today) chkByDue.today++;
            else {
              const df = Math.round((new Date(due + "T00:00:00").getTime() - todayMs) / 86400000);
              if (df <= 7) chkByDue.next7++;
              else chkByDue.future++;
            }
            const refIso = due || start;
            if (refIso && refIso < today) {
              const age = Math.round((todayMs - new Date(refIso + "T00:00:00").getTime()) / 86400000);
              if (age <= 7) chkAging.d0_7++;
              else if (age <= 30) chkAging.d8_30++;
              else chkAging.d30p++;
            } else {
              chkAging.d0_7++;
            }
          } else if (due) {
            const w = isoWeekNumber(due);
            if (w > 0) chkDoneByWeek.set(w, (chkDoneByWeek.get(w) || 0) + 1);
          }

          chkItems.push({
            text: st.text,
            done: isD,
            prio: pr,
            due,
            cardId: c.id,
            cardName: c.name || "Sem título",
            assignee: asgList[0]?.name || "—"
          });
        });
      }

      // Financeiro
      const amt = Number(c.actualAmount) > 0 ? Number(c.actualAmount) : (Number(c.amount) || 0);
      if (amt > 0) {
        const isExp = c.finDirection === "expense";
        const isInc = c.finDirection === "income";
        if (ym) {
          if (!finByMonth.has(ym)) finByMonth.set(ym, { ym, income: 0, expense: 0 });
          const fm = finByMonth.get(ym);
          if (isInc) fm.income += amt;
          else fm.expense += amt;
        }
        if (isExp || !isInc) {
          const tp = c.type || "Outro";
          finByType.set(tp, (finByType.get(tp) || 0) + amt);
          if (city) finByCity.set(city, (finByCity.get(city) || 0) + amt);
          const who = asgList[0]?.name || "Sem responsável";
          finByAssignee.set(who, (finByAssignee.get(who) || 0) + amt);
        }
      }
    });

    // Itens manuais do checklist
    (ctx.state?.checklist || []).forEach(it => {
      if (!it || !String(it.item || "").trim()) return;
      const isD = it.status === "Concluído";
      const pr = it.prio === "Alta" || it.prio === "Baixa" ? it.prio : "Média";
      if (isD) chkByPrio[pr].done++;
      else chkByPrio[pr].pend++;
      const due = String(it.dueDate || "").slice(0, 10);
      if (!isD) {
        if (!due) chkByDue.undated++;
        else if (due < today) chkByDue.overdue++;
        else if (due === today) chkByDue.today++;
        else {
          const df = Math.round((new Date(due + "T00:00:00").getTime() - todayMs) / 86400000);
          if (df <= 7) chkByDue.next7++;
          else chkByDue.future++;
        }
      }
      chkItems.push({ text: it.item, done: isD, prio: pr, due, cardId: "", cardName: it.cat || "Checklist", assignee: "—" });
    });

    memoKey = key;
    memoData = {
      cards,
      baseCards,
      cols,
      colMap,
      tObj,
      tr,
      doneCount,
      onTrackCount,
      dueSoonCount,
      overdueCount,
      overdueSeverity,
      byMonth: [...byMonth.values()].sort((a, b) => a.ym.localeCompare(b.ym)),
      byWeek,
      byDow,
      byQuarterType,
      byTag: [...byTag.entries()].sort((a, b) => b[1] - a[1]),
      byDayLoad,
      schedQuality,
      transportModes,
      totalKm,
      tripDurBuckets,
      seatCards,
      travelCardsCount,
      withAttach,
      withMeet,
      meetDone,
      withMinutes,
      meetByMonth: [...meetByMonth.values()].sort((a, b) => a.ym.localeCompare(b.ym)),
      minutesByMonth,
      hygiene,
      chkItems,
      chkByPrio,
      chkByDue,
      chkByType,
      chkAging,
      chkDoneByWeek,
      finByMonth: [...finByMonth.values()].sort((a, b) => a.ym.localeCompare(b.ym)),
      finByCity: [...finByCity.entries()].sort((a, b) => b[1] - a[1]),
      finByAssignee: [...finByAssignee.entries()].sort((a, b) => b[1] - a[1]),
      finByType: [...finByType.entries()].sort((a, b) => b[1] - a[1])
    };
    return memoData;
  }

  /* ---------- PRIMITIVAS VISUAIS DE ALTA DENSIDADE (SVG / HTML) ---------- */
  function emptyHtml(msg) {
    return `<div class="bi-empty">${esc(msg || t("ui.bi_empty", "Sem dados suficientes neste filtro."))}</div>`;
  }

  function renderHBars(rows, { dim = "", selectedSet = null, maxItems = 10 } = {}) {
    const list = (rows || []).slice(0, maxItems);
    if (!list.length) return emptyHtml();
    const maxV = Math.max(1, ...list.map(r => Number(r.val) || 0));
    const hasSel = selectedSet && selectedSet.size > 0;
    return `<div class="bi-hbars">${list.map((r, idx) => {
      const col = r.color || PALETTE[idx % PALETTE.length];
      const pct = Math.max(3, Math.round(((Number(r.val) || 0) / maxV) * 100));
      const key = String(r.key ?? r.label);
      const isSel = hasSel && selectedSet.has(key);
      const cls = isSel ? " is-selected" : (hasSel ? " is-dimmed" : "");
      const attrs = dim ? `data-pbi-dim="${esc(dim)}" data-pbi-val="${esc(key)}"` : (r.cardId ? `data-bi-open-card="${esc(r.cardId)}"` : "");
      return `<button type="button" class="bi-hbar-row${cls}" ${attrs} title="${esc(r.tooltip || `${r.label}: ${r.valText ?? r.val}`)}">
        <div class="bi-hbar-top">
          <span class="bi-hbar-lbl">${esc(r.label)}${r.badgeHtml || ""}</span>
          <b class="bi-hbar-val">${esc(r.valText ?? String(r.val))}</b>
        </div>
        <div class="bi-hbar-track"><div class="bi-hbar-fill" style="width:${pct}%;background:${esc(col)}"></div></div>
      </button>`;
    }).join("")}</div>`;
  }

  function renderVBars(rows, { dim = "", selectedSet = null, showAvg = false } = {}) {
    const list = rows || [];
    if (!list.length) return emptyHtml();
    const vals = list.map(r => Number(r.val) || 0);
    const maxV = Math.max(1, ...vals);
    const avgV = vals.reduce((s, v) => s + v, 0) / Math.max(1, vals.length);
    const avgPct = Math.min(96, Math.round((avgV / maxV) * 100));
    const hasSel = selectedSet && selectedSet.size > 0;

    return `<div class="bi-vbars-wrap">
      ${showAvg ? `<div class="bi-avg-line" style="bottom:calc(${avgPct}% + 22px)" title="Média: ${avgV.toFixed(1)}"><span>Ø ${avgV.toFixed(1)}</span></div>` : ""}
      <div class="bi-vbars">${list.map((r, idx) => {
        const col = r.color || PALETTE[idx % PALETTE.length];
        const h = Number(r.val) > 0 ? Math.max(8, Math.round((Number(r.val) / maxV) * 100)) : 0;
        const key = String(r.key ?? r.label);
        const isSel = hasSel && selectedSet.has(key);
        const cls = isSel ? " is-selected" : (hasSel ? " is-dimmed" : "");
        const attrs = dim ? `data-pbi-dim="${esc(dim)}" data-pbi-val="${esc(key)}"` : "";
        return `<button type="button" class="bi-vbar-col${cls}" ${attrs} title="${esc(r.tooltip || `${r.label}: ${r.valText ?? r.val}`)}">
          <span class="bi-vbar-val">${esc(r.valText ?? String(r.val))}</span>
          <div class="bi-vbar-track"><div class="bi-vbar-fill" style="height:${h}%;background:${esc(col)}"></div></div>
          <span class="bi-vbar-lbl">${esc(r.label)}</span>
        </button>`;
      }).join("")}</div>
    </div>`;
  }

  function renderDonut(segs, { centerVal = "", centerSub = "", dim = "", selectedSet = null } = {}) {
    const list = (segs || []).filter(s => s.val > 0);
    const total = list.reduce((s, x) => s + x.val, 0);
    if (!total) return emptyHtml();
    const R = 50, C = 2 * Math.PI * R;
    const hasSel = selectedSet && selectedSet.size > 0;
    let acc = 0;
    const circles = list.map((s, idx) => {
      const col = s.color || PALETTE[idx % PALETTE.length];
      const frac = s.val / total;
      const len = Math.max(2, frac * C);
      const off = -acc;
      acc += frac * C;
      const key = String(s.key ?? s.label);
      const isSel = hasSel && selectedSet.has(key);
      const op = hasSel ? (isSel ? "1" : "0.28") : "1";
      const attrs = dim ? `data-pbi-dim="${esc(dim)}" data-pbi-val="${esc(key)}"` : "";
      return `<circle cx="72" cy="72" r="${R}" fill="none" stroke="${esc(col)}" stroke-width="${isSel ? 22 : 18}" stroke-dasharray="${len.toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${off.toFixed(2)}" transform="rotate(-90 72 72)" style="opacity:${op};cursor:${dim ? "pointer" : "default"}" ${attrs}><title>${esc(s.label)}: ${s.val} (${Math.round(frac * 100)}%)</title></circle>`;
    }).join("");

    const legend = list.slice(0, 7).map((s, idx) => {
      const col = s.color || PALETTE[idx % PALETTE.length];
      const pct = Math.round((s.val / total) * 100);
      const key = String(s.key ?? s.label);
      const isSel = hasSel && selectedSet.has(key);
      const cls = isSel ? " is-selected" : (hasSel ? " is-dimmed" : "");
      const attrs = dim ? `data-pbi-dim="${esc(dim)}" data-pbi-val="${esc(key)}"` : "";
      return `<button type="button" class="bi-leg-row${cls}" ${attrs}>
        <span class="bi-leg-l"><i style="background:${esc(col)}"></i>${esc(s.label)}</span>
        <b>${esc(s.valText ?? `${s.val} (${pct}%)`)}</b>
      </button>`;
    }).join("");

    return `<div class="bi-donut-wrap">
      <div class="bi-donut-box">
        <svg viewBox="0 0 144 144" width="138" height="138">
          <circle cx="72" cy="72" r="${R}" fill="none" stroke="var(--border)" stroke-width="18"></circle>
          ${circles}
        </svg>
        <div class="bi-donut-center"><b>${esc(centerVal || `${total}`)}</b><small>${esc(centerSub)}</small></div>
      </div>
      <div class="bi-donut-leg">${legend}</div>
    </div>`;
  }

  function renderGauge(pct, label, sub) {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    const col = clamped >= 80 ? "#10b981" : (clamped >= 55 ? "#f59e0b" : "#ef4444");
    const r = 64, halfC = Math.PI * r;
    const fill = (clamped / 100) * halfC;
    return `<div class="bi-gauge-wrap">
      <svg viewBox="0 0 160 96" width="176" height="106">
        <path d="M 16 82 A 64 64 0 0 1 144 82" fill="none" stroke="var(--border)" stroke-width="14" stroke-linecap="round"/>
        <path d="M 16 82 A 64 64 0 0 1 144 82" fill="none" stroke="${col}" stroke-width="14" stroke-linecap="round" stroke-dasharray="${fill.toFixed(1)} ${halfC.toFixed(1)}"/>
        <text x="80" y="70" text-anchor="middle" fill="var(--ink)" font-size="24" font-weight="800">${clamped}%</text>
        <text x="80" y="88" text-anchor="middle" fill="var(--muted)" font-size="9.5" font-weight="600">${esc(label)}</text>
      </svg>
      <div class="bi-gauge-sub">${esc(sub)}</div>
    </div>`;
  }

  function renderAreaLine(points, { color = "#2563eb", fillArea = true, dim = "" } = {}) {
    if (!points.length) return emptyHtml();
    const W = 420, H = 148, padL = 26, padR = 14, padT = 18, padB = 26;
    const uW = W - padL - padR, uH = H - padT - padB;
    const maxV = Math.max(1, ...points.map(p => p.val));
    const coords = points.map((p, i) => ({
      ...p,
      x: padL + (points.length === 1 ? uW / 2 : (i / (points.length - 1)) * uW),
      y: padT + uH - (p.val / maxV) * uH
    }));
    const lineD = coords.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
    const areaD = `${lineD} L${coords[coords.length - 1].x.toFixed(1)} ${(padT + uH).toFixed(1)} L${coords[0].x.toFixed(1)} ${(padT + uH).toFixed(1)} Z`;
    const stepLbl = Math.max(1, Math.ceil(coords.length / 7));

    return `<div class="bi-svg-chart">
      <svg viewBox="0 0 ${W} ${H}" width="100%" height="156">
        <line x1="${padL}" y1="${padT + uH}" x2="${W - padR}" y2="${padT + uH}" stroke="var(--border)" stroke-width="1"/>
        ${fillArea ? `<path d="${areaD}" fill="${color}" fill-opacity="0.14"/>` : ""}
        <path d="${lineD}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>
        ${coords.map((p, i) => {
          const attrs = dim && p.key ? `data-pbi-dim="${esc(dim)}" data-pbi-val="${esc(p.key)}"` : "";
          return `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4" fill="${color}" stroke="var(--card)" stroke-width="1.5" style="cursor:${dim ? "pointer" : "default"}" ${attrs}><title>${esc(p.label)}: ${p.valText ?? p.val}</title></circle>
          ${i % stepLbl === 0 || i === coords.length - 1 ? `<text x="${p.x.toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="var(--muted)" font-size="9.5">${esc(p.label)}</text>` : ""}`;
        }).join("")}
      </svg>
    </div>`;
  }

  function renderTreemap(items, { dim = "", selectedSet = null } = {}) {
    const list = (items || []).slice(0, 12);
    if (!list.length) return emptyHtml();
    const total = Math.max(1, list.reduce((s, x) => s + x.val, 0));
    const hasSel = selectedSet && selectedSet.size > 0;
    return `<div class="bi-treemap">${list.map((it, idx) => {
      const pct = Math.max(12, Math.round((it.val / total) * 100));
      const col = it.color || PALETTE[idx % PALETTE.length];
      const key = String(it.key ?? it.label);
      const isSel = hasSel && selectedSet.has(key);
      const cls = isSel ? " is-selected" : (hasSel ? " is-dimmed" : "");
      const attrs = dim ? `data-pbi-dim="${esc(dim)}" data-pbi-val="${esc(key)}"` : "";
      return `<button type="button" class="bi-tm-cell${cls}" style="flex:${pct} 1 ${Math.max(84, pct * 2.2)}px;--tm-c:${col}" ${attrs} title="${esc(it.label)}: ${it.val}">
        <b>${esc(it.label)}</b>
        <span>${esc(it.valText ?? String(it.val))}</span>
      </button>`;
    }).join("")}</div>`;
  }

  function renderHeatmap(rowLabels, colLabels, matrix, { rowDim = "", colDim = "", unit = "" } = {}) {
    if (!rowLabels.length || !colLabels.length) return emptyHtml();
    let maxV = 1;
    matrix.forEach(r => r.forEach(v => { if (v > maxV) maxV = v; }));
    return `<div class="bi-hm-wrap"><table class="bi-hm-table">
      <thead><tr><th></th>${colLabels.map(c => `<th>${esc(c)}</th>`).join("")}</tr></thead>
      <tbody>${rowLabels.map((rl, ri) => `<tr>
        <td class="bi-hm-row-lbl">${esc(rl)}</td>
        ${colLabels.map((cl, ci) => {
          const v = matrix[ri][ci] || 0;
          const alpha = v > 0 ? (0.15 + (v / maxV) * 0.65).toFixed(2) : "0";
          const attrs = rowDim ? `data-pbi-dim="${esc(rowDim)}" data-pbi-val="${esc(rl.toLowerCase())}"` : "";
          return `<td class="bi-hm-cell${v > 0 ? " has-v" : ""}" style="--hm-a:${alpha}" ${attrs} title="${esc(rl)} × ${esc(cl)}: ${v}${unit}">${v > 0 ? `${v}${unit}` : "—"}</td>`;
        }).join("")}
      </tr>`).join("")}</tbody>
    </table></div>`;
  }

  function renderScatter(points, { xLabel = "Cartões", yLabel = "Dias Viagem", dim = "" } = {}) {
    if (!points.length) return emptyHtml();
    const W = 420, H = 164, padL = 36, padR = 18, padT = 16, padB = 28;
    const uW = W - padL - padR, uH = H - padT - padB;
    const maxX = Math.max(1, ...points.map(p => p.x));
    const maxY = Math.max(1, ...points.map(p => p.y));
    return `<div class="bi-svg-chart">
      <svg viewBox="0 0 ${W} ${H}" width="100%" height="164">
        <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + uH}" stroke="var(--border)" stroke-width="1.2"/>
        <line x1="${padL}" y1="${padT + uH}" x2="${W - padR}" y2="${padT + uH}" stroke="var(--border)" stroke-width="1.2"/>
        <text x="${W / 2}" y="${H - 4}" text-anchor="middle" fill="var(--muted)" font-size="9.5">${esc(xLabel)}</text>
        <text x="11" y="${H / 2}" text-anchor="middle" fill="var(--muted)" font-size="9.5" transform="rotate(-90 11 ${H / 2})">${esc(yLabel)}</text>
        ${points.map((p, i) => {
          const cx = padL + (p.x / maxX) * uW;
          const cy = padT + uH - (p.y / maxY) * uH;
          const col = p.color || PALETTE[i % PALETTE.length];
          const attrs = dim ? `data-pbi-dim="${esc(dim)}" data-pbi-val="${esc(p.key || p.label)}"` : "";
          return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="7" fill="${esc(col)}" fill-opacity="0.82" stroke="#fff" stroke-width="1.5" style="cursor:pointer" ${attrs}><title>${esc(p.label)}: ${p.x} ${xLabel} · ${p.y} ${yLabel}</title></circle>
          <text x="${cx.toFixed(1)}" y="${(cy - 10).toFixed(1)}" text-anchor="middle" fill="var(--ink)" font-size="9">${esc(p.label.slice(0, 12))}</text>`;
        }).join("")}
      </svg>
    </div>`;
  }

  function renderSimpleTable(headers, rows, { openCardColIdx = -1, cardIds = [] } = {}) {
    if (!rows.length) return emptyHtml();
    return `<div class="bi-table-wrap"><table class="bi-table">
      <thead><tr>${headers.map(h => `<th>${esc(h)}</th>`).join("")}</tr></thead>
      <tbody>${rows.slice(0, 18).map((r, ri) => {
        const cid = cardIds[ri] || "";
        return `<tr${cid ? ` class="is-clickable" data-bi-open-card="${esc(cid)}"` : ""}>${r.map(cell => `<td>${esc(cell)}</td>`).join("")}</tr>`;
      }).join("")}</tbody>
    </table></div>`;
  }

  /* ---------- WRAPPER UNIVERSAL DE CARD (HOVER: TABELA / EXPANDIR / EXPORTAR) ---------- */
  const cardRegistry = new Map(); // cardId -> { title, headers, rows, drillCards, chartHtml }

  function wrapCard({ id, title, subtitle = "", span2 = false, chartHtml, headers = [], rows = [], drillCards = [] }) {
    cardRegistry.set(id, { id, title, subtitle, headers, rows, drillCards, chartHtml });
    const isTable = tableModeCards.has(id);
    const bodyHtml = isTable
      ? (rows.length ? renderSimpleTable(headers, rows) : emptyHtml())
      : chartHtml;

    return `<article class="card bi-card${span2 ? " bi-span2" : ""}" data-bi-card="${esc(id)}">
      <div class="bi-card-head">
        <div class="bi-card-titles">
          <h3>${esc(title)}</h3>
          ${subtitle ? `<span class="muted small">${esc(subtitle)}</span>` : ""}
        </div>
        <div class="bi-card-actions">
          ${rows.length ? `<button type="button" class="bi-act-btn${isTable ? " is-active" : ""}" data-bi-toggle-tbl="${esc(id)}" title="${esc(t("ui.bi_toggle_table", "Alternar Gráfico / Tabela"))}">${ico(isTable ? "chart" : "table", 13)}</button>` : ""}
          <button type="button" class="bi-act-btn" data-bi-expand="${esc(id)}" title="${esc(t("ui.bi_expand", "Expandir e ver cartões (Drill-down)"))}">${ico("eye", 13)}</button>
          ${rows.length ? `<button type="button" class="bi-act-btn" data-bi-csv="${esc(id)}" title="${esc(t("ui.bi_export_csv", "Exportar CSV"))}">${ico("download", 13)}</button>` : ""}
        </div>
      </div>
      <div class="bi-card-body">${bodyHtml}</div>
    </article>`;
  }

  /* ---------- LAYOUT PERSONALIZADO POR ABA ---------- */
  function getLayoutPrefs(state) {
    if (!state.biLayoutPrefs || typeof state.biLayoutPrefs !== "object") state.biLayoutPrefs = {};
    return state.biLayoutPrefs;
  }

  function applyCardLayout(tabId, cardDefs, state) {
    const prefs = getLayoutPrefs(state)[tabId];
    if (!prefs) return cardDefs;
    const hiddenSet = new Set(Array.isArray(prefs.hidden) ? prefs.hidden : []);
    const order = Array.isArray(prefs.order) ? prefs.order : [];
    const visible = cardDefs.filter(c => !hiddenSet.has(c.id));
    if (order.length) {
      visible.sort((a, b) => {
        const ia = order.indexOf(a.id), ib = order.indexOf(b.id);
        return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
      });
    }
    return visible;
  }

  /* ---------- CONSTRUTORES DAS 8 ABAS (62 CARDS NATIVOS) ---------- */
  function buildTabCards(tabId, ds, ctx) {
    const { cards, cols, colMap, tObj, tr } = ds;
    const cross = ctx.cross || {};
    const MON = window.MyPlanI18n?.getMonthNames ? window.MyPlanI18n.getMonthNames("short") : ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
    const WD = window.MyPlanI18n?.getWeekdayNames ? window.MyPlanI18n.getWeekdayNames("short") : ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

    if (tabId === "exec") {
      // 1. KPIs Executivos
      const donePct = tObj.totalCards > 0 ? Math.round((tObj.doneCards / tObj.totalCards) * 100) : 0;
      const kpiStripHtml = `<div class="bi-kpi-strip">
        ${[
          { lbl: t("ui.dash_total_cards", "Total de Cartões"), val: String(tObj.totalCards), sub: `${donePct}% ${t("ui.dash_completed", "Concluídos").toLowerCase()}`, col: "#2563eb", dim: "statuses", k: "done" },
          { lbl: t("ui.dash_travels_kpi", "Dias Únicos em Viagem"), val: `${tr.projectTotalDays}d`, sub: `${tr.projectTotalTrips} ${t("ui.tr_stat_trips", "Viagens").toLowerCase()}`, col: "#0ea5e9", dim: "travelOnly", k: "1" },
          { lbl: t("ui.dash_unique_dest", "Destinos Únicos"), val: String(tr.projectUniqueCitiesCount), sub: tr.projectTopCities[0] ? `Top 1: ${tr.projectTopCities[0].city}` : "—", col: "#8b5cf6", dim: "travelOnly", k: "1" },
          { lbl: t("ui.bi_active_conflicts", "Conflitos Ativos"), val: String(tr.totalConflicts || 0), sub: tr.totalConflicts ? t("ui.tc_loc_conflict_pl", "conflitos de localidade") : t("ui.bi_no_conflicts", "Sem choques"), col: tr.totalConflicts ? "#ef4444" : "#10b981", dim: "", k: "" },
          { lbl: t("ui.dash_overdue", "Prazos Vencidos"), val: String(ds.overdueCount), sub: `${ds.dueSoonCount} ${t("ui.dash_due_7d", "Vencem em 7d").toLowerCase()}`, col: ds.overdueCount ? "#ef4444" : "#f59e0b", dim: "statuses", k: "overdue" }
        ].map(k => `<button type="button" class="bi-kpi-card" style="--kc:${k.col}" ${k.dim ? `data-pbi-dim="${k.dim}" data-pbi-val="${k.k}"` : ""}>
          <span>${esc(k.lbl)}</span><strong>${esc(k.val)}</strong><small>${esc(k.sub)}</small>
        </button>`).join("")}
      </div>`;

      // 2. Funil por Lista/Status
      const colRows = Object.values(tObj.byColumn || {}).map(c => ({ key: c.id, label: c.title, val: c.count, color: c.color }));
      // 3. Tipos de Cartão (Donut)
      const typeSegs = Object.values(tObj.byType || {}).sort((a, b) => b.count - a.count).map(it => ({ key: it.type, label: it.type, val: it.count, color: ctx.getTypeInfo(it.type)?.color }));
      // 4. Evolução Mensal: Planejados vs Concluídos
      const moRows = ds.byMonth.slice(-10).map(m => {
        const [yr, mo] = m.ym.split("-");
        const pct = m.total ? Math.round((m.done / m.total) * 100) : 0;
        return { key: m.ym, label: `${MON[+mo - 1]}/${yr.slice(2)}`, val: m.total, valText: `${m.done}/${m.total}`, tooltip: `${m.ym}: ${m.total} planejados, ${m.done} concluídos (${pct}%)` };
      });
      // 5. Saúde / Pontualidade (Gauge)
      const onTimeTotal = ds.doneCount + ds.onTrackCount;
      const healthPct = cards.length ? Math.round((onTimeTotal / cards.length) * 100) : 100;
      // 6. Heatmap Anual (12 meses x 4 semanas)
      const yrNow = cards.find(c => c.start)?.start?.slice(0, 4) || String(new Date().getFullYear());
      const hmCols = ["S1", "S2", "S3", "S4"];
      const hmMat = MON.map((_, mi) => {
        const ymPfx = `${yrNow}-${String(mi + 1).padStart(2, "0")}`;
        const row = [0, 0, 0, 0];
        ds.byDayLoad.forEach((cnt, iso) => {
          if (iso.startsWith(ymPfx)) {
            const d = parseInt(iso.slice(8, 10), 10);
            const bucket = Math.min(3, Math.floor((d - 1) / 8));
            row[bucket] += cnt;
          }
        });
        return row;
      });
      // 7. Tags Treemap
      const tagItems = ds.byTag.map(([k, v]) => ({ key: k, label: `#${k}`, val: v }));
      // 8. Curva S (Progresso Acumulado)
      let accPlan = 0;
      const sCurvePts = ds.byMonth.slice(-12).map(m => {
        accPlan += m.done;
        const [yr, mo] = m.ym.split("-");
        return { key: m.ym, label: `${MON[+mo - 1]}/${yr.slice(2)}`, val: accPlan };
      });
      // 9. Próximos Marcos Críticos (30 dias)
      const next30 = cards.filter(c => c.start && c.start >= ctx.today && !ctx.isCardDone(c, cols)).slice(0, 10);
      // 10. Resumo Executivo por Categoria
      const catSummaryRows = Object.values(tObj.byType || {}).sort((a, b) => b.count - a.count).map(it => {
        const sub = cards.filter(c => c.type === it.type);
        const dn = sub.filter(c => ctx.isCardDone(c, cols)).length;
        const late = sub.filter(c => !ctx.isCardDone(c, cols) && (c.end || c.start) && (c.end || c.start) < ctx.today).length;
        const pct = it.count ? Math.round((dn / it.count) * 100) : 0;
        return [it.type, it.count, `${pct}%`, dn, late];
      });

      return [
        { id: "c01_kpis", title: t("ui.bi_c01", "Indicadores Executivos"), span2: true, chartHtml: kpiStripHtml, headers: ["Indicador", "Valor"], rows: [["Total", tObj.totalCards], ["Concluídos", tObj.doneCards], ["Dias Viagem", tr.projectTotalDays], ["Destinos", tr.projectUniqueCitiesCount], ["Atrasados", ds.overdueCount]], drillCards: cards },
        { id: "c02_funnel", title: t("ui.dash_by_list", "Funil de Progresso por Lista"), subtitle: t("ui.dash_click_filter_all", "Clique para filtrar"), chartHtml: renderHBars(colRows, { dim: "cols", selectedSet: cross.cols }), headers: ["Lista", "Cartões"], rows: colRows.map(r => [r.label, r.val]), drillCards: cards },
        { id: "c03_types", title: t("ui.dash_by_type", "Distribuição por Tipo de Cartão"), subtitle: t("ui.dash_click_donut", "Clique na rosca"), chartHtml: renderDonut(typeSegs, { centerVal: `${donePct}%`, centerSub: `${tObj.doneCards}/${tObj.totalCards}`, dim: "types", selectedSet: cross.types }), headers: ["Tipo", "Cartões"], rows: typeSegs.map(s => [s.label, s.val]), drillCards: cards },
        { id: "c04_monthly_plan", title: t("ui.bi_c04", "Evolução Mensal: Planejados vs. Concluídos"), chartHtml: renderVBars(moRows, { dim: "months", selectedSet: cross.months, showAvg: true }), headers: ["Mês", "Concluídos / Total"], rows: moRows.map(r => [r.label, r.valText]), drillCards: cards },
        { id: "c05_health", title: t("ui.bi_c05", "Saúde do Projeto (Pontualidade)"), chartHtml: renderGauge(healthPct, t("ui.bi_on_time", "No Prazo"), `${ds.doneCount} concl. · ${ds.onTrackCount} em dia · ${ds.overdueCount} atrasados`), headers: ["Status", "Qtd"], rows: [["Concluídos", ds.doneCount], ["Em dia", ds.onTrackCount], ["Vencem 7d", ds.dueSoonCount], ["Atrasados", ds.overdueCount]], drillCards: cards },
        { id: "c06_annual_hm", title: t("ui.bi_c06", `Mapa de Calor Anual (${yrNow})`), chartHtml: renderHeatmap(MON, hmCols, hmMat), headers: ["Mês", ...hmCols], rows: MON.map((m, i) => [m, ...hmMat[i]]), drillCards: cards },
        { id: "c07_tags", title: t("ui.bi_c07", "Distribuição por Tags Principais"), chartHtml: renderTreemap(tagItems), headers: ["Tag", "Cartões"], rows: tagItems.map(x => [x.label, x.val]), drillCards: cards },
        { id: "c08_scurve", title: t("ui.bi_c08", "Curva S — Entregas Acumuladas"), chartHtml: renderAreaLine(sCurvePts, { color: "#10b981", dim: "months" }), headers: ["Mês", "Acumulado"], rows: sCurvePts.map(p => [p.label, p.val]), drillCards: cards },
        { id: "c09_milestones", title: t("ui.bi_c09", "Próximos Marcos Críticos"), chartHtml: renderSimpleTable(["Data", "Evento", "Lista", "%"], next30.map(c => [ctx.fmtShortBR(c.start), c.name, colMap.get(c.columnId)?.title || "—", `${c.progress || 0}%`]), { cardIds: next30.map(c => c.id) }), headers: ["Data", "Evento", "Lista", "%"], rows: next30.map(c => [ctx.fmtBR(c.start), c.name, colMap.get(c.columnId)?.title || "—", `${c.progress || 0}%`]), drillCards: next30 },
        { id: "c10_cat_summary", title: t("ui.bi_c10", "Resumo Executivo por Categoria"), span2: true, chartHtml: renderSimpleTable(["Categoria", "Total", "% Concl.", "Concluídos", "Atrasados"], catSummaryRows), headers: ["Categoria", "Total", "% Concl.", "Concluídos", "Atrasados"], rows: catSummaryRows, drillCards: cards }
      ];
    }

    if (tabId === "ops") {
      const moVol = ds.byMonth.slice(-12).map(m => ({ key: m.ym, label: `${MON[+m.ym.slice(5, 7) - 1]}/${m.ym.slice(2, 4)}`, val: m.total }));
      const wkPts = [...ds.byWeek.entries()].sort((a, b) => a[0] - b[0]).map(([w, v]) => ({ label: `S${w}`, val: v }));
      const peakDays = [...ds.byDayLoad.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([iso, v]) => ({ label: ctx.fmtBR(iso), val: v, valText: `${v} simult.` }));
      const durByType = Object.keys(tObj.byType || {}).map(tp => {
        const sub = cards.filter(c => c.type === tp);
        const avg = sub.length ? sub.reduce((s, c) => s + ctx.cardDurationDays(c), 0) / sub.length : 0;
        return { key: tp, label: tp, val: Number(avg.toFixed(1)), valText: `${avg.toFixed(1)}d`, color: ctx.getTypeInfo(tp)?.color };
      }).sort((a, b) => b.val - a.val);
      const dowRows = WD.map((d, i) => ({ label: d, val: ds.byDow[i] || 0 }));
      const top10Dur = cards.slice().sort((a, b) => ctx.cardDurationDays(b) - ctx.cardDurationDays(a)).slice(0, 10).map(c => ({ label: c.name, val: ctx.cardDurationDays(c), valText: `${ctx.cardDurationDays(c)}d`, cardId: c.id }));
      const qRows = [...ds.byQuarterType.entries()].map(([q, mp]) => ({ label: q, val: [...mp.values()].reduce((s, v) => s + v, 0) }));
      const sqSegs = [
        { label: "Data Completa", val: ds.schedQuality.complete, color: "#10b981" },
        { label: "Apenas Início", val: ds.schedQuality.startOnly, color: "#f59e0b" },
        { label: "Sem Data", val: ds.schedQuality.undated, color: "#ef4444" }
      ];
      const chrono = cards.slice().sort((a, b) => String(a.start || "9999").localeCompare(String(b.start || "9999")));
      return [
        { id: "c11_mo_vol", title: t("ui.bi_c11", "Volume de Eventos por Mês"), chartHtml: renderVBars(moVol, { dim: "months", selectedSet: cross.months, showAvg: true }), headers: ["Mês", "Eventos"], rows: moVol.map(x => [x.label, x.val]), drillCards: cards },
        { id: "c12_wk_vol", title: t("ui.bi_c12", "Volume por Semana do Ano (S1–S52)"), chartHtml: renderAreaLine(wkPts, { color: "#0ea5e9" }), headers: ["Semana", "Eventos"], rows: wkPts.map(x => [x.label, x.val]), drillCards: cards },
        { id: "c13_peaks", title: t("ui.bi_c13", "Picos de Simultaneidade por Dia"), chartHtml: renderHBars(peakDays), headers: ["Dia", "Eventos Simultâneos"], rows: peakDays.map(x => [x.label, x.val]), drillCards: cards },
        { id: "c14_dur_type", title: t("ui.bi_c14", "Duração Média por Tipo (dias)"), chartHtml: renderHBars(durByType, { dim: "types", selectedSet: cross.types }), headers: ["Tipo", "Média (d)"], rows: durByType.map(x => [x.label, x.val]), drillCards: cards },
        { id: "c15_dow", title: t("ui.bi_c15", "Distribuição por Dia da Semana"), chartHtml: renderVBars(dowRows), headers: ["Dia", "Inícios"], rows: dowRows.map(x => [x.label, x.val]), drillCards: cards },
        { id: "c16_top_dur", title: t("ui.bi_c16", "Top 10 Eventos de Maior Duração"), chartHtml: renderHBars(top10Dur), headers: ["Evento", "Dias"], rows: top10Dur.map(x => [x.label, x.val]), drillCards: cards },
        { id: "c17_quarter", title: t("ui.bi_c17", "Distribuição por Trimestre (Q1–Q4)"), chartHtml: renderVBars(qRows), headers: ["Trimestre", "Eventos"], rows: qRows.map(x => [x.label, x.val]), drillCards: cards },
        { id: "c18_sched_q", title: t("ui.bi_c18", "Qualidade de Agendamento"), chartHtml: renderDonut(sqSegs, { centerVal: `${cards.length}`, centerSub: "total" }), headers: ["Qualidade", "Qtd"], rows: sqSegs.map(x => [x.label, x.val]), drillCards: cards },
        { id: "c19_chrono_tbl", title: t("ui.bi_c19", "Tabela Cronológica Completa"), span2: true, chartHtml: renderSimpleTable(["Data", "Tipo", "Evento", "Lista", "Local", "%"], chrono.map(c => [c.start ? ctx.fmtBR(c.start) : "—", c.type || "—", c.name, colMap.get(c.columnId)?.title || "—", c.location || "—", `${c.progress || 0}%`]), { cardIds: chrono.map(c => c.id) }), headers: ["Data", "Tipo", "Evento", "Lista", "Local", "%"], rows: chrono.map(c => [c.start ? ctx.fmtBR(c.start) : "—", c.type || "—", c.name, colMap.get(c.columnId)?.title || "—", c.location || "—", `${c.progress || 0}%`]), drillCards: chrono }
      ];
    }

    if (tabId === "travels") {
      const topCitiesDays = (tr.projectTopCities || []).filter(c => c.city !== "Sem local definido").slice().sort((a, b) => b.days - a.days).map(c => ({ key: c.city.toLowerCase(), label: c.city, val: c.days, valText: `${c.days}d (${c.pctDays}%)` }));
      const topCitiesFreq = (tr.projectTopCities || []).filter(c => c.city !== "Sem local definido").map(c => ({ key: c.city.toLowerCase(), label: c.city, val: c.trips, valText: `${c.trips}× (${c.days}d)` }));
      const trMonths = (tr.monthsSorted || []).map(m => ({ key: m.ym, label: `${MON[+m.ym.slice(5, 7) - 1]}/${m.ym.slice(2, 4)}`, val: m.days, valText: `${m.days}d` }));
      const hmPeople = (tr.people || []).slice(0, 8).map(p => p.name);
      const hmCities = topCitiesFreq.slice(0, 6).map(c => c.label);
      const hmMat = (tr.people || []).slice(0, 8).map(p => hmCities.map(city => p.citiesMap?.get(city)?.days || 0));
      const seatSegs = [
        { label: "Em Viagem", val: ds.travelCardsCount, color: "#0ea5e9" },
        { label: "Em Sede", val: ds.seatCards, color: "#64748b" }
      ];
      const modSegs = [
        { label: "Aéreo", val: ds.transportModes.air, color: "#2563eb" },
        { label: "Terrestre", val: ds.transportModes.ground, color: "#10b981" },
        { label: "Outros / N/I", val: ds.transportModes.other, color: "#94a3b8" }
      ];
      const condBuckets = { d1: 0, d2_4: 0, d5_10: 0, d10p: 0 };
      (tr.projectEntries || []).forEach(e => {
        const d = Number(e.dur || 0);
        if (d <= 1) condBuckets.d1++;
        else if (d <= 4) condBuckets.d2_4++;
        else if (d <= 10) condBuckets.d5_10++;
        else condBuckets.d10p++;
      });
      const histRows = [
        { label: "1d (Bate-volta)", val: condBuckets.d1, color: "#38bdf8" },
        { label: "2–4d (Curta)", val: condBuckets.d2_4, color: "#2563eb" },
        { label: "5–10d (Média)", val: condBuckets.d5_10, color: "#8b5cf6" },
        { label: "10+d (Longa)", val: condBuckets.d10p, color: "#f59e0b" }
      ];
      const auditRows = [];
      (tr.people || []).forEach(p => {
        (p.conflicts || []).forEach(cf => {
          auditRows.push([p.name, "Conflito de Localidade", `${cf.a.card.name} (${cf.a.city})`, `${cf.b.card.name} (${cf.b.city})`]);
        });
      });
      const trTot = tr.totals || {};
      const trFin = tr.finance || {};
      const money = ctx.money || (v => String(v));
      const kpiHtml = `<div class="pro-travels-person-stats">
        <div class="pro-travels-pstat"><span>${esc(t("trv.kpiPeople", "Pessoas em viagem"))}</span><strong>${trTot.travelersCount || 0}/${trTot.teamCount || 0}</strong></div>
        <div class="pro-travels-pstat"><span>${esc(t("ui.tr_stat_trips", "Viagens"))}</span><strong>${tr.projectTotalTrips}</strong></div>
        <div class="pro-travels-pstat"><span>${esc(t("ui.tr_stat_days", "Dias Únicos"))}</span><strong>${tr.projectTotalDays}d</strong></div>
        <div class="pro-travels-pstat"><span>${esc(t("ui.tr_stat_avg", "Média"))}</span><strong>${(tr.projectAvgDays || 0).toFixed(1).replace(".", ",")}d</strong></div>
        <div class="pro-travels-pstat"><span>${esc(t("ui.tr_stat_dests", "Destinos"))}</span><strong>${tr.projectUniqueCitiesCount}</strong></div>
        ${ctx.isBrazilianMilitary ? `<div class="pro-travels-pstat"><span>${esc(t("trv.biFinance", "Diárias + GratRep"))}</span><strong>${esc(money(trFin.total || 0))}</strong></div>` : ""}
      </div>`;
      return [
        { id: "c20_tr_kpis", title: t("ui.bi_c20", "KPIs Consolidados de Viagem (Deduplicados)"), span2: true, chartHtml: kpiHtml, headers: ["Métrica", "Valor"], rows: [["Viagens", tr.projectTotalTrips], ["Dias Únicos", tr.projectTotalDays], ["Média", (tr.projectAvgDays || 0).toFixed(1)], ["Destinos", tr.projectUniqueCitiesCount]], drillCards: (tr.projectEntries || []).map(e => e.card) },
        { id: "c21_dest_days", title: t("ui.bi_c21", "Top Destinos por Dias Únicos"), chartHtml: renderHBars(topCitiesDays, { dim: "cities", selectedSet: cross.cities }), headers: ["Cidade", "Dias Únicos"], rows: topCitiesDays.map(c => [c.label, c.val]), drillCards: cards },
        { id: "c22_dest_freq", title: t("ui.bi_c22", "Top Destinos por Frequência"), chartHtml: renderHBars(topCitiesFreq, { dim: "cities", selectedSet: cross.cities }), headers: ["Cidade", "Idas"], rows: topCitiesFreq.map(c => [c.label, c.val]), drillCards: cards },
        { id: "c23_tr_season", title: t("ui.bi_c23", "Sazonalidade de Viagens por Mês"), chartHtml: renderVBars(trMonths, { dim: "months", selectedSet: cross.months, showAvg: true }), headers: ["Mês", "Dias"], rows: trMonths.map(m => [m.label, m.val]), drillCards: cards },
        { id: "c24_tr_hm", title: t("ui.bi_c24", "Matriz de Calor: Responsável × Cidade"), chartHtml: renderHeatmap(hmPeople, hmCities, hmMat, { rowDim: "assignees", unit: "d" }), headers: ["Responsável", ...hmCities], rows: hmPeople.map((p, i) => [p, ...hmMat[i]]), drillCards: cards },
        { id: "c25_seat_vs_tr", title: t("ui.bi_c25", "Proporção: Em Sede vs. Em Viagem"), chartHtml: renderDonut(seatSegs, { centerVal: `${ds.travelCardsCount}`, centerSub: "viagens", dim: "travelOnly" }), headers: ["Tipo", "Cartões"], rows: seatSegs.map(x => [x.label, x.val]), drillCards: cards },
        { id: "c26_modal", title: t("ui.bi_c26", "Meios de Transporte & Distância"), subtitle: ds.totalKm > 0 ? `${Math.round(ds.totalKm).toLocaleString("pt-BR")} km` : "", chartHtml: renderDonut(modSegs, { centerVal: `${ds.travelCardsCount}`, centerSub: "modais" }), headers: ["Modal", "Qtd"], rows: modSegs.map(x => [x.label, x.val]), drillCards: cards },
        { id: "c27_tr_hist", title: t("ui.bi_c27", "Duração das Viagens (Histograma)"), chartHtml: renderVBars(histRows), headers: ["Faixa", "Viagens"], rows: histRows.map(x => [x.label, x.val]), drillCards: cards },
        { id: "c28_tr_gen_list", title: t("ui.tr_view_general", "Relatório Geral de Viagens do Projeto"), span2: true, chartHtml: renderSimpleTable(["Data", "Viagem", "Cidade", "Responsáveis", "Dias", "%"], (tr.projectEntries || []).map(e => [e.start ? ctx.fmtShortBR(e.start) : "—", e.combinedTitle || e.card?.name || "—", e.city, (e.travelers || []).join(", "), `${e.dur}d`, `${e.pctDays}%`]), { cardIds: (tr.projectEntries || []).map(e => e.card?.id) }), headers: ["Data", "Viagem", "Cidade", "Responsáveis", "Dias", "%"], rows: (tr.projectEntries || []).map(e => [e.start ? ctx.fmtBR(e.start) : "—", e.combinedTitle || e.card?.name || "—", e.city, (e.travelers || []).join(", "), e.dur, `${e.pctDays}%`]), drillCards: (tr.projectEntries || []).flatMap(e => e.cards || [e.card]) },
        { id: "c29_tr_audit", title: t("ui.bi_c29", "Auditoria de Viagens & Conflitos"), span2: true, chartHtml: auditRows.length ? renderSimpleTable(["Responsável", "Tipo", "Evento A", "Evento B"], auditRows) : emptyHtml(t("ui.bi_no_conflicts", "Nenhum conflito de localidade detectado.")), headers: ["Responsável", "Tipo", "Evento A", "Evento B"], rows: auditRows, drillCards: cards }
      ];
    }

    if (tabId === "team") {
      const asgMap = new Map();
      cards.forEach(c => {
        const list = ctx.getCardAssigneesList(c);
        const done = ctx.isCardDone(c, cols);
        const late = !done && (c.end || c.start) && (c.end || c.start) < ctx.today;
        (list.length ? list : [{ name: "Sem responsável" }]).forEach(a => {
          const k = a.name.toLowerCase();
          if (!asgMap.has(k)) asgMap.set(k, { key: a.name === "Sem responsável" ? "__none__" : k, name: a.name, total: 0, done: 0, late: 0, byType: new Map(), color: a.name === "Sem responsável" ? "#64748b" : ctx.colorForAssignee(a.name).hex });
          const r = asgMap.get(k);
          r.total++;
          if (done) r.done++;
          if (late) r.late++;
          const tp = c.type || "Outro";
          r.byType.set(tp, (r.byType.get(tp) || 0) + 1);
        });
      });
      const teamArr = [...asgMap.values()].sort((a, b) => b.total - a.total);
      const trByP = new Map((tr.people || []).map(p => [p.key, p]));
      const totalRows = teamArr.map(p => ({ key: p.key, label: p.name, val: p.total, valText: `${p.total} (${p.done} concl.)`, color: p.color }));
      const daysRows = (tr.people || []).map(p => ({ key: p.key, label: p.name, val: p.totalDays, valText: `${p.totalDays}d (${p.tripCount}v)`, color: p.color.hex }));
      const pctRows = teamArr.map(p => ({ key: p.key, label: p.name, val: p.total ? Math.round((p.done / p.total) * 100) : 0, valText: `${p.total ? Math.round((p.done / p.total) * 100) : 0}%`, color: p.color }));
      const lateRows = teamArr.filter(p => p.late > 0).sort((a, b) => b.late - a.late).map(p => ({ key: p.key, label: p.name, val: p.late, color: "#ef4444" }));
      const topTypes = Object.keys(tObj.byType || {}).slice(0, 6);
      const hmMat = teamArr.slice(0, 8).map(p => topTypes.map(tp => p.byType.get(tp) || 0));
      const scatterPts = teamArr.slice(0, 12).map(p => ({ key: p.key, label: p.name, x: p.total, y: trByP.get(p.key)?.totalDays || 0, color: p.color }));
      const matrixRows = teamArr.map(p => {
        const tp = trByP.get(p.key);
        const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
        return [p.name, p.total, p.done, `${pct}%`, tp?.tripCount || 0, `${tp?.totalDays || 0}d`, `${(tp?.avgDays || 0).toFixed(1)}d`, p.late];
      });
      const destPersonRows = (tr.destStacked || []).slice(0, 8).map(d => ({ key: d.city.toLowerCase(), label: d.city, val: d.days, valText: `${d.trips}× · ${d.days}d` }));
      const moTeamPts = ds.byMonth.slice(-8).map(m => ({ key: m.ym, label: `${MON[+m.ym.slice(5, 7) - 1]}/${m.ym.slice(2, 4)}`, val: m.total }));

      return [
        { id: "c30_team_total", title: t("ui.bi_c30", "Total de Cartões por Responsável"), chartHtml: renderHBars(totalRows, { dim: "assignees", selectedSet: cross.assignees }), headers: ["Responsável", "Cartões"], rows: totalRows.map(r => [r.label, r.val]), drillCards: cards },
        { id: "c31_team_days", title: t("ui.bi_c31", "Dias Únicos Viajando por Responsável"), chartHtml: renderHBars(daysRows, { dim: "assignees", selectedSet: cross.assignees }), headers: ["Responsável", "Dias Únicos"], rows: daysRows.map(r => [r.label, r.val]), drillCards: cards },
        { id: "c32_team_pct", title: t("ui.bi_c32", "Taxa de Conclusão por Responsável (%)"), chartHtml: renderHBars(pctRows, { dim: "assignees", selectedSet: cross.assignees }), headers: ["Responsável", "% Conclusão"], rows: pctRows.map(r => [r.label, r.valText]), drillCards: cards },
        { id: "c33_team_late", title: t("ui.bi_c33", "Pendências em Atraso por Responsável"), chartHtml: renderHBars(lateRows, { dim: "assignees", selectedSet: cross.assignees }), headers: ["Responsável", "Atrasados"], rows: lateRows.map(r => [r.label, r.val]), drillCards: cards },
        { id: "c34_team_hm", title: t("ui.bi_c34", "Matriz: Responsável × Tipo de Cartão"), chartHtml: renderHeatmap(teamArr.slice(0, 8).map(p => p.name), topTypes, hmMat, { rowDim: "assignees" }), headers: ["Responsável", ...topTypes], rows: teamArr.slice(0, 8).map((p, i) => [p.name, ...hmMat[i]]), drillCards: cards },
        { id: "c35_team_mo", title: t("ui.bi_c35", "Carga Mensal da Equipe"), chartHtml: renderAreaLine(moTeamPts, { color: "#8b5cf6", dim: "months" }), headers: ["Mês", "Cartões"], rows: moTeamPts.map(r => [r.label, r.val]), drillCards: cards },
        { id: "c36_team_dest", title: t("ui.dash_top_dest_person", "Top Destinos por Responsável"), chartHtml: renderHBars(destPersonRows, { dim: "cities", selectedSet: cross.cities }), headers: ["Destino", "Dias"], rows: destPersonRows.map(r => [r.label, r.val]), drillCards: cards },
        { id: "c37_scatter", title: t("ui.bi_c37", "Equilíbrio de Carga (Cartões × Dias Viagem)"), chartHtml: renderScatter(scatterPts, { xLabel: "Cartões", yLabel: "Dias Viagem", dim: "assignees" }), headers: ["Responsável", "Cartões", "Dias Viagem"], rows: scatterPts.map(p => [p.label, p.x, p.y]), drillCards: cards },
        { id: "c38_team_tbl", title: t("ui.bi_c38", "Matriz de Desempenho da Equipe"), span2: true, chartHtml: renderSimpleTable(["Responsável", "Cartões", "Concl.", "%", "Viagens", "Dias Únicos", "Média", "Atrasos"], matrixRows), headers: ["Responsável", "Cartões", "Concl.", "%", "Viagens", "Dias Únicos", "Média", "Atrasos"], rows: matrixRows, drillCards: cards }
      ];
    }

    if (tabId === "checklist") {
      const totalC = ds.chkItems.length;
      const doneC = ds.chkItems.filter(x => x.done).length;
      const pctC = totalC ? Math.round((doneC / totalC) * 100) : 0;
      const prioRows = ["Alta", "Média", "Baixa"].map((p, i) => ({
        label: p,
        val: (ds.chkByPrio[p]?.done || 0) + (ds.chkByPrio[p]?.pend || 0),
        valText: `${ds.chkByPrio[p]?.done || 0}/${(ds.chkByPrio[p]?.done || 0) + (ds.chkByPrio[p]?.pend || 0)}`,
        color: ["#ef4444", "#f59e0b", "#10b981"][i]
      }));
      const dueRows = [
        { label: "Vencidos", val: ds.chkByDue.overdue, color: "#ef4444" },
        { label: "Hoje", val: ds.chkByDue.today, color: "#f59e0b" },
        { label: "Próx. 7d", val: ds.chkByDue.next7, color: "#38bdf8" },
        { label: "Futuros", val: ds.chkByDue.future, color: "#10b981" },
        { label: "Sem Prazo", val: ds.chkByDue.undated, color: "#94a3b8" }
      ];
      const topPendCards = cards.map(c => ({ label: c.name, val: (c.subtasks || []).filter(s => !s.done).length, cardId: c.id })).filter(x => x.val > 0).sort((a, b) => b.val - a.val).slice(0, 10);
      const byTypeRows = [...ds.chkByType.entries()].map(([tp, v]) => ({ key: tp, label: tp, val: v.total ? Math.round((v.done / v.total) * 100) : 0, valText: `${v.total ? Math.round((v.done / v.total) * 100) : 0}% (${v.done}/${v.total})` }));
      const agingRows = [
        { label: "0–7 dias", val: ds.chkAging.d0_7, color: "#10b981" },
        { label: "8–30 dias", val: ds.chkAging.d8_30, color: "#f59e0b" },
        { label: "30+ dias", val: ds.chkAging.d30p, color: "#ef4444" }
      ];
      const wkDonePts = [...ds.chkDoneByWeek.entries()].sort((a, b) => a[0] - b[0]).map(([w, v]) => ({ label: `S${w}`, val: v }));
      const critItems = ds.chkItems.filter(x => !x.done).sort((a, b) => String(a.due || "9999").localeCompare(String(b.due || "9999"))).slice(0, 14);

      return [
        { id: "c39_chk_prog", title: t("ui.bi_c39", "Progresso Global de Checklists"), chartHtml: renderGauge(pctC, t("ui.dash_completed", "Concluídos"), `${doneC} de ${totalC} itens (${totalC - doneC} pendentes)`), headers: ["Status", "Itens"], rows: [["Concluídos", doneC], ["Pendentes", totalC - doneC]], drillCards: cards },
        { id: "c40_chk_prio", title: t("ui.bi_c40", "Itens de Checklist por Prioridade"), chartHtml: renderVBars(prioRows), headers: ["Prioridade", "Concl./Total"], rows: prioRows.map(r => [r.label, r.valText]), drillCards: cards },
        { id: "c41_chk_due", title: t("ui.bi_c41", "Prazos de Checklist"), chartHtml: renderVBars(dueRows), headers: ["Prazo", "Itens"], rows: dueRows.map(r => [r.label, r.val]), drillCards: cards },
        { id: "c42_chk_top_cards", title: t("ui.bi_c42", "Top 10 Cartões com Mais Pendências"), chartHtml: renderHBars(topPendCards), headers: ["Cartão", "Pendentes"], rows: topPendCards.map(r => [r.label, r.val]), drillCards: cards },
        { id: "c43_chk_type", title: t("ui.bi_c43", "Execução de Checklist por Tipo (%)"), chartHtml: renderHBars(byTypeRows, { dim: "types", selectedSet: cross.types }), headers: ["Tipo", "% Execução"], rows: byTypeRows.map(r => [r.label, r.valText]), drillCards: cards },
        { id: "c44_chk_aging", title: t("ui.bi_c44", "Envelhecimento de Pendências (Aging)"), chartHtml: renderVBars(agingRows), headers: ["Faixa", "Itens"], rows: agingRows.map(r => [r.label, r.val]), drillCards: cards },
        { id: "c45_chk_wk", title: t("ui.bi_c45", "Itens Concluídos por Semana"), chartHtml: renderAreaLine(wkDonePts, { color: "#10b981" }), headers: ["Semana", "Concluídos"], rows: wkDonePts.map(r => [r.label, r.val]), drillCards: cards },
        { id: "c46_chk_tbl", title: t("ui.bi_c46", "Tabela de Prazos Críticos de Checklist"), span2: true, chartHtml: renderSimpleTable(["Item", "Cartão Origem", "Responsável", "Prazo", "Prioridade"], critItems.map(x => [x.text, x.cardName, x.assignee, x.due ? ctx.fmtBR(x.due) : "—", x.prio]), { cardIds: critItems.map(x => x.cardId) }), headers: ["Item", "Cartão Origem", "Responsável", "Prazo", "Prioridade"], rows: critItems.map(x => [x.text, x.cardName, x.assignee, x.due ? ctx.fmtBR(x.due) : "—", x.prio]), drillCards: cards }
      ];
    }

    if (tabId === "risks") {
      const confRows = [];
      (tr.people || []).forEach(p => {
        (p.conflicts || []).forEach(cf => confRows.push([p.name, cf.a.card.name, cf.a.city, cf.b.card.name, cf.b.city]));
      });
      const sevRows = [
        { label: "1–7 dias", val: ds.overdueSeverity.d1_7, color: "#f59e0b" },
        { label: "8–30 dias", val: ds.overdueSeverity.d8_30, color: "#f97316" },
        { label: "30+ dias", val: ds.overdueSeverity.d30p, color: "#ef4444" }
      ];
      const govSegs = [
        { label: "Com Anexos/Links", val: ds.withAttach, color: "#10b981" },
        { label: "Sem Anexos", val: Math.max(0, cards.length - ds.withAttach), color: "#94a3b8" }
      ];
      const meetRows = ds.meetByMonth.slice(-8).map(m => ({ label: `${MON[+m.ym.slice(5, 7) - 1]}/${m.ym.slice(2, 4)}`, val: m.scheduled, valText: `${m.done}/${m.scheduled}` }));
      const minRows = [...ds.minutesByMonth.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([ym, v]) => ({ label: `${MON[+ym.slice(5, 7) - 1]}/${ym.slice(2, 4)}`, val: v }));
      const hygRows = [
        { label: "Sem Responsável", val: ds.hygiene.noAssignee, color: "#f59e0b" },
        { label: "Sem Data", val: ds.hygiene.noDate, color: "#ef4444" },
        { label: "Sem Local", val: ds.hygiene.noLocation, color: "#64748b" },
        { label: "Sem Tipo", val: ds.hygiene.noType, color: "#8b5cf6" }
      ];
      const riskCards = cards.filter(c => (!ctx.isCardDone(c, cols) && (c.end || c.start) && (c.end || c.start) < ctx.today) || !ctx.getCardAssigneesList(c).length).slice(0, 14);
      const crossModeRows = ds.byMonth.slice(-8).map(m => ({ label: `${MON[+m.ym.slice(5, 7) - 1]}/${m.ym.slice(2, 4)}`, val: m.total }));

      return [
        { id: "c47_conf_panel", title: t("ui.bi_c47", "Painel de Conflitos de Localidade"), chartHtml: confRows.length ? renderSimpleTable(["Responsável", "Evento A", "Local A", "Evento B", "Local B"], confRows) : emptyHtml(t("ui.bi_no_conflicts", "Nenhum conflito de localidade ativo.")), headers: ["Responsável", "Evento A", "Local A", "Evento B", "Local B"], rows: confRows, drillCards: cards },
        { id: "c48_cross_mode", title: t("ui.bi_c48", "Densidade Mensal (Agenda Unificada)"), chartHtml: renderVBars(crossModeRows), headers: ["Mês", "Eventos"], rows: crossModeRows.map(r => [r.label, r.val]), drillCards: cards },
        { id: "c49_late_sev", title: t("ui.bi_c49", "Atrasados por Gravidade"), chartHtml: renderVBars(sevRows), headers: ["Gravidade", "Cartões"], rows: sevRows.map(r => [r.label, r.val]), drillCards: cards },
        { id: "c50_gov_att", title: t("ui.bi_c50", "Cobertura de Governança (Anexos)"), chartHtml: renderDonut(govSegs, { centerVal: `${cards.length ? Math.round((ds.withAttach / cards.length) * 100) : 0}%`, centerSub: "com anexo" }), headers: ["Estado", "Cartões"], rows: govSegs.map(r => [r.label, r.val]), drillCards: cards },
        { id: "c51_meet", title: t("ui.bi_c51", "Reuniões (Meet) Agendadas vs. Realizadas"), chartHtml: renderVBars(meetRows), headers: ["Mês", "Realiz./Agend."], rows: meetRows.map(r => [r.label, r.valText]), drillCards: cards },
        { id: "c52_minutes", title: t("ui.bi_c52", "Atas de Reunião Registradas por Mês"), subtitle: `${ds.withMinutes} ata(s)`, chartHtml: renderVBars(minRows), headers: ["Mês", "Atas"], rows: minRows.map(r => [r.label, r.val]), drillCards: cards },
        { id: "c53_hygiene", title: t("ui.bi_c53", "Radar de Higiene de Dados"), chartHtml: renderHBars(hygRows), headers: ["Lacuna", "Cartões"], rows: hygRows.map(r => [r.label, r.val]), drillCards: cards },
        { id: "c54_risk_tbl", title: t("ui.bi_c54", "Tabela Consolidada de Riscos & Ações"), span2: true, chartHtml: renderSimpleTable(["Cartão", "Motivo", "Data", "Responsável"], riskCards.map(c => [c.name, (!ctx.isCardDone(c, cols) && (c.end || c.start) < ctx.today) ? "Atrasado" : "Sem responsável", c.start ? ctx.fmtBR(c.start) : "—", ctx.getCardAssigneesList(c)[0]?.name || "—"]), { cardIds: riskCards.map(c => c.id) }), headers: ["Cartão", "Motivo", "Data", "Responsável"], rows: riskCards.map(c => [c.name, (!ctx.isCardDone(c, cols) && (c.end || c.start) < ctx.today) ? "Atrasado" : "Sem responsável", c.start ? ctx.fmtBR(c.start) : "—", ctx.getCardAssigneesList(c)[0]?.name || "—"]), drillCards: riskCards }
      ];
    }

    if (tabId === "finance") {
      const mny = ctx.money;
      const avgEvent = cards.length ? (tObj.totalExpense / cards.length) : 0;
      const avgDayTr = tr.projectTotalDays ? (tObj.totalExpense / tr.projectTotalDays) : 0;
      const finCards = cards.filter(c => Number(c.actualAmount) > 0 || Number(c.amount) > 0);
      const top10Exp = finCards.slice().sort((a, b) => (Number(b.actualAmount || b.amount) || 0) - (Number(a.actualAmount || a.amount) || 0)).slice(0, 10);
      const maxExpVal = top10Exp[0] ? (Number(top10Exp[0].actualAmount || top10Exp[0].amount) || 0) : 0;

      const finKpiHtml = `<div class="bi-kpi-strip">
        <div class="bi-kpi-card" style="--kc:#10b981"><span>${esc(t("ui.dash_fin_recv_plan", "Recebimentos"))}</span><strong>${esc(mny(tObj.totalIncome))}</strong><small>${esc(mny(tObj.receivedIncome))} liq.</small></div>
        <div class="bi-kpi-card" style="--kc:#ef4444"><span>${esc(t("ui.dash_fin_exp", "Despesas & Custos"))}</span><strong>${esc(mny(tObj.totalExpense))}</strong><small>${esc(mny(tObj.paidExpense))} pago</small></div>
        <div class="bi-kpi-card" style="--kc:#2563eb"><span>${esc(t("ui.bi_avg_event", "Média / Evento"))}</span><strong>${esc(mny(avgEvent))}</strong><small>${esc(mny(avgDayTr))}/dia viagem</small></div>
        <div class="bi-kpi-card" style="--kc:#f59e0b"><span>${esc(t("ui.bi_max_exp", "Maior Lançamento"))}</span><strong>${esc(mny(maxExpVal))}</strong><small>${esc(top10Exp[0]?.name || "—")}</small></div>
      </div>`;

      const finMoRows = ds.finByMonth.slice(-10).map(m => ({ key: m.ym, label: `${MON[+m.ym.slice(5, 7) - 1]}/${m.ym.slice(2, 4)}`, val: m.expense || m.income, valText: mny(m.expense || m.income) }));
      const finTypeSegs = ds.finByType.map(([tp, v]) => ({ key: tp, label: tp, val: v, valText: mny(v), color: ctx.getTypeInfo(tp)?.color }));
      const finCityRows = ds.finByCity.slice(0, 8).map(([ct, v]) => ({ key: ct.toLowerCase(), label: ct, val: v, valText: mny(v) }));
      const finAsgRows = ds.finByAssignee.slice(0, 8).map(([n, v]) => ({ key: n.toLowerCase(), label: n, val: v, valText: mny(v) }));
      const top10Rows = top10Exp.map(c => ({ label: c.name, val: Number(c.actualAmount || c.amount) || 0, valText: mny(Number(c.actualAmount || c.amount) || 0), cardId: c.id }));
      const finDistSegs = [
        { label: "Recebimentos", val: tObj.totalIncome || 0, valText: mny(tObj.totalIncome || 0), color: "#10b981" },
        { label: "Despesas", val: tObj.totalExpense || 0, valText: mny(tObj.totalExpense || 0), color: "#ef4444" },
        { label: "Impostos Est.", val: tObj.taxAmount || 0, valText: mny(tObj.taxAmount || 0), color: "#f59e0b" }
      ];

      const trFinDash = tr.finance || {};
      const travelFinRows = (tr.people || []).map(p => ({ key: p.key, label: p.name, val: Number(p.finance?.total) || 0, valText: `${mny(Number(p.finance?.total) || 0)} · ${p.totalDays}d`, color: p.color?.hex }));
      const travelFinCard = ctx.isBrazilianMilitary ? [{
        id: "c54_travel_fin",
        title: t("trv.biFinanceTitle", "Diárias & GratRep (consolidado, sem duplicidade)"),
        subtitle: t("trv.biFinanceSub", "Mesmos valores do menu Controle"),
        span2: true,
        chartHtml: `<div class="bi-kpi-strip">
          <div class="bi-kpi-card" style="--kc:#10b981"><span>${esc(t("trv.ctrlKpiDiarias", "Total em Diárias"))}</span><strong>${esc(mny(trFinDash.diariaValue || 0))}</strong><small>${esc(String(trFinDash.diariasQtyEff || 0).replace(".", ","))} diár.</small></div>
          <div class="bi-kpi-card" style="--kc:#a855f7"><span>${esc(t("trv.ctrlKpiGrat", "GratRep (Líquida)"))}</span><strong>${esc(mny(trFinDash.gratLiquida || 0))}</strong><small>${esc(mny(trFinDash.gratBruta || 0))}</small></div>
          <div class="bi-kpi-card" style="--kc:#22d3ee"><span>${esc(t("trv.ctrlKpiTotal", "Total Geral Recebido"))}</span><strong>${esc(mny(trFinDash.total || 0))}</strong><small>${tr.projectTotalDays}d · ${tr.projectTotalTrips} ${esc(t("ui.tr_stat_trips", "Viagens").toLowerCase())}</small></div>
        </div>${renderHBars(travelFinRows, { dim: "assignees", selectedSet: cross.assignees })}`,
        headers: ["Responsável", "Total", "Dias"],
        rows: (tr.people || []).map(p => [p.name, mny(Number(p.finance?.total) || 0), p.totalDays]),
        drillCards: cards
      }] : [];

      return [
        ...travelFinCard,
        { id: "c55_fin_kpis", title: t("ui.bi_c55", "KPIs Financeiros"), span2: true, chartHtml: finKpiHtml, headers: ["Indicador", "Valor"], rows: [["Recebimentos", mny(tObj.totalIncome)], ["Despesas", mny(tObj.totalExpense)], ["Saldo Líquido", mny(tObj.netPlanned - tObj.taxAmount)]], drillCards: finCards },
        { id: "c56_fin_mo", title: t("ui.bi_c56", "Evolução Financeira Mensal"), chartHtml: renderVBars(finMoRows, { dim: "months", selectedSet: cross.months }), headers: ["Mês", "Valor"], rows: finMoRows.map(r => [r.label, r.valText]), drillCards: finCards },
        { id: "c57_fin_type", title: t("ui.bi_c57", "Custos por Categoria / Tipo"), chartHtml: renderDonut(finTypeSegs, { centerVal: mny(tObj.totalExpense), centerSub: "despesas", dim: "types", selectedSet: cross.types }), headers: ["Tipo", "Valor"], rows: finTypeSegs.map(r => [r.label, r.valText]), drillCards: finCards },
        { id: "c58_fin_city", title: t("ui.bi_c58", "Custos por Cidade / Destino"), chartHtml: renderHBars(finCityRows, { dim: "cities", selectedSet: cross.cities }), headers: ["Cidade", "Valor"], rows: finCityRows.map(r => [r.label, r.valText]), drillCards: finCards },
        { id: "c59_fin_asg", title: t("ui.bi_c59", "Custos por Responsável"), chartHtml: renderHBars(finAsgRows, { dim: "assignees", selectedSet: cross.assignees }), headers: ["Responsável", "Valor"], rows: finAsgRows.map(r => [r.label, r.valText]), drillCards: finCards },
        { id: "c60_fin_top10", title: t("ui.bi_c60", "Top 10 Maiores Lançamentos"), chartHtml: renderHBars(top10Rows), headers: ["Evento", "Valor"], rows: top10Rows.map(r => [r.label, r.valText]), drillCards: top10Exp },
        { id: "c61_fin_dist", title: t("ui.bi_c61", "Distribuição Financeira Global"), chartHtml: renderDonut(finDistSegs, { centerVal: mny(tObj.netPlanned - tObj.taxAmount), centerSub: "líquido" }), headers: ["Componente", "Valor"], rows: finDistSegs.map(r => [r.label, r.valText]), drillCards: finCards },
        { id: "c62_fin_tbl", title: t("ui.bi_c62", "Tabela Financeira Completa"), span2: true, chartHtml: renderSimpleTable(["Data", "Evento", "Tipo", "Movimento", "Valor", "Status"], finCards.map(c => [c.start ? ctx.fmtBR(c.start) : "—", c.name, c.type || "—", c.finDirection === "income" ? "Recebimento" : "Despesa", mny(Number(c.actualAmount || c.amount) || 0), c.finStatus || "Previsto"]), { cardIds: finCards.map(c => c.id) }), headers: ["Data", "Evento", "Tipo", "Movimento", "Valor", "Status"], rows: finCards.map(c => [c.start ? ctx.fmtBR(c.start) : "—", c.name, c.type || "—", c.finDirection === "income" ? "Recebimento" : "Despesa", mny(Number(c.actualAmount || c.amount) || 0), c.finStatus || "Previsto"]), drillCards: finCards }
      ];
    }

    return [];
  }

  /* ---------- ABA 8: EXPLORADOR DINÂMICO / CONSTRUTOR BI ---------- */
  function extractDimValue(c, dim, ctx, colMap) {
    switch (dim) {
      case "month": return c.start ? c.start.slice(0, 7) : "Sem data";
      case "week": return c.start ? `S${isoWeekNumber(c.start)}` : "Sem data";
      case "quarter": return c.start ? isoQuarter(c.start) : "Sem data";
      case "type": return c.type || "Outro";
      case "list": return colMap.get(c.columnId)?.title || c.columnTitle || "Sem lista";
      case "assignee": return ctx.getCardAssigneesList(c)[0]?.name || "Sem responsável";
      case "city": return c.location ? ctx.shortLocationCityName(c.location) : "Sem local";
      case "tag": return (Array.isArray(c.tags) && c.tags[0]) ? `#${c.tags[0]}` : "Sem tag";
      case "priority": return c.priority || "Média";
      case "travel": return (ctx.isTravelCard ? ctx.isTravelCard(c) : ctx.getCardAssigneesList(c).some(a => a.travels)) ? t("ui.bi_in_travel", "Em Viagem") : t("ui.bi_in_seat", "Em Sede");
      default: return "Todos";
    }
  }

  function computeMetricForGroup(groupCards, metric, ctx) {
    if (!groupCards.length) return 0;
    const u = window.MyPlanUtils || {};
    switch (metric) {
      case "unique_days":
        return u.computeUniqueDaysSet ? u.computeUniqueDaysSet(groupCards).size : groupCards.reduce((s, c) => s + ctx.cardDurationDays(c), 0);
      case "done_pct": {
        const dn = groupCards.filter(c => ctx.isCardDone(c, ctx.cols)).length;
        return Math.round((dn / groupCards.length) * 100);
      }
      case "checklist":
        return groupCards.reduce((s, c) => s + (Array.isArray(c.subtasks) ? c.subtasks.length : 0), 0);
      case "finance":
        return groupCards.reduce((s, c) => s + (Number(c.actualAmount || c.amount) || 0), 0);
      case "attachments":
        return groupCards.reduce((s, c) => s + (Array.isArray(c.attachments) ? c.attachments.length : 0) + cardMinutesCount(c), 0);
      case "count":
      default:
        return groupCards.length;
    }
  }

  function renderExplorerVisual(cfg, ds, ctx) {
    const groups = new Map();
    ds.cards.forEach(c => {
      const k = extractDimValue(c, cfg.dimX, ctx, ds.colMap);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(c);
    });
    const rows = [...groups.entries()].map(([label, list]) => {
      const val = computeMetricForGroup(list, cfg.metric, ctx);
      const valText = cfg.metric === "done_pct" ? `${val}%` : (cfg.metric === "finance" ? ctx.money(val) : (cfg.metric === "unique_days" ? `${val}d` : String(val)));
      return { key: label, label, val, valText, list };
    });
    if (cfg.dimX === "month" || cfg.dimX === "quarter" || cfg.dimX === "week") {
      rows.sort((a, b) => a.label.localeCompare(b.label));
    } else {
      rows.sort((a, b) => b.val - a.val);
    }

    // Pivot / Heatmap quando houver agrupamento secundário
    if ((cfg.viz === "heatmap" || cfg.viz === "pivot") && cfg.dimSeries) {
      const rowKeys = rows.slice(0, 10).map(r => r.label);
      const colSet = new Set();
      ds.cards.forEach(c => colSet.add(extractDimValue(c, cfg.dimSeries, ctx, ds.colMap)));
      const colKeys = [...colSet].slice(0, 8);
      const mat = rowKeys.map(rk => colKeys.map(ck => {
        const sub = ds.cards.filter(c => extractDimValue(c, cfg.dimX, ctx, ds.colMap) === rk && extractDimValue(c, cfg.dimSeries, ctx, ds.colMap) === ck);
        return computeMetricForGroup(sub, cfg.metric, ctx);
      }));
      const html = cfg.viz === "heatmap"
        ? renderHeatmap(rowKeys, colKeys, mat)
        : renderSimpleTable([cfg.dimX.toUpperCase(), ...colKeys], rowKeys.map((rk, i) => [rk, ...mat[i]]));
      return { html, headers: [cfg.dimX, ...colKeys], tableRows: rowKeys.map((rk, i) => [rk, ...mat[i]]) };
    }

    let html = "";
    switch (cfg.viz) {
      case "hbars": html = renderHBars(rows); break;
      case "line": html = renderAreaLine(rows, { fillArea: false }); break;
      case "area": html = renderAreaLine(rows, { fillArea: true }); break;
      case "donut": html = renderDonut(rows, { centerVal: String(ds.cards.length), centerSub: "registros" }); break;
      case "treemap": html = renderTreemap(rows); break;
      case "pivot": html = renderSimpleTable([cfg.dimX.toUpperCase(), cfg.metric.toUpperCase()], rows.map(r => [r.label, r.valText])); break;
      case "vbars":
      default: html = renderVBars(rows, { showAvg: true }); break;
    }
    return { html, headers: [cfg.dimX, cfg.metric], tableRows: rows.map(r => [r.label, r.valText]) };
  }

  function renderExplorerTab(hostEl, ds, ctx) {
    const dims = [
      ["month", "Mês"], ["week", "Semana"], ["quarter", "Trimestre"], ["type", "Tipo de Cartão"],
      ["list", "Lista / Status"], ["assignee", "Responsável"], ["city", "Cidade / Destino"],
      ["tag", "Tag"], ["priority", "Prioridade"], ["travel", "Viagem (Sim/Não)"]
    ];
    const metrics = [
      ["count", "Contagem de Cartões"], ["unique_days", "Dias Únicos (Deduplicados)"],
      ["done_pct", "% de Conclusão"], ["checklist", "Itens de Checklist"],
      ["finance", "Valor Financeiro"], ["attachments", "Anexos & Atas"]
    ];
    const vizs = [
      ["vbars", "Colunas"], ["hbars", "Barras Horizontais"], ["line", "Linha"], ["area", "Área"],
      ["donut", "Pizza / Rosca"], ["treemap", "Treemap"], ["heatmap", "Heatmap (Matriz)"], ["pivot", "Tabela Dinâmica (Pivot)"]
    ];

    const preview = renderExplorerVisual(explorerState, ds, ctx);
    const savedCards = Array.isArray(ctx.state?.customBiCards) ? ctx.state.customBiCards : [];

    hostEl.innerHTML = `
      <div class="card bi-explorer-builder">
        <div class="bi-builder-head">
          <h3>${ico("sliders", 16)} ${esc(t("ui.bi_explorer_title", "Explorador Dinâmico — Construtor BI"))}</h3>
          <span class="muted small">${esc(t("ui.bi_explorer_sub", "Combine qualquer dimensão, métrica e visualização sob demanda e salve no seu projeto"))}</span>
        </div>
        <div class="bi-builder-controls">
          <label><span>Dimensão Principal (X)</span><select id="biExpDimX">${dims.map(([v, l]) => `<option value="${v}"${explorerState.dimX === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>
          <label><span>Agrupamento (Série)</span><select id="biExpDimS"><option value="">Nenhum</option>${dims.map(([v, l]) => `<option value="${v}"${explorerState.dimSeries === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>
          <label><span>Métrica (Valor)</span><select id="biExpMetric">${metrics.map(([v, l]) => `<option value="${v}"${explorerState.metric === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>
          <label><span>Visualização</span><select id="biExpViz">${vizs.map(([v, l]) => `<option value="${v}"${explorerState.viz === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>
          <label class="bi-builder-title-inp"><span>Título do Card</span><input type="text" id="biExpTitle" value="${esc(explorerState.title)}" placeholder="Ex: Dias Únicos por Cidade..."></label>
          <button type="button" class="btn primary small" id="btnBiExpSave">${ico("plus", 14)} ${esc(t("ui.bi_save_custom", "Salvar Card em Meus Gráficos"))}</button>
        </div>
        <div class="bi-explorer-preview">${preview.html}</div>
      </div>

      ${savedCards.length ? `
        <div class="bi-saved-head">
          <h3>${ico("star", 15)} ${esc(t("ui.bi_saved_title", "Meus Gráficos Salvos"))} (${savedCards.length})</h3>
        </div>
        <div class="bi-grid">${savedCards.map(sc => {
          const out = renderExplorerVisual(sc, ds, ctx);
          return `<article class="card bi-card" data-bi-custom-id="${esc(sc.id)}">
            <div class="bi-card-head">
              <div class="bi-card-titles"><h3>${esc(sc.title || `${sc.dimX} × ${sc.metric}`)}</h3></div>
              <div class="bi-card-actions">
                <button type="button" class="bi-act-btn" data-bi-del-custom="${esc(sc.id)}" title="Remover card salvo">${ico("trash", 13)}</button>
              </div>
            </div>
            <div class="bi-card-body">${out.html}</div>
          </article>`;
        }).join("")}</div>` : ""}`;

    const syncExp = () => {
      explorerState.dimX = $("#biExpDimX")?.value || "month";
      explorerState.dimSeries = $("#biExpDimS")?.value || "";
      explorerState.metric = $("#biExpMetric")?.value || "count";
      explorerState.viz = $("#biExpViz")?.value || "vbars";
      explorerState.title = $("#biExpTitle")?.value || "";
      renderExplorerTab(hostEl, ds, ctx);
    };
    ["#biExpDimX", "#biExpDimS", "#biExpMetric", "#biExpViz"].forEach(s => {
      if ($(s)) $(s).onchange = syncExp;
    });
    if ($("#biExpTitle")) $("#biExpTitle").oninput = ev => { explorerState.title = ev.target.value; };
    if ($("#btnBiExpSave")) {
      $("#btnBiExpSave").onclick = () => {
        if (!Array.isArray(ctx.state.customBiCards)) ctx.state.customBiCards = [];
        const dLbl = dims.find(x => x[0] === explorerState.dimX)?.[1] || explorerState.dimX;
        const mLbl = metrics.find(x => x[0] === explorerState.metric)?.[1] || explorerState.metric;
        ctx.state.customBiCards.push({
          id: "bi_" + Date.now().toString(36),
          title: explorerState.title.trim() || `${mLbl} por ${dLbl}`,
          dimX: explorerState.dimX,
          dimSeries: explorerState.dimSeries,
          metric: explorerState.metric,
          viz: explorerState.viz
        });
        explorerState.title = "";
        ctx.save("Card personalizado salvo em Meus Gráficos!");
        renderExplorerTab(hostEl, ds, ctx);
      };
    }
    hostEl.querySelectorAll("[data-bi-del-custom]").forEach(btn => {
      btn.onclick = () => {
        ctx.state.customBiCards = (ctx.state.customBiCards || []).filter(x => x.id !== btn.dataset.biDelCustom);
        ctx.save("Card personalizado removido.");
        renderExplorerTab(hostEl, ds, ctx);
      };
    });
  }

  /* ---------- MODAIS: DRILL-DOWN EM TELA CHEIA & PERSONALIZAR DASHBOARD ---------- */
  function openDrillModal(cardId) {
    const entry = cardRegistry.get(cardId);
    const dlg = $("#biDrillModal");
    if (!entry || !dlg || !lastCtx) return;
    $("#biDrillTitle").textContent = entry.title;
    $("#biDrillChartHost").innerHTML = entry.chartHtml;
    const drillList = (entry.drillCards || []).slice(0, 60);
    $("#biDrillTableHost").innerHTML = renderSimpleTable(
      ["Data", "Cartão", "Tipo", "Local", "%"],
      drillList.map(c => [c.start ? lastCtx.fmtBR(c.start) : "—", c.name, c.type || "—", c.location || "—", `${c.progress || 0}%`]),
      { cardIds: drillList.map(c => c.id) }
    );
    $("#biDrillTableHost").querySelectorAll("[data-bi-open-card]").forEach(tr => {
      tr.onclick = () => { dlg.close(); lastCtx.openCardModal(tr.dataset.biOpenCard); };
    });
    if ($("#btnBiDrillCsv")) $("#btnBiDrillCsv").onclick = () => downloadCsv(`${entry.id}.csv`, entry.headers, entry.rows);
    if ($("#btnBiDrillPng")) $("#btnBiDrillPng").onclick = () => exportCardPng(entry.title, entry.headers, entry.rows);
    if ($("#btnBiDrillClose")) $("#btnBiDrillClose").onclick = () => dlg.close();
    dlg.showModal();
  }

  function openCustomizeModal(tabId, allDefs) {
    const dlg = $("#biCustomizeModal");
    const host = $("#biCustomizeList");
    if (!dlg || !host || !lastCtx) return;
    const prefs = getLayoutPrefs(lastCtx.state);
    if (!prefs[tabId]) prefs[tabId] = { hidden: [], order: allDefs.map(d => d.id) };
    const p = prefs[tabId];
    const hiddenSet = new Set(p.hidden || []);
    const ordered = allDefs.slice().sort((a, b) => {
      const ia = (p.order || []).indexOf(a.id), ib = (p.order || []).indexOf(b.id);
      return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
    });

    const paint = () => {
      host.innerHTML = ordered.map((d, idx) => `
        <div class="bi-cust-row">
          <label><input type="checkbox" data-bi-vis="${esc(d.id)}" ${hiddenSet.has(d.id) ? "" : "checked"}><span>${esc(d.title)}</span></label>
          <div class="bi-cust-btns">
            <button type="button" class="icon-btn" data-bi-mv="${idx}:-1" ${idx === 0 ? "disabled" : ""}>▲</button>
            <button type="button" class="icon-btn" data-bi-mv="${idx}:1" ${idx === ordered.length - 1 ? "disabled" : ""}>▼</button>
          </div>
        </div>`).join("");
      host.querySelectorAll("[data-bi-vis]").forEach(cb => {
        cb.onchange = () => {
          if (cb.checked) hiddenSet.delete(cb.dataset.biVis);
          else hiddenSet.add(cb.dataset.biVis);
          p.hidden = [...hiddenSet];
          lastCtx.save("");
          render(lastCtx);
        };
      });
      host.querySelectorAll("[data-bi-mv]").forEach(btn => {
        btn.onclick = () => {
          const [i, d] = btn.dataset.biMv.split(":").map(Number);
          const j = i + d;
          if (j < 0 || j >= ordered.length) return;
          const [it] = ordered.splice(i, 1);
          ordered.splice(j, 0, it);
          p.order = ordered.map(x => x.id);
          lastCtx.save("");
          paint();
          render(lastCtx);
        };
      });
    };
    paint();
    if ($("#btnBiCustReset")) {
      $("#btnBiCustReset").onclick = () => {
        delete prefs[tabId];
        lastCtx.save("Layout da aba restaurado!");
        dlg.close();
        render(lastCtx);
      };
    }
    if ($("#btnBiCustClose")) $("#btnBiCustClose").onclick = () => dlg.close();
    if ($("#btnBiCustDone")) $("#btnBiCustDone").onclick = () => dlg.close();
    dlg.showModal();
  }

  /* ---------- RENDER PRINCIPAL DA CENTRAL BI ---------- */
  function render(ctx) {
    lastCtx = ctx;
    const shell = $("#proBiShell");
    if (!shell) return;
    const ds = computeBiDataset(ctx);

    // 1. Sub-abas Power BI + Botão Personalizar
    const tabsEl = $("#proBiTabs");
    if (tabsEl) {
      tabsEl.innerHTML = TABS.map(tb => `
        <button type="button" class="bi-tab-btn${tb.id === activeTab ? " active" : ""}" data-bi-tab="${tb.id}" role="tab" aria-selected="${tb.id === activeTab}">
          ${ico(tb.icon, 14)}<span>${esc(t(tb.labelKey, tb.fallback))}</span>
        </button>`).join("");
      tabsEl.querySelectorAll("[data-bi-tab]").forEach(btn => {
        btn.onclick = () => {
          activeTab = btn.dataset.biTab;
          render(lastCtx);
        };
      });
    }

    // 2. Conteúdo Lazy-Rendered da Aba Ativa
    const contentEl = $("#proBiContent");
    if (!contentEl) return;

    if (activeTab === "explorer") {
      renderExplorerTab(contentEl, ds, ctx);
    } else {
      cardRegistry.clear();
      const allDefs = buildTabCards(activeTab, ds, ctx);
      const visibleDefs = applyCardLayout(activeTab, allDefs, ctx.state);
      contentEl.innerHTML = `<div class="bi-grid">${visibleDefs.map(wrapCard).join("")}</div>`;

      // Bind Customize button for active tab
      const custBtn = $("#btnProBiCustomize");
      if (custBtn) custBtn.onclick = () => openCustomizeModal(activeTab, allDefs);

      // Bind Cross-filtering, Card Actions & Drill-down
      contentEl.querySelectorAll("[data-pbi-dim]").forEach(el => {
        el.onclick = () => ctx.toggleCross(el.dataset.pbiDim, el.dataset.pbiVal);
      });
      contentEl.querySelectorAll("[data-bi-open-card]").forEach(el => {
        el.onclick = () => ctx.openCardModal(el.dataset.biOpenCard);
      });
      contentEl.querySelectorAll("[data-bi-toggle-tbl]").forEach(btn => {
        btn.onclick = ev => {
          ev.stopPropagation();
          const cid = btn.dataset.biToggleTbl;
          if (tableModeCards.has(cid)) tableModeCards.delete(cid);
          else tableModeCards.add(cid);
          render(lastCtx);
        };
      });
      contentEl.querySelectorAll("[data-bi-expand]").forEach(btn => {
        btn.onclick = ev => {
          ev.stopPropagation();
          openDrillModal(btn.dataset.biExpand);
        };
      });
      contentEl.querySelectorAll("[data-bi-csv]").forEach(btn => {
        btn.onclick = ev => {
          ev.stopPropagation();
          const entry = cardRegistry.get(btn.dataset.biCsv);
          if (entry) downloadCsv(`${entry.id}.csv`, entry.headers, entry.rows);
        };
      });
    }
  }

  window.MyPlanBI = {
    render,
    getActiveTab: () => activeTab,
    setActiveTab: tabId => { if (TABS.some(x => x.id === tabId)) { activeTab = tabId; if (lastCtx) render(lastCtx); } },
    getTabs: () => TABS,
    getCustomCards: () => Array.isArray(lastCtx?.state?.customBiCards) ? lastCtx.state.customBiCards : [],
    invalidateCache: () => { memoKey = ""; memoData = null; }
  };
})();
