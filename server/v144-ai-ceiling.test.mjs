/* ==========================================================================
   v144 — Teto global de IA (chave Gemini do sistema):
   - bloqueia antes de chamar o Gemini quando o uso do dia/mês bate o teto;
   - mostra uso, limites e bloqueios no Cofre do Super Admin;
   - limites editáveis no Cofre (0 = sem limite, vazio = padrão), .env tem prioridade;
   - Copiloto do WhatsApp tem a mensagem de limite nos 7 idiomas.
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
const ROOT_ADMIN = "root.v144@example.test";
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("WhatsApp: mensagem de limite de IA nos 7 idiomas e captura do erro", () => {
  const src = read("server/whatsapp.js");
  assert.equal((src.match(/^\s+aiLimit: "/gm) || []).length, 7);
  assert.match(src, /err\.code === "AI_GLOBAL_LIMIT"\) return \{ reply: msg\(lang, "aiLimit"\)/);
  assert.match(src, /ctx\.aiGuard\.assert\(apiKey\)/);
  assert.match(src, /ctx\.aiGuard\.record\(apiKey, json\?\.usageMetadata(, "whatsapp")?\)/);
});

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => { const a = srv.address(); srv.close(() => resolve(a.port)); });
  });
}

async function startServer(t, tmp, extraEnv = {}) {
  const port = await getFreePort();
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(ROOT, "server", "server.js")], {
    cwd: ROOT,
    env: { ...process.env, SKIP_DOTENV: "1", PORT: String(port), HOST: "127.0.0.1", DATA_DIR: tmp, DISABLE_BACKGROUND_JOBS: "1",
      GEMINI_API_KEY: "test-system-gemini-key", AI_DAILY_CALL_LIMIT: "", AI_MONTHLY_CALL_LIMIT: "",
      SUPER_ADMIN_EMAILS: ROOT_ADMIN, MASTER_KEY: "test_master_key_32_chars_minimum_ok!!", ...extraEnv },
    stdio: ["ignore", "pipe", "pipe"]
  });
  const stop = async () => {
    if (child.exitCode === null) {
      child.kill("SIGTERM");
      await new Promise(r => { const tm = setTimeout(() => { try { child.kill("SIGKILL"); } catch {} r(); }, 4000); child.once("exit", () => { clearTimeout(tm); r(); }); });
    }
  };
  t.after(stop);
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
  return { api, stop };
}

test("API: teto global de IA bloqueia, conta e é configurável no Cofre", async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-v144-"));
  t.after(() => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} });
  // uso de hoje já no teto (1 chamada, teto 1) — gravado antes de o servidor subir
  const day = new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
  fs.writeFileSync(path.join(tmp, "db.json"), JSON.stringify({
    users: {}, sessions: {}, trips: {}, shares: [], attachments: {},
    systemSettings: { aiDailyCallLimit: 1 },
    aiUsage: { days: { [day]: { calls: 1, tokens: 1234, blocked: 0 } }, months: { [day.slice(0, 7)]: { calls: 1, tokens: 1234, blocked: 0 } } }
  }));
  const { api } = await startServer(t, tmp);
  let r = await api("POST", "/api/auth/register", null, { name: "Root", email: ROOT_ADMIN, password: "Forte!Password2026" });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const admin = r.cookie;
  r = await api("POST", "/api/auth/register", null, { name: "Comum", email: "comum.v144@example.test", password: "Forte!Password2026" });
  const common = r.cookie;

  // bloqueado antes de chamar o Gemini, com mensagem amigável
  const t0 = Date.now();
  r = await api("POST", "/api/ai/improve-minutes", admin, { plainText: "Reunião sobre o cronograma.", style: "clarity" });
  assert.equal(r.status, 502, JSON.stringify(r.data));
  assert.match(r.data.error, /limite de uso de hoje/);
  assert.ok(Date.now() - t0 < 3000, "não deve tentar a rede");

  // painel do Super Admin mostra uso, teto e bloqueio
  r = await api("GET", "/api/admin/system-settings", admin);
  assert.equal(r.status, 200);
  assert.equal(r.data.settings.aiDailyCallLimit, 1);
  assert.equal(r.data.settings.aiMonthlyCallLimit, 15000);
  assert.equal(r.data.aiUsage.today.calls, 1);
  assert.equal(r.data.aiUsage.today.tokens, 1234);
  assert.equal(r.data.aiUsage.today.blocked, 1);
  assert.equal(r.data.aiUsage.limitReachedToday, true);
  assert.equal(r.data.aiUsage.limits.dailySource, "vault");

  // usuário comum não vê nem altera
  assert.equal((await api("GET", "/api/admin/system-settings", common)).status, 403);
  assert.equal((await api("PUT", "/api/admin/system-settings", common, { aiDailyCallLimit: "0" })).status, 403);

  // valor inválido é recusado sem gravar nada
  r = await api("PUT", "/api/admin/system-settings", admin, { aiDailyCallLimit: "-5", appBaseUrl: "https://nao-gravar.example" });
  assert.equal(r.status, 400);
  r = await api("GET", "/api/admin/system-settings", admin);
  assert.equal(r.data.settings.aiDailyCallLimit, 1);
  assert.notEqual(r.data.settings.appBaseUrl, "https://nao-gravar.example");

  // aumentar o teto libera de novo (a chamada segue para o Gemini e falha só por ser chave de teste)
  r = await api("PUT", "/api/admin/system-settings", admin, { aiDailyCallLimit: "500", aiMonthlyCallLimit: "0" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  r = await api("GET", "/api/admin/system-settings", admin);
  assert.equal(r.data.settings.aiDailyCallLimit, 500);
  assert.equal(r.data.settings.aiMonthlyCallLimit, 0);
  assert.equal(r.data.aiUsage.limitReachedToday, false);

  // vazio volta ao padrão
  r = await api("PUT", "/api/admin/system-settings", admin, { aiDailyCallLimit: "" });
  assert.equal(r.status, 200);
  r = await api("GET", "/api/admin/system-settings", admin);
  assert.equal(r.data.settings.aiDailyCallLimit, 1000);
  assert.equal(r.data.aiUsage.limits.dailySource, "default");
});

test("API: limite do .env tem prioridade sobre o Cofre", async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-v144env-"));
  t.after(() => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} });
  const { api } = await startServer(t, tmp, { AI_DAILY_CALL_LIMIT: "0", AI_MONTHLY_CALL_LIMIT: "777" });
  let r = await api("POST", "/api/auth/register", null, { name: "Root", email: ROOT_ADMIN, password: "Forte!Password2026" });
  const admin = r.cookie;
  await api("PUT", "/api/admin/system-settings", admin, { aiDailyCallLimit: "5", aiMonthlyCallLimit: "9" });
  r = await api("GET", "/api/admin/system-settings", admin);
  assert.equal(r.data.aiUsage.limits.daily, 0);
  assert.equal(r.data.aiUsage.limits.monthly, 777);
  assert.equal(r.data.aiUsage.limits.dailySource, "env");
  assert.equal(r.data.aiUsage.limits.monthlySource, "env");
});
