/* ==========================================================================
   v148 — Associação de contas da mesma pessoa:
   · o dono do projeto (ou quem já tem apelido) é sempre o nome principal,
     mesmo que a origem/destino sejam escolhidos ao contrário;
   · "Desvincular" volta os cartões exatamente como eram antes (edições
     feitas depois da associação são mantidas);
   · contas associadas podem usar o mesmo apelido no projeto.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const Undo = require("./association-undo.js");
const LOCALES = ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"];

test("desfazer (módulo): restaura só o que ainda está como a associação deixou", () => {
  const data = {
    assignees: ["PER", "TIC"],
    activities: [
      { id: "a", assignee: "PER", assigneesList: [{ name: "PER" }] },
      { id: "b", assignee: "PER", assigneesList: [{ name: "PER" }, { name: "TIC" }] },
      { id: "c", assignee: "TIC" }
    ]
  };
  const before = Undo.captureState(data);
  // associação "errada": PER vira "perdonarop"
  data.activities[0].assignee = "perdonarop"; data.activities[0].assigneesList = [{ name: "perdonarop" }];
  data.activities[1].assignee = "perdonarop"; data.activities[1].assigneesList = [{ name: "perdonarop" }, { name: "TIC" }];
  data.assignees = ["perdonarop", "TIC"];
  const undo = Undo.buildUndo(before, data);
  assert.equal(undo.cards.length, 2, "só os cartões alterados");
  assert.ok(!undo.cards.some(c => c.id === "c"));
  // depois da associação alguém trocou o responsável do cartão b
  data.activities[1].assignee = "TIC";
  const r = Undo.applyUndo(data, undo);
  assert.equal(data.activities[0].assignee, "PER");
  assert.deepEqual(data.activities[0].assigneesList, [{ name: "PER" }]);
  assert.equal(data.activities[1].assignee, "TIC", "edição posterior é mantida");
  assert.deepEqual(data.activities[1].assigneesList, [{ name: "PER" }, { name: "TIC" }]);
  assert.deepEqual(data.assignees, ["PER", "TIC"]);
  assert.equal(r.kept, 1);
  assert.ok(r.restored >= 3);
});

test("i18n e cache: textos novos nos 7 idiomas; v148", () => {
  for (const l of LOCALES) {
    const j = JSON.parse(read(`app/locales/${l}.json`));
    for (const k of ["assoc.swappedNote", "assoc.unlinkedRestoredToast", "assoc.unlinkedKeptToast"]) {
      assert.ok(String(j[k] || "").trim(), `${l}: ${k}`);
    }
    assert.ok(j["assoc.swappedNote"].includes("{name}"));
    assert.ok(j["assoc.unlinkedKeptToast"].includes("{n}"));
  }
  const ver = Number(JSON.parse(read("package.json")).version.split(".")[0]);
  assert.ok(ver >= 148);
  assert.ok(read("app/sw.js").includes(`my-plan-v${ver}`));
});

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => { const a = srv.address(); srv.close(() => resolve(a.port)); });
  });
}

test("API: dono continua o nome principal, desvincular restaura e mesmo apelido é aceito", async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ziza-v148-"));
  const port = await getFreePort();
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(ROOT, "server", "server.js")], {
    cwd: ROOT,
    env: { ...process.env, SKIP_DOTENV: "1", PORT: String(port), HOST: "127.0.0.1", DATA_DIR: tmp, DISABLE_BACKGROUND_JOBS: "1",
      SUPER_ADMIN_EMAILS: "dona.v148@example.test", MASTER_KEY: "test_master_key_32_chars_minimum_ok!!" },
    stdio: ["ignore", "pipe", "pipe"]
  });
  t.after(async () => {
    if (child.exitCode === null) {
      child.kill("SIGTERM");
      await new Promise(r => { const tm = setTimeout(() => { try { child.kill("SIGKILL"); } catch {} r(); }, 4000); child.once("exit", () => { clearTimeout(tm); r(); }); });
    }
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  });
  const t0 = Date.now();
  for (;;) {
    if (child.exitCode !== null) throw new Error("servidor encerrou");
    try { if ((await fetch(`${base}/api/health`)).ok) break; } catch {}
    if (Date.now() - t0 > 10000) throw new Error("timeout /api/health");
    await new Promise(r => setTimeout(r, 120));
  }
  const cookieOf = r => (r.headers.getSetCookie?.() || [r.headers.get("set-cookie")]).map(c => String(c).split(";")[0]).join("; ");
  const api = async (method, url, cookie, body) => {
    const r = await fetch(`${base}${url}`, { method, headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, data: await r.json().catch(() => ({})), cookie: cookieOf(r) };
  };
  let r = await api("POST", "/api/auth/register", null, { name: "Dona do Projeto", email: "dona.v148@example.test", password: "Forte!Password2026" });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const owner = { cookie: r.cookie, id: r.data.user.id };
  r = await api("PUT", "/api/auth/profile", owner.cookie, { nickname: "PER" });
  assert.equal(r.status, 200);

  const data = {
    title: "Planejamento F-39 2027", mode: "professional", assignees: ["PER", "outro.v148"],
    activities: [
      { id: "c1", name: "Artemis", columnId: "todo", assignee: "PER", assigneesList: [{ name: "PER", travels: true }] },
      { id: "c2", name: "FLSC", columnId: "todo", assignee: "PER", assigneesList: [{ name: "PER" }] },
      { id: "c3", name: "Convite", columnId: "todo", assignee: "outro.v148", assigneesList: [{ name: "outro.v148" }] }
    ]
  };
  r = await api("POST", "/api/trips", owner.cookie, { name: "Planejamento F-39 2027", mode: "professional", data });
  assert.ok(r.status === 200 || r.status === 201, JSON.stringify(r.data));
  const tripId = r.data.trip.id;
  // segundo e-mail da mesma pessoa, convidado (pendente, sem conta)
  r = await api("POST", `/api/trips/${tripId}/share`, owner.cookie, { email: "outro.v148@example.test", role: "editor" });
  assert.ok(r.status === 200 || r.status === 201, JSON.stringify(r.data));

  r = await api("GET", `/api/trips/${tripId}/associations`, owner.cookie);
  const cands = r.data.candidates;
  const me = cands.find(c => c.type === "account" && c.name === "PER");
  const other = cands.find(c => c.type === "account" && c.name === "outro.v148");
  assert.ok(me && other, JSON.stringify(cands));

  const cards = async () => {
    const g = await api("GET", `/api/trips/${tripId}`, owner.cookie);
    const d = g.data.trip.data;
    const byId = id => d.activities.find(a => a.id === id);
    return { d, c1: byId("c1"), c2: byId("c2"), c3: byId("c3") };
  };

  // 1) Escolha "ao contrário" (como pela linha do convite): origem = eu (PER), destino = o convite
  r = await api("POST", `/api/trips/${tripId}/associations/preview`, owner.cookie, {
    sourceKey: me.key, sourceType: "account", targetKey: other.key, targetType: "account"
  });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.swapped, true, "o dono vira o principal");
  assert.equal(r.data.target.name, "PER");

  r = await api("POST", `/api/trips/${tripId}/associations`, owner.cookie, {
    sourceKey: me.key, sourceType: "account", targetKey: other.key, targetType: "account", transferExisting: true
  });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const assocId = r.data.association.id;
  assert.equal(r.data.association.primaryName, "PER");
  assert.ok(!JSON.stringify(r.data.tripData).includes("associationUndo"), "o desfazer fica só no servidor");
  let s = await cards();
  assert.equal(s.c1.assignee, "PER", "meus cartões continuam PER");
  assert.equal(s.c2.assignee, "PER");
  assert.equal(s.c3.assignee, "PER", "os do outro e-mail passam a PER");
  assert.equal(s.c1.assigneesList[0].travels, true);

  // 2) Mesmo apelido para as duas contas associadas não é "outra pessoa"
  r = await api("PUT", `/api/trips/${tripId}/member-nickname`, owner.cookie, { email: "outro.v148@example.test", nickname: "PER" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  r = await api("PUT", `/api/trips/${tripId}/member-nickname`, owner.cookie, { email: "outro.v148@example.test", nickname: "" });
  assert.equal(r.status, 200, JSON.stringify(r.data));

  // edição depois da associação: alguém renomeia o FLSC para "Fulano"
  r = await api("GET", `/api/trips/${tripId}`, owner.cookie);
  const d2 = r.data.trip.data;
  d2.activities.find(a => a.id === "c2").assignee = "Fulano";
  d2.activities.find(a => a.id === "c2").assigneesList = [{ name: "Fulano" }];
  r = await api("PUT", `/api/trips/${tripId}`, owner.cookie, { data: d2 });
  assert.equal(r.status, 200, JSON.stringify(r.data));

  // 3) Desvincular volta tudo como era (menos a edição posterior)
  r = await api("DELETE", `/api/trips/${tripId}/associations/${assocId}`, owner.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.undo.available, true);
  assert.ok(r.data.undo.restored >= 1);
  assert.ok(r.data.tripData, "devolve os dados atualizados");
  s = await cards();
  assert.equal(s.c1.assignee, "PER");
  assert.equal(s.c2.assignee, "Fulano", "edição posterior mantida");
  assert.equal(s.c3.assignee, "outro.v148", "o cartão do outro e-mail volta como era");
  assert.deepEqual(s.c3.assigneesList.map(x => x.name), ["outro.v148"]);
  assert.equal(s.d.userAssociations.length, 0);

  // 4) Sem associação, o mesmo apelido continua bloqueado (duas pessoas diferentes)
  r = await api("PUT", `/api/trips/${tripId}/member-nickname`, owner.cookie, { email: "outro.v148@example.test", nickname: "PER" });
  assert.equal(r.status, 409, JSON.stringify(r.data));
});
