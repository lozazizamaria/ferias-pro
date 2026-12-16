import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Triage = require("./whatsapp-triage.js");

test("menu tem as opções obrigatórias e numera a partir de 1", () => {
  const opts = Triage.menuOptions("pt-BR", { hasLinks: false });
  const keys = opts.map(o => o.key);
  assert.deepEqual(keys, ["wait", "ata", "create", "attach", "link", "split", "summary", "write", "cancel"]);
  assert.deepEqual(opts.map(o => o.n), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test("unificar aparece só quando há cartões vinculados", () => {
  assert.equal(Triage.menuOptions("en-US", { hasLinks: false }).some(o => o.key === "unify"), false);
  assert.equal(Triage.menuOptions("en-US", { hasLinks: true }).some(o => o.key === "unify"), true);
});

test("escolha pelo número devolve a ação; número inexistente não devolve nada", () => {
  const opts = Triage.menuOptions("pt-BR", { hasLinks: true });
  assert.equal(Triage.pickAction(opts, "1"), "wait");
  assert.equal(Triage.pickAction(opts, "2."), "ata");
  assert.equal(Triage.pickAction(opts, "10"), "cancel", "com unificação o menu tem 10 opções");
  assert.equal(Triage.pickAction(opts, "11"), null);
  assert.equal(Triage.pickAction(opts, "criar um cartão"), null);
  assert.equal(Triage.pickAction(opts, "2 cartões"), null);
});

test("palavras de espera e cancelamento", () => {
  ["pronto", "Pode seguir", "terminei!", "fim"].forEach(t => assert.equal(Triage.isReady(t), true, t));
  assert.equal(Triage.isReady("quero um cartão"), false);
  assert.equal(Triage.isCancel("0"), true);
  assert.equal(Triage.isCancel("cancelar"), true);
  assert.equal(Triage.isCancel("2"), false);
});

test("pacote expira após 30 minutos", () => {
  let t = 1000;
  const store = Triage.createTriageStore(() => t);
  const p = store.getOrOpen("k");
  store.add(p, { kind: "text", text: "x" });
  assert.ok(store.get("k"));
  t += Triage.TTL_MS + 1;
  assert.equal(store.get("k"), null);
});

test("pacote acumula itens e muda de estado", () => {
  const store = Triage.createTriageStore();
  const p = store.getOrOpen("conv");
  store.add(p, { kind: "text", text: "a" });
  store.add(p, { kind: "image", text: "" });
  store.setState(p, "waiting");
  assert.equal(store.get("conv").items.length, 2);
  assert.equal(store.get("conv").state, "waiting");
  store.close("conv");
  assert.equal(store.get("conv"), null);
});

test("todos os idiomas têm todos os textos e rótulos", () => {
  const keys = ["ask", "more", "menuTitle", "waitAck", "pickCard", "pickCardNone", "pickMain", "writeAsk", "cancelled", "invalid", "expired", "done"];
  const labelKeys = ["wait", "ata", "create", "attach", "link", "split", "summary", "unify", "write", "cancel"];
  for (const lang of Triage.LANGS) {
    const t = Triage.T[lang];
    assert.ok(t, lang);
    keys.forEach(k => assert.ok(t[k] && String(t[k]).length > 0, `${lang}.${k}`));
    labelKeys.forEach(k => assert.ok(t.labels[k], `${lang}.labels.${k}`));
  }
});

test("idioma desconhecido cai no inglês", () => {
  assert.equal(Triage.normLang("xx"), "en-US");
  assert.equal(Triage.normLang("pt"), "pt-BR");
  assert.equal(Triage.normLang("zh_CN"), "zh-CN");
});
