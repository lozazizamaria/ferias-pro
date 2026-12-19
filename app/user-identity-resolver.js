/* ==========================================================================
   Ziza — User Identity Resolver & Association Engine (v95)
   Camada centralizada (Node.js + Browser UMD) para:
   - Cenário A: Responsável Manual (local_responsible) -> Conta Autenticada / Outro Responsável
   - Cenário B: Associação entre Duas Contas / Múltiplos E-mails da mesma pessoa
   - Resolução canônica transitiva (A -> B -> C => C) com proteção anti-ciclo
   - Cálculo de prévia de impacto e transferência atômica em todo o projeto
   - Detecção proativa de responsáveis manuais semelhantes ao aceitar convites
   ========================================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.MyPlanIdentityResolver = api;
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : null), function () {
  "use strict";

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

  function normalizeText(raw) {
    return String(raw || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  }

  function normalizeEmail(raw) {
    const s = String(raw || "").trim().toLowerCase();
    return EMAIL_RE.test(s) ? s : "";
  }

  function sanitizeDateTime(v) {
    const raw = String(v || "").trim();
    if (!raw) return "";
    const m = raw.match(/^(\d{4}-\d{2}-\d{2})[T\s](\d{2}:\d{2})/);
    if (m) return `${m[1]}T${m[2]}`;
    if (ISO_RE.test(raw)) return `${raw}T08:00`;
    return "";
  }

  function sanitizeMode(v) {
    const clean = String(v || "").trim().toLowerCase();
    return (clean === "diaria" || clean === "grat_rep" || clean === "comissionamento") ? clean : "";
  }

  function buildTokenSet(info) {
    const set = new Set();
    if (!info) return set;
    const add = (v) => {
      const n = normalizeText(v);
      if (n) set.add(n);
    };
    if (typeof info === "string") {
      add(info);
      return set;
    }
    add(info.userId);
    add(info.id);
    add(info.email);
    add(info.name);
    add(info.displayName);
    add(info.nickname);
    add(info.key);
    if (Array.isArray(info.aliases)) info.aliases.forEach(add);
    if (Array.isArray(info.aliasEmails)) info.aliasEmails.forEach(add);
    if (Array.isArray(info.secondaryEmails)) {
      info.secondaryEmails.forEach(e => add(typeof e === "object" ? (e?.verified ? e.email : "") : e));
    }
    return set;
  }

  /**
   * Constrói o grafo de resolução canônica a partir das associações do projeto,
   * associações globais, e-mails secundários verificados e lista de participantes.
   */
  function createContext({
    associations = [],
    globalAssociations = [],
    participants = [],
    secondaryEmailLinks = []
  } = {}) {
    // Map de chave normalizada -> próximo nó canônico (aresta direcionada source -> target)
    const edgeByKey = new Map();
    // Registro de nós conhecidos (metadados do destino)
    const nodeMeta = new Map();

    const registerMeta = (key, meta) => {
      const k = normalizeText(key);
      if (!k) return;
      const prev = nodeMeta.get(k) || {
        canonicalKey: k,
        canonicalId: "",
        canonicalName: "",
        canonicalEmail: "",
        isAccount: false,
        aliasEmails: [],
        aliases: []
      };
      if (meta.canonicalId && !prev.canonicalId) prev.canonicalId = String(meta.canonicalId);
      if (meta.canonicalName && !prev.canonicalName) prev.canonicalName = String(meta.canonicalName);
      if (meta.canonicalEmail && !prev.canonicalEmail) prev.canonicalEmail = normalizeEmail(meta.canonicalEmail);
      if (meta.isAccount) prev.isAccount = true;
      if (meta.aliasEmail) {
        const em = normalizeEmail(meta.aliasEmail);
        if (em && !prev.aliasEmails.includes(em)) prev.aliasEmails.push(em);
      }
      if (meta.aliasName) {
        const nm = String(meta.aliasName).trim();
        if (nm && !prev.aliases.some(x => normalizeText(x) === normalizeText(nm))) prev.aliases.push(nm);
      }
      nodeMeta.set(k, prev);
    };

    // 1. Registrar participantes (contas reais do projeto)
    (participants || []).forEach(p => {
      if (!p) return;
      const displayName = String(p.displayName || p.nickname || p.name || p.email || "").trim();
      const email = normalizeEmail(p.email);
      const userId = String(p.userId || p.id || "").trim();
      const primaryKey = normalizeText(displayName || email || userId);
      if (!primaryKey) return;
      const meta = {
        canonicalKey: primaryKey,
        canonicalId: userId,
        canonicalName: displayName || email,
        canonicalEmail: email,
        isAccount: Boolean(userId || email),
        aliasEmail: email,
        aliasName: p.name && p.name !== displayName ? p.name : ""
      };
      registerMeta(primaryKey, meta);
      if (userId) {
        const uk = normalizeText(userId);
        if (uk !== primaryKey) edgeByKey.set(uk, primaryKey);
        registerMeta(uk, meta);
      }
      if (email) {
        const ek = normalizeText(email);
        if (ek !== primaryKey) edgeByKey.set(ek, primaryKey);
        registerMeta(ek, meta);
      }
      if (p.name) {
        const nk = normalizeText(p.name);
        if (nk && nk !== primaryKey && !edgeByKey.has(nk)) {
          edgeByKey.set(nk, primaryKey);
        }
      }
      // v140: apelidos/nomes anteriores e nome completo também apontam para o rótulo atual
      if (Array.isArray(p.aliases)) {
        p.aliases.forEach(al => {
          const ak = normalizeText(al);
          if (ak && ak !== primaryKey && !edgeByKey.has(ak)) edgeByKey.set(ak, primaryKey);
        });
      }
      if (Array.isArray(p.secondaryEmails)) {
        p.secondaryEmails.forEach(se => {
          const seEmail = normalizeEmail(typeof se === "object" ? (se?.verified ? se.email : "") : se);
          if (seEmail && seEmail !== email) {
            edgeByKey.set(seEmail, primaryKey);
            registerMeta(primaryKey, { aliasEmail: seEmail });
          }
        });
      }
    });

    // 2. Registrar vínculos globais de e-mails secundários verificados
    (secondaryEmailLinks || []).forEach(link => {
      if (!link) return;
      const secEmail = normalizeEmail(link.secondaryEmail);
      const priEmail = normalizeEmail(link.primaryEmail);
      const priName = String(link.primaryName || priEmail || "").trim();
      const priKey = normalizeText(priName || priEmail || link.primaryUserId);
      if (!secEmail || !priKey) return;
      registerMeta(priKey, {
        canonicalId: link.primaryUserId || "",
        canonicalName: priName,
        canonicalEmail: priEmail,
        isAccount: true,
        aliasEmail: priEmail
      });
      registerMeta(priKey, { aliasEmail: secEmail });
      if (secEmail !== priKey) edgeByKey.set(secEmail, priKey);
      if (priEmail && priEmail !== priKey) edgeByKey.set(priEmail, priKey);
      if (link.secondaryUserId) {
        const suk = normalizeText(link.secondaryUserId);
        if (suk && suk !== priKey) edgeByKey.set(suk, priKey);
      }
      if (link.secondaryName) {
        const snk = normalizeText(link.secondaryName);
        if (snk && snk !== priKey && !edgeByKey.has(snk)) {
          edgeByKey.set(snk, priKey);
          registerMeta(priKey, { aliasName: link.secondaryName });
        }
      }
    });

    // 3. Registrar associações (globais primeiro, depois projeto para precedência local)
    const allAssocs = [
      ...(Array.isArray(globalAssociations) ? globalAssociations : []),
      ...(Array.isArray(associations) ? associations : [])
    ];
    allAssocs.forEach(a => {
      if (!a) return;
      const pName = String(a.primaryName || a.primaryEmail || a.primaryUserId || "").trim();
      const pEmail = normalizeEmail(a.primaryEmail);
      const pId = String(a.primaryUserId || "").trim();
      const targetKey = normalizeText(pName || pEmail || pId);
      if (!targetKey) return;

      registerMeta(targetKey, {
        canonicalId: pId,
        canonicalName: pName,
        canonicalEmail: pEmail,
        isAccount: Boolean(pId || pEmail),
        aliasEmail: pEmail
      });

      const addEdge = (rawSource) => {
        const sk = normalizeText(rawSource);
        if (!sk || sk === targetKey) return;
        edgeByKey.set(sk, targetKey);
      };

      addEdge(a.linkedUserIdOrLocalId);
      addEdge(a.linkedName);
      addEdge(a.linkedEmail);

      if (a.linkedEmail) registerMeta(targetKey, { aliasEmail: a.linkedEmail });
      if (a.linkedName) registerMeta(targetKey, { aliasName: a.linkedName });
      if (pEmail && pEmail !== targetKey) edgeByKey.set(pEmail, targetKey);
      if (pId && normalizeText(pId) !== targetKey) edgeByKey.set(normalizeText(pId), targetKey);
    });

    return {
      edgeByKey,
      nodeMeta,
      associations: allAssocs,
      participants: Array.isArray(participants) ? participants : []
    };
  }

  /**
   * Resolve qualquer ID, e-mail ou nome de responsável para sua identidade canônica final,
   * seguindo cadeias transitivas (A -> B -> C => C) com proteção total contra loops.
   */
  function resolveCanonicalUser(idOrNameOrEmail, ctxOrAssocs) {
    const raw = String(idOrNameOrEmail || "").trim();
    const startKey = normalizeText(raw);
    if (!startKey) {
      return {
        canonicalKey: "",
        canonicalId: "",
        canonicalName: "",
        canonicalEmail: "",
        isAccount: false,
        aliases: [],
        aliasEmails: [],
        matched: false
      };
    }

    const ctx = (ctxOrAssocs && ctxOrAssocs.edgeByKey instanceof Map)
      ? ctxOrAssocs
      : createContext(Array.isArray(ctxOrAssocs) ? { associations: ctxOrAssocs } : (ctxOrAssocs || {}));

    let cur = startKey;
    const visited = new Set([cur]);
    let hops = 0;
    while (ctx.edgeByKey.has(cur) && hops < 32) {
      const next = ctx.edgeByKey.get(cur);
      if (!next || visited.has(next)) break;
      visited.add(next);
      cur = next;
      hops++;
    }

    const meta = ctx.nodeMeta.get(cur);
    if (meta) {
      const aliasEmails = [...new Set([
        ...(meta.canonicalEmail ? [meta.canonicalEmail] : []),
        ...(meta.aliasEmails || [])
      ])];
      return {
        canonicalKey: cur,
        canonicalId: meta.canonicalId || "",
        canonicalName: meta.canonicalName || raw,
        canonicalEmail: meta.canonicalEmail || "",
        isAccount: Boolean(meta.isAccount),
        aliases: (meta.aliases || []).slice(),
        aliasEmails,
        matched: cur !== startKey || Boolean(meta.canonicalEmail || meta.canonicalId)
      };
    }

    return {
      canonicalKey: cur,
      canonicalId: "",
      canonicalName: raw,
      canonicalEmail: normalizeEmail(raw),
      isAccount: Boolean(normalizeEmail(raw)),
      aliases: [],
      aliasEmails: normalizeEmail(raw) ? [normalizeEmail(raw)] : [],
      matched: cur !== startKey
    };
  }

  /**
   * Valida se uma nova associação (source -> target) é segura:
   * - Bloqueia auto-associação (A -> A)
   * - Bloqueia associação circular (A -> B quando B já resolve para A)
   */
  function validateAssociation(sourceIdentifiers, targetIdentifiers, existingAssociations = []) {
    const srcTokens = buildTokenSet(sourceIdentifiers);
    const tgtTokens = buildTokenSet(targetIdentifiers);
    if (!srcTokens.size || !tgtTokens.size) {
      return { ok: false, errorCode: "invalid", error: "Selecione origem e destino válidos." };
    }
    for (const st of srcTokens) {
      if (tgtTokens.has(st)) {
        return { ok: false, errorCode: "self", error: "Não é possível associar um usuário ou responsável a si mesmo." };
      }
    }

    const ctx = createContext({ associations: existingAssociations });
    for (const tt of tgtTokens) {
      const resolvedTarget = resolveCanonicalUser(tt, ctx);
      if (srcTokens.has(resolvedTarget.canonicalKey) || (resolvedTarget.canonicalId && srcTokens.has(normalizeText(resolvedTarget.canonicalId))) || (resolvedTarget.canonicalEmail && srcTokens.has(normalizeText(resolvedTarget.canonicalEmail)))) {
        return { ok: false, errorCode: "cycle", error: "Associação circular bloqueada: o destino já está vinculado a esta origem." };
      }
    }
    return { ok: true };
  }

  /**
   * Identifica responsáveis manuais (sem conta vinculada) no projeto.
   */
  function extractManualResponsibles(tripData, participants = [], associations = []) {
    const participantTokens = new Set();
    (participants || []).forEach(p => {
      buildTokenSet(p).forEach(tk => participantTokens.add(tk));
    });
    const linkedManualTokens = new Set();
    (associations || []).forEach(a => {
      if (a && a.linkedType === "local_responsible") {
        buildTokenSet({ id: a.linkedUserIdOrLocalId, name: a.linkedName }).forEach(tk => linkedManualTokens.add(tk));
      }
    });

    const seen = new Set();
    const out = [];
    const consider = (raw) => {
      const clean = String(raw || "").trim();
      if (!clean) return;
      const k = normalizeText(clean);
      if (!k || seen.has(k) || participantTokens.has(k) || linkedManualTokens.has(k)) return;
      seen.add(k);
      out.push(clean);
    };

    if (Array.isArray(tripData?.assignees)) tripData.assignees.forEach(consider);
    (tripData?.activities || []).forEach(card => {
      if (!card) return;
      consider(card.assignee);
      if (Array.isArray(card.assignees)) card.assignees.forEach(consider);
      if (Array.isArray(card.assigneesList)) {
        card.assigneesList.forEach(it => consider(typeof it === "object" ? it?.name : it));
      }
    });
    if (Array.isArray(tripData?.splitwise?.participants)) {
      tripData.splitwise.participants.forEach(p => {
        if (p && !p.userId && !p.email) consider(p.name);
      });
    }
    return out.sort((a, b) => a.localeCompare(b));
  }

  /**
   * Sugestão proativa: encontra responsáveis manuais com nome/sigla parecido
   * com o convidado (nome completo, nickname ou prefixo do e-mail).
   */
  function findSimilarManualResponsibles(manualNames = [], { name = "", nickname = "", email = "" } = {}) {
    const emailLocal = String(email || "").split("@")[0].replace(/[._\-+0-9]+/g, " ").trim();
    const targetParts = [
      normalizeText(nickname),
      normalizeText(name),
      normalizeText(emailLocal)
    ].filter(Boolean);
    const targetWords = new Set();
    targetParts.forEach(p => p.split(" ").filter(w => w.length >= 2).forEach(w => targetWords.add(w)));

    if (!targetParts.length) return [];

    const scored = [];
    (manualNames || []).forEach(raw => {
      const clean = String(raw || "").trim();
      const norm = normalizeText(clean);
      if (!norm) return;
      let score = 0;

      if (targetParts.includes(norm)) {
        score = 100;
      } else {
        const manualWords = norm.split(" ").filter(w => w.length >= 2);
        const firstManual = manualWords[0] || norm;
        for (const tp of targetParts) {
          const tpFirst = tp.split(" ")[0];
          if (tpFirst && firstManual === tpFirst && firstManual.length >= 3) {
            score = Math.max(score, 88);
          } else if (norm.length >= 3 && (tp.includes(norm) || norm.includes(tp))) {
            score = Math.max(score, 76);
          }
        }
        if (score === 0 && manualWords.length) {
          const overlap = manualWords.filter(w => targetWords.has(w));
          if (overlap.length > 0) score = Math.min(82, 55 + overlap.length * 15);
        }
      }

      if (score >= 60) {
        scored.push({ name: clean, score });
      }
    });

    scored.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    return scored;
  }

  function cardHasTravelForTokens(card, tokens) {
    if (!card) return false;
    let found = false;
    if (Array.isArray(card.assigneesList)) {
      for (const it of card.assigneesList) {
        const nm = normalizeText(typeof it === "object" ? it?.name : it);
        if (!tokens.has(nm)) continue;
        if (it && typeof it === "object" && (it.travels || sanitizeDateTime(it.travelStart) || sanitizeDateTime(it.travelEnd))) {
          found = true;
          break;
        }
      }
    }
    if (!found && card.assignee && tokens.has(normalizeText(card.assignee))) {
      if (card.assigneeTravels || sanitizeDateTime(card.assigneeTravelStart) || sanitizeDateTime(card.assigneeTravelEnd)) {
        found = true;
      }
    }
    return found;
  }

  function cardReferencesTokens(card, tokens) {
    if (!card) return false;
    if (tokens.has(normalizeText(card.assignee))) return true;
    if (Array.isArray(card.assignees) && card.assignees.some(x => tokens.has(normalizeText(x)))) return true;
    if (Array.isArray(card.assigneesList) && card.assigneesList.some(it => tokens.has(normalizeText(typeof it === "object" ? it?.name : it)))) return true;
    if (tokens.has(normalizeText(card.createdBy)) || tokens.has(normalizeText(card.authorName))) return true;
    return false;
  }

  /**
   * Prévia de Impacto em Tempo Real (sem mutar tripData):
   * Conta cartões, itens de checklist, viagens, despesas e ações adotadas.
   */
  function computeTransferImpact(tripData, sourceInfo) {
    const tokens = buildTokenSet(sourceInfo);
    const stats = { cards: 0, checklists: 0, travels: 0, expenses: 0, actionsLog: 0 };
    if (!tripData || !tokens.size) return stats;

    const activities = Array.isArray(tripData.activities) ? tripData.activities : [];
    activities.forEach(card => {
      if (!card) return;
      const onCard = cardReferencesTokens(card, tokens);
      if (onCard) stats.cards++;
      if (cardHasTravelForTokens(card, tokens)) stats.travels++;
      if (onCard && (card.finDirection === "expense" || Number(card.actualAmount) > 0 || Number(card.amount) > 0 || Number(card.extraCost) > 0)) {
        stats.expenses++;
      }

      const chkLists = [];
      if (Array.isArray(card.checklist)) chkLists.push(card.checklist);
      if (Array.isArray(card.checklists)) chkLists.push(card.checklists);
      chkLists.forEach(list => {
        list.forEach(item => {
          if (!item) return;
          const itemMatches = tokens.has(normalizeText(item.assignee)) ||
            tokens.has(normalizeText(item.responsible)) ||
            tokens.has(normalizeText(item.owner));
          if (itemMatches || onCard) stats.checklists++;
        });
      });

      if (Array.isArray(card.actionsLog)) {
        card.actionsLog.forEach(entry => {
          if (!entry) return;
          if (
            tokens.has(normalizeText(entry.authorName)) ||
            tokens.has(normalizeText(entry.authorEmail)) ||
            tokens.has(normalizeText(entry.authorId))
          ) {
            stats.actionsLog++;
          }
        });
      }
    });

    // Splitwise expenses / settlements
    const sw = tripData.splitwise;
    if (sw && Array.isArray(sw.participants)) {
      const matchedPIds = new Set(
        sw.participants
          .filter(p => p && (tokens.has(normalizeText(p.name)) || tokens.has(normalizeText(p.email)) || tokens.has(normalizeText(p.userId))))
          .map(p => p.id)
      );
      if (matchedPIds.size && Array.isArray(sw.expenses)) {
        sw.expenses.forEach(exp => {
          if (!exp) return;
          const isPayer = matchedPIds.has(exp.paidBy) || (Array.isArray(exp.payers) && exp.payers.some(py => py && matchedPIds.has(py.participantId)));
          const inShares = Array.isArray(exp.shares) && exp.shares.some(sh => sh && matchedPIds.has(sh.participantId));
          const inParticipants = Array.isArray(exp.participants) && exp.participants.some(pid => matchedPIds.has(pid));
          const inSplits = exp.splits && typeof exp.splits === "object" && Object.keys(exp.splits).some(pid => matchedPIds.has(pid));
          if (isPayer || inParticipants || inSplits || inShares) stats.expenses++;
        });
      }
    }

    return stats;
  }

  /** v219 (A-18): soma as entradas (payers/shares) de participantes unificados. */
  function mergeSplitwiseEntries(list, mergeIds, tid) {
    const out = [];
    const byId = new Map();
    list.forEach(item => {
      if (!item || typeof item !== "object") return;
      const pid = mergeIds.has(item.participantId) ? tid : item.participantId;
      const prev = byId.get(pid);
      if (!prev) {
        const next = { ...item, participantId: pid };
        byId.set(pid, next);
        out.push(next);
        return;
      }
      ["amountCents", "percent", "weight"].forEach(k => {
        if (item[k] !== undefined || prev[k] !== undefined) prev[k] = (Number(prev[k]) || 0) + (Number(item[k]) || 0);
      });
      if (item.included !== undefined || prev.included !== undefined) prev.included = prev.included !== false || item.included !== false;
    });
    return out;
  }

  function pushMergedAssigneeLeg(list, raw) {
    // E2: regra única de trechos — delega ao motor de viagens quando carregado
    const engine = (typeof globalThis !== "undefined") ? globalThis.MyPlanTravelEngine : null;
    if (engine?.pushAssigneeLeg) return engine.pushAssigneeLeg(list, raw, normalizeText);
    const clean = String(raw?.name || "").trim();
    if (!clean) return list;
    const k = normalizeText(clean);
    const entry = {
      name: clean,
      travels: Boolean(raw.travels),
      travelMode: sanitizeMode(raw.travelMode),
      travelStart: sanitizeDateTime(raw.travelStart),
      travelEnd: sanitizeDateTime(raw.travelEnd)
    };
    const same = list.filter(e => normalizeText(e.name) === k);
    if (!same.length) {
      list.push(entry);
      return list;
    }
    const hasDates = Boolean(entry.travelStart || entry.travelEnd);
    const identical = same.find(e => e.travelStart === entry.travelStart && e.travelEnd === entry.travelEnd);
    if (entry.travels && hasDates && !identical) {
      list.push(entry);
      return list;
    }
    const ex = identical || same[0];
    if (entry.travels) ex.travels = true;
    if (!ex.travelMode && entry.travelMode) ex.travelMode = entry.travelMode;
    if (!ex.travelStart && entry.travelStart) ex.travelStart = entry.travelStart;
    if (!ex.travelEnd && entry.travelEnd) ex.travelEnd = entry.travelEnd;
    return list;
  }

  /**
   * Executa a transferência atômica completa de todos os vínculos de `sourceInfo`
   * para `targetInfo` dentro de `tripData` (sem duplicar o mesmo usuário no mesmo cartão).
   */
  function applyAssociationTransferToTripData(tripData, sourceInfo, targetInfo, opts = {}) {
    const stats = computeTransferImpact(tripData, sourceInfo);
    const tokens = buildTokenSet(sourceInfo);
    const targetName = String(targetInfo?.name || targetInfo?.displayName || targetInfo?.email || "").trim();
    const targetEmail = normalizeEmail(targetInfo?.email);
    const targetUserId = String(targetInfo?.userId || targetInfo?.id || "").trim();
    const removeSourceFromList = opts.removeSourceFromList !== false;
    const addTargetToList = opts.addTargetToList !== false;

    if (!tripData || !tokens.size || !targetName) {
      return { changed: false, stats };
    }

    let changed = false;
    const targetKey = normalizeText(targetName);

    // 1. Cartões / Eventos (Pro e Pessoal)
    if (Array.isArray(tripData.activities)) {
      tripData.activities.forEach(card => {
        if (!card) return;
        let cardMutated = false;

        if (card.assignee && tokens.has(normalizeText(card.assignee))) {
          card.assignee = targetName;
          cardMutated = true;
        }

        if (Array.isArray(card.assignees)) {
          const nextAssignees = [];
          const seenA = new Set();
          let arrChanged = false;
          card.assignees.forEach(nm => {
            const clean = String(nm || "").trim();
            if (!clean) return;
            const replaced = tokens.has(normalizeText(clean)) ? targetName : clean;
            if (replaced !== clean) arrChanged = true;
            const rk = normalizeText(replaced);
            if (!seenA.has(rk)) {
              seenA.add(rk);
              nextAssignees.push(replaced);
            } else {
              arrChanged = true;
            }
          });
          if (arrChanged) {
            card.assignees = nextAssignees;
            cardMutated = true;
          }
        }

        if (Array.isArray(card.assigneesList)) {
          const nextList = [];
          let listChanged = false;
          card.assigneesList.forEach(it => {
            const obj = (it && typeof it === "object") ? { ...it } : { name: String(it || "") };
            const origName = String(obj.name || "").trim();
            if (!origName) return;
            if (tokens.has(normalizeText(origName))) {
              obj.name = targetName;
              listChanged = true;
            }
            const beforeLen = nextList.length;
            pushMergedAssigneeLeg(nextList, obj);
            if (nextList.length === beforeLen) listChanged = true;
          });
          if (listChanged) {
            card.assigneesList = nextList;
            if (nextList.length) {
              card.assignee = nextList[0].name;
              card.assigneeTravels = Boolean(nextList[0].travels);
              if (nextList[0].travelMode) card.assigneeTravelMode = nextList[0].travelMode;
              if (nextList[0].travelStart) card.assigneeTravelStart = nextList[0].travelStart;
              if (nextList[0].travelEnd) card.assigneeTravelEnd = nextList[0].travelEnd;
            }
            cardMutated = true;
          }
        }

        if (card.createdBy && tokens.has(normalizeText(card.createdBy))) {
          card.createdBy = targetName;
          cardMutated = true;
        }
        if (card.authorName && tokens.has(normalizeText(card.authorName))) {
          card.authorName = targetName;
          cardMutated = true;
        }

        // Checklists dentro do cartão
        ["checklist", "checklists"].forEach(field => {
          if (!Array.isArray(card[field])) return;
          card[field].forEach(item => {
            if (!item) return;
            ["assignee", "responsible", "owner"].forEach(k => {
              if (item[k] && tokens.has(normalizeText(item[k]))) {
                item[k] = targetName;
                cardMutated = true;
              }
            });
          });
        });

        // Ações Adotadas (actionsLog)
        if (Array.isArray(card.actionsLog)) {
          card.actionsLog.forEach(entry => {
            if (!entry) return;
            if (
              tokens.has(normalizeText(entry.authorName)) ||
              tokens.has(normalizeText(entry.authorEmail)) ||
              tokens.has(normalizeText(entry.authorId))
            ) {
              entry.authorName = targetName;
              if (targetEmail) entry.authorEmail = targetEmail;
              if (targetUserId) entry.authorId = targetUserId;
              cardMutated = true;
            }
          });
        }

        if (cardMutated) changed = true;
      });
    }

    // 2. Lista de responsáveis do projeto (`tripData.assignees`)
    if (Array.isArray(tripData.assignees)) {
      const next = [];
      const seen = new Set();
      let listChanged = false;
      tripData.assignees.forEach(nm => {
        const clean = String(nm || "").trim();
        if (!clean) return;
        const k = normalizeText(clean);
        if (tokens.has(k)) {
          listChanged = true;
          if (!removeSourceFromList && !seen.has(k)) {
            seen.add(k);
            next.push(clean);
          }
          if (!seen.has(targetKey)) {
            seen.add(targetKey);
            next.push(targetName);
          }
          return;
        }
        if (!seen.has(k)) {
          seen.add(k);
          next.push(clean);
        }
      });
      if (!seen.has(targetKey) && addTargetToList) {
        next.push(targetName);
        listChanged = true;
      }
      if (listChanged) {
        tripData.assignees = next;
        changed = true;
      }
    }

    // 3. Configurações de Controle / Viagens (Posto/Graduação por pessoa)
    //    Caminho real: tripData.params.travelFinance.assigneeRanks, chaves em minúsculas (name.toLowerCase()).
    //    Mantém compatibilidade com o caminho legado tripData.travelFinance.personRanks.
    const targetRankKey = String(targetName || "").trim().toLowerCase();
    const migrateRankMap = (ranks) => {
      if (!ranks || typeof ranks !== "object" || !targetRankKey) return;
      Object.keys(ranks).forEach(rk => {
        const nk = normalizeText(rk);
        if (!tokens.has(nk) || rk === targetRankKey) return;
        if (!ranks[targetRankKey]) ranks[targetRankKey] = ranks[rk];
        delete ranks[rk];
        changed = true;
      });
    };
    migrateRankMap(tripData.params?.travelFinance?.assigneeRanks);
    migrateRankMap(tripData.travelFinance?.personRanks);

    // 3.1 Atas de reunião: participantes e autores registrados como texto
    (Array.isArray(tripData.activities) ? tripData.activities : []).forEach(card => {
      (Array.isArray(card?.minutes) ? card.minutes : []).forEach(m => {
        if (!m || typeof m !== "object") return;
        if (Array.isArray(m.participants)) {
          const seenP = new Set();
          const nextP = [];
          let pChanged = false;
          m.participants.forEach(p => {
            const isObj = p && typeof p === "object";
            const nm = String(isObj ? (p.name || "") : (p || "")).trim();
            if (!nm) return;
            let out = p;
            if (tokens.has(normalizeText(nm)) || (isObj && (tokens.has(normalizeText(p.email)) || tokens.has(normalizeText(p.userId))))) {
              out = isObj ? { ...p, name: targetName, ...(targetEmail ? { email: targetEmail } : {}), ...(targetUserId ? { userId: targetUserId } : {}) } : targetName;
              pChanged = true;
            }
            const k = normalizeText(isObj ? out.name : out);
            if (seenP.has(k)) { pChanged = true; return; }
            seenP.add(k);
            nextP.push(out);
          });
          if (pChanged) { m.participants = nextP; changed = true; }
        }
        ["authorName", "createdBy", "secretary", "chair"].forEach(fk => {
          if (typeof m[fk] === "string" && m[fk] && tokens.has(normalizeText(m[fk]))) {
            m[fk] = targetName;
            changed = true;
          }
        });
      });
    });

    // 4. Splitwise (Divisão de Despesas — Modo Pessoal)
    const sw = tripData.splitwise;
    if (sw && Array.isArray(sw.participants)) {
      const srcParticipants = sw.participants.filter(p =>
        p && (tokens.has(normalizeText(p.name)) || tokens.has(normalizeText(p.email)) || tokens.has(normalizeText(p.userId)))
      );
      if (srcParticipants.length) {
        let targetParticipant = sw.participants.find(p =>
          p && (
            normalizeText(p.name) === targetKey ||
            (targetEmail && normalizeEmail(p.email) === targetEmail) ||
            (targetUserId && p.userId === targetUserId)
          ) && !srcParticipants.includes(p)
        );

        if (!targetParticipant) {
          // Renomeia o primeiro participante encontrado para o destino canônico
          targetParticipant = srcParticipants[0];
          targetParticipant.name = targetName;
          if (targetEmail) targetParticipant.email = targetEmail;
          if (targetUserId) targetParticipant.userId = targetUserId;
          changed = true;
        }

        const mergeIds = new Set(srcParticipants.filter(p => p.id !== targetParticipant.id).map(p => p.id));
        if (mergeIds.size) {
          const tid = targetParticipant.id;
          if (Array.isArray(sw.expenses)) {
            sw.expenses.forEach(exp => {
              if (!exp) return;
              if (mergeIds.has(exp.paidBy)) exp.paidBy = tid;
              if (Array.isArray(exp.participants)) {
                exp.participants = [...new Set(exp.participants.map(pid => mergeIds.has(pid) ? tid : pid))];
              }
              if (exp.splits && typeof exp.splits === "object") {
                const nextSplits = {};
                Object.entries(exp.splits).forEach(([pid, val]) => {
                  const dest = mergeIds.has(pid) ? tid : pid;
                  nextSplits[dest] = (Number(nextSplits[dest]) || 0) + (Number(val) || 0);
                });
                exp.splits = nextSplits;
              }
              /* v219 (A-18): o modelo real do Splitwise usa exp.payers e exp.shares
                 ({ participantId, amountCents | percent | weight | included }).
                 Entradas do mesmo participante são somadas para o saldo fechar. */
              if (Array.isArray(exp.payers)) exp.payers = mergeSplitwiseEntries(exp.payers, mergeIds, tid);
              if (Array.isArray(exp.shares)) exp.shares = mergeSplitwiseEntries(exp.shares, mergeIds, tid);
            });
          }
          if (Array.isArray(sw.settlements)) {
            sw.settlements.forEach(st => {
              if (!st) return;
              if (mergeIds.has(st.fromId)) st.fromId = tid;
              if (mergeIds.has(st.toId)) st.toId = tid;
            });
            // acerto de alguém consigo mesmo não existe depois da unificação
            sw.settlements = sw.settlements.filter(st => !st || st.fromId !== st.toId);
          }
          sw.participants = sw.participants.filter(p => !mergeIds.has(p.id));
          changed = true;
        }
      }
    }

    // 5. Filtros salvos / preferências de projeto
    ["savedFilters", "defaultFilters", "filters"].forEach(fk => {
      const f = tripData[fk];
      if (!f) return;
      if (Array.isArray(f)) {
        f.forEach(item => {
          if (item && item.assignee && tokens.has(normalizeText(item.assignee))) {
            item.assignee = targetName;
            changed = true;
          }
        });
      } else if (typeof f === "object" && f.assignee && tokens.has(normalizeText(f.assignee))) {
        f.assignee = targetName;
        changed = true;
      }
    });

    return { changed, stats };
  }

  /** Parte do e-mail antes do @ ("perdonarop@fab.mil.br" -> "perdonarop"). */
  function emailLocalPart(raw) {
    const s = String(raw || "").trim();
    const at = s.indexOf("@");
    if (at === 0) return "";
    return at > 0 ? s.slice(0, at) : s;
  }

  /**
   * v140 — Rótulo único de uma pessoa (nunca o e-mail completo):
   * apelido definido pelo dono do projeto > apelido do próprio usuário >
   * parte do e-mail antes do @ > nome completo.
   */
  function resolveMemberLabel({ projectNickname = "", nickname = "", email = "", name = "" } = {}) {
    const pn = String(projectNickname || "").trim();
    if (pn) return pn;
    const nk = String(nickname || "").trim();
    if (nk) return nk;
    const em = String(email || "").trim();
    if (em.includes("@")) {
      const local = emailLocalPart(em);
      if (local) return local;
    }
    const nm = String(name || "").trim();
    return nm.includes("@") ? emailLocalPart(nm) : nm;
  }

  /**
   * v140 — Unificação aplicada aos dados do projeto: cada pessoa aparece uma
   * única vez, pelo seu rótulo atual. Reescreve nomes antigos, nome completo,
   * e-mails e responsáveis avulsos associados para o rótulo do usuário
   * principal (cartões, checklists, ações adotadas, viagens, atas, divisão de
   * despesas e filtros). Idempotente; devolve { changed }.
   * @param participants [{ displayName, email, userId, name, nickname, secondaryEmails, aliases }]
   * @param associations associações do projeto (primaryName = rótulo atual do destino)
   */
  function canonicalizeTripIdentities(tripData, { participants = [], associations = [] } = {}) {
    if (!tripData || typeof tripData !== "object") return { changed: false };
    const before = JSON.stringify(tripData);
    const parts = (Array.isArray(participants) ? participants : []).filter(p => p && String(p.displayName || "").trim());
    const labelOwner = new Map();
    parts.forEach((p, i) => {
      const k = normalizeText(p.displayName);
      if (k && !labelOwner.has(k)) labelOwner.set(k, i);
    });
    const rawTokensOf = p => [
      p.email,
      ...(Array.isArray(p.secondaryEmails) ? p.secondaryEmails.map(se => (se && typeof se === "object") ? se.email : se) : []),
      p.name,
      p.nickname,
      ...(Array.isArray(p.aliases) ? p.aliases : [])
    ];
    const tokenOwners = new Map();
    parts.forEach((p, i) => rawTokensOf(p).forEach(raw => {
      const k = normalizeText(raw);
      if (!k) return;
      if (!tokenOwners.has(k)) tokenOwners.set(k, new Set());
      tokenOwners.get(k).add(i);
    }));

    parts.forEach((p, i) => {
      const label = String(p.displayName).trim();
      const own = normalizeText(label);
      const aliases = [];
      const seen = new Set();
      rawTokensOf(p).forEach(raw => {
        const k = normalizeText(raw);
        if (!k || k === own || seen.has(k)) return;
        if ((tokenOwners.get(k) || new Set()).size > 1) return; // ambíguo: duas pessoas
        if (labelOwner.has(k) && labelOwner.get(k) !== i) return; // é o rótulo de outra pessoa
        seen.add(k);
        aliases.push(String(raw).trim());
      });
      if (!aliases.length) return;
      applyAssociationTransferToTripData(tripData, { aliases }, {
        name: label,
        email: p.email || "",
        userId: p.userId || ""
      }, { addTargetToList: false });
    });

    (Array.isArray(associations) ? associations : []).forEach(a => {
      if (!a) return;
      if (a.linkedType !== "local_responsible" && a.transferExisting === false) return;
      const target = String(a.primaryName || "").trim();
      const tk = normalizeText(target);
      if (!tk) return;
      const aliases = [
        a.linkedName,
        a.linkedEmail,
        a.linkedType === "local_responsible" ? a.linkedUserIdOrLocalId : "",
        ...(Array.isArray(a.formerPrimaryNames) ? a.formerPrimaryNames : [])
      ]
        .map(x => String(x || "").trim())
        .filter(x => {
          const k = normalizeText(x);
          if (!k || k === tk) return false;
          // um responsável avulso nunca engole o rótulo atual de outra pessoa do projeto
          if (a.linkedType === "local_responsible" && labelOwner.has(k)) return false;
          return true;
        });
      if (!aliases.length) return;
      const pid = String(a.primaryUserId || "");
      applyAssociationTransferToTripData(tripData, { aliases }, {
        name: target,
        email: a.primaryEmail || "",
        userId: pid.includes("@") ? "" : pid
      }, { addTargetToList: false });
    });

    return { changed: JSON.stringify(tripData) !== before };
  }

  /**
   * Rótulo de exibição de um responsável (nome, apelido ou e-mail):
   * apelido do grupo unificado || apelido || nome completo || e-mail.
   * Nunca devolve o e-mail cru quando existe apelido/nome em qualquer conta
   * do grupo (os participantes já chegam com displayName do servidor).
   */
  function resolveDisplayName(assigneeOrEmail, ctxOrAssocs) {
    const raw = String(assigneeOrEmail == null ? "" : assigneeOrEmail).trim();
    if (!raw) return "";
    const r = resolveCanonicalUser(raw, ctxOrAssocs);
    const name = String(r?.canonicalName || "").trim();
    if (name && !name.includes("@")) return name;
    // v140: nunca o e-mail completo — usa a parte antes do @.
    return emailLocalPart(name || raw) || raw;
  }

  return {
    normalizeText,
    normalizeEmail,
    buildTokenSet,
    createContext,
    resolveCanonicalUser,
    resolveDisplayName,
    emailLocalPart,
    resolveMemberLabel,
    canonicalizeTripIdentities,
    validateAssociation,
    extractManualResponsibles,
    findSimilarManualResponsibles,
    computeTransferImpact,
    applyAssociationTransferToTripData
  };
});
