/* ============================================================================
 Ziza — Dados-semente PRIVADOS do Planejamento QT F-39 / F-5 (v217)
 ----------------------------------------------------------------------------
 Relação nominal, frota e ingressos de referência. Este arquivo fica em
 server/ (NUNCA servido como estático) e só é entregue ao navegador pela rota
 GET /api/admin/qt-planning após isSuperAdminEmail(). O motor público
 app/qt-planning-engine.js não contém mais nenhum desses dados.
 ============================================================================ */
"use strict";

const BASE_YEAR = 2026;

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

module.exports = {
DEFAULT_F5_ROSTER_2026,
DEFAULT_F39_ROSTER_2026,
DEFAULT_FLEET_2026_2040,
DEFAULT_INTAKES_2027_2040
};
