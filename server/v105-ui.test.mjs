/* ==========================================================================
   v105 — Filtros da Central de Gestão, sugestões de RAID pela IA e Lixeira.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const HF = require("../app/pm-hub-filters.js");
const Ent = require("../server/enterprise.js");

const card = (o) => Object.assign({
  id: "c1", name: "Cartão", start: "2026-12-10", end: "2026-12-10",
  priority: "Média", completed: false, assigneesList: [], tags: []
}, o);

test("filtros: 'somente meus cartões' usa nome, apelido e e-mails secundários", () => {
  const user = { name: "Adelphi Loza", nickname: "PER", email: "adelf86@gmail.com", secondaryEmails: [{ email: "perdonarop@fab.mil.br", verified: true }] };
  const cards = [
    card({ id: "a", assigneesList: [{ name: "Adelphi Loza" }] }),
    card({ id: "b", assigneesList: [{ name: "perdonarop@fab.mil.br" }] }),
    card({ id: "c", assigneesList: [{ name: "Outra Pessoa" }] }),
    card({ id: "d", assigneesList: [] })
  ];
  const all = HF.filterCards(cards, HF.defaults(), { user, today: "2026-12-05" });
  assert.equal(all.length, 4, "filtro neutro não esconde nada");

  const mine = HF.filterCards(cards, { scope: "me" }, { user, today: "2026-12-05" }).map(c => c.id);
  assert.deepEqual(mine, ["a", "b"]);

  const none = HF.filterCards(cards, { scope: "unassigned" }, { user, today: "2026-12-05" }).map(c => c.id);
  assert.deepEqual(none, ["d"]);
});

test("filtros: situação, prioridade, prazo, projeto e etiqueta combinam", () => {
  const today = "2026-12-05";
  const cards = [
    card({ id: "open", priority: "Alta", tags: ["Obra"], __tripId: "t1" }),
    card({ id: "done", completed: true, __tripId: "t1" }),
    card({ id: "late", start: "2026-11-01", end: "2026-11-02", __tripId: "t2" }),
    card({ id: "nodate", start: "", end: "", __tripId: "t2" })
  ];
  const by = (f) => HF.filterCards(cards, f, { today }).map(c => c.id);

  assert.deepEqual(by({ status: "open" }).sort(), ["late", "nodate", "open"]);
  assert.deepEqual(by({ status: "done" }), ["done"]);
  assert.deepEqual(by({ priority: "Alta" }), ["open"]);
  assert.deepEqual(by({ due: "overdue" }), ["late"]);
  assert.deepEqual(by({ due: "nodate" }), ["nodate"]);
  assert.deepEqual(by({ due: "d7" }).sort(), ["done", "open"]);
  assert.deepEqual(by({ project: "t2" }).sort(), ["late", "nodate"]);
  assert.deepEqual(by({ tag: "Obra" }), ["open"]);
  assert.deepEqual(by({ status: "open", project: "t1", priority: "Alta" }), ["open"]);
});

test("filtros: contagem de filtros ativos e opções derivadas dos cartões", () => {
  assert.equal(HF.activeCount(HF.defaults()), 0);
  assert.equal(HF.activeCount({ scope: "me", status: "open" }), 2);
  assert.equal(HF.isActive(HF.defaults()), false);
  assert.equal(HF.isActive({ due: "overdue" }), true);

  const opts = HF.buildOptions([
    card({ assigneesList: [{ name: "Ana" }], type: "Reunião", tags: ["Obra"] }),
    card({ assigneesList: [{ name: "Bruno" }], type: "Tarefa", tags: ["Obra", "Urgente"] })
  ], [{ id: "t1", data: { name: "Projeto A" } }], null);
  assert.deepEqual(opts.people.map(p => p.label), ["Ana", "Bruno"]);
  assert.deepEqual(opts.types, ["Reunião", "Tarefa"]);
  assert.deepEqual(opts.tags, ["Obra", "Urgente"]);
  assert.deepEqual(opts.projects, [{ id: "t1", label: "Projeto A" }]);
});

test("IA do RAID: sugestões nunca sobrepujam itens existentes", () => {
  const ids = new Set(["c_1", "c_2"]);
  const out = Ent.sanitizeRaidSuggestions({
    items: [
      { kind: "risk", title: "Atraso do fornecedor", probability: 9, impact: 0, cardId: "c_1", citations: ["c_1", "inventado"] },
      { kind: "banana", title: "Risco já mapeado", probability: 4, impact: 5, cardId: "c_999" },
      { kind: "risk", title: "risco  JÁ mapeado", probability: 2, impact: 2 },
      { title: "" }
    ],
    decisions: [{ title: "Trocar fornecedor", status: "xyz", date: "31/12", cardId: "c_2" }]
  }, {
    ids,
    existingRaid: [{ title: "Risco já mapeado" }],
    existingDecisions: []
  });

  assert.equal(out.items.length, 2, "título vazio e duplicata interna descartados");
  const [a, b] = out.items;
  assert.equal(a.probability, 5, "probabilidade limitada a 1..5");
  assert.equal(a.impact, 3, "impacto inválido cai no padrão 3");
  assert.equal(a.cardId, "c_1");
  assert.deepEqual(a.citations, ["c_1"], "citação inventada é removida");
  assert.equal(a.duplicate, false);
  assert.equal(b.kind, "risk", "tipo inválido cai em risk");
  assert.equal(b.cardId, "", "cartão inexistente não é vinculado");
  assert.equal(b.duplicate, true, "item parecido com um já registrado é sinalizado, não aplicado");
  assert.equal(out.items.some(x => x.id), false, "sugestão não traz id — nada é substituído");

  assert.equal(out.decisions.length, 1);
  assert.equal(out.decisions[0].status, "proposed");
  assert.equal(out.decisions[0].date, "", "data fora do padrão ISO é descartada");
  assert.equal(out.decisions[0].cardId, "c_2");
});

test("IA do RAID: contexto por cartão/assunto reduz o escopo analisado", () => {
  const data = {
    title: "Projeto QA",
    activities: [
      { id: "c_a", name: "Contrato de manutenção", type: "Tarefa" },
      { id: "c_b", name: "Reunião de obra", type: "Reunião", deps: [{ type: "FS", id: "c_a" }] },
      { id: "c_c", name: "Viagem a Brasília", type: "Viagem" }
    ]
  };
  const full = Ent.buildProjectContext(data, { today: "2026-12-05" });
  assert.equal(full.cards, 3);

  const one = Ent.buildProjectContext(data, {
    today: "2026-12-05",
    filterCards: c => c.id === "c_a" || (c.deps || []).some(d => d.id === "c_a")
  });
  assert.equal(one.cards, 2, "cartão alvo + dependentes diretos");
  assert.equal(one.ids.has("c_c"), false);

  const topic = Ent.buildProjectContext(data, {
    today: "2026-12-05",
    filterCards: c => String(c.name).toLowerCase().includes("obra")
  });
  assert.equal(topic.cards, 1);
  assert.equal(topic.ids.has("c_b"), true);
});
