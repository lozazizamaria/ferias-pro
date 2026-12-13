/* ==========================================================================
   Ziza — Desfazer associação de usuários (v148)
   Ao associar duas pessoas, os cartões e listas do projeto são reescritos
   com o nome do usuário principal. Para que "Desvincular" volte exatamente
   ao que era antes, guardamos o antes/depois de cada campo de pessoa que
   mudou. Ao desvincular, cada campo só volta ao valor antigo se ainda
   estiver igual ao que a associação deixou (edições feitas depois são
   preservadas e contadas como "mantidas").
   Módulo puro (sem DOM, sem banco).
   ========================================================================== */
"use strict";

/** Campos de pessoa dentro de cada cartão. */
const CARD_FIELDS = [
  "assignee", "assignees", "assigneesList",
  "assigneeTravels", "assigneeTravelMode", "assigneeTravelStart", "assigneeTravelEnd",
  "createdBy", "authorName", "checklist", "checklists", "actionsLog", "minutes"
];

/** Campos de pessoa no nível do projeto (caminhos com ponto). */
const TRIP_PATHS = [
  "assignees",
  "params.travelFinance.assigneeRanks",
  "travelFinance.personRanks",
  "splitwise",
  "savedFilters", "defaultFilters", "filters"
];

const MAX_UNDO_BYTES = 2 * 1024 * 1024;

const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function getPath(obj, path) {
  return path.split(".").reduce((o, k) => (o && typeof o === "object" ? o[k] : undefined), obj);
}

function setPath(obj, path, value) {
  const keys = path.split(".");
  let o = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    if (!o[keys[i]] || typeof o[keys[i]] !== "object") {
      if (value === undefined) return;
      o[keys[i]] = {};
    }
    o = o[keys[i]];
  }
  const last = keys[keys.length - 1];
  if (value === undefined) delete o[last];
  else o[last] = value;
}

function pickCard(card) {
  const out = {};
  CARD_FIELDS.forEach(f => { if (card && card[f] !== undefined) out[f] = clone(card[f]); });
  return out;
}

/** Foto dos campos de pessoa do projeto, antes de associar. */
function captureState(tripData) {
  const cards = {};
  (Array.isArray(tripData?.activities) ? tripData.activities : []).forEach(c => {
    if (c && c.id) cards[c.id] = pickCard(c);
  });
  const trip = {};
  TRIP_PATHS.forEach(p => { const v = getPath(tripData, p); if (v !== undefined) trip[p] = clone(v); });
  return { cards, trip };
}

/**
 * Compara a foto de antes com o estado atual e devolve só o que mudou:
 * { cards: [{ id, before: {campo: valor}, after: {campo: valor} }], trip: [{ path, before, after }] }
 * Valor ausente é guardado como null com a marca em `missing` para poder apagar o campo.
 */
function buildUndo(beforeState, tripData) {
  const after = captureState(tripData);
  const cards = [];
  Object.keys(beforeState?.cards || {}).forEach(id => {
    const b = beforeState.cards[id] || {};
    const a = after.cards[id];
    if (!a) return; // cartão apagado depois: nada a desfazer
    const entry = { id, before: {}, after: {}, missingBefore: [], missingAfter: [] };
    CARD_FIELDS.forEach(f => {
      if (same(b[f], a[f])) return;
      if (b[f] === undefined) entry.missingBefore.push(f); else entry.before[f] = b[f];
      if (a[f] === undefined) entry.missingAfter.push(f); else entry.after[f] = a[f];
    });
    if (Object.keys(entry.before).length || Object.keys(entry.after).length || entry.missingBefore.length || entry.missingAfter.length) {
      if (!entry.missingBefore.length) delete entry.missingBefore;
      if (!entry.missingAfter.length) delete entry.missingAfter;
      cards.push(entry);
    }
  });
  const trip = [];
  TRIP_PATHS.forEach(p => {
    const b = beforeState?.trip?.[p];
    const a = after.trip[p];
    if (same(b, a)) return;
    trip.push({ path: p, before: b === undefined ? null : b, after: a === undefined ? null : a, missingBefore: b === undefined, missingAfter: a === undefined });
  });
  const undo = { v: 1, cards, trip };
  if (JSON.stringify(undo).length > MAX_UNDO_BYTES) return { v: 1, cards: [], trip: [], tooLarge: true };
  return undo;
}

/**
 * Volta os campos ao valor de antes da associação.
 * @returns { restored, kept } — campos restaurados e campos mantidos (editados depois).
 */
function applyUndo(tripData, undo) {
  let restored = 0;
  let kept = 0;
  if (!tripData || !undo || typeof undo !== "object") return { restored, kept };
  const byId = new Map((Array.isArray(tripData.activities) ? tripData.activities : []).filter(c => c && c.id).map(c => [c.id, c]));
  (Array.isArray(undo.cards) ? undo.cards : []).forEach(entry => {
    const card = byId.get(entry.id);
    if (!card) return;
    const fields = new Set([
      ...Object.keys(entry.before || {}), ...Object.keys(entry.after || {}),
      ...(entry.missingBefore || []), ...(entry.missingAfter || [])
    ]);
    fields.forEach(f => {
      if (!CARD_FIELDS.includes(f)) return;
      const expected = (entry.missingAfter || []).includes(f) ? undefined : entry.after?.[f];
      if (!same(card[f], expected)) { kept++; return; }
      const prev = (entry.missingBefore || []).includes(f) ? undefined : entry.before?.[f];
      if (prev === undefined) delete card[f]; else card[f] = clone(prev);
      restored++;
    });
  });
  (Array.isArray(undo.trip) ? undo.trip : []).forEach(t => {
    if (!TRIP_PATHS.includes(t.path)) return;
    const expected = t.missingAfter ? undefined : t.after;
    if (!same(getPath(tripData, t.path), expected)) { kept++; return; }
    setPath(tripData, t.path, t.missingBefore ? undefined : clone(t.before));
    restored++;
  });
  return { restored, kept };
}

module.exports = { captureState, buildUndo, applyUndo, CARD_FIELDS, TRIP_PATHS };
