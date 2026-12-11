/* ==========================================================================
   v105 — Filtros da Central de Gestão, sugestões de RAID pela IA e Lixeira.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const HF = require("../app/pm-hub-filters.js");
const Ent = require("../server/enterprise.js");

const card = (o) => Object.assign({
  id: "c1", name: "Cartão", start: "2026-12-10", end: "2026-12-10",
  priority: "Média", completed: false, assigneesList: [], tags: []
}, o);

test("filtros: 'somente meus cartões' usa nome, apelido e e-mails secundários", () => {
  const user = { name: "Adelphi Loza", nickname: "PER", email: "adelf86@gmail.com", secondaryEmails: [{ email: "perdonarop@fab.mil.br", verified: true }] };
  const cards = [
    card({ id: "a", assigneesList: [{ name: "Adelphi Loza" }] }),
    card({ id: "b", assigneesList: [{ name: "perdonarop@fab.mil.br" }] }),
    card({ id: "c", assigneesList: [{ name: "Outra Pessoa" }] }),
    card({ id: "d", assigneesList: [] })
  ];
  const all = HF.filterCards(cards, HF.defaults(), { user, today: "2026-12-05" });
  assert.equal(all.length, 4, "filtro neutro não esconde nada");

  const mine = HF.filterCards(cards, { scope: "me" }, { user, today: "2026-12-05" }).map(c => c.id);
  assert.deepEqual(mine, ["a", "b"]);

  const none = HF.filterCards(cards, { scope: "unassigned" }, { user, today: "2026-12-05" }).map(c => c.id);
  assert.deepEqual(none, ["d"]);
});

test("filtros: situação, prioridade, prazo, projeto e etiqueta combinam", () => {
  const today = "2026-12-05";
  const cards = [
    card({ id: "open", priority: "Alta", tags: ["Obra"], __tripId: "t1" }),
    card({ id: "done", completed: true, __tripId: "t1" }),
    card({ id: "late", start: "2026-11-01", end: "2026-11-02", __tripId: "t2" }),
    card({ id: "nodate", start: "", end: "", __tripId: "t2" })
  ];
  const by = (f) => HF.filterCards(cards, f, { today }).map(c => c.id);

  assert.deepEqual(by({ status: "open" }).sort(), ["late", "nodate", "open"]);
  assert.deepEqual(by({ status: "done" }), ["done"]);
  assert.deepEqual(by({ priority: "Alta" }), ["open"]);
  assert.deepEqual(by({ due: "overdue" }), ["late"]);
  assert.deepEqual(by({ due: "nodate" }), ["nodate"]);
  assert.deepEqual(by({ due: "d7" }).sort(), ["done", "open"]);
  assert.deepEqual(by({ project: "t2" }).sort(), ["late", "nodate"]);
  assert.deepEqual(by({ tag: "Obra" }), ["open"]);
  assert.deepEqual(by({ status: "open", project: "t1", priority: "Alta" }), ["open"]);
});

test("filtros: contagem de filtros ativos e opções derivadas dos cartões", () => {
  assert.equal(HF.activeCount(HF.defaults()), 0);
  assert.equal(HF.activeCount({ scope: "me", status: "open" }), 2);
  assert.equal(HF.isActive(HF.defaults()), false);
  assert.equal(HF.isActive({ due: "overdue" }), true);

  const opts = HF.buildOptions([
    card({ assigneesList: [{ name: "Ana" }], type: "Reunião", tags: ["Obra"] }),
    card({ assigneesList: [{ name: "Bruno" }], type: "Tarefa", tags: ["Obra", "Urgente"] })
  ], [{ id: "t1", data: { name: "Projeto A" } }], null);
  assert.deepEqual(opts.people.map(p => p.label), ["Ana", "Bruno"]);
  assert.deepEqual(opts.types, ["Reunião", "Tarefa"]);
  assert.deepEqual(opts.tags, ["Obra", "Urgente"]);
  assert.deepEqual(opts.projects, [{ id: "t1", label: "Projeto A" }]);
});

test("IA do RAID: sugestões nunca sobrepujam itens existentes", () => {
  const ids = new Set(["c_1", "c_2"]);
  const out = Ent.sanitizeRaidSuggestions({
    items: [
      { kind: "risk", title: "Atraso do fornecedor", probability: 9, impact: 0, cardId: "c_1", citations: ["c_1", "inventado"] },
      { kind: "banana", title: "Risco já mapeado", probability: 4, impact: 5, cardId: "c_999" },
      { kind: "risk", title: "risco  JÁ mapeado", probability: 2, impact: 2 },
      { title: "" }
    ],
    decisions: [{ title: "Trocar fornecedor", status: "xyz", date: "31/12", cardId: "c_2" }]
  }, {
    ids,
    existingRaid: [{ title: "Risco já mapeado" }],
    existingDecisions: []
  });

  assert.equal(out.items.length, 2, "título vazio e duplicata interna descartados");
  const [a, b] = out.items;
  assert.equal(a.probability, 5, "probabilidade limitada a 1..5");
  assert.equal(a.impact, 3, "impacto inválido cai no padrão 3");
  assert.equal(a.cardId, "c_1");
  assert.deepEqual(a.citations, ["c_1"], "citação inventada é removida");
  assert.equal(a.duplicate, false);
  assert.equal(b.kind, "risk", "tipo inválido cai em risk");
  assert.equal(b.cardId, "", "cartão inexistente não é vinculado");
  assert.equal(b.duplicate, true, "item parecido com um já registrado é sinalizado, não aplicado");
  assert.equal(out.items.some(x => x.id), false, "sugestão não traz id — nada é substituído");

  assert.equal(out.decisions.length, 1);
  assert.equal(out.decisions[0].status, "proposed");
  assert.equal(out.decisions[0].date, "", "data fora do padrão ISO é descartada");
  assert.equal(out.decisions[0].cardId, "c_2");
});

test("IA do RAID: contexto por cartão/assunto reduz o escopo analisado", () => {
  const data = {
    title: "Projeto QA",
    activities: [
      { id: "c_a", name: "Contrato de manutenção", type: "Tarefa" },
      { id: "c_b", name: "Reunião de obra", type: "Reunião", deps: [{ type: "FS", id: "c_a" }] },
      { id: "c_c", name: "Viagem a Brasília", type: "Viagem" }
    ]
  };
  const full = Ent.buildProjectContext(data, { today: "2026-12-05" });
  assert.equal(full.cards, 3);

  const one = Ent.buildProjectContext(data, {
    today: "2026-12-05",
    filterCards: c => c.id === "c_a" || (c.deps || []).some(d => d.id === "c_a")
  });
  assert.equal(one.cards, 2, "cartão alvo + dependentes diretos");
  assert.equal(one.ids.has("c_c"), false);

  const topic = Ent.buildProjectContext(data, {
    today: "2026-12-05",
    filterCards: c => String(c.name).toLowerCase().includes("obra")
  });
  assert.equal(topic.cards, 1);
  assert.equal(topic.ids.has("c_b"), true);
});

test("v115 — Mapa Profissional Expandido: zero sobreposição, zero invasão de pins e zero extrapolação (Desktop & Mobile)", () => {
  const src = fs.readFileSync(new URL("../app/pro.js", import.meta.url), "utf8");
  assert.match(src, /let\s+proMapExploded\s*=\s*true\b/, "Mapa deve abrir expandido por padrão");

  const sandbox = {
    window: { addEventListener() {}, innerWidth: 1280 },
    document: {
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => ({ style: {}, classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {} }),
      body: { appendChild() {} },
      documentElement: { getAttribute: () => "light" },
      addEventListener() {}
    },
    console, setTimeout, clearTimeout, Math, Date, Map, Set, Array, Object, Number, String, Boolean, JSON, isFinite
  };
  sandbox.window.MyPlanProCore = {
    esc: s => String(s || ""),
    fmtShortBR: s => s ? s.slice(8, 10) + "/" + s.slice(5, 7) : "",
    fmtBR: s => s || "",
    days: () => 2,
    toast() {}
  };
  vm.runInNewContext(src, sandbox);
  sandbox.window.MyPlanPro.init(sandbox.window.MyPlanProCore);
  const layoutFn = sandbox.window.MyPlanPro._layoutExplodedPointsPx;

  const makeCards = (prefix, n) => Array.from({ length: n }, (_, i) => ({
    id: `${prefix}_${i}`,
    name: `${prefix} Missão ${i + 1}`,
    start: `2027-0${(i % 9) + 1}-1${i % 9}`,
    end: `2027-0${(i % 9) + 1}-1${i % 9}`,
    type: "Operação",
    assigneesList: [{ name: "PER", travels: true }]
  }));
  const groups = [
    { key: "anapolis", cityLabel: "Anápolis (GO)", lat: -16.328, lng: -48.953, cityColor: "#2563eb", cards: makeCards("Anápolis", 10) },
    { key: "brasilia", cityLabel: "Brasília (DF)", lat: -15.794, lng: -47.882, cityColor: "#db2777", cards: makeCards("Brasília", 4) },
    { key: "rio", cityLabel: "Rio de Janeiro (RJ)", lat: -22.906, lng: -43.172, cityColor: "#0284c7", cards: makeCards("Rio IVR", 2) },
    { key: "canoas", cityLabel: "Canoas (RS)", lat: -29.917, lng: -51.183, cityColor: "#7c3aed", cards: makeCards("Canoas BVR", 5) },
    { key: "sc", cityLabel: "Santa Catarina (SC)", lat: -27.595, lng: -48.548, cityColor: "#dc2626", cards: makeCards("SC Ops", 2) },
    { key: "salvador", cityLabel: "Salvador (BA)", lat: -12.971, lng: -38.501, cityColor: "#0d9488", cards: makeCards("VC AVOP", 2) },
    { key: "natal", cityLabel: "Natal (RN)", lat: -5.794, lng: -35.211, cityColor: "#e11d48", cards: makeCards("Workshop", 2) }
  ];
  const latLngToWorldPx = (lat, lng, zoom) => {
    const scale = 256 * Math.pow(2, zoom);
    const x = ((lng + 180) / 360) * scale;
    const sinLat = Math.max(-0.9999, Math.min(0.9999, Math.sin((lat * Math.PI) / 180)));
    const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
    return { x, y };
  };

  for (const cfg of [
    { vw: 900, vh: 460, zoom: 4.5, isMobile: false },
    { vw: 360, vh: 380, zoom: 3.6, isMobile: true }
  ]) {
    const cpx = latLngToWorldPx(-17.8, -44.5, cfg.zoom);
    const box = {
      minX: cpx.x - cfg.vw / 2 + (cfg.isMobile ? 6 : 10),
      maxX: cpx.x + cfg.vw / 2 - (cfg.isMobile ? 6 : 10),
      minY: cpx.y - cfg.vh / 2 + (cfg.isMobile ? 6 : 8),
      maxY: cpx.y + cfg.vh / 2 - (cfg.isMobile ? 22 : 24),
      vw: cfg.vw,
      vh: cfg.vh
    };
    const { anchors, items } = layoutFn(
      groups,
      g => latLngToWorldPx(g.lat, g.lng, cfg.zoom),
      box,
      cfg.isMobile,
      Math.floor(cfg.vw - (cfg.isMobile ? 20 : 32)),
      { hasGoogleControls: true }
    );
    assert.equal(items.length, 27);
    for (let i = 0; i < items.length; i++) {
      const a = items[i];
      const ax1 = a.x - a.w / 2, ax2 = a.x + a.w / 2;
      const ay1 = a.y - a.h / 2, ay2 = a.y + a.h / 2;
      assert.ok(ax1 >= box.minX - 1 && ax2 <= box.maxX + 1 && ay1 >= box.minY - 1 && ay2 <= box.maxY + 1, "nenhum cartão pode extrapolar os limites da tela");
      for (let j = i + 1; j < items.length; j++) {
        const b = items[j];
        const bx1 = b.x - b.w / 2, bx2 = b.x + b.w / 2;
        const by1 = b.y - b.h / 2, by2 = b.y + b.h / 2;
        assert.ok(ax2 <= bx1 + 0.5 || ax1 >= bx2 - 0.5 || ay2 <= by1 + 0.5 || ay1 >= by2 - 0.5, "nenhum cartão pode sobrepor outro cartão");
      }
      for (const anc of anchors) {
        const r = 9;
        assert.ok(ax2 <= anc.ax - r || ax1 >= anc.ax + r || ay2 <= anc.ay - r || ay1 >= anc.ay + r, "nenhum cartão pode cobrir um marcador de localidade");
      }
    }
  }
});
