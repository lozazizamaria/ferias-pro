/* ==========================================================================
   v138 — Visual "Nova": landing pública, menu "Todas as funções",
   WhatsApp em destaque, passo a passo da conexão e migração reversível.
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
const pkg = JSON.parse(read("package.json"));
const VER = pkg.version.split(".")[0];
const LOCALES = ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"];
const get = (o, k) => k.split(".").reduce((c, p) => (c && typeof c === "object" ? c[p] : undefined), o);
const flat = (o, pre = "") => Object.entries(o || {}).flatMap(([k, v]) => (v && typeof v === "object" ? flat(v, `${pre}${k}.`) : [`${pre}${k}`]));
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}]/u;

test("index.html: Nova é o padrão, CSS/JS com a versão atual e landing com âncoras", () => {
  const html = read("app/index.html");
  assert.match(html, /<html[^>]*data-ui-style="nova"/);
  assert.ok(html.includes(`nova.css?v=${VER}`), "nova.css com versão");
  assert.ok(html.includes(`nova.js?v=${VER}`), "nova.js com versão");
  assert.match(html, /id="authView" class="auth-view nv-landing"/);
  for (const id of ["nvLandNav", "nvAuthBox", "nvWhats", "nvNotify", "nvFeatures", "nvHow", "nvModes", "nvTrust"]) {
    assert.ok(html.includes(`id="${id}"`), `âncora ${id}`);
  }
  // o formulário de acesso original continua intacto dentro da landing
  for (const id of ["authLoginPanel", "authModeTabs", "authForm", "forgotBox", "resetBox", "authLangBtn", "authThemeBtn"]) {
    assert.ok(html.includes(`id="${id}"`), `id preservado: ${id}`);
  }
  const start = html.indexOf('id="authView"');
  const end = html.indexOf("<!-- APLICATIVO PRINCIPAL -->");
  assert.ok(start > 0 && end > start);
  assert.doesNotMatch(html.slice(start, end), EMOJI, "landing sem emojis");
});

test("service worker: cache v138 e Nova no pré-cache", () => {
  const sw = read("app/sw.js");
  assert.ok(sw.includes(`const CACHE = "my-plan-v${VER}"`));
  assert.ok(sw.includes(`"/nova.css?v=${VER}"`));
  assert.ok(sw.includes(`"/nova.js?v=${VER}"`));
  assert.ok(read("app/shared-utils.js").includes(`const APP_ASSET_VER = "${VER}"`));
});

test("traduções: landing, menu e passo a passo nos 7 idiomas", () => {
  const html = read("app/index.html");
  const landingKeys = [...new Set([...html.matchAll(/data-i18n="(nvl\.[A-Za-z0-9]+)"/g)].map(m => m[1]))];
  assert.ok(landingKeys.length > 100, "landing traduzível");
  const pt = JSON.parse(read("app/locales/pt-BR.json"));
  const ref = [...flat(pt.nova, "nova."), ...flat(pt.nvl, "nvl."), ...flat(pt.wa?.step, "wa.step.")];
  for (const k of landingKeys) assert.ok(ref.includes(k), `pt-BR tem ${k}`);
  for (const k of ["nova.launch", "nova.wa.ctaOff", "nova.restoreBtn", "wa.step.s1t", "wa.step.q4t", "appearance.styles.nova.name", "appearance.styles.default.name"]) {
    assert.ok(get(pt, k), `pt-BR tem ${k}`);
  }
  for (const lang of LOCALES) {
    const d = JSON.parse(read(`app/locales/${lang}.json`));
    for (const k of [...ref, "appearance.styles.nova.name", "appearance.styles.nova.desc", "appearance.styles.default.name", "appearance.styles.default.desc"]) {
      const v = get(d, k);
      assert.equal(typeof v, "string", `${lang}: ${k}`);
      assert.ok(v.trim().length > 0, `${lang}: ${k} vazio`);
    }
  }
  assert.equal(get(JSON.parse(read("app/locales/en-US.json")), "nova.launch"), "All features");
});

test("nova.js e nova.css: sem emojis, ícones outline 1.75 e hook do menu do celular", () => {
  const js = read("app/nova.js");
  const css = read("app/nova.css");
  assert.doesNotMatch(js, EMOJI);
  assert.doesNotMatch(css, EMOJI);
  assert.ok(js.includes('stroke-width="1.75"'));
  assert.ok(js.includes("root.MyPlanNova = {"));
  assert.ok(read("app/mobile-shell.js").includes("window.MyPlanNova?.decorateSheet?.(dlg)"));
  // a pele do app inteira fica escopada no estilo Nova; "Clássico" continua intacto
  assert.ok(css.includes('html[data-ui-style="nova"] {'));
  assert.ok(css.includes("grid-template-columns: minmax(0, 1fr)"));
});

test("Copiloto WhatsApp: passo a passo em 3 etapas e QR em 4 etapas", () => {
  const wa = read("app/whatsapp-copilot.js");
  assert.ok(wa.includes("function linkSteps(cur)"));
  assert.ok(wa.includes("html += linkSteps(1);"), "número: passo 1");
  assert.ok(wa.includes("html += linkSteps(2);"), "código enviado: passo 2");
  assert.ok(wa.includes("examplesHtml()"), "vinculado: exemplos de mensagens");
  assert.ok(wa.includes('"wa.step.q4t"'), "QR: passo 4");
  assert.ok(!wa.includes('<ol class="wa-steps small">'), "lista antiga substituída");
});

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => { const a = srv.address(); srv.close(() => resolve(a.port)); });
  });
}

test("API: aceita estilo Nova e guarda o visual anterior (sanitizado)", async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-v138-"));
  const port = await getFreePort();
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(ROOT, "server", "server.js")], {
    cwd: ROOT,
    env: { ...process.env, SKIP_DOTENV: "1", PORT: String(port), HOST: "127.0.0.1", DATA_DIR: tmp, MASTER_KEY: "test_master_key_32_chars_minimum_ok!!" },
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
  const reg = await fetch(`${base}/api/auth/register`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Nova Teste", email: "nova.v138@example.com", password: "Forte!Password2026" })
  });
  assert.equal(reg.status, 201);
  const cookie = (reg.headers.getSetCookie?.() || [reg.headers.get("set-cookie")]).map(c => String(c).split(";")[0]).join("; ");

  const put = await fetch(`${base}/api/auth/preferences`, {
    method: "PUT", headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({
      appearance: {
        personal: { uiStyle: "nova", paletteId: "default" },
        professional: { uiStyle: "nova", paletteId: "default" },
        novaV1: true,
        preNova: { personal: { uiStyle: "default", paletteId: "default" }, professional: { uiStyle: "Organic-Bento", paletteId: "<script>" } }
      }
    })
  });
  assert.equal(put.status, 200);
  const me = await (await fetch(`${base}/api/auth/me`, { headers: { Cookie: cookie } })).json();
  const ap = me.user.appearance;
  assert.equal(ap.personal.uiStyle, "nova");
  assert.equal(ap.professional.uiStyle, "nova");
  assert.equal(ap.novaV1, true);
  assert.deepEqual(ap.preNova.professional, { uiStyle: "organic-bento", paletteId: "default" }, "valores sanitizados");
  assert.deepEqual(ap.preNova.personal, { uiStyle: "default", paletteId: "default" });

  // voltar ao visual anterior: estilo antigo aceito e a migração não se repete
  const back = await fetch(`${base}/api/auth/preferences`, {
    method: "PUT", headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ appearance: { personal: { uiStyle: "default" }, professional: { uiStyle: "organic-bento" }, novaV1: true } })
  });
  assert.equal(back.status, 200);
  const me2 = await (await fetch(`${base}/api/auth/me`, { headers: { Cookie: cookie } })).json();
  assert.equal(me2.user.appearance.personal.uiStyle, "default");
  assert.equal(me2.user.appearance.professional.uiStyle, "organic-bento");
  assert.equal(me2.user.appearance.novaV1, true);
  assert.equal(me2.user.appearance.preNova.professional.uiStyle, "organic-bento", "visual anterior preservado");
});
