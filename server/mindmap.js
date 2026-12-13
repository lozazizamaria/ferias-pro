/* ==========================================================================
   Ziza — Mapa Mental (servidor): geração com IA Gemini a partir de uma ideia
   digitada, áudio gravado e documentos/PDFs/imagens (mesmo leitor multi-fonte
   do Bizagi). Rota: POST /api/mindmap/generate-ai
   Os mapas ficam nos dados do projeto (data.mindmaps) e viajam com o
   salvamento normal — mesmas permissões, backups e sincronização.
   ========================================================================== */
"use strict";

const Core = require("../app/mindmap-core.js");
const { buildSourceParts } = require("./bizagi");

const SYSTEM_PROMPT = `Você é um especialista em mapas mentais e organização de ideias.
Monte um MAPA MENTAL claro e útil a partir das fontes do usuário (ideia/tema, transcrição de áudio, documentos, imagens).

Regras:
- Um único tema central curto (até 6 palavras).
- De 3 a 8 ramos principais, cada um com 2 a 6 sub-ramos; use um 3º nível só quando agregar.
- Textos curtos e objetivos (até 8 palavras por bloco), sem numeração e sem emojis.
- Use "note" (opcional, até 2 frases) para detalhes que não cabem no bloco.
- Não invente fatos que não estejam nas fontes; quando for só um tema, organize as ideias de forma prática (objetivos, etapas, riscos, recursos, responsáveis, prazos…).
- No máximo 80 blocos no total.

Responda SOMENTE com JSON válido neste formato:
{"title":"...","summary":"uma frase","root":{"text":"tema central","children":[{"text":"ramo","note":"opcional","children":[{"text":"sub-ramo"}]}]}}`;

function install(ctx) {
  const {
    getAuthUser, sendJson, readBody, getEffectiveCredentials, callGeminiJSON,
    resolveRequestLang, withAiLanguageDirective, checkRateLimit, getDb, getTripAccess
  } = ctx;

  async function handle(req, res, pathname) {
    if (pathname !== "/api/mindmap/generate-ai" || req.method !== "POST") return false;
    const auth = getAuthUser(req);
    if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." }), true;
    const creds = getEffectiveCredentials(auth.user);
    if (!creds.geminiKey) {
      return sendJson(res, 412, { ok: false, error: "GEMINI_NOT_CONFIGURED", message: "Configure sua Gemini API Key uma única vez na Central de Integrações." }), true;
    }
    const rl = checkRateLimit(`mindmap-ai:${auth.user.id}`, 20, 10 * 60 * 1000);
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
    const ctxText = String(body.contextText || "").slice(0, 20000).trim();
    if (!srcParts.length && !ctxText) {
      return sendJson(res, 400, { ok: false, error: "Escreva uma ideia ou adicione um áudio ou documento." }), true;
    }
    const intro = [
      `Data de referência: ${new Date().toISOString().slice(0, 10)}.`,
      body.title ? `Tema sugerido pelo usuário: ${String(body.title).slice(0, 200)}.` : "",
      ctxText ? `CONTEXTO DO PROJETO (cartões e checklists):\n${ctxText}` : "",
      `Total de fontes: ${read.length}.`
    ].filter(Boolean).join("\n\n");
    try {
      const lang = resolveRequestLang(req, body, auth.user);
      const raw = await callGeminiJSON(creds.geminiKey, [{ text: intro }, ...srcParts], withAiLanguageDirective(SYSTEM_PROMPT, lang));
      const map = Core.sanitizeMap({ ...(raw && typeof raw === "object" ? raw : {}), source: "ai", author: auth.user.name || "" });
      if (!map || !map.root.children.length) return sendJson(res, 502, { ok: false, error: "A IA não retornou um mapa válido." }), true;
      if (body.title && !raw?.title) map.title = String(body.title).slice(0, 200);
      return sendJson(res, 200, {
        ok: true,
        map,
        summary: String(raw?.summary || "").slice(0, 1000),
        sourcesRead: read,
        sourcesSkipped: skipped
      }), true;
    } catch (err) {
      return sendJson(res, 502, { ok: false, error: (err && err.message) || "Falha ao consultar Gemini AI." }), true;
    }
  }

  return { handle };
}

module.exports = { install, SYSTEM_PROMPT };
