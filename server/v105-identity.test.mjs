/* ==========================================================================
   v105 — Conta unificada simétrica: dois e-mails vinculados = uma identidade.
   Prova: apelido compartilhado em qualquer direção, rótulo nunca cru,
   os dois e-mails sempre listados e os cartões somados e editáveis por ambos.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Identity = require("../server/identity.js");

const EMAIL_A = "adelf86@example.test";
const EMAIL_B = "perdonarop@fab.example.test";

/** Banco mínimo: duas contas da mesma pessoa + um projeto de cada lado. */
function makeDb(assocDirection = "a->b") {
  const assoc = assocDirection === "a->b"
    ? { id: "as1", linkedType: "account", primaryUserId: "uA", primaryEmail: EMAIL_A, linkedUserIdOrLocalId: "uB", linkedEmail: EMAIL_B }
    : { id: "as1", linkedType: "account", primaryUserId: "uB", primaryEmail: EMAIL_B, linkedUserIdOrLocalId: "uA", linkedEmail: EMAIL_A };
  return {
    users: {
      uA: { id: "uA", name: "Adelphi Loza", email: EMAIL_A, nickname: "", secondaryEmails: [] },
      uB: { id: "uB", name: "Adelphi L. Perdonaro", email: EMAIL_B, nickname: "", secondaryEmails: [] },
      uC: { id: "uC", name: "Outra Pessoa", email: "outra@example.test", nickname: "", secondaryEmails: [] }
    },
    userAssociations: [assoc],
    trips: {
      t1: { id: "t1", ownerId: "uA", data: { activities: [{ id: "c1", name: "Cartão do A", assigneesList: [{ name: "Adelphi Loza" }] }] } },
      t2: { id: "t2", ownerId: "uB", data: { activities: [{ id: "c2", name: "Cartão do B", assigneesList: [{ name: EMAIL_B }] }] } }
    }
  };
}

test("conta unificada: o vínculo é simétrico — mesmo grupo nas duas direções", () => {
  for (const dir of ["a->b", "b->a"]) {
    const db = makeDb(dir);
    const r = Identity.makeResolver(db);
    assert.equal(r.groupIdOf("uA"), r.groupIdOf("uB"), `direção ${dir}: A e B no mesmo grupo`);
    assert.notEqual(r.groupIdOf("uC"), r.groupIdOf("uA"), "terceiros ficam fora do grupo");
    assert.deepEqual(r.membersOf("uA").map(u => u.id).sort(), ["uA", "uB"]);
    assert.deepEqual(r.membersOf("uB").map(u => u.id).sort(), ["uA", "uB"]);
  }
});

test("conta unificada: alterar o apelido em uma conta atualiza as duas no banco", () => {
  const db = makeDb();
  // O usuário B grava "PER" no seu perfil.
  let r = Identity.makeResolver(db);
  Identity.applyGroupNickname(r.membersOf("uB"), "PER", 1000);
  assert.equal(db.users.uA.nickname, "PER", "o apelido propagou para a conta A");
  assert.equal(db.users.uB.nickname, "PER");
  assert.equal(db.users.uC.nickname, "", "conta de fora não é tocada");

  // Agora o usuário A troca para "ADE": as duas contas acompanham.
  r = Identity.makeResolver(db);
  Identity.applyGroupNickname(r.membersOf("uA"), "ADE", 2000);
  assert.equal(db.users.uA.nickname, "ADE");
  assert.equal(db.users.uB.nickname, "ADE");
});

test("conta unificada: resolveDisplayName nunca devolve o e-mail cru quando há apelido", () => {
  const db = makeDb();
  db.users.uB.nickname = "PER";
  db.users.uB.nicknameUpdatedAt = 5000;
  const r = Identity.makeResolver(db);

  assert.equal(r.displayNameForEmail(EMAIL_B), "PER");
  assert.equal(r.displayNameForEmail(EMAIL_A), "PER", "o apelido do grupo vale para o outro e-mail também");
  assert.equal(r.displayNameOf(db.users.uA), "PER");
  assert.equal(r.nicknameOf("uA"), "PER");

  // v140: sem apelido em nenhuma conta, cai na parte do e-mail antes do @ — nunca no e-mail completo.
  const db2 = makeDb();
  const r2 = Identity.makeResolver(db2);
  assert.equal(r2.displayNameForEmail(EMAIL_B), EMAIL_B.split("@")[0]);
  assert.equal(r2.displayNameOf(db2.users.uA), EMAIL_A.split("@")[0]);

  // Conta só com e-mail: também a parte antes do @.
  const db3 = { users: { uZ: { id: "uZ", email: "z@example.test" } }, userAssociations: [] };
  assert.equal(Identity.makeResolver(db3).displayNameForEmail("z@example.test"), "z");
});

test("conta unificada: os dois e-mails são sempre listados, venha o vínculo de onde vier", () => {
  for (const dir of ["a->b", "b->a"]) {
    const r = Identity.makeResolver(makeDb(dir));
    assert.deepEqual(r.emailsOf("uA").sort(), [EMAIL_A, EMAIL_B].sort(), `direção ${dir} pela conta A`);
    assert.deepEqual(r.emailsOf("uB").sort(), [EMAIL_A, EMAIL_B].sort(), `direção ${dir} pela conta B`);
  }
});

test("conta unificada: vínculo por e-mail secundário verificado também agrupa", () => {
  const db = {
    users: {
      uA: { id: "uA", name: "Adelphi Loza", email: EMAIL_A, nickname: "PER", nicknameUpdatedAt: 9, secondaryEmails: [{ email: EMAIL_B, verified: true }] },
      uB: { id: "uB", name: "Adelphi L. Perdonaro", email: EMAIL_B, nickname: "", secondaryEmails: [] },
      uD: { id: "uD", name: "Pendente", email: "p@example.test", secondaryEmails: [{ email: "nao@example.test", verified: false }] }
    },
    userAssociations: []
  };
  const r = Identity.makeResolver(db);
  assert.equal(r.groupIdOf("uA"), r.groupIdOf("uB"), "secundário verificado une as contas");
  assert.equal(r.displayNameForEmail(EMAIL_B), "PER");
  assert.deepEqual(r.emailsOf("uB").sort(), [EMAIL_A, EMAIL_B].sort());
  assert.equal(Identity.userEmails(db.users.uD).length, 1, "e-mail não verificado não entra na identidade");
});

test("conta unificada: cartões dos dois lados somam e qualquer login é dono do grupo", () => {
  const db = makeDb();
  db.users.uB.nickname = "PER";
  db.users.uB.nicknameUpdatedAt = 5000;
  const r = Identity.makeResolver(db);
  const group = new Set(r.membersOf("uA").map(u => u.id));

  // Soma dos cartões de todos os projetos cujo dono pertence ao grupo.
  const cards = Object.values(db.trips)
    .filter(tr => group.has(tr.ownerId))
    .flatMap(tr => tr.data.activities);
  assert.equal(cards.length, 2, "cartões das duas contas somam na identidade");

  // Os dois responsáveis distintos resolvem para o MESMO rótulo unificado.
  const labels = new Set(cards.map(c => {
    const who = c.assigneesList[0].name;
    return who.includes("@") ? r.displayNameForEmail(who) : r.displayNameOf(db.users.uA);
  }));
  assert.deepEqual([...labels], ["PER"]);

  // Permissão simétrica: cada login do grupo administra o outro projeto.
  const canEdit = (userId, trip) => group.has(userId) && group.has(trip.ownerId);
  assert.equal(canEdit("uA", db.trips.t2), true, "A edita o projeto de B");
  assert.equal(canEdit("uB", db.trips.t1), true, "B edita o projeto de A");
  assert.equal(canEdit("uC", db.trips.t1), false, "quem está fora do grupo não edita");
});

test("conta unificada: migração de reparo é idempotente e propaga o apelido existente", () => {
  const db = makeDb();
  db.users.uB.nickname = "PER";
  db.users.uB.nicknameUpdatedAt = 7000;

  const first = Identity.syncIdentityGroups(db, 1234);
  assert.equal(first.groupsChanged, 3, "identityGroupId gravado nas 3 contas");
  assert.equal(first.nicknamesPropagated >= 1, true, "apelido propagado no grupo");
  assert.equal(db.users.uA.nickname, "PER");
  assert.equal(db.users.uA.identityGroupId, db.users.uB.identityGroupId);
  assert.notEqual(db.users.uC.identityGroupId, db.users.uA.identityGroupId);

  const second = Identity.syncIdentityGroups(db, 1234);
  assert.equal(second.groupsChanged, 0, "rodar de novo não muda nada");
  assert.equal(second.nicknamesPropagated, 0);
});
