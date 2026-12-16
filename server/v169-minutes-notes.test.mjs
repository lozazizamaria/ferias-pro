import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = p => fs.readFileSync(path.join(root, p), "utf8");

test("v169: ata falada pede à IA o resumo detalhado para o cartão", () => {
  const srv = read("server/server.js");
  // v181: os prompts da ata ficam em buildSimpleMinutes/buildCompleteMinutes (todos pedem details)
  assert.ok(srv.includes('"details": "${MINUTES_DETAILS_RULE}"'), "prompt pede details");
  assert.ok(srv.includes("details: cleanMinutesText(result?.details)") && srv.includes("details: cleanMinutesText(outline?.details)"), "resposta devolve details");
  const i = srv.indexOf('pathname === "/api/ai/audio-to-minutes"');
  assert.ok(srv.slice(i, i + 6000).includes("details: out.details"), "rota devolve details");
});

test("v169: Agenda e aba Ata gravam o resumo em Descrição / Escopo / Pauta", () => {
  const ag = read("app/agenda.js");
  assert.ok(ag.includes("details = String(res?.details"));
  assert.ok(ag.includes("MyPlanMinutes.mergeMeetingIntoCardNotes(a, details ||"));
  const mn = read("app/minutes.js");
  assert.ok(mn.includes("mergeMeetingIntoCardNotes(ctx.card, String(res.details"));
  assert.ok(mn.includes("    mergeMeetingIntoCardNotes,\n") || mn.includes("    mergeMeetingIntoCardNotes,\r\n"));
  for (const l of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    assert.ok(JSON.parse(read(`app/locales/${l}.json`))["minutes.cardNotesHead"].includes("{d}"), l);
  }
});

test("v169: junção no campo do cartão acrescenta sem apagar e não duplica", () => {
  const src = read("app/minutes.js");
  const a = src.indexOf("  function mergeMeetingIntoCardNotes(");
  const b = src.indexOf("  async function finishPmAudioAndGenerate()");
  const fnSrc = src.slice(a, b);
  const ctx = { window: {}, document: { getElementById: () => null }, t: (k, f, v) => f.replace("{d}", v.d) };
  vm.runInNewContext(fnSrc + "\nthis.merge = mergeMeetingIntoCardNotes;", ctx);
  const card = { id: "c1", notes: "" };
  assert.equal(ctx.merge(card, "Objetivo: X\n• Assunto A", "14/12 19:07"), true);
  assert.equal(card.notes, "Resumo da reunião de 14/12 19:07\nObjetivo: X\n• Assunto A");
  const c2 = { id: "c2", notes: "Pauta antiga" };
  ctx.merge(c2, "Resumo novo", "15/12 10:00");
  assert.ok(c2.notes.startsWith("Pauta antiga\n\nResumo da reunião de 15/12 10:00\nResumo novo"));
  assert.equal(ctx.merge(c2, "Resumo novo", "15/12 10:00"), false, "não duplica");
  assert.equal(ctx.merge(c2, "   ", "x"), false);
});
