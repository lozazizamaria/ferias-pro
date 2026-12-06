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
   Trilha de auditoria por cartão (append-only, calculada no servidor)
   ====================================================================== */
const AUDIT_FIELDS = [
  { key: "name", label: "name" },
  { key: "columnId", label: "columnId" },
  { key: "start", label: "start" },
  { key: "end", label: "end" },
  { key: "deadline", label: "deadline" },
  { key: "priority", label: "priority" },
  { key: "type", label: "type" },
  { key: "progress", label: "progress", num: true },
  { key: "completed", label: "completed", bool: true },
  { key: "location", label: "location" }
];
const AUDIT_CAP_PER_CARD = 120;
const AUDIT_CAP_TOTAL = 4000;

function auditValue(card, f) {
  const v = card ? card[f.key] : undefined;
  if (f.bool) return v === true ? "1" : "0";
  if (f.num) return String(Math.round(Number(v) || 0));
  return clip(v, 160);
}
function listNames(card) {
  return (Array.isArray(card?.assigneesList) ? card.assigneesList : []).map(a => clip(a?.name || a, 80)).filter(Boolean).sort();
}
function tagList(card) {
  return (Array.isArray(card?.tags) ? card.tags : []).map(x => clip(x, 40)).filter(Boolean).sort();
}
function subCount(card) {
  const subs = Array.isArray(card?.subtasks) ? card.subtasks : [];
  return `${subs.filter(s => s && s.done).length}/${subs.length}`;
}

/**
 * Compara dois estados do projeto e devolve as entradas de auditoria novas.
 * Nunca registra valores financeiros, notas privadas ou anexos.
 */
function diffCardAudit(prevData, nextData, actor, at) {
  const prev = new Map((Array.isArray(prevData?.activities) ? prevData.activities : []).map(c => [String(c?.id), c]));
  const next = new Map((Array.isArray(nextData?.activities) ? nextData.activities : []).map(c => [String(c?.id), c]));
  const who = { by: clip(actor?.name || actor?.email, 120), byId: String(actor?.id || "") };
  const out = [];
  const push = (cardId, action, extra) => out.push({ at, cardId, action, ...who, ...extra });
  next.forEach((card, id) => {
    const old = prev.get(id);
    if (!old) { push(id, "created", { to: clip(card?.name, 160) }); return; }
    AUDIT_FIELDS.forEach(f => {
      const a = auditValue(old, f);
      const b = auditValue(card, f);
      if (a !== b) push(id, "changed", { field: f.label, from: a, to: b });
    });
    const oa = listNames(old).join("|"), na = listNames(card).join("|");
    if (oa !== na) push(id, "changed", { field: "assignees", from: oa, to: na });
    const ot = tagList(old).join("|"), nt = tagList(card).join("|");
    if (ot !== nt) push(id, "changed", { field: "tags", from: ot, to: nt });
    const os = subCount(old), ns = subCount(card);
    if (os !== ns) push(id, "changed", { field: "checklist", from: os, to: ns });
    if ((Array.isArray(old?.attachments) ? old.attachments.length : 0) !== (Array.isArray(card?.attachments) ? card.attachments.length : 0)) {
      push(id, "changed", { field: "attachments", from: String(old?.attachments?.length || 0), to: String(card?.attachments?.length || 0) });
    }
  });
  const trashedIds = new Set((Array.isArray(nextData?.trash) ? nextData.trash : []).map(e => String(e?.card?.id || "")));
  prev.forEach((card, id) => {
    if (next.has(id)) return;
    push(id, trashedIds.has(id) ? "trashed" : "deleted", { from: clip(card?.name, 160) });
  });
  return out;
}

/** Acrescenta entradas ao log do projeto respeitando os limites por cartão e total. */
function appendCardAudit(trip, entries) {
  if (!trip || !entries || !entries.length) return 0;
  if (!Array.isArray(trip.cardAudit)) trip.cardAudit = [];
  trip.cardAudit.push(...entries);
  const perCard = new Map();
  for (let i = trip.cardAudit.length - 1; i >= 0; i--) {
    const e = trip.cardAudit[i];
    const n = (perCard.get(e.cardId) || 0) + 1;
    perCard.set(e.cardId, n);
    if (n > AUDIT_CAP_PER_CARD) trip.cardAudit.splice(i, 1);
  }
  if (trip.cardAudit.length > AUDIT_CAP_TOTAL) trip.cardAudit = trip.cardAudit.slice(-AUDIT_CAP_TOTAL);
  return entries.length;
}

/** Registra as alterações de um salvamento. Chamado pelo handler PUT /api/trips/:id. */
function recordTripAudit(trip, prevData, actor, now = Date.now()) {
  try {
    return appendCardAudit(trip, diffCardAudit(prevData, trip.data || {}, actor, new Date(now).toISOString()));
  } catch { return 0; }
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

  async function handle(req, res, pathname, url) {
    /* ---------- Trilha de auditoria de um cartão ---------- */
    const auditMatch = pathname.match(/^\/api\/trips\/([a-zA-Z0-9_]+)\/audit$/);
    if (auditMatch && req.method === "GET") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." }), true;
      const trip = loadTripFor(res, auth, auditMatch[1]);
      if (!trip) return true;
      const cardId = String(url?.searchParams?.get("cardId") || "").trim();
      const limit = Math.min(200, Math.max(1, parseInt(url?.searchParams?.get("limit") || "60", 10) || 60));
      const all = Array.isArray(trip.cardAudit) ? trip.cardAudit : [];
      const rows = (cardId ? all.filter(e => e && String(e.cardId) === cardId) : all).slice(-limit).reverse();
      return sendJson(res, 200, { ok: true, entries: rows }), true;
    }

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
  diffCardAudit,
  appendCardAudit,
  recordTripAudit,
  buildProjectContext,
  validateCitations,
  scrubCitationMarkers,
  sanitizeAiCard,
  isCardDone,
  install
};
