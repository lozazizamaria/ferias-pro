"use strict";
/* ==========================================================================
   v218 — Limpeza de HTML/SVG vindos de fora (zero dependências)
   - sanitizeSvgMarkup (A-11/M-07): SVG baixado/enviado sem script, DOCTYPE/ENTITY
     (XXE), eventos on*, javascript:, foreignObject/iframe/embed/object e sem
     nenhuma referência externa (href/xlink:href/url()/@import).
   - sanitizeMinutesHtml (A-11): HTML de ata gerado pela IA (sujeito a prompt
     injection pelo áudio/documentos) só com tags de texto e tabela, sem nenhum
     atributo além de colspan/rowspan.
   ========================================================================== */

function sanitizeSvgMarkup(text) {
  let s = String(text || "");
  for (let i = 0; i < 3; i++) {
    s = s
      .replace(/<!DOCTYPE[^[>]*(\[[\s\S]*?\])?\s*>/gi, "")
      .replace(/<!ENTITY[\s\S]*?>/gi, "")
      .replace(/<\?xml-stylesheet[\s\S]*?\?>/gi, "")
      .replace(/<(script|foreignObject|iframe|embed|object|audio|video)\b[\s\S]*?<\/\1\s*>/gi, "")
      .replace(/<(script|foreignObject|iframe|embed|object|audio|video)\b[^>]*\/?>/gi, "")
      .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
      .replace(/\s(?:xlink:)?href\s*=\s*(["'])(?!#|data:image\/(?:png|jpe?g|gif|webp);)[^"']*\1/gi, "")
      .replace(/\s(?:xlink:)?href\s*=\s*(?!["'#])[^\s>]+/gi, "")
      .replace(/url\(\s*(["']?)(?!#)[^)]*\1\s*\)/gi, "none")
      .replace(/@import[^;]*;?/gi, "")
      .replace(/javascript:/gi, "");
  }
  return s;
}

const MINUTES_TAGS = ["h1", "h2", "h3", "h4", "h5", "h6", "p", "br", "hr", "ul", "ol", "li", "strong", "b", "em", "i", "u", "s",
  "small", "sub", "sup", "blockquote", "code", "pre", "span", "div", "table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption", "mark"];
const MINUTES_ALLOWED_TAGS = new Set(MINUTES_TAGS);
const DROP_WITH_CONTENT = "script|style|iframe|object|embed|svg|math|template|noscript|textarea|select|title|xmp|noembed|noframes";
const STRAY_LT = new RegExp(`<(?!\\/?(?:${MINUTES_TAGS.join("|")})(?:\\s[^<>]*)?>)`, "g");

function sanitizeMinutesHtml(html) {
  let s = String(html || "");
  s = s.replace(/<!--[\s\S]*?-->/g, "")
    .replace(new RegExp(`<(${DROP_WITH_CONTENT})\\b[\\s\\S]*?<\\/\\1\\s*>`, "gi"), "")
    .replace(new RegExp(`<(${DROP_WITH_CONTENT})\\b[^>]*>`, "gi"), "");
  s = s.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*)>/g, (m, close, tagRaw, attrs) => {
    const tag = tagRaw.toLowerCase();
    if (!MINUTES_ALLOWED_TAGS.has(tag)) return "";
    if (close) return `</${tag}>`;
    const keep = [];
    const re = /\b(colspan|rowspan)\s*=\s*["']?(\d{1,2})["']?/gi;
    let a;
    while ((a = re.exec(attrs))) keep.push(`${a[1].toLowerCase()}="${a[2]}"`);
    return `<${tag}${keep.length ? " " + keep.join(" ") : ""}>`;
  });
  // "<" solto que sobrou (tag quebrada, sem ">") vira texto
  return s.replace(STRAY_LT, "&lt;");
}

module.exports = { sanitizeSvgMarkup, sanitizeMinutesHtml, MINUTES_ALLOWED_TAGS };
