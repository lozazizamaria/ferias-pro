import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = p => fs.readFileSync(path.join(root, p), "utf8");

test("v169: aviso de instalar é direto — só botão Baixar e X, sem textos explicativos", () => {
  const app = read("app/app.js");
  const fn = app.slice(app.indexOf("/* ---------- PWA INSTALL POP-UP"), app.indexOf("/* ---------- AUTH, SENHA FORTE"));
  assert.ok(fn.includes("async function runPwaInstall()"));
  assert.ok(fn.includes("!deferredInstallPrompt) return;"), "só aparece quando o navegador deixa instalar direto");
  assert.ok(fn.includes("await promptEv.prompt()"));
  const html = read("app/index.html");
  const banner = html.slice(html.indexOf('<div id="pwaInstallBanner"'), html.indexOf("<!-- MODAL EDITAR / NOVO CARTÃO PESSOAL"));
  assert.ok(banner.includes('id="btnPwaInstall"') && banner.includes('data-i18n="pwa.get"') && banner.includes('id="btnPwaDismiss"'));
  assert.ok(!banner.includes("pwaHowTo") && !banner.includes("pwaPromptDesc"), "sem textos explicativos no aviso");
  assert.ok(read("app/ai-chat.css").includes("#pwaInstallBanner:not([hidden])) .zc-fab"));
  assert.ok(read("app/styles.css").includes(".pwa-mini .pwa-banner-inner { flex-wrap: nowrap"));
});

test("v169: textos do aviso nos 7 idiomas", () => {
  for (const l of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const j = JSON.parse(read(`app/locales/${l}.json`));
    for (const k of ["miniTitle", "get", "later", "howAndroid", "howIos", "howDesktop"]) assert.ok(j.pwa[k], `${l}.pwa.${k}`);
  }
});
