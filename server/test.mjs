import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import vm from "node:vm";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);
const pkg = require(path.join(ROOT_DIR, "package.json"));
const sharedUtils = require(path.join(ROOT_DIR, "app", "shared-utils.js"));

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

async function waitForHealth(baseUrl, child, timeoutMs = 10000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (child.exitCode !== null) {
      throw new Error(`Servidor encerrou prematuramente com código ${child.exitCode}`);
    }
    try {
      const resp = await fetch(`${baseUrl}/api/health`);
      if (resp.ok) return await resp.json();
    } catch {}
    await new Promise(r => setTimeout(r, 120));
  }
  throw new Error(`Timeout aguardando ${baseUrl}/api/health`);
}

function extractCookies(resp) {
  const raw = typeof resp.headers.getSetCookie === "function"
    ? resp.headers.getSetCookie()
    : (resp.headers.get("set-cookie") ? [resp.headers.get("set-cookie")] : []);
  return raw.map(c => c.split(";")[0]).filter(Boolean).join("; ");
}

async function apiJson(baseUrl, pathname, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (opts.cookie) headers.Cookie = opts.cookie;
  let body = opts.body;
  if (body && typeof body === "object" && !(body instanceof Buffer)) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(body);
  }
  const resp = await fetch(`${baseUrl}${pathname}`, {
    method: opts.method || "GET",
    headers,
    body
  });
  const text = await resp.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { resp, json, text, setCookie: extractCookies(resp) };
}

function startServerInstance(tmpDir, port, extraEnv = {}) {
  let stderrBuf = "";
  const child = spawn(process.execPath, [path.join(ROOT_DIR, "server", "server.js")], {
    cwd: ROOT_DIR,
    env: {
      ...process.env,
      WELCOME_REQUIRES_EMAIL_VERIFICATION: "0",
      SKIP_DOTENV: "1",
      PORT: String(port),
      HOST: "127.0.0.1",
      DATA_DIR: tmpDir,
      MASTER_KEY: "test_master_key_32_chars_minimum_ok!!",
      ...extraEnv
    },
    stdio: ["ignore", "pipe", "pipe"]
  });
  child.stderr.on("data", chunk => { stderrBuf += chunk.toString("utf8"); });

  const stop = async () => {
    if (child.exitCode === null) {
      child.kill("SIGTERM");
      await new Promise(resolve => {
        const timer = setTimeout(() => {
          try { child.kill("SIGKILL"); } catch {}
          resolve();
        }, 4000);
        child.once("exit", () => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
  };
  return { child, stop, getStderr: () => stderrBuf };
}

test("Unit — Shared Utils (esc, safeCmpIso, sanitizeStyleAttr, sanitizeMinuteHtml) & Zip Bomb Guard", () => {
  assert.equal(sharedUtils.esc(`<script>"a&b"</script>`), `&lt;script&gt;&quot;a&amp;b&quot;&lt;/script&gt;`);
  assert.equal(sharedUtils.safeCmpIso(undefined, "2026-01-01") < 0, true);
  assert.equal(sharedUtils.safeCmpIso(null, null), 0);
  assert.equal(sharedUtils.safeCmpIso("2026-05-02", "2026-05-01") > 0, true);

  const safeCss = sharedUtils.sanitizeStyleAttr("color: #2563eb; background: url(javascript:alert(1)); font-weight: bold; width: expression(alert(1))");
  assert.equal(safeCss, "color: #2563eb; font-weight: bold");

  const dirtyHtml = `<p onclick="alert(1)">Ata</p><script>evil()</script><a href="javascript:alert(2)">x</a>`;
  const cleanHtml = sharedUtils.sanitizeMinuteHtml(dirtyHtml);
  assert.equal(cleanHtml.includes("<script"), false);
  assert.equal(cleanHtml.includes("onclick"), false);
  assert.equal(cleanHtml.includes("javascript:"), false);
  assert.ok(cleanHtml.includes("Ata"));

  // Zip Bomb guard (maxOutputLength: 2 MB)
  const bombCompressed = zlib.deflateRawSync(Buffer.alloc(5 * 1024 * 1024, 0x41));
  assert.throws(
    () => zlib.inflateRawSync(bombCompressed, { maxOutputLength: 2 * 1024 * 1024 }),
    err => err && (err.code === "ERR_BUFFER_TOO_LARGE" || /output length|too large|buffer/i.test(err.message))
  );
});

test("Ziza Backend (SQLite WAL) — Segurança, CSRF, Multi-Usuário, Drive, Anexos RFC 5987, Export & Reinício", async t => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-test-sqlite-"));
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  let srv = startServerInstance(tmpDir, port);

  t.after(async () => {
    await srv.stop();
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  });

  const health = await waitForHealth(baseUrl, srv.child);
  assert.equal(health.ok, true);
  assert.equal(health.version, pkg.version);
  assert.equal(health.encryption, "aes-256-gcm");
  assert.equal(health.storage, "sqlite-wal");

  let user1Cookie = "";
  let user2Cookie = "";
  let personalTripId = "";
  let proTripId = "";
  let attId = "";

  await t.test("Auth rejeita senha fraca e registra usuários com cookie HttpOnly", async () => {
    const weak = await apiJson(baseUrl, "/api/auth/register", {
      method: "POST",
      body: { name: "Teste Fraco", email: "fraco@example.com", password: "123" }
    });
    assert.equal(weak.resp.status, 400);
    assert.equal(weak.json.ok, false);

    const reg1 = await apiJson(baseUrl, "/api/auth/register", {
      method: "POST",
      body: { name: "Usuário Um", email: "user1@example.com", password: "Forte!Password2026" }
    });
    assert.equal(reg1.resp.status, 201);
    assert.equal(reg1.json.ok, true);
    assert.ok(reg1.setCookie.includes("fp_sid="), "Deve retornar cookie de sessão");
    user1Cookie = reg1.setCookie;

    const reg2 = await apiJson(baseUrl, "/api/auth/register", {
      method: "POST",
      body: { name: "Usuário Dois", email: "user2@example.com", password: "Outro!Password2026" }
    });
    assert.equal(reg2.resp.status, 201);
    user2Cookie = reg2.setCookie;
  });

  await t.test("CSRF Origin mismatch retorna 403 e RBAC bloqueia rotas Super Admin", async () => {
    const csrfBlocked = await apiJson(baseUrl, "/api/trips", {
      method: "POST",
      cookie: user1Cookie,
      headers: { Origin: "https://evil.example.com" },
      body: { name: "CSRF", mode: "personal", data: { activities: [] } }
    });
    assert.equal(csrfBlocked.resp.status, 403);

    const unauth = await apiJson(baseUrl, "/api/auth/me");
    assert.equal(unauth.resp.status, 401);

    const sysSettings = await apiJson(baseUrl, "/api/admin/system-settings", { cookie: user1Cookie });
    assert.equal(sysSettings.resp.status, 403);

    const backups = await apiJson(baseUrl, "/api/admin/backups", { cookie: user1Cookie });
    assert.equal(backups.resp.status, 403);
  });

  await t.test("Integrações salvam Drive Profissional e Drive Pessoal separadamente", async () => {
    const upd = await apiJson(baseUrl, "/api/integrations", {
      method: "PUT",
      cookie: user1Cookie,
      body: {
        driveFolderId: "drv_pro_folder_123",
        driveFolderName: "MyPlan Pro",
        personalDriveFolderId: "drv_personal_folder_456",
        personalDriveFolderName: "MyPlan Pessoal",
        geminiKey: "AIzaFakeKeyForValidationTest12345"
      }
    });
    assert.equal(upd.resp.status, 200);
    assert.equal(upd.json.user.integrations.driveFolderId, "drv_pro_folder_123");
    assert.equal(upd.json.user.integrations.personalDriveFolderId, "drv_personal_folder_456");
    assert.equal(upd.json.user.integrations.hasGemini, true);
    assert.equal(upd.json.user.integrations.geminiKey, undefined);
  });

  await t.test("Trip CRUD separa modos e isola acessos entre usuários", async () => {
    const c1 = await apiJson(baseUrl, "/api/trips", {
      method: "POST",
      cookie: user1Cookie,
      headers: { Origin: baseUrl },
      body: {
        name: "Férias Nordeste",
        mode: "personal",
        data: { mode: "personal", activities: [{ id: "act_1", title: "Voo Natal", start: "2026-07-10" }] }
      }
    });
    assert.equal(c1.resp.status, 201);
    assert.equal(c1.json.trip.mode, "personal");
    personalTripId = c1.json.trip.id;

    const c2 = await apiJson(baseUrl, "/api/trips", {
      method: "POST",
      cookie: user1Cookie,
      body: {
        name: "Operação Sul",
        mode: "professional",
        data: { mode: "professional", activities: [{ id: "pro_1", title: "Briefing", start: "2026-08-01" }] }
      }
    });
    assert.equal(c2.resp.status, 201);
    assert.equal(c2.json.trip.mode, "professional");
    proTripId = c2.json.trip.id;

    const forbidden = await apiJson(baseUrl, `/api/trips/${personalTripId}`, { cookie: user2Cookie });
    assert.equal(forbidden.resp.status, 403);

    const upd = await apiJson(baseUrl, `/api/trips/${proTripId}`, {
      method: "PUT",
      cookie: user1Cookie,
      body: {
        name: "Operação Sul Atualizada",
        mode: "professional",
        data: { mode: "professional", activities: [{ id: "pro_1", title: "Briefing Revisado", start: "2026-08-02" }] }
      }
    });
    assert.equal(upd.resp.status, 200);
    assert.equal(upd.json.revision, 2);
  });

  await t.test("Anexos aplicam RFC 5987 Content-Disposition e respeitam permissões", async () => {
    const sampleBytes = Buffer.from("Conteudo de teste UTF-8: Férias & Relatório 2026", "utf8");
    const up = await apiJson(baseUrl, `/api/trips/${personalTripId}/attachments`, {
      method: "POST",
      cookie: user1Cookie,
      body: {
        activityId: "act_1",
        fileName: "Relatório Férias (2026).txt",
        mimeType: "text/plain",
        base64Data: sampleBytes.toString("base64")
      }
    });
    assert.equal(up.resp.status, 201);
    attId = up.json.attachment.id;

    const dlForbidden = await fetch(`${baseUrl}/api/attachments/${attId}`, {
      headers: { Cookie: user2Cookie }
    });
    assert.equal(dlForbidden.status, 403);

    const dl = await fetch(`${baseUrl}/api/attachments/${attId}`, {
      headers: { Cookie: user1Cookie }
    });
    assert.equal(dl.status, 200);
    const cd = dl.headers.get("content-disposition") || "";
    assert.ok(cd.includes("filename*="), `Esperava RFC 5987 filename* em: ${cd}`);
    assert.ok(cd.includes("UTF-8''Relat%C3%B3rio"), `Esperava UTF-8 percent-encoding em: ${cd}`);
    const gotText = await dl.text();
    assert.equal(gotText, sampleBytes.toString("utf8"));

    const rename = await apiJson(baseUrl, `/api/attachments/${attId}`, {
      method: "PATCH",
      cookie: user1Cookie,
      body: { fileName: "Bilhete Renomeado.txt" }
    });
    assert.equal(rename.resp.status, 200);
    assert.equal(rename.json.attachment.fileName, "Bilhete Renomeado.txt");

    const summarizeEmpty = await apiJson(baseUrl, "/api/ai/summarize-attachments", {
      method: "POST",
      cookie: user1Cookie,
      body: { cardTitle: "Teste", attachments: [] }
    });
    assert.equal(summarizeEmpty.resp.status, 400);

    const audioMinEmpty = await apiJson(baseUrl, "/api/ai/audio-to-minutes", {
      method: "POST",
      cookie: user1Cookie,
      body: { cardName: "Reunião", title: "Ata" }
    });
    assert.equal(audioMinEmpty.resp.status, 400);
  });

  await t.test("Exportadores DOCX e PPTX geram ZIP válido (PK\\x03\\x04)", async () => {
    const docx = await fetch(`${baseUrl}/api/minutes/export-docx`, {
      method: "POST",
      headers: { Cookie: user1Cookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Ata Teste",
        blocks: [{ type: "heading", text: "Pauta Principal" }, { type: "paragraph", runs: [{ text: "Item 1" }] }]
      })
    });
    assert.equal(docx.status, 200);
    const docxBuf = Buffer.from(await docx.arrayBuffer());
    assert.equal(docxBuf.subarray(0, 4).toString("hex"), "504b0304");

    const pptx = await fetch(`${baseUrl}/api/minutes/export-pptx`, {
      method: "POST",
      headers: { Cookie: user1Cookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Apresentação Teste",
        slides: [{ title: "Slide 1", bullets: ["Objetivo A", "Objetivo B"] }]
      })
    });
    assert.equal(pptx.status, 200);
    const pptxBuf = Buffer.from(await pptx.arrayBuffer());
    assert.equal(pptxBuf.subarray(0, 4).toString("hex"), "504b0304");
  });

  await t.test("Persistência SQLite WAL sobrevive integralmente a reinício do servidor", async () => {
    await new Promise(r => setTimeout(r, 150));
    await srv.stop();
    const sqlitePath = path.join(tmpDir, "db.sqlite");
    assert.ok(fs.existsSync(sqlitePath), "db.sqlite deve existir no DATA_DIR");
    assert.equal(srv.getStderr().trim(), "", `Stderr inesperado do servidor: ${srv.getStderr()}`);

    const port2 = await getFreePort();
    const baseUrl2 = `http://127.0.0.1:${port2}`;
    srv = startServerInstance(tmpDir, port2);
    const h2 = await waitForHealth(baseUrl2, srv.child);
    assert.equal(h2.storage, "sqlite-wal");

    const trips = await apiJson(baseUrl2, "/api/trips", { cookie: user1Cookie });
    assert.equal(trips.resp.status, 200);
    const foundPro = (trips.json.ownTrips || []).find(tr => tr.id === proTripId);
    assert.ok(foundPro, "Projeto profissional deve persistir no SQLite após reinício");
    assert.equal(foundPro.name, "Operação Sul Atualizada");

    const attDl = await fetch(`${baseUrl2}/api/attachments/${attId}`, { headers: { Cookie: user1Cookie } });
    assert.equal(attDl.status, 200);
    assert.ok((attDl.headers.get("content-disposition") || "").includes("Bilhete%20Renomeado.txt"));
  });
});

test("Storage Fallback JSON -> Migração Automática SQLite WAL & Rate Limit Anti-Spoofing (TRUST_PROXY=0)", async t => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-test-json-mig-"));
  const port1 = await getFreePort();
  const baseUrl1 = `http://127.0.0.1:${port1}`;
  let srv = startServerInstance(tmpDir, port1, { STORAGE_ENGINE: "json", TRUST_PROXY: "0" });

  t.after(async () => {
    await srv.stop();
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  });

  const h1 = await waitForHealth(baseUrl1, srv.child);
  assert.equal(h1.storage, "json-atomic");

  const reg = await apiJson(baseUrl1, "/api/auth/register", {
    method: "POST",
    body: { name: "Legado JSON", email: "legacy@example.com", password: "Forte!Password2026" }
  });
  assert.equal(reg.resp.status, 201);
  const cookie = reg.setCookie;

  const tripRes = await apiJson(baseUrl1, "/api/trips", {
    method: "POST",
    cookie,
    body: { name: "Viagem Legada", mode: "personal", data: { activities: [] } }
  });
  assert.equal(tripRes.resp.status, 201);
  const legacyTripId = tripRes.json.trip.id;

  // Rate limit anti-spoofing: X-Forwarded-For falso NÃO deve contornar o limite de login
  let got429 = false;
  for (let i = 0; i < 12; i++) {
    const r = await apiJson(baseUrl1, "/api/auth/login", {
      method: "POST",
      headers: { "X-Forwarded-For": `203.0.113.${i + 1}` },
      body: { email: "legacy@example.com", password: "SenhaErrada!123" }
    });
    if (r.resp.status === 429) {
      got429 = true;
      break;
    }
  }
  assert.equal(got429, true, "Rate limit deve disparar 429 mesmo rotacionando X-Forwarded-For com TRUST_PROXY=0");

  // Verifica db.json compacto gravado em disco
  // v145: espera a gravação assíncrona terminar (com a bateria inteira em paralelo, 150 ms às vezes não bastava)
  const dbJsonPath = path.join(tmpDir, "db.json");
  for (let waited = 0; waited < 5000 && !fs.existsSync(dbJsonPath); waited += 50) {
    await new Promise(r => setTimeout(r, 50));
  }
  await new Promise(r => setTimeout(r, 150));
  await srv.stop();
  assert.ok(fs.existsSync(dbJsonPath), "db.json deve existir no modo json-atomic");
  assert.equal(fs.readFileSync(dbJsonPath, "utf8").includes("\n  "), false, "db.json deve ser compacto");

  // Reinicia em modo SQLite WAL padrão e valida migração automática de db.json -> db.sqlite
  const port2 = await getFreePort();
  const baseUrl2 = `http://127.0.0.1:${port2}`;
  srv = startServerInstance(tmpDir, port2);
  const h2 = await waitForHealth(baseUrl2, srv.child);
  assert.equal(h2.storage, "sqlite-wal");

  const listAfterMig = await apiJson(baseUrl2, "/api/trips", { cookie });
  assert.equal(listAfterMig.resp.status, 200);
  assert.ok((listAfterMig.json.ownTrips || []).some(tr => tr.id === legacyTripId && tr.name === "Viagem Legada"));
});

test("Unit — Splitwise (Integer Cents, Greedy Min-Cash-Flow, Pix EMV BR Code CRC16 & QR SVG)", async () => {
  const swSrc = fs.readFileSync(path.join(ROOT_DIR, "app", "splitwise.js"), "utf8");
  const sandbox = { window: {}, TextEncoder, Uint8Array, Int8Array, Map, Set, Math, Date, Number, String, Array, Object, Boolean, Infinity, encodeURIComponent };
  vm.createContext(sandbox);
  vm.runInContext(swSrc, sandbox);
  const SW = sandbox.window.MyPlanSplitwise;
  assert.ok(SW, "MyPlanSplitwise deve estar exposto em window");

  // 1. Aritmética segura em centavos (zero erro de ponto flutuante: R$ 100,00 / 3 = 33,34 + 33,33 + 33,33)
  assert.equal(SW.parseMoneyToCents("1.234,56"), 123456);
  assert.equal(SW.parseMoneyToCents("145,50"), 14550);
  const parts = [
    { id: "p1", name: "Ana", pixKey: "ana@example.com", pixName: "ANA SILVA", pixCity: "BRASILIA" },
    { id: "p2", name: "Bruno", pixKey: "" },
    { id: "p3", name: "Carlos", pixKey: "" }
  ];
  const eqSplits = SW.computeExpenseSplits({
    amountCents: 10000,
    splitMode: "equal",
    shares: parts.map(p => ({ participantId: p.id, included: true }))
  }, parts);
  assert.equal(eqSplits.reduce((s, x) => s + x.amountCents, 0), 10000, "Soma exata em centavos para divisão por 3");
  assert.deepEqual(eqSplits.map(x => x.amountCents), [3334, 3333, 3333]);

  // 2. Divisão por cotas (2:1:1 em R$ 400,00 -> 200, 100, 100)
  const shareSplits = SW.computeExpenseSplits({
    amountCents: 40000,
    splitMode: "shares",
    shares: [
      { participantId: "p1", weight: 2 },
      { participantId: "p2", weight: 1 },
      { participantId: "p3", weight: 1 }
    ]
  }, parts);
  assert.deepEqual(shareSplits.map(x => x.amountCents), [20000, 10000, 10000]);

  // 3. Simplificação de dívidas (Greedy Min-Cash-Flow)
  const ledger = SW.computeLedgerAndSettlements({
    participants: parts,
    expenses: [
      { id: "e1", desc: "Hotel", amountCents: 30000, payers: [{ participantId: "p1", amountCents: 30000 }], splitMode: "equal", shares: parts.map(p => ({ participantId: p.id, included: true })) },
      { id: "e2", desc: "Jantar", amountCents: 6000, payers: [{ participantId: "p2", amountCents: 6000 }], splitMode: "equal", shares: parts.map(p => ({ participantId: p.id, included: true })) }
    ],
    settlements: []
  });
  assert.equal(ledger.totalGroupCents, 36000);
  // Ana pagou 300, deve 120 -> +180; Bruno pagou 60, deve 120 -> -60; Carlos pagou 0, deve 120 -> -120
  assert.equal(ledger.transfers.length, 2);
  assert.equal(ledger.transfers.reduce((s, tr) => s + tr.amountCents, 0), 18000);

  // 4. Pix EMV BR Code com CRC16-CCITT válido e QR SVG gerado localmente
  const brCode = SW.buildPixBrCode({ key: "ana@example.com", name: "Ana Silva", city: "Brasília", amountCents: 14550, txid: "MYPLAN01" });
  assert.ok(brCode.startsWith("000201"), "BR Code inicia com 000201");
  assert.ok(brCode.includes("br.gov.bcb.pix"), "BR Code contém GUI oficial do BCB");
  assert.ok(brCode.includes("5406145.50"), "BR Code contém valor exato 145.50");
  assert.equal(brCode.slice(-4), SW.crc16Ccitt(brCode.slice(0, -4)), "CRC16-CCITT confere");
  const svg = SW.renderQrSvg(brCode, 200);
  assert.ok(svg.startsWith("<svg") && svg.includes("<path d=\"M"), "QR Code SVG gerado localmente sem dependências");
});

test("Splitwise Public Invite — Token isolado, lançamento convidado e revogação", async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-swinv-"));
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const srv = startServerInstance(tmpDir, port);

  t.after(async () => {
    await srv.stop();
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  });

  await waitForHealth(baseUrl, srv.child);
  const reg = await apiJson(baseUrl, "/api/auth/register", {
    method: "POST",
    body: { name: "Dono Viagem", email: "dono@example.com", password: "Forte!Password2026" }
  });
  assert.equal(reg.resp.status, 201);
  const cookie = reg.setCookie;

  const tripRes = await apiJson(baseUrl, "/api/trips", {
    method: "POST",
    cookie,
    body: {
      name: "Gramado Amigos",
      mode: "personal",
      data: {
        title: "Gramado Amigos",
        activities: [{ id: "priv1", name: "Segredo Privado", start: "2026-12-10", notes: "NAO EXPOR" }],
        splitwise: { participants: [{ id: "p1", name: "Ana", pixKey: "ana@pix.com" }], expenses: [], settlements: [] }
      }
    }
  });
  assert.equal(tripRes.resp.status, 201);
  const tripId = tripRes.json.trip.id;

  // Gerar token de convite
  const invRes = await apiJson(baseUrl, `/api/trips/${tripId}/splitwise-invite`, { method: "POST", cookie, body: {} });
  assert.equal(invRes.resp.status, 200);
  assert.equal(invRes.json.active, true);
  const token = invRes.json.token;
  assert.ok(token.length >= 24);

  // Acesso público SEM cookie: retorna APENAS splitwise (zero vazamento de atividades privadas ou e-mail)
  const pubGet = await apiJson(baseUrl, `/api/public/splitwise/${token}`);
  assert.equal(pubGet.resp.status, 200);
  assert.equal(pubGet.json.tripTitle, "Gramado Amigos");
  assert.equal(pubGet.json.activities, undefined, "Não deve expor atividades privadas");
  assert.equal(JSON.stringify(pubGet.json).includes("Segredo Privado"), false, "Não deve vazar dados privados");

  // Convidado adiciona participante e despesa
  const addP = await apiJson(baseUrl, `/api/public/splitwise/${token}/action`, {
    method: "POST",
    body: { action: "save_participant", participant: { id: "p2", name: "Bruno", pixKey: "" } }
  });
  assert.equal(addP.resp.status, 200);
  assert.equal(addP.json.splitwise.participants.length, 2);

  // Revogar convite -> acesso público imediatamente bloqueado (404)
  const revRes = await apiJson(baseUrl, `/api/trips/${tripId}/splitwise-invite`, { method: "DELETE", cookie });
  assert.equal(revRes.resp.status, 200);
  const afterRev = await apiJson(baseUrl, `/api/public/splitwise/${token}`);
  assert.equal(afterRev.resp.status, 404);
});

test("Appearance Preferences API — Paletas, Ordem de Menus e Sanitização de Logo SVG/PNG", async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-apppref-"));
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const srv = startServerInstance(tmpDir, port);

  t.after(async () => {
    await srv.stop();
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  });

  await waitForHealth(baseUrl, srv.child);

  // Sem auth -> 401
  const unauth = await apiJson(baseUrl, "/api/auth/preferences", {
    method: "PUT",
    body: { personal: { paletteId: "emerald" } }
  });
  assert.equal(unauth.resp.status, 401);

  const reg = await apiJson(baseUrl, "/api/auth/register", {
    method: "POST",
    body: { name: "Designer", email: "designer@example.com", password: "Forte!Password2026" }
  });
  assert.equal(reg.resp.status, 201);
  const cookie = reg.setCookie;

  const safeSvg = "data:image/svg+xml;base64," + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="#10b981"/></svg>').toString("base64");
  const evilSvg = "data:image/svg+xml;base64," + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').toString("base64");

  const saveRes = await apiJson(baseUrl, "/api/auth/preferences", {
    method: "PUT",
    cookie,
    body: {
      appearance: {
        personal: {
          paletteId: "emerald",
          customPrimary: "#10B981",
          logoDataUrl: safeSvg,
          menuOrder: ["dashboard", "gantt", "finance"]
        },
        professional: {
          paletteId: "custom",
          customPrimary: "#e11d48",
          logoDataUrl: evilSvg,
          menuOrder: ["pro-gantt", "pro-board"]
        }
      }
    }
  });
  assert.equal(saveRes.resp.status, 200);
  const app = saveRes.json.user.appearance;
  assert.equal(app.personal.paletteId, "emerald");
  assert.equal(app.personal.customPrimary, "#10b981");
  assert.equal(app.personal.logoDataUrl, safeSvg);
  assert.deepEqual(app.personal.menuOrder, ["dashboard", "gantt", "finance"]);

  assert.equal(app.professional.paletteId, "custom");
  assert.equal(app.professional.customPrimary, "#e11d48");
  assert.equal(app.professional.logoDataUrl, "", "SVG com <script> deve ser bloqueado");
  assert.deepEqual(app.professional.menuOrder, ["pro-gantt", "pro-board"]);

  // Persiste em /api/auth/me
  const meRes = await apiJson(baseUrl, "/api/auth/me", { cookie });
  assert.equal(meRes.resp.status, 200);
  assert.equal(meRes.json.user.appearance.personal.paletteId, "emerald");
  assert.equal(meRes.json.user.appearance.professional.paletteId, "custom");

  // White-label (appName, density) & Layout (navPos, sidebarCollapsed, autoCollapseHeavy)
  const wlRes = await apiJson(baseUrl, "/api/auth/preferences", {
    method: "PUT",
    cookie,
    body: {
      appearance: {
        personal: { appName: "Minha Agenda", density: "compact" },
        professional: { appName: "FAB Ops", density: "comfortable" },
        layout: { navPos: "right", sidebarCollapsed: true, autoCollapseHeavy: true }
      }
    }
  });
  assert.equal(wlRes.resp.status, 200);
  assert.equal(wlRes.json.user.appearance.personal.appName, "Minha Agenda");
  assert.equal(wlRes.json.user.appearance.personal.density, "compact");
  assert.equal(wlRes.json.user.appearance.professional.appName, "FAB Ops");
  assert.equal(wlRes.json.user.appearance.layout.navPos, "right");
  assert.equal(wlRes.json.user.appearance.layout.sidebarCollapsed, true);
  assert.equal(wlRes.json.user.appearance.layout.autoCollapseHeavy, true);

  // Busca de logo sem chave CSE configurada -> retorna configured: false com fallback claro
  const searchRes = await apiJson(baseUrl, "/api/logo-search?q=minimal+logo", { cookie });
  assert.equal(searchRes.resp.status, 200);
  assert.equal(searchRes.json.ok, true);
  assert.equal(searchRes.json.configured, false);

  // Proteção SSRF em /api/logo-fetch (bloqueia localhost, loopback, link-local e file://)
  for (const blockedUrl of [
    "http://127.0.0.1:80/logo.png",
    "http://localhost:3080/icons/icon.svg",
    "http://169.254.169.254/latest/meta-data/",
    "file:///etc/passwd"
  ]) {
    const ssrf = await apiJson(baseUrl, "/api/logo-fetch", {
      method: "POST",
      cookie,
      body: { url: blockedUrl }
    });
    assert.equal(ssrf.resp.status, 400, `SSRF deveria bloquear ${blockedUrl}`);
  }
});

test("Personal Example Isolation (isExample) & Travel Journey AI Endpoint (v68)", async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-v68-"));
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const srv = startServerInstance(tmpDir, port);

  t.after(async () => {
    await srv.stop();
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  });

  await waitForHealth(baseUrl, srv.child);

  const reg = await apiJson(baseUrl, "/api/auth/register", {
    method: "POST",
    body: { name: "Viajante", email: "viajante68@example.com", password: "Forte!Password2027" }
  });
  assert.equal(reg.resp.status, 201);
  const cookie = reg.setCookie;

  // Criar projeto de exemplo isolado + projeto real
  const exTrip = await apiJson(baseUrl, "/api/trips", {
    method: "POST",
    cookie,
    body: {
      name: "Férias Europa 2027 (Exemplo)",
      mode: "personal",
      data: { mode: "personal", isExample: true, title: "Férias Europa 2027 (Exemplo)", activities: [] }
    }
  });
  assert.equal(exTrip.resp.status, 201);

  const realTrip = await apiJson(baseUrl, "/api/trips", {
    method: "POST",
    cookie,
    body: {
      name: "Viagem Real 2027",
      mode: "personal",
      data: { mode: "personal", isExample: false, title: "Viagem Real 2027", activities: [] }
    }
  });
  assert.equal(realTrip.resp.status, 201);

  // GET /api/trips sinaliza isExample corretamente
  const listRes = await apiJson(baseUrl, "/api/trips", { cookie });
  assert.equal(listRes.resp.status, 200);
  const foundEx = listRes.json.ownTrips.find(x => x.id === exTrip.json.trip.id);
  const foundReal = listRes.json.ownTrips.find(x => x.id === realTrip.json.trip.id);
  assert.equal(foundEx.isExample, true);
  assert.equal(foundReal.isExample, false);

  // GET /api/crossings exclui estritamente projetos de exemplo (isExample: true)
  const crossRes = await apiJson(baseUrl, "/api/crossings", { cookie });
  assert.equal(crossRes.resp.status, 200);
  assert.equal(crossRes.json.trips.some(x => x.id === exTrip.json.trip.id), false);
  assert.equal(crossRes.json.trips.some(x => x.id === realTrip.json.trip.id), true);

  // POST /api/ai/travel-journey exige autenticação e responde limpo sem chave Gemini
  const unauthJ = await apiJson(baseUrl, "/api/ai/travel-journey", {
    method: "POST",
    body: { tone: "inspirador", summary: { projectTitle: "Europa 2027" } }
  });
  assert.equal(unauthJ.resp.status, 401);

  const jRes = await apiJson(baseUrl, "/api/ai/travel-journey", {
    method: "POST",
    cookie,
    body: {
      tone: "divertido",
      summary: {
        projectTitle: "Férias Europa 2027",
        totalDays: 24,
        cities: ["São Paulo", "Lisboa", "Porto", "Madrid", "Roma", "Florença", "Veneza", "Milão"],
        countries: ["Brasil", "Portugal", "Espanha", "Itália"],
        continents: ["América do Sul", "Europa"],
        flightsCount: 3,
        roadLegsCount: 5,
        totalKm: 20465
      }
    }
  });
  assert.equal(jRes.resp.status, 200);
  assert.equal(jRes.json.ok, true);
  assert.equal(jRes.json.tone, "divertido");
  assert.equal(jRes.json.usedAi, false);
});


test("i18n Global (v70) — 7 Dicionários JSON, Preferências Persistentes e IA Multilíngue", async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-i18n-"));
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const srv = startServerInstance(tmpDir, port);

  t.after(async () => {
    await srv.stop();
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  });

  await waitForHealth(baseUrl, srv.child);

  // 1. Verificar os 7 dicionários JSON oficiais servidos corretamente
  const locales = ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"];
  for (const code of locales) {
    const r = await fetch(`${baseUrl}/locales/${code}.json?v=70`);
    assert.equal(r.status, 200, `Dicionário ${code} deve retornar 200`);
    const dict = await r.json();
    assert.equal(dict?.meta?.code, code);
    assert.ok(dict?.landing?.heroH1, `${code} deve conter traduções da Landing Page`);
    assert.ok(dict?.nav?.tabs?.gantt, `${code} deve conter traduções de navegação`);
    assert.ok(dict?.splitwise?.paymentLabelGlobal, `${code} deve conter labels de pagamento`);
  }

  // 2. Registrar usuário e salvar preferências i18n sem apagar aparência
  const reg = await apiJson(baseUrl, "/api/auth/register", {
    method: "POST",
    body: { name: "Global User", email: "global@example.com", password: "Forte!Password2026" }
  });
  assert.equal(reg.resp.status, 201);
  const cookie = reg.setCookie;

  const prefRes = await apiJson(baseUrl, "/api/auth/preferences", {
    method: "PUT",
    cookie,
    body: {
      i18n: { lang: "zh-TW", firstDayOfWeek: "1", militaryProfile: false }
    }
  });
  assert.equal(prefRes.resp.status, 200);
  assert.equal(prefRes.json.user.i18n.lang, "zh-CN", "zh-TW deve normalizar para zh-CN");
  assert.equal(prefRes.json.user.i18n.firstDayOfWeek, "1");
  assert.equal(prefRes.json.user.i18n.militaryProfile, false);

  // 3. /api/ai/travel-journey deve respeitar mapeamento de idioma (es-MX -> es, pt-PT -> pt-BR, fallback -> en-US)
  const jEs = await apiJson(baseUrl, "/api/ai/travel-journey", {
    method: "POST",
    cookie,
    body: { lang: "es-MX", tone: "inspirador", summary: { projectTitle: "Europa 2027" } }
  });
  assert.equal(jEs.resp.status, 200);
  assert.equal(jEs.json.lang, "es");

  const jDe = await apiJson(baseUrl, "/api/ai/travel-journey", {
    method: "POST",
    cookie,
    body: { lang: "de-AT", tone: "minimalista", summary: { projectTitle: "Europa 2027" } }
  });
  assert.equal(jDe.resp.status, 200);
  assert.equal(jDe.json.lang, "de");
});

test("v73 — Padrão de Abertura, Sincronização de Filtros e Proteção de Exclusão Compartilhada (10 dias)", async t => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-test-v73-"));
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const srv = startServerInstance(tmpDir, port);

  t.after(async () => {
    await srv.stop();
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  });

  await waitForHealth(baseUrl, srv.child);

  // 1. Registrar Criador e Colaborador
  const regOwner = await apiJson(baseUrl, "/api/auth/register", {
    method: "POST",
    body: { name: "Criador Original", email: "criador@example.com", password: "Forte!Password2026" }
  });
  assert.equal(regOwner.resp.status, 201);
  const ownerCookie = regOwner.setCookie;

  const regCollab = await apiJson(baseUrl, "/api/auth/register", {
    method: "POST",
    body: { name: "Colaborador Silva", email: "colab@example.com", password: "Forte!Password2026" }
  });
  assert.equal(regCollab.resp.status, 201);
  const collabCookie = regCollab.setCookie;

  // 2. Persistência de Startup + FilterSync em /api/auth/preferences
  const prefRes = await apiJson(baseUrl, "/api/auth/preferences", {
    method: "PUT",
    cookie: ownerCookie,
    body: {
      appearance: {
        startup: {
          defaultMode: "professional",
          proView: "pro-gantt",
          proTimelineMode: "annual",
          proTimelineGroup: "type",
          proTimelineUnified: true,
          defaultFilters: {
            professional: { type: "Reunião", prio: "Alta", done: "pending", search: "Cliente" }
          }
        },
        filterSync: { professional: false, personal: true }
      }
    }
  });
  assert.equal(prefRes.resp.status, 200);
  const savedApp = prefRes.json.user.appearance;
  assert.equal(savedApp.startup.defaultMode, "professional");
  assert.equal(savedApp.startup.proView, "pro-gantt");
  assert.equal(savedApp.startup.proTimelineMode, "annual");
  assert.equal(savedApp.startup.proTimelineGroup, "type");
  assert.equal(savedApp.startup.proTimelineUnified, true);
  assert.equal(savedApp.startup.defaultFilters.professional.type, "Reunião");
  assert.equal(savedApp.filterSync.professional, false);
  assert.equal(savedApp.filterSync.personal, true);

  // 3. Criar planejamento compartilhado
  const trRes = await apiJson(baseUrl, "/api/trips", {
    method: "POST",
    cookie: ownerCookie,
    body: { name: "Agenda Compartilhada 2026", mode: "professional", data: { title: "Agenda Compartilhada 2026", activities: [] } }
  });
  assert.equal(trRes.resp.status, 201);
  const tripId = trRes.json.trip.id;

  const shRes = await apiJson(baseUrl, `/api/trips/${tripId}/share`, {
    method: "POST",
    cookie: ownerCookie,
    body: { email: "colab@example.com", role: "editor" }
  });
  assert.equal(shRes.resp.status, 201);
  const shareId = shRes.json.share.id;

  const accRes = await apiJson(baseUrl, `/api/shares/${shareId}/respond`, {
    method: "POST",
    cookie: collabCookie,
    body: { action: "accept" }
  });
  assert.equal(accRes.resp.status, 200);

  // 4. Colaborador NÃO pode excluir diretamente (403)
  const directDel = await apiJson(baseUrl, `/api/trips/${tripId}`, {
    method: "DELETE",
    cookie: collabCookie
  });
  assert.equal(directDel.resp.status, 403);

  // 5. Colaborador envia solicitação de exclusão (10 dias)
  const reqDel1 = await apiJson(baseUrl, `/api/trips/${tripId}/deletion-request`, {
    method: "POST",
    cookie: collabCookie,
    body: {}
  });
  assert.equal(reqDel1.resp.status, 201);
  assert.equal(reqDel1.json.request.status, "pending");
  assert.equal(reqDel1.json.request.daysRemaining, 10);
  const reqId1 = reqDel1.json.request.id;

  // 6. Criador vê a solicitação pendente ao abrir o app
  const listOwner1 = await apiJson(baseUrl, "/api/deletion-requests", { cookie: ownerCookie });
  assert.equal(listOwner1.resp.status, 200);
  assert.equal(listOwner1.json.pendingForOwner.length, 1);
  assert.equal(listOwner1.json.pendingForOwner[0].id, reqId1);

  // 7. Criador recusa -> planejamento preservado
  const rejRes = await apiJson(baseUrl, `/api/deletion-requests/${reqId1}/respond`, {
    method: "POST",
    cookie: ownerCookie,
    body: { action: "reject" }
  });
  assert.equal(rejRes.resp.status, 200);
  const stillThere = await apiJson(baseUrl, `/api/trips/${tripId}`, { cookie: ownerCookie });
  assert.equal(stillThere.resp.status, 200);

  // 8. Nova solicitação -> Criador aceita -> planejamento excluído definitivamente
  const reqDel2 = await apiJson(baseUrl, `/api/trips/${tripId}/deletion-request`, {
    method: "POST",
    cookie: collabCookie,
    body: {}
  });
  assert.equal(reqDel2.resp.status, 201);
  const reqId2 = reqDel2.json.request.id;

  const acceptRes = await apiJson(baseUrl, `/api/deletion-requests/${reqId2}/respond`, {
    method: "POST",
    cookie: ownerCookie,
    body: { action: "accept" }
  });
  assert.equal(acceptRes.resp.status, 200);

  const gone = await apiJson(baseUrl, `/api/trips/${tripId}`, { cookie: ownerCookie });
  assert.equal(gone.resp.status, 404);
});

test("v77 — Deduplicação de Dias de Viagem (Set YYYY-MM-DD), Clusters no Mesmo Local e Conflitos de Localidade", async () => {
  const {
    expandDateRangeDays,
    computeUniqueDaysSet,
    mergeOverlappingTripClusters,
    analyzeTravelOverlaps
  } = await import("../app/shared-utils.js").then(m => m.default || m);

  // 1. União de intervalos no MESMO local: 10–15/mai (6d) + 12–15/mai (4d) = 6 dias reais e 1 viagem!
  const sameCityEntries = [
    { id: "c1", start: "2026-05-10", end: "2026-05-15", city: "Brasília" },
    { id: "c2", start: "2026-05-12", end: "2026-05-15", city: "Brasilia" } // sem acento -> mesma cidade!
  ];
  assert.equal(expandDateRangeDays("2026-05-10", "2026-05-15").length, 6);
  assert.equal(computeUniqueDaysSet(sameCityEntries).size, 6, "Dias sobrepostos no mesmo local devem resultar em 6 dias únicos, nunca 10");

  const sameStats = mergeOverlappingTripClusters(sameCityEntries);
  assert.equal(sameStats.uniqueDays, 6);
  assert.equal(sameStats.tripCount, 1, "Eventos sobrepostos no mesmo local formam 1 único deslocamento");
  assert.equal(sameStats.avgDays, 6);
  assert.equal(sameStats.overlapCardIds.has("c1"), true);
  assert.equal(sameStats.overlapCardIds.has("c2"), true);

  const sameAnalysis = analyzeTravelOverlaps(sameCityEntries);
  assert.equal(sameAnalysis.locationConflicts.length, 0, "Mesmo local não é conflito de localidade");
  assert.equal(sameAnalysis.sameLocationOverlaps.length, 1);

  // 2. Datas coincidentes em LOCAIS DIFERENTES: detecta 1 conflito real, mas NÃO dobra dias no total!
  const diffCityEntries = [
    { id: "c1", start: "2026-05-10", end: "2026-05-15", city: "Brasília" },
    { id: "c3", start: "2026-05-13", end: "2026-05-17", city: "São Paulo" }
  ];
  const diffStats = mergeOverlappingTripClusters(diffCityEntries);
  assert.equal(diffStats.uniqueDays, 8, "10..17 de maio = 8 dias únicos (nunca 6 + 5 = 11)");
  assert.equal(diffStats.tripCount, 2, "Locais diferentes contam como 2 deslocamentos distintos");

  const diffAnalysis = analyzeTravelOverlaps(diffCityEntries);
  assert.equal(diffAnalysis.locationConflicts.length, 1, "Locais diferentes em datas sobrepostas devem gerar conflito");
  assert.equal(diffAnalysis.locationConflicts[0].a.id, "c1");
  assert.equal(diffAnalysis.locationConflicts[0].b.id, "c3");
});


test("v79 — Condensação de Viagens Simultâneas, Central de Notificações (Releases + Compartilhado) e PPTX Editável por Cartão", async (t) => {
  // 1. Unit: condensação de 2 cartões de 50 dias no mesmo local e período => 1 card condensado com 50 dias reais!
  const utils = require("../app/shared-utils.js");
  assert.equal(typeof utils.condenseSameLocationTrips, "function");
  const condensed = utils.condenseSameLocationTrips([
    { card: { id: "c1", name: "Atividade A", start: "2026-05-01", end: "2026-06-19" }, start: "2026-05-01", end: "2026-06-19", city: "Brasília", dur: 50, travelers: ["Rodrigo"] },
    { card: { id: "c2", name: "Atividade B", start: "2026-05-01", end: "2026-06-19" }, start: "2026-05-01", end: "2026-06-19", city: "Brasilia", dur: 50, travelers: ["Rodrigo"] }
  ]);
  assert.equal(condensed.length, 1, "Deve condensar em 1 único card de viagem");
  assert.equal(condensed[0].dur, 50, "Deve contar exatamente 50 dias reais, nunca 100");
  assert.equal(condensed[0].combinedTitle, "Atividade A + Atividade B");
  assert.equal(condensed[0].mergedCount, 2);
  assert.equal(condensed[0].cards.length, 2);

  // 2. Integração API: Notificações + Compartilhamento Bidirecional + PPTX Editável de Cartão
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-test-v79-"));
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const srv = startServerInstance(tmpDir, port);

  t.after(async () => {
    await srv.stop();
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  });

  await waitForHealth(baseUrl, srv.child);

  const regOwner = await apiJson(baseUrl, "/api/auth/register", {
    method: "POST",
    body: { name: "Owner V79", email: "owner79@example.com", password: "Forte!Password2026" }
  });
  assert.equal(regOwner.resp.status, 201);
  const ownerCookie = regOwner.setCookie;

  const regCollab = await apiJson(baseUrl, "/api/auth/register", {
    method: "POST",
    body: { name: "Collab V79", email: "collab79@example.com", password: "Forte!Password2026" }
  });
  assert.equal(regCollab.resp.status, 201);
  const collabCookie = regCollab.setCookie;

  // 2a. Releases entram automaticamente como não lidas no sininho
  const rNotif1 = await apiJson(baseUrl, "/api/notifications", { cookie: ownerCookie });
  assert.equal(rNotif1.resp.status, 200);
  assert.ok(rNotif1.json.unreadCount >= 5, "Releases recentes devem iniciar como não lidas");
  assert.ok(rNotif1.json.notifications.some(n => n.kind === "update" && n.releaseId === "rel_v79"));

  // 2b. Clicar no sininho (mark-read) zera imediatamente a bolinha vermelha
  const rMark = await apiJson(baseUrl, "/api/notifications/mark-read", { method: "POST", cookie: ownerCookie, body: {} });
  assert.equal(rMark.resp.status, 200);
  assert.equal(rMark.json.unreadCount, 0);
  const rNotif2 = await apiJson(baseUrl, "/api/notifications", { cookie: ownerCookie });
  assert.equal(rNotif2.json.unreadCount, 0);

  // 2c. Criar planejamento compartilhado entre Owner e Collab
  const rTrip = await apiJson(baseUrl, "/api/trips", {
    method: "POST",
    cookie: ownerCookie,
    body: { name: "Projeto Compartilhado V79", mode: "professional", data: { mode: "professional", title: "Projeto Compartilhado V79", activities: [] } }
  });
  assert.equal(rTrip.resp.status, 201);
  const tripId = rTrip.json.trip.id;

  const rShare = await apiJson(baseUrl, `/api/trips/${tripId}/share`, {
    method: "POST",
    cookie: ownerCookie,
    body: { email: "collab79@example.com", role: "editor" }
  });
  assert.equal(rShare.resp.status, 201);
  const rAccept = await apiJson(baseUrl, `/api/shares/${rShare.json.share.id}/respond`, {
    method: "POST",
    cookie: collabCookie,
    body: { action: "accept" }
  });
  assert.equal(rAccept.resp.status, 200);

  // Zerar notificações iniciais do collab e do owner (inclui share_accepted v91) antes de testar o evento
  await apiJson(baseUrl, "/api/notifications", { cookie: collabCookie });
  await apiJson(baseUrl, "/api/notifications/mark-read", { method: "POST", cookie: collabCookie, body: {} });
  await apiJson(baseUrl, "/api/notifications/mark-read", { method: "POST", cookie: ownerCookie, body: {} });

  // 2d. Owner cria um cartão -> Collab recebe notificação (Owner NÃO recebe da própria ação)
  const rPut1 = await apiJson(baseUrl, `/api/trips/${tripId}`, {
    method: "PUT",
    cookie: ownerCookie,
    body: {
      mode: "professional",
      data: {
        mode: "professional",
        title: "Projeto Compartilhado V79",
        activities: [{ id: "card_1", name: "Reunião de Alinhamento", type: "Reunião", checklist: [] }]
      }
    }
  });
  assert.equal(rPut1.resp.status, 200);

  const ownerAfter1 = await apiJson(baseUrl, "/api/notifications", { cookie: ownerCookie });
  assert.equal(ownerAfter1.json.unreadCount, 0, "Autor nunca recebe aviso da própria ação");

  const collabAfter1 = await apiJson(baseUrl, "/api/notifications", { cookie: collabCookie });
  assert.equal(collabAfter1.json.unreadCount, 1, "Colaborador deve receber aviso da criação do cartão");
  assert.equal(collabAfter1.json.notifications[0].actionKey, "card_created");
  assert.equal(collabAfter1.json.notifications[0].entityId, "card_1");
  assert.equal(collabAfter1.json.notifications[0].actorName, "owner79");

  // 2e. Collab insere item de checklist -> Owner recebe aviso com deep-link para section='checklist'
  const rPut2 = await apiJson(baseUrl, `/api/trips/${tripId}`, {
    method: "PUT",
    cookie: collabCookie,
    body: {
      mode: "professional",
      data: {
        mode: "professional",
        title: "Projeto Compartilhado V79",
        activities: [{ id: "card_1", name: "Reunião de Alinhamento", type: "Reunião", checklist: [{ id: "chk_1", text: "Validar escopo", done: false }] }]
      }
    }
  });
  assert.equal(rPut2.resp.status, 200);

  const ownerAfter2 = await apiJson(baseUrl, "/api/notifications", { cookie: ownerCookie });
  assert.equal(ownerAfter2.json.unreadCount, 1, "Criador deve receber aviso quando colaborador edita");
  assert.equal(ownerAfter2.json.notifications[0].actionKey, "card_checklist_added");
  assert.equal(ownerAfter2.json.notifications[0].section, "checklist");
  assert.equal(ownerAfter2.json.notifications[0].actorName, "collab79");

  // 2f. Exportação PPTX editável de apresentação de slides do cartão (16:9 com KPIs e Tabela OOXML)
  const rPptx = await fetch(`${baseUrl}/api/export/card-deck-pptx`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie, Origin: baseUrl },
    body: JSON.stringify({
      title: "Reunião de Alinhamento",
      footerBrand: "Projeto Compartilhado V79",
      slides: [
        { kind: "cover", kicker: "Projeto Compartilhado V79", title: "Reunião de Alinhamento", subtitle: "Modo Profissional", metaLines: ["Período: 29/11/2026"] },
        { kind: "kpis", sectionTag: "Visão Geral", title: "Resumo Executivo", kpis: [{ label: "Execução", value: "50%" }, { label: "Duração", value: "3d" }], lead: "Resumo limpo do cartão." },
        { kind: "table", sectionTag: "Checklist", title: "Entregas", table: { headers: ["Status", "Item", "Prazo"], rows: [["Pendente", "Validar escopo", "—"]] } }
      ]
    })
  });
  assert.equal(rPptx.status, 200);
  const pptBuf = Buffer.from(await rPptx.arrayBuffer());
  assert.equal(pptBuf.slice(0, 4).toString("hex"), "504b0304", "PPTX deve ser ZIP OOXML válido");
  assert.equal(rPptx.headers.get("x-slides-count"), "3");
});


test("v80 — Nickname Sincronizado, Ações Adotadas (Notificações) e Painel Admin do Usuário (Isolado do Super Admin)", async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-test-v80-"));
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const srv = startServerInstance(tmpDir, port);

  t.after(async () => {
    await srv.stop();
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  });

  await waitForHealth(baseUrl, srv.child);

  const regOwner = await apiJson(baseUrl, "/api/auth/register", {
    method: "POST",
    body: { name: "Rodrigo Silva", email: "rod80@example.com", password: "Forte!Password2026" }
  });
  assert.equal(regOwner.resp.status, 201);
  const ownerCookie = regOwner.setCookie;
  assert.equal(regOwner.json.user.displayName, "rod80", "v140: sem nickname, displayName é a parte do e-mail antes do @");

  const regCollab = await apiJson(baseUrl, "/api/auth/register", {
    method: "POST",
    body: { name: "Ana Paula", email: "ana80@example.com", password: "Forte!Password2026" }
  });
  assert.equal(regCollab.resp.status, 201);
  const collabCookie = regCollab.setCookie;

  // 1. Definir Nickname via /api/auth/profile e confirmar atualização de displayName
  const rNick = await apiJson(baseUrl, "/api/auth/profile", {
    method: "PUT",
    cookie: ownerCookie,
    body: { nickname: "ROD" }
  });
  assert.equal(rNick.resp.status, 200);
  assert.equal(rNick.json.user.nickname, "ROD");
  assert.equal(rNick.json.user.displayName, "ROD");

  // 2. Criar planejamento e compartilhar com Ana
  const rTrip = await apiJson(baseUrl, "/api/trips", {
    method: "POST",
    cookie: ownerCookie,
    body: { name: "Operação V80", mode: "professional", data: { mode: "professional", title: "Operação V80", activities: [{ id: "c80", name: "Entrega Fornecedor", actionsLog: [] }] } }
  });
  assert.equal(rTrip.resp.status, 201);
  const tripId = rTrip.json.trip.id;

  const rShare = await apiJson(baseUrl, `/api/trips/${tripId}/share`, {
    method: "POST",
    cookie: ownerCookie,
    body: { email: "ana80@example.com", role: "editor" }
  });
  assert.equal(rShare.resp.status, 201);
  const rAccept = await apiJson(baseUrl, `/api/shares/${rShare.json.share.id}/respond`, {
    method: "POST",
    cookie: collabCookie,
    body: { action: "accept" }
  });
  assert.equal(rAccept.resp.status, 200);

  // 3. GET /api/trips/:id retorna participants com Nickname ("ROD") e parte do e-mail antes do @ ("ana80", v140)
  const rGetTrip = await apiJson(baseUrl, `/api/trips/${tripId}`, { cookie: ownerCookie });
  assert.equal(rGetTrip.resp.status, 200);
  const partNames = (rGetTrip.json.trip.participants || []).map(p => p.displayName);
  assert.ok(partNames.includes("ROD"), "Participants deve exibir o Nickname do criador");
  assert.ok(partNames.includes("ana80"), "v140: sem nickname, participants exibe a parte do e-mail antes do @");

  // Zerar notificações da Ana antes de registrar uma Ação Adotada
  await apiJson(baseUrl, "/api/notifications", { cookie: collabCookie });
  await apiJson(baseUrl, "/api/notifications/mark-read", { method: "POST", cookie: collabCookie, body: {} });

  // 4. Registrar uma Ação Adotada no cartão -> dispara notificação com actorName = "ROD" e section = "actionsLog"
  const rPutAct = await apiJson(baseUrl, `/api/trips/${tripId}`, {
    method: "PUT",
    cookie: ownerCookie,
    body: {
      mode: "professional",
      data: {
        mode: "professional",
        title: "Operação V80",
        activities: [{
          id: "c80",
          name: "Entrega Fornecedor",
          actionsLog: [{ id: "al1", text: "Contato realizado com fornecedor X", authorName: "ROD", createdAt: new Date().toISOString(), attachments: [] }]
        }]
      }
    }
  });
  assert.equal(rPutAct.resp.status, 200);

  const anaNotif = await apiJson(baseUrl, "/api/notifications", { cookie: collabCookie });
  assert.equal(anaNotif.json.unreadCount, 1);
  assert.equal(anaNotif.json.notifications[0].actionKey, "card_action_added");
  assert.equal(anaNotif.json.notifications[0].actorName, "ROD");
  assert.equal(anaNotif.json.notifications[0].section, "actionsLog");

  // 5. Painel Admin do Usuário (/api/user-admin/overview) acessível a usuários comuns + Super Admin bloqueado (403)
  const rOwnerAdmin = await apiJson(baseUrl, "/api/user-admin/overview", { cookie: ownerCookie });
  assert.equal(rOwnerAdmin.resp.status, 200);
  assert.equal(rOwnerAdmin.json.mySharedTrips.length, 1);
  assert.equal(rOwnerAdmin.json.connectedPeople.length, 1);
  assert.equal(rOwnerAdmin.json.connectedPeople[0].displayName, "ana80");

  const rCollabAdmin = await apiJson(baseUrl, "/api/user-admin/overview", { cookie: collabCookie });
  assert.equal(rCollabAdmin.resp.status, 200);
  assert.equal(rCollabAdmin.json.sharedWithMe.length, 1);
  assert.equal(rCollabAdmin.json.sharedWithMe[0].ownerDisplayName, "ROD");

  const rSuperDenied = await apiJson(baseUrl, "/api/admin/overview", { cookie: collabCookie });
  assert.equal(rSuperDenied.resp.status, 403, "Super Admin deve continuar 100% bloqueado para usuários comuns");
});


test("v83 — UI Themes Engine (Estilos Visuais Pré-Prontos independentes por modo + sanitização)", async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-test-v83-"));
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const srv = startServerInstance(tmpDir, port);

  t.after(async () => {
    await srv.stop();
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  });

  await waitForHealth(baseUrl, srv.child);

  const reg = await apiJson(baseUrl, "/api/auth/register", {
    method: "POST",
    body: { name: "Designer V83", email: "ui83@example.com", password: "Forte!Password2026" }
  });
  assert.equal(reg.resp.status, 201);
  assert.equal(reg.json.user.appearance.professional.uiStyle, "default", "Padrão de fábrica deve ser default");
  assert.equal(reg.json.user.appearance.personal.uiStyle, "default", "Padrão de fábrica deve ser default");

  const put1 = await apiJson(baseUrl, "/api/auth/preferences", {
    method: "PUT",
    cookie: reg.setCookie,
    body: {
      appearance: {
        professional: { uiStyle: "organic-bento" },
        personal: { uiStyle: "glassmorphism" }
      }
    }
  });
  assert.equal(put1.resp.status, 200);
  assert.equal(put1.json.user.appearance.professional.uiStyle, "organic-bento");
  assert.equal(put1.json.user.appearance.personal.uiStyle, "glassmorphism");

  // v115 — Novos estilos pré-prontos 60/30/10 e minimalistas modernos
  for (const styleId of ["enigma", "remada", "nota", "nordic-mist", "mono-atelier"]) {
    const putNew = await apiJson(baseUrl, "/api/auth/preferences", {
      method: "PUT",
      cookie: reg.setCookie,
      body: {
        appearance: {
          professional: { uiStyle: styleId },
          personal: { uiStyle: styleId }
        }
      }
    });
    assert.equal(putNew.resp.status, 200);
    assert.equal(putNew.json.user.appearance.professional.uiStyle, styleId);
    assert.equal(putNew.json.user.appearance.personal.uiStyle, styleId);
  }

  // Valor inválido deve cair com segurança para "default"
  const putBad = await apiJson(baseUrl, "/api/auth/preferences", {
    method: "PUT",
    cookie: reg.setCookie,
    body: {
      appearance: {
        professional: { uiStyle: "invalid-style-xss" }
      }
    }
  });
  assert.equal(putBad.resp.status, 200);
  assert.equal(putBad.json.user.appearance.professional.uiStyle, "default");
});

test("v86 — Planejamento QT F-39 (Acesso Estrito Super Admin, Persistência SQLite WAL & Exportação PPTX Fundo Branco)", async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-test-v86-"));
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  let srv = startServerInstance(tmpDir, port);

  t.after(async () => {
    await srv.stop();
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  });

  await waitForHealth(baseUrl, srv.child);

  const qtEngine = require(path.join(ROOT_DIR, "app", "qt-planning-engine.js"));
  const scBase = qtEngine.createDefaultScenario("Cenário Teste V86", { bipostoDelayYears: 1 });

  // 1. Sem autenticação -> 401
  const unauth = await apiJson(baseUrl, "/api/admin/qt-planning");
  assert.equal(unauth.resp.status, 401);

  // 2. Super Admin cadastra/autentica e delega um Admin Delegado
  const regSuper = await apiJson(baseUrl, "/api/auth/register", {
    method: "POST",
    body: { name: "Super", email: "adelphi86@gmail.com", password: "Forte!Password2026" }
  });
  assert.equal(regSuper.resp.status, 201);
  const superCookie = regSuper.setCookie;

  const regUser = await apiJson(baseUrl, "/api/auth/register", {
    method: "POST",
    body: { name: "Comum", email: "comum86@example.com", password: "Forte!Password2026" }
  });
  assert.equal(regUser.resp.status, 201);
  const userCookie = regUser.setCookie;

  const regDeleg = await apiJson(baseUrl, "/api/auth/register", {
    method: "POST",
    body: { name: "Delegado", email: "deleg86@example.com", password: "Forte!Password2026" }
  });
  assert.equal(regDeleg.resp.status, 201);
  const delegCookie = regDeleg.setCookie;

  const mkDeleg = await apiJson(baseUrl, "/api/admin/delegates", {
    method: "POST",
    cookie: superCookie,
    body: { email: "deleg86@example.com", action: "add" }
  });
  assert.equal(mkDeleg.resp.status, 200);

  // 3. Usuário comum e Admin Delegado DEVEM receber 403 em GET, PUT e export PPTX
  for (const ck of [userCookie, delegCookie]) {
    const rGet = await apiJson(baseUrl, "/api/admin/qt-planning", { cookie: ck });
    assert.equal(rGet.resp.status, 403);
    const rPut = await apiJson(baseUrl, "/api/admin/qt-planning", {
      method: "PUT",
      cookie: ck,
      body: { activeScenarioId: scBase.id, scenarios: [scBase] }
    });
    assert.equal(rPut.resp.status, 403);
    const rPpt = await apiJson(baseUrl, "/api/export/qt-planning-pptx", {
      method: "POST",
      cookie: ck,
      body: { title: "Bloqueado", slides: [{ kind: "cover", title: "X" }] }
    });
    assert.equal(rPpt.resp.status, 403);
  }

  // 4. Super Admin salva cenários, reinicia servidor e verifica persistência SQLite WAL
  const putOk = await apiJson(baseUrl, "/api/admin/qt-planning", {
    method: "PUT",
    cookie: superCookie,
    body: { activeScenarioId: scBase.id, scenarios: [scBase] }
  });
  assert.equal(putOk.resp.status, 200);
  assert.equal(putOk.json.qtPlanningF39.scenarios.length, 1);

  await new Promise(r => setTimeout(r, 150));
  await srv.stop();
  const port2 = await getFreePort();
  const baseUrl2 = `http://127.0.0.1:${port2}`;
  srv = startServerInstance(tmpDir, port2);
  await waitForHealth(baseUrl2, srv.child);

  const getReload = await apiJson(baseUrl2, "/api/admin/qt-planning", { cookie: superCookie });
  assert.equal(getReload.resp.status, 200);
  assert.equal(getReload.json.qtPlanningF39.activeScenarioId, scBase.id);
  assert.equal(getReload.json.qtPlanningF39.scenarios[0].bipostoDelayYears, 1);

  // 5. Exportação PPTX do Super Admin gera OOXML válido (PK\x03\x04)
  const pptxResp = await fetch(`${baseUrl2}/api/export/qt-planning-pptx`, {
    method: "POST",
    headers: { Cookie: superCookie, "Content-Type": "application/json" },
    body: JSON.stringify({
      title: "Briefing QT F-39",
      slides: [
        { kind: "cover", title: "Planejamento QT F-39", subtitle: "Fundo Branco Clean" },
        { kind: "table", title: "Cronograma", table: { headers: ["Ano", "QT"], rows: [["2026", "15"], ["2030", "28"]], compact: true } }
      ]
    })
  });
  assert.equal(pptxResp.status, 200);
  const pptBuf = Buffer.from(await pptxResp.arrayBuffer());
  assert.equal(pptBuf.slice(0, 2).toString("utf8"), "PK");
});
