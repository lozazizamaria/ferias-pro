/* ==========================================================================
   v128 — Stripe: Checkout com price_data do catálogo, webhook assinado e
   idempotente, portal do cliente, cancelamento sincronizado e Cofre.
   Nenhuma chamada real: fetch falso e chaves fictícias de teste.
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
const read = rel => fs.readFileSync(path.join(ROOT_DIR, rel), "utf8");

const FAKE_SK = "sk_test_FAKE0000000000000000";
const FAKE_WH = "whsec_FAKE0000000000000000";

function sign(payload, secret, t) {
  const sig = crypto.createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex");
  return `t=${t},v1=${sig}`;
}

function makeEnv({ keys = { secretKey: FAKE_SK, webhookSecret: FAKE_WH } } = {}) {
  const db = { users: {}, trips: {}, shares: [], attachments: {} };
  let clock = Date.parse("2026-12-12T12:00:00Z");
  let authUser = null;
  let body = {};
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    const p = new URLSearchParams(init.body || "");
    if (url.endsWith("/checkout/sessions")) return { ok: true, status: 200, json: async () => ({ id: "cs_test_1", url: "https://checkout.stripe.com/c/pay/cs_test_1", params: p }) };
    if (url.endsWith("/billing_portal/sessions")) return { ok: true, status: 200, json: async () => ({ url: "https://billing.stripe.com/p/session/x" }) };
    if (url.includes("/subscriptions/")) return { ok: true, status: 200, json: async () => ({ id: url.split("/").pop() }) };
    return { ok: false, status: 400, json: async () => ({ error: { message: "bad" } }) };
  };
  const gateway = Stripe.create({ getKeys: () => keys, fetchImpl });
  const ctx = {
    getDb: () => db, saveDb: () => {},
    sendJson: (res, status, payload) => { res.status = status; res.payload = payload; },
    readBody: async () => body,
    getAuthUser: () => (authUser ? { user: authUser } : null),
    isSuperAdminEmail: () => false,
    findUserByAnyEmail: () => null,
    getUserOwnGeminiKey: () => "",
    getAppBaseUrl: () => "https://app.example.test",
    now: () => clock,
    gateway
  };
  const api = Billing.install(ctx);
  api.store().config.simulatedCheckout = false;
  const call = async (method, pathname, b = {}, headers = {}) => {
    body = b;
    const res = {};
    await api.handle({ method, headers }, res, pathname);
    return res;
  };
  const webhook = async (evt, { secret = FAKE_WH, t = Math.floor(clock / 1000) } = {}) => {
    const raw = JSON.stringify(evt);
    const req = new EventEmitter();
    req.method = "POST";
    req.headers = { "stripe-signature": sign(raw, secret, t) };
    req.destroy = () => {};
    setImmediate(() => { req.emit("data", Buffer.from(raw)); req.emit("end"); });
    const res = {};
    await api.handle(req, res, "/api/billing/stripe/webhook");
    return res;
  };
  return { db, api, calls, call, webhook, setAuth: u => { authUser = u; }, advance: ms => { clock += ms; } };
}

test("assinatura do webhook: válida, adulterada, fora da tolerância e segredo errado", () => {
  const raw = Buffer.from('{"id":"evt_1"}');
  const t = 1_800_000_000;
  const hdr = sign(raw.toString(), FAKE_WH, t);
  assert.equal(Stripe.verifySignature(raw, hdr, FAKE_WH, t + 10), true);
  assert.equal(Stripe.verifySignature(Buffer.from('{"id":"evt_2"}'), hdr, FAKE_WH, t), false);
  assert.equal(Stripe.verifySignature(raw, hdr, FAKE_WH, t + 301), false);
  assert.equal(Stripe.verifySignature(raw, hdr, "whsec_other", t), false);
  assert.equal(Stripe.verifySignature(raw, "", FAKE_WH, t), false);
});

test("form encoding aninhado do Stripe", () => {
  const s = Stripe.encodeForm({ mode: "payment", line_items: [{ quantity: 2, price_data: { currency: "brl", unit_amount: 1490 } }], metadata: { a: "x y" }, skip: "" });
  assert.equal(decodeURIComponent(s), "mode=payment&line_items[0][quantity]=2&line_items[0][price_data][currency]=brl&line_items[0][price_data][unit_amount]=1490&metadata[a]=x y");
  assert.equal(Stripe.toMinor(14.9), 1490);
});

test("checkout de plano por assento abre o Stripe com preço do catálogo e recorrência", async () => {
  const env = makeEnv();
  const u = (env.db.users.u1 = { id: "u1", email: "ana@example.test", name: "Ana" });
  env.setAuth(u);
  const res = await env.call("POST", "/api/billing/checkout", { kind: "plan", planId: "team", interval: "month", seats: 3, currency: "BRL" });
  assert.equal(res.status, 201);
  assert.equal(res.payload.checkout.redirectUrl, "https://checkout.stripe.com/c/pay/cs_test_1");
  const sent = env.calls[0];
  assert.match(sent.init.headers.Authorization, /^Bearer sk_test_/);
  assert.match(sent.init.headers["Idempotency-Key"], /^myplan_co_/);
  const p = new URLSearchParams(sent.init.body);
  const team = env.api.store().config.plans.find(x => x.id === "team");
  assert.equal(p.get("mode"), "subscription");
  assert.equal(p.get("line_items[0][quantity]"), "3");
  assert.equal(p.get("line_items[0][price_data][currency]"), "brl");
  assert.equal(p.get("line_items[0][price_data][unit_amount]"), String(Math.round(team.prices.BRL.month * 100)));
  assert.equal(p.get("line_items[0][price_data][recurring][interval]"), "month");
  assert.equal(p.get("customer_email"), "ana@example.test");
  assert.match(p.get("success_url"), /^https:\/\/app\.example\.test\/\?billing=success&co=co_/);
  assert.equal(p.get("metadata[coId]"), res.payload.checkout.id);
});

test("webhook: pagamento conclui o plano, é idempotente, renova, falha e encerra", async () => {
  const env = makeEnv();
  const u = (env.db.users.u1 = { id: "u1", email: "ana@example.test" });
  env.setAuth(u);
  const co = (await env.call("POST", "/api/billing/checkout", { kind: "plan", planId: "pro", interval: "year", currency: "USD" })).payload.checkout;

  const bad = await env.webhook({ id: "evt_x", type: "checkout.session.completed", data: { object: {} } }, { secret: "whsec_wrong" });
  assert.equal(bad.status, 400, "assinatura inválida é recusada");

  const done = { id: "evt_1", type: "checkout.session.completed", data: { object: { id: "cs_test_1", client_reference_id: co.id, metadata: { coId: co.id }, payment_status: "paid", customer: "cus_1", subscription: "sub_1" } } };
  assert.equal((await env.webhook(done)).status, 200);
  let acc = env.api.account("u1");
  assert.equal(acc.planId, "pro");
  assert.equal(acc.interval, "year");
  assert.equal(acc.stripeCustomerId, "cus_1");
  assert.equal(acc.stripeSubscriptionId, "sub_1");
  assert.equal(acc.simulated, false);
  const paymentsAfter = env.api.store().payments.length;
  const dup = await env.webhook(done);
  assert.equal(dup.payload.duplicate, true);
  assert.equal(env.api.store().payments.length, paymentsAfter, "evento repetido não paga duas vezes");

  const status = await env.call("GET", `/api/billing/checkout/${co.id}`);
  assert.equal(status.payload.checkout.status, "paid");
  assert.equal(status.payload.billing.portal, true);

  // vencido mas dentro da carência do Stripe: continua no plano; invoice.paid avança o período
  const nextEnd = acc.periodEnd + 365 * 86400000;
  env.advance(366 * 86400000);
  assert.equal(env.api.account("u1").planId, "pro");
  await env.webhook({ id: "evt_2", type: "invoice.paid", data: { object: { id: "in_2", subscription: "sub_1", billing_reason: "subscription_cycle", currency: "usd", amount_paid: 9900, lines: { data: [{ period: { start: Math.floor((nextEnd - 365 * 86400000) / 1000), end: Math.floor(nextEnd / 1000) } }] } } } });
  acc = env.api.account("u1");
  assert.equal(acc.periodEnd, Math.floor(nextEnd / 1000) * 1000);
  assert.equal(env.api.store().payments.at(-1).kind, "renewal");

  await env.webhook({ id: "evt_3", type: "invoice.payment_failed", data: { object: { subscription: "sub_1" } } });
  assert.equal(env.api.meView(u).subscription.pastDue, true);

  await env.webhook({ id: "evt_4", type: "customer.subscription.updated", data: { object: { id: "sub_1", status: "active", cancel_at_period_end: true, items: { data: [{ quantity: 1 }] } } } });
  assert.equal(env.api.account("u1").cancelAtPeriodEnd, true);
  assert.equal(env.api.account("u1").status, "active");

  await env.webhook({ id: "evt_5", type: "customer.subscription.deleted", data: { object: { id: "sub_1" } } });
  assert.equal(env.api.account("u1").planId, "free");
});

test("pacote de créditos: pagamento único soma créditos; portal e cancelamento falam com o Stripe", async () => {
  const env = makeEnv();
  const u = (env.db.users.u1 = { id: "u1", email: "ana@example.test" });
  env.setAuth(u);
  const before = env.api.meView(u).credits.balance;
  const co = (await env.call("POST", "/api/billing/checkout", { kind: "pack", packId: "p1000", currency: "BRL" })).payload.checkout;
  const p = new URLSearchParams(env.calls[0].init.body);
  assert.equal(p.get("mode"), "payment");
  assert.equal(p.get("line_items[0][price_data][recurring][interval]"), null);
  await env.webhook({ id: "evt_p", type: "checkout.session.completed", data: { object: { id: "cs_p", metadata: { coId: co.id }, payment_status: "paid", customer: "cus_9" } } });
  assert.equal(env.api.meView(u).credits.balance, before + 1000);

  const portal = await env.call("POST", "/api/billing/portal");
  assert.equal(portal.payload.url, "https://billing.stripe.com/p/session/x");

  // assinatura recorrente + cancelamento sincronizado
  const co2 = (await env.call("POST", "/api/billing/checkout", { kind: "plan", planId: "plus", interval: "month", currency: "BRL" })).payload.checkout;
  await env.webhook({ id: "evt_s", type: "checkout.session.completed", data: { object: { id: "cs_s", metadata: { coId: co2.id }, payment_status: "paid", customer: "cus_9", subscription: "sub_9" } } });
  const cancel = await env.call("POST", "/api/billing/cancel");
  assert.equal(cancel.status, 200);
  const last = env.calls.at(-1);
  assert.match(last.url, /\/subscriptions\/sub_9$/);
  assert.equal(new URLSearchParams(last.init.body).get("cancel_at_period_end"), "true");
});

test("sem chaves: checkout real responde 503 e webhook 503 (nada é ativado)", async () => {
  const env = makeEnv({ keys: {} });
  const u = (env.db.users.u1 = { id: "u1", email: "ana@example.test" });
  env.setAuth(u);
  const res = await env.call("POST", "/api/billing/checkout", { kind: "plan", planId: "plus", currency: "BRL" });
  assert.equal(res.status, 503);
  assert.equal(res.payload.code, "GATEWAY_UNAVAILABLE");
  const wh = await env.webhook({ id: "evt", type: "checkout.session.completed", data: { object: {} } });
  assert.equal(wh.status, 503);
});

test("servidor: chaves do .env ou do Cofre cifrado, validadas, e rota do webhook", () => {
  const srv = read("server/server.js");
  assert.match(srv, /const ENV_STRIPE_SECRET_KEY = \(process\.env\.STRIPE_SECRET_KEY/);
  assert.match(srv, /decryptSecret\(sys\.stripeSecretKeyEnc\)/);
  assert.match(srv, /setSecret\("stripeWebhookSecret", "clearStripeWebhookSecret", "stripeWebhookSecretEnc"\)/);
  assert.match(srv, /\^whsec_\[A-Za-z0-9\]\+\$/);
  assert.match(srv, /BillingStripe\.create\(/);
  assert.match(srv, /\/api\/billing\/stripe\/webhook/);
  assert.ok(!/sk_live_[A-Za-z0-9]{10,}/.test(srv + read("server/billing-stripe.js") + read("app/app.js")), "nenhuma chave real no código");
});

test("app: redireciona ao Stripe, trata o retorno, portal e textos nos 7 idiomas", () => {
  const js = read("app/billing.js");
  assert.match(js, /async function handleGatewayReturn\(\)/);
  assert.match(js, /api\(\)\.billingCheckoutStatus\(coId\)/);
  assert.match(js, /data-mpb="portal"/);
  assert.match(read("app/api.js"), /billingPortal = \(\) => billingCall\("\/api\/billing\/portal"/);
  assert.match(read("app/app.js"), /id="vlt-stripeWebhookSecret"/);
  for (const code of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const j = JSON.parse(read(`app/locales/${code}.json`).replace(/^﻿/, ""));
    for (const k of ["secure", "canceled", "processing"]) assert.ok(j.billing.co[k], `${code} billing.co.${k}`);
    assert.ok(j.billing.portal, `${code} billing.portal`);
    assert.ok(j.billing.st.pastDue, `${code} billing.st.pastDue`);
  }
});
