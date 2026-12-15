import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = p => fs.readFileSync(path.join(root, p), "utf8");

test("v178: arrastar slide muda a ordem e o roteiro acompanha", () => {
  const js = read("app/card-presentation.js");
  const win = { localStorage: { getItem: () => null, setItem() {} }, document: { querySelector: () => null }, MyPlanI18n: null };
  win.window = win;
  vm.runInNewContext(js, win);
  const E = win.MyPlanCardPresentation._edit;
  E.set([{ kind: "cover", title: "Capa" }, { kind: "agenda", title: "Roteiro", bullets: [] }, { kind: "content", title: "A", items: [] }, { kind: "content", title: "B", items: [] }, { kind: "content", title: "C", items: [] }]);
  E.move(4, 2); // C vai para antes de A
  const out = E.get();
  assert.deepEqual(out.map(s => s.title), ["Capa", "Roteiro", "C", "A", "B"]);
  assert.deepEqual([...out[1].bullets], ["C", "A", "B"]);
  assert.ok(js.includes("cp-thumb-grip") && js.includes("pointerdown") && js.includes("altKey"));
  for (const l of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const j = JSON.parse(read(`app/locales/${l}.json`));
    assert.ok(j["presd.reordered"] && j["presd.drag_hint"], l);
  }
});
