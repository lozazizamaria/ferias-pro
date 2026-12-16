/* ==========================================================================
   v126 — Copiloto WhatsApp (Evolution API v2): E.164 global, OTP, webhook
   idempotente, agente Gemini com Function Calling, paywall de créditos,
   chip exclusivo por projeto (add-on), i18n e integração do servidor.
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
const Phone = require(path.join(ROOT_DIR, "server", "utils", "phone-e164.js"));
const WhatsApp = require(path.join(ROOT_DIR, "server", "whatsapp.js"));
const Billing = require(path.join(ROOT_DIR, "server", "billing.js"));
const read = rel => fs.readFileSync(path.join(ROOT_DIR, rel), "utf8");

/* ---------- E.164 ---------- */
test("E.164: números globais da especificação", () => {
  for (const [input, dial, e164] of [
    ["+1 (415) 555-0199", "", "+14155550199"],
    ["+46 73 637 17 88", "", "+46736371788"],
    ["00351 912 345 678", "", "+351912345678"],
    ["+55 (61) 99588-5522", "", "+5561995885522"],
    ["(61) 99588-5522", "+55", "+5561995885522"],
    ["073-637 17 88", "+46", "+46736371788"],
    ["5561995885522", "+55", "+5561995885522"]
  ]) {
    const r = Phone.normalizeE164(input, dial);
    assert.equal(r.ok, true, input);
    assert.equal(r.e164, e164, input);
  }
  assert.equal(Phone.normalizeE164("+123").ok, false, "curto demais");
  assert.equal(Phone.normalizeE164("+1234567890123456").ok, false, "mais de 15 dígitos");
  assert.equal(Phone.normalizeE164("").ok, false);
});

test("E.164: variantes BR 9º dígito, MX 52/521, AR 54/549 e JIDs", () => {
  assert.ok(Phone.phoneVariants("5561995885522").includes("556195885522"));
  assert.ok(Phone.phoneVariants("556195885522").includes("5561995885522"));
  assert.ok(Phone.samePhone("+5561995885522", "556195885522"));
  assert.ok(Phone.phoneVariants("525512345678").includes("5215512345678"));
  assert.ok(Phone.phoneVariants("5215512345678").includes("525512345678"));
  assert.ok(Phone.phoneVariants("541112345678").includes("5491112345678"));
  assert.ok(Phone.phoneVariants("5491112345678").includes("541112345678"));
  assert.deepEqual(Phone.phoneVariants("14155550199"), ["14155550199"]);
  assert.ok(!Phone.samePhone("+46736371788", "+351912345678"));
  assert.equal(Phone.phoneFromJid("5561995885522@s.whatsapp.net"), "5561995885522");
  assert.equal(Phone.phoneFromJid("120363000000@g.us"), "");
  assert.equal(Phone.phoneFromJid("status@broadcast"), "");
  assert.equal(Phone.phoneFromJid("123@lid", { senderPn: "46736371788@s.whatsapp.net" }), "46736371788");
  assert.equal(Phone.dialForLang("pt-BR"), "+55");
  assert.equal(Phone.dialForLang("zh-CN"), "+86");
  assert.equal(Phone.dialForLang("de"), "+49");
  assert.equal(Phone.langForPhone("351912345678"), "pt-BR");
  assert.equal(Phone.langForPhone("14155550199"), "en-US");
});

/* ---------- Contexto falso ---------- */
function makeEnv({ freeInteractions = "2", superEmail = "boss@example.test", aiGuard = null, debounceMs = "0", extraEnv: extra = {}, rateLimit = null, db: dbIn = null } = {}) {
  // v186: os testes legados cobrem o fluxo antigo (sem triagem); a triagem tem testes próprios.
  const extraEnv = { WHATSAPP_TRIAGE: "0", ...extra };
  const db = dbIn || { users: {}, trips: {}, shares: [], attachments: {}, whatsapp: {} };
  let clock = Date.parse("2026-12-11T12:00:00Z");
  let authUser = null;
  const sent = [];
  const geminiQueue = [];
  const geminiCalls = [];
  const media = [];
  const presence = [];
  const blobs = new Map();
  const fetchImpl = async (url, opts = {}) => {
    const body = opts.body ? JSON.parse(opts.body) : null;
    const res = (status, json) => ({ ok: status < 400, status, json: async () => json });
    if (url.includes("generativelanguage.googleapis.com")) {
      assert.ok(!url.includes("key="), "chave Gemini nunca na URL");
      assert.ok(opts.headers["x-goog-api-key"]);
      geminiCalls.push(body);
      const next = geminiQueue.shift() || { text: "ok" };
      const parts = next.call ? [{ functionCall: next.call, thoughtSignature: "sig" }] : [{ text: next.text }];
      return res(200, { candidates: [{ content: { role: "model", parts } }], usageMetadata: { totalTokenCount: 42 } });
    }
    if (url.includes("/chat/whatsappNumbers/")) return res(200, body.numbers.map(n => ({ number: n, exists: n === "556188887777", jid: `${n}@s.whatsapp.net` })));
    if (url.includes("/message/sendText/")) { sent.push({ url, ...body }); return res(201, { key: { id: "out" } }); }
    if (url.includes("/message/sendMedia/")) { media.push({ url, ...body }); return res(201, { key: { id: "outm" } }); }
    if (url.includes("/chat/sendPresence/")) { presence.push(body.presence); return res(201, {}); }
    if (url.includes("/chat/markMessageAsRead/")) return res(201, {});
    if (url.includes("/instance/create")) return res(201, { instance: { instanceName: body.instanceName }, hash: "inst-token-xyz", qrcode: { base64: "data:image/png;base64,QR1" } });
    if (url.includes("/webhook/set/")) return res(201, {});
    if (url.includes("/instance/connectionState/")) return res(200, { instance: { state: "connecting" } });
    if (url.includes("/instance/connect/")) return res(200, { base64: "data:image/png;base64,QR2" });
    return res(404, { message: "not found" });
  };
  const ctxBase = {
    getDb: () => db, saveDb: () => {}, readBody: async req => req.body || {},
    getAuthUser: () => (authUser ? { user: authUser } : null),
    isSuperAdminEmail: e => e === superEmail,
    findUserByAnyEmail: e => Object.values(db.users).find(u => u.email === e) || null,
    getUserOwnGeminiKey: () => "",
    now: () => clock
  };
  const billing = Billing.install(ctxBase);
  const wa = WhatsApp.install({
    ...ctxBase,
    env: { EVOLUTION_GLOBAL_KEY: "glob-key", EVOLUTION_API_URL: "http://evo.test", WHATSAPP_FREE_INTERACTIONS: freeInteractions, APP_BASE_URL: "https://app.test", WHATSAPP_DEBOUNCE_MS: debounceMs, WHATSAPP_REPLY_DELAY_MS: "0", WHATSAPP_SEND_GAP_MS: "0", ...extraEnv },
    fetchImpl,
    sendJson: (res, status, data) => { res.status = status; res.data = data; },
    getTripAccess: (trip, u) => (trip.ownerId === u.id ? "owner" : null),
    getEffectiveCredentials: () => ({ geminiKey: "sys-gemini" }),
    resolveRequestLang: (req, body) => body.lang || "pt-BR",
    checkRateLimit: rateLimit || (() => ({ allowed: true, retryAfterSec: 0 })),
    getTripMode: t => t.mode,
    uid: (p = "") => p + Math.random().toString(16).slice(2, 10),
    getAllTripMemberIds: t => [t.ownerId],
    getBilling: () => billing,
    geminiModels: () => ["gemini-test-flash"],
    storeAttachmentBlob: buf => { const sha = "s" + blobs.size; blobs.set(sha, buf); return { sha }; },
    readAttachmentFile: meta => blobs.get(meta.blob) || null,
    ...(aiGuard ? { aiGuard } : {})
  });
  const call = async (method, pathname, body, headers = {}) => {
    const res = {};
    const handled = await wa.handle({ method, body, headers }, res, pathname);
    return { handled, status: res.status, data: res.data };
  };
  return {
    db, wa, billing, sent, geminiQueue, geminiCalls, call, media, presence, blobs,
    setAuth: u => { authUser = u; }, advance: ms => { clock += ms; }
  };
}
const mkUser = (db, id, email) => (db.users[id] = { id, email, name: id });
const mkTrip = (db, id, ownerId, mode = "professional") => (db.trips[id] = {
  id, ownerId, mode, name: `Projeto ${id}`,
  data: { mode, title: `Projeto ${id}`, columns: [{ id: "c1", title: "A Fazer" }, { id: "c2", title: "Feito" }], personalColumns: [{ id: "p1", title: "Ideias" }], activities: [] }
});
const upsert = (id, from, text, extra = {}) => ({
  event: "messages.upsert", instance: "myplan_copilot_master", apikey: "glob-key",
  data: { key: { id, remoteJid: `${from}@s.whatsapp.net`, fromMe: false, ...extra }, pushName: "X", message: { conversation: text } }
});
const otpFrom = sent => (String(sent.at(-1)?.text || "").match(/\b(\d{6})\b/) || [])[1];

test("OTP: envia no idioma, valida, expira em 10 min e bloqueia número em uso", async () => {
  const env = makeEnv();
  const u = mkUser(env.db, "u1", "ana@example.test");
  env.setAuth(u);

  let r = await env.call("POST", "/api/whatsapp/request-otp", { dial: "+55", number: "(61) 99588-5522", lang: "pt-BR" });
  assert.equal(r.status, 200);
  assert.equal(r.data.e164, "+5561995885522");
  assert.match(env.sent.at(-1).text, /código de verificação é \d{6}.*10 minutos/);
  assert.equal(env.sent.at(-1).number, "5561995885522");
  assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(env.sent.at(-1).text), "sem emojis");

  // Expiração
  env.advance(10 * 60 * 1000 + 1);
  r = await env.call("POST", "/api/whatsapp/verify-otp", { code: otpFrom(env.sent) });
  assert.equal(r.status, 410);
  assert.equal(r.data.code, "OTP_EXPIRED");

  // Novo código em inglês + código errado + correto
  await env.call("POST", "/api/whatsapp/request-otp", { phone: "+1 415 555 0199", lang: "en-US" });
  assert.match(env.sent.at(-1).text, /verification code is \d{6}/);
  r = await env.call("POST", "/api/whatsapp/verify-otp", { code: "000000" === otpFrom(env.sent) ? "111111" : "000000" });
  assert.equal(r.data.code, "OTP_INVALID");
  r = await env.call("POST", "/api/whatsapp/verify-otp", { code: otpFrom(env.sent) });
  assert.equal(r.status, 200);
  assert.equal(r.data.link.e164, "+14155550199");
  assert.equal(r.data.free.limit, 2);

  // Outro usuário não pode vincular o mesmo número
  const u2 = mkUser(env.db, "u2", "bia@example.test");
  env.setAuth(u2);
  r = await env.call("POST", "/api/whatsapp/request-otp", { phone: "+14155550199" });
  assert.equal(r.status, 409);
  r = await env.call("POST", "/api/whatsapp/request-otp", { phone: "+12" });
  assert.equal(r.data.code, "INVALID_PHONE");

  // Desvincular
  env.setAuth(u);
  r = await env.call("DELETE", "/api/whatsapp/link");
  assert.equal(r.data.link, null);
});

async function linkUser(env, user, phone, lang = "pt-BR") {
  env.setAuth(user);
  await env.call("POST", "/api/whatsapp/request-otp", { phone, lang });
  const r = await env.call("POST", "/api/whatsapp/verify-otp", { code: otpFrom(env.sent) });
  assert.equal(r.status, 200);
}

test("v144: teto global de IA conta as chamadas do Copiloto e responde com aviso ao bater o limite", async () => {
  const recorded = [];
  let blocked = false;
  const aiGuard = {
    assert: key => {
      assert.equal(key, "sys-gemini");
      if (blocked) { const e = new Error("limite"); e.code = "AI_GLOBAL_LIMIT"; throw e; }
    },
    record: (key, usage) => recorded.push({ key, tokens: usage?.totalTokenCount })
  };
  const env = makeEnv({ aiGuard });
  const u = mkUser(env.db, "u1", "ana@example.test");
  mkTrip(env.db, "t1", "u1");
  await linkUser(env, u, "+5561995885522");

  env.geminiQueue.push({ text: "Você tem 1 projeto." });
  let out = await env.wa.processEvent(upsert("a1", "5561995885522", "meus projetos"));
  assert.equal(out.results[0].status, "replied");
  assert.deepEqual(recorded, [{ key: "sys-gemini", tokens: 42 }]);

  blocked = true;
  const callsBefore = env.geminiCalls.length;
  const usageBefore = env.db.whatsapp.usage?.u1?.interactions || 0;
  out = await env.wa.processEvent(upsert("a2", "5561995885522", "e agora?"));
  assert.equal(out.results[0].status, "ai_limit");
  assert.equal(env.geminiCalls.length, callsBefore, "não chama o Gemini");
  assert.match(env.sent.at(-1).text, /limite de uso/);
  assert.equal(env.db.whatsapp.usage?.u1?.interactions || 0, usageBefore, "não conta interação nem cobra");
});

test("Webhook: autenticação por apikey, resposta 200 imediata, ignora grupos/fromMe e é idempotente", async () => {
  const env = makeEnv();
  let r = await env.call("POST", "/api/webhooks/evolution", { event: "messages.upsert", instance: "x" }, {});
  assert.equal(r.status, 401);
  r = await env.call("POST", "/api/webhooks/evolution", { event: "connection.update", instance: "myplan_copilot_master", data: { state: "open", wuid: "5511900000000@s.whatsapp.net" } }, { apikey: "glob-key" });
  assert.equal(r.status, 200);
  await env.wa.whenIdle();
  const master = env.db.whatsapp.instances.myplan_copilot_master;
  assert.equal(master.status, "open");
  assert.equal(master.phone, "5511900000000");

  const u = mkUser(env.db, "u1", "ana@example.test");
  mkTrip(env.db, "t1", "u1");
  await linkUser(env, u, "+46736371788", "en-US");
  const sentBefore = env.sent.length;

  assert.deepEqual(await env.wa.processEvent(upsert("g1", "120363", "oi", { remoteJid: "120363@g.us" })), { ok: true, event: "MESSAGES_UPSERT", results: [{ skipped: "group" }] });
  assert.equal((await env.wa.processEvent(upsert("m0", "46736371788", "eu", { fromMe: true }))).results[0].skipped, "fromMe");

  env.geminiQueue.push({ text: "You have 1 project." });
  const first = await env.wa.processEvent(upsert("m1", "46736371788", "list my projects"));
  assert.equal(first.results[0].status, "replied");
  const dup = await env.wa.processEvent(upsert("m1", "46736371788", "list my projects"));
  assert.equal(dup.results[0].skipped, "duplicate");
  assert.equal(env.sent.length, sentBefore + 1, "uma única resposta");
  assert.equal(env.sent.at(-1).text, "You have 1 project.");

  // Número não vinculado recebe aviso só uma vez (sem spam)
  await env.wa.processEvent(upsert("n1", "351912345678", "olá"));
  await env.wa.processEvent(upsert("n2", "351912345678", "olá de novo"));
  const notices = env.sent.filter(s => s.number === "351912345678");
  assert.equal(notices.length, 1);
  assert.match(notices[0].text, /não está vinculado/);
});

test("Agente: Function Calling cria cartão na 1ª lista e responde; histórico preservado", async () => {
  const env = makeEnv();
  const u = mkUser(env.db, "u1", "ana@example.test");
  const trip = mkTrip(env.db, "t1", "u1");
  await linkUser(env, u, "+5561995885522");
  env.geminiQueue.push({ call: { name: "create_card", args: { project_id: "t1", title: "Comprar passagens", notes: "Voo GRU-LIS" } } });
  env.geminiQueue.push({ text: "Cartão criado no projeto t1." });
  // O WhatsApp entrega o número antigo sem o 9º dígito: deve casar com o vínculo
  const out = await env.wa.processEvent(upsert("c1", "556195885522", "crie um cartão comprar passagens"));
  assert.equal(out.results[0].status, "replied");
  const card = trip.data.activities[0];
  assert.equal(card.name, "Comprar passagens");
  assert.equal(card.columnId, "c1", "primeira lista do quadro");
  assert.equal(card.source, "whatsapp");
  assert.ok(card.tags.includes("WhatsApp"));
  // 2ª chamada ao Gemini devolve o conteúdo do modelo intacto + functionResponse
  const second = env.geminiCalls[1];
  assert.ok(second.contents.some(c => c.role === "model" && c.parts[0].thoughtSignature === "sig"));
  assert.ok(second.contents.some(c => c.parts?.[0]?.functionResponse?.response?.result?.ok));
  assert.ok(second.tools[0].functionDeclarations.some(d => d.name === "create_card"));
  const sess = Object.values(env.db.whatsapp.sessions)[0];
  assert.equal(sess.history.length, 2);
});

test("v151: mensagem em lote preenche tipo e responsáveis existentes e não grava o telefone nas notas", async () => {
  const env = makeEnv();
  const u = mkUser(env.db, "u1", "ana@example.test");
  const trip = mkTrip(env.db, "t1", "u1");
  trip.data.activities.push({ id: "old1", name: "Kickoff", type: "Evento", assignee: "Cel. Mauro Andrade", columnId: "c1", start: "2027-01-10", end: "2027-01-10" });
  await linkUser(env, u, "+5561995885522");
  env.geminiQueue.push({ call: { name: "create_card", args: { project_id: "t1", title: "Revisão de projeto", type: "evento", assignee: "cel. mauro andrade, Bia", start_date: "2027-02-01", notes: "Sala 3" } } });
  env.geminiQueue.push({ text: "Pronto." });
  await env.wa.processEvent(upsert("c9", "556195885522", "Evento: Revisão de projeto\nResponsável: Cel. Mauro Andrade, Bia\nData: 01/02/2027"));
  const card = trip.data.activities.find(a => a.name === "Revisão de projeto");
  assert.equal(card.type, "Evento", "usa o tipo existente do projeto");
  assert.equal(card.assignee, "Cel. Mauro Andrade, Bia", "casa com o nome já usado e mantém o novo");
  assert.equal(card.start, "2027-02-01");
  assert.ok(card.notes.startsWith("Sala 3"));
  assert.ok(!/5561|99588|\+55/.test(card.notes), "sem o telefone do remetente nas notas");
  const sys = env.geminiCalls[0].systemInstruction.parts[0].text;
  assert.match(sys, /never copy the field labels nor the sender's phone number/);
});

test("v131: resposta vazia do Gemini é recuperada (empurrão sem ferramentas) e cartão criado sempre confirma", async () => {
  const env = makeEnv();
  const u = mkUser(env.db, "u1", "ana@example.test");
  const trip = mkTrip(env.db, "t1", "u1");
  await linkUser(env, u, "+5561995885522");
  // 1) Modelo devolve só texto vazio: pede a resposta final com functionCallingConfig NONE
  env.geminiQueue.push({ text: "" });
  env.geminiQueue.push({ text: "Resumo do projeto t1." });
  let before = env.geminiCalls.length;
  let out = await env.wa.processEvent(upsert("e1", "5561995885522", "resumo"));
  assert.equal(out.results[0].status, "replied");
  assert.equal(env.geminiCalls[before + 1].toolConfig.functionCallingConfig.mode, "NONE");
  // 2) Cria o cartão e depois vem vazio duas vezes: confirma pelo texto do sistema, sem erro
  env.geminiQueue.push({ call: { name: "create_card", args: { project_id: "t1", title: "Reunião SAAB" } } });
  env.geminiQueue.push({ text: "" });
  env.geminiQueue.push({ text: "" });
  out = await env.wa.processEvent(upsert("e2", "5561995885522", "crie reunião SAAB"));
  assert.equal(out.results[0].status, "replied");
  assert.ok(trip.data.activities.some(a => a.name === "Reunião SAAB"));
  assert.ok(/Reunião SAAB/.test(env.sent.at(-1).text));
});

test("Cobrança: interações grátis, depois débito (texto 20, mídia 40) e paywall sem saldo", async () => {
  const env = makeEnv({ freeInteractions: "1" });
  const u = mkUser(env.db, "u1", "ana@example.test");
  mkTrip(env.db, "t1", "u1");
  await linkUser(env, u, "+5561995885522");
  assert.equal(env.billing.meView(u).credits.balance, 100);

  env.geminiQueue.push({ text: "r1" });
  let r = await env.wa.processEvent(upsert("b1", "5561995885522", "resumo"));
  assert.equal(r.results[0].status, "replied");
  assert.equal(env.billing.meView(u).credits.balance, 100, "1ª interação grátis");

  env.geminiQueue.push({ text: "r2" });
  await env.wa.processEvent(upsert("b2", "5561995885522", "resumo de novo"));
  assert.equal(env.billing.meView(u).credits.balance, 80, "texto custa 20");

  env.geminiQueue.push({ text: "r3" });
  const img = { event: "messages.upsert", instance: "myplan_copilot_master", data: { key: { id: "b3", remoteJid: "5561995885522@s.whatsapp.net", fromMe: false }, message: { imageMessage: { mimetype: "image/jpeg", caption: "recibo" }, base64: Buffer.from("img").toString("base64") } } };
  await env.wa.processEvent(img);
  assert.equal(env.billing.meView(u).credits.balance, 40, "mídia custa 40");
  assert.ok(env.geminiCalls.at(-1).contents.at(-1).parts.some(p => p.inlineData?.mimeType === "image/jpeg"));

  env.billing.account("u1").bonusCredits = 0;
  env.billing.account("u1").monthlyCredits = 1;
  const calls = env.geminiCalls.length;
  r = await env.wa.processEvent(upsert("b4", "5561995885522", "mais um"));
  assert.equal(r.results[0].status, "paywall");
  assert.equal(env.geminiCalls.length, calls, "Gemini não é chamado sem saldo");
  assert.match(env.sent.at(-1).text, /créditos de IA acabaram[\s\S]*própria chave do Gemini/);
  assert.equal(env.billing.meView(u).credits.balance, 1);
});

test("Chip por projeto: add-on pago (402), QR, configurações, telefones permitidos e cartões automáticos", async () => {
  const env = makeEnv();
  const owner = mkUser(env.db, "u1", "ana@example.test");
  const other = mkUser(env.db, "u2", "bia@example.test");
  const trip = mkTrip(env.db, "t1", "u1", "personal");
  env.setAuth(other);
  assert.equal((await env.call("POST", "/api/whatsapp/instances/t1")).status, 403, "só o dono");

  env.setAuth(owner);
  let r = await env.call("POST", "/api/whatsapp/instances/t1");
  assert.equal(r.status, 402);
  assert.equal(r.data.paywall.reason, "WHATSAPP_CHIP");

  env.billing.account("u1").addons = { whatsappChip: true };
  r = await env.call("POST", "/api/whatsapp/instances/t1");
  assert.equal(r.status, 200);
  assert.equal(r.data.instance.status, "qr");
  assert.match(r.data.instance.qr, /^data:image\/png;base64,/);
  const name = r.data.instance.name;

  r = await env.call("PUT", "/api/whatsapp/instances/t1/settings", { aiReplies: false, autoCards: true, allowedPhones: ["+351 912 345 678", "+1 415 555 0199"] });
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.instance.settings.allowedPhones, ["+351912345678", "+14155550199"]);
  r = await env.call("PUT", "/api/whatsapp/instances/t1/settings", { allowedPhones: ["12"] });
  assert.equal(r.data.code, "INVALID_PHONE");
  await env.call("PUT", "/api/whatsapp/instances/t1/settings", { aiReplies: false, autoCards: true, allowedPhones: ["+351912345678"] });

  // Webhook autenticado pelo token da instância (body.apikey)
  const msg = (id, from, text) => ({ event: "messages.upsert", instance: name, apikey: "inst-token-xyz", data: { key: { id, remoteJid: `${from}@s.whatsapp.net` }, message: { conversation: text } } });
  assert.ok(env.wa.webhookAuthorized({ headers: {} }, msg("z", "1", "")));
  let out = await env.wa.processEvent(msg("p1", "46736371788", "estranho"));
  assert.equal(out.results[0].status, "not_allowed");
  out = await env.wa.processEvent(msg("p2", "351912345678", "Reservar hotel em Lisboa\nde 10 a 15/01"));
  assert.equal(out.results[0].status, "card");
  assert.equal(trip.data.activities[0].name, "Reservar hotel em Lisboa");
  assert.equal(trip.data.activities[0].columnId, "p1", "1ª lista do quadro pessoal");
  assert.match(env.sent.at(-1).text, /criado na lista "Ideias"/);

  r = await env.call("DELETE", "/api/whatsapp/instances/t1");
  assert.equal(r.status, 200);
  assert.equal(env.db.whatsapp.instances[name], undefined);
});

test("Mensagens do sistema nos 7 idiomas, sem emojis, mesmas chaves", () => {
  const keys = Object.keys(WhatsApp.MSG["pt-BR"]).sort();
  assert.deepEqual(WhatsApp.LANGS.sort(), ["de", "en-US", "es", "fr", "it", "pt-BR", "zh-CN"]);
  for (const lang of WhatsApp.LANGS) {
    assert.deepEqual(Object.keys(WhatsApp.MSG[lang]).sort(), keys, lang);
    for (const v of Object.values(WhatsApp.MSG[lang])) assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(v), `${lang}: ${v}`);
  }
});

test("Frontend: chaves wa.* nos 7 idiomas, ícones outline 1.75, sem emojis e versão carregada", () => {
  const js = read("app/whatsapp-copilot.js");
  const used = [...new Set([...js.matchAll(/T\("(wa\.[a-zA-Z0-9_.]+)"/g)].map(m => m[1]))];
  assert.ok(used.length > 20);
  for (const lang of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const dict = JSON.parse(read(`app/locales/${lang}.json`));
    for (const k of used) {
      const v = k.split(".").reduce((o, p) => (o ? o[p] : undefined), dict);
      assert.ok(typeof v === "string" && v.length, `${lang}: ${k}`);
    }
  }
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(js));
  for (const m of js.matchAll(/stroke-width="([\d.]+)"/g)) assert.equal(m[1], "1.75");
  const html = read("app/index.html");
  assert.match(html, /whatsapp-copilot\.js\?v=\d+/);
  assert.match(html, /whatsapp\.css\?v=\d+/);
  assert.ok(fs.existsSync(path.join(ROOT_DIR, "deploy", "evolution-docker-compose.yml")));
  const compose = read("deploy/evolution-docker-compose.yml");
  assert.match(compose, /127\.0\.0\.1:8080:8080/);
  assert.ok(!/AUTHENTICATION_API_KEY=\w{8,}/.test(compose), "sem chave real no compose");
});

/* ---------- Integração: rotas ligadas no servidor ---------- */
function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => { const a = srv.address(); srv.close(() => resolve(a.port)); });
  });
}

test("API: webhook protegido, status, OTP sem Evolution no ar (502) e chip bloqueado no plano Free (402)", async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-test-wa-"));
  const port = await getFreePort();
  const closedPort = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const env = {
    ...process.env, SKIP_DOTENV: "1", PORT: String(port), HOST: "127.0.0.1", DATA_DIR: tmpDir,
    MASTER_KEY: "test_master_key_32_chars_minimum_ok!!", INBOUND_SMTP_PORT: "", GEMINI_API_KEY: "",
    EVOLUTION_GLOBAL_KEY: "test-evo-key", EVOLUTION_API_URL: `http://127.0.0.1:${closedPort}`
  };
  const child = spawn(process.execPath, [path.join(ROOT_DIR, "server", "server.js")], { cwd: ROOT_DIR, env, stdio: ["ignore", "pipe", "pipe"] });
  t.after(async () => {
    if (child.exitCode === null) {
      child.kill("SIGTERM");
      await new Promise(r => { const tm = setTimeout(() => { try { child.kill("SIGKILL"); } catch {} r(); }, 4000); child.once("exit", () => { clearTimeout(tm); r(); }); });
    }
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  });
  const started = Date.now();
  for (;;) {
    if (child.exitCode !== null) throw new Error("servidor encerrou");
    try { if ((await fetch(`${baseUrl}/api/health`)).ok) break; } catch {}
    if (Date.now() - started > 15000) throw new Error("timeout");
    await new Promise(r => setTimeout(r, 120));
  }
  const api = async (p, { method = "GET", body, headers = {}, cookie } = {}) => {
    const h = { ...headers };
    if (cookie) h.Cookie = cookie;
    if (body) h["Content-Type"] = "application/json";
    const resp = await fetch(`${baseUrl}${p}`, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
    const raw = typeof resp.headers.getSetCookie === "function" ? resp.headers.getSetCookie() : [];
    return { status: resp.status, json: await resp.json().catch(() => null), cookie: raw.map(c => c.split(";")[0]).join("; ") };
  };

  assert.equal((await api("/api/webhooks/evolution", { method: "POST", body: { event: "x" } })).status, 401);
  assert.equal((await api("/api/webhooks/evolution", { method: "POST", body: { event: "connection.update", instance: "myplan_copilot_master", data: { state: "close" } }, headers: { apikey: "test-evo-key" } })).status, 200);
  assert.equal((await api("/api/whatsapp/status")).status, 401);

  const reg = await api("/api/auth/register", { method: "POST", body: { name: "Wa Teste", email: "wa126@example.com", password: "Cliente!Forte2026" } });
  assert.equal(reg.status, 201);
  const cookie = reg.cookie;
  const st = await api("/api/whatsapp/status", { cookie });
  assert.equal(st.status, 200);
  assert.equal(st.json.configured, true);
  assert.equal(st.json.masterConnected, false);
  assert.equal(st.json.chipEnabled, false);
  assert.deepEqual(st.json.costs, { text: 20, media: 40 });

  const otp = await api("/api/whatsapp/request-otp", { method: "POST", cookie, body: { phone: "+5561995885522" } });
  assert.equal(otp.status, 502);
  assert.equal(otp.json.code, "SEND_FAILED");

  const trip = await api("/api/trips", { method: "POST", cookie, body: { name: "P", mode: "professional", data: { mode: "professional", activities: [], columns: [] } } });
  assert.equal(trip.status, 201);
  const tripId = trip.json.trip?.id || trip.json.id;
  const chip = await api(`/api/whatsapp/instances/${tripId}`, { method: "POST", cookie });
  assert.equal(chip.status, 402);
  assert.equal(chip.json.paywall.reason, "WHATSAPP_CHIP");
  assert.equal((await api("/api/admin/whatsapp/master", { cookie })).status, 403);
});

test("v127: número oficial não pode ser vinculado, 9º dígito resolvido no envio e custo padrão com config antiga", async () => {
  const env = makeEnv();
  await env.wa.processEvent({ event: "connection.update", instance: "myplan_copilot_master", data: { state: "open", wuid: "556193750472@s.whatsapp.net" } });
  const u = mkUser(env.db, "u1", "ana@example.test");
  env.setAuth(u);
  let r = await env.call("POST", "/api/whatsapp/request-otp", { dial: "+55", number: "(61) 99375-0472" });
  assert.equal(r.status, 409);
  assert.equal(r.data.code, "SAME_AS_MASTER");
  assert.equal(env.sent.length, 0);

  r = await env.call("POST", "/api/whatsapp/request-otp", { dial: "+55", number: "(61) 98888-7777" });
  assert.equal(r.status, 200);
  assert.equal(env.sent.at(-1).number, "556188887777", "envia para a variante que existe no WhatsApp");
  assert.equal(r.data.e164, "+5561988887777");

  // Config salva antes da v126 (sem as ações whatsapp-*): usa os custos padrão 20 e 40
  const cfg = env.billing.store().config;
  delete cfg.aiCosts["whatsapp-text"];
  delete cfg.aiCosts["whatsapp-media"];
  assert.equal(env.billing.costOf("whatsapp-text"), 20);
  assert.equal(env.billing.costOf("whatsapp-media"), 40);
  assert.deepEqual(env.wa.statusView(u).costs, { text: 20, media: 40 });
});

test("v132: digitando, enviar arquivo do projeto e anexar arquivo recebido a cartão existente", async () => {
  const env = makeEnv();
  const u = mkUser(env.db, "u1", "ana@example.test");
  const trip = mkTrip(env.db, "t1", "u1");
  trip.data.activities.push({ id: "a1", name: "Reunião SAAB", columnId: "c1", attachments: [] });
  env.blobs.set("pdf1", Buffer.from("%PDF-1.4 teste"));
  env.db.attachments = { att_1: { id: "att_1", blob: "pdf1", tripId: "t1", activityId: "a1", fileName: "Ata SAAB.pdf", mimeType: "application/pdf", size: 14, uploadedAt: 1 } };
  mkTrip(env.db, "t9", "outro");
  env.db.attachments.att_9 = { id: "att_9", blob: "pdf1", tripId: "t9", activityId: "x", fileName: "Secreto.pdf", mimeType: "application/pdf", size: 14 };
  await linkUser(env, u, "+5561995885522");

  // Pedir um arquivo: search_files -> send_file -> texto e depois o documento
  env.geminiQueue.push({ call: { name: "search_files", args: { query: "ata saab" } } });
  env.geminiQueue.push({ call: { name: "send_file", args: { file_id: "att_1" } } });
  env.geminiQueue.push({ text: "Segue a ata." });
  let out = await env.wa.processEvent(upsert("f1", "5561995885522", "me manda a ata da SAAB"));
  assert.equal(out.results[0].status, "replied");
  assert.ok(env.presence.includes("composing"), "mostra digitando");
  const fr = env.geminiCalls.at(-2).contents.at(-1).parts[0].functionResponse.response.result;
  assert.equal(fr.files.length, 1, "busca só nos projetos do usuário");
  assert.equal(env.media.length, 1);
  assert.equal(env.media[0].mediatype, "document");
  assert.equal(env.media[0].fileName, "Ata SAAB.pdf");
  assert.equal(Buffer.from(env.media[0].media, "base64").toString(), "%PDF-1.4 teste");

  // Arquivo de outro projeto não é enviado
  env.geminiQueue.push({ call: { name: "send_file", args: { file_id: "att_9" } } });
  env.geminiQueue.push({ text: "Não encontrei." });
  await env.wa.processEvent(upsert("f2", "5561995885522", "manda o secreto"));
  assert.equal(env.media.length, 1);

  // Imagem recebida anexada a cartão existente
  const img = { event: "messages.upsert", instance: "myplan_copilot_master", data: { key: { id: "f3", remoteJid: "5561995885522@s.whatsapp.net", fromMe: false }, message: { imageMessage: { mimetype: "image/jpeg", caption: "anexe na reunião SAAB" }, base64: Buffer.from("jpg").toString("base64") } } };
  env.geminiQueue.push({ call: { name: "attach_to_card", args: { card_id: "a1", project_id: "t1" } } });
  env.geminiQueue.push({ text: "Anexado." });
  out = await env.wa.processEvent(img);
  assert.equal(out.results[0].status, "replied");
  const card = trip.data.activities.find(a => a.id === "a1");
  assert.equal(card.attachments.length, 1);
  assert.equal(trip.data.activities.length, 1, "não criou cartão novo");
  assert.ok(Object.values(env.db.attachments).some(a => a.activityId === "a1" && a.mimeType === "image/jpeg"));
});

test("v134: editar cartão existente pelo WhatsApp (campos, mover, concluir, subtarefas, lixeira, listas)", async () => {
  const env = makeEnv();
  const u = mkUser(env.db, "u1", "ana@example.test");
  const trip = mkTrip(env.db, "t1", "u1");
  trip.data.params = { doneColumnId: "c2" };
  trip.data.activities.push({ id: "a1", name: "Reunião SAAB", columnId: "c1", start: "2026-12-10", end: "2026-12-10", notes: "pauta", priority: "Média", progress: 0, tags: ["x"], subtasks: [], deps: [] });
  trip.data.activities.push({ id: "a2", name: "Depois", columnId: "c1", deps: [{ id: "a1", type: "FS" }] });
  const other = mkTrip(env.db, "t9", "outro");
  other.data.activities.push({ id: "z1", name: "Alheio", columnId: "c1" });
  await linkUser(env, u, "+5561995885522");
  const rev0 = trip.revision || 1;

  env.geminiQueue.push({ call: { name: "update_card", args: { card_id: "a1", title: "Reunião SAAB final", start_date: "2026-12-20", end_date: "2026-12-21", priority: "alta", assignee: "Bia", append_notes: "levar contrato", add_tags: ["Cliente"], amount: 150 } } });
  env.geminiQueue.push({ call: { name: "edit_subtasks", args: { card_id: "a1", add: ["Enviar convite", "Reservar sala"] } } });
  env.geminiQueue.push({ call: { name: "edit_subtasks", args: { card_id: "a1", check: ["1"] } } });
  env.geminiQueue.push({ text: "Atualizado." });
  let out = await env.wa.processEvent(upsert("e1", "5561995885522", "muda a reunião SAAB para 20/12"));
  assert.equal(out.results[0].status, "replied");
  const a1 = trip.data.activities.find(a => a.id === "a1");
  assert.equal(a1.name, "Reunião SAAB final");
  assert.equal(a1.start, "2026-12-20");
  assert.equal(a1.end, "2026-12-21");
  assert.equal(a1.priority, "Alta");
  assert.equal(a1.assignee, "Bia");
  assert.match(a1.notes, /^pauta\n\nlevar contrato/);
  assert.deepEqual(a1.tags, ["x", "Cliente"]);
  assert.equal(a1.amount, 150);
  assert.deepEqual(a1.subtasks.map(s => [s.text, s.done]), [["Enviar convite", true], ["Reservar sala", false]]);
  assert.ok(trip.revision > rev0, "revisão sobe para o app recarregar");

  // Concluir move para a lista de concluídos; reabrir volta
  env.geminiQueue.push({ call: { name: "update_card", args: { card_id: "a1", done: true } } });
  env.geminiQueue.push({ text: "Concluído." });
  await env.wa.processEvent(upsert("e2", "5561995885522", "conclui"));
  assert.equal(a1.completed, true);
  assert.equal(a1.columnId, "c2");
  assert.equal(a1.progress, 100);
  env.geminiQueue.push({ call: { name: "update_card", args: { card_id: "a1", done: false } } });
  env.geminiQueue.push({ text: "Reaberto." });
  await env.wa.processEvent(upsert("e3", "5561995885522", "reabre"));
  assert.equal(a1.completed, false);
  assert.equal(a1.columnId, "c1");

  // Lista inexistente devolve as listas válidas; criar e renomear lista
  env.geminiQueue.push({ call: { name: "update_card", args: { card_id: "a1", list_name: "Em andamento" } } });
  env.geminiQueue.push({ call: { name: "manage_lists", args: { project_id: "t1", action: "create", name: "Em andamento" } } });
  env.geminiQueue.push({ call: { name: "update_card", args: { card_id: "a1", list_name: "em andamento" } } });
  env.geminiQueue.push({ call: { name: "manage_lists", args: { project_id: "t1", action: "rename", name: "A Fazer", new_name: "Backlog" } } });
  env.geminiQueue.push({ text: "Movido." });
  await env.wa.processEvent(upsert("e4", "5561995885522", "move"));
  const newCol = trip.data.columns.find(c => c.title === "Em andamento");
  assert.ok(newCol);
  assert.equal(a1.columnId, newCol.id);
  assert.ok(trip.data.columns.some(c => c.id === "c1" && c.title === "Backlog"));
  const firstResult = env.geminiCalls.at(-4).contents.at(-1).parts[0].functionResponse.response.result;
  assert.equal(firstResult.error, "LIST_NOT_FOUND");

  // Cartão de outro usuário não é editável
  env.geminiQueue.push({ call: { name: "update_card", args: { card_id: "z1", title: "hack" } } });
  env.geminiQueue.push({ text: "Não encontrei." });
  await env.wa.processEvent(upsert("e5", "5561995885522", "x"));
  assert.equal(other.data.activities[0].name, "Alheio");

  // Lixeira e restauração (dependências voltam)
  env.geminiQueue.push({ call: { name: "delete_card", args: { card_id: "a1" } } });
  env.geminiQueue.push({ text: "Na lixeira." });
  await env.wa.processEvent(upsert("e6", "5561995885522", "apaga a reunião"));
  assert.ok(!trip.data.activities.some(a => a.id === "a1"));
  assert.equal(trip.data.trash[0].card.id, "a1");
  assert.equal(trip.data.activities.find(a => a.id === "a2").deps.length, 0);
  env.geminiQueue.push({ call: { name: "restore_card", args: { project_id: "t1", query: "saab" } } });
  env.geminiQueue.push({ text: "Restaurado." });
  await env.wa.processEvent(upsert("e7", "5561995885522", "desfaz"));
  assert.ok(trip.data.activities.some(a => a.id === "a1"));
  assert.equal(trip.data.trash.length, 0);
  assert.equal(trip.data.activities.find(a => a.id === "a2").deps.length, 1);

  // Ferramentas de edição oferecidas e prompt não nega edição
  const last = env.geminiCalls.at(-1);
  const names = last.tools[0].functionDeclarations.map(d => d.name);
  for (const n of ["update_card", "edit_subtasks", "delete_card", "restore_card", "manage_lists", "get_card"]) assert.ok(names.includes(n), n);
  assert.match(last.systemInstruction.parts[0].text, /Never say editing is not possible/);
});

test("v135: resultados trazem link direto do cartão/projeto/arquivo e o prompt manda devolver o link", async () => {
  const env = makeEnv();
  const u = mkUser(env.db, "u1", "ana@example.test");
  const trip = mkTrip(env.db, "t1", "u1");
  trip.data.activities.push({ id: "ljzw9deq", name: "LBR2", columnId: "c2" });
  env.db.attachments = { att_1: { id: "att_1", blob: "b", tripId: "t1", activityId: "ljzw9deq", fileName: "LBR2.pdf", mimeType: "application/pdf", size: 3, uploadedAt: 1 } };
  await linkUser(env, u, "+5561995885522");
  env.geminiQueue.push({ call: { name: "search_cards", args: { query: "lbr2" } } });
  env.geminiQueue.push({ call: { name: "search_files", args: { query: "lbr2" } } });
  env.geminiQueue.push({ call: { name: "project_summary", args: { project_id: "t1" } } });
  env.geminiQueue.push({ text: "Link: ok" });
  await env.wa.processEvent(upsert("l1", "5561995885522", "me manda o link do cartão LBR2"));
  const res = i => env.geminiCalls.at(i).contents.at(-1).parts[0].functionResponse.response.result;
  const want = /^https:\/\/[^/]+\/\?project=t1&mode=professional&card=ljzw9deq$/;
  assert.match(res(-3).results[0].link, want);
  assert.match(res(-2).files[0].card_link, want);
  assert.match(res(-1).link, /\/\?project=t1&mode=professional$/);
  assert.match(env.geminiCalls.at(-1).systemInstruction.parts[0].text, /Never say links cannot be generated/);

  // Confirmação automática de cartão criado também leva o link
  env.geminiQueue.push({ call: { name: "create_card", args: { project_id: "t1", title: "Novo" } } });
  env.geminiQueue.push({ text: "" });
  env.geminiQueue.push({ text: "" });
  await env.wa.processEvent(upsert("l2", "5561995885522", "cria Novo"));
  assert.match(String(env.sent.at(-1).text), /\/\?project=t1&mode=professional&card=act_/);
});

test("v136: exporta calendário anual/relatório/planilha, notificações proativas e boas-vindas", async () => {
  const env = makeEnv();
  const u = mkUser(env.db, "u1", "ana@example.test");
  const trip = mkTrip(env.db, "t1", "u1");
  trip.data.activities.push(
    { id: "a1", name: "LBR2", type: "Viagem", start: "2026-12-11", end: "2026-12-20", columnId: "c1" },
    { id: "a2", name: "Reunião", type: "Reunião", start: "2026-12-11", startTime: "10:00", location: "https://meet.test/x", columnId: "c1" },
    { id: "a3", name: "Relatório", type: "Entrega", start: "2026-12-01", end: "2026-12-12", columnId: "c1" },
    { id: "a4", name: "Velho", type: "Tarefa", start: "2026-11-01", end: "2026-11-05", columnId: "c1" }
  );
  env.db.attachments = { att_1: { id: "att_1", blob: "s0", tripId: "t1", activityId: "a2", fileName: "pauta.pdf", mimeType: "application/pdf", size: 3, uploadedAt: 1 } };
  env.blobs.set("s0", Buffer.from("pdf"));
  await env.wa.processEvent({ event: "connection.update", instance: "myplan_copilot_master", apikey: "glob-key", data: { state: "open", wuid: "5511900000000@s.whatsapp.net" } });
  await linkUser(env, u, "+5561995885522");
  assert.match(String(env.sent.at(-1).text), /Exportações[\s\S]*Lembretes[\s\S]*Google Agenda/, "boas-vindas com as funcionalidades");

  // Exportações pelo agente: arquivos gerados vão como mídia depois do texto
  env.geminiQueue.push({ call: { name: "export_file", args: { project_id: "t1", kind: "annual_calendar", year: 2026 } } });
  env.geminiQueue.push({ call: { name: "export_file", args: { project_id: "t1", kind: "report" } } });
  env.geminiQueue.push({ call: { name: "export_file", args: { project_id: "t1", kind: "spreadsheet" } } });
  env.geminiQueue.push({ text: "Enviando os arquivos." });
  const before = env.media.length;
  await env.wa.processEvent(upsert("x1", "5561995885522", "me manda o calendário anual em png, o relatório e a planilha"));
  const files = env.media.slice(before);
  assert.equal(files.length, 3);
  assert.match(files[0].fileName, /\.(png|svg)$/);
  assert.equal(files[1].fileName.endsWith(".docx"), true);
  assert.equal(files[2].mimetype, "text/csv");
  assert.match(Buffer.from(files[2].media, "base64").toString("utf8"), /LBR2/);
  const sys = env.geminiCalls.at(-1).systemInstruction.parts[0].text;
  assert.match(sys, /Never say you cannot access the app screen/);
  assert.match(sys, /Never say proactive notifications are not supported/);

  // Notificações: ligar pelo WhatsApp, resumo diário no horário e lembrete antes da reunião com anexo
  env.geminiQueue.push({ call: { name: "notification_settings", args: { action: "update", daily_time: "08:00", event_minutes: 30 } } });
  env.geminiQueue.push({ text: "Notificações ativadas." });
  await env.wa.processEvent(upsert("x2", "5561995885522", "ativar notificações"));
  assert.equal(env.db.whatsapp.links.u1.notify.enabled, true);
  // 12:00Z = 09:00 em São Paulo: passou das 08:00 → resumo do dia (uma vez só)
  let sentBefore = env.sent.length;
  await env.wa.notifyTick();
  const digest = env.sent.slice(sentBefore).map(m => m.text).join("\n");
  assert.match(digest, /Hoje[\s\S]*LBR2/);
  assert.match(digest, /Prazo em 1 dia[\s\S]*Relatório/);
  assert.match(digest, /Atrasados[\s\S]*Velho/);
  assert.match(digest, /card=a1/);
  sentBefore = env.sent.length;
  await env.wa.notifyTick();
  assert.equal(env.sent.length, sentBefore, "resumo não se repete no mesmo dia");
  // v139: mudar o horário rearma o resumo do dia (antes ficava bloqueado até o dia seguinte)
  env.wa.adminNotify("u1", { dailyTime: "09:00" });
  await env.wa.notifyTick();
  assert.equal(env.sent.length, sentBefore + 1, "novo horário dispara o resumo de novo");
  assert.match(String(env.sent.at(-1).text), /Hoje[\s\S]*LBR2/);
  // horário de 3 h atrás ou mais não dispara retroativo
  env.wa.adminNotify("u1", { dailyTime: "05:30" });
  sentBefore = env.sent.length;
  await env.wa.notifyTick();
  assert.equal(env.sent.length, sentBefore, "fora da janela de 3 h não envia");
  env.wa.adminNotify("u1", { dailyTime: "08:00" });
  // 12:35Z = 09:35 SP: reunião das 10:00 entra na janela de 30 min
  env.advance(35 * 60000);
  const mediaBefore = env.media.length;
  await env.wa.notifyTick();
  assert.match(String(env.sent.at(-1).text), /lembrete: \*Reunião\* começa às 10:00[\s\S]*meet\.test[\s\S]*card=a2/);
  assert.equal(env.media.length, mediaBefore + 1, "anexo do cartão enviado junto");
  await env.wa.notifyTick();
  assert.equal(env.media.length, mediaBefore + 1, "lembrete não se repete");

  // Rota do app: status traz as preferências e PUT altera
  env.setAuth(u);
  let r = await env.call("GET", "/api/whatsapp/status");
  assert.equal(r.data.notify.dailyTime, "08:00");
  r = await env.call("PUT", "/api/whatsapp/notify", { enabled: false, dailyTime: "25:99", dueDays: 3 });
  assert.equal(r.status, 200);
  assert.equal(r.data.notify.enabled, false);
  assert.equal(r.data.notify.dailyTime, "08:00", "horário inválido ignorado");
  assert.equal(r.data.notify.dueDays, 3);

  // Boas-vindas única para quem já estava vinculado antes da v136
  delete env.db.whatsapp.links.u1.welcomedAt;
  env.geminiQueue.push({ text: "Oi!" });
  sentBefore = env.sent.length;
  await env.wa.processEvent(upsert("x3", "5561995885522", "oi"));
  const out = env.sent.slice(sentBefore).map(m => m.text);
  assert.equal(out.length, 2);
  assert.match(out[0], /Exportações/);
  for (const lang of WhatsApp.LANGS) assert.deepEqual(Object.keys(WhatsApp.NOTIFY[lang]).sort(), Object.keys(WhatsApp.NOTIFY["pt-BR"]).sort(), lang);
});

test("v136: calendário anual em SVG respeita tipos ocultos e Google Agenda calcula eventos do projeto", () => {
  const X = require(path.join(ROOT_DIR, "server", "wa-exports.js"));
  const Gcal = require(path.join(ROOT_DIR, "server", "gcal-sync.js"));
  const trip = {
    id: "t9", mode: "professional",
    data: {
      mode: "professional", title: "F-39", columns: [{ id: "c1", title: "A Fazer" }],
      params: { annualHiddenTypes: ["Marco"] },
      activities: [
        { id: "a1", name: "LBR2 & <teste>", type: "Viagem", start: "2027-03-02", end: "2027-03-20", columnId: "c1" },
        { id: "a2", name: "Oculto", type: "Marco", start: "2027-04-01", columnId: "c1" },
        { id: "a3", name: "Reunião", type: "Reunião", start: "2027-05-05", startTime: "14:30", columnId: "c1" }
      ]
    }
  };
  const r = X.annualSvg(trip, { year: 2027, lang: "en-US" });
  assert.match(r.svg, /^<\?xml/);
  assert.match(r.svg, /LBR2 &amp; &lt;teste&gt;/);
  assert.ok(!r.svg.includes("Oculto"));
  assert.match(r.svg, />MAR</);
  assert.equal(r.events, 2);
  const g = Gcal.install({ getDb: () => ({}), saveDb: () => {}, getTripAccess: () => "owner", appUrl: () => "https://app.test", getGoogleOAuth: () => ({}) });
  assert.equal(g.available(), false);
  const ev = g.desiredEvents(trip, "America/Sao_Paulo");
  assert.equal(ev.size, 3);
  assert.deepEqual(ev.get("mp_a1").payload.end, { date: "2027-03-21" });
  assert.equal(ev.get("mp_a3").payload.start.dateTime, "2027-05-05T14:30:00");
  assert.equal(ev.get("mp_a3").payload.end.dateTime, "2027-05-05T15:30:00");
  assert.match(ev.get("mp_a1").payload.description, /card=a1/);
});

test("v149: próximo cartão de embarque em ordem cronológica, com arquivo e resumo", async () => {
  const env = makeEnv(); // relógio: 2026-12-11 12:00 UTC (09:00 em São Paulo)
  const u = mkUser(env.db, "u1", "ana@example.test");
  const trip = mkTrip(env.db, "t1", "u1", "personal");
  env.blobs.set("bp1", Buffer.from("%PDF-1.4 ida"));
  env.blobs.set("bp2", Buffer.from("%PDF-1.4 volta"));
  env.blobs.set("bp3", Buffer.from("%PDF-1.4 trem"));
  env.db.attachments = {
    att_ida: { id: "att_ida", blob: "bp1", tripId: "t1", activityId: "v1", fileName: "Cartao embarque ida.pdf", mimeType: "application/pdf", size: 12, uploadedAt: 1 },
    att_volta: { id: "att_volta", blob: "bp2", tripId: "t1", activityId: "v1", fileName: "Cartao embarque volta.pdf", mimeType: "application/pdf", size: 14, uploadedAt: 2 },
    att_trem: { id: "att_trem", blob: "bp3", tripId: "t1", activityId: "tr1", fileName: "Bilhete trem.pdf", mimeType: "application/pdf", size: 14, uploadedAt: 3 }
  };
  trip.data.activities.push(
    { id: "old", name: "Voo antigo", type: "Voo", start: "2026-12-01", startTime: "10:00", from: "BSB", to: "GRU", bookingRef: "OLD111" },
    { id: "v1", name: "Viagem Lisboa", type: "Voo", start: "2026-12-20", end: "2027-01-05",
      travelDetails: {
        tickets: [{ id: "att_ida", fileName: "Cartao embarque ida.pdf" }, { id: "att_volta", fileName: "Cartao embarque volta.pdf" }],
        segments: [
          { fileIndex: 1, legType: "volta", origin: "LIS - Lisboa", destination: "GRU - São Paulo", departAt: "2027-01-05T11:00", arriveAt: "2027-01-05T19:00", carrier: "TAP", flightNumber: "TP83", locator: "ABC123" },
          { fileIndex: 0, legType: "ida", origin: "GRU - São Paulo", destination: "LIS - Lisboa", departAt: "2026-12-20T22:35", arriveAt: "2026-12-21T12:10", carrier: "TAP", flightNumber: "TP84", locator: "ABC123", seat: "23C", terminal: "3", passengerName: "ANA" }
        ]
      } },
    { id: "tr1", name: "Trem Sintra", type: "Trem", start: "2026-12-28", startTime: "09:15", from: "Lisboa", to: "Sintra", bookingRef: "CP998" }
  );
  await linkUser(env, u, "+5561995885522");

  // Função pura: ordem cronológica, ignora o que já passou
  const r = env.wa.nextBoarding([trip], { count: 3 }, "America/Sao_Paulo");
  assert.equal(r.found, true);
  assert.equal(r.upcoming_total, 3);
  assert.deepEqual(r.items.map(i => i.out.flight_or_line || i.out.transport), ["TP84", "Trem", "TP83"]);
  assert.equal(r.items[0].out.locator, "ABC123");
  assert.equal(r.items[0].out.seat, "23C");
  assert.equal(r.items[0].out.departure, "2026-12-20 22:35");
  assert.equal(r.items[0].files[0].id, "att_ida", "arquivo do trecho certo (fileIndex)");
  assert.equal(r.items[2].files[0].id, "att_volta");
  assert.equal(r.items[1].files[0].id, "att_trem", "sem trechos: anexo do próprio cartão");

  // Pelo WhatsApp: a ferramenta envia o PDF do próximo embarque depois do texto
  env.geminiQueue.push({ call: { name: "next_boarding_pass", args: {} } });
  env.geminiQueue.push({ text: "Seu próximo embarque: GRU → LIS, 20/12 22:35, TP84, localizador ABC123." });
  const out = await env.wa.processEvent(upsert("b1", "5561995885522", "me manda meu próximo cartão de embarque"));
  assert.equal(out.results[0].status, "replied");
  const fr = env.geminiCalls.at(-1).contents.at(-1).parts[0].functionResponse.response.result;
  assert.equal(fr.departures.length, 1);
  assert.equal(fr.departures[0].from, "GRU - São Paulo");
  assert.equal(fr.departures[0].arrival, "2026-12-21 12:10");
  assert.equal(fr.departures[0].other_upcoming_legs_same_trip.length, 1, "lista a volta como resumo da viagem");
  assert.ok(env.geminiCalls[0].tools[0].functionDeclarations.some(d => d.name === "next_boarding_pass"));
  assert.equal(env.media.length, 1);
  assert.equal(env.media[0].fileName, "Cartao embarque ida.pdf");
  assert.equal(Buffer.from(env.media[0].media, "base64").toString(), "%PDF-1.4 ida");
  assert.ok(env.sent.at(-1).text.includes("ABC123"));
});

/* ---------- v153: ritmo natural e proteção do número ---------- */
test("v153: mensagens picadas em poucos segundos viram uma única resposta (1 chamada à IA)", async () => {
  const env = makeEnv({ debounceMs: "60" });
  const u = mkUser(env.db, "u1", "ana@example.test");
  mkTrip(env.db, "t1", "u1");
  await linkUser(env, u, "+5561995885522");
  env.geminiQueue.push({ text: "Resposta única" });
  const before = env.geminiCalls.length;
  const outs = await Promise.all([
    env.wa.processEvent(upsert("d1", "5561995885522", "cria um cartão")),
    env.wa.processEvent(upsert("d2", "5561995885522", "chamado Comprar passagens")),
    env.wa.processEvent(upsert("d3", "5561995885522", "para sexta"))
  ]);
  assert.equal(env.geminiCalls.length - before, 1, "uma única chamada à IA");
  const lastUserTurn = env.geminiCalls.at(-1).contents.filter(c => c.role === "user").at(-1);
  const sentText = lastUserTurn.parts.map(p => p.text || "").join("\n");
  assert.match(sentText, /cria um cartão[\s\S]*Comprar passagens[\s\S]*para sexta/);
  const statuses = outs.map(o => o.results[0].status).sort();
  assert.deepEqual(statuses, ["merged", "merged", "replied"]);
  assert.equal(env.sent.filter(s => s.text === "Resposta única").length, 1, "uma única resposta enviada");
});

test("v153: excesso de conversas recebe um aviso educado (uma vez) e não chama a IA", async () => {
  let deny = false;
  const env = makeEnv({ rateLimit: key => (deny && key.startsWith("wa_turn5:") ? { allowed: false, retryAfterSec: 120 } : { allowed: true, retryAfterSec: 0 }) });
  const u = mkUser(env.db, "u1", "ana@example.test");
  mkTrip(env.db, "t1", "u1");
  await linkUser(env, u, "+5561995885522");
  deny = true;
  const before = env.geminiCalls.length;
  let r = await env.wa.processEvent(upsert("r1", "5561995885522", "oi"));
  assert.equal(r.results[0].status, "rate_limited");
  r = await env.wa.processEvent(upsert("r2", "5561995885522", "oi de novo"));
  assert.equal(r.results[0].status, "rate_limited");
  assert.equal(env.geminiCalls.length, before);
  assert.equal(env.sent.filter(s => /muitas mensagens em pouco tempo/.test(s.text)).length, 1, "aviso uma única vez");
});

test("v153: áudio acima do limite é recusado com aviso, sem gastar créditos", async () => {
  const env = makeEnv();
  const u = mkUser(env.db, "u1", "ana@example.test");
  mkTrip(env.db, "t1", "u1");
  await linkUser(env, u, "+5561995885522");
  const bal = env.billing.meView(u).credits.balance;
  const before = env.geminiCalls.length;
  const audio = { event: "messages.upsert", instance: "myplan_copilot_master", data: { key: { id: "au1", remoteJid: "5561995885522@s.whatsapp.net", fromMe: false }, message: { audioMessage: { mimetype: "audio/ogg; codecs=opus", seconds: 900 }, base64: Buffer.from("ogg").toString("base64") } } };
  const r = await env.wa.processEvent(audio);
  assert.equal(r.results[0].status, "audio_too_long");
  assert.equal(env.geminiCalls.length, before);
  assert.match(env.sent.at(-1).text, /passa de 5 minutos/);
  assert.equal(env.billing.meView(u).credits.balance, bal);
});

test("v153: código de verificação exige 60 s entre reenvios e créditos acabados oferecem a chave própria", async () => {
  const env = makeEnv({ freeInteractions: "0" });
  const u = mkUser(env.db, "u1", "ana@example.test");
  env.setAuth(u);
  let r = await env.call("POST", "/api/whatsapp/request-otp", { phone: "+5561995885522" });
  assert.equal(r.status, 200);
  r = await env.call("POST", "/api/whatsapp/request-otp", { phone: "+5561995885522" });
  assert.equal(r.status, 429);
  assert.equal(r.data.code, "RATE_LIMIT");
  env.advance(61 * 1000);
  r = await env.call("POST", "/api/whatsapp/request-otp", { phone: "+5561995885522" });
  assert.equal(r.status, 200);
  r = await env.call("POST", "/api/whatsapp/verify-otp", { code: otpFrom(env.sent) });
  assert.equal(r.status, 200);
  assert.equal(r.data.free.limit, 0, "créditos unificados: sem interações grátis à parte");
  env.billing.account("u1").bonusCredits = 0;
  mkTrip(env.db, "t1", "u1");
  r = await env.wa.processEvent(upsert("p1", "5561995885522", "resumo"));
  assert.equal(r.results[0].status, "paywall");
  assert.match(env.sent.at(-1).text, /assinar um plano ou comprar um pacote[\s\S]*própria chave do Gemini/);
});

/* ---------- v188: triagem profissional do Copiloto ---------- */
const P = "5561995885522";
async function triageEnv(opts = {}) {
  const env = makeEnv({ ...opts, extraEnv: { WHATSAPP_TRIAGE: "1", ...(opts.extraEnv || {}) } });
  if (!opts.db) {
    await env.call("POST", "/api/webhooks/evolution", { event: "connection.update", instance: "myplan_copilot_master", data: { state: "open", wuid: "5511900000000@s.whatsapp.net" } }, { apikey: "glob-key" });
    await env.wa.whenIdle();
    const u = mkUser(env.db, "u1", "ana@example.test");
    mkTrip(env.db, "t1", "u1");
    await linkUser(env, u, "+" + P, "pt-BR");
  }
  return env;
}
const aud = (id, body, seconds = 30) => ({ event: "messages.upsert", instance: "myplan_copilot_master", apikey: "glob-key", data: { key: { id, remoteJid: P + "@s.whatsapp.net", fromMe: false }, message: { audioMessage: { mimetype: "audio/ogg; codecs=opus", seconds }, base64: Buffer.from(body).toString("base64") } } });
const say = (env, id, text) => env.wa.processEvent(upsert(id, P, text));
const liveCards = env => (env.db.trips.t1.data.activities || []).filter(a => !a.archived);
const cardJson = obj => ({ text: JSON.stringify(obj) });

test("v188 triagem: cada envio recebe UMA resposta com o que chegou, o total e as opções", async () => {
  const env = await triageEnv();
  const g0 = env.geminiCalls.length;
  const s0 = env.sent.length;
  const r = await say(env, "m1", "Reunião com a Ana amanhã às 10h");
  assert.equal(r.results[0].status, "triage");
  assert.equal(env.sent.length - s0, 1, "uma única mensagem");
  const first = env.sent.at(-1).text;
  assert.match(first, /Recebi \*1 mensagem\*/);
  assert.match(first, /\*O que você quer fazer\?\*/);
  assert.match(first, /\*1\.\* Aguardar, ainda vou enviar mais/);
  assert.match(first, /\*3\.\* Criar um cartão novo com tudo/);
  assert.match(first, /\*0\.\* Descartar tudo/);
  assert.ok(env.geminiCalls.slice(g0).every(c => !c.tools), "antes da escolha a IA só classifica; nada é criado");
  assert.equal(liveCards(env).length, 0);

  await say(env, "m2", "1");
  assert.match(env.sent.at(-1).text, /pode enviar o restante/);

  const s1 = env.sent.length;
  await say(env, "m3", "Ela pediu o orçamento até sexta");
  assert.equal(env.sent.length - s1, 1);
  assert.match(env.sent.at(-1).text, /Recebi \*1 mensagem\*\.\nNo pacote até agora: \*2 mensagens\*/);
  assert.match(env.sent.at(-1).text, /\*1\.\* Aguardar/);

  env.geminiQueue.push(cardJson({ title: "Reunião com a Ana: orçamento até sexta", summary: "Contexto:\n- Reunião amanhã às 10h\nPróximos passos:\n- Enviar orçamento", checklist: ["Enviar orçamento até sexta"], due_date: "" }));
  await say(env, "m4", "3");
  const cards = liveCards(env);
  assert.equal(cards.length, 1);
  const card = cards[0];
  assert.equal(card.name, "Reunião com a Ana: orçamento até sexta");
  assert.match(card.notes, /Próximos passos:/);
  assert.match(card.notes, /Conteúdo recebido pelo WhatsApp/);
  assert.match(card.notes, /Reunião com a Ana amanhã às 10h/);
  assert.match(card.notes, /orçamento até sexta/);
  assert.deepEqual(card.subtasks.map(s => s.text), ["Enviar orçamento até sexta"]);
  assert.match(env.sent.at(-1).text, /\*Cartão criado:\* Reunião com a Ana/);
  assert.match(env.sent.at(-1).text, /Checklist: \*1\*/);
  const prompt = JSON.stringify(env.geminiCalls.at(-1));
  assert.match(prompt, /responseMimeType/);
  assert.match(prompt, /Reunião com a Ana amanhã/);
  assert.equal(env.db.whatsapp.triage[`myplan_copilot_master:${P}`], undefined, "pacote fechado depois da ação");
});

test("v188 triagem: 4 áudios viram UM cartão com as 4 transcrições completas e os 4 anexos", async () => {
  const env = await triageEnv();
  const long = "Na reunião com a Elbit ficou decidido transmitir 8 alvos pelo Link BR2. ".repeat(40);
  for (let i = 1; i <= 4; i++) {
    const s0 = env.sent.length;
    env.geminiQueue.push({ text: `transcrição ${i}: ${long}` });
    await env.wa.processEvent(aud("au" + i, "audio-" + i, 20 + i));
    assert.equal(env.sent.length - s0, 1, `áudio ${i}: uma resposta só`);
  }
  assert.match(env.sent.at(-1).text, /Recebi \*1 áudio\* \(0:24\)\.\nNo pacote até agora: \*4 áudios\* \(1:30\)/);
  env.geminiQueue.push(cardJson({ title: "Link BR2: alvos radar e SARDA", summary: "Pontos principais:\n- 8 alvos no Link BR2", checklist: ["Consultar Florença", "Consultar Batisti"], due_date: "" }));
  const g0 = env.geminiCalls.length;
  await say(env, "au5", "3");
  const calls = env.geminiCalls.slice(g0);
  assert.equal(calls.length, 1, "os áudios já foram transcritos ao chegar; a ação faz uma chamada só");
  const tr = env.geminiCalls.filter(c => JSON.stringify(c).includes("Transcribe this audio word for word"));
  assert.equal(tr.length, 4, "cada áudio transcrito uma única vez");
  tr.forEach(c => assert.ok(!c.tools, "a transcrição não tem ferramentas: não cria nada"));
  const compose = JSON.stringify(calls[0]);
  for (let i = 1; i <= 4; i++) assert.ok(compose.includes(`transcrição ${i}`), `montagem recebe a transcrição ${i}`);
  const cards = liveCards(env);
  assert.equal(cards.length, 1, "um único cartão");
  const card = cards[0];
  for (let i = 1; i <= 4; i++) assert.ok(card.notes.includes(`transcrição ${i}: ${long.trim()}`), `transcrição ${i} completa nas notas`);
  assert.match(card.notes, /\[Áudio 1 · 0:21\]/);
  assert.equal(card.attachments.length, 4, "os 4 áudios anexados");
  assert.equal(Object.values(env.db.attachments).filter(a => a.activityId === card.id).length, 4);
  assert.match(card.attachments[0].fileName, /^Áudio 1 - WhatsApp/);
  assert.equal(card.subtasks.length, 2);
  assert.match(env.sent.at(-1).text, /Anexos: \*4\* · Checklist: \*2\*/);
});

test("v188 triagem: áudios que chegam juntos recebem uma resposta só (sem duplicar)", async () => {
  const env = await triageEnv({ debounceMs: "40" });
  const s0 = env.sent.length;
  await Promise.all([env.wa.processEvent(aud("b1", "x1")), env.wa.processEvent(aud("b2", "x2")), env.wa.processEvent(upsert("b3", P, "sobre o radar"))]);
  await env.wa.whenIdle();
  assert.equal(env.sent.length - s0, 1);
  assert.match(env.sent.at(-1).text, /Recebi \*2 áudios\* \(1:00\) · \*1 mensagem\*/);
});

test("v188 triagem: o pacote sobrevive a um reinício do servidor", async () => {
  const env = await triageEnv();
  env.geminiQueue.push({ text: "parte um" });
  await env.wa.processEvent(aud("r1", "antes-do-reinicio"));
  await say(env, "r2", "1");
  const env2 = await triageEnv({ db: env.db });
  env2.geminiQueue.push({ text: "parte dois" });
  await env2.wa.processEvent(aud("r3", "depois-do-reinicio"));
  assert.match(env2.sent.at(-1).text, /No pacote até agora: \*2 áudios\*/);
  env2.geminiQueue.push(cardJson({ title: "Assunto completo", summary: "Resumo", checklist: [] }));
  await env2.wa.processEvent(upsert("r4", P, "3"));
  const card = liveCards(env2)[0];
  assert.equal(liveCards(env2).length, 1);
  assert.equal(card.attachments.length, 2, "o áudio de antes do reinício também entrou");
  assert.match(card.notes, /parte um/);
  assert.match(card.notes, /parte dois/);
});

test("v188 triagem: número solto sem nada pendente não cria nada", async () => {
  const env = await triageEnv();
  await say(env, "n1", "3");
  assert.match(env.sent.at(-1).text, /Não há nada pendente/);
  assert.equal(liveCards(env).length, 0);
  assert.equal(Object.keys(env.db.whatsapp.triage || {}).length, 0);
});

test("v188 triagem: falha da IA não perde o pacote; tentar de novo funciona", async () => {
  const env = await triageEnv();
  await say(env, "f1", "Comprar passagens para Lisboa");
  env.geminiQueue.push({ text: "isto não é json" });
  await say(env, "f2", "3");
  assert.match(env.sent.at(-1).text, /continuam guardadas/);
  assert.equal(liveCards(env).length, 0);
  assert.equal(env.db.whatsapp.triage[`myplan_copilot_master:${P}`].state, "menu");
  env.geminiQueue.push(cardJson({ title: "Passagens para Lisboa", summary: "Comprar passagens", checklist: ["Comprar passagens"] }));
  await say(env, "f3", "3");
  assert.equal(liveCards(env).length, 1);
  assert.equal(liveCards(env)[0].name, "Passagens para Lisboa");
});

test("v188 triagem: ata em cartão novo pergunta o projeto e grava a ata completa", async () => {
  const env = await triageEnv();
  mkTrip(env.db, "t2", "u1");
  env.db.trips.t1.data.activities = [{ id: "k1", name: "Planejamento de viagem", notes: "", subtasks: [], attachments: [] }];
  env.geminiQueue.push({ text: "Participaram Ana e Bruno. Decidimos adiar o voo." });
  await env.wa.processEvent(aud("a1", "reuniao"));
  await say(env, "a2", "2");
  assert.match(env.sent.at(-1).text, /\*Onde salvar a ata\?\*/);
  assert.match(env.sent.at(-1).text, /\*1\.\* Em um cartão novo/);
  assert.match(env.sent.at(-1).text, /\*2\.\* \*Planejamento de viagem\*/);
  await say(env, "a3", "1");
  assert.match(env.sent.at(-1).text, /\*Em qual projeto\?\*/);
  const pick = env.sent.at(-1).text.match(/\*(\d)\.\* \*Projeto t1\*/)[1];
  env.geminiQueue.push(cardJson({ title: "Reunião de planejamento", summary: "Reunião sobre o voo.", participants: ["Ana", "Bruno"], decisions: ["Adiar o voo"], actions: [{ task: "Remarcar passagem", owner: "Ana", due: "" }], topics: [], open_questions: [] }));
  await say(env, "a4", pick);
  assert.match(env.sent.at(-1).text, /Ata salva/);
  const card = liveCards(env).find(a => a.name === "Reunião de planejamento");
  assert.ok(card);
  assert.equal(card.minutes.length, 1);
  assert.match(card.minutes[0].html, /<h2>Participantes<\/h2><ul><li>Ana<\/li><li>Bruno<\/li><\/ul>/);
  assert.match(card.minutes[0].html, /<h2>Decisões<\/h2>/);
  assert.match(card.minutes[0].html, /Decidimos adiar o voo/, "conteúdo original na ata");
  assert.deepEqual(card.minutes[0].participants, ["Ana", "Bruno"]);
  assert.equal(card.attachments.length, 1);
  assert.equal(card.subtasks[0].text, "Remarcar passagem");
  assert.match(env.sent.at(-1).text, /\*Ata salva no cartão:\* Reunião de planejamento/);
});

test("v188 triagem: adicionar a cartão existente lista os mais relevantes e aceita busca", async () => {
  const env = await triageEnv();
  env.db.trips.t1.data.activities = [
    { id: "c1", name: "Férias em Lisboa", notes: "", subtasks: [], attachments: [], updatedAt: 5 },
    { id: "c2", name: "Relatório do radar Elbit", notes: "", subtasks: [], attachments: [], updatedAt: 1 }
  ];
  await say(env, "x1", "Atualização sobre o radar da Elbit");
  await say(env, "x2", "4");
  assert.match(env.sent.at(-1).text, /\*1\.\* \*Relatório do radar Elbit\*/, "o mais relevante vem primeiro");
  await say(env, "x3", "lisboa");
  assert.match(env.sent.at(-1).text, /\*1\.\* \*Férias em Lisboa\*/);
  await say(env, "x4", "1");
  const c1 = env.db.trips.t1.data.activities.find(a => a.id === "c1");
  assert.match(c1.notes, /Atualização sobre o radar da Elbit/);
  assert.match(env.sent.at(-1).text, /\*Adicionado ao cartão:\* Férias em Lisboa/);
});

test("v188 triagem: só resumir não cria nada; descartar limpa o pacote", async () => {
  const env = await triageEnv();
  await say(env, "s1", "Lista: comprar pão, pagar a luz");
  env.geminiQueue.push({ text: "*Resumo*\n- comprar pão\n- pagar a luz" });
  await say(env, "s2", "7");
  assert.match(env.sent.at(-1).text, /pagar a luz/);
  assert.equal(liveCards(env).length, 0);
  await say(env, "s3", "outra coisa");
  await say(env, "s4", "0");
  assert.match(env.sent.at(-1).text, /descartei/);
  assert.equal(Object.keys(env.db.whatsapp.triage).length, 0);
});

test("v188 triagem: unificar pelo WhatsApp lista o grupo, pede o principal e arquiva os absorvidos", async () => {
  const env = await triageEnv();
  env.db.trips.t1.data = { ...env.db.trips.t1.data, activities: [
    { id: "c1", name: "Alpha", notes: "a", subtasks: [], minutes: [], tags: [], attachments: [], relatedCardIds: ["c2"] },
    { id: "c2", name: "Beta", notes: "b", subtasks: [], minutes: [], tags: [], attachments: [], relatedCardIds: ["c1"] }
  ] };
  await say(env, "u1m", "junta os cartões");
  assert.match(env.sent.at(-1).text, /\*8\.\* Unificar cartões vinculados/);
  await say(env, "u2m", "8");
  assert.match(env.sent.at(-1).text, /Em qual cartão/);
  await say(env, "u3m", "1");
  assert.match(env.sent.at(-1).text, /principal/);
  const n = env.sent.at(-1).text.match(/\*(\d)\.\* \*Alpha\*/)[1];
  await say(env, "u4m", n);
  assert.match(env.sent.at(-1).text, /\*Cartões unificados em:\* Alpha/);
  const acts = env.db.trips.t1.data.activities;
  const beta = acts.find(a => a.id === "c2");
  const alpha = acts.find(a => a.id === "c1");
  assert.equal(beta.archived, true, "absorvido fica arquivado, não apagado");
  assert.equal(beta.mergedInto, "c1");
  assert.equal(alpha.merges.length, 1);
});

test("v188 intenção: pergunta por texto é respondida na hora, sem menu", async () => {
  const env = await triageEnv();
  env.geminiQueue.push({ text: "Esta semana: *Reunião SAAB* quarta 10h." });
  await say(env, "q1", "Quais são meus compromissos desta semana?");
  assert.match(env.sent.at(-1).text, /Reunião SAAB/);
  assert.doesNotMatch(env.sent.at(-1).text, /O que você quer fazer/);
  assert.ok(env.geminiCalls.at(-1).tools, "foi o agente (com ferramentas) que respondeu");
  assert.equal(Object.keys(env.db.whatsapp.triage || {}).length, 0, "nenhum pacote aberto");
});

test("v188 intenção: pergunta por áudio é transcrita e respondida, sem menu e sem cobrar duas vezes", async () => {
  const env = await triageEnv({ freeInteractions: "0" });
  const before = env.billing.meView(env.db.users.u1).credits.balance;
  env.geminiQueue.push({ text: "o que eu tenho para hoje" });
  env.geminiQueue.push({ text: "Hoje você tem 1 compromisso: dentista às 15h." });
  await env.wa.processEvent(aud("q2", "pergunta"));
  assert.match(env.sent.at(-1).text, /dentista às 15h/);
  assert.match(JSON.stringify(env.geminiCalls.at(-1).contents), /o que eu tenho para hoje/);
  const spent = before - env.billing.meView(env.db.users.u1).credits.balance;
  assert.equal(spent, env.billing.costOf("whatsapp-media"), "só a mídia é cobrada");
});

test("v188 intenção: pergunta com pacote pendente é respondida e lembra do pacote", async () => {
  const env = await triageEnv();
  env.geminiQueue.push({ text: "relato da obra" });
  await env.wa.processEvent(aud("q3", "relato"));
  assert.match(env.sent.at(-1).text, /O que você quer fazer/);
  env.geminiQueue.push({ text: "Amanhã: reunião às 9h." });
  await say(env, "q4", "me dê os compromissos de amanhã");
  assert.match(env.sent.at(-2).text, /reunião às 9h/);
  assert.match(env.sent.at(-1).text, /ainda tem informações aguardando: \*1 áudio\*/);
  await say(env, "q5", "opções");
  assert.match(env.sent.at(-1).text, /\*1\.\* Aguardar/);
});
