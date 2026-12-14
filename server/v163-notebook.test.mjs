/* ==========================================================================
   v163 — Caderno de Reunião em tela cheia:
   - linhas com formatação segura, carimbo de tempo, etiquetas e vínculos;
   - páginas (1, 2, 3, 4 ou todas) e quebra manual de página;
   - atalhos @responsável, ! prioridade, [] tarefa;
   - texto da ata com etiquetas e destino de cada linha;
   - Agenda: caderno nos dois modos, linhas salvas no aparelho e recuperadas;
   - Ata: botão "Gravar com caderno em tela cheia"; 7 idiomas.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const NB = require("../app/notebook-core.js");
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("caderno: formatação segura (mantém negrito/cor, remove scripts e atributos perigosos)", () => {
  const html = NB.sanitizeLineHtml('<b>Prazo</b> <span style="color: #b42318; position: fixed">dia 20</span><script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:x">link</a>');
  assert.match(html, /<b>Prazo<\/b>/);
  assert.match(html, /<span style="color: #b42318">dia 20<\/span>/);
  assert.doesNotMatch(html, /script|onerror|img|href|position/);
  assert.equal(NB.htmlToText(html), "Prazo dia 20link");
  const l = NB.makeLine({ html: "<i>Oi</i> &amp; tchau", t: 65000, tag: "decision", links: [{ k: "check", cardId: "c1" }, { k: "x" }] });
  assert.equal(l.text, "Oi & tchau");
  assert.equal(l.tag, "decision");
  assert.equal(l.links.length, 1);
  assert.equal(NB.makeLine({ tag: "nada" }).tag, "");
});

test("caderno: páginas com limite de linhas e quebra manual", () => {
  const lines = Array.from({ length: 50 }, (_, i) => NB.makeLine({ text: `linha ${i}`, page: i === 10 }));
  const pages = NB.paginate(lines, 24);
  assert.deepEqual(pages.map(p => p.length), [10, 24, 16]);
  assert.equal(pages[1][0], 10);
  assert.equal(NB.paginate([], 24).length, 1);
});

test("caderno: atalhos de escrita e anotações antigas viram linhas", () => {
  const h = NB.parseLineHints("[] Enviar proposta @Ana_Paula ! amanhã 14h");
  assert.equal(h.todo, true);
  assert.equal(h.assignee, "Ana Paula");
  assert.equal(h.priority, "Alta");
  assert.equal(h.title, "Enviar proposta amanhã 14h");
  const ls = NB.fromText("[01:05] Abertura\n[1:02:03] Encerramento\nsem hora");
  assert.deepEqual(ls.map(l => [l.text, l.t]), [["Abertura", 65000], ["Encerramento", 3723000], ["sem hora", 0]]);
});

test("caderno: texto da ata leva momento, etiqueta e destino; lista de ações criadas; seleção por faixa", () => {
  const a = NB.makeLine({ text: "Aprovar orçamento", t: 90000, tag: "decision", links: [{ k: "card", name: "Orçamento", tripId: "p", cardId: "c" }] });
  const b = NB.makeLine({ text: "Comprar cadeiras", t: 120000, links: [{ k: "check", name: "Escritório" }] });
  const empty = NB.makeLine({});
  const txt = NB.notesText([a, b, empty]);
  assert.equal(txt, "[01:30] Decisão: Aprovar orçamento (→ cartão novo “Orçamento”)\n[02:00] Comprar cadeiras (→ checklist “Escritório”)");
  assert.equal(NB.createdActions([a, b]).length, 2);
  const c = NB.makeLine({ text: "c" });
  assert.deepEqual(NB.rangeIds([a, b, c], c.id, a.id), [a.id, b.id, c.id]);
});

test("Agenda: caderno nos dois modos, linhas salvas no aparelho, recuperação e ação na ata", () => {
  const ag = read("app/agenda.js");
  assert.doesNotMatch(ag, /if \(!isPro\(\)\) return;/, "gravar reunião também no modo Pessoal");
  assert.match(ag, /R\.guard\?\.setMeta\(\{ notes: R\.notes, lines: R\.lines, title: R\.title \}\)/);
  assert.match(ag, /NC\(\)\.normalizeLines\(meta\.lines\)/);
  assert.match(ag, /nb\.createdTitle/);
  assert.match(ag, /startMeeting,\s*\n\s*openNotebook/);
  assert.match(ag, /if \(prefs\(\)\.nbFull !== false\) openNotebook\(\);/);
  const nb = read("app/meeting-notebook.js");
  for (const k of ['"newcard"', '"check"', '"action"', '"note"', '"tag:decision"', '"delete"', '"copy"']) assert.ok(nb.includes(k), k);
  assert.match(nb, /function createOne\(/);
  assert.match(nb, /function createEach\(/);
  assert.match(nb, /a\.actionsLog\.push\(it\)/);
  assert.match(nb, /a\.subtasks\.push\(st\)/);
  assert.match(nb, /\["1", "1"\], \["2", "2"\], \["3", "3"\], \["4", "4"\], \["all", "nb\.pagesAll"\]/);
  assert.match(nb, /stroke-width="1\.75"/);
  const su = read("app/shared-utils.js");
  assert.match(su, /notebookCore: \["notebook-core\.js", "MyPlanNotebookCore"\]/);
  assert.match(su, /notebook: \["meeting-notebook\.js", "MyPlanNotebook"\]/);
  const sw = read("app/sw.js");
  for (const f of ["notebook-core.js", "meeting-notebook.js", "notebook.css"]) assert.match(sw, new RegExp(`"/${f.replace(".", "\\.")}\\?v=\\d+"`));
  assert.match(read("app/index.html"), /id="btnPmNotebook"/);
  assert.match(read("app/minutes.js"), /m\.startMeeting\(\{ target: \{ tripId: ctx\.trip\.id, cardId: ctx\.card\.id \}/);
  const css = read("app/notebook.css");
  assert.match(css, /grid-template-columns: repeat\(var\(--nb-cols, 1\), minmax\(0, 1fr\)\)/);
  assert.match(css, /@media \(max-width: 759px\)[\s\S]*\.nb-spread \{ grid-template-columns: minmax\(0, 1fr\)/);
});

test("caderno: todos os textos nos 7 idiomas", () => {
  const src = ["app/meeting-notebook.js", "app/agenda.js", "app/minutes.js"].map(read).join("\n");
  const keys = new Set([...src.matchAll(/\b[Tt]\(\s*"(nb\.[\w.]+)"/g)].map(m => m[1]));
  ["nb.sizeXl", "nb.hl.yellow", "nb.hl.green", "nb.hl.pink", "nb.hl.blue", "nb.tag.decision", "nb.tag.pending", "nb.tag.question"].forEach(k => keys.add(k));
  assert.ok(keys.size > 80);
  for (const code of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const j = JSON.parse(read(`app/locales/${code}.json`));
    for (const k of keys) assert.ok(k.split(".").reduce((o, p) => o && o[p], j), `${code}: ${k}`);
  }
});
