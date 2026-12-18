/* ==========================================================================
   v211 — Seletor de datas blindado: cliques dentro dele não fecham painéis de
   filtros, menus em portal, submenus do checklist, popovers de cartões nem
   diálogos; se a âncora sumir, o popup fica parado (não pula).
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(ROOT_DIR, rel), "utf8");

test("seletor expõe owns() e isola os próprios cliques", () => {
  const p = read("app/date-range-picker.js");
  assert.match(p, /function owns\(target\)/);
  assert.match(p, /closest\("\.mdr-pop, \.mdr-backdrop"\)/);
  assert.match(p, /\["pointerdown", "mousedown", "click", "touchstart"\]\.forEach/);
  assert.match(p, /el\.addEventListener\(type, ev => ev\.stopPropagation\(\)\)/);
  assert.match(p, /root\.MyPlanDateRange = \{[^}]*owns/);
});

test("âncora oculta não faz o popup pular", () => {
  const p = read("app/date-range-picker.js");
  assert.match(p, /if \(cur\.anchor && el\.style\.top && \(!cur\.anchor\.isConnected \|\| \(r\.width === 0 && r\.height === 0\)\)\) return;/);
});

test("todos os 'clique fora = fechar' relevantes ignoram o seletor", () => {
  const guard = /MyPlanDateRange\?\.owns\?\.\(ev\.target\)/;
  const app = read("app/app.js");
  assert.equal((app.match(/MyPlanDateRange\?\.owns\?\.\(ev\.target\)/g) || []).length >= 2, true, "app.js: pointerdown global e click dos popovers");
  for (const f of ["app/portal-layer.js", "app/checklists.js", "app/card-relations.js", "app/pm-deps.js"]) {
    assert.match(read(f), guard, f);
  }
  assert.equal((read("app/checklists.js").match(/MyPlanDateRange\?\.owns\?\.\(ev\.target\)/g) || []).length, 2);
});
