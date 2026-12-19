/* ==========================================================================
   Ziza — v120: Relatório Completo (Modo Profissional)
   1. Janela "O que incluir no relatório?" (escolhas lembradas por usuário/navegador)
   2. Seções extras: Mapa com mapa de fundo real, Linha do tempo (Gantt), Quadro Kanban,
      Financeiro, Checklists, Fluxos Bizagi e Ficha detalhada dos cartões.
   ========================================================================== */
(function (root) {
  "use strict";
  const STORE_KEY = "myplan-report-sections-v1";
  const T = (k, fb, vars) => (root.MyPlanI18n ? root.MyPlanI18n.t(k, vars || null, fb) : fb);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const svgIco = (d, s = 14) => `<svg class="mp-ico" viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

  const SECTIONS = [
    { id: "kpis", def: true, ico: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>', fb: "Panorama e indicadores", sub: "Totais, prazos, viagens e financeiro em números" },
    { id: "charts", def: true, ico: '<path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>', fb: "Gráficos de análise", sub: "Listas, tipos, prioridade, prazos, meses e responsáveis" },
    { id: "gantt", def: true, ico: '<path d="M3 6h10"/><path d="M7 12h12"/><path d="M5 18h8"/>', fb: "Linha do tempo (Gantt)", sub: "Página horizontal com todas as barras do período" },
    { id: "board", def: true, ico: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/><path d="M15 3v12"/>', fb: "Quadro Kanban", sub: "Listas lado a lado com os cartões" },
    { id: "map", def: true, ico: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z"/><path d="M9 4v14"/><path d="M15 6v14"/>', fb: "Mapa dos locais", sub: "Mapa real ao fundo com os locais e o trajeto" },
    { id: "travels", def: true, ico: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>', fb: "Viagens e destinos", sub: "Top destinos e resumo por responsável" },
    { id: "finance", def: true, ico: '<path d="M12 2v20"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>', fb: "Financeiro", sub: "Receitas, despesas e lançamentos" },
    { id: "checklist", def: false, ico: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>', fb: "Checklists dos cartões", sub: "Subtarefas feitas e pendentes" },
    { id: "bizagi", def: false, ico: '<rect x="3" y="3" width="6" height="6" rx="1.5"/><rect x="15" y="15" width="6" height="6" rx="1.5"/><path d="M6 9v4a2 2 0 0 0 2 2h7"/>', fb: "Fluxos Bizagi (BPMN)", sub: "Diagramas de processo do projeto" },
    { id: "bi", def: true, ico: '<path d="M21.2 15.9A10 10 0 1 1 8 2.8"/><path d="M22 12A10 10 0 0 0 12 2v10Z"/>', fb: "Análises personalizadas (BI)", sub: "Cards salvos no Explorador BI" },
    { id: "chrono", def: true, ico: '<path d="M3 5h18"/><path d="M3 12h18"/><path d="M3 19h18"/>', fb: "Detalhamento cronológico", sub: "Tabela com todos os cartões por data" },
    { id: "details", def: false, ico: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/><path d="M8 13h8"/><path d="M8 17h5"/>', fb: "Ficha detalhada de cada cartão", sub: "Descrição, responsáveis, checklist e ações" }
  ];

  function loadChoice() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
      if (raw && Array.isArray(raw.on)) {
        const on = new Set(raw.on);
        // seções novas que não existiam quando a escolha foi salva entram com o padrão
        SECTIONS.forEach(s => { if (!(raw.known || []).includes(s.id) && s.def) on.add(s.id); });
        return on;
      }
    } catch {}
    return new Set(SECTIONS.filter(s => s.def).map(s => s.id));
  }
  function saveChoice(on) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ on: [...on], known: SECTIONS.map(s => s.id) })); } catch {}
  }

  /** Abre a janela de opções. Resolve com Set de seções ou null (cancelado). */
  function open() {
    return new Promise(resolve => {
      document.getElementById("mpRptOptDialog")?.remove();
      const on = loadChoice();
      const dlg = document.createElement("dialog");
      dlg.id = "mpRptOptDialog";
      dlg.className = "mp-rpt-opt";
      dlg.setAttribute("aria-labelledby", "mpRptOptTitle");
      dlg.innerHTML = `
        <form method="dialog" class="mp-rpt-opt-box">
          <header class="mp-rpt-opt-head">
            <span class="mp-rpt-opt-ico">${svgIco('<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v8H6z"/>', 18)}</span>
            <div><h2 id="mpRptOptTitle">${esc(T("rpt.title", "Relatório completo"))}</h2><p>${esc(T("rpt.sub", "Marque o que deve entrar no PDF. Sua escolha fica salva para a próxima vez."))}</p></div>
            <button type="button" class="icon-btn mp-rpt-opt-x" data-act="cancel" aria-label="${esc(T("common.close", "Fechar"))}">${svgIco('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', 16)}</button>
          </header>
          <div class="mp-rpt-opt-quick">
            <button type="button" class="btn ghost small" data-act="all">${esc(T("rpt.all", "Marcar tudo"))}</button>
            <button type="button" class="btn ghost small" data-act="none">${esc(T("rpt.none", "Desmarcar tudo"))}</button>
            <button type="button" class="btn ghost small" data-act="default">${esc(T("rpt.default", "Padrão"))}</button>
          </div>
          <div class="mp-rpt-opt-grid">
            ${SECTIONS.map(s => `
              <label class="mp-rpt-opt-item">
                <input type="checkbox" value="${s.id}" ${on.has(s.id) ? "checked" : ""}>
                <span class="mp-rpt-opt-item-ico">${svgIco(s.ico, 16)}</span>
                <span class="mp-rpt-opt-item-txt"><b>${esc(T(`rpt.s.${s.id}`, s.fb))}</b><small>${esc(T(`rpt.d.${s.id}`, s.sub))}</small></span>
              </label>`).join("")}
          </div>
          <footer class="mp-rpt-opt-foot">
            <span class="mp-rpt-opt-count" aria-live="polite"></span>
            <button type="button" class="btn ghost" data-act="cancel">${esc(T("common.cancel", "Cancelar"))}</button>
            <button type="submit" class="btn primary" data-act="go">${svgIco('<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v8H6z"/>', 15)} ${esc(T("rpt.generate", "Gerar relatório"))}</button>
          </footer>
        </form>`;
      document.body.appendChild(dlg);
      const boxes = [...dlg.querySelectorAll('input[type="checkbox"]')];
      const countEl = dlg.querySelector(".mp-rpt-opt-count");
      const goBtn = dlg.querySelector('[data-act="go"]');
      const sync = () => {
        const n = boxes.filter(b => b.checked).length;
        countEl.textContent = T("rpt.count", `${n} de ${boxes.length} seções`, { n, total: boxes.length });
        goBtn.disabled = n === 0;
      };
      boxes.forEach(b => b.addEventListener("change", sync));
      let result = null;
      dlg.addEventListener("click", ev => {
        const act = ev.target.closest("[data-act]")?.dataset.act;
        if (ev.target === dlg) { dlg.close(); return; }
        if (act === "cancel") dlg.close();
        else if (act === "all") { boxes.forEach(b => { b.checked = true; }); sync(); }
        else if (act === "none") { boxes.forEach(b => { b.checked = false; }); sync(); }
        else if (act === "default") { boxes.forEach(b => { b.checked = Boolean(SECTIONS.find(s => s.id === b.value)?.def); }); sync(); }
      });
      dlg.querySelector("form").addEventListener("submit", ev => {
        ev.preventDefault();
        result = new Set(boxes.filter(b => b.checked).map(b => b.value));
        saveChoice(result);
        dlg.close();
      });
      dlg.addEventListener("close", () => { dlg.remove(); resolve(result); });
      sync();
      dlg.showModal();
      goBtn.focus();
    });
  }

  /* ---------------------------------------------------------------------- */
  /* Seções extras (HTML para impressão — fundo branco, A4)                  */
  /* ---------------------------------------------------------------------- */
  // v219 (A-21/M-02): co-responsáveis (assigneesList) entram nas fichas e no Kanban do PDF
  const listOfAssignees = c => (Array.isArray(c.assigneesList) && c.assigneesList.length
    ? [...new Set(c.assigneesList.map(x => (typeof x === "string" ? x : x?.name)).filter(Boolean))]
    : Array.isArray(c.assignees) && c.assignees.length
      ? c.assignees.map(x => (typeof x === "string" ? x : x?.name)).filter(Boolean)
      : (c.assignee ? [c.assignee] : []));
  const plain = html => String(html || "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|h\d)>/gi, "\n").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
  const PRIO_COL = { "Crítica": "#ef4444", Alta: "#f59e0b", "Média": "#38bdf8", Baixa: "#94a3b8" };
  const CHECK_ON = svgIco('<rect x="3" y="3" width="18" height="18" rx="4"/><path d="m8 12 3 3 5-6"/>', 11);
  const CHECK_OFF = svgIco('<rect x="3" y="3" width="18" height="18" rx="4"/>', 11);

  /* ---- Mapa com mapa de fundo (mosaico de blocos CARTO/OpenStreetMap) ---- */
  const TILE = 256;
  const lng2x = (lng, z) => ((lng + 180) / 360) * TILE * 2 ** z;
  const lat2y = (lat, z) => {
    const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
    return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * TILE * 2 ** z;
  };
  function mapSectionHtml(groups, helpers, mapsKey = "") {
    const pts = (groups || []).map(g => ({
      lat: Number(g.displayLat ?? g.lat), lng: Number(g.displayLng ?? g.lng),
      label: String(g.cityLabel || g.label || "").split(",")[0].trim() || "—",
      full: String(g.label || ""), color: g.cityColor || "#2563eb", cards: Array.isArray(g.cards) ? g.cards : []
    })).filter(p => isFinite(p.lat) && isFinite(p.lng));
    if (!pts.length) return `<p class="rmuted">${esc("Nenhum cartão com local definido (ou endereços não localizados) neste recorte.")}</p>`;
    pts.forEach(p => {
      const ds = p.cards.map(c => c.start).filter(Boolean).sort();
      p.first = ds[0] || "9999"; p.last = ds[ds.length - 1] || "";
    });
    pts.sort((a, b) => a.first.localeCompare(b.first));
    const W = 640, H = 320, PAD = 46;
    let z = 13;
    if (pts.length > 1) {
      for (z = 13; z > 1; z--) {
        const xs = pts.map(p => lng2x(p.lng, z)), ys = pts.map(p => lat2y(p.lat, z));
        if (Math.max(...xs) - Math.min(...xs) <= W - PAD * 2 && Math.max(...ys) - Math.min(...ys) <= H - PAD * 2) break;
      }
    } else z = 10;
    const xs = pts.map(p => lng2x(p.lng, z)), ys = pts.map(p => lat2y(p.lat, z));
    const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
    const ox = cx - W / 2, oy = cy - H / 2;
    const n = 2 ** z;
    let tiles = "";
    for (let tx = Math.floor(ox / TILE); tx <= Math.floor((ox + W) / TILE); tx++) {
      for (let ty = Math.floor(oy / TILE); ty <= Math.floor((oy + H) / TILE); ty++) {
        if (ty < 0 || ty >= n) continue;
        const wx = ((tx % n) + n) % n;
        tiles += `<img class="rmap-tile" alt="" src="https://tile.openstreetmap.org/${z}/${wx}/${ty}.png" style="left:${Math.round(tx * TILE - ox)}px;top:${Math.round(ty * TILE - oy)}px">`;
      }
    }
    // Com chave do Google Maps: imagem estática nítida por cima (se falhar, fica o OpenStreetMap)
    if (mapsKey) {
      const lng = (cx / (TILE * n)) * 360 - 180;
      const yy = 0.5 - cy / (TILE * n);
      const lat = 90 - (360 * Math.atan(Math.exp(-yy * 2 * Math.PI))) / Math.PI;
      tiles += `<img class="rmap-gstatic" alt="" onerror="this.remove()" src="https://maps.googleapis.com/maps/api/staticmap?center=${lat.toFixed(6)},${lng.toFixed(6)}&zoom=${z}&size=${W}x${H}&scale=2&maptype=roadmap&style=feature:poi|visibility:off&key=${encodeURIComponent(mapsKey)}">`;
    }
    const P = pts.map((p, i) => ({ ...p, i: i + 1, x: lng2x(p.lng, z) - ox, y: lat2y(p.lat, z) - oy }));
    const route = P.length > 1 ? `<polyline points="${P.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}" fill="none" stroke="#1d4ed8" stroke-width="2" stroke-dasharray="6 5" stroke-linecap="round" opacity="0.75"/>` : "";
    const marks = P.map(p => {
      const cnt = p.cards.length;
      const r = Math.min(15, 9 + Math.sqrt(cnt) * 1.6);
      const lx = p.x + r + 4, anchor = p.x > W - 140 ? "end" : "start", tx = anchor === "end" ? p.x - r - 4 : lx;
      return `<g><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r.toFixed(1)}" fill="${esc(p.color)}" stroke="#fff" stroke-width="2.2"/>
        <text x="${p.x.toFixed(1)}" y="${(p.y + 3.4).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="800" fill="#fff">${p.i}</text>
        <text x="${tx.toFixed(1)}" y="${(p.y + 3.5).toFixed(1)}" text-anchor="${anchor}" font-size="10" font-weight="700" fill="#0f172a" stroke="#fff" stroke-width="3" paint-order="stroke">${esc(p.label.slice(0, 26))} · ${cnt}</text></g>`;
    }).join("");
    const fmt = helpers?.fmtBR || (s => s);
    const legendRows = P.map(p => `<tr><td class="num"><span class="rmap-dot" style="background:${esc(p.color)}">${p.i}</span></td><td class="wrap"><b>${esc(p.label)}</b>${p.full && p.full !== p.label ? `<br><span class="rsub">${esc(p.full.slice(0, 90))}</span>` : ""}</td><td class="num">${p.cards.length}</td><td>${p.first && p.first !== "9999" ? esc(fmt(p.first)) + (p.last && p.last !== p.first ? ` – ${esc(fmt(p.last))}` : "") : "—"}</td><td class="wrap">${esc(p.cards.slice(0, 4).map(c => c.name).join(", "))}${p.cards.length > 4 ? ` +${p.cards.length - 4}` : ""}</td></tr>`).join("");
    return `<div class="rmap" style="width:${W}px;height:${H}px">${tiles}
        <svg class="rmap-ov" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Outfit, Arial, sans-serif">${route}${marks}</svg>
        <span class="rmap-attr">${mapsKey ? "Mapa © Google · " : ""}© OpenStreetMap contributors</span>
      </div>
      <table class="a4-table" style="margin-top:8px"><thead><tr><th style="width:6%">#</th><th style="width:30%">Local</th><th style="width:9%">Cartões</th><th style="width:20%">Período</th><th>Principais cartões</th></tr></thead><tbody>${legendRows}</tbody></table>`;
  }

  function boardSectionHtml(cards, cols, helpers) {
    const fmt = helpers?.fmtShortBR || (s => s);
    const list = (cols || []).filter(c => !c.archived);
    if (!list.length) return `<p class="rmuted">Sem listas.</p>`;
    const byCol = new Map(list.map(c => [c.id, []]));
    const orphan = [];
    cards.forEach(c => (byCol.has(c.columnId) ? byCol.get(c.columnId) : orphan).push(c));
    const colsHtml = list.map(col => {
      const items = byCol.get(col.id) || [];
      return `<div class="rkb-col"><div class="rkb-head" style="border-top-color:${esc(col.color || "#2563eb")}"><b>${esc(col.title || "Lista")}</b><span>${items.length}</span></div>
        ${items.slice(0, 40).map(c => `<div class="rkb-card"><i style="background:${PRIO_COL[c.priority] || "#94a3b8"}"></i><div><b>${esc(c.name || "Sem título")}</b><small>${esc([c.start ? fmt(c.start) : "", listOfAssignees(c).slice(0, 2).join(", "), Number(c.progress) > 0 ? `${Number(c.progress)}%` : ""].filter(Boolean).join(" · "))}</small></div></div>`).join("")}
        ${items.length > 40 ? `<p class="rmuted">+${items.length - 40} cartões</p>` : ""}
        ${!items.length ? `<p class="rmuted">—</p>` : ""}</div>`;
    }).join("");
    return `<div class="rkb" style="grid-template-columns:repeat(${Math.min(list.length, 6)}, minmax(0, 1fr))">${colsHtml}</div>${orphan.length ? `<p class="rmuted">${orphan.length} cartão(ões) sem lista.</p>` : ""}`;
  }

  function financeSectionHtml(cards, t, helpers) {
    const money = helpers?.money || (v => String(v));
    const fmt = helpers?.fmtBR || (s => s);
    const fin = cards.filter(c => (c.finDirection === "income" || c.finDirection === "expense") && (Number(c.amount) > 0 || Number(c.actualAmount) > 0))
      .sort((a, b) => String(a.start || "").localeCompare(String(b.start || "")));
    if (!fin.length) return `<p class="rmuted">Nenhum lançamento financeiro (receita ou despesa) neste recorte.</p>`;
    const inc = t?.totalIncome || 0, exp = t?.totalExpense || 0;
    const rows = fin.map(c => {
      const planned = Number(c.amount) || 0, real = Number(c.actualAmount) || 0;
      const isInc = c.finDirection === "income";
      return `<tr><td>${c.start ? esc(fmt(c.start)) : "—"}</td><td class="wrap"><b>${esc(c.name)}</b>${c.client ? `<br><span class="rsub">${esc(c.client)}</span>` : ""}</td><td><span class="rpill ${isInc ? "ok" : "bad"}">${isInc ? "Receita" : "Despesa"}</span></td><td class="num">${esc(money(planned))}</td><td class="num">${real ? esc(money(real)) : "—"}</td><td>${esc(c.finStatus || "Previsto")}</td></tr>`;
    }).join("");
    return `<div class="rkpis" style="margin-bottom:8px">
        <div class="rkpi" style="--rc:#10b981"><small>Receitas</small><b>${esc(money(inc))}</b><span>Recebido: ${esc(money(t?.receivedIncome || 0))}</span></div>
        <div class="rkpi" style="--rc:#ef4444"><small>Despesas</small><b>${esc(money(exp))}</b><span>Pago: ${esc(money(t?.paidExpense || 0))}</span></div>
        <div class="rkpi" style="--rc:#2563eb"><small>Saldo</small><b>${esc(money(inc - exp))}</b><span>${fin.length} lançamento(s)</span></div>
      </div>
      <table class="a4-table"><thead><tr><th style="width:12%">Data</th><th>Cartão</th><th style="width:11%">Tipo</th><th style="width:14%">Previsto</th><th style="width:14%">Realizado</th><th style="width:12%">Situação</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  function checklistSectionHtml(cards) {
    const withSubs = cards.filter(c => Array.isArray(c.subtasks) && c.subtasks.some(s => String(s?.text || "").trim()));
    if (!withSubs.length) return `<p class="rmuted">Nenhum cartão com checklist neste recorte.</p>`;
    return `<div class="rck-grid">${withSubs.map(c => {
      const subs = c.subtasks.filter(s => String(s?.text || "").trim());
      const done = subs.filter(s => s.done).length;
      return `<div class="rck-card"><div class="rck-head"><b>${esc(c.name)}</b><span>${done}/${subs.length}</span></div>
        <ul>${subs.map(s => `<li class="${s.done ? "is-done" : ""}">${s.done ? CHECK_ON : CHECK_OFF}<span>${esc(s.text)}</span></li>`).join("")}</ul></div>`;
    }).join("")}</div>`;
  }

  function bizagiSectionHtml(diagrams, buildSvg) {
    if (!diagrams?.length) return `<p class="rmuted">Nenhum fluxo Bizagi criado neste projeto.</p>`;
    if (typeof buildSvg !== "function") return `<p class="rmuted">Não foi possível carregar o módulo Bizagi para desenhar os fluxos.</p>`;
    return diagrams.map(d => {
      let svg = "";
      try { svg = buildSvg(d, { theme: "light", interactive: false, margin: 16, print: { pool: true, edgeLabels: true, badges: false, status: false, notes: true } }); } catch { svg = ""; }
      return `<div class="rbz-item"><h3>${esc(d.title || d.poolName || "Fluxo")}</h3><div class="rbz-svg">${svg || '<p class="rmuted">Fluxo sem elementos para desenhar.</p>'}</div></div>`;
    }).join("");
  }

  function detailsSectionHtml(cards, cols, helpers) {
    const fmt = helpers?.fmtBR || (s => s);
    const colMap = new Map((cols || []).map(c => [c.id, c.title]));
    const getInfo = helpers?.getTypeInfo || (x => ({ short: x }));
    return cards.map(c => {
      const info = getInfo(c.type) || {};
      const desc = plain(c.notes || c.description);
      const subs = (Array.isArray(c.subtasks) ? c.subtasks : []).filter(s => String(s?.text || "").trim());
      const acts = (Array.isArray(c.actionsLog) ? c.actionsLog : []).slice(-6);
      const meta = [
        ["Tipo", info.short || info.label || c.type],
        ["Lista", colMap.get(c.columnId) || c.columnTitle || ""],
        ["Prazo", c.start ? (c.end && c.end !== c.start ? `${fmt(c.start)} – ${fmt(c.end)}` : fmt(c.start)) : ""],
        ["Prioridade", c.priority || ""],
        ["Responsáveis", listOfAssignees(c).join(", ")],
        ["Local", c.location || ""],
        ["Progresso", Number(c.progress) > 0 ? `${Number(c.progress)}%` : ""]
      ].filter(([, v]) => String(v || "").trim());
      return `<article class="rdet">
        <h3><span class="rdet-ico" style="color:${esc(info.color || "#2563eb")}">${info.icon || ""}</span>${esc(c.name || "Sem título")}</h3>
        <div class="rdet-meta">${meta.map(([k, v]) => `<span><small>${esc(k)}</small>${esc(v)}</span>`).join("")}</div>
        ${desc ? `<p class="rdet-desc">${esc(desc.slice(0, 1500))}${desc.length > 1500 ? "…" : ""}</p>` : ""}
        ${subs.length ? `<ul class="rdet-subs">${subs.map(s => `<li class="${s.done ? "is-done" : ""}">${s.done ? CHECK_ON : CHECK_OFF}<span>${esc(s.text)}</span></li>`).join("")}</ul>` : ""}
        ${acts.length ? `<div class="rdet-acts"><small>Ações adotadas</small>${acts.map(a => `<div><b>${esc(a.createdAt ? fmt(String(a.createdAt).slice(0, 10)) : "")}</b> ${esc(a.authorName || "")}: ${esc(String(a.text || "").slice(0, 300))}</div>`).join("")}</div>` : ""}
      </article>`;
    }).join("") || `<p class="rmuted">Sem cartões.</p>`;
  }

  const EXTRA_CSS = `
    @page wide { size: A4 landscape; margin: 11mm 12mm 14mm 12mm; }
    .rsec-wide { page: wide; break-before: page; }
    .rtype-ico, .rdet-ico { display: inline-flex; width: 11px; height: 11px; margin-right: 4px; vertical-align: -1.5px; }
    .rtype-ico svg, .rdet-ico svg, .rchart-card .pro-ico-svg, .rbar-top .pro-ico-svg { width: 11px !important; height: 11px !important; }
    .rmap { position: relative; overflow: hidden; border: 1px solid #cbd5e1; border-radius: 10px; background: #e5edf5; margin: 0 auto; break-inside: avoid; }
    .rmap-tile { position: absolute; width: 256px; height: 256px; max-width: none; }
    .rmap-ov { position: absolute; inset: 0; }
    .rmap-gstatic { position: absolute; left: 0; top: 0; width: 100%; height: 100%; }
    .rmap-attr { position: absolute; right: 6px; bottom: 4px; font-size: 6pt; color: #475569; background: rgba(255,255,255,0.8); padding: 1px 5px; border-radius: 4px; }
    .rmap-dot { display: inline-flex; width: 16px; height: 16px; border-radius: 50%; color: #fff; font-size: 6.6pt; font-weight: 800; align-items: center; justify-content: center; }
    .rkb { display: grid; gap: 8px; align-items: start; }
    .rkb-col { border: 1px solid #cbd5e1; border-radius: 9px; background: #f8fafc; padding: 6px; min-width: 0; }
    .rkb-head { display: flex; justify-content: space-between; gap: 6px; border-top: 3px solid #2563eb; margin: -6px -6px 6px; padding: 6px 8px; background: #fff; border-radius: 9px 9px 0 0; font-size: 8pt; }
    .rkb-head span { color: #475569; font-weight: 700; }
    .rkb-card { display: flex; gap: 6px; background: #fff; border: 1px solid #e2e8f0; border-radius: 7px; padding: 5px 7px; margin-bottom: 5px; break-inside: avoid; }
    .rkb-card i { width: 3px; border-radius: 3px; flex-shrink: 0; }
    .rkb-card b { display: block; font-size: 7.4pt; }
    .rkb-card small { display: block; font-size: 6.6pt; color: #64748b; }
    .rpill.bad { background: #fee2e2; color: #991b1b; }
    .rck-grid { columns: 2; column-gap: 10px; }
    .rck-card { break-inside: avoid; border: 1px solid #cbd5e1; border-radius: 8px; padding: 7px 9px; margin-bottom: 8px; }
    .rck-head { display: flex; justify-content: space-between; gap: 8px; font-size: 8pt; margin-bottom: 4px; }
    .rck-head span { color: #475569; font-weight: 700; }
    .rck-card ul, .rdet-subs { list-style: none; margin: 0; padding: 0; }
    .rck-card li, .rdet-subs li { display: flex; gap: 5px; align-items: flex-start; font-size: 7.4pt; padding: 1.5px 0; color: #1e293b; }
    .rck-card li svg, .rdet-subs li svg { flex-shrink: 0; margin-top: 1px; color: #94a3b8; }
    .rck-card li.is-done svg, .rdet-subs li.is-done svg { color: #10b981; }
    .rck-card li.is-done span, .rdet-subs li.is-done span { color: #64748b; text-decoration: line-through; }
    .rbz-item { break-inside: avoid; margin-bottom: 10px; }
    .rbz-item h3 { font-size: 9pt; margin: 0 0 6px; }
    .rbz-svg { border: 1px solid #cbd5e1; border-radius: 8px; padding: 6px; background: #fff; }
    .rbz-svg svg { width: 100%; height: auto; max-height: 165mm; display: block; }
    .rdet { break-inside: avoid; border: 1px solid #cbd5e1; border-radius: 9px; padding: 9px 11px; margin-bottom: 8px; }
    .rdet h3 { margin: 0 0 6px; font-size: 9.4pt; display: flex; align-items: center; }
    .rdet-meta { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 7.4pt; }
    .rdet-meta small { display: block; font-size: 6.2pt; text-transform: uppercase; color: #64748b; font-weight: 700; letter-spacing: 0.03em; }
    .rdet-desc { white-space: pre-line; font-size: 7.6pt; color: #1e293b; margin: 7px 0 0; }
    .rdet-subs { margin-top: 6px; columns: 2; }
    .rdet-acts { margin-top: 6px; font-size: 7.2pt; color: #334155; }
    .rdet-acts > small { display: block; font-size: 6.2pt; text-transform: uppercase; color: #64748b; font-weight: 700; }
  `;

  root.MyPlanReportSections = {
    SECTIONS, open, loadChoice, EXTRA_CSS,
    mapSectionHtml, boardSectionHtml, financeSectionHtml, checklistSectionHtml, bizagiSectionHtml, detailsSectionHtml
  };
})(typeof window !== "undefined" ? window : globalThis);
