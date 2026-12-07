"use strict";

/* ==========================================================================
   My Plan — Estúdio de Relatórios: Gerador Word (.docx) OpenXML Institucional
   --------------------------------------------------------------------------
   Zero dependências npm: ZIP real (DEFLATE via node:zlib) + OpenXML escrito à
   mão, 100% editável no Microsoft Word / LibreOffice.

   Fidelidade de forma a parecer institucional de Estado-Maior:
     · A4 210×297 mm; margens 30 (sup) / 30 (esq) / 20 (dir) / 20 (inf) mm,
       cabeçalho 15 mm, rodapé 10 mm;
     · Times New Roman 12 pt preto justificado, espaçamento antes 12 pt
       (240 twips), entrelinha 1.15, recuo de 1ª linha 2,5 cm;
     · abertura com brasão, órgão superior (MAIÚSCULAS NEGRITO) e setor
       (MAIÚSCULAS SUBLINHADO), linha de identificação com right tab em 16 cm;
     · differentFirstPage: 1ª página sem número, páginas 2+ com PAGE/NUMPAGES;
     · numeração progressiva real em word/numbering.xml (1 / 5.1 / 5.1.1) e
       alíneas a) b) c) com recuo 3,1 cm e hanging 0,63 cm;
     · bloco de siglas com dot leader até a margem direita;
     · tabelas nativas <w:tbl> com <w:tblHeader/> e <w:cantSplit/>;
     · figuras PNG a 16 cm de largura útil com legenda `Figura N – ...` e
       keepNext; tabelas com `Tabela N – ...` acima e keepNext.

   NENHUM conteúdo textual de documento de terceiros é embutido aqui: todo
   texto vem do `spec` recebido na requisição.
   ========================================================================== */

const zlib = require("node:zlib");

/* ---------- Unidades OpenXML ---------- */
const TWIPS_PER_CM = 567;            // 1 cm = 566,93 twips
const EMU_PER_CM = 360000;           // 1 cm = 360.000 EMU
const PAGE_W_TW = 11906;             // 210 mm
const PAGE_H_TW = 16838;             // 297 mm
const MARGIN_TOP_TW = 1701;          // 30 mm
const MARGIN_LEFT_TW = 1701;         // 30 mm
const MARGIN_RIGHT_TW = 1134;        // 20 mm
const MARGIN_BOTTOM_TW = 1134;       // 20 mm
const HEADER_TW = 851;               // 15 mm
const FOOTER_TW = 567;               // 10 mm
const CONTENT_W_TW = PAGE_W_TW - MARGIN_LEFT_TW - MARGIN_RIGHT_TW; // 9071 tw ≈ 16 cm
const RIGHT_TAB_TW = CONTENT_W_TW;   // right tab em ~16 cm (margem direita)
const FIRST_LINE_TW = Math.round(2.5 * TWIPS_PER_CM);  // 2,5 cm
const ALINEA_LEFT_TW = Math.round(3.1 * TWIPS_PER_CM); // 3,1 cm
const ALINEA_HANG_TW = Math.round(0.63 * TWIPS_PER_CM);// 0,63 cm
const FIG_WIDTH_CM = 16;
const BODY_FONT = "Times New Roman";
const SPACING_BEFORE = 240;          // 12 pt
const LINE_115 = 276;                // 1.15 × 240

const NUMID_HEADINGS = 1;
const NUMID_ALINEAS = 2;

/* ========================================================================== */
/* 1. UTILITÁRIOS                                                             */
/* ========================================================================== */

function xmlEsc(str) {
  return String(str === null || str === undefined ? "" : str)
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F￾￿]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function hex6(color, fallback = "000000") {
  const s = String(color || "").trim();
  let m = s.match(/^#?([0-9a-fA-F]{6})$/);
  if (m) return m[1].toUpperCase();
  m = s.match(/^#?([0-9a-fA-F]{3})$/);
  if (m) return m[1].split("").map(c => c + c).join("").toUpperCase();
  return fallback;
}

function clampInt(v, min, max, fallback) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function txt(v, max = 4000) {
  return String(v === null || v === undefined ? "" : v).trim().slice(0, max);
}

/* ---------- Leitor de PNG/JPEG em data URL (dimensões reais) ---------- */
function parseImage(dataUrl) {
  const m = String(dataUrl || "").match(/^data:image\/(png|jpe?g);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!m) return null;
  const ext = m[1].toLowerCase() === "png" ? "png" : "jpg";
  const buf = Buffer.from(m[2].replace(/\s+/g, ""), "base64");
  if (!buf.length || buf.length > 12 * 1024 * 1024) return null;
  const dim = ext === "png" ? pngSize(buf) : jpgSize(buf);
  if (!dim) return null;
  return { ext, mime: ext === "png" ? "image/png" : "image/jpeg", buf, ...dim };
}

function pngSize(buf) {
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function jpgSize(buf) {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) { i += 1; continue; }
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  return null;
}

/* ---------- ZIP real com DEFLATE (node:zlib) ---------- */
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Monta um ZIP válido. Entradas de texto são comprimidas com DEFLATE
 * (`zlib.deflateRawSync`, método 8); imagens já comprimidas ficam STORED (0).
 */
function buildZip(entries) {
  const local = [];
  const central = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(String(entry.name), "utf8");
    const raw = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(String(entry.data), "utf8");
    const crc = crc32(raw);
    const deflate = entry.store !== true && raw.length > 64;
    const data = deflate ? zlib.deflateRawSync(raw, { level: 9 }) : raw;
    const method = deflate ? 8 : 0;

    const lf = Buffer.alloc(30 + nameBuf.length);
    lf.writeUInt32LE(0x04034b50, 0);
    lf.writeUInt16LE(20, 4);
    lf.writeUInt16LE(0x0800, 6);
    lf.writeUInt16LE(method, 8);
    lf.writeUInt16LE(0, 10);
    lf.writeUInt16LE(0x5421, 12);
    lf.writeUInt32LE(crc, 14);
    lf.writeUInt32LE(data.length, 18);
    lf.writeUInt32LE(raw.length, 22);
    lf.writeUInt16LE(nameBuf.length, 26);
    lf.writeUInt16LE(0, 28);
    nameBuf.copy(lf, 30);

    const cd = Buffer.alloc(46 + nameBuf.length);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(method, 10);
    cd.writeUInt16LE(0, 12);
    cd.writeUInt16LE(0x5421, 14);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(data.length, 20);
    cd.writeUInt32LE(raw.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt16LE(0, 30);
    cd.writeUInt16LE(0, 32);
    cd.writeUInt16LE(0, 34);
    cd.writeUInt16LE(0, 36);
    cd.writeUInt32LE(0, 38);
    cd.writeUInt32LE(offset, 42);
    nameBuf.copy(cd, 46);

    local.push(lf, data);
    central.push(cd);
    offset += lf.length + data.length;
  }

  const cdBuf = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...local, cdBuf, eocd]);
}

/* ========================================================================== */
/* 2. PRIMITIVAS DE PARÁGRAFO E RUN                                           */
/* ========================================================================== */

function runProps(o = {}) {
  const parts = [`<w:rFonts w:ascii="${xmlEsc(o.font || BODY_FONT)}" w:hAnsi="${xmlEsc(o.font || BODY_FONT)}" w:cs="${xmlEsc(o.font || BODY_FONT)}"/>`];
  if (o.bold) parts.push("<w:b/><w:bCs/>");
  if (o.italic) parts.push("<w:i/><w:iCs/>");
  if (o.underline) parts.push('<w:u w:val="single"/>');
  if (o.caps) parts.push("<w:caps/>");
  parts.push(`<w:color w:val="${hex6(o.color, "000000")}"/>`);
  parts.push(`<w:sz w:val="${clampInt((o.sizePt || 12) * 2, 8, 144, 24)}"/>`);
  parts.push(`<w:szCs w:val="${clampInt((o.sizePt || 12) * 2, 8, 144, 24)}"/>`);
  return `<w:rPr>${parts.join("")}</w:rPr>`;
}

function run(text, o = {}) {
  const content = String(text === null || text === undefined ? "" : text);
  if (!content) return "";
  return `<w:r>${runProps(o)}<w:t xml:space="preserve">${xmlEsc(content)}</w:t></w:r>`;
}

function runTab(o = {}) {
  return `<w:r>${runProps(o)}<w:tab/></w:r>`;
}

function runBreak(o = {}) {
  return `<w:r>${runProps(o)}<w:br/></w:r>`;
}

/** Campo nativo do Word (PAGE / NUMPAGES) — recalculado pelo próprio Word. */
function runField(instr, o = {}) {
  return `<w:r>${runProps(o)}<w:fldChar w:fldCharType="begin"/></w:r>`
    + `<w:r>${runProps(o)}<w:instrText xml:space="preserve"> ${xmlEsc(instr)} </w:instrText></w:r>`
    + `<w:r>${runProps(o)}<w:fldChar w:fldCharType="separate"/></w:r>`
    + `<w:r>${runProps(o)}<w:t>1</w:t></w:r>`
    + `<w:r>${runProps(o)}<w:fldChar w:fldCharType="end"/></w:r>`;
}

function paraProps(o = {}) {
  const p = [];
  if (o.numId) p.push(`<w:numPr><w:ilvl w:val="${clampInt(o.ilvl, 0, 8, 0)}"/><w:numId w:val="${o.numId}"/></w:numPr>`);
  if (o.keepNext) p.push("<w:keepNext/>");
  if (o.keepLines) p.push("<w:keepLines/>");
  if (o.pageBreakBefore) p.push("<w:pageBreakBefore/>");
  if (o.borderBottom) {
    p.push(`<w:pBdr><w:bottom w:val="single" w:sz="8" w:space="1" w:color="${hex6(o.borderBottom, "000000")}"/></w:pBdr>`);
  }
  if (o.shading) p.push(`<w:shd w:val="clear" w:color="auto" w:fill="${hex6(o.shading, "FFFFFF")}"/>`);

  const tabs = [];
  if (o.rightTab) tabs.push(`<w:tab w:val="right" w:pos="${clampInt(o.rightTab, 100, 20000, RIGHT_TAB_TW)}"/>`);
  if (o.dotLeaderTab) tabs.push(`<w:tab w:val="right" w:leader="dot" w:pos="${clampInt(o.dotLeaderTab, 100, 20000, RIGHT_TAB_TW)}"/>`);
  if (o.leftTab) tabs.push(`<w:tab w:val="left" w:pos="${clampInt(o.leftTab, 100, 20000, 1000)}"/>`);
  if (tabs.length) p.push(`<w:tabs>${tabs.join("")}</w:tabs>`);

  const before = o.spacingBefore === undefined ? SPACING_BEFORE : clampInt(o.spacingBefore, 0, 4000, SPACING_BEFORE);
  const after = clampInt(o.spacingAfter, 0, 4000, 0);
  const line = o.line === undefined ? LINE_115 : clampInt(o.line, 100, 2000, LINE_115);
  p.push(`<w:spacing w:before="${before}" w:after="${after}" w:line="${line}" w:lineRule="auto"/>`);

  const indLeft = clampInt(o.indentLeft, 0, 20000, 0);
  const indFirst = clampInt(o.firstLine, 0, 20000, 0);
  const indHang = clampInt(o.hanging, 0, 20000, 0);
  if (indLeft || indFirst || indHang) {
    const attrs = [`w:left="${indLeft}"`];
    if (indHang) attrs.push(`w:hanging="${indHang}"`);
    else if (indFirst) attrs.push(`w:firstLine="${indFirst}"`);
    p.push(`<w:ind ${attrs.join(" ")}/>`);
  }

  p.push(`<w:jc w:val="${o.align || "both"}"/>`);
  p.push(`<w:rPr><w:rFonts w:ascii="${xmlEsc(o.font || BODY_FONT)}" w:hAnsi="${xmlEsc(o.font || BODY_FONT)}"/>${o.bold ? "<w:b/>" : ""}<w:sz w:val="${clampInt((o.sizePt || 12) * 2, 8, 144, 24)}"/></w:rPr>`);
  return `<w:pPr>${p.join("")}</w:pPr>`;
}

function para(runsXml, o = {}) {
  return `<w:p>${paraProps(o)}${runsXml || ""}</w:p>`;
}

function textPara(text, o = {}) {
  return para(run(text, o), o);
}

function emptyPara(spacingBefore = 0) {
  return para("", { spacingBefore, align: "left" });
}

/* ========================================================================== */
/* 3. TABELAS NATIVAS (<w:tbl>)                                               */
/* ========================================================================== */

const TABLE_BORDER = "CBD5E1";
const TABLE_HEAD_FILL = "E8EEF5";
const TABLE_ZEBRA_FILL = "FAFAFA";

function tableCell(text, o = {}) {
  const widthAttr = o.widthPct ? `<w:tcW w:w="${Math.round(o.widthPct * 50)}" w:type="pct"/>` : '<w:tcW w:w="0" w:type="auto"/>';
  const shade = o.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${hex6(o.fill, "FFFFFF")}"/>` : "";
  const span = o.colSpan && o.colSpan > 1 ? `<w:gridSpan w:val="${clampInt(o.colSpan, 2, 30, 2)}"/>` : "";
  const body = Array.isArray(text)
    ? text.map(line => para(run(line, { bold: o.bold, sizePt: o.sizePt || 10.5 }), {
      align: o.align || "left", spacingBefore: 40, spacingAfter: 40, line: 240
    })).join("")
    : para(run(text, { bold: o.bold, sizePt: o.sizePt || 10.5 }), {
      align: o.align || "left", spacingBefore: 40, spacingAfter: 40, line: 240
    });
  return `<w:tc><w:tcPr>${widthAttr}${span}${shade}<w:vAlign w:val="center"/></w:tcPr>${body}</w:tc>`;
}

/**
 * Tabela nativa 100% editável célula a célula.
 * - cabeçalho com fill #E8EEF5, negrito e <w:tblHeader/> (repete na quebra);
 * - zebra sutil #FAFAFA; bordas finas #CBD5E1; <w:cantSplit/> em cada linha.
 */
function buildTable(spec) {
  const header = Array.isArray(spec.header) ? spec.header.map(h => txt(h, 200)) : [];
  const rows = Array.isArray(spec.rows) ? spec.rows : [];
  const colCount = Math.max(header.length, ...rows.map(r => (Array.isArray(r) ? r.length : 0)), 1);
  const aligns = Array.isArray(spec.aligns) ? spec.aligns : [];
  const widths = Array.isArray(spec.widths) && spec.widths.length === colCount ? spec.widths : null;
  const sizePt = Number(spec.sizePt) || 10.5;

  const grid = `<w:tblGrid>${Array.from({ length: colCount }, (_, i) => {
    const w = widths ? Math.round((widths[i] / 100) * CONTENT_W_TW) : Math.round(CONTENT_W_TW / colCount);
    return `<w:gridCol w:w="${w}"/>`;
  }).join("")}</w:tblGrid>`;

  const borders = ["top", "left", "bottom", "right", "insideH", "insideV"]
    .map(side => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="${TABLE_BORDER}"/>`)
    .join("");

  const tblPr = `<w:tblPr>`
    + `<w:tblW w:w="5000" w:type="pct"/>`
    + `<w:jc w:val="center"/>`
    + `<w:tblBorders>${borders}</w:tblBorders>`
    + `<w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar>`
    + `<w:tblLayout w:type="fixed"/>`
    + `</w:tblPr>`;

  let xml = `<w:tbl>${tblPr}${grid}`;

  if (header.length) {
    xml += `<w:tr><w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>`
      + header.map((h, i) => tableCell(h, {
        bold: true, fill: TABLE_HEAD_FILL, align: "center", sizePt,
        widthPct: widths ? widths[i] : 100 / colCount
      })).join("")
      + `</w:tr>`;
  }

  rows.forEach((r, ri) => {
    const cells = Array.isArray(r) ? r : [r];
    const fill = ri % 2 === 1 ? TABLE_ZEBRA_FILL : "";
    xml += `<w:tr><w:trPr><w:cantSplit/></w:trPr>`
      + Array.from({ length: colCount }, (_, ci) => tableCell(txt(cells[ci], 1200), {
        fill, align: aligns[ci] || (ci === 0 ? "left" : "right"), sizePt,
        widthPct: widths ? widths[ci] : 100 / colCount
      })).join("")
      + `</w:tr>`;
  });

  return `${xml}</w:tbl>`;
}

/* ========================================================================== */
/* 4. CONSTRUTOR PRINCIPAL                                                    */
/* ========================================================================== */

const MONTHS_PT = ["janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function formatBrDate(value) {
  const raw = String(value || "").trim();
  /* "AAAA-MM-DD" é lido como data LOCAL, para o fuso não puxar o dia para trás. */
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const d = iso ? new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])) : (raw ? new Date(raw) : new Date());
  const dd = Number.isNaN(d.getTime()) ? new Date() : d;
  return `${String(dd.getDate()).padStart(2, "0")} de ${MONTHS_PT[dd.getMonth()]} de ${dd.getFullYear()}`;
}

/**
 * Gera o .docx a partir do `spec` do Estúdio de Relatórios.
 *
 * spec = {
 *   title, fileName,
 *   meta: { orgTop, orgUnit, docType, docNumber, place, date,
 *           classification: {mode:"ostensivo"|"restrito"|"custom", line1, line2, color},
 *           logoDataUrl, signature: { label, name, rank, role, imageDataUrl } },
 *   blocks: [
 *     {kind:"heading", level:1|2|3, text}
 *     {kind:"paragraph", text}
 *     {kind:"alineas", items:[...]}
 *     {kind:"acronyms", items:[{term, meaning}]}
 *     {kind:"table", caption, header, rows, aligns, widths, source}
 *     {kind:"figure", caption, dataUrl, source}
 *     {kind:"pageBreak"}
 *   ]
 * }
 */
function buildReportDocx(specRaw) {
  const spec = specRaw && typeof specRaw === "object" ? specRaw : {};
  const meta = spec.meta && typeof spec.meta === "object" ? spec.meta : {};
  const blocks = Array.isArray(spec.blocks) ? spec.blocks : [];
  const docTitle = txt(spec.title, 300) || "Relatório";

  /* ---- Mídia e relacionamentos ---- */
  const media = [];
  const rels = [];
  let relSeq = 10;
  let imgSeq = 0;
  const nextRelId = () => `rId${relSeq++}`;

  function addImageRel(dataUrl) {
    const img = parseImage(dataUrl);
    if (!img) return null;
    imgSeq += 1;
    const id = nextRelId();
    const target = `media/image${imgSeq}.${img.ext}`;
    media.push({ name: `word/${target}`, data: img.buf, ext: img.ext });
    rels.push({ id, type: "image", target });
    return { ...img, relId: id };
  }

  let drawingSeq = 0;
  function inlineImage(img, widthCm) {
    drawingSeq += 1;
    const ratio = img.height / Math.max(1, img.width);
    const cx = Math.round(Math.min(widthCm, FIG_WIDTH_CM) * EMU_PER_CM);
    const cy = Math.round(cx * ratio);
    const id = drawingSeq;
    return `<w:r><w:rPr><w:noProof/></w:rPr><w:drawing>`
      + `<wp:inline distT="0" distB="0" distL="0" distR="0">`
      + `<wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/>`
      + `<wp:docPr id="${id}" name="Imagem ${id}"/>`
      + `<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr>`
      + `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">`
      + `<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">`
      + `<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">`
      + `<pic:nvPicPr><pic:cNvPr id="${id}" name="Imagem ${id}"/><pic:cNvPicPr/></pic:nvPicPr>`
      + `<pic:blipFill><a:blip r:embed="${img.relId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>`
      + `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>`
      + `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>`
      + `</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  }

  /* ---- Faixa de sigilo ---- */
  const clsRaw = meta.classification && typeof meta.classification === "object" ? meta.classification : {};
  const clsMode = ["ostensivo", "restrito", "custom"].includes(String(clsRaw.mode)) ? String(clsRaw.mode) : "ostensivo";
  let bandLine1 = "";
  let bandLine2 = "";
  let bandColor = "FF0000";
  if (clsMode === "restrito") {
    bandLine1 = "ACESSO RESTRITO";
    bandLine2 = "Decreto nº 7.845/2012";
  } else if (clsMode === "custom") {
    bandLine1 = txt(clsRaw.line1, 120);
    bandLine2 = txt(clsRaw.line2, 160);
    bandColor = hex6(clsRaw.color, "FF0000");
  }
  const hasBand = Boolean(bandLine1 || bandLine2);

  function bandXml() {
    if (!hasBand) return "";
    return (bandLine1 ? para(run(bandLine1, { bold: true, sizePt: 12, color: bandColor, caps: true }), { align: "center", spacingBefore: 0, line: 240 }) : "")
      + (bandLine2 ? para(run(bandLine2, { bold: true, sizePt: 10, color: bandColor }), { align: "center", spacingBefore: 0, line: 240 }) : "");
  }

  /* ---- Cabeçalhos e rodapés (differentFirstPage) ---- */
  const docNumber = txt(meta.docNumber, 120);

  const header1Body = bandXml() || emptyPara(0);
  const header2Body = bandXml()
    + para(run(docNumber || docTitle, { sizePt: 10 }), { align: "left", spacingBefore: 0, line: 240 });

  const footer1Body = bandXml() || emptyPara(0);
  const footer2Body = para(
    runField("PAGE", { sizePt: 10 }) + run("/", { sizePt: 10 }) + runField("NUMPAGES", { sizePt: 10 }),
    { align: "right", spacingBefore: 0, line: 240, rightTab: RIGHT_TAB_TW }
  ) + bandXml();

  /* ---- Corpo: abertura institucional da 1ª página ---- */
  const bodyParts = [];
  const logo = meta.logoDataUrl ? addImageRel(meta.logoDataUrl) : null;
  if (logo) {
    const hCm = clampInt(meta.logoHeightCm || 3, 2, 5, 3);
    const wCm = Math.max(1, (logo.width / Math.max(1, logo.height)) * hCm);
    bodyParts.push(para(inlineImage(logo, Math.min(wCm, 6)), { align: "center", spacingBefore: 0, line: 240 }));
  }

  const orgTop = txt(meta.orgTop, 200);
  if (orgTop) {
    bodyParts.push(para(run(orgTop.toUpperCase(), { bold: true, sizePt: 12 }), { align: "center", spacingBefore: logo ? 120 : 0, line: 240 }));
  }
  const orgUnit = txt(meta.orgUnit, 200);
  if (orgUnit) {
    bodyParts.push(para(run(orgUnit.toUpperCase(), { underline: true, sizePt: 12 }), { align: "center", spacingBefore: 0, line: 240 }));
  }

  /* Linha de identificação: tipo + número à esquerda, local e data no right tab de 16 cm */
  const docType = txt(meta.docType, 160);
  const idLeft = [docType, docNumber].filter(Boolean).join(" Nº ").trim() || docTitle;
  const placeDate = [txt(meta.place, 120), formatBrDate(meta.date)].filter(Boolean).join(", ");
  bodyParts.push(para(
    run(idLeft, { bold: true, sizePt: 12 }) + runTab({ sizePt: 12 }) + run(placeDate, { sizePt: 12 }),
    { align: "left", spacingBefore: 600, line: 240, rightTab: RIGHT_TAB_TW }
  ));

  /* ---- Numeração de figuras e tabelas ---- */
  let figureNo = 0;
  let tableNo = 0;

  /* ---- Blocos ---- */
  blocks.forEach(blkRaw => {
    const blk = blkRaw && typeof blkRaw === "object" ? blkRaw : {};
    const kind = String(blk.kind || "paragraph");

    if (kind === "pageBreak") {
      bodyParts.push(para(`<w:r><w:br w:type="page"/></w:r>`, { spacingBefore: 0, line: 240 }));
      return;
    }

    if (kind === "heading") {
      const level = clampInt(blk.level, 1, 3, 1);
      const label = txt(blk.text, 300);
      if (!label) return;
      if (level === 1) {
        bodyParts.push(para(run(label.toUpperCase(), { bold: true, sizePt: 12 }), {
          numId: NUMID_HEADINGS, ilvl: 0, align: "both", spacingBefore: 480, keepNext: true,
          indentLeft: 0, bold: true
        }));
      } else if (level === 2) {
        bodyParts.push(para(run(label.toUpperCase(), { bold: true, sizePt: 12 }), {
          numId: NUMID_HEADINGS, ilvl: 1, align: "both", spacingBefore: 360, keepNext: true, bold: true
        }));
      } else {
        bodyParts.push(para(run(label, { sizePt: 12 }), {
          numId: NUMID_HEADINGS, ilvl: 2, align: "both", spacingBefore: SPACING_BEFORE, keepNext: true
        }));
      }
      return;
    }

    if (kind === "paragraph") {
      const body = txt(blk.text, 20000);
      if (!body) return;
      body.split(/\n{1,}/).map(s => s.trim()).filter(Boolean).forEach(line => {
        bodyParts.push(textPara(line, { align: "both", firstLine: FIRST_LINE_TW }));
      });
      return;
    }

    if (kind === "alineas") {
      const items = (Array.isArray(blk.items) ? blk.items : []).map(s => txt(s, 2000)).filter(Boolean);
      items.forEach((item, idx) => {
        /* Pontuação da norma: ';' nos intermediários, '; e' no penúltimo, '.' no último. */
        let body = item.replace(/[;.]\s*(e)?\s*$/i, "").trim();
        if (idx === items.length - 1) body += ".";
        else if (idx === items.length - 2) body += "; e";
        else body += ";";
        bodyParts.push(para(run(body, { sizePt: 12 }), {
          numId: NUMID_ALINEAS, ilvl: 0, align: "both",
          indentLeft: ALINEA_LEFT_TW, hanging: ALINEA_HANG_TW, spacingBefore: SPACING_BEFORE
        }));
      });
      return;
    }

    if (kind === "acronyms") {
      const items = (Array.isArray(blk.items) ? blk.items : [])
        .map(it => ({ term: txt(it && it.term, 60), meaning: txt(it && it.meaning, 400) }))
        .filter(it => it.term && it.meaning)
        .sort((a, b) => a.term.localeCompare(b.term, "pt-BR"));
      items.forEach(it => {
        /* Sigla à esquerda, dot leader até a margem direita, significado em seguida. */
        bodyParts.push(para(
          run(it.term, { bold: true, sizePt: 12 }) + runTab({ sizePt: 12 }) + run(it.meaning, { sizePt: 12 }),
          { align: "left", spacingBefore: SPACING_BEFORE, line: 240, dotLeaderTab: Math.round(5.5 * TWIPS_PER_CM) }
        ));
      });
      return;
    }

    if (kind === "table") {
      tableNo += 1;
      const caption = txt(blk.caption, 300);
      bodyParts.push(para(
        run(`Tabela ${tableNo} – `, { bold: true, sizePt: 11 }) + run(caption, { sizePt: 11 }),
        { align: "center", spacingBefore: 360, keepNext: true, line: 240 }
      ));
      bodyParts.push(buildTable(blk));
      /* Uma única linha "Fonte:", e só quando há origem declarada: sem ela não
         se insere parágrafo algum, para não deixar linha vazia sob a tabela. */
      const source = txt(blk.source, 400);
      if (source) {
        bodyParts.push(para(run(`Fonte: ${source}`, { sizePt: 10, italic: true }), {
          align: "center", spacingBefore: 80, line: 240
        }));
      }
      return;
    }

    if (kind === "figure") {
      const img = addImageRel(blk.dataUrl);
      if (!img) return;
      figureNo += 1;
      bodyParts.push(para(inlineImage(img, FIG_WIDTH_CM), {
        align: "center", spacingBefore: 360, keepNext: true, line: 240
      }));
      bodyParts.push(para(
        run(`Figura ${figureNo} – `, { bold: true, sizePt: 11 }) + run(txt(blk.caption, 300), { sizePt: 11 }),
        { align: "center", spacingBefore: 80, keepNext: Boolean(txt(blk.source, 1)), line: 240 }
      ));
      const source = txt(blk.source, 400);
      if (source) {
        bodyParts.push(para(run(`Fonte: ${source}`, { sizePt: 10, italic: true }), {
          align: "center", spacingBefore: 40, line: 240
        }));
      }
    }
  });

  /* ---- Bloco de assinatura (keepTogether via keepNext/keepLines) ---- */
  const sig = meta.signature && typeof meta.signature === "object" ? meta.signature : {};
  const sigName = txt(sig.name, 160);
  const sigRank = txt(sig.rank, 120);
  const sigRole = txt(sig.role, 200);
  if (sigName || sigRank || sigRole) {
    bodyParts.push(para(run(txt(sig.label, 80) || "Elaborado por:", { bold: true, sizePt: 12 }), {
      align: "left", spacingBefore: 600, keepNext: true, keepLines: true, line: 240
    }));
    const sigImg = sig.imageDataUrl ? addImageRel(sig.imageDataUrl) : null;
    if (sigImg) {
      bodyParts.push(para(inlineImage(sigImg, clampInt(sig.imageWidthCm || 5, 2, 10, 5)), {
        align: "center", spacingBefore: 120, keepNext: true, keepLines: true, line: 240
      }));
    }
    bodyParts.push(para(run("__________________________________________", { sizePt: 12 }), {
      align: "center", spacingBefore: sigImg ? 0 : 480, keepNext: true, keepLines: true, line: 240
    }));
    bodyParts.push(para(
      run([sigName.toUpperCase(), sigRank].filter(Boolean).join(" "), { bold: true, sizePt: 12 }),
      { align: "center", spacingBefore: 0, keepNext: Boolean(sigRole), keepLines: true, line: 240 }
    ));
    if (sigRole) {
      bodyParts.push(para(run(sigRole, { sizePt: 12 }), {
        align: "center", spacingBefore: 0, keepLines: true, line: 240
      }));
    }
  }

  /* ---- sectPr ---- */
  const hdr1 = nextRelId(); rels.push({ id: hdr1, type: "header", target: "header1.xml" });
  const hdr2 = nextRelId(); rels.push({ id: hdr2, type: "header", target: "header2.xml" });
  const ftr1 = nextRelId(); rels.push({ id: ftr1, type: "footer", target: "footer1.xml" });
  const ftr2 = nextRelId(); rels.push({ id: ftr2, type: "footer", target: "footer2.xml" });

  const sectPr = `<w:sectPr>`
    + `<w:headerReference w:type="first" r:id="${hdr1}"/>`
    + `<w:headerReference w:type="default" r:id="${hdr2}"/>`
    + `<w:footerReference w:type="first" r:id="${ftr1}"/>`
    + `<w:footerReference w:type="default" r:id="${ftr2}"/>`
    + `<w:pgSz w:w="${PAGE_W_TW}" w:h="${PAGE_H_TW}" w:code="9"/>`
    + `<w:pgMar w:top="${MARGIN_TOP_TW}" w:right="${MARGIN_RIGHT_TW}" w:bottom="${MARGIN_BOTTOM_TW}" w:left="${MARGIN_LEFT_TW}" w:header="${HEADER_TW}" w:footer="${FOOTER_TW}" w:gutter="0"/>`
    + `<w:titlePg/>`
    + `<w:docGrid w:linePitch="360"/>`
    + `</w:sectPr>`;

  /* ---- XML dos arquivos ---- */
  const WNS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
    + ' xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
    + ' xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"'
    + ' xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"'
    + ' xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  const DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

  const documentXml = `${DECL}<w:document ${WNS}><w:body>${bodyParts.join("")}${sectPr}</w:body></w:document>`;

  const stylesXml = `${DECL}<w:styles ${WNS}>`
    + `<w:docDefaults><w:rPrDefault><w:rPr>`
    + `<w:rFonts w:ascii="${BODY_FONT}" w:hAnsi="${BODY_FONT}" w:eastAsia="${BODY_FONT}" w:cs="${BODY_FONT}"/>`
    + `<w:color w:val="000000"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="pt-BR"/>`
    + `</w:rPr></w:rPrDefault><w:pPrDefault><w:pPr>`
    + `<w:spacing w:before="${SPACING_BEFORE}" w:after="0" w:line="${LINE_115}" w:lineRule="auto"/><w:jc w:val="both"/>`
    + `</w:pPr></w:pPrDefault></w:docDefaults>`
    + `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/>`
    + `<w:pPr><w:spacing w:before="${SPACING_BEFORE}" w:after="0" w:line="${LINE_115}" w:lineRule="auto"/><w:jc w:val="both"/></w:pPr>`
    + `<w:rPr><w:rFonts w:ascii="${BODY_FONT}" w:hAnsi="${BODY_FONT}"/><w:sz w:val="24"/></w:rPr></w:style>`
    + `<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/>`
    + `<w:tblPr><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>`
    + `</w:styles>`;

  /* Numeração progressiva real: 1 / 1.1 / 1.1.1 e alíneas a) b) c). */
  const numberingXml = `${DECL}<w:numbering ${WNS}>`
    + `<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="multilevel"/>`
    + `<w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1"/><w:lvlJc w:val="left"/>`
    + `<w:pPr><w:ind w:left="0" w:firstLine="0"/><w:tabs><w:tab w:val="left" w:pos="454"/></w:tabs></w:pPr>`
    + `<w:rPr><w:b/><w:rFonts w:ascii="${BODY_FONT}" w:hAnsi="${BODY_FONT}"/></w:rPr></w:lvl>`
    + `<w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1.%2"/><w:lvlJc w:val="left"/>`
    + `<w:pPr><w:ind w:left="0" w:firstLine="0"/><w:tabs><w:tab w:val="left" w:pos="680"/></w:tabs></w:pPr>`
    + `<w:rPr><w:b/><w:rFonts w:ascii="${BODY_FONT}" w:hAnsi="${BODY_FONT}"/></w:rPr></w:lvl>`
    + `<w:lvl w:ilvl="2"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1.%2.%3"/><w:lvlJc w:val="left"/>`
    + `<w:pPr><w:ind w:left="0" w:firstLine="0"/><w:tabs><w:tab w:val="left" w:pos="907"/></w:tabs></w:pPr>`
    + `<w:rPr><w:rFonts w:ascii="${BODY_FONT}" w:hAnsi="${BODY_FONT}"/></w:rPr></w:lvl>`
    + `</w:abstractNum>`
    + `<w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="singleLevel"/>`
    + `<w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="lowerLetter"/><w:lvlText w:val="%1)"/><w:lvlJc w:val="left"/>`
    + `<w:pPr><w:ind w:left="${ALINEA_LEFT_TW}" w:hanging="${ALINEA_HANG_TW}"/></w:pPr>`
    + `<w:rPr><w:rFonts w:ascii="${BODY_FONT}" w:hAnsi="${BODY_FONT}"/></w:rPr></w:lvl>`
    + `</w:abstractNum>`
    + `<w:num w:numId="${NUMID_HEADINGS}"><w:abstractNumId w:val="0"/></w:num>`
    + `<w:num w:numId="${NUMID_ALINEAS}"><w:abstractNumId w:val="1"/></w:num>`
    + `</w:numbering>`;

  const settingsXml = `${DECL}<w:settings ${WNS}>`
    + `<w:zoom w:percent="100"/><w:defaultTabStop w:val="709"/>`
    + `<w:characterSpacingControl w:val="doNotCompress"/>`
    + `<w:updateFields w:val="true"/>`
    + `<w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat>`
    + `</w:settings>`;

  const hdrFtr = (tag, body) => `${DECL}<w:${tag} ${WNS}>${body}</w:${tag}>`;

  /* ---- Relacionamentos e Content Types ---- */
  const relTypeUri = {
    image: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image",
    header: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/header",
    footer: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer"
  };
  const docRels = `${DECL}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
    + `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`
    + `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>`
    + `<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>`
    + rels.map(r => `<Relationship Id="${r.id}" Type="${relTypeUri[r.type]}" Target="${xmlEsc(r.target)}"/>`).join("")
    + `</Relationships>`;

  const hasJpg = media.some(m => m.ext === "jpg");
  const hasPng = media.some(m => m.ext === "png");
  const contentTypes = `${DECL}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
    + `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>`
    + `<Default Extension="xml" ContentType="application/xml"/>`
    + (hasPng ? `<Default Extension="png" ContentType="image/png"/>` : "")
    + (hasJpg ? `<Default Extension="jpg" ContentType="image/jpeg"/>` : "")
    + `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>`
    + `<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>`
    + `<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>`
    + `<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>`
    + `<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>`
    + `<Override PartName="/word/header2.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>`
    + `<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>`
    + `<Override PartName="/word/footer2.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>`
    + `<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>`
    + `</Types>`;

  const rootRels = `${DECL}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
    + `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>`
    + `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>`
    + `</Relationships>`;

  const coreXml = `${DECL}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"`
    + ` xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">`
    + `<dc:title>${xmlEsc(docTitle)}</dc:title>`
    + `<dc:creator>${xmlEsc(sigName || orgTop || "My Plan")}</dc:creator>`
    + `<cp:lastModifiedBy>${xmlEsc(sigName || "My Plan")}</cp:lastModifiedBy>`
    + `<dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString()}</dcterms:created>`
    + `</cp:coreProperties>`;

  const entries = [
    { name: "[Content_Types].xml", data: contentTypes },
    { name: "_rels/.rels", data: rootRels },
    { name: "word/document.xml", data: documentXml },
    { name: "word/_rels/document.xml.rels", data: docRels },
    { name: "word/styles.xml", data: stylesXml },
    { name: "word/numbering.xml", data: numberingXml },
    { name: "word/settings.xml", data: settingsXml },
    { name: "word/header1.xml", data: hdrFtr("hdr", header1Body) },
    { name: "word/header2.xml", data: hdrFtr("hdr", header2Body) },
    { name: "word/footer1.xml", data: hdrFtr("ftr", footer1Body) },
    { name: "word/footer2.xml", data: hdrFtr("ftr", footer2Body) },
    { name: "docProps/core.xml", data: coreXml },
    ...media.map(m => ({ name: m.name, data: m.data, store: true }))
  ];

  return {
    buffer: buildZip(entries),
    title: docTitle,
    figures: figureNo,
    tables: tableNo,
    images: media.length
  };
}

/* ==========================================================================
   5. EXTRATOR DE SIGLAS — varre o texto final e devolve em ordem alfabética
   ========================================================================== */

/** Siglas conhecidas do domínio; o significado só é usado se a sigla aparecer. */
const ACRONYM_GLOSSARY = {
  "A-29": "Aeronave de treinamento avançado e ataque leve Super Tucano",
  AFA: "Academia da Força Aérea",
  ANV: "Aeronave",
  CL: "Coronel",
  CMT: "Comandante",
  CP: "Capitão",
  "F-39": "Aeronave de caça multimissão Gripen",
  "F-5": "Aeronave de caça F-5",
  "F-5M": "Aeronave de caça F-5 modernizada",
  GAV: "Grupo de Aviação",
  GAVCA: "Grupo de Aviação de Caça",
  GDA: "Grupo de Defesa Aérea",
  MJ: "Major",
  OP: "Oficial de Operações",
  PFO: "Piloto Formado Operacional",
  QOAv: "Quadro de Oficiais Aviadores",
  QT: "Quadro de Tripulantes",
  TC: "Tenente-Coronel",
  TMPP: "Tempo Mínimo de Permanência no Posto",
  UAe: "Unidade Aérea",
  "1T": "Primeiro-Tenente",
  "2T": "Segundo-Tenente"
};

/**
 * Gera o bloco SIGLAS E ACRÔNIMOS a partir do texto REAL do relatório.
 * `extra` permite acrescentar siglas informadas pelo usuário.
 */
function extractAcronyms(fullText, extra) {
  const text = String(fullText || "");
  const found = new Map();

  Object.keys(ACRONYM_GLOSSARY).forEach(term => {
    const esc = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(^|[^A-Za-z0-9-])${esc}([^A-Za-z0-9-]|$)`);
    if (re.test(text)) found.set(term, ACRONYM_GLOSSARY[term]);
  });

  /* Siglas livres em MAIÚSCULAS (3+ letras) ainda não catalogadas. */
  const generic = text.match(/\b[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{3,8}\b/g) || [];
  const stop = new Set(["OBJETIVO", "ANALISE", "ANÁLISE", "PARECER", "CONCLUSAO", "CONCLUSÃO",
    "REFERENCIAS", "REFERÊNCIAS", "SIGLAS", "ACRONIMOS", "ACRÔNIMOS", "ANEXOS", "APENDICES",
    "APÊNDICES", "FATO", "MOTIVADOR", "JUSTIFICATIVA", "RECOMENDACOES", "RECOMENDAÇÕES",
    "TABELA", "FIGURA", "FONTE", "NOTA", "ANO", "TOTAL", "ELABORADO"]);
  generic.forEach(g => {
    if (!found.has(g) && !stop.has(g)) found.set(g, "");
  });

  (Array.isArray(extra) ? extra : []).forEach(it => {
    const term = txt(it && it.term, 60);
    const meaning = txt(it && it.meaning, 400);
    if (term && meaning) found.set(term, meaning);
  });

  return [...found.entries()]
    .filter(([, meaning]) => Boolean(meaning))
    .map(([term, meaning]) => ({ term, meaning }))
    .sort((a, b) => a.term.localeCompare(b.term, "pt-BR"));
}

module.exports = {
  buildReportDocx,
  extractAcronyms,
  ACRONYM_GLOSSARY,
  buildZip,
  parseImage,
  /* internos expostos para testes */
  _units: {
    PAGE_W_TW, PAGE_H_TW, MARGIN_TOP_TW, MARGIN_LEFT_TW, MARGIN_RIGHT_TW,
    MARGIN_BOTTOM_TW, HEADER_TW, FOOTER_TW, CONTENT_W_TW, BODY_FONT
  }
};
