/* ==========================================================================
   My Plan — Gerador Profissional de Apresentação de Slides por Cartão (v79)
   16:9 Widescreen · Fundo Branco (#FFFFFF) · Tipografia Preta (#000000)
   Gemini IA (Atas + Anexos) · PowerPoint (.pptx) Editável Nativo + PDF 16:9
   ========================================================================== */
(function () {
  "use strict";

  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => window.MyPlanUtils?.esc ? window.MyPlanUtils.esc(s) : String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const ico = (name, sz = 15) => window.MyPlanIcons?.icon ? window.MyPlanIcons.icon(name, sz) : "";
  const t = (key, fallback) => {
    const v = window.MyPlanI18n?.t ? window.MyPlanI18n.t(key, fallback) : (fallback || key);
    return (v === key && fallback) ? fallback : v;
  };

  let currentContext = null;   // { card, state, mode, tripId, minutes, attachments }
  let currentAiResult = null;  // resposta de /api/ai/card-presentation
  let currentSlides = [];
  let activeSlideIdx = 0;
  let secPrefs = {
    overview: true,
    checklist: true,
    logistics: true,
    minutes: true,
    attachments: true,
    financial: false,
    nextSteps: true
  };

  function fmtDateBr(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(String(iso))) return "";
    const [y, m, d] = String(iso).slice(0, 10).split("-");
    return `${d}/${m}/${y}`;
  }

  function fmtMoney(val) {
    const n = Number(val || 0);
    if (!n) return "—";
    try {
      return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    } catch {
      return `R$ ${n.toFixed(2)}`;
    }
  }

  function computeDurationDays(card) {
    if (!card?.start) return 0;
    const s = new Date(String(card.start).slice(0, 10) + "T12:00:00");
    const e = new Date(String(card.end || card.start).slice(0, 10) + "T12:00:00");
    if (isNaN(s) || isNaN(e)) return 1;
    return Math.max(1, Math.round((e - s) / 86400000) + 1);
  }

  function chunkArray(arr, size) {
    const out = [];
    for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
    return out;
  }

  function buildSlidesFromData() {
    if (!currentContext) return [];
    const { card, state, mode, minutes } = currentContext;
    const ai = currentAiResult?.synthesis || null;
    const atts = Array.isArray(currentAiResult?.attachments) ? currentAiResult.attachments : (currentContext.attachments || []);
    const projectTitle = String(state?.title || "My Plan").trim();
    const cardTitle = String(card.name || t("pres.untitled", "Atividade sem título")).trim();
    const periodStr = card.start
      ? (card.end && card.end !== card.start ? `${fmtDateBr(card.start)} – ${fmtDateBr(card.end)}` : fmtDateBr(card.start))
      : t("pres.no_date", "Sem data definida");
    const durDays = computeDurationDays(card);
    const rawAsgList = Array.isArray(card.assigneesList) && card.assigneesList.length
      ? card.assigneesList
      : (Array.isArray(card.assignees) ? card.assignees : []);
    const assignees = rawAsgList.length
      ? rawAsgList.map(a => (typeof a === "string" ? a : a?.name)).filter(Boolean)
      : (card.assignee ? [card.assignee] : []);
    const locationStr = String(card.location || (card.from && card.to ? `${card.from} → ${card.to}` : (card.to || ""))).trim();
    const statusStr = String(card.columnTitle || card.status || (Number(card.progress) >= 100 ? t("pres.done", "Concluído") : t("pres.in_progress", "Em andamento"))).trim();
    const checklist = (Array.isArray(card.subtasks) && card.subtasks.length)
      ? card.subtasks
      : (Array.isArray(card.checklist) ? card.checklist : []);
    const chkDone = checklist.filter(c => c.done).length;
    const chkPct = checklist.length ? Math.round((chkDone / checklist.length) * 100) : (Number(card.progress) || 0);
    const emittedAt = new Date().toLocaleDateString(window.MyPlanI18n?.getLang?.() || "pt-BR");

    const slides = [];

    // SLIDE 1 — CAPA EXECUTIVA
    const metaLines = [
      `${t("pres.lbl_period", "Período")}: ${periodStr}${durDays > 0 ? ` (${durDays} ${durDays === 1 ? t("pres.day", "dia") : t("pres.days", "dias")})` : ""}`,
      locationStr ? `${t("pres.lbl_location", "Local")}: ${locationStr}` : "",
      `${t("pres.lbl_status", "Status")}: ${statusStr}`,
      assignees.length ? `${t("pres.lbl_assignees", "Responsáveis")}: ${assignees.join(", ")}` : "",
      `${t("pres.lbl_emitted", "Emitido em")}: ${emittedAt}`
    ].filter(Boolean);

    slides.push({
      kind: "cover",
      kicker: `${projectTitle} · ${mode === "professional" ? t("pres.mode_pro", "Modo Profissional") : t("pres.mode_per", "Modo Pessoal")}`,
      title: cardTitle,
      subtitle: card.type ? `${card.type}${Array.isArray(card.tags) && card.tags.length ? ` · ${card.tags.join(" · ")}` : ""}` : projectTitle,
      metaLines
    });

    // SLIDE 2 — VISÃO GERAL & RESUMO EXECUTIVO
    if (secPrefs.overview) {
      const kpis = [
        { label: t("pres.kpi_checklist", "Execução"), value: `${chkPct}%`, sub: checklist.length ? `${chkDone}/${checklist.length} ${t("pres.items", "itens")}` : statusStr },
        { label: t("pres.kpi_duration", "Duração"), value: durDays > 0 ? `${durDays}d` : "—", sub: periodStr },
        { label: t("pres.kpi_minutes", "Atas"), value: String(minutes.length), sub: t("pres.recorded_meetings", "reuniões registradas") },
        { label: t("pres.kpi_attachments", "Anexos"), value: String(atts.length), sub: t("pres.files_links", "arquivos e links") }
      ];
      const lead = ai?.executiveSummary
        || String(card.notes || card.description || "").trim().slice(0, 520)
        || t("pres.default_summary", "Resumo consolidado das atividades planejadas e executadas neste cartão.");
      const highlights = (ai?.highlights && ai.highlights.length)
        ? ai.highlights
        : [
            locationStr ? `${t("pres.lbl_location", "Local")}: ${locationStr}` : "",
            assignees.length ? `${t("pres.lbl_assignees", "Responsáveis")}: ${assignees.join(", ")}` : "",
            card.client ? `${t("pres.lbl_client", "Cliente / Entidade")}: ${card.client}` : ""
          ].filter(Boolean);

      slides.push({
        kind: "kpis",
        sectionTag: t("pres.sec_overview", "Visão Geral"),
        title: t("pres.title_overview", "Resumo Executivo & Indicadores"),
        kpis,
        lead,
        bullets: highlights
      });
    }

    // SLIDE 3+ — CHECKLIST & EXECUÇÃO (PAGINAÇÃO AUTOMÁTICA: 8 ITENS POR SLIDE)
    if (secPrefs.checklist && checklist.length > 0) {
      const sortedChk = [
        ...checklist.filter(c => c.done),
        ...checklist.filter(c => !c.done)
      ];
      const pages = chunkArray(sortedChk, 8);
      pages.forEach((pg, pi) => {
        const suffix = pages.length > 1 ? ` (${t("pres.part", "Parte")} ${pi + 1}/${pages.length})` : "";
        slides.push({
          kind: "table",
          sectionTag: t("pres.sec_checklist", "Execução & Checklist"),
          title: `${t("pres.title_checklist", "Detalhamento de Entregas")}${suffix}`,
          table: {
            headers: [t("pres.col_status", "Status"), t("pres.col_item", "Item / Entrega"), t("pres.col_due", "Prazo")],
            rows: pg.map(ch => [
              ch.done ? t("pres.chk_done", "Concluído") : t("pres.chk_pending", "Pendente"),
              String(ch.text || "").slice(0, 120),
              ch.dueDate ? fmtDateBr(ch.dueDate) : "—"
            ])
          }
        });
      });
    }

    // SLIDE 3B+ — AÇÕES ADOTADAS (v80 — PAGINAÇÃO AUTOMÁTICA: 6 AÇÕES POR SLIDE)
    const actionsLog = Array.isArray(card.actionsLog) ? card.actionsLog : [];
    if (actionsLog.length > 0) {
      const pages = chunkArray(actionsLog, 6);
      pages.forEach((pg, pi) => {
        const suffix = pages.length > 1 ? ` (${t("pres.part", "Parte")} ${pi + 1}/${pages.length})` : "";
        slides.push({
          kind: "table",
          sectionTag: t("actions.title", "Ações Adotadas"),
          title: `${t("actions.title", "Ações Adotadas")}${suffix}`,
          table: {
            headers: [t("pres.col_date", "Data / Hora"), t("pres.col_author", "Autor"), t("pres.col_action", "Ação Registrada")],
            rows: pg.map(al => [
              window.MyPlanActionsLog?.formatExactDateTime ? window.MyPlanActionsLog.formatExactDateTime(al.createdAt) : fmtDateBr(al.createdAt),
              String(al.authorName || "—"),
              String(al.text || "").slice(0, 140) + (al.attachments?.length ? ` [${al.attachments.map(x => x.name).join(", ")}]` : "")
            ])
          }
        });
      });
    }

    // SLIDE 4+ — LOGÍSTICA / VIAGEM (QUANDO HOUVER)
    const isTravel = Boolean(card.from || card.to || card.km || card.type === "Viagem" || (Array.isArray(card.assignees) && card.assignees.some(a => a && a.travels)));
    if (secPrefs.logistics && (isTravel || locationStr)) {
      const rows = [
        [t("pres.lbl_period", "Período"), `${periodStr}${durDays > 0 ? ` (${durDays}d)` : ""}`],
        [t("pres.lbl_location", "Destino / Local"), locationStr || "—"]
      ];
      if (card.from && card.to) rows.push([t("pres.lbl_route", "Trecho"), `${card.from} → ${card.to}`]);
      if (Number(card.km) > 0) rows.push([t("pres.lbl_distance", "Distância"), `${Math.round(Number(card.km))} km`]);
      if (assignees.length) rows.push([t("pres.lbl_travelers", "Participantes / Viajantes"), assignees.join(", ")]);
      const meetLink = card.meetingLink || card.meetUrl || "";
      if (meetLink) rows.push(["Google Meet", String(meetLink)]);

      slides.push({
        kind: "table",
        sectionTag: t("pres.sec_logistics", "Logística & Deslocamento"),
        title: t("pres.title_logistics", "Detalhes Operacionais e Viagem"),
        table: {
          headers: [t("pres.col_field", "Parâmetro"), t("pres.col_detail", "Informação")],
          rows
        }
      });
    }

    // SLIDE FINANCEIRO (OPCIONAL VIA CHECKBOX)
    const finAmt = Number(card.actualAmount || card.amount || card.cost || card.extraCost || 0);
    if (secPrefs.financial && (finAmt > 0 || Number(card.amount) > 0 || Number(card.toll) > 0)) {
      const fRows = [];
      if (Number(card.amount) > 0) fRows.push([t("pres.fin_planned", "Valor Planejado"), fmtMoney(card.amount)]);
      if (Number(card.actualAmount) > 0) fRows.push([t("pres.fin_actual", "Valor Realizado"), fmtMoney(card.actualAmount)]);
      if (Number(card.extraCost) > 0) fRows.push([t("pres.fin_extra", "Custos Extras"), fmtMoney(card.extraCost)]);
      if (Number(card.toll) > 0) fRows.push([t("pres.fin_toll", "Pedágios"), fmtMoney(card.toll)]);
      if (!fRows.length) fRows.push([t("pres.fin_total", "Total"), fmtMoney(finAmt)]);

      slides.push({
        kind: "table",
        sectionTag: t("pres.sec_financial", "Financeiro"),
        title: t("pres.title_financial", "Resumo Financeiro da Atividade"),
        table: {
          headers: [t("pres.col_item", "Rubrica"), t("pres.col_value", "Valor")],
          rows: fRows
        }
      });
    }

    // SLIDE 5+ — ATAS DE REUNIÃO E DELIBERAÇÕES (PAGINAÇÃO AUTOMÁTICA: 2 ATAS POR SLIDE)
    if (secPrefs.minutes && minutes.length > 0) {
      const minList = (ai?.minutesSummaries && ai.minutesSummaries.length)
        ? ai.minutesSummaries
        : minutes.map(m => ({
            title: `${m.title || t("pres.meeting", "Reunião")}${m.date ? ` (${fmtDateBr(m.date)})` : ""}`,
            summary: String(m.plainText || m.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 380),
            decisions: []
          }));
      const pages = chunkArray(minList, 2);
      pages.forEach((pg, pi) => {
        const suffix = pages.length > 1 ? ` (${t("pres.part", "Parte")} ${pi + 1}/${pages.length})` : "";
        slides.push({
          kind: "minutes",
          sectionTag: t("pres.sec_minutes", "Atas & Deliberações"),
          title: `${t("pres.title_minutes", "Atas de Reunião e Decisões")}${suffix}`,
          blocks: pg.map(m => ({
            heading: m.title || t("pres.meeting", "Reunião"),
            body: m.summary || "",
            bullets: Array.isArray(m.decisions) ? m.decisions.slice(0, 4) : []
          }))
        });
      });
    }

    // SLIDE 6+ — RESUMO DE ANEXOS E EVIDÊNCIAS (1 SLIDE POR IMAGEM; 3 TEXTOS/LINKS POR SLIDE)
    if (secPrefs.attachments && atts.length > 0) {
      const imgAtts = atts.filter(a => a.imageDataUrl);
      const docAtts = atts.filter(a => !a.imageDataUrl);

      imgAtts.forEach((a, idx) => {
        slides.push({
          kind: "attachment",
          sectionTag: t("pres.sec_attachments", "Anexos & Evidências"),
          title: imgAtts.length > 1 ? `${a.name} (${idx + 1}/${imgAtts.length})` : a.name,
          blocks: [{
            heading: t("pres.att_summary_lbl", "Síntese do Anexo"),
            body: a.summary || t("pres.att_img_default", "Evidência visual vinculada a esta atividade."),
            bullets: a.url ? [a.url] : []
          }],
          imageDataUrl: a.imageDataUrl
        });
      });

      if (docAtts.length > 0) {
        const pages = chunkArray(docAtts, 3);
        pages.forEach((pg, pi) => {
          const suffix = pages.length > 1 ? ` (${t("pres.part", "Parte")} ${pi + 1}/${pages.length})` : "";
          slides.push({
            kind: "attachment",
            sectionTag: t("pres.sec_attachments", "Anexos & Evidências"),
            title: `${t("pres.title_attachments", "Resumo de Documentos e Links")}${suffix}`,
            blocks: pg.map(a => ({
              heading: a.name + (a.mime ? ` (${a.mime.split("/").pop().toUpperCase()})` : ""),
              body: a.summary || (a.url ? `${t("pres.ref_link", "Referência externa")}: ${a.url}` : t("pres.att_doc_default", "Documento anexado à atividade para consulta.")),
              bullets: a.url && a.summary ? [a.url] : []
            }))
          });
        });
      }
    }

    // SLIDE FINAL — PRÓXIMOS PASSOS & FECHAMENTO
    if (secPrefs.nextSteps) {
      const pendingChk = checklist.filter(c => !c.done).slice(0, 6).map(c => c.dueDate ? `${c.text} (${fmtDateBr(c.dueDate)})` : c.text);
      const nextList = (ai?.nextSteps && ai.nextSteps.length)
        ? ai.nextSteps
        : (pendingChk.length ? pendingChk : [t("pres.all_done_msg", "Todas as entregas registradas neste cartão encontram-se consolidadas.")]);

      slides.push({
        kind: "closing",
        sectionTag: t("pres.sec_closing", "Encerramento"),
        title: t("pres.title_closing", "Próximos Passos & Fechamento"),
        lead: t("pres.closing_lead", "Prioridades e encaminhamentos mapeados a partir da execução atual:"),
        bullets: nextList
      });
    }

    return slides;
  }

  function renderSlideHtml(sl, idx, total, footerBrand) {
    const numStr = `Slide ${idx + 1} / ${total}`;
    if (sl.kind === "cover") {
      const subLines = [sl.subtitle, ...(sl.metaLines || [])].filter(Boolean);
      return `<div class="cp-slide cp-slide-cover">
        <div class="cp-top-bar"></div>
        ${sl.kicker ? `<div class="cp-kicker">${esc(sl.kicker)}</div>` : ""}
        <h1 class="cp-cover-title">${esc(sl.title || "")}</h1>
        <div class="cp-hr"></div>
        <div class="cp-cover-meta">
          ${subLines.map((ln, i) => `<div class="${i === 0 ? "cp-cover-sub" : "cp-cover-line"}">${esc(ln)}</div>`).join("")}
        </div>
        <div class="cp-footer"><span>${esc(footerBrand)}</span><span>${esc(numStr)}</span></div>
      </div>`;
    }

    let bodyHtml = "";
    if (Array.isArray(sl.kpis) && sl.kpis.length) {
      bodyHtml += `<div class="cp-kpis">${sl.kpis.map(k => `
        <div class="cp-kpi">
          <small>${esc(k.label)}</small>
          <strong>${esc(k.value)}</strong>
          ${k.sub ? `<span>${esc(k.sub)}</span>` : ""}
        </div>`).join("")}</div>`;
    }

    if (sl.table && Array.isArray(sl.table.headers)) {
      bodyHtml += `<table class="cp-table">
        <thead><tr>${sl.table.headers.map(h => `<th>${esc(h)}</th>`).join("")}</tr></thead>
        <tbody>${(sl.table.rows || []).map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody>
      </table>`;
    } else {
      const textCol = [
        sl.lead ? `<p class="cp-lead">${esc(sl.lead)}</p>` : "",
        ...(Array.isArray(sl.blocks) ? sl.blocks.map(b => `
          <div class="cp-block">
            ${b.heading ? `<h4>${esc(b.heading)}</h4>` : ""}
            ${b.body ? `<p>${esc(b.body)}</p>` : ""}
            ${Array.isArray(b.bullets) && b.bullets.length ? `<ul>${b.bullets.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
          </div>`) : []),
        (Array.isArray(sl.bullets) && sl.bullets.length && !sl.blocks)
          ? `<ul class="cp-bullets">${sl.bullets.map(x => `<li>${esc(x)}</li>`).join("")}</ul>`
          : ""
      ].join("");

      if (sl.imageDataUrl) {
        bodyHtml += `<div class="cp-two-col"><div class="cp-col-txt">${textCol}</div><div class="cp-col-img"><img src="${sl.imageDataUrl}" alt=""></div></div>`;
      } else {
        bodyHtml += `<div class="cp-content-body">${textCol}</div>`;
      }
    }

    return `<div class="cp-slide">
      <div class="cp-head">
        ${sl.sectionTag ? `<div class="cp-sec-tag">${esc(sl.sectionTag)}</div>` : ""}
        <h2>${esc(sl.title || "")}</h2>
      </div>
      <div class="cp-hr"></div>
      <div class="cp-main">${bodyHtml}</div>
      <div class="cp-footer"><span>${esc(footerBrand)}</span><span>${esc(numStr)}</span></div>
    </div>`;
  }

  function renderPreview() {
    currentSlides = buildSlidesFromData();
    if (activeSlideIdx >= currentSlides.length) activeSlideIdx = Math.max(0, currentSlides.length - 1);
    const stage = $("#cardPresStage");
    const thumbs = $("#cardPresThumbs");
    const counter = $("#cardPresCounter");
    const footerBrand = String(currentContext?.state?.title || "My Plan").trim();

    if (counter) counter.textContent = currentSlides.length ? `${activeSlideIdx + 1} / ${currentSlides.length}` : "0 / 0";
    if (stage) {
      stage.innerHTML = currentSlides.length
        ? renderSlideHtml(currentSlides[activeSlideIdx], activeSlideIdx, currentSlides.length, footerBrand)
        : `<div class="cp-empty">${esc(t("pres.no_slides", "Selecione ao menos uma seção para gerar slides."))}</div>`;
    }
    if (thumbs) {
      thumbs.innerHTML = currentSlides.map((sl, i) => `
        <button type="button" class="cp-thumb${i === activeSlideIdx ? " active" : ""}" data-cp-idx="${i}">
          <span class="cp-thumb-num">${i + 1}</span>
          <span class="cp-thumb-title">${esc(sl.title || `Slide ${i + 1}`)}</span>
        </button>`).join("");
      thumbs.querySelectorAll("[data-cp-idx]").forEach(b => {
        b.onclick = () => {
          activeSlideIdx = Number(b.dataset.cpIdx || 0);
          renderPreview();
        };
      });
    }
    const prevBtn = $("#btnCardPresPrev");
    const nextBtn = $("#btnCardPresNext");
    if (prevBtn) prevBtn.disabled = activeSlideIdx <= 0;
    if (nextBtn) nextBtn.disabled = activeSlideIdx >= currentSlides.length - 1;
  }

  function setProgress(pct, label, show = true) {
    const wrap = $("#cardPresProgressWrap");
    const bar = $("#cardPresProgressBar");
    const lbl = $("#cardPresProgressLabel");
    const pctEl = $("#cardPresProgressPct");
    if (!wrap) return;
    wrap.hidden = !show;
    const clamped = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    if (bar) bar.style.width = `${clamped}%`;
    if (pctEl) pctEl.textContent = `${clamped}%`;
    if (lbl && label) lbl.textContent = label;
  }

  async function runAiSynthesis() {
    if (!currentContext) return;
    const statusEl = $("#cardPresStatus");
    const btnPptx = $("#btnCardPresPptx");
    const btnPdf = $("#btnCardPresPdf");
    const btnRegen = $("#btnCardPresRegen");
    if (btnPptx) btnPptx.disabled = true;
    if (btnPdf) btnPdf.disabled = true;
    if (btnRegen) btnRegen.disabled = true;
    if (statusEl) statusEl.hidden = true;

    setProgress(15, t("pres.step_collect", "Coletando dados do cartão, checklist, ações e atas..."), true);

    let fakePct = 15;
    const progTimer = setInterval(() => {
      if (fakePct < 82) {
        fakePct += fakePct < 45 ? 9 : 4;
        setProgress(fakePct, t("pres.generating_ai", "Compilando cartão, atas e anexos com IA..."), true);
      }
    }, 350);

    try {
      const normalizedCard = {
        ...currentContext.card,
        checklist: (Array.isArray(currentContext.card.subtasks) && currentContext.card.subtasks.length)
          ? currentContext.card.subtasks
          : (Array.isArray(currentContext.card.checklist) ? currentContext.card.checklist : []),
        assignees: (Array.isArray(currentContext.card.assigneesList) && currentContext.card.assigneesList.length)
          ? currentContext.card.assigneesList
          : (Array.isArray(currentContext.card.assignees) ? currentContext.card.assignees : (currentContext.card.assignee ? [currentContext.card.assignee] : []))
      };

      const res = await fetch("/api/ai/card-presentation", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tripId: currentContext.tripId || "",
          projectTitle: currentContext.state?.title || "My Plan",
          mode: currentContext.mode || "professional",
          lang: window.MyPlanI18n?.getLang?.() || "pt-BR",
          includeFinancial: secPrefs.financial,
          card: normalizedCard,
          minutes: currentContext.minutes,
          attachments: currentContext.attachments
        })
      });
      const data = await res.json();
      clearInterval(progTimer);
      setProgress(92, t("pres.step_render", "Montando slides executivos 16:9..."), true);
      if (res.ok && data.ok) {
        currentAiResult = data;
        if (statusEl) {
          statusEl.hidden = false;
          statusEl.innerHTML = data.usedAi
            ? `${ico("checkCircle", 14)} ${esc(t("pres.ai_ready", "Apresentação estruturada com IA Gemini."))}`
            : `${ico("checkCircle", 14)} ${esc(t("pres.std_ready", "Apresentação executiva estruturada."))}`;
        }
      }
      renderPreview();
      setProgress(100, t("pres.step_done", "Apresentação pronta para download!"), true);
      setTimeout(() => setProgress(100, "", false), 1400);
    } catch {
      clearInterval(progTimer);
      renderPreview();
      setProgress(100, t("pres.std_ready", "Apresentação executiva estruturada."), true);
      if (statusEl) {
        statusEl.hidden = false;
        statusEl.innerHTML = `${ico("info", 14)} ${esc(t("pres.std_ready", "Apresentação executiva estruturada."))}`;
      }
      setTimeout(() => setProgress(100, "", false), 1400);
    } finally {
      if (btnPptx) btnPptx.disabled = false;
      if (btnPdf) btnPdf.disabled = false;
      if (btnRegen) btnRegen.disabled = false;
    }
  }

  async function downloadPptx() {
    if (!currentSlides.length) return;
    const btn = $("#btnCardPresPptx");
    if (btn) btn.disabled = true;
    setProgress(35, t("pres.step_pptx", "Gerando arquivo PowerPoint (.pptx) editável..."), true);
    try {
      const footerBrand = String(currentContext?.state?.title || "My Plan").trim();
      const title = String(currentContext?.card?.name || "Apresentacao").trim();
      const res = await fetch("/api/export/card-deck-pptx", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          fileName: `Apresentacao_${title}`,
          projectTitle: footerBrand,
          footerBrand,
          slides: currentSlides
        })
      });
      if (!res.ok) throw new Error("Falha ao gerar PPTX");
      setProgress(85, t("pres.step_downloading", "Baixando apresentação..."), true);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Apresentacao_${title.replace(/[^\w\-]+/g, "_").slice(0, 60)}.pptx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      setProgress(100, t("pres.pptx_downloaded", "PowerPoint (.pptx) editável baixado!"), true);
      window.MyPlanUtils?.toast?.(t("pres.pptx_downloaded", "PowerPoint (.pptx) editável baixado!"));
      setTimeout(() => setProgress(100, "", false), 1600);
    } catch (err) {
      setProgress(0, "", false);
      window.MyPlanUtils?.toast?.(err.message || "Erro ao gerar PowerPoint.");
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function downloadPdf16x9() {
    if (!currentSlides.length) return;
    const footerBrand = String(currentContext?.state?.title || "My Plan").trim();
    const title = String(currentContext?.card?.name || "Apresentação").trim();
    const slidesHtml = currentSlides.map((sl, i) => `<section class="pdf-page">${renderSlideHtml(sl, i, currentSlides.length, footerBrand)}</section>`).join("");
    const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(title)}</title>
      <style>
        @page { size: 13.333in 7.5in; margin: 0; }
        * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        html, body { margin: 0; padding: 0; background: #fff; font-family: Arial, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #000; }
        .pdf-page { width: 13.333in; height: 7.5in; page-break-after: always; break-after: page; overflow: hidden; background: #fff; }
        .pdf-page:last-child { page-break-after: auto; break-after: auto; }
        .cp-slide { width: 100%; height: 100%; padding: 0.55in 0.72in 0.45in; display: flex; flex-direction: column; background: #fff; color: #000; position: relative; }
        .cp-top-bar { width: 1.5in; height: 5px; background: #111827; margin-bottom: 0.25in; }
        .cp-kicker, .cp-sec-tag { font-size: 10pt; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #6b7280; margin-bottom: 6px; }
        .cp-cover-title { font-size: 36pt; font-weight: 700; color: #000; margin: 0.35in 0 0.28in; line-height: 1.15; }
        .cp-cover-meta { margin-top: 0.28in; display: flex; flex-direction: column; gap: 8px; }
        .cp-cover-sub { font-size: 16pt; font-weight: 700; color: #111827; }
        .cp-cover-line { font-size: 13pt; color: #4b5563; }
        .cp-head h2 { font-size: 24pt; font-weight: 700; color: #000; margin: 0 0 8px; }
        .cp-hr { height: 1px; background: #e5e7eb; width: 100%; margin: 4px 0 18px; }
        .cp-main { flex: 1; overflow: hidden; display: flex; flex-direction: column; gap: 16px; }
        .cp-kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; }
        .cp-kpi { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 6px; padding: 14px 16px; }
        .cp-kpi small { display: block; font-size: 9pt; font-weight: 700; text-transform: uppercase; color: #6b7280; }
        .cp-kpi strong { display: block; font-size: 22pt; color: #000; margin: 4px 0 2px; }
        .cp-kpi span { font-size: 9.5pt; color: #4b5563; }
        .cp-lead { font-size: 14pt; line-height: 1.5; color: #111827; margin: 0 0 10px; }
        .cp-bullets { margin: 0; padding-left: 22px; font-size: 13.5pt; line-height: 1.55; color: #111827; }
        .cp-bullets li { margin-bottom: 8px; }
        .cp-block { margin-bottom: 14px; }
        .cp-block h4 { margin: 0 0 4px; font-size: 13.5pt; font-weight: 700; color: #000; }
        .cp-block p { margin: 0 0 6px; font-size: 12pt; line-height: 1.48; color: #374151; }
        .cp-block ul { margin: 0; padding-left: 20px; font-size: 11.5pt; color: #1f2937; }
        .cp-table { width: 100%; border-collapse: collapse; font-size: 11.5pt; }
        .cp-table th, .cp-table td { border: 1px solid #e5e7eb; padding: 8px 10px; text-align: left; vertical-align: top; }
        .cp-table th { background: #f3f4f6; font-weight: 700; color: #111827; }
        .cp-table tbody tr:nth-child(even) { background: #f9fafb; }
        .cp-two-col { display: grid; grid-template-columns: 1.35fr 1fr; gap: 24px; align-items: start; height: 100%; }
        .cp-col-img img { max-width: 100%; max-height: 4.7in; object-fit: contain; border: 1px solid #e5e7eb; border-radius: 4px; }
        .cp-footer { margin-top: auto; padding-top: 10px; border-top: 1px solid #e5e7eb; display: flex; justify-content: space-between; font-size: 9.5pt; color: #6b7280; }
      </style></head><body>${slidesHtml}</body></html>`;

    const iframe = document.createElement("iframe");
    iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
    document.body.appendChild(iframe);
    iframe.contentDocument.open();
    iframe.contentDocument.write(html);
    iframe.contentDocument.close();
    setTimeout(() => {
      try {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } catch {}
      setTimeout(() => iframe.remove(), 4000);
    }, 350);
  }

  function bindModalEvents() {
    const dlg = $("#cardPresModal");
    if (!dlg || dlg.dataset.bound) return;
    dlg.dataset.bound = "1";

    const close = () => { if (dlg.open) dlg.close(); };
    $("#btnCardPresClose")?.addEventListener("click", close);
    $("#btnCardPresPrev")?.addEventListener("click", () => {
      if (activeSlideIdx > 0) { activeSlideIdx--; renderPreview(); }
    });
    $("#btnCardPresNext")?.addEventListener("click", () => {
      if (activeSlideIdx < currentSlides.length - 1) { activeSlideIdx++; renderPreview(); }
    });
    $("#btnCardPresRegen")?.addEventListener("click", () => runAiSynthesis());
    $("#btnCardPresPptx")?.addEventListener("click", downloadPptx);
    $("#btnCardPresPdf")?.addEventListener("click", downloadPdf16x9);

    dlg.querySelectorAll("input[data-cp-sec]").forEach(cb => {
      cb.addEventListener("change", () => {
        secPrefs[cb.dataset.cpSec] = cb.checked;
        renderPreview();
      });
    });
  }

  async function openForCard({ card, state, mode, tripId }) {
    if (!card) return;
    bindModalEvents();
    const dlg = $("#cardPresModal");
    if (!dlg) return;

    // Coletar atas vinculadas ao cartão
    const allMinutes = Array.isArray(state?.minutes) ? state.minutes : [];
    const linkedMinutes = allMinutes.filter(m => m && (m.cardId === card.id || m.activityId === card.id));

    // Coletar anexos e links do cartão (incluindo anexos das Ações Adotadas)
    const rawAtts = Array.isArray(card.attachments) ? card.attachments : [];
    const rawLinks = Array.isArray(card.links) ? card.links : [];
    const actionAtts = (Array.isArray(card.actionsLog) ? card.actionsLog : []).flatMap(al => Array.isArray(al?.attachments) ? al.attachments : []);
    const attachments = [
      ...rawAtts.map(a => ({ id: a.id || "", name: a.name || a.fileName || "Anexo", mime: a.mime || a.type || "", url: a.url || "", createdAt: a.createdAt || "" })),
      ...actionAtts.map(a => ({ id: a.id || "", name: a.name || "Anexo da Ação", mime: a.mime || "", url: a.url || "", createdAt: "" })),
      ...rawLinks.map(l => ({ id: "", name: l.label || l.title || l.url || "Link", mime: "text/uri-list", url: l.url || "", createdAt: "" }))
    ];

    currentContext = { card, state, mode: mode || "professional", tripId: tripId || "", minutes: linkedMinutes, attachments };
    currentAiResult = null;
    activeSlideIdx = 0;

    // Sincronizar checkboxes
    dlg.querySelectorAll("input[data-cp-sec]").forEach(cb => {
      cb.checked = Boolean(secPrefs[cb.dataset.cpSec]);
    });

    const titleEl = $("#cardPresModalTitle");
    if (titleEl) titleEl.textContent = `${t("pres.modal_title", "Apresentação de Slides")} — ${card.name || ""}`;

    renderPreview();
    if (!dlg.open) dlg.showModal();
    await runAiSynthesis();
  }

  window.MyPlanCardPresentation = {
    openForCard
  };
})();
