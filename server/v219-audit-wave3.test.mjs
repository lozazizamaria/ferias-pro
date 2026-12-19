/* ==========================================================================
   v219 — Auditoria, Onda 3: integridade funcional, schemas, concorrência,
   anti-OOM e leitor OOXML pelo Central Directory.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const Ooxml = require(path.join(ROOT, "server", "ooxml.js"));
const Bizagi = require(path.join(ROOT, "server", "bizagi.js"));
const TripMerge = require(path.join(ROOT, "server", "trip-merge.js"));
const Resolver = require(path.join(ROOT, "app", "user-identity-resolver.js"));
const clone = v => JSON.parse(JSON.stringify(v));

function loadSharedUtils() {
  const win = {};
  const mod = { exports: {} };
  const fn = new Function("window", "self", "globalThis", "module", read("app/shared-utils.js") + "\n;return (window.MyPlanUtils || (module.exports || {}));");
  const u = fn(win, win, {}, mod);
  return u && u.moveCardToTrash ? u : mod.exports;
}

/* --------------------------- ZIP de teste (OOXML) --------------------------- */
function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
/** Monta um ZIP; streaming=true imita Google Docs/LibreOffice (bit 0x08, tamanhos só no Data Descriptor). */
function buildZip(files, { streaming = false } = {}) {
  const locals = [], centrals = [];
  let offset = 0;
  for (const f of files) {
    const name = Buffer.from(f.name);
    const raw = Buffer.from(f.data);
    const comp = zlib.deflateRawSync(raw);
    const crc = crc32(raw);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(streaming ? 0x08 : 0, 6); lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(streaming ? 0 : crc, 14); lh.writeUInt32LE(streaming ? 0 : comp.length, 18); lh.writeUInt32LE(streaming ? 0 : raw.length, 22);
    lh.writeUInt16LE(name.length, 26); lh.writeUInt16LE(0, 28);
    const parts = [lh, name, comp];
    if (streaming) {
      const dd = Buffer.alloc(16);
      dd.writeUInt32LE(0x08074b50, 0); dd.writeUInt32LE(crc, 4); dd.writeUInt32LE(comp.length, 8); dd.writeUInt32LE(raw.length, 12);
      parts.push(dd);
    }
    const local = Buffer.concat(parts);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(streaming ? 0x08 : 0, 8); ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(name.length, 28);
    ch.writeUInt32LE(offset, 42);
    centrals.push(Buffer.concat([ch, name]));
    locals.push(local);
    offset += local.length;
  }
  const cd = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(files.length, 8); eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(cd.length, 12); eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, eocd]);
}

test("A-19: leitor OOXML pelo Central Directory lê .docx/.pptx gravados em streaming", () => {
  const docXml = '<w:document><w:body><w:p><w:r><w:t>Ata &amp; decisões</w:t></w:r></w:p><w:p><w:r><w:t>Segunda linha</w:t></w:r></w:p></w:body></w:document>';
  const files = [{ name: "[Content_Types].xml", data: "<Types/>" }, { name: "word/document.xml", data: docXml }];
  for (const streaming of [false, true]) {
    const zip = buildZip(files, { streaming });
    const txt = Ooxml.extractOoxmlText(zip);
    assert.match(txt, /Ata & decisões/, `streaming=${streaming}`);
    assert.match(txt, /Segunda linha/);
    assert.match(Bizagi.extractOoxmlText(zip), /Ata & decisões/, "Bizagi usa o mesmo leitor");
  }
  // slides em ordem numérica (slide2 antes de slide10)
  const pptx = buildZip([
    { name: "ppt/slides/slide10.xml", data: "<p:sld><a:p><a:t>Dez</a:t></a:p></p:sld>" },
    { name: "ppt/slides/slide2.xml", data: "<p:sld><a:p><a:t>Dois</a:t></a:p></p:sld>" }
  ], { streaming: true });
  const ptxt = Ooxml.extractOoxmlText(pptx);
  assert.ok(ptxt.indexOf("Dois") < ptxt.indexOf("Dez"), ptxt);
  assert.equal(Ooxml.extractOoxmlText(Buffer.from("não é zip")), "");
  // uma cópia só: server.js e bizagi.js delegam para server/ooxml.js
  assert.doesNotMatch(read("server/server.js"), /0x04034b50\) break/);
  assert.match(read("server/server.js"), /OoxmlReader\.extractOoxmlText/);
});

test("A-18: unificar participantes do Splitwise soma payers e shares e remove acerto consigo mesmo", () => {
  const tripData = {
    activities: [],
    splitwise: {
      participants: [{ id: "p1", name: "Bia" }, { id: "p2", name: "Beatriz" }, { id: "p3", name: "Caio" }],
      expenses: [
        { id: "e1", amountCents: 9000, splitMode: "exact",
          payers: [{ participantId: "p1", amountCents: 4000 }, { participantId: "p2", amountCents: 5000 }],
          shares: [{ participantId: "p1", amountCents: 3000 }, { participantId: "p2", amountCents: 3000 }, { participantId: "p3", amountCents: 3000 }] }
      ],
      settlements: [{ id: "s1", fromId: "p1", toId: "p2", amountCents: 1000 }, { id: "s2", fromId: "p3", toId: "p1", amountCents: 500 }]
    }
  };
  Resolver.applyAssociationTransferToTripData(tripData, { name: "Bia" }, { name: "Beatriz" });
  const sw = tripData.splitwise;
  assert.deepEqual(sw.participants.map(p => p.id).sort(), ["p2", "p3"]);
  const e = sw.expenses[0];
  assert.deepEqual(e.payers, [{ participantId: "p2", amountCents: 9000 }]);
  const shares = Object.fromEntries(e.shares.map(s => [s.participantId, s.amountCents]));
  assert.deepEqual(shares, { p2: 6000, p3: 3000 });
  assert.equal(e.payers.reduce((s, p) => s + p.amountCents, 0), e.amountCents, "pago = valor da despesa");
  assert.deepEqual(sw.settlements.map(s => s.id), ["s2"], "acerto de alguém consigo mesmo some");
  assert.equal(sw.settlements[0].toId, "p2");
});

test("M-01: Lixeira guarda despesas do Splitwise e vínculos; restaurar devolve tudo; excluir de vez limpa", () => {
  const U = loadSharedUtils();
  const data = {
    columns: [{ id: "c1", title: "A fazer" }],
    activities: [
      { id: "a1", name: "Hotel", columnId: "c1", relatedCardIds: ["a2"] },
      { id: "a2", name: "Voo", columnId: "c1", relatedCardIds: ["a1"] }
    ],
    splitwise: { participants: [], expenses: [{ id: "x1", sourceActivityId: "a1", amountCents: 100 }, { id: "x2", amountCents: 50 }], settlements: [] }
  };
  const entry = U.moveCardToTrash(data, "a1", "Ana");
  assert.ok(entry);
  assert.deepEqual(data.splitwise.expenses.map(e => e.id), ["x2"], "despesa do cartão sai do cálculo enquanto está na Lixeira");
  assert.deepEqual(data.activities.find(a => a.id === "a2").relatedCardIds, ["a1"], "vínculo fica (oculto: o cartão não está na lista)");
  const card = U.restoreFromTrash(data, entry.id);
  assert.equal(card.id, "a1");
  assert.deepEqual(data.splitwise.expenses.map(e => e.id).sort(), ["x1", "x2"]);

  const entry2 = U.moveCardToTrash(data, "a1", "Ana");
  assert.equal(U.purgeTrashEntry(data, entry2.id), true);
  assert.deepEqual(data.activities.find(a => a.id === "a2").relatedCardIds, [], "exclusão definitiva tira o vínculo");
  assert.deepEqual(data.splitwise.expenses.map(e => e.id), ["x2"]);
  // expiração automática também limpa
  const d2 = { activities: [{ id: "b1", relatedCardIds: [] }, { id: "b2", relatedCardIds: ["b1"] }] };
  const e3 = U.moveCardToTrash(d2, "b1", "", Date.parse("2026-01-01"));
  assert.ok(e3);
  assert.equal(U.purgeExpiredTrash(d2, Date.parse("2026-03-01")), 1);
  assert.deepEqual(d2.activities[0].relatedCardIds, []);
  // no app, os vínculos só são removidos quando a Lixeira não está disponível
  assert.match(read("app/pro.js"), /if \(!entry\) \{\s*ctx\.data\.activities = [^\n]+\n\s*cleanupRemovedProCardRelations/);
  assert.match(read("server/whatsapp.js"), /entry\.splitwiseExpenses = linked/);
});

test("A-21: responsáveis — assigneesList e assignee andam juntos", () => {
  const U = loadSharedUtils();
  const card = { assigneesList: [{ name: "Ana", travels: true, travelMode: "aereo" }], assignee: "Ana" };
  U.setCardAssignees(card, ["Bia", "ana"]);
  assert.deepEqual(card.assigneesList.map(e => e.name), ["Bia", "ana"]);
  assert.equal(card.assignee, "Bia");
  assert.equal(card.assigneesList[1].travels, true, "mantém os dados de viagem de quem já estava");
  assert.deepEqual(U.cardAssigneeNames({ assignee: "Caio, Duda" }), ["Caio", "Duda"]);
  assert.deepEqual(U.cardAssigneeNames({ assigneesList: [{ name: "Eva" }], assignee: "Velho" }), ["Eva"]);
  U.setCardAssignees(card, []);
  assert.equal(card.assignee, "");
  assert.match(read("app/pro.js"), /setAsg\(\[\.\.\.cur, \{ name: ch\.addAssignee \}\]\)/);
  assert.match(read("app/pm-automations.js"), /card\.assignee = String\(card\.assigneesList\[0\]/);
  assert.match(read("app/mindmap-core.js"), /fromList\(c && c\.assigneesList\)/);
  assert.match(read("app/report-sections.js"), /c\.assigneesList\.map/);
});

test("A-17/M-02/M-03/M-08/M-13: ponte de estado, BI, hovercard, RecGuard, Maps/Wallet e polling", () => {
  const app = read("app/app.js");
  assert.match(app, /window\.MyPlanStateBridge = \{/);
  assert.match(app, /if \(!window\.FeriasApp\) window\.FeriasApp = window\.MyPlanStateBridge;/);
  assert.match(app, /completed: Boolean\(a\.completed \|\| a\.done\)/);
  const rs = read("app/report-studio.js");
  assert.equal((rs.match(/window\.MyPlanStateBridge \|\| window\.FeriasApp/g) || []).length, 3);
  const bi = read("app/pro-bi.js");
  assert.match(bi, /function cardMinutesCount\(c\)/);
  assert.match(bi, /c\.meetingLink/);
  assert.doesNotMatch(read("app/pro.js"), /: Boolean\(a\.done\);/);
  assert.match(read("app/agenda.js"), /const kept = Boolean\(html\) \|\| \(attOk && cardSaved\);/);
  assert.doesNotMatch(read("app/maps.js"), /`\$\{t\}, Brasil`/);
  const server = read("server/server.js");
  assert.doesNotMatch(server, /encodeURIComponent\(p \+ ", Brasil"\)/);
  assert.match(server, /sa\.private_key = String\(sa\.private_key\)\.replace\(\/\\\\n\/g, "\\n"\)/);
  assert.match(read("app/shared-utils.js"), /portal: \["portal-layer\.js", "MyPlanPortalLayer"\]/);
  assert.match(read("app/api.js"), /if \(!pollListenersBound\) \{/);
});

test("A-20: coleções que não são cartões juntam item a item (com exclusões)", () => {
  const base = [{ id: "m1", t: "a" }, { id: "m2", t: "b" }, { id: "m3", t: "c" }];
  // servidor: outra pessoa editou m1 e criou m4
  const server = [{ id: "m1", t: "a (outra pessoa)" }, { id: "m2", t: "b" }, { id: "m3", t: "c" }, { id: "m4", t: "nova" }];
  // cliente: editou m2, apagou m3, criou m5
  const client = [{ id: "m1", t: "a" }, { id: "m2", t: "b (eu)" }, { id: "m5", t: "minha" }];
  const diff = TripMerge.diffCollection(base, client);
  assert.deepEqual(diff, { changed: ["m2", "m5"], deleted: ["m3"] });
  const merged = TripMerge.mergeCollection(server, client, diff);
  assert.deepEqual(merged.map(x => `${x.id}:${x.t}`), ["m1:a (outra pessoa)", "m2:b (eu)", "m5:minha", "m4:nova"]);

  const out = { splitwise: { currency: "BRL", expenses: client } };
  TripMerge.mergeCollections(out, { splitwise: { currency: "BRL", expenses: server } }, { splitwise: { currency: "USD", expenses: client } }, { "splitwise.expenses": diff });
  assert.equal(out.splitwise.currency, "BRL");
  assert.equal(out.splitwise.expenses.length, 4);
  const api = read("app/api.js");
  assert.match(api, /changes: \{ cards, deleted, keys, items \}/);
  assert.match(api, /function mergeItemChanges\(older, newer\)/);
});

test("A-16/M-12/M-14: limites de leitura, varreduras, órfãos, keep-alive, auditoria e dono unificado", () => {
  const server = read("server/server.js");
  assert.match(server, /function sweepTmpUploadsDir\(/);
  assert.match(server, /function pruneExpiredCollections\(/);
  assert.match(server, /sweepSpool\(3 \* 3600 \* 1000\)/);
  assert.match(read("server/whatsapp.js"), /function sweepSpool\(/);
  assert.match(server, /out\.truncated = true;/);
  assert.match(server, /refs\.truncated \? \[\]/);
  assert.match(server, /server\.keepAliveTimeout = 65000;/);
  assert.match(server, /server\.headersTimeout = 66000;/);
  assert.match(server, /const ROOT_DIR = path\.resolve\(__dirname, "\.\."\);/);
  assert.match(server, /r\.requestedById \|\| r\.requesterId/);
  assert.match(server, /function isTripOwnerUser\(trip, user\)/);
  assert.ok((server.match(/isTripOwnerUser\(/g) || []).length >= 7);
  assert.match(server, /SUMMARIZE_MAX_FILE_BYTES/);
  assert.match(server, /fs\.openAsBlob/);
  assert.doesNotMatch(server, /body: fs\.readFileSync\(up\.path\)/);
  assert.match(server, /actionKey: "cards_bulk_updated"/);
  assert.match(server, /notif\.extraCount = /);
  assert.match(read("server/diagram-share.js"), /diagram-share-miss:/);
  for (const l of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const j = JSON.parse(read(`app/locales/${l}.json`));
    assert.match(String(j["notif.act_cards_bulk_updated"] || ""), /\{count\}/, l);
  }
});

async function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => { const a = srv.address(); srv.close(() => resolve(a.port)); });
  });
}

test("API: gravação a partir de versão antiga junta mapas mentais e despesas sem apagar o trabalho dos outros", async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-v219-"));
  t.after(() => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} });
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const env = { ...process.env, SKIP_DOTENV: "1", PORT: String(port), HOST: "127.0.0.1", DATA_DIR: tmp, DISABLE_BACKGROUND_JOBS: "1",
    MASTER_KEY: "test_master_key_32_chars_minimum_ok!!", MYPLAN_NO_ALERT_MAIL: "1", INBOUND_SMTP_PORT: "" };
  const child = spawn(process.execPath, [path.join(ROOT, "server", "server.js")], { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"] });
  t.after(async () => {
    if (child.exitCode === null) {
      child.kill("SIGTERM");
      await new Promise(r => { const tm = setTimeout(() => { try { child.kill("SIGKILL"); } catch {} r(); }, 4000); child.once("exit", () => { clearTimeout(tm); r(); }); });
    }
  });
  const t0 = Date.now();
  for (;;) {
    if (child.exitCode !== null) throw new Error("servidor encerrou");
    try { if ((await fetch(`${base}/api/health`)).ok) break; } catch {}
    if (Date.now() - t0 > 10000) throw new Error("timeout /api/health");
    await new Promise(r => setTimeout(r, 120));
  }
  const cookieOf = r => (r.headers.getSetCookie?.() || [r.headers.get("set-cookie")]).map(c => String(c).split(";")[0]).join("; ");
  const api = async (method, url, cookie, body) => {
    const r = await fetch(`${base}${url}`, { method, headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, data: await r.json().catch(() => ({})), cookie: cookieOf(r) };
  };
  let r = await api("POST", "/api/auth/register", null, { name: "Ana", email: "ana.v219@example.test", password: "Forte!Password2026" });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const ana = r.cookie;
  const data0 = {
    mode: "professional", title: "Projeto", columns: [{ id: "c1", title: "A fazer" }], activities: [],
    mindmaps: [{ id: "mm1", title: "Mapa 1" }, { id: "mm2", title: "Mapa 2" }],
    splitwise: { participants: [{ id: "p1", name: "Ana" }], expenses: [{ id: "x1", amountCents: 100 }], settlements: [] }
  };
  r = await api("POST", "/api/trips", ana, { name: "Projeto", mode: "professional", data: data0 });
  assert.ok(r.status === 200 || r.status === 201, JSON.stringify(r.data));
  const tripId = r.data.trip.id;
  r = await api("GET", `/api/trips/${tripId}`, ana);
  const baseRev = r.data.trip.revision;
  const baseData = r.data.trip.data;

  // pessoa 1: cria mm3 e a despesa x2
  const d1 = clone(baseData);
  d1.mindmaps.push({ id: "mm3", title: "Mapa 3 (pessoa 1)" });
  d1.splitwise.expenses.push({ id: "x2", amountCents: 200 });
  r = await api("PUT", `/api/trips/${tripId}`, ana, { mode: "professional", data: d1, baseRevision: baseRev,
    changes: { cards: [], deleted: [], keys: ["mindmaps", "splitwise"], items: { mindmaps: { changed: ["mm3"], deleted: [] }, "splitwise.expenses": { changed: ["x2"], deleted: [] } } } });
  assert.equal(r.status, 200, JSON.stringify(r.data));

  // pessoa 2 (mesma base): renomeia mm1, apaga mm2 e cria x3
  const d2 = clone(baseData);
  d2.mindmaps = [{ id: "mm1", title: "Mapa 1 (pessoa 2)" }];
  d2.splitwise.expenses.push({ id: "x3", amountCents: 300 });
  r = await api("PUT", `/api/trips/${tripId}`, ana, { mode: "professional", data: d2, baseRevision: baseRev,
    changes: { cards: [], deleted: [], keys: ["mindmaps", "splitwise"], items: { mindmaps: { changed: ["mm1"], deleted: ["mm2"] }, "splitwise.expenses": { changed: ["x3"], deleted: [] } } } });
  assert.equal(r.status, 200, JSON.stringify(r.data));

  r = await api("GET", `/api/trips/${tripId}`, ana);
  const final = r.data.trip.data;
  assert.deepEqual(final.mindmaps.map(m => `${m.id}:${m.title}`).sort(), ["mm1:Mapa 1 (pessoa 2)", "mm3:Mapa 3 (pessoa 1)"]);
  assert.deepEqual(final.splitwise.expenses.map(e => e.id).sort(), ["x1", "x2", "x3"]);
});

test("v219+: cache-busting coerente", () => {
  const ver = Number(JSON.parse(read("package.json")).version.split(".")[0]);
  assert.ok(ver >= 219);
  assert.match(read("app/sw.js"), new RegExp(`my-plan-v${ver}`));
  assert.match(read("app/index.html"), new RegExp(`\\?v=${ver}`));
  assert.match(read("package.json"), /server\/v219-audit-wave3\.test\.mjs/);
});
