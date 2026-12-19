/* ==========================================================================
   v217 — Auditoria, Onda 1 (OPSEC, identidade/sessões, persistência, offline).
   Cobre: C-01..C-05, C-08..C-10, C-15, C-16, A-01..A-06, A-20, A-24.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const ROOT_ADMIN = "root.v217@example.test";
const STRONG = "Forte!Password2026";

/* ---------------- OPSEC / Git / Docker (C-05, C-16) ---------------- */

test("OPSEC: escalas do QT fora do JS público, só no módulo privado do servidor", () => {
  const pub = read("app/qt-planning-engine.js");
  assert.match(pub, /const DEFAULT_F5_ROSTER_2026 = \[\];/);
  assert.match(pub, /const DEFAULT_F39_ROSTER_2026 = \[\];/);
  const priv = require("./qt-planning-defaults.js");
  for (const p of [...priv.DEFAULT_F5_ROSTER_2026, ...priv.DEFAULT_F39_ROSTER_2026]) {
    for (const name of [p.fullName, p.warName].filter(n => n && String(n).length > 3 && !/^CMT\b/.test(n))) {
      assert.ok(!pub.includes(`"${name}"`), "nenhum piloto pode continuar no arquivo público");
    }
  }
  assert.ok(priv.DEFAULT_F5_ROSTER_2026.length > 0);
  assert.ok(priv.DEFAULT_F39_ROSTER_2026.length > 0);
  assert.ok(Object.keys(priv.DEFAULT_FLEET_2026_2040).length > 0);
  // no Node, o motor continua com os dados padrão (testes e relatórios do servidor)
  const Eng = require("../app/qt-planning-engine.js");
  assert.equal(Eng.hasDefaultData(), true);
});

test("OPSEC: .dockerignore, Dockerfile, nginx, IP e planilha fora do Git", () => {
  const di = read(".dockerignore");
  for (const entry of [".env", "server/data", "backups", "*.sqlite", ".master.key", "*.json.gz", ".git", "*.xlsx"]) {
    assert.ok(di.includes(entry), `.dockerignore sem ${entry}`);
  }
  const df = read("Dockerfile");
  assert.match(df, /FROM node:22-alpine/);
  assert.match(df, /librsvg|rsvg-convert/);
  assert.match(df, /ttf-dejavu/);
  const ng = read("nginx.conf");
  assert.ok((ng.match(/proxy_read_timeout 900s;/g) || []).length >= 1);
  assert.ok((ng.match(/proxy_send_timeout 900s;/g) || []).length >= 1);
  const inbound = read("INBOUND_EMAIL_SETUP.md");
  assert.doesNotMatch(inbound, /\b(?!127\.)(?:\d{1,3}\.){3}\d{1,3}\b/, "nenhum IP real na documentação");
  assert.match(read(".gitignore"), /^\/\*\.xlsx$/m);
  let tracked = "";
  try { tracked = execFileSync("git", ["ls-files", "*.xlsx"], { cwd: ROOT, encoding: "utf8" }); } catch {}
  assert.equal(tracked.trim(), "", "nenhuma planilha versionada");
});

/* ---------------- Cache-busting e suítes (v217) ---------------- */

test("v217+: versão e cache-busting alinhados; todas as suítes no npm test", () => {
  const pkg = JSON.parse(read("package.json"));
  const v = pkg.version.split(".")[0];
  assert.ok(Number(v) >= 217);
  assert.ok(read("app/index.html").includes(`?v=${v}`));
  assert.ok(!read("app/index.html").includes(`?v=${Number(v) - 1}"`));
  assert.ok(read("app/como-usar.html").includes(`?v=${v}`));
  const sw = read("app/sw.js");
  assert.ok(sw.includes(`const CACHE = "my-plan-v${v}";`));
  assert.ok(sw.includes(`const DATA_CACHE = "my-plan-data-v${v}";`));
  assert.match(sw, /PURGE_USER_DATA/);
  assert.ok(read("app/manifest.webmanifest").includes(`?v=${v}`));
  assert.ok(read("app/i18n.js").includes(`const ASSET_VER = "${v}";`));
  const suites = fs.readdirSync(__dirname).filter(f => f.endsWith(".test.mjs"));
  for (const f of suites) assert.ok(pkg.scripts.test.includes(`server/${f}`), `suíte fora do npm test: ${f}`);
});

test("i18n: textos novos da troca de e-mail nos 7 idiomas", () => {
  for (const loc of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const d = JSON.parse(read(`app/locales/${loc}.json`));
    for (const k of ["emailChangeTitle", "currentPasswordLabel", "confirm", "emailChangeNeedsPassword", "emailChangedVerify"]) {
      assert.ok(typeof d.secfix?.[k] === "string" && d.secfix[k].trim(), `${loc}: secfix.${k}`);
    }
  }
});

/* ---------------- Offline (C-10, A-20) ---------------- */

test("offline: fila guarda 401/408/429/5xx, pausa em 401 e projetos secundários usam a fila", () => {
  const api = read("app/api.js");
  assert.match(api, /const isRetryableStatus = st => st === 401 \|\| st === 408 \|\| st === 429/);
  assert.match(api, /syncPausedForAuth = true/);
  assert.match(api, /resumeSyncAfterAuth\(\)/);
  assert.match(api, /async function purgeUserDataCaches/);
  assert.match(api, /await purgeUserDataCaches\(\);/, "logout limpa o cache de leituras");
  assert.match(api, /if \(me\.status === 401\) purgeUserDataCaches\(\);/);
  assert.doesNotMatch(api, /\[502, 503, 504\]\.includes/);
  const app = read("app/app.js");
  assert.doesNotMatch(app, /window\.FeriasApi\.updateTrip\(tr\.id, payloadFn\(\)\)\.catch\(\(\) => \{\}\)/);
});

/* ---------------- Persistência (C-08, C-09, A-24) ---------------- */

test("storage: SQLite guarda TODAS as chaves de topo, chmod 600 e envelope de backup", t => {
  const { createStorage } = require("./storage.js");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-v217-st-"));
  t.after(() => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} });
  const emptyDb = () => ({ users: [], trips: [], shares: [], attachments: [], sessions: {}, passwordResets: {}, auditLogs: [] });
  const st = createStorage({ dataDir: tmp, dbFile: path.join(tmp, "db.json"), emptyDb });
  const db = st.load();
  db.gcalSync = { u1: { calendarId: "abc" } };
  db.icsFeeds = { u1: [{ url: "https://example.test/a.ics" }] };
  db.aiUsage = { "2026-12": { u1: 3 } };
  db.aiKeyHealth = { primary: { ok: true } };
  db.futureCollection = { x: 1 };
  st.saveSync(db);
  st.close();
  if (st.engine === "sqlite-wal") {
    const mode = fs.statSync(st.filePath).mode & 0o777;
    assert.equal(mode, 0o600, `db.sqlite com modo ${mode.toString(8)}`);
  }
  const st2 = createStorage({ dataDir: tmp, dbFile: path.join(tmp, "db.json"), emptyDb });
  const back = st2.load();
  st2.close();
  assert.deepEqual(back.gcalSync, db.gcalSync);
  assert.deepEqual(back.icsFeeds, db.icsFeeds);
  assert.deepEqual(back.aiUsage, db.aiUsage);
  assert.deepEqual(back.aiKeyHealth, db.aiKeyHealth);
  assert.deepEqual(back.futureCollection, db.futureCollection);

  // backup { version: 2, db } restaurado como db.json não zera o banco
  const tmp2 = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-v217-env-"));
  t.after(() => { try { fs.rmSync(tmp2, { recursive: true, force: true }); } catch {} });
  fs.writeFileSync(path.join(tmp2, "db.json"), JSON.stringify({ version: 2, createdAt: Date.now(), db: { users: [{ id: "u9", email: "a@b.test" }], trips: [] } }));
  const st3 = createStorage({ dataDir: tmp2, dbFile: path.join(tmp2, "db.json"), emptyDb, preferredEngine: "json" });
  const restored = st3.load();
  st3.close();
  assert.equal(restored.users.length, 1);
  assert.equal(restored.users[0].id, "u9");
});

test("servidor: desligamento salva antes de fechar e trata exceções não capturadas", () => {
  const src = read("server/server.js");
  assert.match(src, /process\.on\("uncaughtException"/);
  assert.match(src, /process\.on\("unhandledRejection"/);
  assert.match(src, /function pipeFileSafe\(/);
  assert.doesNotMatch(src, /createReadStream\([^)]*\)\.pipe\(res\)/);
  assert.doesNotMatch(src, /\burlObj\b/);
  assert.match(src, /flag: "wx"/, ".master.key nunca é sobrescrito");
});

/* ---------------- API: auth, identidade e sessões ---------------- */

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => { const a = srv.address(); srv.close(() => resolve(a.port)); });
  });
}

test("API: e-mail, senha, personificação e QT privado", async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-v217-"));
  const port = await getFreePort();
  const base = `http://127.0.0.1:${port}`;
  const env = { ...process.env, SKIP_DOTENV: "1", PORT: String(port), HOST: "127.0.0.1", DATA_DIR: tmp, DISABLE_BACKGROUND_JOBS: "1",
    APP_BASE_URL: "", SMTP_HOST: "", SMTP_USER: "", SMTP_PASS: "", RESEND_API_KEY: "", ZIZA_TEST_MODE: "",
    SUPER_ADMIN_EMAILS: ROOT_ADMIN, MASTER_KEY: "test_master_key_32_chars_minimum_ok!!" };
  const child = spawn(process.execPath, [path.join(ROOT, "server", "server.js")], { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"] });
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
  const api = async (method, url, cookie, body) => {
    const r = await fetch(`${base}${url}`, {
      method,
      headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
    return { status: r.status, data: await r.json().catch(() => ({})), cookie: cookieOf(r) };
  };

  let r = await api("POST", "/api/auth/register", null, { name: "Root", email: ROOT_ADMIN, password: STRONG });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const admin = { cookie: r.cookie, id: r.data.user.id };
  r = await api("POST", "/api/auth/register", null, { name: "Ana", email: "ana.v217@example.test", password: STRONG });
  assert.equal(r.status, 201);
  const ana = { cookie: r.cookie, id: r.data.user.id };
  r = await api("POST", "/api/auth/register", null, { name: "Bia", email: "bia.v217@example.test", password: STRONG });
  assert.equal(r.status, 201);

  // C-05: QT só para o Super Admin, com os dados padrão vindos do servidor
  r = await api("GET", "/api/admin/qt-planning", ana.cookie);
  assert.equal(r.status, 403);
  r = await api("GET", "/api/admin/qt-planning", admin.cookie);
  assert.equal(r.status, 200);
  assert.ok(r.data.defaults?.DEFAULT_F5_ROSTER_2026?.length > 0);

  // C-15: senha gigante não chega ao scrypt
  const huge = "Aa1!" + "x".repeat(400);
  r = await api("POST", "/api/auth/register", null, { name: "Big", email: "big.v217@example.test", password: huge });
  assert.equal(r.status, 400);
  r = await api("POST", "/api/auth/login", null, { email: "ana.v217@example.test", password: huge });
  assert.equal(r.status, 401);

  // C-01: e-mail secundário sem envio configurado → nada de token na resposta
  r = await api("POST", "/api/profile/secondary-emails", ana.cookie, { email: "ana.alt.v217@example.test" });
  assert.equal(r.status, 503, JSON.stringify(r.data));
  assert.equal(r.data.verificationToken, undefined);
  assert.ok(!JSON.stringify(r.data).match(/[a-f0-9]{40,}/i), "nenhum token na resposta");

  // C-02: troca do e-mail principal exige senha atual, não colide e não é verificada sozinha
  r = await api("PUT", "/api/auth/profile", ana.cookie, { email: "ana.nova.v217@example.test" });
  assert.equal(r.status, 403);
  assert.equal(r.data.code, "PASSWORD_REQUIRED");
  r = await api("PUT", "/api/auth/profile", ana.cookie, { email: "ana.nova.v217@example.test", currentPassword: "Errada!2026x" });
  assert.equal(r.status, 403);
  assert.equal(r.data.code, "PASSWORD_INVALID");
  r = await api("PUT", "/api/auth/profile", ana.cookie, { email: "bia.v217@example.test", currentPassword: STRONG });
  assert.equal(r.status, 409, "e-mail de outra conta");
  r = await api("PUT", "/api/auth/profile", ana.cookie, { email: ROOT_ADMIN, currentPassword: STRONG });
  assert.equal(r.status, 409, "e-mail do Super Admin");
  r = await api("PUT", "/api/auth/profile", ana.cookie, { email: "ana.nova.v217@example.test", currentPassword: STRONG });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.emailVerificationRequired, true);
  // e-mail do Super Admin fica travado
  r = await api("PUT", "/api/auth/profile", admin.cookie, { email: "outro.root.v217@example.test", currentPassword: STRONG });
  assert.equal(r.status, 403);
  assert.equal(r.data.code, "SUPER_ADMIN_EMAIL_LOCKED");

  // A-04: dentro da personificação não se troca senha/e-mail nem se exclui a conta
  r = await api("POST", `/api/admin/users/${ana.id}/impersonate`, admin.cookie);
  assert.equal(r.status, 200);
  const imp = r.cookie;
  r = await api("POST", "/api/auth/password", imp, { currentPassword: STRONG, newPassword: "Nova!Senha2026x", confirmPassword: "Nova!Senha2026x" });
  assert.equal(r.status, 403);
  r = await api("PUT", "/api/auth/profile", imp, { email: "ana.hack.v217@example.test", currentPassword: STRONG });
  assert.equal(r.status, 403);
  r = await api("DELETE", "/api/me/account", imp, { password: STRONG, confirm: "EXCLUIR" });
  assert.equal(r.status, 403);
  // a sessão de suporte não aparece na lista da própria Ana
  r = await api("GET", "/api/auth/sessions", ana.cookie);
  assert.equal(r.status, 200);
  const sessions = r.data.sessions || [];
  assert.ok(sessions.length >= 1);
  assert.ok(sessions.every(s => !s.impersonatorId && !s.impersonated), "sessão de suporte escondida");
  assert.equal(sessions.length, 1);
});
