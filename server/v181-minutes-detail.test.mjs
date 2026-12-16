/* v181 — ata por áudio em três níveis: reduzida, média e super completa (sem limite de páginas,
   escrita em trechos de 15 minutos e juntada numa ata só). */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("v181: servidor — níveis de detalhe, trechos e teto de saída por chamada", () => {
  const srv = read("server/server.js");
  assert.ok(srv.includes('["summary", "standard", "complete"].includes(body.detail)'));
  assert.ok(srv.includes("async function buildSimpleMinutes(") && srv.includes("async function buildCompleteMinutes("));
  assert.ok(srv.includes("const MINUTES_SEGMENT_MIN = 15;"));
  assert.ok(srv.includes("withAiCallOpts({ maxOut: 65536, salvage: true }"));
  assert.ok(srv.includes("callOpts?.maxOut || aiProfile.maxOut"));
  assert.ok(srv.includes("Desenvolvimento Detalhado da Reunião"));
  assert.ok(srv.includes("partsFailed"));
});

test("v181: resposta cortada no teto de saída é aproveitada até onde chegou", () => {
  const srv = read("server/server.js");
  const m = srv.match(/function salvageTruncatedHtmlJson\(raw\) \{[\s\S]*?\r?\n\}\r?\n/);
  assert.ok(m, "função de recuperação existe");
  const salvage = new Function(`${m[0]}; return salvageTruncatedHtmlJson;`)();
  const full = JSON.stringify({ html: "<h3>[00:01:00] Orçamento</h3><p>Fala \"importante\" e mais texto longo</p>" });
  assert.equal(salvage(full.slice(0, full.length - 30)).html.startsWith("<h3>[00:01:00] Orçamento</h3>"), true);
  assert.equal(salvage(full.slice(0, 40) + "\\").html.length > 0, true);
  assert.equal(salvage('{"title": "x"'), null);
});

test("v181: super completa — 62 min viram 4 trechos (o resto curto junta), em ordem, com teto maior e trecho falho marcado", async () => {
  const srv = read("server/server.js");
  const a = srv.indexOf("const MINUTES_HTML_RULE");
  const b = srv.indexOf("function aiCostProfile(");
  assert.ok(a > 0 && b > a);
  const { AsyncLocalStorage } = await import("node:async_hooks");
  const AI_CALL_OPTS = new AsyncLocalStorage();
  const calls = [];
  let failCount = 0;
  const fakeGemini = async (key, parts, sys) => {
    const opts = AI_CALL_OPTS.getStore() || {};
    calls.push({ text: parts[0].text, sys, maxOut: opts.maxOut });
    if (/esqueleto/.test(parts[0].text)) {
      return { title: "Reunião X", summary: "ok", details: "Objetivo", durationMinutes: 99,
        topics: [{ title: "Orçamento", start: "00:01:00" }], openingHtml: "<h2>1. Identificação</h2>", closingHtml: "<h2>5. Decisões</h2>" };
    }
    const m = parts[0].text.match(/trecho (\d\d:\d\d:\d\d)/);
    if (m[1] === "00:30:00") { failCount++; throw new Error("falha simulada"); }
    await new Promise(r => setTimeout(r, m[1] === "00:00:00" ? 30 : 1));
    return { html: `<h3>[${m[1]}] parte</h3>` };
  };
  const make = fake => new Function("AI_CALL_OPTS", "callGeminiJSON", "withAiLanguageDirective",
    `${srv.slice(a, b)}; return { buildCompleteMinutes, buildSimpleMinutes };`)(AI_CALL_OPTS, fake, s => s);
  const out = await make(fakeGemini).buildCompleteMinutes({ apiKey: "k", audioPart: {}, ctxLines: "", lang: "pt-BR", durationMin: 62 });
  const segs = calls.filter(c => /trecho/.test(c.text));
  assert.equal(segs.length, 5, "4 trechos + 1 nova tentativa do que falhou");
  assert.ok(segs.every(c => c.maxOut === 65536));
  assert.equal(failCount, 2);
  assert.equal(out.partsFailed, 1);
  assert.ok(out.html.indexOf("[00:00:00] parte") < out.html.indexOf("[00:15:00] parte"));
  assert.ok(out.html.indexOf("[00:15:00] parte") < out.html.indexOf("00:30:00 – 00:45:00"));
  assert.ok(out.html.includes("[00:45:00] parte"));
  assert.ok(segs.some(c => /00:45:00 até o FINAL/.test(c.sys)), "último trecho vai até o fim (62 min)");
  assert.ok(out.html.startsWith("<h2>1. Identificação</h2>") && out.html.trimEnd().endsWith("<h2>5. Decisões</h2>"));
  assert.ok(out.html.includes("4. Desenvolvimento Detalhado da Reunião"));
  assert.equal(out.title, "Reunião X");
  // reduzida: uma chamada só, pede cerca de 1 página
  const sysSeen = [];
  const o2 = await make(async (k, parts, sys) => { sysSeen.push(sys); return { title: "t", html: "<p>x</p>", summary: "s", details: "<b>d</b>" }; })
    .buildSimpleMinutes({ apiKey: "k", audioPart: {}, ctxLines: "", lang: "pt-BR", detail: "summary" });
  assert.equal(sysSeen.length, 1);
  assert.ok(/UMA página/.test(sysSeen[0]));
  assert.equal(o2.details, "d");
});

test("v181: app — escolha do tipo de ata na Agenda e na aba Ata, lembrada no aparelho", () => {
  const ag = read("app/agenda.js");
  assert.ok(ag.includes("detailPickerHtml()") && ag.includes("data-r-detail") && ag.includes("detail: minutesDetail(), durationSec:"));
  const mi = read("app/minutes.js");
  assert.ok(mi.includes('$("#pm-audioDetail")') && mi.includes("durationSec: pmAudioElapsedSec"));
  const html = read("app/index.html");
  assert.ok(html.includes('id="pm-audioDetail"') && html.includes('value="complete"'));
  for (const l of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const j = JSON.parse(read(`app/locales/${l}.json`));
    for (const k of ["label", "summary", "standard", "complete", "completeWorking", "partsFailed"]) assert.ok(j[`minutes.detail.${k}`], `${l}: minutes.detail.${k}`);
    assert.ok(j["minutes.detail.partsFailed"].includes("{n}"));
  }
});
