/* v180 — limite por arquivo de acordo com o plano (Free 10 MB, Plus 100 MB, Pro 500 MB, Team 1 GB):
   acima do limite o servidor responde 402 FILE_LIMIT ANTES de qualquer parte ser enviada (janela de upgrade);
   gravação de reunião feita pelo app sempre fica anexada (conta só no espaço total). */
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
const ROOT = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("v180: planos têm limite por arquivo e o admin pode mudar", () => {
  const { defaultConfig, sanitizeConfig, FILE_HARD_MAX_MB } = require("./billing.js");
  const by = Object.fromEntries(defaultConfig().plans.map(p => [p.id, p.limits.fileMb]));
  assert.deepEqual(by, { free: 10, plus: 100, pro: 500, team: 1024 });
  const cfg = defaultConfig();
  cfg.plans.find(p => p.id === "plus").limits.fileMb = 250;
  cfg.plans.find(p => p.id === "pro").limits.fileMb = 999999;
  delete cfg.plans.find(p => p.id === "team").limits.fileMb; // configuração antiga, sem o campo
  const out = Object.fromEntries(sanitizeConfig(cfg).plans.map(p => [p.id, p.limits.fileMb]));
  assert.equal(out.plus, 250);
  assert.equal(out.pro, FILE_HARD_MAX_MB, "não passa do teto técnico");
  assert.equal(out.team, 1024, "configuração antiga ganha o padrão");
});

test("v180: configuração de planos já salva (sem o campo) ganha o limite de cada plano ao carregar", () => {
  const { install, defaultConfig } = require("./billing.js");
  const old = defaultConfig();
  for (const p of old.plans) delete p.limits.fileMb;
  const db = { billing: { config: old }, users: {}, trips: {}, attachments: {} };
  const b = install({ getDb: () => db, saveDb() {}, getAuthUser: () => null, sendJson() {}, readBody: async () => ({}), isSuperAdminEmail: () => false, getUserOwnGeminiKey: () => "", findUserByAnyEmail: () => null, storageUsedBytes: () => 0 });
  const user = { id: "u1", email: "u1@example.test" };
  assert.equal(b.fileLimitMb(user), 10);
  assert.deepEqual(db.billing.config.plans.map(p => p.limits.fileMb), [10, 100, 500, 1024]);
});

test("v180: app — janela de upgrade por arquivo, lista dos planos, envio em partes e 7 idiomas", () => {
  const bil = read("app/billing.js");
  assert.ok(bil.includes("FILE_LIMIT: {") && bil.includes("mpb-file-ladder") && bil.includes('"billing.b.file"'));
  assert.ok(read("app/landing-pricing.js").includes('"billing.b.file"'));
  assert.ok(read("app/billing-admin.js").includes("limits.fileMb"));
  const api = read("app/api.js");
  assert.ok(api.includes('purpose: "attachment"') && api.includes("ATTACH_CHUNKED_FROM"));
  assert.ok(read("app/agenda.js").includes("{ keep: true }"), "gravação continua disponível para a IA");
  for (const l of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const j = JSON.parse(read(`app/locales/${l}.json`));
    for (const k of ["fileTitle", "fileBody", "fileLadder", "ownerFile"]) assert.ok(j.billing.pw[k], `${l} billing.pw.${k}`);
    assert.ok(j.billing.b.file, `${l} billing.b.file`);
  }
});

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => { const a = srv.address(); srv.close(() => resolve(a.port)); });
  });
}

test("v180: API — Free bloqueia anexo de 12 MB antes do envio; gravação de reunião passa; anexo menor some da pasta temporária", async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-v180-"));
  const port = await getFreePort();
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(ROOT, "server", "server.js")], {
    cwd: ROOT,
    env: { ...process.env, WELCOME_REQUIRES_EMAIL_VERIFICATION: "0", SKIP_DOTENV: "1", PORT: String(port), HOST: "127.0.0.1", DATA_DIR: tmp, DISABLE_BACKGROUND_JOBS: "1",
      GEMINI_API_KEY: "", MASTER_KEY: "test_master_key_32_chars_minimum_ok!!" },
    stdio: ["ignore", "pipe", "pipe"]
  });
  t.after(async () => {
    if (child.exitCode === null) {
      child.kill("SIGTERM");
      await new Promise(r => { const tm = setTimeout(() => { try { child.kill("SIGKILL"); } catch {} r(); }, 4000); child.once("exit", () => { clearTimeout(tm); r(); }); });
    }
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  });
  const t0 = Date.now();
  for (;;) {
    if (child.exitCode !== null) throw new Error("servidor encerrou");
    try { if ((await fetch(`${base}/api/health`)).ok) break; } catch {}
    if (Date.now() - t0 > 10000) throw new Error("timeout /api/health");
    await new Promise(r => setTimeout(r, 120));
  }
  const cookieOf = r => (r.headers.getSetCookie?.() || [r.headers.get("set-cookie")]).map(c => String(c).split(";")[0]).join("; ");
  const api = async (method, url, cookie, body, raw) => {
    const r = await fetch(`${base}${url}`, { method, headers: { "Content-Type": raw ? "application/octet-stream" : "application/json", ...(cookie ? { Cookie: cookie } : {}) }, body: raw || (body ? JSON.stringify(body) : undefined) });
    return { status: r.status, data: await r.json().catch(() => ({})), cookie: cookieOf(r) };
  };
  const reg = await api("POST", "/api/auth/register", null, { name: "Livre", email: "livre.v180@example.test", password: "Forte!Password2026" });
  assert.equal(reg.status, 201, JSON.stringify(reg.data));
  const me = reg.cookie;
  let r = await api("POST", "/api/trips", me, { name: "Projeto", mode: "professional", data: { mode: "professional", columns: [{ id: "todo", title: "A Fazer" }], activities: [{ id: "c1", name: "Cartão" }] } });
  assert.equal(r.status, 201);
  const tripId = r.data.trip.id;
  const MB = 1048576;

  // 1) anexo de 12 MB no plano Free: 402 na hora, com a lista dos planos
  r = await api("POST", "/api/media-uploads", me, { size: 12 * MB, mimeType: "application/pdf", fileName: "planta.pdf", tripId, purpose: "attachment" });
  assert.equal(r.status, 402, JSON.stringify(r.data));
  assert.equal(r.data.code, "FILE_LIMIT");
  assert.equal(r.data.paywall.limitMb, 10);
  assert.equal(r.data.paywall.planName, "Free");
  assert.equal(r.data.paywall.suggestedPlanId, "plus", "o menor plano que comporta o arquivo");
  assert.deepEqual(r.data.paywall.plans.map(p => [p.id, p.fileMb]), [["plus", 100], ["pro", 500], ["team", 1024]]);

  // 2) gravação de reunião de 12 MB: sempre anexada
  const rec = Buffer.alloc(12 * MB, 3);
  r = await api("POST", "/api/media-uploads", me, { size: rec.length, mimeType: "audio/webm", fileName: "reuniao.webm" });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const recId = r.data.uploadId; const CH = r.data.chunkMax;
  for (let off = 0; off < rec.length;) {
    r = await api("PUT", `/api/media-uploads/${recId}?offset=${off}`, me, null, rec.subarray(off, off + CH));
    assert.equal(r.status, 200); off = r.data.received;
  }
  r = await api("POST", `/api/media-uploads/${recId}/attach`, me, { tripId, activityId: "c1", fileName: "reuniao.webm", keep: true });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal(r.data.attachment.size, rec.length);
  r = await api("GET", `/api/attachments/${r.data.attachment.id}`, me);
  // (download responde o arquivo; aqui basta não dar erro de JSON 4xx)
  assert.notEqual(r.status, 404);

  // 3) anexo comum de 9 MB (dentro do Free) sobe em partes e sai da pasta temporária
  const pdf = Buffer.alloc(9 * MB, 5);
  r = await api("POST", "/api/media-uploads", me, { size: pdf.length, mimeType: "application/pdf", fileName: "doc.pdf", tripId, purpose: "attachment" });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const docId = r.data.uploadId;
  for (let off = 0; off < pdf.length;) {
    r = await api("PUT", `/api/media-uploads/${docId}?offset=${off}`, me, null, pdf.subarray(off, off + CH));
    off = r.data.received;
  }
  r = await api("POST", `/api/media-uploads/${docId}/attach`, me, { tripId, activityId: "c1", fileName: "doc.pdf" });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal(r.data.attachment.mimeType, "application/pdf");
  assert.equal(fs.existsSync(path.join(tmp, "tmp-uploads", docId)), false, "arquivo temporário removido");
  r = await api("POST", `/api/media-uploads/${docId}/attach`, me, { tripId, activityId: "c1" });
  assert.equal(r.status, 400, "não anexa duas vezes o mesmo envio");

  // 4) "gravação" que não é áudio não escapa do limite
  r = await api("POST", "/api/media-uploads", me, { size: 12 * MB, mimeType: "application/pdf", tripId });
  assert.equal(r.status, 400);
});
