/* ==========================================================================
   My Plan — Rotas enterprise (v103+)
   · IA do Projeto: E-mail→Cartão, Briefing executivo, "Pergunte ao Projeto"
     com citações validadas contra IDs reais de cartões/RAID.
   Funções puras exportadas para testes; rotas instaladas via install(ctx).
   ========================================================================== */
"use strict";

const PRIORITIES = ["Crítica", "Alta", "Média", "Baixa"];
const MAX_CONTEXT_CARDS = 300;

/* ---------------- Datas ---------------- */
function todayIsoUtc(now = Date.now()) {
  return new Date(now).toISOString().slice(0, 10);
}
const isIso = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ""));
const clip = (s, n) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, n);

/* ---------------- Contexto do projeto (sem dados financeiros) ---------------- */
function isCardDone(card, data) {
  const doneCol = String(data?.params?.doneColumnId || "");
  return Boolean(card?.completed || (doneCol && card?.columnId === doneCol));
}

/**
 * Monta o contexto textual enviado à IA. Nunca inclui valores, diárias,
 * gratificações, anexos, logs de ações nem dados do QT.
 * @returns { text, ids:Set<string>, cards:number }
 */
function buildProjectContext(data, opts = {}) {
  const today = opts.today || todayIsoUtc();
  const cols = new Map((Array.isArray(data?.columns) ? data.columns : []).map(c => [c.id, c.title]));
  const all = (Array.isArray(data?.activities) ? data.activities : []).filter(c => c && c.id && !c.archived);
  const cards = all.slice(0, MAX_CONTEXT_CARDS);
  const ids = new Set();
  const lines = [];
  lines.push(`PROJETO: ${clip(data?.title || opts.title || "", 120)}`);
  lines.push(`HOJE: ${today}`);
  lines.push(`CARTÕES (${all.length}${all.length > cards.length ? `, exibindo ${cards.length}` : ""}):`);
  cards.forEach(c => {
    ids.add(String(c.id));
    const done = isCardDone(c, data);
    const due = c.end || c.start || "";
    const status = done ? "concluído" : (due && due < today ? "atrasado" : "aberto");
    const asg = (Array.isArray(c.assigneesList) ? c.assigneesList : []).map(a => clip(a?.name || a, 60)).filter(Boolean).join(", ");
    const deps = (Array.isArray(c.deps) ? c.deps : []).map(d => `${d.type || "FS"}:${d.id}`).join(" ");
    const parts = [
      `[${c.id}] ${clip(c.name, 140)}`,
      `lista: ${clip(cols.get(c.columnId) || c.columnId || "-", 60)}`,
      `tipo: ${clip(c.type || "-", 40)}`,
      c.start ? `período: ${c.start}${c.end && c.end !== c.start ? `..${c.end}` : ""}` : "sem data",
      `status: ${status}`,
      `prioridade: ${clip(c.priority || "Média", 12)}`,
      `progresso: ${Math.round(Number(c.progress) || 0)}%`
    ];
    if (asg) parts.push(`responsáveis: ${asg}`);
    if (c.deadline) parts.push(`prazo final: ${c.deadline}`);
    if (deps) parts.push(`depende de: ${deps}`);
    if (Array.isArray(c.subtasks) && c.subtasks.length) parts.push(`checklist: ${c.subtasks.filter(s => s && s.done).length}/${c.subtasks.length}`);
    if (Array.isArray(c.tags) && c.tags.length) parts.push(`tags: ${c.tags.slice(0, 6).map(x => clip(x, 30)).join(", ")}`);
    if (c.location) parts.push(`local: ${clip(c.location, 80)}`);
    if (c.notes || c.description) parts.push(`descrição: ${clip(c.notes || c.description, 220)}`);
    lines.push(parts.join(" | "));
  });
  const raid = Array.isArray(data?.raid) ? data.raid : [];
  if (raid.length) {
    lines.push(`RAID (${raid.length}):`);
    raid.slice(0, 120).forEach(r => {
      if (!r || !r.id) return;
      ids.add(String(r.id));
      const score = (Number(r.probability) || 0) * (Number(r.impact) || 0);
      lines.push(`[${r.id}] ${clip(r.kind || "risk", 12)}: ${clip(r.title, 140)} | status: ${clip(r.status || "open", 16)} | score: ${score}${r.owner ? ` | dono: ${clip(r.owner, 60)}` : ""}${r.cardId ? ` | cartão: ${r.cardId}` : ""}`);
    });
  }
  const decisions = Array.isArray(data?.decisions) ? data.decisions : [];
  if (decisions.length) {
    lines.push(`DECISÕES (${decisions.length}):`);
    decisions.slice(-60).forEach(d => {
      if (!d || !d.id) return;
      ids.add(String(d.id));
      lines.push(`[${d.id}] ${d.date || ""} ${clip(d.title, 140)}${d.owner ? ` | por: ${clip(d.owner, 60)}` : ""}${d.rationale ? ` | motivo: ${clip(d.rationale, 200)}` : ""}`);
    });
  }
  return { text: lines.join("\n"), ids, cards: cards.length };
}

/** Mantém apenas citações que existem no projeto (sem duplicatas, máx. 12). */
function validateCitations(list, ids) {
  const out = [];
  (Array.isArray(list) ? list : []).forEach(x => {
    const id = String(typeof x === "object" && x ? x.id : x || "").replace(/^\[|\]$/g, "").trim();
    if (id && ids.has(id) && !out.includes(id)) out.push(id);
  });
  return out.slice(0, 12);
}

/** Remove marcadores [id] inventados do texto; mantém os válidos. */
function scrubCitationMarkers(text, ids) {
  return String(text || "").replace(/\[([A-Za-z0-9_:.-]{2,80})\]/g, (m, id) => (ids.has(id) ? m : "")).replace(/[ \t]{2,}/g, " ").trim();
}

/** Normaliza o cartão sugerido pela IA a partir de e-mail/voz. */
function sanitizeAiCard(raw, opts = {}) {
  const c = raw && typeof raw === "object" ? raw : {};
  const start = isIso(c.start) ? c.start : "";
  let end = isIso(c.end) ? c.end : start;
  if (start && end && end < start) end = start;
  const prio = PRIORITIES.find(p => p.toLowerCase() === String(c.priority || "").toLowerCase()) || "Média";
  const types = Array.isArray(opts.types) ? opts.types : [];
  const type = types.find(tp => tp.toLowerCase() === String(c.type || "").toLowerCase()) || (types.includes("Tarefa") ? "Tarefa" : (types[0] || "Tarefa"));
  return {
    name: clip(c.name || c.title, 160) || clip(opts.fallbackName, 160),
    start,
    end,
    type,
    priority: prio,
    location: clip(c.location, 160),
    description: String(c.description || c.summary || "").trim().slice(0, 4000),
    assignees: (Array.isArray(c.assignees) ? c.assignees : []).map(x => clip(x, 80)).filter(Boolean).slice(0, 8),
    subtasks: (Array.isArray(c.subtasks) ? c.subtasks : []).map(x => clip(typeof x === "object" ? x?.text : x, 200)).filter(Boolean).slice(0, 15),
    tags: (Array.isArray(c.tags) ? c.tags : []).map(x => clip(x, 40)).filter(Boolean).slice(0, 6)
  };
}

/* ======================================================================
   Rotas
   ====================================================================== */
function install(ctx) {
  const {
    getDb, getAuthUser, getTripAccess, sendJson, readBody, getEffectiveCredentials,
    callGeminiJSON, resolveRequestLang, withAiLanguageDirective, checkRateLimit, getClientIp
  } = ctx;

  const needGemini = (res, creds) => {
    if (creds.geminiKey) return false;
    sendJson(res, 412, { ok: false, error: "GEMINI_NOT_CONFIGURED", message: "Configure sua Gemini API Key uma única vez na Central de Integrações." });
    return true;
  };
  const loadTripFor = (res, auth, tripId) => {
    const trip = getDb().trips[String(tripId || "")];
    if (!trip) { sendJson(res, 404, { ok: false, error: "Planejamento não encontrado." }); return null; }
    if (!getTripAccess(trip, auth.user)) { sendJson(res, 403, { ok: false, error: "Sem permissão neste planejamento." }); return null; }
    return trip;
  };
  const aiLimited = (res, auth) => {
    const rl = checkRateLimit(`pm-ai:${auth.user.id}`, 40, 10 * 60 * 1000);
    if (rl.allowed) return false;
    sendJson(res, 429, { ok: false, error: "Muitas solicitações de IA. Tente novamente em instantes.", retryAfterSec: rl.retryAfterSec });
    return true;
  };

  async function handle(req, res, pathname) {
    /* ---------- E-mail / voz → Cartão ---------- */
    if (pathname === "/api/ai/email-to-card" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." }), true;
      const creds = getEffectiveCredentials(auth.user);
      if (needGemini(res, creds) || aiLimited(res, auth)) return true;
      const body = await readBody(req);
      const text = String(body.text || "").slice(0, 20000).trim();
      if (text.length < 8) return sendJson(res, 400, { ok: false, error: "Texto muito curto." }), true;
      const lang = resolveRequestLang(req, body, auth.user);
      const today = isIso(body.today) ? body.today : todayIsoUtc();
      const types = (Array.isArray(body.types) ? body.types : []).map(x => clip(x, 40)).filter(Boolean).slice(0, 40);
      const sys = `Você converte e-mails, mensagens ou ditados de voz em UM cartão de tarefa do gerenciador de projetos My Plan.
HOJE é ${today}. Resolva datas relativas ("amanhã", "sexta que vem", "dia 12") a partir de HOJE no formato YYYY-MM-DD.
Tipos permitidos: ${types.length ? types.join(", ") : "Tarefa, Reunião, Evento, Viagem"}. Prioridades: Crítica, Alta, Média, Baixa.
Não invente responsáveis, datas ou locais que não estejam no texto; deixe vazio quando ausente.
Retorne EXCLUSIVAMENTE JSON: {"name":"","start":"","end":"","type":"","priority":"Média","location":"","description":"resumo objetivo em até 6 linhas","assignees":[],"subtasks":[],"tags":[]}`;
      try {
        const out = await callGeminiJSON(creds.geminiKey, [{ text: `TEXTO:\n${text}` }], withAiLanguageDirective(sys, lang));
        const card = sanitizeAiCard(out?.card || out, { types, fallbackName: text.split("\n")[0] });
        return sendJson(res, 200, { ok: true, card }), true;
      } catch (err) {
        return sendJson(res, 502, { ok: false, error: err.message || "Falha na IA." }), true;
      }
    }

    /* ---------- Briefing executivo ---------- */
    if (pathname === "/api/ai/project-briefing" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." }), true;
      const body = await readBody(req);
      const trip = loadTripFor(res, auth, body.tripId);
      if (!trip) return true;
      const creds = getEffectiveCredentials(auth.user);
      if (needGemini(res, creds) || aiLimited(res, auth)) return true;
      const lang = resolveRequestLang(req, body, auth.user);
      const ctxData = buildProjectContext(trip.data || {}, { title: trip.name, today: isIso(body.today) ? body.today : undefined });
      const sys = `Você é o PMO do projeto e escreve um briefing executivo curto e factual, baseado SOMENTE no contexto fornecido.
Cite as fontes usando o ID entre colchetes exatamente como aparece no contexto, por exemplo [c_abc123]. Nunca invente IDs.
Retorne EXCLUSIVAMENTE JSON:
{"headline":"uma frase com a situação geral","status":"green|amber|red","highlights":[{"text":"","ids":[]}],"risks":[{"text":"","ids":[]}],"nextSteps":[{"text":"","ids":[]}],"citations":[]}`;
      try {
        const out = await callGeminiJSON(creds.geminiKey, [{ text: ctxData.text }], withAiLanguageDirective(sys, lang));
        const fix = arr => (Array.isArray(arr) ? arr : []).slice(0, 8).map(x => ({
          text: scrubCitationMarkers(typeof x === "object" ? x?.text : x, ctxData.ids).slice(0, 600),
          ids: validateCitations(typeof x === "object" ? x?.ids : [], ctxData.ids)
        })).filter(x => x.text);
        const briefing = {
          headline: scrubCitationMarkers(out?.headline, ctxData.ids).slice(0, 400),
          status: ["green", "amber", "red"].includes(out?.status) ? out.status : "amber",
          highlights: fix(out?.highlights),
          risks: fix(out?.risks),
          nextSteps: fix(out?.nextSteps)
        };
        const cited = new Set(validateCitations(out?.citations, ctxData.ids));
        [...briefing.highlights, ...briefing.risks, ...briefing.nextSteps].forEach(x => x.ids.forEach(id => cited.add(id)));
        briefing.citations = [...cited].slice(0, 24);
        return sendJson(res, 200, { ok: true, briefing, cardsAnalyzed: ctxData.cards }), true;
      } catch (err) {
        return sendJson(res, 502, { ok: false, error: err.message || "Falha na IA." }), true;
      }
    }

    /* ---------- Pergunte ao Projeto ---------- */
    if (pathname === "/api/ai/ask-project" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." }), true;
      const body = await readBody(req);
      const question = String(body.question || "").trim().slice(0, 800);
      if (question.length < 3) return sendJson(res, 400, { ok: false, error: "Pergunta vazia." }), true;
      const trip = loadTripFor(res, auth, body.tripId);
      if (!trip) return true;
      const creds = getEffectiveCredentials(auth.user);
      if (needGemini(res, creds) || aiLimited(res, auth)) return true;
      const lang = resolveRequestLang(req, body, auth.user);
      const ctxData = buildProjectContext(trip.data || {}, { title: trip.name, today: isIso(body.today) ? body.today : undefined });
      const sys = `Responda perguntas sobre o projeto usando SOMENTE o contexto fornecido. Se a resposta não estiver no contexto, diga claramente que não há informação suficiente.
Cite cada afirmação com o ID entre colchetes exatamente como aparece no contexto (ex.: [c_abc123]). Nunca invente IDs, datas ou nomes.
Retorne EXCLUSIVAMENTE JSON: {"answer":"texto com citações [id]","citations":["id1","id2"],"confidence":"high|medium|low"}`;
      try {
        const out = await callGeminiJSON(creds.geminiKey, [{ text: `${ctxData.text}\n\nPERGUNTA: ${question}` }], withAiLanguageDirective(sys, lang));
        const answer = scrubCitationMarkers(out?.answer, ctxData.ids).slice(0, 4000);
        const inline = [...answer.matchAll(/\[([A-Za-z0-9_:.-]{2,80})\]/g)].map(m => m[1]);
        const citations = validateCitations([...(Array.isArray(out?.citations) ? out.citations : []), ...inline], ctxData.ids);
        return sendJson(res, 200, { ok: true, answer, citations, confidence: ["high", "medium", "low"].includes(out?.confidence) ? out.confidence : "medium" }), true;
      } catch (err) {
        return sendJson(res, 502, { ok: false, error: err.message || "Falha na IA." }), true;
      }
    }

    return false;
  }

  return { handle };
}

module.exports = {
  buildProjectContext,
  validateCitations,
  scrubCitationMarkers,
  sanitizeAiCard,
  isCardDone,
  install
};
