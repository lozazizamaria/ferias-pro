/* ==========================================================================
   v158 — Entrega A:
   - chave Gemini reserva no Cofre, troca automática e aviso ao Super Admin;
   - "Testar chave" só para o Super Admin;
   - WhatsApp: qualquer arquivo até 20 MB vira anexo, mensagens citadas e cartões completos;
   - cartões novos entram no topo da lista; Resend usa o domínio principal;
   - aviso discreto quando falta internet.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const ROOT_ADMIN = "root.v158@example.test";
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("servidor: reserva, troca automática e erro amigável", () => {
  const s = read("server/server.js");
  assert.match(s, /geminiKeyBackup = \(process\.env\.GEMINI_API_KEY_BACKUP/);
  assert.match(s, /async function callGeminiJSONOnce\(/);
  assert.match(s, /callGeminiJSONOnce\(backup, parts, systemInstruction\)/);
  assert.match(s, /friendly\.code = "AI_KEY_UNAVAILABLE"/);
  assert.match(s, /err\?\.code === "AI_KEY_UNAVAILABLE"/);
  assert.match(s, /function noteSystemKeyHealth\(/);
  assert.match(s, /6 \* 3600 \* 1000/, "aviso ao Super Admin no máximo a cada 6 h");
  assert.match(s, /pathname === "\/api\/admin\/test-gemini"/);
  assert.match(s, /resendDefaultFrom = `Ziza <no-reply@\$\{host\}>`/);
  assert.match(s, /newCard\.order = topOrders\.length \? Math\.min\(\.\.\.topOrders\) - 1 : 0/);
});

test("WhatsApp: qualquer arquivo, citações, reserva e cartão no topo", () => {
  const w = read("server/whatsapp.js");
  assert.match(w, /const MEDIA_MAX_BYTES = 20 \* 1024 \* 1024/);
  assert.match(w, /quotedMessage/);
  assert.match(w, /\[Replying to: /);
  assert.match(w, /scope\.media\.readable !== false/);
  assert.match(w, /async function geminiGenerateOnce\(/);
  assert.match(w, /g\.backupFor \? g\.backupFor\(apiKey\)/);
  assert.match(w, /CARD QUALITY/);
  assert.match(w, /card\.order = orders\.length \? Math\.min\(\.\.\.orders\) - 1 : 0/);
});

test("app: novo cartão no topo, Testar chave e aviso offline discreto", () => {
  const pro = read("app/pro.js");
  assert.match(pro, /const nextOrder = colOrders\.length \? Math\.min\(\.\.\.colOrders\) - 1 : 0/);
  assert.match(pro, /data\.order = newOrders\.length \? Math\.min\(\.\.\.newOrders\) - 1 : 0/);
  const app = read("app/app.js");
  assert.match(app, /id="vlt-geminiKeyBackup"/);
  assert.match(app, /data-test-gemini=/);
  assert.match(read("app/api.js"), /adminTestGemini,/);
  assert.match(read("app/save-feedback.js"), /"quiet"/);
  assert.match(read("app/styles.css"), /#toast\.toast-quiet/);
  for (const l of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const j = JSON.parse(read(`app/locales/${l}.json`));
    assert.ok(j.saveFb?.offlineQuiet, `saveFb.offlineQuiet em ${l}`);
  }
});

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => { const a = srv.address(); srv.close(() => resolve(a.port)); });
  });
}

test("API: chave reserva no Cofre e Testar chave restrito ao Super Admin", async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-v158-"));
  t.after(() => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} });
  const port = await getFreePort();
  const base = `http://127.0.0.1:${port}`;
  const env = { ...process.env, SKIP_DOTENV: "1", PORT: String(port), HOST: "127.0.0.1", DATA_DIR: tmp, DISABLE_BACKGROUND_JOBS: "1",
    SUPER_ADMIN_EMAILS: ROOT_ADMIN, MASTER_KEY: "test_master_key_32_chars_minimum_ok!!", MYPLAN_NO_ALERT_MAIL: "1" };
  delete env.GEMINI_API_KEY;
  delete env.GEMINI_API_KEY_BACKUP;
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
  let r = await api("POST", "/api/auth/register", null, { name: "Root", email: ROOT_ADMIN, password: "Forte!Password2026" });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const admin = r.cookie;
  r = await api("POST", "/api/auth/register", null, { name: "Comum", email: "comum.v158@example.test", password: "Forte!Password2026" });
  const common = r.cookie;

  r = await api("GET", "/api/admin/system-settings", admin);
  assert.equal(r.data.settings.hasGeminiBackup, false);
  r = await api("POST", "/api/admin/test-gemini", admin, { which: "backup" });
  assert.equal(r.status, 400);
  assert.match(r.data.error, /reserva/);

  r = await api("PUT", "/api/admin/system-settings", admin, { geminiKeyBackup: "AIzaReservaDeTeste1234567890" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  r = await api("GET", "/api/admin/system-settings", admin);
  assert.equal(r.data.settings.hasGeminiBackup, true);
  assert.equal(r.data.settings.vaultHasGeminiBackup, true);
  assert.doesNotMatch(JSON.stringify(r.data), /AIzaReservaDeTeste1234567890/, "a chave nunca volta inteira");
  assert.ok("geminiHealth" in r.data.settings);

  assert.equal((await api("POST", "/api/admin/test-gemini", common, { which: "primary" })).status, 403);

  r = await api("PUT", "/api/admin/system-settings", admin, { clearGeminiKeyBackup: true });
  assert.equal(r.status, 200);
  r = await api("GET", "/api/admin/system-settings", admin);
  assert.equal(r.data.settings.hasGeminiBackup, false);
});
