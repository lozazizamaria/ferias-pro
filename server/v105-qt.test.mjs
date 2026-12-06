/* ==========================================================================
   v105 — QT F-39: Tenentes obrigatórios na projeção · F-5: necessidade de
   PFOs por simulação estoque-e-fluxo com retroalimentação.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Eng = require("../app/qt-planning-engine.js");

const tenOf = (rec) => (Number(rec.byRank.TEN) || 0) + (Number(rec.byRank["1T"]) || 0) + (Number(rec.byRank["2T"]) || 0);

test("carreira QOAv: 1T vai até Turma+8 (ano da promoção conta como 1T) e CP começa em Turma+9", () => {
  const tmpp = Eng.CAREER_PRESETS.qoav_default;
  const rankAt = off => Eng.computeRankForYear(2020, 2020 + off, tmpp, {}).rank;
  assert.deepEqual([0, 1, 2, 3].map(rankAt), ["2T", "2T", "2T", "2T"], "ASP/2T até Turma+3");
  assert.deepEqual([4, 5, 6, 7].map(rankAt), ["1T", "1T", "1T", "1T"]);
  assert.equal(rankAt(8), "1T", "Turma+8 é ano de promoção e AINDA conta como 1T");
  assert.equal(Eng.computeRankForYear(2020, 2028, tmpp, {}).isPromoYear, true);
  assert.equal(rankAt(9), "CP", "CP só a partir de Turma+9");

  // Entrada A-29 com 6 a 8 anos de AFA ⇒ sempre Tenente
  for (const pipeline of [6, 7, 8]) {
    const turma = 2031 - pipeline;
    assert.equal(Eng.computeRankForYear(turma, 2031, tmpp, {}).rank, "1T", `Turma = ano-${pipeline} entra como 1T`);
  }
});

test("QT F-39: o cenário-base tem Tenentes (1T) em todos os anos de 2031 a 2040", () => {
  for (const group of [true, false]) {
    const sc = Eng.createDefaultScenario("Base", { bipostoDelayYears: 0, groupTenentes: group });
    const sim = Eng.simulateScenario(sc);
    const key = group ? "TEN" : "1T";
    for (let y = 2031; y <= 2040; y++) {
      const rec = sim.f39Yearly.find(r => r.year === y);
      assert.ok(rec, `ano ${y} presente`);
      assert.ok((Number(rec.byRank[key]) || 0) > 0, `${y}: ${key} > 0 (obtido ${rec.byRank[key]})`);
    }
    // Antes do Biposto os ingressos vêm do F-5 (Capitães); a partir dele surgem Tenentes.
    assert.equal(tenOf(sim.f39Yearly.find(r => r.year === 2027)), 0, "2027 ainda sem Tenentes (pilotos de F-5)");
    assert.ok(tenOf(sim.f39Yearly.find(r => r.year === 2031)) > 0, "2031 já com Tenentes do A-29");
  }
});

test("QT F-39: a série de Tenentes nunca é filtrada, agrupada ou separada", () => {
  // Janela de anos em que os Tenentes ainda estão zerados: a série precisa ficar.
  const sc = Eng.createDefaultScenario("Base", { bipostoDelayYears: 0 });
  const sim = Eng.simulateScenario(sc);
  const early = sim.f39Yearly.filter(r => r.year <= 2029);
  assert.equal(early.every(r => tenOf(r) === 0), true, "janela realmente zerada");

  assert.ok(Eng.filterNonZeroRanks(early, true).includes("TEN"), "agrupado mantém 'Tenente'");
  const split = Eng.filterNonZeroRanks(early, false);
  assert.ok(split.includes("1T") && split.includes("2T"), "separado mantém '1º Ten' e '2º Ten'");
  assert.equal(Eng.RANK_LABELS["1T"], "1º Ten");
  assert.equal(Eng.RANK_LABELS.TEN, "Tenente");
  // Postos realmente ausentes continuam ocultos (a regra vale só para Tenentes).
  assert.equal(Eng.filterNonZeroRanks(early, false).includes("CL"), false);
  // Opt-out explícito preserva o comportamento antigo.
  assert.equal(Eng.filterNonZeroRanks(early, true, { alwaysKeepTenentes: false }).includes("TEN"), false);
});

test("QT F-39: o atraso do Biposto empurra o primeiro ano com Tenentes, mas nunca os elimina", () => {
  for (const delay of [0, 1, 2]) {
    const sim = Eng.simulateScenario(Eng.createDefaultScenario(`d${delay}`, { bipostoDelayYears: delay }));
    const firstTen = sim.f39Yearly.find(r => tenOf(r) > 0);
    assert.ok(firstTen, `atraso ${delay}: existe ano com Tenentes`);
    assert.ok(firstTen.year >= 2030 + delay - 1, `atraso ${delay}: Tenentes a partir de ${firstTen.year}`);
    const last = sim.f39Yearly[sim.f39Yearly.length - 1];
    assert.ok(tenOf(last) > 0, `atraso ${delay}: ainda há Tenentes em ${last.year}`);
  }
});

test("F-5: PFOs por estoque-e-fluxo — 2026 começa com 30 pilotos (2 Cmt, 2 Op, 26 operacionais)", () => {
  const sc = Eng.createDefaultScenario("Base", { bipostoDelayYears: 0 });
  const req = Eng.computePfoRequirement(sc, { from: 2027, to: 2035 });
  assert.equal(req.startActive, 30);
  assert.deepEqual(req.startRoles, { cmt: 2, op: 2, operational: 26 });
  assert.equal(req.years, 9);
});

test("F-5: os PFOs que entram no ano Y ficam ativos de Y a Y+4 (permanência 5 anos)", () => {
  const sc = Eng.createDefaultScenario("Pico", {
    bipostoDelayYears: 0,
    f5StandardStayYears: 5,
    f5Roster: [],                       // sem efetivo inicial: todo o QT vem de PFOs
    f5Annual: Object.fromEntries(Array.from({ length: 15 }, (_, i) => [2026 + i, { effortHours: 2400, hoursPerPilot: 100, plannedPfos: null }]))
  });
  const req = Eng.computePfoRequirement(sc, { from: 2027, to: 2035 });
  const byYear = new Map(req.byYear.map(r => [r.year, r]));

  // QT alvo 24 e estoque vazio: 24 entram em 2027 e seguram o efetivo até 2031.
  assert.equal(byYear.get(2027).qtTarget, 24);
  assert.equal(byYear.get(2027).newPfos, 24);
  for (const y of [2028, 2029, 2030, 2031]) {
    assert.equal(byYear.get(y).newPfos, 0, `${y}: turma de 2027 ainda ativa, nada a repor`);
    assert.equal(byYear.get(y).activeAfter, 24, `${y}: efetivo mantido em 24`);
  }
  // Em 2032 (2027+5) a turma sai e a reposição acontece de novo — e só então.
  assert.equal(byYear.get(2032).naturalExits, 24);
  assert.equal(byYear.get(2032).newPfos, 24);
  assert.equal(req.total, 48, "sem retroalimentação seriam 24 por ano (216); com ela são 48");
});

test("F-5: total realista no horizonte, média/ano e delta exato do atraso do Biposto", () => {
  const results = [0, 1, 2, 3].map(delay => {
    const sim = Eng.simulateScenario(Eng.createDefaultScenario(`d${delay}`, { bipostoDelayYears: delay }));
    return { delay, k: sim.kpis };
  });

  // Cenário-base (atraso 0): a faixa realista exigida é 35–60 PFOs em 9 anos.
  assert.ok(results[0].k.pfoTotal >= 35 && results[0].k.pfoTotal <= 60,
    `cenário-base: total ${results[0].k.pfoTotal} dentro de 35–60`);

  for (const { delay, k } of results) {
    assert.ok(k.pfoTotal <= 75, `atraso ${delay}: total ${k.pfoTotal} nunca perto de 132`);
    assert.ok(k.pfoPerYear >= 4 && k.pfoPerYear <= 8, `atraso ${delay}: média ${k.pfoPerYear}/ano realista`);
    assert.equal(k.pfoRequirement.years, 9);
    assert.equal(Math.round(k.pfoPerYear * 10) / 10, Math.round((k.pfoTotal / 9) * 10) / 10, "média = total / anos");
  }

  assert.equal(results[0].k.pfoDeltaFromBipostoDelay, 0, "sem atraso, delta zero");
  results.slice(1).forEach(({ delay, k }) => {
    assert.equal(k.pfoDeltaFromBipostoDelay, k.pfoTotal - results[0].k.pfoTotal, `atraso ${delay}: delta exato vs. cenário sem atraso`);
    assert.ok(k.pfoDeltaFromBipostoDelay >= 0, "atraso nunca reduz a necessidade");
  });
});

test("F-5: a necessidade não depende do que o usuário digitou em PFOs Planejados", () => {
  const auto = Eng.createDefaultScenario("Auto", { bipostoDelayYears: 0 });
  const manual = Eng.createDefaultScenario("Manual", { bipostoDelayYears: 0 });
  Object.keys(manual.f5Annual).forEach(y => { manual.f5Annual[y].plannedPfos = 2; });

  const a = Eng.simulateScenario(auto).kpis.pfoTotal;
  const m = Eng.simulateScenario(manual).kpis.pfoTotal;
  assert.equal(a, m, "a necessidade real é a mesma; o plano manual só gera déficit, não inflaciona a conta");
  assert.ok(m <= 75);

  // E os PFOs planejados manualmente também entram no efetivo ativo (retroalimentação).
  const simM = Eng.simulateScenario(manual);
  const y2028 = simM.f5Yearly.find(r => r.year === 2028);
  assert.ok(y2028.remainingBeforeNewPfos > 0, "o estoque recebe quem entrou no ano anterior");
});
