import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = p => fs.readFileSync(path.join(root, p), "utf8");

test("v168: banner de instalação sempre tem botão de ação", () => {
  const app = read("app/app.js");
  const fn = app.slice(app.indexOf("/* ---------- PWA INSTALL POP-UP"), app.indexOf("/* ---------- AUTH, SENHA FORTE"));
  assert.ok(fn.includes("function setPwaPrimary(mode)"));
  assert.ok(!/btnPwaInstall"\)\.hidden = true/.test(fn), "o botão principal não pode ser escondido");
  assert.ok(fn.includes('setPwaPrimary(deferredInstallPrompt ? "install" : "ok")'), "passo a passo termina com Entendi");
  assert.ok(fn.includes('setPwaPrimary("install")'), "convite que chega depois volta a ser Instalar");
  for (const k of ["howDesktop", "howEdge", "howUnsupported", "descDesktop", "gotIt"]) assert.ok(fn.includes(`"${k}"`), k);
  assert.ok(read("app/ai-chat.css").includes("#pwaInstallBanner:not([hidden])) .zc-fab"));
  assert.ok(read("app/styles.css").includes(".pwa-banner .pwa-btns { width: 100%"));
});

test("v168: textos do banner nos 7 idiomas", () => {
  for (const l of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const p = JSON.parse(read(`app/locales/${l}.json`)).pwa;
    for (const k of ["gotIt", "descDesktop", "howInApp", "howEdge", "howUnsupported", "howDesktop", "install", "howBtn"]) assert.ok(p[k], `${l}.${k}`);
  }
});
