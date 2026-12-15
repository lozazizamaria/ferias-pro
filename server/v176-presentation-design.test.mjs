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

test("v176: PowerPoint usa o tema (fundo, cores, fonte, o que aparece) e desenha tópicos com subtópicos", () => {
  const { buildPptxBuffer } = require("./ooxml.js");
  const zipped = [];
  const fakeZip = files => { zipped.push(...files); return Buffer.from("zip"); };
  buildPptxBuffer({
    title: "Teste", footerLeft: "Projeto",
    theme: { bg: "FFFFFF", title: "000000", text: "000000", accent: "000000", font: "Georgia", titleScale: 1.18, show: { footer: false, numbers: false, rules: false, accentBar: false, kicker: false } },
    slides: [
      { kind: "cover", title: "Capa", kicker: "K", subtitle: "Sub" },
      { kind: "agenda", title: "Roteiro", bullets: ["Objetivo", "Riscos"] },
      { kind: "content", title: "Riscos", items: [{ text: "Prazo apertado", sub: ["Entrega em 10/01", "Depende do fornecedor"] }] }
    ]
  }, fakeZip);
  const slide3 = zipped.find(f => f.name === "ppt/slides/slide3.xml").data.toString("utf8");
  assert.ok(slide3.includes("Prazo apertado") && slide3.includes("Depende do fornecedor"));
  assert.ok(slide3.includes('marL="685800"'), "subtópico recuado");
  assert.ok(slide3.includes('char="–"') && slide3.includes('char="•"'), "marcação antes de tópicos e subtópicos");
  assert.ok(slide3.includes('typeface="Georgia"'));
  assert.ok(!slide3.includes("Slide 3 / 3") && !slide3.includes("RodapeLeft"), "minimalista sem rodapé nem numeração");
  assert.ok(!slide3.includes('name="Linha"'), "sem linhas divisórias");
  // sem tema continua igual ao de antes
  const z2 = [];
  buildPptxBuffer({ slides: [{ kind: "cover", title: "A" }, { title: "B", bullets: ["x"] }] }, f => { z2.push(...f); return Buffer.from(""); });
  const s2 = z2.find(f => f.name === "ppt/slides/slide2.xml").data.toString("utf8");
  assert.ok(s2.includes('typeface="Arial"') && s2.includes("Slide 2 / 2") && s2.includes('name="Linha"'));
});

test("v176: IA recebe detalhe e instruções e devolve o roteiro de slides", () => {
  const srv = read("server/server.js");
  const i = srv.indexOf('pathname === "/api/ai/card-presentation"');
  const block = srv.slice(i, i + 14000);
  for (const k of ["detailed:", "medium:", "short:", "topics:", "auto:"]) assert.ok(block.includes(k), k);
  assert.ok(block.includes("body.instructions") && block.includes("deck: aiDeck"));
  assert.ok(block.includes("não invente"));
});

test("v176: painel com modelos (inclui minimalista branco/preto), detalhe, fontes, cores e o que aparece", () => {
  const js = read("app/card-presentation.js");
  const win = { localStorage: { getItem: () => null, setItem() {} }, document: { querySelector: () => null }, MyPlanI18n: null };
  win.window = win;
  vm.runInNewContext(js, win);
  const D = win.MyPlanCardPresentation._design;
  const P = D.PRESETS;
  assert.equal(P.minimal.bg, "#FFFFFF");
  assert.equal(P.minimal.text, "#000000");
  assert.equal(P.minimal.show.footer, false);
  for (const k of ["executive", "corporate", "dark", "elegant", "vibrant", "nature"]) assert.ok(P[k], k);
  D.setDesign({ ...JSON.parse(JSON.stringify(P.minimal)), preset: "minimal", titleScale: 1.18 });
  const th = D.themePayload();
  assert.equal(th.bg, "FFFFFF");
  assert.equal(th.title, "000000");
  assert.equal(th.show.rules, false);
  // slide com muitos tópicos é dividido em partes
  const parts = D.paginateDeckSlide({ title: "Riscos", items: Array.from({ length: 12 }, (_, i) => ({ text: `Tópico ${i}`, sub: ["a"] })) });
  assert.ok(parts.length >= 2 && parts[0].title.endsWith("(1/" + parts.length + ")"));
  for (const sel of ["#cardPresInstr", "data-cpd-detail", "data-cpd-preset", "data-cpd-show", "data-cpd-accent", 'data-cpd="font"', "themePayload()"]) assert.ok(js.includes(sel), sel);
  assert.ok(read("app/field-dictation.js").includes("#cardPresInstr"), "instruções podem ser ditadas");
});

test("v176: caixa de texto não passa da largura da coluna e textos nos 7 idiomas", () => {
  assert.ok(read("app/field-dictation.css").includes("textarea.fd-field { resize: vertical !important; max-width: 100% !important;"));
  for (const l of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const j = JSON.parse(read(`app/locales/${l}.json`));
    for (const k of ["presd.p_minimal", "presd.d_topics", "presd.instr_lbl", "presd.generate", "presd.s_agenda", "presd.no_deck"]) assert.ok(j[k], `${l}.${k}`);
    assert.ok(j["pres.modal_title"] && j.rs?.subtitle && j.fd?.mic, l);
  }
});

test("v176: WhatsApp do cartão abre direto (Web no computador, app no celular) e o menu fica dentro da janela do cartão", () => {
  const su = read("app/shared-utils.js");
  assert.ok(su.includes("https://web.whatsapp.com/send?") && su.includes("https://api.whatsapp.com/send?") && su.includes("openWhatsApp,"));
  const cs = read("app/card-share.js");
  assert.ok(cs.includes('anchor.closest?.("dialog[open]")') && cs.includes("MyPlanUtils.openWhatsApp"));
  for (const f of ["app/card-share.js", "app/app.js", "app/journey.js", "app/pro.js", "app/splitwise.js"]) assert.ok(!read(f).includes("wa.me/?text="), f);
});
