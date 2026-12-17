"use strict";
/* ============================================================================
   Ziza — Unificação de cartões vinculados (v186)
   Função pura usada pela interface e pelo Ziza (WhatsApp). Os cartões absorvidos
   não são apagados: ficam arquivados (archived=true, mergedInto=<principal>) e
   o histórico da fusão fica em principal.merges[], para poder ser desfeita.
   ============================================================================ */

function clone(v) {
  return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
}
function idOf(x) {
  return String(x || "").trim();
}
const FILL_IF_EMPTY = ["start", "end", "priority"];
const NOTE_SEP = "\n\n---\n## ";

/** Grupo de vínculos: cartões ligados direta ou indiretamente a `cardId` (ignora arquivados e excluídos). */
function linkedGroup(activities, cardId) {
  const list = (activities || []).filter(a => a && a.id);
  const byId = new Map(list.map(a => [String(a.id), a]));
  const start = idOf(cardId);
  if (!byId.has(start) || byId.get(start).archived || byId.get(start).deletedAt) return [];
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) {
    const cur = byId.get(queue.shift());
    const out = new Set((cur.relatedCardIds || []).map(idOf));
    // vínculo registrado só do outro lado também conta
    list.forEach(a => { if ((a.relatedCardIds || []).map(idOf).includes(String(cur.id))) out.add(String(a.id)); });
    out.forEach(id => {
      const t = byId.get(id);
      if (!t || seen.has(id) || t.archived || t.deletedAt) return;
      seen.add(id);
      queue.push(id);
    });
  }
  return [...seen].map(id => byId.get(id));
}

/**
 * Une `absorbedIds` ao cartão `principalId` em trip.data.activities.
 * `attachments` é o mapa db.attachments (mutado: anexos passam a apontar ao principal).
 * Retorna { ok, error?, mergeId?, absorbed? }.
 */
function mergeCards(trip, attachments, principalId, absorbedIds) {
  const acts = Array.isArray(trip?.data?.activities) ? trip.data.activities : [];
  const pid = idOf(principalId);
  const ids = [...new Set((absorbedIds || []).map(idOf).filter(id => id && id !== pid))];
  const principal = acts.find(a => a && a.id === pid);
  if (!principal || principal.archived || principal.deletedAt) return { ok: false, error: "PRINCIPAL_NOT_FOUND" };
  if (!ids.length) return { ok: false, error: "NOTHING_TO_MERGE" };
  const absorbed = ids.map(id => acts.find(a => a && a.id === id));
  if (absorbed.some(a => !a || a.archived || a.deletedAt)) return { ok: false, error: "ABSORBED_NOT_FOUND" };

  const now = new Date().toISOString();
  const mergeId = `merge_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const attOf = cid => Object.values(attachments || {}).filter(m => m && m.activityId === cid).map(m => m.id);

  // Estado do principal ANTES da fusão (para desfazer)
  const before = clone({
    notes: principal.notes || "", subtasks: principal.subtasks || [], minutes: principal.minutes || [],
    tags: principal.tags || [], attachments: principal.attachments || [], relatedCardIds: principal.relatedCardIds || [],
    start: principal.start || "", end: principal.end || "", priority: principal.priority || "",
    notesAppended: []
  });
  before.notesAppended = [];

  principal.notes = String(principal.notes || "");
  principal.subtasks = Array.isArray(principal.subtasks) ? principal.subtasks : [];
  principal.minutes = Array.isArray(principal.minutes) ? principal.minutes : [];
  principal.tags = Array.isArray(principal.tags) ? principal.tags : [];
  principal.attachments = Array.isArray(principal.attachments) ? principal.attachments : [];
  principal.relatedCardIds = Array.isArray(principal.relatedCardIds) ? principal.relatedCardIds : [];

  const snaps = [];
  for (const src of absorbed) {
    const snap = clone({
      name: src.name || "", notes: src.notes || "", subtasks: src.subtasks || [], minutes: src.minutes || [],
      tags: src.tags || [], attachments: src.attachments || [], relatedCardIds: src.relatedCardIds || [],
      archived: Boolean(src.archived), archivedAt: src.archivedAt || "",
      start: src.start || "", end: src.end || "", priority: src.priority || "",
      attachmentIds: attOf(src.id)
    });
    snaps.push({ id: src.id, snap });

    const body = String(snap.notes || "").trim();
    if (body) {
      const block = `${NOTE_SEP}${snap.name || "Cartão"}\n${body}`;
      // Texto exatamente como foi acrescentado (para a reversão encontrá-lo depois)
      const piece = principal.notes.trim() ? block : block.slice(2);
      principal.notes = principal.notes.trim() ? `${principal.notes.trim()}${piece}` : piece;
      before.notesAppended.push(piece);
    }
    principal.subtasks.push(...clone(snap.subtasks));
    principal.minutes.push(...clone(snap.minutes));
    snap.tags.forEach(t => { if (t && !principal.tags.includes(t)) principal.tags.push(t); });
    principal.attachments.push(...clone(snap.attachments));
    snap.attachmentIds.forEach(aid => { if (attachments[aid]) attachments[aid].activityId = pid; });
    FILL_IF_EMPTY.forEach(f => { if (!principal[f] && snap[f]) principal[f] = snap[f]; });

    Object.assign(src, { archived: true, archivedAt: now, mergedInto: pid, mergeId, subtasks: [], minutes: [], attachments: [], notes: "", tags: [], relatedCardIds: [] });
    src.mergeSnapshot = snap;
  }

  // Vínculos: quem apontava para um absorvido passa a apontar para o principal
  const absorbedSet = new Set(ids);
  const repointed = [];
  acts.forEach(a => {
    if (!a || a.id === pid || absorbedSet.has(String(a.id)) || !Array.isArray(a.relatedCardIds)) return;
    const hit = a.relatedCardIds.map(idOf).filter(x => absorbedSet.has(x));
    if (!hit.length) return;
    hit.forEach(from => repointed.push({ cardId: String(a.id), from }));
    a.relatedCardIds = [...new Set(a.relatedCardIds.map(idOf).map(x => (absorbedSet.has(x) ? pid : x)))].filter(x => x && x !== String(a.id));
  });
  // O principal herda os vínculos dos absorvidos (sem ele mesmo e sem os absorvidos)
  const rel = new Set(principal.relatedCardIds.map(idOf));
  snaps.forEach(({ snap }) => snap.relatedCardIds.forEach(x => rel.add(idOf(x))));
  principal.relatedCardIds = [...rel].filter(x => x && x !== pid && !absorbedSet.has(x));

  principal.merges = Array.isArray(principal.merges) ? principal.merges : [];
  principal.merges.push({ mergeId, at: now, absorbed: ids, before, repointed });
  principal.updatedAt = now;
  trip.updatedAt = now;
  trip.revision = (trip.revision || 1) + 1;
  return { ok: true, mergeId, absorbed: ids };
}

/**
 * Desfaz a fusão `mergeId` no principal: devolve os itens movidos aos cartões de origem.
 * Retorna { ok, error?, restored? }.
 */
function unmergeCards(trip, attachments, principalId, mergeId) {
  const acts = Array.isArray(trip?.data?.activities) ? trip.data.activities : [];
  const pid = idOf(principalId);
  const principal = acts.find(a => a && a.id === pid);
  if (!principal) return { ok: false, error: "PRINCIPAL_NOT_FOUND" };
  const entry = (principal.merges || []).find(m => m.mergeId === mergeId);
  if (!entry) return { ok: false, error: "MERGE_NOT_FOUND" };
  const absorbed = acts.filter(a => a && a.mergeId === mergeId && a.mergedInto === pid);

  // Ids dos itens movidos, calculados ANTES de restaurar (os snapshots são apagados abaixo)
  const subIds = new Set(absorbed.flatMap(x => (x.mergeSnapshot?.subtasks || []).map(y => y.id)));
  const minIds = new Set(absorbed.flatMap(x => (x.mergeSnapshot?.minutes || []).map(y => y.id)));
  const attIds = new Set(absorbed.flatMap(x => (x.mergeSnapshot?.attachments || []).map(y => y.id)));
  const movedTags = new Set(absorbed.flatMap(x => x.mergeSnapshot?.tags || []));

  const restored = [];
  for (const src of absorbed) {
    const s = src.mergeSnapshot;
    if (!s) continue;
    Object.assign(src, {
      name: s.name, notes: s.notes, subtasks: s.subtasks, minutes: s.minutes, tags: s.tags,
      attachments: s.attachments, relatedCardIds: s.relatedCardIds, archived: s.archived,
      archivedAt: s.archivedAt, start: s.start, end: s.end, priority: s.priority
    });
    (s.attachmentIds || []).forEach(aid => { if (attachments[aid]) attachments[aid].activityId = src.id; });
    delete src.mergedInto; delete src.mergeId; delete src.mergedAt; delete src.mergeSnapshot;
    restored.push(src.id);
  }
  // Vínculos de terceiros que foram apontados ao principal voltam ao cartão de origem
  (entry.repointed || []).forEach(({ cardId, from }) => {
    const other = acts.find(a => a && a.id === cardId);
    if (!other || other.id === pid) return;
    const cur = (other.relatedCardIds || []).map(idOf).filter(x => x !== pid);
    other.relatedCardIds = [...new Set([...cur, from])].filter(x => x && x !== String(other.id));
  });

  // Principal volta ao estado anterior, preservando o que foi criado depois da fusão (por id)
  principal.subtasks = (principal.subtasks || []).filter(x => !subIds.has(x.id));
  principal.minutes = (principal.minutes || []).filter(x => !minIds.has(x.id));
  principal.attachments = (principal.attachments || []).filter(x => !attIds.has(x.id));
  let notes = String(principal.notes || "");
  (entry.before.notesAppended || []).forEach(block => { notes = notes.replace(block, ""); });
  principal.notes = notes.trim();
  if (!principal.notes && entry.before.notes) principal.notes = entry.before.notes;
  const beforeTags = new Set(entry.before.tags || []);
  principal.tags = (principal.tags || []).filter(t => beforeTags.has(t) || !movedTags.has(t));
  principal.relatedCardIds = (entry.before.relatedCardIds || []).map(idOf).filter(x => acts.some(a => a.id === x));
  FILL_IF_EMPTY.forEach(f => { if (!entry.before[f] && principal[f]) principal[f] = ""; });
  principal.merges = principal.merges.filter(m => m.mergeId !== mergeId);
  principal.updatedAt = new Date().toISOString();
  trip.updatedAt = principal.updatedAt;
  trip.revision = (trip.revision || 1) + 1;
  return { ok: true, restored };
}

/* ---------------------------------------------------------------------------
   v199: Unir em checklist — cada cartão vira um item VINCULADO do principal.
   O cartão fica arquivado (mergedInto, mergeMode "checklist") e continua sendo
   atualizado pelo item (app/linked-items.js). O checklist próprio do cartão vira
   itens "Cartão › item" (fromCardId/fromSubId). Anexos, atas e etiquetas vão
   para o principal. Datas do principal: por padrão cobrem todos os itens.
   --------------------------------------------------------------------------- */
const Linked = require("../app/linked-items.js");
let seq = 0;
const newId = p => `${p}_${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

function mergeAsChecklist(trip, attachments, principalId, absorbedIds, opts = {}) {
  const acts = Array.isArray(trip?.data?.activities) ? trip.data.activities : [];
  const pid = idOf(principalId);
  const ids = [...new Set((absorbedIds || []).map(idOf).filter(id => id && id !== pid))];
  const principal = acts.find(a => a && a.id === pid);
  if (!principal || principal.deletedAt) return { ok: false, error: "PRINCIPAL_NOT_FOUND" };
  if (!ids.length) return { ok: false, error: "NOTHING_TO_MERGE" };
  if (ids.length > 300) return { ok: false, error: "TOO_MANY" };
  const absorbed = ids.map(id => acts.find(a => a && a.id === id));
  if (absorbed.some(a => !a || a.archived || a.deletedAt)) return { ok: false, error: "ABSORBED_NOT_FOUND" };
  absorbed.sort((x, y) => String(x.start || x.end || "9999").localeCompare(String(y.start || y.end || "9999")) || String(x.name || "").localeCompare(String(y.name || "")));

  const now = new Date().toISOString();
  const mergeId = newId("merge");
  const attOf = cid => Object.values(attachments || {}).filter(m => m && m.activityId === cid).map(m => m.id);
  const before = clone({ tags: principal.tags || [], relatedCardIds: principal.relatedCardIds || [], start: principal.start || "", end: principal.end || "" });

  principal.subtasks = Array.isArray(principal.subtasks) ? principal.subtasks : [];
  principal.minutes = Array.isArray(principal.minutes) ? principal.minutes : [];
  principal.tags = Array.isArray(principal.tags) ? principal.tags : [];
  principal.attachments = Array.isArray(principal.attachments) ? principal.attachments : [];
  principal.relatedCardIds = Array.isArray(principal.relatedCardIds) ? principal.relatedCardIds : [];

  const items = [];
  for (const src of absorbed) {
    const snap = clone({
      subtasks: src.subtasks || [], minutes: src.minutes || [], tags: src.tags || [], attachments: src.attachments || [],
      relatedCardIds: src.relatedCardIds || [], attachmentIds: attOf(src.id)
    });
    const item = Linked.itemFromCard(src, newId("sub"));
    principal.subtasks.push(item);
    const subIds = [];
    (snap.subtasks || []).forEach(s => {
      if (!s || !String(s.text || "").trim()) return;
      const copy = clone(s);
      copy.id = newId("sub");
      copy.text = `${src.name || "-"} › ${String(s.text).trim()}`;
      copy.fromCardId = String(src.id);
      copy.fromSubId = String(s.id || "");
      principal.subtasks.push(copy);
      subIds.push(copy.id);
    });
    principal.minutes.push(...clone(snap.minutes));
    snap.tags.forEach(t => { if (t && !principal.tags.includes(t)) principal.tags.push(t); });
    principal.attachments.push(...clone(snap.attachments));
    snap.attachmentIds.forEach(aid => { if (attachments && attachments[aid]) attachments[aid].activityId = pid; });

    Object.assign(src, {
      archived: true, archivedAt: now, mergedInto: pid, mergeId, mergeMode: "checklist", linkedItemId: item.id,
      subtasks: [], minutes: [], attachments: [], tags: [], relatedCardIds: [], updatedAt: now
    });
    src.mergeSnapshot = snap;
    items.push({ cardId: String(src.id), itemId: item.id, subIds });
  }

  // Vínculos de terceiros passam a apontar para o principal
  const absorbedSet = new Set(ids);
  const repointed = [];
  acts.forEach(a => {
    if (!a || a.id === pid || absorbedSet.has(String(a.id)) || !Array.isArray(a.relatedCardIds)) return;
    const hit = a.relatedCardIds.map(idOf).filter(x => absorbedSet.has(x));
    if (!hit.length) return;
    hit.forEach(from => repointed.push({ cardId: String(a.id), from }));
    a.relatedCardIds = [...new Set(a.relatedCardIds.map(idOf).map(x => (absorbedSet.has(x) ? pid : x)))].filter(x => x && x !== String(a.id));
  });
  const rel = new Set(principal.relatedCardIds.map(idOf));
  absorbed.forEach(src => (src.mergeSnapshot.relatedCardIds || []).forEach(x => rel.add(idOf(x))));
  principal.relatedCardIds = [...rel].filter(x => x && x !== pid && !absorbedSet.has(x));

  // Datas do principal: do menor início ao maior fim (dele e dos itens), salvo opts.fitDates === false
  let datesSet = null;
  if (opts.fitDates !== false) {
    const starts = [principal.start, ...absorbed.map(a => a.start || a.end)].map(v => String(v || "").slice(0, 10)).filter(v => ISO.test(v));
    const ends = [principal.end || principal.start, ...absorbed.map(a => a.end || a.start)].map(v => String(v || "").slice(0, 10)).filter(v => ISO.test(v));
    if (starts.length && ends.length) {
      principal.start = starts.sort()[0];
      principal.end = ends.sort().at(-1);
      if (principal.end < principal.start) principal.end = principal.start;
      datesSet = { start: principal.start, end: principal.end };
    }
  }

  // v200: "só os itens" — o principal some do cronograma e ficam os itens com data
  let itemsOnlySet = false;
  if (opts.itemsOnly === true && principal.itemsOnly !== true) {
    principal.itemsOnly = true;
    itemsOnlySet = true;
  }

  principal.merges = Array.isArray(principal.merges) ? principal.merges : [];
  principal.merges.push({ mergeId, mode: "checklist", at: now, absorbed: ids, before, items, repointed, datesSet, itemsOnlySet });
  principal.updatedAt = now;
  trip.updatedAt = now;
  trip.revision = (trip.revision || 1) + 1;
  return { ok: true, mergeId, absorbed: ids, items: items.length };
}

/** Desfaz uma união em checklist: os cartões voltam com o que foi mudado nos itens. */
function unmergeChecklist(trip, attachments, principal, entry) {
  const acts = trip.data.activities;
  const pid = String(principal.id);
  Linked.syncLinked(acts);
  const restored = [];
  const removeIds = new Set();
  const movedMin = new Set();
  const movedAtt = new Set();
  const movedTags = new Set();
  for (const it of entry.items || []) {
    const src = acts.find(a => a && String(a.id) === it.cardId);
    if (!src) continue;
    const s = src.mergeSnapshot || {};
    const subs = (principal.subtasks || []);
    // checklist próprio do cartão volta com o estado atual (feito, datas, texto sem o prefixo)
    const prefix = `${src.name || "-"} › `;
    src.subtasks = (s.subtasks || []).map(orig => {
      const cur = subs.find(x => x && x.fromCardId === it.cardId && x.fromSubId === String(orig.id || ""));
      if (!cur) return orig;
      const back = { ...cur, id: orig.id };
      back.text = String(cur.text || "").startsWith(prefix) ? String(cur.text).slice(prefix.length) : cur.text;
      delete back.fromCardId; delete back.fromSubId;
      return back;
    });
    subs.forEach(x => { if (x && (x.id === it.itemId || (x.fromCardId === it.cardId && (it.subIds || []).includes(x.id)))) removeIds.add(x.id); });
    (s.minutes || []).forEach(m => movedMin.add(m.id));
    (s.attachments || []).forEach(a => movedAtt.add(a.id));
    (s.tags || []).forEach(t => movedTags.add(t));
    src.minutes = s.minutes || [];
    src.attachments = s.attachments || [];
    src.tags = s.tags || [];
    src.relatedCardIds = s.relatedCardIds || [];
    (s.attachmentIds || []).forEach(aid => { if (attachments && attachments[aid]) attachments[aid].activityId = src.id; });
    src.archived = false;
    delete src.archivedAt; delete src.mergedInto; delete src.mergeId; delete src.mergeMode; delete src.linkedItemId; delete src.mergeSnapshot;
    src.updatedAt = new Date().toISOString();
    restored.push(src.id);
  }
  (entry.repointed || []).forEach(({ cardId, from }) => {
    const other = acts.find(a => a && a.id === cardId);
    if (!other || other.id === pid) return;
    const cur = (other.relatedCardIds || []).map(idOf).filter(x => x !== pid);
    other.relatedCardIds = [...new Set([...cur, from])].filter(x => x && x !== String(other.id));
  });
  principal.subtasks = (principal.subtasks || []).filter(x => !removeIds.has(x.id));
  principal.minutes = (principal.minutes || []).filter(x => !movedMin.has(x.id));
  principal.attachments = (principal.attachments || []).filter(x => !movedAtt.has(x.id));
  const beforeTags = new Set(entry.before?.tags || []);
  principal.tags = (principal.tags || []).filter(t => beforeTags.has(t) || !movedTags.has(t));
  principal.relatedCardIds = (entry.before?.relatedCardIds || []).map(idOf).filter(x => acts.some(a => a.id === x));
  // Datas: só voltam se ninguém mexeu nelas depois da união
  if (entry.datesSet && principal.start === entry.datesSet.start && principal.end === entry.datesSet.end) {
    principal.start = entry.before?.start || "";
    principal.end = entry.before?.end || "";
  }
  if (entry.itemsOnlySet && principal.itemsOnly === true) delete principal.itemsOnly;
  principal.merges = principal.merges.filter(m => m.mergeId !== entry.mergeId);
  principal.updatedAt = new Date().toISOString();
  trip.updatedAt = principal.updatedAt;
  trip.revision = (trip.revision || 1) + 1;
  return { ok: true, restored };
}

/**
 * Item vinculado apagado do checklist (pelo app): o cartão arquivado volta para o
 * Quadro (restore=true) ou só perde o vínculo e continua arquivado.
 */
function releaseOrphans(trip, restore = true) {
  const acts = Array.isArray(trip?.data?.activities) ? trip.data.activities : [];
  const byId = new Map(acts.filter(a => a && a.id).map(a => [String(a.id), a]));
  const out = [];
  for (const c of acts) {
    if (!c || c.mergeMode !== "checklist" || !c.mergedInto) continue;
    const p = byId.get(String(c.mergedInto));
    // principal sumiu (Lixeira): o cartão continua arquivado e volta junto se o principal for restaurado
    if (!p || p.deletedAt) continue;
    if ((p.subtasks || []).some(st => st && String(st.linkedCardId || "") === String(c.id))) continue;
    if (restore) c.archived = false;
    delete c.mergedInto; delete c.mergeId; delete c.mergeMode; delete c.linkedItemId;
    c.updatedAt = new Date().toISOString();
    out.push(String(c.id));
  }
  return out;
}

const _unmergeCards = unmergeCards;
function unmergeAny(trip, attachments, principalId, mergeId) {
  const acts = Array.isArray(trip?.data?.activities) ? trip.data.activities : [];
  const principal = acts.find(a => a && a.id === idOf(principalId));
  if (!principal) return { ok: false, error: "PRINCIPAL_NOT_FOUND" };
  const entry = (principal.merges || []).find(m => m.mergeId === mergeId);
  if (!entry) return { ok: false, error: "MERGE_NOT_FOUND" };
  if (entry.mode === "checklist") return unmergeChecklist(trip, attachments, principal, entry);
  return _unmergeCards(trip, attachments, principalId, mergeId);
}

module.exports = { linkedGroup, mergeCards, unmergeCards: unmergeAny, mergeAsChecklist, releaseOrphans, syncLinked: Linked.syncLinked };
