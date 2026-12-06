/* ============================================================================
   Suíte de Testes Obrigatórios — Motor Planejamento QT F-39 & F-5 (v86)
   Executar: node --test server/qt-planning-engine.test.mjs
   ============================================================================ */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const E = require("../app/qt-planning-engine.js");

test("1. Regra de Virada de Posto — Turma 2008: MJ em 2026, MJ (MJ/TC) em 2027, TC em 2028 + Presets A e B", () => {
  const tmppA = E.CAREER_PRESETS.qoav_default;
  const r2026 = E.computeRankForYear(2008, 2026, tmppA);
  const r2027 = E.computeRankForYear(2008, 2027, tmppA);
  const r2028 = E.computeRankForYear(2008, 2028, tmppA);

  assert.equal(r2026.rank, "MJ");
  assert.equal(r2027.rank, "MJ", "Ano de promoção MJ/TC deve contar no posto anterior (MJ)");
  assert.equal(r2027.stageLabel, "MJ/TC");
  assert.equal(r2027.isPromoYear, true);
  assert.equal(r2028.rank, "TC", "Ano seguinte à promoção vira TC");
  assert.equal(r2028.stageLabel, "TC_1");

  // Preset B (5+5): 1T/CP em Turma+9, CP/MJ em Turma+14, MJ/TC em Turma+19
  const tmppB = E.CAREER_PRESETS.ref_5_5;
  assert.equal(E.computeRankForYear(2018, 2027, tmppB).stageLabel, "1T/CP");
  assert.equal(E.computeRankForYear(2018, 2027, tmppB).rank, "1T");
  assert.equal(E.computeRankForYear(2018, 2028, tmppB).rank, "CP");

  // Override individual opcional
  const ov = E.computeRankForYear(2015, 2026, tmppA, { manualRankOverride: "MJ" });
  assert.equal(ov.rank, "MJ");
});

test("2. Ocultação de Postos Zerados (CL = 0 omitido) — exceto Tenentes, que nunca saem das séries (v105)", () => {
  const sc = E.createDefaultScenario("Teste Zero Ranks", { groupTenentes: false });
  const sim = E.simulateScenario(sc);
  assert.equal(sim.f39ActiveRanks.includes("CL"), false, "CL=0 deve ser omitido");
  // v105: Tenentes são obrigatórios na projeção do QT F-39 e permanecem na
  // série mesmo zerados (o opt-out explícito preserva a regra antiga).
  assert.equal(sim.f39ActiveRanks.includes("2T"), true, "2T permanece visível mesmo zerado");
  assert.equal(sim.f39ActiveRanks.includes("1T"), true, "1T permanece visível");
  assert.equal(E.filterNonZeroRanks(sim.f39Yearly, false, { alwaysKeepTenentes: false }).includes("2T"), false);
  assert.equal(sim.f39ActiveRanks.includes("CP"), true);
  assert.equal(sim.f39ActiveRanks.includes("MJ"), true);
  assert.equal(sim.f39ActiveRanks.includes("TC"), true);
});

test("3. Relação F-5 Pré-Populada (30 Pilotos: 14 1° GAVCA, 16 1°/14° GAV, 2 CMT, 2 OP, 5 PFO em 2026 -> 0 em 2027, 1 Não Orgânico)", () => {
  const sc = E.createDefaultScenario("Base F-5");
  const sim = E.simulateScenario(sc);
  const roster = sim.f5RosterResolved;

  assert.equal(roster.length, 30);
  assert.equal(roster.filter(p => p.uae === "1° GAVCA").length, 14);
  assert.equal(roster.filter(p => p.uae === "1°/14° GAV").length, 16);

  const cmts = roster.filter(p => p.isComandante).map(p => p.warName).sort();
  assert.deepEqual(cmts, ["FLORENÇA", "FREITAS"]);

  const ops = roster.filter(p => p.isOperacoes).map(p => p.warName).sort();
  assert.deepEqual(ops, ["DUARTE", "TICIANELLI"]);

  const pfos2026 = roster.filter(p => p.isPfo2026);
  assert.equal(pfos2026.length, 5);
  assert.equal(pfos2026.every(p => p.turmaAfa === 2019), true);
  assert.equal(pfos2026.filter(p => p.isPfo2027).length, 0, "Nenhum dos 5 PFOs de 2026 deve continuar como PFO em 2027");
  assert.equal(ops.some(n => pfos2026.map(p => p.warName).includes(n)), false, "Operações nunca é classificado como PFO");

  const naoOrg = roster.filter(p => p.isNaoOrganico);
  assert.equal(naoOrg.length, 1);
  assert.equal(naoOrg[0].warName, "TOSTO");
});

test("4. Regra do 5º Ano + Prorrogação no F-5 & Gargalo de Drenagem", () => {
  // Piloto no 5º ano em 2026 (THOMAS, tempoUae2026=5): sai em 2027 com prorrogação=0, fica em 2027 e sai em 2028 com prorrogação=+1
  const sc0 = E.createDefaultScenario("Sem Prorrogação");
  const thomas0 = sc0.f5Roster.find(p => p.warName === "THOMAS");
  assert.equal(E.getF5NaturalExitYear(thomas0, 5), 2027);

  const sc1 = E.createDefaultScenario("Com Prorrogação");
  const thomas1 = sc1.f5Roster.find(p => p.warName === "THOMAS");
  thomas1.prorrogacaoAnos = 1;
  assert.equal(E.getF5NaturalExitYear(thomas1, 5), 2028);

  // Gargalo: puxar 5 pilotos da Turma 2016 quando só existem 4 no 1°/14° GAV
  const scGap = E.createDefaultScenario("Gargalo 2016");
  scGap.f39Intakes = [{ id: "g1", year: 2027, origin: "F-5", turmaAfa: 2016, count: 5 }];
  const simGap = E.simulateScenario(scGap);
  assert.equal(simGap.bottlenecks.length >= 1, true);
  const b = simGap.bottlenecks.find(x => x.turmaAfa === 2016 && x.year === 2027);
  assert.ok(b);
  assert.equal(b.available, 4);
  assert.equal(b.deficit, 1);
  assert.ok(b.affectedUnits.includes("1°/14° GAV"));
});

test("5. Efeito Cascata do Atraso do Biposto (0 -> 2 anos)", () => {
  const sbCfg = { criteriaMode: "both", pilotsScope: "per_base", pilotsThreshold: 20, aircraftScope: "per_base", aircraftThreshold: 18 };
  const baseSc = E.createDefaultScenario("Base 0", { bipostoDelayYears: 0, secondBase: sbCfg });
  const delaySc = E.createDefaultScenario("Atraso 2", { bipostoDelayYears: 2, secondBase: sbCfg });

  const sim0 = E.simulateScenario(baseSc);
  const sim2 = E.simulateScenario(delaySc);

  assert.equal(sim0.effectivePfoYear, 2030);
  assert.equal(sim2.effectivePfoYear, 2032);
  assert.equal(sim0.actualFirstA29Year, 2030);
  assert.equal(sim2.actualFirstA29Year, 2032, "Entrada efetiva do A-29 deve deslocar de 2030 para 2032");

  const f5_2030_0 = sim0.f5Yearly.find(r => r.year === 2030);
  const f5_2030_2 = sim2.f5Yearly.find(r => r.year === 2030);
  assert.ok(f5_2030_2.drainedToF39 > f5_2030_0.drainedToF39, "Drenagem do F-5 em 2030 deve aumentar com o atraso do Biposto");
  assert.ok(f5_2030_2.suggestedPfos > f5_2030_0.suggestedPfos, "Necessidade de PFOs no F-5 deve atualizar automaticamente");

  assert.ok(sim2.secondBase.openingYear > sim0.secondBase.openingYear, "Abertura da 2ª Base deve postergar no cenário atrasado");
  assert.ok(sim2.secondBase.bipostoSensitivity && sim2.secondBase.bipostoSensitivity.deltaYears > 0);
});

test("6. Gatilho da 2ª Base nos 3 modos (pilots / aircraft / both) e 2 interpretações (per_base vs total)", () => {
  // Modo pilots: 20 por base = 40 totais -> 2032 (42 pilotos) vs 20 totais = 10 por base -> 2026 (15 pilotos)
  const sPerBase = E.simulateScenario(E.createDefaultScenario("Per Base", {
    secondBase: { criteriaMode: "pilots", pilotsScope: "per_base", pilotsThreshold: 20 }
  }));
  assert.equal(sPerBase.secondBase.requiredTotalPilots, 40);
  assert.equal(sPerBase.secondBase.openingYear, 2032);

  const sTotal = E.simulateScenario(E.createDefaultScenario("Total", {
    secondBase: { criteriaMode: "pilots", pilotsScope: "total", pilotsThreshold: 20 }
  }));
  assert.equal(sTotal.secondBase.requiredTotalPilots, 20);
  assert.equal(sTotal.secondBase.openingYear, 2028); // 2028 tem exatamente 20 pilotos

  // Modo aircraft: 18 por base = 36 ANV -> 2032 (36 ANV); 20 totais -> 2029 (20 ANV)
  const sAnvPerBase = E.simulateScenario(E.createDefaultScenario("ANV Per Base", {
    secondBase: { criteriaMode: "aircraft", aircraftScope: "per_base", aircraftThreshold: 18 }
  }));
  assert.equal(sAnvPerBase.secondBase.openingYear, 2032);

  const sAnvTotal = E.simulateScenario(E.createDefaultScenario("ANV Total", {
    secondBase: { criteriaMode: "aircraft", aircraftScope: "total", aircraftThreshold: 20 }
  }));
  assert.equal(sAnvTotal.secondBase.openingYear, 2029);

  // Modo both: 20 pilotos por base (40) E 20 ANV por base (40) -> 2033 (49 pilotos e 40 ANV)
  const sBoth = E.simulateScenario(E.createDefaultScenario("Both", {
    secondBase: { criteriaMode: "both", pilotsScope: "per_base", pilotsThreshold: 20, aircraftScope: "per_base", aircraftThreshold: 20 }
  }));
  assert.equal(sBoth.secondBase.openingYear, 2033);
});

test("7. Segurança de Acesso — Exclusivo Modo Profissional + Super Admin", () => {
  assert.equal(E.canAccessQtModule(null, "professional"), false);
  assert.equal(E.canAccessQtModule({ email: "comum@example.com", isAdmin: false, isSuperAdmin: false }, "professional"), false);
  assert.equal(E.canAccessQtModule({ email: "delegado@example.com", isAdmin: true, isSuperAdmin: false }, "professional"), false);
  assert.equal(E.canAccessQtModule({ email: "adelphi86@gmail.com", isAdmin: true, isSuperAdmin: true }, "personal"), false);
  assert.equal(E.canAccessQtModule({ email: "adelphi86@gmail.com", isAdmin: true, isSuperAdmin: true }, "professional"), true);
});

test("8. Padrão de Referência (52 ANV, 130h/anv, 90h/pil, Biposto 2030, 5-8a, 5%, 1TC:2MJ:8CP:7TEN, 2ª Base 18×2 & 22 ANV)", () => {
  const sc = E.createStandardReferenceScenario();
  assert.equal(sc.basePfoYear, 2030);
  assert.equal(sc.minHoursPerPilot, 90);
  assert.equal(sc.attritionPct, 5);
  assert.equal(sc.f39StandardStayYears, 5);
  assert.equal(sc.f39MaxStayYears, 8);
  assert.equal(sc.f5StandardStayYears, 5);
  assert.equal(sc.f5MaxStayYears, 8);
  assert.equal(sc.noSkipTurmas, true);
  assert.equal(sc.enforceLeadership, true);
  assert.equal(sc.fleetByYear[2040].mono + sc.fleetByYear[2040].bi, 52);
  assert.equal(sc.fleetByYear[2040].hoursPerAnv, 130);
  assert.equal(sc.secondBase.criteriaMode, "both");
  assert.equal(sc.secondBase.pilotsScope, "per_base");
  assert.equal(sc.secondBase.pilotsThreshold, 18);
  assert.equal(sc.secondBase.aircraftScope, "total");
  assert.equal(sc.secondBase.aircraftThreshold, 22);
  assert.deepEqual(
    { TC: sc.pyramidRatios.TC, MJ: sc.pyramidRatios.MJ, CP: sc.pyramidRatios.CP, TEN: sc.pyramidRatios.TEN },
    { TC: 1, MJ: 2, CP: 8, TEN: 7 }
  );

  const sim = E.simulateScenario(sc);
  assert.equal(sim.skippedTurmas.length, 0, "Padrão de referência não deve pular nenhuma Turma AFA");
  assert.ok(sim.secondBase.openingYear, "2ª Base deve abrir no horizonte");
  assert.equal(sim.secondBase.requiredTotalPilots, 36);
  assert.equal(sim.secondBase.requiredTotalAircraft, 22);
  assert.ok(sim.secondBase.whyExplanation && sim.secondBase.whyExplanation.headline.includes(String(sim.secondBase.openingYear)));
});

test("9. Continuidade de Liderança (1 TC CMT + ≥1 MJ OP / ideal 2 MJ por base em todos os anos)", () => {
  const sc = E.createStandardReferenceScenario();
  const sim = E.simulateScenario(sc);
  const openYr = sim.secondBase.openingYear;

  for (const r of sim.f39Yearly) {
    assert.ok(r.leadership, `Liderança deve existir em ${r.year}`);
    if (openYr && r.year >= openYr) {
      assert.equal(r.leadership.bases, 2, `Em ${r.year} devem constar 2 bases`);
      assert.ok(r.leadership.tc >= 2, `Em ${r.year} (2 bases) deve haver >= 2 TC (1 CMT por base)`);
      assert.ok(r.leadership.mj >= 4, `Em ${r.year} (2 bases) deve haver >= 4 MJ (1 OP + 1 MJ adicional por base)`);
    } else {
      assert.ok(r.leadership.tc >= 1, `Em ${r.year} (1 base) deve haver >= 1 TC (Comandante)`);
      assert.ok(r.leadership.mj >= 2, `Em ${r.year} (1 base) deve haver >= 2 MJ (OP + MJ)`);
    }
  }
});

test("10. Motor Determinístico de Análise IA cobre todas as abas e gráficos", () => {
  const sim = E.simulateScenario(E.createStandardReferenceScenario());
  const targets = ["premises", "f5", "f39", "dashboard", "base2", "chart1", "chart2", "chart3", "chart4", "chart_seniority", "matrix5a", "matrix5b", "table6"];
  for (const id of targets) {
    const out = E.buildDeterministicAiAnalysis(sim, id, sim.years);
    assert.equal(out.targetId, id);
    assert.ok(out.title && out.title.length > 5);
    assert.ok(out.summary && out.summary.length > 10);
    assert.ok(Array.isArray(out.bullets) && out.bullets.length >= 1);
  }
});

test("11. Ciclo de Vida Contínuo F-5 — PFO de um ano vira Operacional no ano seguinte e permanece até a saída", () => {
  const sim = E.simulateScenario(E.createStandardReferenceScenario());
  for (const r of sim.f5Yearly) {
    assert.ok(r.activeCount >= r.qtTarget, `Ano ${r.year}: efetivo ativo F-5 (${r.activeCount}) não deve cair a zero nem ficar abaixo do QT alvo (${r.qtTarget})`);
    if (r.year >= 2029) {
      assert.ok(r.byRole.operational > 0, `Ano ${r.year}: PFOs de anos anteriores devem atuar como Operacionais (atual: ${r.byRole.operational})`);
      assert.ok(r.suggestedPfos < r.qtTarget, `Ano ${r.year}: PFOs sugeridos (${r.suggestedPfos}) nunca devem exigir repor 100% do QT alvo (${r.qtTarget}) todo ano`);
    }
  }
});

/* ---------- v97: Tenentes (1T) no QT do F-39 após o Biposto ---------- */
function firstYearWith1T(sim) {
  const row = sim.f39Yearly.find(r => (r.byRank["1T"] || 0) > 0);
  return row ? row.year : null;
}

test("v97-1. Posto por TMPP: Turma 2023 em 2031 = 1T (ano 1T/CP conta como 1T) e CP em 2032", () => {
  const tmpp = E.CAREER_PRESETS.qoav_default;
  const r = E.computeRankForYear(2023, 2031, tmpp);
  assert.equal(r.rank, "1T");
  assert.equal(r.stageLabel, "1T/CP");
  assert.equal(E.computeRankForYear(2023, 2032, tmpp).rank, "CP");
  assert.equal(E.mapDisplayRank("1T", true), "TEN");
  assert.equal(E.mapDisplayRank("1T", false), "1T");
});

test("v97-2. Cenário base (Atraso 0): 1T > 0 no F-39 a partir da entrada A-29 e em todos os anos de 2031 em diante", () => {
  const sim = E.simulateScenario(E.createDefaultScenario("Base", { groupTenentes: false }));
  const first = firstYearWith1T(sim);
  assert.ok(first !== null && first <= 2031, `1T deveria surgir até 2031 (surgiu em ${first})`);
  for (const row of sim.f39Yearly.filter(r => r.year >= 2031)) {
    assert.ok(row.byRank["1T"] > 0, `Ano ${row.year}: 1T deveria ser > 0`);
  }
  assert.ok(sim.f39ActiveRanks.includes("1T"), "1T deve constar dos postos ativos");
  // Agrupado: TEN recebe os 1T
  const simG = E.simulateScenario(E.createDefaultScenario("Base G", { groupTenentes: true }));
  const row2033 = simG.f39Yearly.find(r => r.year === 2033);
  assert.ok(row2033.byRank.TEN > 0, "TEN agrupado deve somar os 1T");
});

test("v97-3. Atraso Biposto +2: o aparecimento de 1T desloca 2 anos e não há turma pulada", () => {
  const base = E.simulateScenario(E.createDefaultScenario("A0", { groupTenentes: false, bipostoDelayYears: 0 }));
  const late = E.simulateScenario(E.createDefaultScenario("A2", { groupTenentes: false, bipostoDelayYears: 2 }));
  const f0 = firstYearWith1T(base);
  const f2 = firstYearWith1T(late);
  assert.ok(f0 && f2, "1T deve surgir nos dois cenários");
  assert.equal(f2 - f0, 2, `Deslocamento esperado de 2 anos (${f0} → ${f2})`);
  assert.deepEqual(base.skippedTurmas, [], "Plano padrão não pode pular turma AFA");
});

test("v97-4. Sugestão Automática: turmas A-29 avançam pelo pipeline, sem pular turma, e geram 1T", () => {
  for (const delay of [0, 2]) {
    const sc = E.createDefaultScenario("Sug", { groupTenentes: false, bipostoDelayYears: delay });
    sc.f39Intakes = E.generateSuggestedIntakes(sc);
    const a29 = sc.f39Intakes.filter(b => b.origin === "A-29");
    assert.ok(a29.length > 0, "Deve haver ingressos A-29");
    assert.ok(a29.every(b => b.year >= 2030 + delay), "Nenhum A-29 antes do Biposto efetivo");
    // A partir do 3º ano pós-Biposto a turma mais nova é exatamente Ano − pipeline
    const pipe = E.getA29PipelineYears(sc);
    const late = a29.filter(b => b.year >= 2030 + delay + 2);
    late.forEach(b => assert.ok(b.year - b.turmaAfa >= pipe, `Turma ${b.turmaAfa} nova demais para ${b.year}`));
    const newestByYear = {};
    a29.forEach(b => { newestByYear[b.year] = Math.max(newestByYear[b.year] || 0, b.turmaAfa); });
    Object.entries(newestByYear).filter(([y]) => Number(y) >= 2030 + delay + 2)
      .forEach(([y, t]) => assert.equal(Number(y) - t, pipe, `Ano ${y}: turma mais nova deveria ser ${Number(y) - pipe}`));
    const turmas = [...new Set(sc.f39Intakes.map(b => b.turmaAfa))].sort((a, b) => a - b);
    for (let i = 1; i < turmas.length; i++) {
      assert.equal(turmas[i] - turmas[i - 1], 1, `Turma pulada entre ${turmas[i - 1]} e ${turmas[i]}`);
    }
    const sim = E.simulateScenario(sc);
    assert.ok(sim.f39Yearly.some(r => r.year >= 2031 + delay && r.byRank["1T"] > 0), `Atraso ${delay}: 1T deve aparecer`);
  }
});

test("v97-5. Pipeline A-29 configurável: valores inválidos voltam ao padrão", () => {
  assert.equal(E.getA29PipelineYears({}), E.DEFAULT_A29_PIPELINE_YEARS);
  assert.equal(E.getA29PipelineYears({ a29PipelineYears: 99 }), E.DEFAULT_A29_PIPELINE_YEARS);
  assert.equal(E.getA29PipelineYears({ a29PipelineYears: 6 }), 6);
  assert.equal(E.getIdealA29Turma(2031, { a29PipelineYears: 7 }), 2024);
});
