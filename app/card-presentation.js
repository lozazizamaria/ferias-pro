/* ==========================================================================
   My Plan — Motor Profissional de Apresentação de Slides por Cartão (v82)
   Arquitetura Híbrida: Hidratação 100% + IA Complementar + Auto-Paginação Ilimitada
   Single Source of Truth (SlideModel[]) -> Preview 16:9 + PowerPoint (.pptx) + PDF 16:9 Nativo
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

  let currentContext = null;
  let currentAiResult = null;
  let currentSlides = [];
  let activeSlideIdx = 0;
  let secPrefs = {
    overview: true,
    description: true,
    logistics: true,
    checklist: true,
    actionsLog: true,
    minutes: true,
    attachments: true,
    financial: false,
    nextSteps: true
  };

  /* ---------- UTILITÁRIOS DE FORMATAÇÃO E PAGINAÇÃO ---------- */
  function fmtDateBr(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(String(iso))) return "";
    const [y, m, d] = String(iso).slice(0, 10).split("-");
    return `${d}/${m}/${y}`;
  }

  function fmtDateTime(isoOrTs) {
    if (window.MyPlanActionsLog?.formatExactDateTime) {
      return window.MyPlanActionsLog.formatExactDateTime(isoOrTs);
    }
    return fmtDateBr(isoOrTs);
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

  // Converte HTML de ata (ou texto puro) em lista estruturada de linhas/parágrafos preservando 100% do conteúdo
  function htmlToStructuredLines(rawHtmlOrText) {
    const raw = String(rawHtmlOrText || "").trim();
    if (!raw) return [];
    if (!/<[a-z][\s\S]*>/i.test(raw)) {
      return raw.split(/\r?\n/).map(s => s.trim()).filter(Boolean).map(text => ({ kind: "p", text }));
    }
    try {
      const div = document.createElement("div");
      div.innerHTML = raw;
      const lines = [];
      const walk = (node) => {
        if (!node) return;
        if (node.nodeType === 3) {
          const txt = String(node.textContent || "").replace(/\s+/g, " ").trim();
          if (txt) lines.push({ kind: "p", text: txt });
          return;
        }
        if (node.nodeType !== 1) return;
        const tag = node.tagName.toLowerCase();
        if (tag === "script" || tag === "style") return;
        if (tag === "h1" || tag === "h2" || tag === "h3" || tag === "h4") {
          const txt = String(node.textContent || "").replace(/\s+/g, " ").trim();
          if (txt) lines.push({ kind: "h", text: txt });
          return;
        }
        if (tag === "li") {
          const txt = String(node.textContent || "").replace(/\s+/g, " ").trim();
          if (txt) lines.push({ kind: "li", text: txt });
          return;
        }
        if (tag === "p" || tag === "div" || tag === "blockquote") {
          const hasBlockChildren = [...node.children].some(ch => /^(p|div|ul|ol|li|h1|h2|h3|h4|table|blockquote)$/i.test(ch.tagName));
          if (!hasBlockChildren) {
            const txt = String(node.textContent || "").replace(/\s+/g, " ").trim();
            if (txt) lines.push({ kind: "p", text: txt });
            return;
          }
        }
        if (tag === "tr") {
          const cells = [...node.querySelectorAll("th,td")].map(c => String(c.textContent || "").replace(/\s+/g, " ").trim()).filter(Boolean);
          if (cells.length) lines.push({ kind: "p", text: cells.join("  |  ") });
          return;
        }
        [...node.childNodes].forEach(walk);
      };
      walk(div);
      return lines;
    } catch {
      return raw.replace(/<[^>]+>/g, "\n").split(/\r?\n/).map(s => s.trim()).filter(Boolean).map(text => ({ kind: "p", text }));
    }
  }

  // Divide um texto muito longo em segmentos seguros sem cortar palavras
  function splitLongText(text, maxChars = 420) {
    const str = String(text || "").trim();
    if (str.length <= maxChars) return [str];
    const words = str.split(/\s+/);
    const chunks = [];
    let cur = "";
    for (const w of words) {
      if ((cur + " " + w).trim().length > maxChars && cur) {
        chunks.push(cur.trim());
        cur = w;
      } else {
        cur = (cur + " " + w).trim();
      }
    }
    if (cur) chunks.push(cur.trim());
    return chunks;
  }

  // Pagina blocos de texto/atas/ações respeitando orçamento real de linhas por slide (ZERO corte!)
  function paginateBlocks(blocks, maxLinesPerSlide = 15, charsPerLine = 92) {
    const pages = [];
    let curPage = [];
    let curLines = 0;

    const estimateLines = (bl) => {
      let n = 0;
      if (bl.heading) n += Math.ceil(String(bl.heading).length / 72) + 0.5;
      if (bl.meta) n += 1;
      if (bl.body) {
        String(bl.body).split(/\r?\n/).forEach(ln => {
          n += Math.max(1, Math.ceil(ln.length / charsPerLine)) + 0.35;
        });
      }
      if (Array.isArray(bl.bullets)) {
        bl.bullets.forEach(b => {
          n += Math.max(1, Math.ceil(String(b).length / (charsPerLine - 6))) + 0.25;
        });
      }
      return n + 0.6;
    };

    const expanded = [];
    blocks.forEach(bl => {
      if (bl.body && String(bl.body).length > 750) {
        const parts = splitLongText(bl.body, 650);
        parts.forEach((p, idx) => {
          expanded.push({
            heading: idx === 0 ? bl.heading : "",
            meta: idx === 0 ? bl.meta : "",
            body: p,
            bullets: idx === parts.length - 1 ? bl.bullets : undefined
          });
        });
      } else {
        expanded.push(bl);
      }
    });

    expanded.forEach(bl => {
      const cost = estimateLines(bl);
      if (curPage.length > 0 && curLines + cost > maxLinesPerSlide) {
        pages.push(curPage);
        curPage = [bl];
        curLines = cost;
      } else {
        curPage.push(bl);
        curLines += cost;
      }
    });
    if (curPage.length) pages.push(curPage);
    return pages;
  }

  /* ---------- HIDRATAÇÃO 100% COMPLETA DO CARTÃO ---------- */
  function hydrateCardContext({ card, state, mode, tripId }) {
    // 1. Reunir 100% das atas vinculadas (card.minutes + state.minutes[cardId])
    const cardMins = Array.isArray(card.minutes) ? card.minutes : [];
    const stateMins = (Array.isArray(state?.minutes) ? state.minutes : [])
      .filter(m => m && (m.cardId === card.id || m.activityId === card.id));
    const minSeen = new Set();
    const minutes = [];
    [...cardMins, ...stateMins].forEach((m, idx) => {
      if (!m) return;
      const key = m.id || `m_${idx}_${m.title || ""}`;
      if (minSeen.has(key)) return;
      minSeen.add(key);
      minutes.push(m);
    });

    // 2. Reunir 100% dos itens de checklist (subtasks + checklist)
    const checklist = (Array.isArray(card.subtasks) && card.subtasks.length)
      ? card.subtasks.slice()
      : (Array.isArray(card.checklist) ? card.checklist.slice() : []);

    // 3. Reunir 100% das Ações Adotadas
    const actionsLog = Array.isArray(card.actionsLog) ? card.actionsLog.slice() : [];

    // 4. Reunir 100% dos responsáveis (Nickname ou Nome Completo)
    const rawAsgList = (Array.isArray(card.assigneesList) && card.assigneesList.length)
      ? card.assigneesList
      : (Array.isArray(card.assignees) ? card.assignees : []);
    const assignees = rawAsgList.length
      ? rawAsgList.map(a => (typeof a === "string" ? a : a?.name)).filter(Boolean)
      : (card.assignee ? [card.assignee] : []);

    // 5. Reunir 100% dos anexos, documentos nativos ricos e links (Cartão + Ações Adotadas)
    const rawAtts = Array.isArray(card.attachments) ? card.attachments : [];
    const rawLinks = Array.isArray(card.links) ? card.links : [];
    const linkedRichDocs = (Array.isArray(state?.richDocs) ? state.richDocs : []).filter(d => d && d.cardId === card.id);
    const cardOrigin = t("pres.origin_card", "Cartão");
    const actOrigin = t("actions.title", "Ações Adotadas");
    const docOrigin = t("docs.nativeBadge", "Documento My Plan");
    const attachments = [
      ...linkedRichDocs.map(rd => {
        const plain = String(rd.html || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
        const imgMatch = String(rd.html || "").match(/<img[^>]+src=["']([^"']+)["']/i);
        const firstImg = imgMatch ? imgMatch[1] : "";
        return {
          id: rd.id || "",
          name: rd.title || "Documento",
          mime: "text/html",
          url: "",
          createdAt: rd.updatedAt || rd.createdAt || "",
          origin: docOrigin,
          summary: plain.slice(0, 600),
          imageDataUrl: /^data:image\/(png|jpe?g);base64,/i.test(firstImg) ? firstImg : null
        };
      }),
      ...rawAtts.map(a => ({
        id: a.id || "",
        name: a.name || a.fileName || "Anexo",
        mime: a.mime || a.type || "",
        url: a.url || "",
        createdAt: a.uploadedAt || a.createdAt || "",
        origin: cardOrigin,
        imageDataUrl: (typeof a.url === "string" && /^data:image\/(png|jpe?g);base64,/i.test(a.url)) ? a.url : null
      })),
      ...actionsLog.flatMap(al => (Array.isArray(al?.attachments) ? al.attachments : []).map(a => ({
        id: a.id || "",
        name: a.name || "Anexo da Ação",
        mime: a.mime || "",
        url: a.url || "",
        createdAt: al.createdAt || "",
        origin: `${actOrigin} (${al.authorName || ""})`,
        imageDataUrl: (typeof a.url === "string" && /^data:image\/(png|jpe?g);base64,/i.test(a.url)) ? a.url : null
      }))),
      ...rawLinks.map(l => ({
        id: "",
        name: l.label || l.title || l.url || "Link",
        mime: "text/uri-list",
        url: l.url || "",
        createdAt: "",
        origin: cardOrigin,
        imageDataUrl: null
      }))
    ];

    return { card, state, mode: mode || "professional", tripId: tripId || "", minutes, checklist, actionsLog, assignees, attachments };
  }

  /* ---------- CAMADA 2: MONTAGEM DETERMINÍSTICA ILIMITADA (SlideModel[]) ---------- */
  function buildSlidesFromData() {
    if (!currentContext) return [];
    const { card, state, mode, minutes, checklist, actionsLog, assignees } = currentContext;
    const ai = currentAiResult?.synthesis || null;
    const atts = Array.isArray(currentAiResult?.attachments) ? currentAiResult.attachments : (currentContext.attachments || []);
    const projectTitle = String(state?.title || "My Plan").trim();
    const cardTitle = String(card.name || t("pres.untitled", "Atividade sem título")).trim();
    const periodStr = card.start
      ? (card.end && card.end !== card.start ? `${fmtDateBr(card.start)} – ${fmtDateBr(card.end)}` : fmtDateBr(card.start))
      : t("pres.no_date", "Sem data definida");
    const durDays = computeDurationDays(card);
    const locationStr = String(card.location || (card.from && card.to ? `${card.from} → ${card.to}` : (card.to || ""))).trim();
    const statusStr = String(card.columnTitle || card.status || (card.completed || Number(card.progress) >= 100 ? t("pres.done", "Concluído") : t("pres.in_progress", "Em andamento"))).trim();
    const chkDone = checklist.filter(c => c.done).length;
    const chkPct = checklist.length ? Math.round((chkDone / checklist.length) * 100) : (Number(card.progress) || 0);
    const emittedAt = fmtDateTime(new Date().toISOString()) || new Date().toLocaleDateString();

    const slides = [];

    // 1. SLIDE 1 — CAPA EXECUTIVA
    const metaLines = [
      `${t("pres.lbl_period", "Período")}: ${periodStr}${durDays > 0 ? ` (${durDays} ${durDays === 1 ? t("pres.day", "dia") : t("pres.days", "dias")})` : ""}`,
      locationStr ? `${t("pres.lbl_location", "Local")}: ${locationStr}` : "",
      `${t("pres.lbl_status", "Status")}: ${statusStr}`,
      assignees.length ? `${t("pres.lbl_assignees", "Responsáveis")}: ${assignees.join(", ")}` : "",
      card.client ? `${t("pres.lbl_client", "Cliente / Entidade")}: ${card.client}` : "",
      `${t("pres.lbl_emitted", "Emitido em")}: ${emittedAt}`
    ].filter(Boolean);

    slides.push({
      kind: "cover",
      kicker: `${projectTitle} · ${mode === "professional" ? t("pres.mode_pro", "Modo Profissional") : t("pres.mode_per", "Modo Pessoal")}`,
      title: cardTitle,
      subtitle: card.type ? `${card.type}${Array.isArray(card.tags) && card.tags.length ? ` · ${card.tags.join(" · ")}` : ""}` : projectTitle,
      metaLines
    });

    // 2. SLIDE 2 — RESUMO EXECUTIVO & INDICADORES
    if (secPrefs.overview) {
      const kpis = [
        { label: t("pres.kpi_checklist", "Checklist"), value: `${chkPct}%`, sub: checklist.length ? `${chkDone}/${checklist.length} ${t("pres.items", "itens")}` : statusStr },
        { label: t("actions.title", "Ações Adotadas"), value: String(actionsLog.length), sub: t("pres.logged_actions", "registros") },
        { label: t("pres.kpi_minutes", "Atas"), value: String(minutes.length), sub: t("pres.recorded_meetings", "reuniões") },
        { label: t("pres.kpi_attachments", "Anexos"), value: String(atts.length), sub: durDays > 0 ? `${durDays}d` : t("pres.files_links", "arquivos e links") }
      ];
      const lead = ai?.executiveSummary
        || String(card.notes || card.description || "").trim().slice(0, 480)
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

    // 3. SEÇÃO: DESCRIÇÃO E ESCOPO INTEGRAL (1 OU N SLIDES — SEM TRUNCAR!)
    const fullDesc = String(card.notes || card.description || "").trim();
    if (secPrefs.description && fullDesc.length > 0) {
      const descParas = fullDesc.split(/\r?\n/).map(s => s.trim()).filter(Boolean).map(p => ({ body: p }));
      const descPages = paginateBlocks(descParas, 15, 94);
      descPages.forEach((pg, pi) => {
        const suffix = descPages.length > 1 ? ` (${pi + 1}/${descPages.length})` : "";
        slides.push({
          kind: "blocks",
          sectionTag: t("pres.sec_description", "Descrição & Escopo"),
          title: `${t("pres.title_description", "Descrição Completa da Atividade")}${suffix}`,
          blocks: pg
        });
      });
    }

    // 4. SEÇÃO: LOGÍSTICA & VIAGEM (1 OU N SLIDES — TRECHOS, VOOS, DISTÂNCIAS, MEET)
    const segments = Array.isArray(card.travelDetails?.segments) ? card.travelDetails.segments : [];
    const tickets = Array.isArray(card.travelDetails?.tickets) ? card.travelDetails.tickets : [];
    const meetLink = card.meetingLink || card.meetUrl || "";
    const isTravel = Boolean(card.from || card.to || card.km || card.type === "Viagem" || segments.length || (Array.isArray(card.assigneesList) && card.assigneesList.some(a => a && a.travels)));
    if (secPrefs.logistics && (isTravel || locationStr || meetLink)) {
      const logRows = [
        [t("pres.lbl_period", "Período"), `${periodStr}${durDays > 0 ? ` (${durDays}d)` : ""}`],
        [t("pres.lbl_location", "Destino / Local"), locationStr || "—"]
      ];
      if (card.from && card.to) logRows.push([t("pres.lbl_route", "Trecho"), `${card.from} → ${card.to}`]);
      if (Number(card.km) > 0) logRows.push([t("pres.lbl_distance", "Distância"), `${Math.round(Number(card.km))} km`]);
      if (Number(card.drive) > 0) logRows.push([t("pres.lbl_drive_time", "Tempo de Deslocamento"), `${Math.floor(card.drive / 60)}h${String(card.drive % 60).padStart(2, "0")}`]);
      if (assignees.length) logRows.push([t("pres.lbl_travelers", "Participantes / Viajantes"), assignees.join(", ")]);
      if (meetLink) logRows.push(["Google Meet", String(meetLink)]);

      slides.push({
        kind: "table",
        sectionTag: t("pres.sec_logistics", "Logística & Deslocamento"),
        title: t("pres.title_logistics", "Detalhes Operacionais e Viagem"),
        table: {
          headers: [t("pres.col_field", "Parâmetro"), t("pres.col_detail", "Informação")],
          rows: logRows
        }
      });

      if (segments.length > 0) {
        const segPages = chunkArray(segments, 8);
        segPages.forEach((pg, pi) => {
          const suffix = segPages.length > 1 ? ` (${pi + 1}/${segPages.length})` : "";
          slides.push({
            kind: "table",
            sectionTag: t("pres.sec_logistics", "Logística & Deslocamento"),
            title: `${t("pres.title_segments", "Trechos, Voos & Conexões")}${suffix}`,
            table: {
              headers: [t("pres.col_date", "Data"), t("pres.col_route", "Trecho / Cia"), t("pres.col_locator", "Voo / Localizador")],
              rows: pg.map(sg => [
                [fmtDateBr(sg.date), sg.time || ""].filter(Boolean).join(" ") || "—",
                [sg.from && sg.to ? `${sg.from} → ${sg.to}` : (sg.route || ""), sg.carrier || sg.company || ""].filter(Boolean).join(" · ") || "—",
                [sg.flight || sg.code || "", sg.locator || sg.bookingRef || ""].filter(Boolean).join(" · ") || "—"
              ])
            }
          });
        });
      }
    }

    // 5. SEÇÃO: CHECKLIST COMPLETO (100% DOS ITENS — 9 ITENS POR SLIDE)
    if (secPrefs.checklist && checklist.length > 0) {
      const sortedChk = [
        ...checklist.filter(c => c.done),
        ...checklist.filter(c => !c.done)
      ];
      const pages = chunkArray(sortedChk, 9);
      pages.forEach((pg, pi) => {
        const suffix = pages.length > 1 ? ` (${pi + 1}/${pages.length})` : "";
        slides.push({
          kind: "table",
          sectionTag: t("pres.sec_checklist", "Execução & Checklist"),
          title: `${t("pres.title_checklist", "Checklist Completo")} (${chkDone}/${checklist.length})${suffix}`,
          table: {
            headers: [t("pres.col_status", "Status"), t("pres.col_item", "Item / Entrega"), t("pres.col_due", "Prazo")],
            rows: pg.map(ch => [
              ch.done ? t("pres.chk_done", "Concluído") : t("pres.chk_pending", "Pendente"),
              String(ch.text || ""),
              ch.dueDate ? fmtDateBr(ch.dueDate) : "—"
            ])
          }
        });
      });
    }

    // 6. SEÇÃO: AÇÕES ADOTADAS (100% DO LOG CRONOLÓGICO — PAGINAÇÃO POR ORÇAMENTO DE LINHAS)
    if (secPrefs.actionsLog && actionsLog.length > 0) {
      const actionBlocks = actionsLog.map((al, idx) => {
        const attNames = (al.attachments || []).map(a => a.name).filter(Boolean);
        return {
          heading: `${idx + 1}. ${al.authorName || t("actions.collaborator", "Colaborador")}`,
          meta: fmtDateTime(al.createdAt) + (attNames.length ? `  ·  ${t("pres.sec_attachments", "Anexos")}: ${attNames.join(", ")}` : ""),
          body: String(al.text || "")
        };
      });
      const actPages = paginateBlocks(actionBlocks, 14, 92);
      actPages.forEach((pg, pi) => {
        const suffix = actPages.length > 1 ? ` (${pi + 1}/${actPages.length})` : "";
        slides.push({
          kind: "blocks",
          sectionTag: t("actions.title", "Ações Adotadas"),
          title: `${t("actions.title", "Ações Adotadas")} (${actionsLog.length})${suffix}`,
          blocks: pg
        });
      });
    }

    // 7. SEÇÃO: ATAS DE REUNIÃO (100% DO CONTEÚDO INTEGRAL — 1 OU N SLIDES POR ATA!)
    if (secPrefs.minutes && minutes.length > 0) {
      const aiMinMap = new Map(
        (ai?.minutesSummaries || []).map(x => [String(x?.title || "").toLowerCase(), x])
      );

      minutes.forEach((m, mIdx) => {
        const minTitle = String(m.title || `${t("pres.meeting", "Ata de Reunião")} ${mIdx + 1}`).trim();
        const minDate = fmtDateBr(m.meetingDate || m.date || m.updatedAt || "");
        const minMeta = [minDate, m.location || "", m.participants ? `${t("pres.lbl_participants", "Participantes")}: ${m.participants}` : ""].filter(Boolean).join("  ·  ");

        // Extrair conteúdo estruturado 100% integral da Ata
        const structured = htmlToStructuredLines(m.html || m.content || m.plainText || "");
        const blocks = [];

        // Cabeçalho com destaques/decisões da IA (se disponíveis)
        const aiMatch = aiMinMap.get(minTitle.toLowerCase()) || ai?.minutesSummaries?.[mIdx];
        if (aiMatch && Array.isArray(aiMatch.decisions) && aiMatch.decisions.length) {
          blocks.push({
            heading: t("pres.minute_decisions", "Principais Deliberações e Encaminhamentos"),
            meta: minMeta,
            bullets: aiMatch.decisions
          });
        } else if (minMeta) {
          blocks.push({ meta: minMeta });
        }

        // Converter todas as linhas da ata em blocos sem omitir nada
        let curBullets = [];
        const flushBullets = () => {
          if (curBullets.length) {
            blocks.push({ bullets: curBullets.slice() });
            curBullets = [];
          }
        };
        structured.forEach(ln => {
          if (ln.kind === "li") {
            curBullets.push(ln.text);
          } else {
            flushBullets();
            if (ln.kind === "h") blocks.push({ heading: ln.text });
            else blocks.push({ body: ln.text });
          }
        });
        flushBullets();

        if (!blocks.length) {
          blocks.push({ body: t("pres.minute_empty", "Ata registrada sem texto detalhado.") });
        }

        const minPages = paginateBlocks(blocks, 15, 92);
        minPages.forEach((pg, pi) => {
          const suffix = minPages.length > 1 ? ` — ${t("pres.part", "Parte")} ${pi + 1}/${minPages.length}` : "";
          slides.push({
            kind: "minutes",
            sectionTag: `${t("pres.sec_minutes", "Atas de Reunião")} (${mIdx + 1}/${minutes.length})`,
            title: `${minTitle}${suffix}`,
            blocks: pg
          });
        });
      });
    }

    // 8. SEÇÃO: ANEXOS, DOCUMENTOS E EVIDÊNCIAS (100% DOS ANEXOS — 1 SLIDE POR IMAGEM, 2 DOCS POR SLIDE)
    if (secPrefs.attachments && atts.length > 0) {
      const imgAtts = atts.filter(a => a.imageDataUrl);
      const docAtts = atts.filter(a => !a.imageDataUrl);

      imgAtts.forEach((a, idx) => {
        const metaInfo = [a.origin, a.mime ? a.mime.split("/").pop().toUpperCase() : "", fmtDateBr(a.date)].filter(Boolean).join(" · ");
        slides.push({
          kind: "attachment",
          sectionTag: `${t("pres.sec_attachments", "Anexos & Evidências")} (${idx + 1}/${imgAtts.length})`,
          title: a.name,
          blocks: [{
            heading: t("pres.att_summary_lbl", "Resumo e Contexto da Evidência"),
            meta: metaInfo,
            body: a.summary || t("pres.att_img_default", "Evidência visual vinculada a esta atividade."),
            bullets: a.url && !a.url.startsWith("data:") ? [a.url] : []
          }],
          imageDataUrl: a.imageDataUrl
        });
      });

      if (docAtts.length > 0) {
        const docBlocks = docAtts.map(a => {
          const metaInfo = [a.origin, a.mime ? a.mime.split("/").pop().toUpperCase() : "", fmtDateBr(a.date)].filter(Boolean).join(" · ");
          return {
            heading: a.name,
            meta: metaInfo,
            body: a.summary || (a.url ? `${t("pres.ref_link", "Referência externa")}: ${a.url}` : t("pres.att_doc_default", "Documento anexado à atividade para consulta.")),
            bullets: a.url && a.summary && !a.url.startsWith("data:") ? [a.url] : []
          };
        });
        const docPages = paginateBlocks(docBlocks, 14, 92);
        docPages.forEach((pg, pi) => {
          const suffix = docPages.length > 1 ? ` (${pi + 1}/${docPages.length})` : "";
          slides.push({
            kind: "attachment",
            sectionTag: t("pres.sec_attachments", "Anexos & Evidências"),
            title: `${t("pres.title_attachments", "Documentos, Comprovantes & Links")} (${docAtts.length})${suffix}`,
            blocks: pg
          });
        });
      }
    }

    // 9. SEÇÃO: FINANCEIRO (APENAS SE MARCADO PELO USUÁRIO)
    const finAmt = Number(card.actualAmount || card.amount || card.cost || card.extraCost || 0);
    if (secPrefs.financial && (finAmt > 0 || Number(card.amount) > 0 || Number(card.toll) > 0 || tickets.length > 0)) {
      const fRows = [];
      if (Number(card.amount) > 0) fRows.push([t("pres.fin_planned", "Valor Planejado"), fmtMoney(card.amount)]);
      if (Number(card.actualAmount) > 0) fRows.push([t("pres.fin_actual", "Valor Realizado"), fmtMoney(card.actualAmount)]);
      if (Number(card.extraCost) > 0) fRows.push([t("pres.fin_extra", "Custos Extras"), fmtMoney(card.extraCost)]);
      if (Number(card.toll) > 0) fRows.push([t("pres.fin_toll", "Pedágios"), fmtMoney(card.toll)]);
      tickets.forEach(tk => {
        const qty = Number(tk.qty || 1);
        const unit = Number(tk.unitPrice || 0);
        if (tk.label || unit > 0) {
          fRows.push([`${tk.label || "Item"} (${qty}×)`, fmtMoney(qty * unit)]);
        }
      });
      if (!fRows.length) fRows.push([t("pres.fin_total", "Total"), fmtMoney(finAmt)]);

      const finPages = chunkArray(fRows, 9);
      finPages.forEach((pg, pi) => {
        const suffix = finPages.length > 1 ? ` (${pi + 1}/${finPages.length})` : "";
        slides.push({
          kind: "table",
          sectionTag: t("pres.sec_financial", "Financeiro"),
          title: `${t("pres.title_financial", "Detalhamento Financeiro")}${suffix}`,
          table: {
            headers: [t("pres.col_item", "Rubrica / Item"), t("pres.col_value", "Valor")],
            rows: pg
          }
        });
      });
    }

    // 10. SLIDE FINAL — PENDÊNCIAS CRÍTICAS & PRÓXIMOS PASSOS
    if (secPrefs.nextSteps) {
      const pendingChk = checklist
        .filter(c => !c.done)
        .sort((a, b) => String(a.dueDate || "9999-99-99").localeCompare(String(b.dueDate || "9999-99-99")))
        .map(c => c.dueDate ? `${c.text} (${t("pres.col_due", "Prazo")}: ${fmtDateBr(c.dueDate)})` : c.text);
      const nextList = pendingChk.length
        ? pendingChk
        : ((ai?.nextSteps && ai.nextSteps.length)
            ? ai.nextSteps
            : [t("pres.all_done_msg", "Todas as entregas registradas neste cartão encontram-se consolidadas.")]);

      const nextPages = chunkArray(nextList, 8);
      nextPages.forEach((pg, pi) => {
        const suffix = nextPages.length > 1 ? ` (${pi + 1}/${nextPages.length})` : "";
        slides.push({
          kind: "closing",
          sectionTag: t("pres.sec_closing", "Encerramento"),
          title: `${t("pres.title_closing", "Pendências Críticas & Próximos Passos")}${suffix}`,
          lead: t("pres.closing_lead", "Prioridades e encaminhamentos mapeados a partir da execução atual:"),
          bullets: pg
        });
      });
    }

    return slides;
  }

  /* ---------- PREVIEW HTML (MESMO SlideModel[]) ---------- */
  function renderSlideHtml(sl, idx, total, footerLeft) {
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
        <div class="cp-footer"><span>${esc(footerLeft)}</span><span>${esc(numStr)}</span></div>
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
            ${b.meta ? `<div class="cp-block-meta">${esc(b.meta)}</div>` : ""}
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
      <div class="cp-footer"><span>${esc(footerLeft)}</span><span>${esc(numStr)}</span></div>
    </div>`;
  }

  function getFooterLeft() {
    const p = String(currentContext?.state?.title || "My Plan").trim();
    const c = String(currentContext?.card?.name || "").trim();
    return c ? `${p}  •  ${c}` : p;
  }

  function renderPreview() {
    currentSlides = buildSlidesFromData();
    if (activeSlideIdx >= currentSlides.length) activeSlideIdx = Math.max(0, currentSlides.length - 1);
    const stage = $("#cardPresStage");
    const thumbs = $("#cardPresThumbs");
    const counter = $("#cardPresCounter");
    const footerLeft = getFooterLeft();

    if (counter) counter.textContent = currentSlides.length ? `Slide ${activeSlideIdx + 1} / ${currentSlides.length}` : "0 / 0";
    if (stage) {
      stage.innerHTML = currentSlides.length
        ? renderSlideHtml(currentSlides[activeSlideIdx], activeSlideIdx, currentSlides.length, footerLeft)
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

  /* ---------- MOTOR PDF 16:9 NATIVO (SINGLE SOURCE OF TRUTH — ZERO DESCONFIGURAÇÃO) ---------- */
  function loadImageObj(src) {
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function wrapCanvasLines(ctx, text, maxW) {
    const out = [];
    const paras = String(text || "").split(/\r?\n/);
    paras.forEach(p => {
      const words = p.trim().split(/\s+/).filter(Boolean);
      if (!words.length) return;
      let line = words[0];
      for (let i = 1; i < words.length; i++) {
        const test = line + " " + words[i];
        if (ctx.measureText(test).width > maxW) {
          out.push(line);
          line = words[i];
        } else {
          line = test;
        }
      }
      out.push(line);
    });
    return out;
  }

  async function renderSlideToCanvas16x9(sl, idx, total, footerLeft) {
    const W = 1920;
    const H = 1080;
    const cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext("2d");

    // Fundo branco puro #FFFFFF
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, W, H);

    const padX = 110;
    const contentW = W - padX * 2;
    const footerY = H - 64;
    const maxBodyY = footerY - 36;
    const fontFamily = "Arial, Helvetica, sans-serif";

    // Rodapé padrão em TODOS os slides
    const drawFooter = () => {
      ctx.fillStyle = "#E5E7EB";
      ctx.fillRect(padX, footerY - 22, contentW, 2);
      ctx.font = `400 20px ${fontFamily}`;
      ctx.fillStyle = "#6B7280";
      ctx.textAlign = "left";
      ctx.fillText(footerLeft.slice(0, 95), padX, footerY + 12);
      ctx.textAlign = "right";
      ctx.fillText(`Slide ${idx + 1} / ${total}`, W - padX, footerY + 12);
      ctx.textAlign = "left";
    };

    if (sl.kind === "cover") {
      ctx.fillStyle = "#111827";
      ctx.fillRect(padX, 110, 210, 8);

      let y = 165;
      if (sl.kicker) {
        ctx.font = `700 22px ${fontFamily}`;
        ctx.fillStyle = "#6B7280";
        ctx.fillText(String(sl.kicker).toUpperCase(), padX, y);
        y += 85;
      } else {
        y += 45;
      }

      ctx.font = `700 66px ${fontFamily}`;
      ctx.fillStyle = "#000000";
      const titleLines = wrapCanvasLines(ctx, sl.title || "Apresentação", contentW).slice(0, 3);
      titleLines.forEach(ln => {
        ctx.fillText(ln, padX, y);
        y += 80;
      });

      y += 24;
      ctx.fillStyle = "#E5E7EB";
      ctx.fillRect(padX, y, contentW, 2);
      y += 56;

      const subLines = [sl.subtitle, ...(sl.metaLines || [])].filter(Boolean);
      subLines.forEach((ln, i) => {
        if (y > maxBodyY) return;
        ctx.font = i === 0 ? `700 32px ${fontFamily}` : `400 26px ${fontFamily}`;
        ctx.fillStyle = i === 0 ? "#111827" : "#4B5563";
        wrapCanvasLines(ctx, ln, contentW).forEach(wln => {
          if (y <= maxBodyY) {
            ctx.fillText(wln, padX, y);
            y += i === 0 ? 46 : 40;
          }
        });
      });

      drawFooter();
      return cv;
    }

    // Cabeçalho padrão dos slides de conteúdo
    let y = 84;
    if (sl.sectionTag) {
      ctx.font = `700 19px ${fontFamily}`;
      ctx.fillStyle = "#6B7280";
      ctx.fillText(String(sl.sectionTag).toUpperCase(), padX, y);
      y += 46;
    }
    ctx.font = `700 44px ${fontFamily}`;
    ctx.fillStyle = "#000000";
    const headLines = wrapCanvasLines(ctx, sl.title || `Slide ${idx + 1}`, contentW).slice(0, 2);
    headLines.forEach(ln => {
      ctx.fillText(ln, padX, y);
      y += 52;
    });
    ctx.fillStyle = "#E5E7EB";
    ctx.fillRect(padX, y - 14, contentW, 2);
    y += 26;

    // Cards KPI
    if (Array.isArray(sl.kpis) && sl.kpis.length) {
      const kpis = sl.kpis.slice(0, 4);
      const gap = 28;
      const cardW = (contentW - gap * (kpis.length - 1)) / kpis.length;
      const cardH = 152;
      kpis.forEach((kp, ki) => {
        const kx = padX + ki * (cardW + gap);
        ctx.fillStyle = "#F9FAFB";
        ctx.fillRect(kx, y, cardW, cardH);
        ctx.strokeStyle = "#E5E7EB";
        ctx.lineWidth = 2;
        ctx.strokeRect(kx, y, cardW, cardH);

        ctx.font = `700 18px ${fontFamily}`;
        ctx.fillStyle = "#6B7280";
        ctx.fillText(String(kp.label || "").toUpperCase().slice(0, 26), kx + 22, y + 38);

        ctx.font = `700 46px ${fontFamily}`;
        ctx.fillStyle = "#000000";
        ctx.fillText(String(kp.value ?? "—"), kx + 22, y + 96);

        if (kp.sub) {
          ctx.font = `400 19px ${fontFamily}`;
          ctx.fillStyle = "#4B5563";
          ctx.fillText(String(kp.sub).slice(0, 32), kx + 22, y + 130);
        }
      });
      y += cardH + 38;
    }

    // Tabela limpa
    if (sl.table && Array.isArray(sl.table.headers) && sl.table.headers.length) {
      const headers = sl.table.headers;
      const rows = Array.isArray(sl.table.rows) ? sl.table.rows : [];
      const nCols = headers.length;
      // Proporções inteligentes para tabelas de 2 ou 3 colunas
      let colWidths = headers.map(() => contentW / nCols);
      if (nCols === 2) colWidths = [contentW * 0.32, contentW * 0.68];
      else if (nCols === 3) colWidths = [contentW * 0.19, contentW * 0.63, contentW * 0.18];

      const drawRow = (cells, isHead, alt) => {
        ctx.font = isHead ? `700 22px ${fontFamily}` : `400 21px ${fontFamily}`;
        const wrapped = cells.map((c, ci) => wrapCanvasLines(ctx, String(c ?? ""), colWidths[ci] - 28).slice(0, 3));
        const maxLines = Math.max(1, ...wrapped.map(w => w.length));
        const rowH = Math.max(isHead ? 54 : 48, maxLines * 29 + 20);
        if (y + rowH > maxBodyY) return false;

        let cx = padX;
        for (let ci = 0; ci < nCols; ci++) {
          ctx.fillStyle = isHead ? "#F3F4F6" : (alt ? "#F9FAFB" : "#FFFFFF");
          ctx.fillRect(cx, y, colWidths[ci], rowH);
          ctx.strokeStyle = "#E5E7EB";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(cx, y, colWidths[ci], rowH);

          ctx.fillStyle = isHead ? "#111827" : "#1F2937";
          let ty = y + 32;
          wrapped[ci].forEach(ln => {
            ctx.fillText(ln, cx + 14, ty);
            ty += 28;
          });
          cx += colWidths[ci];
        }
        y += rowH;
        return true;
      };

      drawRow(headers, true, false);
      rows.forEach((r, ri) => {
        const arr = Array.isArray(r) ? r : [String(r ?? "")];
        const padded = headers.map((_, ci) => arr[ci] ?? "");
        drawRow(padded, false, ri % 2 === 1);
      });

      drawFooter();
      return cv;
    }

    // Conteúdo de texto / blocos / bullets + imagem opcional com aspect-ratio preservado (contain)
    const hasImg = Boolean(sl.imageDataUrl);
    const textMaxW = hasImg ? Math.floor(contentW * 0.56) : contentW;

    if (sl.lead && y < maxBodyY) {
      ctx.font = `400 26px ${fontFamily}`;
      ctx.fillStyle = "#111827";
      wrapCanvasLines(ctx, sl.lead, textMaxW).forEach(ln => {
        if (y <= maxBodyY) {
          ctx.fillText(ln, padX, y);
          y += 38;
        }
      });
      y += 14;
    }

    if (Array.isArray(sl.blocks) && sl.blocks.length) {
      sl.blocks.forEach(bl => {
        if (y > maxBodyY) return;
        if (bl.heading) {
          ctx.font = `700 25px ${fontFamily}`;
          ctx.fillStyle = "#000000";
          wrapCanvasLines(ctx, bl.heading, textMaxW).forEach(ln => {
            if (y <= maxBodyY) { ctx.fillText(ln, padX, y); y += 34; }
          });
        }
        if (bl.meta && y <= maxBodyY) {
          ctx.font = `700 19px ${fontFamily}`;
          ctx.fillStyle = "#6B7280";
          wrapCanvasLines(ctx, bl.meta, textMaxW).forEach(ln => {
            if (y <= maxBodyY) { ctx.fillText(ln, padX, y); y += 28; }
          });
        }
        if (bl.body && y <= maxBodyY) {
          ctx.font = `400 22px ${fontFamily}`;
          ctx.fillStyle = "#1F2937";
          wrapCanvasLines(ctx, bl.body, textMaxW).forEach(ln => {
            if (y <= maxBodyY) { ctx.fillText(ln, padX, y); y += 31; }
          });
        }
        if (Array.isArray(bl.bullets)) {
          ctx.font = `400 22px ${fontFamily}`;
          ctx.fillStyle = "#111827";
          bl.bullets.forEach(b => {
            if (y > maxBodyY) return;
            const wLines = wrapCanvasLines(ctx, b, textMaxW - 32);
            wLines.forEach((ln, li) => {
              if (y <= maxBodyY) {
                ctx.fillText(li === 0 ? `•  ${ln}` : `   ${ln}`, padX + 8, y);
                y += 31;
              }
            });
          });
        }
        y += 16;
      });
    } else if (Array.isArray(sl.bullets) && sl.bullets.length) {
      ctx.font = `400 24px ${fontFamily}`;
      ctx.fillStyle = "#111827";
      sl.bullets.forEach(b => {
        if (y > maxBodyY) return;
        const wLines = wrapCanvasLines(ctx, b, textMaxW - 36);
        wLines.forEach((ln, li) => {
          if (y <= maxBodyY) {
            ctx.fillText(li === 0 ? `•  ${ln}` : `   ${ln}`, padX + 8, y);
            y += 35;
          }
        });
        y += 8;
      });
    }

    if (hasImg) {
      const imgObj = await loadImageObj(sl.imageDataUrl);
      if (imgObj && imgObj.width > 0 && imgObj.height > 0) {
        const boxX = padX + textMaxW + 48;
        const boxY = 200;
        const boxW = contentW - textMaxW - 48;
        const boxH = maxBodyY - boxY;
        const scale = Math.min(boxW / imgObj.width, boxH / imgObj.height);
        const dw = imgObj.width * scale;
        const dh = imgObj.height * scale;
        const dx = boxX + (boxW - dw) / 2;
        const dy = boxY + (boxH - dh) / 2;
        ctx.drawImage(imgObj, dx, dy, dw, dh);
        ctx.strokeStyle = "#E5E7EB";
        ctx.lineWidth = 2;
        ctx.strokeRect(dx, dy, dw, dh);
      }
    }

    drawFooter();
    return cv;
  }

  function dataUrlToBytes(dataUrl) {
    const b64 = String(dataUrl).split(",")[1] || "";
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }

  // Constrói PDF 1.4 binário real em formato 16:9 Widescreen (960pt x 540pt = 13.333in x 7.5in)
  function buildWidescreenPdfBlob(canvases) {
    const pageW = 960; // 13.333 in * 72 pt/in
    const pageH = 540; // 7.5 in * 72 pt/in
    const enc = new TextEncoder();
    const chunks = [];
    let offset = 0;
    const offsets = [0];

    const pushBytes = (u8) => { chunks.push(u8); offset += u8.length; };
    const pushStr = (s) => pushBytes(enc.encode(s));

    pushStr("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");

    const n = canvases.length;
    const pagesObjId = 2;
    const firstPageObjId = 3;
    const pageIds = [];
    for (let i = 0; i < n; i++) pageIds.push(firstPageObjId + i * 3);

    offsets[1] = offset;
    pushStr(`1 0 obj\n<< /Type /Catalog /Pages ${pagesObjId} 0 R >>\nendobj\n`);

    offsets[2] = offset;
    pushStr(`2 0 obj\n<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(" ")}] /Count ${n} >>\nendobj\n`);

    for (let i = 0; i < n; i++) {
      const cv = canvases[i];
      const jpegBytes = dataUrlToBytes(cv.toDataURL("image/jpeg", 0.92));
      const pId = firstPageObjId + i * 3;
      const cId = pId + 1;
      const imId = pId + 2;

      offsets[pId] = offset;
      pushStr(
        `${pId} 0 obj\n<< /Type /Page /Parent ${pagesObjId} 0 R /MediaBox [0 0 ${pageW} ${pageH}] ` +
        `/Resources << /XObject << /Im0 ${imId} 0 R >> >> /Contents ${cId} 0 R >>\nendobj\n`
      );

      const contentStream = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
      offsets[cId] = offset;
      pushStr(`${cId} 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

      offsets[imId] = offset;
      pushStr(
        `${imId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${cv.width} /Height ${cv.height} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
      );
      pushBytes(jpegBytes);
      pushStr("\nendstream\nendobj\n");
    }

    const xrefOffset = offset;
    const totalObjs = 2 + n * 3 + 1;
    pushStr(`xref\n0 ${totalObjs}\n0000000000 65535 f \n`);
    for (let id = 1; id < totalObjs; id++) {
      pushStr(`${String(offsets[id] || 0).padStart(10, "0")} 00000 n \n`);
    }
    pushStr(`trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);
    return new Blob(chunks, { type: "application/pdf" });
  }

  /* ---------- BARRA DE PROGRESSO & AÇÕES ---------- */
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

    setProgress(15, t("pres.step_collect", "Hidratando 100% do cartão, checklist, ações, atas e anexos..."), true);

    let fakePct = 15;
    const progTimer = setInterval(() => {
      if (fakePct < 82) {
        fakePct += fakePct < 45 ? 9 : 4;
        setProgress(fakePct, t("pres.generating_ai", "Analisando atas e anexos com IA Gemini..."), true);
      }
    }, 350);

    try {
      const normalizedCard = {
        ...currentContext.card,
        checklist: currentContext.checklist,
        actionsLog: currentContext.actionsLog,
        assignees: currentContext.assignees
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
      setProgress(92, t("pres.step_render", "Paginando todos os slides 16:9..."), true);
      if (res.ok && data.ok) {
        currentAiResult = data;
      }
      renderPreview();
      if (statusEl) {
        statusEl.hidden = false;
        const msg = data?.usedAi
          ? t("pres.ai_ready", "Apresentação completa estruturada com IA Gemini.")
          : t("pres.std_ready", "Apresentação executiva completa estruturada.");
        statusEl.innerHTML = `${ico("checkCircle", 14)} ${esc(msg)} <strong>(${currentSlides.length} slides)</strong>`;
      }
      setProgress(100, t("pres.step_done", "Apresentação pronta para download!"), true);
      setTimeout(() => setProgress(100, "", false), 1400);
    } catch {
      clearInterval(progTimer);
      renderPreview();
      setProgress(100, t("pres.std_ready", "Apresentação executiva completa estruturada."), true);
      if (statusEl) {
        statusEl.hidden = false;
        statusEl.innerHTML = `${ico("info", 14)} ${esc(t("pres.std_ready", "Apresentação executiva completa estruturada."))} <strong>(${currentSlides.length} slides)</strong>`;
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
    setProgress(35, t("pres.step_pptx", "Gerando PowerPoint (.pptx) 100% editável..."), true);
    try {
      const footerLeft = getFooterLeft();
      const title = String(currentContext?.card?.name || "Apresentacao").trim();
      const res = await fetch("/api/export/card-deck-pptx", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          fileName: `Apresentacao_${title}`,
          projectTitle: currentContext?.state?.title || "My Plan",
          footerLeft,
          footerBrand: footerLeft,
          slides: currentSlides
        })
      });
      if (!res.ok) throw new Error("Falha ao gerar PPTX");
      setProgress(85, t("pres.step_downloading", "Baixando apresentação..."), true);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Apresentacao_${title.replace(/[\\/:*?"<>|\s\u0000-\u001f]+/g, "_").slice(0, 60)}.pptx`;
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

  async function downloadPdf16x9() {
    if (!currentSlides.length) return;
    const btn = $("#btnCardPresPdf");
    if (btn) btn.disabled = true;
    const footerLeft = getFooterLeft();
    const title = String(currentContext?.card?.name || "Apresentacao").trim();
    try {
      const canvases = [];
      for (let i = 0; i < currentSlides.length; i++) {
        const pct = Math.round(((i + 1) / currentSlides.length) * 88);
        setProgress(pct, `${t("pres.step_pdf_slide", "Renderizando slide")} ${i + 1} / ${currentSlides.length} (16:9)...`, true);
        await new Promise(r => setTimeout(r, 8));
        const cv = await renderSlideToCanvas16x9(currentSlides[i], i, currentSlides.length, footerLeft);
        canvases.push(cv);
      }
      setProgress(95, t("pres.step_pdf_pack", "Empacotando PDF 16:9 em alta resolução..."), true);
      const pdfBlob = buildWidescreenPdfBlob(canvases);
      const url = URL.createObjectURL(pdfBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Apresentacao_${title.replace(/[\\/:*?"<>|\s\u0000-\u001f]+/g, "_").slice(0, 60)}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      setProgress(100, t("pres.pdf_downloaded", "PDF (Formato Slides 16:9) baixado!"), true);
      window.MyPlanUtils?.toast?.(t("pres.pdf_downloaded", "PDF (Formato Slides 16:9) baixado!"));
      setTimeout(() => setProgress(100, "", false), 1600);
    } catch (err) {
      setProgress(0, "", false);
      window.MyPlanUtils?.toast?.(err.message || "Erro ao gerar PDF 16:9.");
    } finally {
      if (btn) btn.disabled = false;
    }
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

    currentContext = hydrateCardContext({ card, state, mode, tripId });
    currentAiResult = null;
    activeSlideIdx = 0;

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
    openForCard,
    _buildSlidesForTest: (ctx) => {
      currentContext = hydrateCardContext(ctx);
      currentAiResult = null;
      return buildSlidesFromData();
    }
  };
})();
