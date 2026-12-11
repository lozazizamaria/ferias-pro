/* ==========================================================================
   v118 — Quadro (Kanban) no desktop: arquivar coluna, arquivar e recriar com
   o mesmo nome, restaurar, excluir arquivada, reordenar colunas e barra
   superior oculta por padrão (preferência showTopBar). Mobile intacto.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);
const BC = require(path.join(ROOT_DIR, "app", "board-columns.js"));
const read = (rel) => fs.readFileSync(path.join(ROOT_DIR, rel), "utf8");

let seq = 0;
const uid = () => `n${++seq}`;
const NOW = "2026-12-11T15:30:00.000Z";

function proData() {
  return {
    mode: "professional",
    params: { doneColumnId: "done" },
    columns: [
      { id: "todo", title: "A Fazer", color: "#0284c7" },
      { id: "doing", title: "Em Andamento", color: "#2563eb" },
      { id: "done", title: "Concluído", color: "#10b981" }
    ],
    activities: [
      { id: "c1", name: "Um", columnId: "doing", attachments: [{ id: "att1", name: "a.pdf" }] },
      { id: "c2", name: "Dois", columnId: "doing" },
      { id: "c3", name: "Três", columnId: "doing", archived: true, archivedAt: "2026-01-01T00:00:00.000Z" },
      { id: "c4", name: "Quatro", columnId: "todo", relatedCardIds: ["c1"] },
      { id: "c5", name: "Cinco", columnId: "done", completed: true }
    ]
  };
}

test("arquivar: coluna sai do quadro, ganha archived/archivedAt e os cartões vão junto sem perder dados", () => {
  const d = proData();
  assert.equal(BC.countColumnCards(d, "doing", "professional"), 3);
  const res = BC.archiveColumn(d, "doing", { mode: "professional", now: NOW, uid });
  assert.equal(res.ok, true);
  assert.equal(res.count, 3);
  assert.deepEqual(d.columns.map(c => c.id), ["todo", "done"]);
  assert.equal(d.archivedColumns.length, 1);
  const arch = d.archivedColumns[0];
  assert.equal(arch.id, "doing");
  assert.equal(arch.archived, true);
  assert.equal(arch.archivedAt, NOW);
  assert.equal(arch.archivedIndex, 1);
  assert.equal(arch.title, "Em Andamento");

  const c1 = d.activities.find(a => a.id === "c1");
  assert.equal(c1.archivedColumnId, "doing");
  assert.equal(c1.archived, true, "some das visões ativas (Timeline, Gantt, Dashboard, relatórios)");
  assert.equal(c1.archivedViaColumn, true);
  assert.equal(c1.columnId, "doing", "mantém o columnId original");
  assert.deepEqual(c1.attachments, [{ id: "att1", name: "a.pdf" }], "anexos preservados");
  const c3 = d.activities.find(a => a.id === "c3");
  assert.equal(c3.archivedColumnId, "doing");
  assert.equal(c3.archivedAt, "2026-01-01T00:00:00.000Z", "já arquivado individualmente: data original preservada");
  assert.equal(c3.archivedViaColumn, undefined);
  assert.equal(d.activities.length, 5, "nenhum cartão é apagado");
  assert.equal(d.activities.filter(a => !a.archived).length, 2);

  assert.deepEqual(BC.listArchivedColumns(d, "professional"), [
    { id: "doing", title: "Em Andamento", color: "#2563eb", archivedAt: NOW, count: 3 }
  ]);
});

test("arquivar: não deixa o quadro sem colunas; doneColumnId da coluna arquivada é limpo", () => {
  const d = proData();
  BC.archiveColumn(d, "todo", { mode: "professional", now: NOW, uid });
  BC.archiveColumn(d, "doing", { mode: "professional", now: NOW, uid });
  const last = BC.archiveColumn(d, "done", { mode: "professional", now: NOW, uid });
  assert.equal(last.ok, false);
  assert.equal(last.error, "last_column");
  assert.equal(d.columns.length, 1);

  const d2 = proData();
  BC.archiveColumn(d2, "done", { mode: "professional", now: NOW, uid });
  assert.equal(d2.params.doneColumnId, "");
  assert.equal(d2.archivedColumns[0].wasDoneColumn, true);
  BC.restoreColumn(d2, "done", { mode: "professional" });
  assert.equal(d2.params.doneColumnId, "done", "restaurar devolve a coluna de concluídos");
});

test("arquivar e recriar: mesmo nome, mesma posição e cor, coluna nova vazia e doneColumnId transferido", () => {
  const d = proData();
  const res = BC.archiveColumn(d, "done", { mode: "professional", recreate: true, now: NOW, uid });
  assert.equal(res.ok, true);
  assert.ok(res.created);
  const created = res.created;
  assert.notEqual(created.id, "done");
  assert.match(created.id, /^col_/);
  assert.equal(created.title, "Concluído");
  assert.equal(created.color, "#10b981");
  assert.deepEqual(d.columns.map(c => c.id), ["todo", "doing", created.id], "mesma posição");
  assert.equal(BC.countColumnCards(d, created.id, "professional"), 0, "coluna nova vazia");
  assert.equal(d.params.doneColumnId, created.id, "doneColumnId passa para a coluna nova");
  assert.equal(d.archivedColumns[0].id, "done");
  assert.equal(d.activities.find(a => a.id === "c5").archivedColumnId, "done");

  // recriar funciona mesmo com uma única coluna (o quadro nunca fica vazio)
  const one = { params: {}, columns: [{ id: "x", title: "Única", color: "#111111" }], activities: [{ id: "a", columnId: "x" }] };
  const r1 = BC.archiveColumn(one, "x", { mode: "professional", recreate: true, now: NOW, uid });
  assert.equal(r1.ok, true);
  assert.equal(one.columns.length, 1);
  assert.equal(one.columns[0].title, "Única");
});

test("restaurar: volta na posição original e reativa só os cartões arquivados pela coluna", () => {
  const d = proData();
  BC.archiveColumn(d, "doing", { mode: "professional", now: NOW, uid });
  const res = BC.restoreColumn(d, "doing", { mode: "professional", uid });
  assert.equal(res.ok, true);
  assert.equal(res.count, 3);
  assert.deepEqual(d.columns.map(c => c.id), ["todo", "doing", "done"]);
  const col = d.columns[1];
  assert.equal(col.archived, undefined);
  assert.equal(col.archivedAt, undefined);
  assert.equal(col.archivedIndex, undefined);
  assert.equal(d.archivedColumns.length, 0);
  const c1 = d.activities.find(a => a.id === "c1");
  assert.equal(c1.archived, false);
  assert.equal(c1.archivedColumnId, undefined);
  assert.equal(c1.archivedViaColumn, undefined);
  assert.equal(d.activities.find(a => a.id === "c3").archived, true, "arquivado individualmente continua arquivado");

  // arquivar + recriar + restaurar: as duas colunas coexistem, a original na posição de origem
  const d2 = proData();
  const rc = BC.archiveColumn(d2, "doing", { mode: "professional", recreate: true, now: NOW, uid });
  BC.restoreColumn(d2, "doing", { mode: "professional", uid });
  assert.deepEqual(d2.columns.map(c => c.id), ["todo", "doing", rc.created.id, "done"]);
  assert.equal(BC.countColumnCards(d2, "doing", "professional"), 3);
});

test("excluir permanentemente: remove a coluna arquivada, seus cartões e referências", () => {
  const d = proData();
  BC.archiveColumn(d, "doing", { mode: "professional", now: NOW, uid });
  const res = BC.deleteArchivedColumn(d, "doing", { mode: "professional" });
  assert.equal(res.ok, true);
  assert.equal(res.removed, 3);
  assert.deepEqual(d.activities.map(a => a.id), ["c4", "c5"]);
  assert.deepEqual(d.activities[0].relatedCardIds, []);
  assert.equal(d.archivedColumns.length, 0);
  assert.equal(BC.deleteArchivedColumn(d, "doing", { mode: "professional" }).ok, false);
});

test("desarquivar um cartão de coluna arquivada o leva para a 1ª coluna ativa", () => {
  const d = proData();
  BC.archiveColumn(d, "doing", { mode: "professional", now: NOW, uid });
  const c1 = d.activities.find(a => a.id === "c1");
  c1.archived = false;
  assert.equal(BC.detachCardFromArchivedColumn(d, c1, "professional"), true);
  assert.equal(c1.columnId, "todo");
  assert.equal(c1.archivedColumnId, undefined);
  assert.equal(BC.listArchivedColumns(d, "professional")[0].count, 2);
});

test("Modo Pessoal: personalColumns, personalColId e personalDoneColumnId (cartão sem lista cai na 1ª)", () => {
  const d = {
    params: { personalDoneColumnId: "pcol_done" },
    personalColumns: [
      { id: "pcol_a", title: "Assuntos", color: "#64748b" },
      { id: "pcol_done", title: "Concluído", color: "#10b981" }
    ],
    activities: [
      { id: "p1", personalColId: "pcol_a" },
      { id: "p2" },
      { id: "p3", personalColId: "pcol_done" }
    ]
  };
  assert.equal(BC.countColumnCards(d, "pcol_a", "personal"), 2);
  const res = BC.archiveColumn(d, "pcol_done", { mode: "personal", recreate: true, now: NOW, uid });
  assert.match(res.created.id, /^pcol_/);
  assert.equal(d.params.personalDoneColumnId, res.created.id);
  assert.equal(d.archivedPersonalColumns.length, 1);
  assert.equal(d.archivedColumns, undefined);
  const arch = BC.archiveColumn(d, "pcol_a", { mode: "personal", now: NOW, uid });
  assert.equal(arch.count, 2);
  assert.equal(d.activities.find(a => a.id === "p2").personalColId, "pcol_a", "cartão sem lista é fixado na coluna arquivada");
  BC.restoreColumn(d, "pcol_a", { mode: "personal" });
  assert.deepEqual(d.personalColumns.map(c => c.id), ["pcol_a", res.created.id]);
  assert.equal(d.activities.find(a => a.id === "p2").archived, false);
});

test("reordenar: moveColumn, vaga do ponteiro e vagas sem mudança", () => {
  const cols = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
  assert.equal(BC.moveColumn(cols, "a", "c", true), true);
  assert.deepEqual(cols.map(c => c.id), ["b", "c", "a", "d"]);
  assert.equal(BC.moveColumn(cols, "d", "b", false), true);
  assert.deepEqual(cols.map(c => c.id), ["d", "b", "c", "a"]);
  assert.equal(BC.moveColumn(cols, "b", "c", false), false, "já está antes de c");
  assert.equal(BC.moveColumn(cols, "x", "c", false), false);

  const rects = [{ left: 0, right: 100 }, { left: 110, right: 210 }, { left: 220, right: 320 }];
  assert.equal(BC.computeDropSlot(rects, 20), 0);
  assert.equal(BC.computeDropSlot(rects, 170), 2);
  assert.equal(BC.computeDropSlot(rects, 400), 3);
  const ids = ["a", "b", "c"];
  assert.equal(BC.slotToTarget(ids, "a", 0), null);
  assert.equal(BC.slotToTarget(ids, "a", 1), null);
  assert.deepEqual(BC.slotToTarget(ids, "a", 2), { refId: "c", after: false });
  assert.deepEqual(BC.slotToTarget(ids, "a", 3), { refId: "c", after: true });
  assert.deepEqual(BC.slotToTarget(ids, "c", 0), { refId: "a", after: false });
});

test("HTML/CSS/i18n: tudo novo só no desktop, popovers no portal, 7 idiomas e cache v118", () => {
  const html = read("app/index.html");
  assert.match(html, /id="btnMenuArchivedCards"[\s\S]*?<\/button>\s*<button type="button" id="btnMenuArchivedCols" class="bcol-desk-only"/, "logo abaixo de 'Mostrar cartões arquivados'");
  ["btnProColArchive", "btnProColArchiveRecreate", "btnPcolArchive", "btnPcolArchiveRecreate", "btnProArchivedCols", "btnPersonalArchivedCols", "proColArchiveBox", "pcolArchiveBox"]
    .forEach(id => assert.match(html, new RegExp(`id="${id}"`)));
  assert.ok(html.indexOf('src="board-columns.js?v=') < html.indexOf('src="pro.js?v='), "carrega antes do pro.js e do app.js");
  assert.match(html, /<link rel="stylesheet" href="board-columns\.css\?v=\d+">/);
  assert.ok(!/\?v=117/.test(html));
  assert.ok(!/\?v=117/.test(read("app/como-usar.html")));
  // a barra de contexto continua no DOM (código não apagado)
  assert.match(html, /<nav class="context-bar" id="appContextBar"/);

  const css = read("app/board-columns.css");
  assert.match(css, /@media \(min-width: 1024px\) \{\s*\/\* -+ 1\. Barra superior -+ \*\/\s*html:not\(\[data-topbar="show"\]\) #appContextBar \{ display: none !important; \}/);
  assert.match(css, /@media \(max-width: 1023\.98px\) \{\s*\.bcol-desk-only \{ display: none !important; \}/);
  assert.match(css, /\.bcol-overlay \{[^}]*z-index: var\(--z-dropdown, 5000\)/);
  assert.ok(!/stroke-width="(?!1\.75)/.test(read("app/board-columns.js")), "ícones outline 1.75");

  const sw = read("app/sw.js");
  const ver = JSON.parse(read("package.json")).version.split(".")[0];
  assert.ok(Number(ver) >= 118, "versão >= 118");
  assert.ok(sw.includes(`const CACHE = "my-plan-v${ver}";`));
  assert.ok(sw.includes(`const DATA_CACHE = "my-plan-data-v${ver}";`));
  assert.ok(sw.includes(`"/board-columns.js?v=${ver}"`));
  assert.ok(sw.includes(`"/board-columns.css?v=${ver}"`));
  assert.ok(read("app/shared-utils.js").includes(`const APP_ASSET_VER = "${ver}";`));
  assert.match(read("app/shared-utils.js"), /"archivedColumns", "archivedPersonalColumns"/);

  const pt = JSON.parse(read("app/locales/pt-BR.json"));
  const keys = Object.keys(pt.bcol);
  assert.ok(keys.length >= 25);
  ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"].forEach(lang => {
    const j = JSON.parse(read(`app/locales/${lang}.json`));
    keys.forEach(k => assert.ok(typeof j.bcol?.[k] === "string" && j.bcol[k].length, `${lang}: bcol.${k}`));
    ["topBarTitle", "topBarSub", "toastTopBarOn", "toastTopBarOff"].forEach(k => assert.ok(j.appearance?.[k], `${lang}: appearance.${k}`));
  });
  assert.equal(pt.bcol.archiveColumn, "Arquivar este quadro (coluna)");
  assert.equal(pt.bcol.archiveRecreate, "Arquivar e criar novo com o mesmo nome");
  assert.equal(pt.appearance.topBarTitle, "Exibir barra superior de navegação (trilha e busca)");
});

/* ---------- API: persistência real (reordenar, arquivar, recriar, restaurar, showTopBar) ---------- */
function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}
async function waitForHealth(baseUrl, child, timeoutMs = 15000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (child.exitCode !== null) throw new Error(`Servidor encerrou com código ${child.exitCode}`);
    try {
      const resp = await fetch(`${baseUrl}/api/health`);
      if (resp.ok) return;
    } catch {}
    await new Promise(r => setTimeout(r, 120));
  }
  throw new Error("Timeout aguardando /api/health");
}
async function api(baseUrl, pathname, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (opts.cookie) headers.Cookie = opts.cookie;
  let body = opts.body;
  if (body && typeof body === "object") {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(body);
  }
  const resp = await fetch(`${baseUrl}${pathname}`, { method: opts.method || "GET", headers, body });
  let json = null;
  try { json = await resp.json(); } catch {}
  const raw = typeof resp.headers.getSetCookie === "function" ? resp.headers.getSetCookie() : [];
  return { resp, json, setCookie: raw.map(c => c.split(";")[0]).filter(Boolean).join("; ") };
}

test("API: ordem das colunas, colunas arquivadas e showTopBar sobrevivem ao reload", async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-test-v118-"));
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(ROOT_DIR, "server", "server.js")], {
    cwd: ROOT_DIR,
    env: { ...process.env, SKIP_DOTENV: "1", PORT: String(port), HOST: "127.0.0.1", DATA_DIR: tmpDir, MASTER_KEY: "test_master_key_32_chars_minimum_ok!!", INBOUND_SMTP_PORT: "" },
    stdio: ["ignore", "pipe", "pipe"]
  });
  t.after(async () => {
    if (child.exitCode === null) {
      child.kill("SIGTERM");
      await new Promise(resolve => {
        const timer = setTimeout(() => { try { child.kill("SIGKILL"); } catch {} resolve(); }, 4000);
        child.once("exit", () => { clearTimeout(timer); resolve(); });
      });
    }
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  });
  await waitForHealth(baseUrl, child);

  const reg = await api(baseUrl, "/api/auth/register", {
    method: "POST",
    body: { name: "Quadro v118", email: "quadro118@example.com", password: "Quadro!Forte2026" }
  });
  assert.equal(reg.resp.status, 201);
  const cookie = reg.setCookie;

  const created = await api(baseUrl, "/api/trips", { method: "POST", cookie, body: { name: "Kanban v118", mode: "professional", data: proData() } });
  assert.equal(created.resp.status, 201);
  const tripId = created.json.trip.id;

  // cliente: reordena, arquiva e recria, e salva
  const data = proData();
  BC.moveColumn(data.columns, "todo", "done", false);
  const rc = BC.archiveColumn(data, "done", { mode: "professional", recreate: true, now: NOW, uid });
  BC.archiveColumn(data, "doing", { mode: "professional", now: NOW, uid });
  const put = await api(baseUrl, `/api/trips/${tripId}`, { method: "PUT", cookie, body: { name: "Kanban v118", mode: "professional", data } });
  assert.equal(put.resp.status, 200);

  const reload = await api(baseUrl, `/api/trips/${tripId}`, { cookie });
  const d = reload.json.trip.data;
  assert.deepEqual(d.columns.map(c => c.id), ["todo", rc.created.id]);
  assert.equal(d.params.doneColumnId, rc.created.id);
  assert.deepEqual(d.archivedColumns.map(c => [c.id, c.archived, c.archivedAt]), [["done", true, NOW], ["doing", true, NOW]]);
  assert.equal(d.activities.find(a => a.id === "c1").archivedColumnId, "doing");

  // restaura e salva de novo
  BC.restoreColumn(d, "doing", { mode: "professional" });
  await api(baseUrl, `/api/trips/${tripId}`, { method: "PUT", cookie, body: { name: "Kanban v118", mode: "professional", data: d } });
  const d2 = (await api(baseUrl, `/api/trips/${tripId}`, { cookie })).json.trip.data;
  assert.deepEqual(d2.columns.map(c => c.id), ["doing", "todo", rc.created.id], "volta na posição em que estava ao ser arquivada");
  assert.equal(d2.activities.find(a => a.id === "c1").archived, false);
  assert.deepEqual(d2.archivedColumns.map(c => c.id), ["done"]);

  // preferência da barra superior (padrão OFF, salva no servidor)
  const me = await api(baseUrl, "/api/auth/me", { cookie });
  assert.notEqual(me.json.user.appearance?.layout?.showTopBar, true);
  const pref = await api(baseUrl, "/api/auth/preferences", { method: "PUT", cookie, body: { appearance: { layout: { navPos: "left", showTopBar: true } } } });
  assert.ok(pref.resp.status < 300, `PUT /api/auth/preferences → ${pref.resp.status}`);
  const me2 = await api(baseUrl, "/api/auth/me", { cookie });
  assert.equal(me2.json.user.appearance.layout.showTopBar, true);
});
