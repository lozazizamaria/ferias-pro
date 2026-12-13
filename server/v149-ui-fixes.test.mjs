/* ==========================================================================
   v149 — Ajustes de idioma, gerador de senha forte e prévia do WhatsApp:
   · os textos novos existem nos 7 idiomas (chaves aninhadas);
   · o gerador de senha está em cadastro, redefinição e troca de senha;
   · a imagem de compartilhamento é um PNG 1200×630 e o HTML a declara;
   · o rodapé nasce em português e o cache está em v149.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const LOCALES = ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"];
const get = (obj, dotted) => dotted.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);

test("textos novos (menu, Ata, senha) existem nos 7 idiomas", () => {
  const keys = ["nav.aiPlanTitle", "nav.newMinuteTitle", "pwgen.button", "pwgen.copy", "pwgen.copied", "pwgen.hint",
    "pwgen.rLen", "pwgen.rUpper", "pwgen.rLower", "pwgen.rNumber", "pwgen.rSpecial"];
  for (const l of LOCALES) {
    const j = JSON.parse(read(`app/locales/${l}.json`));
    for (const k of keys) assert.ok(String(get(j, k) || "").trim(), `${l}: ${k}`);
  }
});

test("gerador de senha: presente nos 3 formulários e fora da tela de login", () => {
  const html = read("app/index.html");
  for (const target of ["authPassword", "resetNewPassword|resetConfirmPassword", "prof-newPassword|prof-confirmPassword"]) {
    assert.ok(html.includes(`data-pw-gen="${target}"`), target);
  }
  assert.ok(html.includes(`data-pw-gen="authPassword" hidden`));
  const js = read("app/app.js");
  assert.ok(js.includes("function generateStrongPassword"));
  assert.ok(js.includes("crypto.getRandomValues"));
});

test("prévia do WhatsApp: og:image 1200x630 PNG declarada no HTML", () => {
  const html = read("app/index.html");
  assert.match(html, /property="og:image" content="https:\/\/zizaplan\.com\/icons\/og-image\.png\?v=\d+"/);
  assert.ok(html.includes('name="twitter:card" content="summary_large_image"'));
  const png = fs.readFileSync(path.join(ROOT, "app/icons/og-image.png"));
  assert.equal(png.readUInt32BE(0), 0x89504e47, "assinatura PNG");
  assert.equal(png.readUInt32BE(16), 1200, "largura");
  assert.equal(png.readUInt32BE(20), 630, "altura");
});

test("rodapé nasce em português e cache/versão consistentes", () => {
  const html = read("app/index.html");
  assert.ok(html.includes('data-lang-native data-i18n-skip>Português</span>'));
  assert.ok(!html.includes('data-lang-native>English</span>'));
  const pkg = JSON.parse(read("package.json"));
  const v = pkg.version.split(".")[0];
  assert.ok(Number(v) >= 150);
  assert.ok(read("app/sw.js").includes(`const CACHE = "my-plan-v${v}"`));
  assert.ok(read("app/shared-utils.js").includes(`APP_ASSET_VER = "${v}"`));
  assert.ok(html.includes(`?v=${v}`));
});
