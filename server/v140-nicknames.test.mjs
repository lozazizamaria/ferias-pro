/* ==========================================================================
   v140 — Apelidos e associação de pessoas:
   · rótulo = apelido do dono do projeto > apelido do usuário > antes do @;
   · associar "Ticianelli" (avulso) a "TIC" (conta) deixa uma pessoa só em
     todo o projeto, mesmo que um cliente desatualizado regrave dados antigos;
   · o dono edita o apelido de cada pessoa no projeto; o usuário, o próprio.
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
const R = require("../app/user-identity-resolver.js");
const Identity = require("./identity.js");
const LOCALES = ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"];

test("rótulo: apelido do projeto > apelido próprio > parte antes do @ (nunca o e-mail)", () => {
  assert.equal(R.resolveMemberLabel({ projectNickname: "BLL", nickname: "Maj Bellini", email: "bellinirmb@gmail.com" }), "BLL");
  assert.equal(R.resolveMemberLabel({ nickname: "Maj Bellini", email: "bellinirmb@gmail.com", name: "Rafael Bellini" }), "Maj Bellini");
  assert.equal(R.resolveMemberLabel({ email: "perdonarop@fab.mil.br", name: "perdonarop@fab.mil.br" }), "perdonarop");
  assert.equal(R.resolveMemberLabel({ name: "Ana" }), "Ana");
  assert.equal(R.emailLocalPart("x@y.com"), "x");
  // servidor: a conta sem apelido aparece pela parte antes do @
  assert.equal(Identity.resolveDisplayNameFor({ id: "u", name: "Rafael Bellini", email: "bellinirmb@gmail.com" }, []), "bellinirmb");
  assert.equal(Identity.resolveDisplayNameFor({ id: "u", name: "Rafael", nickname: "BLL", email: "b@x.com" }, []), "BLL");
  // o resolvedor do app nunca devolve um e-mail cru
  assert.equal(R.resolveDisplayName("perdonarop@fab.mil.br", R.createContext({})), "perdonarop");
});

test("unificação: avulso associado, nome antigo e e-mail viram uma pessoa só (idempotente)", () => {
  const data = {
    assignees: ["PER", "Ticianelli", "Vitor Ticianelli", "perdonarop@fab.mil.br"],
    activities: [
      { id: "c1", name: "FLSC 2027", assignee: "PER", assigneesList: [{ name: "PER" }, { name: "Ticianelli", travels: true }],
        actionsLog: [{ authorName: "ticianellivt@gmail.com", authorEmail: "ticianellivt@gmail.com", text: "ok" }] },
      { id: "c2", name: "Outro", assignee: "Vitor Ticianelli", assigneesList: [{ name: "Vitor Ticianelli" }, { name: "TIC" }] },
      { id: "c3", name: "Pendente", assignee: "perdonarop@fab.mil.br", assigneesList: [{ name: "perdonarop@fab.mil.br" }] }
    ]
  };
  const participants = [
    { userId: "u_owner", email: "dona@example.test", name: "Dona", nickname: "PER", displayName: "PER" },
    { userId: "u_tic", email: "ticianellivt@gmail.com", name: "Vitor Ticianelli", nickname: "TIC", displayName: "TIC" },
    { userId: "", email: "perdonarop@fab.mil.br", name: "perdonarop@fab.mil.br", displayName: "perdonarop" }
  ];
  const associations = [{ linkedType: "local_responsible", linkedUserIdOrLocalId: "Ticianelli", linkedName: "Ticianelli",
    primaryUserId: "u_tic", primaryEmail: "ticianellivt@gmail.com", primaryName: "TIC", transferExisting: true }];

  const r1 = R.canonicalizeTripIdentities(data, { participants, associations });
  assert.equal(r1.changed, true);
  const names = c => c.assigneesList.map(e => e.name);
  assert.deepEqual(names(data.activities[0]), ["PER", "TIC"]);
  assert.equal(data.activities[0].assigneesList[1].travels, true, "mantém a viagem do avulso");
  assert.equal(data.activities[0].actionsLog[0].authorName, "TIC", "ação adotada nunca mostra o e-mail");
  assert.deepEqual(names(data.activities[1]), ["TIC"], "nome completo + apelido no mesmo cartão = uma pessoa");
  assert.equal(data.activities[2].assignee, "perdonarop");
  assert.deepEqual(data.assignees, ["PER", "TIC", "perdonarop"]);
  assert.equal(R.canonicalizeTripIdentities(data, { participants, associations }).changed, false, "idempotente");

  // o contexto do app também resolve apelido antigo (aliases) para o rótulo atual
  const ctx = R.createContext({ participants: [{ ...participants[1], displayName: "Tici", aliases: ["TIC"] }] });
  assert.equal(R.resolveCanonicalUser("TIC", ctx).canonicalName, "Tici");
});

test("i18n: textos novos de apelido/associação nos 7 idiomas, sem emojis; cache-busting v140", () => {
  const keys = ["assoc.groupManual", "assoc.groupManualOther", "assoc.groupAccounts", "assoc.associateHint", "uadmin.nick_edit",
    "uadmin.nick_edit_hint", "uadmin.nick_project_badge", "uadmin.nick_title", "uadmin.nick_label", "uadmin.nick_hint",
    "uadmin.nick_placeholder", "uadmin.nick_saved", "uadmin.nick_error"];
  for (const l of LOCALES) {
    const j = JSON.parse(read(`app/locales/${l}.json`));
    for (const k of keys) {
      assert.ok(String(j[k] || "").trim(), `${l}: ${k}`);
      assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(j[k]), `${l}: ${k} com emoji`);
    }
  }
  const ver = JSON.parse(read("package.json")).version.split(".")[0];
  assert.ok(Number(ver) >= 140);
  assert.ok(read("app/index.html").includes(`user-admin.js?v=${ver}`));
  assert.ok(read("app/sw.js").includes(`my-plan-v${ver}`));
  // a linha do Admin abre o modal com a pessoa como DESTINO
  assert.match(read("app/user-admin.js"), /preselectTargetKey: isTargetRow/);
});

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => { const a = srv.address(); srv.close(() => resolve(a.port)); });
  });
}

test("API: associar TIC ↔ Ticianelli, apelido do dono e do usuário, cliente antigo não desfaz", async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-v140-"));
  const port = await getFreePort();
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(ROOT, "server", "server.js")], {
    cwd: ROOT,
    env: { ...process.env, SKIP_DOTENV: "1", PORT: String(port), HOST: "127.0.0.1", DATA_DIR: tmp, DISABLE_BACKGROUND_JOBS: "1",
      SUPER_ADMIN_EMAILS: "dona.v140@example.test", MASTER_KEY: "test_master_key_32_chars_minimum_ok!!" },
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
  const reg = async (name, email) => {
    const r = await api("POST", "/api/auth/register", null, { name, email, password: "Forte!Password2026" });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    return { cookie: r.cookie, id: r.data.user.id };
  };
  const owner = await reg("Dona do Projeto", "dona.v140@example.test");
  const tic = await reg("Vitor Ticianelli", "ticianellivt.v140@example.test");
  const bel = await reg("Rafael Bellini", "bellinirmb.v140@example.test");
  let r = await api("PUT", "/api/auth/profile", owner.cookie, { nickname: "PER" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  r = await api("PUT", "/api/auth/profile", tic.cookie, { nickname: "TIC" });
  assert.equal(r.status, 200);
  r = await api("PUT", "/api/auth/profile", bel.cookie, { nickname: "Maj Bellini" });
  assert.equal(r.status, 200);

  const oldData = {
    title: "Planejamento F-39 2027", mode: "professional", assignees: ["PER", "Ticianelli", "Maj Bellini"],
    activities: [
      { id: "flsc", name: "FLSC 2027", columnId: "todo", assignee: "PER", assigneesList: [{ name: "PER" }, { name: "Ticianelli" }] },
      { id: "sim", name: "Simulador", columnId: "todo", assignee: "Maj Bellini", assigneesList: [{ name: "Maj Bellini" }] }
    ]
  };
  r = await api("POST", "/api/trips", owner.cookie, { name: "Planejamento F-39 2027", mode: "professional", data: oldData });
  assert.ok(r.status === 200 || r.status === 201, JSON.stringify(r.data));
  const tripId = r.data.trip.id;
  const shareIds = {};
  for (const email of ["ticianellivt.v140@example.test", "bellinirmb.v140@example.test", "perdonarop.v140@example.test"]) {
    r = await api("POST", `/api/trips/${tripId}/share`, owner.cookie, { email, role: "editor" });
    assert.ok(r.status === 200 || r.status === 201, JSON.stringify(r.data));
    shareIds[email] = r.data.share.id;
  }
  r = await api("POST", `/api/shares/${shareIds["ticianellivt.v140@example.test"]}/respond`, tic.cookie, { action: "accept" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  r = await api("POST", `/api/shares/${shareIds["bellinirmb.v140@example.test"]}/respond`, bel.cookie, { action: "accept" });
  assert.equal(r.status, 200, JSON.stringify(r.data));

  // Associação: o modal recebe o avulso "Ticianelli" e as contas pelo apelido
  r = await api("GET", `/api/trips/${tripId}/associations`, owner.cookie);
  assert.equal(r.status, 200);
  const cands = r.data.candidates;
  assert.ok(cands.some(c => c.type === "local_responsible" && c.name === "Ticianelli"), JSON.stringify(cands));
  assert.ok(cands.some(c => c.type === "account" && c.name === "TIC"));
  assert.ok(cands.some(c => c.type === "account" && c.name === "perdonarop.v140"), "convite pendente pela parte antes do @");
  assert.ok(!cands.some(c => String(c.name).includes("@")), "nenhum nome é e-mail");
  const ticCand = cands.find(c => c.type === "account" && c.name === "TIC");

  r = await api("POST", `/api/trips/${tripId}/associations`, owner.cookie, {
    sourceKey: "Ticianelli", sourceType: "local_responsible", targetKey: ticCand.key, targetType: "account", transferExisting: true
  });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.associations.length, 1, "Associações Ativas lista a associação");

  const cardNames = async () => {
    const g = await api("GET", `/api/trips/${tripId}`, owner.cookie);
    assert.equal(g.status, 200);
    const d = g.data.trip.data;
    return { d, trip: g.data.trip, flsc: d.activities.find(a => a.id === "flsc").assigneesList.map(e => e.name), sim: d.activities.find(a => a.id === "sim").assigneesList.map(e => e.name) };
  };
  let s = await cardNames();
  assert.deepEqual(s.flsc, ["PER", "TIC"]);
  assert.ok(!s.d.assignees.includes("Ticianelli"));
  assert.ok(!s.trip.participants.some(p => String(p.displayName).includes("@")));

  // Cliente desatualizado regrava a cópia antiga (com "Ticianelli" e sem associações)
  r = await api("PUT", `/api/trips/${tripId}`, owner.cookie, { data: JSON.parse(JSON.stringify(oldData)) });
  assert.equal(r.status, 200);
  s = await cardNames();
  assert.deepEqual(s.flsc, ["PER", "TIC"], "a unificação resiste a dados antigos");
  assert.equal(s.d.userAssociations.length, 1, "associação não é apagada pelo cliente");

  // Apelido definido pelo dono no projeto: "Maj Bellini" -> "BLL"
  r = await api("PUT", `/api/trips/${tripId}/member-nickname`, tic.cookie, { userId: bel.id, nickname: "X" });
  assert.equal(r.status, 403, "só o dono define apelidos do projeto");
  r = await api("PUT", `/api/trips/${tripId}/member-nickname`, owner.cookie, { userId: bel.id, nickname: "TIC" });
  assert.equal(r.status, 409, "apelido repetido no projeto");
  r = await api("PUT", `/api/trips/${tripId}/member-nickname`, owner.cookie, { userId: bel.id, nickname: "BLL" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.displayName, "BLL");
  s = await cardNames();
  assert.deepEqual(s.sim, ["BLL"]);
  const ov = await api("GET", "/api/user-admin/overview", owner.cookie);
  const sharedTrip = ov.data.mySharedTrips.find(x => x.id === tripId);
  const belRow = sharedTrip.shares.find(x => x.userId === bel.id);
  assert.equal(belRow.displayName, "BLL");
  assert.equal(belRow.projectNickname, "BLL");
  const pendRow = sharedTrip.shares.find(x => x.email === "perdonarop.v140@example.test");
  assert.equal(pendRow.displayName, "perdonarop.v140");

  // Cliente antigo com "Maj Bellini" volta a ser BLL (histórico de rótulos)
  r = await api("PUT", `/api/trips/${tripId}`, owner.cookie, { data: JSON.parse(JSON.stringify(oldData)) });
  s = await cardNames();
  assert.deepEqual(s.sim, ["BLL"]);

  // O próprio usuário troca o apelido: vale onde o dono não definiu outro
  r = await api("PUT", "/api/auth/profile", tic.cookie, { nickname: "Tici" });
  assert.equal(r.status, 200);
  s = await cardNames();
  assert.deepEqual(s.flsc, ["PER", "Tici"]);
  r = await api("PUT", "/api/auth/profile", bel.cookie, { nickname: "Bellini" });
  s = await cardNames();
  assert.deepEqual(s.sim, ["BLL"], "apelido do dono no projeto vence o do usuário");

  // Remover o apelido do projeto volta ao apelido do próprio usuário
  r = await api("PUT", `/api/trips/${tripId}/member-nickname`, owner.cookie, { userId: bel.id, nickname: "" });
  assert.equal(r.status, 200);
  assert.equal(r.data.displayName, "Bellini");
  s = await cardNames();
  assert.deepEqual(s.sim, ["Bellini"]);

  // Desfazer a associação
  const assocId = s.d.userAssociations[0].id;
  r = await api("DELETE", `/api/trips/${tripId}/associations/${assocId}`, owner.cookie);
  assert.equal(r.status, 200);
  assert.equal(r.data.associations.length, 0);
});
