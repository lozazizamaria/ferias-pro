/* v155 — Mapa Mental: motor (criação, layout, edição, conversões) e rota de IA. */
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const M = require("../app/mindmap-core.js");
const Billing = require("./billing.js");
const Route = require("./mindmap.js");

const CARDS = [
  { id: "c1", name: "Montar palco", type: "Tarefa", columnId: "k1", tags: ["Evento"], assignees: [{ name: "Ana" }], subtasks: [{ id: "s1", text: "Comprar madeira" }, { id: "s2", text: "Contratar equipe" }], notes: "Palco 6x4.\nPrecisa de cobertura." },
  { id: "c2", name: "Som e luz", type: "Compra", columnId: "k2", tags: ["Evento", "Fornecedor"], subtasks: [] },
  { id: "c3", name: "Convites", type: "Tarefa", columnId: "k1", subtasks: [{ id: "s3", text: "Lista de convidados", done: true }] }
];
const COLS = [{ id: "k1", title: "A fazer" }, { id: "k2", title: "Feito" }];

test("mindmap: mapa de 1 cartão traz checklist vinculado, observações, responsáveis", () => {
  const m = M.fromCard(CARDS[0]);
  assert.equal(m.root.text, "Montar palco");
  assert.equal(m.root.cardId, "c1");
  const [chk, notes, people] = m.root.children;
  assert.deepEqual(chk.children.map(n => [n.text, n.cardId, n.subtaskId]), [["Comprar madeira", "c1", "s1"], ["Contratar equipe", "c1", "s2"]]);
  assert.deepEqual(notes.children.map(n => n.text), ["Palco 6x4.", "Precisa de cobertura."]);
  assert.deepEqual(people.children.map(n => n.text), ["Ana"]);
});

test("mindmap: vários cartões agrupados por lista, tipo e etiqueta; modo checklist pula cartões sem itens", () => {
  const byCol = M.fromCards(CARDS, { title: "Evento", groupBy: "column", columns: COLS, checklist: true });
  assert.deepEqual(byCol.root.children.map(g => [g.text, g.children.map(c => c.text)]), [["A fazer", ["Montar palco", "Convites"]], ["Feito", ["Som e luz"]]]);
  assert.equal(byCol.root.children[0].children[0].children.length, 2, "itens do checklist como sub-ramos");
  const byTag = M.fromCards(CARDS, { groupBy: "tag", labels: { other: "Outros" } });
  assert.deepEqual(byTag.root.children.map(g => [g.text, g.children.length]), [["Evento", 2], ["Fornecedor", 1], ["Outros", 1]]);
  const chk = M.fromCards(CARDS, { onlyChecklist: true });
  assert.equal(chk.source, "checklist");
  assert.deepEqual(chk.root.children.map(c => c.text), ["Montar palco", "Convites"]);
});

test("mindmap: layout bilateral equilibra os lados e respeita recolhidos", () => {
  const m = M.newMap("Centro");
  for (let i = 0; i < 6; i++) M.addChild(m.root, m.root.id, `Ramo ${i}`);
  const lay = M.layout(m.root, () => ({ w: 100, h: 30 }));
  const sides = m.root.children.map(c => lay.nodes.get(c.id).side);
  assert.equal(sides.filter(s => s > 0).length, 3);
  assert.equal(sides.filter(s => s < 0).length, 3);
  M.addChild(m.root, m.root.children[0].id, "Filho escondido");
  m.root.children[0].collapsed = true;
  const lay2 = M.layout(m.root, () => ({ w: 100, h: 30 }));
  assert.equal(lay2.nodes.has(m.root.children[0].children[0].id), false);
  const one = M.layout(m.root, () => ({ w: 100, h: 30 }), { oneSide: true });
  assert.ok(m.root.children.every(c => one.nodes.get(c.id).side === 1));
});

test("mindmap: mover não permite colocar um ramo dentro dele mesmo; excluir não remove o tema central", () => {
  const m = M.newMap("Centro");
  const a = M.addChild(m.root, m.root.id, "A");
  const b = M.addChild(m.root, a.id, "B");
  assert.equal(M.moveNode(m.root, a.id, b.id), false);
  const c = M.addChild(m.root, m.root.id, "C");
  assert.equal(M.moveNode(m.root, b.id, c.id), true);
  assert.equal(M.findNode(m.root, b.id).parent.id, c.id);
  assert.equal(M.removeNode(m.root, m.root.id), null);
  assert.equal(M.branchColor(m.root, b.id), M.PALETTE[1], "herda a cor do ramo de 1º nível");
});

test("mindmap: ramos viram cartões (netos = checklist) e itens de checklist sem duplicar", () => {
  const m = M.newMap("Plano");
  const fase = M.addChild(m.root, m.root.id, "Fase 1");
  const t1 = M.addChild(m.root, fase.id, "Reservar local");
  M.addChild(m.root, t1.id, "Pedir orçamento");
  M.addChild(m.root, fase.id, "Divulgar");
  let n = 0;
  const res = M.branchToCards(fase, () => `id${++n}`, { columnId: "k1" });
  assert.equal(res.cards.length, 2);
  assert.equal(res.cards[0].name, "Reservar local");
  assert.equal(res.cards[0].columnId, "k1");
  assert.deepEqual(res.cards[0].subtasks.map(s => s.text), ["Pedir orçamento"]);
  const st = M.branchToSubtasks(fase, [{ text: "divulgar" }], () => `s${++n}`);
  assert.deepEqual(st.subtasks.map(s => s.text), ["Reservar local"], "ignora item que já existe (sem diferenciar maiúsculas)");
});

test("mindmap: sanitização limita blocos, corrige ids repetidos e aceita formato da IA", () => {
  const big = { title: "X", root: { text: "Centro", children: Array.from({ length: 900 }, (_, i) => ({ id: "dup", label: `n${i}` })) } };
  const m = M.sanitizeMap(big);
  assert.equal(M.countNodes(m.root), M.MAX_NODES);
  const ids = new Set();
  M.walk(m.root, x => { assert.ok(!ids.has(x.id)); ids.add(x.id); });
  assert.equal(m.root.children[0].text, "n0", "aceita 'label' como texto");
  assert.equal(M.sanitizeMap({ title: "Só título" }).root.text, "Só título");
});

test("mindmap: rota de IA cobra como 'mindmap', exige chave e devolve mapa saneado", async () => {
  assert.equal(Billing.aiActionFor("POST", "/api/mindmap/generate-ai"), "mindmap");
  assert.ok(Billing.defaultConfig().aiCosts.mindmap > 0);
  const sent = [];
  const mk = (opts = {}) => Route.install({
    getAuthUser: () => ({ user: { id: "u1", name: "Ana" } }),
    sendJson: (res, status, body) => sent.push({ status, body }),
    readBody: async () => opts.body || {},
    getEffectiveCredentials: () => ({ geminiKey: opts.key || "" }),
    callGeminiJSON: async (key, parts) => { opts.parts = parts; return { title: "Lançamento", root: { text: "Lançamento", children: [{ text: "Imprensa", children: [{ text: "Release" }] }] } }; },
    resolveRequestLang: () => "pt-BR",
    withAiLanguageDirective: p => p,
    checkRateLimit: () => ({ allowed: true }),
    getDb: () => ({ trips: {} }),
    getTripAccess: () => true
  });
  const req = { method: "POST" };
  assert.equal(await mk().handle(req, {}, "/api/outra"), false);
  await mk().handle(req, {}, "/api/mindmap/generate-ai");
  assert.equal(sent.at(-1).status, 412);
  await mk({ key: "k", body: {} }).handle(req, {}, "/api/mindmap/generate-ai");
  assert.equal(sent.at(-1).status, 400, "sem ideia nem arquivo");
  const o = { key: "k", body: { sources: [{ kind: "text", name: "ideia", text: "lançar produto" }] } };
  await mk(o).handle(req, {}, "/api/mindmap/generate-ai");
  const last = sent.at(-1);
  assert.equal(last.status, 200);
  assert.equal(last.body.map.source, "ai");
  assert.equal(last.body.map.root.children[0].children[0].text, "Release");
  assert.ok(o.parts.some(p => /lançar produto/.test(p.text || "")));
});

test("mindmap: data.mindmaps sobrevive à migração/normalização do projeto", () => {
  const Utils = require("../app/shared-utils.js");
  assert.ok(Utils.ENTERPRISE_DATA_KEYS.includes("mindmaps"));
  const out = Utils.carryEnterpriseKeys({ mindmaps: [{ id: "mm1", root: { text: "X" } }] }, {});
  assert.equal(out.mindmaps[0].id, "mm1");
});
