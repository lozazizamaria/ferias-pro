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
