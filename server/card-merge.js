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

module.exports = { linkedGroup, mergeCards, unmergeCards };
