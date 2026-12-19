/* ==========================================================================
   Ziza — Motor Profissional de Apresentação de Slides por Cartão (v82)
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
    const docOrigin = t("docs.nativeBadge", "Documento Ziza");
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
  function buildStandardSlides() {
    if (!currentContext) return [];
    const { card, state, mode, minutes, checklist, actionsLog, assignees } = currentContext;
    const ai = currentAiResult?.synthesis || null;
    const atts = Array.isArray(currentAiResult?.attachments) ? currentAiResult.attachments : (currentContext.attachments || []);
    const projectTitle = String(state?.title || "Ziza").trim();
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

  /* ---------- v176: OPÇÕES DA APRESENTAÇÃO (detalhe, instruções, modelo visual, fonte, cores, o que aparece) ---------- */
  const DESIGN_KEY = "ziza-pres-design-v1";
  const SHOW_ALL = { cover: true, agenda: true, numbers: true, footer: true, rules: true, accentBar: true, kicker: true };
  const PRESETS = {
    minimal:   { bg: "#FFFFFF", text: "#000000", accent: "#000000", font: "Arial", titleAccent: false, show: { cover: true, agenda: true, numbers: false, footer: false, rules: false, accentBar: false, kicker: false } },
    executive: { bg: "#FFFFFF", text: "#111827", accent: "#111827", font: "Arial", titleAccent: false, show: { ...SHOW_ALL } },
    corporate: { bg: "#FFFFFF", text: "#0F172A", accent: "#1D4ED8", font: "Calibri", titleAccent: true, show: { ...SHOW_ALL } },
    dark:      { bg: "#0F172A", text: "#F1F5F9", accent: "#38BDF8", font: "Arial", titleAccent: false, show: { ...SHOW_ALL } },
    elegant:   { bg: "#FBF7EF", text: "#1C1917", accent: "#9A3412", font: "Georgia", titleAccent: false, show: { ...SHOW_ALL, kicker: false } },
    vibrant:   { bg: "#FFFFFF", text: "#1E1B4B", accent: "#7C3AED", font: "Trebuchet MS", titleAccent: true, show: { ...SHOW_ALL } },
    nature:    { bg: "#F6FAF5", text: "#14281D", accent: "#15803D", font: "Verdana", titleAccent: true, show: { ...SHOW_ALL } }
  };
  const PRESET_LABEL = {
    minimal: ["presd.p_minimal", "Minimalista"], executive: ["presd.p_executive", "Executivo"], corporate: ["presd.p_corporate", "Corporativo"],
    dark: ["presd.p_dark", "Moderno escuro"], elegant: ["presd.p_elegant", "Elegante"], vibrant: ["presd.p_vibrant", "Vibrante"], nature: ["presd.p_nature", "Natureza"]
  };
  const DETAILS = [
    ["standard", "presd.d_standard", "Completo do cartão", "presd.d_standard_h", "Todas as seções com os dados do cartão"],
    ["detailed", "presd.d_detailed", "Detalhado", "presd.d_detailed_h", "8 a 14 slides, tópicos e subtópicos"],
    ["medium", "presd.d_medium", "Intermediário", "presd.d_medium_h", "6 a 9 slides, tópicos objetivos"],
    ["short", "presd.d_short", "Resumido", "presd.d_short_h", "4 a 6 slides, poucos tópicos"],
    ["topics", "presd.d_topics", "Só tópicos", "presd.d_topics_h", "3 a 6 slides, frases curtíssimas"]
  ];
  const FONTS = ["Arial", "Calibri", "Georgia", "Times New Roman", "Trebuchet MS", "Verdana"];
  const FONT_STACK = { Arial: "Arial, Helvetica, sans-serif", Calibri: "Calibri, Carlito, Arial, sans-serif", Georgia: "Georgia, 'Times New Roman', serif", "Times New Roman": "'Times New Roman', Times, serif", "Trebuchet MS": "'Trebuchet MS', Tahoma, sans-serif", Verdana: "Verdana, Geneva, sans-serif" };
  const ACCENTS = ["#000000", "#111827", "#1D4ED8", "#0EA5E9", "#0F766E", "#15803D", "#CA8A04", "#EA580C", "#DC2626", "#DB2777", "#7C3AED"];
  const BGS = ["#FFFFFF", "#F8FAFC", "#FBF7EF", "#F6FAF5", "#F5F3FF", "#0F172A", "#111111"];
  const SHOW_KEYS = [
    ["cover", "presd.s_cover", "Capa"], ["agenda", "presd.s_agenda", "Roteiro (sumário)"], ["numbers", "presd.s_numbers", "Numeração dos slides"],
    ["footer", "presd.s_footer", "Rodapé com o nome do projeto"], ["rules", "presd.s_rules", "Linhas divisórias"], ["accentBar", "presd.s_bar", "Faixa de destaque"], ["kicker", "presd.s_kicker", "Etiqueta da seção"]
  ];
  const defaultDesign = () => ({ preset: "executive", detail: "standard", ...JSON.parse(JSON.stringify(PRESETS.executive)), titleScale: 1, bodyScale: 1 });
  let design = (() => {
    try {
      const d = JSON.parse(localStorage.getItem(DESIGN_KEY) || "null");
      if (d && typeof d === "object") return { ...defaultDesign(), ...d, show: { ...SHOW_ALL, ...(d.show || {}) } };
    } catch {}
    return defaultDesign();
  })();
  let instructions = "";
  let deckStale = false;
  const designNow = () => design;
  const saveDesign = () => { try { localStorage.setItem(DESIGN_KEY, JSON.stringify(design)); } catch {} };
  const instrKey = () => `ziza-pres-instr:${currentContext?.card?.id || ""}`;
  const deckMode = () => design.detail !== "standard" || Boolean(instructions.trim());

  /* mistura duas cores hex (p = quanto da segunda) */
  function mix(a, b, p) {
    const h = x => { const m = String(x).replace("#", ""); return [0, 2, 4].map(i => parseInt(m.slice(i, i + 2), 16) || 0); };
    const [A, B] = [h(a), h(b)];
    return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * p).toString(16).padStart(2, "0")).join("").toUpperCase();
  }
  function themeOf() {
    const design = (typeof viewingSaved !== "undefined" && viewingSaved?.design) ? { ...defaultDesign(), ...viewingSaved.design } : designNow();
    const bg = design.bg || "#FFFFFF", text = design.text || "#111827", accent = design.accent || text;
    return {
      bg, text, accent,
      title: design.titleAccent ? accent : text,
      body: mix(text, bg, 0.12), muted: mix(text, bg, 0.45), muted2: mix(text, bg, 0.3),
      line: mix(text, bg, 0.85), panel: mix(text, bg, 0.96), head: mix(text, bg, 0.92),
      font: FONTS.includes(design.font) ? design.font : "Arial",
      stack: FONT_STACK[design.font] || FONT_STACK.Arial,
      tScale: Number(design.titleScale) || 1, bScale: Number(design.bodyScale) || 1,
      show: { ...SHOW_ALL, ...(design.show || {}) }
    };
  }
  function themePayload() {
    const th = themeOf();
    const x = v => v.replace("#", "");
    return { bg: x(th.bg), title: x(th.title), text: x(th.text), body: x(th.body), muted: x(th.muted), muted2: x(th.muted2), line: x(th.line), panel: x(th.panel), head: x(th.head), accent: x(th.accent),
      font: th.font, titleScale: th.tScale, bodyScale: th.bScale, bullet: "•", subBullet: "–",
      show: { footer: th.show.footer, numbers: th.show.numbers, rules: th.show.rules, accentBar: th.show.accentBar, kicker: th.show.kicker } };
  }

  /* slides montados pela IA: divide os que ficariam cheios demais */
  function paginateDeckSlide(sl) {
    const out = [];
    let cur = [], w = 0;
    const MAX = 9;
    (sl.items || []).forEach(it => {
      const iw = 1 + (Array.isArray(it.sub) ? it.sub.length * 0.8 : 0) + (String(it.text || "").length > 120 ? 0.6 : 0);
      if (cur.length && w + iw > MAX) { out.push(cur); cur = []; w = 0; }
      cur.push(it); w += iw;
    });
    if (cur.length) out.push(cur);
    return out.map((items, i) => ({ kind: "content", title: out.length > 1 ? `${sl.title} (${i + 1}/${out.length})` : sl.title, items }));
  }
  function buildSlidesFromData() {
    const std = buildStandardSlides();
    const th = themeOf();
    const deck = currentAiResult?.deck;
    const cover = std.find(s => s.kind === "cover");
    let body = (deckMode() && deck?.slides?.length) ? deck.slides.flatMap(paginateDeckSlide) : std.filter(s => s.kind !== "cover");
    const slides = [];
    if (th.show.cover && cover) slides.push(cover);
    if (th.show.agenda && body.length > 1) {
      const seen = new Set();
      const titles = body.map(s => String(s.title || "").replace(/\s*\(\d+\/\d+\)$/, "")).filter(x => x && !seen.has(x) && seen.add(x));
      const PER = 10, parts = Math.ceil(titles.length / PER);
      for (let i = 0; i < parts; i++) {
        slides.push({ kind: "agenda", start: i * PER, title: t("presd.agenda_title", "Roteiro") + (parts > 1 ? ` (${i + 1}/${parts})` : ""), bullets: titles.slice(i * PER, (i + 1) * PER) });
      }
    }
    return slides.concat(body);
  }

  function ensureDesignStyle() {
    if (document.getElementById("cpdStyle")) return;
    const st = document.createElement("style");
    st.id = "cpdStyle";
    st.textContent = `
#cardPresStage.cpd-on, #cardPresStage.cpd-on .cp-slide { background: var(--cpd-bg) !important; color: var(--cpd-text) !important; font-family: var(--cpd-font) !important; }
.cpd-on .cp-cover-title { color: var(--cpd-title) !important; font-size: calc(clamp(1.3rem, 2.5vw, 2rem) * var(--cpd-ts)) !important; }
.cpd-on .cp-head h2 { color: var(--cpd-title) !important; font-size: calc(clamp(1.05rem, 1.8vw, 1.38rem) * var(--cpd-ts)) !important; }
.cpd-on .cp-kicker, .cpd-on .cp-sec-tag, .cpd-on .cp-footer, .cpd-on .cp-kpi small, .cpd-on .cp-block-meta { color: var(--cpd-muted) !important; }
.cpd-on .cp-hr { background: var(--cpd-line) !important; }
.cpd-on .cp-footer { border-top-color: var(--cpd-line) !important; }
.cpd-on .cp-top-bar { background: var(--cpd-accent) !important; }
.cpd-on .cp-cover-sub, .cpd-on .cp-lead, .cpd-on .cp-bullets, .cpd-on .cp-block h4 { color: var(--cpd-text) !important; }
.cpd-on .cp-cover-line, .cpd-on .cp-block p, .cpd-on .cp-block ul, .cpd-on .cp-kpi span { color: var(--cpd-body) !important; }
.cpd-on .cp-lead, .cpd-on .cp-bullets { font-size: calc(.82rem * var(--cpd-bs)) !important; }
.cpd-on .cp-kpi { background: var(--cpd-panel) !important; border-color: var(--cpd-line) !important; }
.cpd-on .cp-kpi strong { color: var(--cpd-accent-t) !important; }
.cpd-on .cp-table th { background: var(--cpd-head) !important; }
.cpd-on .cp-table th, .cpd-on .cp-table td { border-color: var(--cpd-line) !important; color: var(--cpd-text) !important; }
.cpd-on .cp-table tbody tr:nth-child(even) { background: var(--cpd-panel) !important; }
.cpd-on .cp-bar-c { display: block; width: 46px; height: 3px; margin: 0 0 8px; }
.cp-bar-c { display: none; }
.cpd-no-bar .cp-top-bar, .cpd-no-bar .cp-bar-c { display: none !important; }
.cpd-no-rules .cp-hr { visibility: hidden; }
.cpd-no-rules .cp-footer { border-top: 0 !important; }
.cpd-no-footer .cp-footer span:first-child, .cpd-no-num .cp-footer span:last-child { visibility: hidden; }
.cpd-no-kicker .cp-kicker, .cpd-no-kicker .cp-sec-tag { display: none !important; }
.cp-items, .cp-agenda { margin: 0; padding: 0; list-style: none; }
.cp-items > li { position: relative; padding-left: 1.15em; margin: 0 0 .85em; font-size: calc(.86rem * var(--cpd-bs, 1)); line-height: 1.42; color: var(--cpd-text, #111827); }
.cp-items > li::before { content: "•"; position: absolute; left: .15em; color: var(--cpd-accent-t, #111827); font-weight: 700; }
.cp-items ul { list-style: none; margin: .35em 0 0; padding: 0 0 0 1.1em; }
.cp-items ul li { position: relative; padding-left: 1em; margin: 0 0 .25em; font-size: .88em; color: var(--cpd-body, #1f2937); }
.cp-items ul li::before { content: "–"; position: absolute; left: 0; color: var(--cpd-muted, #6b7280); }
.cp-agenda { counter-reset: cpa; }
.cp-agenda li { counter-increment: cpa; display: flex; gap: .7em; align-items: baseline; padding: 5px 0; font-size: calc(.9rem * var(--cpd-bs, 1)); color: var(--cpd-text, #111827); border-bottom: 1px solid var(--cpd-line, #e5e7eb); }
.cpd-no-rules .cp-agenda li { border-bottom: 0; }
.cp-agenda li::before { content: counter(cpa, decimal-leading-zero); font-weight: 800; color: var(--cpd-accent-t, #111827); min-width: 1.6em; }
.card-pres-shell { overflow-y: auto; }
.card-pres-shell > * { flex-shrink: 0; }
.card-pres-shell > .cp-workspace { flex: 1 0 auto; min-height: min(58vh, 480px); }
.cpd { border: 1px solid var(--border, #e2e8f0); border-radius: 12px; background: var(--bg-soft, rgba(148,163,184,.06)); min-width: 0; }
.cpd > summary { cursor: pointer; padding: 9px 12px; font-weight: 700; font-size: .86rem; display: flex; align-items: center; gap: 8px; list-style: none; }
.cpd > summary::-webkit-details-marker { display: none; }
.cpd > summary .cpd-chev { margin-left: auto; transition: transform .2s; }
.cpd[open] > summary .cpd-chev { transform: rotate(180deg); }
.cpd-body { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px 16px; padding: 0 12px 12px; min-width: 0; }
.cpd-sec { min-width: 0; display: flex; flex-direction: column; gap: 6px; }
.cpd-sec.full { grid-column: 1 / -1; }
.cpd-lbl { font-size: .72rem; font-weight: 700; text-transform: uppercase; letter-spacing: .05em; color: var(--muted, #64748b); }
.cpd textarea { width: 100%; min-height: 64px; box-sizing: border-box; resize: vertical; font: inherit; font-size: .85rem; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--border, #cbd5e1); background: var(--panel, #fff); color: var(--text); }
.cpd-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.cpd-chip { border: 1px solid var(--border, #e2e8f0); background: var(--panel, #fff); color: var(--text); border-radius: 999px; padding: 4px 10px; font: inherit; font-size: .74rem; cursor: pointer; }
.cpd-chip:hover { border-color: var(--accent, #4f46e5); }
.cpd-detail { display: grid; grid-template-columns: repeat(auto-fit, minmax(118px, 1fr)); gap: 6px; }
.cpd-opt { display: flex; flex-direction: column; gap: 2px; text-align: left; padding: 7px 9px; border-radius: 10px; border: 1.5px solid var(--border, #e2e8f0); background: var(--panel, #fff); color: var(--text); cursor: pointer; font: inherit; min-width: 0; }
.cpd-opt b { font-size: .8rem; }
.cpd-opt small { font-size: .68rem; color: var(--muted, #64748b); line-height: 1.25; }
.cpd-opt.on { border-color: var(--accent, #4f46e5); box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent, #4f46e5) 22%, transparent); }
.cpd-presets { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 8px; }
.cpd-pre { padding: 0; border-radius: 10px; border: 1.5px solid var(--border, #e2e8f0); background: transparent; cursor: pointer; overflow: hidden; font: inherit; color: var(--text); text-align: left; }
.cpd-pre.on { border-color: var(--accent, #4f46e5); box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent, #4f46e5) 22%, transparent); }
.cpd-mini { display: block; aspect-ratio: 16/9; padding: 7px 8px; box-sizing: border-box; }
.cpd-mini i { display: block; height: 3px; width: 26%; margin-bottom: 5px; }
.cpd-mini b { display: block; font-size: .62rem; line-height: 1.1; margin-bottom: 4px; }
.cpd-mini u { display: block; height: 2px; margin: 3px 0; opacity: .55; text-decoration: none; }
.cpd-pre > span:last-child { display: block; padding: 4px 7px; font-size: .72rem; font-weight: 600; background: var(--panel, #fff); }
.cpd-row { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; }
.cpd-row label { display: inline-flex; align-items: center; gap: 6px; font-size: .78rem; }
.cpd-row select { font: inherit; font-size: .8rem; padding: 4px 6px; border-radius: 8px; border: 1px solid var(--border, #cbd5e1); background: var(--panel, #fff); color: var(--text); max-width: 100%; }
.cpd-row input[type=color] { width: 34px; height: 26px; padding: 0; border: 1px solid var(--border, #cbd5e1); border-radius: 6px; background: none; cursor: pointer; }
.cpd-sw { display: flex; flex-wrap: wrap; gap: 5px; }
.cpd-sw button { width: 22px; height: 22px; border-radius: 50%; border: 2px solid var(--panel, #fff); box-shadow: 0 0 0 1px var(--border, #cbd5e1); cursor: pointer; padding: 0; }
.cpd-sw button.on { box-shadow: 0 0 0 2px var(--accent, #4f46e5); }
.cpd-shows { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 4px 12px; }
.cpd-shows label { display: inline-flex; gap: 6px; align-items: center; font-size: .78rem; }
.cpd-spin { display: inline-block; width: 14px; height: 14px; border: 2px solid currentColor; border-right-color: transparent; border-radius: 50%; animation: cpdSpin .7s linear infinite; vertical-align: -2px; }
@keyframes cpdSpin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .cpd-spin { animation-duration: 2s; } }
.cpd-busy { cursor: progress !important; opacity: .92; }
.cpd-note-busy { color: var(--accent, #4f46e5) !important; font-weight: 600; }
.cpd-count { font-size: .76rem; color: var(--text-muted, #64748b); margin: 6px 0 0; }
#cardPresSaved { min-width: 0; }
.cps { border: 1px solid var(--border, #e2e8f0); border-radius: 12px; background: var(--bg-soft, rgba(148,163,184,.06)); }
.cps > summary { cursor: pointer; padding: 9px 12px; font-weight: 700; font-size: .86rem; display: flex; align-items: center; gap: 8px; list-style: none; }
.cps > summary::-webkit-details-marker { display: none; }
.cps-list { list-style: none; margin: 0; padding: 0 10px 10px; display: grid; gap: 6px; }
.cps-list li { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border: 1px solid var(--border, #e2e8f0); border-radius: 10px; background: var(--surface, #fff); min-width: 0; }
.cps-list li.on { border-color: var(--accent, #4f46e5); }
.cps-txt { flex: 1; min-width: 0; display: grid; }
.cps-txt b { font-size: .84rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cps-txt small { font-size: .74rem; color: var(--text-muted, #64748b); }
.cps-del { color: var(--danger, #dc2626) !important; }
.cps-view { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 9px 12px; margin: 0 0 8px; border-radius: 10px; background: color-mix(in srgb, var(--accent, #4f46e5) 10%, transparent); font-size: .82rem; font-weight: 600; }
.cps-view span { flex: 1; min-width: 180px; }
#cardPresEditor { min-width: 0; }
.cp-thumb { user-select: none; -webkit-user-select: none; }
.cp-thumb-grip { display: inline-flex; color: var(--text-muted, #94a3b8); cursor: grab; touch-action: none; flex-shrink: 0; margin-left: -2px; }
.cp-thumb:hover .cp-thumb-grip { color: var(--text, #334155); }
.cp-dragging { opacity: .45; cursor: grabbing !important; }
.cp-drop-before { box-shadow: 0 -3px 0 0 var(--accent, #4f46e5); }
.cp-drop-after { box-shadow: 0 3px 0 0 var(--accent, #4f46e5); }
@media (max-width: 760px) { .cp-drop-before { box-shadow: -3px 0 0 0 var(--accent, #4f46e5); } .cp-drop-after { box-shadow: 3px 0 0 0 var(--accent, #4f46e5); } }
.cpe { border: 1px solid var(--accent, #4f46e5); border-radius: 12px; padding: 12px; display: grid; gap: 10px; background: var(--surface, #fff); min-width: 0; }
.cpe-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.cpe-head b { font-size: .92rem; }
.cpe-head span { flex: 1; min-width: 140px; font-size: .76rem; color: var(--text-muted, #64748b); }
.cpe-f { display: grid; gap: 4px; min-width: 0; }
.cpe-f > span { font-size: .76rem; font-weight: 700; color: var(--text-muted, #64748b); }
.cpe-title, .cpe-body { width: 100%; max-width: 100%; box-sizing: border-box; font: inherit; font-size: .9rem; padding: 8px 10px; border: 1px solid var(--border, #cbd5e1); border-radius: 8px; background: var(--input-bg, var(--surface, #fff)); color: var(--text, #0f172a); }
.cpe-body { resize: vertical; min-height: 150px; line-height: 1.5; }
.cpe-note { margin: 0; font-size: .76rem; color: var(--text-muted, #64748b); }
.cpe-tools { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.cpe-sp { flex: 1; }
.cpe-danger { color: var(--danger, #dc2626) !important; }
.cpe-btn.active { border-color: var(--accent, #4f46e5) !important; color: var(--accent, #4f46e5) !important; }
.cpd-go { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: flex-end; }
.cpd-note { font-size: .74rem; color: var(--muted, #64748b); margin-right: auto; }
.cpd-note.warn { color: #b45309; font-weight: 600; }
@media (max-width: 760px) { .cpd-body { grid-template-columns: minmax(0, 1fr); } }
`;
    document.head.appendChild(st);
  }
  function applyStageTheme() {
    const stage = $("#cardPresStage");
    if (!stage) return;
    const th = themeOf();
    const accentT = mix(th.accent, th.bg, 0) === mix(th.bg, th.bg, 0) ? th.text : th.accent;
    stage.classList.add("cpd-on");
    stage.style.setProperty("--cpd-bg", th.bg);
    stage.style.setProperty("--cpd-text", th.text);
    stage.style.setProperty("--cpd-title", th.title);
    stage.style.setProperty("--cpd-body", th.body);
    stage.style.setProperty("--cpd-muted", th.muted);
    stage.style.setProperty("--cpd-line", th.line);
    stage.style.setProperty("--cpd-panel", th.panel);
    stage.style.setProperty("--cpd-head", th.head);
    stage.style.setProperty("--cpd-accent", th.accent);
    stage.style.setProperty("--cpd-accent-t", accentT);
    stage.style.setProperty("--cpd-font", th.stack);
    stage.style.setProperty("--cpd-ts", String(th.tScale));
    stage.style.setProperty("--cpd-bs", String(th.bScale));
    stage.classList.toggle("cpd-no-bar", !th.show.accentBar);
    stage.classList.toggle("cpd-no-rules", !th.show.rules);
    stage.classList.toggle("cpd-no-footer", !th.show.footer);
    stage.classList.toggle("cpd-no-num", !th.show.numbers);
    stage.classList.toggle("cpd-no-kicker", !th.show.kicker);
  }

  function presetMini(k) {
    const p = PRESETS[k];
    const title = p.titleAccent ? p.accent : p.text;
    const line = mix(p.text, p.bg, 0.6);
    return `<span class="cpd-mini" style="background:${p.bg};font-family:${FONT_STACK[p.font]}">${p.show.accentBar ? `<i style="background:${p.accent}"></i>` : ""}<b style="color:${title}">${esc(t("presd.mini_title", "Título"))}</b><u style="background:${line};width:80%"></u><u style="background:${line};width:62%"></u><u style="background:${line};width:70%"></u></span>`;
  }
  function renderDesignPanel() {
    const host = $("#cardPresDesign");
    if (!host) return;
    const keepOpen = host.querySelector("details")?.open ?? true;
    const ch = (cond) => (cond ? " on" : "");
    host.innerHTML = `<details class="cpd"${keepOpen ? " open" : ""}>
      <summary>${ico("sparkles", 15)} ${esc(t("presd.panel", "Como você quer a apresentação"))}<span class="cpd-chev">${ico("chevronDown", 14)}</span></summary>
      <div class="cpd-body">
        <div class="cpd-sec full">
          <span class="cpd-lbl">${esc(t("presd.instr_lbl", "Descreva (ou dite no microfone) como quer a apresentação"))}</span>
          <textarea id="cardPresInstr" data-fd-label="${esc(t("presd.instr_lbl", "Descreva (ou dite no microfone) como quer a apresentação"))}" placeholder="${esc(t("presd.instr_ph", "Ex.: para a diretoria, foco nos riscos e nas decisões; comece pelo objetivo e termine com os próximos passos e prazos."))}">${esc(instructions)}</textarea>
          <div class="cpd-chips">${[
            ["presd.c_board", "Para a diretoria, linguagem executiva"],
            ["presd.c_risks", "Destacar riscos, pendências e decisões"],
            ["presd.c_timeline", "Organizar em ordem cronológica"],
            ["presd.c_next", "Terminar com próximos passos, responsáveis e prazos"],
            ["presd.c_team", "Para a equipe, com orientações práticas"]
          ].map(([k, f]) => `<button type="button" class="cpd-chip" data-cpd-chip="${esc(t(k, f))}">+ ${esc(t(k, f))}</button>`).join("")}</div>
        </div>
        <div class="cpd-sec full">
          <span class="cpd-lbl">${esc(t("presd.detail_lbl", "Nível de detalhe"))}</span>
          <div class="cpd-detail">${DETAILS.map(([v, k, f, hk, hf]) => `<button type="button" class="cpd-opt${ch(design.detail === v)}" data-cpd-detail="${v}"><b>${esc(t(k, f))}</b><small>${esc(t(hk, hf))}</small></button>`).join("")}</div>
          <p class="cpd-count">${esc(t("presd.count_note", "A quantidade de slides de cada nível é só uma sugestão: se você pedir nas instruções (ex.: um slide por participante), a IA faz todos os slides pedidos, em qualquer nível."))}</p>
        </div>
        <div class="cpd-sec full">
          <span class="cpd-lbl">${esc(t("presd.model_lbl", "Modelo visual"))}</span>
          <div class="cpd-presets">${Object.keys(PRESETS).map(k => `<button type="button" class="cpd-pre${ch(design.preset === k)}" data-cpd-preset="${k}">${presetMini(k)}<span>${esc(t(PRESET_LABEL[k][0], PRESET_LABEL[k][1]))}</span></button>`).join("")}</div>
        </div>
        <div class="cpd-sec">
          <span class="cpd-lbl">${esc(t("presd.type_lbl", "Fonte e tamanho"))}</span>
          <div class="cpd-row">
            <label>${esc(t("presd.font", "Fonte"))} <select data-cpd="font">${FONTS.map(f => `<option value="${esc(f)}"${design.font === f ? " selected" : ""} style="font-family:${FONT_STACK[f]}">${esc(f)}</option>`).join("")}</select></label>
            <label>${esc(t("presd.tsize", "Títulos"))} <select data-cpd="titleScale">${[[1, "presd.sz_normal", "Normal"], [1.18, "presd.sz_large", "Grandes"], [1.35, "presd.sz_xl", "Muito grandes"]].map(([v, k, f]) => `<option value="${v}"${Number(design.titleScale) === v ? " selected" : ""}>${esc(t(k, f))}</option>`).join("")}</select></label>
            <label>${esc(t("presd.bsize", "Texto"))} <select data-cpd="bodyScale">${[[0.9, "presd.sz_small", "Menor"], [1, "presd.sz_normal", "Normal"], [1.12, "presd.sz_large", "Grandes"]].map(([v, k, f]) => `<option value="${v}"${Number(design.bodyScale) === v ? " selected" : ""}>${esc(t(k, f))}</option>`).join("")}</select></label>
          </div>
        </div>
        <div class="cpd-sec">
          <span class="cpd-lbl">${esc(t("presd.color_lbl", "Cores e paleta"))}</span>
          <div class="cpd-row">
            <label>${esc(t("presd.bg", "Fundo"))} <input type="color" data-cpd="bg" value="${esc(design.bg)}"></label>
            <label>${esc(t("presd.text", "Texto"))} <input type="color" data-cpd="text" value="${esc(design.text)}"></label>
            <label>${esc(t("presd.accent", "Destaque"))} <input type="color" data-cpd="accent" value="${esc(design.accent)}"></label>
            <label><input type="checkbox" data-cpd="titleAccent"${design.titleAccent ? " checked" : ""}> ${esc(t("presd.title_accent", "Títulos na cor de destaque"))}</label>
          </div>
          <div class="cpd-row"><span class="muted small">${esc(t("presd.accent", "Destaque"))}</span><div class="cpd-sw">${ACCENTS.map(c => `<button type="button" class="${design.accent.toUpperCase() === c ? "on" : ""}" style="background:${c}" data-cpd-accent="${c}" aria-label="${c}"></button>`).join("")}</div></div>
          <div class="cpd-row"><span class="muted small">${esc(t("presd.bg", "Fundo"))}</span><div class="cpd-sw">${BGS.map(c => `<button type="button" class="${design.bg.toUpperCase() === c ? "on" : ""}" style="background:${c}" data-cpd-bg="${c}" aria-label="${c}"></button>`).join("")}</div></div>
        </div>
        <div class="cpd-sec full">
          <span class="cpd-lbl">${esc(t("presd.show_lbl", "O que aparece nos slides"))}</span>
          <div class="cpd-shows">${SHOW_KEYS.map(([k, tk, f]) => `<label><input type="checkbox" data-cpd-show="${k}"${design.show?.[k] !== false ? " checked" : ""}> ${esc(t(tk, f))}</label>`).join("")}</div>
        </div>
        <div class="cpd-sec full">
          <div class="cpd-go">
            <span class="cpd-note${deckStale ? " warn" : ""}" id="cardPresDesignNote">${esc(deckStale ? t("presd.stale", "Você mudou o detalhe ou as instruções: toque em Gerar para a IA refazer os slides.") : t("presd.live", "O visual muda na hora; o conteúdo pela IA é refeito ao tocar em Gerar."))}</span>
            <button type="button" class="btn ghost small" data-cpd-reset>${esc(t("presd.reset", "Voltar ao padrão"))}</button>
            <button type="button" class="btn primary small" data-cpd-go>${ico("sparkles", 14)} ${esc(t("presd.generate", "Gerar apresentação com IA"))}</button>
          </div>
        </div>
      </div>
    </details>`;
    bindDesignPanel(host);
  }
  function markStale() {
    deckStale = true;
    const n = $("#cardPresDesignNote");
    if (n) { n.classList.add("warn"); n.textContent = t("presd.stale", "Você mudou o detalhe ou as instruções: toque em Gerar para a IA refazer os slides."); }
  }
  function visualChanged() { saveDesign(); renderPreview(); }
  function bindDesignPanel(host) {
    const ta = host.querySelector("#cardPresInstr");
    if (ta) {
      ta.addEventListener("input", () => {
        instructions = ta.value;
        try { localStorage.setItem(instrKey(), instructions); } catch {}
        markStale();
      });
    }
    host.querySelectorAll("[data-cpd-chip]").forEach(b => b.onclick = () => {
      if (!ta) return;
      const add = b.dataset.cpdChip;
      ta.value = ta.value.trim() ? `${ta.value.replace(/\s+$/, "")}\n${add}` : add;
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    });
    host.querySelectorAll("[data-cpd-detail]").forEach(b => b.onclick = () => {
      design.detail = b.dataset.cpdDetail;
      host.querySelectorAll("[data-cpd-detail]").forEach(x => x.classList.toggle("on", x === b));
      saveDesign();
      if (deckMode() && !currentAiResult?.deck) markStale();
      else if (deckMode()) markStale();
      renderPreview();
    });
    host.querySelectorAll("[data-cpd-preset]").forEach(b => b.onclick = () => {
      const p = PRESETS[b.dataset.cpdPreset];
      if (!p) return;
      design = { ...design, ...JSON.parse(JSON.stringify(p)), preset: b.dataset.cpdPreset, show: { ...p.show } };
      saveDesign();
      renderDesignPanel();
      renderPreview();
    });
    host.querySelectorAll("[data-cpd]").forEach(el => {
      const ev = el.type === "color" ? "input" : "change";
      el.addEventListener(ev, () => {
        const k = el.dataset.cpd;
        design[k] = el.type === "checkbox" ? el.checked : (k === "titleScale" || k === "bodyScale" ? Number(el.value) : el.value);
        design.preset = "custom";
        host.querySelectorAll("[data-cpd-preset]").forEach(x => x.classList.remove("on"));
        visualChanged();
      });
    });
    host.querySelectorAll("[data-cpd-accent]").forEach(b => b.onclick = () => { design.accent = b.dataset.cpdAccent; design.preset = "custom"; saveDesign(); renderDesignPanel(); renderPreview(); });
    host.querySelectorAll("[data-cpd-bg]").forEach(b => b.onclick = () => {
      design.bg = b.dataset.cpdBg;
      // fundo escuro pede texto claro (e vice-versa)
      const dark = parseInt(design.bg.slice(1, 3), 16) < 90;
      const textDark = parseInt(String(design.text).slice(1, 3), 16) < 90;
      if (dark && textDark) design.text = "#F1F5F9";
      if (!dark && !textDark) design.text = "#111827";
      design.preset = "custom"; saveDesign(); renderDesignPanel(); renderPreview();
    });
    host.querySelectorAll("[data-cpd-show]").forEach(cb => cb.onchange = () => { design.show = { ...design.show, [cb.dataset.cpdShow]: cb.checked }; visualChanged(); });
    host.querySelector("[data-cpd-reset]")?.addEventListener("click", () => { design = defaultDesign(); saveDesign(); renderDesignPanel(); renderPreview(); });
    host.querySelector("[data-cpd-go]")?.addEventListener("click", () => runAiSynthesis());
  }
  function ensureDesignHost() {
    const dlg = $("#cardPresModal");
    if (!dlg || $("#cardPresDesign")) return;
    const host = document.createElement("div");
    host.id = "cardPresDesign";
    const ws = dlg.querySelector(".cp-workspace");
    ws?.parentNode.insertBefore(host, dlg.querySelector(".cp-controls-bar") || ws);
  }

  /* ---------- v177: APRESENTAÇÕES SALVAS NO CARTÃO ----------
     Ficam no projeto (data.cardPresentations, ligadas pelo cardId) com os slides e o visual
     do momento; depois dá para abrir de novo e baixar em PDF ou PowerPoint. */
  let viewingSaved = null;
  const SAVE_SVG = '<svg class="mp-ico" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>';
  function presHost() { return window.MyPlanAgendaHost || null; }
  function presTrip() {
    const id = currentContext?.tripId || presHost()?.activeId?.() || "";
    return id ? presHost()?.getProject?.(id) || null : null;
  }
  function presData() { return presTrip()?.data || currentContext?.state || null; }
  function savedList() {
    const d = presData(); const cid = currentContext?.card?.id;
    if (!d || !cid || !Array.isArray(d.cardPresentations)) return [];
    return d.cardPresentations.filter(x => x && x.cardId === cid).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }
  function cardExists(d, cid) { return Array.isArray(d?.activities) && d.activities.some(a => a && a.id === cid); }
  function fmtWhen(iso) {
    try { return new Date(iso).toLocaleString(window.MyPlanI18n?.getLang?.() || undefined, { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }); } catch { return String(iso || "").slice(0, 16); }
  }
  async function persistPres(msg) {
    const tr = presTrip(); const H = presHost();
    if (!tr || !H?.save) throw new Error("no-trip");
    await H.save(tr, msg || "");
  }
  async function saveCurrentPresentation() {
    const btn = $("#btnCardPresSave");
    if (!currentSlides.length || !currentContext?.card?.id) return;
    const tr = presTrip(); const d = presData(); const cid = currentContext.card.id;
    const toast = m => window.MyPlanUtils?.toast?.(m);
    if (tr?.role === "viewer") return toast(t("presd.save_viewer", "Este planejamento é só para visualização: não dá para salvar nele."));
    if (!tr || !d || !cardExists(d, cid)) return toast(t("presd.save_need_card", "Salve o cartão primeiro; depois salve a apresentação nele."));
    let slides = JSON.parse(JSON.stringify(currentSlides));
    if (JSON.stringify(slides).length > 1400000) slides = slides.map(x => { const y = { ...x }; delete y.imageDataUrl; return y; });
    const upd = viewingSaved && d.cardPresentations?.find(x => x && x.id === viewingSaved.id);
    if (upd) {
      const prev = upd.slides;
      upd.slides = slides; upd.updatedAt = new Date().toISOString();
      if (btn) btn.disabled = true;
      try {
        await persistPres("");
        viewingSaved = upd; editedSlides = null; closeEditor();
        toast(t("presd.saved_upd", "Alterações salvas na apresentação do cartão."));
        renderSavedList(); renderPreview();
      } catch { upd.slides = prev; toast(t("presd.save_fail", "Não foi possível salvar a apresentação agora.")); }
      finally { if (btn) btn.disabled = false; }
      return;
    }
    const rec = {
      id: "pres_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      cardId: cid,
      title: `${String(currentContext.card.name || t("pres.modal_title", "Apresentação")).slice(0, 120)}`,
      createdAt: new Date().toISOString(),
      by: window.FeriasApi?.getUser?.()?.name || "",
      detail: design.detail, preset: design.preset,
      instructions: instructions.slice(0, 3000),
      design: JSON.parse(JSON.stringify(design)),
      footerLeft: getFooterLeft(),
      slides
    };
    if (JSON.stringify(rec).length > 1500000) return toast(t("presd.save_big", "Esta apresentação é grande demais para salvar no cartão. Baixe em PDF ou PowerPoint."));
    if (!Array.isArray(d.cardPresentations)) d.cardPresentations = [];
    d.cardPresentations.push(rec);
    if (btn) btn.disabled = true;
    try {
      await persistPres(t("presd.saved_ok", "Apresentação salva no cartão."));
      toast(t("presd.saved_ok", "Apresentação salva no cartão."));
      renderSavedList();
    } catch {
      d.cardPresentations = d.cardPresentations.filter(x => x !== rec);
      toast(t("presd.save_fail", "Não foi possível salvar a apresentação agora."));
    } finally { if (btn) btn.disabled = false; }
  }
  function openSaved(id) {
    const rec = savedList().find(x => x.id === id);
    if (!rec) return;
    viewingSaved = rec;
    editedSlides = null; closeEditor();
    activeSlideIdx = 0;
    renderSavedList();
    renderPreview();
    $("#cardPresStage")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  function closeSaved() {
    viewingSaved = null;
    editedSlides = null; closeEditor();
    activeSlideIdx = 0;
    renderSavedList();
    renderPreview();
  }
  async function deleteSaved(id) {
    const d = presData();
    if (!d || !Array.isArray(d.cardPresentations)) return;
    if (!window.confirm(t("presd.del_confirm", "Excluir esta apresentação salva do cartão?"))) return;
    const before = d.cardPresentations;
    d.cardPresentations = before.filter(x => !(x && x.id === id));
    if (viewingSaved?.id === id) viewingSaved = null;
    try { await persistPres(""); } catch { d.cardPresentations = before; window.MyPlanUtils?.toast?.(t("presd.save_fail", "Não foi possível salvar a apresentação agora.")); }
    renderSavedList();
    renderPreview();
  }
  function renderSavedList() {
    const host = $("#cardPresSaved");
    if (!host) return;
    const list = savedList();
    const design = $("#cardPresDesign");
    if (design) design.hidden = Boolean(viewingSaved);
    const ctl = $("#cardPresModal .cp-controls-bar");
    if (ctl) ctl.hidden = Boolean(viewingSaved);
    const sv = $("#btnCardPresSave");
    if (sv) {
      const lbl = sv.querySelector("span");
      if (lbl) lbl.textContent = viewingSaved ? t("presd.save_changes", "Salvar alterações") : t("presd.save", "Salvar no cartão");
    }
    if (!list.length && !viewingSaved) { host.hidden = true; host.innerHTML = ""; return; }
    host.hidden = false;
    const banner = viewingSaved ? `<div class="cps-view">${ico("info", 14)}<span>${esc(t("presd.viewing", "Você está vendo a apresentação salva em {when}. Pode baixar em PDF ou PowerPoint abaixo.").replace("{when}", fmtWhen(viewingSaved.createdAt)))}</span><button type="button" class="btn ghost small" data-cps-back>${esc(t("presd.back_edit", "Voltar a criar"))}</button></div>` : "";
    host.innerHTML = `${banner}<details class="cps"${viewingSaved ? "" : " open"}><summary>${SAVE_SVG}<span>${esc(t("presd.saved_title", "Apresentações salvas neste cartão"))} (${list.length})</span></summary>
      <ul class="cps-list">${list.map(r => `<li class="${viewingSaved?.id === r.id ? "on" : ""}"><div class="cps-txt"><b>${esc(r.title)}</b><small>${esc(fmtWhen(r.createdAt))} · ${(r.slides || []).length} slides${r.by ? " · " + esc(r.by) : ""}</small></div>
        <button type="button" class="btn ghost small" data-cps-open="${esc(r.id)}">${esc(t("presd.open", "Abrir"))}</button>
        <button type="button" class="btn ghost small cps-del" data-cps-del="${esc(r.id)}" aria-label="${esc(t("presd.delete", "Excluir"))}" title="${esc(t("presd.delete", "Excluir"))}"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg></button></li>`).join("")}</ul></details>`;
    host.querySelector("[data-cps-back]")?.addEventListener("click", closeSaved);
    host.querySelectorAll("[data-cps-open]").forEach(b => b.addEventListener("click", () => openSaved(b.dataset.cpsOpen)));
    host.querySelectorAll("[data-cps-del]").forEach(b => b.addEventListener("click", () => deleteSaved(b.dataset.cpsDel)));
  }
  function ensureSavedHost() {
    const dlg = $("#cardPresModal");
    if (!dlg) return;
    if (!$("#cardPresSaved")) {
      const host = document.createElement("div");
      host.id = "cardPresSaved";
      host.hidden = true;
      const ref = $("#cardPresDesign") || dlg.querySelector(".cp-controls-bar");
      ref?.parentNode.insertBefore(host, ref);
    }
    if (!$("#btnCardPresSave")) {
      const pdf = $("#btnCardPresPdf");
      const b = document.createElement("button");
      b.type = "button"; b.className = "btn ghost"; b.id = "btnCardPresSave";
      b.innerHTML = `${SAVE_SVG} <span>${esc(t("presd.save", "Salvar no cartão"))}</span>`;
      b.addEventListener("click", saveCurrentPresentation);
      pdf?.parentNode.insertBefore(b, pdf);
    }
  }

  /* ---------- v177: EDITAR CADA SLIDE NO APP ----------
     Ao editar, os slides ficam "congelados" em editedSlides (o visual continua mudando na hora);
     o roteiro é refeito sozinho com os títulos. PDF, PowerPoint e Salvar usam a versão editada. */
  let editedSlides = null;
  let editorOpen = false;
  let editorIdx = -1;
  let editTimer = 0;
  const PEN_SVG = '<svg class="mp-ico" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
  function slideToText(sl) {
    if (!sl) return "";
    if (sl.kind === "cover") return [sl.subtitle, ...(sl.metaLines || [])].filter(Boolean).join("\n");
    const L = [];
    if (Array.isArray(sl.items) && sl.items.length) {
      sl.items.forEach(it => { L.push(String(it.text || "")); (it.sub || []).forEach(x => L.push("- " + x)); });
      return L.join("\n");
    }
    if (sl.lead) L.push(sl.lead);
    (sl.kpis || []).forEach(k => { L.push(`${k.label}: ${k.value}`); if (k.sub) L.push("- " + k.sub); });
    if (sl.table && Array.isArray(sl.table.rows)) sl.table.rows.forEach(r => L.push((r || []).filter(x => x !== "" && x != null).join(" · ")));
    (sl.blocks || []).forEach(b => {
      const head = [b.heading, b.meta].filter(Boolean).join(" — ");
      if (head) L.push(head);
      if (b.body) L.push("- " + b.body);
      (b.bullets || []).forEach(x => L.push("- " + x));
    });
    if (!sl.blocks) (sl.bullets || []).forEach(x => L.push(String(x)));
    return L.join("\n");
  }
  function textToItems(txt) {
    const items = [];
    String(txt || "").split("\n").forEach(raw => {
      if (!raw.trim()) return;
      const m = raw.match(/^\s*[-–—]\s*(.*)$/);
      const isSub = Boolean(m) || /^\s{2,}\S/.test(raw);
      const text = (m ? m[1] : raw).replace(/^\s*[•*·]\s*/, "").trim();
      if (!text) return;
      if (isSub && items.length) items[items.length - 1].sub.push(text);
      else items.push({ text, sub: [] });
    });
    return items;
  }
  function reflowAgenda() {
    if (!editedSlides) return;
    const at = editedSlides.findIndex(x => x.kind === "agenda");
    if (at < 0) return;
    const rest = editedSlides.filter(x => x.kind !== "agenda");
    const seen = new Set();
    const titles = rest.filter(x => x.kind !== "cover").map(x => String(x.title || "").replace(/\s*\(\d+\/\d+\)$/, "").trim()).filter(x => x && !seen.has(x) && seen.add(x));
    const PER = 10, parts = Math.max(1, Math.ceil(titles.length / PER));
    const ag = [];
    for (let i = 0; i < parts; i++) ag.push({ kind: "agenda", start: i * PER, title: t("presd.agenda_title", "Roteiro") + (parts > 1 ? ` (${i + 1}/${parts})` : ""), bullets: titles.slice(i * PER, (i + 1) * PER) });
    const before = editedSlides.slice(0, at).filter(x => x.kind !== "agenda");
    editedSlides = before.concat(ag, rest.slice(before.length));
  }
  function beginEdit() {
    if (!editedSlides) editedSlides = JSON.parse(JSON.stringify(currentSlides));
  }
  function openEditor() {
    if (!currentSlides.length) return;
    beginEdit();
    editorOpen = true;
    editorIdx = -1;
    renderPreview();
    $("#cardPresEditor")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    setTimeout(() => $("#cardPresEditor [data-cpe-title]")?.focus(), 60);
  }
  function closeEditor() {
    editorOpen = false;
    editorIdx = -1;
    const host = $("#cardPresEditor");
    if (host) { host.hidden = true; host.innerHTML = ""; }
    syncEditBtn();
  }
  function syncEditBtn() {
    const b = $("#btnCardPresEdit");
    if (b) b.classList.toggle("active", editorOpen);
  }
  function renderEditor() {
    const host = $("#cardPresEditor");
    if (!host) return;
    if (!editorOpen || !editedSlides) { host.hidden = true; host.innerHTML = ""; syncEditBtn(); return; }
    editorIdx = activeSlideIdx;
    const sl = editedSlides[activeSlideIdx];
    host.hidden = false;
    syncEditBtn();
    if (!sl) { host.innerHTML = ""; return; }
    const isAgenda = sl.kind === "agenda", isCover = sl.kind === "cover";
    host.innerHTML = `<div class="cpe">
      <div class="cpe-head">${PEN_SVG}<b>${esc(t("presd.edit_title", "Editar slide {n}").replace("{n}", String(activeSlideIdx + 1)))}</b><span>${esc(t("presd.edit_live", "As mudanças aparecem na hora no slide."))}</span><button type="button" class="btn primary small" data-cpe-close>${esc(t("presd.edit_done", "Concluir"))}</button></div>
      ${isAgenda ? `<p class="cpe-note">${esc(t("presd.edit_agenda", "O roteiro é montado sozinho com os títulos dos slides: mude os títulos dos outros slides e ele se atualiza."))}</p>` : `
      <label class="cpe-f"><span>${esc(t("presd.edit_slide_title", "Título do slide"))}</span><input type="text" class="cpe-title" data-cpe-title maxlength="160" value="${esc(sl.title || "")}"></label>
      <label class="cpe-f"><span>${esc(isCover ? t("presd.edit_cover_lines", "Linhas abaixo do título (uma por linha)") : t("presd.edit_body", "Tópicos"))}</span><textarea class="cpe-body" id="cardPresEditBody" data-cpe-body rows="8">${esc(slideToText(sl))}</textarea></label>
      ${isCover ? "" : `<p class="cpe-note">${esc(t("presd.edit_hint", "Um tópico por linha. Para subtópico, comece a linha com um traço (-). Apague uma linha para tirar o tópico."))}</p>`}`}
      <div class="cpe-tools">
        <button type="button" class="btn ghost small" data-cpe-add>+ ${esc(t("presd.edit_add", "Novo slide depois deste"))}</button>
        <button type="button" class="btn ghost small" data-cpe-up ${activeSlideIdx <= 0 ? "disabled" : ""}>${esc(t("presd.edit_up", "Mover para antes"))}</button>
        <button type="button" class="btn ghost small" data-cpe-down ${activeSlideIdx >= editedSlides.length - 1 ? "disabled" : ""}>${esc(t("presd.edit_down", "Mover para depois"))}</button>
        <button type="button" class="btn ghost small cpe-danger" data-cpe-del ${editedSlides.length <= 1 ? "disabled" : ""}>${esc(t("presd.edit_del", "Excluir este slide"))}</button>
        <span class="cpe-sp"></span>
        <button type="button" class="btn ghost small" data-cpe-reset>${esc(t("presd.edit_reset", "Desfazer todas as edições"))}</button>
      </div>
    </div>`;
    const live = () => { clearTimeout(editTimer); editTimer = setTimeout(() => { reflowAgenda(); renderPreview(); }, 180); };
    host.querySelector("[data-cpe-title]")?.addEventListener("input", e => { sl.title = e.target.value; live(); });
    host.querySelector("[data-cpe-body]")?.addEventListener("input", e => {
      const v = e.target.value;
      if (isCover) {
        const lines = v.split("\n").map(x => x.trim()).filter(Boolean);
        sl.subtitle = lines[0] || ""; sl.metaLines = lines.slice(1);
      } else {
        sl.items = textToItems(v);
        ["kpis", "table", "blocks", "lead", "bullets", "imageDataUrl"].forEach(k => delete sl[k]);
        if (sl.kind !== "content") sl.kind = "content";
      }
      live();
    });
    host.querySelector("[data-cpe-close]")?.addEventListener("click", closeEditor);
    host.querySelector("[data-cpe-add]")?.addEventListener("click", () => {
      editedSlides.splice(activeSlideIdx + 1, 0, { kind: "content", title: t("presd.edit_new_title", "Novo slide"), items: [{ text: t("presd.edit_new_item", "Novo tópico"), sub: [] }] });
      activeSlideIdx++;
      reflowAgenda(); editorIdx = -1; renderPreview();
      setTimeout(() => { const i = $("#cardPresEditor [data-cpe-title]"); i?.focus(); i?.select(); }, 40);
    });
    const move = d => {
      const j = activeSlideIdx + d;
      if (j < 0 || j >= editedSlides.length) return;
      [editedSlides[activeSlideIdx], editedSlides[j]] = [editedSlides[j], editedSlides[activeSlideIdx]];
      activeSlideIdx = j;
      reflowAgenda(); editorIdx = -1; renderPreview();
    };
    host.querySelector("[data-cpe-up]")?.addEventListener("click", () => move(-1));
    host.querySelector("[data-cpe-down]")?.addEventListener("click", () => move(1));
    host.querySelector("[data-cpe-del]")?.addEventListener("click", () => {
      if (editedSlides.length <= 1) return;
      if (!window.confirm(t("presd.edit_del_confirm", "Excluir este slide da apresentação?"))) return;
      editedSlides.splice(activeSlideIdx, 1);
      if (activeSlideIdx >= editedSlides.length) activeSlideIdx = editedSlides.length - 1;
      reflowAgenda(); editorIdx = -1; renderPreview();
    });
    host.querySelector("[data-cpe-reset]")?.addEventListener("click", () => {
      if (!window.confirm(t("presd.edit_reset_confirm", "Desfazer todas as edições e voltar aos slides gerados?"))) return;
      editedSlides = null; editorOpen = false; editorIdx = -1; activeSlideIdx = 0;
      renderPreview(); closeEditor();
    });
  }
  /* v178: arrastar as miniaturas para mudar a ordem dos slides (mouse em qualquer ponto,
     toque pela alça; Alt+setas no teclado). O roteiro é refeito sozinho. */
  const GRIP_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/></svg>';
  let thumbDragJustEnded = 0;
  function moveSlide(from, to) {
    if (from === to || from < 0) return;
    beginEdit();
    if (from >= editedSlides.length) return;
    const [sl] = editedSlides.splice(from, 1);
    editedSlides.splice(Math.max(0, Math.min(to, editedSlides.length)), 0, sl);
    reflowAgenda();
    activeSlideIdx = Math.max(0, editedSlides.indexOf(sl));
    editorIdx = -1;
    renderPreview();
    window.MyPlanUtils?.toast?.(t("presd.reordered", "Ordem dos slides atualizada; o roteiro acompanha a nova ordem."));
  }
  function bindThumbDrag(box) {
    if (!box || box.dataset.dragBound) return;
    box.dataset.dragBound = "1";
    let drag = null;
    const vertical = () => getComputedStyle(box).flexDirection !== "row";
    const clearMarks = () => box.querySelectorAll(".cp-drop-before, .cp-drop-after").forEach(x => x.classList.remove("cp-drop-before", "cp-drop-after"));
    const targetOf = (x, y, dragged) => {
      const v = vertical();
      const list = [...box.querySelectorAll(".cp-thumb")].filter(b => b !== dragged);
      for (const b of list) {
        const r = b.getBoundingClientRect();
        if ((v ? y : x) < (v ? r.top + r.height / 2 : r.left + r.width / 2)) return { el: b, before: true };
      }
      return list.length ? { el: list[list.length - 1], before: false } : null;
    };
    box.addEventListener("pointerdown", e => {
      const el = e.target.closest(".cp-thumb");
      if (!el || e.button > 0) return;
      const onGrip = Boolean(e.target.closest(".cp-thumb-grip"));
      if (e.pointerType !== "mouse" && !onGrip) return; // no toque, arrasta pela alça (o resto rola a lista)
      drag = { el, from: Number(el.dataset.cpIdx), x0: e.clientX, y0: e.clientY, on: onGrip && e.pointerType !== "mouse", id: e.pointerId };
      if (drag.on) { el.classList.add("cp-dragging"); try { box.setPointerCapture(e.pointerId); } catch {} e.preventDefault(); }
    });
    box.addEventListener("pointermove", e => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.on) {
        if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) return;
        drag.on = true;
        drag.el.classList.add("cp-dragging");
        try { box.setPointerCapture(e.pointerId); } catch {}
      }
      e.preventDefault();
      clearMarks();
      const tg = targetOf(e.clientX, e.clientY, drag.el);
      if (tg) tg.el.classList.add(tg.before ? "cp-drop-before" : "cp-drop-after");
      const r = box.getBoundingClientRect();
      if (vertical()) { if (e.clientY < r.top + 24) box.scrollTop -= 12; else if (e.clientY > r.bottom - 24) box.scrollTop += 12; }
      else { if (e.clientX < r.left + 24) box.scrollLeft -= 12; else if (e.clientX > r.right - 24) box.scrollLeft += 12; }
    });
    const end = e => {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      const d = drag; drag = null;
      d.el.classList.remove("cp-dragging");
      if (!d.on) return;
      thumbDragJustEnded = Date.now();
      const tg = e && e.type === "pointerup" ? targetOf(e.clientX, e.clientY, d.el) : null;
      clearMarks();
      if (!tg) return;
      let to = Number(tg.el.dataset.cpIdx) + (tg.before ? 0 : 1);
      if (d.from < to) to -= 1;
      moveSlide(d.from, to);
    };
    box.addEventListener("pointerup", end);
    box.addEventListener("pointercancel", end);
    box.addEventListener("keydown", e => {
      const el = e.target.closest(".cp-thumb");
      if (!el || !e.altKey || !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) return;
      e.preventDefault();
      const i = Number(el.dataset.cpIdx), d = (e.key === "ArrowUp" || e.key === "ArrowLeft") ? -1 : 1;
      if (i + d < 0 || i + d >= currentSlides.length) return;
      moveSlide(i, i + d);
      setTimeout(() => box.querySelector(`[data-cp-idx="${activeSlideIdx}"]`)?.focus(), 0);
    });
  }

  function ensureEditorHost() {
    const dlg = $("#cardPresModal");
    if (!dlg) return;
    if (!$("#cardPresEditor")) {
      const host = document.createElement("div");
      host.id = "cardPresEditor";
      host.hidden = true;
      const ws = dlg.querySelector(".cp-workspace");
      ws?.parentNode.insertBefore(host, ws.nextSibling);
    }
    if (!$("#btnCardPresEdit")) {
      const next = $("#btnCardPresNext");
      const b = document.createElement("button");
      b.type = "button"; b.className = "btn ghost small cpe-btn"; b.id = "btnCardPresEdit";
      b.innerHTML = `${PEN_SVG} <span>${esc(t("presd.edit_btn", "Editar slide"))}</span>`;
      b.addEventListener("click", () => (editorOpen ? closeEditor() : openEditor()));
      next?.parentNode.insertBefore(b, next.nextSibling);
    }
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

    if (sl.kind === "agenda") {
      bodyHtml += `<ol class="cp-agenda" style="counter-reset: cpa ${Number(sl.start) || 0}">${(sl.bullets || []).map(x => `<li>${esc(x)}</li>`).join("")}</ol>`;
    } else if (Array.isArray(sl.items) && sl.items.length) {
      bodyHtml += `<div class="cp-content-body"><ul class="cp-items">${sl.items.map(it => `<li>${esc(it.text || "")}${Array.isArray(it.sub) && it.sub.length ? `<ul>${it.sub.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}</li>`).join("")}</ul></div>`;
    } else if (sl.table && Array.isArray(sl.table.headers)) {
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
        <div class="cp-top-bar cp-bar-c"></div>
        ${sl.sectionTag ? `<div class="cp-sec-tag">${esc(sl.sectionTag)}</div>` : ""}
        <h2>${esc(sl.title || "")}</h2>
      </div>
      <div class="cp-hr"></div>
      <div class="cp-main">${bodyHtml}</div>
      <div class="cp-footer"><span>${esc(footerLeft)}</span><span>${esc(numStr)}</span></div>
    </div>`;
  }

  function getFooterLeft() {
    if (typeof viewingSaved !== "undefined" && viewingSaved?.footerLeft) return viewingSaved.footerLeft;
    const p = String(currentContext?.state?.title || "Ziza").trim();
    const c = String(currentContext?.card?.name || "").trim();
    return c ? `${p}  •  ${c}` : p;
  }

  function renderPreview() {
    applyStageTheme();
    currentSlides = editedSlides || (viewingSaved ? JSON.parse(JSON.stringify(viewingSaved.slides || [])) : buildSlidesFromData());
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
          <span class="cp-thumb-grip" aria-hidden="true" title="${esc(t("presd.drag_hint", "Arraste para mudar a ordem (ou Alt + setas)"))}">${GRIP_SVG}</span>
          <span class="cp-thumb-num">${i + 1}</span>
          <span class="cp-thumb-title">${esc(sl.title || `Slide ${i + 1}`)}</span>
        </button>`).join("");
      thumbs.querySelectorAll("[data-cp-idx]").forEach(b => {
        b.onclick = () => {
          if (Date.now() - thumbDragJustEnded < 350) return;
          activeSlideIdx = Number(b.dataset.cpIdx || 0);
          renderPreview();
        };
      });
    }
    bindThumbDrag(thumbs);
    const prevBtn = $("#btnCardPresPrev");
    const nextBtn = $("#btnCardPresNext");
    if (prevBtn) prevBtn.disabled = activeSlideIdx <= 0;
    if (nextBtn) nextBtn.disabled = activeSlideIdx >= currentSlides.length - 1;
    if (editorOpen && editorIdx !== activeSlideIdx) renderEditor();
    const eb = $("#btnCardPresEdit");
    if (eb) eb.disabled = !currentSlides.length;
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

    const th = themeOf();
    const TS = th.tScale, BS = th.bScale;
    ctx.fillStyle = th.bg;
    ctx.fillRect(0, 0, W, H);

    const padX = 110;
    const contentW = W - padX * 2;
    const footerY = H - 64;
    const maxBodyY = footerY - 36;
    const fontFamily = th.stack;

    // Rodapé padrão em TODOS os slides
    const drawFooter = () => {
      if (th.show.footer && th.show.rules) { ctx.fillStyle = th.line; ctx.fillRect(padX, footerY - 22, contentW, 2); }
      ctx.font = `400 20px ${fontFamily}`;
      ctx.fillStyle = th.muted;
      ctx.textAlign = "left";
      if (th.show.footer) ctx.fillText(footerLeft.slice(0, 95), padX, footerY + 12);
      ctx.textAlign = "right";
      if (th.show.numbers) ctx.fillText(`Slide ${idx + 1} / ${total}`, W - padX, footerY + 12);
      ctx.textAlign = "left";
    };

    if (sl.kind === "cover") {
      if (th.show.accentBar) { ctx.fillStyle = th.accent; ctx.fillRect(padX, 110, 210, 8); }

      let y = 165;
      if (sl.kicker && th.show.kicker) {
        ctx.font = `700 22px ${fontFamily}`;
        ctx.fillStyle = th.muted;
        ctx.fillText(String(sl.kicker).toUpperCase(), padX, y);
        y += 85;
      } else {
        y += 45;
      }

      ctx.font = `700 ${Math.round(66 * TS)}px ${fontFamily}`;
      ctx.fillStyle = th.title;
      const titleLines = wrapCanvasLines(ctx, sl.title || "Apresentação", contentW).slice(0, 3);
      titleLines.forEach(ln => {
        ctx.fillText(ln, padX, y);
        y += Math.round(80 * TS);
      });

      y += 24;
      if (th.show.rules) { ctx.fillStyle = th.line; ctx.fillRect(padX, y, contentW, 2); }
      y += 56;

      const subLines = [sl.subtitle, ...(sl.metaLines || [])].filter(Boolean);
      subLines.forEach((ln, i) => {
        if (y > maxBodyY) return;
        ctx.font = i === 0 ? `700 ${Math.round(32 * BS)}px ${fontFamily}` : `400 ${Math.round(26 * BS)}px ${fontFamily}`;
        ctx.fillStyle = i === 0 ? th.text : th.muted2;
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
    if (th.show.accentBar) { ctx.fillStyle = th.accent; ctx.fillRect(padX, 44, 120, 6); y += 10; }
    if (sl.sectionTag && th.show.kicker) {
      ctx.font = `700 19px ${fontFamily}`;
      ctx.fillStyle = th.muted;
      ctx.fillText(String(sl.sectionTag).toUpperCase(), padX, y);
      y += 46;
    }
    const isDeck = sl.kind === "agenda" || (Array.isArray(sl.items) && sl.items.length);
    const tPx = Math.round((isDeck ? 58 : 44) * TS);
    if (isDeck) y += 14;
    ctx.font = `700 ${tPx}px ${fontFamily}`;
    ctx.fillStyle = th.title;
    const headLines = wrapCanvasLines(ctx, sl.title || `Slide ${idx + 1}`, contentW).slice(0, 2);
    headLines.forEach(ln => {
      ctx.fillText(ln, padX, y);
      y += Math.round(tPx * 1.2);
    });
    if (isDeck) y += 18;
    if (th.show.rules) { ctx.fillStyle = th.line; ctx.fillRect(padX, y - 14, contentW, 2); }
    y += 26;

    // Cards KPI
    if (Array.isArray(sl.kpis) && sl.kpis.length) {
      const kpis = sl.kpis.slice(0, 4);
      const gap = 28;
      const cardW = (contentW - gap * (kpis.length - 1)) / kpis.length;
      const cardH = 152;
      kpis.forEach((kp, ki) => {
        const kx = padX + ki * (cardW + gap);
        ctx.fillStyle = th.panel;
        ctx.fillRect(kx, y, cardW, cardH);
        ctx.strokeStyle = th.line;
        ctx.lineWidth = 2;
        ctx.strokeRect(kx, y, cardW, cardH);

        ctx.font = `700 18px ${fontFamily}`;
        ctx.fillStyle = th.muted;
        ctx.fillText(String(kp.label || "").toUpperCase().slice(0, 26), kx + 22, y + 38);

        ctx.font = `700 46px ${fontFamily}`;
        ctx.fillStyle = th.title;
        ctx.fillStyle = th.accent.toUpperCase() === th.bg.toUpperCase() ? th.title : (th.accent === "#111827" ? th.title : th.accent);
        ctx.fillText(String(kp.value ?? "—"), kx + 22, y + 96);

        if (kp.sub) {
          ctx.font = `400 19px ${fontFamily}`;
          ctx.fillStyle = th.muted2;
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
          ctx.fillStyle = isHead ? th.head : (alt ? th.panel : th.bg);
          ctx.fillRect(cx, y, colWidths[ci], rowH);
          ctx.strokeStyle = th.line;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(cx, y, colWidths[ci], rowH);

          ctx.fillStyle = isHead ? th.text : th.body;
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
      ctx.fillStyle = th.text;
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
          ctx.fillStyle = th.title;
          wrapCanvasLines(ctx, bl.heading, textMaxW).forEach(ln => {
            if (y <= maxBodyY) { ctx.fillText(ln, padX, y); y += 34; }
          });
        }
        if (bl.meta && y <= maxBodyY) {
          ctx.font = `700 19px ${fontFamily}`;
          ctx.fillStyle = th.muted;
          wrapCanvasLines(ctx, bl.meta, textMaxW).forEach(ln => {
            if (y <= maxBodyY) { ctx.fillText(ln, padX, y); y += 28; }
          });
        }
        if (bl.body && y <= maxBodyY) {
          ctx.font = `400 22px ${fontFamily}`;
          ctx.fillStyle = th.body;
          wrapCanvasLines(ctx, bl.body, textMaxW).forEach(ln => {
            if (y <= maxBodyY) { ctx.fillText(ln, padX, y); y += 31; }
          });
        }
        if (Array.isArray(bl.bullets)) {
          ctx.font = `400 22px ${fontFamily}`;
          ctx.fillStyle = th.text;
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
    } else if (sl.kind === "agenda" && Array.isArray(sl.bullets)) {
      const fs = Math.round(36 * BS);
      sl.bullets.forEach((b, bi) => {
        if (y > maxBodyY) return;
        ctx.font = `700 ${fs}px ${fontFamily}`;
        ctx.fillStyle = th.accent.toUpperCase() === th.bg.toUpperCase() ? th.title : th.accent;
        ctx.fillText(String((Number(sl.start) || 0) + bi + 1).padStart(2, "0"), padX, y);
        ctx.font = `400 ${fs}px ${fontFamily}`;
        ctx.fillStyle = th.text;
        wrapCanvasLines(ctx, String(b), textMaxW - 80).slice(0, 2).forEach((ln, li) => { ctx.fillText(ln, padX + 74, y + li * (fs + 8)); });
        y += fs + 34;
        if (th.show.rules) { ctx.fillStyle = th.line; ctx.fillRect(padX, y - fs - 4, contentW, 1); }
      });
    } else if (Array.isArray(sl.items) && sl.items.length) {
      // v177: mesmo visual da prévia — letras grandes, espaço entre tópicos e entre tópico e subtópicos;
      // o tamanho diminui só o necessário para tudo caber no slide
      const mark = th.accent.toUpperCase() === th.bg.toUpperCase() ? th.title : th.accent;
      const layout = (f1, draw) => {
        const f2 = Math.round(f1 * 0.88);
        const lh1 = Math.round(f1 * 1.42), lh2 = Math.round(f2 * 1.42);
        const gapTopic = Math.round(f1 * 0.85), gapSub = Math.round(f1 * 0.3);
        let yy = y;
        sl.items.forEach((it, ii) => {
          if (ii) yy += gapTopic;
          ctx.font = `400 ${f1}px ${fontFamily}`;
          wrapCanvasLines(ctx, String(it.text || ""), textMaxW - 50).forEach((ln, li) => {
            if (draw && yy <= maxBodyY) {
              if (li === 0) { ctx.fillStyle = mark; ctx.font = `700 ${f1}px ${fontFamily}`; ctx.fillText("•", padX + 6, yy); ctx.font = `400 ${f1}px ${fontFamily}`; }
              ctx.fillStyle = th.text;
              ctx.fillText(ln, padX + 46, yy);
            }
            yy += lh1;
          });
          const subs = Array.isArray(it.sub) ? it.sub.filter(Boolean) : [];
          if (subs.length) yy += gapSub;
          subs.forEach(sb => {
            ctx.font = `400 ${f2}px ${fontFamily}`;
            wrapCanvasLines(ctx, String(sb), textMaxW - 130).forEach((ln, li) => {
              if (draw && yy <= maxBodyY) {
                if (li === 0) { ctx.fillStyle = th.muted; ctx.fillText("–", padX + 74, yy); }
                ctx.fillStyle = th.body;
                ctx.fillText(ln, padX + 110, yy);
              }
              yy += lh2;
            });
          });
        });
        return yy - lh1;
      };
      let f1 = Math.round(44 * BS);
      y += Math.round(f1 * 0.4);
      while (f1 > 20 && layout(f1, false) > maxBodyY) f1 -= 2;
      y = layout(f1, true);
    } else if (Array.isArray(sl.bullets) && sl.bullets.length) {
      ctx.font = `400 ${Math.round(24 * BS)}px ${fontFamily}`;
      ctx.fillStyle = th.text;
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
        ctx.strokeStyle = th.line;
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
    if (editedSlides && !window.confirm(t("presd.edit_lost", "Gerar de novo substitui as edições que você fez nos slides. Continuar?"))) return;
    editedSlides = null;
    if (editorOpen) closeEditor();
    const statusEl = $("#cardPresStatus");
    const btnPptx = $("#btnCardPresPptx");
    const btnPdf = $("#btnCardPresPdf");
    const btnRegen = $("#btnCardPresRegen");
    if (btnPptx) btnPptx.disabled = true;
    if (btnPdf) btnPdf.disabled = true;
    if (btnRegen) btnRegen.disabled = true;
    if (statusEl) statusEl.hidden = true;
    // v177: o botão mostra que está gerando (bolinha girando) até a IA responder
    const goBtn = document.querySelector("#cardPresDesign [data-cpd-go]");
    if (goBtn) {
      goBtn.disabled = true;
      goBtn.classList.add("cpd-busy");
      goBtn.setAttribute("aria-busy", "true");
      goBtn.innerHTML = `<span class="cpd-spin" aria-hidden="true"></span> ${esc(t("presd.generating", "Gerando a apresentação…"))}`;
    }
    const goNote = document.querySelector("#cardPresDesignNote");
    if (goNote) { goNote.textContent = t("presd.generating_hint", "A IA está lendo o cartão e montando os slides. Isso pode levar até 1 minuto."); goNote.classList.add("cpd-note-busy"); }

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
          projectTitle: currentContext.state?.title || "Ziza",
          mode: currentContext.mode || "professional",
          lang: window.MyPlanI18n?.getLang?.() || "pt-BR",
          includeFinancial: secPrefs.financial,
          ...(deckMode() ? { detail: design.detail === "standard" ? "auto" : design.detail, instructions: instructions.trim() } : {}),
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
      const wantedDeck = deckMode();
      deckStale = false;
      renderDesignPanel();
      renderPreview();
      if (statusEl) {
        statusEl.hidden = false;
        const msg = wantedDeck && !data?.deck
          ? t("presd.no_deck", "A IA não montou os slides agora (sem chave de IA, sem créditos ou sem conexão). Mostrando o modelo completo do cartão.")
          : data?.usedAi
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
      if (document.querySelector("#cardPresDesign [data-cpd-go].cpd-busy")) renderDesignPanel();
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
      const deckPayload = {
        title,
        fileName: `Apresentacao_${title}`,
        projectTitle: currentContext?.state?.title || "Ziza",
        footerLeft,
        footerBrand: footerLeft,
        theme: themePayload(),
        slides: JSON.parse(JSON.stringify(currentSlides))
      };
      // v220 (B-04): WebP vira PNG (cópia) para o PowerPoint exibir a imagem.
      try { await window.MyPlanUtils?.convertWebpImagesForOoxml?.(deckPayload); } catch {}
      const res = await fetch("/api/export/card-deck-pptx", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(deckPayload)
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
        if (editedSlides) { editedSlides = null; closeEditor(); }
        renderPreview();
      });
    });
  }

  async function openForCard({ card, state, mode, tripId }) {
    if (!card) return;
    bindModalEvents();
    ensureDesignStyle();
    ensureDesignHost();
    ensureSavedHost();
    ensureEditorHost();
    viewingSaved = null;
    editedSlides = null;
    closeEditor();
    const dlg = $("#cardPresModal");
    if (!dlg) return;

    currentContext = hydrateCardContext({ card, state, mode, tripId });
    currentAiResult = null;
    activeSlideIdx = 0;
    try { instructions = localStorage.getItem(instrKey()) || ""; } catch { instructions = ""; }
    deckStale = deckMode();
    renderDesignPanel();
    renderSavedList();

    dlg.querySelectorAll("input[data-cp-sec]").forEach(cb => {
      cb.checked = Boolean(secPrefs[cb.dataset.cpSec]);
    });

    const titleEl = $("#cardPresModalTitle");
    if (titleEl) titleEl.textContent = `${t("pres.modal_title", "Apresentação de Slides")} — ${card.name || ""}`;

    renderPreview();
    if (!dlg.open) dlg.showModal();
    // modelo completo do cartão: gera na hora, como antes; com detalhe/instruções espera o "Gerar" (evita gastar créditos duas vezes)
    if (!deckMode()) await runAiSynthesis();
  }

  window.MyPlanCardPresentation = {
    openForCard,
    _edit: { move: moveSlide, open: openEditor, close: closeEditor, slideToText, textToItems, get: () => editedSlides, reflow: () => { reflowAgenda(); return editedSlides; }, set: v => { editedSlides = v; } },
    _saved: { save: saveCurrentPresentation, list: savedList, open: openSaved, close: closeSaved, remove: deleteSaved },
    _design: { canvas: (i) => renderSlideToCanvas16x9(currentSlides[i], i, currentSlides.length, getFooterLeft()), themeOf, themePayload, PRESETS, paginateDeckSlide, setDesign: d => { design = { ...defaultDesign(), ...d }; }, setDeck: (deck, instr) => { currentAiResult = { ...(currentAiResult || {}), deck }; instructions = instr || ""; }, build: () => buildSlidesFromData() },
    _buildSlidesForTest: (ctx) => {
      currentContext = hydrateCardContext(ctx);
      currentAiResult = null;
      return buildSlidesFromData();
    }
  };
})();
