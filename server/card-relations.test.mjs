import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const rel = require("../app/card-relations.js");

test("normalizeRelatedIds deduplica, limpa vazios e remove auto-referência", () => {
  const out = rel.normalizeRelatedIds(["  b ", "a", "", null, "b", "c", "a"], "a");
  assert.deepEqual(out, ["b", "c"]);
});

test("syncBidirectionalLinks adiciona e remove vínculos nos cartões de destino mantendo simetria", () => {
  const a = { id: "a", name: "Card A", relatedCardIds: ["b", "c"] };
  const b = { id: "b", name: "Card B", relatedCardIds: [] };
  const c = { id: "c", name: "Card C", relatedCardIds: ["x"] };
  const d = { id: "d", name: "Card D", relatedCardIds: ["a"] };
  const pool = [a, b, c, d];

  // A antes tinha [d], agora tem [b, c]
  const res = rel.syncBidirectionalLinks(pool, "a", ["d"], ["b", "c"]);

  assert.deepEqual(b.relatedCardIds, ["a"]);
  assert.deepEqual(c.relatedCardIds, ["x", "a"]);
  assert.deepEqual(d.relatedCardIds, []);
  assert.deepEqual(res.touchedIds.sort(), ["b", "c", "d"]);
});

test("syncBidirectionalLinks é idempotente e ignora auto-referência e IDs inexistentes", () => {
  const a = { id: "a", name: "Card A", relatedCardIds: ["a", "b", "missing"] };
  const b = { id: "b", name: "Card B", relatedCardIds: ["a"] };
  const pool = [a, b];

  const res = rel.syncBidirectionalLinks(pool, "a", [], ["a", "b", "missing"]);
  assert.deepEqual(b.relatedCardIds, ["a"]);
  assert.deepEqual(res.touchedIds, []);
});

test("removeCardFromAllRelations limpa referências órfãs quando um cartão é excluído", () => {
  const a = { id: "a", relatedCardIds: ["b", "del", "c"] };
  const b = { id: "b", relatedCardIds: ["a"] };
  const c = { id: "c", relatedCardIds: ["del"] };
  const pool = [a, b, c];

  const res = rel.removeCardFromAllRelations(pool, "del");
  assert.deepEqual(a.relatedCardIds, ["b", "c"]);
  assert.deepEqual(b.relatedCardIds, ["a"]);
  assert.deepEqual(c.relatedCardIds, []);
  assert.deepEqual(res.touchedIds, ["a", "c"]);
});

test("resolveRelatedCards e getRelatedSearchText resolvem títulos/tipos reais e ignoram órfãos", () => {
  const a = { id: "a", name: "Reunião Kickoff", type: "Reunião", relatedCardIds: ["b", "gone"] };
  const b = { id: "b", name: "Contrato Fornecedor", type: "Contrato", relatedCardIds: ["a"] };
  const pool = [a, b];

  const resolved = rel.resolveRelatedCards(a, pool);
  assert.equal(resolved.length, 1);
  assert.equal(resolved[0].id, "b");

  const searchTxt = rel.getRelatedSearchText(a, pool);
  assert.match(searchTxt, /Contrato Fornecedor/);
  assert.match(searchTxt, /Contrato/);
});
