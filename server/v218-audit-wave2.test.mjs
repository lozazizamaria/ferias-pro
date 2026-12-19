/* ==========================================================================
   v218 — Auditoria, Onda 2: monetização, abuso de recursos, WhatsApp,
   SMTP/SPF, feed .ics, Splitwise, SSRF, sanitização de HTML/SVG e
   integrações Google (Agenda/Drive). Sem chamadas reais: fetch/DNS falsos.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { EventEmitter } from "node:events";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);
const Billing = require(path.join(ROOT_DIR, "server", "billing.js"));
const Stripe = require(path.join(ROOT_DIR, "server", "billing-stripe.js"));
const Spf = require(path.join(ROOT_DIR, "server", "spf.js"));
const HtmlSanitize = require(path.join(ROOT_DIR, "server", "html-sanitize.js"));
const WhatsApp = require(path.join(ROOT_DIR, "server", "whatsapp.js"));
const read = rel => fs.readFileSync(path.join(ROOT_DIR, rel), "utf8");

const FAKE_SK = "sk_test_FAKE0000000000000000";
const FAKE_WH = "whsec_FAKE0000000000000000";

function sign(payload, secret, t) {
  const sig = crypto.createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex");
  return `t=${t},v1=${sig}`;
}

function makeEnv({ keys = { secretKey: FAKE_SK, webhookSecret: FAKE_WH }, superAdmin = false } = {}) {
  const db = { users: {}, trips: {}, shares: [], attachments: {} };
  let clock = Date.parse("2026-12-12T12:00:00Z");
  let authUser = null;
  let body = {};
  const fetchImpl = async url => {
    if (url.endsWith("/checkout/sessions")) return { ok: true, status: 200, json: async () => ({ id: "cs_test_1", url: "https://checkout.stripe.com/c/pay/cs_test_1" }) };
    return { ok: true, status: 200, json: async () => ({}) };
  };
  const gateway = Stripe.create({ getKeys: () => keys, fetchImpl });
  const ctx = {
    getDb: () => db, saveDb: () => {},
    sendJson: (res, status, payload) => { res.status = status; res.payload = payload; },
    readBody: async () => body,
    getAuthUser: () => (authUser ? { user: authUser } : null),
    isSuperAdminEmail: () => superAdmin,
    findUserByAnyEmail: () => null,
    getUserOwnGeminiKey: () => "",
    getAppBaseUrl: () => "https://app.example.test",
    now: () => clock,
    gateway
  };
  const api = Billing.install(ctx);
  const call = async (method, pathname, b = {}) => {
    body = b;
    const res = {};
    await api.handle({ method, headers: {} }, res, pathname);
    return res;
  };
  const webhook = async evt => {
    const raw = JSON.stringify(evt);
    const req = new EventEmitter();
    req.method = "POST";
    req.headers = { "stripe-signature": sign(raw, FAKE_WH, Math.floor(clock / 1000)) };
    req.destroy = () => {};
    setImmediate(() => { req.emit("data", Buffer.from(raw)); req.emit("end"); });
    const res = {};
    await api.handle(req, res, "/api/billing/stripe/webhook");
    return res;
  };
  return { db, api, call, webhook, setAuth: u => { authUser = u; }, advance: ms => { clock += ms; } };
}

/* ---------------------------- Monetização ---------------------------- */

test("C-06: checkout simulado nasce desligado e é bloqueado com o Stripe ativo", async () => {
  const prev = process.env.BILLING_SIMULATED_CHECKOUT;
  delete process.env.BILLING_SIMULATED_CHECKOUT;
  try {
    assert.equal(Billing.defaultConfig().simulatedCheckout, false);
  } finally {
    if (prev !== undefined) process.env.BILLING_SIMULATED_CHECKOUT = prev;
  }
  const env = makeEnv();
  const u = (env.db.users.u1 = { id: "u1", email: "ana@example.test" });
  env.setAuth(u);
  // mesmo que alguém religue a simulação no Cofre, com gateway pronto ela fica travada
  env.api.store().config.simulatedCheckout = true;
  env.api.store().checkouts = env.api.store().checkouts || {};
  const coId = "co_" + "a".repeat(16);
  env.api.store().checkouts[coId] = { id: coId, userId: "u1", mode: "simulated", status: "pending", kind: "plan", planId: "pro", interval: "month" };
  const r = await env.call("POST", `/api/billing/checkout/${coId}/simulate`, { result: "approved" });
  assert.equal(r.status, 403);
  assert.equal(r.payload.code, "SIMULATION_LOCKED");
  assert.equal(env.api.account("u1").planId, "free");
});

test("C-07: assinatura unpaid volta ao Free e past_due não recarrega créditos mensais", async () => {
  const env = makeEnv();
  const acc = env.api.account("u1");
  Object.assign(acc, { planId: "pro", status: "unpaid", stripeSubscriptionId: "sub_1", periodEnd: Date.now() + 1e10 });
  assert.equal(env.api.account("u1").planId, "free");

  const acc2 = env.api.account("u2");
  Object.assign(acc2, { planId: "pro", status: "past_due", stripeSubscriptionId: "sub_2", periodEnd: Date.parse("2027-06-01"), monthlyCredits: 0, creditsResetAt: 0 });
  const after = env.api.account("u2");
  assert.equal(after.planId, "pro", "past_due segue na carência");
  assert.equal(after.monthlyCredits, 0, "sem recarga enquanto não paga");

  const acc3 = env.api.account("u3");
  Object.assign(acc3, { planId: "pro", status: "active", stripeSubscriptionId: "sub_3", periodEnd: Date.parse("2027-06-01"), monthlyCredits: 0, creditsResetAt: 0 });
  assert.ok(env.api.account("u3").monthlyCredits > 0, "assinatura ativa recarrega normalmente");
});

test("C-07/M-06: webhook unpaid rebaixa; estorno total desfaz pacote; só eventos tratados ficam no histórico", async () => {
  const env = makeEnv();
  const u = (env.db.users.u1 = { id: "u1", email: "ana@example.test" });
  env.setAuth(u);
  const before = env.api.meView(u).credits.balance;
  const co = (await env.call("POST", "/api/billing/checkout", { kind: "pack", packId: "p1000", currency: "BRL" })).payload.checkout;
  await env.webhook({ id: "evt_p", type: "checkout.session.completed", data: { object: { id: "cs_p", metadata: { coId: co.id }, payment_status: "paid", customer: "cus_9", payment_intent: "pi_123" } } });
  assert.equal(env.api.meView(u).credits.balance, before + 1000);

  // estorno parcial não mexe nos créditos
  await env.webhook({ id: "evt_r0", type: "charge.refunded", data: { object: { id: "ch_1", payment_intent: "pi_123", refunded: false } } });
  assert.equal(env.api.meView(u).credits.balance, before + 1000);
  await env.webhook({ id: "evt_r1", type: "charge.refunded", data: { object: { id: "ch_1", payment_intent: "pi_123", refunded: true } } });
  assert.equal(env.api.meView(u).credits.balance, before, "estorno total devolve o saldo ao que era");
  await env.webhook({ id: "evt_r2", type: "charge.refunded", data: { object: { id: "ch_1", payment_intent: "pi_123", refunded: true } } });
  assert.equal(env.api.meView(u).credits.balance, before, "estorno repetido não desconta duas vezes");

  const co2 = (await env.call("POST", "/api/billing/checkout", { kind: "plan", planId: "plus", interval: "month", currency: "BRL" })).payload.checkout;
  await env.webhook({ id: "evt_s", type: "checkout.session.completed", data: { object: { id: "cs_s", metadata: { coId: co2.id }, payment_status: "paid", customer: "cus_9", subscription: "sub_9" } } });
  assert.equal(env.api.account("u1").planId, "plus");
  await env.webhook({ id: "evt_u", type: "customer.subscription.updated", data: { object: { id: "sub_9", status: "unpaid", items: { data: [{ quantity: 1 }] } } } });
  assert.equal(env.api.account("u1").planId, "free");

  const ids = Object.keys(env.api.store().stripeEvents || {}).concat((env.api.store().stripeEventIds || []));
  await env.webhook({ id: "evt_ignored", type: "customer.created", data: { object: {} } });
  const ids2 = Object.keys(env.api.store().stripeEvents || {}).concat((env.api.store().stripeEventIds || []));
  assert.equal(ids2.includes("evt_ignored"), false, "evento não tratado não ocupa o histórico de idempotência");
  assert.ok(ids2.length >= ids.length);
  assert.match(read("server/billing-stripe.js"), /EVENTS_KEEP\s*=\s*5000/);
});

test("A-14: assento do Team exige e-mail confirmado", () => {
  const env = makeEnv();
  const owner = env.api.account("owner");
  Object.assign(owner, { planId: "team", status: "active", teamMembers: ["bia@example.test"], periodEnd: Date.parse("2027-06-01"), seats: 3 });
  const naoConfirmada = { id: "u9", email: "bia@example.test" };
  assert.notEqual(env.api.meView(naoConfirmada).plan?.id || env.api.meView(naoConfirmada).planId, "team");
  const confirmada = { id: "u9", email: "bia@example.test", emailVerified: true };
  const v = env.api.meView(confirmada);
  assert.equal(v.plan?.id || v.planId, "team");
});

test("A-12/A-13: tetos em USD, IA presa até o fim do job e saldo entre blocos de ata", () => {
  const server = read("server/server.js");
  assert.match(server, /AI_DEFAULT_DAILY_USD_LIMIT/);
  assert.match(server, /AI_DEFAULT_MONTHLY_USD_LIMIT/);
  assert.match(server, /aiDailyUsdLimit/);
  assert.match(server, /__aiHoldForJob/);
  assert.match(server, /aiBudgetLeft\(\)/);
  assert.match(read("server/billing.js"), /function aiBudgetLeft/);
  assert.match(read("app/app.js"), /vlt-aiDailyUsdLimit/);
  assert.match(read("app/billing-admin.js"), /features\.whatsappChip/);
  assert.match(server, /hasFeature\(auth\.user,\s*"customLogo"\)/);
});

/* ----------------------- Recursos e abuso de upload ----------------------- */

test("A-15: uploads em partes têm cota por usuário e checagem de armazenamento", () => {
  const server = read("server/server.js");
  assert.match(server, /MEDIA_UPLOADS_PER_USER/);
  assert.match(server, /TOO_MANY_UPLOADS/);
  const wa = read("server/whatsapp.js");
  assert.match(wa, /checkStorage/);
  assert.match(wa, /checkFileSize/);
});

/* ------------------------------- WhatsApp ------------------------------- */

test("A-16: números externos do chip não usam ferramentas destrutivas; exclusão pede confirmação", () => {
  for (const t of ["delete_card", "manage_lists", "send_file", "export_file"]) assert.ok(WhatsApp.RESTRICTED_TOOLS.has(t), t);
  const yes = ["Sim, pode confirmar.", "Yes, go ahead.", "Sí, confirma.", "Oui, confirme.", "Sì, conferma.", "Ja, bestätigen.", "是的，确认。", "sim", "ok"];
  for (const y of yes) assert.equal(WhatsApp.isConfirmationText(y), true, y);
  for (const n of ["Não, cancele.", "apague tudo", "talvez depois", ""]) assert.equal(WhatsApp.isConfirmationText(n), false, n);
  const wa = read("server/whatsapp.js");
  assert.match(wa, /CONFIRMATION_REQUIRED/);
  assert.match(wa, /wa_turn5:chip:/);
  assert.match(wa, /chipDailyCredits/);
  assert.match(wa, /ziza-evolution-webhook-v1/);
  assert.match(wa, /aiGate\([^)]*"whatsapp-intent"\)/);
});

/* ------------------------------ SMTP / SPF ------------------------------ */

test("A-17: SPF — pass/fail/none/include e IPs privados", async () => {
  const records = {
    "ok.example": [["v=spf1 ip4:203.0.113.0/24 include:_s.ok.example -all"]],
    "_s.ok.example": [["v=spf1 ip6:2001:db8::/32 -all"]],
    "soft.example": [["v=spf1 ~all"]]
  };
  const dns = {
    resolveTxt: async d => { if (records[d]) return records[d]; throw new Error("ENOTFOUND"); },
    resolveMx: async () => [], resolve4: async () => [], resolve6: async () => []
  };
  assert.equal(await Spf.spfCheck("ok.example", "203.0.113.9", { dns }), "pass");
  assert.equal(await Spf.spfCheck("ok.example", "2001:db8::5", { dns }), "pass");
  assert.equal(await Spf.spfCheck("ok.example", "198.51.100.7", { dns }), "fail");
  assert.equal(await Spf.spfCheck("soft.example", "198.51.100.7", { dns }), "softfail");
  assert.equal(await Spf.spfCheck("nada.example", "198.51.100.7", { dns }), "none");
  assert.equal(Spf.isLoopbackOrPrivateIp("127.0.0.1"), true);
  assert.equal(Spf.isLoopbackOrPrivateIp("::ffff:10.1.2.3"), true);
  assert.equal(Spf.isLoopbackOrPrivateIp("203.0.113.9"), false);
  assert.deepEqual(Spf.expandIpv6("::ffff:7f00:1").slice(5), [0xffff, 0x7f00, 0x0001]);
  const server = read("server/server.js");
  assert.match(server, /smtp_rcpt:/);
  assert.match(server, /smtp_data/);
  assert.match(server, /inboundSpfVerdict/);
  assert.match(server, /verifyCert = Boolean\(user && pass\)/);
});

/* --------------------- .ics, Splitwise, exclusão, SSRF --------------------- */

test("A-18..A-21: feed .ics público, Splitwise travado, pedido de exclusão só de editor e SSRF", () => {
  const ci = read("server/calendar-import.js");
  assert.ok(ci.includes("/^\\/api\\/calendar\\/[a-f0-9]{16,64}\\.ics$/i"), "rota pública do feed liberada");
  const server = read("server/server.js");
  assert.match(server, /ics_feed:/);
  assert.match(server, /timingSafeEqual/);
  assert.match(server, /splitwiseInviteToken\s*=\s*""|delete\s+trip\.splitwiseInviteToken|splitwiseInviteToken = null/);
  assert.match(server, /PIX_LOCKED/);
  assert.match(server, /swpub_act/);
  assert.match(server, /redirect:\s*"manual"/);
  assert.match(server, /Spf\.expandIpv6/);
  assert.match(server, /access !== "editor"/);
});

/* ------------------------ Sanitização HTML / SVG ------------------------ */

test("A-22: sanitização de SVG enviado e de ata gerada por IA (servidor = navegador)", () => {
  const svg = '<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]><svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script><image href="https://evil.example/a.png"/><use href="#ok"/><rect style="fill:url(http://evil.example/x)"/><rect fill="url(#g)"/></svg>';
  const out = HtmlSanitize.sanitizeSvgMarkup(svg);
  assert.doesNotMatch(out, /<!DOCTYPE|<!ENTITY|onload|<script|evil\.example/i);
  assert.match(out, /href="#ok"/);
  assert.match(out, /url\(#g\)/);

  const html = '<h2 onclick="x()">Ata</h2><p>a < b <b>ok</b><img src=x onerror=alert(1)><script>bad()</script><a href="javascript:1">l</a></p><table><tr><td colspan="2">c</td></tr></table>';
  const clean = HtmlSanitize.sanitizeMinutesHtml(html);
  assert.doesNotMatch(clean, /onclick|onerror|<img|<script|javascript:/i);
  assert.match(clean, /<h2>Ata<\/h2>/);
  assert.match(clean, /colspan="2"/);
  assert.match(clean, /a &lt; b/);

  // o mesmo resultado no navegador (shared-utils.js)
  const sandbox = { window: {}, globalThis: {} };
  const src = read("app/shared-utils.js");
  const fn = new Function("window", "self", "globalThis", "module", src + "\n;return (window.MyPlanUtils || globalThis.MyPlanUtils || (module.exports||{}));");
  const mod = { exports: {} };
  const utils = fn(sandbox.window, sandbox.window, sandbox.globalThis, mod);
  const browserClean = (utils.sanitizeMinutesHtml || mod.exports.sanitizeMinutesHtml)(html);
  assert.equal(browserClean, clean);
  assert.equal((utils.esc || mod.exports.esc)("a'b\"<"), "a&#39;b&quot;&lt;");
  assert.match(read("server/brand-icon.js"), /sanitizeSvgMarkup/);
  assert.match(read("app/agenda.js"), /sanitizeMinutesHtml/);
});

/* --------------------------- Integrações Google --------------------------- */

test("A-23: Agenda com escopo calendar.app.created, Drive por projeto e Maps com geocodeLocation", () => {
  const cal = read("app/calendar.js");
  assert.match(cal, /calendar\.app\.created/);
  assert.doesNotMatch(cal, /auth\/calendar"/);
  const drive = read("app/drive.js");
  assert.match(drive, /ensureProjectFolder/);
  assert.match(drive, /driveFolderIds/);
  assert.match(read("app/maps.js"), /geocodeLocation:\s*resolvePlaceStandard/);
});

test("v218+: cache-busting coerente", () => {
  const ver = Number(JSON.parse(read("package.json")).version.split(".")[0]);
  assert.ok(ver >= 218);
  assert.match(read("app/sw.js"), new RegExp(`my-plan-v${ver}`));
  assert.match(read("app/index.html"), new RegExp(`\\?v=${ver}`));
});
