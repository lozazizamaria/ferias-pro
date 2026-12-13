/* ==========================================================================
   v141 — Segurança atrás do nginx:
   1) o IP do visitante vem do X-Real-IP (ou do último item do X-Forwarded-For),
      então forjar o primeiro item do X-Forwarded-For não burla o limite de login;
   2) os links dos e-mails nunca usam X-Forwarded-Host (evita link de redefinição
      de senha apontando para outro site).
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
const ROOT_ADMIN = "root.v141@example.test";

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => { const a = srv.address(); srv.close(() => resolve(a.port)); });
  });
}

test("API: IP real atrás do proxy e links sem X-Forwarded-Host", async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-v141-"));
  const port = await getFreePort();
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(ROOT, "server", "server.js")], {
    cwd: ROOT,
    env: { ...process.env, SKIP_DOTENV: "1", PORT: String(port), HOST: "127.0.0.1", DATA_DIR: tmp, DISABLE_BACKGROUND_JOBS: "1",
      APP_BASE_URL: "", TRUST_PROXY: "", LOGIN_MAX_ATTEMPTS: "3",
      SUPER_ADMIN_EMAILS: ROOT_ADMIN, MASTER_KEY: "test_master_key_32_chars_minimum_ok!!" },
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
  const api = async (method, url, { cookie, body, headers } = {}) => {
    const r = await fetch(`${base}${url}`, {
      method,
      headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}), ...(headers || {}) },
      body: body ? JSON.stringify(body) : undefined
    });
    return { status: r.status, data: await r.json().catch(() => ({})), cookie: cookieOf(r) };
  };

  const reg = await api("POST", "/api/auth/register", { body: { name: "Root", email: ROOT_ADMIN, password: "Forte!Password2026" } });
  assert.equal(reg.status, 201, JSON.stringify(reg.data));
  const adminCookie = reg.cookie;

  // 1) Como o nginx faz: X-Real-IP = IP real; X-Forwarded-For = "<o que o visitante mandou>, <IP real>"
  const wrong = { email: ROOT_ADMIN, password: "Errada!123" };
  const viaNginx = (spoof, real) => ({ "X-Forwarded-For": `${spoof}, ${real}`, "X-Real-IP": real });
  const codes = [];
  for (let i = 1; i <= 4; i++) {
    const r = await api("POST", "/api/auth/login", { body: wrong, headers: viaNginx(`198.51.100.${i}`, "203.0.113.7") });
    codes.push(r.status);
  }
  assert.deepEqual(codes, [401, 401, 401, 429], "trocar o 1º item do X-Forwarded-For não pode zerar o limite");

  // outro visitante real (outro IP) continua podendo tentar
  let r = await api("POST", "/api/auth/login", { body: wrong, headers: viaNginx("198.51.100.1", "203.0.113.8") });
  assert.equal(r.status, 401);

  // sem X-Real-IP, vale o último item (o que o proxy acrescentou)
  for (let i = 1; i <= 3; i++) {
    await api("POST", "/api/auth/login", { body: wrong, headers: { "X-Forwarded-For": `192.0.2.${i}, 203.0.113.9` } });
  }
  r = await api("POST", "/api/auth/login", { body: wrong, headers: { "X-Forwarded-For": "192.0.2.50, 203.0.113.9" } });
  assert.equal(r.status, 429);

  // o login certo segue funcionando para outro IP
  r = await api("POST", "/api/auth/login", { body: { email: ROOT_ADMIN, password: "Forte!Password2026" }, headers: viaNginx("1.1.1.1", "203.0.113.20") });
  assert.equal(r.status, 200, JSON.stringify(r.data));

  // 2) X-Forwarded-Host forjado não entra nos links gerados
  r = await api("GET", "/api/admin/system-settings", { cookie: adminCookie, headers: { "X-Forwarded-Host": "evil.example" } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const url = r.data.settings.stripeWebhookUrl;
  assert.ok(!url.includes("evil.example"), url);
  assert.ok(url.startsWith(`http://127.0.0.1:${port}/`), url);

  // esqueci a senha com X-Forwarded-Host forjado continua respondendo normalmente (sem SMTP no teste)
  r = await api("POST", "/api/auth/forgot-password", { body: { email: "ninguem.v141@example.test" }, headers: { "X-Forwarded-Host": "evil.example" } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
});
