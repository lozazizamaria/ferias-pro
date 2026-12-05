"use strict";

/* ==========================================================================
   My Plan — Texto de e-mails recebidos (Email-to-Card)
   Funções puras, sem estado: charset (A3), quoted-printable, RFC 2047 e
   limpeza do corpo que vira descrição do cartão (A4). Extraído do server.js (E1).
   ========================================================================== */

// A3: decodificação de charset com TextDecoder (WHATWG) e fallback windows-1252
// quando o charset declarado não bate com os bytes (gera U+FFFD / mojibake).
const CHARSET_ALIASES = {
  "latin1": "windows-1252", "iso-8859-1": "windows-1252", "iso8859-1": "windows-1252",
  "us-ascii": "utf-8", "ascii": "utf-8", "utf8": "utf-8", "cp1252": "windows-1252",
  "iso-8859-15": "iso-8859-15", "iso8859-15": "iso-8859-15"
};

function tryTextDecode(buf, label) {
  try {
    return new TextDecoder(label, { fatal: false }).decode(buf);
  } catch {
    return null;
  }
}

function decodeBufferCharset(buf, charset = "utf-8") {
  if (!Buffer.isBuffer(buf)) buf = Buffer.from(buf || "");
  const raw = String(charset || "utf-8").trim().toLowerCase().replace(/^["']|["']$/g, "");
  const label = CHARSET_ALIASES[raw] || raw || "utf-8";
  let out = tryTextDecode(buf, label);
  if (out === null) out = tryTextDecode(buf, "utf-8") || buf.toString("utf8");
  if (label === "utf-8" && out.includes("�")) {
    // Declarado UTF-8 mas bytes são Latin-1/Windows-1252 (comum em Outlook/Exchange)
    const alt = tryTextDecode(buf, "windows-1252");
    if (alt !== null) out = alt;
  } else if (label !== "utf-8" && /[ÃÂ][\u0080-¿]/.test(out)) {
    // Declarado Latin-1 mas bytes são UTF-8 (mojibake "Ã©", "Ã£")
    const utf = tryTextDecode(buf, "utf-8");
    if (utf !== null && !utf.includes("�")) out = utf;
  }
  return out;
}

// Cabeçalhos 8-bit crus (sem encoded-words) chegam como string "binary": reinterpreta como UTF-8 se válido.
function fixRawHeaderEncoding(val) {
  const s = String(val || "");
  if (!/[\u0080-ÿ]/.test(s) || /[^\u0000-ÿ]/.test(s)) return s;
  const utf = Buffer.from(s, "binary").toString("utf8");
  return utf.includes("�") ? s : utf;
}

function decodeQuotedPrintableBuffer(str) {
  const cleaned = String(str || "").replace(/=\r?\n/g, "");
  const bytes = [];
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === "=" && i + 2 < cleaned.length && /^[0-9A-Fa-f]{2}$/.test(cleaned.slice(i + 1, i + 3))) {
      bytes.push(parseInt(cleaned.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      bytes.push(cleaned.charCodeAt(i) & 0xff);
    }
  }
  return Buffer.from(bytes);
}

function decodeRfc2047(rawHeader) {
  const unfolded = fixRawHeaderEncoding(String(rawHeader || "").replace(/\r?\n[ \t]+/g, " ").trim());
  if (!unfolded.includes("=?")) return unfolded;
  // Remove espaços entre encoded-words adjacentes
  const joined = unfolded.replace(/(\?=)\s+(=\?)/g, "$1$2");
  return joined.replace(/=\?([^?]+)\?([bBqQ])\?([^?]*)\?=/g, (_, charset, enc, data) => {
    try {
      if (String(enc).toUpperCase() === "B") {
        return decodeBufferCharset(Buffer.from(data.replace(/\s+/g, ""), "base64"), charset);
      }
      const qData = data.replace(/_/g, " ");
      return decodeBufferCharset(decodeQuotedPrintableBuffer(qData), charset);
    } catch {
      return data;
    }
  });
}

function stripHtmlToText(html) {
  return String(html || "")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6]|blockquote)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// A4: limpeza do texto do e-mail que vira descrição do cartão
const INBOUND_TEXT_MAX_CHARS = 20000;
const INBOUND_DISCLAIMER_RE = /(esta mensagem (pode conter|é destinada)|this (e-?mail|message) (and any attachments )?(is|may be) (confidential|intended)|aviso de confidencialidade|confidentiality notice|antes de imprimir|please consider the environment|enviado do meu (iphone|android|celular)|sent from my (iphone|android|mobile))/i;

function cleanInboundBodyText(text) {
  let s = String(text || "")
    .replace(/\r\n?/g, "\n")
    // tags literais residuais (<i>, </b>, <br/>, <span ...>) e entidades HTML comuns
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/?(?:i|b|u|em|strong|span|font|div|p|small|sup|sub|o:p)(?:\s[^<>]*)?>/gi, "")
    .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d{1,6});/g, (_, n) => { try { return String.fromCodePoint(Number(n)); } catch { return ""; } })
    .replace(/[​-‍﻿­]/g, "")
    .replace(/[ \t ]+/g, " ");
  // Parágrafos repetidos (assinaturas/disclaimers em cadeia de respostas) e avisos legais
  const seen = new Set();
  const paras = [];
  let disclaimerKept = false;
  for (const para of s.split(/\n\s*\n/)) {
    const p = para.split("\n").map(l => l.trim()).join("\n").trim();
    if (!p) continue;
    const key = p.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    if (INBOUND_DISCLAIMER_RE.test(p)) {
      if (disclaimerKept) continue;
      disclaimerKept = true;
    }
    paras.push(p);
  }
  s = paras.join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
  if (s.length > INBOUND_TEXT_MAX_CHARS) s = s.slice(0, INBOUND_TEXT_MAX_CHARS).trimEnd() + "\n\n[…]";
  return s;
}

module.exports = {
  decodeBufferCharset,
  fixRawHeaderEncoding,
  decodeQuotedPrintableBuffer,
  decodeRfc2047,
  stripHtmlToText,
  cleanInboundBodyText,
  INBOUND_TEXT_MAX_CHARS
};
