/* ==========================================================================
   Ziza — Caderno de Reunião: motor puro (navegador e Node) — v163
   Linhas do caderno (texto com formatação simples, carimbo do tempo da
   gravação, etiqueta Decisão/Pendência/Pergunta e vínculos com cartões),
   paginação, atalhos de escrita (@responsável, !prioridade, [] tarefa) e o
   texto que guia a ata da IA.
   ========================================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.MyPlanNotebookCore = api;
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";

  const TAGS = ["decision", "pending", "question"];
  const LINK_KINDS = ["card", "check", "action", "note"];
  const MAX_LINES = 3000;
  const ALLOWED = new Set(["b", "strong", "i", "em", "u", "s", "strike", "mark", "span", "font", "br"]);

  const uid = () => `l${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  const decode = s => String(s || "")
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  const escText = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /** Texto puro de um trecho HTML de linha. */
  function htmlToText(html) {
    return decode(String(html || "").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim();
  }

  const SAFE_STYLE = /^(color|background-color|font-weight|font-style|text-decoration(?:-line)?)\s*:\s*([#a-z0-9(),.%\s-]{1,40})$/i;
  /** Mantém só formatação inline segura (negrito, itálico, sublinhado, riscado, cor e marca-texto). */
  function sanitizeLineHtml(html) {
    let s = String(html || "").slice(0, 8000);
    s = s.replace(/<(script|style|iframe|object|embed|template)[\s\S]*?<\/\1>/gi, "");
    s = s.replace(/<\/?(div|p)[^>]*>/gi, " ");
    s = s.replace(/<(\/?)([a-z0-9]+)([^>]*)>/gi, (m, close, tag, attrs) => {
      const t = tag.toLowerCase();
      if (!ALLOWED.has(t)) return "";
      if (close) return t === "br" ? "" : `</${t === "font" ? "span" : t}>`;
      if (t === "br") return "";
      let style = "";
      const sm = /style\s*=\s*"([^"]*)"/i.exec(attrs) || /style\s*=\s*'([^']*)'/i.exec(attrs);
      if (sm) style = sm[1].split(";").map(x => x.trim()).filter(x => SAFE_STYLE.test(x) && !/url|expression/i.test(x)).join("; ");
      const cm = t === "font" && /color\s*=\s*"?([#a-z0-9]{3,20})"?/i.exec(attrs);
      if (cm) style = [style, `color: ${cm[1]}`].filter(Boolean).join("; ");
      const tagOut = t === "font" ? "span" : t;
      return style ? `<${tagOut} style="${style.replace(/"/g, "")}">` : `<${tagOut}>`;
    });
    for (let k = 0; k < 3; k++) s = s.replace(/<(b|strong|i|em|u|s|strike|mark|span)(?:\s[^>]*)?>(\s*)<\/\1>/gi, "$2");
    return s.replace(/\s{2,}/g, " ").trim();
  }

  function makeLine(over = {}) {
    const html = over.html != null ? sanitizeLineHtml(over.html) : escText(over.text || "");
    return {
      id: over.id || uid(),
      html,
      text: htmlToText(html),
      t: Math.max(0, Number(over.t) || 0),
      tag: TAGS.includes(over.tag) ? over.tag : "",
      todo: Boolean(over.todo),
      page: Boolean(over.page),
      links: Array.isArray(over.links) ? over.links.filter(l => l && LINK_KINDS.includes(l.k)).slice(0, 20) : [],
      // v190: arquivos colados/arrastados na linha (prévia pequena; a miniatura é guardada, o original vai ao cartão)
      media: Array.isArray(over.media) ? over.media.filter(m => m && m.name).slice(0, 6).map(m => ({
        mid: String(m.mid || uid()),
        name: String(m.name).slice(0, 200),
        type: String(m.type || "").slice(0, 80),
        kind: m.kind === "image" ? "image" : "file",
        size: Math.max(0, Number(m.size) || 0),
        thumb: typeof m.thumb === "string" && m.thumb.startsWith("data:image/") ? m.thumb : ""
      })) : []
    };
  }
  function normalizeLines(list) {
    const out = (Array.isArray(list) ? list : []).slice(0, MAX_LINES).map(l => makeLine(l));
    return out;
  }
  /** Converte texto solto (anotações antigas) em linhas. */
  function fromText(text) {
    return String(text || "").split(/\r?\n/).map(s => s.trimEnd()).filter((s, i, a) => s || i < a.length - 1).map(s => {
      const m = /^\[(\d{1,2}:\d{2}(?::\d{2})?)\]\s*/.exec(s);
      let t = 0;
      if (m) { const p = m[1].split(":").map(Number); t = (p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1]) * 1000; }
      return makeLine({ text: m ? s.slice(m[0].length) : s, t });
    });
  }

  /** Quebra as linhas em páginas: cada página tem até `per` linhas; `page: true` força página nova. */
  function paginate(lines, per = 24) {
    const n = Math.max(4, Number(per) || 24);
    const pages = [];
    let cur = [];
    (lines || []).forEach((l, i) => {
      if ((l.page && cur.length) || cur.length >= n) { pages.push(cur); cur = []; }
      cur.push(i);
    });
    pages.push(cur);
    return pages;
  }

  const mmss = ms => { const s = Math.floor((Number(ms) || 0) / 1000); const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); const x = s % 60; return (h ? `${h}:` : "") + `${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}`; };

  /** Atalhos escritos na linha: "@Ana" responsável, "!" prioridade alta, "[]" tarefa. */
  function parseLineHints(text) {
    let s = String(text || "").trim();
    let todo = false, priority = "", assignee = "";
    const td = /^\[\s?\]\s*/.exec(s);
    if (td) { todo = true; s = s.slice(td[0].length); }
    const at = /(^|\s)@([\p{L}][\p{L}\p{N}._-]{1,40})/u.exec(s);
    if (at) { assignee = at[2].replace(/[._]/g, " "); s = (s.slice(0, at.index) + at[1] + s.slice(at.index + at[0].length)).trim(); }
    if (/(^|\s)!{1,3}(?=\s|$)/.test(s)) { priority = "Alta"; s = s.replace(/(^|\s)!{1,3}(?=\s|$)/g, " ").trim(); }
    return { title: s.replace(/\s{2,}/g, " ").trim(), todo, priority, assignee };
  }

  const TAG_LABEL = { decision: "Decisão", pending: "Pendência", question: "Pergunta" };
  const KIND_LABEL = { card: "cartão novo", check: "checklist", action: "ação realizada", note: "observação" };

  /** Texto enviado à IA e guardado na ata (com momento, etiqueta e destino de cada linha). */
  function notesText(lines, labels = {}) {
    const TL = { ...TAG_LABEL, ...(labels.tags || {}) };
    const KL = { ...KIND_LABEL, ...(labels.kinds || {}) };
    return (lines || []).filter(l => l && l.text).map(l => {
      const tag = l.tag ? `${TL[l.tag]}: ` : "";
      const links = l.links.length ? ` (→ ${l.links.map(k => `${KL[k.k] || k.k} “${k.name || ""}”`).join("; ")})` : "";
      return `[${mmss(l.t)}] ${l.todo ? "[ ] " : ""}${tag}${l.text}${links}`;
    }).join("\n");
  }

  /** Lista das ações criadas durante a reunião, para o fim da ata. */
  function createdActions(lines) {
    const out = [];
    (lines || []).forEach(l => (l.links || []).forEach(k => out.push({ kind: k.k, name: k.name || "", tripId: k.tripId || "", cardId: k.cardId || "", text: l.text })));
    return out;
  }

  /** Índices selecionados entre a âncora e o alvo (seleção com Shift). */
  function rangeIds(lines, fromId, toId) {
    const a = lines.findIndex(l => l.id === fromId), b = lines.findIndex(l => l.id === toId);
    if (a < 0 || b < 0) return toId ? [toId] : [];
    const [x, y] = a <= b ? [a, b] : [b, a];
    return lines.slice(x, y + 1).map(l => l.id);
  }

  return { TAGS, LINK_KINDS, makeLine, normalizeLines, fromText, sanitizeLineHtml, htmlToText, paginate, parseLineHints, notesText, createdActions, rangeIds, mmss, uid };
});
