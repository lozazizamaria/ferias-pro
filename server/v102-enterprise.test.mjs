/* ==========================================================================
   v102 — Módulos enterprise: dependências, modelos D±N, capacidade, Meu Dia,
   automações (anti-loop), lixeira (soft delete + restauração com anexos),
   RAID, calendário e Portal Executivo somente-leitura.
   Executar: node --test server/v102-enterprise.test.mjs
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Deps = require("../app/pm-deps.js");
const Tpl = require("../app/pm-templates.js");
const Cap = require("../app/pm-capacity.js");
const MyDay = require("../app/pm-myday.js");
const Utils = require("../app/shared-utils.js");
const Identity = require("../app/user-identity-resolver.js");
const Auto = require("../app/pm-automations.js");

const card = (id, start, end, extra = {}) => ({ id, name: id.toUpperCase(), start, end, ...extra });

/* ---------------- Fase A: Dependências ---------------- */

test("deps: ciclo é detectado e bloqueado antes de ser criado", () => {
  const cards = [
    card("a", "2027-01-01", "2027-01-03"),
    card("b", "2027-01-04", "2027-01-05", { deps: [{ id: "a", type: "FS" }] }),
    card("c", "2027-01-06", "2027-01-07", { deps: [{ id: "b", type: "FS" }] })
  ];
  assert.equal(Deps.wouldCreateCycle(cards, "a", "c"), true, "a dependendo de c fecha o ciclo a→b→c→a");
  assert.equal(Deps.wouldCreateCycle(cards, "c", "a"), false, "c dependendo de a é redundante, mas não é ciclo");
  assert.equal(Deps.wouldCreateCycle(cards, "a", "a"), true, "autodependência é ciclo");
  cards[0].deps = [{ id: "c", type: "FS" }];
  const cycles = Deps.detectCycles(cards);
  assert.equal(cycles.length, 1);
  assert.deepEqual([...cycles[0]].sort(), ["a", "b", "c"]);
  // autoagendamento ignora cartões em ciclo (não entra em loop)
  assert.deepEqual(Deps.autoSchedule(cards, { apply: false }), []);
});

test("deps: violação de dependência (FS/SS/FF com lag) e de prazo final", () => {
  const cards = [
    card("p", "2027-03-01", "2027-03-10"),
    card("fs", "2027-03-09", "2027-03-12", { deps: [{ id: "p", type: "FS", lag: 2 }] }),
    card("ss", "2027-03-02", "2027-03-04", { deps: [{ id: "p", type: "SS", lag: 3 }] }),
    card("ff", "2027-03-05", "2027-03-08", { deps: [{ id: "p", type: "FF", lag: 0 }] }),
    card("dl", "2027-03-20", "2027-03-25", { deadline: "2027-03-22" })
  ];
  const v = Deps.findViolations(cards);
  const byCard = Object.fromEntries(v.deps.map(x => [x.cardId, x]));
  assert.equal(byCard.fs.requiredStart, "2027-03-13", "FS+2: fim 10 → início ≥ 13");
  assert.equal(byCard.fs.daysLate, 4);
  assert.equal(byCard.ss.requiredStart, "2027-03-04", "SS+3: início 01 → ≥ 04");
  assert.equal(byCard.ff.requiredStart, "2027-03-07", "FF: fim do sucessor ≥ 10 → início ≥ 07 (duração 4)");
  assert.equal(v.deadlines.length, 1);
  assert.equal(v.deadlines[0].cardId, "dl");
  assert.equal(v.deadlines[0].daysOver, 3);
});

test("deps: autoagendamento empurra a cadeia preservando durações e revela prazo estourado", () => {
  const cards = [
    card("a", "2027-05-01", "2027-05-05"),
    card("b", "2027-05-03", "2027-05-04", { deps: [{ id: "a", type: "FS", lag: 1 }] }),
    card("c", "2027-05-05", "2027-05-09", { deps: [{ id: "b", type: "FS" }], deadline: "2027-05-12" })
  ];
  const proj = Deps.projectDeadlineViolations(cards);
  assert.equal(proj.length, 1, "simulação mostra que c estoura o prazo após propagação");
  assert.equal(cards[2].start, "2027-05-05", "simulação não altera os cartões");
  const changes = Deps.autoSchedule(cards);
  assert.equal(changes.length, 2);
  assert.deepEqual([cards[1].start, cards[1].end], ["2027-05-07", "2027-05-08"], "b: fim de a (05) + 1 + lag 1 = 07; duração 2");
  assert.deepEqual([cards[2].start, cards[2].end], ["2027-05-09", "2027-05-13"], "c: após b; duração 5 preservada");
  assert.equal(Deps.findViolations(cards).deps.length, 0);
  assert.equal(Deps.findViolations(cards).deadlines[0].daysOver, 1);
  // nada a mover quando já está consistente
  assert.equal(Deps.autoSchedule(cards).length, 0);
});

test("deps: caminho crítico identifica a cadeia sem folga", () => {
  const cards = [
    card("start", "2027-06-01", "2027-06-02"),
    card("long", "2027-06-03", "2027-06-12", { deps: [{ id: "start", type: "FS" }] }),
    card("short", "2027-06-03", "2027-06-04", { deps: [{ id: "start", type: "FS" }] }),
    card("end", "2027-06-13", "2027-06-13", { deps: [{ id: "long", type: "FS" }, { id: "short", type: "FS" }] })
  ];
  const cp = Deps.criticalPath(cards);
  assert.deepEqual(cp.ids.sort(), ["end", "long", "start"]);
  assert.equal(cp.slack.short, 8, "short tem 8 dias de folga");
  assert.equal(cp.projectEnd, "2027-06-13");
});

test("deps: desvio contra a linha de base", () => {
  const cards = [card("a", "2027-07-01", "2027-07-05"), card("b", "2027-07-06", "2027-07-08")];
  const bl = Deps.captureBaseline(cards, "Plano aprovado", Date.UTC(2027, 5, 1));
  assert.equal(bl.name, "Plano aprovado");
  cards[0].end = "2027-07-09";
  cards[1].start = "2027-07-04";
  cards[1].end = "2027-07-06";
  cards.push(card("c", "2027-07-10", "2027-07-10"));
  const dev = Deps.baselineDeviation(cards, bl);
  const r = Object.fromEntries(dev.rows.map(x => [x.id, x]));
  assert.equal(r.a.status, "late");
  assert.equal(r.a.endDelta, 4);
  assert.equal(r.b.status, "early");
  assert.equal(r.b.endDelta, -2);
  assert.equal(r.c.status, "new");
  assert.equal(dev.summary.late, 1);
  assert.equal(dev.summary.maxSlip, 4);
});

test("deps: normalização remove autodependência, duplicatas e tipos inválidos", () => {
  const n = Deps.normalizeDeps([{ id: "x", type: "fs", lag: "2" }, { id: "x" }, { id: "self" }, { id: "y", type: "ZZ", lag: 9999 }], "self");
  assert.deepEqual(n, [{ id: "x", type: "FS", lag: 2 }, { id: "y", type: "FS", lag: 365 }]);
});

/* ---------------- Fase A: Modelos D±N ---------------- */

test("modelos: offsets D-60 e D+5 geram datas corretas e dependências religadas", () => {
  assert.equal(Tpl.parseOffset("D-60"), -60);
  assert.equal(Tpl.parseOffset("d+5"), 5);
  assert.equal(Tpl.parseOffset("D"), 0);
  assert.equal(Tpl.parseOffset("abc"), null);
  assert.equal(Tpl.formatOffset(-60), "D-60");
  assert.equal(Tpl.formatOffset(5), "D+5");
  let n = 0;
  const tpl = {
    id: "t1", name: "Missão",
    items: [
      { key: "auth", name: "Autorização", offsetStart: "D-60", offsetEnd: "D-55" },
      { key: "go", name: "Execução", offsetStart: 0, offsetEnd: 3, deps: [{ key: "auth", type: "FS" }], columnTitle: "Em andamento" },
      { key: "rep", name: "Relatório", offsetStart: "D+5", offsetEnd: "D+7", deps: [{ key: "go", type: "FS", lag: 1 }] }
    ]
  };
  const cols = [{ id: "c1", title: "A fazer" }, { id: "c2", title: "Em Andamento" }];
  const cards = Tpl.instantiateTemplate(tpl, "2027-09-10", { uid: () => `id${++n}`, columns: cols });
  assert.equal(cards[0].start, "2027-07-12", "D-60 a partir de 10/09/2027");
  assert.equal(cards[0].end, "2027-07-17");
  assert.equal(cards[1].start, "2027-09-10");
  assert.equal(cards[1].columnId, "c2", "coluna resolvida por título sem acento/caixa");
  assert.equal(cards[2].start, "2027-09-15", "D+5");
  assert.equal(cards[2].end, "2027-09-17");
  assert.deepEqual(cards[2].deps, [{ id: cards[1].id, type: "FS", lag: 1 }]);
  assert.equal(cards[0].columnId, "c1");
  assert.equal(Deps.findViolations(cards).total, 0, "modelo instanciado respeita as próprias dependências");
  assert.throws(() => Tpl.instantiateTemplate(tpl, "x"), /INVALID_ANCHOR/);
});

test("modelos: salvar projeto como modelo e reaplicar em outra data preserva offsets", () => {
  const src = [
    card("k1", "2027-01-01", "2027-01-03"),
    card("k2", "2027-01-31", "2027-01-31", { type: "Marco", deps: [{ id: "k1", type: "FS" }] }),
    card("k3", "2027-02-05", "2027-02-06")
  ];
  const tpl = Tpl.templateFromCards(src, "2027-01-31", "Copiado");
  assert.deepEqual(tpl.items.map(i => i.offsetStart), [-30, 0, 5]);
  const again = Tpl.instantiateTemplate(tpl, "2028-03-01", {});
  assert.deepEqual(again.map(c => c.start), ["2028-01-31", "2028-03-01", "2028-03-06"]);
  assert.equal(again[1].deps[0].id, again[0].id);
  assert.ok(Tpl.BUILT_INS.length >= 3);
  Tpl.BUILT_INS.forEach(b => {
    const inst = Tpl.instantiateTemplate(b, "2027-10-01", {});
    assert.equal(Deps.detectCycles(inst).length, 0, `modelo padrão ${b.id} sem ciclos`);
    assert.equal(Deps.findViolations(inst).deps.length, 0, `modelo padrão ${b.id} respeita dependências`);
  });
});

/* ---------------- Fase A: Capacidade (travel-engine + identity resolver) ---------------- */

test("capacidade: usa o motor de viagens (trechos) e unifica aliases pelo resolvedor de identidade", () => {
  const ctx = Identity.createContext({
    associations: [{ linkedName: "Cap Silva", primaryName: "João Silva", primaryEmail: "joao@x.test" }]
  });
  const cards = [
    // Tarefa comum: 50% por dia
    { id: "t1", start: "2027-04-05", end: "2027-04-07", assigneesList: [{ name: "João Silva" }] },
    // Outra tarefa no mesmo período com o alias → soma na mesma pessoa
    { id: "t2", start: "2027-04-06", end: "2027-04-06", assigneesList: [{ name: "Cap Silva" }] },
    // Viagem com período próprio de Ida/Regresso: 100% somente nos dias do trecho
    { id: "v1", start: "2027-04-10", end: "2027-04-20", assigneesList: [{ name: "Cap Silva", travels: true, travelStart: "2027-04-12T08:00", travelEnd: "2027-04-13T18:00" }] },
    // Mesmo cartão com nome e alias da mesma pessoa conta uma vez por dia
    { id: "dup", start: "2027-04-07", end: "2027-04-07", assigneesList: [{ name: "João Silva" }, { name: "Cap Silva" }] },
    { id: "arch", archived: true, start: "2027-04-06", end: "2027-04-06", assigneesList: [{ name: "João Silva" }] }
  ];
  const cap = Cap.computeCapacity(cards, { from: "2027-04-05", to: "2027-04-14", identityContext: ctx });
  assert.equal(cap.people.length, 1, "alias e nome canônico viram uma pessoa");
  const p = cap.people[0];
  assert.equal(p.name, "João Silva");
  assert.equal(p.days["2027-04-05"].load, 50);
  assert.equal(p.days["2027-04-06"].load, 100, "t1 + t2 (alias)");
  assert.equal(p.days["2027-04-07"].load, 100, "t1 + dup (contado uma vez)");
  assert.equal(p.days["2027-04-11"], undefined, "fora do trecho de viagem não há carga");
  assert.equal(p.days["2027-04-12"].load, 100);
  assert.equal(p.days["2027-04-12"].travel, true);
  assert.equal(p.overDays, 0);
  cards.push({ id: "t3", start: "2027-04-06", end: "2027-04-06", allocation: 80, assigneesList: [{ name: "joão silva" }] });
  const cap2 = Cap.computeCapacity(cards, { from: "2027-04-05", to: "2027-04-14", identityContext: ctx });
  assert.equal(cap2.people[0].days["2027-04-06"].load, 180);
  assert.equal(cap2.people[0].overDays, 1, "sobrecarga acima de 100%");
  assert.equal(Cap.heatLevel(180), 4);
  assert.equal(cap2.days.length, 10);
});

/* ---------------- Fase A: Meu Dia & Portfólio ---------------- */

test("meu dia: separa atrasados, hoje, próximos, subtarefas e caixa de entrada pela identidade", () => {
  const ctx = Identity.createContext({ associations: [{ linkedName: "Ten Ana", primaryName: "Ana Lima", primaryEmail: "ana@x.test" }] });
  const me = MyDay.buildMeKeys({ name: "Ana Lima", email: "ana@x.test" }, ctx);
  const cards = [
    { id: "o", name: "Atrasado", start: "2027-02-01", end: "2027-02-03", assigneesList: [{ name: "Ten Ana" }] },
    { id: "h", name: "Hoje", start: "2027-02-09", end: "2027-02-11", assigneesList: [{ name: "Ana Lima" }] },
    { id: "u", name: "Próximo", start: "2027-02-14", end: "2027-02-14", assigneesList: [{ name: "Ana Lima" }], subtasks: [{ text: "Enviar ofício", dueDate: "2027-02-12" }] },
    { id: "far", name: "Longe", start: "2027-03-30", end: "2027-03-30", assigneesList: [{ name: "Ana Lima" }] },
    { id: "x", name: "De outra pessoa", start: "2027-02-10", end: "2027-02-10", assigneesList: [{ name: "Bruno" }] },
    { id: "d", name: "Concluído", start: "2027-02-01", end: "2027-02-01", completed: true, assigneesList: [{ name: "Ana Lima" }] },
    { id: "in", name: "Sem data", start: "", assigneesList: [] }
  ];
  const md = MyDay.buildMyDay(cards, { meKeys: me, ctx, today: "2027-02-10" });
  assert.deepEqual(md.overdue.map(c => c.id), ["o"]);
  assert.deepEqual(md.today.map(c => c.id), ["h"]);
  assert.deepEqual(md.upcoming.map(c => c.id), ["u"]);
  assert.equal(md.subtasks.length, 1);
  assert.deepEqual(md.inbox.map(c => c.id), ["in"]);
  const pf = MyDay.buildPortfolio([{ id: "p1", name: "P1", data: { activities: cards, raid: [] } }], { today: "2027-02-10" });
  assert.equal(pf[0].overdue, 1);
  assert.equal(pf[0].health, "amber");
  assert.equal(pf[0].start, "2027-02-01");
  assert.equal(pf[0].end, "2027-03-30");
});

/* ---------------- Lixeira (unitário) ---------------- */

test("lixeira: soft delete preserva o cartão, remove/repõe dependências e expira em 30 dias", () => {
  const data = {
    columns: [{ id: "c1", title: "A" }],
    activities: [
      { id: "a", name: "A", columnId: "c1", attachments: [{ id: "att1", fileName: "x.pdf" }] },
      { id: "b", name: "B", columnId: "c1", deps: [{ id: "a", type: "FS", lag: 0 }] }
    ]
  };
  const now = Date.UTC(2027, 0, 1);
  const entry = Utils.moveCardToTrash(data, "a", "Ana", now);
  assert.ok(entry);
  assert.equal(data.activities.length, 1);
  assert.deepEqual(data.activities[0].deps, [], "dependência para o cartão excluído é removida");
  assert.equal(data.trash[0].card.attachments[0].id, "att1", "anexos permanecem referenciados na lixeira");
  assert.equal(Utils.trashDaysLeft(entry, now + 5 * 86400000), 25);
  const restored = Utils.restoreFromTrash(data, entry.id);
  assert.equal(restored.id, "a");
  assert.equal(data.trash.length, 0);
  assert.deepEqual(data.activities.find(x => x.id === "b").deps, [{ id: "a", type: "FS", lag: 0 }], "dependência restaurada");
  Utils.moveCardToTrash(data, "b", "Ana", now);
  assert.equal(Utils.purgeExpiredTrash(data, now + 29 * 86400000), 0);
  assert.equal(Utils.purgeExpiredTrash(data, now + 31 * 86400000), 1);
  assert.equal(data.trash.length, 0);
  // chaves enterprise sobrevivem às migrações
  const migrated = Utils.carryEnterpriseKeys({ trash: [{ id: "z" }], raid: [{ id: "r" }], foo: 1 }, {});
  assert.deepEqual(Object.keys(migrated).sort(), ["raid", "trash"]);
});

/* ---------------- Fase B: Automações ---------------- */

const autoData = (rules, activities) => ({
  columns: [{ id: "todo", title: "A fazer" }, { id: "doing", title: "Fazendo" }, { id: "done", title: "Concluído" }],
  params: { doneColumnId: "done" },
  activities,
  automations: rules
});
let seq = 0;
const uid = () => "n" + (++seq);

test("automações: 6 gatilhos disparam as ações corretas", () => {
  const rules = [
    { id: "r1", name: "novo", trigger: { type: "card_created" }, actions: [{ type: "add_tag", value: "Triagem" }] },
    { id: "r2", name: "movido", trigger: { type: "card_moved", columnId: "doing" }, actions: [{ type: "set_priority", value: "Alta" }] },
    { id: "r3", name: "concluído", trigger: { type: "card_completed" }, actions: [{ type: "add_tag", value: "Feito" }] },
    { id: "r4", name: "prazo", trigger: { type: "due_soon", days: 2 }, actions: [{ type: "add_tag", value: "Urgente" }] },
    { id: "r5", name: "resp", trigger: { type: "assignee_changed", assignee: "Bia" }, actions: [{ type: "add_subtask", value: "Briefing" }] },
    { id: "r6", name: "check", trigger: { type: "checklist_completed" }, actions: [{ type: "mark_complete" }] }
  ];
  const data = autoData(rules, [
    { id: "a", name: "A", columnId: "todo", start: "2027-01-01", end: "2027-01-02", assigneesList: [], subtasks: [{ id: "s", text: "x", done: false }] },
    { id: "b", name: "B", columnId: "todo", start: "2027-01-10", end: "2027-01-10" }
  ]);
  const prev = Auto.snapshotCards(data);
  data.activities.push({ id: "c", name: "C", columnId: "todo" });
  data.activities[0].columnId = "doing";
  data.activities[0].assigneesList.push({ name: "Bia" });
  data.activities[0].subtasks[0].done = true;
  const res = Auto.runAutomations(data, prev, { uid, now: new Date(2027, 0, 1) });
  const fired = new Set(res.fired.map(f => f.ruleId));
  ["r1", "r2", "r3", "r5", "r6"].forEach(r => assert.ok(fired.has(r), r + " disparou"));
  const a = data.activities[0];
  assert.equal(a.priority, "Alta");
  assert.equal(a.completed, true);
  assert.equal(a.columnId, "done", "mark_complete move para a lista de concluídos");
  assert.equal(a.progress, 100);
  assert.ok(a.subtasks.some(s => s.text === "Briefing"));
  assert.deepEqual(data.activities[2].tags, ["Triagem"]);
  assert.ok(data.automationLog.length >= 5);
  // gatilho temporal: dedupe persistente por cartão+prazo
  const t1 = Auto.runAutomations(data, null, { includeDueSoon: true, today: "2027-01-08", uid });
  assert.ok(t1.fired.some(f => f.ruleId === "r4" && f.cardId === "b"));
  const t2 = Auto.runAutomations(data, null, { includeDueSoon: true, today: "2027-01-09", uid });
  assert.equal(t2.fired.filter(f => f.ruleId === "r4").length, 0, "prazo próximo não repete para o mesmo prazo");
});

test("automações: anti-loop interrompe regras que se realimentam", () => {
  const rules = [
    { id: "ping", name: "ping", trigger: { type: "card_moved", columnId: "doing" }, actions: [{ type: "move_to_column", value: "todo" }] },
    { id: "pong", name: "pong", trigger: { type: "card_moved", columnId: "todo" }, actions: [{ type: "move_to_column", value: "doing" }] },
    { id: "spawn1", name: "s1", trigger: { type: "card_created" }, actions: [{ type: "create_followup", value: "F", extra: "1" }] },
    { id: "spawn2", name: "s2", trigger: { type: "card_created" }, actions: [{ type: "create_followup", value: "G", extra: "1" }] }
  ];
  const data = autoData(rules, [{ id: "a", name: "A", columnId: "todo", start: "2027-01-01", end: "2027-01-01" }]);
  const prev = Auto.snapshotCards(data);
  data.activities[0].columnId = "doing";
  const res = Auto.runAutomations(data, prev, { uid });
  const pairs = res.fired.map(f => f.ruleId + ":" + f.cardId);
  assert.equal(new Set(pairs).size, pairs.length, "cada regra dispara no máximo 1× por cartão");
  assert.ok(res.depth <= Auto.MAX_DEPTH);
  // cartões criados em cadeia ficam limitados pela profundidade máxima
  const prev2 = Auto.snapshotCards(data);
  data.activities.push({ id: "z", name: "Z", columnId: "todo", start: "2027-02-01", end: "2027-02-01" });
  const before = data.activities.length;
  const res2 = Auto.runAutomations(data, prev2, { uid });
  assert.ok(data.activities.length - before <= 2 * Auto.MAX_DEPTH, "criação em cadeia é limitada");
  assert.equal(res2.truncated, true, "a proteção anti-loop sinaliza a interrupção");
  // regras desativadas não executam
  data.automations.forEach(r => { r.enabled = false; });
  const prev3 = Auto.snapshotCards(data);
  data.activities[0].columnId = "doing";
  assert.equal(Auto.runAutomations(data, prev3, { uid }).fired.length, 0);
});

/* ---------------- Fase B: IA do Projeto (funções puras do servidor) ---------------- */

const Ent = require("./enterprise.js");

test("IA: contexto sem dados financeiros e citações validadas contra IDs reais", () => {
  const data = {
    title: "Missão X",
    params: { doneColumnId: "done" },
    columns: [{ id: "todo", title: "A fazer" }, { id: "done", title: "Feito" }],
    activities: [
      { id: "c_1", name: "Reservar hotel", columnId: "todo", start: "2027-01-02", end: "2027-01-03", amount: 9999, finDirection: "expense", notes: "Usar cartão corporativo", actionsLog: [{ x: "segredo-log" }], travelDetails: { costAmount: 4321 } },
      { id: "c_2", name: "Relatório", columnId: "done", start: "2027-01-01" },
      { id: "c_3", name: "Arquivado", archived: true }
    ],
    raid: [{ id: "rk_1", kind: "risk", title: "Atraso do fornecedor", probability: 4, impact: 5 }]
  };
  const ctx = Ent.buildProjectContext(data, { today: "2027-01-05" });
  assert.ok(ctx.text.includes("[c_1] Reservar hotel"));
  assert.ok(ctx.text.includes("status: atrasado"));
  assert.ok(ctx.text.includes("[c_2]") && ctx.text.includes("status: concluído"));
  assert.ok(!ctx.text.includes("9999") && !ctx.text.includes("4321") && !ctx.text.includes("segredo-log"), "sem valores nem logs");
  assert.ok(!ctx.ids.has("c_3"), "arquivados ficam de fora");
  assert.ok(ctx.text.includes("score: 20"));
  assert.deepEqual(Ent.validateCitations(["c_1", "[c_2]", "inventado", "c_1", { id: "rk_1" }], ctx.ids), ["c_1", "c_2", "rk_1"]);
  assert.equal(Ent.scrubCitationMarkers("Hotel atrasado [c_1] e [c_999].", ctx.ids), "Hotel atrasado [c_1] e .");
  const card = Ent.sanitizeAiCard({ name: "Call", start: "2027-02-10", end: "2027-02-01", priority: "alta", type: "reunião", assignees: ["Ana", ""], subtasks: [{ text: "Pauta" }] }, { types: ["Tarefa", "Reunião"] });
  assert.equal(card.end, "2027-02-10", "fim nunca antes do início");
  assert.equal(card.priority, "Alta");
  assert.equal(card.type, "Reunião");
  assert.deepEqual(card.assignees, ["Ana"]);
  assert.deepEqual(card.subtasks, ["Pauta"]);
});

test("deps v154: sucessores escolhidos no cartão gravam a dependência nos outros cartões", () => {
  const acts = [
    { id: "A" },
    { id: "B", deps: [{ id: "X", type: "SS", lag: 2 }] },
    { id: "C", deps: [{ id: "A" }] },
    { id: "D" }
  ];
  const n = Deps.setSuccessors(acts, "A", [{ id: "B", type: "FS", lag: 1 }, { id: "D", type: "FF", lag: 0 }]);
  assert.equal(n, 3);
  assert.deepEqual(acts[1].deps, [{ id: "X", type: "SS", lag: 2 }, { id: "A", type: "FS", lag: 1 }]);
  assert.deepEqual(acts[2].deps, [], "C deixou de ser sucessor");
  assert.deepEqual(acts[3].deps, [{ id: "A", type: "FF", lag: 0 }]);
  assert.equal(Deps.setSuccessors(acts, "A", [{ id: "B", type: "FS", lag: 1 }, { id: "D", type: "FF", lag: 0 }]), 0, "idempotente");
  // cartão novo: id provisório (alias) é trocado pelo id definitivo
  const acts2 = [{ id: "NEW" }, { id: "E", deps: [{ id: "tmp1" }] }];
  Deps.setSuccessors(acts2, "NEW", [{ id: "E", type: "FS", lag: 0 }], "tmp1");
  assert.deepEqual(acts2[1].deps, [{ id: "NEW", type: "FS", lag: 0 }]);
});
