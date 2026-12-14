/* ==========================================================================
   v160 — Entrega C:
   - Organizar cartões: filtros completos e edição em massa de qualquer campo;
   - WhatsApp do cartão: enviar resumo completo, compartilhar ou copiar o link.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const LANGS = ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"];

test("Organizar cartões: filtros e campos de edição em massa", () => {
  const js = read("app/pro.js");
  for (const f of ["list", "status", "assignee", "priority", "type", "tag", "project", "from", "to"]) assert.ok(js.includes(`data-org-flt="${f}"`), f);
  for (const k of ["col", "status", "assignee", "addAssignee", "priority", "type", "addTag", "removeTag", "start", "end", "shift", "progress", "location", "appendNote", "archive"]) {
    assert.match(js, new RegExp(`\\["${k}", "f\\w+", "`), k);
  }
  assert.match(js, /function proOrgMatches\(x, f, cols, q\)/);
  assert.match(js, /if \(ch\.archive && !window\.confirm/);
  assert.match(js, /data-l="/, "rótulos para a lista em cartões no celular");
});

test("WhatsApp do cartão: menu nos dois modos e resumo completo", () => {
  assert.match(read("app/pro.js"), /window\.MyPlanCardShare\.open\(btn, info\)/);
  assert.match(read("app/app.js"), /window\.MyPlanCardShare\.open\(btn, info\)/);
  assert.match(read("app/index.html"), /<script src="card-share\.js\?v=\d+" defer><\/script>/);
  assert.match(read("app/sw.js"), /"\/card-share\.js\?v=\d+"/);
  global.window = { location: { origin: "https://zizaplan.com" } };
  const require = createRequire(import.meta.url);
  const share = require(path.join(ROOT, "app/card-share.js"));
  const trip = { id: "t_abc" };
  const card = { id: "c1", name: "Reunião com cliente", type: "Reunião", start: "2026-12-14", startTime: "09:00", assignee: "Ana, Bruno", priority: "Alta", location: "Sala 2",
    tags: ["cliente"], subtasks: [{ text: "Pauta", done: true }, { text: "Ata", done: false }], notes: "Levar proposta.", attachments: [{ id: "a" }] };
  const txt = share.buildSummary({ trip, card, mode: "professional", listName: "A fazer" });
  assert.match(txt, /^\*Reunião com cliente\*/);
  for (const piece of ["Reunião · A fazer", "Responsável: Ana, Bruno", "Prioridade: Alta", "Local: Sala 2", "Etiquetas: cliente", "(1/2)", "[x] Pauta", "[ ] Ata", "Levar proposta.", "1 anexo(s)",
    "https://zizaplan.com/?project=t_abc&mode=professional&card=c1"]) assert.ok(txt.includes(piece), piece);
  assert.equal(share.buildLinkText({ trip, card, mode: "personal" }), "*Reunião com cliente*\nhttps://zizaplan.com/?project=t_abc&mode=personal&card=c1");
  assert.equal(share.cardLink({ id: "local_x" }, card, "personal"), "", "projeto só local não tem link");
  delete global.window;
});

test("traduções da Entrega C nos 7 idiomas", () => {
  const base = JSON.parse(read("app/locales/pt-BR.json"));
  for (const l of LANGS) {
    const j = JSON.parse(read(`app/locales/${l}.json`));
    assert.deepEqual(Object.keys(j.cardShare).sort(), Object.keys(base.cardShare).sort(), l);
    for (const k of ["filters", "clearFilters", "fShift", "fRemoveTag", "archiveConfirm", "stOverdue"]) assert.ok(j.org[k], `${l}.org.${k}`);
  }
});
