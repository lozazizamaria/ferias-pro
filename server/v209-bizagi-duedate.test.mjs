/* ==========================================================================
   v209 — Bizagi Pro: a data final (dueDate) de cada etapa vira o término do
   cartão gerado; a IA recebe a data final do evento e o prompt pede dueDate
   (sem datas dentro do texto das etapas).
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(ROOT_DIR, rel), "utf8");
const require = createRequire(import.meta.url);
const K = require(path.join(ROOT_DIR, "app/bizagi-core.js"));
const Server = require(path.join(ROOT_DIR, "server/bizagi.js"));

function flow(dueSecond) {
  return K.sanitizeDiagram(K.fromGraph({
    title: "Evento",
    lanes: [{ name: "Equipe", assignee: "Ana" }],
    nodes: [
      { id: "s", type: "start", label: "Início", lane: "Equipe" },
      { id: "t1", type: "task", label: "Reservar salão", lane: "Equipe", duration: 5, dueDate: "2027-01-10" },
      { id: "t2", type: "task", label: "Contratar buffet", lane: "Equipe", duration: 3, dueDate: dueSecond },
      { id: "e", type: "end", label: "Fim", lane: "Equipe" }
    ],
    edges: [{ from: "s", to: "t1" }, { from: "t1", to: "t2" }, { from: "t2", to: "e" }]
  }, { source: "ai" }));
}

test("dueDate da etapa define o término do cartão", () => {
  const plan = K.materializePlan(flow("2027-02-20"), { startDate: "2027-01-01" });
  const t2 = plan.find(p => p.name === "Contratar buffet");
  assert.equal(t2.end, "2027-02-20");
  const t1 = plan.find(p => p.name === "Reservar salão");
  assert.equal(t1.end, "2027-01-10");
});

test("sem dueDate continua usando início + duração", () => {
  const plan = K.materializePlan(flow(""), { startDate: "2027-01-01" });
  // t1 usa o dueDate 01-10 (não vazio); aqui a etapa 2 sem prazo começa em 01-11 e dura 3 dias -> 01-13
  const t2 = plan.find(p => p.name === "Contratar buffet");
  assert.equal(t2.start, "2027-01-11");
  assert.equal(t2.end, "2027-01-13");
});

test("prazo anterior ao início nunca gera término antes do início", () => {
  const plan = K.materializePlan(flow("2026-12-01"), { startDate: "2027-01-01" });
  const t2 = plan.find(p => p.name === "Contratar buffet");
  assert.ok(t2.end >= t2.start);
});

test("prompt da IA pede dueDate e proíbe datas no texto da etapa", () => {
  assert.match(Server.SYSTEM_PROMPT, /"dueDate"/);
  assert.match(Server.SYSTEM_PROMPT, /NUNCA escreva datas no texto do "label"/);
  assert.match(Server.SYSTEM_PROMPT, /DATA FINAL DO EVENTO/);
});

test("interface envia a data final do evento e o campo existe no diálogo", () => {
  const src = read("app/bizagi-pro.js");
  assert.match(src, /data-enddate/);
  assert.match(src, /endDate: dlg\.querySelector\("\[data-enddate\]"\)/);
  const core = read("app/bizagi-core.js");
  assert.match(core, /const due = ISO\.test\(String\(n\.dueDate/);
});

test("seletor de datas: campos internos não reabrem o popup e o foco volta ao campo", () => {
  const picker = read("app/date-range-picker.js");
  assert.match(picker, /data-mdr-in="a" data-mdr-native/);
  assert.match(picker, /data-mdr-in="b" data-mdr-native/);
  assert.match(picker, /cur\.el\.querySelector\(`\[data-mdr-in="\$\{key\}"\]`\)/);
});

test("diálogos abrem só com fade (sem transform), para popups fixos não pularem", () => {
  const css = read("app/styles.css");
  assert.match(css, /@keyframes dlgFade \{ from \{ opacity: 0; \} to \{ opacity: 1; \} \}/);
  assert.match(css, /dialog\[open\] \{ animation: dlgFade 0\.18s; \}/);
  assert.doesNotMatch(css, /dialog\[open\] \{ animation: pop/);
});

test("filtros de data: campo comum escolhe um dia colado no campo; intervalo só nos prazos do cartão", () => {
  const picker = read("app/date-range-picker.js");
  assert.match(picker, /open\(\{\n      anchor: inp,\n      single: true,/);
  assert.match(picker, /if \(cur\.single\) \{ cur\.a = ""; cur\.b = iso; apply\(\); return; \}/);
  assert.match(picker, /top = below \+ h <= innerHeight - 8 \? below : Math\.max\(8, r\.top - h - 6\);/);
  assert.match(picker, /window\.addEventListener\("scroll", cur\.onMove, true\);/);
});
