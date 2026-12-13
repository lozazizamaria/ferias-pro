/* ==========================================================================
   v151 — Organizar cartões: fora do Quadro, triagem, edição em massa,
   carga da equipe (pessoas × semanas) e conflitos de agenda.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const LANGS = ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"];

test("botão Organizar no Quadro Profissional com ícone outline", () => {
  const html = read("app/index.html");
  const i = html.indexOf('id="btnProBoardOrganize"');
  assert.ok(i > 0);
  const btn = html.slice(i, html.indexOf("</button>", i));
  assert.match(btn, /stroke-width="1\.75"/);
  assert.match(btn, /data-i18n="org\.btn"/);
});

test("painel: abas, edição em massa, triagem e carga da equipe", () => {
  const js = read("app/pro.js");
  for (const k of ['data-org-tab="outside"', 'data-org-tab="triage"', 'data-org-tab="load"', 'data-org="apply"', 'data-org="triageDone"']) assert.ok(js.includes(k), k);
  assert.match(js, /function proOrgApply\(ch\)/);
  assert.match(js, /function proOrgLoadData\(weeks = 12\)/);
  assert.match(js, /core\.saveTripRecord\(tr, orgT\("done"/);
  assert.match(js, /updateProOrgBadge\(\);\n    board\.innerHTML/);
});

test("traduções do painel completas nos 7 idiomas", () => {
  const base = Object.keys(JSON.parse(read("app/locales/pt-BR.json")).org).sort();
  assert.ok(base.length >= 39);
  for (const l of LANGS) {
    const org = JSON.parse(read(`app/locales/${l}.json`)).org;
    assert.deepEqual(Object.keys(org).sort(), base, l);
    for (const [k, v] of Object.entries(org)) assert.ok(String(v).trim(), `${l}.${k}`);
  }
});

test("estilos: sem estouro horizontal (minmax e min-width) e tabela de carga preservada no celular", () => {
  const css = read("app/styles.css");
  assert.match(css, /\.pro-org-dialog \{[^}]*grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(css, /\.pro-org-dialog > \* \{ min-width: 0; \}/);
  assert.match(css, /\.pro-org-table:not\(\.pro-load-table\)/);
});
