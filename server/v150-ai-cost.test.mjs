/* ==========================================================================
   v150 — Custo real da IA:
   · créditos em escala ×10 (migração da configuração e dos saldos);
   · cobrança pelo uso real (mínimo da ação ou tokens gastos, o que for maior);
   · bônus de indicação só no primeiro pagamento;
   · chamadas ao Gemini com raciocínio controlado e chave fora da URL.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);
const Billing = require("./billing.js");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");

function makeCtx(db = { users: {}, trips: {}, shares: [], attachments: {} }) {
  let authUser = null;
  const api = Billing.install({
    getDb: () => db, saveDb: () => {}, sendJson: () => {}, readBody: async () => ({}),
    getAuthUser: () => (authUser ? { user: authUser } : null),
    isSuperAdminEmail: () => false, findUserByAnyEmail: () => null, getUserOwnGeminiKey: () => "",
    now: () => Date.parse("2026-12-13T12:00:00Z")
  });
  return { db, api, setAuth: u => { authUser = u; } };
}

test("migração ×10: padrões antigos viram os novos e saldos são multiplicados", () => {
  const old = Billing.defaultConfig();
  old.version = 1;
  old.plans.find(p => p.id === "plus").limits.aiCreditsMonthly = 150;
  old.plans.find(p => p.id === "pro").limits.aiCreditsMonthly = 500;
  old.plans.find(p => p.id === "team").limits.aiCreditsMonthly = 333; // personalizado
  old.packs = [{ id: "p100", credits: 100, active: true, prices: { BRL: 9.9, USD: 2.49 } }, { id: "p300", credits: 300, active: true, prices: { BRL: 24.9, USD: 5.99 } }, { id: "p1000", credits: 1000, active: true, prices: { BRL: 59.9, USD: 14.99 } }];
  old.aiCosts = { default: 1, "ask-project": 1, bizagi: 5, "whatsapp-text": 2 };
  old.trial.credits = 50; old.welcomeCredits = 15;
  old.referral = { enabled: true, referrerCredits: 50, referredCredits: 25, maxPerMonth: 20 };
  delete old.metering;
  const db = { users: {}, trips: {}, shares: [], attachments: {}, billing: { config: old, accounts: { u1: { userId: "u1", monthlyCredits: 120, bonusCredits: 7 } } } };
  const { api } = makeCtx(db);
  const c = api.store().config;
  assert.equal(c.version, 2);
  assert.equal(c.plans.find(p => p.id === "plus").limits.aiCreditsMonthly, 600);
  assert.equal(c.plans.find(p => p.id === "pro").limits.aiCreditsMonthly, 2000);
  assert.equal(c.plans.find(p => p.id === "team").limits.aiCreditsMonthly, 3330, "valor personalizado ×10");
  assert.deepEqual(c.packs.map(k => [k.credits, k.prices.BRL]), [[1000, 14.9], [3000, 39.9], [10000, 119.9]]);
  assert.equal(c.aiCosts["ask-project"], 10);
  assert.equal(c.aiCosts.bizagi, 50);
  assert.equal(c.trial.credits, 300);
  assert.equal(c.welcomeCredits, 100);
  assert.equal(c.referral.referrerCredits, 500);
  assert.equal(c.referral.requirePayment, true);
  assert.equal(c.metering.enabled, true);
  assert.equal(db.billing.accounts.u1.monthlyCredits, 1200);
  assert.equal(db.billing.accounts.u1.bonusCredits, 70);
  // Não migra de novo
  api.store();
  assert.equal(db.billing.accounts.u1.monthlyCredits, 1200);
});

test("cobrança pelo uso real: mínimo da ação ou tokens gastos, o que for maior", async () => {
  const { db, api, setAuth } = makeCtx();
  const u = (db.users.u1 = { id: "u1", email: "ana@example.test" });
  setAuth(u);
  api.account("u1").bonusCredits = 5000;
  // Custo real em US$ (preço padrão: 1,50 entrada / 7,50 saída+raciocínio por 1M)
  assert.equal(api.costUsdOf({ promptTokenCount: 1_000_000, candidatesTokenCount: 0 }), 1.5);
  assert.equal(api.costUsdOf({ promptTokenCount: 0, candidatesTokenCount: 500_000, thoughtsTokenCount: 500_000 }), 7.5);
  // Pergunta curta: fica no mínimo (10)
  await (async () => {
    api.aiPrecheck({ method: "POST" }, "/api/ai/ask-project");
    api.addAiUsage({ promptTokenCount: 2000, candidatesTokenCount: 300 });
    api.onAiSuccess("system");
  })();
  assert.equal(api.meView(u).credits.balance, 4990);
  // Áudio longo (60 min ≈ 115 mil tokens + transcrição): cobra pelo uso real, em duas chamadas
  await (async () => {
    api.aiPrecheck({ method: "POST" }, "/api/ai/audio-to-minutes");
    api.addAiUsage({ promptTokenCount: 115000, candidatesTokenCount: 15000 });
    api.onAiSuccess("system");
    api.addAiUsage({ promptTokenCount: 5000, candidatesTokenCount: 2000 });
    api.onAiSuccess("system");
  })();
  const usd = (120000 * 1.5 + 17000 * 7.5) / 1e6;
  const expected = Math.ceil((usd * 5.5) / 0.005);
  assert.ok(expected > 30, "bem acima do mínimo antigo");
  assert.equal(api.meView(u).credits.balance, 4990 - expected);
  const last = api.store().ledger.at(-1);
  assert.equal(last.action, "audio-to-minutes");
  assert.equal(last.credits, expected, "uma linha por requisição, com o total");
  assert.ok(Math.abs(last.costUsd - usd) < 1e-6);
  // Nunca fica negativo
  api.account("u1").bonusCredits = 40; api.account("u1").monthlyCredits = 0;
  await (async () => {
    api.aiPrecheck({ method: "POST" }, "/api/ai/report-draft");
    api.addAiUsage({ promptTokenCount: 60000, candidatesTokenCount: 6000 });
    api.onAiSuccess("system");
  })();
  assert.equal(api.meView(u).credits.balance, 0);
  assert.ok(api.store().ledger.at(-1).short > 0, "registra o que faltou");
});

test("chamadas ao Gemini: raciocínio controlado, teto de saída e chave fora da URL", () => {
  const src = read("server/server.js");
  assert.ok(!/generateContent\?key=/.test(src), "chave não vai na URL do generateContent");
  assert.ok(!/v1beta\/models\?key=/.test(src), "nem na listagem de modelos");
  assert.match(src, /"x-goog-api-key": apiKey/);
  assert.match(src, /function thinkingConfigFor\(model, level\)/);
  assert.match(src, /maxOutputTokens = (callOpts\?\.maxOut \|\| )?aiProfile\.maxOut/);
  assert.match(src, /analyze-activity", "analyze-tickets", "email-to-card"/);
  const wa = read("server/whatsapp.js");
  assert.match(wa, /thinkingLevel: "low"/);
  assert.match(wa, /chargeCredits\(payer, action, cost, out\.costUsd \|\| 0\)/);
});
