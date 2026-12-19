/* ==========================================================================
   Ziza — Enviar uma CÓPIA de um Visage (Bizagi) ou Mapa Mental para outro
   usuário (v192). A pessoa recebe uma cópia independente: o que ela fizer
   no projeto dela não altera o original (e vice-versa). Para edição em
   conjunto, o caminho é compartilhar o projeto inteiro.
   Rotas:
     POST /api/diagram-shares                 { kind, email, item }
     GET  /api/diagram-shares?kind=bizagi     → pendentes recebidos por mim
     POST /api/diagram-shares/:id/accept      → devolve a cópia e encerra o envio
     POST /api/diagram-shares/:id/decline     → recusa
   ========================================================================== */
"use strict";

const crypto = require("node:crypto");
const BizagiCore = require("../app/bizagi-core.js");
const MindmapCore = require("../app/mindmap-core.js");

const KINDS = new Set(["bizagi", "mindmap"]);
const MAX_ITEM_BYTES = 1.5 * 1024 * 1024;
const MAX_PENDING_PER_USER = 50;
const KEEP_DAYS = 60;

/** Remove os vínculos com cartões do remetente (não existem no projeto de quem recebe). */
function cleanItem(kind, raw) {
  if (!raw || typeof raw !== "object") return null;
  if (kind === "bizagi") {
    const d = BizagiCore.sanitizeDiagram(JSON.parse(JSON.stringify(raw)));
    if (!d) return null;
    delete d.cardId;
    d.cardIds = [];
    (d.nodes || []).forEach(n => { if (n) { delete n.cardId; delete n.subtaskId; } });
    return d;
  }
  const m = MindmapCore.sanitizeMap(JSON.parse(JSON.stringify(raw)));
  if (!m || !m.root) return null;
  MindmapCore.walk(m.root, n => { if (n) { n.cardId = ""; n.subtaskId = ""; } });
  delete m.cardId;
  return m;
}

function titleOf(kind, item) {
  const t = kind === "bizagi" ? (item.title || item.pool?.name) : (item.title || item.root?.text);
  return String(t || "").trim().slice(0, 160);
}

function install(ctx) {
  const { getDb, getAuthUser, sendJson, readBody, checkRateLimit, findUserByAnyEmail, pushNotificationToUser, saveDb } = ctx;

  function store() {
    const db = getDb();
    if (!db.diagramShares || typeof db.diagramShares !== "object" || Array.isArray(db.diagramShares)) db.diagramShares = {};
    return db.diagramShares;
  }
  function prune() {
    const all = store();
    const limit = Date.now() - KEEP_DAYS * 86400000;
    Object.keys(all).forEach(id => {
      const s = all[id];
      if (!s || (s.status !== "pending" && (s.respondedAt || 0) < limit) || (s.createdAt || 0) < limit) delete all[id];
    });
  }
  const publicRow = s => ({ id: s.id, kind: s.kind, title: s.title, fromName: s.fromName, createdAt: s.createdAt });

  async function handle(req, res, pathname, url) {
    if (!pathname.startsWith("/api/diagram-shares")) return false;
    const auth = getAuthUser(req);
    if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." }), true;
    const me = auth.user;

    if (pathname === "/api/diagram-shares" && req.method === "GET") {
      const kind = String(url?.searchParams?.get("kind") || "");
      const items = Object.values(store())
        .filter(s => s && s.toUserId === me.id && s.status === "pending" && (!kind || s.kind === kind))
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
        .map(publicRow);
      return sendJson(res, 200, { ok: true, items }), true;
    }

    if (pathname === "/api/diagram-shares" && req.method === "POST") {
      const rl = checkRateLimit(`diagram-share:${me.id}`, 30, 60 * 60 * 1000);
      if (!rl.allowed) return sendJson(res, 429, { ok: false, error: "Muitos envios em pouco tempo. Tente novamente mais tarde." }), true;
      let body;
      try { body = await readBody(req); }
      catch (err) {
        const big = err && err.message === "PAYLOAD_TOO_LARGE";
        return sendJson(res, big ? 413 : 400, { ok: false, error: big ? "Diagrama muito grande para enviar." : "Requisição inválida." }), true;
      }
      const kind = String(body.kind || "");
      if (!KINDS.has(kind)) return sendJson(res, 400, { ok: false, error: "Tipo de diagrama inválido." }), true;
      const email = String(body.email || "").trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return sendJson(res, 400, { ok: false, error: "Informe um e-mail válido." }), true;
      const target = findUserByAnyEmail(email);
      if (!target) {
        // v219 (M-11): poucas tentativas de e-mail sem conta por hora — dificulta varrer a base
        const miss = checkRateLimit(`diagram-share-miss:${me.id}`, 10, 60 * 60 * 1000);
        if (!miss.allowed) return sendJson(res, 429, { ok: false, error: "Muitos envios em pouco tempo. Tente novamente mais tarde." }), true;
      }
      if (!target) return sendJson(res, 404, { ok: false, code: "USER_NOT_FOUND", error: "Nenhuma conta do Ziza usa este e-mail. Peça para a pessoa criar a conta e tente de novo." }), true;
      if (target.id === me.id) return sendJson(res, 400, { ok: false, error: "Você não pode enviar para você mesmo." }), true;
      const item = cleanItem(kind, body.item);
      if (!item) return sendJson(res, 400, { ok: false, error: "Diagrama inválido." }), true;
      const json = JSON.stringify(item);
      if (Buffer.byteLength(json, "utf8") > MAX_ITEM_BYTES) return sendJson(res, 413, { ok: false, error: "Diagrama muito grande para enviar." }), true;
      prune();
      const pending = Object.values(store()).filter(s => s && s.toUserId === target.id && s.status === "pending").length;
      if (pending >= MAX_PENDING_PER_USER) return sendJson(res, 429, { ok: false, error: "Esta pessoa já tem muitos envios pendentes." }), true;
      const id = `dsh_${crypto.randomBytes(9).toString("hex")}`;
      const fromName = String(me.nickname || me.name || "").trim().slice(0, 80) || "Ziza";
      const title = titleOf(kind, item) || (kind === "bizagi" ? "Fluxo" : "Mapa mental");
      store()[id] = { id, kind, title, fromUserId: me.id, fromName, toUserId: target.id, status: "pending", createdAt: Date.now(), item: json };
      try {
        pushNotificationToUser(target.id, {
          kind: "share", actionKey: "diagram_received", actorName: fromName, actorId: me.id,
          entityTitle: title, entityType: kind, entityId: id, targetMode: "professional",
          targetTab: kind === "bizagi" ? "pro-bizagi" : "pro-mindmap"
        });
      } catch {}
      saveDb();
      // v219 (M-11): só o apelido ou o primeiro nome volta para quem enviou
      const toName = String(target.nickname || "").trim() || String(target.name || "").trim().split(/\s+/)[0] || "";
      return sendJson(res, 200, { ok: true, id, toName }), true;
    }

    const m = pathname.match(/^\/api\/diagram-shares\/(dsh_[a-f0-9]{8,40})\/(accept|decline)$/);
    if (m && req.method === "POST") {
      const s = store()[m[1]];
      if (!s || s.toUserId !== me.id) return sendJson(res, 404, { ok: false, error: "Envio não encontrado." }), true;
      if (s.status !== "pending") return sendJson(res, 409, { ok: false, error: "Este envio já foi respondido." }), true;
      s.status = m[2] === "accept" ? "accepted" : "declined";
      s.respondedAt = Date.now();
      let item = null;
      if (m[2] === "accept") { try { item = JSON.parse(s.item); } catch { item = null; } }
      delete s.item; // a cópia fica só no projeto de quem recebeu
      saveDb();
      return sendJson(res, 200, { ok: true, kind: s.kind, item }), true;
    }
    return false;
  }

  return { handle };
}

module.exports = { install, cleanItem };
