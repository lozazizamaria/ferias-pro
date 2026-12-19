"use strict";

/* ==========================================================================
   Ziza — Gerador Zero-Dependências de Word (.docx) e PowerPoint (.pptx)
   OOXML válido e 100% editável usando apenas Node.js nativo (Buffer)
   ========================================================================== */

function xmlEsc(str) {
  return String(str ?? "")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function cleanHexColor(col, fallback = "111111") {
  const s = String(col || "").trim();
  const m = s.match(/^#?([0-9a-fA-F]{6})$/);
  if (m) return m[1].toUpperCase();
  const m3 = s.match(/^#?([0-9a-fA-F]{3})$/);
  if (m3) return m3[1].split("").map(c => c + c).join("").toUpperCase();
  return fallback;
}

function parseDataUrlImage(dataUrl) {
  const m = String(dataUrl || "").match(/^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!m) return null;
  let ext = m[1].toLowerCase();
  if (ext === "jpeg") ext = "jpg";
  if (ext === "webp") return null; // OOXML universal support: PNG/JPG
  const buf = Buffer.from(m[2].replace(/\s+/g, ""), "base64");
  if (!buf.length || buf.length > 8 * 1024 * 1024) return null;
  return { ext, mime: ext === "png" ? "image/png" : "image/jpeg", buf };
}

/* ==========================================================================
   1. GERADOR WORD (.docx) — OOXML EDITÁVEL
   ========================================================================== */
function buildDocxBuffer(docSpec, buildZipBuffer) {
  const spec = docSpec && typeof docSpec === "object" ? docSpec : {};
  const blocks = Array.isArray(spec.blocks) ? spec.blocks : [];
  const docTitle = String(spec.title || "Ata de Reunião").trim();

  const mediaFiles = [];
  const rels = [];
  let nextRelId = 2; // rId1 = styles.xml
  let nextImgId = 1;

  const addImage = (dataUrl) => {
    const parsed = parseDataUrlImage(dataUrl);
    if (!parsed) return null;
    const idx = nextImgId++;
    const relId = `rId${nextRelId++}`;
    const target = `media/image${idx}.${parsed.ext}`;
    mediaFiles.push({ name: `word/${target}`, data: parsed.buf, ext: parsed.ext });
    rels.push({
      id: relId,
      type: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image",
      target
    });
    return { relId, idx };
  };

  const renderRuns = (runs, defaultOpts = {}) => {
    const list = Array.isArray(runs) && runs.length
      ? runs
      : [{ text: String(runs || "") }];
    return list.map(r => {
      const txt = String(r?.text ?? "");
      if (!txt) return "";
      const bold = r.bold ?? defaultOpts.bold;
      const italic = r.italic ?? defaultOpts.italic;
      const underline = r.underline ?? defaultOpts.underline;
      const strike = r.strike ?? defaultOpts.strike;
      const color = r.color ? cleanHexColor(r.color, "111111") : (defaultOpts.color || "111111");
      const sizeHalfPt = Math.round((Number(r.sizePt || defaultOpts.sizePt || 11)) * 2);
      const rPr = [
        `<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>`,
        bold ? "<w:b/>" : "",
        italic ? "<w:i/>" : "",
        underline ? '<w:u w:val="single"/>' : "",
        strike ? "<w:strike/>" : "",
        `<w:color w:val="${color}"/>`,
        `<w:sz w:val="${sizeHalfPt}"/><w:szCs w:val="${sizeHalfPt}"/>`
      ].filter(Boolean).join("");
      return `<w:r><w:rPr>${rPr}</w:rPr><w:t xml:space="preserve">${xmlEsc(txt)}</w:t></w:r>`;
    }).join("");
  };

  const alignMap = { left: "left", center: "center", right: "right", justify: "both", both: "both" };

  const bodyParts = [];
  blocks.forEach(b => {
    if (!b || typeof b !== "object") return;
    const type = String(b.type || "p");
    const jc = alignMap[b.align] || "left";

    if (type === "h1" || type === "h2" || type === "h3") {
      const sizes = { h1: 18, h2: 14, h3: 12 };
      const colors = { h1: "0F172A", h2: "1E3A8A", h3: "334155" };
      const spBefore = type === "h1" ? 200 : (type === "h2" ? 180 : 140);
      const spAfter = type === "h1" ? 100 : 80;
      const bdr = type === "h1"
        ? '<w:pBdr><w:bottom w:val="single" w:sz="8" w:space="4" w:color="CBD5E1"/></w:pBdr>'
        : "";
      bodyParts.push(
        `<w:p><w:pPr><w:jc w:val="${jc}"/><w:spacing w:before="${spBefore}" w:after="${spAfter}"/>${bdr}</w:pPr>`
        + renderRuns(b.runs || [{ text: b.text || "" }], { bold: true, sizePt: sizes[type], color: colors[type] })
        + `</w:p>`
      );
      return;
    }

    if (type === "hr") {
      bodyParts.push(
        `<w:p><w:pPr><w:spacing w:before="80" w:after="80"/><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="CBD5E1"/></w:pBdr></w:pPr></w:p>`
      );
      return;
    }

    if (type === "quote") {
      bodyParts.push(
        `<w:p><w:pPr><w:ind w:left="420"/><w:spacing w:before="80" w:after="80"/><w:pBdr><w:left w:val="single" w:sz="18" w:space="10" w:color="2563EB"/></w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="F8FAFC"/></w:pPr>`
        + renderRuns(b.runs || [{ text: b.text || "" }], { italic: true, sizePt: 10.5, color: "334155" })
        + `</w:p>`
      );
      return;
    }

    if (type === "bullet" || type === "number" || type === "task") {
      const prefix = type === "task"
        ? (b.checked ? "☑ " : "☐ ")
        : (type === "number" ? `${b.index || 1}. ` : "• ");
      const runs = [{ text: prefix, bold: type === "number" }, ...(Array.isArray(b.runs) && b.runs.length ? b.runs : [{ text: b.text || "" }])];
      bodyParts.push(
        `<w:p><w:pPr><w:ind w:left="360" w:hanging="180"/><w:spacing w:before="40" w:after="40"/></w:pPr>`
        + renderRuns(runs, { sizePt: 11, color: "111111" })
        + `</w:p>`
      );
      return;
    }

    if (type === "table" && Array.isArray(b.rows) && b.rows.length) {
      const rowsXml = b.rows.map((row, rIdx) => {
        const isHdr = rIdx === 0;
        const cellsXml = (Array.isArray(row) ? row : []).map(cell => {
          const fill = isHdr ? '<w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/>' : "";
          return `<w:tc><w:tcPr>${fill}<w:tcMar><w:top w:w="70" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tcMar></w:tcPr>`
            + `<w:p><w:pPr><w:spacing w:before="20" w:after="20"/></w:pPr>`
            + renderRuns([{ text: String(cell ?? "") }], { bold: isHdr, sizePt: 10, color: isHdr ? "0F172A" : "1E293B" })
            + `</w:p></w:tc>`;
        }).join("");
        return `<w:tr>${cellsXml}</w:tr>`;
      }).join("");
      bodyParts.push(
        `<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblBorders>`
        + `<w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>`
        + `<w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>`
        + `<w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>`
        + `<w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>`
        + `<w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>`
        + `<w:insideV w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>`
        + `</w:tblBorders></w:tblPr>${rowsXml}</w:tbl>`
      );
      return;
    }

    if (type === "image" && b.dataUrl) {
      const img = addImage(b.dataUrl);
      if (img) {
        const cx = 4800000; // ~5.25 in
        const cy = 2700000; // ~2.95 in
        bodyParts.push(
          `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="100" w:after="60"/></w:pPr><w:r><w:drawing>`
          + `<wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">`
          + `<wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${img.idx}" name="Imagem ${img.idx}"/>`
          + `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">`
          + `<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">`
          + `<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">`
          + `<pic:nvPicPr><pic:cNvPr id="${img.idx}" name="img${img.idx}"/><pic:cNvPicPr/></pic:nvPicPr>`
          + `<pic:blipFill><a:blip r:embed="${img.relId}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>`
          + `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>`
          + `</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`
        );
        if (b.caption) {
          bodyParts.push(
            `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="0" w:after="100"/></w:pPr>`
            + renderRuns([{ text: b.caption }], { italic: true, sizePt: 9.5, color: "64748B" })
            + `</w:p>`
          );
        }
      }
      return;
    }

    // Parágrafo padrão
    bodyParts.push(
      `<w:p><w:pPr><w:jc w:val="${jc}"/><w:spacing w:before="40" w:after="90"/></w:pPr>`
      + renderRuns(b.runs || [{ text: b.text || "" }], { sizePt: 11, color: "111111" })
      + `</w:p>`
    );
  });

  const hasPng = mediaFiles.some(m => m.ext === "png");
  const hasJpg = mediaFiles.some(m => m.ext === "jpg");
  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${hasPng ? '<Default Extension="png" ContentType="image/png"/>' : ""}
  ${hasJpg ? '<Default Extension="jpg" ContentType="image/jpeg"/>' : ""}
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  ${rels.map(r => `<Relationship Id="${r.id}" Type="${r.type}" Target="${r.target}"/>`).join("")}
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:color w:val="111111"/></w:rPr></w:rPrDefault></w:docDefaults>
</w:styles>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${bodyParts.join("\n    ")}
    <w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr>
  </w:body>
</w:document>`;

  const zipEntries = [
    { name: "[Content_Types].xml", data: Buffer.from(contentTypesXml, "utf8") },
    { name: "_rels/.rels", data: Buffer.from(rootRelsXml, "utf8") },
    { name: "word/_rels/document.xml.rels", data: Buffer.from(docRelsXml, "utf8") },
    { name: "word/styles.xml", data: Buffer.from(stylesXml, "utf8") },
    { name: "word/document.xml", data: Buffer.from(documentXml, "utf8") },
    ...mediaFiles.map(m => ({ name: m.name, data: m.data }))
  ];
  return { buffer: buildZipBuffer(zipEntries), title: docTitle };
}

/* ==========================================================================
   2. GERADOR POWERPOINT (.pptx) — CLEAN (FUNDO #FFFFFF, LETRA #111111, 16:9)
   ========================================================================== */
function buildPptxBuffer(deckSpec, buildZipBuffer) {
  const spec = deckSpec && typeof deckSpec === "object" ? deckSpec : {};
  const slides = Array.isArray(spec.slides) && spec.slides.length
    ? spec.slides
    : [{ kind: "cover", title: spec.title || "Apresentação", subtitle: "", bullets: [] }];

  const hx = (v, d) => { const m = String(v || "").replace(/^#/, "").match(/^[0-9a-f]{6}$/i); return m ? m[0].toUpperCase() : d; };
  const rt = spec.theme && typeof spec.theme === "object" ? spec.theme : {};
  const sh = rt.show && typeof rt.show === "object" ? rt.show : {};
  const TH = {
    bg: hx(rt.bg, "FFFFFF"), title: hx(rt.title, "000000"), text: hx(rt.text, "111827"), body: hx(rt.body, "1F2937"),
    muted: hx(rt.muted, "6B7280"), muted2: hx(rt.muted2, "4B5563"), line: hx(rt.line, "E5E7EB"), panel: hx(rt.panel, "F9FAFB"),
    head: hx(rt.head, "F3F4F6"), accent: hx(rt.accent, "111827"),
    font: /^[A-Za-z0-9 ]{2,40}$/.test(String(rt.font || "")) ? String(rt.font) : "Arial",
    tScale: Math.min(1.6, Math.max(0.7, Number(rt.titleScale) || 1)), bScale: Math.min(1.4, Math.max(0.75, Number(rt.bodyScale) || 1)),
    footer: sh.footer !== false, numbers: sh.numbers !== false, rules: sh.rules !== false, bar: sh.accentBar !== false, kicker: sh.kicker !== false,
    bullet: String(rt.bullet || "•").slice(0, 2), sub: String(rt.subBullet || "–").slice(0, 2)
  };
  const W = 12192000; // 13.333 in (16:9 widescreen)
  const H = 6858000;  // 7.5 in
  const mediaFiles = [];
  let imgCounter = 1;

  const makeTextShape = (id, name, x, y, cx, cy, paragraphsXml) => `
    <p:sp>
      <p:nvSpPr><p:cNvPr id="${id}" name="${xmlEsc(name)}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>
      <p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>
      <p:txBody><a:bodyPr wrap="square" lIns="91440" tIns="45720" rIns="91440" bIns="45720"/><a:lstStyle/>${paragraphsXml}</p:txBody>
    </p:sp>`;

  const makePara = (text, { sizePt = 18, bold = false, color = "111111", align = "l", bullet = false, spaceAfter = 120, level = 1, spaceBefore = 0 } = {}) => {
    const algn = align === "center" ? "ctr" : (align === "right" ? "r" : "l");
    const buXml = bullet ? `<a:buFont typeface="Arial"/><a:buChar char="${xmlEsc(level > 1 ? TH.sub : TH.bullet)}"/>` : `<a:buNone/>`;
    const marL = bullet ? (level > 1 ? ` marL="685800" indent="-228600"` : ` marL="285750" indent="-171450"`) : "";
    return `<a:p><a:pPr algn="${algn}"${marL}>${spaceBefore ? `<a:spcBef><a:spcPts val="${spaceBefore}"/></a:spcBef>` : ""}<a:spcAft><a:spcPts val="${spaceAfter}"/></a:spcAft>${buXml}</a:pPr>`
      + `<a:r><a:rPr lang="pt-BR" sz="${Math.round(sizePt * 100)}" b="${bold ? 1 : 0}" dirty="0"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:latin typeface="${xmlEsc(TH.font)}"/></a:rPr>`
      + `<a:t>${xmlEsc(text)}</a:t></a:r></a:p>`;
  };

  const makeRect = (id, name, x, y, cx, cy, fillHex, borderHex = null) => `
    <p:sp>
      <p:nvSpPr><p:cNvPr id="${id}" name="${xmlEsc(name)}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
      <p:spPr>
        <a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>
        <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
        <a:solidFill><a:srgbClr val="${fillHex}"/></a:solidFill>
        ${borderHex ? `<a:ln w="9525"><a:solidFill><a:srgbClr val="${borderHex}"/></a:solidFill></a:ln>` : `<a:ln><a:noFill/></a:ln>`}
      </p:spPr>
    </p:sp>`;

  const makeTableFrame = (id, name, x, y, cx, cy, headers, rows, opts = {}) => {
    const cols = Array.isArray(headers) && headers.length ? headers : ["Item", "Detalhe"];
    const nCols = cols.length;
    const rawWeights = Array.isArray(opts.colWeights) && opts.colWeights.length === nCols ? opts.colWeights : null;
    const totalWeight = rawWeights ? rawWeights.reduce((a, b) => a + (Number(b) || 1), 0) : nCols;
    const colWidths = rawWeights
      ? rawWeights.map(w => Math.floor((cx * (Number(w) || 1)) / totalWeight))
      : cols.map(() => Math.floor(cx / nCols));
    const gridCols = colWidths.map(w => `<a:gridCol w="${w}"/>`).join("");
    const cellBorder = `<a:lnL w="6350" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:srgbClr val="${TH.line}"/></a:solidFill></a:lnL>`
      + `<a:lnR w="6350" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:srgbClr val="${TH.line}"/></a:solidFill></a:lnR>`
      + `<a:lnT w="6350" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:srgbClr val="${TH.line}"/></a:solidFill></a:lnT>`
      + `<a:lnB w="6350" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:srgbClr val="${TH.line}"/></a:solidFill></a:lnB>`;
    const compact = Boolean(opts.compact) || (Array.isArray(rows) && rows.length > 11);
    const makeCell = (txt, isHeader, altRow) => {
      const fill = isHeader ? TH.head : (altRow ? TH.panel : TH.bg);
      const sz = isHeader ? (compact ? 950 : 1200) : (compact ? 900 : 1100);
      const b = isHeader ? 1 : 0;
      const clr = isHeader ? TH.text : TH.body;
      const pad = compact ? 30000 : 45720;
      return `<a:tc><a:txBody><a:bodyPr wrap="square" lIns="54000" rIns="54000" tIns="${pad}" bIns="${pad}"/><a:lstStyle/>`
        + `<a:p><a:pPr algn="l"/><a:r><a:rPr lang="pt-BR" sz="${sz}" b="${b}" dirty="0"><a:solidFill><a:srgbClr val="${clr}"/></a:solidFill><a:latin typeface="${xmlEsc(TH.font)}"/></a:rPr><a:t>${xmlEsc(String(txt ?? ""))}</a:t></a:r></a:p>`
        + `</a:txBody><a:tcPr marL="54000" marR="54000" marT="${pad}" marB="${pad}" anchor="ctr">${cellBorder}<a:solidFill><a:srgbClr val="${fill}"/></a:solidFill></a:tcPr></a:tc>`;
    };
    const headerTr = `<a:tr h="${compact ? 290000 : 360000}">${cols.map(h => makeCell(h, true, false)).join("")}</a:tr>`;
    const safeRows = (Array.isArray(rows) ? rows : []).slice(0, compact ? 22 : 20);
    const rowH = compact ? Math.max(210000, Math.floor((cy - 300000) / Math.max(1, safeRows.length))) : (safeRows.length > 9 ? 310000 : 380000);
    const bodyTrs = safeRows.map((r, ri) => {
      const arr = Array.isArray(r) ? r : [String(r ?? "")];
      const padded = cols.map((_, ci) => arr[ci] ?? "");
      return `<a:tr h="${rowH}">${padded.map(v => makeCell(v, false, ri % 2 === 1)).join("")}</a:tr>`;
    }).join("");
    return `
      <p:graphicFrame>
        <p:nvGraphicFramePr><p:cNvPr id="${id}" name="${xmlEsc(name)}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>
        <p:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></p:xfrm>
        <a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1" bandRow="1"/><a:tblGrid>${gridCols}</a:tblGrid>${headerTr}${bodyTrs}</a:tbl></a:graphicData></a:graphic>
      </p:graphicFrame>`;
  };

  const slideXmlFiles = [];
  const slideRelsFiles = [];
  const footerBrand = String(spec.footerLeft || spec.footerBrand || spec.projectTitle || "Ziza").trim();

  slides.forEach((sl, idx) => {
    const sNum = idx + 1;
    let nextShapeId = 2;
    const sid = () => nextShapeId++;
    const shapes = [];
    const sRels = [
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>`
    ];
    let nextRelNum = 2;

    if (sl.kind === "cover" || (idx === 0 && !sl.kind)) {
      // Slide 1: Capa Executiva Ultra Clean — Fundo #FFFFFF, barra fina superior preta, texto #000000
      if (TH.bar) shapes.push(makeRect(sid(), "TopAccent", 762000, 680000, 1400000, 45000, TH.accent));
      if (sl.kicker && TH.kicker) {
        shapes.push(makeTextShape(sid(), "Kicker", 762000, 860000, 10668000, 380000,
          makePara(String(sl.kicker).toUpperCase(), { sizePt: 11, bold: true, color: "6B7280", align: "l", spaceAfter: 40 })
        ));
      }
      shapes.push(makeTextShape(sid(), "Titulo", 762000, 1420000, 10668000, 1750000,
        makePara(sl.title || "Apresentação", { sizePt: 38 * TH.tScale, bold: true, color: TH.title, align: "l", spaceAfter: 160 })
      ));
      const subLines = [sl.subtitle, ...(Array.isArray(sl.metaLines) ? sl.metaLines : [])].filter(Boolean);
      if (subLines.length) {
        if (TH.rules) shapes.push(makeRect(sid(), "DivisorCapa", 762000, 3360000, 10668000, 14000, TH.line));
        shapes.push(makeTextShape(sid(), "Subtitulo", 762000, 3620000, 10668000, 2200000,
          subLines.map((ln, i) => makePara(ln, { sizePt: (i === 0 ? 18 : 13) * TH.bScale, bold: i === 0, color: i === 0 ? TH.text : TH.muted2, align: "l", spaceAfter: 110 })).join("")
        ));
      }
      if (TH.footer) shapes.push(makeTextShape(sid(), "RodapeCapaLeft", 762000, 6320000, 7200000, 320000,
        makePara(footerBrand, { sizePt: 10, color: TH.muted, align: "l", spaceAfter: 0 })
      ));
      if (TH.numbers) shapes.push(makeTextShape(sid(), "RodapeCapaRight", 8600000, 6320000, 2830000, 320000,
        makePara(`Slide ${sNum} / ${slides.length}`, { sizePt: 10, color: TH.muted, align: "right", spaceAfter: 0 })
      ));
    } else {
      // Cabeçalho Ultra Clean (Fundo #FFFFFF, Título #000000, Linha #E5E7EB)
      if (sl.sectionTag && TH.kicker) {
        shapes.push(makeTextShape(sid(), "SectionTag", 762000, 320000, 10668000, 260000,
          makePara(String(sl.sectionTag).toUpperCase(), { sizePt: 9.5, bold: true, color: TH.muted, align: "l", spaceAfter: 0 })
        ));
      }
      if (TH.bar && rt.show) shapes.push(makeRect(sid(), "Destaque", 762000, 300000, 700000, 36000, TH.accent));
      shapes.push(makeTextShape(sid(), "Titulo", 762000, sl.sectionTag && TH.kicker ? 540000 : 440000, 10668000, 760000,
        makePara(sl.title || `Slide ${sNum}`, { sizePt: 26 * TH.tScale, bold: true, color: TH.title, align: "l", spaceAfter: 40 })
      ));
      if (TH.rules) shapes.push(makeRect(sid(), "Linha", 762000, 1340000, 10668000, 14000, TH.line));

      let contentTop = 1560000;

      // Cards KPI (quando sl.kpis estiver presente)
      if (Array.isArray(sl.kpis) && sl.kpis.length) {
        const kpis = sl.kpis.slice(0, 4);
        const gap = 220000;
        const cardW = Math.floor((10668000 - gap * (kpis.length - 1)) / kpis.length);
        const cardH = 1050000;
        kpis.forEach((kp, ki) => {
          const kx = 762000 + ki * (cardW + gap);
          shapes.push(makeRect(sid(), `KpiBox${ki}`, kx, contentTop, cardW, cardH, TH.panel, TH.line));
          shapes.push(makeTextShape(sid(), `KpiTxt${ki}`, kx + 110000, contentTop + 100000, cardW - 220000, cardH - 180000,
            makePara(String(kp.label || "").toUpperCase(), { sizePt: 9.5, bold: true, color: TH.muted, align: "l", spaceAfter: 80 }) +
            makePara(String(kp.value ?? "—"), { sizePt: 22, bold: true, color: TH.accent === "111827" ? TH.title : TH.accent, align: "l", spaceAfter: 40 }) +
            (kp.sub ? makePara(String(kp.sub), { sizePt: 9.5, color: TH.muted2, align: "l", spaceAfter: 0 }) : "")
          ));
        });
        contentTop += cardH + 260000;
      }

      // Gráfico / Imagem em largura total (Fundo #FFFFFF, Briefing Executivo)
      const fullImgParsed = sl.fullImageDataUrl ? parseDataUrlImage(sl.fullImageDataUrl) : null;
      if (fullImgParsed) {
        if (sl.lead) {
          shapes.push(makeTextShape(sid(), "LeadFullImg", 762000, contentTop - 60000, 10668000, 380000,
            makePara(String(sl.lead), { sizePt: 13 * TH.bScale, bold: false, color: TH.text, align: "l", spaceAfter: 40 })
          ));
          contentTop += 340000;
        }
        const iId = imgCounter++;
        const rId = `rId${nextRelNum++}`;
        const fname = `image${iId}.${fullImgParsed.ext}`;
        mediaFiles.push({ name: `ppt/media/${fname}`, data: fullImgParsed.buf, ext: fullImgParsed.ext });
        sRels.push(`<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${fname}"/>`);
        const picH = Math.max(2400000, 6100000 - contentTop);
        shapes.push(`
          <p:pic>
            <p:nvPicPr><p:cNvPr id="${sid()}" name="Grafico ${iId}"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr>
            <p:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>
            <p:spPr><a:xfrm><a:off x="762000" y="${contentTop}"/><a:ext cx="10668000" cy="${picH}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:ln w="6350"><a:solidFill><a:srgbClr val="${TH.line}"/></a:solidFill></a:ln></p:spPr>
          </p:pic>`);
      } else if (sl.table && Array.isArray(sl.table.headers) && sl.table.headers.length) {
        if (sl.lead) {
          shapes.push(makeTextShape(sid(), "LeadTbl", 762000, contentTop - 50000, 10668000, 340000,
            makePara(String(sl.lead), { sizePt: 12.5 * TH.bScale, bold: false, color: TH.text, align: "l", spaceAfter: 30 })
          ));
          contentTop += 300000;
        }
        const tblH = Math.max(1800000, 6100000 - contentTop);
        shapes.push(makeTableFrame(sid(), "Tabela", 762000, contentTop, 10668000, tblH, sl.table.headers, sl.table.rows || [], { compact: sl.table.compact, colWeights: sl.table.colWeights }));
      } else {
        const imgParsed = sl.imageDataUrl ? parseDataUrlImage(sl.imageDataUrl) : null;
        const textWidth = imgParsed ? 6100000 : 10668000;
        const textHeight = Math.max(1800000, 6150000 - contentTop);

        const paraParts = [];
        if (sl.lead) {
          paraParts.push(makePara(String(sl.lead), { sizePt: 15 * TH.bScale, bold: false, color: TH.text, align: "l", spaceAfter: 180 }));
        }
        if (Array.isArray(sl.blocks) && sl.blocks.length) {
          sl.blocks.forEach(bl => {
            if (bl.heading) {
              paraParts.push(makePara(String(bl.heading), { sizePt: 13.5 * TH.bScale, bold: true, color: TH.title, align: "l", spaceAfter: 40 }));
            }
            if (bl.meta) {
              paraParts.push(makePara(String(bl.meta), { sizePt: 10.5 * TH.bScale, bold: true, color: TH.muted, align: "l", spaceAfter: 50 }));
            }
            if (bl.body) {
              String(bl.body).split(/\r?\n/).filter(Boolean).forEach(line => {
                paraParts.push(makePara(line, { sizePt: 12 * TH.bScale, bold: false, color: TH.body, align: "l", spaceAfter: 90 }));
              });
            }
            if (Array.isArray(bl.bullets)) {
              bl.bullets.forEach(b => {
                paraParts.push(makePara(String(b), { sizePt: 12 * TH.bScale, color: TH.text, align: "l", bullet: true, spaceAfter: 70 }));
              });
            }
          });
        } else if (Array.isArray(sl.items) && sl.items.length) {
          const nLines = sl.items.reduce((n, it) => n + 1 + (Array.isArray(it?.sub) ? it.sub.length : 0), 0);
          // v177: letras maiores e espaço entre um tópico e outro (e entre o tópico e seus subtópicos)
          const base = (nLines > 14 ? 15 : nLines > 10 ? 17 : nLines > 7 ? 19 : 21) * TH.bScale;
          const gap = nLines > 14 ? 900 : nLines > 10 ? 1200 : 1600;
          sl.items.forEach((it, ii) => {
            const txt = String(it?.text ?? it ?? "").trim();
            if (txt) paraParts.push(makePara(txt, { sizePt: base, bold: false, color: TH.text, align: "l", bullet: true, spaceBefore: ii ? gap : 0, spaceAfter: 400 }));
            (Array.isArray(it?.sub) ? it.sub : []).forEach(sub => {
              if (String(sub || "").trim()) paraParts.push(makePara(String(sub).trim(), { sizePt: base * 0.86, color: TH.body, align: "l", bullet: true, level: 2, spaceAfter: 300 }));
            });
          });
        } else {
          const bullets = Array.isArray(sl.bullets) ? sl.bullets.filter(Boolean) : [];
          const bulletSize = (bullets.length > 8 ? 12.5 : 14.5) * TH.bScale;
          if (bullets.length) {
            bullets.forEach((b, bi) => {
              paraParts.push(makePara(
                sl.kind === "agenda" ? `${String((Number(sl.start) || 0) + bi + 1).padStart(2, "0")}.  ${b}` : b,
                { sizePt: bulletSize, bold: false, color: TH.text, align: "l", bullet: sl.kind !== "agenda", spaceAfter: 130 }
              ));
            });
          } else if (sl.subtitle && !sl.lead) {
            paraParts.push(makePara(sl.subtitle, { sizePt: 16 * TH.bScale, color: TH.text }));
          }
        }

        if (paraParts.length) {
          shapes.push(makeTextShape(sid(), "Conteudo", 762000, contentTop, textWidth, textHeight, paraParts.join("")));
        }

        if (imgParsed) {
          const iId = imgCounter++;
          const rId = `rId${nextRelNum++}`;
          const fname = `image${iId}.${imgParsed.ext}`;
          mediaFiles.push({ name: `ppt/media/${fname}`, data: imgParsed.buf, ext: imgParsed.ext });
          sRels.push(`<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${fname}"/>`);
          shapes.push(`
            <p:pic>
              <p:nvPicPr><p:cNvPr id="${sid()}" name="Imagem ${iId}"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr>
              <p:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>
              <p:spPr><a:xfrm><a:off x="7162800" y="${contentTop}"/><a:ext cx="4267200" cy="3600000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:ln w="6350"><a:solidFill><a:srgbClr val="${TH.line}"/></a:solidFill></a:ln></p:spPr>
            </p:pic>`);
        }
      }

      // Rodapé discreto em cinza com nome do projeto + Slide X / Y
      if (TH.footer && TH.rules) shapes.push(makeRect(sid(), "LinhaRodape", 762000, 6240000, 10668000, 9525, TH.line));
      if (TH.footer) shapes.push(makeTextShape(sid(), "RodapeLeft", 762000, 6310000, 7400000, 320000,
        makePara(footerBrand, { sizePt: 9.5, color: TH.muted, align: "l", spaceAfter: 0 })
      ));
      if (TH.numbers) shapes.push(makeTextShape(sid(), "RodapeRight", 8600000, 6310000, 2830000, 320000,
        makePara(`Slide ${sNum} / ${slides.length}`, { sizePt: 9.5, color: TH.muted, align: "right", spaceAfter: 0 })
      ));
    }

    const slideXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg><p:bgPr><a:solidFill><a:srgbClr val="${TH.bg}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
      ${shapes.join("\n")}
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sld>`;

    slideXmlFiles.push({ name: `ppt/slides/slide${sNum}.xml`, data: Buffer.from(slideXml, "utf8") });
    slideRelsFiles.push({
      name: `ppt/slides/_rels/slide${sNum}.xml.rels`,
      data: Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sRels.join("")}</Relationships>`, "utf8")
    });
  });

  const hasPng = mediaFiles.some(m => m.ext === "png");
  const hasJpg = mediaFiles.some(m => m.ext === "jpg");
  const nowIso = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  const deckTitle = String(spec.title || slides[0]?.title || "Apresentação Ziza").trim();

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${hasPng ? '<Default Extension="png" ContentType="image/png"/>' : ""}
  ${hasJpg ? '<Default Extension="jpg" ContentType="image/jpeg"/>' : ""}
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
  <Override PartName="/ppt/presProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presProps+xml"/>
  <Override PartName="/ppt/viewProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.viewProps+xml"/>
  <Override PartName="/ppt/tableStyles.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.tableStyles+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
  ${slides.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join("\n  ")}
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`;

  const presPropsRelId = `rId${slides.length + 2}`;
  const viewPropsRelId = `rId${slides.length + 3}`;
  const tableStylesRelId = `rId${slides.length + 4}`;
  const presRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>
  ${slides.map((_, i) => `<Relationship Id="rId${i + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`).join("\n  ")}
  <Relationship Id="${presPropsRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/presProps" Target="presProps.xml"/>
  <Relationship Id="${viewPropsRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/viewProps" Target="viewProps.xml"/>
  <Relationship Id="${tableStylesRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/tableStyles" Target="tableStyles.xml"/>
</Relationships>`;

  const presXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" saveSubsetFonts="1">
  <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
  <p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`).join("")}</p:sldIdLst>
  <p:sldSz cx="${W}" cy="${H}"/>
  <p:notesSz cx="6858000" cy="9144000"/>
  <p:defaultTextStyle>
    <a:defPPr><a:defRPr lang="pt-BR"/></a:defPPr>
    <a:lvl1pPr marL="0" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:defRPr sz="1800" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl1pPr>
  </p:defaultTextStyle>
</p:presentation>`;

  const presPropsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentationPr xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"/>`;

  const viewPropsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:viewPr xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:normalViewPr><p:restoredLeft sz="15620"/><p:restoredTop sz="94660"/></p:normalViewPr>
  <p:slideViewPr><p:cSldViewPr><p:cViewPr varScale="1"><p:scale><a:sx n="100" d="100"/><a:sy n="100" d="100"/></p:scale><p:origin x="0" y="0"/></p:cViewPr></p:cSldViewPr></p:slideViewPr>
</p:viewPr>`;

  const tableStylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:tblStyleLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>`;

  const corePropsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>${xmlEsc(deckTitle)}</dc:title>
  <dc:creator>Ziza</dc:creator>
  <cp:lastModifiedBy>Ziza</cp:lastModifiedBy>
  <dcterms:created xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:modified>
</cp:coreProperties>`;

  const appPropsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
  <Application>Ziza</Application>
  <PresentationFormat>Widescreen</PresentationFormat>
  <Slides>${slides.length}</Slides>
  <Notes>0</Notes>
  <HiddenSlides>0</HiddenSlides>
</Properties>`;

  const slideMasterXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
    </p:spTree>
  </p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
  <p:txStyles>
    <p:titleStyle><a:lvl1pPr algn="l"><a:defRPr sz="3200" b="1"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="Arial"/></a:defRPr></a:lvl1pPr></p:titleStyle>
    <p:bodyStyle><a:lvl1pPr algn="l"><a:defRPr sz="1800"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="Arial"/></a:defRPr></a:lvl1pPr></p:bodyStyle>
    <p:otherStyle><a:defPPr><a:defRPr lang="pt-BR"/></a:defPPr><a:lvl1pPr algn="l"><a:defRPr sz="1400"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="Arial"/></a:defRPr></a:lvl1pPr></p:otherStyle>
  </p:txStyles>
</p:sldMaster>`;

  const slideMasterRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>
</Relationships>`;

  const slideLayoutXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1">
  <p:cSld name="Blank">
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sldLayout>`;

  const slideLayoutRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`;

  const themeXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="MyPlanClean">
  <a:themeElements>
    <a:clrScheme name="Clean">
      <a:dk1><a:srgbClr val="111111"/></a:dk1>
      <a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="334155"/></a:dk2>
      <a:lt2><a:srgbClr val="F8FAFC"/></a:lt2>
      <a:accent1><a:srgbClr val="2563EB"/></a:accent1>
      <a:accent2><a:srgbClr val="0284C7"/></a:accent2>
      <a:accent3><a:srgbClr val="10B981"/></a:accent3>
      <a:accent4><a:srgbClr val="F59E0B"/></a:accent4>
      <a:accent5><a:srgbClr val="7C3AED"/></a:accent5>
      <a:accent6><a:srgbClr val="64748B"/></a:accent6>
      <a:hlink><a:srgbClr val="2563EB"/></a:hlink>
      <a:folHlink><a:srgbClr val="7C3AED"/></a:folHlink>
    </a:clrScheme>
    <a:fontScheme name="Clean">
      <a:majorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont>
      <a:minorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont>
    </a:fontScheme>
    <a:fmtScheme name="Clean">
      <a:fillStyleLst>
        <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
        <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
        <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
      </a:fillStyleLst>
      <a:lnStyleLst>
        <a:ln w="6350" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>
        <a:ln w="12700" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>
        <a:ln w="19050" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>
      </a:lnStyleLst>
      <a:effectStyleLst>
        <a:effectStyle><a:effectLst/></a:effectStyle>
        <a:effectStyle><a:effectLst/></a:effectStyle>
        <a:effectStyle><a:effectLst/></a:effectStyle>
      </a:effectStyleLst>
      <a:bgFillStyleLst>
        <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
        <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
        <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
      </a:bgFillStyleLst>
    </a:fmtScheme>
  </a:themeElements>
  <a:objectDefaults/>
  <a:extraClrSchemeLst/>
</a:theme>`;

  const zipEntries = [
    { name: "[Content_Types].xml", data: Buffer.from(contentTypesXml, "utf8") },
    { name: "_rels/.rels", data: Buffer.from(rootRelsXml, "utf8") },
    { name: "docProps/core.xml", data: Buffer.from(corePropsXml, "utf8") },
    { name: "docProps/app.xml", data: Buffer.from(appPropsXml, "utf8") },
    { name: "ppt/_rels/presentation.xml.rels", data: Buffer.from(presRelsXml, "utf8") },
    { name: "ppt/presentation.xml", data: Buffer.from(presXml, "utf8") },
    { name: "ppt/presProps.xml", data: Buffer.from(presPropsXml, "utf8") },
    { name: "ppt/viewProps.xml", data: Buffer.from(viewPropsXml, "utf8") },
    { name: "ppt/tableStyles.xml", data: Buffer.from(tableStylesXml, "utf8") },
    { name: "ppt/slideMasters/slideMaster1.xml", data: Buffer.from(slideMasterXml, "utf8") },
    { name: "ppt/slideMasters/_rels/slideMaster1.xml.rels", data: Buffer.from(slideMasterRelsXml, "utf8") },
    { name: "ppt/slideLayouts/slideLayout1.xml", data: Buffer.from(slideLayoutXml, "utf8") },
    { name: "ppt/slideLayouts/_rels/slideLayout1.xml.rels", data: Buffer.from(slideLayoutRelsXml, "utf8") },
    { name: "ppt/theme/theme1.xml", data: Buffer.from(themeXml, "utf8") },
    ...slideXmlFiles,
    ...slideRelsFiles,
    ...mediaFiles.map(m => ({ name: m.name, data: m.data }))
  ];
  return { buffer: buildZipBuffer(zipEntries), slidesCount: slides.length };
}


/* ==========================================================================
   3. LEITOR DE TEXTO OOXML (.docx/.pptx/.xlsx) — v219 (A-19)
   Lê as entradas pelo Central Directory do ZIP (tamanhos e offsets reais),
   então funciona também com arquivos gravados em streaming (bit 0x08 / Data
   Descriptor) pelo Google Docs e LibreOffice. Limites anti zip-bomb.
   ========================================================================== */
const zlib = require("node:zlib");

const OOXML_TEXT_PART = /(word\/document|word\/footnotes|ppt\/slides\/slide\d*|ppt\/notesSlides\/notesSlide\d*|xl\/sharedStrings|xl\/worksheets\/sheet\d*)\.xml$/i;

function listZipEntries(buf, { maxEntries = 4000 } = {}) {
  if (!Buffer.isBuffer(buf) || buf.length < 22) return [];
  // End Of Central Directory: assinatura 0x06054b50 nos últimos 64 KB + 22 bytes
  const minPos = Math.max(0, buf.length - 65557);
  let eocd = -1;
  for (let i = buf.length - 22; i >= minPos; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  const entries = [];
  if (eocd >= 0) {
    const count = buf.readUInt16LE(eocd + 10);
    let pos = buf.readUInt32LE(eocd + 16);
    for (let n = 0; n < count && n < maxEntries && pos + 46 <= buf.length; n++) {
      if (buf.readUInt32LE(pos) !== 0x02014b50) break;
      const flags = buf.readUInt16LE(pos + 8);
      const method = buf.readUInt16LE(pos + 10);
      const compSize = buf.readUInt32LE(pos + 20);
      const size = buf.readUInt32LE(pos + 24);
      const nameLen = buf.readUInt16LE(pos + 28);
      const extraLen = buf.readUInt16LE(pos + 30);
      const commentLen = buf.readUInt16LE(pos + 32);
      const localOffset = buf.readUInt32LE(pos + 42);
      const name = buf.toString("utf8", pos + 46, pos + 46 + nameLen);
      entries.push({ name, method, flags, compSize, size, localOffset });
      pos += 46 + nameLen + extraLen + commentLen;
    }
    if (entries.length) return entries;
  }
  // Sem Central Directory legível (arquivo truncado): varre os cabeçalhos locais
  let pos = 0;
  while (pos + 30 <= buf.length && entries.length < maxEntries) {
    if (buf.readUInt32LE(pos) !== 0x04034b50) break;
    const flags = buf.readUInt16LE(pos + 6);
    const method = buf.readUInt16LE(pos + 8);
    const compSize = buf.readUInt32LE(pos + 18);
    const size = buf.readUInt32LE(pos + 22);
    const nameLen = buf.readUInt16LE(pos + 26);
    const extraLen = buf.readUInt16LE(pos + 28);
    const name = buf.toString("utf8", pos + 30, pos + 30 + nameLen);
    if ((flags & 0x08) && compSize === 0) break; // tamanho só no Data Descriptor
    entries.push({ name, method, flags, compSize, size, localOffset: pos });
    pos += 30 + nameLen + extraLen + compSize;
  }
  return entries;
}

function readZipEntry(buf, entry, maxOut) {
  const lo = entry.localOffset;
  if (lo + 30 > buf.length || buf.readUInt32LE(lo) !== 0x04034b50) return null;
  if (entry.compSize === 0xffffffff || entry.size === 0xffffffff) return null; // ZIP64: fora do escopo
  const nameLen = buf.readUInt16LE(lo + 26);
  const extraLen = buf.readUInt16LE(lo + 28);
  const start = lo + 30 + nameLen + extraLen;
  const end = start + entry.compSize;
  if (end > buf.length) return null;
  const raw = buf.subarray(start, end);
  if (entry.method === 0) return raw.subarray(0, maxOut);
  if (entry.method === 8) return zlib.inflateRawSync(raw, { maxOutputLength: maxOut });
  return null;
}

function ooxmlXmlToText(xml) {
  return String(xml || "")
    .replace(/<\/(w:p|a:p|row|si|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Texto dos XMLs principais de .docx/.xlsx/.pptx (sem dependências). */
function extractOoxmlText(buf, opts = {}) {
  const maxChars = typeof opts === "number" ? opts : (opts.maxChars || 28000);
  const maxXmlEntries = opts.maxXmlEntries || 60;
  const maxEntryRaw = opts.maxEntryRaw || 4 * 1024 * 1024;
  const maxEntryOut = opts.maxEntryOut || 2 * 1024 * 1024;
  const maxTotalOut = opts.maxTotalOut || 6 * 1024 * 1024;
  try {
    const order = name => {
      const m = name.match(/(\d+)\.xml$/i);
      return m ? Number(m[1]) : 0;
    };
    const wanted = listZipEntries(buf)
      .filter(e => OOXML_TEXT_PART.test(e.name) && e.compSize > 0 && e.compSize <= maxEntryRaw)
      .sort((a, b) => {
        const pa = a.name.replace(/\d*\.xml$/i, ""), pb = b.name.replace(/\d*\.xml$/i, "");
        return pa === pb ? order(a.name) - order(b.name) : 0;
      })
      .slice(0, maxXmlEntries);
    const texts = [];
    let total = 0;
    for (const e of wanted) {
      if (total >= maxTotalOut) break;
      let out = null;
      try { out = readZipEntry(buf, e, Math.min(maxEntryOut, maxTotalOut - total)); } catch { out = null; }
      if (!out || !out.length) continue;
      total += out.length;
      const cleaned = ooxmlXmlToText(out.toString("utf8"));
      if (cleaned) texts.push(cleaned);
    }
    return texts.join("\n\n").slice(0, maxChars);
  } catch {
    return "";
  }
}

module.exports = { buildDocxBuffer, buildPptxBuffer, extractOoxmlText, listZipEntries };
