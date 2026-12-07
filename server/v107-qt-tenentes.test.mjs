/* ==========================================================================
   My Plan — Prova real do escalonamento de Tenentes (1T) no QT do F-39
   --------------------------------------------------------------------------
   Imprime e valida, para 2026–2036, a tupla
   (Ano, Turmas Entrando, 1T, CP, MJ, TC, Total) nas DUAS regras de promoção:
     · Preset A — qoav_default  → 1T/CP em Turma + 8  (planilha FAB)
     · Preset B — ref_5_5       → 1T/CP em Turma + 9  (apresentação F-39)
   Exige 1T > 0 de 2031 a 2036 em ambas, e cobre o diagnóstico do cenário
   salvo obsoleto (armadilha do "+1 turma por ano").
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Eng = require("../app/qt-planning-engine.js");


const FROM = 2026;
const TO = 2036;
const REQUIRE_FROM = 2031;
const REQUIRE_TO = 2036;

const PRESETS = [
  { id: "qoav_default", label: "Preset A — QOAv padrão (1T/CP = T+8, planilha FAB)" },
  { id: "ref_5_5", label: "Preset B — Referência 5+5 (1T/CP = T+9, apresentação F-39)" }
];

function scenarioFor(presetId) {
  const sc = Eng.createStandardReferenceScenario(`Prova ${presetId}`, { id: `scn_${presetId}` });
  sc.tmppPreset = presetId;
  sc.tmpp = { ...Eng.CAREER_PRESETS[presetId] };
  /* Reaplica o escalonamento com a progressão corrigida, como faz o módulo. */
  Eng.upgradeScenarioSchedule(sc);
  return sc;
}

function printTuple(label, audit) {
  const head = "  Ano | Turmas Entrando              |  1T |  CP |  MJ |  TC | Total";
  console.log(`\n${label}`);
  console.log(head);
  console.log(`  ${"-".repeat(head.length - 2)}`);
  audit.rows.forEach(r => {
    console.log(
      `  ${r.year} | ${String(r.turmasLabel || "—").padEnd(28).slice(0, 28)}`
      + ` | ${String(r["1T"]).padStart(3)} | ${String(r.CP).padStart(3)}`
      + ` | ${String(r.MJ).padStart(3)} | ${String(r.TC).padStart(3)}`
      + ` | ${String(r.total).padStart(5)}`
    );
  });
}

/* ==========================================================================
   1. REGRA DE POSTO: ano − turma entre 4 e 8 (ou 9 no 5+5) devolve 1T
   ========================================================================== */
test("Regra de posto: ano − turma devolve 1T na faixa correta em cada preset", () => {
  const a = Eng.getCareerMilestones(Eng.CAREER_PRESETS.qoav_default);
  assert.equal(a.promo2t1t, 3, "Preset A: 2T/1T deveria ocorrer em T+3");
  assert.equal(a.promo1tcp, 8, "Preset A: 1T/CP deveria ocorrer em T+8");
  for (let off = 4; off <= 8; off++) {
    const r = Eng.computeRankForYear(2000, 2000 + off, Eng.CAREER_PRESETS.qoav_default, null);
    assert.equal(r.rank, "1T", `Preset A: offset ${off} deveria ser 1T, obtido ${r.rank}`);
  }
  assert.equal(
    Eng.computeRankForYear(2000, 2009, Eng.CAREER_PRESETS.qoav_default, null).rank, "CP",
    "Preset A: offset 9 deveria ser CP"
  );

  const b = Eng.getCareerMilestones(Eng.CAREER_PRESETS.ref_5_5);
  assert.equal(b.promo1tcp, 9, "Preset B: 1T/CP deveria ocorrer em T+9");
  for (let off = 4; off <= 9; off++) {
    const r = Eng.computeRankForYear(2000, 2000 + off, Eng.CAREER_PRESETS.ref_5_5, null);
    assert.equal(r.rank, "1T", `Preset B: offset ${off} deveria ser 1T, obtido ${r.rank}`);
  }
});

test("Virada de ano: 1T/CP conta como 1T no ano da promoção e CP no seguinte", () => {
  const tmpp = Eng.CAREER_PRESETS.qoav_default;
  const promo = Eng.computeRankForYear(2020, 2028, tmpp, null); // offset 8
  assert.equal(promo.rank, "1T", "no ano da promoção o oficial deve contar como 1T");
  assert.equal(promo.isPromoYear, true, "o ano de promoção deve estar marcado");
  assert.equal(promo.stageLabel, "1T/CP", "rótulo do estágio deveria ser 1T/CP");
  assert.equal(promo.nextRank, "CP", "o posto seguinte deveria ser CP");
  const next = Eng.computeRankForYear(2020, 2029, tmpp, null); // offset 9
  assert.equal(next.rank, "CP", "no ano seguinte o oficial deve contar como CP");
});

/* ==========================================================================
   2. CHAVE ÚNICA DA SÉRIE: gráfico (agrupado e separado) e tabelas
   ========================================================================== */
test("Chave única da série: 1T não vira TEN nem Tenente ao ser lida", () => {
  assert.equal(Eng.mapDisplayRank("1T", false), "1T", "modo separado deveria manter a chave 1T");
  assert.equal(Eng.mapDisplayRank("1T", true), "TEN", "modo agrupado deveria mapear 1T para TEN");
  assert.equal(Eng.mapDisplayRank("2T", true), "TEN", "modo agrupado deveria mapear 2T para TEN");
  assert.ok(Eng.RANK_ORDER_SEPARATED.includes("1T"), "ordem separada sem a chave 1T");
  assert.ok(Eng.RANK_ORDER_GROUPED.includes("TEN"), "ordem agrupada sem a chave TEN");
  assert.equal(Eng.RANK_LABELS["1T"], "1º Ten", "rótulo de 1T divergente");

  /* Os postos de Tenente nunca são ocultados pela regra de postos zerados. */
  const zeroed = [{ byRank: { "2T": 0, "1T": 0, CP: 5, MJ: 3, TC: 1, CL: 0 } }];
  assert.ok(Eng.filterNonZeroRanks(zeroed, false).includes("1T"),
    "1T foi ocultado pela regra de postos zerados");
  assert.ok(Eng.filterNonZeroRanks(zeroed, true).includes("TEN"),
    "TEN foi ocultado pela regra de postos zerados");

  /* A mesma chave alimenta o gráfico e as tabelas: byRank do registro anual. */
  const sim = Eng.simulateScenario({ ...scenarioFor("qoav_default"), groupTenentes: false });
  sim.f39Yearly.forEach(r => {
    assert.ok(Object.prototype.hasOwnProperty.call(r.byRank, "1T"),
      `byRank de ${r.year} não expõe a chave 1T`);
  });
  const grouped = Eng.simulateScenario({ ...scenarioFor("qoav_default"), groupTenentes: true });
  grouped.f39Yearly.forEach(r => {
    assert.ok(Object.prototype.hasOwnProperty.call(r.byRank, "TEN"),
      `byRank agrupado de ${r.year} não expõe a chave TEN`);
  });
  /* O total de Tenentes é o mesmo nas duas leituras. */
  sim.f39Yearly.forEach((r, i) => {
    assert.equal(
      Eng.countTenentesInRecord(r),
      Eng.countTenentesInRecord(grouped.f39Yearly[i]),
      `divergência de Tenentes entre modo separado e agrupado em ${r.year}`
    );
  });
});

/* ==========================================================================
   3. PROVA REAL: tupla por ano e 1T > 0 de 2031 a 2036 nos dois presets
   ========================================================================== */
PRESETS.forEach(preset => {
  const sc = scenarioFor(preset.id);
  const audit = Eng.auditTenenteSchedule(sc, { fromYear: FROM, toYear: TO });
  printTuple(preset.label, audit);

  test(`${preset.label}: 1T > 0 em todos os anos de ${REQUIRE_FROM} a ${REQUIRE_TO}`, () => {
    for (let y = REQUIRE_FROM; y <= REQUIRE_TO; y++) {
      const row = audit.rows.find(r => r.year === y);
      assert.ok(row, `ano ${y} ausente na auditoria`);
      assert.ok(row["1T"] > 0, `${y}: esperado 1T > 0, obtido ${row["1T"]}`);
    }
  });

  test(`${preset.label}: tupla anual completa e coerente de ${FROM} a ${TO}`, () => {
    assert.equal(audit.rows.length, TO - FROM + 1, "quantidade de anos auditados divergente");
    audit.rows.forEach(r => {
      const soma = r["2T"] + r["1T"] + r.CP + r.MJ + r.TC + r.CL;
      assert.equal(soma, r.total,
        `${r.year}: soma dos postos (${soma}) difere do total (${r.total})`);
      assert.ok(r.total > 0, `${r.year}: efetivo total nulo`);
    });
  });

  test(`${preset.label}: transição absorve 2+ turmas/ano entre 2030 e 2032`, () => {
    /* Sem absorver mais de uma turma por ano, ano − turma fica travado em 11
       e nenhum Tenente chega ao QT. */
    const window = audit.rows.filter(r => r.year >= 2030 && r.year <= 2032);
    const maxTurmas = Math.max(...window.map(r => r.intakeTurmas.length));
    assert.ok(maxTurmas >= 2,
      `esperado ao menos um ano de 2030–2032 absorvendo 2+ turmas, máximo obtido ${maxTurmas}`);
    /* Ao fim da transição, a defasagem do ingresso mais novo cai à idade-alvo. */
    const last = audit.rows.filter(r => r.year >= 2032 && r.youngestOffset !== null).pop();
    assert.ok(last, "nenhum ingresso após 2032 para medir a defasagem");
    assert.ok(last.youngestOffset <= audit.a29PipelineYears + 1,
      `defasagem (ano − turma) de ${last.youngestOffset} em ${last.year} acima da idade-alvo `
      + `de ${audit.a29PipelineYears} anos do pipeline A-29`);
  });

  test(`${preset.label}: cenário não é sinalizado como obsoleto`, () => {
    const diag = Eng.diagnoseScenarioSchedule(sc);
    assert.equal(diag.needsUpgrade, false,
      `cenário corrigido foi sinalizado como obsoleto: ${diag.reason}`);
    assert.ok(diag.firstTenenteYear && diag.firstTenenteYear <= 2031,
      `primeiro ano com Tenentes (${diag.firstTenenteYear}) deveria ser até 2031`);
  });
});

/* ==========================================================================
   4. CENÁRIO SALVO OBSOLETO: detecção, banner e correção
   ========================================================================== */
test("Cenário salvo com +1 turma/ano é detectado como obsoleto (0 Tenentes)", () => {
  const legacy = Eng.createDefaultScenario("Cenário salvo antigo");
  legacy.bipostoDelayYears = 0;
  legacy.f39Intakes = [];
  let turma = 2016;
  for (let y = 2027; y <= 2040; y++) {
    legacy.f39Intakes.push({
      id: `legacy_${y}`, year: y, origin: y < 2030 ? "F-5" : "A-29",
      turmaAfa: turma, count: 3, allowPreBiposto: false
    });
    turma += 1; // armadilha: apenas +1 turma por ano
  }

  const audit = Eng.auditTenenteSchedule(legacy, { fromYear: FROM, toYear: TO });
  printTuple("Cenário salvo obsoleto (+1 turma/ano) — ANTES da correção", audit);

  const diag = Eng.diagnoseScenarioSchedule(legacy);
  assert.equal(diag.needsUpgrade, true, "cenário obsoleto não foi detectado");
  assert.equal(diag.tenenteYearsCount, 0, "cenário obsoleto não deveria ter nenhum Tenente");
  assert.ok(diag.frozenOffsetRun >= 3,
    `defasagem travada por apenas ${diag.frozenOffsetRun} anos — assinatura da armadilha não detectada`);
  assert.ok(diag.reason.includes("1 turma AFA por ano"), "o motivo não descreve a armadilha");
  audit.rows.forEach(r => {
    assert.equal(r["1T"] + r["2T"], 0, `${r.year}: cenário obsoleto não deveria ter Tenentes`);
  });
});

test("Sem Tenentes com atraso de Biposto declarado NÃO é tratado como obsoleto", () => {
  const delayed = Eng.createDefaultScenario("Com atraso declarado");
  delayed.bipostoDelayYears = 4;
  delayed.f39Intakes = [];
  let turma = 2016;
  for (let y = 2027; y <= 2040; y++) {
    delayed.f39Intakes.push({ id: `d_${y}`, year: y, origin: "F-5", turmaAfa: turma, count: 2, allowPreBiposto: false });
    turma += 1;
  }
  const diag = Eng.diagnoseScenarioSchedule(delayed);
  assert.equal(diag.needsUpgrade, false,
    "cenário com atraso de Biposto deliberado não deve pedir atualização");
  assert.equal(diag.bipostoDelayYears, 4, "atraso de Biposto não refletido no diagnóstico");
});

test("Botão de atualização corrige o cenário salvo e traz 1T > 0 de 2031 a 2036", () => {
  const legacy = Eng.createDefaultScenario("Cenário salvo antigo");
  legacy.bipostoDelayYears = 0;
  legacy.f39Intakes = [];
  let turma = 2016;
  for (let y = 2027; y <= 2040; y++) {
    legacy.f39Intakes.push({ id: `l_${y}`, year: y, origin: y < 2030 ? "F-5" : "A-29", turmaAfa: turma, count: 3, allowPreBiposto: false });
    turma += 1;
  }
  /* Frota, parâmetros e metas devem sobreviver à correção. */
  const fleetBefore = JSON.stringify(legacy.fleetByYear);
  const pyramidBefore = JSON.stringify(legacy.pyramidRatios);
  const rosterBefore = legacy.f5Roster.length;

  const out = Eng.upgradeScenarioSchedule(legacy);
  const audit = Eng.auditTenenteSchedule(legacy, { fromYear: FROM, toYear: TO });
  printTuple("Cenário salvo obsoleto — DEPOIS do Escalonamento Corrigido", audit);

  assert.equal(out.stillNeedsUpgrade, false, "o cenário continua obsoleto após a correção");
  for (let y = REQUIRE_FROM; y <= REQUIRE_TO; y++) {
    const row = audit.rows.find(r => r.year === y);
    assert.ok(row["1T"] > 0, `${y}: após a correção esperado 1T > 0, obtido ${row["1T"]}`);
  }
  assert.equal(JSON.stringify(legacy.fleetByYear), fleetBefore, "a frota foi alterada pela correção");
  assert.equal(JSON.stringify(legacy.pyramidRatios), pyramidBefore, "as metas hierárquicas foram alteradas");
  assert.equal(legacy.f5Roster.length, rosterBefore, "o efetivo inicial do F-5 foi alterado");
});

/* ==========================================================================
   5. FILTRO DE SÉRIES DOS GRÁFICOS (Entrega 2)
   ========================================================================== */
test("Filtro de séries: alternância, Todos/Nenhum e persistência no cenário", () => {
  const sc = Eng.createDefaultScenario("Filtro");
  assert.equal(Eng.isChartSeriesVisible(sc, "chart3", "qtTarget"), true,
    "série deveria começar visível");

  Eng.toggleChartSeries(sc, "chart3", "qtTarget");
  assert.equal(Eng.isChartSeriesVisible(sc, "chart3", "qtTarget"), false, "série não foi ocultada");
  assert.deepEqual(sc.chartSeriesHidden.chart3, ["qtTarget"],
    "o estado não foi persistido junto com o cenário");

  Eng.toggleChartSeries(sc, "chart3", "qtTarget");
  assert.equal(Eng.isChartSeriesVisible(sc, "chart3", "qtTarget"), true, "série não voltou a aparecer");

  const defs = [{ key: "a" }, { key: "b" }, { key: "c" }];
  Eng.setHiddenChartSeries(sc, "chart3", defs.map(d => d.key));
  assert.equal(Eng.filterVisibleSeries(sc, "chart3", defs).length, 0, "\"Nenhum\" não ocultou tudo");
  Eng.setHiddenChartSeries(sc, "chart3", []);
  assert.equal(Eng.filterVisibleSeries(sc, "chart3", defs).length, 3, "\"Todos\" não reexibiu tudo");

  /* O filtro de um gráfico não contamina os demais. */
  Eng.toggleChartSeries(sc, "chart1", "rank:CP");
  assert.equal(Eng.isChartSeriesVisible(sc, "chart3", "rank:CP"), true,
    "o filtro do Gráfico 1 afetou o Gráfico 3");

  /* Sobrevive à serialização do cenário (salvo no SQLite). */
  const round = JSON.parse(JSON.stringify(sc));
  assert.equal(Eng.isChartSeriesVisible(round, "chart1", "rank:CP"), false,
    "o estado do filtro não sobreviveu à serialização");
});

/* ==========================================================================
   6. BLINDAGEM DE ACESSO (Super Admin + Modo Profissional)
   ========================================================================== */
test("Blindagem: QT F-39 só para Super Admin no Modo Profissional", () => {
  assert.equal(Eng.canAccessQtModule({ isSuperAdmin: true }, "professional"), true,
    "Super Admin no Modo Profissional deveria ter acesso");
  assert.equal(Eng.canAccessQtModule({ isSuperAdmin: true }, "personal"), false,
    "o módulo não deve aparecer no Modo Pessoal");
  assert.equal(Eng.canAccessQtModule({ isSuperAdmin: false }, "professional"), false,
    "usuário comum não deve ter acesso");
  assert.equal(Eng.canAccessQtModule({ isSuperAdmin: "true" }, "professional"), false,
    "a verificação deve ser estrita (=== true)");
  assert.equal(Eng.canAccessQtModule(null, "professional"), false,
    "visitante não autenticado não deve ter acesso");
});
