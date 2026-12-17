/* ==========================================================================
   v192 — Checklist com prazo ou período (semana do ano) no Gantt/Linha do
   Tempo/Anual; Visage: mostrar datas, projeto novo com tipo padrão;
   enviar cópia de Visage/Mapa Mental; projeto exemplo opcional.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const require = createRequire(import.meta.url);
const LANGS = ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"];

const plain = o => JSON.parse(JSON.stringify(o));
function loadDateRange() {
  const win = {};
  vm.runInNewContext(read("app/date-range-picker.js"), { window: win, globalThis: win, Intl, Date, Math, String, Number });
  return win.MyPlanDateRange;
}

test("regra do checklist: uma data = prazo; duas = período em ordem", () => {
  const DR = loadDateRange();
  assert.deepEqual(plain(DR.normalize("", "")), { startDate: "", dueDate: "" });
  assert.deepEqual(plain(DR.normalize("", "2027-02-25")), { startDate: "", dueDate: "2027-02-25" });
  assert.deepEqual(plain(DR.normalize("2027-02-25", "")), { startDate: "", dueDate: "2027-02-25" }, "só o início vira o prazo");
  assert.deepEqual(plain(DR.normalize("2027-02-25", "2027-02-20")), { startDate: "2027-02-20", dueDate: "2027-02-25" }, "fora de ordem é invertido");
  assert.deepEqual(plain(DR.normalize("2027-02-20", "2027-02-20")), { startDate: "", dueDate: "2027-02-20" }, "mesmo dia é prazo");
  assert.equal(DR.label("", "2027-02-25"), "25/02");
  assert.equal(DR.label("2027-02-20", "2027-02-25"), "20/02 – 25/02");
});

test("semana do ano ISO-8601", () => {
  const DR = loadDateRange();
  assert.equal(DR.isoWeek("2026-12-17"), 51);
  assert.equal(DR.isoWeek("2026-12-31"), 53, "2026 tem 53 semanas");
  assert.equal(DR.isoWeek("2027-01-04"), 1);
  assert.equal(DR.isoWeek("2027-01-03"), 53, "domingo 03/01/2027 ainda é da semana 53 de 2026");
});

test("seletor ligado ao checklist nos dois modos e na tela de Checklists", () => {
  assert.match(read("app/pro.js"), /window\.MyPlanDateRange\.open\(\{ anchor: btn, start: st\.startDate/);
  assert.match(read("app/app.js"), /window\.MyPlanDateRange\.open\(\{ anchor: btn, start: st\.startDate/);
  assert.match(read("app/checklists.js"), /data-chk-date-btn/);
  assert.match(read("app/index.html"), /<script src="date-range-picker\.js\?v=\d+"><\/script>/);
  assert.match(read("app/sw.js"), /"\/date-range-picker\.js\?v=\d+"/);
  assert.match(read("app/pro.js"), /startDate: String\(st\.startDate\)\.slice\(0, 10\)/, "o período sobrevive à normalização do cartão");
});

test("prazos do checklist no Gantt, Linha do Tempo e Calendário Anual (com botão de mostrar/ocultar)", () => {
  const app = read("app/app.js");
  const pro = read("app/pro.js");
  assert.match(app, /h \+= buildChecklistMarksHTML\(a, scale, n, row/);
  assert.match(pro, /core\.buildChecklistMarksHTML\(a, scale, n, row, umode\)/);
  assert.match(app, /\$\{buildChecklistTimelineHTML\(a\)\}/);
  assert.match(pro, /core\.buildChecklistTimelineHTML\(a\)/);
  assert.match(app, /cards: s\.concat\(expandChecklistForAnnual\(s\)\)/);
  assert.match(pro, /core\.expandChecklistForAnnual\(s\)/);
  assert.match(read("app/pro-annual.js"), /ev\.card\._chkOf/);
  assert.equal((read("app/index.html").match(/data-chk-marks-toggle/g) || []).length, 2, "botão no Gantt pessoal e no profissional");
});

test("layout: data do checklist sem quebra, botão de densidade visível, sem vão abaixo do Gantt, aviso escondido de verdade", () => {
  const css = read("app/styles.css");
  assert.match(css, /\.subtask-due-btn \{ white-space: nowrap; flex-shrink: 0; \}/);
  assert.match(css, /html\[data-ui-style\] \.gantt-density-group \.btn\.ghost\[aria-pressed="true"\]/);
  assert.match(css, /\.toast:not\(\.show\) \{ opacity: 0; visibility: hidden;/);
  assert.match(read("app/nova.css"), /body\.mb-shell \.app-main-wrap > main \{ padding-bottom: 14px; \}/);
  assert.match(read("app/billing.css"), /\.mpb-ref-link \.mpb-btn \{ flex: 0 0 auto; white-space: nowrap; \}/);
});

test("Visage: mostrar/ocultar datas, tipo padrão dos cartões e projeto novo", () => {
  const bz = read("app/bizagi-pro.js");
  assert.match(bz, /tbBtn\("dates", "calendar"/);
  assert.match(bz, /n\.dueDate && !d\.hideDates/);
  assert.match(bz, /data-ctype/);
  assert.match(bz, /data-deftype/);
  assert.match(bz, /async function materializeToNewProject\(name, startDate, cfg\)/);
  assert.match(read("app/pro.js"), /createProject: async \(name, data\) =>/);
  const Core = require(path.join(ROOT, "app/bizagi-core.js"));
  const d = Core.sanitizeDiagram({ id: "bz1", title: "T", hideDates: true, lanes: [], nodes: [], edges: [] });
  assert.equal(d.hideDates, true, "a opção fica salva no diagrama");
  assert.equal(Core.sanitizeDiagram({ id: "bz2", hideDates: "sim" }).hideDates, undefined);
});

function fakeCtx(users) {
  const db = { users: Object.fromEntries(users.map(u => [u.id, u])), diagramShares: {} };
  const notifs = [];
  let current = users[0];
  const ctx = {
    getDb: () => db,
    getAuthUser: () => (current ? { user: current } : null),
    sendJson: (res, status, body) => { res.status = status; res.body = body; },
    readBody: async req => req.body,
    checkRateLimit: () => ({ allowed: true }),
    findUserByAnyEmail: email => users.find(u => u.email === String(email).toLowerCase()) || null,
    pushNotificationToUser: (uid, p) => notifs.push({ uid, ...p }),
    saveDb: () => {}
  };
  return { ctx, db, notifs, as: u => { current = u; } };
}

test("enviar cópia: só a pessoa destinatária vê, importa uma vez, vínculos com cartões removidos", async () => {
  const DiagramShare = require(path.join(ROOT, "server/diagram-share.js"));
  const ana = { id: "u_ana", name: "Ana", email: "ana@example.test" };
  const bia = { id: "u_bia", name: "Bia", email: "bia@example.test" };
  const { ctx, db, notifs, as } = fakeCtx([ana, bia]);
  const routes = DiagramShare.install(ctx);
  const call = async (method, p, body) => {
    const res = {};
    const u = new URL(`http://x${p}`);
    const handled = await routes.handle({ method, body }, res, u.pathname, u);
    return { handled, ...res };
  };
  const item = { id: "bz9", title: "Contratação", cardId: "c_ana", lanes: [{ id: "l1", name: "RH" }],
    nodes: [{ id: "n1", type: "task", label: "Aprovar", laneId: "l1", cardId: "c_x", x: 0, y: 0 }], edges: [] };
  let r = await call("POST", "/api/diagram-shares", { kind: "bizagi", email: "ninguem@example.test", item });
  assert.equal(r.status, 404);
  r = await call("POST", "/api/diagram-shares", { kind: "bizagi", email: "ana@example.test", item });
  assert.equal(r.status, 400, "não envia para si mesmo");
  r = await call("POST", "/api/diagram-shares", { kind: "bizagi", email: "BIA@example.test", item });
  assert.equal(r.status, 200);
  assert.equal(notifs[0].uid, "u_bia");
  assert.equal(notifs[0].actionKey, "diagram_received");
  r = await call("GET", "/api/diagram-shares?kind=bizagi");
  assert.equal(r.body.items.length, 0, "quem enviou não vê como recebido");
  as(bia);
  r = await call("GET", "/api/diagram-shares?kind=bizagi");
  assert.equal(r.body.items.length, 1);
  assert.equal(r.body.items[0].fromName, "Ana");
  assert.equal(r.body.items[0].item, undefined, "a lista não carrega o diagrama inteiro");
  const id = r.body.items[0].id;
  r = await call("POST", `/api/diagram-shares/${id}/accept`, {});
  assert.equal(r.status, 200);
  assert.equal(r.body.item.cardId, undefined);
  assert.ok(r.body.item.nodes.every(n => !n.cardId), "sem vínculo com cartões de quem enviou");
  assert.equal(db.diagramShares[id].item, undefined, "a cópia não fica guardada no servidor depois de importada");
  r = await call("POST", `/api/diagram-shares/${id}/accept`, {});
  assert.equal(r.status, 409, "não importa duas vezes");
  as(ana);
  r = await call("POST", `/api/diagram-shares/${id}/decline`, {});
  assert.equal(r.status, 404, "só quem recebeu responde");
});

test("armazenamento guarda os envios de cópia no SQLite", () => {
  const st = read("server/storage.js");
  assert.match(st, /upsertKv\("diagramShares"/);
  assert.match(st, /row\.key === "diagramShares"/);
  assert.match(read("server/server.js"), /diagramShares: \{\}/);
});

test("projeto exemplo: opcional, datas a partir de hoje e primeiro projeto em branco", () => {
  const app = read("app/app.js");
  assert.match(app, /function rebaseExampleDates\(data\)/);
  assert.match(app, /isExampleTrip\(tr\) && tr\.role !== "viewer" && rebaseExampleDates\(tr\.data\)/);
  assert.match(app, /const initialPro = buildFirstBlankData\("professional"\);/);
  assert.match(app, /let initialData = buildFirstBlankData\("personal"\);/);
  assert.match(read("app/index.html"), /id="btnExampleOfferOpen"/);
  // executa a função de deslocamento de datas isoladamente
  const src = app.slice(app.indexOf("const EX_DATE_SKIP"), app.indexOf("/** Abre (ou cria) o projeto exemplo"));
  const fmtISO = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const sandbox = { fmtISO, Date, Math, Object, Array, String, Number, Set };
  vm.runInNewContext(`${src}; this.rebase = rebaseExampleDates;`, sandbox);
  const data = { activities: [{ start: "2027-01-08", end: "2027-01-10", subtasks: [{ dueDate: "2027-01-09" }], createdAt: "2020-01-01T00:00:00Z" }, { start: "2027-01-12T09:00", end: "2027-01-12" }],
    finance: { dailyRecords: { "2027-01-08": { v: 1 } } } };
  assert.equal(sandbox.rebase(data), true);
  const today = fmtISO(new Date());
  assert.equal(data.activities[0].start, today, "o primeiro evento começa hoje");
  const plus = n => { const d = new Date(); d.setDate(d.getDate() + n); return fmtISO(d); };
  assert.equal(data.activities[0].end, plus(2));
  assert.equal(data.activities[0].subtasks[0].dueDate, plus(1));
  assert.equal(data.activities[1].start, `${plus(4)}T09:00`);
  assert.ok(data.finance.dailyRecords[today], "chaves por data também acompanham");
  assert.equal(data.activities[0].createdAt, "2020-01-01T00:00:00Z", "carimbos de criação não mudam");
  assert.equal(sandbox.rebase(data), false, "só uma vez por dia");
});

test("traduções da v192 nos 7 idiomas", () => {
  const get = (o, p) => p.split(".").reduce((a, k) => (a == null ? a : a[k]), o);
  for (const l of LANGS) {
    const j = JSON.parse(read(`app/locales/${l}.json`));
    for (const k of ["dateRange.hint", "dateRange.titleRange", "gantt.chkMarks", "bizagi.tb.dates", "bizagi.newProj.new", "bizagi.gantt.cardType",
      "dshare.import", "dshare.sent", "example.offerOpen", "example.firstProject"]) assert.ok(get(j, k), `${l}: ${k}`);
    assert.ok(j["notif.act_diagram_received"], `${l}: notif`);
  }
});
