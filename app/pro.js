/* ===== Modo Profissional (Quadro Trello, Gantt Avançado, Fluxo de Caixa & Parâmetros) — Ziza ===== */
(function () {
  let core = null;
  let proInitialized = false;

  const proOriginMap = new WeakMap();
  const isPersonalMode = () => core?.getAppMode?.() === "personal";
  const tPro = (key, vars, fb) => (window.MyPlanI18n ? window.MyPlanI18n.t(key, vars || null, fb) : (fb !== undefined ? fb : key));
  const PT_MONTHS_SHORT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  function fmtDateShortPt(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(String(iso))) return "";
    if (window.MyPlanI18n?.formatEditorialDate) return window.MyPlanI18n.formatEditorialDate(iso);
    const [y, m, d] = String(iso).slice(0, 10).split("-");
    const mi = parseInt(m, 10) - 1;
    if (mi < 0 || mi > 11) return "";
    return `${d}/${PT_MONTHS_SHORT[mi]}/${y.slice(-2)}`;
  }
  const COVER_SWATCHES = ["", "#1d4ed8", "#0284c7", "#0ea5e9", "#10b981", "#6366f1", "#8b5cf6", "#f59e0b", "#ef4444", "#64748b"];
  const ASSIGNEE_PALETTE = [
    { darkBg: "rgba(37, 99, 235, 0.22)",  darkFg: "#93c5fd", darkBd: "rgba(59, 130, 246, 0.55)",  lightBg: "#dbeafe", lightFg: "#1e40af", lightBd: "#93c5fd", hex: "#3b82f6" },
    { darkBg: "rgba(16, 185, 129, 0.22)", darkFg: "#6ee7b7", darkBd: "rgba(16, 185, 129, 0.55)", lightBg: "#d1fae5", lightFg: "#065f46", lightBd: "#6ee7b7", hex: "#10b981" },
    { darkBg: "rgba(245, 158, 11, 0.22)", darkFg: "#fcd34d", darkBd: "rgba(245, 158, 11, 0.55)", lightBg: "#fef3c7", lightFg: "#92400e", lightBd: "#fcd34d", hex: "#f59e0b" },
    { darkBg: "rgba(168, 85, 247, 0.22)", darkFg: "#d8b4fe", darkBd: "rgba(168, 85, 247, 0.55)", lightBg: "#f3e8ff", lightFg: "#6b21a8", lightBd: "#d8b4fe", hex: "#a855f7" },
    { darkBg: "rgba(236, 72, 153, 0.22)", darkFg: "#f9a8d4", darkBd: "rgba(236, 72, 153, 0.55)", lightBg: "#fce7f3", lightFg: "#9d174d", lightBd: "#f9a8d4", hex: "#ec4899" },
    { darkBg: "rgba(6, 182, 212, 0.22)",  darkFg: "#67e8f9", darkBd: "rgba(6, 182, 212, 0.55)",  lightBg: "#cffafe", lightFg: "#155e75", lightBd: "#67e8f9", hex: "#06b6d4" },
    { darkBg: "rgba(249, 115, 22, 0.22)", darkFg: "#fdba74", darkBd: "rgba(249, 115, 22, 0.55)", lightBg: "#ffedd5", lightFg: "#9a3412", lightBd: "#fdba74", hex: "#f97316" },
    { darkBg: "rgba(99, 102, 241, 0.22)", darkFg: "#a5b4fc", darkBd: "rgba(99, 102, 241, 0.55)", lightBg: "#e0e7ff", lightFg: "#3730a3", lightBd: "#a5b4fc", hex: "#6366f1" },
    { darkBg: "rgba(20, 184, 166, 0.22)", darkFg: "#5eead4", darkBd: "rgba(20, 184, 166, 0.55)", lightBg: "#ccfbf1", lightFg: "#115e59", lightBd: "#5eead4", hex: "#14b8a6" },
    { darkBg: "rgba(244, 63, 94, 0.22)",  darkFg: "#fda4af", darkBd: "rgba(244, 63, 94, 0.55)",  lightBg: "#ffe4e6", lightFg: "#9f1239", lightBd: "#fda4af", hex: "#f43f5e" }
  ];
  const BOARD_ZOOM_STEPS = [0.55, 0.65, 0.75, 0.85, 1, 1.15, 1.3];
  let proBoardZoom = 1;
  let proBoardZoomBeforeCondensed = null; // zoom normal guardado enquanto o Quadro condensado estiver ligado
  let proCondensedKey = "";               // muda quando liga/desliga ou muda o zoom condensado

  let proBoardColSet = new Set();
  let proBoardTypeSet = new Set(Object.keys(window.PRO_ACTIVITY_TYPES || {}));
  let proBoardLabelSet = new Set();
  let proBoardTagSet = new Set();
  let proBoardColMsel = null;
  let proBoardTypeMsel = null;
  let proBoardLabelMsel = null;
  let proBoardTagMsel = null;

  let proGanttTypeSet = new Set(Object.keys(window.PRO_ACTIVITY_TYPES || {}));
  let proGanttColSet = new Set();
  let proGanttLabelSet = new Set();
  let proGanttTagSet = new Set();
  let proDateFrom = "";
  let proDateTo = "";
  let proFilterSearch = "";
  let proFilterPrio = "";
  let proFilterAssignee = "";
  let proFilterTravel = "";
  let proFilterClient = "";
  let proFilterLocation = "";
  let proFilterDone = "";
  let proFilterFinDir = "";
  let proFilterFinStatus = "";
  let proFilterTripsOnly = false;
  let proModalTickets = [];
  let proModalSegments = [];
  let proEditingSegmentIdx = -1;
  let proDocsView = "list";
  let proDocsOrigin = "";
  let proDocsSort = "recent";
  let proDocsPendingDelete = null;
  let proDocsPreviewCurrent = null;
  let proGanttTypeMsel = null;
  let proGanttColMsel = null;
  let proGanttLabelMsel = null;
  let proGanttTagMsel = null;
  let proMapColMsel = null;
  let proMapTypeMsel = null;
  let proMapLabelMsel = null;
  let proMapTagMsel = null;
  let proTravelsColMsel = null;
  let proTravelsTypeMsel = null;
  let proTravelsLabelMsel = null;
  let proTravelsTagMsel = null;
  let proControlColMsel = null;
  let proControlTypeMsel = null;
  let proControlLabelMsel = null;
  let proControlTagMsel = null;
  let proDashColMsel = null;
  let proDashTypeMsel = null;
  let proDashLabelMsel = null;
  let proDashTagMsel = null;
  let proFinColMsel = null;
  let proFinTypeMsel = null;
  let proFinLabelMsel = null;
  let proFinTagMsel = null;
  let proGanttMode = "gantt";
  let proGanttGroup = "none";
  let proGanttZoom = window.innerWidth < 720 ? 42 : 48;
  let proGanttFitEvents = false;
  let proGanttZoomBeforeFit = null;
  let proGanttZoomBeforeToday = null; // v133: zoom anterior ao foco "Hoje"
  let proGanttSlimRail = window.innerWidth < 720;
  const collapsedGanttGroups = new Set();

  let proTableColSet = new Set();
  let proTableTypeSet = new Set(Object.keys(window.PRO_ACTIVITY_TYPES || {}));
  let proTableLabelSet = new Set();
  let proTableTagSet = new Set();
  let proTableColMsel = null;
  let proTableTypeMsel = null;
  let proTableLabelMsel = null;
  let proTableTagMsel = null;

  let proFinFilter = "all";
  let proCheckFilter = "";

  // Estado do modal de cartão
  let editingProCardId = null;
  let editingProTripRef = null;
  let proModalDraftId = "";
  let proModalAttachments = [];
  let proModalTempUploadIds = [];
  let proModalSaved = false;
  let proModalInitialSnapshot = "";
  let proModalForceClose = false;
  let proModalSubtasks = [];
  let proModalLinkedRelease = []; // v199: itens vinculados removidos no modal → o que fazer com o cartão
  let proPendingPromoteSubtask = null;
  let proModalLabels = [];
  let proModalCoverColor = "";
  let proModalTagsMsel = null;
  let proModalDraftTags = [];
  let proModalExtraAssignees = [];
  let proModalLocationLat = null;
  let proPendingOpenAfterSave = "";
  let proPendingBizagiAfterSave = null;
  let proPendingMindmapAfterSave = false;

  function getProAllActivitiesForRelations(extraTrips = []) {
    const seenTrip = new Set();
    const out = [];
    const trips = [...extraTrips, ...(typeof core.getSelectedTrips === "function" ? core.getSelectedTrips() : [])];
    trips.forEach(t => {
      if (!t || !t.id || seenTrip.has(t.id)) return;
      seenTrip.add(t.id);
      const cols = Array.isArray(t.data?.pro?.columns) ? t.data.pro.columns : [];
      const colMap = new Map(cols.map(c => [c.id, c.title || ""]));
      (t.data?.activities || []).forEach(a => {
        if (!a || !a.id) return;
        if (a.columnId && colMap.has(a.columnId) && !a.columnTitle) a.columnTitle = colMap.get(a.columnId);
        out.push(a);
      });
    });
    return out;
  }

  function findProActivityOwnerMap(extraTrips = []) {
    const map = new Map();
    const trips = [...extraTrips, ...(typeof core.getSelectedTrips === "function" ? core.getSelectedTrips() : [])];
    trips.forEach(t => {
      if (!t || !t.id) return;
      (t.data?.activities || []).forEach(a => {
        if (a && a.id && !map.has(String(a.id))) map.set(String(a.id), t);
      });
    });
    return map;
  }

  /**
   * C3 — Duplica um cartão sem compartilhar nada com o original: novos IDs para cartão, atas,
   * ações, subtarefas e trechos, e CÓPIA FÍSICA de cada anexo no servidor (novo att_ID).
   */
  async function cloneProCardIndependent(srcCard, targetTrip) {
    const a = core.clone(srcCard);
    a.id = core.uid();
    a.relatedCardIds = [];
    delete a.actionsLog;
    const tripId = targetTrip?.id || core.getActiveTrip()?.id || "";
    const api = window.FeriasApi;
    const copyCache = new Map();
    const copyAtt = async (att) => {
      if (!att || typeof att !== "object") return att;
      const out = { ...att };
      if (out.isLink || out.url && !String(out.url).startsWith("/api/attachments/")) {
        out.id = core.uid();
        return out;
      }
      if (!out.id || String(out.id).startsWith("loc_") || !api?.copyAttachment) {
        out.id = out.id && String(out.id).startsWith("loc_") ? "loc_" + core.uid() : core.uid();
        return out;
      }
      if (!copyCache.has(out.id)) {
        copyCache.set(out.id, api.copyAttachment(out.id, tripId, a.id).catch(() => null));
      }
      const copied = await copyCache.get(out.id);
      if (!copied) throw new Error(tPro("card.duplicateAttError", { name: out.fileName || "" }, `Não foi possível copiar o anexo "${out.fileName || ""}". O cartão não foi duplicado.`));
      out.id = copied.id;
      if (out.url) out.url = `/api/attachments/${encodeURIComponent(copied.id)}`;
      out.uploadedAt = copied.uploadedAt;
      return out;
    };
    const copyList = async (list) => Array.isArray(list) ? Promise.all(list.map(copyAtt)) : list;

    a.attachments = await copyList(a.attachments);
    if (a.travelDetails && typeof a.travelDetails === "object") {
      a.travelDetails.tickets = await copyList(a.travelDetails.tickets);
      if (a.travelDetails.ticketFile) a.travelDetails.ticketFile = await copyAtt(a.travelDetails.ticketFile);
      if (Array.isArray(a.travelDetails.segments)) a.travelDetails.segments.forEach(s => { if (s) s.id = core.uid(); });
    }
    if (Array.isArray(a.subtasks)) a.subtasks.forEach(s => { if (s && typeof s === "object") s.id = core.uid(); });
    if (Array.isArray(a.minutes)) {
      for (const m of a.minutes) {
        if (!m || typeof m !== "object") continue;
        m.id = core.uid();
        m.attachments = await copyList(m.attachments);
        m.linkedActions = [];
        if (Array.isArray(m.versions)) m.versions.forEach(v => { if (v) v.id = core.uid(); });
        // Imagens embutidas por URL (/api/attachments/ID) também ganham cópia própria
        const rewriteHtml = async (html) => {
          let outHtml = String(html || "");
          const ids = [...new Set([...outHtml.matchAll(/\/api\/attachments\/([a-zA-Z0-9_]+)/g)].map(x => x[1]))];
          for (const oldId of ids) {
            const copied = await copyAtt({ id: oldId, url: `/api/attachments/${oldId}` });
            outHtml = outHtml.split(`/api/attachments/${oldId}`).join(`/api/attachments/${copied.id}`);
          }
          return outHtml;
        };
        m.html = await rewriteHtml(m.html);
        if (Array.isArray(m.versions)) {
          for (const v of m.versions) if (v && v.html) v.html = await rewriteHtml(v.html);
        }
      }
    }
    return a;
  }

  function cleanupRemovedProCardRelations(removedId, alreadySavingTrip = null) {
    if (!window.MyPlanCardRelations || !removedId) return;
    const allActs = getProAllActivitiesForRelations(alreadySavingTrip ? [alreadySavingTrip] : []);
    const { touchedIds } = window.MyPlanCardRelations.removeCardFromAllRelations(allActs, removedId);
    if (!touchedIds.length) return;
    const ownerMap = findProActivityOwnerMap(alreadySavingTrip ? [alreadySavingTrip] : []);
    const extraTrips = new Set();
    touchedIds.forEach(tid => {
      const own = ownerMap.get(String(tid));
      if (own && own !== alreadySavingTrip) extraTrips.add(own);
    });
    extraTrips.forEach(t => core.saveTripRecord(t, "", true));
  }

  function syncSavedProCardRelations(savedCard, prevRelatedIds, alreadySavedTrips = []) {
    if (!window.MyPlanCardRelations || !savedCard || !savedCard.id) return;
    const nextRelatedIds = window.MyPlanCardRelations.normalizeRelatedIds(savedCard.relatedCardIds, savedCard.id);
    const allActs = getProAllActivitiesForRelations(alreadySavedTrips);
    const { touchedIds } = window.MyPlanCardRelations.syncBidirectionalLinks(
      allActs,
      savedCard.id,
      prevRelatedIds || [],
      nextRelatedIds
    );
    if (!touchedIds.length) return;
    const savedSet = new Set(alreadySavedTrips.filter(Boolean));
    const ownerMap = findProActivityOwnerMap(alreadySavedTrips);
    const extraTrips = new Set();
    touchedIds.forEach(tid => {
      const own = ownerMap.get(String(tid));
      if (own && !savedSet.has(own)) extraTrips.add(own);
    });
    extraTrips.forEach(t => core.saveTripRecord(t, "", true));
  }

  function ensureProCardRelCtrl() {
    if (!window.MyPlanCardRelations) return null;
    if (!window._proCardRelCtrl) {
      window._proCardRelCtrl = window.MyPlanCardRelations.createController({
        hostId: "pc-relatedCardsHost",
        getCurrentCardId: () => editingProCardId || proModalDraftId || "",
        getCandidateCards: () => getProAllActivitiesForRelations(),
        onMerge: (cardId) => {
          window.MyPlanCardMerge?.open({
            cardId,
            trips: typeof core.getSelectedTrips === "function" ? core.getSelectedTrips() : [],
            onDone: (tripId) => {
              proModalForceClose = true;
              $("#proCardModal")?.close();
              if (typeof refreshTripsAndLoad === "function") refreshTripsAndLoad(tripId);
            }
          });
        },
        onOpenCard: (targetId) => {
          if (!targetId) return;
          const dirty = !proModalSaved && !proModalForceClose && (JSON.stringify(readProCardForm()) !== proModalInitialSnapshot || Boolean(window.MyPlanDeps?.hasSuccessorEdits?.()));
          if (!dirty) {
            proModalForceClose = true;
            $("#proCardModal")?.close();
            setTimeout(() => openProCardModal(targetId), 20);
            return;
          }
          if (confirm("Deseja salvar as alterações deste cartão antes de abrir o cartão relacionado?\n\nOK = Salvar e abrir relacionado\nCancelar = Abrir sem salvar")) {
            proPendingOpenAfterSave = String(targetId);
            $("#proCardForm")?.requestSubmit();
          } else {
            proModalForceClose = true;
            $("#proCardModal")?.close();
            setTimeout(() => openProCardModal(targetId), 20);
          }
        }
      });
    }
    return window._proCardRelCtrl;
  }
  let proModalLocationLng = null;
  let proLocationAcCtrl = null;
  let proAiRecorder = null;
  let proAiChunks = [];
  let proAiRecTimer = null;
  let proAiRecSec = 0;

  // Estado do modal de lista/coluna
  let editingProColId = null;
  let proColModalCallback = null;

  // Estado do modal de tipo de cartão customizado & conclusão
  let editingProTypeId = null;
  let proTypeModalCallback = null;
  let proTypePickedIcon = "flag";
  let proModalCompleted = false;
  let proModalPrevColId = "";
  let proModalPrevProg = 0;
  const knownProTypeIds = new Set(Object.keys(window.PRO_ACTIVITY_TYPES || {}));

  function $(sel, el = document) { return el.querySelector(sel); }

  function sanitizeProTypeName(raw) {
    const clean = String(raw || "").trim();
    if (!clean || /\s|\//.test(clean)) return "";
    return clean.slice(0, 24);
  }

  function resolveProIconHtml(iconId) {
    if (window.renderProIconSvg) return window.renderProIconSvg(iconId);
    return "•";
  }

  function getAllProTypes(dataOpt = null) {
    const rawMap = {};
    const builtIn = window.PRO_ACTIVITY_TYPES || {};
    const st = dataOpt || core?.getState?.() || {};
    const overrides = (st.cardTypeOverrides && typeof st.cardTypeOverrides === "object") ? st.cardTypeOverrides : {};

    Object.values(builtIn).forEach(t => {
      const ov = overrides[t.id];
      if (ov && ov.hidden) return;
      const effId = ov?.id ? sanitizeProTypeName(ov.id) || t.id : t.id;
      const effIconId = (ov?.iconId && window.PRO_ICON_MAP && window.PRO_ICON_MAP[ov.iconId]) ? ov.iconId : t.iconId;
      const effColor = (ov?.color && /^#[0-9a-f]{3,8}$/i.test(ov.color)) ? ov.color : t.color;
      const effFin = (ov?.defaultFin && ["income", "expense", "none"].includes(ov.defaultFin)) ? ov.defaultFin : t.defaultFin;
      const iconHtml = resolveProIconHtml(effIconId);
      rawMap[effId] = {
        ...t,
        id: effId,
        origBuiltInId: t.id,
        label: effId,
        short: effId,
        iconId: effIconId,
        icon: iconHtml,
        iconHtml,
        color: effColor,
        defaultFin: effFin,
        isCustom: false
      };
    });

    const dataList = [];
    if (dataOpt) dataList.push(dataOpt);
    const curSt = core?.getState?.();
    if (curSt && curSt !== dataOpt) dataList.push(curSt);
    (core?.getSelectedTrips?.() || []).forEach(tr => { if (tr?.data) dataList.push(tr.data); });

    dataList.forEach(d => {
      const customs = Array.isArray(d?.customCardTypes) ? d.customCardTypes : [];
      customs.forEach(ct => {
        const name = sanitizeProTypeName(ct?.id || ct?.name);
        if (!name || rawMap[name]) return;
        const iconId = (window.PRO_ICON_MAP && window.PRO_ICON_MAP[ct.iconId]) ? ct.iconId : "flag";
        const color = /^#[0-9a-f]{3,8}$/i.test(String(ct.color || "")) ? String(ct.color) : "#2563eb";
        const defaultFin = ["income", "expense", "none"].includes(ct.defaultFin) ? ct.defaultFin : "none";
        const iconHtml = resolveProIconHtml(iconId);
        rawMap[name] = {
          id: name,
          label: name,
          short: name,
          iconId,
          icon: iconHtml,
          iconHtml,
          color,
          cls: "pro-custom",
          defaultFin,
          isCustom: true
        };
      });
    });

    // Aplicar ordem personalizada salva em st.cardTypeOrder
    const order = Array.isArray(st.cardTypeOrder) ? st.cardTypeOrder : [];
    if (!order.length) return rawMap;
    const ordered = {};
    order.forEach(id => { if (rawMap[id]) ordered[id] = rawMap[id]; });
    Object.keys(rawMap).forEach(id => { if (!ordered[id]) ordered[id] = rawMap[id]; });
    return ordered;
  }

  function getProTypeInfo(type, dataOpt = null) {
    const mapped = (window.PRO_LEGACY_TYPE_MAP && window.PRO_LEGACY_TYPE_MAP[type]) || type || "Outro";
    const all = getAllProTypes(dataOpt);
    if (all[mapped]) return all[mapped];
    const iconHtml = resolveProIconHtml("pin");
    return {
      id: mapped,
      label: mapped,
      short: mapped,
      iconId: "pin",
      icon: iconHtml,
      iconHtml,
      color: "#64748b",
      cls: "pro-outro",
      defaultFin: "none",
      isCustom: false
    };
  }

  // A8: carimbos de upload sempre em ISO 8601 (aceita ms, segundos, ISO e Date)
  function toIsoStamp(v) {
    const fn = window.MyPlanUtils?.toIsoTimestamp;
    if (fn) return fn(v);
    if (v == null || v === "") return "";
    const d = new Date(typeof v === "string" && /^\d{9,13}$/.test(v) ? Number(v) : v);
    return isNaN(d.getTime()) ? "" : d.toISOString();
  }

  // Q2: remove emojis/pictogramas legados no início de títulos gerados por versões antigas
  // (listas, etiquetas, tipos). Texto livre do usuário no meio do nome é preservado.
  const LEADING_EMOJI_RE = /^(?:[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{2190}-\u{21FF}\u{FE0F}\u{200D}]\s*)+/u;
  function stripLeadingEmoji(str) {
    const s = String(str || "");
    const out = s.replace(LEADING_EMOJI_RE, "").trim();
    return out || s.trim();
  }

  function migrateProState(raw) {
    const def = core.clone(window.createBlankProData ? window.createBlankProData() : window.PRO_DEFAULT_DATA);
    const s = raw && typeof raw === "object" ? raw : {};
    const validTypes = window.PRO_ACTIVITY_TYPES || {};
    const legacyMap = window.PRO_LEGACY_TYPE_MAP || {};
    const cols = Array.isArray(s.columns) && s.columns.length
      ? s.columns.map(c => ({
          id: String(c?.id || core.uid()),
          title: stripLeadingEmoji(c?.title || "Lista") || "Lista",
          color: String(c?.color || "#2563eb")
        }))
      : core.clone(def.columns);
    const colIds = new Set(cols.map(c => c.id));
    // v118: cartões de colunas arquivadas mantêm o columnId original (para restaurar)
    (Array.isArray(s.archivedColumns) ? s.archivedColumns : []).forEach(c => { if (c && c.id) colIds.add(String(c.id)); });
    const firstColId = cols[0].id;

    const labels = Array.isArray(s.labels) && s.labels.length
      ? s.labels.map(l => ({
          id: String(l?.id || core.uid()),
          name: stripLeadingEmoji(l?.name || "Etiqueta") || "Etiqueta",
          color: String(l?.color || "#2563eb")
        }))
      : core.clone(def.labels);

    const customCardTypes = [];
    const seenCustom = new Set();
    if (Array.isArray(s.customCardTypes)) {
      s.customCardTypes.forEach(ct => {
        const name = sanitizeProTypeName(ct?.id || ct?.name);
        if (!name || validTypes[name] || seenCustom.has(name)) return;
        seenCustom.add(name);
        customCardTypes.push({
          id: name,
          name,
          iconId: (window.PRO_ICON_MAP && window.PRO_ICON_MAP[ct.iconId]) ? ct.iconId : "flag",
          color: /^#[0-9a-f]{3,8}$/i.test(String(ct.color || "")) ? String(ct.color) : "#2563eb",
          defaultFin: ["income", "expense", "none"].includes(ct.defaultFin) ? ct.defaultFin : "none"
        });
      });
    }
    const customTypeMap = new Map(customCardTypes.map(ct => [ct.id, ct]));

    const params = Object.assign({}, def.params, s.params || {});
    params.doneColumnId = params.doneColumnId && colIds.has(String(params.doneColumnId)) ? String(params.doneColumnId) : "";
    const assignees = Array.isArray(s.assignees)
      ? [...new Set(s.assignees.map(a => String(a || "").trim()).filter(Boolean))]
      : [];
    const ganttTypeOrder = Array.isArray(s.ganttTypeOrder)
      ? [...new Set(s.ganttTypeOrder.map(t => String(t || "").trim()).filter(Boolean))]
      : [];

    const merged = {
      mode: "professional",
      title: s.title || def.title,
      customTags: Array.isArray(s.customTags)
        ? [...new Set(s.customTags.map(t => String(t || "").trim()).filter(Boolean))]
        : [],
      assignees,
      ganttTypeOrder,
      customCardTypes,
      columns: cols,
      labels,
      params,
      activities: Array.isArray(s.activities) ? core.clone(s.activities) : [],
      checklist: Array.isArray(s.checklist) ? core.clone(s.checklist) : [],
      richDocs: Array.isArray(s.richDocs) ? core.clone(s.richDocs) : [],
      finance: s.finance && typeof s.finance === "object"
        ? { dailyRecords: s.finance.dailyRecords && typeof s.finance.dailyRecords === "object" ? core.clone(s.finance.dailyRecords) : {} }
        : { dailyRecords: {} }
    };
    // v102: lixeira, modelos, automações, RAID, decisões e linhas de base
    window.MyPlanUtils?.carryEnterpriseKeys?.(s, merged);

    const today = core.fmtISO(new Date());
    merged.activities.forEach((a, idx) => {
      if (!a.id) a.id = core.uid();
      const mappedType = legacyMap[a.type] || a.type;
      if (validTypes[mappedType] || customTypeMap.has(mappedType)) {
        a.type = mappedType;
      } else {
        // A10: tipo desconhecido (ex.: importado de outro projeto) é preservado como tipo personalizado,
        // em vez de virar "Desenvolvimento" silenciosamente. Q3: ausência de tipo → "Tarefa".
        const unknownName = sanitizeProTypeName(mappedType);
        if (unknownName) {
          const autoType = { id: unknownName, name: unknownName, iconId: "flag", color: "#64748b", defaultFin: "none" };
          customCardTypes.push(autoType);
          customTypeMap.set(unknownName, autoType);
          a.type = unknownName;
        } else {
          a.type = validTypes.Tarefa ? "Tarefa" : "Desenvolvimento";
        }
      }
      if (a.columnId === "") {
        a.columnId = "";
      } else if (!a.columnId || !colIds.has(a.columnId)) {
        a.columnId = firstColId;
      }
      if (a.order == null || !isFinite(Number(a.order))) a.order = idx;
      if (a.start === "" || a.start === null) {
        a.start = "";
        a.end = "";
      } else {
        if (!a.start) a.start = today;
        if (!a.end || a.end < a.start) a.end = a.start;
      }
      if (!["Crítica", "Alta", "Média", "Baixa"].includes(a.priority)) a.priority = "Média";
      a.progress = Math.max(0, Math.min(100, Math.round(Number(a.progress) || 0)));
      if (typeof a.completed !== "boolean") {
        a.completed = Boolean((params.doneColumnId && a.columnId === params.doneColumnId) || a.progress >= 100);
      }
      a.prevColumnId = a.prevColumnId && colIds.has(a.prevColumnId) ? String(a.prevColumnId) : "";
      if (a.prevProgress != null && isFinite(Number(a.prevProgress))) {
        a.prevProgress = Math.max(0, Math.min(100, Math.round(Number(a.prevProgress))));
      }
      a.client = String(a.client || "");
      a.assignee = String(a.assignee || "");
      a.assigneeTravels = Boolean(a.assigneeTravels);
      const normEntries = [];
      const pushEntry = (rawName, travelsFlag, travelModeRaw = "", travelStartRaw = "", travelEndRaw = "") => {
        const nm = String(rawName || "").trim();
        if (!nm) return;
        const k = nm.toLowerCase();
        // Trechos múltiplos do mesmo responsável são preservados (regra única do motor de viagens)
        pushAssigneeLegLocal(normEntries, { name: nm, travels: travelsFlag, travelMode: travelModeRaw, travelStart: travelStartRaw, travelEnd: travelEndRaw });
        if (!merged.assignees.some(x => x.toLowerCase() === k)) {
          merged.assignees.push(nm);
        }
      };
      if (Array.isArray(a.assigneesList)) {
        a.assigneesList.forEach(item => {
          if (item && typeof item === "object") pushEntry(item.name, item.travels, item.travelMode, item.travelStart, item.travelEnd);
          else if (typeof item === "string") pushEntry(item, false, "", "", "");
        });
      }
      // E5: espelhos assignee* só migram para a lista em dados legados (lista vazia); depois são derivados dela
      if (a.assignee && !normEntries.length) pushEntry(a.assignee, a.assigneeTravels, a.assigneeTravelMode || "", a.assigneeTravelStart || "", a.assigneeTravelEnd || "");
      a.assigneesList = normEntries;
      a.assignee = normEntries[0]?.name || "";
      a.assigneeTravels = Boolean(normEntries[0]?.travels);
      a.assigneeTravelMode = normEntries[0]?.travelMode || "";
      a.assigneeTravelStart = normEntries[0]?.travelStart || "";
      a.assigneeTravelEnd = normEntries[0]?.travelEnd || "";
      a.travelFinanceMode = sanitizeTravelMode(a.travelFinanceMode) || "diaria";
      a.travelFreeLodging = Boolean(a.travelFreeLodging);
      if (a.travelDetails && typeof a.travelDetails === "object") {
        const td = a.travelDetails;
        const rawTickets = Array.isArray(td.tickets) ? td.tickets : [];
        const normTickets = rawTickets
          .filter(t => t && typeof t === "object" && (t.fileName || t.url || t.id))
          .map(t => ({
            id: String(t.id || core.uid()),
            fileName: String(t.fileName || "Bilhete").trim(),
            url: String(t.url || ""),
            mimeType: String(t.mimeType || ""),
            size: Math.max(0, Number(t.size) || 0),
            uploadedAt: toIsoStamp(t.uploadedAt),
            legType: ["ida", "conexao_ida", "volta", "conexao_volta", "outro"].includes(t.legType) ? t.legType : "ida",
            label: String(t.label || "").trim()
          }));
        if (!normTickets.length && td.ticketFile && typeof td.ticketFile === "object" && (td.ticketFile.fileName || td.ticketFile.url)) {
          normTickets.push({
            id: String(td.ticketFile.id || core.uid()),
            fileName: String(td.ticketFile.fileName || "Bilhete").trim(),
            url: String(td.ticketFile.url || ""),
            mimeType: String(td.ticketFile.mimeType || ""),
            size: Math.max(0, Number(td.ticketFile.size) || 0),
            uploadedAt: toIsoStamp(td.ticketFile.uploadedAt),
            legType: "ida",
            label: ""
          });
        }
        const normSegments = (Array.isArray(td.segments) ? td.segments : [])
          .filter(s => s && typeof s === "object")
          .map(s => ({
            id: String(s.id || core.uid()),
            legType: ["ida", "conexao_ida", "volta", "conexao_volta", "outro"].includes(s.legType) ? s.legType : "ida",
            origin: String(s.origin || "").trim(),
            destination: String(s.destination || "").trim(),
            departAt: sanitizeTravelDateTime(s.departAt),
            arriveAt: sanitizeTravelDateTime(s.arriveAt),
            carrier: String(s.carrier || "").trim(),
            flightNumber: String(s.flightNumber || "").trim(),
            locator: String(s.locator || "").trim(),
            seat: String(s.seat || "").trim(),
            terminal: String(s.terminal || "").trim(),
            gate: String(s.gate || "").trim(),
            transport: ["Avião", "Ônibus", "Carro", "Outro"].includes(s.transport) ? s.transport : "",
            passengerName: String(s.passengerName || "").trim(),
            barcodeValue: String(s.barcodeValue || "").trim(),
            barcodeType: String(s.barcodeType || "QR_CODE").trim(),
            ticketId: String(s.ticketId || ""),
            notes: String(s.notes || "").trim()
          }));
        a.travelDetails = {
          tickets: normTickets,
          segments: normSegments,
          ticketFile: normTickets[0] ? { ...normTickets[0] } : null,
          transport: ["Avião", "Ônibus", "Carro", "Outro"].includes(td.transport) ? td.transport : "",
          hasCost: Boolean(td.hasCost),
          costAmount: Math.max(0, Number(td.costAmount) || 0),
          notes: String(td.notes || "")
        };
      } else {
        a.travelDetails = { tickets: [], segments: [], ticketFile: null, transport: "", hasCost: false, costAmount: 0, notes: "" };
      }
      a.location = String(a.location || "");
      a.meetingLink = String(a.meetingLink || "");
      if (!a.meetingLink && /^https?:\/\//i.test(a.location.trim())) {
        a.meetingLink = a.location.trim();
        a.location = "";
      }
      a.locationLat = (a.locationLat != null && isFinite(Number(a.locationLat))) ? Number(a.locationLat) : null;
      a.locationLng = (a.locationLng != null && isFinite(Number(a.locationLng))) ? Number(a.locationLng) : null;
      a.coverColor = String(a.coverColor || "");
      a.labels = Array.isArray(a.labels) ? [...new Set(a.labels.map(String).filter(Boolean))] : [];
      a.tags = Array.isArray(a.tags) ? [...new Set(a.tags.map(t => String(t || "").trim()).filter(Boolean))] : [];
      a.attachments = Array.isArray(a.attachments) ? a.attachments : [];
      a.attachments.forEach(att => {
        if (att && typeof att === "object" && att.uploadedAt != null && att.uploadedAt !== "") {
          const iso = toIsoStamp(att.uploadedAt);
          if (iso) att.uploadedAt = iso;
        }
      });
      a.relatedCardIds = window.MyPlanCardRelations
        ? window.MyPlanCardRelations.normalizeRelatedIds(a.relatedCardIds, a.id)
        : (Array.isArray(a.relatedCardIds) ? [...new Set(a.relatedCardIds.map(String).filter(Boolean))].filter(x => x !== String(a.id || "")) : []);
      a.minutes = Array.isArray(a.minutes)
        ? a.minutes.map(m => (window.MyPlanMinutes?.normalizeMinute ? window.MyPlanMinutes.normalizeMinute(m, a.name) : m))
        : [];
      a.subtasks = Array.isArray(a.subtasks)
        ? a.subtasks.map(st => {
            // v199: preserva os demais campos do item (etiquetas, tags, anexos, dependências,
            // observações e o vínculo com o cartão de origem) — antes eram descartados ao carregar.
            const out = (st && typeof st === "object") ? { ...st } : {};
            delete out.dueDate; delete out.startDate; delete out.globalOrder; delete out.bizagiNodeId; delete out.assignee;
            Object.assign(out, {
              id: st?.id || core.uid(),
              text: String(st?.text || "").trim(),
              done: Boolean(st?.done),
              // v212: sem prioridade própria o item herda a do cartão (não grava "Média" por padrão)
              ...(["Alta", "Média", "Baixa"].includes(st?.prio) ? { prio: st.prio } : {}),
              ...(st?.dueDate ? { dueDate: String(st.dueDate).slice(0, 10) } : {}),
              ...(st?.dueDate && st?.startDate && /^\d{4}-\d{2}-\d{2}$/.test(String(st.startDate).slice(0, 10)) && String(st.startDate).slice(0, 10) < String(st.dueDate).slice(0, 10) ? { startDate: String(st.startDate).slice(0, 10) } : {}),
              ...(Number.isFinite(Number(st?.globalOrder)) ? { globalOrder: Number(st.globalOrder) } : {}),
              ...(st?.bizagiNodeId ? { bizagiNodeId: String(st.bizagiNodeId).slice(0, 80) } : {}),
              ...(st?.assignee ? { assignee: String(st.assignee).slice(0, 160) } : {})
            });
            if (out.notes != null) out.notes = String(out.notes).slice(0, 4000);
            return out;
          }).filter(st => st.text)
        : [];
      const tInfo = getProTypeInfo(a.type, merged);
      if (!["income", "expense", "none"].includes(a.finDirection)) {
        a.finDirection = (Number(a.amount) > 0 && tInfo.defaultFin !== "none") ? tInfo.defaultFin : (tInfo.defaultFin || "none");
      }
      a.amount = Math.max(0, Number(a.amount) || 0);
      a.actualAmount = Math.max(0, Number(a.actualAmount) || 0);
      if (!["Previsto", "Liquidado"].includes(a.finStatus)) a.finStatus = "Previsto";
      if (!a.finDueDate) a.finDueDate = a.end || a.start || "";
    });
    merged.checklist.forEach(c => { if (!c.id) c.id = core.uid(); });
    return merged;
  }

  function getProSortedActivities(opts = {}) {
    const includeArchived = Boolean(opts && opts.includeArchived);
    const onlyArchived = Boolean(opts && opts.onlyArchived);
    const trips = core.getSelectedTrips();
    const all = [];
    trips.forEach((tr, idx) => {
      const data = tr?.data || core.getState();
      const acts = Array.isArray(data?.activities) ? data.activities : [];
      const cols = Array.isArray(data?.columns) ? data.columns : [];
      const colMap = new Map(cols.map(c => [c.id, c.title]));
      acts.forEach(a => {
        const isArch = Boolean(a && a.archived);
        if (onlyArchived && !isArch) return;
        if (!onlyArchived && !includeArchived && isArch) return;
        a.columnTitle = colMap.get(a.columnId) || "";
        proOriginMap.set(a, {
          tripId: tr?.id || "",
          tripName: tr?.name || data?.title || "Projeto",
          role: tr?.role || "owner",
          tripRef: tr,
          colorIdx: idx,
          colTitle: a.columnTitle
        });
        all.push(a);
      });
    });
    const prioWeight = { "Crítica": 0, Alta: 1, "Média": 2, Baixa: 3 };
    return all.sort((a, b) =>
      String(a.start || "9999-99-99").localeCompare(String(b.start || "9999-99-99")) ||
      ((prioWeight[a.priority] ?? 2) - (prioWeight[b.priority] ?? 2)) ||
      String(a.name || "").localeCompare(String(b.name || ""))
    );
  }

  function getCardMeta(a) {
    return a ? (proOriginMap.get(a) || null) : null;
  }

  function getCardTripBadgeHTML(a) {
    if (!core.isMultiTripMode()) return "";
    const meta = getCardMeta(a);
    if (!meta?.tripName) return "";
    const colors = core.MULTI_TRIP_COLORS || ["#2563eb", "#10b981", "#f59e0b"];
    const col = colors[(meta.colorIdx || 0) % colors.length];
    return `<span class="trip-tag-pill" style="--tc:${col}" title="Projeto: ${core.esc(meta.tripName)}">${core.esc(meta.tripName)}</span>`;
  }

  function findProCardContext(id) {
    const trips = core.getSelectedTrips();
    for (const tr of trips) {
      const acts = tr?.data?.activities || [];
      const act = acts.find(x => x.id === id);
      if (act) return { trip: tr, data: tr.data, activity: act };
    }
    const viaCore = core.findActivityContext ? core.findActivityContext(id) : null;
    if (viaCore) return viaCore;
    const st = core.getState();
    const fallback = (st.activities || []).find(x => x.id === id);
    return fallback ? { trip: core.getActiveTrip(), data: st, activity: fallback } : null;
  }

  function getMergedColumns() {
    const st = core.getState();
    return Array.isArray(st.columns) && st.columns.length ? st.columns : window.PRO_DEFAULT_COLUMNS;
  }

  function getMergedLabels() {
    const st = core.getState();
    return Array.isArray(st.labels) && st.labels.length ? st.labels : window.PRO_DEFAULT_LABELS;
  }

  function sanitizeTravelMode(v) {
    const clean = String(v || "").trim().toLowerCase();
    if (clean === "diaria" || clean === "grat_rep" || clean === "comissionamento") return clean;
    return "";
  }

  function sanitizeTravelDateTime(v) {
    const raw = String(v || "").trim();
    if (!raw) return "";
    const m = raw.match(/^(\d{4}-\d{2}-\d{2})[T\s](\d{2}:\d{2})/);
    if (m) return `${m[1]}T${m[2]}`;
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return `${raw}T08:00`;
    return "";
  }

  function computeDefaultTravelDates(eventStart, eventEnd) {
    const s = String(eventStart || "").trim();
    const e = String(eventEnd || eventStart || "").trim();
    if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return { travelStart: "", travelEnd: "" };
    const d1 = core.parseD(s);
    const prevDay = new Date(d1.getFullYear(), d1.getMonth(), d1.getDate() - 1);
    const idaIso = core.fmtISO(prevDay);
    const voltaIso = (e && /^\d{4}-\d{2}-\d{2}$/.test(e) && e >= s) ? e : s;
    return {
      travelStart: `${idaIso}T08:00`,
      travelEnd: `${voltaIso}T18:00`
    };
  }

  function formatDateTimeShortBR(dtStr, fallbackDateIso = "") {
    const clean = sanitizeTravelDateTime(dtStr);
    if (clean) return `${core.fmtShortBR(clean.slice(0, 10))} ${clean.slice(11, 16)}`;
    if (fallbackDateIso) return core.fmtShortBR(fallbackDateIso);
    return "—";
  }

  function formatDateTimeFullBR(dtStr, fallbackDateIso = "") {
    const clean = sanitizeTravelDateTime(dtStr);
    if (clean) return `${core.fmtBR(clean.slice(0, 10))} ${clean.slice(11, 16)}`;
    if (fallbackDateIso) return core.fmtBR(fallbackDateIso);
    return "";
  }

  function getEffectivePersonTravelDates(card, personEntry = null) {
    const ts = sanitizeTravelDateTime(personEntry?.travelStart);
    const te = sanitizeTravelDateTime(personEntry?.travelEnd);
    const evStart = String(card?._origStart || card?.start || "").trim();
    const evEnd = String(card?._origEnd || card?.end || evStart).trim();
    const idaIso = ts ? ts.slice(0, 10) : evStart;
    const rawVoltaIso = te ? te.slice(0, 10) : evEnd;
    const voltaIso = (idaIso && rawVoltaIso && rawVoltaIso < idaIso) ? idaIso : (rawVoltaIso || idaIso);
    const idaTime = ts ? ts.slice(11, 16) : "";
    const voltaTime = te ? te.slice(11, 16) : "";
    return {
      idaDt: ts || (idaIso ? `${idaIso}T08:00` : ""),
      voltaDt: te || (voltaIso ? `${voltaIso}T18:00` : ""),
      hasExplicitStart: Boolean(ts),
      hasExplicitEnd: Boolean(te),
      idaIso,
      voltaIso,
      idaTime,
      voltaTime
    };
  }

  function getCardTravelDateRange(card, assigneeFilter = "") {
    const list = getCardAssigneeLegs(card).filter(e => e.travels);
    if (!list.length) return null;
    const filt = String(assigneeFilter || "").trim().toLowerCase();
    const matched = (filt && filt !== "__none__")
      ? list.filter(e => e.name.toLowerCase() === filt)
      : list;
    if (!matched.length) return null;

    let minIso = "";
    let maxIso = "";
    let minTime = "";
    let maxTime = "";
    matched.forEach(ent => {
      const td = getEffectivePersonTravelDates(card, ent);
      if (td.idaIso && (!minIso || td.idaIso < minIso)) {
        minIso = td.idaIso;
        minTime = td.idaTime;
      }
      if (td.voltaIso && (!maxIso || td.voltaIso > maxIso)) {
        maxIso = td.voltaIso;
        maxTime = td.voltaTime;
      }
    });
    if (!minIso) minIso = String(card?.start || "");
    if (!maxIso) maxIso = String(card?.end || card?.start || minIso);
    if (minIso && maxIso && maxIso < minIso) maxIso = minIso;
    return { start: minIso, end: maxIso, startTime: minTime, endTime: maxTime, travelers: matched };
  }

  function projectCardsForTravelDates(cards, tripsOnly = false, assigneeFilter = "") {
    if (!tripsOnly) return cards;
    const out = [];
    (cards || []).forEach(c => {
      const rng = getCardTravelDateRange(c, assigneeFilter);
      if (!rng) return;
      out.push({
        ...c,
        start: rng.start,
        end: rng.end,
        startTime: rng.startTime || c.startTime || "",
        endTime: rng.endTime || c.endTime || "",
        _isTravelProjected: true,
        _origStart: c.start || "",
        _origEnd: c.end || c.start || ""
      });
    });
    return out.sort((a, b) =>
      String(a.start || "9999-99-99").localeCompare(String(b.start || "9999-99-99")) ||
      String(a.name || "").localeCompare(String(b.name || ""))
    );
  }

  /** v219 (M-02): concluído no Modo Pessoal (completed, legado done ou lista de concluídos). */
  function personalDone(a, params) {
    if (!a) return false;
    if (a.completed || a.done) return true;
    const doneCol = params && params.personalDoneColumnId;
    return Boolean(doneCol && a.personalColId === doneCol);
  }
  function getCardAssigneesList(a) {
    if (!a) return [];
    const out = [];
    const seen = new Set();
    const push = (nm, tr, tm = "", ts = "", te = "") => {
      const clean = String(nm || "").trim();
      if (!clean) return;
      const k = clean.toLowerCase();
      const mode = sanitizeTravelMode(tm);
      const tStart = sanitizeTravelDateTime(ts);
      const tEnd = sanitizeTravelDateTime(te);
      if (seen.has(k)) {
        const ex = out.find(e => e.name.toLowerCase() === k);
        if (ex) {
          if (tr) ex.travels = true;
          if (!ex.travelMode && mode) ex.travelMode = mode;
          if (!ex.travelStart && tStart) ex.travelStart = tStart;
          if (!ex.travelEnd && tEnd) ex.travelEnd = tEnd;
        }
        return;
      }
      seen.add(k);
      out.push({ name: clean, travels: Boolean(tr), travelMode: mode, travelStart: tStart, travelEnd: tEnd });
    };
    if (Array.isArray(a.assigneesList) && a.assigneesList.length) {
      a.assigneesList.forEach(it => {
        if (it && typeof it === "object") push(it.name, it.travels, it.travelMode, it.travelStart, it.travelEnd);
        else if (typeof it === "string") push(it, false, "", "", "");
      });
    }
    if (a.assignee && !out.length) push(a.assignee, a.assigneeTravels, a.assigneeTravelMode || "", a.assigneeTravelStart || "", a.assigneeTravelEnd || "");
    return out;
  }

  /** Regra única de trechos (mesmo responsável repetido com Ida/Regresso diferentes = novo trecho). */
  function pushAssigneeLegLocal(list, raw) {
    const engine = window.MyPlanTravelEngine;
    if (engine?.pushAssigneeLeg) return engine.pushAssigneeLeg(list, raw);
    const clean = String(raw?.name || "").trim();
    if (!clean) return list;
    const entry = { name: clean, travels: Boolean(raw.travels), travelMode: sanitizeTravelMode(raw.travelMode), travelStart: sanitizeTravelDateTime(raw.travelStart), travelEnd: sanitizeTravelDateTime(raw.travelEnd) };
    const same = list.filter(e => e.name.toLowerCase() === clean.toLowerCase());
    const identical = same.find(e => e.travelStart === entry.travelStart && e.travelEnd === entry.travelEnd);
    if (!same.length || (entry.travels && (entry.travelStart || entry.travelEnd) && !identical)) {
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

  /** Entradas do cartão preservando múltiplos trechos do mesmo responsável (modal, motor e modalidades). */
  function getCardAssigneeLegs(a) {
    if (!a) return [];
    const engine = window.MyPlanTravelEngine;
    if (engine?.getCardAssignees) return engine.getCardAssignees(a);
    const out = [];
    (Array.isArray(a.assigneesList) ? a.assigneesList : []).forEach(it => {
      if (it && typeof it === "object") pushAssigneeLegLocal(out, it);
      else if (typeof it === "string") pushAssigneeLegLocal(out, { name: it });
    });
    if (a.assignee && !out.length) pushAssigneeLegLocal(out, { name: a.assignee, travels: a.assigneeTravels, travelMode: a.assigneeTravelMode, travelStart: a.assigneeTravelStart, travelEnd: a.assigneeTravelEnd });
    return out;
  }

  function colorForAssignee(name) {
    const clean = String(name || "").trim().toLowerCase();
    const list = getAllProAssignees();
    const idx = list.findIndex(x => x.toLowerCase() === clean);
    let paletteIdx = idx;
    if (paletteIdx < 0) {
      let h = 0;
      for (let i = 0; i < clean.length; i++) h = ((h * 31) + clean.charCodeAt(i)) >>> 0;
      paletteIdx = h;
    }
    const p = ASSIGNEE_PALETTE[Math.abs(paletteIdx) % ASSIGNEE_PALETTE.length];
    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    return {
      bg: isLight ? p.lightBg : p.darkBg,
      fg: isLight ? p.lightFg : p.darkFg,
      bd: isLight ? p.lightBd : p.darkBd,
      hex: p.hex
    };
  }

  function renderAssigneeBadgesHTML(a) {
    // v140: a mesma pessoa (associada, nome antigo, e-mail) aparece uma vez só, pelo apelido
    const idCtx = getProIdentityContext();
    const seenBadge = new Set();
    const list = getCardAssigneesList(a)
      .map(e => ({ ...e, name: resolveCanonicalAssigneeName(e.name, idCtx) || e.name }))
      .filter(e => {
        const k = String(e.name || "").trim().toLowerCase();
        if (!k || seenBadge.has(k)) return false;
        seenBadge.add(k);
        return true;
      });
    if (!list.length) return "";
    return list.map(entry => {
      const col = colorForAssignee(entry.name);
      const travelIcon = entry.travels ? `<span class="asg-travel-tag" title="${core.esc(entry.name)} viaja nesta tarefa"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z'/></svg></span>` : "";
      return `<span class="pro-assignee-badge" style="--asg-bg:${col.bg};--asg-fg:${col.fg};--asg-bd:${col.bd}" title="${core.esc((window.MyPlanI18n?.t("ui149x.assignee", { name: entry.name }, `Responsável: ${entry.name}`)) || `Responsável: ${entry.name}`)}${entry.travels ? ` (${core.esc(window.MyPlanI18n?.t("ui149x.travels", null, "Viaja") || "Viaja")})` : ""}"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='8' r='4'/><path d='M4 20c0-3.8 3.6-6 8-6s8 2.2 8 6'/></svg> ${core.esc(entry.name)}${travelIcon}</span>`;
    }).join("");
  }

  let proIdCtxMemo = null;
  function getProIdentityContext() {
    // memo curto: um render inteiro do quadro reaproveita o mesmo contexto
    if (proIdCtxMemo) return proIdCtxMemo;
    proIdCtxMemo = buildProIdentityContext();
    setTimeout(() => { proIdCtxMemo = null; }, 0);
    return proIdCtxMemo;
  }

  function buildProIdentityContext() {
    const resolver = window.MyPlanIdentityResolver;
    if (!resolver?.createContext) return null;
    const activeTr = core?.getActiveTrip?.();
    const selTrips = core?.getSelectedTrips?.() || [];
    const participants = [];
    const associations = [];
    const globalAssociations = [];
    const collect = (tr) => {
      if (!tr) return;
      if (Array.isArray(tr.participants)) participants.push(...tr.participants);
      if (Array.isArray(tr.data?.userAssociations)) associations.push(...tr.data.userAssociations);
      if (Array.isArray(tr.globalAssociations)) globalAssociations.push(...tr.globalAssociations);
    };
    collect(activeTr);
    selTrips.forEach(tr => { if (tr && tr.id !== activeTr?.id) collect(tr); });
    return resolver.createContext({ associations, globalAssociations, participants });
  }

  function resolveCanonicalAssigneeName(rawName, ctx) {
    const clean = String(rawName || "").trim();
    if (!clean) return "";
    const resolver = window.MyPlanIdentityResolver;
    const c = ctx || getProIdentityContext();
    if (resolver?.resolveCanonicalUser && c) {
      const r = resolver.resolveCanonicalUser(clean, c);
      if (r && r.canonicalName) return r.canonicalName;
    }
    return clean;
  }

  function getAllProAssignees(extraCards = []) {
    const idCtx = getProIdentityContext();
    const seen = new Set();
    const out = [];
    const add = raw => {
      const clean = resolveCanonicalAssigneeName(raw, idCtx);
      if (!clean) return;
      const k = clean.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        out.push(clean);
      }
    };
    const addFromCard = a => {
      if (!a) return;
      add(a.assignee);
      if (Array.isArray(a.assigneesList)) {
        a.assigneesList.forEach(it => add(typeof it === "object" ? it?.name : it));
      }
    };
    const st = core?.getState?.();
    if (Array.isArray(st?.assignees)) st.assignees.forEach(add);
    (st?.activities || []).forEach(addFromCard);
    // Propagar automaticamente Nickname / Nome Completo do criador + colaboradores do calendário (v80)
    const activeTr = core?.getActiveTrip?.();
    if (Array.isArray(activeTr?.participants)) {
      activeTr.participants.forEach(p => add(p?.displayName || p?.nickname || p?.name));
    }
    const meUser = window.FeriasApi?.getUser?.();
    if (meUser) add(meUser.nickname?.trim() || meUser.displayName || meUser.name);
    (core?.getSelectedTrips?.() || []).forEach(tr => {
      if (Array.isArray(tr?.participants)) {
        tr.participants.forEach(p => add(p?.displayName || p?.nickname || p?.name));
      }
      if (Array.isArray(tr?.data?.assignees)) tr.data.assignees.forEach(add);
      (tr?.data?.activities || []).forEach(addFromCard);
    });
    (extraCards || []).forEach(addFromCard);
    return out;
  }

  function registerProAssignee(rawName, shouldSave = true) {
    const clean = String(rawName || "").trim().slice(0, 48);
    if (!clean) return "";
    const existing = getAllProAssignees().find(a => a.toLowerCase() === clean.toLowerCase());
    const canonical = existing || clean;
    const st = core.getState();
    if (!Array.isArray(st.assignees)) st.assignees = [];
    if (!st.assignees.some(a => a.toLowerCase() === canonical.toLowerCase())) {
      st.assignees.push(canonical);
    }
    const tgtData = editingProTripRef?.data;
    if (tgtData && tgtData !== st) {
      if (!Array.isArray(tgtData.assignees)) tgtData.assignees = [];
      if (!tgtData.assignees.some(a => a.toLowerCase() === canonical.toLowerCase())) {
        tgtData.assignees.push(canonical);
      }
    }
    populateProAssigneeSelect(canonical);
    if (shouldSave) core.save(`Responsável "${canonical}" adicionado!`);
    return canonical;
  }

  function removeProAssignee(name) {
    const active = core.getActiveTrip();
    if (active?.role === "viewer") return core.toast("Projeto compartilhado somente para visualização.");
    const st = core.getState();
    const targetKey = String(name || "").toLowerCase();
    st.assignees = (st.assignees || []).filter(a => a.toLowerCase() !== targetKey);
    (st.activities || []).forEach(a => {
      if (String(a.assignee || "").toLowerCase() === targetKey) a.assignee = "";
      if (Array.isArray(a.assigneesList)) {
        a.assigneesList = a.assigneesList.filter(e => String(e?.name || "").toLowerCase() !== targetKey);
        a.assignee = a.assigneesList[0]?.name || "";
        a.assigneeTravels = Boolean(a.assigneesList[0]?.travels);
      }
    });
    core.save(`Responsável "${name}" removido`);
  }

  function populateProAssigneeSelect(selectedVal = null) {
    const list = getAllProAssignees();
    const idCtx = getProIdentityContext();
    const resolver = window.MyPlanIdentityResolver;
    const optHtmlFor = (a) => {
      let titleAttr = "";
      if (resolver?.resolveCanonicalUser && idCtx) {
        const info = resolver.resolveCanonicalUser(a, idCtx);
        if (info?.aliasEmails?.length > 1) {
          titleAttr = ` title="${core.esc(info.aliasEmails.join(" · "))}"`;
        }
      }
      return `<option value="${core.esc(a)}"${titleAttr}>${core.esc(a)}</option>`;
    };
    const sel = $("#pc-assignee");
    if (sel) {
      const cur = selectedVal !== null ? selectedVal : sel.value;
      const items = [...list];
      if (cur && !items.some(x => x.toLowerCase() === cur.toLowerCase())) items.push(cur);
      sel.innerHTML = `<option value="">— ${core.esc(tPro("common.noAssignee", null, "Sem responsável"))} —</option>`
        + items.map(optHtmlFor).join("");
      sel.value = cur || "";
    }
    [
      "#proBoardAssigneeFilter",
      "#proGanttAssigneeFilter",
      "#proMapAssigneeFilter",
      "#proTravelsAssigneeFilter",
      "#proControlAssigneeFilter",
      "#proDashAssigneeFilter",
      "#proFinAssigneeFilter",
      "#proFilterAssignee"
    ].forEach(fSel => {
      const el = $(fSel);
      if (!el) return;
      const prev = el.value;
      el.innerHTML = `<option value="">${core.esc(tPro("common.all", null, "Todos"))}</option>`
        + `<option value="__none__">— ${core.esc(tPro("common.noAssignee", null, "Sem responsável"))} —</option>`
        + list.map(optHtmlFor).join("");
      if ([...el.options].some(o => o.value === prev)) el.value = prev;
    });
    ["#proMapQuickAssignee", "#proTravelsQuickAssignee", "#proControlQuickAssignee"].forEach(qSel => {
      const el = $(qSel);
      if (!el) return;
      const prev = el.value;
      const allLbl = qSel === "#proTravelsQuickAssignee"
        ? tPro("map.allAssignees", null, "Todos os responsáveis")
        : tPro("map.allPeople", null, "Todas as pessoas");
      el.innerHTML = `<option value="">${core.esc(allLbl)}</option>`
        + list.map(optHtmlFor).join("");
      if ([...el.options].some(o => o.value === prev)) el.value = prev;
    });
  }

  function isCardDone(a, cols, paramsOpt = null) {
    if (a.completed === true) return true;
    const p = paramsOpt || core.getState()?.params;
    const doneColId = String(p?.doneColumnId || "");
    if (doneColId && a.columnId === doneColId) return true;
    if (a.completed === false) return false;
    const col = (cols || []).find(c => c.id === a.columnId);
    const title = String(col?.title || "").toLowerCase();
    return a.columnId === "done" || /conclu|finaliz|entregue|feito/.test(title) || Number(a.progress) >= 100;
  }

  function toggleProCardDone(cardId) {
    const ctx = findProCardContext(cardId);
    if (!ctx) return;
    if (ctx.trip?.role === "viewer") return core.toast("Projeto compartilhado somente para visualização.");
    const a = ctx.activity;
    const cols = ctx.data?.columns || getMergedColumns();
    const params = ctx.data?.params || core.getState()?.params || {};
    const doneColId = String(params.doneColumnId || "");
    const validDoneCol = doneColId ? cols.find(c => c.id === doneColId) : null;
    const currentlyDone = isCardDone(a, cols, params);

    if (!currentlyDone) {
      if (!validDoneCol || a.columnId !== validDoneCol.id) a.prevColumnId = a.columnId;
      a.prevProgress = Number(a.progress) < 100 ? (Number(a.progress) || 0) : 0;
      a.completed = true;
      a.progress = 100;
      if (validDoneCol) {
        a.columnId = validDoneCol.id;
        a.order = (ctx.data.activities || []).filter(x => x.columnId === validDoneCol.id && x.id !== a.id).length;
        core.saveTripRecord(ctx.trip, `"${a.name}" concluída e movida para "${validDoneCol.title}"!`);
      } else {
        core.saveTripRecord(ctx.trip, `"${a.name}" marcada como concluída (100%)!`);
      }
      return;
    }

    a.completed = false;
    a.progress = (a.prevProgress != null && a.prevProgress < 100) ? a.prevProgress : 0;
    if ((validDoneCol && a.columnId === validDoneCol.id) || a.columnId === "done") {
      if (a.prevColumnId && cols.some(c => c.id === a.prevColumnId && c.id !== a.columnId)) {
        a.columnId = a.prevColumnId;
      } else if (validDoneCol && a.columnId === validDoneCol.id) {
        const fallback = cols.find(c => c.id !== validDoneCol.id);
        if (fallback) a.columnId = fallback.id;
      }
    }
    core.saveTripRecord(ctx.trip, `"${a.name}" reaberta (${a.progress}%).`);
  }

  function computeProTotals(cardsOpt) {
    const st = core.getState();
    const cols = getMergedColumns();
    const cards = cardsOpt || getProSortedActivities();
    const today = core.fmtISO(new Date());
    const plus7 = core.fmtISO(new Date(Date.now() + 7 * core.DAY));

    let doneCards = 0, overdueCount = 0, dueSoonCount = 0, sumProg = 0;
    let totalIncome = 0, receivedIncome = 0, totalExpense = 0, paidExpense = 0;
    const byColumn = {};
    const byType = {};
    const byClient = {};

    cols.forEach(c => { byColumn[c.id] = { id: c.id, title: c.title, color: c.color, count: 0, amount: 0 }; });

    cards.forEach(a => {
      const done = isCardDone(a, cols);
      if (done) doneCards++;
      sumProg += Number(a.progress) || 0;
      const due = a.end || a.start;
      if (!done && due && due < today) overdueCount++;
      else if (!done && due && due >= today && due <= plus7) dueSoonCount++;

      const planned = Number(a.amount) || 0;
      const real = Number(a.actualAmount) > 0 ? Number(a.actualAmount) : planned;
      const val = a.finStatus === "Liquidado" ? real : planned;

      if (a.finDirection === "income" && val > 0) {
        totalIncome += val;
        if (a.finStatus === "Liquidado") receivedIncome += val;
      } else if (a.finDirection === "expense" && val > 0) {
        totalExpense += val;
        if (a.finStatus === "Liquidado") paidExpense += val;
      }

      if (byColumn[a.columnId]) {
        byColumn[a.columnId].count++;
        byColumn[a.columnId].amount += val;
      }
      if (!byType[a.type]) byType[a.type] = { type: a.type, count: 0, income: 0, expense: 0 };
      byType[a.type].count++;
      if (a.finDirection === "income") byType[a.type].income += val;
      if (a.finDirection === "expense") byType[a.type].expense += val;

      const cl = String(a.client || "Geral").trim() || "Geral";
      if (!byClient[cl]) byClient[cl] = { client: cl, count: 0, income: 0, expense: 0 };
      byClient[cl].count++;
      if (a.finDirection === "income") byClient[cl].income += val;
      if (a.finDirection === "expense") byClient[cl].expense += val;
    });

    const taxPct = Math.max(0, Number(st.params?.taxRatePct) || 0);
    const taxAmount = Math.round((totalIncome * (taxPct / 100)) * 100) / 100;
    return {
      totalCards: cards.length,
      doneCards,
      overdueCount,
      dueSoonCount,
      avgProgress: cards.length ? (sumProg / cards.length) : 0,
      totalIncome,
      receivedIncome,
      pendingIncome: Math.max(0, totalIncome - receivedIncome),
      totalExpense,
      paidExpense,
      pendingExpense: Math.max(0, totalExpense - paidExpense),
      netPlanned: totalIncome - totalExpense,
      netRealized: receivedIncome - paidExpense,
      taxAmount,
      byColumn,
      byType,
      byClient
    };
  }

  function refreshProFilterOptions(allCards) {
    const cols = getMergedColumns();
    const labels = getMergedLabels();
    const allProTypes = getAllProTypes();
    Object.keys(allProTypes).forEach(tid => {
      if (!knownProTypeIds.has(tid)) {
        knownProTypeIds.add(tid);
        proBoardTypeSet.add(tid);
        proGanttTypeSet.add(tid);
        proTableTypeSet.add(tid);
      }
    });
    const typeItems = Object.values(allProTypes).map(t => ({
      id: t.id,
      label: t.short,
      iconHtml: t.iconHtml || t.icon,
      color: t.color
    }));
    const colItems = [...cols.map(c => ({ id: c.id, label: c.title })), { id: "__none__", label: "Sem lista (Gantt/Timeline)" }];
    const labelItems = labels.map(l => ({ id: l.id, label: l.name }));
    const tagItems = core.getAllAvailableTags(allCards).map(tg => ({ id: tg, label: tg }));
    populateProAssigneeSelect();

    if (!proBoardColMsel && $("#proBoardColFilter")) {
      proBoardColMsel = core.createMultiSelect($("#proBoardColFilter"), {
        minSelected: 0,
        allLabel: "Todas",
        noneLabel: "✕ Limpar",
        getLabel: sel => sel.length ? `Listas (${sel.length})` : "Lista: Todas",
        isHighlighted: sel => sel.length > 0,
        onChange: ids => { proBoardColSet = new Set(ids); onProBoardFilterChanged(); }
      });
    }
    if (!proBoardTypeMsel && $("#proBoardTypeFilter")) {
      proBoardTypeMsel = core.createMultiSelect($("#proBoardTypeFilter"), {
        minSelected: 0,
        allLabel: "Todos",
        noneLabel: "✕ Nenhum",
        getLabel: (sel, all) => sel.length === 0 ? "Tipo: Nenhum" : (sel.length === all.length ? "Tipo: Todos" : `Tipos (${sel.length})`),
        onChange: ids => { proBoardTypeSet = new Set(ids); onProBoardFilterChanged(); }
      });
    }
    if (!proBoardLabelMsel && $("#proBoardLabelFilter")) {
      proBoardLabelMsel = core.createMultiSelect($("#proBoardLabelFilter"), {
        minSelected: 0,
        allLabel: "Todas",
        noneLabel: "✕ Limpar",
        getLabel: sel => sel.length ? `Etiquetas (${sel.length})` : "Etiqueta: Todas",
        isHighlighted: sel => sel.length > 0,
        onChange: ids => { proBoardLabelSet = new Set(ids); onProBoardFilterChanged(); }
      });
    }
    if (!proBoardTagMsel && $("#proBoardTagFilter")) {
      proBoardTagMsel = core.createMultiSelect($("#proBoardTagFilter"), {
        minSelected: 0,
        allLabel: "Todas",
        noneLabel: "✕ Limpar",
        getLabel: sel => sel.length ? `Tags (${sel.length})` : "Tag: Todas",
        isHighlighted: sel => sel.length > 0,
        onChange: ids => { proBoardTagSet = new Set(ids); onProBoardFilterChanged(); }
      });
    }
    if (proBoardColMsel) proBoardColMsel.setOptions(cols.map(c => ({ id: c.id, label: c.title })), [...proBoardColSet]);
    if (proBoardTypeMsel) proBoardTypeMsel.setOptions(typeItems, [...proBoardTypeSet]);
    if (proBoardLabelMsel) proBoardLabelMsel.setOptions(labelItems, [...proBoardLabelSet]);
    if (proBoardTagMsel) proBoardTagMsel.setOptions(tagItems, [...proBoardTagSet]);

    // Gantt, Dashboard e Financeiro — Filtros Unificados Completos
    const onColChange = ids => { proGanttColSet = new Set(ids); applyAndRenderProFilteredViews(); };
    const onTypeChange = ids => { proGanttTypeSet = new Set(ids); applyAndRenderProFilteredViews(); };
    const onLabelChange = ids => { proGanttLabelSet = new Set(ids); applyAndRenderProFilteredViews(); };
    const onTagChange = ids => { proGanttTagSet = new Set(ids); applyAndRenderProFilteredViews(); };
    const colOptCfg = {
      minSelected: 0,
      allLabel: "Todas",
      noneLabel: "✕ Limpar",
      getLabel: sel => sel.length ? `Listas (${sel.length})` : "Lista: Todas",
      isHighlighted: sel => sel.length > 0,
      onChange: onColChange
    };
    const typeOptCfg = {
      minSelected: 0,
      allLabel: "Todos",
      noneLabel: "✕ Nenhum",
      getLabel: (sel, all) => sel.length === 0 ? "Tipo: Nenhum" : (sel.length === all.length ? "Tipo: Todos" : `Tipos (${sel.length})`),
      onChange: onTypeChange
    };
    const labelOptCfg = {
      minSelected: 0,
      allLabel: "Todas",
      noneLabel: "✕ Limpar",
      getLabel: sel => sel.length ? `Etiquetas (${sel.length})` : "Etiqueta: Todas",
      isHighlighted: sel => sel.length > 0,
      onChange: onLabelChange
    };
    const tagOptCfg = {
      minSelected: 0,
      allLabel: "Todas",
      noneLabel: "✕ Limpar",
      getLabel: sel => sel.length ? `Tags (${sel.length})` : "Tag: Todas",
      isHighlighted: sel => sel.length > 0,
      onChange: onTagChange
    };
    if (!proGanttColMsel && $("#proGanttColFilter")) proGanttColMsel = core.createMultiSelect($("#proGanttColFilter"), colOptCfg);
    if (!proMapColMsel && $("#proMapColFilter")) proMapColMsel = core.createMultiSelect($("#proMapColFilter"), colOptCfg);
    if (!proTravelsColMsel && $("#proTravelsColFilter")) proTravelsColMsel = core.createMultiSelect($("#proTravelsColFilter"), colOptCfg);
    if (!proControlColMsel && $("#proControlColFilter")) proControlColMsel = core.createMultiSelect($("#proControlColFilter"), colOptCfg);
    if (!proDashColMsel && $("#proDashColFilter")) proDashColMsel = core.createMultiSelect($("#proDashColFilter"), colOptCfg);
    if (!proFinColMsel && $("#proFinColFilter")) proFinColMsel = core.createMultiSelect($("#proFinColFilter"), colOptCfg);
    if (!proGanttTypeMsel && $("#proGanttTypeFilter")) proGanttTypeMsel = core.createMultiSelect($("#proGanttTypeFilter"), typeOptCfg);
    if (!proMapTypeMsel && $("#proMapTypeFilter")) proMapTypeMsel = core.createMultiSelect($("#proMapTypeFilter"), typeOptCfg);
    if (!proTravelsTypeMsel && $("#proTravelsTypeFilter")) proTravelsTypeMsel = core.createMultiSelect($("#proTravelsTypeFilter"), typeOptCfg);
    if (!proControlTypeMsel && $("#proControlTypeFilter")) proControlTypeMsel = core.createMultiSelect($("#proControlTypeFilter"), typeOptCfg);
    if (!proDashTypeMsel && $("#proDashTypeFilter")) proDashTypeMsel = core.createMultiSelect($("#proDashTypeFilter"), typeOptCfg);
    if (!proFinTypeMsel && $("#proFinTypeFilter")) proFinTypeMsel = core.createMultiSelect($("#proFinTypeFilter"), typeOptCfg);
    if (!proGanttLabelMsel && $("#proGanttLabelFilter")) proGanttLabelMsel = core.createMultiSelect($("#proGanttLabelFilter"), labelOptCfg);
    if (!proMapLabelMsel && $("#proMapLabelFilter")) proMapLabelMsel = core.createMultiSelect($("#proMapLabelFilter"), labelOptCfg);
    if (!proTravelsLabelMsel && $("#proTravelsLabelFilter")) proTravelsLabelMsel = core.createMultiSelect($("#proTravelsLabelFilter"), labelOptCfg);
    if (!proControlLabelMsel && $("#proControlLabelFilter")) proControlLabelMsel = core.createMultiSelect($("#proControlLabelFilter"), labelOptCfg);
    if (!proDashLabelMsel && $("#proDashLabelFilter")) proDashLabelMsel = core.createMultiSelect($("#proDashLabelFilter"), labelOptCfg);
    if (!proFinLabelMsel && $("#proFinLabelFilter")) proFinLabelMsel = core.createMultiSelect($("#proFinLabelFilter"), labelOptCfg);
    if (!proGanttTagMsel && $("#proGanttTagFilter")) proGanttTagMsel = core.createMultiSelect($("#proGanttTagFilter"), tagOptCfg);
    if (!proMapTagMsel && $("#proMapTagFilter")) proMapTagMsel = core.createMultiSelect($("#proMapTagFilter"), tagOptCfg);
    if (!proTravelsTagMsel && $("#proTravelsTagFilter")) proTravelsTagMsel = core.createMultiSelect($("#proTravelsTagFilter"), tagOptCfg);
    if (!proControlTagMsel && $("#proControlTagFilter")) proControlTagMsel = core.createMultiSelect($("#proControlTagFilter"), tagOptCfg);
    if (!proDashTagMsel && $("#proDashTagFilter")) proDashTagMsel = core.createMultiSelect($("#proDashTagFilter"), tagOptCfg);
    if (!proFinTagMsel && $("#proFinTagFilter")) proFinTagMsel = core.createMultiSelect($("#proFinTagFilter"), tagOptCfg);

    [proGanttColMsel, proMapColMsel, proTravelsColMsel, proControlColMsel, proDashColMsel, proFinColMsel].forEach(m => { if (m) m.setOptions(colItems, [...proGanttColSet]); });
    [proGanttTypeMsel, proMapTypeMsel, proTravelsTypeMsel, proControlTypeMsel, proDashTypeMsel, proFinTypeMsel].forEach(m => { if (m) m.setOptions(typeItems, [...proGanttTypeSet]); });
    [proGanttLabelMsel, proMapLabelMsel, proTravelsLabelMsel, proControlLabelMsel, proDashLabelMsel, proFinLabelMsel].forEach(m => { if (m) m.setOptions(labelItems, [...proGanttLabelSet]); });
    [proGanttTagMsel, proMapTagMsel, proTravelsTagMsel, proControlTagMsel, proDashTagMsel, proFinTagMsel].forEach(m => { if (m) m.setOptions(tagItems, [...proGanttTagSet]); });
    syncProFilterUIs();

    // Tabela filtros
    if (!proTableColMsel && $("#proFilterCol")) {
      proTableColMsel = core.createMultiSelect($("#proFilterCol"), {
        minSelected: 0,
        allLabel: "Todas",
        noneLabel: "✕ Limpar",
        getLabel: sel => sel.length ? `Listas (${sel.length})` : "Lista: Todas",
        isHighlighted: sel => sel.length > 0,
        onChange: ids => { proTableColSet = new Set(ids); renderProTable(); }
      });
    }
    if (!proTableTypeMsel && $("#proFilterType")) {
      proTableTypeMsel = core.createMultiSelect($("#proFilterType"), {
        minSelected: 0,
        allLabel: "Todos",
        noneLabel: "✕ Nenhum",
        getLabel: (sel, all) => sel.length === 0 ? "Tipo: Nenhum" : (sel.length === all.length ? "Tipo: Todos" : `Tipos (${sel.length})`),
        onChange: ids => { proTableTypeSet = new Set(ids); renderProTable(); }
      });
    }
    if (!proTableLabelMsel && $("#proFilterLabel")) {
      proTableLabelMsel = core.createMultiSelect($("#proFilterLabel"), {
        minSelected: 0,
        allLabel: "Todas",
        noneLabel: "✕ Limpar",
        getLabel: sel => sel.length ? `Etiquetas (${sel.length})` : "Etiqueta: Todas",
        isHighlighted: sel => sel.length > 0,
        onChange: ids => { proTableLabelSet = new Set(ids); renderProTable(); }
      });
    }
    if (!proTableTagMsel && $("#proFilterTag")) {
      proTableTagMsel = core.createMultiSelect($("#proFilterTag"), {
        minSelected: 0,
        allLabel: "Todas",
        noneLabel: "✕ Limpar",
        getLabel: sel => sel.length ? `Tags (${sel.length})` : "Tag: Todas",
        isHighlighted: sel => sel.length > 0,
        onChange: ids => { proTableTagSet = new Set(ids); renderProTable(); }
      });
    }
    if (proTableColMsel) proTableColMsel.setOptions(colItems, [...proTableColSet]);
    if (proTableTypeMsel) proTableTypeMsel.setOptions(typeItems, [...proTableTypeSet]);
    if (proTableLabelMsel) proTableLabelMsel.setOptions(labelItems, [...proTableLabelSet]);
    if (proTableTagMsel) proTableTagMsel.setOptions(tagItems, [...proTableTagSet]);
  }

  function formatProFinShort(a) {
    const val = Number(a.actualAmount) > 0 ? Number(a.actualAmount) : (Number(a.amount) || 0);
    if (val <= 0) return "";
    if (a.finDirection === "income") return `+${core.money(val)}`;
    if (a.finDirection === "expense") return `-${core.money(val)}`;
    return "";
  }

  function matchProCardFilters(a, cfg, colsOpt = null) {
    const cols = colsOpt || getMergedColumns();
    if (cfg.colSet && cfg.colSet.size > 0) {
      const colKey = a.columnId || "__none__";
      if (!cfg.colSet.has(colKey)) return false;
    }
    if (cfg.typeSet && !cfg.typeSet.has(a.type)) return false;
    if (cfg.labelSet && cfg.labelSet.size > 0 && !(Array.isArray(a.labels) && a.labels.some(id => cfg.labelSet.has(id)))) return false;
    if (cfg.tagSet && cfg.tagSet.size > 0 && !(Array.isArray(a.tags) && a.tags.some(t => cfg.tagSet.has(t)))) return false;
    if (cfg.prio && a.priority !== cfg.prio) return false;
    const asgList = getCardAssigneesList(a);
    if (cfg.assignee) {
      if (cfg.assignee === "__none__") {
        if (asgList.length > 0) return false;
      } else {
        const targetAsg = cfg.assignee.toLowerCase();
        if (!asgList.some(e => e.name.toLowerCase() === targetAsg)) return false;
      }
    }
    if (cfg.travel) {
      if (cfg.travel === "travels") {
        if (cfg.assignee && cfg.assignee !== "__none__") {
          const targetAsg = cfg.assignee.toLowerCase();
          if (!asgList.some(e => e.name.toLowerCase() === targetAsg && e.travels)) return false;
        } else if (!asgList.some(e => e.travels)) {
          return false;
        }
      } else if (cfg.travel === "local") {
        if (asgList.some(e => e.travels)) return false;
      }
    }
    if (cfg.client && !String(a.client || "").toLowerCase().includes(cfg.client)) return false;
    if (cfg.location && !String(a.location || "").toLowerCase().includes(cfg.location)) return false;
    if (cfg.done) {
      const isDone = isCardDone(a, cols);
      if (cfg.done === "done" && !isDone) return false;
      if (cfg.done === "pending" && isDone) return false;
      if (cfg.done === "nodate" && a.start) return false;
    }
    if (cfg.finDir) {
      const dir = a.finDirection || "none";
      if (dir !== cfg.finDir) return false;
    }
    if (cfg.finStatus) {
      if ((a.finDirection || "none") === "none") return false;
      if ((a.finStatus || "Previsto") !== cfg.finStatus) return false;
    }
    if (cfg.tripsOnly) {
      const rng = getCardTravelDateRange(a, cfg.assignee);
      if (!rng) return false;
      if (cfg.dateFrom && (!rng.start || (rng.end || rng.start) < cfg.dateFrom)) return false;
      if (cfg.dateTo && (!rng.start || rng.start > cfg.dateTo)) return false;
    } else {
      if (cfg.dateFrom) {
        if (!a.start || (a.end || a.start) < cfg.dateFrom) return false;
      }
      if (cfg.dateTo) {
        if (!a.start || a.start > cfg.dateTo) return false;
      }
    }
    if (cfg.q) {
      const subTxt = Array.isArray(a.subtasks) ? a.subtasks.map(s => s.text).join(" ") : "";
      const asgTxt = asgList.map(e => e.name).join(" ");
      const relTxt = window.MyPlanCardRelations
        ? window.MyPlanCardRelations.getRelatedSearchText(a, getProAllActivitiesForRelations())
        : "";
      const hay = `${a.name} ${a.type} ${a.client || ""} ${asgTxt} ${a.location || ""} ${a.meetingLink || ""} ${a.notes || ""} ${(a.tags || []).join(" ")} ${subTxt} ${relTxt}`.toLowerCase();
      if (!hay.includes(cfg.q)) return false;
    }
    return true;
  }

  /* ---------- 1. QUADRO KANBAN ---------- */
  /** Lê o modo condensado das Configurações e aplica o zoom condensado (padrão 75%) ao entrar/sair ou ao mudar o zoom configurado. */
  function syncProBoardCondensed() {
    const cp = window.MyPlanBoardCondensed?.get?.() || { on: false, zoom: 75, fields: {} };
    const key = cp.on ? `on:${cp.zoom}` : "off";
    if (key !== proCondensedKey) {
      if (cp.on) {
        if (proBoardZoomBeforeCondensed === null) proBoardZoomBeforeCondensed = proBoardZoom;
        proBoardZoom = cp.zoom / 100;
      } else if (proBoardZoomBeforeCondensed !== null) {
        proBoardZoom = proBoardZoomBeforeCondensed;
        proBoardZoomBeforeCondensed = null;
      }
      proCondensedKey = key;
    }
    const toggle = $("#btnProBoardCondensed");
    if (toggle) toggle.setAttribute("aria-pressed", cp.on ? "true" : "false");
    const board = $("#proBoard");
    if (board) board.classList.toggle("is-condensed", cp.on);
    return cp;
  }

  function updateProBoardZoomReadout() {
    const btn = $("#btnProBoardZoomReset");
    if (btn) btn.textContent = `${Math.round(proBoardZoom * 100)}%`;
    const board = $("#proBoard");
    if (board) {
      board.style.setProperty("--board-zoom", String(proBoardZoom));
      board.setAttribute("data-zoom-compact", proBoardZoom < 0.85 ? "1" : "0");
    }
  }

  function stepProBoardZoom(delta) {
    let idx = BOARD_ZOOM_STEPS.findIndex(v => v >= proBoardZoom);
    if (idx < 0) idx = BOARD_ZOOM_STEPS.length - 1;
    const nextIdx = Math.max(0, Math.min(BOARD_ZOOM_STEPS.length - 1, idx + delta));
    proBoardZoom = BOARD_ZOOM_STEPS[nextIdx];
    updateProBoardZoomReadout();
  }

  function getProBoardFilterCfg() {
    return {
      colSet: proBoardColSet,
      typeSet: proBoardTypeSet,
      labelSet: proBoardLabelSet,
      tagSet: proBoardTagSet,
      q: ($("#proBoardSearch")?.value || "").trim().toLowerCase(),
      prio: $("#proBoardPrioFilter")?.value || "",
      assignee: $("#proBoardAssigneeFilter")?.value || "",
      travel: $("#proBoardTravelFilter")?.value || "",
      client: ($("#proBoardClientFilter")?.value || "").trim().toLowerCase(),
      location: ($("#proBoardLocationFilter")?.value || "").trim().toLowerCase(),
      done: $("#proBoardDoneFilter")?.value || "",
      finDir: $("#proBoardFinDirFilter")?.value || "",
      finStatus: $("#proBoardFinStatusFilter")?.value || "",
      dateFrom: $("#proBoardDateFrom")?.value || "",
      dateTo: $("#proBoardDateTo")?.value || "",
      tripsOnly: Boolean($("#proBoardTripsOnlyFilter")?.checked)
    };
  }

  function syncProBoardFilterUI() {
    const totalTypes = Object.keys(getAllProTypes()).length;
    const cfg = getProBoardFilterCfg();
    const activeCount = (cfg.q ? 1 : 0)
      + (proBoardColSet.size > 0 ? 1 : 0)
      + (proBoardTypeSet.size < totalTypes ? 1 : 0)
      + (proBoardLabelSet.size > 0 ? 1 : 0)
      + (proBoardTagSet.size > 0 ? 1 : 0)
      + (cfg.prio ? 1 : 0)
      + (cfg.assignee ? 1 : 0)
      + (cfg.travel ? 1 : 0)
      + (cfg.client ? 1 : 0)
      + (cfg.location ? 1 : 0)
      + (cfg.done ? 1 : 0)
      + (cfg.finDir ? 1 : 0)
      + (cfg.finStatus ? 1 : 0)
      + ((cfg.dateFrom || cfg.dateTo) ? 1 : 0)
      + (cfg.tripsOnly ? 1 : 0);
    const fBtn = $("#btnProBoardFilterPop");
    const fCnt = $("#proBoardFilterCount");
    const clearBtn = $("#btnProBoardClearFilters");
    if (fBtn) fBtn.classList.toggle("has-active", activeCount > 0);
    if (fCnt) {
      fCnt.textContent = activeCount ? String(activeCount) : "";
      fCnt.hidden = !activeCount;
    }
    if (clearBtn) clearBtn.hidden = activeCount === 0;
  }

  function resetProBoardFilters() {
    proBoardColSet.clear();
    proBoardTypeSet = new Set(Object.keys(getAllProTypes()));
    proBoardLabelSet.clear();
    proBoardTagSet.clear();
    [
      "#proBoardSearch", "#proBoardPrioFilter", "#proBoardAssigneeFilter", "#proBoardTravelFilter",
      "#proBoardClientFilter", "#proBoardLocationFilter", "#proBoardDoneFilter",
      "#proBoardFinDirFilter", "#proBoardFinStatusFilter", "#proBoardDateFrom", "#proBoardDateTo"
    ].forEach(sel => { if ($(sel)) $(sel).value = ""; });
    if ($("#proBoardTripsOnlyFilter")) $("#proBoardTripsOnlyFilter").checked = false;
    if (proBoardColMsel) proBoardColMsel.setSelected([]);
    if (proBoardTypeMsel) proBoardTypeMsel.setSelected([...proBoardTypeSet]);
    if (proBoardLabelMsel) proBoardLabelMsel.setSelected([]);
    if (proBoardTagMsel) proBoardTagMsel.setSelected([]);
    if (isProFilterSyncEnabled()) {
      resetProUnifiedFilters();
    } else {
      renderProBoard();
    }
  }

  /* v157: arrastar cartões do Quadro — responsivo, com espaço aberto ao vivo,
     rolagem automática nas bordas e toque (pressionar e arrastar) no celular. */
  function attachProCardSorter(board, onDrop) {
    if (!board || board.__proSorter) return;
    board.__proSorter = true;
    const CARD = ".pro-card[data-card-id]";
    const BODY = ".pro-col-body";
    let pend = null;   // gesto iniciado, ainda não virou arrasto
    let drag = null;   // arrasto em andamento
    let suppressClickUntil = 0;
    const reduce = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    const cardsIn = (body, except) => [...body.querySelectorAll(CARD)].filter(c => c !== except && c.parentElement === body);
    function flip(bodies, mutate) {
      const els = [];
      bodies.forEach(b => b && cardsIn(b, drag.card).forEach(c => els.push([c, c.getBoundingClientRect().top])));
      mutate();
      if (reduce()) return;
      els.forEach(([c, oldTop]) => {
        const dy = oldTop - c.getBoundingClientRect().top;
        if (!dy) return;
        c.style.transition = "none";
        c.style.transform = `translateY(${dy}px)`;
        void c.offsetWidth; // aplica a posição antiga antes de animar até a nova
        c.style.transition = "transform .16s cubic-bezier(.2,.7,.2,1)";
        c.style.transform = "";
      });
    }
    function placeAt(x, y) {
      const under = document.elementFromPoint(x, y);
      const col = under?.closest?.(".pro-col[data-col-id]");
      if (!col || !board.contains(col)) return;
      const body = col.querySelector(BODY);
      if (!body) return;
      const list = cardsIn(body, drag.card);
      let before = null;
      for (const c of list) {
        const r = c.getBoundingClientRect();
        // posição final do cartão, sem o deslocamento da animação em curso
        let shift = 0;
        const tf = getComputedStyle(c).transform;
        if (tf && tf !== "none") { const m = tf.match(/matrix\(([^)]+)\)/); if (m) shift = parseFloat(m[1].split(",")[5]) || 0; }
        if (y < r.top - shift + r.height / 2) { before = c; break; }
      }
      if (drag.card.parentElement === body) {
        let cur = drag.card.nextElementSibling;
        while (cur && !cur.matches(CARD)) cur = cur.nextElementSibling;
        if (cur === before) return; // já está no lugar certo
      }
      const from = drag.card.parentElement;
      flip([from, body], () => {
        body.querySelectorAll(":scope > .muted").forEach(m => { m.hidden = true; });
        if (before) body.insertBefore(drag.card, before);
        else {
          const lastCard = list[list.length - 1];
          if (lastCard) lastCard.after(drag.card); else body.prepend(drag.card);
        }
      });
      board.querySelectorAll(".pro-col.drag-over").forEach(c => c !== col && c.classList.remove("drag-over"));
      col.classList.add("drag-over");
    }
    function scrollerY(el) {
      for (let n = el; n && n !== document.body; n = n.parentElement) {
        const cs = getComputedStyle(n);
        if (/(auto|scroll)/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 2) return n;
      }
      return document.scrollingElement;
    }
    function scrollerX(el) {
      for (let n = el; n && n !== document.body; n = n.parentElement) {
        const cs = getComputedStyle(n);
        if (/(auto|scroll)/.test(cs.overflowX) && n.scrollWidth > n.clientWidth + 2) return n;
      }
      return null;
    }
    const edgeSpeed = (pos, start, end) => {
      const zone = Math.min(80, (end - start) / 4);
      if (pos < start + zone) return -Math.ceil(((start + zone - pos) / zone) * 18);
      if (pos > end - zone) return Math.ceil(((pos - (end - zone)) / zone) * 18);
      return 0;
    };
    function tick() {
      if (!drag) return;
      const { x, y } = drag;
      const under = document.elementFromPoint(x, y);
      const body = under?.closest?.(BODY) || drag.card.parentElement;
      const sy = scrollerY(body);
      if (sy) {
        const r = sy === document.scrollingElement ? { top: 0, bottom: innerHeight } : sy.getBoundingClientRect();
        const v = edgeSpeed(y, Math.max(0, r.top), Math.min(innerHeight, r.bottom));
        if (v) { sy.scrollTop += v; placeAt(x, y); }
      }
      const sx = scrollerX(board) || (board.scrollWidth > board.clientWidth ? board : null);
      if (sx) {
        const r = sx.getBoundingClientRect();
        const v = edgeSpeed(x, Math.max(0, r.left), Math.min(innerWidth, r.right));
        if (v) { sx.scrollLeft += v; placeAt(x, y); }
      }
    }
    function begin(e) {
      const card = pend.card;
      const r = card.getBoundingClientRect();
      const ghost = card.cloneNode(true);
      ghost.classList.add("pro-card-ghost");
      ghost.removeAttribute("data-card-id");
      Object.assign(ghost.style, { width: r.width + "px", height: r.height + "px", left: r.left + "px", top: r.top + "px" });
      document.body.appendChild(ghost);
      card.classList.add("is-drag-source");
      drag = {
        card, ghost, dx: pend.x - r.left, dy: pend.y - r.top, x: e.clientX, y: e.clientY,
        fromBody: card.parentElement, fromNext: card.nextElementSibling, raf: 0
      };
      pend = null;
      document.body.classList.add("pro-card-dragging");
      document.addEventListener("touchmove", holdPageScroll, { passive: false });
      if (e.pointerType !== "mouse") { try { navigator.vibrate?.(12); } catch {} }
      move(e);
      drag.raf = setInterval(tick, 16);
    }
    function move(e) {
      if (!drag) return;
      drag.x = e.clientX; drag.y = e.clientY;
      drag.ghost.style.transform = `translate(${e.clientX - drag.dx - parseFloat(drag.ghost.style.left)}px, ${e.clientY - drag.dy - parseFloat(drag.ghost.style.top)}px) rotate(2deg)`;
      placeAt(e.clientX, e.clientY);
    }
    function cleanup() {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onCancel);
      document.removeEventListener("keydown", onKey, true);
      clearTimeout(pend?.timer);
      pend = null;
      document.removeEventListener("touchmove", holdPageScroll);
      if (!drag) return;
      clearInterval(drag.raf);
      drag.ghost.remove();
      drag.card.classList.remove("is-drag-source");
      document.body.classList.remove("pro-card-dragging");
      board.querySelectorAll(".pro-col.drag-over").forEach(c => c.classList.remove("drag-over"));
      drag = null;
    }
    function onMove(e) {
      if (drag) { e.preventDefault(); return move(e); }
      if (!pend) return;
      const dist = Math.hypot(e.clientX - pend.x, e.clientY - pend.y);
      if (pend.touch) { if (dist > 10) cleanup(); return; } // rolou a tela antes do toque longo
      if (dist > 5) begin(e);
    }
    function onUp() {
      if (!drag) return cleanup();
      const { card, fromBody, fromNext } = drag;
      const body = card.parentElement;
      const col = body?.closest(".pro-col[data-col-id]");
      let next = card.nextElementSibling;
      while (next && !next.matches(CARD)) next = next.nextElementSibling;
      const changed = body !== fromBody || card.nextElementSibling !== fromNext;
      suppressClickUntil = Date.now() + 350;
      cleanup();
      if (changed && col) onDrop(card.dataset.cardId, col.dataset.colId, next ? next.dataset.cardId : null);
    }
    function onCancel() {
      const had = Boolean(drag);
      cleanup();
      if (had) renderProBoard();
    }
    function onKey(e) { if (e.key === "Escape" && drag) { e.preventDefault(); onCancel(); } }

    board.addEventListener("pointerdown", e => {
      if (e.button !== 0 || drag || pend) return;
      const card = e.target.closest(CARD);
      if (!card || !board.contains(card)) return;
      if (e.target.closest("button, select, input, textarea, a, [contenteditable=true]")) return;
      if (core.getActiveTrip()?.role === "viewer" && core.getSelectedTrips().length <= 1) return;
      const touch = e.pointerType !== "mouse";
      pend = { card, x: e.clientX, y: e.clientY, touch, timer: 0 };
      if (touch) pend.timer = setTimeout(() => { if (pend) begin({ clientX: pend.x, clientY: pend.y, pointerType: "touch" }); }, 260);
      document.addEventListener("pointermove", onMove, { passive: true });
      document.addEventListener("pointerup", onUp);
      document.addEventListener("pointercancel", onCancel);
      document.addEventListener("keydown", onKey, true);
    });
    // v196: segura a rolagem só enquanto o cartão está sendo arrastado (antes ficava um touchmove bloqueante o tempo todo)
    const holdPageScroll = e => { if (drag) e.preventDefault(); };
    board.addEventListener("click", e => { if (Date.now() < suppressClickUntil) { e.stopPropagation(); e.preventDefault(); } }, true);
    board.addEventListener("contextmenu", e => { if (drag || pend?.touch) e.preventDefault(); });
  }

  function renderProBoard() {
    const board = $("#proBoard");
    if (!board) return;
    attachProCardSorter(board, moveCardToColumn);
    const condState = syncProBoardCondensed();
    const condFields = condState.on ? condState.fields : null;
    updateProBoardZoomReadout();
    syncProBoardFilterUI();
    const st = core.getState();
    const trips = core.getSelectedTrips();
    const multi = trips.length > 1;
    const active = core.getActiveTrip();

    const roleBadge = $("#proBoardRoleBadge");
    if (roleBadge) {
      if (!multi && active && active.role !== "owner") {
        roleBadge.textContent = `Compartilhado (${active.ownerName || "usuário"})`;
        roleBadge.hidden = false;
      } else {
        roleBadge.hidden = true;
      }
    }

    const cfg = getProBoardFilterCfg();
    const cols = getMergedColumns();
    const labels = getMergedLabels();
    const labelMap = new Map(labels.map(l => [l.id, l]));
    const today = core.fmtISO(new Date());
    const soon = core.fmtISO(new Date(Date.now() + 3 * core.DAY));

    const allRelActs = getProAllActivitiesForRelations();
    const allCards = projectCardsForTravelDates(
      getProSortedActivities().filter(a => matchProCardFilters(a, cfg, cols)),
      cfg.tripsOnly,
      cfg.assignee
    );
    const visibleCols = proBoardColSet.size > 0 ? cols.filter(c => proBoardColSet.has(c.id)) : cols;

    updateProOrgBadge();
    board.innerHTML = visibleCols.map(col => {
      const colCards = allCards
        .filter(c => Boolean(c.columnId) && (c.columnId === col.id || (!cols.some(x => x.id === c.columnId) && col === cols[0])))
        .slice()
        .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || String(a.start || "9999-99-99").localeCompare(String(b.start || "9999-99-99")));

      const cardsHtml = colCards.map(c => {
        const info = getProTypeInfo(c.type);
        const done = isCardDone(c, cols);
        if (condFields) {
          // Quadro condensado: título + só os campos marcados nas Configurações (cartões de mesma altura)
          const cExtras = [];
          if (condFields.responsible) cExtras.push(renderAssigneeBadgesHTML(c) || "");
          if (condFields.priority && c.priority) {
            const cPrioCls = c.priority === "Crítica" ? "p-crit" : (c.priority === "Alta" ? "p-alta" : "");
            cExtras.push(`<span class="pro-prio-chip ${cPrioCls}">${core.esc(c.priority)}</span>`);
          }
          if (condFields.checklist && Array.isArray(c.subtasks) && c.subtasks.length) {
            cExtras.push(`<span class="pro-chk-chip">${c.subtasks.filter(s => s.done).length}/${c.subtasks.length}</span>`);
          }
          const hasExtraRow = Boolean(condFields.responsible || condFields.priority || condFields.checklist);
          return `<article class="pro-card is-cond${done ? " is-done" : ""}" data-card-id="${core.esc(c.id)}">
            <div class="pro-card-top">
              <div class="pro-card-title" style="display:flex;align-items:center;gap:6px">
                <button type="button" class="pro-done-btn${done ? " is-done" : ""}" data-pro-toggle-done="${core.esc(c.id)}" title="${done ? "Reabrir tarefa" : "Marcar como concluída"}" aria-label="${done ? "Reabrir tarefa" : "Marcar como concluída"}"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></button>
                <span title="${core.esc(c.name)}">${core.esc(c.name)}</span>
              </div>
            </div>
            ${hasExtraRow ? `<div class="pro-card-cond-extra">${cExtras.join("")}</div>` : ""}
          </article>`;
        }
        const due = c.end || c.start;
        let dueCls = "";
        if (done) dueCls = "due-ok";
        else if (!c.start) dueCls = "";
        else if (due < today) dueCls = "due-late";
        else if (due <= soon) dueCls = "due-soon";

        const lblsHtml = (c.labels || []).map(id => labelMap.get(id)).filter(Boolean)
          .map(l => `<span class="pro-lbl-pill" style="background:${core.esc(l.color)}">${core.esc(l.name)}</span>`).join("");

        const subs = Array.isArray(c.subtasks) ? c.subtasks : [];
        const subsDone = subs.filter(s => s.done).length;
        const finTxt = formatProFinShort(c);
        const prioCls = c.priority === "Crítica" ? "p-crit" : (c.priority === "Alta" ? "p-alta" : "");
        const attCount = Array.isArray(c.attachments) ? c.attachments.length : 0;
        const relCards = window.MyPlanCardRelations
          ? window.MyPlanCardRelations.resolveRelatedCards(c, allRelActs)
          : [];
        const moveOpts = cols.map(mc => `<option value="${core.esc(mc.id)}" ${mc.id === c.columnId ? "selected" : ""}>${core.esc(mc.title)}</option>`).join("");
        const typeColStyle = info.isCustom && info.color ? ` style="--t-color:${core.esc(info.color)}"` : "";

        return `<article class="pro-card${done ? " is-done" : ""}" data-card-id="${core.esc(c.id)}"${typeColStyle}>
          ${c.coverColor ? `<div class="pro-card-cover" style="--cover-c:${core.esc(c.coverColor)}"></div>` : ""}
          ${lblsHtml ? `<div class="pro-card-labels">${lblsHtml}</div>` : ""}
          <div class="pro-card-top">
            <div class="pro-card-title" style="display:flex;align-items:flex-start;gap:6px">
              <button type="button" class="pro-done-btn${done ? " is-done" : ""}" data-pro-toggle-done="${core.esc(c.id)}" title="${done ? "Reabrir tarefa" : "Marcar como concluída"}" aria-label="${done ? "Reabrir tarefa" : "Marcar como concluída"}"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></button>
              <span>${info.icon} ${core.esc(c.name)}</span>
            </div>
            <span class="chip ${info.cls}"${typeColStyle}>${core.esc(info.short)}</span>
          </div>
          ${(c.client || getCardAssigneesList(c).length || c.startTime || c.location) ? `<div class="pro-card-sub">
            ${c.client ? `<span>${core.esc(c.client)}</span>` : ""}
            ${renderAssigneeBadgesHTML(c)}
            ${c.location ? `<span><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z'/><circle cx='12' cy='10' r='3'/></svg> ${core.esc(c.location.split(",")[0])}</span>` : ""}
            ${c.startTime ? `<span><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='12' r='10'/><polyline points='12 6 12 12 16 14'/></svg> ${core.esc(c.startTime)}</span>` : ""}
          </div>` : ""}
          <div class="pro-card-meta">
            ${c.start ? `<span class="pro-due-chip ${dueCls}">${core.fmtShortBR(c.start)}${c.end && c.end !== c.start ? `–${core.fmtShortBR(c.end)}` : ""}</span>` : `<span class="pro-due-chip">${core.esc(tPro("common.noDueDate", null, "Sem prazo"))}</span>`}
            ${finTxt ? `<span class="pro-fin-chip ${c.finDirection === "income" ? "fin-in" : "fin-out"}">${core.esc(finTxt)}</span>` : ""}
            ${subs.length ? `<span class="pro-chk-chip"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='3' y='3' width='18' height='18' rx='2'/><path d='m9 12 2 2 4-4'/></svg> ${subsDone}/${subs.length}</span>` : ""}
            ${c.priority === "Crítica" || c.priority === "Alta" ? `<span class="pro-prio-chip ${prioCls}">${core.esc(c.priority)}</span>` : ""}
            ${attCount ? `<span class="pro-chk-chip"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48'/></svg> ${attCount}</span>` : ""}
            ${relCards.length ? `<button type="button" class="pro-chk-chip pro-rel-chip" data-pro-rel="${core.esc(c.id)}" title="${relCards.length} cartão(ões) relacionado(s)" aria-label="Ver ${relCards.length} cartões relacionados"><svg class='mp-ico' viewBox='0 0 24 24' width='13' height='13' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71'/><path d='M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'/></svg> ${relCards.length}</button>` : ""}
            ${getCardTripBadgeHTML(c)}
          </div>
          ${c.progress > 0 ? `<div class="pro-card-prog" title="Progresso: ${c.progress}%"><i style="width:${c.progress}%"></i></div>` : ""}
          <div class="pro-card-move-row">
            <span class="muted" style="font-size:0.7rem">${c.progress || 0}%</span>
            <select class="pro-card-move-select" data-move-card="${core.esc(c.id)}" title="Mover para outra lista">${moveOpts}</select>
          </div>
        </article>`;
      }).join("");

      return `<section class="pro-col" data-col-id="${core.esc(col.id)}" style="--col-c:${core.esc(col.color || "#2563eb")}">
        <header class="pro-col-head">
          <div class="pro-col-title-wrap">
            <span class="pro-col-title">${core.esc(col.title)}</span>
            <span class="pro-col-count">${colCards.length}</span>
          </div>
          <div class="inline-actions">
            <button type="button" class="icon-btn" data-edit-col="${core.esc(col.id)}" title="Editar lista"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'/></svg></button>
          </div>
        </header>
        <div class="pro-col-body" data-col-body="${core.esc(col.id)}">
          ${cardsHtml || `<div class="muted small" style="text-align:center;padding:18px 8px;border:1px dashed var(--border);border-radius:10px">${core.esc(tPro("pro.dragCardsHere", null, "Arraste cartões para cá"))}</div>`}
        </div>
        <footer class="pro-col-foot">
          <button type="button" class="btn ghost small pro-quick-add-btn" data-quick-open="${core.esc(col.id)}"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M12 5v14'/><path d='M5 12h14'/></svg> Adicionar um cartão</button>
          <form class="pro-quick-add-form" data-quick-form="${core.esc(col.id)}" hidden>
            <input type="text" placeholder="Título do cartão..." required>
            <div class="inline-actions">
              <button type="submit" class="btn primary small">Adicionar</button>
              <button type="button" class="btn ghost small" data-quick-cancel="${core.esc(col.id)}"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
            </div>
          </form>
        </footer>
      </section>`;
    }).join("");

    // Eventos dos cartões e colunas
    let draggingCardId = null;
    board.querySelectorAll(".pro-card[data-card-id]").forEach(cardEl => {
      cardEl.onclick = e => {
        if (e.target.closest("select, button, input")) return;
        openProCardModal(cardEl.dataset.cardId);
      };
    });

    board.querySelectorAll(".pro-col[data-col-id]").forEach(colEl => {
      colEl.addEventListener("dragover", ev => {
        ev.preventDefault();
        colEl.classList.add("drag-over");
      });
      colEl.addEventListener("dragleave", ev => {
        if (!colEl.contains(ev.relatedTarget)) colEl.classList.remove("drag-over");
      });
      colEl.addEventListener("drop", ev => {
        ev.preventDefault();
        colEl.classList.remove("drag-over");
        const cid = draggingCardId || (ev.dataTransfer ? ev.dataTransfer.getData("text/plain") : "");
        const targetColId = colEl.dataset.colId;
        if (!cid || !targetColId) return;
        const targetCardEl = ev.target.closest(".pro-card[data-card-id]");
        moveCardToColumn(cid, targetColId, targetCardEl ? targetCardEl.dataset.cardId : null);
      });
    });

    board.querySelectorAll("[data-pro-toggle-done]").forEach(btn => {
      btn.onclick = e => {
        e.stopPropagation();
        toggleProCardDone(btn.dataset.proToggleDone);
      };
    });
    board.querySelectorAll("[data-pro-rel]").forEach(btn => {
      btn.onclick = e => {
        e.stopPropagation();
        const cardId = btn.dataset.proRel;
        const allActs = getProAllActivitiesForRelations();
        const cardObj = allActs.find(x => String(x.id) === String(cardId));
        if (!cardObj || !window.MyPlanCardRelations) return;
        const related = window.MyPlanCardRelations.resolveRelatedCards(cardObj, allActs);
        window.MyPlanCardRelations.openBoardPopover(btn, related, targetId => {
          openProCardModal(targetId);
        });
      };
    });
    board.querySelectorAll("[data-move-card]").forEach(sel => {
      sel.onclick = e => e.stopPropagation();
      sel.onchange = e => {
        e.stopPropagation();
        moveCardToColumn(sel.dataset.moveCard, sel.value, null);
      };
    });

    board.querySelectorAll("[data-edit-col]").forEach(btn => {
      btn.onclick = () => openProColumnModal(btn.dataset.editCol);
    });
    // v118: reordenar colunas arrastando o cabeçalho (desktop)
    window.MyPlanBoardColumns?.attachReorder(board, {
      mode: "professional",
      colSelector: ".pro-col[data-col-id]",
      getId: el => el.dataset.colId
    });

    board.querySelectorAll("[data-quick-open]").forEach(btn => {
      btn.onclick = () => {
        const colId = btn.dataset.quickOpen;
        const form = board.querySelector(`[data-quick-form="${colId}"]`);
        if (!form) return;
        btn.hidden = true;
        form.hidden = false;
        form.querySelector("input")?.focus();
      };
    });

    board.querySelectorAll("[data-quick-cancel]").forEach(btn => {
      btn.onclick = () => {
        const colId = btn.dataset.quickCancel;
        const form = board.querySelector(`[data-quick-form="${colId}"]`);
        const openBtn = board.querySelector(`[data-quick-open="${colId}"]`);
        if (form) form.hidden = true;
        if (openBtn) openBtn.hidden = false;
      };
    });

    board.querySelectorAll("[data-quick-form]").forEach(form => {
      form.onsubmit = ev => {
        ev.preventDefault();
        const colId = form.dataset.quickForm;
        const inp = form.querySelector("input");
        const title = inp ? inp.value.trim() : "";
        if (!title) return;
        const active = core.getActiveTrip();
        if (active?.role === "viewer") return core.toast("Projeto compartilhado somente para visualização.");
        const st = core.getState();
        const todayIso = core.fmtISO(new Date());
        // v158: cartão novo entra no topo da lista
        const colOrders = (st.activities || []).filter(a => a.columnId === colId).map(a => Number(a.order)).filter(Number.isFinite);
        const nextOrder = colOrders.length ? Math.min(...colOrders) - 1 : 0;
        st.activities.push({
          id: core.uid(),
          type: "Tarefa",
          columnId: colId,
          order: nextOrder,
          name: title,
          start: todayIso,
          end: todayIso,
          priority: "Média",
          progress: 0,
          client: st.params?.clientDefault || "",
          assignee: "",
          location: "",
          coverColor: "",
          labels: [],
          tags: [],
          finDirection: "none",
          amount: 0,
          actualAmount: 0,
          finStatus: "Previsto",
          subtasks: [],
          notes: "",
          attachments: []
        });
        core.save(`Cartão "${title}" criado!`);
      };
    });
  }

  function moveCardToColumn(cardId, targetColId, beforeCardId = null) {
    const ctx = findProCardContext(cardId);
    if (!ctx) return;
    if (ctx.trip?.role === "viewer") {
      core.toast("Projeto compartilhado somente para visualização.");
      renderProBoard();
      return;
    }
    const acts = ctx.data.activities || [];
    const card = ctx.activity;
    const cols = ctx.data.columns || getMergedColumns();
    const targetCol = cols.find(c => c.id === targetColId);
    const doneColId = String(ctx.data.params?.doneColumnId || "");
    const wasDoneCol = (doneColId && card.columnId === doneColId) || card.columnId === "done";
    const isNowDoneCol = (doneColId && targetColId === doneColId) || targetColId === "done";
    card.columnId = targetColId;
    if (isNowDoneCol) {
      card.completed = true;
      if (card.progress < 100) card.progress = 100;
    } else if (wasDoneCol && !isNowDoneCol) {
      card.completed = false;
    }

    const siblings = acts
      .filter(a => a.columnId === targetColId && a.id !== cardId)
      .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
    let insertIdx = siblings.length;
    if (beforeCardId) {
      const idx = siblings.findIndex(s => s.id === beforeCardId);
      if (idx >= 0) insertIdx = idx;
    }
    siblings.splice(insertIdx, 0, card);
    siblings.forEach((s, idx) => { s.order = idx; });

    core.saveTripRecord(ctx.trip, `"${card.name}" movido para ${targetCol?.title || "lista"}`);
  }


  /* ---------- v151: ORGANIZAR CARTÕES (fora do Quadro, triagem e edição em massa) ---------- */
  const orgT = (k, fb, vars) => (window.MyPlanI18n?.t ? window.MyPlanI18n.t(`org.${k}`, vars || null, fb) : String(fb).replace(/\{(\w+)\}/g, (_, x) => (vars && vars[x] != null ? vars[x] : "")));
  const ORG_TRIAGE_RE = /^triagem$/i;
  let proOrgTab = "outside";
  let proOrgSel = new Set();
  let proOrgQuery = "";
  let proOrgSearchTimer = null;
  const orgNormName = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  function proOrgCards() {
    const out = [];
    const cols = getMergedColumns();
    const colIds = new Set(cols.map(c => c.id));
    for (const tr of core.getSelectedTrips()) {
      if (tr?.role === "viewer") continue;
      for (const a of (tr?.data?.activities || [])) {
        if (!a || a.archived) continue;
        out.push({ a, trip: tr, outside: !a.columnId || !colIds.has(a.columnId), triage: (a.tags || []).some(t => ORG_TRIAGE_RE.test(String(t))) });
      }
    }
    // v199: prováveis duplicados (mesmo título, ignorando acentos, maiúsculas e pontuação)
    const cnt = new Map();
    out.forEach(x => { const k = orgNormName(x.a.name); if (k) cnt.set(k, (cnt.get(k) || 0) + 1); });
    out.forEach(x => { x.dup = (cnt.get(orgNormName(x.a.name)) || 0) > 1; });
    return out;
  }
  function proOrgCounts() {
    const all = proOrgCards();
    return { outside: all.filter(x => x.outside).length, triage: all.filter(x => x.triage).length, all: all.length };
  }
  function updateProOrgBadge() {
    const btn = $("#btnProBoardOrganize");
    if (!btn) return;
    const c = proOrgCounts();
    const badge = btn.querySelector(".gantt-pop-count");
    const n = c.outside + c.triage;
    if (badge) { badge.hidden = !n; badge.textContent = String(n); }
    btn.title = orgT("btnTitle", "{o} fora do Quadro · {t} em triagem", { o: c.outside, t: c.triage });
  }
  function proOrgEnsureDialog() {
    let dlg = $("#proOrganizeDialog");
    if (dlg) return dlg;
    dlg = document.createElement("dialog");
    dlg.id = "proOrganizeDialog";
    dlg.className = "modal pro-org-dialog";
    document.body.appendChild(dlg);
    dlg.addEventListener("close", () => { proOrgSel = new Set(); });
    return dlg;
  }
  function openProOrganizer(tab) {
    const c = proOrgCounts();
    proOrgTab = tab || (c.outside ? "outside" : c.triage ? "triage" : "all");
    proOrgSel = new Set();
    proOrgQuery = "";
    proOrgEdits = [{ field: "", value: "" }];
    const dlg = proOrgEnsureDialog();
    renderProOrganizer();
    if (!dlg.open) dlg.showModal();
  }
  /* Carga por pessoa (pessoas × semanas) e conflitos de agenda */
  function proOrgLoadData(weeks = 12) {
    const cols = getMergedColumns();
    const today = new Date();
    const dow = (today.getDay() + 6) % 7;
    const mon = new Date(today.getFullYear(), today.getMonth(), today.getDate() - dow);
    const wk = [];
    for (let i = 0; i < weeks; i++) {
      const s = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i * 7);
      const e = new Date(s.getFullYear(), s.getMonth(), s.getDate() + 6);
      wk.push({ s: core.fmtISO(s), e: core.fmtISO(e) });
    }
    const people = new Map();
    const commitments = new Map();
    for (const x of proOrgCards()) {
      const a = x.a;
      if (!a.start || isCardDone(a, cols)) continue;
      const end = a.end && a.end >= a.start ? a.end : a.start;
      for (const p of getCardAssigneesList(a)) {
        const key = p.name.toLowerCase();
        if (!people.has(key)) people.set(key, { name: p.name, counts: new Array(weeks).fill(0), cards: new Array(weeks).fill(null).map(() => []) });
        const row = people.get(key);
        wk.forEach((w, i) => { if (a.start <= w.e && end >= w.s) { row.counts[i]++; row.cards[i].push(a.name || ""); } });
        if (p.travels || a.start === end) {
          if (!commitments.has(key)) commitments.set(key, []);
          commitments.get(key).push({ id: a.id, name: a.name || "", start: a.start, end, travel: Boolean(p.travels) });
        }
      }
    }
    const conflicts = [];
    for (const [key, list] of commitments) {
      list.sort((m, n) => m.start.localeCompare(n.start));
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length && list[j].start <= list[i].end; j++) {
          conflicts.push({ person: people.get(key).name, a: list[i], b: list[j], day: list[j].start });
        }
      }
    }
    conflicts.sort((m, n) => m.day.localeCompare(n.day));
    const rows = [...people.values()].sort((m, n) => n.counts.reduce((s, v) => s + v, 0) - m.counts.reduce((s, v) => s + v, 0));
    return { weeks: wk, rows, conflicts: conflicts.filter(c => c.b.start >= wk[0].s || c.a.end >= wk[0].s).slice(0, 60) };
  }
  function proOrgLoadHtml() {
    const d = proOrgLoadData();
    const fmt = iso => iso.slice(8, 10) + "/" + iso.slice(5, 7);
    const lvl = n => (n >= 4 ? 4 : n);
    const heat = d.rows.length ? `<div class="table-wrap pro-org-table-wrap"><table class="pro-org-table pro-load-table">
      <thead><tr><th>${core.esc(orgT("colAssignee", "Responsável"))}</th>${d.weeks.map(w => `<th title="${core.esc(fmt(w.s) + " – " + fmt(w.e))}">${core.esc(fmt(w.s))}</th>`).join("")}</tr></thead>
      <tbody>${d.rows.map(r => `<tr><td>${core.esc(r.name)}</td>${r.counts.map((n, i) => `<td class="pro-load-cell lv${lvl(n)}" title="${core.esc(r.cards[i].slice(0, 12).join("\n") || orgT("free", "Livre"))}">${n || ""}</td>`).join("")}</tr>`).join("")}</tbody>
    </table></div>
    <p class="muted small pro-load-legend"><span class="pro-load-cell lv1"></span> 1 <span class="pro-load-cell lv2"></span> 2 <span class="pro-load-cell lv3"></span> 3 <span class="pro-load-cell lv4"></span> ${core.esc(orgT("overload", "4 ou mais (sobrecarga)"))}</p>` : `<p class="muted">${core.esc(orgT("noLoad", "Nenhum cartão aberto com data e responsável."))}</p>`;
    const conf = d.conflicts.length ? `<ul class="pro-load-conflicts">${d.conflicts.map(c => `<li><strong>${core.esc(c.person)}</strong> · ${core.esc(fmt(c.day))}: <button type="button" class="link-btn" data-org-open="${core.esc(c.a.id)}">${core.esc(c.a.name)}</button> × <button type="button" class="link-btn" data-org-open="${core.esc(c.b.id)}">${core.esc(c.b.name)}</button></li>`).join("")}</ul>` : `<p class="muted small">${core.esc(orgT("noConflicts", "Nenhum conflito: ninguém está em duas viagens ou compromissos no mesmo dia."))}</p>`;
    return `<p class="muted small">${core.esc(orgT("loadLead", "Cartões abertos por pessoa em cada semana (próximas 12). Passe o mouse para ver quais."))}</p>${heat}
      <h4>${core.esc(orgT("conflicts", "Conflitos de agenda"))} (${d.conflicts.length})</h4>${conf}`;
  }

  /* v160: filtros completos e edição em massa de qualquer campo */
  const ORG_EMPTY_FILTERS = () => ({ list: "", type: "", assignee: "", priority: "", tag: "", status: "", project: "", from: "", to: "", content: "", updated: "", loc: "", amtMin: "", amtMax: "" });
  /* v199: agrupar, ordenar, visões salvas e desfazer */
  let proOrgGroupBy = "";
  let proOrgSort = { key: "date", dir: 1 };
  let proOrgUndo = null;
  let proOrgBusy = false;
  const ORG_VIEWS_KEY = "myplan.orgViews";
  const proOrgViews = () => { try { const v = JSON.parse(localStorage.getItem(ORG_VIEWS_KEY) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
  const proOrgSaveViews = list => { try { localStorage.setItem(ORG_VIEWS_KEY, JSON.stringify(list.slice(0, 40))); } catch {} };
  const ORG_PRIO_RANK = { "Crítica": 0, "Alta": 1, "Média": 2, "Baixa": 3 };
  /** Guarda o estado dos projetos antes de uma ação em massa (para "Desfazer"). */
  function proOrgSnapshot(trips, label) {
    proOrgUndo = { kind: "local", label, trips: [...new Map(trips.filter(Boolean).map(t => [t.id, t])).values()].map(t => ({ trip: t, data: core.clone(t.data) })) };
  }
  async function proOrgRunUndo() {
    const u = proOrgUndo;
    if (!u || proOrgBusy) return;
    proOrgUndo = null;
    if (u.kind === "merge") {
      proOrgBusy = true;
      try {
        for (const m of [...u.merges].reverse()) await window.FeriasApi.unmergeLinkedCards(m.tripId, m.principalId, m.mergeId);
        if (typeof refreshTripsAndLoad === "function") await refreshTripsAndLoad(u.merges[0]?.tripId);
        core.toast(orgT("undone", "Ação desfeita."));
      } catch (err) { core.toast(err.message || orgT("undoErr", "Não foi possível desfazer.")); }
      proOrgBusy = false;
    } else {
      u.trips.forEach(({ trip, data }, i) => {
        // restaura no MESMO objeto (o projeto ativo usa a mesma referência do estado do app)
        Object.keys(trip.data).forEach(k => { delete trip.data[k]; });
        Object.assign(trip.data, data);
        core.saveTripRecord(trip, i === u.trips.length - 1 ? orgT("undone", "Ação desfeita.") : "", i < u.trips.length - 1);
      });
      renderProBoard();
    }
    proOrgSel = new Set();
    if (proOrgEnsureDialog().open) renderProOrganizer();
  }
  let proOrgFilters = ORG_EMPTY_FILTERS();
  let proOrgFiltersOpen = false;
  let proOrgEdits = [{ field: "", value: "" }];
  const ORG_PRIORITIES = ["Crítica", "Alta", "Média", "Baixa"];
  const orgPrioLabel = p => (window.MyPlanI18n?.t ? window.MyPlanI18n.t(`org.p_${p}`, null, p) : p);
  const orgTodayIso = () => core.fmtISO(new Date());
  function proOrgStatusOf(x, cols) {
    const a = x.a;
    const params = x.trip?.data?.params || null;
    if (isCardDone(a, x.trip?.data?.columns || cols, params)) return "done";
    const end = a.end || a.start || "";
    if (end && end < orgTodayIso()) return "overdue";
    return "open";
  }
  function proOrgMatches(x, f, cols, q) {
    const a = x.a;
    if (q && ![a.name, a.type, a.assignee, a.location, a.notes, ...(a.tags || [])].join(" ").toLowerCase().includes(q)) return false;
    if (f.list === "__out__" ? !x.outside : f.list && (x.outside || a.columnId !== f.list && ((cols.find(c => c.id === f.list) || {}).title || "") !== ((x.trip.data.columns || []).find(c => c.id === a.columnId) || {}).title)) return false;
    if (f.type && String(a.type || "") !== f.type) return false;
    if (f.assignee === "__none__" ? getCardAssigneesList(a).length : f.assignee && !getCardAssigneesList(a).some(p => p.name.toLowerCase() === f.assignee.toLowerCase())) return false;
    if (f.priority === "__none__" ? a.priority : f.priority && a.priority !== f.priority) return false;
    if (f.tag && !(a.tags || []).some(t => String(t).toLowerCase() === f.tag.toLowerCase())) return false;
    if (f.project && x.trip.id !== f.project) return false;
    if (f.status === "nodate") { if (a.start) return false; }
    else if (f.status && proOrgStatusOf(x, cols) !== f.status && !(f.status === "open" && proOrgStatusOf(x, cols) === "overdue")) return false;
    const s = a.start || "", e = a.end || a.start || "";
    if (f.from && (!e || e < f.from)) return false;
    if (f.to && (!s || s > f.to)) return false;
    // v199: conteúdo, atualização, local e valor
    if (f.content) {
      const subs = Array.isArray(a.subtasks) ? a.subtasks : [];
      if (f.content === "chk" && !subs.length) return false;
      if (f.content === "nochk" && subs.length) return false;
      if (f.content === "att" && !(a.attachments || []).length) return false;
      if (f.content === "noatt" && (a.attachments || []).length) return false;
      if (f.content === "linked" && !(a.relatedCardIds || []).length) return false;
      if (f.content === "merged" && !subs.some(st => st && st.linkedCardId)) return false;
      if (f.content === "notype" && a.type) return false;
      if (f.content === "dup" && !x.dup) return false;
    }
    if (f.updated) {
      const ts = Date.parse(a.updatedAt || a.createdAt || "") || 0;
      const days = ts ? (Date.now() - ts) / 864e5 : Infinity;
      if (f.updated.startsWith("stale") ? days < Number(f.updated.slice(5)) : days > Number(f.updated)) return false;
    }
    if (f.loc && !String(a.location || "").toLowerCase().includes(String(f.loc).toLowerCase())) return false;
    const amt = Number(a.amount) || 0;
    if (f.amtMin !== "" && f.amtMin != null && amt < Number(f.amtMin)) return false;
    if (f.amtMax !== "" && f.amtMax != null && amt > Number(f.amtMax)) return false;
    return true;
  }
  function proOrgGroupKey(x, by, colName) {
    const a = x.a;
    switch (by) {
      case "type": return [a.type || "", a.type || orgT("noTypeGrp", "Sem tipo")];
      case "list": return x.outside ? ["__out__", orgT("outsideShort", "Fora do Quadro")] : [colName(x), colName(x) || "—"];
      case "assignee": { const n = getCardAssigneesList(a).map(p => p.name)[0] || ""; return [n.toLowerCase(), n || orgT("noAssignee", "Sem responsável")]; }
      case "priority": return [String(ORG_PRIO_RANK[a.priority] ?? 9), a.priority ? orgPrioLabel(a.priority) : orgT("noPriority", "Sem prioridade")];
      case "tag": { const t = (a.tags || [])[0] || ""; return [String(t).toLowerCase(), t || orgT("noTag", "Sem etiqueta")]; }
      case "project": return [x.trip.id, x.trip.name || x.trip.data?.title || ""];
      case "month": { const m = String(a.start || "").slice(0, 7); return [m || "9999", m ? `${m.slice(5, 7)}/${m.slice(0, 4)}` : orgT("stNoDate", "Sem data")]; }
      default: return ["", ""];
    }
  }
  function proOrgSortRows(rows, colName) {
    const k = proOrgSort.key, d = proOrgSort.dir;
    const val = x => {
      const a = x.a;
      if (k === "title") return orgNormName(a.name);
      if (k === "type") return String(a.type || "~").toLowerCase();
      if (k === "list") return x.outside ? "~" : String(colName(x)).toLowerCase();
      if (k === "assignee") return String(a.assignee || "~").toLowerCase();
      if (k === "priority") return String(ORG_PRIO_RANK[a.priority] ?? 9);
      return String(a.start || "9999");
    };
    return rows.sort((x, y) => val(x).localeCompare(val(y)) * d || String(x.a.start || "9999").localeCompare(String(y.a.start || "9999")));
  }
  function proOrgActiveFilterCount() { return Object.values(proOrgFilters).filter(Boolean).length; }
  function proOrgAllTags(list) {
    const m = new Map();
    for (const x of list) for (const t of (x.a.tags || [])) { const k = String(t).trim(); if (k && !m.has(k.toLowerCase())) m.set(k.toLowerCase(), k); }
    return [...m.values()].sort((p, q) => p.localeCompare(q));
  }
  const ORG_FIELDS = [
    ["col", "fCol", "Lista"], ["status", "fStatus", "Situação"], ["assignee", "fAssignee", "Responsável (trocar)"], ["addAssignee", "fAddAssignee", "Responsável (incluir)"],
    ["priority", "fPriority", "Prioridade"], ["type", "fType", "Tipo"], ["addTag", "fAddTag", "Adicionar etiqueta"], ["removeTag", "fRemoveTag", "Remover etiqueta"],
    ["start", "fStart", "Data de início"], ["end", "fEnd", "Data de fim"], ["shift", "fShift", "Adiantar ou adiar (dias)"], ["progress", "fProgress", "Progresso (%)"],
    ["location", "fLocation", "Local"], ["appendNote", "fAppendNote", "Acrescentar observação"],
    ["addChk", "fAddChk", "Adicionar item de checklist"], ["prefix", "fPrefix", "Prefixo no título"], ["replace", "fReplace", "Substituir no título"],
    ["archive", "fArchive", "Arquivar"]
  ];
  function proOrgValueControl(field, value, ctx) {
    const esc = core.esc;
    const opt = (v, l) => `<option value="${esc(v)}" ${String(value) === String(v) ? "selected" : ""}>${esc(l)}</option>`;
    const sel = inner => `<select data-org-ev>${inner}</select>`;
    switch (field) {
      case "col": return sel(`<option value="">—</option>${ctx.cols.map(c => opt(c.id, c.title)).join("")}${opt("__out__", orgT("outsideOpt", "Tirar do Quadro (só Cronograma)"))}`);
      case "status": return sel(`<option value="">—</option>${opt("done", orgT("stDone", "Concluído"))}${opt("open", orgT("stReopen", "Reabrir"))}`);
      case "assignee": return sel(`<option value="">—</option>${ctx.people.map(p => opt(p, p)).join("")}${opt("__none__", orgT("noAssignee", "Sem responsável"))}`);
      case "addAssignee": return sel(`<option value="">—</option>${ctx.people.map(p => opt(p, p)).join("")}`);
      case "priority": return sel(`<option value="">—</option>${ORG_PRIORITIES.map(p => opt(p, orgPrioLabel(p))).join("")}`);
      case "type": return sel(`<option value="">—</option>${ctx.types.map(t => opt(t, t)).join("")}`);
      case "removeTag": return sel(`<option value="">—</option>${ctx.tags.map(t => opt(t, t)).join("")}`);
      case "addTag": return `<input type="text" data-org-ev maxlength="32" list="proOrgTagList" value="${esc(value)}" placeholder="${esc(orgT("addTag", "+ etiqueta"))}">`;
      case "start": case "end": return `<input type="date" data-org-ev value="${esc(value)}">`;
      case "shift": return `<input type="number" data-org-ev step="1" min="-3650" max="3650" value="${esc(value)}" placeholder="${esc(orgT("shiftPh", "ex.: 7 ou -3"))}">`;
      case "progress": return `<input type="number" data-org-ev step="5" min="0" max="100" value="${esc(value)}" placeholder="0–100">`;
      case "location": return `<input type="text" data-org-ev maxlength="160" value="${esc(value)}">`;
      case "appendNote": return `<input type="text" data-org-ev maxlength="400" value="${esc(value)}">`;
      case "addChk": return `<input type="text" data-org-ev maxlength="200" value="${esc(value)}" placeholder="${esc(orgT("addChkPh", "Texto do item"))}">`;
      case "prefix": return `<input type="text" data-org-ev maxlength="60" value="${esc(value)}" placeholder="${esc(orgT("prefixPh", "ex.: [Cliente X] "))}">`;
      case "replace": { let pr = ["", ""]; try { pr = JSON.parse(value || "[\"\",\"\"]"); } catch {} return `<span class="pro-org-replace"><input type="text" data-org-ev-a maxlength="80" value="${esc(pr[0] || "")}" placeholder="${esc(orgT("replaceFrom", "Trocar"))}"><input type="text" data-org-ev-b maxlength="80" value="${esc(pr[1] || "")}" placeholder="${esc(orgT("replaceTo", "por"))}"></span>`; }
      case "archive": return `<span class="muted small">${esc(orgT("archiveHint", "Os cartões saem do Quadro e do Cronograma (podem ser restaurados)."))}</span>`;
      default: return `<span class="muted small">${esc(orgT("pickField", "Escolha o campo"))}</span>`;
    }
  }

  function renderProOrganizer() {
    const dlg = proOrgEnsureDialog();
    if (proOrgTab === "load") return renderProOrganizerLoad(dlg);
    const esc = core.esc;
    const all = proOrgCards();
    const c = { outside: all.filter(x => x.outside).length, triage: all.filter(x => x.triage).length, all: all.length };
    const q = proOrgQuery.trim().toLowerCase();
    const cols = getMergedColumns();
    const colName = x => ((x.trip.data.columns || []).find(cc => cc.id === x.a.columnId) || cols.find(cc => cc.id === x.a.columnId) || {}).title || "";
    const rows = proOrgSortRows(all.filter(x => (proOrgTab === "outside" ? x.outside : proOrgTab === "triage" ? x.triage : true))
      .filter(x => proOrgMatches(x, proOrgFilters, cols, q)), colName);
    const types = Object.keys(getAllProTypes() || {});
    const people = getAllProAssignees();
    const tags = proOrgAllTags(all);
    const trips = core.getSelectedTrips().filter(t => t && t.role !== "viewer");
    const selTags = proOrgAllTags(all.filter(x => proOrgSel.has(x.a.id)));
    const ctx = { cols, people, types, tags: selTags.length ? selTags : tags };
    const opt = (v, l, cur) => `<option value="${esc(v)}" ${String(cur) === String(v) ? "selected" : ""}>${esc(l)}</option>`;
    const allSel = rows.length && rows.every(x => proOrgSel.has(x.a.id));
    const fmt = iso => (iso ? iso.split("-").reverse().join("/") : "—");
    const f = proOrgFilters;
    const nF = proOrgActiveFilterCount();
    const stLabel = { open: orgT("stOpen", "Em aberto"), overdue: orgT("stOverdue", "Atrasado"), done: orgT("stDone", "Concluído") };
    const svg = d => `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
    const closeX = svg('<path d="M18 6 6 18M6 6l12 12"/>');
    const filterIco = svg('<path d="M3 5h18l-7 8v6l-4-2v-4z"/>');
    const undoIco = svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>');
    const linkIco = svg('<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>');
    const usedFields = new Set(proOrgEdits.map(e => e.field).filter(Boolean));
    const views = proOrgViews();
    const selRows = all.filter(x => proOrgSel.has(x.a.id));
    const selTrips = new Set(selRows.map(x => x.trip.id));
    // Agrupamento: grupos na ordem das linhas já ordenadas
    const groups = [];
    if (proOrgGroupBy) {
      const m = new Map();
      rows.forEach(x => {
        const [k, label] = proOrgGroupKey(x, proOrgGroupBy, colName);
        if (!m.has(k)) { m.set(k, { key: k, label, rows: [] }); groups.push(m.get(k)); }
        m.get(k).rows.push(x);
      });
      if (["priority", "month"].includes(proOrgGroupBy)) groups.sort((g1, g2) => g1.key.localeCompare(g2.key));
    }
    const sortTh = (key, label) => `<th><button type="button" class="pro-org-sort ${proOrgSort.key === key ? "on" : ""}" data-org-sort="${key}">${esc(label)}${proOrgSort.key === key ? (proOrgSort.dir > 0 ? " ▲" : " ▼") : ""}</button></th>`;
    const rowHtml = x => {
      const st = proOrgStatusOf(x, cols);
      const merged = (x.a.subtasks || []).filter(s => s && s.linkedCardId).length;
      return `<tr class="${proOrgSel.has(x.a.id) ? "is-sel" : ""}">
          <td><input type="checkbox" data-org-id="${esc(x.a.id)}" ${proOrgSel.has(x.a.id) ? "checked" : ""} aria-label="${esc(x.a.name || "")}"></td>
          <td data-l="${esc(orgT("colTitle", "Cartão"))}"><button type="button" class="link-btn" data-org-open="${esc(x.a.id)}">${esc(x.a.name || "—")}</button>${x.triage ? ` <span class="pill">${esc(orgT("tabTriage", "Triagem"))}</span>` : ""}${st !== "open" ? ` <span class="pill ${st === "overdue" ? "warn" : ""}">${esc(stLabel[st])}</span>` : ""}${x.dup ? ` <span class="pill">${esc(orgT("dupPill", "Duplicado?"))}</span>` : ""}${merged ? ` <span class="pill pro-org-merged" title="${esc(orgT("mergedHint", "Itens vinculados a cartões unidos"))}">${linkIco} ${merged}</span>` : ""}${(x.a.tags || []).length ? `<div class="pro-org-tags">${(x.a.tags || []).slice(0, 4).map(t => `<span>${esc(t)}</span>`).join("")}</div>` : ""}${trips.length > 1 ? `<div class="muted small">${esc(x.trip.name || "")}</div>` : ""}</td>
          <td data-l="${esc(orgT("colType", "Tipo"))}">${esc(x.a.type || "")}</td>
          <td data-l="${esc(orgT("colList", "Lista"))}">${x.outside ? `<span class="muted">${esc(orgT("outsideShort", "Fora do Quadro"))}</span>` : esc(colName(x))}</td>
          <td data-l="${esc(orgT("colAssignee", "Responsável"))}">${esc(x.a.assignee || "—")}</td>
          <td data-l="${esc(orgT("fPriority", "Prioridade"))}">${esc(x.a.priority ? orgPrioLabel(x.a.priority) : "—")}</td>
          <td data-l="${esc(orgT("colDate", "Data"))}">${esc(fmt(x.a.start))}${x.a.end && x.a.end !== x.a.start ? " – " + esc(fmt(x.a.end)) : ""}</td></tr>`;
    };
    const body = !rows.length
      ? `<tr><td colspan="7" class="muted">${esc(orgT("empty", "Nenhum cartão aqui."))}</td></tr>`
      : (proOrgGroupBy
        ? groups.map((g, gi) => {
          const gAll = g.rows.every(x => proOrgSel.has(x.a.id));
          return `<tr class="pro-org-group"><td><input type="checkbox" data-org-grp="${gi}" ${gAll ? "checked" : ""} aria-label="${esc(orgT("selGroup", "Selecionar o grupo"))}"></td><td colspan="6"><b>${esc(g.label)}</b> <span class="muted small">(${g.rows.length})</span></td></tr>${g.rows.map(rowHtml).join("")}`;
        }).join("")
        : rows.map(rowHtml).join(""));
    const moreOpts = [
      ["merge", orgT("aMerge", "Unir Cartões criando Check list...")],
      ...(proOrgGroupBy ? [["mergeGroups", orgT("aMergeGroups", "Unir cada grupo em checklist...")]] : []),
      ["split", orgT("aSplit", "Dividir checklist em cartões")],
      ["relate", orgT("aRelate", "Vincular os selecionados entre si")],
      ["dup", orgT("aDup", "Duplicar")],
      ...(trips.length > 1 ? [["move", orgT("aMove", "Mover para outro projeto...")]] : []),
      ["csv", orgT("aCsv", "Exportar CSV")],
      ["trash", orgT("aTrash", "Enviar para a Lixeira")]
    ];
    dlg.innerHTML = `
      <div class="modal-head"><h2>${esc(orgT("title", "Organizar cartões"))}</h2>
        <button type="button" class="btn ghost small" data-org="close" aria-label="${esc(orgT("close", "Fechar"))}">${closeX}</button></div>
      <p class="muted small">${esc(orgT("lead", "Coloque no Quadro os cartões que só aparecem no Cronograma, faça a triagem dos cartões novos e altere vários cartões de uma vez."))}</p>
      <div class="seg pro-org-tabs" role="tablist">
        <button type="button" data-org-tab="outside" class="${proOrgTab === "outside" ? "active" : ""}">${esc(orgT("tabOutside", "Fora do Quadro"))} (${c.outside})</button>
        <button type="button" data-org-tab="triage" class="${proOrgTab === "triage" ? "active" : ""}">${esc(orgT("tabTriage", "Triagem"))} (${c.triage})</button>
        <button type="button" data-org-tab="all" class="${proOrgTab === "all" ? "active" : ""}">${esc(orgT("tabAll", "Todos"))} (${c.all})</button>
        <button type="button" data-org-tab="load">${esc(orgT("tabLoad", "Carga da equipe"))}</button>
      </div>
      <div class="pro-org-searchrow">
        <input type="search" class="pro-org-search" data-org="q" value="${esc(proOrgQuery)}" placeholder="${esc(orgT("search", "Buscar por título, tipo, responsável ou etiqueta..."))}">
        <button type="button" class="btn ghost small pro-org-ftoggle ${nF ? "has" : ""}" data-org="ftoggle" aria-expanded="${proOrgFiltersOpen}">${filterIco} ${esc(orgT("filters", "Filtros"))}${nF ? ` <b>${nF}</b>` : ""}</button>
        <label class="pro-org-inline">${esc(orgT("groupBy", "Agrupar"))}<select data-org="group">
          ${opt("", orgT("gNone", "Sem agrupar"), proOrgGroupBy)}${opt("type", orgT("colType", "Tipo"), proOrgGroupBy)}${opt("list", orgT("colList", "Lista"), proOrgGroupBy)}${opt("assignee", orgT("colAssignee", "Responsável"), proOrgGroupBy)}${opt("priority", orgT("fPriority", "Prioridade"), proOrgGroupBy)}${opt("tag", orgT("fTag", "Etiqueta"), proOrgGroupBy)}${opt("month", orgT("gMonth", "Mês"), proOrgGroupBy)}${trips.length > 1 ? opt("project", orgT("fProject", "Projeto"), proOrgGroupBy) : ""}
        </select></label>
        <label class="pro-org-inline">${esc(orgT("views", "Visões"))}<select data-org="view"><option value="">${esc(orgT("viewPick", "Visões salvas..."))}</option>${views.map((v, i) => `<option value="${i}">${esc(v.name)}</option>`).join("")}</select></label>
        <button type="button" class="btn ghost small" data-org="saveView">${esc(orgT("saveView", "Salvar visão"))}</button>
        ${views.length ? `<button type="button" class="btn ghost small" data-org="delView">${esc(orgT("delView", "Excluir visão"))}</button>` : ""}
      </div>
      <div class="pro-org-filters" ${proOrgFiltersOpen ? "" : "hidden"}>
        <label>${esc(orgT("colList", "Lista"))}<select data-org-flt="list"><option value="">${esc(orgT("any", "Todas"))}</option>${cols.map(cc => opt(cc.id, cc.title, f.list)).join("")}${opt("__out__", orgT("outsideShort", "Fora do Quadro"), f.list)}</select></label>
        <label>${esc(orgT("fStatus", "Situação"))}<select data-org-flt="status"><option value="">${esc(orgT("any", "Todas"))}</option>${opt("open", stLabel.open, f.status)}${opt("overdue", stLabel.overdue, f.status)}${opt("done", stLabel.done, f.status)}${opt("nodate", orgT("stNoDate", "Sem data"), f.status)}</select></label>
        <label>${esc(orgT("colAssignee", "Responsável"))}<select data-org-flt="assignee"><option value="">${esc(orgT("any", "Todas"))}</option>${people.map(p => opt(p, p, f.assignee)).join("")}${opt("__none__", orgT("noAssignee", "Sem responsável"), f.assignee)}</select></label>
        <label>${esc(orgT("fPriority", "Prioridade"))}<select data-org-flt="priority"><option value="">${esc(orgT("any", "Todas"))}</option>${ORG_PRIORITIES.map(p => opt(p, orgPrioLabel(p), f.priority)).join("")}${opt("__none__", orgT("noPriority", "Sem prioridade"), f.priority)}</select></label>
        <label>${esc(orgT("colType", "Tipo"))}<select data-org-flt="type"><option value="">${esc(orgT("any", "Todas"))}</option>${types.map(t => opt(t, t, f.type)).join("")}</select></label>
        <label>${esc(orgT("fTag", "Etiqueta"))}<select data-org-flt="tag"><option value="">${esc(orgT("any", "Todas"))}</option>${tags.map(t => opt(t, t, f.tag)).join("")}</select></label>
        ${trips.length > 1 ? `<label>${esc(orgT("fProject", "Projeto"))}<select data-org-flt="project"><option value="">${esc(orgT("any", "Todas"))}</option>${trips.map(t => opt(t.id, t.name || t.data?.title || t.id, f.project)).join("")}</select></label>` : ""}
        <label>${esc(orgT("fContent", "Conteúdo"))}<select data-org-flt="content"><option value="">${esc(orgT("any", "Todas"))}</option>${opt("chk", orgT("cChk", "Com checklist"), f.content)}${opt("nochk", orgT("cNoChk", "Sem checklist"), f.content)}${opt("att", orgT("cAtt", "Com anexo"), f.content)}${opt("noatt", orgT("cNoAtt", "Sem anexo"), f.content)}${opt("linked", orgT("cLinked", "Com cartões vinculados"), f.content)}${opt("merged", orgT("cMerged", "Com cartões unidos em checklist"), f.content)}${opt("notype", orgT("cNoType", "Sem tipo"), f.content)}${opt("dup", orgT("cDup", "Prováveis duplicados"), f.content)}</select></label>
        <label>${esc(orgT("fUpdated", "Atualização"))}<select data-org-flt="updated"><option value="">${esc(orgT("any", "Todas"))}</option>${opt("7", orgT("u7", "Nos últimos 7 dias"), f.updated)}${opt("30", orgT("u30", "Nos últimos 30 dias"), f.updated)}${opt("stale30", orgT("uStale30", "Parados há 30+ dias"), f.updated)}${opt("stale90", orgT("uStale90", "Parados há 90+ dias"), f.updated)}</select></label>
        <label>${esc(orgT("fLocation", "Local"))}<input type="text" data-org-flt="loc" value="${esc(f.loc)}" maxlength="80"></label>
        <label>${esc(orgT("fAmtMin", "Valor mín."))}<input type="number" data-org-flt="amtMin" value="${esc(f.amtMin)}" step="any"></label>
        <label>${esc(orgT("fAmtMax", "Valor máx."))}<input type="number" data-org-flt="amtMax" value="${esc(f.amtMax)}" step="any"></label>
        <label>${esc(orgT("fFrom", "De"))}<input type="date" data-org-flt="from" value="${esc(f.from)}"></label>
        <label>${esc(orgT("fTo", "Até"))}<input type="date" data-org-flt="to" value="${esc(f.to)}"></label>
        <button type="button" class="btn ghost small" data-org="fclear" ${nF ? "" : "disabled"}>${esc(orgT("clearFilters", "Limpar filtros"))}</button>
      </div>
      <div class="pro-org-bulk">
        <label class="pro-org-chk"><input type="checkbox" data-org="all" ${allSel ? "checked" : ""}> <span>${esc(orgT("selected", "{n} selecionado(s)", { n: proOrgSel.size }))} · ${esc(orgT("shown", "{n} na lista", { n: rows.length }))}</span></label>
        <div class="pro-org-edits">
          ${proOrgEdits.map((e, i) => `<div class="pro-org-edit" data-org-edit="${i}">
            <select data-org-ef>${`<option value="">${esc(orgT("changeField", "Alterar o campo..."))}</option>`}${ORG_FIELDS.filter(([k]) => k === e.field || !usedFields.has(k)).map(([k, key, fb]) => opt(k, orgT(key, fb), e.field)).join("")}</select>
            ${proOrgValueControl(e.field, e.value, ctx)}
            ${proOrgEdits.length > 1 ? `<button type="button" class="btn ghost small" data-org-edel="${i}" aria-label="${esc(orgT("removeChange", "Remover alteração"))}">${closeX}</button>` : ""}
          </div>`).join("")}
          <datalist id="proOrgTagList">${tags.map(t => `<option value="${esc(t)}"></option>`).join("")}</datalist>
        </div>
        <div class="pro-org-actions">
          <button type="button" class="btn ghost small" data-org="addEdit" ${proOrgEdits.length >= ORG_FIELDS.length ? "disabled" : ""}>${esc(orgT("addChange", "+ outro campo"))}</button>
          <button type="button" class="btn primary small" data-org="apply" ${proOrgSel.size ? "" : "disabled"}>${esc(orgT("apply", "Aplicar aos selecionados"))}</button>
          ${proOrgTab === "triage" ? `<button type="button" class="btn ghost small" data-org="triageDone" ${proOrgSel.size ? "" : "disabled"}>${esc(orgT("triageDone", "Concluir triagem"))}</button>` : ""}
          <select class="pro-org-more" data-org="more" ${proOrgSel.size || proOrgGroupBy ? "" : "disabled"} aria-label="${esc(orgT("moreActions", "Mais ações"))}">
            <option value="">${esc(orgT("moreActions", "Mais ações"))}</option>${moreOpts.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join("")}
          </select>
          ${proOrgUndo ? `<button type="button" class="btn ghost small pro-org-undo" data-org="undo" title="${esc(proOrgUndo.label || "")}">${undoIco} ${esc(orgT("undo", "Desfazer"))}</button>` : ""}
        </div>
        ${selTrips.size > 1 ? `<p class="muted small pro-org-note">${esc(orgT("multiTripNote", "A seleção tem cartões de projetos diferentes: para unir em checklist, selecione cartões de um mesmo projeto."))}</p>` : ""}
      </div>
      <div class="table-wrap pro-org-table-wrap"><table class="pro-org-table">
        <thead><tr><th></th>${sortTh("title", orgT("colTitle", "Cartão"))}${sortTh("type", orgT("colType", "Tipo"))}${sortTh("list", orgT("colList", "Lista"))}${sortTh("assignee", orgT("colAssignee", "Responsável"))}${sortTh("priority", orgT("fPriority", "Prioridade"))}${sortTh("date", orgT("colDate", "Data"))}</tr></thead>
        <tbody>${body}</tbody>
      </table></div>`;
    dlg.querySelector('[data-org="close"]').onclick = () => dlg.close();
    dlg.querySelectorAll("[data-org-tab]").forEach(b => { b.onclick = () => { proOrgTab = b.dataset.orgTab; proOrgSel = new Set(); renderProOrganizer(); }; });
    const qi = dlg.querySelector('[data-org="q"]');
    // Pesquisa: redesenha só depois de uma pausa na digitação (não a cada tecla), mantendo foco e cursor
    qi.oninput = () => {
      proOrgQuery = qi.value;
      clearTimeout(proOrgSearchTimer);
      proOrgSearchTimer = setTimeout(() => {
        renderProOrganizer();
        const n = proOrgEnsureDialog().querySelector('[data-org="q"]');
        if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
      }, 160);
    };
    dlg.querySelector('[data-org="ftoggle"]').onclick = () => { proOrgFiltersOpen = !proOrgFiltersOpen; renderProOrganizer(); };
    dlg.querySelectorAll("[data-org-flt]").forEach(el => { el.onchange = () => { proOrgFilters[el.dataset.orgFlt] = el.value; renderProOrganizer(); }; });
    dlg.querySelector('[data-org="fclear"]').onclick = () => { proOrgFilters = ORG_EMPTY_FILTERS(); renderProOrganizer(); };
    dlg.querySelector('[data-org="group"]').onchange = e => { proOrgGroupBy = e.target.value; renderProOrganizer(); };
    dlg.querySelectorAll("[data-org-sort]").forEach(b => { b.onclick = () => { const k = b.dataset.orgSort; proOrgSort = { key: k, dir: proOrgSort.key === k ? -proOrgSort.dir : 1 }; renderProOrganizer(); }; });
    dlg.querySelector('[data-org="view"]').onchange = e => {
      const v = proOrgViews()[Number(e.target.value)];
      if (!v) return;
      proOrgFilters = { ...ORG_EMPTY_FILTERS(), ...(v.filters || {}) };
      proOrgQuery = v.query || "";
      proOrgGroupBy = v.groupBy || "";
      proOrgSort = v.sort && v.sort.key ? v.sort : { key: "date", dir: 1 };
      if (v.tab && v.tab !== "load") proOrgTab = v.tab;
      proOrgSel = new Set();
      renderProOrganizer();
    };
    dlg.querySelector('[data-org="saveView"]').onclick = () => {
      const name = String(window.prompt(orgT("viewName", "Nome da visão:"), "") || "").trim().slice(0, 60);
      if (!name) return;
      const list = proOrgViews().filter(v => v.name !== name);
      list.push({ name, filters: { ...proOrgFilters }, query: proOrgQuery, groupBy: proOrgGroupBy, sort: { ...proOrgSort }, tab: proOrgTab });
      proOrgSaveViews(list);
      core.toast(orgT("viewSaved", "Visão salva."));
      renderProOrganizer();
    };
    const dv = dlg.querySelector('[data-org="delView"]');
    if (dv) dv.onclick = async () => {
      const list = proOrgViews();
      const pick = await proChooseDialog({ title: orgT("delView", "Excluir visão"), text: orgT("delViewText", "Qual visão excluir?"), options: list.map((v, i) => ({ value: String(i), label: v.name })) });
      if (pick === "") return;
      list.splice(Number(pick), 1);
      proOrgSaveViews(list);
      renderProOrganizer();
    };
    dlg.querySelector('[data-org="all"]').onchange = e => { rows.forEach(x => (e.target.checked ? proOrgSel.add(x.a.id) : proOrgSel.delete(x.a.id))); renderProOrganizer(); };
    dlg.querySelectorAll("[data-org-grp]").forEach(cb => { cb.onchange = () => { const g = groups[Number(cb.dataset.orgGrp)]; (g?.rows || []).forEach(x => (cb.checked ? proOrgSel.add(x.a.id) : proOrgSel.delete(x.a.id))); renderProOrganizer(); }; });
    dlg.querySelectorAll("[data-org-id]").forEach(cb => { cb.onchange = () => { cb.checked ? proOrgSel.add(cb.dataset.orgId) : proOrgSel.delete(cb.dataset.orgId); renderProOrganizer(); }; });
    dlg.querySelectorAll("[data-org-open]").forEach(b => { b.onclick = () => { dlg.close(); openProCardModal(b.dataset.orgOpen); }; });
    dlg.querySelectorAll("[data-org-edit]").forEach(row => {
      const i = Number(row.dataset.orgEdit);
      row.querySelector("[data-org-ef]").onchange = e => { proOrgEdits[i] = { field: e.target.value, value: "" }; renderProOrganizer(); };
      const ev = row.querySelector("[data-org-ev]");
      if (ev) ev.oninput = ev.onchange = () => { proOrgEdits[i].value = ev.value; };
      const ea = row.querySelector("[data-org-ev-a]"), eb = row.querySelector("[data-org-ev-b]");
      if (ea && eb) ea.oninput = eb.oninput = () => { proOrgEdits[i].value = JSON.stringify([ea.value, eb.value]); };
    });
    dlg.querySelectorAll("[data-org-edel]").forEach(b => { b.onclick = () => { proOrgEdits.splice(Number(b.dataset.orgEdel), 1); renderProOrganizer(); }; });
    dlg.querySelector('[data-org="addEdit"]').onclick = () => { proOrgEdits.push({ field: "", value: "" }); renderProOrganizer(); };
    dlg.querySelector('[data-org="apply"]').onclick = () => {
      const ch = {};
      for (const e of proOrgEdits) {
        if (!e.field) continue;
        if (e.field === "archive") { ch.archive = true; continue; }
        if (e.field === "replace") { let pr = ["", ""]; try { pr = JSON.parse(e.value || "[]"); } catch {} if (String(pr[0] || "").length) ch.replace = [String(pr[0]), String(pr[1] || "")]; continue; }
        if (String(e.value).trim() !== "") ch[e.field] = e.field === "prefix" ? String(e.value) : String(e.value).trim();
      }
      proOrgApply(ch);
    };
    const td = dlg.querySelector('[data-org="triageDone"]');
    if (td) td.onclick = () => proOrgApply({ triageDone: true });
    dlg.querySelector('[data-org="more"]').onchange = e => { const v = e.target.value; e.target.value = ""; if (v) proOrgMore(v, { rows, groups, colName }); };
    const ub = dlg.querySelector('[data-org="undo"]');
    if (ub) ub.onclick = () => proOrgRunUndo();
  }
  function renderProOrganizerLoad(dlg) {
    const c = proOrgCounts();
    const closeX = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
    dlg.innerHTML = `
      <div class="modal-head"><h2>${core.esc(orgT("title", "Organizar cartões"))}</h2>
        <button type="button" class="btn ghost small" data-org="close" aria-label="${core.esc(orgT("close", "Fechar"))}">${closeX}</button></div>
      <div class="seg pro-org-tabs" role="tablist">
        <button type="button" data-org-tab="outside">${core.esc(orgT("tabOutside", "Fora do Quadro"))} (${c.outside})</button>
        <button type="button" data-org-tab="triage">${core.esc(orgT("tabTriage", "Triagem"))} (${c.triage})</button>
        <button type="button" data-org-tab="all">${core.esc(orgT("tabAll", "Todos"))} (${c.all})</button>
        <button type="button" data-org-tab="load" class="active">${core.esc(orgT("tabLoad", "Carga da equipe"))}</button>
      </div>
      <div class="pro-load-body">${proOrgLoadHtml()}</div>`;
    dlg.querySelector('[data-org="close"]').onclick = () => dlg.close();
    dlg.querySelectorAll("[data-org-tab]").forEach(b => { b.onclick = () => { proOrgTab = b.dataset.orgTab; proOrgSel = new Set(); renderProOrganizer(); }; });
    dlg.querySelectorAll("[data-org-open]").forEach(b => { b.onclick = () => { dlg.close(); openProCardModal(b.dataset.orgOpen); }; });
  }
  function proOrgApply(ch) {
    if (!proOrgSel.size) return;
    if (!Object.keys(ch).length) { core.toast(orgT("nothing", "Escolha o que alterar.")); return; }
    if (ch.archive && !window.confirm(orgT("archiveConfirm", "Arquivar {n} cartão(ões)?", { n: proOrgSel.size }))) return;
    proOrgSnapshot(proOrgCards().filter(x => proOrgSel.has(x.a.id)).map(x => x.trip), orgT("undoEdit", "Desfazer a alteração em massa"));
    const touched = new Map();
    const cols = getMergedColumns();
    const shiftIso = (iso, d) => { if (!iso) return iso; const [y, m, dd] = iso.split("-").map(Number); return core.fmtISO(new Date(y, m - 1, dd + d)); };
    let n = 0;
    for (const x of proOrgCards()) {
      if (!proOrgSel.has(x.a.id)) continue;
      const a = x.a;
      const tcols = x.trip.data.columns || [];
      const params = x.trip.data.params || {};
      const doneCol = params.doneColumnId ? tcols.find(cc => cc.id === params.doneColumnId) : null;
      const topOrder = colId => { const o = (x.trip.data.activities || []).filter(z => z.columnId === colId && z.id !== a.id).map(z => Number(z.order)).filter(Number.isFinite); return o.length ? Math.min(...o) - 1 : 0; };
      if (ch.col === "__out__") a.columnId = "";
      else if (ch.col) {
        const target = tcols.find(cc => cc.id === ch.col) || tcols.find(cc => cc.title === (cols.find(c2 => c2.id === ch.col) || {}).title);
        if (target) { a.prevColumnId = a.columnId || ""; a.columnId = target.id; a.order = topOrder(target.id); }
      }
      if (ch.status === "done" && !isCardDone(a, tcols, params)) {
        if (!doneCol || a.columnId !== doneCol.id) a.prevColumnId = a.columnId;
        a.prevProgress = Number(a.progress) < 100 ? (Number(a.progress) || 0) : 0;
        a.completed = true; a.progress = 100;
        if (doneCol) { a.columnId = doneCol.id; a.order = topOrder(doneCol.id); }
      } else if (ch.status === "open" && isCardDone(a, tcols, params)) {
        a.completed = false;
        a.progress = (a.prevProgress != null && a.prevProgress < 100) ? a.prevProgress : 0;
        if (doneCol && a.columnId === doneCol.id && a.prevColumnId && tcols.some(cc => cc.id === a.prevColumnId)) a.columnId = a.prevColumnId;
      }
      /* v219 (A-21): a lista de responsáveis (assigneesList) é a fonte da verdade —
         o espelho assignee acompanha o primeiro nome. */
      const setAsg = names => {
        if (window.MyPlanUtils?.setCardAssignees) window.MyPlanUtils.setCardAssignees(a, names);
        else { a.assigneesList = names.map(n => ({ name: n, travels: false })); a.assignee = names[0] || ""; }
      };
      if (ch.assignee === "__none__") setAsg([]);
      else if (ch.assignee) setAsg([ch.assignee]);
      if (ch.addAssignee) {
        const cur = getCardAssigneesList(a);
        if (!cur.some(p => p.name.toLowerCase() === ch.addAssignee.toLowerCase())) setAsg([...cur, { name: ch.addAssignee }]);
      }
      if (ch.priority) a.priority = ch.priority;
      if (ch.type) a.type = ch.type;
      if (ch.addTag || ch.tag) { const tg = ch.addTag || ch.tag; a.tags = Array.isArray(a.tags) ? a.tags : []; if (!a.tags.some(t => String(t).toLowerCase() === tg.toLowerCase())) a.tags.push(tg); }
      if (ch.removeTag) a.tags = (a.tags || []).filter(t => String(t).toLowerCase() !== ch.removeTag.toLowerCase());
      if (ch.start) { a.start = ch.start; if (!a.end || a.end < a.start) a.end = a.start; }
      if (ch.end) { a.end = ch.end; if (!a.start || a.start > a.end) a.start = a.end; }
      const sd = parseInt(ch.shift, 10);
      if (sd) { a.start = shiftIso(a.start, sd); a.end = shiftIso(a.end, sd); }
      if (ch.progress !== undefined && ch.progress !== "") { const p = Math.max(0, Math.min(100, Number(ch.progress) || 0)); a.progress = p; if (p >= 100) a.completed = true; else if (a.completed) a.completed = false; }
      if (ch.location) a.location = ch.location;
      if (ch.appendNote) { const stamp = new Date().toLocaleDateString(); a.notes = [String(a.notes || "").trim(), `${stamp}: ${ch.appendNote}`].filter(Boolean).join("\n"); }
      if (ch.addChk) { a.subtasks = Array.isArray(a.subtasks) ? a.subtasks : []; a.subtasks.push({ id: core.uid(), text: ch.addChk.slice(0, 200), done: false }); } // v212: prioridade herdada do cartão
      if (ch.prefix && !String(a.name || "").startsWith(ch.prefix)) a.name = `${ch.prefix}${a.name || ""}`.slice(0, 300);
      if (ch.replace && ch.replace[0]) a.name = String(a.name || "").split(ch.replace[0]).join(ch.replace[1]).trim() || a.name;
      if (ch.archive) { a.archived = true; a.archivedAt = new Date().toISOString(); }
      if (ch.triageDone) {
        a.tags = (a.tags || []).filter(t => !ORG_TRIAGE_RE.test(String(t)));
        (a.subtasks || []).forEach(st => { if (/triagem|triage/i.test(String(st.text || st.title || ""))) st.done = true; });
      }
      a.updatedAt = new Date().toISOString();
      touched.set(x.trip.id, x.trip);
      n++;
    }
    const list = [...touched.values()];
    list.forEach((tr, i) => core.saveTripRecord(tr, orgT("done", "{n} cartão(ões) atualizado(s).", { n }), i < list.length - 1));
    proOrgSel = new Set();
    proOrgEdits = [{ field: "", value: "" }];
    renderProOrganizer();
    renderProBoard();
  }

  /* ---------- v199: mais ações do Organizar ---------- */
  function proOrgSelected() { return proOrgCards().filter(x => proOrgSel.has(x.a.id)); }
  /** Sugere o principal: o cartão com mais conteúdo; empate → o mais antigo. */
  function proOrgSuggestPrincipal(list) {
    const score = a => (a.subtasks || []).length * 3 + (a.attachments || []).length * 2 + (a.minutes || []).length * 2 + Math.min(10, String(a.notes || "").length / 80);
    return list.slice().sort((x, y) => score(y.a) - score(x.a) || String(x.a.start || "9999").localeCompare(String(y.a.start || "9999")))[0];
  }
  async function proOrgFlushSaves() {
    // dá tempo para o salvamento automático (450 ms) chegar ao servidor antes da união
    await new Promise(r => setTimeout(r, 800));
  }
  async function proOrgMore(action, ctx) {
    if (proOrgBusy) return;
    const sel = proOrgSelected();
    const need = n => { if (sel.length < n) { core.toast(orgT("needSel", "Selecione pelo menos {n} cartão(ões).", { n })); return false; } return true; };
    if (action === "merge") { if (need(2)) proOrgMergeDialog(sel); return; }
    if (action === "mergeGroups") return proOrgMergeGroups(ctx.groups);
    if (action === "csv") return proOrgCsv(sel.length ? sel : ctx.rows, ctx.colName);
    if (!need(1)) return;
    if (action === "split") return proOrgSplit(sel);
    if (action === "relate") {
      if (!need(2)) return;
      proOrgSnapshot(sel.map(x => x.trip), orgT("aRelate", "Vincular os selecionados entre si"));
      const byTrip = new Map();
      sel.forEach(x => { if (!byTrip.has(x.trip.id)) byTrip.set(x.trip.id, []); byTrip.get(x.trip.id).push(x); });
      let n = 0;
      byTrip.forEach(list => list.forEach(x => {
        const ids = new Set((x.a.relatedCardIds || []).map(String));
        list.forEach(y => { if (y !== x) ids.add(String(y.a.id)); });
        x.a.relatedCardIds = [...ids];
        n++;
      }));
      [...new Map(sel.map(x => [x.trip.id, x.trip])).values()].forEach((tr, i, arr) => core.saveTripRecord(tr, i === arr.length - 1 ? orgT("relDone", "{n} cartão(ões) vinculados entre si.", { n }) : "", i < arr.length - 1));
      return renderProOrganizer();
    }
    if (action === "dup") {
      proOrgSnapshot(sel.map(x => x.trip), orgT("aDup", "Duplicar"));
      proOrgBusy = true;
      try {
        for (const x of sel) {
          const copy = await cloneProCardIndependent(x.a, x.trip);
          copy.name = `${x.a.name || ""}${tPro("card.copySuffix", null, " (cópia)")}`;
          x.trip.data.activities.push(copy);
        }
        [...new Map(sel.map(x => [x.trip.id, x.trip])).values()].forEach((tr, i, arr) => core.saveTripRecord(tr, i === arr.length - 1 ? orgT("dupDone", "{n} cartão(ões) duplicado(s).", { n: sel.length }) : "", i < arr.length - 1));
      } catch (err) { core.toast(String(err?.message || err)); }
      proOrgBusy = false;
      proOrgSel = new Set();
      return renderProOrganizer();
    }
    if (action === "move") {
      const trips = core.getSelectedTrips().filter(t => t && t.role !== "viewer");
      const pick = await proChooseDialog({ title: orgT("aMove", "Mover para outro projeto..."), text: orgT("moveText", "Para qual projeto mover {n} cartão(ões)?", { n: sel.length }), options: trips.map(t => ({ value: t.id, label: t.name || t.data?.title || t.id })) });
      const target = trips.find(t => t.id === pick);
      if (!target) return;
      const moving = sel.filter(x => x.trip.id !== target.id);
      if (!moving.length) return core.toast(orgT("moveSame", "Os cartões já estão nesse projeto."));
      proOrgSnapshot([target, ...moving.map(x => x.trip)], orgT("aMove", "Mover para outro projeto..."));
      const tcols = target.data.columns || [];
      moving.forEach(x => {
        x.trip.data.activities = x.trip.data.activities.filter(a => a !== x.a);
        cleanupRemovedProCardRelations(x.a.id, x.trip);
        const srcCol = (x.trip.data.columns || []).find(cc => cc.id === x.a.columnId);
        const sameCol = srcCol ? tcols.find(cc => cc.id === srcCol.id || cc.title === srcCol.title) : null;
        x.a.columnId = sameCol ? sameCol.id : (x.a.columnId ? (tcols[0]?.id || "") : "");
        x.a.relatedCardIds = [];
        target.data.activities.push(x.a);
      });
      const touched = [...new Map([...moving.map(x => [x.trip.id, x.trip]), [target.id, target]]).values()];
      touched.forEach((tr, i) => core.saveTripRecord(tr, i === touched.length - 1 ? orgT("moveDone", "{n} cartão(ões) movido(s) para \"{p}\".", { n: moving.length, p: target.name || "" }) : "", i < touched.length - 1));
      proOrgSel = new Set();
      renderProBoard();
      return renderProOrganizer();
    }
    if (action === "trash") {
      if (!window.confirm(orgT("trashConfirm", "Enviar {n} cartão(ões) para a Lixeira? Eles podem ser restaurados por 30 dias.", { n: sel.length }))) return;
      proOrgSnapshot(sel.map(x => x.trip), orgT("aTrash", "Enviar para a Lixeira"));
      const actor = window.FeriasApi?.getUser?.()?.name || "";
      sel.forEach(x => {
        const entry = window.MyPlanUtils?.moveCardToTrash ? window.MyPlanUtils.moveCardToTrash(x.trip.data, x.a.id, actor) : null;
        if (!entry) {
          x.trip.data.activities = (x.trip.data.activities || []).filter(a => a.id !== x.a.id);
          cleanupRemovedProCardRelations(x.a.id, x.trip);
        } // v219 (M-01): na Lixeira os vínculos ficam ocultos e voltam na restauração
      });
      const touched = [...new Map(sel.map(x => [x.trip.id, x.trip])).values()];
      touched.forEach((tr, i) => core.saveTripRecord(tr, i === touched.length - 1 ? orgT("trashDone", "{n} cartão(ões) na Lixeira.", { n: sel.length }) : "", i < touched.length - 1));
      proOrgSel = new Set();
      renderProBoard();
      return renderProOrganizer();
    }
  }

  /** Itens de checklist viram cartões (itens vinculados devolvem o cartão original). */
  function proOrgSplit(sel) {
    const withItems = sel.filter(x => (x.a.subtasks || []).length);
    if (!withItems.length) return core.toast(orgT("splitNone", "Os cartões selecionados não têm itens de checklist."));
    const total = withItems.reduce((s, x) => s + x.a.subtasks.length, 0);
    if (!window.confirm(orgT("splitConfirm", "Transformar {n} item(ns) de checklist em cartões? Os itens saem do checklist; os que vieram de cartões unidos devolvem o cartão original.", { n: total }))) return;
    proOrgSnapshot(withItems.map(x => x.trip), orgT("aSplit", "Dividir checklist em cartões"));
    let created = 0;
    withItems.forEach(x => {
      const acts = x.trip.data.activities;
      const orderBase = acts.filter(z => z.columnId === x.a.columnId).map(z => Number(z.order)).filter(Number.isFinite);
      let ord = orderBase.length ? Math.max(...orderBase) + 1 : 0;
      x.a.subtasks.forEach(st => {
        if (!st || !String(st.text || "").trim()) return;
        const linked = st.linkedCardId ? acts.find(z => String(z.id) === String(st.linkedCardId) && String(z.mergedInto || "") === String(x.a.id)) : null;
        if (linked) {
          window.MyPlanLinkedItems?.syncLinked?.(acts);
          linked.archived = false;
          delete linked.mergedInto; delete linked.mergeId; delete linked.mergeMode; delete linked.linkedItemId;
          linked.updatedAt = new Date().toISOString();
          created++;
          return;
        }
        const due = String(st.dueDate || "").slice(0, 10);
        const start = String(st.startDate || "").slice(0, 10) || due;
        acts.push({
          id: core.uid(), createdAt: new Date().toISOString(), name: String(st.text).trim(), type: x.a.type || "Tarefa", columnId: x.a.columnId || "",
          order: ord++, start, end: due, priority: st.prio === "Alta" ? "Alta" : st.prio === "Baixa" ? "Baixa" : "Média",
          assignee: st.assignee || x.a.assignee || "", notes: st.notes || "", tags: [...(x.a.tags || [])], completed: Boolean(st.done), progress: st.done ? 100 : 0,
          relatedCardIds: [String(x.a.id)], subtasks: [], attachments: [], minutes: []
        });
        created++;
      });
      x.a.subtasks = [];
      x.a.updatedAt = new Date().toISOString();
    });
    const touched = [...new Map(withItems.map(x => [x.trip.id, x.trip])).values()];
    touched.forEach((tr, i) => core.saveTripRecord(tr, i === touched.length - 1 ? orgT("splitDone", "{n} cartão(ões) criado(s) a partir do checklist.", { n: created }) : "", i < touched.length - 1));
    proOrgSel = new Set();
    renderProBoard();
    renderProOrganizer();
  }

  function proOrgCsv(list, colName) {
    const q = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const head = [orgT("colTitle", "Cartão"), orgT("colType", "Tipo"), orgT("colList", "Lista"), orgT("colAssignee", "Responsável"), orgT("fPriority", "Prioridade"), orgT("fStart", "Data de início"), orgT("fEnd", "Data de fim"), orgT("fStatus", "Situação"), orgT("fTag", "Etiqueta"), orgT("fProject", "Projeto"), orgT("csvItems", "Itens do checklist")];
    const cols = getMergedColumns();
    const lines = list.map(x => [x.a.name, x.a.type, x.outside ? orgT("outsideShort", "Fora do Quadro") : colName(x), x.a.assignee, x.a.priority, x.a.start, x.a.end, proOrgStatusOf(x, cols), (x.a.tags || []).join(", "), x.trip.name || "", (x.a.subtasks || []).length].map(q).join(";"));
    const blob = new Blob(["﻿" + [head.map(q).join(";"), ...lines].join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `ziza-cartoes-${core.fmtISO(new Date())}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  /** Diálogo "Unir em checklist": escolher o principal, ver a prévia e confirmar. */
  function proOrgMergeDialog(sel) {
    const tripIds = new Set(sel.map(x => x.trip.id));
    if (tripIds.size > 1) return core.toast(orgT("multiTripNote", "A seleção tem cartões de projetos diferentes: para unir em checklist, selecione cartões de um mesmo projeto."));
    const esc = core.esc;
    const trip = sel[0].trip;
    const NEW = "__new__";
    let principal = proOrgSuggestPrincipal(sel).a.id;
    let newName = "";
    const fmt = iso => (iso ? iso.split("-").reverse().join("/") : "");
    const range = a => { const s = a.start || "", e = a.end || a.start || ""; return s && e && s !== e ? `${fmt(s)} – ${fmt(e)}` : fmt(e || s); };
    const host = proOrgEnsureDialog();
    const dlg = document.createElement("dialog");
    dlg.className = "modal pro-org-merge";
    host.appendChild(dlg);
    const draw = () => {
      const others = sel.filter(x => x.a.id !== principal);
      const subCount = others.reduce((s, x) => s + (x.a.subtasks || []).length, 0);
      const isNew = principal === NEW;
      dlg.innerHTML = `<div class="modal-head"><h2>${esc(orgT("mergeTitle", "Unir Cartões criando Check list"))}</h2></div>
        <p class="muted small">${esc(orgT("mergeLead", "Escolha o cartão principal. Os outros viram itens do checklist dele, com as mesmas datas, responsável e observação, e ficam arquivados e vinculados: concluir ou mudar o item também muda o cartão. Dá para desfazer."))}</p>
        <div class="pro-org-merge-list" role="radiogroup" aria-label="${esc(orgT("mergePrincipal", "Cartão principal"))}">
          <label class="pro-org-merge-row ${isNew ? "is-principal" : ""}"><input type="radio" name="orgPrincipal" value="${NEW}" ${isNew ? "checked" : ""}>
            <span class="pro-org-merge-name">${esc(orgT("mergeNewLabel", "Criar novo cartão principal"))}</span>
            <span class="muted small">${esc(orgT("mergeNewHint", "Um cartão novo recebe todos os selecionados como itens"))}</span>
            <span class="pill">${esc(orgT("mergeIsNew", "Novo"))}</span></label>
          ${sel.map(x => `<label class="pro-org-merge-row ${x.a.id === principal ? "is-principal" : ""}"><input type="radio" name="orgPrincipal" value="${esc(x.a.id)}" ${x.a.id === principal ? "checked" : ""}>
            <span class="pro-org-merge-name">${esc(x.a.name || "—")}</span>
            <span class="muted small">${esc(range(x.a))}${x.a.assignee ? ` · ${esc(x.a.assignee)}` : ""}${(x.a.subtasks || []).length ? ` · ${esc(orgT("mergeSubs", "{n} item(ns) próprios", { n: x.a.subtasks.length }))}` : ""}</span>
            <span class="pill">${esc(x.a.id === principal ? orgT("mergeIsPrincipal", "Principal") : orgT("mergeIsItem", "Vira item"))}</span></label>`).join("")}
        </div>
        ${isNew ? `<label class="pro-org-merge-newname"><span>${esc(orgT("mergeNewName", "Nome do novo cartão"))}</span><input type="text" data-merge-newname maxlength="160" value="${esc(newName)}" placeholder="${esc(orgT("mergeNewPlaceholder", "Ex.: Checklist do evento"))}" autocomplete="off"></label>` : ""}
        <p class="small">${esc(orgT("mergeSummary", "{n} item(ns) vinculado(s) + {s} item(ns) dos checklists desses cartões.", { n: others.length, s: subCount }))}</p>
        <label class="pro-org-chk"><input type="checkbox" data-merge-fit checked> <span>${esc(orgT("mergeFit", "Ajustar as datas do principal para cobrir todos os itens (dá para mudar depois, por exemplo para um marco de um dia)"))}</span></label>
        <label class="pro-org-chk"><input type="checkbox" data-merge-only> <span>${esc(orgT("mergeItemsOnly", "Mostrar só os itens no cronograma (sem a barra do cartão principal)"))}</span></label>
        <div class="pro-choose-actions">
          <button type="button" class="btn ghost small" data-merge-cancel>${esc(orgT("cancel", "Cancelar"))}</button>
          <button type="button" class="btn primary small" data-merge-go>${esc(orgT("mergeGo", "Unir {n} cartão(ões)", { n: others.length }))}</button>
        </div>`;
      dlg.querySelectorAll('input[name="orgPrincipal"]').forEach(r => { r.onchange = () => {
        const nm = dlg.querySelector("[data-merge-newname]"); if (nm) newName = nm.value;
        const fit = dlg.querySelector("[data-merge-fit]").checked;
        const only = dlg.querySelector("[data-merge-only]").checked;
        principal = r.value;
        draw();
        dlg.querySelector("[data-merge-fit]").checked = fit;
        dlg.querySelector("[data-merge-only]").checked = only;
        if (principal === NEW) dlg.querySelector("[data-merge-newname]")?.focus();
      }; });
      dlg.querySelector("[data-merge-cancel]").onclick = () => { dlg.close(); dlg.remove(); };
      dlg.querySelector("[data-merge-go]").onclick = async ev => {
        const btn = ev.currentTarget;
        if (btn.disabled) return;
        const fitDates = dlg.querySelector("[data-merge-fit]").checked;
        const itemsOnly = dlg.querySelector("[data-merge-only]").checked;
        let pid = principal;
        let createdId = "";
        if (principal === NEW) {
          const nm = dlg.querySelector("[data-merge-newname]");
          const name = String(nm?.value || "").trim();
          if (!name) { core.toast(orgT("mergeNewNeedName", "Dê um nome ao novo cartão.")); nm?.focus(); return; }
          if (trip.role === "viewer") { core.toast("Projeto compartilhado somente para visualização."); return; }
          btn.disabled = true;
          const colId = sel[0].a.columnId || "";
          const acts = Array.isArray(trip.data.activities) ? trip.data.activities : (trip.data.activities = []);
          const order = Math.min(0, ...acts.filter(a => a.columnId === colId).map(a => Number(a.order) || 0)) - 1;
          const newCard = {
            id: core.uid(), type: "Tarefa", columnId: colId, order, name,
            start: "", end: "", priority: "Média", progress: 0, client: "", assignee: "", location: "", coverColor: "",
            labels: [], tags: [], finDirection: "none", amount: 0, actualAmount: 0, finStatus: "Previsto",
            subtasks: [], notes: "", attachments: []
          };
          acts.push(newCard);
          core.saveTripRecord(trip, "", true);
          pid = newCard.id;
          createdId = newCard.id;
        } else {
          btn.disabled = true;
        }
        dlg.close(); dlg.remove();
        const absorbedIds = sel.filter(x => x.a.id !== pid).map(x => x.a.id);
        const ok = await proOrgDoMerge([{ trip, principalId: pid, absorbedIds }], fitDates, itemsOnly);
        if (!ok && createdId) {
          // a união falhou: remove o cartão novo que tinha sido criado para ela
          trip.data.activities = (trip.data.activities || []).filter(a => a.id !== createdId);
          core.saveTripRecord(trip, "", true);
        }
        if (ok) { proOrgSel = new Set(); renderProOrganizer(); }
      };
    };
    draw();
    dlg.addEventListener("cancel", () => dlg.remove());
    dlg.showModal();
  }
  async function proOrgDoMerge(jobs, fitDates, itemsOnly) {
    if (proOrgBusy) return false;
    proOrgBusy = true;
    const done = [];
    let items = 0;
    try {
      await proOrgFlushSaves();
      for (const j of jobs) {
        const r = await window.FeriasApi.mergeLinkedCards(j.trip.id, j.principalId, j.absorbedIds, { mode: "checklist", fitDates, itemsOnly: Boolean(itemsOnly) });
        done.push({ tripId: j.trip.id, principalId: j.principalId, mergeId: r.mergeId });
        items += j.absorbedIds.length;
      }
    } catch (err) {
      core.toast(err.message || orgT("mergeErr", "Não foi possível unir agora."));
    }
    proOrgBusy = false;
    if (done.length) {
      proOrgUndo = { kind: "merge", label: orgT("undoMerge", "Desfazer a união em checklist"), merges: done };
      if (typeof refreshTripsAndLoad === "function") await refreshTripsAndLoad(done[0].tripId);
      core.toast(orgT("mergeDone", "{n} cartão(ões) unido(s) em checklist. Eles ficaram arquivados e vinculados aos itens.", { n: items }));
    }
    return done.length > 0;
  }
  async function proOrgMergeGroups(groups) {
    const jobs = [];
    (groups || []).forEach(g => {
      const byTrip = new Map();
      g.rows.filter(x => !proOrgSel.size || proOrgSel.has(x.a.id)).forEach(x => { if (!byTrip.has(x.trip.id)) byTrip.set(x.trip.id, []); byTrip.get(x.trip.id).push(x); });
      byTrip.forEach(list => {
        if (list.length < 2) return;
        const p = proOrgSuggestPrincipal(list);
        jobs.push({ trip: p.trip, principalId: p.a.id, absorbedIds: list.filter(x => x !== p).map(x => x.a.id), label: g.label, name: p.a.name });
      });
    });
    if (!jobs.length) return core.toast(orgT("groupsNone", "Nenhum grupo com 2 ou mais cartões do mesmo projeto."));
    const preview = jobs.slice(0, 12).map(j => `• ${j.label}: "${j.name}" + ${j.absorbedIds.length}`).join("\n");
    if (!window.confirm(`${orgT("groupsConfirm", "Unir {n} grupo(s) em checklist? Em cada grupo, o cartão com mais conteúdo vira o principal.", { n: jobs.length })}\n\n${preview}${jobs.length > 12 ? "\n..." : ""}`)) return;
    const ok = await proOrgDoMerge(jobs, true);
    if (ok) { proOrgSel = new Set(); renderProOrganizer(); }
  }

  /* ---------- 2. GANTT PROFISSIONAL, LINHA DO TEMPO & FILTROS UNIFICADOS ---------- */
  const proFilterSnapshotsByView = {};
  let proSyncingFilters = false;

  function isProFilterSyncEnabled() {
    try {
      const prefs = core.getAppearance?.();
      if (prefs?.filterSync && typeof prefs.filterSync.professional === "boolean") {
        return prefs.filterSync.professional;
      }
    } catch {}
    return true;
  }

  function captureProUnifiedSnapshot() {
    return {
      colSet: [...proGanttColSet],
      typeSet: [...proGanttTypeSet],
      labelSet: [...proGanttLabelSet],
      tagSet: [...proGanttTagSet],
      q: proFilterSearch,
      prio: proFilterPrio,
      assignee: proFilterAssignee,
      travel: proFilterTravel,
      client: proFilterClient,
      location: proFilterLocation,
      done: proFilterDone,
      finDir: proFilterFinDir,
      finStatus: proFilterFinStatus,
      dateFrom: proDateFrom,
      dateTo: proDateTo,
      tripsOnly: proFilterTripsOnly
    };
  }

  function restoreProUnifiedSnapshot(snap) {
    const allTypes = Object.keys(getAllProTypes());
    proGanttColSet = new Set(Array.isArray(snap?.colSet) ? snap.colSet : []);
    proGanttTypeSet = new Set(Array.isArray(snap?.typeSet) && snap.typeSet.length ? snap.typeSet : allTypes);
    proGanttLabelSet = new Set(Array.isArray(snap?.labelSet) ? snap.labelSet : []);
    proGanttTagSet = new Set(Array.isArray(snap?.tagSet) ? snap.tagSet : []);
    proFilterSearch = String(snap?.q || "");
    proFilterPrio = String(snap?.prio || "");
    proFilterAssignee = String(snap?.assignee || "");
    proFilterTravel = String(snap?.travel || "");
    proFilterClient = String(snap?.client || "");
    proFilterLocation = String(snap?.location || "");
    proFilterDone = String(snap?.done || "");
    proFilterFinDir = String(snap?.finDir || "");
    proFilterFinStatus = String(snap?.finStatus || "");
    proDateFrom = String(snap?.dateFrom || "");
    proDateTo = String(snap?.dateTo || "");
    proFilterTripsOnly = Boolean(snap?.tripsOnly);
  }

  function syncBoardFromUnifiedFilters() {
    proBoardColSet = new Set(proGanttColSet);
    proBoardTypeSet = new Set(proGanttTypeSet);
    proBoardLabelSet = new Set(proGanttLabelSet);
    proBoardTagSet = new Set(proGanttTagSet);
    if (proBoardColMsel) proBoardColMsel.setSelected([...proBoardColSet]);
    if (proBoardTypeMsel) proBoardTypeMsel.setSelected([...proBoardTypeSet]);
    if (proBoardLabelMsel) proBoardLabelMsel.setSelected([...proBoardLabelSet]);
    if (proBoardTagMsel) proBoardTagMsel.setSelected([...proBoardTagSet]);
    const setVal = (sel, val) => { const el = $(sel); if (el && el.value !== (val || "")) el.value = val || ""; };
    setVal("#proBoardSearch", proFilterSearch);
    setVal("#proBoardPrioFilter", proFilterPrio);
    setVal("#proBoardAssigneeFilter", proFilterAssignee);
    setVal("#proBoardTravelFilter", proFilterTravel);
    setVal("#proBoardClientFilter", proFilterClient);
    setVal("#proBoardLocationFilter", proFilterLocation);
    setVal("#proBoardDoneFilter", proFilterDone);
    setVal("#proBoardFinDirFilter", proFilterFinDir);
    setVal("#proBoardFinStatusFilter", proFilterFinStatus);
    setVal("#proBoardDateFrom", proDateFrom);
    setVal("#proBoardDateTo", proDateTo);
    if ($("#proBoardTripsOnlyFilter")) $("#proBoardTripsOnlyFilter").checked = Boolean(proFilterTripsOnly);
  }

  function syncUnifiedFromBoardFilters() {
    proGanttColSet = new Set(proBoardColSet);
    proGanttTypeSet = new Set(proBoardTypeSet);
    proGanttLabelSet = new Set(proBoardLabelSet);
    proGanttTagSet = new Set(proBoardTagSet);
    proFilterSearch = $("#proBoardSearch")?.value || "";
    proFilterPrio = $("#proBoardPrioFilter")?.value || "";
    proFilterAssignee = $("#proBoardAssigneeFilter")?.value || "";
    proFilterTravel = $("#proBoardTravelFilter")?.value || "";
    proFilterClient = $("#proBoardClientFilter")?.value || "";
    proFilterLocation = $("#proBoardLocationFilter")?.value || "";
    proFilterDone = $("#proBoardDoneFilter")?.value || "";
    proFilterFinDir = $("#proBoardFinDirFilter")?.value || "";
    proFilterFinStatus = $("#proBoardFinStatusFilter")?.value || "";
    proDateFrom = $("#proBoardDateFrom")?.value || "";
    proDateTo = $("#proBoardDateTo")?.value || "";
    proFilterTripsOnly = Boolean($("#proBoardTripsOnlyFilter")?.checked);
  }

  function onProBoardFilterChanged() {
    if (proSyncingFilters) return;
    if (isProFilterSyncEnabled()) {
      proSyncingFilters = true;
      try {
        syncUnifiedFromBoardFilters();
        applyAndRenderProFilteredViews();
      } finally {
        proSyncingFilters = false;
      }
    } else {
      renderProBoard();
    }
  }

  /* v120: troca de menu instantânea — só redesenha a tela de destino se os dados mudaram
     (proRenderGen, incrementado no renderAll) ou se o filtro daquela tela é outro. */
  function proViewSignature(viewId) {
    let snap = "";
    try { snap = JSON.stringify(captureProUnifiedSnapshot()); } catch {}
    return `${proRenderGen}|${viewId}|${snap}`;
  }
  function markProViewRendered(viewId) {
    if (!viewId) return;
    proViewRenderSig[viewId] = proViewSignature(viewId);
    proDirtyViews.delete(viewId);
  }
  function isProViewFresh(viewId) {
    return !proDirtyViews.has(viewId) && proViewRenderSig[viewId] === proViewSignature(viewId);
  }

  function onProFilterViewSwitch(prevView, nextView) {
    if (!prevView || !nextView || prevView === nextView) return;
    if (isProFilterSyncEnabled()) {
      if ((nextView === "pro-board" || nextView === "pro-checklist") && isProViewFresh(nextView)) return;
      if (nextView === "pro-board") {
        syncBoardFromUnifiedFilters();
        renderProBoard();
      } else if (nextView === "pro-checklist") {
        renderProChecklist();
      }
      if (nextView === "pro-board" || nextView === "pro-checklist") markProViewRendered(nextView);
      return;
    }
    if (prevView !== "pro-board") {
      proFilterSnapshotsByView[prevView] = captureProUnifiedSnapshot();
    }
    if (nextView !== "pro-board") {
      restoreProUnifiedSnapshot(proFilterSnapshotsByView[nextView] || null);
      syncProFilterUIs();
      const PER_VIEW = ["pro-gantt", "pro-map", "pro-travels", "pro-control", "pro-dashboard", "pro-finance", "pro-checklist"];
      if (!PER_VIEW.includes(nextView) || isProViewFresh(nextView)) return;
      markProViewRendered(nextView);
      const cards = getProSortedActivities();
      const filteredCards = applyProUnifiedFilters(cards);
      const t = computeProTotals(filteredCards);
      if (nextView === "pro-gantt") { renderProGantt(cards); renderProTimeline(cards); }
      else if (nextView === "pro-map") renderProMap(filteredCards);
      else if (nextView === "pro-travels") renderProTravels(filteredCards);
      else if (nextView === "pro-control") renderProControl(filteredCards);
      else if (nextView === "pro-dashboard") renderProDashboard(filteredCards, t);
      else if (nextView === "pro-finance") renderProFinance(filteredCards, t);
      else if (nextView === "pro-checklist") renderProChecklist();
    }
  }

  function getProCurrentFilterSnapshot() {
    const allTypes = Object.keys(getAllProTypes());
    const typeVal = proGanttTypeSet.size === 1 ? [...proGanttTypeSet][0] : "";
    const tagVal = proGanttTagSet.size >= 1 ? [...proGanttTagSet][0] : "";
    return {
      type: typeVal,
      prio: proFilterPrio || "",
      assignee: proFilterAssignee || "",
      done: proFilterDone || "",
      dateFrom: proDateFrom || "",
      dateTo: proDateTo || "",
      search: proFilterSearch || "",
      tag: tagVal,
      _allTypesCount: allTypes.length
    };
  }

  function applyProDefaultFilters(def) {
    const allTypes = Object.keys(getAllProTypes());
    proGanttColSet.clear();
    proGanttLabelSet.clear();
    proGanttTagSet = def?.tag ? new Set([String(def.tag)]) : new Set();
    proGanttTypeSet = (def?.type && allTypes.includes(def.type)) ? new Set([def.type]) : new Set(allTypes);
    proFilterSearch = String(def?.search || "");
    proFilterPrio = String(def?.prio || "");
    proFilterAssignee = String(def?.assignee || "");
    proFilterTravel = "";
    proFilterClient = "";
    proFilterLocation = "";
    proFilterDone = String(def?.done || "");
    proFilterFinDir = "";
    proFilterFinStatus = "";
    proDateFrom = String(def?.dateFrom || "");
    proDateTo = String(def?.dateTo || "");
    proFilterTripsOnly = false;
    syncBoardFromUnifiedFilters();
    applyAndRenderProFilteredViews();
  }

  function applyProStartupTimelinePrefs(startup) {
    if (!startup || typeof startup !== "object") return;
    if (startup.proTimelineMode && ["gantt", "timeline", "annual"].includes(startup.proTimelineMode)) {
      proGanttMode = startup.proTimelineMode;
      $("#proGanttModeSeg")?.querySelectorAll("button").forEach(b => {
        b.classList.toggle("active", b.dataset.pgmode === proGanttMode);
      });
    }
    if (startup.proTimelineGroup && ["none", "column", "type"].includes(startup.proTimelineGroup)) {
      proGanttGroup = startup.proTimelineGroup;
      $("#proGanttGroupSeg")?.querySelectorAll("button").forEach(b => {
        b.classList.toggle("active", b.dataset.pgroup === proGanttGroup);
      });
    }
    if (typeof startup.proTimelineUnified === "boolean" && core.setUnifiedState) {
      const curUnified = Boolean(core.getUnifiedState?.()?.unified);
      if (curUnified !== startup.proTimelineUnified) {
        core.setUnifiedState(startup.proTimelineUnified);
      }
    }
  }

  function getProActiveFilterSummary(cfg) {
    const parts = [];
    const allTypes = Object.keys(getAllProTypes());
    if (cfg.q) parts.push(`Busca: "${cfg.q}"`);
    if (cfg.typeSet && cfg.typeSet.size > 0 && cfg.typeSet.size < allTypes.length) {
      parts.push(`Tipo: ${[...cfg.typeSet].map(id => getProTypeInfo(id)?.short || id).join(", ")}`);
    }
    if (cfg.colSet && cfg.colSet.size > 0) {
      const cols = getMergedColumns();
      const names = [...cfg.colSet].map(id => cols.find(c => c.id === id)?.title || id);
      parts.push(`Lista: ${names.join(", ")}`);
    }
    if (cfg.prio) parts.push(`Prioridade: ${cfg.prio}`);
    if (cfg.assignee) parts.push(`Responsável: ${cfg.assignee}`);
    if (cfg.done === "done") parts.push("Status: Concluídos");
    else if (cfg.done === "pending") parts.push("Status: Pendentes");
    if (cfg.client) parts.push(`Cliente: ${cfg.client}`);
    if (cfg.location) parts.push(`Local: ${cfg.location}`);
    if (cfg.tagSet && cfg.tagSet.size > 0) parts.push(`Tags: ${[...cfg.tagSet].map(t => `#${t}`).join(", ")}`);
    if (cfg.dateFrom || cfg.dateTo) {
      const a = cfg.dateFrom ? (core.fmtBR ? core.fmtBR(cfg.dateFrom) : cfg.dateFrom) : "…";
      const b = cfg.dateTo ? (core.fmtBR ? core.fmtBR(cfg.dateTo) : cfg.dateTo) : "…";
      parts.push(`Período: ${a} a ${b}`);
    }
    if (cfg.tripsOnly) parts.push("Apenas viagens");
    return parts;
  }

  function getProUnifiedFilterCfg() {
    return {
      colSet: proGanttColSet,
      typeSet: proGanttTypeSet,
      labelSet: proGanttLabelSet,
      tagSet: proGanttTagSet,
      q: proFilterSearch.trim().toLowerCase(),
      prio: proFilterPrio,
      assignee: proFilterAssignee,
      travel: proFilterTravel,
      client: proFilterClient.trim().toLowerCase(),
      location: proFilterLocation.trim().toLowerCase(),
      done: proFilterDone,
      finDir: proFilterFinDir,
      finStatus: proFilterFinStatus,
      dateFrom: proDateFrom,
      dateTo: proDateTo,
      tripsOnly: proFilterTripsOnly
    };
  }

  function countActiveProUnifiedFilters() {
    const totalTypes = Object.keys(getAllProTypes()).length;
    return (proFilterSearch.trim() ? 1 : 0)
      + (proGanttColSet.size > 0 ? 1 : 0)
      + (proGanttTypeSet.size < totalTypes ? 1 : 0)
      + (proGanttLabelSet.size > 0 ? 1 : 0)
      + (proGanttTagSet.size > 0 ? 1 : 0)
      + (proFilterPrio ? 1 : 0)
      + (proFilterAssignee ? 1 : 0)
      + (proFilterTravel ? 1 : 0)
      + (proFilterClient.trim() ? 1 : 0)
      + (proFilterLocation.trim() ? 1 : 0)
      + (proFilterDone ? 1 : 0)
      + (proFilterFinDir ? 1 : 0)
      + (proFilterFinStatus ? 1 : 0)
      + ((proDateFrom || proDateTo) ? 1 : 0)
      + (proFilterTripsOnly ? 1 : 0);
  }

  function hasActiveProFilters() {
    return countActiveProUnifiedFilters() > 0;
  }

  function applyProUnifiedFilters(allCards) {
    const cols = getMergedColumns();
    const cfg = getProUnifiedFilterCfg();
    const matched = (allCards || []).filter(a => matchProCardFilters(a, cfg, cols));
    return projectCardsForTravelDates(matched, cfg.tripsOnly, cfg.assignee);
  }

  function syncProFilterUIs() {
    const colsArr = [...proGanttColSet];
    const typesArr = [...proGanttTypeSet];
    const labelsArr = [...proGanttLabelSet];
    const tagsArr = [...proGanttTagSet];
    [proGanttColMsel, proMapColMsel, proTravelsColMsel, proControlColMsel, proDashColMsel, proFinColMsel].forEach(m => { if (m) m.setSelected(colsArr); });
    [proGanttTypeMsel, proMapTypeMsel, proTravelsTypeMsel, proControlTypeMsel, proDashTypeMsel, proFinTypeMsel].forEach(m => { if (m) m.setSelected(typesArr); });
    [proGanttLabelMsel, proMapLabelMsel, proTravelsLabelMsel, proControlLabelMsel, proDashLabelMsel, proFinLabelMsel].forEach(m => { if (m) m.setSelected(labelsArr); });
    [proGanttTagMsel, proMapTagMsel, proTravelsTagMsel, proControlTagMsel, proDashTagMsel, proFinTagMsel].forEach(m => { if (m) m.setSelected(tagsArr); });
    const syncInps = (sels, val) => sels.forEach(s => { if ($(s) && $(s).value !== val) $(s).value = val; });
    syncInps(["#proGanttSearch", "#proMapSearch", "#proTravelsSearch", "#proTravelsQuickSearch", "#proControlSearch", "#proDashSearch", "#proFinSearch"], proFilterSearch);
    syncInps(["#proGanttPrioFilter", "#proMapPrioFilter", "#proTravelsPrioFilter", "#proControlPrioFilter", "#proDashPrioFilter", "#proFinPrioFilter"], proFilterPrio);
    syncInps(["#proGanttAssigneeFilter", "#proMapAssigneeFilter", "#proMapQuickAssignee", "#proTravelsAssigneeFilter", "#proTravelsQuickAssignee", "#proControlAssigneeFilter", "#proControlQuickAssignee", "#proDashAssigneeFilter", "#proFinAssigneeFilter"], proFilterAssignee);
    syncInps(["#proGanttTravelFilter", "#proMapTravelFilter", "#proMapQuickTravel", "#proTravelsTravelFilter", "#proControlTravelFilter", "#proDashTravelFilter", "#proFinTravelFilter"], proFilterTravel);
    syncInps(["#proGanttClientFilter", "#proMapClientFilter", "#proTravelsClientFilter", "#proControlClientFilter", "#proDashClientFilter", "#proFinClientFilter"], proFilterClient);
    syncInps(["#proGanttLocationFilter", "#proMapLocationFilter", "#proTravelsLocationFilter", "#proControlLocationFilter", "#proDashLocationFilter", "#proFinLocationFilter"], proFilterLocation);
    syncInps(["#proGanttDoneFilter", "#proMapDoneFilter", "#proTravelsDoneFilter", "#proControlDoneFilter", "#proDashDoneFilter", "#proFinDoneFilter"], proFilterDone);
    syncInps(["#proGanttFinDirFilter", "#proMapFinDirFilter", "#proTravelsFinDirFilter", "#proControlFinDirFilter", "#proDashFinDirFilter", "#proFinFinDirFilter"], proFilterFinDir);
    syncInps(["#proGanttFinStatusFilter", "#proMapFinStatusFilter", "#proTravelsFinStatusFilter", "#proControlFinStatusFilter", "#proDashFinStatusFilter", "#proFinFinStatusFilter"], proFilterFinStatus);
    syncInps(["#proGanttDateFrom", "#proMapDateFrom", "#proTravelsDateFrom", "#proTravelsQuickFrom", "#proControlDateFrom", "#proDashDateFrom", "#proFinDateFrom"], proDateFrom);
    syncInps(["#proGanttDateTo", "#proMapDateTo", "#proTravelsDateTo", "#proTravelsQuickTo", "#proControlDateTo", "#proDashDateTo", "#proFinDateTo"], proDateTo);
    ["#proGanttTripsOnlyFilter", "#proMapTripsOnlyFilter", "#proTravelsTripsOnlyFilter", "#proControlTripsOnlyFilter", "#proDashTripsOnlyFilter", "#proFinTripsOnlyFilter"].forEach(s => {
      if ($(s) && $(s).checked !== proFilterTripsOnly) $(s).checked = proFilterTripsOnly;
    });

    const activeCount = countActiveProUnifiedFilters();
    const dirty = activeCount > 0;
    ["#btnProGanttClearFilters", "#btnProMapClearFilters", "#btnProTravelsClearFilters", "#btnProControlClearFilters", "#btnProDashClearFilters", "#btnProFinClearFilters"].forEach(sel => {
      if ($(sel)) $(sel).hidden = !dirty;
    });
    [
      ["#btnProGanttFilterPop", "#proGanttFilterCount", activeCount],
      ["#btnProMapFilterPop", "#proMapFilterCount", activeCount],
      ["#btnProTravelsFilterPop", "#proTravelsFilterCount", activeCount],
      ["#btnProControlFilterPop", "#proControlFilterCount", activeCount],
      ["#btnProDashFilterPop", "#proDashFilterCount", activeCount],
      ["#btnProFinFilterPop", "#proFinFilterCount", activeCount]
    ].forEach(([btnSel, cntSel, cnt]) => {
      const fBtn = $(btnSel);
      const fCnt = $(cntSel);
      if (fBtn) fBtn.classList.toggle("has-active", cnt > 0);
      if (fCnt) {
        fCnt.textContent = cnt ? String(cnt) : "";
        fCnt.hidden = !cnt;
      }
    });
  }

  function applyAndRenderProFilteredViews() {
    syncProFilterUIs();
    if (isProFilterSyncEnabled()) {
      syncBoardFromUnifiedFilters();
      if (window.MyPlanChecklists?.setExternalFilters) {
        const singleType = proGanttTypeSet.size === 1 ? [...proGanttTypeSet][0] : "";
        const singleCol = proGanttColSet.size === 1 ? [...proGanttColSet][0] : "";
        const singleTag = proGanttTagSet.size === 1 ? [...proGanttTagSet][0] : "";
        window.MyPlanChecklists.setExternalFilters("pro", {
          search: proFilterSearch || "",
          status: proFilterDone || "",
          prio: proFilterPrio || "",
          type: singleType,
          list: singleCol,
          assignee: proFilterAssignee || "",
          tag: singleTag,
          dateFrom: proDateFrom || "",
          dateTo: proDateTo || ""
        });
      }
    }
    const cards = getProSortedActivities();
    const filteredCards = applyProUnifiedFilters(cards);
    const t = computeProTotals(filteredCards);
    if (isProFilterSyncEnabled()) {
      renderProBoard();
      renderProChecklist();
    }
    renderProGantt(cards);
    renderProTimeline(cards);
    renderProMap(filteredCards);
    renderProTravels(filteredCards);
    renderProControl(filteredCards);
    renderProDocs(cards);
    renderProDashboard(filteredCards, t);
    renderProFinance(filteredCards, t);
  }

  function resetProUnifiedFilters() {
    proGanttTypeSet = new Set(Object.keys(getAllProTypes()));
    proGanttColSet.clear();
    proGanttLabelSet.clear();
    proGanttTagSet.clear();
    proDateFrom = "";
    proDateTo = "";
    proFilterSearch = "";
    proFilterPrio = "";
    proFilterAssignee = "";
    proFilterTravel = "";
    proFilterClient = "";
    proFilterLocation = "";
    proFilterDone = "";
    proFilterFinDir = "";
    proFilterFinStatus = "";
    proFilterTripsOnly = false;
    applyAndRenderProFilteredViews();
  }

  function getFilteredProGanttRows(allSorted) {
    return applyProUnifiedFilters(allSorted || getProSortedActivities()).filter(a => Boolean(a.start));
  }
  /* v200: no Gantt e no Calendário Anual entra também o cartão sem data que tem itens do checklist com data
     ("só os itens"); ele fica na posição do primeiro item. */
  function getProGanttRowsWithItemsOnly(allSorted) {
    const isOnly = core.isItemsOnlyCard || (() => false);
    const rows = applyProUnifiedFilters(allSorted || getProSortedActivities()).filter(a => Boolean(a.start) || isOnly(a));
    const key = a => (a.start || (isOnly(a) ? (core.getChecklistDeadlines(a)[0]?.start || "") : "") || "9999-99-99");
    return rows.map((a, i) => ({ a, i, k: key(a) })).sort((x, y) => x.k.localeCompare(y.k) || x.i - y.i).map(x => x.a);
  }
  /* períodos usados para ajustar o zoom: o cartão "só os itens" conta pelos itens */
  function proFitRows(rows) {
    const out = core.ganttScaleRows ? core.ganttScaleRows(rows) : (rows || []).filter(a => a && a.start);
    return out.sort((x, y) => String(x.start).localeCompare(String(y.start)));
  }

  function getProUnifiedFilteredItems() {
    const all = core.buildUnifiedItems();
    const unifiedState = core.getUnifiedState ? core.getUnifiedState() : { unified: true, conflictsOnly: false };
    const proTotal = Object.keys(getAllProTypes()).length;
    const proPartial = proGanttTypeSet.size < proTotal;
    const cols = getMergedColumns();
    const cfg = getProUnifiedFilterCfg();
    const filtered = all.filter(it => {
      if (!it.start) return false;
      const meta = core.unifiedMetaMap?.get(it);
      if (!meta) return false;
      if (unifiedState.conflictsOnly && !core.unifiedConflictMap?.has(it)) return false;
      if (meta.mode === "professional") {
        if (!matchProCardFilters(it, cfg, cols)) return false;
      } else {
        if (proGanttColSet.size > 0 || proGanttLabelSet.size > 0 || proFilterPrio || proFilterAssignee || proFilterClient.trim() || proFilterFinDir || proFilterFinStatus) return false;
        if (proPartial && !proGanttTypeSet.has(it.type)) return false;
        if (proGanttTagSet.size > 0 && !(Array.isArray(it.tags) && it.tags.some(tg => proGanttTagSet.has(tg)))) return false;
        if (proDateFrom && (it.end || it.start) < proDateFrom) return false;
        if (proDateTo && it.start > proDateTo) return false;
        if (proFilterLocation.trim() && !String(it.to || it.from || it.location || "").toLowerCase().includes(proFilterLocation.trim().toLowerCase())) return false;
        if (proFilterSearch.trim()) {
          const hay = `${it.name} ${it.type} ${it.from || ""} ${it.to || ""} ${it.notes || ""} ${(it.tags || []).join(" ")}`.toLowerCase();
          if (!hay.includes(proFilterSearch.trim().toLowerCase())) return false;
        }
      }
      return true;
    });
    if (proFilterTripsOnly) {
      const projected = [];
      filtered.forEach(it => {
        const meta = core.unifiedMetaMap?.get(it);
        if (meta?.mode === "professional") {
          const rng = getCardTravelDateRange(it, proFilterAssignee);
          if (!rng) return;
          const p = { ...it, start: rng.start, end: rng.end, startTime: rng.startTime || it.startTime, endTime: rng.endTime || it.endTime, _isTravelProjected: true };
          if (core.unifiedMetaMap) core.unifiedMetaMap.set(p, meta);
          projected.push(p);
        }
      });
      return { allUnified: all, filtered: projected.sort((a, b) => String(a.start || "").localeCompare(String(b.start || ""))) };
    }
    return { allUnified: all, filtered };
  }

  function buildProSummaryHTML(a, extraBadgesHtml = null) {
    const meta = extraBadgesHtml ? core.unifiedMetaMap?.get(a) : null;
    const info = meta ? core.getTypeInfoAny(a) : getProTypeInfo(a.type);
    const attCount = Array.isArray(a.attachments) ? a.attachments.length : 0;
    const finTxt = meta?.mode === "personal" ? (a.city || "") : formatProFinShort(a);
    const subs = Array.isArray(a.subtasks) ? a.subtasks : [];
    const subsDone = subs.filter(s => s.done).length;
    const actTags = Array.isArray(a.tags) ? a.tags.filter(Boolean) : [];
    const tagsHtml = actTags.length
      ? `<span class="g-summary-tags">${actTags.slice(0, 2).map(tg => `<span class="tag-mini">${core.esc(tg)}</span>`).join("")}</span>`
      : "";
    const metaParts = [];
    if (a.client) metaParts.push(a.client);
    if (a.startTime) metaParts.push(a.startTime);
    if (subs.length) metaParts.push(`${subsDone}/${subs.length}`);

    const typeColAttr = info.isCustom && info.color ? ` style="--t-color:${core.esc(info.color)}"` : "";
    return `<div class="g-summary ${info.cls}" data-id="${core.esc(a.id)}" data-umode="${meta ? meta.mode : "professional"}"${typeColAttr}>
      <span class="g-summary-title">${core.esc(a.name)}</span>
      <span class="g-summary-badge">${meta?.mode !== "personal" && a.progress > 0 ? `${a.progress}%` : core.fmtShortBR(a.start)}</span>
      ${finTxt ? `<span class="g-summary-badge">${core.esc(finTxt)}</span>` : ""}
      ${extraBadgesHtml !== null ? extraBadgesHtml : getCardTripBadgeHTML(a)}
      ${tagsHtml}
      ${metaParts.length ? `<span class="g-summary-meta">${core.esc(metaParts.join(" · "))}</span>` : ""}
      ${attCount ? `<span class="g-summary-meta"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48'/></svg> ${attCount}</span>` : ""}
    </div>`;
  }

  function updateProZoomReadout() {
    const btn = $("#btnProGanttZoomReset");
    if (!btn) return;
    const pct = Math.round((proGanttZoom / 50) * 100);
    btn.textContent = pct < 44 ? `${pct}% S` : `${pct}%`;
    btn.title = pct < 44 ? `Zoom ${pct}% (Modo Semanas do Ano)` : "Resetar zoom (100%)";
  }

  function stepProGanttZoom(delta) {
    const steps = core.GANTT_ZOOM_STEPS || [2.5, 3, 3.5, 4.5, 6, 8, 10, 13, 16, 19, 21, 22, 26, 32, 38, 44, 50, 58, 68, 82, 98, 116];
    let idx = steps.findIndex(v => v >= proGanttZoom);
    if (idx < 0) idx = steps.length - 1;
    const nextIdx = Math.max(0, Math.min(steps.length - 1, idx + delta));
    const nextZoom = steps[nextIdx];
    if (nextZoom === proGanttZoom) return;
    const wrap = $("#proGanttWrap");
    const nameW = proGanttSlimRail ? 54 : (window.innerWidth < 720 ? 156 : (proGanttZoom <= 4 ? 205 : 265));
    const oldUnitW = proGanttZoom < 22 ? Math.max(12, Math.round(proGanttZoom * 4.4)) / 7 : proGanttZoom;
    const centerRatio = wrap ? Math.max(0, (wrap.scrollLeft + (wrap.clientWidth - nameW) / 2) / Math.max(1, oldUnitW)) : 0;
    proGanttZoom = nextZoom;
    updateProZoomReadout();
    renderProGantt();
    const newUnitW = proGanttZoom < 22 ? Math.max(12, Math.round(proGanttZoom * 4.4)) / 7 : proGanttZoom;
    if (wrap && centerRatio > 0) {
      wrap.scrollLeft = Math.max(0, centerRatio * newUnitW - (wrap.clientWidth - nameW) / 2);
    }
  }

  function fitProGanttZoom() {
    const unified = Boolean(core.getUnifiedState?.().unified);
    const s = proFitRows(unified ? getProUnifiedFilteredItems().filtered : getProGanttRowsWithItemsOnly());
    const wrap = $("#proGanttWrap");
    if (!s.length || !wrap) return;
    const nameW = proGanttSlimRail ? 54 : (window.innerWidth < 720 ? 156 : 265);
    const minTs = core.parseD(s[0].start).getTime() - 2 * core.DAY;
    const maxS = s.reduce((m, a) => (a.end || a.start) > m ? (a.end || a.start) : m, s[0].start);
    const n = Math.max(5, Math.round((core.parseD(maxS) - minTs) / core.DAY) + 8);
    const avail = Math.max(240, wrap.clientWidth - nameW - 24);
    const ideal = Math.max(2.5, Math.min(94, Math.floor((avail / n) * 10) / 10));
    proGanttZoom = ideal;
    updateProZoomReadout();
    renderProGantt();
    wrap.scrollLeft = 0;
  }

  /** v133: escolha no botão Hoje do Gantt (mesmo estado do Calendário Anual). */
  function onProGanttTodayPick(key, range) {
    const wrap = $("#proGanttWrap");
    if (key && proGanttFitEvents) {
      proGanttFitEvents = false;
      window.MyPlanProAnnual?.setFitEvents?.(false, "pro");
      if (Number.isFinite(proGanttZoomBeforeFit)) { proGanttZoom = proGanttZoomBeforeFit; proGanttZoomBeforeFit = null; }
    }
    if (key && range) {
      if (!Number.isFinite(proGanttZoomBeforeToday)) proGanttZoomBeforeToday = proGanttZoom;
      const nameW = proGanttSlimRail ? 54 : (window.innerWidth < 720 ? 156 : 265);
      const nDays = Math.max(2, Math.round((core.parseD(range.to) - core.parseD(range.from)) / core.DAY) + 1);
      const avail = Math.max(240, (wrap ? wrap.clientWidth : window.innerWidth) - nameW - 24);
      proGanttZoom = Math.max(2.5, Math.min(94, Math.floor((avail / nDays) * 10) / 10));
    } else if (!key && Number.isFinite(proGanttZoomBeforeToday)) {
      proGanttZoom = proGanttZoomBeforeToday;
      proGanttZoomBeforeToday = null;
    }
    updateProZoomReadout();
    renderProGantt();
    if (wrap) wrap.scrollTo({ left: 0, behavior: "smooth" });
  }

  function toggleProGanttFitEvents() {
    proGanttFitEvents = !proGanttFitEvents;
    if (proGanttFitEvents && window.MyPlanProAnnual?.getTodayFocus?.("pro")) {
      window.MyPlanProAnnual.setTodayFocus("", "pro");
      if (Number.isFinite(proGanttZoomBeforeToday)) { proGanttZoom = proGanttZoomBeforeToday; proGanttZoomBeforeToday = null; }
    }
    if (proGanttMode === "annual") {
      window.MyPlanProAnnual?.setFitEvents?.(proGanttFitEvents, "pro");
      renderProGantt();
      return;
    }
    const wrap = $("#proGanttWrap");
    if (proGanttFitEvents) {
      proGanttZoomBeforeFit = proGanttZoom;
      const unified = Boolean(core.getUnifiedState?.().unified);
      const s = proFitRows(unified ? getProUnifiedFilteredItems().filtered : getProGanttRowsWithItemsOnly());
      if (s.length && wrap) {
        const nameW = proGanttSlimRail ? 54 : (window.innerWidth < 720 ? 156 : 265);
        const minS = s.reduce((m, a) => (a.start && a.start < m ? a.start : m), s[0].start);
        const maxS = s.reduce((m, a) => ((a.end || a.start) > m ? (a.end || a.start) : m), s[0].end || s[0].start);
        const nDays = Math.max(7, Math.round((core.parseD(maxS) - core.parseD(minS)) / core.DAY) + 8);
        const avail = Math.max(240, wrap.clientWidth - nameW - 24);
        proGanttZoom = Math.max(4, Math.min(94, Math.floor((avail / nDays) * 10) / 10));
      }
      updateProZoomReadout();
      renderProGantt();
      if (wrap) wrap.scrollTo({ left: 0, behavior: "smooth" });
    } else {
      if (Number.isFinite(proGanttZoomBeforeFit)) {
        proGanttZoom = proGanttZoomBeforeFit;
        proGanttZoomBeforeFit = null;
      }
      updateProZoomReadout();
      renderProGantt();
    }
  }

  function renderProGantt(allSortedOpt) {
    const g = $("#proGantt");
    const wrap = $("#proGanttWrap");
    const tlWrap = $("#proTimelineWrap");
    if (!g || !wrap || !tlWrap) return;

    const st = core.getState();
    const trips = core.getSelectedTrips();
    const multi = trips.length > 1;
    const active = core.getActiveTrip();
    const unified = Boolean(core.getUnifiedState?.().unified);

    if ($("#btnProGanttUnified")) {
      $("#btnProGanttUnified").setAttribute("aria-pressed", String(unified));
    }
    const vBtn = $("#btnProGanttViewPop");
    const vLbl = $("#proGanttViewPopLabel");
    const vDot = $("#proGanttViewUnifDot");
    if (vBtn) vBtn.classList.toggle("has-active", unified || proGanttMode === "annual");
    if (vLbl) vLbl.textContent = proGanttMode === "annual"
      ? tPro("gantt.annual", null, "Calendário Anual")
      : (proGanttMode === "timeline" ? tPro("gantt.timeline", null, "Timeline") : tPro("gantt.gantt", null, "Gantt"));
    if (vDot) vDot.hidden = !unified;
    if ($("#proGanttZoomGroup")) $("#proGanttZoomGroup").hidden = proGanttMode !== "gantt";
    if ($("#btnProGanttFitEvents")) {
      $("#btnProGanttFitEvents").hidden = proGanttMode === "timeline";
      $("#btnProGanttFitEvents").setAttribute("aria-pressed", String(Boolean(proGanttFitEvents)));
      $("#btnProGanttFitEvents").classList.toggle("is-active", Boolean(proGanttFitEvents));
      // v133: botão Hoje no Gantt (o Calendário Anual tem o seu próprio na barra dele)
      const todayHost = window.MyPlanProAnnual?.mountTodayButton?.($("#btnProGanttFitEvents"), "pro", onProGanttTodayPick);
      if (todayHost) todayHost.hidden = proGanttMode !== "gantt";
    }
    if ($("#btnProPrintGantt")) $("#btnProPrintGantt").hidden = proGanttMode === "annual";
    updateProDepsBtnState();

    const roleBadge = $("#proTripRoleBadge");
    if (roleBadge) {
      if (!unified && !multi && active && active.role !== "owner") {
        roleBadge.textContent = `Compartilhado (${active.ownerName || "usuário"})`;
        roleBadge.hidden = false;
      } else {
        roleBadge.hidden = true;
      }
    }

    let s;
    const allSorted = allSortedOpt || getProSortedActivities();
    if (unified) {
      const u = getProUnifiedFilteredItems();
      s = u.filtered;
      core.renderUnifiedStatusBar?.($("#proGanttUnifiedBar"), u.allUnified, u.filtered, () => {
        renderProGantt();
        renderProTimeline();
      });
    } else {
      core.renderUnifiedStatusBar?.($("#proGanttUnifiedBar"), [], [], null);
      s = getProGanttRowsWithItemsOnly(allSorted);
    }
    // v133: foco "Hoje" — só os cartões que cruzam a janela escolhida
    const proTodayRange = proGanttMode === "gantt" ? window.MyPlanProAnnual?.getTodayFocusRange?.("pro") : null;
    if (proTodayRange) s = s.filter(a => (core.cardTouchesRange ? core.cardTouchesRange(a, proTodayRange.from, proTodayRange.to) : (a && a.start && (a.end || a.start) >= proTodayRange.from && a.start <= proTodayRange.to)));

    updateProZoomReadout();
    const annualWrap = $("#proAnnualWrap");
    wrap.hidden = proGanttMode !== "gantt";
    tlWrap.hidden = proGanttMode !== "timeline";
    if (annualWrap) annualWrap.hidden = proGanttMode !== "annual";
    if (proGanttMode === "annual") {
      if (annualWrap && window.MyPlanProAnnual?.render) {
        window.MyPlanProAnnual.render({
          scope: "pro",
          container: annualWrap,
          cards: core.annualCardsWithChecklist ? core.annualCardsWithChecklist(s) : s,
          state: core.getState(),
          projectTitle: core.getActiveTrip()?.name || core.getState()?.title || "Ziza",
          dateFrom: proDateFrom,
          dateTo: proDateTo,
          fitEvents: proGanttFitEvents,
          allTypes: getAllProTypes(),
          getTypeInfo: t => getProTypeInfo(t),
          fmtBR: core.fmtBR,
          esc: core.esc,
          onOpenCard: cid => {
            const raw = String(cid || "");
            if (raw.startsWith("chk::")) {
              const parentId = raw.split("::")[1];
              const parent = (s || []).find(x => x && x.id === parentId);
              if (parent && core.unifiedMetaMap?.get(parent)?.mode === "personal") return core.openModal(parentId);
              return openProCardModal(parentId);
            }
            return openProCardModal(cid);
          },
          onCreateAtDate: (isoDate, laneTypeId) => openProCardModal({ start: isoDate, end: isoDate, type: laneTypeId || undefined }),
          onToggleFitEvents: nextVal => {
            proGanttFitEvents = Boolean(nextVal);
            renderProGantt();
          },
          onSavePrefs: msg => core.save(msg),
          toast: core.toast,
          onAfterRender: () => decorateProDeps("annual", annualWrap, s)
        });
        decorateProDeps("annual", annualWrap, s);
      }
      return;
    }
    if (proGanttMode !== "gantt") return;

    const isWeekOnly = proGanttZoom < 22;
    g.classList.toggle("slim-rail", proGanttSlimRail);
    g.classList.toggle("zoom-week-only", isWeekOnly);
    g.classList.toggle("zoom-compact", !isWeekOnly && proGanttZoom <= 24);
    g.classList.toggle("zoom-micro", !isWeekOnly && proGanttZoom <= 18);

    if (!s.length) {
      g.style.gridTemplateColumns = "1fr";
      const unifEmpty = unified && core.ensureUnifiedSelection && core.getAllUnifiedTripEntries
        && core.ensureUnifiedSelection(core.getAllUnifiedTripEntries()).size === 0;
      g.innerHTML = unifEmpty
        ? `<div style="padding:28px;text-align:center"><p class="muted">${core.esc(tPro("gantt.noCardsMatch", null, "Nenhum cartão ou compromisso corresponde aos filtros selecionados."))}</p></div>`
        : ((allSorted.length > 0 || unified)
          ? `<div style="padding:28px;text-align:center"><p class="muted">${core.esc(tPro("gantt.noCardsMatch", null, "Nenhum cartão ou compromisso corresponde aos filtros selecionados."))}</p><button type="button" class="btn primary" id="btnProGanttResetFilter">${core.esc(tPro("common.clearFilters", null, "Limpar filtros"))}</button></div>`
          : `<div style="padding:28px;text-align:center"><p class="muted">${core.esc(tPro("gantt.noCardsYet", null, "Nenhum cartão cadastrado neste projeto ainda."))}</p><button type="button" class="btn primary" id="btnProGanttFirstCard">+ ${core.esc(tPro("gantt.createFirstCard", null, "Criar primeiro cartão"))}</button></div>`);
      if ($("#btnProGanttResetFilter")) {
        $("#btnProGanttResetFilter").onclick = () => resetProUnifiedFilters();
      }
      if ($("#btnProGanttFirstCard")) $("#btnProGanttFirstCard").onclick = () => openProCardModal();
      return;
    }

    const scale = core.buildGanttScale(core.ganttScaleRows ? core.ganttScaleRows(s) : s, proGanttZoom, window.innerWidth < 720, { fitToEvents: proGanttFitEvents, range: proTodayRange });
    const DW = scale.colW;
    const n = scale.nCols;
    const nameW = proGanttSlimRail ? 54 : (window.innerWidth < 720 ? 156 : (scale.isYearView && DW <= 18 ? 205 : 265));
    const todayISO = scale.todayISO;

    g.classList.toggle("zoom-year", Boolean(scale.isYearView));
    g.style.gridTemplateColumns = `${nameW}px repeat(${n}, ${DW}px)`;
    g.style.setProperty("--gantt-name-w", `${nameW}px`);
  g.style.setProperty("--gantt-col-w", `${DW}px`);
    g.dataset.unitDays = scale.isWeekOnly ? "7" : "1";
    g.dataset.colW = String(DW);

    let h = `<div class="g-corner">
      ${proGanttSlimRail ? "" : `<span>${core.esc(unified ? tPro("gantt.fullAgenda", null, "Agenda Completa") : tPro("gantt.cardsCol", null, "Cartões"))}</span>`}
      <button type="button" class="g-focus-btn${proGanttSlimRail ? " g-focus-only" : ""}" id="btnProGanttSlim" title="${proGanttSlimRail ? "Expand" : "Collapse"}">${proGanttSlimRail ? "⤢" : "⤡"}</button>
    </div>`;

    scale.monthSpans.forEach(ms => {
      h += `<div class="g-month-head ${ms.mOdd ? "m-odd" : "m-even"}${ms.isCentered ? " is-centered" : ""}" style="grid-column:${ms.startCol} / span ${ms.span};grid-row:1"><span class="g-month-label">${ms.label}</span></div>`;
    });

    if (scale.isWeekOnly) {
      scale.weekSpans.forEach(ws => {
        const wkTip = tPro("gantt.weekRange", { week: ws.week, start: core.fmtShortBR(ws.mondayISO), end: core.fmtShortBR(ws.sundayISO) }, `Semana ${ws.week} (${core.fmtShortBR(ws.mondayISO)}–${core.fmtShortBR(ws.sundayISO)})`);
        h += `<div class="g-week-head ${ws.wOdd ? "w-odd" : "w-even"} ${ws.isCurrentWeek ? "today" : ""}" style="grid-column:${ws.col};grid-row:2" data-date="${ws.mondayISO}" data-end-date="${ws.sundayISO}" title="${core.esc(wkTip)}">${ws.weekLabel}</div>`;
      });
    } else {
      scale.weekSpans.forEach(ws => {
        const wkTip = tPro("gantt.weekOfYear", { week: ws.week, year: ws.isoYear }, `Semana ${ws.week} de ${ws.isoYear}`);
        h += `<div class="g-week-head ${ws.wOdd ? "w-odd" : "w-even"} ${ws.isCurrentWeek ? "today" : ""}" style="grid-column:${ws.startCol} / span ${ws.span};grid-row:2" title="${core.esc(wkTip)}">${ws.weekLabel}</div>`;
      });
      const numStep = DW <= 24 ? 2 : 1;
      scale.dates.forEach((d, i) => {
        const cm = scale.colMeta[i];
        const hideNum = numStep > 1 && d.getDate() !== 1 && (i % numStep !== 0);
        h += `<div class="g-head ${cm.we ? "weekend" : ""} ${cm.wOdd ? "w-odd" : "w-even"} ${cm.mOdd ? "m-odd" : "m-even"} ${cm.wStart ? "w-start" : ""} ${cm.mStart ? "m-start" : ""} ${cm.isToday ? "today" : ""}${hideNum ? " day-hide-num" : ""}" style="grid-column:${i + 2};grid-row:3" data-date="${cm.iso}">
          <span>${core.WD[d.getDay()][0]}</span><b>${d.getDate()}</b>
        </div>`;
      });
    }

    const resetTypeOrderBtn = $("#btnProGanttResetTypeOrder");
    if (resetTypeOrderBtn) {
      const hasCustomOrder = Array.isArray(st.ganttTypeOrder) && st.ganttTypeOrder.length > 0;
      resetTypeOrderBtn.hidden = !(proGanttGroup === "type" && hasCustomOrder);
    }

    // Montar linhas com ou sem agrupamento (desativa agrupamento em modo unificado)
    const cols = getMergedColumns();
    const renderItems = [];
    if (!unified && proGanttGroup === "column") {
      cols.forEach(col => {
        const items = s.filter(a => a.columnId === col.id);
        if (!items.length) return;
        const gid = `col:${col.id}`;
        renderItems.push({ kind: "group", gid, label: col.title, count: items.length, color: col.color });
        if (!collapsedGanttGroups.has(gid)) items.forEach(a => renderItems.push({ kind: "card", a }));
      });
      const unlinkedItems = s.filter(a => !a.columnId || !cols.some(c => c.id === a.columnId));
      if (unlinkedItems.length) {
        const gid = "col:__none__";
        renderItems.push({ kind: "group", gid, label: tPro("gantt.noListGroup", null, "Sem lista (Gantt & Timeline)"), count: unlinkedItems.length, color: "#64748b" });
        if (!collapsedGanttGroups.has(gid)) unlinkedItems.forEach(a => renderItems.push({ kind: "card", a }));
      }
    } else if (!unified && proGanttGroup === "type") {
      const allTypesMap = getAllProTypes();
      const rawGroups = [];
      Object.values(allTypesMap).forEach(tp => {
        const items = s.filter(a => a.type === tp.id);
        if (!items.length) return;
        const earliest = items.reduce((m, a) => (a.start && a.start < m ? a.start : m), items[0].start || "9999-99-99");
        rawGroups.push({ tp, items, earliest });
      });
      rawGroups.sort((a, b) => a.earliest.localeCompare(b.earliest) || a.tp.short.localeCompare(b.tp.short));
      const customOrder = Array.isArray(st.ganttTypeOrder) && st.ganttTypeOrder.length ? st.ganttTypeOrder : null;
      if (customOrder) {
        const posMap = new Map(customOrder.map((id, i) => [id, i]));
        rawGroups.sort((a, b) => {
          const pa = posMap.has(a.tp.id) ? posMap.get(a.tp.id) : 9999;
          const pb = posMap.has(b.tp.id) ? posMap.get(b.tp.id) : 9999;
          return pa - pb || a.earliest.localeCompare(b.earliest) || a.tp.short.localeCompare(b.tp.short);
        });
      }
      const orderedTypeIds = rawGroups.map(gObj => gObj.tp.id);
      rawGroups.forEach((gObj, gIdx) => {
        const { tp, items } = gObj;
        const gid = `type:${tp.id}`;
        renderItems.push({
          kind: "group",
          gid,
          typeId: tp.id,
          typeIdx: gIdx,
          totalTypeGroups: orderedTypeIds.length,
          orderedTypeIds,
          label: tp.short,
          iconHtml: tp.iconHtml,
          count: items.length,
          color: tp.color || "#2563eb"
        });
        if (!collapsedGanttGroups.has(gid)) items.forEach(a => renderItems.push({ kind: "card", a }));
      });
    } else {
      s.forEach(a => renderItems.push({ kind: "card", a }));
    }

    // v199: "Itens como linhas" — cada item do checklist com data ganha uma linha com o nome, abaixo do cartão
    const chkRows = Boolean(core.isChecklistRowsOn?.() && core.getChecklistDeadlines);
    if (chkRows) {
      const expanded = [];
      renderItems.forEach(e => {
        expanded.push(e);
        if (e.kind === "card") core.getChecklistDeadlines(e.a).forEach(it => expanded.push({ kind: "item", a: e.a, it }));
      });
      renderItems.length = 0;
      renderItems.push(...expanded);
    } else if (core.isItemsOnlyCard) {
      // v200: cartão "só os itens" — sempre mostra os itens como linhas, mesmo com a opção geral desligada
      const expanded = [];
      renderItems.forEach(e => {
        expanded.push(e);
        if (e.kind === "card" && core.isItemsOnlyCard(e.a)) core.getChecklistDeadlines(e.a).forEach(it => expanded.push({ kind: "item", a: e.a, it }));
      });
      renderItems.length = 0;
      renderItems.push(...expanded);
    }
    const baseRow = scale.isWeekOnly ? 3 : 4;
    h += core.buildGanttColumnLayer(scale, n, baseRow, renderItems.length, iso => `Clique para criar cartão em ${core.fmtBR(iso)}`);
    renderItems.forEach((entry, rowIdx) => {
      const row = rowIdx + baseRow;
      if (entry.kind === "item") {
        const { a, it } = entry;
        const late = !it.done && it.end < todayISO;
        const linked = (a.subtasks || []).some(st => st && String(st.id) === it.id && st.linkedCardId);
        const lbl = `${it.text}`;
        h += `<div class="g-name g-item-name${it.done ? " is-done" : ""}" style="grid-column:1;grid-row:${row}" data-chk-open="${core.esc(a.id)}" title="${core.esc(`${it.text} — ${a.name || ""}`)}">
          <span class="g-item-ico" aria-hidden="true">${linked ? '<svg class="mp-ico" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>' : '<svg class="mp-ico" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m9 11 3 3L22 4"/></svg>'}</span>
          <div class="g-name-txt"><div class="g-name-title">${core.esc(lbl)}</div></div>
        </div>`;
        h += core.buildGanttRowBand(n, row, "is-item-row");
        const pos = scale.locateBar({ start: it.start, end: it.end });
        if (pos && pos.off >= 0 && pos.off < n) {
          h += `<div class="g-barcell" style="grid-column:${pos.off + 2};grid-row:${row}"><div class="g-event-wrap" style="left:3px"><button type="button" class="g-bar g-item-bar${it.isRange ? "" : " single-day"}${it.done ? " is-done" : ""}${late ? " is-overdue" : ""}" data-chk-open="${core.esc(a.id)}" data-umode="professional" style="width:${Math.max(10, pos.barW)}px" title="${core.esc(`${it.text} — ${a.name || ""}`)}"><span class="g-bar-txt">${pos.barW >= 60 ? core.esc(lbl) : ""}</span></button></div></div>`;
        }
        return;
      }
      if (entry.kind === "group") {
        const isCollapsed = collapsedGanttGroups.has(entry.gid);
        const reorderBtns = (entry.typeId && entry.totalTypeGroups > 1)
          ? `<span class="g-type-order-btns">
              <button type="button" class="icon-btn g-order-btn" data-ptype-move="${core.esc(entry.typeId)}:-1" ${entry.typeIdx === 0 ? "disabled" : ""} title="Mover tipo para cima (${core.esc(entry.label)})">▲</button>
              <button type="button" class="icon-btn g-order-btn" data-ptype-move="${core.esc(entry.typeId)}:1" ${entry.typeIdx === entry.totalTypeGroups - 1 ? "disabled" : ""} title="Mover tipo para baixo (${core.esc(entry.label)})">▼</button>
            </span>`
          : "";
        h += `<div class="g-group-corner" style="grid-column:1;grid-row:${row};border-left:3px solid ${core.esc(entry.color || "#2563eb")}" data-pgroup-toggle="${core.esc(entry.gid)}">
          <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${isCollapsed ? "▸" : "▾"} ${proGanttSlimRail ? "" : `${entry.iconHtml ? entry.iconHtml + " " : ""}${core.esc(entry.label)}`}</span>
          <span style="display:inline-flex;align-items:center;gap:3px;flex-shrink:0">${proGanttSlimRail ? "" : reorderBtns}<span class="pill" style="padding:1px 6px;font-size:0.68rem">${entry.count}</span></span>
        </div>`;
        h += `<div class="g-group-band" style="grid-column:2 / span ${n};grid-row:${row}">${proGanttSlimRail ? `<span style="display:inline-flex;align-items:center;gap:6px">${core.esc(entry.label)} ${reorderBtns}</span>` : ""}</div>`;
        return;
      }

      const a = entry.a;
      const meta = unified ? core.unifiedMetaMap?.get(a) : null;
      const conf = unified ? core.unifiedConflictMap?.get(a) : null;
      const umode = meta ? meta.mode : "professional";
      const info = meta ? core.getTypeInfoAny(a) : getProTypeInfo(a.type);
      const altCls = rowIdx % 2 ? "alt" : "";
      const finTxt = umode === "personal" ? (a.city || "") : formatProFinShort(a);
      const itemsOnly = Boolean(core.isItemsOnlyCard?.(a));
      const subParts = itemsOnly
        ? [tPro("gantt.itemsOnlySub", { n: core.getChecklistDeadlines(a).length }, `${core.getChecklistDeadlines(a).length} item(ns) com data`)]
        : [core.fmtShortBR(a.start)];
      if (a.startTime && !itemsOnly) subParts.push(a.startTime);
      if (umode !== "personal" && a.columnTitle) subParts.push(a.columnTitle);
      if (finTxt) subParts.push(finTxt);
      const cardParams = meta?.tripRef?.data?.params || core.getState()?.params;
      // v219 (M-02): no Pessoal o status é a.completed (ou a lista de concluídos)
      const done = umode === "personal" ? personalDone(a, cardParams) : isCardDone(a, cols, cardParams);
      const overdue = umode !== "personal" && !done && (a.end || a.start) < todayISO;
      const typeColStyle = info.isCustom && info.color ? `--t-color:${core.esc(info.color)};` : "";
      const rowStyleExtra = `${meta ? `--cal-color:${meta.calColor};` : ""}${typeColStyle}`;
      const badgeHtml = meta ? core.renderUnifiedCardSubBadges(a) : getCardTripBadgeHTML(a);
      const doneBtnHtml = (umode === "professional" && a.columnId)
        ? `<button type="button" class="g-done-btn${done ? " is-done" : ""}" data-gantt-done="${core.esc(a.id)}" title="${done ? "Reabrir tarefa" : "Marcar como concluída"}" aria-label="${done ? "Reabrir tarefa" : "Marcar como concluída"}"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></button>`
        : "";

      h += `<div class="g-name ${altCls}${meta ? " is-unified-row" : ""}${done ? " is-done" : ""}${itemsOnly ? " is-items-only" : ""}" style="grid-column:1;grid-row:${row};${rowStyleExtra}" data-id="${core.esc(a.id)}" data-umode="${umode}" title="${core.esc(conf ? `${a.name} — ${conf.summary}` : a.name)}">
        ${doneBtnHtml}
        <span class="g-type-dot ${info.cls}">${info.icon}</span>
        <div class="g-name-txt">
          <div class="g-name-title">${core.esc(a.name)}${conf ? " " : ""}</div>
          <div class="g-name-sub">${core.esc(subParts.join(" · "))} ${badgeHtml}</div>
        </div>
      </div>`;

      const pos = itemsOnly ? { off: -1, barW: 0 } : scale.locateBar(a);
      const len = itemsOnly ? 1 : core.days(a);
      const isMilestone = umode === "professional" && a.type === "Marco" && len === 1 && !scale.isWeekOnly;

      h += core.buildGanttRowBand(n, row, altCls);
      {
        const i = pos.off;
        let inner = "";
        if (i >= 0 && i < n) {
          const barW = isMilestone ? 24 : pos.barW;
          const insideTxt = isMilestone
            ? (info.icon || "◆")
            : (scale.isWeekOnly
              ? `${barW >= 14 ? info.icon : ""}`
              : (DW <= 20 && len === 1 ? info.icon : (len > 1 ? `${info.icon} ${len}d` : info.icon)));
          const progBar = (umode === "professional" && !isMilestone && a.progress > 0) ? `<span class="g-bar-prog" style="width:${a.progress}%"></span>` : "";
          const resizeHandle = !isMilestone && barW >= 18 ? `<span class="g-resize" data-resize="${core.esc(a.id)}" title="Arraste para ajustar duração"></span>` : "";
          const unifCls = meta ? core.getUnifiedBarExtraClasses(a) : "";
          inner = `<div class="g-event-wrap" style="left:3px">
            <div class="g-bar ${info.cls} ${len === 1 && !scale.isWeekOnly ? "single-day" : ""}${isMilestone ? " is-milestone" : ""}${overdue ? " is-overdue" : ""}${done ? " is-done" : ""}${unifCls}" data-id="${core.esc(a.id)}" data-umode="${umode}" style="width:${barW}px;${typeColStyle}" title="${core.esc(conf ? conf.summary : a.name)}">
              ${progBar}<span class="g-bar-txt">${insideTxt}</span>${resizeHandle}
            </div>
            ${buildProSummaryHTML(a, meta ? core.renderUnifiedCardSubBadges(a) : null)}
          </div>`;
          h += `<div class="g-barcell" style="grid-column:${i + 2};grid-row:${row}">${inner}</div>`;
        }
      }
      if (!chkRows && !itemsOnly) h += core.buildChecklistMarksHTML ? core.buildChecklistMarksHTML(a, scale, n, row, umode) : "";
    });

    g.innerHTML = h;
    core.bindChecklistMarks?.(g);
    core.bindGanttEmptyCellClick?.(g, wrap, iso => openProCardModal({ start: iso, end: iso }));

    const slimBtn = $("#btnProGanttSlim");
    if (slimBtn) {
      slimBtn.onclick = () => { proGanttSlimRail = !proGanttSlimRail; renderProGantt(); };
    }
    g.querySelectorAll("[data-pgroup-toggle]").forEach(el => {
      el.onclick = ev => {
        if (ev.target.closest("[data-ptype-move]")) return;
        const gid = el.dataset.pgroupToggle;
        if (collapsedGanttGroups.has(gid)) collapsedGanttGroups.delete(gid);
        else collapsedGanttGroups.add(gid);
        renderProGantt();
      };
    });
    g.querySelectorAll("[data-ptype-move]").forEach(btn => {
      btn.onclick = ev => {
        ev.stopPropagation();
        const [typeId, deltaStr] = btn.dataset.ptypeMove.split(":");
        const delta = parseInt(deltaStr, 10) || 0;
        const currentOrder = renderItems.find(it => it.kind === "group" && it.orderedTypeIds)?.orderedTypeIds || Object.keys(getAllProTypes());
        const fullOrder = [...new Set([...currentOrder, ...Object.keys(getAllProTypes())])];
        const idx = currentOrder.indexOf(typeId);
        const swapIdx = idx + delta;
        if (idx < 0 || swapIdx < 0 || swapIdx >= currentOrder.length) return;
        const otherTypeId = currentOrder[swapIdx];
        const fi1 = fullOrder.indexOf(typeId);
        const fi2 = fullOrder.indexOf(otherTypeId);
        if (fi1 >= 0 && fi2 >= 0) {
          fullOrder[fi1] = otherTypeId;
          fullOrder[fi2] = typeId;
          st.ganttTypeOrder = fullOrder;
          core.save("Ordem dos Tipos de Cartão no Gantt atualizada");
        }
      };
    });
    g.querySelectorAll("[data-gantt-done]").forEach(btn => {
      btn.onclick = ev => {
        ev.stopPropagation();
        toggleProCardDone(btn.dataset.ganttDone);
      };
    });
    const openTarget = el => {
      if (el.dataset.umode === "personal") core.openModal(el.dataset.id);
      else openProCardModal(el.dataset.id);
    };
    g.querySelectorAll(".g-name[data-id], .g-summary[data-id]").forEach(el => {
      el.onclick = ev => {
        if (ev.target.closest("[data-gantt-done]")) return;
        openTarget(el);
      };
    });
    g.querySelectorAll(".g-bar[data-id]").forEach(bindProGanttDrag);
    g.querySelectorAll(".g-resize").forEach(bindProGanttResize);
    decorateProGanttDeps(g, s);
  }

  function bindProGanttDrag(bar) {
    bar.onpointerdown = e => {
      if (e.target.closest("[data-resize]")) return;
      const openTarget = () => {
        if (bar.dataset.umode === "personal") core.openModal(bar.dataset.id);
        else openProCardModal(bar.dataset.id);
      };
      if (e.pointerType === "touch") {
        const x0 = e.clientX, y0 = e.clientY;
        bar.onpointerup = ev => {
          bar.onpointerup = null;
          if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 10) openTarget();
        };
        return;
      }
      e.preventDefault();
      bar.setPointerCapture(e.pointerId);
      const wrap = bar.closest(".g-event-wrap");
      const gridEl = bar.closest(".gantt");
      const colW = Number(gridEl?.dataset.colW) || proGanttZoom;
      const unitDays = Number(gridEl?.dataset.unitDays) || 1;
      const x0 = e.clientX;
      let dCols = 0;
      const tip = document.createElement("div");
      tip.className = "drag-tip";
      const ctx = findProCardContext(bar.dataset.id);
      const a = ctx?.activity;
      if (!a) return;

      bar.onpointermove = ev => {
        const dx = ev.clientX - x0;
        dCols = Math.round(dx / colW);
        const dd = dCols * unitDays;
        if (Math.abs(dx) > 4) {
          bar.classList.add("dragging");
          wrap.style.transform = `translateX(${dCols * colW}px)`;
          const ns = core.fmtISO(new Date(core.parseD(a.start).getTime() + dd * core.DAY + 3600e3));
          tip.textContent = `${core.fmtShortBR(ns)} (${dd > 0 ? "+" : ""}${dd}d)`;
          tip.style.left = `${ev.clientX + 12}px`;
          tip.style.top = `${ev.clientY - 28}px`;
          if (!tip.parentNode) document.body.appendChild(tip);
        }
      };

      bar.onpointerup = () => {
        bar.onpointermove = bar.onpointerup = null;
        bar.classList.remove("dragging");
        wrap.style.transform = "";
        tip.remove();
        const dd = dCols * unitDays;
        if (!dd) return openTarget();
        if (proFilterTripsOnly) return core.toast("Modo 'Apenas viagens' ativo — clique na barra para editar as datas de Ida/Volta do responsável.");
        if (ctx.trip?.role === "viewer") return core.toast("Projeto compartilhado somente para visualização.");
        a.start = core.fmtISO(new Date(core.parseD(a.start).getTime() + dd * core.DAY + 3600e3));
        a.end = core.fmtISO(new Date(core.parseD(a.end || a.start).getTime() + dd * core.DAY + 3600e3));
        core.saveTripRecord(ctx.trip, `"${a.name}" movido ${dd > 0 ? "+" : ""}${dd} dia(s)`);
      };
    };
  }

  function bindProGanttResize(handle) {
    handle.onpointerdown = e => {
      if (e.pointerType === "touch") return;
      e.stopPropagation();
      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      const bar = handle.closest(".g-bar");
      const gridEl = bar.closest(".gantt");
      const colW = Number(gridEl?.dataset.colW) || proGanttZoom;
      const unitDays = Number(gridEl?.dataset.unitDays) || 1;
      const ctx = findProCardContext(handle.dataset.resize);
      const a = ctx?.activity;
      if (!a) return;
      const x0 = e.clientX;
      const origLen = core.days(a);
      let dd = 0;

      handle.onpointermove = ev => {
        dd = Math.round((ev.clientX - x0) / colW) * unitDays;
        const newLen = Math.max(1, origLen + dd);
        const pxW = unitDays === 7 ? Math.max(24, Math.ceil(newLen / 7) * colW - 6) : Math.max(12, newLen * colW - 6);
        bar.style.width = `${pxW}px`;
      };
      handle.onpointerup = () => {
        handle.onpointermove = handle.onpointerup = null;
        const newLen = Math.max(1, origLen + dd);
        if (newLen === origLen) return;
        if (proFilterTripsOnly) {
          core.toast("Modo 'Apenas viagens' ativo — clique na barra para editar as datas de Ida/Volta do responsável.");
          return renderProGantt();
        }
        if (ctx.trip?.role === "viewer") {
          return renderProGantt();
        }
        a.end = core.fmtISO(new Date(core.parseD(a.start).getTime() + (newLen - 1) * core.DAY + 3600e3));
        core.saveTripRecord(ctx.trip, `"${a.name}": duração ajustada para ${newLen} dia(s)`);
      };
    };
  }

  function renderProTimeline(allSortedOpt) {
    const tl = $("#proTimelineWrap");
    if (!tl || proGanttMode !== "timeline") return;
    const unified = Boolean(core.getUnifiedState?.().unified);
    let s;
    if (unified) {
      const u = getProUnifiedFilteredItems();
      s = u.filtered;
      core.renderUnifiedStatusBar?.($("#proGanttUnifiedBar"), u.allUnified, u.filtered, () => {
        renderProGantt();
        renderProTimeline();
      });
    } else {
      core.renderUnifiedStatusBar?.($("#proGanttUnifiedBar"), [], [], null);
      s = getFilteredProGanttRows(allSortedOpt || getProSortedActivities());
    }
    if (!s.length) {
      const unifEmpty = unified && core.ensureUnifiedSelection && core.getAllUnifiedTripEntries
        && core.ensureUnifiedSelection(core.getAllUnifiedTripEntries()).size === 0;
      tl.innerHTML = unifEmpty
        ? `<p class="muted">Nenhuma agenda selecionada na Agenda Completa. Marque 1 ou mais agendas em <b>Agendas</b> acima.</p>`
        : `<p class="muted">Nenhum cartão ou compromisso encontrado com os filtros atuais.</p>`;
      return;
    }
    const monthHeads = window.MyPlanUtils?.withTimelineMonthHeads
      || ((list, _g, fn) => list.map(fn).join(""));
    tl.innerHTML = monthHeads(s, a => core.parseD(a.start), a => {
      const metaObj = unified ? core.unifiedMetaMap?.get(a) : null;
      const conf = unified ? core.unifiedConflictMap?.get(a) : null;
      const umode = metaObj ? metaObj.mode : "professional";
      const info = metaObj ? core.getTypeInfoAny(a) : getProTypeInfo(a.type);
      const d = core.parseD(a.start);
      const finTxt = umode === "personal" ? (a.city || "") : formatProFinShort(a);
      const attCount = Array.isArray(a.attachments) ? a.attachments.length : 0;
      const meta = [
        `${core.days(a)} dia(s)`,
        a.startTime ? `${a.startTime}` : "",
        umode !== "personal" && a.columnTitle ? `Lista: ${a.columnTitle}` : "",
        a.client ? `Cliente: ${a.client}` : "",
        a.location ? `${a.location}` : "",
        umode !== "personal" && a.progress > 0 ? `${a.progress}%` : "",
        finTxt,
        a.notes || "",
        conf ? `${conf.summary}` : ""
      ].filter(Boolean).join(" · ");
      const badgesHtml = metaObj ? core.renderUnifiedCardSubBadges(a) : getCardTripBadgeHTML(a);
      const tCol = info.isCustom && info.color ? `--t-color:${core.esc(info.color)};` : "";
      const unifStyle = `${metaObj ? `--cal-color:${metaObj.calColor};` : ""}${tCol}`;
      return `<div class="tl-item ${info.cls}${conf ? " has-conflict" : ""}" data-id="${core.esc(a.id)}" data-umode="${umode}" style="${unifStyle}">
        <div class="date-badge"><b>${d.getDate()}</b>${core.MON[d.getMonth()]}</div>
        <div class="tl-body">
          <div class="tl-top">
            <span class="tl-title">${info.icon} ${core.esc(a.name)} ${badgesHtml} ${attCount ? `<small class="muted"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48'/></svg> ${attCount}</small>` : ""}</span>
            <span class="chip ${info.cls}"${tCol ? ` style="${tCol}"` : ""}>${core.esc(info.short)}</span>
          </div>
          <div class="tl-meta">${core.WD[d.getDay()]} · ${core.fmtBR(a.start)}${core.days(a) > 1 ? ` até ${core.fmtBR(a.end)}` : ""}</div>
          <div class="tl-meta">${core.esc(meta)}</div>
          ${core.buildChecklistTimelineHTML ? core.buildChecklistTimelineHTML(a) : ""}
        </div>
      </div>`;
    });
    tl.querySelectorAll(".tl-item[data-id]").forEach(el => {
      el.onclick = () => {
        if (el.dataset.umode === "personal") core.openModal(el.dataset.id);
        else openProCardModal(el.dataset.id);
      };
    });
    decorateProDeps("timeline", tl, s);
  }

  /* ---------- 2B. MAPA DE EVENTOS & VIAGENS DOS RESPONSÁVEIS ---------- */
  const PRO_MENU_ITEMS = [
    { id: "pro-board",     tabId: "tab-pro-board",     label: "Quadro" },
    { id: "pro-agenda",    tabId: "tab-pro-agenda",    label: "Minha Agenda" },
    { id: "pro-gantt",     tabId: "tab-pro-gantt",     label: "Timeline" },
    { id: "pro-map",       tabId: "tab-pro-map",       label: "Mapa" },
    { id: "pro-travels",   tabId: "tab-pro-travels",   label: "Viagens" },
    { id: "pro-control",   tabId: "tab-pro-control",   label: "Controle" },
    { id: "pro-docs",      tabId: "tab-pro-docs",      label: "Documentos" },
    { id: "pro-dashboard", tabId: "tab-pro-dashboard", label: "Dashboard" },
    { id: "pro-finance",   tabId: "tab-pro-finance",   label: "Financeiro" },
    { id: "pro-table",     tabId: "tab-pro-table",     label: "Tabela" },
    { id: "pro-checklist", tabId: "tab-pro-checklist", label: "Checklist" },
    { id: "pro-hub",       tabId: "tab-pro-hub",       label: "Gestão" },
    { id: "pro-bizagi",    tabId: "tab-pro-bizagi",    label: "Bizagi Pro" },
    { id: "pro-mindmap",   tabId: "tab-pro-mindmap",   label: "Mapa Mental" },
    { id: "pro-reports",   tabId: "tab-pro-reports",   label: "Relatórios" }
  ];

  const PRO_DASH_WIDGETS = [
    { id: "kpisExecution", label: "KPIs de Execução & Prazos" },
    { id: "kpisFinance",   label: "KPIs Financeiros (Recebimentos, Despesas e Saldo)" },
    { id: "upcomingCard",  label: "Cartão: Próximos Compromissos & Prazos" },
    { id: "financeCard",   label: "Cartão: Resumo Financeiro & Agenda" },
    { id: "chartStage",    label: "Gráfico: Distribuição por Lista (Funil)" },
    { id: "chartType",     label: "Gráfico: Carga por Tipo & Categoria" },
    { id: "chartStatus",   label: "Gráfico Rosca: Status & Saúde dos Prazos" },
    { id: "chartAssignee", label: "Gráfico: Carga por Responsável & Viagens" },
    { id: "chartPriority", label: "Gráfico: Distribuição por Prioridade" },
    { id: "chartMonthly",  label: "Gráfico: Evolução Mensal de Entregas" }
  ];

  function getVisibleProMenus(stOpt = null) {
    const st = stOpt || core?.getState?.() || {};
    const cfg = st.params?.visibleMenus;
    const out = {};
    PRO_MENU_ITEMS.forEach(m => {
      out[m.id] = (cfg && typeof cfg === "object" && m.id in cfg) ? Boolean(cfg[m.id]) : true;
    });
    return out;
  }

  function getProDashWidgetsCfg(stOpt = null) {
    const st = stOpt || core?.getState?.() || {};
    const cfg = st.params?.dashWidgets;
    const out = {};
    PRO_DASH_WIDGETS.forEach(w => {
      out[w.id] = (cfg && typeof cfg === "object" && w.id in cfg) ? Boolean(cfg[w.id]) : true;
    });
    return out;
  }

  function getOrderedProMenus(stOpt = null) {
    const st = stOpt || core?.getState?.() || {};
    const appPrefs = core?.getAppearance?.() || {};
    const rawOrder = (Array.isArray(st.params?.menuOrder) && st.params.menuOrder.length)
      ? st.params.menuOrder
      : (Array.isArray(appPrefs?.professional?.menuOrder) ? appPrefs.professional.menuOrder : []);
    const byId = new Map(PRO_MENU_ITEMS.map(m => [m.id, m]));
    const ordered = [];
    rawOrder.forEach(id => {
      if (byId.has(id) && !ordered.some(x => x.id === id)) ordered.push(byId.get(id));
    });
    PRO_MENU_ITEMS.forEach((m, i) => {
      if (ordered.some(x => x.id === m.id)) return;
      // v156: menu novo entra ao lado do item que o antecede, não no fim
      const prev = i > 0 ? ordered.findIndex(x => x.id === PRO_MENU_ITEMS[i - 1].id) : -1;
      if (prev >= 0) ordered.splice(prev + 1, 0, m); else ordered.push(m);
    });
    return ordered;
  }

  function applyProVisibleMenusUI() {
    const nav = $("#tabsPro");
    const vis = getVisibleProMenus();
    const ordered = getOrderedProMenus();
    ordered.forEach(m => {
      const btn = document.getElementById(m.tabId);
      if (!btn) return;
      if (nav && btn.parentElement === nav) nav.appendChild(btn);
      btn.hidden = !vis[m.id];
    });
    const activeTab = document.querySelector("#tabsPro .tab.active");
    if (activeTab && activeTab.hidden) {
      const firstVis = ordered.find(m => vis[m.id]);
      core?.switchProView?.(firstVis ? firstVis.id : "pro-params");
    }
    const qtBtn = document.getElementById("tab-pro-qt-f39");
    if (qtBtn) {
      const u = window.FeriasApi?.getUser?.();
      const canQt = Boolean(window.FeriasApi?.isServer?.() && u?.isSuperAdmin === true && document.documentElement.getAttribute("data-mode") === "professional");
      if (nav && qtBtn.parentElement === nav) nav.appendChild(qtBtn);
      qtBtn.hidden = !canQt;
    }
  }

  let proMapRenderSeq = 0;
  let proMapInstance = null;
  let proMapCachedGroups = [];
  let proMapActiveGroupKey = "";
  let proMapActiveCardId = "";
  let proMapTableSort = { col: "start", dir: "asc" };
  let proMapExploded = true;
  let proMapMarkers = [];
  let proMapPolylines = [];
  let proMapZoomListener = null;
  let proMapZoomTimer = null;
  let proMapMarkerClass = null;
  let proMapExplodedPosByCardId = new Map();

  function updateProMapExplodeBtn(totalCards = 0) {
    const host = $("#proMapFloatControls");
    const btn = $("#btnProMapExplode");
    const badge = $("#proMapExplodeBadge");
    if (host) host.hidden = totalCards <= 0;
    if (!btn) return;
    btn.classList.toggle("is-exploded", proMapExploded);
    updateProMapResetPinsBtn();
    btn.setAttribute("aria-pressed", proMapExploded ? "true" : "false");
    const ico = $(".pro-map-explode-ico", btn);
    const lbl = $(".pro-map-explode-lbl", btn);
    if (ico) ico.textContent = proMapExploded ? "" : "";
    if (lbl) lbl.textContent = proMapExploded
      ? tPro("map.collapseMap", null, "Agrupar locais")
      : tPro("map.explodeMap", null, "Expandir mapa");
    btn.title = proMapExploded
      ? tPro("map.collapseMap", null, "Voltar ao modo agrupado por localidade")
      : tPro("map.explodeTitle", null, "Expandir e mostrar todas as missões separadas no mapa de uma só vez");
    if (badge) {
      badge.textContent = String(totalCards);
      badge.hidden = totalCards <= 0;
    }
  }

  // v120: posições manuais dos cartões no mapa (arrastar). Guardadas por projeto como
  // deslocamento em pixels a partir do ponto real do local, por isso continuam valendo com o zoom.
  function proMapPinStoreKey() { return `myplan-map-pins:${core.getActiveTrip?.()?.id || "local"}`; }
  function loadProMapPins() {
    try { const o = JSON.parse(localStorage.getItem(proMapPinStoreKey()) || "{}"); return o && typeof o === "object" ? o : {}; } catch { return {}; }
  }
  function saveProMapPin(cardId, dx, dy) {
    const pins = loadProMapPins();
    if (dx == null) delete pins[cardId]; else pins[cardId] = { dx: Math.round(dx), dy: Math.round(dy) };
    try { localStorage.setItem(proMapPinStoreKey(), JSON.stringify(pins)); } catch {}
    updateProMapResetPinsBtn();
  }
  function clearProMapPins() { try { localStorage.removeItem(proMapPinStoreKey()); } catch {} updateProMapResetPinsBtn(); }
  function applyProMapPins(items) {
    const pins = loadProMapPins();
    items.forEach(it => {
      const p = pins[it.card.id];
      if (!p || !isFinite(p.dx) || !isFinite(p.dy)) return;
      it.x = it.ax + p.dx; it.y = it.ay + p.dy;
      it.movedPx = Math.max(it.movedPx || 0, Math.hypot(p.dx, p.dy));
      it.manual = true;
    });
    return items;
  }
  function updateProMapResetPinsBtn() {
    const btn = document.getElementById("btnProMapResetPins");
    if (btn) btn.hidden = !proMapExploded || !Object.keys(loadProMapPins()).length;
  }
  /** Torna a pílula arrastável. onMove/onDrop recebem o deslocamento total (dx, dy) em pixels. */
  function makeProMapPillDraggable(btn, { onStart, onMove, onDrop }) {
    let sx = 0, sy = 0, dragging = false, pid = null;
    btn.style.touchAction = "none";
    btn.classList.add("is-draggable");
    btn.addEventListener("pointerdown", ev => {
      if (ev.button !== 0) return;
      ev.stopPropagation();
      sx = ev.clientX; sy = ev.clientY; dragging = false; pid = ev.pointerId;
      try { btn.setPointerCapture(pid); } catch {}
    });
    btn.addEventListener("pointermove", ev => {
      if (pid !== ev.pointerId) return;
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!dragging && Math.hypot(dx, dy) < 5) return;
      if (!dragging) { dragging = true; btn.classList.add("is-dragging"); onStart?.(); }
      ev.preventDefault(); ev.stopPropagation();
      onMove?.(dx, dy);
    });
    const end = ev => {
      if (pid !== ev.pointerId) return;
      pid = null;
      try { btn.releasePointerCapture(ev.pointerId); } catch {}
      if (!dragging) return;
      dragging = false;
      btn.classList.remove("is-dragging");
      btn.dataset.justDragged = "1";
      setTimeout(() => { delete btn.dataset.justDragged; }, 250);
      ev.stopPropagation();
      onDrop?.(ev.clientX - sx, ev.clientY - sy);
    };
    btn.addEventListener("pointerup", end);
    btn.addEventListener("pointercancel", end);
    btn.addEventListener("click", ev => { if (btn.dataset.justDragged) { ev.stopImmediatePropagation(); ev.preventDefault(); } }, true);
  }

  function clearProMapOverlays() {
    proMapMarkers.forEach(m => { try { m.map = null; } catch {} });
    proMapMarkers = [];
    proMapPolylines.forEach(p => { try { p.setMap(null); } catch {} });
    proMapPolylines = [];
    proMapExplodedPosByCardId.clear();
  }

  function latLngToWorldPx(lat, lng, zoom) {
    const scale = 256 * Math.pow(2, zoom);
    const x = ((lng + 180) / 360) * scale;
    const sinLat = Math.max(-0.9999, Math.min(0.9999, Math.sin((lat * Math.PI) / 180)));
    const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
    return { x, y };
  }

  function worldPxToLatLng(x, y, zoom) {
    const scale = 256 * Math.pow(2, zoom);
    const lng = (x / scale) * 360 - 180;
    const n = Math.PI - (2 * Math.PI * y) / scale;
    const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
    return {
      lat: Math.max(-85, Math.min(85, lat)),
      lng: ((lng + 540) % 360) - 180
    };
  }

  function createExplodedMissionInnerHTML(card, group, isMobile = false, maxCharsOpt = 0) {
    const asgList = getCardAssigneesList(card);
    const primaryAsg = asgList.find(e => e.travels) || asgList[0];
    const tagCol = primaryAsg ? colorForAssignee(primaryAsg.name).hex : (getProTypeInfo(card?.type).color || "#38bdf8");
    const maxLen = maxCharsOpt > 0 ? maxCharsOpt : (isMobile ? 14 : 22);
    const rawName = String(card?.name || "Sem título");
    const shortName = rawName.length > maxLen ? rawName.slice(0, Math.max(4, maxLen - 1)) + "…" : rawName;
    const dtChip = card?.start
      ? `<span class="pro-map-mission-dt">${core.esc(core.fmtShortBR(card.start))}</span>`
      : "";
    const dur = cardDurationDays(card);
    const dtFull = card?.start ? `${core.fmtBR(card.start)}${card.end && card.end !== card.start ? ` – ${core.fmtBR(card.end)}` : ""} (${dur}d)` : "Sem data";
    const asgStr = asgList.length ? ` · ${asgList.map(e => e.name).join(", ")}` : "";
    const tooltip = `${rawName} — ${group.cityLabel} · ${dtFull}${asgStr}`;
    return {
      tagCol,
      shortName,
      hasDt: Boolean(dtChip),
      tooltip,
      html: `<span class="pro-map-marker-txt">${core.esc(shortName)}</span>${dtChip}`
    };
  }

  function layoutExplodedPointsPx(groups, toAnchorPx, boundsBox = null, isMobile = false, maxColW = 0, opts = null) {
    const anchors = [];
    const items = [];
    if (!Array.isArray(groups) || !groups.length) return { anchors, items };

    const rawAnchors = groups.map((g, idx) => {
      const pt = toAnchorPx(g);
      return { g, ax: pt.x, ay: pt.y, idx };
    });

    // Caixa útil estrita onde todos os cartões das cidades visíveis devem caber
    let box = boundsBox ? {
      minX: boundsBox.minX,
      maxX: boundsBox.maxX,
      minY: boundsBox.minY,
      maxY: boundsBox.maxY
    } : null;
    if (!box) {
      const xs = rawAnchors.map(r => r.ax);
      const ys = rawAnchors.map(r => r.ay);
      box = {
        minX: Math.min(...xs) - (isMobile ? 170 : 340),
        maxX: Math.max(...xs) + (isMobile ? 170 : 340),
        minY: Math.min(...ys) - (isMobile ? 160 : 250),
        maxY: Math.max(...ys) + (isMobile ? 160 : 250)
      };
    }
    const usableW = Math.max(120, box.maxX - box.minX);
    const usableH = Math.max(120, box.maxY - box.minY);
    const hasGoogleControls = Boolean(opts && opts.hasGoogleControls);

    // Obstáculos fixos de controles flutuantes sobre o mapa (nunca cobrir botões)
    const uiObstacles = [];
    if (boundsBox) {
      // Botão "Agrupar mapa" no canto superior esquerdo
      uiObstacles.push({
        x1: box.minX - 6,
        y1: box.minY - 6,
        x2: box.minX + Math.min(usableW * 0.52, isMobile ? 148 : 178),
        y2: box.minY + (isMobile ? 40 : 44)
      });
      if (hasGoogleControls) {
        // Botão fullscreen (canto superior direito)
        uiObstacles.push({
          x1: box.maxX - 48,
          y1: box.minY - 6,
          x2: box.maxX + 6,
          y2: box.minY + 46
        });
        // Controles inferiores direitos (pegman / atalhos Google)
        uiObstacles.push({
          x1: box.maxX - 54,
          y1: box.maxY - 52,
          x2: box.maxX + 6,
          y2: box.maxY + 6
        });
      }
    }

    // Classifica cidades visíveis vs fora da área atual (ex.: quando o usuário dá zoom numa só cidade)
    const visMargin = 56;
    const isAnchorInBox = (ax, ay) => !boundsBox || (
      ax >= box.minX - visMargin && ax <= box.maxX + visMargin &&
      ay >= box.minY - visMargin && ay <= box.maxY + visMargin
    );

    // Calcula vetor direcional externo (para fora do centróide/vizinhos) por cidade:
    // ex. Rio aponta p/ Leste (oceano), Brasília p/ Oeste, Canoas p/ Sul — evita invadir outras cidades
    const outwardVecs = rawAnchors.map((a, i) => {
      let vx = 0, vy = 0;
      for (let j = 0; j < rawAnchors.length; j++) {
        if (i === j) continue;
        const b = rawAnchors[j];
        const dx = a.ax - b.ax;
        const dy = a.ay - b.ay;
        const d2 = dx * dx + dy * dy + 600;
        const w = 1 / Math.pow(d2, 0.75);
        vx += dx * w;
        vy += dy * w;
      }
      if (rawAnchors.length > 1) {
        const cx = (box.minX + box.maxX) / 2;
        const cy = (box.minY + box.maxY) / 2;
        vx += (a.ax - cx) * 0.00045;
        vy += (a.ay - cy) * 0.00025;
      } else {
        vx = isMobile ? 0 : 1;
        vy = isMobile ? -1 : 0;
      }
      const len = Math.hypot(vx, vy) || 1;
      return { ux: vx / len, uy: vy / len };
    });

    // Ordenação cronológica crescente obrigatória em cada cidade (sem data no final)
    const sortedByGroup = rawAnchors.map(({ g, ax, ay, idx }) => {
      const sortedCards = g.cards.slice().sort((a, b) => {
        const aHas = Boolean(a && a.start);
        const bHas = Boolean(b && b.start);
        if (aHas !== bHas) return aHas ? -1 : 1;
        if (aHas && bHas) {
          const cmp = String(a.start).localeCompare(String(b.start));
          if (cmp !== 0) return cmp;
        }
        return String(a?.name || "").localeCompare(String(b?.name || ""), "pt-BR");
      });
      const anchorRec = { group: g, ax, ay, hasSpread: true };
      anchors.push(anchorRec);
      return {
        group: g,
        anchorRec,
        ax,
        ay,
        idx,
        visible: isAnchorInBox(ax, ay),
        outward: outwardVecs[idx],
        cards: sortedCards
      };
    });

    const visibleGroups = sortedByGroup.filter(g => g.visible);
    const totalVisibleCards = visibleGroups.reduce((s, g) => s + g.cards.length, 0);

    // Funções geométricas auxiliares
    const rectsOverlap = (a, b, padX = 0, padY = 0) => (
      !(a.x2 + padX <= b.x1 || a.x1 >= b.x2 + padX || a.y2 + padY <= b.y1 || a.y1 >= b.y2 + padY)
    );

    const distPointToSeg = (px, py, x1, y1, x2, y2) => {
      const vx = x2 - x1;
      const vy = y2 - y1;
      const l2 = vx * vx + vy * vy;
      if (l2 < 1e-6) return { dist: Math.hypot(px - x1, py - y1), t: 0 };
      const t = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / l2));
      return { dist: Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy)), t };
    };

    const segsCross = (ax, ay, bx, by, cx, cy, dx, dy) => {
      const ccw = (p1x, p1y, p2x, p2y, p3x, p3y) => (p3y - p1y) * (p2x - p1x) > (p2y - p1y) * (p3x - p1x);
      return (ccw(ax, ay, cx, cy, dx, dy) !== ccw(bx, by, cx, cy, dx, dy)) &&
             (ccw(ax, ay, bx, by, cx, cy) !== ccw(ax, ay, bx, by, dx, dy));
    };

    // Níveis adaptativos de densidade: começam confortáveis e compactam suavemente
    // conforme a quantidade de cartões e o tamanho real da tela (desktop e celular).
    const desktopTiers = [
      { cardH: 30, gapY: 5, gapX: 9, padX: 9, fontSize: 11.6, dtFontSize: 10.0, maxChars: 22, minW: 122, maxW: 204, stem: 24, anchorR: 20 },
      { cardH: 26, gapY: 4, gapX: 7, padX: 8, fontSize: 10.8, dtFontSize: 9.4, maxChars: 19, minW: 108, maxW: 178, stem: 20, anchorR: 18 },
      { cardH: 23, gapY: 3, gapX: 6, padX: 7, fontSize: 10.1, dtFontSize: 8.8, maxChars: 16, minW: 96, maxW: 156, stem: 17, anchorR: 16 },
      { cardH: 20, gapY: 2.5, gapX: 5, padX: 6, fontSize: 9.4, dtFontSize: 8.3, maxChars: 14, minW: 84, maxW: 136, stem: 15, anchorR: 14 },
      { cardH: 18, gapY: 2, gapX: 4, padX: 5, fontSize: 8.8, dtFontSize: 7.8, maxChars: 12, minW: 74, maxW: 118, stem: 13, anchorR: 13 },
      { cardH: 16, gapY: 1.5, gapX: 3, padX: 4, fontSize: 8.2, dtFontSize: 7.3, maxChars: 10, minW: 64, maxW: 102, stem: 11, anchorR: 12 }
    ];
    const mobileTiers = [
      { cardH: 26, gapY: 4, gapX: 6, padX: 7, fontSize: 10.6, dtFontSize: 9.2, maxChars: 15, minW: 94, maxW: 156, stem: 16, anchorR: 15 },
      { cardH: 23, gapY: 3, gapX: 5, padX: 6, fontSize: 9.8, dtFontSize: 8.6, maxChars: 13, minW: 84, maxW: 136, stem: 14, anchorR: 14 },
      { cardH: 20, gapY: 2.5, gapX: 4, padX: 5, fontSize: 9.1, dtFontSize: 8.0, maxChars: 11, minW: 74, maxW: 116, stem: 12, anchorR: 13 },
      { cardH: 18, gapY: 2, gapX: 3.5, padX: 4.5, fontSize: 8.5, dtFontSize: 7.5, maxChars: 9, minW: 64, maxW: 100, stem: 11, anchorR: 12 },
      { cardH: 16, gapY: 1.5, gapX: 3, padX: 4, fontSize: 8.0, dtFontSize: 7.0, maxChars: 8, minW: 56, maxW: 86, stem: 10, anchorR: 11 },
      { cardH: 15, gapY: 1.5, gapX: 2.5, padX: 3.5, fontSize: 7.5, dtFontSize: 6.6, maxChars: 7, minW: 48, maxW: 76, stem: 9, anchorR: 10 }
    ];
    const tiers = (isMobile ? mobileTiers : desktopTiers).slice();

    // Se houver uma quantidade extrema de cartões numa tela muito pequena, cria um micro-nível extra proporcional
    if (totalVisibleCards > 0) {
      const last = tiers[tiers.length - 1];
      const estLastArea = totalVisibleCards * (last.minW + last.gapX) * (last.cardH + last.gapY);
      if (estLastArea > usableW * usableH * 0.68) {
        const s = Math.max(0.68, Math.sqrt((usableW * usableH * 0.56) / Math.max(1, estLastArea)));
        tiers.push({
          cardH: Math.max(12, Math.floor(last.cardH * s)),
          gapY: 1,
          gapX: 2,
          padX: 3,
          fontSize: Math.max(6.8, Number((last.fontSize * s).toFixed(1))),
          dtFontSize: Math.max(6.2, Number((last.dtFontSize * s).toFixed(1))),
          maxChars: Math.max(5, Math.floor(last.maxChars * s)),
          minW: Math.max(40, Math.floor(last.minW * s)),
          maxW: Math.max(54, Math.floor(last.maxW * s)),
          stem: 8,
          anchorR: 9
        });
      }
    }

    const buildGroupMetas = (grpRec, tier) => {
      const charW = tier.fontSize * 0.57;
      const dtW = tier.dtFontSize * 3.85 + 10;
      const capW = maxColW > 0 ? Math.min(tier.maxW, maxColW) : tier.maxW;
      const hardCapW = Math.min(capW, Math.max(44, Math.floor(usableW - 12)));
      const metas = grpRec.cards.map(card => {
        const meta = createExplodedMissionInnerHTML(card, grpRec.group, isMobile, tier.maxChars);
        const rawW = Math.ceil(meta.shortName.length * charW + tier.padX * 2 + 8 + (meta.hasDt ? dtW : 0));
        const estW = Math.min(hardCapW, Math.max(Math.min(tier.minW, hardCapW), rawW));
        return { card, meta, estW };
      });
      const pillW = Math.min(hardCapW, metas.reduce((m, x) => Math.max(m, x.estW), Math.min(tier.minW, hardCapW)));
      return { metas, pillW };
    };

    const buildBlockRects = (cx, cy, pillW, cardH, gapX, gapY, n, subCols) => {
      const rows = Math.ceil(n / subCols);
      const bw = subCols * pillW + Math.max(0, subCols - 1) * gapX;
      const bh = rows * cardH + Math.max(0, rows - 1) * gapY;
      const left0 = cx - bw / 2;
      const top0 = cy - bh / 2;
      const rects = [];
      for (let k = 0; k < n; k++) {
        const colIdx = Math.floor(k / rows);
        const rowIdx = k % rows;
        const x = left0 + colIdx * (pillW + gapX) + pillW / 2;
        const y = top0 + rowIdx * (cardH + gapY) + cardH / 2;
        rects.push({
          k,
          x,
          y,
          x1: x - pillW / 2,
          y1: y - cardH / 2,
          x2: x + pillW / 2,
          y2: y + cardH / 2
        });
      }
      return { bw, bh, rects };
    };

    const trySolveAtTier = (tier, tierIdx, allowIndividualFallback = false) => {
      // Zonas de exclusão de TODOS os pontos/pins de cidade visíveis (nenhum cartão pode ficar sobre nenhum local!)
      const anchorObstacles = visibleGroups.map(g => {
        const r = g.cards.length > 1 ? tier.anchorR : Math.max(10, tier.anchorR - 3);
        return {
          idx: g.idx,
          ax: g.ax,
          ay: g.ay,
          r,
          x1: g.ax - r,
          y1: g.ay - r,
          x2: g.ax + r,
          y2: g.ay + r
        };
      });

      const placedRects = [];
      const placedRays = [];
      const resultItems = [];

      const isRectFree = (r) => {
        if (r.x1 < box.minX - 0.5 || r.x2 > box.maxX + 0.5 || r.y1 < box.minY - 0.5 || r.y2 > box.maxY + 0.5) {
          return false;
        }
        for (let i = 0; i < uiObstacles.length; i++) {
          if (rectsOverlap(r, uiObstacles[i], 2, 2)) return false;
        }
        for (let i = 0; i < anchorObstacles.length; i++) {
          if (rectsOverlap(r, anchorObstacles[i], 2, 2)) return false;
        }
        for (let i = 0; i < placedRects.length; i++) {
          if (rectsOverlap(r, placedRects[i], tier.gapX, tier.gapY)) return false;
        }
        return true;
      };

      const scoreCandidate = (grpRec, cx, cy, rects, subCols) => {
        const dx = cx - grpRec.ax;
        const dy = cy - grpRec.ay;
        const dist = Math.hypot(dx, dy);
        let cost = dist * 1.05 + (subCols - 1) * 20;

        // Penalidade forte se a linha conectora passar sobre/muito perto de OUTRA cidade
        // ou se o bloco ficar mais próximo de outro local do que da própria cidade!
        for (let j = 0; j < visibleGroups.length; j++) {
          const other = visibleGroups[j];
          if (other.idx === grpRec.idx) continue;
          const seg = distPointToSeg(other.ax, other.ay, grpRec.ax, grpRec.ay, cx, cy);
          const clearDist = tier.anchorR + 18;
          if (seg.t > 0.04 && seg.dist < clearDist) {
            cost += 520 + (clearDist - seg.dist) * 14;
          }
          // Também testa contra cada cartão do bloco para não invadir o território de outra cidade
          const dOtherCenter = Math.hypot(cx - other.ax, cy - other.ay);
          if (dOtherCenter + 12 < dist) {
            cost += 220 + (dist - dOtherCenter) * 1.4;
          }
          for (let k = 0; k < rects.length; k++) {
            const rc = rects[k];
            const dCardOther = Math.hypot(rc.x - other.ax, rc.y - other.ay);
            const dCardOwn = Math.hypot(rc.x - grpRec.ax, rc.y - grpRec.ay);
            if (dCardOther < tier.anchorR + 14) {
              cost += 280;
            } else if (dCardOther + 16 < dCardOwn) {
              cost += 55 / Math.max(1, rects.length);
            }
          }
        }

        // Bônus por apontar no setor externo livre (para longe de cidades vizinhas)
        if (dist > 1) {
          const dot = (dx / dist) * grpRec.outward.ux + (dy / dist) * grpRec.outward.uy;
          cost += (1 - dot) * 42;
        }

        // Penaliza cruzamento de linhas com blocos já posicionados (reduz poluição visual)
        for (let r = 0; r < placedRays.length; r++) {
          const ray = placedRays[r];
          if (ray.idx === grpRec.idx) continue;
          if (segsCross(grpRec.ax, grpRec.ay, cx, cy, ray.x1, ray.y1, ray.x2, ray.y2)) {
            cost += 34;
          }
        }
        return cost;
      };

      const buildCandidatesForSize = (grpRec, bw, bh, anchorR) => {
        const loX = box.minX + bw / 2;
        const hiX = box.maxX - bw / 2;
        const loY = box.minY + bh / 2;
        const hiY = box.maxY - bh / 2;
        if (loX > hiX + 0.5 || loY > hiY + 0.5) return [];

        const seen = new Set();
        const cands = [];
        const add = (rawX, rawY) => {
          const x = Math.max(loX, Math.min(hiX, rawX));
          const y = Math.max(loY, Math.min(hiY, rawY));
          const key = `${Math.round(x / 4)}_${Math.round(y / 4)}`;
          if (seen.has(key)) return;
          seen.add(key);
          cands.push({ cx: x, cy: y });
        };

        // 1. Posições cardeais rentes à própria cidade (direita, esquerda, acima, abaixo)
        const offX = anchorR + tier.stem * 0.65 + bw / 2;
        const offY = anchorR + tier.stem * 0.65 + bh / 2;
        add(grpRec.ax + offX, grpRec.ay);
        add(grpRec.ax - offX, grpRec.ay);
        add(grpRec.ax, grpRec.ay - offY);
        add(grpRec.ax, grpRec.ay + offY);
        add(grpRec.ax + offX, grpRec.ay - bh * 0.35);
        add(grpRec.ax + offX, grpRec.ay + bh * 0.35);
        add(grpRec.ax - offX, grpRec.ay - bh * 0.35);
        add(grpRec.ax - offX, grpRec.ay + bh * 0.35);

        // 2. Anéis radiais em 16 direções partindo do vetor externo da cidade
        const baseAng = Math.atan2(grpRec.outward.uy, grpRec.outward.ux);
        const angleSteps = [0, 0.35, -0.35, 0.72, -0.72, 1.1, -1.1, 1.57, -1.57, 2.05, -2.05, 2.55, -2.55, Math.PI];
        const radialExtras = [0, 14, 34, 62, 98, 142];
        for (let ri = 0; ri < radialExtras.length; ri++) {
          const ex = radialExtras[ri];
          for (let ai = 0; ai < angleSteps.length; ai++) {
            const ang = baseAng + angleSteps[ai];
            const ca = Math.cos(ang);
            const sa = Math.sin(ang);
            const rx = Math.abs(ca) * (bw / 2 + anchorR + tier.stem * 0.5 + ex);
            const ry = Math.abs(sa) * (bh / 2 + anchorR + tier.stem * 0.5 + ex);
            add(grpRec.ax + (ca >= 0 ? rx : -rx), grpRec.ay + (sa >= 0 ? ry : -ry));
          }
        }

        // 3. Slots encostados nos limites de blocos já colocados (compactação precisa sem sobrepor)
        for (let p = 0; p < placedRects.length; p++) {
          const pr = placedRects[p];
          add(pr.x2 + tier.gapX + bw / 2 + 1, grpRec.ay);
          add(pr.x1 - tier.gapX - bw / 2 - 1, grpRec.ay);
          add(grpRec.ax, pr.y2 + tier.gapY + bh / 2 + 1);
          add(grpRec.ax, pr.y1 - tier.gapY - bh / 2 - 1);
        }

        // 4. Varredura em grade limpa por toda a área útil da tela (garante encontrar qualquer bolso livre)
        const colsG = isMobile ? 10 : 14;
        const rowsG = isMobile ? 10 : 12;
        for (let gx = 0; gx <= colsG; gx++) {
          const tx = loX + ((hiX - loX) * gx) / colsG;
          for (let gy = 0; gy <= rowsG; gy++) {
            const ty = loY + ((hiY - loY) * gy) / rowsG;
            add(tx, ty);
          }
        }
        return cands;
      };

      // Coloca cidades maiores/mais restritas primeiro para reservar espaço limpo
      const orderedVis = visibleGroups.slice().sort((a, b) => {
        if (b.cards.length !== a.cards.length) return b.cards.length - a.cards.length;
        return a.ax - b.ax;
      });

      for (let gi = 0; gi < orderedVis.length; gi++) {
        const grpRec = orderedVis[gi];
        const { metas, pillW } = buildGroupMetas(grpRec, tier);
        const n = metas.length;

        // Tenta bloco vertical coeso (1 coluna), ou 2/3 subcolunas compactas se a cidade tiver muitos cartões
        const subColOptions = [1];
        if (n >= 3) subColOptions.push(2);
        if (n >= 9) subColOptions.push(3);

        let bestPlacement = null;

        for (let si = 0; si < subColOptions.length; si++) {
          const subCols = subColOptions[si];
          const rows = Math.ceil(n / subCols);
          const bw = subCols * pillW + Math.max(0, subCols - 1) * tier.gapX;
          const bh = rows * tier.cardH + Math.max(0, rows - 1) * tier.gapY;
          if (bw > usableW + 0.5 || bh > usableH + 0.5) continue;

          const cands = buildCandidatesForSize(grpRec, bw, bh, tier.anchorR);
          for (let ci = 0; ci < cands.length; ci++) {
            const { cx, cy } = cands[ci];
            const built = buildBlockRects(cx, cy, pillW, tier.cardH, tier.gapX, tier.gapY, n, subCols);
            let ok = true;
            for (let k = 0; k < built.rects.length; k++) {
              if (!isRectFree(built.rects[k])) { ok = false; break; }
            }
            if (!ok) continue;
            const cost = scoreCandidate(grpRec, cx, cy, built.rects, subCols);
            if (!bestPlacement || cost < bestPlacement.cost) {
              bestPlacement = { cx, cy, subCols, rects: built.rects, cost };
            }
          }
          // Se 1 coluna já encontrou ótimo encaixe sem cruzar nenhuma outra cidade, não precisa quebrar em 2
          if (subCols === 1 && bestPlacement && bestPlacement.cost < 240) break;
        }

        if (bestPlacement) {
          bestPlacement.rects.forEach((rc, k) => {
            placedRects.push(rc);
            const m = metas[k];
            resultItems.push({
              card: m.card,
              group: grpRec.group,
              anchorRec: grpRec.anchorRec,
              meta: m.meta,
              ax: grpRec.ax,
              ay: grpRec.ay,
              x: rc.x,
              y: rc.y,
              w: pillW,
              h: tier.cardH,
              uniformW: pillW,
              fontSize: tier.fontSize,
              dtFontSize: tier.dtFontSize,
              padX: tier.padX,
              tier: tierIdx,
              side: rc.x >= grpRec.ax ? 1 : -1,
              isMulti: n > 1,
              movedPx: Math.hypot(rc.x - grpRec.ax, rc.y - grpRec.ay)
            });
          });
          placedRays.push({ idx: grpRec.idx, x1: grpRec.ax, y1: grpRec.ay, x2: bestPlacement.cx, y2: bestPlacement.cy });
          continue;
        }

        if (!allowIndividualFallback) {
          return null; // Tenta o próximo nível mais compacto
        }

        // Fallback individual (último nível): encaixa cada cartão individualmente nos bolsos livres
        // mantendo 0 sobreposição, 0 invasão de pin e 0 extrapolação da tela
        for (let k = 0; k < n; k++) {
          const m = metas[k];
          const w = m.estW;
          const h = tier.cardH;
          const cands = buildCandidatesForSize(grpRec, w, h, tier.anchorR);
          let bestOne = null;
          for (let ci = 0; ci < cands.length; ci++) {
            const { cx, cy } = cands[ci];
            const rc = { x: cx, y: cy, x1: cx - w / 2, y1: cy - h / 2, x2: cx + w / 2, y2: cy + h / 2 };
            if (!isRectFree(rc)) continue;
            const cost = scoreCandidate(grpRec, cx, cy, [rc], 1);
            if (!bestOne || cost < bestOne.cost) bestOne = { rc, cost };
          }
          if (!bestOne) {
            // Último recurso absoluto: posição de menor penalidade estritamente dentro da tela e fora dos pins
            const loX = box.minX + w / 2;
            const hiX = Math.max(loX, box.maxX - w / 2);
            const loY = box.minY + h / 2;
            const hiY = Math.max(loY, box.maxY - h / 2);
            const fx = Math.max(loX, Math.min(hiX, grpRec.ax + grpRec.outward.ux * (tier.anchorR + w / 2 + 6)));
            const fy = Math.max(loY, Math.min(hiY, grpRec.ay + grpRec.outward.uy * (tier.anchorR + h / 2 + 6) + k * (h + 2)));
            bestOne = {
              rc: {
                x: fx,
                y: Math.max(loY, Math.min(hiY, fy)),
                x1: fx - w / 2,
                y1: Math.max(loY, Math.min(hiY, fy)) - h / 2,
                x2: fx + w / 2,
                y2: Math.max(loY, Math.min(hiY, fy)) + h / 2
              }
            };
          }
          placedRects.push(bestOne.rc);
          resultItems.push({
            card: m.card,
            group: grpRec.group,
            anchorRec: grpRec.anchorRec,
            meta: m.meta,
            ax: grpRec.ax,
            ay: grpRec.ay,
            x: bestOne.rc.x,
            y: bestOne.rc.y,
            w,
            h,
            uniformW: w,
            fontSize: tier.fontSize,
            dtFontSize: tier.dtFontSize,
            padX: tier.padX,
            tier: tierIdx,
            side: bestOne.rc.x >= grpRec.ax ? 1 : -1,
            isMulti: n > 1,
            movedPx: Math.hypot(bestOne.rc.x - grpRec.ax, bestOne.rc.y - grpRec.ay)
          });
        }
      }

      // Cidades fora da janela visível mantêm sua coluna limpa junto à própria âncora off-screen
      sortedByGroup.filter(g => !g.visible).forEach(grpRec => {
        const { metas, pillW } = buildGroupMetas(grpRec, tier);
        const stepY = tier.cardH + tier.gapY;
        const colH = metas.length * tier.cardH + Math.max(0, metas.length - 1) * tier.gapY;
        const side = grpRec.outward.ux >= 0 ? 1 : -1;
        const cx = grpRec.ax + side * (tier.anchorR + tier.stem + pillW / 2);
        const topCenterY = grpRec.ay - colH / 2 + tier.cardH / 2;
        metas.forEach((m, idx) => {
          const y = topCenterY + idx * stepY;
          resultItems.push({
            card: m.card,
            group: grpRec.group,
            anchorRec: grpRec.anchorRec,
            meta: m.meta,
            ax: grpRec.ax,
            ay: grpRec.ay,
            x: cx,
            y,
            w: pillW,
            h: tier.cardH,
            uniformW: pillW,
            fontSize: tier.fontSize,
            dtFontSize: tier.dtFontSize,
            padX: tier.padX,
            tier: tierIdx,
            side,
            isMulti: metas.length > 1,
            movedPx: Math.hypot(cx - grpRec.ax, y - grpRec.ay)
          });
        });
      });

      return resultItems;
    };

    // Seleciona o nível mais espaçoso que garante 0 sobreposição e 0 extrapolação
    let solved = null;
    for (let t = 0; t < tiers.length; t++) {
      const attempt = trySolveAtTier(tiers[t], t, false);
      if (attempt) { solved = attempt; break; }
    }
    if (!solved) {
      solved = trySolveAtTier(tiers[tiers.length - 1], tiers.length - 1, true) || [];
    }

    solved.forEach(it => items.push(it));
    return { anchors, items };
  }

  function shortLocationCityName(rawLoc) {
    const clean = String(rawLoc || "").trim();
    if (!clean) return "Sem local";
    const parts = clean.split(",").map(s => s.trim()).filter(Boolean);
    const first = parts[0] || clean;
    if (parts.length >= 2 && parts[1].length <= 24 && !/brasil|brazil/i.test(parts[1])) {
      return `${first} (${parts[1]})`;
    }
    return first;
  }

  function cardDurationDays(a) {
    if (!a || !a.start) return 1;
    return Math.max(1, core.days(a));
  }

  async function resolveCardCoordinates(card) {
    if (card.locationLat != null && card.locationLng != null && isFinite(Number(card.locationLat)) && isFinite(Number(card.locationLng))) {
      return { lat: Number(card.locationLat), lng: Number(card.locationLng) };
    }
    const locStr = String(card.location || "").trim();
    if (!locStr) return null;
    if (window.FeriasMaps?.resolvePlaceStandard) {
      const res = await window.FeriasMaps.resolvePlaceStandard(locStr);
      if (res && isFinite(res.lat) && isFinite(res.lng)) {
        card.locationLat = res.lat;
        card.locationLng = res.lng;
        return { lat: res.lat, lng: res.lng };
      }
    }
    return null;
  }

  function clusterMapGroupsByProximity(rawGroups) {
    const sorted = rawGroups.slice().sort((a, b) => b.cards.length - a.cards.length);
    const clusters = [];
    const THRESHOLD_DEG = 0.14; // ~15 km — agrupa marcadores da mesma cidade/região sem sobrepor

    sorted.forEach(g => {
      const match = clusters.find(cl => Math.hypot(cl.lat - g.lat, cl.lng - g.lng) <= THRESHOLD_DEG);
      if (match) {
        g.cards.forEach(c => {
          if (!match.cards.some(x => x.id === c.id)) match.cards.push(c);
        });
      } else {
        const city = shortLocationCityName(g.label);
        clusters.push({
          key: `cl_${clusters.length}_${g.lat.toFixed(3)}_${g.lng.toFixed(3)}`,
          lat: g.lat,
          lng: g.lng,
          label: g.label,
          cityLabel: city,
          cards: [...g.cards]
        });
      }
    });

    // Segunda passagem: se dois clusters distintos ficarem próximos visualmente, calcula offset radial (spiderfy suave) para nunca colidir
    for (let i = 0; i < clusters.length; i++) {
      for (let j = i + 1; j < clusters.length; j++) {
        const A = clusters[i], B = clusters[j];
        const dist = Math.hypot(A.lat - B.lat, A.lng - B.lng);
        if (dist > 0 && dist < 0.45) {
          const angle = Math.atan2(B.lat - A.lat, B.lng - A.lng) || (j * 1.1);
          const push = (0.45 - dist) * 0.5;
          B.displayLat = (B.displayLat ?? B.lat) + Math.sin(angle) * push;
          B.displayLng = (B.displayLng ?? B.lng) + Math.cos(angle) * push;
        }
      }
    }
    clusters.forEach(cl => {
      if (cl.displayLat == null) cl.displayLat = cl.lat;
      if (cl.displayLng == null) cl.displayLng = cl.lng;
    });
    return clusters;
  }

  function closeProMapInspector() {
    proMapActiveGroupKey = "";
    proMapActiveCardId = "";
    const insp = $("#proMapInspector");
    const back = $("#proMapInspectorBackdrop");
    if (insp) { insp.hidden = true; insp.innerHTML = ""; }
    if (back) back.hidden = true;
    document.querySelectorAll(".pro-map-marker-pill.is-active, .pro-map-hub-node.is-active").forEach(el => el.classList.remove("is-active"));
    document.querySelectorAll("#proMapTripsTable tr.is-active, #proMapTripsMobileCards .m-card.is-active").forEach(el => el.classList.remove("is-active"));
  }

  function syncActiveMapHighlights() {
    document.querySelectorAll("[data-map-group-key]").forEach(el => {
      const match = el.dataset.mapGroupKey === proMapActiveGroupKey && (!proMapExploded || !proMapActiveCardId);
      el.classList.toggle("is-active", match);
    });
    document.querySelectorAll("[data-map-card-id]").forEach(el => {
      el.classList.toggle("is-active", el.dataset.mapCardId === proMapActiveCardId);
    });
    document.querySelectorAll("[data-map-row-card]").forEach(el => {
      el.classList.toggle("is-active", el.dataset.mapRowCard === proMapActiveCardId);
    });
  }

  function buildCardSummaryDetailHTML(c, groupOpt = null) {
    const cols = getMergedColumns();
    const info = getProTypeInfo(c.type);
    const done = isCardDone(c, cols);
    const dur = cardDurationDays(c);
    const periodStr = c.start
      ? `${core.fmtBR(c.start)}${c.end && c.end !== c.start ? ` – ${core.fmtBR(c.end)}` : ""} (${dur}${tPro("common.daysShort", null, "d")})`
      : tPro("common.noDate", null, "Sem data");
    const asgBadges = renderAssigneeBadgesHTML(c) || `<span class="muted small">${core.esc(tPro("common.noAssignee", null, "Sem responsável"))}</span>`;
    const colTitle = cols.find(col => col.id === c.columnId)?.title || c.columnTitle || tPro("common.noList", null, "Sem lista");
    const typeColStyle = info.isCustom && info.color ? ` style="--t-color:${core.esc(info.color)}"` : "";
    const backBtn = (groupOpt && groupOpt.cards.length > 1)
      ? `<button type="button" class="btn ghost small" id="btnProMapInspBack">← ${core.esc(groupOpt.cityLabel)} (${groupOpt.cards.length})</button>`
      : "";

    return `
      <div class="pro-map-insp-drag" aria-hidden="true"></div>
      <div class="pro-map-insp-head">
        <div style="min-width:0;flex:1">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px">
            <span class="chip ${info.cls}"${typeColStyle}>${info.icon} ${core.esc(info.short)}</span>
            <span class="pill ${done ? "ok" : ""}">${done ? `✓ ${core.esc(tPro("filters.done", null, "Concluído"))}` : `${core.esc(colTitle)} (${c.progress || 0}%)`}</span>
            ${c.priority ? `<span class="pill">${core.esc(c.priority)}</span>` : ""}
          </div>
          <h3 class="pro-map-insp-title">${core.esc(c.name)}</h3>
        </div>
        <button type="button" class="icon-btn" id="btnProMapInspClose" aria-label="${core.esc(tPro("common.close", null, "Fechar"))}"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
      </div>
      <div class="pro-map-insp-body">
        <div class="pro-map-insp-row">
          <span class="pro-map-insp-lbl">${core.esc(tPro("filters.location", null, "Local"))}</span>
          <strong>${core.esc(c.location || groupOpt?.label || "—")}</strong>
        </div>
        <div class="pro-map-insp-row">
          <span class="pro-map-insp-lbl">${core.esc(tPro("common.date", null, "Período"))}</span>
          <strong>${core.esc(periodStr)}${c.startTime ? ` · ${core.esc(c.startTime)}${c.endTime ? `–${core.esc(c.endTime)}` : ""}` : ""}</strong>
        </div>
        <div class="pro-map-insp-row">
          <span class="pro-map-insp-lbl">${core.esc(tPro("filters.assignee", null, "Responsável"))}</span>
          <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:2px">${asgBadges}</div>
        </div>
        ${c.client ? `<div class="pro-map-insp-row"><span class="pro-map-insp-lbl">${core.esc(tPro("filters.clientAccount", null, "Cliente / Conta"))}</span><span>${core.esc(c.client)}</span></div>` : ""}
        ${c.meetingLink ? `<div class="pro-map-insp-row"><span class="pro-map-insp-lbl">Link</span><a href="${core.esc(c.meetingLink)}" target="_blank" rel="noopener" style="color:var(--accent2);word-break:break-all">${core.esc(c.meetingLink)} </a></div>` : ""}
        ${c.notes ? `<div class="pro-map-insp-row"><span class="pro-map-insp-lbl">${core.esc(tPro("common.notes", null, "Notas"))}</span><span class="muted small">${core.esc(c.notes)}</span></div>` : ""}
      </div>
      <div class="pro-map-insp-foot">
        ${backBtn}
        <button type="button" class="btn primary small" id="btnProMapInspEdit" style="margin-left:auto">${core.esc(tPro("common.edit", null, "Editar"))}</button>
      </div>
    `;
  }

  function buildClusterListInspectorHTML(group) {
    const cols = getMergedColumns();
    const totalDays = group.cards.reduce((s, c) => s + cardDurationDays(c), 0);
    const itemsHtml = group.cards.map(c => {
      const info = getProTypeInfo(c.type);
      const done = isCardDone(c, cols);
      const dur = cardDurationDays(c);
      const dtStr = c.start ? `${core.fmtShortBR(c.start)}${c.end && c.end !== c.start ? `–${core.fmtShortBR(c.end)}` : ""} (${dur}${tPro("common.daysShort", null, "d")})` : tPro("common.noDate", null, "Sem data");
      const asgBadges = renderAssigneeBadgesHTML(c);
      const typeColStyle = info.isCustom && info.color ? ` style="--t-color:${core.esc(info.color)}"` : "";
      return `<div class="pro-map-cluster-item" data-insp-pick-card="${core.esc(c.id)}">
        <div class="pro-map-cluster-item-top">
          <span class="chip ${info.cls}"${typeColStyle}>${info.icon} ${core.esc(info.short)}</span>
          <span class="muted small">${core.esc(dtStr)}</span>
          <span class="pill ${done ? "ok" : ""}" style="margin-left:auto;font-size:0.66rem">${done ? "✓ 100%" : `${c.progress || 0}%`}</span>
        </div>
        <strong class="pro-map-cluster-item-title">${core.esc(c.name)}</strong>
        ${asgBadges ? `<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:3px">${asgBadges}</div>` : ""}
      </div>`;
    }).join("");

    return `
      <div class="pro-map-insp-drag" aria-hidden="true"></div>
      <div class="pro-map-insp-head">
        <div style="min-width:0;flex:1">
          <span class="pill" style="margin-bottom:4px">${core.esc(tPro("map.groupSummary", { cards: group.cards.length, days: totalDays }, `${group.cards.length} cartões · ${totalDays} dia(s)`))}</span>
          <h3 class="pro-map-insp-title">${core.esc(group.cityLabel)}</h3>
          <div class="muted small" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${core.esc(group.label)}</div>
        </div>
        <button type="button" class="icon-btn" id="btnProMapInspClose" aria-label="${core.esc(tPro("common.close", null, "Fechar"))}"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
      </div>
      <div class="pro-map-cluster-list">
        ${itemsHtml}
      </div>
    `;
  }

  function openProMapInspector({ group = null, card = null, panMap = true } = {}) {
    const insp = $("#proMapInspector");
    const back = $("#proMapInspectorBackdrop");
    if (!insp) return;

    const resolvedGroup = group || (card ? proMapCachedGroups.find(g => g.cards.some(x => x.id === card.id)) : null);
    proMapActiveGroupKey = resolvedGroup?.key || "";
    proMapActiveCardId = card ? card.id : (resolvedGroup?.cards.length === 1 ? resolvedGroup.cards[0].id : "");

    if (panMap && resolvedGroup && proMapInstance) {
      try {
        const explodedPos = (proMapExploded && card) ? proMapExplodedPosByCardId.get(card.id) : null;
        const targetPos = explodedPos || { lat: resolvedGroup.displayLat ?? resolvedGroup.lat, lng: resolvedGroup.displayLng ?? resolvedGroup.lng };
        proMapInstance.panTo(targetPos);
        if (!proMapExploded && (proMapInstance.getZoom?.() || 5) < 7) proMapInstance.setZoom(8);
      } catch {}
    }

    const targetCard = card || (resolvedGroup && resolvedGroup.cards.length === 1 ? resolvedGroup.cards[0] : null);
    if (targetCard) {
      insp.innerHTML = buildCardSummaryDetailHTML(targetCard, resolvedGroup);
    } else if (resolvedGroup) {
      insp.innerHTML = buildClusterListInspectorHTML(resolvedGroup);
    } else {
      return closeProMapInspector();
    }

    insp.hidden = false;
    if (back) back.hidden = window.innerWidth >= 768;
    syncActiveMapHighlights();

    const closeBtn = $("#btnProMapInspClose", insp);
    if (closeBtn) closeBtn.onclick = closeProMapInspector;
    if (back) back.onclick = closeProMapInspector;

    const editBtn = $("#btnProMapInspEdit", insp);
    if (editBtn && targetCard) {
      editBtn.onclick = () => openProCardModal(targetCard.id);
    }
    const backListBtn = $("#btnProMapInspBack", insp);
    if (backListBtn && resolvedGroup) {
      backListBtn.onclick = () => openProMapInspector({ group: resolvedGroup, card: null, panMap: false });
    }
    insp.querySelectorAll("[data-insp-pick-card]").forEach(el => {
      el.onclick = () => {
        const picked = resolvedGroup?.cards.find(x => x.id === el.dataset.inspPickCard);
        if (picked) openProMapInspector({ group: resolvedGroup, card: picked, panMap: false });
      };
    });
  }

  function createClusterMarkerInnerHTML(g) {
    const count = g.cards.length;
    const firstCard = g.cards[0];
    const asgList = getCardAssigneesList(firstCard);
    const primaryAsg = asgList.find(e => e.travels) || asgList[0];
    const tagCol = primaryAsg ? colorForAssignee(primaryAsg.name).hex : (getProTypeInfo(firstCard?.type).color || "#38bdf8");
    const isSingle = count === 1;
    const mainTxt = isSingle
      ? `${g.cityLabel} · ${firstCard.name.length > 22 ? firstCard.name.slice(0, 21) + "…" : firstCard.name}`
      : `${g.cityLabel}`;
    const countBadge = count > 1
      ? `<span class="pro-map-marker-count">${count}</span>`
      : "";
    return {
      tagCol,
      html: `<span class="pro-map-marker-pin"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z'/><circle cx='12' cy='10' r='3'/></svg></span><span class="pro-map-marker-txt">${core.esc(mainTxt)}</span>${countBadge}`
    };
  }

  const PRO_MAP_CITY_PALETTE = [
    "#2563eb", // Azul Royal
    "#10b981", // Esmeralda
    "#f59e0b", // Âmbar / Laranja
    "#8b5cf6", // Roxo
    "#ec4899", // Rosa / Magenta
    "#06b6d4", // Ciano / Teal
    "#4f46e5", // Índigo
    "#ef4444", // Vermelho Coral
    "#65a30d", // Verde-Oliva
    "#e11d48", // Carmesim
    "#0284c7", // Azul Celeste
    "#9333ea"  // Violeta
  ];

  function assignProMapCityColors(groups) {
    const usedSlots = new Set();
    const byKey = new Map();
    (groups || []).forEach(g => {
      const k = String(g.cityLabel || g.label || g.key || "")
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
      if (byKey.has(k)) {
        g.cityColor = byKey.get(k);
        return;
      }
      let hash = 0;
      for (let i = 0; i < k.length; i++) hash = ((hash * 31) + k.charCodeAt(i)) >>> 0;
      let slot = hash % PRO_MAP_CITY_PALETTE.length;
      for (let probe = 0; probe < PRO_MAP_CITY_PALETTE.length; probe++) {
        const cand = (slot + probe) % PRO_MAP_CITY_PALETTE.length;
        if (!usedSlots.has(cand)) { slot = cand; break; }
      }
      usedSlots.add(slot);
      const col = PRO_MAP_CITY_PALETTE[slot];
      byKey.set(k, col);
      g.cityColor = col;
    });
    return groups;
  }

  function renderProMapFallbackSvg(canvas, groups) {
    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    const bg = isLight ? "#e2e8f0" : "#0b1325";
    const gridCol = isLight ? "rgba(15,23,42,0.08)" : "rgba(148,163,184,0.1)";
    const isMobile = window.innerWidth < 768;
    if (!groups.length) {
      canvas.innerHTML = `<div style="height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center;gap:8px">
        <strong>${core.esc(tPro("map.noLocationTitle", null, "Nenhum cartão com local para exibir neste filtro"))}</strong>
        <span class="muted small">${core.esc(tPro("map.noLocationHint", null, "Preencha o campo Local nos cartões para visualizá-los no mapa e no dashboard analítico abaixo."))}</span>
      </div>`;
      return;
    }
    const lats = groups.map(g => (proMapExploded ? g.lat : (g.displayLat ?? g.lat)));
    const lngs = groups.map(g => (proMapExploded ? g.lng : (g.displayLng ?? g.lng)));
    let minLat = Math.min(...lats) - 2.5, maxLat = Math.max(...lats) + 2.5;
    let minLng = Math.min(...lngs) - 3.5, maxLng = Math.max(...lngs) + 3.5;
    if (maxLat - minLat < 4) { minLat -= 2; maxLat += 2; }
    if (maxLng - minLng < 5) { minLng -= 2.5; maxLng += 2.5; }

    const rect = canvas.getBoundingClientRect();
    const W = Math.max(320, Math.round(rect.width || canvas.clientWidth || 720));
    const H = Math.max(300, Math.round(rect.height || canvas.clientHeight || 420));

    if (proMapExploded) {
      const padX = Math.max(44, Math.round(W * 0.14));
      const padYTop = Math.max(58, Math.round(H * 0.16));
      const padYBot = Math.max(40, Math.round(H * 0.14));
      const usableW = Math.max(120, W - padX * 2);
      const usableH = Math.max(120, H - padYTop - padYBot);

      const { anchors, items } = layoutExplodedPointsPx(
        groups,
        g => ({
          x: padX + ((g.lng - minLng) / (maxLng - minLng)) * usableW,
          y: padYTop + (1 - (g.lat - minLat) / (maxLat - minLat)) * usableH
        }),
        { minX: 6, maxX: W - 6, minY: 6, maxY: H - 6, vw: W, vh: H },
        isMobile,
        Math.max(90, Math.floor(W - (isMobile ? 20 : 32))),
        { hasGoogleControls: false }
      );
      applyProMapPins(items);

      const linesSvg = items
        .map(it => `<line data-line-card="${core.esc(it.card.id)}"${(it.movedPx > 4 || it.group.cards.length > 1 || it.manual) ? "" : " visibility=\"hidden\""} x1="${it.ax.toFixed(1)}" y1="${it.ay.toFixed(1)}" x2="${it.x.toFixed(1)}" y2="${it.y.toFixed(1)}" stroke="${core.esc(it.group.cityColor || it.meta.tagCol)}" stroke-width="1.8" stroke-opacity="0.72" stroke-dasharray="4 3" />`)
        .join("");

      const hubsHtml = anchors
        .filter(anc => anc.hasSpread)
        .map(anc => {
          const g = anc.group;
          const isAct = g.key === proMapActiveGroupKey && !proMapActiveCardId ? " is-active" : "";
          return `<button type="button" class="pro-map-hub-node${isAct}" data-map-group-key="${core.esc(g.key)}" style="--tag-c:${core.esc(g.cityColor || "#2563eb")};position:absolute;left:${anc.ax.toFixed(1)}px;top:${anc.ay.toFixed(1)}px;transform:translate(-50%,-50%);z-index:4" title="${core.esc(g.cityLabel)} — ${g.cards.length} ${g.cards.length === 1 ? "missão" : "missões"}">${g.cards.length > 1 ? g.cards.length : ""}</button>`;
        }).join("");

      const pillsHtml = items.map(it => {
        const isAct = it.card.id === proMapActiveCardId ? " is-active" : "";
        const cCol = it.group.cityColor || it.meta.tagCol;
        const sizeCss = [
          it.w ? `width:${it.w}px;max-width:${it.w}px;` : "",
          it.h ? `height:${it.h}px;` : "",
          it.padX != null ? `padding:0 ${it.padX}px;` : "",
          it.fontSize ? `font-size:${it.fontSize}px;` : "",
          it.dtFontSize ? `--dt-fs:${it.dtFontSize}px;` : ""
        ].join("");
        return `<div class="pro-map-tag-group pro-map-tag-group--svg-exploded" data-pill-card="${core.esc(it.card.id)}" data-ax="${it.ax.toFixed(1)}" data-ay="${it.ay.toFixed(1)}" data-x="${it.x.toFixed(1)}" data-y="${it.y.toFixed(1)}" style="position:absolute;left:${it.x.toFixed(1)}px;top:${it.y.toFixed(1)}px;transform:translate(-50%,-50%);z-index:${isAct ? 9 : 6}">
          <button type="button" class="pro-map-marker-pill pro-map-marker-pill--mission${isAct}" data-map-card-id="${core.esc(it.card.id)}" style="--tag-c:${core.esc(cCol)};${sizeCss}" title="${core.esc(it.meta.tooltip)}">
            ${it.meta.html}
          </button>
        </div>`;
      }).join("");

      canvas.innerHTML = `<div style="position:relative;width:100%;height:100%;background:${bg};background-image:linear-gradient(${gridCol} 1px, transparent 1px),linear-gradient(90deg, ${gridCol} 1px, transparent 1px);background-size:44px 44px;overflow:hidden">
        <svg class="pro-map-spider-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${linesSvg}</svg>
        ${hubsHtml}
        ${pillsHtml}
      </div>`;

      canvas.querySelectorAll("[data-map-group-key]").forEach(btn => {
        btn.onclick = (ev) => {
          ev.stopPropagation();
          const grp = proMapCachedGroups.find(x => x.key === btn.dataset.mapGroupKey);
          if (grp) openProMapInspector({ group: grp, card: grp.cards.length === 1 ? grp.cards[0] : null, panMap: false });
        };
      });
      canvas.querySelectorAll("[data-map-card-id]").forEach(btn => {
        btn.onclick = (ev) => {
          ev.stopPropagation();
          const cid = btn.dataset.mapCardId;
          const grp = proMapCachedGroups.find(x => x.cards.some(c => c.id === cid));
          const crd = grp?.cards.find(c => c.id === cid);
          if (grp && crd) openProMapInspector({ group: grp, card: crd, panMap: false });
        };
        // v120: arrastar a pílula do cartão
        const wrap = btn.closest("[data-pill-card]");
        if (!wrap) return;
        const cid = wrap.dataset.pillCard;
        const ax = Number(wrap.dataset.ax), ay = Number(wrap.dataset.ay);
        const x0 = Number(wrap.dataset.x), y0 = Number(wrap.dataset.y);
        const ln = canvas.querySelector(`line[data-line-card="${CSS.escape(cid)}"]`);
        const clampX = v => Math.max(6, Math.min(W - 6, v)), clampY = v => Math.max(6, Math.min(H - 6, v));
        makeProMapPillDraggable(btn, {
          onStart: () => { wrap.style.zIndex = "12"; },
          onMove: (dx, dy) => {
            const nx = clampX(x0 + dx), ny = clampY(y0 + dy);
            wrap.style.left = `${nx}px`; wrap.style.top = `${ny}px`;
            if (ln) { ln.setAttribute("x2", nx.toFixed(1)); ln.setAttribute("y2", ny.toFixed(1)); ln.removeAttribute("visibility"); }
          },
          onDrop: (dx, dy) => {
            wrap.style.zIndex = "";
            const nx = clampX(x0 + dx), ny = clampY(y0 + dy);
            wrap.dataset.x = String(nx); wrap.dataset.y = String(ny);
            saveProMapPin(cid, nx - ax, ny - ay);
          }
        });
      });
      updateProMapResetPinsBtn();
      return;
    }

    // Posicionamento sem colisão em pixels dentro do container para o fallback SVG (modo agrupado)
    const gPadX = Math.max(24, Math.round(W * 0.08));
    const gPadYTop = 64;
    const gPadYBot = 28;
    const gUsableW = Math.max(120, W - gPadX * 2);
    const gUsableH = Math.max(120, H - gPadYTop - gPadYBot);

    const nodes = groups.map(g => {
      const lat = g.displayLat ?? g.lat;
      const lng = g.displayLng ?? g.lng;
      const { tagCol: fallbackCol, html } = createClusterMarkerInnerHTML(g);
      const tagCol = g.cityColor || fallbackCol;
      const labelTxt = g.cards.length === 1 ? `${g.cityLabel} · ${g.cards[0].name.slice(0, 22)}` : `${g.cityLabel} ${g.cards.length}`;
      const w = Math.min(isMobile ? 215 : 242, Math.max(106, Math.ceil(labelTxt.length * 7.5 + 48)));
      const h = 44;
      const x = gPadX + ((lng - minLng) / (maxLng - minLng)) * gUsableW;
      const y = gPadYTop + (1 - (lat - minLat) / (maxLat - minLat)) * gUsableH;
      return { g, tagCol, html, x, y, w, h };
    });

    for (let iter = 0; iter < 50; iter++) {
      let moved = false;
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const A = nodes[i], B = nodes[j];
          const dx = B.x - A.x, dy = B.y - A.y;
          const minDx = (A.w + B.w) / 2 + 8;
          const minDy = (A.h + B.h) / 2 + 8;
          const ovX = minDx - Math.abs(dx);
          const ovY = minDy - Math.abs(dy);
          if (ovX > 0 && ovY > 0) {
            moved = true;
            const cantFitSideBySide = (A.w + B.w + 24) >= W;
            const nearXWall = A.x <= 10 + A.w / 2 || A.x >= W - 10 - A.w / 2 || B.x <= 10 + B.w / 2 || B.x >= W - 10 - B.w / 2;
            if (!cantFitSideBySide && !nearXWall && (ovX / minDx <= ovY / minDy)) {
              const s = dx >= 0 ? 1 : -1;
              A.x -= s * ovX * 0.52; B.x += s * ovX * 0.52;
            } else {
              const s = dy >= 0 ? 1 : -1;
              A.y -= s * ovY * 0.54; B.y += s * ovY * 0.54;
            }
          }
        }
      }
      nodes.forEach(A => {
        A.x = Math.max(8 + A.w / 2, Math.min(W - 8 - A.w / 2, A.x));
        A.y = Math.max(58 + A.h / 2, Math.min(H - 8 - A.h / 2, A.y));
      });
      if (!moved) break;
    }

    const pinsHtml = nodes.map(n => {
      const isAct = n.g.key === proMapActiveGroupKey ? " is-active" : "";
      return `<div class="pro-map-tag-group" style="position:absolute;left:${n.x.toFixed(1)}px;top:${n.y.toFixed(1)}px;transform:translate(-50%,-50%);z-index:5">
        <button type="button" class="pro-map-marker-pill${isAct}" data-map-group-key="${core.esc(n.g.key)}" style="--tag-c:${core.esc(n.tagCol)}" title="${core.esc(n.g.cityLabel)} (${n.g.cards.length} cartão/ões)">
          ${n.html}
        </button>
        <span class="pro-map-pin-dot" style="--tag-c:${core.esc(n.tagCol)}"></span>
      </div>`;
    }).join("");

    canvas.innerHTML = `<div style="position:relative;width:100%;height:100%;background:${bg};background-image:linear-gradient(${gridCol} 1px, transparent 1px),linear-gradient(90deg, ${gridCol} 1px, transparent 1px);background-size:44px 44px;overflow:hidden">
      ${pinsHtml}
    </div>`;
    canvas.querySelectorAll("[data-map-group-key]").forEach(btn => {
      btn.onclick = (ev) => {
        ev.stopPropagation();
        const grp = proMapCachedGroups.find(x => x.key === btn.dataset.mapGroupKey);
        if (grp) openProMapInspector({ group: grp, card: grp.cards.length === 1 ? grp.cards[0] : null, panMap: false });
      };
    });
  }

  function renderProMapAnalytics(cards, groups) {
    const cols = getMergedColumns();
    const mapCards = groups.flatMap(g => g.cards);
    const totalTrips = mapCards.length;
    const totalDays = mapCards.reduce((sum, c) => sum + cardDurationDays(c), 0);
    const uniqueLocations = groups.length;

    const peopleSet = new Set();
    mapCards.forEach(c => {
      getCardAssigneesList(c).forEach(e => {
        if (e.name) peopleSet.add(e.name.trim());
      });
    });
    const uniquePeople = peopleSet.size;

    // 1. Cards de KPIs (grid-cols-2 no mobile, grid-cols-4 no desktop)
    const kpisEl = $("#proMapDashKpis");
    const daySing = tPro("common.daySingular", null, "dia");
    const dayPlur = tPro("common.dayPlural", null, "dias");
    const tripSing = tPro("common.tripSingular", null, "viagem");
    const tripPlur = tPro("common.tripPlural", null, "viagens");
    if (kpisEl) {
      const kpis = [
        [
          tPro("map.totalTripsCards", null, "Total de Viagens / Cartões"),
          String(totalTrips),
          tPro("map.cardsInFilter", { count: cards.length }, `${cards.length} cartão(ões) no filtro geral`),
          "#38bdf8"
        ],
        [
          tPro("map.totalDays", null, "Total de Dias"),
          `${totalDays} ${totalDays === 1 ? daySing : dayPlur}`,
          totalTrips
            ? tPro("map.avgDaysPerCard", { avg: core.num(totalDays / totalTrips, 1) }, `Média de ${core.num(totalDays / totalTrips, 1)} d/cartão`)
            : tPro("map.sumDurations", null, "Soma das durações"),
          "#10b981"
        ],
        [
          tPro("map.visitedLocations", null, "Localidades Visitadas"),
          String(uniqueLocations),
          uniqueLocations === 1
            ? tPro("map.uniqueDestSingular", null, "1 destino único")
            : tPro("map.uniqueDestPlural", { count: uniqueLocations }, `${uniqueLocations} destinos únicos`),
          "#f59e0b"
        ],
        [
          tPro("map.peopleAssignees", null, "Pessoas / Responsáveis"),
          String(uniquePeople),
          uniquePeople === 1
            ? tPro("map.uniqueAssigneeSingular", null, "1 responsável envolvido")
            : tPro("map.uniqueAssigneePlural", { count: uniquePeople }, `${uniquePeople} responsáveis únicos`),
          "#a855f7"
        ]
      ];
      kpisEl.innerHTML = kpis.map(([lbl, val, sub, col]) => `
        <div class="kpi pro-map-kpi-card" style="--c:${col}">
          <div class="lbl">${core.esc(lbl)}</div>
          <div class="val">${core.esc(val)}</div>
          <div class="sub">${core.esc(sub)}</div>
        </div>
      `).join("");
    }

    // Agregações por Localidade
    const byLoc = groups.map(g => {
      const days = g.cards.reduce((s, c) => s + cardDurationDays(c), 0);
      return {
        key: g.key,
        city: g.cityLabel,
        fullLabel: g.label,
        trips: g.cards.length,
        days,
        group: g
      };
    });

    const renderHorizBarChart = (hostSel, items, valKey, unitSingular, unitPlural, barGradient, onPickItem) => {
      const host = $(hostSel);
      if (!host) return;
      if (!items.length) {
        host.innerHTML = `<p class="muted small" style="padding:14px 0;text-align:center">Sem dados para os filtros selecionados.</p>`;
        return;
      }
      const sorted = items.slice().sort((a, b) => b[valKey] - a[valKey] || a.label.localeCompare(b.label));
      const maxVal = Math.max(1, ...sorted.map(x => x[valKey]));
      host.innerHTML = `<div class="pro-map-hbars">${sorted.map((it, idx) => {
        const val = it[valKey];
        const pct = Math.max(6, Math.round((val / maxVal) * 100));
        const unit = val === 1 ? unitSingular : unitPlural;
        const barCol = it.color ? it.color : barGradient;
        const tooltip = it.tooltip || `${it.label}: ${val} ${unit}`;
        return `<button type="button" class="pro-map-hbar-row" data-hbar-idx="${idx}" data-tooltip="${core.esc(tooltip)}" title="${core.esc(tooltip)}">
          <div class="pro-map-hbar-top">
            <span class="pro-map-hbar-lbl">${core.esc(it.label)}</span>
            <b class="pro-map-hbar-val">${val} ${unit}</b>
          </div>
          <div class="pro-map-hbar-track">
            <div class="pro-map-hbar-fill" style="width:${pct}%;background:${barCol}"></div>
          </div>
        </button>`;
      }).join("")}</div>`;
      if (typeof onPickItem === "function") {
        host.querySelectorAll("[data-hbar-idx]").forEach(btn => {
          btn.onclick = () => {
            const it = sorted[parseInt(btn.dataset.hbarIdx, 10)];
            if (it) onPickItem(it);
          };
        });
      }
    };

    const locChartItems = byLoc.map(l => ({
      label: l.city,
      trips: l.trips,
      days: l.days,
      group: l.group,
      tooltip: `${l.city}: ${l.trips} ${l.trips === 1 ? tripSing : tripPlur} · ${l.days} ${l.days === 1 ? daySing : dayPlur}`
    }));

    // 2.1 Número de Viagens por Localidade
    renderHorizBarChart(
      "#proMapChartTripsByLoc",
      locChartItems,
      "trips",
      tripSing,
      tripPlur,
      "linear-gradient(90deg, #2563eb, #38bdf8)",
      it => {
        if (it.group) {
          $("#proMapViewportCard")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
          openProMapInspector({ group: it.group, card: it.group.cards.length === 1 ? it.group.cards[0] : null, panMap: true });
        }
      }
    );

    // 2.2 Total de Dias por Localidade
    renderHorizBarChart(
      "#proMapChartDaysByLoc",
      locChartItems,
      "days",
      daySing,
      dayPlur,
      "linear-gradient(90deg, #059669, #34d399)",
      it => {
        if (it.group) {
          $("#proMapViewportCard")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
          openProMapInspector({ group: it.group, card: it.group.cards.length === 1 ? it.group.cards[0] : null, panMap: true });
        }
      }
    );

    // Agregações por Responsável
    const byPersonMap = new Map();
    mapCards.forEach(c => {
      const list = getCardAssigneesList(c);
      const dur = cardDurationDays(c);
      if (!list.length) {
        const k = "__none__";
        if (!byPersonMap.has(k)) {
          byPersonMap.set(k, { label: "Sem responsável", name: "__none__", trips: 0, days: 0, color: "#64748b" });
        }
        const b = byPersonMap.get(k);
        b.trips++;
        b.days += dur;
        return;
      }
      list.forEach(e => {
        const k = e.name.toLowerCase();
        if (!byPersonMap.has(k)) {
          byPersonMap.set(k, {
            label: e.name,
            name: e.name,
            trips: 0,
            days: 0,
            color: colorForAssignee(e.name).hex
          });
        }
        const b = byPersonMap.get(k);
        b.trips++;
        b.days += dur;
      });
    });
    const personChartItems = [...byPersonMap.values()].map(p => ({
      ...p,
      tooltip: `${p.label}: ${p.trips} viagem(ns) · ${p.days} dia(s)`
    }));

    // 2.3 Número de Viagens por Responsável
    renderHorizBarChart(
      "#proMapChartTripsByPerson",
      personChartItems,
      "trips",
      tripSing,
      tripPlur,
      "linear-gradient(90deg, #6366f1, #a855f7)",
      it => {
        if (it.name) {
          proFilterAssignee = proFilterAssignee === it.name ? "" : it.name;
          applyAndRenderProFilteredViews();
        }
      }
    );

    // 2.4 Total de Dias por Responsável
    renderHorizBarChart(
      "#proMapChartDaysByPerson",
      personChartItems,
      "days",
      daySing,
      dayPlur,
      "linear-gradient(90deg, #d97706, #fbbf24)",
      it => {
        if (it.name) {
          proFilterAssignee = proFilterAssignee === it.name ? "" : it.name;
          applyAndRenderProFilteredViews();
        }
      }
    );

    // 2.5 Distribuição Temporal (Mensal) — Colunas interativas com tooltips
    const monthlyEl = $("#proMapChartMonthly");
    if (monthlyEl) {
      const byMonth = new Map();
      mapCards.forEach(c => {
        const iso = c.start || c.end;
        if (!iso || iso.length < 7) return;
        const ym = iso.slice(0, 7);
        if (!byMonth.has(ym)) byMonth.set(ym, { ym, trips: 0, days: 0 });
        const b = byMonth.get(ym);
        b.trips++;
        b.days += cardDurationDays(c);
      });
      const mList = [...byMonth.values()].sort((a, b) => a.ym.localeCompare(b.ym));
      if (!mList.length) {
        monthlyEl.innerHTML = `<p class="muted small" style="padding:14px 0;text-align:center">${core.esc(tPro("map.addDatesForMonthly", null, "Adicione datas aos cartões com local para visualizar a distribuição mensal."))}</p>`;
      } else {
        const maxTrips = Math.max(1, ...mList.map(m => m.trips));
        const maxDays = Math.max(1, ...mList.map(m => m.days));
        const dShort = tPro("common.daysShort", null, "d");
        monthlyEl.innerHTML = `
          <div class="fin-legend" style="margin-bottom:6px">
            <span><i style="background:#38bdf8"></i> ${core.esc(tPro("map.legendTripsCards", null, "Viagens / Cartões"))}</span>
            <span><i style="background:#10b981"></i> ${core.esc(tPro("map.legendTotalDays", null, "Total de Dias"))}</span>
          </div>
          <div class="pro-vbars-chart pro-map-monthly-chart">${mList.map(m => {
            const [yr, mo] = m.ym.split("-");
            const lbl = `${core.MON[parseInt(mo, 10) - 1]}/${yr.slice(2)}`;
            const tPct = Math.max(10, Math.round((m.trips / maxTrips) * 100));
            const dPct = Math.max(10, Math.round((m.days / maxDays) * 100));
            const tip = `${lbl}: ${m.trips} ${m.trips === 1 ? tripSing : tripPlur} · ${m.days} ${m.days === 1 ? daySing : dayPlur}`;
            return `<div class="pro-vbar-col pro-map-mcol" data-tooltip="${core.esc(tip)}" title="${core.esc(tip)}">
              <span class="pro-vbar-val">${m.trips} · ${m.days}${core.esc(dShort)}</span>
              <div class="pro-map-mcol-pair">
                <div class="pro-vbar-track"><div class="pro-vbar-fill" style="height:${tPct}%;background:linear-gradient(180deg,#38bdf8,#2563eb)"></div></div>
                <div class="pro-vbar-track"><div class="pro-vbar-fill" style="height:${dPct}%;background:linear-gradient(180deg,#34d399,#059669)"></div></div>
              </div>
              <span class="pro-vbar-lbl">${lbl}</span>
            </div>`;
          }).join("")}</div>`;
      }
    }

    // 3. Lista / Tabela Detalhada das Viagens Filtradas (Ordenável no Desktop + Cards no Mobile)
    const tableEl = $("#proMapTripsTable");
    const mobileListEl = $("#proMapTripsMobileCards");
    const tblCountBadge = $("#proMapTableCountBadge");
    if (tblCountBadge) tblCountBadge.textContent = `${mapCards.length} ${mapCards.length === 1 ? tPro("map.itemSingular", null, "viagem/evento") : tPro("map.itemPlural", null, "viagens/eventos")}`;

    const groupByCardId = new Map();
    groups.forEach(g => g.cards.forEach(c => groupByCardId.set(c.id, g)));

    const sortedRows = mapCards.slice().sort((a, b) => {
      const dir = proMapTableSort.dir === "desc" ? -1 : 1;
      const col = proMapTableSort.col;
      if (col === "name") return dir * String(a.name || "").localeCompare(String(b.name || ""));
      if (col === "location") return dir * String(a.location || "").localeCompare(String(b.location || ""));
      if (col === "assignee") {
        const aAsg = getCardAssigneesList(a).map(e => e.name).join(", ");
        const bAsg = getCardAssigneesList(b).map(e => e.name).join(", ");
        return dir * aAsg.localeCompare(bAsg);
      }
      if (col === "days") return dir * (cardDurationDays(a) - cardDurationDays(b));
      return dir * String(a.start || "9999-99-99").localeCompare(String(b.start || "9999-99-99"));
    });

    const focusCardOnMap = (cardId) => {
      const card = mapCards.find(c => c.id === cardId);
      const grp = groupByCardId.get(cardId);
      if (!card || !grp) return;
      $("#proMapViewportCard")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      openProMapInspector({ group: grp, card, panMap: true });
    };

    if (tableEl) {
      const sortArrow = col => proMapTableSort.col === col ? (proMapTableSort.dir === "asc" ? " ▲" : " ▼") : "";
      tableEl.innerHTML = `
        <thead>
          <tr>
            <th><button type="button" class="pro-map-sort-th" data-map-sort="name">${core.esc(tPro("map.colTripCard", null, "Nome da Viagem / Cartão"))}${sortArrow("name")}</button></th>
            <th><button type="button" class="pro-map-sort-th" data-map-sort="location">${core.esc(tPro("map.colDestination", null, "Destino (Localidade)"))}${sortArrow("location")}</button></th>
            <th><button type="button" class="pro-map-sort-th" data-map-sort="assignee">${core.esc(tPro("map.colAssignees", null, "Responsável(is)"))}${sortArrow("assignee")}</button></th>
            <th><button type="button" class="pro-map-sort-th" data-map-sort="start">${core.esc(tPro("map.colPeriod", null, "Período"))}${sortArrow("start")}</button></th>
            <th class="num"><button type="button" class="pro-map-sort-th" data-map-sort="days">${core.esc(tPro("map.colDuration", null, "Duração"))}${sortArrow("days")}</button></th>
            <th>${core.esc(tPro("common.action", null, "Ação"))}</th>
          </tr>
        </thead>
        <tbody>
          ${sortedRows.map(c => {
            const info = getProTypeInfo(c.type);
            const dur = cardDurationDays(c);
            const period = c.start ? `${core.fmtBR(c.start)}${c.end && c.end !== c.start ? ` – ${core.fmtBR(c.end)}` : ""}` : tPro("common.noDate", null, "Sem data");
            const asgHtml = renderAssigneeBadgesHTML(c) || `<span class="muted small">—</span>`;
            const isAct = c.id === proMapActiveCardId ? " is-active" : "";
            const typeColStyle = info.isCustom && info.color ? ` style="--t-color:${core.esc(info.color)}"` : "";
            return `<tr class="pro-map-trip-row${isAct}" data-map-row-card="${core.esc(c.id)}">
              <td>
                <div style="display:flex;align-items:center;gap:7px">
                  <span class="chip ${info.cls}"${typeColStyle}>${info.icon} ${core.esc(info.short)}</span>
                  <strong>${core.esc(c.name)}</strong>
                </div>
              </td>
              <td>${core.esc(c.location)}</td>
              <td><div style="display:flex;flex-wrap:wrap;gap:4px">${asgHtml}</div></td>
              <td>${core.esc(period)}</td>
              <td class="num"><span class="pill">${dur} ${dur === 1 ? daySing : dayPlur}</span></td>
              <td>
                <button type="button" class="btn ghost small" data-map-edit-direct="${core.esc(c.id)}" title="${core.esc(tPro("common.edit", null, "Editar"))}">${window.MyPlanIcons ? window.MyPlanIcons.icon("edit", 14) : ""}</button>
              </td>
            </tr>`;
          }).join("") || `<tr><td colspan="6" class="muted" style="text-align:center;padding:20px">${core.esc(tPro("map.noTripsWithLoc", null, "Nenhuma viagem com localidade para os filtros atuais."))}</td></tr>`}
        </tbody>
      `;
      tableEl.querySelectorAll("[data-map-sort]").forEach(btn => {
        btn.onclick = () => {
          const col = btn.dataset.mapSort;
          if (proMapTableSort.col === col) {
            proMapTableSort.dir = proMapTableSort.dir === "asc" ? "desc" : "asc";
          } else {
            proMapTableSort.col = col;
            proMapTableSort.dir = col === "days" ? "desc" : "asc";
          }
          renderProMapAnalytics(cards, groups);
        };
      });
      tableEl.querySelectorAll("tr[data-map-row-card]").forEach(tr => {
        tr.onclick = (ev) => {
          if (ev.target.closest("[data-map-edit-direct]")) return;
          focusCardOnMap(tr.dataset.mapRowCard);
        };
      });
      tableEl.querySelectorAll("[data-map-edit-direct]").forEach(btn => {
        btn.onclick = (ev) => {
          ev.stopPropagation();
          openProCardModal(btn.dataset.mapEditDirect);
        };
      });
    }

    if (mobileListEl) {
      mobileListEl.innerHTML = sortedRows.map(c => {
        const info = getProTypeInfo(c.type);
        const dur = cardDurationDays(c);
        const period = c.start ? `${core.fmtShortBR(c.start)}${c.end && c.end !== c.start ? ` – ${core.fmtShortBR(c.end)}` : ""}` : tPro("common.noDate", null, "Sem data");
        const asgHtml = renderAssigneeBadgesHTML(c) || `<span class="muted small">${core.esc(tPro("common.noAssignee", null, "Sem responsável"))}</span>`;
        const isAct = c.id === proMapActiveCardId ? " is-active" : "";
        const typeColStyle = info.isCustom && info.color ? ` style="--t-color:${core.esc(info.color)}"` : "";
        return `<div class="m-card pro-map-mcard${isAct}" data-map-row-card="${core.esc(c.id)}">
          <div class="m-card-head">
            <div style="min-width:0">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:3px">
                <span class="chip ${info.cls}"${typeColStyle}>${info.icon} ${core.esc(info.short)}</span>
                <span class="pill">${dur} ${dur === 1 ? daySing : dayPlur}</span>
              </div>
              <b style="display:block;font-size:0.9rem;color:var(--text-strong)">${core.esc(c.name)}</b>
            </div>
            <button type="button" class="icon-btn" data-map-edit-direct="${core.esc(c.id)}" title="${core.esc(tPro("common.edit", null, "Editar"))}">${window.MyPlanIcons ? window.MyPlanIcons.icon("edit", 14) : ""}</button>
          </div>
          <div class="pro-map-mcard-meta">
            <div><b>${core.esc(shortLocationCityName(c.location))}</b> <span class="muted small">(${core.esc(c.location)})</span></div>
            <div>${core.esc(period)}</div>
            <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:2px">${asgHtml}</div>
          </div>
        </div>`;
      }).join("") || `<p class="muted small" style="text-align:center;padding:14px">${core.esc(tPro("map.noTripsWithLoc", null, "Nenhuma viagem com localidade para os filtros atuais."))}</p>`;

      mobileListEl.querySelectorAll("[data-map-row-card]").forEach(cardEl => {
        cardEl.onclick = (ev) => {
          if (ev.target.closest("[data-map-edit-direct]")) return;
          focusCardOnMap(cardEl.dataset.mapRowCard);
        };
      });
      mobileListEl.querySelectorAll("[data-map-edit-direct]").forEach(btn => {
        btn.onclick = (ev) => {
          ev.stopPropagation();
          openProCardModal(btn.dataset.mapEditDirect);
        };
      });
    }
  }

  function drawGoogleMapOverlays(groups, { refit = false } = {}) {
    const map = proMapInstance;
    const AdvMarker = proMapMarkerClass;
    if (!map || !AdvMarker) return;

    clearProMapOverlays();
    if (!groups.length) return;

    const isDark = document.documentElement.getAttribute("data-theme") !== "light";
    const isMobile = window.innerWidth < 768;

    if (!proMapExploded) {
      const bounds = new google.maps.LatLngBounds();
      groups.forEach(g => {
        const pos = { lat: g.displayLat ?? g.lat, lng: g.displayLng ?? g.lng };
        bounds.extend(pos);

        const content = document.createElement("div");
        content.className = "pro-map-tag-group";

        const { tagCol, html } = createClusterMarkerInnerHTML(g);
        const btn = document.createElement("button");
        const cityCol = g.cityColor || tagCol;
        btn.type = "button";
        btn.className = `pro-map-marker-pill${g.key === proMapActiveGroupKey ? " is-active" : ""}`;
        btn.dataset.mapGroupKey = g.key;
        btn.style.setProperty("--tag-c", cityCol);
        btn.innerHTML = html;
        btn.title = `${g.cityLabel} (${g.cards.length} ${g.cards.length === 1 ? "cartão" : "cartões"}) — clique para ver resumo`;
        btn.onclick = (ev) => {
          ev.stopPropagation();
          openProMapInspector({
            group: g,
            card: g.cards.length === 1 ? g.cards[0] : null,
            panMap: true
          });
        };
        content.appendChild(btn);

        const dot = document.createElement("span");
        dot.className = "pro-map-pin-dot";
        dot.style.setProperty("--tag-c", cityCol);
        content.appendChild(dot);

        const marker = new AdvMarker({
          map,
          position: pos,
          content,
          title: `${g.cityLabel} (${g.cards.length})`,
          zIndex: g.key === proMapActiveGroupKey ? 20 : 10
        });
        proMapMarkers.push(marker);
      });

      if (refit && groups.length > 1) {
        map.fitBounds(bounds, 64);
      }
      return;
    }

    // MODO EXPLODIDO: exibe todas as missões separadas com linhas spiderfy até o ponto real da localidade
    if (refit) {
      if (groups.length > 1) {
        const cityBounds = new google.maps.LatLngBounds();
        groups.forEach(g => cityBounds.extend({ lat: g.lat, lng: g.lng }));
        map.fitBounds(cityBounds, {
          top: isMobile ? 54 : 74,
          right: isMobile ? 48 : 96,
          bottom: isMobile ? 44 : 62,
          left: isMobile ? 48 : 96
        });
      } else if (groups.length === 1) {
        map.panTo({ lat: groups[0].lat, lng: groups[0].lng });
      }
    }

    const zoom = Number(map.getZoom?.()) || (groups.length === 1 ? 10 : 5);
    // Caixa visível do mapa convertida para o espaço de pixels-mundo: garante que
    // nenhuma pílula/coluna seja posicionada fora da imagem (desktop e celular).
    const viewBox = (() => {
      try {
        const div = map.getDiv?.();
        const center = map.getCenter?.();
        const vw = div ? div.clientWidth : 0;
        const vh = div ? div.clientHeight : 0;
        if (!center || vw < 120 || vh < 120) return null;
        const cpx = latLngToWorldPx(center.lat(), center.lng(), zoom);
        const padX = isMobile ? 6 : 10;
        const padYTop = isMobile ? 6 : 8;
        const padYBot = isMobile ? 22 : 24;
        return {
          minX: cpx.x - vw / 2 + padX,
          maxX: cpx.x + vw / 2 - padX,
          minY: cpx.y - vh / 2 + padYTop,
          maxY: cpx.y + vh / 2 - padYBot,
          vw,
          vh
        };
      } catch { return null; }
    })();
    const { anchors, items } = layoutExplodedPointsPx(
      groups,
      g => latLngToWorldPx(g.lat, g.lng, zoom),
      viewBox,
      isMobile,
      viewBox ? Math.max(90, Math.floor(viewBox.vw - (isMobile ? 20 : 32))) : 0,
      { hasGoogleControls: true }
    );
    applyProMapPins(items);

    // 1. Nós centrais (Hubs) nos pontos reais das localidades com múltiplas missões ou deslocadas
    anchors.forEach(anc => {
      if (!anc.hasSpread) return;
      const g = anc.group;
      const hubWrap = document.createElement("div");
      hubWrap.className = "pro-map-hub-wrap";

      const hubBtn = document.createElement("button");
      hubBtn.type = "button";
      hubBtn.className = `pro-map-hub-node${g.key === proMapActiveGroupKey && !proMapActiveCardId ? " is-active" : ""}`;
      hubBtn.dataset.mapGroupKey = g.key;
      hubBtn.style.setProperty("--tag-c", g.cityColor || "#2563eb");
      hubBtn.textContent = g.cards.length > 1 ? String(g.cards.length) : "";
      hubBtn.title = `${g.cityLabel} — ${g.cards.length} ${g.cards.length === 1 ? "missão" : "missões"} (clique para listar)`;
      hubBtn.onclick = (ev) => {
        ev.stopPropagation();
        openProMapInspector({
          group: g,
          card: g.cards.length === 1 ? g.cards[0] : null,
          panMap: false
        });
      };
      hubWrap.appendChild(hubBtn);

      const hubMarker = new AdvMarker({
        map,
        position: { lat: g.lat, lng: g.lng },
        content: hubWrap,
        title: `${g.cityLabel} (${g.cards.length})`,
        zIndex: 6
      });
      proMapMarkers.push(hubMarker);
    });

    // 2. Linhas conectoras (Spiderfy) + pílula individual de cada missão
    items.forEach(it => {
      const isSpread = it.movedPx > 4 || it.group.cards.length > 1 || it.manual;
      const pos = isSpread
        ? worldPxToLatLng(it.x, it.y, zoom)
        : { lat: it.group.lat, lng: it.group.lng };
      proMapExplodedPosByCardId.set(it.card.id, pos);

      const cityCol = it.group.cityColor || it.meta.tagCol;
      let line = null;
      if (isSpread) {
        line = new google.maps.Polyline({
          path: [{ lat: it.group.lat, lng: it.group.lng }, pos],
          geodesic: false,
          strokeColor: cityCol || (isDark ? "#38bdf8" : "#2563eb"),
          strokeOpacity: 0.72,
          strokeWeight: 1.8,
          clickable: false,
          map
        });
        proMapPolylines.push(line);
      }

      const content = document.createElement("div");
      content.className = "pro-map-tag-group pro-map-tag-group--exploded";

      const btn = document.createElement("button");
      btn.type = "button";
      const isAct = it.card.id === proMapActiveCardId;
      btn.className = `pro-map-marker-pill pro-map-marker-pill--mission${isAct ? " is-active" : ""}`;
      btn.dataset.mapCardId = it.card.id;
      btn.style.setProperty("--tag-c", cityCol);
      if (it.w) {
        btn.style.width = `${it.w}px`;
        btn.style.maxWidth = `${it.w}px`;
      }
      if (it.h) btn.style.height = `${it.h}px`;
      if (it.padX != null) btn.style.padding = `0 ${it.padX}px`;
      if (it.fontSize) btn.style.fontSize = `${it.fontSize}px`;
      if (it.dtFontSize) btn.style.setProperty("--dt-fs", `${it.dtFontSize}px`);
      btn.innerHTML = it.meta.html;
      btn.title = it.meta.tooltip;
      btn.onclick = (ev) => {
        ev.stopPropagation();
        openProMapInspector({
          group: it.group,
          card: it.card,
          panMap: false
        });
      };
      content.appendChild(btn);

      if (!isSpread) {
        const dot = document.createElement("span");
        dot.className = "pro-map-pin-dot";
        dot.style.setProperty("--tag-c", cityCol);
        content.appendChild(dot);
      }

      const marker = new AdvMarker({
        map,
        position: pos,
        content,
        title: it.meta.tooltip,
        zIndex: isAct ? 25 : 12
      });
      proMapMarkers.push(marker);

      // v120: arrastar a pílula do cartão (salva o deslocamento a partir do ponto real)
      const anchorPx = latLngToWorldPx(it.group.lat, it.group.lng, zoom);
      const startPx = latLngToWorldPx(pos.lat, pos.lng, zoom);
      const baseDx = startPx.x - anchorPx.x, baseDy = startPx.y - anchorPx.y;
      makeProMapPillDraggable(btn, {
        onStart: () => { try { map.setOptions({ gestureHandling: "none" }); } catch {} marker.zIndex = 40; },
        onMove: (dx, dy) => {
          const np = worldPxToLatLng(startPx.x + dx, startPx.y + dy, zoom);
          marker.position = np;
          if (!line) {
            line = new google.maps.Polyline({ path: [{ lat: it.group.lat, lng: it.group.lng }, np], geodesic: false, strokeColor: cityCol || "#2563eb", strokeOpacity: 0.72, strokeWeight: 1.8, clickable: false, map });
            proMapPolylines.push(line);
          } else line.setPath([{ lat: it.group.lat, lng: it.group.lng }, np]);
        },
        onDrop: (dx, dy) => {
          try { map.setOptions({ gestureHandling: "cooperative" }); } catch {}
          marker.zIndex = isAct ? 25 : 12;
          const fdx = baseDx + dx, fdy = baseDy + dy;
          saveProMapPin(it.card.id, fdx, fdy);
          proMapExplodedPosByCardId.set(it.card.id, worldPxToLatLng(anchorPx.x + fdx, anchorPx.y + fdy, zoom));
        }
      });
    });
    updateProMapResetPinsBtn();

    if (refit) {
      google.maps.event.addListenerOnce(map, "idle", () => {
        if (proMapInstance === map && proMapExploded && proMapCachedGroups.length) {
          drawGoogleMapOverlays(proMapCachedGroups, { refit: false });
        }
      });
    }
  }

  async function renderProMap(filteredCardsOpt) {
    const canvas = $("#proMapCanvas");
    if (!canvas) return;
    bindProEvents();
    const seq = ++proMapRenderSeq;
    const rawCards = filteredCardsOpt || applyProUnifiedFilters(getProSortedActivities());
    const cards = rawCards;
    const withLoc = cards.filter(c => String(c.location || "").trim());

    // Resumo de deslocamentos/viagens por responsável ao longo do ano
    const summaryEl = $("#proMapTravelSummary");
    if (summaryEl) {
      const byPerson = new Map();
      cards.forEach(c => {
        const loc = String(c.location || "").trim();
        if (!loc) return;
        getCardAssigneesList(c).forEach(entry => {
          if (!entry.travels) return;
          const k = entry.name.toLowerCase();
          if (!byPerson.has(k)) byPerson.set(k, { name: entry.name, stops: [] });
          byPerson.get(k).stops.push({ card: c, loc, date: c.start || c.end || "" });
        });
      });
      if (!byPerson.size) {
        summaryEl.hidden = true;
        summaryEl.innerHTML = "";
      } else {
        summaryEl.hidden = false;
        summaryEl.innerHTML = [...byPerson.values()].map(p => {
          const col = colorForAssignee(p.name);
          const stopsHtml = p.stops.map(s => {
            const dt = s.date ? ` (${core.fmtShortBR(s.date)})` : "";
            return `<button type="button" class="btn ghost small" data-map-jump-card="${core.esc(s.card.id)}" style="padding:2px 8px;min-height:24px;font-size:0.74rem"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z'/><circle cx='12' cy='10' r='3'/></svg> ${core.esc(shortLocationCityName(s.loc))} · <b>${core.esc(s.card.name)}</b>${dt}</button>`;
          }).join(" ➔ ");
          return `<div class="pro-map-person-row">
            <span class="pro-assignee-badge" style="--asg-bg:${col.bg};--asg-fg:${col.fg};--asg-bd:${col.bd}"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z'/></svg> ${core.esc(p.name)}</span>
            <span class="muted small">Roteiro de viagens:</span>
            <div style="display:flex;align-items:center;flex-wrap:wrap;gap:5px">${stopsHtml}</div>
          </div>`;
        }).join("");
        summaryEl.querySelectorAll("[data-map-jump-card]").forEach(b => {
          b.onclick = () => {
            const cId = b.dataset.mapJumpCard;
            const grp = proMapCachedGroups.find(g => g.cards.some(x => x.id === cId));
            const crd = grp?.cards.find(x => x.id === cId);
            if (grp && crd) openProMapInspector({ group: grp, card: crd, panMap: true });
            else openProCardModal(cId);
          };
        });
      }
    }

    const rawGroupMap = new Map();
    for (const c of withLoc) {
      const coords = await resolveCardCoordinates(c);
      if (seq !== proMapRenderSeq) return;
      if (!coords) continue;
      const gKey = `${coords.lat.toFixed(3)},${coords.lng.toFixed(3)}`;
      if (!rawGroupMap.has(gKey)) {
        rawGroupMap.set(gKey, { lat: coords.lat, lng: coords.lng, label: c.location, cards: [] });
      }
      rawGroupMap.get(gKey).cards.push(c);
    }

    const groups = assignProMapCityColors(clusterMapGroupsByProximity([...rawGroupMap.values()]));
    proMapCachedGroups = groups;

    const totalCardsOnMap = groups.reduce((s, g) => s + g.cards.length, 0);
    if ($("#proMapCountBadge")) {
      $("#proMapCountBadge").textContent = tPro("map.showingCount", {
        cards: totalCardsOnMap,
        cardsLabel: totalCardsOnMap === 1 ? tPro("map.cardSingular", null, "cartão") : tPro("map.cardPlural", null, "cartões"),
        locs: groups.length,
        locsLabel: groups.length === 1 ? tPro("map.locSingular", null, "local") : tPro("map.locPlural", null, "locais")
      }, `Exibindo ${totalCardsOnMap} ${totalCardsOnMap === 1 ? "cartão" : "cartões"} em ${groups.length} ${groups.length === 1 ? "local" : "locais"}`);
    }
    updateProMapExplodeBtn(totalCardsOnMap);

    // Fechar inspector se o cartão/cluster selecionado não estiver mais no filtro atual
    if (proMapActiveGroupKey && !groups.some(g => g.key === proMapActiveGroupKey)) {
      closeProMapInspector();
    }

    // Renderizar Dashboard Analítico Reativo abaixo do mapa
    renderProMapAnalytics(cards, groups);

    if (proMapZoomListener) {
      try { google.maps.event.removeListener(proMapZoomListener); } catch {}
      proMapZoomListener = null;
    }
    clearTimeout(proMapZoomTimer);
    clearProMapOverlays();

    if (!groups.length || !window.FeriasMaps?.hasKey()) {
      proMapInstance = null;
      renderProMapFallbackSvg(canvas, groups);
      return;
    }

    try {
      await window.FeriasMaps.ensureLoaded();
      if (seq !== proMapRenderSeq) return;
      const { Map } = await google.maps.importLibrary("maps");
      const { AdvancedMarkerElement } = await google.maps.importLibrary("marker");
      proMapMarkerClass = AdvancedMarkerElement;
      const isDark = document.documentElement.getAttribute("data-theme") !== "light";

      canvas.innerHTML = "";
      const mapDiv = document.createElement("div");
      mapDiv.style.width = "100%";
      mapDiv.style.height = "100%";
      canvas.appendChild(mapDiv);

      const map = new Map(mapDiv, {
        mapId: "DEMO_MAP_ID",
        colorScheme: isDark ? "DARK" : "LIGHT",
        center: { lat: groups[0].displayLat ?? groups[0].lat, lng: groups[0].displayLng ?? groups[0].lng },
        zoom: groups.length === 1 ? 10 : 5,
        gestureHandling: "cooperative",
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true
      });
      proMapInstance = map;

      map.addListener("click", () => {
        closeProMapInspector();
      });

      // Recalcula automaticamente o layout sem sobreposição do modo explodido ao dar zoom in/out
      proMapZoomListener = map.addListener("zoom_changed", () => {
        if (!proMapExploded || !proMapCachedGroups.length) return;
        clearTimeout(proMapZoomTimer);
        proMapZoomTimer = setTimeout(() => {
          if (proMapInstance === map && proMapExploded) {
            drawGoogleMapOverlays(proMapCachedGroups, { refit: false });
          }
        }, 90);
      });

      drawGoogleMapOverlays(groups, { refit: true });
    } catch {
      proMapInstance = null;
      renderProMapFallbackSvg(canvas, groups);
    }
  }

  /* ---------- 2C. VIAGENS — PAINEL EXECUTIVO CONSOLIDADO (v84 · Fonte Única de Verdade) ---------- */
  // Todos os números de Viagens, Controle, Dashboard e Exportações vêm de window.MyPlanTravelEngine.consolidate()
  const TRV_NO_LOC = "Sem local definido";
  let proTravelsView = "all";       // all | travelers | home
  let proTravelsGroup = "person";   // person | project | location
  let proTravelsTableSort = { col: "start", dir: "asc" };
  const proTravelsCollapsed = new Set();
  const proTravelTripRegistry = new Map();
  let proTravelsLastReport = null;

  function trT(key, vars, fallback) {
    const i18n = window.MyPlanI18n;
    if (i18n?.t) return i18n.t(`trv.${key}`, vars, fallback);
    return String(fallback ?? key).replace(/\{([a-zA-Z0-9_]+)\}/g, (_, k) => (vars && vars[k] != null ? String(vars[k]) : `{${k}}`));
  }
  function trIco(name, size = 14) {
    return window.MyPlanUtils?.icon ? window.MyPlanUtils.icon(name, size) : "";
  }
  function trDays(n) {
    return n === 1 ? trT("dayOne", { n }, "{n} dia") : trT("dayMany", { n }, "{n} dias");
  }
  function trTrips(n) {
    return n === 1 ? trT("tripOne", { n }, "{n} viagem") : trT("tripMany", { n }, "{n} viagens");
  }
  function trCityLabel(city) {
    return (!city || city === TRV_NO_LOC || city === "Sem local") ? trT("noLocation", null, "Sem local definido") : city;
  }
  function trPeriod(start, end) {
    if (!start) return trT("noDate", null, "Sem data");
    return end && end !== start ? `${core.fmtShortBR(start)} → ${core.fmtShortBR(end)}` : core.fmtShortBR(start);
  }
  function trTypeBadges(types) {
    return (types || []).map(tp => {
      const info = getProTypeInfo(tp);
      const st = info.isCustom && info.color ? ` style="--t-color:${core.esc(info.color)}"` : "";
      return `<span class="chip ${core.esc(info.cls || "")} trv-type-chip"${st} title="${core.esc(info.short || tp)}">${info.icon || ""} ${core.esc(info.short || tp)}</span>`;
    }).join("");
  }

  function personInitials(name) {
    const parts = String(name || "?").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function getTravelTeamNames() {
    try { return getAllProAssignees(); } catch { return []; }
  }

  /** Converte Posto/Graduação + Faixa da localidade em cotas diárias para o motor (anti-duplicação por dia). */
  function buildTravelFinanceResolver(cfg) {
    const gratPct = Number(cfg.gratRepPct) >= 0 ? Number(cfg.gratRepPct) : 2;
    const tierCache = new Map();
    return seg => {
      const locKey = seg.rawLocation || "";
      if (!tierCache.has(locKey)) tierCache.set(locKey, classifyLocationTier(locKey, cfg));
      const tierInfo = tierCache.get(locKey);
      const rank = getPersonRankRecord(seg.personName, cfg);
      const row = rank ? cfg.diarias.find(d => d.circle === rank.circle) : null;
      const diariaBase = row ? (tierInfo.tier === 1 ? row.f1 : (tierInfo.tier === 2 ? row.f2 : row.f3)) : 0;
      const soldo = rank ? (Number(rank.soldo) || 0) : 0;
      return {
        diariaDaily: diariaBase * (seg.freeLodging ? 0.5 : 1),
        gratDailyBruta: soldo * (gratPct / 100),
        irPct: rank ? (Number(rank.irPct) || 0) : 0,
        diariaBase,
        tierInfo,
        rank,
        rankAbbrev: shortRankAbbrev(rank),
        gratPct,
        soldo
      };
    };
  }

  function buildTravelConsolidation(cards, extra = {}) {
    const engine = window.MyPlanTravelEngine;
    if (!engine?.consolidate) return null;
    const cfg = getTravelFinanceConfig();
    return engine.consolidate(cards || [], {
      assigneeFilter: extra.assigneeFilter !== undefined ? extra.assigneeFilter : proFilterAssignee,
      team: extra.team || getTravelTeamNames(),
      cityLabel: raw => shortLocationCityName(raw),
      periodFrom: extra.periodFrom !== undefined ? extra.periodFrom : proDateFrom,
      periodTo: extra.periodTo !== undefined ? extra.periodTo : proDateTo,
      financeResolver: buildTravelFinanceResolver(cfg),
      identityContext: extra.identityContext || getProIdentityContext()
    });
  }

  function isTravelCardUnified(c) {
    return window.MyPlanTravelEngine?.isTravelCard ? window.MyPlanTravelEngine.isTravelCard(c) : getCardAssigneesList(c).some(a => a.travels);
  }

  /** Adaptador único: mantém o formato consumido por Dashboard/BI, PDF A4 e Exportar para Celular. */
  function buildProTravelsAnalytics(cards, extra = {}) {
    const empty = { segments: [], undated: [], people: [], team: [], nonTravelers: [], locations: [], projectRows: [], trips: [], totals: { teamCount: 0, travelersCount: 0, nonTravelersCount: 0, travelersPct: 0, totalDays: 0, totalRawDays: 0, dedupedDays: 0, totalTrips: 0, mergedTrips: 0, destinationsCount: 0, conflictsCount: 0, undatedCount: 0, avgDays: 0, finance: { paidDays: 0, diariasQty: 0, diariaValue: 0, gratBruta: 0, gratLiquida: 0, total: 0 } } };
    const cons = buildTravelConsolidation(cards, extra) || empty;
    const cols = getMergedColumns();
    const todayIso = core.fmtISO(new Date());
    const projRowByKey = new Map(cons.projectRows.map(r => [r.key, r]));
    const cardCost = c => (c?.finDirection === "expense" ? (Number(c.actualAmount) > 0 ? Number(c.actualAmount) : (Number(c.amount) || 0)) : 0);

    const toEntry = (t, p, conflictIds) => {
      const card = t.cards[0] || {};
      const row = projRowByKey.get(t.projectKey);
      const done = t.cards.length ? t.cards.every(c => isCardDone(c, cols)) : false;
      return {
        personKey: p.key,
        personName: p.name,
        personColor: colorForAssignee(p.name),
        travelsFlag: true,
        card,
        cards: t.cards,
        trip: t,
        city: t.city || TRV_NO_LOC,
        rawLocation: t.rawLocation,
        dur: t.days,
        start: t.start,
        end: t.end,
        ym: t.start.slice(0, 7),
        done,
        colTitle: cols.find(col => col.id === card.columnId)?.title || card.columnTitle || "",
        cost: t.cards.reduce((s, c) => s + cardCost(c), 0),
        coTravelers: row ? row.travelers.filter(n => n.toLowerCase() !== p.key) : [],
        travelers: row ? row.travelers.slice() : [p.name],
        combinedTitle: t.title || card.name || trT("untitled", null, "Sem título"),
        mergedCount: t.mergedCount,
        overlapDays: t.overlapDays,
        hasSimultaneousDates: t.isMerged || t.cardIds.some(id => conflictIds.has(id))
      };
    };

    const monthMap = new Map();
    const people = cons.people.map(p => {
      const color = colorForAssignee(p.name);
      const conflictIds = new Set();
      p.conflicts.forEach(cf => { conflictIds.add(cf.a.cardId); conflictIds.add(cf.b.cardId); });
      const entries = p.trips.map(t => toEntry(t, p, conflictIds));
      const citiesMap = new Map();
      p.cities.forEach(c => {
        const nm = c.city || TRV_NO_LOC;
        citiesMap.set(nm, { city: nm, trips: c.tripCount, days: c.days });
      });
      const topCities = [...citiesMap.values()].sort((a, b) => b.trips - a.trips || b.days - a.days || a.city.localeCompare(b.city));
      const monthsMap = new Map();
      p.dayList.forEach(d => {
        const ym = d.slice(0, 7);
        if (!monthsMap.has(ym)) monthsMap.set(ym, { ym, trips: 0, days: 0, cities: new Set() });
        monthsMap.get(ym).days++;
      });
      p.trips.forEach(t => {
        new Set(t.dayList.map(d => d.slice(0, 7))).forEach(ym => {
          const m = monthsMap.get(ym);
          if (!m) return;
          m.trips++;
          if (t.city) m.cities.add(t.city);
        });
      });
      monthsMap.forEach(m => {
        if (!monthMap.has(m.ym)) monthMap.set(m.ym, { ym: m.ym, trips: 0, days: 0, byPerson: new Map() });
        const gm = monthMap.get(m.ym);
        gm.trips += m.trips;
        gm.days += m.days;
        gm.byPerson.set(p.key, { key: p.key, name: p.name, color: color.hex, trips: m.trips, days: m.days });
      });
      const doneCount = entries.filter(e => e.done).length;
      const conflicts = p.conflicts.map(cf => ({
        a: { card: cf.a.card, city: cf.a.city || TRV_NO_LOC, start: cf.a.start, end: cf.a.end },
        b: { card: cf.b.card, city: cf.b.city || TRV_NO_LOC, start: cf.b.start, end: cf.b.end },
        overlapStart: cf.overlapStart,
        overlapEnd: cf.overlapEnd,
        overlapDays: cf.overlapDays
      }));
      return {
        key: p.key,
        name: p.name,
        initials: personInitials(p.name),
        color,
        entries,
        rawEntries: entries,
        tripCount: p.tripCount,
        totalDays: p.uniqueDays,
        uniqueDays: p.uniqueDays,
        dedupedDays: p.dedupedDays,
        avgDays: p.avgDays,
        doneCount,
        pendingCount: entries.length - doneCount,
        donePct: entries.length ? Math.round((doneCount / entries.length) * 100) : 0,
        totalCost: entries.reduce((s, e) => s + e.cost, 0),
        citiesMap,
        monthsMap,
        topCities,
        uniqueCitiesCount: p.citiesCount,
        favCity: topCities.find(c => c.city !== TRV_NO_LOC) || topCities[0] || null,
        longestTrip: entries.reduce((best, e) => (!best || e.dur > best.dur ? e : best), null),
        nextTrip: entries.find(e => e.end >= todayIso && !e.done) || entries.find(e => e.end >= todayIso) || null,
        conflicts,
        overlapCardIds: conflictIds,
        finance: p.finance,
        consolidated: p
      };
    });

    const totals = cons.totals;
    const totalDays = totals.totalDays;
    const destStacked = cons.locations
      .filter(l => l.cityKey !== "__noloc__")
      .map(l => ({
        city: l.city,
        trips: l.tripCount,
        days: l.days,
        byPerson: new Map(l.people.map(pp => [pp.key, { key: pp.key, name: pp.name, color: colorForAssignee(pp.name).hex, trips: pp.tripCount, days: pp.days }]))
      }))
      .sort((a, b) => b.trips - a.trips || b.days - a.days || a.city.localeCompare(b.city));

    const projectEntries = cons.projectRows.map(r => {
      const t = r.trip;
      return {
        card: t.cards[0] || {},
        cards: t.cards,
        trip: t,
        city: t.city || TRV_NO_LOC,
        rawLocation: t.rawLocation,
        start: t.start,
        end: t.end,
        dur: t.days,
        personDays: r.personDays,
        travelers: r.travelers.slice(),
        combinedTitle: t.title || t.cards[0]?.name || trT("untitled", null, "Sem título"),
        mergedCount: t.mergedCount,
        overlapDays: t.overlapDays,
        hasSimultaneousDates: t.isMerged,
        done: t.cards.every(c => isCardDone(c, cols)),
        pctDays: totalDays > 0 ? Math.min(100, Math.round((r.personDays / totalDays) * 100)) : 0
      };
    });
    const projectTopCities = cons.locations.map(l => ({
      city: l.city || TRV_NO_LOC,
      trips: l.tripCount,
      days: l.days,
      people: l.people.length,
      pctTrips: totals.totalTrips > 0 ? Math.min(100, Math.round((l.tripCount / totals.totalTrips) * 100)) : 0,
      pctDays: totalDays > 0 ? Math.min(100, Math.round((l.days / totalDays) * 100)) : 0
    })).sort((a, b) => b.trips - a.trips || b.days - a.days || a.city.localeCompare(b.city));

    const entries = people.flatMap(p => p.entries);
    const totalDoneEntries = entries.filter(e => e.done).length;
    const upcomingSorted = entries.filter(e => e.end >= todayIso && !e.done).sort((a, b) => a.start.localeCompare(b.start));
    let fallbackLocCount = 0;
    let fallbackAllAsgCount = 0;
    (cards || []).forEach(c => {
      const asg = getCardAssigneesList(c);
      if (!asg.length || isTravelCardUnified(c)) return;
      fallbackAllAsgCount++;
      if (String(c.location || "").trim()) fallbackLocCount++;
    });

    return {
      consolidation: cons,
      team: cons.team,
      nonTravelers: cons.nonTravelers,
      totals,
      finance: totals.finance,
      entries,
      people,
      monthsSorted: [...monthMap.values()].sort((a, b) => a.ym.localeCompare(b.ym)),
      destStacked,
      projectEntries,
      projectTotalTrips: totals.totalTrips,
      projectTotalDays: totals.totalDays,
      projectAvgDays: totals.avgDays,
      projectTopCities,
      projectUniqueCitiesCount: totals.destinationsCount,
      totalUniqueTrips: totals.totalTrips,
      totalPersonTrips: totals.totalTrips,
      totalPersonDays: totals.totalDays,
      uniqueCitiesCount: totals.destinationsCount,
      teamCount: totals.teamCount,
      travelersCount: totals.travelersCount,
      totalDoneEntries,
      donePct: entries.length ? Math.round((totalDoneEntries / entries.length) * 100) : 0,
      totalConflicts: totals.conflictsCount,
      leader: people.slice().sort((a, b) => b.tripCount - a.tripCount || b.totalDays - a.totalDays)[0] || null,
      nextGlobalTrip: upcomingSorted[0] || null,
      fallbackLocCount,
      fallbackAllAsgCount
    };
  }

  /* ---------- Exportação PDF A4 do painel de Viagens (mesmos números da tela) ---------- */
  function printProTravelsReport() {
    const rep = proTravelsLastReport || buildProTravelsAnalytics(applyProUnifiedFilters(getProSortedActivities()));
    const T = rep.totals;
    if (!rep.entries.length) return core.toast(trT("printEmpty", null, "Não há viagens neste filtro para imprimir."));
    const st = core.getState();
    const title = st.title || trT("projectFallback", null, "Projeto");
    const lang = window.MyPlanI18n?.getLang?.() || "pt-BR";
    const generatedAt = new Date().toLocaleString(lang);
    const typeNames = types => (types || []).map(tp => getProTypeInfo(tp).short || tp).join(" · ");

    const summaryRows = rep.people.map(p => `<tr>
        <td><span class="dot" style="background:${core.esc(p.color.hex)}"></span><strong>${core.esc(p.name)}</strong></td>
        <td class="num">${p.tripCount}</td>
        <td class="num">${p.totalDays}</td>
        <td class="num">${core.num(p.avgDays, 1)}</td>
        <td class="num">${p.uniqueCitiesCount}</td>
        <td>${core.esc(p.topCities.map(c => `${trCityLabel(c.city)} • ${trDays(c.days)}`).join(", "))}</td>
        <td class="num">${p.conflicts.length || "—"}</td>
      </tr>`).join("");

    const personSections = rep.people.map(p => {
      const rows = p.entries.map(e => `<tr>
          <td>${core.esc(trPeriod(e.start, e.end))}</td>
          <td><strong>${core.esc(e.combinedTitle)}</strong>${e.trip.types.length ? `<br><small>${core.esc(typeNames(e.trip.types))}</small>` : ""}${e.mergedCount > 1 ? `<br><small>${core.esc(trT("mergedBadge", { n: e.mergedCount, d: e.overlapDays }, "{n} atividades unificadas • {d}d sobrepostos deduplicados"))}</small>` : ""}</td>
          <td>${core.esc(trCityLabel(e.city))}</td>
          <td class="num">${core.esc(trDays(e.dur))}</td>
        </tr>`).join("");
      return `<section class="person-block">
          <h3><span class="dot" style="background:${core.esc(p.color.hex)}"></span>${core.esc(p.name)} — ${core.esc(trTrips(p.tripCount))} · ${core.esc(trDays(p.totalDays))}</h3>
          <table><thead><tr><th>${core.esc(trT("colPeriod", null, "Período"))}</th><th>${core.esc(trT("colMission", null, "Viagem / Missão"))}</th><th>${core.esc(trT("colLocation", null, "Localidade"))}</th><th class="num">${core.esc(trT("colRealDays", null, "Dias reais"))}</th></tr></thead><tbody>${rows}</tbody></table>
        </section>`;
    }).join("");

    const html = `<!DOCTYPE html><html lang="${core.esc(lang)}"><head><meta charset="utf-8">
      <title>${core.esc(trT("printTitle", null, "Relatório de Viagens"))} — ${core.esc(title)}</title>
      <style>
        @page{size:A4;margin:12mm}
        body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#0f172a;margin:0;line-height:1.45;font-size:12px}
        h1{margin:0 0 4px;font-size:18px}
        .meta{color:#475569;font-size:11px;margin-bottom:14px}
        .kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:16px}
        .kpi{border:1px solid #cbd5e1;border-radius:10px;padding:8px 10px;background:#f8fafc}
        .kpi small{display:block;color:#64748b;font-size:10px;text-transform:uppercase;font-weight:700}
        .kpi strong{font-size:16px}
        .kpi span{display:block;color:#64748b;font-size:10px}
        h2{font-size:14px;margin:16px 0 6px;border-bottom:1px solid #cbd5e1;padding-bottom:4px}
        h3{font-size:12.5px;margin:12px 0 6px;display:flex;align-items:center;gap:6px}
        table{width:100%;border-collapse:collapse;font-size:11px;margin-bottom:8px}
        th,td{border:1px solid #e2e8f0;padding:5px 7px;text-align:left;vertical-align:top}
        th{background:#f1f5f9}
        .num{text-align:right;white-space:nowrap}
        .dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:6px}
        .person-block{page-break-inside:avoid}
      </style></head><body>
      <h1>${core.esc(trT("printTitle", null, "Relatório de Viagens"))} — ${core.esc(title)}</h1>
      <div class="meta">${core.esc(trT("printMeta", { date: generatedAt }, "Gerado em {date} · dias reais deduplicados por pessoa"))}</div>
      <div class="kpis">
        <div class="kpi"><small>${core.esc(trT("kpiPeople", null, "Pessoas em viagem"))}</small><strong>${core.esc(trT("kpiPeopleVal", { a: T.travelersCount, b: T.teamCount }, "{a} de {b} pessoas"))}</strong><span>${core.esc(trT("kpiPeopleSub", { pct: T.travelersPct, n: T.nonTravelersCount }, "{pct}% da equipe viaja • {n} sem viagens"))}</span></div>
        <div class="kpi"><small>${core.esc(trT("kpiDays", null, "Dias reais em viagem"))}</small><strong>${T.totalDays}</strong><span>${core.esc(trT("kpiDaysSub", { n: T.dedupedDays }, "{n} dias sobrepostos deduplicados"))}</span></div>
        <div class="kpi"><small>${core.esc(trT("kpiTrips", null, "Viagens consolidadas"))}</small><strong>${T.totalTrips}</strong><span>${core.esc(trT("kpiTripsSub", { n: T.mergedTrips }, "{n} com atividades unificadas"))}</span></div>
        <div class="kpi"><small>${core.esc(trT("kpiDest", null, "Localidades / Destinos"))}</small><strong>${T.destinationsCount}</strong></div>
      </div>
      <h2>${core.esc(trT("printSummary", null, "Resumo por responsável"))}</h2>
      <table><thead><tr><th>${core.esc(trT("colPerson", null, "Responsável"))}</th><th class="num">${core.esc(trT("colTrips", null, "Viagens"))}</th><th class="num">${core.esc(trT("colRealDays", null, "Dias reais"))}</th><th class="num">${core.esc(trT("colAvg", null, "Média"))}</th><th class="num">${core.esc(trT("colLocations", null, "Localidades"))}</th><th>${core.esc(trT("colLocDays", null, "Cidade • dias"))}</th><th class="num">${core.esc(trT("colConflicts", null, "Conflitos"))}</th></tr></thead><tbody>${summaryRows}</tbody></table>
      ${rep.nonTravelers.length ? `<p class="meta">${core.esc(trT("noTripsList", { names: rep.nonTravelers.map(m => m.name).join(", ") }, "Sem viagens no período: {names}"))}</p>` : ""}
      <h2>${core.esc(trT("printDetail", null, "Roteiro detalhado por responsável"))}</h2>
      ${personSections}
      <script>window.onload=function(){window.print();};</script>
      </body></html>`;
    const win = window.open("", "_blank");
    if (!win) return core.toast(trT("popupBlocked", null, "Permita pop-ups para imprimir o relatório."));
    win.document.open();
    win.document.write(html);
    win.document.close();
  }

  /** Popover com os cartões de origem de uma viagem consolidada (clique abre o cartão). */
  function openCondensedTravelPicker(anchorBtn, idsCsv, tripKey = "") {
    const trip = tripKey ? proTravelTripRegistry.get(tripKey) : null;
    const ids = String(idsCsv || "").split(",").map(s => s.trim()).filter(Boolean);
    if (!trip && ids.length === 1) return openProCardModal(ids[0]);
    const existing = document.getElementById("condensedTravelPickerPop");
    if (existing) existing.remove();
    let itemsHtml = "";
    if (trip) {
      itemsHtml = trip.segments.map(s => {
        const info = s.cardType ? getProTypeInfo(s.cardType) : null;
        return `<button type="button" class="tc-picker-item" data-pick-id="${core.esc(s.cardId)}">
          <strong>${core.esc(s.cardName || trT("untitled", null, "Sem título"))}</strong>
          <small>${core.esc(trPeriod(s.realStart || s.start, s.realEnd || s.end))}${info ? ` · ${core.esc(info.short || s.cardType)}` : ""}</small>
        </button>`;
      }).join("");
    } else {
      const acts = getProSortedActivities();
      itemsHtml = ids.map(id => acts.find(a => a.id === id)).filter(Boolean).map(c => `<button type="button" class="tc-picker-item" data-pick-id="${core.esc(c.id)}"><strong>${core.esc(c.name || trT("untitled", null, "Sem título"))}</strong><small>${core.esc(trPeriod(c.start, c.end))}</small></button>`).join("");
    }
    if (!itemsHtml) return;
    const pop = document.createElement("div");
    pop.id = "condensedTravelPickerPop";
    pop.className = "tc-picker-pop";
    pop.innerHTML = `<div class="tc-picker-head">${core.esc(trT("sourceCards", null, "Cartões de origem (clique para abrir)"))}</div>${itemsHtml}`;
    document.body.appendChild(pop);
    const rect = anchorBtn.getBoundingClientRect();
    const top = Math.min(window.innerHeight - pop.offsetHeight - 12, rect.bottom + 6);
    const left = Math.min(window.innerWidth - pop.offsetWidth - 12, Math.max(12, rect.left));
    pop.style.top = `${Math.max(12, top)}px`;
    pop.style.left = `${Math.max(12, left)}px`;
    pop.querySelectorAll("[data-pick-id]").forEach(item => {
      item.onclick = () => { pop.remove(); openProCardModal(item.dataset.pickId); };
    });
    setTimeout(() => {
      const closeFn = ev => {
        if (!pop.contains(ev.target)) {
          pop.remove();
          document.removeEventListener("mousedown", closeFn);
        }
      };
      document.addEventListener("mousedown", closeFn);
    }, 10);
  }

  /* ---------- Blocos visuais reutilizáveis ---------- */
  function trMergedBadgeHtml(t) {
    if (!t || t.mergedCount <= 1) return "";
    const lbl = t.overlapDays > 0
      ? trT("mergedBadge", { n: t.mergedCount, d: t.overlapDays }, "{n} atividades unificadas • {d}d sobrepostos deduplicados")
      : trT("mergedBadgeNoOverlap", { n: t.mergedCount }, "{n} atividades unificadas");
    return `<button type="button" class="trv-merge-badge" data-trv-merge="${core.esc(t.key)}" aria-expanded="false" title="${core.esc(trT("mergedTip", null, "Ver cartões de origem"))}">${trIco("layers", 12)} ${core.esc(lbl)}</button>`;
  }

  function trMergeDetailHtml(t) {
    if (!t || t.mergedCount <= 1) return "";
    return `<div class="trv-merge-detail" data-trv-merge-detail="${core.esc(t.key)}" hidden>
      ${t.segments.map((s, i) => {
        const info = s.cardType ? getProTypeInfo(s.cardType) : null;
        return `<button type="button" class="trv-merge-src" data-trv-open-card="${core.esc(s.cardId)}">
          <span class="trv-merge-src-idx">${i + 1}</span>
          <span class="trv-merge-src-name">${core.esc(s.cardName || trT("untitled", null, "Sem título"))}</span>
          <span class="trv-merge-src-dt">${core.esc(trPeriod(s.realStart || s.start, s.realEnd || s.end))}</span>
          ${info ? `<span class="chip ${core.esc(info.cls || "")} trv-type-chip">${info.icon || ""} ${core.esc(info.short || s.cardType)}</span>` : ""}
        </button>`;
      }).join("")}
    </div>`;
  }

  function trTripRowHtml(t, opts = {}) {
    const isOpenable = t.mergedCount <= 1;
    const who = opts.travelers && opts.travelers.length ? `<span class="trv-trip-who">${trIco("users", 12)} ${core.esc(opts.travelers.join(", "))}</span>` : "";
    const cityTxt = opts.showCity ? `<span class="trv-trip-city">${trIco("mapPin", 12)} ${core.esc(trCityLabel(t.city))}</span>` : "";
    return `<div class="trv-trip-row${t.isMerged ? " is-merged" : ""}">
      <button type="button" class="trv-trip-main" ${isOpenable ? `data-trv-open-card="${core.esc(t.cardIds[0] || "")}"` : `data-trv-merge="${core.esc(t.key)}"`} title="${core.esc(t.title || "")}">
        <span class="trv-trip-period">${trIco("calendar", 12)} ${core.esc(trPeriod(t.start, t.end))}</span>
        <span class="trv-trip-days">${core.esc(trDays(t.days))}</span>
        <span class="trv-trip-title">${core.esc(t.title || trT("untitled", null, "Sem título"))}</span>
      </button>
      <div class="trv-trip-meta">
        ${t.types.length ? `<span class="trv-type-row">${trTypeBadges(t.types)}</span>` : ""}
        ${cityTxt}${who}
        ${trMergedBadgeHtml(t)}
      </div>
      ${trMergeDetailHtml(t)}
    </div>`;
  }

  function bindTravelsInteractive(host, rerender) {
    if (!host) return;
    host.querySelectorAll("[data-trv-open-card]").forEach(b => {
      b.onclick = ev => { ev.stopPropagation(); if (b.dataset.trvOpenCard) openProCardModal(b.dataset.trvOpenCard); };
    });
    host.querySelectorAll("[data-trv-merge]").forEach(b => {
      b.onclick = ev => {
        ev.stopPropagation();
        const key = b.dataset.trvMerge;
        const row = b.closest(".trv-trip-row") || host;
        const det = [...row.querySelectorAll("[data-trv-merge-detail]")].find(d => d.dataset.trvMergeDetail === key);
        if (!det) return;
        det.hidden = !det.hidden;
        row.querySelectorAll("[data-trv-merge]").forEach(x => { if (x.classList.contains("trv-merge-badge")) x.setAttribute("aria-expanded", String(!det.hidden)); });
      };
    });
    host.querySelectorAll("[data-trv-toggle-person]").forEach(b => {
      b.onclick = () => {
        const k = b.dataset.trvTogglePerson;
        if (proTravelsCollapsed.has(k)) proTravelsCollapsed.delete(k);
        else proTravelsCollapsed.add(k);
        rerender();
      };
    });
    host.querySelectorAll("[data-trv-focus-person]").forEach(b => {
      b.onclick = () => {
        const nm = b.dataset.trvFocusPerson || "";
        proFilterAssignee = proFilterAssignee.toLowerCase() === nm.toLowerCase() ? "" : nm;
        applyAndRenderProFilteredViews();
      };
    });
    host.querySelectorAll("[data-trv-pick-city]").forEach(b => {
      b.onclick = () => {
        const city = b.dataset.trvPickCity || "";
        proFilterLocation = (proFilterLocation && proFilterLocation.toLowerCase() === city.toLowerCase()) ? "" : city;
        applyAndRenderProFilteredViews();
      };
    });
  }

  function syncProTravelsSegments() {
    $("#proTravelsViewSeg")?.querySelectorAll("[data-trv-view]").forEach(b => {
      const on = b.dataset.trvView === proTravelsView;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", String(on));
    });
    $("#proTravelsGroupSeg")?.querySelectorAll("[data-trv-group]").forEach(b => {
      const on = b.dataset.trvGroup === proTravelsGroup;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", String(on));
    });
  }

  function renderProTravelsKpis(rep) {
    const kpisEl = $("#proTravelsKpis");
    if (!kpisEl) return;
    const T = rep.totals;
    const topLoc = rep.projectTopCities.find(c => c.city !== TRV_NO_LOC);
    const kpis = [
      {
        id: "people", icon: "users", col: "#38bdf8",
        lbl: trT("kpiPeople", null, "Pessoas em viagem"),
        val: trT("kpiPeopleVal", { a: T.travelersCount, b: T.teamCount }, "{a} de {b} pessoas"),
        sub: trT("kpiPeopleSub", { pct: T.travelersPct, n: T.nonTravelersCount }, "{pct}% da equipe viaja • {n} sem viagens"),
        active: proTravelsView !== "all",
        tip: trT("kpiPeopleTip", null, "Clique para alternar entre quem viaja e quem está sem viagens")
      },
      {
        id: "days", icon: "calendar", col: "#10b981",
        lbl: trT("kpiDays", null, "Dias reais em viagem"),
        val: trDays(T.totalDays),
        sub: T.dedupedDays > 0 ? trT("kpiDaysSub", { n: T.dedupedDays }, "{n} dias sobrepostos deduplicados") : trT("kpiDaysSubNone", null, "Sem sobreposições no período"),
        active: proTravelsGroup === "person",
        tip: trT("kpiDaysTip", null, "Soma dos dias únicos de calendário de cada pessoa (zero interseção duplicada)")
      },
      {
        id: "trips", icon: "plane", col: "#a855f7",
        lbl: trT("kpiTrips", null, "Viagens consolidadas"),
        val: String(T.totalTrips),
        sub: trT("kpiTripsSub", { n: T.mergedTrips }, "{n} com atividades unificadas"),
        active: proTravelsGroup === "project",
        tip: trT("kpiTripsTip", null, "Missões simultâneas no mesmo local contam como 1 deslocamento")
      },
      {
        id: "dest", icon: "mapPin", col: "#f59e0b",
        lbl: trT("kpiDest", null, "Localidades / Destinos"),
        val: String(T.destinationsCount),
        sub: topLoc ? trT("kpiDestSub", { city: topLoc.city, n: topLoc.days }, "Principal: {city} • {n}d") : trT("kpiDestNone", null, "Nenhuma localidade no filtro"),
        active: proTravelsGroup === "location",
        tip: trT("kpiDestTip", null, "Cidades distintas atendidas no filtro atual")
      }
    ];
    kpisEl.innerHTML = kpis.map(k => `
      <button type="button" class="kpi trv-kpi${k.active ? " is-active" : ""}" style="--c:${k.col}" data-trv-kpi="${k.id}" title="${core.esc(k.tip)}" aria-pressed="${k.active}">
        <span class="trv-kpi-ico">${trIco(k.icon, 16)}</span>
        <span class="trv-kpi-body">
          <span class="lbl">${core.esc(k.lbl)}</span>
          <span class="val">${core.esc(k.val)}</span>
          <span class="sub">${core.esc(k.sub)}</span>
        </span>
      </button>`).join("");
    kpisEl.querySelectorAll("[data-trv-kpi]").forEach(b => {
      b.onclick = () => {
        const id = b.dataset.trvKpi;
        if (id === "people") proTravelsView = proTravelsView === "travelers" ? "home" : (proTravelsView === "home" ? "all" : "travelers");
        else if (id === "days") proTravelsGroup = "person";
        else if (id === "trips") proTravelsGroup = "project";
        else if (id === "dest") proTravelsGroup = "location";
        renderProTravels();
      };
    });
  }

  function renderProTravelsPersonCards(rep, host, rerender) {
    const peopleByKey = new Map(rep.people.map(p => [p.key, p]));
    let members = rep.team.slice();
    if (proTravelsView === "travelers") members = members.filter(m => m.travels);
    else if (proTravelsView === "home") members = members.filter(m => !m.travels);
    members.sort((a, b) => {
      const pa = peopleByKey.get(a.key);
      const pb = peopleByKey.get(b.key);
      return (pb?.totalDays || 0) - (pa?.totalDays || 0) || a.name.localeCompare(b.name);
    });
    if (!members.length) {
      host.innerHTML = `<div class="card trv-empty-inline">${trIco("info", 16)} ${core.esc(proTravelsView === "home" ? trT("emptyHome", null, "Todos da equipe possuem viagens no período.") : trT("emptyTravelers", null, "Ninguém viaja no período/filtro atual."))}</div>`;
      return;
    }
    host.innerHTML = `<div class="trv-person-grid">${members.map(m => {
      const p = peopleByKey.get(m.key);
      const col = colorForAssignee(m.name);
      const isFocused = proFilterAssignee && proFilterAssignee.toLowerCase() === m.key;
      if (!p) {
        return `<article class="card trv-person is-home" style="--p-col:${core.esc(col.hex)}">
          <header class="trv-person-head">
            <span class="trv-avatar">${core.esc(personInitials(m.name))}</span>
            <div class="trv-person-id">
              <h3 class="trv-person-name">${core.esc(m.name)}</h3>
              <span class="trv-status is-home">${trIco("home", 12)} ${core.esc(trT("statusHome", null, "Sem viagens no período"))}</span>
            </div>
          </header>
        </article>`;
      }
      const collapsed = proTravelsCollapsed.has(p.key);
      const pills = p.topCities.slice().sort((a, b) => b.days - a.days).map(c =>
        `<button type="button" class="trv-loc-pill" data-trv-pick-city="${core.esc(c.city === TRV_NO_LOC ? "" : c.city)}" title="${core.esc(trT("filterCity", null, "Filtrar por esta localidade"))}">${trIco("mapPin", 12)} ${core.esc(trCityLabel(c.city))} • ${core.esc(trDays(c.days))}</button>`
      ).join("");
      const conflictHtml = p.conflicts.length
        ? `<div class="trv-conflict">${trIco("alertTriangle", 14)} <span>${core.esc(trT("conflictLine", { n: p.conflicts.length }, "{n} conflito(s) de localidade na mesma data — dias contados uma única vez"))}: ${p.conflicts.slice(0, 2).map(cf => `${core.esc(trCityLabel(cf.a.city))} × ${core.esc(trCityLabel(cf.b.city))} (${core.esc(trPeriod(cf.overlapStart, cf.overlapEnd))})`).join("; ")}</span></div>`
        : "";
      const blocks = p.consolidated.cities.map(c => `
        <section class="trv-loc-block">
          <header class="trv-loc-head">
            <span class="trv-loc-name">${trIco("mapPin", 14)} ${core.esc(trCityLabel(c.city))}</span>
            <span class="trv-loc-stats"><b>${core.esc(trT("realDays", { n: c.days }, "{n} dias reais"))}</b> · ${core.esc(c.tripCount === 1 ? trT("consTripOne", null, "1 viagem consolidada") : trT("consTripMany", { n: c.tripCount }, "{n} viagens consolidadas"))}</span>
          </header>
          <div class="trv-trip-list">${c.trips.map(t => trTripRowHtml(t)).join("")}</div>
        </section>`).join("");
      return `<article class="card trv-person${isFocused ? " is-focused" : ""}" style="--p-col:${core.esc(col.hex)}">
        <header class="trv-person-head">
          <span class="trv-avatar">${core.esc(p.initials)}</span>
          <div class="trv-person-id">
            <h3 class="trv-person-name">${core.esc(p.name)}</h3>
            <div class="trv-person-badges">
              <span class="trv-status is-travel">${trIco("plane", 12)} ${core.esc(trT("statusTravel", null, "Viajando"))}</span>
              <span class="trv-metric"><b>${p.totalDays}</b> ${core.esc(trT("metricRealDays", null, "dias reais"))}</span>
              <span class="trv-metric"><b>${p.tripCount}</b> ${core.esc(trT("metricTrips", null, "viagens"))}</span>
              <span class="trv-metric"><b>${core.num(p.avgDays, 1)}</b> ${core.esc(trT("metricAvg", null, "média (d)"))}</span>
              <span class="trv-metric"><b>${p.uniqueCitiesCount}</b> ${core.esc(trT("metricLocations", null, "localidades"))}</span>
            </div>
          </div>
          <div class="trv-person-actions">
            <button type="button" class="btn ${isFocused ? "primary" : "ghost"} small" data-trv-focus-person="${core.esc(p.name)}" title="${core.esc(isFocused ? trT("unfocus", null, "Remover foco") : trT("focus", null, "Focar nesta pessoa"))}">${trIco(isFocused ? "x" : "eye", 13)}</button>
            <button type="button" class="btn ghost small trv-collapse-btn${collapsed ? "" : " is-open"}" data-trv-toggle-person="${core.esc(p.key)}" aria-expanded="${!collapsed}" title="${core.esc(collapsed ? trT("expand", null, "Expandir") : trT("collapse", null, "Recolher"))}">${trIco("chevronDown", 14)}</button>
          </div>
        </header>
        <div class="trv-loc-pills">${pills}</div>
        ${conflictHtml}
        ${collapsed ? "" : `<div class="trv-loc-blocks">${blocks}</div>`}
      </article>`;
    }).join("")}</div>`;
    bindTravelsInteractive(host, rerender);
  }

  function renderProTravelsProject(rep, host, rerender) {
    const rows = rep.consolidation.projectRows;
    if (!rows.length) {
      host.innerHTML = `<div class="card trv-empty-inline">${trIco("info", 16)} ${core.esc(trT("emptyTravelers", null, "Ninguém viaja no período/filtro atual."))}</div>`;
      return;
    }
    host.innerHTML = `<article class="card trv-panorama">
      <header class="trv-panorama-head">
        <h3>${trIco("globe", 16)} ${core.esc(trT("panoramaTitle", null, "Panorama geral do projeto"))}</h3>
        <span class="muted small">${core.esc(trT("panoramaSub", null, "Deslocamentos em ordem cronológica — missões idênticas da equipe aparecem em uma única linha com seus viajantes"))}</span>
      </header>
      <div class="trv-trip-list">${rows.map(r => trTripRowHtml(r.trip, { showCity: true, travelers: r.travelers })).join("")}</div>
    </article>`;
    bindTravelsInteractive(host, rerender);
  }

  function renderProTravelsLocations(rep, host, rerender) {
    const locs = rep.consolidation.locations;
    if (!locs.length) {
      host.innerHTML = `<div class="card trv-empty-inline">${trIco("info", 16)} ${core.esc(trT("emptyTravelers", null, "Ninguém viaja no período/filtro atual."))}</div>`;
      return;
    }
    host.innerHTML = `<div class="trv-person-grid">${locs.map(l => `
      <article class="card trv-person trv-location-card">
        <header class="trv-person-head">
          <span class="trv-avatar trv-avatar-loc">${trIco("mapPin", 16)}</span>
          <div class="trv-person-id">
            <h3 class="trv-person-name">${core.esc(trCityLabel(l.city))}</h3>
            <div class="trv-person-badges">
              <span class="trv-metric"><b>${l.days}</b> ${core.esc(trT("metricPersonDays", null, "dias reais (soma por pessoa)"))}</span>
              <span class="trv-metric"><b>${l.tripCount}</b> ${core.esc(trT("metricTrips", null, "viagens"))}</span>
              <span class="trv-metric"><b>${l.people.length}</b> ${core.esc(trT("metricPeople", null, "pessoas"))}</span>
            </div>
          </div>
        </header>
        <div class="trv-loc-blocks">${l.people.map(pp => `
          <section class="trv-loc-block">
            <header class="trv-loc-head">
              <span class="trv-loc-name">${trIco("user", 14)} ${core.esc(pp.name)}</span>
              <span class="trv-loc-stats"><b>${core.esc(trT("realDays", { n: pp.days }, "{n} dias reais"))}</b> · ${core.esc(pp.tripCount === 1 ? trT("consTripOne", null, "1 viagem consolidada") : trT("consTripMany", { n: pp.tripCount }, "{n} viagens consolidadas"))}</span>
            </header>
            <div class="trv-trip-list">${pp.trips.map(t => trTripRowHtml(t)).join("")}</div>
          </section>`).join("")}
        </div>
      </article>`).join("")}</div>`;
    bindTravelsInteractive(host, rerender);
  }

  function renderProTravelsCharts(rep) {
    const emptyChartHtml = `<p class="muted small" style="padding:18px 0;text-align:center">${core.esc(trT("chartEmpty", null, "Sem deslocamentos para exibir neste filtro."))}</p>`;
    const togglePersonFilter = personName => {
      if (!personName) return;
      proFilterAssignee = proFilterAssignee.toLowerCase() === personName.toLowerCase() ? "" : personName;
      applyAndRenderProFilteredViews();
    };
    const hbarRow = (attr, tip, dot, label, valHtml, pct, fill) => `<button type="button" class="pro-map-hbar-row" ${attr} data-tooltip="${core.esc(tip)}">
        <div class="pro-map-hbar-top"><span class="pro-map-hbar-lbl"><span class="pro-map-hbar-dot" style="background:${core.esc(dot)}"></span>${core.esc(label)}</span><b class="pro-map-hbar-val">${valHtml}</b></div>
        <div class="pro-map-hbar-track"><div class="pro-map-hbar-fill" style="width:${pct}%;background:${core.esc(fill)}"></div></div>
      </button>`;

    const cTrips = $("#proTravelsChartTripsByPerson");
    if (cTrips) {
      if (!rep.people.length) cTrips.innerHTML = emptyChartHtml;
      else {
        const list = rep.people.slice().sort((a, b) => b.tripCount - a.tripCount || b.totalDays - a.totalDays);
        const maxT = Math.max(1, ...list.map(p => p.tripCount));
        cTrips.innerHTML = `<div class="pro-map-hbars">${list.map(p => hbarRow(`data-travel-pick-person="${core.esc(p.name)}"`, `${p.name}: ${trTrips(p.tripCount)} · ${trDays(p.totalDays)}`, p.color.hex, p.name, core.esc(trTrips(p.tripCount)), Math.max(6, Math.round((p.tripCount / maxT) * 100)), p.color.hex)).join("")}</div>`;
      }
    }
    const cDays = $("#proTravelsChartDaysByPerson");
    if (cDays) {
      if (!rep.people.length) cDays.innerHTML = emptyChartHtml;
      else {
        const list = rep.people.slice().sort((a, b) => b.totalDays - a.totalDays);
        const maxD = Math.max(1, ...list.map(p => p.totalDays));
        cDays.innerHTML = `<div class="pro-map-hbars">${list.map(p => hbarRow(`data-travel-pick-person="${core.esc(p.name)}"`, `${p.name}: ${trDays(p.totalDays)} · Ø ${core.num(p.avgDays, 1)}d`, p.color.hex, p.name, `${core.esc(trDays(p.totalDays))} <span class="muted">(Ø ${core.num(p.avgDays, 1)}d)</span>`, Math.max(6, Math.round((p.totalDays / maxD) * 100)), p.color.hex)).join("")}</div>`;
      }
    }
    const cDonut = $("#proTravelsChartShareDonut");
    if (cDonut) {
      if (!rep.people.length || rep.totalPersonDays <= 0) cDonut.innerHTML = emptyChartHtml;
      else {
        const byDays = rep.people.slice().sort((a, b) => b.totalDays - a.totalDays);
        const R = 58;
        const C = 2 * Math.PI * R;
        let acc = 0;
        const segs = byDays.map(p => {
          const frac = p.totalDays / rep.totalPersonDays;
          const len = Math.max(2, frac * C);
          const off = -acc;
          acc += frac * C;
          return `<circle cx="90" cy="90" r="${R}" fill="none" stroke="${core.esc(p.color.hex)}" stroke-width="20" stroke-dasharray="${len.toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${off.toFixed(2)}" transform="rotate(-90 90 90)"><title>${core.esc(p.name)}: ${core.esc(trDays(p.totalDays))} (${Math.round(frac * 100)}%)</title></circle>`;
        }).join("");
        const legend = byDays.map(p => `<button type="button" class="pro-travels-donut-leg-item" data-travel-pick-person="${core.esc(p.name)}"><span class="pro-map-hbar-dot" style="background:${core.esc(p.color.hex)}"></span><span class="pro-travels-donut-name">${core.esc(p.name)}</span><b>${Math.round((p.totalDays / rep.totalPersonDays) * 100)}%</b><span class="muted small">(${p.totalDays}d)</span></button>`).join("");
        cDonut.innerHTML = `<div class="pro-travels-donut-wrap"><div class="pro-travels-donut-svg-box"><svg viewBox="0 0 180 180" width="164" height="164" role="img" aria-label="${core.esc(trT("chartShare", null, "Participação nos dias reais de viagem"))}"><circle cx="90" cy="90" r="${R}" fill="none" stroke="var(--border)" stroke-width="20"></circle>${segs}</svg><div class="pro-travels-donut-center"><strong>${rep.totalPersonDays}d</strong><span>${core.esc(trT("kpiPeopleVal", { a: rep.people.length, b: rep.teamCount }, "{a} de {b} pessoas"))}</span></div></div><div class="pro-travels-donut-legend">${legend}</div></div>`;
      }
    }
    const cDestGen = $("#proTravelsChartDestGeneral");
    if (cDestGen) {
      const gen = rep.projectTopCities.filter(c => c.city !== TRV_NO_LOC).slice(0, 8);
      if (!gen.length) cDestGen.innerHTML = emptyChartHtml;
      else {
        const palette = ["#2563eb", "#0ea5e9", "#10b981", "#8b5cf6", "#f59e0b", "#ec4899", "#14b8a6", "#6366f1"];
        const maxD = Math.max(1, ...gen.map(d => d.days));
        cDestGen.innerHTML = `<div class="pro-map-hbars">${gen.map((d, i) => hbarRow(`data-travel-pick-city="${core.esc(d.city)}"`, `${d.city}: ${trTrips(d.trips)} · ${trDays(d.days)}`, palette[i % 8], d.city, `${core.esc(trDays(d.days))} <span class="muted">(${core.esc(trTrips(d.trips))})</span>`, Math.max(10, Math.round((d.days / maxD) * 100)), palette[i % 8])).join("")}</div>`;
      }
    }
    const cDest = $("#proTravelsChartDestByPerson");
    if (cDest) {
      if (!rep.destStacked.length) cDest.innerHTML = emptyChartHtml;
      else {
        const top = rep.destStacked.slice(0, 8);
        const maxT = Math.max(1, ...top.map(d => d.days));
        cDest.innerHTML = `<div class="pro-map-hbars">${top.map(d => {
          const pSegs = [...d.byPerson.values()].sort((a, b) => b.days - a.days);
          const segHtml = pSegs.map(ps => `<span class="pro-travels-seg" style="width:${((ps.days / Math.max(1, d.days)) * 100).toFixed(2)}%;background:${core.esc(ps.color)}" title="${core.esc(`${ps.name}: ${trDays(ps.days)}`)}"></span>`).join("");
          return `<div class="pro-map-hbar-row" tabindex="0" data-tooltip="${core.esc(`${d.city}: ${pSegs.map(ps => `${ps.name} ${ps.days}d`).join(", ")}`)}">
            <div class="pro-map-hbar-top"><span class="pro-map-hbar-lbl">${trIco("mapPin", 12)} ${core.esc(d.city)}</span><b class="pro-map-hbar-val">${core.esc(trDays(d.days))}</b></div>
            <div class="pro-map-hbar-track"><div class="pro-travels-stacked-fill" style="width:${Math.max(10, Math.round((d.days / maxT) * 100))}%">${segHtml}</div></div>
          </div>`;
        }).join("")}</div>`;
      }
    }
    const cMonthly = $("#proTravelsChartMonthlyStacked");
    if (cMonthly) {
      if (!rep.monthsSorted.length) cMonthly.innerHTML = emptyChartHtml;
      else {
        const maxM = Math.max(1, ...rep.monthsSorted.map(m => m.days));
        cMonthly.innerHTML = `<div class="pro-vbars-chart pro-travels-monthly-chart">${rep.monthsSorted.map(m => {
          const [yr, mo] = m.ym.split("-");
          const lbl = `${core.MON[parseInt(mo, 10) - 1]}/${yr.slice(2)}`;
          const pSegs = [...m.byPerson.values()].sort((a, b) => b.days - a.days);
          const stack = pSegs.map(ps => `<div class="pro-travels-vseg" style="height:${((ps.days / Math.max(1, m.days)) * 100).toFixed(2)}%;background:${core.esc(ps.color)}" title="${core.esc(`${ps.name}: ${trDays(ps.days)}`)}"></div>`).join("");
          return `<div class="pro-vbar-col pro-travels-mcol" tabindex="0" data-tooltip="${core.esc(`${lbl}: ${trDays(m.days)} · ${trTrips(m.trips)}`)}">
            <span class="pro-vbar-val">${m.days}d</span>
            <div class="pro-travels-vcol-track"><div class="pro-travels-vcol-stack" style="height:${Math.max(14, Math.round((m.days / maxM) * 100))}%">${stack}</div></div>
            <span class="pro-vbar-lbl">${lbl}</span>
          </div>`;
        }).join("")}</div>`;
      }
    }
    const cHeat = $("#proTravelsChartHeatmap");
    if (cHeat) {
      if (!rep.people.length || !rep.monthsSorted.length) cHeat.innerHTML = emptyChartHtml;
      else {
        let maxCell = 1;
        rep.people.forEach(p => p.monthsMap.forEach(m => { if (m.days > maxCell) maxCell = m.days; }));
        const head = rep.monthsSorted.map(m => { const [yr, mo] = m.ym.split("-"); return `<th>${core.MON[parseInt(mo, 10) - 1]}/${yr.slice(2)}</th>`; }).join("");
        const body = rep.people.map(p => `<tr class="pro-travels-heat-row" data-travel-pick-person="${core.esc(p.name)}">
            <td class="heat-person"><span class="pro-map-hbar-dot" style="background:${core.esc(p.color.hex)}"></span><strong>${core.esc(p.name)}</strong></td>
            ${rep.monthsSorted.map(m => {
              const pm = p.monthsMap.get(m.ym);
              if (!pm) return `<td class="heat-empty">—</td>`;
              const alpha = (0.18 + Math.min(1, pm.days / maxCell) * 0.56).toFixed(2);
              return `<td class="heat-cell" style="--hc:${core.esc(p.color.hex)};--ha:${alpha}" title="${core.esc(`${p.name} ${m.ym}: ${trDays(pm.days)} · ${trTrips(pm.trips)}`)}"><strong>${pm.days}d</strong><span>${pm.trips}v</span></td>`;
            }).join("")}
            <td class="heat-total"><b>${p.totalDays}d</b> · ${p.tripCount}v</td>
          </tr>`).join("");
        cHeat.innerHTML = `<table class="pro-travels-heatmap-table"><thead><tr><th>${core.esc(trT("colPerson", null, "Responsável"))}</th>${head}<th>${core.esc(trT("colTotal", null, "Total"))}</th></tr></thead><tbody>${body}</tbody></table>`;
      }
    }
    const grid = $("#proTravelsChartsGrid");
    grid?.querySelectorAll("[data-travel-pick-person]").forEach(b => { b.onclick = () => togglePersonFilter(b.dataset.travelPickPerson); });
    grid?.querySelectorAll("[data-travel-pick-city]").forEach(b => {
      b.onclick = () => {
        const city = b.dataset.travelPickCity || "";
        proFilterLocation = (proFilterLocation && proFilterLocation.toLowerCase() === city.toLowerCase()) ? "" : city;
        applyAndRenderProFilteredViews();
      };
    });
  }

  function renderProTravelsTable(rep, rerender) {
    const tblCount = $("#proTravelsTableCountBadge");
    if (tblCount) tblCount.textContent = trTrips(rep.entries.length);
    const sorted = rep.entries.slice().sort((a, b) => {
      const dir = proTravelsTableSort.dir === "desc" ? -1 : 1;
      const col = proTravelsTableSort.col;
      if (col === "person") return dir * a.personName.localeCompare(b.personName);
      if (col === "name") return dir * String(a.combinedTitle).localeCompare(String(b.combinedTitle));
      if (col === "city") return dir * a.city.localeCompare(b.city);
      if (col === "days") return dir * (a.dur - b.dur);
      return dir * String(a.start).localeCompare(String(b.start));
    });
    const tableEl = $("#proTravelsTable");
    if (tableEl) {
      const arrow = col => proTravelsTableSort.col === col ? (proTravelsTableSort.dir === "asc" ? " ▲" : " ▼") : "";
      tableEl.innerHTML = `<thead><tr>
          <th><button type="button" class="pro-map-sort-th" data-trv-sort="person">${core.esc(trT("colPerson", null, "Responsável"))}${arrow("person")}</button></th>
          <th><button type="button" class="pro-map-sort-th" data-trv-sort="name">${core.esc(trT("colMission", null, "Viagem / Missão"))}${arrow("name")}</button></th>
          <th><button type="button" class="pro-map-sort-th" data-trv-sort="city">${core.esc(trT("colLocation", null, "Localidade"))}${arrow("city")}</button></th>
          <th><button type="button" class="pro-map-sort-th" data-trv-sort="start">${core.esc(trT("colPeriod", null, "Período"))}${arrow("start")}</button></th>
          <th class="num"><button type="button" class="pro-map-sort-th" data-trv-sort="days">${core.esc(trT("colRealDays", null, "Dias reais"))}${arrow("days")}</button></th>
        </tr></thead>
        <tbody>${sorted.map(e => `<tr class="pro-map-trip-row trv-trip-tr">
            <td><span class="pro-assignee-badge" style="--asg-bg:${e.personColor.bg};--asg-fg:${e.personColor.fg};--asg-bd:${e.personColor.bd}">${core.esc(e.personName)}</span></td>
            <td><div class="trv-cell-title"><strong>${core.esc(e.combinedTitle)}</strong><span class="trv-type-row">${trTypeBadges(e.trip.types)}</span>${trMergedBadgeHtml(e.trip)}</div>${trMergeDetailHtml(e.trip)}</td>
            <td>${trIco("mapPin", 12)} ${core.esc(trCityLabel(e.city))}</td>
            <td class="nowrap">${core.esc(trPeriod(e.start, e.end))}</td>
            <td class="num"><span class="pro-map-dur-pill">${core.esc(trDays(e.dur))}</span></td>
          </tr>`).join("") || `<tr><td colspan="5" class="muted" style="text-align:center;padding:20px">${core.esc(trT("emptyTravelers", null, "Ninguém viaja no período/filtro atual."))}</td></tr>`}</tbody>`;
      tableEl.querySelectorAll("[data-trv-sort]").forEach(btn => {
        btn.onclick = () => {
          const col = btn.dataset.trvSort;
          if (proTravelsTableSort.col === col) proTravelsTableSort.dir = proTravelsTableSort.dir === "asc" ? "desc" : "asc";
          else { proTravelsTableSort.col = col; proTravelsTableSort.dir = col === "days" ? "desc" : "asc"; }
          rerender();
        };
      });
      tableEl.querySelectorAll("tr.trv-trip-tr").forEach((tr, idx) => {
        tr.onclick = ev => {
          if (ev.target.closest("button")) return;
          const e = sorted[idx];
          if (e && e.trip.mergedCount <= 1) openProCardModal(e.trip.cardIds[0]);
        };
      });
      bindTravelsInteractive(tableEl, rerender);
    }
    const mobileEl = $("#proTravelsMobileCards");
    if (mobileEl) {
      mobileEl.innerHTML = sorted.map(e => `<div class="m-card pro-map-mcard trv-mcard">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px">
            <span class="pro-assignee-badge" style="--asg-bg:${e.personColor.bg};--asg-fg:${e.personColor.fg};--asg-bd:${e.personColor.bd}">${core.esc(e.personName)}</span>
            <span class="pro-map-dur-pill">${core.esc(trDays(e.dur))}</span>
          </div>
          ${trTripRowHtml(e.trip, { showCity: true })}
        </div>`).join("") || `<p class="muted small" style="text-align:center;padding:14px">${core.esc(trT("emptyTravelers", null, "Ninguém viaja no período/filtro atual."))}</p>`;
      bindTravelsInteractive(mobileEl, rerender);
    }
  }

  function renderProTravels(filteredCardsOpt) {
    const viewEl = $("#view-pro-travels");
    if (!viewEl) return;
    const cards = filteredCardsOpt || applyProUnifiedFilters(getProSortedActivities());
    const rep = buildProTravelsAnalytics(cards);
    proTravelsLastReport = rep;
    proTravelTripRegistry.clear();
    rep.consolidation.trips.forEach(t => proTravelTripRegistry.set(t.key, t));
    const T = rep.totals;
    const rerender = () => renderProTravels(cards);

    syncProTravelsSegments();
    const badge = $("#proTravelsCountBadge");
    if (badge) badge.textContent = trT("countBadge", { trips: T.totalTrips, a: T.travelersCount, b: T.teamCount, days: T.totalDays }, "{trips} viagens · {a}/{b} pessoas · {days}d");

    const emptyEl = $("#proTravelsEmptyBanner");
    if (emptyEl) {
      if (!T.totalTrips) {
        emptyEl.hidden = false;
        emptyEl.innerHTML = `<div class="pro-travels-empty-inner">
            <div class="trv-empty-ico">${trIco("plane", 28)}</div>
            <h3>${core.esc(trT("emptyTitle", null, "Nenhuma viagem no período/filtro atual"))}</h3>
            <p class="muted small">${core.esc(trT("emptyHint", null, "Marque \"Viaja\" no responsável do cartão (com datas de Ida/Regresso) para que a viagem entre automaticamente no painel, no Controle e no Dashboard."))}</p>
            <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:4px">
              <button type="button" class="btn primary small" id="btnProTravelsEmptyAdd">${trIco("plus", 14)} ${core.esc(trT("newCard", null, "Novo cartão"))}</button>
            </div>
          </div>`;
        const addB = $("#btnProTravelsEmptyAdd", emptyEl);
        if (addB) addB.onclick = () => openProCardModal();
      } else {
        emptyEl.hidden = true;
        emptyEl.innerHTML = "";
      }
    }

    renderProTravelsKpis(rep);

    const mainHost = $("#proTravelsMain");
    if (mainHost) {
      const titleEl = $("#proTravelsMainTitle");
      const groupTitles = {
        person: trT("groupPersonTitle", null, "Por responsável → localidade → missões"),
        project: trT("groupProjectTitle", null, "Panorama geral do projeto"),
        location: trT("groupLocationTitle", null, "Por localidade → responsável → missões")
      };
      if (titleEl) titleEl.textContent = groupTitles[proTravelsGroup] || groupTitles.person;
      if (proTravelsGroup === "project") renderProTravelsProject(rep, mainHost, rerender);
      else if (proTravelsGroup === "location") renderProTravelsLocations(rep, mainHost, rerender);
      else renderProTravelsPersonCards(rep, mainHost, rerender);
    }

    renderProTravelsCharts(rep);
    renderProTravelsTable(rep, rerender);
  }

  /* ---------- 2D. MOTOR FINANCEIRO DE VIAGENS (FORÇAS ARMADAS 2026) + ABA CONTROLE ---------- */
  const DEFAULT_TRAVEL_FINANCE_RANKS = [
    { id: "alm_esq",   name: "Almirante de Esquadra / Gen Ex / Ten-Brig", circle: "B", soldo: 14711, irPct: 27.5 },
    { id: "vice_alm",  name: "Vice-Almirante / Gen Div / Maj-Brig",       circle: "B", soldo: 14100, irPct: 27.5 },
    { id: "contra_alm",name: "Contra-Almirante / Gen Bda / Brig",         circle: "B", soldo: 13639, irPct: 27.5 },
    { id: "cmg_cel",   name: "Capitão de Mar e Guerra / Coronel",         circle: "C", soldo: 12505, irPct: 27.5 },
    { id: "cf_tencel", name: "Capitão de Fragata / Tenente-Coronel",      circle: "C", soldo: 12285, irPct: 27.5 },
    { id: "cc_maj",    name: "Capitão de Corveta / Major",                circle: "C", soldo: 12108, irPct: 27.5 },
    { id: "ct_cap",    name: "Capitão-Tenente / Capitão",                 circle: "D", soldo: 9976,  irPct: 27.5 },
    { id: "1ten",      name: "Primeiro-Tenente",                          circle: "D", soldo: 9004,  irPct: 27.5 },
    { id: "2ten",      name: "Segundo-Tenente",                           circle: "D", soldo: 8179,  irPct: 27.5 },
    { id: "gm_asp",    name: "Guarda-Marinha / Aspirante a Oficial",      circle: "D", soldo: 7988,  irPct: 27.5 },
    { id: "so_st",     name: "Suboficial / Subtenente",                   circle: "E", soldo: 6737,  irPct: 27.5 },
    { id: "1sgt",      name: "Primeiro-Sargento",                         circle: "E", soldo: 5988,  irPct: 27.5 },
    { id: "2sgt",      name: "Segundo-Sargento",                          circle: "E", soldo: 5209,  irPct: 27.5 },
    { id: "3sgt",      name: "Terceiro-Sargento",                         circle: "E", soldo: 4177,  irPct: 27.5 },
    { id: "cb_tm",     name: "Cabo (engajado) / Taifeiro-Mor",            circle: "G", soldo: 2869,  irPct: 0 },
    { id: "sd1_mn",    name: "Soldado 1ª Cl (esp/eng) / Marinheiro",      circle: "G", soldo: 2103,  irPct: 0 },
    { id: "sd2",       name: "Soldado 2ª Cl (eng) / Soldado Exército",    circle: "G", soldo: 1927,  irPct: 0 },
    { id: "recruta",   name: "Recruta / Soldado não engajado",            circle: "G", soldo: 1177,  irPct: 0 }
  ];

  const DEFAULT_TRAVEL_FINANCE_DIARIAS = [
    { circle: "A", desc: "Comandantes das Forças e Natureza Especial",                 f1: 800, f2: 700, f3: 650 },
    { circle: "B", desc: "Oficiais-Generais",                                          f1: 600, f2: 515, f3: 455 },
    { circle: "C", desc: "Oficiais-Superiores (Cel/CMG, Ten Cel/CF, Maj/CC)",          f1: 510, f2: 450, f3: 395 },
    { circle: "D", desc: "Oficiais-Intermediários, Subalternos, GM e Asp Of",          f1: 425, f2: 380, f3: 335 },
    { circle: "E", desc: "Suboficiais, Subtenentes, Sargentos, Aspirantes e Cadetes",  f1: 425, f2: 380, f3: 335 },
    { circle: "F", desc: "Alunos CFOAv, CPOR/NPOR, Colégio Naval e Esc. Prep.",        f1: 355, f2: 315, f3: 280 },
    { circle: "G", desc: "Demais Praças e Praças Especiais",                           f1: 355, f2: 315, f3: 280 }
  ];

  const DEFAULT_TRAVEL_FINANCE_CITIES_F1 = [
    "Brasília", "Manaus", "Rio de Janeiro", "São Paulo"
  ];

  const DEFAULT_TRAVEL_FINANCE_CITIES_F2 = [
    "Aracaju", "Belém", "Belo Horizonte", "Boa Vista", "Campo Grande", "Cuiabá",
    "Curitiba", "Florianópolis", "Fortaleza", "Goiânia", "João Pessoa", "Macapá",
    "Maceió", "Natal", "Palmas", "Porto Alegre", "Porto Velho", "Recife",
    "Rio Branco", "Salvador", "São Luís", "Teresina", "Vitória"
  ];

  function createDefaultTravelFinanceConfig() {
    return {
      gratRepPct: 2,
      ranks: DEFAULT_TRAVEL_FINANCE_RANKS.map(r => ({ ...r })),
      diarias: DEFAULT_TRAVEL_FINANCE_DIARIAS.map(d => ({ ...d })),
      citiesF1: [...DEFAULT_TRAVEL_FINANCE_CITIES_F1],
      citiesF2: [...DEFAULT_TRAVEL_FINANCE_CITIES_F2],
      assigneeRanks: {}
    };
  }

  function getTravelFinanceConfig(stOpt = null) {
    const st = stOpt || core?.getState?.() || {};
    const raw = st.params?.travelFinance;
    const def = createDefaultTravelFinanceConfig();
    if (!raw || typeof raw !== "object") return def;
    return {
      gratRepPct: (raw.gratRepPct != null && isFinite(Number(raw.gratRepPct))) ? Math.max(0, Number(raw.gratRepPct)) : def.gratRepPct,
      ranks: Array.isArray(raw.ranks) && raw.ranks.length
        ? raw.ranks.map((r, i) => ({
            id: String(r?.id || `rank_${i}`),
            name: String(r?.name || "Posto").trim() || "Posto",
            circle: ["A", "B", "C", "D", "E", "F", "G"].includes(String(r?.circle || "").toUpperCase()) ? String(r.circle).toUpperCase() : "D",
            soldo: Math.max(0, Number(r?.soldo) || 0),
            irPct: Math.max(0, Math.min(100, Number(r?.irPct) || 0))
          }))
        : def.ranks,
      diarias: Array.isArray(raw.diarias) && raw.diarias.length
        ? raw.diarias.map(d => ({
            circle: String(d?.circle || "G").toUpperCase(),
            desc: String(d?.desc || ""),
            f1: Math.max(0, Number(d?.f1) || 0),
            f2: Math.max(0, Number(d?.f2) || 0),
            f3: Math.max(0, Number(d?.f3) || 0)
          }))
        : def.diarias,
      citiesF1: Array.isArray(raw.citiesF1)
        ? raw.citiesF1.map(c => String(c || "").trim()).filter(Boolean)
        : def.citiesF1,
      citiesF2: Array.isArray(raw.citiesF2)
        ? raw.citiesF2.map(c => String(c || "").trim()).filter(Boolean)
        : def.citiesF2,
      assigneeRanks: raw.assigneeRanks && typeof raw.assigneeRanks === "object" ? { ...raw.assigneeRanks } : {}
    };
  }

  function ensureWritableTravelFinanceConfig(stOpt = null) {
    const st = stOpt || core.getState();
    if (!st.params || typeof st.params !== "object") st.params = {};
    if (!st.params.travelFinance || typeof st.params.travelFinance !== "object") {
      st.params.travelFinance = createDefaultTravelFinanceConfig();
    } else {
      const normalized = getTravelFinanceConfig(st);
      st.params.travelFinance = normalized;
    }
    return st.params.travelFinance;
  }

  function normalizeCityToken(str) {
    return String(str || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function getCardTravelLocationSafe(card) {
    const eng = window.MyPlanTravelEngine;
    if (eng?.getCardTravelLocation) return eng.getCardTravelLocation(card);
    return String(card?.location || "").trim();
  }

  function classifyLocationTier(rawLocation, cfgOpt = null) {
    const cfg = cfgOpt || getTravelFinanceConfig();
    const clean = String(rawLocation || "").trim();
    if (!clean) return { tier: 3, label: "Faixa 3", short: "F3", desc: "Demais Localidades" };

    // Usa o primeiro segmento (cidade) antes da vírgula ou " - " para evitar confundir cidade do interior com estado (ex: Pirassununga, São Paulo)
    const primarySegment = clean.split(",")[0].split(" - ")[0].trim();
    const segNorm = normalizeCityToken(primarySegment);

    const matchesList = (list) => list.some(city => {
      const cn = normalizeCityToken(city);
      if (!cn) return false;
      if (segNorm === cn) return true;
      const re = new RegExp(`(^|\\s)${cn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\s|$)`);
      return re.test(segNorm);
    });

    if (matchesList(cfg.citiesF1) || /\b(bsb|mao)\b/.test(segNorm)) {
      return { tier: 1, label: "Faixa 1", short: "F1", desc: "BSB / MAO / RJ / SP" };
    }
    if (matchesList(cfg.citiesF2)) {
      return { tier: 2, label: "Faixa 2", short: "F2", desc: "Demais Capitais" };
    }
    return { tier: 3, label: "Faixa 3", short: "F3", desc: "Demais Localidades" };
  }

  function getPersonRankRecord(personName, cfgOpt = null) {
    const cfg = cfgOpt || getTravelFinanceConfig();
    const key = String(personName || "").trim().toLowerCase();
    if (!key) return null;
    let rankId = cfg.assigneeRanks?.[key] || "";
    if (!rankId && cfg.assigneeRanks && typeof cfg.assigneeRanks === "object") {
      // Fallback tolerante: acentos/espaços e identidade canônica (associações de usuários)
      const norm = normalizeCityToken(key);
      let canonKey = "";
      try {
        canonKey = String(resolveCanonicalAssigneeName(personName) || "").trim().toLowerCase();
      } catch (_) { canonKey = ""; }
      const hit = Object.keys(cfg.assigneeRanks).find(k => k === canonKey || normalizeCityToken(k) === norm);
      if (hit) rankId = cfg.assigneeRanks[hit];
    }
    if (!rankId) return null;
    return cfg.ranks.find(r => r.id === rankId) || null;
  }

  const RANK_ABBREV_MAP = {
    alm_esq: "AE / Gen Ex",
    vice_alm: "VA / Gen Div",
    contra_alm: "CA / Gen Bda",
    cmg_cel: "CMG / Cel",
    cf_tencel: "CF / TC",
    cc_maj: "CC / Maj",
    ct_cap: "CT / Cap",
    "1ten": "1º Ten",
    "2ten": "2º Ten",
    gm_asp: "GM / Asp",
    so_st: "SO / ST",
    "1sgt": "1º Sgt",
    "2sgt": "2º Sgt",
    "3sgt": "3º Sgt",
    cb_tm: "Cb / TM",
    sd1_mn: "Sd 1ª / MN",
    sd2: "Sd 2ª",
    recruta: "Recruta"
  };

  function shortRankAbbrev(rank) {
    if (!rank) return "";
    if (RANK_ABBREV_MAP[rank.id]) return RANK_ABBREV_MAP[rank.id];
    const clean = String(rank.name || "").trim();
    if (clean.length <= 12) return clean;
    return `Círc. ${rank.circle || ""}`.trim();
  }

  function computePersonTravelFinance(card, personName, personEntry = null, cfgOpt = null) {
    const cfg = cfgOpt || getTravelFinanceConfig();
    const td = getEffectivePersonTravelDates(card, personEntry);
    const start = td.idaIso;
    const end = td.voltaIso;
    let diffDays = 0;
    if (start && end) {
      const d1 = core.parseD(start);
      const d2 = core.parseD(end);
      if (isFinite(d1) && isFinite(d2)) {
        diffDays = Math.max(0, Math.round((d2 - d1) / 86400000));
      }
    }
    const diasFora = diffDays + 1;
    const diariasQty = diffDays === 0 ? 0.5 : (diffDays + 0.5);
    const tierInfo = classifyLocationTier(getCardTravelLocationSafe(card), cfg);
    const rank = getPersonRankRecord(personName, cfg);
    const diariaRow = rank ? cfg.diarias.find(d => d.circle === rank.circle) : null;
    const diariaBase = diariaRow
      ? (tierInfo.tier === 1 ? diariaRow.f1 : (tierInfo.tier === 2 ? diariaRow.f2 : diariaRow.f3))
      : 0;
    const freeLodging = Boolean(card?.travelFreeLodging);
    const diariaTotal = Math.round(diariasQty * diariaBase * (freeLodging ? 0.5 : 1) * 100) / 100;

    const gratPct = Number(cfg.gratRepPct) >= 0 ? Number(cfg.gratRepPct) : 2;
    const soldo = rank ? (Number(rank.soldo) || 0) : 0;
    const irPct = rank ? (Number(rank.irPct) || 0) : 0;
    const gratBrutaDia = soldo * (gratPct / 100);
    const gratBruta = Math.round(diasFora * gratBrutaDia * 100) / 100;
    const gratLiquida = Math.round(gratBruta * (1 - irPct / 100) * 100) / 100;

    const activeMode = sanitizeTravelMode(personEntry?.travelMode) || sanitizeTravelMode(card?.travelFinanceMode) || "diaria";
    const effectiveDiaria = activeMode === "diaria" ? diariaTotal : 0;
    const effectiveGratBruta = activeMode === "grat_rep" ? gratBruta : 0;
    const effectiveGratLiquida = activeMode === "grat_rep" ? gratLiquida : 0;
    const effectiveTotal = Math.round((effectiveDiaria + effectiveGratLiquida) * 100) / 100;

    return {
      eventStart: String(card?._origStart || card?.start || "").trim(),
      eventEnd: String(card?._origEnd || card?.end || card?._origStart || card?.start || "").trim(),
      start,
      end,
      idaDt: td.idaDt,
      voltaDt: td.voltaDt,
      hasExplicitTravelDates: td.hasExplicitStart || td.hasExplicitEnd,
      diffDays,
      diasFora,
      diariasQty,
      tierInfo,
      rank,
      rankAbbrev: shortRankAbbrev(rank),
      diariaBase,
      freeLodging,
      diariaTotal,
      gratPct,
      soldo,
      irPct,
      gratBruta,
      gratLiquida,
      activeMode,
      effectiveDiaria,
      effectiveGratBruta,
      effectiveGratLiquida,
      effectiveTotal
    };
  }

  // A5: o modo financeiro do cartão (padrão para quem não tem modo próprio) segue o modo
  // efetivo comum dos viajantes; com modos mistos, mantém o padrão e cada pessoa usa o seu.
  function syncCardTravelFinanceMode(card, fallbackMode) {
    if (!card) return;
    const legs = Array.isArray(card.assigneesList) ? card.assigneesList : [];
    const cardDefault = sanitizeTravelMode(card.travelFinanceMode) || "diaria";
    const travelers = legs.filter(e => e && e.travels);
    const pool = travelers.length ? travelers : legs;
    const modes = new Set(pool.map(e => sanitizeTravelMode(e.travelMode) || cardDefault));
    if (modes.size === 1) card.travelFinanceMode = [...modes][0];
    else if (!pool.length && fallbackMode) card.travelFinanceMode = sanitizeTravelMode(fallbackMode) || cardDefault;
  }

  function setCardPersonTravelMode(cardId, personName, nextMode) {
    const mode = sanitizeTravelMode(nextMode) || "diaria";
    const ctx = findProCardContext(cardId);
    if (!ctx) return;
    if (ctx.trip?.role === "viewer") return core.toast("Projeto compartilhado somente para visualização.");
    const card = ctx.activity;
    const list = getCardAssigneeLegs(card);
    const targetLow = String(personName || "").trim().toLowerCase();
    const updatedList = list.map(e => ({
      name: e.name,
      travels: Boolean(e.travels),
      travelMode: e.name.toLowerCase() === targetLow ? mode : sanitizeTravelMode(e.travelMode),
      travelStart: sanitizeTravelDateTime(e.travelStart),
      travelEnd: sanitizeTravelDateTime(e.travelEnd)
    }));
    card.assigneesList = updatedList;
    if (updatedList[0]) {
      card.assignee = updatedList[0].name;
      card.assigneeTravels = Boolean(updatedList[0].travels);
      card.assigneeTravelMode = updatedList[0].travelMode || "";
      card.assigneeTravelStart = updatedList[0].travelStart || "";
      card.assigneeTravelEnd = updatedList[0].travelEnd || "";
    }
    syncCardTravelFinanceMode(card, mode);
    core.saveTripRecord(ctx.trip, trT("modeAppliedTo", { mode: travelModeLabel(mode), name: personName }, "{mode} aplicada para {name}"));
  }

  // Q6: rótulos das modalidades financeiras traduzidos
  function travelModeLabel(mode) {
    const fb = { diaria: "Diária", grat_rep: "Grat. Representação", comissionamento: "Comissionamento" };
    const m = sanitizeTravelMode(mode) || "diaria";
    return trT(`modeName_${m}`, null, fb[m] || fb.diaria);
  }

  /* ---------- TOOLTIP FLUTUANTE EM PRIMEIRO PLANO (Z-INDEX 9999) ---------- */
  let proTooltipInitDone = false;
  function initProFloatingTooltips() {
    if (proTooltipInitDone) return;
    proTooltipInitDone = true;
    let tipEl = $("#proFloatingTooltip");
    if (!tipEl) {
      tipEl = document.createElement("div");
      tipEl.id = "proFloatingTooltip";
      tipEl.className = "pro-float-tooltip";
      tipEl.setAttribute("role", "tooltip");
      tipEl.hidden = true;
      document.body.appendChild(tipEl);
    }

    let activeTarget = null;
    const hideTip = () => {
      activeTarget = null;
      tipEl.hidden = true;
    };
    const placeTip = (clientX, clientY, anchorRect = null) => {
      tipEl.hidden = false;
      const w = tipEl.offsetWidth || 220;
      const h = tipEl.offsetHeight || 34;
      const pad = 10;
      let left = anchorRect ? (anchorRect.left + anchorRect.width / 2 - w / 2) : (clientX - w / 2);
      let top = anchorRect ? (anchorRect.top - h - 10) : (clientY - h - 14);
      left = Math.max(pad, Math.min(window.innerWidth - w - pad, left));
      if (top < pad) {
        top = anchorRect ? (anchorRect.bottom + 10) : (clientY + 18);
      }
      if (top + h > window.innerHeight - pad) {
        top = Math.max(pad, window.innerHeight - h - pad);
      }
      tipEl.style.left = `${Math.round(left)}px`;
      tipEl.style.top = `${Math.round(top)}px`;
    };
    const showFor = (el, ev = null) => {
      const txt = el?.getAttribute("data-tooltip") || "";
      if (!txt) return hideTip();
      // Remove title nativo duplicado no primeiro hover preservando texto no data-tooltip
      if (el.hasAttribute("title")) el.removeAttribute("title");
      activeTarget = el;
      tipEl.textContent = txt;
      const rect = el.getBoundingClientRect();
      if (ev && typeof ev.clientX === "number" && (ev.clientX || ev.clientY)) {
        placeTip(ev.clientX, ev.clientY, null);
      } else {
        placeTip(0, 0, rect);
      }
    };

    document.addEventListener("mouseover", ev => {
      const host = ev.target?.closest?.("[data-tooltip]");
      if (host) showFor(host, ev);
      else if (activeTarget) hideTip();
    });
    document.addEventListener("mousemove", ev => {
      if (!activeTarget || tipEl.hidden) return;
      if (!ev.target?.closest?.("[data-tooltip]")) return hideTip();
      placeTip(ev.clientX, ev.clientY, null);
    });
    document.addEventListener("mouseout", ev => {
      if (!activeTarget) return;
      const toHost = ev.relatedTarget?.closest?.("[data-tooltip]");
      if (!toHost || toHost !== activeTarget) hideTip();
    });
    document.addEventListener("focusin", ev => {
      const host = ev.target?.closest?.("[data-tooltip]");
      if (host) showFor(host, null);
    });
    document.addEventListener("focusout", () => hideTip());
    window.addEventListener("scroll", hideTip, true);
  }

  /* ---------- RENDERIZAÇÃO EM PARÂMETROS: PARÂMETROS FINANCEIROS DE VIAGENS (FA 2026) ---------- */
  function renderProTravelFinanceParams(stOpt = null) {
    const card = $("#proTravelFinanceParamsCard");
    if (!card) return;
    const st = stOpt || core.getState();
    const cfg = getTravelFinanceConfig(st);
    const assignees = getAllProAssignees(st.activities);
    const gratPct = Number(cfg.gratRepPct) >= 0 ? Number(cfg.gratRepPct) : 2;

    // Migração única: chaves órfãs (alias, acento, caixa) passam para a chave canônica do responsável
    if (core?.getActiveTrip?.()?.role !== "viewer" && cfg.assigneeRanks && Object.keys(cfg.assigneeRanks).length) {
      let migrated = false;
      assignees.forEach(name => {
        const key = name.toLowerCase();
        if (cfg.assigneeRanks[key]) return;
        const rec = getPersonRankRecord(name, cfg);
        if (rec) {
          const tf = ensureWritableTravelFinanceConfig(st);
          if (!tf.assigneeRanks) tf.assigneeRanks = {};
          tf.assigneeRanks[key] = rec.id;
          cfg.assigneeRanks[key] = rec.id;
          migrated = true;
        }
      });
      if (migrated) core.save?.(undefined, true);
    }

    if ($("#proTfGratPct")) $("#proTfGratPct").value = String(gratPct);

    // 1.1 Pessoas -> Posto / Graduação
    const pplWrap = $("#proTfPeopleRanksWrap");
    if (pplWrap) {
      if (!assignees.length) {
        pplWrap.innerHTML = `<p class="muted small" style="margin:4px 0">Adicione responsáveis na seção <b>"Responsáveis do Projeto"</b> acima para vincular o Posto/Graduação de cada pessoa.</p>`;
      } else {
        const rankOpts = (selId) => `<option value="">— Selecionar Posto / Graduação —</option>`
          + cfg.ranks.map(r => `<option value="${core.esc(r.id)}" ${r.id === selId ? "selected" : ""}>${core.esc(r.name)} (Círc. ${core.esc(r.circle)})</option>`).join("");
        pplWrap.innerHTML = `<div class="pro-tf-people-grid">${assignees.map(name => {
          const key = name.toLowerCase();
          const col = colorForAssignee(name);
          const selRankId = cfg.assigneeRanks?.[key] || "";
          const rank = cfg.ranks.find(r => r.id === selRankId) || null;
          const dRow = rank ? cfg.diarias.find(d => d.circle === rank.circle) : null;
          const gLiq = rank ? (rank.soldo * (gratPct / 100) * (1 - rank.irPct / 100)) : 0;
          const preview = rank
            ? `Círculo <b>${core.esc(rank.circle)}</b> · Diária F1: <b>${core.money(dRow?.f1 || 0)}</b> · Grat. Rep. Líq./dia: <b>${core.money(gLiq)}</b>`
            : `<span class="muted">Sem posto vinculado (cálculo financeiro zerado)</span>`;
          return `<div class="pro-tf-person-row">
            <span class="pro-assignee-badge" style="--asg-bg:${col.bg};--asg-fg:${col.fg};--asg-bd:${col.bd}"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='8' r='4'/><path d='M4 20c0-3.8 3.6-6 8-6s8 2.2 8 6'/></svg> ${core.esc(name)}</span>
            <select data-tf-person-rank="${core.esc(key)}" aria-label="Posto ou graduação de ${core.esc(name)}">${rankOpts(selRankId)}</select>
            <span class="pro-tf-person-prev">${preview}</span>
          </div>`;
        }).join("")}</div>`;

        pplWrap.querySelectorAll("[data-tf-person-rank]").forEach(sel => {
          sel.onchange = () => {
            const tf = ensureWritableTravelFinanceConfig(st);
            if (!tf.assigneeRanks) tf.assigneeRanks = {};
            const pk = sel.dataset.tfPersonRank;
            if (sel.value) tf.assigneeRanks[pk] = sel.value;
            else delete tf.assigneeRanks[pk];
            core.save("Posto/Graduação vinculado com sucesso");
          };
        });
      }
    }

    // 1.2 Tabela de Soldos e Gratificação de Representação
    const ranksTbl = $("#proTfRanksTable");
    if (ranksTbl) {
      const circleOpts = cur => ["A", "B", "C", "D", "E", "F", "G"]
        .map(c => `<option value="${c}" ${c === cur ? "selected" : ""}>${c}</option>`).join("");
      ranksTbl.innerHTML = `
        <thead>
          <tr>
            <th>Posto ou Graduação</th>
            <th style="width:76px;text-align:center">Círculo</th>
            <th style="width:125px" class="num">Soldo (R$)</th>
            <th style="width:115px" class="num">Grat. Bruta (${core.num(gratPct, 1)}%)</th>
            <th style="width:92px" class="num">IR (%)</th>
            <th style="width:115px" class="num">Grat. Líquida</th>
            <th style="width:42px"></th>
          </tr>
        </thead>
        <tbody>
          ${cfg.ranks.map((r, idx) => {
            const bruta = r.soldo * (gratPct / 100);
            const liq = bruta * (1 - r.irPct / 100);
            return `<tr data-tf-rank-idx="${idx}">
              <td><input type="text" class="pro-tf-inp" data-tf-rfield="name" value="${core.esc(r.name)}"></td>
              <td style="text-align:center"><select class="pro-tf-sel" data-tf-rfield="circle">${circleOpts(r.circle)}</select></td>
              <td class="num"><input type="number" step="0.01" min="0" class="pro-tf-inp num" data-tf-rfield="soldo" value="${r.soldo}"></td>
              <td class="num muted">${core.money(bruta)}</td>
              <td class="num"><input type="number" step="0.5" min="0" max="100" class="pro-tf-inp num" data-tf-rfield="irPct" value="${r.irPct}"></td>
              <td class="num"><strong style="color:var(--ok)">${core.money(liq)}</strong></td>
              <td><button type="button" class="icon-btn" data-tf-rank-del="${idx}" title="Remover posto"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button></td>
            </tr>`;
          }).join("")}
        </tbody>`;

      ranksTbl.querySelectorAll("[data-tf-rfield]").forEach(el => {
        el.onchange = () => {
          const tr = el.closest("tr[data-tf-rank-idx]");
          const idx = parseInt(tr?.dataset.tfRankIdx, 10);
          if (!isFinite(idx)) return;
          const tf = ensureWritableTravelFinanceConfig(st);
          const rec = tf.ranks[idx];
          if (!rec) return;
          const field = el.dataset.tfRfield;
          if (field === "name") rec.name = el.value.trim() || rec.name;
          else if (field === "circle") rec.circle = el.value;
          else if (field === "soldo") rec.soldo = Math.max(0, parseFloat(el.value) || 0);
          else if (field === "irPct") rec.irPct = Math.max(0, Math.min(100, parseFloat(el.value) || 0));
          core.save("Tabela de soldos atualizada");
        };
      });
      ranksTbl.querySelectorAll("[data-tf-rank-del]").forEach(btn => {
        btn.onclick = () => {
          const idx = parseInt(btn.dataset.tfRankDel, 10);
          const tf = ensureWritableTravelFinanceConfig(st);
          if (tf.ranks.length <= 1) return core.toast("Mantenha ao menos 1 posto/graduação na tabela.");
          if (!confirm(`Excluir o posto/graduação "${tf.ranks[idx]?.name || ""}" da tabela?`)) return;
          tf.ranks.splice(idx, 1);
          core.save("Posto/Graduação removido da tabela");
        };
      });
    }

    // 1.3 Tabela de Diárias no País (Decreto 12.324/2024)
    const diariasTbl = $("#proTfDiariasTable");
    if (diariasTbl) {
      diariasTbl.innerHTML = `
        <thead>
          <tr>
            <th style="width:68px;text-align:center">Círculo</th>
            <th>Descrição</th>
            <th style="width:130px" class="num">Faixa 1 (BSB/MAO/RJ/SP)</th>
            <th style="width:130px" class="num">Faixa 2 (Demais Capitais)</th>
            <th style="width:130px" class="num">Faixa 3 (Demais Locais)</th>
          </tr>
        </thead>
        <tbody>
          ${cfg.diarias.map((d, idx) => `
            <tr data-tf-diaria-idx="${idx}">
              <td style="text-align:center"><span class="pill"><b>${core.esc(d.circle)}</b></span></td>
              <td><input type="text" class="pro-tf-inp" data-tf-dfield="desc" value="${core.esc(d.desc)}"></td>
              <td class="num"><input type="number" step="1" min="0" class="pro-tf-inp num" data-tf-dfield="f1" value="${d.f1}"></td>
              <td class="num"><input type="number" step="1" min="0" class="pro-tf-inp num" data-tf-dfield="f2" value="${d.f2}"></td>
              <td class="num"><input type="number" step="1" min="0" class="pro-tf-inp num" data-tf-dfield="f3" value="${d.f3}"></td>
            </tr>`).join("")}
        </tbody>`;

      diariasTbl.querySelectorAll("[data-tf-dfield]").forEach(el => {
        el.onchange = () => {
          const tr = el.closest("tr[data-tf-diaria-idx]");
          const idx = parseInt(tr?.dataset.tfDiariaIdx, 10);
          if (!isFinite(idx)) return;
          const tf = ensureWritableTravelFinanceConfig(st);
          const rec = tf.diarias[idx];
          if (!rec) return;
          const field = el.dataset.tfDfield;
          if (field === "desc") rec.desc = el.value.trim();
          else rec[field] = Math.max(0, parseFloat(el.value) || 0);
          core.save("Tabela de diárias atualizada");
        };
      });
    }

    // 1.4 Classificação de Localidades (Faixa 1 e Faixa 2)
    if ($("#proTfCitiesF1")) $("#proTfCitiesF1").value = cfg.citiesF1.join(", ");
    if ($("#proTfCitiesF2")) $("#proTfCitiesF2").value = cfg.citiesF2.join(", ");
  }

  /* ---------- ABA CONTROLE (CONTROLE DE VIAGENS & FINANCEIRO) ---------- */
  let proControlQuickMode = "";
  let proControlQuickYear = "";
  let proControlQuickMonth = "";
  let proControlSummaryTab = "all";
  let proControlTableSort = { col: "start", dir: "asc" };
  let proControlLastReport = null;

  function setCardsPersonTravelMode(cardIds, personName, nextMode) {
    const ids = [...new Set((cardIds || []).map(x => String(x || "").trim()).filter(Boolean))];
    if (ids.length <= 1) return setCardPersonTravelMode(ids[0], personName, nextMode);
    const mode = sanitizeTravelMode(nextMode) || "diaria";
    const targetLow = String(personName || "").trim().toLowerCase();
    const touchedTrips = new Map();
    let blocked = false;
    ids.forEach(id => {
      const ctx = findProCardContext(id);
      if (!ctx) return;
      if (ctx.trip?.role === "viewer") { blocked = true; return; }
      const card = ctx.activity;
      const updatedList = getCardAssigneeLegs(card).map(e => ({
        name: e.name,
        travels: Boolean(e.travels),
        travelMode: e.name.toLowerCase() === targetLow ? mode : sanitizeTravelMode(e.travelMode),
        travelStart: sanitizeTravelDateTime(e.travelStart),
        travelEnd: sanitizeTravelDateTime(e.travelEnd)
      }));
      card.assigneesList = updatedList;
      if (updatedList[0]) {
        card.assignee = updatedList[0].name;
        card.assigneeTravels = Boolean(updatedList[0].travels);
        card.assigneeTravelMode = updatedList[0].travelMode || "";
        card.assigneeTravelStart = updatedList[0].travelStart || "";
        card.assigneeTravelEnd = updatedList[0].travelEnd || "";
      }
      syncCardTravelFinanceMode(card, mode);
      if (ctx.trip) touchedTrips.set(ctx.trip.id || ctx.trip, ctx.trip);
    });
    if (blocked) core.toast(trT("viewerBlocked", null, "Projeto compartilhado somente para visualização."));
    const trips = [...touchedTrips.values()];
    trips.forEach((tr, i) => core.saveTripRecord(tr, `${travelModeLabel(mode)} — ${personName} (${ids.length})`, i < trips.length - 1));
  }

  function renderProControl(filteredCardsOpt) {
    const viewEl = $("#view-pro-control");
    if (!viewEl) return;

    const isBrMil = window.MyPlanI18n ? window.MyPlanI18n.isBrazilianMilitaryEnabled() : true;
    const i18n = window.MyPlanI18n;
    const engine = window.MyPlanTravelEngine;
    const r2 = n => (engine?.round2 ? engine.round2(n) : Math.round((Number(n) || 0) * 100) / 100);
    const ctrlTitleEl = $("#proControlTableTitle");
    const ctrlSubEl = $("#proControlTableSub");
    if (ctrlTitleEl) {
      ctrlTitleEl.textContent = isBrMil
        ? "Controle de Viagens & Financeiro"
        : (i18n?.t("pro.controlTitle", null, "Executive Operations & Travel Control") || "Executive Operations & Travel Control");
    }
    if (ctrlSubEl) {
      ctrlSubEl.textContent = isBrMil
        ? trT("ctrlSubMil", null, "Cada linha é uma viagem consolidada (dias únicos por pessoa): Diárias e GratRep nunca são cobradas em dobro nos dias de interseção.")
        : (i18n?.t("pro.controlSubUniversal", null, "Track business trips, travel allowances (Per Diem), corporate expenses and project milestones") || "");
    }

    const st = core.getState();
    const cfg = getTravelFinanceConfig(st);
    const cards = filteredCardsOpt || applyProUnifiedFilters(getProSortedActivities());

    if ($("#proControlQuickMode") && $("#proControlQuickMode").value !== proControlQuickMode) {
      $("#proControlQuickMode").value = proControlQuickMode;
    }

    // 1) Consolidação base (mesma do painel Viagens/Dashboard) → popula Anos/Meses
    const baseCons = buildTravelConsolidation(cards);
    const allYmSet = new Set();
    (baseCons?.people || []).forEach(p => p.dayList.forEach(d => allYmSet.add(d.slice(0, 7))));
    const allYearsSet = new Set([...allYmSet].map(ym => ym.slice(0, 4)));

    const yearSel = $("#proControlQuickYear");
    if (yearSel) {
      const sortedYears = [...allYearsSet].sort();
      if (proControlQuickYear && !sortedYears.includes(proControlQuickYear)) proControlQuickYear = "";
      yearSel.innerHTML = `<option value="">${core.esc(trT("allYears", null, "Todos os anos"))}</option>`
        + sortedYears.map(y => `<option value="${y}" ${y === proControlQuickYear ? "selected" : ""}>${y}</option>`).join("");
      yearSel.value = proControlQuickYear;
    }
    const monthSel = $("#proControlQuickMonth");
    const sortedYms = [...allYmSet].filter(ym => !proControlQuickYear || ym.startsWith(proControlQuickYear)).sort();
    if (proControlQuickMonth && !sortedYms.includes(proControlQuickMonth)) proControlQuickMonth = "";
    if (monthSel) {
      monthSel.innerHTML = `<option value="">${core.esc(trT("allMonths", null, "Todos os meses"))}</option>` + sortedYms.map(ym => {
        const [yr, mo] = ym.split("-");
        return `<option value="${ym}" ${ym === proControlQuickMonth ? "selected" : ""}>${core.MON[parseInt(mo, 10) - 1]}/${yr}</option>`;
      }).join("");
      monthSel.value = proControlQuickMonth;
    }

    // 2) Recorte rápido Ano/Mês por DIAS (interseção com o período global) — sem duplicar dias entre meses
    let qFrom = "";
    let qTo = "";
    if (proControlQuickMonth) {
      const [yy, mm] = proControlQuickMonth.split("-").map(Number);
      qFrom = `${proControlQuickMonth}-01`;
      qTo = `${proControlQuickMonth}-${String(new Date(Date.UTC(yy, mm, 0)).getUTCDate()).padStart(2, "0")}`;
    } else if (proControlQuickYear) {
      qFrom = `${proControlQuickYear}-01-01`;
      qTo = `${proControlQuickYear}-12-31`;
    }
    const pickMax = (a, b) => (!a ? b : (!b ? a : (a > b ? a : b)));
    const pickMin = (a, b) => (!a ? b : (!b ? a : (a < b ? a : b)));
    const cons = (qFrom || qTo)
      ? buildTravelConsolidation(cards, { periodFrom: pickMax(proDateFrom, qFrom), periodTo: pickMin(proDateTo, qTo) })
      : baseCons;
    const consPeople = cons?.people || [];

    // 3) Linhas = Viagens Consolidadas por pessoa (nunca cartões isolados)
    const rawRows = [];
    consPeople.forEach(p => p.trips.forEach(t => {
      proTravelTripRegistry.set(t.key, t);
      const f = t.finance;
      const meta = t.rate?.meta || {};
      const segStart = t.segments.find(s => s.start === t.start) || t.segments[0];
      const segEnd = t.segments.find(s => s.end === t.end) || t.segments[t.segments.length - 1];
      const evStarts = t.segments.map(s => s.eventStart).filter(Boolean).sort();
      const evEnds = t.segments.map(s => s.eventEnd || s.eventStart).filter(Boolean).sort();
      rawRows.push({
        trip: t,
        card: t.cards[0] || {},
        cardIds: t.cardIds,
        title: t.title || trT("untitled", null, "Sem título"),
        types: t.types,
        personName: p.name,
        personKey: p.key,
        personColor: colorForAssignee(p.name),
        travelsFlag: true,
        city: t.city || "Sem local",
        rawLocation: t.rawLocation,
        yr: t.start.slice(0, 4),
        ym: t.start.slice(0, 7),
        fin: {
          eventStart: evStarts[0] || "",
          eventEnd: evEnds[evEnds.length - 1] || "",
          start: t.start,
          end: t.end,
          idaDt: segStart && segStart.start === segStart.realStart ? segStart.idaDt : "",
          voltaDt: segEnd && segEnd.end === segEnd.realEnd ? segEnd.voltaDt : "",
          diasFora: t.days,
          paidDays: f.paidDays,
          conflictDaysElsewhere: f.conflictDaysElsewhere,
          overlapDays: t.overlapDays,
          diariasQty: f.diariasQty,
          diariasQtyEff: f.diariasQtyEff || 0,
          diariaBase: Number(meta.diariaBase) || 0,
          freeLodging: t.segments.some(s => s.freeLodging),
          diariaTotal: f.potDiaria,
          gratBruta: f.potGratBruta,
          gratLiquida: f.potGratLiquida,
          effectiveDiaria: f.diariaValue,
          effectiveGratBruta: f.gratBruta,
          effectiveGratLiquida: f.gratLiquida,
          effectiveTotal: f.total,
          activeMode: t.mode,
          modes: t.modes,
          tierInfo: meta.tierInfo || classifyLocationTier(t.rawLocation, cfg),
          rank: meta.rank || null,
          rankAbbrev: meta.rankAbbrev || ""
        }
      });
    }));

    const rows = rawRows.filter(r => !proControlQuickMode || r.fin.modes.includes(proControlQuickMode));

    // Totais = soma das linhas consolidadas (cada dia de calendário pago no máximo 1 vez por pessoa)
    const sumDiasFora = rows.reduce((s, r) => s + r.fin.paidDays, 0);
    const sumDiariasQty = rows.reduce((s, r) => s + r.fin.diariasQtyEff, 0);
    const sumDiariasVal = r2(rows.reduce((s, r) => s + r.fin.effectiveDiaria, 0));
    const sumGratLiq = r2(rows.reduce((s, r) => s + r.fin.effectiveGratLiquida, 0));
    const sumGratBruta = r2(rows.reduce((s, r) => s + r.fin.effectiveGratBruta, 0));
    const sumTotalGeral = r2(rows.reduce((s, r) => s + r.fin.effectiveTotal, 0));
    const sumOverlap = rows.reduce((s, r) => s + r.fin.overlapDays, 0);
    const segCount = rows.reduce((s, r) => s + r.trip.segments.length, 0);
    const countDiariaRows = rows.filter(r => r.fin.modes.includes("diaria")).length;
    const countGratRows = rows.filter(r => r.fin.modes.includes("grat_rep")).length;
    const countComissRows = rows.filter(r => r.fin.activeMode === "comissionamento").length;

    if ($("#proControlCountBadge")) {
      $("#proControlCountBadge").textContent = `${trTrips(rows.length)} · ${core.money(sumTotalGeral)}`;
    }

    const emptyEl = $("#proControlEmptyBanner");
    if (emptyEl) {
      if (!rows.length) {
        emptyEl.hidden = false;
        emptyEl.innerHTML = `
          <div class="pro-travels-empty-inner">
            <div class="trv-empty-ico">${trIco("clipboard", 28)}</div>
            <h3>${core.esc(trT("ctrlEmptyTitle", null, "Nenhuma viagem encontrada para o controle"))}</h3>
            <p class="muted small">${core.esc(isBrMil ? trT("ctrlEmptyHintMil", null, "Marque \"Viaja\" no responsável dos cartões e vincule o Posto/Graduação em Parâmetros para calcular Diárias e GratRep.") : trT("emptyHint", null, "Marque \"Viaja\" no responsável do cartão (com datas de Ida/Regresso) para que a viagem entre automaticamente no painel, no Controle e no Dashboard."))}</p>
            <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:4px">
              ${isBrMil ? `<button type="button" class="btn ghost small" id="btnProControlEmptyParams">${trIco("settings", 14)} ${core.esc(trT("ctrlConfigRanks", null, "Configurar Postos & Soldos"))}</button>` : ""}
              <button type="button" class="btn primary small" id="btnProControlEmptyAdd">${trIco("plus", 14)} ${core.esc(trT("newCard", null, "Novo cartão"))}</button>
            </div>
          </div>`;
        const pBtn = $("#btnProControlEmptyParams", emptyEl);
        if (pBtn) pBtn.onclick = () => {
          core?.switchProView?.("pro-params");
          setTimeout(() => $("#proTravelFinanceParamsCard")?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
        };
        const aBtn = $("#btnProControlEmptyAdd", emptyEl);
        if (aBtn) aBtn.onclick = () => openProCardModal();
      } else {
        emptyEl.hidden = true;
        emptyEl.innerHTML = "";
      }
    }

    // KPIs (mesmos números de Viagens e Dashboard)
    const kpisEl = $("#proControlKpis");
    if (kpisEl) {
      const kpis = isBrMil ? [
        [trT("ctrlKpiTrips", null, "Viagens Consolidadas"), String(rows.length), trT("ctrlKpiTripsSub", { n: segCount, c: countComissRows }, "{n} lançamento(s) de origem · {c} comiss."), "#38bdf8"],
        [trT("ctrlKpiDays", null, "Dias Reais Fora"), `${sumDiasFora}d`, trT("ctrlKpiDaysSub", { q: core.num(sumDiariasQty, 1), d: sumOverlap }, "{q} diárias · {d}d sobrepostos não cobrados"), "#f59e0b"],
        [trT("ctrlKpiDiarias", null, "Total em Diárias"), core.money(sumDiariasVal), trT("ctrlKpiDiariasSub", { n: countDiariaRows }, "{n} viagem(ns) · isento IR"), "#10b981"],
        [trT("ctrlKpiGrat", null, "GratRep (Líquida)"), core.money(sumGratLiq), trT("ctrlKpiGratSub", { v: core.money(sumGratBruta), n: countGratRows }, "Bruto: {v} ({n})"), "#a855f7"],
        [trT("ctrlKpiTotal", null, "Total Geral Recebido"), core.money(sumTotalGeral), trT("ctrlKpiTotalSub", null, "Diárias + GratRep líquida (sem duplicidade)"), "#22d3ee"]
      ] : [
        [i18n?.t("pro.businessTrips", null, "Business Trips") || "Business Trips", String(rows.length), trT("ctrlKpiTripsSubU", { n: segCount }, "{n} source entries"), "#38bdf8"],
        [i18n?.t("common.days", null, "Days") || "Days", `${sumDiasFora}d`, trT("ctrlKpiDaysSubU", { d: sumOverlap }, "{d} overlapping days deduplicated"), "#f59e0b"],
        [i18n?.t("pro.perDiem", null, "Travel Allowance / Per Diem") || "Per Diem", core.money(sumDiariasVal), `${countDiariaRows}`, "#10b981"],
        [i18n?.t("pro.corporateExpenses", null, "Corporate Expenses") || "Corporate Expenses", core.money(sumTotalGeral), i18n?.t("pro.execOps", null, "Executive Operations") || "", "#22d3ee"]
      ];
      kpisEl.innerHTML = kpis.map(([lbl, val, sub, col]) => `
        <div class="kpi pro-map-kpi-card pro-travels-kpi" style="--c:${core.esc(col)}">
          <div class="lbl">${core.esc(lbl)}</div>
          <div class="val" title="${core.esc(val)}">${core.esc(val)}</div>
          <div class="sub" title="${core.esc(sub)}">${core.esc(sub)}</div>
        </div>`).join("");
    }

    const sortedRows = rows.slice().sort((a, b) => {
      const dir = proControlTableSort.dir === "desc" ? -1 : 1;
      const col = proControlTableSort.col;
      if (col === "person") return dir * a.personName.localeCompare(b.personName);
      if (col === "name") return dir * String(a.title).localeCompare(String(b.title));
      if (col === "city") return dir * a.city.localeCompare(b.city);
      if (col === "evstart") return dir * String(a.fin.eventStart || "9999-99-99").localeCompare(String(b.fin.eventStart || "9999-99-99"));
      if (col === "end") return dir * String(a.fin.end || "9999-99-99").localeCompare(String(b.fin.end || "9999-99-99"));
      if (col === "days") return dir * (a.fin.diasFora - b.fin.diasFora);
      if (col === "diaria") return dir * (a.fin.diariaTotal - b.fin.diariaTotal);
      if (col === "grat") return dir * (a.fin.gratLiquida - b.fin.gratLiquida);
      return dir * String(a.fin.start || "9999-99-99").localeCompare(String(b.fin.start || "9999-99-99"));
    });

    if ($("#proControlTableCountBadge")) {
      $("#proControlTableCountBadge").textContent = trTrips(rows.length);
    }

    const mergeInfoHtml = r => {
      const t = r.trip;
      if (t.mergedCount <= 1 && !r.fin.conflictDaysElsewhere) return "";
      const tip = t.mergedCount > 1
        ? trT("ctrlMergeTip", { n: t.mergedCount, d: t.overlapDays }, "{n} cartões agrupados • {d} dia(s) de interseção deduplicados (clique para ver os cartões de origem)")
        : trT("ctrlConflictTip", { d: r.fin.conflictDaysElsewhere }, "{d} dia(s) já computados em outra localidade (conflito de agenda)");
      return `<button type="button" class="trv-ctrl-merge-ico${t.mergedCount > 1 ? "" : " is-warn"}" data-ctrl-merge-key="${core.esc(t.key)}" data-ctrl-merge-ids="${core.esc(t.cardIds.join(","))}" data-tooltip="${core.esc(tip)}" aria-label="${core.esc(tip)}">${trIco(t.mergedCount > 1 ? "layers" : "alertTriangle", 12)}${t.mergedCount > 1 ? `<span>${t.mergedCount}</span>` : ""}</button>`;
    };

    const tblEl = $("#proControlTable");
    if (tblEl) {
      const arrow = col => proControlTableSort.col === col ? (proControlTableSort.dir === "asc" ? " ▲" : " ▼") : "";
      const curSym = i18n?.getCurrencySymbol?.() || "R$";
      const thHeaders = isBrMil ? `
            <th><button type="button" class="pro-map-sort-th" data-ctrl-sort="person">Pessoa${arrow("person")}</button></th>
            <th><button type="button" class="pro-map-sort-th" data-ctrl-sort="name">${core.esc(trT("colMission", null, "Viagem / Missão"))}${arrow("name")}</button></th>
            <th><button type="button" class="pro-map-sort-th" data-ctrl-sort="city">Localidade${arrow("city")}</button></th>
            <th><button type="button" class="pro-map-sort-th" data-ctrl-sort="evstart">Data Evento${arrow("evstart")}</button></th>
            <th><button type="button" class="pro-map-sort-th" data-ctrl-sort="start">Período Real${arrow("start")}</button></th>
            <th class="num"><button type="button" class="pro-map-sort-th" data-ctrl-sort="days">Dias Únicos${arrow("days")}</button></th>
            <th class="num"><button type="button" class="pro-map-sort-th" data-ctrl-sort="diaria">Diária (${core.esc(curSym)})${arrow("diaria")}</button></th>
            <th class="num"><button type="button" class="pro-map-sort-th" data-ctrl-sort="grat">GratRep (${core.esc(curSym)})${arrow("grat")}</button></th>
            <th style="text-align:center">Comiss.</th>` : `
            <th><button type="button" class="pro-map-sort-th" data-ctrl-sort="person">${core.esc(i18n?.t("pro.travelers", null, "Team Travelers"))}${arrow("person")}</button></th>
            <th><button type="button" class="pro-map-sort-th" data-ctrl-sort="name">${core.esc(trT("colMission", null, "Trip / Mission"))}${arrow("name")}</button></th>
            <th><button type="button" class="pro-map-sort-th" data-ctrl-sort="city">${core.esc(i18n?.t("filters.city", null, "Location"))}${arrow("city")}</button></th>
            <th><button type="button" class="pro-map-sort-th" data-ctrl-sort="evstart">${core.esc(i18n?.t("filters.dateFrom", null, "Start Date"))}${arrow("evstart")}</button></th>
            <th><button type="button" class="pro-map-sort-th" data-ctrl-sort="start">${core.esc(trT("colPeriod", null, "Period"))}${arrow("start")}</button></th>
            <th class="num"><button type="button" class="pro-map-sort-th" data-ctrl-sort="days">${core.esc(trT("colRealDays", null, "Real days"))}${arrow("days")}</button></th>
            <th class="num"><button type="button" class="pro-map-sort-th" data-ctrl-sort="diaria">${core.esc(i18n?.t("pro.perDiem", null, "Per Diem"))} (${core.esc(curSym)})${arrow("diaria")}</button></th>
            <th class="num"><button type="button" class="pro-map-sort-th" data-ctrl-sort="grat">${core.esc(i18n?.t("pro.corporateExpenses", null, "Expenses"))} (${core.esc(curSym)})${arrow("grat")}</button></th>
            <th style="text-align:center">${trIco("check", 13)}</th>`;
      tblEl.innerHTML = `
        <thead><tr>${thHeaders}</tr></thead>
        <tbody>
          ${sortedRows.map(r => {
            const f = r.fin;
            const isDiaria = f.activeMode === "diaria";
            const isGrat = f.activeMode === "grat_rep";
            const isComiss = f.activeMode === "comissionamento";
            const isMixed = f.activeMode === "mixed";
            const idsAttr = core.esc(r.cardIds.join(","));
            const rankSub = f.rank
              ? `<span class="pro-ctrl-rank-sub" title="${core.esc(f.rank.name)} — Círculo ${core.esc(f.rank.circle)}">${core.esc(f.rankAbbrev)} · Círc. ${core.esc(f.rank.circle)}</span>`
              : (isBrMil ? `<button type="button" class="pro-ctrl-no-rank-btn" data-ctrl-go-params="1" title="Vincular Posto/Graduação em Parâmetros">${trIco("alertTriangle", 12)} Posto</button>` : "");
            const evStartShort = f.eventStart ? core.fmtShortBR(f.eventStart) : "—";
            const evEndShort = f.eventEnd ? core.fmtShortBR(f.eventEnd) : "—";
            return `<tr class="pro-map-trip-row pro-ctrl-row${isComiss ? " is-comiss" : ""}${r.trip.isMerged ? " is-merged" : ""}" data-ctrl-row-key="${core.esc(r.trip.key)}" data-ctrl-open-ids="${idsAttr}">
              <td class="pro-ctrl-col-person">
                <div class="pro-ctrl-person-cell">
                  <span class="pro-assignee-badge pro-ctrl-asg-compact" style="--asg-bg:${r.personColor.bg};--asg-fg:${r.personColor.fg};--asg-bd:${r.personColor.bd}" title="${core.esc(r.personName)}">${core.esc(r.personName)}</span>
                  ${rankSub}
                </div>
              </td>
              <td class="pro-ctrl-col-event">
                <div class="pro-ctrl-trip-stack">
                  <strong class="pro-ctrl-trip-link">${core.esc(r.title)}</strong>
                  <span class="trv-type-row">${trTypeBadges(r.types)}${mergeInfoHtml(r)}</span>
                </div>
              </td>
              <td class="pro-ctrl-col-loc">
                <div class="pro-ctrl-loc-cell">
                  <span class="pro-ctrl-loc-txt" title="${core.esc(r.rawLocation || r.city)}">${trIco("mapPin", 12)} ${core.esc(r.city)}</span>
                  ${isBrMil ? `<span class="pro-ctrl-tier-badge tier-${f.tierInfo.tier}" title="${core.esc(f.tierInfo.desc)}">${core.esc(f.tierInfo.label)}</span>` : ""}
                </div>
              </td>
              <td class="pro-ctrl-col-dates nowrap">
                <div class="pro-ctrl-date-stack"><span>${core.esc(evStartShort)}</span><small class="muted">${core.esc(evEndShort)}</small></div>
              </td>
              <td class="pro-ctrl-col-travel-dates nowrap">
                <div class="pro-ctrl-date-stack" title="${core.esc(trT("ctrlPeriodTip", null, "Período real consolidado (Ida → Regresso)"))}">
                  <span>${core.esc(formatDateTimeShortBR(f.idaDt, f.start))}</span>
                  <small>${core.esc(formatDateTimeShortBR(f.voltaDt, f.end))}</small>
                </div>
              </td>
              <td class="num pro-ctrl-col-days">
                <div class="pro-ctrl-days-cell">
                  <b>${f.diasFora}d</b>
                  <small class="muted">${core.num(f.diariasQty, 1)} diár.${f.freeLodging ? " · 50%" : ""}</small>
                  ${f.overlapDays ? `<small class="trv-ctrl-dedup">−${f.overlapDays}d ${core.esc(trT("ctrlDedupShort", null, "sobrep."))}</small>` : ""}
                  ${f.conflictDaysElsewhere ? `<small class="trv-ctrl-dedup is-warn">${core.esc(trT("ctrlPaidElsewhere", { d: f.conflictDaysElsewhere }, "{d}d em outra linha"))}</small>` : ""}
                </div>
              </td>
              <td class="num pro-ctrl-col-fin">
                <button type="button" class="pro-ctrl-mode-box mode-diaria${isDiaria ? " is-selected" : (isComiss ? " is-neutral" : "")}${isMixed && f.modes.includes("diaria") ? " is-mixed" : ""}" data-ctrl-set-mode="diaria" data-ctrl-cards="${idsAttr}" data-ctrl-person="${core.esc(r.personName)}" aria-pressed="${isDiaria}">
                  <span class="pro-ctrl-box-top"><span class="pro-ctrl-chk">${isDiaria ? trIco("check", 11) : ""}</span><strong>${core.money(isMixed ? f.effectiveDiaria : f.diariaTotal)}</strong></span>
                  <small>${f.rank || !isBrMil ? `${core.num(f.diariasQty, 1)}× ${core.money(f.diariaBase)}` : "Sem posto"}</small>
                </button>
              </td>
              <td class="num pro-ctrl-col-fin">
                <button type="button" class="pro-ctrl-mode-box mode-grat${isGrat ? " is-selected" : (isComiss ? " is-neutral" : "")}${isMixed && f.modes.includes("grat_rep") ? " is-mixed" : ""}" data-ctrl-set-mode="grat_rep" data-ctrl-cards="${idsAttr}" data-ctrl-person="${core.esc(r.personName)}" aria-pressed="${isGrat}">
                  <span class="pro-ctrl-box-top"><span class="pro-ctrl-chk">${isGrat ? trIco("check", 11) : ""}</span><strong>${core.money(isMixed ? f.effectiveGratLiquida : f.gratLiquida)}</strong></span>
                  <small>Bruto: ${core.money(isMixed ? f.effectiveGratBruta : f.gratBruta)}</small>
                </button>
              </td>
              <td class="pro-ctrl-col-comiss" style="text-align:center">
                <label class="pro-ctrl-comiss-lbl${isComiss ? " is-checked" : ""}">
                  <input type="checkbox" data-ctrl-comiss-chk="1" data-ctrl-cards="${idsAttr}" data-ctrl-person="${core.esc(r.personName)}" ${isComiss ? "checked" : ""}>
                  <span>${isComiss ? "Sim" : (isMixed ? trT("ctrlMixed", null, "Misto") : "Não")}</span>
                </label>
              </td>
            </tr>`;
          }).join("") || `<tr><td colspan="9" class="muted" style="text-align:center;padding:20px">${core.esc(trT("ctrlEmptyTitle", null, "Nenhuma viagem encontrada para o controle"))}</td></tr>`}
        </tbody>
        ${rows.length ? `
        <tfoot>
          <tr class="pro-ctrl-tfoot-row">
            <td colspan="5"><strong>${core.esc(trT("ctrlFootTitle", null, "TOTAIS EFETIVAMENTE RECEBIDOS"))}</strong> <span class="muted small">${core.esc(trT("ctrlFootSub", null, "(dias únicos por pessoa · zero cobrança dobrada em interseções)"))}</span></td>
            <td class="num"><strong>${sumDiasFora}d</strong></td>
            <td class="num"><strong style="color:var(--ok)">${core.money(sumDiariasVal)}</strong><small class="muted" style="display:block">${core.num(sumDiariasQty, 1)} diár.</small></td>
            <td class="num"><strong class="pro-grat-val">${core.money(sumGratLiq)}</strong><small class="muted" style="display:block">Bruto: ${core.money(sumGratBruta)}</small></td>
            <td class="num"><div class="pro-ctrl-grand-total"><small>TOTAL</small><strong>${core.money(sumTotalGeral)}</strong></div></td>
          </tr>
        </tfoot>` : ""}`;

      tblEl.querySelectorAll("[data-ctrl-sort]").forEach(btn => {
        btn.onclick = () => {
          const col = btn.dataset.ctrlSort;
          if (proControlTableSort.col === col) proControlTableSort.dir = proControlTableSort.dir === "asc" ? "desc" : "asc";
          else {
            proControlTableSort.col = col;
            proControlTableSort.dir = ["days", "diaria", "grat"].includes(col) ? "desc" : "asc";
          }
          renderProControl(cards);
        };
      });
    }

    // Cards Mobile do Controle
    const mobEl = $("#proControlMobileCards");
    if (mobEl) {
      const cardsHtml = sortedRows.map(r => {
        const f = r.fin;
        const isDiaria = f.activeMode === "diaria";
        const isGrat = f.activeMode === "grat_rep";
        const isComiss = f.activeMode === "comissionamento";
        const isMixed = f.activeMode === "mixed";
        const idsAttr = core.esc(r.cardIds.join(","));
        return `<div class="m-card pro-ctrl-mcard${isComiss ? " is-comiss" : ""}" data-ctrl-row-key="${core.esc(r.trip.key)}" data-ctrl-open-ids="${idsAttr}">
          <div class="m-card-head">
            <div style="min-width:0">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:3px">
                <span class="pro-assignee-badge" style="--asg-bg:${r.personColor.bg};--asg-fg:${r.personColor.fg};--asg-bd:${r.personColor.bd}">${trIco("user", 12)} ${core.esc(r.personName)}</span>
                ${isBrMil ? `<span class="pro-ctrl-tier-badge tier-${f.tierInfo.tier}">${core.esc(f.tierInfo.label)}</span>` : ""}
                <span class="pro-map-dur-pill">${f.diasFora}d · ${core.num(f.diariasQty, 1)} diár.</span>
              </div>
              <b style="display:block;font-size:0.9rem;color:var(--text-strong)">${core.esc(r.title)}</b>
              <span class="trv-type-row">${trTypeBadges(r.types)}${mergeInfoHtml(r)}</span>
              <div class="muted small">${trIco("mapPin", 12)} ${core.esc(r.city)} · ${core.esc(trPeriod(f.start, f.end))}${f.rank ? ` · ${core.esc(f.rank.name)}` : ""}</div>
            </div>
          </div>
          <div class="pro-ctrl-mob-modes">
            <button type="button" class="pro-ctrl-mode-box mode-diaria${isDiaria ? " is-selected" : (isComiss ? " is-neutral" : "")}" data-ctrl-set-mode="diaria" data-ctrl-cards="${idsAttr}" data-ctrl-person="${core.esc(r.personName)}">
              <span class="pro-ctrl-box-top"><span class="pro-ctrl-chk">${isDiaria ? trIco("check", 11) : ""}</span><span>Diária</span></span>
              <strong>${core.money(isMixed ? f.effectiveDiaria : f.diariaTotal)}</strong>
            </button>
            <button type="button" class="pro-ctrl-mode-box mode-grat${isGrat ? " is-selected" : (isComiss ? " is-neutral" : "")}" data-ctrl-set-mode="grat_rep" data-ctrl-cards="${idsAttr}" data-ctrl-person="${core.esc(r.personName)}">
              <span class="pro-ctrl-box-top"><span class="pro-ctrl-chk">${isGrat ? trIco("check", 11) : ""}</span><span>GratRep</span></span>
              <strong>${core.money(isMixed ? f.effectiveGratLiquida : f.gratLiquida)}</strong>
              <small>Bruto: ${core.money(isMixed ? f.effectiveGratBruta : f.gratBruta)}</small>
            </button>
          </div>
          <label class="pro-ctrl-comiss-mob${isComiss ? " is-checked" : ""}">
            <input type="checkbox" data-ctrl-comiss-chk="1" data-ctrl-cards="${idsAttr}" data-ctrl-person="${core.esc(r.personName)}" ${isComiss ? "checked" : ""}>
            <span>${core.esc(trT("ctrlComissMob", null, "Comissionamento (R$ 0,00 — não soma no total)"))}</span>
          </label>
        </div>`;
      }).join("");
      const mobTotalFooter = rows.length ? `
        <div class="pro-ctrl-mob-total-card">
          <div class="pro-ctrl-mob-total-row"><span>${core.esc(trT("ctrlKpiDays", null, "Dias Reais Fora"))}</span><b>${sumDiasFora}d</b></div>
          <div class="pro-ctrl-mob-total-row"><span>Diárias (${core.num(sumDiariasQty, 1)})</span><b style="color:var(--ok)">${core.money(sumDiariasVal)}</b></div>
          <div class="pro-ctrl-mob-total-row"><span>GratRep Líq.</span><b class="pro-grat-val">${core.money(sumGratLiq)}</b></div>
          <div class="pro-ctrl-mob-total-row is-grand"><span>TOTAL</span><strong>${core.money(sumTotalGeral)}</strong></div>
        </div>` : "";
      mobEl.innerHTML = (cardsHtml || `<p class="muted small" style="text-align:center;padding:14px">${core.esc(trT("ctrlEmptyTitle", null, "Nenhuma viagem encontrada para o controle"))}</p>`) + mobTotalFooter;
    }

    // Interações compartilhadas (desktop + mobile)
    [tblEl, mobEl].forEach(host => {
      if (!host) return;
      host.querySelectorAll("[data-ctrl-open-ids]").forEach(el => {
        el.onclick = ev => {
          if (ev.target.closest("button, label, input")) return;
          const ids = String(el.dataset.ctrlOpenIds || "").split(",").filter(Boolean);
          if (ids.length === 1) openProCardModal(ids[0]);
          else openCondensedTravelPicker(el, ids.join(","), el.dataset.ctrlRowKey);
        };
      });
      host.querySelectorAll("[data-ctrl-merge-key]").forEach(btn => {
        btn.onclick = ev => {
          ev.stopPropagation();
          openCondensedTravelPicker(btn, btn.dataset.ctrlMergeIds, btn.dataset.ctrlMergeKey);
        };
      });
      host.querySelectorAll("[data-ctrl-set-mode]").forEach(btn => {
        btn.onclick = ev => {
          ev.stopPropagation();
          setCardsPersonTravelMode(String(btn.dataset.ctrlCards || "").split(","), btn.dataset.ctrlPerson, btn.dataset.ctrlSetMode);
        };
      });
      host.querySelectorAll("[data-ctrl-comiss-chk]").forEach(chk => {
        chk.onclick = ev => ev.stopPropagation();
        chk.onchange = () => {
          setCardsPersonTravelMode(String(chk.dataset.ctrlCards || "").split(","), chk.dataset.ctrlPerson, chk.checked ? "comissionamento" : "diaria");
        };
      });
      host.querySelectorAll("[data-ctrl-go-params]").forEach(btn => {
        btn.onclick = ev => {
          ev.stopPropagation();
          core?.switchProView?.("pro-params");
          setTimeout(() => $("#proTravelFinanceParamsCard")?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
        };
      });
    });

    // Agregações para os 4 Gráficos + 3 Tabelas Resumidas (dias = dias únicos pagos; valores já deduplicados)
    const byPerson = new Map();
    const byLoc = new Map();
    const byMonth = new Map();

    rows.forEach(r => {
      const f = r.fin;
      if (!byPerson.has(r.personKey)) {
        byPerson.set(r.personKey, { name: r.personName, key: r.personKey, color: r.personColor, rankName: f.rank ? f.rank.name : "Sem posto", trips: 0, days: 0, diaria: 0, gratLiq: 0, gratBruta: 0, total: 0 });
      }
      const p = byPerson.get(r.personKey);
      p.trips++;
      p.days += f.paidDays;
      p.diaria = r2(p.diaria + f.effectiveDiaria);
      p.gratLiq = r2(p.gratLiq + f.effectiveGratLiquida);
      p.gratBruta = r2(p.gratBruta + f.effectiveGratBruta);
      p.total = r2(p.total + f.effectiveTotal);

      const locKey = r.city.toLowerCase();
      if (!byLoc.has(locKey)) byLoc.set(locKey, { city: r.city, tierInfo: f.tierInfo, trips: 0, days: 0, diaria: 0, gratLiq: 0, total: 0 });
      const l = byLoc.get(locKey);
      l.trips++;
      l.days += f.diasFora;
      l.diaria = r2(l.diaria + f.effectiveDiaria);
      l.gratLiq = r2(l.gratLiq + f.effectiveGratLiquida);
      l.total = r2(l.total + f.effectiveTotal);

      if (r.ym) {
        if (!byMonth.has(r.ym)) byMonth.set(r.ym, { ym: r.ym, trips: 0, days: 0, diaria: 0, gratLiq: 0, total: 0 });
        const m = byMonth.get(r.ym);
        m.trips++;
        m.days += f.paidDays;
        m.diaria = r2(m.diaria + f.effectiveDiaria);
        m.gratLiq = r2(m.gratLiq + f.effectiveGratLiquida);
        m.total = r2(m.total + f.effectiveTotal);
      }
    });

    const uniqueCardIds = new Set(rows.flatMap(r => r.cardIds));
    const personList = [...byPerson.values()].sort((a, b) => b.total - a.total || b.days - a.days || a.name.localeCompare(b.name));
    const locList = [...byLoc.values()].sort((a, b) => b.total - a.total || b.trips - a.trips || a.city.localeCompare(b.city));
    const monthList = [...byMonth.values()].sort((a, b) => a.ym.localeCompare(b.ym));
    const emptyChart = `<p class="muted small" style="padding:18px 0;text-align:center">Sem dados financeiros para exibir neste filtro.</p>`;

    // 4.4.1 Gráfico: Recebimentos por Pessoa (Barras Empilhadas Diária vs Grat. Rep.)
    const cRevPerson = $("#proControlChartRevByPerson");
    if (cRevPerson) {
      if (!personList.length) {
        cRevPerson.innerHTML = emptyChart;
      } else {
        const maxVal = Math.max(1, ...personList.map(p => p.total));
        cRevPerson.innerHTML = `
          <div class="fin-legend" style="margin-bottom:8px">
            <span><i style="background:#10b981"></i> Diária</span>
            <span><i style="background:#a855f7"></i> Grat. Rep. (Líq.)</span>
          </div>
          <div class="pro-map-hbars">${personList.map(p => {
            const totalW = p.total > 0 ? Math.max(8, Math.round((p.total / maxVal) * 100)) : 0;
            const dPct = p.total > 0 ? (p.diaria / p.total) * 100 : 0;
            const gPct = p.total > 0 ? (p.gratLiq / p.total) * 100 : 0;
            const tip = `${p.name} (${p.rankName}): Total ${core.money(p.total)} — Diárias: ${core.money(p.diaria)} · Grat. Rep. Líq.: ${core.money(p.gratLiq)}`;
            return `<button type="button" class="pro-map-hbar-row" data-ctrl-pick-person="${core.esc(p.name)}" data-tooltip="${core.esc(tip)}">
              <div class="pro-map-hbar-top">
                <span class="pro-map-hbar-lbl"><span class="pro-map-hbar-dot" style="background:${core.esc(p.color.hex)}"></span>${core.esc(p.name)}</span>
                <b class="pro-map-hbar-val">${core.money(p.total)}</b>
              </div>
              <div class="pro-map-hbar-track">
                <div class="pro-travels-stacked-fill" style="width:${totalW}%">
                  ${p.diaria > 0 ? `<span class="pro-travels-seg" style="width:${dPct.toFixed(2)}%;background:#10b981"></span>` : ""}
                  ${p.gratLiq > 0 ? `<span class="pro-travels-seg" style="width:${gPct.toFixed(2)}%;background:#a855f7"></span>` : ""}
                </div>
              </div>
            </button>`;
          }).join("")}</div>`;
        cRevPerson.querySelectorAll("[data-ctrl-pick-person]").forEach(b => {
          b.onclick = () => {
            const nm = b.dataset.ctrlPickPerson;
            proFilterAssignee = proFilterAssignee.toLowerCase() === nm.toLowerCase() ? "" : nm;
            applyAndRenderProFilteredViews();
          };
        });
      }
    }

    // 4.4.2 Gráfico: Recebimentos por Localidade (R$)
    const cRevLoc = $("#proControlChartRevByLoc");
    if (cRevLoc) {
      if (!locList.length) {
        cRevLoc.innerHTML = emptyChart;
      } else {
        const topLocs = locList.slice(0, 10);
        const maxLoc = Math.max(1, ...topLocs.map(l => l.total));
        cRevLoc.innerHTML = `<div class="pro-map-hbars">${topLocs.map(l => {
          const wPct = l.total > 0 ? Math.max(8, Math.round((l.total / maxLoc) * 100)) : 0;
          const tip = `${l.city} (${l.tierInfo.label}): ${core.money(l.total)} em ${l.trips} viagem(ns) · ${l.days} dias (Diárias: ${core.money(l.diaria)} | Grat. Rep.: ${core.money(l.gratLiq)})`;
          return `<div class="pro-map-hbar-row" data-tooltip="${core.esc(tip)}" tabindex="0">
            <div class="pro-map-hbar-top">
              <span class="pro-map-hbar-lbl"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z'/><circle cx='12' cy='10' r='3'/></svg> ${core.esc(l.city)} <span class="pro-ctrl-tier-badge tier-${l.tierInfo.tier}">${core.esc(l.tierInfo.short)}</span></span>
              <b class="pro-map-hbar-val">${core.money(l.total)}</b>
            </div>
            <div class="pro-map-hbar-track">
              <div class="pro-map-hbar-fill" style="width:${wPct}%;background:linear-gradient(90deg,#0284c7,#22d3ee)"></div>
            </div>
          </div>`;
        }).join("")}</div>`;
      }
    }

    // 4.4.3 Gráfico: Evolução Mensal Financeira (R$)
    const cMonRev = $("#proControlChartMonthlyRev");
    if (cMonRev) {
      if (!monthList.length) {
        cMonRev.innerHTML = emptyChart;
      } else {
        const maxM = Math.max(1, ...monthList.map(m => m.total));
        cMonRev.innerHTML = `
          <div class="fin-legend" style="margin-bottom:6px">
            <span><i style="background:#10b981"></i> Diária</span>
            <span><i style="background:#a855f7"></i> Grat. Rep. (Líq.)</span>
          </div>
          <div class="pro-vbars-chart pro-travels-monthly-chart">${monthList.map(m => {
            const [yr, mo] = m.ym.split("-");
            const lbl = `${core.MON[parseInt(mo, 10) - 1]}/${yr.slice(2)}`;
            const hTotal = m.total > 0 ? Math.max(12, Math.round((m.total / maxM) * 100)) : 4;
            const dPct = m.total > 0 ? (m.diaria / m.total) * 100 : 0;
            const gPct = m.total > 0 ? (m.gratLiq / m.total) * 100 : 0;
            const tip = `${lbl}: Total ${core.money(m.total)} (${m.trips} viagens · ${m.days}d) — Diárias: ${core.money(m.diaria)} · Grat. Rep.: ${core.money(m.gratLiq)}`;
            return `<div class="pro-vbar-col pro-travels-mcol" data-tooltip="${core.esc(tip)}" tabindex="0">
              <span class="pro-vbar-val">${m.total >= 1000 ? `${core.num(m.total / 1000, 1)}k` : core.num(m.total, 0)}</span>
              <div class="pro-travels-vcol-track">
                <div class="pro-travels-vcol-stack" style="height:${hTotal}%">
                  ${m.diaria > 0 ? `<div class="pro-travels-vseg" style="height:${dPct.toFixed(2)}%;background:#10b981"></div>` : ""}
                  ${m.gratLiq > 0 ? `<div class="pro-travels-vseg" style="height:${gPct.toFixed(2)}%;background:#a855f7"></div>` : ""}
                </div>
              </div>
              <span class="pro-vbar-lbl">${lbl}</span>
            </div>`;
          }).join("")}</div>`;
      }
    }

    // 4.4.4 Gráfico: Total de Dias Fora por Pessoa
    const cDaysP = $("#proControlChartDaysByPerson");
    if (cDaysP) {
      if (!personList.length) {
        cDaysP.innerHTML = emptyChart;
      } else {
        const sortedDays = personList.slice().sort((a, b) => b.days - a.days || a.name.localeCompare(b.name));
        const maxD = Math.max(1, ...sortedDays.map(p => p.days));
        cDaysP.innerHTML = `<div class="pro-map-hbars">${sortedDays.map(p => {
          const wPct = Math.max(8, Math.round((p.days / maxD) * 100));
          const tip = `${p.name}: ${p.days} dia(s) fora em ${p.trips} viagem(ns) · Recebido: ${core.money(p.total)}`;
          return `<button type="button" class="pro-map-hbar-row" data-ctrl-pick-person="${core.esc(p.name)}" data-tooltip="${core.esc(tip)}">
            <div class="pro-map-hbar-top">
              <span class="pro-map-hbar-lbl"><span class="pro-map-hbar-dot" style="background:${core.esc(p.color.hex)}"></span>${core.esc(p.name)}</span>
              <b class="pro-map-hbar-val">${p.days} ${p.days === 1 ? "dia" : "dias"} <span class="muted">(${p.trips}v)</span></b>
            </div>
            <div class="pro-map-hbar-track">
              <div class="pro-map-hbar-fill" style="width:${wPct}%;background:${core.esc(p.color.hex)}"></div>
            </div>
          </button>`;
        }).join("")}</div>`;
        cDaysP.querySelectorAll("[data-ctrl-pick-person]").forEach(b => {
          b.onclick = () => {
            const nm = b.dataset.ctrlPickPerson;
            proFilterAssignee = proFilterAssignee.toLowerCase() === nm.toLowerCase() ? "" : nm;
            applyAndRenderProFilteredViews();
          };
        });
      }
    }

    // 4.4.5 3 Tabelas Resumidas Financeiras
    const applySummaryVis = () => {
      if ($("#proControlSummaryPersonCard")) $("#proControlSummaryPersonCard").hidden = !(proControlSummaryTab === "all" || proControlSummaryTab === "person");
      if ($("#proControlSummaryLocCard")) $("#proControlSummaryLocCard").hidden = !(proControlSummaryTab === "all" || proControlSummaryTab === "location");
      if ($("#proControlSummaryPeriodCard")) $("#proControlSummaryPeriodCard").hidden = !(proControlSummaryTab === "all" || proControlSummaryTab === "period");
    };
    applySummaryVis();

    const spTbl = $("#proControlSummaryPersonTable");
    if (spTbl) {
      spTbl.innerHTML = `
        <thead><tr><th>Pessoa</th><th>Posto</th><th class="num">Viagens</th><th class="num">Dias Fora</th><th class="num">Total Diárias</th><th class="num">Grat. Rep. (Líq.)</th><th class="num">Total Geral</th></tr></thead>
        <tbody>
          ${personList.map(p => `<tr>
            <td><span class="pro-assignee-badge" style="--asg-bg:${p.color.bg};--asg-fg:${p.color.fg};--asg-bd:${p.color.bd}"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='8' r='4'/><path d='M4 20c0-3.8 3.6-6 8-6s8 2.2 8 6'/></svg> ${core.esc(p.name)}</span></td>
            <td class="muted small">${core.esc(p.rankName)}</td>
            <td class="num">${p.trips}</td>
            <td class="num">${p.days}d</td>
            <td class="num">${core.money(p.diaria)}</td>
            <td class="num">${core.money(p.gratLiq)}</td>
            <td class="num"><strong>${core.money(p.total)}</strong></td>
          </tr>`).join("") || `<tr><td colspan="7" class="muted" style="text-align:center;padding:14px">Sem dados.</td></tr>`}
        </tbody>`;
    }

    const slTbl = $("#proControlSummaryLocTable");
    if (slTbl) {
      slTbl.innerHTML = `
        <thead><tr><th>Localidade</th><th>Faixa</th><th class="num">Viagens</th><th class="num">Dias Fora</th><th class="num">Total Financeiro</th></tr></thead>
        <tbody>
          ${locList.map(l => `<tr>
            <td><strong><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z'/><circle cx='12' cy='10' r='3'/></svg> ${core.esc(l.city)}</strong></td>
            <td><span class="pro-ctrl-tier-badge tier-${l.tierInfo.tier}">${core.esc(l.tierInfo.label)}</span></td>
            <td class="num">${l.trips}</td>
            <td class="num">${l.days}d</td>
            <td class="num"><strong>${core.money(l.total)}</strong></td>
          </tr>`).join("") || `<tr><td colspan="5" class="muted" style="text-align:center;padding:14px">Sem dados.</td></tr>`}
        </tbody>`;
    }

    const smTbl = $("#proControlSummaryPeriodTable");
    if (smTbl) {
      smTbl.innerHTML = `
        <thead><tr><th>Mês / Ano</th><th class="num">Viagens</th><th class="num">Dias Fora</th><th class="num">Total Diárias</th><th class="num">Grat. Rep. (Líq.)</th><th class="num">Total Geral</th></tr></thead>
        <tbody>
          ${monthList.map(m => {
            const [yr, mo] = m.ym.split("-");
            const lbl = `${core.MON[parseInt(mo, 10) - 1]}/${yr}`;
            return `<tr>
              <td><strong>${lbl}</strong></td>
              <td class="num">${m.trips}</td>
              <td class="num">${m.days}d</td>
              <td class="num">${core.money(m.diaria)}</td>
              <td class="num">${core.money(m.gratLiq)}</td>
              <td class="num"><strong>${core.money(m.total)}</strong></td>
            </tr>`;
          }).join("") || `<tr><td colspan="6" class="muted" style="text-align:center;padding:14px">Sem dados datados.</td></tr>`}
        </tbody>`;
    }

    // Cachear dados filtrados atuais para os 3 botões de Impressão/Exportação (Planilha Paisagem, Excel .xlsx, Relatório PDF Retrato)
    proControlLastReport = {
      title: st.title || "Projeto Profissional",
      sortedRows,
      personList,
      locList,
      monthList,
      totals: {
        uniqueTrips: rows.length,
        launches: segCount,
        sourceCards: uniqueCardIds.size,
        sumOverlap,
        sumDiasFora,
        sumDiariasQty,
        sumDiariasVal,
        sumGratLiq,
        sumGratBruta,
        sumTotalGeral,
        countDiariaRows,
        countGratRows,
        countComissRows
      }
    };
  }

  function describeProControlActiveFilters() {
    const parts = [];
    if (proFilterAssignee) parts.push(`Pessoa: ${proFilterAssignee}`);
    if (proControlQuickYear) parts.push(`Ano: ${proControlQuickYear}`);
    if (proControlQuickMonth) {
      const [yr, mo] = proControlQuickMonth.split("-");
      parts.push(`Mês: ${core.MON[parseInt(mo, 10) - 1]}/${yr}`);
    }
    if (proControlQuickMode) {
      const mMap = { diaria: "Diária", grat_rep: "Grat. Representação", comissionamento: "Comissionamento" };
      parts.push(`Modalidade: ${mMap[proControlQuickMode] || proControlQuickMode}`);
    }
    if (proFilterLocation) parts.push(`Local: ${proFilterLocation}`);
    if (proDateFrom || proDateTo) parts.push(`Período: ${proDateFrom ? core.fmtBR(proDateFrom) : "..."} a ${proDateTo ? core.fmtBR(proDateTo) : "..."}`);
    if (proFilterSearch) parts.push(`Busca: "${proFilterSearch}"`);
    return parts.length ? parts.join(" · ") : "Todos os registros do escopo selecionado";
  }

  function buildControlPrintableTableHTML(rep) {
    const t = rep.totals;
    const rowsHtml = rep.sortedRows.map(r => {
      const f = r.fin;
      const typesTxt = (r.types || []).map(tp => getProTypeInfo(tp).short || tp).join(" · ");
      const isD = f.activeMode === "diaria";
      const isG = f.activeMode === "grat_rep";
      const isC = f.activeMode === "comissionamento";
      const evS = f.eventStart ? core.fmtBR(f.eventStart) : "—";
      const evE = f.eventEnd ? core.fmtBR(f.eventEnd) : "—";
      const idaS = formatDateTimeShortBR(f.idaDt, f.start);
      const volS = formatDateTimeShortBR(f.voltaDt, f.end);
      const mergedTxt = r.trip && r.trip.mergedCount > 1 ? `<br><small class="muted">${core.esc(trT("mergedBadge", { n: r.trip.mergedCount, d: r.trip.overlapDays }, "{n} atividades unificadas • {d}d sobrepostos deduplicados"))}</small>` : "";
      return `<tr class="${isC ? "is-comiss" : ""}">
        <td><strong>${core.esc(r.personName)}</strong><br><small class="muted">${f.rank ? `${core.esc(f.rankAbbrev)} · Círc. ${core.esc(f.rank.circle)}` : "Sem posto"}</small></td>
        <td>${typesTxt ? `<span class="tag">${core.esc(typesTxt)}</span><br>` : ""}<strong>${core.esc(r.title)}</strong>${mergedTxt}</td>
        <td>${core.esc(r.city)}<br><span class="tier t${f.tierInfo.tier}">${core.esc(f.tierInfo.label)}</span></td>
        <td class="nowrap">${core.esc(evS)}<br><small class="muted">${core.esc(evE)}</small></td>
        <td class="nowrap">${core.esc(idaS)}<br><small>${core.esc(volS)}</small></td>
        <td class="num"><strong>${f.diasFora}d</strong><br><small class="muted">${core.num(f.diariasQty, 1)} diár.${f.freeLodging ? " · 50%" : ""}</small></td>
        <td class="num"><div class="mbox ${isD ? "m-diaria" : (isC ? "m-neut" : "")}"><b>${isD ? "✓ " : ""}${core.money(f.diariaTotal)}</b><small>${f.rank ? `${core.num(f.diariasQty, 1)}× ${core.money(f.diariaBase)}` : "—"}</small></div></td>
        <td class="num"><div class="mbox ${isG ? "m-grat" : (isC ? "m-neut" : "")}"><b>${isG ? "✓ " : ""}${core.money(f.gratLiquida)}</b><small>Bruto: ${core.money(f.gratBruta)}</small></div></td>
        <td class="ctr">${isC ? '<span class="com-yes">✓ Sim</span>' : '<span class="muted">Não</span>'}</td>
      </tr>`;
    }).join("");

    return `<table class="ctrl-tbl">
      <thead>
        <tr>
          <th>Pessoa / Posto</th>
          <th>Viagem / Evento</th>
          <th>Localidade</th>
          <th>Data Evento</th>
          <th>Ida e Volta</th>
          <th class="num">Dias</th>
          <th class="num">Diária (R$)</th>
          <th class="num">Grat. Rep. (R$)</th>
          <th class="ctr">Comiss.</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
        <tr class="tfoot-row">
          <td colspan="5"><strong>TOTAIS EFETIVAMENTE RECEBIDOS</strong> <small class="muted">(apenas marcados em Diária ou Grat. Rep.)</small></td>
          <td class="num"><strong>${t.sumDiasFora}d</strong></td>
          <td class="num"><strong class="c-ok">${core.money(t.sumDiariasVal)}</strong><br><small>${t.countDiariaRows} Diária(s)</small></td>
          <td class="num"><strong class="c-purp">${core.money(t.sumGratLiq)}</strong><br><small>Bruto: ${core.money(t.sumGratBruta)}</small></td>
          <td class="num"><div class="gtot"><small>TOTAL GERAL</small><strong>${core.money(t.sumTotalGeral)}</strong></div></td>
        </tr>
      </tbody>
    </table>`;
  }

  function printProControlSheetLandscape() {
    if (!proControlLastReport) renderProControl();
    const rep = proControlLastReport;
    if (!rep || !rep.sortedRows.length) return core.toast("Não há viagens neste filtro para imprimir a planilha.");
    const filtersTxt = describeProControlActiveFilters();
    const genAt = new Date().toLocaleString("pt-BR");

    const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">
      <title>Planilha de Controle Financeiro — ${core.esc(rep.title)}</title>
      <style>
        @page { size: landscape; margin: 10mm; }
        * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        body { font-family: system-ui,-apple-system,Segoe UI,Roboto,sans-serif; color: #0f172a; margin: 0; font-size: 11px; line-height: 1.35; }
        .hdr { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #0284c7; padding-bottom: 6px; margin-bottom: 10px; }
        .hdr h1 { margin: 0; font-size: 16px; }
        .hdr .meta { color: #475569; font-size: 10.5px; }
        .ctrl-tbl { width: 100%; border-collapse: collapse; }
        .ctrl-tbl thead { display: table-header-group; }
        .ctrl-tbl tfoot { display: table-row-group !important; }
        .ctrl-tbl tr { break-inside: avoid; page-break-inside: avoid; }
        .ctrl-tbl th, .ctrl-tbl td { border: 1px solid #cbd5e1; padding: 5px 6px; vertical-align: middle; text-align: left; }
        .ctrl-tbl th { background: #f1f5f9; font-weight: 700; font-size: 10.5px; color: #334155; }
        .ctrl-tbl .num { text-align: right; }
        .ctrl-tbl .ctr { text-align: center; }
        .nowrap { white-space: nowrap; }
        .muted { color: #64748b; }
        .tag { display: inline-block; padding: 1px 6px; border-radius: 999px; background: #e0f2fe; color: #0369a1; font-size: 9.5px; font-weight: 700; margin-bottom: 2px; }
        .tier { display: inline-block; padding: 1px 6px; border-radius: 999px; font-size: 9px; font-weight: 700; margin-top: 2px; }
        .tier.t1 { background: #cffafe; color: #0e7490; }
        .tier.t2 { background: #ede9fe; color: #6d28d9; }
        .tier.t3 { background: #f1f5f9; color: #475569; }
        .mbox { display: inline-flex; flex-direction: column; align-items: flex-end; padding: 4px 7px; border-radius: 7px; border: 1px solid #cbd5e1; background: #f8fafc; min-width: 96px; }
        .mbox small { font-size: 9px; color: #64748b; }
        .mbox.m-diaria { background: #d1fae5; border: 2px solid #059669; color: #065f46; }
        .mbox.m-grat { background: #f3e8ff; border: 2px solid #9333ea; color: #581c87; }
        .mbox.m-neut { opacity: 0.45; border-style: dashed; }
        .com-yes { display: inline-block; padding: 2px 6px; border-radius: 6px; background: #fef3c7; color: #b45309; font-weight: 700; font-size: 10px; }
        .tfoot-row td { background: #f1f5f9; border-top: 2px solid #64748b; padding: 7px 6px; }
        .c-ok { color: #047857; }
        .c-purp { color: #7e22ce; }
        .gtot { display: inline-flex; flex-direction: column; align-items: flex-end; background: #e0f2fe; border: 1.5px solid #0284c7; border-radius: 7px; padding: 3px 8px; }
        .gtot small { font-size: 8.5px; color: #0369a1; font-weight: 800; }
        .gtot strong { font-size: 12.5px; color: #0f172a; }
      </style></head><body>
      <div class="hdr">
        <div>
          <h1><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='8' y='2' width='8' height='4' rx='1'/><path d='M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2'/><path d='M9 12h6'/><path d='M9 16h6'/></svg> Planilha de Controle de Viagens e Financeiro — ${core.esc(rep.title)}</h1>
          <div class="meta">Filtros: ${core.esc(filtersTxt)}</div>
        </div>
        <div class="meta">Gerado em ${core.esc(genAt)}</div>
      </div>
      ${buildControlPrintableTableHTML(rep)}
      <script>window.onload=function(){window.print();};</script>
      </body></html>`;

    const win = window.open("", "_blank");
    if (!win) return core.toast("Permita pop-ups para imprimir a planilha.");
    win.document.open();
    win.document.write(html);
    win.document.close();
  }

  async function exportProControlXlsx() {
    if (!(await window.MyPlanUtils?.ensureXlsx?.())) return core.toast(tPro("common.xlsxLoadError", null, "Biblioteca Excel não carregou (sem internet?)"));
    if (!proControlLastReport) renderProControl();
    const rep = proControlLastReport;
    if (!rep || !rep.sortedRows.length) return core.toast("Não há viagens neste filtro para exportar.");

    const modeLabels = { diaria: "Diária", grat_rep: "Gratificação de Representação", comissionamento: "Comissionamento", mixed: "Misto (1 benefício por dia)" };
    const cleanRows = rep.sortedRows.map(r => {
      const f = r.fin;
      const td = r.card.travelDetails || {};
      const obsParts = [];
      if (td.notes) obsParts.push(td.notes);
      if (td.hasCost && Number(td.costAmount) > 0) obsParts.push(`Custo passagem: ${core.money(td.costAmount)}`);
      if (f.freeLodging) obsParts.push("Pousada/alojamento gratuito (50% diária)");
      if (r.trip && r.trip.mergedCount > 1) obsParts.push(`${r.trip.mergedCount} cartões agrupados · ${r.trip.overlapDays} dia(s) de interseção deduplicados`);
      if (f.conflictDaysElsewhere) obsParts.push(`${f.conflictDaysElsewhere} dia(s) computados em outra localidade`);
      return {
        "Pessoa": r.personName,
        "Posto": f.rank ? f.rank.name : "",
        "Viagem Consolidada": r.title || "",
        "Tipos de Cartão": (r.types || []).map(tp => getProTypeInfo(tp).short || tp).join(" · "),
        "Cartões de Origem": r.trip ? r.trip.mergedCount : 1,
        "Localidade": r.rawLocation || r.city || "",
        "Faixa": f.tierInfo.label,
        "Início Evento": f.eventStart ? core.fmtBR(f.eventStart) : "",
        "Fim Evento": f.eventEnd ? core.fmtBR(f.eventEnd) : "",
        "Ida (Data/Hora)": formatDateTimeFullBR(f.idaDt, f.start),
        "Volta (Data/Hora)": formatDateTimeFullBR(f.voltaDt, f.end),
        "Dias Únicos": f.diasFora,
        "Dias Pagos (sem duplicidade)": f.paidDays,
        "Dias Sobrepostos Deduplicados": f.overlapDays,
        "Qtd. Diárias": f.diariasQty,
        "Modalidade Selecionada": modeLabels[f.activeMode] || "Diária",
        "Valor Diária": Number(f.diariaTotal.toFixed(2)),
        "Valor Grat. Rep. Bruta": Number(f.gratBruta.toFixed(2)),
        "Valor Grat. Rep. Líquida": Number(f.gratLiquida.toFixed(2)),
        "Valor Efetivo a Receber": Number(f.effectiveTotal.toFixed(2)),
        "Transporte": td.transport || "",
        "Observações": obsParts.join(" | ")
      };
    });

    const wb = XLSX.utils.book_new();
    const san = core.sanitizeSheetRows || window.MyPlanUtils?.safeSheetRows || (x => x);
    const ws = XLSX.utils.json_to_sheet(san(cleanRows));
    XLSX.utils.book_append_sheet(wb, ws, "Controle Viagens");
    const safeTitle = (rep.title || "Controle_Viagens").replace(/[\\/:*?"<>|\s\u0000-\u001f]+/g, "_");
    XLSX.writeFile(wb, `Controle_Viagens_${safeTitle}.xlsx`);
    core.toast(`Excel exportado (${cleanRows.length} registros)!`);
  }

  function printProControlFullReportPortrait() {
    if (!proControlLastReport) renderProControl();
    const rep = proControlLastReport;
    if (!rep || !rep.sortedRows.length) return core.toast("Não há viagens neste filtro para gerar o relatório.");
    const t = rep.totals;
    const filtersTxt = describeProControlActiveFilters();
    const genAt = new Date().toLocaleString("pt-BR");

    const maxPRev = Math.max(1, ...rep.personList.map(p => p.total));
    const maxLRev = Math.max(1, ...rep.locList.map(l => l.total));
    const maxPDays = Math.max(1, ...rep.personList.map(p => p.days));
    const maxMRev = Math.max(1, ...rep.monthList.map(m => m.total));

    const chartRevPersonHtml = rep.personList.map(p => {
      const w = p.total > 0 ? Math.max(4, Math.round((p.total / maxPRev) * 100)) : 0;
      const dW = p.total > 0 ? (p.diaria / p.total) * 100 : 0;
      const gW = p.total > 0 ? (p.gratLiq / p.total) * 100 : 0;
      return `<div class="bar-row"><div class="bar-top"><span>${core.esc(p.name)}</span><b>${core.money(p.total)}</b></div>
        <div class="bar-trk"><div class="bar-stk" style="width:${w}%"><span style="width:${dW.toFixed(1)}%;background:#10b981"></span><span style="width:${gW.toFixed(1)}%;background:#a855f7"></span></div></div></div>`;
    }).join("");

    const chartRevLocHtml = rep.locList.slice(0, 8).map(l => {
      const w = l.total > 0 ? Math.max(4, Math.round((l.total / maxLRev) * 100)) : 0;
      return `<div class="bar-row"><div class="bar-top"><span>${core.esc(l.city)} (${core.esc(l.tierInfo.short)})</span><b>${core.money(l.total)}</b></div>
        <div class="bar-trk"><div class="bar-fill" style="width:${w}%;background:#0284c7"></div></div></div>`;
    }).join("");

    const chartMonthHtml = rep.monthList.map(m => {
      const [yr, mo] = m.ym.split("-");
      const lbl = `${core.MON[parseInt(mo, 10) - 1]}/${yr.slice(2)}`;
      const w = m.total > 0 ? Math.max(4, Math.round((m.total / maxMRev) * 100)) : 0;
      return `<div class="bar-row"><div class="bar-top"><span>${lbl} (${m.trips}v · ${m.days}d)</span><b>${core.money(m.total)}</b></div>
        <div class="bar-trk"><div class="bar-fill" style="width:${w}%;background:#6366f1"></div></div></div>`;
    }).join("");

    const chartDaysHtml = rep.personList.slice().sort((a, b) => b.days - a.days).map(p => {
      const w = Math.max(4, Math.round((p.days / maxPDays) * 100));
      return `<div class="bar-row"><div class="bar-top"><span>${core.esc(p.name)}</span><b>${p.days}d (${p.trips}v)</b></div>
        <div class="bar-trk"><div class="bar-fill" style="width:${w}%;background:${core.esc(p.color.hex)}"></div></div></div>`;
    }).join("");

    const sumPersonTbl = `<table class="sum-tbl"><thead><tr><th>Pessoa</th><th>Posto</th><th class="num">Viagens</th><th class="num">Dias</th><th class="num">Diárias</th><th class="num">Grat. Rep. Líq.</th><th class="num">Total Geral</th></tr></thead><tbody>${rep.personList.map(p => `<tr><td><strong>${core.esc(p.name)}</strong></td><td>${core.esc(p.rankName)}</td><td class="num">${p.trips}</td><td class="num">${p.days}d</td><td class="num">${core.money(p.diaria)}</td><td class="num">${core.money(p.gratLiq)}</td><td class="num"><strong>${core.money(p.total)}</strong></td></tr>`).join("")}</tbody></table>`;

    const sumLocTbl = `<table class="sum-tbl"><thead><tr><th>Localidade</th><th>Faixa</th><th class="num">Viagens</th><th class="num">Dias</th><th class="num">Total Financeiro</th></tr></thead><tbody>${rep.locList.map(l => `<tr><td><strong>${core.esc(l.city)}</strong></td><td>${core.esc(l.tierInfo.label)}</td><td class="num">${l.trips}</td><td class="num">${l.days}d</td><td class="num"><strong>${core.money(l.total)}</strong></td></tr>`).join("")}</tbody></table>`;

    const sumMonthTbl = `<table class="sum-tbl"><thead><tr><th>Mês / Ano</th><th class="num">Viagens</th><th class="num">Dias</th><th class="num">Diárias</th><th class="num">Grat. Rep. Líq.</th><th class="num">Total Geral</th></tr></thead><tbody>${rep.monthList.map(m => {
      const [yr, mo] = m.ym.split("-");
      return `<tr><td><strong>${core.MON[parseInt(mo, 10) - 1]}/${yr}</strong></td><td class="num">${m.trips}</td><td class="num">${m.days}d</td><td class="num">${core.money(m.diaria)}</td><td class="num">${core.money(m.gratLiq)}</td><td class="num"><strong>${core.money(m.total)}</strong></td></tr>`;
    }).join("")}</tbody></table>`;

    const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">
      <title>Relatório Completo de Controle Financeiro — ${core.esc(rep.title)}</title>
      <style>
        @page { size: portrait; margin: 12mm; }
        * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        body { font-family: system-ui,-apple-system,Segoe UI,Roboto,sans-serif; color: #0f172a; margin: 0; font-size: 10.5px; line-height: 1.38; }
        .hdr { border-bottom: 2px solid #0284c7; padding-bottom: 8px; margin-bottom: 12px; }
        .hdr h1 { margin: 0 0 3px; font-size: 17px; }
        .meta { color: #475569; font-size: 10px; }
        .kpis { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin-bottom: 14px; break-inside: avoid; }
        .kpi { border: 1px solid #cbd5e1; border-top: 3px solid var(--c,#0284c7); border-radius: 8px; padding: 7px 9px; background: #f8fafc; }
        .kpi small { display: block; font-size: 8.5px; text-transform: uppercase; font-weight: 700; color: #64748b; }
        .kpi strong { font-size: 13px; color: #0f172a; display: block; margin-top: 2px; }
        .kpi span { font-size: 8.5px; color: #475569; }
        .sec { margin-bottom: 14px; break-inside: avoid; }
        .sec-open { margin-bottom: 14px; }
        h2 { font-size: 12.5px; margin: 0 0 6px; color: #0f172a; border-bottom: 1px solid #e2e8f0; padding-bottom: 3px; }
        .ctrl-tbl, .sum-tbl { width: 100%; border-collapse: collapse; font-size: 9.5px; }
        .ctrl-tbl thead, .sum-tbl thead { display: table-header-group; }
        .ctrl-tbl tfoot, .sum-tbl tfoot { display: table-row-group !important; }
        .ctrl-tbl tr, .sum-tbl tr { break-inside: avoid; page-break-inside: avoid; }
        .ctrl-tbl th, .ctrl-tbl td, .sum-tbl th, .sum-tbl td { border: 1px solid #cbd5e1; padding: 4px 5px; vertical-align: middle; text-align: left; }
        .ctrl-tbl th, .sum-tbl th { background: #f1f5f9; font-weight: 700; color: #334155; }
        .num { text-align: right !important; }
        .ctr { text-align: center !important; }
        .nowrap { white-space: nowrap; }
        .muted { color: #64748b; }
        .tag { display: inline-block; padding: 1px 5px; border-radius: 999px; background: #e0f2fe; color: #0369a1; font-size: 8.5px; font-weight: 700; }
        .tier { display: inline-block; padding: 1px 5px; border-radius: 999px; font-size: 8px; font-weight: 700; }
        .tier.t1 { background: #cffafe; color: #0e7490; }
        .tier.t2 { background: #ede9fe; color: #6d28d9; }
        .tier.t3 { background: #f1f5f9; color: #475569; }
        .mbox { display: inline-flex; flex-direction: column; align-items: flex-end; padding: 3px 5px; border-radius: 6px; border: 1px solid #cbd5e1; background: #f8fafc; min-width: 78px; }
        .mbox small { font-size: 8px; color: #64748b; }
        .mbox.m-diaria { background: #d1fae5; border: 1.5px solid #059669; color: #065f46; }
        .mbox.m-grat { background: #f3e8ff; border: 1.5px solid #9333ea; color: #581c87; }
        .mbox.m-neut { opacity: 0.45; border-style: dashed; }
        .com-yes { background: #fef3c7; color: #b45309; padding: 1px 5px; border-radius: 5px; font-weight: 700; font-size: 8.5px; }
        .tfoot-row td { background: #f1f5f9; border-top: 2px solid #64748b; }
        .c-ok { color: #047857; }
        .c-purp { color: #7e22ce; }
        .gtot { background: #e0f2fe; border: 1px solid #0284c7; border-radius: 6px; padding: 2px 6px; text-align: right; }
        .gtot small { display: block; font-size: 7.5px; color: #0369a1; font-weight: 800; }
        .charts-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 14px; }
        .ch-card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 10px; background: #fff; break-inside: avoid; }
        .ch-card h3 { margin: 0 0 6px; font-size: 11px; color: #0f172a; }
        .bar-row { margin-bottom: 5px; }
        .bar-top { display: flex; justify-content: space-between; font-size: 9px; margin-bottom: 2px; }
        .bar-trk { height: 7px; border-radius: 999px; background: #e2e8f0; overflow: hidden; }
        .bar-fill { height: 100%; border-radius: 999px; }
        .bar-stk { height: 100%; display: flex; border-radius: 999px; overflow: hidden; }
        .bar-stk span { display: block; height: 100%; }
      </style></head><body>
      <div class="hdr">
        <h1><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z'/><polyline points='14 2 14 8 20 8'/><line x1='16' y1='13' x2='8' y2='13'/><line x1='16' y1='17' x2='8' y2='17'/></svg> Relatório Completo de Controle de Viagens &amp; Financeiro — ${core.esc(rep.title)}</h1>
        <div class="meta">Filtros aplicados: ${core.esc(filtersTxt)} · Gerado em ${core.esc(genAt)}</div>
      </div>
      <div class="kpis">
        <div class="kpi" style="--c:#38bdf8"><small>Viagens Consolidadas</small><strong>${t.uniqueTrips}</strong><span>${t.launches} lançamentos de origem</span></div>
        <div class="kpi" style="--c:#f59e0b"><small>Dias Reais Fora</small><strong>${t.sumDiasFora}d</strong><span>${core.num(t.sumDiariasQty, 1)} diárias · ${t.sumOverlap || 0}d sobrepostos não cobrados</span></div>
        <div class="kpi" style="--c:#10b981"><small>Total Diárias</small><strong>${core.money(t.sumDiariasVal)}</strong><span>${t.countDiariaRows} lanç.</span></div>
        <div class="kpi" style="--c:#a855f7"><small>Grat. Rep. Líq.</small><strong>${core.money(t.sumGratLiq)}</strong><span>Bruto: ${core.money(t.sumGratBruta)}</span></div>
        <div class="kpi" style="--c:#0284c7"><small>Total Geral</small><strong>${core.money(t.sumTotalGeral)}</strong><span>Diárias + Grat. Líq.</span></div>
      </div>
      <div class="sec-open">
        <h2><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='8' y='2' width='8' height='4' rx='1'/><path d='M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2'/><path d='M9 12h6'/><path d='M9 16h6'/></svg> Planilha de Controle de Viagens e Financeiro</h2>
        ${buildControlPrintableTableHTML(rep)}
      </div>
      <div class="charts-2">
        <div class="ch-card"><h3><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><line x1='12' y1='2' x2='12' y2='22'/><path d='M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6'/></svg> Recebimentos por Pessoa (Diária vs Grat. Rep.)</h3>${chartRevPersonHtml || '<span class="muted">Sem dados</span>'}</div>
        <div class="ch-card"><h3><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z'/><circle cx='12' cy='10' r='3'/></svg> Recebimentos por Localidade</h3>${chartRevLocHtml || '<span class="muted">Sem dados</span>'}</div>
        <div class="ch-card"><h3><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='22 7 13.5 15.5 8.5 10.5 2 17'/><polyline points='16 7 22 7 22 13'/></svg> Evolução Mensal Financeira</h3>${chartMonthHtml || '<span class="muted">Sem dados</span>'}</div>
        <div class="ch-card"><h3><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='3' y='4' width='18' height='18' rx='2'/><path d='M16 2v4'/><path d='M8 2v4'/><path d='M3 10h18'/></svg> Total de Dias Fora por Pessoa</h3>${chartDaysHtml || '<span class="muted">Sem dados</span>'}</div>
      </div>
      <div class="sec"><h2><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='8' r='4'/><path d='M4 20c0-3.8 3.6-6 8-6s8 2.2 8 6'/></svg> Resumo Financeiro por Pessoa</h2>${sumPersonTbl}</div>
      <div class="sec"><h2><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z'/><circle cx='12' cy='10' r='3'/></svg> Resumo Financeiro por Localidade</h2>${sumLocTbl}</div>
      <div class="sec"><h2><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='3' y='4' width='18' height='18' rx='2'/><path d='M16 2v4'/><path d='M8 2v4'/><path d='M3 10h18'/></svg> Resumo Financeiro por Período (Mês/Ano)</h2>${sumMonthTbl}</div>
      <script>window.onload=function(){window.print();};</script>
      </body></html>`;

    const win = window.open("", "_blank");
    if (!win) return core.toast("Permita pop-ups para imprimir o relatório completo.");
    win.document.open();
    win.document.write(html);
    win.document.close();
  }

  /* ---------- 2E. CENTRAL DE DOCUMENTOS (ANEXOS GERAIS + BILHETES DE VIAGEM) ---------- */
  function collectAllProDocuments(allCardsOpt = null) {
    const cards = allCardsOpt || getProSortedActivities();
    const cols = getMergedColumns();
    const colMap = new Map(cols.map(c => [c.id, c.title]));
    const labelsMap = new Map(getMergedLabels().map(l => [l.id, l]));
    const out = [];

    cards.forEach(c => {
      const asgList = getCardAssigneesList(c);
      const asgNames = asgList.map(e => e.name);
      const hasTravel = asgList.some(e => e.travels);
      const travelModes = new Set();
      asgList.forEach(e => {
        if (e.travels) {
          travelModes.add(sanitizeTravelMode(e.travelMode) || sanitizeTravelMode(c.travelFinanceMode) || "diaria");
        }
      });
      if (!travelModes.size && c.travelFinanceMode) travelModes.add(sanitizeTravelMode(c.travelFinanceMode));

      const rawLoc = getCardTravelLocationSafe(c);
      const city = rawLoc ? shortLocationCityName(rawLoc) : "";
      const colTitle = colMap.get(c.columnId) || c.columnTitle || "Sem lista";
      const td = (c.travelDetails && typeof c.travelDetails === "object") ? c.travelDetails : {};
      const cardLabels = (Array.isArray(c.labels) ? c.labels : []).map(id => labelsMap.get(id)).filter(Boolean);
      const cardTags = Array.isArray(c.tags) ? c.tags : [];
      const cardTravelHasCost = Boolean(td.hasCost && Number(td.costAmount) > 0) || (c.finDirection === "expense" && (Number(c.actualAmount) > 0 || Number(c.amount) > 0));
      const locators = (Array.isArray(td.segments) ? td.segments : []).map(s => s.locator).filter(Boolean).join(" ");

      const pushDoc = (raw, origin) => {
        if (!raw || typeof raw !== "object") return;
        const fileName = String(raw.fileName || raw.name || "Documento").trim();
        const isLink = Boolean(raw.isLink);
        const mimeType = String(raw.mimeType || "");
        const fileCategory = detectFileCategory(fileName, mimeType, isLink);
        const uploadedAt = toIsoStamp(raw.uploadedAt || raw.createdAt);
        const uploadIso = /^\d{4}-\d{2}-\d{2}/.test(uploadedAt) ? uploadedAt.slice(0, 10) : (c.start || "");
        const eventIso = String(c._origStart || c.start || "").trim();
        const legType = origin === "travel" ? (raw.legType || "ida") : "";
        const legMeta = legType ? (LEG_TYPE_META[legType] || LEG_TYPE_META.ida) : null;
        out.push({
          docKey: `${origin}:${c.id}:${raw._minuteId ? raw._minuteId + ":" : ""}${raw.id || fileName}`,
          id: String(raw.id || ""),
          minuteId: String(raw._minuteId || ""),
          origin,
          originLabel: origin === "travel" ? `Viagem${legMeta ? ` · ${legMeta.label}` : ""}` : "Geral",
          originShort: origin === "travel" ? "Viagem" : "Geral",
          legType,
          label: String(raw.label || ""),
          fileName,
          url: resolveDocHref(raw),
          rawUrl: String(raw.url || ""),
          isLink,
          mimeType,
          fileCategory,
          size: Math.max(0, Number(raw.size) || 0),
          uploadedAt,
          uploadIso,
          eventIso,
          eventEndIso: String(c._origEnd || c.end || eventIso),
          card: c,
          cardId: c.id,
          cardName: String(c.name || "Sem título"),
          cardType: String(c.type || "Outro"),
          columnId: String(c.columnId || ""),
          columnTitle: colTitle,
          priority: String(c.priority || "Média"),
          client: String(c.client || "").trim(),
          assignees: asgNames,
          hasTravel,
          location: rawLoc,
          city,
          labels: cardLabels,
          labelIds: Array.isArray(c.labels) ? c.labels : [],
          tags: cardTags,
          travelModes,
          hasCost: cardTravelHasCost,
          searchHay: [
            fileName,
            raw.label || "",
            c.name || "",
            c.notes || "",
            td.notes || "",
            locators,
            c.client || "",
            rawLoc,
            asgNames.join(" "),
            cardTags.join(" ")
          ].join(" ").toLowerCase()
        });
      };

      const seenTravelIds = new Set();
      const tickets = Array.isArray(td.tickets) ? td.tickets : (td.ticketFile ? [td.ticketFile] : []);
      tickets.forEach(tk => {
        if (tk?.id) seenTravelIds.add(tk.id);
        pushDoc(tk, "travel");
      });
      (Array.isArray(c.attachments) ? c.attachments : []).forEach(att => {
        // Evita duplicidade visual se um anexo legado também estava em ticketFile
        if (att?.id && seenTravelIds.has(att.id)) return;
        pushDoc(att, "general");
      });
      (Array.isArray(c.minutes) ? c.minutes : []).forEach(min => {
        if (!min || typeof min !== "object") return;
        const mDate = String(min.meetingDate || "").slice(0, 10) || String(c._origStart || c.start || "");
        const mUpd = String(min.updatedAt || min.createdAt || "");
        const mUpdIso = /^\d{4}-\d{2}-\d{2}/.test(mUpd) ? mUpd.slice(0, 10) : mDate;
        const plainSnip = String(min.html || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 300);
        out.push({
          docKey: `minutes:${c.id}:${min.id}`,
          id: min.id,
          minuteId: min.id,
          minuteObj: min,
          origin: "minutes",
          originLabel: "Ata de Reunião",
          originShort: "Ata",
          legType: "",
          label: Array.isArray(min.participants) && min.participants.length ? `${min.participants.slice(0, 2).join(", ")}` : "Ata de Reunião",
          fileName: min.title || `Ata - ${c.name || "Reunião"}`,
          url: "",
          rawUrl: "",
          isLink: false,
          mimeType: "text/html",
          fileCategory: "document",
          size: 0,
          uploadedAt: mUpd,
          uploadIso: mUpdIso,
          eventIso: mDate,
          eventEndIso: mDate,
          card: c,
          cardId: c.id,
          cardName: String(c.name || "Sem título"),
          cardType: String(c.type || "Outro"),
          columnId: String(c.columnId || ""),
          columnTitle: colTitle,
          priority: String(c.priority || "Média"),
          client: String(c.client || "").trim(),
          assignees: asgNames,
          hasTravel,
          location: rawLoc,
          city,
          labels: cardLabels,
          labelIds: Array.isArray(c.labels) ? c.labels : [],
          tags: cardTags,
          travelModes,
          hasCost: cardTravelHasCost,
          searchHay: [
            min.title || "", plainSnip, (min.participants || []).join(" "),
            c.name || "", c.client || "", rawLoc, asgNames.join(" "), cardTags.join(" ")
          ].join(" ").toLowerCase()
        });
        (Array.isArray(min.attachments) ? min.attachments : []).forEach(matt => {
          pushDoc({ ...matt, _minuteId: min.id, label: `Anexo da Ata: ${min.title || "Ata"}` }, "general");
        });
      });
    });

    // Documentos Nativos Ricos (v91 — Texto + Imagens editáveis)
    const selectedTrips = core.getSelectedTrips ? core.getSelectedTrips() : [core.getActiveTrip?.()].filter(Boolean);
    const cardById = new Map(cards.map(c => [c.id, c]));
    selectedTrips.forEach(tr => {
      const rDocs = Array.isArray(tr?.data?.richDocs) ? tr.data.richDocs : [];
      rDocs.forEach(rd => {
        if (!rd || !rd.id) return;
        const linkedCard = rd.cardId ? cardById.get(rd.cardId) : null;
        const plainSnip = String(rd.html || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 260);
        const updIso = rd.updatedAt ? new Date(rd.updatedAt).toISOString().slice(0, 10) : "";
        out.push({
          docKey: `richdoc::${tr.id}::${rd.id}`,
          id: rd.id,
          richDocId: rd.id,
          richDocObj: rd,
          tripId: tr.id,
          origin: "native",
          originLabel: "Documento Ziza",
          originShort: "Doc",
          legType: "",
          label: rd.updatedByName ? `Por ${rd.updatedByName}` : "Documento editável",
          fileName: String(rd.title || "Documento sem título").trim(),
          url: "",
          rawUrl: "",
          isLink: false,
          mimeType: "text/html",
          fileCategory: "document",
          size: String(rd.html || "").length,
          uploadedAt: rd.updatedAt ? new Date(rd.updatedAt).toISOString() : "",
          uploadIso: updIso,
          eventIso: linkedCard?.start || updIso,
          eventEndIso: linkedCard?.end || updIso,
          card: linkedCard || null,
          cardId: linkedCard?.id || rd.cardId || "",
          cardName: linkedCard ? String(linkedCard.name || "Sem título") : String(tr.name || tr.data?.title || "Projeto"),
          cardType: linkedCard ? String(linkedCard.type || "Tarefa") : "Documento",
          columnId: linkedCard ? String(linkedCard.columnId || "") : "",
          columnTitle: linkedCard ? (colMap.get(linkedCard.columnId) || "Sem lista") : "Projeto",
          priority: linkedCard ? String(linkedCard.priority || "Média") : "Média",
          client: linkedCard ? String(linkedCard.client || "").trim() : "",
          assignees: linkedCard ? getCardAssigneesList(linkedCard).map(e => e.name) : (rd.authorName ? [rd.authorName] : []),
          hasTravel: false,
          location: linkedCard ? String(linkedCard.location || "").trim() : "",
          city: linkedCard?.location ? shortLocationCityName(linkedCard.location) : "",
          labels: linkedCard ? (Array.isArray(linkedCard.labels) ? linkedCard.labels : []).map(id => labelsMap.get(id)).filter(Boolean) : [],
          labelIds: linkedCard && Array.isArray(linkedCard.labels) ? linkedCard.labels : [],
          tags: linkedCard && Array.isArray(linkedCard.tags) ? linkedCard.tags : [],
          travelModes: new Set(),
          hasCost: false,
          searchHay: [rd.title || "", plainSnip, rd.authorName || "", linkedCard?.name || ""].join(" ").toLowerCase()
        });
      });
    });

    return out;
  }

  function populateSelectPreserve(sel, defaultLabel, optionsArr) {
    if (!sel) return;
    const prev = sel.value || "";
    sel.innerHTML = `<option value="">${defaultLabel}</option>`
      + optionsArr.map(([val, lbl]) => `<option value="${core.esc(val)}">${core.esc(lbl)}</option>`).join("");
    if (prev && optionsArr.some(([v]) => v === prev)) sel.value = prev;
    else sel.value = "";
  }

  function refreshProDocsFilterOptions(allDocs) {
    const eventsMap = new Map();
    const yearsSet = new Set();
    const monthsSet = new Set();
    const colsMap = new Map();
    const typesSet = new Set();
    const asgSet = new Set();
    const clientsSet = new Set();
    const locsSet = new Set();
    const labelsMap = new Map();
    const tagsSet = new Set();
    const dateMode = $("#proDocsDateMode")?.value || "event";
    const pickedYear = $("#proDocsYearFilter")?.value || "";

    allDocs.forEach(d => {
      if (d.cardId) eventsMap.set(d.cardId, d.cardName);
      const refIso = dateMode === "upload" ? d.uploadIso : d.eventIso;
      if (refIso && refIso.length >= 7) {
        const y = refIso.slice(0, 4);
        yearsSet.add(y);
        if (!pickedYear || y === pickedYear) monthsSet.add(refIso.slice(0, 7));
      }
      if (d.columnId) colsMap.set(d.columnId, d.columnTitle);
      if (d.cardType) typesSet.add(d.cardType);
      d.assignees.forEach(a => asgSet.add(a));
      if (d.client) clientsSet.add(d.client);
      if (d.city || d.location) locsSet.add(d.city || d.location);
      d.labels.forEach(l => labelsMap.set(l.id, l.name));
      d.tags.forEach(t => tagsSet.add(t));
    });

    populateSelectPreserve($("#proDocsEventFilter"), "Todos os eventos", [...eventsMap.entries()].sort((a, b) => a[1].localeCompare(b[1])));
    populateSelectPreserve($("#proDocsYearFilter"), "Todos os anos", [...yearsSet].sort().map(y => [y, `${y}`]));
    populateSelectPreserve($("#proDocsMonthFilter"), "Todos os meses", [...monthsSet].sort().map(ym => {
      const [y, m] = ym.split("-");
      return [ym, `${core.MON[parseInt(m, 10) - 1]}/${y}`];
    }));
    populateSelectPreserve($("#proDocsColFilter"), "Todas as listas", [...colsMap.entries()]);
    populateSelectPreserve($("#proDocsCardTypeFilter"), "Todos os tipos", [...typesSet].sort().map(t => [t, getProTypeInfo(t).short]));
    populateSelectPreserve($("#proDocsAssigneeFilter"), "Todos os responsáveis", [...asgSet].sort().map(a => [a, a]));
    populateSelectPreserve($("#proDocsClientFilter"), "Todos os clientes", [...clientsSet].sort().map(c => [c, c]));
    populateSelectPreserve($("#proDocsLocationFilter"), "Todas as localidades", [...locsSet].sort().map(l => [l, l]));
    populateSelectPreserve($("#proDocsLabelFilter"), "Todas as etiquetas", [...labelsMap.entries()].sort((a, b) => a[1].localeCompare(b[1])));
    populateSelectPreserve($("#proDocsTagFilter"), "Todas as tags", [...tagsSet].sort().map(t => [t, `#${t}`]));
  }

  function getProDocsFilterCfg() {
    return {
      search: ($("#proDocsSearch")?.value || "").trim().toLowerCase(),
      origin: proDocsOrigin || $("#proDocsOriginFilter")?.value || "",
      fileType: $("#proDocsFileTypeFilter")?.value || "",
      eventId: $("#proDocsEventFilter")?.value || "",
      dateMode: $("#proDocsDateMode")?.value || "event",
      year: $("#proDocsYearFilter")?.value || "",
      month: $("#proDocsMonthFilter")?.value || "",
      dateFrom: $("#proDocsDateFrom")?.value || "",
      dateTo: $("#proDocsDateTo")?.value || "",
      colId: $("#proDocsColFilter")?.value || "",
      cardType: $("#proDocsCardTypeFilter")?.value || "",
      prio: $("#proDocsPrioFilter")?.value || "",
      assignee: $("#proDocsAssigneeFilter")?.value || "",
      client: $("#proDocsClientFilter")?.value || "",
      hasTravel: $("#proDocsHasTravelFilter")?.value || "",
      location: $("#proDocsLocationFilter")?.value || "",
      labelId: $("#proDocsLabelFilter")?.value || "",
      tag: $("#proDocsTagFilter")?.value || "",
      finMode: $("#proDocsFinModeFilter")?.value || ""
    };
  }

  function countActiveProDocsFilters(cfg) {
    return (cfg.search ? 1 : 0)
      + (cfg.origin ? 1 : 0)
      + (cfg.fileType ? 1 : 0)
      + (cfg.eventId ? 1 : 0)
      + (cfg.year ? 1 : 0)
      + (cfg.month ? 1 : 0)
      + ((cfg.dateFrom || cfg.dateTo) ? 1 : 0)
      + (cfg.colId ? 1 : 0)
      + (cfg.cardType ? 1 : 0)
      + (cfg.prio ? 1 : 0)
      + (cfg.assignee ? 1 : 0)
      + (cfg.client ? 1 : 0)
      + (cfg.hasTravel ? 1 : 0)
      + (cfg.location ? 1 : 0)
      + (cfg.labelId ? 1 : 0)
      + (cfg.tag ? 1 : 0)
      + (cfg.finMode ? 1 : 0);
  }

  function resetProDocsFilters() {
    proDocsOrigin = "";
    [
      "#proDocsSearch", "#proDocsOriginFilter", "#proDocsFileTypeFilter", "#proDocsEventFilter",
      "#proDocsYearFilter", "#proDocsMonthFilter", "#proDocsDateFrom", "#proDocsDateTo",
      "#proDocsColFilter", "#proDocsCardTypeFilter", "#proDocsPrioFilter", "#proDocsAssigneeFilter",
      "#proDocsClientFilter", "#proDocsHasTravelFilter", "#proDocsLocationFilter",
      "#proDocsLabelFilter", "#proDocsTagFilter", "#proDocsFinModeFilter"
    ].forEach(s => { if ($(s)) $(s).value = ""; });
    if ($("#proDocsDateMode")) $("#proDocsDateMode").value = "event";
    $("#proDocsOriginSeg")?.querySelectorAll("button").forEach(b => b.classList.toggle("active", (b.dataset.docOrigin || "") === ""));
    renderProDocs();
  }

  function openProDocPreviewModal(doc) {
    const dlg = $("#proDocPreviewModal");
    if (!dlg || !doc) return;
    proDocsPreviewCurrent = doc;
    const cat = doc.fileCategory || detectFileCategory(doc.fileName, doc.mimeType, doc.isLink);
    const href = doc.url || resolveDocHref(doc);
    if ($("#proDocPreviewTitle")) $("#proDocPreviewTitle").textContent = `${fileCategoryIcon(cat)} ${doc.fileName || "Documento"}`;
    const metaBits = [
      doc.originLabel || "",
      doc.cardName ? `Cartão: ${doc.cardName}` : "",
      doc.size ? formatBytesShort(doc.size) : ""
    ].filter(Boolean);
    if ($("#proDocPreviewMeta")) $("#proDocPreviewMeta").textContent = metaBits.join(" · ");

    const dlBtn = $("#btnProDocPreviewDownload");
    if (dlBtn) {
      if (href) {
        dlBtn.hidden = false;
        dlBtn.href = href;
        if (doc.isLink) {
          dlBtn.removeAttribute("download");
          dlBtn.textContent = "Abrir Link";
        } else {
          dlBtn.setAttribute("download", doc.fileName || "documento");
          dlBtn.textContent = "Baixar";
        }
      } else {
        dlBtn.hidden = true;
      }
    }
    const cardBtn = $("#btnProDocPreviewOpenCard");
    if (cardBtn) cardBtn.hidden = !doc.cardId;

    const body = $("#proDocPreviewBody");
    if (body) {
      if (!href) {
        body.innerHTML = `<div class="pro-doc-preview-fallback"><div style="font-size:2.4rem">${fileCategoryIcon(cat)}</div><strong>Arquivo local sem URL de pré-visualização</strong><p class="muted small">Salve o cartão com servidor ativo para visualizar ou baixar o arquivo.</p></div>`;
      } else if (cat === "image") {
        body.innerHTML = `<div class="pro-doc-preview-img-wrap"><img src="${core.esc(href)}" alt="${core.esc(doc.fileName || "Imagem")}"></div>`;
      } else if (cat === "pdf") {
        body.innerHTML = `<iframe class="pro-doc-preview-frame" src="${core.esc(href)}" title="${core.esc(doc.fileName || "PDF")}"></iframe>`;
      } else {
        body.innerHTML = `<div class="pro-doc-preview-fallback">
          <div style="font-size:2.6rem">${fileCategoryIcon(cat)}</div>
          <strong>${core.esc(doc.fileName || "Documento")}</strong>
          <p class="muted small">${doc.isLink ? "Link externo anexado ao cartão. Clique em Abrir Link abaixo para acessar." : "Pré-visualização nativa indisponível para este formato no navegador. Use o botão Baixar abaixo."}</p>
        </div>`;
      }
    }
    dlg.showModal();
  }

  function openProDocDeleteModal(doc) {
    const dlg = $("#proDocDeleteModal");
    if (!dlg || !doc) return;
    proDocsPendingDelete = doc;
    const msgEl = $("#proDocDelMessage");
    if (msgEl) {
      msgEl.innerHTML = `Deseja excluir <strong>${core.esc(doc.fileName)}</strong> (${core.esc(doc.originShort)}) vinculado ao cartão <strong>${core.esc(doc.cardName)}</strong>?`;
    }
    dlg.showModal();
  }

  async function confirmDeleteProDoc() {
    const doc = proDocsPendingDelete;
    proDocsPendingDelete = null;
    $("#proDocDeleteModal")?.close();
    if (!doc || !doc.cardId) return;
    const ctx = findProCardContext(doc.cardId);
    if (!ctx) return core.toast("Cartão vinculado não encontrado.");
    if (ctx.trip?.role === "viewer") return core.toast("Projeto compartilhado somente para visualização.");
    const a = ctx.activity;
    if (doc.origin === "minutes" && doc.minuteId) {
      a.minutes = (Array.isArray(a.minutes) ? a.minutes : []).filter(m => m.id !== doc.minuteId);
      await core.saveTripRecord(ctx.trip, `Ata "${doc.fileName}" removida!`);
      return;
    }
    if (doc.origin === "travel") {
      if (a.travelDetails && Array.isArray(a.travelDetails.tickets)) {
        a.travelDetails.tickets = a.travelDetails.tickets.filter(t => !(
          (doc.id && t.id === doc.id) || (!doc.id && t.fileName === doc.fileName)
        ));
        a.travelDetails.ticketFile = a.travelDetails.tickets[0] ? { ...a.travelDetails.tickets[0] } : null;
      }
    }
    if (Array.isArray(a.attachments)) {
      a.attachments = a.attachments.filter(att => !(
        (doc.id && att.id === doc.id) || (!doc.id && att.fileName === doc.fileName)
      ));
    }
    if (Array.isArray(a.minutes)) {
      a.minutes.forEach(m => {
        if (Array.isArray(m.attachments)) {
          m.attachments = m.attachments.filter(att => !(
            (doc.id && att.id === doc.id) || (!doc.id && att.fileName === doc.fileName)
          ));
        }
      });
    }
    if (doc.id && !doc.isLink && window.FeriasApi?.deleteAttachment) {
      try { await window.FeriasApi.deleteAttachment(doc.id, { cardId: a.id }); } catch {}
    }
    await core.saveTripRecord(ctx.trip, `Documento "${doc.fileName}" removido!`);
  }

  /* ---------- RENOMEAÇÃO DE ANEXOS (PRESERVANDO EXTENSÃO E SINCRONIZADA) ---------- */
  function splitFileNameExt(fullName, isLink = false) {
    const raw = String(fullName || "").trim();
    if (isLink || !raw) return { base: raw, ext: "" };
    const dot = raw.lastIndexOf(".");
    if (dot > 0 && dot < raw.length - 1 && (raw.length - dot) <= 10) {
      return { base: raw.slice(0, dot), ext: raw.slice(dot) };
    }
    return { base: raw, ext: "" };
  }

  let renameAttPendingCb = null;
  let renameAttPendingExt = "";

  function openRenameAttachmentModal({ fileName, isLink = false, onConfirm }) {
    const dlg = $("#renameAttModal");
    const inp = $("#renameAttInput");
    const extBadge = $("#renameAttExtBadge");
    if (!dlg || !inp) {
      const { base, ext } = splitFileNameExt(fileName, isLink);
      if (window.myplanPromptDialog) {
        window.myplanPromptDialog({
          title: "Renomear Arquivo",
          label: `Nome${ext ? ` (extensão ${ext} preservada)` : ""}`,
          value: base,
          submitLabel: "Salvar"
        }).then(next => { if (next && next.trim() && onConfirm) onConfirm(next.trim() + ext); });
      }
      return;
    }
    const { base, ext } = splitFileNameExt(fileName, isLink);
    renameAttPendingExt = ext;
    renameAttPendingCb = onConfirm || null;
    inp.value = base;
    if (extBadge) {
      extBadge.textContent = ext;
      extBadge.hidden = !ext;
    }
    dlg.showModal();
    setTimeout(() => { inp.focus(); inp.select(); }, 30);
  }

  async function renameAttachmentOnCard(cardId, { id, oldFileName, isLink = false, newFileName }) {
    const cleanNew = String(newFileName || "").trim();
    if (!cleanNew || cleanNew === oldFileName) return false;
    const ctx = cardId ? findProCardContext(cardId) : null;
    if (ctx?.trip?.role === "viewer") {
      core.toast("Projeto compartilhado somente para visualização.");
      return false;
    }
    if (id && !isLink && window.FeriasApi?.renameAttachment) {
      try { await window.FeriasApi.renameAttachment(id, cleanNew); } catch (err) {
        core.toast("" + (err.message || "Falha ao renomear arquivo no servidor."));
        return false;
      }
    }
    const matches = item => item && ((id && item.id === id) || (!id && item.fileName === oldFileName));
    if (ctx?.activity) {
      const a = ctx.activity;
      if (Array.isArray(a.attachments)) {
        a.attachments.forEach(att => { if (matches(att)) att.fileName = cleanNew; });
      }
      if (a.travelDetails && Array.isArray(a.travelDetails.tickets)) {
        a.travelDetails.tickets.forEach(tk => { if (matches(tk)) tk.fileName = cleanNew; });
        if (a.travelDetails.ticketFile && matches(a.travelDetails.ticketFile)) {
          a.travelDetails.ticketFile.fileName = cleanNew;
        }
      }
      if (Array.isArray(a.minutes)) {
        a.minutes.forEach(m => {
          if (Array.isArray(m.attachments)) {
            m.attachments.forEach(matt => { if (matches(matt)) matt.fileName = cleanNew; });
          }
        });
      }
    }
    // Sincronizar imediatamente caso o modal do cartão esteja aberto para o mesmo cartão
    if (editingProCardId && editingProCardId === cardId) {
      proModalAttachments.forEach(att => { if (matches(att)) att.fileName = cleanNew; });
      proModalTickets.forEach(tk => { if (matches(tk)) tk.fileName = cleanNew; });
      renderProModalAttachments();
      renderProModalTicketsList();
    }
    if (ctx?.trip) {
      await core.saveTripRecord(ctx.trip, `Documento renomeado para "${cleanNew}"`);
    } else {
      renderProDocs();
    }
    return true;
  }

  function renderProDocs(allCardsOpt = null) {
    if (!$("#view-pro-docs")) return;
    const allDocs = collectAllProDocuments(allCardsOpt);
    refreshProDocsFilterOptions(allDocs);
    const cfg = getProDocsFilterCfg();

    // Sincronizar segmented e select de origem
    if ($("#proDocsOriginFilter") && $("#proDocsOriginFilter").value !== cfg.origin) {
      $("#proDocsOriginFilter").value = cfg.origin;
    }
    $("#proDocsOriginSeg")?.querySelectorAll("button").forEach(b => {
      b.classList.toggle("active", (b.dataset.docOrigin || "") === cfg.origin);
    });

    const filtered = allDocs.filter(d => {
      if (cfg.search && !d.searchHay.includes(cfg.search)) return false;
      if ($("#proDocsHideMinutesChk")?.checked && d.origin === "minutes") return false;
      if (cfg.origin === "no_minutes" && d.origin === "minutes") return false;
      else if (cfg.origin && cfg.origin !== "no_minutes" && d.origin !== cfg.origin) return false;
      if (cfg.fileType && d.fileCategory !== cfg.fileType) return false;
      if (cfg.eventId && d.cardId !== cfg.eventId) return false;
      const refIso = cfg.dateMode === "upload" ? d.uploadIso : d.eventIso;
      if (cfg.year && (!refIso || !refIso.startsWith(cfg.year))) return false;
      if (cfg.month && (!refIso || !refIso.startsWith(cfg.month))) return false;
      if (cfg.dateFrom && (!refIso || refIso < cfg.dateFrom)) return false;
      if (cfg.dateTo && (!refIso || refIso > cfg.dateTo)) return false;
      if (cfg.colId && d.columnId !== cfg.colId) return false;
      if (cfg.cardType && d.cardType !== cfg.cardType) return false;
      if (cfg.prio && d.priority !== cfg.prio) return false;
      if (cfg.assignee && !d.assignees.some(a => a.toLowerCase() === cfg.assignee.toLowerCase())) return false;
      if (cfg.client && d.client.toLowerCase() !== cfg.client.toLowerCase()) return false;
      if (cfg.hasTravel === "yes" && !d.hasTravel) return false;
      if (cfg.hasTravel === "no" && d.hasTravel) return false;
      if (cfg.location && (d.city || d.location).toLowerCase() !== cfg.location.toLowerCase()) return false;
      if (cfg.labelId && !d.labelIds.includes(cfg.labelId)) return false;
      if (cfg.tag && !d.tags.some(t => t.toLowerCase() === cfg.tag.toLowerCase())) return false;
      if (cfg.finMode) {
        if (cfg.finMode === "has_cost" && !d.hasCost) return false;
        else if (cfg.finMode === "no_cost" && d.hasCost) return false;
        else if (["diaria", "grat_rep", "comissionamento"].includes(cfg.finMode) && !d.travelModes.has(cfg.finMode)) return false;
      }
      return true;
    });

    // Ordenação
    const sorted = filtered.slice().sort((a, b) => {
      if (proDocsSort === "name") return a.fileName.localeCompare(b.fileName);
      if (proDocsSort === "event_date") {
        return String(a.eventIso || "9999-99-99").localeCompare(String(b.eventIso || "9999-99-99")) || a.fileName.localeCompare(b.fileName);
      }
      const ta = a.uploadedAt || a.uploadIso || a.eventIso || "";
      const tb = b.uploadedAt || b.uploadIso || b.eventIso || "";
      if (proDocsSort === "oldest") return String(ta).localeCompare(String(tb)) || a.fileName.localeCompare(b.fileName);
      return String(tb).localeCompare(String(ta)) || a.fileName.localeCompare(b.fileName);
    });

    const activeCnt = countActiveProDocsFilters(cfg);
    if ($("#btnProDocsFilterPop")) $("#btnProDocsFilterPop").classList.toggle("has-active", activeCnt > 0);
    if ($("#proDocsFilterCount")) {
      $("#proDocsFilterCount").textContent = activeCnt ? String(activeCnt) : "";
      $("#proDocsFilterCount").hidden = !activeCnt;
    }
    if ($("#btnProDocsClearFilters")) $("#btnProDocsClearFilters").hidden = activeCnt === 0;
    if ($("#btnProDocsResetInline")) $("#btnProDocsResetInline").hidden = activeCnt === 0;

    const minutesCnt = sorted.filter(d => d.origin === "minutes").length;
    const travelCnt = sorted.filter(d => d.origin === "travel").length;
    const generalCnt = sorted.length - travelCnt - minutesCnt;
    if ($("#proDocsSummaryBar")) {
      $("#proDocsSummaryBar").textContent = window.MyPlanI18n?.t("ui149x.docsSummary", { n: sorted.length, m: minutesCnt, t: travelCnt, g: generalCnt }, "") || `Exibindo ${sorted.length} ${sorted.length === 1 ? "documento" : "documentos"} (${minutesCnt} ${minutesCnt === 1 ? "ata" : "atas"}, ${travelCnt} de viagem, ${generalCnt} ${generalCnt === 1 ? "geral" : "gerais"})`;
    }

    const emptyEl = $("#proDocsEmptyBanner");
    const listCard = $("#proDocsListCard");
    const gridEl = $("#proDocsCardsGrid");

    if (!sorted.length) {
      if (emptyEl) {
        emptyEl.hidden = false;
        emptyEl.innerHTML = `<div class="pro-travels-empty-inner">
          <div style="font-size:2rem"></div>
          <h3>${allDocs.length ? "Nenhum documento encontrado com os filtros atuais" : "Nenhum documento anexado ainda"}</h3>
          <p class="muted small">${allDocs.length
            ? "Ajuste a busca ou limpe os filtros para visualizar todos os anexos e bilhetes do projeto."
            : "Crie documentos ricos diretamente aqui no Ziza ou anexe arquivos nos cartões para centralizá-los neste painel."}</p>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:8px">
            <button type="button" class="btn primary small" id="btnProDocsEmptyNew"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg> <span>Novo Documento</span></button>
            ${allDocs.length ? `<button type="button" class="btn ghost small" id="btnProDocsEmptyReset">✕ Limpar filtros</button>` : ""}
          </div>
        </div>`;
        if ($("#btnProDocsEmptyNew", emptyEl)) {
          $("#btnProDocsEmptyNew", emptyEl).onclick = () => window.MyPlanDocEditor?.openNew?.({ tripId: core.getActiveTrip?.()?.id || "" });
        }
        if ($("#btnProDocsEmptyReset", emptyEl)) $("#btnProDocsEmptyReset", emptyEl).onclick = resetProDocsFilters;
      }
      if (listCard) listCard.hidden = true;
      if (gridEl) gridEl.hidden = true;
      return;
    }

    if (emptyEl) { emptyEl.hidden = true; emptyEl.innerHTML = ""; }
    const showGrid = proDocsView === "grid";
    if (listCard) listCard.hidden = showGrid;
    if (gridEl) gridEl.hidden = !showGrid;

    const docByKey = new Map(sorted.map(d => [d.docKey, d]));

    // Render Lista/Tabela (Desktop padrão)
    const tbl = $("#proDocsTable");
    if (tbl && !showGrid) {
      tbl.innerHTML = `
        <thead>
          <tr>
            <th>Documento</th>
            <th>Origem</th>
            <th>Cartão Vinculado</th>
            <th>Responsável(is)</th>
            <th>Localidade</th>
            <th>Etiquetas / Tags</th>
            <th>Data</th>
            <th style="text-align:right">Ações</th>
          </tr>
        </thead>
        <tbody>
          ${sorted.map(d => {
            const asgHtml = d.assignees.length
              ? d.assignees.slice(0, 2).map(nm => {
                  const c = colorForAssignee(nm);
                  return `<span class="pro-assignee-badge pro-ctrl-asg-compact" style="--asg-bg:${c.bg};--asg-fg:${c.fg};--asg-bd:${c.bd}">${core.esc(nm)}</span>`;
                }).join("") + (d.assignees.length > 2 ? `<span class="muted small">+${d.assignees.length - 2}</span>` : "")
              : `<span class="muted small">—</span>`;
            const lblTagsHtml = [
              ...d.labels.slice(0, 2).map(l => `<span class="pro-doc-lbl-pill" style="--lc:${core.esc(l.color || "#2563eb")}">${core.esc(l.name)}</span>`),
              ...d.tags.slice(0, 2).map(tg => `<span class="pro-doc-tag-pill">#${core.esc(tg)}</span>`)
            ].join("") || `<span class="muted small">—</span>`;
            const dtEv = d.eventIso ? core.fmtBR(d.eventIso) : "—";
            const dtUp = d.uploadIso && d.uploadIso !== d.eventIso ? core.fmtBR(d.uploadIso) : "";
            const szTxt = formatBytesShort(d.size);
            return `<tr data-doc-key="${core.esc(d.docKey)}">
              <td>
                <div class="pro-doc-name-cell">
                  <span class="pro-doc-ico">${fileCategoryIcon(d.fileCategory)}</span>
                  <div style="min-width:0">
                    <button type="button" class="pro-doc-name-btn" data-doc-preview="${core.esc(d.docKey)}" title="Visualizar ${core.esc(d.fileName)}">${core.esc(d.fileName)}</button>
                    <div class="muted small">${d.label ? `${core.esc(d.label)}${szTxt ? ` · ${szTxt}` : ""}` : (szTxt || d.fileCategory.toUpperCase())}</div>
                  </div>
                </div>
              </td>
              <td><span class="pro-doc-origin-badge is-${d.origin}">${core.esc(d.originLabel)}</span></td>
              <td>
                <button type="button" class="pro-doc-card-link" data-doc-open-card="${core.esc(d.cardId)}" title="Abrir cartão">${core.esc(d.cardName)}</button>
                <div class="muted small">${core.esc(d.columnTitle)}${d.client ? ` · ${core.esc(d.client)}` : ""}</div>
              </td>
              <td><div class="pro-doc-asg-wrap">${asgHtml}</div></td>
              <td>${d.city ? `<span class="pro-ctrl-loc-txt" title="${core.esc(d.location)}"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z'/><circle cx='12' cy='10' r='3'/></svg> ${core.esc(d.city)}</span>` : `<span class="muted small">—</span>`}</td>
              <td><div class="pro-doc-tags-wrap">${lblTagsHtml}</div></td>
              <td class="nowrap">
                <div class="pro-ctrl-date-stack">
                  <span>${core.esc(dtEv)}</span>
                  ${dtUp ? `<small><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4'/><polyline points='17 8 12 3 7 8'/><line x1='12' y1='3' x2='12' y2='15'/></svg> ${core.esc(dtUp)}</small>` : ""}
                </div>
              </td>
              <td class="nowrap" style="text-align:right">
                <div class="pro-doc-actions">
                  <button type="button" class="icon-btn" data-doc-preview="${core.esc(d.docKey)}" title="${d.origin === "minutes" ? "Abrir Editor da Ata" : "Visualizar"}">${d.origin === "minutes" ? "" : ""}</button>
                  ${d.origin !== "minutes" ? `<button type="button" class="icon-btn" data-doc-rename="${core.esc(d.docKey)}" title="Renomear documento"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'/></svg></button>` : ""}
                  ${d.origin === "minutes" ? `<button type="button" class="icon-btn" data-doc-min-dl="${core.esc(d.docKey)}" title="Baixar Ata (.docx)"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4'/><polyline points='7 10 12 15 17 10'/><line x1='12' y1='15' x2='12' y2='3'/></svg></button>` : (d.url ? `<a class="icon-btn" href="${core.esc(d.url)}" ${d.isLink ? 'target="_blank" rel="noopener"' : `download="${core.esc(d.fileName)}" target="_blank" rel="noopener"`} title="${d.isLink ? "Abrir link" : "Baixar"}">${d.isLink ? "" : ""}</a>` : "")}
                  <button type="button" class="icon-btn" data-doc-open-card="${core.esc(d.cardId)}" title="Abrir Cartão"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='3' y='3' width='18' height='18' rx='2'/><path d='M9 3v18'/><path d='M15 3v12'/></svg></button>
                  <button type="button" class="icon-btn" data-doc-del="${core.esc(d.docKey)}" title="Excluir documento"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='3 6 5 6 21 6'/><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/><path d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/></svg></button>
                </div>
              </td>
            </tr>`;
          }).join("")}
        </tbody>`;
    }

    // Render Grade de Cards (Mobile & Pré-visualização rápida)
    if (gridEl && showGrid) {
      gridEl.innerHTML = sorted.map(d => {
        const dtEv = d.eventIso ? core.fmtBR(d.eventIso) : "Sem data";
        const szTxt = formatBytesShort(d.size);
        const thumb = (d.fileCategory === "image" && d.url)
          ? `<div class="pro-doc-card-thumb" data-doc-preview="${core.esc(d.docKey)}"><img src="${core.esc(d.url)}" alt="${core.esc(d.fileName)}" loading="lazy"></div>`
          : `<div class="pro-doc-card-thumb is-ico" data-doc-preview="${core.esc(d.docKey)}"><span>${fileCategoryIcon(d.fileCategory)}</span><small>${core.esc(d.fileCategory.toUpperCase())}</small></div>`;
        const tagsHtml = [
          ...d.labels.slice(0, 2).map(l => `<span class="pro-doc-lbl-pill" style="--lc:${core.esc(l.color || "#2563eb")}">${core.esc(l.name)}</span>`),
          ...d.tags.slice(0, 2).map(tg => `<span class="pro-doc-tag-pill">#${core.esc(tg)}</span>`)
        ].join("");
        return `<article class="card pro-doc-grid-card">
          ${thumb}
          <div class="pro-doc-grid-body">
            <div class="pro-doc-grid-top">
              <span class="pro-doc-origin-badge is-${d.origin}">${core.esc(d.originLabel)}</span>
              <span class="muted small">${core.esc(szTxt || dtEv)}</span>
            </div>
            <button type="button" class="pro-doc-name-btn" data-doc-preview="${core.esc(d.docKey)}" title="${core.esc(d.fileName)}">${core.esc(d.fileName)}</button>
            <button type="button" class="pro-doc-card-link" data-doc-open-card="${core.esc(d.cardId)}"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='3' y='3' width='18' height='18' rx='2'/><path d='M9 3v18'/><path d='M15 3v12'/></svg> ${core.esc(d.cardName)}</button>
            <div class="pro-doc-grid-meta muted small">
              ${d.assignees.length ? `<span><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='8' r='4'/><path d='M4 20c0-3.8 3.6-6 8-6s8 2.2 8 6'/></svg> ${core.esc(d.assignees.join(", "))}</span>` : ""}
              ${d.city ? `<span><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z'/><circle cx='12' cy='10' r='3'/></svg> ${core.esc(d.city)}</span>` : ""}
              <span><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='3' y='4' width='18' height='18' rx='2'/><path d='M16 2v4'/><path d='M8 2v4'/><path d='M3 10h18'/></svg> ${core.esc(dtEv)}</span>
            </div>
            ${tagsHtml ? `<div class="pro-doc-tags-wrap">${tagsHtml}</div>` : ""}
            <div class="pro-doc-grid-foot">
              <button type="button" class="btn ghost small" data-doc-preview="${core.esc(d.docKey)}"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z'/><circle cx='12' cy='12' r='3'/></svg> Ver</button>
              ${d.origin !== "minutes" ? `<button type="button" class="icon-btn" data-doc-rename="${core.esc(d.docKey)}" title="Renomear documento"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'/></svg></button>` : ""}
              ${d.url ? `<a class="btn ghost small" href="${core.esc(d.url)}" ${d.isLink ? 'target="_blank" rel="noopener"' : `download="${core.esc(d.fileName)}" target="_blank" rel="noopener"`}>${d.isLink ? "Abrir" : "Baixar"}</a>` : ""}
              <button type="button" class="icon-btn" data-doc-open-card="${core.esc(d.cardId)}" title="Abrir Cartão"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='3' y='3' width='18' height='18' rx='2'/><path d='M9 3v18'/><path d='M15 3v12'/></svg></button>
              <button type="button" class="icon-btn" data-doc-del="${core.esc(d.docKey)}" title="Excluir"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='3 6 5 6 21 6'/><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/><path d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/></svg></button>
            </div>
          </div>
        </article>`;
      }).join("");
    }

    const activeHost = showGrid ? gridEl : tbl;
    if (activeHost) {
      activeHost.querySelectorAll("[data-doc-preview]").forEach(el => {
        el.onclick = () => {
          const doc = docByKey.get(el.dataset.docPreview);
          if (!doc) return;
          if (doc.origin === "native" && doc.richDocId && window.MyPlanDocEditor?.openDoc) {
            window.MyPlanDocEditor.openDoc(doc.richDocId, doc.tripId);
          } else if (doc.origin === "minutes" && doc.minuteId && window.MyPlanMinutes?.openMinuteEditor) {
            window.MyPlanMinutes.openMinuteEditor(doc.cardId, doc.minuteId);
          } else {
            openProDocPreviewModal(doc);
          }
        };
      });
      activeHost.querySelectorAll("[data-doc-min-dl]").forEach(el => {
        el.onclick = () => {
          const doc = docByKey.get(el.dataset.docMinDl);
          if (doc?.minuteObj && window.MyPlanMinutes?.exportMinute) {
            window.MyPlanMinutes.exportMinute(doc.card, doc.minuteObj, "simple", "docx");
          }
        };
      });
      activeHost.querySelectorAll("[data-doc-open-card]").forEach(el => {
        el.onclick = () => {
          if (el.dataset.docOpenCard) openProCardModal(el.dataset.docOpenCard);
        };
      });
      activeHost.querySelectorAll("[data-doc-rename]").forEach(el => {
        el.onclick = () => {
          const doc = docByKey.get(el.dataset.docRename);
          if (!doc) return;
          if (doc.origin === "native" && doc.richDocId && window.MyPlanDocEditor?.renameDoc) {
            const nextName = prompt("Novo título do documento:", doc.fileName);
            if (nextName && nextName.trim()) {
              window.MyPlanDocEditor.renameDoc(doc.richDocId, nextName.trim(), doc.tripId);
            }
            return;
          }
          openRenameAttachmentModal({
            fileName: doc.fileName,
            isLink: Boolean(doc.isLink),
            onConfirm: async nextName => {
              await renameAttachmentOnCard(doc.cardId, {
                id: doc.id,
                oldFileName: doc.fileName,
                isLink: Boolean(doc.isLink),
                newFileName: nextName
              });
            }
          });
        };
      });
      activeHost.querySelectorAll("[data-doc-del]").forEach(el => {
        el.onclick = () => {
          const doc = docByKey.get(el.dataset.docDel);
          if (!doc) return;
          if (doc.origin === "native" && doc.richDocId && window.MyPlanDocEditor?.deleteDoc) {
            window.MyPlanDocEditor.deleteDoc(doc.richDocId, doc.tripId);
            return;
          }
          openProDocDeleteModal(doc);
        };
      });
    }
  }

  /* ---------- 3. DASHBOARD EXECUTIVO ESTILO POWER BI (CROSS-FILTERING TOTAL) ---------- */
  const proDashCross = {
    cols: new Set(),
    types: new Set(),
    statuses: new Set(),     // "done" | "on_track" | "due_soon" | "overdue"
    assignees: new Set(),    // lowercase name or "__none__"
    priorities: new Set(),   // "Crítica" | "Alta" | "Média" | "Baixa"
    months: new Set(),       // "YYYY-MM"
    cities: new Set(),       // lowercase short city name
    travelOnly: false
  };
  let proDashLastBaseCards = null;

  function hasProDashCrossFilters() {
    return proDashCross.cols.size > 0
      || proDashCross.types.size > 0
      || proDashCross.statuses.size > 0
      || proDashCross.assignees.size > 0
      || proDashCross.priorities.size > 0
      || proDashCross.months.size > 0
      || proDashCross.cities.size > 0
      || proDashCross.travelOnly;
  }

  function clearProDashCross(rerender = true) {
    proDashCross.cols.clear();
    proDashCross.types.clear();
    proDashCross.statuses.clear();
    proDashCross.assignees.clear();
    proDashCross.priorities.clear();
    proDashCross.months.clear();
    proDashCross.cities.clear();
    proDashCross.travelOnly = false;
    if (rerender) renderProDashboard(proDashLastBaseCards || applyProUnifiedFilters(getProSortedActivities()));
  }

  function toggleProDashCross(dim, value) {
    if (dim === "travelOnly") {
      proDashCross.travelOnly = !proDashCross.travelOnly;
    } else if (proDashCross[dim] instanceof Set) {
      const key = String(value ?? "");
      if (proDashCross[dim].has(key)) proDashCross[dim].delete(key);
      else proDashCross[dim].add(key);
    }
    renderProDashboard(proDashLastBaseCards || applyProUnifiedFilters(getProSortedActivities()));
  }

  function getCardHealthStatus(c, cols, today) {
    if (isCardDone(c, cols)) return "done";
    const endIso = c.end || c.start || "";
    if (endIso && endIso < today) return "overdue";
    if (endIso) {
      const diff = (core.parseD(endIso) - core.parseD(today)) / 86400000;
      if (diff >= 0 && diff <= 7) return "due_soon";
    }
    return "on_track";
  }

  function cardHasTravel(c) {
    // Critério único de viagem (mesmo do painel Viagens, Controle e exportações)
    return isTravelCardUnified(c);
  }

  function filterCardsByDashCross(baseCards, cols, today, excludeDim = "") {
    if (!hasProDashCrossFilters()) return baseCards;
    return (baseCards || []).filter(c => {
      if (excludeDim !== "cols" && proDashCross.cols.size > 0) {
        if (!proDashCross.cols.has(String(c.columnId || ""))) return false;
      }
      if (excludeDim !== "types" && proDashCross.types.size > 0) {
        if (!proDashCross.types.has(String(c.type || ""))) return false;
      }
      if (excludeDim !== "statuses" && proDashCross.statuses.size > 0) {
        if (!proDashCross.statuses.has(getCardHealthStatus(c, cols, today))) return false;
      }
      if (excludeDim !== "assignees" && proDashCross.assignees.size > 0) {
        const list = getCardAssigneesList(c);
        if (!list.length) {
          if (!proDashCross.assignees.has("__none__")) return false;
        } else {
          if (!list.some(a => proDashCross.assignees.has(a.name.toLowerCase()))) return false;
        }
      }
      if (excludeDim !== "priorities" && proDashCross.priorities.size > 0) {
        if (!proDashCross.priorities.has(String(c.priority || "Média"))) return false;
      }
      if (excludeDim !== "months" && proDashCross.months.size > 0) {
        const iso = c.start || c.end || "";
        const ym = iso.length >= 7 ? iso.slice(0, 7) : "";
        if (!ym || !proDashCross.months.has(ym)) return false;
      }
      if (excludeDim !== "cities" && proDashCross.cities.size > 0) {
        const rawLoc = String(c.location || "").trim();
        const cityLow = rawLoc ? shortLocationCityName(rawLoc).toLowerCase() : "";
        if (!cityLow || !proDashCross.cities.has(cityLow)) return false;
      }
      if (excludeDim !== "travelOnly" && proDashCross.travelOnly) {
        if (!cardHasTravel(c)) return false;
      }
      return true;
    });
  }

  function getProDashCrossSummaryChips(cols) {
    const chips = [];
    const statusLabels = { done: "Concluídos", on_track: "Em dia", due_soon: "Vencem em 7d", overdue: "Atrasados" };
    proDashCross.cols.forEach(id => {
      const title = cols.find(c => c.id === id)?.title || id;
      chips.push({ dim: "cols", val: id, label: `Lista: ${title}` });
    });
    proDashCross.types.forEach(tp => {
      const info = getProTypeInfo(tp);
      chips.push({ dim: "types", val: tp, label: `Tipo: ${info.short || tp}` });
    });
    proDashCross.statuses.forEach(s => {
      chips.push({ dim: "statuses", val: s, label: `Status: ${statusLabels[s] || s}` });
    });
    proDashCross.assignees.forEach(a => {
      chips.push({ dim: "assignees", val: a, label: window.MyPlanI18n?.t("ui149x.assignee", { name: a === "__none__" ? (window.MyPlanI18n?.t("ui149x.noAssignee", null, "Sem responsável") || "Sem responsável") : a }, "") || `Responsável: ${a === "__none__" ? "Sem responsável" : a}` });
    });
    proDashCross.priorities.forEach(p => {
      chips.push({ dim: "priorities", val: p, label: `Prioridade: ${p}` });
    });
    proDashCross.months.forEach(ym => {
      const [yr, mo] = ym.split("-");
      const lbl = (yr && mo) ? `${core.MON[parseInt(mo, 10) - 1]}/${yr.slice(2)}` : ym;
      chips.push({ dim: "months", val: ym, label: `Mês: ${lbl}` });
    });
    proDashCross.cities.forEach(c => {
      chips.push({ dim: "cities", val: c, label: `Destino: ${c}` });
    });
    if (proDashCross.travelOnly) {
      chips.push({ dim: "travelOnly", val: "1", label: "Apenas com viagem" });
    }
    return chips;
  }

  /* v120: locais geocodificados para o mapa do relatório (mesma lógica do menu Mapa) */
  async function computeProMapGroupsForReport(cards) {
    const rawGroupMap = new Map();
    for (const c of (cards || []).filter(x => String(x.location || "").trim())) {
      let coords = null;
      try { coords = await resolveCardCoordinates(c); } catch {}
      if (!coords) continue;
      const gKey = `${coords.lat.toFixed(3)},${coords.lng.toFixed(3)}`;
      if (!rawGroupMap.has(gKey)) rawGroupMap.set(gKey, { lat: coords.lat, lng: coords.lng, label: c.location, cards: [] });
      rawGroupMap.get(gKey).cards.push(c);
    }
    return assignProMapCityColors(clusterMapGroupsByProximity([...rawGroupMap.values()]));
  }
  async function getProBizagiDiagramsForReport() {
    const list = [];
    (core.getSelectedTrips() || []).forEach(tr => {
      const d = (tr === core.getActiveTrip() ? core.getState() : tr?.data) || {};
      (Array.isArray(d.bizagi) ? d.bizagi : []).forEach(x => { if (x && Array.isArray(x.nodes) && x.nodes.length) list.push(x); });
    });
    if (!list.length) return { list, buildSvg: null };
    const m = await loadBizagiModule().catch(() => null);
    return { list, buildSvg: m?.buildSvg || window.MyPlanBizagi?.buildSvg || null };
  }

  function getProReportContext() {
    const allCards = getProSortedActivities();
    const cols = getMergedColumns();
    const today = core.fmtISO(new Date());
    const globalFiltered = applyProUnifiedFilters(allCards);
    const activeCards = hasProDashCrossFilters()
      ? filterCardsByDashCross(globalFiltered, cols, today)
      : globalFiltered;
    const totals = computeProTotals(activeCards);
    const travelReport = buildProTravelsAnalytics(activeCards);
    const globalSummary = getProActiveFilterSummary(getProUnifiedFilterCfg());
    const crossSummary = getProDashCrossSummaryChips(cols).map(ch => ch.label);
    const activeFilters = [...globalSummary, ...crossSummary];
    return {
      allCards,
      cards: activeCards,
      totals,
      travelReport,
      activeFilters,
      crossFiltersActive: hasProDashCrossFilters(),
      cols
    };
  }

  function renderProDashboard(allCardsOpt, tOpt) {
    const baseCards = allCardsOpt || applyProUnifiedFilters(getProSortedActivities());
    proDashLastBaseCards = baseCards;
    const st = core.getState();
    const revTarget = Number(st.params?.revenueTarget) || 0;
    const costBudget = Number(st.params?.costBudget) || 0;
    const today = core.fmtISO(new Date());
    const widgets = getProDashWidgetsCfg(st);
    const cols = getMergedColumns();

    const crossActive = hasProDashCrossFilters();
    const cards = crossActive ? filterCardsByDashCross(baseCards, cols, today) : baseCards;
    const t = (!crossActive && tOpt) ? tOpt : computeProTotals(cards);
    const travelRep = buildProTravelsAnalytics(cards);

    // Barra de Chips de Cross-Filtering (estilo Power BI)
    const crossBar = $("#proDashCrossBar");
    if (crossBar) {
      const chips = getProDashCrossSummaryChips(cols);
      if (!chips.length) {
        crossBar.hidden = true;
        crossBar.innerHTML = "";
      } else {
        crossBar.hidden = false;
        crossBar.innerHTML = `
          <div class="pbi-cross-left">
            <span class="pbi-cross-title"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polygon points='13 2 3 14 12 14 11 22 21 10 12 10 13 2'/></svg> Filtro interativo ativo:</span>
            ${chips.map(ch => `<button type="button" class="pbi-cross-chip" data-pbi-rm-dim="${core.esc(ch.dim)}" data-pbi-rm-val="${core.esc(ch.val)}" title="Remover seleção">
              <span>${core.esc(ch.label)}</span><i aria-hidden="true"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></i>
            </button>`).join("")}
          </div>
          <div class="pbi-cross-right">
            <span class="pbi-cross-count">Exibindo <b>${cards.length}</b> de ${baseCards.length} cartões</span>
            <button type="button" class="btn ghost small pbi-cross-clear" id="btnProDashCrossClear">✕ Limpar seleções</button>
          </div>`;
        crossBar.querySelectorAll("[data-pbi-rm-dim]").forEach(btn => {
          btn.onclick = () => toggleProDashCross(btn.dataset.pbiRmDim, btn.dataset.pbiRmVal);
        });
        const clrBtn = crossBar.querySelector("#btnProDashCrossClear");
        if (clrBtn) clrBtn.onclick = () => clearProDashCross(true);
      }
    }

    // Central de Inteligência Analítica BI (8 Abas · 62 Cards + Explorador Dinâmico — Lazy Rendered)
    if (window.MyPlanBI?.render && $("#proBiShell")) {
      const crossSignature = [
        [...proDashCross.cols].join(","),
        [...proDashCross.types].join(","),
        [...proDashCross.statuses].join(","),
        [...proDashCross.assignees].join(","),
        [...proDashCross.priorities].join(","),
        [...proDashCross.months].join(","),
        [...proDashCross.cities].join(","),
        proDashCross.travelOnly ? "1" : "0"
      ].join("|");
      window.MyPlanBI.render({
        cards,
        baseCards,
        cols,
        state: st,
        today,
        totals: t,
        travelRep,
        cross: proDashCross,
        crossSignature,
        toggleCross: toggleProDashCross,
        clearCross: clearProDashCross,
        openCardModal: openProCardModal,
        getTypeInfo: getProTypeInfo,
        getCardAssigneesList,
        isTravelCard: isTravelCardUnified,
        isBrazilianMilitary: window.MyPlanI18n ? window.MyPlanI18n.isBrazilianMilitaryEnabled() : true,
        isCardDone,
        cardDurationDays,
        shortLocationCityName,
        colorForAssignee,
        fmtBR: core.fmtBR,
        fmtShortBR: core.fmtShortBR,
        money: core.money,
        save: msg => core.save(msg)
      });
      return;
    }

    // KPIs Executivos Clicáveis no Topo
    const kpisEl = $("#proDashKpis");
    if (kpisEl) {
      const donePct = t.totalCards > 0 ? Math.round((t.doneCards / t.totalCards) * 100) : 0;
      const kpiItems = [];
      if (widgets.kpisExecution) {
        kpiItems.push(
          { lbl: "Total de Cartões", val: String(t.totalCards), sub: `${donePct}% concluído (${t.doneCards}/${t.totalCards}) · Méd. ${Math.round(t.avgProgress)}%`, col: "#2563eb", dim: "statuses", valKey: "done", active: proDashCross.statuses.has("done") },
          { lbl: "Viagens & Deslocamentos", val: `${travelRep.projectTotalTrips}`, sub: `${travelRep.projectTotalDays}d em deslocamento · Ø ${core.num(travelRep.projectAvgDays, 1)}d`, col: "#0ea5e9", dim: "travelOnly", valKey: "1", active: proDashCross.travelOnly },
          { lbl: "Destinos Únicos", val: String(travelRep.projectUniqueCitiesCount), sub: travelRep.projectTopCities[0] ? `Top 1: ${travelRep.projectTopCities[0].city} (${travelRep.projectTopCities[0].trips}×)` : "Sem destinos no recorte", col: "#8b5cf6", dim: "travelOnly", valKey: "1", active: proDashCross.travelOnly },
          { lbl: "Pendências & Prazos", val: `${t.overdueCount} atrasado(s)`, sub: `${t.dueSoonCount} vence(m) em 7 dias`, col: t.overdueCount > 0 ? "#ef4444" : "#f59e0b", dim: "statuses", valKey: t.overdueCount > 0 ? "overdue" : "due_soon", active: proDashCross.statuses.has(t.overdueCount > 0 ? "overdue" : "due_soon") }
        );
      }
      if (widgets.kpisFinance) {
        const netColor = (t.netPlanned - t.taxAmount) >= 0 ? "#10b981" : "#f87171";
        kpiItems.push(
          { lbl: "Recebimentos Previstos", val: core.money(t.totalIncome), sub: `Liquidado: ${core.money(t.receivedIncome)}${revTarget > 0 ? ` · Meta ${Math.round(t.totalIncome / revTarget * 100)}%` : ""}`, col: "#10b981", dim: "", valKey: "", active: false },
          { lbl: "Despesas & Custos", val: core.money(t.totalExpense), sub: `Pago: ${core.money(t.paidExpense)}${costBudget > 0 ? ` · Teto ${core.money(costBudget)}` : ""}`, col: "#ef4444", dim: "", valKey: "", active: false },
          { lbl: "Saldo Líquido Projetado", val: core.money(t.netPlanned - t.taxAmount), sub: `Realizado: ${core.money(t.netRealized)}${t.taxAmount > 0 ? ` · Imp. ${core.money(t.taxAmount)}` : ""}`, col: netColor, dim: "", valKey: "", active: false }
        );
      }
      kpisEl.hidden = kpiItems.length === 0;
      kpisEl.innerHTML = kpiItems.map(k => `
        <button type="button" class="kpi pbi-kpi${k.dim ? " is-clickable" : ""}${k.active ? " is-selected" : ""}" style="--c:${k.col}" ${k.dim ? `data-pbi-dim="${k.dim}" data-pbi-val="${core.esc(k.valKey)}"` : ""} title="${k.dim ? "Clique para filtrar o Dashboard" : ""}">
          <div class="lbl">${core.esc(k.lbl)}</div>
          <div class="val">${core.esc(k.val)}</div>
          <div class="sub">${core.esc(k.sub)}</div>
        </button>`).join("");
      kpisEl.querySelectorAll("[data-pbi-dim]").forEach(btn => {
        btn.onclick = () => toggleProDashCross(btn.dataset.pbiDim, btn.dataset.pbiVal);
      });
    }

    if ($("#proDashUpcomingCard")) $("#proDashUpcomingCard").hidden = !widgets.upcomingCard;
    if ($("#proDashFinanceCard")) $("#proDashFinanceCard").hidden = !widgets.financeCard;
    if ($("#proDashTopGrid")) $("#proDashTopGrid").hidden = !widgets.upcomingCard && !widgets.financeCard;
    if ($("#proDashChartStageCard")) $("#proDashChartStageCard").hidden = !widgets.chartStage;
    if ($("#proDashChartTypeCard")) $("#proDashChartTypeCard").hidden = !widgets.chartType;
    if ($("#proDashChartStatusCard")) $("#proDashChartStatusCard").hidden = !widgets.chartStatus;
    if ($("#proDashChartAssigneeCard")) $("#proDashChartAssigneeCard").hidden = !widgets.chartAssignee;
    if ($("#proDashChartPriorityCard")) $("#proDashChartPriorityCard").hidden = !widgets.chartPriority;
    if ($("#proDashChartMonthlyCard")) $("#proDashChartMonthlyCard").hidden = !widgets.chartMonthly;

    // Visão Cronológica de Marcos & Próximos Compromissos
    const upEl = $("#proUpcoming");
    if (upEl && widgets.upcomingCard) {
      const pending = cards.filter(a => !isCardDone(a, cols));
      const next = pending.filter(a => a.start && (a.end || a.start) >= today).slice(0, 10);
      const list = next.length ? next : cards.slice(0, 10);
      upEl.innerHTML = list.map(a => {
        const info = getProTypeInfo(a.type);
        const finTxt = widgets.kpisFinance ? formatProFinShort(a) : "";
        const overdue = Boolean(a.start && (a.end || a.start) < today && !isCardDone(a, cols));
        const tCol = info.isCustom && info.color ? ` style="--t-color:${core.esc(info.color)}"` : "";
        const locShort = a.location ? shortLocationCityName(a.location) : "";
        const badgeEl = a.start
          ? `<span class="date-badge"><b>${a.start.slice(8, 10)}</b>${core.MON[+a.start.slice(5, 7) - 1]}</span>`
          : `<span class="date-badge"><b>—</b>S/P</span>`;
        return `<li data-id="${core.esc(a.id)}"${tCol}>
          ${badgeEl}
          <div style="min-width:0;flex:1">
            <b>${info.icon} ${core.esc(a.name)}</b>
            <small>${core.esc(a.columnTitle || a.type)}${locShort ? ` · ${core.esc(locShort)}` : ""}${a.client ? ` · ${core.esc(a.client)}` : ""}${finTxt ? ` · ${core.esc(finTxt)}` : ""}${overdue ? " · Atrasado" : (!a.start ? " · Sem prazo" : "")}</small>
          </div>
          <span class="chip ${info.cls}"${tCol}>${a.progress || 0}%</span>
        </li>`;
      }).join("") || `<li class="muted" style="cursor:default">Nenhum evento encontrado neste recorte </li>`;
      upEl.querySelectorAll("li[data-id]").forEach(li => { li.onclick = () => openProCardModal(li.dataset.id); });
    }

    const dfEl = $("#proDashFinance");
    if (dfEl && widgets.financeCard) {
      const margin = t.totalIncome > 0 ? ((t.netPlanned - t.taxAmount) / t.totalIncome * 100) : 0;
      if ($("#proDashMarginBadge")) $("#proDashMarginBadge").textContent = t.totalIncome > 0 ? `Margem líquida ${core.num(margin, 1)}%` : "";
      const rows = [
        ["Recebimentos Liquidados", t.receivedIncome, Math.max(t.totalIncome, revTarget, 1), "#10b981"],
        ["Recebimentos a Receber", t.pendingIncome, Math.max(t.totalIncome, revTarget, 1), "#38bdf8"],
        ["Despesas & Viagens", t.totalExpense, Math.max(t.totalIncome, costBudget, t.totalExpense, 1), "#ef4444"],
        ["Impostos Estimados", t.taxAmount, Math.max(t.totalIncome, 1), "#f59e0b"]
      ];
      dfEl.innerHTML = rows.map(([lbl, val, den, col]) => `
        <div class="bar-row" style="cursor:default">
          <div class="bar-top"><span>${lbl}</span><b>${core.money(val)}</b></div>
          <div class="bar-track"><div style="width:${Math.min(100, (val / Math.max(1, den)) * 100)}%;background:${col}"></div></div>
        </div>`).join("");
    }

    // 1. Gráfico Interativo: Distribuição por Lista / Status
    const stageEl = $("#proStageBars");
    if (stageEl && widgets.chartStage) {
      const stageCards = filterCardsByDashCross(baseCards, cols, today, "cols");
      const stageTotals = computeProTotals(stageCards);
      const colList = Object.values(stageTotals.byColumn);
      const maxC = Math.max(1, ...colList.map(c => c.count));
      const hasSel = proDashCross.cols.size > 0;
      stageEl.innerHTML = colList.map(c => {
        const isSel = proDashCross.cols.has(String(c.id));
        const cls = isSel ? " is-selected" : (hasSel ? " is-dimmed" : "");
        return `<button type="button" class="bar-row pbi-bar-btn${cls}" data-pbi-dim="cols" data-pbi-val="${core.esc(c.id)}" title="Clique para filtrar por lista: ${core.esc(c.title)}">
          <div class="bar-top"><span>${core.esc(c.title)}</span><b>${c.count} cartão(ões)${widgets.kpisFinance && c.amount > 0 ? ` · ${core.money(c.amount)}` : ""}</b></div>
          <div class="bar-track"><div style="width:${(c.count / maxC) * 100}%;background:${core.esc(c.color || "#2563eb")}"></div></div>
        </button>`;
      }).join("") || `<p class="muted small">Sem colunas configuradas.</p>`;
      stageEl.querySelectorAll("[data-pbi-dim]").forEach(el => {
        el.onclick = () => toggleProDashCross(el.dataset.pbiDim, el.dataset.pbiVal);
      });
    }

    // 2. Gráfico Interativo: Distribuição por Tipo de Cartão
    const typeEl = $("#proTypeBars");
    if (typeEl && widgets.chartType) {
      const typeCards = filterCardsByDashCross(baseCards, cols, today, "types");
      const typeTotals = computeProTotals(typeCards);
      const items = Object.values(typeTotals.byType).sort((a, b) => b.count - a.count);
      const maxT = Math.max(1, ...items.map(x => x.count));
      const hasSel = proDashCross.types.size > 0;
      typeEl.innerHTML = items.map(it => {
        const info = getProTypeInfo(it.type);
        const isSel = proDashCross.types.has(String(it.type));
        const cls = isSel ? " is-selected" : (hasSel ? " is-dimmed" : "");
        const finStr = widgets.kpisFinance ? [it.income > 0 ? `+${core.money(it.income)}` : "", it.expense > 0 ? `-${core.money(it.expense)}` : ""].filter(Boolean).join(" / ") : "";
        return `<button type="button" class="bar-row pbi-bar-btn${cls}" data-pbi-dim="types" data-pbi-val="${core.esc(it.type)}" title="Clique para filtrar por tipo: ${core.esc(it.type)}">
          <div class="bar-top"><span>${info.icon} ${core.esc(it.type)}</span><b>${it.count} ${finStr ? `· ${finStr}` : ""}</b></div>
          <div class="bar-track"><div style="width:${(it.count / maxT) * 100}%;background:${core.esc(info.color || "#2563eb")}"></div></div>
        </button>`;
      }).join("") || `<p class="muted small">Sem cartões cadastrados.</p>`;
      typeEl.querySelectorAll("[data-pbi-dim]").forEach(el => {
        el.onclick = () => toggleProDashCross(el.dataset.pbiDim, el.dataset.pbiVal);
      });
    }

    // 3. Gráfico Rosca SVG Interativo: Status & Saúde dos Prazos
    const statusEl = $("#proStatusDonutChart");
    if (statusEl && widgets.chartStatus) {
      const stCards = filterCardsByDashCross(baseCards, cols, today, "statuses");
      const counts = { done: 0, on_track: 0, due_soon: 0, overdue: 0 };
      stCards.forEach(c => { counts[getCardHealthStatus(c, cols, today)]++; });
      const total = stCards.length;
      const segMeta = [
        { key: "done", label: "Concluídos", color: "#10b981", val: counts.done },
        { key: "on_track", label: "Em dia", color: "#38bdf8", val: counts.on_track },
        { key: "due_soon", label: "Vencem em 7d", color: "#f59e0b", val: counts.due_soon },
        { key: "overdue", label: "Atrasados", color: "#ef4444", val: counts.overdue }
      ];
      const hasSel = proDashCross.statuses.size > 0;
      const R = 52;
      const C = 2 * Math.PI * R;
      let acc = 0;
      const svgSegs = total > 0 ? segMeta.filter(s => s.val > 0).map(s => {
        const frac = s.val / total;
        const len = Math.max(2, frac * C);
        const dashOffset = -acc;
        acc += frac * C;
        const isSel = proDashCross.statuses.has(s.key);
        const opacity = hasSel ? (isSel ? "1" : "0.28") : "1";
        return `<circle class="pbi-donut-seg${isSel ? " is-selected" : ""}" cx="74" cy="74" r="${R}" fill="none" stroke="${s.color}" stroke-width="${isSel ? 22 : 18}" stroke-dasharray="${len.toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${dashOffset.toFixed(2)}" transform="rotate(-90 74 74)" style="opacity:${opacity};cursor:pointer" data-pbi-dim="statuses" data-pbi-val="${s.key}">
          <title>${s.label}: ${s.val} (${Math.round(frac * 100)}%) — clique para filtrar</title>
        </circle>`;
      }).join("") : "";
      const donePct = total ? Math.round((counts.done / total) * 100) : 0;
      statusEl.innerHTML = `<div class="pro-donut-wrap">
        <div class="pbi-donut-svg-box">
          <svg viewBox="0 0 148 148" width="144" height="144" role="img" aria-label="Status e Saúde dos Prazos">
            <circle cx="74" cy="74" r="${R}" fill="none" stroke="var(--border)" stroke-width="18"></circle>
            ${svgSegs}
          </svg>
          <div class="pbi-donut-center">
            <b>${donePct}%</b>
            <small>${counts.done}/${total} concl.</small>
          </div>
        </div>
        <div class="pro-donut-legend">
          ${segMeta.map(s => {
            const isSel = proDashCross.statuses.has(s.key);
            const cls = isSel ? " is-selected" : (hasSel ? " is-dimmed" : "");
            return `<button type="button" class="pro-donut-leg-row pbi-leg-btn${cls}" data-pbi-dim="statuses" data-pbi-val="${s.key}" title="Clique para filtrar por ${s.label}">
              <span class="pro-donut-leg-left"><i class="pro-donut-dot" style="background:${s.color}"></i>${s.label}</span>
              <b>${s.val}</b>
            </button>`;
          }).join("")}
        </div>
      </div>`;
      statusEl.querySelectorAll("[data-pbi-dim]").forEach(el => {
        el.onclick = () => toggleProDashCross(el.dataset.pbiDim, el.dataset.pbiVal);
      });
    }

    // 4. Gráfico Interativo: Carga por Responsável & Viagens
    const asgChartEl = $("#proAssigneeBars");
    if (asgChartEl && widgets.chartAssignee) {
      const asgCards = filterCardsByDashCross(baseCards, cols, today, "assignees");
      const byAsg = new Map();
      asgCards.forEach(c => {
        const list = getCardAssigneesList(c);
        const done = isCardDone(c, cols);
        if (!list.length) {
          const k = "__none__";
          if (!byAsg.has(k)) byAsg.set(k, { key: k, name: "Sem responsável", count: 0, done: 0, travels: 0, hex: "#64748b" });
          const b = byAsg.get(k);
          b.count++;
          if (done) b.done++;
          return;
        }
        list.forEach(entry => {
          const k = entry.name.toLowerCase();
          if (!byAsg.has(k)) {
            byAsg.set(k, { key: k, name: entry.name, count: 0, done: 0, travels: 0, hex: colorForAssignee(entry.name).hex });
          }
          const b = byAsg.get(k);
          b.count++;
          if (done) b.done++;
          if (entry.travels) b.travels++;
        });
      });
      const personConflictMap = new Map();
      (travelRep.people || []).forEach(p => {
        if (p.conflicts?.length) personConflictMap.set(p.key, p.conflicts);
      });
      const items = [...byAsg.values()].sort((a, b) => b.count - a.count);
      const maxA = Math.max(1, ...items.map(x => x.count));
      const hasSel = proDashCross.assignees.size > 0;
      asgChartEl.innerHTML = items.map(it => {
        const isSel = proDashCross.assignees.has(it.key);
        const cls = isSel ? " is-selected" : (hasSel ? " is-dimmed" : "");
        const confs = personConflictMap.get(it.key) || [];
        const confTip = confs.map(cf => `${cf.a.card.name} (${cf.a.city}) × ${cf.b.card.name} (${cf.b.city})`).join("; ");
        const confBadge = confs.length
          ? `<span class="tc-dash-conflict-badge" data-tc-open-card="${core.esc(confs[0].a.card.id)}" title="Conflito de localidade: ${core.esc(confTip)}"><svg class='mp-ico' viewBox='0 0 24 24' width='12' height='12' fill='none' stroke='currentColor' stroke-width='1.9' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z'/><line x1='12' y1='9' x2='12' y2='13'/><line x1='12' y1='17' x2='12.01' y2='17'/></svg> ${confs.length}</span>`
          : "";
        return `<button type="button" class="bar-row pbi-bar-btn${cls}" data-pbi-dim="assignees" data-pbi-val="${core.esc(it.key)}" title="Clique para filtrar por ${core.esc(it.name)}">
          <div class="bar-top">
            <span><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='8' r='4'/><path d='M4 20c0-3.8 3.6-6 8-6s8 2.2 8 6'/></svg> ${core.esc(it.name)} ${confBadge}</span>
            <b>${it.count} cartão(ões) · ${it.done} concl.${it.travels ? ` · ${it.travels} viagem(ns)` : ""}</b>
          </div>
          <div class="bar-track"><div style="width:${(it.count / maxA) * 100}%;background:${core.esc(it.hex)}"></div></div>
        </button>`;
      }).join("") || `<p class="muted small">Sem cartões atribuídos.</p>`;
      asgChartEl.querySelectorAll("[data-tc-open-card]").forEach(b => {
        b.onclick = ev => { ev.stopPropagation(); openProCardModal(b.dataset.tcOpenCard); };
      });
      asgChartEl.querySelectorAll("[data-pbi-dim]").forEach(el => {
        el.onclick = () => toggleProDashCross(el.dataset.pbiDim, el.dataset.pbiVal);
      });
    }

    // 5. Gráfico Interativo: Distribuição por Prioridade
    const prioEl = $("#proPriorityChart");
    if (prioEl && widgets.chartPriority) {
      const prioCards = filterCardsByDashCross(baseCards, cols, today, "priorities");
      const prioMeta = [
        ["Crítica", "#ef4444"],
        ["Alta", "#f59e0b"],
        ["Média", "#38bdf8"],
        ["Baixa", "#94a3b8"]
      ];
      const counts = { "Crítica": 0, Alta: 0, "Média": 0, Baixa: 0 };
      prioCards.forEach(c => { counts[c.priority || "Média"] = (counts[c.priority || "Média"] || 0) + 1; });
      const maxP = Math.max(1, ...Object.values(counts));
      const hasSel = proDashCross.priorities.size > 0;
      prioEl.innerHTML = `<div class="pro-vbars-chart">${prioMeta.map(([lbl, col]) => {
        const cnt = counts[lbl] || 0;
        const hPct = cnt > 0 ? Math.max(8, Math.round((cnt / maxP) * 100)) : 0;
        const isSel = proDashCross.priorities.has(lbl);
        const cls = isSel ? " is-selected" : (hasSel ? " is-dimmed" : "");
        return `<button type="button" class="pro-vbar-col pbi-vbar-btn${cls}" data-pbi-dim="priorities" data-pbi-val="${lbl}" title="Clique para filtrar prioridade: ${lbl} (${cnt})">
          <span class="pro-vbar-val">${cnt}</span>
          <div class="pro-vbar-track"><div class="pro-vbar-fill" style="height:${hPct}%;background:${col}"></div></div>
          <span class="pro-vbar-lbl">${lbl}</span>
        </button>`;
      }).join("")}</div>`;
      prioEl.querySelectorAll("[data-pbi-dim]").forEach(el => {
        el.onclick = () => toggleProDashCross(el.dataset.pbiDim, el.dataset.pbiVal);
      });
    }

    // 6. Gráfico Interativo: Volume de Atividades por Mês
    const monthEl = $("#proMonthlyChart");
    if (monthEl && widgets.chartMonthly) {
      const mCards = filterCardsByDashCross(baseCards, cols, today, "months");
      const byMonth = new Map();
      mCards.forEach(c => {
        const iso = c.start || c.end;
        if (!iso || iso.length < 7) return;
        const ym = iso.slice(0, 7);
        if (!byMonth.has(ym)) byMonth.set(ym, { ym, total: 0, done: 0 });
        const b = byMonth.get(ym);
        b.total++;
        if (isCardDone(c, cols)) b.done++;
      });
      const mList = [...byMonth.values()].sort((a, b) => a.ym.localeCompare(b.ym)).slice(-10);
      const hasSel = proDashCross.months.size > 0;
      if (!mList.length) {
        monthEl.innerHTML = `<p class="muted small">Adicione datas aos cartões para ver o volume mensal.</p>`;
      } else {
        const maxM = Math.max(1, ...mList.map(m => m.total));
        monthEl.innerHTML = `<div class="pro-vbars-chart">${mList.map(m => {
          const [yr, mo] = m.ym.split("-");
          const lbl = `${core.MON[parseInt(mo, 10) - 1]}/${yr.slice(2)}`;
          const hPct = Math.max(10, Math.round((m.total / maxM) * 100));
          const isSel = proDashCross.months.has(m.ym);
          const cls = isSel ? " is-selected" : (hasSel ? " is-dimmed" : "");
          return `<button type="button" class="pro-vbar-col pbi-vbar-btn${cls}" data-pbi-dim="months" data-pbi-val="${m.ym}" title="${lbl}: ${m.total} cartão(ões) (${m.done} concluídos) — clique para filtrar">
            <span class="pro-vbar-val">${m.total}</span>
            <div class="pro-vbar-track"><div class="pro-vbar-fill" style="height:${hPct}%;background:linear-gradient(180deg,#38bdf8,#2563eb)"></div></div>
            <span class="pro-vbar-lbl">${lbl}</span>
          </button>`;
        }).join("")}</div>`;
        monthEl.querySelectorAll("[data-pbi-dim]").forEach(el => {
          el.onclick = () => toggleProDashCross(el.dataset.pbiDim, el.dataset.pbiVal);
        });
      }
    }

    // 7. Gráfico Interativo: Top Destinos — Geral do Projeto
    const topDestGeralEl = $("#proDashTopDestGeral");
    if (topDestGeralEl) {
      const cityCards = filterCardsByDashCross(baseCards, cols, today, "cities");
      const cityRep = buildProTravelsAnalytics(cityCards);
      const cities = (cityRep.projectTopCities || []).filter(c => c.city !== "Sem local definido").slice(0, 8);
      const hasSel = proDashCross.cities.size > 0;
      if (!cities.length) {
        topDestGeralEl.innerHTML = `<p class="muted small">Nenhum destino com deslocamento no recorte atual.</p>`;
      } else {
        const maxT = Math.max(1, ...cities.map(c => c.trips));
        const palette = ["#2563eb", "#0ea5e9", "#10b981", "#8b5cf6", "#f59e0b", "#ec4899", "#14b8a6", "#6366f1"];
        topDestGeralEl.innerHTML = cities.map((c, idx) => {
          const cityKey = c.city.toLowerCase();
          const isSel = proDashCross.cities.has(cityKey);
          const cls = isSel ? " is-selected" : (hasSel ? " is-dimmed" : "");
          return `<button type="button" class="bar-row pbi-bar-btn${cls}" data-pbi-dim="cities" data-pbi-val="${core.esc(cityKey)}" title="Clique para filtrar por destino: ${core.esc(c.city)}">
            <div class="bar-top"><span><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z'/><circle cx='12' cy='10' r='3'/></svg> ${core.esc(c.city)}</span><b>${c.trips}× · ${c.days}d (${c.pctDays}%)</b></div>
            <div class="bar-track"><div style="width:${Math.max(8, Math.round((c.trips / maxT) * 100))}%;background:${palette[idx % palette.length]}"></div></div>
          </button>`;
        }).join("");
        topDestGeralEl.querySelectorAll("[data-pbi-dim]").forEach(el => {
          el.onclick = () => toggleProDashCross(el.dataset.pbiDim, el.dataset.pbiVal);
        });
      }
    }

    // 8. Gráfico Interativo: Top Destinos por Responsável
    const topDestPersonEl = $("#proDashTopDestByPerson");
    if (topDestPersonEl) {
      const cityCards = filterCardsByDashCross(baseCards, cols, today, "cities");
      const cityRep = buildProTravelsAnalytics(cityCards);
      const destList = (cityRep.destStacked || []).slice(0, 7);
      const hasCitySel = proDashCross.cities.size > 0;
      if (!destList.length) {
        topDestPersonEl.innerHTML = `<p class="muted small">Nenhum destino por responsável no recorte atual.</p>`;
      } else {
        const maxD = Math.max(1, ...destList.map(d => d.trips));
        topDestPersonEl.innerHTML = destList.map(d => {
          const cityKey = d.city.toLowerCase();
          const isSel = proDashCross.cities.has(cityKey);
          const cls = isSel ? " is-selected" : (hasCitySel ? " is-dimmed" : "");
          const widthPct = Math.max(10, Math.round((d.trips / maxD) * 100));
          const pSegs = [...d.byPerson.values()].sort((a, b) => b.trips - a.trips);
          const segHtml = pSegs.map(ps => `<span class="pro-travels-seg" style="width:${((ps.trips / d.trips) * 100).toFixed(2)}%;background:${core.esc(ps.color)}" title="${core.esc(ps.name)}: ${ps.trips}× · ${ps.days}d"></span>`).join("");
          return `<div class="pbi-stacked-row${cls}">
            <button type="button" class="pbi-stacked-main" data-pbi-dim="cities" data-pbi-val="${core.esc(cityKey)}" title="Filtrar destino ${core.esc(d.city)}">
              <div class="bar-top"><span><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z'/><circle cx='12' cy='10' r='3'/></svg> ${core.esc(d.city)}</span><b>${d.trips}× (${d.days}d)</b></div>
              <div class="pro-map-hbar-track"><div class="pro-travels-stacked-fill" style="width:${widthPct}%">${segHtml}</div></div>
            </button>
            <div class="pro-travels-mini-who">${pSegs.slice(0, 4).map(ps => {
              const pSel = proDashCross.assignees.has(ps.key);
              return `<button type="button" class="pro-travels-who-chip pbi-who-btn${pSel ? " is-selected" : ""}" data-pbi-dim="assignees" data-pbi-val="${core.esc(ps.key)}" title="Filtrar por ${core.esc(ps.name)}"><i style="background:${core.esc(ps.color)}"></i>${core.esc(ps.name)} ${ps.trips}×</button>`;
            }).join("")}</div>
          </div>`;
        }).join("");
        topDestPersonEl.querySelectorAll("[data-pbi-dim]").forEach(el => {
          el.onclick = () => toggleProDashCross(el.dataset.pbiDim, el.dataset.pbiVal);
        });
      }
    }
  }

  /* ---------- 4. FINANCEIRO EXECUTIVO (FLUXO DE CAIXA) ---------- */
  function renderProFinance(allCardsOpt, tOpt) {
    const allCards = allCardsOpt || getProSortedActivities();
    const t = tOpt || computeProTotals(allCards);
    const finCards = allCards.filter(a => a.finDirection === "income" || a.finDirection === "expense" || Number(a.amount) > 0);

    const kpisEl = $("#proFinKpis");
    if (kpisEl) {
      kpisEl.innerHTML = [
        ["Recebimentos Totais", core.money(t.totalIncome), `A receber: ${core.money(t.pendingIncome)}`, "#10b981"],
        ["Já Recebido (Caixa)", core.money(t.receivedIncome), `${t.totalIncome > 0 ? Math.round(t.receivedIncome / t.totalIncome * 100) : 0}% liquidado`, "#34d399"],
        ["Despesas Totais", core.money(t.totalExpense), `A pagar: ${core.money(t.pendingExpense)}`, "#ef4444"],
        ["Já Pago", core.money(t.paidExpense), `${t.totalExpense > 0 ? Math.round(t.paidExpense / t.totalExpense * 100) : 0}% liquidado`, "#fb7185"],
        ["Saldo Líquido", core.money(t.netPlanned - t.taxAmount), `Realizado hoje: ${core.money(t.netRealized)}`, t.netPlanned >= 0 ? "#38bdf8" : "#f87171"]
      ].map(([l, v, s, c]) => `<div class="kpi" style="--c:${c}"><div class="lbl">${l}</div><div class="val">${v}</div><div class="sub">${s}</div></div>`).join("");
    }

    const filtered = finCards.filter(a => {
      if (proFinFilter === "income") return a.finDirection === "income";
      if (proFinFilter === "expense") return a.finDirection === "expense";
      if (proFinFilter === "pending") return a.finStatus !== "Liquidado";
      if (proFinFilter === "settled") return a.finStatus === "Liquidado";
      return true;
    }).sort((a, b) => String(a.finDueDate || a.start).localeCompare(String(b.finDueDate || b.start)));

    // Gráfico diário entradas x saídas
    const chartEl = $("#proFinChart");
    if (chartEl) {
      const byDay = new Map();
      filtered.forEach(a => {
        const dt = a.finDueDate || a.end || a.start;
        if (!dt) return;
        if (!byDay.has(dt)) byDay.set(dt, { date: dt, inc: 0, exp: 0 });
        const b = byDay.get(dt);
        const val = Number(a.actualAmount) > 0 ? Number(a.actualAmount) : (Number(a.amount) || 0);
        if (a.finDirection === "income") b.inc += val;
        else if (a.finDirection === "expense") b.exp += val;
      });
      const daysList = [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
      if (!daysList.length) {
        chartEl.innerHTML = `<div class="muted small" style="padding:28px;text-align:center;width:100%">Sem movimentações financeiras para este filtro. Use "+ Recebimento" ou "+ Despesa".</div>`;
      } else {
        const maxV = Math.max(100, ...daysList.map(d => Math.max(d.inc, d.exp)));
        chartEl.innerHTML = daysList.map(d => {
          const incH = d.inc > 0 ? Math.max(6, Math.round((d.inc / maxV) * 145)) : 0;
          const expH = d.exp > 0 ? Math.max(6, Math.round((d.exp / maxV) * 145)) : 0;
          const net = d.inc - d.exp;
          return `<div class="fin-bar-col" title="${core.fmtBR(d.date)}: +${core.money(d.inc)} / -${core.money(d.exp)}">
            <div class="fin-bar-val">${net >= 0 ? "+" : ""}${core.money(net).replace("R$\u00a0", "")}</div>
            <div class="fin-bar-pair">
              <div class="fin-stack-bar" style="height:${incH}px;background:#10b981;width:12px" title="Recebimento: ${core.money(d.inc)}"></div>
              <div class="fin-real-bar" style="height:${expH}px;background:#ef4444;width:12px" title="Despesa: ${core.money(d.exp)}"></div>
            </div>
            <div class="fin-bar-date">${core.fmtShortBR(d.date)}</div>
            <div class="fin-bar-wd">${core.WD[core.parseD(d.date).getDay()]}</div>
          </div>`;
        }).join("");
      }
    }

    if ($("#proFinTimelineSpan")) $("#proFinTimelineSpan").textContent = `${filtered.length} lançamento(s)`;
    const tlEl = $("#proFinTimeline");
    if (tlEl) {
      tlEl.innerHTML = filtered.map(a => {
        const dt = a.finDueDate || a.end || a.start;
        const isInc = a.finDirection === "income";
        const isDone = a.finStatus === "Liquidado";
        const planned = Number(a.amount) || 0;
        const real = Number(a.actualAmount) > 0 ? Number(a.actualAmount) : planned;
        const info = getProTypeInfo(a.type);
        return `<div class="fin-day-card ${isDone ? "logged-ok" : ""}">
          <div class="fin-day-top">
            <div class="fin-day-title">
              <label style="display:inline-flex;align-items:center;gap:8px;cursor:pointer">
                <input type="checkbox" data-pfin-toggle="${core.esc(a.id)}" ${isDone ? "checked" : ""} style="width:17px;height:17px;accent-color:var(--ok)">
                <strong>${info.icon} ${core.esc(a.name)}</strong>
              </label>
              <span class="fin-status-pill ${isDone ? "ok" : ""}">${isDone ? "Liquidado" : "Previsto"}</span>
              ${a.client ? `<span class="pill">${core.esc(a.client)}</span>` : ""}
              ${getCardTripBadgeHTML(a)}
            </div>
            <div class="fin-day-actions">
              <span style="font-weight:800;font-size:1rem;color:${isInc ? "#34d399" : "#f87171"}">${isInc ? "+" : "−"}${core.money(real)}</span>
              <button type="button" class="btn ghost small" data-pfin-edit="${core.esc(a.id)}"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'/></svg> Cartão</button>
            </div>
          </div>
          <div class="muted small"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='3' y='4' width='18' height='18' rx='2'/><path d='M16 2v4'/><path d='M8 2v4'/><path d='M3 10h18'/></svg> Vencimento: ${dt ? core.fmtBR(dt) : "Sem prazo"}${planned !== real ? ` · Previsto: ${core.money(planned)}` : ""}${a.notes ? ` · ${core.esc(a.notes)}` : ""}</div>
        </div>`;
      }).join("") || `<p class="muted">Nenhum recebimento ou despesa cadastrado neste filtro.</p>`;

      tlEl.querySelectorAll("[data-pfin-toggle]").forEach(cb => {
        cb.onchange = () => {
          const ctx = findProCardContext(cb.dataset.pfinToggle);
          if (!ctx) return;
          if (ctx.trip?.role === "viewer") {
            cb.checked = !cb.checked;
            return core.toast("Projeto compartilhado somente para visualização.");
          }
          ctx.activity.finStatus = cb.checked ? "Liquidado" : "Previsto";
          if (cb.checked && !ctx.activity.actualAmount && ctx.activity.amount > 0) {
            ctx.activity.actualAmount = ctx.activity.amount;
          }
          core.saveTripRecord(ctx.trip, cb.checked ? "Lançamento marcado como Liquidado!" : "Lançamento marcado como Previsto");
        };
      });
      tlEl.querySelectorAll("[data-pfin-edit]").forEach(b => {
        b.onclick = () => openProCardModal(b.dataset.pfinEdit);
      });
    }
  }

  /* ---------- 5. TABELA EXECUTIVA ---------- */
  function getProTableFilterCfg() {
    return {
      colSet: proTableColSet,
      typeSet: proTableTypeSet,
      labelSet: proTableLabelSet,
      tagSet: proTableTagSet,
      q: ($("#proSearch")?.value || "").trim().toLowerCase(),
      prio: $("#proFilterPrio")?.value || "",
      assignee: $("#proFilterAssignee")?.value || "",
      travel: $("#proFilterTravel")?.value || "",
      client: ($("#proFilterClient")?.value || "").trim().toLowerCase(),
      location: ($("#proFilterLocation")?.value || "").trim().toLowerCase(),
      done: $("#proFilterDone")?.value || "",
      finDir: $("#proFilterFinDir")?.value || "",
      finStatus: $("#proFilterFinStatus")?.value || "",
      dateFrom: $("#proFilterDateFrom")?.value || "",
      dateTo: $("#proFilterDateTo")?.value || "",
      tripsOnly: Boolean($("#proFilterTripsOnly")?.checked)
    };
  }

  function syncProTableFilterUI() {
    const totalTypes = Object.keys(getAllProTypes()).length;
    const cfg = getProTableFilterCfg();
    const activeCount = (cfg.q ? 1 : 0)
      + (proTableColSet.size > 0 ? 1 : 0)
      + (proTableTypeSet.size < totalTypes ? 1 : 0)
      + (proTableLabelSet.size > 0 ? 1 : 0)
      + (proTableTagSet.size > 0 ? 1 : 0)
      + (cfg.prio ? 1 : 0)
      + (cfg.assignee ? 1 : 0)
      + (cfg.travel ? 1 : 0)
      + (cfg.client ? 1 : 0)
      + (cfg.location ? 1 : 0)
      + (cfg.done ? 1 : 0)
      + (cfg.finDir ? 1 : 0)
      + (cfg.finStatus ? 1 : 0)
      + ((cfg.dateFrom || cfg.dateTo) ? 1 : 0)
      + (cfg.tripsOnly ? 1 : 0);
    const fBtn = $("#btnProTableFilterPop");
    const fCnt = $("#proTableFilterCount");
    const clearBtn = $("#btnProTableClearFilters");
    if (fBtn) fBtn.classList.toggle("has-active", activeCount > 0);
    if (fCnt) {
      fCnt.textContent = activeCount ? String(activeCount) : "";
      fCnt.hidden = !activeCount;
    }
    if (clearBtn) clearBtn.hidden = activeCount === 0;
  }

  function resetProTableFilters() {
    proTableColSet.clear();
    proTableTypeSet = new Set(Object.keys(getAllProTypes()));
    proTableLabelSet.clear();
    proTableTagSet.clear();
    [
      "#proSearch", "#proFilterPrio", "#proFilterAssignee", "#proFilterTravel", "#proFilterClient",
      "#proFilterLocation", "#proFilterDone", "#proFilterFinDir",
      "#proFilterFinStatus", "#proFilterDateFrom", "#proFilterDateTo"
    ].forEach(sel => { if ($(sel)) $(sel).value = ""; });
    if ($("#proFilterTripsOnly")) $("#proFilterTripsOnly").checked = false;
    if (proTableColMsel) proTableColMsel.setSelected([]);
    if (proTableTypeMsel) proTableTypeMsel.setSelected([...proTableTypeSet]);
    if (proTableLabelMsel) proTableLabelMsel.setSelected([]);
    if (proTableTagMsel) proTableTagMsel.setSelected([]);
    renderProTable();
  }

  function getFilteredProTableRows(allCardsOpt) {
    const cols = getMergedColumns();
    const cfg = getProTableFilterCfg();
    const cards = allCardsOpt || getProSortedActivities();
    return projectCardsForTravelDates(
      cards.filter(a => matchProCardFilters(a, cfg, cols)),
      cfg.tripsOnly,
      cfg.assignee
    );
  }

  function renderProTable(allCardsOpt) {
    const tb = $("#proMainTable");
    const mc = $("#proMobileTableCards");
    if (!tb || !mc) return;
    syncProTableFilterUI();
    const cols = getMergedColumns();
    const rows = getFilteredProTableRows(allCardsOpt);
    const typeOpts = Object.keys(getAllProTypes());

    let h = `<thead><tr>
      <th>#</th><th>Lista</th><th>Tipo</th><th>Cartão / Título</th><th>Cliente</th>
      <th>Início</th><th>Fim</th><th>Prog.%</th><th>Prioridade</th><th>Movimento</th>
      <th>Valor R$</th><th>Status Fin.</th><th>Notas</th><th>Ações</th>
    </tr></thead><tbody>`;

    rows.forEach((a, idx) => {
      const colOpts = `<option value="" ${!a.columnId ? "selected" : ""}>— Sem lista —</option>`
        + cols.map(c => `<option value="${core.esc(c.id)}" ${c.id === a.columnId ? "selected" : ""}>${core.esc(c.title)}</option>`).join("");
      const tOpts = typeOpts.map(tp => `<option value="${core.esc(tp)}" ${tp === a.type ? "selected" : ""}>${core.esc(tp)}</option>`).join("");
      const pOpts = ["Crítica", "Alta", "Média", "Baixa"].map(p => `<option ${p === a.priority ? "selected" : ""}>${p}</option>`).join("");
      const fOpts = [["none", "—"], ["income", "+ Recebim."], ["expense", "− Despesa"]].map(([k, l]) => `<option value="${k}" ${k === a.finDirection ? "selected" : ""}>${l}</option>`).join("");
      const stOpts = ["Previsto", "Liquidado"].map(s => `<option ${s === a.finStatus ? "selected" : ""}>${s}</option>`).join("");
      const val = Number(a.actualAmount) > 0 ? a.actualAmount : (a.amount || "");

      h += `<tr data-id="${core.esc(a.id)}">
        <td>${idx + 1}</td>
        <td class="ed"><select data-pf="columnId">${colOpts}</select></td>
        <td class="ed"><select data-pf="type">${tOpts}</select></td>
        <td class="ed wide"><input data-pf="name" value="${core.esc(a.name)}"></td>
        <td class="ed"><input data-pf="client" value="${core.esc(a.client || "")}"></td>
        <td class="ed"><input type="date" data-pf="start" value="${core.esc(a.start)}"></td>
        <td class="ed"><input type="date" data-pf="end" value="${core.esc(a.end || a.start)}"></td>
        <td class="ed num"><input type="number" min="0" max="100" step="5" data-pf="progress" value="${a.progress || 0}"></td>
        <td class="ed"><select data-pf="priority">${pOpts}</select></td>
        <td class="ed"><select data-pf="finDirection">${fOpts}</select></td>
        <td class="ed num"><input type="number" step="0.01" min="0" data-pf="amount" value="${val}"></td>
        <td class="ed"><select data-pf="finStatus">${stOpts}</select></td>
        <td class="ed wide"><input data-pf="notes" value="${core.esc(a.notes || "")}"></td>
        <td>
          <button type="button" class="icon-btn" data-pedit="${core.esc(a.id)}" title="Abrir cartão"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'/></svg></button>
          <button type="button" class="icon-btn" data-pdel="${core.esc(a.id)}" title="Excluir"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='3 6 5 6 21 6'/><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/><path d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/></svg></button>
        </td>
      </tr>`;
    });

    const t = computeProTotals(rows);
    h += `</tbody><tfoot><tr>
      <td colspan="9">TOTAL FILTRADO (${rows.length} cartões)</td>
      <td colspan="2" class="num">+${core.money(t.totalIncome)} / −${core.money(t.totalExpense)}</td>
      <td colspan="3">Líquido: ${core.money(t.netPlanned)}</td>
    </tr></tfoot>`;
    tb.innerHTML = h;

    tb.querySelectorAll("[data-pf]").forEach(el => {
      el.onchange = () => {
        const id = el.closest("tr")?.dataset.id;
        const ctx = findProCardContext(id);
        if (!ctx) return;
        if (ctx.trip?.role === "viewer") { renderProTable(); return core.toast("Somente visualização."); }
        const f = el.dataset.pf;
        const a = ctx.activity;
        if (f === "amount") {
          const num = Math.max(0, parseFloat(el.value) || 0);
          a.amount = num;
          if (a.finStatus === "Liquidado") a.actualAmount = num;
        } else if (f === "progress") {
          a.progress = Math.max(0, Math.min(100, parseInt(el.value, 10) || 0));
        } else {
          a[f] = el.value;
          if (f === "start") {
            if (!a.start) a.end = "";
            else if (!a.end || a.end < a.start) a.end = a.start;
          }
          if (f === "end") {
            if (!a.start) a.end = "";
            else if (a.end && a.end < a.start) a.end = a.start;
          }
        }
        core.saveTripRecord(ctx.trip, "Planilha atualizada");
      };
    });
    tb.querySelectorAll("[data-pedit]").forEach(b => { b.onclick = () => openProCardModal(b.dataset.pedit); });
    tb.querySelectorAll("[data-pdel]").forEach(b => { b.onclick = () => deleteProCard(b.dataset.pdel); });

    mc.innerHTML = rows.map(a => {
      const info = getProTypeInfo(a.type);
      const finTxt = formatProFinShort(a);
      const tCol = info.isCustom && info.color ? ` style="--t-color:${core.esc(info.color)}"` : "";
      return `<div class="m-card">
        <div class="m-card-head">
          <div><span class="chip ${info.cls}"${tCol}>${info.icon} ${core.esc(a.type)}</span> <b>${core.esc(a.name)}</b></div>
          <div class="inline-actions">
            <button type="button" class="icon-btn" data-pedit="${core.esc(a.id)}"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'/></svg></button>
            <button type="button" class="icon-btn" data-pdel="${core.esc(a.id)}"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='3 6 5 6 21 6'/><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/><path d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/></svg></button>
          </div>
        </div>
        <div class="m-card-grid">
          <div><span class="muted">Lista:</span> ${core.esc(a.columnTitle || "-")}</div>
          <div><span class="muted">Datas:</span> ${a.start ? `${core.fmtShortBR(a.start)}–${core.fmtShortBR(a.end || a.start)}` : "Sem prazo"}</div>
          <div><span class="muted">Progresso:</span> ${a.progress || 0}% · ${core.esc(a.priority)}</div>
          <div><span class="muted">Financeiro:</span> ${finTxt ? `${core.esc(finTxt)} (${core.esc(a.finStatus)})` : "—"}</div>
        </div>
      </div>`;
    }).join("") || `<p class="muted">Nenhum cartão encontrado.</p>`;
    mc.querySelectorAll("[data-pedit]").forEach(b => { b.onclick = () => openProCardModal(b.dataset.pedit); });
    mc.querySelectorAll("[data-pdel]").forEach(b => { b.onclick = () => deleteProCard(b.dataset.pdel); });
  }

  /* ---------- 6. PARÂMETROS PROFISSIONAIS & ESTRUTURA TRELLO ---------- */
  function renderProParams() {
    window.renderEmailToCardPanels?.();
    const st = core.getState();
    const multiNote = $("#proParamsMultiNote");
    if (multiNote) {
      if (core.isMultiTripMode()) {
        const active = core.getActiveTrip();
        multiNote.textContent = `Você está visualizando múltiplos projetos combinados. As metas, listas e etiquetas abaixo editam o projeto principal "${active?.name || st.title}".`;
        multiNote.hidden = false;
      } else {
        multiNote.hidden = true;
      }
    }

    if ($("#pp-title")) $("#pp-title").value = st.title || "";
    if ($("#pp-client")) $("#pp-client").value = st.params?.clientDefault || "";
    if ($("#pp-revenueTarget")) $("#pp-revenueTarget").value = st.params?.revenueTarget || 0;
    if ($("#pp-costBudget")) $("#pp-costBudget").value = st.params?.costBudget || 0;
    if ($("#pp-taxRatePct")) $("#pp-taxRatePct").value = st.params?.taxRatePct || 0;
    if ($("#pp-hourlyRate")) $("#pp-hourlyRate").value = st.params?.hourlyRate || 0;
    if ($("#pp-remTime")) $("#pp-remTime").value = st.params?.calendarReminderTime || "09:00";

    const caps = window.FeriasApi?.getServerCaps?.() || {};
    const gBadge = $("#proGeminiStatusBadge");
    if (gBadge) {
      gBadge.textContent = caps.hasGemini ? "IA Ativa na conta" : "Não configurada";
      gBadge.className = caps.hasGemini ? "pill ok" : "pill warn";
    }
    const wBadge = $("#proWalletStatusBadge");
    if (wBadge) {
      wBadge.textContent = caps.hasWallet ? "Carteira do Google Ativa" : "Não configurada";
      wBadge.className = caps.hasWallet ? "pill ok" : "pill warn";
    }
    const usrWalletIssuer = window.FeriasApi?.getUser?.()?.integrations?.walletIssuerId || "";
    if ($("#proWalletIssuerInput") && !$("#proWalletIssuerInput").value && usrWalletIssuer) {
      $("#proWalletIssuerInput").value = usrWalletIssuer;
    }
    if ($("#proCalBadge")) {
      $("#proCalBadge").textContent = `Lembrete dia anterior ${st.params?.calendarReminderTime || "09:00"}`;
    }

    // Listas Trello
    const cols = getMergedColumns();
    const doneSel = $("#pp-doneColumnId");
    if (doneSel) {
      const doneVal = String(st.params?.doneColumnId || "");
      doneSel.innerHTML = `<option value="">Não mover (apenas marcar concluída e 100%)</option>`
        + cols.map(c => `<option value="${core.esc(c.id)}">${core.esc(c.title)}</option>`).join("");
      doneSel.value = cols.some(c => c.id === doneVal) ? doneVal : "";
    }

    // Tipos de Cartão (Todos editáveis e reordenáveis via ↑/↓ ou arrastar e soltar)
    const typesMgr = $("#proCardTypesManager");
    if (typesMgr) {
      const allTypes = Object.values(getAllProTypes(st));
      const moveTypeOrder = (fromIdx, toIdx) => {
        if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || toIdx >= allTypes.length) return;
        const ids = allTypes.map(x => x.id);
        const [moved] = ids.splice(fromIdx, 1);
        ids.splice(toIdx, 0, moved);
        st.cardTypeOrder = ids;
        core.save("Ordem dos Tipos de Cartão atualizada");
      };
      typesMgr.innerHTML = allTypes.map((t, idx) => {
        const badgeStyle = `style="--t-color:${core.esc(t.color || "#2563eb")}"`;
        const finHint = t.defaultFin === "income" ? " · +Receb." : (t.defaultFin === "expense" ? " · −Desp." : "");
        return `<div class="pro-type-row" draggable="true" data-ptidx="${idx}" data-ptid="${core.esc(t.id)}">
          <div class="pro-type-row-left">
            <span class="drag-handle" title="Arraste para reordenar" style="cursor:grab">⋮⋮</span>
            <span class="pro-type-row-badge" ${badgeStyle}>${t.iconHtml}</span>
            <div style="min-width:0">
              <div class="pro-type-row-name">${core.esc(t.short)}</div>
              <div class="muted" style="font-size:0.7rem">${t.isCustom ? "Personalizado" : "Padrão"}${finHint}</div>
            </div>
          </div>
          <div class="inline-actions">
            <button type="button" class="icon-btn" data-ptup="${idx}" ${idx === 0 ? "disabled" : ""} title="Mover para cima">↑</button>
            <button type="button" class="icon-btn" data-ptdown="${idx}" ${idx === allTypes.length - 1 ? "disabled" : ""} title="Mover para baixo">↓</button>
            <button type="button" class="icon-btn" data-ptedit="${core.esc(t.id)}" title="Editar tipo"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'/></svg></button>
            <button type="button" class="icon-btn" data-ptdel="${core.esc(t.id)}" ${allTypes.length <= 1 ? "disabled" : ""} title="Excluir tipo"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='3 6 5 6 21 6'/><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/><path d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/></svg></button>
          </div>
        </div>`;
      }).join("");
      typesMgr.querySelectorAll("[data-ptup]").forEach(b => {
        b.onclick = () => { const i = parseInt(b.dataset.ptup, 10); moveTypeOrder(i, i - 1); };
      });
      typesMgr.querySelectorAll("[data-ptdown]").forEach(b => {
        b.onclick = () => { const i = parseInt(b.dataset.ptdown, 10); moveTypeOrder(i, i + 1); };
      });
      typesMgr.querySelectorAll("[data-ptedit]").forEach(b => {
        b.onclick = () => openProTypeModal({ editId: b.dataset.ptedit });
      });
      typesMgr.querySelectorAll("[data-ptdel]").forEach(b => {
        b.onclick = () => deleteProCustomType(b.dataset.ptdel);
      });
      let dragFromIdx = -1;
      typesMgr.querySelectorAll(".pro-type-row[draggable]").forEach(row => {
        row.ondragstart = e => {
          dragFromIdx = parseInt(row.dataset.ptidx, 10);
          row.style.opacity = "0.5";
          try { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(dragFromIdx)); } catch {}
        };
        row.ondragend = () => { row.style.opacity = ""; dragFromIdx = -1; };
        row.ondragover = e => { e.preventDefault(); row.classList.add("drag-over"); };
        row.ondragleave = () => row.classList.remove("drag-over");
        row.ondrop = e => {
          e.preventDefault();
          row.classList.remove("drag-over");
          const toIdx = parseInt(row.dataset.ptidx, 10);
          if (dragFromIdx >= 0 && toIdx >= 0 && dragFromIdx !== toIdx) {
            moveTypeOrder(dragFromIdx, toIdx);
          }
        };
      });
    }
    const colsMgr = $("#proColumnsManager");
    if (colsMgr) {
      colsMgr.innerHTML = cols.map((c, idx) => `
        <div class="pro-col-mgr-row">
          <input type="color" data-pmcol-color="${core.esc(c.id)}" value="${core.esc(c.color || "#2563eb")}">
          <input type="text" data-pmcol-name="${core.esc(c.id)}" value="${core.esc(c.title)}">
          <button type="button" class="icon-btn" data-pmcol-up="${idx}" ${idx === 0 ? "disabled" : ""} title="Subir">▲</button>
          <button type="button" class="icon-btn" data-pmcol-down="${idx}" ${idx === cols.length - 1 ? "disabled" : ""} title="Descer">▼</button>
          <button type="button" class="icon-btn" data-pmcol-del="${core.esc(c.id)}" ${cols.length <= 1 ? "disabled" : ""} title="Remover"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='3 6 5 6 21 6'/><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/><path d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/></svg></button>
        </div>`).join("");

      colsMgr.querySelectorAll("[data-pmcol-color]").forEach(el => {
        el.onchange = () => {
          const col = st.columns.find(x => x.id === el.dataset.pmcolColor);
          if (col) { col.color = el.value; core.save("Cor da lista atualizada"); }
        };
      });
      colsMgr.querySelectorAll("[data-pmcol-name]").forEach(el => {
        el.onchange = () => {
          const col = st.columns.find(x => x.id === el.dataset.pmcolName);
          if (col && el.value.trim()) { col.title = el.value.trim(); core.save("Lista renomeada"); }
        };
      });
      colsMgr.querySelectorAll("[data-pmcol-up]").forEach(b => {
        b.onclick = () => {
          const i = parseInt(b.dataset.pmcolUp, 10);
          if (i > 0) { const [m] = st.columns.splice(i, 1); st.columns.splice(i - 1, 0, m); core.save("Ordem das listas atualizada"); }
        };
      });
      colsMgr.querySelectorAll("[data-pmcol-down]").forEach(b => {
        b.onclick = () => {
          const i = parseInt(b.dataset.pmcolDown, 10);
          if (i < st.columns.length - 1) { const [m] = st.columns.splice(i, 1); st.columns.splice(i + 1, 0, m); core.save("Ordem das listas atualizada"); }
        };
      });
      colsMgr.querySelectorAll("[data-pmcol-del]").forEach(b => {
        b.onclick = () => deleteProColumn(b.dataset.pmcolDel);
      });
    }

    // Etiquetas Trello
    const labels = getMergedLabels();
    const lblMgr = $("#proLabelsManager");
    if (lblMgr) {
      lblMgr.innerHTML = labels.map(l => `
        <div class="pro-col-mgr-row">
          <input type="color" data-pmlbl-color="${core.esc(l.id)}" value="${core.esc(l.color || "#2563eb")}">
          <input type="text" data-pmlbl-name="${core.esc(l.id)}" value="${core.esc(l.name)}">
        </div>`).join("");
      lblMgr.querySelectorAll("[data-pmlbl-color]").forEach(el => {
        el.onchange = () => {
          const l = st.labels.find(x => x.id === el.dataset.pmlblColor);
          if (l) { l.color = el.value; core.save("Cor da etiqueta atualizada"); }
        };
      });
      lblMgr.querySelectorAll("[data-pmlbl-name]").forEach(el => {
        el.onchange = () => {
          const l = st.labels.find(x => x.id === el.dataset.pmlblName);
          if (l && el.value.trim()) { l.name = el.value.trim(); core.save("Etiqueta atualizada"); }
        };
      });
    }

    // Responsáveis do Projeto (com cor exclusiva por pessoa)
    const asgMgr = $("#proAssigneesManager");
    if (asgMgr) {
      const assignees = getAllProAssignees(st.activities);
      if (!assignees.length) {
        asgMgr.innerHTML = `<span class="muted small">Nenhum responsável cadastrado ainda.</span>`;
      } else {
        asgMgr.innerHTML = assignees.map(name => {
          const col = colorForAssignee(name);
          return `<span class="pro-assignee-badge" style="--asg-bg:${col.bg};--asg-fg:${col.fg};--asg-bd:${col.bd};padding:4px 10px;gap:6px">
            <span><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='8' r='4'/><path d='M4 20c0-3.8 3.6-6 8-6s8 2.2 8 6'/></svg> ${core.esc(name)}</span>
            <button type="button" class="icon-btn" data-passignee-del="${core.esc(name)}" title="Remover responsável" style="padding:0 3px;font-size:.75rem;color:inherit"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
          </span>`;
        }).join("");
        asgMgr.querySelectorAll("[data-passignee-del]").forEach(b => {
          b.onclick = () => removeProAssignee(b.dataset.passigneeDel);
        });
      }
    }

    // Aparência & Identidade Visual (Modo Profissional)
    core.renderAppearancePanel?.($("#proAppearanceHost"), "professional");

    // Menus Visíveis & Ordem neste Projeto
    const menusMgr = $("#proVisibleMenusManager");
    if (menusMgr) {
      const vis = getVisibleProMenus(st);
      const ordered = getOrderedProMenus(st);
      menusMgr.innerHTML = ordered.map((m, idx) => {
        const isVisible = Boolean(vis[m.id]);
        return `
        <div class="menu-order-row${isVisible ? "" : " is-hidden-menu"}" draggable="true" data-promenu-idx="${idx}" data-promenu-id="${core.esc(m.id)}">
          <span class="menu-drag-handle" title="Arraste para reordenar" aria-hidden="true">⋮⋮</span>
          <label class="cfg-switch" title="${isVisible ? "Ocultar menu" : "Exibir menu"}">
            <input type="checkbox" data-pmenu-vis="${core.esc(m.id)}" ${isVisible ? "checked" : ""} aria-label="Exibir menu ${core.esc(m.label)}">
            <span class="cfg-switch-track"></span>
          </label>
          <span class="menu-order-label">${core.esc(m.label)}</span>
          <div class="menu-order-arrows">
            <button type="button" class="menu-arrow-btn" data-promenu-up="${idx}" ${idx === 0 ? "disabled" : ""} title="Mover para cima" aria-label="Mover ${core.esc(m.label)} para cima">↑</button>
            <button type="button" class="menu-arrow-btn" data-promenu-down="${idx}" ${idx === ordered.length - 1 ? "disabled" : ""} title="Mover para baixo" aria-label="Mover ${core.esc(m.label)} para baixo">↓</button>
          </div>
        </div>`;
      }).join("");

      const commitProOrder = (fromIdx, toIdx) => {
        if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= ordered.length || toIdx >= ordered.length) return;
        const ids = ordered.map(x => x.id);
        const [moved] = ids.splice(fromIdx, 1);
        ids.splice(toIdx, 0, moved);
        st.params.menuOrder = ids;
        core.saveModeMenuOrder?.("professional", ids);
        applyProVisibleMenusUI();
        renderProParams();
        core.save("Ordem dos menus do projeto atualizada");
      };

      menusMgr.querySelectorAll("[data-pmenu-vis]").forEach(cb => {
        cb.onchange = () => {
          const id = cb.dataset.pmenuVis;
          if (!st.params.visibleMenus || typeof st.params.visibleMenus !== "object") {
            st.params.visibleMenus = getVisibleProMenus(st);
          }
          st.params.visibleMenus[id] = cb.checked;
          if (!Object.values(st.params.visibleMenus).some(Boolean)) {
            st.params.visibleMenus[id] = true;
            cb.checked = true;
            return core.toast("Mantenha ao menos 1 menu visível no projeto.");
          }
          applyProVisibleMenusUI();
          renderProParams();
          core.save("Menus visíveis do projeto atualizados");
        };
      });

      menusMgr.querySelectorAll("[data-promenu-up]").forEach(btn => {
        btn.onclick = () => { const i = parseInt(btn.dataset.promenuUp, 10); commitProOrder(i, i - 1); };
      });
      menusMgr.querySelectorAll("[data-promenu-down]").forEach(btn => {
        btn.onclick = () => { const i = parseInt(btn.dataset.promenuDown, 10); commitProOrder(i, i + 1); };
      });

      let proDragFrom = -1;
      menusMgr.querySelectorAll(".menu-order-row[draggable]").forEach(row => {
        row.ondragstart = e => {
          proDragFrom = parseInt(row.dataset.promenuIdx, 10);
          row.style.opacity = "0.5";
          try { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(proDragFrom)); } catch {}
        };
        row.ondragend = () => { row.style.opacity = ""; proDragFrom = -1; };
        row.ondragover = e => { e.preventDefault(); row.classList.add("drag-over"); };
        row.ondragleave = () => row.classList.remove("drag-over");
        row.ondrop = e => {
          e.preventDefault();
          row.classList.remove("drag-over");
          const toIdx = parseInt(row.dataset.promenuIdx, 10);
          if (proDragFrom >= 0 && toIdx >= 0 && proDragFrom !== toIdx) commitProOrder(proDragFrom, toIdx);
        };
      });

      const resetProBtn = $("#btnResetProMenuOrder");
      if (resetProBtn && !resetProBtn.dataset.boundReset) {
        resetProBtn.dataset.boundReset = "1";
        resetProBtn.onclick = () => {
          const curSt = core.getState();
          if (!curSt.params) curSt.params = {};
          curSt.params.menuOrder = PRO_MENU_ITEMS.map(m => m.id);
          curSt.params.visibleMenus = {};
          PRO_MENU_ITEMS.forEach(m => { curSt.params.visibleMenus[m.id] = true; });
          core.saveModeMenuOrder?.("professional", curSt.params.menuOrder);
          applyProVisibleMenusUI();
          renderProParams();
          core.save("↺ Ordem e visibilidade padrão dos menus restauradas!");
        };
      }
    }

    // Seções & Gráficos do Dashboard
    const dashMgr = $("#proDashWidgetsManager");
    if (dashMgr) {
      const wCfg = getProDashWidgetsCfg(st);
      dashMgr.innerHTML = PRO_DASH_WIDGETS.map(w => `
        <label class="pro-toggle-item">
          <input type="checkbox" data-pdash-wid="${core.esc(w.id)}" ${wCfg[w.id] ? "checked" : ""}>
          <span>${core.esc(w.label)}</span>
        </label>`).join("");
      dashMgr.querySelectorAll("[data-pdash-wid]").forEach(cb => {
        cb.onchange = () => {
          const id = cb.dataset.pdashWid;
          if (!st.params.dashWidgets || typeof st.params.dashWidgets !== "object") {
            st.params.dashWidgets = getProDashWidgetsCfg(st);
          }
          st.params.dashWidgets[id] = cb.checked;
          core.save("Painéis e gráficos do Dashboard atualizados");
        };
      });
    }
    applyProVisibleMenusUI();
    renderProTravelFinanceParams(st);
    renderProDriveParams(st);
  }

  /* ---------- 7. CHECKLIST EXECUTIVO (VISÃO GLOBAL DE TODOS OS CARTÕES) ---------- */
  function startPromoteProSubtask({ kind = "card-subtask", cardId, cardName, subtaskId, subtaskIdx, manualId, text, dueDate, prio, notes }) {
    const cleanText = String(text || "").trim();
    if (!cleanText) return core.toast("O item do checklist está vazio.");
    const dlg = $("#proCardModal");
    let srcCardId = cardId || editingProCardId || "";
    let srcCardName = cardName || $("#pc-name")?.value?.trim() || "Cartão original";
    let srcTripRef = editingProTripRef || core.getActiveTrip();

    if (dlg && dlg.open) {
      if (editingProCardId) {
        const ctx = findProCardContext(editingProCardId);
        if (ctx?.activity) {
          ctx.activity.subtasks = core.clone(proModalSubtasks);
          srcTripRef = ctx.trip || srcTripRef;
          srcCardName = ctx.activity.name || srcCardName;
        }
      }
      proModalForceClose = true;
      dlg.close();
    } else if (srcCardId) {
      const ctx = findProCardContext(srcCardId);
      if (ctx) {
        srcTripRef = ctx.trip || srcTripRef;
        srcCardName = ctx.activity?.name || srcCardName;
      }
    }

    const cleanDue = String(dueDate || "").slice(0, 10);
    const pending = {
      kind: kind || "card-subtask",
      sourceCardId: srcCardId,
      sourceTripRef: srcTripRef,
      sourceCardName: srcCardName,
      subtaskId: subtaskId || "",
      subtaskIdx: Number.isInteger(subtaskIdx) ? subtaskIdx : -1,
      manualId: manualId || "",
      text: cleanText
    };
    openProCardModal(null);
    proPendingPromoteSubtask = pending;
    if ($("#pc-name")) $("#pc-name").value = cleanText;
    if (cleanDue) {
      if ($("#pc-start")) $("#pc-start").value = cleanDue;
      if ($("#pc-end")) $("#pc-end").value = cleanDue;
    }
    if (prio && $("#pc-priority")) {
      const pMap = { Alta: "Alta", "Média": "Média", Baixa: "Baixa" };
      if (pMap[prio]) $("#pc-priority").value = pMap[prio];
    }
    if (notes && $("#pc-notes") && !$("#pc-notes").value) {
      $("#pc-notes").value = String(notes);
    }
    const banner = $("#proPromoteBanner");
    if (banner) {
      banner.innerHTML = `<span><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><line x1='7' y1='17' x2='17' y2='7'/><polyline points='7 7 17 7 17 17'/></svg> Convertendo item do checklist de <b>${core.esc(srcCardName)}</b> em novo cartão — o item será removido da origem ao salvar.</span>`;
      banner.hidden = false;
    }
    proModalInitialSnapshot = JSON.stringify(readProCardForm());
  }

  function completePromoteProSubtask(savedTargetTrip) {
    if (!proPendingPromoteSubtask) return false;
    const info = proPendingPromoteSubtask;
    proPendingPromoteSubtask = null;
    const banner = $("#proPromoteBanner");
    if (banner) { banner.hidden = true; banner.innerHTML = ""; }
    if (info.kind === "manual" && info.manualId) {
      const st = core.getState();
      if (Array.isArray(st.checklist)) {
        const before = st.checklist.length;
        st.checklist = st.checklist.filter(x => x.id !== info.manualId);
        return st.checklist.length !== before;
      }
      return false;
    }
    if (!info.sourceCardId) return false;
    const ctx = findProCardContext(info.sourceCardId);
    const srcAct = ctx?.activity || (info.sourceTripRef?.data?.activities || []).find(x => x.id === info.sourceCardId);
    if (!srcAct || !Array.isArray(srcAct.subtasks)) return false;

    const before = srcAct.subtasks.length;
    if (info.subtaskId) {
      srcAct.subtasks = srcAct.subtasks.filter(s => s.id !== info.subtaskId);
    }
    if (srcAct.subtasks.length === before && info.text) {
      const idx = srcAct.subtasks.findIndex(s => String(s.text || "").trim() === info.text);
      if (idx >= 0) srcAct.subtasks.splice(idx, 1);
    }
    if (srcAct.subtasks.length !== before) {
      if (srcAct.subtasks.length > 0) {
        srcAct.progress = Math.round(srcAct.subtasks.filter(s => s.done).length / srcAct.subtasks.length * 100 / 5) * 5;
      }
      const srcTrip = ctx?.trip || info.sourceTripRef;
      if (srcTrip && savedTargetTrip && srcTrip.id !== savedTargetTrip.id) {
        core.saveTripRecord(srcTrip, "", true);
      }
      return true;
    }
    return false;
  }

  function renderProChecklist() {
    const st = core.getState();
    const rootEl = $("#view-pro-checklist");
    if (!rootEl || !window.MyPlanChecklists?.renderGlobalChecklist) return;
    const acts = getProSortedActivities();
    const cols = getMergedColumns();
    const allTags = [...new Set(acts.flatMap(a => Array.isArray(a.tags) ? a.tags : []).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
    const allAssignees = [...new Set([
      ...(Array.isArray(st.assignees) ? st.assignees : []),
      ...acts.flatMap(a => getCardAssigneesList(a).map(x => x.name))
    ].filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));

    window.MyPlanChecklists.renderGlobalChecklist({
      scope: "pro",
      rootEl,
      activities: acts,
      manualChecklist: st.checklist || [],
      allTypes: Object.values(getAllProTypes()),
      allLists: cols,
      allAssignees,
      allTags,
      getTypeInfo: t => getProTypeInfo(t),
      getListName: card => (cols.find(c => c.id === card.columnId)?.title || ""),
      getAssignees: card => getCardAssigneesList(card).map(x => x.name).filter(Boolean),
      fmtBR: core.fmtBR,
      onOpenCard: cid => openProCardModal(cid),
      onPromoteSubtask: info => startPromoteProSubtask(info),
      onEditManual: id => core.openCheckModal(id),
      onDeleteManual: id => {
        const it = (st.checklist || []).find(x => x.id === id);
        if (!confirm(`Excluir o item "${it?.item || "selecionado"}" do checklist?`)) return;
        st.checklist = (st.checklist || []).filter(x => x.id !== id);
        core.save("Item removido do checklist");
      },
      onSyncCardProgress: card => {
        if (card && Array.isArray(card.subtasks) && card.subtasks.length > 0) {
          card.progress = Math.round(card.subtasks.filter(s => s.done).length / card.subtasks.length * 100 / 5) * 5;
        }
      },
      onSave: msg => core.save(msg)
    });
  }

  /* ---------- MODAL DE CARTÃO ESTILO TRELLO ---------- */
  function renderProModalSubtasks() {
    const listEl = $("#pc-subtasksList");
    const progEl = $("#pc-subtasksProgress");
    const barEl = $("#pc-subtasksBar");
    const done = proModalSubtasks.filter(s => s.done).length;
    const total = proModalSubtasks.length;
    if (progEl) progEl.textContent = total ? `(${done}/${total})` : "";
    if (barEl) barEl.style.width = `${total ? (done / total * 100) : 0}%`;
    if (!listEl) return;
    if (!total) {
      listEl.innerHTML = `<div class="muted small">Nenhuma subtarefa ainda.</div>`;
      return;
    }
    const fmtShortDue = iso => {
      const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
      return m ? `${m[3]}/${m[2]}` : "";
    };
    /* v194: contexto das opções do item (etiqueta, responsável, tags, anexos do cartão) */
    const subOptsCtx = () => ({
      cardPrio: $("#pc-priority")?.value || "Média", // v212: padrão herdado pelos itens
      labels: getMergedLabels().map(l => ({ id: l.id, name: l.name, color: l.color })),
      assignees: Array.from($("#pc-assignee")?.options || []).map(o => o.value).filter(Boolean),
      tags: core.getAllAvailableTags(),
      attachments: proModalAttachments.filter(a => a && a.id).map(a => ({ id: a.id, fileName: a.fileName || "Anexo" })),
      siblings: proModalSubtasks,
      onAttach: () => $("#pc-attachInput")?.click()
    });
    listEl.innerHTML = proModalSubtasks.map((st, idx) => {
      const due = String(st.dueDate || "").slice(0, 10);
      const DR = window.MyPlanDateRange;
      const isRange = Boolean(due && st.startDate && DR);
      const dueLabel = DR ? DR.label(st.startDate, due) : fmtShortDue(due);
      const dueTitle = DR ? DR.title(st.startDate, due) : (due ? `Prazo: ${due}` : "Definir prazo");
      return `
      <div class="pro-subtask-row ${st.done ? "done" : ""} ${due ? "has-due" : ""}" data-sub-row="${idx}">
        <span class="drag-handle subtask-drag-handle" title="Arraste para reordenar">⋮⋮</span>
        <input type="checkbox" data-sub-idx="${idx}" ${st.done ? "checked" : ""}>
        <div class="subtask-main">
          <textarea rows="1" class="pro-subtask-txt pm-checklist-autogrow" data-sub-txt="${idx}" aria-label="Item do checklist">${core.esc(st.text || "")}</textarea>
          ${window.MyPlanChecklists?.subMetaHtml ? window.MyPlanChecklists.subMetaHtml(st, subOptsCtx()) : ""}
        </div>${st.bizagiNodeId ? `<span class="subtask-bizagi-tag" title="Bizagi Pro" aria-label="Bizagi Pro"><svg class="mp-ico" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><path d="M6 9v3a3 3 0 0 0 3 3h6"/></svg></span>` : ""}
        <span class="subtask-due-wrap ${due ? "has-date" : ""} ${isRange ? "has-range" : ""}">
          <button type="button" class="subtask-due-btn" data-sub-due-trigger="${idx}" title="${core.esc(dueTitle)}">
            <span class="subtask-due-ico" aria-hidden="true"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='3' y='4' width='18' height='18' rx='2'/><path d='M16 2v4'/><path d='M8 2v4'/><path d='M3 10h18'/></svg></span>${dueLabel ? `<span class="subtask-due-lbl">${core.esc(dueLabel)}</span>` : ""}
          </button>
          ${due ? `<button type="button" class="subtask-due-clear" data-sub-due-clear="${idx}" title="Remover prazo" aria-label="Remover prazo"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>` : ""}
          <input type="date" class="subtask-due-input" data-sub-due="${idx}" value="${core.esc(due)}" aria-label="Prazo do item">
        </span>
        ${window.MyPlanChecklists?.subOptsBtnHtml ? window.MyPlanChecklists.subOptsBtnHtml(idx, "data-sub-opts", st) : ""}
        <button type="button" class="icon-btn subtask-promote-btn" data-sub-promote="${idx}" title="Transformar em cartão" aria-label="Transformar em cartão"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><line x1='7' y1='17' x2='17' y2='7'/><polyline points='7 7 17 7 17 17'/></svg></button>
        <button type="button" class="icon-btn" data-sub-del="${idx}" title="Remover subtarefa"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
      </div>`;
    }).join("");

    listEl.querySelectorAll("[data-sub-opts]").forEach(btn => {
      btn.onclick = ev => {
        ev.stopPropagation();
        const i = parseInt(btn.dataset.subOpts, 10);
        const st = proModalSubtasks[i];
        if (!st || !window.MyPlanChecklists?.openSubMenu) return;
        window.MyPlanChecklists.openSubMenu({ anchor: btn, st, ctx: subOptsCtx(), onChange: () => renderProModalSubtasks() });
      };
    });
    listEl.querySelectorAll("[data-sub-idx]").forEach(cb => {
      cb.onchange = () => {
        const i = parseInt(cb.dataset.subIdx, 10);
        if (proModalSubtasks[i]) {
          proModalSubtasks[i].done = cb.checked;
          if (proModalSubtasks.length > 0 && $("#pc-progress")) {
            const pct = Math.round(proModalSubtasks.filter(s => s.done).length / proModalSubtasks.length * 100 / 5) * 5;
            $("#pc-progress").value = String(pct);
            if ($("#pc-progressVal")) $("#pc-progressVal").textContent = `${pct}%`;
          }
          renderProModalSubtasks();
        }
      };
    });
    listEl.querySelectorAll("[data-sub-txt]").forEach(inp => {
      const syncTxt = () => {
        const i = parseInt(inp.dataset.subTxt, 10);
        if (proModalSubtasks[i]) proModalSubtasks[i].text = inp.value.trim();
      };
      inp.oninput = syncTxt;
      inp.onchange = syncTxt;
      inp.onkeydown = ev => window.MyPlanUtils?.checklistEnterToBlur?.(ev);
    });
    window.MyPlanUtils?.bindChecklistAutogrow?.(listEl);
    listEl.querySelectorAll("[data-sub-due-trigger]").forEach(btn => {
      btn.onclick = () => {
        const i = parseInt(btn.dataset.subDueTrigger, 10);
        if (window.MyPlanDateRange && proModalSubtasks[i]) {
          const st = proModalSubtasks[i];
          window.MyPlanDateRange.open({ anchor: btn, start: st.startDate || "", end: st.dueDate || "", onApply: (s, e) => {
            if (!proModalSubtasks[i]) return;
            proModalSubtasks[i].dueDate = e;
            if (s) proModalSubtasks[i].startDate = s; else delete proModalSubtasks[i].startDate;
            renderProModalSubtasks();
          } });
          return;
        }
        const dateInp = listEl.querySelector(`[data-sub-due="${i}"]`);
        if (!dateInp) return;
        if (typeof dateInp.showPicker === "function") {
          try { dateInp.showPicker(); return; } catch {}
        }
        dateInp.focus();
        dateInp.click();
      };
    });
    listEl.querySelectorAll("[data-sub-due]").forEach(inp => {
      inp.onchange = () => {
        const i = parseInt(inp.dataset.subDue, 10);
        if (proModalSubtasks[i]) {
          proModalSubtasks[i].dueDate = String(inp.value || "").slice(0, 10);
          renderProModalSubtasks();
        }
      };
    });
    listEl.querySelectorAll("[data-sub-due-clear]").forEach(btn => {
      btn.onclick = () => {
        const i = parseInt(btn.dataset.subDueClear, 10);
        if (proModalSubtasks[i]) {
          proModalSubtasks[i].dueDate = "";
          delete proModalSubtasks[i].startDate;
          renderProModalSubtasks();
        }
      };
    });
    listEl.querySelectorAll("[data-sub-promote]").forEach(btn => {
      btn.onclick = () => {
        const i = parseInt(btn.dataset.subPromote, 10);
        const sub = proModalSubtasks[i];
        if (!sub) return;
        const txtInput = listEl.querySelector(`[data-sub-txt="${i}"]`);
        const liveText = (txtInput ? txtInput.value : sub.text || "").trim();
        if (liveText) sub.text = liveText;
        startPromoteProSubtask({
          kind: "card-subtask",
          cardId: editingProCardId || "",
          cardName: $("#pc-name")?.value?.trim() || "Cartão",
          subtaskId: sub.id || "",
          subtaskIdx: i,
          text: sub.text,
          dueDate: sub.dueDate || ""
        });
      };
    });
    listEl.querySelectorAll("[data-sub-open-linked]").forEach(btn => {
      btn.onclick = ev => { ev.preventDefault(); ev.stopPropagation(); openProLinkedCard(btn.dataset.subOpenLinked); };
    });
    listEl.querySelectorAll("[data-sub-del]").forEach(btn => {
      btn.onclick = async () => {
        const idx = parseInt(btn.dataset.subDel, 10);
        const sub = proModalSubtasks[idx];
        if (sub?.linkedCardId) {
          // v199: item vinculado — o que fazer com o cartão de origem
          const choice = await proChooseDialog({
            title: orgT("linkDelTitle", "Remover item vinculado"),
            text: orgT("linkDelText", "\"{name}\" veio de um cartão unido em checklist. O que fazer com o cartão?", { name: sub.text || "" }),
            options: [
              { value: "restore", label: orgT("linkDelRestore", "Devolver o cartão ao Quadro"), primary: true },
              { value: "unlink", label: orgT("linkDelUnlink", "Só desvincular (fica arquivado)") },
              { value: "trash", label: orgT("linkDelTrash", "Enviar o cartão para a Lixeira") }
            ]
          });
          if (!choice) return;
          proModalLinkedRelease.push({ cardId: String(sub.linkedCardId), mode: choice });
          proModalSubtasks.splice(idx, 1);
          renderProModalSubtasks();
          return;
        }
        if (!confirm(`Excluir a subtarefa "${sub?.text || ""}"?`)) return;
        proModalSubtasks.splice(idx, 1);
        renderProModalSubtasks();
      };
    });
    if (proModalSubtasks.length > 1 && window.MyPlanChecklists?.bindDragReorder) {
      window.MyPlanChecklists.bindDragReorder(listEl, ".pro-subtask-row", ".subtask-drag-handle", (fromIdx, toIdx) => {
        const [moved] = proModalSubtasks.splice(fromIdx, 1);
        proModalSubtasks.splice(toIdx, 0, moved);
        renderProModalSubtasks();
      });
    }
  }

  function buildMeetWhatsAppUrl({ title, date, time, url }) {
    const cleanTitle = String(title || $("#pc-name")?.value || "Reunião Google Meet").trim();
    const cleanUrl = String(url || "").trim();
    const parts = [`*${cleanTitle}*`];
    const dtFmt = fmtDateShortPt(date);
    if (dtFmt && time) parts.push(`${dtFmt} às ${String(time).slice(0, 5)}`);
    else if (dtFmt) parts.push(`${dtFmt}`);
    else if (time) parts.push(`${String(time).slice(0, 5)}`);
    if (cleanUrl) parts.push(`Google Meet: ${cleanUrl}`);
    return window.MyPlanUtils?.waShareUrl ? window.MyPlanUtils.waShareUrl(parts.join("\n\n")) : `https://api.whatsapp.com/send?text=${encodeURIComponent(parts.join("\n\n"))}`;
  }

  function openMinuteForMeet({ title, date, time, url }) {
    if (!editingProCardId) {
      core.toast("Salve o cartão primeiro para abrir/criar a Ata vinculada.");
      return;
    }
    const cleanUrl = String(url || "").trim();
    const ctx = findProCardContext(editingProCardId);
    const existingList = Array.isArray(ctx?.activity?.minutes) ? ctx.activity.minutes : [];
    const matched = cleanUrl ? existingList.find(m => String(m?.location || "").trim() === cleanUrl) : null;
    if (matched && window.MyPlanMinutes?.openMinuteEditor) {
      window.MyPlanMinutes.openMinuteEditor(editingProCardId, matched.id);
      return;
    }
    if (window.MyPlanMinutes?.createNewMinuteForCard) {
      const mDate = date ? `${date}T${(time || "09:00").slice(0, 5)}` : "";
      window.MyPlanMinutes.createNewMinuteForCard(editingProCardId, {
        title: title ? `Ata - ${title}` : "",
        meetingDate: mDate,
        location: cleanUrl
      });
    }
  }

  function renderProModalAttachments() {
    const box = $("#pc-attachList");
    const aiReadBtn = $("#btnProCardAiReadAttachments");
    const totalAtts = proModalAttachments.length + proModalTickets.length;
    if (aiReadBtn) aiReadBtn.disabled = totalAtts === 0;
    if (!box) return;
    const linkedRichDocs = window.MyPlanDocEditor?.getCardRichDocs?.(editingProTripRef || core.getActiveTrip?.(), editingProCardId || proModalDraftId) || [];
    if (!proModalAttachments.length && !linkedRichDocs.length) {
      box.innerHTML = `<div class="muted small">Nenhum arquivo ou link anexado.</div>`;
      return;
    }
    const richDocsHtml = linkedRichDocs.map(rd => `
      <div class="attach-chip is-richdoc">
        <button type="button" class="link-btn" data-prdoc-open="${core.esc(rd.id)}" style="text-align:left;font-weight:600">
          <svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z'/><polyline points='14 2 14 8 20 8'/><line x1='16' y1='13' x2='8' y2='13'/><line x1='16' y1='17' x2='8' y2='17'/></svg>
          ${core.esc(rd.title || "Documento")} <span class="rdoc-badge-native">Doc</span>
        </button>
        <div class="inline-actions" style="gap:4px">
          <button type="button" class="icon-btn" data-prdoc-pdf="${core.esc(rd.id)}" title="Exportar PDF"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M12 18v-6'/><path d='m9 15 3 3 3-3'/><path d='M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z'/></svg></button>
          <button type="button" class="icon-btn" data-prdoc-del="${core.esc(rd.id)}" title="Excluir documento"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
        </div>
      </div>`).join("");
    box.innerHTML = richDocsHtml + proModalAttachments.map((att, idx) => {
      const href = att.isLink ? att.url : window.FeriasApi.attachmentHref(att);
      const isMeet = Boolean(att.isMeet || (att.isLink && /meet\.google\.com/i.test(String(att.url || ""))));
      if (isMeet) {
        const dtFmt = fmtDateShortPt(att.meetDate);
        const dtBadge = dtFmt
          ? `${dtFmt}${att.meetTime ? ` às ${String(att.meetTime).slice(0, 5)}` : ""}`
          : (att.meetTime ? String(att.meetTime).slice(0, 5) : "");
        return `<div class="attach-chip is-meet">
          <div class="attach-meet-main">
            <a href="${core.esc(href)}" target="_blank" rel="noopener" title="Entrar na sala Google Meet"><b>${core.esc(att.fileName || "Reunião Google Meet")}</b></a>
            ${dtBadge ? `<span class="attach-meet-meta"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='3' y='4' width='18' height='18' rx='2'/><path d='M16 2v4'/><path d='M8 2v4'/><path d='M3 10h18'/></svg> ${core.esc(dtBadge)}</span>` : ""}
          </div>
          <div class="attach-meet-actions">
            <button type="button" class="icon-btn" data-patt-copy="${idx}" title="Copiar link do Meet" aria-label="Copiar link do Meet"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='8' y='2' width='8' height='4' rx='1'/><path d='M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2'/><path d='M9 12h6'/><path d='M9 16h6'/></svg></button>
            <button type="button" class="icon-btn" data-patt-wa="${idx}" title="Enviar link no WhatsApp" aria-label="Enviar link no WhatsApp"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z'/></svg></button>
            <button type="button" class="icon-btn" data-patt-min="${idx}" title="Abrir/Criar Ata desta Reunião" aria-label="Abrir ou criar ata desta reunião"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z'/><polyline points='14 2 14 8 20 8'/><line x1='16' y1='13' x2='8' y2='13'/><line x1='16' y1='17' x2='8' y2='17'/></svg></button>
            <button type="button" class="icon-btn" data-patt-ren="${idx}" title="Renomear" aria-label="Renomear"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'/></svg></button>
            <button type="button" class="icon-btn" data-patt-del="${idx}" title="Remover" aria-label="Remover"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
          </div>
        </div>`;
      }
      const ico = att.isLink ? "" : (String(att.mimeType || "").includes("pdf") ? "" : "");
      return `<div class="attach-chip">
        <a href="${core.esc(href)}" target="_blank" rel="noopener">${ico} ${core.esc(att.fileName || att.url || "Anexo")}</a>
        <button type="button" class="icon-btn" data-patt-ren="${idx}" title="Renomear" aria-label="Renomear"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'/></svg></button>
        <button type="button" class="icon-btn" data-patt-del="${idx}" title="Remover" aria-label="Remover"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
      </div>`;
    }).join("");
    box.querySelectorAll("[data-prdoc-open]").forEach(b => {
      b.onclick = () => window.MyPlanDocEditor?.openDoc?.(b.dataset.prdocOpen, editingProTripRef?.id || core.getActiveTrip?.()?.id || "");
    });
    box.querySelectorAll("[data-prdoc-pdf]").forEach(b => {
      b.onclick = () => {
        const rd = linkedRichDocs.find(x => x.id === b.dataset.prdocPdf);
        if (rd) window.MyPlanDocEditor?.exportDocToPdf?.(rd);
      };
    });
    box.querySelectorAll("[data-prdoc-del]").forEach(b => {
      b.onclick = () => window.MyPlanDocEditor?.deleteDoc?.(b.dataset.prdocDel, editingProTripRef?.id || core.getActiveTrip?.()?.id || "");
    });
    box.querySelectorAll("[data-patt-copy]").forEach(b => {
      b.onclick = async () => {
        const att = proModalAttachments[parseInt(b.dataset.pattCopy, 10)];
        if (!att?.url) return;
        try { await navigator.clipboard.writeText(att.url); core.toast("Link do Google Meet copiado!"); }
        catch { core.toast("" + att.url); }
      };
    });
    box.querySelectorAll("[data-patt-wa]").forEach(b => {
      b.onclick = () => {
        const att = proModalAttachments[parseInt(b.dataset.pattWa, 10)];
        if (!att) return;
        window.open(buildMeetWhatsAppUrl({
          title: att.fileName,
          date: att.meetDate || $("#pc-start")?.value || "",
          time: att.meetTime || $("#pc-startTime")?.value || "",
          url: att.url
        }), "_blank", "noopener");
      };
    });
    box.querySelectorAll("[data-patt-min]").forEach(b => {
      b.onclick = () => {
        const att = proModalAttachments[parseInt(b.dataset.pattMin, 10)];
        if (!att) return;
        openMinuteForMeet({
          title: att.fileName,
          date: att.meetDate || $("#pc-start")?.value || "",
          time: att.meetTime || $("#pc-startTime")?.value || "",
          url: att.url
        });
      };
    });
    box.querySelectorAll("[data-patt-ren]").forEach(b => {
      b.onclick = () => {
        const idx = parseInt(b.dataset.pattRen, 10);
        const att = proModalAttachments[idx];
        if (!att) return;
        openRenameAttachmentModal({
          fileName: att.fileName || att.url || "Anexo",
          isLink: Boolean(att.isLink),
          onConfirm: async nextName => {
            const oldName = att.fileName;
            if (att.id && !att.isLink && window.FeriasApi?.renameAttachment) {
              try { await window.FeriasApi.renameAttachment(att.id, nextName); } catch (err) {
                core.toast("" + (err.message || "Falha ao renomear arquivo."));
                return;
              }
            }
            att.fileName = nextName;
            renderProModalAttachments();
            if (editingProCardId) {
              await renameAttachmentOnCard(editingProCardId, {
                id: att.id,
                oldFileName: oldName,
                isLink: Boolean(att.isLink),
                newFileName: nextName
              });
            } else {
              core.toast(`Renomeado para "${nextName}"`);
            }
          }
        });
      };
    });
    box.querySelectorAll("[data-patt-del]").forEach(b => {
      b.onclick = async () => {
        const idx = parseInt(b.dataset.pattDel, 10);
        const att = proModalAttachments[idx];
        if (!confirm(`Excluir o anexo "${att?.fileName || att?.url || "arquivo"}"?`)) return;
        if (att && att.id && !att.isLink) {
          await window.FeriasApi.deleteAttachment(att.id, { cardId: editingProCardId || "" }).catch(() => {});
        }
        proModalAttachments.splice(idx, 1);
        renderProModalAttachments();
      };
    });
  }

  function renderProModalCoverAndLabels() {
    const coverBar = $("#proCardCoverBar");
    if (coverBar) {
      coverBar.hidden = !proModalCoverColor;
      if (proModalCoverColor) coverBar.style.background = proModalCoverColor;
    }
    const swEl = $("#pc-coverColors");
    if (swEl) {
      swEl.innerHTML = COVER_SWATCHES.map(col => `
        <button type="button" class="pro-swatch ${proModalCoverColor === col ? "active" : ""}" data-sw="${core.esc(col)}"
          style="background:${col || "var(--bg)"};${col ? "" : "border:1px dashed var(--border-strong)"}" title="${col || "Sem capa"}"></button>`).join("");
      swEl.querySelectorAll("[data-sw]").forEach(btn => {
        btn.onclick = () => {
          proModalCoverColor = btn.dataset.sw;
          renderProModalCoverAndLabels();
        };
      });
    }
    const lblEl = $("#pc-labelsBox");
    if (lblEl) {
      const labels = getMergedLabels();
      const selSet = new Set(proModalLabels);
      lblEl.innerHTML = labels.map(l => `
        <button type="button" class="pro-label-opt ${selSet.has(l.id) ? "active" : ""}" data-lbl="${core.esc(l.id)}" style="--lbl-c:${core.esc(l.color)}">
          <span style="width:9px;height:9px;border-radius:50%;background:${core.esc(l.color)}"></span>
          <span>${core.esc(l.name)}</span>
        </button>`).join("");
      lblEl.querySelectorAll("[data-lbl]").forEach(btn => {
        btn.onclick = () => {
          const id = btn.dataset.lbl;
          const idx = proModalLabels.indexOf(id);
          if (idx >= 0) proModalLabels.splice(idx, 1);
          else proModalLabels.push(id);
          renderProModalCoverAndLabels();
        };
      });
    }
  }

  function refreshProModalTagsSelector(selectedTags) {
    const host = $("#pc-tagsHost");
    if (!host) return;
    const opts = core.getAllAvailableTags().map(tg => ({ id: tg, label: tg }));
    if (!proModalTagsMsel) {
      proModalTagsMsel = core.createMultiSelect(host, {
        minSelected: 0,
        triggerId: "pc-tagsTrigger",
        allowCreate: true,
        createPlaceholder: "Nova tag (Enter)...",
        allLabel: "Todas",
        noneLabel: "✕ Limpar",
        showOnlyBtn: false,
        getLabel: sel => sel.length ? (sel.length <= 2 ? sel.map(s => s.label).join(", ") : `${sel.length} tags`) : "Selecionar ou criar tag...",
        isHighlighted: sel => sel.length > 0,
        onCreate(raw, selSet) {
          const name = core.registerCustomTag(raw, [...selSet]);
          if (name) {
            proModalDraftTags = [...new Set([...selSet, name])];
            refreshProModalTagsSelector(proModalDraftTags);
          }
          return name;
        },
        onChange(ids) { proModalDraftTags = [...ids]; }
      });
    }
    proModalTagsMsel?.setOptions(opts, selectedTags || proModalDraftTags || []);
  }

  function toggleProFinFields() {
    const dir = $("#pc-finDirection")?.value || "none";
    const row = $("#pc-finFieldsRow");
    if (row) row.hidden = dir === "none";
  }

  function updateProModalTypePreview() {
    const sel = $("#pc-type");
    const prev = $("#pc-typeIconPreview");
    if (!sel || !prev) return;
    const info = getProTypeInfo(sel.value);
    prev.innerHTML = info.iconHtml || info.icon;
    prev.style.setProperty("--t-color", info.color || "#38bdf8");
    prev.title = info.short;
  }

  function updateProModalDoneBtn() {
    const btn = $("#btnProCardDoneToggle");
    if (!btn) return;
    btn.setAttribute("aria-pressed", proModalCompleted ? "true" : "false");
    btn.textContent = proModalCompleted ? "Concluída" : "☐ Concluir";
    btn.title = proModalCompleted ? "Tarefa concluída (clique para reabrir)" : "Marcar tarefa como concluída (100%)";
  }

  function renderProIconDropdown(hostEl, selectedIconId, colorHex, onPick) {
    if (!hostEl) return;
    const catalog = window.PRO_ICON_CATALOG || [];
    const current = (window.PRO_ICON_MAP && window.PRO_ICON_MAP[selectedIconId]) || catalog[0] || { id: "flag", label: "Missão" };
    const groups = [];
    const byGroup = new Map();
    catalog.forEach(ic => {
      const g = ic.group || "Ícones";
      if (!byGroup.has(g)) { byGroup.set(g, []); groups.push(g); }
      byGroup.get(g).push(ic);
    });

    const groupsHtml = groups.map(g => {
      const optsHtml = byGroup.get(g).map(ic => `
        <button type="button" class="pro-ico-dd-opt${ic.id === current.id ? " active" : ""}" data-ico-id="${core.esc(ic.id)}">
          ${window.renderProIconSvg(ic.id)}
          <span>${core.esc(ic.label)}</span>
        </button>`).join("");
      return `<div class="pro-ico-dd-group"><div class="pro-ico-dd-gtitle">${core.esc(g)}</div><div class="pro-ico-dd-grid">${optsHtml}</div></div>`;
    }).join("");

    hostEl.innerHTML = `
      <button type="button" class="pro-ico-dd-trigger" id="pct-iconTrigger" aria-haspopup="listbox" aria-expanded="false">
        <span class="pro-ico-dd-val" style="--t-color:${core.esc(colorHex || "#2563eb")}">
          ${window.renderProIconSvg(current.id)}
          <span>${core.esc(current.label)}</span>
        </span>
        <span class="msel-caret" aria-hidden="true">▾</span>
      </button>
      <div class="pro-ico-dd-menu" id="pct-iconMenu" role="listbox" hidden>
        <div class="pro-ico-dd-search"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg><input type="search" id="pct-iconSearch" autocomplete="off" placeholder="${core.esc(tPro("icons.search", { n: catalog.length }, `Buscar entre ${catalog.length} ícones...`))}" aria-label="${core.esc(tPro("icons.searchLabel", null, "Buscar ícone"))}"></div>
        ${groupsHtml}
        <p class="pro-ico-dd-empty muted small" hidden>${core.esc(tPro("icons.none", null, "Nenhum ícone encontrado."))}</p>
      </div>`;

    const trig = hostEl.querySelector("#pct-iconTrigger");
    const menu = hostEl.querySelector("#pct-iconMenu");
    const search = hostEl.querySelector("#pct-iconSearch");
    if (search && menu) {
      const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
      search.onclick = ev => ev.stopPropagation();
      search.oninput = () => {
        const q = norm(search.value.trim());
        let any = 0;
        menu.querySelectorAll(".pro-ico-dd-group").forEach(grp => {
          let vis = 0;
          grp.querySelectorAll("[data-ico-id]").forEach(btn => {
            const ok = !q || norm(`${btn.textContent} ${btn.dataset.icoId} ${grp.querySelector(".pro-ico-dd-gtitle")?.textContent || ""}`).includes(q);
            btn.hidden = !ok;
            if (ok) vis++;
          });
          grp.hidden = !vis;
          any += vis;
        });
        const empty = menu.querySelector(".pro-ico-dd-empty");
        if (empty) empty.hidden = any > 0;
      };
    }
    if (trig && menu) {
      trig.onclick = ev => {
        ev.stopPropagation();
        const willOpen = menu.hidden;
        menu.hidden = !willOpen;
        trig.setAttribute("aria-expanded", String(willOpen));
        if (willOpen && search) setTimeout(() => search.focus(), 30);
      };
      menu.querySelectorAll("[data-ico-id]").forEach(btn => {
        btn.onclick = ev => {
          ev.stopPropagation();
          const picked = btn.dataset.icoId;
          proTypePickedIcon = picked;
          menu.hidden = true;
          trig.setAttribute("aria-expanded", "false");
          renderProIconDropdown(hostEl, picked, $("#pct-color")?.value || colorHex, onPick);
          if (typeof onPick === "function") onPick(picked);
        };
      });
    }
  }

  function openProTypeModal({ editId = null, onCreated = null } = {}) {
    const active = core.getActiveTrip();
    if (active?.role === "viewer") return core.toast("Projeto compartilhado somente para visualização.");
    const st = core.getState();
    const allMap = getAllProTypes(st);
    const existing = editId ? (allMap[editId] || (st.customCardTypes || []).find(t => t.id === editId) || null) : null;
    editingProTypeId = existing ? existing.id : null;
    proTypeModalCallback = typeof onCreated === "function" ? onCreated : null;
    proTypePickedIcon = existing?.iconId || "check";

    if ($("#proTypeModalTitle")) $("#proTypeModalTitle").textContent = existing ? "Editar Tipo de Cartão" : "Novo Tipo de Cartão";
    if ($("#pct-name")) $("#pct-name").value = existing ? existing.id : "";
    const col = existing?.color || "#2563eb";
    if ($("#pct-color")) $("#pct-color").value = col;
    if ($("#pct-defaultFin")) $("#pct-defaultFin").value = existing?.defaultFin || "none";
    if ($("#btnProTypeDelete")) $("#btnProTypeDelete").hidden = !existing || Object.keys(allMap).length <= 1;
    renderProIconDropdown($("#pct-iconPicker"), proTypePickedIcon, col, id => { proTypePickedIcon = id; });

    const dlg = $("#proTypeModal");
    if (dlg) {
      dlg.showModal();
      setTimeout(() => $("#pct-name")?.focus(), 40);
    }
  }

  function deleteProCustomType(typeId) {
    const active = core.getActiveTrip();
    if (active?.role === "viewer") return core.toast("Projeto compartilhado somente para visualização.");
    const st = core.getState();
    const allMap = getAllProTypes(st);
    if (Object.keys(allMap).length <= 1) return core.toast("Mantenha pelo menos 1 tipo de cartão.");
    if (!confirm(`Excluir o tipo de cartão "${typeId}"? Cartões existentes desse tipo serão movidos para "Outro".`)) return;
    const target = allMap[typeId];
    if (target && target.origBuiltInId) {
      if (!st.cardTypeOverrides || typeof st.cardTypeOverrides !== "object") st.cardTypeOverrides = {};
      st.cardTypeOverrides[target.origBuiltInId] = { ...(st.cardTypeOverrides[target.origBuiltInId] || {}), hidden: true };
    } else {
      st.customCardTypes = (st.customCardTypes || []).filter(t => t.id !== typeId);
    }
    if (Array.isArray(st.cardTypeOrder)) {
      st.cardTypeOrder = st.cardTypeOrder.filter(id => id !== typeId);
    }
    let reassigned = 0;
    const fallbackType = Object.keys(getAllProTypes(st))[0] || "Outro";
    (st.activities || []).forEach(a => {
      if (a.type === typeId) { a.type = fallbackType; reassigned++; }
    });
    proBoardTypeSet.delete(typeId);
    proGanttTypeSet.delete(typeId);
    proTableTypeSet.delete(typeId);
    core.save(`Tipo "${typeId}" removido${reassigned ? ` (${reassigned} cartão(ões) movidos para ${fallbackType})` : ""}`);
  }

  function populateProColumnSelect(dataOpt = null) {
    const sel = $("#pc-column");
    if (!sel) return;
    const cols = (dataOpt && Array.isArray(dataOpt.columns) && dataOpt.columns.length)
      ? dataOpt.columns
      : (editingProTripRef?.data?.columns || getMergedColumns());
    sel.innerHTML = `<option value="">— Sem lista (apenas Gantt &amp; Timeline) —</option>`
      + cols.map(c => `<option value="${core.esc(c.id)}">${core.esc(c.title)}</option>`).join("");
  }

  function populateProTypeSelect(dataOpt = null) {
    const sel = $("#pc-type");
    if (!sel) return;
    const allTypes = Object.values(getAllProTypes(dataOpt));
    sel.innerHTML = allTypes.map(t => `<option value="${core.esc(t.id)}">${core.esc(t.short)}</option>`).join("");
  }

  const LEG_TYPE_META = {
    ida:           { label: "Ida",           icon: "", cls: "leg-ida" },
    conexao_ida:   { label: "Conexão Ida",   icon: "", cls: "leg-con-ida" },
    volta:         { label: "Volta",         icon: "", cls: "leg-volta" },
    conexao_volta: { label: "Conexão Volta", icon: "", cls: "leg-con-volta" },
    outro:         { label: "Outro",         icon: "", cls: "leg-outro" }
  };

  const GOOGLE_WALLET_ICON_SVG = `<svg class="gw-ico" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
    <rect x="2" y="4.5" width="20" height="15" rx="3.2" fill="#4285F4"/>
    <path d="M2 8.2a3.2 3.2 0 0 1 3.2-3.2h13.6A3.2 3.2 0 0 1 22 8.2v2.4H2V8.2z" fill="#34A853"/>
    <path d="M2 10.2h20v2.4H2z" fill="#FBBC04"/>
    <path d="M2 12.2h20v4.1a3.2 3.2 0 0 1-3.2 3.2H5.2A3.2 3.2 0 0 1 2 16.3v-4.1z" fill="#EA4335"/>
    <path d="M2 12.4h6.8c1.1 0 1.9.8 2.4 1.6.4.6 1.1 1 1.9 1h8.9v1.3a3.2 3.2 0 0 1-3.2 3.2H5.2A3.2 3.2 0 0 1 2 16.3v-3.9z" fill="#FFFFFF" fill-opacity="0.92"/>
  </svg>`;

  function formatBytesShort(bytes) {
    const n = Number(bytes) || 0;
    if (!n) return "";
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  }

  function detectFileCategory(fileName, mimeType = "", isLink = false) {
    if (isLink) return "link";
    const m = String(mimeType || "").toLowerCase();
    const ext = String(fileName || "").toLowerCase().split(".").pop() || "";
    if (m.includes("pdf") || ext === "pdf") return "pdf";
    if (m.startsWith("image/") || ["png", "jpg", "jpeg", "webp", "gif", "bmp", "svg", "heic"].includes(ext)) return "image";
    if (["xls", "xlsx", "csv", "ods"].includes(ext) || m.includes("spreadsheet") || m.includes("excel")) return "spreadsheet";
    if (["doc", "docx", "txt", "rtf", "odt", "md"].includes(ext) || m.includes("word") || m.startsWith("text/")) return "document";
    return "other";
  }

  function fileCategoryIcon(cat) {
    return { pdf: "", image: "", spreadsheet: "", document: "", link: "", other: "" }[cat] || "";
  }

  function resolveDocHref(item) {
    if (!item) return "";
    if (item.dataUrl) return item.dataUrl;
    if (item.url) return item.url;
    if (item.isLink) return "";
    if (item.id && window.FeriasApi?.attachmentHref) {
      return window.FeriasApi.attachmentHref(item);
    }
    if (item.id) return `/api/attachments/${encodeURIComponent(item.id)}`;
    return "";
  }

  function renderProModalTicketsList() {
    const box = $("#pc-ticketsList");
    if (!box) return;
    if (!proModalTickets.length) {
      box.innerHTML = `<div class="muted small" style="padding:2px 0">Nenhum bilhete anexado ainda. Você pode anexar ida, conexões e volta juntos ou em momentos diferentes.</div>`;
      return;
    }
    const legOpts = cur => Object.entries(LEG_TYPE_META)
      .map(([k, v]) => `<option value="${k}" ${k === cur ? "selected" : ""}>${v.icon} ${v.label}</option>`)
      .join("");
    box.innerHTML = proModalTickets.map((t, idx) => {
      const cat = detectFileCategory(t.fileName, t.mimeType, false);
      const href = resolveDocHref(t);
      const sz = formatBytesShort(t.size);
      return `<div class="pro-ticket-item" data-tk-idx="${idx}">
        <div class="pro-ticket-item-main">
          <span class="pro-ticket-ico">${fileCategoryIcon(cat)}</span>
          <div class="pro-ticket-item-info">
            <strong title="${core.esc(t.fileName || "Bilhete")}">${core.esc(t.fileName || "Bilhete")}</strong>
            <small class="muted">${t.label ? `${core.esc(t.label)}${sz ? ` · ${sz}` : ""}` : (sz || "Bilhete de viagem")}</small>
          </div>
        </div>
        <div class="pro-ticket-item-actions">
          <select class="pro-tk-leg-sel" data-tk-leg="${idx}" aria-label="Tipo do trecho deste bilhete">${legOpts(t.legType || "ida")}</select>
          <button type="button" class="icon-btn" data-tk-ren="${idx}" title="Renomear bilhete"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'/></svg></button>
          ${href ? `<button type="button" class="icon-btn" data-tk-view="${idx}" title="Visualizar bilhete"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z'/><circle cx='12' cy='12' r='3'/></svg></button>` : ""}
          ${href ? `<a class="icon-btn" href="${core.esc(href)}" download="${core.esc(t.fileName || "bilhete")}" target="_blank" rel="noopener" title="Baixar bilhete"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4'/><polyline points='7 10 12 15 17 10'/><line x1='12' y1='15' x2='12' y2='3'/></svg></a>` : ""}
          <button type="button" class="icon-btn" data-tk-del="${idx}" title="Remover bilhete"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
        </div>
      </div>`;
    }).join("");

    const aiReadBtn = $("#btnProCardAiReadAttachments");
    if (aiReadBtn) aiReadBtn.disabled = (proModalAttachments.length + proModalTickets.length) === 0;
    box.querySelectorAll("[data-tk-ren]").forEach(btn => {
      btn.onclick = () => {
        const i = parseInt(btn.dataset.tkRen, 10);
        const tk = proModalTickets[i];
        if (!tk) return;
        openRenameAttachmentModal({
          fileName: tk.fileName || "Bilhete",
          isLink: false,
          onConfirm: async nextName => {
            const oldName = tk.fileName;
            if (tk.id && window.FeriasApi?.renameAttachment) {
              try { await window.FeriasApi.renameAttachment(tk.id, nextName); } catch (err) {
                core.toast("" + (err.message || "Falha ao renomear bilhete."));
                return;
              }
            }
            tk.fileName = nextName;
            renderProModalTicketsList();
            if (editingProCardId) {
              await renameAttachmentOnCard(editingProCardId, {
                id: tk.id,
                oldFileName: oldName,
                isLink: false,
                newFileName: nextName
              });
            } else {
              core.toast(`Bilhete renomeado para "${nextName}"`);
            }
          }
        });
      };
    });
    box.querySelectorAll("[data-tk-leg]").forEach(sel => {
      sel.onchange = () => {
        const i = parseInt(sel.dataset.tkLeg, 10);
        if (proModalTickets[i]) proModalTickets[i].legType = sel.value || "ida";
      };
    });
    box.querySelectorAll("[data-tk-view]").forEach(btn => {
      btn.onclick = () => {
        const i = parseInt(btn.dataset.tkView, 10);
        const t = proModalTickets[i];
        if (!t) return;
        openProDocPreviewModal({
          fileName: t.fileName || "Bilhete",
          url: resolveDocHref(t),
          mimeType: t.mimeType || "",
          originLabel: `Viagem · ${(LEG_TYPE_META[t.legType] || LEG_TYPE_META.ida).label}`,
          cardId: editingProCardId || "",
          cardName: $("#pc-name")?.value || ""
        });
      };
    });
    box.querySelectorAll("[data-tk-del]").forEach(btn => {
      btn.onclick = () => {
        const i = parseInt(btn.dataset.tkDel, 10);
        const tk = proModalTickets[i];
        if (!confirm(`Excluir o bilhete "${tk?.fileName || "bilhete"}"?`)) return;
        proModalTickets.splice(i, 1);
        renderProModalTicketsList();
      };
    });
  }

  async function openGoogleWalletForSegment(seg, btnEl) {
    if (!seg) return;
    const noticeEl = $("#pc-walletSetupNotice");
    if (noticeEl) { noticeEl.hidden = true; noticeEl.innerHTML = ""; }
    const origHtml = btnEl ? btnEl.innerHTML : "";
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.innerHTML = `<span class="ai-spinner" aria-hidden="true"></span><span>Carteira</span>`;
    }
    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "") || window.innerWidth <= 768;
    // Em desktop, pré-abre guia em branco para evitar bloqueio de pop-up após await
    const preWin = !isMobile ? window.open("", "_blank") : null;
    try {
      const draftCard = {
        id: editingProCardId || proModalDraftId || "card",
        name: ($("#pc-name")?.value || "").trim(),
        start: $("#pc-start")?.value || "",
        end: $("#pc-end")?.value || "",
        location: ($("#pc-location")?.value || "").trim(),
        assignee: ($("#pc-assignee")?.value || "").trim(),
        travelDetails: { transport: $("#pc-travelTransport")?.value || "" }
      };
      const tripName = editingProTripRef?.data?.title || core.getState()?.title || "Ziza";
      const res = await window.FeriasApi.generateWalletSegmentLink(seg, draftCard, tripName);
      if (res && res.configured && res.saveUrl) {
        if (isMobile) {
          window.location.href = res.saveUrl;
        } else if (preWin && !preWin.closed) {
          preWin.location.href = res.saveUrl;
        } else {
          const w = window.open(res.saveUrl, "_blank", "noopener");
          if (!w) window.location.href = res.saveUrl;
        }
        core.toast("Abrindo trecho diretamente na Carteira do Google...");
        return;
      }
      if (preWin && !preWin.closed) preWin.close();
      if (noticeEl) {
        noticeEl.hidden = false;
        noticeEl.innerHTML = `
          <div>
            <strong><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z'/><line x1='12' y1='9' x2='12' y2='13'/><line x1='12' y1='17' x2='12.01' y2='17'/></svg> Google Wallet API ainda não configurada no servidor</strong>
            <div class="muted small">Para abrir trechos diretamente na Carteira do Google (sem baixar arquivos), configure o <b>Issuer ID</b> e a <b>Service Account</b> em <b>Parâmetros</b> ou no <code>.env</code> do servidor (<code>GOOGLE_WALLET_ISSUER_ID</code>, <code>GOOGLE_WALLET_CLIENT_EMAIL</code> e <code>GOOGLE_WALLET_PRIVATE_KEY</code>).</div>
          </div>
          <button type="button" class="btn primary small" id="btnProGoWalletParams"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='12' r='3'/><path d='M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z'/></svg> Configurar em Parâmetros</button>`;
        if ($("#btnProGoWalletParams", noticeEl)) {
          $("#btnProGoWalletParams", noticeEl).onclick = () => {
            $("#proCardModal")?.close();
            core?.switchProView?.("pro-params");
            setTimeout(() => $("#proWalletParamsPanel")?.scrollIntoView({ behavior: "smooth", block: "center" }), 140);
          };
        }
      }
      core.toast("Configure a Google Wallet API em Parâmetros para envio direto.");
    } catch (err) {
      if (preWin && !preWin.closed) preWin.close();
      core.toast("" + (err.message || "Falha ao abrir Carteira do Google."));
    } finally {
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.innerHTML = origHtml || `${GOOGLE_WALLET_ICON_SVG}<span>Carteira</span>`;
      }
    }
  }

  function renderProModalSegmentsList() {
    const box = $("#pc-segmentsList");
    const badge = $("#proSegmentsCountBadge");
    if (badge) {
      const n = proModalSegments.length;
      badge.textContent = `${n} ${n === 1 ? "trecho" : "trechos"}`;
    }
    if (!box) return;
    if (!proModalSegments.length) {
      box.innerHTML = `<div class="muted small" style="padding:2px 0">Nenhum trecho cadastrado. Envie bilhetes pela IA acima ou clique em <b>+ Adicionar Trecho</b>.</div>`;
      return;
    }
    const legOpts = cur => Object.entries(LEG_TYPE_META)
      .map(([k, v]) => `<option value="${k}" ${k === cur ? "selected" : ""}>${v.icon} ${v.label}</option>`)
      .join("");
    const trOpts = cur => ["", "Avião", "Ônibus", "Carro", "Outro"]
      .map(v => `<option value="${v}" ${v === cur ? "selected" : ""}>${v || "— Transporte —"}</option>`)
      .join("");

    box.innerHTML = proModalSegments.map((s, idx) => {
      const lm = LEG_TYPE_META[s.legType] || LEG_TYPE_META.ida;
      const isEditing = proEditingSegmentIdx === idx;
      const routeTxt = `${s.origin || "Origem"} → ${s.destination || "Destino"}`;
      const depTxt = s.departAt ? formatDateTimeShortBR(s.departAt, "") : "Sem horário";
      const arrTxt = s.arriveAt ? formatDateTimeShortBR(s.arriveAt, "") : "";
      const carrierTxt = [s.transport || "", s.carrier || "", s.flightNumber || ""].filter(Boolean).join(" · ");
      const metaBits = [
        `${depTxt}${arrTxt ? ` → ${arrTxt}` : ""}`,
        carrierTxt,
        s.locator ? `Loc: ${s.locator}` : "",
        s.seat ? `Assento: ${s.seat}` : "",
        s.passengerName ? `${s.passengerName}` : ""
      ].filter(Boolean);

      return `<div class="pro-seg-card${isEditing ? " is-editing" : ""}" data-seg-idx="${idx}">
        <div class="pro-seg-head">
          <div class="pro-seg-title-wrap">
            <span class="pro-seg-badge ${lm.cls}">${lm.icon} Trecho ${idx + 1} · ${core.esc(lm.label)}</span>
            <strong class="pro-seg-route">${core.esc(routeTxt)}</strong>
          </div>
          <div class="pro-seg-actions">
            <button type="button" class="btn pro-gwallet-btn small" data-seg-wallet="${idx}" title="Abrir diretamente este trecho na Carteira do Google">
              ${GOOGLE_WALLET_ICON_SVG}<span>Carteira</span>
            </button>
            <button type="button" class="icon-btn" data-seg-edit="${idx}" title="${isEditing ? "Concluir edição" : "Editar trecho"}">${isEditing ? "✓" : ""}</button>
            <button type="button" class="icon-btn" data-seg-del="${idx}" title="Remover trecho"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
          </div>
        </div>
        <div class="pro-seg-meta">${metaBits.map(b => `<span>${core.esc(b)}</span>`).join("")}</div>
        ${isEditing ? `
        <div class="pro-seg-editor">
          <div class="form-grid">
            <label>Tipo do Trecho
              <select data-seg-f="legType" data-seg-i="${idx}">${legOpts(s.legType || "ida")}</select>
            </label>
            <label>Transporte
              <select data-seg-f="transport" data-seg-i="${idx}">${trOpts(s.transport || "")}</select>
            </label>
            <label>Origem (ex: BSB - Brasília)
              <input type="text" data-seg-f="origin" data-seg-i="${idx}" value="${core.esc(s.origin || "")}" placeholder="Ex: BSB - Brasília">
            </label>
            <label>Destino (ex: GRU - São Paulo)
              <input type="text" data-seg-f="destination" data-seg-i="${idx}" value="${core.esc(s.destination || "")}" placeholder="Ex: GRU - São Paulo">
            </label>
            <label>Partida (Data/Hora)
              <input type="datetime-local" data-seg-f="departAt" data-seg-i="${idx}" value="${core.esc(s.departAt || "")}">
            </label>
            <label>Chegada (Data/Hora)
              <input type="datetime-local" data-seg-f="arriveAt" data-seg-i="${idx}" value="${core.esc(s.arriveAt || "")}">
            </label>
            <label>Companhia / Viação
              <input type="text" data-seg-f="carrier" data-seg-i="${idx}" value="${core.esc(s.carrier || "")}" placeholder="Ex: LATAM, GOL, Azul">
            </label>
            <label>Nº Voo / Linha
              <input type="text" data-seg-f="flightNumber" data-seg-i="${idx}" value="${core.esc(s.flightNumber || "")}" placeholder="Ex: LA3210">
            </label>
            <label>Localizador / PNR
              <input type="text" data-seg-f="locator" data-seg-i="${idx}" value="${core.esc(s.locator || "")}" placeholder="Ex: X9K4LP">
            </label>
            <label>Assento
              <input type="text" data-seg-f="seat" data-seg-i="${idx}" value="${core.esc(s.seat || "")}" placeholder="Ex: 12A">
            </label>
            <label class="span2">Passageiro (para a Carteira do Google)
              <input type="text" data-seg-f="passengerName" data-seg-i="${idx}" value="${core.esc(s.passengerName || "")}" placeholder="Nome no bilhete">
            </label>
          </div>
        </div>` : ""}
      </div>`;
    }).join("");

    box.querySelectorAll("[data-seg-wallet]").forEach(btn => {
      btn.onclick = () => {
        const i = parseInt(btn.dataset.segWallet, 10);
        if (proModalSegments[i]) openGoogleWalletForSegment(proModalSegments[i], btn);
      };
    });
    box.querySelectorAll("[data-seg-edit]").forEach(btn => {
      btn.onclick = () => {
        const i = parseInt(btn.dataset.segEdit, 10);
        proEditingSegmentIdx = (proEditingSegmentIdx === i) ? -1 : i;
        renderProModalSegmentsList();
      };
    });
    box.querySelectorAll("[data-seg-del]").forEach(btn => {
      btn.onclick = () => {
        const i = parseInt(btn.dataset.segDel, 10);
        const s = proModalSegments[i];
        if (!confirm(`Excluir o trecho "${s?.origin || "Origem"} → ${s?.destination || "Destino"}"?`)) return;
        proModalSegments.splice(i, 1);
        if (proEditingSegmentIdx === i) proEditingSegmentIdx = -1;
        else if (proEditingSegmentIdx > i) proEditingSegmentIdx--;
        renderProModalSegmentsList();
      };
    });
    box.querySelectorAll("[data-seg-f]").forEach(inp => {
      const syncField = () => {
        const i = parseInt(inp.dataset.segI, 10);
        const f = inp.dataset.segF;
        if (!proModalSegments[i]) return;
        proModalSegments[i][f] = (f === "departAt" || f === "arriveAt")
          ? sanitizeTravelDateTime(inp.value)
          : inp.value;
      };
      inp.oninput = syncField;
      inp.onchange = () => {
        syncField();
        if (inp.dataset.segF === "legType" || inp.dataset.segF === "origin" || inp.dataset.segF === "destination") {
          renderProModalSegmentsList();
        }
      };
    });
  }

  function setProTicketStatus(busy, msg = "", kind = "") {
    const el = $("#pc-ticketStatus");
    ["#btnProTicketsAiUpload", "#btnProTicketsOnlyUpload"].forEach(s => {
      if ($(s)) $(s).disabled = busy;
    });
    if (!el) return;
    if (!msg) { el.hidden = true; el.innerHTML = ""; return; }
    el.hidden = false;
    el.className = `modal-ai-status is-${kind || (busy ? "loading" : "ok")}`;
    el.innerHTML = `${busy ? `<span class="ai-spinner" aria-hidden="true"></span>` : ""}<span>${core.esc(msg)}</span>`;
  }

  function mergeAiTicketExtraction(aiRes, uploadedBatch) {
    if (!aiRes || typeof aiRes !== "object") return { addedSegments: 0, updatedFields: 0 };
    let addedSegments = 0;
    let updatedFields = 0;

    // 1. Classificar apenas os novos bilhetes deste lote (sem alterar bilhetes anteriores)
    const classList = Array.isArray(aiRes.ticketClassifications) ? aiRes.ticketClassifications : [];
    classList.forEach(cl => {
      const fIdx = Number(cl?.fileIndex);
      const targetTk = isFinite(fIdx) && uploadedBatch[fIdx] ? uploadedBatch[fIdx] : null;
      if (!targetTk) return;
      if (["ida", "conexao_ida", "volta", "conexao_volta", "outro"].includes(cl.legType)) {
        targetTk.legType = cl.legType;
      }
      if (cl.label && !targetTk.label) {
        targetTk.label = String(cl.label).trim().slice(0, 80);
      }
    });

    // 2. Mesclar trechos extraídos SEM apagar ou sobrescrever trechos existentes
    const newSegs = Array.isArray(aiRes.segments) ? aiRes.segments : [];
    let batchEarliestIda = "";
    let batchLatestVolta = "";
    let hasIdaInBatch = false;
    let hasVoltaInBatch = false;

    const normTok = s => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
    newSegs.forEach(raw => {
      if (!raw || typeof raw !== "object") return;
      const legType = ["ida", "conexao_ida", "volta", "conexao_volta", "outro"].includes(raw.legType) ? raw.legType : "ida";
      const fIdx = Number(raw.fileIndex);
      const linkedTk = (isFinite(fIdx) && uploadedBatch[fIdx]) ? uploadedBatch[fIdx] : (uploadedBatch[0] || null);
      const seg = {
        id: core.uid(),
        legType,
        origin: String(raw.origin || "").trim(),
        destination: String(raw.destination || "").trim(),
        departAt: sanitizeTravelDateTime(raw.departAt),
        arriveAt: sanitizeTravelDateTime(raw.arriveAt),
        carrier: String(raw.carrier || "").trim(),
        flightNumber: String(raw.flightNumber || "").trim(),
        locator: String(raw.locator || "").trim().toUpperCase(),
        seat: String(raw.seat || "").trim().toUpperCase(),
        terminal: String(raw.terminal || "").trim(),
        gate: String(raw.gate || "").trim(),
        transport: ["Avião", "Ônibus", "Carro", "Outro"].includes(raw.transport)
          ? raw.transport
          : (["Avião", "Ônibus", "Carro", "Outro"].includes(aiRes.transport) ? aiRes.transport : ""),
        passengerName: String(raw.passengerName || "").trim(),
        barcodeValue: String(raw.barcodeValue || "").trim(),
        barcodeType: String(raw.barcodeType || "QR_CODE").trim(),
        ticketId: linkedTk?.id || "",
        notes: String(raw.notes || "").trim()
      };
      if (!seg.origin && !seg.destination && !seg.departAt && !seg.flightNumber && !seg.locator) return;

      if (linkedTk && !linkedTk.label && (seg.origin || seg.destination)) {
        linkedTk.label = `${(LEG_TYPE_META[legType] || LEG_TYPE_META.ida).label}: ${seg.origin || "?"} → ${seg.destination || "?"}`;
        linkedTk.legType = legType;
      }

      if (legType === "ida" || legType === "conexao_ida") {
        hasIdaInBatch = true;
        if (seg.departAt && (!batchEarliestIda || seg.departAt < batchEarliestIda)) {
          batchEarliestIda = seg.departAt;
        }
      } else if (legType === "volta" || legType === "conexao_volta") {
        hasVoltaInBatch = true;
        const endRef = seg.arriveAt || seg.departAt;
        if (endRef && (!batchLatestVolta || endRef > batchLatestVolta)) {
          batchLatestVolta = endRef;
        }
      }

      // Deduplicação inteligente: se já existe trecho idêntico, apenas preenche lacunas vazias sem sobrescrever
      const existing = proModalSegments.find(ex =>
        normTok(ex.origin) === normTok(seg.origin) &&
        normTok(ex.destination) === normTok(seg.destination) &&
        (
          (ex.departAt && seg.departAt && ex.departAt.slice(0, 10) === seg.departAt.slice(0, 10)) ||
          (ex.flightNumber && seg.flightNumber && normTok(ex.flightNumber) === normTok(seg.flightNumber))
        )
      );
      if (existing) {
        ["departAt", "arriveAt", "carrier", "flightNumber", "locator", "seat", "terminal", "gate", "transport", "passengerName", "barcodeValue", "notes"].forEach(k => {
          if (!existing[k] && seg[k]) {
            existing[k] = seg[k];
            updatedFields++;
          }
        });
      } else {
        proModalSegments.push(seg);
        addedSegments++;
      }
    });

    // Ordenar trechos cronologicamente (preservando trechos sem data no fim)
    proModalSegments.sort((a, b) => String(a.departAt || "9999-99-99").localeCompare(String(b.departAt || "9999-99-99")));

    // 3. Atualizar SOMENTE a ponta correspondente (Ida ou Volta) — NUNCA sobrescrever a ponta oposta!
    const defs = computeDefaultTravelDates($("#pc-start")?.value, $("#pc-end")?.value);
    if (hasIdaInBatch && batchEarliestIda) {
      if ($("#pc-assigneeTravels") && !$("#pc-assigneeTravels").checked && !proModalExtraAssignees.some(r => r.travels)) {
        $("#pc-assigneeTravels").checked = true;
      }
      const startInp = $("#pc-primaryTravelStart");
      if (startInp && $("#pc-assigneeTravels")?.checked) {
        const cur = sanitizeTravelDateTime(startInp.value);
        if (!cur || cur === defs.travelStart || batchEarliestIda < cur) {
          startInp.value = batchEarliestIda;
          updatedFields++;
        }
      }
      proModalExtraAssignees.forEach(r => {
        if (r.travels && (!r.travelStart || r.travelStart === defs.travelStart)) {
          r.travelStart = batchEarliestIda;
        }
      });
    }
    if (hasVoltaInBatch && batchLatestVolta) {
      if ($("#pc-assigneeTravels") && !$("#pc-assigneeTravels").checked && !proModalExtraAssignees.some(r => r.travels)) {
        $("#pc-assigneeTravels").checked = true;
      }
      const endInp = $("#pc-primaryTravelEnd");
      if (endInp && $("#pc-assigneeTravels")?.checked) {
        const cur = sanitizeTravelDateTime(endInp.value);
        if (!cur || cur === defs.travelEnd || batchLatestVolta > cur) {
          endInp.value = batchLatestVolta;
          updatedFields++;
        }
      }
      proModalExtraAssignees.forEach(r => {
        if (r.travels && (!r.travelEnd || r.travelEnd === defs.travelEnd)) {
          r.travelEnd = batchLatestVolta;
        }
      });
    }

    // 4. Transporte: preenche apenas se ainda vazio
    const trSel = $("#pc-travelTransport");
    if (trSel && !trSel.value && ["Avião", "Ônibus", "Carro", "Outro"].includes(aiRes.transport)) {
      trSel.value = aiRes.transport;
      updatedFields++;
    }

    // 5. Custo financeiro: se vazio preenche; se já preenchido preserva o existente e anota o novo valor
    const newCost = Number(aiRes.costAmount) || 0;
    if (newCost > 0) {
      const curHasCost = $("#pc-travelHasCost")?.value === "yes";
      const curCost = parseFloat($("#pc-travelCostAmount")?.value || "0") || 0;
      if (!curHasCost || curCost <= 0) {
        if ($("#pc-travelHasCost")) $("#pc-travelHasCost").value = "yes";
        if ($("#pc-travelCostWrap")) $("#pc-travelCostWrap").hidden = false;
        if ($("#pc-travelCostAmount")) $("#pc-travelCostAmount").value = String(newCost);
        updatedFields++;
      } else if (Math.abs(newCost - curCost) > 0.01) {
        const tn = $("#pc-travelNotes");
        const costNote = `Valor adicional detectado no bilhete: ${core.money(newCost)}`;
        if (tn && !tn.value.includes(costNote)) {
          tn.value = tn.value.trim() ? `${tn.value.trim()}\n${costNote}` : costNote;
        }
      }
    }

    // 6. Observações: mescla acrescentando linhas inéditas (jamais apaga o que já estava escrito)
    if (aiRes.notes && String(aiRes.notes).trim()) {
      const tn = $("#pc-travelNotes");
      const cleanNote = String(aiRes.notes).trim();
      if (tn && !tn.value.toLowerCase().includes(cleanNote.toLowerCase())) {
        tn.value = tn.value.trim() ? `${tn.value.trim()}\n${cleanNote}` : cleanNote;
        updatedFields++;
      }
    }

    return { addedSegments, updatedFields };
  }

  async function handleProTicketsUpload(fileList, useAi = true) {
    const files = [...(fileList || [])].filter(Boolean);
    if (!files.length) return;
    const tTripId = (!$("#pc-targetTripWrap")?.hidden && $("#pc-targetTrip")?.value)
      ? $("#pc-targetTrip").value
      : (editingProTripRef?.id || core.getActiveTrip()?.id || "local");
    setProTicketStatus(
      true,
      useAi
        ? `Enviando ${files.length} bilhete(s) e analisando trechos com IA (modo incremental)...`
        : `Enviando ${files.length} bilhete(s)...`,
      "loading"
    );
    const uploadedBatch = [];
    const nowIso = new Date().toISOString();
    try {
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        let rec;
        if (window.FeriasApi?.uploadAttachment) {
          try {
            const up = await window.FeriasApi.uploadAttachment(tTripId, proModalDraftId, f);
            rec = {
              id: up.id,
              fileName: up.fileName || f.name,
              url: up.url || "",
              mimeType: f.type || up.mimeType || "",
              size: f.size || up.size || 0,
              uploadedAt: up.uploadedAt || nowIso,
              legType: proModalTickets.length ? "volta" : "ida",
              label: ""
            };
          } catch {
            rec = {
              id: core.uid(),
              fileName: f.name,
              url: "",
              mimeType: f.type || "",
              size: f.size || 0,
              uploadedAt: nowIso,
              legType: proModalTickets.length ? "volta" : "ida",
              label: ""
            };
          }
        } else {
          rec = {
            id: core.uid(),
            fileName: f.name,
            url: "",
            mimeType: f.type || "",
            size: f.size || 0,
            uploadedAt: nowIso,
            legType: proModalTickets.length ? "volta" : "ida",
            label: ""
          };
        }
        proModalTickets.push(rec);
        uploadedBatch.push(rec);
      }
      renderProModalTicketsList();

      if (useAi && window.FeriasApi?.aiAnalyzeTickets && core.fileToBase64Obj) {
        try {
          const mediaArr = [];
          const fileNames = [];
          for (const f of files.slice(0, 8)) {
            mediaArr.push(await core.fileToBase64Obj(f));
            fileNames.push(f.name);
          }
          const aiRes = await window.FeriasApi.aiAnalyzeTickets({
            baseDate: core.fmtISO(new Date()),
            media: mediaArr,
            fileNames,
            existingContext: {
              segments: proModalSegments,
              eventStart: $("#pc-start")?.value || "",
              eventEnd: $("#pc-end")?.value || "",
              location: ($("#pc-location")?.value || "").trim()
            }
          });
          const merged = mergeAiTicketExtraction(aiRes, uploadedBatch);
          renderProModalTicketsList();
          renderProModalSegmentsList();
          renderProModalExtraAssignees();
          updateProModalTravelFinancePreview();
          const msg = merged.addedSegments > 0
            ? `${files.length} bilhete(s) anexado(s) e ${merged.addedSegments} novo(s) trecho(s) mesclado(s) sem sobrescrever dados anteriores!`
            : `${files.length} bilhete(s) anexado(s) e analisado(s) pela IA (dados anteriores preservados)!`;
          setProTicketStatus(false, msg, "ok");
          return;
        } catch (aiErr) {
          setProTicketStatus(false, `${files.length} bilhete(s) anexado(s)! (IA indisponível: ${aiErr?.message || "adicione os trechos manualmente"})`, "ok");
          return;
        }
      }
      setProTicketStatus(false, `${files.length} bilhete(s) anexado(s) à lista!`, "ok");
    } catch (err) {
      setProTicketStatus(false, "" + (err.message || err), "error");
    }
  }

  function updateProModalTravelFinancePreview() {
    const box = $("#pc-travelFinanceBox");
    const detailsBox = $("#pc-travelDetailsBox");
    const primaryDatesRow = $("#pc-primaryTravelDatesRow");
    if (!box) return;
    const primaryName = ($("#pc-assignee")?.value || "").trim();
    const primaryTravels = Boolean($("#pc-assigneeTravels")?.checked);
    const primaryModeSel = $("#pc-primaryTravelMode");
    const extraTravelers = proModalExtraAssignees.filter(r => r.name && r.travels);
    const hasAnyTraveler = primaryTravels || proModalExtraAssignees.some(r => r.travels);
    const totalTravelersCount = (primaryName && primaryTravels ? 1 : 0) + extraTravelers.length;

    let startVal = $("#pc-start")?.value || "";
    let endVal = $("#pc-end")?.value || "";
    if (!startVal && endVal) startVal = endVal;
    if (startVal && !endVal) endVal = startVal;
    if (startVal && endVal < startVal) endVal = startVal;

    if (primaryDatesRow) {
      primaryDatesRow.hidden = !primaryTravels;
      if (primaryTravels) {
        const defs = computeDefaultTravelDates(startVal, endVal);
        if ($("#pc-primaryTravelStart") && !$("#pc-primaryTravelStart").value && defs.travelStart) {
          $("#pc-primaryTravelStart").value = defs.travelStart;
        }
        if ($("#pc-primaryTravelEnd") && !$("#pc-primaryTravelEnd").value && defs.travelEnd) {
          $("#pc-primaryTravelEnd").value = defs.travelEnd;
        }
      }
    }

    if (primaryModeSel) {
      primaryModeSel.hidden = !(primaryTravels && totalTravelersCount > 1);
    }

    box.hidden = !hasAnyTraveler;
    if (detailsBox) detailsBox.hidden = false;
    if (!hasAnyTraveler) return;

    const cfg = getTravelFinanceConfig(editingProTripRef?.data || null);

    const draftCard = {
      start: startVal,
      end: endVal,
      location: ($("#pc-location")?.value || "").trim(),
      travelFinanceMode: sanitizeTravelMode($("#pc-travelFinanceMode")?.value) || "diaria",
      travelFreeLodging: Boolean($("#pc-travelFreeLodging")?.checked)
    };

    const tierInfo = classifyLocationTier(getCardTravelLocationSafe({ location: draftCard.location, travelDetails: { segments: Array.isArray(proModalSegments) ? proModalSegments : [] } }), cfg);
    const tierBadge = $("#pc-travelFinanceTierBadge");
    if (tierBadge) {
      tierBadge.textContent = draftCard.location
        ? `${tierInfo.label} (${tierInfo.desc})`
        : "Informe o Local para classificar a Faixa";
    }

    const previewEl = $("#pc-travelFinancePreview");
    if (!previewEl) return;

    const participants = [];
    if (primaryName && primaryTravels) {
      participants.push({
        name: primaryName,
        travels: true,
        travelMode: sanitizeTravelMode(primaryModeSel?.value),
        travelStart: sanitizeTravelDateTime($("#pc-primaryTravelStart")?.value),
        travelEnd: sanitizeTravelDateTime($("#pc-primaryTravelEnd")?.value)
      });
    }
    proModalExtraAssignees.forEach(r => {
      if (r.name && r.travels) {
        // Trechos adicionais do mesmo responsável aparecem como linhas próprias (regra única de trechos)
        pushAssigneeLegLocal(participants, {
          name: r.name,
          travels: true,
          travelMode: r.travelMode,
          travelStart: r.travelStart,
          travelEnd: r.travelEnd
        });
      }
    });

    if (!participants.length) {
      previewEl.innerHTML = `<span class="muted small">Selecione ao menos um responsável para calcular a estimativa financeira.</span>`;
      return;
    }

    const modeLabels = { diaria: "Diária", grat_rep: "Grat. Rep.", comissionamento: "Comissionamento" };
    let grandSum = 0;
    const rowsHtml = participants.map(pt => {
      const f = computePersonTravelFinance(draftCard, pt.name, pt, cfg);
      grandSum += f.effectiveTotal;
      const rankTxt = f.rank ? `${core.esc(f.rankAbbrev)} (Círc. ${core.esc(f.rank.circle)})` : `<span style="color:var(--event)"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z'/><line x1='12' y1='9' x2='12' y2='13'/><line x1='12' y1='17' x2='12.01' y2='17'/></svg> Posto não vinculado em Parâmetros</span>`;
      const dtSpanTxt = (f.idaDt || f.start) ? ` · ${formatDateTimeShortBR(f.idaDt, f.start)} ➔ ${formatDateTimeShortBR(f.voltaDt, f.end)}` : "";
      let valHtml = "";
      if (f.activeMode === "diaria") {
        valHtml = `<strong style="color:var(--ok)">${core.money(f.diariaTotal)}</strong> <small class="muted">(${core.num(f.diariasQty, 1)} diár.${f.freeLodging ? " · 50%" : ""})</small>`;
      } else if (f.activeMode === "grat_rep") {
        valHtml = `<strong class="pro-grat-val">${core.money(f.gratLiquida)}</strong> <small class="muted">(Líq. · Bruto ${core.money(f.gratBruta)} · ${f.diasFora}d)</small>`;
      } else {
        valHtml = `<strong class="muted">R$ 0,00</strong> <small class="muted">(Comissionamento)</small>`;
      }
      return `<div class="pro-tf-prev-row">
        <div style="min-width:0">
          <b>${core.esc(pt.name)}</b> <span class="pill" style="font-size:0.65rem;padding:1px 6px">${modeLabels[f.activeMode]}</span>
          <div class="muted small">${rankTxt}${core.esc(dtSpanTxt)}</div>
        </div>
        <div style="text-align:right;white-space:nowrap">${valHtml}</div>
      </div>`;
    }).join("");

    previewEl.innerHTML = `
      ${rowsHtml}
      ${participants.length > 1 ? `<div class="pro-tf-prev-total"><span>Total estimado do cartão</span><strong>${core.money(grandSum)}</strong></div>` : ""}`;
  }

  function renderProModalExtraAssignees() {
    const box = $("#pc-extraAssigneesList");
    if (!box) return;
    const allList = getAllProAssignees();
    if (!proModalExtraAssignees.length) {
      box.innerHTML = "";
      updateProModalTravelFinancePreview();
      return;
    }
    const defs = computeDefaultTravelDates($("#pc-start")?.value, $("#pc-end")?.value);
    box.innerHTML = proModalExtraAssignees.map((row, idx) => {
      const items = [...allList];
      if (row.name && !items.some(x => x.toLowerCase() === row.name.toLowerCase())) items.push(row.name);
      const opts = `<option value="">— Selecionar responsável —</option>`
        + items.map(a => `<option value="${core.esc(a)}" ${a.toLowerCase() === String(row.name || "").toLowerCase() ? "selected" : ""}>${core.esc(a)}</option>`).join("");
      const modeVal = sanitizeTravelMode(row.travelMode);
      if (row.travels) {
        if (!row.travelStart && defs.travelStart) row.travelStart = defs.travelStart;
        if (!row.travelEnd && defs.travelEnd) row.travelEnd = defs.travelEnd;
      }
      const tsVal = sanitizeTravelDateTime(row.travelStart);
      const teVal = sanitizeTravelDateTime(row.travelEnd);
      return `<div class="pro-extra-assignee-block" data-ex-asg-idx="${idx}">
        <div class="pro-extra-assignee-row">
          <select data-ex-asg-sel="${idx}" aria-label="Responsável adicional">${opts}</select>
          <label class="pro-travel-chk-label" title="Marque se este responsável viaja nesta tarefa">
            <input type="checkbox" data-ex-asg-trv="${idx}" ${row.travels ? "checked" : ""}>
            <span><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z'/></svg> Viaja</span>
          </label>
          <select class="pro-asg-mode-sel" data-ex-asg-mode="${idx}" aria-label="Modalidade individual" title="Modalidade individual (opcional)" ${row.travels ? "" : "hidden"}>
            <option value="" ${!modeVal ? "selected" : ""}>Padrão</option>
            <option value="diaria" ${modeVal === "diaria" ? "selected" : ""}>Diária</option>
            <option value="grat_rep" ${modeVal === "grat_rep" ? "selected" : ""}>Grat. Rep.</option>
            <option value="comissionamento" ${modeVal === "comissionamento" ? "selected" : ""}>Comiss.</option>
          </select>
          <button type="button" class="icon-btn" data-ex-asg-del="${idx}" title="Remover responsável deste cartão"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
        </div>
        ${row.travels ? `<div class="pro-asg-travel-dates">
          <label>
            <span>Saída (Ida)</span>
            <input type="datetime-local" data-ex-asg-tstart="${idx}" value="${core.esc(tsVal)}" aria-label="Saída do responsável adicional">
          </label>
          <label>
            <span>Regresso (Volta)</span>
            <input type="datetime-local" data-ex-asg-tend="${idx}" value="${core.esc(teVal)}" aria-label="Regresso do responsável adicional">
          </label>
        </div>` : ""}
      </div>`;
    }).join("");

    box.querySelectorAll("[data-ex-asg-sel]").forEach(sel => {
      sel.onchange = () => {
        const i = parseInt(sel.dataset.exAsgSel, 10);
        if (proModalExtraAssignees[i]) proModalExtraAssignees[i].name = sel.value;
        updateProModalTravelFinancePreview();
      };
    });
    box.querySelectorAll("[data-ex-asg-trv]").forEach(chk => {
      chk.onchange = () => {
        const i = parseInt(chk.dataset.exAsgTrv, 10);
        if (proModalExtraAssignees[i]) {
          proModalExtraAssignees[i].travels = chk.checked;
          if (chk.checked) {
            const d = computeDefaultTravelDates($("#pc-start")?.value, $("#pc-end")?.value);
            if (!proModalExtraAssignees[i].travelStart && d.travelStart) proModalExtraAssignees[i].travelStart = d.travelStart;
            if (!proModalExtraAssignees[i].travelEnd && d.travelEnd) proModalExtraAssignees[i].travelEnd = d.travelEnd;
          }
        }
        renderProModalExtraAssignees();
      };
    });
    box.querySelectorAll("[data-ex-asg-mode]").forEach(sel => {
      sel.onchange = () => {
        const i = parseInt(sel.dataset.exAsgMode, 10);
        if (proModalExtraAssignees[i]) proModalExtraAssignees[i].travelMode = sanitizeTravelMode(sel.value);
        updateProModalTravelFinancePreview();
      };
    });
    box.querySelectorAll("[data-ex-asg-tstart]").forEach(inp => {
      inp.onchange = () => {
        const i = parseInt(inp.dataset.exAsgTstart, 10);
        if (proModalExtraAssignees[i]) proModalExtraAssignees[i].travelStart = sanitizeTravelDateTime(inp.value);
        updateProModalTravelFinancePreview();
      };
    });
    box.querySelectorAll("[data-ex-asg-tend]").forEach(inp => {
      inp.onchange = () => {
        const i = parseInt(inp.dataset.exAsgTend, 10);
        if (proModalExtraAssignees[i]) proModalExtraAssignees[i].travelEnd = sanitizeTravelDateTime(inp.value);
        updateProModalTravelFinancePreview();
      };
    });
    box.querySelectorAll("[data-ex-asg-del]").forEach(btn => {
      btn.onclick = () => {
        const i = parseInt(btn.dataset.exAsgDel, 10);
        const nm = proModalExtraAssignees[i]?.name || "este responsável";
        if (!confirm(`Remover "${nm}" deste cartão?`)) return;
        proModalExtraAssignees.splice(i, 1);
        renderProModalExtraAssignees();
      };
    });
    updateProModalTravelFinancePreview();
  }

  function ensureProLocationAutocomplete() {
    const inp = $("#pc-location");
    const listEl = $("#ac-pro-location");
    if (!inp || !listEl || proLocationAcCtrl) return;
    if (window.FeriasMaps?.attachAutocomplete) {
      proLocationAcCtrl = window.FeriasMaps.attachAutocomplete(inp, listEl, (place, display) => {
        if (display) inp.value = display;
        const loc = place?.location;
        const lat = typeof loc?.lat === "function" ? loc.lat() : Number(loc?.lat);
        const lng = typeof loc?.lng === "function" ? loc.lng() : Number(loc?.lng);
        if (isFinite(lat) && isFinite(lng)) {
          proModalLocationLat = lat;
          proModalLocationLng = lng;
        } else {
          proModalLocationLat = null;
          proModalLocationLng = null;
        }
      });
    }
    inp.addEventListener("change", async () => {
      const val = inp.value.trim();
      if (!val) {
        proModalLocationLat = null;
        proModalLocationLng = null;
        return;
      }
      if (window.FeriasMaps?.resolvePlaceStandard) {
        const std = await window.FeriasMaps.resolvePlaceStandard(val);
        if (std) {
          if (std.formatted) inp.value = std.formatted;
          if (isFinite(std.lat) && isFinite(std.lng)) {
            proModalLocationLat = std.lat;
            proModalLocationLng = std.lng;
          }
        }
      }
    });
  }

  function openProCardModal(idOrOpts) {
    ensureProLocationAutocomplete();
    const opts = (idOrOpts && typeof idOrOpts === "object") ? idOrOpts : null;
    const id = typeof idOrOpts === "string" ? idOrOpts : null;
    const ctx = id ? findProCardContext(id) : null;
    const a = ctx?.activity || null;
    editingProTripRef = ctx?.trip || core.getActiveTrip();
    editingProCardId = a ? a.id : null;
    window.MyPlanOpenCardId = editingProCardId || ""; // v167: a IA "Ziza" sabe qual cartão está aberto
    proModalDraftId = a ? a.id : core.uid();
    proModalTempUploadIds = [];
    proModalSaved = false;
    if ($("#pc-aiReadStatus")) { $("#pc-aiReadStatus").hidden = true; $("#pc-aiReadStatus").innerHTML = ""; }

    const curMode = "professional";
    const targetModeSel = $("#pc-targetMode");
    const targetTripWrap = $("#pc-targetTripWrap");
    const targetTripSel = $("#pc-targetTrip");
    if (targetModeSel) {
      targetModeSel.value = curMode;
      targetModeSel.onchange = () => {
        const chosenMode = targetModeSel.value || curMode;
        if (targetTripSel && core.populateEventSelect) {
          core.populateEventSelect(targetTripSel, chosenMode, chosenMode === curMode ? (editingProTripRef?.id || core.getActiveTrip()?.id || "") : "");
        }
      };
    }
    if (targetTripWrap && targetTripSel) {
      if (core.populateEventSelect) {
        core.populateEventSelect(targetTripSel, curMode, editingProTripRef?.id || core.getActiveTrip()?.id || "");
      }
      targetTripWrap.hidden = false;
    }

    populateProTypeSelect(editingProTripRef?.data || null);
    const cols = editingProTripRef?.data?.columns || getMergedColumns();
    populateProColumnSelect(editingProTripRef?.data || null);

    // Valores padrão ao criar novo cartão: Lista = "Assuntos", Tipo = "Tarefa"
    const allTypesForCard = getAllProTypes(editingProTripRef?.data || null);
    const defaultTypeKey = Object.keys(allTypesForCard).find(k => k.toLowerCase() === "tarefa") || Object.keys(allTypesForCard)[0] || "Tarefa";
    const rawInitType = a ? a.type : (opts?.type || defaultTypeKey);
    const initType = getProTypeInfo(rawInitType, editingProTripRef?.data || null).id;
    const tInfo = getProTypeInfo(initType, editingProTripRef?.data || null);
    const initFinDir = a ? a.finDirection : (opts?.finDirection || tInfo.defaultFin || "none");
    const defaultAssuntosCol = cols.find(c => String(c.title || "").trim().toLowerCase() === "assuntos" || c.id === "assuntos") || cols[0];

    $("#proCardModalTitle").textContent = a ? `Editar Cartão` : "Novo Cartão Profissional";
    $("#pc-name").value = a ? a.name : "";
    $("#pc-notes").value = a ? (a.notes || "") : "";
    $("#pc-column").value = a ? (a.columnId ?? "") : (opts && "columnId" in opts ? opts.columnId : (defaultAssuntosCol?.id || ""));
    $("#pc-type").value = initType;
    updateProModalTypePreview();
    $("#pc-start").value = a ? (a.start || "") : (opts && "start" in opts ? (opts.start || "") : "");
    $("#pc-end").value = a ? (a.end || a.start || "") : (opts && "end" in opts ? (opts.end || "") : (opts?.start || ""));
    $("#pc-startTime").value = a ? (a.startTime || "") : "";
    $("#pc-endTime").value = a ? (a.endTime || "") : "";
    $("#pc-priority").value = a ? (a.priority || "Média") : "Média";
    if ($("#pc-itemsOnly")) $("#pc-itemsOnly").checked = Boolean(a && a.itemsOnly);
    const prog = a ? (Number(a.progress) || 0) : 0;
    $("#pc-progress").value = String(prog);
    if ($("#pc-progressVal")) $("#pc-progressVal").textContent = `${prog}%`;
    const cardParams = editingProTripRef?.data?.params || core.getState()?.params;
    proModalCompleted = a ? isCardDone(a, cols, cardParams) : false;
    proModalPrevColId = a ? (a.prevColumnId || a.columnId || "") : (opts?.columnId || cols[0]?.id || "todo");
    proModalPrevProg = a ? (Number(a.prevProgress) < 100 ? Number(a.prevProgress) : (prog < 100 ? prog : 0)) : 0;
    updateProModalDoneBtn();
    $("#pc-client").value = a ? (a.client || "") : (core.getState().params?.clientDefault || "");
    const existingAsgList = a ? getCardAssigneeLegs(a) : [];
    const primaryAsg = existingAsgList[0] || {
      name: a?.assignee || "",
      travels: Boolean(a?.assigneeTravels),
      travelMode: sanitizeTravelMode(a?.assigneeTravelMode),
      travelStart: sanitizeTravelDateTime(a?.assigneeTravelStart),
      travelEnd: sanitizeTravelDateTime(a?.assigneeTravelEnd)
    };
    populateProAssigneeSelect(primaryAsg.name, editingProTripRef?.data || null);
    if ($("#pc-assigneeTravels")) $("#pc-assigneeTravels").checked = Boolean(primaryAsg.travels);
    if ($("#pc-primaryTravelMode")) $("#pc-primaryTravelMode").value = sanitizeTravelMode(primaryAsg.travelMode);
    if ($("#pc-primaryTravelStart")) $("#pc-primaryTravelStart").value = sanitizeTravelDateTime(primaryAsg.travelStart);
    if ($("#pc-primaryTravelEnd")) $("#pc-primaryTravelEnd").value = sanitizeTravelDateTime(primaryAsg.travelEnd);
    if ($("#pc-travelFinanceMode")) $("#pc-travelFinanceMode").value = sanitizeTravelMode(a?.travelFinanceMode) || "diaria";
    if ($("#pc-travelFreeLodging")) $("#pc-travelFreeLodging").checked = Boolean(a?.travelFreeLodging);
    proModalExtraAssignees = existingAsgList.slice(1).map(e => ({
      name: e.name,
      travels: Boolean(e.travels),
      travelMode: sanitizeTravelMode(e.travelMode),
      travelStart: sanitizeTravelDateTime(e.travelStart),
      travelEnd: sanitizeTravelDateTime(e.travelEnd)
    }));

    // Detalhes da Viagem (opcionais — múltiplos bilhetes + trechos + Google Wallet)
    const td = (a && a.travelDetails && typeof a.travelDetails === "object") ? a.travelDetails : {};
    proModalTickets = Array.isArray(td.tickets)
      ? td.tickets.map(t => ({ ...t }))
      : (td.ticketFile && typeof td.ticketFile === "object" ? [{ ...td.ticketFile, legType: td.ticketFile.legType || "ida" }] : []);
    proModalSegments = Array.isArray(td.segments) ? td.segments.map(s => ({ ...s })) : [];
    proEditingSegmentIdx = -1;
    if ($("#pc-travelTransport")) $("#pc-travelTransport").value = td.transport || "";
    if ($("#pc-travelHasCost")) $("#pc-travelHasCost").value = td.hasCost ? "yes" : "no";
    if ($("#pc-travelCostWrap")) $("#pc-travelCostWrap").hidden = !td.hasCost;
    if ($("#pc-travelCostAmount")) $("#pc-travelCostAmount").value = Number(td.costAmount) > 0 ? String(td.costAmount) : "";
    if ($("#pc-travelNotes")) $("#pc-travelNotes").value = td.notes || "";
    if ($("#pc-walletSetupNotice")) { $("#pc-walletSetupNotice").hidden = true; $("#pc-walletSetupNotice").innerHTML = ""; }
    setProTicketStatus(false, "");
    renderProModalTicketsList();
    renderProModalSegmentsList();
    if ($("#pc-travelDetailsBox")) {
      $("#pc-travelDetailsBox").open = Boolean(proModalTickets.length || proModalSegments.length || td.transport || td.hasCost || td.notes);
    }

    $("#pc-location").value = a ? (a.location || "") : "";
    if ($("#pc-meetingLink")) $("#pc-meetingLink").value = a ? (a.meetingLink || "") : "";
    proModalLocationLat = (a && a.locationLat != null && isFinite(Number(a.locationLat))) ? Number(a.locationLat) : null;
    proModalLocationLng = (a && a.locationLng != null && isFinite(Number(a.locationLng))) ? Number(a.locationLng) : null;
    renderProModalExtraAssignees();
    if (proLocationAcCtrl) proLocationAcCtrl.clearSelected();
    if ($("#pc-attachLoading")) $("#pc-attachLoading").hidden = true;

    $("#pc-finDirection").value = initFinDir;
    $("#pc-amount").value = a && a.amount > 0 ? a.amount : "";
    $("#pc-actualAmount").value = a && a.actualAmount > 0 ? a.actualAmount : "";
    $("#pc-finStatus").value = a ? (a.finStatus || "Previsto") : "Previsto";
    $("#pc-finDueDate").value = a ? (a.finDueDate || a.end || a.start || "") : (opts?.start || "");
    toggleProFinFields();

    proModalSubtasks = a ? core.clone(a.subtasks || []) : [];
    proModalLinkedRelease = [];
    renderProLinkedBanner(a);
    proModalAttachments = a ? core.clone(a.attachments || []) : [];
    proModalLabels = a ? [...(a.labels || [])] : [];
    proModalCoverColor = a ? (a.coverColor || "") : "";
    proModalDraftTags = a && Array.isArray(a.tags) ? [...a.tags] : [];

    renderProModalSubtasks();
    if (!window._proActionsLogCtrl && window.MyPlanActionsLog?.createController) {
      window._proActionsLogCtrl = window.MyPlanActionsLog.createController({
        hostId: "pc-actionsLogBox",
        getTripId: () => editingProTripRef?.id || core.getActiveTrip?.()?.id || "",
        getCardId: () => editingProCardId || proModalDraftId || "",
        onChange: (nextEntries) => {
          if (editingProCardId) {
            const ctx = findProCardContext(editingProCardId);
            if (ctx?.activity) {
              ctx.activity.actionsLog = nextEntries;
              core.save(null, { silent: true });
            }
          }
        }
      });
    }
    window._proActionsLogCtrl?.setEntries(a?.actionsLog || []);
    proPendingOpenAfterSave = "";
    proPendingBizagiAfterSave = null;
    proPendingMindmapAfterSave = false;
    ensureProCardRelCtrl()?.setRelatedIds(a?.relatedCardIds || []);
    renderProModalAttachments();
    renderProModalCoverAndLabels();
    refreshProModalTagsSelector(proModalDraftTags);
    if (window.MyPlanMinutes?.renderCardMinutesList) {
      window.MyPlanMinutes.renderCardMinutesList(a ? a.id : "", $("#pc-minutesList"));
    }

    if ($("#proCalRemLabel")) $("#proCalRemLabel").textContent = core.getState().params?.calendarReminderTime || "09:00";
    if ($("#btnProCardDelete")) $("#btnProCardDelete").style.visibility = a ? "visible" : "hidden";
    if ($("#btnProCardPresentation")) $("#btnProCardPresentation").hidden = !a;
    updateProCardBizagiButtons(a);
    const archBtn = $("#btnProCardArchive");
    if (archBtn) {
      archBtn.hidden = !a;
      if (a) {
        archBtn.textContent = a.archived ? "Desarquivar Cartão" : "Arquivar Cartão";
        archBtn.title = a.archived ? "Restaurar este cartão para as visualizações normais" : "Arquivar cartão sem excluir seus dados";
      }
    }
    if ($("#btnProCardDuplicate")) $("#btnProCardDuplicate").hidden = !a;
    if ($("#btnProHeadCal")) $("#btnProHeadCal").hidden = !a;
    if ($("#btnProHeadWallet")) $("#btnProHeadWallet").hidden = !a;
    if (a && core.prefetchWalletPassForActivity) {
      core.prefetchWalletPassForActivity(a, editingProTripRef?.data?.title || core.getState().title);
    }
    stopProAiRecording(true);
    setProAiBusy(false, "");
    if ($("#proCardAiTextRow")) $("#proCardAiTextRow").hidden = true;
    if ($("#proCardAiTextInput")) $("#proCardAiTextInput").value = "";
    updateProModalCalLink();

    proModalForceClose = false;
    window.MyPlanDeps?.resetModal?.();
    proModalInitialSnapshot = JSON.stringify(readProCardForm());
    $("#proCardModal").showModal();
    mountProCardEnterprisePanel(a, ctx);
  }

  /* v102: painel de gestão no cartão (dependências, prazo, agenda e histórico) */
  function mountProCardEnterprisePanel(a, ctx) {
    const host = $("#pc-pmBox");
    if (!host) return;
    host.innerHTML = `<div class="pm-card-sub" id="pc-pmDeps"></div><div class="pm-card-sub" id="pc-pmCal"></div><div class="pm-card-sub" id="pc-pmAudit"></div>`;
    const U = window.MyPlanUtils;
    const tripData = editingProTripRef?.data || core.getState();
    const draftId = proModalDraftId;
    U?.loadLazyModule?.("deps").then(m => {
      if (!m || proModalDraftId !== draftId) return;
      m.mountCardPanel($("#pc-pmDeps"), {
        card: a,
        cardId: draftId,
        cards: (tripData?.activities || []),
        onOpenCard: id => { if (confirmProModalLeave()) openProCardModal(id); }
      });
    });
    if (a) {
      U?.loadLazyModule?.("calendarLinks").then(m => {
        if (!m || proModalDraftId !== draftId) return;
        m.mountCardButtons?.($("#pc-pmCal"), () => ({ ...readProCardForm(), id: draftId }), tripData?.title || "Ziza");
      });
      const tripId = ctx?.trip?.id || editingProTripRef?.id || "";
      if (tripId && window.FeriasApi?.isServer?.()) {
        U?.loadLazyModule?.("trash").then(m => {
          if (!m || proModalDraftId !== draftId) return;
          m.mountAuditTrail?.($("#pc-pmAudit"), tripId, draftId);
        });
      }
    }
  }

  /* v199: itens vinculados (cartões unidos em checklist) */
  function openProLinkedCard(cardId) {
    if (!cardId || !findProCardContext(cardId)) return core.toast(orgT("linkMissing", "O cartão vinculado não está mais disponível."));
    if (!confirmProModalLeave()) return;
    setTimeout(() => openProCardModal(cardId), 30);
  }
  function applyProLinkedReleases(data) {
    const list = proModalLinkedRelease;
    proModalLinkedRelease = [];
    const actor = window.FeriasApi?.getUser?.()?.name || "";
    for (const r of list) {
      const c = (data?.activities || []).find(x => x && String(x.id) === r.cardId);
      if (!c) continue;
      delete c.mergedInto; delete c.mergeId; delete c.mergeMode; delete c.linkedItemId;
      c.updatedAt = new Date().toISOString();
      if (r.mode === "restore") c.archived = false;
      else if (r.mode === "trash") {
        const entry = window.MyPlanUtils?.moveCardToTrash ? window.MyPlanUtils.moveCardToTrash(data, c.id, actor) : null;
        if (!entry) data.activities = data.activities.filter(x => x !== c);
      }
    }
  }
  /** Banner no cartão arquivado que virou item de checklist de outro cartão. */
  function renderProLinkedBanner(a) {
    const head = $("#proCardModalTitle");
    if (!head) return;
    let el = $("#pc-linkedBanner");
    if (!el) {
      el = document.createElement("div");
      el.id = "pc-linkedBanner";
      el.className = "pc-linked-banner";
      (head.closest(".modal-head") || head).insertAdjacentElement("afterend", el);
    }
    const p = a?.mergedInto && a.mergeMode === "checklist" ? findProCardContext(a.mergedInto)?.activity : null;
    el.hidden = !p;
    if (!p) { el.innerHTML = ""; return; }
    el.innerHTML = `<svg class="mp-ico" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
      <span>${core.esc(orgT("linkBanner", "Este cartão está no checklist de \"{name}\". O que você mudar aqui também muda no item, e vice-versa.", { name: p.name || "" }))}</span>
      <button type="button" class="btn ghost small" data-open-principal="${core.esc(p.id)}">${core.esc(orgT("linkOpenPrincipal", "Abrir cartão principal"))}</button>`;
    el.querySelector("[data-open-principal]").onclick = () => openProLinkedCard(p.id);
  }
  /** Diálogo simples de escolha; resolve com o value escolhido ou "" se cancelar. */
  function proChooseDialog({ title, text, options }) {
    return new Promise(resolve => {
      const host = document.querySelector("dialog[open]") || document.body;
      const dlg = document.createElement("dialog");
      dlg.className = "modal pro-choose-dialog";
      dlg.innerHTML = `<div class="modal-head"><h2>${core.esc(title || "")}</h2></div>
        <p>${core.esc(text || "")}</p>
        <div class="pro-choose-actions">${(options || []).map((o, i) => `<button type="button" class="btn ${o.primary ? "primary" : "ghost"} small" data-choose="${i}">${core.esc(o.label)}</button>`).join("")}
          <button type="button" class="btn ghost small" data-choose="-1">${core.esc(orgT("cancel", "Cancelar"))}</button></div>`;
      host.appendChild(dlg);
      let done = false;
      const finish = v => { if (done) return; done = true; try { dlg.close(); } catch {} dlg.remove(); resolve(v); };
      dlg.querySelectorAll("[data-choose]").forEach(b => { b.onclick = () => { const i = Number(b.dataset.choose); finish(i >= 0 ? options[i].value : ""); }; });
      dlg.addEventListener("cancel", ev => { ev.preventDefault(); finish(""); });
      dlg.showModal();
    });
  }

  function confirmProModalLeave() {
    const dirty = (JSON.stringify(readProCardForm()) !== proModalInitialSnapshot || Boolean(window.MyPlanDeps?.hasSuccessorEdits?.()));
    if (dirty && !confirm(tPro("pm.deps.leaveUnsaved", null, "Há alterações não salvas neste cartão. Descartar e abrir o outro cartão?"))) return false;
    proModalForceClose = true;
    $("#proCardModal").close();
    return true;
  }

  function readProCardForm() {
    let startVal = $("#pc-start").value || "";
    let endVal = $("#pc-end").value || "";
    if (!startVal && endVal) startVal = endVal;
    if (startVal && !endVal) endVal = startVal;
    if (startVal && endVal < startVal) endVal = startVal;
    const finDirection = $("#pc-finDirection").value || "none";
    const amount = finDirection === "none" ? 0 : Math.max(0, parseFloat($("#pc-amount").value) || 0);
    const actualAmount = finDirection === "none" ? 0 : Math.max(0, parseFloat($("#pc-actualAmount").value) || 0);
    const tags = proModalTagsMsel ? proModalTagsMsel.getSelected() : proModalDraftTags;

    const assigneesList = [];
    // Mesmo responsável pode ser repetido como novo TRECHO de viagem (Ida/Regresso diferentes)
    const pushAsg = (nm, tr, tm = "", ts = "", te = "") => {
      pushAssigneeLegLocal(assigneesList, {
        name: nm,
        travels: Boolean(tr),
        travelMode: tm,
        travelStart: tr ? ts : "",
        travelEnd: tr ? te : ""
      });
    };
    const primaryName = ($("#pc-assignee")?.value || "").trim();
    const primaryTravels = Boolean($("#pc-assigneeTravels")?.checked);
    const primaryMode = sanitizeTravelMode($("#pc-primaryTravelMode")?.value);
    const primaryTStart = sanitizeTravelDateTime($("#pc-primaryTravelStart")?.value);
    const primaryTEnd = sanitizeTravelDateTime($("#pc-primaryTravelEnd")?.value);
    if (primaryName) pushAsg(primaryName, primaryTravels, primaryMode, primaryTStart, primaryTEnd);
    proModalExtraAssignees.forEach(r => pushAsg(r.name, r.travels, r.travelMode, r.travelStart, r.travelEnd));

    const travelFinanceMode = sanitizeTravelMode($("#pc-travelFinanceMode")?.value) || "diaria";
    const travelFreeLodging = Boolean($("#pc-travelFreeLodging")?.checked);
    const travelHasCost = ($("#pc-travelHasCost")?.value || "no") === "yes";
    const travelDetails = {
      tickets: proModalTickets.map(t => ({ ...t })),
      segments: proModalSegments.map(s => ({ ...s })),
      ticketFile: proModalTickets[0] ? { ...proModalTickets[0] } : null,
      transport: $("#pc-travelTransport")?.value || "",
      hasCost: travelHasCost,
      costAmount: travelHasCost ? Math.max(0, parseFloat($("#pc-travelCostAmount")?.value) || 0) : 0,
      notes: ($("#pc-travelNotes")?.value || "").trim()
    };

    return {
      type: $("#pc-type").value || "Tarefa",
      columnId: $("#pc-column").value || "",
      name: $("#pc-name").value.trim() || "Cartão Profissional",
      start: startVal,
      end: endVal,
      startTime: $("#pc-startTime").value || "",
      endTime: $("#pc-endTime").value || "",
      priority: $("#pc-priority").value || "Média",
      progress: Math.max(0, Math.min(100, parseInt($("#pc-progress").value, 10) || 0)),
      client: $("#pc-client").value.trim(),
      assignee: assigneesList[0]?.name || "",
      assigneeTravels: Boolean(assigneesList[0]?.travels),
      assigneeTravelMode: assigneesList[0]?.travelMode || "",
      assigneeTravelStart: assigneesList[0]?.travelStart || "",
      assigneeTravelEnd: assigneesList[0]?.travelEnd || "",
      assigneesList,
      travelFinanceMode,
      travelFreeLodging,
      travelDetails,
      location: $("#pc-location").value.trim(),
      locationLat: proModalLocationLat,
      locationLng: proModalLocationLng,
      meetingLink: ($("#pc-meetingLink")?.value || "").trim(),
      coverColor: proModalCoverColor,
      labels: [...proModalLabels],
      tags: [...new Set(tags.map(t => String(t).trim()).filter(Boolean))],
      finDirection,
      amount,
      actualAmount,
      finStatus: $("#pc-finStatus").value || "Previsto",
      finDueDate: $("#pc-finDueDate").value || endVal || startVal || "",
      subtasks: core.clone(proModalSubtasks),
      itemsOnly: Boolean($("#pc-itemsOnly")?.checked),
      actionsLog: window._proActionsLogCtrl ? window._proActionsLogCtrl.getEntries() : [],
      relatedCardIds: window._proCardRelCtrl ? window._proCardRelCtrl.getRelatedIds() : [],
      notes: $("#pc-notes").value,
      attachments: core.clone(proModalAttachments),
      ...(window.MyPlanDeps?.readModalExtras?.() || {})
    };
  }

  function updateProModalCalLink() {
    const el = $("#btnProCalLink");
    if (!el) return;
    const a = readProCardForm();
    const cols = getMergedColumns();
    a.columnTitle = cols.find(c => c.id === a.columnId)?.title || "";
    el.href = window.FeriasCalendar.buildGoogleCalendarTemplateUrl(a, core.getState().title);
  }

  function deleteProCard(id) {
    const ctx = findProCardContext(id);
    if (!ctx) return;
    if (ctx.trip?.role === "viewer") return core.toast("Projeto compartilhado somente para visualização.");
    if (!confirm(tPro("pm.trash.confirmMove", { name: ctx.activity?.name || "" }, `Mover o cartão "${ctx.activity?.name || ""}" para a Lixeira? Ele pode ser restaurado por 30 dias.`))) return;
    trashProCard(ctx, id);
  }

  /** v102: exclusão reversível — o cartão vai para a Lixeira (30 dias) com seus anexos preservados. */
  function trashProCard(ctx, id) {
    const actor = window.FeriasApi?.getUser?.()?.name || "";
    const entry = window.MyPlanUtils?.moveCardToTrash
      ? window.MyPlanUtils.moveCardToTrash(ctx.data, id, actor)
      : null;
    if (!entry) {
      ctx.data.activities = (ctx.data.activities || []).filter(x => x.id !== id);
      cleanupRemovedProCardRelations(id, ctx.trip);
    } // v219 (M-01): na Lixeira os vínculos ficam ocultos e voltam na restauração
    core.saveTripRecord(ctx.trip, tPro("pm.trash.moved", null, "Cartão movido para a Lixeira (restaurável por 30 dias)"));
  }

  /* ---------- IA GEMINI NO MODAL DE CARTÃO ---------- */
  function setProAiBusy(busy, msg = "", kind = "") {
    const el = $("#proCardAiStatus");
    const btns = ["#btnProCardAiUpload", "#btnProCardAiAudio", "#btnProCardAiText", "#btnProCardAiTextRun"];
    btns.forEach(s => { const b = $(s); if (b) b.disabled = busy && s !== "#btnProCardAiAudio"; });
    if (!el) return;
    if (!msg) { el.hidden = true; el.innerHTML = ""; return; }
    el.hidden = false;
    const k = kind || (busy ? "loading" : "ok");
    el.className = `modal-ai-status is-${k}`;
    el.innerHTML = `${busy ? `<span class="ai-spinner" aria-hidden="true"></span>` : ""}<span>${core.esc(msg)}</span>`;
  }

  function stopProAiRecording(silent = false) {
    clearInterval(proAiRecTimer);
    proAiRecTimer = null;
    if (proAiRecorder && proAiRecorder.state === "recording") {
      try { proAiRecorder.stop(); } catch {}
    }
    if (silent && $("#btnProCardAiAudio")) $("#btnProCardAiAudio").textContent = "Áudio";
  }

  function applyProAiExtracted(act) {
    if (!act || typeof act !== "object") return 0;
    let count = 0;
    const mappedAiType = (window.PRO_LEGACY_TYPE_MAP && window.PRO_LEGACY_TYPE_MAP[act.type]) || act.type;
    if (mappedAiType && getAllProTypes()[mappedAiType]) {
      $("#pc-type").value = mappedAiType;
      updateProModalTypePreview();
      count++;
    }
    if (act.columnId && getMergedColumns().some(c => c.id === act.columnId)) { $("#pc-column").value = act.columnId; count++; }
    if (act.name) { $("#pc-name").value = String(act.name); count++; }
    if (act.start && /^\d{4}-\d{2}-\d{2}$/.test(act.start)) { $("#pc-start").value = act.start; count++; }
    if (act.end && /^\d{4}-\d{2}-\d{2}$/.test(act.end)) { $("#pc-end").value = act.end; count++; }
    else if (act.start) $("#pc-end").value = $("#pc-start").value;
    if (act.startTime) { $("#pc-startTime").value = String(act.startTime).slice(0, 5); count++; }
    if (act.endTime) { $("#pc-endTime").value = String(act.endTime).slice(0, 5); count++; }
    if (["Crítica", "Alta", "Média", "Baixa"].includes(act.priority)) { $("#pc-priority").value = act.priority; count++; }
    if (act.progress != null && isFinite(Number(act.progress))) {
      const p = Math.max(0, Math.min(100, Math.round(Number(act.progress))));
      $("#pc-progress").value = String(p);
      if ($("#pc-progressVal")) $("#pc-progressVal").textContent = `${p}%`;
      count++;
    }
    if (act.client) { $("#pc-client").value = String(act.client); count++; }
    if (act.assignee) {
      const asg = registerProAssignee(act.assignee, false);
      populateProAssigneeSelect(asg, editingProTripRef?.data || null);
      count++;
    }
    if (act.location) { $("#pc-location").value = String(act.location); count++; }
    if (["income", "expense", "none"].includes(act.finDirection)) {
      $("#pc-finDirection").value = act.finDirection;
      toggleProFinFields();
      count++;
    }
    if (Number(act.amount) > 0) {
      $("#pc-amount").value = Number(act.amount);
      if ($("#pc-finDirection").value === "none") {
        $("#pc-finDirection").value = $("#pc-type").value === "Recebimento" ? "income" : "expense";
        toggleProFinFields();
      }
      count++;
    }
    if (["Previsto", "Liquidado"].includes(act.finStatus)) $("#pc-finStatus").value = act.finStatus;
    if (Array.isArray(act.subtasks) && act.subtasks.length) {
      proModalSubtasks = act.subtasks.map(s => ({ id: core.uid(), text: String(s.text || "").trim(), done: Boolean(s.done) })).filter(s => s.text);
      renderProModalSubtasks();
      count++;
    }
    if (act.notes) { $("#pc-notes").value = String(act.notes); count++; }
    updateProModalCalLink();
    return count;
  }

  async function runProAiAnalyze({ prompt, media = [], loadingMsg = "Gemini IA analisando..." }) {
    setProAiBusy(true, loadingMsg, "loading");
    try {
      const act = await window.FeriasApi.aiAnalyzeActivity({
        mode: "professional",
        prompt,
        baseDate: core.fmtISO(new Date()),
        media
      });
      const n = applyProAiExtracted(act);
      setProAiBusy(false, n ? `Cartão preenchido (${n} campos)! Revise e salve.` : "Não foi possível extrair os dados.", n ? "ok" : "error");
      if (n && $("#proCardAiTextRow")) $("#proCardAiTextRow").hidden = true;
    } catch (err) {
      setProAiBusy(false, "" + (err.message || err), "error");
    }
  }

  /* ---------- MODAL DE LISTA/COLUNA ---------- */
  function openProColumnModal(colIdOrOpts = null) {
    const opts = (colIdOrOpts && typeof colIdOrOpts === "object") ? colIdOrOpts : null;
    const colId = typeof colIdOrOpts === "string" ? colIdOrOpts : (opts?.editId || null);
    const active = core.getActiveTrip();
    if (active?.role === "viewer") return core.toast("Projeto compartilhado somente para visualização.");
    const cols = editingProTripRef?.data?.columns || getMergedColumns();
    const col = colId ? cols.find(c => c.id === colId) : null;
    editingProColId = col ? col.id : null;
    proColModalCallback = typeof opts?.onCreated === "function" ? opts.onCreated : null;
    $("#proColModalTitle").textContent = col ? "Editar Lista do Quadro" : "Nova Lista do Quadro";
    $("#procol-name").value = col ? col.title : "";
    $("#procol-color").value = col ? (col.color || "#2563eb") : "#2563eb";
    $("#btnProColDelete").hidden = !col || cols.length <= 1;
    window.MyPlanBoardColumns?.syncModalButtons("professional", "proColArchiveBox", "btnProColArchive", col ? col.id : "");
    $("#proColumnModal").showModal();
    setTimeout(() => $("#procol-name").focus(), 40);
  }

  function deleteProColumn(colId) {
    const st = core.getState();
    if (!Array.isArray(st.columns) || st.columns.length <= 1) {
      return core.toast("Mantenha ao menos 1 lista no quadro.");
    }
    const target = st.columns.find(c => c.id === colId);
    const fallback = st.columns.find(c => c.id !== colId);
    if (!target || !fallback) return;
    const count = (st.activities || []).filter(a => a.columnId === colId).length;
    const msg = count > 0
      ? `Excluir a lista "${target.title}" e mover ${count} cartão(ões) para "${fallback.title}"?`
      : `Excluir a lista "${target.title}"?`;
    if (!confirm(msg)) return;
    (st.activities || []).forEach(a => { if (a.columnId === colId) a.columnId = fallback.id; });
    st.columns = st.columns.filter(c => c.id !== colId);
    core.save(`Lista "${target.title}" removida`);
  }

  /* ---------- EXPORTS & WHATSAPP PROFISSIONAL ---------- */
  async function exportProXlsx() {
    if (!(await window.MyPlanUtils?.ensureXlsx?.())) return core.toast(tPro("common.xlsxLoadError", null, "Biblioteca Excel não carregou (sem internet?)"));
    const wb = XLSX.utils.book_new();
    const st = core.getState();
    const cards = getProSortedActivities();
    const cols = getMergedColumns();
    const colMap = new Map(cols.map(c => [c.id, c.title]));
    const san = core.sanitizeSheetRows || window.MyPlanUtils?.safeSheetRows || (x => x);

    const rows = cards.map((a, i) => ({
      "#": i + 1,
      Lista: colMap.get(a.columnId) || "-",
      Tipo: a.type,
      Cartão: a.name,
      Cliente: a.client || "",
      Responsável: a.assignee || "",
      Início: a.start ? core.fmtBR(a.start) : "Sem prazo",
      Fim: a.end ? core.fmtBR(a.end) : (a.start ? core.fmtBR(a.start) : "Sem prazo"),
      Dias: a.start ? core.days(a) : 0,
      "Progresso %": a.progress || 0,
      Prioridade: a.priority || "Média",
      "Recebimento R$": a.finDirection === "income" ? (Number(a.actualAmount) || Number(a.amount) || 0) : 0,
      "Despesa R$": a.finDirection === "expense" ? (Number(a.actualAmount) || Number(a.amount) || 0) : 0,
      "Status Financeiro": a.finDirection !== "none" ? a.finStatus : "",
      Notas: a.notes || ""
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(san(rows)), "Cartões & Cronograma");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(san((st.checklist || []).map((c, i) => ({
      "#": i + 1, Categoria: c.cat, Item: c.item, Prioridade: c.prio, Status: c.status, Notas: c.notes || ""
    })))), "Checklist Executivo");
    XLSX.writeFile(wb, `${(st.title || "My_Plan_Pro").replace(/[\\/:*?"<>|\s\u0000-\u001f]+/g, "_")}.xlsx`);
    core.toast("Excel profissional exportado!");
  }

  function buildProWhatsAppText() {
    const st = core.getState();
    const allCards = getProSortedActivities();
    const activeSec = document.querySelector("main > section.view.active");
    const isBoardActive = activeSec && activeSec.id === "view-pro-board";
    let cfg = getProUnifiedFilterCfg();
    let cards = applyProUnifiedFilters(allCards);
    if (isBoardActive && !isProFilterSyncEnabled()) {
      cfg = getProBoardFilterCfg();
      const cols = getMergedColumns();
      cards = allCards.filter(a => matchProCardFilters(a, cfg, cols));
    }
    const filterSummary = getProActiveFilterSummary(cfg);
    const title = st.title || "Projeto";
    const lines = [`*${title}*`];
    if (filterSummary.length) {
      lines.push(`_Filtros aplicados: ${filterSummary.join(" · ")}_`);
      lines.push(`_Exibindo ${cards.length} de ${allCards.length} itens_`);
    }
    lines.push("");
    if (!cards.length) {
      lines.push("_Nenhum item corresponde aos filtros ativos._");
    } else {
      cards.forEach(a => {
        const name = String(a.name || "Sem título").trim();
        const s = fmtDateShortPt(a.start);
        const e = fmtDateShortPt(a.end);
        if (s && e && e !== s) lines.push(`${s} a ${e} - ${name}`);
        else if (s) lines.push(`${s} - ${name}`);
        else lines.push(name);
      });
    }
    return lines.join("\n").trim();
  }

  /* ---------- BINDING DE EVENTOS ---------- */
  function bindProEvents() {
    if (proInitialized) return;
    proInitialized = true;

    // Board controls
    if ($("#proBoardSearch")) $("#proBoardSearch").oninput = () => onProBoardFilterChanged();
    [
      "#proBoardPrioFilter",
      "#proBoardAssigneeFilter",
      "#proBoardTravelFilter",
      "#proBoardClientFilter",
      "#proBoardLocationFilter",
      "#proBoardDoneFilter",
      "#proBoardFinDirFilter",
      "#proBoardFinStatusFilter",
      "#proBoardDateFrom",
      "#proBoardDateTo",
      "#proBoardTripsOnlyFilter"
    ].forEach(sel => {
      if ($(sel)) $(sel).onchange = () => onProBoardFilterChanged();
    });
    if ($("#btnProBoardClearFilters")) $("#btnProBoardClearFilters").onclick = resetProBoardFilters;
    if ($("#btnProBoardAdd")) $("#btnProBoardAdd").onclick = () => openProCardModal();
    if ($("#btnProBoardOrganize")) $("#btnProBoardOrganize").onclick = () => openProOrganizer();
    if ($("#btnProBoardCondensed")) $("#btnProBoardCondensed").onclick = () => {
      const cp = window.MyPlanBoardCondensed.get();
      window.MyPlanBoardCondensed.set({ on: !cp.on });
    };
    window.addEventListener("myplan:board-condensed-change", () => {
      syncProBoardCondensed();
      if ($("#view-pro-board")?.classList.contains("active")) renderProBoard();
    });
    if ($("#btnProBoardAddCol")) $("#btnProBoardAddCol").onclick = () => openProColumnModal();
    if ($("#btnProBoardZoomOut")) $("#btnProBoardZoomOut").onclick = () => stepProBoardZoom(-1);
    if ($("#btnProBoardZoomIn")) $("#btnProBoardZoomIn").onclick = () => stepProBoardZoom(1);
    if ($("#btnProBoardZoomReset")) $("#btnProBoardZoomReset").onclick = () => {
      // Resetar volta ao zoom do modo atual: condensado (configurado) ou 100%
      const cp = window.MyPlanBoardCondensed?.get?.();
      proBoardZoom = cp?.on ? cp.zoom / 100 : 1;
      updateProBoardZoomReadout();
    };

    // Mapa controls
    if ($("#btnProMapAddCard")) $("#btnProMapAddCard").onclick = () => openProCardModal();
    if ($("#btnProMapResetPins")) {
      $("#btnProMapResetPins").onclick = () => {
        clearProMapPins();
        if (proMapInstance && proMapMarkerClass && proMapCachedGroups.length) drawGoogleMapOverlays(proMapCachedGroups, { refit: false });
        else { const canvas = $("#proMapCanvas"); if (canvas) renderProMapFallbackSvg(canvas, proMapCachedGroups); }
        core.toast(tPro("map.pinsReset", null, "Posições dos cartões restauradas"));
      };
    }
    if ($("#btnProMapExplode")) {
      $("#btnProMapExplode").onclick = () => {
        proMapExploded = !proMapExploded;
        const totalCards = proMapCachedGroups.reduce((s, g) => s + g.cards.length, 0);
        updateProMapExplodeBtn(totalCards);
        if (proMapExploded && !proMapActiveCardId) {
          closeProMapInspector();
        }
        if (proMapInstance && proMapMarkerClass && proMapCachedGroups.length) {
          drawGoogleMapOverlays(proMapCachedGroups, { refit: true });
        } else {
          const canvas = $("#proMapCanvas");
          if (canvas) renderProMapFallbackSvg(canvas, proMapCachedGroups);
        }
        core.toast(proMapExploded
          ? `Mapa explodido: ${totalCards} ${totalCards === 1 ? "missão separada" : "missões separadas"}`
          : `Mapa agrupado em ${proMapCachedGroups.length} ${proMapCachedGroups.length === 1 ? "local" : "locais"}`
        );
      };
    }
    let proMapResizeTimer = null;
    window.addEventListener("resize", () => {
      if (!$("#view-pro-map")?.classList.contains("active")) return;
      clearTimeout(proMapResizeTimer);
      proMapResizeTimer = setTimeout(() => {
        if (!proMapCachedGroups.length) return;
        if (proMapInstance && proMapMarkerClass && proMapExploded) {
          drawGoogleMapOverlays(proMapCachedGroups, { refit: false });
        } else if (!proMapInstance) {
          const canvas = $("#proMapCanvas");
          if (canvas) renderProMapFallbackSvg(canvas, proMapCachedGroups);
        }
      }, 140);
    });
    if ($("#proMapQuickAssignee")) {
      $("#proMapQuickAssignee").onchange = e => {
        proFilterAssignee = e.target.value || "";
        applyAndRenderProFilteredViews();
      };
    }
    if ($("#proMapQuickTravel")) {
      $("#proMapQuickTravel").onchange = e => {
        proFilterTravel = e.target.value || "";
        applyAndRenderProFilteredViews();
      };
    }

    // Deslocamentos controls
    initProFloatingTooltips();
    if ($("#btnProTravelsAddCard")) $("#btnProTravelsAddCard").onclick = () => openProCardModal();
    if ($("#btnProTravelsPrint")) $("#btnProTravelsPrint").onclick = printProTravelsReport;
    if ($("#proTravelsQuickAssignee")) {
      $("#proTravelsQuickAssignee").onchange = e => {
        proFilterAssignee = e.target.value || "";
        applyAndRenderProFilteredViews();
      };
    }
    $("#proTravelsViewSeg")?.querySelectorAll("[data-trv-view]").forEach(b => {
      b.onclick = () => {
        proTravelsView = b.dataset.trvView || "all";
        renderProTravels();
      };
    });
    $("#proTravelsGroupSeg")?.querySelectorAll("[data-trv-group]").forEach(b => {
      b.onclick = () => {
        proTravelsGroup = b.dataset.trvGroup || "person";
        renderProTravels();
      };
    });
    if ($("#proTravelsQuickSearch")) {
      let trvSearchTimer = null;
      $("#proTravelsQuickSearch").addEventListener("input", e => {
        clearTimeout(trvSearchTimer);
        const val = e.target.value || "";
        trvSearchTimer = setTimeout(() => {
          proFilterSearch = val;
          applyAndRenderProFilteredViews();
        }, 220);
      });
    }
    ["#proTravelsQuickFrom", "#proTravelsQuickTo"].forEach(sel => {
      const el = $(sel);
      if (!el) return;
      el.onchange = () => {
        if (sel === "#proTravelsQuickFrom") proDateFrom = el.value || "";
        else proDateTo = el.value || "";
        applyAndRenderProFilteredViews();
      };
    });

    // Controle Financeiro de Viagens controls
    if ($("#btnProControlAddCard")) $("#btnProControlAddCard").onclick = () => openProCardModal();
    if ($("#btnProControlGoParams")) {
      $("#btnProControlGoParams").onclick = () => {
        core?.switchProView?.("pro-params");
        setTimeout(() => $("#proTravelFinanceParamsCard")?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
      };
    }
    if ($("#proControlQuickAssignee")) {
      $("#proControlQuickAssignee").onchange = e => {
        proFilterAssignee = e.target.value || "";
        applyAndRenderProFilteredViews();
      };
    }
    if ($("#proControlQuickMode")) {
      $("#proControlQuickMode").onchange = e => {
        proControlQuickMode = e.target.value || "";
        renderProControl();
      };
    }
    if ($("#proControlQuickYear")) {
      $("#proControlQuickYear").onchange = e => {
        proControlQuickYear = e.target.value || "";
        proControlQuickMonth = "";
        renderProControl();
      };
    }
    if ($("#proControlQuickMonth")) {
      $("#proControlQuickMonth").onchange = e => {
        proControlQuickMonth = e.target.value || "";
        renderProControl();
      };
    }
    if ($("#btnProControlPrintSheet")) $("#btnProControlPrintSheet").onclick = printProControlSheetLandscape;
    if ($("#btnProControlExportXlsx")) $("#btnProControlExportXlsx").onclick = exportProControlXlsx;
    if ($("#btnProControlPrintReport")) $("#btnProControlPrintReport").onclick = printProControlFullReportPortrait;
    $("#proControlSummarySeg")?.querySelectorAll("button").forEach(b => {
      b.onclick = () => {
        proControlSummaryTab = b.dataset.ctrlSum || "all";
        $("#proControlSummarySeg").querySelectorAll("button").forEach(x => x.classList.toggle("active", x === b));
        renderProControl();
      };
    });

    // Parâmetros Financeiros de Viagens (Forças Armadas) controls
    if ($("#proTfGratPct")) {
      $("#proTfGratPct").onchange = e => {
        const st = core.getState();
        const tf = ensureWritableTravelFinanceConfig(st);
        tf.gratRepPct = Math.max(0, Math.min(100, parseFloat(e.target.value) || 0));
        core.save("Percentual da Gratificação de Representação atualizado");
      };
    }
    if ($("#btnProTfAddRank")) {
      $("#btnProTfAddRank").onclick = () => {
        const st = core.getState();
        const tf = ensureWritableTravelFinanceConfig(st);
        tf.ranks.push({
          id: `rank_${Date.now().toString(36)}`,
          name: "Novo Posto / Graduação",
          circle: "D",
          soldo: 5000,
          irPct: 27.5
        });
        core.save("Novo posto/graduação adicionado à tabela");
      };
    }
    if ($("#btnProTfResetDefaults")) {
      $("#btnProTfResetDefaults").onclick = () => {
        if (!confirm("Restaurar as tabelas padrão 2026 de Soldos, Diárias (Decreto 12.324/2024) e Localidades? Os vínculos de Posto/Graduação das pessoas serão mantidos.")) return;
        const st = core.getState();
        const prevMap = getTravelFinanceConfig(st).assigneeRanks || {};
        const def = createDefaultTravelFinanceConfig();
        def.assigneeRanks = { ...prevMap };
        if (!st.params || typeof st.params !== "object") st.params = {};
        st.params.travelFinance = def;
        core.save("↺ Tabelas padrão 2026 de Soldos e Diárias restauradas");
      };
    }
    const bindCitiesTextarea = (sel, key, label) => {
      const el = $(sel);
      if (!el) return;
      el.onchange = () => {
        const st = core.getState();
        const tf = ensureWritableTravelFinanceConfig(st);
        tf[key] = el.value.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean);
        core.save(`Cidades da ${label} atualizadas`);
      };
    };
    bindCitiesTextarea("#proTfCitiesF1", "citiesF1", "Faixa 1");
    bindCitiesTextarea("#proTfCitiesF2", "citiesF2", "Faixa 2");

    // Modal Cartão: preview reativo da Modalidade Financeira da Viagem, datas individuais e Detalhes da Viagem
    ["#pc-start", "#pc-end", "#pc-location", "#pc-assignee", "#pc-assigneeTravels", "#pc-primaryTravelMode", "#pc-primaryTravelStart", "#pc-primaryTravelEnd", "#pc-travelFinanceMode", "#pc-travelFreeLodging"].forEach(sel => {
      const el = $(sel);
      if (!el) return;
      el.addEventListener("change", () => {
        if ((sel === "#pc-start" || sel === "#pc-end") && proModalExtraAssignees.some(r => r.travels && (!r.travelStart || !r.travelEnd))) {
          renderProModalExtraAssignees();
        } else {
          updateProModalTravelFinancePreview();
        }
      });
      if (sel === "#pc-location") el.addEventListener("input", updateProModalTravelFinancePreview);
    });
    if ($("#pc-travelHasCost")) {
      $("#pc-travelHasCost").onchange = e => {
        if ($("#pc-travelCostWrap")) $("#pc-travelCostWrap").hidden = e.target.value !== "yes";
      };
    }
    if ($("#btnProTicketsAiUpload")) {
      $("#btnProTicketsAiUpload").onclick = () => $("#pc-ticketsAiInput")?.click();
    }
    if ($("#pc-ticketsAiInput")) {
      $("#pc-ticketsAiInput").onchange = async e => {
        const files = [...(e.target.files || [])];
        e.target.value = "";
        if (files.length) await handleProTicketsUpload(files, true);
      };
    }
    if ($("#btnProTicketsOnlyUpload")) {
      $("#btnProTicketsOnlyUpload").onclick = () => $("#pc-ticketsOnlyInput")?.click();
    }
    if ($("#pc-ticketsOnlyInput")) {
      $("#pc-ticketsOnlyInput").onchange = async e => {
        const files = [...(e.target.files || [])];
        e.target.value = "";
        if (files.length) await handleProTicketsUpload(files, false);
      };
    }
    if ($("#btnProAddSegment")) {
      $("#btnProAddSegment").onclick = () => {
        const nextLeg = proModalSegments.length === 0 ? "ida" : (proModalSegments.some(s => s.legType === "ida") ? "volta" : "conexao_ida");
        proModalSegments.push({
          id: core.uid(),
          legType: nextLeg,
          origin: "",
          destination: nextLeg === "ida" ? ($("#pc-location")?.value || "").trim() : "",
          departAt: nextLeg === "ida" ? ($("#pc-primaryTravelStart")?.value || "") : ($("#pc-primaryTravelEnd")?.value || ""),
          arriveAt: "",
          carrier: "",
          flightNumber: "",
          locator: "",
          seat: "",
          terminal: "",
          gate: "",
          transport: $("#pc-travelTransport")?.value || "Avião",
          passengerName: ($("#pc-assignee")?.value || "").trim(),
          barcodeValue: "",
          barcodeType: "QR_CODE",
          ticketId: "",
          notes: ""
        });
        proEditingSegmentIdx = proModalSegments.length - 1;
        renderProModalSegmentsList();
      };
    }

    // Parâmetros: salvar credenciais Google Wallet (Cofre AES-256-GCM do usuário)
    if ($("#btnProSaveWalletCreds")) {
      $("#btnProSaveWalletCreds").onclick = async () => {
        const issuer = ($("#proWalletIssuerInput")?.value || "").trim();
        const saJson = ($("#proWalletSaInput")?.value || "").trim();
        if (!issuer) return core.toast("Informe o Google Wallet Issuer ID.");
        const payload = { walletIssuerId: issuer };
        if (saJson) {
          try {
            const parsed = JSON.parse(saJson);
            if (!parsed.client_email || !parsed.private_key) {
              return core.toast("O JSON da Service Account precisa conter client_email e private_key.");
            }
            payload.walletSaJson = saJson;
          } catch {
            return core.toast("JSON da Service Account inválido. Cole o conteúdo completo do arquivo .json do Google Cloud.");
          }
        }
        try {
          await window.FeriasApi.saveIntegrations(payload);
          if ($("#proWalletSaInput")) $("#proWalletSaInput").value = "";
          renderProParams();
          core.toast("Credenciais da Carteira do Google salvas no Cofre AES-256-GCM!");
        } catch (err) {
          core.toast("" + (err.message || err));
        }
      };
    }

    // Central de Documentos controls
    if ($("#proDocsSearch")) $("#proDocsSearch").oninput = () => renderProDocs();
    if ($("#btnProNewRichDoc")) {
      $("#btnProNewRichDoc").onclick = () => window.MyPlanDocEditor?.openNew?.({ tripId: core.getActiveTrip?.()?.id || "" });
    }
    if ($("#btnProCardNewDoc")) {
      $("#btnProCardNewDoc").onclick = () => window.MyPlanDocEditor?.openNew?.({
        cardId: editingProCardId || proModalDraftId || "",
        tripId: editingProTripRef?.id || core.getActiveTrip?.()?.id || ""
      });
    }
    if ($("#btnProDocsFilterPop") && $("#proDocsFilterPopPanel")) {
      $("#btnProDocsFilterPop").onclick = () => {
        const panel = $("#proDocsFilterPopPanel");
        const willOpen = panel.hidden;
        panel.hidden = !willOpen;
        $("#btnProDocsFilterPop").setAttribute("aria-expanded", String(willOpen));
        $("#btnProDocsFilterPop").classList.toggle("is-open", willOpen);
      };
    }
    if ($("#proDocsOriginFilter")) {
      $("#proDocsOriginFilter").onchange = e => {
        proDocsOrigin = e.target.value || "";
        renderProDocs();
      };
    }
    [
      "#proDocsFileTypeFilter", "#proDocsEventFilter", "#proDocsDateMode",
      "#proDocsYearFilter", "#proDocsMonthFilter", "#proDocsDateFrom", "#proDocsDateTo",
      "#proDocsColFilter", "#proDocsCardTypeFilter", "#proDocsPrioFilter",
      "#proDocsAssigneeFilter", "#proDocsClientFilter", "#proDocsHasTravelFilter",
      "#proDocsLocationFilter", "#proDocsLabelFilter", "#proDocsTagFilter", "#proDocsFinModeFilter"
    ].forEach(sel => {
      if ($(sel)) {
        $(sel).onchange = () => {
          if (sel === "#proDocsYearFilter" && $("#proDocsMonthFilter")) $("#proDocsMonthFilter").value = "";
          renderProDocs();
        };
      }
    });
    if ($("#proDocsSort")) {
      $("#proDocsSort").onchange = e => {
        proDocsSort = e.target.value || "recent";
        renderProDocs();
      };
    }
    $("#proDocsViewSeg")?.querySelectorAll("button").forEach(b => {
      b.onclick = () => {
        proDocsView = b.dataset.docView === "grid" ? "grid" : "list";
        $("#proDocsViewSeg").querySelectorAll("button").forEach(x => x.classList.toggle("active", x === b));
        renderProDocs();
      };
    });
    if ($("#btnProDocsClearFilters")) $("#btnProDocsClearFilters").onclick = () => {
      if ($("#proDocsHideMinutesChk")) $("#proDocsHideMinutesChk").checked = false;
      resetProDocsFilters();
    };
    if ($("#proDocsHideMinutesChk")) $("#proDocsHideMinutesChk").onchange = () => renderProDocs();
    if ($("#btnProCardNewMinute")) {
      $("#btnProCardNewMinute").onclick = () => {
        if (!editingProCardId) {
          return core.toast("Salve o cartão primeiro para criar Atas de Reunião vinculadas.");
        }
        window.MyPlanMinutes?.createNewMinuteForCard(editingProCardId);
      };
    }
    // v202: nova ata gerada a partir de arquivos (áudio, PowerPoint, PDF, Word, Excel, TXT, anotações)
    if ($("#btnProCardMinuteFiles")) {
      $("#btnProCardMinuteFiles").onclick = () => {
        if (!editingProCardId) {
          return core.toast("Salve o cartão primeiro para criar Atas de Reunião vinculadas.");
        }
        window.MyPlanMinutes?.minuteFromFiles({ cardId: editingProCardId });
      };
    }
    if ($("#btnProCardHeadSave")) {
      $("#btnProCardHeadSave").onclick = () => {
        $("#proCardForm")?.requestSubmit();
      };
    }
    if ($("#btnProCardHeadNewMinute")) {
      $("#btnProCardHeadNewMinute").onclick = () => {
        if (!editingProCardId) {
          return core.toast("Salve o cartão primeiro (botão Salvar ao lado) para abrir uma Ata vinculada.");
        }
        window.MyPlanMinutes?.createNewMinuteForCard(editingProCardId);
      };
    }
    if ($("#btnAddMinuteTop")) {
      $("#btnAddMinuteTop").onclick = () => {
        window.MyPlanMinutes?.openStandaloneNewMinute();
      };
    }
    if ($("#btnProDocsResetInline")) $("#btnProDocsResetInline").onclick = resetProDocsFilters;

    // Modal Preview de Documento & Confirmação de Exclusão
    if ($("#btnProDocPreviewClose")) $("#btnProDocPreviewClose").onclick = () => $("#proDocPreviewModal")?.close();
    if ($("#btnProDocPreviewDone")) $("#btnProDocPreviewDone").onclick = () => $("#proDocPreviewModal")?.close();
    if ($("#btnProDocPreviewOpenCard")) {
      $("#btnProDocPreviewOpenCard").onclick = () => {
        const cid = proDocsPreviewCurrent?.cardId;
        $("#proDocPreviewModal")?.close();
        if (cid) openProCardModal(cid);
      };
    }
    if ($("#btnProDocDelClose")) $("#btnProDocDelClose").onclick = () => $("#proDocDeleteModal")?.close();
    if ($("#btnProDocDelCancel")) $("#btnProDocDelCancel").onclick = () => $("#proDocDeleteModal")?.close();
    if ($("#btnProDocDelConfirm")) $("#btnProDocDelConfirm").onclick = confirmDeleteProDoc;

    // Gantt controls
    if ($("#btnProAddCardGantt")) $("#btnProAddCardGantt").onclick = () => openProCardModal();
    $("#proGanttModeSeg")?.querySelectorAll("button").forEach(b => {
      b.onclick = () => {
        proGanttMode = b.dataset.pgmode;
        $("#proGanttModeSeg").querySelectorAll("button").forEach(x => x.classList.toggle("active", x === b));
        core.closeAllGanttPopovers?.();
        renderProGantt();
        renderProTimeline();
      };
    });
    $("#proGanttGroupSeg")?.querySelectorAll("button").forEach(b => {
      b.onclick = () => {
        proGanttGroup = b.dataset.pgroup;
        $("#proGanttGroupSeg").querySelectorAll("button").forEach(x => x.classList.toggle("active", x === b));
        if ($("#btnProGanttResetTypeOrder")) {
          const st = core.getState();
          $("#btnProGanttResetTypeOrder").hidden = !(proGanttGroup === "type" && Array.isArray(st.ganttTypeOrder) && st.ganttTypeOrder.length > 0);
        }
        core.closeAllGanttPopovers?.();
        renderProGantt();
      };
    });
    if ($("#btnProGanttResetTypeOrder")) {
      $("#btnProGanttResetTypeOrder").onclick = () => {
        const st = core.getState();
        st.ganttTypeOrder = [];
        core.save("↺ Ordem automática por Tipo de Cartão restaurada");
      };
    }
    // Filtros unificados (Gantt / Mapa / Deslocamentos / Controle / Dashboard / Financeiro)
    const bindUnifiedFilterGroup = (prefix, clearSel) => {
      const searchEl = $(`#${prefix}Search`);
      if (searchEl) {
        searchEl.oninput = () => {
          proFilterSearch = searchEl.value || "";
          ["#proGanttSearch", "#proMapSearch", "#proTravelsSearch", "#proTravelsQuickSearch", "#proControlSearch", "#proDashSearch", "#proFinSearch"].forEach(s => {
            if ($(s) && $(s) !== searchEl) $(s).value = proFilterSearch;
          });
          applyAndRenderProFilteredViews();
        };
      }
      const bindSel = (suffix, setter) => {
        const el = $(`#${prefix}${suffix}`);
        if (el) {
          el.onchange = () => {
            setter(el.value || "");
            applyAndRenderProFilteredViews();
          };
        }
      };
      bindSel("PrioFilter", v => { proFilterPrio = v; });
      bindSel("AssigneeFilter", v => { proFilterAssignee = v; });
      bindSel("TravelFilter", v => { proFilterTravel = v; });
      bindSel("ClientFilter", v => { proFilterClient = v; });
      bindSel("LocationFilter", v => { proFilterLocation = v; });
      bindSel("DoneFilter", v => { proFilterDone = v; });
      bindSel("FinDirFilter", v => { proFilterFinDir = v; });
      bindSel("FinStatusFilter", v => { proFilterFinStatus = v; });
      const fromEl = $(`#${prefix}DateFrom`);
      if (fromEl) {
        fromEl.onchange = () => {
          proDateFrom = fromEl.value || "";
          if (proDateTo && proDateFrom && proDateFrom > proDateTo) proDateTo = proDateFrom;
          applyAndRenderProFilteredViews();
        };
      }
      const toEl = $(`#${prefix}DateTo`);
      if (toEl) {
        toEl.onchange = () => {
          proDateTo = toEl.value || "";
          if (proDateFrom && proDateTo && proDateTo < proDateFrom) proDateFrom = proDateTo;
          applyAndRenderProFilteredViews();
        };
      }
      const tripsOnlyEl = $(`#${prefix}TripsOnlyFilter`);
      if (tripsOnlyEl) {
        tripsOnlyEl.onchange = () => {
          proFilterTripsOnly = Boolean(tripsOnlyEl.checked);
          applyAndRenderProFilteredViews();
        };
      }
      if ($(clearSel)) $(clearSel).onclick = resetProUnifiedFilters;
    };
    bindUnifiedFilterGroup("proGantt", "#btnProGanttClearFilters");
    bindUnifiedFilterGroup("proMap", "#btnProMapClearFilters");
    bindUnifiedFilterGroup("proTravels", "#btnProTravelsClearFilters");
    bindUnifiedFilterGroup("proControl", "#btnProControlClearFilters");
    bindUnifiedFilterGroup("proDash", "#btnProDashClearFilters");
    bindUnifiedFilterGroup("proFin", "#btnProFinClearFilters");

    if ($("#btnProGanttUnified")) {
      $("#btnProGanttUnified").onclick = () => {
        core.closeAllGanttPopovers?.();
        core.setUnifiedState && core.setUnifiedState();
      };
    }
    if ($("#btnProGanttZoomOut")) $("#btnProGanttZoomOut").onclick = () => stepProGanttZoom(-1);
    if ($("#btnProGanttZoomIn")) $("#btnProGanttZoomIn").onclick = () => stepProGanttZoom(1);
    if ($("#btnProGanttZoomReset")) $("#btnProGanttZoomReset").onclick = () => { proGanttZoom = 50; updateProZoomReadout(); renderProGantt(); };
    if ($("#btnProGanttFit")) $("#btnProGanttFit").onclick = fitProGanttZoom;
    if ($("#btnProGanttDensity")) $("#btnProGanttDensity").onclick = () => core.cycleGanttDensity?.();
    core.refreshGanttDensityUI?.();
    if ($("#btnProGanttFitEvents")) $("#btnProGanttFitEvents").onclick = toggleProGanttFitEvents;
    // v111: botão Dependências = switch master (clique) + popover de opções (caret)
    if ($("#btnProGanttDeps")) {
      $("#btnProGanttDeps").onclick = () => {
        const data = core.getActiveTrip()?.data || core.getState();
        if (!data) return;
        if (!data.params) data.params = {};
        if (!data.params.pmGantt || typeof data.params.pmGantt !== "object") data.params.pmGantt = {};
        const next = data.params.pmGantt.showDeps === false;
        data.params.pmGantt.showDeps = next;
        core.save(next
          ? tPro("pm.deps.shownToast", null, "Dependências visíveis")
          : tPro("pm.deps.hiddenToast", null, "Dependências ocultas"));
        updateProDepsBtnState();
        renderProGantt();
        renderProTimeline();
      };
    }
    if ($("#btnProGanttDepsMenu")) {
      $("#btnProGanttDepsMenu").onclick = ev => {
        const btn = ev.currentTarget;
        window.MyPlanUtils?.loadLazyModule?.("deps").then(m => {
          if (!m) return;
          if (document.getElementById("pmGanttMenu")) { document.getElementById("pmGanttMenu").remove(); return; }
          m.openGanttMenu(btn, {
            getData: () => core.getActiveTrip()?.data || core.getState(),
            getCards: () => ((core.getActiveTrip()?.data || core.getState())?.activities || []).filter(a => a && !a.archived),
            save: msg => core.save(msg || null),
            rerender: () => { renderProGantt(); renderProTimeline(); },
            openCard: id => openProCardModal(id)
          });
        });
      };
    }
    core.attachGanttPinchZoom?.($("#proGanttWrap"), {
      getZoom: () => proGanttZoom,
      setZoom: z => { proGanttZoom = z; updateProZoomReadout(); },
      getNameW: () => (proGanttSlimRail ? 54 : (window.innerWidth < 720 ? 156 : (proGanttZoom <= 4 ? 205 : 265))),
      onRender: () => renderProGantt()
    });
    if ($("#btnProGanttFullscreen")) {
      $("#btnProGanttFullscreen").onclick = () => core.toggleGanttFullscreen($("#proGanttCard"), $("#btnProGanttFullscreen"), () => renderProGantt());
    }
    if ($("#btnProGanttToday")) {
      $("#btnProGanttToday").onclick = () => {
        core.closeAllGanttPopovers?.();
        const wrap = $("#proGanttWrap");
        const todayHead = wrap?.querySelector(".g-head.today, .g-week-head.today");
        wrap?.scrollTo({ left: todayHead ? Math.max(0, todayHead.offsetLeft - 180) : 0, behavior: "smooth" });
      };
    }
    if ($("#btnProPrintGantt")) {
      $("#btnProPrintGantt").onclick = () => {
        const unified = Boolean(core.getUnifiedState?.().unified);
        const filtered = unified ? getProUnifiedFilteredItems().filtered : getFilteredProGanttRows();
        const colMap = new Map(getMergedColumns().map(c => [c.id, c.title]));
        if (proGanttMode === "timeline") {
          window.FeriasReport.printTimelinePdf(core.getState(), filtered, core.reportHelpers(), { isPro: !unified, colMap });
          return;
        }
        core.openPrintGanttModal($("#proGanttWrap"), filtered, {
          isPro: !unified,
          isUnified: unified,
          isWeekOnly: proGanttZoom < 22,
          zoomPx: proGanttZoom,
          slimRail: proGanttSlimRail,
          colMap
        });
      };
    }

    // Dashboard controls
    if ($("#btnProDashAddCard")) $("#btnProDashAddCard").onclick = () => openProCardModal();
    if ($("#btnProDashCal")) $("#btnProDashCal").onclick = () => core.openSmartCalendarModal();
    if ($("#btnProDashWhatsApp")) $("#btnProDashWhatsApp").onclick = () => core.sendPlanToMyWhatsApp();

    // Financeiro controls
    if ($("#btnProFinAddIncome")) $("#btnProFinAddIncome").onclick = () => openProCardModal({ type: "Recebimento", finDirection: "income" });
    if ($("#btnProFinAddExpense")) $("#btnProFinAddExpense").onclick = () => openProCardModal({ type: "Despesa", finDirection: "expense" });
    $("#proFinFilterSeg")?.querySelectorAll("button").forEach(b => {
      b.onclick = () => {
        proFinFilter = b.dataset.pffilter;
        $("#proFinFilterSeg").querySelectorAll("button").forEach(x => x.classList.toggle("active", x === b));
        renderProFinance();
      };
    });

    // Tabela controls
    if ($("#proSearch")) $("#proSearch").oninput = () => renderProTable();
    [
      "#proFilterPrio",
      "#proFilterAssignee",
      "#proFilterTravel",
      "#proFilterClient",
      "#proFilterLocation",
      "#proFilterDone",
      "#proFilterFinDir",
      "#proFilterFinStatus",
      "#proFilterDateFrom",
      "#proFilterDateTo",
      "#proFilterTripsOnly"
    ].forEach(sel => {
      if ($(sel)) $(sel).onchange = () => renderProTable();
    });
    if ($("#btnProTableClearFilters")) $("#btnProTableClearFilters").onclick = resetProTableFilters;
    if ($("#btnProTableAdd")) $("#btnProTableAdd").onclick = () => openProCardModal();
    if ($("#btnProTablePdf")) {
      $("#btnProTablePdf").onclick = () => {
        window.FeriasReport.printProTableLandscape(getFilteredProTableRows(), core.getState(), computeProTotals(), core.reportHelpers());
      };
    }

    // Parâmetros controls
    if ($("#proAssigneeAddForm")) {
      $("#proAssigneeAddForm").onsubmit = e => {
        e.preventDefault();
        const inp = $("#proNewAssigneeInput");
        const val = (inp?.value || "").trim();
        if (!val) return;
        registerProAssignee(val, true);
        if (inp) inp.value = "";
      };
    }
    if ($("#btnProQuickAddAssignee")) {
      $("#btnProQuickAddAssignee").onclick = async () => {
        const raw = await window.myplanPromptDialog?.({
          title: "Novo Responsável",
          label: "Nome do responsável",
          placeholder: "Ex: Maria Silva",
          submitLabel: "Adicionar"
        });
        if (!raw || !raw.trim()) return;
        const clean = registerProAssignee(raw, true);
        if (clean) {
          const curPrimary = ($("#pc-assignee")?.value || "").trim();
          if (!curPrimary) {
            populateProAssigneeSelect(clean, editingProTripRef?.data || null);
            if ($("#pc-assignee")) $("#pc-assignee").value = clean;
          } else {
            populateProAssigneeSelect(curPrimary, editingProTripRef?.data || null);
            proModalExtraAssignees.push({ name: clean, travels: false });
          }
          renderProModalExtraAssignees();
        }
      };
    }
    if ($("#btnProAddCardAssigneeRow")) {
      $("#btnProAddCardAssigneeRow").onclick = () => {
        const all = getAllProAssignees();
        const used = new Set([($("#pc-assignee")?.value || "").toLowerCase(), ...proModalExtraAssignees.map(e => String(e.name || "").toLowerCase())]);
        const nextPick = all.find(a => !used.has(a.toLowerCase())) || "";
        proModalExtraAssignees.push({ name: nextPick, travels: false });
        renderProModalExtraAssignees();
      };
    }
    const bindParam = (id, key, isNum = false) => {
      const el = $(id);
      if (!el) return;
      el.onchange = () => {
        const st = core.getState();
        st.params[key] = isNum ? (parseFloat(el.value) || 0) : el.value;
        core.save("Parâmetro atualizado");
      };
    };
    if ($("#pp-title")) {
      $("#pp-title").onchange = e => {
        const st = core.getState();
        st.title = e.target.value.trim() || "Projeto Profissional";
        const active = core.getActiveTrip();
        if (active) active.name = st.title;
        core.renderTripDropdown();
        core.save("Nome do projeto atualizado");
      };
    }
    bindParam("#pp-client", "clientDefault", false);
    bindParam("#pp-revenueTarget", "revenueTarget", true);
    bindParam("#pp-costBudget", "costBudget", true);
    bindParam("#pp-taxRatePct", "taxRatePct", true);
    bindParam("#pp-hourlyRate", "hourlyRate", true);
    bindParam("#pp-remTime", "calendarReminderTime", false);
    bindParam("#pp-doneColumnId", "doneColumnId", false);
    if ($("#btnProAddColumn")) $("#btnProAddColumn").onclick = () => openProColumnModal();
    if ($("#btnProQuickAddCol")) {
      $("#btnProQuickAddCol").onclick = () => {
        openProColumnModal({
          onCreated(newCol) {
            populateProColumnSelect();
            if ($("#pc-column") && newCol?.id) {
              $("#pc-column").value = newCol.id;
            }
          }
        });
      };
    }
    if ($("#btnProAddCardType")) $("#btnProAddCardType").onclick = () => openProTypeModal({});
    if ($("#btnProQuickAddType")) {
      $("#btnProQuickAddType").onclick = () => {
        openProTypeModal({
          onCreated(newType) {
            populateProTypeSelect();
            if ($("#pc-type")) {
              $("#pc-type").value = newType.id;
              updateProModalTypePreview();
              if (!editingProCardId && newType.defaultFin && newType.defaultFin !== "none" && $("#pc-finDirection")) {
                $("#pc-finDirection").value = newType.defaultFin;
                toggleProFinFields();
              }
            }
          }
        });
      };
    }
    if ($("#btnProCardDoneToggle")) {
      $("#btnProCardDoneToggle").onclick = () => {
        const curColId = $("#pc-column")?.value || "";
        const curProg = parseInt($("#pc-progress")?.value || "0", 10) || 0;
        const cardParams = editingProTripRef?.data?.params || core.getState()?.params || {};
        const doneColId = String(cardParams.doneColumnId || "");
        const cols = editingProTripRef?.data?.columns || getMergedColumns();
        const validDone = doneColId ? cols.find(c => c.id === doneColId) : null;

        proModalCompleted = !proModalCompleted;
        if (proModalCompleted) {
          if (!validDone || curColId !== validDone.id) proModalPrevColId = curColId;
          if (curProg < 100) proModalPrevProg = curProg;
          if ($("#pc-progress")) $("#pc-progress").value = "100";
          if ($("#pc-progressVal")) $("#pc-progressVal").textContent = "100%";
          if (validDone && $("#pc-column")) $("#pc-column").value = validDone.id;
        } else {
          const restoreProg = proModalPrevProg < 100 ? proModalPrevProg : 0;
          if ($("#pc-progress")) $("#pc-progress").value = String(restoreProg);
          if ($("#pc-progressVal")) $("#pc-progressVal").textContent = `${restoreProg}%`;
          if ($("#pc-column") && validDone && curColId === validDone.id && proModalPrevColId && cols.some(c => c.id === proModalPrevColId && c.id !== validDone.id)) {
            $("#pc-column").value = proModalPrevColId;
          }
        }
        updateProModalDoneBtn();
      };
    }
    if ($("#btnProSaveGeminiKey")) {
      $("#btnProSaveGeminiKey").onclick = async () => {
        const val = $("#proGeminiKeyInput").value.trim();
        if (!val) return core.toast("Cole sua Gemini API Key (AIza...).");
        try {
          await window.FeriasApi.saveIntegrations({ geminiKey: val });
          $("#proGeminiKeyInput").value = "";
          renderProParams();
          core.toast("Gemini API Key salva! IA ativada.");
        } catch (err) { core.toast("" + (err.message || err)); }
      };
    }
    if ($("#btnProSyncAllCalendar")) $("#btnProSyncAllCalendar").onclick = () => core.openSmartCalendarModal();
    if ($("#btnProDownloadAllIcs")) {
      $("#btnProDownloadAllIcs").onclick = () => {
        const st = core.getState();
        window.FeriasCalendar.downloadIcs(getProSortedActivities(), st.title, st.params?.calendarReminderTime || "09:00", core.getActiveTrip()?.id || "local", "professional");
        core.toast("Arquivo .ics baixado!");
      };
    }
    if ($("#btnProParamProfile")) $("#btnProParamProfile").onclick = () => core.openProfileModal();

    // Checklist controls
    if ($("#proFilterChecklist")) $("#proFilterChecklist").onchange = e => { proCheckFilter = e.target.value; renderProChecklist(); };
    if ($("#btnProAddCheck")) $("#btnProAddCheck").onclick = () => core.openCheckModal();

    // Modal Cartão Trello (com detecção de alterações não salvas ao sair)
    function isProCardDirty() {
      if (proModalSaved || proModalForceClose) return false;
      try {
        return (JSON.stringify(readProCardForm()) !== proModalInitialSnapshot || Boolean(window.MyPlanDeps?.hasSuccessorEdits?.()));
      } catch {
        return false;
      }
    }
    function requestCloseProCardModal() {
      const dlg = $("#proCardModal");
      if (!dlg || !dlg.open) return;
      if (!isProCardDirty()) {
        proModalForceClose = true;
        dlg.close();
        return;
      }
      window.__myplanUnsavedTarget = "pro";
      const unsavedDlg = $("#proCardUnsavedModal");
      if (unsavedDlg && !unsavedDlg.open) {
        unsavedDlg.showModal();
      } else {
        proModalForceClose = true;
        dlg.close();
      }
    }
    if ($("#btnProCardCloseX")) $("#btnProCardCloseX").onclick = () => requestCloseProCardModal();
    if ($("#btnProCardCancel")) $("#btnProCardCancel").onclick = () => requestCloseProCardModal();
    if ($("#proCardModal")) {
      $("#proCardModal").addEventListener("cancel", e => {
        if (!proModalSaved && !proModalForceClose && isProCardDirty()) {
          e.preventDefault();
          requestCloseProCardModal();
        }
      });
      $("#proCardModal").addEventListener("close", () => {
        stopProAiRecording(true);
        const dlg = $("#proCardModal");
        if (dlg && dlg.open) return;
        if (!proModalSaved) {
          proPendingPromoteSubtask = null;
        }
        const pb = $("#proPromoteBanner");
        if (pb) { pb.hidden = true; pb.innerHTML = ""; }
      });
    }
    if ($("#btnProUnsavedDiscard")) {
      $("#btnProUnsavedDiscard").onclick = () => {
        $("#proCardUnsavedModal")?.close();
        if (window.__myplanUnsavedTarget === "personal") {
          window.__myplanUnsavedTarget = "pro";
          core.discardPersonalModalChanges?.();
          return;
        }
        proModalForceClose = true;
        $("#proCardModal")?.close();
      };
    }
    if ($("#btnProUnsavedCancel")) {
      $("#btnProUnsavedCancel").onclick = () => {
        $("#proCardUnsavedModal")?.close();
        window.__myplanUnsavedTarget = "pro";
      };
    }
    if ($("#btnProUnsavedSaveExit")) {
      $("#btnProUnsavedSaveExit").onclick = () => {
        $("#proCardUnsavedModal")?.close();
        if (window.__myplanUnsavedTarget === "personal") {
          window.__myplanUnsavedTarget = "pro";
          core.savePersonalModalFromUnsaved?.();
          return;
        }
        $("#proCardForm")?.requestSubmit();
      };
    }

    // Arquivar / Desarquivar Cartão
    if ($("#btnProCardArchive")) {
      $("#btnProCardArchive").onclick = async () => {
        const id = editingProCardId;
        if (!id) return;
        const ctx = findProCardContext(id);
        if (!ctx?.activity) return;
        if (ctx.trip?.role === "viewer") return core.toast("Projeto compartilhado somente para visualização.");
        const nextArch = !Boolean(ctx.activity.archived);
        ctx.activity.archived = nextArch;
        ctx.activity.archivedAt = nextArch ? new Date().toISOString() : "";
        if (!nextArch) window.MyPlanBoardColumns?.detachCardFromArchivedColumn(ctx.data, ctx.activity, "professional");
        proModalForceClose = true;
        proModalSaved = true;
        $("#proCardModal")?.close();
        await core.saveTripRecord(ctx.trip, nextArch ? `Cartão "${ctx.activity.name || "Sem título"}" arquivado!` : `Cartão "${ctx.activity.name || "Sem título"}" desarquivado!`);
        if ($("#proArchivedCardsModal")?.open) renderArchivedCardsModal();
        if ($("#proAllCardsModal")?.open) renderAllCardsModal();
      };
    }

    // Busca Global no Topo do Site (Desktop + Overlay Lupa Mobile < 768px)
    (function bindGlobalCardSearch() {
      const inp = $("#globalCardSearchInput");
      const dd = $("#globalCardSearchDropdown");
      const wrap = $("#globalCardSearchWrap");
      const mobToggle = $("#btnMobileSearchToggle");
      const mobClose = $("#btnMobileSearchClose");
      if (!inp || !dd || inp.dataset.gsBound) return;
      inp.dataset.gsBound = "1";

      const closeDd = () => { dd.hidden = true; dd.innerHTML = ""; };
      const closeMobileSearch = () => {
        closeDd();
        if (wrap) wrap.classList.remove("is-mobile-open");
        if (mobToggle) mobToggle.setAttribute("aria-expanded", "false");
      };
      const openMobileSearch = () => {
        if (!wrap) return;
        wrap.classList.add("is-mobile-open");
        if (mobToggle) mobToggle.setAttribute("aria-expanded", "true");
        requestAnimationFrame(() => {
          inp.focus();
          if (inp.value.trim()) renderResults();
        });
      };

      if (mobToggle) {
        mobToggle.onclick = e => {
          e.stopPropagation();
          if (wrap?.classList.contains("is-mobile-open")) closeMobileSearch();
          else openMobileSearch();
        };
      }
      if (mobClose) {
        mobClose.onclick = e => {
          e.stopPropagation();
          inp.value = "";
          closeMobileSearch();
          mobToggle?.focus?.();
        };
      }

      const renderResults = () => {
        const q = (inp.value || "").trim().toLowerCase();
        if (!q) { closeDd(); return; }
        const inPersonal = isPersonalMode();
        const allCards = inPersonal && core.getPersonalAllActivities
          ? core.getPersonalAllActivities({ includeArchived: true })
          : getProSortedActivities({ includeArchived: true });
        const matches = allCards.filter(c => {
          const hay = [
            c.name || "", c.notes || "", c.client || "",
            c.location || "", c.from || "", c.to || "",
            c.assignee || "", c.columnTitle || ""
          ].join(" ").toLowerCase();
          return hay.includes(q);
        }).slice(0, 20);

        if (!matches.length) {
          dd.innerHTML = `<div class="global-search-empty">Nenhum cartão encontrado para "${core.esc(inp.value.trim())}".</div>`;
          dd.hidden = false;
          return;
        }
        dd.innerHTML = matches.map(c => {
          const hasList = Boolean(c.columnId && c.columnTitle);
          const hasDate = Boolean(c.start || c.end);
          const dtStr = hasDate
            ? `${c.start ? core.fmtBR(c.start) : ""}${c.end && c.end !== c.start ? ` → ${core.fmtBR(c.end)}` : ""}`
            : "Sem data";
          const badges = [];
          if (c.archived) badges.push(`<span class="global-search-badge is-archived">Arquivado</span>`);
          if (!hasList) badges.push(`<span class="global-search-badge is-nolist">Sem lista</span>`);
          return `<button type="button" class="global-search-item" data-gs-card="${core.esc(c.id)}">
            <div class="global-search-item-top">
              <span class="global-search-item-title">${core.esc(c.name || "Sem título")}</span>
              <span class="global-search-badges">${badges.join("")}</span>
            </div>
            <div class="global-search-item-meta">
              <span>${hasList ? `${core.esc(c.columnTitle)}` : "Sem lista"}</span>
              <span><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='3' y='4' width='18' height='18' rx='2'/><path d='M16 2v4'/><path d='M8 2v4'/><path d='M3 10h18'/></svg> ${core.esc(dtStr)}</span>
              ${c.assignee ? `<span><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='8' r='4'/><path d='M4 20c0-3.8 3.6-6 8-6s8 2.2 8 6'/></svg> ${core.esc(c.assignee)}</span>` : ""}
            </div>
          </button>`;
        }).join("");
        dd.hidden = false;
        dd.querySelectorAll("[data-gs-card]").forEach(btn => {
          btn.onclick = () => {
            const cid = btn.dataset.gsCard;
            inp.value = "";
            closeMobileSearch();
            if (isPersonalMode()) core.openModal(cid);
            else openProCardModal(cid);
          };
        });
      };

      inp.addEventListener("input", renderResults);
      inp.addEventListener("focus", () => { if (inp.value.trim()) renderResults(); });
      inp.addEventListener("keydown", e => {
        if (e.key === "Escape") { closeMobileSearch(); inp.blur(); }
        else if (e.key === "Enter") {
          const first = dd.querySelector("[data-gs-card]");
          if (first) { e.preventDefault(); first.click(); }
        }
      });
      document.addEventListener("click", e => {
        if (wrap && !wrap.contains(e.target) && (!mobToggle || !mobToggle.contains(e.target))) {
          closeMobileSearch();
        }
      });
    })();

    // Modais: Mostrar todos os cartões & Mostrar cartões arquivados
    if ($("#btnProAllCardsClose")) $("#btnProAllCardsClose").onclick = () => $("#proAllCardsModal")?.close();
    if ($("#btnProAllCardsFooterClose")) $("#btnProAllCardsFooterClose").onclick = () => $("#proAllCardsModal")?.close();
    if ($("#proAllCardsSearch")) $("#proAllCardsSearch").oninput = () => renderAllCardsModal();
    if ($("#proAllCardsFilterSeg")) {
      $("#proAllCardsFilterSeg").querySelectorAll("button").forEach(b => {
        b.onclick = () => {
          $("#proAllCardsFilterSeg").querySelectorAll("button").forEach(x => x.classList.toggle("active", x === b));
          renderAllCardsModal();
        };
      });
    }
    if ($("#btnProArchivedClose")) $("#btnProArchivedClose").onclick = () => $("#proArchivedCardsModal")?.close();
    if ($("#btnProArchivedFooterClose")) $("#btnProArchivedFooterClose").onclick = () => $("#proArchivedCardsModal")?.close();
    if ($("#proArchivedCardsSearch")) $("#proArchivedCardsSearch").oninput = () => renderArchivedCardsModal();
    if ($("#pc-progress")) {
      $("#pc-progress").oninput = e => {
        const val = parseInt(e.target.value, 10) || 0;
        if ($("#pc-progressVal")) $("#pc-progressVal").textContent = `${val}%`;
        if (val >= 100 && !proModalCompleted) {
          proModalCompleted = true;
          updateProModalDoneBtn();
        } else if (val < 100 && proModalCompleted) {
          proModalCompleted = false;
          proModalPrevProg = val;
          updateProModalDoneBtn();
        }
      };
    }
    if ($("#pc-type")) {
      $("#pc-type").onchange = e => {
        const tInfo = getProTypeInfo(e.target.value);
        if (!editingProCardId && tInfo.defaultFin !== "none") {
          $("#pc-finDirection").value = tInfo.defaultFin;
          toggleProFinFields();
        }
        updateProModalTypePreview();
        updateProModalCalLink();
      };
    }
    if ($("#pc-finDirection")) $("#pc-finDirection").onchange = toggleProFinFields;
    if ($("#btnProAddSubtask")) {
      const addSub = () => {
        const inp = $("#pc-newSubtask");
        const txt = inp ? inp.value.trim() : "";
        if (!txt) return;
        proModalSubtasks.push({ id: core.uid(), text: txt, done: false });
        inp.value = "";
        renderProModalSubtasks();
        if (inp && document.activeElement === inp) requestAnimationFrame(() => inp.scrollIntoView({ block: "center", inline: "nearest" }));
      };
      $("#btnProAddSubtask").onclick = addSub;
      if ($("#pc-newSubtask")) {
        $("#pc-newSubtask").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); addSub(); } };
      }
    }
    async function uploadFilesToProCardModal(files, { isTemp = false } = {}) {
      if (!files || !files.length) return;
      const tTripId = (!$("#pc-targetTripWrap")?.hidden && $("#pc-targetTrip")?.value)
        ? $("#pc-targetTrip").value
        : (editingProTripRef?.id || core.getActiveTrip()?.id || "local");
      const loadEl = $("#pc-attachLoading");
      const loadTxt = $("#pc-attachLoadingText");
      const btn = $("#btnProAttachFile");
      if (btn) btn.disabled = true;
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        try {
          if (loadEl) loadEl.hidden = false;
          if (loadTxt) loadTxt.textContent = `Carregando arquivo "${f.name}" (${i + 1}/${files.length})...`;
          const baseTxt = loadTxt ? loadTxt.textContent : "";
          const up = await window.FeriasApi.uploadAttachment(tTripId, proModalDraftId, f, { onProgress: pc => { if (loadTxt) loadTxt.textContent = `${baseTxt} ${Math.floor(pc * 100)}%`; } });
          const rec = {
            ...up,
            size: up.size || f.size || 0,
            mimeType: up.mimeType || f.type || "",
            uploadedAt: up.uploadedAt || new Date().toISOString()
          };
          proModalAttachments.push(rec);
          if (isTemp && rec.id) proModalTempUploadIds.push(rec.id);
          renderProModalAttachments();
          core.toast(`"${f.name}" anexado`);
        } catch (err) { core.toast("" + (err.message || err)); }
      }
      if (loadEl) loadEl.hidden = true;
      if (btn) btn.disabled = false;
    }

    if ($("#btnProAttachFile")) $("#btnProAttachFile").onclick = () => $("#pc-attachInput").click();
    if ($("#pc-attachInput")) {
      $("#pc-attachInput").onchange = async e => {
        const files = [...(e.target.files || [])];
        if (!files.length) return;
        await uploadFilesToProCardModal(files, { isTemp: !editingProCardId });
        e.target.value = "";
      };
    }

    // Limpeza de uploads temporários se o modal for fechado/cancelado sem salvar
    if ($("#proCardModal")) {
      $("#proCardModal").addEventListener("close", () => {
        if (!proModalSaved && proModalTempUploadIds.length && window.FeriasApi?.deleteAttachment) {
          const toClean = proModalTempUploadIds.slice();
          proModalTempUploadIds = [];
          toClean.forEach(id => { window.FeriasApi.deleteAttachment(id).catch(() => {}); });
        }
      });
      // Permitir soltar arquivos diretamente dentro do modal de cartão já aberto
      $("#proCardModal").addEventListener("dragover", e => {
        if (e.dataTransfer?.types && [...e.dataTransfer.types].includes("Files")) {
          e.preventDefault();
          e.stopPropagation();
        }
      });
      $("#proCardModal").addEventListener("drop", async e => {
        const files = [...(e.dataTransfer?.files || [])];
        if (!files.length) return;
        e.preventDefault();
        e.stopPropagation();
        await uploadFilesToProCardModal(files, { isTemp: !editingProCardId });
      });
    }

    // PARTE 2: Botão "Ler anexos com IA e inserir na Descrição" (preserva texto existente!)
    if ($("#btnProCardAiReadAttachments")) {
      $("#btnProCardAiReadAttachments").onclick = async () => {
        const allAtts = [...proModalAttachments, ...proModalTickets];
        if (!allAtts.length) return core.toast("Anexe pelo menos 1 arquivo antes de ler com IA.");
        const btn = $("#btnProCardAiReadAttachments");
        const stEl = $("#pc-aiReadStatus");
        const origText = btn.textContent;
        btn.disabled = true;
        btn.textContent = "Lendo anexos com IA...";
        if (stEl) {
          stEl.hidden = false;
          stEl.className = "modal-ai-status is-loading";
          stEl.innerHTML = `<span class="ai-spinner" aria-hidden="true"></span><span>Analisando ${allAtts.length} ${allAtts.length === 1 ? "anexo" : "anexos"} com Gemini AI...</span>`;
        }
        try {
          const res = await window.FeriasApi.aiSummarizeAttachments({
            cardTitle: ($("#pc-name")?.value || "").trim(),
            attachments: allAtts.map(a => ({
              id: a.id || "",
              fileName: a.fileName || a.name || "",
              mimeType: a.mimeType || "",
              isLink: Boolean(a.isLink),
              url: a.url || "",
              dataUrl: a.dataUrl || ""
            }))
          });
          const summary = String(res?.summary || "").trim();
          if (!summary) throw new Error("A IA não retornou resumo.");
          const notesEl = $("#pc-notes");
          if (notesEl) {
            const existing = notesEl.value || "";
            if (!existing.trim()) {
              notesEl.value = summary;
            } else {
              // Regra obrigatória: preserva texto existente, pula uma linha (\n\n) e inicia o resumo abaixo
              notesEl.value = existing.replace(/\s+$/, "") + "\n\n" + summary;
            }
            notesEl.scrollTop = notesEl.scrollHeight;
          }
          if (stEl) {
            stEl.className = "modal-ai-status";
            stEl.innerHTML = `Resumo inserido na Descrição (${(res?.filesRead || []).length} ${(res?.filesRead || []).length === 1 ? "anexo lido" : "anexos lidos"}).`;
          }
          core.toast("Resumo dos anexos inserido na Descrição!");
        } catch (err) {
          if (stEl) {
            stEl.className = "modal-ai-status is-error";
            stEl.textContent = "" + (err.message || "Falha ao ler anexos com IA.");
          }
          core.toast("" + (err.message || "Falha ao ler anexos com IA."));
        } finally {
          btn.disabled = (proModalAttachments.length + proModalTickets.length) === 0;
          btn.textContent = origText;
        }
      };
    }

    // PARTE 3: Botão de Encaminhar para WhatsApp no topo de cada Cartão
    // v160: menu do WhatsApp no cartão — enviar resumo completo, compartilhar ou copiar o link
    if ($("#btnProCardHeadWhatsApp")) {
      $("#btnProCardHeadWhatsApp").onclick = e => {
        const btn = e.currentTarget;
        const info = () => {
          const ctx = editingProCardId ? findProCardContext(editingProCardId) : null;
          const saved = ctx?.activity || {};
          const val = id => ($(id)?.value ?? "").toString().trim();
          const card = { ...saved, name: val("#pc-name") || saved.name || "", notes: $("#pc-notes") ? val("#pc-notes") : saved.notes, start: val("#pc-start") || saved.start || "", end: val("#pc-end") || saved.end || "" };
          const trip = ctx?.trip || core.getActiveTrip();
          const cols = trip?.data?.columns || getMergedColumns();
          const col = cols.find(c => c.id === saved.columnId);
          return { trip, card, mode: "professional", listName: col?.title || "", done: ctx ? isCardDone(saved, cols, trip?.data?.params || null) : false };
        };
        if (window.MyPlanCardShare) window.MyPlanCardShare.open(btn, info);
      };
    }

    // PARTE 5.2: Modal de Renomeação de Anexos
    if ($("#renameAttForm")) {
      const closeRen = () => { renameAttPendingCb = null; $("#renameAttModal")?.close(); };
      if ($("#btnRenameAttClose")) $("#btnRenameAttClose").onclick = closeRen;
      if ($("#btnRenameAttCancel")) $("#btnRenameAttCancel").onclick = closeRen;
      $("#renameAttForm").onsubmit = async e => {
        e.preventDefault();
        const base = ($("#renameAttInput")?.value || "").trim();
        if (!base) return core.toast("Informe um nome válido.");
        const fullName = base + (renameAttPendingExt || "");
        const cb = renameAttPendingCb;
        renameAttPendingCb = null;
        $("#renameAttModal")?.close();
        if (cb) await cb(fullName);
      };
    }

    // PARTE 1: Drag & Drop Global (funciona em qualquer tela do aplicativo)
    (function setupGlobalDragAndDrop() {
      if (window.__myplanGlobalDropBound) return;
      window.__myplanGlobalDropBound = true;
      const overlay = $("#globalDropOverlay");
      let dragDepth = 0;

      const isExternalFileDrag = e => {
        // v202: arquivo solto no chat da Ziza é anexo da conversa, não um cartão novo
        if (e.target?.closest?.(".zc-panel, dialog.pm-afd")) return false;
        const types = e.dataTransfer?.types ? [...e.dataTransfer.types] : [];
        return types.includes("Files");
      };
      const hasBlockingModalOpen = () => Boolean(
        $("#proCardModal")?.open ||
        $("#proMinuteEditorModal")?.open ||
        $("#modal")?.open ||
        $("#authView")?.hidden === false
      );
      const showOverlay = () => {
        if (!overlay) return;
        overlay.hidden = false;
        overlay.setAttribute("aria-hidden", "false");
      };
      const hideOverlay = () => {
        dragDepth = 0;
        if (!overlay) return;
        overlay.hidden = true;
        overlay.setAttribute("aria-hidden", "true");
      };

      window.addEventListener("dragenter", e => {
        if (!isExternalFileDrag(e)) return;
        if (hasBlockingModalOpen()) return;
        e.preventDefault();
        dragDepth++;
        showOverlay();
      }, true);

      window.addEventListener("dragover", e => {
        if (!isExternalFileDrag(e)) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
        if (!hasBlockingModalOpen()) showOverlay();
      }, true);

      window.addEventListener("dragleave", e => {
        if (!isExternalFileDrag(e)) return;
        dragDepth = Math.max(0, dragDepth - 1);
        if (dragDepth === 0 || (e.clientX <= 0 && e.clientY <= 0)) {
          hideOverlay();
        }
      }, true);

      window.addEventListener("drop", async e => {
        if (!isExternalFileDrag(e)) return;
        const files = [...(e.dataTransfer?.files || [])];
        hideOverlay();
        if (hasBlockingModalOpen()) return;
        e.preventDefault();
        if (!files.length) return;
        if (isPersonalMode() && core.openPersonalModalWithFiles) {
          await core.openPersonalModalWithFiles(files);
          return;
        }
        openProCardModal();
        const nameInput = $("#pc-name");
        if (nameInput && !nameInput.value.trim()) {
          const { base } = splitFileNameExt(files[0].name, false);
          nameInput.value = base || files[0].name;
        }
        await uploadFilesToProCardModal(files, { isTemp: true });
      }, true);

      window.addEventListener("blur", hideOverlay);
      window.addEventListener("keydown", e => { if (e.key === "Escape") hideOverlay(); });
    })();

    // PARTE 4: Eventos da Integração com Google Drive
    if ($("#btnProDriveConnect")) {
      $("#btnProDriveConnect").onclick = async () => {
        const clientId = window.FeriasApi?.getGoogleClientId?.() || "";
        if (!clientId) return core.toast("Google OAuth Client ID não configurado.");
        const btn = $("#btnProDriveConnect");
        btn.disabled = true;
        btn.textContent = "Conectando...";
        try {
          const res = await window.MyPlanDrive.connect(clientId, true);
          const st = core.getState();
          st.params = st.params || {};
          st.params.drive = { ...(st.params.drive || {}), connectedEmail: res.email || "" };
          await window.FeriasApi.saveIntegrations({ driveConnectedEmail: res.email || "" }).catch(() => {});
          renderProDriveParams(st);
          core.toast(`Google Drive conectado${res.email ? ` (${res.email})` : ""}!`);
        } catch (err) {
          core.toast("" + (err.message || "Falha ao conectar Google Drive."));
        } finally {
          btn.disabled = false;
          btn.textContent = "Conectar Google Drive";
        }
      };
    }
    if ($("#btnProDriveDisconnect")) {
      $("#btnProDriveDisconnect").onclick = async () => {
        window.MyPlanDrive?.disconnect?.();
        const st = core.getState();
        if (st.params?.drive) st.params.drive.connectedEmail = "";
        await window.FeriasApi.saveIntegrations({ driveConnectedEmail: "" }).catch(() => {});
        renderProDriveParams(st);
        core.toast("Google Drive desconectado.");
      };
    }
    if ($("#btnProDrivePickFolder")) {
      $("#btnProDrivePickFolder").onclick = () => openDriveFolderPickerModal();
    }
    if ($("#btnDrivePickerClose")) $("#btnDrivePickerClose").onclick = () => $("#driveFolderPickerModal")?.close();
    if ($("#btnDrivePickerCancel")) $("#btnDrivePickerCancel").onclick = () => $("#driveFolderPickerModal")?.close();
    if ($("#btnDrivePickerSearch")) {
      $("#btnDrivePickerSearch").onclick = () => loadDrivePickerFolders($("#drivePickerSearch")?.value || "");
    }
    if ($("#drivePickerSearch")) {
      $("#drivePickerSearch").onkeydown = e => {
        if (e.key === "Enter") { e.preventDefault(); loadDrivePickerFolders(e.target.value || ""); }
      };
    }
    if ($("#btnProSaveDriveConfig")) {
      $("#btnProSaveDriveConfig").onclick = async () => {
        const raw = ($("#proDriveFolderInput")?.value || "").trim();
        const folderId = window.MyPlanDrive?.extractFolderId ? window.MyPlanDrive.extractFolderId(raw) : raw;
        if (raw && !folderId) {
          return core.toast("URL ou ID de pasta do Google Drive inválido. Cole o link completo da pasta ou o ID.");
        }
        const st = core.getState();
        st.params = st.params || {};
        st.params.drive = {
          ...(st.params.drive || {}),
          folderId: folderId || "",
          folderUrl: raw || ""
        };
        const integPayload = isPersonalMode()
          ? { personalDriveFolderId: folderId || "", personalDriveFolderUrl: raw || "" }
          : { driveFolderId: folderId || "", driveFolderUrl: raw || "" };
        await window.FeriasApi.saveIntegrations(integPayload).catch(() => {});
        core.save("Configuração do Google Drive salva!");
        renderProDriveParams(st);
      };
    }
    if ($("#btnProSyncDriveNow")) {
      $("#btnProSyncDriveNow").onclick = () => syncGoogleDrive();
    }
    if ($("#btnProAttachLink")) {
      $("#btnProAttachLink").onclick = async () => {
        const res = await window.myplanPromptDialog?.({
          title: "Anexar Link ao Cartão",
          label: "URL do documento, Figma, Drive ou reunião (https://...)",
          placeholder: "https://...",
          inputType: "url",
          secondLabel: "Nome curto do link (opcional)",
          secondPlaceholder: "Ex: Apresentação Q3",
          submitLabel: "Anexar Link"
        });
        if (!res || !res.value) return;
        const cleanUrl = res.value.trim();
        if (!/^https?:\/\//i.test(cleanUrl)) return core.toast("Informe um link iniciando com http:// ou https://");
        const name = (res.secondValue || "").trim() || cleanUrl.replace(/^https?:\/\//, "").slice(0, 32) || cleanUrl;
        proModalAttachments.push({ id: core.uid(), isLink: true, fileName: name, url: cleanUrl, uploadedAt: new Date().toISOString() });
        renderProModalAttachments();
      };
    }
    if ($("#btnProHeadCal")) {
      $("#btnProHeadCal").onclick = async () => {
        const a = { id: editingProCardId || proModalDraftId, ...readProCardForm() };
        const pickedId = $("#pc-targetTrip")?.value;
        const targetTrip = (pickedId && core.resolveTripRefById ? await core.resolveTripRefById(pickedId) : null) || editingProTripRef || core.getActiveTrip();
        const cols = targetTrip?.data?.columns || getMergedColumns();
        a.columnTitle = cols.find(c => c.id === a.columnId)?.title || "";
        await core.syncSingleActivityToCalendar(a, targetTrip);
      };
    }

    // Botão Reunião (Google Meet) no topo do cartão Profissional
    const syncMeetQuickActions = () => {
      const urlVal = ($("#pmeet-url")?.value || "").trim();
      const bar = $("#pmeetQuickActions");
      const joinEl = $("#btnPmeetJoin");
      const valid = /^https?:\/\//i.test(urlVal);
      if (bar) bar.hidden = !valid;
      if (joinEl && valid) joinEl.href = urlVal;
    };
    if ($("#btnProHeadMeet")) {
      $("#btnProHeadMeet").onclick = () => {
        const dlg = $("#proMeetModal");
        if (!dlg) return;
        const existingMeet = proModalAttachments.find(a => a && (a.isMeet || /meet\.google\.com/i.test(String(a.url || ""))));
        const cardTitle = ($("#pc-name")?.value || "").trim() || "Reunião";
        if ($("#pmeet-title")) $("#pmeet-title").value = existingMeet?.fileName || cardTitle;
        if ($("#pmeet-date")) $("#pmeet-date").value = existingMeet?.meetDate || $("#pc-start")?.value || "";
        if ($("#pmeet-time")) $("#pmeet-time").value = existingMeet?.meetTime || $("#pc-startTime")?.value || "";
        if ($("#pmeet-notes")) $("#pmeet-notes").value = existingMeet?.meetNotes || $("#pc-location")?.value || "";
        if ($("#pmeet-url")) $("#pmeet-url").value = existingMeet?.url || $("#pc-meetingLink")?.value || "";
        if ($("#pmeetHelperHint")) $("#pmeetHelperHint").hidden = true;
        syncMeetQuickActions();
        dlg.showModal();
      };
    }
    if ($("#pmeet-url")) $("#pmeet-url").oninput = syncMeetQuickActions;
    if ($("#btnPmeetClose")) $("#btnPmeetClose").onclick = () => $("#proMeetModal")?.close();
    if ($("#btnPmeetCancel")) $("#btnPmeetCancel").onclick = () => $("#proMeetModal")?.close();
    if ($("#btnPmeetCreateNew")) {
      // v161: cria a sala de verdade pela API do Google Agenda (com evento na agenda);
      // se o Google não estiver disponível neste servidor, abre o meet.google.com/new como antes.
      $("#btnPmeetCreateNew").onclick = async e => {
        const btn = e.currentTarget;
        const fallback = () => {
          window.open("https://meet.google.com/new", "_blank", "noopener");
          if ($("#pmeetHelperHint")) $("#pmeetHelperHint").hidden = false;
          setTimeout(() => $("#pmeet-url")?.focus(), 80);
        };
        const G = window.MyPlanGcalAuto;
        if (!G?.createMeet || !window.FeriasApi?.isServer?.()) return fallback();
        const trip = editingProTripRef || core.getActiveTrip();
        const old = btn.innerHTML;
        btn.disabled = true;
        btn.setAttribute("aria-busy", "true");
        try {
          const r = await G.createMeet({
            tripId: trip?.id || "",
            cardId: editingProCardId || "",
            title: ($("#pmeet-title")?.value || "").trim() || ($("#pc-name")?.value || "").trim(),
            date: ($("#pmeet-date")?.value || "").trim(),
            time: ($("#pmeet-time")?.value || "").trim(),
            notes: ($("#pmeet-notes")?.value || "").trim()
          });
          if ($("#pmeet-url")) $("#pmeet-url").value = r.meetUrl;
          syncMeetQuickActions();
          core.toast(window.MyPlanI18n?.t ? window.MyPlanI18n.t("gcal.meet.created", null, "Sala do Google Meet criada e marcada na sua agenda.") : "Sala do Google Meet criada e marcada na sua agenda.");
        } catch (err) {
          if (err.code === "CANCELLED" || err.code === "SCOPE_NOT_GRANTED") core.toast(window.MyPlanI18n?.t ? window.MyPlanI18n.t("gcal.meet.needGoogle", null, "Para criar a sala automaticamente, autorize o Google Agenda.") : "Para criar a sala automaticamente, autorize o Google Agenda.");
          else if (err.code === "GOOGLE_NOT_CONFIGURED" || err.code === "GSI") fallback();
          else core.toast(err.message);
        } finally {
          btn.disabled = false;
          btn.removeAttribute("aria-busy");
          btn.innerHTML = old;
        }
      };
    }
    if ($("#btnPmeetCopy")) {
      $("#btnPmeetCopy").onclick = async () => {
        const u = ($("#pmeet-url")?.value || "").trim();
        if (!u) return;
        try { await navigator.clipboard.writeText(u); core.toast("Link do Google Meet copiado!"); }
        catch { core.toast("" + u); }
      };
    }
    if ($("#btnPmeetWhatsApp")) {
      $("#btnPmeetWhatsApp").onclick = () => {
        const u = ($("#pmeet-url")?.value || "").trim();
        if (!u) return core.toast("Informe o link do Google Meet primeiro.");
        window.open(buildMeetWhatsAppUrl({
          title: $("#pmeet-title")?.value,
          date: $("#pmeet-date")?.value,
          time: $("#pmeet-time")?.value,
          url: u
        }), "_blank", "noopener");
      };
    }
    if ($("#btnPmeetOpenMinute")) {
      $("#btnPmeetOpenMinute").onclick = () => {
        const u = ($("#pmeet-url")?.value || "").trim();
        $("#proMeetModal")?.close();
        openMinuteForMeet({
          title: $("#pmeet-title")?.value,
          date: $("#pmeet-date")?.value,
          time: $("#pmeet-time")?.value,
          url: u
        });
      };
    }
    if ($("#proMeetForm")) {
      $("#proMeetForm").onsubmit = e => {
        e.preventDefault();
        const title = ($("#pmeet-title")?.value || "").trim() || "Reunião Google Meet";
        const date = ($("#pmeet-date")?.value || "").trim();
        const time = ($("#pmeet-time")?.value || "").trim();
        const notes = ($("#pmeet-notes")?.value || "").trim();
        const url = ($("#pmeet-url")?.value || "").trim();
        if (!/^https?:\/\//i.test(url)) return core.toast("Informe um link válido iniciando com https://");
        if ($("#pc-meetingLink")) $("#pc-meetingLink").value = url;
        const idx = proModalAttachments.findIndex(a => a && (a.isMeet || /meet\.google\.com/i.test(String(a.url || ""))));
        const rec = {
          id: idx >= 0 ? proModalAttachments[idx].id : core.uid(),
          isLink: true,
          isMeet: true,
          fileName: title,
          url,
          meetDate: date,
          meetTime: time,
          meetNotes: notes,
          uploadedAt: new Date().toISOString()
        };
        if (idx >= 0) proModalAttachments[idx] = rec;
        else proModalAttachments.unshift(rec);
        renderProModalAttachments();
        $("#proMeetModal")?.close();
        core.toast("Reunião Google Meet vinculada aos Anexos/Links do cartão!");
      };
    }
    if ($("#btnProHeadWallet")) {
      $("#btnProHeadWallet").onclick = () => {
        const a = { id: editingProCardId || proModalDraftId, ...readProCardForm() };
        const cols = getMergedColumns();
        a.columnTitle = cols.find(c => c.id === a.columnId)?.title || "";
        const selTitle = $("#pc-targetTrip")?.selectedOptions?.[0]?.textContent?.replace(/\s*\(.*\)$/, "") || editingProTripRef?.data?.title || core.getState().title;
        if (core.openWalletPassDirect) core.openWalletPassDirect(a, selTitle, $("#btnProHeadWallet"));
      };
    }
    if ($("#btnProCalDirect")) {
      $("#btnProCalDirect").onclick = async () => {
        const a = { id: editingProCardId || proModalDraftId, ...readProCardForm() };
        const cols = getMergedColumns();
        a.columnTitle = cols.find(c => c.id === a.columnId)?.title || "";
        await core.syncSingleActivityToCalendar(a, editingProTripRef);
      };
    }
    if ($("#btnProCalIcs")) {
      $("#btnProCalIcs").onclick = () => {
        const a = { id: editingProCardId || proModalDraftId, ...readProCardForm() };
        window.FeriasCalendar.downloadIcs([a], core.getState().title, core.getState().params?.calendarReminderTime || "09:00", editingProTripRef?.id || core.getActiveTrip()?.id || "local", "professional");
      };
    }
    /* v116: Bizagi Pro — salva o cartão (inclusive novo) e abre o fluxo pré-preenchido */
    const goProCardBizagi = (forceNew) => {
      const cardId = editingProCardId || "";
      if (editingProTripRef?.role === "viewer" || core.getActiveTrip?.()?.role === "viewer") {
        if (!cardId) return;
        $("#proCardModal").close();
        openBizagiForCard(cardId, { forceNew: false });
        return;
      }
      proPendingBizagiAfterSave = { forceNew: Boolean(forceNew) };
      $("#proCardForm").requestSubmit();
    };
    if ($("#btnProCardBizagi")) $("#btnProCardBizagi").onclick = () => goProCardBizagi(false);
    /* v155: Mapa Mental do cartão — salva o cartão e abre/cria o mapa dele */
    if ($("#btnProCardMindmap")) {
      $("#btnProCardMindmap").onclick = () => {
        const cardId = editingProCardId || "";
        if (editingProTripRef?.role === "viewer" || core.getActiveTrip?.()?.role === "viewer") {
          if (!cardId) return;
          $("#proCardModal").close();
          openMindmapForCard(cardId);
          return;
        }
        proPendingMindmapAfterSave = true;
        $("#proCardForm").requestSubmit();
      };
    }
    if ($("#btnProCardBizagiNew")) $("#btnProCardBizagiNew").onclick = () => goProCardBizagi(true);
    if ($("#btnProCardPresentation")) {
      $("#btnProCardPresentation").onclick = async () => {
        const pres = window.MyPlanCardPresentation || await window.MyPlanUtils?.loadLazyModule?.("cardPresentation");
        if (!pres) return core.toast(tPro("common.moduleLoadError", null, "Não foi possível carregar este recurso. Verifique a conexão."));
        const ctx = editingProCardId ? findProCardContext(editingProCardId) : null;
        const formCard = { id: editingProCardId || proModalDraftId, ...readProCardForm() };
        const baseCard = ctx?.activity ? { ...ctx.activity, ...formCard } : formCard;
        const st = editingProTripRef?.data || core.getState();
        const cols = getMergedColumns();
        const colTitle = cols.find(col => col.id === baseCard.columnId)?.title || baseCard.columnTitle || "";
        pres.openForCard({
          card: { ...baseCard, columnTitle: colTitle },
          state: st,
          mode: "professional",
          tripId: ctx?.trip?.id || editingProTripRef?.id || core.getActiveTrip?.()?.id || ""
        });
      };
    }

    if ($("#btnProCardDelete")) {
      $("#btnProCardDelete").onclick = () => {
        const id = editingProCardId;
        if (!id) return;
        const ctx = findProCardContext(id);
        if (!ctx) return;
        if (ctx.trip?.role === "viewer") return core.toast("Projeto compartilhado somente para visualização.");
        if (!confirm(tPro("pm.trash.confirmMove", { name: ctx.activity?.name || "" }, `Mover o cartão "${ctx.activity?.name || ""}" para a Lixeira? Ele pode ser restaurado por 30 dias.`))) return;
        proModalForceClose = true;
        $("#proCardModal").close();
        trashProCard(ctx, id);
      };
    }
    if ($("#btnProCardDuplicate")) {
      $("#btnProCardDuplicate").onclick = async () => {
        const target = editingProTripRef || core.getActiveTrip();
        if (target?.role === "viewer") return core.toast(tPro("common.viewOnly", null, "Somente visualização."));
        const btn = $("#btnProCardDuplicate");
        btn.disabled = true;
        try {
          const a = await cloneProCardIndependent({ ...readProCardForm() }, target);
          a.name += tPro("card.copySuffix", null, " (cópia)");
          target.data.activities.push(a);
          $("#proCardModal").close();
          core.saveTripRecord(target, tPro("card.duplicatedToast", null, "Cartão duplicado"));
        } catch (err) {
          core.toast(String(err?.message || err));
        } finally {
          btn.disabled = false;
        }
      };
    }
    if ($("#proCardForm")) {
      $("#proCardForm").onsubmit = async e => {
        e.preventDefault();
        const chosenMode = $("#pc-targetMode")?.value || "professional";
        const pickedId = ($("#pc-targetTrip") && !$("#pc-targetTripWrap")?.hidden) ? $("#pc-targetTrip").value : "";
        const sourceTrip = editingProTripRef || core.getActiveTrip();

        const data = readProCardForm();
        data.completed = Boolean(proModalCompleted || data.progress >= 100);
        data.prevColumnId = proModalPrevColId || "";
        data.prevProgress = proModalPrevProg;
        if (data.completed && data.progress < 100) data.progress = 100;

        if (chosenMode === "personal") {
          if (editingProCardId && sourceTrip?.role === "viewer") {
            return core.toast("Projeto de origem somente para visualização.");
          }
          const targetPersonalTrip = core.ensureTargetTripForMode
            ? await core.ensureTargetTripForMode(pickedId, "personal")
            : null;
          if (!targetPersonalTrip) return core.toast("Não foi possível encontrar o calendário pessoal de destino.");
          if (targetPersonalTrip.role === "viewer") return core.toast("Calendário pessoal de destino somente para visualização.");

          const orig = (editingProCardId && sourceTrip?.data?.activities)
            ? (sourceTrip.data.activities.find(x => x.id === editingProCardId) || {})
            : {};
          const converted = core.convertProCardToPersonalActivity
            ? core.convertProCardToPersonalActivity({ ...orig, ...data, id: editingProCardId || proModalDraftId || core.uid() })
            : { ...orig, ...data, id: editingProCardId || proModalDraftId || core.uid(), start: data.start || core.fmtISO(new Date()), end: data.end || data.start || core.fmtISO(new Date()) };
          converted.relatedCardIds = [];

          if (editingProCardId && sourceTrip?.data?.activities) {
            sourceTrip.data.activities = sourceTrip.data.activities.filter(x => x.id !== editingProCardId);
            cleanupRemovedProCardRelations(editingProCardId, sourceTrip);
          }
          if (!Array.isArray(targetPersonalTrip.data.activities)) targetPersonalTrip.data.activities = [];
          targetPersonalTrip.data.activities.push(converted);
          const promotedPers = completePromoteProSubtask(targetPersonalTrip);
          proModalSaved = true;
          proModalTempUploadIds = [];
          $("#proCardModal").close();
          if (editingProCardId && sourceTrip && sourceTrip.id !== targetPersonalTrip.id) {
            await core.saveTripRecord(sourceTrip, "");
          }
          await core.saveTripRecord(targetPersonalTrip, promotedPers
            ? `Novo cartão criado em Pessoal e item removido do checklist original!`
            : `Cartão migrado para Pessoal ("${targetPersonalTrip.data?.title || targetPersonalTrip.name}")!`);
          return;
        }

        let targetTrip = (pickedId && core.ensureTargetTripForMode ? await core.ensureTargetTripForMode(pickedId, "professional") : null)
          || (pickedId && core.resolveTripRefById ? await core.resolveTripRefById(pickedId) : null)
          || sourceTrip;
        if (!targetTrip) targetTrip = core.getActiveTrip();
        if (targetTrip?.role === "viewer") return core.toast("Projeto compartilhado somente para visualização.");

        const tgtData = targetTrip?.data || core.getState();
        if (!Array.isArray(tgtData.activities)) tgtData.activities = [];

        // Validação inteligente de conflito de viagem (mesmo local = válido sem duplicar dias; locais diferentes = Pop-up de aviso!)
        // A7: usa o período real de cada pessoa (Ida/Regresso explícitos via getPersonTravelRange,
        // não as datas do evento), o local efetivo (inclui destino dos trechos) e a identidade canônica.
        const engA7 = window.MyPlanTravelEngine;
        const legRange = (card, leg) => {
          if (engA7?.getPersonTravelRange) {
            const r = engA7.getPersonTravelRange(card, leg);
            return { start: r.start || "", end: r.end || r.start || "" };
          }
          const s = String(card.start || "").slice(0, 10);
          const eRaw = String(card.end || s).slice(0, 10);
          return { start: s, end: eRaw >= s ? eRaw : s };
        };
        const isTravelLeg = (card, leg) => {
          const typeTravel = card.type === "Viagem" || card.type === "Deslocamento";
          return typeTravel || (engA7?.isTravelAssignment ? engA7.isTravelAssignment(leg) : Boolean(leg.travels));
        };
        const idCtxA7 = getProIdentityContext();
        const canonKeyA7 = (nm) => String(resolveCanonicalAssigneeName(nm, idCtxA7) || nm || "").trim().toLowerCase();
        const draftAsgs = getCardAssigneesList(data);
        const draftTravelers = draftAsgs.filter(a => isTravelLeg(data, a));
        let hasSameLocationOverlap = false;

        if (draftTravelers.length) {
          const normCity = window.MyPlanUtils?.normalizeCityKey || (s => String(s || "").trim().toLowerCase());
          const draftLoc = getCardTravelLocationSafe({ location: data.location, travelDetails: data.travelDetails });
          const draftCity = draftLoc ? shortLocationCityName(draftLoc) : "";
          const draftCityKey = normCity(draftCity);
          const diffLocConflicts = [];
          const seenPairs = new Set();

          draftTravelers.forEach(trv => {
            const pKey = canonKeyA7(trv.name);
            const dR = legRange(data, trv);
            if (!dR.start) return;
            (tgtData.activities || []).forEach(other => {
              if (!other || other.archived || (editingProCardId && other.id === editingProCardId)) return;
              getCardAssigneesList(other).forEach(oa => {
                if (canonKeyA7(oa.name) !== pKey || !isTravelLeg(other, oa)) return;
                const oR = legRange(other, oa);
                if (!oR.start || dR.start > oR.end || oR.start > dR.end) return;
                const otherLoc = getCardTravelLocationSafe(other);
                const otherCity = otherLoc ? shortLocationCityName(otherLoc) : "";
                const otherCityKey = normCity(otherCity);
                const bothNamed = Boolean(draftCityKey && otherCityKey);
                if (bothNamed && draftCityKey !== otherCityKey) {
                  const pairKey = `${pKey}|${other.id}|${oR.start}`;
                  if (seenPairs.has(pairKey)) return;
                  seenPairs.add(pairKey);
                  diffLocConflicts.push({
                    personName: trv.name,
                    existingCard: other,
                    existingCity: otherCity,
                    existingPeriod: `${core.fmtBR(oR.start)}${oR.end !== oR.start ? ` – ${core.fmtBR(oR.end)}` : ""}`,
                    currentTitle: data.name || trT("currentCard", null, "Cartão atual"),
                    currentCity: draftCity,
                    currentPeriod: `${core.fmtBR(dR.start)}${dR.end !== dR.start ? ` – ${core.fmtBR(dR.end)}` : ""}`
                  });
                } else {
                  hasSameLocationOverlap = true;
                }
              });
            });
          });

          if (diffLocConflicts.length) {
            const proceed = await new Promise(resolve => {
              const dlg = $("#travelConflictModal");
              const listEl = $("#travelConflictList");
              if (!dlg || !listEl) return resolve(true);
              listEl.innerHTML = diffLocConflicts.map(cf => `
                <div class="tc-conflict-item">
                  <div class="tc-conflict-person">${core.esc(cf.personName)}</div>
                  <div class="tc-conflict-row"><span>${core.esc(trT("tcExisting", null, "Existente:"))}</span> <b>${core.esc(cf.existingCard.name)}</b> · ${core.esc(cf.existingCity)} (${core.esc(cf.existingPeriod)})</div>
                  <div class="tc-conflict-row"><span>${core.esc(trT("tcCurrent", null, "Atual:"))}</span> <b>${core.esc(cf.currentTitle)}</b> · ${core.esc(cf.currentCity)} (${core.esc(cf.currentPeriod)})</div>
                </div>`).join("");
              let settled = false;
              const done = ans => {
                if (settled) return;
                settled = true;
                if (dlg.open) dlg.close();
                resolve(ans);
              };
              if ($("#btnTravelConflictBack")) $("#btnTravelConflictBack").onclick = () => done(false);
              if ($("#btnTravelConflictClose")) $("#btnTravelConflictClose").onclick = () => done(false);
              if ($("#btnTravelConflictContinue")) $("#btnTravelConflictContinue").onclick = () => done(true);
              dlg.oncancel = ev => { ev.preventDefault(); done(false); };
              dlg.showModal();
            });
            if (!proceed) return;
          }
        }
        if (hasSameLocationOverlap) {
          setTimeout(() => {
            const msg = window.MyPlanI18n?.t("ui.tc_same_loc_toast", null, "Evento simultâneo no mesmo local — dias não serão duplicados nos relatórios")
              || "Evento simultâneo no mesmo local — dias não serão duplicados nos relatórios";
            core.toast(msg);
          }, 420);
        }
        if (Array.isArray(data.assigneesList) && data.assigneesList.length) {
          if (!Array.isArray(tgtData.assignees)) tgtData.assignees = [];
          data.assigneesList.forEach(entry => {
            if (entry?.name && !tgtData.assignees.some(x => String(x).toLowerCase() === entry.name.toLowerCase())) {
              tgtData.assignees.push(entry.name);
            }
          });
        }
        if (data.location && (data.locationLat == null || data.locationLng == null) && window.FeriasMaps?.resolvePlaceStandard) {
          try {
            const std = await window.FeriasMaps.resolvePlaceStandard(data.location);
            if (std) {
              if (std.formatted) data.location = std.formatted;
              if (isFinite(std.lat) && isFinite(std.lng)) {
                data.locationLat = std.lat;
                data.locationLng = std.lng;
              }
            }
          } catch {}
        }
        const tgtCols = Array.isArray(tgtData.columns) && tgtData.columns.length ? tgtData.columns : getMergedColumns();
        if (data.columnId && !tgtCols.some(c => c.id === data.columnId) && tgtCols[0]?.id) {
          data.columnId = tgtCols[0].id;
        }

        if (editingProCardId && sourceTrip && targetTrip && sourceTrip.id !== targetTrip.id) {
          if (sourceTrip.role === "viewer") return core.toast("Projeto de origem somente para visualização.");
          const orig = (sourceTrip.data?.activities || []).find(x => x.id === editingProCardId) || {};
          const prevRelatedIds = [...(orig.relatedCardIds || [])];
          sourceTrip.data.activities = (sourceTrip.data?.activities || []).filter(x => x.id !== editingProCardId);
          data.order = tgtData.activities.filter(x => x.columnId === data.columnId).length;
          const movedCard = { ...orig, ...data, id: editingProCardId };
          tgtData.activities.push(movedCard);
          syncSavedProCardRelations(movedCard, prevRelatedIds, [sourceTrip, targetTrip]);
          const nextOpenId = proPendingOpenAfterSave;
          proPendingOpenAfterSave = "";
          const bizagiReq = proPendingBizagiAfterSave;
          proPendingBizagiAfterSave = null;
          proPendingMindmapAfterSave = false;
          proModalSaved = true;
          proModalTempUploadIds = [];
          $("#proCardModal").close();
          await core.saveTripRecord(sourceTrip, "");
          await core.saveTripRecord(targetTrip, `Cartão movido para "${tgtData.title || targetTrip.name}"`);
          if (bizagiReq) setTimeout(() => openBizagiForCard(movedCard.id, bizagiReq), 40);
          else if (nextOpenId) setTimeout(() => openProCardModal(nextOpenId), 30);
          return;
        }

        let prevRelatedIds = [];
        let savedCardObj = null;
        if (editingProCardId) {
          const idx = tgtData.activities.findIndex(x => x.id === editingProCardId);
          if (idx >= 0) {
            prevRelatedIds = [...(tgtData.activities[idx].relatedCardIds || [])];
            tgtData.activities[idx] = { ...tgtData.activities[idx], ...data };
            savedCardObj = tgtData.activities[idx];
          }
        } else {
          const newOrders = tgtData.activities.filter(x => x.columnId === data.columnId).map(x => Number(x.order)).filter(Number.isFinite);
          data.order = newOrders.length ? Math.min(...newOrders) - 1 : 0; // v158: novo cartão no topo
          savedCardObj = { id: proModalDraftId || core.uid(), createdAt: new Date().toISOString(), ...data };
          tgtData.activities.push(savedCardObj);
        }
        if (savedCardObj) window.MyPlanDeps?.applySuccessorEdits?.(tgtData.activities, savedCardObj.id);
        applyProLinkedReleases(tgtData);
        syncSavedProCardRelations(savedCardObj, prevRelatedIds, [targetTrip]);
        const promoted = completePromoteProSubtask(targetTrip);
        const nextOpenId = proPendingOpenAfterSave;
        proPendingOpenAfterSave = "";
        const bizagiReq = proPendingBizagiAfterSave;
        proPendingBizagiAfterSave = null;
        if (bizagiReq && savedCardObj) setTimeout(() => openBizagiForCard(savedCardObj.id, bizagiReq), 40);
        const mindmapReq = proPendingMindmapAfterSave;
        proPendingMindmapAfterSave = false;
        if (mindmapReq && savedCardObj) setTimeout(() => openMindmapForCard(savedCardObj.id), 40);
        proModalSaved = true;
        proModalTempUploadIds = [];
        $("#proCardModal").close();
        core.saveTripRecord(targetTrip, promoted
          ? "Novo cartão criado e item removido do checklist original!"
          : (editingProCardId ? "Cartão atualizado!" : "Cartão adicionado!"));
        if (nextOpenId) {
          setTimeout(() => openProCardModal(nextOpenId), 30);
        }
      };
    }

    // IA Gemini no cartão Pro
    if ($("#btnProCardAiUpload")) $("#btnProCardAiUpload").onclick = () => $("#proCardAiFile").click();
    if ($("#proCardAiFile")) {
      $("#proCardAiFile").onchange = async e => {
        const f = e.target.files[0];
        if (!f) return;
        try {
          setProAiBusy(true, `Lendo "${f.name}" com Gemini IA...`, "loading");
          const m = await core.fileToBase64Obj(f);
          await runProAiAnalyze({
            prompt: "Extraia todos os dados profissionais desta imagem/áudio/documento para preencher o cartão (tipo, título, datas, horários, cliente, local, valor financeiro, subtarefas e observações).",
            media: [m],
            loadingMsg: `Preenchendo cartão a partir de "${f.name}"...`
          });
        } catch (err) { setProAiBusy(false, "" + (err.message || err), "error"); }
        finally { e.target.value = ""; }
      };
    }
    if ($("#btnProCardAiAudio")) {
      $("#btnProCardAiAudio").onclick = async () => {
        const btn = $("#btnProCardAiAudio");
        if (proAiRecorder && proAiRecorder.state === "recording") { stopProAiRecording(false); return; }
        if (!navigator.mediaDevices?.getUserMedia) return setProAiBusy(false, "Microfone indisponível neste navegador.", "error");
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
          proAiChunks = [];
          const recMime = core.pickSupportedAudioMime ? core.pickSupportedAudioMime() : "";
          proAiRecorder = window.MyPlanRecGuard?.makeRecorder ? window.MyPlanRecGuard.makeRecorder(stream, recMime) : (recMime ? new MediaRecorder(stream, { mimeType: recMime }) : new MediaRecorder(stream));
          proAiRecorder.ondataavailable = ev => { if (ev.data && ev.data.size > 0) proAiChunks.push(ev.data); };
          proAiRecorder.onstop = async () => {
            try { stream.getTracks().forEach(t => t.stop()); } catch {}
            clearInterval(proAiRecTimer);
            btn.textContent = "Áudio";
            const cleanMime = String(proAiRecorder.mimeType || recMime || "audio/webm").split(";")[0].trim() || "audio/webm";
            const ext = cleanMime.includes("mp4") ? "m4a" : cleanMime.includes("ogg") ? "ogg" : "webm";
            const blob = new Blob(proAiChunks, { type: cleanMime });
            if (blob.size < 400) {
              return setProAiBusy(false, "Áudio vazio ou curto demais — verifique seu microfone e tente novamente.", "error");
            }
            const fileObj = await core.fileToBase64Obj(new File([blob], `cartao_${Date.now()}.${ext}`, { type: cleanMime }));
            await runProAiAnalyze({
              prompt: "Transcreva fielmente este áudio em português e preencha somente os campos mencionados no áudio para este cartão profissional.",
              media: [fileObj],
              loadingMsg: "Transcrevendo áudio..."
            });
          };
          proAiRecorder.start(1000);
          window.MyPlanRecGuard?.attach(proAiRecorder, stream, { source: "pro-ai", autoDone: true });
          proAiRecSec = 0;
          btn.textContent = "Parar 0:00";
          setProAiBusy(false, "Gravando... fale sua demanda, reunião ou recebimento e clique em Parar.", "loading");
          clearInterval(proAiRecTimer);
          proAiRecTimer = setInterval(() => {
            proAiRecSec++;
            btn.textContent = `Parar ${Math.floor(proAiRecSec / 60)}:${String(proAiRecSec % 60).padStart(2, "0")}`;
          }, 1000);
        } catch (err) { setProAiBusy(false, "Microfone bloqueado: " + (err.message || err), "error"); }
      };
    }
    if ($("#btnProCardAiText")) {
      $("#btnProCardAiText").onclick = () => {
        const row = $("#proCardAiTextRow");
        if (row) { row.hidden = !row.hidden; if (!row.hidden) $("#proCardAiTextInput")?.focus(); }
      };
    }
    if ($("#btnProCardAiTextRun")) {
      const runTxt = () => {
        const txt = ($("#proCardAiTextInput")?.value || "").trim();
        if (!txt) return setProAiBusy(false, "Digite a descrição acima.", "error");
        runProAiAnalyze({ prompt: txt, media: [], loadingMsg: "Extraindo informações com Gemini IA..." });
      };
      $("#btnProCardAiTextRun").onclick = runTxt;
      if ($("#proCardAiTextInput")) {
        $("#proCardAiTextInput").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); runTxt(); } };
      }
    }

    // Modal Lista/Coluna
    if ($("#btnProColClose")) $("#btnProColClose").onclick = () => $("#proColumnModal").close();
    if ($("#btnProColCancel")) $("#btnProColCancel").onclick = () => $("#proColumnModal").close();
    if ($("#btnProColDelete")) {
      $("#btnProColDelete").onclick = () => {
        const id = editingProColId;
        $("#proColumnModal").close();
        if (id) deleteProColumn(id);
      };
    }
    // v118: arquivar coluna / arquivar e recriar com o mesmo nome
    const bindProColArchive = (btnId, recreate) => {
      if (!$(btnId)) return;
      $(btnId).onclick = () => {
        const id = editingProColId;
        if (!id) return;
        $("#proColumnModal").close();
        editingProColId = null;
        window.MyPlanBoardColumns?.runArchive("professional", id, recreate);
      };
    };
    bindProColArchive("#btnProColArchive", false);
    bindProColArchive("#btnProColArchiveRecreate", true);
    if ($("#proColumnForm")) {
      $("#proColumnForm").onsubmit = e => {
        e.preventDefault();
        const st = core.getState();
        if (!Array.isArray(st.columns)) {
          st.columns = core.clone(window.PRO_DEFAULT_COLUMNS || [
            { id: "backlog", title: "Backlog", color: "#64748b" },
            { id: "todo", title: "A Fazer", color: "#0284c7" },
            { id: "doing", title: "Em Andamento", color: "#2563eb" },
            { id: "done", title: "Concluído", color: "#10b981" }
          ]);
        }
        const title = ($("#procol-name")?.value || "").trim();
        const color = $("#procol-color")?.value || "#2563eb";
        if (!title) return;
        const wasEdit = Boolean(editingProColId);
        let createdObj = null;
        if (editingProColId) {
          const c = st.columns.find(x => x.id === editingProColId);
          if (c) { c.title = title; c.color = color; createdObj = c; }
        } else {
          createdObj = { id: "col_" + core.uid(), title, color };
          st.columns.push(createdObj);
        }
        if (editingProTripRef && editingProTripRef.data && editingProTripRef.data !== st) {
          if (!Array.isArray(editingProTripRef.data.columns)) editingProTripRef.data.columns = [];
          if (editingProColId) {
            const tc = editingProTripRef.data.columns.find(x => x.id === editingProColId);
            if (tc) { tc.title = title; tc.color = color; }
          } else if (createdObj) {
            editingProTripRef.data.columns.push({ ...createdObj });
          }
        }
        const cb = proColModalCallback;
        proColModalCallback = null;
        editingProColId = null;
        $("#proColumnModal").close();
        core.save(wasEdit ? "Lista atualizada" : "Lista criada no quadro!");
        if (cb && createdObj) cb(createdObj);
      };
    }

    // Modal Tipo de Cartão Profissional
    if ($("#btnProTypeClose")) $("#btnProTypeClose").onclick = () => $("#proTypeModal").close();
    if ($("#btnProTypeCancel")) $("#btnProTypeCancel").onclick = () => $("#proTypeModal").close();
    if ($("#pct-color")) {
      $("#pct-color").oninput = e => {
        const valEl = $("#pct-iconPicker .pro-ico-dd-val");
        if (valEl) valEl.style.setProperty("--t-color", e.target.value || "#2563eb");
      };
    }
    if ($("#btnProTypeDelete")) {
      $("#btnProTypeDelete").onclick = () => {
        const delId = editingProTypeId;
        $("#proTypeModal").close();
        if (delId) deleteProCustomType(delId);
      };
    }
    if ($("#proTypeModal")) {
      $("#proTypeModal").addEventListener("click", ev => {
        const menu = $("#pct-iconMenu");
        const trig = $("#pct-iconTrigger");
        if (menu && !menu.hidden && !ev.target.closest("#pct-iconPicker")) {
          menu.hidden = true;
          if (trig) trig.setAttribute("aria-expanded", "false");
        }
      });
    }
    if ($("#proTypeForm")) {
      $("#proTypeForm").onsubmit = e => {
        e.preventDefault();
        const active = core.getActiveTrip();
        if (active?.role === "viewer") return core.toast("Projeto compartilhado somente para visualização.");
        const raw = $("#pct-name")?.value || "";
        const clean = sanitizeProTypeName(raw);
        if (!clean) {
          return core.toast("O nome do tipo deve ter apenas uma palavra única (sem espaços nem '/').");
        }
        const st = core.getState();
        if (!Array.isArray(st.customCardTypes)) st.customCardTypes = [];
        const allMap = getAllProTypes(st);
        const dup = Object.values(allMap).some(t => t.id.toLowerCase() === clean.toLowerCase() && t.id !== editingProTypeId);
        if (dup) {
          return core.toast(`Já existe um tipo chamado "${clean}".`);
        }

        const iconId = (window.PRO_ICON_MAP && window.PRO_ICON_MAP[proTypePickedIcon]) ? proTypePickedIcon : "flag";
        const color = $("#pct-color")?.value || "#2563eb";
        const defaultFin = $("#pct-defaultFin")?.value || "none";
        const nextObj = { id: clean, name: clean, iconId, color, defaultFin };

        const editingItem = editingProTypeId ? allMap[editingProTypeId] : null;
        if (editingItem && editingItem.origBuiltInId) {
          if (!st.cardTypeOverrides || typeof st.cardTypeOverrides !== "object") st.cardTypeOverrides = {};
          st.cardTypeOverrides[editingItem.origBuiltInId] = { ...nextObj, hidden: false };
          if (editingProTypeId !== clean) {
            (st.activities || []).forEach(a => { if (a.type === editingProTypeId) a.type = clean; });
            if (Array.isArray(st.cardTypeOrder)) {
              st.cardTypeOrder = st.cardTypeOrder.map(id => id === editingProTypeId ? clean : id);
            }
            [proBoardTypeSet, proGanttTypeSet, proTableTypeSet].forEach(set => {
              if (set.has(editingProTypeId)) { set.delete(editingProTypeId); set.add(clean); }
            });
          }
        } else if (editingProTypeId) {
          const idx = st.customCardTypes.findIndex(t => t.id === editingProTypeId);
          if (idx >= 0) st.customCardTypes[idx] = nextObj;
          else st.customCardTypes.push(nextObj);
          if (editingProTypeId !== clean) {
            (st.activities || []).forEach(a => { if (a.type === editingProTypeId) a.type = clean; });
            if (Array.isArray(st.cardTypeOrder)) {
              st.cardTypeOrder = st.cardTypeOrder.map(id => id === editingProTypeId ? clean : id);
            }
            [proBoardTypeSet, proGanttTypeSet, proTableTypeSet].forEach(set => {
              if (set.has(editingProTypeId)) { set.delete(editingProTypeId); set.add(clean); }
            });
          }
        } else {
          st.customCardTypes.push(nextObj);
          if (Array.isArray(st.cardTypeOrder) && !st.cardTypeOrder.includes(clean)) {
            st.cardTypeOrder.push(clean);
          }
          knownProTypeIds.add(clean);
          proBoardTypeSet.add(clean);
          proGanttTypeSet.add(clean);
          proTableTypeSet.add(clean);
        }

        // Q4: novos tipos e renomeações refletem nas ordens do Gantt e do Calendário Anual
        const syncOrder = (arr) => {
          if (!Array.isArray(arr) || !arr.length) return arr;
          let out = editingProTypeId && editingProTypeId !== clean ? arr.map(id => id === editingProTypeId ? clean : id) : arr.slice();
          out = [...new Set(out)];
          if (!out.includes(clean)) out.push(clean);
          return out;
        };
        st.ganttTypeOrder = syncOrder(st.ganttTypeOrder);
        if (st.params && Array.isArray(st.params.annualTypeOrder)) st.params.annualTypeOrder = syncOrder(st.params.annualTypeOrder);

        const cb = proTypeModalCallback;
        proTypeModalCallback = null;
        $("#proTypeModal").close();
        core.save(editingProTypeId ? `Tipo "${clean}" atualizado!` : `Tipo "${clean}" criado!`);
        if (cb) cb(nextObj);
      };
    }
  }

  const ALL_PRO_VIEWS = [
    "pro-board", "pro-gantt", "pro-timeline", "pro-map",
    "pro-travels", "pro-control", "pro-docs", "pro-dashboard",
    "pro-finance", "pro-table", "pro-params", "pro-checklist", "pro-hub", "pro-bizagi", "pro-mindmap", "pro-agenda"
  ];
  const proDirtyViews = new Set();
  let proLastRenderCtx = null;
  let proRenderGen = 0;
  const proViewRenderSig = Object.create(null);
  let drivePickerMode = "professional";

  /* v116: Bizagi Pro — CSS e módulos isolados, carregados só quando usados */
  function loadBizagiModule() {
    const U = window.MyPlanUtils;
    if (!document.getElementById("bizagiProCss")) {
      const link = document.createElement("link");
      link.id = "bizagiProCss";
      link.rel = "stylesheet";
      link.href = "bizagi-pro.css?v=116";
      document.head.appendChild(link);
    }
    if (!U?.loadLazyModule) return Promise.resolve(null);
    return U.loadLazyModule("bizagiCore").then(c => (c ? U.loadLazyModule("bizagi") : null));
  }
  async function openBizagiForCard(cardId, opts = {}) {
    const m = await loadBizagiModule();
    if (!m) return core.toast(tPro("common.moduleLoadError", null, "Não foi possível carregar este recurso. Verifique a conexão."));
    m.openForCard(cardId, opts);
  }
  function updateProCardBizagiButtons(a) {
    const btn = $("#btnProCardBizagi");
    if (!btn) return;
    const data = editingProTripRef?.data || core.getState();
    const list = a && Array.isArray(data?.bizagi) ? data.bizagi.filter(d => d && d.cardId === String(a.id)) : [];
    const steps = list.reduce((s, d) => s + (Array.isArray(d.nodes) ? d.nodes.filter(n => n && n.type === "task").length : 0), 0);
    const lbl = btn.querySelector("[data-bz-lbl]");
    const text = list.length ? tPro("bizagi.card.open", { n: steps }, `Abrir Bizagi (${steps} etapas)`) : tPro("bizagi.card.create", null, "Criar Bizagi");
    if (lbl) lbl.textContent = text;
    btn.title = list.length ? tPro("bizagi.card.openHint", null, "Abrir o fluxograma Bizagi sincronizado com este cartão") : tPro("bizagi.card.createHint", null, "Criar fluxograma BPMN a partir do checklist e responsáveis deste cartão");
    btn.dataset.linked = list.length ? "1" : "";
    const nb = $("#btnProCardBizagiNew");
    if (nb) nb.hidden = !list.length || editingProTripRef?.role === "viewer";
  }
  window.MyPlanBizagiLoader = { load: loadBizagiModule, openForCard: openBizagiForCard };

  /* v155: Mapa Mental — CSS e módulos carregados só quando usados */
  function loadMindmapModule() {
    const U = window.MyPlanUtils;
    if (!document.getElementById("mindmapCss")) {
      const link = document.createElement("link");
      link.id = "mindmapCss";
      link.rel = "stylesheet";
      link.href = "mindmap.css?v=155";
      document.head.appendChild(link);
    }
    if (!U?.loadLazyModule) return Promise.resolve(null);
    return U.loadLazyModule("mindmapCore").then(c => (c ? U.loadLazyModule("mindmap") : null));
  }
  async function openMindmapForCard(cardId) {
    const m = await loadMindmapModule();
    if (!m) return core.toast(tPro("common.moduleLoadError", null, "Não foi possível carregar este recurso. Verifique a conexão."));
    m.openForCard(cardId);
  }
  window.MyPlanMindmapLoader = { load: loadMindmapModule, openForCard: openMindmapForCard };

  function renderSingleProView(viewId, ctx) {
    if (!ctx) return;
    switch (viewId) {
      case "pro-board": renderProBoard(); break;
      case "pro-gantt": renderProGantt(ctx.cards); break;
      case "pro-timeline": renderProTimeline(ctx.cards); break;
      case "pro-map": renderProMap(ctx.filteredCards); break;
      case "pro-travels": renderProTravels(ctx.filteredCards); break;
      case "pro-control": renderProControl(ctx.filteredCards); break;
      case "pro-docs": renderProDocs(ctx.cards); break;
      case "pro-dashboard": renderProDashboard(ctx.filteredCards, ctx.t); break;
      case "pro-finance": renderProFinance(ctx.filteredCards, ctx.t); break;
      case "pro-table": renderProTable(ctx.cards); break;
      case "pro-params": renderProParams(); break;
      case "pro-checklist": renderProChecklist(); break;
      case "pro-hub":
        window.MyPlanUtils?.loadLazyModule?.("hub").then(m => m?.render(document.getElementById("view-pro-hub")));
        break;
      case "pro-bizagi":
        loadBizagiModule().then(m => m?.render(document.getElementById("view-pro-bizagi")));
        break;
      case "pro-mindmap":
        loadMindmapModule().then(m => m?.render(document.getElementById("view-pro-mindmap")));
        break;
      case "pro-agenda":
        window.MyPlanAgendaLoader?.open("pro-agenda", true);
        break;
    }
  }

  /* v102: módulos de gestão (dependências, automações, lixeira) — carregados só quando o projeto usa */
  function primeEnterpriseModules() {
    const U = window.MyPlanUtils;
    if (!U?.loadLazyModule) return;
    const trips = core.getSelectedTrips() || [];
    let needDeps = false, needAuto = false;
    trips.forEach(tr => {
      const d = tr?.data;
      if (!d) return;
      U.primeTripSnapshot?.(tr);
      if (Array.isArray(d.trash) && d.trash.length && tr.role !== "viewer") {
        if (U.purgeExpiredTrash(d) > 0) core.saveTripRecord(tr, null, true);
      }
      if ((d.activities || []).some(a => Array.isArray(a?.deps) && a.deps.length) || d.params?.pmGantt?.showCritical || d.params?.pmGantt?.baselineId) needDeps = true;
      if ((d.automations || []).some(r => r && r.enabled !== false)) needAuto = true;
    });
    if (needDeps) U.loadLazyModule("deps");
    if (needAuto) U.loadLazyModule("automations").then(m => m?.tick?.());
  }

  /**
   * v111 — camada de dependências e caminho crítico nas 3 visões da Timeline
   * (Gantt, Linha do Tempo e Calendário Anual). As ligações são desenhadas
   * independentemente de tipo, lista ou raia dos cartões.
   */
  function decorateProDeps(kind, host, rows) {
    if (!host) return;
    const U = window.MyPlanUtils;
    const data = core.getActiveTrip()?.data || core.getState();
    const needs = (rows || []).some(a => Array.isArray(a.deps) && a.deps.length)
      || data?.params?.pmGantt?.showCritical
      || data?.params?.pmGantt?.baselineId;
    if (!needs && !window.MyPlanDeps) return;
    U?.loadLazyModule?.("deps").then(m => {
      if (!m || !host.isConnected) return;
      requestAnimationFrame(() => {
        if (!host.isConnected) return;
        if (kind === "timeline") m.decorateTimeline?.(host, rows, data);
        else if (kind === "annual") m.decorateAnnual?.(host, rows, data);
        else m.decorateGantt(host, rows, data);
      });
    });
  }
  function decorateProGanttDeps(g, rows) { decorateProDeps("gantt", g, rows); }

  /** Reflete na toolbar se as dependências estão visíveis e se o caminho crítico está destacado. */
  function updateProDepsBtnState() {
    const prm = (core.getActiveTrip()?.data || core.getState())?.params?.pmGantt || {};
    const on = prm.showDeps !== false;
    const btn = $("#btnProGanttDeps");
    if (btn) {
      btn.setAttribute("aria-pressed", String(on));
      btn.classList.toggle("has-active", on);
    }
    const dot = $("#proGanttDepsCritDot");
    if (dot) dot.hidden = !(on && prm.showCritical);
  }

  function renderProViewIfDirty(viewId) {
    if (!core || !proDirtyViews.has(viewId)) return false;
    proViewRenderSig[viewId] = proViewSignature(viewId);
    if (!proLastRenderCtx) {
      const cards = getProSortedActivities();
      const filteredCards = applyProUnifiedFilters(cards, false);
      const t = computeProTotals(filteredCards);
      proLastRenderCtx = { cards, filteredCards, t };
    }
    proDirtyViews.delete(viewId);
    renderSingleProView(viewId, proLastRenderCtx);
    return true;
  }

  function renderAll() {
    if (!core) return;
    bindProEvents();
    applyProVisibleMenusUI();
    const cards = getProSortedActivities();
    refreshProFilterOptions(cards);
    const filteredCards = applyProUnifiedFilters(cards, false);
    const t = computeProTotals(filteredCards);
    proLastRenderCtx = { cards, filteredCards, t };
    proRenderGen++;
    ALL_PRO_VIEWS.forEach(v => proDirtyViews.add(v));

    const activeEl = document.querySelector(".view.active");
    const activeView = activeEl && activeEl.id && activeEl.id.startsWith("view-") ? activeEl.id.slice(5) : "pro-board";
    const targetView = ALL_PRO_VIEWS.includes(activeView) ? activeView : "pro-board";
    proDirtyViews.delete(targetView);
    proViewRenderSig[targetView] = proViewSignature(targetView);
    renderSingleProView(targetView, proLastRenderCtx);

    if ($("#proAllCardsModal")?.open) renderAllCardsModal();
    if ($("#proArchivedCardsModal")?.open) renderArchivedCardsModal();
    try { primeEnterpriseModules(); } catch (err) { console.warn(err); }
  }

  /* ---------- INTEGRAÇÃO & SINCRONIZAÇÃO COM GOOGLE DRIVE ---------- */
  function getDriveConfig(stOpt = null) {
    const st = stOpt || core?.getState?.() || {};
    const uInteg = window.FeriasApi?.getUser?.()?.integrations || {};
    const pDrive = (st.params && st.params.drive && typeof st.params.drive === "object") ? st.params.drive : {};
    const pers = isPersonalMode();
    const uUrl = pers ? (uInteg.personalDriveFolderUrl || "") : (uInteg.driveFolderUrl || "");
    const uId = pers ? (uInteg.personalDriveFolderId || "") : (uInteg.driveFolderId || "");
    const uName = pers ? (uInteg.personalDriveFolderName || "") : (uInteg.driveFolderName || "");
    const folderUrl = pDrive.folderUrl || uUrl || "";
    const folderId = pDrive.folderId || uId || (window.MyPlanDrive?.extractFolderId ? window.MyPlanDrive.extractFolderId(folderUrl) : "");
    const connectedEmail = window.MyPlanDrive?.getConnectedEmail?.() || pDrive.connectedEmail || uInteg.driveConnectedEmail || "";
    const folderName = pDrive.folderName || uName || "";
    const lastSyncAt = pDrive.lastSyncAt || "";
    return { folderId, folderUrl, folderName, connectedEmail, lastSyncAt };
  }

  function renderProDriveParams(stOpt = null) {
    const cfg = getDriveConfig(stOpt);
    const liveConnected = Boolean(window.MyPlanDrive?.isConnected?.());
    const badge = $("#proDriveStatusBadge");
    const accInfo = $("#proDriveAccountInfo");
    const btnConn = $("#btnProDriveConnect");
    const btnDisc = $("#btnProDriveDisconnect");
    const folderInp = $("#proDriveFolderInput");
    const lastSyncEl = $("#proDriveLastSyncInfo");

    if (badge) {
      if (liveConnected || cfg.connectedEmail) {
        badge.textContent = liveConnected ? "Conectado" : "Configurado";
        badge.className = "pill ok";
      } else {
        badge.textContent = "Desconectado";
        badge.className = "pill warn";
      }
    }
    if (accInfo) {
      accInfo.textContent = cfg.connectedEmail
        ? `Conta: ${cfg.connectedEmail}${cfg.folderName ? ` · Pasta: ${cfg.folderName}` : ""}`
        : "";
    }
    if (btnConn) btnConn.textContent = (liveConnected || cfg.connectedEmail) ? "Reconectar Google Drive" : "Conectar Google Drive";
    if (btnDisc) btnDisc.hidden = !(liveConnected || cfg.connectedEmail);
    if (folderInp && document.activeElement !== folderInp) {
      folderInp.value = cfg.folderUrl || cfg.folderId || "";
    }
    if (lastSyncEl) {
      lastSyncEl.textContent = cfg.lastSyncAt
        ? `Última sincronização: ${new Date(cfg.lastSyncAt).toLocaleString("pt-BR")}`
        : "";
    }
  }

  async function loadDrivePickerFolders(queryText = "") {
    const listEl = $("#drivePickerList");
    if (!listEl) return;
    const clientId = window.FeriasApi?.getGoogleClientId?.() || "";
    if (!clientId) {
      listEl.innerHTML = `<div class="muted small" style="padding:12px">Google OAuth Client ID não configurado.</div>`;
      return;
    }
    listEl.innerHTML = `<div class="muted small" style="padding:12px"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='12' r='10'/><polyline points='12 6 12 12 16 14'/></svg> Carregando pastas do seu Google Drive...</div>`;
    try {
      const folders = await window.MyPlanDrive.listFolders(clientId, queryText);
      if (!folders.length) {
        listEl.innerHTML = `<div class="muted small" style="padding:12px">Nenhuma pasta encontrada.</div>`;
        return;
      }
      listEl.innerHTML = folders.map(f => `
        <button type="button" class="drive-picker-item" data-dp-id="${core.esc(f.id)}" data-dp-name="${core.esc(f.name)}" data-dp-url="${core.esc(f.webViewLink || "")}">
          <span class="drive-picker-ico"></span>
          <span class="drive-picker-main">
            <strong>${core.esc(f.name)}</strong>
            <small class="muted">${core.esc(f.id)}</small>
          </span>
        </button>`).join("");
      listEl.querySelectorAll("[data-dp-id]").forEach(btn => {
        btn.onclick = async () => {
          const id = btn.dataset.dpId;
          const name = btn.dataset.dpName || "";
          const url = btn.dataset.dpUrl || `https://drive.google.com/drive/folders/${id}`;
          const st = core.getState();
          st.params = st.params || {};
          st.params.drive = { ...(st.params.drive || {}), folderId: id, folderName: name, folderUrl: url };
          if (drivePickerMode === "personal") {
            if ($("#personalDriveFolderInput")) $("#personalDriveFolderInput").value = url;
            await window.FeriasApi.saveIntegrations({ personalDriveFolderId: id, personalDriveFolderName: name, personalDriveFolderUrl: url }).catch(() => {});
            core.save(`Pasta "${name}" selecionada para o Google Drive Pessoal!`);
            core.renderPersonalDriveParams?.();
          } else {
            if ($("#proDriveFolderInput")) $("#proDriveFolderInput").value = url;
            await window.FeriasApi.saveIntegrations({ driveFolderId: id, driveFolderName: name, driveFolderUrl: url }).catch(() => {});
            core.save(`Pasta "${name}" selecionada para o Google Drive!`);
            renderProDriveParams(st);
          }
          $("#driveFolderPickerModal")?.close();
        };
      });
    } catch (err) {
      listEl.innerHTML = `<div class="auth-error" style="margin:8px">${core.esc(err.message || "Falha ao listar pastas.")}</div>`;
    }
  }

  function openDriveFolderPickerModal(modeOpt = null) {
    const dlg = $("#driveFolderPickerModal");
    if (!dlg) return;
    drivePickerMode = (modeOpt === "personal" || modeOpt === "professional")
      ? modeOpt
      : (isPersonalMode() ? "personal" : "professional");
    if ($("#drivePickerSearch")) $("#drivePickerSearch").value = "";
    dlg.showModal();
    loadDrivePickerFolders("");
  }

  let driveSyncRunning = false;
  async function syncGoogleDrive() {
    if (driveSyncRunning) return core.toast("Sincronização com o Google Drive já está em andamento...");
    const trip = core.getActiveTrip?.();
    if (!trip || !trip.data) return core.toast("Nenhum planejamento ativo para sincronizar.");
    const pers = isPersonalMode();
    const cfg = getDriveConfig(trip.data);
    // A pasta raiz é criada pelo próprio app (drive.file); se ainda não existir, a sincronização cria.
    const rootFolderId = cfg.folderId || "";
    const clientId = window.FeriasApi?.getGoogleClientId?.() || "";
    if (!clientId) return core.toast("Google OAuth Client ID não configurado.");

    driveSyncRunning = true;
    const syncBtn = pers ? $("#btnPersonalSyncDriveNow") : $("#btnProSyncDriveNow");
    const syncOrigText = syncBtn ? syncBtn.textContent : "";
    if (syncBtn) { syncBtn.disabled = true; syncBtn.textContent = "Sincronizando..."; }
    core.toast("Sincronizando cartões com o Google Drive...");
    try {
      const result = await window.MyPlanDrive.syncProjectToDrive({
        clientId,
        rootFolderId,
        trip,
        columns: pers ? (trip.data.personalColumns || []) : (trip.data.columns || getMergedColumns()),
        labels: pers ? [] : (trip.data.labels || getMergedLabels()),
        resolveDocHref,
        onProgress: ({ step, total, cardName }) => {
          core.toast(`Sincronizando Google Drive (${step}/${total}): ${String(cardName || "").slice(0, 32)}...`);
        }
      });
      const rootUrl = `https://drive.google.com/drive/folders/${result.rootFolderId}`;
      trip.data.params = trip.data.params || {};
      trip.data.params.drive = {
        ...(trip.data.params.drive || {}),
        folderId: result.rootFolderId,
        folderUrl: rootUrl,
        folderName: result.rootFolderName || cfg.folderName || "",
        lastSyncAt: result.syncedAt,
        connectedEmail: window.MyPlanDrive?.getConnectedEmail?.() || cfg.connectedEmail || ""
      };
      await window.FeriasApi.saveIntegrations(pers
        ? { personalDriveFolderId: result.rootFolderId, personalDriveFolderName: result.rootFolderName || "", personalDriveFolderUrl: rootUrl }
        : { driveFolderId: result.rootFolderId, driveFolderName: result.rootFolderName || "", driveFolderUrl: rootUrl }
      ).catch(() => {});
      await core.saveTripRecord(trip, "");
      if (pers) core.renderPersonalDriveParams?.();
      else renderProDriveParams(trip.data);
      const warnBit = result.failedFiles ? ` (${result.failedFiles} anexo(s) indisponível(is))` : "";
      const cardBit = result.failedCards ? ` ${result.failedCards} cartão(ões) não sincronizado(s): ${result.firstError}` : "";
      core.toast(`Google Drive atualizado! (${result.syncedCards} ${result.syncedCards === 1 ? "cartão" : "cartões"}, ${result.syncedFiles} arquivos)${warnBit}${cardBit}`);
    } catch (err) {
      core.toast("" + (err.message || "Falha ao sincronizar com o Google Drive."));
    } finally {
      driveSyncRunning = false;
      if (syncBtn) { syncBtn.disabled = false; syncBtn.textContent = syncOrigText || "Atualizar Google Drive"; }
    }
  }

  /* ---------- MOSTRAR TODOS OS CARTÕES & CARTÕES ARQUIVADOS ---------- */
  function renderAllCardsModal() {
    const tbl = $("#proAllCardsTable");
    const emptyEl = $("#proAllCardsEmpty");
    const countEl = $("#proAllCardsCount");
    if (!tbl) return;
    const q = ($("#proAllCardsSearch")?.value || "").trim().toLowerCase();
    const filterMode = $("#proAllCardsFilterSeg")?.querySelector("button.active")?.dataset?.allFilter || "all";
    const inPersonal = isPersonalMode();
    const labelsMap = new Map(getMergedLabels().map(l => [l.id, l]));

    const allActive = (inPersonal && core.getPersonalAllActivities)
      ? core.getPersonalAllActivities({ includeArchived: false })
      : getProSortedActivities({ includeArchived: false });
    const filtered = allActive.filter(c => {
      const hasList = Boolean(c.columnId && c.columnTitle);
      const hasDate = Boolean(c.start || c.end);
      if (filterMode === "no_list" && hasList) return false;
      if (filterMode === "no_date" && hasDate) return false;
      if (filterMode === "orphan" && (hasList || hasDate)) return false;
      if (q) {
        const asgNames = getCardAssigneesList(c).map(e => e.name).join(" ");
        const lblNames = (Array.isArray(c.labels) ? c.labels : []).map(id => labelsMap.get(id)?.name || "").join(" ");
        const hay = [c.name || "", c.notes || "", c.columnTitle || "", c.location || "", c.from || "", c.to || "", asgNames, lblNames, c.client || ""].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (countEl) countEl.textContent = `${filtered.length} ${filtered.length === 1 ? "cartão" : "cartões"}`;
    if (!filtered.length) {
      tbl.innerHTML = "";
      if (emptyEl) emptyEl.hidden = false;
      return;
    }
    if (emptyEl) emptyEl.hidden = true;

    tbl.innerHTML = `
      <thead>
        <tr>
          <th>Título do Cartão</th>
          <th>Lista</th>
          <th>Datas</th>
          <th>Responsável(is)</th>
          <th>Etiquetas</th>
        </tr>
      </thead>
      <tbody>
        ${filtered.map(c => {
          const hasList = Boolean(c.columnId && c.columnTitle);
          const hasDate = Boolean(c.start || c.end);
          const dtTxt = hasDate
            ? `${c.start ? core.fmtBR(c.start) : ""}${c.end && c.end !== c.start ? ` → ${core.fmtBR(c.end)}` : ""}`
            : "";
          const asgs = getCardAssigneesList(c).map(e => e.name).filter(Boolean);
          const asgHtml = asgs.length
            ? asgs.slice(0, 3).map(nm => {
                const col = colorForAssignee(nm);
                return `<span class="pro-assignee-badge pro-ctrl-asg-compact" style="--asg-bg:${col.bg};--asg-fg:${col.fg};--asg-bd:${col.bd}">${core.esc(nm)}</span>`;
              }).join(" ")
            : `<span class="muted small">—</span>`;
          const lbls = (Array.isArray(c.labels) ? c.labels : []).map(id => labelsMap.get(id)).filter(Boolean);
          const lblHtml = lbls.length
            ? lbls.slice(0, 3).map(l => `<span class="pro-doc-lbl-pill" style="--lc:${core.esc(l.color || "#2563eb")}">${core.esc(l.name)}</span>`).join(" ")
            : `<span class="muted small">—</span>`;
          return `<tr data-all-card="${core.esc(c.id)}">
            <td><strong>${core.esc(c.name || "Sem título")}</strong>${c.client ? `<div class="muted small">${core.esc(c.client)}</div>` : ""}</td>
            <td>${hasList ? `<span class="pill">${core.esc(c.columnTitle)}</span>` : `<span class="global-search-badge is-nolist">Sem lista</span>`}</td>
            <td class="nowrap">${hasDate ? core.esc(dtTxt) : `<span class="global-search-badge">Sem data</span>`}</td>
            <td>${asgHtml}</td>
            <td>${lblHtml}</td>
          </tr>`;
        }).join("")}
      </tbody>`;

    tbl.querySelectorAll("[data-all-card]").forEach(tr => {
      tr.onclick = () => {
        if (isPersonalMode()) core.openModal(tr.dataset.allCard);
        else openProCardModal(tr.dataset.allCard);
      };
    });
  }

  function openAllCardsModal() {
    const dlg = $("#proAllCardsModal");
    if (!dlg) return;
    if ($("#proAllCardsSearch")) $("#proAllCardsSearch").value = "";
    $("#proAllCardsFilterSeg")?.querySelectorAll("button").forEach(b => {
      b.classList.toggle("active", b.dataset.allFilter === "all");
    });
    renderAllCardsModal();
    dlg.showModal();
  }

  function renderArchivedCardsModal() {
    const listEl = $("#proArchivedCardsList");
    const emptyEl = $("#proArchivedCardsEmpty");
    const countEl = $("#proArchivedCardsCount");
    if (!listEl) return;
    const inPersonal = isPersonalMode();
    const q = ($("#proArchivedCardsSearch")?.value || "").trim().toLowerCase();
    const archivedList = (inPersonal && core.getPersonalAllActivities)
      ? core.getPersonalAllActivities({ onlyArchived: true })
      : getProSortedActivities({ onlyArchived: true });
    const archived = archivedList.filter(c => {
      if (!q) return true;
      const hay = [c.name || "", c.notes || "", c.columnTitle || "", c.location || "", c.from || "", c.to || "", c.assignee || "", c.client || ""].join(" ").toLowerCase();
      return hay.includes(q);
    });

    if (countEl) countEl.textContent = `${archived.length} ${archived.length === 1 ? "arquivado" : "arquivados"}`;
    if (!archived.length) {
      listEl.innerHTML = "";
      if (emptyEl) emptyEl.hidden = false;
      return;
    }
    if (emptyEl) emptyEl.hidden = true;

    listEl.innerHTML = archived.map(c => {
      const archDate = c.archivedAt ? new Date(c.archivedAt).toLocaleDateString("pt-BR") : "";
      const hasList = Boolean(c.columnId && c.columnTitle);
      const dtStr = (c.start || c.end)
        ? `${c.start ? core.fmtBR(c.start) : ""}${c.end && c.end !== c.start ? ` → ${core.fmtBR(c.end)}` : ""}`
        : "Sem data";
      return `<div class="pro-archived-row">
        <div class="pro-archived-main" data-arch-open="${core.esc(c.id)}" title="Clique para visualizar ou editar">
          <strong>${core.esc(c.name || "Sem título")}</strong>
          <div class="muted small">
            ${hasList ? `${core.esc(c.columnTitle)}` : "Sem lista"} · ${core.esc(dtStr)}${archDate ? ` · Arquivado em ${core.esc(archDate)}` : ""}
          </div>
        </div>
        <div class="pro-archived-actions">
          <button type="button" class="btn ghost small" data-arch-open="${core.esc(c.id)}"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z'/><circle cx='12' cy='12' r='3'/></svg> Abrir</button>
          <button type="button" class="btn primary small" data-arch-restore="${core.esc(c.id)}"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4'/><polyline points='17 8 12 3 7 8'/><line x1='12' y1='3' x2='12' y2='15'/></svg> Desarquivar</button>
          <button type="button" class="btn danger-ghost small" data-arch-del="${core.esc(c.id)}"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='3 6 5 6 21 6'/><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/><path d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/></svg> Excluir</button>
        </div>
      </div>`;
    }).join("");

    listEl.querySelectorAll("[data-arch-open]").forEach(el => {
      el.onclick = () => {
        if (isPersonalMode()) core.openModal(el.dataset.archOpen);
        else openProCardModal(el.dataset.archOpen);
      };
    });
    listEl.querySelectorAll("[data-arch-restore]").forEach(btn => {
      btn.onclick = async () => {
        const id = btn.dataset.archRestore;
        if (isPersonalMode() && core.unarchivePersonalCard) {
          await core.unarchivePersonalCard(id);
          renderArchivedCardsModal();
          return;
        }
        const ctx = findProCardContext(id);
        if (!ctx?.activity) return;
        if (ctx.trip?.role === "viewer") return core.toast("Somente visualização.");
        ctx.activity.archived = false;
        ctx.activity.archivedAt = "";
        window.MyPlanBoardColumns?.detachCardFromArchivedColumn(ctx.data, ctx.activity, "professional");
        await core.saveTripRecord(ctx.trip, `Cartão "${ctx.activity.name || "Sem título"}" desarquivado!`);
        renderArchivedCardsModal();
      };
    });
    listEl.querySelectorAll("[data-arch-del]").forEach(btn => {
      btn.onclick = async () => {
        const id = btn.dataset.archDel;
        if (isPersonalMode() && core.deletePersonalCardPermanent) {
          if (!confirm("Excluir definitivamente este cartão arquivado? Esta ação não pode ser desfeita.")) return;
          await core.deletePersonalCardPermanent(id);
          renderArchivedCardsModal();
          return;
        }
        const ctx = findProCardContext(id);
        if (!ctx?.activity) return;
        if (ctx.trip?.role === "viewer") return core.toast("Somente visualização.");
        if (!confirm(tPro("pm.trash.confirmMove", { name: ctx.activity.name || "" }, `Mover o cartão "${ctx.activity.name || ""}" para a Lixeira? Ele pode ser restaurado por 30 dias.`))) return;
        trashProCard(ctx, id);
        renderArchivedCardsModal();
      };
    });
  }

  function openArchivedCardsModal() {
    const dlg = $("#proArchivedCardsModal");
    if (!dlg) return;
    if ($("#proArchivedCardsSearch")) $("#proArchivedCardsSearch").value = "";
    renderArchivedCardsModal();
    dlg.showModal();
  }

  // v113: fatos de um cartão para o cartão flutuante (hover) do Gantt, Linha do
  // Tempo e Calendário Anual — o módulo event-hovercard.js monta e traduz.
  function describeCardForHover(id) {
    const ctx = findProCardContext(String(id || ""));
    if (!ctx || !ctx.activity) return null;
    const a = ctx.activity;
    const data = ctx.data || core.getState() || {};
    const isPro = data.mode === "professional" || (!data.mode && core.getState()?.mode === "professional");
    const info = isPro
      ? getProTypeInfo(a.type, data)
      : ((window.ACTIVITY_TYPES && window.ACTIVITY_TYPES[a.type]) || { label: a.type || "", short: a.type || "", icon: "" });
    const cols = Array.isArray(data.columns) && data.columns.length ? data.columns : getMergedColumns();
    const done = isPro ? isCardDone(a, cols, data.params) : personalDone(a, data.params);
    const acts = Array.isArray(data.activities) ? data.activities : [];
    const byId = new Map(acts.map(x => [x.id, x]));
    const depApi = window.MyPlanDeps;
    const norm = raw => (depApi && depApi.normalizeDeps) ? depApi.normalizeDeps(raw, a.id) : (Array.isArray(raw) ? raw : []);
    const preds = norm(a.deps).map(d => byId.get(d.id)).filter(Boolean).map(x => x.name || "");
    const succs = acts.filter(x => x.id !== a.id && norm(x.deps).some(d => d.id === a.id)).map(x => x.name || "");
    const subs = Array.isArray(a.subtasks) ? a.subtasks : [];
    const plainNotes = String(a.notes || a.description || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    const selected = typeof core.getSelectedTrips === "function" ? core.getSelectedTrips() : [];
    const money = isPro
      ? formatProFinShort(a)
      : (Number(a.extraCost) > 0 ? core.money(Number(a.extraCost)) : "");
    return {
      id: a.id,
      mode: isPro ? "professional" : "personal",
      title: a.name || "",
      typeLabel: String(info.short || info.label || a.type || "").trim(),
      typeIcon: info.icon || "",
      typeColor: info.color || "",
      start: a.start || "",
      end: a.end || a.start || "",
      startTime: a.startTime || "",
      endTime: a.endTime || "",
      days: a.start ? core.days(a) : 0,
      done,
      column: isPro ? (a.columnTitle || cols.find(c => c.id === a.columnId)?.title || "") : "",
      progress: isPro && Number(a.progress) > 0 ? Math.min(100, Math.round(Number(a.progress))) : null,
      priority: isPro ? (a.priority || "") : "",
      assignees: isPro ? getCardAssigneesList(a).map(e => ({ name: e.name, travels: Boolean(e.travels) })) : [],
      client: isPro ? (a.client || "") : "",
      location: a.location || a.city || "",
      route: !isPro && (a.from || a.to) ? { from: a.from || "", to: a.to || "" } : null,
      money,
      tags: (Array.isArray(a.tags) ? a.tags : []).filter(Boolean).map(String),
      subtasks: subs.length ? { done: subs.filter(s => s && s.done).length, total: subs.length } : null,
      attachments: Array.isArray(a.attachments) ? a.attachments.length : 0,
      preds,
      succs,
      project: selected.length > 1 ? (ctx.trip?.name || data.title || "") : "",
      notes: plainNotes.length > 150 ? `${plainNotes.slice(0, 147).trimEnd()}…` : plainNotes
    };
  }

  window.MyPlanPro = {
    /* Exposto para verificação automatizada do layout do mapa expandido
       (nenhuma pílula pode ser posicionada fora da moldura visível). */
    _layoutExplodedPointsPx: layoutExplodedPointsPx,
    init(c) {
      core = c;
      // v102: ponte mínima para os módulos de gestão carregados sob demanda
      window.MyPlanHubCore = {
        getActiveTrip: () => core.getActiveTrip(),
        getSelectedTrips: () => core.getSelectedTrips(),
        getState: () => core.getState(),
        save: (msg) => core.save(msg),
        saveTripRecord: (tr, msg, skip) => core.saveTripRecord(tr, msg, skip),
        toast: (m) => core.toast(m),
        uid: () => core.uid(),
        switchProView: (v) => core.switchProView(v),
        openCard: (id) => openProCardModal(id),
        openProject: (id) => core.openTripById?.(id),
        isCardDone: (a, dataOpt) => {
          const meta = getCardMeta(a);
          const d = dataOpt || meta?.tripRef?.data || core.getState();
          return isCardDone(a, d?.columns || getMergedColumns(), d?.params);
        },
        identityContext: () => getProIdentityContext(),
        fmtDate: (iso) => (iso ? core.fmtBR(iso) : ""),
        getMergedColumns: () => getMergedColumns(),
        getCardMeta: (a) => getCardMeta(a),
        renderAll: () => renderAll(),
        // v192: Bizagi → projeto novo (cria no servidor e abre o projeto)
        createProject: async (name, data) => {
          const created = await window.FeriasApi.createTrip(name, migrateProState(data), "", "professional");
          if (created && created.id && typeof core.refreshTripsAndLoad === "function") await core.refreshTripsAndLoad(created.id);
          return created;
        }
      };
      bindProEvents();
      // v118: colunas do quadro (reordenar / arquivar / restaurar)
      window.MyPlanBoardColumns?.register("professional", {
        getData: () => core.getState(),
        save: (msg) => core.save(msg),
        canEdit: () => core.getActiveTrip()?.role !== "viewer",
        openCard: (id) => openProCardModal(id),
        uid: () => core.uid(),
        toast: (m) => core.toast(m)
      });
      if (window.MyPlanMinutes?.init) {
        window.MyPlanMinutes.init({
          core,
          findCardContext: findProCardContext,
          getSortedActivities: getProSortedActivities,
          getMergedColumns,
          getAllAssignees: getAllProAssignees,
          openCardModal: openProCardModal,
          openDocPreview: openProDocPreviewModal,
          openRenameAttachment: openRenameAttachmentModal,
          resolveDocHref
        });
      }
    },
    migrateProState,
    getAllProTypes,
    getProTypeInfo,
    describeCardForHover,
    toggleProCardDone,
    getProSortedActivities,
    computeProTotals,
    renderAll,
    renderProGantt,
    renderProTimeline,
    renderProMap,
    renderProTravels,
    renderProControl,
    renderProDocs,
    renderProModalAttachments,
    renderProBoard,
    buildProSummaryHTML,
    openProCardModal,
    exportProXlsx,
    buildProWhatsAppText,
    syncGoogleDrive,
    openAllCardsModal,
    openArchivedCardsModal,
    openRenameAttachmentModal,
    openDriveFolderPickerModal,
    renderProViewIfDirty,
    isViewFresh: isProViewFresh,
    markViewRendered: markProViewRendered,
    onViewSwitch: onProFilterViewSwitch,
    getCurrentFilterSnapshot: getProCurrentFilterSnapshot,
    applyDefaultFilters: applyProDefaultFilters,
    applyStartupTimelinePrefs: applyProStartupTimelinePrefs,
    getProReportContext,
    computeProMapGroupsForReport,
    getProBizagiDiagramsForReport,
    clearProDashCross,
    getProMapCachedGroups: () => proMapCachedGroups,
    buildProTravelsAnalytics,
    shortLocationCityName,
    getCardAssigneesList,
    isCardDone,
    getMergedColumns
  };
})();
