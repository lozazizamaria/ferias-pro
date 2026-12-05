/* ==========================================================================
   v96 — Regressões da auditoria 360° (segurança, anexos, identidade, e-mail,
   viagens, storage incremental e utilitários).
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const MailText = require("./mail-text.js");
const { createStorage } = require("./storage.js");
const Utils = require("../app/shared-utils.js");
const Engine = require("../app/travel-engine.js");
const Identity = require("../app/user-identity-resolver.js");

/* ---------------- Testes unitários (sem servidor) ---------------- */

test("A3: bytes Latin-1 declarados como UTF-8 não viram U+FFFD", () => {
  const latin1 = Buffer.from("Relatório de aprovação", "latin1");
  assert.equal(MailText.decodeBufferCharset(latin1, "utf-8"), "Relatório de aprovação");
  const utf8 = Buffer.from("Revisão Final", "utf8");
  assert.equal(MailText.decodeBufferCharset(utf8, "iso-8859-1"), "Revisão Final");
  assert.equal(MailText.decodeBufferCharset(utf8, "UTF-8"), "Revisão Final");
  assert.equal(MailText.decodeRfc2047("=?ISO-8859-1?Q?Relat=F3rio?="), "Relatório");
});

test("A4: limpeza do corpo remove tags literais, parágrafos repetidos e disclaimers duplicados", () => {
  const raw = [
    "Olá <i>equipe</i>, segue o plano.",
    "",
    "Atenciosamente,<br>Fulano",
    "",
    "Esta mensagem pode conter informação confidencial.",
    "",
    "Atenciosamente,<br>Fulano",
    "",
    "Esta mensagem pode conter informação confidencial e privilegiada."
  ].join("\n");
  const out = MailText.cleanInboundBodyText(raw);
  assert.ok(!out.includes("<i>"));
  assert.ok(out.includes("Olá equipe, segue o plano."));
  assert.equal(out.split("Atenciosamente").length - 1, 1, "assinatura repetida aparece uma vez");
  assert.equal((out.match(/Esta mensagem pode conter/g) || []).length, 1, "apenas um aviso legal");
  assert.ok(MailText.cleanInboundBodyText("x".repeat(30000)).length <= MailText.INBOUND_TEXT_MAX_CHARS + 10);
});

test("A1: storage SQLite incremental preserva audit log append-only e aplica deleções", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-v96-storage-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const emptyDb = () => ({ users: {}, sessions: {}, trips: {}, shares: [], attachments: {}, passwordResets: {}, admins: [], deletionRequests: [], notifications: [], systemSettings: {}, auditLogs: [], meta: {}, qtPlanningF39: null, userAssociations: [], emailVerifications: {} });
  let st = createStorage({ dataDir: dir, dbFile: path.join(dir, "db.json"), emptyDb });
  if (st.engine !== "sqlite-wal") { st.close(); t.skip("node:sqlite indisponível"); return; }
  const db = st.load();
  db.trips.t1 = { id: "t1", ownerId: "u1" };
  db.trips.t2 = { id: "t2", ownerId: "u1" };
  for (let i = 0; i < 4; i++) db.auditLogs.unshift({ id: `a${i}`, ts: i });
  st.saveSync(db);
  delete db.trips.t1;
  db.auditLogs.unshift({ id: "a4", ts: 4 });
  db.auditLogs.length = 2; // truncar memória não pode apagar histórico em disco
  st.saveSync(db);
  st.close();
  st = createStorage({ dataDir: dir, dbFile: path.join(dir, "db.json"), emptyDb });
  const back = st.load();
  st.close();
  assert.deepEqual(Object.keys(back.trips), ["t2"]);
  assert.deepEqual(back.auditLogs.map(a => a.id), ["a4", "a3", "a2", "a1", "a0"]);
});

test("A8/Q5: utilitários de data ISO e nome de arquivo com acentos", () => {
  assert.equal(Utils.toIsoTimestamp(0), "1970-01-01T00:00:00.000Z");
  assert.equal(Utils.toIsoTimestamp("1700000000000"), new Date(1700000000000).toISOString());
  assert.equal(Utils.toIsoTimestamp(1700000000), new Date(1700000000000).toISOString());
  assert.equal(Utils.toIsoTimestamp(""), "");
  assert.equal(Utils.safeDownloadName('Relatório: Operação/Ártemis?'), "Relatório_Operação_Ártemis");
});

test("A6: local da viagem cai para o destino do último trecho de ida quando card.location está vazio", () => {
  const card = {
    location: "",
    travelDetails: {
      segments: [
        { legType: "ida", destination: "GRU - São Paulo" },
        { legType: "conexao_ida", destination: "MAO - Manaus" },
        { legType: "volta", destination: "BSB - Brasília" }
      ]
    }
  };
  assert.equal(Engine.getCardTravelLocation(card), "Manaus");
  assert.equal(Engine.getCardTravelLocation({ location: "Natal, RN", travelDetails: card.travelDetails }), "Natal, RN");
  const seg = Engine.extractTravelSegments([{ id: "c1", start: "2027-03-01", end: "2027-03-03", assigneesList: [{ name: "Ana", travels: true }], travelDetails: card.travelDetails }]);
  assert.equal(seg.segments[0].rawLocation, "Manaus");
});

test("E2/E5: regra única de trechos e espelhos assignee* ignorados quando há lista", () => {
  const list = [];
  Engine.pushAssigneeLeg(list, { name: "José", travels: true }, s => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase());
  Engine.pushAssigneeLeg(list, { name: "Jose", travels: false }, s => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase());
  assert.equal(list.length, 1, "keyFn acento-insensível mescla as entradas");
  const card = { assignee: "Fantasma Legado", assigneesList: [{ name: "Ana", travels: true }] };
  assert.deepEqual(Engine.getCardAssignees(card).map(e => e.name), ["Ana"]);
  assert.deepEqual(Engine.getCardAssignees({ assignee: "Legado" }).map(e => e.name), ["Legado"]);
});

test("C5/A11: associação migra postos (params.travelFinance.assigneeRanks) e participantes de atas", () => {
  const tripData = {
    params: { travelFinance: { assigneeRanks: { "cap silva": "rank_cap" } } },
    assignees: ["Cap Silva"],
    activities: [{
      id: "c1",
      name: "Reunião",
      assigneesList: [{ name: "Cap Silva", travels: true }],
      minutes: [{ id: "m1", participants: ["Cap Silva", "Maj Souza"], authorName: "Cap Silva" }]
    }]
  };
  const res = Identity.applyAssociationTransferToTripData(tripData, { name: "Cap Silva" }, { name: "João Silva", email: "joao@v96.test" });
  assert.equal(res.changed, true);
  assert.equal(tripData.params.travelFinance.assigneeRanks["joão silva"], "rank_cap");
  assert.equal(tripData.params.travelFinance.assigneeRanks["cap silva"], undefined);
  assert.deepEqual(tripData.activities[0].minutes[0].participants, ["João Silva", "Maj Souza"]);
  assert.equal(tripData.activities[0].minutes[0].authorName, "João Silva");
});

/* ---------------- Testes de integração (servidor real) ---------------- */

const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-v96-audit-"));
const PORT = 3496;
const BASE = `http://127.0.0.1:${PORT}`;
let proc = null;

async function waitForServer(timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${BASE}/api/auth/config`);
      if (r.ok) return;
    } catch {}
    await new Promise(r => setTimeout(r, 120));
  }
  throw new Error("Servidor de teste v96 não iniciou a tempo");
}

async function api(pathname, { method = "GET", body, cookie } = {}) {
  const res = await fetch(`${BASE}${pathname}`, {
    method,
    headers: {
      Origin: BASE,
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(cookie ? { Cookie: cookie } : {})
    },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const setCookie = res.headers.get("set-cookie") || "";
  const ct = res.headers.get("content-type") || "";
  const data = ct.includes("json") ? await res.json().catch(() => null) : null;
  return { status: res.status, data, headers: res.headers, res, cookie: setCookie.split(";")[0] };
}

test.before(async () => {
  proc = spawn(process.execPath, ["server/server.js"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(PORT),
      HOST: "127.0.0.1",
      DATA_DIR: TMP_DIR,
      INBOUND_SMTP_PORT: "",
      INBOUND_EMAIL_WEBHOOK_SECRET: "",
      SMTP_HOST: "",
      RESEND_API_KEY: ""
    },
    stdio: ["ignore", "pipe", "pipe"]
  });
  await waitForServer();
});

test.after(() => {
  if (proc) { try { proc.kill(); } catch {} }
  try { fs.rmSync(TMP_DIR, { recursive: true, force: true }); } catch {}
});

test("v96 integração: C1 download seguro, C3 cópia independente, exclusão por cartão, C4 reconcile, Q5 nomes e C2 webhook sem segredo", async () => {
  const reg = await api("/api/auth/register", { method: "POST", body: { name: "Dona V96", email: "dona@v96.test", password: "StrongPassword1!" } });
  assert.equal(reg.status, 201);
  const cookie = reg.cookie;

  const mk = async (title) => {
    const r = await api("/api/trips", { method: "POST", cookie, body: { name: title, mode: "professional", data: { mode: "professional", title, columns: [{ id: "todo", title: "A Fazer" }], activities: [] } } });
    assert.equal(r.status, 201);
    return r.data.trip;
  };
  const tripA = await mk("Projeto A");
  const tripB = await mk("Projeto B");

  const upload = async (tripId, activityId, fileName, mimeType, text) => {
    const r = await api(`/api/trips/${tripId}/attachments`, {
      method: "POST", cookie,
      body: { activityId, fileName, mimeType, base64Data: `data:${mimeType};base64,${Buffer.from(text).toString("base64")}` }
    });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    return r.data.attachment;
  };

  // C1: HTML enviado como anexo nunca é servido inline como text/html
  const htmlAtt = await upload(tripA.id, "card1", "pagina.html", "text/html", "<script>alert(1)</script>");
  const dl = await fetch(`${BASE}/api/attachments/${htmlAtt.id}`, { headers: { Cookie: cookie } });
  assert.equal(dl.status, 200);
  assert.ok(!String(dl.headers.get("content-type")).includes("text/html"), "HTML não pode ser servido como text/html");
  assert.match(String(dl.headers.get("content-disposition")), /^attachment/);
  assert.match(String(dl.headers.get("content-security-policy")), /sandbox/);
  assert.equal(dl.headers.get("x-content-type-options"), "nosniff");
  await dl.arrayBuffer();

  // Q5: nome com acentos preservado no Content-Disposition (filename*=UTF-8)
  const pdfAtt = await upload(tripA.id, "card1", "Relatório Ártemis.pdf", "application/pdf", "%PDF-1.4 teste");
  const dlPdf = await fetch(`${BASE}/api/attachments/${pdfAtt.id}`, { headers: { Cookie: cookie } });
  assert.match(decodeURIComponent(String(dlPdf.headers.get("content-disposition"))), /Relatório Ártemis\.pdf/);
  await dlPdf.arrayBuffer();

  // C3: cópia física independente com novo ID
  const copy = await api(`/api/attachments/${pdfAtt.id}/copy`, { method: "POST", cookie, body: { tripId: tripA.id, activityId: "card2" } });
  assert.equal(copy.status, 201, JSON.stringify(copy.data));
  assert.notEqual(copy.data.attachment.id, pdfAtt.id);

  // Dois cartões referenciando o MESMO anexo: excluir em um não apaga o arquivo do outro
  const shared = await upload(tripA.id, "card1", "compartilhado.pdf", "application/pdf", "%PDF-1.4 shared");
  const saveA = await api(`/api/trips/${tripA.id}`, {
    method: "PUT", cookie,
    body: { name: "Projeto A", data: { mode: "professional", title: "Projeto A", columns: [{ id: "todo", title: "A Fazer" }], activities: [
      { id: "card1", name: "Um", columnId: "todo", attachments: [{ id: shared.id, fileName: "compartilhado.pdf" }, { id: pdfAtt.id, fileName: "Relatório Ártemis.pdf" }] },
      { id: "card2", name: "Dois", columnId: "todo", attachments: [{ id: shared.id, fileName: "compartilhado.pdf" }, { id: copy.data.attachment.id, fileName: "Relatório Ártemis.pdf" }] }
    ] } }
  });
  assert.equal(saveA.status, 200, JSON.stringify(saveA.data));
  const delShared = await api(`/api/attachments/${shared.id}?cardId=card1`, { method: "DELETE", cookie });
  assert.equal(delShared.status, 200);
  assert.equal(delShared.data.kept, true, "arquivo ainda usado pelo card2 deve ser mantido");
  const stillThere = await fetch(`${BASE}/api/attachments/${shared.id}`, { headers: { Cookie: cookie } });
  assert.equal(stillThere.status, 200);
  await stillThere.arrayBuffer();

  // C4: mover o card2 para o Projeto B re-hospeda os anexos referenciados (tripId atualizado)
  const saveA2 = await api(`/api/trips/${tripA.id}`, {
    method: "PUT", cookie,
    body: { name: "Projeto A", data: { mode: "professional", title: "Projeto A", columns: [{ id: "todo", title: "A Fazer" }], activities: [
      { id: "card1", name: "Um", columnId: "todo", attachments: [{ id: shared.id, fileName: "compartilhado.pdf" }, { id: pdfAtt.id, fileName: "Relatório Ártemis.pdf" }] }
    ] } }
  });
  assert.equal(saveA2.status, 200);
  const saveB = await api(`/api/trips/${tripB.id}`, {
    method: "PUT", cookie,
    body: { name: "Projeto B", data: { mode: "professional", title: "Projeto B", columns: [{ id: "todo", title: "A Fazer" }], activities: [
      { id: "card2", name: "Dois", columnId: "todo", attachments: [{ id: copy.data.attachment.id, fileName: "Relatório Ártemis.pdf" }] }
    ] } }
  });
  assert.equal(saveB.status, 200);
  // Excluir o Projeto A não pode apagar o anexo que agora pertence ao Projeto B
  const delTripA = await api(`/api/trips/${tripA.id}`, { method: "DELETE", cookie });
  assert.ok([200, 204].includes(delTripA.status), `delete trip status ${delTripA.status}`);
  const moved = await fetch(`${BASE}/api/attachments/${copy.data.attachment.id}`, { headers: { Cookie: cookie } });
  assert.equal(moved.status, 200, "anexo movido com o cartão deve sobreviver à exclusão do projeto de origem");
  await moved.arrayBuffer();

  // C2: webhook de entrada sem segredo configurado fica desativado (503)
  const hook = await api("/api/webhooks/inbound-email", { method: "POST", body: { to: "x@y.z", from: "a@b.c", subject: "t", text: "t" } });
  assert.equal(hook.status, 503);
});
