/* ==========================================================================
   v117 — Sidebar desktop: rodapé em 3 linhas, menu "+ Criar" e popover "..."
   com as preferências. Somente >= 1024px; mobile intacto.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const DS = require("../app/desktop-sidebar.js");
const Resolver = require("../app/user-identity-resolver.js");
const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), "utf8");
const get = (o, k) => k.split(".").reduce((c, p) => (c && typeof c === "object" ? c[p] : undefined), o);

test("popover '...': top 12px, ao lado da sidebar (esquerda e direita), 290px", () => {
  const left = DS.computeMorePosition({ left: 0, right: 254 }, "left", 1440);
  assert.deepEqual(left, { top: 12, left: 262, width: 290 });

  const right = DS.computeMorePosition({ left: 1186, right: 1440 }, "right", 1440);
  assert.deepEqual(right, { top: 12, right: 262, width: 290 });

  // sidebar recolhida à direita (68px) em 1366px
  assert.equal(DS.computeMorePosition({ left: 1298, right: 1366 }, "right", 1366).right, 76);
  assert.equal(DS.POP_W, 290);
  assert.equal(DS.DESK_MIN, 1024);
});

test("menu '+ Criar': alinhado ao botão e preso à viewport", () => {
  const p = DS.computeCreatePosition({ left: 0, right: 254 }, { top: 820, bottom: 854 }, "left", 1440, 900, 208);
  assert.equal(p.left, 262);
  assert.equal(p.top, 854 - 208);
  // nunca passa do topo nem do rodapé
  assert.equal(DS.computeCreatePosition({ right: 254 }, { top: 40, bottom: 60 }, "left", 1440, 900, 400).top, 12);
  assert.equal(DS.computeCreatePosition({ right: 254 }, { top: 880, bottom: 1000 }, "left", 1440, 900, 200).top, 900 - 200 - 12);
});

test("nickname resolvido pelo resolvedor unificado + iniciais", () => {
  const withNick = { id: "u1", name: "Adelphi Loza", nickname: "PER", email: "per@example.test" };
  assert.equal(DS.resolveSelfNickname(withNick, Resolver), "PER");
  assert.equal(DS.initialsOf("PER"), "PE");

  const noNick = { id: "u2", name: "Maria Souza", nickname: "", displayName: "Maria Souza", email: "maria@example.test" };
  assert.equal(DS.resolveSelfNickname(noNick, Resolver), "Maria Souza");
  assert.equal(DS.initialsOf("Maria Souza"), "MS");

  // sem nome: nunca devolve o e-mail cru se houver alternativa; sem nada, cai no e-mail
  assert.equal(DS.resolveSelfNickname({ email: "x@example.test" }, Resolver), "x"); // v140: nunca o e-mail completo
  assert.equal(DS.initialsOf("x@example.test"), "X");
  assert.equal(DS.resolveSelfNickname(null, Resolver), "");
  assert.equal(DS.resolveSelfNickname(withNick, null), "PER", "sem resolvedor usa o próprio nickname");
  assert.equal(DS.initialsOf(""), "?");
});

test("'+ Criar': Bizagi, Mapa Mental e Ata só no Profissional; Cartão, Documento e Projeto nos dois modos", () => {
  const pro = DS.createMenuItems("professional").map(i => i.id);
  assert.deepEqual(pro, ["card", "minute", "doc", "bizagi", "mindmap", "project"]);
  const personal = DS.createMenuItems("personal").map(i => i.id);
  assert.deepEqual(personal, ["card", "doc", "project"]);
  assert.ok(!personal.includes("bizagi") && !personal.includes("mindmap"));
});

test("popover '...': seções reaproveitam os botões do menu original, na ordem pedida", () => {
  // v119: "Planos e créditos" entra no topo da seção de conta
  assert.deepEqual(DS.MENU_SECTIONS.account, ["btnMenuPlans", "btnMenuParams", "btnMenuProfile", "btnMenuUserAdmin", "btnMenuAdmin"]);
  assert.deepEqual(DS.MENU_SECTIONS.project, ["btnShareTrip", "btnPrintReport", "btnMenuMobileExport", "btnMenuAllCards", "btnMenuArchivedCards", "btnMenuArchivedCols", "btnMenuSyncDrive", "btnMenuWhatsApp"]);
  const html = read("../app/index.html");
  [...DS.MENU_SECTIONS.account, ...DS.MENU_SECTIONS.project].forEach(id => {
    assert.match(html, new RegExp(`id="${id}"`), `${id} existe no menu original`);
  });
});

test("HTML: novos controles na sidebar, ocultos fora do desktop; v117 em todo o shell", () => {
  const html = read("../app/index.html");
  const actions = html.slice(html.indexOf('<div class="actions">'), html.indexOf('<nav class="tabs" id="tabs"'));
  assert.match(actions, /id="btnSbCreate"[^>]*class|class="[^"]*dsb-only[^"]*" id="btnSbCreate"/);
  assert.match(actions, /id="btnSbUser"/);
  assert.match(actions, /id="btnNotifBell"/);
  assert.match(actions, /id="btnAiPlan"/);
  assert.match(actions, /id="btnMenu"/);
  // controles originais continuam no DOM (mobile e bottom bar dependem deles)
  ["btnAdd", "btnAddMinuteTop", "btnTheme", "btnTopLang", "btnTopLearnMore", "syncBadge"].forEach(id => assert.match(html, new RegExp(`id="${id}"`)));
  // versão atual do shell (cache-busting acompanha o package.json; v117 ou posterior)
  const ver = JSON.parse(read("../package.json")).version.split(".")[0];
  assert.ok(Number(ver) >= 117);
  assert.match(html, new RegExp(`<link rel="stylesheet" href="desktop-sidebar\\.css\\?v=${ver}">`));
  assert.match(html, new RegExp(`<script src="desktop-sidebar\\.js\\?v=${ver}"(?: defer)?></script>`));
  assert.ok(html.indexOf(`src="app.js?v=${ver}"`) < html.indexOf(`src="desktop-sidebar.js?v=${ver}"`), "carrega depois do app.js");
  assert.ok(!/\?v=116/.test(html));

  const sw = read("../app/sw.js");
  assert.match(sw, new RegExp(`const CACHE = "my-plan-v${ver}";`));
  assert.match(sw, new RegExp(`const DATA_CACHE = "my-plan-data-v${ver}";`));
  assert.match(sw, new RegExp(`"/desktop-sidebar\\.js\\?v=${ver}"`));
  assert.match(sw, new RegExp(`"/desktop-sidebar\\.css\\?v=${ver}"`));
  assert.ok(!/v=116|v116/.test(sw));
  assert.ok(!/\?v=116/.test(read("../app/como-usar.html")));
  assert.match(read("../app/shared-utils.js"), new RegExp(`const APP_ASSET_VER = "${ver}";`));
});

test("CSS: tudo que muda a sidebar fica dentro de @media (min-width: 1024px)", () => {
  const css = read("../app/desktop-sidebar.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const mq = css.indexOf("@media (min-width: 1024px)");
  assert.ok(mq > 0);
  // antes do media query só existe a regra que esconde os elementos novos
  assert.equal(css.slice(0, mq).trim(), ".dsb-only { display: none !important; }");
  // fora do media query só há estilos dos popovers (.dsb-*), que só existem no desktop
  let depth = 0; let end = -1;
  for (let i = css.indexOf("{", mq); i < css.length; i++) {
    if (css[i] === "{") depth++;
    else if (css[i] === "}") { depth--; if (depth === 0) { end = i; break; } }
  }
  const outside = css.slice(end + 1).replace(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*$/, "");
  const selectors = [...outside.matchAll(/([^{}]+)\{[^{}]*\}/g)].map(m => m[1].trim());
  assert.ok(selectors.length > 10);
  selectors.forEach(sel => sel.split(",").forEach(s => assert.match(s.trim(), /^\.dsb-/, `seletor fora do desktop: ${s.trim()}`)));
  assert.match(css, /\.dsb-pop \{[^}]*position: fixed;[^}]*z-index: 5200;[^}]*pointer-events: auto;[^}]*max-height: calc\(100dvh - 24px\);[^}]*overflow-y: auto;/);
});

test("JS: só ícones SVG outline 1.75, sem emojis; mobile não é interceptado", () => {
  const js = read("../app/desktop-sidebar.js");
  const css = read("../app/desktop-sidebar.css");
  const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/u;
  assert.ok(!emoji.test(js), "sem emoji no JS");
  assert.ok(!emoji.test(css), "sem emoji no CSS");
  const widths = [...js.matchAll(/stroke-width="([\d.]+)"/g)].map(m => m[1]);
  assert.ok(widths.length >= 1);
  widths.forEach(w => assert.equal(w, "1.75"));
  assert.match(js, /if \(!isDeskSidebar\(\)\) return; \/\/ mobile\/tablet\/topo/);
  assert.match(js, /root\.innerWidth >= DESK_MIN && \(p === "left" \|\| p === "right"\)/);
  assert.match(js, /#myplan-portal-root|portalRoot\(\)/);
});

test("integração: API de aparência no app.js, Bizagi exporta createBlank", () => {
  const app = read("../app/app.js");
  assert.match(app, /window\.MyPlanAppearanceApi = \{/);
  ["getMode", "isDark", "toggleTheme", "getLayout", "getUiStyle", "getUiStyles", "applyUiStyle", "toggleAutoCollapse", "setNavPosition", "setLayoutFrozen"]
    .forEach(fn => assert.match(app, new RegExp(`\\b${fn}: `), `API expõe ${fn}`));
  assert.match(app, /const effectiveCollapsed = sidebarLayoutFrozen && navPos !== "top"/);
  assert.match(app, /run: \(\) => applyUiStylePreset\(st\.id\)/, "Ctrl+K reaproveita o mesmo helper de estilo");
  assert.match(read("../app/bizagi-pro.js"), /root\.MyPlanBizagi = \{[^}]*\bcreateBlank\b/);
  assert.match(read("../app/pro.js"), /window\.MyPlanBizagiLoader = \{ load: loadBizagiModule/);
});

test("i18n: todas as chaves dsb.* usadas existem nos 7 idiomas", () => {
  const js = read("../app/desktop-sidebar.js") + read("../app/index.html");
  const keys = new Set([...js.matchAll(/["'](dsb\.[A-Za-z]+)["']/g)].map(m => m[1]));
  assert.ok(keys.size >= 20, `chaves encontradas: ${keys.size}`);
  const reused = ["nav.menu.profile", "nav.posLeft", "nav.posRight", "nav.autoCollapse", "appearance.autoCollapseSub", "common.syncSynced"];
  for (const lang of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const dict = JSON.parse(read(`../app/locales/${lang}.json`));
    for (const k of keys) assert.equal(typeof get(dict, k), "string", `${lang}: ${k}`);
    for (const k of reused) assert.equal(typeof get(dict, k), "string", `${lang}: ${k}`);
  }
  const en = JSON.parse(read("../app/locales/en-US.json"));
  const pt = JSON.parse(read("../app/locales/pt-BR.json"));
  assert.equal(en.dsb.create, "Create");
  assert.equal(pt.dsb.newBizagi, "Novo Bizagi (Fluxograma)");
});
