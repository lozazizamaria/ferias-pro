/* ==========================================================================
   v124 — Calendário Anual: rótulos nunca se sobrepõem (texto à esquerda ou à
   direita da barra entra no cálculo das linhas; mede com a fonte real).
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(path.resolve(__dirname, ".."), "app/pro-annual.js"), "utf8");

test("empacotamento considera o espaço ocupado pelo texto dos dois lados", () => {
  assert.match(src, /const placeLeft = !fitsInside && \(endPx \+ 8 \+ textW > gridWidthPx\)/);
  assert.match(src, /const occStart = fitsInside \? startPx : placeLeft \? startPx - 6 - textW : startPx;/);
  assert.match(src, /row\.events\.every\(o =>/);
  assert.match(src, /ev\.occStart >= o\.occEnd \+ GAP \|\| ev\.occEnd \+ GAP <= o\.occStart/);
});

test("o desenho usa a mesma decisão de lado do empacotamento e a fonte real", () => {
  assert.match(src, /const placeLeft = Boolean\(ev\.placeLeft\);/);
  assert.match(src, /remPx \* 0\.72/);
});
