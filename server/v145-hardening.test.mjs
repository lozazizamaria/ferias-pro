/* ==========================================================================
   v145 — Pontos menores da auditoria:
   - teto de FALHAS de login por IP somando todos os e-mails (logins certos não contam);
   - "esqueci a senha" não expõe o erro técnico do servidor de e-mail;
   - /api/health sem contagem de backups; /api/vehicles/epa exige login;
   - banco JSON gravado com permissão 600.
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
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("código: erro do e-mail de redefinição fica no log e banco JSON grava com modo 600", () => {
  const srv = read("server/server.js");
  assert.ok(!srv.includes('"Falha ao enviar o e-mail de redefinição: " + (err.message'), "não devolve err.message na rota pública");
  assert.match(srv, /Não foi possível enviar o e-mail de redefinição agora/);
  const st = read("server/storage.js");
  assert.equal((st.match(/mode: 0o600/g) || []).length, 2);
});

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => { const a = srv.address(); srv.close(() => resolve(a.port)); });
  });
}

test("API: falhas de login por IP, health enxuto, EPA só com login e db.json 600", async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-v145-"));
  const port = await getFreePort();
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(ROOT, "server", "server.js")], {
    cwd: ROOT,
    env: { ...process.env, SKIP_DOTENV: "1", PORT: String(port), HOST: "127.0.0.1", DATA_DIR: tmp, DISABLE_BACKGROUND_JOBS: "1",
      STORAGE_ENGINE: "json", LOGIN_MAX_ATTEMPTS: "50", LOGIN_IP_MAX_FAILURES: "5", TRUST_PROXY: "",
      MASTER_KEY: "test_master_key_32_chars_minimum_ok!!" },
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
  let health;
  for (;;) {
    if (child.exitCode !== null) throw new Error("servidor encerrou");
    try { const r = await fetch(`${base}/api/health`); if (r.ok) { health = await r.json(); break; } } catch {}
    if (Date.now() - t0 > 10000) throw new Error("timeout /api/health");
    await new Promise(r => setTimeout(r, 120));
  }
  assert.ok(!("backupsCount" in health), "health não expõe backups");
  assert.ok("version" in health && "storage" in health);

  const cookieOf = r => (r.headers.getSetCookie?.() || [r.headers.get("set-cookie")]).map(c => String(c).split(";")[0]).join("; ");
  const api = async (method, url, { cookie, body, ip } = {}) => {
    const headers = { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}), ...(ip ? { "X-Real-IP": ip } : {}) };
    const r = await fetch(`${base}${url}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, data: await r.json().catch(() => ({})), cookie: cookieOf(r) };
  };
  const pw = "Forte!Password2026";
  let r = await api("POST", "/api/auth/register", { body: { name: "Ana", email: "ana.v145@example.test", password: pw }, ip: "198.51.100.9" });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const cookie = r.cookie;

  // EPA: sem login 401 (logado segue para a consulta externa, que o teste não faz para não depender da rede)
  assert.equal((await api("GET", "/api/vehicles/epa?action=years")).status, 401);
  assert.ok(cookie);

  // logins CERTOS do mesmo IP não contam para o teto
  for (let i = 0; i < 8; i++) {
    r = await api("POST", "/api/auth/login", { body: { email: "ana.v145@example.test", password: pw }, ip: "203.0.113.50" });
    assert.equal(r.status, 200, `login certo ${i}`);
  }

  // 5 falhas espalhadas em e-mails diferentes do mesmo IP → a 6ª tentativa (qualquer e-mail) é bloqueada
  for (let i = 0; i < 5; i++) {
    r = await api("POST", "/api/auth/login", { body: { email: `alvo${i}.v145@example.test`, password: "Errada!123" }, ip: "203.0.113.50" });
    assert.equal(r.status, 401, `falha ${i}`);
  }
  r = await api("POST", "/api/auth/login", { body: { email: "outro.v145@example.test", password: "Errada!123" }, ip: "203.0.113.50" });
  assert.equal(r.status, 429);
  assert.match(r.data.error, /Muitas tentativas de login/);

  // outro IP segue normal
  r = await api("POST", "/api/auth/login", { body: { email: "ana.v145@example.test", password: pw }, ip: "203.0.113.51" });
  assert.equal(r.status, 200);

  // banco JSON com permissão só do dono (Linux/macOS)
  if (process.platform !== "win32") {
    const dbFile = path.join(tmp, "db.json");
    for (let w = 0; w < 3000 && !fs.existsSync(dbFile); w += 50) await new Promise(res => setTimeout(res, 50));
    assert.equal(fs.statSync(dbFile).mode & 0o777, 0o600);
  }
});
