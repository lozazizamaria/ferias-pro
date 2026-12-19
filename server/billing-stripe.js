/* ==========================================================================
   Ziza — Adaptador do Stripe para a Monetização (v128)
   - Zero dependências: fetch nativo (Node >= 18) + node:crypto.
   - Checkout hospedado do Stripe com os preços do próprio app (price_data):
     o Super Admin muda preços no Ziza e o Stripe cobra o valor novo,
     sem cadastrar produtos/preços no painel do Stripe.
   - Webhook com verificação de assinatura (Stripe-Signature, HMAC-SHA256,
     tolerância de 5 min, comparação em tempo constante) e idempotência.
   - Portal do cliente (trocar cartão, faturas, cancelar) e cancelamento /
     reativação da renovação.
   As chaves vêm do .env (STRIPE_SECRET_KEY / STRIPE_WEBHOOK_SECRET) ou do
   Cofre de Credenciais (AES-256-GCM). Nunca são gravadas em log.
   ========================================================================== */
"use strict";
const crypto = require("node:crypto");

const API = "https://api.stripe.com/v1";
const SIG_TOLERANCE_SEC = 300;
const MAX_WEBHOOK_BYTES = 1024 * 1024;
/* v218 (M-06): guarda só eventos tratados, o bastante para cobrir a janela de
   reenvio de 72h do Stripe com folga. */
const EVENTS_KEEP = 5000;
const HANDLED_EVENTS = new Set([
  "checkout.session.completed", "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed", "checkout.session.expired",
  "invoice.paid", "invoice.payment_failed",
  "customer.subscription.updated", "customer.subscription.deleted",
  "charge.refunded", "charge.dispute.created"
]);
const DAY = 24 * 60 * 60 * 1000;

/** Codifica objetos aninhados no formato application/x-www-form-urlencoded do Stripe (a[b][0][c]=v). */
function encodeForm(obj, prefix = "", out = []) {
  for (const [k, v] of Object.entries(obj || {})) {
    if (v === undefined || v === null || v === "") continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (Array.isArray(v)) v.forEach((item, i) => {
      if (item && typeof item === "object") encodeForm(item, `${key}[${i}]`, out);
      else out.push(`${encodeURIComponent(`${key}[${i}]`)}=${encodeURIComponent(String(item))}`);
    });
    else if (typeof v === "object") encodeForm(v, key, out);
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
  }
  return out.join("&");
}

/** Valor em centavos (BRL/USD têm 2 casas). */
const toMinor = amount => Math.max(0, Math.round(Number(amount || 0) * 100));

/** Verifica o cabeçalho Stripe-Signature: t=timestamp,v1=hmac[,v1=...]. */
function verifySignature(rawBody, header, secret, nowSec = Math.floor(Date.now() / 1000)) {
  if (!secret || !header || !rawBody) return false;
  const parts = String(header).split(",").map(s => s.trim());
  const t = Number((parts.find(p => p.startsWith("t=")) || "").slice(2));
  const sigs = parts.filter(p => p.startsWith("v1=")).map(p => p.slice(3));
  if (!Number.isFinite(t) || !sigs.length) return false;
  if (Math.abs(nowSec - t) > SIG_TOLERANCE_SEC) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${t}.${rawBody.toString("utf8")}`).digest("hex");
  const exp = Buffer.from(expected, "utf8");
  return sigs.some(s => {
    const got = Buffer.from(String(s), "utf8");
    return got.length === exp.length && crypto.timingSafeEqual(got, exp);
  });
}

function readRaw(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", c => {
      size += c.length;
      if (size > MAX_WEBHOOK_BYTES) { reject(new Error("PAYLOAD_TOO_LARGE")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

/**
 * opts.getKeys(): { secretKey, webhookSecret }
 * opts.fetchImpl: para testes (padrão: fetch global)
 */
function create(opts = {}) {
  const getKeys = opts.getKeys || (() => ({}));
  const fetchImpl = opts.fetchImpl || ((...a) => fetch(...a));
  const log = opts.log || (() => {});

  const keys = () => {
    const k = getKeys() || {};
    return { secretKey: String(k.secretKey || "").trim(), webhookSecret: String(k.webhookSecret || "").trim() };
  };
  const configured = () => /^(sk|rk)_(test|live)_/.test(keys().secretKey);
  const liveMode = () => /^(sk|rk)_live_/.test(keys().secretKey);

  async function call(method, path, params, idemKey) {
    const { secretKey } = keys();
    if (!secretKey) throw Object.assign(new Error("Stripe não configurado."), { code: "GATEWAY_UNAVAILABLE" });
    const body = params ? encodeForm(params) : undefined;
    const url = method === "GET" && body ? `${API}${path}?${body}` : `${API}${path}`;
    const res = await fetchImpl(url, {
      method,
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
        ...(method === "POST" && idemKey ? { "Idempotency-Key": idemKey } : {})
      },
      body: method === "GET" ? undefined : body
    });
    let data = {};
    try { data = await res.json(); } catch {}
    if (!res.ok) {
      const msg = data?.error?.message || `Stripe HTTP ${res.status}`;
      log("stripe.error", { path, status: res.status, type: data?.error?.type || "" });
      throw Object.assign(new Error(msg), { code: "STRIPE_ERROR", status: res.status });
    }
    return data;
  }

  /** Cria a sessão de Checkout hospedada e devolve { redirectUrl, sessionId }. */
  async function createCheckout({ co, user, plan, acc, successUrl, cancelUrl, productName }) {
    const currency = String(co.currency || "USD").toLowerCase();
    const recurring = co.kind === "plan";
    const seats = Math.max(1, Number(co.seats) || 1);
    const unitAmount = recurring && plan && plan.perSeat ? toMinor(co.amount / seats) : toMinor(co.amount);
    const quantity = recurring && plan && plan.perSeat ? seats : 1;
    const meta = { coId: co.id, userId: co.userId, kind: co.kind, planId: co.planId || "", packId: co.packId || "" };
    const params = {
      mode: recurring ? "subscription" : "payment",
      success_url: successUrl,
      cancel_url: cancelUrl,
      client_reference_id: co.id,
      locale: "auto",
      allow_promotion_codes: "true",
      metadata: meta,
      line_items: [{
        quantity,
        price_data: {
          currency,
          unit_amount: unitAmount,
          product_data: { name: String(productName || "Ziza").slice(0, 250) },
          ...(recurring ? { recurring: { interval: co.interval === "year" ? "year" : "month" } } : {})
        }
      }]
    };
    if (acc && acc.stripeCustomerId) params.customer = acc.stripeCustomerId;
    else {
      if (user && user.email) params.customer_email = user.email;
      if (!recurring) params.customer_creation = "always";
    }
    if (recurring) params.subscription_data = { metadata: meta };
    else params.payment_intent_data = { metadata: meta };
    const s = await call("POST", "/checkout/sessions", params, `myplan_${co.id}`);
    return { redirectUrl: s.url, sessionId: s.id };
  }

  async function createPortal(customerId, returnUrl) {
    const s = await call("POST", "/billing_portal/sessions", { customer: customerId, return_url: returnUrl });
    return s.url;
  }

  async function setCancelAtPeriodEnd(subscriptionId, cancel) {
    return call("POST", `/subscriptions/${encodeURIComponent(subscriptionId)}`, { cancel_at_period_end: cancel ? "true" : "false" });
  }

  async function cancelNow(subscriptionId) {
    return call("DELETE", `/subscriptions/${encodeURIComponent(subscriptionId)}`);
  }

  const periodEndOf = sub => {
    const sec = Number(sub?.current_period_end || sub?.items?.data?.[0]?.current_period_end || 0);
    return sec > 0 ? sec * 1000 : 0;
  };

  /**
   * Processa o webhook. helpers: { store, saveDb, applyPaidCheckout, account, planById, now }
   * Responde 400 em assinatura inválida, 200 nos demais casos (inclusive eventos ignorados).
   */
  async function handleWebhook(req, helpers) {
    const { webhookSecret } = keys();
    if (!webhookSecret) return { status: 503, body: { ok: false, error: "Segredo do webhook do Stripe não configurado." } };
    let raw;
    try { raw = await readRaw(req); } catch { return { status: 413, body: { ok: false } }; }
    if (!verifySignature(raw, req.headers["stripe-signature"], webhookSecret, Math.floor(helpers.now() / 1000))) {
      log("stripe.bad_signature", {});
      return { status: 400, body: { ok: false, error: "Assinatura inválida." } };
    }
    let evt;
    try { evt = JSON.parse(raw.toString("utf8")); } catch { return { status: 400, body: { ok: false } }; }
    const b = helpers.store();
    if (!Array.isArray(b.stripeEvents)) b.stripeEvents = [];
    if (evt.id && b.stripeEvents.includes(evt.id)) return { status: 200, body: { ok: true, duplicate: true } };

    const obj = evt.data && evt.data.object ? evt.data.object : {};
    const findAccBySub = subId => subId ? Object.values(b.accounts).find(a => a.stripeSubscriptionId === subId) : null;
    let changed = false;

    const completeSession = s => {
      const coId = s?.metadata?.coId || s?.client_reference_id;
      const co = coId ? b.checkouts[coId] : null;
      if (!co) return;
      const paid = s.payment_status === "paid" || s.payment_status === "no_payment_required";
      if (!paid) { co.status = "processing"; changed = true; return; }
      const acc = helpers.account(co.userId);
      const oldSub = acc.stripeSubscriptionId;
      if (s.customer) acc.stripeCustomerId = String(s.customer);
      co.mode = "gateway";
      co.gateway = "stripe";
      co.stripeSession = s.id;
      if (s.payment_intent) co.stripePaymentIntent = String(s.payment_intent);
      helpers.applyPaidCheckout(co);
      if (co.kind === "plan" && s.subscription) {
        acc.stripeSubscriptionId = String(s.subscription);
        acc.gateway = "stripe";
        acc.paymentFailedAt = 0;
        // troca de plano: a assinatura anterior é encerrada para não cobrar duas vezes
        if (oldSub && oldSub !== acc.stripeSubscriptionId) cancelNow(oldSub).catch(() => {});
      } else if (co.kind === "founder") {
        acc.gateway = "stripe";
        if (oldSub) { cancelNow(oldSub).catch(() => {}); acc.stripeSubscriptionId = ""; }
      }
      changed = true;
    };

    switch (evt.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
        completeSession(obj);
        break;
      case "checkout.session.async_payment_failed":
      case "checkout.session.expired": {
        const co = b.checkouts[obj?.metadata?.coId || obj?.client_reference_id];
        if (co && co.status !== "paid") { co.status = evt.type.endsWith("expired") ? "expired" : "declined"; changed = true; }
        break;
      }
      case "invoice.paid": {
        const subId = obj.subscription || obj.parent?.subscription_details?.subscription;
        const acc = findAccBySub(subId);
        if (!acc) break;
        const line = obj.lines?.data?.[0];
        const end = Number(line?.period?.end || 0) * 1000;
        if (end > (acc.periodEnd || 0)) { acc.periodStart = Number(line?.period?.start || 0) * 1000 || helpers.now(); acc.periodEnd = end; }
        acc.status = "active";
        acc.paymentFailedAt = 0;
        if (obj.billing_reason === "subscription_cycle") {
          const plan = helpers.planById(acc.planId);
          acc.monthlyCredits = (plan?.limits.aiCreditsMonthly || 0) * (plan?.perSeat ? acc.seats || 1 : 1);
          acc.creditsResetAt = helpers.now() + 30 * DAY;
          b.payments.push({ id: obj.id, ts: helpers.now(), userId: acc.userId, kind: "renewal", planId: acc.planId, interval: acc.interval, seats: acc.seats, currency: String(obj.currency || "").toUpperCase(), amount: Number(obj.amount_paid || 0) / 100, method: "stripe", mode: "gateway" });
        }
        changed = true;
        break;
      }
      case "invoice.payment_failed": {
        const acc = findAccBySub(obj.subscription || obj.parent?.subscription_details?.subscription);
        if (acc) { acc.paymentFailedAt = helpers.now(); acc.status = "past_due"; changed = true; }
        break;
      }
      case "customer.subscription.updated": {
        const acc = findAccBySub(obj.id);
        if (!acc) break;
        acc.cancelAtPeriodEnd = Boolean(obj.cancel_at_period_end);
        const end = periodEndOf(obj);
        // v218 (C-07): o período só avança com a assinatura em dia
        if (end && (obj.status === "active" || obj.status === "trialing")) acc.periodEnd = end;
        const qty = Number(obj.items?.data?.[0]?.quantity || 0);
        const plan = helpers.planById(acc.planId);
        if (qty > 0 && plan && plan.perSeat) acc.seats = qty;
        if (obj.status === "active" || obj.status === "trialing") acc.status = "active";
        else if (obj.status === "past_due") acc.status = "past_due";
        else if (obj.status === "unpaid" || obj.status === "incomplete_expired") {
          /* v218 (C-07): sem pagamento definitivo → volta para o Free (sem cota nova) */
          acc.planId = "free";
          acc.status = "active";
          acc.periodEnd = null;
          acc.cancelAtPeriodEnd = false;
          acc.seats = 1;
          acc.creditsResetAt = 0;
          acc.monthlyCredits = 0;
          acc.stripeSubscriptionId = "";
        }
        changed = true;
        break;
      }
      case "charge.refunded":
      case "charge.dispute.created": {
        /* v218 (M-06): estorno total ou contestação desfazem a compra avulsa/vitalícia. */
        const charge = evt.type === "charge.dispute.created" ? null : obj;
        if (charge && charge.refunded !== true) break; // estorno parcial: só registro manual
        const pi = String((charge ? charge.payment_intent : obj.payment_intent) || "");
        if (!pi) break;
        const co = Object.values(b.checkouts || {}).find(c => c && c.stripePaymentIntent === pi);
        if (!co || co.status === "refunded") break;
        const acc = helpers.account(co.userId);
        if (co.kind === "pack") {
          acc.bonusCredits = Math.max(0, (acc.bonusCredits || 0) - (Number(co.credits) || 0));
        } else if (co.kind === "founder" || (co.kind === "plan" && !acc.stripeSubscriptionId)) {
          acc.planId = "free";
          acc.status = "active";
          acc.lifetime = false;
          acc.periodEnd = null;
          acc.cancelAtPeriodEnd = false;
          acc.seats = 1;
          acc.monthlyCredits = 0;
          acc.creditsResetAt = 0;
        }
        co.status = "refunded";
        co.refundedAt = helpers.now();
        log("stripe.refund_applied", { coId: co.id, kind: co.kind, type: evt.type });
        changed = true;
        break;
      }
      case "customer.subscription.deleted": {
        const acc = findAccBySub(obj.id);
        if (!acc) break;
        acc.planId = "free";
        acc.status = "active";
        acc.periodEnd = null;
        acc.cancelAtPeriodEnd = false;
        acc.seats = 1;
        acc.creditsResetAt = 0;
        acc.stripeSubscriptionId = "";
        changed = true;
        break;
      }
      default:
        break;
    }
    if (evt.id && HANDLED_EVENTS.has(evt.type)) {
      b.stripeEvents.push(evt.id);
      if (b.stripeEvents.length > EVENTS_KEEP) b.stripeEvents.splice(0, b.stripeEvents.length - EVENTS_KEEP);
    }
    if (changed || evt.id) helpers.saveDb();
    return { status: 200, body: { ok: true } };
  }

  return { configured, liveMode, createCheckout, createPortal, setCancelAtPeriodEnd, cancelNow, handleWebhook };
}

module.exports = { create, verifySignature, encodeForm, toMinor };
