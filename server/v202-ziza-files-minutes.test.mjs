/* ==========================================================================
   v202 — Ziza com anexo e voz, aparência da Ziza pelo Super Admin e
   ata a partir de arquivos (áudio, PowerPoint, PDF, Word, Excel, TXT, anotações).
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const WhatsApp = require(path.join(ROOT, "server", "whatsapp.js"));
const Billing = require(path.join(ROOT, "server", "billing.js"));
const ZizaLook = require(path.join(ROOT, "server", "ziza-look.js"));
const Bizagi = require(path.join(ROOT, "server", "bizagi.js"));
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const LANGS = ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"];

function makeEnv() {
  const db = { users: {}, trips: {}, shares: [], attachments: {}, whatsapp: {} };
  let authUser = null;
  const geminiCalls = [];
  const fetchImpl = async (url, opts = {}) => {
    const body = opts.body ? JSON.parse(opts.body) : null;
    if (url.includes("generativelanguage.googleapis.com")) {
      geminiCalls.push(body);
      return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { role: "model", parts: [{ text: "Li o arquivo." }] } }], usageMetadata: { totalTokenCount: 42 } }) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const ctxBase = {
    getDb: () => db, saveDb: () => {}, readBody: async req => req.body || {},
    getAuthUser: () => (authUser ? { user: authUser } : null),
    isSuperAdminEmail: () => false, findUserByAnyEmail: () => null,
    getUserOwnGeminiKey: () => "", now: () => Date.parse("2026-12-17T12:00:00Z")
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
    checkRateLimit: () => ({ allowed: true, retryAfterSec: 0 }),
    getTripMode: t => t.mode, uid: (p = "") => p + Math.random().toString(16).slice(2, 10),
    getAllTripMemberIds: t => [t.ownerId], getBilling: () => billing, geminiModels: () => ["gemini-test-flash"]
  });
  const call = async (method, body) => { const res = {}; await wa.handle({ method, body, headers: {} }, res, "/api/whatsapp/app-chat"); return { status: res.status, data: res.data }; };
  db.users.u1 = { id: "u1", email: "ana@example.test", name: "Ana" };
  db.trips.t1 = { id: "t1", ownerId: "u1", mode: "professional", name: "Obra", data: { mode: "professional", title: "Obra", columns: [{ id: "c1", title: "A Fazer" }], activities: [] } };
  authUser = db.users.u1;
  return { db, billing, geminiCalls, call };
}

test("v202: Ziza no app recebe um arquivo por mensagem (lê imagem/PDF/áudio, cobra como mídia)", async () => {
  const env = makeEnv();
  const png = Buffer.from("89504e470d0a1a0a", "hex").toString("base64");
  let r = await env.call("POST", { text: "o que tem nesta imagem?", file: { fileName: "foto.png", mimeType: "image/png", dataBase64: `data:image/png;base64,${png}` } });
  assert.equal(r.status, 200);
  assert.equal(r.data.charged, 40, "mensagem com arquivo usa o custo de mídia");
  const parts = env.geminiCalls.at(-1).contents.at(-1).parts;
  assert.ok(parts.some(p => p.inlineData && p.inlineData.mimeType === "image/png" && p.inlineData.data === png), "o arquivo vai para a IA");
  assert.match(env.geminiCalls.at(-1).systemInstruction.parts[0].text, /The user attached a file/);

  // só o arquivo, sem texto: vale como mensagem
  r = await env.call("POST", { file: { fileName: "gravacao.m4a", mimeType: "audio/mp4", dataBase64: Buffer.from("abc").toString("base64") } });
  assert.equal(r.status, 200);

  // Word não é lido pela IA, mas ela sabe que pode anexar ao cartão
  env.billing.account("u1").bonusCredits = 1000;
  r = await env.call("POST", { text: "guarde", file: { fileName: "contrato.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", dataBase64: Buffer.from("PK").toString("base64") } });
  assert.equal(r.status, 200);
  const last = env.geminiCalls.at(-1).contents.at(-1).parts;
  assert.ok(!last.some(p => p.inlineData), "documento que a IA não lê não vai como inlineData");
  assert.ok(last.some(p => /contrato\.docx/.test(p.text || "")));

  assert.equal((await env.call("POST", { text: "x", file: { fileName: "a.png", mimeType: "image/png", dataBase64: "não é base64!" } })).status, 400);
  const huge = "A".repeat(Math.ceil((15 * 1024 * 1024 + 10) / 3) * 4);
  assert.equal((await env.call("POST", { text: "x", file: { fileName: "a.mp3", mimeType: "audio/mpeg", dataBase64: huge } })).status, 413);
});

test("v202: aparência da Ziza — validação, padrão, salvar e voltar ao padrão", () => {
  const db = { meta: {} };
  assert.equal(ZizaLook.current(db).custom, false);
  assert.equal(ZizaLook.current(db).icon, "spark-bubble");
  const r = ZizaLook.sanitize({ icon: "robot", c1: "#ABC", c2: "nada", c3: "#112233", name: "  Lia <b>  ", greeting: "Oi!<script>", position: "left", size: "l" });
  assert.ok(r.ok);
  assert.equal(r.look.c1, "#aabbcc");
  assert.equal(r.look.c2, ZizaLook.DEFAULTS.c2, "cor inválida volta ao padrão");
  assert.equal(r.look.name, "Lia b");
  assert.doesNotMatch(r.look.greeting, /[<>]/);
  assert.equal(r.look.position, "left");
  assert.equal(ZizaLook.sanitize({ icon: "custom", image: "data:text/html;base64,PGI+" }).ok, false, "só imagem");
  assert.equal(ZizaLook.sanitize({ icon: "custom", image: "" }).ok, false);
  const big = "data:image/png;base64," + "A".repeat(300 * 1024);
  assert.equal(ZizaLook.sanitize({ icon: "custom", image: big }).ok, false, "até 200 KB");
  assert.equal(ZizaLook.sanitize({ icon: "custom", image: "data:image/png;base64,iVBORw0KGgo=" }).look.icon, "custom");
  ZizaLook.save(db, r.look);
  assert.equal(db.meta.zizaLook.icon, "robot", "fica em db.meta (persistido no SQLite)");
  assert.equal(ZizaLook.current(db).custom, true);
  ZizaLook.reset(db);
  assert.equal(ZizaLook.current(db).custom, false);
  const srv = read("server/server.js");
  assert.ok(srv.includes('pathname === "/api/ziza-look" && req.method === "GET"'));
  assert.ok(srv.includes('pathname === "/api/admin/ziza-look"'));
  assert.ok(/admin\/ziza-look[\s\S]{0,400}isSuperAdminEmail\(auth\.user\.email\)/.test(srv), "só o Super Admin altera");
});

test("v202: leitor de documentos aceita textos longos para a ata (e o Bizagi segue com o limite dele)", () => {
  // .docx mínimo (ZIP com word/document.xml comprimido)
  const xml = Buffer.from(`<w:document><w:body>${"<w:p><w:r><w:t>Linha de texto da reunião</w:t></w:r></w:p>".repeat(3000)}</w:body></w:document>`);
  const comp = zlib.deflateRawSync(xml);
  const name = Buffer.from("word/document.xml");
  const hdr = Buffer.alloc(30);
  hdr.writeUInt32LE(0x04034b50, 0); hdr.writeUInt16LE(8, 8); hdr.writeUInt32LE(comp.length, 18); hdr.writeUInt16LE(name.length, 26);
  const docx = Buffer.concat([hdr, name, comp]).toString("base64");
  const src = [{ name: "ata.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", dataBase64: docx }];
  const small = Bizagi.buildSourceParts(src);
  const large = Bizagi.buildSourceParts(src, { maxText: 400000 });
  assert.ok(small.parts[0].text.length < 29000, "Bizagi mantém o limite de antes");
  assert.ok(large.parts[0].text.length > 60000, "a ata lê o documento inteiro");
  const txt = Bizagi.buildSourceParts([{ kind: "text", name: "Anotações", text: "pauta: orçamento" }], { maxText: 400000 });
  assert.match(txt.parts[0].text, /pauta: orçamento/);
  assert.deepEqual(Bizagi.buildSourceParts([{ name: "velho.ppt", mimeType: "application/vnd.ms-powerpoint", dataBase64: "AAAA" }]).skipped, ["velho.ppt"]);
});

test("v202: ata a partir de documentos — média numa chamada; super completa assunto por assunto, sem teto", async () => {
  const srv = read("server/server.js");
  const a = srv.indexOf("const MINUTES_HTML_RULE");
  const b = srv.indexOf("function aiCostProfile(");
  const { AsyncLocalStorage } = await import("node:async_hooks");
  const AI_CALL_OPTS = new AsyncLocalStorage();
  const calls = [];
  const make = fake => new Function("AI_CALL_OPTS", "callGeminiJSON", "withAiLanguageDirective",
    `${srv.slice(a, b)}; return { buildDocMinutes };`)(AI_CALL_OPTS, fake, s => s);
  const docParts = [{ text: "[Fonte 1 — Conteúdo extraído de \"apresentacao.pptx\"]:\nSlide 1 Orçamento" }];

  const std = await make(async (k, parts, sys) => { calls.push({ parts, sys }); return { title: "Ata", html: "<p>x</p>", summary: "s", details: "d" }; })
    .buildDocMinutes({ apiKey: "k", sourceParts: docParts, audioPart: null, ctxLines: "", lang: "pt-BR", detail: "standard" });
  assert.equal(calls.length, 1);
  assert.ok(calls[0].parts.includes(docParts[0]), "o material vai junto");
  assert.match(calls[0].sys, /apresentações, documentos, anotações/);
  assert.equal(std.html, "<p>x</p>");

  const seen = [];
  const out = await make(async (k, parts, sys) => {
    const opts = AI_CALL_OPTS.getStore() || {};
    seen.push({ text: parts[0].text, maxOut: opts.maxOut, audio: parts.some(p => p && p.fileData) });
    if (/esqueleto/.test(parts[0].text)) {
      return { title: "Planejamento", summary: "s", details: "d", openingHtml: "<h2>1. Identificação</h2>", closingHtml: "<h2>5. Deliberações</h2>",
        topics: [{ title: "Orçamento", where: "slides 1-3" }, { title: "Prazos" }, { title: "Riscos" }, { title: "Equipe" }, { title: "Fornecedores" }] };
    }
    if (/Riscos/.test(parts[0].text) && /Escreva o desenvolvimento/.test(parts[0].text) && !/Equipe"/.test(parts[0].text)) throw new Error("x");
    return { html: `<h3>${parts[0].text.match(/de: (.*)\.$/)[1]}</h3>` };
  }).buildDocMinutes({ apiKey: "k", sourceParts: docParts, audioPart: { fileData: { fileUri: "u" } }, ctxLines: "", lang: "pt-BR", detail: "complete" });
  const segs = seen.filter(s => /Escreva o desenvolvimento/.test(s.text));
  assert.ok(segs.length >= 3, "5 assuntos em grupos de 2");
  assert.ok(segs.every(s => s.maxOut === 65536), "cada grupo com o teto inteiro de resposta");
  assert.ok(seen.every(s => s.audio), "o áudio, quando existe, vai junto com os documentos");
  assert.ok(out.html.startsWith("<h2>1. Identificação</h2>") && out.html.trimEnd().endsWith("<h2>5. Deliberações</h2>"));
  assert.ok(out.html.indexOf("Orçamento") < out.html.indexOf("Fornecedores"), "na ordem do material");
  assert.ok(out.html.includes("4. Desenvolvimento Detalhado"));

  // rota: aceita documentos com ou sem áudio, e avisa o que não deu para ler
  assert.ok(srv.includes("Bizagi.buildSourceParts(body.sources, { maxText: 400000, maxSources: 12 })"));
  assert.ok(srv.includes("? await buildDocMinutes({"));
  assert.ok(srv.includes("skippedSources: docSrc ? docSrc.skipped : []"));
});

test("v202: app — botões de ata por arquivos, chat com clipe/microfone/ata e painel de aparência", () => {
  const html = read("app/index.html");
  for (const id of ["btnPmAudioFile", "btnProCardMinuteFiles", "btnPminFromFiles", "adminZizaLookHost", "adminBrandIconHost"]) assert.ok(html.includes(`id="${id}"`), id);
  // v220 (A-25): painel do Super Admin carregado sob demanda (loadLazyModule).
  assert.ok(/<script src="ziza-look-admin\.js\?v=\d+"(?: defer)?><\/script>/.test(html) || /zizaLookAdmin: \["ziza-look-admin\.js",/.test(read("app/shared-utils.js")));
  assert.match(read("app/sw.js"), /"\/ziza-look-admin\.js\?v=\d+"/);
  const min = read("app/minutes.js");
  assert.ok(min.includes("function askMinuteSources(") && min.includes("async function generateFromSources("));
  assert.ok(min.includes("minuteFromFiles,") && min.includes("personalMinuteFromFiles,"));
  assert.ok(/\.pdf,\.docx,\.pptx,\.xlsx,\.txt/.test(min), "aceita documentos além de áudio");
  assert.ok(min.includes("attachUpload(payload.uploadId"), "o áudio fica anexado ao cartão");
  assert.ok(read("app/pro.js").includes('window.MyPlanMinutes?.minuteFromFiles({ cardId: editingProCardId })'));
  const js = read("app/ai-chat.js");
  assert.ok(js.includes("data-zc-clip") && js.includes("data-zc-mic") && js.includes("data-zc-minute"));
  assert.ok(js.includes("SpeechRecognition") && js.includes("MediaRecorder"), "ditado e gravação de reserva");
  assert.ok(js.includes('fetch("/api/ziza-look"'));
  assert.ok(read("app/ai-chat.css").includes("var(--zc-c2, #6a4bff)"), "cores configuráveis");
  // v220 (A-25): o painel é aberto via lazyAdminModule("zizaLookAdmin") e o mesmo .load(host).
  const appJs = read("app/app.js");
  assert.ok(appJs.includes("window.MyPlanZizaLookAdmin.load(") || /lazyAdminModule\("zizaLookAdmin"\)\.then\(m => \{[^}]*m\.load\(\$\("#adminZizaLookHost"\)\)/.test(appJs));
  for (const l of LANGS) {
    const loc = JSON.parse(read(`app/locales/${l}.json`));
    for (const k of ["btn", "title", "lead", "sumName", "stdName", "cplName", "cplDesc", "go"]) assert.ok(loc[`minutes.af.${k}`], `${l} minutes.af.${k}`);
    for (const k of ["attach", "mic", "minuteFrom", "fileTooBig"]) assert.ok(loc.aiChat?.[k], `${l} aiChat.${k}`);
    for (const k of ["title", "symbol", "colors", "save", "reset", "iRobot"]) assert.ok(loc.zizaLook?.[k], `${l} zizaLook.${k}`);
  }
});
