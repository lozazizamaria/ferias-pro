import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = p => fs.readFileSync(path.join(root, p), "utf8");

test("v175: ditado grava cópia do áudio no aparelho e não para quando a internet cai", () => {
  const js = read("app/field-dictation.js");
  assert.ok(js.includes('source: "dictation"'), "o áudio do ditado vai para o guardião de gravações (IndexedDB)");
  assert.ok(js.includes('ev.error === "network"') && js.includes("function lostNet"));
  assert.ok(js.includes('root.addEventListener("offline"'));
  assert.ok(js.includes("if (a.mr && !a.stopping) { a.srDead = true; return; }"), "sem internet continua gravando");
  assert.ok(js.includes("keepForLater") && js.includes('root.addEventListener("online", () => setTimeout(processPending'), "transcreve sozinho quando a internet volta");
  assert.ok(js.includes("if (!a.srDead && said) { a.guard?.done(); return; }"), "com internet boa o áudio de segurança é descartado (sem custo)");
  // rascunho automático
  assert.ok(js.includes('const DRAFT = "ziza-fd-draft:"') && js.includes("function checkDrafts") && js.includes("function showRestore"));
});

test("v175: reunião sem internet fica guardada inteira e vira ata quando a conexão volta", () => {
  const ag = read("app/agenda.js");
  assert.ok(ag.includes("function keepOffline(durMs, ctx)"));
  assert.ok(ag.includes("if (blob.size && offlineNow()) return keepOffline(durMs, null);"));
  assert.ok(ag.includes("if (blob.size && isNetErr(err) && !attOk) return keepOffline(durMs, ctx);"), "não cria ata pela metade quando a rede falha (v179: salvo se o áudio já foi anexado ao cartão)");
  const mn = read("app/minutes.js");
  assert.ok(mn.includes("guard.setMeta({ offline: true"));
  const rg = read("app/rec-guard.js");
  assert.ok(rg.includes("async function autoRetry()") && rg.includes('root.addEventListener("online", () => setTimeout(autoRetry'));
  assert.ok(rg.includes("patchMeta,") && rg.includes("read: readBlob,"));
  assert.ok(rg.includes('s.source === "dictation" ? Boolean(s.meta?.failed)'), "a janela de recuperação não mostra o que está esperando a internet");
});

test("v175: textos nos 7 idiomas, sem apagar os grupos existentes", () => {
  for (const l of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const j = JSON.parse(read(`app/locales/${l}.json`));
    for (const k of ["offlineRec", "offlineKept", "recovered", "recoveredCard", "draftFound", "draftRestore", "draftDiscard"]) assert.ok(j.fd?.[k], `${l}.fd.${k}`);
    for (const k of ["subNet", "transcribe", "autoNet", "sub", "minute"]) assert.ok(j.rg?.[k], `${l}.rg.${k}`);
    assert.ok(j.ag?.r?.offline && j.ag?.r?.failed, `${l}.ag.r`);
    assert.ok(j["minutes.offlineKept"] && j.fd?.mic && j.rs?.subtitle, l);
  }
});
