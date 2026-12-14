/* ==========================================================================
   v166 — Etiquetas do Caderno de Reunião com destino real:
   - "Decisão" → registro Riscos & Decisões do projeto (data.decisions),
     no mesmo formato do pm-raid, sem duplicar, ligada ao cartão da reunião;
   - "Pendência" → revisão na tela final: tarefa para cada ou checklist;
   - textos nos 7 idiomas.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const js = read("app/agenda.js");

test("agenda: decisões vão para o registro do projeto antes de salvar", () => {
  assert.match(js, /function tagDestinations\(trip, a, day, hhmm, meeting\)/);
  const fin = js.slice(js.indexOf("async function finishRec()"), js.indexOf("function tagBoxes"));
  const iTag = fin.indexOf("tagDestinations(ctx.trip");
  const iSave = fin.indexOf('H().save?.(ctx.trip, "")');
  const iClear = fin.indexOf("R.lines = [];");
  assert.ok(iTag > 0 && iTag < iSave && iSave < iClear, "etiquetas lidas antes do save e antes de limpar as linhas");
  const fn = js.slice(js.indexOf("function tagDestinations"), js.indexOf("function createPending"));
  assert.match(fn, /trip\.data\.decisions\.push\(\{/);
  assert.match(fn, /status: "approved"/);
  assert.match(fn, /cardId: String\(a\.id\)/);
  assert.match(fn, /have\.has\(key\)/, "não duplica a mesma decisão no mesmo cartão");
  assert.match(fn, /l\.tag === "pending" && !\(l\.links \|\| \[\]\)\.some\(k => k\.k === "card" \|\| k\.k === "check"\)/, "pendência já virada tarefa não é sugerida de novo");
});

test("agenda: tela final mostra decisões e revisão das pendências", () => {
  assert.match(js, /data-r="openDec"/);
  assert.match(js, /data-r="pendCreate"/);
  assert.match(js, /data-r-pend=/);
  assert.match(js, /value="each" checked/);
  assert.match(js, /value="check"/);
  assert.match(js, /else if \(a === "pendCreate"\) createPending\(d\);/);
  const cp = js.slice(js.indexOf("function createPending"), js.indexOf("async function openDecisions"));
  assert.match(cp, /a\.subtasks\.push\(/);
  assert.match(cp, /H\(\)\.createCard\?\.\(ctx\.trip/);
  assert.match(cp, /H\(\)\.save\?\.\(ctx\.trip, ""\)/);
  assert.match(read("app/agenda.css"), /\.ag-tagbox \{/);
});

test("agenda: textos das etiquetas nos 7 idiomas", () => {
  const keys = ["decWhy", "decDone", "decOpen", "decWhere", "pendTitle", "pendEach", "pendCheck", "pendCreate", "pendNone", "pendFail", "pendDoneCheck", "pendDoneEach", "pendNote"];
  for (const code of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const r = JSON.parse(read(`app/locales/${code}.json`)).ag.r;
    for (const k of keys) assert.ok(r[k], `${code}: ag.r.${k}`);
  }
});
