"use strict";
/* ==========================================================================
   Ziza — v219 (A-20): junção por item das coleções que não são cartões.
   Quando duas pessoas salvam o mesmo projeto a partir de versões diferentes,
   o servidor já juntava os cartões um a um (v158). As demais coleções
   (documentos ricos, mapas mentais, Bizagi, RAID, automações, checklist,
   lixeira e os itens do Splitwise) eram trocadas inteiras pela versão de quem
   salvou por último. Agora o cliente informa quais itens mudou e quais apagou
   desde a versão base; o servidor parte da sua versão atual e aplica só isso.
   Sem informação por item (cliente antigo), vale o comportamento anterior.
   ========================================================================== */

/** Coleções juntadas por id. "a.b" = array b dentro do objeto a. */
const MERGEABLE_COLLECTIONS = [
  "richDocs", "mindmaps", "bizagi", "raid", "automations", "checklist", "trash",
  "splitwise.participants", "splitwise.expenses", "splitwise.settlements"
];
const MAX_IDS = 20000;

const isIdItem = x => x && typeof x === "object" && !Array.isArray(x) && (typeof x.id === "string" || typeof x.id === "number") && String(x.id) !== "";

function getPath(obj, p) {
  const [a, b] = p.split(".");
  if (!obj || typeof obj !== "object") return undefined;
  if (!b) return obj[a];
  const o = obj[a];
  return o && typeof o === "object" && !Array.isArray(o) ? o[b] : undefined;
}

/** Diferença por item de uma coleção entre a versão base e a atual (usado no cliente e nos testes). */
function diffCollection(baseArr, curArr) {
  const base = new Map((Array.isArray(baseArr) ? baseArr : []).filter(isIdItem).map(x => [String(x.id), JSON.stringify(x)]));
  const changed = [];
  const seen = new Set();
  (Array.isArray(curArr) ? curArr : []).forEach(x => {
    if (!isIdItem(x)) return;
    const id = String(x.id);
    seen.add(id);
    if (base.get(id) !== JSON.stringify(x)) changed.push(id);
  });
  const deleted = [...base.keys()].filter(id => !seen.has(id));
  return { changed, deleted };
}

/** Junta uma coleção: versão do servidor + itens alterados/novos do cliente − itens apagados pelo cliente. */
function mergeCollection(serverArr, clientArr, diff) {
  const ids = v => new Set((Array.isArray(v) ? v : []).map(x => String(x ?? "")).filter(Boolean).slice(0, MAX_IDS));
  const changed = ids(diff && diff.changed);
  const deleted = ids(diff && diff.deleted);
  const clientList = Array.isArray(clientArr) ? clientArr : [];
  const clientById = new Map(clientList.filter(isIdItem).map(x => [String(x.id), x]));
  const out = (Array.isArray(serverArr) ? serverArr : []).filter(x => !(isIdItem(x) && deleted.has(String(x.id)) && !changed.has(String(x.id))));
  const pos = new Map(out.map((x, i) => [isIdItem(x) ? String(x.id) : `#${i}`, i]));
  for (const id of changed) {
    const item = clientById.get(id);
    if (!item) continue;
    if (pos.has(id)) { out[pos.get(id)] = item; continue; }
    const at = Math.max(0, Math.min(out.length, clientList.indexOf(item)));
    out.splice(at, 0, item);
    out.forEach((x, i) => pos.set(isIdItem(x) ? String(x.id) : `#${i}`, i));
  }
  return out;
}

/**
 * Aplica a junção por item às coleções informadas em changes.items. Recebe o
 * objeto já montado (out = servidor + chaves do cliente) e devolve-o ajustado.
 */
function mergeCollections(out, serverData, clientData, items) {
  if (!out || !items || typeof items !== "object") return out;
  for (const p of MERGEABLE_COLLECTIONS) {
    const diff = items[p];
    if (!diff || typeof diff !== "object") continue;
    const serverArr = getPath(serverData, p);
    const clientArr = getPath(clientData, p);
    if (!Array.isArray(clientArr)) continue; // o cliente não tem a coleção: mantém o que já foi decidido
    const merged = mergeCollection(Array.isArray(serverArr) ? serverArr : [], clientArr, diff);
    const [a, b] = p.split(".");
    if (!b) out[a] = merged;
    else {
      if (!out[a] || typeof out[a] !== "object" || Array.isArray(out[a])) out[a] = {};
      out[a] = { ...out[a], [b]: merged };
    }
  }
  return out;
}

module.exports = { MERGEABLE_COLLECTIONS, diffCollection, mergeCollection, mergeCollections, getPath };
