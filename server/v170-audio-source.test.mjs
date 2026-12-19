import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = p => fs.readFileSync(path.join(root, p), "utf8");

function load(ua, opts = {}) {
  const store = {};
  const fakeTrack = kind => { const l = {}; return { kind, enabled: true, stopped: false, stop() { this.stopped = true; }, addEventListener(e, f) { l[e] = f; }, fire(e) { l[e]?.(); } }; };
  const calls = [];
  const mic = { getTracks() { return this.t; }, getAudioTracks() { return this.t; }, getVideoTracks: () => [], t: [fakeTrack("audio")] };
  const sysA = fakeTrack("audio"), sysV = fakeTrack("video");
  const sys = { getTracks: () => [sysA, sysV], getAudioTracks: () => (opts.noSysAudio ? [] : [sysA]), getVideoTracks: () => [sysV] };
  const win = {
    navigator: {
      userAgent: ua, platform: "Win32", maxTouchPoints: 0,
      mediaDevices: {
        getUserMedia: async c => { calls.push("mic"); return mic; },
        getDisplayMedia: async c => { calls.push("sys"); if (opts.cancel) { const e = new Error("x"); e.name = "NotAllowedError"; throw e; } return sys; }
      }
    },
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } },
    MediaStream: class { constructor(t) { this.t = t; } getTracks() { return this.t; } getAudioTracks() { return this.t; } },
    AudioContext: class {
      resume() { return Promise.resolve(); }
      close() { this.closed = true; }
      createMediaStreamDestination() { return { stream: { mixed: true, getTracks: () => [] } }; }
      createGain() { const g = { gain: { value: 1 }, connect: x => x }; return g; }
      createMediaStreamSource() { return { connect: x => x }; }
    }
  };
  win.window = win;
  vm.runInNewContext(read("app/audio-source.js"), win);
  return { AS: win.MyPlanAudioSource, calls, sysA, sysV, store };
}
const CHROME_WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36";

test("v170: no celular e no Firefox só existe o microfone", () => {
  for (const ua of ["Mozilla/5.0 (Linux; Android 14) Chrome/140 Mobile Safari/537.36", "Mozilla/5.0 (Windows NT 10.0; rv:130.0) Gecko/20100101 Firefox/130.0"]) {
    const { AS } = load(ua);
    assert.equal(AS.canSystem(), false);
    assert.equal(AS.pref(), "mic");
    assert.equal(AS.pickerHtml(), "");
  }
});

test("v170: no Chrome do computador o padrão é microfone + computador e a escolha fica salva", () => {
  const { AS } = load(CHROME_WIN);
  assert.equal(AS.canSystem(), true);
  assert.equal(AS.pref(), "both");
  assert.ok(AS.pickerHtml().includes('data-rs="sys"'));
  AS.setPref("sys");
  assert.equal(AS.pref(), "sys");
});

test("v170: microfone + computador mistura os dois e encerra tudo no fim", async () => {
  const { AS, calls, sysA, sysV } = load(CHROME_WIN);
  const src = await AS.open("both");
  assert.equal(src.mode, "both");
  assert.deepEqual(calls, ["sys", "mic"], "o compartilhar vem antes do microfone");
  assert.equal(src.stream.mixed, true);
  assert.equal(sysV.enabled, false, "o vídeo do compartilhamento não é gravado");
  src.cleanup();
  assert.ok(sysA.stopped && sysV.stopped);
});

test("v170: compartilhou sem áudio — em ambos grava só o microfone e avisa; em só computador falha com a explicação", async () => {
  let { AS } = load(CHROME_WIN, { noSysAudio: true });
  const src = await AS.open("both");
  assert.equal(src.mode, "mic");
  assert.ok(/Compartilhar áudio/.test(src.warn));
  ({ AS } = load(CHROME_WIN, { noSysAudio: true }));
  await assert.rejects(AS.open("sys"), e => e.code === "noAudio");
  ({ AS } = load(CHROME_WIN, { cancel: true }));
  await assert.rejects(AS.open("sys"), e => e.code === "cancel");
});

test("v170: Agenda, Caderno e aba Ata usam a fonte escolhida; textos nos 7 idiomas", () => {
  const ag = read("app/agenda.js");
  assert.ok(ag.includes("AS().open(R.srcMode || AS().pref()"));
  assert.ok(ag.includes('R.state = "srcask"'));
  assert.ok(ag.includes("R.srcCleanup?.()"));
  const mn = read("app/minutes.js");
  assert.ok(mn.includes("AS.open(srcMode || AS.pref()"));
  assert.ok(mn.includes("await AS.choose("));
  const html = read("app/index.html");
  assert.ok(/<script src="audio-source\.js\?v=\d+"(?: defer)?><\/script>/.test(html));
  assert.ok(/"\/audio-source\.js\?v=\d+"/.test(read("app/sw.js")));
  const keys = ["title", "mic", "both", "sys", "hMic", "hBoth", "hSys", "hHow", "hConsent", "noAudio", "cancel", "fail", "micOnly", "ended", "endedSys", "cancelBtn"];
  for (const l of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const j = JSON.parse(read(`app/locales/${l}.json`));
    for (const k of keys) assert.ok(j.recsrc?.[k], `${l}.recsrc.${k}`);
    assert.ok(j["minutes.micFail"].includes("{msg}"), l);
    // o grupo "rs" é do Estúdio de Relatórios: não pode ser substituído pelos textos da fonte de som
    for (const k of ["subtitle", "stepsAria", "step1", "step2", "step3", "back", "next"]) assert.ok(j.rs?.[k], `${l}.rs.${k} (Estúdio de Relatórios)`);
    assert.ok(!("hConsent" in (j.rs || {})), `${l}.rs não deve ter textos da gravação`);
  }
  assert.ok(!/T\("rs\./.test(read("app/audio-source.js")), "a fonte de som usa o grupo recsrc");
});
