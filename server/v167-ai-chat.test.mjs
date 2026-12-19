/* ==========================================================================
   v167 — "Ziza": a IA dentro do app (mesmo cérebro do Copiloto do WhatsApp)
   - rota /api/whatsapp/app-chat: saldo, histórico, conversa, nova conversa;
   - cobra os mesmos créditos (texto 20), sabe o projeto/cartão abertos;
   - pedido de confirmação vira botões ([[CONFIRM]] não aparece para a pessoa);
   - botão flutuante e painel no app, nos 7 idiomas.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const WhatsApp = require(path.join(ROOT, "server", "whatsapp.js"));
const Billing = require(path.join(ROOT, "server", "billing.js"));
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");

function makeEnv({ rateLimit = null } = {}) {
  const db = { users: {}, trips: {}, shares: [], attachments: {}, whatsapp: {} };
  let authUser = null;
  const geminiQueue = [];
  const geminiCalls = [];
  const fetchImpl = async (url, opts = {}) => {
    const body = opts.body ? JSON.parse(opts.body) : null;
    if (url.includes("generativelanguage.googleapis.com")) {
      geminiCalls.push(body);
      const next = geminiQueue.shift() || { text: "ok" };
      return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { role: "model", parts: [{ text: next.text }] } }], usageMetadata: { totalTokenCount: 42 } }) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const ctxBase = {
    getDb: () => db, saveDb: () => {}, readBody: async req => req.body || {},
    getAuthUser: () => (authUser ? { user: authUser } : null),
    isSuperAdminEmail: () => false, findUserByAnyEmail: () => null,
    getUserOwnGeminiKey: () => "", now: () => Date.parse("2026-12-14T12:00:00Z")
  };
  const billing = Billing.install(ctxBase);
  const wa = WhatsApp.install({
    ...ctxBase,
    env: { APP_BASE_URL: "https://app.test", WHATSAPP_FREE_INTERACTIONS: "0" },
    fetchImpl,
    sendJson: (res, status, data) => { res.status = status; res.data = data; },
    getTripAccess: (trip, u) => (trip.ownerId === u.id ? "owner" : null),
    getEffectiveCredentials: () => ({ geminiKey: "sys-gemini" }),
    resolveRequestLang: () => "pt-BR",
    checkRateLimit: rateLimit || (() => ({ allowed: true, retryAfterSec: 0 })),
    getTripMode: t => t.mode, uid: (p = "") => p + Math.random().toString(16).slice(2, 10),
    getAllTripMemberIds: t => [t.ownerId], getBilling: () => billing, geminiModels: () => ["gemini-test-flash"]
  });
  const call = async (method, body) => { const res = {}; const handled = await wa.handle({ method, body, headers: {} }, res, "/api/whatsapp/app-chat"); return { handled, status: res.status, data: res.data }; };
  return { db, billing, geminiQueue, geminiCalls, call, setAuth: u => { authUser = u; } };
}

test("Ziza no app: saldo, conversa com contexto, confirmação, cobrança, histórico e nova conversa", async () => {
  const env = makeEnv();
  assert.equal((await env.call("GET")).status, 401, "precisa estar logado");
  const u = (env.db.users.u1 = { id: "u1", email: "ana@example.test", name: "Ana" });
  env.db.trips.t1 = { id: "t1", ownerId: "u1", mode: "professional", name: "Obra", data: { mode: "professional", title: "Obra", columns: [{ id: "c1", title: "A Fazer" }], activities: [{ id: "a1", name: "Comprar cimento" }] } };
  env.setAuth(u);

  let r = await env.call("GET");
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.history, []);
  assert.equal(r.data.balance, 100);
  assert.equal(r.data.costs.text, 20);

  assert.equal((await env.call("POST", { text: "   " })).status, 400, "mensagem vazia");

  env.geminiQueue.push({ text: "Vou apagar o cartão *Comprar cimento*. Confirma? [[CONFIRM]]" });
  r = await env.call("POST", { text: "apaga este cartão", context: { tripId: "t1", cardId: "a1" } });
  assert.equal(r.status, 200);
  assert.equal(r.data.status, "replied");
  assert.equal(r.data.confirm, true);
  assert.doesNotMatch(r.data.reply, /CONFIRM/);
  assert.equal(r.data.charged, 20);
  assert.equal(r.data.balance, 80, "mesmos créditos do Copiloto");
  const sent = env.geminiCalls.at(-1);
  assert.match(sent.systemInstruction.parts[0].text, /built into the Ziza planner app/);
  assert.match(sent.systemInstruction.parts[0].text, /\[\[CONFIRM\]\]/);
  assert.match(sent.contents.at(-1).parts[0].text, /\[App context: the user is viewing project t1 \(Obra\), card a1 "Comprar cimento"\.\]\napaga este cartão/);

  r = await env.call("GET");
  assert.deepEqual(r.data.history.map(h => h.text), ["apaga este cartão", "Vou apagar o cartão *Comprar cimento*. Confirma?"], "histórico sem a linha de contexto nem a marca");

  // projeto de outra pessoa não entra como contexto
  env.db.trips.t9 = { id: "t9", ownerId: "outro", mode: "professional", name: "Secreto", data: { activities: [] } };
  env.geminiQueue.push({ text: "ok" });
  await env.call("POST", { text: "oi", context: { tripId: "t9" } });
  assert.doesNotMatch(env.geminiCalls.at(-1).contents.at(-1).parts[0].text, /Secreto|App context/);

  assert.equal((await env.call("DELETE")).status, 200);
  assert.deepEqual((await env.call("GET")).data.history, [], "nova conversa apaga o histórico");

  // sem saldo: aviso de compra, sem chamar a IA
  env.billing.account("u1").bonusCredits = 0;
  env.billing.account("u1").monthlyCredits = 5;
  const n = env.geminiCalls.length;
  r = await env.call("POST", { text: "mais uma" });
  assert.equal(r.data.status, "paywall");
  assert.equal(r.data.billingUrl, "/?billing=1");
  assert.equal(env.geminiCalls.length, n);
});

test("Ziza no app: limite de mensagens seguidas", async () => {
  const env = makeEnv({ rateLimit: () => ({ allowed: false, retryAfterSec: 60 }) });
  env.db.users.u1 = { id: "u1", email: "ana@example.test" };
  env.setAuth(env.db.users.u1);
  assert.equal((await env.call("POST", { text: "oi" })).status, 429);
});

test("Ziza no app: botão flutuante, painel, links que abrem no app e 7 idiomas", () => {
  const js = read("app/ai-chat.js");
  const html = read("app/index.html");
  assert.match(html, /<link rel="stylesheet" href="ai-chat\.css\?v=\d+">/);
  assert.match(html, /<script src="ai-chat\.js\?v=\d+"(?: defer)?><\/script>/);
  assert.match(read("app/sw.js"), /"\/ai-chat\.js\?v=\d+"/);
  assert.match(js, /fetch\("\/api\/whatsapp\/app-chat"/);
  assert.match(js, /data-zc-open=/, "links do app viram botões");
  assert.match(js, /root\.FeriasApi\?\.syncNow\?\.\(\)/, "atualiza a tela depois que a IA mexe nos cartões");
  assert.match(js, /stroke-width="1\.75"/);
  assert.match(read("app/app.js"), /async openLink\(tripId, mode, cardId\)/);
  assert.match(read("app/api.js"), /syncNow: \(\) =>/);
  const css = read("app/ai-chat.css");
  assert.match(css, /body:has\(dialog\[open\]\) \.zc-fab/);
  const keys = [...js.matchAll(/T\("aiChat\.(\w+)"/g)].map(m => m[1]);
  assert.ok(keys.length > 20);
  for (const code of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const j = JSON.parse(read(`app/locales/${code}.json`)).aiChat;
    for (const k of keys) assert.ok(j && j[k], `${code}: aiChat.${k}`);
  }
});
