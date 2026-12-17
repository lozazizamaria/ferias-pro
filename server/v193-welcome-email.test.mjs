/* v193 — e-mail de boas-vindas: modelo com logo nos 7 idiomas, envio uma única vez por conta nova,
   chave liga/desliga no Cofre e o teste do Super Admin envia o próprio e-mail de boas-vindas.
   Sob `node --test` nada sai para a internet: o servidor só registra no log de e-mail (dry-run). */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const W = require("./welcome-email.js");

const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-v193-"));
const PORT = 3593;
const BASE = `http://127.0.0.1:${PORT}`;
const ROOT = "root-v193@example.test";
const PASS = "Senha!Forte2026x";
let proc = null;

async function api(pathname, { method = "GET", body, cookie, headers = {} } = {}) {
  const res = await fetch(`${BASE}${pathname}`, {
    method,
    headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data, cookie: (res.headers.get("set-cookie") || "").split(";")[0] };
}

function mailLog() {
  const dir = path.join(TMP_DIR, "logs", "mail");
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).flatMap(f => fs.readFileSync(path.join(dir, f), "utf8").trim().split("\n").filter(Boolean).map(l => JSON.parse(l)));
}
const welcomeEntries = () => mailLog().filter(e => String(e.transport).startsWith("dry-run:"));
const sleep = ms => new Promise(r => setTimeout(r, ms));

test.before(async () => {
  proc = spawn(process.execPath, ["server/server.js"], {
    cwd: process.cwd(),
    env: {
      ...process.env, SKIP_DOTENV: "1", PORT: String(PORT), HOST: "127.0.0.1", DATA_DIR: TMP_DIR,
      APP_BASE_URL: "https://zizaplan.com", WELCOME_REQUIRES_EMAIL_VERIFICATION: "0", WELCOME_EMAIL_DRY_RUN: "1",
      DISABLE_BACKGROUND_JOBS: "1", INBOUND_SMTP_PORT: "", SMTP_HOST: "", RESEND_API_KEY: "", GEMINI_API_KEY: "",
      SUPER_ADMIN_EMAILS: ROOT, MASTER_KEY: "test_master_key_32_chars_minimum_ok!!"
    },
    stdio: ["ignore", "pipe", "pipe"]
  });
  const start = Date.now();
  while (Date.now() - start < 15000) {
    try { if ((await fetch(`${BASE}/api/health`)).ok) return; } catch {}
    await sleep(150);
  }
  throw new Error("Servidor não subiu a tempo");
});

test.after(() => {
  try { proc && proc.kill(); } catch {}
  try { fs.rmSync(TMP_DIR, { recursive: true, force: true }); } catch {}
});

test("modelo: logo, botão, créditos e 7 idiomas sem emojis", () => {
  for (const lang of W.LANGS) {
    const m = W.buildWelcomeEmail({ name: "Ana Souza", lang, baseUrl: "https://zizaplan.com/", credits: 100 });
    assert.equal(m.lang, lang);
    assert.match(m.html, /<img src="https:\/\/zizaplan\.com\/icons\/icon-192\.png"/, `${lang}: logo`);
    assert.match(m.html, /href="https:\/\/zizaplan\.com\/"/, `${lang}: botão`);
    assert.match(m.html, /como-usar\.html/, `${lang}: guia`);
    assert.match(m.html, /100/, `${lang}: créditos`);
    assert.match(m.subject, /Ana/, `${lang}: assunto com o nome`);
    assert.ok(!/Souza/.test(m.subject), `${lang}: só o primeiro nome`);
    assert.equal(W.COPY[lang].steps.length, 4);
    assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(m.html + m.text), `${lang}: sem emojis`);
  }
  const x = W.buildWelcomeEmail({ name: "<script>x", lang: "pt-BR", baseUrl: "https://zizaplan.com", credits: 0 });
  assert.ok(!x.html.includes("<script>"), "nome escapado");
  assert.ok(!/créditos de IA/.test(x.html), "sem créditos, sem faixa de créditos");
  const t = W.buildWelcomeEmail({ name: "Ana", lang: "pt-BR", baseUrl: "https://zizaplan.com", test: true });
  assert.match(t.subject, /^\[Teste\] /);
  assert.match(t.html, /Super Admin/);
  assert.equal(W.langFromAcceptLanguage("de-DE,de;q=0.9,en;q=0.8"), "de");
  assert.equal(W.langFromAcceptLanguage("ja-JP"), "");
  assert.equal(W.normalizeLang("xx"), "pt-BR");
});

test("conta nova recebe as boas-vindas uma única vez, no idioma do app", async () => {
  const email = "nova-v193@example.test";
  const reg = await api("/api/auth/register", { method: "POST", body: { name: "Clara Lima", email, password: PASS }, headers: { "X-MyPlan-Lang": "es" } });
  assert.equal(reg.status, 201, JSON.stringify(reg.data));
  await sleep(300);
  let list = welcomeEntries().filter(e => /Clara/.test(e.subject));
  assert.equal(list.length, 1, "uma mensagem");
  assert.equal(list[0].transport, "dry-run:es");
  assert.match(list[0].subject, /Bienvenido a Ziza, Clara/);

  const login = await api("/api/auth/login", { method: "POST", body: { email, password: PASS } });
  assert.equal(login.status, 200);
  await sleep(200);
  list = welcomeEntries().filter(e => /Clara/.test(e.subject));
  assert.equal(list.length, 1, "login não repete as boas-vindas");
});

test("Super Admin: o teste envia as boas-vindas e a chave do Cofre desliga o envio automático", async () => {
  const reg = await api("/api/auth/register", { method: "POST", body: { name: "Root Admin", email: ROOT, password: PASS } });
  assert.equal(reg.status, 201, JSON.stringify(reg.data));
  const cookie = reg.cookie;

  const before = welcomeEntries().length;
  const r = await api("/api/admin/test-smtp", { method: "POST", cookie, body: { to: "destino-v193@example.test" }, headers: { "X-MyPlan-Lang": "pt-BR" } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.kind, "welcome");
  assert.equal(r.data.lang, "pt-BR");
  const last = welcomeEntries().slice(before);
  assert.ok(last.some(e => /^\[Teste\] Bem-vindo ao Ziza, Root!/.test(e.subject)), JSON.stringify(last));

  let s = await api("/api/admin/system-settings", { cookie });
  assert.equal(s.data.settings?.welcomeEmailEnabled ?? s.data.welcomeEmailEnabled, true);
  const put = await api("/api/admin/system-settings", { method: "PUT", cookie, body: { welcomeEmailEnabled: false } });
  assert.equal(put.status, 200, JSON.stringify(put.data));
  s = await api("/api/admin/system-settings", { cookie });
  assert.equal(s.data.settings?.welcomeEmailEnabled ?? s.data.welcomeEmailEnabled, false);

  const n0 = welcomeEntries().length;
  const other = await api("/api/auth/register", { method: "POST", body: { name: "Bruno Sem Email", email: "bruno-v193@example.test", password: PASS } });
  assert.equal(other.status, 201);
  await sleep(300);
  assert.equal(welcomeEntries().length, n0, "desligado no Cofre: nada é enviado");

  await api("/api/admin/system-settings", { method: "PUT", cookie, body: { welcomeEmailEnabled: true } });
});
