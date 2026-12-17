/* ==========================================================================
   v121 — Bizagi Pro: painel lateral recolhível, estúdio na altura toda,
   tamanho/fonte do texto (fluxo inteiro ou por elemento), cores do fluxo,
   simulação com setas ← →, barra ocultável, tempo do modo automático,
   gravação em MP4 e geração de cartões (um por passo com dependências
   editáveis, ou o fluxo inteiro em um cartão com Checklist).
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
const K = require(path.join(ROOT_DIR, "app/bizagi-core.js"));
const LANGS = ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"];

function baseDiagram() {
  return K.createDiagram({ title: "Fluxo", poolName: "Fluxo", laneName: "Raia", startLabel: "Início", taskLabel: "Tarefa", author: "t" });
}

test("core: fonte do fluxo, estilo por elemento e paleta são saneados", () => {
  const d = baseDiagram();
  d.fontScale = 9; d.font = "comic"; d.palette = { task: { fill: "#ff0000", stroke: "javascript:alert(1)" }, bogus: { fill: "#000000" } };
  d.nodes[1].style = { fontSize: 200, font: "mono", bold: true };
  d.nodes[1].simSec = 9999;
  d.sim = { mode: "total", total: 1, each: 99 };
  const s = K.sanitizeDiagram(d);
  assert.equal(s.fontScale, 2.5);
  assert.equal(s.font, undefined);
  assert.equal(s.palette.task.fill.toUpperCase(), "#FF0000");
  assert.equal(s.palette.task.stroke, undefined);
  assert.equal(s.palette.bogus, undefined);
  const st = s.nodes.find(n => n.style && n.style.font).style;
  assert.equal(st.fontSize, 48);
  assert.equal(st.font, "mono");
  assert.equal(st.bold, true);
  assert.equal(s.nodes.find(n => n.simSec).simSec, 600);
  assert.deepEqual(s.sim, { mode: "total", each: 60, total: 2 });
});

test("core: paleta do fluxo muda a cor-padrão, estilo do elemento continua vencendo", () => {
  const d = K.sanitizeDiagram(baseDiagram());
  const task = d.nodes.find(n => n.type === "task");
  const base = K.effectiveStyle(d, "node", task, "light");
  d.palette = { task: { fill: "#123456" } };
  assert.equal(K.effectiveStyle(d, "node", task, "light").fill.toUpperCase(), "#123456");
  assert.notEqual(base.fill.toUpperCase(), "#123456");
  task.style = { fill: "#ABCDEF" };
  assert.equal(K.effectiveStyle(d, "node", task, "light").fill.toUpperCase(), "#ABCDEF");
  assert.ok(K.PALETTE_KEYS.includes("sim") && K.PALETTE_KEYS.includes("edge"));
  assert.equal(K.paletteKeyOf("node", task), "task");
});

test("editor: painel recolhível, simulação com setas, gravação e cartões", () => {
  const js = read("app/bizagi-pro.js");
  for (const fn of ["toggleInspectorPanel", "fitStudioHeight", "appearanceSection", "openColorsDialog", "simBack", "simDelayMs", "setSimBarHidden", "openSimTiming", "startRecording", "stopRecording", "pickVideoMime", "materializeSingle", "newFlowCard"]) {
    assert.match(js, new RegExp(`function ${fn}\\(`), fn);
  }
  assert.match(js, /k === "arrowright"\) \{ e\.preventDefault\(\); simAdvance\(\)/);
  assert.match(js, /k === "arrowleft"\) \{ e\.preventDefault\(\); simBack\(\)/);
  assert.match(js, /video\/mp4;codecs=avc1/);
  assert.match(js, /captureStream\(30\)/);
  assert.match(js, /data-act="blankCard"/);
  assert.match(js, /data-mode="single"/);
  assert.match(js, /\["FS", "SS", "FF"\]\.includes\(c\.type\)/);
  assert.match(js, /myplan-bz-insp-collapsed/);
  const css = read("app/bizagi-pro.css");
  assert.match(css, /\.bz-studio\.insp-collapsed:not\(\.bz-fullscreen\) \.bz-body/);
  assert.match(css, /\.bz-sim-tb \.bz-sim-mini-btn/);
  assert.match(css, /\.bz-inspector \{ grid-template-columns: minmax\(0, 1fr\); overflow-x: hidden; \}/);
});

test("i18n: todas as chaves bizagi.* usadas no editor existem nos 7 idiomas", () => {
  const js = read("app/bizagi-pro.js");
  const keys = new Set([...js.matchAll(/\bT\("(bizagi\.[\w.]+)"/g)].map(m => m[1]));
  assert.ok(keys.size > 200);
  for (const lang of LANGS) {
    const j = JSON.parse(read(`app/locales/${lang}.json`));
    const missing = [...keys].filter(k => k.split(".").reduce((o, p) => (o == null ? o : o[p]), j) == null);
    assert.deepEqual(missing, [], `${lang}: ${missing.slice(0, 5).join(", ")}`);
  }
});

test("versão v121 com cache-busting", () => {
  const ver = JSON.parse(read("package.json")).version;
  assert.ok(Number(ver.split(".")[0]) >= 121);
  assert.match(read("app/sw.js"), /my-plan-v(1(2[1-9]|[3-9]\d)|[2-9]\d\d)/);
});
