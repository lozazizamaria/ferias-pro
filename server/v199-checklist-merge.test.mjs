import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { mergeAsChecklist, unmergeCards, releaseOrphans, syncLinked } = require("./card-merge.js");

function fixture() {
  const trip = {
    id: "t1", revision: 1, data: {
      activities: [
        { id: "P", name: "Reuniões", start: "2026-03-10", end: "2026-03-10", tags: ["equipe"], subtasks: [{ id: "p1", text: "Pauta", done: false }], relatedCardIds: [] },
        { id: "B", name: "Reunião B", start: "2026-02-01", end: "2026-02-03", assignee: "Ana", priority: "Crítica", notes: "sala 2", tags: ["cliente"],
          subtasks: [{ id: "b1", text: "Levar contrato", done: false }], attachments: [{ id: "att_b", fileName: "b.pdf" }], minutes: [{ id: "m_b" }], relatedCardIds: ["X"] },
        { id: "C", name: "Reunião C", start: "2026-04-05", end: "2026-04-05", completed: true, progress: 100 },
        { id: "X", name: "Outro", relatedCardIds: ["B"] }
      ]
    }
  };
  return { trip, attachments: { att_b: { id: "att_b", activityId: "B" } } };
}
const byId = (trip, id) => trip.data.activities.find(a => a.id === id);

test("unir em checklist: cada cartão vira item vinculado com datas, responsável e observação", () => {
  const { trip, attachments } = fixture();
  const r = mergeAsChecklist(trip, attachments, "P", ["C", "B"]);
  assert.equal(r.ok, true);
  const P = byId(trip, "P"), B = byId(trip, "B"), C = byId(trip, "C");
  const itB = P.subtasks.find(s => s.linkedCardId === "B");
  const itC = P.subtasks.find(s => s.linkedCardId === "C");
  assert.equal(itB.text, "Reunião B");
  assert.equal(itB.startDate, "2026-02-01");
  assert.equal(itB.dueDate, "2026-02-03");
  assert.equal(itB.assignee, "Ana");
  assert.equal(itB.notes, "sala 2");
  assert.equal(itB.prio, "Alta");
  assert.equal(itC.done, true);
  assert.equal(itC.dueDate, "2026-04-05");
  assert.equal(itC.startDate, undefined, "prazo de um dia não tem início");
  // ordem: B (fev) antes de C (abr); checklist próprio de B vem logo depois do item de B
  const order = P.subtasks.map(s => s.text);
  assert.deepEqual(order, ["Pauta", "Reunião B", "Reunião B › Levar contrato", "Reunião C"]);
  assert.equal(B.archived, true);
  assert.equal(B.mergedInto, "P");
  assert.equal(B.mergeMode, "checklist");
  assert.equal(attachments.att_b.activityId, "P", "anexo passa para o principal");
  assert.ok(P.tags.includes("cliente"));
  assert.deepEqual(byId(trip, "X").relatedCardIds, ["P"]);
  // datas do principal cobrem todos os itens
  assert.equal(P.start, "2026-02-01");
  assert.equal(P.end, "2026-04-05");
});

test("fitDates=false mantém a data do principal (marco)", () => {
  const { trip, attachments } = fixture();
  mergeAsChecklist(trip, attachments, "P", ["B", "C"], { fitDates: false });
  assert.equal(byId(trip, "P").start, "2026-03-10");
  assert.equal(byId(trip, "P").end, "2026-03-10");
});

test("vínculo: o que muda no item vai para o cartão arquivado, e vice-versa", () => {
  const { trip, attachments } = fixture();
  mergeAsChecklist(trip, attachments, "P", ["B", "C"]);
  const P = byId(trip, "P"), B = byId(trip, "B"), C = byId(trip, "C");
  const itB = P.subtasks.find(s => s.linkedCardId === "B");
  const itC = P.subtasks.find(s => s.linkedCardId === "C");
  itB.done = true;
  itB.dueDate = "2026-02-10";
  itB.notes = "sala 5";
  assert.equal(syncLinked(trip.data.activities), 1);
  assert.equal(B.completed, true);
  assert.equal(B.progress, 100);
  assert.equal(B.start, "2026-02-01");
  assert.equal(B.end, "2026-02-10");
  assert.equal(B.notes, "sala 5");
  assert.equal(syncLinked(trip.data.activities), 0, "segunda passada não muda nada");
  // reabrir pelo item
  itC.done = false;
  syncLinked(trip.data.activities);
  assert.equal(C.completed, false);
  assert.equal(C.progress, 0);
  // editar o cartão arquivado volta para o item
  B.name = "Reunião B (remarcada)";
  B.start = "2026-02-20"; B.end = "2026-02-20";
  syncLinked(trip.data.activities);
  assert.equal(itB.text, "Reunião B (remarcada)");
  assert.equal(itB.dueDate, "2026-02-20");
  assert.equal(itB.startDate, undefined);
  // prioridade Crítica não é rebaixada só por o item não ter "Crítica"
  assert.equal(B.priority, "Crítica");
  // cliente com cópia antiga (cartão sem a mudança, item com snapshot antigo) não desfaz a sincronização
  const stale = JSON.parse(JSON.stringify(trip.data.activities));
  const sB = stale.find(a => a.id === "B");
  sB.notes = "sala 2"; // o cartão antigo
  const sItem = stale.find(a => a.id === "P").subtasks.find(s => s.linkedCardId === "B");
  sItem.notes = "sala 9"; // o usuário mudou de novo no item
  syncLinked(stale);
  assert.equal(sB.notes, "sala 9");
});

test("desfazer devolve os cartões com o que foi mudado nos itens e restaura o principal", () => {
  const { trip, attachments } = fixture();
  const r = mergeAsChecklist(trip, attachments, "P", ["B", "C"]);
  const P = byId(trip, "P");
  P.subtasks.find(s => s.linkedCardId === "B").done = true;
  P.subtasks.find(s => s.fromCardId === "B").done = true;
  const u = unmergeCards(trip, attachments, "P", r.mergeId);
  assert.equal(u.ok, true);
  const B = byId(trip, "B");
  assert.equal(B.archived, false);
  assert.equal(B.completed, true, "mudança feita no item vale no cartão devolvido");
  assert.deepEqual(B.subtasks.map(s => [s.id, s.text, s.done]), [["b1", "Levar contrato", true]]);
  assert.equal(attachments.att_b.activityId, "B");
  assert.deepEqual(P.subtasks.map(s => s.id), ["p1"]);
  assert.deepEqual(P.tags, ["equipe"]);
  assert.equal(P.start, "2026-03-10", "datas voltam porque ninguém mexeu");
  assert.deepEqual(byId(trip, "X").relatedCardIds, ["B"]);
  assert.equal(B.mergedInto, undefined);
});

test("desfazer não mexe na data do principal se ela foi alterada depois", () => {
  const { trip, attachments } = fixture();
  const r = mergeAsChecklist(trip, attachments, "P", ["B"]);
  const P = byId(trip, "P");
  P.start = "2026-01-01"; P.end = "2026-01-01";
  unmergeCards(trip, attachments, "P", r.mergeId);
  assert.equal(P.start, "2026-01-01");
});

test("item vinculado apagado: o cartão volta para o Quadro", () => {
  const { trip, attachments } = fixture();
  mergeAsChecklist(trip, attachments, "P", ["B", "C"]);
  const P = byId(trip, "P");
  P.subtasks = P.subtasks.filter(s => s.linkedCardId !== "C");
  const out = releaseOrphans(trip, true);
  assert.deepEqual(out, ["C"]);
  assert.equal(byId(trip, "C").archived, false);
  assert.equal(byId(trip, "B").archived, true);
});

test("validações: principal inexistente, nada para unir, cartão já arquivado", () => {
  const { trip, attachments } = fixture();
  assert.equal(mergeAsChecklist(trip, attachments, "Z", ["B"]).error, "PRINCIPAL_NOT_FOUND");
  assert.equal(mergeAsChecklist(trip, attachments, "P", ["P"]).error, "NOTHING_TO_MERGE");
  byId(trip, "B").archived = true;
  assert.equal(mergeAsChecklist(trip, attachments, "P", ["B"]).error, "ABSORBED_NOT_FOUND");
});

test("v200: itemsOnly marca o principal como 'só os itens' e desfazer tira a marca", () => {
  const { trip, attachments } = fixture();
  const r = mergeAsChecklist(trip, attachments, "P", ["B", "C"], { itemsOnly: true });
  assert.equal(r.ok, true);
  assert.equal(byId(trip, "P").itemsOnly, true);
  const u = unmergeCards(trip, attachments, "P", r.mergeId);
  assert.equal(u.ok, true);
  assert.equal(byId(trip, "P").itemsOnly, undefined);
  // sem a opção, nada muda
  const f2 = fixture();
  mergeAsChecklist(f2.trip, f2.attachments, "P", ["B"]);
  assert.equal(byId(f2.trip, "P").itemsOnly, undefined);
});
