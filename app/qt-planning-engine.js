/* ============================================================================
   My Plan — Motor Matemático Único: Planejamento QT F-39 Gripen & F-5 (v86)
   Puro, determinístico e testável (Browser UMD + Node.js).
   Acesso exclusivo: Modo Profissional + Conta Super Admin.
   ============================================================================ */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.MyPlanQtPlanningEngine = api;
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";

  const BASE_YEAR = 2026;
  const END_YEAR = 2040;
  const YEARS = Array.from({ length: END_YEAR - BASE_YEAR + 1 }, (_, i) => BASE_YEAR + i);

  const RANK_ORDER_SEPARATED = ["2T", "1T", "CP", "MJ", "TC", "CL"];
  /* Postos de Tenente: sempre visíveis no QT (agrupado "TEN" ou separado 2T/1T). */
  const TENENTE_RANK_KEYS = new Set(["2T", "1T", "TEN"]);
  const RANK_ORDER_GROUPED = ["TEN", "CP", "MJ", "TC", "CL"];

  /**
   * Origens possíveis de um piloto que ingressa no F-39.
   * Só a A-29 é esteira de formação própria; F-5M, A-1M e OUTRO são
   * transferências de pilotos já formados e operacionais, e seguem a mesma
   * regra de posto e de permanência.
   */
  const ORIGIN_OPTIONS = ["F-5", "A-29", "A-1M", "OUTRO"];
  const ORIGIN_LABELS = { "F-5": "F-5M", "A-29": "A-29", "A-1M": "A-1M", OUTRO: "Outro" };

  function normalizeOrigin(origin) {
    const o = String(origin || "").trim().toUpperCase();
    if (o === "A-29" || o === "A29") return "A-29";
    if (o === "A-1M" || o === "A1M" || o === "A-1") return "A-1M";
    if (o === "OUTRO" || o === "OUTROS" || o === "OTHER") return "OUTRO";
    return "F-5";
  }

  /** Apenas a A-29 depende do Biposto e forma Tenentes. */
  function isA29Pipeline(origin) {
    return normalizeOrigin(origin) === "A-29";
  }

  const RANK_LABELS = {
    "2T": "2º Ten",
    "1T": "1º Ten",
    "TEN": "Tenente",
    "CP": "Capitão",
    "MJ": "Major",
    "TC": "Ten Cel",
    "CL": "Coronel"
  };

  const EXP_BANDS = [
    { id: "lt90", label: "<90h", min: 0, max: 90 },
    { id: "90_300", label: "90–300h", min: 90, max: 300 },
    { id: "300_500", label: "300–500h", min: 300, max: 500 },
    { id: "500_750", label: "500–750h", min: 500, max: 750 },
    { id: "750_1000", label: "750–1000h", min: 750, max: 1000 },
    { id: "gt1000", label: ">1000h", min: 1000, max: Infinity }
  ];

  const CAREER_PRESETS = {
    qoav_default: {
      id: "qoav_default",
      name: "Preset A — Padrão Atual QOAv (Default)",
      asp2t: 1,
      t2: 2,
      t1: 5,
      cp: 6,
      mj: 5,
      tc: 5,
      cl: 4
    },
    ref_5_5: {
      id: "ref_5_5",
      name: "Preset B — Referência 5+5 (Apresentação F-39)",
      asp2t: 1,
      t2: 2,
      t1: 6,
      cp: 5,
      mj: 5,
      tc: 5,
      cl: 4
    }
  };

  /* ---------- Relação Nominal Pré-Populada F-5 (2026 — 30 Pilotos) ---------- */
  const DEFAULT_F5_ROSTER_2026 = [
    { id: "f5_01", uae: "1° GAVCA", turmaAfa: 2006, tempoUae2026: 10, fullName: "GUSTTAVO FREITAS DE SOUZA", warName: "FREITAS", isComandante: true, isOperacoes: false, isPfo: false, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: 2028 },
    { id: "f5_02", uae: "1° GAVCA", turmaAfa: 2009, tempoUae2026: 1, fullName: "FELIPE DE BARROS LIMA DUARTE PEREIRA", warName: "DUARTE", isComandante: false, isOperacoes: true, isPfo: false, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: 2028 },
    { id: "f5_03", uae: "1° GAVCA", turmaAfa: 2013, tempoUae2026: 7, fullName: "ANDRÉ FELIPE OLIVEIRA DOS SANTOS", warName: "ANDRÉ", isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: null },
    { id: "f5_04", uae: "1° GAVCA", turmaAfa: 2014, tempoUae2026: 6, fullName: "LEONARDO TOSTO LIMA", warName: "TOSTO", isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: true, prorrogacaoAnos: 0, expectedExitYear: null },
    { id: "f5_05", uae: "1° GAVCA", turmaAfa: 2014, tempoUae2026: 6, fullName: "DIEGO ARAUJO DE CARVALHO", warName: "DIEGO CARVALHO", isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: null },
    { id: "f5_06", uae: "1° GAVCA", turmaAfa: 2015, tempoUae2026: 5, fullName: "THOMAS OLIVEIRA DA COSTA", warName: "THOMAS", isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: null },
    { id: "f5_07", uae: "1° GAVCA", turmaAfa: 2017, tempoUae2026: 3, fullName: "JOSE ANCHIETA FERNANDES LIBERATO FILHO", warName: "ANCHIETA", isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: null },
    { id: "f5_08", uae: "1° GAVCA", turmaAfa: 2017, tempoUae2026: 3, fullName: "GILSON BENTO DE ARAÚJO JUNIOR", warName: "BENTO", isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: null },
    { id: "f5_09", uae: "1° GAVCA", turmaAfa: 2018, tempoUae2026: 2, fullName: "JOAO PEDRO CAMPAGNOLLO", warName: "CAMPAGNOLLO", isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: null },
    { id: "f5_10", uae: "1° GAVCA", turmaAfa: 2018, tempoUae2026: 2, fullName: "RAFAEL KABZAS", warName: "KABZAS", isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: null },
    { id: "f5_11", uae: "1° GAVCA", turmaAfa: 2018, tempoUae2026: 2, fullName: "CAIO FELIPE MENDONÇA LEITÃO", warName: "MENDONÇA", isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: null },
    { id: "f5_12", uae: "1° GAVCA", turmaAfa: 2019, tempoUae2026: 1, fullName: "BRUNO EIRAS DA CRUZ", warName: "EIRAS", isComandante: false, isOperacoes: false, isPfo: true, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: null },
    { id: "f5_13", uae: "1° GAVCA", turmaAfa: 2019, tempoUae2026: 1, fullName: "MATHEUS JOSÉ DA SILVA ARAÚJO", warName: "SILVA ARAÚJO", isComandante: false, isOperacoes: false, isPfo: true, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: null },
    { id: "f5_14", uae: "1° GAVCA", turmaAfa: 2019, tempoUae2026: 1, fullName: "GIANFRANCO SANTIAGO SPATTI", warName: "SPATTI", isComandante: false, isOperacoes: false, isPfo: true, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: null },
    { id: "f5_15", uae: "1°/14° GAV", turmaAfa: 2004, tempoUae2026: 10, fullName: "ANGELO MACIEL DE FLORENÇA", warName: "FLORENÇA", isComandante: true, isOperacoes: false, isPfo: false, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: 2028 },
    { id: "f5_16", uae: "1°/14° GAV", turmaAfa: 2010, tempoUae2026: 1, fullName: "VINÍCIUS TICIANELLI", warName: "TICIANELLI", isComandante: false, isOperacoes: true, isPfo: false, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: 2028 },
    { id: "f5_17", uae: "1°/14° GAV", turmaAfa: 2015, tempoUae2026: 5, fullName: "BRUNO IHA", warName: "IHA", isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: null },
    { id: "f5_18", uae: "1°/14° GAV", turmaAfa: 2015, tempoUae2026: 5, fullName: "BRENO HENRIQUE LOREDO DO NASCIMENTO", warName: "LOREDO", isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: null },
    { id: "f5_19", uae: "1°/14° GAV", turmaAfa: 2016, tempoUae2026: 4, fullName: "MARCOS VINÍCIUS BENTES CORRÊA", warName: "BENTES", isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: null },
    { id: "f5_20", uae: "1°/14° GAV", turmaAfa: 2016, tempoUae2026: 4, fullName: "JOÃO VICTOR BENTES CORRÊA", warName: "JOÃO CORRÊA", isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: null },
    { id: "f5_21", uae: "1°/14° GAV", turmaAfa: 2016, tempoUae2026: 3, fullName: "MATHEUS BECKER MOTTA", warName: "MOTTA", isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: null },
    { id: "f5_22", uae: "1°/14° GAV", turmaAfa: 2016, tempoUae2026: 4, fullName: "CARLOS HENRIQUE SILVA DOS SANTOS", warName: "SANTOS", isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: null },
    { id: "f5_23", uae: "1°/14° GAV", turmaAfa: 2017, tempoUae2026: 3, fullName: "CARLOS THOMAZ MIRANDA DE OLIVEIRA LEITE", warName: "LEITE", isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: null },
    { id: "f5_24", uae: "1°/14° GAV", turmaAfa: 2017, tempoUae2026: 3, fullName: "ANDRÉ RISALI", warName: "RISALI", isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: null },
    { id: "f5_25", uae: "1°/14° GAV", turmaAfa: 2017, tempoUae2026: 3, fullName: "GUILHERME RUSSO DIOGO", warName: "RUSSO", isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: null },
    { id: "f5_26", uae: "1°/14° GAV", turmaAfa: 2018, tempoUae2026: 2, fullName: "DANIEL DE LIMA BENTO", warName: "DANIEL LIMA", isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: null },
    { id: "f5_27", uae: "1°/14° GAV", turmaAfa: 2018, tempoUae2026: 2, fullName: "IGOR DE PÁDUA DUTRA", warName: "DUTRA", isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: null },
    { id: "f5_28", uae: "1°/14° GAV", turmaAfa: 2018, tempoUae2026: 2, fullName: "RENAN DANIEL BASSO", warName: "RENAN BASSO", isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: null },
    { id: "f5_29", uae: "1°/14° GAV", turmaAfa: 2019, tempoUae2026: 1, fullName: "GABRIEL DE ANDRADE VARGAS", warName: "DE ANDRADE", isComandante: false, isOperacoes: false, isPfo: true, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: null },
    { id: "f5_30", uae: "1°/14° GAV", turmaAfa: 2019, tempoUae2026: 1, fullName: "BRENO DANELIU FICAGNA TAVARES", warName: "FICAGNA", isComandante: false, isOperacoes: false, isPfo: true, isNaoOrganico: false, prorrogacaoAnos: 0, expectedExitYear: null }
  ].map(p => ({
    ...p,
    entryYear: BASE_YEAR - p.tempoUae2026 + 1,
    rankShiftYears: 0,
    manualRankOverride: ""
  }));

  /* ---------- Espelho Base 2026 do 1º GDA (F-39 — 15 Pilotos) ---------- */
  const DEFAULT_F39_ROSTER_2026 = [
    { id: "f39_01", warName: "CMT 1º GDA", turmaAfa: 2006, origin: "F-5", entryYear: 2020, expectedExitYear: 2028, isComandante: true, isOperacoes: false, isPfo: false, isNaoOrganico: false, priorF39Hours: 520, rankShiftYears: 0, manualRankOverride: "" },
    { id: "f39_02", warName: "OP 1º GDA", turmaAfa: 2007, origin: "F-5", entryYear: 2021, expectedExitYear: 2028, isComandante: false, isOperacoes: true, isPfo: false, isNaoOrganico: false, priorF39Hours: 460, rankShiftYears: 0, manualRankOverride: "" },
    { id: "f39_03", warName: "GDA-03 (T08)", turmaAfa: 2008, origin: "F-5", entryYear: 2021, expectedExitYear: 2028, isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, priorF39Hours: 430, rankShiftYears: 0, manualRankOverride: "" },
    { id: "f39_04", warName: "GDA-04 (T09)", turmaAfa: 2009, origin: "F-5", entryYear: 2022, expectedExitYear: 2029, isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, priorF39Hours: 360, rankShiftYears: 0, manualRankOverride: "" },
    { id: "f39_05", warName: "GDA-05 (T09)", turmaAfa: 2009, origin: "F-5", entryYear: 2022, expectedExitYear: 2029, isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, priorF39Hours: 340, rankShiftYears: 0, manualRankOverride: "" },
    { id: "f39_06", warName: "GDA-06 (T10)", turmaAfa: 2010, origin: "F-5", entryYear: 2023, expectedExitYear: 2030, isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, priorF39Hours: 290, rankShiftYears: 0, manualRankOverride: "" },
    { id: "f39_07", warName: "GDA-07 (T10)", turmaAfa: 2010, origin: "F-5", entryYear: 2023, expectedExitYear: 2030, isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, priorF39Hours: 280, rankShiftYears: 0, manualRankOverride: "" },
    { id: "f39_08", warName: "GDA-08 (T10)", turmaAfa: 2010, origin: "F-5", entryYear: 2023, expectedExitYear: 2030, isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, priorF39Hours: 270, rankShiftYears: 0, manualRankOverride: "" },
    { id: "f39_09", warName: "GDA-09 (T11)", turmaAfa: 2011, origin: "F-5", entryYear: 2024, expectedExitYear: 2031, isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, priorF39Hours: 210, rankShiftYears: 0, manualRankOverride: "" },
    { id: "f39_10", warName: "GDA-10 (T11)", turmaAfa: 2011, origin: "F-5", entryYear: 2024, expectedExitYear: 2031, isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, priorF39Hours: 200, rankShiftYears: 0, manualRankOverride: "" },
    { id: "f39_11", warName: "GDA-11 (T12)", turmaAfa: 2012, origin: "F-5", entryYear: 2024, expectedExitYear: 2031, isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, priorF39Hours: 190, rankShiftYears: 0, manualRankOverride: "" },
    { id: "f39_12", warName: "GDA-12 (T13)", turmaAfa: 2013, origin: "F-5", entryYear: 2025, expectedExitYear: 2032, isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, priorF39Hours: 120, rankShiftYears: 0, manualRankOverride: "" },
    { id: "f39_13", warName: "GDA-13 (T14)", turmaAfa: 2014, origin: "F-5", entryYear: 2025, expectedExitYear: 2032, isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, priorF39Hours: 110, rankShiftYears: 0, manualRankOverride: "" },
    { id: "f39_14", warName: "GDA-14 (T15)", turmaAfa: 2015, origin: "F-5", entryYear: 2026, expectedExitYear: 2033, isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, priorF39Hours: 45, rankShiftYears: 0, manualRankOverride: "" },
    { id: "f39_15", warName: "GDA-15 (T15)", turmaAfa: 2015, origin: "F-5", entryYear: 2026, expectedExitYear: 2033, isComandante: false, isOperacoes: false, isPfo: false, isNaoOrganico: false, priorF39Hours: 45, rankShiftYears: 0, manualRankOverride: "" }
  ];

  /* ---------- Curva Base de Frota F-39 (2026–2040) ---------- */
  const DEFAULT_FLEET_2026_2040 = {
    2026: { mono: 10, bi: 0, totalManual: null, hoursPerAnv: 150, totalHoursManual: null },
    2027: { mono: 12, bi: 0, totalManual: null, hoursPerAnv: 150, totalHoursManual: null },
    2028: { mono: 16, bi: 0, totalManual: null, hoursPerAnv: 150, totalHoursManual: null },
    2029: { mono: 20, bi: 0, totalManual: null, hoursPerAnv: 150, totalHoursManual: null },
    2030: { mono: 23, bi: 2, totalManual: null, hoursPerAnv: 150, totalHoursManual: null },
    2031: { mono: 26, bi: 5, totalManual: null, hoursPerAnv: 150, totalHoursManual: null },
    2032: { mono: 28, bi: 8, totalManual: null, hoursPerAnv: 150, totalHoursManual: null },
    2033: { mono: 32, bi: 8, totalManual: null, hoursPerAnv: 150, totalHoursManual: null },
    2034: { mono: 36, bi: 8, totalManual: null, hoursPerAnv: 150, totalHoursManual: null },
    2035: { mono: 40, bi: 8, totalManual: null, hoursPerAnv: 150, totalHoursManual: null },
    2036: { mono: 44, bi: 8, totalManual: null, hoursPerAnv: 150, totalHoursManual: null },
    2037: { mono: 44, bi: 8, totalManual: null, hoursPerAnv: 150, totalHoursManual: null },
    2038: { mono: 44, bi: 8, totalManual: null, hoursPerAnv: 150, totalHoursManual: null },
    2039: { mono: 44, bi: 8, totalManual: null, hoursPerAnv: 150, totalHoursManual: null },
    2040: { mono: 44, bi: 8, totalManual: null, hoursPerAnv: 150, totalHoursManual: null }
  };

  /* ---------- Plano Base de Ingressos F-39 (2027–2040) ---------- */
  const DEFAULT_INTAKES_2027_2040 = [
    { id: "in_2027_1", year: 2027, origin: "F-5", turmaAfa: 2016, count: 3, allowPreBiposto: false },
    { id: "in_2028_1", year: 2028, origin: "F-5", turmaAfa: 2016, count: 1, allowPreBiposto: false },
    { id: "in_2028_2", year: 2028, origin: "F-5", turmaAfa: 2017, count: 4, allowPreBiposto: false },
    { id: "in_2029_1", year: 2029, origin: "F-5", turmaAfa: 2018, count: 5, allowPreBiposto: false },
    { id: "in_2030_1", year: 2030, origin: "F-5", turmaAfa: 2019, count: 2, allowPreBiposto: false },
    // A-29 pós-Biposto: turmas avançam pelo pipeline AFA→F-39 (padrão 7 anos), recuperando
    // em 2030–2031 as turmas 2020–2022 que estavam no A-29 (sem pular turma) — chegam como 1T/CP.
    { id: "in_2030_2", year: 2030, origin: "A-29", turmaAfa: 2020, count: 2, allowPreBiposto: false },
    { id: "in_2030_3", year: 2030, origin: "A-29", turmaAfa: 2021, count: 2, allowPreBiposto: false },
    { id: "in_2030_4", year: 2030, origin: "A-29", turmaAfa: 2022, count: 2, allowPreBiposto: false },
    { id: "in_2031_1", year: 2031, origin: "A-29", turmaAfa: 2023, count: 5, allowPreBiposto: false },
    { id: "in_2031_2", year: 2031, origin: "A-29", turmaAfa: 2024, count: 5, allowPreBiposto: false },
    { id: "in_2032_1", year: 2032, origin: "A-29", turmaAfa: 2025, count: 9, allowPreBiposto: false },
    { id: "in_2033_1", year: 2033, origin: "A-29", turmaAfa: 2026, count: 9, allowPreBiposto: false },
    { id: "in_2034_1", year: 2034, origin: "A-29", turmaAfa: 2027, count: 9, allowPreBiposto: false },
    { id: "in_2035_1", year: 2035, origin: "A-29", turmaAfa: 2028, count: 9, allowPreBiposto: false },
    { id: "in_2036_1", year: 2036, origin: "A-29", turmaAfa: 2029, count: 9, allowPreBiposto: false },
    { id: "in_2037_1", year: 2037, origin: "A-29", turmaAfa: 2030, count: 9, allowPreBiposto: false },
    { id: "in_2038_1", year: 2038, origin: "A-29", turmaAfa: 2031, count: 10, allowPreBiposto: false },
    { id: "in_2039_1", year: 2039, origin: "A-29", turmaAfa: 2032, count: 9, allowPreBiposto: false },
    { id: "in_2040_1", year: 2040, origin: "A-29", turmaAfa: 2033, count: 9, allowPreBiposto: false }
  ];

  /* Anos entre a formatura AFA e o ingresso no F-39 via A-29 (ASP + 2T + instrução/esquadrão A-29). */
  const DEFAULT_A29_PIPELINE_YEARS = 7;
  function getA29PipelineYears(scenario) {
    const n = Math.round(Number(scenario?.a29PipelineYears));
    return Number.isFinite(n) && n >= 3 && n <= 12 ? n : DEFAULT_A29_PIPELINE_YEARS;
  }
  /* Turma AFA ideal para um ingresso A-29 no ano informado (a mais nova já pronta para o F-39). */
  function getIdealA29Turma(year, scenario) {
    return Number(year) - getA29PipelineYears(scenario);
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function applyRounding(value, mode) {
    const n = Number(value) || 0;
    if (mode === "ceil") return Math.ceil(n - 1e-9);
    if (mode === "round") return Math.round(n);
    return Math.floor(n + 1e-9);
  }

  /* ---------- 2.1. Regra de Carreira e Promoção (TMPP / Interstício) ---------- */
  function getCareerMilestones(tmppRaw) {
    const base = CAREER_PRESETS.qoav_default;
    const t = tmppRaw && typeof tmppRaw === "object" ? tmppRaw : {};
    const asp2t = Math.max(0, Number(t.asp2t ?? base.asp2t));
    const t2 = Math.max(1, Number(t.t2 ?? base.t2));
    const t1 = Math.max(1, Number(t.t1 ?? base.t1));
    const cp = Math.max(1, Number(t.cp ?? base.cp));
    const mj = Math.max(1, Number(t.mj ?? base.mj));
    const tc = Math.max(1, Number(t.tc ?? base.tc));
    const cl = Math.max(1, Number(t.cl ?? base.cl));

    const promo2t1t = asp2t + t2;
    const promo1tcp = promo2t1t + t1;
    const promocpmj = promo1tcp + cp;
    const promomjtc = promocpmj + mj;
    const promotccl = promomjtc + tc;
    const endCl = promotccl + cl;

    return { asp2t, t2, t1, cp, mj, tc, cl, promo2t1t, promo1tcp, promocpmj, promomjtc, promotccl, endCl };
  }

  /**
   * Regra Obrigatória da Virada de Ano:
   * No ano de promoção de fim de ano (ex: MJ/TC em Turma + 19), o oficial
   * conta no posto ANTERIOR (MJ) durante todo o ano, passando a contar no
   * posto NOVO (TC_1) apenas no ano seguinte (Turma + 20).
   */
  function computeRankForYear(turmaAfa, year, tmpp, override) {
    const m = getCareerMilestones(tmpp);
    const ov = override && typeof override === "object" ? override : {};

    if (ov.manualByYear && ov.manualByYear[year]) {
      const r = String(ov.manualByYear[year]).toUpperCase();
      return { rank: r, stageLabel: `${r} (Manual)`, isPromoYear: false, nextRank: r, offset: year - turmaAfa };
    }
    if (ov.manualRankOverride && ["2T", "1T", "CP", "MJ", "TC", "CL"].includes(String(ov.manualRankOverride).toUpperCase())) {
      const r = String(ov.manualRankOverride).toUpperCase();
      return { rank: r, stageLabel: `${r} (Fixo)`, isPromoYear: false, nextRank: r, offset: year - turmaAfa };
    }

    const shift = Number(ov.shiftYears || ov.rankShiftYears || 0) || 0;
    const offset = (Number(year) - Number(turmaAfa)) + shift;

    if (offset <= m.asp2t) {
      return {
        rank: "2T",
        stageLabel: offset <= 1 ? "ASP/2T" : "2T_1",
        isPromoYear: false,
        nextRank: "2T",
        offset
      };
    }
    if (offset <= m.promo2t1t) {
      const yrInRank = offset - m.asp2t;
      const isPromo = offset === m.promo2t1t;
      return {
        rank: "2T",
        stageLabel: isPromo ? "2T/1T" : `2T_${yrInRank}`,
        isPromoYear: isPromo,
        nextRank: isPromo ? "1T" : "2T",
        offset
      };
    }
    if (offset <= m.promo1tcp) {
      const yrInRank = offset - m.promo2t1t;
      const isPromo = offset === m.promo1tcp;
      return {
        rank: "1T",
        stageLabel: isPromo ? "1T/CP" : `1T_${yrInRank}`,
        isPromoYear: isPromo,
        nextRank: isPromo ? "CP" : "1T",
        offset
      };
    }
    if (offset <= m.promocpmj) {
      const yrInRank = offset - m.promo1tcp;
      const isPromo = offset === m.promocpmj;
      return {
        rank: "CP",
        stageLabel: isPromo ? "CP/MJ" : `CP_${yrInRank}`,
        isPromoYear: isPromo,
        nextRank: isPromo ? "MJ" : "CP",
        offset
      };
    }
    if (offset <= m.promomjtc) {
      const yrInRank = offset - m.promocpmj;
      const isPromo = offset === m.promomjtc;
      return {
        rank: "MJ",
        stageLabel: isPromo ? "MJ/TC" : `MJ_${yrInRank}`,
        isPromoYear: isPromo,
        nextRank: isPromo ? "TC" : "MJ",
        offset
      };
    }
    if (offset <= m.promotccl) {
      const yrInRank = offset - m.promomjtc;
      const isPromo = offset === m.promotccl;
      return {
        rank: "TC",
        stageLabel: isPromo ? "TC/CL" : `TC_${yrInRank}`,
        isPromoYear: isPromo,
        nextRank: isPromo ? "CL" : "TC",
        offset
      };
    }
    const yrCl = Math.max(1, offset - m.promotccl);
    return {
      rank: "CL",
      stageLabel: `CL_${yrCl}`,
      isPromoYear: false,
      nextRank: "CL",
      offset
    };
  }

  function mapDisplayRank(rank, groupTenentes) {
    const r = String(rank || "").toUpperCase();
    if (groupTenentes && (r === "2T" || r === "1T" || r === "TEN")) return "TEN";
    return r;
  }

  function getOrderedRanks(groupTenentes) {
    return groupTenentes ? [...RANK_ORDER_GROUPED] : [...RANK_ORDER_SEPARATED];
  }

  /**
   * Regra Estrita de Ocultação de Postos Zerados:
   * Retorna somente os postos cujo somatório ao longo de todos os anos exibidos é > 0.
   */
  function filterNonZeroRanks(yearRecords, groupTenentes, opts = {}) {
    const order = getOrderedRanks(groupTenentes);
    // Regra do QT F-39: os Tenentes NUNCA são ocultados, nem quando a janela
    // de anos exibida ainda está zerada — senão a série "Tenente" (agrupada)
    // ou "1º Ten"/"2º Ten" (separada) desaparece do gráfico e da tabela.
    const keepTen = opts.alwaysKeepTenentes !== false;
    return order.filter(rk =>
      (keepTen && TENENTE_RANK_KEYS.has(rk))
      || yearRecords.some(rec => (Number(rec.byRank?.[rk]) || 0) > 0)
    );
  }

  /* ---------- Meta Hierárquica (% <-> Proporção Direta) ---------- */
  function computeTargetPyramidShares(scenario) {
    const groupTenentes = Boolean(scenario.groupTenentes);
    const mode = scenario.pyramidMode === "ratio" ? "ratio" : "percent";
    const src = mode === "ratio" ? (scenario.pyramidRatios || {}) : (scenario.pyramidPercents || {});

    const rawTen = mode === "ratio"
      ? (Number(src.TEN ?? ((Number(src["2T"]) || 0) + (Number(src["1T"]) || 0))) || 0)
      : (Number(src.TEN ?? ((Number(src["2T"]) || 0) + (Number(src["1T"]) || 0))) || 0);

    const rawMap = groupTenentes
      ? {
          TEN: rawTen,
          CP: Number(src.CP) || 0,
          MJ: Number(src.MJ) || 0,
          TC: Number(src.TC) || 0,
          CL: Number(src.CL) || 0
        }
      : {
          "2T": Number(src["2T"]) || 0,
          "1T": src["1T"] !== undefined ? (Number(src["1T"]) || 0) : rawTen,
          CP: Number(src.CP) || 0,
          MJ: Number(src.MJ) || 0,
          TC: Number(src.TC) || 0,
          CL: Number(src.CL) || 0
        };

    const sum = Object.values(rawMap).reduce((a, b) => a + Math.max(0, b), 0);
    const out = {};
    Object.keys(rawMap).forEach(k => {
      out[k] = sum > 0 ? Math.round(((Math.max(0, rawMap[k]) / sum) * 100) * 10) / 10 : 0;
    });
    return out;
  }

  /* ---------- Fábrica de Cenários ---------- */
  function createDefaultF5Annual() {
    const out = {};
    YEARS.forEach(y => {
      out[y] = {
        effortHours: y <= 2035 ? 2800 : 2400,
        hoursPerPilot: 100,
        plannedPfos: null
      };
    });
    return out;
  }

  function createDefaultScenario(name = "Cenário Base (0 Atraso)", overrides = {}) {
    const base = {
      id: overrides.id || `scn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name,
      updatedAt: Date.now(),
      tmppPreset: "qoav_default",
      tmpp: { ...CAREER_PRESETS.qoav_default },
      groupTenentes: true,
      showExperienceCurve: false,
      bipostoDelayYears: 0,
      bipostoDelayMode: "full", // "full" | "origin_only"
      autoAdaptToBipostoDelay: true,
      basePfoYear: 2030,
      minHoursPerPilot: 100,
      idealMaxHoursPerPilot: 130,
      roundingMode: "floor", // "floor" | "round" | "ceil"
      attritionPct: 0,
      f39StandardStayYears: 7,
      f39MaxStayYears: 8,
      f5MaxStayYears: 8,
      enforceLeadership: false,
      maxPerTurma: 10,
      noSkipTurmas: true,
      a29PipelineYears: DEFAULT_A29_PIPELINE_YEARS,
      pyramidMode: "ratio", // "percent" | "ratio"
      pyramidRatios: { "2T": 0, "1T": 1, TEN: 1, CP: 2, MJ: 2, TC: 1, CL: 0 },
      pyramidPercents: { "2T": 0, "1T": 16.7, TEN: 16.7, CP: 33.3, MJ: 33.3, TC: 16.7, CL: 0 },
      secondBase: {
        criteriaMode: "pilots", // "pilots" | "aircraft" | "both"
        pilotsScope: "per_base", // "per_base" | "total"
        pilotsThreshold: 20,
        aircraftScope: "per_base", // "per_base" | "total"
        aircraftThreshold: 18,
        splitScope: "full" // "full" | "pilots_only"
      },
      fleetByYear: deepClone(DEFAULT_FLEET_2026_2040),
      f5StandardStayYears: 5,
      includeNonOrganicF5: false,
      f5Annual: createDefaultF5Annual(),
      f5Roster: deepClone(DEFAULT_F5_ROSTER_2026),
      f39BaseRoster: deepClone(DEFAULT_F39_ROSTER_2026),
      f39Intakes: deepClone(DEFAULT_INTAKES_2027_2040)
    };
    const merged = { ...base, ...overrides };
    if (overrides.secondBase) merged.secondBase = { ...base.secondBase, ...overrides.secondBase };
    if (overrides.tmpp) merged.tmpp = { ...base.tmpp, ...overrides.tmpp };
    if (overrides.fleetByYear) merged.fleetByYear = { ...base.fleetByYear, ...overrides.fleetByYear };
    if (overrides.f5Annual) merged.f5Annual = { ...base.f5Annual, ...overrides.f5Annual };
    return merged;
  }

  /* ---------- Padrão de Referência Estratégico (52 ANV · Biposto 2030 · 130h/anv · 90h/pil · 5-8a · 5% · 1TC/2MJ/8CP/7TEN) ---------- */
  function createStandardFleet52_130h() {
    const out = deepClone(DEFAULT_FLEET_2026_2040);
    YEARS.forEach(y => {
      if (out[y]) out[y].hoursPerAnv = 130;
    });
    return out;
  }

  function createStandardReferenceScenario(name = "Padrão Estratégico (52 ANV · 130h/90h)", overrides = {}) {
    const fleet = createStandardFleet52_130h();
    const base = createDefaultScenario(name, {
      bipostoDelayYears: 0,
      basePfoYear: 2030,
      minHoursPerPilot: 90,
      idealMaxHoursPerPilot: 130,
      roundingMode: "floor",
      attritionPct: 5,
      f39StandardStayYears: 5,
      f39MaxStayYears: 8,
      f5StandardStayYears: 5,
      f5MaxStayYears: 8,
      enforceLeadership: true,
      pyramidMode: "ratio",
      pyramidRatios: { "2T": 0, "1T": 7, TEN: 7, CP: 8, MJ: 2, TC: 1, CL: 0 },
      pyramidPercents: { "2T": 0, "1T": 38.9, TEN: 38.9, CP: 44.4, MJ: 11.1, TC: 5.6, CL: 0 },
      secondBase: {
        criteriaMode: "both",
        pilotsScope: "per_base",
        pilotsThreshold: 18,
        aircraftScope: "total",
        aircraftThreshold: 22,
        splitScope: "full"
      },
      fleetByYear: fleet,
      ...overrides
    });
    if (!overrides.f39Intakes) {
      base.f39Intakes = generateSuggestedIntakes(base);
    }
    return base;
  }

  function createPresetScenarios() {
    const s0 = createStandardReferenceScenario("Padrão Estratégico (52 ANV · 130h/90h)", { id: "scn_std_52" });
    const s1 = createDefaultScenario("Cenário Base (0 Atraso)", { id: "scn_base_0", bipostoDelayYears: 0 });
    const s2 = createDefaultScenario("Atraso Biposto +1 Ano", { id: "scn_delay_1", bipostoDelayYears: 1 });
    const s3 = createDefaultScenario("Atraso Biposto +2 Anos", { id: "scn_delay_2", bipostoDelayYears: 2 });
    const s4Fleet = deepClone(DEFAULT_FLEET_2026_2040);
    s4Fleet[2036] = { mono: 44, bi: 8, totalManual: 52, hoursPerAnv: 150, totalHoursManual: null };
    const s4 = createDefaultScenario("2º Lote 52 Anv", { id: "scn_lote_52", bipostoDelayYears: 0, fleetByYear: s4Fleet });
    return [s0, s1, s2, s3, s4];
  }

  /* ---------- Auxiliares de Ciclo de Vida F-5 ---------- */
  function getF5NaturalExitYear(pilot, f5StandardStayYears) {
    if (pilot.isComandante || pilot.isOperacoes) {
      const explicit = Number(pilot.expectedExitYear);
      if (Number.isFinite(explicit) && explicit >= BASE_YEAR + 1) return explicit;
      return Math.max(BASE_YEAR + 2, (Number(pilot.entryYear) || BASE_YEAR) + 2);
    }
    const stay = Math.max(1, Number(f5StandardStayYears) || 5);
    const prorrog = Math.max(0, Number(pilot.prorrogacaoAnos) || 0);
    const entry = Number(pilot.entryYear) || (BASE_YEAR - (Number(pilot.tempoUae2026) || 1) + 1);
    const tempoIn2026 = BASE_YEAR - entry + 1;
    if (entry <= BASE_YEAR && tempoIn2026 > stay) {
      return BASE_YEAR + 1 + prorrog;
    }
    return entry + stay + prorrog;
  }

  function isPilotPfoInYear(pilot, year) {
    if (pilot.isComandante || pilot.isOperacoes) return false;
    const entry = Number(pilot.entryYear) || BASE_YEAR;
    if (year <= BASE_YEAR) {
      return Boolean(pilot.isPfo) && year === BASE_YEAR && (Number(pilot.tempoUae2026 || 1) === 1);
    }
    return entry === year;
  }

  function isPilotEligibleForF39Drain(pilot, year, includeNonOrganicF5) {
    if (pilot.isComandante || pilot.isOperacoes) return false;
    if (pilot.isNaoOrganico && !includeNonOrganicF5) return false;
    if (isPilotPfoInYear(pilot, year)) return false;
    return true;
  }

  /* ==========================================================================
     Necessidade real de PFOs no F-5 — simulação ESTOQUE-E-FLUXO ano a ano
     com retroalimentação. Independe do que o usuário digitou em "PFOs
     Planejados": responde "quantos PFOs são de fato necessários".

     Regra crítica: os PFOs que entram no ano Y passam a integrar o efetivo
     ativo com tempoDeUae = 1 e PERMANECEM ativos de Y até Y + permanência − 1.
     Sem isso o estoque nunca se recompõe e o total explode (bug dos "132").

     opts: { from = 2027, to = 2035, drainedByYear = {} }
     @returns { byYear:[], total, years, perYear, startActive, startRoles }
     ========================================================================== */
  function computePfoRequirement(rawScenario, opts = {}) {
    const scenario = rawScenario && typeof rawScenario === "object" ? rawScenario : {};
    const from = Math.max(BASE_YEAR + 1, Math.round(Number(opts.from) || BASE_YEAR + 1));
    const to = Math.min(END_YEAR, Math.max(from, Math.round(Number(opts.to) || 2035)));
    const stay = Math.max(1, Number(scenario.f5StandardStayYears) || 5);
    const rounding = scenario.roundingMode || "floor";
    const drained = opts.drainedByYear && typeof opts.drainedByYear === "object" ? opts.drainedByYear : {};

    // Efetivo inicial de 2026 (padrão: 30 pilotos — 2 Cmt, 2 Operações, 26 operacionais/PFOs)
    // Um array vazio é um efetivo inicial vazio de verdade (não cai no padrão).
    const roster = Array.isArray(scenario.f5Roster) ? scenario.f5Roster : DEFAULT_F5_ROSTER_2026;
    const pool = roster.map((p, i) => {
      const entry = Number(p.entryYear) || (BASE_YEAR - (Number(p.tempoUae2026) || 1) + 1);
      return {
        id: p.id || `f5_${i}`,
        isComandante: Boolean(p.isComandante),
        isOperacoes: Boolean(p.isOperacoes),
        isNaoOrganico: Boolean(p.isNaoOrganico),
        entryYear: entry,
        exitYear: getF5NaturalExitYear({ ...p, entryYear: entry }, stay),
        drainedYear: null
      };
    });
    const startRoles = {
      cmt: pool.filter(p => p.isComandante).length,
      op: pool.filter(p => p.isOperacoes).length,
      operational: pool.filter(p => !p.isComandante && !p.isOperacoes).length
    };
    const startActive = pool.filter(p => p.entryYear <= BASE_YEAR && p.exitYear > BASE_YEAR).length;

    const byYear = [];
    let total = 0;
    for (let y = from; y <= to; y++) {
      const ann = (scenario.f5Annual && scenario.f5Annual[y]) || {};
      const effort = Math.max(0, Number(ann.effortHours ?? 2800));
      const perPilot = Math.max(1, Number(ann.hoursPerPilot ?? 100));
      const qtTarget = applyRounding(effort / perPilot, rounding);

      // Saídas naturais e drenagem para o F-39 no ano Y
      const exits = pool.filter(p => p.exitYear === y && !p.drainedYear).length;
      let toDrain = Math.max(0, Math.round(Number(drained[y]) || 0));
      if (toDrain > 0) {
        pool.forEach(p => {
          if (toDrain <= 0 || p.drainedYear || p.isComandante || p.isOperacoes) return;
          if (p.entryYear >= y || p.exitYear <= y) return;
          p.drainedYear = y;
          toDrain--;
        });
      }

      // Efetivo ativo ANTES dos novos PFOs (quem entrou em anos anteriores e continua)
      const activeBefore = pool.filter(p => p.entryYear < y && p.exitYear > y && (!p.drainedYear || p.drainedYear > y)).length;
      const need = Math.max(0, qtTarget - activeBefore);

      // Os PFOs do ano Y entram no estoque (tempoDeUae = 1) e ficam ativos até Y + permanência − 1
      for (let k = 0; k < need; k++) {
        pool.push({ id: `pfo_${y}_${k}`, isComandante: false, isOperacoes: false, isNaoOrganico: false, entryYear: y, exitYear: y + stay, drainedYear: null });
      }
      const activeAfter = pool.filter(p => p.entryYear <= y && p.exitYear > y && (!p.drainedYear || p.drainedYear > y)).length;

      total += need;
      byYear.push({ year: y, qtTarget, activeBefore, naturalExits: exits, drainedToF39: Math.max(0, Math.round(Number(drained[y]) || 0)), newPfos: need, activeAfter });
    }

    const years = byYear.length;
    return {
      byYear,
      total,
      years,
      perYear: years ? Math.round((total / years) * 10) / 10 : 0,
      startActive,
      startRoles
    };
  }

  /* ---------- Frota e Esforço Aéreo F-39 ---------- */
  function computeFleetYear(scenario, year) {
    const fMap = scenario.fleetByYear || {};
    const row = fMap[year] || DEFAULT_FLEET_2026_2040[year] || { mono: 44, bi: 8, totalManual: null, hoursPerAnv: 150, totalHoursManual: null };
    const delay = Math.max(0, Math.round(Number(scenario.bipostoDelayYears) || 0));
    const mode = scenario.bipostoDelayMode === "origin_only" ? "origin_only" : "full";
    const baseBi = Math.max(0, Number(row.bi) || 0);
    const mono = Math.max(0, Number(row.mono) || 0);

    let effectiveBi = baseBi;
    if (mode === "full" && delay > 0) {
      const shiftedYear = year - delay;
      if (shiftedYear < BASE_YEAR) effectiveBi = 0;
      else {
        const shiftedRow = fMap[shiftedYear] || DEFAULT_FLEET_2026_2040[shiftedYear];
        effectiveBi = shiftedRow ? Math.max(0, Number(shiftedRow.bi) || 0) : 0;
      }
    }

    let totalAnv = mono + effectiveBi;
    if (row.totalManual !== null && row.totalManual !== undefined && row.totalManual !== "") {
      const man = Math.max(0, Number(row.totalManual) || 0);
      if (mode === "full" && delay > 0) {
        totalAnv = Math.max(0, man - Math.max(0, baseBi - effectiveBi));
      } else {
        totalAnv = man;
      }
    }

    const hoursPerAnv = Math.max(0, Number(row.hoursPerAnv ?? 150));
    let totalHours = totalAnv * hoursPerAnv;
    if (row.totalHoursManual !== null && row.totalHoursManual !== undefined && row.totalHoursManual !== "") {
      const manH = Math.max(0, Number(row.totalHoursManual) || 0);
      if (mode === "full" && delay > 0 && baseBi > effectiveBi) {
        totalHours = Math.max(0, manH - (baseBi - effectiveBi) * hoursPerAnv);
      } else {
        totalHours = manH;
      }
    }

    const minH = Math.max(1, Number(scenario.minHoursPerPilot) || 100);
    const idealH = Math.max(minH, Number(scenario.idealMaxHoursPerPilot) || 130);
    const rMode = scenario.roundingMode || "floor";

    const qtMaxSupported = applyRounding(totalHours / minH, rMode);
    const qtMinSupported = applyRounding(totalHours / idealH, rMode);

    return {
      year,
      mono,
      baseBi,
      bi: effectiveBi,
      totalAnv,
      hoursPerAnv,
      totalHours,
      qtMaxSupported,
      qtMinSupported
    };
  }

  /* ---------- Sugestão Automática de Ingressos F-39 ---------- */
  function generateSuggestedIntakes(scenario) {
    const basePfo = Math.max(BASE_YEAR, Number(scenario.basePfoYear) || 2030);
    const delay = Math.max(0, Math.round(Number(scenario.bipostoDelayYears) || 0));
    const effectivePfoYear = basePfo + delay;
    const f39Stay = Math.max(1, Number(scenario.f39StandardStayYears) || 7);
    const f5Stay = Math.max(1, Number(scenario.f5StandardStayYears) || 5);
    const maxPerTurma = Math.max(1, Number(scenario.maxPerTurma) || 10);
    const includeNonOrg = Boolean(scenario.includeNonOrganicF5);
    const attritionRate = Math.max(0, Math.min(50, Number(scenario.attritionPct) || 0)) / 100;

    // Monta pool de F-5 para consultar saldos orgânicos disponíveis
    const f5Sim = (scenario.f5Roster || []).map(p => ({
      ...deepClone(p),
      entryYear: Number(p.entryYear) || (BASE_YEAR - (Number(p.tempoUae2026) || 1) + 1),
      naturalExitYear: getF5NaturalExitYear(p, f5Stay),
      drainedYear: null
    }));

    // Efetivo inicial F-39
    const f39Sim = (scenario.f39BaseRoster || []).map(p => ({
      ...deepClone(p),
      exitYear: Number(p.expectedExitYear) || ((Number(p.entryYear) || BASE_YEAR) + f39Stay)
    }));

    const outIntakes = [];
    let lastTurmaUsed = 2015;

    for (let y = BASE_YEAR + 1; y <= END_YEAR; y++) {
      const fleet = computeFleetYear(scenario, y);
      const activeF39 = f39Sim.filter(p => (p.entryYear || BASE_YEAR) <= y && p.exitYear > y);
      const effectiveActiveBefore = activeF39.length * (1 - attritionRate);
      const targetQt = Math.round((fleet.qtMinSupported + fleet.qtMaxSupported) / 2);
      let need = Math.max(0, Math.round((targetQt - effectiveActiveBefore) / Math.max(0.5, 1 - attritionRate)));
      need = Math.min(need, Math.max(0, fleet.qtMaxSupported - activeF39.length));
      if (need <= 0) continue;

      if (y < effectivePfoYear) {
        // Somente F-5 disponível antes do Biposto
        const pool = f5Sim.filter(p =>
          !p.drainedYear &&
          p.entryYear <= y &&
          p.naturalExitYear > y &&
          isPilotEligibleForF39Drain(p, y, includeNonOrg) &&
          p.turmaAfa >= lastTurmaUsed
        );
        const byTurma = new Map();
        pool.forEach(p => {
          byTurma.set(p.turmaAfa, (byTurma.get(p.turmaAfa) || []).concat(p));
        });
        const turmas = [...byTurma.keys()].sort((a, b) => a - b);
        let remainingNeed = need;
        for (const turma of turmas) {
          if (remainingNeed <= 0) break;
          const avail = byTurma.get(turma);
          const take = Math.min(remainingNeed, avail.length, maxPerTurma);
          if (take > 0) {
            for (let k = 0; k < take; k++) {
              avail[k].drainedYear = y;
              f39Sim.push({
                id: `sug_${y}_${turma}_${k}`,
                turmaAfa: turma,
                origin: "F-5",
                entryYear: y,
                exitYear: y + f39Stay
              });
            }
            outIntakes.push({
              id: `in_${y}_f5_${turma}`,
              year: y,
              origin: "F-5",
              turmaAfa: turma,
              count: take,
              allowPreBiposto: false
            });
            lastTurmaUsed = Math.max(lastTurmaUsed, turma);
            remainingNeed -= take;
          }
        }
      } else {
        // A partir do Biposto: transição mesclada no 1º/2º ano e depois 100% A-29
        const canMixF5 = y <= effectivePfoYear + 1;
        let remainingNeed = need;
        if (canMixF5) {
          const pool = f5Sim.filter(p =>
            !p.drainedYear &&
            p.entryYear <= y &&
            p.naturalExitYear > y &&
            isPilotEligibleForF39Drain(p, y, includeNonOrg) &&
            p.turmaAfa >= lastTurmaUsed
          );
          const byTurma = new Map();
          pool.forEach(p => byTurma.set(p.turmaAfa, (byTurma.get(p.turmaAfa) || []).concat(p)));
          const turmas = [...byTurma.keys()].sort((a, b) => a - b);
          if (turmas.length) {
            const tFirst = turmas[0];
            const avail = byTurma.get(tFirst);
            const takeF5 = Math.min(avail.length, Math.max(1, Math.floor(remainingNeed * 0.3)), 3);
            if (takeF5 > 0) {
              for (let k = 0; k < takeF5; k++) {
                avail[k].drainedYear = y;
                f39Sim.push({ id: `sug_${y}_f5_${tFirst}_${k}`, turmaAfa: tFirst, origin: "F-5", entryYear: y, exitYear: y + f39Stay });
              }
              outIntakes.push({ id: `in_${y}_f5_${tFirst}`, year: y, origin: "F-5", turmaAfa: tFirst, count: takeF5, allowPreBiposto: false });
              lastTurmaUsed = Math.max(lastTurmaUsed, tFirst);
              remainingNeed -= takeF5;
            }
          }
        }
        if (remainingNeed > 0) {
          // Pipeline A-29: a turma avança com o calendário (ano − anos AFA→F-39), e não com a
          // sequência herdada do F-5 — senão as turmas A-29 envelhecem 1 ano por ano e chegam
          // sempre como CP, zerando os Tenentes (1T) do QT.
          const idealTurma = getIdealA29Turma(y, scenario);
          let turmas;
          if (idealTurma <= lastTurmaUsed) {
            turmas = [lastTurmaUsed + 1];
          } else if (scenario.noSkipTurmas !== false) {
            // Sem pular turma: recupera o atraso em até 3 turmas por ano, terminando na mais nova possível
            const first = lastTurmaUsed + 1;
            const last = Math.min(idealTurma, first + 2);
            turmas = [];
            for (let t = first; t <= last; t++) turmas.push(t);
          } else {
            turmas = [idealTurma];
          }
          const totalA29 = Math.min(remainingNeed, maxPerTurma * turmas.length);
          // Necessidade pequena: usa só as turmas mais antigas pendentes (nunca deixa buraco)
          if (totalA29 < turmas.length) turmas = turmas.slice(0, totalA29);
          const per = Math.floor(totalA29 / turmas.length);
          let extra = totalA29 - per * turmas.length;
          // A sobra vai para as turmas mais novas (base da pirâmide)
          const counts = turmas.map(() => per);
          for (let i = counts.length - 1; i >= 0 && extra > 0; i--, extra--) counts[i]++;
          turmas.forEach((turma, idx) => {
            const take = counts[idx];
            if (take <= 0) return;
            for (let k = 0; k < take; k++) {
              f39Sim.push({ id: `sug_${y}_a29_${turma}_${k}`, turmaAfa: turma, origin: "A-29", entryYear: y, exitYear: y + f39Stay });
            }
            outIntakes.push({ id: `in_${y}_a29_${turma}`, year: y, origin: "A-29", turmaAfa: turma, count: take, allowPreBiposto: false });
            lastTurmaUsed = Math.max(lastTurmaUsed, turma);
          });
        }
      }
    }
    return outIntakes;
  }

  /* ---------- Simulação Principal Completa ---------- */
  function simulateCore(rawScenario, opts = {}) {
    const scenario = createDefaultScenario(rawScenario?.name || "Cenário", rawScenario || {});
    const tmpp = scenario.tmpp || CAREER_PRESETS.qoav_default;
    const groupTenentes = Boolean(scenario.groupTenentes);
    const orderedRanks = getOrderedRanks(groupTenentes);
    const f5Stay = Math.max(1, Number(scenario.f5StandardStayYears) || 5);
    const f39Stay = Math.max(1, Number(scenario.f39StandardStayYears) || 7);
    const f39MaxStay = Math.max(f39Stay, Number(scenario.f39MaxStayYears) || 8);
    const enforceLeadership = Boolean(scenario.enforceLeadership);
    const includeNonOrg = Boolean(scenario.includeNonOrganicF5);
    const attritionRate = Math.max(0, Math.min(50, Number(scenario.attritionPct) || 0)) / 100;

    // Pré-leitura dos critérios da 2ª Base para saber quando há 2 bases ativas (liderança por base)
    const sbCfgPre = scenario.secondBase || {};
    const sbCriteriaPre = sbCfgPre.criteriaMode || "pilots";
    const sbReqPilPre = (sbCfgPre.pilotsScope === "total" ? 1 : 2) * Math.max(1, Number(sbCfgPre.pilotsThreshold) || 20);
    const sbReqAnvPre = (sbCfgPre.aircraftScope === "total" ? 1 : 2) * Math.max(1, Number(sbCfgPre.aircraftThreshold) || 18);
    let secondBaseActiveDuringSim = false;

    const basePfoYear = Math.max(BASE_YEAR, Number(scenario.basePfoYear) || 2030);
    const bipostoDelayYears = Math.max(0, Math.round(Number(scenario.bipostoDelayYears) || 0));
    const effectivePfoYear = basePfoYear + bipostoDelayYears;
    const autoAdapt = scenario.autoAdaptToBipostoDelay !== false;

    const warnings = [];
    const bottlenecks = [];

    // 1. Preparar Efetivo Inicial F-5 (com PFOs simulados ou planejados)
    const f5Pool = (scenario.f5Roster || []).map((p, idx) => {
      const entryYear = Number(p.entryYear) || (BASE_YEAR - (Number(p.tempoUae2026) || 1) + 1);
      return {
        ...deepClone(p),
        id: p.id || `f5_row_${idx + 1}`,
        entryYear,
        naturalExitYear: getF5NaturalExitYear({ ...p, entryYear }, f5Stay),
        transferredToF39Year: null,
        isVirtualPfo: false
      };
    });

    // Se usuário digitou PFOs Planejados manuais > linhas explícitas daquele ano, sintetiza PFOs virtuais
    YEARS.forEach(y => {
      if (y === BASE_YEAR) return;
      const ann = scenario.f5Annual?.[y];
      if (!ann || ann.plannedPfos === null || ann.plannedPfos === undefined || ann.plannedPfos === "") return;
      const desired = Math.max(0, Math.round(Number(ann.plannedPfos) || 0));
      const explicitInYear = f5Pool.filter(p => p.entryYear === y && !p.isComandante && !p.isOperacoes).length;
      const extra = Math.max(0, desired - explicitInYear);
      for (let i = 0; i < extra; i++) {
        const uae = i % 2 === 0 ? "1° GAVCA" : "1°/14° GAV";
        const turmaAfa = y - 7;
        f5Pool.push({
          id: `f5_v_${y}_${i + 1}`,
          uae,
          turmaAfa,
          tempoUae2026: 1,
          fullName: `PFO Simulado ${y} #${explicitInYear + i + 1}`,
          warName: `PFO ${String(turmaAfa).slice(-2)}`,
          isComandante: false,
          isOperacoes: false,
          isPfo: true,
          isNaoOrganico: false,
          prorrogacaoAnos: 0,
          expectedExitYear: null,
          entryYear: y,
          naturalExitYear: y + f5Stay,
          transferredToF39Year: null,
          isVirtualPfo: true
        });
      }
    });

    // 2. Preparar Efetivo Base 2026 do F-39
    const f39Pilots = (scenario.f39BaseRoster || []).map((p, idx) => {
      const entryYear = Number(p.entryYear) || BASE_YEAR;
      const naturalExit = (p.isComandante || p.isOperacoes)
        ? (Number(p.expectedExitYear) || (entryYear + f39Stay))
        : (Number(p.expectedExitYear) || (entryYear + f39Stay));
      return {
        ...deepClone(p),
        id: p.id || `f39_b_${idx + 1}`,
        origin: normalizeOrigin(p.origin),
        entryYear,
        exitYear: naturalExit,
        priorF39Hours: Math.max(0, Number(p.priorF39Hours) || 0),
        accumulatedHours: Math.max(0, Number(p.priorF39Hours) || 0),
        rankShiftYears: Number(p.rankShiftYears) || 0,
        manualRankOverride: p.manualRankOverride || "",
        isBase2026: true
      };
    });

    // 3. Processar anos 2026..2040 acoplando Frota + F-39 + Drenagem F-5
    const fleetByYear = {};
    YEARS.forEach(y => {
      fleetByYear[y] = computeFleetYear(scenario, y);
    });

    const f39Yearly = [];
    const f5Yearly = [];
    const consolidatedSchedule = [];
    const a29ActualEntryYears = [];

    for (const y of YEARS) {
      const fleet = fleetByYear[y];
      const rawBlocks = (scenario.f39Intakes || []).filter(b => Number(b.year) === y && (Number(b.count) || 0) > 0);

      let intakeF5 = 0;
      let intakeA29 = 0;
      const intakeTurmas = [];
      const activeBeforeIntakes = f39Pilots.filter(p => p.entryYear <= y && p.exitYear > y).length;
      let headroom = Math.max(0, fleet.qtMaxSupported - activeBeforeIntakes);

      if (y > BASE_YEAR) {
        for (const blk of rawBlocks) {
          let effOrigin = normalizeOrigin(blk.origin);
          const turmaAfa = Number(blk.turmaAfa);
          let count = Math.max(0, Math.round(Number(blk.count) || 0));
          let reroutedFromA29 = false;

          if (isA29Pipeline(effOrigin) && y < effectivePfoYear) {
            if (blk.allowPreBiposto) {
              warnings.push({
                year: y,
                code: "PRE_BIPOSTO_OVERRIDE",
                message: `Ano ${y}: ingresso manual de ${count} piloto(s) A-29 (Turma ${turmaAfa}) antes do início efetivo do Biposto (${effectivePfoYear}).`
              });
            } else if (autoAdapt) {
              effOrigin = "F-5";
              reroutedFromA29 = true;
              if (scenario.bipostoDelayMode === "full") {
                count = Math.min(count, Math.max(0, headroom));
              }
            } else {
              warnings.push({
                year: y,
                code: "A29_BLOCKED_BY_BIPOSTO_DELAY",
                message: `Ano ${y}: ${count} piloto(s) A-29 bloqueados pelo atraso do Biposto (liberado em ${effectivePfoYear}).`
              });
              count = 0;
            }
          }

          if (count <= 0) continue;

          if (effOrigin === "F-5") {
            // Drenagem real da relação F-5
            let candidates = [];
            if (!reroutedFromA29) {
              candidates = f5Pool.filter(p =>
                !p.transferredToF39Year &&
                p.entryYear <= y &&
                p.naturalExitYear > y &&
                Number(p.turmaAfa) === turmaAfa &&
                isPilotEligibleForF39Drain(p, y, includeNonOrg)
              ).sort((a, b) => a.naturalExitYear - b.naturalExitYear);
            } else {
              // Quando reroteado de A-29 pelo atraso do Biposto, prioriza a turma solicitada ou as turmas orgânicas disponíveis no F-5
              candidates = f5Pool
                .filter(p =>
                  !p.transferredToF39Year &&
                  p.entryYear <= y &&
                  p.naturalExitYear > y &&
                  isPilotEligibleForF39Drain(p, y, includeNonOrg)
                )
                .sort((a, b) => a.turmaAfa - b.turmaAfa);
            }

            const drainedCount = Math.min(count, candidates.length);
            for (let i = 0; i < drainedCount; i++) {
              const chosen = candidates[i];
              chosen.transferredToF39Year = y;
              f39Pilots.push({
                id: `f39_d_${y}_${chosen.id}`,
                warName: chosen.warName || `T${String(chosen.turmaAfa).slice(-2)}`,
                fullName: chosen.fullName || "",
                turmaAfa: chosen.turmaAfa,
                origin: "F-5",
                fromUae: chosen.uae,
                sourceF5Id: chosen.id,
                entryYear: y,
                exitYear: y + f39Stay,
                isComandante: false,
                isOperacoes: false,
                isPfo: false,
                isNaoOrganico: false,
                priorF39Hours: 0,
                accumulatedHours: 0,
                rankShiftYears: chosen.rankShiftYears || 0,
                manualRankOverride: chosen.manualRankOverride || "",
                isBase2026: false
              });
            }

            intakeF5 += reroutedFromA29 ? drainedCount : count;
            headroom = Math.max(0, headroom - (reroutedFromA29 ? drainedCount : count));

            if (drainedCount > 0) {
              const usedTurmas = [...new Set(candidates.slice(0, drainedCount).map(c => c.turmaAfa))];
              usedTurmas.forEach(t => {
                const c = candidates.slice(0, drainedCount).filter(x => x.turmaAfa === t).length;
                intakeTurmas.push({ turmaAfa: t, origin: "F-5", count: c });
              });
            }

            const deficit = count - drainedCount;
            if (deficit > 0) {
              // Descobrir unidades afetadas para mensagem clara de gargalo
              const turmaTotalRoster = f5Pool.filter(p => Number(p.turmaAfa) === turmaAfa && p.entryYear <= y && p.naturalExitYear > y);
              const affectedUnits = [...new Set(turmaTotalRoster.map(p => p.uae))];
              if (!reroutedFromA29) {
                for (let k = 0; k < deficit; k++) {
                  f39Pilots.push({
                    id: `f39_gap_${y}_${turmaAfa}_${k}`,
                    warName: `GAP F5 T${String(turmaAfa).slice(-2)}`,
                    turmaAfa,
                    origin: "F-5",
                    entryYear: y,
                    exitYear: y + f39Stay,
                    isComandante: false,
                    isOperacoes: false,
                    isPfo: false,
                    isNaoOrganico: false,
                    isShortfallSlot: true,
                    priorF39Hours: 0,
                    accumulatedHours: 0,
                    rankShiftYears: 0,
                    manualRankOverride: "",
                    isBase2026: false
                  });
                }
                intakeTurmas.push({ turmaAfa, origin: "F-5", count: deficit, shortfall: deficit });
              }

              const unitText = affectedUnits.length ? affectedUnits.join(", ") : "1° GAVCA / 1°/14° GAV";
              bottlenecks.push({
                year: y,
                turmaAfa,
                requested: count,
                available: drainedCount,
                deficit,
                affectedUnits,
                reroutedFromA29,
                message: reroutedFromA29
                  ? `Ano ${y}: atraso do Biposto exigiu ${count} piloto(s) do F-5 no lugar do A-29, mas havia apenas ${drainedCount} disponível(is) (${unitText}) — déficit de ${deficit}.`
                  : `Gargalo em ${y}: F-39 solicitou ${count} piloto(s) da Turma ${turmaAfa} via F-5, mas há apenas ${drainedCount} disponível(is) (${unitText}) — déficit de ${deficit}.`
              });
            }
          } else if (effOrigin === "A-1M" || effOrigin === "OUTRO") {
            /* Transferência externa de piloto já formado: não drena a relação
               de F-5 e não depende do Biposto. Entra com a regra de posto da
               própria turma, como qualquer piloto operacional transferido. */
            for (let i = 0; i < count; i++) {
              f39Pilots.push({
                id: `f39_ext_${effOrigin}_${y}_${turmaAfa}_${i}_${f39Pilots.length}`,
                warName: `${effOrigin}-T${String(turmaAfa).slice(-2)}-${i + 1}`,
                turmaAfa,
                origin: effOrigin,
                entryYear: y,
                exitYear: y + f39Stay,
                isComandante: false,
                isOperacoes: false,
                isPfo: false,
                isNaoOrganico: false,
                priorF39Hours: 0,
                accumulatedHours: 0,
                rankShiftYears: 0,
                manualRankOverride: "",
                isBase2026: false
              });
            }
            intakeF5 += count;
            headroom = Math.max(0, headroom - count);
            intakeTurmas.push({ turmaAfa, origin: effOrigin, count });
          } else {
            // Origem A-29
            for (let i = 0; i < count; i++) {
              f39Pilots.push({
                id: `f39_a29_${y}_${turmaAfa}_${i}_${f39Pilots.length}`,
                warName: `A29-T${String(turmaAfa).slice(-2)}-${i + 1}`,
                turmaAfa,
                origin: "A-29",
                entryYear: y,
                exitYear: y + f39Stay,
                isComandante: false,
                isOperacoes: false,
                isPfo: false,
                isNaoOrganico: false,
                priorF39Hours: 0,
                accumulatedHours: 0,
                rankShiftYears: 0,
                manualRankOverride: "",
                isBase2026: false
              });
            }
            intakeA29 += count;
            headroom = Math.max(0, headroom - count);
            a29ActualEntryYears.push(y);
            intakeTurmas.push({ turmaAfa, origin: "A-29", count });
          }
        }
      }

      // ---- Consolidar F-39 no ano Y ----
      let activeF39 = f39Pilots.filter(p => p.entryYear <= y && p.exitYear > y);

      // Verificar se 2ª Base já está ativa neste ano (para dimensionar liderança: 1 TC CMT + 1 MJ OP + 1 MJ adicional por base)
      const okPilNow = activeF39.length >= sbReqPilPre;
      const okAnvNow = fleet.totalAnv >= sbReqAnvPre;
      const trigNow = sbCriteriaPre === "pilots" ? okPilNow : (sbCriteriaPre === "aircraft" ? okAnvNow : (okPilNow && okAnvNow));
      if (trigNow) secondBaseActiveDuringSim = true;
      const activeBasesCount = secondBaseActiveDuringSim ? 2 : 1;
      const reqTc = activeBasesCount;          // 1 TC Comandante por base
      const reqMjIdeal = activeBasesCount * 2; // 1 MJ Operações + 1 MJ adicional por base (ideal)

      if (enforceLeadership) {
        const rankOf = (p) => computeRankForYear(p.turmaAfa, y, tmpp, {
          shiftYears: p.rankShiftYears,
          manualRankOverride: p.manualRankOverride
        }).rank;

        // 1) Garantir TC Comandante (1 por base) — primeiro prorrogando até f39MaxStay (8 anos), depois vaga de continuidade
        let tcActive = activeF39.filter(p => rankOf(p) === "TC");
        while (tcActive.length < reqTc) {
          const extCand = f39Pilots.find(p =>
            p.exitYear === y &&
            (y - p.entryYear) < f39MaxStay &&
            rankOf(p) === "TC"
          );
          if (extCand) {
            extCand.exitYear = y + 1;
            extCand.isComandante = true;
            extCand.extendedForLeadership = true;
            activeF39.push(extCand);
            tcActive.push(extCand);
          } else {
            const slot = {
              id: `f39_lead_tc_${y}_${tcActive.length + 1}`,
              warName: activeBasesCount === 2 ? `CMT Base ${tcActive.length + 1}` : "CMT 1º GDA",
              turmaAfa: y - 20,
              origin: "F-5",
              entryYear: y,
              exitYear: y + 1,
              isComandante: true,
              isOperacoes: false,
              isPfo: false,
              isNaoOrganico: false,
              isLeadershipSlot: true,
              priorF39Hours: 450,
              accumulatedHours: 450,
              rankShiftYears: 0,
              manualRankOverride: "TC",
              isBase2026: false
            };
            f39Pilots.push(slot);
            activeF39.push(slot);
            tcActive.push(slot);
          }
        }
        // Garantir flag Comandante nos TCs até reqTc
        let markedCmt = activeF39.filter(p => p.isComandante).length;
        for (const tcP of tcActive) {
          if (markedCmt >= reqTc) break;
          if (!tcP.isComandante) { tcP.isComandante = true; markedCmt++; }
        }

        // 2) Garantir MJ (1 Operações + 1 MJ adicional por base = ideal 2 MJ por base)
        let mjActive = activeF39.filter(p => rankOf(p) === "MJ");
        while (mjActive.length < reqMjIdeal) {
          const extCand = f39Pilots.find(p =>
            p.exitYear === y &&
            (y - p.entryYear) < f39MaxStay &&
            rankOf(p) === "MJ"
          );
          if (extCand) {
            extCand.exitYear = y + 1;
            extCand.extendedForLeadership = true;
            activeF39.push(extCand);
            mjActive.push(extCand);
          } else {
            const slot = {
              id: `f39_lead_mj_${y}_${mjActive.length + 1}`,
              warName: mjActive.length < activeBasesCount ? `OP Base ${mjActive.length + 1}` : `MJ Base ${(mjActive.length % activeBasesCount) + 1}`,
              turmaAfa: y - 16,
              origin: "F-5",
              entryYear: y,
              exitYear: y + 1,
              isComandante: false,
              isOperacoes: mjActive.length < activeBasesCount,
              isPfo: false,
              isNaoOrganico: false,
              isLeadershipSlot: true,
              priorF39Hours: 350,
              accumulatedHours: 350,
              rankShiftYears: 0,
              manualRankOverride: "MJ",
              isBase2026: false
            };
            f39Pilots.push(slot);
            activeF39.push(slot);
            mjActive.push(slot);
          }
        }
        let markedOp = activeF39.filter(p => p.isOperacoes).length;
        for (const mjP of mjActive) {
          if (markedOp >= activeBasesCount) break;
          if (!mjP.isOperacoes && !mjP.isComandante) { mjP.isOperacoes = true; markedOp++; }
        }
      }

      const exitsF39 = y === BASE_YEAR ? [] : f39Pilots.filter(p => p.exitYear === y);
      const totalPilotsRaw = activeF39.length;
      const totalPilotsEffective = attritionRate > 0
        ? Math.max(0, Math.round((totalPilotsRaw * (1 - attritionRate)) * 10) / 10)
        : totalPilotsRaw;
      const divisorF39 = totalPilotsEffective > 0 ? totalPilotsEffective : 1;
      const realHoursPerPilot = totalPilotsRaw > 0 ? Math.round((fleet.totalHours / divisorF39) * 10) / 10 : 0;

      // Atualiza horas acumuladas no F-39 para cada piloto ativo no ano y
      const expCounts = {};
      EXP_BANDS.forEach(b => { expCounts[b.id] = 0; });
      activeF39.forEach(p => {
        if (y > BASE_YEAR || !p.isBase2026) {
          p.accumulatedHours = (p.accumulatedHours || 0) + realHoursPerPilot;
        }
        const h = p.accumulatedHours || 0;
        const band = EXP_BANDS.find(b => h >= b.min && h < b.max) || EXP_BANDS[EXP_BANDS.length - 1];
        expCounts[band.id] += 1;
      });

      const byRank = {};
      orderedRanks.forEach(r => { byRank[r] = 0; });
      const byOrigin = {};
      ORIGIN_OPTIONS.forEach(o => { byOrigin[o] = 0; });
      let cmtCount = 0;
      let opCount = 0;
      let pfoCountF39 = 0;
      let naoOrgCountF39 = 0;
      let senioritySum = 0;

      activeF39.forEach(p => {
        const rkObj = computeRankForYear(p.turmaAfa, y, tmpp, {
          shiftYears: p.rankShiftYears,
          manualRankOverride: p.manualRankOverride
        });
        const disp = mapDisplayRank(rkObj.rank, groupTenentes);
        byRank[disp] = (byRank[disp] || 0) + 1;
        byOrigin[normalizeOrigin(p.origin)] += 1;
        if (p.isComandante) cmtCount += 1;
        if (p.isOperacoes) opCount += 1;
        if (p.isPfo && p.entryYear === y) pfoCountF39 += 1;
        if (p.isNaoOrganico) naoOrgCountF39 += 1;
        senioritySum += (y - p.turmaAfa);
      });

      const avgSeniority = totalPilotsRaw > 0 ? Math.round((senioritySum / totalPilotsRaw) * 10) / 10 : 0;
      let bandStatus = "Dentro da Banda";
      if (totalPilotsRaw > fleet.qtMaxSupported) bandStatus = "Acima do Teto QT (Falta Esforço)";
      else if (totalPilotsRaw < fleet.qtMinSupported) bandStatus = "Abaixo do Mínimo QT (Sobra Esforço)";

      f39Yearly.push({
        year: y,
        fleet,
        totalPilots: totalPilotsRaw,
        totalPilotsEffective,
        exitsCount: exitsF39.length,
        intakeF5,
        intakeA29,
        intakeTotal: intakeF5 + intakeA29,
        intakeTurmas,
        byRank,
        byOrigin,
        roles: { cmt: cmtCount, op: opCount, pfo: pfoCountF39, naoOrg: naoOrgCountF39 },
        leadership: {
          bases: activeBasesCount,
          tc: byRank.TC || 0,
          mj: byRank.MJ || 0,
          reqTc,
          reqMjMin: activeBasesCount,
          reqMjIdeal,
          ok: (byRank.TC || 0) >= reqTc && (byRank.MJ || 0) >= activeBasesCount,
          ideal: (byRank.TC || 0) >= reqTc && (byRank.MJ || 0) >= reqMjIdeal
        },
        expBands: expCounts,
        realHoursPerPilot,
        avgSeniority,
        bandStatus
      });

      // ---- Consolidar F-5 no ano Y ----
      const annF5 = scenario.f5Annual?.[y] || { effortHours: 2800, hoursPerPilot: 100, plannedPfos: null };
      const effortF5 = Math.max(0, Number(annF5.effortHours ?? 2800));
      const hPilotF5 = Math.max(1, Number(annF5.hoursPerPilot ?? 100));
      const qtTargetF5 = applyRounding(effortF5 / hPilotF5, scenario.roundingMode || "floor");

      // Remanescentes antes de entrarem novos PFOs no ano y
      const remainingBeforeNewPfos = f5Pool.filter(p =>
        p.entryYear < y &&
        p.naturalExitYear > y &&
        (!p.transferredToF39Year || p.transferredToF39Year > y)
      ).length;

      const naturalExitsF5 = y === BASE_YEAR ? 0 : f5Pool.filter(p => p.naturalExitYear === y && (!p.transferredToF39Year || p.transferredToF39Year >= y)).length;
      const drainedToF39 = y === BASE_YEAR ? 0 : f5Pool.filter(p => p.transferredToF39Year === y).length;

      const suggestedPfos = y === BASE_YEAR ? 0 : Math.max(0, qtTargetF5 - remainingBeforeNewPfos);

      // Quando "PFOs Planejados" estiver em modo Automático (vazio/null), os PFOs sugeridos ingressam de fato no F-5 no ano Y:
      // no ano Y atuam como PFO (1º ano) e a partir de Y+1 passam a Operacionais até a saída natural (Y + permanência F-5).
      const hasManualPlannedPfos = annF5.plannedPfos !== null && annF5.plannedPfos !== undefined && annF5.plannedPfos !== "";
      /* RETROALIMENTAÇÃO OBRIGATÓRIA: os PFOs que ENTRAM no ano Y passam a
         integrar o efetivo ativo (tempoDeUae = 1) e permanecem ativos de Y a
         Y + permanência − 1, tanto no modo Automático quanto com PFOs
         planejados manualmente. Sem isso o estoque nunca se recompõe e a
         sugestão volta a pedir a lacuna inteira todo ano, inflando o total
         (ex.: 158 PFOs em 9 anos em vez de ~53). */
      const enteringPfosY = hasManualPlannedPfos
        ? Math.max(0, Math.round(Number(annF5.plannedPfos) || 0))
        : suggestedPfos;
      if (y > BASE_YEAR && enteringPfosY > 0) {
        const alreadyEnteringY = f5Pool.filter(p => p.entryYear === y && !p.isComandante && !p.isOperacoes).length;
        const toInject = Math.max(0, enteringPfosY - alreadyEnteringY);
        for (let i = 0; i < toInject; i++) {
          const uae = (alreadyEnteringY + i) % 2 === 0 ? "1° GAVCA" : "1°/14° GAV";
          const turmaAfa = y - 7;
          f5Pool.push({
            id: `f5_auto_${y}_${i + 1}`,
            uae,
            turmaAfa,
            tempoUae2026: 1,
            fullName: `PFO Auto ${y} #${alreadyEnteringY + i + 1}`,
            warName: `PFO ${String(turmaAfa).slice(-2)}`,
            isComandante: false,
            isOperacoes: false,
            isPfo: true,
            isNaoOrganico: false,
            prorrogacaoAnos: 0,
            expectedExitYear: null,
            entryYear: y,
            naturalExitYear: y + f5Stay,
            transferredToF39Year: null,
            isVirtualPfo: true,
            isAutoPfo: true
          });
        }
      }

      const activeF5 = f5Pool.filter(p =>
        p.entryYear <= y &&
        p.naturalExitYear > y &&
        (!p.transferredToF39Year || p.transferredToF39Year > y)
      );

      const explicitNewPfosY = y === BASE_YEAR
        ? activeF5.filter(p => isPilotPfoInYear(p, y)).length
        : activeF5.filter(p => p.entryYear === y && !p.isComandante && !p.isOperacoes).length;

      const f5ByRole = { cmt: 0, op: 0, operational: 0, pfo: 0 };
      const f5ByRank = {};
      orderedRanks.forEach(r => { f5ByRank[r] = 0; });
      const f5ByUnit = { "1° GAVCA": 0, "1°/14° GAV": 0 };

      activeF5.forEach(p => {
        const rkObj = computeRankForYear(p.turmaAfa, y, tmpp, {
          shiftYears: p.rankShiftYears,
          manualRankOverride: p.manualRankOverride
        });
        const disp = mapDisplayRank(rkObj.rank, groupTenentes);
        f5ByRank[disp] = (f5ByRank[disp] || 0) + 1;
        if (p.uae === "1°/14° GAV") f5ByUnit["1°/14° GAV"] += 1;
        else f5ByUnit["1° GAVCA"] += 1;

        if (p.isComandante) f5ByRole.cmt += 1;
        else if (p.isOperacoes) f5ByRole.op += 1;
        else if (isPilotPfoInYear(p, y)) f5ByRole.pfo += 1;
        else f5ByRole.operational += 1;
      });

      const plannedPfosDisplay = hasManualPlannedPfos
        ? Math.max(0, Number(annF5.plannedPfos) || 0)
        : (y === BASE_YEAR ? f5ByRole.pfo : explicitNewPfosY);

      const f5Balance = activeF5.length - qtTargetF5;

      f5Yearly.push({
        year: y,
        effortHours: effortF5,
        hoursPerPilotDesired: hPilotF5,
        qtTarget: qtTargetF5,
        activeCount: activeF5.length,
        remainingBeforeNewPfos,
        naturalExits: naturalExitsF5,
        drainedToF39,
        suggestedPfos,
        explicitNewPfos: explicitNewPfosY,
        plannedPfos: plannedPfosDisplay,
        balance: f5Balance,
        byRole: f5ByRole,
        byRank: f5ByRank,
        byUnit: f5ByUnit
      });

      consolidatedSchedule.push({
        year: y,
        f39: f39Yearly[f39Yearly.length - 1],
        f5: f5Yearly[f5Yearly.length - 1]
      });
    }

    // 4. Ocultação estrita de postos zerados nos gráficos
    const f39ActiveRanks = filterNonZeroRanks(f39Yearly, groupTenentes);
    const f5ActiveRanks = filterNonZeroRanks(f5Yearly, groupTenentes);

    // 5. Pirâmide Ideal vs Real (usando o ano final ou último ano por horizonte)
    const pyramidTargets = computeTargetPyramidShares(scenario);
    const lastF39 = f39Yearly[f39Yearly.length - 1];
    const pyramidComparison = f39ActiveRanks.map(rk => {
      const actualCount = lastF39.byRank[rk] || 0;
      const actualPct = lastF39.totalPilots > 0 ? Math.round((actualCount / lastF39.totalPilots) * 1000) / 10 : 0;
      const targetPct = Number(pyramidTargets[rk] || 0);
      return {
        rank: rk,
        label: RANK_LABELS[rk] || rk,
        actualCount,
        actualPct,
        targetPct,
        deviationPct: Math.round((actualPct - targetPct) * 10) / 10
      };
    });

    // 6. Matriz Turma AFA × Ano (F-39) + Detecção de Turmas Puladas (excluindo vagas sintéticas de liderança)
    const realF39Turmas = [...new Set(f39Pilots.filter(p => !p.isLeadershipSlot).map(p => Number(p.turmaAfa)))].sort((a, b) => a - b);
    const allF39Turmas = [...new Set(f39Pilots.map(p => Number(p.turmaAfa)))].sort((a, b) => a - b);
    const turmaMatrix = allF39Turmas.map(turma => {
      const pilotsOfTurma = f39Pilots.filter(p => Number(p.turmaAfa) === turma);
      const origins = [...new Set(pilotsOfTurma.map(p => p.origin))];
      const primaryOrigin = origins.length > 1 ? "Misto" : (origins[0] || "F-5");
      const totalUnique = pilotsOfTurma.length;
      const cells = {};
      YEARS.forEach(y => {
        const active = pilotsOfTurma.filter(p => p.entryYear <= y && p.exitYear > y);
        const rkObj = computeRankForYear(turma, y, tmpp, {});
        const disp = mapDisplayRank(rkObj.rank, groupTenentes);
        cells[y] = {
          count: active.length,
          rank: disp,
          stageLabel: rkObj.stageLabel,
          isPromoYear: rkObj.isPromoYear,
          origin: active.length
            ? (new Set(active.map(a => a.origin)).size > 1 ? "Misto" : active[0].origin)
            : primaryOrigin
        };
      });
      return { turmaAfa: turma, primaryOrigin, totalUnique, cells };
    });

    const skippedTurmas = [];
    if (realF39Turmas.length >= 2) {
      for (let i = 1; i < realF39Turmas.length; i++) {
        if (realF39Turmas[i] - realF39Turmas[i - 1] > 1) {
          for (let missing = realF39Turmas[i - 1] + 1; missing < realF39Turmas[i]; missing++) {
            skippedTurmas.push(missing);
          }
        }
      }
    }
    if (scenario.noSkipTurmas && skippedTurmas.length) {
      warnings.push({
        year: BASE_YEAR,
        code: "SKIPPED_TURMAS",
        message: `Turma(s) AFA pulada(s) no escalonamento do F-39: ${skippedTurmas.join(", ")}.`
      });
    }

    // 7. Matriz Evolução de Postos por Bloco/Piloto (inclui 1T, 1T/CP, CP, CP/MJ, MJ, MJ/TC, TC)
    const evolutionBlocks = allF39Turmas.map(turma => {
      const pilotsOfTurma = f39Pilots.filter(p => Number(p.turmaAfa) === turma);
      const hasCmt = pilotsOfTurma.some(p => p.isComandante);
      const hasOp = pilotsOfTurma.some(p => p.isOperacoes);
      const hasPfo = pilotsOfTurma.some(p => p.isPfo);
      const cells = {};
      YEARS.forEach(y => {
        const active = pilotsOfTurma.filter(p => p.entryYear <= y && p.exitYear > y);
        const rkObj = computeRankForYear(turma, y, tmpp, {});
        cells[y] = {
          activeCount: active.length,
          stageLabel: rkObj.stageLabel,
          rank: rkObj.rank,
          isPromoYear: rkObj.isPromoYear,
          cmt: active.filter(p => p.isComandante).length,
          op: active.filter(p => p.isOperacoes).length,
          pfo: active.filter(p => p.isPfo && p.entryYear === y).length
        };
      });
      return {
        turmaAfa: turma,
        totalPilots: pilotsOfTurma.length,
        hasCmt,
        hasOp,
        hasPfo,
        cells
      };
    });

    // 8. 2ª Base de F-39 (Abertura e Divisão 50/50)
    const sbCfg = scenario.secondBase || {};
    const criteriaMode = sbCfg.criteriaMode || "pilots";
    const pilotsScope = sbCfg.pilotsScope === "total" ? "total" : "per_base";
    const pilotsThresholdRaw = Math.max(1, Number(sbCfg.pilotsThreshold) || 20);
    const requiredTotalPilots = pilotsScope === "per_base" ? pilotsThresholdRaw * 2 : pilotsThresholdRaw;

    const aircraftScope = sbCfg.aircraftScope === "total" ? "total" : "per_base";
    const aircraftThresholdRaw = Math.max(1, Number(sbCfg.aircraftThreshold) || 18);
    const requiredTotalAircraft = aircraftScope === "per_base" ? aircraftThresholdRaw * 2 : aircraftThresholdRaw;
    const splitScope = sbCfg.splitScope === "pilots_only" ? "pilots_only" : "full";

    let secondBaseOpeningYear = null;
    let secondBaseTriggerReason = "Critério não atingido no horizonte";

    for (const yrRow of f39Yearly) {
      const okPilots = yrRow.totalPilots >= requiredTotalPilots;
      const okAircraft = yrRow.fleet.totalAnv >= requiredTotalAircraft;
      const triggered = criteriaMode === "pilots"
        ? okPilots
        : (criteriaMode === "aircraft" ? okAircraft : (okPilots && okAircraft));

      if (triggered) {
        secondBaseOpeningYear = yrRow.year;
        if (criteriaMode === "pilots") {
          secondBaseTriggerReason = `Atingiu ${yrRow.totalPilots} pilotos totais em ${yrRow.year} (${pilotsScope === "per_base" ? `mínimo de ${pilotsThresholdRaw} por base = ${requiredTotalPilots} totais` : `mínimo de ${requiredTotalPilots} totais no projeto`}).`;
        } else if (criteriaMode === "aircraft") {
          secondBaseTriggerReason = `Atingiu ${yrRow.fleet.totalAnv} aeronaves totais em ${yrRow.year} (${aircraftScope === "per_base" ? `mínimo de ${aircraftThresholdRaw} ANV por base = ${requiredTotalAircraft} totais` : `mínimo de ${requiredTotalAircraft} ANV no projeto`}).`;
        } else {
          secondBaseTriggerReason = `Atingiu ${yrRow.totalPilots} pilotos (meta ${requiredTotalPilots}) e ${yrRow.fleet.totalAnv} ANV (meta ${requiredTotalAircraft}) em ${yrRow.year}.`;
        }
        break;
      }
    }

    // Explicação estruturada do PORQUÊ a 2ª Base abre neste ano (ou por que não atingiu)
    let secondBaseWhy = null;
    if (secondBaseOpeningYear) {
      const openRow = f39Yearly.find(r => r.year === secondBaseOpeningYear);
      const prevRow = f39Yearly.find(r => r.year === secondBaseOpeningYear - 1);
      const pilMetPrev = prevRow ? prevRow.totalPilots >= requiredTotalPilots : false;
      const anvMetPrev = prevRow ? prevRow.fleet.totalAnv >= requiredTotalAircraft : false;
      let prevReason = "";
      if (prevRow) {
        const gaps = [];
        if (criteriaMode !== "aircraft" && !pilMetPrev) {
          gaps.push(`faltavam ${requiredTotalPilots - prevRow.totalPilots} piloto(s) (${prevRow.totalPilots}/${requiredTotalPilots})`);
        }
        if (criteriaMode !== "pilots" && !anvMetPrev) {
          gaps.push(`faltavam ${requiredTotalAircraft - prevRow.fleet.totalAnv} aeronave(s) (${prevRow.fleet.totalAnv}/${requiredTotalAircraft})`);
        }
        prevReason = gaps.length
          ? `Em ${prevRow.year}, o gatilho ainda não havia sido atingido porque ${gaps.join(" e ")}.`
          : `Em ${prevRow.year}, o cenário ainda consolidava a transição para o patamar mínimo.`;
      } else {
        prevReason = `Os critérios mínimos já estão atendidos desde o ano base (${secondBaseOpeningYear}).`;
      }
      const b1P = Math.ceil(openRow.totalPilots / 2);
      const b2P = Math.floor(openRow.totalPilots / 2);
      const b1A = Math.ceil(openRow.fleet.totalAnv / 2);
      const b2A = Math.floor(openRow.fleet.totalAnv / 2);
      const leadNote = `Liderança prevista em ${secondBaseOpeningYear}: ${openRow.byRank.TC || 0} TC (meta: 1 Comandante/base) e ${openRow.byRank.MJ || 0} MJ (meta: 1 Operações + 1 MJ adicional/base).`;
      secondBaseWhy = {
        year: secondBaseOpeningYear,
        headline: `Por que a 2ª Base abre em ${secondBaseOpeningYear}?`,
        prevYearSummary: prevReason,
        openYearSummary: `Em ${secondBaseOpeningYear}, o projeto atinge ${openRow.totalPilots} pilotos e ${openRow.fleet.totalAnv} aeronaves (${openRow.fleet.mono}M + ${openRow.fleet.bi}B), viabilizando a divisão 50/50 (${b1P} pil / ${b1A} ANV na 1ª Base e ${b2P} pil / ${b2A} ANV na 2ª Base) com ${openRow.realHoursPerPilot}h/piloto.`,
        leadershipSummary: leadNote,
        criteriaBreakdown: [
          {
            id: "pilots",
            active: criteriaMode !== "aircraft",
            label: pilotsScope === "per_base" ? `Pilotos (${pilotsThresholdRaw}/base × 2)` : "Pilotos Totais",
            required: requiredTotalPilots,
            actual: openRow.totalPilots,
            prevActual: prevRow ? prevRow.totalPilots : null,
            met: openRow.totalPilots >= requiredTotalPilots
          },
          {
            id: "aircraft",
            active: criteriaMode !== "pilots",
            label: aircraftScope === "per_base" ? `Aeronaves (${aircraftThresholdRaw}/base × 2)` : "Aeronaves Totais",
            required: requiredTotalAircraft,
            actual: openRow.fleet.totalAnv,
            prevActual: prevRow ? prevRow.fleet.totalAnv : null,
            met: openRow.fleet.totalAnv >= requiredTotalAircraft
          }
        ]
      };
    } else {
      const lastRow = f39Yearly[f39Yearly.length - 1];
      const gaps = [];
      if (criteriaMode !== "aircraft" && lastRow.totalPilots < requiredTotalPilots) {
        gaps.push(`pilotos atingiram ${lastRow.totalPilots} de ${requiredTotalPilots}`);
      }
      if (criteriaMode !== "pilots" && lastRow.fleet.totalAnv < requiredTotalAircraft) {
        gaps.push(`aeronaves atingiram ${lastRow.fleet.totalAnv} de ${requiredTotalAircraft}`);
      }
      secondBaseWhy = {
        year: null,
        headline: "Por que a 2ª Base ainda não abriu no horizonte (2026–2040)?",
        prevYearSummary: gaps.length ? `Até ${lastRow.year}, ${gaps.join(" e ")}.` : "Critério não alcançado no horizonte simulado.",
        openYearSummary: "Aumente os ingressos F-39, ajuste a curva de aeronaves ou revise o limiar de abertura em Premissas.",
        leadershipSummary: "",
        criteriaBreakdown: [
          { id: "pilots", active: criteriaMode !== "aircraft", label: "Pilotos Totais", required: requiredTotalPilots, actual: lastRow.totalPilots, prevActual: null, met: lastRow.totalPilots >= requiredTotalPilots },
          { id: "aircraft", active: criteriaMode !== "pilots", label: "Aeronaves Totais", required: requiredTotalAircraft, actual: lastRow.fleet.totalAnv, prevActual: null, met: lastRow.fleet.totalAnv >= requiredTotalAircraft }
        ]
      };
    }

    const secondBaseTimeline = secondBaseOpeningYear
      ? f39Yearly.filter(r => r.year >= secondBaseOpeningYear).map(r => {
          const b1Pilots = Math.ceil(r.totalPilots / 2);
          const b2Pilots = Math.floor(r.totalPilots / 2);
          const b1ByRank = {};
          const b2ByRank = {};
          let rem = b1Pilots;
          // Distribuição proporcional 50/50 por posto preservando liderança equilibrada
          f39ActiveRanks.forEach(rk => {
            const tot = r.byRank[rk] || 0;
            const half = Math.round(tot / 2);
            b1ByRank[rk] = Math.min(tot, half);
            b2ByRank[rk] = tot - b1ByRank[rk];
          });
          // Ajusta diferença de arredondamento nos postos intermediários (CP/TEN) sem retirar TC/MJ das bases
          const sumB1 = Object.values(b1ByRank).reduce((a, b) => a + b, 0);
          if (sumB1 !== b1Pilots && f39ActiveRanks.length) {
            const diff = b1Pilots - sumB1;
            const adjustRank = f39ActiveRanks.find(rk => rk !== "TC" && rk !== "MJ" && b1ByRank[rk] + diff >= 0 && b2ByRank[rk] - diff >= 0)
              || f39ActiveRanks.find(rk => b1ByRank[rk] + diff >= 0 && b2ByRank[rk] - diff >= 0);
            if (adjustRank) {
              b1ByRank[adjustRank] += diff;
              b2ByRank[adjustRank] -= diff;
            }
          }
          void rem;

          const transferidos = (r.byOrigin["F-5"] || 0) + (r.byOrigin["A-1M"] || 0) + (r.byOrigin["OUTRO"] || 0);
          const b1F5 = Math.ceil(transferidos / 2);
          const b2F5 = transferidos - b1F5;
          const b1A29 = Math.max(0, b1Pilots - b1F5);
          const b2A29 = Math.max(0, b2Pilots - b2F5);

          const b1AnvMono = splitScope === "full" ? Math.ceil(r.fleet.mono / 2) : r.fleet.mono;
          const b2AnvMono = splitScope === "full" ? Math.floor(r.fleet.mono / 2) : 0;
          const b1AnvBi = splitScope === "full" ? Math.ceil(r.fleet.bi / 2) : r.fleet.bi;
          const b2AnvBi = splitScope === "full" ? Math.floor(r.fleet.bi / 2) : 0;
          const b1Hours = splitScope === "full" ? Math.round(r.fleet.totalHours / 2) : r.fleet.totalHours;
          const b2Hours = splitScope === "full" ? (r.fleet.totalHours - b1Hours) : 0;

          return {
            year: r.year,
            totalPilots: r.totalPilots,
            base1: {
              pilots: b1Pilots,
              byRank: b1ByRank,
              origin: { "F-5": b1F5, "A-29": b1A29 },
              cmt: Math.max(1, Math.ceil(r.roles.cmt / 2)),
              op: Math.max(1, Math.ceil(r.roles.op / 2)),
              mono: b1AnvMono,
              bi: b1AnvBi,
              totalAnv: b1AnvMono + b1AnvBi,
              hours: b1Hours
            },
            base2: {
              pilots: b2Pilots,
              byRank: b2ByRank,
              origin: { "F-5": b2F5, "A-29": b2A29 },
              cmt: 1,
              op: 1,
              mono: b2AnvMono,
              bi: b2AnvBi,
              totalAnv: b2AnvMono + b2AnvBi,
              hours: b2Hours
            }
          };
        })
      : [];

    // Sensibilidade ao atraso do Biposto vs 0 atraso
    let bipostoSensitivity = null;
    if (!opts.skipBaselineCompare && bipostoDelayYears > 0) {
      const zeroBaseline = simulateCore({ ...scenario, bipostoDelayYears: 0 }, { skipBaselineCompare: true });
      const baseOpen = zeroBaseline.secondBase.openingYear;
      let msg = "";
      if (baseOpen && secondBaseOpeningYear) {
        const diff = secondBaseOpeningYear - baseOpen;
        if (diff > 0) {
          msg = `O atraso de ${bipostoDelayYears} ano(s) no Biposto postergou a 2ª Base em +${diff} ano(s): de ${baseOpen} para ${secondBaseOpeningYear}.`;
        } else if (diff === 0) {
          msg = `Mesmo com atraso de ${bipostoDelayYears} ano(s) no Biposto, a 2ª Base manteve abertura em ${secondBaseOpeningYear}.`;
        } else {
          msg = `Abertura da 2ª Base ajustada de ${baseOpen} para ${secondBaseOpeningYear}.`;
        }
      } else if (baseOpen && !secondBaseOpeningYear) {
        msg = `O atraso de ${bipostoDelayYears} ano(s) impediu o atingimento do critério da 2ª Base no horizonte (era ${baseOpen} com 0 atraso).`;
      }
      bipostoSensitivity = {
        baselineOpeningYear: baseOpen,
        delayedOpeningYear: secondBaseOpeningYear,
        deltaYears: (baseOpen && secondBaseOpeningYear) ? (secondBaseOpeningYear - baseOpen) : null,
        message: msg
      };
    }

    // 9. Snapshot F-5 com anotação de saída/drenagem e postos 2026 (mantém relação nominal + PFOs manuais)
    const f5RosterResolved = f5Pool.filter(p => !p.isAutoPfo).map(p => {
      const rk2026 = computeRankForYear(p.turmaAfa, BASE_YEAR, tmpp, {
        shiftYears: p.rankShiftYears,
        manualRankOverride: p.manualRankOverride
      });
      const exitReason = p.transferredToF39Year
        ? `→ F-39 (${p.transferredToF39Year})`
        : `Saída natural (${p.naturalExitYear})`;
      return {
        ...p,
        rank2026: rk2026.rank,
        stageLabel2026: rk2026.stageLabel,
        isPfo2026: isPilotPfoInYear(p, BASE_YEAR),
        isPfo2027: isPilotPfoInYear(p, 2027),
        effectiveExitYear: p.transferredToF39Year || p.naturalExitYear,
        exitReason
      };
    });

    const f39BaseResolved = (scenario.f39BaseRoster || []).map(p => {
      const rk2026 = computeRankForYear(p.turmaAfa, BASE_YEAR, tmpp, {
        shiftYears: p.rankShiftYears,
        manualRankOverride: p.manualRankOverride
      });
      return { ...p, rank2026: rk2026.rank, stageLabel2026: rk2026.stageLabel };
    });

    const actualFirstA29Year = a29ActualEntryYears.length ? Math.min(...a29ActualEntryYears) : null;
    const totalDrainedF5 = f5Yearly.reduce((s, r) => s + r.drainedToF39, 0);
    const totalSuggestedPfosF5 = f5Yearly.filter(r => r.year >= 2027 && r.year <= 2035).reduce((s, r) => s + r.suggestedPfos, 0);

    /* Necessidade real de PFOs: simulação estoque-e-fluxo (2027→2035) alimentada
       pela drenagem efetiva deste cenário, mais a mesma conta sem atraso do
       Biposto para medir o delta exato que o atraso custa ao F-5. */
    const drainedByYear = {};
    f5Yearly.forEach(r => { drainedByYear[r.year] = r.drainedToF39; });
    const pfoRequirement = computePfoRequirement(scenario, { from: 2027, to: 2035, drainedByYear });
    const pfoRequirementBase = (Math.round(Number(scenario.bipostoDelayYears) || 0) === 0)
      ? pfoRequirement
      : (() => {
          try {
            const zero = simulateCore({ ...deepClone(scenario), bipostoDelayYears: 0 }, { skipBaselineCompare: true, skipPfoRequirement: true });
            const d0 = {};
            zero.f5Yearly.forEach(r => { d0[r.year] = r.drainedToF39; });
            return computePfoRequirement({ ...scenario, bipostoDelayYears: 0 }, { from: 2027, to: 2035, drainedByYear: d0 });
          } catch { return pfoRequirement; }
        })();

    // Saldo disponível F-5 por turma e ano (útil para tela Espelho F-39 & Escalonamento)
    function getF5AvailableByTurmaYear(year, turmaAfa) {
      return f5Pool.filter(p =>
        (!p.transferredToF39Year || p.transferredToF39Year > year) &&
        p.entryYear <= year &&
        p.naturalExitYear > year &&
        Number(p.turmaAfa) === Number(turmaAfa) &&
        isPilotEligibleForF39Drain(p, year, includeNonOrg)
      ).length;
    }

    return {
      scenario,
      years: [...YEARS],
      effectivePfoYear,
      actualFirstA29Year,
      groupTenentes,
      orderedRanks,
      f39ActiveRanks,
      f5ActiveRanks,
      fleetByYear,
      f39Yearly,
      f5Yearly,
      consolidatedSchedule,
      pyramidTargets,
      pyramidComparison,
      turmaMatrix,
      skippedTurmas,
      evolutionBlocks,
      f5RosterResolved,
      f39BaseResolved,
      bottlenecks,
      warnings,
      secondBase: {
        criteriaMode,
        pilotsScope,
        pilotsThresholdRaw,
        requiredTotalPilots,
        aircraftScope,
        aircraftThresholdRaw,
        requiredTotalAircraft,
        splitScope,
        openingYear: secondBaseOpeningYear,
        triggerReason: secondBaseTriggerReason,
        whyExplanation: secondBaseWhy,
        timeline: secondBaseTimeline,
        bipostoSensitivity
      },
      kpis: {
        qtF39Start: f39Yearly[0]?.totalPilots || 0,
        qtF39_2035: f39Yearly.find(r => r.year === 2035)?.totalPilots || 0,
        qtF39End: f39Yearly[f39Yearly.length - 1]?.totalPilots || 0,
        effectivePfoYear,
        actualFirstA29Year,
        totalDrainedF5,
        totalSuggestedPfosF5,
        secondBaseOpeningYear,
        /* Necessidade REAL de PFOs (estoque-e-fluxo com retroalimentação):
           total no horizonte, média/ano e o delta exato do atraso do Biposto. */
        pfoRequirement,
        pfoRequirementBase,
        pfoTotal: pfoRequirement.total,
        pfoPerYear: pfoRequirement.perYear,
        pfoDeltaFromBipostoDelay: pfoRequirement.total - pfoRequirementBase.total
      },
      getF5AvailableByTurmaYear
    };
  }

  function simulateScenario(scenario) {
    return simulateCore(scenario, { skipBaselineCompare: false });
  }

  function compareScenarios(scenarios) {
    return (scenarios || []).map(sc => {
      const sim = simulateScenario(sc);
      return {
        id: sc.id,
        name: sc.name,
        bipostoDelayYears: sc.bipostoDelayYears || 0,
        effectivePfoYear: sim.effectivePfoYear,
        actualFirstA29Year: sim.actualFirstA29Year,
        qt2026: sim.kpis.qtF39Start,
        qt2030: sim.f39Yearly.find(r => r.year === 2030)?.totalPilots || 0,
        qt2035: sim.kpis.qtF39_2035,
        qt2040: sim.kpis.qtF39End,
        totalDrainedF5: sim.kpis.totalDrainedF5,
        totalSuggestedPfosF5: sim.kpis.totalSuggestedPfosF5,
        secondBaseOpeningYear: sim.secondBase.openingYear,
        bottlenecksCount: sim.bottlenecks.length
      };
    });
  }

  /* ---------- Motor Determinístico de Análise & Sugestões (Fallback Instantâneo + Contexto IA) ---------- */
  function buildDeterministicAiAnalysis(sim, targetId = "dashboard", horizonYears = null) {
    const yrs = Array.isArray(horizonYears) && horizonYears.length ? horizonYears : sim.years;
    const f39Rows = sim.f39Yearly.filter(r => yrs.includes(r.year));
    const f5Rows = sim.f5Yearly.filter(r => yrs.includes(r.year));
    const first = f39Rows[0] || sim.f39Yearly[0];
    const last = f39Rows[f39Rows.length - 1] || sim.f39Yearly[sim.f39Yearly.length - 1];
    const sc = sim.scenario;
    const sb = sim.secondBase;
    const totalDrained = f5Rows.reduce((s, r) => s + r.drainedToF39, 0);
    const totalPfos = f5Rows.filter(r => r.year >= 2027).reduce((s, r) => s + r.suggestedPfos, 0);
    const leadGaps = f39Rows.filter(r => r.leadership && !r.leadership.ok).map(r => r.year);
    const leadNonIdeal = f39Rows.filter(r => r.leadership && r.leadership.ok && !r.leadership.ideal).map(r => r.year);
    const aboveBand = f39Rows.filter(r => r.totalPilots > r.fleet.qtMaxSupported).map(r => r.year);
    const belowBand = f39Rows.filter(r => r.totalPilots < r.fleet.qtMinSupported).map(r => r.year);

    const make = (title, summary, bullets, recommendations) => ({
      targetId,
      title,
      summary,
      bullets: bullets.filter(Boolean),
      recommendations: recommendations.filter(Boolean),
      source: "engine"
    });

    if (targetId === "chart1") {
      return make(
        "Explicação IA — Evolução de Pilotos F-39 por Posto × Ano",
        `O efetivo do F-39 evolui de ${first.totalPilots} pilotos em ${first.year} para ${last.totalPilots} em ${last.year} (${last.realHoursPerPilot}h/piloto, teto logístico ${last.fleet.qtMaxSupported} pil).`,
        [
          `Composição final em ${last.year}: ${sim.f39ActiveRanks.map(rk => `${RANK_LABELS[rk] || rk}: ${last.byRank[rk] || 0}`).join(" · ")}.`,
          aboveBand.length ? `Atenção: excesso de efetivo acima do teto de horas em ${aboveBand.join(", ")}.` : "Efetivo dentro ou abaixo do teto logístico de horas em todo o horizonte.",
          leadGaps.length ? `Lacuna crítica de liderança (TC/MJ) em: ${leadGaps.join(", ")}.` : `Liderança garantida (1 TC CMT + ≥1 MJ OP por base) em 100% dos anos${leadNonIdeal.length ? `; anos com MJ abaixo do ideal de 2/base: ${leadNonIdeal.join(", ")}` : ""}.`
        ],
        [
          belowBand.length ? `Há folga de horas para absorver mais pilotos em ${belowBand.slice(0, 4).join(", ")}.` : "Ritmo de crescimento bem alinhado à curva de aeronaves.",
          sb.openingYear ? `A 2ª Base abre em ${sb.openingYear}, exigindo 2 TC (1 Comandante/base) e idealmente 4 MJ (1 OP + 1 MJ adicional/base).` : "Ajuste os ingressos para atingir a abertura da 2ª Base."
        ]
      );
    }
    if (targetId === "chart2") {
      const f5End = last.byOrigin["F-5"] || 0;
      const a29End = last.byOrigin["A-29"] || 0;
      const pctA29 = last.totalPilots ? Math.round((a29End / last.totalPilots) * 100) : 0;
      return make(
        "Explicação IA — Origem dos Pilotos (F-5 vs. A-29)",
        `A entrada direta via A-29 (PFO no Biposto) inicia efetivamente em ${sim.actualFirstA29Year || sim.effectivePfoYear}, reduzindo progressivamente a dependência de drenagem do F-5.`,
        [
          `Em ${first.year}, 100% do efetivo provém do F-5 (${first.byOrigin["F-5"] || 0} pil). Em ${last.year}, a composição passa para ${f5End} F-5 e ${a29End} A-29 (${pctA29}% A-29).`,
          `Total drenado do F-5 no período ${first.year}–${last.year}: ${totalDrained} piloto(s).`,
          sc.bipostoDelayYears > 0 ? `O atraso de +${sc.bipostoDelayYears} ano(s) no Biposto postergou o A-29 para ${sim.effectivePfoYear}, elevando a pressão sobre o F-5.` : "Biposto sem atraso preserva a transição planejada em 2030."
        ],
        [
          sim.bottlenecks.length ? `Há ${sim.bottlenecks.length} gargalo(s) de drenagem F-5 → F-39; use "Otimizar com IA" na aba F-39 para reequilibrar.` : "Nenhum gargalo de drenagem do F-5 detectado na transição."
        ]
      );
    }
    if (targetId === "chart3") {
      const minF5 = f5Rows.reduce((m, r) => (r.activeCount < m.activeCount ? r : m), f5Rows[0]);
      const negYears = f5Rows.filter(r => r.balance < 0).map(r => r.year);
      return make(
        "Explicação IA — Impacto no F-5 (Efetivo, Drenagem & PFOs)",
        `Entre ${first.year} e ${last.year}, o F-5 cede ${totalDrained} piloto(s) ao F-39 e demanda ${totalPfos} PFO(s) sugeridos para manter o QT alvo.`,
        [
          `Menor efetivo ativo no F-5: ${minF5.activeCount} pilotos em ${minF5.year} (QT alvo: ${minF5.qtTarget}).`,
          negYears.length ? `Saldo negativo (abaixo do QT alvo F-5) nos anos: ${negYears.join(", ")}.` : "Efetivo do F-5 sustenta o QT alvo ao longo do horizonte.",
          `Permanência F-5 configurada em ${sc.f5StandardStayYears} anos (máx. ${sc.f5MaxStayYears || 8} anos com prorrogação).`
        ],
        [
          totalPfos > 0 ? "Aplique a sugestão de PFOs planejados na aba Pilotos de F-5 para zerar déficits nos anos de pico de drenagem." : "Reposição de PFOs já equacionada."
        ]
      );
    }
    if (targetId === "chart4") {
      const worst = sim.pyramidComparison.reduce((w, p) => (Math.abs(p.deviationPct) > Math.abs(w.deviationPct) ? p : w), sim.pyramidComparison[0] || { label: "—", deviationPct: 0 });
      return make(
        `Explicação IA — Aderência à Pirâmide Ideal (${last.year})`,
        `Comparação entre o perfil real em ${last.year} e a meta hierárquica configurada (${sc.pyramidMode === "ratio" ? "Proporção Direta" : "%"}).`,
        sim.pyramidComparison.map(p => `${p.label}: ${p.actualCount} pil (${p.actualPct}% real vs ${p.targetPct}% meta — desvio ${p.deviationPct > 0 ? "+" : ""}${p.deviationPct}%).`),
        [
          `Maior desvio em ${worst.label} (${worst.deviationPct > 0 ? "+" : ""}${worst.deviationPct}%). Ajuste permanência F-39 (${sc.f39StandardStayYears}–${sc.f39MaxStayYears || 8} anos) ou cadência de ingresso A-29 para aproximar da pirâmide ideal.`
        ]
      );
    }
    if (targetId === "chart_seniority") {
      return make(
        "Explicação IA — Antiguidade Média & Experiência Acumulada",
        `A antiguidade média no F-39 vai de ${first.avgSeniority} anos de formado em ${first.year} para ${last.avgSeniority} anos em ${last.year}.`,
        [
          `Com o ingresso de turmas mais jovens via A-29 a partir de ${sim.actualFirstA29Year || sim.effectivePfoYear}, há rejuvenescimento natural da base (TEN/CP).`,
          `A manutenção de 1 TC Comandante e ≥1 MJ Operações por base preserva a maturidade tática e doutrinária.`
        ],
        ["Ative a Curva de Experiência Acumulada em Premissas para monitorar pilotos com <90h vs >500h no F-39."]
      );
    }
    if (targetId === "matrix5a" || targetId === "matrix5b" || targetId === "table6") {
      return make(
        `Explicação IA — ${targetId === "matrix5a" ? "Matriz Turma AFA × Ano" : targetId === "matrix5b" ? "Evolução de Postos por Bloco" : "Cronograma Consolidado F-39 + F-5"}`,
        `Visão integrada de ${first.year} a ${last.year}: ${sim.turmaMatrix.length} turmas AFA participam do F-39, com ${sim.skippedTurmas.length ? `turma(s) pulada(s): ${sim.skippedTurmas.join(", ")}` : "sequência contínua sem pular turmas"}.`,
        [
          `Frota cresce de ${first.fleet.totalAnv} para ${last.fleet.totalAnv} ANV (${last.fleet.totalHours}h/ano).`,
          `Drenagem acumulada F-5 → F-39: ${totalDrained} pil · PFOs sugeridos no F-5: ${totalPfos}.`,
          sb.openingYear ? `2ª Base abre em ${sb.openingYear} (${sb.triggerReason}).` : "2ª Base ainda não atingiu critério no horizonte."
        ],
        ["Mantenha a sequência de turmas contínua para evitar lacunas futuras de Major/Ten Cel (CMT e Operações)."]
      );
    }
    if (targetId === "base2") {
      return make(
        "Análise IA — Abertura e Sustentação da 2ª Base de F-39",
        sb.whyExplanation ? `${sb.whyExplanation.prevYearSummary} ${sb.whyExplanation.openYearSummary}` : sb.triggerReason,
        [
          sb.whyExplanation?.leadershipSummary || "",
          sb.bipostoSensitivity?.message || "Sem atraso do Biposto no cenário atual.",
          sb.openingYear ? `Divisão 50/50 preserva equilíbrio de postos (1 TC CMT + 1 MJ OP + 1 MJ adicional por base), origem (F-5/A-29) e aeronaves.` : "Revise os critérios ou aumente o fluxo de pilotos para viabilizar a 2ª Base."
        ],
        [
          "Garanta que nos 2 anos anteriores à abertura da 2ª Base haja formação de líderes (CP→MJ e MJ→TC) suficiente para dobrar a estrutura de Comando e Operações."
        ]
      );
    }
    if (targetId === "premises") {
      return make(
        "Sugestão IA — Parâmetros & Premissas Estratégicas",
        `Padrão recomendado: 52 ANV (44M + 8B, Biposto em 2030), 130h/anv/ano, 90h/pil/ano, permanência 5 anos (máx. 8 anos), atrito de 5%, proporção 1 TC : 2 MJ : 8 CP : 7 TEN (18/base) e 2ª Base com 36 pil (18×2) + 22 ANV.`,
        [
          `Com 52 ANV × 130h = 6.760h/ano e 90h/piloto, o projeto suporta até ${applyRounding(6760 / 90, sc.roundingMode)} pilotos (folga confortável para 2 bases de 18+ pilotos mesmo com 5% de atrito).`,
          `Permanência padrão de 5 anos com teto de 8 anos permite reter oficiais-chave (CMT/OP) sem envelhecer excessivamente o esquadrão.`,
          `A liderança obrigatória assegura 1 TC (Comandante) + ≥1 MJ (Operações) + 1 MJ adicional por base em 100% dos anos.`
        ],
        ["Clique em \"Aplicar Padrão Sugerido\" para configurar automaticamente todas as premissas e recalcular o escalonamento."]
      );
    }
    if (targetId === "f5") {
      return make(
        "Sugestão IA — Equilíbrio de Entradas e Saídas no F-5",
        `O F-5 precisa absorver ${totalDrained} transferências para o F-39 e repor saídas naturais (permanência ${sc.f5StandardStayYears}a, máx. ${sc.f5MaxStayYears || 8}a).`,
        [
          `Total de PFOs recomendados entre 2027 e ${last.year}: ${totalPfos} piloto(s).`,
          `Anos de maior pressão de reposição: ${f5Rows.filter(r => r.suggestedPfos > 0).sort((a, b) => b.suggestedPfos - a.suggestedPfos).slice(0, 4).map(r => `${r.year} (${r.suggestedPfos} PFOs)`).join(", ") || "estável"}.`,
          `Considere prorrogar por +1 ou +2 anos (até o teto de 8 anos) instrutores experientes nos anos de maior drenagem para o F-39.`
        ],
        ["Clique em \"Aplicar PFOs Sugeridos pela IA\" para preencher automaticamente o planejamento anual do F-5."]
      );
    }
    if (targetId === "f39") {
      return make(
        "Sugestão IA — Escalonamento Otimizado F-39 ↔ F-5",
        `Fluxo contínuo sem pular turmas AFA, respeitando o saldo orgânico do F-5 até ${sim.effectivePfoYear - 1} e transição para A-29 a partir de ${sim.effectivePfoYear}.`,
        [
          `Atrito considerado: ${sc.attritionPct}% · Permanência F-39: ${sc.f39StandardStayYears}a (máx. ${sc.f39MaxStayYears || 8}a).`,
          `Liderança: 1 TC Comandante + ≥1 MJ Operações (ideal 2 MJ) por base garantidos em todos os anos.`,
          sim.bottlenecks.length ? `${sim.bottlenecks.length} gargalo(s) atuais serão eliminados ao aplicar o escalonamento sugerido.` : "Escalonamento atual sem gargalos de drenagem F-5."
        ],
        ["Clique em \"Aplicar Escalonamento Sugerido pela IA\" para atualizar todos os blocos anuais 2027–2040."]
      );
    }
    return make(
      "Análise Executiva IA — Panorama Geral F-39 & F-5",
      `De ${first.year} a ${last.year}, o F-39 cresce de ${first.totalPilots} para ${last.totalPilots} pilotos (${first.fleet.totalAnv} → ${last.fleet.totalAnv} ANV), com entrada A-29 em ${sim.actualFirstA29Year || sim.effectivePfoYear} e 2ª Base em ${sb.openingYear || "não atingida"}.`,
      [
        `Drenagem F-5 → F-39: ${totalDrained} pil · PFOs sugeridos no F-5: ${totalPfos} pil.`,
        sim.skippedTurmas.length ? `Alerta: turma(s) AFA pulada(s): ${sim.skippedTurmas.join(", ")}.` : "Sequência de turmas AFA contínua (nenhuma turma pulada).",
        sim.bottlenecks.length ? `${sim.bottlenecks.length} gargalo(s) de drenagem F-5 identificados.` : "Zero gargalos de drenagem F-5 → F-39."
      ],
      [
        "Use os botões \"Gerar explicação com IA\" abaixo de cada gráfico para obter leitura executiva específica de cada indicador."
      ]
    );
  }

  /* ==========================================================================
     AUDITORIA DO ESCALONAMENTO DE TENENTES (1T) NO QT DO F-39
     --------------------------------------------------------------------------
     Diagnostica cenarios salvos antigos cujo plano de ingressos avanca apenas
     1 turma AFA por ano. Nesses cenarios, `ano - turma` fica travado em 11
     (Capitao) para sempre e o posto de 1o Tenente nunca aparece no QT - mesmo
     com o motor e a regra de posto corretos. O cenario-base atual absorve de
     2 a 4 turmas por ano entre 2030 e 2032 ate atingir a idade-alvo de
     ingresso vinda do A-29 (`ano - turma = a29PipelineYears`).
     ========================================================================== */

  /** Soma de Tenentes de um registro anual, qualquer que seja a chave em uso. */
  function countTenentesInRecord(record) {
    const b = (record && record.byRank) || {};
    return (Number(b["1T"]) || 0) + (Number(b["2T"]) || 0) + (Number(b.TEN) || 0);
  }

  /**
   * Tupla auditavel por ano: (Ano, Turmas Entrando, 1T, CP, MJ, TC, Total).
   * Sempre devolvida com as chaves SEPARADAS (2T/1T/CP/MJ/TC/CL), para que o
   * teste e o relatorio nao dependam do modo agrupado da interface.
   */
  function auditTenenteSchedule(scenario, opts = {}) {
    const scn = { ...scenario, groupTenentes: false };
    const sim = simulateScenario(scn);
    const fromYear = Number(opts.fromYear) || BASE_YEAR;
    const toYear = Number(opts.toYear) || END_YEAR;

    const rows = sim.f39Yearly
      .filter(r => r.year >= fromYear && r.year <= toYear)
      .map(r => ({
        year: r.year,
        intakeTurmas: (r.intakeTurmas || []).map(it => ({
          turmaAfa: Number(it.turmaAfa) || 0,
          origin: String(it.origin || ""),
          count: Number(it.count) || 0
        })),
        intakeTotal: Number(r.intakeTotal) || 0,
        turmasLabel: (r.intakeTurmas || [])
          .map(it => `${it.count}x ${it.origin} T${it.turmaAfa}`)
          .join(" + "),
        "2T": Number(r.byRank["2T"]) || 0,
        "1T": Number(r.byRank["1T"]) || 0,
        CP: Number(r.byRank.CP) || 0,
        MJ: Number(r.byRank.MJ) || 0,
        TC: Number(r.byRank.TC) || 0,
        CL: Number(r.byRank.CL) || 0,
        total: Number(r.totalPilots) || 0,
        /* Defasagem (ano - turma) do ingresso mais novo do ano: 11 travado = armadilha. */
        youngestOffset: (r.intakeTurmas || []).length
          ? r.year - Math.max(...r.intakeTurmas.map(it => Number(it.turmaAfa) || 0))
          : null
      }));

    const tenenteYears = rows.filter(r => (r["1T"] + r["2T"]) > 0).map(r => r.year);
    const pipeline = getA29PipelineYears(scenario);

    /* Anos consecutivos em que a defasagem do ingresso mais novo nao cai:
       assinatura da armadilha do "+1 turma por ano". */
    let frozenRun = 0;
    let frozenMax = 0;
    let prevOffset = null;
    rows.forEach(r => {
      if (r.youngestOffset === null) return;
      if (prevOffset !== null && r.youngestOffset >= prevOffset && r.youngestOffset > pipeline + 2) {
        frozenRun += 1;
        frozenMax = Math.max(frozenMax, frozenRun);
      } else {
        frozenRun = 0;
      }
      prevOffset = r.youngestOffset;
    });

    return {
      rows,
      header: ["Ano", "Turmas Entrando", "1T", "CP", "MJ", "TC", "Total"],
      a29PipelineYears: pipeline,
      firstTenenteYear: tenenteYears.length ? tenenteYears[0] : null,
      lastTenenteYear: tenenteYears.length ? tenenteYears[tenenteYears.length - 1] : null,
      tenenteYearsCount: tenenteYears.length,
      frozenOffsetRun: frozenMax,
      effectiveA29Year: sim.actualFirstA29Year || sim.effectivePfoYear
    };
  }

  /**
   * Detecta o cenario salvo obsoleto que precisa do botao
   * "Atualizar para Escalonamento Corrigido (com 1T / A-29)".
   * Criterio: nenhum Tenente em TODO o horizonte 2026-2040, sem que isso possa
   * ser explicado por um atraso de Biposto deliberado.
   */
  function diagnoseScenarioSchedule(scenario) {
    const audit = auditTenenteSchedule(scenario, { fromYear: BASE_YEAR, toYear: END_YEAR });
    const delay = Math.max(0, Math.round(Number(scenario && scenario.bipostoDelayYears) || 0));
    const noTenentes = audit.tenenteYearsCount === 0;
    const needsUpgrade = noTenentes && delay === 0;

    let reason = "";
    if (needsUpgrade) {
      reason = audit.frozenOffsetRun >= 3
        ? `O plano de ingressos deste cenario avanca apenas 1 turma AFA por ano: a defasagem (ano - turma) fica travada acima de ${audit.a29PipelineYears + 2} anos por ${audit.frozenOffsetRun} anos seguidos, de modo que todo ingresso chega ja Capitao e nenhum 1o Tenente aparece no QT.`
        : "Este cenario nao produz nenhum 1o Tenente entre 2026 e 2040, embora nao haja atraso de Biposto configurado.";
    } else if (noTenentes && delay > 0) {
      reason = `Sem Tenentes no horizonte, porem ha ${delay} ano(s) de atraso de Biposto configurados - comportamento esperado para este cenario.`;
    }

    return {
      needsUpgrade,
      reason,
      bipostoDelayYears: delay,
      firstTenenteYear: audit.firstTenenteYear,
      lastTenenteYear: audit.lastTenenteYear,
      tenenteYearsCount: audit.tenenteYearsCount,
      frozenOffsetRun: audit.frozenOffsetRun,
      a29PipelineYears: audit.a29PipelineYears,
      audit
    };
  }

  /**
   * Aplica o Escalonamento Corrigido num cenario salvo, preservando frota,
   * parametros, metas hierarquicas e efetivos iniciais: so o plano de ingressos
   * (e os parametros do pipeline AFA->F-39) e regenerado.
   */
  function upgradeScenarioSchedule(scenario) {
    const scn = scenario && typeof scenario === "object" ? scenario : {};
    const before = Array.isArray(scn.f39Intakes) ? scn.f39Intakes.length : 0;
    scn.a29PipelineYears = getA29PipelineYears(scn);
    scn.noSkipTurmas = scn.noSkipTurmas !== false;
    scn.autoAdaptToBipostoDelay = true;
    scn.f39Intakes = generateSuggestedIntakes(scn);
    const after = diagnoseScenarioSchedule(scn);
    return {
      intakesBefore: before,
      intakesAfter: scn.f39Intakes.length,
      firstTenenteYear: after.firstTenenteYear,
      lastTenenteYear: after.lastTenenteYear,
      stillNeedsUpgrade: after.needsUpgrade
    };
  }

  /* ==========================================================================
     FILTRO DE SERIES DOS GRAFICOS (persistido junto com o cenario)
     --------------------------------------------------------------------------
     Guarda em `scenario.chartSeriesHidden[chartId]` as chaves de serie que o
     usuario retirou do grafico. O eixo Y e reescalado somente com as series
     visiveis, e a exportacao / o Estudio de Relatorios leem o mesmo estado.
     ========================================================================== */
  const CHART_IDS = ["chart1", "chart2", "chart3", "chart_seniority"];

  function getHiddenChartSeries(scenario, chartId) {
    const map = scenario && typeof scenario.chartSeriesHidden === "object" && scenario.chartSeriesHidden
      ? scenario.chartSeriesHidden
      : null;
    const arr = map && Array.isArray(map[chartId]) ? map[chartId] : [];
    return arr.map(k => String(k));
  }

  function setHiddenChartSeries(scenario, chartId, keys) {
    if (!scenario || typeof scenario !== "object") return;
    if (!scenario.chartSeriesHidden || typeof scenario.chartSeriesHidden !== "object") {
      scenario.chartSeriesHidden = {};
    }
    scenario.chartSeriesHidden[chartId] = [...new Set((keys || []).map(k => String(k)))];
  }

  function isChartSeriesVisible(scenario, chartId, key) {
    return !getHiddenChartSeries(scenario, chartId).includes(String(key));
  }

  function filterVisibleSeries(scenario, chartId, defs) {
    const hidden = new Set(getHiddenChartSeries(scenario, chartId));
    return (defs || []).filter(d => !hidden.has(String(d && d.key)));
  }

  function toggleChartSeries(scenario, chartId, key) {
    const hidden = new Set(getHiddenChartSeries(scenario, chartId));
    const k = String(key);
    if (hidden.has(k)) hidden.delete(k);
    else hidden.add(k);
    setHiddenChartSeries(scenario, chartId, [...hidden]);
    return !hidden.has(k);
  }

  /* ---------- Controle Estrito de Acesso (Modo Pro + Super Admin) ---------- */
  function canAccessQtModule(user, appMode) {
    return Boolean(user && user.isSuperAdmin === true && appMode === "professional");
  }

  return {
    BASE_YEAR,
    END_YEAR,
    YEARS,
    RANK_LABELS,
    ORIGIN_OPTIONS,
    ORIGIN_LABELS,
    normalizeOrigin,
    isA29Pipeline,
    RANK_ORDER_SEPARATED,
    RANK_ORDER_GROUPED,
    EXP_BANDS,
    CAREER_PRESETS,
    DEFAULT_F5_ROSTER_2026,
    DEFAULT_F39_ROSTER_2026,
    DEFAULT_FLEET_2026_2040,
    DEFAULT_INTAKES_2027_2040,
    getCareerMilestones,
    computeRankForYear,
    mapDisplayRank,
    getOrderedRanks,
    filterNonZeroRanks,
    computeTargetPyramidShares,
    createDefaultF5Annual,
    createDefaultScenario,
    createStandardFleet52_130h,
    createStandardReferenceScenario,
    createPresetScenarios,
    getF5NaturalExitYear,
    isPilotPfoInYear,
    computeFleetYear,
    generateSuggestedIntakes,
    DEFAULT_A29_PIPELINE_YEARS,
    getA29PipelineYears,
    getIdealA29Turma,
    computePfoRequirement,
    simulateScenario,
    compareScenarios,
    buildDeterministicAiAnalysis,
    CHART_IDS,
    getHiddenChartSeries,
    setHiddenChartSeries,
    isChartSeriesVisible,
    filterVisibleSeries,
    toggleChartSeries,
    countTenentesInRecord,
    auditTenenteSchedule,
    diagnoseScenarioSchedule,
    upgradeScenarioSchedule,
    canAccessQtModule
  };
});
