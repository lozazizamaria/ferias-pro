// v208 — prévia de links editável (pt-BR/en-US), injeção no HTML, kit de identidade (ZIP/ICO)
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const BrandIcon = require("./brand-icon.js");
const BrandKit = require("./brand-kit.js");

const tmpData = () => fs.mkdtempSync(path.join(os.tmpdir(), "ziza-v208-"));

test("textos da prévia: limites, escape e padrão por idioma", () => {
  const t = BrandIcon.shareText({ title: "  Olá\n\tmundo  ", brand: "", domain: "x".repeat(200) }, "pt");
  assert.equal(t.title, "Olá mundo");
  assert.equal(t.brand, BrandIcon.SHARE_DEFAULTS.pt.brand, "campo vazio volta ao padrão do idioma");
  assert.equal(t.domain.length, BrandIcon.SHARE_LIMITS.domain);
  const en = BrandIcon.shareText({}, "en");
  assert.equal(en.tagline2, BrandIcon.SHARE_DEFAULTS.en.tagline2);
});

test("ogSvg usa os textos e escapa HTML", () => {
  const svg = BrandIcon.ogSvg(BrandIcon.normalizeColors({ preset: "grafite" }), undefined, { brand: "<b>&Z</b>", tagline1: "A", tagline2: "B", domain: "d.com" });
  assert.ok(svg.includes("&lt;b&gt;&amp;Z&lt;/b&gt;"));
  assert.ok(!svg.includes("<b>&Z"));
  assert.match(svg, /width="1200" height="630"/);
});

test("localizeShareHtml injeta título, descrição, idioma e verificação do Google", () => {
  const dataDir = tmpData();
  BrandIcon.saveShare(dataDir, { pt: { title: "Título PT $& $1" }, en: { title: "EN title" } }, { by: "t" });
  const html = fs.readFileSync(path.join(process.cwd(), "app", "index.html"), "utf8");
  const pt = BrandIcon.localizeShareHtml(html, { lang: "pt", dataDir, verification: "abc123" });
  assert.ok(pt.includes('property="og:title" content="Título PT $&amp; $1"'), "substituto de texto preserva $");
  assert.ok(pt.includes('property="og:locale" content="pt_BR"'));
  assert.ok(pt.includes('name="google-site-verification" content="abc123"'));
  const en = BrandIcon.localizeShareHtml(html, { lang: "en", dataDir });
  assert.ok(en.includes('property="og:title" content="EN title"'));
  assert.ok(en.includes('property="og:locale" content="en_US"'));
  assert.ok(!en.includes("google-site-verification"));
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test("reset do ícone mantém os textos da prévia", () => {
  const dataDir = tmpData();
  BrandIcon.saveShare(dataDir, { pt: { brand: "Marca X" } }, { by: "t" });
  const r = BrandIcon.resetBrand(dataDir);
  assert.equal(r.shareKept, true);
  assert.equal(BrandIcon.readShare(dataDir).pt.brand, "Marca X");
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test("CRC-32 confere com o vetor de referência", () => {
  assert.equal(BrandKit.crc32(Buffer.from("123456789")), 0xcbf43926);
});

test("ZIP gerado tem assinaturas e contagem de entradas corretas", () => {
  const zip = BrandKit.makeZip([{ name: "a.txt", data: "olá" }, { name: "pasta/b.bin", data: Buffer.alloc(1000, 7) }]);
  assert.equal(zip.readUInt32LE(0), 0x04034b50, "assinatura local");
  const eocd = zip.length - 22;
  assert.equal(zip.readUInt32LE(eocd), 0x06054b50, "fim do diretório central");
  assert.equal(zip.readUInt16LE(eocd + 10), 2, "duas entradas");
});

test("ICO tem cabeçalho e uma entrada por tamanho", () => {
  const png = Buffer.from("89504e470d0a1a0a0000000d", "hex");
  const ico = BrandKit.buildIco([{ size: 256, png }, { size: 16, png }]);
  assert.equal(ico.readUInt16LE(2), 1, "tipo ICO");
  assert.equal(ico.readUInt16LE(4), 2, "duas imagens");
  assert.equal(ico.readUInt8(6), 16, "primeira entrada ordenada (16 px)");
  assert.equal(ico.readUInt8(22), 0, "256 px é gravado como 0");
});

test("rotas do Super Admin para prévia e kit existem no servidor", () => {
  const src = fs.readFileSync(path.join(process.cwd(), "server", "server.js"), "utf8");
  assert.ok(src.includes('pathname === "/api/admin/brand-share"'));
  assert.ok(src.includes('pathname === "/api/admin/brand-kit"'));
  assert.ok(src.includes("translateBrandShareToEnglish"));
  assert.ok(src.includes("BrandIcon.localizeShareHtml"));
});
