/* ==========================================================================
   v165 — Caderno de Reunião: modo seleção claro (celular e computador).
   - entra pelo menu da linha, pela margem ou por "Selecionar linhas";
   - contador "{n} selecionada(s)" em cima, Marcar todas e sair (X/Esc);
   - linha inteira tocável, sem abrir teclado (texto não editável no modo);
   - ações embaixo, desativadas sem seleção; no celular, extras em "Mais";
   - sai do modo depois de concluir a ação; 7 idiomas.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const js = read("app/meeting-notebook.js");
const css = read("app/notebook.css");

test("caderno: modo seleção com contador, barra de ações e saída", () => {
  assert.match(js, /function enterSel\(id\)/);
  assert.match(js, /function exitSel\(\)/);
  assert.match(js, /T\("nb\.selN", "\{n\} selecionada\(s\)"/);
  assert.match(js, /data-sa="all"/);
  assert.match(js, /data-sa="clear"/);
  assert.match(js, /contenteditable="\$\{N\.selMode \? "false" : "true"\}"/, "no modo seleção o teclado não abre");
  assert.match(js, /\["sel", "selAll", T\("nb\.a\.selectMore", "Selecionar várias linhas"\), \(\) => enterSel\(id\)\]/);
  assert.match(js, /if \(N\.selMode\) \{ \/\/ no modo seleção/, "tocar em qualquer parte da linha marca/desmarca");
  assert.match(js, /const dis = n \? "" : "disabled";/, "ações desativadas sem linha marcada");
  assert.match(js, /else if \(N\.selMode\) exitSel\(\)/, "Esc sai da seleção");
  assert.ok((js.match(/N\.selMode = false;/g) || []).length >= 4, "sai do modo depois das ações");
});

test("caderno: visual do modo seleção no celular (caixinha visível, extras em Mais)", () => {
  assert.match(css, /\.is-selmode \.nb-box \{ display: inline-grid;/);
  assert.match(css, /\.nb-sa-more \{ display: none; \}/);
  const mobile = css.slice(css.lastIndexOf("@media (max-width: 759px)"));
  assert.match(mobile, /\.nb-sa-x \{ display: none; \}/);
  assert.match(mobile, /\.nb-sa-more \{ display: flex; \}/);
});

test("caderno: textos novos da seleção nos 7 idiomas", () => {
  const keys = ["selExit", "selN", "selNone", "selHint", "selAllBtn", "selClearAll", "s.newCard", "s.check", "s.action", "s.note", "s.delete", "s.more"];
  for (const code of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const nb = JSON.parse(read(`app/locales/${code}.json`)).nb;
    for (const k of keys) assert.ok(k.split(".").reduce((o, p) => o && o[p], nb), `${code}: nb.${k}`);
  }
});
