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
  const RANK_ORDER_GROUPED = ["TEN", "CP", "MJ", "TC", "CL"];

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
    { id: "in_2030_2", year: 2030, origin: "A-29", turmaAfa: 2020, count: 6, allowPreBiposto: false },
    { id: "in_2031_1", year: 2031, origin: "A-29", turmaAfa: 2021, count: 10, allowPreBiposto: false },
    { id: "in_2032_1", year: 2032, origin: "A-29", turmaAfa: 2022, count: 9, allowPreBiposto: false },
    { id: "in_2033_1", year: 2033, origin: "A-29", turmaAfa: 2023, count: 9, allowPreBiposto: false },
    { id: "in_2034_1", year: 2034, origin: "A-29", turmaAfa: 2024, count: 9, allowPreBiposto: false },
    { id: "in_2035_1", year: 2035, origin: "A-29", turmaAfa: 2025, count: 9, allowPreBiposto: false },
    { id: "in_2036_1", year: 2036, origin: "A-29", turmaAfa: 2026, count: 9, allowPreBiposto: false },
    { id: "in_2037_1", year: 2037, origin: "A-29", turmaAfa: 2027, count: 9, allowPreBiposto: false },
    { id: "in_2038_1", year: 2038, origin: "A-29", turmaAfa: 2028, count: 10, allowPreBiposto: false },
    { id: "in_2039_1", year: 2039, origin: "A-29", turmaAfa: 2029, count: 9, allowPreBiposto: false },
    { id: "in_2040_1", year: 2040, origin: "A-29", turmaAfa: 2030, count: 9, allowPreBiposto: false }
  ];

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
  function filterNonZeroRanks(yearRecords, groupTenentes) {
    const order = getOrderedRanks(groupTenentes);
    return order.filter(rk =>
      yearRecords.some(rec => (Number(rec.byRank?.[rk]) || 0) > 0)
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
      maxPerTurma: 10,
      noSkipTurmas: true,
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

  function createPresetScenarios() {
    const s1 = createDefaultScenario("Cenário Base (0 Atraso)", { id: "scn_base_0", bipostoDelayYears: 0 });
    const s2 = createDefaultScenario("Atraso Biposto +1 Ano", { id: "scn_delay_1", bipostoDelayYears: 1 });
    const s3 = createDefaultScenario("Atraso Biposto +2 Anos", { id: "scn_delay_2", bipostoDelayYears: 2 });
    const s4Fleet = deepClone(DEFAULT_FLEET_2026_2040);
    s4Fleet[2036] = { mono: 44, bi: 8, totalManual: 52, hoursPerAnv: 150, totalHoursManual: null };
    const s4 = createDefaultScenario("2º Lote 52 Anv", { id: "scn_lote_52", bipostoDelayYears: 0, fleetByYear: s4Fleet });
    return [s1, s2, s3, s4];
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
          const idealTurmaA29 = Math.max(lastTurmaUsed + 1, y - 9);
          const takeA29 = Math.min(remainingNeed, maxPerTurma);
          for (let k = 0; k < takeA29; k++) {
            f39Sim.push({ id: `sug_${y}_a29_${idealTurmaA29}_${k}`, turmaAfa: idealTurmaA29, origin: "A-29", entryYear: y, exitYear: y + f39Stay });
          }
          outIntakes.push({ id: `in_${y}_a29_${idealTurmaA29}`, year: y, origin: "A-29", turmaAfa: idealTurmaA29, count: takeA29, allowPreBiposto: false });
          lastTurmaUsed = Math.max(lastTurmaUsed, idealTurmaA29);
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
    const includeNonOrg = Boolean(scenario.includeNonOrganicF5);
    const attritionRate = Math.max(0, Math.min(50, Number(scenario.attritionPct) || 0)) / 100;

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
        origin: p.origin === "A-29" ? "A-29" : "F-5",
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
          let effOrigin = blk.origin === "A-29" ? "A-29" : "F-5";
          const turmaAfa = Number(blk.turmaAfa);
          let count = Math.max(0, Math.round(Number(blk.count) || 0));
          let reroutedFromA29 = false;

          if (effOrigin === "A-29" && y < effectivePfoYear) {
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
      const activeF39 = f39Pilots.filter(p => p.entryYear <= y && p.exitYear > y);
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
      const byOrigin = { "F-5": 0, "A-29": 0 };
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
        byOrigin[p.origin === "A-29" ? "A-29" : "F-5"] += 1;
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

      const activeF5 = f5Pool.filter(p =>
        p.entryYear <= y &&
        p.naturalExitYear > y &&
        (!p.transferredToF39Year || p.transferredToF39Year > y)
      );

      // Remanescentes antes de entrarem novos PFOs no ano y
      const remainingBeforeNewPfos = f5Pool.filter(p =>
        p.entryYear < y &&
        p.naturalExitYear > y &&
        (!p.transferredToF39Year || p.transferredToF39Year > y)
      ).length;

      const naturalExitsF5 = y === BASE_YEAR ? 0 : f5Pool.filter(p => p.naturalExitYear === y && (!p.transferredToF39Year || p.transferredToF39Year >= y)).length;
      const drainedToF39 = y === BASE_YEAR ? 0 : f5Pool.filter(p => p.transferredToF39Year === y).length;

      const suggestedPfos = y === BASE_YEAR ? 0 : Math.max(0, qtTargetF5 - remainingBeforeNewPfos);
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

      const plannedPfosDisplay = (annF5.plannedPfos !== null && annF5.plannedPfos !== undefined && annF5.plannedPfos !== "")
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

    // 6. Matriz Turma AFA × Ano (F-39) + Detecção de Turmas Puladas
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
    if (allF39Turmas.length >= 2) {
      for (let i = 1; i < allF39Turmas.length; i++) {
        if (allF39Turmas[i] - allF39Turmas[i - 1] > 1) {
          for (let missing = allF39Turmas[i - 1] + 1; missing < allF39Turmas[i]; missing++) {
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
          // Ajusta diferença de arredondamento para bater exatamente com b1Pilots / b2Pilots
          const sumB1 = Object.values(b1ByRank).reduce((a, b) => a + b, 0);
          if (sumB1 !== b1Pilots && f39ActiveRanks.length) {
            const diff = b1Pilots - sumB1;
            const lastRk = f39ActiveRanks[f39ActiveRanks.length - 1];
            if (b1ByRank[lastRk] + diff >= 0 && b2ByRank[lastRk] - diff >= 0) {
              b1ByRank[lastRk] += diff;
              b2ByRank[lastRk] -= diff;
            }
          }
          void rem;

          const b1F5 = Math.ceil((r.byOrigin["F-5"] || 0) / 2);
          const b2F5 = (r.byOrigin["F-5"] || 0) - b1F5;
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

    // 9. Snapshot F-5 com anotação de saída/drenagem e postos 2026
    const f5RosterResolved = f5Pool.map(p => {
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
        secondBaseOpeningYear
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

  /* ---------- Controle Estrito de Acesso (Modo Pro + Super Admin) ---------- */
  function canAccessQtModule(user, appMode) {
    return Boolean(user && user.isSuperAdmin === true && appMode === "professional");
  }

  return {
    BASE_YEAR,
    END_YEAR,
    YEARS,
    RANK_LABELS,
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
    createPresetScenarios,
    getF5NaturalExitYear,
    isPilotPfoInYear,
    computeFleetYear,
    generateSuggestedIntakes,
    simulateScenario,
    compareScenarios,
    canAccessQtModule
  };
});
