/* v156 — Minha Agenda: motor (entradas por dia, filtros, pendências, linha rápida, remarcar, anotações). */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const A = require("../app/agenda-core.js");

const proj = (activities, extra = {}) => ({ id: "p1", name: "Projeto", color: "#123456", data: { activities }, isDone: a => Boolean(a.completed), canEdit: true, ...extra });

test("agenda: cartão de um dia, de vários dias (início/fim/andamento) e itens de checklist com data", () => {
  const p = proj([
    { id: "a", name: "Reunião", start: "2026-12-14", end: "2026-12-14", startTime: "14:00" },
    { id: "b", name: "Obra", start: "2026-12-13", end: "2026-12-17" },
    { id: "c", name: "Compras", start: "2026-12-01", end: "2026-12-01", subtasks: [{ id: "s1", text: "Pão", dueDate: "2026-12-14" }, { text: "Sem data" }] },
    { id: "z", name: "Arquivado", start: "2026-12-14", archived: true }
  ]);
  const list = A.buildEntries([p], { from: "2026-12-14", to: "2026-12-15" });
  const keys = list.map(e => e.key).sort();
  assert.deepEqual(keys, ["p1:a:d", "p1:b:m:2026-12-14", "p1:b:m:2026-12-15", "p1:c:st:s1"].sort());
  const days = A.groupByDay(list);
  assert.equal(days["2026-12-14"].lines.length, 2);
  assert.equal(days["2026-12-14"].spans.length, 1);
  const noItems = A.buildEntries([p], { from: "2026-12-14", to: "2026-12-14", showItems: false, showSpans: false });
  assert.deepEqual(noItems.map(e => e.key), ["p1:a:d"]);
  const edges = A.buildEntries([p], { from: "2026-12-13", to: "2026-12-17", showSpans: false }).filter(e => e.cardId === "b");
  assert.deepEqual(edges.map(e => e.role), ["start", "end"]);
});

test("agenda: ordem do dia (sem horário primeiro, depois hora e prioridade) e conflitos de horário", () => {
  const p = proj([
    { id: "1", name: "B", start: "2026-12-14", startTime: "10:00", endTime: "11:00" },
    { id: "2", name: "A", start: "2026-12-14", startTime: "10:30", endTime: "12:00" },
    { id: "3", name: "Sem hora", start: "2026-12-14" },
    { id: "4", name: "Cedo", start: "2026-12-14", startTime: "08:00", endTime: "09:00" }
  ]);
  const lines = A.groupByDay(A.buildEntries([p], { from: "2026-12-14", to: "2026-12-14" }))["2026-12-14"].lines;
  assert.deepEqual(lines.map(e => e.title), ["Sem hora", "Cedo", "B", "A"]);
  const ins = A.dayInsights(lines);
  assert.equal(ins.conflicts.size, 2);
  assert.ok(ins.free.length >= 1);
  assert.equal(ins.total, 4);
});

test("agenda: filtros por situação, tipo, etiqueta, busca e só os meus", () => {
  const p = proj([
    { id: "1", name: "Pagar boleto", type: "Financeiro", tags: ["Casa"], start: "2026-12-10", assignee: "Ana" },
    { id: "2", name: "Viagem SP", type: "Viagem", tags: ["Trabalho"], start: "2026-12-20", completed: true, assignee: "Bruno" }
  ]);
  const all = A.buildEntries([p], { from: "2026-12-01", to: "2026-12-31" });
  const t = "2026-12-14";
  assert.deepEqual(A.applyFilters(all, { status: "late" }, t).map(e => e.cardId), ["1"]);
  assert.deepEqual(A.applyFilters(all, { status: "done" }, t).map(e => e.cardId), ["2"]);
  assert.deepEqual(A.applyFilters(all, { types: ["viagem"] }, t).map(e => e.cardId), ["2"]);
  assert.deepEqual(A.applyFilters(all, { tags: ["casa"] }, t).map(e => e.cardId), ["1"]);
  assert.deepEqual(A.applyFilters(all, { q: "boleto" }, t).map(e => e.cardId), ["1"]);
  assert.deepEqual(A.applyFilters(all, { onlyMine: true, me: ["bruno"] }, t).map(e => e.cardId), ["2"]);
});

test("agenda: pendências que ficaram para trás (uma por cartão, só não concluídas)", () => {
  const p = proj([
    { id: "1", name: "Atrasado", start: "2026-12-10", end: "2026-12-10" },
    { id: "2", name: "Feito", start: "2026-12-09", completed: true },
    { id: "3", name: "Futuro", start: "2026-12-20" },
    { id: "4", name: "Item velho", start: "2026-12-20", subtasks: [{ id: "x", text: "Ligar", dueDate: "2026-12-12" }] }
  ]);
  const carry = A.carryOver([p], "2026-12-14");
  assert.deepEqual(carry.map(e => e.title).sort(), ["Atrasado", "Ligar"]);
});

test("agenda: linha rápida entende horário, intervalo e dia relativo", () => {
  assert.deepEqual(A.parseQuickLine("14h reunião com João"), { title: "Reunião com João", time: "14:00", endTime: "", dayOffset: 0 });
  const r = A.parseQuickLine("Alinhamento 9:30 - 10h30");
  assert.equal(r.time, "09:30");
  assert.equal(r.endTime, "10:30");
  assert.equal(r.title, "Alinhamento");
  const t = A.parseQuickLine("Ligar fornecedor às 15h amanhã");
  assert.equal(t.time, "15:00");
  assert.equal(t.dayOffset, 1);
  assert.equal(t.title, "Ligar fornecedor");
  assert.equal(A.parseQuickLine("Comprar pão").time, "");
});

test("agenda: remarcar mantém a duração; prazo move só o fim; anotação vai para o cartão", () => {
  const a = { start: "2026-12-14", end: "2026-12-16" };
  assert.ok(A.shiftCard(a, "2026-12-14", "2026-12-20"));
  assert.deepEqual([a.start, a.end], ["2026-12-20", "2026-12-22"]);
  const b = { start: "2026-12-01", end: "2026-12-03" };
  A.rescheduleTo(b, "2026-12-15");
  assert.equal(b.end, "2026-12-15");
  assert.ok(b.start <= b.end);
  const c = { notes: "Antiga" };
  A.appendNote(c, "Confirmar sala", { day: "2026-12-14", by: "Ana", now: new Date(2026, 11, 14, 9, 5) });
  assert.match(c.notes, /^Antiga\n/);
  assert.match(c.notes, /Confirmar sala/);
  assert.match(c.notes, /Ana/);
  assert.equal(A.notesForDay(c, "2026-12-14").length, 1);
  assert.equal(A.notesForDay(c, "2026-12-15").length, 0);
});

test("agenda: datas (semana começa na segunda, grade do mês, fim de mês)", () => {
  assert.equal(A.weekStart("2026-12-17"), "2026-12-14");
  const g = A.monthGrid("2026-12-14");
  assert.equal(g.length, 42);
  assert.equal(g[0], "2026-11-30");
  assert.equal(A.addMonths("2026-01-31", 1), "2026-02-28");
  assert.equal(A.diffDays("2026-12-01", "2026-12-14"), 13);
});

test("agenda: menu nos dois modos, módulos sob demanda, cache e traduções completas", () => {
  const html = fs.readFileSync(new URL("../app/index.html", import.meta.url), "utf8");
  assert.match(html, /data-view="agenda" id="tab-agenda"/);
  assert.match(html, /data-pro-view="pro-agenda" id="tab-pro-agenda"/);
  assert.match(html, /id="view-agenda"/);
  assert.match(html, /id="view-pro-agenda"/);
  const su = fs.readFileSync(new URL("../app/shared-utils.js", import.meta.url), "utf8");
  assert.match(su, /agendaCore: \["agenda-core\.js", "MyPlanAgendaCore"\]/);
  assert.match(su, /agenda: \["agenda\.js", "MyPlanAgenda"\]/);
  const sw = fs.readFileSync(new URL("../app/sw.js", import.meta.url), "utf8");
  assert.match(sw, /\/agenda\.js\?v=\d+/);
  const pro = fs.readFileSync(new URL("../app/pro.js", import.meta.url), "utf8");
  assert.match(pro, /"pro-agenda"/);
  const js = fs.readFileSync(new URL("../app/agenda.js", import.meta.url), "utf8");
  assert.doesNotMatch(js, /[\u{1F300}-\u{1FAFF}]/u, "sem emojis na interface");
  const keys = new Set();
  for (const m of js.matchAll(/T\("(ag\.[\w.]+)"/g)) keys.add(m[1]);
  for (const m of js.matchAll(/\["\w+", "(ag\.[\w.]+)", "/g)) keys.add(m[1]);
  assert.ok(keys.size > 100);
  const get = (o, k) => k.split(".").reduce((x, p) => (x && typeof x === "object" ? x[p] : undefined), o);
  for (const lang of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const j = JSON.parse(fs.readFileSync(new URL(`../app/locales/${lang}.json`, import.meta.url), "utf8"));
    for (const k of keys) assert.equal(typeof get(j, k), "string", `${lang}: falta ${k}`);
    assert.equal(typeof j.nav.tabs.agenda, "string");
    assert.equal(typeof j.nav.tabs["pro-agenda"], "string");
  }
});
