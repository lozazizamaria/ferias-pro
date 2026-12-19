/* ==========================================================================
   v119 — Monetização: planos editáveis, créditos de IA (cobrança só no sucesso),
   limites de projetos/colaboradores/armazenamento (HTTP 402 + paywall),
   checkout simulado, teste grátis, indicação, landing "Planos/Prices".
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
const ROOT_DIR = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);
const Billing = require(path.join(ROOT_DIR, "server", "billing.js"));
const read = (rel) => fs.readFileSync(path.join(ROOT_DIR, rel), "utf8");

/* ---------- Contexto falso para testes de unidade ---------- */
function makeCtx({ superEmail = "boss@example.test", ownKeys = {} } = {}) {
  const db = { users: {}, trips: {}, shares: [], attachments: {} };
  let clock = Date.parse("2026-12-11T12:00:00Z");
  let authUser = null;
  const ctx = {
    getDb: () => db, saveDb: () => {}, sendJson: () => {}, readBody: async () => ({}),
    getAuthUser: () => (authUser ? { user: authUser } : null),
    isSuperAdminEmail: e => e === superEmail,
    findUserByAnyEmail: e => Object.values(db.users).find(u => u.email === e) || null,
    getUserOwnGeminiKey: u => ownKeys[u.id] || "",
    now: () => clock
  };
  const api = Billing.install(ctx);
  // v218 (C-06): a simulação nasce desligada; estes testes exercitam o modo de desenvolvimento
  api.store().config.simulatedCheckout = true;
  return { db, api, setAuth: u => { authUser = u; }, advance: ms => { clock += ms; }, now: () => clock };
}
const user = (db, id, email) => (db.users[id] = { id, email, name: id });

test("config: valores padrão, sanitização e plano Free sempre presente", () => {
  const def = Billing.defaultConfig();
  assert.deepEqual(def.plans.map(p => p.id), ["free", "plus", "pro", "team"]);
  assert.equal(def.welcomeCredits, 100, "v150: escala ×10");
  assert.equal(def.simulatedCheckout, false, "v218: simulação só com BILLING_SIMULATED_CHECKOUT=1 fora de produção");
  const s = Billing.sanitizeConfig({
    plans: [{ id: "PLUS!", name: "<b>Plus</b>", prices: { BRL: { month: "19.9", year: -5 } }, limits: { storageMb: "abc" } }],
    packs: [{ id: "x", credits: 50, prices: { BRL: 5 } }],
    aiCosts: { bizagi: 9, "evil key<>": 2 },
    defaultCurrencyByLang: { "pt-BR": "USD", "xx": "EUR" }
  });
  assert.equal(s.plans[0].id, "free", "Free é recolocado no início");
  const plus = s.plans.find(p => p.id === "plus");
  assert.equal(plus.prices.BRL.month, 19.9);
  assert.equal(plus.prices.BRL.year, 0, "preço negativo vira 0");
  assert.equal(plus.limits.storageMb, 5120, "valor inválido volta ao padrão");
  assert.equal(s.aiCosts.bizagi, 9);
  assert.equal(s.aiCosts.evilkey, 2, "chave limpa");
  assert.deepEqual(s.defaultCurrencyByLang, { "pt-BR": "USD" });
  assert.equal(s.packs[0].prices.USD, 0);
});

test("rotas de IA mapeadas para ações de custo", () => {
  assert.equal(Billing.aiActionFor("POST", "/api/ai/audio-to-minutes"), "audio-to-minutes");
  assert.equal(Billing.aiActionFor("POST", "/api/bizagi/generate-ai"), "bizagi");
  assert.equal(Billing.aiActionFor("POST", "/api/reports/draft-ai"), "report-draft");
  assert.equal(Billing.aiActionFor("GET", "/api/ai/transcribe"), null);
  assert.equal(Billing.aiActionFor("POST", "/api/trips"), null);
});

test("créditos: boas-vindas, bloqueio 402 sem saldo, cobrança só após sucesso e 1x por requisição", async () => {
  const { db, api, setAuth } = makeCtx();
  const u = user(db, "u1", "ana@example.test");
  setAuth(u);
  assert.equal(api.meView(u).credits.balance, 100);

  // Requisição de IA (custo bizagi = 50) cobra uma única vez, mesmo com 2 chamadas ao Gemini
  await (async () => {
    const pre = api.aiPrecheck({ method: "POST" }, "/api/bizagi/generate-ai");
    assert.ok(pre.pending && !pre.gate);
    api.onAiSuccess("system-key");
    api.onAiSuccess("system-key");
  })();
  assert.equal(api.meView(u).credits.balance, 50);

  // Falha da IA (sem onAiSuccess) não cobra
  await (async () => { api.aiPrecheck({ method: "POST" }, "/api/ai/plan-trip"); })();
  assert.equal(api.meView(u).credits.balance, 50);

  // Gasta até não ter saldo para o Bizagi
  await (async () => { api.aiPrecheck({ method: "POST" }, "/api/bizagi/generate-ai"); api.onAiSuccess("k"); })();
  assert.equal(api.meView(u).credits.balance, 0);
  const gate = await (async () => api.aiPrecheck({ method: "POST" }, "/api/bizagi/generate-ai"))();
  assert.equal(gate.gate.status, 402);
  assert.equal(gate.gate.body.code, "AI_CREDITS");
  assert.equal(gate.gate.body.paywall.reason, "AI_CREDITS");
  assert.equal(gate.gate.body.paywall.cost, 50);
  assert.equal(gate.gate.body.paywall.balance, 0);
  assert.equal(gate.gate.body.paywall.suggestedPlanId, "plus");
});

test("créditos: chave própria do Gemini (BYOK) não consome; Super Admin isento", async () => {
  const ctx = makeCtx({ ownKeys: { u2: "my-own-key" } });
  const u = user(ctx.db, "u2", "bia@example.test");
  ctx.setAuth(u);
  ctx.api.account("u2").bonusCredits = 0;
  await (async () => {
    const pre = ctx.api.aiPrecheck({ method: "POST" }, "/api/bizagi/generate-ai");
    assert.ok(!pre.gate, "BYOK passa mesmo sem saldo");
    ctx.api.onAiSuccess("my-own-key");
  })();
  assert.equal(ctx.api.meView(u).credits.balance, 0);
  assert.equal(ctx.api.meView(u).byokActive, true);

  const boss = user(ctx.db, "b1", "boss@example.test");
  ctx.setAuth(boss);
  ctx.api.account("b1").bonusCredits = 0;
  await (async () => { const pre = ctx.api.aiPrecheck({ method: "POST" }, "/api/ai/plan-trip"); assert.ok(!pre.gate); ctx.api.onAiSuccess("x"); })();
  assert.equal(ctx.api.meView(boss).exempt, true);
  assert.equal(ctx.api.checkProjectCreate(boss, "professional"), null);
});

test("limites: projetos, colaboradores e armazenamento retornam 402 com paywall", () => {
  const { db, api } = makeCtx();
  const u = user(db, "u3", "caio@example.test");
  for (let i = 0; i < 3; i++) db.trips[`t${i}`] = { id: `t${i}`, ownerId: "u3", mode: "professional" };
  const g = api.checkProjectCreate(u, "professional");
  assert.equal(g.status, 402);
  assert.equal(g.body.paywall.reason, "PROJECT_LIMIT");
  assert.equal(g.body.paywall.limit, 3);
  assert.equal(api.checkProjectCreate(u, "personal"), null, "pessoal tem limite próprio (10)");

  db.shares.push({ tripId: "t0", status: "accepted" }, { tripId: "t0", status: "pending" }, { tripId: "t0", status: "declined" });
  assert.equal(api.checkCollaborator(u, db.trips.t0).body.paywall.reason, "COLLAB_LIMIT");
  assert.equal(api.checkCollaborator(u, db.trips.t1), null);

  db.attachments.a1 = { id: "a1", tripId: "t0", size: 249 * 1024 * 1024 };
  assert.equal(api.checkStorage(u, 512 * 1024), null);
  const st = api.checkStorage(u, 2 * 1024 * 1024);
  assert.equal(st.body.paywall.reason, "STORAGE_LIMIT");
  assert.equal(st.body.paywall.limitMb, 250);
});

test("checkout simulado: plano, pacote, fundador; período, renovação e cancelamento", () => {
  const { db, api, advance } = makeCtx();
  const u = user(db, "u4", "duda@example.test");
  const co = api.store();
  // plano Plus anual em BRL
  const res = (() => {
    const b = api.store();
    const id = "co_test1";
    b.checkouts[id] = { id, userId: "u4", kind: "plan", planId: "plus", interval: "year", seats: 1, currency: "BRL", amount: 149, method: "pix", status: "pending", createdAt: Date.now(), mode: "simulated" };
    api.applyPaidCheckout(b.checkouts[id]);
    return api.meView(u);
  })();
  assert.equal(res.plan.id, "plus");
  assert.equal(res.subscription.interval, "year");
  assert.equal(res.credits.monthly, 600);
  assert.equal(res.usage.projectsLimit, -1);
  assert.equal(co.payments.length, 1);

  // pacote soma créditos avulsos
  co.checkouts.co_p = { id: "co_p", userId: "u4", kind: "pack", packId: "p100", credits: 100, currency: "USD", amount: 2.49, status: "pending", createdAt: Date.now(), mode: "simulated" };
  const before = api.meView(u).credits.bonus;
  api.applyPaidCheckout(co.checkouts.co_p);
  api.applyPaidCheckout(co.checkouts.co_p); // idempotente
  assert.equal(api.meView(u).credits.bonus, before + 100);

  // simulado renova sozinho; cancelado volta ao Free no fim do período
  advance(366 * 24 * 3600 * 1000);
  assert.equal(api.meView(u).plan.id, "plus", "renovou (simulado)");
  api.account("u4").cancelAtPeriodEnd = true;
  advance(366 * 24 * 3600 * 1000);
  assert.equal(api.meView(u).plan.id, "free");
});

test("equipe: membro usa plano e créditos do dono; indicação credita os dois", () => {
  const { db, api, setAuth } = makeCtx();
  const owner = user(db, "o1", "owner@example.test");
  const member = user(db, "m1", "member@example.test");
  member.emailVerified = true; // v218 (A-14): assento só com e-mail confirmado
  const acc = api.account("o1");
  acc.planId = "team"; acc.seats = 3; acc.status = "active"; acc.periodEnd = Date.now() + 30 * 864e5; acc.creditsResetAt = 0;
  acc.teamMembers = ["member@example.test"];
  const ent = api.entitlement(member);
  assert.equal(ent.source, "team");
  assert.equal(ent.payerId, "o1");
  assert.equal(api.meView(member).plan.id, "team");
  assert.equal(api.meView(owner).credits.monthly, 3600, "1200 por assento x 3");

  const code = api.account("o1").referralCode;
  const fresh = user(db, "n1", "new@example.test");
  const ownerBonus = api.account("o1").bonusCredits;
  api.onRegister(fresh, code.toLowerCase());
  // v150: bônus de indicação só no primeiro pagamento do indicado
  assert.equal(api.account("n1").bonusCredits, 100);
  assert.equal(api.account("o1").bonusCredits, ownerBonus);
  api.onRegister(fresh, code); // não duplica
  const b = api.store();
  b.checkouts.co_ref = { id: "co_ref", userId: "n1", kind: "pack", packId: "p1000", credits: 1000, currency: "BRL", amount: 14.9, status: "pending", createdAt: Date.now(), mode: "simulated" };
  api.applyPaidCheckout(b.checkouts.co_ref);
  assert.equal(api.account("n1").bonusCredits, 100 + 1000 + 250);
  assert.equal(api.account("o1").bonusCredits, ownerBonus + 500);
  api.applyPaidCheckout(b.checkouts.co_ref); // idempotente
  assert.equal(api.account("o1").bonusCredits, ownerBonus + 500);
  void setAuth;
});

test("preços públicos refletem a configuração (landing atualiza sozinha)", () => {
  const { api } = makeCtx();
  const b = api.store();
  b.config = Billing.sanitizeConfig({ ...b.config, plans: b.config.plans.map(p => (p.id === "plus" ? { ...p, prices: { ...p.prices, BRL: { month: 12.34, year: 120 } } } : p.id === "team" ? { ...p, active: false } : p)), founder: { ...b.config.founder, enabled: true } });
  const pub = api.publicPricing();
  assert.equal(pub.plans.find(p => p.id === "plus").prices.BRL.month, 12.34);
  assert.ok(!pub.plans.some(p => p.id === "team"), "plano oculto não aparece");
  assert.equal(pub.founder.seatsLeft, 100);
  assert.equal(pub.checkoutMode, "simulated");
  assert.deepEqual(pub.defaultCurrencyByLang, { "pt-BR": "BRL" });
});

/* ---------- Estático: app, Super Admin, landing, i18n, cache ---------- */
test("app, Super Admin e landing: pontos de integração, ícones e 7 idiomas", () => {
  const html = read("app/index.html");
  const ver = JSON.parse(read("package.json")).version.split(".")[0];
  assert.ok(Number(ver) >= 119, "versão >= 119");
  assert.ok(html.indexOf(`src="api.js?v=${ver}"`) < html.indexOf(`src="billing.js?v=${ver}"`), "billing.js depois do api.js");
  // v220 (A-25): o painel de cobrança do Super Admin é carregado sob demanda (loadLazyModule).
  assert.ok(html.includes(`src="billing-admin.js?v=${ver}"`) || /billingAdmin: \["billing-admin\.js", "MyPlanBillingAdmin"\]/.test(fs.readFileSync(path.join(__dirname, "..", "app", "shared-utils.js"), "utf8")));
  assert.ok(html.includes(`href="billing.css?v=${ver}"`));
  assert.match(html, /id="btnMenuPlans"[^>]*>.*data-i18n="billing\.menu"/);
  assert.match(html, /data-admtab="billing" id="admTabBtnBilling" hidden/);
  assert.match(html, /<div id="adminTab-billing" hidden><\/div>/);
  assert.match(read("app/desktop-sidebar.js"), /account: \["btnMenuPlans", "btnMenuParams"/);

  const land = read("app/como-usar.html");
  assert.equal((land.match(/href="#planos" data-i18n="landing\.navPlans"/g) || []).length, 3, "menu Planos nas 3 navegações");
  assert.match(land, /<section class="lp-section" id="planos">/);
  assert.ok(land.includes(`src="landing-pricing.js?v=${ver}"`));
  assert.match(read("app/landing-pricing.js"), /fetch\("\/api\/billing\/public"/);

  const sw = read("app/sw.js");
  for (const f of ["billing.js", "billing.css", "billing-admin.js", "landing-pricing.js"]) assert.ok(sw.includes(`"/${f}?v=${ver}"`), f);

  for (const f of ["app/billing.js", "app/billing-admin.js", "app/landing-pricing.js"]) {
    const src = read(f);
    assert.ok(!/stroke-width="(?!1\.75)/.test(src), `${f}: ícones outline 1.75`);
    assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(src), `${f}: sem emojis`);
  }

  const pt = JSON.parse(read("app/locales/pt-BR.json"));
  const flat = (o, p = "") => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? flat(v, `${p}${k}.`) : [[`${p}${k}`, v]]));
  const ptKeys = flat(pt.billing).map(([k]) => k);
  assert.ok(ptKeys.length >= 120);
  const used = new Set([...read("app/billing.js").matchAll(/"billing\.([A-Za-z.]+)"/g)].map(m => m[1]));
  for (const k of used) assert.ok(ptKeys.includes(k), `chave billing.${k} no pt-BR`);
  for (const lang of ["en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const j = JSON.parse(read(`app/locales/${lang}.json`));
    const keys = new Map(flat(j.billing));
    for (const [k, v] of flat(pt.billing)) {
      assert.ok(keys.has(k), `${lang}: billing.${k}`);
      const ph = s => [...String(s).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join();
      assert.equal(ph(keys.get(k)), ph(v), `${lang}: placeholders de billing.${k}`);
    }
    for (const k of ["navPlans", "plansKicker", "plansH2", "plansSub"]) assert.ok(j.landing[k], `${lang}: landing.${k}`);
  }
  assert.equal(JSON.parse(read("app/locales/en-US.json")).landing.navPlans, "Prices");
});

/* ---------- API real: servidor isolado ---------- */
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
    try { const resp = await fetch(`${baseUrl}/api/health`); if (resp.ok) return; } catch {}
    await new Promise(r => setTimeout(r, 120));
  }
  throw new Error("Timeout aguardando /api/health");
}
async function api(baseUrl, pathname, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (opts.cookie) headers.Cookie = opts.cookie;
  let body = opts.body;
  if (body && typeof body === "object") { headers["Content-Type"] = "application/json"; body = JSON.stringify(body); }
  const resp = await fetch(`${baseUrl}${pathname}`, { method: opts.method || "GET", headers, body });
  let json = null;
  try { json = await resp.json(); } catch {}
  const raw = typeof resp.headers.getSetCookie === "function" ? resp.headers.getSetCookie() : [];
  return { resp, json, setCookie: raw.map(c => c.split(";")[0]).filter(Boolean).join("; ") };
}
const proData = () => ({ mode: "professional", activities: [], columns: [] });

test("API: preços públicos, limite de projetos 402, checkout simulado libera, Super Admin protegido, persiste no reload", async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-test-v119-"));
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const env = { ...process.env, BILLING_SIMULATED_CHECKOUT: "1", NODE_ENV: "test", WELCOME_REQUIRES_EMAIL_VERIFICATION: "0", SKIP_DOTENV: "1", PORT: String(port), HOST: "127.0.0.1", DATA_DIR: tmpDir, MASTER_KEY: "test_master_key_32_chars_minimum_ok!!", INBOUND_SMTP_PORT: "", GEMINI_API_KEY: "" };
  const start = () => spawn(process.execPath, [path.join(ROOT_DIR, "server", "server.js")], { cwd: ROOT_DIR, env, stdio: ["ignore", "pipe", "pipe"] });
  const stop = async (c) => {
    if (c.exitCode !== null) return;
    c.kill("SIGTERM");
    await new Promise(resolve => {
      const timer = setTimeout(() => { try { c.kill("SIGKILL"); } catch {} resolve(); }, 4000);
      c.once("exit", () => { clearTimeout(timer); resolve(); });
    });
  };
  let child = start();
  t.after(async () => { await stop(child); try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {} });
  await waitForHealth(baseUrl, child);

  const pub = await api(baseUrl, "/api/billing/public");
  assert.equal(pub.resp.status, 200);
  assert.deepEqual(pub.json.plans.map(p => p.id), ["free", "plus", "pro", "team"]);
  assert.equal(pub.json.checkoutMode, "simulated");

  const reg = await api(baseUrl, "/api/auth/register", { method: "POST", body: { name: "Cliente Teste", email: "cliente119@example.com", password: "Cliente!Forte2026" } });
  assert.equal(reg.resp.status, 201);
  const cookie = reg.setCookie;

  const me = await api(baseUrl, "/api/billing/me", { cookie });
  assert.equal(me.json.plan.id, "free");
  assert.equal(me.json.credits.balance, 100);
  assert.ok(me.json.referral.code);

  for (let i = 0; i < 3; i++) {
    const r = await api(baseUrl, "/api/trips", { method: "POST", cookie, body: { name: `P${i}`, mode: "professional", data: proData() } });
    assert.equal(r.resp.status, 201, `projeto ${i}`);
  }
  const blocked = await api(baseUrl, "/api/trips", { method: "POST", cookie, body: { name: "P4", mode: "professional", data: proData() } });
  assert.equal(blocked.resp.status, 402);
  assert.equal(blocked.json.paywall.reason, "PROJECT_LIMIT");

  // Super Admin protegido
  assert.equal((await api(baseUrl, "/api/admin/billing", { cookie })).resp.status, 403);
  assert.equal((await api(baseUrl, "/api/admin/billing/config", { method: "PUT", cookie, body: { config: {} } })).resp.status, 403);

  // IA sem Gemini configurado: rota falha e nada é cobrado
  await api(baseUrl, "/api/ai/improve-minutes", { method: "POST", cookie, body: { text: "teste" } });
  assert.equal((await api(baseUrl, "/api/billing/me", { cookie })).json.credits.balance, 100);

  // Checkout simulado (Plus mensal em BRL)
  const co = await api(baseUrl, "/api/billing/checkout", { method: "POST", cookie, body: { kind: "plan", planId: "plus", interval: "month", currency: "BRL", method: "pix" } });
  assert.equal(co.resp.status, 201);
  assert.equal(co.json.checkout.amount, 14.9);
  const declined = await api(baseUrl, `/api/billing/checkout/${co.json.checkout.id}/simulate`, { method: "POST", cookie, body: { result: "declined" } });
  assert.equal(declined.json.code, "PAYMENT_DECLINED");
  const co2 = await api(baseUrl, "/api/billing/checkout", { method: "POST", cookie, body: { kind: "plan", planId: "plus", interval: "month", currency: "BRL", method: "card" } });
  const paid = await api(baseUrl, `/api/billing/checkout/${co2.json.checkout.id}/simulate`, { method: "POST", cookie, body: { result: "approved" } });
  assert.equal(paid.json.ok, true);
  assert.equal(paid.json.billing.plan.id, "plus");
  assert.equal(paid.json.billing.credits.monthly, 600);

  const fourth = await api(baseUrl, "/api/trips", { method: "POST", cookie, body: { name: "P4", mode: "professional", data: proData() } });
  assert.equal(fourth.resp.status, 201, "Plus libera projetos ilimitados");

  // Teste grátis indisponível para quem já tem plano; webhook sem chaves do Stripe = 503
  assert.equal((await api(baseUrl, "/api/billing/trial", { method: "POST", cookie, body: {} })).resp.status, 409);
  assert.equal((await api(baseUrl, "/api/billing/webhook", { method: "POST", body: {} })).resp.status, 503);

  // Persistência após reiniciar (novo login: a sessão antiga não importa aqui)
  await new Promise(r => setTimeout(r, 300));
  await stop(child);
  child = start();
  await waitForHealth(baseUrl, child);
  const login = await api(baseUrl, "/api/auth/login", { method: "POST", body: { email: "cliente119@example.com", password: "Cliente!Forte2026" } });
  assert.equal(login.resp.status, 200);
  const after = await api(baseUrl, "/api/billing/me", { cookie: login.setCookie });
  assert.equal(after.json.plan.id, "plus");
  assert.equal(after.json.credits.monthly, 600);
});

test("v132: /api/billing/storage separa o uso do projeto por tipo e compara ao limite do plano do dono", async () => {
  const out = {};
  const db = { users: {}, trips: {}, shares: [], attachments: {} };
  let authUser = null;
  const api = Billing.install({
    getDb: () => db, saveDb: () => {}, readBody: async () => ({}),
    sendJson: (res, status, data) => { out.status = status; out.data = data; },
    getAuthUser: () => (authUser ? { user: authUser } : null),
    isSuperAdminEmail: () => false, findUserByAnyEmail: () => null, getUserOwnGeminiKey: () => "",
    getTripAccess: (t, u) => (t.ownerId === u.id ? "owner" : (t.members || []).includes(u.id) ? "viewer" : null),
    now: () => Date.parse("2026-12-11T12:00:00Z")
  });
  const owner = user(db, "o1", "dono@example.test");
  const other = user(db, "x1", "x@example.test");
  db.trips.t1 = { id: "t1", ownerId: "o1", mode: "professional", members: [], data: { activities: [{ id: "a", name: "Cartão" }], richDocs: [{ id: "d", html: "<p>doc</p>" }], finance: { x: 1 } } };
  db.trips.t2 = { id: "t2", ownerId: "o1", mode: "personal", data: { activities: [] } };
  db.attachments = {
    p: { id: "p", tripId: "t1", mimeType: "application/pdf", fileName: "a.pdf", size: 1000 },
    i: { id: "i", tripId: "t1", mimeType: "image/png", fileName: "a.png", size: 500 },
    m: { id: "m", tripId: "t1", mimeType: "audio/ogg", fileName: "a.ogg", size: 300 },
    z: { id: "z", tripId: "t1", mimeType: "application/zip", fileName: "a.zip", size: 200 },
    o: { id: "o", tripId: "t2", mimeType: "application/pdf", fileName: "b.pdf", size: 4000 }
  };
  authUser = owner;
  const call = p => api.handle({ method: "GET", url: p }, {}, p.split("?")[0]);
  assert.equal(await call("/api/billing/storage?tripId=t1"), true);
  assert.equal(out.status, 200);
  const d = out.data;
  assert.equal(d.categories.documents, 1000);
  assert.equal(d.categories.images, 500);
  assert.equal(d.categories.media, 300);
  assert.equal(d.categories.files, 200);
  assert.ok(d.categories.cards > 0 && d.categories.docs > 0 && d.categories.data > 0);
  assert.ok(d.otherProjectsBytes >= 4000, "outros projetos da conta entram na barra");
  assert.equal(d.limitBytes, 250 * 1048576, "limite do plano Free do dono");
  assert.equal(d.unlimited, false);
  assert.equal(d.accountBytes, d.projectBytes + d.otherProjectsBytes);
  // Sem acesso ao projeto: 404
  authUser = other;
  await call("/api/billing/storage?tripId=t1");
  assert.equal(out.status, 404);
});
