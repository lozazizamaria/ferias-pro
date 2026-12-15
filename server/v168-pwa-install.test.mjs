import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = p => fs.readFileSync(path.join(root, p), "utf8");

test("v170: aviso de instalar direto (Instalar · Agora não) e volta a cada abertura do app", () => {
  const app = read("app/app.js");
  const fn = app.slice(app.indexOf("/* ---------- PWA INSTALL POP-UP"), app.indexOf("/* ---------- AUTH, SENHA FORTE"));
  assert.ok(fn.includes("async function runPwaInstall()"));
  assert.ok(fn.includes("await ev.prompt()"));
  assert.ok(!fn.includes("localStorage.setItem(PWA_DISMISS_KEY"), "Agora não não pode esconder o aviso nas próximas aberturas");
  assert.ok(fn.includes("closedNow = true"), "Agora não fecha só nesta abertura");
  assert.ok(!fn.includes("pwaHowTo"), "sem passo a passo no aviso");
  const html = read("app/index.html");
  const banner = html.slice(html.indexOf('<div id="pwaInstallBanner"'), html.indexOf("<!-- MODAL EDITAR / NOVO CARTÃO PESSOAL"));
  assert.ok(banner.includes('id="btnPwaInstall"') && banner.includes('data-i18n="pwa.install"') && banner.includes('id="btnPwaDismiss"') && banner.includes('data-i18n="pwa.title"'));
  assert.ok(!banner.includes("pwaHowTo"));
  assert.ok(read("app/ai-chat.css").includes("#pwaInstallBanner:not([hidden])) .zc-fab"));
});

test("v170: textos do aviso nos 7 idiomas", () => {
  for (const l of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const j = JSON.parse(read(`app/locales/${l}.json`));
    for (const k of ["title", "desc", "descDesktop", "install", "later", "tipIos", "tipAndroid", "tipDesktop"]) assert.ok(j.pwa[k], `${l}.pwa.${k}`);
  }
});
