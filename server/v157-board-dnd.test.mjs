/* v157 — Quadro: arrastar cartões por ponteiro (mouse e toque), sem o arrasto nativo do navegador. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const pro = fs.readFileSync(new URL("../app/pro.js", import.meta.url), "utf8");
const css = fs.readFileSync(new URL("../app/styles.css", import.meta.url), "utf8");

test("quadro: cartões usam o arrasto por ponteiro, com rolagem automática e toque longo", () => {
  assert.match(pro, /function attachProCardSorter\(board, onDrop\)/);
  assert.match(pro, /attachProCardSorter\(board, moveCardToColumn\)/);
  assert.doesNotMatch(pro, /class="pro-card\$\{done \? " is-done" : ""\}" draggable="true"/, "sem draggable nativo nos cartões");
  assert.match(pro, /setInterval\(tick, 16\)/, "rolagem automática nas bordas");
  assert.match(pro, /setTimeout\(\(\) => \{ if \(pend\) begin/, "toque longo no celular");
  assert.match(css, /\.pro-card-ghost\s*\{/);
  assert.match(css, /\.pro-card\.is-drag-source/);
});
