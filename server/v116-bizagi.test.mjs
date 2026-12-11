/* ==========================================================================
   v116 — Bizagi Pro: modelo BPMN, sincronização bidirecional com o Checklist,
   simulação, materialização no Gantt, IA multimodal (backend), checklist com
   quebra de linha automática e integração (menu, i18n, cache-busting).
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import zlib from "node:zlib";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const K = require("../app/bizagi-core.js");
const BizagiRoutes = require("../server/bizagi.js");
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");

const tr = (k, fb) => fb;
const baseCard = () => ({
  id: "card1", name: "Operação Ágata", start: "2026-12-10", end: "2026-12-20", location: "Base Aérea",
  assigneesList: [{ name: "PER" }, { name: "ANA" }],
  subtasks: [
    { id: "s1", text: "Levantar requisitos", done: true },
    { id: "s2", text: "Elaborar plano", done: false, assignee: "ANA" },
    { id: "s3", text: "Aprovar plano", done: false },
    { id: "s4", text: "Executar", done: false }
  ]
});

test("cartão com 4 itens e 2 responsáveis → 2 raias e 4 tarefas, Início → … → Fim", () => {
  const card = baseCard();
  const d = K.diagramFromCard(card, { tr });
  assert.equal(d.pool.name, "Operação Ágata");
  assert.deepEqual(d.lanes.map(l => l.name), ["PER", "ANA"]);
  const tasks = K.tasksInOrder(d);
  assert.equal(tasks.length, 4);
  assert.deepEqual(tasks.map(n => n.label), card.subtasks.map(s => s.text));
  assert.equal(tasks[0].done, true, "item concluído vira badge Concluído");
  assert.equal(tasks[1].laneId, d.lanes[1].id, "item com responsável ANA cai na raia ANA");
  assert.ok(d.nodes.some(n => n.type === "start") && d.nodes.some(n => n.type === "end"));
  assert.equal(K.countSteps(d), 4);
  // sequência conectada: 4 tarefas + início + fim = 5 conectores
  assert.equal(d.edges.length, 5);
});

test("Bizagi → Checklist: 5ª tarefa criada no diagrama aparece no checklist (vínculo 1:1)", () => {
  const card = baseCard();
  const d = K.diagramFromCard(card, { tr });
  const first = K.syncDiagramToCard(d, card);
  assert.equal(first.added, 0);
  assert.ok(card.subtasks.every(s => s.bizagiNodeId), "todos os itens recebem bizagiNodeId");
  const last = K.tasksInOrder(d).at(-1);
  const node = K.addConnected(d, last.id, "task", "forward", { label: "Relatório final" });
  assert.ok(node);
  const res = K.syncDiagramToCard(d, card);
  assert.equal(res.added, 1);
  assert.equal(card.subtasks.length, 5);
  const s5 = card.subtasks.find(s => s.bizagiNodeId === node.id);
  assert.equal(s5.text, "Relatório final");
  assert.equal(node.subtaskId, String(s5.id));
  assert.equal(card.progress, 20, "progresso recalculado (1 de 5)");
});

test("edição de texto, conclusão, troca de raia e reordenação sincronizam nos dois sentidos", () => {
  const card = baseCard();
  const d = K.diagramFromCard(card, { tr });
  K.syncDiagramToCard(d, card);
  const t2 = d.nodes.find(n => n.subtaskId === "s2");
  t2.label = "Elaborar plano detalhado";
  t2.laneId = d.lanes[0].id; // arrastado para a raia PER
  K.syncDiagramToCard(d, card);
  const s2 = card.subtasks.find(s => s.id === "s2");
  assert.equal(s2.text, "Elaborar plano detalhado");
  assert.equal(s2.assignee, "PER", "mudar de raia atualiza o responsável do item");

  // reordena: troca a posição no fluxo de s3 e s4
  const n3 = d.nodes.find(n => n.subtaskId === "s3");
  const n4 = d.nodes.find(n => n.subtaskId === "s4");
  [n3.x, n4.x] = [n4.x, n3.x];
  const swap = { [n3.id]: n4.id, [n4.id]: n3.id };
  d.edges.forEach(e => { e.from = swap[e.from] || e.from; e.to = swap[e.to] || e.to; });
  K.syncDiagramToCard(d, card);
  assert.deepEqual(card.subtasks.map(s => s.id), ["s1", "s2", "s4", "s3"]);

  // checklist → diagrama: concluir item e criar item novo
  card.subtasks.find(s => s.id === "s4").done = true;
  card.subtasks.push({ id: "s6", text: "Novo do checklist", done: false });
  const pull = K.syncCardToDiagram(d, card);
  assert.equal(pull.added, 1);
  assert.equal(d.nodes.find(n => n.subtaskId === "s4").done, true);
  const added = d.nodes.find(n => n.subtaskId === "s6");
  assert.equal(added.label, "Novo do checklist");
  const end = d.nodes.find(n => n.type === "end");
  assert.ok(d.edges.some(e => e.from === added.id && e.to === end.id), "novo item entra antes do Fim");
});

test("exclusão: item removido do checklist sai do fluxo; item mantido fica destacado (detached)", () => {
  const card = baseCard();
  const d = K.diagramFromCard(card, { tr });
  K.syncDiagramToCard(d, card);
  card.subtasks = card.subtasks.filter(s => s.id !== "s3");
  const res = K.syncCardToDiagram(d, card);
  assert.equal(res.removed, 1);
  assert.equal(K.countSteps(d), 3);
  const flow = K.tasksInOrder(d).map(n => n.label);
  assert.deepEqual(flow, ["Levantar requisitos", "Elaborar plano", "Executar"]);

  // tarefa excluída no diagrama mas mantida no checklist: não volta ao abrir de novo
  const n4 = d.nodes.find(n => n.subtaskId === "s4");
  K.removeNode(d, n4.id);
  const s4 = card.subtasks.find(s => s.id === "s4");
  s4.bizagiNodeId = `detached:${n4.id}`;
  assert.equal(K.isDetached(s4), true);
  const again = K.syncCardToDiagram(d, card);
  assert.equal(again.added, 0);
  assert.equal(card.subtasks.length, 3, "item continua no checklist");
});

test("vários fluxos do mesmo cartão não roubam itens uns dos outros (knownNodeIds)", () => {
  const card = baseCard();
  const d1 = K.diagramFromCard(card, { tr });
  K.syncDiagramToCard(d1, card);
  const d2 = K.createDiagram({ title: "Outro", laneName: "Raia", startLabel: "Início", taskLabel: "Tarefa" });
  d2.cardId = card.id;
  const known = new Set(d1.nodes.map(n => n.id));
  const res = K.syncCardToDiagram(d2, card, { knownNodeIds: known });
  assert.equal(res.added, 0);
});

test("múltiplos eventos → macro-fluxo ordenado por dependência e data", () => {
  const cards = [
    { id: "a", name: "Licitação", start: "2026-03-01", assigneesList: [{ name: "Compras" }] },
    { id: "b", name: "Contrato", start: "2026-02-01", deps: [{ id: "a", type: "FS" }], assigneesList: [{ name: "Jurídico" }] },
    { id: "c", name: "Planejamento", start: "2026-01-10", assigneesList: [{ name: "Compras" }] }
  ];
  const d = K.diagramFromCards(cards, { tr, title: "Macro" });
  const order = K.tasksInOrder(d).map(n => n.cardId);
  assert.ok(order.indexOf("a") < order.indexOf("b"), "dependência FS respeitada");
  assert.equal(order[0], "c", "sem dependência, a data mais antiga começa");
  assert.equal(d.lanes.length, 2);
});

test("templates prontos: documento, operação e aquisição", () => {
  const list = K.builtinTemplates(tr);
  assert.equal(list.length, 3);
  list.forEach(t => {
    const d = K.diagramFromTemplate(t.id, { tr });
    assert.ok(d.lanes.length >= 3);
    assert.ok(K.countSteps(d) >= 4);
    assert.ok(d.nodes.some(n => n.type === "xor" || n.type === "and"), "tem gateway");
    d.edges.forEach(e => {
      assert.ok(d.nodes.some(n => n.id === e.from) && d.nodes.some(n => n.id === e.to));
    });
  });
  // template salvo gera ids novos
  const saved = { id: "tplX", diagram: K.diagramFromTemplate("tpl_document", { tr }) };
  const copy = K.diagramFromTemplate(saved, { tr });
  assert.notEqual(copy.id, saved.diagram.id);
  assert.ok(copy.nodes.every(n => !saved.diagram.nodes.some(o => o.id === n.id)));
});

test("simulação: tempo acumulado, pausa no XOR e paralelismo AND", () => {
  const d = K.diagramFromTemplate("tpl_document", { tr });
  const st = K.simStart(d);
  let guard = 0;
  while (!st.done && guard++ < 200) {
    if (st.pending) {
      const back = K.backEdges(d);
      const pick = st.pending.options.find(id => !back.has(id)) || st.pending.options[0];
      K.simStep(d, st, pick);
    } else K.simStep(d, st);
  }
  assert.ok(st.done, "termina escolhendo os caminhos");
  const sum = K.simSummary(d, st);
  assert.ok(sum.total >= 0);
  assert.ok(sum.tasksVisited >= 1);

  const g = K.fromGraph({
    title: "Paralelo",
    lanes: [{ name: "A" }],
    nodes: [
      { id: "s", type: "start", label: "Início" }, { id: "p", type: "and" },
      { id: "t1", type: "task", label: "T1", duration: 3 }, { id: "t2", type: "task", label: "T2", duration: 5 },
      { id: "j", type: "and" }, { id: "e", type: "end", label: "Fim" }
    ],
    edges: [{ from: "s", to: "p" }, { from: "p", to: "t1" }, { from: "p", to: "t2" }, { from: "t1", to: "j" }, { from: "t2", to: "j" }, { from: "j", to: "e" }]
  }, { source: "ai" });
  const st2 = K.simStart(g);
  for (let i = 0; i < 50 && !st2.done; i++) K.simStep(g, st2);
  assert.ok(st2.done);
  assert.equal(K.simSummary(g, st2).total, 5, "caminho crítico do AND = maior ramo");
  assert.equal(K.simSummary(g, st2).bottleneck.label, "T2");
});

test("materializar no Gantt: datas sequenciais e dependências FS entre tarefas", () => {
  const card = baseCard();
  const d = K.diagramFromCard(card, { tr });
  K.tasksInOrder(d).forEach(n => { n.duration = 2; });
  const plan = K.materializePlan(d, { startDate: "2026-12-01" });
  assert.equal(plan.length, 4);
  assert.equal(plan[0].start, "2026-12-01");
  assert.equal(plan[0].end, "2026-12-02");
  assert.equal(plan[1].start, "2026-12-03");
  assert.deepEqual(plan[1].preds, [plan[0].nodeId]);
  assert.equal(plan[1].assignee, "ANA");
});

test("IA: grafo genérico vira diagrama válido e sanitizado (tipos, raias, início/fim)", () => {
  const d = K.sanitizeDiagram(K.fromGraph({
    title: "Compra", lanes: [{ name: "Compras", assignee: "PER" }, { name: "Financeiro" }],
    nodes: [{ id: "1", type: "StartEvent", label: "Pedido" }, { id: "2", type: "userTask", label: "Cotar", lane: "Compras", duration: 2 },
      { id: "3", type: "exclusiveGateway", label: "Aprovado?", lane: "Financeiro" }, { id: "4", type: "task", label: "Pagar", lane: "Financeiro" }],
    edges: [{ from: "1", to: "2" }, { from: "2", to: "3" }, { from: "3", to: "4", label: "Sim" }]
  }, { source: "ai" }));
  assert.ok(d);
  assert.ok(d.nodes.some(n => n.type === "end"), "fim garantido");
  assert.ok(d.nodes.some(n => n.type === "xor"));
  assert.equal(d.lanes[0].assignee, "PER");
  assert.equal(d.source, "ai");
  const junk = K.sanitizeDiagram({ nodes: "x", edges: 5 });
  assert.ok(!junk || (Array.isArray(junk.nodes) && Array.isArray(junk.edges)), "entrada inválida nunca quebra o modelo");
});

test("roteamento ortogonal com cantos arredondados e rótulo no meio", () => {
  const p = K.routeEdge({ x: 0, y: 0, w: 100, h: 60, cx: 50, cy: 30 }, { x: 200, y: 0, w: 100, h: 60, cx: 250, cy: 30 }, {});
  assert.ok(Array.isArray(p) && p.length >= 2);
  const path = K.roundedPath(p, 6);
  assert.match(path, /^M/);
  const lp = K.labelPoint(p);
  assert.ok(Number.isFinite(lp.x) && Number.isFinite(lp.y));
});

test("estilo efetivo: padrão profissional (dia/noite) com sobrescrita sanitizada", () => {
  const d = K.createDiagram({ title: "x", laneName: "R", startLabel: "I", taskLabel: "T" });
  const task = d.nodes.find(n => n.type === "task");
  assert.equal(K.effectiveStyle(d, "node", task, "light").stroke.toUpperCase(), "#1D4ED8");
  task.style = { fill: "#ff0000", stroke: "javascript:alert(1)" };
  const st = K.effectiveStyle(d, "node", task, "light");
  assert.equal(st.fill.toLowerCase(), "#ff0000");
  assert.equal(st.stroke.toUpperCase(), "#1D4ED8", "cor inválida é ignorada");
  assert.equal(K.PALETTES.light.canvas, "#F8FAFC");
  assert.equal(K.PALETTES.dark.canvas, "#0F172A");
});

test("backend: fontes multimodais (texto, imagem, áudio, DOCX) viram partes do Gemini", () => {
  // DOCX mínimo (ZIP com word/document.xml comprimido)
  const xml = '<w:document><w:body><w:p><w:r><w:t>Etapa 1: protocolar ofício</w:t></w:r></w:p></w:body></w:document>';
  const data = zlib.deflateRawSync(Buffer.from(xml));
  const name = Buffer.from("word/document.xml");
  const hdr = Buffer.alloc(30);
  hdr.writeUInt32LE(0x04034b50, 0); hdr.writeUInt16LE(20, 4); hdr.writeUInt16LE(0, 6); hdr.writeUInt16LE(8, 8);
  hdr.writeUInt32LE(0, 14); hdr.writeUInt32LE(data.length, 18); hdr.writeUInt32LE(xml.length, 22);
  hdr.writeUInt16LE(name.length, 26); hdr.writeUInt16LE(0, 28);
  const docx = Buffer.concat([hdr, name, data]);
  assert.match(BizagiRoutes.extractOoxmlText(docx), /protocolar ofício/);

  const png = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
  const out = BizagiRoutes.buildSourceParts([
    { kind: "text", name: "Instrução", text: "O chefe aprova e o protocolo envia." },
    { kind: "image", name: "quadro.png", mimeType: "image/png", dataBase64: "data:image/png;base64," + png.toString("base64") },
    { kind: "audio", name: "reuniao.webm", mimeType: "audio/webm", dataBase64: Buffer.from("fakeaudio").toString("base64") },
    { kind: "doc", name: "fluxo.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", dataBase64: docx.toString("base64") },
    { kind: "doc", name: "vazio.bin", mimeType: "application/octet-stream", dataBase64: "" }
  ]);
  assert.equal(out.read.length, 4);
  assert.equal(out.skipped.length, 1);
  assert.ok(out.parts.some(p => p.inlineData && p.inlineData.mimeType === "image/png"));
  assert.ok(out.parts.some(p => p.inlineData && /audio\//.test(p.inlineData.mimeType)));
  assert.ok(out.parts.some(p => typeof p.text === "string" && /protocolar ofício/.test(p.text)));

  const ctx = BizagiRoutes.cardContextText({ name: "Cartão X", assignees: ["PER"], checklist: [{ text: "A", done: true }], actions: ["Ação 1"], minutes: ["Ata: decidido"] });
  assert.match(ctx, /Cartão X/);
  assert.match(ctx, /Ação 1/);
  assert.match(ctx, /Ata: decidido/);
  assert.match(BizagiRoutes.SYSTEM_PROMPT, /lanes/);
});

test("backend: rota exige login, chave Gemini e fontes; resposta vira diagrama editável", async () => {
  const sent = [];
  const sendJson = (res, status, body) => { sent.push({ status, body }); };
  const mk = (over = {}) => BizagiRoutes.install(Object.assign({
    getDb: () => ({ trips: {} }), getAuthUser: () => ({ user: { id: "u1" } }), getTripAccess: () => true, sendJson,
    readBody: async () => ({ sources: [{ kind: "text", text: "Início, analisar, aprovar, fim" }] }),
    getEffectiveCredentials: () => ({ geminiKey: "k" }),
    callGeminiJSON: async () => ({ title: "Fluxo IA", lanes: [{ name: "Equipe" }], nodes: [{ id: "a", type: "start" }, { id: "b", type: "task", label: "Analisar" }, { id: "c", type: "end" }], edges: [{ from: "a", to: "b" }, { from: "b", to: "c" }] }),
    resolveRequestLang: () => "pt-BR", withAiLanguageDirective: (s) => s, checkRateLimit: () => ({ allowed: true })
  }, over));
  const req = { method: "POST", headers: {} };
  assert.equal(await mk().handle(req, {}, "/api/outra", null), false);

  await mk({ getAuthUser: () => null }).handle(req, {}, "/api/bizagi/generate-ai", null);
  assert.equal(sent.at(-1).status, 401);
  await mk({ getEffectiveCredentials: () => ({}) }).handle(req, {}, "/api/bizagi/generate-ai", null);
  assert.equal(sent.at(-1).body.error, "GEMINI_NOT_CONFIGURED");
  await mk({ readBody: async () => ({ sources: [] }) }).handle(req, {}, "/api/bizagi/generate-ai", null);
  assert.equal(sent.at(-1).status, 400);
  await mk().handle(req, {}, "/api/bizagi/generate-ai", null);
  const ok = sent.at(-1);
  assert.equal(ok.status, 200);
  assert.equal(ok.body.ok, true);
  assert.equal(K.countSteps(ok.body.diagram), 1);
});

test("checklist: itens viram textarea com quebra automática (sem corte em 300+ caracteres)", () => {
  const pro = read("../app/pro.js");
  const checklists = read("../app/checklists.js");
  const app = read("../app/app.js");
  const utils = read("../app/shared-utils.js");
  const css = read("../app/styles.css");
  assert.match(pro, /<textarea rows="1" class="pro-subtask-txt pm-checklist-autogrow" data-sub-txt=/);
  assert.match(app, /pm-checklist-autogrow" data-psub-txt/);
  assert.equal((checklists.match(/<textarea[^>]*chk-inline-text[^>]*pm-checklist-autogrow|<textarea[^>]*pm-checklist-autogrow[^>]*chk-inline-text/g) || []).length, 2);
  assert.match(utils, /function autoResizeChecklistField\(el\)/);
  assert.match(utils, /ResizeObserver/);
  const rule = css.slice(css.indexOf("textarea.pm-checklist-autogrow {"));
  for (const decl of ["resize: none", "overflow: hidden", "white-space: pre-wrap", "word-break: break-word", "overflow-wrap: anywhere", "line-height: 1.45", "min-height: 36px", "height: auto"]) {
    assert.ok(rule.slice(0, 600).includes(decl), `CSS do checklist contém ${decl}`);
  }
});

test("integração: menu Bizagi Pro, botão no cartão, rota no servidor, i18n 7 idiomas e cache v116", () => {
  const html = read("../app/index.html");
  const pro = read("../app/pro.js");
  const server = read("../server/server.js");
  const sw = read("../app/sw.js");
  const pkg = JSON.parse(read("../package.json"));
  assert.match(html, /data-pro-view="pro-bizagi"/);
  assert.match(html, /<section class="view" id="view-pro-bizagi">/);
  assert.match(html, /id="btnProCardBizagi"/);
  assert.match(pro, /\{ id: "pro-bizagi",\s+tabId: "tab-pro-bizagi"/);
  assert.match(pro, /case "pro-bizagi":/);
  assert.match(pro, /proPendingBizagiAfterSave/);
  assert.match(server, /pathname\.startsWith\("\/api\/bizagi\/"\)/);
  // A versão acompanha o package.json (v116 introduziu o módulo; bumps seguintes não quebram o teste).
  const ver = pkg.version.split(".")[0];
  assert.ok(Number(ver) >= 116);
  assert.match(sw, new RegExp(`my-plan-v${ver}`));
  assert.match(sw, new RegExp(`/bizagi-pro\\.js\\?v=${ver}`));

  // todas as chaves usadas no módulo existem nos 7 idiomas
  const src = read("../app/bizagi-pro.js") + read("../app/bizagi-core.js");
  const keys = new Set([...src.matchAll(/\b(?:T|tr)\(\s*"(bizagi\.[\w.\-]+)"/g)].map(m => m[1]));
  [...src.matchAll(/key: "(bizagi\.[\w.]+)"/g)].forEach(m => keys.add(m[1]));
  assert.ok(keys.size > 200);
  const get = (o, k) => k.split(".").reduce((c, p) => (c && typeof c === "object" ? c[p] : undefined), o);
  for (const lang of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const dict = JSON.parse(read(`../app/locales/${lang}.json`));
    assert.equal(typeof get(dict, "nav.tabs.pro-bizagi"), "string", `${lang}: aba traduzida`);
    const missing = [...keys].filter(k => typeof get(dict, k) !== "string");
    assert.deepEqual(missing, [], `${lang}: chaves ausentes`);
  }
});

test("módulo visual: popovers no portal, ícones outline 1.75 e sem emojis", () => {
  const js = read("../app/bizagi-pro.js");
  const css = read("../app/bizagi-pro.css");
  assert.match(js, /myplan-portal-item bz-pop/);
  assert.match(js, /stroke-width="1\.75"/);
  assert.doesNotMatch(js + css, /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u, "zero emojis");
  assert.match(css, /\.bz-pop \{[^}]*position: fixed;[^}]*z-index: var\(--z-dropdown, 5000\)/);
  assert.match(css, /\.bz-studio\.bz-fullscreen \{[^}]*width: 100vw;[^}]*height: 100dvh/);
  assert.match(css, /grid-template-columns: minmax\(0, 1fr\)/);
});
