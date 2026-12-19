/* ============================================================================
   Ziza — Estúdio de Relatórios (.docx nativo e 100% editável) — v107
   ----------------------------------------------------------------------------
   Dois pontos de entrada:
     · menu "Relatórios" do Modo Profissional (qualquer assunto);
     · sub-aba "Relatório" do Planejamento QT F-39 (blindagem Super Admin),
       já pré-carregada com o cenário vivo.

   Fluxo em 3 etapas: 1. Fonte & Filtros → 2. Estrutura, Visuais & Metadados
   → 3. Revisar Rascunho & Baixar. O .docx é montado em `server/docx-builder.js`
   (OpenXML nativo, zero dependências); este módulo só monta o `spec`.
   ============================================================================ */
(function () {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = (s) => String(s === null || s === undefined ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

  const ICON_SVG = {
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>',
    filter: '<path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z"/>',
    layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>',
    sparkles: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><path d="m6.3 6.3 2.4 2.4M15.3 15.3l2.4 2.4M17.7 6.3l-2.4 2.4M8.7 15.3l-2.4 2.4"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    up: '<polyline points="18 15 12 9 6 15"/>',
    down: '<polyline points="6 9 12 15 18 9"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-3.3-6.96"/><polyline points="21 3 21 9 15 9"/>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    back: '<polyline points="15 18 9 12 15 6"/>',
    next: '<polyline points="9 18 15 12 9 6"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    building: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01M16 6h.01M8 10h.01M16 10h.01M8 14h.01M16 14h.01"/>',
    mic: '<rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/><line x1="8" y1="22" x2="16" y2="22"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>'
  };

  /** m:ss para o cronômetro da gravação de voz. */
  function fmtClock(totalSeconds) {
    const n = Math.max(0, Number(totalSeconds) || 0);
    return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
  }

  function ico(name, sz = 15) {
    const inner = ICON_SVG[name] || ICON_SVG.file;
    return `<svg class="mp-ico" viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  }

  function t(key, fallback, vars) {
    const I = window.MyPlanI18n;
    if (I && typeof I.t === "function") return I.t(`rs.${key}`, vars || undefined, fallback);
    return String(fallback === undefined ? key : fallback)
      .replace(/\{(\w+)\}/g, (_, k) => (vars && vars[k] !== undefined ? vars[k] : `{${k}}`));
  }

  /* Data de HOJE no fuso do usuário: toISOString() devolve o dia seguinte em
     UTC-3 a partir das 21h e dataria o documento errado. */
  function todayLocalIso(now = new Date()) {
    const U = window.MyPlanUtils;
    if (U && typeof U.todayIso === "function") return U.todayIso(now);
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }

  function toast(msg) {
    const bridge = window.MyPlanStateBridge || window.FeriasApp; // v219 (A-17): ponte oficial do app.js
    if (bridge && typeof bridge.toast === "function") bridge.toast(msg);
    else if (typeof window.showToast === "function") window.showToast(msg);
  }

  /* ==========================================================================
     1. CATÁLOGOS
     ========================================================================== */

  const SOURCES = [
    { id: "qt", label: "Planejamento QT F-39 & F-5", hint: "Projeção do quadro de pilotos, drenagem do F-5 e PFOs.", superAdminOnly: true, icon: "shield" },
    { id: "cards", label: "Cartões / Atividades", hint: "Seleção múltipla com filtros, atas, viagens, RAID e anexos.", icon: "layers" },
    { id: "portfolio", label: "Panorama do Projeto / Portfólio", hint: "KPIs, saúde, linha do tempo, marcos e pendências.", icon: "building" },
    { id: "free", label: "Assunto Livre / Parecer sob demanda", hint: "Tema, notas e arquivos que a IA lê e sintetiza.", icon: "file" }
  ];

  /** Seções canônicas do documento (checkbox, renomeáveis e reordenáveis). */
  const DEFAULT_SECTIONS = [
    { id: "objetivo", title: "OBJETIVO", on: true, kind: "text" },
    { id: "fato", title: "FATO MOTIVADOR", on: true, kind: "text" },
    { id: "referencias", title: "REFERÊNCIAS", on: true, kind: "refs" },
    { id: "siglas", title: "SIGLAS E ACRÔNIMOS", on: true, kind: "acronyms" },
    { id: "analise", title: "ANÁLISE", on: true, kind: "analysis" },
    { id: "parecer", title: "PARECER / RECOMENDAÇÕES", on: true, kind: "alineas" },
    { id: "conclusao", title: "CONCLUSÃO", on: true, kind: "text" },
    { id: "anexos", title: "ANEXOS / APÊNDICES", on: false, kind: "text" }
  ];

  /** Subseções dinâmicas da ANÁLISE. */
  const ANALYSIS_SUBS = [
    { id: "contexto", title: "CONTEXTUALIZAÇÃO", on: true },
    { id: "premissas", title: "PREMISSAS E PARÂMETROS", on: true },
    { id: "tecnica", title: "ANÁLISE TÉCNICA E OPERACIONAL", on: true },
    { id: "cronograma", title: "CRONOGRAMA E LINHA DO TEMPO", on: false },
    { id: "impacto", title: "IMPACTO E CENÁRIOS", on: true }
  ];

  const DOC_TYPES = [
    "Parecer Técnico", "Relatório", "Nota Técnica", "Estudo de Estado-Maior",
    "Informação", "Memorando", "Ofício", "Plano de Trabalho"
  ];

  const TONES = [
    { id: "formal", label: "Formal Institucional (Estado-Maior)" },
    { id: "executive", label: "Executivo Direto" },
    { id: "technical", label: "Técnico Analítico" }
  ];

  const DEPTHS = [
    { id: "objective", label: "Objetivo (3–5 págs)" },
    { id: "complete", label: "Completo (6–12 págs)" },
    { id: "exhaustive", label: "Exaustivo" }
  ];

  const HORIZONS = [2035, 2036, 2040];

  const CLASSIFICATIONS = [
    { id: "ostensivo", label: "Ostensivo" },
    { id: "restrito", label: "Acesso Restrito (Decreto nº 7.845/2012)" },
    { id: "custom", label: "Personalizado" }
  ];

  /** Blocos de conteúdo específicos da fonte QT F-39. */
  const QT_BLOCKS = [
    { id: "premises", label: "Premissas logísticas e de carreira", on: true },
    { id: "rankEvolution", label: "Evolução do QT por posto", on: true },
    { id: "origin", label: "Origem F-5 vs. A-29 e impacto do atraso do Biposto", on: true },
    { id: "ladder", label: "Escalonamento por turma AFA", on: true },
    { id: "secondBase", label: "2ª Base de F-39", on: false },
    { id: "experience", label: "Curva de experiência", on: false }
  ];

  /* ==========================================================================
     2. ESTADO
     ========================================================================== */

  const LS_PROFILE = "myplan_report_studio_profile_v1";

  function createState() {
    return {
      step: 1,
      source: "free",
      lockSource: false,
      /* Fonte QT */
      qt: {
        scenarioId: "",
        compareScenarioId: "",
        horizon: 2036,
        f5Summary: true,
        f5ByUnit: false,
        f5NominalAnnex: false,
        blocks: QT_BLOCKS.reduce((acc, b) => ({ ...acc, [b.id]: b.on }), {})
      },
      /* Fonte Cartões */
      cards: { ids: [], type: "", list: "", owner: "", tag: "", priority: "", from: "", to: "" },
      /* Fonte Livre */
      free: { subject: "", notes: "", files: [] },
      /* Metadados */
      meta: {
        orgTop: "",
        orgUnit: "",
        docType: DOC_TYPES[0],
        docNumber: "",
        place: "",
        date: todayLocalIso(),
        logoMode: "none",       // none | upload | project
        logoDataUrl: "",
        classification: { mode: "ostensivo", line1: "", line2: "", color: "#FF0000" },
        signature: { label: "Elaborado por:", name: "", rank: "", role: "", imageDataUrl: "" }
      },
      sections: JSON.parse(JSON.stringify(DEFAULT_SECTIONS)),
      analysisSubs: JSON.parse(JSON.stringify(ANALYSIS_SUBS)),
      references: [],
      extraAcronyms: [],
      visuals: {},          // id -> true
      visualPreviews: {},   // id -> dataUrl
      customImages: [],     // { id, caption, dataUrl, section }
      ai: { tone: "formal", depth: "complete", guidelines: "", explainVisuals: true, loading: false, usedFallback: false, reason: "" },
      voice: { recording: false, seconds: 0, status: "" },
      draft: {},            // sectionId -> { paragraphs: [], alineas: [] }
      busy: false,
      drafts: []
    };
  }

  let rs = createState();
  let hostId = "";
  let scenarioProvider = null;
  let profileLoaded = false;

  function isSuperAdminPro() {
    const u = window.FeriasApi && window.FeriasApi.getUser && window.FeriasApi.getUser();
    const mode = document.documentElement.getAttribute("data-mode") || "personal";
    const Eng = window.MyPlanQtPlanningEngine;
    return Boolean(Eng && window.FeriasApi && window.FeriasApi.isServer && window.FeriasApi.isServer()
      && Eng.canAccessQtModule(u, mode));
  }

  function availableSources() {
    return SOURCES.filter(s => !s.superAdminOnly || isSuperAdminPro());
  }

  /* Blindagem dura: a fonte QT nunca fica selecionada sem Super Admin. */
  function enforceSourceGuard() {
    if (rs.source === "qt" && !isSuperAdminPro()) rs.source = "free";
  }

  /* ==========================================================================
     3. DADOS DA FONTE
     ========================================================================== */

  function getQtScenarios() {
    if (typeof scenarioProvider === "function") {
      try {
        const out = scenarioProvider();
        if (Array.isArray(out)) return out;
      } catch { /* ignora */ }
    }
    const mod = window.MyPlanQtF39;
    if (mod && typeof mod.getScenariosForReport === "function") {
      try {
        const out = mod.getScenariosForReport() || [];
        if (out.length) return out;
      } catch { /* ignora */ }
    }
    /* Entrada pelo menu "Relatórios" antes de abrir o módulo QT: o relatório
       nunca sai vazio — cai no cenário-base determinístico do motor. */
    const Eng = window.MyPlanQtPlanningEngine;
    if (Eng && typeof Eng.createDefaultScenario === "function") {
      try { return [Eng.createDefaultScenario(t("scenarioDefault", "Cenário-base"))]; } catch { return []; }
    }
    return [];
  }

  function getQtSim(scenarioId) {
    const Eng = window.MyPlanQtPlanningEngine;
    if (!Eng) return null;
    const list = getQtScenarios();
    const sc = list.find(s => s.id === scenarioId) || list[0];
    if (!sc) return null;
    try { return Eng.simulateScenario(sc); } catch { return null; }
  }

  function getQtHorizonYears(sim) {
    if (!sim) return [];
    return sim.years.filter(y => y <= rs.qt.horizon);
  }

  function getCardsPool() {
    const core = window.MyPlanStateBridge || window.FeriasApp;
    const st = core && typeof core.getState === "function" ? core.getState() : null;
    const cards = st && Array.isArray(st.cards) ? st.cards : [];
    return cards;
  }

  function filteredCards() {
    const f = rs.cards;
    return getCardsPool().filter(c => {
      if (f.type && String(c.type || "") !== f.type) return false;
      if (f.list && String(c.stage || c.list || "") !== f.list) return false;
      if (f.owner && !String(c.owner || c.responsible || "").includes(f.owner)) return false;
      if (f.priority && String(c.priority || "") !== f.priority) return false;
      if (f.tag && !(Array.isArray(c.tags) ? c.tags : []).includes(f.tag)) return false;
      const start = String(c.start || c.startDate || "");
      if (f.from && start && start < f.from) return false;
      if (f.to && start && start > f.to) return false;
      return true;
    });
  }

  function selectedCards() {
    const chosen = new Set(rs.cards.ids);
    const pool = filteredCards();
    return chosen.size ? pool.filter(c => chosen.has(c.id)) : pool;
  }

  function uniqueValues(getter) {
    const out = new Set();
    getCardsPool().forEach(c => {
      const v = getter(c);
      if (Array.isArray(v)) v.forEach(x => { if (x) out.add(String(x)); });
      else if (v) out.add(String(v));
    });
    return [...out].sort((a, b) => a.localeCompare(b, "pt-BR"));
  }

  /* ==========================================================================
     4. TABELAS DO RELATÓRIO
     ========================================================================== */

  function qtPremisesTable(sim) {
    const sc = sim.scenario;
    return {
      caption: t("tblPremises", "Premissas logísticas e de carreira adotadas"),
      header: [t("colPremise", "Premissa"), t("colValue", "Valor")],
      rows: [
        [t("pStayF39", "Permanência padrão no F-39"), `${sc.f39StandardStayYears} ${t("years", "anos")}`],
        [t("pMaxF39", "Permanência máxima no F-39"), `${sc.f39MaxStayYears || 8} ${t("years", "anos")}`],
        [t("pStayF5", "Permanência padrão no F-5"), `${sc.f5StandardStayYears} ${t("years", "anos")}`],
        [t("pBase", "Ano-base do Biposto"), String(sc.basePfoYear)],
        [t("pDelay", "Atraso do Biposto"), `${sc.bipostoDelayYears} ${t("yearsShort", "ano(s)")}`],
        [t("pA29", "Entrada efetiva do A-29"), String(sim.actualFirstA29Year || sim.effectivePfoYear)],
        [t("pAttrition", "Atrito considerado"), `${sc.attritionPct}%`],
        [t("pMinHours", "Horas mínimas por piloto"), `${sc.minHoursPerPilot} h`],
        [t("pIdealHours", "Horas ideais por piloto"), `${sc.idealMaxHoursPerPilot} h`],
        [t("pPipeline", "Pipeline AFA → F-39 via A-29"), `${sc.a29PipelineYears} ${t("years", "anos")}`],
        [t("pBase2", "Abertura da 2ª Base"), String(sim.secondBase.openingYear || t("notReached", "não atingida"))]
      ],
      aligns: ["left", "right"],
      widths: [62, 38],
      source: t("srcEngine", "Motor de planejamento QT F-39 (Ziza)")
    };
  }

  function qtRankTable(sim, years) {
    const Eng = window.MyPlanQtPlanningEngine;
    const rows = sim.f39Yearly.filter(r => years.includes(r.year));
    const ranks = Eng.filterNonZeroRanks(rows, sim.groupTenentes);
    return {
      caption: t("tblRanks", "Evolução anual do QT do F-39 por posto"),
      header: [t("colYear", "Ano"), ...ranks.map(rk => Eng.RANK_LABELS[rk] || rk),
        t("colTotal", "Total"), t("colCeiling", "Teto logístico")],
      rows: rows.map(r => [
        String(r.year),
        ...ranks.map(rk => String(r.byRank[rk] || 0)),
        String(r.totalPilots),
        String(r.fleet.qtMaxSupported)
      ]),
      aligns: ["center", ...ranks.map(() => "right"), "right", "right"],
      source: t("srcEngine", "Motor de planejamento QT F-39 (Ziza)")
    };
  }

  /** Resumo anual do F-5 — SEM nomes de pilotos. */
  function qtF5SummaryTable(sim, years) {
    const rows = sim.f5Yearly.filter(r => years.includes(r.year));
    return {
      caption: t("tblF5", "Resumo anual do efetivo de F-5, saídas, drenagem e PFOs"),
      header: [
        t("colYear", "Ano"), t("colActive", "Ativos"), t("colNatExit", "Saídas naturais (5º ano)"),
        t("colDrained", "Drenados p/ F-39"), t("colPfoIn", "PFOs entrando"), t("colBalance", "Saldo / déficit")
      ],
      rows: rows.map(r => {
        const balance = r.activeCount - r.qtTarget;
        return [
          String(r.year), String(r.activeCount), String(r.naturalExits),
          String(r.drainedToF39), String(r.suggestedPfos),
          `${balance > 0 ? "+" : ""}${balance}`
        ];
      }),
      aligns: ["center", "right", "right", "right", "right", "right"],
      source: t("srcEngine", "Motor de planejamento QT F-39 (Ziza)")
    };
  }

  function qtF5ByUnitTable(sim, years) {
    const rows = sim.f5Yearly.filter(r => years.includes(r.year));
    return {
      caption: t("tblF5Unit", "Efetivo de F-5 por unidade aérea"),
      header: [t("colYear", "Ano"), "1° GAVCA", "1°/14° GAV", t("colTotal", "Total")],
      rows: rows.map(r => [
        String(r.year),
        String((r.byUnit && r.byUnit["1° GAVCA"]) || 0),
        String((r.byUnit && r.byUnit["1°/14° GAV"]) || 0),
        String(r.activeCount)
      ]),
      aligns: ["center", "right", "right", "right"],
      source: t("srcEngine", "Motor de planejamento QT F-39 (Ziza)")
    };
  }

  function qtLadderTable(sim, years) {
    const rows = sim.f39Yearly.filter(r => years.includes(r.year));
    return {
      caption: t("tblLadder", "Escalonamento de ingressos por turma AFA"),
      header: [t("colYear", "Ano"), t("colTurmas", "Turmas ingressando"),
        t("colFromF5", "Via F-5"), t("colFromA29", "Via A-29"), t("colTotalIn", "Total do ano")],
      rows: rows.map(r => [
        String(r.year),
        (r.intakeTurmas || []).map(it => `${it.count}× T${it.turmaAfa}`).join(", ") || "—",
        String(r.intakeF5 || 0),
        String(r.intakeA29 || 0),
        String(r.intakeTotal || 0)
      ]),
      aligns: ["center", "left", "right", "right", "right"],
      widths: [12, 46, 14, 14, 14],
      source: t("srcEngine", "Motor de planejamento QT F-39 (Ziza)")
    };
  }

  function qtSecondBaseTable(sim) {
    const sb = sim.secondBase;
    return {
      caption: t("tblBase2", "Critérios e marco de abertura da 2ª Base de F-39"),
      header: [t("colCriterion", "Critério"), t("colValue", "Valor")],
      rows: [
        [t("b2Year", "Ano de abertura projetado"), String(sb.openingYear || t("notReached", "não atingida"))],
        [t("b2Pilots", "Pilotos necessários"), String(sb.requiredTotalPilots)],
        [t("b2Anv", "Aeronaves necessárias"), String(sb.requiredTotalAircraft)]
      ],
      aligns: ["left", "right"],
      widths: [62, 38],
      source: t("srcEngine", "Motor de planejamento QT F-39 (Ziza)")
    };
  }

  function qtExperienceTable(sim, years) {
    const Eng = window.MyPlanQtPlanningEngine;
    const rows = sim.f39Yearly.filter(r => years.includes(r.year));
    return {
      caption: t("tblExp", "Curva de experiência acumulada por faixa de horas"),
      header: [t("colYear", "Ano"), ...Eng.EXP_BANDS.map(b => b.label)],
      rows: rows.map(r => [String(r.year), ...Eng.EXP_BANDS.map(b => String(r.expBands[b.id] || 0))]),
      aligns: ["center", ...Eng.EXP_BANDS.map(() => "right")],
      source: t("srcEngine", "Motor de planejamento QT F-39 (Ziza)")
    };
  }

  function compareTable(simA, simB, years) {
    const rowsA = simA.f39Yearly.filter(r => years.includes(r.year));
    const rowsB = simB.f39Yearly.filter(r => years.includes(r.year));
    return {
      caption: t("tblCompare", "Comparativo entre o cenário principal e o cenário alternativo"),
      header: [t("colYear", "Ano"), `${simA.scenario.name}`, `${simB.scenario.name}`, t("colDelta", "Δ")],
      rows: rowsA.map((r, i) => {
        const b = rowsB[i];
        const d = (b ? b.totalPilots : 0) - r.totalPilots;
        return [String(r.year), String(r.totalPilots), String(b ? b.totalPilots : "—"), `${d > 0 ? "+" : ""}${d}`];
      }),
      aligns: ["center", "right", "right", "right"],
      source: t("srcEngine", "Motor de planejamento QT F-39 (Ziza)")
    };
  }

  function cardsTable(cards) {
    return {
      caption: t("tblCards", "Atividades selecionadas e situação"),
      header: [t("colActivity", "Atividade"), t("colOwner", "Responsável"),
        t("colStart", "Início"), t("colEnd", "Prazo"), t("colStatus", "Situação")],
      rows: cards.slice(0, 300).map(c => [
        String(c.title || c.name || "—"),
        String(c.owner || c.responsible || "—"),
        String(c.start || c.startDate || "—"),
        String(c.end || c.due || c.endDate || "—"),
        String(c.stage || c.list || c.status || "—")
      ]),
      aligns: ["left", "left", "center", "center", "center"],
      widths: [34, 20, 14, 14, 18],
      source: t("srcCards", "Painel de atividades do projeto")
    };
  }

  /** Reúne as tabelas que o relatório vai conter, já na ordem de leitura. */
  function collectTables() {
    const out = [];
    if (rs.source === "qt") {
      const sim = getQtSim(rs.qt.scenarioId);
      if (!sim) return out;
      const years = getQtHorizonYears(sim);
      if (rs.qt.blocks.premises) out.push({ section: "premissas", spec: qtPremisesTable(sim) });
      if (rs.qt.blocks.rankEvolution) out.push({ section: "tecnica", spec: qtRankTable(sim, years) });
      if (rs.qt.f5Summary) out.push({ section: "impacto", spec: qtF5SummaryTable(sim, years) });
      if (rs.qt.f5ByUnit) out.push({ section: "impacto", spec: qtF5ByUnitTable(sim, years) });
      if (rs.qt.blocks.ladder) out.push({ section: "tecnica", spec: qtLadderTable(sim, years) });
      if (rs.qt.blocks.secondBase) out.push({ section: "impacto", spec: qtSecondBaseTable(sim) });
      if (rs.qt.blocks.experience) out.push({ section: "tecnica", spec: qtExperienceTable(sim, years) });
      if (rs.qt.compareScenarioId && rs.qt.compareScenarioId !== rs.qt.scenarioId) {
        const simB = getQtSim(rs.qt.compareScenarioId);
        if (simB) out.push({ section: "impacto", spec: compareTable(sim, simB, years) });
      }
      if (rs.qt.f5NominalAnnex) {
        out.push({
          section: "anexos",
          spec: {
            caption: t("tblNominal", "Relação nominal dos pilotos de F-5"),
            header: [t("colName", "Nome"), t("colWar", "Nome de guerra"), t("colUnit", "UAe"), t("colTurma", "Turma AFA")],
            rows: (sim.scenario.f5Roster || []).map(p => [
              String(p.fullName || ""), String(p.warName || ""), String(p.uae || ""), String(p.turmaAfa || "")
            ]),
            aligns: ["left", "left", "left", "center"],
            widths: [46, 22, 20, 12],
            source: t("srcRoster", "Relação nominal do módulo QT F-39")
          }
        });
      }
    } else if (rs.source === "cards") {
      out.push({ section: "tecnica", spec: cardsTable(selectedCards()) });
    } else if (rs.source === "portfolio") {
      const cards = getCardsPool();
      const done = cards.filter(c => /conclu|done|final/i.test(String(c.stage || c.list || c.status || ""))).length;
      out.push({
        section: "premissas",
        spec: {
          caption: t("tblPortfolio", "Indicadores consolidados do portfólio"),
          header: [t("colIndicator", "Indicador"), t("colValue", "Valor")],
          rows: [
            [t("kTotal", "Atividades no portfólio"), String(cards.length)],
            [t("kDone", "Atividades concluídas"), String(done)],
            [t("kOpen", "Atividades em aberto"), String(cards.length - done)],
            [t("kProgress", "Percentual de conclusão"), `${cards.length ? Math.round((done / cards.length) * 100) : 0}%`]
          ],
          aligns: ["left", "right"],
          widths: [68, 32],
          source: t("srcPortfolio", "Painel do projeto")
        }
      });
    }
    return out;
  }

  /* ==========================================================================
     5. GALERIA DE VISUAIS
     ========================================================================== */

  /* Garante o módulo de exportação do QT (lazy) antes da galeria de visuais. */
  let qtExportPending = false;
  function ensureQtExport() {
    if (window.MyPlanQtPlanningExport || qtExportPending) return;
    const U = window.MyPlanUtils;
    if (!U || typeof U.loadLazyModule !== "function") return;
    qtExportPending = true;
    U.loadLazyModule("qtExport").then(() => {
      qtExportPending = false;
      if (window.MyPlanQtPlanningExport && hostId && document.getElementById(hostId)) render();
    }).catch(() => { qtExportPending = false; });
  }

  function availableVisuals() {
    if (rs.source === "qt") {
      ensureQtExport();
      const Exp = window.MyPlanQtPlanningExport;
      const list = (Exp && Array.isArray(Exp.REPORT_VISUALS)) ? Exp.REPORT_VISUALS : [];
      const extra = [
        { id: "timeline", label: t("vTimeline", "Linha do tempo de marcos (2026 → Biposto/A-29 → 2ª Base → Frota Plena)"), caption: t("vTimelineCap", "Marcos do programa ao longo do horizonte analisado") },
        { id: "base2split", label: t("vBase2", "2ª Base — divisão 50/50 do efetivo"), caption: t("vBase2Cap", "Repartição do efetivo entre as duas bases de F-39") }
      ];
      return [...list.map(v => ({ id: v.id, label: v.label, caption: v.caption })), ...extra];
    }
    if (rs.source === "cards" || rs.source === "portfolio") {
      return [
        { id: "ganttVisual", label: t("vGantt", "Linha do tempo visual das atividades"), caption: t("vGanttCap", "Distribuição temporal das atividades selecionadas") },
        { id: "statusChart", label: t("vStatus", "Status, progresso e distribuição"), caption: t("vStatusCap", "Situação das atividades por lista e progresso") },
        { id: "travelChart", label: t("vTravel", "Viagens por localidade e responsável"), caption: t("vTravelCap", "Consolidação de viagens e diárias") }
      ];
    }
    return [];
  }

  /* ---------- Renderizadores próprios (fundo branco, 1600 px, scale 2) ---------- */
  function makeCanvas(w = 1600, h = 760) {
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, w, h);
    ctx.textBaseline = "alphabetic";
    return { cv, ctx, w, h };
  }

  function renderTimelinePng(sim) {
    const { cv, ctx, w, h } = makeCanvas(1600, 520);
    const marks = [
      { year: sim.years[0], label: t("mStart", "Início do horizonte") },
      { year: sim.actualFirstA29Year || sim.effectivePfoYear, label: t("mBiposto", "Biposto / A-29") },
      { year: sim.secondBase.openingYear || null, label: t("mBase2", "2ª Base") },
      { year: sim.years[sim.years.length - 1], label: t("mFullFleet", "Frota plena") }
    ].filter(m => m.year);

    const padL = 120;
    const padR = 120;
    const y = 300;
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(w - padR, y);
    ctx.stroke();

    const span = Math.max(1, marks.length - 1);
    marks.forEach((m, i) => {
      const x = padL + ((w - padL - padR) * i) / span;
      ctx.fillStyle = "#1D4ED8";
      ctx.beginPath();
      ctx.arc(x, y, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#111827";
      ctx.textAlign = "center";
      ctx.font = "800 40px 'Outfit', Arial, sans-serif";
      ctx.fillText(String(m.year), x, y - 48);
      ctx.font = "600 26px 'Outfit', Arial, sans-serif";
      ctx.fillText(m.label, x, y + 70);
    });
    ctx.fillStyle = "#111827";
    ctx.textAlign = "left";
    ctx.font = "800 34px 'Outfit', Arial, sans-serif";
    ctx.fillText(t("vTimelineTitle", "Marcos do programa F-39"), padL, 90);
    return cv.toDataURL("image/png");
  }

  function renderBase2SplitPng(sim) {
    const { cv, ctx, w } = makeCanvas(1600, 620);
    const last = sim.f39Yearly[sim.f39Yearly.length - 1];
    const total = last ? last.totalPilots : 0;
    const half = Math.floor(total / 2);
    const data = [
      { label: t("base1", "1ª Base"), value: half, color: "#1D4ED8" },
      { label: t("base2", "2ª Base"), value: total - half, color: "#0D9488" }
    ];
    ctx.fillStyle = "#111827";
    ctx.textAlign = "left";
    ctx.font = "800 34px 'Outfit', Arial, sans-serif";
    ctx.fillText(t("vBase2Title", "Repartição do efetivo entre as bases de F-39"), 110, 80);

    const max = Math.max(1, ...data.map(d => d.value));
    data.forEach((d, i) => {
      const bw = ((w - 420) * d.value) / max;
      const by = 190 + i * 160;
      ctx.fillStyle = d.color;
      ctx.fillRect(300, by, Math.max(4, bw), 96);
      ctx.fillStyle = "#111827";
      ctx.font = "700 32px 'Outfit', Arial, sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(d.label, 270, by + 62);
      ctx.textAlign = "left";
      ctx.fillText(String(d.value), 320 + Math.max(4, bw), by + 62);
    });
    return cv.toDataURL("image/png");
  }

  function renderCardsStatusPng(cards) {
    const { cv, ctx, w, h } = makeCanvas(1600, 720);
    const groups = new Map();
    cards.forEach(c => {
      const k = String(c.stage || c.list || c.status || t("noList", "Sem lista"));
      groups.set(k, (groups.get(k) || 0) + 1);
    });
    const data = [...groups.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
    ctx.fillStyle = "#111827";
    ctx.textAlign = "left";
    ctx.font = "800 34px 'Outfit', Arial, sans-serif";
    ctx.fillText(t("vStatusTitle", "Distribuição das atividades por lista"), 110, 80);
    const max = Math.max(1, ...data.map(d => d[1]));
    const colors = ["#1D4ED8", "#0D9488", "#D97706", "#7C3AED", "#DC2626", "#0EA5E9", "#475569", "#059669", "#B45309", "#4338CA"];
    data.forEach((d, i) => {
      const by = 150 + i * Math.max(42, (h - 220) / Math.max(1, data.length));
      const bw = ((w - 620) * d[1]) / max;
      ctx.fillStyle = colors[i % colors.length];
      ctx.fillRect(420, by, Math.max(4, bw), 34);
      ctx.fillStyle = "#111827";
      ctx.font = "600 24px 'Outfit', Arial, sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(String(d[0]).slice(0, 34), 400, by + 26);
      ctx.textAlign = "left";
      ctx.fillText(String(d[1]), 436 + Math.max(4, bw), by + 26);
    });
    return cv.toDataURL("image/png");
  }

  function renderCardsTimelinePng(cards) {
    const { cv, ctx, w, h } = makeCanvas(1600, 760);
    const rows = cards
      .filter(c => c.start || c.startDate)
      .slice(0, 18)
      .map(c => ({
        title: String(c.title || c.name || "—"),
        s: new Date(c.start || c.startDate).getTime(),
        e: new Date(c.end || c.due || c.endDate || c.start || c.startDate).getTime()
      }))
      .filter(r => Number.isFinite(r.s));
    ctx.fillStyle = "#111827";
    ctx.textAlign = "left";
    ctx.font = "800 34px 'Outfit', Arial, sans-serif";
    ctx.fillText(t("vGanttTitle", "Linha do tempo das atividades"), 110, 80);
    if (!rows.length) return cv.toDataURL("image/png");
    const min = Math.min(...rows.map(r => r.s));
    const max = Math.max(...rows.map(r => Math.max(r.e, r.s + 86400000)));
    const padL = 520;
    rows.forEach((r, i) => {
      const by = 140 + i * Math.max(30, (h - 200) / rows.length);
      const x1 = padL + ((w - padL - 80) * (r.s - min)) / Math.max(1, max - min);
      const x2 = padL + ((w - padL - 80) * (Math.max(r.e, r.s + 86400000) - min)) / Math.max(1, max - min);
      ctx.fillStyle = "#1D4ED8";
      ctx.fillRect(x1, by, Math.max(6, x2 - x1), 22);
      ctx.fillStyle = "#111827";
      ctx.font = "600 22px 'Outfit', Arial, sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(r.title.slice(0, 44), padL - 20, by + 18);
    });
    return cv.toDataURL("image/png");
  }

  function renderVisual(id) {
    if (rs.source === "qt") {
      const sim = getQtSim(rs.qt.scenarioId);
      if (!sim) return null;
      const years = getQtHorizonYears(sim);
      if (id === "timeline") return renderTimelinePng(sim);
      if (id === "base2split") return renderBase2SplitPng(sim);
      const Exp = window.MyPlanQtPlanningExport;
      if (Exp && typeof Exp.renderReportVisual === "function") return Exp.renderReportVisual(id, sim, years);
      return null;
    }
    const cards = rs.source === "cards" ? selectedCards() : getCardsPool();
    if (id === "statusChart") return renderCardsStatusPng(cards);
    if (id === "ganttVisual") return renderCardsTimelinePng(cards);
    if (id === "travelChart") return renderCardsStatusPng(cards);
    return null;
  }

  function ensureVisualPreviews() {
    availableVisuals().forEach(v => {
      if (rs.visuals[v.id] && !rs.visualPreviews[v.id]) {
        const png = renderVisual(v.id);
        if (png) rs.visualPreviews[v.id] = png;
      }
    });
  }

  /** Origem dos dados — uma única linha "Fonte:" por figura ou tabela. */
  function dataSourceLabel() {
    if (rs.source === "qt") return t("srcEngine", "Motor de planejamento QT F-39 (Ziza)");
    if (rs.source === "cards") return t("srcCards", "Painel de atividades do projeto");
    if (rs.source === "portfolio") return t("srcPortfolio", "Painel do projeto");
    return "";
  }

  /** Figuras que entrarão no documento, com rótulo já numerado. */
  function collectFigures() {
    const out = [];
    const src = dataSourceLabel();
    availableVisuals().forEach(v => {
      if (!rs.visuals[v.id]) return;
      const dataUrl = rs.visualPreviews[v.id] || renderVisual(v.id);
      if (!dataUrl) return;
      rs.visualPreviews[v.id] = dataUrl;
      /* A legenda descreve o gráfico; a "Fonte:" traz a origem dos dados —
         nunca o nome do próprio gráfico, que duplicaria a legenda. */
      out.push({ id: v.id, section: "tecnica", caption: v.caption || v.label, chartName: v.label, dataUrl, source: src });
    });
    rs.customImages.forEach(img => {
      if (!img.dataUrl) return;
      out.push({
        id: `own:${img.id}`,
        section: img.section || "tecnica",
        caption: img.caption || t("ownImage", "Imagem fornecida pelo usuário"),
        chartName: img.caption || t("ownImage", "Imagem fornecida pelo usuário"),
        dataUrl: img.dataUrl,
        source: ""
      });
    });
    return out;
  }

  /* ==========================================================================
     6. MONTAGEM DO SPEC E DO RASCUNHO
     ========================================================================== */

  function activeSections() {
    return rs.sections.filter(s => s.on);
  }

  function activeAnalysisSubs() {
    return rs.analysisSubs.filter(s => s.on);
  }

  /** Rótulos `Figura N` / `Tabela N` na ordem real de inserção no documento. */
  function computeVisualLabels() {
    const figures = collectFigures();
    const tables = collectTables();
    const labels = [];
    figures.forEach((f, i) => labels.push({
      label: `Figura ${i + 1}`, caption: f.caption, section: f.section,
      kind: "figure", visualId: f.id, chartName: f.chartName || f.caption
    }));
    tables.forEach((tb, i) => labels.push({
      label: `Tabela ${i + 1}`, caption: tb.spec.caption, section: tb.section, kind: "table"
    }));
    return labels;
  }

  /** Id do parágrafo de análise que acompanha cada figura. */
  function figureDraftId(visualId) {
    return `figura:${visualId}`;
  }

  /** Resumo numérico de uma figura, para a IA e para o rascunho determinístico. */
  function figureFacts(visualId) {
    const ctx = aiDataContext();
    const f39 = Array.isArray(ctx.f39PorAno) ? ctx.f39PorAno : [];
    const f5 = Array.isArray(ctx.f5PorAno) ? ctx.f5PorAno : [];
    if (!f39.length && !f5.length) return null;
    const first = f39[0], last = f39[f39.length - 1];
    if (visualId === "chartRank" || visualId === "chart_rank") {
      const tenFirst = last ? (Number(last.postos["1T"]) || 0) + (Number(last.postos["2T"]) || 0) + (Number(last.postos.TEN) || 0) : 0;
      return {
        tipo: "postos",
        de: first ? first.total : 0, para: last ? last.total : 0,
        anoIni: first ? first.ano : "", anoFim: last ? last.ano : "",
        tenentesFim: tenFirst, tetoFim: last ? last.tetoLogistico : 0
      };
    }
    if (visualId === "chartF5" || visualId === "chart_f5") {
      const drenados = f5.reduce((s, r) => s + (Number(r.drenados) || 0), 0);
      const pfos = f5.reduce((s, r) => s + (Number(r.pfosSugeridos) || 0), 0);
      const saidas = f5.reduce((s, r) => s + (Number(r.saidasNaturais) || 0), 0);
      const pior = f5.reduce((w, r) => ((r.ativos - r.qtAlvo) < (w ? w.ativos - w.qtAlvo : Infinity) ? r : w), null);
      return {
        tipo: "f5", drenados, pfos, saidas,
        anoCritico: pior ? pior.ano : "", saldoCritico: pior ? pior.ativos - pior.qtAlvo : 0
      };
    }
    if (visualId === "chartOrigin" || visualId === "chart_origin") {
      return { tipo: "origem", entradaA29: ctx.entradaA29, horizonte: ctx.horizonte };
    }
    if (visualId === "timeline") {
      return { tipo: "marcos", entradaA29: ctx.entradaA29, segundaBase: ctx.segundaBase, horizonte: ctx.horizonte };
    }
    if (visualId === "base2split") {
      return { tipo: "base2", segundaBase: ctx.segundaBase, totalFim: last ? last.total : 0 };
    }
    return { tipo: "generico", horizonte: ctx.horizonte, totalFim: last ? last.total : 0 };
  }

  function draftFor(sectionId) {
    const d = rs.draft[sectionId];
    return d && typeof d === "object" ? d : { paragraphs: [], alineas: [] };
  }

  function aiDataContext() {
    if (rs.source === "qt") {
      const sim = getQtSim(rs.qt.scenarioId);
      if (!sim) return {};
      const years = getQtHorizonYears(sim);
      return {
        cenario: sim.scenario.name,
        horizonte: `${years[0]}–${years[years.length - 1]}`,
        entradaA29: sim.actualFirstA29Year || sim.effectivePfoYear,
        atrasoBiposto: sim.scenario.bipostoDelayYears,
        segundaBase: sim.secondBase.openingYear || null,
        f39PorAno: sim.f39Yearly.filter(r => years.includes(r.year)).map(r => ({
          ano: r.year, total: r.totalPilots, postos: r.byRank,
          ingressos: r.intakeTotal, tetoLogistico: r.fleet.qtMaxSupported
        })),
        f5PorAno: sim.f5Yearly.filter(r => years.includes(r.year)).map(r => ({
          ano: r.year, ativos: r.activeCount, saidasNaturais: r.naturalExits,
          drenados: r.drainedToF39, pfosSugeridos: r.suggestedPfos, qtAlvo: r.qtTarget
        })),
        gargalos: (sim.bottlenecks || []).length,
        turmasPuladas: sim.skippedTurmas || []
      };
    }
    if (rs.source === "cards") {
      return {
        atividades: selectedCards().slice(0, 120).map(c => ({
          titulo: c.title || c.name, responsavel: c.owner || c.responsible,
          inicio: c.start || c.startDate, prazo: c.end || c.due || c.endDate,
          lista: c.stage || c.list || c.status, prioridade: c.priority,
          observacoes: String(c.notes || c.description || "").slice(0, 600)
        }))
      };
    }
    if (rs.source === "portfolio") {
      const cards = getCardsPool();
      return { totalAtividades: cards.length, listas: uniqueValues(c => c.stage || c.list) };
    }
    return { tema: rs.free.subject, notas: rs.free.notes };
  }

  function docTitle() {
    if (rs.source === "qt") return t("titleQt", "Projeção do QT do F-39 e Impacto no F-5");
    if (rs.source === "cards") return t("titleCards", "Relatório de Atividades Selecionadas");
    if (rs.source === "portfolio") return t("titlePortfolio", "Panorama do Projeto");
    return rs.free.subject || t("titleFree", "Parecer Técnico");
  }

  /** Converte o estado completo no `spec` consumido por server/docx-builder.js. */
  function buildSpec() {
    const blocks = [];
    const figures = collectFigures();
    const tables = collectTables();
    const usedFigures = new Set();
    const usedTables = new Set();

    function emitVisualsFor(sectionKey) {
      figures.forEach((f, i) => {
        if (f.section === sectionKey && !usedFigures.has(i)) {
          usedFigures.add(i);
          blocks.push({ kind: "figure", caption: f.caption, dataUrl: f.dataUrl, source: f.source });
          /* Logo abaixo da figura vem a sua leitura analítica, própria dela. */
          draftFor(figureDraftId(f.id)).paragraphs.forEach(p => blocks.push({ kind: "paragraph", text: p }));
        }
      });
      tables.forEach((tb, i) => {
        if (tb.section === sectionKey && !usedTables.has(i)) {
          usedTables.add(i);
          blocks.push({ kind: "table", ...tb.spec });
        }
      });
    }

    activeSections().forEach(sec => {
      blocks.push({ kind: "heading", level: 1, text: sec.title });
      const d = draftFor(sec.id);

      if (sec.kind === "refs") {
        const refs = rs.references.filter(Boolean);
        if (refs.length) blocks.push({ kind: "alineas", items: refs });
        else blocks.push({ kind: "paragraph", text: t("noRefs", "Não há referências registradas para este documento.") });
        return;
      }

      if (sec.kind === "acronyms") {
        /* Siglas geradas automaticamente varrendo o TEXTO FINAL do relatório. */
        blocks.push({ kind: "acronyms", items: collectAcronyms() });
        return;
      }

      if (sec.kind === "analysis") {
        d.paragraphs.forEach(p => blocks.push({ kind: "paragraph", text: p }));
        activeAnalysisSubs().forEach(sub => {
          blocks.push({ kind: "heading", level: 2, text: sub.title });
          const ds = draftFor(`analise:${sub.id}`);
          ds.paragraphs.forEach(p => blocks.push({ kind: "paragraph", text: p }));
          emitVisualsFor(sub.id);
          if (ds.alineas.length) blocks.push({ kind: "alineas", items: ds.alineas });
        });
        return;
      }

      if (sec.kind === "alineas") {
        d.paragraphs.forEach(p => blocks.push({ kind: "paragraph", text: p }));
        if (d.alineas.length) blocks.push({ kind: "alineas", items: d.alineas });
        else if (!d.paragraphs.length) blocks.push({ kind: "paragraph", text: t("pendingAi", "Conteúdo a ser gerado pela IA ou preenchido na revisão.") });
        return;
      }

      d.paragraphs.forEach(p => blocks.push({ kind: "paragraph", text: p }));
      if (!d.paragraphs.length) blocks.push({ kind: "paragraph", text: t("pendingAi", "Conteúdo a ser gerado pela IA ou preenchido na revisão.") });
      emitVisualsFor(sec.id);
    });

    /* Qualquer figura ou tabela sem seção de destino vai para os anexos. */
    const leftoverFigures = figures.filter((_, i) => !usedFigures.has(i));
    const leftoverTables = tables.filter((_, i) => !usedTables.has(i));
    if (leftoverFigures.length || leftoverTables.length) {
      const hasAnexos = activeSections().some(s => s.kind === "text" && s.id === "anexos");
      if (!hasAnexos) blocks.push({ kind: "heading", level: 1, text: t("secAttachments", "ANEXOS / APÊNDICES") });
      leftoverFigures.forEach(f => {
        blocks.push({ kind: "figure", caption: f.caption, dataUrl: f.dataUrl, source: f.source });
        draftFor(figureDraftId(f.id)).paragraphs.forEach(p => blocks.push({ kind: "paragraph", text: p }));
      });
      leftoverTables.forEach(tb => blocks.push({ kind: "table", ...tb.spec }));
    }

    return {
      title: docTitle(),
      fileName: docTitle(),
      source: rs.source,
      meta: {
        orgTop: rs.meta.orgTop,
        orgUnit: rs.meta.orgUnit,
        docType: rs.meta.docType,
        docNumber: rs.meta.docNumber,
        place: rs.meta.place,
        date: rs.meta.date,
        logoDataUrl: rs.meta.logoMode === "none" ? "" : rs.meta.logoDataUrl,
        classification: rs.meta.classification,
        signature: rs.meta.signature
      },
      blocks
    };
  }

  /** Texto corrido de todo o documento, base para extrair as siglas. */
  function fullDraftText() {
    const parts = [];
    activeSections().forEach(sec => {
      parts.push(sec.title);
      const d = draftFor(sec.id);
      parts.push(...d.paragraphs, ...d.alineas);
      if (sec.kind === "analysis") {
        activeAnalysisSubs().forEach(sub => {
          parts.push(sub.title);
          const ds = draftFor(`analise:${sub.id}`);
          parts.push(...ds.paragraphs, ...ds.alineas);
        });
      }
    });
    collectTables().forEach(tb => {
      parts.push(tb.spec.caption, ...(tb.spec.header || []));
      (tb.spec.rows || []).forEach(r => parts.push(...r.map(String)));
    });
    collectFigures().forEach(f => {
      parts.push(f.caption, f.source);
      parts.push(...draftFor(figureDraftId(f.id)).paragraphs);
    });
    rs.references.forEach(r => parts.push(r));
    return parts.filter(Boolean).join("\n");
  }

  /* Glossário espelhado de server/docx-builder.js (o servidor é a referência). */
  const ACRONYM_GLOSSARY = {
    "A-29": "Aeronave de treinamento avançado e ataque leve Super Tucano",
    AFA: "Academia da Força Aérea",
    ANV: "Aeronave",
    CL: "Coronel",
    CMT: "Comandante",
    CP: "Capitão",
    "F-39": "Aeronave de caça multimissão Gripen",
    "F-5": "Aeronave de caça F-5",
    "F-5M": "Aeronave de caça F-5 modernizada",
    GAV: "Grupo de Aviação",
    GAVCA: "Grupo de Aviação de Caça",
    GDA: "Grupo de Defesa Aérea",
    MJ: "Major",
    OP: "Oficial de Operações",
    PFO: "Piloto Formado Operacional",
    QOAv: "Quadro de Oficiais Aviadores",
    QT: "Quadro de Tripulantes",
    TC: "Tenente-Coronel",
    TMPP: "Tempo Mínimo de Permanência no Posto",
    UAe: "Unidade Aérea",
    "1T": "Primeiro-Tenente",
    "2T": "Segundo-Tenente"
  };

  function collectAcronyms() {
    const text = fullDraftText();
    const found = new Map();
    Object.keys(ACRONYM_GLOSSARY).forEach(term => {
      const safe = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`(^|[^A-Za-z0-9-])${safe}([^A-Za-z0-9-]|$)`).test(text)) {
        found.set(term, ACRONYM_GLOSSARY[term]);
      }
    });
    rs.extraAcronyms.forEach(it => {
      if (it && it.term && it.meaning) found.set(String(it.term), String(it.meaning));
    });
    return [...found.entries()]
      .map(([term, meaning]) => ({ term, meaning }))
      .sort((a, b) => a.term.localeCompare(b.term, "pt-BR"));
  }

  /* ==========================================================================
     7. DITADO DE VOZ DAS DIRETRIZES
     --------------------------------------------------------------------------
     O campo "Diretrizes livres" não tem limite de caracteres: o usuário pode
     digitar à vontade ou ditar, e a transcrição é ACRESCENTADA ao que já existe.
     ========================================================================== */

  let voiceRecorder = null;
  let voiceChunks = [];
  let voiceStream = null;
  let voiceTimer = null;

  function voiceRowHtml() {
    const rec = rs.voice.recording;
    const label = rec
      ? `${t("voiceStop", "Parar")} ${fmtClock(rs.voice.seconds)}`
      : t("voiceRec", "Gravar diretrizes por voz");
    return `
      <button type="button" class="btn ghost small${rec ? " is-rec" : ""}" id="rsBtnVoice"
        aria-pressed="${rec ? "true" : "false"}"
        title="${esc(t("voiceHint", "Dite as diretrizes: a fala é transcrita e acrescentada ao campo acima."))}">
        ${ico(rec ? "stop" : "mic", 14)} ${esc(label)}
      </button>
      <span class="rs-voice-count">${esc(t("voiceChars", "{n} caracteres · sem limite", { n: rs.ai.guidelines.length }))}</span>
      ${rs.voice.status ? `<span class="rs-voice-status">${esc(rs.voice.status)}</span>` : ""}
    `;
  }

  /** Redesenha só a barra de voz: um render() completo tiraria o foco do campo. */
  function renderVoiceRow() {
    const host = hostId ? document.getElementById(hostId) : document;
    const row = host && host.querySelector ? host.querySelector("#rsVoiceRow") : null;
    if (!row) return;
    row.innerHTML = voiceRowHtml();
    const btn = row.querySelector("#rsBtnVoice");
    if (btn) btn.onclick = () => toggleVoiceRecording();
  }

  function pickVoiceMime() {
    if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return "";
    return [
      "audio/webm;codecs=opus", "audio/webm",
      "audio/mp4;codecs=mp4a.40.2", "audio/mp4",
      "audio/ogg;codecs=opus", "audio/ogg"
    ].find(m => MediaRecorder.isTypeSupported(m)) || "";
  }

  function stopVoiceTimer() {
    if (voiceTimer) { clearInterval(voiceTimer); voiceTimer = null; }
  }

  function releaseVoiceStream() {
    try { if (voiceStream) voiceStream.getTracks().forEach(tr => tr.stop()); } catch { /* ignora */ }
    voiceStream = null;
  }

  async function toggleVoiceRecording() {
    if (rs.voice.recording) {
      try { if (voiceRecorder && voiceRecorder.state === "recording") voiceRecorder.stop(); } catch { /* ignora */ }
      return;
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function" || typeof MediaRecorder === "undefined") {
      rs.voice.status = t("voiceNoMic", "Microfone indisponível neste navegador. Digite as diretrizes no campo acima.");
      renderVoiceRow();
      return;
    }
    try {
      voiceStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
    } catch (err) {
      rs.voice.status = `${t("voiceDenied", "Permissão de microfone negada.")} ${err && err.message ? err.message : ""}`.trim();
      renderVoiceRow();
      return;
    }
    voiceChunks = [];
    const mime = pickVoiceMime();
    try {
      voiceRecorder = window.MyPlanRecGuard?.makeRecorder ? window.MyPlanRecGuard.makeRecorder(voiceStream, mime) : (mime ? new MediaRecorder(voiceStream, { mimeType: mime }) : new MediaRecorder(voiceStream));
    } catch {
      releaseVoiceStream();
      rs.voice.status = t("voiceNoMic", "Microfone indisponível neste navegador. Digite as diretrizes no campo acima.");
      renderVoiceRow();
      return;
    }
    voiceRecorder.ondataavailable = ev => { if (ev.data && ev.data.size > 0) voiceChunks.push(ev.data); };
    voiceRecorder.onstop = async () => {
      stopVoiceTimer();
      releaseVoiceStream();
      rs.voice.recording = false;
      const cleanMime = String((voiceRecorder && voiceRecorder.mimeType) || mime || "audio/webm").split(";")[0].trim() || "audio/webm";
      const blob = new Blob(voiceChunks, { type: cleanMime });
      voiceChunks = [];
      if (!blob.size || blob.size < 400) {
        rs.voice.status = t("voiceTooShort", "Áudio muito curto ou mudo. Verifique o microfone e grave de novo.");
        renderVoiceRow();
        return;
      }
      rs.voice.status = t("voiceTranscribing", "Transcrevendo...");
      renderVoiceRow();
      try {
        const dataUrl = await blobToDataUrl(blob);
        const resp = await fetch("/api/ai/transcribe", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ audio: dataUrl })
        });
        const out = await resp.json().catch(() => ({}));
        if (resp.status === 412) throw new Error(t("voiceNoKey", "Configure a chave Gemini na Central de Integrações para transcrever voz."));
        if (!resp.ok || !out.ok) throw new Error(out.message || out.error || t("voiceFail", "Não foi possível transcrever o áudio."));
        const transcript = String(out.transcript || "").trim();
        if (!transcript) throw new Error(out.warning || t("voiceTooShort", "Áudio muito curto ou mudo. Verifique o microfone e grave de novo."));
        /* Acrescenta ao que já estava escrito, nunca sobrescreve. */
        rs.ai.guidelines = rs.ai.guidelines ? `${rs.ai.guidelines.replace(/\s+$/, "")}\n${transcript}` : transcript;
        const host = hostId ? document.getElementById(hostId) : document;
        const ta = host && host.querySelector ? host.querySelector("#rsAiGuidelines") : null;
        if (ta) { ta.value = rs.ai.guidelines; ta.scrollTop = ta.scrollHeight; }
        rs.voice.status = t("voiceAdded", "Transcrição acrescentada às diretrizes.");
      } catch (err) {
        rs.voice.status = (err && err.message) || t("voiceFail", "Não foi possível transcrever o áudio.");
      }
      renderVoiceRow();
    };
    voiceRecorder.start(1000);
    window.MyPlanRecGuard?.attach(voiceRecorder, voiceStream, { source: "report", autoDone: true });
    rs.voice.recording = true;
    rs.voice.seconds = 0;
    rs.voice.status = t("voiceRecording", "Gravando... fale as diretrizes e toque em Parar.");
    renderVoiceRow();
    stopVoiceTimer();
    voiceTimer = setInterval(() => {
      rs.voice.seconds += 1;
      renderVoiceRow();
    }, 1000);
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result || ""));
      fr.onerror = () => reject(new Error("read_error"));
      fr.readAsDataURL(blob);
    });
  }

  /* ==========================================================================
     8. IA
     ========================================================================== */

  /** O que a IA deve dizer em cada seção — nunca o mesmo texto duas vezes. */
  const SECTION_BRIEF = {
    objetivo: () => t("briefObjetivo", "Declare, em um único parágrafo e em uma só frase de abertura, a finalidade do documento e o que ele entrega ao destinatário. Não antecipe números nem conclusões."),
    fato: () => t("briefFato", "Narre o que motivou o estudo: a demanda, a lacuna ou a decisão pendente, com a sua origem e o seu prazo. Não repita o objetivo nem apresente a análise."),
    analise: () => t("briefAnalise", "Apenas apresente como a análise foi organizada e qual método foi usado. Uma ou duas frases: o conteúdo técnico fica nas subseções."),
    parecer: () => t("briefParecer", "Emita o juízo técnico e liste as recomendações em alíneas acionáveis, cada uma com responsável ou prazo quando houver. Não reapresente dados já expostos."),
    conclusao: () => t("briefConclusao", "Feche o documento ligando o objetivo ao resultado encontrado e ao encaminhamento proposto. Não introduza dado novo nem repita o parecer palavra por palavra."),
    anexos: () => t("briefAnexos", "Liste e descreva brevemente o que está anexado e para que serve.")
  };

  const SUB_BRIEF = {
    contexto: () => t("briefContexto", "Situe o leitor: cenário atual, atores envolvidos e o que já foi decidido antes deste documento."),
    premissas: () => t("briefPremissas", "Explique cada premissa adotada e por que ela é razoável, citando a Tabela de premissas pelo rótulo exato."),
    tecnica: () => t("briefTecnica", "Faça a leitura técnica dos números: comportamento das séries, pontos de inflexão e o que eles significam na prática."),
    cronograma: () => t("briefCronograma", "Percorra os marcos no tempo, o encadeamento entre eles e os riscos de atraso."),
    impacto: () => t("briefImpacto", "Quantifique as consequências e compare cenários alternativos, indicando o que muda em cada um.")
  };

  function aiSectionList() {
    const out = [];
    activeSections().forEach(sec => {
      if (sec.kind === "acronyms" || sec.kind === "refs") return;
      if (sec.kind === "analysis") {
        out.push({ id: sec.id, title: sec.title, hint: SECTION_BRIEF.analise() });
        activeAnalysisSubs().forEach(sub => {
          const brief = SUB_BRIEF[sub.id] ? SUB_BRIEF[sub.id]() : sub.title;
          out.push({ id: `analise:${sub.id}`, title: sub.title, hint: brief });
        });
        return;
      }
      const brief = SECTION_BRIEF[sec.id] ? SECTION_BRIEF[sec.id]() : sec.title;
      out.push({ id: sec.id, title: sec.title, hint: brief });
    });

    /* Um parágrafo de leitura para CADA gráfico, citando a sua Figura. */
    if (rs.ai.explainVisuals) {
      computeVisualLabels().filter(l => l.kind === "figure").forEach(l => {
        out.push({
          id: figureDraftId(l.visualId),
          title: `${l.label} — ${l.chartName}`,
          hint: t("briefFigura",
            "Leia a {label} ({nome}): diga o que o gráfico mostra, cite a {label} pelo rótulo exato, aponte a tendência, o ponto de inflexão e o que isso exige de decisão. Exclusivo desta figura, sem repetir outra seção.",
            { label: l.label, nome: l.chartName })
        });
      });
    }
    return out;
  }

  async function requestAiDraft(onlySectionId, quickInstruction) {
    const all = aiSectionList();
    const sections = onlySectionId ? all.filter(s => s.id === onlySectionId) : all;
    if (!sections.length) return;
    rs.ai.loading = true;
    rs.busy = true;
    render();
    try {
      const res = await fetch("/api/reports/draft-ai", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: rs.source,
          title: docTitle(),
          docType: rs.meta.docType,
          subject: rs.source === "free" ? `${rs.free.subject}\n${rs.free.notes}` : docTitle(),
          tone: rs.ai.tone,
          depth: rs.ai.depth,
          guidelines: rs.ai.guidelines,
          /* Campo próprio: a instrução rápida nunca disputa espaço com as
             diretrizes livres — cada uma tem o seu limite de 120.000. */
          quickInstruction: String(quickInstruction || ""),
          sections,
          visuals: rs.ai.explainVisuals ? computeVisualLabels() : [],
          data: aiDataContext(),
          attachments: rs.source === "free" ? rs.free.files.map(f => f.dataUrl).filter(Boolean).slice(0, 6) : []
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || t("aiFail", "Falha ao gerar o rascunho com IA."));
      rs.ai.usedFallback = Boolean(data.usedFallback);
      rs.ai.reason = String(data.reason || "");
      (Array.isArray(data.sections) ? data.sections : []).forEach(sec => {
        rs.draft[sec.id] = {
          paragraphs: Array.isArray(sec.paragraphs) ? sec.paragraphs : [],
          alineas: Array.isArray(sec.alineas) ? sec.alineas : []
        };
      });
      /* Seção que a IA não respondeu nunca fica vazia nem com texto de outra. */
      applyDeterministicDraft(sections, { force: Boolean(data.usedFallback) && Boolean(onlySectionId) });
      if (data.usedFallback) {
        toast(data.reason === "no_gemini_key"
          ? t("aiNoKey", "Gemini não configurado: rascunho determinístico aplicado. Configure a chave na Central de Integrações.")
          : t("aiFallback", "IA indisponível agora: rascunho determinístico aplicado."));
      } else {
        toast(onlySectionId
          ? t("aiSectionOk", "Seção regerada com IA.")
          : t("aiOk", "Rascunho gerado com IA."));
      }
    } catch (err) {
      applyDeterministicDraft(sections, { force: Boolean(onlySectionId) });
      toast(err.message || t("aiFail", "Falha ao gerar o rascunho com IA."));
    } finally {
      rs.ai.loading = false;
      rs.busy = false;
      render();
    }
  }

  /** Leitura determinística de UMA figura, citando o seu rótulo `Figura N`. */
  function deterministicFigureText(label) {
    const f = figureFacts(label.visualId) || {};
    if (f.tipo === "postos") {
      return t("detFigRank",
        "A {label} mostra a composição do quadro por posto ao longo do horizonte: o efetivo sai de {de} e chega a {para} pilotos em {anoFim}, dos quais {ten} são Tenentes formados pela esteira do A-29. O teto logístico do mesmo ano é de {teto} pilotos, e a distância entre a curva de efetivo e esse teto é a margem disponível para absorver atrasos.",
        { label: label.label, de: f.de, para: f.para, anoFim: f.anoFim, ten: f.tenentesFim, teto: f.tetoFim });
    }
    if (f.tipo === "f5") {
      return t("detFigF5",
        "A {label} isola o efeito da implantação sobre o F-5: no período, {dren} pilotos são transferidos ao F-39 e {said} deixam a frota por saída natural, exigindo {pfos} PFOs de reposição. O ponto mais crítico ocorre em {ano}, quando o saldo frente ao quadro-alvo chega a {saldo}, e é esse ano que dimensiona o esforço de formação.",
        { label: label.label, dren: f.drenados, said: f.saidas, pfos: f.pfos, ano: f.anoCritico, saldo: f.saldoCritico });
    }
    if (f.tipo === "origem") {
      return t("detFigOrigin",
        "A {label} separa a origem dos pilotos que ingressam no F-39 em {h}. Até a entrada efetiva do A-29, em {y}, todo o ingresso vem da transferência de pilotos de F-5, já formados e no posto de Capitão; a partir daí a esteira própria passa a responder pela renovação, e é essa troca de origem que faz surgir o posto de Tenente na frota.",
        { label: label.label, h: f.horizonte, y: f.entradaA29 });
    }
    if (f.tipo === "marcos") {
      return t("detFigTimeline",
        "A {label} encadeia os marcos do programa em {h}: a entrada efetiva do A-29 em {y} e a abertura da 2ª Base em {b}. Atraso em qualquer um deles desloca todos os marcos seguintes, porque a formação de pilotos é sequencial e não admite recuperação no mesmo ano.",
        { label: label.label, h: f.horizonte, y: f.entradaA29, b: f.segundaBase || t("notReached", "não alcançada") });
    }
    if (f.tipo === "base2") {
      return t("detFigBase2",
        "A {label} reparte o efetivo entre as duas bases de F-39 a partir de {b}, premissa de divisão equilibrada. Com {tot} pilotos ao fim do horizonte, cada base opera com cerca de metade do quadro, o que condiciona infraestrutura, instrução e escala de serviço nas duas localidades.",
        { label: label.label, b: f.segundaBase || t("notReached", "não alcançada"), tot: f.totalFim });
    }
    return t("detFigGeneric",
      "A {label} apresenta os dados do período analisado e deve ser lida em conjunto com as tabelas desta seção.",
      { label: label.label });
  }

  /**
   * Rascunho determinístico (sem IA): cada seção recebe um texto PRÓPRIO,
   * derivado do seu papel no documento e dos números do cenário. Nenhuma
   * seção repete o conteúdo de outra.
   */
  function applyDeterministicDraft(sections, opts = {}) {
    const force = Boolean(opts.force);
    const labels = computeVisualLabels();
    const figLabels = labels.filter(l => l.kind === "figure");
    const tblLabels = labels.filter(l => l.kind === "table");
    const listOf = (arr) => arr.map(l => l.label).join(", ");
    const ctx = aiDataContext();
    const guide = String(rs.ai.guidelines || "").trim();
    const deep = rs.ai.depth === "exhaustive" ? 3 : (rs.ai.depth === "complete" ? 2 : 1);

    const qt = rs.source === "qt" && Array.isArray(ctx.f39PorAno) && ctx.f39PorAno.length;
    const first = qt ? ctx.f39PorAno[0] : null;
    const last = qt ? ctx.f39PorAno[ctx.f39PorAno.length - 1] : null;
    const f5 = Array.isArray(ctx.f5PorAno) ? ctx.f5PorAno : [];
    const drained = f5.reduce((s, r) => s + (Number(r.drenados) || 0), 0);
    const pfos = f5.reduce((s, r) => s + (Number(r.pfosSugeridos) || 0), 0);
    const nCards = rs.source === "cards" ? selectedCards().length : getCardsPool().length;
    const assunto = rs.source === "free" ? (rs.free.subject || docTitle()) : docTitle();

    /** Texto base de cada seção, por id. */
    function textsFor(secId) {
      const out = { paragraphs: [], alineas: [] };

      if (secId.startsWith("figura:")) {
        const lb = figLabels.find(l => figureDraftId(l.visualId) === secId);
        if (lb) out.paragraphs.push(deterministicFigureText(lb));
        return out;
      }

      if (secId === "objetivo") {
        out.paragraphs.push(t("detObjetivo",
          "Este documento tem por objetivo apresentar {assunto} e subsidiar a decisão da autoridade competente sobre o tema.",
          { assunto }));
        if (deep > 1 && qt) {
          out.paragraphs.push(t("detObjetivo2",
            "O estudo abrange o horizonte de {h} e considera, de forma integrada, a formação de pilotos, a disponibilidade de aeronaves e o impacto da implantação sobre a frota legada.",
            { h: ctx.horizonte }));
        }
        return out;
      }

      if (secId === "fato") {
        if (qt) {
          out.paragraphs.push(t("detFato",
            "A implantação do F-39 exige quadro de tripulantes formado e estabilizado antes da chegada das aeronaves, e a entrada efetiva do A-29 está prevista para {y}. A ausência de um escalonamento explícito de ingressos torna impossível verificar se a formação acompanha o recebimento da frota, o que motivou a elaboração deste estudo.",
            { y: ctx.entradaA29 }));
        } else if (rs.source === "cards" || rs.source === "portfolio") {
          out.paragraphs.push(t("detFatoCards",
            "O acompanhamento das {n} atividades em curso passou a exigir consolidação formal da situação, dos prazos e dos responsáveis, de modo a permitir decisão tempestiva sobre prioridades e eventuais realocações.",
            { n: nCards }));
        } else {
          out.paragraphs.push(guide || rs.free.notes || t("detFatoFree",
            "O tema foi submetido a este setor para avaliação técnica, não havendo ainda manifestação formal a respeito."));
        }
        return out;
      }

      if (secId === "analise") {
        out.paragraphs.push(t("detAnalise",
          "A análise está organizada em subseções que percorrem o contexto, as premissas adotadas, a leitura técnica dos dados e os impactos decorrentes. Os números apresentados são determinísticos e reproduzíveis a partir das premissas da {tab}.",
          { tab: tblLabels.length ? tblLabels[0].label : t("tblPremises", "Premissas logísticas e de carreira adotadas") }));
        return out;
      }

      if (secId === "analise:contexto") {
        if (qt) {
          out.paragraphs.push(t("detContexto",
            "No início do horizonte, em {ai}, o quadro conta com {a} pilotos, e a frota legada de F-5 permanece como única fonte de pilotos experientes até a maturação da esteira própria de formação. O cenário analisado é \"{c}\".",
            { ai: first.ano, a: first.total, c: ctx.cenario || docTitle() }));
        } else {
          out.paragraphs.push(t("detContextoCards",
            "O escopo considerado reúne {n} atividades distribuídas entre as listas do projeto, com responsáveis e prazos já atribuídos.",
            { n: nCards }));
        }
        return out;
      }

      if (secId === "analise:premissas") {
        out.paragraphs.push(t("detPremissas",
          "As premissas adotadas estão consolidadas na {tab} e foram mantidas constantes em todo o horizonte, de modo que qualquer variação observada nos resultados decorre exclusivamente do escalonamento de ingressos e da disponibilidade de aeronaves, e não de mudança de critério.",
          { tab: tblLabels.length ? tblLabels[0].label : "Tabela 1" }));
        return out;
      }

      if (secId === "analise:tecnica") {
        if (qt) {
          out.paragraphs.push(t("detTecnica",
            "O efetivo do F-39 evolui de {a} pilotos em {ai} para {b} em {af}, com entrada efetiva do A-29 em {y}. Até esse marco, o ingresso é integralmente suprido por pilotos transferidos do F-5; a partir dele, a esteira própria assume a renovação e o quadro passa a contar com Tenentes.",
            { a: first.total, ai: first.ano, b: last.total, af: last.ano, y: ctx.entradaA29 }));
          if (deep > 1 && figLabels.length) {
            out.paragraphs.push(t("detTecnica2",
              "A leitura detalhada de cada gráfico consta das análises que acompanham {list}.",
              { list: listOf(figLabels) }));
          }
        } else {
          out.paragraphs.push(t("detTecnicaCards",
            "A distribuição das atividades por lista e por responsável está consolidada nas tabelas desta seção e permite identificar concentração de carga e riscos de prazo.",
            {}));
        }
        return out;
      }

      if (secId === "analise:cronograma") {
        out.paragraphs.push(qt
          ? t("detCronograma",
            "Os marcos do programa se encadeiam a partir da entrada efetiva do A-29 em {y}, seguida da abertura da 2ª Base em {b}. Por serem sequenciais, atraso em qualquer marco desloca integralmente os posteriores.",
            { y: ctx.entradaA29, b: ctx.segundaBase || t("notReached", "não alcançada") })
          : t("detCronogramaCards",
            "A distribuição temporal das atividades evidencia os períodos de maior concentração de entregas e os intervalos disponíveis para absorção de atrasos.", {}));
        return out;
      }

      if (secId === "analise:impacto") {
        if (qt && f5.length) {
          out.paragraphs.push(t("detImpacto",
            "A transferência acumulada do F-5 para o F-39 soma {d} pilotos no período e exige {p} PFOs de reposição nas unidades aéreas de F-5. O impacto não se limita ao número: o piloto transferido é experiente, enquanto o reposto chega em primeiro ano operacional, o que desloca a curva de experiência da frota legada para baixo.",
            { d: drained, p: pfos }));
        } else {
          out.paragraphs.push(t("detImpactoCards",
            "O impacto consolidado das atividades sobre prazos e responsáveis está demonstrado nas tabelas desta seção.", {}));
        }
        return out;
      }

      if (secId === "parecer") {
        out.paragraphs.push(t("detParecer",
          "Do exposto, conclui-se que o estudo é tecnicamente consistente e que os dados reunidos sustentam as recomendações a seguir.", {}));
        if (qt) {
          out.alineas.push(t("detParecerA", "consolidar o escalonamento de ingressos ora apresentado como referência de planejamento"));
          out.alineas.push(t("detParecerB", "acompanhar anualmente o saldo de pilotos do F-5 frente ao quadro-alvo, revisando o plano de formação de PFOs"));
          out.alineas.push(t("detParecerC", "reavaliar o estudo a cada alteração de data de entrada do A-29 ou de recebimento de aeronaves"));
        } else {
          out.alineas.push(t("detParecerD", "manter o acompanhamento periódico das atividades e dos respectivos responsáveis"));
          out.alineas.push(t("detParecerE", "revisar prazos e prioridades sempre que houver alteração de escopo"));
        }
        if (guide) out.alineas.push(t("detParecerGuide", "observar as diretrizes registradas pelo setor demandante para este documento"));
        return out;
      }

      if (secId === "conclusao") {
        out.paragraphs.push(qt
          ? t("detConclusao",
            "O objetivo do documento foi alcançado: o horizonte de {h} está integralmente coberto, o escalonamento de ingressos é verificável ano a ano e o impacto sobre o F-5 está quantificado. Recomenda-se o encaminhamento à autoridade competente para decisão.",
            { h: ctx.horizonte })
          : t("detConclusaoCards",
            "O levantamento cobre integralmente o escopo definido e está apto a subsidiar a decisão sobre prioridades e prazos.", {}));
        return out;
      }

      if (secId === "anexos") {
        out.paragraphs.push(t("detAnexos",
          "Integram este documento, como anexo, os elementos gráficos e as tabelas de apoio relacionados nesta seção.", {}));
        return out;
      }

      /* Seção renomeada ou criada pelo usuário: nada de texto genérico repetido. */
      out.paragraphs.push(t("pendingAi", "Conteúdo a ser gerado pela IA ou preenchido na revisão."));
      return out;
    }

    sections.forEach(sec => {
      const existing = rs.draft[sec.id];
      if (!force && existing && Array.isArray(existing.paragraphs) && existing.paragraphs.length) return;
      const made = textsFor(sec.id);
      rs.draft[sec.id] = {
        paragraphs: made.paragraphs.filter(Boolean),
        alineas: made.alineas.filter(Boolean)
      };
    });

    /* As diretrizes livres do usuário entram como consideração final própria. */
    if (guide) {
      const alvo = sections.find(s => s.id === "parecer") || sections.find(s => s.id === "conclusao");
      if (alvo && rs.draft[alvo.id] && (force || !rs.draft[alvo.id].guideApplied)) {
        rs.draft[alvo.id].paragraphs.push(t("detGuide",
          "Considerada ainda a seguinte orientação do setor demandante: {g}", { g: guide }));
        rs.draft[alvo.id].guideApplied = true;
      }
    }
  }

  /* ==========================================================================
     9. PERFIL PADRÃO E RASCUNHOS SALVOS
     ========================================================================== */

  function saveProfile() {
    try {
      localStorage.setItem(LS_PROFILE, JSON.stringify({
        meta: rs.meta,
        ai: { tone: rs.ai.tone, depth: rs.ai.depth, guidelines: rs.ai.guidelines, explainVisuals: rs.ai.explainVisuals }
      }));
      toast(t("profileSaved", "Perfil padrão salvo: será reutilizado nos próximos relatórios."));
    } catch {
      toast(t("profileFail", "Não foi possível salvar o perfil padrão."));
    }
  }

  function loadProfile() {
    try {
      const raw = localStorage.getItem(LS_PROFILE);
      if (!raw) return;
      const p = JSON.parse(raw);
      if (p && p.meta) {
        rs.meta = {
          ...rs.meta, ...p.meta,
          classification: { ...rs.meta.classification, ...(p.meta.classification || {}) },
          signature: { ...rs.meta.signature, ...(p.meta.signature || {}) }
        };
        /* A data é sempre a de hoje, nunca a do perfil salvo. */
        rs.meta.date = todayLocalIso();
      }
      if (p && p.ai) rs.ai = { ...rs.ai, ...p.ai };
    } catch { /* perfil corrompido: ignora */ }
  }

  function prefillSignatureFromUser() {
    const u = (window.FeriasApi && window.FeriasApi.getUser && window.FeriasApi.getUser()) || {};
    if (!rs.meta.signature.name) rs.meta.signature.name = String(u.name || u.nickname || "");
    if (!rs.meta.signature.rank) rs.meta.signature.rank = String(u.rank || u.jobTitle || "");
    if (!rs.meta.signature.role) rs.meta.signature.role = String(u.role || u.department || "");
  }

  async function loadDrafts() {
    try {
      const res = await fetch("/api/reports/drafts", { credentials: "include" });
      if (!res.ok) return;
      const data = await res.json();
      rs.drafts = Array.isArray(data.drafts) ? data.drafts : [];
    } catch { /* offline: sem rascunhos salvos */ }
  }

  function snapshotForDraft() {
    return {
      id: `rsd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: docTitle(),
      updatedAt: Date.now(),
      state: {
        source: rs.source, qt: rs.qt, cards: rs.cards, free: { ...rs.free, files: [] },
        meta: rs.meta, sections: rs.sections, analysisSubs: rs.analysisSubs,
        references: rs.references, extraAcronyms: rs.extraAcronyms,
        visuals: rs.visuals, ai: { tone: rs.ai.tone, depth: rs.ai.depth, guidelines: rs.ai.guidelines, explainVisuals: rs.ai.explainVisuals },
        draft: rs.draft
      }
    };
  }

  async function saveDraftToProject() {
    const entry = snapshotForDraft();
    const next = [entry, ...rs.drafts.filter(d => d.name !== entry.name)].slice(0, 40);
    try {
      const res = await fetch("/api/reports/drafts", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ drafts: next })
      });
      if (!res.ok) throw new Error();
      rs.drafts = next;
      toast(t("draftSaved", "Rascunho salvo no projeto: reabra depois para atualizar os números e gerar a v2."));
      render();
    } catch {
      toast(t("draftFail", "Não foi possível salvar o rascunho no projeto."));
    }
  }

  function openSavedDraft(id) {
    const found = rs.drafts.find(d => d.id === id);
    if (!found || !found.state) return;
    const st = found.state;
    rs.source = st.source || rs.source;
    enforceSourceGuard();
    rs.qt = { ...rs.qt, ...(st.qt || {}) };
    rs.cards = { ...rs.cards, ...(st.cards || {}) };
    rs.free = { ...rs.free, ...(st.free || {}), files: [] };
    rs.meta = { ...rs.meta, ...(st.meta || {}) };
    rs.sections = Array.isArray(st.sections) && st.sections.length ? st.sections : rs.sections;
    rs.analysisSubs = Array.isArray(st.analysisSubs) && st.analysisSubs.length ? st.analysisSubs : rs.analysisSubs;
    rs.references = Array.isArray(st.references) ? st.references : [];
    rs.extraAcronyms = Array.isArray(st.extraAcronyms) ? st.extraAcronyms : [];
    rs.visuals = st.visuals && typeof st.visuals === "object" ? st.visuals : {};
    rs.visualPreviews = {};
    rs.ai = { ...rs.ai, ...(st.ai || {}) };
    rs.draft = st.draft && typeof st.draft === "object" ? st.draft : {};
    rs.step = 3;
    ensureVisualPreviews();
    render();
    toast(t("draftOpened", "Rascunho reaberto. Os números foram recalculados com o cenário atual."));
  }

  /* ==========================================================================
     9. DOWNLOAD
     ========================================================================== */

  function safeFileName(name) {
    return String(name || "Relatorio").replace(/[\\/:*?"<>|\s\u0000-\u001f]+/g, "_").slice(0, 70);
  }

  async function downloadDocx() {
    rs.busy = true;
    render();
    try {
      const spec = buildSpec();
      // v220 (B-04): WebP vira PNG para o Word exibir a imagem.
      try { await window.MyPlanUtils?.convertWebpImagesForOoxml?.(spec); } catch {}
      const res = await fetch("/api/reports/generate-docx", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(spec)
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || t("docxFail", "Falha ao gerar o relatório Word (.docx)."));
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${safeFileName(spec.title)}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast(t("docxOk", "Relatório Word (.docx) gerado — 100% editável."));
    } catch (err) {
      toast(err.message || t("docxFail", "Falha ao gerar o relatório Word (.docx)."));
    } finally {
      rs.busy = false;
      render();
    }
  }

  /** PDF A4 como opção secundária: imprime a própria folha de pré-visualização. */
  function downloadPdf() {
    const sheet = $("#rsSheet");
    if (!sheet) return;
    const win = window.open("", "_blank");
    if (!win) {
      toast(t("pdfPopup", "Permita pop-ups para gerar o PDF A4."));
      return;
    }
    win.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">`
      + `<title>${esc(docTitle())}</title><style>`
      + `@page { size: A4; margin: 30mm 20mm 20mm 30mm; }`
      + `body { font-family: "Times New Roman", Times, serif; font-size: 12pt; color: #000; text-align: justify; line-height: 1.15; margin: 0; }`
      + `h1,h2,h3 { font-size: 12pt; text-transform: uppercase; }`
      + `img { max-width: 100%; height: auto; display: block; margin: 0 auto; }`
      + `table { width: 100%; border-collapse: collapse; font-size: 10.5pt; }`
      + `th,td { border: 1px solid #CBD5E1; padding: 3pt 5pt; }`
      + `th { background: #E8EEF5; font-weight: bold; }`
      + `.rs-cap { text-align: center; font-size: 11pt; }`
      + `.rs-src { text-align: center; font-size: 10pt; font-style: italic; }`
      + `</style></head><body>${sheet.innerHTML}</body></html>`);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 450);
  }

  /* ==========================================================================
     10. RENDERIZAÇÃO
     ========================================================================== */

  function stepNav() {
    const steps = [
      { n: 1, label: t("step1", "Fonte & Filtros"), icon: "filter" },
      { n: 2, label: t("step2", "Estrutura, Visuais & Metadados"), icon: "layers" },
      { n: 3, label: t("step3", "Revisar Rascunho & Baixar"), icon: "file" }
    ];
    return `<nav class="rs-steps" role="tablist" aria-label="${esc(t("stepsAria", "Etapas do Estúdio de Relatórios"))}">
      ${steps.map(s => `
        <button type="button" class="rs-step${rs.step === s.n ? " active" : ""}${rs.step > s.n ? " done" : ""}"
          data-rs-step="${s.n}" role="tab" aria-selected="${rs.step === s.n ? "true" : "false"}">
          <span class="rs-step-n">${rs.step > s.n ? ico("check", 13) : s.n}</span>
          ${ico(s.icon, 15)}<span class="rs-step-lbl">${esc(s.label)}</span>
        </button>
      `).join("")}
    </nav>`;
  }

  function renderStep1() {
    const srcs = availableSources();
    let detail = "";

    if (rs.source === "qt") {
      const list = getQtScenarios();
      detail = `
        <div class="rs-grid-2">
          <label class="rs-field"><span>${esc(t("fScenario", "Cenário principal"))}</span>
            <select id="rsQtScenario" class="rs-input">
              ${list.map(s => `<option value="${esc(s.id)}"${s.id === rs.qt.scenarioId ? " selected" : ""}>${esc(s.name)}</option>`).join("")}
            </select>
          </label>
          <label class="rs-field"><span>${esc(t("fCompare", "Cenário comparativo (opcional)"))}</span>
            <select id="rsQtCompare" class="rs-input">
              <option value="">${esc(t("none", "— nenhum —"))}</option>
              ${list.map(s => `<option value="${esc(s.id)}"${s.id === rs.qt.compareScenarioId ? " selected" : ""}>${esc(s.name)}</option>`).join("")}
            </select>
          </label>
        </div>
        <div class="rs-field"><span>${esc(t("fHorizon", "Horizonte"))}</span>
          <div class="rs-seg">
            ${HORIZONS.map(h => `<button type="button" class="${rs.qt.horizon === h ? "active" : ""}" data-rs-horizon="${h}">2026–${h}</button>`).join("")}
          </div>
        </div>
        <fieldset class="rs-fieldset">
          <legend>${esc(t("fF5Detail", "Detalhamento do F-5"))}</legend>
          <label class="rs-check"><input type="checkbox" id="rsF5Summary" ${rs.qt.f5Summary ? "checked" : ""}>
            <span>${esc(t("fF5Summary", "Tabela resumo anual (ativos, saídas, drenados, PFOs, saldo) — sem nomes"))}</span></label>
          <label class="rs-check"><input type="checkbox" id="rsF5ByUnit" ${rs.qt.f5ByUnit ? "checked" : ""}>
            <span>${esc(t("fF5Unit", "Quebra por unidade: 1° GAVCA e 1°/14° GAV"))}</span></label>
          <label class="rs-check"><input type="checkbox" id="rsF5Nominal" ${rs.qt.f5NominalAnnex ? "checked" : ""}>
            <span>${esc(t("fF5Nominal", "Relação nominal completa em anexo (contém nomes)"))}</span></label>
        </fieldset>
        <fieldset class="rs-fieldset">
          <legend>${esc(t("fBlocks", "Blocos de conteúdo"))}</legend>
          ${QT_BLOCKS.map(b => `
            <label class="rs-check"><input type="checkbox" data-rs-qtblock="${esc(b.id)}" ${rs.qt.blocks[b.id] ? "checked" : ""}>
              <span>${esc(b.label)}</span></label>
          `).join("")}
        </fieldset>
      `;
    } else if (rs.source === "cards") {
      const pool = filteredCards();
      const chosen = new Set(rs.cards.ids);
      detail = `
        <div class="rs-grid-3">
          <label class="rs-field"><span>${esc(t("fType", "Tipo"))}</span>
            <select id="rsCType" class="rs-input"><option value="">${esc(t("all", "Todos"))}</option>
              ${uniqueValues(c => c.type).map(v => `<option${v === rs.cards.type ? " selected" : ""}>${esc(v)}</option>`).join("")}</select></label>
          <label class="rs-field"><span>${esc(t("fList", "Lista"))}</span>
            <select id="rsCList" class="rs-input"><option value="">${esc(t("all", "Todos"))}</option>
              ${uniqueValues(c => c.stage || c.list).map(v => `<option${v === rs.cards.list ? " selected" : ""}>${esc(v)}</option>`).join("")}</select></label>
          <label class="rs-field"><span>${esc(t("fOwner", "Responsável"))}</span>
            <select id="rsCOwner" class="rs-input"><option value="">${esc(t("all", "Todos"))}</option>
              ${uniqueValues(c => c.owner || c.responsible).map(v => `<option${v === rs.cards.owner ? " selected" : ""}>${esc(v)}</option>`).join("")}</select></label>
          <label class="rs-field"><span>${esc(t("fTag", "Tag"))}</span>
            <select id="rsCTag" class="rs-input"><option value="">${esc(t("all", "Todos"))}</option>
              ${uniqueValues(c => c.tags).map(v => `<option${v === rs.cards.tag ? " selected" : ""}>${esc(v)}</option>`).join("")}</select></label>
          <label class="rs-field"><span>${esc(t("fPriority", "Prioridade"))}</span>
            <select id="rsCPriority" class="rs-input"><option value="">${esc(t("all", "Todos"))}</option>
              ${uniqueValues(c => c.priority).map(v => `<option${v === rs.cards.priority ? " selected" : ""}>${esc(v)}</option>`).join("")}</select></label>
          <label class="rs-field"><span>${esc(t("fFrom", "De"))}</span>
            <input type="date" id="rsCFrom" class="rs-input" value="${esc(rs.cards.from)}"></label>
          <label class="rs-field"><span>${esc(t("fTo", "Até"))}</span>
            <input type="date" id="rsCTo" class="rs-input" value="${esc(rs.cards.to)}"></label>
        </div>
        <div class="rs-card-pick">
          <div class="rs-card-pick-head">
            <strong>${esc(t("fSelect", "Selecione as atividades"))}</strong>
            <span class="rs-badge">${pool.length} ${esc(t("found", "encontradas"))} · ${chosen.size || pool.length} ${esc(t("selected", "selecionadas"))}</span>
            <button type="button" class="btn ghost small" id="rsCardsAll">${esc(t("selAll", "Todas"))}</button>
            <button type="button" class="btn ghost small" id="rsCardsNone">${esc(t("selNone", "Nenhuma"))}</button>
          </div>
          <div class="rs-card-list">
            ${pool.slice(0, 250).map(c => `
              <label class="rs-check"><input type="checkbox" data-rs-card="${esc(c.id)}" ${chosen.size === 0 || chosen.has(c.id) ? "checked" : ""}>
                <span>${esc(c.title || c.name || "—")}</span></label>
            `).join("") || `<p class="rs-muted">${esc(t("noCards", "Nenhuma atividade corresponde aos filtros."))}</p>`}
          </div>
        </div>
      `;
    } else if (rs.source === "portfolio") {
      detail = `<p class="rs-muted">${esc(t("portfolioHint", "O relatório reúne KPIs, saúde do projeto, linha do tempo, marcos, viagens consolidadas e pendências."))}</p>`;
    } else {
      detail = `
        <label class="rs-field"><span>${esc(t("fSubject", "Tema do documento"))}</span>
          <input type="text" id="rsFreeSubject" class="rs-input" value="${esc(rs.free.subject)}" maxlength="200" placeholder="${esc(t("phSubject", "Ex.: Avaliação técnica de requisitos"))}"></label>
        <label class="rs-field"><span>${esc(t("fNotes", "Notas e orientações"))}</span>
          <textarea id="rsFreeNotes" class="rs-input" rows="5" maxlength="6000" placeholder="${esc(t("phNotes", "Descreva o contexto, os dados e o que o documento deve concluir."))}">${esc(rs.free.notes)}</textarea></label>
        <div class="rs-field"><span>${esc(t("fFiles", "Arquivos de apoio (PDF, DOCX, XLSX, TXT, imagens)"))}</span>
          <input type="file" id="rsFreeFiles" class="rs-input" multiple accept=".pdf,.docx,.xlsx,.txt,image/*">
          <div class="rs-file-list">
            ${rs.free.files.map(f => `<span class="rs-badge">${ico("file", 12)} ${esc(f.name)}
              <button type="button" class="rs-badge-x" data-rs-delfile="${esc(f.id)}" aria-label="${esc(t("remove", "Remover"))}">${ico("x", 11)}</button></span>`).join("")
              || `<span class="rs-muted">${esc(t("noFiles", "Nenhum arquivo anexado."))}</span>`}
          </div>
        </div>
      `;
    }

    return `
      <section class="rs-panel">
        <h3>${ico("filter", 16)} ${esc(t("step1", "Fonte & Filtros"))}</h3>
        <div class="rs-source-grid">
          ${srcs.map(s => `
            <button type="button" class="rs-source${rs.source === s.id ? " active" : ""}" data-rs-source="${esc(s.id)}"
              ${rs.lockSource && rs.source !== s.id ? "disabled" : ""}>
              ${ico(s.icon, 18)}
              <strong>${esc(s.label)}</strong>
              <span>${esc(s.hint)}</span>
            </button>
          `).join("")}
        </div>
        ${detail}
      </section>
      ${rs.drafts.length ? `
        <section class="rs-panel">
          <h3>${ico("save", 16)} ${esc(t("savedDrafts", "Rascunhos e modelos salvos"))}</h3>
          <div class="rs-draft-list">
            ${rs.drafts.slice(0, 12).map(d => `
              <button type="button" class="rs-draft-chip" data-rs-opendraft="${esc(d.id)}">
                ${ico("file", 13)} <span>${esc(d.name)}</span>
                <small>${new Date(d.updatedAt || Date.now()).toLocaleDateString("pt-BR")}</small>
              </button>
            `).join("")}
          </div>
        </section>
      ` : ""}
    `;
  }

  function renderStep2() {
    const visuals = availableVisuals();
    const cls = rs.meta.classification;
    return `
      <section class="rs-panel">
        <h3>${ico("building", 16)} ${esc(t("metaPanel", "Metadados e personalização"))}</h3>
        <div class="rs-grid-2">
          <label class="rs-field"><span>${esc(t("mOrgTop", "Linha 1 — órgão superior"))}</span>
            <input type="text" id="rsOrgTop" class="rs-input" value="${esc(rs.meta.orgTop)}" maxlength="200"></label>
          <label class="rs-field"><span>${esc(t("mOrgUnit", "Linha 2 — setor / gerência"))}</span>
            <input type="text" id="rsOrgUnit" class="rs-input" value="${esc(rs.meta.orgUnit)}" maxlength="200"></label>
          <label class="rs-field"><span>${esc(t("mDocType", "Tipo de documento"))}</span>
            <input type="text" id="rsDocType" class="rs-input" list="rsDocTypes" value="${esc(rs.meta.docType)}" maxlength="160">
            <datalist id="rsDocTypes">${DOC_TYPES.map(d => `<option>${esc(d)}</option>`).join("")}</datalist></label>
          <label class="rs-field"><span>${esc(t("mDocNumber", "Identificação / número"))}</span>
            <div class="rs-inline">
              <input type="text" id="rsDocNumber" class="rs-input" value="${esc(rs.meta.docNumber)}" maxlength="120" placeholder="001/${new Date().getFullYear()}">
              <button type="button" class="btn ghost small" id="rsSuggestNumber" title="${esc(t("mSuggest", "Sugerir número sequencial"))}">${ico("refresh", 13)}</button>
            </div></label>
          <label class="rs-field"><span>${esc(t("mPlace", "Local"))}</span>
            <input type="text" id="rsPlace" class="rs-input" value="${esc(rs.meta.place)}" maxlength="120"></label>
          <label class="rs-field"><span>${esc(t("mDate", "Data"))}</span>
            <input type="date" id="rsDate" class="rs-input" value="${esc(rs.meta.date)}"></label>
        </div>

        <fieldset class="rs-fieldset">
          <legend>${esc(t("mLogo", "Brasão / logotipo"))}</legend>
          <div class="rs-seg">
            ${[["none", t("mLogoNone", "Sem logo")], ["project", t("mLogoProject", "Logo do projeto")], ["upload", t("mLogoUpload", "Enviar imagem")]]
              .map(([id, lbl]) => `<button type="button" class="${rs.meta.logoMode === id ? "active" : ""}" data-rs-logomode="${id}">${esc(lbl)}</button>`).join("")}
          </div>
          ${rs.meta.logoMode === "upload" ? `<input type="file" id="rsLogoFile" class="rs-input" accept="image/png,image/jpeg">` : ""}
          ${rs.meta.logoDataUrl && rs.meta.logoMode !== "none"
            ? `<img class="rs-logo-preview" src="${esc(rs.meta.logoDataUrl)}" alt="${esc(t("mLogo", "Brasão / logotipo"))}">`
            : ""}
        </fieldset>

        <fieldset class="rs-fieldset">
          <legend>${esc(t("mClass", "Classificação"))}</legend>
          <div class="rs-seg">
            ${CLASSIFICATIONS.map(c => `<button type="button" class="${cls.mode === c.id ? "active" : ""}" data-rs-class="${esc(c.id)}">${esc(c.label)}</button>`).join("")}
          </div>
          ${cls.mode === "custom" ? `
            <div class="rs-grid-3">
              <label class="rs-field"><span>${esc(t("mClassL1", "Linha 1"))}</span>
                <input type="text" id="rsClassL1" class="rs-input" value="${esc(cls.line1)}" maxlength="120"></label>
              <label class="rs-field"><span>${esc(t("mClassL2", "Linha 2"))}</span>
                <input type="text" id="rsClassL2" class="rs-input" value="${esc(cls.line2)}" maxlength="160"></label>
              <label class="rs-field"><span>${esc(t("mClassColor", "Cor"))}</span>
                <input type="color" id="rsClassColor" class="rs-input" value="${esc(cls.color || "#FF0000")}"></label>
            </div>
          ` : ""}
        </fieldset>

        <fieldset class="rs-fieldset">
          <legend>${esc(t("mSign", "Bloco de assinatura"))}</legend>
          <div class="rs-grid-2">
            <label class="rs-field"><span>${esc(t("mSignLabel", "Rótulo"))}</span>
              <input type="text" id="rsSignLabel" class="rs-input" value="${esc(rs.meta.signature.label)}" maxlength="80"></label>
            <label class="rs-field"><span>${esc(t("mSignName", "Nome"))}</span>
              <input type="text" id="rsSignName" class="rs-input" value="${esc(rs.meta.signature.name)}" maxlength="160"></label>
            <label class="rs-field"><span>${esc(t("mSignRank", "Posto / título"))}</span>
              <input type="text" id="rsSignRank" class="rs-input" value="${esc(rs.meta.signature.rank)}" maxlength="120"></label>
            <label class="rs-field"><span>${esc(t("mSignRole", "Cargo / função"))}</span>
              <input type="text" id="rsSignRole" class="rs-input" value="${esc(rs.meta.signature.role)}" maxlength="200"></label>
          </div>
          <label class="rs-field"><span>${esc(t("mSignImg", "Imagem da rubrica (PNG transparente, opcional)"))}</span>
            <input type="file" id="rsSignFile" class="rs-input" accept="image/png"></label>
          ${rs.meta.signature.imageDataUrl ? `<img class="rs-logo-preview" src="${esc(rs.meta.signature.imageDataUrl)}" alt="${esc(t("mSignImg", "Imagem da rubrica"))}">` : ""}
        </fieldset>

        <div class="rs-actions-row">
          <button type="button" class="btn ghost small" id="rsSaveProfile">${ico("save", 14)} ${esc(t("mSaveProfile", "Salvar como perfil padrão"))}</button>
        </div>
      </section>

      <section class="rs-panel">
        <h3>${ico("layers", 16)} ${esc(t("secPanel", "Construtor de seções"))}</h3>
        <ul class="rs-sec-list">
          ${rs.sections.map((s, i) => `
            <li class="rs-sec-item${s.on ? "" : " off"}">
              <label class="rs-check"><input type="checkbox" data-rs-secon="${esc(s.id)}" ${s.on ? "checked" : ""}><span class="rs-sr">${esc(s.title)}</span></label>
              <input type="text" class="rs-input rs-sec-title" data-rs-sectitle="${esc(s.id)}" value="${esc(s.title)}" maxlength="120">
              <span class="rs-sec-kind">${esc(sectionKindLabel(s.kind))}</span>
              <span class="rs-sec-move">
                <button type="button" class="btn ghost small" data-rs-secup="${esc(s.id)}" ${i === 0 ? "disabled" : ""} aria-label="${esc(t("moveUp", "Mover para cima"))}">${ico("up", 13)}</button>
                <button type="button" class="btn ghost small" data-rs-secdown="${esc(s.id)}" ${i === rs.sections.length - 1 ? "disabled" : ""} aria-label="${esc(t("moveDown", "Mover para baixo"))}">${ico("down", 13)}</button>
              </span>
            </li>
          `).join("")}
        </ul>
        <fieldset class="rs-fieldset">
          <legend>${esc(t("analysisSubs", "Subseções da ANÁLISE"))}</legend>
          ${rs.analysisSubs.map((s, i) => `
            <div class="rs-sec-item${s.on ? "" : " off"}">
              <label class="rs-check"><input type="checkbox" data-rs-subon="${esc(s.id)}" ${s.on ? "checked" : ""}><span class="rs-sr">${esc(s.title)}</span></label>
              <input type="text" class="rs-input rs-sec-title" data-rs-subtitle="${esc(s.id)}" value="${esc(s.title)}" maxlength="120">
              <span class="rs-sec-move">
                <button type="button" class="btn ghost small" data-rs-subup="${esc(s.id)}" ${i === 0 ? "disabled" : ""} aria-label="${esc(t("moveUp", "Mover para cima"))}">${ico("up", 13)}</button>
                <button type="button" class="btn ghost small" data-rs-subdown="${esc(s.id)}" ${i === rs.analysisSubs.length - 1 ? "disabled" : ""} aria-label="${esc(t("moveDown", "Mover para baixo"))}">${ico("down", 13)}</button>
              </span>
            </div>
          `).join("")}
        </fieldset>
        <label class="rs-field"><span>${esc(t("refsAdd", "Referências (uma por linha)"))}</span>
          <textarea id="rsRefs" class="rs-input" rows="4" maxlength="4000">${esc(rs.references.join("\n"))}</textarea></label>
      </section>

      <section class="rs-panel">
        <h3>${ico("image", 16)} ${esc(t("visualsPanel", "Galeria de visuais"))}</h3>
        ${visuals.length ? `
          <div class="rs-visual-grid">
            ${visuals.map(v => `
              <div class="rs-visual${rs.visuals[v.id] ? " on" : ""}">
                <label class="rs-check"><input type="checkbox" data-rs-visual="${esc(v.id)}" ${rs.visuals[v.id] ? "checked" : ""}>
                  <span>${esc(v.label)}</span></label>
                ${rs.visuals[v.id] && rs.visualPreviews[v.id]
                  ? `<img class="rs-visual-img" src="${esc(rs.visualPreviews[v.id])}" alt="${esc(v.label)}" loading="lazy">`
                  : `<div class="rs-visual-ph">${ico("image", 22)}</div>`}
              </div>
            `).join("")}
          </div>
        ` : `<p class="rs-muted">${esc(t("noVisuals", "Esta fonte não oferece gráficos automáticos."))}</p>`}
        <div class="rs-actions-row">
          <button type="button" class="btn ghost small" id="rsAddImage">${ico("plus", 14)} ${esc(t("addOwnImage", "+ Adicionar Imagem Própria"))}</button>
          <input type="file" id="rsOwnImageFile" accept="image/png,image/jpeg" hidden>
        </div>
        ${rs.customImages.length ? `
          <ul class="rs-own-list">
            ${rs.customImages.map(img => `
              <li class="rs-own-item">
                <img src="${esc(img.dataUrl)}" alt="${esc(img.caption)}">
                <input type="text" class="rs-input" data-rs-imgcap="${esc(img.id)}" value="${esc(img.caption)}" maxlength="200" placeholder="${esc(t("imgCaption", "Legenda da figura"))}">
                <select class="rs-input" data-rs-imgsec="${esc(img.id)}">
                  ${rs.analysisSubs.map(s => `<option value="${esc(s.id)}"${img.section === s.id ? " selected" : ""}>${esc(s.title)}</option>`).join("")}
                  <option value="anexos"${img.section === "anexos" ? " selected" : ""}>${esc(t("secAttachments", "ANEXOS / APÊNDICES"))}</option>
                </select>
                <button type="button" class="btn ghost small" data-rs-delimg="${esc(img.id)}" aria-label="${esc(t("remove", "Remover"))}">${ico("trash", 13)}</button>
              </li>
            `).join("")}
          </ul>
        ` : ""}
      </section>

      <section class="rs-panel">
        <h3>${ico("sparkles", 16)} ${esc(t("aiPanel", "Controles da IA Gemini"))}</h3>
        <div class="rs-grid-2">
          <label class="rs-field"><span>${esc(t("aiTone", "Tom de voz"))}</span>
            <select id="rsAiTone" class="rs-input">${TONES.map(x => `<option value="${x.id}"${rs.ai.tone === x.id ? " selected" : ""}>${esc(x.label)}</option>`).join("")}</select></label>
          <label class="rs-field"><span>${esc(t("aiDepth", "Profundidade"))}</span>
            <select id="rsAiDepth" class="rs-input">${DEPTHS.map(x => `<option value="${x.id}"${rs.ai.depth === x.id ? " selected" : ""}>${esc(x.label)}</option>`).join("")}</select></label>
        </div>
        <label class="rs-field"><span>${esc(t("aiGuidelines", "Diretrizes livres"))}</span>
          <textarea id="rsAiGuidelines" class="rs-input rs-guidelines" rows="6" placeholder="${esc(t("phGuidelines", "Ex.: enfatizar o risco de déficit de PFOs a partir de 2031."))}">${esc(rs.ai.guidelines)}</textarea></label>
        <div class="rs-voice-row" id="rsVoiceRow">${voiceRowHtml()}</div>
        <label class="rs-check"><input type="checkbox" id="rsAiExplain" ${rs.ai.explainVisuals ? "checked" : ""}>
          <span>${esc(t("aiExplain", "Explicações inteligentes: um parágrafo analítico por figura/tabela, citando-as explicitamente"))}</span></label>
      </section>
    `;
  }

  function sectionKindLabel(kind) {
    if (kind === "refs") return t("kRefs", "referências");
    if (kind === "acronyms") return t("kAcronyms", "siglas automáticas");
    if (kind === "analysis") return t("kAnalysis", "com subseções");
    if (kind === "alineas") return t("kAlineas", "alíneas");
    return t("kText", "texto");
  }

  /* ---------- Etapa 3: folha A4 editável ---------- */
  function renderSheet() {
    const spec = buildSpec();
    let fig = 0;
    let tbl = 0;
    const cls = rs.meta.classification;
    const bandText = cls.mode === "restrito"
      ? "ACESSO RESTRITO — Decreto nº 7.845/2012"
      : (cls.mode === "custom" ? [cls.line1, cls.line2].filter(Boolean).join(" — ") : "");

    const body = spec.blocks.map((b, i) => {
      if (b.kind === "heading") {
        const tag = b.level === 1 ? "h1" : (b.level === 2 ? "h2" : "h3");
        return `<${tag} class="rs-h rs-h${b.level}" contenteditable="true" data-rs-edit="${i}">${esc(b.text)}</${tag}>`;
      }
      if (b.kind === "paragraph") {
        return `<p class="rs-p" contenteditable="true" data-rs-edit="${i}">${esc(b.text)}</p>`;
      }
      if (b.kind === "alineas") {
        return `<ol class="rs-alineas">${b.items.map(it => `<li contenteditable="true">${esc(it)}</li>`).join("")}</ol>`;
      }
      if (b.kind === "acronyms") {
        return `<dl class="rs-acr">${b.items.map(it => `<div class="rs-acr-row"><dt contenteditable="true">${esc(it.term)}</dt><dd contenteditable="true">${esc(it.meaning)}</dd></div>`).join("")}</dl>`;
      }
      if (b.kind === "table") {
        tbl += 1;
        return `<p class="rs-cap" contenteditable="true"><strong>Tabela ${tbl} – </strong>${esc(b.caption)}</p>`
          + `<div class="rs-tbl-wrap"><table><thead><tr>${(b.header || []).map(h => `<th>${esc(h)}</th>`).join("")}</tr></thead>`
          + `<tbody>${(b.rows || []).slice(0, 60).map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`
          + (b.source ? `<p class="rs-src">${esc(`Fonte: ${b.source}`)}</p>` : "");
      }
      if (b.kind === "figure") {
        fig += 1;
        return `<img src="${esc(b.dataUrl)}" alt="${esc(b.caption)}">`
          + `<p class="rs-cap" contenteditable="true"><strong>Figura ${fig} – </strong>${esc(b.caption)}</p>`
          + (b.source ? `<p class="rs-src">${esc(`Fonte: ${b.source}`)}</p>` : "");
      }
      if (b.kind === "pageBreak") return `<hr class="rs-pagebreak">`;
      return "";
    }).join("");

    const sig = rs.meta.signature;
    return `
      <div class="rs-sheet" id="rsSheet">
        ${bandText ? `<p class="rs-band" style="color:${esc(cls.mode === "custom" ? (cls.color || "#FF0000") : "#FF0000")}">${esc(bandText)}</p>` : ""}
        ${spec.meta.logoDataUrl ? `<p style="text-align:center"><img class="rs-sheet-logo" src="${esc(spec.meta.logoDataUrl)}" alt=""></p>` : ""}
        ${spec.meta.orgTop ? `<p class="rs-org-top">${esc(spec.meta.orgTop.toUpperCase())}</p>` : ""}
        ${spec.meta.orgUnit ? `<p class="rs-org-unit">${esc(spec.meta.orgUnit.toUpperCase())}</p>` : ""}
        <p class="rs-idline"><strong>${esc([spec.meta.docType, spec.meta.docNumber].filter(Boolean).join(" Nº "))}</strong>
          <span>${esc([spec.meta.place, formatBrDate(spec.meta.date)].filter(Boolean).join(", "))}</span></p>
        ${body}
        ${(sig.name || sig.rank || sig.role) ? `
          <div class="rs-sig">
            <p><strong>${esc(sig.label || "Elaborado por:")}</strong></p>
            ${sig.imageDataUrl ? `<p style="text-align:center"><img class="rs-sig-img" src="${esc(sig.imageDataUrl)}" alt=""></p>` : ""}
            <p class="rs-sig-line">__________________________________________</p>
            <p class="rs-sig-name">${esc([String(sig.name || "").toUpperCase(), sig.rank].filter(Boolean).join(" "))}</p>
            ${sig.role ? `<p class="rs-sig-role">${esc(sig.role)}</p>` : ""}
          </div>
        ` : ""}
      </div>
    `;
  }

  const MONTHS_PT = ["janeiro", "fevereiro", "março", "abril", "maio", "junho",
    "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

  function formatBrDate(value) {
    const iso = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const d = iso ? new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])) : new Date();
    return `${String(d.getDate()).padStart(2, "0")} de ${MONTHS_PT[d.getMonth()]} de ${d.getFullYear()}`;
  }

  function renderStep3() {
    const regenSections = aiSectionList();
    return `
      <section class="rs-panel">
        <h3>${ico("sparkles", 16)} ${esc(t("draftPanel", "Rascunho assistido por IA"))}</h3>
        <div class="rs-actions-row">
          <button type="button" class="btn primary small" id="rsGenAi" ${rs.busy ? "disabled" : ""}>
            ${ico("sparkles", 14)} ${esc(rs.ai.loading ? t("generating", "Gerando...") : t("genAll", "Gerar rascunho completo com IA"))}
          </button>
          <select id="rsRegenSection" class="rs-input rs-input-inline">
            ${regenSections.map(s => `<option value="${esc(s.id)}">${esc(s.title)}</option>`).join("")}
          </select>
          <textarea id="rsRegenHint" class="rs-input rs-input-inline rs-quick" rows="2" placeholder="${esc(t("phQuick", "Instrução rápida (opcional)"))}"></textarea>
          <button type="button" class="btn ghost small" id="rsRegenBtn" ${rs.busy ? "disabled" : ""}>
            ${ico("refresh", 14)} ${esc(t("regenSection", "Regenerar esta seção com IA"))}
          </button>
        </div>
        ${rs.ai.usedFallback ? `<p class="rs-note">${ico("sparkles", 13)} ${esc(rs.ai.reason === "no_gemini_key"
          ? t("aiNoKey", "Gemini não configurado: rascunho determinístico aplicado. Configure a chave na Central de Integrações.")
          : t("aiFallback", "IA indisponível agora: rascunho determinístico aplicado."))}</p>` : ""}
        <p class="rs-muted">${esc(t("editHint", "Edite diretamente qualquer parágrafo, título, sigla ou legenda na folha abaixo antes de baixar."))}</p>
      </section>

      <section class="rs-panel rs-preview-panel">
        <h3>${ico("file", 16)} ${esc(t("preview", "Pré-visualização A4"))}</h3>
        ${renderSheet()}
      </section>

      <section class="rs-panel">
        <h3>${ico("download", 16)} ${esc(t("downloadPanel", "Baixar e salvar"))}</h3>
        <div class="rs-actions-row">
          <button type="button" class="btn primary" id="rsDownloadDocx" ${rs.busy ? "disabled" : ""}>
            ${ico("download", 15)} ${esc(t("dlDocx", "Word (.docx — 100% Editável)"))}
          </button>
          <button type="button" class="btn ghost" id="rsDownloadPdf">${ico("download", 15)} ${esc(t("dlPdf", "PDF (A4)"))}</button>
          <button type="button" class="btn ghost" id="rsSaveDraft">${ico("save", 15)} ${esc(t("saveDraft", "Salvar rascunho / modelo no projeto"))}</button>
        </div>
      </section>
    `;
  }

  function render() {
    const root = document.getElementById(hostId);
    if (!root) return;
    enforceSourceGuard();

    if (rs.source === "qt" && !rs.qt.scenarioId) {
      const list = getQtScenarios();
      if (list.length) rs.qt.scenarioId = list[0].id;
    }
    if (rs.step === 2 || rs.step === 3) ensureVisualPreviews();

    let body = "";
    if (rs.step === 1) body = renderStep1();
    else if (rs.step === 2) body = renderStep2();
    else body = renderStep3();

    root.innerHTML = `
      <div class="rs-shell">
        <header class="rs-topbar">
          <div class="rs-brand">
            <span class="rs-brand-ico">${ico("file", 19)}</span>
            <div>
              <h2>${esc(t("title", "Estúdio de Relatórios"))}</h2>
              <p>${esc(t("subtitle", "Documentos Word (.docx) nativos, editáveis e com formatação institucional."))}</p>
            </div>
          </div>
          ${stepNav()}
        </header>
        ${body}
        <footer class="rs-footer">
          <button type="button" class="btn ghost" id="rsPrev" ${rs.step === 1 ? "disabled" : ""}>${ico("back", 14)} ${esc(t("back", "Voltar"))}</button>
          <button type="button" class="btn primary" id="rsNext" ${rs.step === 3 ? "disabled" : ""}>${esc(t("next", "Avançar"))} ${ico("next", 14)}</button>
        </footer>
      </div>
    `;
    bind(root);
  }

  /* ==========================================================================
     11. EVENTOS
     ========================================================================== */

  function readFileAsDataUrl(file) {
    return new Promise(resolve => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result || ""));
      fr.onerror = () => resolve("");
      fr.readAsDataURL(file);
    });
  }

  function moveItem(list, id, delta) {
    const i = list.findIndex(x => x.id === id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= list.length) return;
    const [item] = list.splice(i, 1);
    list.splice(j, 0, item);
  }

  function bind(root) {
    root.querySelectorAll("[data-rs-step]").forEach(b => {
      b.onclick = () => { rs.step = Number(b.dataset.rsStep); render(); };
    });
    const prev = $("#rsPrev", root);
    if (prev) prev.onclick = () => { rs.step = Math.max(1, rs.step - 1); render(); };
    const next = $("#rsNext", root);
    if (next) next.onclick = () => { rs.step = Math.min(3, rs.step + 1); render(); };

    /* ---- Etapa 1 ---- */
    root.querySelectorAll("[data-rs-source]").forEach(b => {
      b.onclick = () => {
        if (rs.lockSource) return;
        rs.source = b.dataset.rsSource;
        enforceSourceGuard();
        rs.visuals = {};
        rs.visualPreviews = {};
        rs.draft = {};
        render();
      };
    });
    const qtScn = $("#rsQtScenario", root);
    if (qtScn) qtScn.onchange = () => { rs.qt.scenarioId = qtScn.value; rs.visualPreviews = {}; render(); };
    const qtCmp = $("#rsQtCompare", root);
    if (qtCmp) qtCmp.onchange = () => { rs.qt.compareScenarioId = qtCmp.value; render(); };
    root.querySelectorAll("[data-rs-horizon]").forEach(b => {
      b.onclick = () => { rs.qt.horizon = Number(b.dataset.rsHorizon); rs.visualPreviews = {}; render(); };
    });
    [["rsF5Summary", "f5Summary"], ["rsF5ByUnit", "f5ByUnit"], ["rsF5Nominal", "f5NominalAnnex"]].forEach(([id, key]) => {
      const el = $(`#${id}`, root);
      if (el) el.onchange = () => { rs.qt[key] = el.checked; };
    });
    root.querySelectorAll("[data-rs-qtblock]").forEach(cb => {
      cb.onchange = () => { rs.qt.blocks[cb.dataset.rsQtblock] = cb.checked; };
    });

    [["rsCType", "type"], ["rsCList", "list"], ["rsCOwner", "owner"], ["rsCTag", "tag"],
      ["rsCPriority", "priority"], ["rsCFrom", "from"], ["rsCTo", "to"]].forEach(([id, key]) => {
      const el = $(`#${id}`, root);
      if (el) el.onchange = () => { rs.cards[key] = el.value; rs.cards.ids = []; render(); };
    });
    root.querySelectorAll("[data-rs-card]").forEach(cb => {
      cb.onchange = () => {
        const ids = new Set(rs.cards.ids.length ? rs.cards.ids : filteredCards().map(c => c.id));
        if (cb.checked) ids.add(cb.dataset.rsCard);
        else ids.delete(cb.dataset.rsCard);
        rs.cards.ids = [...ids];
        render();
      };
    });
    const cAll = $("#rsCardsAll", root);
    if (cAll) cAll.onclick = () => { rs.cards.ids = []; render(); };
    const cNone = $("#rsCardsNone", root);
    if (cNone) cNone.onclick = () => { rs.cards.ids = ["__none__"]; render(); };

    const fSubj = $("#rsFreeSubject", root);
    if (fSubj) fSubj.oninput = () => { rs.free.subject = fSubj.value; };
    const fNotes = $("#rsFreeNotes", root);
    if (fNotes) fNotes.oninput = () => { rs.free.notes = fNotes.value; };
    const fFiles = $("#rsFreeFiles", root);
    if (fFiles) {
      fFiles.onchange = async () => {
        const files = [...(fFiles.files || [])].slice(0, 6);
        for (const file of files) {
          if (file.size > 8 * 1024 * 1024) { toast(t("fileTooBig", "Arquivo acima de 8 MB ignorado.")); continue; }
          const dataUrl = await readFileAsDataUrl(file);
          rs.free.files.push({ id: `f_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, name: file.name, dataUrl });
        }
        render();
      };
    }
    root.querySelectorAll("[data-rs-delfile]").forEach(b => {
      b.onclick = () => { rs.free.files = rs.free.files.filter(f => f.id !== b.dataset.rsDelfile); render(); };
    });
    root.querySelectorAll("[data-rs-opendraft]").forEach(b => {
      b.onclick = () => openSavedDraft(b.dataset.rsOpendraft);
    });

    /* ---- Etapa 2: metadados ---- */
    [["rsOrgTop", "orgTop"], ["rsOrgUnit", "orgUnit"], ["rsDocType", "docType"],
      ["rsDocNumber", "docNumber"], ["rsPlace", "place"], ["rsDate", "date"]].forEach(([id, key]) => {
      const el = $(`#${id}`, root);
      if (el) el.oninput = () => { rs.meta[key] = el.value; };
    });
    const suggest = $("#rsSuggestNumber", root);
    if (suggest) {
      suggest.onclick = () => {
        const year = new Date().getFullYear();
        const used = rs.drafts
          .map(d => String((d.state && d.state.meta && d.state.meta.docNumber) || ""))
          .map(n => Number((n.match(/^(\d+)\//) || [])[1]))
          .filter(n => Number.isFinite(n));
        const nextNo = (used.length ? Math.max(...used) : 0) + 1;
        rs.meta.docNumber = `${String(nextNo).padStart(3, "0")}/${year}`;
        render();
      };
    }
    root.querySelectorAll("[data-rs-logomode]").forEach(b => {
      b.onclick = async () => {
        rs.meta.logoMode = b.dataset.rsLogomode;
        if (rs.meta.logoMode === "project") {
          rs.meta.logoDataUrl = await loadProjectLogo();
        } else if (rs.meta.logoMode === "none") {
          rs.meta.logoDataUrl = "";
        }
        render();
      };
    });
    const logoFile = $("#rsLogoFile", root);
    if (logoFile) {
      logoFile.onchange = async () => {
        const file = (logoFile.files || [])[0];
        if (!file) return;
        rs.meta.logoDataUrl = await readFileAsDataUrl(file);
        render();
      };
    }
    root.querySelectorAll("[data-rs-class]").forEach(b => {
      b.onclick = () => { rs.meta.classification.mode = b.dataset.rsClass; render(); };
    });
    [["rsClassL1", "line1"], ["rsClassL2", "line2"], ["rsClassColor", "color"]].forEach(([id, key]) => {
      const el = $(`#${id}`, root);
      if (el) el.oninput = () => { rs.meta.classification[key] = el.value; };
    });
    [["rsSignLabel", "label"], ["rsSignName", "name"], ["rsSignRank", "rank"], ["rsSignRole", "role"]].forEach(([id, key]) => {
      const el = $(`#${id}`, root);
      if (el) el.oninput = () => { rs.meta.signature[key] = el.value; };
    });
    const signFile = $("#rsSignFile", root);
    if (signFile) {
      signFile.onchange = async () => {
        const file = (signFile.files || [])[0];
        if (!file) return;
        rs.meta.signature.imageDataUrl = await readFileAsDataUrl(file);
        render();
      };
    }
    const saveProf = $("#rsSaveProfile", root);
    if (saveProf) saveProf.onclick = saveProfile;

    /* ---- Etapa 2: seções ---- */
    root.querySelectorAll("[data-rs-secon]").forEach(cb => {
      cb.onchange = () => {
        const s = rs.sections.find(x => x.id === cb.dataset.rsSecon);
        if (s) s.on = cb.checked;
        render();
      };
    });
    root.querySelectorAll("[data-rs-sectitle]").forEach(inp => {
      inp.oninput = () => {
        const s = rs.sections.find(x => x.id === inp.dataset.rsSectitle);
        if (s) s.title = inp.value;
      };
    });
    root.querySelectorAll("[data-rs-secup]").forEach(b => {
      b.onclick = () => { moveItem(rs.sections, b.dataset.rsSecup, -1); render(); };
    });
    root.querySelectorAll("[data-rs-secdown]").forEach(b => {
      b.onclick = () => { moveItem(rs.sections, b.dataset.rsSecdown, 1); render(); };
    });
    root.querySelectorAll("[data-rs-subon]").forEach(cb => {
      cb.onchange = () => {
        const s = rs.analysisSubs.find(x => x.id === cb.dataset.rsSubon);
        if (s) s.on = cb.checked;
        render();
      };
    });
    root.querySelectorAll("[data-rs-subtitle]").forEach(inp => {
      inp.oninput = () => {
        const s = rs.analysisSubs.find(x => x.id === inp.dataset.rsSubtitle);
        if (s) s.title = inp.value;
      };
    });
    root.querySelectorAll("[data-rs-subup]").forEach(b => {
      b.onclick = () => { moveItem(rs.analysisSubs, b.dataset.rsSubup, -1); render(); };
    });
    root.querySelectorAll("[data-rs-subdown]").forEach(b => {
      b.onclick = () => { moveItem(rs.analysisSubs, b.dataset.rsSubdown, 1); render(); };
    });
    const refs = $("#rsRefs", root);
    if (refs) {
      refs.oninput = () => {
        rs.references = refs.value.split("\n").map(s => s.trim()).filter(Boolean);
      };
    }

    /* ---- Etapa 2: visuais ---- */
    root.querySelectorAll("[data-rs-visual]").forEach(cb => {
      cb.onchange = () => {
        const id = cb.dataset.rsVisual;
        rs.visuals[id] = cb.checked;
        if (cb.checked && !rs.visualPreviews[id]) {
          const png = renderVisual(id);
          if (png) rs.visualPreviews[id] = png;
          else toast(t("visualFail", "Não foi possível gerar a pré-visualização deste gráfico."));
        }
        render();
      };
    });
    const addImg = $("#rsAddImage", root);
    const ownFile = $("#rsOwnImageFile", root);
    if (addImg && ownFile) {
      addImg.onclick = () => ownFile.click();
      ownFile.onchange = async () => {
        const file = (ownFile.files || [])[0];
        if (!file) return;
        const dataUrl = await readFileAsDataUrl(file);
        if (!dataUrl) return;
        rs.customImages.push({
          id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          caption: "", dataUrl, section: (rs.analysisSubs.find(s => s.on) || { id: "tecnica" }).id
        });
        render();
      };
    }
    root.querySelectorAll("[data-rs-imgcap]").forEach(inp => {
      inp.oninput = () => {
        const img = rs.customImages.find(x => x.id === inp.dataset.rsImgcap);
        if (img) img.caption = inp.value;
      };
    });
    root.querySelectorAll("[data-rs-imgsec]").forEach(sel => {
      sel.onchange = () => {
        const img = rs.customImages.find(x => x.id === sel.dataset.rsImgsec);
        if (img) img.section = sel.value;
      };
    });
    root.querySelectorAll("[data-rs-delimg]").forEach(b => {
      b.onclick = () => { rs.customImages = rs.customImages.filter(x => x.id !== b.dataset.rsDelimg); render(); };
    });

    /* ---- Etapa 2: IA ---- */
    const aiTone = $("#rsAiTone", root);
    if (aiTone) aiTone.onchange = () => { rs.ai.tone = aiTone.value; };
    const aiDepth = $("#rsAiDepth", root);
    if (aiDepth) aiDepth.onchange = () => { rs.ai.depth = aiDepth.value; };
    const aiGuide = $("#rsAiGuidelines", root);
    if (aiGuide) {
      /* Sem maxlength: o contador só é redesenhado ao sair do campo, para não
         perder a posição do cursor enquanto o usuário digita um texto longo. */
      aiGuide.oninput = () => { rs.ai.guidelines = aiGuide.value; };
      aiGuide.onchange = () => { rs.ai.guidelines = aiGuide.value; renderVoiceRow(root); };
    }
    const btnVoice = $("#rsBtnVoice", root);
    if (btnVoice) btnVoice.onclick = () => toggleVoiceRecording();
    const aiExp = $("#rsAiExplain", root);
    if (aiExp) aiExp.onchange = () => { rs.ai.explainVisuals = aiExp.checked; };

    /* ---- Etapa 3 ---- */
    const genAi = $("#rsGenAi", root);
    if (genAi) genAi.onclick = () => requestAiDraft(null, "");
    const regen = $("#rsRegenBtn", root);
    if (regen) {
      regen.onclick = () => {
        const sel = $("#rsRegenSection", root);
        const hint = $("#rsRegenHint", root);
        requestAiDraft(sel ? sel.value : null, hint ? hint.value : "");
      };
    }
    const dlDocx = $("#rsDownloadDocx", root);
    if (dlDocx) dlDocx.onclick = downloadDocx;
    const dlPdf = $("#rsDownloadPdf", root);
    if (dlPdf) dlPdf.onclick = downloadPdf;
    const saveDr = $("#rsSaveDraft", root);
    if (saveDr) saveDr.onclick = saveDraftToProject;

    /* Edições diretas na folha A4 voltam para o estado do rascunho. */
    root.querySelectorAll("#rsSheet [contenteditable=\"true\"]").forEach(el => {
      el.addEventListener("blur", () => syncSheetEdits(root), { once: false });
    });
  }

  /** Lê de volta os parágrafos e títulos editados na folha A4. */
  function syncSheetEdits(root) {
    const sheet = $("#rsSheet", root);
    if (!sheet) return;
    const spec = buildSpec();
    const edited = {};
    sheet.querySelectorAll("[data-rs-edit]").forEach(el => {
      const i = Number(el.dataset.rsEdit);
      const blk = spec.blocks[i];
      if (!blk) return;
      edited[i] = el.textContent.trim();
    });
    /* Reassocia cada parágrafo editado à sua seção de origem. */
    let currentSection = "";
    spec.blocks.forEach((blk, i) => {
      if (blk.kind === "heading") {
        if (blk.level === 1) {
          const sec = rs.sections.find(s => s.title === blk.text);
          currentSection = sec ? sec.id : "";
          if (sec && edited[i] && edited[i] !== blk.text) sec.title = edited[i];
        } else if (blk.level === 2) {
          const sub = rs.analysisSubs.find(s => s.title === blk.text);
          currentSection = sub ? `analise:${sub.id}` : currentSection;
          if (sub && edited[i] && edited[i] !== blk.text) sub.title = edited[i];
        }
        return;
      }
      if (blk.kind === "paragraph" && currentSection && edited[i] !== undefined) {
        const d = rs.draft[currentSection] || { paragraphs: [], alineas: [] };
        const idx = d.paragraphs.indexOf(blk.text);
        if (idx >= 0) d.paragraphs[idx] = edited[i];
        rs.draft[currentSection] = d;
      }
    });
  }

  async function loadProjectLogo() {
    const core = window.MyPlanStateBridge || window.FeriasApp;
    const st = core && typeof core.getState === "function" ? core.getState() : null;
    const url = (st && st.params && (st.params.customLogo || st.params.logoDataUrl || st.params.logo)) || "";
    if (/^\/api\/attachments\/[a-zA-Z0-9_]+$/.test(url)) {
      // logo salva como anexo do projeto: converte em data URL para o DOCX/PDF
      try {
        const r = await fetch(url, { credentials: "same-origin" });
        if (!r.ok) return "";
        const blob = await r.blob();
        return await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(String(fr.result || "")); fr.onerror = () => res(""); fr.readAsDataURL(blob); });
      } catch { return ""; }
    }
    return String(url || "");
  }

  /* ==========================================================================
     12. API PÚBLICA
     ========================================================================== */

  async function mountAndRender(opts = {}) {
    const host = String(opts.host || "view-pro-reports");
    hostId = host;
    scenarioProvider = typeof opts.scenarioProvider === "function" ? opts.scenarioProvider : null;

    if (opts.source) rs.source = String(opts.source);
    rs.lockSource = Boolean(opts.lockSource);
    enforceSourceGuard();
    if (opts.scenarioId) rs.qt.scenarioId = String(opts.scenarioId);
    if (opts.horizon) rs.qt.horizon = Number(opts.horizon);

    /* qt-planning-export.js é lazy: sem ele a galeria perderia os Gráficos 1,
       2, 3 e a curva de experiência. Carrega e redesenha quando chegar. */
    ensureQtExport();

    /* O perfil padrão só é lido uma vez por sessão, para não sobrescrever
       metadados que o usuário acabou de digitar numa remontagem do host. */
    if (!profileLoaded) {
      loadProfile();
      prefillSignatureFromUser();
      profileLoaded = true;
      render();
      await loadDrafts();
    }
    render();
  }

  function reset() {
    rs = createState();
    profileLoaded = false;
  }

  window.MyPlanReportStudio = {
    mountAndRender,
    render,
    reset,
    buildSpec,
    collectAcronyms,
    availableSources,
    /* exposto para os testes de blindagem */
    _state: () => rs,
    _enforceSourceGuard: enforceSourceGuard
  };
})();
