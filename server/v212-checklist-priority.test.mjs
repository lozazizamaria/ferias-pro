/* ==========================================================================
   v212 — Prioridade dos itens de checklist: por padrão herda a do cartão;
   pode ser trocada manualmente (prioManual). Legado: Alta/Baixa contam como
   manuais; "Média" antiga (padrão de criação) passa a herdar.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(ROOT_DIR, rel), "utf8");
const require = createRequire(import.meta.url);
const U = require(path.join(ROOT_DIR, "app/shared-utils.js"));

test("item sem prioridade herda a do cartão", () => {
  assert.equal(U.checklistItemPrio({ text: "a" }, "Alta"), "Alta");
  assert.equal(U.checklistItemPrio({ text: "a" }, "Baixa"), "Baixa");
  assert.equal(U.checklistItemPrio({ text: "a" }, undefined), "Média");
});

test("prioridade manual vale sobre a do cartão (inclusive Média escolhida)", () => {
  const st = { text: "a" };
  U.setChecklistItemPrio(st, "Média");
  assert.equal(st.prioManual, true);
  assert.equal(U.checklistItemPrio(st, "Alta"), "Média");
  U.setChecklistItemPrio(st, "Baixa");
  assert.equal(U.checklistItemPrio(st, "Alta"), "Baixa");
  U.setChecklistItemPrio(st, "");
  assert.equal(st.prio, undefined);
  assert.equal(st.prioManual, undefined);
  assert.equal(U.checklistItemPrio(st, "Alta"), "Alta");
});

test("legado: Alta/Baixa gravadas contam como manuais; Média antiga herda", () => {
  assert.equal(U.checklistItemPrio({ prio: "Alta" }, "Baixa"), "Alta");
  assert.equal(U.checklistItemPrio({ prio: "Baixa" }, "Alta"), "Baixa");
  assert.equal(U.checklistItemPrio({ prio: "Média" }, "Alta"), "Alta");
  assert.equal(U.isChecklistPrioManual({ prio: "Média" }), false);
  assert.equal(U.isChecklistPrioManual({ prio: "Média", prioManual: true }), true);
});

test("menu Checklist e opções do item usam a prioridade efetiva e permitem 'Do cartão'", () => {
  const c = read("app/checklists.js");
  assert.match(c, /prio: itemPrio\(st, card\.priority\),/);
  assert.match(c, /prioInherited: !isPrioManual\(st\),/);
  assert.match(c, /\$\{prioSelectOpen\(e, idx, prioClass\(e\.prio\)\)\}/);
  assert.equal((c.match(/\$\{prioSelectOpen\(e, idx, prioClass\(e\.prio\)\)\}/g) || []).length, 2, "tabela e celular");
  assert.match(c, /setItemPrio\(entry\.subtask, sel\.value\)/);
  assert.match(c, /data-som-prio=""/);
  assert.match(c, /el\.querySelectorAll\("\[data-som-prio\]"\)/);
  assert.match(read("app/pro.js"), /cardPrio: \$\("#pc-priority"\)\?\.value \|\| "Média"/);
});

test("criação de itens não grava mais 'Média' fixa e o carregamento não força Média", () => {
  assert.doesNotMatch(read("app/pro.js"), /prio: \["Alta", "Média", "Baixa"\]\.includes\(st\?\.prio\) \? st\.prio : "Média"/);
  assert.doesNotMatch(read("app/pro.js"), /text: ch\.addChk\.slice\(0, 200\), done: false, prio: "Média"/);
  assert.doesNotMatch(read("app/bizagi-core.js"), /done: Boolean\(n\.done\), prio: "Média"/);
  assert.doesNotMatch(read("app/pm-templates.js"), /done: false, prio: "Média", order: j/);
  assert.doesNotMatch(read("app/trello-import.js"), /done: it\.state === "complete", prio: "Média"/);
});

test("novas chaves chkOpt.prio* nos 7 idiomas", () => {
  for (const lang of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const d = JSON.parse(read(`app/locales/${lang}.json`));
    for (const k of ["prio", "prioCard", "prioHigh", "prioMedium", "prioLow", "prioInheritedHint", "prioOwnHint", "prioSaved"]) {
      assert.equal(typeof d.chkOpt[k], "string", `${lang}: chkOpt.${k}`);
    }
    assert.match(d.chkOpt.prioCard, /\{p\}/, `${lang}: placeholder {p}`);
  }
});
