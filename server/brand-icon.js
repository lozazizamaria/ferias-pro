"use strict";
/* ============================================================================
   Ziza — Ícone da marca personalizável (Super Admin) — v149
   Gera, a partir de um modelo de cores ou de uma imagem enviada, todos os
   arquivos que o app usa: favicon (icon.svg), ícones do PWA (192/512 e
   maskable), ícone do iPhone (apple-touch-icon) e a imagem de prévia de
   links (og-image 1200×630). Os arquivos ficam em DATA_DIR/brand e o
   servidor os entrega no lugar dos arquivos de app/icons.

   Segurança: SVG enviado nunca é servido como veio. Ele é rasterizado com
   rsvg-convert e o resultado é embutido como PNG num SVG gerado aqui, então
   scripts ou links externos de um SVG enviado não chegam ao navegador.
   ============================================================================ */
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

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
  "og-image.png": { w: 1200, h: 630, kind: "og" }
};
const BRAND_FILES = ["icon.svg", ...Object.keys(PNG_TARGETS)];
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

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

/* ---------- Desenho do símbolo Z (o mesmo do app) ---------- */
function zMark(accent) {
  return `<path d="M17.5 20.5H41.5L19 43.5H35.5" fill="none" stroke="#ffffff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="43.5" cy="43.5" r="3.6" fill="${accent}"/>`;
}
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

/** Imagem de prévia de links (WhatsApp, redes): 1200×630. */
function ogSvg(colors, imageDataUri) {
  const c = normalizeColors(colors);
  const font = "DejaVu Sans, Liberation Sans, Arial, sans-serif";
  const mark = imageDataUri
    ? `<image x="120" y="105" width="420" height="420" href="${imageDataUri}" preserveAspectRatio="xMidYMid meet"/>`
    : `<g transform="translate(120 63) scale(9)">${zMark(c.accent)}</g>`;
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
  <text x="680" y="300" font-family="${font}" font-weight="700" font-size="150" fill="#ffffff">Ziza</text>
  <text x="684" y="372" font-family="${font}" font-size="42" fill="#eef2f7">Planejamento pessoal</text>
  <text x="684" y="426" font-family="${font}" font-size="42" fill="#eef2f7">e profissional</text>
  <text x="684" y="520" font-family="${font}" font-weight="700" font-size="34" fill="${c.accent}">zizaplan.com</text>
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
    const r = spawnSync(rsvgBin(), ["-f", "png", "-w", String(w), "-h", String(h)], { input: Buffer.from(svg, "utf8"), maxBuffer: 40 * 1024 * 1024, timeout: 30000 });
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
  const meta = readMeta(dataDir);
  if (!meta || !Array.isArray(meta.files) || !meta.files.includes(name)) return null;
  const p = path.join(brandDir(dataDir), name);
  try { return fs.statSync(p).isFile() ? p : null; } catch { return null; }
}

function writeAtomic(file, data) {
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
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
      png = rasterize(buf.toString("utf8"), 512, 512);
      if (!png) return { ok: false, status: 400, error: "Não foi possível ler este SVG." };
    } else {
      return { ok: false, status: 400, error: "Formato não suportado. Envie PNG ou SVG." };
    }
    const uri = `data:image/png;base64,${png.toString("base64")}`;
    out.set("icon.svg", wrapPngSvg(uri, { rounded: false }));
    if (rsvg) {
      for (const [name, t] of Object.entries(PNG_TARGETS)) {
        const svg = t.kind === "og" ? ogSvg(colors, uri) : wrapPngSvg(uri, { rounded: false });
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
        const svg = t.kind === "og" ? ogSvg(colors) : t.kind === "maskable" ? maskableSvg(colors) : t.kind === "apple" ? appleSvg(colors) : iconSvg(colors);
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

/** Volta ao ícone padrão do app (apaga os arquivos personalizados). */
function resetBrand(dataDir) {
  const dir = brandDir(dataDir);
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  return { ok: true };
}

module.exports = {
  PRESETS, DEFAULT_PRESET, PNG_TARGETS, BRAND_FILES, MAX_UPLOAD_BYTES,
  normalizeColors, iconSvg, maskableSvg, appleSvg, ogSvg, wrapPngSvg,
  hasRsvg, rasterize, isPng, pngSize, isSvgText,
  readMeta, resolveBrandFile, applyBrand, resetBrand
};
