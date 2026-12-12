/* ==========================================================================
   v123 — Importar Planejamento (.json): cria um planejamento NOVO, Pessoal ou
   Profissional (pergunta antes, sugerindo o modo do arquivo ou o atual).
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(ROOT_DIR, rel), "utf8");
const LANGS = ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"];

test("menu e modal de novo planejamento têm Importar planejamento", () => {
  const html = read("app/index.html");
  assert.match(html, /id="btnImportPlan" data-i18n="nav\.menu\.importPlan"/);
  assert.match(html, /id="nt-importBtn"/);
  assert.match(html, /<input type="file" id="filePlanImport" accept="\.json,application\/json" hidden>/);
});

test("importação cria planejamento novo no modo escolhido", () => {
  const app = read("app/app.js");
  for (const fn of ["parsePlanImportFile", "buildImportedPlanData", "openPlanImportDialog"]) assert.match(app, new RegExp(`function ${fn}\\(`));
  assert.match(app, /window\.FeriasApi\.createTrip\(name, data, targetMode === "personal"/);
  assert.match(app, /if \(appMode !== targetMode\) await setAppMode\(targetMode, \{ skipLoad: true \}\)/);
  assert.match(app, /const suggested = parsed\.fileMode \|\| appMode;/);
  assert.match(app, /btnImportPlan: "upload"/);
});

test("i18n: chaves da importação nos 7 idiomas", () => {
  const keys = ["nav.menu.importPlan", "planImport.title", "planImport.dest", "planImport.personal", "planImport.pro", "planImport.go", "planImport.done", "planImport.invalid", "planImport.convert"];
  for (const lang of LANGS) {
    const j = JSON.parse(read(`app/locales/${lang}.json`));
    for (const k of keys) assert.ok(k.split(".").reduce((o, p) => (o == null ? o : o[p]), j), `${lang}: ${k}`);
  }
});
