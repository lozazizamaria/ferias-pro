import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { linkedGroup, mergeCards, unmergeCards } = require("./card-merge.js");

function fixture() {
  const trip = {
    id: "t1", revision: 1, data: {
      activities: [
        { id: "A", name: "Principal", notes: "nota A", subtasks: [{ id: "s1", text: "x", done: true }], minutes: [{ id: "m1", title: "ata A" }], tags: ["fin"], attachments: [{ id: "att_a", fileName: "a.pdf" }], relatedCardIds: ["B"], start: "", priority: "" },
        { id: "B", name: "Secundário", notes: "nota B", subtasks: [{ id: "s2", text: "y", done: false }], minutes: [{ id: "m2", title: "ata B" }], tags: ["fin", "viagem"], attachments: [{ id: "att_b", fileName: "b.png" }], relatedCardIds: ["A", "C"], start: "2026-05-01", priority: "alta" },
        { id: "C", name: "Terceiro", notes: "", subtasks: [], minutes: [], tags: [], attachments: [], relatedCardIds: ["B"] },
        { id: "D", name: "Sem vínculo", relatedCardIds: [] },
      ],
    },
  };
  const attachments = {
    att_a: { id: "att_a", activityId: "A" },
    att_b: { id: "att_b", activityId: "B" },
  };
  return { trip, attachments };
}

test("linkedGroup segue o grupo de vínculos e ignora cartões sem vínculo", () => {
  const { trip } = fixture();
  const ids = linkedGroup(trip.data.activities, "A").map(a => a.id).sort();
  assert.deepEqual(ids, ["A", "B", "C"]);
  assert.deepEqual(linkedGroup(trip.data.activities, "D").map(a => a.id), ["D"]);
});

test("merge move notas, atas, checklist, tags e anexos para o principal e arquiva os absorvidos", () => {
  const { trip, attachments } = fixture();
  const r = mergeCards(trip, attachments, "A", ["B", "C"]);
  assert.equal(r.ok, true);
  const A = trip.data.activities.find(a => a.id === "A");
  const B = trip.data.activities.find(a => a.id === "B");
  const C = trip.data.activities.find(a => a.id === "C");
  assert.deepEqual(A.subtasks.map(s => [s.id, s.done]), [["s1", true], ["s2", false]]);
  assert.deepEqual(A.minutes.map(m => m.id), ["m1", "m2"]);
  assert.deepEqual(A.tags, ["fin", "viagem"]);
  assert.deepEqual(A.attachments.map(x => x.id), ["att_a", "att_b"]);
  assert.equal(attachments.att_b.activityId, "A");
  assert.match(A.notes, /nota A/);
  assert.match(A.notes, /## Secundário\nnota B/);
  assert.equal(A.start, "2026-05-01", "campo vazio do principal é preenchido");
  assert.equal(A.priority, "alta");
  assert.equal(B.archived, true);
  assert.equal(B.mergedInto, "A");
  assert.equal(C.archived, true);
  assert.equal(B.subtasks.length, 0, "absorvido fica sem dados ativos");
  assert.ok(A.relatedCardIds.includes("C") === false, "principal não aponta para si nem para absorvidos");
});

test("terceiros que apontavam para um absorvido passam a apontar para o principal", () => {
  const trip = { id: "t2", data: { activities: [
    { id: "P", name: "P", relatedCardIds: ["X"] },
    { id: "X", name: "X", relatedCardIds: ["Q"] },
    { id: "Q", name: "Q", relatedCardIds: ["X"] },
  ] } };
  const r = mergeCards(trip, {}, "P", ["Q"]);
  assert.equal(r.ok, true);
  const Xc = trip.data.activities.find(a => a.id === "X");
  assert.deepEqual(Xc.relatedCardIds, ["P"], "X deixa de apontar para o absorvido Q e passa a apontar para P");
  // desfazer devolve X ao cartão Q
  const u = unmergeCards(trip, {}, "P", r.mergeId);
  assert.equal(u.ok, true);
  assert.deepEqual(trip.data.activities.find(a => a.id === "X").relatedCardIds, ["Q"]);
});

test("não aceita principal arquivado, lista vazia ou absorvido inexistente", () => {
  const { trip, attachments } = fixture();
  assert.equal(mergeCards(trip, attachments, "A", []).error, "NOTHING_TO_MERGE");
  assert.equal(mergeCards(trip, attachments, "A", ["ZZZ"]).error, "ABSORBED_NOT_FOUND");
  assert.equal(mergeCards(trip, attachments, "NOPE", ["B"]).error, "PRINCIPAL_NOT_FOUND");
});

test("desfazer a fusão restaura os cartões de origem e os anexos", () => {
  const { trip, attachments } = fixture();
  const before = JSON.stringify(trip.data.activities.map(a => ({ id: a.id, notes: a.notes, tags: a.tags, subtasks: a.subtasks, minutes: a.minutes, attachments: a.attachments })));
  const r = mergeCards(trip, attachments, "A", ["B", "C"]);
  const u = unmergeCards(trip, attachments, "A", r.mergeId);
  assert.equal(u.ok, true);
  const B = trip.data.activities.find(a => a.id === "B");
  const A = trip.data.activities.find(a => a.id === "A");
  assert.equal(B.archived, false);
  assert.equal(B.mergedInto, undefined);
  assert.equal(attachments.att_b.activityId, "B");
  assert.equal(attachments.att_a.activityId, "A");
  assert.equal(A.notes, "nota A");
  assert.deepEqual(A.subtasks.map(s => s.id), ["s1"]);
  assert.deepEqual(A.minutes.map(m => m.id), ["m1"]);
  assert.deepEqual(A.tags, ["fin"]);
  const after = JSON.stringify(trip.data.activities.map(a => ({ id: a.id, notes: a.notes, tags: a.tags, subtasks: a.subtasks, minutes: a.minutes, attachments: a.attachments })));
  assert.equal(after, before);
});
