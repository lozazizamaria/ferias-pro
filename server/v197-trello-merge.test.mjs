/* ==========================================================================
   v197 — Importar quadro do Trello (.json) e Unificar projetos
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const TI = require("../app/trello-import.js");
const PM = require("../app/project-merge.js");
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT_DIR, rel), "utf8");
const LANGS = ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"];

/* quadro mínimo no formato da exportação do Trello */
function board() {
  return {
    id: "5ccaf41d079cbd2c5fd13c3c", name: "GT Teste", shortLink: "abc", prefs: {}, labelNames: {},
    lists: [
      { id: "L1", name: "A FAZER", closed: false, pos: 100, color: null },
      { id: "L2", name: "CONCLUÍDO", closed: false, pos: 300, color: "green" },
      { id: "L3", name: "Antiga", closed: true, pos: 200 }
    ],
    labels: [
      { id: "lb1", name: "PRIORIDADE", color: "red_dark" },
      { id: "lb2", name: "", color: "blue" }
    ],
    members: [{ id: "m1", fullName: "Ana Lima", username: "ana" }, { id: "m2", fullName: "Bruno", username: "bruno" }],
    customFields: [{ id: "cf1", name: "Processo", type: "text" }, { id: "cf2", name: "Fase", type: "list", options: [{ id: "o1", value: { text: "Fase 2" } }] }],
    cards: [
      { id: "641a08db6213750dbd140a80", name: "Segundo", idList: "L1", pos: 2000, closed: false, desc: "Descrição **md**", due: "2026-03-10T15:30:00.000Z", start: "2026-03-01T12:00:00.000Z", dueComplete: false, idLabels: ["lb1"], idMembers: ["m1", "m2"], attachments: [{ id: "at1", name: "oficio.pdf", url: "https://trello.com/1/cards/x/attachments/at1/download/oficio.pdf", isUpload: true, bytes: 1234, mimeType: "application/pdf", date: "2026-03-02T10:00:00.000Z" }, { id: "at2", name: "Drive", url: "https://drive.google.com/x", isUpload: false }], cover: { color: "purple", idAttachment: null }, coordinates: { latitude: -15.8, longitude: -47.9 }, locationName: "Brasília", shortUrl: "https://trello.com/c/AAA", customFieldItems: [{ idCustomField: "cf1", value: { text: "123/2026" } }, { idCustomField: "cf2", idValue: "o1" }] },
      { id: "641a08db6213750dbd140a81", name: "Primeiro", idList: "L1", pos: 1000, closed: false, desc: "", due: null, start: null, idLabels: [], idMembers: [], attachments: [] },
      { id: "641a08db6213750dbd140a82", name: "Feito", idList: "L2", pos: 1, closed: false, due: "2026-02-01T12:00:00.000Z", dueComplete: true, idLabels: ["lb2"], idMembers: [], attachments: [] },
      { id: "641a08db6213750dbd140a83", name: "Arquivado", idList: "L1", pos: 5, closed: true, dateClosed: "2026-01-05T10:00:00.000Z", idLabels: [], idMembers: [], attachments: [] },
      { id: "641a08db6213750dbd140a84", name: "Na lista arquivada", idList: "L3", pos: 1, closed: false, idLabels: [], idMembers: [], attachments: [] }
    ],
    checklists: [
      { id: "ck1", idCard: "641a08db6213750dbd140a80", name: "Etapas", pos: 1, checkItems: [
        { id: "i2", name: "Assinar", pos: 2, state: "incomplete", due: "2026-03-05T12:00:00.000Z", idMember: "m2" },
        { id: "i1", name: "Redigir", pos: 1, state: "complete" }
      ] },
      { id: "ck2", idCard: "641a08db6213750dbd140a80", name: "Viagem", pos: 2, checkItems: [{ id: "i3", name: "Hotel", pos: 1, state: "incomplete" }] }
    ],
    actions: [
      { id: "ac1", type: "commentCard", date: "2026-03-03T13:00:00.000Z", idMemberCreator: "m1", data: { text: "Primeiro comentário", card: { id: "641a08db6213750dbd140a80" } }, memberCreator: { id: "m1", fullName: "Ana Lima" } },
      { id: "ac2", type: "commentCard", date: "2026-03-04T13:00:00.000Z", idMemberCreator: "mX", data: { text: "De quem saiu", card: { id: "641a08db6213750dbd140a80" } }, memberCreator: { id: "mX", fullName: "Carlos Ex" } },
      { id: "ac3", type: "updateCard", date: "2026-03-04T13:00:00.000Z", data: { card: { id: "641a08db6213750dbd140a80" } } }
    ]
  };
}

test("reconhece a exportação do Trello e não confunde com Backup do Ziza", () => {
  assert.equal(TI.isTrelloBoard(board()), true);
  assert.equal(TI.isTrelloBoard({ activities: [], title: "x" }), false);
  const s = TI.summarizeBoard(board());
  assert.equal(s.cards, 5);
  assert.equal(s.lists, 2);
  assert.equal(s.archivedLists, 1);
  assert.equal(s.archivedCards, 2);
  assert.equal(s.checkItems, 3);
  assert.equal(s.comments, 2);
});

test("Profissional: listas, ordem, datas, etiquetas, membros, checklist, anexos, notas e arquivados", () => {
  const { data, stats } = TI.convertBoard(board(), { mode: "professional" });
  assert.deepEqual(data.columns.map(c => c.title), ["A FAZER", "CONCLUÍDO"]);
  assert.deepEqual(data.archivedColumns.map(c => c.title), ["Antiga"]);
  assert.equal(data.params.doneColumnId, data.columns[1].id, "lista Concluído vira a lista de concluídos");
  assert.equal(data.columns[1].color, TI.TRELLO_COLORS.green);
  assert.equal(stats.cards, 5);
  const by = n => data.activities.find(a => a.name === n);
  const seg = by("Segundo");
  assert.ok(by("Primeiro").order < seg.order, "ordem da lista segue a posição do Trello");
  assert.equal(seg.start, TI.splitDateTime("2026-03-01T12:00:00.000Z").date);
  assert.equal(seg.end, TI.splitDateTime("2026-03-10T15:30:00.000Z").date);
  assert.equal(seg.endTime, TI.splitDateTime("2026-03-10T15:30:00.000Z").time);
  assert.equal(seg.priority, "Alta", "etiqueta PRIORIDADE vira prioridade Alta");
  assert.equal(seg.labels.length, 1);
  assert.equal(data.labels.find(l => l.id === seg.labels[0]).color, TI.TRELLO_COLORS.red_dark);
  assert.deepEqual(seg.assigneesList.map(a => a.name), ["Ana Lima", "Bruno"]);
  assert.deepEqual(seg.subtasks.map(s => [s.text, s.done]), [["Etapas: Redigir", true], ["Etapas: Assinar", false], ["Viagem: Hotel", false]]);
  assert.equal(seg.subtasks[1].assignee, "Bruno");
  assert.equal(seg.subtasks[1].dueDate, TI.splitDateTime("2026-03-05T12:00:00.000Z").date);
  assert.equal(seg.progress, 33);
  assert.equal(seg.attachments.length, 2);
  assert.ok(seg.attachments.every(a => a.isLink && a.url));
  assert.equal(seg.attachments[0].trelloUpload, true);
  assert.equal(seg.coverColor, TI.TRELLO_COLORS.purple);
  assert.equal(seg.location, "Brasília");
  assert.equal(seg.locationLat, -15.8);
  assert.match(seg.notes, /^Descrição \*\*md\*\*/);
  assert.match(seg.notes, /- Processo: 123\/2026/);
  assert.match(seg.notes, /- Fase: Fase 2/);
  assert.match(seg.notes, /Ana Lima: Primeiro comentário/);
  assert.match(seg.notes, /Carlos Ex: De quem saiu/);
  assert.match(seg.notes, /https:\/\/trello\.com\/c\/AAA/);
  assert.equal(seg.trelloId, "641a08db6213750dbd140a80");
  assert.equal(seg.createdAt, "2023-03-21T19:43:23.000Z");
  assert.equal(by("Primeiro").start, "", "cartão sem data fica sem data");
  assert.equal(by("Feito").completed, true);
  assert.equal(by("Feito").progress, 100);
  assert.equal(by("Arquivado").archived, true);
  const inArch = by("Na lista arquivada");
  assert.equal(inArch.archived, true);
  assert.equal(inArch.archivedViaColumn, true);
  assert.equal(inArch.archivedColumnId, data.archivedColumns[0].id);
});

test("sem arquivados quando a pessoa desmarca a opção", () => {
  const { data, stats } = TI.convertBoard(board(), { mode: "professional", includeArchived: false });
  assert.equal(data.activities.length, 3);
  assert.equal(data.archivedColumns.length, 0);
  assert.equal(stats.skippedArchived, 2);
});

test("Pessoal: colunas pessoais, etiquetas viram tags e concluído vira done", () => {
  const { data } = TI.convertBoard(board(), { mode: "personal" });
  assert.deepEqual(data.personalColumns.map(c => c.title), ["A FAZER", "CONCLUÍDO"]);
  const seg = data.activities.find(a => a.name === "Segundo");
  assert.equal(seg.personalColId, data.personalColumns[0].id);
  assert.deepEqual(seg.tags, ["PRIORIDADE"]);
  assert.equal(data.activities.find(a => a.name === "Feito").done, true);
  assert.equal(data.params.personalDoneColumnId, data.personalColumns[1].id);
  const fresh = TI.buildNewProjectData({ mode: "personal", personalColumns: [{ id: "pcol_x", title: "X" }], params: { travelers: 2 }, activities: [] }, { data }, "Meu quadro");
  assert.equal(fresh.title, "Meu quadro");
  assert.equal(fresh.params.travelers, 2);
  assert.deepEqual(fresh.personalColumns.map(c => c.title), ["A FAZER", "CONCLUÍDO"]);
});

test("juntar em projeto existente: aproveita listas/etiquetas de mesmo nome e não duplica na reimportação", () => {
  const target = {
    mode: "professional",
    columns: [{ id: "todo", title: "A Fazer" }, { id: "done", title: "Concluído" }],
    labels: [{ id: "lbl_urgente", name: "Prioridade", color: "#ef4444" }],
    params: {},
    activities: [{ id: "x1", name: "Já existia", columnId: "todo", order: 7 }]
  };
  const conv = TI.convertBoard(board(), { mode: "professional" });
  const st = PM.mergeProjectData(target, conv.data, { dedupeKey: "trelloId" });
  assert.equal(st.added, 5);
  assert.equal(st.columnsAdded, 0, "A FAZER = A Fazer e CONCLUÍDO = Concluído (sem acento/caixa)");
  assert.equal(target.columns.length, 2);
  assert.equal(st.labelsAdded, 1, "PRIORIDADE já existe; só a etiqueta sem nome é nova");
  const seg = target.activities.find(a => a.name === "Segundo");
  assert.equal(seg.columnId, "todo");
  assert.deepEqual(seg.labels, ["lbl_urgente"]);
  assert.ok(target.activities.filter(a => a.columnId === "todo" && a.id !== "x1").every(a => a.order > 7), "novos vão depois dos que já estavam");
  const again = PM.mergeProjectData(target, TI.convertBoard(board(), { mode: "professional" }).data, { dedupeKey: "trelloId" });
  assert.equal(again.added, 0);
  assert.equal(again.skipped, 5);
});

test("unificar: ids repetidos ganham id novo e vínculos/dependências são remapeados", () => {
  const target = { mode: "professional", columns: [{ id: "c1", title: "Fila" }], activities: [{ id: "A", name: "A", columnId: "c1", order: 0 }] };
  const source = {
    mode: "professional",
    columns: [{ id: "c1", title: "Outra" }],
    labels: [{ id: "l9", name: "Verde", color: "#0f0" }],
    customTags: ["Obra"],
    checklist: [{ id: "k1", item: "Geral" }],
    activities: [
      { id: "A", name: "A de fora", columnId: "c1", order: 0, relatedCardIds: ["B"], labels: ["l9"] },
      { id: "B", name: "B", columnId: "c1", order: 1, relatedCardIds: ["A"], deps: [{ id: "A", type: "FS", lag: 0 }] }
    ]
  };
  const st = PM.mergeProjectData(target, source, { sourceName: "Projeto 2" });
  assert.equal(st.added, 2);
  assert.equal(st.columnsAdded, 1);
  const newA = target.activities.find(a => a.name === "A de fora");
  const B = target.activities.find(a => a.name === "B");
  assert.notEqual(newA.id, "A");
  assert.deepEqual(B.relatedCardIds, [newA.id]);
  assert.equal(B.deps[0].id, newA.id);
  assert.notEqual(newA.columnId, "c1", "lista com nome diferente e id repetido vira lista nova");
  assert.equal(newA.originProject, "Projeto 2");
  assert.deepEqual(target.customTags, ["Obra"]);
  assert.equal(target.checklist.length, 1);
  assert.equal(target.labels.length, 1);
});

test("interface: menu, modal de novo projeto, scripts e i18n nos 7 idiomas", () => {
  const html = read("app/index.html");
  assert.match(html, /id="btnImportTrello" data-i18n="nav\.menu\.importTrello"/);
  assert.match(html, /id="btnMergeProjects" data-i18n="nav\.menu\.mergeProjects"/);
  assert.match(html, /id="nt-trelloBtn"/);
  assert.match(html, /<script src="trello-import\.js\?v=\d+"(?: defer)?><\/script>/);
  assert.match(html, /<script src="project-merge\.js\?v=\d+"(?: defer)?><\/script>/);
  const app = read("app/app.js");
  for (const fn of ["openTrelloImportDialog", "openMergeProjectsDialog", "writableProjectList"]) assert.match(app, new RegExp(`function ${fn}\\(`));
  assert.match(app, /isTrelloBoard\(raw\)\) return openTrelloImportDialog/);
  assert.match(read("app/api.js"), /\/absorb`/);
  const keys = ["nav.menu.importTrello", "nav.menu.mergeProjects", "trelloImport.title", "trelloImport.summary", "trelloImport.new", "trelloImport.existing", "trelloImport.includeArchived", "trelloImport.note", "trelloImport.doneExisting", "trelloImport.secComments", "mergeProjects.title", "mergeProjects.intro", "mergeProjects.warn", "mergeProjects.notOwner", "mergeProjects.done", "mergeProjects.go"];
  for (const lang of LANGS) {
    const j = JSON.parse(read(`app/locales/${lang}.json`));
    for (const k of keys) assert.ok(k.split(".").reduce((o, p) => (o == null ? o : o[p]), j), `${lang}: ${k}`);
  }
});

/* ---------- API: POST /api/trips/:id/absorb ---------- */
const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-v197-"));
const PORT = 3597;
const BASE = `http://127.0.0.1:${PORT}`;
let proc = null;
async function api(pathname, { method = "GET", cookie = "", body = null } = {}) {
  const headers = { Origin: BASE };
  if (cookie) headers.Cookie = cookie;
  if (body !== null) headers["Content-Type"] = "application/json";
  const res = await fetch(`${BASE}${pathname}`, { method, headers, body: body !== null ? JSON.stringify(body) : undefined });
  let data = null;
  try { data = await res.json(); } catch {}
  const m = (res.headers.get("set-cookie") || "").match(/fp_sid=([^;]+)/);
  return { status: res.status, data, cookie: m ? `fp_sid=${m[1]}` : cookie };
}
test.before(async () => {
  proc = spawn(process.execPath, ["server/server.js"], {
    cwd: ROOT_DIR,
    env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", DATA_DIR: TMP_DIR, SKIP_DOTENV: "1", TRUST_PROXY: "0", DISABLE_INBOUND_SMTP: "1" },
    stdio: "ignore"
  });
  const start = Date.now();
  while (Date.now() - start < 10000) {
    try { if ((await fetch(`${BASE}/api/auth/config`)).ok) return; } catch {}
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error("servidor de teste v197 não iniciou");
});
test.after(async () => {
  if (proc) { proc.kill("SIGTERM"); await new Promise(r => setTimeout(r, 250)); }
  try { fs.rmSync(TMP_DIR, { recursive: true, force: true }); } catch {}
});

test("API: importa Trello em projeto existente e unifica projetos (origem some, anexos e acesso vão junto)", async () => {
  const reg = await api("/api/auth/register", { method: "POST", body: { name: "Dona", email: "dona197@test.com", password: "StrongPassword!123" } });
  assert.equal(reg.status, 201);
  const other = await api("/api/auth/register", { method: "POST", body: { name: "Outra", email: "outra197@test.com", password: "StrongPassword!123" } });
  const mk = async (name, acts) => (await api("/api/trips", { method: "POST", cookie: reg.cookie, body: { name, mode: "professional", data: { mode: "professional", title: name, columns: [{ id: "todo", title: "A Fazer" }], activities: acts } } })).data.trip.id;
  const t1 = await mk("Principal", [{ id: "a1", name: "Um", columnId: "todo", order: 0 }]);
  const t2 = await mk("Segundo", [{ id: "a1", name: "Dois", columnId: "todo", order: 0, relatedCardIds: [] }]);

  // Trello -> projeto existente (e de novo, sem duplicar)
  const conv = TI.convertBoard(board(), { mode: "professional" });
  let r = await api(`/api/trips/${t1}/absorb`, { method: "POST", cookie: reg.cookie, body: { data: conv.data, dedupeKey: "trelloId" } });
  assert.equal(r.status, 200);
  assert.equal(r.data.stats.added, 5);
  r = await api(`/api/trips/${t1}/absorb`, { method: "POST", cookie: reg.cookie, body: { data: conv.data, dedupeKey: "trelloId" } });
  assert.equal(r.data.stats.added, 0);
  assert.equal(r.data.stats.skipped, 5);

  // Anexo enviado ao projeto 2 + compartilhamento do projeto 2
  const up = await api(`/api/trips/${t2}/attachments`, { method: "POST", cookie: reg.cookie, body: { fileName: "nota.txt", mimeType: "text/plain", base64Data: "b2k=", activityId: "a1" } });
  const attId = up.data?.attachment?.id || "";
  assert.ok(attId, "anexo enviado");
  await api(`/api/trips/${t2}/share`, { method: "POST", cookie: reg.cookie, body: { email: "outra197@test.com", role: "editor" } });

  // Outra pessoa não pode absorver projeto que não é dela
  const deny = await api(`/api/trips/${t1}/absorb`, { method: "POST", cookie: other.cookie, body: { sourceIds: [t2] } });
  assert.equal(deny.status, 403);

  r = await api(`/api/trips/${t1}/absorb`, { method: "POST", cookie: reg.cookie, body: { sourceIds: [t2], name: "Tudo junto" } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.stats.projects, 1);
  assert.equal(r.data.stats.added, 1);
  const gone = await api(`/api/trips/${t2}`, { cookie: reg.cookie });
  assert.equal(gone.status, 404, "projeto de origem deixa de existir");
  const merged = await api(`/api/trips/${t1}`, { cookie: reg.cookie });
  assert.equal(merged.data.trip.name, "Tudo junto");
  const acts = merged.data.trip.data.activities;
  assert.equal(acts.length, 7);
  const dois = acts.find(a => a.name === "Dois");
  assert.notEqual(dois.id, "a1", "id repetido ganhou id novo");
  assert.equal(dois.originProject, "Segundo");
  if (attId) {
    const dl = await fetch(`${BASE}/api/attachments/${attId}`, { headers: { Cookie: reg.cookie } });
    assert.equal(dl.status, 200, "anexo continua acessível no projeto unificado");
  }
  assert.ok(merged.data.shares.some(s => s.targetEmail === "outra197@test.com"), "quem tinha acesso ao projeto absorvido passa a ter no unificado");
  const bad = await api(`/api/trips/${t1}/absorb`, { method: "POST", cookie: reg.cookie, body: {} });
  assert.equal(bad.status, 400);
});
