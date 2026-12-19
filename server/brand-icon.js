"use strict";
/* ============================================================================
   Ziza — Ícone da marca personalizável (Super Admin) — v149 / v208
   Gera, a partir de um modelo de cores ou de uma imagem enviada, todos os
   arquivos que o app usa: favicon (icon.svg), ícones do PWA (192/512 e
   maskable), ícone do iPhone (apple-touch-icon) e as imagens de prévia de
   links (og-image 1200×630, em pt-BR e em en-US).

   v208: o texto da prévia do WhatsApp/redes (título, descrição, palavras da
   imagem e domínio) é editável pelo Super Admin em pt-BR e en-US e fica em
   DATA_DIR/brand/share.json. Ao servir o index.html, o servidor injeta essas
   tags Open Graph no HTML, porque o rastreador do WhatsApp não executa JS.

   Segurança: SVG enviado nunca é servido como veio. Ele é rasterizado com
   rsvg-convert e o resultado é embutido como PNG num SVG gerado aqui, então
   scripts ou links externos de um SVG enviado não chegam ao navegador.
   ============================================================================ */
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { sanitizeSvgMarkup } = require("./html-sanitize"); // v218 (M-07)

const PRESETS = [
  { id: "azul-prateado", name: "Azul prateado", from: "#22406e", to: "#7d9cc4", accent: "#dbe7f5" },
  { id: "indigo-violeta", name: "Índigo e violeta", from: "#4f46e5", to: "#7c3aed", accent: "#5eead4" },
  { id: "azul-royal", name: "Azul royal", from: "#1d4ed8", to: "#3b82f6", accent: "#e0f2fe" },
  { id: "grafite", name: "Grafite", from: "#1f2937", to: "#4b5563", accent: "#e5e7eb" },
  { id: "petroleo", name: "Petróleo", from: "#0f4c5c", to: "#2a7f8f", accent: "#ccfbf1" }
];
const DEFAULT_PRESET = "azul-prateado";

/* Arquivos servidos em /icons/* quando há ícone personalizado. */
const PNG_TARGETS = {
  "icon-192.png": { w: 192, h: 192, kind: "icon" },
  "icon-512.png": { w: 512, h: 512, kind: "icon" },
  "apple-touch-icon.png": { w: 180, h: 180, kind: "apple" },
  "icon-maskable-192.png": { w: 192, h: 192, kind: "maskable" },
  "icon-maskable-512.png": { w: 512, h: 512, kind: "maskable" },
  "og-image.png": { w: 1200, h: 630, kind: "og", lang: "pt" },
  "og-image-en.png": { w: 1200, h: 630, kind: "og", lang: "en" }
};
const BRAND_FILES = ["icon.svg", ...Object.keys(PNG_TARGETS)];
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const SHARE_FILE = "share.json";
const SITE_ORIGIN = "https://zizaplan.com";

/* Textos da prévia de link (WhatsApp, redes e buscadores). */
const SHARE_DEFAULTS = {
  pt: {
    title: "Ziza — planejamento pessoal e profissional",
    description: "Ziza: planejamento pessoal e profissional com Quadro Trello, Gantt avançado em tela cheia, Fluxo de Caixa, Google Maps, Google Agenda, Carteira do Google e IA Gemini.",
    brand: "Ziza",
    tagline1: "Planejamento pessoal",
    tagline2: "e profissional",
    domain: "zizaplan.com"
  },
  en: {
    title: "Ziza — personal and professional planning",
    description: "Ziza: personal and professional planning with a Trello-style board, full-screen advanced Gantt, Cash Flow, Google Maps, Google Calendar, Google Wallet and Gemini AI.",
    brand: "Ziza",
    tagline1: "Personal and",
    tagline2: "professional planning",
    domain: "zizaplan.com"
  }
};
const SHARE_LIMITS = { title: 80, description: 220, brand: 16, tagline1: 26, tagline2: 26, domain: 40 };
const SHARE_KEYS = Object.keys(SHARE_LIMITS);

const HEX = /^#[0-9a-f]{6}$/i;
const cleanHex = (v, fb) => (HEX.test(String(v || "").trim()) ? String(v).trim().toLowerCase() : fb);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function brandDir(dataDir) { return path.join(dataDir, "brand"); }

function normalizeColors(spec = {}) {
  const p = PRESETS.find(x => x.id === spec.preset) || PRESETS.find(x => x.id === DEFAULT_PRESET);
  return {
    from: cleanHex(spec.from, p.from),
    to: cleanHex(spec.to, p.to),
    accent: cleanHex(spec.accent, p.accent)
  };
}

/* ---------- Textos da prévia ---------- */
function cleanShareValue(v, max) {
  return String(v ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

/** Texto de prévia limpo: campo vazio volta ao padrão do idioma. */
function shareText(input, lang = "pt") {
  const d = SHARE_DEFAULTS[lang] || SHARE_DEFAULTS.pt;
  const src = input && typeof input === "object" ? input : {};
  const out = {};
  for (const k of SHARE_KEYS) out[k] = cleanShareValue(src[k], SHARE_LIMITS[k]) || d[k];
  return out;
}

function readShareRaw(dataDir) {
  try { return JSON.parse(fs.readFileSync(path.join(brandDir(dataDir), SHARE_FILE), "utf8")); } catch { return null; }
}

/** Textos atuais da prévia nos dois idiomas (com padrões quando nada foi salvo). */
function readShare(dataDir) {
  const raw = readShareRaw(dataDir);
  return {
    pt: shareText(raw?.pt, "pt"),
    en: shareText(raw?.en, "en"),
    enAuto: !!raw?.enAuto,
    customized: !!raw,
    updatedAt: raw?.updatedAt || null
  };
}

/* ---------- Desenho do símbolo Z (o mesmo do app) ---------- */
function zMarkColor(stroke, dot) {
  return `<path d="M17.5 20.5H41.5L19 43.5H35.5" fill="none" stroke="${stroke}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="43.5" cy="43.5" r="3.6" fill="${dot}"/>`;
}
function zMark(accent) { return zMarkColor("#ffffff", accent); }
function gradientDefs(c, id) {
  return `<linearGradient id="${id}" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="${c.from}"/>
      <stop offset="1" stop-color="${c.to}"/>
    </linearGradient>
    <radialGradient id="${id}Sheen" cx="16" cy="10" r="46" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.22"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>`;
}

/** Ícone arredondado (favicon e ícones comuns). */
function iconSvg(colors) {
  const c = normalizeColors(colors);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="Ziza">
  <defs>
    ${gradientDefs(c, "zzBg")}
  </defs>
  <rect width="64" height="64" rx="15" fill="url(#zzBg)"/>
  <rect width="64" height="64" rx="15" fill="url(#zzBgSheen)"/>
  ${zMark(c.accent)}
</svg>
`;
}

/** Ícone "maskable" (Android recorta em círculo/squircle): fundo cheio e Z na zona segura. */
function maskableSvg(colors) {
  const c = normalizeColors(colors);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs>
    ${gradientDefs(c, "zzM")}
  </defs>
  <rect width="64" height="64" fill="url(#zzM)"/>
  <rect width="64" height="64" fill="url(#zzMSheen)"/>
  <g transform="translate(6.4 6.4) scale(0.8)">${zMark(c.accent)}</g>
</svg>
`;
}

/** Ícone do iPhone: fundo cheio (o iOS arredonda sozinho). */
function appleSvg(colors) {
  const c = normalizeColors(colors);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs>
    ${gradientDefs(c, "zzA")}
  </defs>
  <rect width="64" height="64" fill="url(#zzA)"/>
  <rect width="64" height="64" fill="url(#zzASheen)"/>
  ${zMark(c.accent)}
</svg>
`;
}

/** Símbolo Z sem fundo: "white" para fundos escuros, "color" para fundos claros. */
function symbolSvg(colors, variant = "white") {
  const c = normalizeColors(colors);
  const body = variant === "color" ? zMarkColor(c.from, c.to) : zMarkColor("#ffffff", c.accent);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="Ziza">
  ${body}
</svg>
`;
}

/** Logotipo horizontal: símbolo + nome (fonte do sistema; o nome não é convertido em curvas). */
function logoHorizontalSvg(colors) {
  const c = normalizeColors(colors);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 330 96" role="img" aria-label="Ziza">
  <g transform="translate(0 16) scale(1.25)">${zMarkColor(c.from, c.to)}</g>
  <text x="104" y="70" font-family="Outfit, DejaVu Sans, Arial, sans-serif" font-weight="700" font-size="64" fill="${c.from}">Ziza</text>
</svg>
`;
}

/** Reduz o corpo do texto até caber na largura (estimativa por caractere). */
function fitSize(text, base, maxW, factor) {
  const len = Math.max(1, String(text || "").length);
  return Math.max(24, Math.min(base, Math.floor(maxW / (len * factor))));
}

/** Imagem de prévia de links (WhatsApp, redes): 1200×630. */
function ogSvg(colors, imageDataUri, text) {
  const c = normalizeColors(colors);
  const t = shareText(text, "pt");
  const font = "DejaVu Sans, Liberation Sans, Arial, sans-serif";
  const mark = imageDataUri
    ? `<image x="120" y="105" width="420" height="420" href="${imageDataUri}" preserveAspectRatio="xMidYMid meet"/>`
    : `<g transform="translate(120 63) scale(9)">${zMark(c.accent)}</g>`;
  const brandSize = fitSize(t.brand, 150, 480, 0.66);
  const tagSize = Math.min(fitSize(t.tagline1, 42, 500, 0.56), fitSize(t.tagline2, 42, 500, 0.56));
  const domainSize = fitSize(t.domain, 34, 500, 0.62);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${c.from}"/>
      <stop offset="1" stop-color="${c.to}"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.85" cy="0.1" r="0.6">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.2"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#glow)"/>
  ${mark}
  <text x="680" y="300" font-family="${font}" font-weight="700" font-size="${brandSize}" fill="#ffffff">${esc(t.brand)}</text>
  <text x="684" y="372" font-family="${font}" font-size="${tagSize}" fill="#eef2f7">${esc(t.tagline1)}</text>
  <text x="684" y="426" font-family="${font}" font-size="${tagSize}" fill="#eef2f7">${esc(t.tagline2)}</text>
  <text x="684" y="520" font-family="${font}" font-weight="700" font-size="${domainSize}" fill="${c.accent}">${esc(t.domain)}</text>
</svg>
`;
}

/** SVG que só embute uma imagem PNG (para imagens enviadas). */
function wrapPngSvg(dataUri, { rounded = true } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 64 64">
  ${rounded ? `<defs><clipPath id="r"><rect width="64" height="64" rx="15"/></clipPath></defs>` : ""}
  <image width="64" height="64" href="${dataUri}" xlink:href="${dataUri}" preserveAspectRatio="xMidYMid slice"${rounded ? ` clip-path="url(#r)"` : ""}/>
</svg>
`;
}

/* ---------- Rasterização (rsvg-convert, pacote librsvg2-bin) ---------- */
function rsvgBin() { return process.env.RSVG_CONVERT_BIN || "rsvg-convert"; }
function hasRsvg() {
  try {
    const r = spawnSync(rsvgBin(), ["--version"], { timeout: 5000 });
    return !r.error && r.status === 0;
  } catch { return false; }
}
function rasterize(svg, w, h) {
  try {
    const r = spawnSync(rsvgBin(), ["-f", "png", "-w", String(w), "-h", String(h)], { input: Buffer.from(svg, "utf8"), maxBuffer: 80 * 1024 * 1024, timeout: 60000 });
    if (r.error || r.status !== 0 || !r.stdout || r.stdout.length < 8) return null;
    return r.stdout;
  } catch { return null; }
}

function isPng(buf) { return buf && buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47; }
function pngSize(buf) { return isPng(buf) ? { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) } : null; }
function isSvgText(buf) {
  const head = buf.slice(0, 2048).toString("utf8").replace(/^﻿/, "").trimStart();
  return /^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(head);
}

function readMeta(dataDir) {
  try { return JSON.parse(fs.readFileSync(path.join(brandDir(dataDir), "meta.json"), "utf8")); } catch { return null; }
}

/** Caminho do arquivo personalizado (ou null para usar o padrão de app/icons). */
function resolveBrandFile(dataDir, name) {
  if (!BRAND_FILES.includes(name)) return null;
  const p = path.join(brandDir(dataDir), name);
  try { return fs.statSync(p).isFile() ? p : null; } catch { return null; }
}

function writeAtomic(file, data) {
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}

/** Cores e imagem de origem usadas nas imagens de prévia. */
function shareSource(dataDir) {
  const meta = readMeta(dataDir);
  const colors = normalizeColors(meta?.colors || {});
  if (meta?.mode === "upload") {
    try {
      const svg = fs.readFileSync(path.join(brandDir(dataDir), "icon.svg"), "utf8");
      const m = svg.match(/href="(data:image\/png;base64,[^"]+)"/);
      if (m) return { colors, uri: m[1] };
    } catch {}
  }
  return { colors, uri: undefined };
}

/** Regenera as imagens de prévia (pt-BR e en-US) com os textos e o ícone atuais. */
function refreshShareImages(dataDir) {
  if (!hasRsvg()) return { ok: false, reason: "no-rsvg", written: [] };
  const share = readShare(dataDir);
  const { colors, uri } = shareSource(dataDir);
  const dir = brandDir(dataDir);
  fs.mkdirSync(dir, { recursive: true });
  const written = [];
  for (const [name, t] of Object.entries(PNG_TARGETS)) {
    if (t.kind !== "og") continue;
    const png = rasterize(ogSvg(colors, uri, share[t.lang]), t.w, t.h);
    if (png) { writeAtomic(path.join(dir, name), png); written.push(name); }
  }
  return { ok: written.length > 0, reason: written.length ? "" : "render-failed", written };
}

/**
 * Salva os textos da prévia (pt e en) e regenera as imagens de link.
 * input: { pt: {...}, en: {...} } · opções: { by, enAuto }
 */
function saveShare(dataDir, input = {}, { by = "", enAuto = false } = {}) {
  const share = {
    pt: shareText(input.pt, "pt"),
    en: shareText(input.en, "en"),
    enAuto: !!enAuto,
    updatedAt: new Date().toISOString(),
    by: String(by || "").slice(0, 160)
  };
  const dir = brandDir(dataDir);
  fs.mkdirSync(dir, { recursive: true });
  writeAtomic(path.join(dir, SHARE_FILE), JSON.stringify(share, null, 2));
  const img = refreshShareImages(dataDir);
  return { ok: true, share: readShare(dataDir), rendered: img.ok, rsvg: hasRsvg() };
}

/**
 * Injeta na página inicial os textos e a imagem de prévia do idioma pedido.
 * Usa função como substituto para que "$" nos textos não seja interpretado.
 */
function localizeShareHtml(html, { lang = "pt", dataDir, verification = "" } = {}) {
  const L = lang === "en" ? "en" : "pt";
  const share = readShare(dataDir);
  const s = share[L];
  const ver = share.updatedAt ? Math.floor(Date.parse(share.updatedAt) / 1000) : 208;
  const hasEnImage = fs.existsSync(path.join(brandDir(dataDir), "og-image-en.png"));
  const img = `${SITE_ORIGIN}/icons/${L === "en" && hasEnImage ? "og-image-en.png" : "og-image.png"}?v=${ver}`;
  const locale = L === "en" ? "en_US" : "pt_BR";
  let out = String(html);
  const rep = (re, tag) => { out = out.replace(re, () => tag); };
  rep(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(s.description)}">`);
  rep(/<meta property="og:type" content="website">/, `<meta property="og:type" content="website">\n<meta property="og:locale" content="${locale}">`);
  rep(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(s.title)}">`);
  rep(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(s.description)}">`);
  rep(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${esc(img)}">`);
  rep(/<meta property="og:image:alt" content="[^"]*">/, `<meta property="og:image:alt" content="${esc(s.title)}">`);
  rep(/<meta name="twitter:card" content="summary_large_image">/,
    `<meta name="twitter:card" content="summary_large_image">\n<meta name="twitter:title" content="${esc(s.title)}">\n<meta name="twitter:description" content="${esc(s.description)}">\n<meta name="twitter:image" content="${esc(img)}">`);
  if (verification) rep(/<meta charset="UTF-8">/i, `<meta charset="UTF-8">\n<meta name="google-site-verification" content="${esc(verification)}">`);
  return out;
}

/**
 * Gera e grava todos os arquivos.
 * spec: { mode: "preset"|"colors"|"upload", preset, from, to, accent, dataBase64, fileName }
 * Devolve { ok, meta } ou { ok:false, error, status }.
 */
function applyBrand(dataDir, spec = {}, { by = "" } = {}) {
  const mode = ["preset", "colors", "upload"].includes(spec.mode) ? spec.mode : "preset";
  const rsvg = hasRsvg();
  const colors = normalizeColors(mode === "preset" ? { preset: spec.preset } : spec);
  const sh = readShare(dataDir);
  const out = new Map();

  if (mode === "upload") {
    let buf;
    try { buf = Buffer.from(String(spec.dataBase64 || "").replace(/^data:[^,]*,/, ""), "base64"); } catch { buf = null; }
    if (!buf || !buf.length) return { ok: false, status: 400, error: "Envie um arquivo PNG ou SVG." };
    if (buf.length > MAX_UPLOAD_BYTES) return { ok: false, status: 413, error: "Arquivo muito grande (máximo 2 MB)." };
    let png = null;
    if (isPng(buf)) {
      const sz = pngSize(buf);
      if (!sz || sz.w < 192 || sz.h < 192) return { ok: false, status: 400, error: "Use uma imagem PNG de pelo menos 512×512 pixels (mínimo 192×192)." };
      png = buf;
    } else if (isSvgText(buf)) {
      if (!rsvg) return { ok: false, status: 422, error: "Este servidor não converte SVG (falta o rsvg-convert). Envie um PNG de 512×512." };
      // v218 (M-07): sem DOCTYPE/ENTITY (XXE), scripts nem referências externas antes do rsvg-convert
      png = rasterize(sanitizeSvgMarkup(buf.toString("utf8")), 512, 512);
      if (!png) return { ok: false, status: 400, error: "Não foi possível ler este SVG." };
    } else {
      return { ok: false, status: 400, error: "Formato não suportado. Envie PNG ou SVG." };
    }
    const uri = `data:image/png;base64,${png.toString("base64")}`;
    out.set("icon.svg", wrapPngSvg(uri, { rounded: false }));
    if (rsvg) {
      for (const [name, t] of Object.entries(PNG_TARGETS)) {
        const svg = t.kind === "og" ? ogSvg(colors, uri, sh[t.lang]) : wrapPngSvg(uri, { rounded: false });
        const r = rasterize(svg, t.w, t.h);
        if (r) out.set(name, r);
      }
    } else {
      // Sem conversor: o próprio PNG enviado vale para os ícones quadrados.
      for (const [name, t] of Object.entries(PNG_TARGETS)) if (t.kind !== "og") out.set(name, png);
    }
  } else {
    out.set("icon.svg", iconSvg(colors));
    if (rsvg) {
      for (const [name, t] of Object.entries(PNG_TARGETS)) {
        const svg = t.kind === "og" ? ogSvg(colors, undefined, sh[t.lang]) : t.kind === "maskable" ? maskableSvg(colors) : t.kind === "apple" ? appleSvg(colors) : iconSvg(colors);
        const r = rasterize(svg, t.w, t.h);
        if (r) out.set(name, r);
      }
    }
  }

  const dir = brandDir(dataDir);
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, data] of out) writeAtomic(path.join(dir, name), data);
  const meta = {
    mode,
    preset: mode === "preset" ? (PRESETS.find(p => p.id === spec.preset) ? spec.preset : DEFAULT_PRESET) : "",
    colors: mode === "upload" ? null : colors,
    fileName: mode === "upload" ? String(spec.fileName || "").slice(0, 120) : "",
    files: [...out.keys()],
    pngGenerated: [...out.keys()].some(n => n.endsWith(".png")),
    rsvg,
    updatedAt: new Date().toISOString(),
    by: String(by || "").slice(0, 160)
  };
  writeAtomic(path.join(dir, "meta.json"), JSON.stringify(meta, null, 2));
  return { ok: true, meta };
}

/**
 * Volta ao ícone padrão do app (apaga os arquivos personalizados).
 * Os textos da prévia são mantidos; as imagens de link são refeitas com o ícone padrão.
 */
function resetBrand(dataDir) {
  const dir = brandDir(dataDir);
  const share = readShareRaw(dataDir);
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  if (share) {
    fs.mkdirSync(dir, { recursive: true });
    writeAtomic(path.join(dir, SHARE_FILE), JSON.stringify(share, null, 2));
    refreshShareImages(dataDir);
  }
  return { ok: true, shareKept: !!share };
}

module.exports = {
  PRESETS, DEFAULT_PRESET, PNG_TARGETS, BRAND_FILES, MAX_UPLOAD_BYTES, SHARE_DEFAULTS, SHARE_LIMITS, SITE_ORIGIN,
  normalizeColors, iconSvg, maskableSvg, appleSvg, ogSvg, wrapPngSvg, symbolSvg, logoHorizontalSvg,
  hasRsvg, rasterize, isPng, pngSize, isSvgText,
  readMeta, resolveBrandFile, applyBrand, resetBrand,
  shareText, readShare, saveShare, refreshShareImages, localizeShareHtml, shareSource, brandDir
};
