/* ==========================================================================
   v107 — Estúdio de Relatórios: blindagem da fonte "Planejamento QT F-39"
   nas rotas HTTP (/api/reports/*) e no módulo de interface.

   A fonte QT (source "qt") e a sub-aba "Relatório" só existem para o Super
   Admin principal em Modo Profissional: Admin Delegado, usuário comum e
   Modo Pessoal recebem 403 na API e nem veem a fonte na interface.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);
const Eng = require(path.join(ROOT_DIR, "app", "qt-planning-engine.js"));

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

async function waitForHealth(baseUrl, child, timeoutMs = 15000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (child.exitCode !== null) throw new Error(`Servidor encerrou com código ${child.exitCode}`);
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

async function api(baseUrl, pathname, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (opts.cookie) headers.Cookie = opts.cookie;
  let body = opts.body;
  if (body && typeof body === "object") {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(body);
  }
  const resp = await fetch(`${baseUrl}${pathname}`, { method: opts.method || "GET", headers, body });
  const buf = Buffer.from(await resp.arrayBuffer());
  let json = null;
  try { json = JSON.parse(buf.toString("utf8")); } catch {}
  return { resp, json, buf, setCookie: extractCookies(resp) };
}

function startServerInstance(tmpDir, port) {
  const child = spawn(process.execPath, [path.join(ROOT_DIR, "server", "server.js")], {
    cwd: ROOT_DIR,
    env: {
      ...process.env,
      WELCOME_REQUIRES_EMAIL_VERIFICATION: "0",
      SKIP_DOTENV: "1",
      PORT: String(port),
      HOST: "127.0.0.1",
      DATA_DIR: tmpDir,
      MASTER_KEY: "test_master_key_32_chars_minimum_ok!!"
    },
    stdio: ["ignore", "pipe", "pipe"]
  });
  const stop = async () => {
    if (child.exitCode === null) {
      child.kill("SIGTERM");
      await new Promise(resolve => {
        const timer = setTimeout(() => { try { child.kill("SIGKILL"); } catch {} resolve(); }, 4000);
        child.once("exit", () => { clearTimeout(timer); resolve(); });
      });
    }
  };
  return { child, stop };
}

const SPEC_BASE = {
  title: "Relatório de Teste v107",
  meta: { orgTop: "ÓRGÃO", orgUnit: "SETOR", docType: "PARECER", place: "Brasília", date: "2026-12-06" },
  blocks: [
    { kind: "heading", level: 1, text: "OBJETIVO" },
    { kind: "paragraph", text: "Parágrafo de teste do Estúdio de Relatórios." }
  ]
};

test("v107 — /api/reports/*: 401 sem autenticação em todas as rotas", async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-test-v107rep-401-"));
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const srv = startServerInstance(tmpDir, port);
  t.after(async () => {
    await srv.stop();
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  });
  await waitForHealth(baseUrl, srv.child);

  const a = await api(baseUrl, "/api/reports/generate-docx", { method: "POST", body: SPEC_BASE });
  assert.equal(a.resp.status, 401);
  const b = await api(baseUrl, "/api/reports/draft-ai", { method: "POST", body: { source: "free", sections: [{ id: "x", title: "X" }] } });
  assert.equal(b.resp.status, 401);
  const c = await api(baseUrl, "/api/reports/drafts");
  assert.equal(c.resp.status, 401);
  const d = await api(baseUrl, "/api/reports/drafts", { method: "PUT", body: { drafts: [] } });
  assert.equal(d.resp.status, 401);
});

test("v107 — fonte QT: 403 para usuário comum, Admin Delegado e qualquer e-mail que não o Super Admin", async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-test-v107rep-403-"));
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const srv = startServerInstance(tmpDir, port);
  t.after(async () => {
    await srv.stop();
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  });
  await waitForHealth(baseUrl, srv.child);

  const regSuper = await api(baseUrl, "/api/auth/register", {
    method: "POST",
    body: { name: "Super", email: "adelphi86@gmail.com", password: "Forte!Password2026" }
  });
  assert.equal(regSuper.resp.status, 201);
  const superCookie = regSuper.setCookie;

  const regUser = await api(baseUrl, "/api/auth/register", {
    method: "POST",
    body: { name: "Comum", email: "comum107@example.com", password: "Forte!Password2026" }
  });
  assert.equal(regUser.resp.status, 201);
  const userCookie = regUser.setCookie;

  const regDeleg = await api(baseUrl, "/api/auth/register", {
    method: "POST",
    body: { name: "Delegado", email: "deleg107@example.com", password: "Forte!Password2026" }
  });
  assert.equal(regDeleg.resp.status, 201);
  const delegCookie = regDeleg.setCookie;

  const mkDeleg = await api(baseUrl, "/api/admin/delegates", {
    method: "POST",
    cookie: superCookie,
    body: { email: "deleg107@example.com", action: "add" }
  });
  assert.equal(mkDeleg.resp.status, 200, "delegação criada");

  /* 1. Nem o usuário comum nem o Admin Delegado geram .docx da fonte QT. */
  for (const [who, ck] of [["comum", userCookie], ["delegado", delegCookie]]) {
    const docx = await api(baseUrl, "/api/reports/generate-docx", {
      method: "POST", cookie: ck, body: { ...SPEC_BASE, source: "qt" }
    });
    assert.equal(docx.resp.status, 403, `${who}: generate-docx source=qt bloqueado`);
    assert.equal(docx.buf.slice(0, 2).toString("utf8") === "PK", false, `${who}: nenhum byte de .docx vazou`);

    const ai = await api(baseUrl, "/api/reports/draft-ai", {
      method: "POST", cookie: ck, body: { source: "qt", sections: [{ id: "objetivo", title: "OBJETIVO" }] }
    });
    assert.equal(ai.resp.status, 403, `${who}: draft-ai source=qt bloqueado`);
    assert.equal(ai.json.ok, false);
  }

  /* 2. As demais fontes continuam abertas a qualquer usuário autenticado. */
  const free = await api(baseUrl, "/api/reports/generate-docx", {
    method: "POST", cookie: userCookie, body: { ...SPEC_BASE, source: "free" }
  });
  assert.equal(free.resp.status, 200, "fonte livre liberada ao usuário comum");
  assert.equal(free.buf.slice(0, 2).toString("utf8"), "PK", "ZIP OpenXML válido");
  assert.match(free.resp.headers.get("content-type") || "", /wordprocessingml\.document/);
  assert.match(free.resp.headers.get("content-disposition") || "", /^attachment;/);

  /* 3. O Super Admin gera a fonte QT normalmente. */
  const qtOk = await api(baseUrl, "/api/reports/generate-docx", {
    method: "POST", cookie: superCookie, body: { ...SPEC_BASE, source: "qt" }
  });
  assert.equal(qtOk.resp.status, 200, "Super Admin libera a fonte QT");
  assert.equal(qtOk.buf.slice(0, 2).toString("utf8"), "PK");

  /* 4. Sem seções não há documento. */
  const vazio = await api(baseUrl, "/api/reports/generate-docx", {
    method: "POST", cookie: superCookie, body: { title: "Vazio", source: "free", blocks: [] }
  });
  assert.equal(vazio.resp.status, 400);

  /* 5. Rascunhos: ida e volta por usuário, sem vazar entre contas. */
  const put = await api(baseUrl, "/api/reports/drafts", {
    method: "PUT", cookie: userCookie, body: { drafts: [{ id: "d1", name: "Modelo A", state: { source: "free" } }] }
  });
  assert.equal(put.resp.status, 200);
  assert.equal(put.json.drafts.length, 1);

  const getMine = await api(baseUrl, "/api/reports/drafts", { cookie: userCookie });
  assert.equal(getMine.json.drafts[0].name, "Modelo A");

  const getOther = await api(baseUrl, "/api/reports/drafts", { cookie: delegCookie });
  assert.equal(getOther.resp.status, 200);
  assert.deepEqual(getOther.json.drafts, [], "rascunhos não vazam entre usuários");
});

/* ==========================================================================
   Blindagem na interface: a fonte QT nem aparece na lista de fontes fora do
   Super Admin em Modo Profissional, e o estado nunca fica preso nela.
   ========================================================================== */
function loadStudio({ email, mode, superAdmin = false, isServer = true }) {
  const code = fs.readFileSync(path.join(ROOT_DIR, "app", "report-studio.js"), "utf8");
  const store = {};
  const win = {
    MyPlanQtPlanningEngine: Eng,
    FeriasApi: {
      getUser: () => (email ? { email, name: "Teste", isSuperAdmin: superAdmin === true } : null),
      isServer: () => isServer
    },
    localStorage: {
      getItem: (k) => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: (k) => { delete store[k]; }
    }
  };
  const doc = {
    documentElement: { getAttribute: (a) => (a === "data-mode" ? mode : null) },
    querySelector: () => null,
    getElementById: () => null,
    createElement: () => ({ style: {}, setAttribute() {}, appendChild() {} })
  };
  win.window = win;
  win.document = doc;
  win.navigator = { language: "pt-BR" };
  vm.createContext(win);
  vm.runInContext(code, win, { filename: "report-studio.js" });
  return win.MyPlanReportStudio;
}

test("v107 — interface: a fonte QT só existe para o Super Admin em Modo Profissional", () => {
  const SUPER = "adelphi86@gmail.com";
  const hasQt = (studio) => studio.availableSources().some(s => s.id === "qt");

  const ok = loadStudio({ email: SUPER, mode: "professional", superAdmin: true });
  assert.equal(hasQt(ok), true, "Super Admin + Profissional: fonte QT disponível");

  for (const cfg of [
    { email: SUPER, mode: "personal", superAdmin: true, why: "Super Admin em Modo Pessoal" },
    { email: "comum107@example.com", mode: "professional", why: "usuário comum em Profissional" },
    { email: "comum107@example.com", mode: "personal", why: "usuário comum em Pessoal" },
    { email: "", mode: "professional", why: "sem usuário autenticado" },
    { email: SUPER, mode: "professional", superAdmin: true, isServer: false, why: "modo local (sem servidor)" }
  ]) {
    const studio = loadStudio(cfg);
    assert.equal(hasQt(studio), false, `${cfg.why}: fonte QT ausente`);
    /* Mesmo forçando o estado, a blindagem derruba a fonte para "free". */
    studio._state().source = "qt";
    studio._enforceSourceGuard();
    assert.equal(studio._state().source, "free", `${cfg.why}: estado forçado volta para 'free'`);
  }

  /* No Super Admin a fonte forçada permanece. */
  const okAgain = loadStudio({ email: SUPER, mode: "professional", superAdmin: true });
  okAgain._state().source = "qt";
  okAgain._enforceSourceGuard();
  assert.equal(okAgain._state().source, "qt");
});

test("v107 — a sub-aba 'Relatório' do QT F-39 herda a mesma blindagem do módulo", () => {
  const f39 = fs.readFileSync(path.join(ROOT_DIR, "app", "qt-planning-f39.js"), "utf8");
  assert.ok(/canAccessQtModule/.test(f39), "o módulo QT valida canAccessQtModule antes de renderizar");
  assert.ok(/mountReportStudio/.test(f39), "a sub-aba monta o Estúdio de Relatórios");
  assert.ok(/lockSource:\s*true/.test(f39), "a sub-aba trava a fonte no QT");

  /* Modo Pessoal e usuário comum não acessam o módulo QT em nenhuma hipótese. */
  const sup = { email: "adelphi86@gmail.com", isSuperAdmin: true };
  assert.equal(Eng.canAccessQtModule(sup, "professional"), true);
  assert.equal(Eng.canAccessQtModule(sup, "personal"), false);
  assert.equal(Eng.canAccessQtModule({ email: "x@y.com" }, "professional"), false);
  assert.equal(Eng.canAccessQtModule({ email: "x@y.com", isSuperAdmin: false }, "professional"), false);
  assert.equal(Eng.canAccessQtModule({ email: "x@y.com" }, "personal"), false);
  assert.equal(Eng.canAccessQtModule(null, "professional"), false);
});
