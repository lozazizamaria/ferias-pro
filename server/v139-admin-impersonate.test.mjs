/* ==========================================================================
   v139 — Super Admin: edição completa do perfil de qualquer usuário e
   "entrar como usuário" (personificação com volta), exportações do WhatsApp
   (Gantt, calendário mensal, filtros; anual sem dias por padrão).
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
const ROOT = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const LOCALES = ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"];
const ROOT_ADMIN = "root.v139@example.test";

test("i18n: bloco ape completo nos 7 idiomas, sem emojis", () => {
  const base = Object.keys(JSON.parse(read("app/locales/pt-BR.json")).ape);
  assert.ok(base.length > 40);
  for (const l of LOCALES) {
    const ape = JSON.parse(read(`app/locales/${l}.json`)).ape;
    assert.deepEqual(Object.keys(ape), base, `${l}: mesmas chaves`);
    for (const [k, v] of Object.entries(ape)) {
      assert.ok(String(v).trim(), `${l}.ape.${k} vazio`);
      assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(v), `${l}.ape.${k} com emoji`);
    }
  }
  const html = read("app/index.html");
  const ver = JSON.parse(read("package.json")).version.split(".")[0];
  assert.ok(html.includes(`admin-profile-edit.js?v=${ver}`));
  assert.ok(read("app/sw.js").includes(`"/admin-profile-edit.js?v=${ver}"`));
});

test("wa-exports: anual só com semanas por padrão, Gantt, mensal e filtros", () => {
  const X = require("./wa-exports.js");
  const trip = { id: "t", mode: "personal", data: { title: "Férias", mode: "personal", personalColumns: [{ id: "c1", title: "Ideias" }],
    params: { personalAnnualShowDays: true }, activities: [
      { id: "a", name: "Voo GRU", type: "Voo", start: "2026-12-10", end: "2026-12-10", startTime: "08:00", personalColId: "c1", tags: ["sp"], assignee: "Ana" },
      { id: "b", name: "Hotel Lisboa", type: "Hospedagem", start: "2026-12-10", end: "2026-12-20", progress: 40 },
      { id: "c", name: "Feito", type: "Outro", start: "2026-11-01", end: "2026-11-03", completed: true }
    ] } };
  const nowMs = Date.parse("2026-12-12T12:00:00Z");
  const annual = X.annualSvg(trip, { year: 2026, nowMs });
  assert.ok(!/font-size="8\.5"/.test(annual.svg), "sem números de dias por padrão");
  assert.ok(/font-size="8\.5"/.test(X.annualSvg(trip, { year: 2026, nowMs, showDays: true }).svg), "dias quando pedido");
  const g = X.ganttSvg(trip, { nowMs, filter: { status: "open" }, filterLabel: "open" });
  assert.equal(g.events, 2);
  assert.match(g.svg, /Hotel Lisboa/);
  assert.ok(!/>Feito</.test(g.svg));
  const m = X.monthSvg(trip, { nowMs, lang: "pt-BR", filter: { types: ["voo"] } });
  assert.equal(m.events, 1);
  assert.match(m.svg, /Voo GRU/);
  assert.equal(X.filterCards(trip, { lists: ["ideias"] }, nowMs).length, 1);
  assert.equal(X.filterCards(trip, { assignee: "ana" }, nowMs).length, 1);
  assert.equal(X.filterCards(trip, { query: "lisboa" }, nowMs).length, 1);
  assert.equal(X.filterCards(trip, { status: "done" }, nowMs).length, 1);
  assert.equal(X.cardsCsv(trip, { filter: { tags: ["sp"] } }).rows, 1);
});

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => { const a = srv.address(); srv.close(() => resolve(a.port)); });
  });
}

test("API: Super Admin edita perfil completo e entra como usuário (e volta)", async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-v139-"));
  const port = await getFreePort();
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(ROOT, "server", "server.js")], {
    cwd: ROOT,
    env: { ...process.env, SKIP_DOTENV: "1", PORT: String(port), HOST: "127.0.0.1", DATA_DIR: tmp, DISABLE_BACKGROUND_JOBS: "1",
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
  const api = async (method, url, cookie, body) => {
    const r = await fetch(`${base}${url}`, { method, headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, data: await r.json().catch(() => ({})), cookie: cookieOf(r) };
  };
  const reg = async (name, email) => {
    const r = await api("POST", "/api/auth/register", null, { name, email, password: "Forte!Password2026" });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    return { cookie: r.cookie, id: r.data.user.id };
  };
  const admin = await reg("Root", ROOT_ADMIN);
  const user = await reg("Maria Souza", "maria.v139@example.test");
  const other = await reg("Outro", "outro.v139@example.test");

  // usuário comum não pode editar nem entrar como outro
  let r = await api("PUT", `/api/admin/users/${other.id}/profile`, user.cookie, { name: "X" });
  assert.equal(r.status, 403);
  r = await api("POST", `/api/admin/users/${other.id}/impersonate`, user.cookie);
  assert.equal(r.status, 403);

  // edição completa
  r = await api("PUT", `/api/admin/users/${user.id}/profile`, admin.cookie, {
    name: "Maria S. Souza", nickname: "Mari", militaryRank: "1º Tenente", militaryWarName: "Souza", militaryOrg: "BASP",
    timezone: "America/Manaus", city: "Brasília", state: "df", i18n: { lang: "es", firstDayOfWeek: "1", militaryProfile: true }
  });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.profile.name, "Maria S. Souza");
  assert.equal(r.data.profile.militaryRank, "1º Tenente");
  assert.equal(r.data.profile.timezone, "America/Manaus");
  assert.equal(r.data.profile.state, "DF");
  assert.equal(r.data.profile.i18n.lang, "es");
  assert.equal(r.data.profile.notify.linked, false);
  r = await api("PUT", `/api/admin/users/${user.id}/profile`, admin.cookie, { timezone: "Mars/Olympus" });
  assert.equal(r.status, 400);
  r = await api("PUT", `/api/admin/users/${user.id}/profile`, admin.cookie, { newPassword: "fraca" });
  assert.equal(r.status, 400);
  r = await api("GET", `/api/admin/users/${user.id}/profile`, admin.cookie);
  assert.equal(r.data.profile.militaryWarName, "Souza");

  // o próprio usuário vê os campos novos e pode editá-los
  r = await api("PUT", "/api/auth/profile", user.cookie, { militaryOrg: "GAP-BR" });
  assert.equal(r.status, 200);
  assert.equal(r.data.user.militaryOrg, "GAP-BR");

  // entrar como usuário
  r = await api("POST", `/api/admin/users/${user.id}/impersonate`, admin.cookie);
  assert.equal(r.status, 200);
  const impCookie = r.cookie;
  assert.ok(impCookie.includes("fp_sid="));
  r = await api("GET", "/api/auth/me", impCookie);
  assert.equal(r.data.user.id, user.id);
  assert.equal(r.data.user.impersonatedBy.id, admin.id);
  // dentro da personificação não dá para usar rotas do Super Admin
  r = await api("PUT", `/api/admin/users/${other.id}/profile`, impCookie, { name: "X" });
  assert.equal(r.status, 403);
  // sessão do admin original continua válida
  r = await api("GET", "/api/auth/me", admin.cookie);
  assert.equal(r.data.user.id, admin.id);
  assert.equal(r.data.user.impersonatedBy, undefined);
  // voltar
  r = await api("POST", "/api/auth/impersonate/stop", impCookie);
  assert.equal(r.status, 200);
  assert.equal(r.data.user.id, admin.id);
  const back = await api("GET", "/api/auth/me", r.cookie);
  assert.equal(back.data.user.id, admin.id);
  r = await api("GET", "/api/auth/me", impCookie);
  assert.equal(r.status, 401, "sessão personificada encerrada");
  // sessão comum não pode "voltar"
  r = await api("POST", "/api/auth/impersonate/stop", user.cookie);
  assert.equal(r.status, 400);
});
