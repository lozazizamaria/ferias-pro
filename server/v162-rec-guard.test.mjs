/* ==========================================================================
   v162 — Gravação à prova de perda:
   - todo gravador de áudio passa pelo MyPlanRecGuard (salva no aparelho e
     recupera se o celular fechar o app);
   - qualidade de voz (24 kbps): 2 horas cabem no limite de envio de 32 MB;
   - Agenda e Ata só apagam o áudio do aparelho depois que ele virou ata;
   - textos nos 7 idiomas.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");

function loadGuard() {
  const listeners = {};
  const document = {
    readyState: "complete", visibilityState: "visible", head: { appendChild() {} },
    body: { appendChild() {} },
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    getElementById() { return null; },
    createElement() { return { setAttribute() {}, classList: { toggle() {} }, querySelector: () => ({}), style: {} }; }
  };
  class FakeRecorder extends EventTarget {
    constructor(stream, opts) { super(); this.stream = stream; this.opts = opts || {}; this.mimeType = "audio/webm"; this.state = "inactive"; }
  }
  const win = {
    document, MediaRecorder: FakeRecorder, navigator: {}, addEventListener() {},
    setTimeout: (fn, ms) => (ms > 3000 ? 0 : setTimeout(fn, ms)), clearTimeout, setInterval: () => 0, Blob, EventTarget, Event, URL
  };
  win.window = win;
  vm.runInNewContext(read("app/rec-guard.js"), { window: win, Blob, EventTarget, Event, URL, setTimeout: win.setTimeout, clearTimeout, setInterval: win.setInterval, console });
  return { G: win.MyPlanRecGuard, FakeRecorder };
}

test("rec-guard: API, qualidade de voz e 2 horas dentro do limite de envio", () => {
  const { G } = loadGuard();
  assert.equal(typeof G.attach, "function");
  assert.equal(typeof G.offer, "function");
  assert.equal(typeof G.pending, "function");
  const rec = G.makeRecorder({}, "audio/webm;codecs=opus");
  assert.equal(rec.opts.audioBitsPerSecond, 24000);
  assert.equal(rec.opts.mimeType, "audio/webm;codecs=opus");
  const twoHoursBase64 = (G.VOICE_BPS / 8) * 7200 * 4 / 3;
  assert.ok(twoHoursBase64 < 32 * 1024 * 1024, "2 h de áudio em base64 cabem no limite do servidor");
});

test("rec-guard: acompanha pausa, conclui e funciona sem IndexedDB", async () => {
  const { G, FakeRecorder } = loadGuard();
  const rec = new FakeRecorder({});
  rec.state = "recording";
  const h = G.attach(rec, null, { source: "agenda", meta: { title: "Reunião" } });
  assert.ok(h && h.id);
  rec.dispatchEvent(Object.assign(new Event("dataavailable"), { data: new Blob(["abc"]) }));
  assert.equal(h.sess.bytes, 3);
  rec.dispatchEvent(new Event("pause"));
  const d1 = h.durMs();
  await new Promise(r => setTimeout(r, 30));
  assert.equal(h.durMs(), d1, "tempo pausado não conta");
  h.setMeta({ notes: "anotação" });
  assert.equal(h.sess.meta.notes, "anotação");
  await h.done();
  assert.equal(h.sess.state, "done");
  assert.equal((await G.pending()).length, 0);
});

test("todos os gravadores de áudio passam pelo guarda", () => {
  const files = {
    "app/agenda.js": /MyPlanRecGuard\?\.attach\(R\.rec, R\.stream/,
    "app/minutes.js": /MyPlanRecGuard\?\.attach\(pmAudioRecorder, pmAudioStream/,
    "app/app.js": /attach\(actAiRecorder, stream[\s\S]*attach\(aiMediaRecorder, stream/,
    "app/pro.js": /attach\(proAiRecorder, stream/,
    "app/report-studio.js": /attach\(voiceRecorder, voiceStream/,
    "app/pm-ai.js": /attach\(recorder, stream/,
    "app/bizagi-pro.js": /MyPlanRecGuard\?\.attach\(mr, stream, \{ source: "bizagi"/,
    "app/mindmap.js": /MyPlanRecGuard\?\.attach\(mr, stream, \{ source: "mindmap"/
  };
  for (const [f, re] of Object.entries(files)) assert.match(read(f), re, f);
  // nenhum gravador de áudio fica sem pedaços periódicos (senão nada seria salvo até o fim)
  assert.doesNotMatch(read("app/pm-ai.js"), /recorder\.start\(\);/);
});

test("Agenda e Ata: áudio só sai do aparelho depois de virar ata; recuperação gera a ata", () => {
  const ag = read("app/agenda.js");
  assert.match(ag, /if \(kept\) R\.guard\.done\(\);/);
  assert.match(ag, /recover: recoverRec/);
  assert.match(ag, /R\.guard\?\.setMeta\(\{ notes: R\.notes, lines: R\.lines/);
  const mi = read("app/minutes.js");
  assert.match(mi, /if \(audioUsed\) guard\.done\(\);/);
  assert.match(mi, /if \(pmAudioRecorder\.state === "inactive"\) return resolve/);
  assert.match(mi, /makeRecorder\(pmAudioStream, mimeType\)/);
});

test("rec-guard: carregado no app, no cache e traduzido nos 7 idiomas", () => {
  assert.match(read("app/index.html"), /<script src="rec-guard\.js\?v=\d+"(?: defer)?><\/script>/);
  assert.match(read("app/sw.js"), /"\/rec-guard\.js\?v=\d+"/);
  const keys = ["hint", "cut", "title", "sub", "info", "minute", "download", "discard", "later", "confirmDiscard", "working", "noAgenda", "busy"];
  for (const code of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const j = JSON.parse(read(`app/locales/${code}.json`));
    for (const k of keys) assert.ok(j.rg?.[k], `${code}: rg.${k}`);
    for (const k of ["agenda", "minutes", "card", "plan", "dictation", "report", "audio"]) assert.ok(j.rg?.src?.[k], `${code}: rg.src.${k}`);
  }
});
