"use strict";
/* ============================================================================
   Ziza — Kit de identidade visual para download (Super Admin) — v208
   Gera um ZIP com: vetores (SVG), PNGs em alta resolução (16 a 1024 px e
   prévias de link até 2400×1260), favicon.ico multi-tamanho, cores em
   JSON/CSS, textos da marca e um LEIA-ME. Sem dependências npm: o ZIP e o
   ICO são montados aqui com node:zlib.
   ============================================================================ */
const zlib = require("node:zlib");
const BrandIcon = require("./brand-icon");

/* ---------- CRC-32 e ZIP (método 8 = deflate) ---------- */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function dosDateTime(d) {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time, date };
}

/** entries: [{ name, data: Buffer|string }] → Buffer do arquivo .zip */
function makeZip(entries) {
  const now = dosDateTime(new Date());
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, "utf8");
    const raw = Buffer.isBuffer(e.data) ? e.data : Buffer.from(String(e.data), "utf8");
    const comp = zlib.deflateRawSync(raw, { level: 9 });
    const crc = crc32(raw);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0x0800, 6); // nomes em UTF-8
    lh.writeUInt16LE(8, 8);
    lh.writeUInt16LE(now.time, 10);
    lh.writeUInt16LE(now.date, 12);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(comp.length, 18);
    lh.writeUInt32LE(raw.length, 22);
    lh.writeUInt16LE(name.length, 26);
    lh.writeUInt16LE(0, 28);
    locals.push(lh, name, comp);

    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(8, 10);
    ch.writeUInt16LE(now.time, 12);
    ch.writeUInt16LE(now.date, 14);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(raw.length, 24);
    ch.writeUInt16LE(name.length, 28);
    ch.writeUInt16LE(0, 30);
    ch.writeUInt16LE(0, 32);
    ch.writeUInt16LE(0, 34);
    ch.writeUInt16LE(0, 36);
    ch.writeUInt32LE(0, 38);
    ch.writeUInt32LE(offset, 42);
    centrals.push(ch, name);
    offset += 30 + name.length + comp.length;
  }
  const cdSize = centrals.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cdSize, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat([...locals, ...centrals, end]);
}

/* ---------- ICO (PNG dentro do ICO, formato Windows Vista+) ---------- */
/** images: [{ size, png }] → Buffer do favicon.ico */
function buildIco(images) {
  const list = images.slice().sort((a, b) => a.size - b.size);
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(list.length, 4);
  const dir = Buffer.alloc(16 * list.length);
  let offset = 6 + dir.length;
  const bodies = [];
  list.forEach((img, i) => {
    const o = i * 16;
    const dim = img.size >= 256 ? 0 : img.size;
    dir.writeUInt8(dim, o);
    dir.writeUInt8(dim, o + 1);
    dir.writeUInt8(0, o + 2);
    dir.writeUInt8(0, o + 3);
    dir.writeUInt16LE(1, o + 4);
    dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(img.png.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += img.png.length;
    bodies.push(img.png);
  });
  return Buffer.concat([header, dir, ...bodies]);
}

/* ---------- Kit ---------- */
const ICON_SIZES = [16, 32, 48, 64, 96, 128, 192, 256, 384, 512, 1024];
const MASKABLE_SIZES = [192, 512, 1024];
const SHARE_PREVIEWS = [{ w: 1200, h: 630 }, { w: 2400, h: 1260 }];
const ICO_SIZES = [16, 32, 48, 256];

/** Monta o ZIP do kit. Lança erro se o servidor não tem o conversor (rsvg-convert). */
function buildKitZip(dataDir, { by = "" } = {}) {
  if (!BrandIcon.hasRsvg()) {
    const err = new Error("Este servidor não tem o conversor de imagens (rsvg-convert). Não é possível gerar o kit em alta resolução.");
    err.code = "NO_RSVG";
    throw err;
  }
  const meta = BrandIcon.readMeta(dataDir);
  const share = BrandIcon.readShare(dataDir);
  const { colors, uri } = BrandIcon.shareSource(dataDir);
  const isUpload = meta?.mode === "upload" && !!uri;
  const iconSource = isUpload ? BrandIcon.wrapPngSvg(uri, { rounded: false }) : BrandIcon.iconSvg(colors);
  const maskSource = isUpload ? BrandIcon.wrapPngSvg(uri, { rounded: false }) : BrandIcon.maskableSvg(colors);
  const appleSource = isUpload ? BrandIcon.wrapPngSvg(uri, { rounded: false }) : BrandIcon.appleSvg(colors);
  const render = (svg, w, h) => {
    const png = BrandIcon.rasterize(svg, w, h);
    if (!png) throw new Error(`Falha ao gerar a imagem ${w}×${h}.`);
    return png;
  };

  const files = [];
  const add = (name, data) => files.push({ name, data });

  // Vetores
  add("svg/icone-app.svg", iconSource);
  add("svg/icone-maskable.svg", maskSource);
  add("svg/icone-iphone.svg", appleSource);
  add("svg/simbolo-fundo-escuro.svg", BrandIcon.symbolSvg(colors, "white"));
  add("svg/simbolo-fundo-claro.svg", BrandIcon.symbolSvg(colors, "color"));
  add("svg/logotipo-horizontal.svg", BrandIcon.logoHorizontalSvg(colors));
  add("svg/previa-link-pt-BR.svg", BrandIcon.ogSvg(colors, uri, share.pt));
  add("svg/previa-link-en-US.svg", BrandIcon.ogSvg(colors, uri, share.en));

  // PNG em alta resolução
  const icon256 = [];
  for (const s of ICON_SIZES) {
    const png = render(iconSource, s, s);
    add(`png/icone-${s}x${s}.png`, png);
    if (ICO_SIZES.includes(s)) icon256.push({ size: s, png });
  }
  for (const s of MASKABLE_SIZES) add(`png/icone-maskable-${s}x${s}.png`, render(maskSource, s, s));
  add("png/icone-iphone-180x180.png", render(appleSource, 180, 180));
  add("png/icone-iphone-360x360.png", render(appleSource, 360, 360));
  for (const p of SHARE_PREVIEWS) {
    add(`png/previa-link-pt-BR-${p.w}x${p.h}.png`, render(BrandIcon.ogSvg(colors, uri, share.pt), p.w, p.h));
    add(`png/previa-link-en-US-${p.w}x${p.h}.png`, render(BrandIcon.ogSvg(colors, uri, share.en), p.w, p.h));
  }
  add("png/logotipo-horizontal-1320x384.png", render(BrandIcon.logoHorizontalSvg(colors), 1320, 384));
  add("png/simbolo-fundo-escuro-1024x1024.png", render(BrandIcon.symbolSvg(colors, "white"), 1024, 1024));
  add("png/simbolo-fundo-claro-1024x1024.png", render(BrandIcon.symbolSvg(colors, "color"), 1024, 1024));

  // Favicon
  add("favicon/favicon.ico", buildIco(icon256));
  add("favicon/favicon-16x16.png", render(iconSource, 16, 16));
  add("favicon/favicon-32x32.png", render(iconSource, 32, 32));
  add("favicon/apple-touch-icon.png", render(appleSource, 180, 180));

  // Identidade (textos e cores)
  const hex = colors;
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(", ");
  const palette = {
    principal_inicio: hex.from, principal_fim: hex.to, destaque: hex.accent,
    fundo_app_claro: "#ffffff", fundo_app_escuro: "#050c19", texto_claro: "#ffffff"
  };
  add("identidade/cores.json", JSON.stringify({
    nome: "Ziza", paleta: palette,
    rgb: { principal_inicio: rgb(hex.from), principal_fim: rgb(hex.to), destaque: rgb(hex.accent) }
  }, null, 2));
  add("identidade/cores.css", [
    ":root {",
    `  --marca-inicio: ${hex.from};`,
    `  --marca-fim: ${hex.to};`,
    `  --marca-destaque: ${hex.accent};`,
    "  --marca-gradiente: linear-gradient(135deg, var(--marca-inicio), var(--marca-fim));",
    "}", ""
  ].join("\n"));
  add("identidade/marca.json", JSON.stringify({
    nome: "Ziza",
    site: BrandIcon.SITE_ORIGIN,
    dominio: share.pt.domain,
    fonte_do_app: "Outfit (Google Fonts)",
    textos: { "pt-BR": share.pt, "en-US": share.en },
    cores: palette
  }, null, 2));
  add("identidade/cabecalho-do-site.html", [
    `<link rel="icon" href="favicon/favicon.ico" sizes="any">`,
    `<link rel="icon" type="image/svg+xml" href="svg/icone-app.svg">`,
    `<link rel="apple-touch-icon" href="favicon/apple-touch-icon.png">`,
    `<meta name="theme-color" content="${hex.from}">`,
    `<meta property="og:image" content="https://SEU-SITE/caminho/previa-link-pt-BR-1200x630.png">`,
    ""
  ].join("\n"));
  add("identidade/manifest-icones.json", JSON.stringify({
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" }
    ]
  }, null, 2));

  add("LEIA-ME.txt", [
    "KIT DE IDENTIDADE VISUAL — ZIZA",
    `Gerado em ${new Date().toISOString()}`,
    "",
    "Pastas:",
    "  svg/         vetores (escaláveis, use para impressão e materiais grandes)",
    "  png/         imagens em alta resolução (ícones de 16 a 1024 px, prévias de link 1200×630 e 2400×1260)",
    "  favicon/     favicon.ico (16, 32, 48 e 256 px) e PNGs do navegador",
    "  identidade/  cores (JSON e CSS), textos da marca em pt-BR e en-US, trechos de HTML e manifest",
    "",
    "Prévias de link: use as imagens 'previa-link-pt-BR' e 'previa-link-en-US' para WhatsApp, redes e buscadores.",
    "Logotipo horizontal: o nome 'Ziza' usa a fonte do sistema (Outfit ou similar). Para logotipo final, abra o SVG no editor e converta o texto em curvas.",
    "Os textos da prévia e as cores vêm do painel Super Admin > Ícone do app.",
    ""
  ].join("\n"));

  const zip = makeZip(files);
  return { zip, count: files.length, by: String(by || "") };
}

module.exports = { makeZip, crc32, buildIco, buildKitZip, ICON_SIZES, MASKABLE_SIZES };
