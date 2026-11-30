/* =====================================================================
   Suíte de Simulações — Travel Consolidation Engine (v84)
   Executar: node --test server/travel-engine.test.mjs   (ou npm test)
   ===================================================================== */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const E = require("../app/travel-engine.js");

// Tabela de referência simples: Diária R$ 100/dia, GratRep bruta R$ 50/dia, IR 0%
const resolver = () => ({ diariaDaily: 100, gratDailyBruta: 50, irPct: 0 });

let seq = 0;
function card({ name, type = "Tipo A", start, end, loc = "Cidade X", people = ["Pessoa 1"], mode = "diaria", travels = true }) {
  seq++;
  return {
    id: `c${seq}`,
    name,
    type,
    start,
    end,
    location: loc,
    travelFinanceMode: mode,
    assigneesList: people.map(n => ({ name: n, travels, travelMode: mode }))
  };
}

// Cálculo legado (por cartão isolado) — usado apenas para provar a duplicação antiga
function legacyDiarias(cards) {
  return cards.reduce((s, c) => {
    const n = E.expandDays(c.start, c.end).length;
    return s + (n === 1 ? 0.5 : (n - 1) + 0.5);
  }, 0);
}

function controlTotals(rep) {
  // Visão "Controle": soma linha a linha das viagens consolidadas
  let total = 0, diaria = 0, grat = 0, qty = 0, paid = 0;
  rep.people.forEach(p => p.trips.forEach(t => {
    total += t.finance.total;
    diaria += t.finance.diariaValue;
    grat += t.finance.gratLiquida;
    qty += t.finance.diariasQty;
    paid += t.finance.paidDays;
  }));
  return { total: E.round2(total), diaria: E.round2(diaria), grat: E.round2(grat), qty: Math.round(qty * 10) / 10, paid };
}

test("Simulação A — Interseção parcial no mesmo local (10–20/05 + 15–25/05)", () => {
  const cards = [
    card({ name: "Cartão 1", type: "Tipo A", start: "2026-05-10", end: "2026-05-20" }),
    card({ name: "Cartão 2", type: "Tipo B", start: "2026-05-15", end: "2026-05-25" })
  ];
  const rep = E.consolidate(cards, { financeResolver: resolver });
  const p = rep.people[0];
  assert.equal(p.trips.length, 1);
  const t = p.trips[0];
  assert.equal(t.start, "2026-05-10");
  assert.equal(t.end, "2026-05-25");
  assert.equal(t.days, 16);
  assert.equal(t.rawDays, 22);
  assert.equal(t.overlapDays, 6);
  assert.equal(t.title, "Cartão 1 + Cartão 2");
  assert.deepEqual(t.types, ["Tipo A", "Tipo B"]);
  assert.equal(t.mergedCount, 2);
  // Diárias sobre 16 dias reais: 15 cheias + meia no último dia real (25/05)
  assert.equal(legacyDiarias(cards), 21);
  assert.equal(t.finance.diariasQty, 15.5);
  assert.equal(t.finance.diariaValue, 1550);
  assert.equal(t.finance.paidDays, 16);
  assert.equal(rep.totals.totalDays, 16);
  assert.equal(rep.totals.totalTrips, 1);

  // Mesma simulação em GratRep: 16 cotas diárias (nunca 22)
  const gCards = cards.map(c => ({ ...c, travelFinanceMode: "grat_rep", assigneesList: c.assigneesList.map(a => ({ ...a, travelMode: "grat_rep" })) }));
  const g = E.consolidate(gCards, { financeResolver: resolver });
  assert.equal(g.people[0].trips[0].finance.gratDays, 16);
  assert.equal(g.people[0].trips[0].finance.gratLiquida, 800);
});

test("Simulação B — Mesma data, mesmo local, mesmo nome, tipos diferentes", () => {
  const cards = [
    card({ name: "Missão Alfa", type: "Tipo A", start: "2026-06-01", end: "2026-06-10" }),
    card({ name: "Missão Alfa", type: "Tipo B", start: "2026-06-01", end: "2026-06-10" })
  ];
  const rep = E.consolidate(cards, { financeResolver: resolver });
  const t = rep.people[0].trips[0];
  assert.equal(rep.people[0].trips.length, 1);
  assert.equal(t.days, 10);
  assert.equal(t.title, "Missão Alfa");
  assert.deepEqual(t.types, ["Tipo A", "Tipo B"]);
  assert.equal(t.finance.diariasQty, 9.5);
  assert.equal(t.finance.diariaValue, 950);
  assert.equal(legacyDiarias(cards), 19);
});

test("Simulação C — 3 atividades encadeadas em cascata", () => {
  const cards = [
    card({ name: "Etapa 1", start: "2026-07-01", end: "2026-07-05", loc: "Cidade Y" }),
    card({ name: "Etapa 2", start: "2026-07-04", end: "2026-07-08", loc: "Cidade Y" }),
    card({ name: "Etapa 3", start: "2026-07-08", end: "2026-07-12", loc: "Cidade Y" })
  ];
  const rep = E.consolidate(cards, { financeResolver: resolver });
  assert.equal(rep.people[0].trips.length, 1);
  const t = rep.people[0].trips[0];
  assert.equal(t.start, "2026-07-01");
  assert.equal(t.end, "2026-07-12");
  assert.equal(t.days, 12);
  assert.equal(t.title, "Etapa 1 + Etapa 2 + Etapa 3");
  assert.equal(t.finance.diariasQty, 11.5);
});

test("Simulação D — Conflito de localidades diferentes na mesma data", () => {
  const cards = [
    card({ name: "Missão X", start: "2026-08-10", end: "2026-08-15", loc: "Cidade X" }),
    card({ name: "Missão Y", start: "2026-08-12", end: "2026-08-18", loc: "Cidade Y" })
  ];
  const rep = E.consolidate(cards, { financeResolver: resolver });
  const p = rep.people[0];
  assert.equal(p.conflicts.length, 1, "alerta de conflito de localidade");
  assert.equal(p.conflicts[0].overlapDays, 4);
  assert.equal(p.uniqueDays, 9, "teto por calendário: 10 a 18/08");
  assert.equal(rep.totals.totalDays, 9);
  assert.equal(p.trips.length, 2);
  const ctrl = controlTotals(rep);
  assert.equal(ctrl.paid, 9, "nenhum dia pago em dobro");
  assert.equal(ctrl.qty, 8.5, "8 cheias + meia no último dia real (18/08)");
  assert.equal(ctrl.diaria, 850);
  assert.equal(legacyDiarias(cards), 12);
});

test("Simulação E — 3 de 5 pessoas viajam + consistência cruzada Viagens × Controle × Dashboard", () => {
  const team = ["Ana", "Bruno", "Carla", "Diego", "Eva"];
  const cards = [
    card({ name: "Op Norte", start: "2026-09-01", end: "2026-09-05", loc: "Manaus", people: ["Ana", "Bruno"] }),
    card({ name: "Op Norte Apoio", type: "Tipo B", start: "2026-09-03", end: "2026-09-08", loc: "Manaus", people: ["Ana"] }),
    card({ name: "Feira Sul", start: "2026-10-10", end: "2026-10-12", loc: "Porto Alegre", people: ["Carla"], mode: "grat_rep" }),
    card({ name: "Reunião Sede", start: "2026-10-01", end: "2026-10-01", loc: "Brasília", people: ["Diego"], travels: false })
  ];
  const rep = E.consolidate(cards, { financeResolver: resolver, team });
  assert.equal(rep.totals.teamCount, 5);
  assert.equal(rep.totals.travelersCount, 3);
  assert.equal(rep.totals.nonTravelersCount, 2);
  assert.deepEqual(rep.nonTravelers.map(m => m.name).sort(), ["Diego", "Eva"]);

  // Viagens (KPIs) × Controle (linhas) × Dashboard (pessoas) devem bater na última casa decimal
  const ctrl = controlTotals(rep);
  const dashDays = rep.people.reduce((s, p) => s + p.uniqueDays, 0);
  const dashTrips = rep.people.reduce((s, p) => s + p.tripCount, 0);
  const dashFin = E.round2(rep.people.reduce((s, p) => s + p.finance.total, 0));
  assert.equal(rep.totals.totalDays, dashDays);
  assert.equal(rep.totals.totalTrips, dashTrips);
  assert.equal(rep.totals.finance.total, ctrl.total);
  assert.equal(rep.totals.finance.total, dashFin);
  assert.equal(rep.totals.totalDays, 8 + 5 + 3); // Ana 01–08 (8d), Bruno 01–05 (5d), Carla 10–12 (3d)
  assert.equal(rep.totals.totalTrips, 3);
  assert.equal(ctrl.paid, rep.totals.totalDays);
  // Ana: 7,5 diárias = 750 | Bruno: 4,5 = 450 | Carla GratRep 3 × 50 = 150
  assert.equal(rep.totals.finance.diariaValue, 1200);
  assert.equal(rep.totals.finance.gratLiquida, 150);
  assert.equal(rep.totals.finance.total, 1350);
  assert.equal(rep.totals.destinationsCount, 2);
});

test("Benefício contado 1 vez por dia quando só um dos cartões sobrepostos é remunerado", () => {
  const cards = [
    card({ name: "Com Diária", start: "2026-03-01", end: "2026-03-06", mode: "diaria" }),
    card({ name: "Comissionado", start: "2026-03-04", end: "2026-03-09", mode: "comissionamento" })
  ];
  const rep = E.consolidate(cards, { financeResolver: resolver });
  const f = rep.people[0].trips[0].finance;
  assert.equal(rep.people[0].trips[0].days, 9);
  assert.equal(f.paidDays, 9);
  assert.equal(f.diariaDays, 6, "dias 01–06 cobertos pela diária (1 cota/dia)");
  assert.equal(f.comissDays, 3);
  assert.ok(f.diariaValue <= 600 + 1e-9);
});

test("isTravelCard — critério único", () => {
  assert.equal(E.isTravelCard(card({ name: "a", start: "2026-01-01", end: "2026-01-02" })), true);
  assert.equal(E.isTravelCard(card({ name: "b", start: "2026-01-01", end: "2026-01-02", travels: false })), false);
  assert.equal(E.isTravelCard({ id: "z", start: "2026-01-01", assigneesList: [{ name: "X", travels: false, travelStart: "2026-01-01T08:00" }] }), true);
  assert.equal(E.isTravelCard({ id: "y", assigneesList: [{ name: "X", travels: true }] }), false, "sem data válida não é viagem");
});

test("Recorte por período: só dias dentro do filtro e sem meia-diária artificial", () => {
  const cards = [card({ name: "Virada", start: "2026-04-25", end: "2026-05-05" })];
  const rep = E.consolidate(cards, { financeResolver: resolver, periodFrom: "2026-05-01", periodTo: "2026-05-31" });
  const t = rep.people[0].trips[0];
  assert.equal(t.days, 5);
  assert.equal(t.finance.diariasQty, 4.5, "regresso real em 05/05 mantém a meia-diária");
  const rep2 = E.consolidate(cards, { financeResolver: resolver, periodFrom: "2026-04-01", periodTo: "2026-04-30" });
  assert.equal(rep2.people[0].trips[0].days, 6);
  assert.equal(rep2.people[0].trips[0].finance.diariasQty, 6, "recorte em 30/04 não é regresso: 6 diárias cheias");
  // Abril + Maio = viagem completa (11 dias / 10,5 diárias)
  assert.equal(rep.totals.finance.diariasQty + rep2.totals.finance.diariasQty, 10.5);
});

test("Trechos múltiplos do mesmo responsável no mesmo cartão (ida/volta e retorno no fim do evento)", () => {
  const c = {
    id: "leg1", name: "Exercício Longo", type: "Tipo A", start: "2026-03-01", end: "2026-03-20", location: "Cidade X",
    assignee: "Ana", assigneeTravels: true, assigneeTravelStart: "2026-03-01T08:00", assigneeTravelEnd: "2026-03-03T18:00",
    assigneesList: [
      { name: "Ana", travels: true, travelStart: "2026-03-01T08:00", travelEnd: "2026-03-03T18:00" },
      { name: "Ana", travels: true, travelStart: "2026-03-18T08:00", travelEnd: "2026-03-20T18:00" },
      { name: "Ana", travels: true, travelStart: "2026-03-18T08:00", travelEnd: "2026-03-20T18:00" } // duplicado idêntico → ignorado
    ]
  };
  assert.equal(E.getCardAssignees(c).length, 2, "2 trechos preservados, duplicata idêntica mesclada");
  const rep = E.consolidate([c], { financeResolver: resolver, team: ["Ana"] });
  const p = rep.people[0];
  assert.equal(p.trips.length, 2, "voltou à sede entre os trechos → 2 deslocamentos");
  assert.equal(p.uniqueDays, 6);
  assert.deepEqual(p.trips.map(t => `${t.start}>${t.end}`), ["2026-03-01>2026-03-03", "2026-03-18>2026-03-20"]);
  assert.equal(rep.totals.finance.diariasQty, 5, "2,5 + 2,5 diárias (meia no regresso de cada trecho)");
  assert.equal(rep.totals.finance.diariaValue, 500);

  // Responsável repetido sem marcar viagem continua sendo mesclado (sem trecho fantasma)
  const c2 = { id: "leg2", name: "X", start: "2026-04-01", end: "2026-04-02", assigneesList: [{ name: "Bia", travels: false }, { name: "Bia", travels: false }] };
  assert.equal(E.getCardAssignees(c2).length, 1);
});

test("Teto absoluto: nunca mais de 366 dias por pessoa no ano", () => {
  const cards = [];
  for (let m = 1; m <= 12; m++) {
    const mm = String(m).padStart(2, "0");
    cards.push(card({ name: `A${m}`, start: `2028-${mm}-01`, end: `2028-${mm}-28`, loc: "Cidade X" }));
    cards.push(card({ name: `B${m}`, start: `2028-${mm}-01`, end: `2028-${mm}-28`, loc: "Cidade Y" }));
  }
  cards.push(card({ name: "Ano todo", start: "2028-01-01", end: "2028-12-31", loc: "Cidade Z" }));
  const rep = E.consolidate(cards, { financeResolver: resolver });
  assert.equal(rep.people[0].uniqueDays, 366);
  assert.equal(controlTotals(rep).paid, 366);
});
