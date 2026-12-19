import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = p => fs.readFileSync(path.join(root, p), "utf8");

test("v174: ditado por voz nos campos dos cartões Profissional e Pessoal e em Ações Adotadas", () => {
  const js = read("app/field-dictation.js");
  for (const sel of ["#pc-name", "#pc-notes", "#pc-travelNotes", "#pc-newSubtask", "#f-name", "#f-notes", "#f-newSubtask", ".actlog-input"]) assert.ok(js.includes(sel), sel);
  assert.ok(js.includes("SpeechRecognition") && js.includes("aiTranscribeAudio"), "reconhecimento do navegador com transcrição pela IA como reserva");
  // o que é falado entra sempre depois do texto que já existe
  assert.ok(js.includes('isMulti(f) ? (base.endsWith("\\n") ? "" : "\\n")'), "em campos de várias linhas o ditado vai para a linha de baixo");
  assert.ok(js.includes("f.value = a.base + (clean ? a.sep + clean : \"\")"));
  // a IA só troca o trecho ditado, mantendo o texto anterior
  assert.ok(js.includes("String(f.value).slice(0, s.segStart) + out"));
  assert.ok(js.includes("aiImproveText("));
  assert.ok(js.includes('dlg.className = "fd-full"'), "ampliar o campo em tela grande");
  const html = read("app/index.html");
  assert.ok(/<script src="field-dictation\.js\?v=\d+"(?: defer)?><\/script>/.test(html));
  assert.ok(/<link rel="stylesheet" href="field-dictation\.css\?v=\d+">/.test(html));
  assert.ok(/"\/field-dictation\.js\?v=\d+"/.test(read("app/sw.js")));
});

test("v174: Ações Adotadas é uma caixa que cresce, Enter registra e Shift+Enter quebra linha", () => {
  const al = read("app/actions-log.js");
  assert.ok(al.includes('<textarea class="actlog-input"'));
  assert.ok(al.includes('e.key === "Enter" && !e.shiftKey'));
  assert.ok(read("app/field-dictation.css").includes(".actlog-composer .actlog-input"));
});

test("v174: rota de melhorar texto ditado, com custo próprio e api no app", () => {
  const srv = read("server/server.js");
  const i = srv.indexOf('pathname === "/api/ai/improve-text"');
  assert.ok(i > 0);
  const block = srv.slice(i, i + 3000);
  assert.ok(block.includes("NUNCA invente fatos"));
  assert.ok(block.includes("getAuthUser(req)"));
  assert.ok(read("server/billing.js").includes('"improve-text": 5'));
  assert.ok(read("app/api.js").includes('req("/api/ai/improve-text"'));
});

test("v174: textos do ditado nos 7 idiomas", () => {
  for (const l of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const j = JSON.parse(read(`app/locales/${l}.json`));
    for (const k of ["mic", "stop", "ai", "expand", "done", "listening", "denied", "aiNone", "aiDone", "aiErr"]) assert.ok(j.fd?.[k], `${l}.fd.${k}`);
    assert.ok(j.rs?.subtitle, `${l}: textos do Estúdio de Relatórios preservados`);
  }
});
