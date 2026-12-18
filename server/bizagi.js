/* ==========================================================================
   Ziza — Bizagi Pro (servidor): criação/enriquecimento de fluxogramas BPMN
   com IA Gemini a partir de várias fontes combinadas (áudios, imagens,
   PDFs, documentos Office, planilhas/CSV, textos e contexto do cartão).
   Rota: POST /api/bizagi/generate-ai
   Os diagramas em si ficam nos dados do projeto (data.bizagi) e viajam com o
   salvamento normal — mesmas permissões, backups e sincronização.
   ========================================================================== */
"use strict";

const zlib = require("node:zlib");
const Core = require("../app/bizagi-core.js");

const MAX_SOURCES = 16;
const MAX_INLINE_BYTES = 18 * 1024 * 1024;
const MAX_TEXT_CHARS = 28000;
const INLINE_EXT = new Set(["pdf", "png", "jpg", "jpeg", "webp", "gif", "heic", "mp3", "wav", "ogg", "m4a", "webm", "aac", "flac"]);
const OFFICE_EXT = new Set(["docx", "xlsx", "pptx"]);
const TEXT_EXT = new Set(["txt", "md", "csv", "tsv", "json", "xml", "html", "log", "yml", "yaml"]);

const MIME_BY_EXT = {
  pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", heic: "image/heic",
  mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", m4a: "audio/mp4", webm: "audio/webm", aac: "audio/aac", flac: "audio/flac"
};

/** Texto dos XMLs principais de .docx/.xlsx/.pptx (ZIP local, sem dependências). */
function extractOoxmlText(buf, maxChars = MAX_TEXT_CHARS) {
  const MAX_XML_ENTRIES = 60;
  const MAX_ENTRY_RAW = 4 * 1024 * 1024;
  const MAX_ENTRY_OUT = 2 * 1024 * 1024;
  const MAX_TOTAL_OUT = 6 * 1024 * 1024;
  try {
    const texts = [];
    let pos = 0, read = 0, total = 0;
    while (pos + 30 < buf.length && read < MAX_XML_ENTRIES && total < MAX_TOTAL_OUT) {
      if (buf.readUInt32LE(pos) !== 0x04034b50) break;
      const method = buf.readUInt16LE(pos + 8);
      const compSize = buf.readUInt32LE(pos + 18);
      const nameLen = buf.readUInt16LE(pos + 26);
      const extraLen = buf.readUInt16LE(pos + 28);
      const name = buf.toString("utf8", pos + 30, pos + 30 + nameLen);
      const dataStart = pos + 30 + nameLen + extraLen;
      const dataEnd = dataStart + compSize;
      if (compSize > 0 && compSize <= MAX_ENTRY_RAW && dataEnd <= buf.length && /\.xml$/i.test(name)
        && /(word\/document|ppt\/slides\/slide|xl\/sharedStrings|xl\/worksheets\/sheet)/i.test(name)) {
        read++;
        const raw = buf.subarray(dataStart, dataEnd);
        let out = null;
        if (method === 0) out = raw.subarray(0, MAX_ENTRY_OUT);
        else if (method === 8) out = zlib.inflateRawSync(raw, { maxOutputLength: MAX_ENTRY_OUT });
        if (out && out.length) {
          total += out.length;
          const cleaned = out.toString("utf8")
            .replace(/<\/(w:p|a:p|row|si|tr)>/gi, "\n")
            .replace(/<[^>]+>/g, " ")
            .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
            .replace(/[ \t]+/g, " ")
            .replace(/\n{3,}/g, "\n\n")
            .trim();
          if (cleaned) texts.push(cleaned);
        }
      }
      if (compSize === 0 && (buf.readUInt16LE(pos + 6) & 0x08)) break;
      pos = dataEnd;
    }
    return texts.join("\n\n").slice(0, maxChars);
  } catch {
    return "";
  }
}

function decodeBase64(raw) {
  let s = String(raw || "").trim();
  const i = s.indexOf("base64,");
  if (i !== -1) s = s.slice(i + 7);
  s = s.replace(/\s+/g, "");
  if (!s || !/^[A-Za-z0-9+/=_-]+$/.test(s)) return null;
  try { return Buffer.from(s, "base64"); } catch { return null; }
}

function normalizeMime(mime, ext) {
  let m = String(mime || "").split(";")[0].trim().toLowerCase();
  if (m === "audio/x-m4a") m = "audio/mp4";
  if (m === "audio/wave" || m === "audio/x-wav") m = "audio/wav";
  if (m === "audio/mp3") m = "audio/mpeg";
  if (!m || m === "application/octet-stream") m = MIME_BY_EXT[ext] || "";
  return m;
}

/**
 * Converte as fontes recebidas em partes do Gemini.
 * Devolve { parts, read: [nomes lidos], skipped: [nomes ignorados] }.
 */
function buildSourceParts(sources, opts = {}) {
  const maxText = Number(opts.maxText) > 0 ? Number(opts.maxText) : MAX_TEXT_CHARS; // v202: atas aceitam documentos longos
  const maxSources = Number(opts.maxSources) > 0 ? Number(opts.maxSources) : MAX_SOURCES;
  const parts = [];
  const read = [];
  const skipped = [];
  let inline = 0;
  (Array.isArray(sources) ? sources : []).slice(0, maxSources).forEach((src, idx) => {
    if (!src || typeof src !== "object") return;
    const name = String(src.name || `fonte_${idx + 1}`).replace(/[\r\n]+/g, " ").slice(0, 160);
    const kind = String(src.kind || "").toLowerCase();
    if (kind === "text" || (typeof src.text === "string" && !src.dataBase64)) {
      const txt = String(src.text || "").trim().slice(0, maxText);
      if (txt) { parts.push({ text: `[Fonte ${idx + 1} — Texto/observação do usuário]:\n${txt}` }); read.push(name); }
      return;
    }
    const buf = decodeBase64(src.dataBase64);
    if (!buf || !buf.length) { skipped.push(name); return; }
    const ext = (name.split(".").pop() || "").toLowerCase();
    const mime = normalizeMime(src.mimeType, ext);
    const label = kind === "audio" || mime.startsWith("audio/") ? "Áudio" : (mime.startsWith("image/") ? "Imagem" : "Documento");
    if (mime.startsWith("image/") || mime.startsWith("audio/") || mime === "application/pdf" || INLINE_EXT.has(ext)) {
      if (inline + buf.length > MAX_INLINE_BYTES || !mime) { skipped.push(name); return; }
      inline += buf.length;
      parts.push({ text: `[Fonte ${idx + 1} — ${label}: ${name}]` });
      parts.push({ inlineData: { mimeType: mime, data: buf.toString("base64") } });
      read.push(name);
      return;
    }
    if (OFFICE_EXT.has(ext) || /officedocument/i.test(mime)) {
      const txt = extractOoxmlText(buf, maxText);
      if (txt) { parts.push({ text: `[Fonte ${idx + 1} — Conteúdo extraído de "${name}"]:\n${txt}` }); read.push(name); }
      else skipped.push(name);
      return;
    }
    if (mime.startsWith("text/") || TEXT_EXT.has(ext)) {
      const txt = buf.toString("utf8").slice(0, maxText);
      if (txt.trim()) { parts.push({ text: `[Fonte ${idx + 1} — Arquivo de texto "${name}"]:\n${txt}` }); read.push(name); }
      else skipped.push(name);
      return;
    }
    skipped.push(name);
  });
  return { parts, read, skipped };
}

/** Contexto do cartão vinculado (título, observações, checklist, ações e atas). */
function cardContextText(ctx) {
  if (!ctx || typeof ctx !== "object") return "";
  const cut = (v, n) => String(v == null ? "" : v).slice(0, n);
  const lines = [];
  if (ctx.name) lines.push(`Cartão: ${cut(ctx.name, 200)}`);
  if (ctx.start || ctx.end) lines.push(`Período: ${cut(ctx.start, 10)} a ${cut(ctx.end, 10)}`);
  if (ctx.location) lines.push(`Local: ${cut(ctx.location, 200)}`);
  if (Array.isArray(ctx.assignees) && ctx.assignees.length) lines.push(`Responsáveis: ${ctx.assignees.slice(0, 20).map(x => cut(x, 80)).join(", ")}`);
  if (ctx.notes) lines.push(`Observações: ${cut(ctx.notes, 4000)}`);
  if (Array.isArray(ctx.checklist) && ctx.checklist.length) {
    lines.push("Checklist atual:");
    ctx.checklist.slice(0, 80).forEach((c, i) => lines.push(`  ${i + 1}. [${c && c.done ? "x" : " "}] ${cut(c && c.text, 300)}`));
  }
  if (Array.isArray(ctx.actions) && ctx.actions.length) {
    lines.push("Ações adotadas:");
    ctx.actions.slice(0, 40).forEach(a => lines.push(`  - ${cut(a, 400)}`));
  }
  if (Array.isArray(ctx.minutes) && ctx.minutes.length) {
    lines.push("Atas de reunião (resumo):");
    ctx.minutes.slice(0, 8).forEach(m => lines.push(`  - ${cut(m, 1500)}`));
  }
  return lines.join("\n").slice(0, 16000);
}

/** Resumo textual de um diagrama existente (para o modo "Enriquecer"). */
function diagramOutline(d) {
  const s = Core.sanitizeDiagram(d);
  if (!s) return "";
  const laneName = new Map(s.lanes.map(l => [l.id, l.name]));
  const lines = [`Título: ${s.title}`, `Raias: ${s.lanes.map(l => l.name).join(" | ")}`, "Nós:"];
  s.nodes.forEach(n => lines.push(`  ${n.id} | ${n.type} | raia=${laneName.get(n.laneId) || ""} | ${n.label}${n.duration ? ` | ${n.duration}d` : ""}`));
  lines.push("Conexões:");
  s.edges.forEach(e => lines.push(`  ${e.from} -> ${e.to}${e.label ? ` [${e.label}]` : ""}`));
  return lines.join("\n").slice(0, 20000);
}

const SYSTEM_PROMPT = `Você é um analista de processos sênior especialista em BPMN 2.0 (padrão Bizagi Modeler).
Analise TODAS as fontes fornecidas em conjunto (áudios: transcreva e interprete; imagens: leia fluxogramas desenhados à mão, quadros brancos, prints e organogramas; documentos e planilhas: extraia etapas, responsáveis, prazos e decisões; textos e contexto do cartão).
Monte UM processo sequencial claro e executável:
1. Uma piscina (pool) com o nome do processo e raias (lanes) por responsável, setor ou papel citado nas fontes.
2. Exatamente 1 evento de início ("start") e pelo menos 1 evento de fim ("end").
3. Tarefas ("task") com verbo no infinitivo e objeto (ex.: "Revisar minuta do ofício"), curtas (até 8 palavras).
4. Decisões como gateway exclusivo ("xor") com o rótulo em forma de pergunta (ex.: "Aprovado?") e as saídas rotuladas ("Sim"/"Não" ou condições). Um ramo "Não" pode voltar a uma etapa anterior.
5. Trabalho simultâneo como gateway paralelo ("and"): um para dividir e outro para sincronizar.
6. Esperas, prazos e mensagens como eventos intermediários: "timer" (prazo/aguardar) ou "message" (envio/recebimento de ofício, e-mail).
7. Notas importantes como "note" e documentos produzidos como "doc" (opcional, poucos).
8. "duration" em dias (número) quando houver prazo/estimativa; senão 0.
9. Nunca invente responsáveis ou etapas sem base nas fontes; se faltar informação, use o bom senso do processo e registre em "warnings".
10. Datas: NUNCA escreva datas no texto do "label". Use o campo "dueDate" de cada etapa no formato AAAA-MM-DD.
11. Se a mensagem trouxer "DATA FINAL DO EVENTO", essa data é o dueDate da(s) etapa(s) que entregam o evento (normalmente a última) e as etapas anteriores recebem datas anteriores, em ordem, respeitando a sequência e as durações. Preencha dueDate em TODAS as etapas do tipo task nesse caso.
12. Sem data final informada, deixe dueDate vazio, exceto se as fontes trouxerem prazos explícitos para uma etapa.
Retorne EXCLUSIVAMENTE JSON válido:
{
  "title": "Nome do processo",
  "subtitle": "Objetivo ou escopo em uma frase",
  "summary": "Resumo do que foi entendido das fontes",
  "lanes": [{"name": "Raia/Responsável", "assignee": ""}],
  "nodes": [{"id": "n1", "type": "start|task|xor|and|timer|message|intermediate|end|note|doc", "label": "texto", "lane": "nome exato da raia", "duration": 0, "dueDate": ""}],
  "edges": [{"from": "n1", "to": "n2", "label": ""}],
  "warnings": []
}`;

function install(ctx) {
  const {
    getAuthUser, sendJson, readBody, getEffectiveCredentials, callGeminiJSON,
    resolveRequestLang, withAiLanguageDirective, checkRateLimit, getDb, getTripAccess
  } = ctx;

  async function handle(req, res, pathname) {
    if (pathname !== "/api/bizagi/generate-ai" || req.method !== "POST") return false;
    const auth = getAuthUser(req);
    if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." }), true;
    const creds = getEffectiveCredentials(auth.user);
    if (!creds.geminiKey) {
      return sendJson(res, 412, { ok: false, error: "GEMINI_NOT_CONFIGURED", message: "Configure sua Gemini API Key uma única vez na Central de Integrações." }), true;
    }
    const rl = checkRateLimit(`bizagi-ai:${auth.user.id}`, 20, 10 * 60 * 1000);
    if (!rl.allowed) return sendJson(res, 429, { ok: false, error: "Muitas solicitações de IA. Tente novamente em instantes.", retryAfterSec: rl.retryAfterSec }), true;
    let body;
    try { body = await readBody(req); }
    catch (err) {
      const big = err && err.message === "PAYLOAD_TOO_LARGE";
      return sendJson(res, big ? 413 : 400, { ok: false, error: big ? "Fontes muito grandes. Envie arquivos menores." : "Requisição inválida." }), true;
    }
    if (body.tripId && getDb && getTripAccess) {
      const trip = getDb().trips[String(body.tripId)];
      if (trip && !getTripAccess(trip, auth.user)) return sendJson(res, 403, { ok: false, error: "Sem permissão neste planejamento." }), true;
    }
    const { parts: srcParts, read, skipped } = buildSourceParts(body.sources);
    const cardTxt = cardContextText(body.cardContext);
    const enrich = body.mode === "enrich" && body.existing && typeof body.existing === "object";
    if (!srcParts.length && !cardTxt && !enrich) {
      return sendJson(res, 400, { ok: false, error: "Adicione pelo menos uma fonte (áudio, imagem, documento ou texto)." }), true;
    }
    const intro = [
      `Data de referência: ${new Date().toISOString().slice(0, 10)}.`,
      /^\d{4}-\d{2}-\d{2}$/.test(String(body.endDate || "")) ? `DATA FINAL DO EVENTO: ${body.endDate}. Preencha o dueDate das etapas conforme a regra 11.` : "",
      body.title ? `Nome sugerido pelo usuário: ${String(body.title).slice(0, 200)}.` : "",
      cardTxt ? `CONTEXTO DO CARTÃO VINCULADO:\n${cardTxt}` : "",
      enrich ? `MODO ENRIQUECER: o diagrama abaixo já existe. Devolva o processo COMPLETO, preservando as etapas válidas (mesmos textos) e acrescentando/ajustando o que as novas fontes indicarem.\n${diagramOutline(body.existing)}` : "MODO CRIAR: monte o processo a partir das fontes.",
      `Total de fontes: ${read.length}.`
    ].filter(Boolean).join("\n\n");
    const parts = [{ text: intro }, ...srcParts];
    try {
      const lang = resolveRequestLang(req, body, auth.user);
      const raw = await callGeminiJSON(creds.geminiKey, parts, withAiLanguageDirective(SYSTEM_PROMPT, lang));
      const diagram = Core.sanitizeDiagram(Core.fromGraph(raw, { source: "ai", author: auth.user.name || "" }));
      if (!diagram || !diagram.nodes.length) return sendJson(res, 502, { ok: false, error: "A IA não retornou um fluxo válido." }), true;
      if (body.title && !raw?.title) { diagram.title = String(body.title).slice(0, 200); diagram.pool.name = diagram.title; }
      return sendJson(res, 200, {
        ok: true,
        diagram,
        summary: String(raw?.summary || "").slice(0, 2000),
        warnings: (Array.isArray(raw?.warnings) ? raw.warnings : []).slice(0, 12).map(w => String(w).slice(0, 300)),
        sourcesRead: read,
        sourcesSkipped: skipped
      }), true;
    } catch (err) {
      return sendJson(res, 502, { ok: false, error: (err && err.message) || "Falha ao consultar Gemini AI." }), true;
    }
  }

  return { handle };
}

module.exports = { install, buildSourceParts, cardContextText, diagramOutline, extractOoxmlText, SYSTEM_PROMPT };
