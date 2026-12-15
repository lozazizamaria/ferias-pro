import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = p => fs.readFileSync(path.join(root, p), "utf8");
const require = createRequire(import.meta.url);

function loadPres() {
  const js = read("app/card-presentation.js");
  const win = { localStorage: { getItem: () => null, setItem() {} }, document: { querySelector: () => null }, MyPlanI18n: null };
  win.window = win;
  vm.runInNewContext(js, win);
  return win.MyPlanCardPresentation._design;
}

test("v177: IA faz todos os slides pedidos, confere o roteiro, mantém acentos e tem espaço para resposta longa", () => {
  const srv = read("server/server.js");
  const i = srv.indexOf('pathname === "/api/ai/card-presentation"');
  const block = srv.slice(i, i + 16000);
  assert.ok(block.includes("QUANTIDADE DE SLIDES") && block.includes("um slide por participante"));
  assert.ok(block.includes("CONFERÊNCIA OBRIGATÓRIA"));
  assert.ok(block.includes("Nunca remova acentos"));
  assert.ok(block.includes("rawSlides.slice(0, 60)"));
  assert.match(srv, /AI_LONG_OUTPUT = new Set\([^)]*"card-presentation"/);
});

test("v177: roteiro completo, dividido em partes com numeração contínua", () => {
  const D = loadPres();
  const deck = { slides: Array.from({ length: 23 }, (_, k) => ({ title: `Participante ${k + 1}`, items: [{ text: "Função", sub: [] }] })) };
  D.setDesign({ detail: "topics" });
  D.setDeck(deck, "um slide por participante");
  const slides = D.build();
  const agendas = slides.filter(s => s.kind === "agenda");
  const all = agendas.flatMap(a => a.bullets);
  assert.equal(all.length, 23, "todos os 23 no roteiro");
  assert.equal(agendas.length, 3);
  assert.equal(agendas[1].start, 10);
  assert.ok(agendas[0].title.endsWith("(1/3)"));
  assert.equal(slides.filter(s => s.kind === "content").length, 23);
});

test("v177: PDF com letras maiores e espaço entre tópicos; botão Gerar mostra que está carregando", () => {
  const js = read("app/card-presentation.js");
  assert.ok(js.includes("gapTopic") && js.includes("let f1 = Math.round(44 * BS)"));
  assert.ok(js.includes('cpd-spin') && js.includes('presd.generating') && js.includes('aria-busy'));
  assert.ok(js.includes("margin: 0 0 .85em"));
  for (const l of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const j = JSON.parse(read(`app/locales/${l}.json`));
    for (const k of ["presd.generating", "presd.generating_hint", "presd.count_note"]) assert.ok(j[k], `${l}.${k}`);
  }
});

test("v177: PowerPoint com espaço antes de cada tópico e roteiro numerado continuando", () => {
  const { buildPptxBuffer } = require("./ooxml.js");
  const z = [];
  buildPptxBuffer({ slides: [
    { kind: "cover", title: "A" },
    { kind: "agenda", start: 10, title: "Roteiro (2/2)", bullets: ["Onze"] },
    { kind: "content", title: "B", items: [{ text: "Um", sub: ["a"] }, { text: "Dois", sub: [] }] }
  ] }, f => { z.push(...f); return Buffer.from(""); });
  const s2 = z.find(f => f.name === "ppt/slides/slide2.xml").data.toString("utf8");
  assert.ok(s2.includes("11.  Onze"));
  const s3 = z.find(f => f.name === "ppt/slides/slide3.xml").data.toString("utf8");
  assert.ok(s3.includes("<a:spcBef>"), "espaço entre tópicos");
});

test("v177: apresentação salva no cartão sobrevive ao carregar o projeto (Pessoal e Profissional)", () => {
  assert.match(read("app/shared-utils.js"), /ENTERPRISE_DATA_KEYS = \[[^\]]*"cardPresentations"/);
  const js = read("app/card-presentation.js");
  for (const k of ["btnCardPresSave", "cardPresentations", "data-cps-open", "data-cps-del", "presd.save_changes"]) assert.ok(js.includes(k), k);
});

test("v177: editar slide — texto vira tópicos e subtópicos e o roteiro se refaz sozinho", () => {
  const js = read("app/card-presentation.js");
  const win = { localStorage: { getItem: () => null, setItem() {} }, document: { querySelector: () => null }, MyPlanI18n: null };
  win.window = win;
  vm.runInNewContext(js, win);
  const E = win.MyPlanCardPresentation._edit;
  const items = E.textToItems("Preparação\n- Instalações\n  Protocolos\n• Treinamento\n\nAeronave chase");
  assert.equal(items.length, 3);
  assert.deepEqual([...items[0].sub], ["Instalações", "Protocolos"]);
  assert.equal(items[1].text, "Treinamento");
  assert.ok(E.slideToText({ items: [{ text: "A", sub: ["b"] }] }).includes("- b"));
  E.set([{ kind: "cover", title: "Capa" }, { kind: "agenda", title: "Roteiro", bullets: ["velho"] }, { kind: "content", title: "Um", items: [] }, { kind: "content", title: "Dois", items: [] }]);
  const out = E.reflow();
  assert.deepEqual([...out.find(s => s.kind === "agenda").bullets], ["Um", "Dois"]);
  assert.equal(out[1].kind, "agenda");
  assert.ok(js.includes("#cardPresEditBody") || read("app/field-dictation.js").includes("#cardPresEditBody"));
  for (const l of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const j = JSON.parse(read(`app/locales/${l}.json`));
    for (const k of ["presd.save", "presd.edit_btn", "presd.edit_hint", "presd.saved_title", "presd.viewing"]) assert.ok(j[k], `${l}.${k}`);
  }
});
