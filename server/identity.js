/* ==========================================================================
   Ziza — Conta Unificada Simétrica (v105)
   Dois ou mais e-mails vinculados formam um único `identityGroupId`:
   · tudo se soma (projetos, cartões, permissões) e qualquer login do grupo
     administra o perfil unificado;
   · o Nickname/Apelido é compartilhado — alterar em uma conta atualiza todas;
   · o rótulo exibido nunca é o e-mail cru quando há apelido no grupo.
   Funções puras (sem I/O) para permitir testes diretos.
   ========================================================================== */
"use strict";

const lower = v => String(v == null ? "" : v).trim().toLowerCase();
const clean = v => String(v == null ? "" : v).trim();

/** E-mails verificados de uma conta (principal + secundários confirmados). */
function userEmails(u) {
  const out = [];
  const pri = lower(u?.email);
  if (pri) out.push(pri);
  (Array.isArray(u?.secondaryEmails) ? u.secondaryEmails : []).forEach(se => {
    const em = lower(typeof se === "object" ? (se && se.verified ? se.email : "") : se);
    if (em && !out.includes(em)) out.push(em);
  });
  return out;
}

/**
 * Vínculos derivados dos e-mails secundários verificados: se o e-mail
 * secundário de A é o e-mail principal de B, A e B são a mesma pessoa.
 */
function deriveSecondaryEmailLinks(users) {
  const list = Array.isArray(users) ? users : Object.values(users || {});
  const byPrimary = new Map();
  list.forEach(u => { const em = lower(u?.email); if (em) byPrimary.set(em, u.id); });
  const out = [];
  list.forEach(u => {
    (Array.isArray(u?.secondaryEmails) ? u.secondaryEmails : []).forEach(se => {
      const em = lower(typeof se === "object" ? (se && se.verified ? se.email : "") : se);
      if (!em) return;
      out.push({
        linkedType: "account",
        primaryUserId: u.id,
        primaryEmail: u.email,
        linkedUserIdOrLocalId: byPrimary.get(em) || em,
        linkedEmail: em
      });
    });
  });
  return out;
}

/**
 * v217 (C-03): uma associação feita DENTRO de um projeto só une as contas no
 * grafo GLOBAL quando foi criada por uma das duas contas envolvidas (a própria
 * pessoa dizendo "esta outra conta também sou eu"). Associação feita por um
 * terceiro (ex.: dono do projeto) continua valendo só dentro daquele projeto —
 * assim ninguém consegue "anexar" a conta de outra pessoa à sua identidade.
 */
function isSelfMadeProjectAssociation(a, usersById) {
  if (!a || a.linkedType !== "account") return false;
  const creator = clean(a.createdBy);
  if (!creator) return false;
  if (creator === clean(a.primaryUserId) || creator === clean(a.linkedUserIdOrLocalId)) return true;
  const cu = usersById && usersById[creator];
  if (!cu) return false;
  const mine = new Set(userEmails(cu));
  return mine.has(lower(a.primaryEmail)) || mine.has(lower(a.linkedEmail));
}

/** Todas as associações de conta conhecidas no banco (globais, de projeto feitas pela própria pessoa e derivadas). */
function allAccountAssociations(db) {
  const usersById = db?.users || {};
  return [
    ...(Array.isArray(db?.userAssociations) ? db.userAssociations : []),
    ...(Array.isArray(db?.globalAssociations) ? db.globalAssociations : []),
    ...Object.values(db?.trips || {}).flatMap(tr => (Array.isArray(tr?.data?.userAssociations) ? tr.data.userAssociations : [])
      .filter(a => isSelfMadeProjectAssociation(a, usersById))),
    ...deriveSecondaryEmailLinks(db?.users)
  ];
}

/* ---------------- Union-find sobre contas ---------------- */
function makeUnion() {
  const parent = new Map();
  const find = x => {
    if (!parent.has(x)) parent.set(x, x);
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r);
    let c = x;
    while (parent.get(c) !== c) { const n = parent.get(c); parent.set(c, r); c = n; }
    return r;
  };
  const union = (a, b) => {
    if (!a || !b) return;
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };
  return { find, union, keys: () => [...parent.keys()] };
}

/**
 * Agrupa contas que representam a MESMA pessoa.
 * O vínculo é sempre bidirecional: a direção em que a associação foi criada
 * (quem é "primary" e quem é "linked") não altera o resultado.
 * @param users Map/objeto de usuários por id
 * @param associations lista de associações (globais e de projeto)
 * @returns { groupIdByUserId: Map, groups: Map<groupId, userId[]>, groupIdByEmail: Map }
 */
function buildIdentityGroups(users, associations = []) {
  const list = Array.isArray(users) ? users : Object.values(users || {});
  const byEmail = new Map();
  list.forEach(u => { if (u && u.id) userEmails(u).forEach(em => { if (!byEmail.has(em)) byEmail.set(em, u.id); }); });

  const uf = makeUnion();
  list.forEach(u => { if (u && u.id) uf.find(u.id); });

  const idOf = (rawId, rawEmail) => {
    const id = clean(rawId);
    if (id && list.some(u => u && u.id === id)) return id;
    const em = lower(rawEmail);
    return em && byEmail.has(em) ? byEmail.get(em) : "";
  };

  (Array.isArray(associations) ? associations : []).forEach(a => {
    if (!a || a.linkedType !== "account") return;
    const p = idOf(a.primaryUserId, a.primaryEmail);
    const l = idOf(a.linkedUserIdOrLocalId, a.linkedEmail);
    if (p && l && p !== l) uf.union(p, l);
  });

  const groups = new Map();
  const groupIdByUserId = new Map();
  list.forEach(u => {
    if (!u || !u.id) return;
    const root = uf.find(u.id);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(u.id);
    groupIdByUserId.set(u.id, root);
  });
  const groupIdByEmail = new Map();
  byEmail.forEach((uid, em) => groupIdByEmail.set(em, groupIdByUserId.get(uid) || uid));
  return { groupIdByUserId, groups, groupIdByEmail };
}

/** Apelido vigente do grupo: o mais recente entre os apelidos preenchidos. */
function resolveGroupNickname(groupUsers) {
  const withNick = (groupUsers || []).filter(u => u && clean(u.nickname));
  if (!withNick.length) return "";
  withNick.sort((a, b) => Number(b.nicknameUpdatedAt || 0) - Number(a.nicknameUpdatedAt || 0));
  return clean(withNick[0].nickname);
}

/**
 * Nome exibido: groupNickname || nickname próprio || nome completo || e-mail.
 * Nunca devolve o e-mail cru quando existe apelido em qualquer conta do grupo.
 */
function resolveDisplayNameFor(user, groupUsers) {
  const groupNick = resolveGroupNickname(groupUsers && groupUsers.length ? groupUsers : (user ? [user] : []));
  if (groupNick || clean(user?.nickname)) return groupNick || clean(user?.nickname);
  // v140: sem apelido, a parte do e-mail antes do @ (nunca o e-mail completo).
  const em = clean(user?.email);
  const local = em.includes("@") ? em.slice(0, em.indexOf("@")) : "";
  return local || clean(user?.name) || em;
}

/** Propaga o apelido para todas as contas do grupo. Devolve os ids alterados. */
function applyGroupNickname(groupUsers, nickname, now = Date.now()) {
  const nick = clean(nickname).slice(0, 40);
  const changed = [];
  (groupUsers || []).forEach(u => {
    if (!u) return;
    if (clean(u.nickname) === nick && u.nicknameUpdatedAt) return;
    u.nickname = nick;
    u.nicknameUpdatedAt = now;
    changed.push(u.id);
  });
  return changed;
}

/**
 * Migração de reparo: grava identityGroupId em todas as contas e propaga o
 * apelido já preenchido para o grupo inteiro. Idempotente.
 * @returns { groupsChanged, nicknamesPropagated }
 */
function syncIdentityGroups(db, now = Date.now()) {
  if (!db || !db.users) return { groupsChanged: 0, nicknamesPropagated: 0 };
  const { groups, groupIdByUserId } = buildIdentityGroups(db.users, allAccountAssociations(db));
  let groupsChanged = 0;
  let nicknamesPropagated = 0;
  groupIdByUserId.forEach((gid, uid) => {
    const u = db.users[uid];
    if (u && u.identityGroupId !== gid) { u.identityGroupId = gid; groupsChanged++; }
  });
  groups.forEach(ids => {
    if (ids.length < 2) return;
    const members = ids.map(id => db.users[id]).filter(Boolean);
    const nick = resolveGroupNickname(members);
    if (!nick) return;
    nicknamesPropagated += applyGroupNickname(members, nick, now).length;
  });
  return { groupsChanged, nicknamesPropagated };
}

/**
 * Resolvedor por banco: calcula os grupos uma vez e responde pelo rótulo
 * unificado, pelos membros e por todos os e-mails do grupo.
 */
function makeResolver(db) {
  const users = db?.users || {};
  const { groupIdByUserId, groups, groupIdByEmail } = buildIdentityGroups(users, allAccountAssociations(db));
  const membersOf = uid => {
    const gid = groupIdByUserId.get(String(uid || ""));
    return ((gid && groups.get(gid)) || []).map(id => users[id]).filter(Boolean);
  };
  return {
    groupIdOf: uid => groupIdByUserId.get(String(uid || "")) || "",
    groupIdOfEmail: em => groupIdByEmail.get(lower(em)) || "",
    membersOf,
    /** Apelido do grupo (vazio quando ninguém do grupo tem apelido). */
    nicknameOf: uid => resolveGroupNickname(membersOf(uid)),
    /** Rótulo nunca cru: apelido do grupo || apelido || nome || e-mail. */
    displayNameOf: user => resolveDisplayNameFor(user, user ? membersOf(user.id) : []),
    /** Rótulo a partir de qualquer e-mail do grupo. */
    displayNameForEmail: em => {
      const low = lower(em);
      const gid = groupIdByEmail.get(low);
      const members = ((gid && groups.get(gid)) || []).map(id => users[id]).filter(Boolean);
      const owner = members.find(u => userEmails(u).includes(low)) || members[0] || null;
      return owner ? resolveDisplayNameFor(owner, members) : clean(em);
    },
    /** Todos os e-mails verificados do grupo do usuário. */
    emailsOf: uid => {
      const out = [];
      membersOf(uid).forEach(u => userEmails(u).forEach(em => { if (!out.includes(em)) out.push(em); }));
      return out;
    }
  };
}

module.exports = {
  userEmails,
  deriveSecondaryEmailLinks,
  allAccountAssociations,
  isSelfMadeProjectAssociation,
  makeResolver,
  buildIdentityGroups,
  resolveGroupNickname,
  resolveDisplayNameFor,
  applyGroupNickname,
  syncIdentityGroups
};
