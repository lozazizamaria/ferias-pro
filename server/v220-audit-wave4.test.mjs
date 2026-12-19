/* ==========================================================================
   v220 — Auditoria, Onda 4: performance PWA (defer + módulos sob demanda),
   pré-cache resiliente, UX mobile, 7 idiomas, CSP/CSRF/cookies, LGPD do
   Admin Delegado, revogação de sessão, WebP em OOXML e higiene do repositório.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const LOCALES = ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"];
const ROOT_ADMIN = "root.v220@example.test";

function loadSharedUtils() {
  const win = {};
  const mod = { exports: {} };
  const fn = new Function("window", "self", "globalThis", "module", read("app/shared-utils.js") + "\n;return (window.MyPlanUtils || (module.exports || {}));");
  const u = fn(win, win, {}, mod);
  return u && u.safeSheetCell ? u : mod.exports;
}

function flat(obj, prefix = "", out = {}) {
  for (const [k, v] of Object.entries(obj || {})) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) flat(v, key, out);
    else out[key] = v;
  }
  return out;
}

/* ------------------------------ Performance & PWA ------------------------------ */
test("A-25: todos os scripts externos do index.html usam defer, na mesma ordem de antes", () => {
  const html = read("app/index.html");
  const tags = [...html.matchAll(/<script\s+src="([^"]+)"([^>]*)><\/script>/g)];
  assert.ok(tags.length >= 40, `scripts encontrados: ${tags.length}`);
  for (const [, src, attrs] of tags) assert.match(attrs, /\bdefer\b/, `${src} sem defer`);
  const pos = name => html.indexOf(`src="${name}?v=`);
  // a ordem de inicialização é preservada: utilitários → i18n → API → app → módulos que dependem do app
  assert.ok(pos("shared-utils.js") > -1 && pos("shared-utils.js") < pos("api.js"));
  assert.ok(pos("i18n.js") > -1 && pos("i18n.js") < pos("app.js"));
  assert.ok(pos("api.js") < pos("app.js"));
  assert.ok(pos("app.js") < pos("desktop-sidebar.js"));
  assert.ok(pos("api.js") < pos("billing.js"));
});

test("A-25: módulos exclusivos do Super Admin saem do carregamento inicial e abrem sob demanda", () => {
  const html = read("app/index.html");
  for (const f of ["qt-planning-engine.js", "qt-planning-f39.js", "billing-admin.js", "brand-admin.js", "ziza-look-admin.js"]) {
    assert.ok(!html.includes(`src="${f}?v=`), `${f} ainda no HTML`);
  }
  const su = read("app/shared-utils.js");
  assert.match(su, /qtEngine: \["qt-planning-engine\.js", "MyPlanQtPlanningEngine"\]/);
  assert.match(su, /qtF39: \["qt-planning-f39\.js", "MyPlanQtF39"\]/);
  assert.match(su, /billingAdmin: \["billing-admin\.js", "MyPlanBillingAdmin"\]/);
  assert.match(su, /brandAdmin: \["brand-admin\.js", "MyPlanBrandAdmin"\]/);
  assert.match(su, /zizaLookAdmin: \["ziza-look-admin\.js", "MyPlanZizaLookAdmin"\]/);
  const app = read("app/app.js");
  assert.match(app, /function lazyAdminModule\(/);
  assert.match(app, /function ensureQtModules\(/);
  assert.match(app, /ensureQtModules\(\)\.then\(ok => \{ if \(ok\) window\.MyPlanQtF39\?\.mountAndRender\?\.\(\); \}\)/);
  // os globais continuam com o mesmo nome (retrocompatibilidade)
  assert.match(read("app/billing-admin.js"), /MyPlanBillingAdmin/);
  assert.match(read("app/ziza-look-admin.js"), /MyPlanZizaLookAdmin/);
});

test("A-25: Service Worker — novos arquivos no SHELL, pré-cache em lotes e fallback ignoreSearch", () => {
  const sw = read("app/sw.js");
  const ver = JSON.parse(read("package.json")).version.split(".")[0];
  assert.ok(sw.includes(`const CACHE = "my-plan-v${ver}"`));
  assert.ok(sw.includes(`const DATA_CACHE = "my-plan-data-v${ver}"`));
  for (const f of ["/card-merge-ui.js", "/project-merge.js", "/trello-import.js", "/icons/apple-touch-icon.png"]) {
    assert.ok(sw.includes(`"${f}?v=${ver}"`), f);
    const disk = path.join(ROOT, "app", f.slice(1));
    assert.ok(fs.existsSync(disk), `arquivo existe: ${f}`);
  }
  assert.match(sw, /Promise\.allSettled\(batch\.map\(url => cache\.add\(url\)\)\)/);
  assert.match(sw, /event\.waitUntil\(precacheShell\(\)\.catch\(\(\) => \{\}\)\)/);
  assert.ok(!/c\.addAll\(SHELL\)/.test(sw), "addAll derrubava o pré-cache inteiro com 1 arquivo ausente");
  assert.match(sw, /url\.pathname\.startsWith\("\/locales\/"\) \|\| url\.pathname\.startsWith\("\/icons\/"\)/);
  assert.match(sw, /caches\.match\(request, \{ ignoreSearch: true \}\)/);
  // mutações e downloads continuam fora do cache
  assert.match(sw, /if \(request\.method !== "GET"\) return;/);
  assert.ok(sw.includes('url.pathname.includes("/attachments/")'));
  // todo arquivo listado no SHELL existe no disco
  const shell = [...sw.slice(sw.indexOf("const SHELL"), sw.indexOf("];")).matchAll(/"([^"]+)"/g)].map(m => m[1].split("?")[0]);
  for (const p of shell) {
    if (p === "/") continue;
    assert.ok(fs.existsSync(path.join(ROOT, "app", p.slice(1))), `SHELL aponta para arquivo inexistente: ${p}`);
  }
});

test("v220: cache-busting coerente em index, como-usar, sw, manifesto, i18n e shared-utils", () => {
  const ver = JSON.parse(read("package.json")).version.split(".")[0];
  assert.equal(ver, "220");
  for (const f of ["app/index.html", "app/como-usar.html", "app/sw.js", "app/manifest.webmanifest"]) {
    const s = read(f);
    assert.ok(s.includes(`v=${ver}`), f);
    assert.ok(!/\?v=219\b/.test(s), `${f} ainda com v=219`);
  }
  assert.ok(read("app/i18n.js").includes(`const ASSET_VER = "${ver}"`));
  assert.ok(read("app/shared-utils.js").includes(`const APP_ASSET_VER = "${ver}"`));
  assert.ok(read("package.json").includes("server/v220-audit-wave4.test.mjs"));
});

/* --------------------------------- UX mobile --------------------------------- */
test("A-26 / M-05: inputs com 16px no celular, FAB do chat some com teclado aberto, grids protegidos", () => {
  const css = read("app/styles.css");
  assert.match(css, /@media \(max-width: 768px\) \{\s*input:not\(\[type="checkbox"\]\)[^{]*select,\s*textarea \{ font-size: 16px !important; \}/);
  const chatCss = read("app/ai-chat.css");
  assert.match(chatCss, /html\.kb-open \.zc-fab,\s*html\.kb-open \.ai-chat-fab \{ display: none !important; \}/);
  assert.ok(read("app/ai-chat.js").includes('fab.className = "zc-fab ai-chat-fab"'));
  assert.ok(read("app/mobile-shell.js").includes('classList.toggle("kb-open", open)'), "kb-open continua vindo do mobile-shell");
  // nenhum grid auto-fill/auto-fit com mínimo fixo que estoure telas estreitas
  for (const f of fs.readdirSync(path.join(ROOT, "app")).filter(n => n.endsWith(".css"))) {
    const s = read(`app/${f}`);
    const bad = s.match(/repeat\(auto-f(?:ill|it), minmax\(\d+px, 1fr\)\)/g);
    assert.equal(bad, null, `${f}: ${bad}`);
  }
  assert.match(css, /\.kpis > \*, \.cal-sync-stats > \*/);
});

test("M-05: popover + Nova Dependência do Gantt tem busca e texto explicativo nos 7 idiomas", () => {
  const js = read("app/pm-deps.js");
  assert.ok(js.includes("data-pm-new-search"));
  assert.ok(js.includes('t("pm.deps.newLinkHint"'));
  assert.ok(js.includes('t("pm.deps.searchCards"'));
  assert.match(js, /opt\.hidden = !show;/);
  assert.match(js, /const show = !q \|\| opt\.selected \|\| fold\(opt\.textContent\)\.includes\(q\);/);
  assert.match(read("app/pm.css"), /\.pm-newdep-search \{ width: 100%; min-width: 0;/);
  for (const l of LOCALES) {
    const d = JSON.parse(read(`app/locales/${l}.json`));
    assert.ok(String(d.pm?.deps?.newLinkHint || "").length > 20, `${l} newLinkHint`);
    assert.ok(String(d.pm?.deps?.searchCards || "").length > 3, `${l} searchCards`);
  }
});

/* -------------------------------- 7 idiomas -------------------------------- */
test("B-01: 100% de paridade de chaves nos 7 idiomas e {week} alinhado no zh-CN", () => {
  const base = flat(JSON.parse(read("app/locales/pt-BR.json")));
  const baseKeys = Object.keys(base).sort();
  for (const l of LOCALES.slice(1)) {
    const keys = Object.keys(flat(JSON.parse(read(`app/locales/${l}.json`)))).sort();
    assert.deepEqual(keys, baseKeys, `${l}: chaves divergentes`);
  }
  const zh = flat(JSON.parse(read("app/locales/zh-CN.json")));
  assert.ok(!zh["gantt.weekFull"].includes("{week}"), "gantt.weekFull não interpola {week} no pt-BR");
  assert.equal(flat(JSON.parse(read("app/locales/it.json")))["bizagi.tpl.builtin"], "Predefinito");
  // placeholders {x} iguais em todos os idiomas para as chaves de semana
  for (const k of ["gantt.weekOfYear", "gantt.weekRange"]) {
    const want = (base[k].match(/\{\w+\}/g) || []).sort().join();
    for (const l of LOCALES.slice(1)) {
      const v = flat(JSON.parse(read(`app/locales/${l}.json`)))[k];
      assert.equal((v.match(/\{\w+\}/g) || []).sort().join(), want, `${l} ${k}`);
    }
  }
});

/* ------------------------- Frontend: planilhas e OOXML ------------------------- */
test("M-12: safeSheetCell neutraliza fórmulas e é usado pelas exportações .xlsx", () => {
  const U = loadSharedUtils();
  assert.equal(U.safeSheetCell('=HYPERLINK("http://x","Clique")'), `'=HYPERLINK("http://x","Clique")`);
  assert.equal(U.safeSheetCell("+5511999"), "'+5511999");
  assert.equal(U.safeSheetCell("-1"), "'-1");
  assert.equal(U.safeSheetCell("@SUM(A1)"), "'@SUM(A1)");
  assert.equal(U.safeSheetCell("\tcmd"), "'\tcmd");
  assert.equal(U.safeSheetCell("Lisboa"), "Lisboa");
  assert.equal(U.safeSheetCell(42), 42);
  assert.equal(U.safeSheetCell(null), null);
  assert.deepEqual(U.safeSheetRows([{ a: "=1+1", b: 2 }]), [{ a: "'=1+1", b: 2 }]);
  assert.deepEqual(U.safeSheetRows([["=x", "ok"]]), [["'=x", "ok"]]);
  assert.match(read("app/app.js"), /if \(window\.MyPlanUtils\?\.safeSheetCell\) return window\.MyPlanUtils\.safeSheetCell\(val\);/);
  const pro = read("app/pro.js");
  assert.equal((pro.match(/core\.sanitizeSheetRows \|\| window\.MyPlanUtils\?\.safeSheetRows \|\| \(x => x\)/g) || []).length, 2);
});

test("B-04: imagens WebP viram PNG antes dos geradores .docx/.pptx", async () => {
  const U = loadSharedUtils();
  assert.equal(typeof U.convertWebpImagesForOoxml, "function");
  // sem DOM (Node) a conversão devolve o próprio valor — nunca quebra a exportação
  const payload = { slides: [{ img: "data:image/webp;base64,AAAA" }], logo: "data:image/png;base64,BBBB" };
  const out = await U.convertWebpImagesForOoxml(payload);
  assert.equal(out.logo, "data:image/png;base64,BBBB");
  assert.equal(out.slides[0].img, "data:image/webp;base64,AAAA");
  assert.match(read("app/api.js"), /await window\.MyPlanUtils\.convertWebpImagesForOoxml\(payload\)/);
  assert.match(read("app/card-presentation.js"), /convertWebpImagesForOoxml\?\.\(deckPayload\)/);
  assert.match(read("app/card-presentation.js"), /slides: JSON\.parse\(JSON\.stringify\(currentSlides\)\)/, "cópia: o estado da apresentação não muda");
  assert.match(read("app/report-studio.js"), /convertWebpImagesForOoxml\?\.\(spec\)/);
});

/* ----------------------------- Servidor (estático) ----------------------------- */
test("B-02..B-06: CSP sem https: genérico, cookie tolerante, CSRF sem X-Forwarded-Host, GCM 16 bytes", () => {
  const s = read("server/server.js");
  const csp = s.slice(s.indexOf('"Content-Security-Policy":'), s.indexOf("frame-ancestors"));
  assert.ok(!/script-src 'self' 'unsafe-inline' https:;/.test(csp), "script-src ainda aceita qualquer https:");
  for (const host of ["https://accounts.google.com", "https://maps.googleapis.com", "https://*.gstatic.com", "https://cdn.sheetjs.com"]) assert.ok(csp.includes(host), host);
  assert.match(s, /try \{ out\[k\] = decodeURIComponent\(v\); \} catch \{ out\[k\] = v; \}/);
  const csrf = s.slice(s.indexOf("function validateSameOriginMutation"), s.indexOf("function hashSessionToken"));
  assert.ok(!csrf.includes('req.headers["x-forwarded-host"]'));
  assert.match(csrf, /if \(fetchSite === "cross-site"\) return false;/);
  assert.match(s, /createDecipheriv\("aes-256-gcm", loadMasterKey\(\), Buffer\.from\(parts\[1\], "base64url"\), \{ authTagLength: 16 \}\)/);
  assert.match(s, /if \(tag\.length !== 16\) return "";/);
  assert.equal((s.match(/^function extractEmailAddress\(/gm) || []).length, 1, "uma única extractEmailAddress");
  const deck = s.slice(s.indexOf('pathname === "/api/export/card-deck-pptx"'), s.indexOf('pathname === "/api/ai/card-presentation"'));
  assert.match(deck, /res\.writeHead\(200, applySecurityHeaders\(res, \{/);
  // a gravação pelo nginx continua com Host real (requisito para remover X-Forwarded-Host)
  assert.match(read("nginx.conf"), /proxy_set_header Host \$host;/);
});

test("M-10 (LGPD): Admin Delegado recebe PII mascarada; Super Admin vê tudo", () => {
  const s = read("server/server.js");
  const start = s.indexOf("function maskPiiText(");
  const end = s.indexOf("function buildAdminUserSummary(");
  assert.ok(start > 0 && end > start);
  const factory = new Function(`${s.slice(start, end)}; return { maskPiiText, maskAdminUserSummary };`);
  const { maskPiiText, maskAdminUserSummary } = factory();
  const full = {
    id: "u1", name: "Maria", email: "maria@example.test", doc: "123.456.789-00", emergencyContact: "Joao 11 9999-0000",
    cep: "01310-100", address: "Av. Paulista, 1000", whatsappNumber: "11999990000", whatsappFull: "+5511999990000",
    integrations: { hasGemini: true, geminiHint: "AbCdEf…1234", hasMaps: true, gmapsHint: "XyZ…9876", googleClientId: "cid", hasWallet: true, walletIssuerId: "338800" }
  };
  const m = maskAdminUserSummary(full);
  assert.equal(m.piiMasked, true);
  assert.equal(m.name, "Maria");
  assert.equal(m.email, "maria@example.test", "e-mail segue visível para suporte");
  assert.ok(!m.doc.includes("456") && m.doc.endsWith("00"));
  assert.equal(m.address, "••••");
  assert.equal(m.emergencyContact, "••••");
  assert.ok(!m.cep.includes("1310") && !m.cep.includes("100"));
  assert.ok(!m.whatsappFull.includes("99999"));
  assert.equal(m.integrations.geminiHint, "");
  assert.equal(m.integrations.gmapsHint, "");
  assert.equal(m.integrations.walletIssuerId, "");
  assert.equal(m.integrations.hasGemini, true, "o status continua visível");
  assert.equal(maskPiiText(""), "");
  assert.equal(full.doc, "123.456.789-00", "o objeto original não é alterado");
  assert.match(s, /\.map\(u => buildAdminUserSummary\(u, \{ viewerIsSuper: viewerIsSuperForUsers \}\)\)/);
  assert.match(s, /user: buildAdminUserSummary\(target, \{ viewerIsSuper \}\)/);
  assert.match(s, /geminiHint: decryptSecret\(u\.integrations\?\.geminiKeyEnc \|\| u\.integrations\?\.geminiKey\) \? maskKeyHint\(creds\.geminiKey\) : ""/);
});

/* --------------------------- Higiene do repositório --------------------------- */
test("B-06: privacy.html, .env.example, index.html órfão, console.log e check-syntax com JSON", () => {
  const priv = read("app/privacy.html");
  assert.ok(priv.includes("drive.file"));
  assert.ok(/WhatsApp/.test(priv));
  assert.ok(priv.includes("Email-to-Card"));
  assert.ok(!priv.includes("?v=185"));
  assert.ok(!fs.existsSync(path.join(ROOT, "index.html")), "index.html órfão da raiz removido");
  assert.ok(!/console\.log\(/.test(read("app/card-merge-ui.js")));
  const envEx = read(".env.example");
  for (const k of ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "GEMINI_API_KEY_BACKUP", "BILLING_SIMULATED_CHECKOUT", "INBOUND_SPF_CHECK", "TRUST_PROXY", "WHATSAPP_TURNS_HOUR"]) {
    assert.ok(new RegExp(`^#? ?${k}=`, "m").test(envEx), k);
  }
  assert.ok(!/GOCSPX-|sk_live_|BEGIN PRIVATE KEY/.test(envEx), "sem segredos reais no exemplo");
  const cs = read("scripts/check-syntax.mjs");
  assert.ok(cs.includes('ext === ".json" || ext === ".webmanifest"'));
  const r = spawnSync(process.execPath, [path.join(ROOT, "scripts", "check-syntax.mjs")], { cwd: ROOT, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /JSON\/manifestos verificados: (\d+) — todos OK/);
  assert.ok(Number(r.stdout.match(/JSON\/manifestos verificados: (\d+)/)[1]) >= 9, "7 locales + manifesto + package.json");
});

/* ---------------------------------- API ---------------------------------- */
async function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => { const a = srv.address(); srv.close(() => resolve(a.port)); });
  });
}

test("API: Sec-Fetch-Site, cookie malformado, CSP, dica da chave global e revogação no reset do Admin", async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-v220-"));
  t.after(() => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} });
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const env = { ...process.env, SKIP_DOTENV: "1", PORT: String(port), HOST: "127.0.0.1", DATA_DIR: tmp, DISABLE_BACKGROUND_JOBS: "1",
    SUPER_ADMIN_EMAILS: ROOT_ADMIN, GEMINI_API_KEY: "test-global-gemini-key-0123456789",
    MASTER_KEY: "test_master_key_32_chars_minimum_ok!!", MYPLAN_NO_ALERT_MAIL: "1", INBOUND_SMTP_PORT: "" };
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
  const api = async (method, url, cookie, body, extra = {}) => {
    const r = await fetch(`${base}${url}`, { method, headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, data: await r.json().catch(() => ({})), cookie: cookieOf(r), headers: r.headers };
  };
  const reg = async (name, email) => {
    const r = await api("POST", "/api/auth/register", null, { name, email, password: "Forte!Password2026" });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    return { cookie: r.cookie, id: r.data.user.id };
  };

  // CSP endurecida chega no navegador
  const health = await fetch(`${base}/api/health`);
  const csp = health.headers.get("content-security-policy") || "";
  assert.ok(csp.includes("script-src 'self' 'unsafe-inline' blob: https://accounts.google.com"), csp);
  assert.ok(!/script-src[^;]* https:;/.test(csp), "sem https: genérico no script-src");

  // cookie com %-encoding quebrado não derruba a rota
  let r = await api("GET", "/api/auth/me", "fp_sid=%E0%A4%A; outro=%");
  assert.ok(r.status === 401 || r.status === 200, `status ${r.status}`);
  assert.notEqual(r.status, 500);

  const admin = await reg("Root", ROOT_ADMIN);
  const user = await reg("Maria", "maria.v220@example.test");

  // POST vindo de outro site (Sec-Fetch-Site: cross-site) é recusado mesmo sem Origin
  r = await api("PUT", "/api/auth/profile", user.cookie, { name: "Hack" }, { "Sec-Fetch-Site": "cross-site" });
  assert.equal(r.status, 403, JSON.stringify(r.data));
  // X-Forwarded-Host não amplia a lista de origens aceitas
  r = await api("POST", "/api/trips", user.cookie, { name: "X", mode: "personal", data: { mode: "personal", title: "X", activities: [] } }, { Origin: "https://evil.example", "X-Forwarded-Host": "evil.example" });
  assert.equal(r.status, 403);
  // mesma origem segue funcionando
  r = await api("POST", "/api/trips", user.cookie, { name: "Meu projeto", mode: "personal", data: { mode: "personal", title: "Meu projeto", activities: [] } }, { Origin: base, "Sec-Fetch-Site": "same-origin" });
  assert.ok(r.status === 200 || r.status === 201, JSON.stringify(r.data));

  // a chave global do servidor não expõe nenhum pedaço para o usuário comum
  r = await api("GET", "/api/auth/me", user.cookie);
  assert.equal(r.status, 200);
  assert.equal(r.data.user.integrations.hasGemini, true);
  assert.equal(r.data.user.integrations.geminiHint, "");

  // reset de senha pelo Super Admin derruba as sessões abertas da conta
  r = await api("PUT", `/api/admin/users/${user.id}/profile`, admin.cookie, { newPassword: "Outra!Senha2026x" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.ok(r.data.revoked >= 1, `revoked=${r.data.revoked}`);
  r = await api("GET", "/api/auth/me", user.cookie);
  assert.equal(r.status, 401, "sessão antiga encerrada");
  r = await api("GET", "/api/auth/me", admin.cookie);
  assert.equal(r.status, 200, "a sessão do Super Admin continua");
  r = await api("POST", "/api/auth/login", null, { email: "maria.v220@example.test", password: "Outra!Senha2026x" });
  assert.equal(r.status, 200, "a nova senha funciona");
});
