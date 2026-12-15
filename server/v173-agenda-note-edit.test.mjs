import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = p => fs.readFileSync(path.join(root, p), "utf8");
function core() {
  const win = {};
  win.window = win;
  vm.runInNewContext(read("app/agenda-core.js"), win);
  return win.MyPlanAgendaCore || Object.values(win).find(v => v && typeof v.editNote === "function");
}

test("v173: editar a anotação da agenda muda o mesmo trecho nas observações do cartão", () => {
  const K = core();
  const a = { notes: "Escopo inicial do cartão" };
  K.appendNote(a, "Verificar se tem que apresentar algo", { day: "2026-12-15", by: "Ana", now: "2026-12-15T14:00:00" });
  K.appendNote(a, "Levar o link https://fab.webex.com/x?MTID=1$2", { day: "2026-12-15", by: "Ana", now: "2026-12-15T14:05:00" });
  const r = K.editNote(a, 1, "Link novo da reunião");
  assert.equal(r.ok, true);
  assert.equal(r.synced, true);
  assert.ok(a.notes.startsWith("Escopo inicial do cartão"));
  assert.ok(a.notes.includes("Verificar se tem que apresentar algo\n— Ana, Agenda 15/12/2026 14:00"));
  assert.ok(a.notes.includes("Link novo da reunião\n— Ana, Agenda 15/12/2026 14:05"));
  assert.ok(!a.notes.includes("fab.webex.com"));
  assert.equal(a.agendaNotes[1].text, "Link novo da reunião");
});

test("v173: excluir a anotação tira o trecho das observações sem mexer no resto", () => {
  const K = core();
  const a = { notes: "Escopo" };
  K.appendNote(a, "Primeira", { day: "2026-12-15", by: "", now: "2026-12-15T09:00:00" });
  K.appendNote(a, "Segunda", { day: "2026-12-15", by: "", now: "2026-12-15T10:00:00" });
  const r = K.deleteNote(a, 0);
  assert.equal(r.synced, true);
  assert.equal(a.notes, "Escopo\n\nSegunda\n— Agenda 15/12/2026 10:00");
  assert.equal(a.agendaNotes.length, 1);
  K.deleteNote(a, 0);
  assert.equal(a.notes, "Escopo");
  assert.equal(a.agendaNotes.length, 0);
});

test("v173: anotação antiga (sem rodapé guardado) também é encontrada nas observações", () => {
  const K = core();
  const a = { notes: "Texto antigo\n— Ana, Agenda 01/12/2026 08:00\n\nOutra coisa", agendaNotes: [{ day: "2026-12-01", text: "Texto antigo", at: "2026-12-01T11:00:00.000Z", by: "Ana" }] };
  const r = K.editNote(a, 0, "Texto corrigido");
  assert.equal(r.synced, true);
  assert.ok(a.notes.startsWith("Texto corrigido\n— Ana, Agenda 01/12/2026 08:00"));
  assert.ok(a.notes.endsWith("Outra coisa"));
  // se o usuário já tinha apagado nas observações, a anotação muda só na agenda
  const b = { notes: "Nada aqui", agendaNotes: [{ day: "2026-12-01", text: "Sumiu", at: "2026-12-01T11:00:00.000Z", by: "" }] };
  const rb = K.editNote(b, 0, "Novo");
  assert.equal(rb.ok, true);
  assert.equal(rb.synced, false);
  assert.equal(b.notes, "Nada aqui");
});

test("v173: a Agenda mostra editar e excluir em cada anotação, nos 7 idiomas", () => {
  const ag = read("app/agenda.js");
  assert.ok(ag.includes("data-note-ed=") && ag.includes("data-note-del="));
  assert.ok(ag.includes("K().editNote(ctx.a, idx, text)") && ag.includes("K().deleteNote(ctx.a, idx)"));
  assert.ok(read("app/agenda.css").includes(".ag-note-acts"));
  for (const l of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const j = JSON.parse(read(`app/locales/${l}.json`));
    for (const k of ["noteEdit", "noteDel", "noteCancel", "noteEdited", "noteDelConfirm", "noteDeleted"]) assert.ok(j.ag?.[k] || j["ag." + k], `${l}.ag.${k}`);
  }
});
