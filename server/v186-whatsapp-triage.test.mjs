import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Triage = require("./whatsapp-triage.js");

test("menu tem as opções obrigatórias; Descartar é sempre o 0", () => {
  const opts = Triage.menuOptions("pt-BR", { hasLinks: false });
  assert.deepEqual(opts.map(o => o.key), ["wait", "ata", "create", "attach", "link", "split", "summary", "write", "cancel"]);
  assert.deepEqual(opts.map(o => o.n), [1, 2, 3, 4, 5, 6, 7, 8, 0]);
  const txt = Triage.renderMenu("pt-BR", opts);
  assert.match(txt, /^\*O que você quer fazer\?\* Responda só com o número\./);
  assert.match(txt, /\n\*0\.\* Descartar tudo$/);
});

test("unificar aparece só quando há cartões vinculados", () => {
  assert.equal(Triage.menuOptions("en-US", { hasLinks: false }).some(o => o.key === "unify"), false);
  assert.equal(Triage.menuOptions("en-US", { hasLinks: true }).some(o => o.key === "unify"), true);
});

test("escolha pelo número devolve a ação; número inexistente não devolve nada", () => {
  const opts = Triage.menuOptions("pt-BR", { hasLinks: true });
  assert.equal(Triage.pickAction(opts, "1"), "wait");
  assert.equal(Triage.pickAction(opts, "2."), "ata");
  assert.equal(Triage.pickAction(opts, "*3*"), "create");
  assert.equal(Triage.pickAction(opts, "0"), "cancel");
  assert.equal(Triage.pickAction(opts, "10"), null);
  assert.equal(Triage.pickAction(opts, "criar um cartão"), null);
  assert.equal(Triage.pickAction(opts, "2 cartões"), null);
});

test("palavras para ver as opções e para descartar", () => {
  ["pronto", "Pode seguir", "terminei!", "fim", "opções", "menu"].forEach(t => assert.equal(Triage.isReady(t), true, t));
  assert.equal(Triage.isReady("quero um cartão"), false);
  assert.equal(Triage.isCancel("cancelar"), true);
  assert.equal(Triage.isCancel("2"), false);
});

test("resumo do pacote conta por tipo e soma a duração dos áudios", () => {
  const items = [{ kind: "audio", seconds: 65 }, { kind: "audio", seconds: 35 }, { kind: "text" }, { kind: "document" }];
  assert.equal(Triage.describeItems("pt-BR", items), "*2 áudios* (1:40) · *1 mensagem* · *1 arquivo*");
  const s = Triage.renderStatus("pt-BR", { newItems: items.slice(1, 2), allItems: items, options: Triage.menuOptions("pt-BR") });
  assert.match(s, /^Recebi \*1 áudio\* \(0:35\)\.\nNo pacote até agora: \*2 áudios\* \(1:40\)/);
});

test("pacote fica no objeto do banco, expira e avisa para limpar arquivos", () => {
  let t = 1000;
  const bag = {};
  const dropped = [];
  const store = Triage.createTriageStore(() => bag, () => t, p => dropped.push(p.key));
  const p = store.open("k");
  store.add(p, { kind: "text", text: "x" });
  assert.equal(bag.k.items.length, 1, "gravado no banco");
  const again = Triage.createTriageStore(() => bag, () => t);
  assert.ok(again.get("k"), "outro processo (reinício) enxerga o mesmo pacote");
  t += Triage.TTL_MS + 1;
  assert.equal(store.get("k"), null);
  assert.deepEqual(dropped, ["k"]);
});

test("cartões mais relevantes primeiro; busca por parte do nome", () => {
  const cards = [
    { name: "Férias em Lisboa", notes: "", updatedAt: 9 },
    { name: "Radar Elbit no Link BR2", notes: "", updatedAt: 1 },
    { name: "Compras", notes: "radar novo", updatedAt: 5 }
  ];
  assert.deepEqual(Triage.rankCards(cards, "conversa sobre o radar da Elbit").map(c => c.name), ["Radar Elbit no Link BR2", "Compras", "Férias em Lisboa"]);
  assert.deepEqual(Triage.searchCards(cards, "lisb").map(c => c.name), ["Férias em Lisboa"]);
});

test("conteúdo do cartão guarda textos e transcrições completos, na ordem", () => {
  const blocks = Triage.contentBlocks("pt-BR", [
    { kind: "text", text: "primeiro" },
    { kind: "audio", seconds: 42, transcript: "fala completa" },
    { kind: "document", fileName: "plano.xlsx", readable: false, file: "f1" }
  ]);
  assert.deepEqual(blocks.map(b => b.label), ["Mensagem 1", "Áudio 1 · 0:42", "Arquivo 1 · plano.xlsx"]);
  const sec = Triage.contentSection("pt-BR", blocks, "16/12/2026 22:47");
  assert.match(sec, /Conteúdo recebido pelo WhatsApp \(16\/12\/2026 22:47\)/);
  assert.match(sec, /\[Áudio 1 · 0:42\]\nfala completa/);
  assert.match(sec, /anexado ao cartão/);
});

test("todos os idiomas têm todos os textos e rótulos", () => {
  const base = Triage.T["pt-BR"];
  const keys = Object.keys(base).filter(k => typeof base[k] === "string");
  for (const lang of Triage.LANGS) {
    const t = Triage.T[lang];
    assert.ok(t, lang);
    keys.forEach(k => assert.ok(t[k] && String(t[k]).length > 0, `${lang}.${k}`));
    Object.keys(base.labels).forEach(k => assert.ok(t.labels[k], `${lang}.labels.${k}`));
    Object.keys(base.ataHeads).forEach(k => assert.ok(t.ataHeads[k], `${lang}.ataHeads.${k}`));
    Object.keys(base.kinds).forEach(k => assert.equal(t.kinds[k].length, 2, `${lang}.kinds.${k}`));
    Object.keys(base.blockLabels).forEach(k => assert.ok(t.blockLabels[k], `${lang}.blockLabels.${k}`));
  }
});

test("idioma desconhecido cai no inglês", () => {
  assert.equal(Triage.normLang("xx"), "en-US");
  assert.equal(Triage.normLang("pt"), "pt-BR");
  assert.equal(Triage.normLang("zh_CN"), "zh-CN");
});
