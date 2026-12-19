/* ===== Ziza — Aplicação Principal (Modo Pessoal + Modo Profissional) ===== */
const LEGACY_KEY_1 = "ferias-pro-state-v1";
const LEGACY_KEY_2 = "ferias-planner-v1";
const THEME_KEY = "ziza-theme"; // v147: chave nova => todos voltam a abrir no modo claro; escolha manual continua salva
const PWA_DISMISS_KEY = "ferias-pro-pwa-dismissed";
const APP_MODE_KEY = "myplan-app-mode";
const SELECTED_TRIPS_PRO_KEY = "myplan-selected-trips-pro";
const GANTT_ZOOM_STEPS = [2.5, 3, 3.5, 4.5, 6, 8, 10, 13, 16, 19, 21, 22, 26, 32, 38, 44, 50, 58, 68, 82, 98, 116];

let appMode = localStorage.getItem(APP_MODE_KEY) === "professional" ? "professional" : "personal";
let lastPersonalView = "gantt";
let lastProView = "pro-board";
let activeGanttPrintCtx = null;
let ganttUnifiedMode = false;
let ganttConflictsOnly = false;
let unifiedSelectedTripIds = null;
let unifiedSelectionCustomized = false;
let unifiedCalMenuOpenBarId = null;
let personalDateFrom = "";
let personalDateTo = "";
const unifiedMetaMap = new WeakMap();
const unifiedConflictMap = new WeakMap();
const UNIFIED_CAL_PALETTE = ["#2563eb", "#10b981", "#f59e0b", "#ec4899", "#06b6d4", "#8b5cf6", "#ef4444", "#14b8a6", "#f97316", "#6366f1"];

function getTripMode(t) {
  return (t?.mode || t?.data?.mode) === "professional" ? "professional" : "personal";
}

function getSelectedTripsStorageKey() {
  return appMode === "professional" ? SELECTED_TRIPS_PRO_KEY : SELECTED_TRIPS_KEY;
}

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const uid = () => Math.random().toString(36).slice(2, 10);
const clone = o => JSON.parse(JSON.stringify(o));
const DAY = 864e5;
const WD = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MON = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const MON_ABBR = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];
const MON_FULL = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

function syncLocaleDateArrays() {
  const i18n = window.MyPlanI18n;
  if (!i18n) return;
  const wd = i18n.getWeekdayNames("short");
  const monShort = i18n.getMonthNames("short");
  const monUpper = i18n.getMonthNamesUpper();
  const monLong = i18n.getMonthNames("long");
  if (wd.length === 7) WD.splice(0, WD.length, ...wd);
  if (monShort.length === 12) MON.splice(0, MON.length, ...monShort);
  if (monUpper.length === 12) MON_ABBR.splice(0, MON_ABBR.length, ...monUpper);
  if (monLong.length === 12) MON_FULL.splice(0, MON_FULL.length, ...monLong);
}
syncLocaleDateArrays();

const SELECTED_TRIPS_KEY = "ferias-pro-selected-trips";
const CUSTOM_TAGS_KEY = "ferias-pro-custom-tags";
let ganttFilterTypes = new Set(Object.keys(window.ACTIVITY_TYPES || {}));
let ganttFilterTags = new Set();
let tableFilterTypes = new Set(Object.keys(window.ACTIVITY_TYPES || {}));
let tableFilterTags = new Set();
let selectedTripIds = [];
let loadedTripsMap = new Map();
const actOriginMap = new WeakMap();
const MULTI_TRIP_COLORS = ["#6366f1", "#10b981", "#f59e0b", "#ec4899", "#06b6d4", "#a78bfa"];
let ganttTypeMsel = null;
let ganttTagMsel = null;
let dashTypeMsel = null;
let dashTagMsel = null;
let finTypeMsel = null;
let finTagMsel = null;
let tableTypeMsel = null;
let tableTagMsel = null;
let modalTagsMsel = null;
let modalDraftTags = [];
let tripMultiMsel = null;
let editingTripRef = null;
let ganttMode = "gantt";
let ganttZoom = window.innerWidth < 720 ? 50 : 48;
let ganttFitEvents = false;
let ganttZoomBeforeFit = null;
let ganttZoomBeforeToday = null; // v133: zoom anterior ao foco "Hoje"
let ganttSlimRail = window.innerWidth < 720;
let checklistFilter = "";
let financeFilter = "all";
let activeFinanceDate = "";
let finExpanded = false;

let tripsCache = { ownTrips: [], sharedTrips: [], pendingShares: [] };
let activeTrip = null; // { id, name, role, ownerName, ... }
let state = migrateState(clone(window.DEFAULT_DATA));
let authMode = "login";
let deferredInstallPrompt = null;
let prefetchedPkpass = null;
let pwaPromptWaiters = [];

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}
window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault();
  deferredInstallPrompt = e;
  const menuBtn = $("#btnMenuInstall");
  if (menuBtn) menuBtn.hidden = false;
  pwaPromptWaiters.forEach(fn => { try { fn(e); } catch {} });
});
window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  const b = $("#pwaInstallBanner");
  const m = $("#btnMenuInstall");
  if (b) b.hidden = true;
  if (m) m.hidden = true;
});

function getTypeInfo(type) {
  return (window.ACTIVITY_TYPES && window.ACTIVITY_TYPES[type]) || {
    id: type || "Outro", label: type || "Outro", short: type || "Outro", icon: "•", cls: "Outro", costLabel: "Custo (R$)"
  };
}

function isExampleTrip(t) {
  return Boolean(t && (t.isExample === true || t.data?.isExample === true));
}

function migrateState(raw) {
  const def = clone(window.DEFAULT_DATA);
  const s = raw && typeof raw === "object" ? raw : {};
  const merged = {
    mode: s.mode === "professional" ? "professional" : "personal",
    isExample: Boolean(s.isExample),
    title: s.title || def.title,
    customTags: Array.isArray(s.customTags)
      ? [...new Set(s.customTags.map(t => String(t || "").trim()).filter(Boolean))]
      : [],
    personalColumns: Array.isArray(s.personalColumns) && s.personalColumns.length
      ? clone(s.personalColumns)
      : clone(def.personalColumns || [
          { id: "pcol_assuntos", title: "Assuntos", color: "#64748b" },
          { id: "pcol_plan",     title: "Planejando", color: "#0284c7" },
          { id: "pcol_conf",     title: "Reservado / Confirmado", color: "#2563eb" },
          { id: "pcol_done",     title: "Concluído", color: "#10b981" }
        ]),
    vehicle: Object.assign({}, def.vehicle, s.vehicle || {}),
    params: Object.assign({}, def.params, s.params || {}),
    scenarios: Array.isArray(s.scenarios) && s.scenarios.length ? s.scenarios : def.scenarios,
    activities: Array.isArray(s.activities) ? s.activities : [],
    checklist: Array.isArray(s.checklist) ? s.checklist : [],
    richDocs: Array.isArray(s.richDocs) ? clone(s.richDocs) : [],
    splitwise: s.splitwise && typeof s.splitwise === "object" ? clone(s.splitwise) : undefined
  };
  window.MyPlanUtils?.carryEnterpriseKeys?.(s, merged);
  merged.activities.forEach(a => {
    if (!a.id) a.id = uid();
    if (!a.end) a.end = a.start;
    if (a.extraCost == null) a.extraCost = 0;
    if (!Array.isArray(a.attachments)) a.attachments = [];
    if (!Array.isArray(a.tickets)) a.tickets = [];
    a.tags = Array.isArray(a.tags)
      ? [...new Set(a.tags.map(t => String(t || "").trim()).filter(Boolean))]
      : [];
    a.relatedCardIds = Array.isArray(a.relatedCardIds)
      ? [...new Set(a.relatedCardIds.map(x => String(x || "").trim()).filter(id => id && id !== String(a.id || "")))]
      : [];
    if (a.type === "Viagem") {
      if (a.charges == null) a.charges = merged.params.defaultCharges ?? 1;
      if (a.includeRouteCost === undefined) a.includeRouteCost = true;
    }
  });
  merged.checklist.forEach(c => { if (!c.id) c.id = uid(); });
  const rawFin = s.finance && typeof s.finance === "object" ? s.finance : {};
  merged.finance = {
    savingsGoal: Math.max(0, Number(rawFin.savingsGoal) || 0),
    dailyRecords: rawFin.dailyRecords && typeof rawFin.dailyRecords === "object" ? clone(rawFin.dailyRecords) : {}
  };
  const rawSw = s.splitwise && typeof s.splitwise === "object" ? s.splitwise : {};
  merged.splitwise = {
    participants: Array.isArray(rawSw.participants) ? clone(rawSw.participants) : [],
    expenses: Array.isArray(rawSw.expenses) ? clone(rawSw.expenses) : [],
    settlements: Array.isArray(rawSw.settlements) ? clone(rawSw.settlements) : []
  };
  return merged;
}

function getSelectedTrips() {
  const list = selectedTripIds.map(id => loadedTripsMap.get(id)).filter(Boolean);
  if (!list.length && activeTrip) {
    if (!loadedTripsMap.has(activeTrip.id)) loadedTripsMap.set(activeTrip.id, activeTrip);
    activeTrip.data = state;
    return [activeTrip];
  }
  return list;
}

function isMultiTripMode() {
  return getSelectedTrips().length > 1;
}

function getActivityMeta(a) {
  return a ? (actOriginMap.get(a) || null) : null;
}

function getTripBadgeHTML(a) {
  if (!isMultiTripMode()) return "";
  const meta = getActivityMeta(a);
  if (!meta?.tripName) return "";
  const col = MULTI_TRIP_COLORS[(meta.colorIdx || 0) % MULTI_TRIP_COLORS.length];
  return `<span class="trip-tag-pill" style="--tc:${col}" title="Viagem: ${esc(meta.tripName)}">${esc(meta.tripName)}</span>`;
}

function findActivityContext(id) {
  const trips = getSelectedTrips();
  for (const tr of trips) {
    const acts = tr?.data?.activities || [];
    const act = acts.find(x => x.id === id);
    if (act) return { trip: tr, data: tr.data, activity: act };
  }
  for (const tr of loadedTripsMap.values()) {
    const acts = tr?.data?.activities || [];
    const act = acts.find(x => x.id === id);
    if (act) return { trip: tr, data: tr.data, activity: act };
  }
  const fallback = (state.activities || []).find(x => x.id === id);
  return fallback ? { trip: activeTrip, data: state, activity: fallback } : null;
}

async function resolveTripRefById(tripId) {
  if (!tripId) return activeTrip;
  if (loadedTripsMap.has(tripId)) return loadedTripsMap.get(tripId);
  if (activeTrip && activeTrip.id === tripId) {
    loadedTripsMap.set(tripId, activeTrip);
    return activeTrip;
  }
  const res = await window.FeriasApi.getTrip(tripId);
  if (!res || !res.trip) return null;
  const m = getTripMode(res.trip);
  const data = m === "professional" && window.MyPlanPro
    ? window.MyPlanPro.migrateProState(res.trip.data)
    : migrateState(res.trip.data);
  const tr = { ...res.trip, mode: m, data };
  tr.data.title = tr.name || tr.data.title;
  loadedTripsMap.set(tr.id, tr);
  return tr;
}

function populateEventSelect(selEl, mode = "personal", currentTripId = "") {
  if (!selEl) return;
  const targetMode = mode === "professional" ? "professional" : "personal";
  const ownAll = (tripsCache.ownTrips || []).filter(t => getTripMode(t) === targetMode);
  const sharedAll = (tripsCache.sharedTrips || []).filter(t => getTripMode(t) === targetMode);

  // Fallback offline ou cache vazio
  const own = [...ownAll];
  const shared = [...sharedAll];
  const seen = new Set([...own, ...shared].map(t => t.id));
  loadedTripsMap.forEach(tr => {
    if (!seen.has(tr.id) && getTripMode(tr) === targetMode) {
      seen.add(tr.id);
      if (tr.role && tr.role !== "owner") shared.push(tr);
      else own.push(tr);
    }
  });
  if (activeTrip && !seen.has(activeTrip.id) && getTripMode(activeTrip) === targetMode) {
    seen.add(activeTrip.id);
    if (activeTrip.role && activeTrip.role !== "owner") shared.push(activeTrip);
    else own.push(activeTrip);
  }

  let html = "";
  if (own.length) {
    html += `<optgroup label="${targetMode === "professional" ? "Meus Projetos / Eventos" : "Meus Eventos & Viagens"}">`;
    own.forEach(t => {
      const title = loadedTripsMap.get(t.id)?.data?.title || t.name || t.data?.title || "Sem nome";
      html += `<option value="${esc(t.id)}">${esc(title)}</option>`;
    });
    html += `</optgroup>`;
  }
  if (shared.length) {
    html += `<optgroup label="Compartilhados comigo">`;
    shared.forEach(t => {
      const title = loadedTripsMap.get(t.id)?.data?.title || t.name || t.data?.title || "Compartilhado";
      const isViewer = t.role === "viewer" && t.id !== currentTripId;
      const ownerLbl = t.ownerName ? ` · ${t.ownerName}` : "";
      const roLbl = t.role === "viewer" ? " (somente leitura)" : "";
      html += `<option value="${esc(t.id)}"${isViewer ? " disabled" : ""}>${esc(title)}${esc(ownerLbl)}${roLbl}</option>`;
    });
    html += `</optgroup>`;
  }
  if (!html) {
    if (activeTrip && getTripMode(activeTrip) === targetMode) {
      html = `<option value="${esc(activeTrip.id)}">${esc(state.title || activeTrip.name || "Atual")}</option>`;
    } else {
      const newLabel = targetMode === "professional"
        ? "Criar novo Projeto Profissional"
        : "Criar novo Planejamento Pessoal";
      html = `<option value="__create_${targetMode}__">${esc(newLabel)}</option>`;
    }
  }
  selEl.innerHTML = html;
  const pickId = currentTripId && [...selEl.options].some(o => o.value === currentTripId)
    ? currentTripId
    : (activeTrip && [...selEl.options].some(o => o.value === activeTrip.id) ? activeTrip.id : (selEl.options[0]?.value || ""));
  if (pickId) selEl.value = pickId;
}

async function ensureTargetTripForMode(chosenId, targetMode) {
  const mode = targetMode === "professional" ? "professional" : "personal";
  if (chosenId && !String(chosenId).startsWith("__create_")) {
    const resolved = await resolveTripRefById(chosenId).catch(() => null);
    if (resolved) return resolved;
  }
  const existingOwn = (tripsCache.ownTrips || []).find(t => getTripMode(t) === mode);
  if (existingOwn) {
    const resolved = await resolveTripRefById(existingOwn.id).catch(() => null);
    if (resolved) return resolved;
  }
  for (const tr of loadedTripsMap.values()) {
    if (getTripMode(tr) === mode && tr.role !== "viewer") return tr;
  }
  if (window.FeriasApi?.isServer?.()) {
    if (mode === "professional") {
      const initialPro = buildFirstBlankData("professional");
      const created = await window.FeriasApi.createTrip(initialPro.title, initialPro, "", "professional");
      tripsCache = await window.FeriasApi.listTrips();
      const newId = created?.trip?.id || created?.id;
      if (newId) return await resolveTripRefById(newId);
    } else {
      const initialPer = buildFirstBlankData("personal");
      const created = await window.FeriasApi.createTrip(initialPer.title || "Planejamento Pessoal", initialPer, window.FeriasMaps?.getKey?.() || "", "personal");
      tripsCache = await window.FeriasApi.listTrips();
      const newId = created?.trip?.id || created?.id;
      if (newId) return await resolveTripRefById(newId);
    }
  }
  const localId = "local_" + uid();
  const localData = mode === "professional" && window.MyPlanPro
    ? window.MyPlanPro.migrateProState(clone(window.createDefaultProData ? window.createDefaultProData() : window.PRO_DEFAULT_DATA))
    : migrateState(clone(window.DEFAULT_DATA));
  const localTrip = { id: localId, name: localData.title, mode, role: "owner", data: localData };
  loadedTripsMap.set(localId, localTrip);
  return localTrip;
}

function convertPersonalActivityToProCard(a, targetTrip) {
  const tgtData = targetTrip?.data;
  const cols = Array.isArray(tgtData?.columns) && tgtData.columns.length ? tgtData.columns : (window.PRO_DEFAULT_COLUMNS || [{ id: "todo", title: "A Fazer" }]);
  const typeMap = {
    Viagem: "Viagem",
    Voo: "Viagem",
    Trem: "Viagem",
    "Ônibus": "Viagem",
    Navio: "Viagem",
    Hospedagem: "Viagem",
    Evento: "Reunião",
    Ingresso: "Despesa",
    Passeio: "Marco",
    Restaurante: "Despesa",
    "Período": "Planejamento",
    Outro: "Outro"
  };
  const proType = typeMap[a.type] || "Outro";
  const c = calc(a);
  const totalCost = Math.round(((c.total || 0) + (Number(a.extraCost) || 0)) * 100) / 100;
  const today = fmtISO(new Date());
  const start = a.start || today;
  const end = a.end && a.end >= start ? a.end : start;
  const colId = cols[0]?.id || "todo";
  const nextOrder = (tgtData?.activities || []).filter(x => x.columnId === colId).length;
  return {
    id: a.id || uid(),
    type: proType,
    columnId: colId,
    order: nextOrder,
    name: a.name || "Cartão Migrado",
    start,
    end,
    startTime: a.startTime || "",
    endTime: a.endTime || "",
    priority: "Média",
    progress: (a.completed || a.done) ? 100 : 0,
    completed: Boolean(a.completed || a.done), // v219 (M-02): Pessoal grava a.completed
    client: tgtData?.params?.clientDefault || "",
    assignee: "",
    location: a.location || (a.from && a.to ? `${a.from} ➔ ${a.to}` : (a.to || a.from || "")),
    coverColor: "",
    labels: [],
    tags: Array.isArray(a.tags) ? [...a.tags] : [],
    relatedCardIds: [],
    finDirection: totalCost > 0 ? "expense" : "none",
    amount: totalCost > 0 ? totalCost : 0,
    actualAmount: 0,
    finStatus: "Previsto",
    finDueDate: end || start,
    subtasks: [],
    notes: [
      a.notes || "",
      a.airline ? `Cia/Empresa: ${a.airline}` : "",
      a.bookingRef ? `Reserva: ${a.bookingRef}` : ""
    ].filter(Boolean).join(" · "),
    attachments: clone(a.attachments || []),
    qrPayload: a.qrPayload || "",
    qrFormat: a.qrFormat || ""
  };
}

function convertProCardToPersonalActivity(card) {
  const typeMap = {
    Viagem: "Viagem",
    "Reunião": "Evento",
    Marco: "Evento",
    Recebimento: "Outro",
    Despesa: "Ingresso"
  };
  const perType = typeMap[card.type] || "Evento";
  const today = fmtISO(new Date());
  const start = card.start || today;
  const end = (card.end && card.end >= start) ? card.end : start;
  const val = Number(card.actualAmount) > 0 ? Number(card.actualAmount) : (Number(card.amount) || 0);
  const extraCost = card.finDirection === "expense" && val > 0 ? val : 0;
  const noteParts = [
    card.notes || "",
    card.client ? `Cliente: ${card.client}` : "",
    card.assignee ? `Responsável: ${card.assignee}` : "",
    card.location ? `Local: ${card.location}` : ""
  ].filter(Boolean);
  return {
    id: card.id || uid(),
    type: perType,
    name: card.name || "Atividade Migrada",
    start,
    end,
    startTime: card.startTime || "",
    extraCost,
    tickets: extraCost > 0 ? [{ label: card.type || "Custo", qty: 1, unitPrice: extraCost }] : [],
    tags: Array.isArray(card.tags) ? [...card.tags] : [],
    relatedCardIds: [],
    notes: noteParts.join(" · "),
    attachments: clone(card.attachments || [])
  };
}

function saveTripRecord(targetTrip, msg, skipRender = false) {
  const tr = targetTrip || activeTrip;
  if (tr && tr.role === "viewer") {
    toast("Planejamento compartilhado somente para visualização.");
    if (!skipRender) render();
    return false;
  }
  if (tr) {
    tr.data = tr === activeTrip ? state : tr.data;
    tr.name = tr.data.title || tr.name;
    const mode = getTripMode(tr);
    tr.mode = mode;
    if (tr.data && typeof tr.data === "object") tr.data.mode = mode;
    // v199: itens de checklist vinculados ↔ cartões unidos (o servidor repete a mesma regra)
    try { window.MyPlanLinkedItems?.syncLinked?.(tr.data.activities); } catch (err) { console.warn(err); }
    // v102: automações e autoagendamento por dependências rodam antes do envio
    try { window.MyPlanUtils?.runSaveHooks?.(tr); } catch (err) { console.warn(err); }
    const payloadFn = () => ({
      name: tr.data.title || tr.name,
      mode,
      data: tr.data,
      gmapsKey: tr === activeTrip && window.FeriasMaps ? window.FeriasMaps.getKey() : (tr.gmapsKey || ""),
      updatedAt: Date.now()
    });
    if (!activeTrip || tr.id === activeTrip.id) {
      window.FeriasApi.schedulePush(tr.id, payloadFn);
    } else {
      // v217 (C-10): projeto secundário usa a mesma fila offline (antes o erro sumia em silêncio)
      window.FeriasApi.schedulePush(tr.id, payloadFn, 0, err => toast(err?.message || "Erro ao salvar."));
    }
  }
  if (!skipRender) render();
  if (msg) toast(msg);
  return true;
}

function save(msg, skipRender = false) {
  return saveTripRecord(activeTrip, msg, skipRender);
}

/* ---------- TEMA DIA / NOITE & PERSONALIZAÇÃO DE APARÊNCIA (PALETAS + LOGOS) ---------- */
const APPEARANCE_STORAGE_KEY = "myplan-appearance-v1";
const DEFAULT_APP_LOGO = "icons/icon.svg?v=155";
const DEFAULT_APP_NAME = "Ziza";
const HEAVY_CANVAS_VIEWS = new Set(["gantt", "personal-map", "pro-gantt", "pro-map"]);

const APPEARANCE_PALETTE_VARS = [
  "--bg", "--bg2", "--bg3", "--card", "--surface", "--surface-hover", "--topbar-bg", "--sidebar-bg",
  "--border", "--border-strong", "--text", "--text-strong", "--muted",
  "--primary", "--primary-foreground", "--accent", "--accent2", "--accent-foreground", "--edit", "--edit-focus",
  "--glow-1", "--glow-2", "--glow-3",
  "--btn-primary-bg", "--btn-primary-hover", "--btn-primary-text", "--btn-primary-shadow",
  "--tab-active-bg", "--tab-active-color", "--tab-active-shadow",
  "--gantt-label-bg", "--gantt-label-border"
];

const APPEARANCE_PALETTES = [
  {
    id: "default",
    name: "Padrão Ziza",
    swatches: {
      personal: { dark: ["#7c5cff", "#22d3ee", "#0b0f1a"], light: ["#5b45e8", "#0284c7", "#f1f5f9"] },
      professional: { dark: ["#2563eb", "#38bdf8", "#050c19"], light: ["#1d4ed8", "#0369a1", "#edf2f8"] }
    },
    tokens: null
  },
  {
    id: "ocean",
    name: "Oceano Royal",
    swatches: { dark: ["#2563eb", "#06b6d4", "#061325"], light: ["#1d4ed8", "#0284c7", "#eef5fc"] },
    tokens: {
      dark: {
        "--bg": "#061325", "--bg2": "#0c1f3a", "--bg3": "#142e52",
        "--surface": "rgba(125, 185, 255, 0.065)", "--surface-hover": "rgba(125, 185, 255, 0.12)",
        "--topbar-bg": "rgba(6, 19, 37, 0.88)", "--border": "rgba(125, 185, 255, 0.16)", "--border-strong": "rgba(125, 185, 255, 0.34)",
        "--text": "#e6f1ff", "--text-strong": "#ffffff", "--muted": "#8eb0d6",
        "--accent": "#3b82f6", "--accent2": "#22d3ee",
        "--edit": "rgba(59, 130, 246, 0.18)", "--edit-focus": "rgba(34, 211, 238, 0.26)",
        "--glow-1": "rgba(37, 99, 235, 0.26)", "--glow-2": "rgba(6, 182, 212, 0.18)", "--glow-3": "rgba(14, 165, 233, 0.08)",
        "--btn-primary-bg": "linear-gradient(135deg, #2563eb, #0891b2)", "--btn-primary-hover": "linear-gradient(135deg, #1d4ed8, #0e7490)",
        "--btn-primary-text": "#ffffff", "--btn-primary-shadow": "0 4px 14px rgba(37, 99, 235, 0.36)",
        "--tab-active-bg": "linear-gradient(135deg, rgba(37, 99, 235, 0.44), rgba(6, 182, 212, 0.28))",
        "--tab-active-color": "#ffffff", "--tab-active-shadow": "0 2px 10px rgba(37, 99, 235, 0.22)",
        "--gantt-label-bg": "rgba(10, 26, 50, 0.96)", "--gantt-label-border": "rgba(56, 189, 248, 0.26)"
      },
      light: {
        "--bg": "#eef5fc", "--bg2": "#ffffff", "--bg3": "#dceafb",
        "--surface": "rgba(255, 255, 255, 0.94)", "--surface-hover": "#f1f7fe",
        "--topbar-bg": "rgba(255, 255, 255, 0.92)", "--border": "rgba(15, 42, 82, 0.13)", "--border-strong": "rgba(15, 42, 82, 0.28)",
        "--text": "#0d223f", "--text-strong": "#06152b", "--muted": "#436085",
        "--accent": "#1d4ed8", "--accent2": "#0284c7",
        "--edit": "rgba(29, 78, 216, 0.09)", "--edit-focus": "rgba(2, 132, 199, 0.17)",
        "--glow-1": "rgba(29, 78, 216, 0.12)", "--glow-2": "rgba(2, 132, 199, 0.1)", "--glow-3": "rgba(6, 182, 212, 0.06)",
        "--btn-primary-bg": "linear-gradient(135deg, #1d4ed8, #0284c7)", "--btn-primary-hover": "linear-gradient(135deg, #1e40af, #0369a1)",
        "--btn-primary-text": "#ffffff", "--btn-primary-shadow": "0 4px 14px rgba(29, 78, 216, 0.28)",
        "--tab-active-bg": "linear-gradient(135deg, #1d4ed8, #0284c7)",
        "--tab-active-color": "#ffffff", "--tab-active-shadow": "0 2px 10px rgba(29, 78, 216, 0.22)",
        "--gantt-label-bg": "rgba(255, 255, 255, 0.98)", "--gantt-label-border": "rgba(29, 78, 216, 0.24)"
      }
    }
  },
  {
    id: "emerald",
    name: "Esmeralda",
    swatches: { dark: ["#10b981", "#2dd4bf", "#071713"], light: ["#047857", "#0d9488", "#eef8f4"] },
    tokens: {
      dark: {
        "--bg": "#071713", "--bg2": "#0e2620", "--bg3": "#16382f",
        "--surface": "rgba(110, 231, 183, 0.06)", "--surface-hover": "rgba(110, 231, 183, 0.12)",
        "--topbar-bg": "rgba(7, 23, 19, 0.88)", "--border": "rgba(110, 231, 183, 0.16)", "--border-strong": "rgba(110, 231, 183, 0.34)",
        "--text": "#e7f7f1", "--text-strong": "#ffffff", "--muted": "#8ebca9",
        "--accent": "#10b981", "--accent2": "#2dd4bf",
        "--edit": "rgba(16, 185, 129, 0.18)", "--edit-focus": "rgba(45, 212, 191, 0.26)",
        "--glow-1": "rgba(16, 185, 129, 0.24)", "--glow-2": "rgba(20, 184, 166, 0.17)", "--glow-3": "rgba(52, 211, 153, 0.08)",
        "--btn-primary-bg": "linear-gradient(135deg, #059669, #0d9488)", "--btn-primary-hover": "linear-gradient(135deg, #047857, #0f766e)",
        "--btn-primary-text": "#ffffff", "--btn-primary-shadow": "0 4px 14px rgba(5, 150, 105, 0.36)",
        "--tab-active-bg": "linear-gradient(135deg, rgba(16, 185, 129, 0.42), rgba(20, 184, 166, 0.26))",
        "--tab-active-color": "#ffffff", "--tab-active-shadow": "0 2px 10px rgba(16, 185, 129, 0.22)",
        "--gantt-label-bg": "rgba(11, 32, 26, 0.96)", "--gantt-label-border": "rgba(45, 212, 191, 0.26)"
      },
      light: {
        "--bg": "#eef8f4", "--bg2": "#ffffff", "--bg3": "#d7efe5",
        "--surface": "rgba(255, 255, 255, 0.94)", "--surface-hover": "#f1faf6",
        "--topbar-bg": "rgba(255, 255, 255, 0.92)", "--border": "rgba(6, 78, 59, 0.13)", "--border-strong": "rgba(6, 78, 59, 0.28)",
        "--text": "#0a2920", "--text-strong": "#041c15", "--muted": "#3d6b5c",
        "--accent": "#047857", "--accent2": "#0d9488",
        "--edit": "rgba(4, 120, 87, 0.09)", "--edit-focus": "rgba(13, 148, 136, 0.17)",
        "--glow-1": "rgba(4, 120, 87, 0.11)", "--glow-2": "rgba(13, 148, 136, 0.09)", "--glow-3": "rgba(16, 185, 129, 0.06)",
        "--btn-primary-bg": "linear-gradient(135deg, #047857, #0f766e)", "--btn-primary-hover": "linear-gradient(135deg, #065f46, #115e59)",
        "--btn-primary-text": "#ffffff", "--btn-primary-shadow": "0 4px 14px rgba(4, 120, 87, 0.26)",
        "--tab-active-bg": "linear-gradient(135deg, #047857, #0d9488)",
        "--tab-active-color": "#ffffff", "--tab-active-shadow": "0 2px 10px rgba(4, 120, 87, 0.22)",
        "--gantt-label-bg": "rgba(255, 255, 255, 0.98)", "--gantt-label-border": "rgba(4, 120, 87, 0.24)"
      }
    }
  },
  {
    id: "graphite",
    name: "Grafite Executivo",
    swatches: { dark: ["#64748b", "#38bdf8", "#0d1015"], light: ["#334155", "#0284c7", "#f1f3f6"] },
    tokens: {
      dark: {
        "--bg": "#0d1015", "--bg2": "#161b23", "--bg3": "#222936",
        "--surface": "rgba(226, 232, 240, 0.05)", "--surface-hover": "rgba(226, 232, 240, 0.1)",
        "--topbar-bg": "rgba(13, 16, 21, 0.9)", "--border": "rgba(203, 213, 225, 0.14)", "--border-strong": "rgba(203, 213, 225, 0.28)",
        "--text": "#e6edf3", "--text-strong": "#ffffff", "--muted": "#94a3b8",
        "--accent": "#475569", "--accent2": "#38bdf8",
        "--edit": "rgba(100, 116, 139, 0.22)", "--edit-focus": "rgba(56, 189, 248, 0.24)",
        "--glow-1": "rgba(100, 116, 139, 0.2)", "--glow-2": "rgba(56, 189, 248, 0.1)", "--glow-3": "rgba(148, 163, 184, 0.06)",
        "--btn-primary-bg": "linear-gradient(135deg, #475569, #334155)", "--btn-primary-hover": "linear-gradient(135deg, #334155, #1e293b)",
        "--btn-primary-text": "#ffffff", "--btn-primary-shadow": "0 4px 14px rgba(15, 23, 42, 0.45)",
        "--tab-active-bg": "linear-gradient(135deg, rgba(71, 85, 105, 0.65), rgba(51, 65, 85, 0.55))",
        "--tab-active-color": "#ffffff", "--tab-active-shadow": "0 2px 10px rgba(15, 23, 42, 0.3)",
        "--gantt-label-bg": "rgba(20, 24, 32, 0.96)", "--gantt-label-border": "rgba(148, 163, 184, 0.26)"
      },
      light: {
        "--bg": "#f1f3f6", "--bg2": "#ffffff", "--bg3": "#e2e6ec",
        "--surface": "rgba(255, 255, 255, 0.95)", "--surface-hover": "#f6f8fa",
        "--topbar-bg": "rgba(255, 255, 255, 0.92)", "--border": "rgba(15, 23, 42, 0.12)", "--border-strong": "rgba(15, 23, 42, 0.26)",
        "--text": "#111827", "--text-strong": "#030712", "--muted": "#4b5563",
        "--accent": "#334155", "--accent2": "#0369a1",
        "--edit": "rgba(51, 65, 85, 0.09)", "--edit-focus": "rgba(3, 105, 161, 0.15)",
        "--glow-1": "rgba(71, 85, 105, 0.09)", "--glow-2": "rgba(148, 163, 184, 0.08)", "--glow-3": "rgba(51, 65, 85, 0.05)",
        "--btn-primary-bg": "linear-gradient(135deg, #334155, #1e293b)", "--btn-primary-hover": "linear-gradient(135deg, #1e293b, #0f172a)",
        "--btn-primary-text": "#ffffff", "--btn-primary-shadow": "0 4px 14px rgba(15, 23, 42, 0.22)",
        "--tab-active-bg": "linear-gradient(135deg, #334155, #1e293b)",
        "--tab-active-color": "#ffffff", "--tab-active-shadow": "0 2px 10px rgba(15, 23, 42, 0.18)",
        "--gantt-label-bg": "rgba(255, 255, 255, 0.98)", "--gantt-label-border": "rgba(51, 65, 85, 0.24)"
      }
    }
  },
  {
    id: "amber",
    name: "Âmbar & Terracota",
    swatches: { dark: ["#d97706", "#fb923c", "#17100b"], light: ["#b45309", "#c2410c", "#faf5ef"] },
    tokens: {
      dark: {
        "--bg": "#17100b", "--bg2": "#241912", "--bg3": "#342419",
        "--surface": "rgba(251, 191, 36, 0.06)", "--surface-hover": "rgba(251, 191, 36, 0.12)",
        "--topbar-bg": "rgba(23, 16, 11, 0.9)", "--border": "rgba(251, 191, 36, 0.16)", "--border-strong": "rgba(251, 191, 36, 0.34)",
        "--text": "#faf2ea", "--text-strong": "#ffffff", "--muted": "#cbb39d",
        "--accent": "#d97706", "--accent2": "#fb923c",
        "--edit": "rgba(217, 119, 6, 0.19)", "--edit-focus": "rgba(251, 146, 60, 0.28)",
        "--glow-1": "rgba(217, 119, 6, 0.24)", "--glow-2": "rgba(234, 88, 12, 0.16)", "--glow-3": "rgba(245, 158, 11, 0.08)",
        "--btn-primary-bg": "linear-gradient(135deg, #b45309, #c2410c)", "--btn-primary-hover": "linear-gradient(135deg, #92400e, #9a3412)",
        "--btn-primary-text": "#ffffff", "--btn-primary-shadow": "0 4px 14px rgba(180, 83, 9, 0.38)",
        "--tab-active-bg": "linear-gradient(135deg, rgba(217, 119, 6, 0.45), rgba(194, 65, 12, 0.32))",
        "--tab-active-color": "#ffffff", "--tab-active-shadow": "0 2px 10px rgba(217, 119, 6, 0.22)",
        "--gantt-label-bg": "rgba(32, 22, 15, 0.96)", "--gantt-label-border": "rgba(251, 146, 60, 0.28)"
      },
      light: {
        "--bg": "#faf5ef", "--bg2": "#ffffff", "--bg3": "#f2e5d7",
        "--surface": "rgba(255, 255, 255, 0.95)", "--surface-hover": "#fdf8f3",
        "--topbar-bg": "rgba(255, 255, 255, 0.92)", "--border": "rgba(120, 53, 15, 0.14)", "--border-strong": "rgba(120, 53, 15, 0.28)",
        "--text": "#2c1a0e", "--text-strong": "#1b0f06", "--muted": "#6e513b",
        "--accent": "#b45309", "--accent2": "#c2410c",
        "--edit": "rgba(180, 83, 9, 0.09)", "--edit-focus": "rgba(194, 65, 12, 0.16)",
        "--glow-1": "rgba(217, 119, 6, 0.11)", "--glow-2": "rgba(234, 88, 12, 0.09)", "--glow-3": "rgba(245, 158, 11, 0.06)",
        "--btn-primary-bg": "linear-gradient(135deg, #b45309, #c2410c)", "--btn-primary-hover": "linear-gradient(135deg, #92400e, #9a3412)",
        "--btn-primary-text": "#ffffff", "--btn-primary-shadow": "0 4px 14px rgba(180, 83, 9, 0.26)",
        "--tab-active-bg": "linear-gradient(135deg, #b45309, #c2410c)",
        "--tab-active-color": "#ffffff", "--tab-active-shadow": "0 2px 10px rgba(180, 83, 9, 0.22)",
        "--gantt-label-bg": "rgba(255, 255, 255, 0.98)", "--gantt-label-border": "rgba(180, 83, 9, 0.25)"
      }
    }
  },
  {
    id: "indigo",
    name: "Índigo Moderno",
    swatches: { dark: ["#6366f1", "#a855f7", "#0b0c1e"], light: ["#4338ca", "#7c3aed", "#f2f3fc"] },
    tokens: {
      dark: {
        "--bg": "#0b0c1e", "--bg2": "#141633", "--bg3": "#1e214a",
        "--surface": "rgba(165, 180, 252, 0.065)", "--surface-hover": "rgba(165, 180, 252, 0.125)",
        "--topbar-bg": "rgba(11, 12, 30, 0.88)", "--border": "rgba(165, 180, 252, 0.16)", "--border-strong": "rgba(165, 180, 252, 0.34)",
        "--text": "#eef0ff", "--text-strong": "#ffffff", "--muted": "#9ea5d6",
        "--accent": "#6366f1", "--accent2": "#c084fc",
        "--edit": "rgba(99, 102, 241, 0.19)", "--edit-focus": "rgba(192, 132, 252, 0.27)",
        "--glow-1": "rgba(99, 102, 241, 0.26)", "--glow-2": "rgba(168, 85, 247, 0.18)", "--glow-3": "rgba(129, 140, 248, 0.08)",
        "--btn-primary-bg": "linear-gradient(135deg, #4f46e5, #7c3aed)", "--btn-primary-hover": "linear-gradient(135deg, #4338ca, #6d28d9)",
        "--btn-primary-text": "#ffffff", "--btn-primary-shadow": "0 4px 14px rgba(79, 70, 229, 0.38)",
        "--tab-active-bg": "linear-gradient(135deg, rgba(99, 102, 241, 0.45), rgba(168, 85, 247, 0.28))",
        "--tab-active-color": "#ffffff", "--tab-active-shadow": "0 2px 10px rgba(99, 102, 241, 0.24)",
        "--gantt-label-bg": "rgba(18, 20, 46, 0.96)", "--gantt-label-border": "rgba(165, 180, 252, 0.28)"
      },
      light: {
        "--bg": "#f2f3fc", "--bg2": "#ffffff", "--bg3": "#e2e4f8",
        "--surface": "rgba(255, 255, 255, 0.94)", "--surface-hover": "#f6f7fe",
        "--topbar-bg": "rgba(255, 255, 255, 0.92)", "--border": "rgba(49, 46, 129, 0.13)", "--border-strong": "rgba(49, 46, 129, 0.28)",
        "--text": "#171740", "--text-strong": "#0b0b26", "--muted": "#515385",
        "--accent": "#4338ca", "--accent2": "#7c3aed",
        "--edit": "rgba(67, 56, 202, 0.09)", "--edit-focus": "rgba(124, 58, 237, 0.16)",
        "--glow-1": "rgba(67, 56, 202, 0.11)", "--glow-2": "rgba(124, 58, 237, 0.09)", "--glow-3": "rgba(99, 102, 241, 0.06)",
        "--btn-primary-bg": "linear-gradient(135deg, #4338ca, #7c3aed)", "--btn-primary-hover": "linear-gradient(135deg, #3730a3, #6d28d9)",
        "--btn-primary-text": "#ffffff", "--btn-primary-shadow": "0 4px 14px rgba(67, 56, 202, 0.28)",
        "--tab-active-bg": "linear-gradient(135deg, #4338ca, #7c3aed)",
        "--tab-active-color": "#ffffff", "--tab-active-shadow": "0 2px 10px rgba(67, 56, 202, 0.22)",
        "--gantt-label-bg": "rgba(255, 255, 255, 0.98)", "--gantt-label-border": "rgba(67, 56, 202, 0.24)"
      }
    }
  },
  {
    id: "ruby",
    name: "Vinho & Rubi",
    swatches: { dark: ["#e11d48", "#fb7185", "#170a10"], light: ["#be123c", "#9f1239", "#fbf1f4"] },
    tokens: {
      dark: {
        "--bg": "#170a10", "--bg2": "#25111a", "--bg3": "#361926",
        "--surface": "rgba(251, 113, 133, 0.065)", "--surface-hover": "rgba(251, 113, 133, 0.125)",
        "--topbar-bg": "rgba(23, 10, 16, 0.9)", "--border": "rgba(251, 113, 133, 0.17)", "--border-strong": "rgba(251, 113, 133, 0.35)",
        "--text": "#fceef2", "--text-strong": "#ffffff", "--muted": "#d1a3b2",
        "--accent": "#e11d48", "--accent2": "#fb7185",
        "--edit": "rgba(225, 29, 72, 0.2)", "--edit-focus": "rgba(251, 113, 133, 0.28)",
        "--glow-1": "rgba(225, 29, 72, 0.25)", "--glow-2": "rgba(190, 24, 93, 0.16)", "--glow-3": "rgba(244, 63, 94, 0.08)",
        "--btn-primary-bg": "linear-gradient(135deg, #be123c, #9f1239)", "--btn-primary-hover": "linear-gradient(135deg, #9f1239, #881337)",
        "--btn-primary-text": "#ffffff", "--btn-primary-shadow": "0 4px 14px rgba(190, 18, 60, 0.38)",
        "--tab-active-bg": "linear-gradient(135deg, rgba(225, 29, 72, 0.45), rgba(159, 18, 57, 0.32))",
        "--tab-active-color": "#ffffff", "--tab-active-shadow": "0 2px 10px rgba(225, 29, 72, 0.24)",
        "--gantt-label-bg": "rgba(34, 15, 24, 0.96)", "--gantt-label-border": "rgba(251, 113, 133, 0.28)"
      },
      light: {
        "--bg": "#fbf1f4", "--bg2": "#ffffff", "--bg3": "#f3dce3",
        "--surface": "rgba(255, 255, 255, 0.95)", "--surface-hover": "#fdf6f8",
        "--topbar-bg": "rgba(255, 255, 255, 0.92)", "--border": "rgba(136, 19, 55, 0.14)", "--border-strong": "rgba(136, 19, 55, 0.28)",
        "--text": "#2c0d18", "--text-strong": "#1b060d", "--muted": "#754656",
        "--accent": "#be123c", "--accent2": "#9f1239",
        "--edit": "rgba(190, 18, 60, 0.09)", "--edit-focus": "rgba(159, 18, 57, 0.16)",
        "--glow-1": "rgba(190, 18, 60, 0.1)", "--glow-2": "rgba(159, 18, 57, 0.08)", "--glow-3": "rgba(225, 29, 72, 0.05)",
        "--btn-primary-bg": "linear-gradient(135deg, #be123c, #9f1239)", "--btn-primary-hover": "linear-gradient(135deg, #9f1239, #881337)",
        "--btn-primary-text": "#ffffff", "--btn-primary-shadow": "0 4px 14px rgba(190, 18, 60, 0.26)",
        "--tab-active-bg": "linear-gradient(135deg, #be123c, #9f1239)",
        "--tab-active-color": "#ffffff", "--tab-active-shadow": "0 2px 10px rgba(190, 18, 60, 0.22)",
        "--gantt-label-bg": "rgba(255, 255, 255, 0.98)", "--gantt-label-border": "rgba(190, 18, 60, 0.24)"
      }
    }
  },
  {
    id: "neutral",
    name: "Minimalista Neutro",
    swatches: { dark: ["#52525b", "#e4e4e7", "#0d0d0f"], light: ["#27272a", "#52525b", "#f5f5f5"] },
    tokens: {
      dark: {
        "--bg": "#0d0d0f", "--bg2": "#17171a", "--bg3": "#242429",
        "--surface": "rgba(255, 255, 255, 0.05)", "--surface-hover": "rgba(255, 255, 255, 0.1)",
        "--topbar-bg": "rgba(13, 13, 15, 0.92)", "--border": "rgba(255, 255, 255, 0.13)", "--border-strong": "rgba(255, 255, 255, 0.28)",
        "--text": "#f4f4f5", "--text-strong": "#ffffff", "--muted": "#a1a1aa",
        "--accent": "#52525b", "--accent2": "#e4e4e7",
        "--edit": "rgba(161, 161, 170, 0.16)", "--edit-focus": "rgba(228, 228, 231, 0.22)",
        "--glow-1": "rgba(161, 161, 170, 0.1)", "--glow-2": "rgba(113, 113, 122, 0.08)", "--glow-3": "rgba(82, 82, 91, 0.05)",
        "--btn-primary-bg": "linear-gradient(135deg, #3f3f46, #27272a)", "--btn-primary-hover": "linear-gradient(135deg, #52525b, #3f3f46)",
        "--btn-primary-text": "#ffffff", "--btn-primary-shadow": "0 4px 14px rgba(0, 0, 0, 0.45)",
        "--tab-active-bg": "linear-gradient(135deg, rgba(82, 82, 91, 0.72), rgba(63, 63, 70, 0.62))",
        "--tab-active-color": "#ffffff", "--tab-active-shadow": "0 2px 10px rgba(0, 0, 0, 0.3)",
        "--gantt-label-bg": "rgba(22, 22, 26, 0.96)", "--gantt-label-border": "rgba(161, 161, 170, 0.26)"
      },
      light: {
        "--bg": "#f5f5f5", "--bg2": "#ffffff", "--bg3": "#e5e5e5",
        "--surface": "rgba(255, 255, 255, 0.96)", "--surface-hover": "#fafafa",
        "--topbar-bg": "rgba(255, 255, 255, 0.94)", "--border": "rgba(24, 24, 27, 0.12)", "--border-strong": "rgba(24, 24, 27, 0.28)",
        "--text": "#18181b", "--text-strong": "#09090b", "--muted": "#52525b",
        "--accent": "#27272a", "--accent2": "#52525b",
        "--edit": "rgba(39, 39, 42, 0.08)", "--edit-focus": "rgba(39, 39, 42, 0.15)",
        "--glow-1": "rgba(113, 113, 122, 0.07)", "--glow-2": "rgba(161, 161, 170, 0.06)", "--glow-3": "rgba(82, 82, 91, 0.04)",
        "--btn-primary-bg": "linear-gradient(135deg, #27272a, #18181b)", "--btn-primary-hover": "linear-gradient(135deg, #18181b, #09090b)",
        "--btn-primary-text": "#ffffff", "--btn-primary-shadow": "0 4px 14px rgba(0, 0, 0, 0.2)",
        "--tab-active-bg": "linear-gradient(135deg, #27272a, #18181b)",
        "--tab-active-color": "#ffffff", "--tab-active-shadow": "0 2px 10px rgba(0, 0, 0, 0.16)",
        "--gantt-label-bg": "rgba(255, 255, 255, 0.98)", "--gantt-label-border": "rgba(39, 39, 42, 0.22)"
      }
    }
  }
];

const UI_STYLE_PRESETS = [
  { id: "nova", nameKey: "appearance.styles.nova.name", descKey: "appearance.styles.nova.desc", fallbackName: "Nova (Super App)", fallbackDesc: "Visual premium: WhatsApp em destaque, menu de funções e superfícies modernas", swatches: ["#0b0f1c", "#7c6cff", "#25d366"] },
  { id: "default", nameKey: "appearance.styles.default.name", descKey: "appearance.styles.default.desc", fallbackName: "Clássico", fallbackDesc: "Visual original equilibrado do Ziza" },
  { id: "organic-bento", nameKey: "appearance.styles.organic-bento.name", descKey: "appearance.styles.organic-bento.desc", fallbackName: "Organic Bento", fallbackDesc: "Cards amplos, menu flutuante e cápsulas suaves" },
  { id: "glassmorphism", nameKey: "appearance.styles.glassmorphism.name", descKey: "appearance.styles.glassmorphism.desc", fallbackName: "Glass Studio", fallbackDesc: "Vidro translúcido, blur ambiental e micro-bordas" },
  { id: "soft-tactile", nameKey: "appearance.styles.soft-tactile.name", descKey: "appearance.styles.soft-tactile.desc", fallbackName: "Soft Skeuo / Tátil 3D", fallbackDesc: "Relevo suave, profundidade física e controles táteis" },
  { id: "executive-precision", nameKey: "appearance.styles.executive-precision.name", descKey: "appearance.styles.executive-precision.desc", fallbackName: "Executive Precision", fallbackDesc: "Geometria cirúrgica, bordas nítidas e números tabulares" },
  { id: "editorial-swiss", nameKey: "appearance.styles.editorial-swiss.name", descKey: "appearance.styles.editorial-swiss.desc", fallbackName: "Editorial Clean", fallbackDesc: "Superfícies tipo papel/grafite fosco e divisórias refinadas" },
  {
    id: "enigma",
    nameKey: "appearance.styles.enigma.name",
    descKey: "appearance.styles.enigma.desc",
    fallbackName: "Enigma",
    fallbackDesc: "Preto Cadeado, Pergaminho e destaque Verde Lanterna (60/30/10)",
    swatches: ["#15171C", "#E6DCC8", "#3BE38B"],
    tokens: {
      dark: {
        "--bg": "#15171c", "--bg2": "#1d2028", "--bg3": "#272b35",
        "--surface": "rgba(29, 32, 40, 0.94)", "--surface-hover": "#252933",
        "--topbar-bg": "rgba(21, 23, 28, 0.95)", "--sidebar-bg": "#15171c",
        "--border": "rgba(230, 220, 200, 0.16)", "--border-strong": "rgba(230, 220, 200, 0.32)",
        "--text": "#f2ece0", "--text-strong": "#fffdf8", "--muted": "#bdb39f",
        "--accent": "#3be38b", "--accent2": "#e6dcc8",
        "--edit": "rgba(59, 227, 139, 0.15)", "--edit-focus": "rgba(59, 227, 139, 0.24)",
        "--glow-1": "rgba(59, 227, 139, 0.13)", "--glow-2": "rgba(230, 220, 200, 0.08)", "--glow-3": "rgba(59, 227, 139, 0.04)",
        "--btn-primary-bg": "#3be38b", "--btn-primary-hover": "#2cd47d",
        "--btn-primary-text": "#0f1412", "--btn-primary-shadow": "0 4px 14px rgba(59, 227, 139, 0.28)",
        "--tab-active-bg": "#e6dcc8", "--tab-active-color": "#15171c", "--tab-active-shadow": "0 2px 10px rgba(230, 220, 200, 0.22)",
        "--gantt-label-bg": "rgba(24, 27, 34, 0.97)", "--gantt-label-border": "rgba(230, 220, 200, 0.24)"
      },
      light: {
        "--bg": "#f3ece0", "--bg2": "#fdfbf7", "--bg3": "#e6dcc8",
        "--surface": "rgba(253, 251, 247, 0.96)", "--surface-hover": "#efe6d6",
        "--topbar-bg": "rgba(253, 251, 247, 0.95)", "--sidebar-bg": "#fdfbf7",
        "--border": "rgba(21, 23, 28, 0.13)", "--border-strong": "rgba(21, 23, 28, 0.28)",
        "--text": "#15171c", "--text-strong": "#0b0d10", "--muted": "#57534a",
        "--accent": "#18a960", "--accent2": "#15171c",
        "--edit": "rgba(59, 227, 139, 0.18)", "--edit-focus": "rgba(24, 169, 96, 0.24)",
        "--glow-1": "rgba(59, 227, 139, 0.11)", "--glow-2": "rgba(230, 220, 200, 0.18)", "--glow-3": "rgba(21, 23, 28, 0.04)",
        "--btn-primary-bg": "#15171c", "--btn-primary-hover": "#242832",
        "--btn-primary-text": "#3be38b", "--btn-primary-shadow": "0 4px 14px rgba(21, 23, 28, 0.22)",
        "--tab-active-bg": "#15171c", "--tab-active-color": "#e6dcc8", "--tab-active-shadow": "0 2px 10px rgba(21, 23, 28, 0.18)",
        "--gantt-label-bg": "rgba(253, 251, 247, 0.98)", "--gantt-label-border": "rgba(21, 23, 28, 0.2)"
      }
    }
  },
  {
    id: "remada",
    nameKey: "appearance.styles.remada.name",
    descKey: "appearance.styles.remada.desc",
    fallbackName: "Remada",
    fallbackDesc: "Cinza Cais, Azul Lago Fundo e destaque Laranja Colete (60/30/10)",
    swatches: ["#E8EBEA", "#0F2D4F", "#FF6A13"],
    tokens: {
      light: {
        "--bg": "#e8ebea", "--bg2": "#ffffff", "--bg3": "#dce1e0",
        "--surface": "rgba(255, 255, 255, 0.96)", "--surface-hover": "#f2f4f3",
        "--topbar-bg": "rgba(255, 255, 255, 0.95)", "--sidebar-bg": "#ffffff",
        "--border": "rgba(15, 45, 79, 0.14)", "--border-strong": "rgba(15, 45, 79, 0.3)",
        "--text": "#0f2d4f", "--text-strong": "#091d34", "--muted": "#47607b",
        "--accent": "#ff6a13", "--accent2": "#0f2d4f",
        "--edit": "rgba(255, 106, 19, 0.11)", "--edit-focus": "rgba(255, 106, 19, 0.2)",
        "--glow-1": "rgba(15, 45, 79, 0.08)", "--glow-2": "rgba(255, 106, 19, 0.08)", "--glow-3": "rgba(15, 45, 79, 0.04)",
        "--btn-primary-bg": "#ff6a13", "--btn-primary-hover": "#e55a09",
        "--btn-primary-text": "#ffffff", "--btn-primary-shadow": "0 4px 14px rgba(255, 106, 19, 0.3)",
        "--tab-active-bg": "#0f2d4f", "--tab-active-color": "#ffffff", "--tab-active-shadow": "0 2px 10px rgba(15, 45, 79, 0.22)",
        "--gantt-label-bg": "rgba(255, 255, 255, 0.98)", "--gantt-label-border": "rgba(15, 45, 79, 0.22)"
      },
      dark: {
        "--bg": "#091b30", "--bg2": "#0f2d4f", "--bg3": "#173b63",
        "--surface": "rgba(15, 45, 79, 0.88)", "--surface-hover": "#153961",
        "--topbar-bg": "rgba(9, 27, 48, 0.94)", "--sidebar-bg": "#0b223c",
        "--border": "rgba(232, 235, 234, 0.15)", "--border-strong": "rgba(232, 235, 234, 0.3)",
        "--text": "#e8ebea", "--text-strong": "#ffffff", "--muted": "#9db4cc",
        "--accent": "#ff6a13", "--accent2": "#e8ebea",
        "--edit": "rgba(255, 106, 19, 0.18)", "--edit-focus": "rgba(255, 106, 19, 0.28)",
        "--glow-1": "rgba(255, 106, 19, 0.14)", "--glow-2": "rgba(15, 45, 79, 0.35)", "--glow-3": "rgba(232, 235, 234, 0.05)",
        "--btn-primary-bg": "#ff6a13", "--btn-primary-hover": "#ff7e33",
        "--btn-primary-text": "#ffffff", "--btn-primary-shadow": "0 4px 14px rgba(255, 106, 19, 0.34)",
        "--tab-active-bg": "#ff6a13", "--tab-active-color": "#ffffff", "--tab-active-shadow": "0 2px 10px rgba(255, 106, 19, 0.28)",
        "--gantt-label-bg": "rgba(13, 38, 66, 0.97)", "--gantt-label-border": "rgba(232, 235, 234, 0.22)"
      }
    }
  },
  {
    id: "nota",
    nameKey: "appearance.styles.nota.name",
    descKey: "appearance.styles.nota.desc",
    fallbackName: "Nota",
    fallbackDesc: "Branco Frasco, Verde Vetiver e destaque Rosa Peônia (60/30/10)",
    swatches: ["#F6F3EE", "#34402A", "#CC336B"],
    tokens: {
      light: {
        "--bg": "#f6f3ee", "--bg2": "#fcfbf8", "--bg3": "#eae4da",
        "--surface": "rgba(252, 251, 248, 0.96)", "--surface-hover": "#f2ede4",
        "--topbar-bg": "rgba(252, 251, 248, 0.95)", "--sidebar-bg": "#fcfbf8",
        "--border": "rgba(52, 64, 42, 0.14)", "--border-strong": "rgba(52, 64, 42, 0.3)",
        "--text": "#293221", "--text-strong": "#1a2115", "--muted": "#5e6855",
        "--accent": "#cc336b", "--accent2": "#34402a",
        "--edit": "rgba(204, 51, 107, 0.1)", "--edit-focus": "rgba(204, 51, 107, 0.18)",
        "--glow-1": "rgba(204, 51, 107, 0.08)", "--glow-2": "rgba(52, 64, 42, 0.08)", "--glow-3": "rgba(204, 51, 107, 0.04)",
        "--btn-primary-bg": "#cc336b", "--btn-primary-hover": "#b5285c",
        "--btn-primary-text": "#ffffff", "--btn-primary-shadow": "0 4px 14px rgba(204, 51, 107, 0.28)",
        "--tab-active-bg": "#34402a", "--tab-active-color": "#f6f3ee", "--tab-active-shadow": "0 2px 10px rgba(52, 64, 42, 0.22)",
        "--gantt-label-bg": "rgba(252, 251, 248, 0.98)", "--gantt-label-border": "rgba(52, 64, 42, 0.22)"
      },
      dark: {
        "--bg": "#171e12", "--bg2": "#222c1b", "--bg3": "#2e3a25",
        "--surface": "rgba(34, 44, 27, 0.92)", "--surface-hover": "#2b3722",
        "--topbar-bg": "rgba(23, 30, 18, 0.94)", "--sidebar-bg": "#1c2416",
        "--border": "rgba(246, 243, 238, 0.14)", "--border-strong": "rgba(246, 243, 238, 0.28)",
        "--text": "#f6f3ee", "--text-strong": "#ffffff", "--muted": "#b2b9a8",
        "--accent": "#e04a80", "--accent2": "#c8d6b9",
        "--edit": "rgba(224, 74, 128, 0.18)", "--edit-focus": "rgba(224, 74, 128, 0.28)",
        "--glow-1": "rgba(204, 51, 107, 0.15)", "--glow-2": "rgba(52, 64, 42, 0.3)", "--glow-3": "rgba(246, 243, 238, 0.05)",
        "--btn-primary-bg": "#cc336b", "--btn-primary-hover": "#df457d",
        "--btn-primary-text": "#ffffff", "--btn-primary-shadow": "0 4px 14px rgba(204, 51, 107, 0.34)",
        "--tab-active-bg": "#cc336b", "--tab-active-color": "#ffffff", "--tab-active-shadow": "0 2px 10px rgba(204, 51, 107, 0.28)",
        "--gantt-label-bg": "rgba(30, 39, 24, 0.97)", "--gantt-label-border": "rgba(246, 243, 238, 0.2)"
      }
    }
  },
  {
    id: "nordic-mist",
    nameKey: "appearance.styles.nordic-mist.name",
    descKey: "appearance.styles.nordic-mist.desc",
    fallbackName: "Nordic Mist",
    fallbackDesc: "Minimalismo escandinavo clean: névoa ártica, ardósia fiorde e teal glacial",
    swatches: ["#F4F7F9", "#243447", "#0D9488"],
    tokens: {
      light: {
        "--bg": "#f4f7f9", "--bg2": "#ffffff", "--bg3": "#e6eef2",
        "--surface": "rgba(255, 255, 255, 0.96)", "--surface-hover": "#f8fafc",
        "--topbar-bg": "rgba(255, 255, 255, 0.95)", "--sidebar-bg": "#ffffff",
        "--border": "rgba(36, 52, 71, 0.11)", "--border-strong": "rgba(36, 52, 71, 0.24)",
        "--text": "#1e2d3d", "--text-strong": "#0f1a26", "--muted": "#5b6e82",
        "--accent": "#0d9488", "--accent2": "#243447",
        "--edit": "rgba(13, 148, 136, 0.1)", "--edit-focus": "rgba(13, 148, 136, 0.18)",
        "--glow-1": "rgba(13, 148, 136, 0.07)", "--glow-2": "rgba(36, 52, 71, 0.05)", "--glow-3": "rgba(13, 148, 136, 0.03)",
        "--btn-primary-bg": "#0d9488", "--btn-primary-hover": "#0f766e",
        "--btn-primary-text": "#ffffff", "--btn-primary-shadow": "0 3px 12px rgba(13, 148, 136, 0.24)",
        "--tab-active-bg": "#e6f5f3", "--tab-active-color": "#0f766e", "--tab-active-shadow": "none",
        "--gantt-label-bg": "rgba(255, 255, 255, 0.98)", "--gantt-label-border": "rgba(36, 52, 71, 0.18)"
      },
      dark: {
        "--bg": "#0e141b", "--bg2": "#151e28", "--bg3": "#1e2a38",
        "--surface": "rgba(21, 30, 40, 0.94)", "--surface-hover": "#1b2633",
        "--topbar-bg": "rgba(14, 20, 27, 0.95)", "--sidebar-bg": "#111821",
        "--border": "rgba(220, 232, 240, 0.11)", "--border-strong": "rgba(220, 232, 240, 0.24)",
        "--text": "#e4edf4", "--text-strong": "#f8fbfd", "--muted": "#8ea2b5",
        "--accent": "#2dd4bf", "--accent2": "#94a3b8",
        "--edit": "rgba(45, 212, 191, 0.15)", "--edit-focus": "rgba(45, 212, 191, 0.24)",
        "--glow-1": "rgba(45, 212, 191, 0.1)", "--glow-2": "rgba(56, 189, 248, 0.06)", "--glow-3": "rgba(45, 212, 191, 0.04)",
        "--btn-primary-bg": "#14b8a6", "--btn-primary-hover": "#2dd4bf",
        "--btn-primary-text": "#062421", "--btn-primary-shadow": "0 4px 14px rgba(20, 184, 166, 0.28)",
        "--tab-active-bg": "rgba(45, 212, 191, 0.16)", "--tab-active-color": "#5eead4", "--tab-active-shadow": "none",
        "--gantt-label-bg": "rgba(19, 27, 36, 0.97)", "--gantt-label-border": "rgba(220, 232, 240, 0.18)"
      }
    }
  },
  {
    id: "mono-atelier",
    nameKey: "appearance.styles.mono-atelier.name",
    descKey: "appearance.styles.mono-atelier.desc",
    fallbackName: "Mono Atelier",
    fallbackDesc: "Galeria arquitetônica moderna: alabastro, tinta carbono e toque cobalto",
    swatches: ["#FAF9F6", "#18181B", "#3B5BFF"],
    tokens: {
      light: {
        "--bg": "#faf9f6", "--bg2": "#ffffff", "--bg3": "#f0eee9",
        "--surface": "#ffffff", "--surface-hover": "#f7f6f2",
        "--topbar-bg": "rgba(255, 255, 255, 0.96)", "--sidebar-bg": "#ffffff",
        "--border": "rgba(24, 24, 27, 0.1)", "--border-strong": "rgba(24, 24, 27, 0.24)",
        "--text": "#18181b", "--text-strong": "#09090b", "--muted": "#63636b",
        "--accent": "#3b5bff", "--accent2": "#18181b",
        "--edit": "rgba(59, 91, 255, 0.09)", "--edit-focus": "rgba(59, 91, 255, 0.16)",
        "--glow-1": "rgba(59, 91, 255, 0.06)", "--glow-2": "rgba(24, 24, 27, 0.04)", "--glow-3": "rgba(59, 91, 255, 0.02)",
        "--btn-primary-bg": "#18181b", "--btn-primary-hover": "#3b5bff",
        "--btn-primary-text": "#ffffff", "--btn-primary-shadow": "0 2px 10px rgba(24, 24, 27, 0.16)",
        "--tab-active-bg": "#eef1ff", "--tab-active-color": "#2b46d9", "--tab-active-shadow": "none",
        "--gantt-label-bg": "rgba(255, 255, 255, 0.99)", "--gantt-label-border": "rgba(24, 24, 27, 0.16)"
      },
      dark: {
        "--bg": "#101114", "--bg2": "#17191e", "--bg3": "#21242b",
        "--surface": "rgba(23, 25, 30, 0.95)", "--surface-hover": "#1f2229",
        "--topbar-bg": "rgba(16, 17, 20, 0.95)", "--sidebar-bg": "#121317",
        "--border": "rgba(250, 249, 246, 0.1)", "--border-strong": "rgba(250, 249, 246, 0.24)",
        "--text": "#f4f3ee", "--text-strong": "#ffffff", "--muted": "#9a9aa3",
        "--accent": "#6380ff", "--accent2": "#faf9f6",
        "--edit": "rgba(99, 128, 255, 0.16)", "--edit-focus": "rgba(99, 128, 255, 0.25)",
        "--glow-1": "rgba(99, 128, 255, 0.12)", "--glow-2": "rgba(250, 249, 246, 0.05)", "--glow-3": "rgba(99, 128, 255, 0.04)",
        "--btn-primary-bg": "#3b5bff", "--btn-primary-hover": "#5571ff",
        "--btn-primary-text": "#ffffff", "--btn-primary-shadow": "0 4px 14px rgba(59, 91, 255, 0.3)",
        "--tab-active-bg": "rgba(99, 128, 255, 0.18)", "--tab-active-color": "#93a8ff", "--tab-active-shadow": "none",
        "--gantt-label-bg": "rgba(21, 23, 28, 0.98)", "--gantt-label-border": "rgba(250, 249, 246, 0.16)"
      }
    }
  }
];
const ALLOWED_UI_STYLES = UI_STYLE_PRESETS.map(s => s.id);
const uiStyleAccordionOpen = { personal: false, professional: false };

/* v111 — Densidade de linha do Gantt / Linha do Tempo (por modo, persistida) */
const ALLOWED_GANTT_DENSITIES = ["comfortable", "compact", "ultra"];
const GANTT_DENSITY_LABELS = {
  comfortable: ["gantt.density.comfortable", "Confortável"],
  compact: ["gantt.density.compact", "Compacto"],
  ultra: ["gantt.density.ultra", "Ultra-Clean"]
};

function createEmptyAppearance() {
  return {
    personal: {
      paletteId: "default",
      customPrimary: "#7c5cff",
      customAccent: "",
      customBg: "",
      customCard: "",
      customSidebar: "",
      borderRadius: "rounded",
      logoDataUrl: "",
      appName: "",
      density: "comfortable",
      ganttDensity: "comfortable",
      uiStyle: "nova",
      menuOrder: []
    },
    professional: {
      paletteId: "default",
      customPrimary: "#2563eb",
      customAccent: "",
      customBg: "",
      customCard: "",
      customSidebar: "",
      borderRadius: "rounded",
      logoDataUrl: "",
      appName: "",
      density: "comfortable",
      ganttDensity: "comfortable",
      uiStyle: "nova",
      menuOrder: []
    },
    novaV1: true,
    preNova: null,
    layout: { navPos: "left", sidebarCollapsed: false, autoCollapseHeavy: false, showTopBar: false },
    boardCondensed: normalizeBoardCondensedPrefs({}),
    startup: {
      defaultMode: "last",
      proView: "",
      personalView: "",
      proTimelineMode: "gantt",
      proTimelineGroup: "none",
      proTimelineUnified: false,
      personalTimelineMode: "gantt",
      personalTimelineUnified: false,
      defaultFilters: {
        professional: { type: "", prio: "", assignee: "", done: "", dateFrom: "", dateTo: "", search: "", tag: "" },
        personal: { type: "", prio: "", assignee: "", done: "", dateFrom: "", dateTo: "", search: "", tag: "" }
      }
    },
    filterSync: {
      professional: true,
      personal: true
    }
  };
}

let appearancePrefs = createEmptyAppearance();
let appearanceLogoScope = { personal: "project", professional: "project" };
let sidebarManualExpandOnHeavy = false;
// v117: enquanto o popover "..." da sidebar desktop está aberto, o estado
// recolhido/expandido fica congelado (Auto-recolher não move a âncora).
let sidebarLayoutFrozen = false;
let currentActiveViewId = "gantt";
// Quadro condensado: true quando o usuário expande a barra lateral manualmente dentro do Quadro.
let boardCondensedSidebarExpanded = false;

function hexToRgb(hex) {
  const m = String(hex || "").trim().match(/^#?([0-9a-f]{6})$/i);
  if (!m) return { r: 37, g: 99, b: 235 };
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}
function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s = Math.max(0, Math.min(100, s)) / 100;
  l = Math.max(0, Math.min(100, l)) / 100;
  const a = s * Math.min(l, 1 - l);
  const f = n => {
    const k = (n + h / 30) % 12;
    const col = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * col).toString(16).padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}
function relativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const lin = c => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
function contrastForeground(hex) {
  // WCAG AA threshold: luminance 0.17913 (maximizes contrast ratio against black or white)
  return relativeLuminance(hex) > 0.17913 ? "#0f172a" : "#ffffff";
}
function isValidHex6(v) {
  return /^#[0-9a-fA-F]{6}$/.test(String(v || "").trim());
}
function shiftHexLightness(hex, deltaL) {
  const { r, g, b } = hexToRgb(hex);
  const { h, s, l } = rgbToHsl(r, g, b);
  return hslToHex(h, s, Math.max(6, Math.min(96, l + deltaL)));
}

function getCustomPaletteDefaults(mode, theme) {
  const isPro = mode === "professional";
  if (theme === "light") {
    return {
      customPrimary: isPro ? "#1d4ed8" : "#5b45e8",
      customAccent: isPro ? "#0369a1" : "#0284c7",
      customBg: isPro ? "#edf2f8" : "#f1f5f9",
      customCard: "#ffffff",
      customSidebar: "#ffffff"
    };
  }
  return {
    customPrimary: isPro ? "#2563eb" : "#7c5cff",
    customAccent: isPro ? "#38bdf8" : "#22d3ee",
    customBg: isPro ? "#050c19" : "#0b0f1a",
    customCard: isPro ? "#0a1628" : "#12192b",
    customSidebar: isPro ? "#050c19" : "#0b0f1a"
  };
}

function buildCustomPaletteTokens(cfgOrHex, theme, modeOpt) {
  const cfg = (cfgOrHex && typeof cfgOrHex === "object") ? cfgOrHex : { customPrimary: cfgOrHex };
  const defaults = getCustomPaletteDefaults(modeOpt || appMode, theme);
  const primary = isValidHex6(cfg.customPrimary) ? cfg.customPrimary.trim().toLowerCase() : defaults.customPrimary;
  const pr = hexToRgb(primary);
  const phsl = rgbToHsl(pr.r, pr.g, pr.b);
  const secH = (phsl.h + 24) % 360;
  const sat = Math.max(18, Math.min(88, phsl.s));

  const secondary = isValidHex6(cfg.customAccent)
    ? cfg.customAccent.trim().toLowerCase()
    : hslToHex(secH, Math.min(sat, 82), theme === "light" ? Math.max(30, Math.min(48, phsl.l)) : Math.max(48, Math.min(68, phsl.l + 8)));
  const sr = hexToRgb(secondary);

  const primaryFg = contrastForeground(primary);
  const accentFg = contrastForeground(secondary);
  const primaryHover = shiftHexLightness(primary, theme === "light" ? -7 : 7);

  const hasCustomBg = isValidHex6(cfg.customBg);
  const hasCustomCard = isValidHex6(cfg.customCard);
  const hasCustomSidebar = isValidHex6(cfg.customSidebar);

  const bg = hasCustomBg
    ? cfg.customBg.trim().toLowerCase()
    : (theme === "light"
      ? hslToHex(phsl.h, Math.min(24, Math.round(sat * 0.3)), 95)
      : hslToHex(phsl.h, Math.min(32, Math.round(sat * 0.38)), 7));
  const bgIsLight = relativeLuminance(bg) > 0.32;

  const cardHex = hasCustomCard
    ? cfg.customCard.trim().toLowerCase()
    : (bgIsLight ? "#ffffff" : shiftHexLightness(bg, 6));
  const cardRgb = hexToRgb(cardHex);
  const bg3 = bgIsLight ? shiftHexLightness(bg, -6) : shiftHexLightness(cardHex, 6);

  const sidebarHex = hasCustomSidebar ? cfg.customSidebar.trim().toLowerCase() : (bgIsLight ? cardHex : bg);
  const sbRgb = hexToRgb(sidebarHex);

  const text = bgIsLight ? "#0f172a" : "#eef2f9";
  const textStrong = bgIsLight ? "#020617" : "#ffffff";
  const muted = bgIsLight ? "#475569" : "#9cb0c9";

  const surfaceVal = hasCustomCard
    ? `rgba(${cardRgb.r}, ${cardRgb.g}, ${cardRgb.b}, ${bgIsLight ? 0.96 : 0.92})`
    : (bgIsLight ? "rgba(255, 255, 255, 0.94)" : `rgba(${pr.r}, ${pr.g}, ${pr.b}, 0.075)`);
  const surfaceHoverVal = hasCustomCard
    ? shiftHexLightness(cardHex, bgIsLight ? -3 : 5)
    : (bgIsLight ? "#f8fafc" : `rgba(${pr.r}, ${pr.g}, ${pr.b}, 0.14)`);
  const topbarVal = `rgba(${sbRgb.r}, ${sbRgb.g}, ${sbRgb.b}, ${hasCustomSidebar ? 0.96 : 0.92})`;

  return {
    "--bg": bg,
    "--bg2": cardHex,
    "--bg3": bg3,
    "--card": cardHex,
    "--surface": surfaceVal,
    "--surface-hover": surfaceHoverVal,
    "--topbar-bg": topbarVal,
    "--sidebar-bg": sidebarHex,
    "--border": bgIsLight ? `rgba(${pr.r}, ${pr.g}, ${pr.b}, 0.18)` : `rgba(${sr.r}, ${sr.g}, ${sr.b}, 0.18)`,
    "--border-strong": bgIsLight ? `rgba(${pr.r}, ${pr.g}, ${pr.b}, 0.34)` : `rgba(${sr.r}, ${sr.g}, ${sr.b}, 0.36)`,
    "--text": text,
    "--text-strong": textStrong,
    "--muted": muted,
    "--primary": primary,
    "--primary-foreground": primaryFg,
    "--accent": primary,
    "--accent2": secondary,
    "--accent-foreground": accentFg,
    "--edit": `rgba(${pr.r}, ${pr.g}, ${pr.b}, ${bgIsLight ? 0.11 : 0.19})`,
    "--edit-focus": `rgba(${pr.r}, ${pr.g}, ${pr.b}, ${bgIsLight ? 0.19 : 0.28})`,
    "--glow-1": `rgba(${pr.r}, ${pr.g}, ${pr.b}, ${bgIsLight ? 0.12 : 0.24})`,
    "--glow-2": `rgba(${sr.r}, ${sr.g}, ${sr.b}, ${bgIsLight ? 0.09 : 0.16})`,
    "--glow-3": `rgba(${pr.r}, ${pr.g}, ${pr.b}, ${bgIsLight ? 0.05 : 0.07})`,
    "--btn-primary-bg": primary,
    "--btn-primary-hover": primaryHover,
    "--btn-primary-text": primaryFg,
    "--btn-primary-shadow": `0 4px 14px rgba(${pr.r}, ${pr.g}, ${pr.b}, ${bgIsLight ? 0.28 : 0.36})`,
    "--tab-active-bg": bgIsLight
      ? primary
      : `linear-gradient(135deg, rgba(${pr.r}, ${pr.g}, ${pr.b}, 0.85), rgba(${sr.r}, ${sr.g}, ${sr.b}, 0.55))`,
    "--tab-active-color": primaryFg,
    "--tab-active-shadow": `0 2px 10px rgba(${pr.r}, ${pr.g}, ${pr.b}, 0.26)`,
    "--gantt-label-bg": `rgba(${cardRgb.r}, ${cardRgb.g}, ${cardRgb.b}, 0.97)`,
    "--gantt-label-border": `rgba(${pr.r}, ${pr.g}, ${pr.b}, 0.26)`
  };
}

function loadAppearanceFromLocal() {
  try {
    const raw = JSON.parse(localStorage.getItem(APPEARANCE_STORAGE_KEY) || "null");
    if (raw && typeof raw === "object") {
      ["personal", "professional"].forEach(m => {
        if (raw[m] && typeof raw[m] === "object") {
          appearancePrefs[m] = {
            paletteId: String(raw[m].paletteId || "default"),
            customPrimary: isValidHex6(raw[m].customPrimary)
              ? String(raw[m].customPrimary).toLowerCase()
              : (m === "professional" ? "#2563eb" : "#7c5cff"),
            customAccent: isValidHex6(raw[m].customAccent) ? String(raw[m].customAccent).toLowerCase() : "",
            customBg: isValidHex6(raw[m].customBg) ? String(raw[m].customBg).toLowerCase() : "",
            customCard: isValidHex6(raw[m].customCard) ? String(raw[m].customCard).toLowerCase() : "",
            customSidebar: isValidHex6(raw[m].customSidebar) ? String(raw[m].customSidebar).toLowerCase() : "",
            borderRadius: ["sharp", "soft", "rounded"].includes(raw[m].borderRadius) ? raw[m].borderRadius : "rounded",
            logoDataUrl: typeof raw[m].logoDataUrl === "string" ? raw[m].logoDataUrl : "",
            appName: typeof raw[m].appName === "string" ? raw[m].appName.trim().slice(0, 48) : "",
            density: raw[m].density === "compact" ? "compact" : "comfortable",
            ganttDensity: ALLOWED_GANTT_DENSITIES.includes(raw[m].ganttDensity) ? raw[m].ganttDensity : "comfortable",
            uiStyle: ALLOWED_UI_STYLES.includes(raw[m].uiStyle) ? raw[m].uiStyle : "nova",
            menuOrder: Array.isArray(raw[m].menuOrder) ? raw[m].menuOrder : []
          };
        }
      });
      if (raw.layout && typeof raw.layout === "object") {
        const pos = ["left", "right", "top"].includes(raw.layout.navPos) ? raw.layout.navPos : "left";
        appearancePrefs.layout = {
          navPos: pos,
          sidebarCollapsed: Boolean(raw.layout.sidebarCollapsed),
          autoCollapseHeavy: Boolean(raw.layout.autoCollapseHeavy),
          showTopBar: Boolean(raw.layout.showTopBar)
        };
      }
      if (raw.startup && typeof raw.startup === "object") {
        mergeStartupPrefs(raw.startup);
      }
      if (raw.boardCondensed && typeof raw.boardCondensed === "object") {
        appearancePrefs.boardCondensed = normalizeBoardCondensedPrefs(raw.boardCondensed);
      }
      if (raw.filterSync && typeof raw.filterSync === "object") {
        appearancePrefs.filterSync = {
          professional: raw.filterSync.professional !== false,
          personal: raw.filterSync.personal !== false
        };
      }
      // v138: visual "Nova" vira o padrão uma única vez; o visual anterior fica
      // guardado em preNova para voltar com 1 clique em Aparência.
      appearancePrefs.preNova = sanitizePreNova(raw.preNova);
      appearancePrefs.novaV1 = raw.novaV1 === true;
      if (!appearancePrefs.novaV1) migrateAppearanceToNova();
    }
  } catch {}
}

function sanitizePreNova(v) {
  if (!v || typeof v !== "object") return null;
  const out = {};
  ["personal", "professional"].forEach(m => {
    const src = v[m] && typeof v[m] === "object" ? v[m] : {};
    out[m] = {
      uiStyle: ALLOWED_UI_STYLES.includes(src.uiStyle) ? src.uiStyle : "default",
      paletteId: typeof src.paletteId === "string" && src.paletteId ? src.paletteId.slice(0, 40) : "default"
    };
  });
  return out;
}

function migrateAppearanceToNova() {
  if (appearancePrefs.novaV1) return false;
  appearancePrefs.preNova = {
    personal: { uiStyle: appearancePrefs.personal.uiStyle || "default", paletteId: appearancePrefs.personal.paletteId || "default" },
    professional: { uiStyle: appearancePrefs.professional.uiStyle || "default", paletteId: appearancePrefs.professional.paletteId || "default" }
  };
  ["personal", "professional"].forEach(m => {
    appearancePrefs[m].uiStyle = "nova";
    if (appearancePrefs[m].paletteId !== "custom") appearancePrefs[m].paletteId = "default";
  });
  appearancePrefs.novaV1 = true;
  return true;
}

// Volta o estilo e a paleta que cada modo usava antes do visual Nova.
function restorePreNovaAppearance() {
  const pre = appearancePrefs.preNova;
  if (!pre) return false;
  ["personal", "professional"].forEach(m => {
    if (!pre[m]) return;
    appearancePrefs[m].uiStyle = ALLOWED_UI_STYLES.includes(pre[m].uiStyle) && pre[m].uiStyle !== "nova" ? pre[m].uiStyle : "default";
    appearancePrefs[m].paletteId = pre[m].paletteId || "default";
  });
  return true;
}

function mergeStartupPrefs(src) {
  if (!src || typeof src !== "object") return;
  const st = appearancePrefs.startup;
  if (["last", "professional", "personal"].includes(src.defaultMode)) st.defaultMode = src.defaultMode;
  if (typeof src.proView === "string") st.proView = src.proView.trim();
  if (typeof src.personalView === "string") st.personalView = src.personalView.trim();
  if (["gantt", "timeline", "annual"].includes(src.proTimelineMode)) st.proTimelineMode = src.proTimelineMode;
  if (["none", "column", "type"].includes(src.proTimelineGroup)) st.proTimelineGroup = src.proTimelineGroup;
  if (src.proTimelineUnified !== undefined) st.proTimelineUnified = Boolean(src.proTimelineUnified);
  if (["gantt", "timeline", "annual"].includes(src.personalTimelineMode)) st.personalTimelineMode = src.personalTimelineMode;
  if (src.personalTimelineUnified !== undefined) st.personalTimelineUnified = Boolean(src.personalTimelineUnified);
  if (src.defaultFilters && typeof src.defaultFilters === "object") {
    ["professional", "personal"].forEach(m => {
      if (src.defaultFilters[m] && typeof src.defaultFilters[m] === "object") {
        const f = src.defaultFilters[m];
        st.defaultFilters[m] = {
          type: String(f.type || "").trim(),
          prio: String(f.prio || "").trim(),
          assignee: String(f.assignee || "").trim(),
          done: String(f.done || "").trim(),
          dateFrom: String(f.dateFrom || "").trim(),
          dateTo: String(f.dateTo || "").trim(),
          search: String(f.search || "").trim(),
          tag: String(f.tag || "").trim()
        };
      }
    });
  }
}

function hydrateAppearanceFromUser(user) {
  const srv = user?.appearance;
  if (!srv || typeof srv !== "object") return;
  const srvNova = srv.novaV1 === true;
  if (!srvNova && !appearancePrefs.preNova) {
    appearancePrefs.preNova = sanitizePreNova({ personal: srv.personal, professional: srv.professional });
  } else if (srv.preNova && !appearancePrefs.preNova) {
    appearancePrefs.preNova = sanitizePreNova(srv.preNova);
  }
  ["personal", "professional"].forEach(m => {
    const s = srv[m];
    if (!s || typeof s !== "object") return;
    if (!srvNova) {
      // Conta ainda no visual antigo: mantém o Nova (migração única) e só
      // aproveita o restante das preferências.
    } else if (s.paletteId && s.paletteId !== "default") appearancePrefs[m].paletteId = s.paletteId;
    else if (s.paletteId === "default" && !appearancePrefs[m].paletteId) appearancePrefs[m].paletteId = "default";
    if (isValidHex6(s.customPrimary)) appearancePrefs[m].customPrimary = s.customPrimary.toLowerCase();
    if (s.customAccent !== undefined) appearancePrefs[m].customAccent = isValidHex6(s.customAccent) ? s.customAccent.toLowerCase() : "";
    if (s.customBg !== undefined) appearancePrefs[m].customBg = isValidHex6(s.customBg) ? s.customBg.toLowerCase() : "";
    if (s.customCard !== undefined) appearancePrefs[m].customCard = isValidHex6(s.customCard) ? s.customCard.toLowerCase() : "";
    if (s.customSidebar !== undefined) appearancePrefs[m].customSidebar = isValidHex6(s.customSidebar) ? s.customSidebar.toLowerCase() : "";
    if (["sharp", "soft", "rounded"].includes(s.borderRadius)) appearancePrefs[m].borderRadius = s.borderRadius;
    if (s.logoDataUrl) appearancePrefs[m].logoDataUrl = s.logoDataUrl;
    if (typeof s.appName === "string" && s.appName.trim()) appearancePrefs[m].appName = s.appName.trim().slice(0, 48);
    if (s.density === "compact" || s.density === "comfortable") appearancePrefs[m].density = s.density;
    if (ALLOWED_GANTT_DENSITIES.includes(s.ganttDensity)) appearancePrefs[m].ganttDensity = s.ganttDensity;
    if (srvNova && ALLOWED_UI_STYLES.includes(s.uiStyle)) appearancePrefs[m].uiStyle = s.uiStyle;
    if (Array.isArray(s.menuOrder) && s.menuOrder.length) appearancePrefs[m].menuOrder = [...s.menuOrder];
  });
  if (!srvNova) {
    ["personal", "professional"].forEach(m => {
      appearancePrefs[m].uiStyle = "nova";
      if (appearancePrefs[m].paletteId !== "custom") appearancePrefs[m].paletteId = "default";
    });
    appearancePrefs.novaV1 = true;
    // Grava a migração no servidor uma única vez (vale para os outros aparelhos).
    if (window.FeriasApi?.isServer?.() && window.FeriasApi?.getUser?.()) {
      setTimeout(() => window.FeriasApi.savePreferences(appearancePrefs).catch(() => {}), 1500);
    }
  }
  if (srv.layout && typeof srv.layout === "object") {
    if (["left", "right", "top"].includes(srv.layout.navPos)) appearancePrefs.layout.navPos = srv.layout.navPos;
    if (srv.layout.sidebarCollapsed !== undefined) appearancePrefs.layout.sidebarCollapsed = Boolean(srv.layout.sidebarCollapsed);
    if (srv.layout.autoCollapseHeavy !== undefined) appearancePrefs.layout.autoCollapseHeavy = Boolean(srv.layout.autoCollapseHeavy);
    if (srv.layout.showTopBar !== undefined) appearancePrefs.layout.showTopBar = Boolean(srv.layout.showTopBar);
  }
  if (srv.boardCondensed && typeof srv.boardCondensed === "object") {
    appearancePrefs.boardCondensed = normalizeBoardCondensedPrefs(srv.boardCondensed);
  }
  if (srv.startup && typeof srv.startup === "object") {
    mergeStartupPrefs(srv.startup);
  }
  if (srv.filterSync && typeof srv.filterSync === "object") {
    appearancePrefs.filterSync = {
      professional: srv.filterSync.professional !== false,
      personal: srv.filterSync.personal !== false
    };
  }
  try { localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(appearancePrefs)); } catch {}
  applyCurrentAppearance();
}

function persistAppearance(msg) {
  try { localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(appearancePrefs)); } catch {}
  applyCurrentAppearance();
  if (window.FeriasApi?.isServer?.() && window.FeriasApi?.getUser?.()) {
    window.FeriasApi.savePreferences(appearancePrefs).catch(() => {});
  }
  if (msg) toast(msg);
}

function getEffectiveAppName(modeOpt) {
  const m = (modeOpt || appMode) === "professional" ? "professional" : "personal";
  const custom = String(appearancePrefs[m]?.appName || "").trim();
  return custom || DEFAULT_APP_NAME;
}

function updateDynamicFavicon(logoSrc) {
  const link = $("#appFaviconLink") || document.querySelector('link[rel="icon"]');
  if (!link) return;
  const src = String(logoSrc || DEFAULT_APP_LOGO);
  link.href = src;
  if (src.startsWith("data:image/png")) link.type = "image/png";
  else if (src.startsWith("data:image/jpeg")) link.type = "image/jpeg";
  else if (src.startsWith("data:image/webp")) link.type = "image/webp";
  else link.type = "image/svg+xml";
}

function getActiveTabTitle(viewId) {
  const map = {
    "gantt": "Cronograma",
    "personal-map": "Mapa",
    "dashboard": "Dashboard",
    "finance": "Financeiro",
    "splitwise": "Dividir Despesas",
    "personal-board": "Quadros",
    "table": "Tabela",
    "checklist": "Checklist",
    "params": "Configurações",
    "pro-board": "Quadro",
    "pro-gantt": "Timeline",
    "pro-map": "Mapa",
    "pro-travels": "Viagens",
    "pro-control": "Controle",
    "pro-docs": "Documentos",
    "pro-dashboard": "Dashboard",
    "pro-finance": "Financeiro",
    "pro-table": "Tabela",
    "pro-checklist": "Checklist",
    "pro-bizagi": "Bizagi Pro",
    "pro-mindmap": "Mapa Mental",
    "pro-agenda": "Minha Agenda",
    "agenda": "Minha Agenda",
    "pro-qt-f39": "Planejamento QT F-39",
    "pro-params": "Configurações",
    "admin": "Admin"
  };
  return map[viewId] || "Planejamento";
}

/** Quadro condensado (Profissional): liga/desliga, zoom (50–100%, padrão 75%) e campos extras do cartão. */
function normalizeBoardCondensedPrefs(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const fieldsSrc = src.fields && typeof src.fields === "object" ? src.fields : {};
  const zoomNum = Number(src.zoom);
  const zoom = Number.isFinite(zoomNum) && zoomNum > 0 ? Math.min(100, Math.max(50, Math.round(zoomNum / 5) * 5)) : 75;
  return {
    on: Boolean(src.on),
    zoom,
    fields: {
      responsible: Boolean(fieldsSrc.responsible),
      priority: Boolean(fieldsSrc.priority),
      checklist: Boolean(fieldsSrc.checklist)
    }
  };
}

/** A barra lateral recolhe enquanto o Quadro condensado estiver ligado no Quadro (até o usuário expandir manualmente). */
function isBoardCondensedSidebarActive() {
  return Boolean(appearancePrefs.boardCondensed?.on) && currentActiveViewId === "pro-board" && !boardCondensedSidebarExpanded;
}

function applyLayoutPrefs() {
  const root = document.documentElement;
  const lay = appearancePrefs.layout || { navPos: "left", sidebarCollapsed: false, autoCollapseHeavy: false };
  const navPos = ["left", "right", "top"].includes(lay.navPos) ? lay.navPos : "left";
  root.setAttribute("data-nav-pos", navPos);
  // v118: barra superior (trilha + busca) — oculta por padrão no desktop
  root.setAttribute("data-topbar", lay.showTopBar ? "show" : "hide");

  const isHeavy = HEAVY_CANVAS_VIEWS.has(currentActiveViewId);
  const computedCollapsed = navPos !== "top" && (
    lay.sidebarCollapsed || isBoardCondensedSidebarActive() || (lay.autoCollapseHeavy && isHeavy && !sidebarManualExpandOnHeavy)
  );
  const effectiveCollapsed = sidebarLayoutFrozen && navPos !== "top"
    ? root.getAttribute("data-sidebar-collapsed") === "true"
    : computedCollapsed;
  root.setAttribute("data-sidebar-collapsed", effectiveCollapsed ? "true" : "false");

  const colBtn = $("#btnSidebarCollapse");
  if (colBtn) {
    colBtn.setAttribute("aria-expanded", effectiveCollapsed ? "false" : "true");
    colBtn.title = effectiveCollapsed ? "Expandir barra lateral" : "Recolher barra lateral";
  }
  const autoBtn = $("#btnSidebarAutoCollapse");
  const autoPill = $("#sbAutoCollapseState");
  if (autoBtn) autoBtn.setAttribute("aria-pressed", lay.autoCollapseHeavy ? "true" : "false");
  if (autoPill) autoPill.textContent = lay.autoCollapseHeavy ? "ON" : "OFF";

  const posLbl = $("#sbPosCycleLabel");
  const _i18n = window.MyPlanI18n;
  const posText = navPos === "left"
    ? (_i18n?.t("nav.posLeft", null, "Lateral Esq.") || "Lateral Esq.")
    : (navPos === "right"
      ? (_i18n?.t("nav.posRight", null, "Lateral Dir.") || "Lateral Dir.")
      : (_i18n?.t("nav.posTop", null, "Topo") || "Topo"));
  if (posLbl) posLbl.textContent = posText;
}

function setNavPosition(pos, silent = false) {
  const next = ["left", "right", "top"].includes(pos) ? pos : "left";
  appearancePrefs.layout.navPos = next;
  sidebarManualExpandOnHeavy = false;
  const names = { left: "Lateral Esquerda", right: "Lateral Direita", top: "Barra Superior" };
  persistAppearance(silent ? null : `Menu alterado para ${names[next]}`);
  if ($("#view-params")?.classList.contains("active")) renderAppearancePanel($("#personalAppearanceHost"), "personal");
  if ($("#view-pro-params")?.classList.contains("active")) renderAppearancePanel($("#proAppearanceHost"), "professional");
}

function cycleNavPosition() {
  const cur = appearancePrefs.layout?.navPos || "left";
  const next = cur === "left" ? "right" : (cur === "right" ? "top" : "left");
  setNavPosition(next);
}

/** API usada pelo Quadro (pro.js) para ler e alterar o modo condensado. */
window.MyPlanBoardCondensed = {
  get() {
    const c = normalizeBoardCondensedPrefs(appearancePrefs.boardCondensed);
    return { on: c.on, zoom: c.zoom, fields: { ...c.fields } };
  },
  set(patch) {
    const cur = normalizeBoardCondensedPrefs(appearancePrefs.boardCondensed);
    const p = patch && typeof patch === "object" ? patch : {};
    const next = normalizeBoardCondensedPrefs({ ...cur, ...p, fields: { ...cur.fields, ...(p.fields || {}) } });
    if (next.on !== cur.on) boardCondensedSidebarExpanded = false;
    appearancePrefs.boardCondensed = next;
    persistAppearance();
    applyLayoutPrefs();
    window.dispatchEvent(new CustomEvent("myplan:board-condensed-change"));
  }
};

function toggleSidebarCollapsed() {
  // Dentro do Quadro condensado, o botão da lateral expande/recolhe só nesta visualização.
  if (isBoardCondensedSidebarActive()) {
    boardCondensedSidebarExpanded = true;
    applyLayoutPrefs();
    return;
  }
  const lay = appearancePrefs.layout;
  const isHeavy = HEAVY_CANVAS_VIEWS.has(currentActiveViewId);
  const currentlyCollapsed = document.documentElement.getAttribute("data-sidebar-collapsed") === "true";
  if (lay.autoCollapseHeavy && isHeavy && !lay.sidebarCollapsed) {
    sidebarManualExpandOnHeavy = currentlyCollapsed;
    applyLayoutPrefs();
    return;
  }
  lay.sidebarCollapsed = !currentlyCollapsed;
  sidebarManualExpandOnHeavy = !lay.sidebarCollapsed;
  persistAppearance();
}

/** Aplica um Estilo Visual pré-pronto no modo atual (painel, Ctrl+K e sidebar desktop). */
function applyUiStylePreset(styleId, modeOpt) {
  if (!ALLOWED_UI_STYLES.includes(styleId)) return false;
  const m = (modeOpt || appMode) === "professional" ? "professional" : "personal";
  const preset = UI_STYLE_PRESETS.find(s => s.id === styleId);
  appearancePrefs[m].uiStyle = styleId;
  if (preset?.tokens) appearancePrefs[m].paletteId = "default";
  applyCurrentAppearance();
  const sName = preset && window.MyPlanI18n?.t ? window.MyPlanI18n.t(preset.nameKey, null, preset.fallbackName) : (preset?.fallbackName || styleId);
  const msg = window.MyPlanI18n?.t
    ? window.MyPlanI18n.t("appearance.styles.toastApplied", { name: sName }, `Estilo visual "${sName}" aplicado!`)
    : `Estilo visual "${sName}" aplicado!`;
  persistAppearance(msg);
  if (m === "professional" && $("#proAppearanceHost")) renderAppearancePanel($("#proAppearanceHost"), "professional");
  if (m === "personal" && $("#personalAppearanceHost")) renderAppearancePanel($("#personalAppearanceHost"), "personal");
  return true;
}

function toggleAutoCollapseHeavy() {
  appearancePrefs.layout.autoCollapseHeavy = !appearancePrefs.layout.autoCollapseHeavy;
  sidebarManualExpandOnHeavy = false;
  persistAppearance(
    appearancePrefs.layout.autoCollapseHeavy
      ? "Auto-recolher ativado para Gantt, Calendário Anual e Mapa!"
      : "Auto-recolher desativado."
  );
  if ($("#view-params")?.classList.contains("active")) renderAppearancePanel($("#personalAppearanceHost"), "personal");
  if ($("#view-pro-params")?.classList.contains("active")) renderAppearancePanel($("#proAppearanceHost"), "professional");
}

/** v118: liga/desliga a barra superior (trilha + busca) no desktop e salva nas preferências. */
function setTopBarVisible(on) {
  appearancePrefs.layout.showTopBar = Boolean(on);
  persistAppearance(on
    ? (window.MyPlanI18n?.t("appearance.toastTopBarOn", null, "Barra superior exibida.") || "Barra superior exibida.")
    : (window.MyPlanI18n?.t("appearance.toastTopBarOff", null, "Barra superior oculta.") || "Barra superior oculta."));
  document.querySelectorAll("[data-app-showtopbar]").forEach(cb => { cb.checked = Boolean(on); });
}

function updateContextBar() {
  const isPro = appMode === "professional";
  const i18n = window.MyPlanI18n;
  const appName = getEffectiveAppName(appMode);
  const tabTitle = i18n?.t(`nav.tabNames.${currentActiveViewId}`, null, getActiveTabTitle(currentActiveViewId)) || getActiveTabTitle(currentActiveViewId);
  const modeTxt = isPro
    ? (i18n?.t("nav.modePro", null, "Profissional") || "Profissional")
    : (i18n?.t("nav.modePersonal", null, "Pessoal") || "Pessoal");

  const modePill = $("#ctxModePill");
  if (modePill) modePill.textContent = modeTxt;

  const projEl = $("#ctxProjectName");
  if (projEl) {
    const selTrips = typeof getSelectedTrips === "function" ? getSelectedTrips() : [];
    const projName = selTrips.length > 1
      ? `${selTrips.length} ${i18n?.t("cmdk.groupProjects", null, "projetos").replace(/^[^\s]+\s*/, "") || "planejamentos"}`
      : (activeTrip?.name || state?.title || (isPro ? "Ziza Pro" : "Ziza"));
    projEl.textContent = projName;
  }

  const tabEl = $("#ctxTabName");
  if (tabEl) tabEl.textContent = tabTitle;

  document.title = `${appName} — ${tabTitle}`;
}

function renderRegionSettingsPanel(hostEl, mode) {
  if (!hostEl || !window.MyPlanI18n) return;
  const i18n = window.MyPlanI18n;
  const curLang = i18n.getLang();
  const curCurrency = String(state?.params?.currency || "").toUpperCase();
  const defaultCur = i18n.getDefaultCurrency(curLang);
  const defaultSym = i18n.getCurrencySymbol(defaultCur);
  const fdPref = i18n.getFirstDayPref();
  const autoDayName = i18n.getLocaleInfo(curLang).defaultFirstDay === 1
    ? i18n.t("settings.monday", null, "Monday")
    : i18n.t("settings.sunday", null, "Sunday");
  const isPtBr = curLang === "pt-BR";
  const milEnabled = i18n.getMilitaryPref();

  const langOptions = i18n.SUPPORTED_LOCALES.map(l =>
    `<option value="${esc(l.code)}"${l.code === curLang ? " selected" : ""}>${esc(l.nativeName)} (${esc(l.code)})</option>`
  ).join("");

  const curOptions = [
    `<option value=""${!curCurrency ? " selected" : ""}>${esc(i18n.t("settings.projectCurrencyAuto", { code: defaultCur, sym: defaultSym }))}</option>`,
    ...i18n.SUPPORTED_CURRENCIES.map(c =>
      `<option value="${esc(c.code)}"${c.code === curCurrency ? " selected" : ""}>${esc(c.label)}</option>`
    )
  ].join("");

  hostEl.innerHTML = `
    <div class="region-settings-grid">
      <label class="region-field">
        <span class="region-field-lbl">${esc(i18n.t("settings.interfaceLang"))}</span>
        <select data-region-lang aria-label="${esc(i18n.t("settings.interfaceLang"))}">${langOptions}</select>
        <span class="muted small">${esc(i18n.t("settings.interfaceLangHelp"))}</span>
      </label>

      <label class="region-field">
        <span class="region-field-lbl">${esc(i18n.t("settings.projectCurrency"))}</span>
        <select data-region-currency aria-label="${esc(i18n.t("settings.projectCurrency"))}">${curOptions}</select>
        <span class="muted small">${esc(i18n.t("settings.projectCurrencyHelp"))}</span>
      </label>

      <label class="region-field">
        <span class="region-field-lbl">${esc(i18n.t("settings.firstDayOfWeek"))}</span>
        <select data-region-firstday aria-label="${esc(i18n.t("settings.firstDayOfWeek"))}">
          <option value="auto"${fdPref === "auto" ? " selected" : ""}>${esc(i18n.t("settings.firstDayAuto", { day: autoDayName }))}</option>
          <option value="0"${fdPref === "0" ? " selected" : ""}>${esc(i18n.t("settings.sunday"))}</option>
          <option value="1"${fdPref === "1" ? " selected" : ""}>${esc(i18n.t("settings.monday"))}</option>
        </select>
      </label>

      ${isPtBr ? `
        <div class="region-field region-military-box">
          <label class="region-toggle-row">
            <input type="checkbox" data-region-military ${milEnabled ? "checked" : ""}>
            <span>
              <strong>${esc(i18n.t("settings.militaryToggleLabel"))}</strong>
              <small class="muted" style="display:block;margin-top:2px">${esc(i18n.t("settings.militaryToggleHelp"))}</small>
            </span>
          </label>
        </div>
      ` : ""}
    </div>
  `;

  const langSel = hostEl.querySelector("[data-region-lang]");
  if (langSel) {
    langSel.onchange = async () => {
      const next = langSel.value;
      await i18n.setLang(next, { persist: true });
      const info = i18n.getLocaleInfo(next);
      toast(`${i18n.t("common.languageChanged", { name: info.nativeName })}`);
    };
  }

  const curSel = hostEl.querySelector("[data-region-currency]");
  if (curSel) {
    curSel.onchange = () => {
      if (!state.params) state.params = {};
      state.params.currency = curSel.value || "";
      save();
      const activeCode = i18n.getActiveCurrency();
      document.documentElement.dataset.pixEnabled = i18n.isPixEnabled() ? "true" : "false";
      if (appMode === "professional") window.MyPlanPro?.renderProAll?.();
      else render();
      toast(`${i18n.t("settings.currencyUpdated", { code: activeCode })}`);
    };
  }

  const fdSel = hostEl.querySelector("[data-region-firstday]");
  if (fdSel) {
    fdSel.onchange = () => {
      i18n.setFirstDayPref(fdSel.value, { persist: true });
    };
  }

  const milChk = hostEl.querySelector("[data-region-military]");
  if (milChk) {
    milChk.onchange = () => {
      i18n.setMilitaryPref(milChk.checked, { persist: true });
      if (appMode === "professional") window.MyPlanPro?.renderProAll?.();
    };
  }
}

function getEffectiveLogoForMode(mode) {
  const m = mode === "professional" ? "professional" : "personal";
  const projLogo = (m === appMode && typeof state?.params?.customLogo === "string" && /^(data:image\/|\/api\/attachments\/[a-zA-Z0-9_]+$)/.test(state.params.customLogo))
    ? state.params.customLogo
    : "";
  if (projLogo) return { src: projLogo, scope: "project" };
  const modeLogo = (typeof appearancePrefs[m]?.logoDataUrl === "string" && appearancePrefs[m].logoDataUrl.startsWith("data:image/"))
    ? appearancePrefs[m].logoDataUrl
    : "";
  if (modeLogo) return { src: modeLogo, scope: "mode" };
  return { src: DEFAULT_APP_LOGO, scope: "default" };
}

function applyCurrentAppearance() {
  const root = document.documentElement;
  const theme = root.getAttribute("data-theme") === "light" ? "light" : "dark";
  const mode = appMode === "professional" ? "professional" : "personal";
  const cfg = appearancePrefs[mode] || { paletteId: "default", customPrimary: "#2563eb", borderRadius: "rounded", logoDataUrl: "", appName: "", density: "comfortable" };

  const uiStyle = ALLOWED_UI_STYLES.includes(cfg.uiStyle) ? cfg.uiStyle : "nova";
  const activeStylePreset = UI_STYLE_PRESETS.find(s => s.id === uiStyle);

  let tokens = null;
  let effectivePaletteAttr = "";
  if (cfg.paletteId === "custom") {
    tokens = buildCustomPaletteTokens(cfg, theme, mode);
    effectivePaletteAttr = "custom";
  } else if (cfg.paletteId && cfg.paletteId !== "default") {
    const pal = APPEARANCE_PALETTES.find(p => p.id === cfg.paletteId);
    if (pal?.tokens) {
      const baseTokens = pal.tokens[theme];
      const prim = baseTokens["--accent"] || "#2563eb";
      tokens = {
        ...baseTokens,
        "--primary": prim,
        "--primary-foreground": baseTokens["--btn-primary-text"] || contrastForeground(prim),
        "--accent-foreground": contrastForeground(baseTokens["--accent2"] || prim),
        "--card": baseTokens["--bg2"] || baseTokens["--surface"],
        "--sidebar-bg": baseTokens["--sidebar-bg"] || baseTokens["--bg"]
      };
      effectivePaletteAttr = cfg.paletteId;
    }
  } else if (activeStylePreset?.tokens?.[theme]) {
    const baseTokens = activeStylePreset.tokens[theme];
    const prim = baseTokens["--accent"] || "#2563eb";
    tokens = {
      ...baseTokens,
      "--primary": prim,
      "--primary-foreground": baseTokens["--btn-primary-text"] || contrastForeground(prim),
      "--accent-foreground": contrastForeground(baseTokens["--accent2"] || prim),
      "--card": baseTokens["--bg2"] || baseTokens["--surface"],
      "--sidebar-bg": baseTokens["--sidebar-bg"] || baseTokens["--bg"]
    };
    effectivePaletteAttr = `style-${uiStyle}`;
  }

  if (tokens) {
    root.setAttribute("data-palette", effectivePaletteAttr);
    APPEARANCE_PALETTE_VARS.forEach(v => {
      if (tokens[v]) root.style.setProperty(v, tokens[v]);
      else root.style.removeProperty(v);
    });
  } else {
    root.removeAttribute("data-palette");
    APPEARANCE_PALETTE_VARS.forEach(v => root.style.removeProperty(v));
  }

  // Densidade Visual, Estilo de Bordas & UI Themes Engine (data-ui-style)
  root.setAttribute("data-density", cfg.density === "compact" ? "compact" : "comfortable");
  root.setAttribute("data-gantt-density", ALLOWED_GANTT_DENSITIES.includes(cfg.ganttDensity) ? cfg.ganttDensity : "comfortable");
  const rad = ["sharp", "soft", "rounded"].includes(cfg.borderRadius) ? cfg.borderRadius : "rounded";
  root.setAttribute("data-radius", rad);
  root.dataset.uiStyle = uiStyle;

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    const bgHex = tokens?.["--bg"] || (theme === "dark" ? (mode === "professional" ? "#050c19" : "#0b0f1a") : (mode === "professional" ? "#edf2f8" : "#f1f5f9"));
    meta.setAttribute("content", bgHex);
  }

  // White-Label: Nome do App
  const appName = getEffectiveAppName(mode);
  if ($("#appBrandName")) $("#appBrandName").textContent = appName;
  if ($("#authBrandName")) $("#authBrandName").textContent = appName;
  const appleMeta = document.querySelector('meta[name="apple-mobile-web-app-title"]');
  if (appleMeta) appleMeta.setAttribute("content", appName);

  // Logo + Favicon dinâmico automático
  const logoInfo = getEffectiveLogoForMode(mode);
  const logoImg = $("#appBrandLogoImg");
  const authLogoImg = $("#authBrandLogoImg");
  const logoWrap = $("#appBrandLogoWrap");
  if (logoImg) logoImg.src = logoInfo.src;
  if (authLogoImg) authLogoImg.src = logoInfo.src;
  if (logoWrap) logoWrap.classList.toggle("has-custom-logo", logoInfo.scope !== "default");
  updateDynamicFavicon(logoInfo.src);

  applyLayoutPrefs();
  updateContextBar();
  applyProMinimalIcons();
}

function readLogoFileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error("Nenhum arquivo selecionado."));
    const name = String(file.name || "").toLowerCase();
    const mime = String(file.type || "").toLowerCase();
    const isSvg = mime === "image/svg+xml" || name.endsWith(".svg");
    const isRaster = /^image\/(png|jpeg|jpg|webp)$/i.test(mime) || /\.(png|jpe?g|webp)$/i.test(name);
    if (!isSvg && !isRaster) {
      return reject(new Error("Formato inválido. Envie PNG, SVG, JPG ou WebP."));
    }
    if (file.size > 5 * 1024 * 1024) {
      return reject(new Error("Arquivo muito grande (máximo 5 MB)."));
    }

    if (isSvg) {
      const fr = new FileReader();
      fr.onerror = () => reject(new Error("Erro ao ler SVG."));
      fr.onload = () => {
        let svgText = String(fr.result || "");
        svgText = svgText
          .replace(/<script[\s\S]*?<\/script>/gi, "")
          .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
          .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
          .replace(/javascript:/gi, "");
        if (!/<svg[\s>]/i.test(svgText)) return reject(new Error("Arquivo SVG inválido."));
        const b64 = btoa(unescape(encodeURIComponent(svgText)));
        const dataUrl = `data:image/svg+xml;base64,${b64}`;
        if (dataUrl.length > 350000) return reject(new Error("SVG muito complexo. Use um SVG menor que 200 KB."));
        resolve(dataUrl);
      };
      fr.readAsText(file);
      return;
    }

    const fr = new FileReader();
    fr.onerror = () => reject(new Error("Erro ao ler imagem."));
    fr.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Imagem corrompida ou não suportada."));
      img.onload = () => {
        const maxSide = 256;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round((img.width || 1) * scale));
        const h = Math.max(1, Math.round((img.height || 1) * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        let dataUrl = canvas.toDataURL("image/png");
        if (dataUrl.length > 320000) dataUrl = canvas.toDataURL("image/webp", 0.86);
        if (dataUrl.length > 350000) dataUrl = canvas.toDataURL("image/jpeg", 0.82);
        resolve(dataUrl);
      };
      img.src = String(fr.result || "");
    };
    fr.readAsDataURL(file);
  });
}

function compressRasterDataUrl(rawDataUrl) {
  return new Promise(resolve => {
    const src = String(rawDataUrl || "");
    if (!src || src.startsWith("data:image/svg+xml")) return resolve(src);
    const img = new Image();
    img.onerror = () => resolve(src);
    img.onload = () => {
      try {
        const maxSide = 256;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round((img.width || 1) * scale));
        const h = Math.max(1, Math.round((img.height || 1) * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        let out = canvas.toDataURL("image/png");
        if (out.length > 320000) out = canvas.toDataURL("image/webp", 0.86);
        if (out.length > 350000) out = canvas.toDataURL("image/jpeg", 0.82);
        resolve(out);
      } catch {
        resolve(src);
      }
    };
    img.src = src;
  });
}

// A2: logo do projeto vira anexo no servidor (URL), sem base64 dentro do JSON do projeto.
async function uploadProjectLogoAsAttachment(dataUrl) {
  try {
    if (!activeTrip?.id || !window.FeriasApi?.uploadAttachment || navigator.onLine === false) return "";
    const m = String(dataUrl || "").match(/^data:(image\/(?:png|jpe?g|webp|gif));base64,(.+)$/);
    if (!m) return "";
    const bin = atob(m[2]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const ext = m[1].split("/")[1].replace("jpeg", "jpg");
    const file = new File([bytes], `logo-projeto.${ext}`, { type: m[1] });
    const up = await window.FeriasApi.uploadAttachment(activeTrip.id, "project-logo", file);
    return up?.id && !up.offline ? `/api/attachments/${encodeURIComponent(up.id)}` : "";
  } catch {
    return "";
  }
}

async function applyChosenLogoDataUrl(mode, scope, dataUrl) {
  if (window.MyPlanBilling && !(await window.MyPlanBilling.requireFeature("customLogo"))) return;
  const m = mode === "professional" ? "professional" : "personal";
  const chosenScope = scope === "mode" ? "mode" : "project";
  const modeLabel = m === "professional" ? "Modo Profissional" : "Modo Pessoal";
  appearanceLogoScope[m] = chosenScope;
  if (chosenScope === "project") {
    if (!state.params) state.params = {};
    state.params.customLogo = (await uploadProjectLogoAsAttachment(dataUrl)) || dataUrl;
    applyCurrentAppearance();
    save("Logo e favicon aplicados a este calendário/projeto!");
  } else {
    appearancePrefs[m].logoDataUrl = dataUrl;
    if (state?.params?.customLogo) {
      delete state.params.customLogo;
      save(null, true);
    }
    persistAppearance(`Logo e favicon aplicados a todos os calendários do ${modeLabel}!`);
  }
  const host = m === "professional" ? $("#proAppearanceHost") : $("#personalAppearanceHost");
  if (host) renderAppearancePanel(host, m);
}

function renderAppearancePanel(hostEl, mode) {
  if (!hostEl) return;
  const i18n = window.MyPlanI18n;
  const tr = (k, fb, vars) => (i18n ? i18n.t(k, vars || null, fb) : fb);
  const m = mode === "professional" ? "professional" : "personal";
  const cfg = appearancePrefs[m] || { paletteId: "default", customPrimary: "#2563eb", customAccent: "", customBg: "", customCard: "", customSidebar: "", borderRadius: "rounded", logoDataUrl: "", appName: "", density: "comfortable" };
  const lay = appearancePrefs.layout || { navPos: "left", sidebarCollapsed: false, autoCollapseHeavy: false };
  const theme = isDarkTheme() ? "dark" : "light";
  const density = cfg.density === "compact" ? "compact" : "comfortable";
  const bc = normalizeBoardCondensedPrefs(appearancePrefs.boardCondensed);
  const borderRadius = ["sharp", "soft", "rounded"].includes(cfg.borderRadius) ? cfg.borderRadius : "rounded";
  const currentAppName = getEffectiveAppName(m);
  const isCustomName = Boolean(String(cfg.appName || "").trim());
  const logoInfo = getEffectiveLogoForMode(m);
  const scopeVal = appearanceLogoScope[m] || (logoInfo.scope === "mode" ? "mode" : "project");
  const modeLabel = m === "professional" ? tr("nav.modePro", "Profissional") : tr("nav.modePersonal", "Pessoal");
  const projectLabel = m === "professional" ? tr("appearance.thisProject", "este projeto") : tr("appearance.thisCalendar", "este calendário/viagem");
  const scopeBadgeTxt = logoInfo.scope === "project"
    ? tr("appearance.logoScopeProjectBadge", `Logo exclusiva de ${projectLabel}`, { target: projectLabel })
    : (logoInfo.scope === "mode" ? tr("appearance.logoScopeModeBadge", `Logo global (${modeLabel})`, { mode: modeLabel }) : tr("appearance.logoScopeDefaultBadge", `Logo padrão (${currentAppName})`, { name: currentAppName }));

  const paletteCardsHtml = APPEARANCE_PALETTES.map(p => {
    const sw = p.swatches[m] ? p.swatches[m][theme] : p.swatches[theme];
    const active = cfg.paletteId === p.id;
    const pName = tr(`appearance.palettes.${p.id}`, p.name);
    return `<button type="button" class="palette-card${active ? " is-active" : ""}" data-app-pal="${esc(p.id)}" aria-pressed="${active ? "true" : "false"}">
      ${active ? '<span class="palette-card-check" aria-hidden="true"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></span>' : ""}
      <span class="palette-swatches" aria-hidden="true">
        <span class="palette-dot" style="background:${esc(sw[0])}"></span>
        <span class="palette-dot" style="background:${esc(sw[1])}"></span>
        <span class="palette-dot" style="background:${esc(sw[2])}"></span>
      </span>
      <span class="palette-card-name">${esc(pName)}</span>
    </button>`;
  }).join("");

  const customActive = cfg.paletteId === "custom";
  const customDefaults = getCustomPaletteDefaults(m, theme);
  const customHex = isValidHex6(cfg.customPrimary) ? cfg.customPrimary : customDefaults.customPrimary;
  const customAccentHex = isValidHex6(cfg.customAccent) ? cfg.customAccent : customDefaults.customAccent;
  const customBgHex = isValidHex6(cfg.customBg) ? cfg.customBg : customDefaults.customBg;
  const customCardHex = isValidHex6(cfg.customCard) ? cfg.customCard : customDefaults.customCard;
  const customSidebarHex = isValidHex6(cfg.customSidebar) ? cfg.customSidebar : customDefaults.customSidebar;
  const hasProjOverride = Boolean(m === appMode && state?.params?.customLogo);
  const hasModeLogo = Boolean(appearancePrefs[m]?.logoDataUrl);

  const colorFields = [
    { key: "customPrimary", label: tr("appearance.colorPrimary", "Cor Primária"), val: customHex, isSet: isValidHex6(cfg.customPrimary) },
    { key: "customAccent", label: tr("appearance.colorAccent", "Cor Secundária / Destaque"), val: customAccentHex, isSet: isValidHex6(cfg.customAccent) },
    { key: "customBg", label: tr("appearance.colorBg", "Fundo da Página"), val: customBgHex, isSet: isValidHex6(cfg.customBg) },
    { key: "customCard", label: tr("appearance.colorCard", "Superfície / Cartões"), val: customCardHex, isSet: isValidHex6(cfg.customCard) },
    { key: "customSidebar", label: tr("appearance.colorSidebar", "Barra Lateral / Cabeçalho"), val: customSidebarHex, isSet: isValidHex6(cfg.customSidebar) }
  ];

  const customColorGridHtml = colorFields.map(f => `
    <div class="custom-color-field">
      <label class="custom-color-lbl">${esc(f.label)}</label>
      <div class="custom-color-inputs">
        <input type="color" data-app-custom-field="${esc(f.key)}" value="${esc(f.val)}" aria-label="${esc(f.label)}">
        <input type="text" class="custom-color-hex" data-app-custom-hex-field="${esc(f.key)}" value="${esc(f.val.toUpperCase())}" maxlength="7" aria-label="${esc(f.label)} HEX">
      </div>
    </div>
  `).join("");

  const currentUiStyle = ALLOWED_UI_STYLES.includes(cfg.uiStyle) ? cfg.uiStyle : "nova";
  const activeStyleObj = UI_STYLE_PRESETS.find(s => s.id === currentUiStyle) || UI_STYLE_PRESETS[0];
  const activeStyleName = tr(activeStyleObj.nameKey, activeStyleObj.fallbackName);
  const activeStyleSwatchesHtml = Array.isArray(activeStyleObj.swatches)
    ? `<span class="ui-style-swatch-row" aria-hidden="true">${activeStyleObj.swatches.map(c => `<span class="ui-style-swatch-dot" style="background:${esc(c)}"></span>`).join("")}</span>`
    : "";
  const isStylesOpen = Boolean(uiStyleAccordionOpen[m]);
  const activeTagTxt = tr("appearance.styles.activeBadge", "Ativo");
  const uiStyleCardsHtml = UI_STYLE_PRESETS.map(st => {
    const isAct = currentUiStyle === st.id;
    const sName = tr(st.nameKey, st.fallbackName);
    const sDesc = tr(st.descKey, st.fallbackDesc);
    const swatchStrip = Array.isArray(st.swatches)
      ? `<span class="ui-style-swatch-row" aria-hidden="true">${st.swatches.map(c => `<span class="ui-style-swatch-dot" style="background:${esc(c)}"></span>`).join("")}</span>`
      : "";
    return `<button type="button" class="ui-style-card${isAct ? " is-active" : ""}" data-ui-style-pick="${esc(st.id)}" aria-pressed="${isAct ? "true" : "false"}">
      <div class="ui-style-mockup is-mock-${esc(st.id)}" aria-hidden="true">
        <div class="usm-sidebar">
          <span class="usm-dot"></span>
          <span class="usm-nav is-on"></span>
          <span class="usm-nav"></span>
          <span class="usm-nav"></span>
        </div>
        <div class="usm-main">
          <div class="usm-top">
            <span class="usm-title"></span>
            <span class="usm-pill"></span>
          </div>
          <div class="usm-kpis">
            <span class="usm-kpi"></span>
            <span class="usm-kpi"></span>
          </div>
          <div class="usm-bars">
            <span style="width:76%"></span>
            <span style="width:52%"></span>
          </div>
        </div>
      </div>
      <div class="ui-style-info">
        <div class="ui-style-head">
          <strong class="ui-style-name">${esc(sName)}</strong>
          <span class="ui-style-head-right">
            ${swatchStrip}
            ${isAct ? `<span class="ui-style-active-badge">${esc(activeTagTxt)}</span>` : ""}
          </span>
        </div>
        <span class="ui-style-desc">${esc(sDesc)}</span>
      </div>
    </button>`;
  }).join("");

  hostEl.innerHTML = `
    <div class="app-subblock">
      <details class="ui-style-accordion" data-ui-style-accordion ${isStylesOpen ? "open" : ""}>
        <summary class="ui-style-acc-summary">
          <div class="ui-style-acc-left">
            <span class="app-subblock-title">${esc(tr("appearance.styles.sectionTitle", "Estilos Visuais Pré-Prontos"))}</span>
            <span class="muted small ui-style-acc-sub">${esc(tr("appearance.styles.sectionSub", "Troca instantânea da camada visual — combina com Dia/Noite e Paleta de Cores"))}</span>
          </div>
          <div class="ui-style-acc-right">
            <span class="ui-style-current-pill">
              ${activeStyleSwatchesHtml}
              <span>${esc(activeStyleName)}</span>
              <span class="ui-style-count-tag">${UI_STYLE_PRESETS.length}</span>
            </span>
            <span class="ui-style-acc-chevron" aria-hidden="true"><svg class="mp-ico" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></span>
          </div>
        </summary>
        <div class="ui-style-acc-body">
          <div class="ui-style-grid">${uiStyleCardsHtml}</div>
          ${appearancePrefs.preNova ? `<div class="nv-restore-row"><span class="muted small">${esc(tr("nova.restoreHint", "Prefere como era antes do visual Nova?"))}</span><button type="button" class="btn ghost small" data-nova-restore>${esc(tr("nova.restoreBtn", "Voltar ao visual anterior"))}</button></div>` : ""}
        </div>
      </details>
    </div>

    <div class="app-subblock">
      <div class="app-subblock-head">
        <span class="app-subblock-title">${esc(tr("appearance.appNameTitle", "Nome do App (White-Label)"))}</span>
        <span class="muted small">${esc(tr("appearance.appNameSub", "Atualiza menu, configurações e aba do navegador"))}</span>
      </div>
      <div class="app-name-row">
        <input type="text" data-app-name value="${esc(cfg.appName || "")}" placeholder="${esc(DEFAULT_APP_NAME)}" maxlength="48" aria-label="${esc(tr("appearance.appNameTitle", "Nome do App"))}">
        <button type="button" class="btn ghost small" data-app-name-reset ${isCustomName ? "" : "disabled"} title="${esc(tr("appearance.restoreDefault", "Restaurar padrão"))}">↺ ${esc(tr("appearance.restoreDefault", "Restaurar padrão"))}</button>
      </div>
    </div>

    <div class="app-subblock">
      <div class="app-subblock-head">
        <span class="app-subblock-title">${esc(tr("appearance.displayDensityTitle", "Modo de Exibição, Densidade & Bordas"))}</span>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <div class="app-theme-seg" role="group" aria-label="${esc(tr("appearance.themeGroup", "Tema Dia ou Noite"))}">
            <button type="button" data-app-theme="light" class="${theme === "light" ? "active" : ""}">${esc(tr("appearance.lightMode", "Dia"))}</button>
            <button type="button" data-app-theme="dark" class="${theme === "dark" ? "active" : ""}">${esc(tr("appearance.darkMode", "Noite"))}</button>
          </div>
          <div class="app-theme-seg" role="group" aria-label="${esc(tr("appearance.densityGroup", "Densidade visual"))}">
            <button type="button" data-app-density="comfortable" class="${density === "comfortable" ? "active" : ""}">${esc(tr("appearance.comfortable", "Confortável"))}</button>
            <button type="button" data-app-density="compact" class="${density === "compact" ? "active" : ""}">${esc(tr("appearance.compact", "Compacto"))}</button>
          </div>
        </div>
      </div>
      <div class="app-radius-row">
        <span class="muted small" style="font-weight:600">${esc(tr("appearance.borderRadiusTitle", "Estilo de Bordas / Arredondamento"))}</span>
        <div class="app-theme-seg" role="group" aria-label="${esc(tr("appearance.borderRadiusTitle", "Estilo de Bordas"))}">
          <button type="button" data-app-radius="sharp" class="${borderRadius === "sharp" ? "active" : ""}">${esc(tr("appearance.radiusSharp", "Reto"))}</button>
          <button type="button" data-app-radius="soft" class="${borderRadius === "soft" ? "active" : ""}">${esc(tr("appearance.radiusSoft", "Suave"))}</button>
          <button type="button" data-app-radius="rounded" class="${borderRadius === "rounded" ? "active" : ""}">${esc(tr("appearance.radiusRounded", "Arredondado"))}</button>
        </div>
      </div>
    </div>

    <div class="app-subblock">
      <div class="app-subblock-head">
        <span class="app-subblock-title">${esc(tr("appearance.menuPosTitle", "Posição do Menu (Desktop ≥ 1024px)"))}</span>
        <span class="muted small">${esc(tr("appearance.menuPosSub", "No celular fica sempre compacto no topo"))}</span>
      </div>
      <div class="app-layout-seg" role="group" aria-label="${esc(tr("appearance.menuPosTitle", "Posição do Menu"))}">
        <button type="button" data-app-navpos="left" class="${lay.navPos === "left" ? "active" : ""}">◧ ${esc(tr("appearance.navLeft", "Lateral Esquerda"))}</button>
        <button type="button" data-app-navpos="right" class="${lay.navPos === "right" ? "active" : ""}">◨ ${esc(tr("appearance.navRight", "Lateral Direita"))}</button>
        <button type="button" data-app-navpos="top" class="${lay.navPos === "top" ? "active" : ""}">⬒ ${esc(tr("appearance.navTop", "Barra Superior"))}</button>
      </div>
      <div class="app-auto-collapse-row">
        <div style="min-width:0">
          <strong style="font-size:.82rem;display:block">${esc(tr("appearance.autoCollapseTitle", "Auto-recolher barra lateral em telas pesadas"))}</strong>
          <span class="muted small">${esc(tr("appearance.autoCollapseSub", "Recolhe automaticamente ao abrir Gantt, Calendário Anual ou Mapa"))}</span>
        </div>
        <label class="cfg-switch" title="${esc(tr("appearance.autoCollapseTitle", "Auto-recolher"))}">
          <input type="checkbox" data-app-autocollapse ${lay.autoCollapseHeavy ? "checked" : ""} aria-label="${esc(tr("appearance.autoCollapseTitle", "Auto-recolher barra lateral"))}">
          <span class="cfg-switch-track"></span>
        </label>
      </div>
      <div class="app-auto-collapse-row app-topbar-row">
        <div style="min-width:0">
          <strong style="font-size:.82rem;display:block">${esc(tr("appearance.topBarTitle", "Exibir barra superior de navegação (trilha e busca)"))}</strong>
          <span class="muted small">${esc(tr("appearance.topBarSub", "Somente desktop. Ctrl K continua abrindo a busca com a barra oculta."))}</span>
        </div>
        <label class="cfg-switch" title="${esc(tr("appearance.topBarTitle", "Exibir barra superior de navegação (trilha e busca)"))}">
          <input type="checkbox" data-app-showtopbar ${lay.showTopBar ? "checked" : ""} aria-label="${esc(tr("appearance.topBarTitle", "Exibir barra superior de navegação (trilha e busca)"))}">
          <span class="cfg-switch-track"></span>
        </label>
      </div>
    </div>

    ${mode === "professional" ? `<div class="app-subblock">
      <div class="app-subblock-head">
        <span class="app-subblock-title">${esc(tr("appearance.condensedTitle", "Quadro condensado"))}</span>
        <span class="muted small">${esc(tr("appearance.condensedSub", "Com o botão Condensado no Quadro, a barra lateral recolhe e os cartões mostram só o título e os campos marcados abaixo."))}</span>
      </div>
      <div class="app-auto-collapse-row">
        <div style="min-width:0">
          <strong style="font-size:.82rem;display:block">${esc(tr("appearance.condensedZoom", "Zoom do modo condensado"))}</strong>
          <span class="muted small" data-app-cond-zoom-out>${bc.zoom}%</span>
        </div>
        <input type="range" min="50" max="100" step="5" value="${bc.zoom}" data-app-cond-zoom style="width:160px" aria-label="${esc(tr("appearance.condensedZoom", "Zoom do modo condensado"))}">
      </div>
      <div class="app-auto-collapse-row">
        <div style="min-width:0">
          <strong style="font-size:.82rem;display:block">${esc(tr("appearance.condensedTitleField", "Título (sempre exibido)"))}</strong>
        </div>
        <label class="cfg-switch">
          <input type="checkbox" checked disabled aria-label="${esc(tr("appearance.condensedTitleField", "Título"))}">
          <span class="cfg-switch-track"></span>
        </label>
      </div>
      ${[
        ["responsible", tr("appearance.condensedResponsible", "Responsável")],
        ["priority", tr("appearance.condensedPriority", "Prioridade")],
        ["checklist", tr("appearance.condensedChecklist", "Checklist (progresso)")]
      ].map(([k, lbl]) => `<div class="app-auto-collapse-row">
        <div style="min-width:0"><strong style="font-size:.82rem;display:block">${esc(lbl)}</strong></div>
        <label class="cfg-switch">
          <input type="checkbox" data-app-cond-field="${k}" ${bc.fields[k] ? "checked" : ""} aria-label="${esc(lbl)}">
          <span class="cfg-switch-track"></span>
        </label>
      </div>`).join("")}
    </div>` : ""}

    <div class="app-subblock">
      <div class="app-subblock-head">
        <span class="app-subblock-title">${esc(tr("appearance.paletteTitle", `Paleta de Cores (${modeLabel})`, { mode: modeLabel }))}</span>
        <span class="muted small">${esc(tr("appearance.paletteSub", "Calibrada p/ Dia & Noite"))}</span>
      </div>
      <div class="palette-grid">
        ${paletteCardsHtml}
        <button type="button" class="palette-card${customActive ? " is-active" : ""}" data-app-pal="custom" aria-pressed="${customActive ? "true" : "false"}">
          ${customActive ? '<span class="palette-card-check" aria-hidden="true"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></span>' : ""}
          <span class="palette-swatches" aria-hidden="true">
            <span class="palette-dot" style="background:${esc(customHex)}"></span>
            <span class="palette-dot" style="background:${esc(customAccentHex)}"></span>
            <span class="palette-dot" style="background:conic-gradient(#ef4444,#f59e0b,#10b981,#3b82f6,#8b5cf6,#ef4444)"></span>
          </span>
          <span class="palette-card-name">${esc(tr("appearance.palettes.custom", "Personalizada"))}</span>
        </button>
      </div>
      <div class="custom-color-panel" ${customActive ? "" : "hidden"}>
        <div class="custom-color-grid">
          ${customColorGridHtml}
        </div>
        <div class="custom-color-footer">
          <span class="muted small">${esc(tr("appearance.customContrastHint", "Contraste de texto e botões calculado automaticamente (WCAG AA)"))}</span>
          <button type="button" class="btn ghost small" data-app-custom-reset>↺ ${esc(tr("appearance.restorePaletteColors", "Restaurar cores da paleta"))}</button>
        </div>
      </div>
    </div>

    <div class="app-subblock">
      <div class="app-subblock-head">
        <span class="app-subblock-title">${esc(tr("appearance.logoTitle", `Logo & Favicon (${modeLabel})`, { mode: modeLabel }))}</span>
        <span class="pill" style="font-size:.72rem">${esc(scopeBadgeTxt)}</span>
      </div>
      <div class="logo-editor-box">
        <div class="logo-editor-top">
          <div class="logo-preview-frame">
            <img src="${esc(logoInfo.src)}" alt="${esc(tr("appearance.logoPreviewAlt", "Prévia da logo atual"))}">
          </div>
          <div class="logo-editor-meta">
            <strong style="font-size:.84rem">${esc(tr("appearance.logoWhereTitle", "Onde aplicar a nova logo?"))}</strong>
            <span class="muted small">${esc(tr("appearance.logoWhereSub", "Envie um arquivo ou procure na internet. O favicon da aba atualiza automaticamente:"))}</span>
          </div>
        </div>
        <fieldset class="logo-scope-group">
          <label class="logo-scope-opt">
            <input type="radio" name="logoScope-${esc(m)}" value="project" ${scopeVal === "project" ? "checked" : ""}>
            <span><strong>${esc(tr("appearance.logoScopeProject", "Aplicar apenas a este calendário/projeto"))}</strong><br><span class="muted">${esc(tr("appearance.logoScopeProjectSub", "Sobrescreve a logo somente no item atual"))}</span></span>
          </label>
          <label class="logo-scope-opt">
            <input type="radio" name="logoScope-${esc(m)}" value="mode" ${scopeVal === "mode" ? "checked" : ""}>
            <span><strong>${esc(tr("appearance.logoScopeMode", "Aplicar a todos os calendários deste modo"))}</strong><br><span class="muted">${esc(tr("appearance.logoScopeModeSub", `Define como padrão global (${modeLabel})`, { mode: modeLabel }))}</span></span>
          </label>
        </fieldset>
        <div class="logo-editor-actions">
          <input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" data-app-logo-file hidden>
          <button type="button" class="btn primary small" data-app-logo-upload>${esc(tr("appearance.logoUpload", "Enviar arquivo (PNG/SVG/JPG)"))}</button>
          <button type="button" class="btn ghost small" data-app-logo-internet>${esc(tr("appearance.logoSearchInternet", "Procurar na internet"))}</button>
          <button type="button" class="btn ghost small" data-app-logo-reset ${(!hasProjOverride && !hasModeLogo) ? "disabled" : ""}>↺ ${esc(tr("appearance.restoreDefault", "Restaurar padrão"))}</button>
          ${hasProjOverride && hasModeLogo ? `<button type="button" class="btn ghost small" data-app-logo-clear-proj>${esc(tr("appearance.logoRemoveProject", "Remover só deste projeto"))}</button>` : ""}
        </div>
      </div>
    </div>
  `;

  // Eventos: Nome do App (tempo real + salvar ao sair/Enter)
  const nameInp = hostEl.querySelector("[data-app-name]");
  const nameResetBtn = hostEl.querySelector("[data-app-name-reset]");
  if (nameInp) {
    nameInp.oninput = () => {
      appearancePrefs[m].appName = nameInp.value.trim().slice(0, 48);
      if (nameResetBtn) nameResetBtn.disabled = !appearancePrefs[m].appName;
      applyCurrentAppearance();
    };
    nameInp.onchange = () => {
      appearancePrefs[m].appName = nameInp.value.trim().slice(0, 48);
      persistAppearance(tr("appearance.toastNameUpdated", `Nome atualizado para "${getEffectiveAppName(m)}"!`, { name: getEffectiveAppName(m) }));
    };
  }
  if (nameResetBtn) {
    nameResetBtn.onclick = () => {
      appearancePrefs[m].appName = "";
      persistAppearance(tr("appearance.toastNameRestored", `Nome restaurado para "${DEFAULT_APP_NAME}"!`, { name: DEFAULT_APP_NAME }));
      renderAppearancePanel(hostEl, m);
    };
  }

  // Eventos: Expansão/Recolhimento dos Estilos Visuais Pré-Prontos
  const styleAccEl = hostEl.querySelector("[data-ui-style-accordion]");
  if (styleAccEl) {
    styleAccEl.addEventListener("toggle", () => {
      uiStyleAccordionOpen[m] = Boolean(styleAccEl.open);
    });
  }

  const novaRestoreBtn = hostEl.querySelector("[data-nova-restore]");
  if (novaRestoreBtn) {
    novaRestoreBtn.onclick = () => {
      if (!restorePreNovaAppearance()) return;
      applyCurrentAppearance();
      persistAppearance(tr("nova.restoredToast", "Visual anterior restaurado."));
      renderAppearancePanel(hostEl, m);
    };
  }

  // Eventos: Estilos Visuais Pré-Prontos (UI Themes Engine — tempo real)
  hostEl.querySelectorAll("[data-ui-style-pick]").forEach(btn => {
    btn.onclick = () => {
      const nextStyle = btn.dataset.uiStylePick;
      if (!ALLOWED_UI_STYLES.includes(nextStyle)) return;
      const preset = UI_STYLE_PRESETS.find(s => s.id === nextStyle);
      appearancePrefs[m].uiStyle = nextStyle;
      if (preset?.tokens) {
        appearancePrefs[m].paletteId = "default";
      }
      applyCurrentAppearance();
      const sLabel = preset ? tr(preset.nameKey, preset.fallbackName) : nextStyle;
      persistAppearance(tr("appearance.styles.toastApplied", `Estilo visual "${sLabel}" aplicado!`, { name: sLabel }));
      renderAppearancePanel(hostEl, m);
    };
  });

  // Eventos: Dia / Noite
  hostEl.querySelectorAll("[data-app-theme]").forEach(btn => {
    btn.onclick = () => {
      applyTheme(btn.dataset.appTheme);
      renderAppearancePanel(hostEl, m);
    };
  });

  // Eventos: Densidade Visual
  hostEl.querySelectorAll("[data-app-density]").forEach(btn => {
    btn.onclick = () => {
      const next = btn.dataset.appDensity === "compact" ? "compact" : "comfortable";
      appearancePrefs[m].density = next;
      persistAppearance(next === "compact"
        ? tr("appearance.toastDensityCompact", "Densidade Compacta ativada!")
        : tr("appearance.toastDensityComfortable", "Densidade Confortável ativada!"));
      renderAppearancePanel(hostEl, m);
    };
  });

  // Eventos: Estilo de Bordas / Arredondamento
  hostEl.querySelectorAll("[data-app-radius]").forEach(btn => {
    btn.onclick = () => {
      const next = ["sharp", "soft", "rounded"].includes(btn.dataset.appRadius) ? btn.dataset.appRadius : "rounded";
      appearancePrefs[m].borderRadius = next;
      persistAppearance(tr("appearance.toastRadiusSaved", "Estilo de bordas atualizado!"));
      renderAppearancePanel(hostEl, m);
    };
  });

  // Eventos: Posição do Menu
  hostEl.querySelectorAll("[data-app-navpos]").forEach(btn => {
    btn.onclick = () => setNavPosition(btn.dataset.appNavpos);
  });

  // Evento: Auto-recolher
  const autoCb = hostEl.querySelector("[data-app-autocollapse]");
  if (autoCb) {
    autoCb.onchange = () => {
      appearancePrefs.layout.autoCollapseHeavy = autoCb.checked;
      sidebarManualExpandOnHeavy = false;
      persistAppearance(autoCb.checked
        ? tr("appearance.toastAutoCollapseOn", "Auto-recolher ativado para telas pesadas!")
        : tr("appearance.toastAutoCollapseOff", "Auto-recolher desativado."));
    };
  }

  // v118: Exibir barra superior (trilha e busca)
  const topBarCb = hostEl.querySelector("[data-app-showtopbar]");
  if (topBarCb) {
    topBarCb.onchange = () => setTopBarVisible(topBarCb.checked);
  }

  // Quadro condensado (Profissional): zoom e campos do cartão condensado
  const condZoom = hostEl.querySelector("[data-app-cond-zoom]");
  if (condZoom) {
    condZoom.oninput = () => {
      const out = hostEl.querySelector("[data-app-cond-zoom-out]");
      if (out) out.textContent = `${condZoom.value}%`;
    };
    condZoom.onchange = () => window.MyPlanBoardCondensed.set({ zoom: Number(condZoom.value) });
  }
  hostEl.querySelectorAll("[data-app-cond-field]").forEach(cb => {
    cb.onchange = () => window.MyPlanBoardCondensed.set({ fields: { [cb.dataset.appCondField]: cb.checked } });
  });

  // Eventos: Selecionar Paleta
  hostEl.querySelectorAll("[data-app-pal]").forEach(btn => {
    btn.onclick = () => {
      const pid = btn.dataset.appPal;
      appearancePrefs[m].paletteId = pid;
      persistAppearance(pid === "custom"
        ? tr("appearance.toastCustomPaletteOn", "Paleta Personalizada ativada!")
        : tr("appearance.toastPaletteApplied", "Paleta de cores aplicada!"));
      renderAppearancePanel(hostEl, m);
    };
  });

  // Eventos: Cores personalizadas (5 controles em tempo real + persistência)
  hostEl.querySelectorAll("[data-app-custom-field]").forEach(colorInp => {
    const fieldKey = colorInp.dataset.appCustomField;
    const hexInp = hostEl.querySelector(`[data-app-custom-hex-field="${fieldKey}"]`);
    colorInp.oninput = () => {
      appearancePrefs[m].paletteId = "custom";
      appearancePrefs[m][fieldKey] = colorInp.value.toLowerCase();
      if (hexInp) hexInp.value = colorInp.value.toUpperCase();
      applyCurrentAppearance();
    };
    colorInp.onchange = () => {
      appearancePrefs[m].paletteId = "custom";
      appearancePrefs[m][fieldKey] = colorInp.value.toLowerCase();
      persistAppearance(tr("appearance.toastColorSaved", "Cor personalizada salva!"));
    };
  });
  hostEl.querySelectorAll("[data-app-custom-hex-field]").forEach(hexInp => {
    const fieldKey = hexInp.dataset.appCustomHexField;
    const colorInp = hostEl.querySelector(`[data-app-custom-field="${fieldKey}"]`);
    hexInp.onchange = () => {
      const v = hexInp.value.trim();
      const norm = v.startsWith("#") ? v : ("#" + v);
      if (!isValidHex6(norm)) {
        const cur = isValidHex6(appearancePrefs[m][fieldKey]) ? appearancePrefs[m][fieldKey] : customDefaults[fieldKey];
        hexInp.value = cur.toUpperCase();
        return toast(tr("appearance.toastInvalidHex", "Informe um código hexadecimal válido (ex: #2563EB)."));
      }
      appearancePrefs[m].paletteId = "custom";
      appearancePrefs[m][fieldKey] = norm.toLowerCase();
      if (colorInp) colorInp.value = norm.toLowerCase();
      persistAppearance(tr("appearance.toastColorSaved", "Cor personalizada salva!"));
    };
  });

  // Botão Restaurar cores da paleta
  const resetCustomBtn = hostEl.querySelector("[data-app-custom-reset]");
  if (resetCustomBtn) {
    resetCustomBtn.onclick = () => {
      const defs = getCustomPaletteDefaults(m, isDarkTheme() ? "dark" : "light");
      appearancePrefs[m].customPrimary = defs.customPrimary;
      appearancePrefs[m].customAccent = "";
      appearancePrefs[m].customBg = "";
      appearancePrefs[m].customCard = "";
      appearancePrefs[m].customSidebar = "";
      appearancePrefs[m].borderRadius = "rounded";
      persistAppearance(tr("appearance.toastColorsRestored", "Cores da paleta restauradas!"));
      renderAppearancePanel(hostEl, m);
    };
  }

  // Eventos: Escopo da Logo
  hostEl.querySelectorAll(`input[name="logoScope-${m}"]`).forEach(radio => {
    radio.onchange = () => {
      appearanceLogoScope[m] = radio.value === "mode" ? "mode" : "project";
    };
  });

  // Eventos: Upload de Logo
  const fileInp = hostEl.querySelector("[data-app-logo-file]");
  const uploadBtn = hostEl.querySelector("[data-app-logo-upload]");
  if (uploadBtn && fileInp) {
    uploadBtn.onclick = () => fileInp.click();
    fileInp.onchange = async () => {
      const f = fileInp.files?.[0];
      fileInp.value = "";
      if (!f) return;
      try {
        const dataUrl = await readLogoFileToDataUrl(f);
        const chosenScope = hostEl.querySelector(`input[name="logoScope-${m}"]:checked`)?.value || "project";
        applyChosenLogoDataUrl(m, chosenScope, dataUrl);
      } catch (err) {
        toast(err.message || "Falha ao processar a imagem da logo.");
      }
    };
  }

  // Evento: Procurar logo na internet
  const internetBtn = hostEl.querySelector("[data-app-logo-internet]");
  if (internetBtn) {
    internetBtn.onclick = () => {
      const chosenScope = hostEl.querySelector(`input[name="logoScope-${m}"]:checked`)?.value || "project";
      appearanceLogoScope[m] = chosenScope;
      openLogoSearchModal(m, chosenScope);
    };
  }

  // Evento: Restaurar logo padrão
  const resetBtn = hostEl.querySelector("[data-app-logo-reset]");
  if (resetBtn) {
    resetBtn.onclick = () => {
      let tripChanged = false;
      if (state?.params?.customLogo) {
        delete state.params.customLogo;
        tripChanged = true;
      }
      appearancePrefs[m].logoDataUrl = "";
      persistAppearance("↺ Logo e favicon padrão restaurados!");
      if (tripChanged) save(null, true);
      renderAppearancePanel(hostEl, m);
    };
  }

  // Evento: Remover apenas a sobrescrita do projeto atual (mantendo global do modo)
  const clearProjBtn = hostEl.querySelector("[data-app-logo-clear-proj]");
  if (clearProjBtn) {
    clearProjBtn.onclick = () => {
      if (state?.params?.customLogo) {
        delete state.params.customLogo;
        applyCurrentAppearance();
        save("Sobrescrita local removida — usando a logo global do modo.");
        renderAppearancePanel(hostEl, m);
      }
    };
  }
}

/* ---------- MODAL PROCURAR LOGO NA INTERNET (CORS-FREE VIA BACKEND) ---------- */
let logoSearchCtx = { mode: "personal", scope: "project" };

function openLogoSearchModal(mode, scope) {
  const dlg = $("#logoSearchModal");
  if (!dlg) return;
  logoSearchCtx = { mode: mode === "professional" ? "professional" : "personal", scope: scope === "mode" ? "mode" : "project" };
  const hint = $("#logoSearchScopeHint");
  if (hint) {
    const scopeTxt = logoSearchCtx.scope === "mode"
      ? `todos os calendários do Modo ${logoSearchCtx.mode === "professional" ? "Profissional" : "Pessoal"}`
      : "apenas este calendário/projeto";
    hint.textContent = `A imagem selecionada será baixada pelo servidor (sem erro de CORS) e aplicada em: ${scopeTxt}.`;
  }
  const notice = $("#logoSearchNotice");
  if (notice) { notice.hidden = true; notice.textContent = ""; }
  const grid = $("#logoSearchGrid");
  if (grid) grid.innerHTML = `<div class="muted small" style="grid-column:1/-1;padding:12px 4px">Digite um termo acima e clique em <b>Buscar</b>, ou cole o link direto da imagem abaixo.</div>`;
  const urlInp = $("#logoDirectUrlInput");
  if (urlInp) urlInp.value = "";
  dlg.showModal();
  requestAnimationFrame(() => $("#logoSearchQuery")?.focus?.());
}

function initLogoSearchModal() {
  const dlg = $("#logoSearchModal");
  if (!dlg || dlg.dataset.boundLogoSearch) return;
  dlg.dataset.boundLogoSearch = "1";

  const closeBtn = $("#btnLogoSearchClose");
  if (closeBtn) closeBtn.onclick = () => dlg.close();

  const googleImgBtn = $("#btnLogoOpenGoogleImg");
  if (googleImgBtn) {
    googleImgBtn.onclick = () => {
      const q = ($("#logoSearchQuery")?.value || "").trim() || `${getEffectiveAppName()} logo png`;
      window.open(`https://www.google.com/search?tbm=isch&q=${encodeURIComponent(q)}`, "_blank", "noopener,noreferrer");
    };
  }

  const downloadAndApply = async (imgUrl, triggerBtn) => {
    const clean = String(imgUrl || "").trim();
    if (!clean) return toast("Cole a URL de uma imagem PNG, SVG ou JPG.");
    const prevTxt = triggerBtn ? triggerBtn.textContent : "";
    if (triggerBtn) { triggerBtn.disabled = true; triggerBtn.textContent = "Baixando..."; }
    try {
      const res = await window.FeriasApi.fetchLogoFromUrl(clean);
      const compressed = await compressRasterDataUrl(res.dataUrl);
      applyChosenLogoDataUrl(logoSearchCtx.mode, logoSearchCtx.scope, compressed);
      dlg.close();
    } catch (err) {
      toast("" + (err.message || "Falha ao baixar imagem."));
    } finally {
      if (triggerBtn) { triggerBtn.disabled = false; triggerBtn.textContent = prevTxt; }
    }
  };

  const fetchBtn = $("#btnLogoFetchUrl");
  if (fetchBtn) {
    fetchBtn.onclick = () => downloadAndApply($("#logoDirectUrlInput")?.value || "", fetchBtn);
  }

  const form = $("#logoSearchForm");
  if (form) {
    form.onsubmit = async e => {
      e.preventDefault();
      const q = ($("#logoSearchQuery")?.value || "").trim();
      if (!q) return toast("Digite o que deseja buscar.");
      const goBtn = $("#btnLogoSearchGo");
      const notice = $("#logoSearchNotice");
      const grid = $("#logoSearchGrid");
      if (goBtn) { goBtn.disabled = true; goBtn.textContent = "Buscando..."; }
      if (notice) { notice.hidden = true; notice.textContent = ""; }
      if (grid) grid.innerHTML = `<div class="muted small" style="grid-column:1/-1;padding:14px 4px">Consultando imagens...</div>`;
      try {
        const res = await window.FeriasApi.searchLogoImages(q);
        if (!res.configured) {
          if (notice) {
            notice.hidden = false;
            notice.innerHTML = `${esc(res.message || "Configure GOOGLE_CSE_API_KEY e GOOGLE_CSE_CX no .env para busca automática.")}`;
          }
          if (grid) {
            grid.innerHTML = `<div class="muted small" style="grid-column:1/-1;padding:10px 4px">Clique em <b>Google Imagens</b> acima, copie o endereço da imagem desejada (botão direito → <i>Copiar endereço da imagem</i>) e cole no campo de URL abaixo.</div>`;
          }
          return;
        }
        const items = Array.isArray(res.items) ? res.items : [];
        if (!items.length) {
          if (grid) grid.innerHTML = `<div class="muted small" style="grid-column:1/-1;padding:12px 4px">Nenhuma imagem encontrada para "${esc(q)}".</div>`;
          return;
        }
        if (grid) {
          grid.innerHTML = items.map((it, idx) => `
            <button type="button" class="logo-search-card" data-logo-pick="${idx}" title="${esc(it.title || "Selecionar logo")}">
              <img src="${esc(it.thumbnail || it.link)}" alt="${esc(it.title || "")}" loading="lazy" referrerpolicy="no-referrer">
              <span>${esc(it.title || "Imagem")}</span>
            </button>`).join("");
          grid.querySelectorAll("[data-logo-pick]").forEach(btn => {
            btn.onclick = () => {
              const item = items[parseInt(btn.dataset.logoPick, 10)];
              if (item?.link) downloadAndApply(item.link, btn);
            };
          });
        }
      } catch (err) {
        if (notice) { notice.hidden = false; notice.textContent = "" + (err.message || "Erro na busca."); }
        if (grid) grid.innerHTML = "";
      } finally {
        if (goBtn) { goBtn.disabled = false; goBtn.textContent = "Buscar"; }
      }
    };
  }
}

/* ---------- ÍCONES MINIMALISTAS UNIFICADOS (PROFISSIONAL + PESSOAL — OUTLINE STROKE 1.75) ---------- */
const PRO_TAB_ICON_MAP = {
  "pro-board": "kanban",
  "pro-gantt": "calendar",
  "pro-map": "map",
  "pro-travels": "plane",
  "pro-control": "clipboard",
  "pro-docs": "folder",
  "pro-dashboard": "chart",
  "pro-finance": "briefcase",
  "pro-table": "table",
  "pro-checklist": "checkSquare",
  "pro-bizagi": "workflow",
  "pro-mindmap": "mindmap",
  "pro-agenda": "agendaBook",
  "agenda": "agendaBook",
  "pro-qt-f39": "gauge",
  "pro-params": "settings",
  "gantt": "calendar",
  "personal-map": "map",
  "dashboard": "chart",
  "finance": "wallet",
  "splitwise": "users",
  "personal-board": "kanban",
  "table": "table",
  "checklist": "checkSquare",
  "params": "settings",
  "admin": "shield"
};

const MENU_ITEM_PRO_ICONS = {
  btnMenuParams: "settings",
  btnPrintReport: "printer",
  btnMenuMobileExport: "smartphone",
  btnMenuCrossings: "shuffle",
  btnMenuAdmin: "shield",
  btnMenuAllCards: "list",
  btnMenuArchivedCards: "archive",
  btnMenuWhatsApp: "message",
  btnMenuCalendarAll: "calendar",
  btnMenuInstall: "smartphone",
  btnMenuAiPlan: "sparkles",
  btnMenuImportCalImg: "image",
  btnExportIcs: "calendar",
  btnExportXlsx: "download",
  btnExportJson: "save",
  btnImportPlan: "upload",
  btnImportTrello: "upload",
  "nt-trelloBtn": "upload",
  btnMergeProjects: "layers",
  "nt-importBtn": "upload",
  btnImportJson: "upload",
  btnImportXlsx: "upload",
  btnRenameTrip: "edit",
  btnDeleteTrip: "trash",
  btnLogout: "logout"
};

function stripLeadingEmoji(str) {
  return String(str || "")
    .replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\u2600-\u27BF]+(?:\s+)?/u, "")
    .trim();
}

function applyProMinimalIcons() {
  const icons = window.MyPlanIcons;
  if (!icons) return;

  // 1. Botões com data-pro-ico (topbar, sidebar footer, busca) — ambos os modos
  document.querySelectorAll("[data-pro-ico]").forEach(el => {
    el.innerHTML = icons.icon(el.dataset.proIco, 15);
  });

  // 2. Ícone de tema Dia/Noite na topbar e login — ambos os modos
  const dark = isDarkTheme();
  const themeIconEl = $("#themeIcon");
  if (themeIconEl) themeIconEl.innerHTML = icons.icon(dark ? "sun" : "moon", 15);
  const authThemeBtn = $("#authThemeBtn");
  if (authThemeBtn) authThemeBtn.innerHTML = icons.icon(dark ? "sun" : "moon", 16);

  // 3. Itens do menu dropdown (⋯): ícones outline uniformes em Profissional E Pessoal
  const menuEl = $("#menu");
  if (menuEl) {
    Object.entries(MENU_ITEM_PRO_ICONS).forEach(([id, icoName]) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      const key = btn.getAttribute("data-i18n");
      const translated = key && window.MyPlanI18n ? window.MyPlanI18n.t(key, null, "") : "";
      const raw = (translated && translated !== key) ? translated : (btn.dataset.origLabel || btn.textContent.trim());
      if (!btn.dataset.origLabel && raw) btn.dataset.origLabel = raw;
      const cleanText = stripLeadingEmoji(raw);
      btn.classList.add("menu-icon-row");
      btn.innerHTML = `${icons.icon(icoName, 15)}<span>${esc(cleanText)}</span>`;
    });
    // Link "Como utilizar"
    const howLink = menuEl.querySelector('a.menu-link[href="/como-usar.html"]');
    if (howLink) {
      const key = howLink.getAttribute("data-i18n");
      const translated = key && window.MyPlanI18n ? window.MyPlanI18n.t(key, null, "") : "";
      const raw = (translated && translated !== key) ? translated : (howLink.dataset.origLabel || howLink.textContent.trim());
      if (!howLink.dataset.origLabel && raw) howLink.dataset.origLabel = raw;
      howLink.classList.add("menu-icon-row");
      howLink.innerHTML = `${icons.icon("book", 15)}<span>${esc(stripLeadingEmoji(raw))}</span>`;
    }
    // Google Drive: ícone cloud outline uniforme em ambos os modos
    const drvBtn = $("#btnMenuSyncDrive");
    if (drvBtn) {
      const span = drvBtn.querySelector("span");
      const origSvg = drvBtn.querySelector("svg");
      if (origSvg) origSvg.outerHTML = icons.icon("cloud", 15);
      if (span && window.MyPlanI18n) {
        const key = span.getAttribute("data-i18n");
        if (key) span.textContent = stripLeadingEmoji(window.MyPlanI18n.t(key, null, span.textContent));
      }
    }
  }
}

/* ---------- SIDEBAR TABS (ÍCONES + TOOLTIPS FLUTUANTES) & CONTEXT BAR ---------- */
function enhanceSidebarTabs(forceRefresh = false) {
  const i18n = window.MyPlanI18n;
  const icons = window.MyPlanIcons;
  document.querySelectorAll("#tabs .tab, #tabsPro .tab").forEach(btn => {
    if (btn.dataset.sbEnhanced && !forceRefresh) return;
    const badge = btn.querySelector(".sw-tab-badge");
    const i18nKey = btn.dataset.i18nTab;
    const viewKey = btn.dataset.proView || btn.dataset.view || "";
    let rawText = "";
    if (i18nKey && i18n) {
      const translated = i18n.t(i18nKey, null, "");
      if (translated && translated !== i18nKey) rawText = translated.trim();
    }
    if (!rawText) {
      if (btn.dataset.sbRawText) {
        rawText = btn.dataset.sbRawText;
      } else {
        rawText = Array.from(btn.childNodes)
          .filter(n => !(n.nodeType === Node.ELEMENT_NODE && n.classList.contains("sw-tab-badge")))
          .map(n => n.textContent)
          .join(" ")
          .trim();
      }
    }
    if (!btn.dataset.sbRawText && rawText) btn.dataset.sbRawText = rawText;
    const lbl = stripLeadingEmoji(rawText);
    btn.dataset.sbTip = lbl;
    btn.dataset.sbEnhanced = "1";

    let icoSpan = btn.querySelector(".tab-ico");
    let lblSpan = btn.querySelector(".tab-lbl");
    if (!icoSpan || !lblSpan) {
      btn.textContent = "";
      icoSpan = document.createElement("span");
      icoSpan.className = "tab-ico";
      icoSpan.setAttribute("aria-hidden", "true");
      lblSpan = document.createElement("span");
      lblSpan.className = "tab-lbl";
      btn.appendChild(icoSpan);
      btn.appendChild(lblSpan);
      if (badge) btn.appendChild(badge);
    }
    const icoName = PRO_TAB_ICON_MAP[viewKey] || "list";
    if (icons) {
      icoSpan.innerHTML = icons.icon(icoName, 16);
      icoSpan.classList.add("is-svg-ico");
    }
    lblSpan.textContent = lbl;
  });
  applyProMinimalIcons();
}

function initSidebarTooltips() {
  const tip = $("#sbFloatingTooltip");
  const navShell = $("#appNavShell");
  if (!tip || !navShell || navShell.dataset.tipBound) return;
  navShell.dataset.tipBound = "1";

  const hideTip = () => { tip.hidden = true; };
  const showTipFor = el => {
    if (window.innerWidth < 1024) return hideTip();
    if (document.documentElement.getAttribute("data-sidebar-collapsed") !== "true") return hideTip();
    const navPos = document.documentElement.getAttribute("data-nav-pos") || "left";
    if (navPos === "top") return hideTip();
    const txt = el?.dataset?.sbTip || el?.getAttribute?.("aria-label") || "";
    if (!txt) return hideTip();
    const rect = el.getBoundingClientRect();
    tip.textContent = txt;
    tip.hidden = false;
    const tipRect = tip.getBoundingClientRect();
    const top = Math.max(16, Math.min(window.innerHeight - 16, rect.top + rect.height / 2));
    tip.style.top = `${top}px`;
    if (navPos === "right") {
      tip.style.left = `${Math.max(8, rect.left - tipRect.width - 10)}px`;
    } else {
      tip.style.left = `${Math.min(window.innerWidth - tipRect.width - 8, rect.right + 10)}px`;
    }
  };

  navShell.addEventListener("pointerover", e => {
    const target = e.target.closest("[data-sb-tip]");
    if (target) showTipFor(target);
    else hideTip();
  });
  navShell.addEventListener("pointerleave", hideTip);
  navShell.addEventListener("focusin", e => {
    const target = e.target.closest("[data-sb-tip]");
    if (target) showTipFor(target);
  });
  navShell.addEventListener("focusout", hideTip);
  window.addEventListener("scroll", hideTip, true);
}

function getAllModeTripsList(modeOpt) {
  const m = (modeOpt || appMode) === "professional" ? "professional" : "personal";
  const all = [...(tripsCache?.ownTrips || []), ...(tripsCache?.sharedTrips || [])];
  return all.filter(t => t && getTripMode(t) === m);
}

function initContextBarAndLayoutControls() {
  const colBtn = $("#btnSidebarCollapse");
  if (colBtn && !colBtn.dataset.boundLay) {
    colBtn.dataset.boundLay = "1";
    colBtn.onclick = () => toggleSidebarCollapsed();
  }
  const autoBtn = $("#btnSidebarAutoCollapse");
  if (autoBtn && !autoBtn.dataset.boundLay) {
    autoBtn.dataset.boundLay = "1";
    autoBtn.onclick = () => toggleAutoCollapseHeavy();
  }
  ["#btnSidebarPosCycle", "#btnQuickNavPos", "#ctxBtnNavPos"].forEach(sel => {
    const b = $(sel);
    if (b && !b.dataset.boundLay) {
      b.dataset.boundLay = "1";
      b.onclick = () => cycleNavPosition();
    }
  });

  // Breadcrumb Interativo: 3 segmentos clicáveis (Modo > Calendário/Projeto > Menu Atual)
  const modeBtn = $("#ctxModeBtn");
  const modeMenu = $("#ctxModeMenu");
  const projBtn = $("#ctxProjectBtn");
  const projMenu = $("#ctxProjectMenu");
  const tabBtn = $("#ctxTabBtn");
  const tabMenu = $("#ctxTabMenu");

  const pairs = [
    { btn: modeBtn, menu: modeMenu },
    { btn: projBtn, menu: projMenu },
    { btn: tabBtn, menu: tabMenu }
  ].filter(p => p.btn && p.menu);

  const closeAllCrumbMenus = (exceptMenu = null) => {
    pairs.forEach(({ btn, menu }) => {
      if (menu === exceptMenu) return;
      menu.hidden = true;
      btn.setAttribute("aria-expanded", "false");
    });
  };

  const wireMenuKeyboard = (menu, btn) => {
    menu.onkeydown = e => {
      const items = [...menu.querySelectorAll('button[role="menuitem"]:not(:disabled)')];
      if (!items.length) return;
      const idx = items.indexOf(document.activeElement);
      if (e.key === "ArrowDown") {
        e.preventDefault();
        items[(idx + 1) % items.length].focus();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        items[(idx - 1 + items.length) % items.length].focus();
      } else if (e.key === "Home") {
        e.preventDefault();
        items[0].focus();
      } else if (e.key === "End") {
        e.preventDefault();
        items[items.length - 1].focus();
      } else if (e.key === "Escape") {
        e.preventDefault();
        closeAllCrumbMenus();
        btn.focus();
      }
    };
  };

  const clampMenuToViewport = (menu) => {
    menu.style.left = "0";
    menu.style.right = "auto";
    requestAnimationFrame(() => {
      const r = menu.getBoundingClientRect();
      if (r.right > window.innerWidth - 10) {
        menu.style.left = "auto";
        menu.style.right = "0";
      }
    });
  };

  const tr = (k, fb) => (window.MyPlanI18n ? window.MyPlanI18n.t(k, null, fb) : fb);
  const icons = window.MyPlanIcons;

  // 1. Segmento Modo (Profissional <-> Pessoal)
  if (modeBtn && modeMenu && !modeBtn.dataset.boundCtx) {
    modeBtn.dataset.boundCtx = "1";
    wireMenuKeyboard(modeMenu, modeBtn);
    modeBtn.onclick = e => {
      e.stopPropagation();
      const wasOpen = !modeMenu.hidden;
      closeAllCrumbMenus();
      if (wasOpen) return;
      const isPro = appMode === "professional";
      const modes = [
        { id: "professional", label: tr("nav.modePro", "Profissional"), ico: "briefcase" },
        { id: "personal", label: tr("nav.modePersonal", "Pessoal"), ico: "user" }
      ];
      modeMenu.innerHTML = modes.map(m => {
        const isCur = (m.id === "professional") === isPro;
        const icoHtml = icons ? `<span class="ctx-menu-ico" aria-hidden="true">${icons.icon(m.ico, 14)}</span>` : "";
        return `<button type="button" class="${isCur ? "is-current" : ""}" data-ctx-mode="${m.id}" role="menuitem">
          <span class="ctx-menu-item-main">${icoHtml}<span>${esc(m.label)}</span></span>
          ${isCur ? '<span class="ctx-menu-check" aria-hidden="true"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></span>' : ""}
        </button>`;
      }).join("");
      modeMenu.querySelectorAll("[data-ctx-mode]").forEach(btn => {
        btn.onclick = () => {
          const targetMode = btn.dataset.ctxMode;
          closeAllCrumbMenus();
          if (targetMode !== appMode) {
            $("#btnModeSwitch")?.click();
          }
        };
      });
      modeMenu.hidden = false;
      modeBtn.setAttribute("aria-expanded", "true");
      clampMenuToViewport(modeMenu);
      requestAnimationFrame(() => modeMenu.querySelector(".is-current, button")?.focus());
    };
  }

  // 2. Segmento Calendário / Planejamento
  if (projBtn && projMenu && !projBtn.dataset.boundCtx) {
    projBtn.dataset.boundCtx = "1";
    wireMenuKeyboard(projMenu, projBtn);
    projBtn.onclick = e => {
      e.stopPropagation();
      const wasOpen = !projMenu.hidden;
      closeAllCrumbMenus();
      if (wasOpen) return;
      const modeTrips = getAllModeTripsList(appMode);
      const emptyTxt = tr("nav.breadcrumb.noPlans", "Nenhum planejamento neste modo.");
      const newTxt = tr("nav.breadcrumb.newPlan", "Novo planejamento");
      const unnamedTxt = tr("common.unnamed", "Sem nome");
      const plusIco = icons ? `<span class="ctx-menu-ico" aria-hidden="true">${icons.icon("plus", 14)}</span>` : "";
      if (!modeTrips.length) {
        projMenu.innerHTML = `<div class="muted small" style="padding:8px 10px">${esc(emptyTxt)}</div>
          <hr class="ctx-menu-sep">
          <button type="button" data-ctx-new-trip role="menuitem"><span class="ctx-menu-item-main">${plusIco}<span>${esc(newTxt)}</span></span></button>`;
      } else {
        projMenu.innerHTML = modeTrips.map(t => {
          const isCur = activeTrip && t.id === activeTrip.id;
          return `<button type="button" class="${isCur ? "is-current" : ""}" data-ctx-trip="${esc(t.id)}" role="menuitem">
            <span class="ctx-menu-item-main"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(t.name || t.data?.title || unnamedTxt)}</span></span>
            ${isCur ? '<span class="ctx-menu-check" aria-hidden="true"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></span>' : ""}
          </button>`;
        }).join("") + `<hr class="ctx-menu-sep"><button type="button" data-ctx-new-trip role="menuitem"><span class="ctx-menu-item-main">${plusIco}<span>${esc(newTxt)}</span></span></button>`;
        projMenu.querySelectorAll("[data-ctx-trip]").forEach(btn => {
          btn.onclick = async () => {
            const tid = btn.dataset.ctxTrip;
            closeAllCrumbMenus();
            if (tid && (!activeTrip || activeTrip.id !== tid)) {
              selectedTripIds = [tid];
              await refreshTripsAndLoad(tid);
            }
          };
        });
      }
      const newBtn = projMenu.querySelector("[data-ctx-new-trip]");
      if (newBtn) newBtn.onclick = () => { closeAllCrumbMenus(); $("#btnNewTrip")?.click(); };
      projMenu.hidden = false;
      projBtn.setAttribute("aria-expanded", "true");
      clampMenuToViewport(projMenu);
      requestAnimationFrame(() => projMenu.querySelector(".is-current, button")?.focus());
    };
  }

  // 3. Segmento Menu Atual (ex: Quadro -> lista todos os menus ativos do modo atual)
  if (tabBtn && tabMenu && !tabBtn.dataset.boundCtx) {
    tabBtn.dataset.boundCtx = "1";
    wireMenuKeyboard(tabMenu, tabBtn);
    tabBtn.onclick = e => {
      e.stopPropagation();
      const wasOpen = !tabMenu.hidden;
      closeAllCrumbMenus();
      if (wasOpen) return;
      const isPro = appMode === "professional";
      const navSelector = isPro ? "#tabsPro .tab" : "#tabs .tab";
      const tabButtons = [...document.querySelectorAll(navSelector)].filter(el => !el.hidden);
      const settingsViewId = isPro ? "pro-params" : "params";
      const itemsHtml = tabButtons.map(tb => {
        const vid = isPro ? tb.dataset.proView : tb.dataset.view;
        const isCur = vid === currentActiveViewId;
        const lbl = tb.querySelector(".tab-lbl")?.textContent?.trim() || tb.dataset.sbTip || tb.textContent.trim();
        let icoHtml = "";
        if (isPro && icons && PRO_TAB_ICON_MAP[vid]) {
          icoHtml = `<span class="ctx-menu-ico" aria-hidden="true">${icons.icon(PRO_TAB_ICON_MAP[vid], 14)}</span>`;
        } else {
          const emo = tb.querySelector(".tab-ico")?.textContent?.trim() || "";
          if (emo) icoHtml = `<span class="ctx-menu-ico" aria-hidden="true">${esc(emo)}</span>`;
        }
        return `<button type="button" class="${isCur ? "is-current" : ""}" data-ctx-view="${esc(vid)}" role="menuitem">
          <span class="ctx-menu-item-main">${icoHtml}<span>${esc(lbl)}</span></span>
          ${isCur ? '<span class="ctx-menu-check" aria-hidden="true"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></span>' : ""}
        </button>`;
      }).join("");
      const settingsIco = icons ? `<span class="ctx-menu-ico" aria-hidden="true">${icons.icon("settings", 14)}</span>` : "";
      const settingsLbl = tr("nav.tabNames.params", "Configurações");
      const isSettingsCur = currentActiveViewId === settingsViewId;
      tabMenu.innerHTML = itemsHtml + `<hr class="ctx-menu-sep">
        <button type="button" class="${isSettingsCur ? "is-current" : ""}" data-ctx-view="${esc(settingsViewId)}" role="menuitem">
          <span class="ctx-menu-item-main">${settingsIco}<span>${esc(settingsLbl)}</span></span>
          ${isSettingsCur ? '<span class="ctx-menu-check" aria-hidden="true"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></span>' : ""}
        </button>`;
      tabMenu.querySelectorAll("[data-ctx-view]").forEach(btn => {
        btn.onclick = () => {
          const vid = btn.dataset.ctxView;
          closeAllCrumbMenus();
          if (!vid) return;
          if (vid === "pro-params" || vid === "params") {
            $("#btnMenuParams")?.click();
          } else {
            const targetTab = document.querySelector(isPro ? `#tabsPro .tab[data-pro-view="${vid}"]` : `#tabs .tab[data-view="${vid}"]`);
            if (targetTab) targetTab.click();
          }
        };
      });
      tabMenu.hidden = false;
      tabBtn.setAttribute("aria-expanded", "true");
      clampMenuToViewport(tabMenu);
      requestAnimationFrame(() => tabMenu.querySelector(".is-current, button")?.focus());
    };
  }

  if (!document.body.dataset.boundCrumbGlobal) {
    document.body.dataset.boundCrumbGlobal = "1";
    document.addEventListener("click", e => {
      if (!e.target.closest(".ctx-crumb-wrap")) closeAllCrumbMenus();
    });
    document.addEventListener("keydown", e => {
      if (e.key === "Escape") closeAllCrumbMenus();
    });
  }
}

/* ---------- COMMAND PALETTE (CTRL+K / CMD+K / /) & ATALHOS GLOBAIS ---------- */
function fuzzyMatchScore(query, target) {
  const q = String(query || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  const t = String(target || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (!q) return 1;
  if (t === q) return 1000;
  const idx = t.indexOf(q);
  if (idx >= 0) return 500 - Math.min(idx, 200);
  // Fuzzy subsequência
  let qi = 0, score = 0, streak = 0;
  for (let i = 0; i < t.length && qi < q.length; i++) {
    if (t[i] === q[qi]) {
      qi++;
      streak++;
      score += 10 + streak * 4;
    } else {
      streak = 0;
    }
  }
  return qi === q.length ? score : 0;
}

function buildCommandPaletteItems(query) {
  const isPro = appMode === "professional";
  const items = [];

  // 1. Ações Rápidas
  const actions = [
    {
      group: "Ações rápidas", ico: "", title: isPro ? "Novo Cartão" : "Novo Evento / Cartão",
      sub: "Criar imediatamente no projeto atual", kbd: "N",
      hay: "novo cartao evento criar adicionar tarefa atividade",
      run: () => $("#btnAdd")?.click()
    },
    {
      group: "Ações rápidas", ico: "", title: isPro ? "Alternar para Modo Pessoal" : "Alternar para Modo Profissional",
      sub: "Trocar espaço de trabalho", kbd: "",
      hay: "alternar modo pessoal profissional pro trocar espaco",
      run: () => setAppMode(isPro ? "personal" : "professional")
    },
    {
      group: "Ações rápidas", ico: isDarkTheme() ? "" : "", title: isDarkTheme() ? "Ativar Modo Dia (Claro)" : "Ativar Modo Noite (Escuro)",
      sub: "Alternar tema claro e escuro", kbd: "",
      hay: "tema dia noite claro escuro dark light",
      run: () => applyTheme(isDarkTheme() ? "light" : "dark")
    },
    {
      group: "Ações rápidas", ico: "", title: "Alternar Posição do Menu",
      sub: "Lateral Esquerda Lateral Direita Barra Superior", kbd: "",
      hay: "posicao menu sidebar barra lateral esquerda direita topo superior layout",
      run: () => cycleNavPosition()
    },
    {
      group: "Ações rápidas", ico: "", title: `Alternar Densidade (${appearancePrefs[appMode]?.density === "compact" ? "Confortável" : "Compacto"})`,
      sub: "Ajustar espaçamento em Gantt, Quadros e Tabelas", kbd: "",
      hay: "densidade compacto confortavel layout espacamento",
      run: () => {
        const cur = appearancePrefs[appMode]?.density === "compact" ? "compact" : "comfortable";
        appearancePrefs[appMode].density = cur === "compact" ? "comfortable" : "compact";
        persistAppearance(appearancePrefs[appMode].density === "compact" ? "Densidade Compacta ativada!" : "Densidade Confortável ativada!");
      }
    },
    {
      group: "Ações rápidas", ico: "", title: "Abrir Configurações & Aparência",
      sub: "White-label, paletas, estilos visuais, logos, menus e integrações", kbd: "",
      hay: "configuracoes parametros aparencia paleta estilo visual tema logo menus white-label",
      run: () => (isPro ? switchProView("pro-params") : switchAppView("params"))
    },
    ...UI_STYLE_PRESETS.map(st => {
      const sName = window.MyPlanI18n?.t ? window.MyPlanI18n.t(st.nameKey, null, st.fallbackName) : st.fallbackName;
      const sDesc = window.MyPlanI18n?.t ? window.MyPlanI18n.t(st.descKey, null, st.fallbackDesc) : st.fallbackDesc;
      const lblPrefix = window.MyPlanI18n?.t ? window.MyPlanI18n.t("appearance.styles.cmdkPrefix", null, "Alterar Estilo Visual:") : "Alterar Estilo Visual:";
      return {
        group: window.MyPlanI18n?.t ? window.MyPlanI18n.t("appearance.styles.cmdkGroup", null, "Estilos Visuais") : "Estilos Visuais",
        ico: "",
        title: `${lblPrefix} ${sName}`,
        sub: sDesc,
        kbd: "",
        hay: `estilo visual theme ui style aparencia ${st.id} ${sName} ${sDesc} bento glass skeuo linear editorial padrao enigma remada nota nordic mist mono atelier`,
        run: () => applyUiStylePreset(st.id)
      };
    })
  ];

  if (!isPro && window.MyPlanJourney?.openModal) {
    items.unshift({
      group: "Ações rápidas",
      ico: "",
      title: "Jornada da Viagem com IA",
      sub: "Resumo visual compartilhável (Stories 9:16 e PDF horizontal, sem valores)",
      kbd: "",
      hay: "jornada viagem ia resumo stories instagram whatsapp pdf compartilhar wrapped",
      run: () => window.MyPlanJourney.openModal({ state, activeTrip, toast })
    });
  }

  // 2. Navegação (Abas + Calendário Anual)
  const navTargets = isPro
    ? [
        { ico: "", title: "Minha Agenda", id: "pro-agenda" },
        { ico: "", title: "Quadro (Kanban)", id: "pro-board" },
        { ico: "", title: "Timeline (Gantt)", id: "pro-gantt" },
        { ico: "", title: "Calendário Anual", id: "pro-gantt", annual: true },
        { ico: "", title: "Mapa", id: "pro-map" },
        { ico: "", title: "Viagens", id: "pro-travels" },
        { ico: "", title: "Controle", id: "pro-control" },
        { ico: "", title: "Documentos", id: "pro-docs" },
        { ico: "", title: "Dashboard", id: "pro-dashboard" },
        { ico: "", title: "Financeiro", id: "pro-finance" },
        { ico: "", title: "Tabela", id: "pro-table" },
        { ico: "", title: "Checklist", id: "pro-checklist" },
        { ico: "", title: "Bizagi Pro", id: "pro-bizagi" },
        { ico: "", title: "Mapa Mental", id: "pro-mindmap" },
        ...(isSuperAdminProMode() ? [{ ico: "", title: "Planejamento QT F-39", id: "pro-qt-f39" }] : [])
      ]
    : [
        { ico: "", title: "Minha Agenda", id: "agenda" },
        { ico: "", title: "Cronograma (Gantt)", id: "gantt" },
        { ico: "", title: "Calendário Anual", id: "gantt", annual: true },
        { ico: "", title: "Mapa", id: "personal-map" },
        { ico: "", title: "Dashboard", id: "dashboard" },
        { ico: "", title: "Financeiro", id: "finance" },
        { ico: "", title: "Dividir Despesas", id: "splitwise" },
        { ico: "", title: "Quadros", id: "personal-board" },
        { ico: "", title: "Tabela", id: "table" },
        { ico: "", title: "Checklist", id: "checklist" }
      ];

  navTargets.forEach(n => {
    items.push({
      group: "Navegar para aba",
      ico: n.ico,
      title: n.title,
      sub: `Ir para ${n.title}`,
      kbd: "",
      hay: `${n.title} aba ir navegar ${n.id}`,
      run: () => {
        if (isPro) switchProView(n.id);
        else switchAppView(n.id);
        if (n.annual) {
          setTimeout(() => {
            document.querySelector(isPro ? '[data-pgmode="annual"]' : '[data-gmode="annual"]')?.click();
          }, 40);
        }
      }
    });
  });

  // 3. Trocar de Projeto / Planejamento
  getAllModeTripsList(appMode).forEach(t => {
    const tName = t.name || t.data?.title || "Sem nome";
    const isCur = activeTrip && t.id === activeTrip.id;
    items.push({
      group: "Projetos & Planejamentos",
      ico: isCur ? "" : "",
      title: tName,
      sub: isCur ? "Projeto ativo atualmente" : "Trocar para este projeto",
      kbd: "",
      hay: `projeto planejamento viagem calendario trocar ${tName}`,
      run: async () => {
        if (!isCur) {
          selectedTripIds = [t.id];
          await refreshTripsAndLoad(t.id);
        }
      }
    });
  });

  // 3.5 Idioma / Change Language (Ctrl+K rápido para os 7 idiomas)
  if (window.MyPlanI18n?.SUPPORTED_LOCALES) {
    const i18n = window.MyPlanI18n;
    const curLang = i18n.getLang();
    const langGroup = i18n.t("cmdk.groupLanguage", null, "Idioma / Language");
    i18n.SUPPORTED_LOCALES.forEach(loc => {
      const isCur = loc.code === curLang;
      items.push({
        group: langGroup,
        ico: "",
        title: `${i18n.t("common.changeLanguage", null, "Change Language")}: ${loc.nativeName}`,
        sub: isCur
          ? `${i18n.t("cmdk.currentBadge", null, "Atual")} · ${loc.fullName}`
          : i18n.t("cmdk.switchLangSub", { code: loc.code }, `${loc.fullName}`),
        kbd: loc.shortCode,
        hay: `idioma language lingua alterar mudar switch change lang ${loc.code} ${loc.nativeName} ${loc.fullName} ${loc.shortCode} portugues english espanol francais italiano deutsch chinese中文`,
        run: async () => {
          await i18n.setLang(loc.code, { persist: true });
          toast(`${i18n.t("common.languageChanged", { name: loc.nativeName })}`);
        }
      });
    });
  }

  // 4. Cartões & Atividades (busca por título, tag, cliente, local, responsável)
  const cards = isPro
    ? (window.MyPlanPro?.getProSortedActivities?.({ includeArchived: true }) || [])
    : (typeof getPersonalAllActivities === "function" ? getPersonalAllActivities({ includeArchived: true }) : (state?.activities || []));
  cards.forEach(c => {
    const tags = Array.isArray(c.tags) ? c.tags.join(" ") : "";
    const meta = [c.columnTitle, c.client, c.location, c.assignee, tags ? `#${tags}` : ""].filter(Boolean).join(" · ");
    items.push({
      group: "Cartões & Atividades",
      ico: c.archived ? "" : "",
      title: c.name || "Sem título",
      sub: meta || (c.start ? fmtBR(c.start) : "Abrir cartão"),
      kbd: "",
      hay: `${c.name || ""} ${tags} ${c.notes || ""} ${c.client || ""} ${c.location || ""} ${c.assignee || ""} ${c.columnTitle || ""}`,
      run: () => {
        if (isPro) window.MyPlanPro?.openProCardModal?.(c.id);
        else window.openModal?.(c.id);
      }
    });
  });

  actions.forEach(a => items.unshift(a));

  const q = String(query || "").trim();
  if (!q) {
    // Sem texto: mostra ações, idioma, abas, projetos e até 6 cartões recentes
    const out = [];
    const counts = {};
    const langGroup = window.MyPlanI18n?.t("cmdk.groupLanguage", null, "Idioma / Language") || "Idioma / Language";
    const limits = { "Ações rápidas": 6, [langGroup]: 3, "Navegar para aba": 8, "Projetos & Planejamentos": 5, "Cartões & Atividades": 6 };
    items.forEach(it => {
      counts[it.group] = (counts[it.group] || 0) + 1;
      if (counts[it.group] <= (limits[it.group] || 6)) out.push(it);
    });
    return out;
  }

  return items
    .map(it => ({ it, score: Math.max(fuzzyMatchScore(q, it.title) * 1.4, fuzzyMatchScore(q, it.hay)) }))
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 28)
    .map(x => x.it);
}

let cmdkState = { items: [], selectedIdx: 0 };

function openCommandPalette(initialQuery = "") {
  const dlg = $("#cmdkDialog");
  const inp = $("#cmdkInput");
  if (!dlg || !inp) return;
  if ($("#appShell")?.hidden) return;
  if (!dlg.open) dlg.showModal();
  inp.value = initialQuery;
  renderCommandPaletteList(initialQuery);
  requestAnimationFrame(() => { inp.focus(); inp.select(); });
}

function renderCommandPaletteList(query) {
  const box = $("#cmdkResults");
  if (!box) return;
  const items = buildCommandPaletteItems(query);
  cmdkState.items = items;
  cmdkState.selectedIdx = 0;

  if (!items.length) {
    box.innerHTML = `<div class="cmdk-empty">Nenhum resultado encontrado para "${esc(query)}".</div>`;
    return;
  }

  let html = "";
  let lastGroup = "";
  items.forEach((it, idx) => {
    if (it.group !== lastGroup) {
      lastGroup = it.group;
      html += `<div class="cmdk-group-title">${esc(it.group)}</div>`;
    }
    html += `<button type="button" class="cmdk-item${idx === 0 ? " is-selected" : ""}" data-cmdk-idx="${idx}" role="option" aria-selected="${idx === 0 ? "true" : "false"}">
      <span class="cmdk-item-ico" aria-hidden="true">${esc(it.ico)}</span>
      <span class="cmdk-item-body">
        <span class="cmdk-item-title">${esc(it.title)}</span>
        ${it.sub ? `<span class="cmdk-item-sub">${esc(it.sub)}</span>` : ""}
      </span>
      ${it.kbd ? `<span class="cmdk-item-kbd">${esc(it.kbd)}</span>` : ""}
    </button>`;
  });
  box.innerHTML = html;

  box.querySelectorAll("[data-cmdk-idx]").forEach(btn => {
    btn.onmouseenter = () => setCmdkSelected(parseInt(btn.dataset.cmdkIdx, 10), false);
    btn.onclick = () => executeCmdkItem(parseInt(btn.dataset.cmdkIdx, 10));
  });
}

function setCmdkSelected(idx, scrollInto = true) {
  const box = $("#cmdkResults");
  if (!box || !cmdkState.items.length) return;
  const max = cmdkState.items.length - 1;
  cmdkState.selectedIdx = ((idx % (max + 1)) + (max + 1)) % (max + 1);
  box.querySelectorAll("[data-cmdk-idx]").forEach(btn => {
    const active = parseInt(btn.dataset.cmdkIdx, 10) === cmdkState.selectedIdx;
    btn.classList.toggle("is-selected", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
    if (active && scrollInto) btn.scrollIntoView({ block: "nearest" });
  });
}

function executeCmdkItem(idx) {
  const item = cmdkState.items[idx];
  const dlg = $("#cmdkDialog");
  if (dlg?.open) dlg.close();
  if (item?.run) item.run();
}

function initCommandPaletteAndShortcuts() {
  if (document.documentElement.dataset.cmdkBound) return;
  document.documentElement.dataset.cmdkBound = "1";

  const dlg = $("#cmdkDialog");
  const inp = $("#cmdkInput");

  // Fallback light-dismiss para navegadores sem <dialog closedby="any"> (ex.: Safari)
  if (!("closedBy" in HTMLDialogElement.prototype)) {
    const isOutside = (e, d) => {
      const r = d.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    document.querySelectorAll('dialog[closedby="any"]').forEach(d => {
      let downOutside = false;
      d.addEventListener("pointerdown", e => { downOutside = isOutside(e, d); });
      d.addEventListener("pointerup", e => { if (downOutside && isOutside(e, d)) d.close(); });
    });
  }

  ["#btnSidebarCmdk", "#ctxBtnCmdk", "#btnCmdkHint"].forEach(sel => {
    const b = $(sel);
    if (b) b.onclick = () => openCommandPalette("");
  });
  if ($("#btnCmdkClose")) $("#btnCmdkClose").onclick = () => dlg?.close();

  if (inp) {
    inp.addEventListener("input", () => renderCommandPaletteList(inp.value));
    inp.addEventListener("keydown", e => {
      if (e.key === "ArrowDown") { e.preventDefault(); setCmdkSelected(cmdkState.selectedIdx + 1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); setCmdkSelected(cmdkState.selectedIdx - 1); }
      else if (e.key === "Enter") { e.preventDefault(); executeCmdkItem(cmdkState.selectedIdx); }
      else if (e.key === "Escape") { e.preventDefault(); dlg?.close(); }
    });
  }

  // Atalhos globais de teclado
  document.addEventListener("keydown", e => {
    if ($("#appShell")?.hidden) return;
    const keyLower = (e.key || "").toLowerCase();

    // Ctrl+K / Cmd+K -> Command Palette
    if ((e.ctrlKey || e.metaKey) && !e.altKey && keyLower === "k") {
      e.preventDefault();
      if (dlg?.open) dlg.close();
      else openCommandPalette("");
      return;
    }

    const active = document.activeElement;
    const isTyping = Boolean(
      active && (
        active.tagName === "INPUT" ||
        active.tagName === "TEXTAREA" ||
        active.tagName === "SELECT" ||
        active.isContentEditable
      )
    );
    const anyOpenDialog = document.querySelector("dialog[open]");

    if (e.key === "Escape") {
      $("#menu")?.classList.remove("open");
      $("#btnMenu")?.setAttribute("aria-expanded", "false");
      if ($("#ctxProjectMenu")) {
        $("#ctxProjectMenu").hidden = true;
        $("#ctxProjectBtn")?.setAttribute("aria-expanded", "false");
      }
      closeAllGanttPopovers?.();
      closeAllUnifiedCalMenus?.();
      return;
    }

    if (isTyping || anyOpenDialog || e.ctrlKey || e.metaKey || e.altKey) return;

    if (e.key === "/") {
      e.preventDefault();
      openCommandPalette("");
    } else if (keyLower === "n") {
      e.preventDefault();
      $("#btnAdd")?.click();
    }
  });
}

function saveModeMenuOrder(mode, orderIds) {
  const m = mode === "professional" ? "professional" : "personal";
  appearancePrefs[m].menuOrder = Array.isArray(orderIds) ? [...orderIds] : [];
  persistAppearance();
  if (m === "professional" && $("#proStartupHost")) renderStartupSettingsPanel($("#proStartupHost"), "professional");
  if (m === "personal" && $("#personalStartupHost")) renderStartupSettingsPanel($("#personalStartupHost"), "personal");
}

function applyTheme(theme) {
  const t = theme === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", t);
  localStorage.setItem(THEME_KEY, t);
  const icon = $("#themeIcon"), authBtn = $("#authThemeBtn");
  if (icon) icon.textContent = t === "dark" ? "" : "";
  if (authBtn) authBtn.textContent = t === "dark" ? "" : "";
  applyCurrentAppearance();
  applyProMinimalIcons();
  if ($("#view-params")?.classList.contains("active")) renderAppearancePanel($("#personalAppearanceHost"), "personal");
  if ($("#view-pro-params")?.classList.contains("active")) renderAppearancePanel($("#proAppearanceHost"), "professional");
  // v105: cores embutidas no HTML (badges de responsável, chips de tipo) são
  // escolhidas por tema. Sem redesenhar, o Modo Dia ficava com tons do Noite e
  // o contraste caía para ~1,3:1. O applyTheme do boot é ignorado.
  if (themeRenderReady) {
    try { renderAll(); } catch (err) { console.warn("applyTheme/renderAll", err); }
  }
}
let themeRenderReady = false;
function isDarkTheme() { return document.documentElement.getAttribute("data-theme") !== "light"; }
function initTheme() {
  loadAppearanceFromLocal();
  applyTheme(localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light");
}

/* ---------- UTILS ---------- */
const parseD = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const fmtISO = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fmtBR = s => s ? (window.MyPlanI18n ? window.MyPlanI18n.formatDate(s) : s.split("-").reverse().join("/")) : "";
const fmtShortBR = s => s ? (window.MyPlanI18n ? window.MyPlanI18n.formatShortDate(s) : `${s.slice(8, 10)}/${s.slice(5, 7)}`) : "";
const days = a => Math.max(1, Math.round((parseD(a.end || a.start) - parseD(a.start)) / DAY) + 1);
const money = v => window.MyPlanI18n ? window.MyPlanI18n.formatMoney(v || 0) : (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const num = (v, d = 0) => window.MyPlanI18n ? window.MyPlanI18n.formatNumber(v || 0, d) : (v || 0).toLocaleString("pt-BR", { maximumFractionDigits: d, minimumFractionDigits: d });
const hm = m => { m = Math.round(m || 0); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`; };
const hmHuman = m => { m = Math.round(m || 0); const h = Math.floor(m / 60), min = m % 60; return min ? `${h}h${String(min).padStart(2, "0")}` : `${h}h`; };
const parseHM = s => {
  if (s == null || s === "") return 0;
  s = String(s).trim();
  if (s.includes(":")) { const [h, m] = s.split(":"); return (+h || 0) * 60 + (+m || 0); }
  return Math.round(parseFloat(s.replace(",", ".")) * 60) || 0;
};
// v218 (A-11): também escapa aspas simples
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const safeCmpIso = (a, b) => String(a || "").localeCompare(String(b || ""));
const isTravelType = t => ["Viagem", "Voo", "Trem", "Ônibus", "Navio"].includes(t);
const isTransitOrShip = t => t === "Trem" || t === "Ônibus" || t === "Navio";
const label = a => isTravelType(a.type) && (a.from || a.to) ? `${a.name} (${a.from || "?"} ➔ ${a.to || "?"})` : a.name;
const sorted = () => {
  const trips = getSelectedTrips();
  if (trips.length <= 1) {
    const tr = trips[0] || activeTrip;
    const acts = tr?.data?.activities || state.activities || [];
    acts.forEach(a => actOriginMap.set(a, {
      tripId: tr?.id || "",
      tripName: tr?.name || state.title,
      role: tr?.role || "owner",
      vehicle: tr?.data?.vehicle || state.vehicle,
      params: tr?.data?.params || state.params,
      tripRef: tr,
      colorIdx: 0
    }));
    return acts.filter(a => a && !a.archived).sort((a, b) => safeCmpIso(a?.start, b?.start) || ((a?.type === "Viagem") - (b?.type === "Viagem")));
  }
  const all = [];
  trips.forEach((tr, idx) => {
    const acts = (tr?.data?.activities || []).filter(a => a && !a.archived);
    acts.forEach(a => {
      actOriginMap.set(a, {
        tripId: tr.id,
        tripName: tr.data?.title || tr.name,
        role: tr.role || "owner",
        vehicle: tr.data?.vehicle || state.vehicle,
        params: tr.data?.params || state.params,
        tripRef: tr,
        colorIdx: idx % MULTI_TRIP_COLORS.length
      });
      all.push(a);
    });
  });
  return all.sort((a, b) => safeCmpIso(a?.start, b?.start) || ((a?.type === "Viagem") - (b?.type === "Viagem")));
};

function toast(m) {
  const t = $("#toast");
  t.textContent = m;
  t.classList.add("show");
  clearTimeout(t._t);
  t._t = setTimeout(() => t.classList.remove("show"), 2600);
}

/* v219 (A-17): ponte oficial de estado para módulos independentes (Estúdio de
   Relatórios e afins). Entrega os cartões ativos (sem arquivados nem Lixeira) já
   no formato que os relatórios esperam, as listas do projeto e a logo. */
function stateBridgeAssigneeNames(a) {
  const out = [];
  (Array.isArray(a?.assigneesList) ? a.assigneesList : []).forEach(it => {
    const n = String((it && typeof it === "object" ? it.name : it) || "").trim();
    if (n && !out.some(x => x.toLowerCase() === n.toLowerCase())) out.push(n);
  });
  if (!out.length && a?.assignee) out.push(String(a.assignee).trim());
  return out.filter(Boolean);
}
function stateBridgeSnapshot() {
  const isPro = appMode === "professional";
  let trips = [];
  try { trips = getSelectedTrips(); } catch { trips = []; }
  const sources = trips.length ? trips.map(tr => ({ trip: tr, data: tr?.data || null })) : [];
  if (!sources.some(s => s.data === state)) sources.unshift({ trip: activeTrip, data: state });
  const proColumns = Array.isArray(state?.columns) && state.columns.length ? state.columns : (window.PRO_DEFAULT_COLUMNS || []);
  const seen = new Set();
  const cards = [];
  sources.forEach(({ trip, data }) => {
    if (!data) return;
    const cols = isPro
      ? (Array.isArray(data.columns) && data.columns.length ? data.columns : proColumns)
      : (Array.isArray(data.personalColumns) ? data.personalColumns : []);
    const colTitle = new Map(cols.map(c => [String(c.id), String(c.title || c.name || "")]));
    (Array.isArray(data.activities) ? data.activities : []).forEach(a => {
      if (!a || !a.id || seen.has(a.id) || a.archived || a.deletedAt) return;
      seen.add(a.id);
      const names = stateBridgeAssigneeNames(a);
      const colId = String((isPro ? a.columnId : (a.personalColId || a.columnId)) || "");
      const listTitle = colTitle.get(colId) || "";
      const done = Boolean(a.completed || a.done);
      cards.push({
        ...a,
        title: String(a.name || a.title || ""),
        stage: listTitle,
        list: listTitle,
        status: done ? "Concluído" : listTitle,
        owner: names.join(", "),
        responsible: names.join(", "),
        assigneesList: Array.isArray(a.assigneesList) ? a.assigneesList : [],
        startDate: a.start || "",
        tripId: trip?.id || activeTrip?.id || "",
        tripName: trip?.name || activeTrip?.name || ""
      });
    });
  });
  const params = { ...(state?.params || {}) };
  if (!params.logoDataUrl && typeof params.customLogo === "string") params.logoDataUrl = params.customLogo;
  return { mode: appMode, cards, activities: cards, proColumns, columns: proColumns, params, tripId: activeTrip?.id || "", tripName: activeTrip?.name || "" };
}
/* v220 (A-25): módulos exclusivos do Super Admin carregados sob demanda. */
function lazyAdminModule(name) {
  const U = window.MyPlanUtils;
  if (!U || typeof U.loadLazyModule !== "function") return Promise.resolve(null);
  return U.loadLazyModule(name).catch(() => null);
}
function ensureQtModules() {
  if (window.MyPlanQtPlanningEngine && window.MyPlanQtF39) return Promise.resolve(true);
  // o motor precisa estar pronto antes da tela F-39
  return lazyAdminModule("qtEngine").then(eng => (eng ? lazyAdminModule("qtF39") : null)).then(Boolean);
}

window.MyPlanStateBridge = {
  getState: stateBridgeSnapshot,
  getRawState: () => state,
  getActiveTrip: () => activeTrip,
  toast: msg => toast(msg)
};
// Alias retrocompatível usado pelo Estúdio de Relatórios
if (!window.FeriasApp) window.FeriasApp = window.MyPlanStateBridge;

function computeAutoStops(driveMinutes) {
  const intervalMin = Math.max(30, (Number(state.params.stopIntervalHours) || 4) * 60);
  const stopDur = Math.max(0, Number(state.params.stopDurationMin ?? 60));
  const stops = driveMinutes > 0 ? Math.floor(driveMinutes / intervalMin) : 0;
  return { stops, stopTime: stops * stopDur };
}

function calc(a, kmLOverride, tripOverride) {
  const meta = !tripOverride ? actOriginMap.get(a) : null;
  const v = tripOverride?.vehicle || meta?.vehicle || state.vehicle;
  const p = tripOverride?.params || meta?.params || state.params;
  const r = { ev: 0, hev: 0, liters: 0, fuel: 0, charge: 0, toll: 0, total: 0, extra: +a.extraCost || 0, tanks: 0, time: 0, isCarpool: false };
  if (a.type !== "Viagem") return r;
  r.time = (+a.drive || 0) + (+a.stopTime || 0);
  if (a.includeRouteCost === false) {
    r.isCarpool = true;
    return r;
  }
  if (!(a.km > 0)) {
    r.toll = +a.toll || 0;
    r.total = r.toll;
    return r;
  }

  const ch = a.charges ?? p.defaultCharges ?? 1;
  const pt = v.powertrain || "PHEV";

  if (pt === "BEV") {
    r.ev = +a.km;
    r.charge = ((r.ev / 100) * (v.bevKwhPer100 || 18)) * (v.kwhPrice || 0);
  } else if (pt === "PHEV") {
    r.ev = Math.min(+a.km, (v.evRange || 0) * ch);
    r.hev = Math.max(0, +a.km - r.ev);
    r.liters = r.hev / (kmLOverride || v.hevKmL || 16);
    r.fuel = r.liters * (v.fuelPrice || 0);
    r.charge = ch * (v.kwhPerCharge || 0) * (v.kwhPrice || 0);
  } else {
    r.hev = +a.km;
    r.liters = r.hev / (kmLOverride || v.hevKmL || 14);
    r.fuel = r.liters * (v.fuelPrice || 0);
  }

  r.toll = +a.toll || 0;
  r.total = r.fuel + r.charge + r.toll;
  r.tanks = v.tank > 0 ? r.liters / v.tank : 0;
  return r;
}

function formatTicketsNote(a) {
  if (!Array.isArray(a.tickets) || !a.tickets.length) return "";
  const valid = a.tickets.filter(t => (Number(t.qty) || 0) > 0 && (Number(t.unitPrice) || 0) > 0);
  if (valid.length <= 1 && (!valid.length || (Number(valid[0].qty) || 1) === 1)) return "";
  const totalQty = valid.reduce((s, t) => s + (Number(t.qty) || 0), 0);
  return `${totalQty} un. (${valid.map(t => `${t.qty}× ${money(t.unitPrice)}`).join(" + ")})`;
}

const COST_CATEGORY_STYLES = {
  Voo: { label: "Passagens Aéreas / Voos", color: "#38bdf8", gradient: "linear-gradient(90deg,#38bdf8,#0284c7)" },
  Trem: { label: "Passagens de Trem", color: "#14b8a6", gradient: "linear-gradient(90deg,#14b8a6,#0284c7)" },
  "Ônibus": { label: "Passagens de Ônibus", color: "#f59e0b", gradient: "linear-gradient(90deg,#f59e0b,#d97706)" },
  Navio: { label: "Cruzeiros / Viagens de Navio", color: "#0891b2", gradient: "linear-gradient(90deg,#0891b2,#1d4ed8)" },
  Viagem_Extra: { label: "Extras em Viagens de Carro", color: "#6366f1", gradient: "linear-gradient(90deg,#6366f1,#22d3ee)" },
  Hospedagem: { label: "Hospedagem", color: "#10b981", gradient: "linear-gradient(90deg,#10b981,#0d9488)" },
  Ingresso: { label: "Ingressos & Tickets", color: "#c084fc", gradient: "linear-gradient(90deg,#8b5cf6,#ec4899)" },
  Evento: { label: "Eventos / Jogos / Shows", color: "#f59e0b", gradient: "linear-gradient(90deg,#f59e0b,#e11d48)" },
  Passeio: { label: "Passeios & Parques", color: "#f472b6", gradient: "linear-gradient(90deg,#f472b6,#9333ea)" },
  Restaurante: { label: "Restaurantes & Lazer", color: "#fb923c", gradient: "linear-gradient(90deg,#fb923c,#dc2626)" },
  "Período": { label: "Estadias / Períodos", color: "#a78bfa", gradient: "linear-gradient(90deg,#7c3aed,#4338ca)" },
  Outro: { label: "Outros Gastos de Atividades", color: "#94a3b8", gradient: "linear-gradient(90deg,#64748b,#475569)" }
};

function computeSingleTripTotals(tripData, kmLOverride, actsOverride = null) {
  const sourceActs = Array.isArray(actsOverride) ? actsOverride : (tripData.activities || []);
  const acts = [...sourceActs].sort((a, b) => safeCmpIso(a?.start, b?.start) || ((a?.type === "Viagem") - (b?.type === "Viagem")));
  const t = {
    km: 0, drive: 0, stopTime: 0, stops: 0, ev: 0, hev: 0, liters: 0,
    fuel: 0, charge: 0, toll: 0, total: 0, tanks: 0, trips: 0,
    flightsCost: 0, lodgingActCost: 0, otherActCost: 0, activitiesExtra: 0,
    lodgingParamCost: 0, lodgingNights: 0, foodCost: 0, otherFixedBudget: 0,
    contingencyCost: 0, grandTotal: 0, totalDays: 0
  };

  const firstDated = acts.find(a => a && a.start);
  if (firstDated) {
    const min = firstDated.start;
    const max = acts.reduce((m, a) => {
      const cand = a?.end || a?.start || "";
      return cand && (!m || cand > m) ? cand : m;
    }, min);
    t.totalDays = days({ start: min, end: max });
  }

  const extraBuckets = {};
  acts.forEach(a => {
    const ex = +a.extraCost || 0;
    t.activitiesExtra += ex;
    if (a.type === "Voo") t.flightsCost += ex;
    else if (a.type === "Hospedagem") t.lodgingActCost += ex;
    else t.otherActCost += ex;

    if (ex > 0) {
      const bKey = a.costCategory || (a.type === "Viagem" ? "Viagem_Extra" : a.type);
      extraBuckets[bKey] = (extraBuckets[bKey] || 0) + ex;
    }

    if (a.type === "Viagem") {
      const c = calc(a, kmLOverride, tripData);
      t.trips++;
      t.km += +a.km || 0;
      t.drive += +a.drive || 0;
      t.stopTime += +a.stopTime || 0;
      t.stops += +a.stops || 0;
      for (const k of ["ev", "hev", "liters", "fuel", "charge", "toll", "total", "tanks"]) t[k] += c[k];
    }
  });

  const p = tripData.params || {};
  const autoNights = Math.max(0, t.totalDays - 1);
  t.lodgingNights = p.lodgingNightsOverride != null && p.lodgingNightsOverride !== "" && Number(p.lodgingNightsOverride) >= 0
    ? Number(p.lodgingNightsOverride)
    : autoNights;
  t.lodgingParamCost = t.lodgingNights * (+p.lodgingPerNight || 0);
  t.foodCost = t.totalDays * Math.max(1, +p.travelers || 1) * (+p.dailyFoodPerPerson || 0);
  t.otherFixedBudget = +p.otherFixedBudget || 0;

  const sub = t.total + t.activitiesExtra + t.lodgingParamCost + t.foodCost + t.otherFixedBudget;
  t.contingencyCost = sub * ((+p.contingencyPct || 0) / 100);
  t.grandTotal = sub + t.contingencyCost;

  const costBreakdown = [];
  if (t.fuel > 0) costBreakdown.push({ id: "fuel", label: "Gasolina / Combustível", value: t.fuel, color: "#fb7185", gradient: "linear-gradient(90deg,#fb7185,#f5b544)" });
  if (t.toll > 0) costBreakdown.push({ id: "toll", label: "Pedágios", value: t.toll, color: "#a78bfa", gradient: "linear-gradient(90deg,#a78bfa,#7c5cff)" });
  if (t.charge > 0) costBreakdown.push({ id: "charge", label: "Recargas EV", value: t.charge, color: "#34d399", gradient: "linear-gradient(90deg,#34d399,#22d3ee)" });

  const combinedLodging = (extraBuckets.Hospedagem || 0) + t.lodgingParamCost;
  if (combinedLodging > 0) {
    costBreakdown.push({ id: "Hospedagem", ...COST_CATEGORY_STYLES.Hospedagem, value: combinedLodging });
    delete extraBuckets.Hospedagem;
  }
  Object.entries(extraBuckets).forEach(([k, val]) => {
    if (val > 0) {
      const st = COST_CATEGORY_STYLES[k] || { label: k, color: "#06b6d4", gradient: "linear-gradient(90deg,#06b6d4,#6366f1)" };
      costBreakdown.push({ id: k, ...st, value: val });
    }
  });
  if (t.foodCost > 0) costBreakdown.push({ id: "food", label: "Alimentação estimada", value: t.foodCost, color: "#fb923c", gradient: "linear-gradient(90deg,#fb923c,#f59e0b)" });
  if (t.otherFixedBudget > 0) costBreakdown.push({ id: "fixed", label: "Outros gastos fixos", value: t.otherFixedBudget, color: "#94a3b8", gradient: "linear-gradient(90deg,#64748b,#94a3b8)" });
  if (t.contingencyCost > 0) costBreakdown.push({ id: "contingency", label: `Reserva (${p.contingencyPct || 0}%)`, value: t.contingencyCost, color: "#f43f5e", gradient: "linear-gradient(90deg,#f43f5e,#fb7185)" });

  costBreakdown.sort((a, b) => b.value - a.value);
  t.costBreakdown = costBreakdown;
  return t;
}

function totals(kmLOverride, filteredListOpt = null) {
  const trips = getSelectedTrips();
  const hasActFilter = Array.isArray(filteredListOpt);
  if (trips.length <= 1) {
    return computeSingleTripTotals(trips[0]?.data || state, kmLOverride, hasActFilter ? filteredListOpt : null);
  }
  const byTrip = new Map();
  if (hasActFilter) {
    trips.forEach(tr => byTrip.set(tr.id, []));
    filteredListOpt.forEach(a => {
      const tid = actOriginMap.get(a)?.tripId;
      if (tid && byTrip.has(tid)) byTrip.get(tid).push(a);
    });
  }
  const merged = {
    km: 0, drive: 0, stopTime: 0, stops: 0, ev: 0, hev: 0, liters: 0,
    fuel: 0, charge: 0, toll: 0, total: 0, tanks: 0, trips: 0,
    flightsCost: 0, lodgingActCost: 0, otherActCost: 0, activitiesExtra: 0,
    lodgingParamCost: 0, lodgingNights: 0, foodCost: 0, otherFixedBudget: 0,
    contingencyCost: 0, grandTotal: 0, totalDays: 0, costBreakdown: []
  };
  const bucketMap = new Map();
  trips.forEach(tr => {
    const actsForTrip = hasActFilter ? (byTrip.get(tr.id) || []) : null;
    if (hasActFilter && actsForTrip.length === 0) return;
    const one = computeSingleTripTotals(tr.data, kmLOverride, actsForTrip);
    for (const k of [
      "km", "drive", "stopTime", "stops", "ev", "hev", "liters",
      "fuel", "charge", "toll", "total", "tanks", "trips",
      "flightsCost", "lodgingActCost", "otherActCost", "activitiesExtra",
      "lodgingParamCost", "lodgingNights", "foodCost", "otherFixedBudget",
      "contingencyCost", "grandTotal", "totalDays"
    ]) {
      merged[k] += one[k] || 0;
    }
    one.costBreakdown.forEach(b => {
      const prev = bucketMap.get(b.id);
      if (prev) prev.value += b.value;
      else bucketMap.set(b.id, { ...b });
    });
  });
  merged.costBreakdown = [...bucketMap.values()].sort((a, b) => b.value - a.value);
  return merged;
}

/* ---------- COMPONENTE COMPARTILHADO MULTI-SELECT & TIPOS ---------- */
const openMultiSelects = new Set();
let multiSelectGlobalBound = false;
function bindMultiSelectGlobalClose() {
  if (multiSelectGlobalBound) return;
  multiSelectGlobalBound = true;
  document.addEventListener("click", () => {
    openMultiSelects.forEach(c => c.close());
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") openMultiSelects.forEach(c => c.close());
  });
}

function createMultiSelect(hostEl, cfg = {}) {
  if (!hostEl) return null;
  bindMultiSelectGlobalClose();
  let items = [];
  let selectedSet = new Set();
  const minSel = cfg.minSelected ?? 0;
  const triggerIdAttr = cfg.triggerId ? ` id="${esc(cfg.triggerId)}"` : "";

  hostEl.innerHTML = `<div class="msel">
    <button type="button" class="msel-trigger"${triggerIdAttr} aria-haspopup="listbox" aria-expanded="false">
      <span class="msel-label"></span>
      <span class="msel-caret" aria-hidden="true">▾</span>
    </button>
    <div class="msel-menu" role="listbox" aria-multiselectable="true" hidden></div>
  </div>`;

  const wrap = hostEl.querySelector(".msel");
  const trigger = hostEl.querySelector(".msel-trigger");
  const labelEl = hostEl.querySelector(".msel-label");
  const menu = hostEl.querySelector(".msel-menu");

  const getOrderedSelected = () => items.filter(it => selectedSet.has(it.id)).map(it => it.id);

  function close() {
    menu.hidden = true;
    wrap.classList.remove("open");
    trigger.setAttribute("aria-expanded", "false");
  }

  function updateTrigger() {
    const sel = items.filter(it => selectedSet.has(it.id));
    const txt = cfg.getLabel ? cfg.getLabel(sel, items) : `${sel.length} selecionados`;
    labelEl.textContent = txt;
    trigger.title = txt;
    const activeMulti = cfg.isHighlighted
      ? cfg.isHighlighted(sel, items)
      : (minSel > 0 ? sel.length > 1 : sel.length < items.length);
    trigger.classList.toggle("is-multi", Boolean(activeMulti));
  }

  function renderMenu() {
    const mt = (k, fb, vars) => (window.MyPlanI18n ? window.MyPlanI18n.t(`msel.${k}`, vars || null, fb) : fb);
    const selCount = items.filter(it => selectedSet.has(it.id)).length;
    const allBtnLabel = cfg.allLabel || mt("all", "Todos");
    const noneBtnLabel = cfg.noneLabel || `✕ ${mt("clear", "Limpar")}`;
    const headActions = minSel === 0
      ? `<div class="msel-head">
           ${cfg.hideAllBtn ? "" : `<button type="button" class="msel-act" data-ms-all>${esc(allBtnLabel)}</button>`}
           <button type="button" class="msel-act" data-ms-none>${esc(noneBtnLabel)}</button>
         </div>`
      : `<div class="msel-head">
           <button type="button" class="msel-act" data-ms-all>${esc(cfg.allLabel || mt("allCount", "Todas ({n})", { n: items.length }))}</button>
           <span class="muted small">${selCount}/${items.length}</span>
         </div>`;

    let lastGroup = null;
    const showOnly = cfg.showOnlyBtn !== false;
    const rowsHtml = items.map(it => {
      let grpHtml = "";
      if (it.group && it.group !== lastGroup) {
        lastGroup = it.group;
        grpHtml = `<div class="msel-group">${esc(it.group)}</div>`;
      }
      const checked = selectedSet.has(it.id) ? "checked" : "";
      const iconNode = it.iconHtml
        ? `<span class="msel-ico"${it.color ? ` style="--t-color:${esc(it.color)}"` : ""}>${it.iconHtml}</span>`
        : (it.icon ? `<span class="msel-ico">${esc(it.icon)}</span>` : "");
      return `${grpHtml}<div class="msel-opt">
        <label class="msel-check">
          <input type="checkbox" value="${esc(it.id)}" ${checked}>
          <span class="msel-txt">${iconNode}<span>${esc(it.label)}</span></span>
        </label>
        ${showOnly ? `<button type="button" class="msel-only" data-ms-only="${esc(it.id)}" title="${esc(mt("onlyTitle", "Selecionar somente este"))}">${esc(mt("only", "Só"))}</button>` : ""}
      </div>`;
    }).join("");

    const createHtml = cfg.allowCreate
      ? `<div class="msel-create-row">
           <input type="text" class="msel-create-input" placeholder="${esc(cfg.createPlaceholder || mt("newTag", "Nova tag..."))}" maxlength="32" autocomplete="off">
           <button type="button" class="msel-create-btn">+ ${esc(mt("create", "Criar"))}</button>
         </div>`
      : "";

    menu.innerHTML = createHtml + headActions + rowsHtml;

    const createInp = menu.querySelector(".msel-create-input");
    const createBtn = menu.querySelector(".msel-create-btn");
    if (createInp && createBtn && typeof cfg.onCreate === "function") {
      const triggerCreate = () => {
        const val = createInp.value.trim();
        if (!val) return;
        const createdId = cfg.onCreate(val, selectedSet);
        createInp.value = "";
        if (createdId) {
          updateTrigger();
          cfg.onChange?.(getOrderedSelected());
        }
        menu.querySelector(".msel-create-input")?.focus();
      };
      createBtn.onclick = e => {
        e.preventDefault();
        e.stopPropagation();
        triggerCreate();
      };
      createInp.onkeydown = e => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.stopPropagation();
          triggerCreate();
        }
      };
    }

    const btnAll = menu.querySelector("[data-ms-all]");
    if (btnAll) {
      btnAll.onclick = e => {
        e.stopPropagation();
        selectedSet = new Set(items.map(it => it.id));
        syncAndEmit();
      };
    }
    const btnNone = menu.querySelector("[data-ms-none]");
    if (btnNone) {
      btnNone.onclick = e => {
        e.stopPropagation();
        selectedSet.clear();
        syncAndEmit();
      };
    }
    menu.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      cb.onchange = () => {
        const id = cb.value;
        if (cb.checked) {
          selectedSet.add(id);
        } else {
          if (selectedSet.size <= minSel) {
            cb.checked = true;
            if (cfg.minError) toast(cfg.minError);
            return;
          }
          selectedSet.delete(id);
        }
        updateCheckboxes();
        updateTrigger();
        cfg.onChange?.(getOrderedSelected());
      };
    });
    menu.querySelectorAll("[data-ms-only]").forEach(btn => {
      btn.onclick = e => {
        e.stopPropagation();
        selectedSet = new Set([btn.dataset.msOnly]);
        syncAndEmit();
        if (cfg.closeOnOnly !== false) close();
      };
    });
  }

  function updateCheckboxes() {
    menu.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      cb.checked = selectedSet.has(cb.value);
    });
  }

  function syncAndEmit() {
    updateCheckboxes();
    updateTrigger();
    cfg.onChange?.(getOrderedSelected());
  }

  trigger.onclick = e => {
    e.stopPropagation();
    const willOpen = menu.hidden;
    openMultiSelects.forEach(c => c.close());
    if (!willOpen) return;
    menu.classList.remove("align-right");
    menu.hidden = false;
    wrap.classList.add("open");
    trigger.setAttribute("aria-expanded", "true");
    const trRect = trigger.getBoundingClientRect();
    const parentDlg = hostEl.closest("dialog");
    const maxRight = parentDlg ? Math.min(window.innerWidth, parentDlg.getBoundingClientRect().right) : window.innerWidth;
    const menuW = Math.max(245, menu.offsetWidth || 245);
    if (trRect.left + menuW > maxRight - 8 && trRect.right - menuW >= 8) {
      menu.classList.add("align-right");
    }
  };
  menu.onclick = e => e.stopPropagation();

  const api = {
    close,
    setOptions(nextItems, nextSelectedIds) {
      items = Array.isArray(nextItems) ? nextItems : [];
      const valid = new Set(items.map(it => it.id));
      selectedSet = new Set((nextSelectedIds || []).filter(id => valid.has(id)));
      if (minSel > 0 && selectedSet.size === 0 && items.length) {
        selectedSet.add(items[0].id);
      }
      renderMenu();
      updateTrigger();
    },
    getSelected: getOrderedSelected,
    selectAll() {
      selectedSet = new Set(items.map(it => it.id));
      syncAndEmit();
    },
    clearAll() {
      selectedSet.clear();
      syncAndEmit();
    },
    setSelected(ids) {
      const valid = new Set(items.map(it => it.id));
      selectedSet = new Set((ids || []).filter(id => valid.has(id)));
      if (minSel > 0 && selectedSet.size === 0 && items.length) {
        selectedSet.add(items[0].id);
      }
      updateCheckboxes();
      updateTrigger();
    }
  };
  openMultiSelects.add(api);
  return api;
}

function normalizeTagName(raw) {
  return String(raw || "").trim().replace(/\s+/g, " ").slice(0, 32);
}

function dedupeTagList(list) {
  const seen = new Set();
  const out = [];
  (Array.isArray(list) ? list : []).forEach(raw => {
    const clean = normalizeTagName(raw);
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  });
  return out;
}

function getStoredCustomTags() {
  try {
    const raw = localStorage.getItem(CUSTOM_TAGS_KEY);
    return raw ? dedupeTagList(JSON.parse(raw)) : [];
  } catch { return []; }
}

function saveStoredCustomTags(tags) {
  try { localStorage.setItem(CUSTOM_TAGS_KEY, JSON.stringify(dedupeTagList(tags))); } catch {}
}

function getAllAvailableTags(extraActs = []) {
  const defaults = appMode === "professional"
    ? (Array.isArray(window.PRO_DEFAULT_TAGS) && window.PRO_DEFAULT_TAGS.length ? window.PRO_DEFAULT_TAGS : ["Desenvolvimento", "Cliente", "Financeiro", "Reunião", "Viagem Corp.", "Entrega"])
    : (Array.isArray(window.DEFAULT_TAGS) && window.DEFAULT_TAGS.length ? window.DEFAULT_TAGS : ["Pessoal", "Profissional", "Férias", "Viagem"]);
  const rawList = [...defaults, ...getStoredCustomTags()];
  if (Array.isArray(state.customTags)) rawList.push(...state.customTags);
  (state.activities || []).forEach(a => { if (Array.isArray(a?.tags)) rawList.push(...a.tags); });
  loadedTripsMap.forEach(tr => {
    if (Array.isArray(tr?.data?.customTags)) rawList.push(...tr.data.customTags);
    (tr?.data?.activities || []).forEach(a => { if (Array.isArray(a?.tags)) rawList.push(...a.tags); });
  });
  (extraActs || []).forEach(a => { if (Array.isArray(a?.tags)) rawList.push(...a.tags); });
  const deduped = dedupeTagList(rawList);
  const defaultLower = new Set(defaults.map(t => t.toLowerCase()));
  const basePart = deduped.filter(t => defaultLower.has(t.toLowerCase()));
  const customPart = deduped
    .filter(t => !defaultLower.has(t.toLowerCase()))
    .sort((a, b) => a.localeCompare(b, "pt-BR"));
  return [...basePart, ...customPart];
}

function registerCustomTag(rawName, extraSelected = []) {
  const clean = normalizeTagName(rawName);
  if (!clean) return "";
  const existing = getAllAvailableTags().find(t => t.toLowerCase() === clean.toLowerCase());
  const canonical = existing || clean;
  if (!existing) {
    const stored = getStoredCustomTags();
    stored.push(canonical);
    saveStoredCustomTags(stored);
    if (!Array.isArray(state.customTags)) state.customTags = [];
    if (!state.customTags.some(t => normalizeTagName(t).toLowerCase() === canonical.toLowerCase())) {
      state.customTags.push(canonical);
    }
    const tgtData = editingTripRef?.data || activeTrip?.data;
    if (tgtData && tgtData !== state) {
      if (!Array.isArray(tgtData.customTags)) tgtData.customTags = [];
      if (!tgtData.customTags.some(t => normalizeTagName(t).toLowerCase() === canonical.toLowerCase())) {
        tgtData.customTags.push(canonical);
      }
    }
  }
  const nextSel = dedupeTagList([...(extraSelected || []), canonical]);
  refreshTagSelectors([], nextSel);
  return canonical;
}

function formatTypesLabel(sel, items) {
  if (!sel.length) return "Nenhum tipo";
  if (sel.length >= items.length) return "Tipos";
  if (sel.length === 1) return `${!sel[0].iconHtml && sel[0].icon ? sel[0].icon + " " : ""}${sel[0].short || sel[0].label}`;
  if (sel.length === 2) return `${sel[0].short || sel[0].label}, ${sel[1].short || sel[1].label}`;
  return `${sel.length} tipos`;
}

function formatTagsFilterLabel(sel) {
  if (!sel.length) return "Tags";
  if (sel.length === 1) return sel[0].short || sel[0].label;
  if (sel.length === 2) return `${sel[0].short || sel[0].label}, ${sel[1].short || sel[1].label}`;
  return `${sel.length} tags`;
}

function formatModalTagsLabel(sel) {
  if (!sel.length) return "Selecionar ou criar tag...";
  if (sel.length === 1) return `${sel[0].label}`;
  if (sel.length === 2) return `${sel[0].label}, ${sel[1].label}`;
  return `${sel.length} tags`;
}

function filterByTypeSet(list, typeSet) {
  const totalTypes = Object.keys(window.ACTIVITY_TYPES || {}).length;
  if (!typeSet || typeSet.size >= totalTypes) return list;
  if (typeSet.size === 0) return [];
  return list.filter(a => typeSet.has(a.type));
}

function filterByTagSet(list, tagSet) {
  if (!tagSet || tagSet.size === 0) return list;
  const targets = new Set([...tagSet].map(t => normalizeTagName(t).toLowerCase()).filter(Boolean));
  if (!targets.size) return list;
  return list.filter(a => Array.isArray(a.tags) && a.tags.some(t => targets.has(normalizeTagName(t).toLowerCase())));
}

function filterByDateRange(list, fromISO, toISO) {
  if (!fromISO && !toISO) return list;
  return list.filter(a => {
    const s = a.start || "";
    const e = a.end || a.start || "";
    if (fromISO && e < fromISO) return false;
    if (toISO && s > toISO) return false;
    return true;
  });
}

function isPersonalFilterActive() {
  const totalTypes = Object.keys(window.ACTIVITY_TYPES || {}).length;
  return (
    ganttFilterTypes.size < totalTypes ||
    ganttFilterTags.size > 0 ||
    Boolean(personalDateFrom || personalDateTo)
  );
}

function applyPersonalFilters(allSorted) {
  return filterByDateRange(filterByTagSet(filterByTypeSet(allSorted, ganttFilterTypes), ganttFilterTags), personalDateFrom, personalDateTo);
}

function syncPersonalFilterUIs(allActsOpt) {
  const allTypes = Object.keys(window.ACTIVITY_TYPES || {});
  const typeItems = Object.values(window.ACTIVITY_TYPES || {}).map(t => ({ id: t.id, label: t.short, short: t.short, icon: t.icon }));
  const tags = getAllAvailableTags(allActsOpt || []);
  const tagItems = tags.map(tag => ({ id: tag, label: tag, short: tag, icon: "" }));

  const selTypes = [...ganttFilterTypes];
  const selTags = [...ganttFilterTags];
  if (ganttTypeMsel) ganttTypeMsel.setSelected(selTypes);
  if (dashTypeMsel) { dashTypeMsel.setOptions(typeItems, selTypes); }
  if (finTypeMsel) { finTypeMsel.setOptions(typeItems, selTypes); }

  if (ganttTagMsel) ganttTagMsel.setOptions(tagItems, selTags);
  if (dashTagMsel) dashTagMsel.setOptions(tagItems, selTags);
  if (finTagMsel) finTagMsel.setOptions(tagItems, selTags);

  [["#ganttDateFrom", "#dashDateFrom", "#finDateFrom"], personalDateFrom].forEach(() => {});
  ["#ganttDateFrom", "#dashDateFrom", "#finDateFrom"].forEach(s => { const el = $(s); if (el && el.value !== personalDateFrom) el.value = personalDateFrom; });
  ["#ganttDateTo", "#dashDateTo", "#finDateTo"].forEach(s => { const el = $(s); if (el && el.value !== personalDateTo) el.value = personalDateTo; });
  const active = isPersonalFilterActive();
  const hasUni = typeof countActivePersonalUnifiedFilters === "function" ? countActivePersonalUnifiedFilters() > 0 : false;
  if (!hasUni && active) {
    ["#btnGanttClearFilters", "#btnDashClearFilters", "#btnFinClearFilters"].forEach(s => {
      const el = $(s);
      if (el) el.hidden = false;
    });
  }
  if (typeof updatePersonalUnifiedFilterBadge === "function") updatePersonalUnifiedFilterBadge();
}

function applyAndRenderPersonalViews() {
  const all = sorted();
  syncPersonalFilterUIs(all);
  const filtered = applyPersonalFilters(all);
  const filtTotals = isPersonalFilterActive() ? totals(undefined, filtered) : totals();
  renderGantt(all);
  renderTimeline(all);
  renderDashboard(filtered, filtTotals);
  renderFinance(filtered, filtTotals);
}

function resetGanttTypeFilter() {
  ganttFilterTypes = new Set(Object.keys(window.ACTIVITY_TYPES || {}));
  ganttFilterTags = new Set();
  personalDateFrom = "";
  personalDateTo = "";
  ganttTypeMsel?.selectAll();
  ganttTagMsel?.clearAll();
  dashTypeMsel?.selectAll();
  dashTagMsel?.clearAll();
  finTypeMsel?.selectAll();
  finTagMsel?.clearAll();
  if (typeof clearPersonalUnifiedFilters === "function") {
    clearPersonalUnifiedFilters(true);
  } else {
    applyAndRenderPersonalViews();
  }
}

function resetTableTypeFilter() {
  tableFilterTypes = new Set(Object.keys(window.ACTIVITY_TYPES || {}));
  tableFilterTags = new Set();
  tableTypeMsel?.selectAll();
  tableTagMsel?.clearAll();
  if ($("#search")) $("#search").value = "";
  if (typeof clearPersonalUnifiedFilters === "function") clearPersonalUnifiedFilters(true);
}

function refreshTagSelectors(extraActs = [], modalSelectedOverride = null) {
  const tags = getAllAvailableTags(extraActs);
  const tagItems = tags.map(tag => ({ id: tag, label: tag, short: tag, icon: "" }));

  const bindTagFilter = (idSel, curRef, setFn) => {
    const el = $(idSel);
    if (!el || curRef) return curRef;
    return createMultiSelect(el, {
      minSelected: 0,
      hideAllBtn: true,
      noneLabel: "✕ Limpar (todas)",
      getLabel: formatTagsFilterLabel,
      isHighlighted: sel => sel.length > 0,
      onChange(ids) {
        ganttFilterTags = new Set(ids);
        applyAndRenderPersonalViews();
      }
    });
  };
  ganttTagMsel = bindTagFilter("#ganttTagFilter", ganttTagMsel);
  dashTagMsel = bindTagFilter("#dashTagFilter", dashTagMsel);
  finTagMsel = bindTagFilter("#finTagFilter", finTagMsel);
  if (ganttTagMsel) ganttTagMsel.setOptions(tagItems, [...ganttFilterTags]);
  if (dashTagMsel) dashTagMsel.setOptions(tagItems, [...ganttFilterTags]);
  if (finTagMsel) finTagMsel.setOptions(tagItems, [...ganttFilterTags]);

  if (!tableTagMsel && $("#filterTag")) {
    tableTagMsel = createMultiSelect($("#filterTag"), {
      minSelected: 0,
      hideAllBtn: true,
      noneLabel: "✕ Limpar (todas)",
      getLabel: formatTagsFilterLabel,
      isHighlighted: sel => sel.length > 0,
      onChange(ids) {
        tableFilterTags = new Set(ids);
        renderTable(sorted(), totals());
      }
    });
  }
  if (tableTagMsel) tableTagMsel.setOptions(tagItems, [...tableFilterTags]);

  if (!modalTagsMsel && $("#modalTagsHost")) {
    modalTagsMsel = createMultiSelect($("#modalTagsHost"), {
      triggerId: "f-tagsTrigger",
      minSelected: 0,
      allLabel: "Todas",
      noneLabel: "✕ Limpar",
      showOnlyBtn: false,
      allowCreate: true,
      createPlaceholder: "Criar nova tag...",
      getLabel: formatModalTagsLabel,
      isHighlighted: sel => sel.length > 0,
      onCreate(raw) {
        const curSel = modalTagsMsel ? modalTagsMsel.getSelected() : modalDraftTags;
        const created = registerCustomTag(raw, curSel);
        if (created) toast(`Tag "${created}" criada!`);
        return created;
      },
      onChange(ids) {
        modalDraftTags = [...ids];
        updateModalPreview();
      }
    });
  }
  if (modalTagsMsel) {
    const sel = modalSelectedOverride !== null
      ? modalSelectedOverride
      : (modalTagsMsel.getSelected().length ? modalTagsMsel.getSelected() : modalDraftTags);
    modalDraftTags = dedupeTagList(sel);
    modalTagsMsel.setOptions(tagItems, modalDraftTags);
  }
}

function populateTypeSelectors() {
  const types = Object.values(window.ACTIVITY_TYPES);
  const fType = $("#f-type");
  if (fType) fType.innerHTML = types.map(t => `<option value="${esc(t.id)}">${esc(t.label)}</option>`).join("");

  const typeItems = types.map(t => ({ id: t.id, label: t.short, short: t.short, icon: t.icon }));
  if (!ganttFilterTypes || !ganttFilterTypes.size) {
    ganttFilterTypes = new Set(types.map(t => t.id));
  }
  if (!tableFilterTypes || !tableFilterTypes.size) {
    tableFilterTypes = new Set(types.map(t => t.id));
  }

  const bindSharedTypeFilter = (sel, mselRef) => {
    const el = $(sel);
    if (!el || mselRef) return mselRef;
    return createMultiSelect(el, {
      minSelected: 0,
      getLabel: formatTypesLabel,
      onChange(ids) {
        ganttFilterTypes = new Set(ids);
        applyAndRenderPersonalViews();
      }
    });
  };
  ganttTypeMsel = bindSharedTypeFilter("#ganttTypeFilter", ganttTypeMsel);
  dashTypeMsel = bindSharedTypeFilter("#dashTypeFilter", dashTypeMsel);
  finTypeMsel = bindSharedTypeFilter("#finTypeFilter", finTypeMsel);
  ganttTypeMsel?.setOptions(typeItems, [...ganttFilterTypes]);
  dashTypeMsel?.setOptions(typeItems, [...ganttFilterTypes]);
  finTypeMsel?.setOptions(typeItems, [...ganttFilterTypes]);

  [["#ganttDateFrom", "from"], ["#dashDateFrom", "from"], ["#finDateFrom", "from"],
   ["#ganttDateTo", "to"], ["#dashDateTo", "to"], ["#finDateTo", "to"]].forEach(([sel, kind]) => {
    const el = $(sel);
    if (el && !el.dataset.boundFilter) {
      el.dataset.boundFilter = "1";
      el.onchange = () => {
        if (kind === "from") personalDateFrom = el.value || "";
        else personalDateTo = el.value || "";
        applyAndRenderPersonalViews();
      };
    }
  });
  ["#btnGanttClearFilters", "#btnDashClearFilters", "#btnFinClearFilters"].forEach(sel => {
    const el = $(sel);
    if (el && !el.dataset.boundFilter) {
      el.dataset.boundFilter = "1";
      el.onclick = resetGanttTypeFilter;
    }
  });

  if (!tableTypeMsel && $("#filterType")) {
    tableTypeMsel = createMultiSelect($("#filterType"), {
      minSelected: 0,
      getLabel: formatTypesLabel,
      onChange(ids) {
        tableFilterTypes = new Set(ids);
        renderTable(sorted(), totals());
      }
    });
  }
  tableTypeMsel?.setOptions(typeItems, [...tableFilterTypes]);

  refreshTagSelectors();
}

/* ---------- RENDER ---------- */
function render(allSortedOpt) {
  applyCurrentAppearance();
  renderExampleBanner();
  if (appMode === "professional" && window.MyPlanPro) {
    window.MyPlanPro.renderAll();
    return;
  }
  const sAll = allSortedOpt || sorted();
  populatePersonalUnifiedFilterOptions(sAll);
  const s = applyPersonalUnifiedFilter(sAll);
  refreshTagSelectors(sAll);
  syncPersonalFilterUIs(s);
  const filtered = applyPersonalFilters(s);
  const t = (isPersonalFilterActive() || countActivePersonalUnifiedFilters() > 0) ? totals(undefined, filtered) : totals();
  renderGantt(s);
  renderTimeline(s);
  renderDashboard(filtered, t);
  renderFinance(filtered, t);
  renderPersonalSplitwise();
  applyPersonalHiddenMenus();
  renderTable(s, totals(undefined, s));
  renderParams();
  renderChecklist();
  if ($("#view-personal-map")?.classList.contains("active")) renderPersonalMap();
  if ($("#view-personal-board")?.classList.contains("active")) renderPersonalBoard();
  if ($("#view-agenda")?.classList.contains("active")) openAgendaView("agenda", true);
}

/* ---------- LINHA FINA DE CIDADES NO GANTT & CRUZAMENTOS ---------- */
const CITY_PALETTE = [
  { darkBg: "rgba(16, 185, 129, 0.22)", darkBd: "rgba(16, 185, 129, 0.55)", darkTxt: "#34d399", lightBg: "rgba(16, 185, 129, 0.14)", lightBd: "rgba(16, 185, 129, 0.45)", lightTxt: "#065f46" },
  { darkBg: "rgba(59, 130, 246, 0.22)", darkBd: "rgba(59, 130, 246, 0.55)", darkTxt: "#60a5fa", lightBg: "rgba(59, 130, 246, 0.14)", lightBd: "rgba(59, 130, 246, 0.45)", lightTxt: "#1e40af" },
  { darkBg: "rgba(245, 158, 11, 0.22)", darkBd: "rgba(245, 158, 11, 0.55)", darkTxt: "#fbbf24", lightBg: "rgba(245, 158, 11, 0.16)", lightBd: "rgba(217, 119, 6, 0.45)", lightTxt: "#92400e" },
  { darkBg: "rgba(236, 72, 153, 0.22)", darkBd: "rgba(236, 72, 153, 0.55)", darkTxt: "#f472b6", lightBg: "rgba(236, 72, 153, 0.13)", lightBd: "rgba(219, 39, 119, 0.42)", lightTxt: "#9d174d" },
  { darkBg: "rgba(139, 92, 246, 0.24)", darkBd: "rgba(139, 92, 246, 0.58)", darkTxt: "#a78bfa", lightBg: "rgba(139, 92, 246, 0.14)", lightBd: "rgba(124, 58, 237, 0.44)", lightTxt: "#5b21b6" },
  { darkBg: "rgba(6, 182, 212, 0.22)", darkBd: "rgba(6, 182, 212, 0.55)", darkTxt: "#22d3ee", lightBg: "rgba(6, 182, 212, 0.14)", lightBd: "rgba(8, 145, 178, 0.45)", lightTxt: "#155e75" },
  { darkBg: "rgba(249, 115, 22, 0.22)", darkBd: "rgba(249, 115, 22, 0.55)", darkTxt: "#fb923c", lightBg: "rgba(249, 115, 22, 0.14)", lightBd: "rgba(234, 88, 12, 0.45)", lightTxt: "#9a3412" },
  { darkBg: "rgba(20, 184, 166, 0.22)", darkBd: "rgba(20, 184, 166, 0.55)", darkTxt: "#2dd4bf", lightBg: "rgba(20, 184, 166, 0.14)", lightBd: "rgba(13, 148, 136, 0.45)", lightTxt: "#115e59" },
  { darkBg: "rgba(239, 68, 68, 0.22)", darkBd: "rgba(239, 68, 68, 0.55)", darkTxt: "#f87171", lightBg: "rgba(239, 68, 68, 0.13)", lightBd: "rgba(220, 38, 38, 0.42)", lightTxt: "#991b1b" },
  { darkBg: "rgba(132, 204, 22, 0.22)", darkBd: "rgba(132, 204, 22, 0.55)", darkTxt: "#a3e635", lightBg: "rgba(132, 204, 22, 0.16)", lightBd: "rgba(101, 163, 13, 0.45)", lightTxt: "#3f6212" }
];

function cleanCityName(raw) {
  let s = String(raw || "").trim();
  if (!s) return "";
  s = s.split(",")[0].trim();
  s = s.replace(/\s*[-–\/]\s*(BR|[A-Z]{2})\s*$/i, "").trim();
  s = s.replace(/\s*\([^)]+\)\s*$/i, "").trim();
  return s;
}

function normCityKey(name) {
  return cleanCityName(name)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function formatCityLabel(cityName, spanDays, dayPx) {
  const clean = cleanCityName(cityName);
  if (!clean) return "";
  const maxPx = spanDays * dayPx - 10;
  if (clean.length * 6.6 <= maxPx) return clean;
  const letters = clean.replace(/[^A-Za-zÀ-ÿ]/g, "");
  const raw = (letters.slice(0, 3) || clean.slice(0, 3)).trim();
  if (!raw) return "";
  return raw[0].toLocaleUpperCase("pt-BR") + raw.slice(1).toLocaleLowerCase("pt-BR");
}

function computeDailyCityTimeline(activitiesList, dateISOs) {
  if (!Array.isArray(activitiesList) || !dateISOs.length) return { dayCities: [], spans: [], colorMap: {} };
  const travelLegs = activitiesList
    .filter(a => a && a.start && (a.from || a.to))
    .slice()
    .sort((a, b) => {
      const ae = a.end || a.start, be = b.end || b.start;
      return safeCmpIso(ae, be) || safeCmpIso(a?.start, b?.start);
    });
  if (!travelLegs.length) return { dayCities: [], spans: [], colorMap: {} };

  // Constrói lista completa de datas do início dos trechos até o fim do grid para saber a cidade correta mesmo antes da 1ª data visível
  const minAll = travelLegs[0].start < dateISOs[0] ? travelLegs[0].start : dateISOs[0];
  const legsByArrival = new Map();
  travelLegs.forEach(a => {
    const arrDate = a.end || a.start;
    if (!legsByArrival.has(arrDate)) legsByArrival.set(arrDate, []);
    legsByArrival.get(arrDate).push(a);
  });

  let currentCity = cleanCityName(travelLegs[0].from) || cleanCityName(travelLegs[0].to);
  const cityByDate = {};
  const maxIso = dateISOs[dateISOs.length - 1] > (travelLegs[travelLegs.length - 1].end || travelLegs[travelLegs.length - 1].start)
    ? dateISOs[dateISOs.length - 1]
    : (travelLegs[travelLegs.length - 1].end || travelLegs[travelLegs.length - 1].start);

  const curDt = parseD(minAll);
  const endDt = parseD(maxIso);
  while (curDt <= endDt) {
    const iso = fmtISO(curDt);
    const legsToday = legsByArrival.get(iso);
    if (legsToday && legsToday.length) {
      const last = legsToday[legsToday.length - 1];
      const nextC = cleanCityName(last.to || last.from);
      if (nextC) currentCity = nextC;
    }
    if (currentCity) cityByDate[iso] = currentCity;
    curDt.setDate(curDt.getDate() + 1);
  }

  // Cor determinística e exclusiva (por viagem) por cidade normalizada
  const colorMap = {};
  const usedSlots = new Set();
  const assignColor = city => {
    const k = normCityKey(city);
    if (!k) return CITY_PALETTE[0];
    if (colorMap[k]) return colorMap[k];
    let hash = 0;
    for (let i = 0; i < k.length; i++) hash = ((hash * 31) + k.charCodeAt(i)) >>> 0;
    let slot = hash % CITY_PALETTE.length;
    for (let probe = 0; probe < CITY_PALETTE.length; probe++) {
      const cand = (slot + probe) % CITY_PALETTE.length;
      if (!usedSlots.has(cand)) { slot = cand; break; }
    }
    usedSlots.add(slot);
    colorMap[k] = CITY_PALETTE[slot];
    return colorMap[k];
  };

  const dayCities = dateISOs.map(iso => {
    const c = cityByDate[iso] || "";
    const k = normCityKey(c);
    if (c) assignColor(c);
    return { iso, city: c, key: k };
  });

  const spans = [];
  dayCities.forEach((dc, idx) => {
    if (!dc.city) return;
    const prev = spans[spans.length - 1];
    if (prev && prev.key === dc.key && prev.startIdx + prev.span === idx) {
      prev.span++;
      prev.endIso = dc.iso;
    } else {
      spans.push({
        startIdx: idx,
        span: 1,
        city: dc.city,
        key: dc.key,
        startIso: dc.iso,
        endIso: dc.iso,
        color: assignColor(dc.city)
      });
    }
  });

  return { dayCities, spans, colorMap };
}

function buildRightSummaryHTML(a, extraBadgeOpt = null) {
  const info = getTypeInfoAny(a);
  const meta = unifiedMetaMap.get(a);
  const attCount = Array.isArray(a.attachments) ? a.attachments.length : 0;
  const attBadge = attCount ? `<span class="g-summary-meta"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48'/></svg> ${attCount}</span>` : "";
  const tktNote = formatTicketsNote(a);
  const actTags = Array.isArray(a.tags) ? a.tags.filter(Boolean) : [];
  const tagsHtml = actTags.length
    ? `<span class="g-summary-tags">${actTags.slice(0, 3).map(tg => `<span class="tag-mini">${esc(tg)}</span>`).join("")}${actTags.length > 3 ? `<span class="tag-mini">+${actTags.length - 3}</span>` : ""}</span>`
    : "";
  const badgeStr = extraBadgeOpt !== null ? extraBadgeOpt : getTripBadgeHTML(a);
  const uAttr = meta ? ` data-umode="${meta.mode}"` : "";

  if (a.type === "Viagem") {
    const c = calc(a);
    const routeTxt = (a.from || a.to) ? `${esc(a.from || "?")} ➔ ${esc(a.to || "?")}` : "";
    const parts = [];
    if (a.km) parts.push(`${num(a.km)} km`);
    if (a.drive) parts.push(hmHuman(a.drive) + (a.stopTime ? ` + ${hmHuman(a.stopTime)}` : ""));
    if (c.isCarpool) parts.push("Carona");
    else if (a.toll) parts.push(`Ped. ${money(a.toll)}`);
    return `
      <div class="g-summary ${info.cls}" data-id="${a.id}"${uAttr}>
        <span class="g-summary-title">${esc(a.name)}</span>
        ${routeTxt ? `<span class="g-summary-meta">${routeTxt}</span>` : ""}
        ${parts.length ? `<span class="g-summary-badge">${parts.join(" · ")}</span>` : ""}
        <span class="g-summary-meta">${c.isCarpool && !c.extra ? "Custo R$ 0" : money(c.total + c.extra)}</span>
        ${badgeStr}
        ${tagsHtml}
        ${attBadge}
      </div>`;
  }

  const d = days(a);
  const metaParts = [];
  if (a.from || a.to) metaParts.push(`${a.from || "?"} ➔ ${a.to || "?"}`);
  if (a.airline) metaParts.push(a.airline);
  if (a.km > 0 && (a.type === "Trem" || a.type === "Ônibus" || a.type === "Navio")) metaParts.push(`${num(a.km)} km`);
  if (a.extraCost > 0) metaParts.push(tktNote ? `${money(a.extraCost)} (${tktNote})` : money(a.extraCost));
  if (a.notes) metaParts.push(a.notes);
  const badgeTxt = d > 1 ? `${d} dias` : fmtShortBR(a.start);

  return `
    <div class="g-summary ${info.cls}" data-id="${a.id}"${uAttr}>
      <span class="g-summary-title">${esc(a.name)}</span>
      <span class="g-summary-badge">${badgeTxt}</span>
      ${badgeStr}
      ${tagsHtml}
      ${metaParts.length ? `<span class="g-summary-meta">${esc(metaParts.join(" · "))}</span>` : ""}
      ${attBadge}
    </div>`;
}

function getIsoWeekInfo(dt) {
  const d = new Date(Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const isoYear = d.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const week = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return { isoYear, week, key: `${isoYear}-W${String(week).padStart(2, "0")}` };
}

function getIsoWeekMonday(dt) {
  const d = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
  const day = d.getDay() || 7;
  d.setDate(d.getDate() - (day - 1));
  d.setHours(0, 0, 0, 0);
  return d;
}

function colorForUnifiedTrip(tripId) {
  const s = String(tripId || "");
  let h = 0;
  for (let i = 0; i < s.length; i++) h = ((h * 33) + s.charCodeAt(i)) >>> 0;
  return UNIFIED_CAL_PALETTE[h % UNIFIED_CAL_PALETTE.length];
}

async function ensureUnifiedTripsLoaded() {
  if (!tripsCache.ownTrips?.length && !tripsCache.sharedTrips?.length) {
    try { tripsCache = await window.FeriasApi.listTrips(); } catch {}
  }
  const allRefs = [...(tripsCache.ownTrips || []), ...(tripsCache.sharedTrips || [])];
  const missingIds = [...new Set(allRefs.map(t => t.id).filter(id => id && !loadedTripsMap.has(id)))];
  if (missingIds.length) {
    await Promise.all(missingIds.map(id => resolveTripRefById(id).catch(() => null)));
  }
  if (activeTrip && !loadedTripsMap.has(activeTrip.id)) {
    activeTrip.data = state;
    loadedTripsMap.set(activeTrip.id, activeTrip);
  }
}

function parseTimeMinutes(hhmm) {
  if (!hhmm || !/^\d{2}:\d{2}/.test(String(hhmm))) return null;
  const [h, m] = String(hhmm).slice(0, 5).split(":").map(Number);
  return (isFinite(h) ? h : 0) * 60 + (isFinite(m) ? m : 0);
}

function detectUnifiedConflicts(items) {
  const buckets = new Map();
  items.forEach((it, idx) => buckets.set(idx, []));
  for (let i = 0; i < items.length; i++) {
    const a = items[i];
    const ma = unifiedMetaMap.get(a);
    if (!a.start || !ma) continue;
    const aEnd = a.end || a.start;
    for (let j = i + 1; j < items.length; j++) {
      const b = items[j];
      const mb = unifiedMetaMap.get(b);
      if (!b.start || !mb || ma.tripId === mb.tripId) continue;
      const bEnd = b.end || b.start;
      if (a.start > bEnd || b.start > aEnd) continue;

      // Se ambos são no mesmo dia e possuem horário explícito, verifica interseção de horário
      if (a.start === aEnd && b.start === bEnd && a.start === b.start) {
        const as = parseTimeMinutes(a.startTime);
        const bs = parseTimeMinutes(b.startTime);
        if (as !== null && bs !== null) {
          const ae = parseTimeMinutes(a.endTime) ?? (as + 60);
          const be = parseTimeMinutes(b.endTime) ?? (bs + 60);
          if (as >= be || bs >= ae) continue;
        }
      }
      const crossMode = ma.mode !== mb.mode;
      buckets.get(i).push({ peer: b, peerMeta: mb, crossMode });
      buckets.get(j).push({ peer: a, peerMeta: ma, crossMode });
    }
  }
  items.forEach((it, idx) => {
    const list = buckets.get(idx) || [];
    if (list.length) {
      const isCrossMode = list.some(x => x.crossMode);
      const preview = list.slice(0, 3).map(x => `${x.peer.name} (${x.peerMeta.tripName})`).join("; ");
      unifiedConflictMap.set(it, {
        count: list.length,
        isCrossMode,
        summary: `Conflito com ${list.length} item(ns): ${preview}${list.length > 3 ? "..." : ""}`
      });
    } else {
      unifiedConflictMap.delete(it);
    }
  });
}

function getUnifiedTripsStorageKey() {
  const uId = window.FeriasApi?.getUser?.()?.id || "local";
  return `myplan-unified-trips-${uId}`;
}

function getAllUnifiedTripEntries() {
  const byId = new Map();
  const exampleIds = new Set();
  const trackExample = t => { if (t?.id && isExampleTrip(t)) exampleIds.add(t.id); };
  (tripsCache.ownTrips || []).forEach(trackExample);
  (tripsCache.sharedTrips || []).forEach(trackExample);
  loadedTripsMap.forEach(trackExample);

  const upsert = (id, patch) => {
    if (!id || exampleIds.has(id)) return;
    const prev = byId.get(id) || {};
    byId.set(id, { ...prev, ...patch, id });
  };
  (tripsCache.ownTrips || []).forEach(t => {
    if (isExampleTrip(t)) return;
    upsert(t.id, {
      name: t.name,
      mode: getTripMode(t),
      role: "owner",
      ownerName: t.ownerName || ""
    });
  });
  (tripsCache.sharedTrips || []).forEach(t => {
    if (isExampleTrip(t)) return;
    const prev = byId.get(t.id);
    if (prev?.role === "owner") return;
    upsert(t.id, {
      name: t.name,
      mode: getTripMode(t),
      role: t.role || "viewer",
      ownerName: t.ownerName || ""
    });
  });
  loadedTripsMap.forEach(tr => {
    if (!tr || !tr.id || isExampleTrip(tr)) return;
    const prev = byId.get(tr.id);
    const r = prev?.role || tr.role || "owner";
    upsert(tr.id, {
      name: tr.data?.title || tr.name || prev?.name || "Agenda",
      mode: getTripMode(tr),
      role: r,
      ownerName: tr.ownerName || prev?.ownerName || ""
    });
  });
  const list = [...byId.values()].map(e => ({
    ...e,
    name: e.name || "Agenda",
    mode: e.mode === "professional" ? "professional" : "personal",
    calColor: colorForUnifiedTrip(e.id)
  }));
  list.sort((a, b) => {
    const aOwned = a.role === "owner" ? 0 : 1;
    const bOwned = b.role === "owner" ? 0 : 1;
    if (aOwned !== bOwned) return aOwned - bOwned;
    if (a.mode !== b.mode) return a.mode === "professional" ? -1 : 1;
    return a.name.localeCompare(b.name, "pt-BR");
  });
  return list;
}

function getUnifiedDefaultTripIds(entries) {
  const owned = entries.filter(e => e.role === "owner").map(e => e.id);
  return owned.length ? owned : entries.map(e => e.id);
}

function ensureUnifiedSelection(entries) {
  const validIds = new Set(entries.map(e => e.id));
  if (unifiedSelectedTripIds === null) {
    let loadedArr = null;
    try {
      const raw = localStorage.getItem(getUnifiedTripsStorageKey());
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) loadedArr = parsed;
      }
    } catch {}
    if (loadedArr !== null) {
      unifiedSelectionCustomized = true;
      const kept = loadedArr.filter(id => validIds.has(id));
      if (kept.length > 0 || loadedArr.length === 0) {
        unifiedSelectedTripIds = new Set(kept);
      } else {
        unifiedSelectionCustomized = false;
        unifiedSelectedTripIds = new Set(getUnifiedDefaultTripIds(entries));
      }
    } else {
      unifiedSelectionCustomized = false;
      unifiedSelectedTripIds = new Set(getUnifiedDefaultTripIds(entries));
    }
  } else if (!unifiedSelectionCustomized) {
    unifiedSelectedTripIds = new Set(getUnifiedDefaultTripIds(entries));
  } else {
    unifiedSelectedTripIds = new Set([...unifiedSelectedTripIds].filter(id => validIds.has(id)));
  }
  return unifiedSelectedTripIds;
}

function saveUnifiedSelection() {
  try {
    localStorage.setItem(getUnifiedTripsStorageKey(), JSON.stringify([...(unifiedSelectedTripIds || [])]));
  } catch {}
}

function buildUnifiedItems() {
  const items = [];
  const entries = getAllUnifiedTripEntries();
  const selectedIds = ensureUnifiedSelection(entries);
  const seenTripIds = new Set();
  const orderedTrips = [];
  const metaIndex = new Map();
  [...(tripsCache.ownTrips || []), ...(tripsCache.sharedTrips || [])].forEach(t => metaIndex.set(t.id, t));

  loadedTripsMap.forEach(tr => {
    if (!tr || isExampleTrip(tr) || seenTripIds.has(tr.id) || !selectedIds.has(tr.id)) return;
    seenTripIds.add(tr.id);
    orderedTrips.push(tr);
  });
  orderedTrips.forEach(tr => {
    const mode = getTripMode(tr);
    const cacheInfo = metaIndex.get(tr.id);
    const calColor = colorForUnifiedTrip(tr.id);
    const tripName = tr.data?.title || tr.name || cacheInfo?.name || "Agenda";
    const ownerName = tr.ownerName || cacheInfo?.ownerName || "";
    const acts = tr.data?.activities || [];
    acts.forEach(a => {
      if (!a || !a.start) return;
      const item = { ...a };
      unifiedMetaMap.set(item, {
        mode,
        tripId: tr.id,
        tripName,
        role: tr.role || cacheInfo?.role || "owner",
        ownerName,
        calColor,
        origRef: a,
        tripRef: tr
      });
      items.push(item);
    });
  });
  items.sort((a, b) => safeCmpIso(a?.start, b?.start) || safeCmpIso(a?.startTime, b?.startTime));
  detectUnifiedConflicts(items);
  return items;
}

function renderUnifiedStatusBar(barEl, allUnified, visibleUnified, onRefresh) {
  if (!barEl) return;
  if (!ganttUnifiedMode) {
    barEl.hidden = true;
    barEl.innerHTML = "";
    if (unifiedCalMenuOpenBarId === barEl.id) unifiedCalMenuOpenBarId = null;
    return;
  }
  const entries = getAllUnifiedTripEntries();
  const activeIds = ensureUnifiedSelection(entries);
  const selCount = activeIds.size;
  const isOpen = unifiedCalMenuOpenBarId === barEl.id;
  const conflictCnt = allUnified.filter(x => unifiedConflictMap.has(x)).length;
  const crossCnt = allUnified.filter(x => unifiedConflictMap.get(x)?.isCrossMode).length;

  const renderGroup = (mode, title) => {
    const grp = entries.filter(e => e.mode === mode);
    if (!grp.length) return "";
    const rowsHtml = grp.map(e => `
      <label class="unified-cal-opt">
        <input type="checkbox" data-unif-trip="${esc(e.id)}" ${activeIds.has(e.id) ? "checked" : ""}>
        <span class="unified-cal-dot" style="background:${e.calColor}"></span>
        <span class="unified-cal-name">${esc(e.name)}</span>
        ${e.role !== "owner" ? `<span class="unified-cal-shared" title="Compartilhada por ${esc(e.ownerName || "outro")}">Compart.</span>` : ""}
      </label>`).join("");
    return `<div class="unified-cal-group"><div class="unified-cal-gtitle">${title}</div>${rowsHtml}</div>`;
  };

  barEl.hidden = false;
  barEl.innerHTML = `
    <div class="unified-bar-left">
      <div class="unified-cal-host">
        <button type="button" class="btn ghost small unified-cal-trigger" data-unif-cal-trig aria-expanded="${isOpen ? "true" : "false"}">
          Agendas (${selCount}/${entries.length}) <span class="msel-caret" aria-hidden="true">▾</span>
        </button>
        <div class="unified-cal-menu" data-unif-cal-menu ${isOpen ? "" : "hidden"}>
          <div class="unified-cal-presets">
            <button type="button" class="btn ghost small" data-unif-preset="mine">Só minhas</button>
            <button type="button" class="btn ghost small" data-unif-preset="all">Todas</button>
            <button type="button" class="btn ghost small" data-unif-preset="none">Limpar</button>
          </div>
          ${renderGroup("professional", "Profissional")}
          ${renderGroup("personal", "Pessoal")}
        </div>
      </div>
      <span class="unified-conflict-pill">${selCount === 0
        ? "Selecione ao menos 1 agenda"
        : (conflictCnt ? `${conflictCnt} em conflito${crossCnt ? ` (${crossCnt} Pessoal×Pro)` : ""}` : "Sem conflitos")}</span>
    </div>
    <div class="inline-actions">
      ${conflictCnt ? `<button type="button" class="btn ghost small" data-unif-conflicts>${ganttConflictsOnly ? "Mostrar todos" : "Só conflitos"}</button>` : ""}
      <button type="button" class="btn ghost small" data-unif-exit>✕ Sair</button>
    </div>`;

  const trig = barEl.querySelector("[data-unif-cal-trig]");
  const menu = barEl.querySelector("[data-unif-cal-menu]");
  if (trig && menu) {
    if (isOpen) positionFloatingMenu(menu, trig);
    trig.onclick = ev => {
      ev.stopPropagation();
      closeAllGanttPopovers();
      const nextOpen = menu.hidden;
      unifiedCalMenuOpenBarId = nextOpen ? barEl.id : null;
      menu.hidden = !nextOpen;
      trig.setAttribute("aria-expanded", nextOpen ? "true" : "false");
      if (nextOpen) positionFloatingMenu(menu, trig);
    };
  }
  barEl.querySelectorAll("[data-unif-trip]").forEach(cb => {
    cb.onchange = () => {
      const id = cb.dataset.unifTrip;
      const cur = new Set(ensureUnifiedSelection(entries));
      if (cb.checked) cur.add(id);
      else cur.delete(id);
      unifiedSelectedTripIds = cur;
      unifiedSelectionCustomized = true;
      saveUnifiedSelection();
      unifiedCalMenuOpenBarId = barEl.id;
      if (cb.checked && !loadedTripsMap.has(id) && window.FeriasApi?.isServer()) {
        resolveTripRefById(id).then(() => onRefresh()).catch(() => {});
      }
      onRefresh();
    };
  });
  barEl.querySelectorAll("[data-unif-preset]").forEach(btn => {
    btn.onclick = ev => {
      ev.stopPropagation();
      const mode = btn.dataset.unifPreset;
      unifiedSelectionCustomized = true;
      if (mode === "mine") unifiedSelectedTripIds = new Set(getUnifiedDefaultTripIds(entries));
      else if (mode === "all") unifiedSelectedTripIds = new Set(entries.map(e => e.id));
      else unifiedSelectedTripIds = new Set();
      saveUnifiedSelection();
      unifiedCalMenuOpenBarId = barEl.id;
      onRefresh();
    };
  });
  const btnOnly = barEl.querySelector("[data-unif-conflicts]");
  if (btnOnly) btnOnly.onclick = () => { ganttConflictsOnly = !ganttConflictsOnly; onRefresh(); };
  const btnEx = barEl.querySelector("[data-unif-exit]");
  if (btnEx) btnEx.onclick = () => toggleUnifiedGanttMode(false);
}

function buildGanttScale(rows, zoomPx, isMobile, opts = {}) {
  // v133: foco "Hoje" — janela fixa [from, to] em vez da faixa dos cartões
  const focusRange = opts?.range && /^\d{4}-\d{2}-\d{2}$/.test(opts.range.from || "") && /^\d{4}-\d{2}-\d{2}$/.test(opts.range.to || "") ? opts.range : null;
  const fitToEvents = Boolean(opts?.fitToEvents) || Boolean(focusRange);
  const isWeekOnly = Number(zoomPx) < 22; // Abaixo de 44% (50px = 100%)
  const todayDt = new Date();
  todayDt.setHours(0, 0, 0, 0);
  const todayISO = fmtISO(todayDt);
  const currentWeekKey = getIsoWeekInfo(todayDt).key;

  const minS = focusRange ? focusRange.from : rows.reduce((m, a) => (a.start && a.start < m ? a.start : m), rows[0].start);
  const maxS = focusRange ? focusRange.to : rows.reduce((m, a) => ((a.end || a.start) > m ? (a.end || a.start) : m), rows[0].end || rows[0].start);

  const formatMonthLabel = (mIdx, year, widthPx) => {
    if (widthPx < 24) return MON_ABBR[mIdx][0];
    if (widthPx < 92) return MON_ABBR[mIdx];
    if (widthPx < 156) return `${MON_ABBR[mIdx]} ${year}`;
    return `${MON_FULL[mIdx]} ${year}`;
  };

  if (isWeekOnly) {
    const dataMinMon = getIsoWeekMonday(parseD(minS));
    const dataMaxMon = getIsoWeekMonday(parseD(maxS));
    const padWeeksBefore = focusRange ? 0 : fitToEvents ? 1 : 0;
    const padWeeksAfter = focusRange ? 0 : fitToEvents ? 1 : 2;
    const paddedMinMon = new Date(dataMinMon.getTime() - padWeeksBefore * 7 * DAY + 3600e3);
    paddedMinMon.setHours(0, 0, 0, 0);
    const dataSpanWeeks = Math.max(3, Math.round((dataMaxMon.getTime() - paddedMinMon.getTime()) / (7 * DAY)) + 1 + padWeeksAfter);
    const colW = Math.max(12, Math.round(Number(zoomPx) * 4.4));

    let minMon = paddedMinMon;
    let weeksCount = dataSpanWeeks;
    if (!fitToEvents && colW <= 28) {
      const refYear = parseD(minS).getFullYear();
      const yearJan4Mon = getIsoWeekMonday(new Date(refYear, 0, 4));
      const totalIsoWeeksInYear = getIsoWeekInfo(new Date(refYear, 11, 28)).week || 52;
      const yearEndMonTs = yearJan4Mon.getTime() + (totalIsoWeeksInYear - 1) * 7 * DAY;
      if (dataMinMon.getTime() >= yearJan4Mon.getTime() && dataMaxMon.getTime() <= yearEndMonTs) {
        minMon = yearJan4Mon;
        weeksCount = Math.max(totalIsoWeeksInYear, Math.min(160, dataSpanWeeks));
      } else {
        weeksCount = Math.max(52, Math.min(160, dataSpanWeeks));
      }
    } else if (!fitToEvents && colW <= 44) {
      weeksCount = Math.max(dataSpanWeeks, Math.min(53, Math.ceil(920 / colW)));
    }
    weeksCount = Math.max(3, Math.min(160, weeksCount));

    const weeks = [];
    const monthSpans = [];
    const colMeta = [];

    for (let i = 0; i < weeksCount; i++) {
      const mon = new Date(minMon.getTime() + i * 7 * DAY + 3600e3);
      mon.setHours(0, 0, 0, 0);
      const sun = new Date(mon.getTime() + 6 * DAY + 3600e3);
      sun.setHours(0, 0, 0, 0);
      const thu = new Date(mon.getTime() + 3 * DAY + 3600e3);
      const wi = getIsoWeekInfo(mon);
      const mKey = `${thu.getFullYear()}-${thu.getMonth()}`;
      const prevM = monthSpans[monthSpans.length - 1];
      let mStart = false;
      if (prevM && prevM.key === mKey) {
        prevM.span++;
      } else {
        mStart = i > 0;
        monthSpans.push({
          key: mKey,
          monthIdx: thu.getMonth(),
          year: thu.getFullYear(),
          label: `${MON_FULL[thu.getMonth()]} ${thu.getFullYear()}`,
          startCol: i + 2,
          span: 1,
          mOdd: monthSpans.length % 2 === 1
        });
      }
      const wOdd = i % 2 === 1;
      const mOdd = (monthSpans.length - 1) % 2 === 1;
      const mondayISO = fmtISO(mon);
      const sundayISO = fmtISO(sun);
      weeks.push({
        idx: i,
        col: i + 2,
        monday: mon,
        sunday: sun,
        mondayISO,
        sundayISO,
        week: wi.week,
        isoYear: wi.isoYear,
        weekLabel: colW < 48 ? String(wi.week) : `${window.MyPlanI18n?.t?.("gantt.weekAbbr", null, "Sem") || "Sem"} ${wi.week}`,
        key: wi.key,
        wOdd,
        mOdd,
        wStart: true,
        mStart,
        isCurrentWeek: wi.key === currentWeekKey
      });
      colMeta.push({ wOdd, mOdd, wStart: true, mStart, we: false, isToday: wi.key === currentWeekKey });
    }

    monthSpans.forEach(ms => {
      const widthPx = ms.span * colW;
      ms.label = formatMonthLabel(ms.monthIdx, ms.year, widthPx);
      ms.isCentered = true;
    });

    return {
      isWeekOnly: true,
      isYearView: colW <= 26,
      colW,
      nCols: weeksCount,
      todayISO,
      headerRows: 2,
      monthSpans,
      weekSpans: weeks,
      dates: weeks,
      dateISOs: weeks.map(w => w.mondayISO),
      colMeta,
      baseTs: minMon.getTime(),
      locateBar(a) {
        const sMon = getIsoWeekMonday(parseD(a.start));
        const eMon = getIsoWeekMonday(parseD(a.end || a.start));
        const off = Math.max(0, Math.round((sMon.getTime() - minMon.getTime()) / (7 * DAY)));
        let endOff = Math.max(off, Math.round((eMon.getTime() - minMon.getTime()) / (7 * DAY)));
        if (focusRange) endOff = Math.min(endOff, weeksCount - 1);
        const span = Math.max(1, endOff - off + 1);
        const minBar = Math.min(24, Math.max(11, colW - 3));
        return { off, span, barW: Math.max(minBar, span * colW - 4), unitDays: 7 };
      }
    };
  }

  const DW = Number(zoomPx);
  const padBefore = focusRange ? 0 : fitToEvents ? 3 : 2;
  const minTs = parseD(minS).getTime() - padBefore * DAY;
  const trailingDays = focusRange ? 1 : fitToEvents ? 4 : (isMobile ? 10 : 14);
  const nCols = Math.max(5, Math.round((parseD(maxS) - minTs) / DAY) + trailingDays);
  const dates = [];
  for (let i = 0; i < nCols; i++) {
    const d = new Date(minTs + i * DAY + 3600e3);
    d.setHours(0, 0, 0, 0);
    dates.push(d);
  }

  const monthSpans = [];
  const weekSpans = [];
  const colMeta = [];
  dates.forEach((d, idx) => {
    const mKey = `${d.getFullYear()}-${d.getMonth()}`;
    const lastM = monthSpans[monthSpans.length - 1];
    let mStart = false;
    if (lastM && lastM.key === mKey) {
      lastM.span++;
    } else {
      mStart = idx > 0;
      monthSpans.push({
        key: mKey,
        monthIdx: d.getMonth(),
        year: d.getFullYear(),
        label: `${MON_FULL[d.getMonth()]} ${d.getFullYear()}`,
        startCol: idx + 2,
        span: 1,
        mOdd: monthSpans.length % 2 === 1
      });
    }
    const wi = getIsoWeekInfo(d);
    const lastW = weekSpans[weekSpans.length - 1];
    let wStart = false;
    if (lastW && lastW.key === wi.key) {
      lastW.span++;
    } else {
      wStart = idx > 0;
      weekSpans.push({
        key: wi.key,
        week: wi.week,
        isoYear: wi.isoYear,
        startCol: idx + 2,
        span: 1,
        wOdd: weekSpans.length % 2 === 1,
        isCurrentWeek: wi.key === currentWeekKey
      });
    }
    const iso = fmtISO(d);
    const we = d.getDay() === 0 || d.getDay() === 6;
    const isToday = iso === todayISO;
    colMeta.push({
      iso,
      we,
      isToday,
      wOdd: (weekSpans.length - 1) % 2 === 1,
      mOdd: (monthSpans.length - 1) % 2 === 1,
      wStart,
      mStart
    });
  });

  monthSpans.forEach(ms => {
    const widthPx = ms.span * DW;
    ms.label = formatMonthLabel(ms.monthIdx, ms.year, widthPx);
    ms.isCentered = widthPx <= 420;
  });
  weekSpans.forEach(ws => {
    const widthPx = ws.span * DW;
    const wkAbbr = window.MyPlanI18n?.t?.("gantt.weekAbbr", null, "Sem") || "Sem";
    ws.weekLabel = widthPx < 48 ? String(ws.week) : `${wkAbbr} ${ws.week}`;
  });

  return {
    isWeekOnly: false,
    isYearView: false,
    colW: DW,
    nCols,
    todayISO,
    headerRows: 3,
    monthSpans,
    weekSpans,
    dates,
    dateISOs: dates.map(d => fmtISO(d)),
    colMeta,
    baseTs: minTs,
    locateBar(a) {
      let off = Math.round((parseD(a.start) - minTs) / DAY);
      let len = days(a);
      if (focusRange) {
        // Recorta a barra à janela do foco (cartões que começam antes ou terminam depois)
        if (off < 0) { len += off; off = 0; }
        len = Math.max(1, Math.min(len, nCols - off));
      }
      return { off, span: len, barW: Math.max(12, len * DW - 6), unitDays: 1 };
    }
  };
}

function getUnifiedFilteredItems(filterByColFn = null) {
  const all = buildUnifiedItems();
  const personalTotal = Object.keys(window.ACTIVITY_TYPES || {}).length;
  const proTotal = Object.keys(window.PRO_ACTIVITY_TYPES || {}).length;
  const personalPartial = ganttFilterTypes.size < personalTotal;
  const filtered = all.filter(it => {
    const meta = unifiedMetaMap.get(it);
    if (!meta) return false;
    if (ganttConflictsOnly && !unifiedConflictMap.has(it)) return false;
    if (appMode === "personal") {
      if (meta.mode === "personal") {
        if (!ganttFilterTypes.has(it.type)) return false;
      } else if (personalPartial && !ganttFilterTypes.has(it.type)) {
        return false;
      }
      if (ganttFilterTags.size > 0 && !(Array.isArray(it.tags) && it.tags.some(tg => ganttFilterTags.has(tg)))) return false;
      if (personalDateFrom && (it.end || it.start) < personalDateFrom) return false;
      if (personalDateTo && it.start > personalDateTo) return false;
    } else if (typeof filterByColFn === "function") {
      if (!filterByColFn(it, meta, proTotal)) return false;
    }
    return true;
  });
  return { allUnified: all, filtered };
}

function getUnifiedBarExtraClasses(a) {
  const meta = unifiedMetaMap.get(a);
  if (!meta) return "";
  const cls = [meta.mode === "professional" ? "unified-pro" : "unified-personal"];
  if (unifiedConflictMap.has(a)) cls.push("has-conflict");
  return " " + cls.join(" ");
}

function getTypeInfoAny(a) {
  const meta = unifiedMetaMap.get(a);
  if (meta?.mode === "professional" && window.MyPlanPro) return window.MyPlanPro.getProTypeInfo(a.type);
  return getTypeInfo(a.type);
}

function renderUnifiedCardSubBadges(a) {
  const meta = unifiedMetaMap.get(a);
  if (!meta) return getTripBadgeHTML(a);
  const modePill = meta.mode === "professional"
    ? `<span class="unified-pill-pro"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='2' y='7' width='20' height='14' rx='2'/><path d='M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16'/></svg> PRO</span>`
    : `<span class="unified-pill-per">PESSOAL</span>`;
  const calBadge = `<span class="cal-color-chip" style="--cal-color:${meta.calColor}" title="${esc(meta.tripName)}">● ${esc(meta.tripName)}</span>`;
  const conf = unifiedConflictMap.get(a);
  const confBadge = conf ? `<span class="unified-conflict-pill" title="${esc(conf.summary)}"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z'/><line x1='12' y1='9' x2='12' y2='13'/><line x1='12' y1='17' x2='12.01' y2='17'/></svg> Conflito</span>` : "";
  return `${modePill} ${calBadge}${confBadge ? " " + confBadge : ""}`;
}

const PERSONAL_ANNUAL_TYPE_COLORS = {
  Viagem: "#2563eb",
  Voo: "#0ea5e9",
  Trem: "#0d9488",
  "Ônibus": "#f59e0b",
  Navio: "#1d4ed8",
  Hospedagem: "#10b981",
  Ingresso: "#8b5cf6",
  Evento: "#e11d48",
  Passeio: "#db2777",
  Restaurante: "#f97316",
  "Período": "#7c3aed",
  Outro: "#64748b"
};

function getPersonalAnnualTypeInfo(typeKey) {
  const dict = window.ACTIVITY_TYPES || {};
  const found = dict[typeKey];
  if (found) {
    return {
      id: found.id,
      short: found.short || found.id,
      color: PERSONAL_ANNUAL_TYPE_COLORS[found.id] || "#2563eb"
    };
  }
  if (window.PRO_ACTIVITY_TYPES && window.PRO_ACTIVITY_TYPES[typeKey]) {
    const p = window.PRO_ACTIVITY_TYPES[typeKey];
    return { id: p.id, short: p.short || p.id, color: p.color || "#4f46e5" };
  }
  const fallbackId = String(typeKey || "Outro");
  return { id: fallbackId, short: fallbackId, color: PERSONAL_ANNUAL_TYPE_COLORS[fallbackId] || "#64748b" };
}

function renderGantt(allSorted) {
  const g = $("#gantt");
  const wrap = $("#ganttWrap");
  const tlWrap = $("#timelineWrap");
  const annualWrap = $("#personalAnnualWrap");
  const trips = getSelectedTrips();
  const multiTrip = trips.length > 1;

  const unifBtn = $("#btnGanttUnified");
  if (unifBtn) unifBtn.setAttribute("aria-pressed", String(ganttUnifiedMode));
  const vBtn = $("#btnGanttViewPop");
  const vLbl = $("#ganttViewPopLabel");
  const vDot = $("#ganttViewUnifDot");
  if (vBtn) vBtn.classList.toggle("has-active", ganttUnifiedMode || ganttMode === "annual");
  if (vLbl) vLbl.textContent = ganttMode === "annual" ? "Calendário Anual" : (ganttMode === "timeline" ? "Timeline" : "Gantt");
  if (vDot) vDot.hidden = !ganttUnifiedMode;
  if ($("#ganttZoomGroup")) $("#ganttZoomGroup").hidden = ganttMode !== "gantt";
  if ($("#btnGanttFitEvents")) {
    $("#btnGanttFitEvents").hidden = ganttMode === "timeline";
    $("#btnGanttFitEvents").setAttribute("aria-pressed", String(Boolean(ganttFitEvents)));
    $("#btnGanttFitEvents").classList.toggle("is-active", Boolean(ganttFitEvents));
    // v133: botão Hoje no Gantt (o Calendário Anual tem o seu próprio na barra dele)
    const todayHost = window.MyPlanProAnnual?.mountTodayButton?.($("#btnGanttFitEvents"), "personal", onPersonalGanttTodayPick);
    if (todayHost) todayHost.hidden = ganttMode !== "gantt";
  }
  if ($("#btnPrintGantt")) $("#btnPrintGantt").hidden = ganttMode === "annual";

  const roleBadge = $("#tripRoleBadge");
  if (roleBadge) {
    if (!ganttUnifiedMode && !multiTrip && activeTrip && activeTrip.role !== "owner") {
      roleBadge.textContent = `Compartilhada (${activeTrip.ownerName || "outro"})`;
      roleBadge.hidden = false;
    } else {
      roleBadge.hidden = true;
    }
  }

  let s;
  if (ganttUnifiedMode) {
    const u = getUnifiedFilteredItems();
    s = u.filtered;
    renderUnifiedStatusBar($("#ganttUnifiedBar"), u.allUnified, u.filtered, () => {
      renderGantt(sorted());
      renderTimeline(sorted());
    });
  } else {
    renderUnifiedStatusBar($("#ganttUnifiedBar"), [], [], null);
    s = applyPersonalFilters(allSorted);
  }
  // v133: foco "Hoje" — só os cartões que cruzam a janela escolhida
  const personalTodayRange = ganttMode === "gantt" ? window.MyPlanProAnnual?.getTodayFocusRange?.("personal") : null;
  if (personalTodayRange) s = s.filter(a => cardTouchesRange(a, personalTodayRange.from, personalTodayRange.to));

  wrap.hidden = ganttMode !== "gantt";
  tlWrap.hidden = ganttMode !== "timeline";
  if (annualWrap) annualWrap.hidden = ganttMode !== "annual";
  updateGanttZoomReadout();
  if (ganttMode === "annual") {
    if (annualWrap && window.MyPlanProAnnual?.render) {
      const puf = typeof personalUnifiedFilter !== "undefined" ? personalUnifiedFilter : {};
      const effFrom = personalDateFrom || puf.dateFrom || "";
      const effTo = personalDateTo || puf.dateTo || "";
      if (!effFrom && !effTo && puf.year && Number.isFinite(Number(puf.year))) {
        window.MyPlanProAnnual.setYear(Number(puf.year), "personal");
      }
      window.MyPlanProAnnual.render({
        scope: "personal",
        container: annualWrap,
        cards: annualCardsWithChecklist(s),
        state,
        projectTitle: activeTrip?.name || state?.title || "Ziza",
        dateFrom: effFrom,
        dateTo: effTo,
        fitEvents: ganttFitEvents,
        allTypes: Object.values(window.ACTIVITY_TYPES || {}),
        getTypeInfo: getPersonalAnnualTypeInfo,
        fmtBR,
        esc,
        onOpenCard: cidRaw => {
          const cid = String(cidRaw || "").startsWith("chk::") ? String(cidRaw).split("::")[1] : cidRaw;
          const hit = (s || []).find(x => x && x.id === cid);
          if (hit && hit._unifiedMode === "professional" && window.MyPlanPro) {
            window.MyPlanPro.openProCardModal(cid);
          } else {
            openModal(cid);
          }
        },
        onCreateAtDate: (isoDate, laneTypeId) => {
          openModal({ start: isoDate, end: isoDate, type: laneTypeId || undefined });
        },
        onToggleFitEvents: nextVal => {
          ganttFitEvents = Boolean(nextVal);
          renderGantt(sorted());
        },
        onSavePrefs: msg => save(msg),
        toast
      });
    }
    return;
  }
  if (ganttMode !== "gantt") return;

  const isWeekOnly = ganttZoom < 22;
  g.classList.toggle("slim-rail", ganttSlimRail);
  g.classList.toggle("zoom-week-only", isWeekOnly);
  g.classList.toggle("zoom-compact", !isWeekOnly && ganttZoom <= 24);
  g.classList.toggle("zoom-micro", !isWeekOnly && ganttZoom <= 18);

  if (!s.length) {
    g.style.gridTemplateColumns = "1fr";
    const unifEmpty = ganttUnifiedMode && ensureUnifiedSelection(getAllUnifiedTripEntries()).size === 0;
    if (unifEmpty) {
      g.innerHTML = `<div style="padding:28px;text-align:center">
        <p class="muted">Nenhuma agenda selecionada na Agenda Completa. Marque 1 ou mais agendas em <b>Agendas</b> acima.</p>
      </div>`;
    } else if (allSorted.length > 0 || ganttUnifiedMode) {
      g.innerHTML = `<div style="padding:28px;text-align:center">
        <p class="muted">Nenhuma atividade corresponde aos filtros selecionados.</p>
        <button type="button" class="btn primary" id="btnGanttResetFilter"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='3' y='3' width='18' height='18' rx='2'/><path d='m9 12 2 2 4-4'/></svg> Limpar filtros</button>
      </div>`;
      const rst = $("#btnGanttResetFilter");
      if (rst) rst.onclick = () => { ganttConflictsOnly = false; resetGanttTypeFilter(); };
    } else {
      g.innerHTML = `<div style="padding:28px;text-align:center">
        <p class="muted">Nenhuma atividade cadastrada ainda nesta viagem.</p>
        <button type="button" class="btn primary" onclick="openModal()"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M12 5v14'/><path d='M5 12h14'/></svg> Adicionar primeira atividade</button>
      </div>`;
    }
    return;
  }

  const scale = buildGanttScale(ganttScaleRows(s), ganttZoom, window.innerWidth < 720, { fitToEvents: ganttFitEvents, range: personalTodayRange });
  const DW = scale.colW;
  const n = scale.nCols;
  const nameW = ganttSlimRail ? 54 : (window.innerWidth < 720 ? 156 : (scale.isYearView && DW <= 18 ? 205 : 265));
  const todayISO = scale.todayISO;

  g.classList.toggle("zoom-year", Boolean(scale.isYearView));
  g.style.gridTemplateColumns = `${nameW}px repeat(${n}, ${DW}px)`;
  g.style.setProperty("--gantt-name-w", `${nameW}px`);
  g.style.setProperty("--gantt-col-w", `${DW}px`);
  g.dataset.unitDays = scale.isWeekOnly ? "7" : "1";
  g.dataset.colW = String(DW);

  let h = `<div class="g-corner">
    ${ganttSlimRail ? "" : `<span>${ganttUnifiedMode ? "Agenda Completa" : "Atividades"}</span>`}
    <button type="button" class="g-focus-btn${ganttSlimRail ? " g-focus-only" : ""}" id="btnGanttSlim" title="${ganttSlimRail ? "Expandir nomes das atividades" : "Retrair colunas de nome"}" aria-label="${ganttSlimRail ? "Expandir nomes das atividades" : "Retrair colunas de nome"}">${ganttSlimRail ? "⤢" : "⤡"}</button>
  </div>`;

  scale.monthSpans.forEach(ms => {
    h += `<div class="g-month-head ${ms.mOdd ? "m-odd" : "m-even"}${ms.isCentered ? " is-centered" : ""}" style="grid-column:${ms.startCol} / span ${ms.span};grid-row:1"><span class="g-month-label">${ms.label}</span></div>`;
  });

  if (scale.isWeekOnly) {
    scale.weekSpans.forEach(ws => {
      const wkTip = window.MyPlanI18n?.t?.("gantt.weekRange", { week: ws.week, start: fmtShortBR(ws.mondayISO), end: fmtShortBR(ws.sundayISO) }, `Semana ${ws.week} (${fmtShortBR(ws.mondayISO)}–${fmtShortBR(ws.sundayISO)})`) || `Semana ${ws.week}`;
      h += `<div class="g-week-head ${ws.wOdd ? "w-odd" : "w-even"} ${ws.isCurrentWeek ? "today" : ""}" style="grid-column:${ws.col};grid-row:2" data-date="${ws.mondayISO}" data-end-date="${ws.sundayISO}" title="${esc(wkTip)}">${ws.weekLabel}</div>`;
    });
  } else {
    scale.weekSpans.forEach(ws => {
      const wkTip = window.MyPlanI18n?.t?.("gantt.weekOfYear", { week: ws.week, year: ws.isoYear }, `Semana ${ws.week} de ${ws.isoYear}`) || `Semana ${ws.week}`;
      h += `<div class="g-week-head ${ws.wOdd ? "w-odd" : "w-even"} ${ws.isCurrentWeek ? "today" : ""}" style="grid-column:${ws.startCol} / span ${ws.span};grid-row:2" title="${esc(wkTip)}">${ws.weekLabel}</div>`;
    });
    const numStep = DW <= 24 ? 2 : 1;
    scale.dates.forEach((d, i) => {
      const cm = scale.colMeta[i];
      const hideNum = numStep > 1 && d.getDate() !== 1 && (i % numStep !== 0);
      h += `<div class="g-head ${cm.we ? "weekend" : ""} ${cm.wOdd ? "w-odd" : "w-even"} ${cm.mOdd ? "m-odd" : "m-even"} ${cm.wStart ? "w-start" : ""} ${cm.mStart ? "m-start" : ""} ${cm.isToday ? "today" : ""}${hideNum ? " day-hide-num" : ""}" style="grid-column:${i + 2};grid-row:3" data-date="${cm.iso}">
        <span>${WD[d.getDay()][0]}</span><b>${d.getDate()}</b>
      </div>`;
    });
  }

  const cityTrack = (!scale.isWeekOnly && !ganttUnifiedMode && !multiTrip)
    ? computeDailyCityTimeline(state.activities || [], scale.dateISOs)
    : { spans: [] };
  const hasCityRow = !scale.isWeekOnly && !ganttUnifiedMode && !multiTrip && cityTrack.spans.length > 0;
  if (hasCityRow) {
    const dark = isDarkTheme();
    h += `<div class="g-city-corner" style="grid-column:1;grid-row:4" title="Cidade em cada dia">${ganttSlimRail ? "" : "Cidade"}</div>`;
    cityTrack.spans.forEach(sp => {
      const col = sp.color;
      const bg = dark ? col.darkBg : col.lightBg;
      const bd = dark ? col.darkBd : col.lightBd;
      const txtCol = dark ? col.darkTxt : col.lightTxt;
      const shortTxt = formatCityLabel(sp.city, sp.span, DW);
      const tip = `${sp.city}: ${fmtBR(sp.startIso)}${sp.endIso !== sp.startIso ? ` a ${fmtBR(sp.endIso)}` : ""}`;
      h += `<div class="g-city-span" style="grid-column:${sp.startIdx + 2} / span ${sp.span};grid-row:4" title="${esc(tip)}">
        <span class="g-city-pill" style="background:${bg};border-color:${bd};color:${txtCol}">${esc(shortTxt)}</span>
      </div>`;
    });
  }

  const baseRow = (scale.isWeekOnly ? 3 : 4) + (hasCityRow ? 1 : 0);
  h += buildGanttColumnLayer(scale, n, baseRow, s.length, iso => `Clique para criar evento em ${fmtBR(iso)}`);
  s.forEach((a, rowIdx) => {
    const meta = unifiedMetaMap.get(a);
    const info = getTypeInfoAny(a);
    const row = rowIdx + baseRow;
    const altCls = rowIdx % 2 ? "alt" : "";
    const conf = unifiedConflictMap.get(a);
    const isProRow = meta?.mode === "professional";
    const rowDone = isProRow && Boolean(a.completed || Number(a.progress) >= 100 || a.columnId === "done" || (meta?.tripRef?.data?.params?.doneColumnId && a.columnId === meta.tripRef.data.params.doneColumnId));
    const typeColAttr = info.isCustom && info.color ? `--t-color:${esc(info.color)};` : "";
    const rowStyleExtra = `${meta ? `--cal-color:${meta.calColor};` : ""}${typeColAttr}`;
    const subLeft = isProRow
      ? `${fmtShortBR(a.start)}${a.startTime ? ` ${a.startTime}` : ""}${days(a) > 1 ? ` · ${days(a)}d` : ""}`
      : (isTravelType(a.type) && (a.from || a.to)
        ? `${a.from || "?"} ➔ ${a.to || "?"}`
        : `${fmtShortBR(a.start)}${days(a) > 1 ? ` · ${days(a)}d` : ""}`);

    const doneBtnHtml = isProRow
      ? `<button type="button" class="g-done-btn${rowDone ? " is-done" : ""}" data-gantt-done="${esc(a.id)}" title="${rowDone ? "Reabrir tarefa" : "Marcar como concluída"}" aria-label="${rowDone ? "Reabrir tarefa" : "Marcar como concluída"}"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></button>`
      : "";

    h += `<div class="g-name ${altCls}${meta ? " is-unified-row" : ""}${rowDone ? " is-done" : ""}" style="grid-column:1;grid-row:${row};${rowStyleExtra}" data-id="${esc(a.id)}" data-umode="${meta ? meta.mode : "personal"}" title="${esc(conf ? `${label(a)} — ${conf.summary}` : label(a))}">
      ${doneBtnHtml}
      <span class="g-type-dot ${info.cls}">${info.icon}</span>
      <div class="g-name-txt">
        <div class="g-name-title">${esc(a.name)}${conf ? " " : ""}</div>
        <div class="g-name-sub">${esc(subLeft)} ${meta ? renderUnifiedCardSubBadges(a) : getTripBadgeHTML(a)}</div>
      </div>
    </div>`;

    const itemsOnly = isItemsOnlyCard(a);
    const pos = itemsOnly ? { off: -1, barW: 0 } : scale.locateBar(a);
    h += buildGanttRowBand(n, row, altCls);
    {
      const i = pos.off;
      let inner = "";
      if (i >= 0 && i < n) {
        const lenDays = days(a);
        const insideTxt = (scale.isWeekOnly || (DW <= 20 && lenDays === 1))
          ? `${info.icon}`
          : (lenDays > 1 ? `${info.icon} ${lenDays}d` : info.icon);
        const resizeHandle = (!scale.isWeekOnly && (lenDays > 1 || a.type === "Período" || a.type === "Hospedagem" || isProRow)) || scale.isWeekOnly
          ? `<span class="g-resize" data-resize="${esc(a.id)}" title="Arraste para alterar duração"></span>` : "";
        const unifCls = getUnifiedBarExtraClasses(a);
        const progBar = (isProRow && Number(a.progress) > 0)
          ? `<span class="g-bar-prog" style="width:${Number(a.progress)}%"></span>` : "";
        const summaryHtml = isProRow && window.MyPlanPro?.buildProSummaryHTML
          ? window.MyPlanPro.buildProSummaryHTML(a, renderUnifiedCardSubBadges(a))
          : buildRightSummaryHTML(a, meta ? renderUnifiedCardSubBadges(a) : null);

        inner = `
          <div class="g-event-wrap" style="left:3px">
            <div class="g-bar ${info.cls} ${lenDays === 1 && !scale.isWeekOnly ? "single-day" : ""}${unifCls}${rowDone ? " is-done" : ""}" data-id="${esc(a.id)}" data-umode="${meta ? meta.mode : "personal"}" style="width:${pos.barW}px;${typeColAttr}" title="${esc(conf ? conf.summary : a.name)}">
              ${progBar}<span>${insideTxt}</span>${resizeHandle}
            </div>
            ${summaryHtml}
          </div>`;
        h += `<div class="g-barcell" style="grid-column:${i + 2};grid-row:${row}">${inner}</div>`;
      }
    }
    h += buildChecklistMarksHTML(a, scale, n, row, meta ? meta.mode : "personal", itemsOnly);
  });

  g.innerHTML = h;
  bindChecklistMarks(g);
  bindGanttEmptyCellClick(g, wrap, iso => openModal({ start: iso, end: iso }));
  const slimBtn = $("#btnGanttSlim");
  if (slimBtn) {
    slimBtn.onclick = () => {
      ganttSlimRail = !ganttSlimRail;
      renderGantt(sorted());
    };
  }
  const openTargetItem = el => {
    const id = el.dataset.id;
    const uMode = el.dataset.umode;
    if (uMode === "professional" && window.MyPlanPro) window.MyPlanPro.openProCardModal(id);
    else openModal(id);
  };
  g.querySelectorAll("[data-gantt-done]").forEach(btn => {
    btn.onclick = ev => {
      ev.stopPropagation();
      window.MyPlanPro?.toggleProCardDone?.(btn.dataset.ganttDone);
    };
  });
  g.querySelectorAll(".g-name[data-id], .g-summary[data-id]").forEach(el => {
    el.onclick = ev => {
      if (ev.target.closest("[data-gantt-done]")) return;
      openTargetItem(el);
    };
  });
  g.querySelectorAll(".g-bar").forEach(bindDrag);
  g.querySelectorAll(".g-resize").forEach(bindResize);
}

function bindDrag(bar) {
  bar.onpointerdown = e => {
    if (e.target.closest("[data-resize]")) return;
    const openTarget = () => {
      if (bar.dataset.umode === "professional" && window.MyPlanPro) window.MyPlanPro.openProCardModal(bar.dataset.id);
      else openModal(bar.dataset.id);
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
    const colW = Number(gridEl?.dataset.colW) || ganttZoom;
    const unitDays = Number(gridEl?.dataset.unitDays) || 1;
    const x0 = e.clientX;
    let dCols = 0;
    const tip = document.createElement("div");
    tip.className = "drag-tip";
    const ctx = findActivityContext(bar.dataset.id);
    const a = ctx?.activity;
    if (!a) return;

    bar.onpointermove = ev => {
      const dx = ev.clientX - x0;
      dCols = Math.round(dx / colW);
      const dd = dCols * unitDays;
      if (Math.abs(dx) > 4) {
        bar.classList.add("dragging");
        wrap.style.transform = `translateX(${dCols * colW}px)`;
        const ns = fmtISO(new Date(parseD(a.start).getTime() + dd * DAY + 3600e3));
        tip.textContent = `${fmtShortBR(ns)} (${dd > 0 ? "+" : ""}${dd}d)`;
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
      if (ctx.trip?.role === "viewer") return toast("Planejamento compartilhado somente para visualização.");
      a.start = fmtISO(new Date(parseD(a.start).getTime() + dd * DAY + 3600e3));
      a.end = fmtISO(new Date(parseD(a.end || a.start).getTime() + dd * DAY + 3600e3));
      saveTripRecord(ctx.trip, `${a.name} movido ${dd > 0 ? "+" : ""}${dd} dia(s)`);
    };
  };
}

function bindResize(handle) {
  handle.onpointerdown = e => {
    if (e.pointerType === "touch") return;
    e.stopPropagation();
    e.preventDefault();
    handle.setPointerCapture(e.pointerId);
    const bar = handle.closest(".g-bar");
    const gridEl = bar.closest(".gantt");
    const colW = Number(gridEl?.dataset.colW) || ganttZoom;
    const unitDays = Number(gridEl?.dataset.unitDays) || 1;
    const ctx = findActivityContext(handle.dataset.resize);
    const a = ctx?.activity;
    if (!a) return;
    const x0 = e.clientX;
    const origLen = days(a);
    let dd = 0;

    handle.onpointermove = ev => {
      dd = Math.round((ev.clientX - x0) / colW) * unitDays;
      const newLen = Math.max(1, origLen + dd);
      const pxW = unitDays === 7 ? Math.max(24, Math.ceil(newLen / 7) * colW - 6) : Math.max(28, newLen * colW - 6);
      bar.style.width = `${pxW}px`;
    };
    handle.onpointerup = () => {
      handle.onpointermove = handle.onpointerup = null;
      const newLen = Math.max(1, origLen + dd);
      if (newLen === origLen) return;
      if (ctx.trip?.role === "viewer") {
        return render();
      }
      a.end = fmtISO(new Date(parseD(a.start).getTime() + (newLen - 1) * DAY + 3600e3));
      saveTripRecord(ctx.trip, `${a.name}: duração ajustada para ${newLen} dia(s)`);
    };
  };
}

function renderTimeline(allSorted) {
  const tl = $("#timelineWrap");
  if (ganttMode !== "timeline") return;
  let s;
  if (ganttUnifiedMode) {
    const u = getUnifiedFilteredItems();
    s = u.filtered;
    renderUnifiedStatusBar($("#ganttUnifiedBar"), u.allUnified, u.filtered, () => {
      renderGantt(sorted());
      renderTimeline(sorted());
    });
  } else {
    renderUnifiedStatusBar($("#ganttUnifiedBar"), [], [], null);
    s = applyPersonalFilters(allSorted);
  }
  if (!s.length) {
    const unifEmpty = ganttUnifiedMode && ensureUnifiedSelection(getAllUnifiedTripEntries()).size === 0;
    tl.innerHTML = unifEmpty
      ? `<p class="muted">Nenhuma agenda selecionada na Agenda Completa. Marque 1 ou mais agendas em <b>Agendas</b> acima.</p>`
      : (allSorted.length > 0 || ganttUnifiedMode
        ? `<p class="muted">Nenhuma atividade corresponde aos filtros selecionados. <button type="button" class="link-btn" id="btnTlResetFilter">Limpar filtros</button></p>`
        : `<p class="muted">Nenhuma atividade encontrada.</p>`);
    const rst = $("#btnTlResetFilter");
    if (rst) rst.onclick = () => { ganttConflictsOnly = false; resetGanttTypeFilter(); };
    return;
  }
  const monthHeads = window.MyPlanUtils?.withTimelineMonthHeads
    || ((list, _g, fn) => list.map(fn).join(""));
  tl.innerHTML = monthHeads(s, a => parseD(a.start), a => {
    const metaInfo = unifiedMetaMap.get(a);
    const info = getTypeInfoAny(a);
    const d = parseD(a.start);
    const attCount = Array.isArray(a.attachments) ? a.attachments.length : 0;
    const conf = unifiedConflictMap.get(a);
    let meta = "";
    if (metaInfo?.mode === "professional") {
      meta = `${days(a)} dia(s)${a.startTime ? ` · ${a.startTime}` : ""}${a.client ? ` · Cliente: ${a.client}` : ""}${a.location ? ` · ${a.location}` : ""}${a.notes ? ` · ${a.notes}` : ""}`;
    } else {
      const c = calc(a);
      const tktNote = formatTicketsNote(a);
      meta = a.type === "Viagem"
        ? `${a.from || "?"} ➔ ${a.to || "?"} · ${num(a.km)} km · ${hmHuman(a.drive)}${a.stopTime ? ` (+${hmHuman(a.stopTime)} par.)` : ""} · ${c.isCarpool ? "Carona (s/ custo carro)" : `Ped. ${money(a.toll)}`} · Total ${money(c.total + c.extra)}`
        : `${days(a)} dia(s)${a.from || a.to ? ` · ${a.from || "?"} ➔ ${a.to || "?"}` : ""}${a.extraCost ? ` · ${money(a.extraCost)}${tktNote ? ` (${tktNote})` : ""}` : ""}${a.notes ? ` · ${a.notes}` : ""}`;
    }
    return `
      <div class="tl-item ${info.cls}${conf ? " has-conflict" : ""}" style="${metaInfo ? `border-left-color:${metaInfo.calColor}` : ""}" data-id="${esc(a.id)}" data-umode="${metaInfo ? metaInfo.mode : "personal"}">
        <div class="date-badge"><b>${d.getDate()}</b>${MON[d.getMonth()]}</div>
        <div class="tl-body">
          <div class="tl-top">
            <span class="tl-title">${info.icon} ${esc(a.name)} ${metaInfo ? renderUnifiedCardSubBadges(a) : getTripBadgeHTML(a)} ${attCount ? `<small class="muted"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48'/></svg> ${attCount}</small>` : ""}</span>
            <span class="chip ${info.cls}">${esc(info.short)}</span>
          </div>
          <div class="tl-meta">${WD[d.getDay()]} · ${fmtBR(a.start)}${days(a) > 1 ? ` até ${fmtBR(a.end)}` : ""}${conf ? ` · ${conf.summary}` : ""}</div>
          <div class="tl-meta">${esc(meta)}</div>
          ${buildChecklistTimelineHTML(a)}
        </div>
      </div>`;
  });
  tl.querySelectorAll(".tl-item[data-id]").forEach(el => {
    el.onclick = () => {
      if (el.dataset.umode === "professional" && window.MyPlanPro) window.MyPlanPro.openProCardModal(el.dataset.id);
      else openModal(el.dataset.id);
    };
  });
}

/* ---------- DASHBOARD ---------- */
function renderDashboard(s, t) {
  const avg = t.liters ? t.km / t.liters : 0;
  const perPerson = t.grandTotal / Math.max(1, +state.params.travelers || 1);
  const doneChk = state.checklist.filter(c => c.status === "Concluído").length;

  const k = [
    ["Distância total", `${num(t.km)} km`, `${t.trips} trechos de carro`, "var(--trip)"],
    ["Tempo na estrada", hmHuman(t.drive + t.stopTime), `Direção ${hmHuman(t.drive)} + ${t.stops} par. (${hmHuman(t.stopTime)})`, "var(--accent)"],
    ["Combustível estimado", `${num(t.liters, 1)} L`, `${num(t.tanks, 1)} tanques (${state.vehicle.tank} L)`, "var(--event)"],
    ["Custo combustível", money(t.fuel), avg ? `Média geral ${num(avg, 1)} km/L` : "Modo elétrico", "#fb7185"],
    ["Pedágios + recargas EV", money(t.toll + t.charge), `Ped. ${money(t.toll)} + EV ${money(t.charge)}`, "var(--period)"],
    ["Deslocamento carro", money(t.total), "Combustível + pedágios + EV", "var(--ok)"],
    ["Total geral das férias", money(t.grandTotal), `${num(state.params.travelers || 1)} viajante(s) · ${money(perPerson)}/pessoa`, "#06b6d4"],
    ["Checklist", `${doneChk}/${state.checklist.length}`, `${state.checklist.length ? Math.round(doneChk / state.checklist.length * 100) : 0}% concluído`, "#f59e0b"]
  ];

  $("#kpis").innerHTML = k.map(([l, v, sub, c]) =>
    `<div class="kpi" style="--c:${c}"><div class="lbl">${l}</div><div class="val">${v}</div><div class="sub">${sub}</div></div>`
  ).join("");

  const today = fmtISO(new Date());
  let up = s.filter(a => (a.end || a.start) >= today);
  if (!up.length) up = s;
  $("#upcoming").innerHTML = up.slice(0, 12).map(a => {
    const info = getTypeInfo(a.type);
    const d = parseD(a.start);
    const diff = Math.round((d - parseD(today)) / DAY);
    const c = calc(a);
    const sub = a.type === "Viagem"
      ? `${num(a.km)} km · ${hmHuman(c.time)} · ${c.isCarpool ? "Carona · " : ""}${money(c.total + c.extra)}`
      : `${days(a)} dia(s)${a.extraCost ? ` · ${money(a.extraCost)}` : ""}${a.notes ? ` · ${a.notes}` : ""}`;
    return `<li data-id="${a.id}">
      <div class="date-badge"><b>${d.getDate()}</b>${MON[d.getMonth()]}</div>
      <div style="flex:1;min-width:0">
        <div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(label(a))} ${getTripBadgeHTML(a)}</div>
        <div class="muted small">${WD[d.getDay()]} · ${esc(sub)}${diff >= 0 ? ` · em ${diff}d` : ""}</div>
      </div>
      <span class="chip ${info.cls}">${esc(info.short)}</span>
    </li>`;
  }).join("") || `<li class="muted">Sem atividades</li>`;
  $("#upcoming").querySelectorAll("li[data-id]").forEach(li => li.onclick = () => openModal(li.dataset.id));

  renderCostCompositionInto($("#costStackedBar"), $("#costBars"), $("#extraBudgetSummary"), t);

  const trips = s.filter(a => a.type === "Viagem");
  const mx = Math.max(1, ...trips.map(a => +a.km || 0));
  $("#tripBars").innerHTML = trips.map(a => {
    const c = calc(a);
    return `
    <div class="bar-row clickable" data-id="${a.id}">
      <div class="top">
        <span>${fmtShortBR(a.start)} · ${esc(label(a))} ${getTripBadgeHTML(a)}</span>
        <span>${num(a.km)} km · ${hmHuman(c.time)} · <b>${c.isCarpool && !c.extra ? "Carona (R$ 0)" : money(c.total + c.extra)}</b></span>
      </div>
      <div class="bar"><div style="width:${(+a.km || 0) / mx * 100}%;background:linear-gradient(90deg,#06b6d4,#6366f1)"></div></div>
    </div>`;
  }).join("") || `<p class="muted">Nenhuma viagem de carro cadastrada.</p>`;
  $("#tripBars").querySelectorAll(".bar-row[data-id]").forEach(row => row.onclick = () => openModal(row.dataset.id));

  const ml = $("#mapsLink");
  const fullUrl = window.FeriasMaps.buildFullRouteUrl(trips);
  if (fullUrl) {
    ml.href = fullUrl;
    ml.textContent = `Abrir rota completa no Google Maps (${num(t.km)} km)`;
    ml.style.display = "";
  } else {
    ml.style.display = "none";
  }

  const btnMap = $("#btnRenderFullMap");
  const hint = $("#dashboardMapHint");
  if (!window.FeriasMaps.hasKey()) {
    hint.innerHTML = `Configure sua Google Maps API Key na aba <b>Parâmetros</b> para desenhar o trajeto interativo completo aqui.`;
    btnMap.disabled = true;
  } else {
    hint.textContent = "Clique em 'Carregar mapa completo' para visualizar todos os trechos conectados.";
    btnMap.disabled = false;
  }
}

function renderCostCompositionInto(stackedEl, barsEl, extraBox, t) {
  const parts = t.costBreakdown || [];
  const denom = t.grandTotal || t.total || 1;
  if (stackedEl) {
    stackedEl.innerHTML = parts
      .filter(p => p.value > 0)
      .map(p => `<div class="stacked-seg" style="width:${(p.value / denom * 100).toFixed(2)}%;background:${p.color || p.gradient}" title="${esc(p.label)}: ${money(p.value)}"></div>`)
      .join("");
  }
  if (barsEl) {
    barsEl.innerHTML = parts.map(p => `
      <div class="bar-row">
        <div class="top"><span>${esc(p.label)}</span><span><b>${money(p.value)}</b> · ${t.grandTotal ? num(p.value / denom * 100) : 0}%</span></div>
        <div class="bar"><div style="width:${t.grandTotal ? Math.min(100, (p.value / denom * 100)) : 0}%;background:${p.gradient}"></div></div>
      </div>`).join("") || `<p class="muted small">Nenhum custo lançado ainda.</p>`;
  }
  if (extraBox) {
    const lines = [];
    if (t.lodgingParamCost > 0) lines.push(`<div>Hospedagem por diária (${t.lodgingNights} noites): <b>${money(t.lodgingParamCost)}</b></div>`);
    if (t.lodgingActCost > 0) lines.push(`<div>Hospedagens lançadas no cronograma: <b>${money(t.lodgingActCost)}</b></div>`);
    if (t.foodCost > 0) lines.push(`<div>Alimentação (${t.totalDays}d × ${state.params.travelers}p): <b>${money(t.foodCost)}</b></div>`);
    if (t.otherFixedBudget > 0) lines.push(`<div>Outros gastos fixos: <b>${money(t.otherFixedBudget)}</b></div>`);
    if (t.contingencyCost > 0) lines.push(`<div>Margem reserva (${state.params.contingencyPct}%): <b>${money(t.contingencyCost)}</b></div>`);
    extraBox.innerHTML = lines.join("");
    extraBox.hidden = lines.length === 0;
  }
}

/* ---------- MENU FINANCEIRO: LINHA DO TEMPO DIÁRIA & REDISTRIBUIÇÃO ---------- */
function distributeWaterFill(baseValues, targetTotal) {
  const n = baseValues.length;
  const out = new Array(n).fill(0);
  if (!n) return out;
  const sumBase = baseValues.reduce((a, b) => a + b, 0);
  const clampedTarget = Math.max(0, targetTotal);
  if (clampedTarget >= sumBase) {
    const extra = (clampedTarget - sumBase) / n;
    return baseValues.map(b => b + extra);
  }
  let active = baseValues.map((_, i) => i);
  while (active.length) {
    const remBase = active.reduce((s, i) => s + baseValues[i], 0);
    const avgDelta = (clampedTarget - remBase) / active.length;
    const neg = active.filter(i => baseValues[i] + avgDelta < 0);
    if (!neg.length) {
      active.forEach(i => { out[i] = Math.max(0, baseValues[i] + avgDelta); });
      break;
    }
    neg.forEach(i => { out[i] = 0; });
    active = active.filter(i => baseValues[i] + avgDelta >= 0);
  }
  return out;
}

function computeSingleTripFinancialTimeline(tripData, s, t) {
  if (!s.length) {
    return {
      daysList: [],
      plannedTotal: t.grandTotal || 0,
      savingsGoal: Math.max(0, Number(tripData.finance?.savingsGoal) || 0),
      effectiveCeiling: Math.max(0, (t.grandTotal || 0) - Math.max(0, Number(tripData.finance?.savingsGoal) || 0)),
      sumActualLogged: 0,
      sumLoggedGoal: 0,
      varianceSoFar: 0,
      loggedCount: 0,
      remainingCount: 0,
      remainingCeiling: 0,
      avgRemainingPerDay: 0,
      overBudgetBy: 0
    };
  }

  const minISO = s[0].start;
  const maxISO = s.reduce((m, a) => (a.end || a.start) > m ? (a.end || a.start) : m, minISO);
  const minD = parseD(minISO);
  const maxD = parseD(maxISO);
  const span = Math.max(1, Math.round((maxD - minD) / DAY) + 1);

  const daysList = [];
  const dayMap = {};
  for (let i = 0; i < span; i++) {
    const dt = new Date(minD.getTime() + i * DAY + 3600e3);
    dt.setHours(0, 0, 0, 0);
    const iso = fmtISO(dt);
    const obj = {
      idx: i,
      iso,
      date: dt,
      activities: [],
      items: [],
      cats: { fuel: 0, tollEv: 0, specificOther: 0, lodging: 0, linear: 0 },
      plannedBase: 0,
      goalTarget: 0,
      adjustedTarget: 0,
      redistDelta: 0,
      hasActual: false,
      actualSpent: 0,
      actualEntries: [],
      actualNote: "",
      deltaVsGoal: 0,
      cumPlanned: 0,
      cumExpectedOrReal: 0
    };
    daysList.push(obj);
    dayMap[iso] = obj;
  }

  // 1) Custos pontuais das atividades alocados nos dias exatos
  s.forEach(a => {
    const d0 = parseD(a.start);
    const d1 = parseD(a.end || a.start);
    const nDays = Math.max(1, Math.round((d1 - d0) / DAY) + 1);
    const info = getTypeInfo(a.type);
    const c = calc(a, undefined, tripData);
    const tktNote = formatTicketsNote(a);

    for (let k = 0; k < nDays; k++) {
      const cur = new Date(d0.getTime() + k * DAY + 3600e3);
      const cell = dayMap[fmtISO(cur)];
      if (!cell) continue;
      cell.activities.push({ id: a.id, name: label(a), icon: info.icon || "•", type: a.type });

      if (a.type === "Viagem") {
        if (c.fuel > 0) {
          const amt = c.fuel / nDays;
          cell.cats.fuel += amt;
          cell.items.push({ key: `${a.id}:fuel`, checkable: true, cat: "fuel", icon: "", label: `Combustível (${a.name || "Viagem"})`, amount: amt });
        }
        if (c.toll > 0) {
          const amt = c.toll / nDays;
          cell.cats.tollEv += amt;
          cell.items.push({ key: `${a.id}:toll`, checkable: true, cat: "tollEv", icon: "", label: `Pedágio (${a.name || "Viagem"})`, amount: amt });
        }
        if (c.charge > 0) {
          const amt = c.charge / nDays;
          cell.cats.tollEv += amt;
          cell.items.push({ key: `${a.id}:charge`, checkable: true, cat: "tollEv", icon: "", label: `Recarga EV (${a.name || "Viagem"})`, amount: amt });
        }
        if (c.extra > 0) {
          const amt = c.extra / nDays;
          cell.cats.specificOther += amt;
          cell.items.push({ key: `${a.id}:extra`, checkable: true, cat: "specificOther", icon: "", label: `Extras viagem (${a.name || "Viagem"})`, amount: amt });
        }
      } else {
        const ex = +a.extraCost || 0;
        if (ex > 0) {
          const amt = ex / nDays;
          if (a.type === "Hospedagem") {
            cell.cats.lodging += amt;
            cell.items.push({ key: `${a.id}:act`, checkable: true, cat: "lodging", icon: "", label: a.name || "Hospedagem", amount: amt });
          } else {
            cell.cats.specificOther += amt;
            cell.items.push({
              key: `${a.id}:act`,
              checkable: true,
              cat: "specificOther",
              icon: info.icon || "",
              label: tktNote ? `${a.name} (${tktNote})` : (a.name || info.short),
              amount: amt
            });
          }
        }
      }
    }
  });

  // 2) Rateio linear diário de Alimentação, Diárias de Hospedagem, Outros Fixos e Reserva
  const foodPerDay = t.foodCost / span;
  const lodgPerDay = t.lodgingParamCost / span;
  const fixedPerDay = t.otherFixedBudget / span;
  const contPerDay = t.contingencyCost / span;

  const records = (tripData.finance && tripData.finance.dailyRecords) || {};
  daysList.forEach(d => {
    if (foodPerDay > 0) {
      d.cats.linear += foodPerDay;
      d.items.push({ key: "param:food", checkable: false, cat: "linear", icon: "", label: "Alimentação (rateio diário)", amount: foodPerDay });
    }
    if (lodgPerDay > 0) {
      d.cats.lodging += lodgPerDay;
      d.items.push({ key: "param:lodging", checkable: true, cat: "lodging", icon: "", label: "Hospedagem diária (Parâmetros)", amount: lodgPerDay });
    }
    if (fixedPerDay > 0) {
      d.cats.linear += fixedPerDay;
      d.items.push({ key: "param:fixed", checkable: false, cat: "linear", icon: "", label: "Outros gastos fixos (rateio)", amount: fixedPerDay });
    }
    if (contPerDay > 0) {
      d.cats.linear += contPerDay;
      d.items.push({ key: "param:cont", checkable: false, cat: "linear", icon: "", label: `Reserva ${tripData.params?.contingencyPct || 0}% (rateio)`, amount: contPerDay });
    }
    d.plannedBase = d.cats.fuel + d.cats.tollEv + d.cats.specificOther + d.cats.lodging + d.cats.linear;

    const rec = records[d.iso];
    if (rec && typeof rec === "object") {
      const checkedMap = rec.checkedPlanned && typeof rec.checkedPlanned === "object" ? rec.checkedPlanned : {};
      let checkedCount = 0;
      let checkedSum = 0;
      d.items.forEach(it => {
        if (!it.checkable) return;
        const st = checkedMap[it.key];
        const isChk = Boolean(st && st.checked);
        const hasCustom = st && st.actualAmount !== null && st.actualAmount !== undefined && st.actualAmount !== "";
        const actualAmt = hasCustom ? Math.max(0, Number(st.actualAmount) || 0) : it.amount;
        it.checked = isChk;
        it.actualAmount = actualAmt;
        it.editedAmount = hasCustom && Math.abs(actualAmt - it.amount) > 0.005;
        if (isChk) {
          checkedCount++;
          checkedSum += actualAmt;
        }
      });
      d.checkedCount = checkedCount;
      d.checkedSum = checkedSum;
      d.actualEntries = Array.isArray(rec.entries) ? clone(rec.entries) : [];
      d.entriesSum = d.actualEntries.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
      d.actualNote = rec.note || "";

      if (rec.manualTotalOverride && rec.spent !== null && rec.spent !== undefined && rec.spent !== "") {
        d.hasActual = true;
        d.actualSpent = Math.max(0, Number(rec.spent) || 0);
      } else if (checkedCount > 0 || d.actualEntries.length > 0) {
        d.hasActual = true;
        d.actualSpent = checkedSum + d.entriesSum;
      } else if (rec.spent !== null && rec.spent !== undefined && rec.spent !== "") {
        d.hasActual = true;
        d.actualSpent = Math.max(0, Number(rec.spent) || 0);
      }
    }
  });

  // 3) Aplicação da meta de economia & redistribuição inteligente para os dias restantes
  const plannedTotal = t.grandTotal || 0;
  const savingsGoal = Math.max(0, Number(tripData.finance?.savingsGoal) || 0);
  const effectiveCeiling = Math.max(0, plannedTotal - savingsGoal);

  const goalTargets = distributeWaterFill(daysList.map(d => d.plannedBase), effectiveCeiling);
  daysList.forEach((d, idx) => { d.goalTarget = goalTargets[idx]; });

  let sumActualLogged = 0;
  let sumLoggedGoal = 0;
  const unloggedIndices = [];
  daysList.forEach((d, idx) => {
    if (d.hasActual) {
      sumActualLogged += d.actualSpent;
      sumLoggedGoal += d.goalTarget;
      d.deltaVsGoal = d.actualSpent - d.goalTarget;
      d.adjustedTarget = d.goalTarget;
    } else {
      unloggedIndices.push(idx);
    }
  });

  const remainingCeiling = Math.max(0, effectiveCeiling - sumActualLogged);
  const unloggedGoalSlice = unloggedIndices.map(i => daysList[i].goalTarget);
  const rebalancedUnlogged = distributeWaterFill(unloggedGoalSlice, remainingCeiling);
  unloggedIndices.forEach((dayIdx, pos) => {
    const d = daysList[dayIdx];
    d.adjustedTarget = rebalancedUnlogged[pos];
    d.redistDelta = d.adjustedTarget - d.goalTarget;
  });

  let runPlan = 0;
  let runRealOrAdj = 0;
  daysList.forEach(d => {
    runPlan += d.goalTarget;
    runRealOrAdj += d.hasActual ? d.actualSpent : d.adjustedTarget;
    d.cumPlanned = runPlan;
    d.cumExpectedOrReal = runRealOrAdj;
  });

  const overBudgetBy = Math.max(0, sumActualLogged - effectiveCeiling);
  const loggedCount = daysList.length - unloggedIndices.length;
  const remainingCount = unloggedIndices.length;
  return {
    daysList,
    plannedTotal,
    savingsGoal,
    effectiveCeiling,
    sumActualLogged,
    sumLoggedGoal,
    varianceSoFar: sumActualLogged - sumLoggedGoal,
    loggedCount,
    remainingCount,
    remainingCeiling,
    avgRemainingPerDay: remainingCount > 0 ? remainingCeiling / remainingCount : 0,
    overBudgetBy
  };
}

function computeFinancialTimeline(s, t) {
  const trips = getSelectedTrips();
  if (trips.length <= 1) {
    return computeSingleTripFinancialTimeline(trips[0]?.data || state, s, t);
  }
  const mergedDaysMap = new Map();
  let plannedTotal = 0, savingsGoal = 0, effectiveCeiling = 0;
  let sumActualLogged = 0, sumLoggedGoal = 0;

  trips.forEach(tr => {
    const trActs = [...(tr.data.activities || [])].sort((a, b) => safeCmpIso(a?.start, b?.start) || ((a?.type === "Viagem") - (b?.type === "Viagem")));
    const trTotals = computeSingleTripTotals(tr.data);
    const sub = computeSingleTripFinancialTimeline(tr.data, trActs, trTotals);
    plannedTotal += sub.plannedTotal;
    savingsGoal += sub.savingsGoal;
    effectiveCeiling += sub.effectiveCeiling;
    sumActualLogged += sub.sumActualLogged;
    sumLoggedGoal += sub.sumLoggedGoal;

    sub.daysList.forEach(d => {
      let tgt = mergedDaysMap.get(d.iso);
      if (!tgt) {
        tgt = { ...clone(d), date: new Date(d.date), activities: [], items: [], actualEntries: [], actualNote: "" };
        tgt.cats = { fuel: 0, tollEv: 0, specificOther: 0, lodging: 0, linear: 0 };
        tgt.plannedBase = 0;
        tgt.goalTarget = 0;
        tgt.adjustedTarget = 0;
        tgt.redistDelta = 0;
        tgt.hasActual = false;
        tgt.actualSpent = 0;
        tgt.deltaVsGoal = 0;
        mergedDaysMap.set(d.iso, tgt);
      }
      tgt.activities.push(...d.activities.map(a => ({ ...a, name: `[${tr.name}] ${a.name}` })));
      tgt.items.push(...d.items.map(it => ({ ...it, label: `[${tr.name}] ${it.label}` })));
      for (const ck of Object.keys(tgt.cats)) tgt.cats[ck] += d.cats[ck] || 0;
      tgt.plannedBase += d.plannedBase;
      tgt.goalTarget += d.goalTarget;
      tgt.adjustedTarget += d.adjustedTarget;
      tgt.redistDelta += d.redistDelta;
      if (d.hasActual) {
        tgt.hasActual = true;
        tgt.actualSpent += d.actualSpent;
      }
      tgt.deltaVsGoal += d.deltaVsGoal;
    });
  });

  const daysList = [...mergedDaysMap.values()].sort((a, b) => a.iso.localeCompare(b.iso));
  let runPlan = 0, runReal = 0, loggedCount = 0;
  daysList.forEach((d, idx) => {
    d.idx = idx;
    if (d.hasActual) loggedCount++;
    runPlan += d.goalTarget;
    runReal += d.hasActual ? d.actualSpent : d.adjustedTarget;
    d.cumPlanned = runPlan;
    d.cumExpectedOrReal = runReal;
  });
  const remainingCount = daysList.length - loggedCount;
  const remainingCeiling = Math.max(0, effectiveCeiling - sumActualLogged);
  return {
    daysList,
    plannedTotal,
    savingsGoal,
    effectiveCeiling,
    sumActualLogged,
    sumLoggedGoal,
    varianceSoFar: sumActualLogged - sumLoggedGoal,
    loggedCount,
    remainingCount,
    remainingCeiling,
    avgRemainingPerDay: remainingCount > 0 ? remainingCeiling / remainingCount : 0,
    overBudgetBy: Math.max(0, sumActualLogged - effectiveCeiling)
  };
}

const PERSONAL_MENU_DEFS = [
  { id: "gantt", tabId: "tab-gantt", label: "Cronograma" },
  { id: "agenda", tabId: "tab-agenda", label: "Minha Agenda" },
  { id: "personal-map", tabId: "tab-map", label: "Mapa" },
  { id: "dashboard", tabId: "tab-dashboard", label: "Dashboard" },
  { id: "finance", tabId: "tab-finance", label: "Financeiro" },
  { id: "splitwise", tabId: "tab-splitwise", label: "Dividir Despesas" },
  { id: "personal-board", tabId: "tab-personal-board", label: "Quadros" },
  { id: "table", tabId: "tab-table", label: "Tabela" },
  { id: "checklist", tabId: "tab-checklist", label: "Checklist" }
];

function getOrderedPersonalMenus() {
  const rawOrder = (Array.isArray(state?.params?.menuOrder) && state.params.menuOrder.length)
    ? state.params.menuOrder
    : (Array.isArray(appearancePrefs?.personal?.menuOrder) ? appearancePrefs.personal.menuOrder : []);
  const byId = new Map(PERSONAL_MENU_DEFS.map(m => [m.id, m]));
  const ordered = [];
  rawOrder.forEach(id => {
    if (byId.has(id) && !ordered.some(x => x.id === id)) ordered.push(byId.get(id));
  });
  PERSONAL_MENU_DEFS.forEach((m, i) => {
    if (ordered.some(x => x.id === m.id)) return;
    // v156: menu novo entra ao lado do item que o antecede, não no fim
    const prev = i > 0 ? ordered.findIndex(x => x.id === PERSONAL_MENU_DEFS[i - 1].id) : -1;
    if (prev >= 0) ordered.splice(prev + 1, 0, m); else ordered.push(m);
  });
  return ordered;
}

function applyPersonalHiddenMenus() {
  if (appMode === "professional") return;
  const nav = $("#tabs");
  const filterHost = $("#personalMapNavFilterHost");
  const ordered = getOrderedPersonalMenus();
  const hidden = new Set(Array.isArray(state?.params?.hiddenMenus) ? state.params.hiddenMenus : []);
  let activeHidden = false;
  ordered.forEach(m => {
    const btn = document.getElementById(m.tabId);
    if (!btn) return;
    if (nav && btn.parentElement === nav) nav.appendChild(btn);
    const isHid = hidden.has(m.id);
    btn.hidden = isHid;
    if (isHid && btn.classList.contains("active")) activeHidden = true;
  });
  if (nav && filterHost && filterHost.parentElement === nav) {
    nav.appendChild(filterHost);
  }
  if (activeHidden) {
    const firstVis = ordered.find(m => !hidden.has(m.id));
    if (firstVis) document.getElementById(firstVis.tabId)?.click();
  }
}

function renderPersonalVisibleMenusManager() {
  const host = $("#personalVisibleMenusManager");
  if (!host) return;
  const ordered = getOrderedPersonalMenus();
  const hidden = new Set(Array.isArray(state?.params?.hiddenMenus) ? state.params.hiddenMenus : []);
  host.innerHTML = ordered.map((m, idx) => {
    const isVisible = !hidden.has(m.id);
    return `
    <div class="menu-order-row${isVisible ? "" : " is-hidden-menu"}" draggable="true" data-pmenu-idx="${idx}" data-pmenu-id="${esc(m.id)}">
      <span class="menu-drag-handle" title="Arraste para reordenar" aria-hidden="true">⋮⋮</span>
      <label class="cfg-switch" title="${isVisible ? "Ocultar menu" : "Exibir menu"}">
        <input type="checkbox" data-pmenu-vis="${esc(m.id)}" ${isVisible ? "checked" : ""} aria-label="Exibir menu ${esc(m.label)}">
        <span class="cfg-switch-track"></span>
      </label>
      <span class="menu-order-label">${esc(m.label)}</span>
      <div class="menu-order-arrows">
        <button type="button" class="menu-arrow-btn" data-pmenu-up="${idx}" ${idx === 0 ? "disabled" : ""} title="Mover para cima" aria-label="Mover ${esc(m.label)} para cima">↑</button>
        <button type="button" class="menu-arrow-btn" data-pmenu-down="${idx}" ${idx === ordered.length - 1 ? "disabled" : ""} title="Mover para baixo" aria-label="Mover ${esc(m.label)} para baixo">↓</button>
      </div>
    </div>`;
  }).join("");

  const commitOrder = (fromIdx, toIdx) => {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= ordered.length || toIdx >= ordered.length) return;
    const ids = ordered.map(x => x.id);
    const [moved] = ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, moved);
    if (!state.params) state.params = {};
    state.params.menuOrder = ids;
    saveModeMenuOrder("personal", ids);
    applyPersonalHiddenMenus();
    renderPersonalVisibleMenusManager();
    save("Ordem dos menus atualizada!");
  };

  host.querySelectorAll("[data-pmenu-vis]").forEach(cb => {
    cb.onchange = () => {
      if (!state.params) state.params = {};
      const nextHidden = new Set(Array.isArray(state.params.hiddenMenus) ? state.params.hiddenMenus : []);
      if (cb.checked) nextHidden.delete(cb.dataset.pmenuVis);
      else {
        const visibleCount = PERSONAL_MENU_DEFS.length - nextHidden.size;
        if (visibleCount <= 1) {
          cb.checked = true;
          return toast("Mantenha pelo menos 1 menu visível.");
        }
        nextHidden.add(cb.dataset.pmenuVis);
      }
      state.params.hiddenMenus = [...nextHidden];
      applyPersonalHiddenMenus();
      renderPersonalVisibleMenusManager();
      save("Visibilidade dos menus atualizada!");
    };
  });

  host.querySelectorAll("[data-pmenu-up]").forEach(btn => {
    btn.onclick = () => { const i = parseInt(btn.dataset.pmenuUp, 10); commitOrder(i, i - 1); };
  });
  host.querySelectorAll("[data-pmenu-down]").forEach(btn => {
    btn.onclick = () => { const i = parseInt(btn.dataset.pmenuDown, 10); commitOrder(i, i + 1); };
  });

  let dragFrom = -1;
  host.querySelectorAll(".menu-order-row[draggable]").forEach(row => {
    row.ondragstart = e => {
      dragFrom = parseInt(row.dataset.pmenuIdx, 10);
      row.style.opacity = "0.5";
      try { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(dragFrom)); } catch {}
    };
    row.ondragend = () => { row.style.opacity = ""; dragFrom = -1; };
    row.ondragover = e => { e.preventDefault(); row.classList.add("drag-over"); };
    row.ondragleave = () => row.classList.remove("drag-over");
    row.ondrop = e => {
      e.preventDefault();
      row.classList.remove("drag-over");
      const toIdx = parseInt(row.dataset.pmenuIdx, 10);
      if (dragFrom >= 0 && toIdx >= 0 && dragFrom !== toIdx) commitOrder(dragFrom, toIdx);
    };
  });

  const resetBtn = $("#btnResetPersonalMenuOrder");
  if (resetBtn && !resetBtn.dataset.boundReset) {
    resetBtn.dataset.boundReset = "1";
    resetBtn.onclick = () => {
      if (!state.params) state.params = {};
      state.params.menuOrder = PERSONAL_MENU_DEFS.map(m => m.id);
      state.params.hiddenMenus = [];
      saveModeMenuOrder("personal", state.params.menuOrder);
      applyPersonalHiddenMenus();
      renderPersonalVisibleMenusManager();
      save("↺ Ordem e visibilidade padrão dos menus restauradas!");
    };
  }
}

function getPersonalActivityCostCents(a) {
  if (!a) return 0;
  let total = Math.max(0, Number(a.extraCost) || 0);
  if (a.type === "Viagem" && a.includeRouteCost !== false) {
    total += Math.max(0, Number(a.toll) || 0);
  }
  return Math.round(total * 100);
}

function renderPersonalSplitwise() {
  bindPersonalSplitwiseUI();
  const host = $("#personalSplitwiseHost");
  const badge = $("#swTabBadge");
  if (!window.MyPlanSplitwise) return;
  const sw = window.MyPlanSplitwise.ensureSplitwiseState(state);
  const ledger = window.MyPlanSplitwise.computeLedgerAndSettlements(sw);
  if (badge) {
    badge.textContent = ledger.transfers.length ? String(ledger.transfers.length) : "";
    badge.hidden = !ledger.transfers.length;
  }
  if (host) {
    window.MyPlanSplitwise.renderSplitwiseView({
      container: host,
      state,
      tripId: activeTrip?.id || "",
      tripTitle: activeTrip?.name || state?.title || "Ziza",
      activities: sorted(),
      getActivityCostCents: getPersonalActivityCostCents,
      externalFilter: typeof personalUnifiedFilter !== "undefined" ? personalUnifiedFilter : null,
      fmtBR,
      onSave: msg => save(msg),
      toast
    });
  }
}

function bindPersonalSplitwiseUI() {
  const wireClose = (btnId, dlgId) => {
    const b = $(btnId);
    if (b && !b.dataset.boundSw) {
      b.dataset.boundSw = "1";
      b.onclick = () => $(dlgId)?.close();
    }
  };
  wireClose("#btnSwpClose", "#swParticipantModal");
  wireClose("#btnSwpCancel", "#swParticipantModal");
  wireClose("#btnSweClose", "#swExpenseModal");
  wireClose("#btnSweCancel", "#swExpenseModal");
  wireClose("#btnSwPixClose", "#swPixModal");
  wireClose("#btnSwImpClose", "#swImportCardsModal");
  wireClose("#btnSwImpCancel", "#swImportCardsModal");
  wireClose("#btnSwInvClose", "#swInviteModal");
}

async function openPublicSplitwiseGuestMode(token) {
  bindPersonalSplitwiseUI();
  const overlay = $("#publicSplitwiseOverlay");
  const titleEl = $("#pubSwTitle");
  const host = $("#pubSwHost");
  const refBtn = $("#btnPubSwRefresh");
  if ($("#authScreen")) $("#authScreen").hidden = true;
  if ($("#appShell")) $("#appShell").hidden = true;
  if (overlay) overlay.hidden = false;

  const loadAndRender = async () => {
    try {
      const data = await window.FeriasApi.getPublicSplitwise(token);
      if (titleEl) titleEl.textContent = data.tripTitle || "Dividir Despesas";
      const guestState = { title: data.tripTitle, splitwise: data.splitwise };
      window.MyPlanSplitwise.renderSplitwiseView({
        container: host,
        state: guestState,
        tripTitle: data.tripTitle || "Ziza",
        guestMode: true,
        fmtBR,
        toast,
        onGuestAction: async (payload, okMsg) => {
          try {
            const upd = await window.FeriasApi.postPublicSplitwiseAction(token, payload);
            guestState.splitwise = upd.splitwise;
            toast(okMsg || "Salvo!");
            await loadAndRender();
          } catch (err) {
            toast("" + (err.message || err));
          }
        }
      });
    } catch (err) {
      if (titleEl) titleEl.textContent = "Convite indisponível";
      if (host) {
        host.innerHTML = `<div class="card"><p class="muted" style="text-align:center;padding:24px">${esc(err.message || "Este link de convite é inválido ou foi revogado pelo organizador.")}</p></div>`;
      }
    }
  };
  if (refBtn) refBtn.onclick = () => loadAndRender();
  await loadAndRender();
}

function renderFinance(s, t) {
  bindPersonalSplitwiseUI();
  const kpisEl = $("#finKpis");
  if (!kpisEl) return;

  const data = computeFinancialTimeline(s, t);
  const fFood = $("#fin-food"), fLodg = $("#fin-lodging"), fFixed = $("#fin-fixed"), fCont = $("#fin-cont"), fSav = $("#fin-savingsGoal");
  if (fFood) fFood.value = state.params.dailyFoodPerPerson || 0;
  if (fLodg) fLodg.value = state.params.lodgingPerNight || 0;
  if (fFixed) fFixed.value = state.params.otherFixedBudget || 0;
  if (fCont) fCont.value = state.params.contingencyPct || 0;
  if (fSav) fSav.value = state.finance?.savingsGoal || 0;

  // Destaca preset ativo e percentual personalizado
  const exactPct = data.plannedTotal > 0 ? (data.savingsGoal / data.plannedTotal) * 100 : 0;
  const activePct = Math.round(exactPct);
  let matchedPreset = false;
  document.querySelectorAll(".fin-save-preset").forEach(btn => {
    const pct = Number(btn.dataset.savepct || 0);
    const isMatch = (pct === 0 && data.savingsGoal === 0) || (pct > 0 && Math.abs(exactPct - pct) <= 0.4 && data.savingsGoal > 0);
    if (isMatch && pct > 0) matchedPreset = true;
    btn.classList.toggle("active", isMatch);
  });
  const customPctInp = $("#fin-savingsPctCustom");
  const customPctWrap = $("#finCustomPctWrap");
  if (customPctInp && document.activeElement !== customPctInp) {
    customPctInp.value = data.savingsGoal > 0 ? Number(exactPct.toFixed(1)) : "";
  }
  if (customPctWrap) {
    customPctWrap.classList.toggle("active", data.savingsGoal > 0 && !matchedPreset);
  }

  // KPIs principais (4)
  const varLabel = data.loggedCount === 0
    ? "Nenhum dia lançado ainda"
    : (data.varianceSoFar > 0.05
        ? `+${money(data.varianceSoFar)} acima da meta`
        : data.varianceSoFar < -0.05
          ? `${money(Math.abs(data.varianceSoFar))} economizados!`
          : "Exatamente na meta");

  const kpis = [
    ["Planejado Base", money(data.plannedTotal), `${data.daysList.length} dia(s) · ${num(state.params.travelers || 1)} viajante(s)`, "var(--accent2)"],
    ["Orçamento Alvo", money(data.effectiveCeiling), data.savingsGoal > 0 ? `Economia alvo: -${money(data.savingsGoal)} (${num(exactPct, 1)}%)` : "Sem corte definido (Base)", "#10b981"],
    ["Já Executado (Real)", money(data.sumActualLogged), `${data.loggedCount}/${data.daysList.length} dias · ${varLabel}`, data.varianceSoFar > 0.05 ? "#fb7185" : "#34d399"],
    ["Saldo & Média Restante", data.remainingCount ? `${money(data.avgRemainingPerDay)}/dia` : (data.overBudgetBy > 0 ? `-${money(data.overBudgetBy)}` : money(data.remainingCeiling)),
      data.remainingCount ? `${money(data.remainingCeiling)} livres em ${data.remainingCount} dia(s)` : "Todos os dias lançados", data.overBudgetBy > 0 ? "#fb7185" : "#f59e0b"]
  ];
  kpisEl.innerHTML = kpis.map(([l, v, sub, c]) =>
    `<div class="kpi" style="--c:${c}"><div class="lbl">${l}</div><div class="val">${v}</div><div class="sub">${sub}</div></div>`
  ).join("");

  // Detalhamento expansível (todos os cards financeiros + composição de custos)
  const expSec = $("#finExpandedSection");
  const expBtn = $("#btnFinExpandAll");
  if (expSec) expSec.hidden = !finExpanded;
  if (expBtn) {
    expBtn.setAttribute("aria-expanded", String(finExpanded));
    expBtn.textContent = finExpanded
      ? "▴ Recolher cards detalhados e composição dos custos"
      : "▾ Ampliar todos os cards e composição dos custos";
  }
  const extraKpisEl = $("#finExtraKpis");
  if (extraKpisEl) {
    const avg = t.liters ? t.km / t.liters : 0;
    const perPerson = t.grandTotal / Math.max(1, +state.params.travelers || 1);
    const extraCards = [
      ["Distância total", `${num(t.km)} km`, `${t.trips} trecho(s) de carro`, "var(--trip)"],
      ["Custo combustível", money(t.fuel), avg ? `${num(t.liters, 1)} L · Média ${num(avg, 1)} km/L` : "Modo elétrico", "#fb7185"],
      ["Pedágios + recargas EV", money(t.toll + t.charge), `Ped. ${money(t.toll)} + EV ${money(t.charge)}`, "var(--period)"],
      ["Deslocamento carro", money(t.total), "Combustível + pedágios + EV", "var(--ok)"],
      ["Voos, Ingressos & Lazer", money(t.flightsCost + t.otherActCost), "Lançados no cronograma", "#38bdf8"],
      ["Hospedagens (Total)", money(t.lodgingParamCost + t.lodgingActCost), `${t.lodgingNights} noites + reservas`, "#10b981"],
      ["Alimentação & Fixos/Res.", money(t.foodCost + t.otherFixedBudget + t.contingencyCost), `Alim. ${money(t.foodCost)} · Fix/Res ${money(t.otherFixedBudget + t.contingencyCost)}`, "#fb923c"],
      ["Total por viajante", money(perPerson), `${num(state.params.travelers || 1)} viajante(s) · Alvo ${money(data.effectiveCeiling / Math.max(1, +state.params.travelers || 1))}`, "#06b6d4"]
    ];
    extraKpisEl.innerHTML = extraCards.map(([l, v, sub, c]) =>
      `<div class="kpi" style="--c:${c}"><div class="lbl">${l}</div><div class="val">${v}</div><div class="sub">${sub}</div></div>`
    ).join("");
  }
  renderCostCompositionInto($("#finCostStackedBar"), $("#finCostBars"), $("#finExtraBudgetSummary"), t);

  // Banner de redistribuição dinâmica
  const banner = $("#finRedistBanner");
  if (banner) {
    banner.className = "fin-redist-banner";
    if (!data.daysList.length) {
      banner.hidden = true;
    } else if (data.overBudgetBy > 0.05) {
      banner.classList.add("danger");
      banner.hidden = false;
      banner.innerHTML = `<b>Orçamento total excedido em ${money(data.overBudgetBy)}!</b> Você já gastou ${money(data.sumActualLogged)} contra um teto de ${money(data.effectiveCeiling)}. Reduza gastos futuros ou aumente o orçamento.`;
    } else if (data.loggedCount > 0 && Math.abs(data.varianceSoFar) > 0.05 && data.remainingCount > 0) {
      const avgShift = data.daysList.filter(d => !d.hasActual).reduce((sum, d) => sum + d.redistDelta, 0) / data.remainingCount;
      if (data.varianceSoFar > 0) {
        banner.classList.add("warn");
        banner.hidden = false;
        banner.innerHTML = `<b>Redistribuição ativa (compensando +${money(data.varianceSoFar)} gastos a mais):</b> para fechar dentro do orçamento de ${money(data.effectiveCeiling)}, a meta média dos próximos <b>${data.remainingCount} dias</b> foi reajustada em <b>${money(avgShift)}/dia</b>.`;
      } else {
        banner.classList.add("ok");
        banner.hidden = false;
        banner.innerHTML = `<b>Economia acumulada de ${money(Math.abs(data.varianceSoFar))}!</b> Os próximos <b>${data.remainingCount} dias</b> ganharam uma folga extra média de <b>+${money(avgShift)}/dia</b> dentro do seu orçamento.`;
      }
    } else if (data.savingsGoal > 0) {
      banner.classList.add("ok");
      banner.hidden = false;
      banner.innerHTML = `<b>Meta de economia ativa (-${money(data.savingsGoal)}):</b> o orçamento alvo foi ajustado para <b>${money(data.effectiveCeiling)}</b>, reduzindo proporcionalmente a meta diária ao longo da viagem.`;
    } else {
      banner.hidden = true;
    }
  }

  // Filtro da timeline
  const visibleDays = data.daysList.filter(d => {
    if (financeFilter === "events") return d.activities.length > 0;
    if (financeFilter === "logged") return d.hasActual;
    return true;
  });

  const chartEl = $("#finChart");
  const listEl = $("#finTimelineList");
  const spanEl = $("#finTimelineSpan");

  if (spanEl) {
    spanEl.textContent = data.daysList.length
      ? `${fmtBR(data.daysList[0].iso)} até ${fmtBR(data.daysList[data.daysList.length - 1].iso)} (${data.daysList.length} dias)`
      : "";
  }

  if (!visibleDays.length) {
    const emptyMsg = `<p class="muted" style="padding:18px;text-align:center;width:100%">${data.daysList.length ? "Nenhum dia corresponde a este filtro." : "Adicione atividades no Cronograma para visualizar a linha do tempo financeira dia a dia."}</p>`;
    if (chartEl) chartEl.innerHTML = emptyMsg;
    if (listEl) listEl.innerHTML = emptyMsg;
    return;
  }

  // Escala do gráfico
  const maxBarVal = Math.max(10, ...visibleDays.map(d => Math.max(d.plannedBase, d.adjustedTarget, d.hasActual ? d.actualSpent : 0)));
  const BAR_PX = 148;
  if (chartEl) {
    chartEl.innerHTML = visibleDays.map(d => {
      const targetShow = d.hasActual ? d.goalTarget : d.adjustedTarget;
      const totalH = Math.max(3, Math.round((d.plannedBase / maxBarVal) * BAR_PX));
      const realH = d.hasActual ? Math.max(3, Math.round((d.actualSpent / maxBarVal) * BAR_PX)) : 0;
      const adjBottom = Math.min(BAR_PX, Math.round((targetShow / maxBarVal) * BAR_PX));
      const segOrder = [
        ["linear", "#fb923c"],
        ["lodging", "#10b981"],
        ["specificOther", "#38bdf8"],
        ["tollEv", "#a78bfa"],
        ["fuel", "#fb7185"]
      ];
      const baseDenom = d.plannedBase || 1;
      const segHtml = segOrder
        .filter(([k]) => d.cats[k] > 0)
        .map(([k, col]) => {
          const pct = (d.cats[k] / baseDenom) * 100;
          return `<div class="fin-stack-seg" style="height:${pct.toFixed(1)}%;background:${col}"></div>`;
        }).join("");

      const iconsTxt = [...new Set(d.activities.map(a => a.icon))].slice(0, 3).join("");
      const isOver = d.hasActual && d.actualSpent > d.goalTarget + 0.05;
      const valTop = d.hasActual ? d.actualSpent : targetShow;
      const tip = `${fmtBR(d.iso)} (${WD[d.date.getDay()]})\nPrevisto Base: ${money(d.plannedBase)}\nMeta p/ Dia: ${money(targetShow)}${d.hasActual ? `\nGasto Real: ${money(d.actualSpent)}` : ""}`;

      return `
      <div class="fin-bar-col ${d.hasActual ? "has-real" : ""} ${isOver ? "is-over" : ""}" data-fdate="${d.iso}" title="${esc(tip)}">
        <div class="fin-bar-val">${valTop >= 1000 ? `R$${num(valTop / 1000, 1)}k` : `R$${Math.round(valTop)}`}</div>
        <div class="fin-bar-pair">
          <div class="fin-stack-bar" style="height:${totalH}px">${segHtml}</div>
          ${d.hasActual ? `<div class="fin-real-bar ${isOver ? "over" : ""}" style="height:${realH}px"></div>` : ""}
          ${(data.savingsGoal > 0 || Math.abs(d.redistDelta) > 0.5) ? `<div class="fin-adj-dot" style="bottom:${adjBottom}px"></div>` : ""}
        </div>
        <div class="fin-bar-date">${fmtShortBR(d.iso)}</div>
        <div class="fin-bar-wd">${WD[d.date.getDay()]}</div>
        <div class="fin-bar-dots">${iconsTxt || "&nbsp;"}</div>
      </div>`;
    }).join("");
    chartEl.querySelectorAll(".fin-bar-col[data-fdate]").forEach(col => {
      col.onclick = () => openFinanceDayModal(col.dataset.fdate);
    });
  }

  // Lista Linha do Tempo Dia a Dia
  if (listEl) {
    listEl.innerHTML = visibleDays.map(d => {
      const wd = WD[d.date.getDay()];
      let statusClass = "";
      let pillHtml = `<span class="fin-status-pill">Previsto</span>`;
      if (d.hasActual) {
        if (d.deltaVsGoal > 0.05) {
          statusClass = "logged-over";
          pillHtml = `<span class="fin-status-pill over"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z'/><line x1='12' y1='9' x2='12' y2='13'/><line x1='12' y1='17' x2='12.01' y2='17'/></svg> +${money(d.deltaVsGoal)} acima</span>`;
        } else if (d.deltaVsGoal < -0.05) {
          statusClass = "logged-ok";
          pillHtml = `<span class="fin-status-pill ok">Economizou ${money(Math.abs(d.deltaVsGoal))}</span>`;
        } else {
          statusClass = "logged-ok";
          pillHtml = `<span class="fin-status-pill ok"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='20 6 9 17 4 12'/></svg> Na meta</span>`;
        }
      }

      const actTags = d.activities.map(a => `<span class="fin-act-tag">${a.icon} ${esc(a.name)}</span>`).join("");
      const itemsHtml = d.items.map(it => {
        if (!it.checkable) {
          return `<span class="fin-cost-chip">${it.icon} ${esc(it.label)}: <b>${money(it.amount)}</b></span>`;
        }
        const dispAmt = it.checked ? (it.actualAmount ?? it.amount) : it.amount;
        const diffMark = it.checked && it.editedAmount ? ` <small class="muted">(prev. ${money(it.amount)})</small>` : "";
        return `<label class="fin-cost-chip fin-cost-chk${it.checked ? " checked" : ""}" title="Marcar este gasto previsto como realizado">
          <input type="checkbox" data-fchk-day="${d.iso}" data-fchk-key="${esc(it.key)}" data-fchk-amt="${dispAmt}"${it.checked ? " checked" : ""}>
          <span>${it.icon} ${esc(it.label)}: <b>${money(dispAmt)}</b>${diffMark}</span>
        </label>`;
      }).join("") || `<span class="muted small">Sem custos lançados para este dia.</span>`;

      const redistBadge = !d.hasActual && Math.abs(d.redistDelta) > 0.5
        ? ` <small style="color:${d.redistDelta < 0 ? "#f59e0b" : "#34d399"}">(${d.redistDelta > 0 ? "+" : ""}${money(d.redistDelta)} redist.)</small>`
        : "";

      return `
      <div class="fin-day-card ${statusClass}" data-fday="${d.iso}">
        <div class="fin-day-top">
          <div class="fin-day-id">
            <div class="date-badge"><b>${d.date.getDate()}</b>${MON[d.date.getMonth()]}</div>
            <div style="min-width:0">
              <div style="font-weight:700;color:var(--text-strong)">${wd} · ${fmtBR(d.iso)}</div>
              ${actTags ? `<div class="fin-day-acts">${actTags}</div>` : `<div class="muted small">Dia livre / trânsito</div>`}
            </div>
          </div>
          ${pillHtml}
        </div>

        <div class="fin-day-breakdown">${itemsHtml}</div>

        ${d.actualEntries.length ? `<div class="muted small">Real detalhado: ${d.actualEntries.map(e => `${esc(e.desc || e.cat || "Gasto")} (${money(e.amount)})`).join(" · ")}</div>` : ""}
        ${d.actualNote ? `<div class="muted small"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z'/><polyline points='14 2 14 8 20 8'/><line x1='16' y1='13' x2='8' y2='13'/><line x1='16' y1='17' x2='8' y2='17'/></svg> ${esc(d.actualNote)}</div>` : ""}

        <div class="fin-day-metrics">
          <div class="fin-metric-box">
            <span>Previsto do dia</span>
            <b>${money(d.plannedBase)}</b>
          </div>
          <div class="fin-metric-box">
            <span>${d.hasActual ? "Meta do dia" : "Meta p/ gastar hoje"}</span>
            <b class="recalc">${money(d.hasActual ? d.goalTarget : d.adjustedTarget)}${redistBadge}</b>
          </div>
          <div class="fin-metric-box">
            <span>Executado Real</span>
            <b class="${d.hasActual ? (d.deltaVsGoal > 0.05 ? "real-over" : "real-ok") : ""}">${d.hasActual ? money(d.actualSpent) : "—"}</b>
          </div>
          <div class="fin-metric-box">
            <span>Acumulado até o dia</span>
            <b>${money(d.cumExpectedOrReal)} <small class="muted">/ ${money(d.cumPlanned)}</small></b>
          </div>
          <div class="fin-day-actions">
            <button type="button" class="btn ${d.hasActual ? "ghost" : "primary"} small" data-finlog="${d.iso}">
              ${d.hasActual ? "Editar Real" : "Lançar Gasto"}
            </button>
          </div>
        </div>
      </div>`;
    }).join("");

    listEl.querySelectorAll("[data-finlog]").forEach(b => {
      b.onclick = () => openFinanceDayModal(b.dataset.finlog);
    });
    listEl.querySelectorAll("input[data-fchk-key]").forEach(chk => {
      chk.onchange = () => {
        const dayIso = chk.dataset.fchkDay;
        const itemKey = chk.dataset.fchkKey;
        const defAmt = Math.max(0, Number(chk.dataset.fchkAmt) || 0);
        if (!state.finance) state.finance = { savingsGoal: 0, dailyRecords: {} };
        if (!state.finance.dailyRecords) state.finance.dailyRecords = {};
        const rec = state.finance.dailyRecords[dayIso] || { checkedPlanned: {}, entries: [], note: "" };
        if (!rec.checkedPlanned) rec.checkedPlanned = {};
        const prev = rec.checkedPlanned[itemKey] || {};
        rec.checkedPlanned[itemKey] = {
          checked: chk.checked,
          actualAmount: prev.actualAmount != null ? prev.actualAmount : defAmt
        };
        rec.manualTotalOverride = false;
        const anyChecked = Object.values(rec.checkedPlanned).some(v => v && v.checked);
        const hasEntries = Array.isArray(rec.entries) && rec.entries.length > 0;
        if (!anyChecked && !hasEntries && !rec.note) {
          delete state.finance.dailyRecords[dayIso];
        } else {
          state.finance.dailyRecords[dayIso] = rec;
        }
        save(chk.checked ? "Gasto previsto marcado como realizado!" : "Item desmarcado!");
      };
    });
  }
}

let modalFinEntries = [];
let modalFinPlanned = [];
let modalFinManualTotal = false;

function recalcFinModalTotal(forceSyncInput = true) {
  const checkedSum = modalFinPlanned
    .filter(p => p.checked)
    .reduce((sum, p) => sum + (Math.max(0, Number(p.actualAmount) || 0)), 0);
  const entriesSum = modalFinEntries.reduce((sum, r) => sum + (Math.max(0, Number(r.amount) || 0)), 0);
  const combined = Math.round((checkedSum + entriesSum) * 100) / 100;
  const hasAny = modalFinPlanned.some(p => p.checked) || modalFinEntries.length > 0;

  const calcBar = $("#finModalCalcBar");
  if (calcBar) {
    calcBar.innerHTML = `Previstos marcados: <b>${money(checkedSum)}</b> + Extras manuais: <b>${money(entriesSum)}</b> = Total automático: <b>${money(combined)}</b>`;
  }
  if (forceSyncInput && !modalFinManualTotal) {
    $("#finDayTotalInput").value = hasAny ? combined.toFixed(2) : "";
  }
  return { checkedSum, entriesSum, combined, hasAny };
}

function renderFinModalPlanned() {
  const box = $("#finModalPlannedBox");
  if (!box) return;
  if (!modalFinPlanned.length) {
    box.innerHTML = `<div class="muted small">Não há gastos específicos previstos (ingressos, combustível, pedágios, passagens) para este dia.</div>`;
    return;
  }
  box.innerHTML = `<div class="route-head-row"><strong><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='20 6 9 17 4 12'/></svg> Gastos Previstos neste Dia</strong><span class="muted small">Marque se realizado ou clique em p/ alterar o valor</span></div>` +
    modalFinPlanned.map((it, i) => `
      <div class="fin-planned-row${it.checked ? " is-checked" : ""}" data-fpi="${i}">
        <label class="fin-planned-chk-lbl">
          <input type="checkbox" data-fp="chk"${it.checked ? " checked" : ""}>
          <div style="min-width:0">
            <div class="fin-planned-name">${it.icon} ${esc(it.label)}</div>
            <div class="fin-planned-orig">Previsto: ${money(it.plannedAmount)}</div>
          </div>
        </label>
        <div class="fin-planned-right">
          ${it.isEditing
            ? `<input type="number" step="0.01" min="0" class="fin-planned-edit-input" data-fp="amt" value="${Number(it.actualAmount).toFixed(2)}" aria-label="Valor real">`
            : `<span class="fin-planned-val">${money(it.actualAmount)}</span>`}
          <button type="button" class="icon-btn" data-fp="edit" title="Editar valor real deste item"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'/></svg></button>
        </div>
      </div>`).join("");

  box.querySelectorAll('input[data-fp="chk"]').forEach(chk => {
    chk.onchange = () => {
      const idx = parseInt(chk.closest(".fin-planned-row").dataset.fpi, 10);
      modalFinPlanned[idx].checked = chk.checked;
      modalFinManualTotal = false;
      chk.closest(".fin-planned-row").classList.toggle("is-checked", chk.checked);
      recalcFinModalTotal(true);
    };
  });
  box.querySelectorAll('button[data-fp="edit"]').forEach(btn => {
    btn.onclick = () => {
      const idx = parseInt(btn.closest(".fin-planned-row").dataset.fpi, 10);
      modalFinPlanned[idx].isEditing = !modalFinPlanned[idx].isEditing;
      renderFinModalPlanned();
      if (modalFinPlanned[idx].isEditing) {
        const inp = box.querySelector(`.fin-planned-row[data-fpi="${idx}"] input[data-fp="amt"]`);
        if (inp) { inp.focus(); inp.select(); }
      }
    };
  });
  box.querySelectorAll('input[data-fp="amt"]').forEach(inp => {
    inp.oninput = () => {
      const idx = parseInt(inp.closest(".fin-planned-row").dataset.fpi, 10);
      modalFinPlanned[idx].actualAmount = Math.max(0, parseFloat(inp.value) || 0);
      modalFinPlanned[idx].checked = true;
      modalFinManualTotal = false;
      const row = inp.closest(".fin-planned-row");
      const chk = row.querySelector('input[data-fp="chk"]');
      if (chk) chk.checked = true;
      row.classList.add("is-checked");
      recalcFinModalTotal(true);
    };
  });
}

function renderFinModalEntries() {
  const box = $("#finModalEntriesRows");
  if (!box) return;
  if (!modalFinEntries.length) {
    box.innerHTML = `<p class="muted small">Nenhum gasto manual extra lançado neste dia.</p>`;
    return;
  }
  const cats = ["Alimentação", "Combustível", "Pedágio", "Ingresso/Lazer", "Hospedagem", "Compras/Outro"];
  box.innerHTML = modalFinEntries.map((en, i) => `
    <div class="fin-entry-row" data-fi="${i}">
      <select data-fe="cat">${cats.map(c => `<option value="${c}"${en.cat === c ? " selected" : ""}>${c}</option>`).join("")}</select>
      <input type="text" data-fe="desc" value="${esc(en.desc || "")}" placeholder="Ex: Almoço / Posto">
      <input type="number" step="0.01" min="0" data-fe="amount" value="${en.amount ?? ""}" placeholder="R$ 0,00">
      <button type="button" class="icon-btn" data-frem="${i}" title="Remover"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
    </div>`).join("");

  box.querySelectorAll("[data-fe]").forEach(el => {
    el.oninput = () => {
      const idx = parseInt(el.closest(".fin-entry-row").dataset.fi, 10);
      modalFinEntries[idx][el.dataset.fe] = el.dataset.fe === "amount" ? (el.value === "" ? "" : parseFloat(el.value) || 0) : el.value;
      modalFinManualTotal = false;
      recalcFinModalTotal(true);
    };
  });
  box.querySelectorAll("[data-frem]").forEach(btn => {
    btn.onclick = () => {
      modalFinEntries.splice(parseInt(btn.dataset.frem, 10), 1);
      renderFinModalEntries();
      modalFinManualTotal = false;
      recalcFinModalTotal(true);
    };
  });
}

function openFinanceDayModal(iso) {
  if (isMultiTripMode()) {
    return toast("Em modo multi-viagens, selecione apenas 1 viagem no topo para lançar gastos diários.");
  }
  const s = sorted();
  const t = totals();
  const data = computeFinancialTimeline(s, t);
  const dayObj = data.daysList.find(d => d.iso === iso);
  if (!dayObj) return;

  activeFinanceDate = iso;
  $("#finModalTitle").textContent = `${WD[dayObj.date.getDay()]}, ${fmtBR(iso)}`;
  const targetVal = dayObj.hasActual ? dayObj.goalTarget : dayObj.adjustedTarget;
  $("#finModalSummary").innerHTML = `
    <div><b>Previsto original do dia:</b> ${money(dayObj.plannedBase)}</div>
    <div><b>Meta atual p/ este dia (c/ economia e redistribuição):</b> <span style="color:var(--accent2);font-weight:700">${money(targetVal)}</span></div>`;

  const rec = (state.finance && state.finance.dailyRecords && state.finance.dailyRecords[iso]) || {};
  const checkedMap = rec.checkedPlanned && typeof rec.checkedPlanned === "object" ? rec.checkedPlanned : {};
  modalFinPlanned = dayObj.items
    .filter(it => it.checkable)
    .map(it => {
      const st = checkedMap[it.key];
      const hasCustom = st && st.actualAmount !== null && st.actualAmount !== undefined && st.actualAmount !== "";
      return {
        key: it.key,
        icon: it.icon,
        label: it.label,
        plannedAmount: it.amount,
        checked: Boolean(st && st.checked),
        actualAmount: hasCustom ? Math.max(0, Number(st.actualAmount) || 0) : it.amount,
        isEditing: false
      };
    });

  modalFinEntries = Array.isArray(rec.entries) ? clone(rec.entries) : [];
  modalFinManualTotal = Boolean(rec.manualTotalOverride);
  renderFinModalPlanned();
  renderFinModalEntries();

  if (rec.manualTotalOverride && rec.spent != null && rec.spent !== "") {
    $("#finDayTotalInput").value = Number(rec.spent).toFixed(2);
    recalcFinModalTotal(false);
  } else {
    const res = recalcFinModalTotal(true);
    if (!res.hasAny && dayObj.hasActual) {
      $("#finDayTotalInput").value = dayObj.actualSpent.toFixed(2);
    }
  }
  $("#finDayNoteInput").value = rec.note || "";
  $("#btnFinClearDay").hidden = !dayObj.hasActual;
  $("#financeDayModal").showModal();
}

/* ---------- TABELA ---------- */
function renderTable(s, t) {
  const q = ($("#search").value || "").toLowerCase();
  const filtered = filterByTagSet(filterByTypeSet(s, tableFilterTypes), tableFilterTags);
  const rows = filtered.filter(a => !q || (label(a) + " " + (a.notes || "") + " " + (Array.isArray(a.tags) ? a.tags.join(" ") : "") + " " + (getActivityMeta(a)?.tripName || "")).toLowerCase().includes(q));
  const allTypes = Object.keys(window.ACTIVITY_TYPES);
  const multi = isMultiTripMode();

  const ed = (a, f, type = "text", cls = "") =>
    `<td class="ed ${cls}"><input data-id="${a.id}" data-f="${f}" type="${type}" ${type === "number" ? 'step="any"' : ""} value="${esc(f === "drive" || f === "stopTime" ? (a.type === "Viagem" || (isTransitOrShip(a.type) && f === "drive" && a.drive > 0) ? hm(a[f]) : "") : a[f] ?? "")}"></td>`;
  const nameCell = a => multi
    ? `<td class="ed wide"><div style="display:flex;align-items:center;gap:6px">${getTripBadgeHTML(a)}<input data-id="${a.id}" data-f="name" type="text" value="${esc(a.name ?? "")}"></div></td>`
    : ed(a, "name", "text", "wide");
  const typeSel = a =>
    `<td class="ed"><select data-id="${a.id}" data-f="type">${allTypes.map(o => `<option ${o === a.type ? "selected" : ""}>${o}</option>`).join("")}</select></td>`;

  let h = `<thead><tr>
    <th>#</th><th>Tipo</th><th>Início</th><th>Fim</th><th>Dia</th><th>Atividade</th>
    <th>Origem</th><th>Destino</th><th>Dias</th><th>Km</th><th>Direção</th><th>Paradas</th>
    <th>T. Paradas</th><th>Tempo Total</th><th>Recargas</th><th>Km EV</th><th>Km HEV</th>
    <th>Gas. (L)</th><th>Custo Gas.</th><th>Custo EV</th><th>Pedágio</th><th>Extras / Custo</th>
    <th>Total Item</th><th>Tanques</th><th>Observações</th><th>Ações</th>
  </tr></thead><tbody>`;

  rows.forEach((a, i) => {
    const c = calc(a);
    const v = a.type === "Viagem";
    const routeCols = isTravelType(a.type);
    const hasDist = v || isTransitOrShip(a.type);
    h += `<tr>
      <td>${i + 1}</td>
      ${typeSel(a)}
      ${ed(a, "start", "date")}
      ${ed(a, "end", "date")}
      <td>${WD[parseD(a.start).getDay()]}</td>
      ${nameCell(a)}
      ${routeCols ? ed(a, "from") + ed(a, "to") : "<td></td><td></td>"}
      <td class="num">${days(a)}</td>
      ${hasDist ? ed(a, "km", "number") + ed(a, "drive") : "<td></td><td></td>"}
      ${v ? ed(a, "stops", "number") + ed(a, "stopTime") : "<td></td><td></td>"}
      <td class="num">${v ? hm(c.time) : (hasDist && a.drive ? hm(a.drive) : "")}</td>
      ${v ? ed(a, "charges", "number") : "<td></td>"}
      <td class="num">${v ? num(c.ev) : ""}</td>
      <td class="num">${v ? num(c.hev) : ""}</td>
      <td class="num">${v ? num(c.liters, 1) : ""}</td>
      <td class="num">${v ? money(c.fuel) : ""}</td>
      <td class="num">${v ? money(c.charge) : ""}</td>
      ${v ? ed(a, "toll", "number") : "<td></td>"}
      ${ed(a, "extraCost", "number")}
      <td class="num"><b>${money(c.total + c.extra)}</b></td>
      <td class="num">${v ? num(c.tanks, 2) : ""}</td>
      ${ed(a, "notes", "text", "wide")}
      <td>
        ${v ? `<button class="icon-btn" data-gmaps="${a.id}" title="Calcular via Google Maps"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polygon points='3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21'/><line x1='9' y1='3' x2='9' y2='18'/><line x1='15' y1='6' x2='15' y2='21'/></svg></button>` : ""}
        <button class="icon-btn" data-edit="${a.id}" title="Editar"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'/></svg></button>
        <button class="icon-btn" data-del="${a.id}" title="Excluir"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='3 6 5 6 21 6'/><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/><path d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/></svg></button>
      </td>
    </tr>`;
  });

  if (!rows.length) {
    h += `<tr><td colspan="26" style="text-align:center;padding:22px" class="muted">Nenhuma atividade corresponde aos filtros atuais. ${s.length ? `<button type="button" class="link-btn" id="btnTblResetFilter">Limpar filtros</button>` : ""}</td></tr>`;
  }

  h += `</tbody><tfoot><tr>
    <td colspan="9">TOTAL (${t.trips} viagens de carro)</td>
    <td class="num">${num(t.km)}</td>
    <td class="num">${hm(t.drive)}</td>
    <td class="num">${t.stops}</td>
    <td class="num">${hm(t.stopTime)}</td>
    <td class="num">${hm(t.drive + t.stopTime)}</td>
    <td></td>
    <td class="num">${num(t.ev)}</td>
    <td class="num">${num(t.hev)}</td>
    <td class="num">${num(t.liters, 1)}</td>
    <td class="num">${money(t.fuel)}</td>
    <td class="num">${money(t.charge)}</td>
    <td class="num">${money(t.toll)}</td>
    <td class="num">${money(t.activitiesExtra)}</td>
    <td class="num">${money(t.total + t.activitiesExtra)}</td>
    <td class="num">${num(t.tanks, 2)}</td>
    <td colspan="2">${t.liters ? `Média ${num(t.km / t.liters, 1)} km/L` : ""}</td>
  </tr></tfoot>`;

  const tb = $("#mainTable");
  tb.innerHTML = h;
  const tblRst = $("#btnTblResetFilter");
  if (tblRst) tblRst.onclick = resetTableTypeFilter;

  tb.querySelectorAll("[data-f]").forEach(el => {
    el.onchange = () => {
      const ctx = findActivityContext(el.dataset.id);
      if (!ctx?.activity) return;
      const a = ctx.activity;
      if (ctx.trip?.role === "viewer") {
        renderTable(sorted(), totals());
        return toast("Viagem compartilhada somente para visualização.");
      }
      const f = el.dataset.f;
      let val = el.value;
      if (f === "drive" || f === "stopTime") val = parseHM(val);
      else if (el.type === "number") val = val === "" ? 0 : parseFloat(val);
      a[f] = val;
      if (f === "extraCost") {
        a.tickets = val > 0 ? [{ label: "", qty: 1, unitPrice: val }] : [];
      }
      if (f === "start" && (!a.end || a.end < a.start)) a.end = a.start;
      if (f === "end" && a.end < a.start) a.start = a.end;
      if (f === "type" && val === "Viagem" && a.charges == null) a.charges = (ctx.data?.params?.defaultCharges ?? state.params.defaultCharges ?? 1);
      if (f === "drive" && a.type === "Viagem") {
        const auto = computeAutoStops(val);
        a.stops = auto.stops;
        a.stopTime = auto.stopTime;
      }
      saveTripRecord(ctx.trip, "Atualizado");
    };
  });

  tb.querySelectorAll("[data-edit]").forEach(b => { b.onclick = () => openModal(b.dataset.edit); });
  tb.querySelectorAll("[data-del]").forEach(b => { b.onclick = () => delActivity(b.dataset.del); });
  tb.querySelectorAll("[data-gmaps]").forEach(b => { b.onclick = () => recalcSingleTripById(b.dataset.gmaps); });

  const mc = $("#mobileTableCards");
  mc.innerHTML = rows.map(a => {
    const info = getTypeInfo(a.type);
    const c = calc(a);
    const v = a.type === "Viagem";
    const cardTags = Array.isArray(a.tags) && a.tags.length
      ? `<div class="m-card-tags">${a.tags.map(tg => `<span class="tag-mini">${esc(tg)}</span>`).join("")}</div>`
      : "";
    return `<div class="m-card" data-id="${a.id}">
      <div class="m-card-head">
        <strong>${info.icon} ${esc(label(a))} ${getTripBadgeHTML(a)}</strong>
        <span class="chip ${info.cls}">${esc(info.short)}</span>
      </div>
      ${cardTags}
      <div class="m-card-grid">
        <div><span class="muted">Data:</span> ${fmtBR(a.start)}${days(a) > 1 ? ` - ${fmtShortBR(a.end)}` : ""}</div>
        <div><span class="muted">Dias:</span> ${days(a)}</div>
        ${v ? `
          <div><span class="muted">Distância:</span> <b>${num(a.km)} km</b></div>
          <div><span class="muted">Tempo:</span> ${hmHuman(a.drive)} + ${hmHuman(a.stopTime)} (${a.stops}p)</div>
          <div><span class="muted">Pedágio:</span> ${money(a.toll)}</div>
          <div><span class="muted">Total:</span> <b>${money(c.total + c.extra)}</b></div>
        ` : `
          <div><span class="muted">Custo:</span> <b>${money(c.extra)}</b></div>
          <div><span class="muted">Notas:</span> ${esc(a.notes || "-")}</div>
        `}
      </div>
      <div class="inline-actions">
        <button type="button" class="btn ghost small" data-edit="${a.id}"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'/></svg> Editar</button>
        ${v ? `<button type="button" class="btn ghost small" data-gmaps="${a.id}"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polygon points='3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21'/><line x1='9' y1='3' x2='9' y2='18'/><line x1='15' y1='6' x2='15' y2='21'/></svg> Google Maps</button>` : ""}
        <button type="button" class="btn danger-ghost small" data-del="${a.id}"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='3 6 5 6 21 6'/><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/><path d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/></svg></button>
      </div>
    </div>`;
  }).join("") || `<p class="muted">Nenhuma atividade encontrada.</p>`;
  mc.querySelectorAll("[data-edit]").forEach(b => { b.onclick = () => openModal(b.dataset.edit); });
  mc.querySelectorAll("[data-del]").forEach(b => { b.onclick = () => delActivity(b.dataset.del); });
  mc.querySelectorAll("[data-gmaps]").forEach(b => { b.onclick = () => recalcSingleTripById(b.dataset.gmaps); });
}

/* ---------- PARÂMETROS & CENÁRIOS ---------- */
const VEHICLE_PARAM_DEFS = [
  ["evRange", "Autonomia elétrica útil (por carga)", "km"],
  ["hevKmL", "Consumo médio rodoviário (HEV/Gas.)", "km/L"],
  ["bevKwhPer100", "Consumo elétrico (se 100% BEV)", "kWh/100km"],
  ["tank", "Capacidade do tanque", "litros"],
  ["battery", "Capacidade nominal da bateria", "kWh"],
  ["kwhPerCharge", "Energia útil por recarga (20–100%)", "kWh"]
];

const COST_PARAM_DEFS = [
  { group: "vehicle", key: "fuelPrice", label: "Preço médio da gasolina", unit: "R$ / litro", type: "number" },
  { group: "vehicle", key: "kwhPrice", label: "Tarifa média de energia elétrica", unit: "R$ / kWh", type: "number" },
  { group: "params", key: "tollPass", label: "Tag de pedágio (Google Maps)", unit: "passe", type: "select", options: [
    ["BR_SEM_PARAR", "Sem Parar"], ["BR_VELOE", "Veloe"], ["BR_CONECTCAR", "ConectCar"],
    ["BR_TAGGY", "Taggy"], ["BR_MOVE_MAIS", "Move Mais"], ["", "Dinheiro / Sem Tag"]
  ]},
  { group: "params", key: "travelers", label: "Número de viajantes", unit: "pessoas", type: "number" },
  { group: "params", key: "lodgingPerNight", label: "Hospedagem média por noite (férias)", unit: "R$ / noite", type: "number" },
  { group: "params", key: "lodgingNightsOverride", label: "Qtd. de noites (vazio = duração das férias)", unit: "noites (opcional)", type: "number", allowEmpty: true },
  { group: "params", key: "dailyFoodPerPerson", label: "Alimentação estimada por pessoa", unit: "R$ / dia", type: "number" },
  { group: "params", key: "otherFixedBudget", label: "Outros gastos fixos avulsos", unit: "R$ (extras)", type: "number" },
  { group: "params", key: "contingencyPct", label: "Margem para imprevistos", unit: "%", type: "number" }
];

const AUTO_PARAM_DEFS = [
  { key: "stopIntervalHours", label: "Intervalo padrão para paradas", unit: "horas (padrão 4h)", type: "number" },
  { key: "stopDurationMin", label: "Duração padrão de cada parada", unit: "min (padrão 60m = 1h)", type: "number" },
  { key: "defaultCharges", label: "Recargas EV padrão por viagem", unit: "qtd", type: "number" },
  { key: "calendarReminderTime", label: "Lembrete Google Agenda (dia anterior)", unit: "horário (09:00)", type: "time" },
  { key: "trafficAware", label: "Considerar trânsito ao vivo no Maps", unit: "TRAFFIC_AWARE", type: "checkbox" },
  { key: "avoidTolls", label: "Evitar pedágios quando possível", unit: "rota alternativa", type: "checkbox" },
  { key: "avoidHighways", label: "Evitar rodovias", unit: "rota local", type: "checkbox" },
  { key: "avoidFerries", label: "Evitar balsas", unit: "travessias", type: "checkbox" }
];

/* ---------- TELA INICIAL, PADRÃO DE ABERTURA & SINCRONIZAÇÃO DE FILTROS ---------- */
function getModeAvailableMenus(mode) {
  const isPro = mode === "professional";
  const selector = isPro ? "#tabsPro .tab[data-pro-view]" : "#tabs .tab[data-view]";
  const domBtns = [...document.querySelectorAll(selector)].filter(b => {
    const vid = isPro ? b.dataset.proView : b.dataset.view;
    return vid && vid !== "admin" && !b.hidden;
  });
  const list = domBtns.map(b => {
    const id = isPro ? b.dataset.proView : b.dataset.view;
    const lblEl = b.querySelector(".tab-label");
    const label = (lblEl ? lblEl.textContent : b.textContent || id).trim();
    return { id, label };
  });
  const savedOrder = Array.isArray(appearancePrefs[mode]?.menuOrder) ? appearancePrefs[mode].menuOrder : [];
  if (savedOrder.length) {
    const rank = id => {
      const i = savedOrder.indexOf(id);
      return i >= 0 ? i : 999;
    };
    list.sort((a, b) => rank(a.id) - rank(b.id));
  }
  return list;
}

function resolveEffectiveStartupMenu(mode) {
  const isPro = mode === "professional";
  const st = appearancePrefs.startup || {};
  const explicit = isPro ? String(st.proView || "").trim() : String(st.personalView || "").trim();
  const menus = getModeAvailableMenus(mode);
  if (explicit && menus.some(m => m.id === explicit)) return explicit;
  if (menus.length) return menus[0].id;
  return isPro ? "pro-board" : "gantt";
}

function hasAnyDefaultFilter(f) {
  if (!f || typeof f !== "object") return false;
  return Boolean(f.type || f.prio || f.assignee || f.done || f.dateFrom || f.dateTo || f.search || f.tag);
}

function applyStartupPreferencesForMode(mode) {
  const isPro = mode === "professional";
  const st = appearancePrefs.startup || {};
  const targetView = resolveEffectiveStartupMenu(mode);

  if (isPro) {
    if (targetView === "pro-gantt" && window.MyPlanPro?.applyStartupTimelinePrefs) {
      window.MyPlanPro.applyStartupTimelinePrefs(st);
    }
    switchProView(targetView);
    const defF = st.defaultFilters?.professional;
    if (hasAnyDefaultFilter(defF) && window.MyPlanPro?.applyDefaultFilters) {
      window.MyPlanPro.applyDefaultFilters(defF);
    }
  } else {
    if (targetView === "gantt") {
      if (st.personalTimelineMode && ["gantt", "timeline", "annual"].includes(st.personalTimelineMode)) {
        ganttMode = st.personalTimelineMode;
        $("#ganttModeSeg")?.querySelectorAll("button").forEach(b => {
          b.classList.toggle("active", b.dataset.gmode === ganttMode);
        });
      }
      if (typeof st.personalTimelineUnified === "boolean" && Boolean(ganttUnifiedMode) !== st.personalTimelineUnified) {
        toggleUnifiedGanttMode(st.personalTimelineUnified);
      }
    }
    switchAppView(targetView);
    const defF = st.defaultFilters?.personal;
    if (hasAnyDefaultFilter(defF) && window.MyPlanPersonalFilters?.applyDefaultFilters) {
      window.MyPlanPersonalFilters.applyDefaultFilters(defF);
      render();
    }
  }
}

function renderStartupSettingsPanel(hostEl, mode) {
  if (!hostEl) return;
  const isPro = mode === "professional";
  const st = appearancePrefs.startup;
  const syncEnabled = appearancePrefs.filterSync?.[mode] !== false;
  const menus = getModeAvailableMenus(mode);
  const firstMenu = menus[0] || { id: isPro ? "pro-board" : "gantt", label: isPro ? "Quadros" : "Timeline" };
  const selectedMenu = isPro ? (st.proView || "") : (st.personalView || "");
  const effectiveMenu = resolveEffectiveStartupMenu(mode);
  const isTimelineSelected = (effectiveMenu === "pro-gantt" || effectiveMenu === "gantt");
  const defF = st.defaultFilters?.[mode] || { type: "", prio: "", assignee: "", done: "", dateFrom: "", dateTo: "", search: "", tag: "" };

  // Opções de Tipo e Responsável
  let typeOpts = [];
  let assigneeOpts = [];
  if (isPro && window.MyPlanPro?.getAllProTypes) {
    typeOpts = Object.entries(window.MyPlanPro.getAllProTypes()).map(([id, info]) => [id, info.short || info.label || id]);
    const acts = window.MyPlanPro.getProSortedActivities ? window.MyPlanPro.getProSortedActivities() : [];
    assigneeOpts = [...new Set([
      ...(Array.isArray(state.assignees) ? state.assignees : []),
      ...acts.flatMap(a => Array.isArray(a.assignees) ? a.assignees : (a.assignee ? [a.assignee] : []))
    ].filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  } else {
    typeOpts = Object.entries(window.ACTIVITY_TYPES || {}).map(([id, info]) => [id, info.short || info.label || id]);
    const acts = typeof sorted === "function" ? sorted() : [];
    assigneeOpts = [...new Set([
      ...(Array.isArray(state.travelers) ? state.travelers : []),
      ...acts.flatMap(a => Array.isArray(a.assignees) ? a.assignees : (a.assignee ? [a.assignee] : []))
    ].filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  }

  const menuOptsHtml = [
    `<option value="" ${!selectedMenu ? "selected" : ""}>Automático — 1º menu da ordem (${esc(firstMenu.label)})</option>`,
    ...menus.map(m => `<option value="${esc(m.id)}" ${selectedMenu === m.id ? "selected" : ""}>${esc(m.label)}</option>`)
  ].join("");

  const typeOptsHtml = [`<option value="">Todos os tipos</option>`]
    .concat(typeOpts.map(([id, lbl]) => `<option value="${esc(id)}" ${defF.type === id ? "selected" : ""}>${esc(lbl)}</option>`))
    .join("");

  const assigneeOptsHtml = [`<option value="">Todos</option>`]
    .concat(assigneeOpts.map(a => `<option value="${esc(a)}" ${defF.assignee === a ? "selected" : ""}>${esc(a)}</option>`))
    .join("");

  const activeDefCount = [defF.type, defF.prio, defF.assignee, defF.done, (defF.dateFrom || defF.dateTo), defF.search, defF.tag].filter(Boolean).length;

  hostEl.innerHTML = `
    <div class="startup-grid">
      <div class="startup-block">
        <div class="startup-block-title">Entrada da Conta</div>
        <div class="startup-fields">
          <label class="startup-field">
            <span>Modo Inicial Padrão</span>
            <select data-st-default-mode>
              <option value="last" ${st.defaultMode === "last" ? "selected" : ""}>Lembrar último modo usado</option>
              <option value="professional" ${st.defaultMode === "professional" ? "selected" : ""}>Modo Profissional</option>
              <option value="personal" ${st.defaultMode === "personal" ? "selected" : ""}>Modo Pessoal</option>
            </select>
          </label>
          <label class="startup-field">
            <span>Menu Inicial Padrão (${isPro ? "Profissional" : "Pessoal"})</span>
            <select data-st-view>${menuOptsHtml}</select>
          </label>
        </div>
        <div class="startup-subpanel" data-st-timeline-sub ${isTimelineSelected ? "" : "hidden"}>
          <div class="startup-sub-title"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='3' y='4' width='18' height='18' rx='2'/><path d='M16 2v4'/><path d='M8 2v4'/><path d='M3 10h18'/></svg> Sub-opções Padrão da Timeline</div>
          <div class="startup-fields">
            <label class="startup-field">
              <span>Visualização Padrão</span>
              <select data-st-tl-mode>
                <option value="gantt" ${(isPro ? st.proTimelineMode : st.personalTimelineMode) === "gantt" ? "selected" : ""}>Gantt</option>
                <option value="timeline" ${(isPro ? st.proTimelineMode : st.personalTimelineMode) === "timeline" ? "selected" : ""}>Linha do Tempo</option>
                <option value="annual" ${(isPro ? st.proTimelineMode : st.personalTimelineMode) === "annual" ? "selected" : ""}>Calendário Anual</option>
              </select>
            </label>
            ${isPro ? `
            <label class="startup-field">
              <span>Agrupamento Padrão</span>
              <select data-st-tl-group>
                <option value="none" ${st.proTimelineGroup === "none" ? "selected" : ""}>Cronológica</option>
                <option value="column" ${st.proTimelineGroup === "column" ? "selected" : ""}>Por Lista</option>
                <option value="type" ${st.proTimelineGroup === "type" ? "selected" : ""}>Por Tipo de Cartão</option>
              </select>
            </label>` : ""}
          </div>
          <label class="startup-check-row">
            <input type="checkbox" data-st-tl-unified ${(isPro ? st.proTimelineUnified : st.personalTimelineUnified) ? "checked" : ""}>
            <span>Abrir já no modo <strong>Agenda Completa</strong> (todos os planejamentos unificados)</span>
          </label>
        </div>
      </div>

      <div class="startup-block">
        <div class="startup-block-title"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71'/><path d='M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'/></svg> Comportamento dos Filtros entre Menus</div>
        <label class="startup-toggle-row">
          <input type="checkbox" data-st-filter-sync ${syncEnabled ? "checked" : ""}>
          <div>
            <strong>Sincronizar filtros entre todos os menus</strong>
            <div class="muted small">Quando ativado, filtrar em um menu mantém o filtro ativo ao navegar para Timeline, Mapa, Dashboard, Quadros, Viagens e Checklist. Desative para manter filtros independentes por menu.</div>
          </div>
        </label>
      </div>

      <div class="startup-block">
        <div class="startup-block-head">
          <div class="startup-block-title">Filtros Padrão na Abertura ${activeDefCount ? `<span class="badge-pill">${activeDefCount} ativo${activeDefCount > 1 ? "s" : ""}</span>` : ""}</div>
          <div class="startup-block-actions">
            <button type="button" class="btn ghost small" data-st-capture-filters title="Copiar os filtros atualmente ativos no app como padrão"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4'/><polyline points='7 10 12 15 17 10'/><line x1='12' y1='15' x2='12' y2='3'/></svg> Usar filtros atuais</button>
            <button type="button" class="btn ghost small" data-st-clear-filters ${activeDefCount ? "" : "hidden"}>✕ Limpar filtros padrão</button>
          </div>
        </div>
        <div class="startup-filters-grid">
          <label class="startup-field">
            <span>Tipo de Cartão</span>
            <select data-st-df="type">${typeOptsHtml}</select>
          </label>
          <label class="startup-field">
            <span>Status</span>
            <select data-st-df="done">
              <option value="" ${!defF.done ? "selected" : ""}>Todos</option>
              <option value="pending" ${defF.done === "pending" ? "selected" : ""}>Pendentes</option>
              <option value="done" ${defF.done === "done" ? "selected" : ""}>Concluídos</option>
            </select>
          </label>
          <label class="startup-field">
            <span>Responsável / Pessoa</span>
            ${assigneeOpts.length
              ? `<select data-st-df="assignee">${assigneeOptsHtml}</select>`
              : `<input type="text" data-st-df="assignee" value="${esc(defF.assignee)}" placeholder="Nome do responsável">`}
          </label>
          <label class="startup-field">
            <span>Prioridade</span>
            <select data-st-df="prio">
              <option value="" ${!defF.prio ? "selected" : ""}>Todas</option>
              <option value="Alta" ${defF.prio === "Alta" ? "selected" : ""}>Alta</option>
              <option value="Média" ${defF.prio === "Média" ? "selected" : ""}>Média</option>
              <option value="Baixa" ${defF.prio === "Baixa" ? "selected" : ""}>Baixa</option>
            </select>
          </label>
          <label class="startup-field">
            <span>Período (De)</span>
            <input type="date" data-st-df="dateFrom" value="${esc(defF.dateFrom)}">
          </label>
          <label class="startup-field">
            <span>Período (Até)</span>
            <input type="date" data-st-df="dateTo" value="${esc(defF.dateTo)}">
          </label>
          <label class="startup-field startup-field-wide">
            <span>Busca / Palavra-chave Padrão</span>
            <input type="text" data-st-df="search" value="${esc(defF.search)}" placeholder="Ex: Cliente X, Reunião, Hotel...">
          </label>
        </div>
      </div>
    </div>
  `;

  hostEl.querySelector("[data-st-default-mode]").onchange = ev => {
    appearancePrefs.startup.defaultMode = ev.target.value;
    persistAppearance("Modo inicial padrão salvo!");
  };

  hostEl.querySelector("[data-st-view]").onchange = ev => {
    const val = ev.target.value || "";
    if (isPro) appearancePrefs.startup.proView = val;
    else appearancePrefs.startup.personalView = val;
    persistAppearance("Menu inicial padrão salvo!");
    renderStartupSettingsPanel(hostEl, mode);
  };

  const tlModeSel = hostEl.querySelector("[data-st-tl-mode]");
  if (tlModeSel) {
    tlModeSel.onchange = ev => {
      if (isPro) appearancePrefs.startup.proTimelineMode = ev.target.value;
      else appearancePrefs.startup.personalTimelineMode = ev.target.value;
      persistAppearance("Visualização padrão da Timeline salva!");
    };
  }

  const tlGroupSel = hostEl.querySelector("[data-st-tl-group]");
  if (tlGroupSel) {
    tlGroupSel.onchange = ev => {
      appearancePrefs.startup.proTimelineGroup = ev.target.value;
      persistAppearance("Agrupamento padrão da Timeline salvo!");
    };
  }

  const tlUniChk = hostEl.querySelector("[data-st-tl-unified]");
  if (tlUniChk) {
    tlUniChk.onchange = ev => {
      if (isPro) appearancePrefs.startup.proTimelineUnified = ev.target.checked;
      else appearancePrefs.startup.personalTimelineUnified = ev.target.checked;
      persistAppearance("Preferência de Agenda Completa salva!");
    };
  }

  const syncChk = hostEl.querySelector("[data-st-filter-sync]");
  if (syncChk) {
    syncChk.onchange = ev => {
      if (!appearancePrefs.filterSync) appearancePrefs.filterSync = { professional: true, personal: true };
      appearancePrefs.filterSync[mode] = ev.target.checked;
      persistAppearance(ev.target.checked ? "Filtros sincronizados entre todos os menus!" : "Filtros independentes por menu ativados!");
    };
  }

  hostEl.querySelectorAll("[data-st-df]").forEach(el => {
    const key = el.dataset.stDf;
    el.onchange = () => {
      if (!appearancePrefs.startup.defaultFilters) appearancePrefs.startup.defaultFilters = { professional: {}, personal: {} };
      appearancePrefs.startup.defaultFilters[mode][key] = String(el.value || "").trim();
      persistAppearance("Filtros padrão na abertura atualizados!");
      renderStartupSettingsPanel(hostEl, mode);
    };
  });

  const capBtn = hostEl.querySelector("[data-st-capture-filters]");
  if (capBtn) {
    capBtn.onclick = () => {
      let snap = {};
      if (isPro && window.MyPlanPro?.getCurrentFilterSnapshot) {
        const s = window.MyPlanPro.getCurrentFilterSnapshot();
        snap = { type: s.type || "", prio: s.prio || "", assignee: s.assignee || "", done: s.done || "", dateFrom: s.dateFrom || "", dateTo: s.dateTo || "", search: s.search || "", tag: s.tag || "" };
      } else if (window.MyPlanPersonalFilters?.getState) {
        const s = window.MyPlanPersonalFilters.getState();
        snap = { type: s.type || "", prio: s.chkPrio || "", assignee: s.person || "", done: s.doneStatus || "", dateFrom: s.dateFrom || "", dateTo: s.dateTo || "", search: s.search || "", tag: s.tag || "" };
      }
      appearancePrefs.startup.defaultFilters[mode] = snap;
      persistAppearance("Filtros ativos salvos como padrão de abertura!");
      renderStartupSettingsPanel(hostEl, mode);
    };
  }

  const clrBtn = hostEl.querySelector("[data-st-clear-filters]");
  if (clrBtn) {
    clrBtn.onclick = () => {
      appearancePrefs.startup.defaultFilters[mode] = { type: "", prio: "", assignee: "", done: "", dateFrom: "", dateTo: "", search: "", tag: "" };
      persistAppearance("Filtros padrão na abertura limpos!");
      renderStartupSettingsPanel(hostEl, mode);
    };
  }
}

function renderParams() {
  // Modo Profissional (ou estado recém-migrado) não tem veículo/custos pessoais:
  // sem esta proteção, salvar o Perfil quebrava com "reading 'name'" (v105).
  if (!state || typeof state !== "object") return;
  if (!state.vehicle || typeof state.vehicle !== "object") state.vehicle = {};
  if (!state.params || typeof state.params !== "object") state.params = {};
  if (!Array.isArray(state.scenarios)) state.scenarios = [];
  renderRegionSettingsPanel($("#personalRegionHost"), "personal");
  renderAppearancePanel($("#personalAppearanceHost"), "personal");
  renderPersonalVisibleMenusManager();
  renderStartupSettingsPanel($("#personalStartupHost"), "personal");
  window.MyPlanUserAssociationsUI?.renderSettingsCard($("#perUserAssocHost"), activeTrip);
  renderPersonalBoardPrefs();
  const pmNote = $("#paramsMultiNote");
  if (pmNote) {
    if (isMultiTripMode()) {
      pmNote.hidden = false;
      pmNote.innerHTML = `<b>Modo multi-viagens ativo:</b> exibindo os parâmetros da viagem principal (<b>${esc(activeTrip?.name || state.title)}</b>). Selecione 1 viagem específica no topo para editar o veículo/orçamento de outra viagem.`;
    } else {
      pmNote.hidden = true;
      pmNote.innerHTML = "";
    }
  }
  const ptEl = $("#p-planTitle"), vnEl = $("#p-vehicleName"), pwEl = $("#p-powertrain");
  if (document.activeElement !== ptEl) ptEl.value = state.title || "";
  if (document.activeElement !== vnEl) vnEl.value = state.vehicle.name || "";
  if (document.activeElement !== pwEl) pwEl.value = state.vehicle.powertrain || "PHEV";

  $("#vehicleParamsList").innerHTML = VEHICLE_PARAM_DEFS.map(([k, l, u]) => `
    <label class="param-row">
      <span>${l}</span>
      <input type="number" step="any" min="0" data-vg="${k}" value="${state.vehicle[k] ?? 0}">
      <span class="u">${u}</span>
    </label>`).join("");

  $("#costParamsList").innerHTML = COST_PARAM_DEFS.map(d => {
    const val = (state[d.group] || {})[d.key];
    if (d.type === "select") {
      return `<label class="param-row"><span>${d.label}</span>
        <select data-grp="${d.group}" data-k="${d.key}">
          ${d.options.map(([ov, ol]) => `<option value="${ov}" ${val === ov ? "selected" : ""}>${ol}</option>`).join("")}
        </select><span class="u">${d.unit}</span></label>`;
    }
    return `<label class="param-row"><span>${d.label}</span>
      <input type="number" step="any" min="0" data-grp="${d.group}" data-k="${d.key}" ${d.allowEmpty ? 'placeholder="Auto"' : ""} value="${val ?? (d.allowEmpty ? "" : 0)}">
      <span class="u">${d.unit}</span></label>`;
  }).join("");

  $("#automationParamsList").innerHTML = AUTO_PARAM_DEFS.map(d => {
    const val = state.params[d.key];
    if (d.type === "checkbox") {
      return `<label class="param-row"><span>${d.label}</span>
        <input type="checkbox" data-pk="${d.key}" ${val ? "checked" : ""}>
        <span class="u">${d.unit}</span></label>`;
    }
    if (d.type === "time") {
      return `<label class="param-row"><span>${d.label}</span>
        <input type="time" data-pk="${d.key}" value="${val || "09:00"}">
        <span class="u">${d.unit}</span></label>`;
    }
    return `<label class="param-row"><span>${d.label}</span>
      <input type="number" step="any" min="0" data-pk="${d.key}" value="${val ?? 0}">
      <span class="u">${d.unit}</span></label>`;
  }).join("");

  $("#vehicleParamsList").querySelectorAll("[data-vg]").forEach(i => {
    i.onchange = () => { state.vehicle[i.dataset.vg] = parseFloat(i.value) || 0; save("Parâmetro atualizado"); };
  });
  $("#costParamsList").querySelectorAll("[data-grp]").forEach(i => {
    i.onchange = () => {
      const def = COST_PARAM_DEFS.find(x => x.key === i.dataset.k);
      if (i.tagName === "SELECT") state[i.dataset.grp][i.dataset.k] = i.value;
      else if (def?.allowEmpty && i.value === "") state[i.dataset.grp][i.dataset.k] = null;
      else state[i.dataset.grp][i.dataset.k] = parseFloat(i.value) || 0;
      save("Orçamento atualizado");
    };
  });
  $("#automationParamsList").querySelectorAll("[data-pk]").forEach(i => {
    i.onchange = () => {
      state.params[i.dataset.pk] = i.type === "checkbox" ? i.checked : (i.type === "time" ? (i.value || "09:00") : (parseFloat(i.value) || 0));
      save("Regra atualizada");
    };
  });

  const gBadge = $("#geminiStatusBadge");
  if (gBadge) {
    const caps = window.FeriasApi.getServerCaps ? window.FeriasApi.getServerCaps() : { hasGemini: false };
    if (caps.hasGemini) {
      const hint = window.FeriasApi.getUser()?.integrations?.geminiHint || "Servidor";
      gBadge.textContent = `Ativa (${hint})`;
      gBadge.className = "pill";
    } else {
      gBadge.textContent = "Não configurada";
      gBadge.className = "pill warn";
    }
  }

  const keyInput = $("#gmapsKeyInput");
  if (document.activeElement !== keyInput) keyInput.value = window.FeriasMaps.getKey();
  const badge = $("#gmapsKeyBadge");
  if (window.FeriasMaps.hasKey()) {
    badge.textContent = "Configurada";
    badge.className = "pill";
  } else {
    badge.textContent = "Não configurada";
    badge.className = "pill warn";
  }

  const remTime = state.params.calendarReminderTime || "09:00";
  if ($("#calBadge")) $("#calBadge").textContent = `Lembrete dia anterior ${remTime}`;
  const cidInput = $("#calClientIdInput");
  if (cidInput && document.activeElement !== cidInput) {
    cidInput.value = getEffectiveCalendarClientId();
  }

  renderPersonalDriveParams();
  renderParamTickets();
  renderScenarios();
}

function getPersonalDriveConfig() {
  const uInteg = window.FeriasApi?.getUser?.()?.integrations || {};
  const pDrive = (state?.params?.drive && typeof state.params.drive === "object") ? state.params.drive : {};
  const folderUrl = pDrive.folderUrl || uInteg.personalDriveFolderUrl || "";
  const folderId = pDrive.folderId || uInteg.personalDriveFolderId || (window.MyPlanDrive?.extractFolderId ? window.MyPlanDrive.extractFolderId(folderUrl) : "");
  const folderName = pDrive.folderName || uInteg.personalDriveFolderName || "";
  const connectedEmail = window.MyPlanDrive?.getConnectedEmail?.() || pDrive.connectedEmail || uInteg.driveConnectedEmail || "";
  const lastSyncAt = pDrive.lastSyncAt || "";
  return { folderId, folderUrl, folderName, connectedEmail, lastSyncAt };
}

function renderEmailToCardPanel(modeKey) {
  const isPro = modeKey === "professional";
  const prefix = isPro ? "proE2c" : "personalE2c";
  const btnPfx = isPro ? "btnProE2c" : "btnPersonalE2c";
  const panel = $(`#${prefix}Panel`);
  if (!panel) return;
  const trip = activeTrip;
  const addrInp = $(`#${prefix}Address`);
  const enChk = $(`#${prefix}Enabled`);
  const listSel = $(`#${prefix}ListSelect`);
  const btnCopy = $(`#${btnPfx}Copy`);
  const btnEdit = $(`#${btnPfx}EditPrefix`);
  const btnSim = $(`#${btnPfx}Simulate`);

  if (!trip) {
    if (addrInp) addrInp.value = "";
    return;
  }
  const isReadOnly = trip.role === "viewer";
  if (!trip.inboundEmail) {
    const rawName = String(trip.name || trip.data?.title || "projeto")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[\s_]+/g, "_")
      .replace(/[^a-z0-9_-]+/g, "")
      .replace(/^[_-]+|[_-]+$/g, "")
      .slice(0, 40) || "projeto";
    const hostDomain = window.MyPlanInboundDomain || "myplan.digitalinpulse.com.br";
    trip.inboundEmail = `${rawName}@${hostDomain}`;
  }
  if (addrInp) {
    addrInp.value = trip.inboundEmail;
    addrInp.onclick = () => addrInp.select();
  }
  if (enChk) {
    enChk.checked = trip.inboundEmailEnabled !== false;
    enChk.disabled = isReadOnly;
    enChk.onchange = async () => {
      try {
        const res = await window.FeriasApi.updateInboundEmailConfig(trip.id, { enabled: enChk.checked });
        trip.inboundEmailEnabled = res.inboundEmailEnabled;
        toast(res.inboundEmailEnabled ? "Email-to-Card ativado!" : "Email-to-Card desativado.");
      } catch (err) {
        enChk.checked = !enChk.checked;
        toast("" + err.message);
      }
    };
  }
  if (listSel) {
    const cols = isPro
      ? (Array.isArray(trip.data?.columns) && trip.data.columns.length ? trip.data.columns : (window.PRO_DEFAULT_COLUMNS || []))
      : (Array.isArray(trip.data?.personalColumns) && trip.data.personalColumns.length ? trip.data.personalColumns : [
          { id: "pcol_assuntos", title: "Assuntos" },
          { id: "pcol_plan", title: "Planejando" },
          { id: "pcol_conf", title: "Reservado / Confirmado" },
          { id: "pcol_done", title: "Concluído" }
        ]);
    const currentId = trip.inboundListId || (cols[0]?.id || "");
    listSel.innerHTML = cols.map(c => `<option value="${esc(c.id)}">${esc(c.title || c.id)}</option>`).join("");
    listSel.value = cols.some(c => c.id === currentId) ? currentId : (cols[0]?.id || "");
    listSel.disabled = isReadOnly;
    listSel.onchange = async () => {
      try {
        const res = await window.FeriasApi.updateInboundEmailConfig(trip.id, { listId: listSel.value });
        trip.inboundListId = res.inboundListId;
        toast("Lista de destino atualizada!");
      } catch (err) {
        toast("" + err.message);
      }
    };
  }
  if (btnCopy) {
    btnCopy.onclick = async () => {
      const val = (addrInp?.value || trip.inboundEmail || "").trim();
      if (!val || !val.includes("@")) return;
      try {
        if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(val);
      } catch {}
      const span = btnCopy.querySelector("span");
      const prev = span ? span.textContent : "";
      if (span) span.textContent = window.MyPlanI18n?.t?.("common.copied", "Copiado!") || "Copiado!";
      toast(window.MyPlanI18n?.t?.("e2c.copiedToast", "E-mail do projeto copiado!") || "E-mail do projeto copiado!");
      setTimeout(() => { if (span && prev) span.textContent = prev; }, 1800);
    };
  }
  if (btnEdit) {
    btnEdit.disabled = isReadOnly;
    btnEdit.onclick = async () => {
      const curLocal = String(trip.inboundEmail || "").split("@")[0] || "";
      const tr = (k, fb) => (window.MyPlanI18n?.t ? window.MyPlanI18n.t(k, null, fb) : fb);
      const nextPfx = prompt(tr("e2c.prefixPrompt", "Novo prefixo do e-mail (letras, números, _ e -):"), curLocal);
      if (!nextPfx || !nextPfx.trim() || nextPfx.trim() === curLocal) return;
      try {
        const res = await window.FeriasApi.updateInboundEmailConfig(trip.id, { prefix: nextPfx.trim() });
        trip.inboundEmail = res.inboundEmail;
        if (addrInp) addrInp.value = res.inboundEmail;
        toast(tr("e2c.prefixSaved", "Endereço do e-mail para cartões atualizado!"));
      } catch (err) {
        toast("" + err.message);
      }
    };
  }
  // C2: política de remetentes (membros + lista permitida, ou qualquer remetente)
  const policySel = $(`#${prefix}SenderPolicy`);
  const allowTa = $(`#${prefix}AllowedSenders`);
  const btnSaveSenders = $(`#${btnPfx}SaveSenders`);
  const tE2c = (k, fb) => window.MyPlanI18n?.t?.(k, fb) || fb;
  if (policySel) {
    policySel.value = trip.inboundSenderPolicy === "any" ? "any" : "members";
    policySel.disabled = isReadOnly;
  }
  if (allowTa) {
    allowTa.value = (Array.isArray(trip.inboundAllowedSenders) ? trip.inboundAllowedSenders : []).join("\n");
    allowTa.disabled = isReadOnly;
  }
  if (btnSaveSenders) {
    btnSaveSenders.disabled = isReadOnly;
    btnSaveSenders.onclick = async () => {
      btnSaveSenders.disabled = true;
      try {
        const res = await window.FeriasApi.updateInboundEmailConfig(trip.id, {
          senderPolicy: policySel?.value === "any" ? "any" : "members",
          allowedSenders: String(allowTa?.value || "").split(/[\s,;]+/).filter(Boolean)
        });
        trip.inboundSenderPolicy = res.inboundSenderPolicy || policySel?.value || "members";
        trip.inboundAllowedSenders = Array.isArray(res.inboundAllowedSenders) ? res.inboundAllowedSenders : [];
        if (allowTa) allowTa.value = trip.inboundAllowedSenders.join("\n");
        toast(tE2c("e2c.sendersSaved", "Remetentes do Email-to-Card atualizados!"));
      } catch (err) {
        toast("" + err.message);
      } finally {
        btnSaveSenders.disabled = isReadOnly;
      }
    };
  }
  if (btnSim) {
    btnSim.disabled = isReadOnly;
    btnSim.onclick = async () => {
      btnSim.disabled = true;
      try {
        const res = await window.FeriasApi.simulateInboundEmail(trip.id);
        await refreshTripsAndLoad(trip.id);
        window.MyPlanNotifications?.refresh?.();
        toast(`Cartão "${res.card?.name || "Teste"}" criado via Email-to-Card!`);
      } catch (err) {
        toast("" + err.message);
      } finally {
        btnSim.disabled = isReadOnly;
      }
    };
  }
}

window.renderEmailToCardPanels = function () {
  renderEmailToCardPanel("personal");
  renderEmailToCardPanel("professional");
};

function renderPersonalDriveParams() {
  renderEmailToCardPanel("personal");
  const panel = $("#personalDriveParamsPanel");
  if (!panel) return;
  const cfg = getPersonalDriveConfig();
  const liveConnected = Boolean(window.MyPlanDrive?.isConnected?.());
  const badge = $("#personalDriveStatusBadge");
  const accInfo = $("#personalDriveAccountInfo");
  const btnConn = $("#btnPersonalDriveConnect");
  const btnDisc = $("#btnPersonalDriveDisconnect");
  const folderInp = $("#personalDriveFolderInput");
  const lastSyncEl = $("#personalDriveLastSyncInfo");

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

function renderParamTickets() {
  const listEl = $("#paramTicketsList");
  const dateInp = $("#pt-start");
  if (dateInp && !dateInp.value) {
    dateInp.value = (sorted()[0] && sorted()[0].start) || fmtISO(new Date());
  }
  if (!listEl) return;
  const ticketItems = sorted().filter(a => a.extraCost > 0 || ["Ingresso", "Voo", "Trem", "Ônibus", "Navio", "Hospedagem", "Evento", "Passeio"].includes(a.type));
  if (!ticketItems.length) {
    listEl.innerHTML = `<p class="muted small">Nenhum ingresso, passagem ou reserva cadastrado ainda.</p>`;
    return;
  }
  listEl.innerHTML = ticketItems.map(a => {
    const info = getTypeInfo(a.type);
    const tktNote = formatTicketsNote(a);
    return `<div class="param-ticket-row">
      <div class="param-ticket-info">
        <span class="chip ${info.cls}">${info.icon} ${esc(info.short)}</span>
        <strong class="param-ticket-title">${esc(label(a))}</strong>
        <span class="muted small">${fmtBR(a.start)}${tktNote ? ` · ${esc(tktNote)}` : ""}</span>
      </div>
      <div class="inline-actions">
        <b>${money(a.extraCost || 0)}</b>
        <button type="button" class="icon-btn" data-ptedit="${a.id}" title="Editar"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'/></svg></button>
        <button type="button" class="icon-btn" data-ptdel="${a.id}" title="Excluir"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='3 6 5 6 21 6'/><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/><path d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/></svg></button>
      </div>
    </div>`;
  }).join("");
  listEl.querySelectorAll("[data-ptedit]").forEach(b => b.onclick = () => openModal(b.dataset.ptedit));
  listEl.querySelectorAll("[data-ptdel]").forEach(b => b.onclick = () => delActivity(b.dataset.ptdel));
}

function applyVehicleSpecToState(spec, sourceLabel) {
  if (!spec || typeof spec !== "object") return;
  state.vehicle.name = spec.name || state.vehicle.name;
  const vn = $("#p-vehicleName");
  if (vn) {
    vn.value = state.vehicle.name;
    vn.blur();
  }
  if (["PHEV", "HEV", "COMBUSTION", "BEV"].includes(spec.powertrain)) state.vehicle.powertrain = spec.powertrain;
  for (const k of ["evRange", "hevKmL", "bevKwhPer100", "tank", "battery", "kwhPerCharge"]) {
    if (spec[k] != null && !Number.isNaN(Number(spec[k]))) {
      state.vehicle[k] = Number(spec[k]);
    }
  }
  const tag = $("#vehicleSourceTag");
  if (tag && sourceLabel) tag.textContent = sourceLabel;
  save(`${state.vehicle.name}: especificações preenchidas (${sourceLabel || "auto"})`);
}

function renderScenarios() {
  const baseTotal = totals(state.vehicle.hevKmL).total;
  let h = "";
  state.scenarios.forEach(sc => {
    const kmL = sc.kmL || state.vehicle.hevKmL;
    const t = totals(kmL);
    const diff = t.total - baseTotal;
    const diffTxt = Math.abs(diff) < 0.05 ? "Base" : `${diff > 0 ? "+" : ""}${money(diff)}`;
    h += `<div class="scen">
      <div class="scen-top">
        <input class="scen-name" data-s="${sc.id}" data-k="name" value="${esc(sc.name)}" aria-label="Nome do cenário">
        <button type="button" class="icon-btn" data-sdel="${sc.id}" title="Excluir cenário"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='3 6 5 6 21 6'/><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/><path d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/></svg></button>
      </div>
      <div class="scen-metrics">
        <label class="scen-metric"><span>km/L</span><input data-s="${sc.id}" data-k="kmL" type="number" step="any" value="${sc.kmL ?? ""}" placeholder="${state.vehicle.hevKmL}"></label>
        <div class="scen-metric"><span>Litros</span><b>${num(t.liters, 1)} L</b></div>
        <div class="scen-metric"><span>Gasolina</span><b>${money(t.fuel)}</b></div>
        <div class="scen-metric"><span>Total viagens*</span><b class="tot">${money(t.total)}</b><small class="muted">${diffTxt}</small></div>
      </div>
    </div>`;
  });
  const box = $("#scenarios");
  box.innerHTML = h;
  box.querySelectorAll("[data-s]").forEach(i => {
    i.onchange = () => {
      const sc = state.scenarios.find(x => x.id === i.dataset.s);
      sc[i.dataset.k] = i.dataset.k === "kmL" ? (i.value ? parseFloat(i.value) : null) : i.value;
      save("Cenário atualizado");
    };
  });
  box.querySelectorAll("[data-sdel]").forEach(b => {
    b.onclick = () => { state.scenarios = state.scenarios.filter(x => x.id !== b.dataset.sdel); save("Cenário removido"); };
  });
}

/* ---------- CHECKLIST (DRAG-AND-DROP PRIORIDADE + BOTÕES) ---------- */
function reorderChecklistItems(fromId, toId) {
  if (!fromId || !toId || fromId === toId) return;
  const fromIdx = state.checklist.findIndex(x => x.id === fromId);
  const toIdx = state.checklist.findIndex(x => x.id === toId);
  if (fromIdx < 0 || toIdx < 0) return;
  const [moved] = state.checklist.splice(fromIdx, 1);
  state.checklist.splice(toIdx, 0, moved);
  save("Ordem de prioridade atualizada");
}

function moveChecklistStep(id, delta) {
  const idx = state.checklist.findIndex(x => x.id === id);
  const next = idx + delta;
  if (idx < 0 || next < 0 || next >= state.checklist.length) return;
  const [moved] = state.checklist.splice(idx, 1);
  state.checklist.splice(next, 0, moved);
  save("Ordem atualizada");
}

let personalPendingPromoteSubtask = null;

function startPromotePersonalSubtask({ kind = "card-subtask", cardId, cardName, subtaskId, subtaskIdx, manualId, text, dueDate, notes }) {
  const cleanText = String(text || "").trim();
  if (!cleanText) return toast("O item do checklist está vazio.");
  const dlg = $("#modal");
  let srcCardId = cardId || editing || "";
  let srcCardName = cardName || $("#f-name")?.value?.trim() || "Cartão original";
  let srcTripRef = editingTripRef || activeTrip;

  if (dlg && dlg.open) {
    if (editing) {
      const ctx = findActivityContext(editing);
      if (ctx?.activity) {
        ctx.activity.subtasks = clone(modalSubtasks);
        srcTripRef = ctx.trip || srcTripRef;
        srcCardName = ctx.activity.name || srcCardName;
      }
    }
    personalModalSaving = true;
    dlg.close();
    personalModalSaving = false;
  } else if (srcCardId) {
    const ctx = findActivityContext(srcCardId);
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
  openModal(null);
  personalPendingPromoteSubtask = pending;
  if ($("#f-name")) $("#f-name").value = cleanText;
  if (cleanDue) {
    if ($("#f-start")) $("#f-start").value = cleanDue;
    if ($("#f-end")) $("#f-end").value = cleanDue;
  }
  if (notes && $("#f-notes") && !$("#f-notes").value) {
    $("#f-notes").value = String(notes);
  }
  const banner = $("#actPromoteBanner");
  if (banner) {
    banner.innerHTML = `<span><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><line x1='7' y1='17' x2='17' y2='7'/><polyline points='7 7 17 7 17 17'/></svg> Convertendo item do checklist de <b>${esc(srcCardName)}</b> em novo cartão — o item será removido da origem ao salvar.</span>`;
    banner.hidden = false;
  }
  personalModalInitialSnap = getPersonalModalSnapshot();
}

function completePromotePersonalSubtask(savedTargetTrip) {
  if (!personalPendingPromoteSubtask) return false;
  const info = personalPendingPromoteSubtask;
  personalPendingPromoteSubtask = null;
  const banner = $("#actPromoteBanner");
  if (banner) { banner.hidden = true; banner.innerHTML = ""; }
  if (info.kind === "manual" && info.manualId) {
    if (Array.isArray(state.checklist)) {
      const before = state.checklist.length;
      state.checklist = state.checklist.filter(x => x.id !== info.manualId);
      return state.checklist.length !== before;
    }
    return false;
  }
  if (!info.sourceCardId) return false;
  const ctx = findActivityContext(info.sourceCardId);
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
    const srcTrip = ctx?.trip || info.sourceTripRef;
    if (srcTrip && savedTargetTrip && srcTrip.id !== savedTargetTrip.id) {
      saveTripRecord(srcTrip, "", true);
    }
    return true;
  }
  return false;
}

function renderChecklist() {
  const rootEl = $("#view-checklist");
  if (!rootEl || !window.MyPlanChecklists?.renderGlobalChecklist) return;
  const acts = sorted();
  const cols = ensurePersonalBoardColumns();
  const allTags = getAllAvailableTags(acts);

  if (typeof personalUnifiedFilter !== "undefined" && window.MyPlanChecklists?.setExternalFilters) {
    window.MyPlanChecklists.setExternalFilters("personal", {
      search: personalUnifiedFilter.search || "",
      status: personalUnifiedFilter.doneStatus || "",
      prio: personalUnifiedFilter.chkPrio || "",
      kind: personalUnifiedFilter.chkKind || "",
      type: personalUnifiedFilter.type || "",
      list: personalUnifiedFilter.list || "",
      person: personalUnifiedFilter.person || "",
      tag: personalUnifiedFilter.tag || "",
      year: personalUnifiedFilter.year || "",
      month: personalUnifiedFilter.month || "",
      dateFrom: personalUnifiedFilter.dateFrom || "",
      dateTo: personalUnifiedFilter.dateTo || ""
    });
  }

  window.MyPlanChecklists.renderGlobalChecklist({
    scope: "personal",
    rootEl,
    activities: acts,
    manualChecklist: state.checklist || [],
    allTypes: Object.values(window.ACTIVITY_TYPES || {}),
    allLists: cols,
    allAssignees: [],
    allTags,
    getTypeInfo: getPersonalAnnualTypeInfo,
    getListName: card => (cols.find(c => c.id === card.personalColId)?.title || ""),
    getAssignees: () => [],
    fmtBR,
    onOpenCard: cid => openModal(cid),
    onPromoteSubtask: info => startPromotePersonalSubtask(info),
    onEditManual: id => openCheckModal(id),
    onDeleteManual: id => {
      const it = (state.checklist || []).find(x => x.id === id);
      if (!confirm(`Excluir o item "${it?.item || "selecionado"}" do checklist?`)) return;
      state.checklist = (state.checklist || []).filter(x => x.id !== id);
      save("Item removido");
    },
    onSave: msg => save(msg)
  });
}

let editingCheckId = null;
function openCheckModal(id) {
  const item = id ? state.checklist.find(x => x.id === id) : null;
  editingCheckId = item ? item.id : null;
  const dl = $("#checkCats");
  if (dl) {
    const cats = appMode === "professional"
      ? ["Escopo", "Financeiro", "Operacional", "Entrega", "Viagem Corp.", "Reunião", "Geral"]
      : ["Geral", "Recarga EV", "Veículo", "Pedágio", "Documentos", "Hospedagem", "Eventos", "Roteiro", "Bagagem"];
    dl.innerHTML = cats.map(c => `<option value="${esc(c)}">`).join("");
  }
  $("#checkModalTitle").textContent = item ? "Editar item do checklist" : "Novo item do checklist";
  $("#c-item").value = item ? item.item : "";
  $("#c-cat").value = item ? item.cat : (appMode === "professional" ? "Operacional" : "Geral");
  $("#c-prio").value = item ? item.prio : "Média";
  $("#c-status").value = item ? item.status : "Pendente";
  $("#c-notes").value = item ? (item.notes || "") : "";
  $("#btnCheckDelete").style.visibility = item ? "visible" : "hidden";
  $("#checkModal").showModal();
  setTimeout(() => $("#c-item").focus(), 40);
}

/* ---------- MODAL ATIVIDADE + MAPS + ANEXOS + AGENDA ---------- */
let editing = null;
let modalDraftId = "";
let modalAttachments = [];
let modalTickets = [];
let modalQrPayload = "";
let modalQrFormat = "";
let modalStartTime = "";
let stopsManualOverride = false;
let lastRouteKey = "";
let acFromCtrl = null;
let acToCtrl = null;
let acTFromCtrl = null;
let acTToCtrl = null;

function renderModalQrBadge() {
  const wrap = $("#f-qrBadgeWrap");
  const prev = $("#f-qrPreviewTxt");
  if (!wrap) return;
  const hasQr = Boolean(String(modalQrPayload || "").trim());
  wrap.hidden = !hasQr;
  if (prev) {
    const clean = String(modalQrPayload || "").trim();
    prev.textContent = hasQr ? `(${clean.slice(0, 32)}${clean.length > 32 ? "…" : ""})` : "";
  }
}

let acFlightFromCtrl = null;
let acFlightToCtrl = null;
let acLocCtrl = null;
let modalPlaceCoords = { from: null, to: null, location: null };

async function captureModalPlaceMeta(slot, inputEl) {
  const val = String(inputEl?.value || "").trim();
  if (!val) { modalPlaceCoords[slot] = null; return; }
  try {
    let info = null;
    if (window.FeriasMaps?.resolvePlaceStandard) {
      info = await window.FeriasMaps.resolvePlaceStandard(val).catch(() => null);
    }
    if (!info && window.FeriasMaps?.geocodeLocation) {
      info = await window.FeriasMaps.geocodeLocation(val).catch(() => null);
    }
    if (info && isFinite(Number(info.lat)) && isFinite(Number(info.lng))) {
      modalPlaceCoords[slot] = {
        lat: Number(info.lat),
        lng: Number(info.lng),
        placeId: String(info.placeId || info.place_id || "")
      };
    }
  } catch {}
}

function initAutocompleteControllers() {
  if (!acFromCtrl && $("#f-from")) acFromCtrl = window.FeriasMaps.attachAutocomplete($("#f-from"), $("#ac-from"), () => { captureModalPlaceMeta("from", $("#f-from")); maybeAutoComputeRoute(true); });
  if (!acToCtrl && $("#f-to")) acToCtrl = window.FeriasMaps.attachAutocomplete($("#f-to"), $("#ac-to"), () => { captureModalPlaceMeta("to", $("#f-to")); maybeAutoComputeRoute(true); });
  if (!acTFromCtrl && $("#f-transitFrom")) acTFromCtrl = window.FeriasMaps.attachAutocomplete($("#f-transitFrom"), $("#ac-tfrom"), () => { captureModalPlaceMeta("from", $("#f-transitFrom")); computeModalTransitRoute(false); });
  if (!acTToCtrl && $("#f-transitTo")) acTToCtrl = window.FeriasMaps.attachAutocomplete($("#f-transitTo"), $("#ac-tto"), () => { captureModalPlaceMeta("to", $("#f-transitTo")); computeModalTransitRoute(false); });
  if (!acFlightFromCtrl && $("#f-flightFrom")) acFlightFromCtrl = window.FeriasMaps.attachAutocomplete($("#f-flightFrom"), $("#ac-flightFrom"), () => captureModalPlaceMeta("from", $("#f-flightFrom")));
  if (!acFlightToCtrl && $("#f-flightTo")) acFlightToCtrl = window.FeriasMaps.attachAutocomplete($("#f-flightTo"), $("#ac-flightTo"), () => captureModalPlaceMeta("to", $("#f-flightTo")));
  if (!acLocCtrl && $("#f-location")) acLocCtrl = window.FeriasMaps.attachAutocomplete($("#f-location"), $("#ac-location"), () => captureModalPlaceMeta("location", $("#f-location")));
}

function getTicketBoxTitle(type) {
  if (type === "Viagem") return "Gastos extras na viagem (opcional — ex: estacionamento, lanche, balsa)";
  if (type === "Voo") return "Passagens aéreas & Tarifas (Adulto / Criança / Bagagem)";
  if (type === "Trem") return "Passagens de Trem (Inteira / Meia / Classe)";
  if (type === "Ônibus") return "Passagens de Ônibus (Inteira / Meia / Leito)";
  if (type === "Navio") return "Passagens de Navio / Cruzeiro / Cabine";
  if (type === "Hospedagem") return "Diárias, Quartos & Taxas";
  return "Quantidade & Valores (ex: Inteira, Meia, VIP...)";
}

function calcTicketsTotal(rows) {
  return rows.reduce((sum, r) => sum + Math.max(0, Number(r.qty) || 0) * Math.max(0, Number(r.unitPrice) || 0), 0);
}

function renderTicketRows() {
  const box = $("#ticketsRows");
  if (!box) return;
  if (!modalTickets.length) {
    modalTickets = [{ label: "", qty: 1, unitPrice: "" }];
  }
  box.innerHTML = modalTickets.map((t, idx) => {
    const sub = Math.max(0, Number(t.qty) || 0) * Math.max(0, Number(t.unitPrice) || 0);
    return `<div class="ticket-row" data-tidx="${idx}">
      <input type="text" data-tk="label" placeholder="Tipo (ex: Inteira, Meia, Adulto...)" value="${esc(t.label || "")}">
      <input type="number" min="1" step="1" data-tk="qty" placeholder="Qtd" title="Quantidade" value="${t.qty ?? 1}">
      <input type="number" min="0" step="any" data-tk="unitPrice" placeholder="Valor unit. R$" title="Valor por unidade" value="${t.unitPrice === "" || t.unitPrice == null ? "" : t.unitPrice}">
      <span class="ticket-sub">= ${money(sub)}</span>
      <button type="button" class="icon-btn" data-tdel="${idx}" title="Remover faixa" ${modalTickets.length === 1 && !t.unitPrice ? "style='opacity:0.35'" : ""}><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='3 6 5 6 21 6'/><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/><path d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/></svg></button>
    </div>`;
  }).join("");

  box.querySelectorAll(".ticket-row").forEach(rowEl => {
    const idx = parseInt(rowEl.dataset.tidx, 10);
    rowEl.querySelectorAll("[data-tk]").forEach(inp => {
      inp.addEventListener("input", () => {
        const k = inp.dataset.tk;
        modalTickets[idx][k] = k === "label" ? inp.value : (inp.value === "" ? "" : parseFloat(inp.value));
        const subEl = rowEl.querySelector(".ticket-sub");
        if (subEl) {
          const sub = Math.max(0, Number(modalTickets[idx].qty) || 0) * Math.max(0, Number(modalTickets[idx].unitPrice) || 0);
          subEl.textContent = `= ${money(sub)}`;
        }
        updateModalPreview();
      });
    });
  });

  box.querySelectorAll("[data-tdel]").forEach(btn => {
    btn.onclick = () => {
      const idx = parseInt(btn.dataset.tdel, 10);
      if (modalTickets.length <= 1) modalTickets = [{ label: "", qty: 1, unitPrice: "" }];
      else modalTickets.splice(idx, 1);
      renderTicketRows();
      updateModalPreview();
    };
  });
}

function renderModalAttachments() {
  const list = $("#modalAttachList");
  const aiBtn = $("#btnActAiReadAttachments");
  const accBadge = $("#pmobAccAttachBadge");
  const linkedRichDocs = window.MyPlanDocEditor?.getCardRichDocs?.(editingTripRef || activeTrip, editing || modalDraftId || "") || [];
  if (accBadge) accBadge.textContent = String(modalAttachments.length + linkedRichDocs.length);
  if (aiBtn) aiBtn.disabled = (modalAttachments.length + (Array.isArray(modalTravelTickets) ? modalTravelTickets.length : 0)) === 0;
  if (!list) return;
  if (!modalAttachments.length && !linkedRichDocs.length) {
    list.innerHTML = `<div class="muted small">Nenhum documento anexado.</div>`;
    return;
  }
  const richDocsHtml = linkedRichDocs.map(rd => `
    <div class="attach-item is-richdoc">
      <button type="button" class="link-btn" data-mrdoc-open="${esc(rd.id)}" style="text-align:left;font-weight:600">
        <svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z'/><polyline points='14 2 14 8 20 8'/><line x1='16' y1='13' x2='8' y2='13'/><line x1='16' y1='17' x2='8' y2='17'/></svg>
        ${esc(rd.title || "Documento")} <span class="rdoc-badge-native">Doc</span>
      </button>
      <div class="inline-actions" style="gap:4px">
        <button type="button" class="icon-btn" data-mrdoc-pdf="${esc(rd.id)}" title="Exportar PDF"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M12 18v-6'/><path d='m9 15 3 3 3-3'/><path d='M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z'/></svg></button>
        <button type="button" class="icon-btn" data-mrdoc-del="${esc(rd.id)}" title="Excluir documento"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='3 6 5 6 21 6'/><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/><path d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/></svg></button>
      </div>
    </div>`).join("");
  list.innerHTML = richDocsHtml + modalAttachments.map((att, idx) => {
    const href = att.url ? att.url : window.FeriasApi.attachmentHref(att);
    const sizeTxt = att.size ? ` (${Math.max(1, Math.round(att.size / 1024))} KB)` : " (Link)";
    return `<div class="attach-item">
      <a href="${esc(href)}" target="_blank" rel="noopener"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z'/><polyline points='14 2 14 8 20 8'/><line x1='16' y1='13' x2='8' y2='13'/><line x1='16' y1='17' x2='8' y2='17'/></svg> ${esc(att.fileName || att.name || "Documento")}${sizeTxt}</a>
      <div class="inline-actions" style="gap:4px">
        <button type="button" class="icon-btn" data-attren="${idx}" title="Renomear anexo" aria-label="Renomear anexo"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'/></svg></button>
        <button type="button" class="icon-btn" data-attdel="${idx}" title="Remover anexo" aria-label="Remover anexo"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='3 6 5 6 21 6'/><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/><path d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/></svg></button>
      </div>
    </div>`;
  }).join("");

  list.querySelectorAll("[data-mrdoc-open]").forEach(btn => {
    btn.onclick = () => window.MyPlanDocEditor?.openDoc?.(btn.dataset.mrdocOpen, editingTripRef?.id || activeTrip?.id || "");
  });
  list.querySelectorAll("[data-mrdoc-pdf]").forEach(btn => {
    btn.onclick = () => {
      const rd = linkedRichDocs.find(x => x.id === btn.dataset.mrdocPdf);
      if (rd) window.MyPlanDocEditor?.exportDocToPdf?.(rd);
    };
  });
  list.querySelectorAll("[data-mrdoc-del]").forEach(btn => {
    btn.onclick = () => window.MyPlanDocEditor?.deleteDoc?.(btn.dataset.mrdocDel, editingTripRef?.id || activeTrip?.id || "");
  });
  list.querySelectorAll("[data-attren]").forEach(btn => {
    btn.onclick = () => {
      const idx = parseInt(btn.dataset.attren, 10);
      const att = modalAttachments[idx];
      if (!att) return;
      const curName = String(att.fileName || att.name || "Documento").trim();
      const isLink = Boolean(att.url && !att.id);
      if (!window.MyPlanPro?.openRenameAttachmentModal) return;
      window.MyPlanPro.openRenameAttachmentModal({
        fileName: curName,
        isLink,
        onConfirm: async fullName => {
          if (att.id && !isLink && window.FeriasApi?.renameAttachment) {
            await window.FeriasApi.renameAttachment(att.id, fullName);
          }
          att.fileName = fullName;
          renderModalAttachments();
          toast(`Anexo renomeado para "${fullName}"`);
        }
      });
    };
  });

  list.querySelectorAll("[data-attdel]").forEach(btn => {
    btn.onclick = async () => {
      const idx = parseInt(btn.dataset.attdel, 10);
      const att = modalAttachments[idx];
      if (att && att.id && !att.url) {
        await window.FeriasApi.deleteAttachment(att.id, { cardId: editing || "" }).catch(() => {});
        personalModalTempAttIds = personalModalTempAttIds.filter(tid => tid !== att.id);
      }
      modalAttachments.splice(idx, 1);
      renderModalAttachments();
      toast("Anexo removido.");
    };
  });
}

let modalCardSplitConfig = { payerId: "", splitMode: "equal", shares: [] };
let modalCardSplitExpanded = false;

function initModalCardSplitConfig(a) {
  const sw = window.MyPlanSplitwise?.ensureSplitwiseState ? window.MyPlanSplitwise.ensureSplitwiseState(state) : { participants: [], expenses: [] };
  const linkedExp = a?.id ? (sw.expenses || []).find(e => e.sourceActivityId === a.id) : null;
  const src = a?.splitConfig || (linkedExp ? {
    payerId: linkedExp.payers?.[0]?.participantId || "",
    splitMode: linkedExp.splitMode || "equal",
    shares: linkedExp.shares || []
  } : null);
  modalCardSplitConfig = {
    payerId: src?.payerId || "",
    splitMode: src?.splitMode || "equal",
    shares: Array.isArray(src?.shares) ? clone(src.shares) : []
  };
  modalCardSplitExpanded = false;
  const panel = $("#f-cardSplitPanel");
  const expBtn = $("#btnCardSplitExpand");
  if (panel) panel.hidden = true;
  if (expBtn) expBtn.setAttribute("aria-expanded", "false");
}

function renderCardSplitProgressive(costCents) {
  const box = $("#f-cardSplitBox");
  if (!box || !window.MyPlanSplitwise) return;
  const total = Math.max(0, Math.round(Number(costCents) || 0));
  if (total <= 0) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  const SW = window.MyPlanSplitwise;
  const sw = SW.ensureSplitwiseState(state);
  const parts = sw.participants || [];
  const payerSel = $("#f-cardSplitPayer");
  const addPartBtn = $("#btnCardSplitAddPart");
  const expBtn = $("#btnCardSplitExpand");
  const panel = $("#f-cardSplitPanel");
  const tabs = $("#f-cardSplitTabs");
  const rowsHost = $("#f-cardSplitRows");
  const valEl = $("#f-cardSplitVal");

  if (payerSel) {
    payerSel.innerHTML = `<option value="">Não dividir (pessoal)</option>` +
      parts.map(p => `<option value="${esc(p.id)}"${p.id === modalCardSplitConfig.payerId ? " selected" : ""}>${esc(p.name)}</option>`).join("");
    payerSel.onchange = () => {
      modalCardSplitConfig.payerId = payerSel.value || "";
      renderCardSplitProgressive(total);
    };
  }
  if (addPartBtn && !addPartBtn.dataset.boundCsw) {
    addPartBtn.dataset.boundCsw = "1";
    addPartBtn.onclick = () => {
      const name = prompt("Nome do novo participante para dividir custos:");
      if (!name || !name.trim()) return;
      const newP = { id: "sw_" + Math.random().toString(36).slice(2, 9), name: name.trim(), pixKey: "", pixName: "", pixCity: "" };
      sw.participants.push(newP);
      modalCardSplitConfig.payerId = newP.id;
      toast(`"${newP.name}" adicionado ao grupo!`);
      renderCardSplitProgressive(getPersonalActivityCostCents(readForm()));
    };
  }
  if (expBtn && !expBtn.dataset.boundCsw) {
    expBtn.dataset.boundCsw = "1";
    expBtn.onclick = () => {
      modalCardSplitExpanded = !modalCardSplitExpanded;
      if (panel) panel.hidden = !modalCardSplitExpanded;
      expBtn.setAttribute("aria-expanded", String(modalCardSplitExpanded));
      if (modalCardSplitExpanded) renderCardSplitProgressive(getPersonalActivityCostCents(readForm()));
    };
  }
  if (tabs && !tabs.dataset.boundCsw) {
    tabs.dataset.boundCsw = "1";
    tabs.querySelectorAll("button").forEach(b => {
      b.onclick = () => {
        modalCardSplitConfig.splitMode = b.dataset.cswMode || "equal";
        renderCardSplitProgressive(getPersonalActivityCostCents(readForm()));
      };
    });
  }
  if (!panel || panel.hidden) return;

  if (!parts.length) {
    rowsHost.innerHTML = `<div class="muted small" style="padding:6px">Clique em <b></b> acima para adicionar participantes ao grupo.</div>`;
    if (valEl) { valEl.className = "sw-val-status is-warn"; valEl.textContent = "Adicione ao menos 1 participante para dividir esta despesa."; }
    return;
  }

  // Garantir entrada em shares para cada participante
  const shMap = new Map((modalCardSplitConfig.shares || []).map(s => [s.participantId, s]));
  modalCardSplitConfig.shares = parts.map(p => {
    const prev = shMap.get(p.id);
    return {
      participantId: p.id,
      included: prev ? prev.included !== false : true,
      amountCents: prev ? (prev.amountCents || 0) : 0,
      percent: prev ? (Number(prev.percent) || 0) : (Math.round(10000 / parts.length) / 100),
      weight: prev ? (Number(prev.weight) || 0) : 1
    };
  });

  const mode = modalCardSplitConfig.splitMode || "equal";
  tabs.querySelectorAll("button").forEach(b => b.classList.toggle("active", b.dataset.cswMode === mode));

  const updateCardVal = () => {
    let ok = true;
    let msg = "Divisão sincronizada automaticamente com Dividir Despesas.";
    if (!modalCardSplitConfig.payerId) {
      ok = false;
      msg = "Selecione quem pagou acima para ativar a divisão.";
    } else if (mode === "equal") {
      if (!modalCardSplitConfig.shares.some(s => s.included)) { ok = false; msg = "Marque ao menos 1 participante."; }
    } else if (mode === "exact") {
      const sum = modalCardSplitConfig.shares.reduce((s, x) => s + (x.amountCents || 0), 0);
      if (sum !== total) { ok = false; msg = `Soma atual: ${SW.formatCents(sum)} (total: ${SW.formatCents(total)}).`; }
    } else if (mode === "percent") {
      const sum = Math.round(modalCardSplitConfig.shares.reduce((s, x) => s + (Number(x.percent) || 0), 0) * 100) / 100;
      if (Math.abs(sum - 100) > 0.01) { ok = false; msg = `Soma atual: ${sum.toFixed(2)}% (precisa somar 100%).`; }
    } else if (mode === "shares") {
      const sumW = modalCardSplitConfig.shares.reduce((s, x) => s + (Number(x.weight) || 0), 0);
      if (sumW <= 0) { ok = false; msg = "Informe pelo menos 1 cota > 0."; }
    }
    if (valEl) {
      valEl.className = `sw-val-status ${ok ? "is-ok" : "is-warn"}`;
      valEl.textContent = (ok ? "" : "") + msg;
    }
  };

  const preview = SW.computeExpenseSplits({ amountCents: total, splitMode: mode, shares: modalCardSplitConfig.shares }, parts);
  const pMap = new Map(preview.map(x => [x.participantId, x.amountCents]));

  if (mode === "equal") {
    rowsHost.innerHTML = modalCardSplitConfig.shares.map(sh => {
      const p = parts.find(x => x.id === sh.participantId);
      return `<label class="sw-split-row sw-split-check">
        <input type="checkbox" data-csw-eq="${esc(sh.participantId)}" ${sh.included ? "checked" : ""}>
        <span class="sw-split-name">${esc(p?.name || "")}</span>
        <span class="sw-split-calc">${esc(SW.formatCents(pMap.get(sh.participantId) || 0))}</span>
      </label>`;
    }).join("");
    rowsHost.querySelectorAll("[data-csw-eq]").forEach(cb => {
      cb.onchange = () => {
        const hit = modalCardSplitConfig.shares.find(s => s.participantId === cb.dataset.cswEq);
        if (hit) hit.included = cb.checked;
        renderCardSplitProgressive(total);
      };
    });
  } else if (mode === "exact") {
    rowsHost.innerHTML = modalCardSplitConfig.shares.map(sh => {
      const p = parts.find(x => x.id === sh.participantId);
      return `<div class="sw-split-row">
        <span class="sw-split-name">${esc(p?.name || "")}</span>
        <div class="sw-num-wrap"><span>R$</span><input type="text" inputmode="decimal" data-csw-ex="${esc(sh.participantId)}" value="${esc((sh.amountCents / 100).toFixed(2).replace(".", ","))}"></div>
      </div>`;
    }).join("");
    rowsHost.querySelectorAll("[data-csw-ex]").forEach(inp => {
      inp.oninput = () => {
        const hit = modalCardSplitConfig.shares.find(s => s.participantId === inp.dataset.cswEx);
        if (hit) hit.amountCents = SW.parseMoneyToCents(inp.value);
        updateCardVal();
      };
    });
  } else if (mode === "percent") {
    rowsHost.innerHTML = modalCardSplitConfig.shares.map(sh => {
      const p = parts.find(x => x.id === sh.participantId);
      return `<div class="sw-split-row">
        <span class="sw-split-name">${esc(p?.name || "")} <small class="muted" data-csw-calc="${esc(sh.participantId)}">(${esc(SW.formatCents(pMap.get(sh.participantId) || 0))})</small></span>
        <div class="sw-num-wrap"><input type="number" step="0.01" min="0" max="100" data-csw-pct="${esc(sh.participantId)}" value="${esc(String(sh.percent))}"><span>%</span></div>
      </div>`;
    }).join("");
    rowsHost.querySelectorAll("[data-csw-pct]").forEach(inp => {
      inp.oninput = () => {
        const hit = modalCardSplitConfig.shares.find(s => s.participantId === inp.dataset.cswPct);
        if (hit) hit.percent = Math.max(0, Number(inp.value) || 0);
        const live = SW.computeExpenseSplits({ amountCents: total, splitMode: "percent", shares: modalCardSplitConfig.shares }, parts);
        live.forEach(x => { const el = rowsHost.querySelector(`[data-csw-calc="${x.participantId}"]`); if (el) el.textContent = `(${SW.formatCents(x.amountCents)})`; });
        updateCardVal();
      };
    });
  } else {
    rowsHost.innerHTML = modalCardSplitConfig.shares.map(sh => {
      const p = parts.find(x => x.id === sh.participantId);
      return `<div class="sw-split-row">
        <span class="sw-split-name">${esc(p?.name || "")} <small class="muted" data-csw-calc="${esc(sh.participantId)}">(${esc(SW.formatCents(pMap.get(sh.participantId) || 0))})</small></span>
        <div class="sw-num-wrap"><input type="number" step="0.5" min="0" data-csw-sh="${esc(sh.participantId)}" value="${esc(String(sh.weight))}"><span>cota(s)</span></div>
      </div>`;
    }).join("");
    rowsHost.querySelectorAll("[data-csw-sh]").forEach(inp => {
      inp.oninput = () => {
        const hit = modalCardSplitConfig.shares.find(s => s.participantId === inp.dataset.cswSh);
        if (hit) hit.weight = Math.max(0, Number(inp.value) || 0);
        const live = SW.computeExpenseSplits({ amountCents: total, splitMode: "shares", shares: modalCardSplitConfig.shares }, parts);
        live.forEach(x => { const el = rowsHost.querySelector(`[data-csw-calc="${x.participantId}"]`); if (el) el.textContent = `(${SW.formatCents(x.amountCents)})`; });
        updateCardVal();
      };
    });
  }
  updateCardVal();
}

function updateModalPreview() {
  const a = readForm();
  const box = $("#modalTripCalcPreview");
  const tTitle = $("#ticketsBoxTitle");
  if (tTitle) tTitle.textContent = getTicketBoxTitle(a.type);
  const totQty = modalTickets.reduce((s, r) => s + ((Number(r.unitPrice) > 0 && Number(r.qty) > 0) ? Number(r.qty) : 0), 0);
  const badge = $("#ticketsTotalBadge");
  if (badge) badge.textContent = `Total: ${money(a.extraCost)}${totQty > 0 ? ` (${totQty} un.)` : ""}`;
  renderCardSplitProgressive(getPersonalActivityCostCents(a));
  if ($("#calRemLabel")) $("#calRemLabel").textContent = state.params.calendarReminderTime || "09:00";
  if ($("#btnCalLink")) $("#btnCalLink").href = window.FeriasCalendar.buildGoogleCalendarTemplateUrl(a, state.title, "personal");

  if (a.type === "Trem" || a.type === "Ônibus") {
    const ext = $("#transitMapsStatus");
    if (ext && !window.FeriasMaps.hasKey() && !ext.textContent) {
      ext.innerHTML = `<span>Sem Maps Key: informe manualmente ou abra no Google Maps</span>
        <a href="${window.FeriasMaps.buildLegUrl(a.from, a.to, "transit")}" target="_blank" rel="noopener" style="color:var(--accent2)">Ver horários no Maps </a>`;
    }
  } else if (a.type === "Navio") {
    const ext = $("#transitMapsStatus");
    if (ext) ext.innerHTML = `<span class="muted small">Informe portos, duração da travessia/cruzeiro, navio e cabine.</span>`;
  }

  if (a.type !== "Viagem") {
    box.innerHTML = "";
    return;
  }
  const c = calc(a);
  box.innerHTML = `
    <span><b>Tempo total:</b> ${hmHuman(c.time)} (${hmHuman(a.drive)} dir. + ${hmHuman(a.stopTime)} par.)</span>
    <span><b>EV / HEV:</b> ${num(c.ev)} / ${num(c.hev)} km (${num(c.liters, 1)} L)</span>
    <span><b>${c.isCarpool ? "Carona (rota R$ 0)" : "Rota"} + Extras:</b> ${money(c.total + c.extra)}</span>
  `;
  const ext = $("#modalMapsExternal");
  if (ext) ext.href = window.FeriasMaps.buildLegUrl(a.from, a.to, "driving");
}

function updateModalMapsUI() {
  const hasKey = window.FeriasMaps.hasKey();
  $("#modalKeyBox").hidden = hasKey;
  const interval = state.params.stopIntervalHours || 4;
  const durMin = state.params.stopDurationMin ?? 60;
  $("#autoStopTag").textContent = `1 / ${interval}h · ${hmHuman(durMin)}`;
  if (!hasKey && !$("#modalMapsStatus").textContent) {
    $("#modalMapsStatus").innerHTML = `<span>Sem chave Google Maps configurada (cole abaixo para cálculo automático)</span>
      <a href="${window.FeriasMaps.buildLegUrl($("#f-from").value, $("#f-to").value)}" target="_blank" rel="noopener" style="color:var(--accent2)">Abrir no Maps </a>`;
  }
}

function applyAutoStopsToForm(force = false) {
  const driveMin = parseHM($("#f-drive").value);
  if (!force && stopsManualOverride) return;
  const { stops, stopTime } = computeAutoStops(driveMin);
  $("#f-stops").value = stops;
  $("#f-stopTime").value = hm(stopTime);
  updateModalPreview();
}

async function computeModalRoute(force = false) {
  const from = $("#f-from").value.trim();
  const to = $("#f-to").value.trim();
  if (!from || !to) { if (force) toast("Preencha Origem e Destino."); return; }

  const ext = $("#modalMapsExternal");
  if (ext) ext.href = window.FeriasMaps.buildLegUrl(from, to);

  if (!window.FeriasMaps.hasKey()) {
    updateModalMapsUI();
    if (force) toast("Configure sua Google Maps API Key abaixo.");
    return;
  }

  const routeKey = `${from}=>${to}`;
  if (!force && routeKey === lastRouteKey) return;

  const statusEl = $("#modalMapsStatus");
  const btn = $("#btnCalcMaps");
  statusEl.innerHTML = `<span><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='12' r='10'/><polyline points='12 6 12 12 16 14'/></svg> Calculando distância, tempo e pedágios no Google Maps...</span>`;
  btn.disabled = true;

  try {
    const originArg = (acFromCtrl && acFromCtrl.getSelectedPlace()) || from;
    const destArg = (acToCtrl && acToCtrl.getSelectedPlace()) || to;
    const res = await window.FeriasMaps.computeTripRoute({
      origin: originArg,
      destination: destArg,
      params: state.params,
      vehicle: state.vehicle
    });

    lastRouteKey = routeKey;
    $("#f-km").value = res.km;
    $("#f-drive").value = hm(res.driveMinutes);
    stopsManualOverride = false;
    applyAutoStopsToForm(true);

    if (res.toll.tollKnown) {
      $("#f-toll").value = res.toll.tollCost;
      $("#tollSourceTag").textContent = res.toll.hasTolls ? "✓ Auto Google Maps" : "✓ Sem pedágio";
    } else {
      $("#tollSourceTag").textContent = "Tarifa não informada";
    }
    if (!$("#f-charges").value) $("#f-charges").value = state.params.defaultCharges ?? 1;
    if (!$("#f-name").value.trim()) $("#f-name").value = `Viagem ${to.split(",")[0].trim()}`;

    statusEl.innerHTML = `
      <span><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='20 6 9 17 4 12'/></svg> <b>Google Maps:</b> ${res.description ? `via ${esc(res.description)} · ` : ""}${num(res.km)} km · ${hmHuman(res.driveMinutes)}${res.toll.tollKnown ? ` · Pedágio ${money(res.toll.tollCost)}` : " · Rota c/ pedágio"}</span>
      <a href="${window.FeriasMaps.buildLegUrl(from, to)}" target="_blank" rel="noopener" style="color:var(--accent2)">Ver no Maps </a>
    `;

    const mapWrap = $("#modalMapWrap");
    mapWrap.hidden = false;
    await window.FeriasMaps.renderRouteOnMap(mapWrap, res.route, isDarkTheme());
    updateModalPreview();
    toast("Rota, paradas e pedágio atualizados!");
  } catch (err) {
    statusEl.innerHTML = `<span>Erro Google Maps: ${esc(err.message || err)}</span>
      <a href="${window.FeriasMaps.buildLegUrl(from, to)}" target="_blank" rel="noopener" style="color:var(--accent2)">Abrir no Maps </a>`;
    if (force) toast("Erro ao calcular rota no Google Maps.");
  } finally {
    btn.disabled = false;
  }
}

function maybeAutoComputeRoute(force = false) {
  if ($("#f-type").value !== "Viagem") return;
  if ($("#f-from").value.trim() && $("#f-to").value.trim()) computeModalRoute(force);
}

async function computeModalTransitRoute(force = false) {
  const t = $("#f-type").value;
  if (t !== "Trem" && t !== "Ônibus") return;
  const from = $("#f-transitFrom").value.trim();
  const to = $("#f-transitTo").value.trim();
  const statusEl = $("#transitMapsStatus");
  if (!from || !to) { if (force) toast("Preencha Origem e Destino."); return; }

  if (!window.FeriasMaps.hasKey()) {
    statusEl.innerHTML = `<span>Sem Google Maps Key configurada</span>
      <a href="${window.FeriasMaps.buildLegUrl(from, to, "transit")}" target="_blank" rel="noopener" style="color:var(--accent2)">Ver horários no Maps </a>`;
    if (force) toast("Configure sua Google Maps Key em Parâmetros.");
    return;
  }

  const info = getTypeInfo(t);
  const btn = $("#btnCalcTransit");
  statusEl.innerHTML = `<span><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='12' r='10'/><polyline points='12 6 12 12 16 14'/></svg> Consultando trajeto de ${esc(info.short)} no Google Maps...</span>`;
  btn.disabled = true;
  try {
    const originArg = (acTFromCtrl && acTFromCtrl.getSelectedPlace()) || from;
    const destArg = (acTToCtrl && acTToCtrl.getSelectedPlace()) || to;
    const res = await window.FeriasMaps.computeTripRoute({
      origin: originArg,
      destination: destArg,
      travelMode: "TRANSIT",
      transitPreference: info.transitMode || null
    });
    $("#f-transitKm").value = res.km;
    $("#f-transitDrive").value = hm(res.driveMinutes);
    if (!$("#f-name").value.trim()) $("#f-name").value = `${info.short} ${to.split(",")[0].trim()}`;
    const note = res.travelModeUsed === "DRIVING_ESTIMATE" ? " (estimativa rodoviária)" : ` (${res.description || "Google Transit"})`;
    statusEl.innerHTML = `<span><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='20 6 9 17 4 12'/></svg> <b>Google Maps:</b> ${num(res.km)} km · ${hmHuman(res.driveMinutes)}${esc(note)}</span>
      <a href="${window.FeriasMaps.buildLegUrl(from, to, "transit")}" target="_blank" rel="noopener" style="color:var(--accent2)">Ver no Maps </a>`;
    const mapWrap = $("#transitMapWrap");
    mapWrap.hidden = false;
    await window.FeriasMaps.renderRouteOnMap(mapWrap, res.route, isDarkTheme());
    updateModalPreview();
  } catch (err) {
    statusEl.innerHTML = `<span>${esc(err.message || err)}</span>
      <a href="${window.FeriasMaps.buildLegUrl(from, to, "transit")}" target="_blank" rel="noopener" style="color:var(--accent2)">Abrir no Maps </a>`;
  } finally {
    btn.disabled = false;
  }
}

let personalModalInitialSnap = "";
let personalModalTempAttIds = [];
let personalModalSaving = false;

function getPersonalModalSnapshot() {
  if (!$("#form")) return "";
  return JSON.stringify({
    form: readForm(),
    col: $("#f-personalCol")?.value || "",
    completed: Boolean(modalCompleted),
    subtasks: modalSubtasks,
    travelTickets: modalTravelTickets,
    travelSegments: modalTravelSegments,
    minutes: modalMinutes,
    relatedCardIds: window._personalCardRelCtrl ? window._personalCardRelCtrl.getRelatedIds() : []
  });
}

function isPersonalModalDirty() {
  if (!$("#modal")?.open || personalModalSaving) return false;
  if (personalModalTempAttIds.length > 0) return true;
  return getPersonalModalSnapshot() !== personalModalInitialSnap;
}

function cleanupPersonalTempUploads() {
  const ids = [...new Set(personalModalTempAttIds)];
  personalModalTempAttIds = [];
  ids.forEach(attId => {
    window.FeriasApi?.deleteAttachment?.(attId).catch(() => {});
  });
}

function requestClosePersonalModal() {
  const dlg = $("#modal");
  if (!dlg || !dlg.open) return;
  if (!isPersonalModalDirty()) {
    dlg.close();
    return;
  }
  window.__myplanUnsavedTarget = "personal";
  const unsavedDlg = $("#proCardUnsavedModal");
  if (unsavedDlg && !unsavedDlg.open) {
    unsavedDlg.showModal();
  } else {
    cleanupPersonalTempUploads();
    dlg.close();
  }
}

function discardPersonalModalChanges() {
  cleanupPersonalTempUploads();
  $("#modal")?.close();
}

function savePersonalModalFromUnsaved() {
  $("#form")?.requestSubmit();
}

async function openPersonalModalWithFiles(files) {
  if (!Array.isArray(files) || !files.length) return;
  openModal();
  const nameEl = $("#f-name");
  if (nameEl && !nameEl.value.trim()) {
    const raw = String(files[0].name || "").trim();
    const dot = raw.lastIndexOf(".");
    nameEl.value = (dot > 0 ? raw.slice(0, dot) : raw) || "Anexo";
  }
  const tripId = activeTrip?.id || "local";
  const actId = modalDraftId || uid();
  for (const file of files) {
    try {
      const att = await window.FeriasApi.uploadAttachment(tripId, actId, file);
      if (att?.id) personalModalTempAttIds.push(att.id);
      modalAttachments.push(att);
    } catch (err) {
      toast("" + (err.message || err));
    }
  }
  renderModalAttachments();
  updateModalPreview();
  toast(`${files.length} ${files.length === 1 ? "arquivo anexado" : "arquivos anexados"} ao cartão pessoal!`);
}

function getPersonalAllActivities({ includeArchived = false, onlyArchived = false } = {}) {
  const trips = getSelectedTrips();
  const listTrips = trips.length ? trips : (activeTrip ? [activeTrip] : []);
  const out = [];
  listTrips.forEach((tr, idx) => {
    if (!tr || !tr.data) return;
    const cols = Array.isArray(tr.data.personalColumns) && tr.data.personalColumns.length
      ? tr.data.personalColumns
      : ensurePersonalBoardColumns();
    const colMap = new Map(cols.map(c => [c.id, c.title]));
    const fallbackCol = cols[0] || { id: "", title: "" };
    (tr.data.activities || []).forEach(a => {
      if (!a) return;
      const isArch = Boolean(a.archived);
      if (onlyArchived && !isArch) return;
      if (!onlyArchived && !includeArchived && isArch) return;
      actOriginMap.set(a, {
        tripId: tr.id,
        tripName: tr.data?.title || tr.name,
        role: tr.role || "owner",
        vehicle: tr.data?.vehicle || state.vehicle,
        params: tr.data?.params || state.params,
        tripRef: tr,
        colorIdx: idx % MULTI_TRIP_COLORS.length
      });
      const cid = a.personalColId && colMap.has(a.personalColId) ? a.personalColId : fallbackCol.id;
      const cTitle = cid ? (colMap.get(cid) || fallbackCol.title || "") : "";
      out.push({
        ...a,
        columnId: cid,
        columnTitle: cTitle
      });
    });
  });
  return out.sort((a, b) => safeCmpIso(a?.start, b?.start) || ((a?.type === "Viagem") - (b?.type === "Viagem")));
}

async function unarchivePersonalCard(id) {
  const ctx = findActivityContext(id);
  if (!ctx?.activity) return false;
  if (ctx.trip?.role === "viewer") {
    toast("Somente visualização.");
    return false;
  }
  ctx.activity.archived = false;
  ctx.activity.archivedAt = "";
  window.MyPlanBoardColumns?.detachCardFromArchivedColumn(ctx.data, ctx.activity, "personal");
  await saveTripRecord(ctx.trip, `Cartão "${ctx.activity.name || "Sem título"}" desarquivado!`);
  return true;
}

async function deletePersonalCardPermanent(id) {
  const ctx = findActivityContext(id);
  if (!ctx?.activity) return false;
  if (ctx.trip?.role === "viewer") {
    toast("Somente visualização.");
    return false;
  }
  // v102: exclusão reversível (Lixeira por 30 dias)
  const moved = window.MyPlanUtils?.moveCardToTrash?.(ctx.data, id, window.FeriasApi?.getUser?.()?.name || "");
  if (!moved) ctx.data.activities = (ctx.data.activities || []).filter(x => x.id !== id);
  await saveTripRecord(ctx.trip, window.MyPlanI18n?.t("pm.trash.moved", null, "Cartão movido para a Lixeira (restaurável por 30 dias)") || "Cartão movido para a Lixeira");
  return true;
}

window.openModal = function (idOrOpts) {
  initAutocompleteControllers();
  const isObj = idOrOpts && typeof idOrOpts === "object";
  const id = isObj ? null : (idOrOpts || null);
  const preset = isObj ? idOrOpts : {};
  const ctx = id ? findActivityContext(id) : null;
  const baseDate = preset.start || (sorted()[0]?.start) || fmtISO(new Date());
  const a = ctx?.activity || {
    type: preset.type || "Tarefa",
    start: baseDate,
    end: preset.end || baseDate,
    charges: state.params.defaultCharges ?? 1,
    extraCost: preset.extraCost || 0,
    includeRouteCost: true,
    tickets: [],
    attachments: []
  };

  const trips = getSelectedTrips();
  const editableTrips = trips.filter(t => t.role !== "viewer");
  editingTripRef = ctx?.trip || editableTrips[0] || activeTrip;

  const tgtModeSel = $("#f-targetMode");
  const tgtWrap = $("#f-targetTripWrap");
  const tgtSel = $("#f-targetTrip");
  if (tgtModeSel) {
    tgtModeSel.value = "personal";
    tgtModeSel.onchange = () => {
      const m = tgtModeSel.value === "professional" ? "professional" : "personal";
      const prefId = m === "personal" ? (editingTripRef?.id || activeTrip?.id || "") : "";
      populateEventSelect(tgtSel, m, prefId);
    };
  }
  if (tgtWrap && tgtSel) {
    populateEventSelect(tgtSel, "personal", editingTripRef?.id || activeTrip?.id || "");
    tgtWrap.hidden = false;
  }

  editing = id || null;
  modalDraftId = id || uid();
  modalAttachments = clone(a.attachments || []);
  modalDraftTags = dedupeTagList(a.tags || []);
  modalQrPayload = a.qrPayload || "";
  modalQrFormat = a.qrFormat || "";
  modalStartTime = a.startTime || "";
  if (Array.isArray(a.tickets) && a.tickets.length) {
    modalTickets = clone(a.tickets);
  } else if (a.extraCost > 0) {
    modalTickets = [{ label: "", qty: 1, unitPrice: a.extraCost }];
  } else {
    modalTickets = [{ label: "", qty: 1, unitPrice: "" }];
  }

  stopsManualOverride = false;
  lastRouteKey = a.from && a.to ? `${a.from.trim()}=>${a.to.trim()}` : "";
  acFromCtrl.clearSelected();
  acToCtrl.clearSelected();
  if (acTFromCtrl) acTFromCtrl.clearSelected();
  if (acTToCtrl) acTToCtrl.clearSelected();
  if (acFlightFromCtrl) acFlightFromCtrl.clearSelected();
  if (acFlightToCtrl) acFlightToCtrl.clearSelected();
  if (acLocCtrl) acLocCtrl.clearSelected();
  modalPlaceCoords = {
    from: (a.fromLat != null && a.fromLng != null) ? { lat: Number(a.fromLat), lng: Number(a.fromLng), placeId: a.fromPlaceId || "" } : null,
    to: (a.toLat != null && a.toLng != null) ? { lat: Number(a.toLat), lng: Number(a.toLng), placeId: a.toPlaceId || "" } : null,
    location: (a.locationLat != null && a.locationLng != null) ? { lat: Number(a.locationLat), lng: Number(a.locationLng), placeId: a.locationPlaceId || "" } : null
  };

  $("#modalTitle").textContent = id ? "Editar Cartão" : "Novo Cartão";
  const f = $("#form");
  populatePersonalModalColumns(a.personalColId || "");
  ensurePersonalCustomTypesInSelect();
  for (const k of ["type", "name", "start", "end", "from", "to", "km", "stops", "toll", "charges", "notes"]) {
    if (f.elements[k]) f.elements[k].value = a[k] ?? "";
  }
  modalCompleted = Boolean(a.completed);
  updatePersonalModalDoneBtn();
  modalSubtasks = Array.isArray(a.subtasks) ? clone(a.subtasks) : [];
  const pTd = (a.travelDetails && typeof a.travelDetails === "object") ? a.travelDetails : {};
  modalTravelTickets = Array.isArray(pTd.tickets) ? clone(pTd.tickets) : [];
  modalTravelSegments = Array.isArray(pTd.segments) ? clone(pTd.segments) : [];
  modalMinutes = Array.isArray(a.minutes) ? clone(a.minutes) : [];
  renderPersonalModalSubtasks();
  if (!window._personalActionsLogCtrl && window.MyPlanActionsLog?.createController) {
    window._personalActionsLogCtrl = window.MyPlanActionsLog.createController({
      hostId: "f-actionsLogBox",
      getTripId: () => activeTrip?.id || "",
      getCardId: () => editing || modalDraftId || "",
      onChange: (nextEntries) => {
        if (editing) {
          const curAct = (state.activities || []).find(x => x.id === editing);
          if (curAct) {
            curAct.actionsLog = nextEntries;
            save(null);
          }
        }
      }
    });
  }
  window._personalActionsLogCtrl?.setEntries(a?.actionsLog || []);
  if (!window._personalCardRelCtrl && window.MyPlanCardRelations?.createController) {
    window._personalCardRelCtrl = window.MyPlanCardRelations.createController({
      hostId: "f-relatedCardsHost",
      getCurrentCardId: () => editing || modalDraftId || "",
      // v186: unificar cartões vinculados (diálogo compartilhado com o Modo Profissional)
      onMerge: (cardId) => {
        window.MyPlanCardMerge?.open({
          cardId,
          trips: typeof getSelectedTrips === "function" ? getSelectedTrips() : [],
          onDone: (tripId) => {
            document.getElementById("modal")?.close?.();
            if (typeof refreshTripsAndLoad === "function") refreshTripsAndLoad(tripId);
          }
        });
      },
      getCandidateCards: () => {
        const cols = ensurePersonalBoardColumns();
        const colMap = new Map(cols.map(c => [c.id, c.title]));
        const tripsList = getSelectedTrips();
        const out = [];
        tripsList.forEach(tr => {
          const acts = tr?.data?.activities || [];
          const tCols = Array.isArray(tr?.data?.personalColumns) && tr.data.personalColumns.length ? tr.data.personalColumns : cols;
          const tColMap = new Map(tCols.map(c => [c.id, c.title]));
          acts.forEach(act => {
            if (!act || act.archived) return;
            out.push({
              ...act,
              columnTitle: tColMap.get(act.personalColId) || colMap.get(act.personalColId) || "",
              tripName: tripsList.length > 1 ? (tr.name || tr.data?.title || "") : ""
            });
          });
        });
        return out;
      },
      onOpenCard: async (targetId) => {
        if (!targetId) return;
        if (isPersonalModalDirty()) {
          if (editing && confirm("Salvar alterações deste cartão antes de abrir o cartão relacionado?")) {
            window._personalPendingOpenAfterSave = targetId;
            $("#form")?.requestSubmit();
            return;
          }
          if (!editing && !confirm("Descartar este novo cartão em rascunho e abrir o cartão relacionado?")) {
            return;
          }
        }
        personalModalSaving = true;
        $("#modal")?.close();
        personalModalSaving = false;
        window.openModal(targetId);
      }
    });
  }
  window._personalCardRelCtrl?.setRelatedIds(a?.relatedCardIds || []);
  renderPersonalModalTravelTickets();
  renderPersonalModalSegments();
  renderPersonalModalMinutes();
  if ($("#f-aiReadStatus")) { $("#f-aiReadStatus").hidden = true; $("#f-aiReadStatus").innerHTML = ""; }
  if ($("#f-travelDetailsBox")) {
    $("#f-travelDetailsBox").open = Boolean(modalTravelTickets.length || modalTravelSegments.length);
  }
  const archBtn = $("#btnActArchive");
  if (archBtn) {
    archBtn.hidden = !id;
    if (id) archBtn.textContent = a.archived ? "Desarquivar Cartão" : "Arquivar Cartão";
  }
  $("#f-includeRouteCost").checked = a.includeRouteCost !== false;
  $("#f-flightFrom").value = a.type === "Voo" ? (a.from || "") : "";
  $("#f-flightTo").value = a.type === "Voo" ? (a.to || "") : "";
  $("#f-airline").value = a.airline || "";
  $("#f-bookingRef").value = a.bookingRef || "";
  const trShip = isTransitOrShip(a.type);
  $("#f-transitFrom").value = trShip ? (a.from || "") : "";
  $("#f-transitTo").value = trShip ? (a.to || "") : "";
  $("#f-transitKm").value = trShip ? (a.km ?? "") : "";
  $("#f-transitDrive").value = trShip && a.drive ? hm(a.drive) : "";
  $("#f-transitCarrier").value = trShip ? (a.airline || "") : "";
  $("#f-transitRef").value = trShip ? (a.bookingRef || "") : "";
  if ($("#f-location")) $("#f-location").value = !isTravelType(a.type) ? (a.location || a.city || "") : "";
  $("#f-ticketRef").value = a.bookingRef || "";
  if ($("#f-diffArrival")) {
    $("#f-diffArrival").checked = Boolean(isTravelType(a.type) && a.start && a.end && a.end !== a.start);
  }
  f.elements.drive.value = a.drive && a.type === "Viagem" ? hm(a.drive) : "";
  f.elements.stopTime.value = a.stopTime != null && a.type === "Viagem" && id ? hm(a.stopTime) : "";

  $("#tollSourceTag").textContent = "";
  $("#modalMapsStatus").innerHTML = "";
  $("#transitMapsStatus").innerHTML = "";
  $("#modalMapWrap").hidden = true;
  $("#modalMapWrap").innerHTML = "";
  $("#transitMapWrap").hidden = true;
  $("#transitMapWrap").innerHTML = "";
  $("#btnDelete").style.visibility = id ? "visible" : "hidden";
  if ($("#btnPersonalCardPresentation")) {
    $("#btnPersonalCardPresentation").hidden = !id;
    $("#btnPersonalCardPresentation").onclick = async () => {
      if (!id) return;
      const curCard = (state.activities || []).find(x => x.id === id) || a;
      const pres = window.MyPlanCardPresentation || await window.MyPlanUtils?.loadLazyModule?.("cardPresentation");
      if (!pres) return toast(window.MyPlanI18n?.t?.("common.moduleLoadError", null, "Não foi possível carregar este recurso. Verifique a conexão.") || "Não foi possível carregar este recurso. Verifique a conexão.");
      pres.openForCard({
        card: curCard,
        state,
        mode: "personal",
        tripId: activeTrip?.id || ""
      });
    };
  }
  if ($("#btnDuplicate")) $("#btnDuplicate").hidden = !id;
  if ($("#btnHeadCal")) $("#btnHeadCal").hidden = !id;
  if ($("#btnHeadWallet")) $("#btnHeadWallet").hidden = !id;
  stopActAiRecording(true);
  setActAiBusy(false, "");
  if ($("#actAiTextRow")) $("#actAiTextRow").hidden = true;
  if ($("#actAiTextInput")) $("#actAiTextInput").value = "";

  renderModalQrBadge();
  initModalCardSplitConfig(a);
  renderTicketRows();
  refreshTagSelectors([], modalDraftTags);
  toggleTrip();
  renderPersonalTypeQuickChips($("#f-type")?.value || a.type || "Viagem");
  syncPersonalModalAccordions();
  updateModalMapsUI();
  renderModalAttachments();
  updateModalPreview();
  prefetchModalWalletPass();
  personalModalTempAttIds = [];
  personalModalSaving = false;
  personalModalInitialSnap = getPersonalModalSnapshot();
  $("#modal").showModal();
};

const PERSONAL_QUICK_CHIP_META = [
  { id: "Voo", emoji: "", short: "Avião" },
  { id: "Viagem", emoji: "", short: "Carro" },
  { id: "Hospedagem", emoji: "", short: "Hospedagem" },
  { id: "Passeio", emoji: "", short: "Passeio" },
  { id: "Evento", emoji: "★", short: "Evento" },
  { id: "Restaurante", emoji: "", short: "Restaurante" },
  { id: "Ingresso", emoji: "", short: "Ingresso" },
  { id: "Trem", emoji: "", short: "Trem" },
  { id: "Ônibus", emoji: "", short: "Ônibus" },
  { id: "Navio", emoji: "", short: "Navio" },
  { id: "Período", emoji: "■", short: "Período" },
  { id: "Outro", emoji: "", short: "Outro" }
];

function renderPersonalTypeQuickChips(activeType) {
  const host = $("#f-typeQuickChips");
  const sel = $("#f-type");
  if (!host || !sel) return;
  const cur = activeType || sel.value || "Viagem";
  const known = new Set(PERSONAL_QUICK_CHIP_META.map(x => x.id));
  const extraOpts = [...sel.options]
    .filter(o => o.value && !known.has(o.value))
    .map(o => ({ id: o.value, emoji: "", short: o.textContent.replace(/^[^\wÀ-ÿ]+/u, "").trim() || o.value }));
  const list = [...PERSONAL_QUICK_CHIP_META, ...extraOpts];
  host.innerHTML = list.map(it => {
    const active = it.id === cur;
    return `<button type="button" class="pmob-type-chip${active ? " active" : ""}" role="radio" aria-checked="${active}" data-quick-type="${esc(it.id)}">
      <span class="pmob-chip-ico" aria-hidden="true">${it.emoji}</span>
      <span>${esc(it.short)}</span>
    </button>`;
  }).join("");
  host.querySelectorAll("[data-quick-type]").forEach(btn => {
    btn.onclick = () => {
      const next = btn.dataset.quickType;
      if (!next || sel.value === next) return;
      sel.value = next;
      sel.dispatchEvent(new Event("change", { bubbles: true }));
      renderPersonalTypeQuickChips(next);
    };
  });
}

function syncPersonalModalAccordions() {
  const isDesktop = window.innerWidth >= 768;
  ["#pmobAccAi", "#pmobAccChecklist", "#pmobAccAttach", "#pmobAccOrg"].forEach(s => {
    const el = $(s);
    if (el) el.open = isDesktop;
  });
}

function syncTravelArrivalUI() {
  const t = $("#f-type")?.value || "Viagem";
  const travel = isTravelType(t);
  const startInp = $("#f-start");
  const endInp = $("#f-end");
  const lblStart = $("#lbl-start");
  const lblEnd = $("#lbl-end");
  const diffWrap = $("#f-diffArrivalWrap");
  const diffChk = $("#f-diffArrival");
  const box = endInp ? endInp.closest(".arrival-date-box") : null;

  if (lblStart) lblStart.textContent = travel ? "Data da saída" : "Início";
  if (lblEnd) lblEnd.textContent = travel ? "Data da chegada" : "Fim";
  if (diffWrap) diffWrap.hidden = !travel;
  if (!endInp || !startInp) return;

  if (!travel) {
    endInp.disabled = false;
    endInp.min = "";
    endInp.classList.remove("input-muted");
    if (box) box.classList.remove("is-muted");
    return;
  }

  const allowDiff = Boolean(diffChk && diffChk.checked);
  if (!allowDiff) {
    endInp.value = startInp.value || endInp.value;
    endInp.disabled = true;
    endInp.min = "";
    endInp.classList.add("input-muted");
    if (box) box.classList.add("is-muted");
  } else {
    endInp.disabled = false;
    endInp.classList.remove("input-muted");
    if (box) box.classList.remove("is-muted");
    if (startInp.value) {
      endInp.min = startInp.value;
      if (!endInp.value || endInp.value < startInp.value) endInp.value = startInp.value;
    }
  }
}

function toggleTrip() {
  const t = $("#f-type").value;
  renderPersonalTypeQuickChips(t);
  const isTransit = isTransitOrShip(t);
  const isShip = t === "Navio";
  $(".trip-only").hidden = t !== "Viagem";
  $(".trip-only").style.display = t === "Viagem" ? "" : "none";
  $(".flight-only").hidden = t !== "Voo";
  $(".transit-only").hidden = !isTransit;
  $(".transit-only").style.display = isTransit ? "" : "none";
  if (isTransit) {
    if ($("#transitBoxTitle")) {
      $("#transitBoxTitle").textContent = isShip
        ? "Dados da Viagem de Navio / Cruzeiro"
        : (t === "Trem" ? "Rota de Trem (Google Maps)" : "Rota de Ônibus (Google Maps)");
    }
    if ($("#lbl-transitFrom")) $("#lbl-transitFrom").textContent = isShip ? "Porto / Cidade Origem" : "Estação / Terminal / Cidade Origem";
    if ($("#lbl-transitTo")) $("#lbl-transitTo").textContent = isShip ? "Porto / Cidade Destino" : "Estação / Terminal / Cidade Destino";
    if ($("#f-transitFrom")) $("#f-transitFrom").placeholder = isShip ? "Ex: Porto de Santos" : "Origem";
    if ($("#f-transitTo")) $("#f-transitTo").placeholder = isShip ? "Ex: Búzios / Ilhabela" : "Destino";
    if ($("#lbl-transitCarrier")) $("#lbl-transitCarrier").textContent = isShip ? "Navio / Companhia" : "Empresa / Linha / Assento";
    if ($("#f-transitCarrier")) $("#f-transitCarrier").placeholder = isShip ? "Ex: MSC Grandiosa, Costa..." : "Ex: Viação Cometa, Eurostar...";
    if ($("#lbl-transitRef")) $("#lbl-transitRef").textContent = isShip ? "Cabine / Localizador" : "Localizador / Bilhete";
    if ($("#f-transitRef")) $("#f-transitRef").placeholder = isShip ? "Ex: Cabine 9124 / RES123" : "Código reserva";
    if ($("#btnCalcTransit")) $("#btnCalcTransit").hidden = isShip;
    if (isShip && $("#transitMapWrap")) $("#transitMapWrap").hidden = true;
  }
  const isAnyTravel = (t === "Viagem" || t === "Voo" || isTransit);
  if ($("#f-locationWrap")) $("#f-locationWrap").hidden = isAnyTravel;
  $("#f-ticketRefWrap").hidden = isAnyTravel;
  syncTravelArrivalUI();
  updateModalPreview();
}

function readForm() {
  const e = $("#form").elements;
  const n = k => !e[k] || e[k].value === "" ? null : parseFloat(e[k].value);
  const cleanTickets = modalTickets
    .map(r => ({ label: String(r.label || "").trim(), qty: Math.max(0, Number(r.qty) || 0), unitPrice: Math.max(0, Number(r.unitPrice) || 0) }))
    .filter(r => r.qty > 0 && r.unitPrice > 0);
  const computedCost = Math.round(calcTicketsTotal(cleanTickets) * 100) / 100;

  const tVal = e.type.value;
  const startVal = e.start.value;
  const diffChecked = Boolean($("#f-diffArrival")?.checked);
  const endVal = (isTravelType(tVal) && !diffChecked) ? startVal : (e.end.value || startVal);
  const formTags = modalTagsMsel ? dedupeTagList(modalTagsMsel.getSelected()) : dedupeTagList(modalDraftTags);

  const a = {
    type: tVal,
    name: e.name.value.trim(),
    start: startVal,
    end: endVal,
    tickets: cleanTickets,
    extraCost: computedCost,
    notes: e.notes.value,
    attachments: clone(modalAttachments)
  };
  if (formTags.length) a.tags = formTags;
  if (a.end < a.start) a.end = a.start;
  if (modalStartTime) a.startTime = modalStartTime;
  if (modalQrPayload) {
    a.qrPayload = modalQrPayload;
    a.qrFormat = modalQrFormat || "qr_code";
  }
  if (a.type === "Viagem") {
    Object.assign(a, {
      from: e.from.value.trim(),
      to: e.to.value.trim(),
      km: n("km"),
      drive: parseHM(e.drive.value),
      stops: n("stops") || 0,
      stopTime: parseHM(e.stopTime.value),
      toll: n("toll") || 0,
      charges: n("charges") ?? (state.params.defaultCharges ?? 1),
      includeRouteCost: $("#f-includeRouteCost").checked
    });
  } else if (a.type === "Voo") {
    a.from = $("#f-flightFrom").value.trim();
    a.to = $("#f-flightTo").value.trim();
    a.airline = $("#f-airline").value.trim();
    a.bookingRef = $("#f-bookingRef").value.trim();
  } else if (isTransitOrShip(a.type)) {
    a.from = $("#f-transitFrom").value.trim();
    a.to = $("#f-transitTo").value.trim();
    a.km = $("#f-transitKm").value === "" ? null : parseFloat($("#f-transitKm").value);
    a.drive = parseHM($("#f-transitDrive").value);
    a.airline = $("#f-transitCarrier").value.trim();
    a.bookingRef = $("#f-transitRef").value.trim();
  } else {
    const locVal = ($("#f-location")?.value || "").trim();
    if (locVal) {
      a.location = locVal;
      if (modalPlaceCoords.location) {
        a.locationLat = modalPlaceCoords.location.lat;
        a.locationLng = modalPlaceCoords.location.lng;
        if (modalPlaceCoords.location.placeId) a.locationPlaceId = modalPlaceCoords.location.placeId;
      }
    }
    const tr = $("#f-ticketRef").value.trim();
    if (tr) a.bookingRef = tr;
  }
  if (isTravelType(a.type)) {
    if (modalPlaceCoords.from) {
      a.fromLat = modalPlaceCoords.from.lat;
      a.fromLng = modalPlaceCoords.from.lng;
      if (modalPlaceCoords.from.placeId) a.fromPlaceId = modalPlaceCoords.from.placeId;
    }
    if (modalPlaceCoords.to) {
      a.toLat = modalPlaceCoords.to.lat;
      a.toLng = modalPlaceCoords.to.lng;
      if (modalPlaceCoords.to.placeId) a.toPlaceId = modalPlaceCoords.to.placeId;
    }
  }
  a.personalColId = ($("#f-personalCol")?.value || "").trim() || (ensurePersonalBoardColumns()[0]?.id || "");
  a.completed = Boolean(modalCompleted);
  const pDoneColId = String(state?.params?.personalDoneColumnId || "");
  const pColsNow = ensurePersonalBoardColumns();
  const prevWasDone = editing ? isPersonalCardDone(findActivityContext(editing)?.activity || {}, pColsNow, state?.params) : false;
  if (a.completed && pDoneColId && pColsNow.some(c => c.id === pDoneColId)) {
    if (!prevWasDone && a.personalColId !== pDoneColId) {
      a.prevPersonalColId = a.personalColId;
      a.personalColId = pDoneColId;
    } else if (!editing) {
      a.personalColId = pDoneColId;
    }
  }
  a.subtasks = clone(modalSubtasks || []);
  a.actionsLog = window._personalActionsLogCtrl ? window._personalActionsLogCtrl.getEntries() : (Array.isArray(a.actionsLog) ? a.actionsLog : []);
  a.travelDetails = {
    tickets: clone(modalTravelTickets || []),
    segments: clone(modalTravelSegments || [])
  };
  a.minutes = clone(modalMinutes || []);
  a.relatedCardIds = window._personalCardRelCtrl ? window._personalCardRelCtrl.getRelatedIds() : (Array.isArray(a.relatedCardIds) ? clone(a.relatedCardIds) : []);
  a.splitConfig = modalCardSplitConfig?.payerId ? clone(modalCardSplitConfig) : null;
  if (editing) {
    const prevAct = findActivityContext(editing)?.activity;
    if (prevAct?.archived) {
      a.archived = true;
      a.archivedAt = prevAct.archivedAt || "";
    }
  }
  return a;
}

function delActivity(id) {
  const ctx = findActivityContext(id);
  const a = ctx?.activity;
  if (!a || !confirm(window.MyPlanI18n?.t("pm.trash.confirmMove", { name: label(a) }, `Mover "${label(a)}" para a Lixeira? Pode ser restaurado por 30 dias.`) || `Excluir "${label(a)}"?`)) return;
  if (ctx.trip?.role === "viewer") return toast("Viagem compartilhada somente para visualização.");
  const tgtData = ctx.data || state;
  // v102: exclusão reversível (Lixeira por 30 dias)
  const trashed = window.MyPlanUtils?.moveCardToTrash?.(tgtData, id, window.FeriasApi?.getUser?.()?.name || "");
  if (trashed) {
    /* v219 (M-01): na Lixeira os vínculos com outros cartões ficam ocultos e as despesas
       do Splitwise viajam na entrada da Lixeira — tudo volta ao restaurar. */
    saveTripRecord(ctx.trip, "Excluído");
    return;
  }
  tgtData.activities = tgtData.activities.filter(x => x.id !== id);
  if (window.MyPlanCardRelations?.removeCardFromAllRelations) {
    const allTripsPersonal = [...new Set([ctx.trip, ...getSelectedTrips()].filter(Boolean))];
    allTripsPersonal.forEach(tr => {
      const acts = tr?.data?.activities;
      if (!acts) return;
      const res = window.MyPlanCardRelations.removeCardFromAllRelations(acts, id);
      if (tr !== ctx.trip && res.touchedIds.length) saveTripRecord(tr, "", true);
    });
  }
  if (tgtData.splitwise && Array.isArray(tgtData.splitwise.expenses)) {
    tgtData.splitwise.expenses = tgtData.splitwise.expenses.filter(e => e.sourceActivityId !== id);
  }
  saveTripRecord(ctx.trip, "Excluído");
}

async function recalcSingleTripById(id) {
  const ctx = findActivityContext(id);
  const a = ctx?.activity;
  if (!a || a.type !== "Viagem") return;
  if (!a.from || !a.to) return toast("Defina Origem e Destino primeiro.");
  if (!window.FeriasMaps.hasKey()) { toast("Configure sua Google Maps API Key em Parâmetros."); return openModal(id); }
  toast(`Calculando ${a.from} ➔ ${a.to}...`);
  try {
    const tripData = ctx.data || state;
    const res = await window.FeriasMaps.computeTripRoute({ origin: a.from, destination: a.to, params: tripData.params, vehicle: tripData.vehicle });
    a.km = res.km;
    a.drive = res.driveMinutes;
    const auto = computeAutoStops(res.driveMinutes);
    a.stops = auto.stops;
    a.stopTime = auto.stopTime;
    if (res.toll.tollKnown) a.toll = res.toll.tollCost;
    saveTripRecord(ctx.trip, "Distância, tempo e pedágios recalculados!");
  } catch (err) {
    toast("" + (err.message || err));
  }
}

async function recalcAllTripsWithMaps() {
  if (!window.FeriasMaps.hasKey()) return toast("Cole e salve sua Google Maps API Key primeiro.");
  const trips = state.activities.filter(a => a.type === "Viagem" && a.from && a.to);
  if (!trips.length) return toast("Nenhuma viagem com Origem e Destino.");
  const btn = $("#btnRecalcAllRoutes");
  btn.disabled = true;
  let ok = 0;
  for (const a of trips) {
    try {
      const res = await window.FeriasMaps.computeTripRoute({ origin: a.from, destination: a.to, params: state.params, vehicle: state.vehicle });
      a.km = res.km;
      a.drive = res.driveMinutes;
      const auto = computeAutoStops(res.driveMinutes);
      a.stops = auto.stops;
      a.stopTime = auto.stopTime;
      if (res.toll.tollKnown) a.toll = res.toll.tollCost;
      ok++;
    } catch {}
  }
  btn.disabled = false;
  save(`${ok}/${trips.length} viagens atualizadas pelo Google Maps!`);
}

/* ---------- MULTI-PLANEJAMENTOS, MODOS, COMPARTILHAMENTO & CONVITES ---------- */
function renderTripDropdown() {
  const wrap = $("#tripSelectWrap");
  if (!wrap) return;
  const isPro = appMode === "professional";
  const own = (tripsCache.ownTrips || []).filter(t => getTripMode(t) === appMode);
  const shared = (tripsCache.sharedTrips || []).filter(t => getTripMode(t) === appMode);
  const items = [
    ...own.map(t => ({ id: t.id, label: isExampleTrip(t) ? `${t.name}` : t.name, group: isPro ? "Meus Projetos" : "Minhas Férias" })),
    ...shared.map(t => ({ id: t.id, label: `${t.name} (${t.ownerName})`, group: isPro ? "Compartilhados comigo" : "Compartilhadas comigo" }))
  ];
  if (!tripMultiMsel) {
    tripMultiMsel = createMultiSelect(wrap, {
      minSelected: 1,
      minError: "Mantenha ao menos 1 planejamento selecionado.",
      closeOnOnly: true,
      getLabel(sel, all) {
        if (!sel.length) return appMode === "professional" ? "Selecionar projeto" : "Selecionar férias";
        if (sel.length === 1) return sel[0].label;
        const unit = appMode === "professional" ? "projetos" : "viagens";
        if (all.length > 1 && sel.length >= all.length) return `Todos (${sel.length} ${unit})`;
        return `${sel.length} ${unit}`;
      },
      isHighlighted: sel => sel.length > 1,
      onChange(ids) {
        if (ids.length > 1) {
          const allKnown = [...(tripsCache.ownTrips || []), ...(tripsCache.sharedTrips || [])];
          const isExId = id => isExampleTrip(allKnown.find(x => x.id === id) || loadedTripsMap.get(id));
          const exIds = ids.filter(isExId);
          const realIds = ids.filter(id => !isExId(id));
          if (exIds.length && realIds.length) {
            const newlyCheckedEx = exIds.find(id => !selectedTripIds.includes(id));
            if (newlyCheckedEx) {
              toast("Projeto de Exemplo aberto de forma isolada (não se mistura a outros calendários).");
              openTripsByIds([newlyCheckedEx], newlyCheckedEx);
              return;
            }
            openTripsByIds(realIds, realIds[0]);
            return;
          }
        }
        openTripsByIds(ids);
      }
    });
  }
  const activeIds = selectedTripIds.length ? selectedTripIds : (activeTrip ? [activeTrip.id] : []);
  tripMultiMsel.setOptions(items, activeIds);
  updateCrossingsMenuVisibility();
}

function updateCrossingsMenuVisibility() {
  const btn = $("#btnMenuCrossings");
  if (!btn) return;
  if (appMode === "professional") {
    btn.hidden = true;
    return;
  }
  const hasShared = Boolean(
    window.FeriasApi?.isServer() && (
      tripsCache?.hasSharedTrips ||
      (tripsCache?.sharedTrips && tripsCache.sharedTrips.length > 0) ||
      (tripsCache?.ownTrips || []).some(t => getTripMode(t) === "personal" && (t.sharedCount || 0) > 0)
    )
  );
  btn.hidden = !hasShared;
}

function colorForCityStable(cityName) {
  const k = normCityKey(cityName);
  let h = 0;
  for (let i = 0; i < k.length; i++) h = ((h * 31) + k.charCodeAt(i)) >>> 0;
  return CITY_PALETTE[h % CITY_PALETTE.length];
}

function analyzeTripsCrossings(trips, opts = {}) {
  if (!Array.isArray(trips) || trips.length < 2) {
    return { crossings: [], analyzed: [], allDates: [] };
  }
  const allStarts = [], allEnds = [];
  trips.forEach(tr => {
    (tr.data?.activities || []).forEach(a => {
      if (a.start) {
        allStarts.push(a.start);
        allEnds.push(a.end || a.start);
      }
    });
  });
  if (!allStarts.length) return { crossings: [], analyzed: [], allDates: [] };
  allStarts.sort();
  allEnds.sort();
  const minDt = parseD(allStarts[0]);
  const maxDt = parseD(allEnds[allEnds.length - 1]);
  const allDates = [];
  for (let d = new Date(minDt); d <= maxDt; d.setDate(d.getDate() + 1)) {
    allDates.push(fmtISO(d));
  }

  const analyzed = trips.map(tr => {
    const acts = Array.isArray(tr.data?.activities) ? tr.data.activities : [];
    const track = computeDailyCityTimeline(acts, allDates);
    const cityByDay = {};
    track.dayCities.forEach(dc => { if (dc.key) cityByDay[dc.iso] = dc; });
    const minT = acts.map(a => a.start).filter(Boolean).sort()[0] || "";
    const maxT = acts.map(a => a.end || a.start).filter(Boolean).sort().pop() || minT;
    return {
      trip: tr,
      minStart: minT,
      maxEnd: maxT,
      cityByDay,
      spans: track.spans.filter(sp => sp.startIso >= minT && sp.endIso <= maxT),
      acts
    };
  });

  const crossings = [];
  for (let i = 0; i < analyzed.length; i++) {
    for (let j = i + 1; j < analyzed.length; j++) {
      const A = analyzed[i], B = analyzed[j];
      if (opts.requireDifferentOwners) {
        if (A.trip.ownerId && B.trip.ownerId && A.trip.ownerId === B.trip.ownerId) continue;
        if (A.trip.ownerEmail && B.trip.ownerEmail && A.trip.ownerEmail === B.trip.ownerEmail) continue;
      } else if (opts.requireSharedInvolvement) {
        if (!A.trip.isShared && !B.trip.isShared && A.trip.role === "owner" && B.trip.role === "owner") continue;
      }

      let cur = null;
      allDates.forEach(iso => {
        if (A.minStart && (iso < A.minStart || iso > A.maxEnd)) { cur = null; return; }
        if (B.minStart && (iso < B.minStart || iso > B.maxEnd)) { cur = null; return; }
        const cA = A.cityByDay[iso];
        const cB = B.cityByDay[iso];
        if (cA && cB && cA.key === cB.key) {
          if (cur && cur.key === cA.key) {
            cur.endIso = iso;
            cur.dates.push(iso);
          } else {
            cur = { key: cA.key, city: cA.city, startIso: iso, endIso: iso, dates: [iso], A, B };
            crossings.push(cur);
          }
        } else {
          cur = null;
        }
      });
    }
  }
  return { crossings, analyzed, allDates };
}

function buildOverlapVisualPairHTML(pairA, pairB, pairCrossings, dark) {
  const minS = [pairA.minStart, pairB.minStart].filter(Boolean).sort()[0];
  const maxE = [pairA.maxEnd, pairB.maxEnd].filter(Boolean).sort().pop();
  if (!minS || !maxE) return "";
  const dates = [];
  for (let d = parseD(minS); d <= parseD(maxE); d.setDate(d.getDate() + 1)) dates.push(fmtISO(d));
  const totalDays = Math.max(1, dates.length);
  const matchSet = new Set();
  pairCrossings.forEach(cr => cr.dates.forEach(iso => matchSet.add(iso)));

  const renderRow = item => {
    const segs = [];
    dates.forEach(iso => {
      const active = item.minStart && iso >= item.minStart && iso <= item.maxEnd;
      const dc = active ? item.cityByDay[iso] : null;
      const isMatch = Boolean(dc && matchSet.has(iso));
      const key = dc ? `${dc.key}:${isMatch ? 1 : 0}` : "empty";
      const last = segs[segs.length - 1];
      if (last && last.key === key) last.days++;
      else segs.push({ key, city: dc?.city || "", isMatch, days: 1 });
    });
    const who = item.trip.role === "owner" && !item.trip.isAdminGlobal
      ? `Você · ${item.trip.name}`
      : `${item.trip.ownerName || "Viajante"} · ${item.trip.name}`;
    return `<div class="overlap-track-row">
      <div class="overlap-who" title="${esc(who)}">${esc(who)}</div>
      <div class="overlap-bar-grid">
        ${segs.map(sg => {
          const wPct = (sg.days / totalDays) * 100;
          if (!sg.city) {
            return `<div class="overlap-seg" style="width:${wPct.toFixed(2)}%;opacity:0.25"></div>`;
          }
          const col = colorForCityStable(sg.city);
          const bg = dark ? col.darkBg : col.lightBg;
          const txt = dark ? col.darkTxt : col.lightTxt;
          return `<div class="overlap-seg ${sg.isMatch ? "match" : ""}" style="width:${wPct.toFixed(2)}%;background:${bg};color:${txt}" title="${esc(sg.city)}${sg.isMatch ? " (COINCIDE!)" : ""}">${wPct >= 7 ? esc(formatCityLabel(sg.city, sg.days, 28)) : ""}</div>`;
        }).join("")}
      </div>
    </div>`;
  };

  return `<div class="overlap-visual-box">
    <div class="overlap-pair-title">
      <span><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M3 3v18h18'/><path d='M18 17V9'/><path d='M13 17V5'/><path d='M8 17v-3'/></svg> Linha Visual de Sobreposição (${totalDays} dias)</span>
      <span class="pill ok">${matchSet.size} dia(s) coincidentes destacados em verde</span>
    </div>
    <div class="overlap-track-wrap">
      ${renderRow(pairA)}
      ${renderRow(pairB)}
      <div class="overlap-axis"><span>${fmtBR(dates[0])}</span><span>${fmtBR(dates[dates.length - 1])}</span></div>
    </div>
  </div>`;
}

async function openCrossingsModal() {
  const modal = $("#crossingsModal");
  const body = $("#crossingsBody");
  if (!modal || !body) return;
  body.innerHTML = `<p class="muted"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='12' r='10'/><polyline points='12 6 12 12 16 14'/></svg> Analisando cidades e datas das viagens compartilhadas...</p>`;
  modal.showModal();

  try {
    const res = await window.FeriasApi.getCrossings();
    const trips = Array.isArray(res?.trips) ? res.trips : [];
    const sharedExist = trips.some(t => t.role !== "owner" || t.isShared);
    if (trips.length < 2 || !sharedExist) {
      body.innerHTML = `<p class="muted">É necessário ter ao menos uma viagem compartilhada e duas viagens cadastradas para calcular cruzamentos.</p>`;
      return;
    }

    const { crossings, analyzed } = analyzeTripsCrossings(trips, { requireSharedInvolvement: true });
    if (!analyzed.length) {
      body.innerHTML = `<p class="muted">Nenhuma atividade com datas encontrada nas viagens.</p>`;
      return;
    }

    const dark = isDarkTheme();
    let html = "";
    if (crossings.length) {
      // Agrupa pares distintos com sobreposição para exibir o gráfico visual de overlap acima dos cards
      const pairs = new Map();
      crossings.forEach(cr => {
        const pk = `${cr.A.trip.id}::${cr.B.trip.id}`;
        if (!pairs.has(pk)) pairs.set(pk, { A: cr.A, B: cr.B, items: [] });
        pairs.get(pk).items.push(cr);
      });
      pairs.forEach(p => {
        html += buildOverlapVisualPairHTML(p.A, p.B, p.items, dark);
      });

      html += crossings.map(cr => {
        const col = colorForCityStable(cr.city);
        const bg = dark ? col.darkBg : col.lightBg;
        const bd = dark ? col.darkBd : col.lightBd;
        const txt = dark ? col.darkTxt : col.lightTxt;
        const daysCnt = cr.dates.length;
        const actsA = cr.A.acts.filter(a => a.start <= cr.endIso && (a.end || a.start) >= cr.startIso).map(a => a.name);
        const actsB = cr.B.acts.filter(a => a.start <= cr.endIso && (a.end || a.start) >= cr.startIso).map(a => a.name);
        const lblA = `${esc(cr.A.trip.name)}${cr.A.trip.role === "owner" ? " (Sua)" : ` (${esc(cr.A.trip.ownerName)})`}`;
        const lblB = `${esc(cr.B.trip.name)}${cr.B.trip.role === "owner" ? " (Sua)" : ` (${esc(cr.B.trip.ownerName)})`}`;
        return `
        <div class="crossing-card">
          <div class="crossing-head">
            <span class="crossing-city-pill" style="background:${bg};border-color:${bd};color:${txt}"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z'/><circle cx='12' cy='10' r='3'/></svg> ${esc(cr.city)}</span>
            <span class="pill ok">${daysCnt} dia${daysCnt > 1 ? "s" : ""} juntos!</span>
          </div>
          <div class="crossing-dates"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='3' y='4' width='18' height='18' rx='2'/><path d='M16 2v4'/><path d='M8 2v4'/><path d='M3 10h18'/></svg> ${fmtBR(cr.startIso)}${cr.endIso !== cr.startIso ? ` até ${fmtBR(cr.endIso)}` : ""}</div>
          <div class="crossing-pair"><b>${lblA}</b> × <b>${lblB}</b></div>
          ${(actsA.length || actsB.length) ? `<div class="crossing-acts">Atividades no período: ${esc([...new Set([...actsA, ...actsB])].slice(0, 6).join(" · "))}</div>` : ""}
        </div>`;
      }).join("");
    } else {
      html += `<div class="crossing-summary-box"><b>Nenhum cruzamento de cidade na mesma data encontrado ainda.</b><span class="muted small">Verifique abaixo em quais cidades e datas cada viagem está programada.</span></div>`;
    }

    html += `<div class="crossing-summary-box">
      <strong><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polygon points='3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21'/><line x1='9' y1='3' x2='9' y2='18'/><line x1='15' y1='6' x2='15' y2='21'/></svg> Resumo de Cidades por Viagem</strong>
      ${analyzed.map(item => `
        <div>
          <div style="font-size:0.84rem;font-weight:700;margin-bottom:4px">
            ${item.trip.role === "owner" ? "" : ""} ${esc(item.trip.name)} <small class="muted">(${esc(item.trip.ownerName)}${item.trip.role === "owner" ? " · Sua" : ""})</small>
          </div>
          <div class="crossing-trip-chips">
            ${item.spans.length
              ? item.spans.map(sp => {
                  const col = colorForCityStable(sp.city);
                  return `<span class="crossing-city-pill" style="font-size:0.74rem;background:${dark ? col.darkBg : col.lightBg};border-color:${dark ? col.darkBd : col.lightBd};color:${dark ? col.darkTxt : col.lightTxt}">${esc(sp.city)} (${fmtShortBR(sp.startIso)}–${fmtShortBR(sp.endIso)})</span>`;
                }).join("")
              : `<span class="muted small">Sem trechos com origem/destino cadastrados</span>`}
          </div>
        </div>`).join("")}
    </div>`;

    body.innerHTML = html;
  } catch (err) {
    body.innerHTML = `<div class="auth-error">${esc(err.message || err)}</div>`;
  }
}

function renderPendingInvites() {
  const pend = tripsCache.pendingShares || [];
  const btn = $("#btnPendingInvites");
  const banner = $("#invitesBanner");
  if (btn) {
    btn.hidden = pend.length === 0;
    $("#inviteCount").textContent = String(pend.length);
  }
  if (!banner) return;
  if (!pend.length) {
    banner.hidden = true;
    banner.innerHTML = "";
    return;
  }
  banner.hidden = false;
  banner.innerHTML = pend.map(p => {
    const modeTag = p.mode === "professional" ? "Projeto Pro" : "Pessoal";
    return `
    <div class="invite-card">
      <div>
        <strong>Convite de planejamento compartilhado <span class="pill">${modeTag}</span></strong>
        <div class="small muted">${esc(p.ownerName)} (${esc(p.ownerEmail)}) compartilhou <b>"${esc(p.tripName)}"</b> com você.</div>
      </div>
      <div class="inline-actions">
        <button type="button" class="btn primary small" data-inv-accept="${p.id}" data-trip="${p.tripId}" data-mode="${p.mode === "professional" ? "professional" : "personal"}"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='20 6 9 17 4 12'/></svg> Aceitar</button>
        <button type="button" class="btn ghost small" data-inv-decline="${p.id}">✕ Recusar</button>
      </div>
    </div>`;
  }).join("");

  banner.querySelectorAll("[data-inv-accept]").forEach(b => {
    b.onclick = async () => {
      await window.FeriasApi.respondShare(b.dataset.invAccept, "accept");
      toast("Planejamento aceito e adicionado à sua lista!");
      const invMode = b.dataset.mode === "professional" ? "professional" : "personal";
      if (invMode !== appMode) {
        await setAppMode(invMode, { skipLoad: true });
      }
      await refreshTripsAndLoad(b.dataset.trip);
    };
  });
  banner.querySelectorAll("[data-inv-decline]").forEach(b => {
    b.onclick = async () => {
      await window.FeriasApi.respondShare(b.dataset.invDecline, "decline");
      toast("Convite recusado.");
      await refreshTripsAndLoad();
    };
  });
}

async function openTripsByIds(tripIds, preferredPrimaryId) {
  const unique = [...new Set((tripIds || []).filter(Boolean))];
  if (!unique.length) return;
  const results = await Promise.all(unique.map(id => window.FeriasApi.getTrip(id).catch(() => null)));
  const loaded = [];
  results.forEach(res => {
    if (res && res.trip) {
      const m = getTripMode(res.trip);
      const data = m === "professional" && window.MyPlanPro
        ? window.MyPlanPro.migrateProState(res.trip.data)
        : migrateState(res.trip.data);
      const tr = { ...res.trip, mode: m, data };
      tr.data.title = tr.name || tr.data.title;
      if (isExampleTrip(tr) && tr.role !== "viewer" && rebaseExampleDates(tr.data)) {
        setTimeout(() => { try { saveTripRecord(tr, null, true); } catch {} }, 0);
      }
      loadedTripsMap.set(tr.id, tr);
      loaded.push(tr);
    }
  });
  if (!loaded.length) return;

  // Isolamento obrigatório: projeto isExample nunca se mistura com outros calendários
  const prefObj = loaded.find(t => t.id === preferredPrimaryId) || loaded[0];
  let isolated = loaded;
  if (loaded.length > 1) {
    if (isExampleTrip(prefObj)) isolated = [prefObj];
    else {
      const reals = loaded.filter(t => !isExampleTrip(t));
      isolated = reals.length ? reals : [prefObj];
    }
  }

  selectedTripIds = isolated.map(t => t.id);
  const primary = isolated.find(t => t.id === preferredPrimaryId) || isolated[0];
  activeTrip = primary;
  state = primary.data;
  window.FeriasApi.setActiveTripId(primary.id, appMode);
  try { localStorage.setItem(getSelectedTripsStorageKey(), JSON.stringify(selectedTripIds)); } catch {}
  if (primary.gmapsKey && window.FeriasMaps && primary.gmapsKey !== window.FeriasMaps.getKey()) {
    window.FeriasMaps.setKey(primary.gmapsKey);
  }
  renderTripDropdown();
  render();
  window.MyPlanUserAssociationsUI?.renderMergeSuggestionBanner($("#proactiveMergeBannerHost"), activeTrip);
}

async function openTripById(tripId) {
  return openTripsByIds([tripId], tripId);
}

async function refreshTripsAndLoad(preferredTripId) {
  tripsCache = await window.FeriasApi.listTrips();
  renderPendingInvites();
  updateCrossingsMenuVisibility();

  const isPro = appMode === "professional";
  const own = (tripsCache.ownTrips || []).filter(t => getTripMode(t) === appMode);
  const shared = (tripsCache.sharedTrips || []).filter(t => getTripMode(t) === appMode);
  let all = [...own, ...shared];
  const curUser = window.FeriasApi.getUser();
  const bootPrefix = isPro ? "myplan-pro-boot-" : "ferias-pro-own-boot-";
  const bootKey = curUser ? `${bootPrefix}${curUser.id}` : "";
  if (!all.length || (!own.length && bootKey && !localStorage.getItem(bootKey))) {
    let created = null;
    // v192: o primeiro projeto nasce em branco (sem poluição); o exemplo fica em "Ver um exemplo".
    if (isPro) {
      const initialPro = buildFirstBlankData("professional");
      created = await window.FeriasApi.createTrip(initialPro.title, initialPro, "", "professional");
    } else {
      let initialData = buildFirstBlankData("personal");
      try {
        const leg = localStorage.getItem(LEGACY_KEY_1) || localStorage.getItem(LEGACY_KEY_2);
        if (leg) initialData = migrateState(JSON.parse(leg));
      } catch {}
      created = await window.FeriasApi.createTrip(
        initialData.title || exT("example.firstPlan", "Meu primeiro planejamento"),
        initialData,
        window.FeriasMaps.getKey(),
        "personal"
      );
    }
    if (bootKey) { try { localStorage.setItem(bootKey, "1"); } catch {} }
    tripsCache = await window.FeriasApi.listTrips();
    const nextOwn = (tripsCache.ownTrips || []).filter(t => getTripMode(t) === appMode);
    const nextShared = (tripsCache.sharedTrips || []).filter(t => getTripMode(t) === appMode);
    all = [...nextOwn, ...nextShared];
    preferredTripId = created?.trip?.id || created?.id || all.find(t => t.role === "owner")?.id;
  } else if (own.length && bootKey) {
    try { localStorage.setItem(bootKey, "1"); } catch {}
  }

  const allIds = new Set(all.map(t => t.id));
  if (preferredTripId && allIds.has(preferredTripId)) {
    await openTripsByIds([preferredTripId], preferredTripId);
    return;
  }

  let savedMulti = [];
  try { savedMulti = JSON.parse(localStorage.getItem(getSelectedTripsStorageKey()) || "[]"); } catch {}
  const validSaved = Array.isArray(savedMulti) ? savedMulti.filter(id => allIds.has(id)) : [];
  if (validSaved.length) {
    const activeStored = window.FeriasApi.getActiveTripId(appMode);
    const prim = allIds.has(activeStored) ? activeStored : validSaved[0];
    await openTripsByIds(validSaved, prim);
    return;
  }

  const ownFirst = all.find(t => t.role === "owner") || all[0];
  const activeStored = window.FeriasApi.getActiveTripId(appMode);
  const targetId = allIds.has(activeStored) ? activeStored : ownFirst.id;
  await openTripsByIds([targetId], targetId);
}

function getCurrentProjectShareUrl() {
  if (!activeTrip || !activeTrip.id) return "";
  try {
    const url = new URL(window.location.origin + window.location.pathname);
    url.searchParams.set("project", activeTrip.id);
    url.searchParams.set("mode", getTripMode(activeTrip));
    return url.toString();
  } catch {
    return `${window.location.origin}${window.location.pathname}?project=${encodeURIComponent(activeTrip.id)}&mode=${encodeURIComponent(getTripMode(activeTrip))}`;
  }
}

async function openShareModal() {
  if (!activeTrip) return;
  if (!window.FeriasApi.isServer()) {
    return toast("Compartilhamento requer login no servidor da VPS.");
  }
  if (activeTrip.role !== "owner") {
    return toast("Apenas o criador do projeto pode gerenciar compartilhamentos.");
  }
  if ($("#shareModalTitleText")) $("#shareModalTitleText").textContent = "Compartilhar Projeto";
  const linkInp = $("#shareProjectLinkInput");
  if (linkInp) linkInp.value = getCurrentProjectShareUrl();
  if ($("#btnCopyProjectLinkText")) $("#btnCopyProjectLinkText").textContent = "Copiar link";
  window.MyPlanUserAssociationsUI?.renderInviteMergeSelector(activeTrip, $("#shareEmail"), $("#shareInviteMergeHost"));
  await refreshShareList();
  $("#shareModal").showModal();
}

async function refreshShareList() {
  const { shares } = await window.FeriasApi.getTrip(activeTrip.id);
  const box = $("#shareList");
  if (!shares || !shares.length) {
    box.innerHTML = `<p class="muted small">Este projeto ainda não foi compartilhado com ninguém.</p>`;
    return;
  }
  const stLabel = { pending: "Aguardando aceite", accepted: "Aceito", declined: "Recusado" };
  box.innerHTML = shares.map(s => {
    const mailWarn = s.emailLog && s.emailLog.status === "failed"
      ? ` · <span style="color:var(--warn,#d97706);font-weight:600">E-mail pendente</span>`
      : (s.emailLog && s.emailLog.status === "sent" ? ` · <span style="color:var(--ok,#10b981);font-weight:600">E-mail enviado</span>` : "");
    const mergeBadge = s.pendingMergeResponsible && s.status !== "accepted"
      ? ` · <span class="assoc-badge is-manual" style="font-size:0.72rem">${esc(s.pendingMergeResponsible)}</span>`
      : "";
    return `
    <div class="share-row">
      <div>
        <strong>${esc(s.targetEmail)}</strong>
        <div class="muted small">${s.role === "viewer" ? "Só visualizar" : "Pode editar"} · <b>${stLabel[s.status] || s.status}</b>${mailWarn}${mergeBadge}</div>
      </div>
      <div style="display:flex;align-items:center;gap:4px">
        ${s.status !== "accepted" ? `<button type="button" class="icon-btn" data-sresend="${s.id}" data-semail="${esc(s.targetEmail)}" title="Reenviar e-mail de convite"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect width='20' height='16' x='2' y='4' rx='2'/><path d='m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7'/></svg></button>` : ""}
        <button type="button" class="icon-btn" data-srem="${s.id}" title="Remover acesso"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='3 6 5 6 21 6'/><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/><path d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/></svg></button>
      </div>
    </div>`;
  }).join("");
  box.querySelectorAll("[data-sresend]").forEach(b => {
    b.onclick = async () => {
      b.disabled = true;
      try {
        const r2 = await window.FeriasApi.resendShareEmail(activeTrip.id, b.dataset.sresend);
        renderShareEmailFeedback(r2, b.dataset.semail);
        await refreshShareList();
        if (r2?.emailStatus?.status === "sent") toast(`E-mail reenviado para ${b.dataset.semail}`);
      } catch (err) {
        toast("" + err.message);
      } finally {
        b.disabled = false;
      }
    };
  });
  box.querySelectorAll("[data-srem]").forEach(b => {
    b.onclick = async () => {
      await window.FeriasApi.removeShare(activeTrip.id, b.dataset.srem);
      await refreshShareList();
      if (window.FeriasApi.isServer()) {
        tripsCache = await window.FeriasApi.listTrips();
        updateCrossingsMenuVisibility();
      }
      toast("Acesso removido.");
    };
  });
}

/* ---------- IMPORT / EXPORT ---------- */
function download(name, blob) {
  const u = URL.createObjectURL(blob);
  const l = document.createElement("a");
  l.href = u;
  l.download = name;
  l.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}

function sanitizeSpreadsheetCell(val) {
  // v220 (M-12): helper único em MyPlanUtils.safeSheetCell; o corpo abaixo é o fallback.
  if (window.MyPlanUtils?.safeSheetCell) return window.MyPlanUtils.safeSheetCell(val);
  if (val === null || val === undefined || typeof val === "number" || typeof val === "boolean") return val;
  const s = String(val);
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

function sanitizeSheetRows(list) {
  return (list || []).map(row => {
    const out = {};
    for (const [k, v] of Object.entries(row || {})) out[k] = sanitizeSpreadsheetCell(v);
    return out;
  });
}

async function exportXlsx() {
  if (!(await window.MyPlanUtils?.ensureXlsx?.())) return toast(window.MyPlanI18n?.t?.("common.xlsxLoadError", null, "Biblioteca Excel não carregou (sem internet?)") || "Biblioteca Excel não carregou (sem internet?)");
  const wb = XLSX.utils.book_new();
  const t = totals();
  const rows = sorted().map((a, i) => {
    const c = calc(a);
    const v = a.type === "Viagem";
    return {
      "#": i + 1, Tipo: a.type, Início: fmtBR(a.start), Fim: fmtBR(a.end),
      "Dia Sem.": WD[parseD(a.start).getDay()], Atividade: label(a), Dias: days(a),
      "Distância (km)": v ? a.km : "", "Direção": v ? hm(a.drive) : "", Paradas: v ? a.stops : "",
      "Tempo Paradas": v ? hm(a.stopTime) : "", "Tempo Total": v ? hm(c.time) : "",
      "Km EV": v ? +c.ev.toFixed(1) : "", "Km HEV": v ? +c.hev.toFixed(1) : "",
      "Gasolina (L)": v ? +c.liters.toFixed(2) : "", "Custo Gasolina": v ? +c.fuel.toFixed(2) : "",
      "Custo Recarga": v ? +c.charge.toFixed(2) : "", Pedágio: v ? a.toll : "",
      Extras: +a.extraCost || 0, "Total Item": +(c.total + c.extra).toFixed(2),
      Tanques: v ? +c.tanks.toFixed(2) : "",
      Tags: Array.isArray(a.tags) ? a.tags.join(", ") : "",
      Observações: a.notes || ""
    };
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sanitizeSheetRows(rows)), "Tabela Completa");
  const par = VEHICLE_PARAM_DEFS.map(([k, l, u]) => ({ Parâmetro: l, Valor: state.vehicle[k], Unidade: u }));
  COST_PARAM_DEFS.forEach(d => par.push({ Parâmetro: d.label, Valor: state[d.group][d.key], Unidade: d.unit }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sanitizeSheetRows(par)), "Resumo & Parâmetros");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sanitizeSheetRows(state.checklist.map((c, i) => ({
    "#": i + 1, Categoria: c.cat, Item: c.item, Prioridade: c.prio, Status: c.status, Notas: c.notes
  })))), "Checklist");
  XLSX.writeFile(wb, `${(state.title || "My_Plan").replace(/[\\/:*?"<>|\s\u0000-\u001f]+/g, "_")}.xlsx`);
  toast("Excel exportado");
}

async function importXlsx(file) {
  if (!(await window.MyPlanUtils?.ensureXlsx?.())) return toast(window.MyPlanI18n?.t?.("common.xlsxLoadError", null, "Biblioteca Excel não carregou (sem internet?)") || "Biblioteca Excel não carregou (sem internet?)");
  const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true });
  const g = wb.Sheets["Cronograma Gantt"], tb = wb.Sheets["Tabela Completa"], rs = wb.Sheets["Resumo & Dashboard"];
  if (!g) return toast("Aba 'Cronograma Gantt' não encontrada");

  const v = (sh, ref) => sh && sh[ref] ? sh[ref].v : null;
  const toISO = d => d instanceof Date ? fmtISO(new Date(d.getTime() + 12 * 3600e3))
    : (typeof d === "number" ? fmtISO(new Date(Math.round((d - 25569) * DAY) + 12 * 3600e3)) : null);
  const toMin = x => x instanceof Date ? x.getUTCHours() * 60 + x.getUTCMinutes() + Math.round(x.getUTCSeconds() / 60)
    : typeof x === "number" ? Math.round(x * 1440) : parseHM(x);

  const acts = [];
  for (let r = 7; r <= 60; r++) {
    const name = v(g, "C" + r);
    if (!name) continue;
    const a = { id: uid(), type: v(g, "B" + r) || "Evento", name: String(name), start: toISO(v(g, "D" + r)), end: toISO(v(g, "E" + r)), extraCost: 0, attachments: [] };
    if (!a.start) continue;
    a.end = a.end || a.start;
    const tr = r - 2;
    a.notes = v(tb, "U" + tr) || "";
    if (a.type === "Viagem") {
      const m = a.name.match(/^(.*?)\s*\((.*?)\s*➔\s*(.*?)\)\s*$/);
      if (m) { a.name = m[1]; a.from = m[2] === "BSB" ? "Brasília" : m[2]; a.to = m[3]; }
      Object.assign(a, {
        km: +v(tb, "H" + tr) || null, drive: toMin(v(tb, "I" + tr)), stops: +v(tb, "J" + tr) || 0,
        stopTime: toMin(v(tb, "K" + tr)), toll: +v(tb, "R" + tr) || 0, charges: state.params.defaultCharges ?? 1
      });
    }
    acts.push(a);
  }
  if (!acts.length) return toast("Nenhuma atividade encontrada");
  state.activities = acts;
  if (rs) {
    ["evRange", "hevKmL", "fuelPrice", "tank", "kwhPerCharge", "kwhPrice", "battery"].forEach((k, i) => {
      const x = v(rs, "C" + (10 + i));
      if (typeof x === "number") state.vehicle[k] = x;
    });
  }
  save(`${acts.length} atividades importadas`);
}

/* ---------- PWA INSTALL POP-UP ---------- */
/* v170: o aviso volta ao formato direto de antes (Instalar o Ziza · Instalar · Agora não) e aparece
   de novo a cada abertura ou atualização do app enquanto ele não estiver instalado.
   "Agora não" fecha só até a próxima vez que o app for aberto. */
function pwaEnv() {
  const ua = navigator.userAgent || "";
  const isIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isMobile = isIOS || /android|mobile/i.test(ua) || window.innerWidth <= 900;
  return { ua, isIOS, isMobile };
}

/* Só usada quando o navegador não abre a instalação sozinho: uma frase curta. */
function pwaShortTip() {
  const { ua, isIOS, isMobile } = pwaEnv();
  if (isIOS) return tPwa("tipIos", "No Safari: Compartilhar > Adicionar à Tela de Início.");
  if (isMobile) return tPwa("tipAndroid", "No menu do navegador, toque em Instalar aplicativo.");
  if (/Firefox\//i.test(ua)) return tPwa("howUnsupported", "Este navegador não instala aplicativos. Abra o Ziza no Chrome ou no Edge para instalar.");
  return tPwa("tipDesktop", "Clique em Instalar na barra de endereço do navegador.");
}

function waitInstallPrompt(ms) {
  if (deferredInstallPrompt) return Promise.resolve(deferredInstallPrompt);
  return new Promise(resolve => {
    const t = setTimeout(() => resolve(null), ms);
    pwaPromptWaiters.push(ev => { clearTimeout(t); resolve(ev); });
  });
}

/* v172: "Instalar" automático. Com a liberação do navegador em mãos, o toque abre a instalação na hora.
   Sem ela (o navegador só libera depois de um tempo de uso da página), o botão fica em "Preparando…"
   e vira "Instalar agora" assim que a liberação chega — o navegador exige esse toque para instalar. */
let pwaWaiting = false;
async function promptPwaInstall(ev) {
  deferredInstallPrompt = null;
  const btn = $("#btnPwaInstall");
  btn.classList.remove("is-ready");
  btn.textContent = tPwa("install", "Instalar");
  try { await ev.prompt(); } catch { return false; }
  const res = await ev.userChoice.catch(() => ({ outcome: "dismissed" }));
  const ok = Boolean(res && res.outcome === "accepted");
  if (ok) $("#pwaInstallBanner").hidden = true;
  return ok;
}
async function runPwaInstall() {
  if (deferredInstallPrompt) return promptPwaInstall(deferredInstallPrompt);
  showPwaBanner(true);
  if (pwaEnv().isIOS) { $("#pwaPromptDesc").textContent = pwaShortTip(); return false; }
  if (pwaWaiting) return false;
  pwaWaiting = true;
  const btn = $("#btnPwaInstall");
  btn.disabled = true;
  btn.classList.add("is-wait");
  btn.textContent = tPwa("preparing", "Preparando…");
  const ev = await waitInstallPrompt(45000);
  pwaWaiting = false;
  btn.disabled = false;
  btn.classList.remove("is-wait");
  if (!ev) {
    btn.textContent = tPwa("install", "Instalar");
    $("#pwaPromptDesc").textContent = tPwa("installed", "Se o Ziza já estiver instalado neste aparelho, abra pelo ícone dele.");
    return false;
  }
  btn.textContent = tPwa("installNow", "Instalar agora");
  btn.classList.add("is-ready");
  btn.focus();
  return false;
}

function setupPwaInstall() {
  const isStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  if (isStandalone) return;
  try { localStorage.removeItem(PWA_DISMISS_KEY); } catch {}
  let closedNow = false;

  $("#btnMenuInstall").hidden = false;
  pwaPromptWaiters.push(() => {
    $("#btnMenuInstall").hidden = false;
    if (!closedNow) showPwaBanner();
  });
  if (deferredInstallPrompt) showPwaBanner();
  else if (pwaEnv().isMobile) setTimeout(() => { if (!closedNow) showPwaBanner(); }, 700);

  $("#btnPwaInstall").onclick = () => runPwaInstall();
  $("#btnMenuInstall").onclick = () => runPwaInstall();
  $("#btnPwaDismiss").onclick = () => {
    closedNow = true;
    $("#pwaInstallBanner").hidden = true;
  };
}

function tPwa(key, fallback) {
  return window.MyPlanI18n?.t ? window.MyPlanI18n.t("pwa." + key, null, fallback) : fallback;
}

function showPwaBanner() {
  const banner = $("#pwaInstallBanner");
  if (!banner || $("#appShell").hidden) return;
  const { isMobile } = pwaEnv();
  $("#pwaPromptDesc").textContent = isMobile
    ? tPwa("desc", "Instale o Ziza no celular: ícone na tela inicial, abre em tela cheia e mais rápido.")
    : tPwa("descDesktop", "Instale o Ziza no computador: abre em janela própria, com ícone na área de trabalho.");
  banner.hidden = false;
}

/* ---------- AUTH, SENHA FORTE, REDEFINIÇÃO & BOOT ---------- */
const EYE_OPEN_SVG = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
const EYE_OFF_SVG = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;

function setPasswordFieldVisible(btn, input, show) {
  if (!input || !btn) return;
  input.type = show ? "text" : "password";
  btn.setAttribute("aria-pressed", show ? "true" : "false");
  btn.setAttribute("aria-label", show ? "Ocultar senha" : "Mostrar senha");
  btn.innerHTML = show ? EYE_OFF_SVG : EYE_OPEN_SVG;
}

function initPasswordToggles() {
  document.querySelectorAll(".pw-toggle").forEach(btn => {
    btn.onclick = e => {
      e.preventDefault();
      const targetId = btn.dataset.pwTarget;
      const input = targetId ? document.getElementById(targetId) : btn.closest(".password-wrap")?.querySelector("input");
      if (!input) return;
      setPasswordFieldVisible(btn, input, input.type === "password");
    };
  });
}

function resetPasswordFieldVisibility(scopeEl) {
  if (!scopeEl) return;
  scopeEl.querySelectorAll(".pw-toggle").forEach(btn => {
    const targetId = btn.dataset.pwTarget;
    const input = targetId ? document.getElementById(targetId) : btn.closest(".password-wrap")?.querySelector("input");
    if (input) setPasswordFieldVisible(btn, input, false);
  });
}

function validateStrongPasswordClient(password) {
  const pw = String(password || "");
  const checks = {
    length: pw.length >= 8,
    upper: /[A-ZÁÀÂÃÉÊÍÓÔÕÚÇ]/.test(pw),
    lower: /[a-záàâãéêíóôõúç]/.test(pw),
    number: /[0-9]/.test(pw),
    special: /[^A-Za-zÀ-ÿ0-9\s]/.test(pw)
  };
  const missing = [];
  if (!checks.length) missing.push("mínimo 8 caracteres");
  if (!checks.upper) missing.push("1 maiúscula");
  if (!checks.lower) missing.push("1 minúscula");
  if (!checks.number) missing.push("1 número");
  if (!checks.special) missing.push("1 caractere especial");
  return {
    valid: missing.length === 0,
    checks,
    error: missing.length ? `Senha fraca: inclua ${missing.join(", ")}.` : ""
  };
}

function renderPasswordRules(sel, pw) {
  const el = $(sel);
  if (!el) return;
  const { checks } = validateStrongPasswordClient(pw);
  const tr = (k, fb) => (window.MyPlanI18n?.t ? window.MyPlanI18n.t(`pwgen.${k}`, null, fb) : fb);
  const rules = [
    [checks.length, tr("rLen", "8+ caracteres")],
    [checks.upper, tr("rUpper", "Maiúscula")],
    [checks.lower, tr("rLower", "Minúscula")],
    [checks.number, tr("rNumber", "Número")],
    [checks.special, tr("rSpecial", "Especial (!@#$)")]
  ];
  el.innerHTML = rules.map(([ok, txt]) => `<span class="pw-rule ${ok ? "ok" : ""}">${ok ? "✓ " : ""}${txt}</span>`).join("");
}

/* Gera senha forte e aleatória (CSPRNG). Garante maiúscula, minúscula, número e especial. */
function generateStrongPassword(length = 16) {
  const UP = "ABCDEFGHJKLMNPQRSTUVWXYZ", LO = "abcdefghijkmnopqrstuvwxyz", NU = "23456789", SP = "!@#$%&*?";
  const all = UP + LO + NU + SP;
  const pick = (set) => {
    const max = 256 - (256 % set.length);
    const b = new Uint8Array(1);
    let v;
    do { crypto.getRandomValues(b); v = b[0]; } while (v >= max);
    return set[v % set.length];
  };
  const out = [pick(UP), pick(LO), pick(NU), pick(SP)];
  while (out.length < length) out.push(pick(all));
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out.join("");
}

/* Botões "Gerar senha forte" (cadastro, redefinição e troca de senha no perfil). */
function initPasswordGenerators() {
  document.querySelectorAll("[data-pw-gen]").forEach(box => {
    if (box.dataset.pwGenReady) return;
    box.dataset.pwGenReady = "1";
    const ids = box.dataset.pwGen.split("|");
    const btn = box.querySelector("[data-pw-gen-btn]");
    const out = box.querySelector("[data-pw-gen-out]");
    const val = box.querySelector("[data-pw-gen-value]");
    const copy = box.querySelector("[data-pw-gen-copy]");
    btn?.addEventListener("click", () => {
      const pw = generateStrongPassword(16);
      ids.forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        el.value = pw;
        el.dispatchEvent(new Event("input", { bubbles: true }));
      });
      if (val) val.textContent = pw;
      if (out) out.hidden = false;
    });
    copy?.addEventListener("click", async () => {
      const pw = val?.textContent || "";
      if (!pw) return;
      try { await navigator.clipboard.writeText(pw); toast(window.MyPlanI18n?.t("pwgen.copied", null, "Senha copiada") || "Senha copiada"); }
      catch { toast(pw); }
    });
  });
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initPasswordGenerators);
else initPasswordGenerators();

let activeResetToken = "";

function showAuthPanel(panel) {
  const loginPanel = $("#authLoginPanel");
  const forgotBox = $("#forgotBox");
  const resetBox = $("#resetBox");
  if (loginPanel) loginPanel.hidden = panel !== "login";
  if (forgotBox) forgotBox.hidden = panel !== "forgot";
  if (resetBox) resetBox.hidden = panel !== "reset";
  resetPasswordFieldVisibility($("#authView"));
}

const DEFAULT_GOOGLE_CLIENT_ID = "1075987097030-j9htnv6l02rfdbt4spbjp84btj8bopqq.apps.googleusercontent.com";
let gsiScriptLoaded = false;
function setupGoogleSignInButton(clientId) {
  const cid = String(clientId || window.FeriasApi?.getGoogleClientId?.() || DEFAULT_GOOGLE_CLIENT_ID).trim();
  const wrap = $("#googleBtnWrap");
  const fallbackBtn = $("#btnGoogleLoginFallback");
  const hint = $("#googleConfigHint");
  if (hint) hint.hidden = true;

  const initAndRender = () => {
    if (!window.google?.accounts?.id) return;
    window.google.accounts.id.initialize({
      client_id: cid,
      auto_select: false,
      callback: async resp => {
        try {
          const res = await window.FeriasApi.loginGoogle(resp.credential);
          if (res.legacyData && res.legacyData.data) {
            await window.FeriasApi.createTrip(res.legacyData.data.title || "Férias Final de Ano 2026", res.legacyData.data, res.legacyData.gmapsKey || "");
          }
          await enterApp();
        } catch (err) {
          $("#authError").textContent = err.message;
          $("#authError").hidden = false;
        }
      }
    });
    const w = Math.min(340, Math.max(240, (wrap.parentElement?.clientWidth || 340) - 4));
    wrap.innerHTML = "";
    window.google.accounts.id.renderButton(wrap, { theme: isDarkTheme() ? "filled_black" : "outline", size: "large", width: w, text: "continue_with" });
    if (fallbackBtn && wrap.children.length > 0) fallbackBtn.hidden = true;
  };

  if (fallbackBtn) {
    fallbackBtn.hidden = false;
    fallbackBtn.onclick = () => {
      if (window.google?.accounts?.id) {
        initAndRender();
        window.google.accounts.id.prompt();
      } else {
        toast("Carregando autenticação do Google... tente novamente em 1 segundo.");
      }
    };
  }

  if (window.google?.accounts?.id) {
    initAndRender();
    return;
  }
  if (gsiScriptLoaded) return;
  gsiScriptLoaded = true;
  const s = document.createElement("script");
  s.src = "https://accounts.google.com/gsi/client";
  s.async = true;
  s.onload = initAndRender;
  s.onerror = () => { gsiScriptLoaded = false; };
  document.head.appendChild(s);
}

function isSuperAdminProMode() {
  const u = window.FeriasApi?.getUser?.();
  return Boolean(window.FeriasApi?.isServer?.() && u?.isSuperAdmin === true && appMode === "professional");
}

function updateAdminMenuVisibility() {
  const u = window.FeriasApi?.getUser();
  const isAdm = Boolean(window.FeriasApi?.isServer() && u?.isAdmin);
  const isSuperPro = isSuperAdminProMode();
  const tabAdm = $("#tab-admin");
  const tabProAdm = $("#tab-pro-admin");
  const menuAdm = $("#btnMenuAdmin");
  const tabProQt = $("#tab-pro-qt-f39");
  if (tabAdm) tabAdm.hidden = !isAdm;
  if (tabProAdm) tabProAdm.hidden = !isAdm;
  if (menuAdm) menuAdm.hidden = !isAdm;
  if (tabProQt) tabProQt.hidden = !isSuperPro;
  if (!isSuperPro) {
    if (lastProView === "pro-qt-f39") lastProView = "pro-board";
    if ($("#view-pro-qt-f39")?.classList.contains("active")) {
      if (appMode === "professional") switchProView("pro-board");
      else switchAppView("gantt");
    }
    if ($("#view-pro-qt-f39")) $("#view-pro-qt-f39").innerHTML = "";
  }
  if (!isAdm && $("#view-admin")?.classList.contains("active")) {
    if (appMode === "professional") switchProView("pro-board");
    else switchAppView("gantt");
  }
}

function syncNicknameInputs() {
  const u = window.FeriasApi?.getUser?.() || {};
  const nick = u.nickname || "";
  if ($("#prof-nickname")) $("#prof-nickname").value = nick;
  if ($("#perCfgNickname")) $("#perCfgNickname").value = nick;
  if ($("#proCfgNickname")) $("#proCfgNickname").value = nick;
}

async function saveNicknameFromSettings(rawVal) {
  const nick = String(rawVal ?? "").trim().slice(0, 40);
  try {
    await window.FeriasApi.updateProfile({ nickname: nick });
    syncNicknameInputs();
    updateUserMenu();
    if (window.MyPlanPro?.populateProAssigneeSelect) window.MyPlanPro.populateProAssigneeSelect();
    if (appMode === "professional" && window.MyPlanPro?.renderAll) window.MyPlanPro.renderAll();
    else renderAll();
    toast(window.MyPlanI18n?.t?.("nick.saved_ok", "Nickname atualizado!") || "Nickname atualizado!");
  } catch (err) {
    toast(err?.message || "Erro ao salvar nickname.");
  }
}

function updateUserMenu() {
  const u = window.FeriasApi.getUser();
  const box = $("#menuUserInfo");
  if (u) {
    const roleTag = u.isSuperAdmin ? " · Super Admin" : (u.isAdmin ? " · Admin" : "");
    const shownName = u.nickname?.trim() || u.displayName || u.name;
    box.innerHTML = `<strong>${esc(shownName)}${roleTag}</strong><span>${esc(u.email)}</span>`;
    $("#btnLogout").hidden = false;
  } else {
    const offT = (k, f) => window.MyPlanI18n?.t?.(k, f) || f;
    box.innerHTML = `<button type="button" class="menu-login-btn" id="btnMenuGoLogin"><strong>${esc(offT("dsb.offline", "Modo Offline"))}</strong><span>${esc(offT("auth.goLogin", "Entrar / Criar conta"))}</span></button>`;
    $("#btnMenuGoLogin").onclick = () => openLoginScreen();
    $("#btnLogout").hidden = true;
  }
  syncNicknameInputs();
  updateAdminMenuVisibility();
  window.MyPlanDeskSidebar?.refresh?.();
}

/* Sai do Modo Offline e abre a tela de Login/Cadastro (re-checa o servidor). */
async function openLoginScreen() {
  const cfg = await window.FeriasApi.initServer();
  if (cfg.user) { location.reload(); return; }
  if (!cfg.serverAvailable) {
    toast(window.MyPlanI18n?.t?.("auth.serverUnavailable", "Servidor indisponível. Verifique sua conexão e tente novamente.") || "Servidor indisponível.");
    return;
  }
  $("#appShell").hidden = true;
  $("#authView").hidden = false;
  showAuthPanel("login");
  setupGoogleSignInButton(cfg.googleClientId);
  window.scrollTo(0, 0);
}
window.MyPlanOpenLogin = openLoginScreen;

async function enterApp() {
  $("#authView").hidden = true;
  $("#appShell").hidden = false;
  const usr = window.FeriasApi.getUser();
  if (usr?.appearance) hydrateAppearanceFromUser(usr);
  if (usr?.integrations?.gmapsKey && window.FeriasMaps && !window.FeriasMaps.hasKey()) {
    window.FeriasMaps.setKey(usr.integrations.gmapsKey);
  }
  updateUserMenu();

  // Aplicar Modo Inicial Padrão configurado pelo usuário (Profissional / Pessoal / Último usado)
  const stDefaultMode = appearancePrefs?.startup?.defaultMode;
  if (stDefaultMode === "professional" || stDefaultMode === "personal") {
    appMode = stDefaultMode;
  }

  const urlParams = new URLSearchParams(window.location.search);
  const urlProjectId = (urlParams.get("project") || "").trim();
  const urlProjectMode = (urlParams.get("mode") || "").trim();
  if (urlProjectMode === "professional" || urlProjectMode === "personal") {
    appMode = urlProjectMode;
  }

  await setAppMode(appMode, { skipLoad: true });
  await refreshTripsAndLoad(urlProjectId || undefined);
  applyStartupPreferencesForMode(appMode);
  if (urlProjectId) {
    try {
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete("project");
      cleanUrl.searchParams.delete("mode");
      history.replaceState(null, "", cleanUrl.pathname + (cleanUrl.search || "") + (cleanUrl.hash || ""));
    } catch {}
    if (!activeTrip || activeTrip.id !== urlProjectId) {
      const hasPending = (tripsCache.pendingShares || []).some(p => p && p.tripId === urlProjectId);
      if (hasPending) {
        toast("Você tem um convite pendente para este projeto. Aceite no banner acima para abri-lo.");
      } else {
        toast("Você não tem acesso a este projeto. Peça ao criador para convidar seu e-mail.");
      }
    }
  }
  setupPwaInstall();

  // Verificar imediatamente solicitações de exclusão pendentes para o criador (em qualquer modo)
  checkPendingDeletionRequests().catch(() => {});

  // v132: projeto ativo para módulos independentes (barra de armazenamento)
  window.MyPlanActiveTrip = () => activeTrip;

  // Inicializar Editor Rico de Documentos (v92)
  window.MyPlanDocEditor?.init?.({
    getActiveTrip: () => activeTrip,
    getState: () => state,
    getTripById: (id) => (typeof loadedTripsMap !== "undefined" && loadedTripsMap.get(id)) || (activeTrip?.id === id ? activeTrip : null),
    saveTrip: (tr, msg) => saveTripRecord(tr, msg),
    onDocsChanged: () => {
      try { renderModalAttachments(); } catch {}
      try { window.MyPlanPro?.renderProModalAttachments?.(); } catch {}
      try { window.MyPlanPro?.renderProDocs?.(); } catch {}
    }
  });
  if ($("#btnPersonalCardNewDoc")) {
    $("#btnPersonalCardNewDoc").onclick = () => window.MyPlanDocEditor?.openNew?.({
      cardId: editing || modalDraftId || "",
      tripId: editingTripRef?.id || activeTrip?.id || ""
    });
  }

  // A11: autores de "Ações Adotadas" resolvidos pelos participantes atuais do projeto
  window.MyPlanActionsLog?.setParticipantsProvider?.(() => {
    const tr = (typeof editingTripRef !== "undefined" && editingTripRef) || activeTrip;
    return Array.isArray(tr?.participants) ? tr.participants : [];
  });

  // Configurar UI de Associação e Unificação de Usuários (v95)
  window.MyPlanUserAssociationsUI?.configure({
    getActiveTrip: () => activeTrip,
    onTripMutated: async (tid) => {
      if (tid && activeTrip?.id === tid) {
        await openTripById(tid);
      } else {
        await refreshTripsAndLoad(activeTrip?.id);
      }
    },
    toast
  });

  // Inicializar Central de Notificações ("Sininho de Aviso") v79
  let navigateToAppTarget = null; // v135: também usado pelos links diretos (?project=&card=)
  window.MyPlanNotifications?.init({
    navigateFromNotification: navigateToAppTarget = async (n) => {
      if (!n) return;
      const goneMsg = window.MyPlanI18n?.t?.("notif.item_gone", "Este item não existe mais") || "Este item não existe mais";
      const targetMode = n.targetMode === "personal" ? "personal" : "professional";
      if (appMode !== targetMode) {
        await setAppMode(targetMode, { skipLoad: true });
      }
      if (n.projectId && activeTrip?.id !== n.projectId) {
        await refreshTripsAndLoad(n.projectId);
        if (activeTrip?.id !== n.projectId) {
          toast(goneMsg);
          return;
        }
      }
      const tab = n.targetTab || (targetMode === "professional" ? "pro-board" : "gantt");
      if (tab === "user-admin") {
        window.MyPlanUserAdmin?.open?.();
        return;
      }
      if (targetMode === "professional") switchProView(tab);
      else switchAppView(tab);

      if (n.actionKey === "user_associated" && n.targetAssigneeFilter) {
        setTimeout(() => {
          const sel = document.querySelector(targetMode === "professional" ? "#proBoardAssigneeFilter" : "#ganttAssigneeFilter");
          if (sel) {
            sel.value = n.targetAssigneeFilter;
            sel.dispatchEvent(new Event("change", { bubbles: true }));
          }
        }, 160);
        return;
      }

      if (n.actionKey === "merge_suggestion") {
        setTimeout(() => {
          const card = document.querySelector(targetMode === "professional" ? "#proUserAssocCard" : "#perUserAssocCard");
          if (card) {
            card.scrollIntoView({ behavior: "smooth", block: "center" });
            card.classList.add("notif-highlight-pulse");
            setTimeout(() => card.classList.remove("notif-highlight-pulse"), 2200);
          }
        }, 160);
        return;
      }

      if (n.entityType === "doc" && n.entityId && window.MyPlanDocEditor?.openDoc) {
        setTimeout(() => window.MyPlanDocEditor.openDoc(n.entityId), 120);
        return;
      }

      if (n.entityType === "card" && n.entityId) {
        const exists = (state.activities || []).some(a => a && a.id === n.entityId);
        if (!exists) {
          toast(goneMsg);
          return;
        }
        setTimeout(() => {
          if (targetMode === "professional") {
            window.MyPlanPro?.openProCardModal?.(n.entityId);
          } else {
            openModal(n.entityId);
          }
          if (n.section) {
            setTimeout(() => {
              const secMap = {
                checklist: targetMode === "professional" ? "#pc-subtasksList" : "#f-subtasksList",
                actionsLog: targetMode === "professional" ? "#pc-actionsLogBox" : "#f-actionsLogBox",
                attachments: targetMode === "professional" ? "#pc-attList" : "#f-attList",
                meet: targetMode === "professional" ? "#pc-meetingLink" : "#f-meetUrl",
                minutes: targetMode === "professional" ? "#pc-minutesList" : "#f-minutesList"
              };
              const targetEl = secMap[n.section] ? document.querySelector(secMap[n.section]) : null;
              if (targetEl) {
                targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
                targetEl.classList.add("notif-highlight-pulse");
                setTimeout(() => targetEl.classList.remove("notif-highlight-pulse"), 2200);
              }
            }, 180);
          }
        }, 120);
      } else if (n.entityType === "minute" && n.entityId) {
        const minObj = (state.minutes || []).find(m => m && m.id === n.entityId);
        if (!minObj) {
          toast(goneMsg);
          return;
        }
        setTimeout(() => {
          window.MyPlanMinutes?.openMinuteEditor?.(minObj.cardId || "", minObj.id);
        }, 120);
      }
    }
  });

  // v135: link direto para cartão / documento (/?project=ID&mode=...&card=CARD_ID ou &doc=DOC_ID)
  {
    const linkCard = (urlParams.get("card") || "").trim();
    const linkDoc = (urlParams.get("doc") || "").trim();
    if (urlProjectId && (linkCard || linkDoc) && navigateToAppTarget && activeTrip?.id === urlProjectId) {
      try {
        const u = new URL(window.location.href);
        u.searchParams.delete("card");
        u.searchParams.delete("doc");
        history.replaceState(null, "", u.pathname + (u.search || "") + (u.hash || ""));
      } catch {}
      const tm = getTripMode(activeTrip) === "personal" ? "personal" : "professional";
      setTimeout(() => {
        navigateToAppTarget({
          targetMode: tm,
          projectId: urlProjectId,
          targetTab: tm === "professional" ? "pro-board" : "gantt",
          entityType: linkDoc ? "doc" : "card",
          entityId: linkDoc || linkCard
        }).catch?.(() => {});
      }, 350);
    }
    // v136: link do WhatsApp para autorizar a sincronização automática com o Google Agenda (?gcal=1)
    if (urlParams.get("gcal") && activeTrip) {
      try {
        const u = new URL(window.location.href);
        u.searchParams.delete("gcal");
        history.replaceState(null, "", u.pathname + (u.search || "") + (u.hash || ""));
      } catch {}
      setTimeout(() => { try { openSmartCalendarModal(); } catch {} }, 600);
    }
  }

  window.FeriasApi.startPolling(
    () => activeTrip?.id,
    full => {
      const m = getTripMode(full.trip);
      const data = m === "professional" && window.MyPlanPro
        ? window.MyPlanPro.migrateProState(full.trip.data)
        : migrateState(full.trip.data);
      const tr = { ...full.trip, mode: m, data };
      tr.data.title = tr.name || tr.data.title;
      loadedTripsMap.set(tr.id, tr);
      if ((!activeTrip || tr.id === activeTrip.id) && m === appMode) {
        activeTrip = tr;
        state = tr.data;
        if (tr.gmapsKey && window.FeriasMaps && tr.gmapsKey !== window.FeriasMaps.getKey()) {
          window.FeriasMaps.setKey(tr.gmapsKey);
        }
      }
      renderTripDropdown();
      render();
    },
    list => {
      tripsCache = list;
      renderTripDropdown();
      renderPendingInvites();
    }
  );
}

let lastSyncInfo = { status: "local_only" };
function updateSyncBadge(info) {
  if (info && typeof info === "object") lastSyncInfo = info;
  const cur = lastSyncInfo;
  const pill = $("#syncBadge"), txt = $("#syncText"), menuSync = $("#menuSyncStatus");
  if (!pill) return;
  pill.setAttribute("data-status", cur.status);
  const tr = (k, fb) => (window.MyPlanI18n ? window.MyPlanI18n.t(k, null, fb) : fb);
  const map = {
    checking: tr("common.syncChecking", "Conectando..."),
    synced: tr("common.syncSynced", "Sincronizado na nuvem"),
    syncing: tr("common.syncSaving", "Salvando..."),
    offline: tr("common.syncOffline", "Sem rede"),
    local_only: tr("common.syncLocal", "Local"),
    unauth: tr("common.syncUnauth", "Desconectado")
  };
  const labelTxt = map[cur.status] || tr("common.syncLocal", "Local");
  if (txt) txt.textContent = labelTxt;
  const waiting = window.FeriasApi?.pendingSaveCount?.() || 0;
  pill.title = waiting ? tr("common.syncWaiting", "Sem internet — as alterações ficam guardadas neste aparelho e sobem sozinhas quando a conexão voltar.") : `Status: ${labelTxt}`;
  if (menuSync) {
    const dot = cur.status === "synced" ? "" : (cur.status === "syncing" ? "" : "");
    menuSync.textContent = `${dot} ${labelTxt}`;
  }
}

async function boot() {
  document.documentElement.setAttribute("data-mode", appMode);
  enhanceSidebarTabs();
  initTheme();
  initSidebarTooltips();
  initContextBarAndLayoutControls();
  initLogoSearchModal();
  initCommandPaletteAndShortcuts();
  initGlobalOutsideDismiss();
  const swInviteToken = new URLSearchParams(window.location.search).get("splitwiseInvite");
  if (swInviteToken && window.MyPlanSplitwise && window.FeriasApi?.getPublicSplitwise) {
    await openPublicSplitwiseGuestMode(swInviteToken);
    return;
  }
  initPasswordToggles();
  populateTypeSelectors();
  if (window.MyPlanPro) {
    window.MyPlanPro.init({
      applyCurrentAppearance,
      attachGanttPinchZoom,
      bindGanttEmptyCellClick,
      buildGanttColumnLayer,
      buildGanttRowBand,
      buildChecklistMarksHTML,
      buildChecklistTimelineHTML,
      getChecklistDeadlines,
      isChecklistRowsOn,
      refreshTripsAndLoad,
      expandChecklistForAnnual,
      annualCardsWithChecklist,
      isItemsOnlyCard,
      ganttScaleRows,
      cardTouchesRange,
      bindChecklistMarks,
      refreshChecklistMarksToggleUI,
      buildGanttScale,
      buildUnifiedItems,
      clone,
      closeAllGanttPopovers,
      convertPersonalActivityToProCard,
      convertProCardToPersonalActivity,
      createMultiSelect,
      DAY,
      days,
      detectUnifiedConflicts,
      ensureTargetTripForMode,
      ensureUnifiedSelection,
      ensureUnifiedTripsLoaded,
      esc,
      fileToBase64Obj,
      findActivityContext,
      fmtBR,
      fmtISO,
      fmtShortBR,
      GANTT_ZOOM_STEPS,
      getAppMode: () => appMode,
      getAppearance: () => appearancePrefs,
      getActiveTrip: () => activeTrip,
      getAllAvailableTags,
      getAllUnifiedTripEntries,
      getSelectedTrips,
      getState: () => state,
      getTypeInfoAny,
      getUnifiedBarExtraClasses,
      getUnifiedState: () => ({ unified: ganttUnifiedMode, conflictsOnly: ganttConflictsOnly }),
      isMultiTripMode,
      MON,
      MON_ABBR,
      MON_FULL,
      money,
      MULTI_TRIP_COLORS,
      num,
      openCheckModal,
      openModal: idOrOpts => window.openModal(idOrOpts),
      openPrintGanttModal,
      openProfileModal,
      openSmartCalendarModal,
      openWalletPassDirect,
      parseD,
      pickSupportedAudioMime,
      populateEventSelect,
      prefetchWalletPassForActivity,
      registerCustomTag,
      renderAppearancePanel,
      renderTripDropdown,
      renderUnifiedCardSubBadges,
      renderUnifiedStatusBar,
      reportHelpers,
      resolveTripRefById,
      sanitizeSheetRows,
      save,
      saveModeMenuOrder,
      saveTripRecord,
      sendPlanToMyWhatsApp,
      setUnifiedState: next => toggleUnifiedGanttMode(next),
      switchProView,
      deletePersonalCardPermanent,
      discardPersonalModalChanges,
      getPersonalAllActivities,
      openPersonalModalWithFiles,
      renderPersonalDriveParams,
      savePersonalModalFromUnsaved,
      switchAppView,
      syncSingleActivityToCalendar,
      toast,
      toggleGanttFullscreen,
      cycleGanttDensity,
      getGanttDensity,
      refreshGanttDensityUI,
      uid,
      unarchivePersonalCard,
      unifiedConflictMap,
      unifiedMetaMap,
      openTripById,
      WD
    });
  }
  window.FeriasApi.onStatus(updateSyncBadge);

  if (window.MyPlanI18n) {
    window.MyPlanI18n.setProjectCurrencyProvider(() => state?.params?.currency || "");
    window.MyPlanI18n.onChange(({ reason }) => {
      syncLocaleDateArrays();
      enhanceSidebarTabs(true);
      applyLayoutPrefs();
      // Atualiza etiquetas de modo / botão switch sem trocar de projeto
      const isPro = appMode === "professional";
      const i18n = window.MyPlanI18n;
      if ($("#brandModeTag")) $("#brandModeTag").textContent = isPro ? i18n.t("nav.proShort", null, "PRO") : i18n.t("nav.modePersonal", null, "Pessoal");
      const swBtn = $("#btnModeSwitch");
      if (swBtn) {
        const full = swBtn.querySelector(".mode-switch-full");
        const short = swBtn.querySelector(".mode-switch-short");
        if (full) full.textContent = isPro ? i18n.t("nav.switchToPersonal") : i18n.t("nav.switchToPro");
        if (short) short.textContent = isPro ? i18n.t("nav.personalShort") : i18n.t("nav.proShort");
      }
      if ($("#btnAddLabel")) $("#btnAddLabel").textContent = isPro ? i18n.t("nav.addCard") : i18n.t("nav.addEvent");
      if ($("#btnShareTripLabel")) $("#btnShareTripLabel").textContent = isPro ? i18n.t("nav.menu.shareProject") : i18n.t("nav.menu.shareTrip");
      if ($("#ganttViewPopLabel")) {
        const gKey = ganttMode === "annual" ? "gantt.annual" : (ganttMode === "timeline" ? "gantt.timeline" : "gantt.gantt");
        $("#ganttViewPopLabel").textContent = i18n.t(gKey, null, $("#ganttViewPopLabel").textContent);
      }
      updateContextBar();
      updateSyncBadge();
      if ($("#view-params")?.classList.contains("active")) {
        renderRegionSettingsPanel($("#personalRegionHost"), "personal");
        renderAppearancePanel($("#personalAppearanceHost"), "personal");
      }
      if ($("#view-pro-params")?.classList.contains("active")) {
        renderRegionSettingsPanel($("#proRegionHost"), "professional");
        renderAppearancePanel($("#proAppearanceHost"), "professional");
      }
      if (reason !== "init" && !$("#appShell")?.hidden) {
        if (isPro) window.MyPlanPro?.renderAll?.();
        else render();
      }
    });
  }

  const cfg = await window.FeriasApi.initServer();
  if (cfg.user && window.MyPlanI18n?.hydrateFromUser) {
    await window.MyPlanI18n.hydrateFromUser(cfg.user);
  }
  if (!cfg.serverAvailable) {
    // Fallback offline sem servidor
    await enterApp();
    return;
  }

  const resetToken = new URLSearchParams(location.search).get("resetToken");
  if (resetToken) {
    $("#authView").hidden = false;
    $("#appShell").hidden = true;
    showAuthPanel("reset");
    const fb = $("#resetFeedback");
    const hint = $("#resetEmailHint");
    const submitBtn = $("#btnResetSubmit");
    fb.hidden = true;
    activeResetToken = resetToken;
    renderPasswordRules("#resetPwChecklist", "");
    try {
      const info = await window.FeriasApi.validateResetToken(resetToken);
      if (hint) hint.textContent = `Redefinindo senha da conta ${info.emailMasked}.`;
      if (submitBtn) submitBtn.disabled = false;
    } catch (err) {
      if (hint) hint.textContent = "";
      fb.className = "auth-error";
      fb.textContent = err.message || "Link de redefinição inválido ou expirado.";
      fb.hidden = false;
      if (submitBtn) submitBtn.disabled = true;
    }
    return;
  }

  if (cfg.user) {
    await enterApp();
  } else {
    $("#authView").hidden = false;
    $("#appShell").hidden = true;
    showAuthPanel("login");
    setupGoogleSignInButton(cfg.googleClientId);
  }
}

/* ---------- EVENTOS ---------- */
$("#authThemeBtn").onclick = $("#btnTheme").onclick = () => {
  themeRenderReady = true;
  applyTheme(isDarkTheme() ? "light" : "dark");
};

/* v117: API mínima de aparência para a sidebar desktop (app/desktop-sidebar.js).
   Só expõe os handlers já existentes — nenhuma regra nova de preferência. */
window.MyPlanAppearanceApi = {
  getMode: () => appMode,
  isDark: () => isDarkTheme(),
  toggleTheme: () => $("#btnTheme")?.click(),
  getLayout: () => ({ ...(appearancePrefs.layout || {}) }),
  getUiStyle: () => appearancePrefs[appMode === "professional" ? "professional" : "personal"]?.uiStyle || "nova",
  getUiStyles: () => UI_STYLE_PRESETS.map(st => ({
    id: st.id,
    name: window.MyPlanI18n?.t ? window.MyPlanI18n.t(st.nameKey, null, st.fallbackName) : st.fallbackName,
    desc: window.MyPlanI18n?.t ? window.MyPlanI18n.t(st.descKey, null, st.fallbackDesc) : st.fallbackDesc,
    swatches: Array.isArray(st.swatches) ? st.swatches.slice(0, 3) : []
  })),
  applyUiStyle: (id) => applyUiStylePreset(id),
  toggleAutoCollapse: () => toggleAutoCollapseHeavy(),
  setTopBarVisible: (on) => setTopBarVisible(on),
  setNavPosition: (pos) => setNavPosition(pos),
  setLayoutFrozen: (on) => {
    const was = sidebarLayoutFrozen;
    sidebarLayoutFrozen = Boolean(on);
    if (was && !sidebarLayoutFrozen) applyLayoutPrefs();
  }
};

/* v118: colunas dos Quadros Pessoais (reordenar / arquivar / restaurar) */
window.MyPlanBoardColumns?.register("personal", {
  getData: () => { ensurePersonalBoardColumns(); return state; },
  save: (msg) => save(msg),
  canEdit: () => activeTrip?.role !== "viewer",
  openCard: (id) => window.openModal(id),
  uid: () => uid(),
  toast: (m) => toast(m)
});

$("#authModeTabs").querySelectorAll("button").forEach(b => {
  b.onclick = () => {
    authMode = b.dataset.amode;
    const isReg = authMode === "register";
    $("#authModeTabs").querySelectorAll("button").forEach(x => x.classList.toggle("active", x === b));
    $("#authNameWrap").hidden = !isReg;
    $("#authName").required = isReg;
    if ($("#authForgotRow")) $("#authForgotRow").hidden = isReg;
    if ($("#authPwChecklist")) {
      $("#authPwChecklist").hidden = !isReg;
      if (isReg) renderPasswordRules("#authPwChecklist", $("#authPassword").value);
    }
    const authGen = document.querySelector('[data-pw-gen="authPassword"]');
    if (authGen) authGen.hidden = !isReg;
    $("#authPassword").minLength = isReg ? 8 : 6;
    $("#authPassword").autocomplete = isReg ? "new-password" : "current-password";
    $("#authPassword").placeholder = isReg ? "Mín. 8 caracteres (A-Z, a-z, 0-9, !@#)" : "Digite sua senha";
    $("#authSubmitBtn").textContent = isReg ? "Criar conta e entrar" : "Entrar";
    $("#authError").hidden = true;
  };
});

$("#authPassword").addEventListener("input", () => {
  if ($("#authError")) $("#authError").hidden = true;
  if (authMode === "register") renderPasswordRules("#authPwChecklist", $("#authPassword").value);
});

if ($("#btnForgotPassword")) {
  $("#btnForgotPassword").onclick = () => {
    $("#forgotEmail").value = $("#authEmail").value.trim();
    $("#forgotFeedback").hidden = true;
    showAuthPanel("forgot");
    $("#forgotEmail").focus();
  };
}

if ($("#btnBackToLogin")) {
  $("#btnBackToLogin").onclick = () => {
    showAuthPanel("login");
    setupGoogleSignInButton(window.FeriasApi.getGoogleClientId());
  };
}

if ($("#forgotForm")) {
  $("#forgotForm").onsubmit = async e => {
    e.preventDefault();
    const fb = $("#forgotFeedback");
    const btn = $("#btnSendForgot");
    fb.hidden = true;
    btn.disabled = true;
    try {
      const res = await window.FeriasApi.forgotPassword($("#forgotEmail").value.trim());
      fb.className = "auth-success";
      fb.textContent = "" + (res.message || "Link de redefinição enviado para seu e-mail!");
      fb.hidden = false;
    } catch (err) {
      fb.className = "auth-error";
      fb.textContent = err.message || "Não foi possível enviar o link.";
      fb.hidden = false;
    } finally {
      btn.disabled = false;
    }
  };
}

if ($("#resetNewPassword")) {
  $("#resetNewPassword").addEventListener("input", () => {
    renderPasswordRules("#resetPwChecklist", $("#resetNewPassword").value);
  });
}

if ($("#btnResetBackLogin")) {
  $("#btnResetBackLogin").onclick = () => {
    activeResetToken = "";
    try { history.replaceState(null, "", location.pathname + location.hash); } catch {}
    showAuthPanel("login");
    setupGoogleSignInButton(window.FeriasApi.getGoogleClientId());
  };
}

if ($("#resetForm")) {
  $("#resetForm").onsubmit = async e => {
    e.preventDefault();
    const fb = $("#resetFeedback");
    const btn = $("#btnResetSubmit");
    fb.hidden = true;
    const newPw = $("#resetNewPassword").value;
    const confPw = $("#resetConfirmPassword").value;
    const check = validateStrongPasswordClient(newPw);
    if (!check.valid) {
      fb.className = "auth-error";
      fb.textContent = check.error;
      fb.hidden = false;
      return;
    }
    if (newPw !== confPw) {
      fb.className = "auth-error";
      fb.textContent = "As senhas digitadas não conferem.";
      fb.hidden = false;
      return;
    }
    btn.disabled = true;
    try {
      await window.FeriasApi.resetPassword(activeResetToken, newPw, confPw);
      activeResetToken = "";
      toast("Senha redefinida com sucesso!");
      // v131: a redefinição encerra as sessões antigas; recarrega do zero com a sessão nova
      // (antes o app reaproveitava o estado da sessão revogada e os planejamentos apareciam vazios até o F5)
      setTimeout(() => location.replace(location.pathname + location.hash), 600);
    } catch (err) {
      fb.className = "auth-error";
      fb.textContent = err.message || "Não foi possível redefinir a senha.";
      fb.hidden = false;
      btn.disabled = false;
    }
  };
}

$("#authForm").onsubmit = async e => {
  e.preventDefault();
  const errEl = $("#authError");
  errEl.hidden = true;
  const email = $("#authEmail").value.trim();
  const pass = $("#authPassword").value;
  try {
    if (authMode === "register") {
      const pwCheck = validateStrongPasswordClient(pass);
      if (!pwCheck.valid) {
        errEl.textContent = pwCheck.error;
        errEl.hidden = false;
        return;
      }
      const name = $("#authName").value.trim();
      const res = await window.FeriasApi.register(name, email, pass);
      if (res.legacyData && res.legacyData.data) {
        await window.FeriasApi.createTrip(res.legacyData.data.title || "Férias Final de Ano 2026", res.legacyData.data, res.legacyData.gmapsKey || "");
      }
    } else {
      await window.FeriasApi.login(email, pass);
    }
    await enterApp();
  } catch (err) {
    errEl.textContent = err.message || "Erro na autenticação.";
    errEl.hidden = false;
  }
};

$("#btnLogout").onclick = async () => {
  selectedTripIds = [];
  unifiedSelectedTripIds = null;
  unifiedSelectionCustomized = false;
  unifiedCalMenuOpenBarId = null;
  loadedTripsMap.clear();
  try {
    localStorage.removeItem(SELECTED_TRIPS_KEY);
    localStorage.removeItem(SELECTED_TRIPS_PRO_KEY);
    localStorage.removeItem(getUnifiedTripsStorageKey());
  } catch {}
  await window.FeriasApi.logout();
  location.reload();
};

$("#btnNewTrip").onclick = () => {
  const isPro = appMode === "professional";
  if ($("#nt-modalTitle")) $("#nt-modalTitle").textContent = isPro ? "Criar Novo Projeto Profissional" : "Criar Nova Viagem / Férias";
  if ($("#nt-nameLabel")) $("#nt-nameLabel").textContent = isPro ? "Nome do projeto / agenda profissional" : "Nome das férias / viagem";
  if ($("#nt-name")) $("#nt-name").placeholder = isPro ? "Ex: Lançamento App Q2, Consultoria Cliente X..." : "Ex: Férias Julho 2027, Feriado Carnaval...";
  if ($("#nt-copyVehicleWrap")) $("#nt-copyVehicleWrap").hidden = isPro;
  if ($("#nt-submitBtn")) $("#nt-submitBtn").textContent = isPro ? "Criar projeto" : "Criar do zero";
  $("#nt-name").value = "";
  $("#newTripModal").showModal();
};
$("#btnCloseNewTrip").onclick = $("#btnCancelNewTrip").onclick = () => $("#newTripModal").close();
$("#newTripForm").onsubmit = async e => {
  e.preventDefault();
  const name = $("#nt-name").value.trim();
  if (!name) return;
  const isPro = appMode === "professional";
  if (isPro) {
    const data = window.createBlankProData ? window.createBlankProData(name) : { mode: "professional", title: name, activities: [], checklist: [] };
    const created = await window.FeriasApi.createTrip(name, data, "", "professional");
    $("#newTripModal").close();
    await refreshTripsAndLoad(created.id);
    toast(`Projeto "${name}" criado!`);
  } else {
    const copyVeh = $("#nt-copyVehicle").checked;
    const data = window.createBlankTripData(name, copyVeh ? state.vehicle : null);
    const created = await window.FeriasApi.createTrip(name, data, window.FeriasMaps.getKey(), "personal");
    $("#newTripModal").close();
    await refreshTripsAndLoad(created.id);
    toast(`Viagem "${name}" criada!`);
  }
};

$("#btnRenameTrip").onclick = async () => {
  if (!activeTrip) return;
  const isPro = appMode === "professional";
  const n = await window.myplanPromptDialog?.({
    title: isPro ? "Renomear Projeto" : "Renomear Viagem",
    label: isPro ? "Novo nome para este projeto" : "Novo nome para estas férias",
    value: state.title || activeTrip.name,
    submitLabel: "Salvar"
  });
  if (!n || !n.trim()) return;
  state.title = n.trim();
  activeTrip.name = state.title;
  save(isPro ? "Projeto renomeado" : "Viagem renomeada");
  await refreshTripsAndLoad(activeTrip.id);
};

/* ---------- PROTEÇÃO CONTRA EXCLUSÃO DE PLANEJAMENTOS COMPARTILHADOS (10 DIAS) ---------- */
let pendingCollabDeleteTrip = null;
let ownerDeletionQueue = [];
const dismissedDeletionIdsThisSession = new Set();

function openCollabDeleteModal(trip) {
  if (!trip) return;
  pendingCollabDeleteTrip = trip;
  const dlg = $("#collabDeleteModal");
  const meta = $("#collabDeleteMeta");
  if (meta) {
    meta.innerHTML = `
      <div><strong>Planejamento:</strong> ${esc(trip.name || state.title || "Planejamento")}</div>
      <div><strong>Criador original:</strong> ${esc(trip.ownerName || trip.ownerEmail || "Proprietário")}</div>
      <div><strong>Prazo automático:</strong> 10 dias sem resposta</div>
    `;
  }
  dlg?.showModal?.();
}

if ($("#btnCollabDeleteClose")) $("#btnCollabDeleteClose").onclick = () => $("#collabDeleteModal")?.close();
if ($("#btnCollabDeleteCancel")) $("#btnCollabDeleteCancel").onclick = () => $("#collabDeleteModal")?.close();
if ($("#btnCollabDeleteConfirm")) {
  $("#btnCollabDeleteConfirm").onclick = async () => {
    const trip = pendingCollabDeleteTrip;
    if (!trip) return;
    const btn = $("#btnCollabDeleteConfirm");
    btn.disabled = true;
    try {
      const res = await window.FeriasApi.requestTripDeletion(trip.id);
      $("#collabDeleteModal")?.close();
      if (res?.alreadyPending) {
        toast(`Já existe uma solicitação de exclusão pendente (${res.request?.daysRemaining ?? 10} dias restantes).`);
      } else {
        toast("Solicitação enviada ao criador! Sem resposta em 10 dias, o planejamento será excluído automaticamente.");
      }
    } catch (err) {
      toast("" + (err.message || "Não foi possível enviar a solicitação."));
    } finally {
      btn.disabled = false;
      pendingCollabDeleteTrip = null;
    }
  };
}

function showNextOwnerDeletionAlert() {
  const dlg = $("#ownerDeletionAlertModal");
  if (!dlg || dlg.open) return;
  const next = ownerDeletionQueue.find(r => r && !dismissedDeletionIdsThisSession.has(r.id));
  if (!next) return;
  dlg.dataset.reqId = next.id;
  dlg.dataset.tripId = next.tripId;
  const requesterLabel = next.requestedByName && next.requestedByName !== next.requestedByEmail
    ? `${next.requestedByName} (${next.requestedByEmail})`
    : (next.requestedByEmail || next.requestedByName || "Um colaborador");
  const days = Math.max(0, Number(next.daysRemaining ?? 10));
  const daysTxt = days === 1 ? "1 dia" : `${days} dias`;
  const msgEl = $("#ownerDeletionAlertMsg");
  if (msgEl) {
    msgEl.innerHTML = `<strong>${esc(requesterLabel)}</strong> solicitou a exclusão do planejamento <strong>"${esc(next.tripName)}"</strong> criado por você. Sem resposta, ele será excluído automaticamente em <strong>${esc(daysTxt)}</strong>.`;
  }
  const cdEl = $("#ownerDeletionAlertCountdown");
  if (cdEl) {
    const expStr = next.expiresAt ? new Date(next.expiresAt).toLocaleDateString("pt-BR") : "";
    cdEl.innerHTML = `<span><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='12' r='10'/><polyline points='12 6 12 12 16 14'/></svg> Exclusão automática prevista para <strong>${esc(expStr)}</strong> (${esc(daysTxt)} restantes)</span>`;
  }
  dlg.showModal();
}

async function checkPendingDeletionRequests() {
  if (!window.FeriasApi?.isServer?.() || !window.FeriasApi?.getUser?.()) return;
  const res = await window.FeriasApi.listDeletionRequests();
  ownerDeletionQueue = Array.isArray(res?.pendingForOwner) ? res.pendingForOwner : [];
  if (ownerDeletionQueue.length) {
    showNextOwnerDeletionAlert();
  }
}

async function handleOwnerDeletionDecision(action) {
  const dlg = $("#ownerDeletionAlertModal");
  const reqId = dlg?.dataset?.reqId;
  const tripId = dlg?.dataset?.tripId;
  if (!reqId) return;
  const btnA = $("#btnOwnerDelAccept");
  const btnR = $("#btnOwnerDelReject");
  if (btnA) btnA.disabled = true;
  if (btnR) btnR.disabled = true;
  try {
    await window.FeriasApi.respondDeletionRequest(reqId, action);
    ownerDeletionQueue = ownerDeletionQueue.filter(r => r.id !== reqId);
    dlg.close();
    if (action === "accept") {
      loadedTripsMap.delete(tripId);
      selectedTripIds = selectedTripIds.filter(x => x !== tripId);
      try { localStorage.setItem(getSelectedTripsStorageKey(), JSON.stringify(selectedTripIds)); } catch {}
      toast("Exclusão aceita. O planejamento foi removido definitivamente.");
      await refreshTripsAndLoad();
    } else {
      toast("Solicitação recusada! O planejamento foi mantido.");
    }
    if (ownerDeletionQueue.length) {
      setTimeout(showNextOwnerDeletionAlert, 250);
    }
  } catch (err) {
    toast("" + (err.message || "Falha ao processar decisão."));
  } finally {
    if (btnA) btnA.disabled = false;
    if (btnR) btnR.disabled = false;
  }
}

if ($("#btnOwnerDelAccept")) $("#btnOwnerDelAccept").onclick = () => handleOwnerDeletionDecision("accept");
if ($("#btnOwnerDelReject")) $("#btnOwnerDelReject").onclick = () => handleOwnerDeletionDecision("reject");
if ($("#btnOwnerDelLater")) {
  $("#btnOwnerDelLater").onclick = () => {
    const dlg = $("#ownerDeletionAlertModal");
    const reqId = dlg?.dataset?.reqId;
    if (reqId) dismissedDeletionIdsThisSession.add(reqId);
    dlg?.close();
    toast("Tudo bem! Lembraremos você novamente na próxima abertura.");
    setTimeout(showNextOwnerDeletionAlert, 250);
  };
}

$("#btnDeleteTrip").onclick = async () => {
  const isPro = appMode === "professional";
  if (!activeTrip) return;
  if (activeTrip.role !== "owner") {
    openCollabDeleteModal(activeTrip);
    return;
  }
  if (!confirm(`Excluir permanentemente "${state.title}" e todos os anexos?`)) return;
  const delId = activeTrip.id;
  await window.FeriasApi.deleteTrip(delId);
  loadedTripsMap.delete(delId);
  selectedTripIds = selectedTripIds.filter(x => x !== delId);
  try { localStorage.setItem(getSelectedTripsStorageKey(), JSON.stringify(selectedTripIds)); } catch {}
  toast(isPro ? "Projeto excluído" : "Viagem excluída");
  await refreshTripsAndLoad();
};

if ($("#btnShareTrip")) $("#btnShareTrip").onclick = openShareModal;
$("#btnCloseShare").onclick = () => $("#shareModal").close();
if ($("#shareProjectLinkInput")) {
  $("#shareProjectLinkInput").onclick = () => $("#shareProjectLinkInput").select();
}
if ($("#btnCopyProjectLink")) {
  let copyResetTimer = null;
  $("#btnCopyProjectLink").onclick = async () => {
    const inp = $("#shareProjectLinkInput");
    const url = (inp?.value || getCurrentProjectShareUrl() || "").trim();
    if (!url) return;
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        copied = true;
      }
    } catch {}
    if (!copied && inp) {
      try {
        inp.focus();
        inp.select();
        copied = document.execCommand("copy");
      } catch {}
    }
    if ($("#btnCopyProjectLinkText")) {
      $("#btnCopyProjectLinkText").textContent = "Copiado!";
      clearTimeout(copyResetTimer);
      copyResetTimer = setTimeout(() => {
        if ($("#btnCopyProjectLinkText")) $("#btnCopyProjectLinkText").textContent = "Copiar link";
      }, 2000);
    }
    toast("Link do projeto copiado!");
  };
}
function renderShareEmailFeedback(resObj, email) {
  const fb = $("#shareEmailFeedback");
  if (!fb) return;
  const st = resObj?.emailStatus;
  if (!st) {
    fb.hidden = true;
    fb.innerHTML = "";
    return;
  }
  const t = (k, def, vars) => {
    let s = window.MyPlanI18n?.t ? window.MyPlanI18n.t(k, def) : def;
    if (s === k && def) s = def;
    if (vars) Object.entries(vars).forEach(([kk, vv]) => { s = s.replaceAll(`{${kk}}`, String(vv ?? "")); });
    return s;
  };
  fb.hidden = false;
  if (st.status === "sent") {
    fb.className = "share-email-feedback is-ok";
    fb.innerHTML = `<svg class="mp-ico" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
      <span>${esc(t("share.emailSentOk", "Convite enviado por e-mail para {email}", { email }))}</span>`;
  } else {
    const errTxt = st.error === "EMAIL_NOT_CONFIGURED"
      ? t("share.emailNotConfigured", "Provedor SMTP/Resend não configurado neste servidor.")
      : (st.error || t("share.emailFailedGeneric", "Falha no envio do e-mail."));
    const curUsr = window.FeriasApi?.getUser?.();
    const isSuper = Boolean(curUsr?.isSuperAdmin);
    const quickSetupHtml = isSuper ? `
      <div class="share-quick-smtp" style="margin-top:8px;padding:10px 12px;border-radius:9px;background:var(--bg2);border:1px solid var(--border);color:var(--text)">
        <div style="font-weight:700;font-size:0.82rem;margin-bottom:4px;color:var(--text-strong)">Ativar envio automático de e-mails (configuração única no servidor)</div>
        <p class="muted small" style="margin:0 0 8px">Servidores VPS bloqueiam porta 25 sem autenticação para evitar spam no Gmail/Outlook. Informe abaixo 1 conta remetente (fica salva criptografada para todos os convites futuros):</p>
        <div style="display:grid;gap:6px">
          <select id="qsmtpProvider" style="padding:6px 8px;border-radius:7px;border:1px solid var(--border);background:var(--surface);color:var(--text);font-size:0.8rem">
            <option value="gmail">Gmail (${esc(curUsr?.email || "seu@gmail.com")} + Senha de App)</option>
            <option value="hostinger">Hostinger E-mail (@digitalinpulse.com.br)</option>
            <option value="resend">Resend API Key (re_...)</option>
          </select>
          <input type="email" id="qsmtpUser" value="${esc(curUsr?.email || "")}" placeholder="E-mail remetente (ex: contato@digitalinpulse.com.br)" style="padding:6px 8px;border-radius:7px;border:1px solid var(--border);background:var(--surface);color:var(--text);font-size:0.82rem">
          <input type="password" id="qsmtpPass" placeholder="Senha de App de 16 letras do Google (sem ou com espaços)" autocomplete="off" style="padding:6px 8px;border-radius:7px;border:1px solid var(--border);background:var(--surface);color:var(--text);font-size:0.82rem">
          <div id="qsmtpHelp" class="muted small" style="font-size:0.74rem">Crie em 10s sua Senha de App em: <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener">myaccount.google.com/apppasswords</a></div>
          <button type="button" class="btn primary small" id="btnQsmtpSaveSend">Salvar e Enviar Convite Agora</button>
        </div>
      </div>` : "";

    fb.className = "share-email-feedback is-warn";
    fb.innerHTML = `<div class="share-fb-row">
        <svg class="mp-ico" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
        <span>${esc(t("share.emailFailedMsg", "Convite salvo, mas o e-mail para {email} não pôde ser enviado ({error}).", { email, error: errTxt }))}</span>
      </div>
      <div class="share-fb-actions">
        ${resObj?.id ? `<button type="button" class="btn ghost small" id="btnShareFbResend" data-sid="${esc(resObj.id)}" data-email="${esc(email)}">${esc(t("share.resendEmail", "Reenviar e-mail"))}</button>` : ""}
        <button type="button" class="btn ghost small" id="btnShareFbCopy">${esc(t("share.copyInviteLink", "Copiar link do convite"))}</button>
      </div>
      ${quickSetupHtml}`;

    const provSel = $("#qsmtpProvider", fb);
    const usrInp = $("#qsmtpUser", fb);
    const passInp = $("#qsmtpPass", fb);
    const helpEl = $("#qsmtpHelp", fb);
    if (provSel) {
      provSel.onchange = () => {
        const v = provSel.value;
        if (v === "gmail") {
          if (usrInp) { usrInp.hidden = false; usrInp.value = curUsr?.email || ""; usrInp.placeholder = "seu@gmail.com"; }
          if (passInp) passInp.placeholder = "Senha de App de 16 letras do Google";
          if (helpEl) helpEl.innerHTML = `Gere em 10s sua Senha de App em: <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener">myaccount.google.com/apppasswords</a>`;
        } else if (v === "hostinger") {
          if (usrInp) { usrInp.hidden = false; usrInp.value = ""; usrInp.placeholder = "contato@digitalinpulse.com.br"; }
          if (passInp) passInp.placeholder = "Senha da caixa de e-mail Hostinger";
          if (helpEl) helpEl.textContent = "Usa automaticamente smtp.hostinger.com (porta 465 SSL).";
        } else {
          if (usrInp) usrInp.hidden = true;
          if (passInp) passInp.placeholder = "Cole sua chave Resend API (re_...)";
          if (helpEl) helpEl.innerHTML = `Crie chave gratuita (3.000 e-mails/mês) em <a href="https://resend.com/api-keys" target="_blank" rel="noopener">resend.com/api-keys</a>`;
        }
      };
    }
    const btnQSave = $("#btnQsmtpSaveSend", fb);
    if (btnQSave) {
      btnQSave.onclick = async () => {
        const prov = provSel?.value || "gmail";
        const uVal = (usrInp?.value || "").trim();
        const pVal = (passInp?.value || "").trim();
        if (!pVal || (prov !== "resend" && !uVal)) {
          toast("Preencha o e-mail remetente e a senha/chave.");
          return;
        }
        btnQSave.disabled = true;
        btnQSave.textContent = "Conectando e enviando...";
        try {
          if (prov === "resend") {
            await window.FeriasApi.adminSaveSystemSettings({ resendApiKey: pVal });
          } else {
            const host = prov === "hostinger" ? "smtp.hostinger.com" : "smtp.gmail.com";
            await window.FeriasApi.adminSaveSystemSettings({
              smtpHost: host,
              smtpPort: "465",
              smtpSecure: "1",
              smtpUser: uVal,
              smtpPass: pVal,
              smtpFrom: `Ziza <${uVal}>`
            });
          }
          if (resObj?.id) {
            const r2 = await window.FeriasApi.resendShareEmail(activeTrip.id, resObj.id);
            renderShareEmailFeedback(r2, email);
            await refreshShareList();
            if (r2?.emailStatus?.status === "sent") {
              toast(`Pronto! E-mail ativado e convite enviado para ${email}!`);
            }
          } else {
            toast("Envio automático de e-mails ativado com sucesso!");
          }
        } catch (err) {
          toast("" + (err.message || err));
          btnQSave.disabled = false;
          btnQSave.textContent = "Salvar e Enviar Convite Agora";
        }
      };
    }
    const btnResend = $("#btnShareFbResend", fb);
    if (btnResend) {
      btnResend.onclick = async () => {
        btnResend.disabled = true;
        try {
          const r2 = await window.FeriasApi.resendShareEmail(activeTrip.id, btnResend.dataset.sid);
          renderShareEmailFeedback(r2, btnResend.dataset.email);
          await refreshShareList();
        } catch (err) {
          toast("" + err.message);
        } finally {
          btnResend.disabled = false;
        }
      };
    }
    const btnCopy = $("#btnShareFbCopy", fb);
    if (btnCopy) {
      btnCopy.onclick = async () => {
        const url = resObj?.inviteUrl || $("#shareProjectLinkInput")?.value || getCurrentProjectShareUrl();
        try {
          if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(url);
        } catch {}
        toast(t("share.linkCopied", "Link do convite copiado!"));
      };
    }
  }
}

$("#shareForm").onsubmit = async e => {
  e.preventDefault();
  const emailVal = $("#shareEmail").value.trim();
  const roleVal = $("#shareRole").value;
  const pendingMergeVal = $("#sharePendingMergeSelect")?.value || "";
  try {
    const resObj = await window.FeriasApi.shareTrip(activeTrip.id, emailVal, roleVal, pendingMergeVal);
    $("#shareEmail").value = "";
    if ($("#sharePendingMergeSelect")) $("#sharePendingMergeSelect").value = "";
    renderShareEmailFeedback(resObj, emailVal);
    await refreshShareList();
    if (window.FeriasApi.isServer()) {
      tripsCache = await window.FeriasApi.listTrips();
      updateCrossingsMenuVisibility();
    }
    if (resObj?.emailStatus?.status === "sent") {
      toast((window.MyPlanI18n?.t?.("share.emailSentOk", "Convite enviado por e-mail para {email}") || "Convite enviado por e-mail para {email}").replace("{email}", emailVal));
    } else {
      toast(window.MyPlanI18n?.t?.("share.savedButEmailFailed", "Convite salvo. Copie o link ou reenvie o e-mail.") || "Convite salvo. Copie o link ou reenvie o e-mail.");
    }
  } catch (err) {
    toast("" + err.message);
  }
};

if ($("#btnMenuCrossings")) $("#btnMenuCrossings").onclick = openCrossingsModal;
if ($("#btnCloseCrossings")) $("#btnCloseCrossings").onclick = () => $("#crossingsModal").close();
if ($("#btnCrossingsDone")) $("#btnCrossingsDone").onclick = () => $("#crossingsModal").close();

$("#btnPendingInvites").onclick = () => $("#invitesBanner").scrollIntoView({ behavior: "smooth" });

function switchAppView(viewId) {
  if (viewId === "pro-qt-f39") viewId = "gantt";
  const prevView = currentActiveViewId;
  currentActiveViewId = viewId;
  sidebarManualExpandOnHeavy = false;
  boardCondensedSidebarExpanded = false;
  if (viewId !== "admin") lastPersonalView = viewId;
  if (prevView && prevView !== viewId && !prevView.startsWith("pro-") && window.MyPlanPersonalFilters?.onViewSwitch) {
    window.MyPlanPersonalFilters.onViewSwitch(prevView, viewId);
    if (!window.MyPlanPersonalFilters.isSyncEnabled?.()) render();
  }
  $("#tabs")?.querySelectorAll(".tab").forEach(x => x.classList.toggle("active", x.dataset.view === viewId));
  $("#tabsPro")?.querySelectorAll(".tab").forEach(x => x.classList.toggle("active", x.dataset.proView === viewId));
  document.querySelectorAll(".view").forEach(v => v.classList.toggle("active", v.id === "view-" + viewId));
  applyLayoutPrefs();
  updateContextBar();
  applyTimelineFocusChrome();
  if (viewId === "admin") loadAndRenderAdmin();
  if (viewId === "params") { renderParams(); $("#appMainScroll")?.scrollTo?.(0, 0); }
  if ($("#personalMapNavFilterHost")) $("#personalMapNavFilterHost").hidden = (viewId === "admin" || viewId === "params");
  if (viewId === "personal-map") renderPersonalMap();
  if (viewId === "personal-board") renderPersonalBoard();
  if (viewId === "agenda") openAgendaView("agenda");
  window.MyPlanPersonalFilters?.close?.(false);
  window.MyPlanPersonalFilters?.adaptForView?.(viewId);
  closeAllGanttPopovers();
  closeAllUnifiedCalMenus();
}

function switchProView(viewId) {
  if (viewId === "pro-qt-f39" && !isSuperAdminProMode()) {
    viewId = "pro-board";
  }
  const prevView = currentActiveViewId;
  currentActiveViewId = viewId;
  sidebarManualExpandOnHeavy = false;
  boardCondensedSidebarExpanded = false;
  if (viewId !== "admin") lastProView = viewId;
  if (prevView && prevView !== viewId && prevView.startsWith("pro-") && window.MyPlanPro?.onViewSwitch) {
    window.MyPlanPro.onViewSwitch(prevView, viewId);
  }
  let activeProTab = null;
  $("#tabsPro")?.querySelectorAll(".tab").forEach(x => {
    const isAct = x.dataset.proView === viewId;
    x.classList.toggle("active", isAct);
    if (isAct) activeProTab = x;
  });
  activeProTab?.scrollIntoView?.({ behavior: "smooth", block: "nearest", inline: "center" });
  $("#tabs")?.querySelectorAll(".tab").forEach(x => x.classList.toggle("active", x.dataset.view === viewId));
  document.querySelectorAll(".view").forEach(v => v.classList.toggle("active", v.id === "view-" + viewId));
  applyLayoutPrefs();
  updateContextBar();
  applyTimelineFocusChrome();
  const renderedDirty = Boolean(window.MyPlanPro?.renderProViewIfDirty?.(viewId));
  if (viewId === "admin") loadAndRenderAdmin();
  else if (viewId === "pro-params") {
    renderRegionSettingsPanel($("#proRegionHost"), "professional");
    renderAppearancePanel($("#proAppearanceHost"), "professional");
    renderStartupSettingsPanel($("#proStartupHost"), "professional");
    window.MyPlanUserAssociationsUI?.renderSettingsCard($("#proUserAssocHost"), activeTrip);
  }
  else if (viewId === "pro-map" && !renderedDirty && window.MyPlanPro?.renderProMap && !window.MyPlanPro.isViewFresh?.("pro-map")) {
    window.MyPlanPro.markViewRendered?.("pro-map");
    window.MyPlanPro.renderProMap();
  }
  else if (viewId === "pro-qt-f39" && isSuperAdminProMode()) ensureQtModules().then(ok => { if (ok) window.MyPlanQtF39?.mountAndRender?.(); });
  else if (viewId === "pro-agenda") openAgendaView("pro-agenda");
  else if (viewId === "pro-reports") {
    // v220 (A-25): cenários QT do Estúdio de Relatórios só existem para o Super Admin (módulo sob demanda)
    const mountReports = () => window.MyPlanReportStudio?.mountAndRender?.({ host: "view-pro-reports" });
    if (isSuperAdminProMode() && !window.MyPlanQtF39) ensureQtModules().finally(mountReports);
    else mountReports();
  }
  closeAllGanttPopovers();
  closeAllUnifiedCalMenus();
  $("#appMainScroll")?.scrollTo?.(0, 0);
  window.scrollTo(0, 0);
}

async function setAppMode(nextMode, opts = {}) {
  const mode = nextMode === "professional" ? "professional" : "personal";
  appMode = mode;
  try { localStorage.setItem(APP_MODE_KEY, mode); } catch {}
  document.documentElement.setAttribute("data-mode", mode);
  applyTheme(isDarkTheme() ? "dark" : "light");
  exitAnyGanttFullscreen();
  closeAllGanttPopovers();
  closeAllUnifiedCalMenus();

  const isPro = mode === "professional";
  const _i18n = window.MyPlanI18n;
  if ($("#brandModeTag")) $("#brandModeTag").textContent = isPro ? (_i18n?.t("nav.proShort", null, "PRO") || "PRO") : (_i18n?.t("nav.modePersonal", null, "Pessoal") || "Pessoal");
  const swBtn = $("#btnModeSwitch");
  if (swBtn) {
    const full = swBtn.querySelector(".mode-switch-full");
    const short = swBtn.querySelector(".mode-switch-short");
    if (full) full.textContent = isPro
      ? (_i18n?.t("nav.switchToPersonal", null, "Mudar para Pessoal") || "Mudar para Pessoal")
      : (_i18n?.t("nav.switchToPro", null, "Mudar para Profissional") || "Mudar para Profissional");
    if (short) short.textContent = isPro
      ? (_i18n?.t("nav.personalShort", null, "Pessoal") || "Pessoal")
      : (_i18n?.t("nav.proShort", null, "Pro") || "Pro");
    swBtn.title = isPro
      ? (_i18n?.t("nav.switchToPersonal", null, "Mudar para o Modo Pessoal") || "Mudar para o Modo Pessoal")
      : (_i18n?.t("nav.switchToPro", null, "Mudar para o Modo Profissional") || "Mudar para o Modo Profissional");
  }

  if ($("#tabs")) $("#tabs").hidden = isPro;
  if ($("#tabsPro")) $("#tabsPro").hidden = !isPro;

  if ($("#btnAddLabel")) $("#btnAddLabel").textContent = isPro ? "Cartão" : "Evento";
  if ($("#btnAdd")) $("#btnAdd").title = isPro ? "Adicionar cartão profissional" : "Adicionar evento ou viagem";
  if ($("#btnAddMinuteTop")) {
    $("#btnAddMinuteTop").hidden = !isPro;
    const minTxt = $("#btnAddMinuteTop .btn-text");
    if (minTxt) minTxt.textContent = "Ata";
    $("#btnAddMinuteTop").title = window.MyPlanI18n?.t("nav.newMinuteTitle", null, "Criar nova Ata de Reunião") || "Criar nova Ata de Reunião";
  }
  if ($("#btnNewTrip")) $("#btnNewTrip").title = isPro ? "Criar novo projeto profissional" : "Criar nova viagem";
  if ($("#btnPrintReport")) $("#btnPrintReport").textContent = isPro ? "Imprimir relatório executivo" : "Imprimir relatório da viagem";
  if ($("#btnShareTripLabel")) $("#btnShareTripLabel").textContent = isPro ? "Compartilhar projeto" : "Compartilhar viagem";
  if ($("#btnMenuCalendarAll")) $("#btnMenuCalendarAll").textContent = isPro ? "Enviar agenda p/ Google Agenda" : "Enviar férias p/ Google Agenda";
  if ($("#btnImportXlsx")) $("#btnImportXlsx").hidden = isPro;
  if ($("#btnRenameTrip")) $("#btnRenameTrip").textContent = isPro ? "Renomear projeto atual" : "Renomear viagem atual";
  if ($("#btnDeleteTrip")) $("#btnDeleteTrip").textContent = isPro ? "Excluir projeto atual" : "Excluir viagem atual";

  document.body.classList.remove("is-personal-mode");
  if ($("#personalMapNavFilterHost") && isPro) $("#personalMapNavFilterHost").hidden = true;
  updateCrossingsMenuVisibility();
  updateAdminMenuVisibility();
  if (isPro) switchProView(lastProView || "pro-board");
  else switchAppView(lastPersonalView || "gantt");

  if (!opts.skipLoad) {
    selectedTripIds = [];
    await refreshTripsAndLoad();
  }
}

$("#tabs")?.querySelectorAll(".tab").forEach(b => {
  b.onclick = () => switchAppView(b.dataset.view);
});
$("#tabsPro")?.querySelectorAll(".tab").forEach(b => {
  b.onclick = () => switchProView(b.dataset.proView);
});
if ($("#btnModeSwitch")) {
  $("#btnModeSwitch").onclick = () => setAppMode(appMode === "professional" ? "personal" : "professional");
}

/* ---------- PAINEL SUPER ADMIN & ADMIN DELEGADO ---------- */
let adminCache = null;
let adminSubTab = "users";

const fmtDateTimeBR = ms => {
  if (!ms) return "—";
  try {
    return new Date(ms).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  } catch { return "—"; }
};

const fmtBytes = b => {
  const n = Number(b) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
};

async function loadAndRenderAdmin() {
  if (!window.FeriasApi?.isServer() || !window.FeriasApi.getUser()?.isAdmin) return;
  const usersBox = $("#adminTab-users");
  if (usersBox && !adminCache) {
    usersBox.innerHTML = `<p class="muted"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='12' r='10'/><polyline points='12 6 12 12 16 14'/></svg> Carregando dados globais de administração...</p>`;
  }
  try {
    adminCache = await window.FeriasApi.adminOverview();
    renderAdminDashboard();
  } catch (err) {
    if (usersBox) usersBox.innerHTML = `<div class="auth-error">${esc(err.message || err)}</div>`;
  }
}

function getAdminGlobalOverlaps() {
  if (!adminCache?.trips?.length) return { crossings: [], analyzed: [], allDates: [] };
  const allTrips = adminCache.trips
    .filter(tr => getTripMode(tr) === "personal")
    .map(tr => ({
      ...tr,
      role: "owner",
      isAdminGlobal: true,
      data: migrateState(tr.data)
    }));
  return analyzeTripsCrossings(allTrips, { requireDifferentOwners: true });
}

function renderAdminDashboard() {
  if (!adminCache) return;
  const { stats, admins, users, trips, shares, isSuperAdmin } = adminCache;

  const badge = $("#adminRoleBadge");
  if (badge) {
    badge.textContent = isSuperAdmin ? "Super Admin Principal" : "Admin Delegado";
    badge.className = `pill ${isSuperAdmin ? "ok" : ""}`;
  }

  const delForm = $("#adminDelegateForm");
  const delHint = $("#adminDelegateHint");
  if (delForm) delForm.hidden = !isSuperAdmin;
  if (delHint) {
    delHint.textContent = isSuperAdmin
      ? "Adicione outros e-mails para terem acesso ao Painel Admin global (somente você é Super Admin permanente)."
      : "Lista de administradores configurados pelo Super Admin (somente leitura).";
  }

  if ($("#adminKpis")) {
    const cards = [
      ["Usuários Cadastrados", `${stats.totalUsers}`, `${stats.googleUsers} Google · ${stats.passwordUsers} c/ senha${stats.demoUsers ? ` · ${stats.demoUsers} demo` : ""}`, "#6366f1"],
      ["Viagens & Atividades", `${stats.totalTrips} viagens`, `${stats.totalActivities} atividades lançadas`, "#06b6d4"],
      ["Compartilhamentos", `${stats.acceptedShares} aceitos`, `${stats.pendingShares} pendentes (${stats.totalShares} total)`, "#10b981"],
      ["Armazenamento & Admins", `${stats.totalAttachments} anexos`, `${fmtBytes(stats.totalAttachmentBytes)} · ${stats.delegatedAdminsCount + 1} admin(s)`, "#f59e0b"]
    ];
    $("#adminKpis").innerHTML = cards.map(([l, v, sub, c]) =>
      `<div class="kpi" style="--c:${c}"><div class="lbl">${l}</div><div class="val">${v}</div><div class="sub">${sub}</div></div>`
    ).join("");
  }

  if ($("#adminDelegatesList")) {
    $("#adminDelegatesList").innerHTML = admins.map(a => `
      <div class="admin-del-chip ${a.isSuperAdmin ? "super" : ""}">
        <span>${a.isSuperAdmin ? "" : ""} <b>${esc(a.email)}</b></span>
        <span class="muted small">${a.registered ? esc(a.name || "Cadastrado") : "Aguardando 1º login"}</span>
        ${a.isSuperAdmin
          ? `<span class="admin-badge super">Super Admin</span>`
          : (isSuperAdmin ? `<button type="button" class="icon-btn" data-adm-revoke="${esc(a.email)}" title="Remover privilégio Admin"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='3 6 5 6 21 6'/><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/><path d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/></svg></button>` : `<span class="admin-badge admin">Delegado</span>`)}
      </div>
    `).join("");

    $("#adminDelegatesList").querySelectorAll("[data-adm-revoke]").forEach(btn => {
      btn.onclick = async () => {
        const em = btn.dataset.admRevoke;
        if (!confirm(`Remover privilégio de administrador de "${em}"?`)) return;
        try {
          await window.FeriasApi.adminSetDelegate(em, "remove");
          toast(`Privilégio de ${em} removido.`);
          await loadAndRenderAdmin();
        } catch (err) { toast("" + (err.message || err)); }
      };
    });
  }

  const ovData = getAdminGlobalOverlaps();
  const globalCrossings = ovData.crossings || [];

  if ($("#admCountUsers")) $("#admCountUsers").textContent = String(users.length);
  if ($("#admCountTrips")) $("#admCountTrips").textContent = String(trips.length);
  if ($("#admCountOverlaps")) $("#admCountOverlaps").textContent = String(globalCrossings.length);
  if ($("#admCountShares")) $("#admCountShares").textContent = String(shares.length);
  if ($("#admTabBtnVault")) $("#admTabBtnVault").hidden = !isSuperAdmin;
  if ($("#admTabBtnBilling")) $("#admTabBtnBilling").hidden = !isSuperAdmin;
  if ($("#admTabBtnBrand")) $("#admTabBtnBrand").hidden = !isSuperAdmin;
  if (!isSuperAdmin && (adminSubTab === "vault" || adminSubTab === "billing" || adminSubTab === "brand")) {
    adminSubTab = "users";
    if ($("#adminSubTabs")) {
      $("#adminSubTabs").querySelectorAll("button").forEach(b => b.classList.toggle("active", b.dataset.admtab === "users"));
    }
  }

  renderAdminSubView(ovData);
}

function renderAdminSubView(precomputedOv) {
  if (!adminCache) return;
  const q = ($("#adminSearch")?.value || "").trim().toLowerCase();
  const uFilter = $("#adminUserTypeFilter")?.value || "";
  if ($("#adminUserTypeFilter")) $("#adminUserTypeFilter").hidden = adminSubTab !== "users";
  if ($("#adminFilterBar")) $("#adminFilterBar").hidden = adminSubTab === "vault" || adminSubTab === "billing" || adminSubTab === "brand";

  ["users", "trips", "overlaps", "shares", "audit", "vault", "billing", "brand"].forEach(k => {
    const el = $(`#adminTab-${k}`);
    if (el) el.hidden = adminSubTab !== k;
  });

  if (adminSubTab === "users") {
    const box = $("#adminTab-users");
    const filtered = adminCache.users.filter(u => {
      if (uFilter === "google" && !u.hasGoogle) return false;
      if (uFilter === "password" && !u.hasPassword) return false;
      if (uFilter === "admin" && !u.isAdmin) return false;
      if (uFilter === "demo" && !u.isDemo) return false;
      if (!q) return true;
      const hay = `${u.name} ${u.email} ${u.whatsappFull} ${u.city} ${u.state}`.toLowerCase();
      return hay.includes(q);
    });
    if (!filtered.length) {
      box.innerHTML = `<p class="muted">Nenhum usuário encontrado para este filtro.</p>`;
      return;
    }
    box.innerHTML = `<div class="admin-users-list">${filtered.map(u => {
      const initials = (u.name || u.email || "?").trim().slice(0, 2).toUpperCase();
      return `
      <div class="admin-user-row" data-adm-uid="${esc(u.id)}" tabindex="0" role="button">
        <div class="admin-user-main">
          <div class="admin-avatar">${u.avatar ? `<img src="${esc(u.avatar)}" alt="">` : esc(initials)}</div>
          <div class="admin-user-meta">
            <div class="admin-user-title">
              <span>${esc(u.name)}</span>
              ${u.isSuperAdmin ? `<span class="admin-badge super">Super Admin</span>` : (u.isAdmin ? `<span class="admin-badge admin"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'/></svg> Admin</span>` : "")}
              ${u.isDemo ? `<span class="admin-badge demo">Fictício Demo</span>` : ""}
              ${u.hasGoogle ? `<span class="admin-badge google">G Google</span>` : ""}
              ${u.hasPassword ? `<span class="admin-badge pw"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='7.5' cy='15.5' r='5.5'/><path d='m21 2-9.6 9.6'/><path d='m15.5 7.5 3 3L22 7l-3-3'/></svg> Senha</span>` : ""}
            </div>
            <div class="admin-user-sub">${esc(u.email)}${u.whatsappFull ? ` · ${esc(u.whatsappFull)}` : ""}${u.city ? ` · ${esc(u.city)}${u.state ? "/" + esc(u.state) : ""}` : ""}</div>
          </div>
        </div>
        <div class="admin-user-stats">
          <span class="pill">${u.ownTripsCount} própria(s)</span>
          ${u.sharedWithUserCount ? `<span class="pill">${u.sharedWithUserCount} compart.</span>` : ""}
          <span class="pill">${u.totalActivitiesCount} ativ.</span>
          <span class="muted small">Acesso: ${fmtDateTimeBR(u.lastLoginAt)}</span>
          ${adminCache?.isSuperAdmin && !u.isSuperAdmin ? `<button type="button" class="btn danger-ghost small" data-adm-del="${esc(u.id)}" title="Excluir usuário" aria-label="Excluir usuário"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='3 6 5 6 21 6'/><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/><path d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/></svg> Excluir</button>` : ""}
          ${adminCache?.isSuperAdmin ? `<button type="button" class="btn ghost small" data-adm-edit="${esc(u.id)}" title="${esc(window.MyPlanI18n?.t?.("ape.editProfile") || "")}" aria-label="${esc(window.MyPlanI18n?.t?.("ape.editProfile") || "")}">${window.MyPlanAdminProfile?.ICON?.edit || ""}</button>` : ""}
          ${adminCache?.isSuperAdmin && !u.isSuperAdmin ? `<button type="button" class="btn ghost small" data-adm-imp="${esc(u.id)}" title="${esc(window.MyPlanI18n?.t?.("ape.impersonate") || "")}" aria-label="${esc(window.MyPlanI18n?.t?.("ape.impersonate") || "")}">${window.MyPlanAdminProfile?.ICON?.login || ""}</button>` : ""}
          <span class="btn ghost small"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z'/><circle cx='12' cy='12' r='3'/></svg> Abrir</span>
        </div>
      </div>`;
    }).join("")}</div>`;

    box.querySelectorAll("[data-adm-edit]").forEach(b => {
      b.onclick = e => { e.stopPropagation(); window.MyPlanAdminProfile?.openEditor(b.dataset.admEdit, () => loadAndRenderAdmin()); };
    });
    box.querySelectorAll("[data-adm-imp]").forEach(b => {
      b.onclick = e => { e.stopPropagation(); const usr = adminCache.users.find(x => x.id === b.dataset.admImp); window.MyPlanAdminProfile?.impersonate(usr); };
    });
    box.querySelectorAll("[data-adm-del]").forEach(b => {
      b.onclick = async e => {
        e.stopPropagation();
        const usr = adminCache.users.find(x => x.id === b.dataset.admDel);
        if (!usr) return;
        if (!confirm(`Excluir permanentemente a conta de "${usr.name}" (${usr.email}) e todas as suas viagens/anexos? Não há como desfazer.`)) return;
        try {
          await window.FeriasApi.adminDeleteUser(usr.id);
          toast("Usuário excluído.");
          await loadAndRenderAdmin();
        } catch (err) { toast("" + (err.message || err)); }
      };
    });
    box.querySelectorAll("[data-adm-uid]").forEach(row => {
      row.onclick = () => openAdminUserModal(row.dataset.admUid);
      row.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openAdminUserModal(row.dataset.admUid); } };
    });
  } else if (adminSubTab === "trips") {
    const box = $("#adminTab-trips");
    const filtered = adminCache.trips.filter(t => {
      if (!q) return true;
      const hay = `${t.name} ${t.ownerName} ${t.ownerEmail}`.toLowerCase();
      return hay.includes(q);
    });
    if (!filtered.length) {
      box.innerHTML = `<p class="muted">Nenhuma viagem encontrada.</p>`;
      return;
    }
    box.innerHTML = `<div class="admin-mini-table-wrap"><table class="admin-mini-table">
      <thead><tr><th>Viagem</th><th>Proprietário</th><th>Período</th><th>Atividades</th><th>Km</th><th>Total Estimado</th><th>Compart.</th><th>Atualizado</th><th>Ações</th></tr></thead>
      <tbody>
        ${filtered.map(t => {
          const isProTrip = getTripMode(t) === "professional";
          const td = (isProTrip && window.MyPlanPro) ? window.MyPlanPro.migrateProState(t.data) : migrateState(t.data);
          const acts = [...(td.activities || [])].sort((a, b) => safeCmpIso(a?.start, b?.start));
          const spanTxt = acts.length ? `${fmtShortBR(acts[0].start)} – ${fmtShortBR(acts.reduce((m, a) => (a.end || a.start) > m ? (a.end || a.start) : m, acts[0].start))}` : "—";
          let kmTxt = "—", totTxt = "—";
          if (isProTrip && window.MyPlanPro) {
            const pt = window.MyPlanPro.computeProTotals(acts);
            totTxt = `+${money(pt.totalIncome)} / −${money(pt.totalExpense)}`;
          } else {
            const tot = computeSingleTripTotals(td);
            kmTxt = `${num(tot.km)} km`;
            totTxt = money(tot.grandTotal);
          }
          const mBadge = isProTrip ? `<span class="admin-badge admin"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='2' y='7' width='20' height='14' rx='2'/><path d='M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16'/></svg> Pro</span>` : `<span class="admin-badge">Pessoal</span>`;
          return `<tr>
            <td><b>${esc(t.name)}</b> ${mBadge} ${t.isDemoTrip ? `<span class="admin-badge demo">Demo</span>` : ""}</td>
            <td>${esc(t.ownerName)}<br><small class="muted">${esc(t.ownerEmail)}</small></td>
            <td>${spanTxt}</td>
            <td>${t.activitiesCount}</td>
            <td>${kmTxt}</td>
            <td><b>${totTxt}</b></td>
            <td>${t.sharesCount}</td>
            <td>${fmtDateTimeBR(t.updatedAt)}</td>
            <td>
              <div class="inline-actions">
                <button type="button" class="btn ghost small" data-adm-utrip="${esc(t.ownerId)}" data-adm-tid="${esc(t.id)}"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z'/><circle cx='12' cy='12' r='3'/></svg> Detalhes</button>
                <button type="button" class="btn ghost small" data-adm-ptrip="${esc(t.id)}"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='6 9 6 2 18 2 18 9'/><path d='M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2'/><rect x='6' y='14' width='12' height='8'/></svg> PDF</button>
              </div>
            </td>
          </tr>`;
        }).join("")}
      </tbody>
    </table></div>`;

    box.querySelectorAll("[data-adm-utrip]").forEach(b => {
      b.onclick = () => openAdminUserModal(b.dataset.admUtrip, b.dataset.admTid);
    });
    box.querySelectorAll("[data-adm-ptrip]").forEach(b => {
      b.onclick = () => printAdminTripReport(b.dataset.admPtrip);
    });
  } else if (adminSubTab === "overlaps") {
    const box = $("#adminTab-overlaps");
    const ov = precomputedOv || getAdminGlobalOverlaps();
    const crossings = (ov.crossings || []).filter(cr => {
      if (!q) return true;
      const hay = `${cr.city} ${cr.A.trip.name} ${cr.A.trip.ownerName} ${cr.A.trip.ownerEmail} ${cr.B.trip.name} ${cr.B.trip.ownerName} ${cr.B.trip.ownerEmail}`.toLowerCase();
      return hay.includes(q);
    });
    if (!crossings.length) {
      box.innerHTML = `<p class="muted">Nenhuma sobreposição de cidade e data entre usuários diferentes encontrada ainda.</p>`;
      return;
    }
    const dark = isDarkTheme();
    const pairs = new Map();
    crossings.forEach(cr => {
      const pk = `${cr.A.trip.id}::${cr.B.trip.id}`;
      if (!pairs.has(pk)) pairs.set(pk, { A: cr.A, B: cr.B, items: [] });
      pairs.get(pk).items.push(cr);
    });

    let html = "";
    pairs.forEach(p => {
      const hasShared = adminCache.shares.some(s =>
        s.status === "accepted" &&
        ((s.tripId === p.A.trip.id && s.targetEmail === p.B.trip.ownerEmail) ||
         (s.tripId === p.B.trip.id && s.targetEmail === p.A.trip.ownerEmail))
      );
      html += `<div class="crossing-summary-box" style="margin-bottom:12px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <strong>${esc(p.A.trip.ownerName)} (${esc(p.A.trip.name)}) × ${esc(p.B.trip.ownerName)} (${esc(p.B.trip.name)})</strong>
          <span class="pill ${hasShared ? "ok" : ""}">${hasShared ? "Viagem compartilhada entre eles" : "Usuários sem compartilhamento mútuo ainda"}</span>
        </div>
        ${buildOverlapVisualPairHTML(p.A, p.B, p.items, dark)}
        <div class="crossing-trip-chips">
          ${p.items.map(cr => {
            const col = colorForCityStable(cr.city);
            return `<span class="crossing-city-pill" style="background:${dark ? col.darkBg : col.lightBg};border-color:${dark ? col.darkBd : col.lightBd};color:${dark ? col.darkTxt : col.lightTxt}"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z'/><circle cx='12' cy='10' r='3'/></svg> ${esc(cr.city)} · ${fmtShortBR(cr.startIso)}${cr.endIso !== cr.startIso ? "–" + fmtShortBR(cr.endIso) : ""} (${cr.dates.length}d)</span>`;
          }).join("")}
        </div>
      </div>`;
    });
    box.innerHTML = html;
  } else if (adminSubTab === "shares") {
    const box = $("#adminTab-shares");
    const filtered = adminCache.shares.filter(s => {
      if (!q) return true;
      return `${s.tripName} ${s.ownerName} ${s.ownerEmail} ${s.targetEmail}`.toLowerCase().includes(q);
    });
    if (!filtered.length) {
      box.innerHTML = `<p class="muted">Nenhum compartilhamento registrado ainda.</p>`;
      return;
    }
    const stLbl = { accepted: "Aceito", pending: "Pendente", declined: "Recusado" };
    box.innerHTML = `<div class="admin-mini-table-wrap"><table class="admin-mini-table">
      <thead><tr><th>Viagem</th><th>Proprietário</th><th>Convidado</th><th>Permissão</th><th>Status</th><th>Data</th></tr></thead>
      <tbody>
        ${filtered.map(s => `<tr>
          <td><b>${esc(s.tripName)}</b></td>
          <td>${esc(s.ownerName)}<br><small class="muted">${esc(s.ownerEmail)}</small></td>
          <td>${esc(s.targetEmail)}</td>
          <td>${s.role === "viewer" ? "Só visualizar" : "Pode editar"}</td>
          <td>${stLbl[s.status] || esc(s.status)}</td>
          <td>${fmtDateTimeBR(s.createdAt)}</td>
        </tr>`).join("")}
      </tbody>
    </table></div>`;
  } else if (adminSubTab === "audit") {
    loadAndRenderAdminAudit(q);
  } else if (adminSubTab === "vault") {
    loadAndRenderAdminVault();
  } else if (adminSubTab === "billing") {
    // v220 (A-25): módulos do Super Admin carregam sob demanda
    lazyAdminModule("billingAdmin").then(m => { if (m && adminSubTab === "billing") m.load($("#adminTab-billing")); });
  } else if (adminSubTab === "brand") {
    lazyAdminModule("brandAdmin").then(m => { if (m && adminSubTab === "brand") m.load($("#adminBrandIconHost") || $("#adminTab-brand")); });
    // v202: aparência da Ziza (a IA do app)
    lazyAdminModule("zizaLookAdmin").then(m => { if (m && adminSubTab === "brand" && $("#adminZizaLookHost")) m.load($("#adminZizaLookHost")); });
  }
}

async function loadAndRenderAdminAudit(q = "") {
  const box = $("#adminTab-audit");
  if (!box) return;
  box.innerHTML = `<p class="muted"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='12' r='10'/><polyline points='12 6 12 12 16 14'/></svg> Carregando trilha de auditoria...</p>`;
  try {
    const res = await window.FeriasApi.adminAudit(150);
    const logs = (res.logs || []).filter(item => {
      if (!q) return true;
      return `${item.action} ${item.email} ${item.ip} ${item.detail}`.toLowerCase().includes(q);
    });
    if (!logs.length) {
      box.innerHTML = `<p class="muted">Nenhum evento de auditoria encontrado.</p>`;
      return;
    }
    box.innerHTML = `<div class="admin-mini-table-wrap"><table class="admin-mini-table">
      <thead><tr><th>Data / Hora</th><th>Ação</th><th>Usuário / E-mail</th><th>IP</th><th>Detalhes</th></tr></thead>
      <tbody>
        ${logs.map(l => `<tr>
          <td>${fmtDateTimeBR(l.ts)}</td>
          <td><span class="admin-badge">${esc(l.action)}</span></td>
          <td>${esc(l.email || l.userId || "—")}</td>
          <td><code class="small">${esc(l.ip || "—")}</code></td>
          <td>${esc(l.detail || "—")}</td>
        </tr>`).join("")}
      </tbody>
    </table></div>`;
  } catch (err) {
    box.innerHTML = `<div class="auth-error">${esc(err.message || err)}</div>`;
  }
}

function srcBadgeHtml(src) {
  const map = {
    env: ["Ativo no .env", "env"],
    vault: ["Cifrado AES-256-GCM", "vault"],
    default: ["ID Público Padrão", "default"],
    none: ["Não configurado", "none"]
  };
  const [lbl, cls] = map[src] || map.none;
  return `<span class="admin-src-badge ${cls}">${lbl}</span>`;
}

async function loadAndRenderAdminVault() {
  const box = $("#adminTab-vault");
  if (!box) return;
  if (!adminCache?.isSuperAdmin) {
    box.innerHTML = `<div class="auth-error">Acesso exclusivo ao Super Admin principal.</div>`;
    return;
  }
  box.innerHTML = `<p class="muted"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='12' r='10'/><polyline points='12 6 12 12 16 14'/></svg> Carregando cofre criptografado (AES-256-GCM) e backups...</p>`;
  try {
    const [cfg, bkp] = await Promise.all([
      window.FeriasApi.adminGetSystemSettings(),
      window.FeriasApi.adminListBackups()
    ]);
    const s = cfg.settings || {};
    const src = cfg.sources || {};
    const backups = bkp.backups || [];
    const aiU = cfg.aiUsage || {};
    const fmtInt = n => Number(n || 0).toLocaleString("pt-BR");
    const maskVal = (hasVal) => (hasVal ? "••••••••" : "");

    box.innerHTML = `
      <form id="adminVaultForm" style="display:grid;gap:14px">
        <div class="crossing-summary-box" style="padding:12px 14px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <strong>Cofre Global de Credenciais (Criptografia AES-256-GCM)</strong>
            <span class="pill ok">Chave externa: ${cfg.hasMasterKeyEnv ? "MASTER_KEY (.env)" : ".master.key (modo 0600)"}</span>
          </div>
          <p class="muted small" style="margin:0">As credenciais já definidas em <code>.env</code> permanecem preservadas com prioridade máxima. Campos secretos exibem <code>••••••••</code> para não expor nem sobrescrever chaves existentes.</p>
        </div>

        <div class="admin-vault-grid">
          <div class="admin-vault-card">
            <div class="admin-vault-head"><strong><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='7.5' cy='15.5' r='5.5'/><path d='m21 2-9.6 9.6'/><path d='m15.5 7.5 3 3L22 7l-3-3'/></svg> Google OAuth (Login)</strong>${srcBadgeHtml(src.googleClientId)}</div>
            <div class="admin-vault-fields">
              <label>GOOGLE_CLIENT_ID (Público)
                <input type="text" id="vlt-googleClientId" value="${esc(s.googleClientId || "")}" placeholder="107598...apps.googleusercontent.com">
              </label>
              <label>GOOGLE_LOGIN_CLIENT_ID (Opcional separado)
                <input type="text" id="vlt-googleLoginClientId" value="${esc(s.googleLoginClientId || "")}" placeholder="Opcional">
              </label>
              <label>GOOGLE_CLIENT_SECRET ${s.hasGoogleClientSecret ? `(${esc(s.googleClientSecretHint || "Ativo")})` : ""}
                <input type="password" id="vlt-googleClientSecret" value="${s.vaultHasGoogleClientSecret ? "••••••••" : ""}" placeholder="${s.hasGoogleClientSecret ? "Configurado via .env (preservado)" : "GOCSPX-..."}">
              </label>
            </div>
          </div>

          <div class="admin-vault-card">
            <div class="admin-vault-head"><strong><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z'/></svg> Gemini IA &amp; Google Maps</strong>${srcBadgeHtml(src.geminiKey === "env" || src.gmapsKey === "env" ? "env" : (src.geminiKey === "vault" || src.gmapsKey === "vault" ? "vault" : "none"))}</div>
            <div class="admin-vault-fields">
              <label>GEMINI_API_KEY ${s.hasGemini ? `(${esc(s.geminiHint || "Ativo")})` : ""}
                <input type="password" id="vlt-geminiKey" value="${s.vaultHasGemini ? "••••••••" : ""}" placeholder="${s.hasGemini ? "Ativo — digite apenas para trocar" : "AIza..."}">
              </label>
              <label>Chave Gemini reserva (outro projeto Google) ${s.hasGeminiBackup ? `(${esc(s.geminiBackupHint || "Ativa")})` : ""}
                <input type="password" id="vlt-geminiKeyBackup" value="${s.vaultHasGeminiBackup ? "••••••••" : ""}" placeholder="${s.hasGeminiBackup ? "Ativa — digite apenas para trocar" : "Opcional — usada se o Google recusar a principal"}">
              </label>
              <div class="admin-key-health">
                ${["primary", "backup"].map(w => {
                  const h = s.geminiHealth?.[w];
                  const has = w === "primary" ? s.hasGemini : s.hasGeminiBackup;
                  const lbl = w === "primary" ? "Principal" : "Reserva";
                  const st = !has ? `<span class="pill neutral">Não cadastrada</span>` : !h ? `<span class="pill neutral">Sem teste ainda</span>` : h.ok ? `<span class="pill ok">Respondendo</span>` : `<span class="pill warn" title="${esc(h.error || "")}">Recusada pelo Google</span>`;
                  return `<div class="admin-key-row"><b>${lbl}</b> ${st} ${h && !h.ok && h.error ? `<span class="muted small">${esc(String(h.error).slice(0, 140))}</span>` : ""}<button type="button" class="btn ghost small" data-test-gemini="${w}" ${has ? "" : "disabled"}>Testar chave</button></div>`;
                }).join("")}
              </div>
              <label>GOOGLE_MAPS_API_KEY ${s.hasMaps ? `(${esc(s.gmapsHint || "Ativo")})` : ""}
                <input type="password" id="vlt-gmapsKey" value="${s.vaultHasMaps ? "••••••••" : ""}" placeholder="${s.hasMaps ? "Ativo — digite apenas para trocar" : "AIza..."}">
              </label>
              <label>APP_BASE_URL (Links de reset de senha)
                <input type="url" id="vlt-appBaseUrl" value="${esc(s.appBaseUrl || "")}" placeholder="https://zizaplan.com">
              </label>
              <label>Teto de chamadas de IA por dia (0 = sem limite)
                <input type="number" min="0" step="1" id="vlt-aiDailyCallLimit" value="${esc(String(s.aiDailyCallLimit ?? ""))}" ${aiU.limits?.dailySource === "env" ? "disabled title=\"Definido no .env do servidor\"" : ""}>
              </label>
              <label>Teto de chamadas de IA por mês (0 = sem limite)
                <input type="number" min="0" step="1" id="vlt-aiMonthlyCallLimit" value="${esc(String(s.aiMonthlyCallLimit ?? ""))}" ${aiU.limits?.monthlySource === "env" ? "disabled title=\"Definido no .env do servidor\"" : ""}>
              </label>
              <label>Teto de gasto de IA por dia em US$ (0 = sem limite)
                <input type="number" min="0" step="0.01" id="vlt-aiDailyUsdLimit" value="${esc(String(s.aiDailyUsdLimit ?? ""))}" ${aiU.limits?.dailyUsdSource === "env" ? "disabled title=\"Definido no .env do servidor\"" : ""}>
              </label>
              <label>Teto de gasto de IA por mês em US$ (0 = sem limite)
                <input type="number" min="0" step="0.01" id="vlt-aiMonthlyUsdLimit" value="${esc(String(s.aiMonthlyUsdLimit ?? ""))}" ${aiU.limits?.monthlyUsdSource === "env" ? "disabled title=\"Definido no .env do servidor\"" : ""}>
              </label>
              <div class="muted small" id="vlt-aiUsage">
                Uso da chave do sistema — hoje: <b>${fmtInt(aiU.today?.calls)}</b>${aiU.limits?.daily ? ` de ${fmtInt(aiU.limits.daily)}` : ""} chamadas (${fmtInt(aiU.today?.tokens)} tokens) · mês: <b>${fmtInt(aiU.thisMonth?.calls)}</b>${aiU.limits?.monthly ? ` de ${fmtInt(aiU.limits.monthly)}` : ""} chamadas (${fmtInt(aiU.thisMonth?.tokens)} tokens)${aiU.limitReachedToday ? ` · <span class="pill warn">Limite atingido — ${fmtInt(aiU.today?.blocked)} pedidos bloqueados hoje</span>` : ""}
              </div>
            </div>
          </div>

          <div class="admin-vault-card">
            <div class="admin-vault-head"><strong>SMTP &amp; Resend (E-mail Automático)</strong>${srcBadgeHtml(src.smtp === "env" || src.resend === "env" ? "env" : (src.smtp === "vault" || src.resend === "vault" ? "vault" : "default"))}</div>
            <div class="muted small" style="margin-bottom:8px">Envio automático Direto MX + DKIM ativo por padrão. Opcionalmente, preencha com 1 clique caso a VPS bloqueie porta 25:</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">
              <button type="button" class="btn ghost small" id="btnVltPresetHostinger">Hostinger (@digitalinpulse)</button>
              <button type="button" class="btn ghost small" id="btnVltPresetGmail">Gmail (Senha de App)</button>
            </div>
            <div class="admin-vault-fields">
              <label>SMTP_HOST
                <input type="text" id="vlt-smtpHost" value="${esc(s.smtpHost || "")}" placeholder="smtp.gmail.com">
              </label>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
                <label>SMTP_PORT<input type="number" id="vlt-smtpPort" value="${esc(s.smtpPort || "587")}"></label>
                <label>SMTP_SECURE
                  <select id="vlt-smtpSecure">
                    <option value="" ${!s.smtpSecure ? "selected" : ""}>Auto (STARTTLS)</option>
                    <option value="1" ${s.smtpSecure === "1" || s.smtpSecure === "true" ? "selected" : ""}>TLS Direto (465)</option>
                    <option value="0" ${s.smtpSecure === "0" || s.smtpSecure === "false" ? "selected" : ""}>Sem TLS</option>
                  </select>
                </label>
              </div>
              <label>SMTP_USER
                <input type="text" id="vlt-smtpUser" value="${esc(s.smtpUser || "")}" placeholder="seu@email.com">
              </label>
              <label>SMTP_PASS ${s.hasSmtpPass ? `(${esc(s.smtpPassHint || "Ativo")})` : ""}
                <input type="password" id="vlt-smtpPass" value="${s.vaultHasSmtpPass ? "••••••••" : ""}" placeholder="${s.hasSmtpPass ? "Ativo — digite apenas para trocar" : "Senha/App Password SMTP"}">
              </label>
              <label>SMTP_FROM
                <input type="text" id="vlt-smtpFrom" value="${esc(s.smtpFrom || "")}" placeholder="Ziza &lt;no-reply@...&gt;">
              </label>
              <label>RESEND_API_KEY (alternativa ao SMTP)
                <input type="password" id="vlt-resendApiKey" value="${s.vaultHasResend ? "••••••••" : ""}" placeholder="${s.hasResendApiKey ? "Ativo" : "re_..."}">
              </label>
              <label style="display:flex;align-items:center;gap:8px;flex-direction:row">
                <input type="checkbox" id="vlt-welcomeEmailEnabled" ${s.welcomeEmailEnabled !== false ? "checked" : ""} style="width:auto">
                <span>Enviar e-mail de boas-vindas às contas novas (Google: ao criar; e-mail e senha: ao confirmar)</span>
              </label>
            </div>
          </div>

          <div class="admin-vault-card">
            <div class="admin-vault-head"><strong><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='2' y='5' width='20' height='14' rx='2'/><line x1='2' y1='10' x2='22' y2='10'/></svg> Carteira do Google (Emissor Oficial do Sistema)</strong>${srcBadgeHtml(src.wallet)}</div>
            <div class="admin-vault-fields">
              <label>GOOGLE_WALLET_ISSUER_ID
                <input type="text" id="vlt-walletIssuerId" value="${esc(s.walletIssuerId || "")}" placeholder="3388000000012345678">
              </label>
              <label>GOOGLE_WALLET_SA_JSON ${s.hasWalletSaJson ? "(Chave ativa)" : ""}
                <textarea id="vlt-walletSaJson" rows="3" placeholder="${s.hasWalletSaJson ? "Service Account já configurada (cole novo JSON apenas para substituir)" : "Cole o JSON completo da Service Account"}"></textarea>
              </label>
            </div>
          </div>

          <div class="admin-vault-card">
            <div class="admin-vault-head"><strong><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='2' y='5' width='20' height='14' rx='2'/><line x1='2' y1='10' x2='22' y2='10'/><line x1='6' y1='15' x2='10' y2='15'/></svg> Pagamentos (Stripe)${s.hasStripeSecretKey ? (s.stripeLive ? " · <b>PRODUÇÃO (cobrança real)</b>" : " · modo de teste") : ""}</strong>${srcBadgeHtml(src.stripe)}</div>
            <div class="admin-vault-fields">
              <label>STRIPE_SECRET_KEY ${s.hasStripeSecretKey ? `(${esc(s.stripeHint || "Ativa")})` : ""}
                <input type="password" id="vlt-stripeSecretKey" autocomplete="off" value="${s.vaultHasStripeSecretKey ? "••••••••" : ""}" placeholder="${s.hasStripeSecretKey ? "Ativa — digite apenas para trocar" : "sk_test_... ou rk_test_..."}">
              </label>
              <label>STRIPE_WEBHOOK_SECRET ${s.hasStripeWebhookSecret ? "(Ativo)" : ""}
                <input type="password" id="vlt-stripeWebhookSecret" autocomplete="off" value="${s.vaultHasStripeWebhookSecret ? "••••••••" : ""}" placeholder="whsec_...">
              </label>
              <label>URL do webhook (cole no Stripe)
                <input type="text" readonly value="${esc(s.stripeWebhookUrl || "")}" onclick="this.select()">
              </label>
              <p class="muted small" style="margin:0">Eventos: checkout.session.completed, invoice.paid, invoice.payment_failed, customer.subscription.updated, customer.subscription.deleted. Depois desligue o "Checkout simulado" em Planos e cobrança.</p>
            </div>
          </div>
        </div>

        <div class="inline-actions">
          <button type="submit" class="btn primary small"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z'/><polyline points='17 21 17 13 7 13 7 21'/><polyline points='7 3 7 8 15 8'/></svg> Salvar Credenciais Criptografadas</button>
          <button type="button" class="btn ghost small" id="btnAdminTestSmtp">Enviar e-mail de boas-vindas de teste</button>
        </div>
      </form>

      <div class="admin-vault-card" style="margin-top:16px">
        <div class="admin-vault-head">
          <div>
            <strong><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z'/><polyline points='17 21 17 13 7 13 7 21'/><polyline points='7 3 7 8 15 8'/></svg> Backups Compactados (.json.gz + SHA-256)</strong>
            <div class="muted small">Snapshots portáteis do banco inteiro, sem chave mestra (.master.key isolada em disco). Os anexos ficam protegidos no servidor enquanto algum backup os citar. Exclusivo Super Admin.</div>
          </div>
          <button type="button" class="btn primary small" id="btnAdminCreateBackup"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M12 5v14'/><path d='M5 12h14'/></svg> Gerar Backup Agora</button>
        </div>
        <div class="admin-backup-list">
          ${backups.length ? backups.map(b => `
            <div class="admin-backup-row">
              <div style="min-width:0">
                <b>${esc(b.filename)}</b>
                <div class="muted small">${fmtDateTimeBR(b.createdAt)} · ${fmtBytes(b.bytes)} · ${esc(b.reason)} · ${b.usersCount ?? "?"} usuários / ${b.tripsCount ?? "?"} viagens${b.filesCount != null ? ` · ${b.filesCount} anexos protegidos (${fmtBytes(b.filesBytes || 0)})` : ""}</div>
                ${b.sha256 ? `<div class="admin-backup-hash">SHA-256: ${esc(b.sha256)}</div>` : ""}
              </div>
              <a class="btn ghost small" href="${esc(window.FeriasApi.adminBackupDownloadHref(b.filename))}" download><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4'/><polyline points='7 10 12 15 17 10'/><line x1='12' y1='15' x2='12' y2='3'/></svg> Baixar .gz</a>
            </div>
          `).join("") : `<p class="muted small">Nenhum backup gerado ainda.</p>`}
        </div>
      </div>
    `;

    $("#adminVaultForm").onsubmit = async e => {
      e.preventDefault();
      try {
        await window.FeriasApi.adminSaveSystemSettings({
          googleClientId: $("#vlt-googleClientId").value.trim(),
          googleLoginClientId: $("#vlt-googleLoginClientId").value.trim(),
          googleClientSecret: $("#vlt-googleClientSecret").value.trim(),
          geminiKey: $("#vlt-geminiKey").value.trim(),
          geminiKeyBackup: $("#vlt-geminiKeyBackup")?.value.trim() ?? undefined,
          gmapsKey: $("#vlt-gmapsKey").value.trim(),
          appBaseUrl: $("#vlt-appBaseUrl").value.trim(),
          ...($("#vlt-aiDailyCallLimit")?.disabled ? {} : { aiDailyCallLimit: $("#vlt-aiDailyCallLimit")?.value.trim() ?? undefined }),
          ...($("#vlt-aiMonthlyCallLimit")?.disabled ? {} : { aiMonthlyCallLimit: $("#vlt-aiMonthlyCallLimit")?.value.trim() ?? undefined }),
          ...($("#vlt-aiDailyUsdLimit")?.disabled ? {} : { aiDailyUsdLimit: $("#vlt-aiDailyUsdLimit")?.value.trim() ?? undefined }),
          ...($("#vlt-aiMonthlyUsdLimit")?.disabled ? {} : { aiMonthlyUsdLimit: $("#vlt-aiMonthlyUsdLimit")?.value.trim() ?? undefined }),
          smtpHost: $("#vlt-smtpHost").value.trim(),
          smtpPort: $("#vlt-smtpPort").value.trim(),
          smtpSecure: $("#vlt-smtpSecure").value,
          smtpUser: $("#vlt-smtpUser").value.trim(),
          smtpPass: $("#vlt-smtpPass").value.trim(),
          smtpFrom: $("#vlt-smtpFrom").value.trim(),
          resendApiKey: $("#vlt-resendApiKey").value.trim(),
          ...($("#vlt-welcomeEmailEnabled") ? { welcomeEmailEnabled: $("#vlt-welcomeEmailEnabled").checked } : {}),
          walletIssuerId: $("#vlt-walletIssuerId").value.trim(),
          walletSaJson: $("#vlt-walletSaJson").value.trim(),
          stripeSecretKey: $("#vlt-stripeSecretKey").value.trim(),
          stripeWebhookSecret: $("#vlt-stripeWebhookSecret").value.trim()
        });
        toast("Credenciais salvas com criptografia AES-256-GCM!");
        await loadAndRenderAdminVault();
      } catch (err) { toast("" + (err.message || err)); }
    };

    if ($("#btnVltPresetHostinger")) {
      $("#btnVltPresetHostinger").onclick = () => {
        $("#vlt-smtpHost").value = "smtp.hostinger.com";
        $("#vlt-smtpPort").value = "465";
        $("#vlt-smtpSecure").value = "1";
        if (!$("#vlt-smtpUser").value) $("#vlt-smtpUser").placeholder = "contato@digitalinpulse.com.br";
        $("#vlt-smtpUser").focus();
      };
    }
    if ($("#btnVltPresetGmail")) {
      $("#btnVltPresetGmail").onclick = () => {
        $("#vlt-smtpHost").value = "smtp.gmail.com";
        $("#vlt-smtpPort").value = "465";
        $("#vlt-smtpSecure").value = "1";
        if (!$("#vlt-smtpUser").value) $("#vlt-smtpUser").value = window.FeriasApi.getUser()?.email || "";
        $("#vlt-smtpPass").focus();
      };
    }

    document.querySelectorAll("[data-test-gemini]").forEach(btn => {
      btn.onclick = async () => {
        const which = btn.dataset.testGemini;
        btn.disabled = true;
        const old = btn.textContent;
        btn.textContent = "Testando…";
        try {
          const r = await window.FeriasApi.adminTestGemini(which);
          const lbl = which === "backup" ? "reserva" : "principal";
          toast(r.ok ? `Chave ${lbl} funcionando (${r.model || "Gemini"}, ${r.ms} ms).` : `Chave ${lbl} com problema: ${r.error}`);
        } catch (err) { toast("" + (err.message || err)); }
        btn.textContent = old;
        btn.disabled = false;
        await loadAndRenderAdminVault();
      };
    });

    if ($("#btnAdminTestSmtp")) {
      $("#btnAdminTestSmtp").onclick = async () => {
        const dest = await window.myplanPromptDialog?.({
          title: "Enviar e-mail de boas-vindas de teste",
          label: "E-mail de destino (chega igual ao de uma conta nova, marcado como teste)",
          value: window.FeriasApi.getUser()?.email || "",
          inputType: "email",
          submitLabel: "Enviar Teste"
        });
        if (!dest) return;
        try {
          const r = await window.FeriasApi.adminTestSmtp(dest.trim());
          const via = r.transport === "resend" ? "Resend" : r.transport === "direct-mx-fallback" ? "envio direto pela VPS (o Resend falhou)" : r.transport;
          toast(`Boas-vindas de teste enviadas via ${via} para ${r.to}.${r.primaryError ? ` Motivo: ${String(r.primaryError).slice(0, 160)}` : ""}`);
        } catch (err) { toast("" + (err.message || err)); }
      };
    }

    if ($("#btnAdminCreateBackup")) {
      $("#btnAdminCreateBackup").onclick = async () => {
        try {
          const r = await window.FeriasApi.adminCreateBackup();
          toast(`Backup ${r.backup.filename} gerado (${fmtBytes(r.backup.bytes)})!`);
          await loadAndRenderAdminVault();
        } catch (err) { toast("" + (err.message || err)); }
      };
    }
  } catch (err) {
    box.innerHTML = `<div class="auth-error">${esc(err.message || err)}</div>`;
  }
}

async function printAdminTripReport(tripId) {
  if (!adminCache) return;
  const tr = adminCache.trips.find(x => x.id === tripId);
  if (!tr) return toast("Planejamento não encontrado.");
  toast(`Gerando relatório de "${tr.name}"...`);
  if (getTripMode(tr) === "professional" && window.MyPlanPro) {
    const td = window.MyPlanPro.migrateProState(tr.data);
    const acts = [...(td.activities || [])].sort((a, b) => safeCmpIso(a?.start, b?.start));
    const pt = window.MyPlanPro.computeProTotals(acts);
    const helpers = { ...reportHelpers(), getTypeInfo: t => window.MyPlanPro.getProTypeInfo(t) };
    await window.FeriasReport.printFullProReport(td, acts, pt, helpers);
    return;
  }
  const td = migrateState(tr.data);
  const acts = [...(td.activities || [])].sort((a, b) => safeCmpIso(a?.start, b?.start) || ((a?.type === "Viagem") - (b?.type === "Viagem")));
  const tot = computeSingleTripTotals(td);
  const helpers = {
    ...reportHelpers(),
    calc: (a, kmL) => calc(a, kmL, td)
  };
  await window.FeriasReport.printFullTripReport(td, acts, tot, helpers, window.FeriasMaps ? window.FeriasMaps.getKey() : "");
}

async function openAdminUserModal(userId, focusTripId = null) {
  const modal = $("#adminUserModal");
  const body = $("#adminUserDetailBody");
  const titleEl = $("#adminUserModalTitle");
  if (!modal || !body) return;
  titleEl.textContent = "Carregando dados do usuário...";
  body.innerHTML = `<p class="muted"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='12' r='10'/><polyline points='12 6 12 12 16 14'/></svg> Buscando perfil, viagens, finanças, checklist e anexos...</p>`;
  modal.showModal();

  try {
    const detail = await window.FeriasApi.adminGetUser(userId);
    const u = detail.user;
    const me = window.FeriasApi.getUser();
    const isSuper = Boolean(me?.isSuperAdmin);
    titleEl.textContent = `${u.name}`;

    // Sobreposições com as viagens do próprio admin logado
    let overlapHtml = "";
    const adminOwnTrips = (adminCache?.trips || []).filter(t => t.ownerId === me?.id).map(t => ({ ...t, role: "owner", isAdminGlobal: true, data: migrateState(t.data) }));
    const targetTrips = [...detail.ownTrips, ...detail.sharedTrips].map(t => ({
      ...t,
      ownerId: t.ownerId || u.id,
      ownerName: t.ownerName || u.name,
      ownerEmail: t.ownerEmail || u.email,
      isAdminGlobal: true,
      restrictedCount: t.contentRestricted ? Number(t.data?.activitiesCount || 0) : 0,
      data: migrateState(t.data)
    }));
    if (adminOwnTrips.length && targetTrips.length && u.id !== me?.id) {
      const allForCheck = [...adminOwnTrips, ...targetTrips.map(t => ({ ...t, ownerId: u.id, ownerEmail: u.email }))];
      const ov = analyzeTripsCrossings(allForCheck, { requireDifferentOwners: true });
      const dark = isDarkTheme();
      if (ov.crossings.length) {
        const pairs = new Map();
        ov.crossings.forEach(cr => {
          const pk = `${cr.A.trip.id}::${cr.B.trip.id}`;
          if (!pairs.has(pk)) pairs.set(pk, { A: cr.A, B: cr.B, items: [] });
          pairs.get(pk).items.push(cr);
        });
        pairs.forEach(p => { overlapHtml += buildOverlapVisualPairHTML(p.A, p.B, p.items, dark); });
        overlapHtml += `<div class="crossing-trip-chips">${ov.crossings.map(cr => {
          const col = colorForCityStable(cr.city);
          return `<span class="crossing-city-pill" style="background:${dark ? col.darkBg : col.lightBg};border-color:${dark ? col.darkBd : col.lightBd};color:${dark ? col.darkTxt : col.lightTxt}"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z'/><circle cx='12' cy='10' r='3'/></svg> ${esc(cr.city)}: ${fmtBR(cr.startIso)}${cr.endIso !== cr.startIso ? " até " + fmtBR(cr.endIso) : ""} (${cr.dates.length}d juntos)</span>`;
        }).join("")}</div>`;
      } else {
        overlapHtml = `<p class="muted small">Nenhuma data e cidade coincidente com as suas viagens no momento.</p>`;
      }
    }

    const renderTripCard = (tr, idx) => {
      const td = migrateState(tr.data);
      const acts = [...(td.activities || [])].sort((a, b) => safeCmpIso(a?.start, b?.start) || ((a?.type === "Viagem") - (b?.type === "Viagem")));
      const tot = computeSingleTripTotals(td);
      const fin = computeSingleTripFinancialTimeline(td, acts, tot);
      const openAttr = (focusTripId ? tr.id === focusTripId : idx === 0) ? "open" : "";
      const roleLbl = tr.role === "owner" ? "Proprietário" : `Compartilhada (${tr.role === "viewer" ? "Só visualizar" : "Editor"} · ${tr.shareStatus || "accepted"})`;
      const recordsEntries = Object.entries(td.finance?.dailyRecords || {}).sort((a, b) => a[0].localeCompare(b[0]));

      return `
      <details class="admin-trip-card" ${openAttr}>
        <summary style="cursor:pointer;list-style:none">
          <div class="admin-trip-head">
            <div>
              <strong style="font-size:1rem;color:var(--text-strong)"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z'/></svg> ${esc(tr.name)}</strong>
              <div class="muted small">${roleLbl} · ${tr.contentRestricted ? tr.restrictedCount : acts.length} atividade(s)${tr.contentRestricted ? ` · <b>${esc(window.MyPlanI18n?.t?.("uadmin.contentRestricted", "Conteúdo restrito ao Super Admin") || "Conteúdo restrito ao Super Admin")}</b>` : ` · ${num(tot.km)} km · <b>Total ${money(tot.grandTotal)}</b>`}</div>
            </div>
            <div class="inline-actions">
              <span class="pill">${fmtDateTimeBR(tr.updatedAt)}</span>
              <button type="button" class="btn ghost small" data-admu-print="${esc(tr.id)}"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='6 9 6 2 18 2 18 9'/><path d='M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2'/><rect x='6' y='14' width='12' height='8'/></svg> Relatório A4</button>
            </div>
          </div>
        </summary>

        <div class="admin-kv-grid" style="margin-top:8px">
          <div class="admin-kv-item"><span>Veículo</span><b>${esc(td.vehicle.name)} (${esc(td.vehicle.powertrain)})</b></div>
          <div class="admin-kv-item"><span>Consumo / Combustível</span><b>${td.vehicle.hevKmL} km/L · ${money(td.vehicle.fuelPrice)}/L</b></div>
          <div class="admin-kv-item"><span>Elétrico (EV)</span><b>${td.vehicle.evRange} km · ${td.vehicle.kwhPerCharge} kWh · ${money(td.vehicle.kwhPrice)}/kWh</b></div>
          <div class="admin-kv-item"><span>Viajantes &amp; Orçamento</span><b>${td.params.travelers} viaj. · Hosp. ${money(td.params.lodgingPerNight)}/noite · Alim. ${money(td.params.dailyFoodPerPerson)}/dia</b></div>
          <div class="admin-kv-item"><span>Fixos &amp; Reserva</span><b>Fixos ${money(td.params.otherFixedBudget)} · Reserva ${td.params.contingencyPct}%</b></div>
          <div class="admin-kv-item"><span>Financeiro Real</span><b>Alvo ${money(fin.effectiveCeiling)} (Eco. ${money(fin.savingsGoal)}) · Executado ${money(fin.sumActualLogged)} (${fin.loggedCount}d)</b></div>
        </div>

        <strong style="font-size:0.84rem"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='3' y='4' width='18' height='18' rx='2'/><path d='M16 2v4'/><path d='M8 2v4'/><path d='M3 10h18'/></svg> Atividades lançadas (${acts.length})</strong>
        ${acts.length ? `<div class="admin-mini-table-wrap"><table class="admin-mini-table">
          <thead><tr><th>Tipo</th><th>Datas</th><th>Atividade</th><th>Origem ➔ Destino</th><th>Km</th><th>Pedágio</th><th>Extras</th><th>Notas &amp; Anexos</th></tr></thead>
          <tbody>
            ${acts.map(a => {
              const atts = (tr.attachments || []).filter(at => at.activityId === a.id);
              return `<tr>
                <td>${esc(a.type)}</td>
                <td>${fmtShortBR(a.start)}${a.end && a.end !== a.start ? "–" + fmtShortBR(a.end) : ""}</td>
                <td><b>${esc(a.name)}</b></td>
                <td>${(a.from || a.to) ? esc(`${a.from || "?"} ➔ ${a.to || "?"}`) : "—"}</td>
                <td>${a.km ? num(a.km) + " km" : "—"}</td>
                <td>${a.toll ? money(a.toll) : "—"}</td>
                <td>${a.extraCost ? money(a.extraCost) : "—"}</td>
                <td>${esc(a.notes || "")}${atts.length ? `<br>${atts.map(at => `<a href="/api/attachments/${esc(at.id)}" target="_blank" rel="noopener" style="color:var(--accent2)"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48'/></svg> ${esc(at.fileName)}</a>`).join(" · ")}` : ""}</td>
              </tr>`;
            }).join("")}
          </tbody>
        </table></div>` : `<p class="muted small">Sem atividades.</p>`}

        ${recordsEntries.length ? `
          <strong style="font-size:0.84rem"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='2' y='5' width='20' height='14' rx='2'/><line x1='2' y1='10' x2='22' y2='10'/></svg> Lançamentos Reais Diários (${recordsEntries.length} dias)</strong>
          <div class="admin-mini-table-wrap"><table class="admin-mini-table">
            <thead><tr><th>Data</th><th>Gasto Real</th><th>Observação</th></tr></thead>
            <tbody>${recordsEntries.map(([iso, r]) => `<tr><td>${fmtBR(iso)}</td><td><b>${money(r.spent || 0)}</b></td><td>${esc(r.note || "—")}</td></tr>`).join("")}</tbody>
          </table></div>` : ""}

        ${(td.checklist || []).length ? `
          <strong style="font-size:0.84rem"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='20 6 9 17 4 12'/></svg> Checklist (${td.checklist.filter(c => c.status === "Concluído").length}/${td.checklist.length} concluídos)</strong>
          <div class="admin-mini-table-wrap"><table class="admin-mini-table">
            <thead><tr><th>Categoria</th><th>Item</th><th>Prioridade</th><th>Status</th><th>Notas</th></tr></thead>
            <tbody>${td.checklist.map(c => `<tr><td>${esc(c.cat)}</td><td>${esc(c.item)}</td><td>${esc(c.prio)}</td><td>${esc(c.status)}</td><td>${esc(c.notes || "")}</td></tr>`).join("")}</tbody>
          </table></div>` : ""}

        ${(tr.shares || []).length ? `
          <strong style="font-size:0.84rem"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71'/><path d='M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'/></svg> Compartilhamentos desta viagem (${tr.shares.length})</strong>
          <div class="crossing-trip-chips">${tr.shares.map(sh => `<span class="pill">${esc(sh.targetEmail)} · ${sh.role} · ${sh.status}</span>`).join("")}</div>` : ""}
      </details>`;
    };

    const allUserTrips = [...detail.ownTrips, ...detail.sharedTrips];
    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          ${u.isSuperAdmin ? `<span class="admin-badge super">Super Admin</span>` : (u.isAdmin ? `<span class="admin-badge admin"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'/></svg> Admin Delegado</span>` : `<span class="admin-badge">Viajante</span>`)}
          ${u.isDemo ? `<span class="admin-badge demo">Usuário Fictício Demo</span>` : ""}
          ${u.hasGoogle ? `<span class="admin-badge google">G Login Google</span>` : ""}
          ${u.hasPassword ? `<span class="admin-badge pw"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='7.5' cy='15.5' r='5.5'/><path d='m21 2-9.6 9.6'/><path d='m15.5 7.5 3 3L22 7l-3-3'/></svg> Com Senha</span>` : `<span class="admin-badge">Sem senha (só Google)</span>`}
        </div>
        <div class="inline-actions">
          ${isSuper ? `<button type="button" class="btn ghost small" id="btnAdmModalEditProfile">${window.MyPlanAdminProfile?.ICON?.edit || ""} ${esc(window.MyPlanI18n?.t?.("ape.editProfile") || "Editar perfil")}</button>` : ""}
          ${isSuper && !u.isSuperAdmin && u.id !== me?.id ? `<button type="button" class="btn ghost small" id="btnAdmModalImpersonate">${window.MyPlanAdminProfile?.ICON?.login || ""} ${esc(window.MyPlanI18n?.t?.("ape.impersonate") || "Entrar como usuário")}</button>` : ""}
          ${isSuper && !u.isSuperAdmin ? `
            <button type="button" class="btn ghost small" id="btnAdmModalDelegate">${u.isAdmin ? "Revogar Admin" : "Tornar Admin"}</button>
            ${u.id !== me?.id ? `<button type="button" class="btn danger-ghost small" id="btnAdmModalDeleteUser"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='3 6 5 6 21 6'/><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/><path d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/></svg> Excluir Usuário</button>` : ""}
          ` : ""}
        </div>
      </div>

      <div class="admin-kv-grid">
        <div class="admin-kv-item"><span>Nome completo</span><b>${esc(u.name)}</b></div>
        <div class="admin-kv-item"><span>E-mail</span><b>${esc(u.email)}</b></div>
        <div class="admin-kv-item"><span>ID da conta</span><b>${esc(u.id)}</b></div>
        <div class="admin-kv-item"><span>WhatsApp / Telefone</span><b>${esc(u.whatsappFull || "Não informado")}</b></div>
        <div class="admin-kv-item"><span>Idade / Documento</span><b>${esc(u.age || "—")} · ${esc(u.doc || "—")}</b></div>
        <div class="admin-kv-item"><span>Contato de emergência</span><b>${esc(u.emergencyContact || "—")}</b></div>
        <div class="admin-kv-item"><span>CEP / Cidade / UF</span><b>${esc(u.cep || "—")} · ${esc(u.city || "—")}${u.state ? "/" + esc(u.state) : ""}</b></div>
        <div class="admin-kv-item"><span>Endereço completo</span><b>${esc(u.address || "—")}</b></div>
        <div class="admin-kv-item"><span>Cadastro &amp; Último Acesso</span><b>${fmtDateTimeBR(u.createdAt)} · Último: ${fmtDateTimeBR(u.lastLoginAt)}</b></div>
        <div class="admin-kv-item"><span>Integrações</span><b>Gemini: ${u.integrations?.hasGemini ? esc(u.integrations.geminiHint || "Sim") : "Não"} · Maps: ${u.integrations?.hasMaps ? esc(u.integrations.gmapsHint || "Sim") : "Não"} · Wallet: ${u.integrations?.hasWallet ? "Sim" : "Não"}</b></div>
      </div>

      ${overlapHtml ? `<div class="crossing-summary-box"><strong>Coincidências / Overlap com as suas viagens</strong>${overlapHtml}</div>` : ""}

      <div class="admin-trips-wrap">
        <strong><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polygon points='3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21'/><line x1='9' y1='3' x2='9' y2='18'/><line x1='15' y1='6' x2='15' y2='21'/></svg> Todas as Viagens do Usuário (${allUserTrips.length})</strong>
        ${allUserTrips.length ? allUserTrips.map(renderTripCard).join("") : `<p class="muted small">Este usuário ainda não possui viagens cadastradas.</p>`}
      </div>
    `;

    body.querySelectorAll("[data-admu-print]").forEach(b => {
      b.onclick = () => printAdminTripReport(b.dataset.admuPrint);
    });
    if ($("#btnAdmModalEditProfile")) {
      $("#btnAdmModalEditProfile").onclick = () => window.MyPlanAdminProfile?.openEditor(u.id, async () => {
        await loadAndRenderAdmin();
        await openAdminUserModal(u.id, focusTripId);
      });
    }
    if ($("#btnAdmModalImpersonate")) {
      $("#btnAdmModalImpersonate").onclick = () => window.MyPlanAdminProfile?.impersonate(u);
    }
    if ($("#btnAdmModalDelegate")) {
      $("#btnAdmModalDelegate").onclick = async () => {
        try {
          await window.FeriasApi.adminSetDelegate(u.email, u.isAdmin ? "remove" : "add");
          toast(u.isAdmin ? `Admin removido de ${u.email}.` : `${u.email} agora é Admin!`);
          await loadAndRenderAdmin();
          await openAdminUserModal(u.id, focusTripId);
        } catch (err) { toast("" + (err.message || err)); }
      };
    }
    if ($("#btnAdmModalDeleteUser")) {
      $("#btnAdmModalDeleteUser").onclick = async () => {
        if (!confirm(`Excluir permanentemente a conta de "${u.name}" (${u.email}) e todas as suas viagens/anexos?`)) return;
        try {
          await window.FeriasApi.adminDeleteUser(u.id);
          modal.close();
          toast("Usuário excluído.");
          await refreshTripsAndLoad();
          await loadAndRenderAdmin();
        } catch (err) { toast("" + (err.message || err)); }
      };
    }
  } catch (err) {
    body.innerHTML = `<div class="auth-error">${esc(err.message || err)}</div>`;
  }
}

if ($("#btnMenuParams")) {
  $("#btnMenuParams").onclick = () => {
    $("#menu")?.classList.remove("open");
    if (appMode === "professional") switchProView("pro-params");
    else switchAppView("params");
  };
}
if ($("#btnMenuAdmin")) {
  $("#btnMenuAdmin").onclick = () => {
    $("#menu")?.classList.remove("open");
    switchAppView("admin");
  };
}
if ($("#btnMenuAllCards")) {
  $("#btnMenuAllCards").onclick = () => {
    $("#menu")?.classList.remove("open");
    if (window.MyPlanPro?.openAllCardsModal) window.MyPlanPro.openAllCardsModal();
  };
}
if ($("#btnMenuArchivedCards")) {
  $("#btnMenuArchivedCards").onclick = () => {
    $("#menu")?.classList.remove("open");
    if (window.MyPlanPro?.openArchivedCardsModal) window.MyPlanPro.openArchivedCardsModal();
  };
}
if ($("#btnMenuSyncDrive")) {
  $("#btnMenuSyncDrive").onclick = () => {
    $("#menu")?.classList.remove("open");
    if (window.MyPlanPro?.syncGoogleDrive) {
      window.MyPlanPro.syncGoogleDrive();
    } else {
      toast("Módulo de sincronização do Google Drive indisponível.");
    }
  };
}
if ($("#btnAdminRefresh")) {
  $("#btnAdminRefresh").onclick = () => loadAndRenderAdmin();
}
if ($("#btnAdminSeedDemo")) {
  $("#btnAdminSeedDemo").onclick = async () => {
    try {
      await window.FeriasApi.adminSeedDemo();
      await refreshTripsAndLoad(activeTrip?.id);
      await loadAndRenderAdmin();
      toast("Usuário fictício + viagem com datas coincidentes criado e compartilhado!");
    } catch (err) { toast("" + (err.message || err)); }
  };
}
if ($("#adminDelegateForm")) {
  $("#adminDelegateForm").onsubmit = async e => {
    e.preventDefault();
    const inp = $("#adminDelegateEmail");
    const email = inp.value.trim();
    if (!email) return;
    try {
      await window.FeriasApi.adminSetDelegate(email, "add");
      inp.value = "";
      toast(`${email} delegado(a) como Administrador!`);
      await loadAndRenderAdmin();
    } catch (err) { toast("" + (err.message || err)); }
  };
}
if ($("#adminSubTabs")) {
  $("#adminSubTabs").querySelectorAll("button").forEach(b => {
    b.onclick = () => {
      adminSubTab = b.dataset.admtab || "users";
      $("#adminSubTabs").querySelectorAll("button").forEach(x => x.classList.toggle("active", x === b));
      renderAdminSubView();
    };
  });
}
if ($("#adminSearch")) $("#adminSearch").oninput = () => renderAdminSubView();
if ($("#adminUserTypeFilter")) $("#adminUserTypeFilter").onchange = () => renderAdminSubView();
if ($("#btnCloseAdminUser")) $("#btnCloseAdminUser").onclick = () => $("#adminUserModal").close();
if ($("#btnAdminUserDone")) $("#btnAdminUserDone").onclick = () => $("#adminUserModal").close();

$("#btnAdd").onclick = () => {
  if (appMode === "professional" && window.MyPlanPro) window.MyPlanPro.openProCardModal();
  else openModal();
};
if ($("#btnAddEventGantt")) $("#btnAddEventGantt").onclick = () => openModal();
$("#btnCloseX").onclick = $("#btnCancel").onclick = () => requestClosePersonalModal();
{
  const pModalEl = $("#modal");
  if (pModalEl && !pModalEl.dataset.dropBound) {
    pModalEl.dataset.dropBound = "1";
    pModalEl.addEventListener("cancel", e => {
      if (isPersonalModalDirty()) {
        e.preventDefault();
        requestClosePersonalModal();
      }
    });
    pModalEl.addEventListener("dragover", e => {
      const types = e.dataTransfer?.types ? [...e.dataTransfer.types] : [];
      if (types.includes("Files")) {
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
      }
    });
    pModalEl.addEventListener("drop", async e => {
      const files = [...(e.dataTransfer?.files || [])];
      if (!files.length) return;
      e.preventDefault();
      e.stopPropagation();
      const tripId = activeTrip?.id || "local";
      const actId = modalDraftId || uid();
      for (const file of files) {
        try {
          const att = await window.FeriasApi.uploadAttachment(tripId, actId, file);
          if (att?.id) personalModalTempAttIds.push(att.id);
          modalAttachments.push(att);
        } catch (err) { toast("" + (err.message || err)); }
      }
      renderModalAttachments();
      updateModalPreview();
      toast(`${files.length} ${files.length === 1 ? "anexo adicionado" : "anexos adicionados"} ao cartão!`);
    });
  }
}
$("#f-type").onchange = toggleTrip;

const syncStartDateInput = () => {
  if (isTravelType($("#f-type").value) && !$("#f-diffArrival")?.checked) {
    $("#f-end").value = $("#f-start").value;
  } else if (isTravelType($("#f-type").value) && $("#f-diffArrival")?.checked && $("#f-start").value) {
    $("#f-end").min = $("#f-start").value;
    if (!$("#f-end").value || $("#f-end").value < $("#f-start").value) {
      $("#f-end").value = $("#f-start").value;
    }
  }
  updateModalPreview();
};
$("#f-start").addEventListener("input", syncStartDateInput);
$("#f-start").addEventListener("change", syncStartDateInput);
if ($("#f-diffArrival")) {
  $("#f-diffArrival").addEventListener("change", () => {
    syncTravelArrivalUI();
    if ($("#f-diffArrival").checked && $("#f-end")) $("#f-end").focus();
    updateModalPreview();
  });
}
if ($("#btnClearActQr")) {
  $("#btnClearActQr").onclick = () => {
    modalQrPayload = "";
    modalQrFormat = "";
    renderModalQrBadge();
    prefetchModalWalletPass();
  };
}

$("#btnSwapRoute").onclick = () => {
  const f = $("#f-from").value;
  $("#f-from").value = $("#f-to").value;
  $("#f-to").value = f;
  if (acFromCtrl) acFromCtrl.clearSelected();
  if (acToCtrl) acToCtrl.clearSelected();
  lastRouteKey = "";
  maybeAutoComputeRoute(true);
};

$("#btnCalcMaps").onclick = () => computeModalRoute(true);
$("#btnSwapTransit").onclick = () => {
  const f = $("#f-transitFrom").value;
  $("#f-transitFrom").value = $("#f-transitTo").value;
  $("#f-transitTo").value = f;
  if (acTFromCtrl) acTFromCtrl.clearSelected();
  if (acTToCtrl) acTToCtrl.clearSelected();
  computeModalTransitRoute(true);
};
$("#btnCalcTransit").onclick = () => computeModalTransitRoute(true);
$("#btnAddTicketRow").onclick = () => {
  modalTickets.push({ label: "", qty: 1, unitPrice: "" });
  renderTicketRows();
  const rows = $$("#ticketsRows .ticket-row");
  const last = rows[rows.length - 1];
  if (last) last.querySelector('[data-tk="label"]')?.focus();
};
$("#f-includeRouteCost").onchange = updateModalPreview;
$("#f-from").addEventListener("blur", () => setTimeout(() => maybeAutoComputeRoute(false), 220));
$("#f-to").addEventListener("blur", () => setTimeout(() => maybeAutoComputeRoute(false), 220));
$("#f-drive").addEventListener("input", () => { applyAutoStopsToForm(false); updateModalPreview(); });
$("#f-stops").addEventListener("input", () => { stopsManualOverride = true; updateModalPreview(); });
$("#f-stopTime").addEventListener("input", () => { stopsManualOverride = true; updateModalPreview(); });
["#f-km", "#f-toll", "#f-charges", "#f-name", "#f-start", "#f-end", "#f-flightFrom", "#f-flightTo", "#f-transitFrom", "#f-transitTo", "#f-transitKm", "#f-transitDrive"].forEach(sel => {
  const el = $(sel);
  if (el) el.addEventListener("input", updateModalPreview);
});

$("#btnAutoStops").onclick = () => { stopsManualOverride = false; applyAutoStopsToForm(true); toast("Paradas recalculadas!"); };

$("#btnAttachFile").onclick = () => $("#f-attachInput").click();
$("#f-attachInput").onchange = async e => {
  const files = [...e.target.files];
  if (!files.length) return;
  const loadEl = $("#f-attachLoading");
  const loadTxt = $("#f-attachLoadingText");
  const btn = $("#btnAttachFile");
  if (btn) btn.disabled = true;
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    try {
      if (loadEl) loadEl.hidden = false;
      if (loadTxt) loadTxt.textContent = `Carregando arquivo "${file.name}" (${i + 1}/${files.length})...`;
      const baseTxt = loadTxt ? loadTxt.textContent : "";
      const att = await window.FeriasApi.uploadAttachment(activeTrip.id, modalDraftId, file, { onProgress: f => { if (loadTxt) loadTxt.textContent = `${baseTxt} ${Math.floor(f * 100)}%`; } });
      if (att?.id) personalModalTempAttIds.push(att.id);
      modalAttachments.push(att);
      renderModalAttachments();
      toast(`"${file.name}" anexado!`);
    } catch (err) {
      toast("" + err.message);
    }
  }
  if (loadEl) loadEl.hidden = true;
  if (btn) btn.disabled = false;
  e.target.value = "";
};

$("#btnAttachLink").onclick = async () => {
  const res = await window.myplanPromptDialog?.({
    title: "Anexar Link ao Cartão",
    label: "URL do documento / comprovante / ingresso (https://...)",
    placeholder: "https://...",
    inputType: "url",
    secondLabel: "Nome do documento (opcional)",
    secondValue: "Comprovante / Link",
    submitLabel: "Anexar Link"
  });
  if (!res || !res.value) return;
  const cleanUrl = res.value.trim();
  if (!/^https?:\/\//i.test(cleanUrl)) return toast("Informe um link iniciando com http:// ou https://");
  const name = (res.secondValue || "").trim() || "Documento";
  modalAttachments.push({ id: uid(), fileName: name, url: cleanUrl, uploadedAt: new Date().toISOString() });
  renderModalAttachments();
};

const CALENDAR_CLIENT_ID_KEY = "ferias-pro-gcal-client-id";

function isLoginOnlyGoogleClientId(cid) {
  const clean = String(cid || "").trim();
  if (!clean) return false;
  const loginCid = String(window.FeriasApi?.getGoogleClientId?.() || "").trim();
  return clean === DEFAULT_GOOGLE_CLIENT_ID || (Boolean(loginCid) && clean === loginCid);
}

function getEffectiveCalendarClientId() {
  const explicit = String(
    (state.params && state.params.calendarGoogleClientId) ||
    localStorage.getItem(CALENDAR_CLIENT_ID_KEY) ||
    ""
  ).trim();
  if (explicit && !isLoginOnlyGoogleClientId(explicit)) return explicit;
  const legacy = String((state.params && state.params.googleClientId) || "").trim();
  return legacy && !isLoginOnlyGoogleClientId(legacy) ? legacy : "";
}

function setLocalCalendarClientId(cid) {
  const clean = String(cid || "").trim();
  if (clean && isLoginOnlyGoogleClientId(clean)) {
    toast("Esse Client ID é exclusivo do Login Google e é bloqueado na Agenda sem verificação.");
    return false;
  }
  state.params.calendarGoogleClientId = clean;
  delete state.params.googleClientId;
  if (clean) localStorage.setItem(CALENDAR_CLIENT_ID_KEY, clean);
  else localStorage.removeItem(CALENDAR_CLIENT_ID_KEY);
  return true;
}

async function executeSmartCalendarSync() {
  const cid = getEffectiveCalendarClientId();
  const body = $("#calSyncBody");
  const btnNow = $("#btnCalSyncNow");
  const acts = (appMode === "professional" && window.MyPlanPro) ? window.MyPlanPro.getProSortedActivities() : sorted();
  const rem = state.params?.calendarReminderTime || "09:00";
  const tid = activeTrip?.id || "default";
  const calMode = appMode === "professional" ? "professional" : "personal";
  const calTitle = state.title || activeTrip?.name || "Planejamento";
  const dedicatedCalName = window.FeriasCalendar.getCalendarSummaryName
    ? window.FeriasCalendar.getCalendarSummaryName(calTitle, calMode)
    : `Ziza — ${calTitle}`;

  if (!cid) {
    btnNow.hidden = true;
    if (activeTrip?.role === "owner" && !activeTrip.calToken && window.FeriasApi?.rotateCalToken) {
      try {
        activeTrip.calToken = await window.FeriasApi.rotateCalToken(activeTrip.id);
      } catch {}
    }
    const feedUrl = activeTrip?.calToken ? window.FeriasApi.getCalendarFeedUrl(activeTrip.calToken) : "";
    const webcalUrl = feedUrl ? feedUrl.replace(/^https?:\/\//i, "webcal://") : "";
    const gcalSubscribeUrl = webcalUrl ? `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcalUrl)}` : "";
    const isLocalHost = location.hostname === "127.0.0.1" || location.hostname === "localhost";

    body.innerHTML = `
      <div class="gmaps-key-panel" style="margin-top:0" id="gcalAutoHost"></div>
      ${feedUrl ? `
        <div class="gmaps-key-panel" style="margin-top:0">
          <strong>1⃣ Assinar Calendário Exclusivo (${esc(dedicatedCalName)})</strong>
          <p class="muted small">Cada evento/projeto gera seu próprio calendário separado no Google Agenda (Pessoal ou Pro, incluindo itens compartilhados). <b>${acts.length}</b> atividade(s) com lembrete às <b>${esc(rem)}</b> na véspera.</p>
          <div class="key-actions-row">
            <a class="btn primary small" href="${esc(gcalSubscribeUrl)}" target="_blank" rel="noopener"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='3' y='4' width='18' height='18' rx='2'/><path d='M16 2v4'/><path d='M8 2v4'/><path d='M3 10h18'/></svg> Assinar no Google Agenda</a>
            <a class="btn ghost small" href="${esc(webcalUrl)}">Assinar no iPhone / Mac</a>
            <button type="button" class="btn ghost small" id="btnCopyCalFeed"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='8' y='2' width='8' height='4' rx='1'/><path d='M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2'/><path d='M9 12h6'/><path d='M9 16h6'/></svg> Copiar link</button>
          </div>
          ${isLocalHost ? `<p class="muted small">A assinatura automática por link webcal funciona no domínio público (<code>https://zizaplan.com</code>). Localmente, use o botão <b>Baixar .ics agora</b> abaixo.</p>` : `<p class="muted small">Ao assinar, este evento aparece como um calendário separado no seu Google Agenda sem misturar com outros planejamentos.</p>`}
        </div>
      ` : ""}

      <div class="gmaps-key-panel" style="margin-top:0">
        <strong>2⃣ Importar / Atualizar em calendário separado (.ics inteligente)</strong>
        <p class="muted small">Baixe o arquivo <code>.ics</code> deste evento com todas as <b>${acts.length}</b> atividade(s). Dica: no Google Agenda, crie um calendário secundário para cada viagem/projeto caso prefira importar manualmente via arquivo.</p>
        <div class="key-actions-row">
          <a class="btn ghost small" href="https://calendar.google.com/calendar/u/0/r/settings/export" target="_blank" rel="noopener">Abrir Importador do Google Agenda </a>
        </div>
      </div>

      <details class="help-details">
        <summary>Modo automático OAuth (cria calendário dedicado direto na conta)</summary>
        <div style="display:grid;gap:8px;margin-top:8px">
          <p class="muted small">Informe um <b>OAuth Client ID</b> com escopo <code>calendar</code> para criar/atualizar automaticamente o calendário exclusivo <b>${esc(dedicatedCalName)}</b> na sua conta Google e na de colaboradores:</p>
          <div class="key-input-row">
            <input type="text" id="calModalClientId" placeholder="Client ID verificado para Agenda..." style="background:var(--bg);border:1px solid var(--border);border-radius:10px;padding:9px 11px;color:var(--text-strong);width:100%">
            <button type="button" class="btn primary small" id="btnModalConnectGcal">Ativar e Sincronizar</button>
          </div>
        </div>
      </details>`;

    window.MyPlanGcalAuto?.render($("#gcalAutoHost"), activeTrip?.id || "");
    const copyBtn = $("#btnCopyCalFeed");
    if (copyBtn && feedUrl) {
      copyBtn.onclick = async () => {
        try { await navigator.clipboard.writeText(feedUrl); toast("Link do calendário copiado!"); }
        catch {
          await window.myplanPromptDialog?.({
            title: "Copiar Link do Calendário",
            label: "Selecione e copie o endereço abaixo",
            value: feedUrl,
            readOnly: true,
            submitLabel: "Fechar"
          });
        }
      };
    }
    const modalBtn = $("#btnModalConnectGcal");
    if (modalBtn) {
      modalBtn.onclick = () => {
        const val = ($("#calModalClientId")?.value || "").trim();
        if (!val) return toast("Cole um OAuth Client ID verificado do Google Agenda.");
        if (!setLocalCalendarClientId(val)) return;
        save();
        renderParams();
        executeSmartCalendarSync();
      };
    }
    return;
  }

  btnNow.hidden = false;
  btnNow.disabled = true;
  btnNow.textContent = "Sincronizando...";
  body.innerHTML = `<p><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='12' r='10'/><polyline points='12 6 12 12 16 14'/></svg> Abrindo autorização da sua conta Google e sincronizando <b>${acts.length}</b> item(ns) no calendário <b>${esc(dedicatedCalName)}</b>...</p>`;
  try {
    const res = await window.FeriasCalendar.smartSyncTrip(acts, calTitle, cid, rem, tid, true, calMode);
    body.innerHTML = `
      <p><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='20 6 9 17 4 12'/></svg> <b>Sincronização concluída</b> no calendário <b>${esc(res.calendarName || dedicatedCalName)}</b> (lembrete às <b>${esc(rem)}</b>):</p>
      <div class="cal-sync-stats">
        <div class="cal-stat"><b>${res.created}</b><span class="muted small">Criados</span></div>
        <div class="cal-stat"><b>${res.updated}</b><span class="muted small">Atualizados</span></div>
        <div class="cal-stat"><b>${res.deleted}</b><span class="muted small">Removidos</span></div>
        <div class="cal-stat"><b>${res.unchanged}</b><span class="muted small">Sem alteração</span></div>
      </div>
      <p class="muted small">Este evento possui calendário próprio separado no Google Agenda (Pessoal/Pro e compartilhamentos permanecem organizados).</p>`;
    btnNow.textContent = "Sincronizar Novamente";
    toast(`${res.calendarName || dedicatedCalName}: ${res.created} criados · ${res.updated} atualizados`);
  } catch (err) {
    body.innerHTML = `<div class="auth-error">${esc(err.message || err)}</div>
      <p class="muted small">Se o Google exibiu <b>Acesso bloqueado</b>, volte para o modo direto sem OAuth ou baixe o arquivo <code>.ics</code> abaixo.</p>
      <div class="key-actions-row" style="margin-top:8px">
        <button type="button" class="btn primary small" id="btnCalFallbackDirect">Voltar ao modo direto (sem bloqueio OAuth)</button>
      </div>`;
    const fb = $("#btnCalFallbackDirect");
    if (fb) {
      fb.onclick = () => {
        setLocalCalendarClientId("");
        save();
        renderParams();
        executeSmartCalendarSync();
      };
    }
    btnNow.textContent = "Tentar Novamente";
  } finally {
    btnNow.disabled = false;
  }
}

async function syncSingleActivityToCalendar(a, tripRefOpt = null) {
  const tr = tripRefOpt || editingTripRef || activeTrip;
  const tripMode = getTripMode(tr) === "professional" || appMode === "professional" ? "professional" : "personal";
  const tripName = tr?.data?.title || tr?.name || state.title || "Ziza";
  const tripId = tr?.id || activeTrip?.id || "default";
  const cid = getEffectiveCalendarClientId();
  const rem = tr?.data?.params?.calendarReminderTime || state.params?.calendarReminderTime || "09:00";
  if (!cid) {
    window.open(window.FeriasCalendar.buildGoogleCalendarTemplateUrl(a, tripName, tripMode), "_blank", "noopener");
    return toast(`Abrindo no Google Agenda (${tripName})!`);
  }
  try {
    const res = await window.FeriasCalendar.syncSingleActivity(a, tripName, cid, rem, tripId, tripMode);
    toast(`${res.calendarName || tripName}: ${res.created ? "evento criado" : res.updated ? "evento atualizado" : "já sincronizado"}!`);
  } catch {
    window.open(window.FeriasCalendar.buildGoogleCalendarTemplateUrl(a, tripName, tripMode), "_blank", "noopener");
    toast("Abrindo formulário direto no Google Agenda.");
  }
}

function openSmartCalendarModal() {
  const modal = $("#calSyncModal");
  modal.showModal();
  executeSmartCalendarSync();
}

if ($("#btnCalDirect")) {
  $("#btnCalDirect").onclick = async () => {
    updateModalPreview();
    const a = readForm();
    if (editing) a.id = editing;
    await syncSingleActivityToCalendar(a, editingTripRef || activeTrip);
  };
}
if ($("#btnHeadCal")) {
  $("#btnHeadCal").onclick = async () => {
    updateModalPreview();
    const a = readForm();
    if (!a.name) return toast("Preencha o nome da atividade primeiro.");
    if (editing) a.id = editing;
    const chosenId = $("#f-targetTrip")?.value;
    const tr = (chosenId && loadedTripsMap.get(chosenId)) || editingTripRef || activeTrip;
    await syncSingleActivityToCalendar(a, tr);
  };
}

if ($("#btnCalIcs")) {
  $("#btnCalIcs").onclick = () => {
    const a = readForm();
    if (editing) a.id = editing;
    window.FeriasCalendar.downloadIcs([a], a.name || state.title, state.params.calendarReminderTime, activeTrip?.id || "local", "personal");
    toast("Arquivo .ics baixado (com lembrete na véspera)!");
  };
}

if ($("#btnSyncCalendarTop")) $("#btnSyncCalendarTop").onclick = openSmartCalendarModal;
$("#btnSyncAllCalendar").onclick = $("#btnMenuCalendarAll").onclick = openSmartCalendarModal;
$("#btnCloseCalSync").onclick = () => $("#calSyncModal").close();
$("#btnCalSyncIcs").onclick = $("#btnDownloadAllIcs").onclick = $("#btnExportIcs").onclick = () => {
  const list = (appMode === "professional" && window.MyPlanPro) ? window.MyPlanPro.getProSortedActivities() : sorted();
  window.FeriasCalendar.downloadIcs(list, state.title, state.params?.calendarReminderTime || "09:00", activeTrip?.id || "local", appMode);
  toast("Agenda .ics inteligente baixada!");
};
$("#btnCalSyncNow").onclick = () => {
  const inp = $("#calModalClientId");
  if (inp && inp.value.trim()) {
    if (!setLocalCalendarClientId(inp.value.trim())) return;
    save();
    renderParams();
  }
  executeSmartCalendarSync();
};
$("#btnSaveCalClientId").onclick = () => {
  if (!setLocalCalendarClientId($("#calClientIdInput").value)) return;
  save("Configuração da Google Agenda salva!");
};
if ($("#btnClearCalClientId")) {
  $("#btnClearCalClientId").onclick = () => {
    setLocalCalendarClientId("");
    if ($("#calClientIdInput")) $("#calClientIdInput").value = "";
    save("Modo direto da Google Agenda ativado (sem bloqueio OAuth)!");
  };
}

$("#btnModalSaveKey").onclick = () => {
  const val = $("#modalKeyInput").value.trim();
  if (!val) return toast("Cole uma chave válida.");
  const { needsReload } = window.FeriasMaps.setKey(val);
  save();
  updateModalMapsUI();
  renderParams();
  if (needsReload) { toast("Recarregando..."); setTimeout(() => location.reload(), 600); return; }
  computeModalRoute(true);
};

$("#form").onsubmit = async e => {
  e.preventDefault();
  const a = readForm();
  if (!a.name || !a.start) return;
  const sourceTrip = editingTripRef || activeTrip;
  const chosenMode = $("#f-targetMode")?.value === "professional" ? "professional" : "personal";
  const chosenId = $("#f-targetTrip")?.value;

  if (chosenMode === "professional") {
    if (editing && sourceTrip?.role === "viewer") {
      return toast("O evento de origem é somente leitura.");
    }
    const targetProTrip = await ensureTargetTripForMode(chosenId, "professional");
    if (!targetProTrip || targetProTrip.role === "viewer") {
      return toast("Projeto profissional destino é somente leitura.");
    }
    if (editing && sourceTrip?.data?.activities) {
      sourceTrip.data.activities = sourceTrip.data.activities.filter(x => x.id !== editing);
      if (window.MyPlanCardRelations?.removeCardFromAllRelations) {
        window.MyPlanCardRelations.removeCardFromAllRelations(sourceTrip.data.activities, editing);
      }
      saveTripRecord(sourceTrip, "", true);
    }
    const proCard = convertPersonalActivityToProCard({ ...a, id: editing || modalDraftId || uid(), relatedCardIds: [] }, targetProTrip);
    if (!Array.isArray(targetProTrip.data.activities)) targetProTrip.data.activities = [];
    targetProTrip.data.activities.push(proCard);
    const promotedPro = completePromotePersonalSubtask(targetProTrip);
    personalModalSaving = true;
    personalModalTempAttIds = [];
    $("#modal").close();
    saveTripRecord(targetProTrip, promotedPro
      ? "Novo cartão criado em Profissional e item removido do checklist original!"
      : `Migrado para Profissional ("${targetProTrip.data.title || targetProTrip.name}")!`);
    return;
  }

  let targetTrip = sourceTrip;
  if (chosenId && chosenId !== sourceTrip?.id) {
    try {
      targetTrip = (await ensureTargetTripForMode(chosenId, "personal")) || sourceTrip;
    } catch {
      targetTrip = sourceTrip;
    }
  }
  if (targetTrip?.role === "viewer") {
    return toast("Evento compartilhado somente para visualização.");
  }
  const tgtData = targetTrip?.data || state;
  if (Array.isArray(a.tags) && a.tags.length) {
    const defaultsLower = new Set((window.DEFAULT_TAGS || ["Pessoal", "Profissional", "Férias", "Viagem"]).map(t => t.toLowerCase()));
    if (!Array.isArray(tgtData.customTags)) tgtData.customTags = [];
    a.tags.forEach(tg => {
      if (!defaultsLower.has(tg.toLowerCase()) && !tgtData.customTags.some(x => x.toLowerCase() === tg.toLowerCase())) {
        tgtData.customTags.push(tg);
      }
    });
  }
  const movedAcrossEvents = Boolean(editing && sourceTrip && targetTrip && sourceTrip.id !== targetTrip.id);
  if (movedAcrossEvents) {
    if (sourceTrip.role === "viewer") {
      return toast("O evento de origem é somente leitura.");
    }
    const srcActs = sourceTrip.data?.activities || [];
    const oldItem = srcActs.find(x => x.id === editing);
    sourceTrip.data.activities = srcActs.filter(x => x.id !== editing);
    const cloned = oldItem ? { ...oldItem, ...a, id: editing } : { id: editing, ...a };
    for (const k of ["from", "to", "km", "drive", "stops", "stopTime", "toll", "charges", "airline", "bookingRef", "includeRouteCost", "startTime", "qrPayload", "qrFormat", "tags"]) {
      if (!(k in a)) delete cloned[k];
    }
    tgtData.activities.push(cloned);
    personalModalSaving = true;
    personalModalTempAttIds = [];
    $("#modal").close();
    saveTripRecord(sourceTrip, "", true);
    saveTripRecord(targetTrip, `Atividade movida para "${tgtData.title || targetTrip.name}"`);
    return;
  }

  let savedCardObj = null;
  const prevRelatedIds = editing ? ((findActivityContext(editing)?.activity?.relatedCardIds) || []) : [];
  if (editing) {
    const o = tgtData.activities.find(x => x.id === editing);
    if (o) {
      for (const k of ["from", "to", "km", "drive", "stops", "stopTime", "toll", "charges", "airline", "bookingRef", "includeRouteCost", "startTime", "qrPayload", "qrFormat", "tags"]) delete o[k];
      Object.assign(o, a);
      savedCardObj = o;
    }
  } else {
    savedCardObj = { id: modalDraftId || uid(), ...a };
    tgtData.activities.push(savedCardObj);
  }
  if (savedCardObj && window.MyPlanCardRelations?.syncBidirectionalLinks) {
    const allTripsPersonal = [...new Set([targetTrip, ...getSelectedTrips()].filter(Boolean))];
    const poolActs = [];
    allTripsPersonal.forEach(tr => {
      (tr?.data?.activities || []).forEach(act => { if (act && !poolActs.includes(act)) poolActs.push(act); });
    });
    const syncRes = window.MyPlanCardRelations.syncBidirectionalLinks(poolActs, savedCardObj.id, prevRelatedIds, savedCardObj.relatedCardIds || []);
    allTripsPersonal.forEach(tr => {
      if (tr !== targetTrip && (tr.data?.activities || []).some(act => syncRes.touchedIds.includes(act.id))) {
        saveTripRecord(tr, "", true);
      }
    });
  }
  if (savedCardObj && window.MyPlanSplitwise?.syncActivityToSplitwise) {
    window.MyPlanSplitwise.syncActivityToSplitwise(savedCardObj, tgtData, getPersonalActivityCostCents(savedCardObj));
  }
  const promoted = completePromotePersonalSubtask(targetTrip);
  const nextOpenId = window._personalPendingOpenAfterSave || "";
  window._personalPendingOpenAfterSave = "";
  personalModalSaving = true;
  personalModalTempAttIds = [];
  $("#modal").close();
  saveTripRecord(targetTrip, promoted
    ? "Novo cartão criado e item removido do checklist original!"
    : (editing ? "Atividade atualizada" : "Atividade adicionada"));
  if (nextOpenId) setTimeout(() => window.openModal(nextOpenId), 30);
};

$("#btnDelete").onclick = () => {
  const id = editing;
  if (!id) return;
  $("#modal").close();
  delActivity(id);
};
$("#btnDuplicate").onclick = () => {
  const targetTrip = editingTripRef || activeTrip;
  if (targetTrip?.role === "viewer") return toast("Viagem compartilhada somente para visualização.");
  const tgtData = targetTrip?.data || state;
  const a = { id: uid(), ...readForm() };
  a.name += " (cópia)";
  a.relatedCardIds = [];
  tgtData.activities.push(a);
  $("#modal").close();
  saveTripRecord(targetTrip, "⧉ Duplicado");
};

// Gantt controls (Zoom -/+/Fit, Modo Semana <44%, Tela Cheia Real, Agenda Completa e Impressão WYSIWYG)
async function toggleUnifiedGanttMode(forceState = null) {
  const next = forceState === null ? !ganttUnifiedMode : Boolean(forceState);
  ganttUnifiedMode = next;
  if (!next) ganttConflictsOnly = false;
  if (next) {
    toast("Carregando todos os eventos Pessoais e Profissionais...");
    await ensureUnifiedTripsLoaded();
  }
  if ($("#btnGanttUnified")) $("#btnGanttUnified").setAttribute("aria-pressed", String(ganttUnifiedMode));
  if ($("#btnProGanttUnified")) $("#btnProGanttUnified").setAttribute("aria-pressed", String(ganttUnifiedMode));
  if (appMode === "professional" && window.MyPlanPro) {
    window.MyPlanPro.renderProGantt();
    window.MyPlanPro.renderProTimeline?.();
  } else {
    const s = sorted();
    renderGantt(s);
    renderTimeline(s);
  }
}

function updateGanttZoomReadout() {
  const btn = $("#btnGanttZoomReset");
  if (!btn) return;
  const pct = Math.round((ganttZoom / 50) * 100);
  btn.textContent = pct < 44 ? `${pct}% S` : `${pct}%`;
  btn.title = pct < 44 ? `Zoom ${pct}% (Modo Semanas do Ano)` : "Resetar zoom (100%)";
}

function stepGanttZoom(delta) {
  let idx = GANTT_ZOOM_STEPS.findIndex(v => v >= ganttZoom);
  if (idx < 0) idx = GANTT_ZOOM_STEPS.length - 1;
  const nextIdx = Math.max(0, Math.min(GANTT_ZOOM_STEPS.length - 1, idx + delta));
  const nextZoom = GANTT_ZOOM_STEPS[nextIdx];
  if (nextZoom === ganttZoom) return;
  const wrap = $("#ganttWrap");
  const nameW = ganttSlimRail ? 54 : (window.innerWidth < 720 ? 156 : (ganttZoom <= 4 ? 205 : 265));
  const oldUnitW = ganttZoom < 22 ? Math.max(12, Math.round(ganttZoom * 4.4)) / 7 : ganttZoom;
  const centerRatio = wrap ? Math.max(0, (wrap.scrollLeft + (wrap.clientWidth - nameW) / 2) / Math.max(1, oldUnitW)) : 0;
  ganttZoom = nextZoom;
  updateGanttZoomReadout();
  renderGantt(sorted());
  const newUnitW = ganttZoom < 22 ? Math.max(12, Math.round(ganttZoom * 4.4)) / 7 : ganttZoom;
  if (wrap && centerRatio > 0) {
    wrap.scrollLeft = Math.max(0, centerRatio * newUnitW - (wrap.clientWidth - nameW) / 2);
  }
}

function fitGanttZoom() {
  const s = ganttUnifiedMode ? getUnifiedFilteredItems().filtered : applyPersonalFilters(sorted());
  const wrap = $("#ganttWrap");
  if (!s.length || !wrap) return;
  const nameW = ganttSlimRail ? 54 : (window.innerWidth < 720 ? 156 : 265);
  const minTs = parseD(s[0].start).getTime() - 2 * DAY;
  const maxS = s.reduce((m, a) => (a.end || a.start) > m ? (a.end || a.start) : m, s[0].start);
  const n = Math.max(5, Math.round((parseD(maxS) - minTs) / DAY) + 6);
  const avail = Math.max(240, wrap.clientWidth - nameW - 24);
  ganttZoom = Math.max(2.5, Math.min(94, Math.floor((avail / n) * 10) / 10));
  updateGanttZoomReadout();
  renderGantt(sorted());
  wrap.scrollLeft = 0;
}

function positionFloatingMenu(menuEl, trigEl) {
  if (!menuEl || !trigEl) return;
  if (window.innerWidth <= 720) {
    const r = trigEl.getBoundingClientRect();
    const topPx = Math.max(8, Math.min(window.innerHeight - 160, Math.round(r.bottom + 6)));
    menuEl.style.top = `${topPx}px`;
  } else {
    menuEl.style.top = "";
  }
}

function closeAllUnifiedCalMenus() {
  unifiedCalMenuOpenBarId = null;
  document.querySelectorAll("[data-unif-cal-menu]").forEach(m => { m.hidden = true; });
  document.querySelectorAll("[data-unif-cal-trig]").forEach(t => t.setAttribute("aria-expanded", "false"));
}

function closeAllGanttPopovers(exceptPanel = null) {
  document.querySelectorAll(".gantt-pop-panel").forEach(panel => {
    if (exceptPanel && panel === exceptPanel) return;
    panel.hidden = true;
    const host = panel.closest(".gantt-pop-host");
    const trig = host?.querySelector(".gantt-pop-trigger");
    if (trig) trig.setAttribute("aria-expanded", "false");
  });
}

function setupGanttPopovers() {
  [
    ["#btnGanttViewPop", "#ganttViewPopPanel"],
    ["#btnProBoardFilterPop", "#proBoardFilterPopPanel"],
    ["#btnProGanttFilterPop", "#proGanttFilterPopPanel"],
    ["#btnProGanttViewPop", "#proGanttViewPopPanel"],
    ["#btnProMapFilterPop", "#proMapFilterPopPanel"],
    ["#btnProTravelsFilterPop", "#proTravelsFilterPopPanel"],
    ["#btnProControlFilterPop", "#proControlFilterPopPanel"],
    ["#btnProDashFilterPop", "#proDashFilterPopPanel"],
    ["#btnProFinFilterPop", "#proFinFilterPopPanel"],
    ["#btnProTableFilterPop", "#proTableFilterPopPanel"]
  ].forEach(([trigSel, panelSel]) => {
    const trig = $(trigSel);
    const panel = $(panelSel);
    if (!trig || !panel || trig.dataset.popBound) return;
    trig.dataset.popBound = "1";
    trig.onclick = ev => {
      ev.stopPropagation();
      const willOpen = panel.hidden;
      closeAllUnifiedCalMenus();
      closeAllGanttPopovers(willOpen ? panel : null);
      panel.hidden = !willOpen;
      trig.setAttribute("aria-expanded", willOpen ? "true" : "false");
      if (willOpen) positionFloatingMenu(panel, trig);
    };
  });
}
setupGanttPopovers();

/* ---------- REGRA GLOBAL "CLIQUE FORA = FECHAR", CLIQUE NO VAZIO & PINÇA MOBILE (v67) ---------- */
let __myplanLastDismissTs = 0;
let __myplanGlobalDismissBound = false;

function hasAnyOpenOverlay() {
  if (document.querySelector("dialog[open]")) return true;
  if (document.querySelector("#pmapFilterPopPanel:not([hidden])")) return true;
  if (document.querySelector(".gantt-pop-panel:not([hidden])")) return true;
  if (document.querySelector("#menu.open, #ctxProjectMenu:not([hidden])")) return true;
  if (document.querySelector(".pm-dd-menu:not([hidden]), .msel-panel:not([hidden]), [data-unif-cal-menu]:not([hidden])")) return true;
  if (document.querySelector(".ac-list:not([hidden])")) return true;
  if (document.querySelector("#proMapInspectorBackdrop:not([hidden])")) return true;
  return false;
}

function closeAllNonDialogOverlays() {
  let closed = false;
  if (document.querySelector("#pmapFilterPopPanel:not([hidden])")) {
    window.MyPlanPersonalFilters?.close?.(false);
    closed = true;
  }
  if (document.querySelector(".gantt-pop-panel:not([hidden])")) {
    closeAllGanttPopovers();
    closed = true;
  }
  if (document.querySelector("[data-unif-cal-menu]:not([hidden])")) {
    closeAllUnifiedCalMenus();
    closed = true;
  }
  const topMenu = $("#menu");
  if (topMenu && topMenu.classList.contains("open")) {
    topMenu.classList.remove("open");
    $("#btnMenu")?.setAttribute("aria-expanded", "false");
    closed = true;
  }
  const ctxMenu = $("#ctxProjectMenu");
  if (ctxMenu && !ctxMenu.hidden) {
    ctxMenu.hidden = true;
    $("#ctxProjectBtn")?.setAttribute("aria-expanded", "false");
    closed = true;
  }
  document.querySelectorAll(".pm-dd-menu:not([hidden]), .msel-panel:not([hidden]), .ac-list:not([hidden])").forEach(el => {
    el.hidden = true;
    closed = true;
  });
  const mapBack = $("#proMapInspectorBackdrop");
  if (mapBack && !mapBack.hidden) {
    mapBack.click();
    closed = true;
  }
  return closed;
}

window.MyPlanDismiss = {
  hasOpenOverlay: hasAnyOpenOverlay,
  markDismissed: () => { __myplanLastDismissTs = Date.now(); },
  wasRecentlyDismissed: (ms = 320) => (Date.now() - __myplanLastDismissTs) < ms,
  closeAllOverlays: closeAllNonDialogOverlays
};

function isPointOutsideDialogRect(dlg, clientX, clientY) {
  if (!dlg) return false;
  const r = dlg.getBoundingClientRect();
  return clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom;
}

function closeDialogLikeUser(dlg) {
  if (!dlg || !dlg.open) return;
  window.MyPlanDismiss.markDismissed();
  if (dlg.id === "proCardModal" && $("#btnProCardCloseX")) {
    $("#btnProCardCloseX").click();
    return;
  }
  if (dlg.id === "modal" && $("#btnCloseX")) {
    $("#btnCloseX").click();
    return;
  }
  const closeBtn = dlg.querySelector(".modal-close");
  if (closeBtn) {
    closeBtn.click();
    if (dlg.open && dlg.id !== "proCardModal") {
      try { dlg.close(); } catch {}
    }
    return;
  }
  try { dlg.close(); } catch {}
}

function initGlobalOutsideDismiss() {
  if (__myplanGlobalDismissBound) return;
  __myplanGlobalDismissBound = true;
  let backdropDownDialog = null;

  document.addEventListener("pointerdown", ev => {
    // v211: clique dentro do seletor de datas nunca fecha o painel/menu/diálogo que o abriu
    if (window.MyPlanDateRange?.owns?.(ev.target)) return;
    const openDialogs = [...document.querySelectorAll("dialog[open]")];
    if (openDialogs.length) {
      const topDlg = openDialogs[openDialogs.length - 1];
      if (ev.target === topDlg && isPointOutsideDialogRect(topDlg, ev.clientX, ev.clientY)) {
        backdropDownDialog = topDlg;
        window.MyPlanDismiss.markDismissed();
      } else {
        backdropDownDialog = null;
      }
      return;
    }

    backdropDownDialog = null;
    // Se algum popover/painel/menu estiver aberto e o clique for fora dele, fecha imediatamente e impede criação no mesmo clique
    const t = ev.target;
    let dismissedAny = false;
    const pufPanel = $("#pmapFilterPopPanel");
    if (pufPanel && !pufPanel.hidden && !pufPanel.contains(t) && !t.closest("[data-puf-trigger]")) {
      window.MyPlanPersonalFilters?.close?.(false);
      dismissedAny = true;
    }
    if (document.querySelector(".gantt-pop-panel:not([hidden])") && !t.closest(".gantt-pop-host")) {
      closeAllGanttPopovers();
      dismissedAny = true;
    }
    if (document.querySelector("[data-unif-cal-menu]:not([hidden])") && !t.closest(".unified-cal-host")) {
      closeAllUnifiedCalMenus();
      dismissedAny = true;
    }
    const topMenu = $("#menu");
    if (topMenu && topMenu.classList.contains("open") && !topMenu.contains(t) && !t.closest("#btnMenu")) {
      topMenu.classList.remove("open");
      $("#btnMenu")?.setAttribute("aria-expanded", "false");
      dismissedAny = true;
    }
    const ctxMenu = $("#ctxProjectMenu");
    if (ctxMenu && !ctxMenu.hidden && !ctxMenu.contains(t) && !t.closest("#ctxProjectBtn")) {
      ctxMenu.hidden = true;
      $("#ctxProjectBtn")?.setAttribute("aria-expanded", "false");
      dismissedAny = true;
    }
    document.querySelectorAll(".pm-dd-menu:not([hidden])").forEach(m => {
      if (!m.contains(t) && !m.closest(".pm-dd-host")?.contains(t)) {
        m.hidden = true;
        dismissedAny = true;
      }
    });
    document.querySelectorAll(".msel-panel:not([hidden])").forEach(m => {
      if (!m.contains(t) && !m.closest(".msel-host")?.contains(t)) {
        m.hidden = true;
        dismissedAny = true;
      }
    });
    if (dismissedAny) {
      window.MyPlanDismiss.markDismissed();
    }
  }, true);

  document.addEventListener("click", ev => {
    const dlg = backdropDownDialog;
    backdropDownDialog = null;
    if (dlg && dlg.open && ev.target === dlg && isPointOutsideDialogRect(dlg, ev.clientX, ev.clientY)) {
      const nativeClosedBy = dlg.hasAttribute("closedby") && ("closedBy" in HTMLDialogElement.prototype);
      window.MyPlanDismiss.markDismissed();
      if (!nativeClosedBy) {
        ev.preventDefault();
        ev.stopPropagation();
        closeDialogLikeUser(dlg);
      }
    }
  }, true);
}

function showGanttPinchBadge(wrapEl, text) {
  if (!wrapEl) return;
  const host = wrapEl.closest(".gantt-card") || wrapEl.parentElement || document.body;
  let badge = host.querySelector(".chart-pinch-toast");
  if (!badge) {
    badge = document.createElement("div");
    badge.className = "chart-pinch-toast";
    badge.setAttribute("aria-live", "polite");
    host.appendChild(badge);
  }
  badge.textContent = text;
  badge.classList.add("is-visible");
  clearTimeout(badge._hideTimer);
  badge._hideTimer = setTimeout(() => badge.classList.remove("is-visible"), 950);
}

function attachGanttPinchZoom(wrapEl, { getZoom, setZoom, getNameW, onRender }) {
  if (!wrapEl || wrapEl.dataset.pinchBound) return;
  wrapEl.dataset.pinchBound = "1";
  let pinchActive = false;
  let startDist = 0;
  let startZoom = 48;
  let focalUnits = 0;
  let rafId = 0;
  let pendingZoom = null;

  const unitWidthOf = z => (z < 22 ? Math.max(12, Math.round(z * 4.4)) / 7 : z);

  wrapEl.addEventListener("touchstart", e => {
    if (e.touches.length === 2) {
      pinchActive = true;
      const t0 = e.touches[0], t1 = e.touches[1];
      startDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY) || 1;
      startZoom = Number(getZoom()) || 48;
      const rect = wrapEl.getBoundingClientRect();
      const nameW = Number(getNameW?.()) || 156;
      const midX = Math.max(0, ((t0.clientX + t1.clientX) / 2) - rect.left - nameW);
      focalUnits = Math.max(0, (wrapEl.scrollLeft + midX) / Math.max(1, unitWidthOf(startZoom)));
      wrapEl.dataset.pinchActive = "1";
      // v196: o touchmove "bloqueante" só existe durante a pinça (antes ficava ativo o tempo todo e travava a rolagem)
      wrapEl.addEventListener("touchmove", onPinchMove, { passive: false });
    }
  }, { passive: true });

  const onPinchMove = e => {
    if (!pinchActive || e.touches.length !== 2) return;
    e.preventDefault();
    const t0 = e.touches[0], t1 = e.touches[1];
    const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY) || 1;
    const ratio = dist / Math.max(12, startDist);
    const nextZoom = Math.max(2.5, Math.min(116, Math.round(startZoom * ratio * 10) / 10));
    const rect = wrapEl.getBoundingClientRect();
    const nameW = Number(getNameW?.()) || 156;
    const midX = Math.max(0, ((t0.clientX + t1.clientX) / 2) - rect.left - nameW);
    pendingZoom = { nextZoom, midX };
    if (!rafId) {
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        if (!pendingZoom) return;
        const { nextZoom: zVal, midX: mX } = pendingZoom;
        pendingZoom = null;
        if (Math.abs(zVal - Number(getZoom())) >= 0.4) {
          setZoom(zVal);
          onRender?.();
          wrapEl.scrollLeft = Math.max(0, Math.round(focalUnits * unitWidthOf(zVal) - mX));
        }
        const pct = Math.round((zVal / 50) * 100);
        const scaleLbl = zVal < 10 ? "Meses / Ano" : (zVal < 22 ? "Semanas" : "Dias");
        showGanttPinchBadge(wrapEl, `${pct}% · ${scaleLbl}`);
      });
    }
  };

  const endPinch = () => {
    if (!pinchActive) return;
    pinchActive = false;
    wrapEl.removeEventListener("touchmove", onPinchMove);
    delete wrapEl.dataset.pinchActive;
    wrapEl.dataset.lastPinchEndTs = String(Date.now());
  };
  wrapEl.addEventListener("touchend", e => {
    if (pinchActive && e.touches.length < 2) endPinch();
  }, { passive: true });
  wrapEl.addEventListener("touchcancel", endPinch, { passive: true });
}

/* v120: fundo do Gantt em camadas leves — 1 faixa por DIA (todas as linhas) + 1 faixa por LINHA +
   1 célula só onde há barra. Antes eram dias × linhas células (≈45 mil com 120 cartões → ~2 s por render). */
function buildGanttColumnLayer(scale, n, baseRow, rowCount, titleFn) {
  if (!rowCount || !n) return "";
  let h = "";
  for (let i = 0; i < n; i++) {
    const cm = scale.colMeta[i] || {};
    const iso = scale.isWeekOnly ? (scale.weekSpans[i]?.mondayISO || "") : (cm.iso || "");
    const tip = iso && typeof titleFn === "function" ? ` title="${esc(titleFn(iso))}"` : "";
    h += `<div class="g-cell g-col${cm.we ? " weekend" : ""} ${cm.wOdd ? "w-odd" : "w-even"} ${cm.mOdd ? "m-odd" : "m-even"}${cm.wStart ? " w-start" : ""}${cm.mStart ? " m-start" : ""}${cm.isToday ? " today" : ""}${iso ? " is-creatable" : ""}" style="grid-column:${i + 2};grid-row:${baseRow} / span ${rowCount}" data-date="${esc(iso)}"${tip}></div>`;
  }
  return h;
}
function buildGanttRowBand(n, row, altCls) {
  return `<div class="g-rowband${altCls ? " alt" : ""}" style="grid-column:2 / span ${n};grid-row:${row}" aria-hidden="true"></div>`;
}

/* ===== v192: Prazos e períodos do checklist no Gantt, Linha do Tempo e Calendário Anual ===== */
const CHK_MARKS_KEY = "myplan.ganttChecklistMarks";
/* v199: itens do checklist com data como linhas próprias no Gantt Pro (com o nome de cada item) */
const CHK_ROWS_KEY = "myplan.ganttChecklistRows";
function isChecklistRowsOn() {
  // Padrão: ligado (itens do checklist com data aparecem no cronograma). Só fica desligado se o usuário desligou.
  try { return localStorage.getItem(CHK_ROWS_KEY) !== "0"; } catch { return true; }
}
document.addEventListener("click", ev => {
  const b = ev.target.closest && ev.target.closest("[data-chk-rows-toggle]");
  if (!b) return;
  const next = !isChecklistRowsOn();
  try { localStorage.setItem(CHK_ROWS_KEY, next ? "1" : "0"); } catch {}
  document.querySelectorAll("[data-chk-rows-toggle]").forEach(x => { x.setAttribute("aria-pressed", String(next)); x.classList.toggle("is-active", next); });
  if (window.MyPlanPro?.renderProGantt) window.MyPlanPro.renderProGantt();
});
setTimeout(() => {
  const on = isChecklistRowsOn();
  document.querySelectorAll("[data-chk-rows-toggle]").forEach(x => { x.setAttribute("aria-pressed", String(on)); x.classList.toggle("is-active", on); });
}, 0);
function isChecklistMarksOn() {
  try { return localStorage.getItem(CHK_MARKS_KEY) !== "0"; } catch { return true; }
}
/** Itens do checklist do cartão com prazo (dia) ou período (início→fim), em ordem. */
function getChecklistDeadlines(a) {
  if (!a || !Array.isArray(a.subtasks)) return [];
  const DR = window.MyPlanDateRange;
  const out = [];
  a.subtasks.forEach(st => {
    if (!st || !String(st.text || "").trim()) return;
    const n = DR ? DR.normalize(st.startDate, st.dueDate) : { startDate: "", dueDate: String(st.dueDate || "").slice(0, 10) };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(n.dueDate)) return;
    out.push({ id: String(st.id || ""), text: String(st.text).trim(), start: n.startDate || n.dueDate, end: n.dueDate, isRange: Boolean(n.startDate), done: Boolean(st.done) });
  });
  return out.sort((x, y) => x.start.localeCompare(y.start) || x.end.localeCompare(y.end));
}
function checklistDeadlineTitle(it) {
  const DR = window.MyPlanDateRange;
  return `${it.text} — ${DR ? DR.title(it.isRange ? it.start : "", it.end) : fmtBR(it.end)}`;
}
/** Marcos (losango = prazo) e barrinhas (período) na linha do cartão no Gantt. */
function buildChecklistMarksHTML(a, scale, n, row, umode, force) {
  if ((!force && !isChecklistMarksOn()) || !scale || typeof scale.locateBar !== "function") return "";
  const items = getChecklistDeadlines(a);
  if (!items.length) return "";
  const today = scale.todayISO || fmtISO(new Date());
  let h = "";
  items.forEach(it => {
    const pos = scale.locateBar({ start: it.start, end: it.end });
    if (!pos || !(pos.off >= 0) || pos.off >= n) return;
    const late = !it.done && it.end < today;
    const cls = `g-chk-mark${it.isRange ? " is-range" : ""}${it.done ? " is-done" : ""}${late ? " is-late" : ""}`;
    const style = it.isRange ? `left:3px;width:${Math.max(10, pos.barW)}px` : `left:${Math.max(0, Math.round(3 + pos.barW / 2 - 6))}px`;
    h += `<div class="g-barcell g-chk-cell" style="grid-column:${pos.off + 2};grid-row:${row}"><button type="button" class="${cls}" data-chk-open="${esc(a.id)}" data-umode="${esc(umode || "")}" style="${style}" title="${esc(checklistDeadlineTitle(it))}" aria-label="${esc(checklistDeadlineTitle(it))}"></button></div>`;
  });
  return h;
}
/** Linha "Checklist" da Linha do Tempo: prazos e períodos dos itens do cartão. */
function buildChecklistTimelineHTML(a) {
  if (!isChecklistMarksOn()) return "";
  const items = getChecklistDeadlines(a);
  if (!items.length) return "";
  const DR = window.MyPlanDateRange;
  const today = fmtISO(new Date());
  const chips = items.slice(0, 8).map(it => {
    const late = !it.done && it.end < today;
    const lbl = DR ? DR.label(it.isRange ? it.start : "", it.end) : fmtShortBR(it.end);
    return `<span class="tl-chk${it.isRange ? " is-range" : ""}${it.done ? " is-done" : ""}${late ? " is-late" : ""}" title="${esc(checklistDeadlineTitle(it))}"><i aria-hidden="true"></i>${esc(lbl)} · ${esc(it.text.length > 48 ? it.text.slice(0, 47) + "…" : it.text)}</span>`;
  }).join("");
  const more = items.length > 8 ? `<span class="tl-chk is-more">+${items.length - 8}</span>` : "";
  return `<div class="tl-chk-row">${chips}${more}</div>`;
}
/** Itens sintéticos (um por prazo/período) para o Calendário Anual; id "chk::<cartão>::<item>". */
/** v200: cartão "só os itens" — no cronograma não aparece a barra do cartão, só os itens do checklist com data.
 *  Vale quando a opção está ligada no cartão ou quando ele não tem data mas tem itens com data. */
function isItemsOnlyCard(a) {
  if (!a) return false;
  if (a.itemsOnly !== true && (a.start || a.end)) return false;
  return getChecklistDeadlines(a).length > 0;
}
/** Linhas para montar a escala do Gantt: o cartão "só os itens" entra pelo período dos itens. */
function ganttScaleRows(rows) {
  const out = [];
  (rows || []).forEach(a => {
    if (isItemsOnlyCard(a)) getChecklistDeadlines(a).forEach(it => out.push({ start: it.start, end: it.end }));
    else if (a && a.start) out.push(a);
  });
  return out;
}
/** O cartão (ou algum item com data dele) cruza a janela from→to. */
function cardTouchesRange(a, from, to) {
  if (!a) return false;
  if (isItemsOnlyCard(a)) return getChecklistDeadlines(a).some(it => it.end >= from && it.start <= to);
  return Boolean(a.start && (a.end || a.start) >= from && a.start <= to);
}
function expandChecklistForAnnual(cards) {
  if (!Array.isArray(cards)) return [];
  const marksOn = isChecklistMarksOn();
  const out = [];
  cards.forEach(c => {
    const only = isItemsOnlyCard(c);
    if (!marksOn && !only) return;
    getChecklistDeadlines(c).forEach(it => {
      out.push({ ...c, id: `chk::${c.id}::${it.id}`, name: it.text, start: it.start, end: it.end, subtasks: [], _chkOf: c.id, _chkDone: it.done, _chkRange: it.isRange, _chkOnly: only });
    });
  });
  return out;
}
/** Cartões para o Calendário Anual: os normais + os itens; o cartão "só os itens" sai e ficam os itens. */
function annualCardsWithChecklist(cards) {
  const list = Array.isArray(cards) ? cards : [];
  return list.filter(c => c && c.start && !isItemsOnlyCard(c)).concat(expandChecklistForAnnual(list));
}
function bindChecklistMarks(gridEl) {
  if (!gridEl) return;
  gridEl.querySelectorAll("[data-chk-open]").forEach(btn => {
    btn.onclick = ev => {
      ev.stopPropagation();
      const id = btn.dataset.chkOpen;
      if (btn.dataset.umode === "professional" && window.MyPlanPro?.openProCardModal) window.MyPlanPro.openProCardModal(id);
      else openModal(id);
    };
  });
}
function refreshChecklistMarksToggleUI() {
  const on = isChecklistMarksOn();
  document.querySelectorAll("[data-chk-marks-toggle]").forEach(b => {
    b.setAttribute("aria-pressed", String(on));
    b.classList.toggle("is-active", on);
  });
}
document.addEventListener("click", ev => {
  const b = ev.target.closest && ev.target.closest("[data-chk-marks-toggle]");
  if (!b) return;
  const next = !isChecklistMarksOn();
  try { localStorage.setItem(CHK_MARKS_KEY, next ? "1" : "0"); } catch {}
  refreshChecklistMarksToggleUI();
  const T = window.MyPlanI18n ? (k, fb) => window.MyPlanI18n.t(k, null, fb) : (k, fb) => fb;
  toast(next ? T("gantt.chkMarksOn", "Prazos do checklist visíveis no cronograma.") : T("gantt.chkMarksOff", "Prazos do checklist ocultos no cronograma."));
  if (appMode === "professional" && window.MyPlanPro) {
    window.MyPlanPro.renderProGantt();
    window.MyPlanPro.renderProTimeline?.();
  } else {
    renderGantt(sorted());
    if (typeof renderTimeline === "function") renderTimeline(sorted());
  }
});

refreshChecklistMarksToggleUI();

function bindGanttEmptyCellClick(gridEl, wrapEl, onCreateAtDate) {
  if (!gridEl || !wrapEl || typeof onCreateAtDate !== "function") return;
  if (gridEl.dataset.emptyClickBound) return;
  gridEl.dataset.emptyClickBound = "1";
  let downInfo = null;

  gridEl.addEventListener("pointerdown", e => {
    if (e.button && e.button !== 0) return;
    if (wrapEl.dataset.pinchActive === "1") { downInfo = null; return; }
    if (e.target.closest(".g-bar, .g-event-wrap, .g-summary, .g-resize, .g-name, .g-head, .g-week-head, .g-month-head, .g-corner, .g-city-span, .g-group-corner, .g-group-band, button, a, input, select")) {
      downInfo = null;
      return;
    }
    const cell = e.target.closest(".g-cell[data-date]");
    if (!cell || !cell.dataset.date) { downInfo = null; return; }
    downInfo = {
      x: e.clientX,
      y: e.clientY,
      sl: wrapEl.scrollLeft,
      st: wrapEl.scrollTop,
      date: cell.dataset.date,
      hadOverlay: Boolean(window.MyPlanDismiss?.hasOpenOverlay?.())
    };
  });

  gridEl.addEventListener("click", e => {
    const di = downInfo;
    downInfo = null;
    if (!di || di.hadOverlay) return;
    const lastPinch = Number(wrapEl.dataset.lastPinchEndTs) || 0;
    if (Date.now() - lastPinch < 380) return;
    if (window.MyPlanDismiss?.hasOpenOverlay?.() || window.MyPlanDismiss?.wasRecentlyDismissed?.()) return;
    if (e.target.closest(".g-bar, .g-event-wrap, .g-summary, .g-resize, button, a, input, select")) return;
    const cell = e.target.closest(".g-cell[data-date]");
    if (!cell || cell.dataset.date !== di.date) return;
    if (Math.hypot(e.clientX - di.x, e.clientY - di.y) > 8) return;
    if (Math.abs(wrapEl.scrollLeft - di.sl) > 5 || Math.abs(wrapEl.scrollTop - di.st) > 5) return;
    onCreateAtDate(di.date);
  });
}

/** v133: escolha no botão Hoje do Gantt pessoal (mesmo estado do Calendário Anual). */
function onPersonalGanttTodayPick(key, range) {
  const wrap = $("#ganttWrap");
  if (key && ganttFitEvents) {
    ganttFitEvents = false;
    window.MyPlanProAnnual?.setFitEvents?.(false, "personal");
    if (Number.isFinite(ganttZoomBeforeFit)) { ganttZoom = ganttZoomBeforeFit; ganttZoomBeforeFit = null; }
  }
  if (key && range) {
    if (!Number.isFinite(ganttZoomBeforeToday)) ganttZoomBeforeToday = ganttZoom;
    const nameW = ganttSlimRail ? 54 : (window.innerWidth < 720 ? 156 : 265);
    const nDays = Math.max(2, Math.round((parseD(range.to) - parseD(range.from)) / DAY) + 1);
    const avail = Math.max(240, (wrap ? wrap.clientWidth : window.innerWidth) - nameW - 24);
    ganttZoom = Math.max(2.5, Math.min(94, Math.floor((avail / nDays) * 10) / 10));
  } else if (!key && Number.isFinite(ganttZoomBeforeToday)) {
    ganttZoom = ganttZoomBeforeToday;
    ganttZoomBeforeToday = null;
  }
  updateGanttZoomReadout();
  renderGantt(sorted());
  if (wrap) wrap.scrollTo({ left: 0, behavior: "smooth" });
}

function togglePersonalGanttFitEvents() {
  const nextVal = !ganttFitEvents;
  ganttFitEvents = nextVal;
  if (ganttFitEvents && window.MyPlanProAnnual?.getTodayFocus?.("personal")) {
    window.MyPlanProAnnual.setTodayFocus("", "personal");
    if (Number.isFinite(ganttZoomBeforeToday)) { ganttZoom = ganttZoomBeforeToday; ganttZoomBeforeToday = null; }
  }
  if (ganttMode === "annual") {
    window.MyPlanProAnnual?.setFitEvents?.(ganttFitEvents, "personal");
    renderGantt(sorted());
    return;
  }
  const wrap = $("#ganttWrap");
  if (ganttFitEvents) {
    ganttZoomBeforeFit = ganttZoom;
    const s = ganttUnifiedMode ? getUnifiedFilteredItems().filtered : applyPersonalFilters(applyPersonalUnifiedFilter(sorted()));
    if (s.length && wrap) {
      const nameW = ganttSlimRail ? 54 : (window.innerWidth < 720 ? 156 : 265);
      const minS = s.reduce((m, a) => (a.start && a.start < m ? a.start : m), s[0].start);
      const maxS = s.reduce((m, a) => ((a.end || a.start) > m ? (a.end || a.start) : m), s[0].end || s[0].start);
      const nDays = Math.max(7, Math.round((parseD(maxS) - parseD(minS)) / DAY) + 8);
      const avail = Math.max(240, wrap.clientWidth - nameW - 24);
      ganttZoom = Math.max(4, Math.min(94, Math.floor((avail / nDays) * 10) / 10));
    }
    updateGanttZoomReadout();
    renderGantt(sorted());
    if (wrap) wrap.scrollTo({ left: 0, behavior: "smooth" });
  } else {
    if (Number.isFinite(ganttZoomBeforeFit)) {
      ganttZoom = ganttZoomBeforeFit;
      ganttZoomBeforeFit = null;
    }
    updateGanttZoomReadout();
    renderGantt(sorted());
  }
}

document.addEventListener("click", ev => {
  if (window.MyPlanDateRange?.owns?.(ev.target)) return; // v211
  if (!ev.target.closest(".gantt-pop-host")) closeAllGanttPopovers();
  if (!ev.target.closest(".unified-cal-host")) closeAllUnifiedCalMenus();
});

/* ===== v111: Densidade de linha do Gantt / Linha do Tempo ===== */
function getGanttDensity(modeOpt) {
  const m = (modeOpt || appMode) === "professional" ? "professional" : "personal";
  const v = appearancePrefs[m]?.ganttDensity;
  return ALLOWED_GANTT_DENSITIES.includes(v) ? v : "comfortable";
}

function refreshGanttDensityUI() {
  const cur = getGanttDensity();
  const [key, fb] = GANTT_DENSITY_LABELS[cur] || GANTT_DENSITY_LABELS.comfortable;
  const label = window.MyPlanI18n ? window.MyPlanI18n.t(key, null, fb) : fb;
  [["#btnGanttDensity", "#ganttDensityLabel"], ["#btnProGanttDensity", "#proGanttDensityLabel"]].forEach(([btnSel, lblSel]) => {
    const btn = $(btnSel);
    const lbl = $(lblSel);
    if (lbl) {
      lbl.textContent = label;
      lbl.setAttribute("data-i18n", key);
    }
    if (btn) {
      btn.setAttribute("aria-pressed", String(cur !== "comfortable"));
      btn.classList.toggle("is-active", cur !== "comfortable");
    }
  });
}

/** Alterna Confortável → Compacto → Ultra-Clean (persistido nas preferências). */
function cycleGanttDensity() {
  const m = appMode === "professional" ? "professional" : "personal";
  const cur = getGanttDensity(m);
  const next = ALLOWED_GANTT_DENSITIES[(ALLOWED_GANTT_DENSITIES.indexOf(cur) + 1) % ALLOWED_GANTT_DENSITIES.length];
  if (!appearancePrefs[m]) return;
  appearancePrefs[m].ganttDensity = next;
  const [key, fb] = GANTT_DENSITY_LABELS[next];
  const name = window.MyPlanI18n ? window.MyPlanI18n.t(key, null, fb) : fb;
  persistAppearance(window.MyPlanI18n
    ? window.MyPlanI18n.t("gantt.density.applied", { name }, `Densidade do cronograma: ${name}`)
    : `Densidade do cronograma: ${name}`);
  refreshGanttDensityUI();
  // Re-render: as setas de dependência e a linha de "Hoje" recalculam Y.
  if (appMode === "professional" && window.MyPlanPro) {
    window.MyPlanPro.renderProGantt();
    window.MyPlanPro.renderProTimeline?.();
  } else {
    renderGantt(sorted());
    if (typeof renderTimeline === "function") renderTimeline(sorted());
  }
}

/* ===== v111: Timeline em tela cheia real (oculta o breadcrumb superior) ===== */
const TIMELINE_FOCUS_VIEWS = new Set(["gantt", "pro-gantt"]);
function applyTimelineFocusChrome() {
  const on = TIMELINE_FOCUS_VIEWS.has(currentActiveViewId);
  document.body.classList.toggle("timeline-focus", on);
  if (on) refreshGanttDensityUI();
}

function setFullscreenBtnState(btnEl, active) {
  if (!btnEl) return;
  btnEl.setAttribute("aria-pressed", active ? "true" : "false");
  btnEl.innerHTML = active ? `⤡ <span>Sair</span>` : `⛶`;
  btnEl.title = active ? "Sair da tela cheia (Esc)" : "Ampliar Gantt em tela inteira";
}

let fsNativeActive = false;
function exitAnyGanttFullscreen(skipNativeExit = false) {
  const openCards = [...document.querySelectorAll(".gantt-card.is-fullscreen")];
  if (openCards.length) {
    openCards.forEach(c => c.classList.remove("is-fullscreen"));
    document.body.classList.remove("gantt-fullscreen-active");
    setFullscreenBtnState($("#btnGanttFullscreen"), false);
    setFullscreenBtnState($("#btnProGanttFullscreen"), false);
  }
  if (!skipNativeExit && document.fullscreenElement) {
    document.exitFullscreen?.().catch(() => {});
  }
  fsNativeActive = false;
}

function toggleGanttFullscreen(cardEl, btnEl, onChange) {
  if (!cardEl) return;
  closeAllGanttPopovers();
  const willEnter = !cardEl.classList.contains("is-fullscreen");
  exitAnyGanttFullscreen();
  if (willEnter) {
    cardEl.classList.add("is-fullscreen");
    document.body.classList.add("gantt-fullscreen-active");
    setFullscreenBtnState(btnEl, true);
    if (document.documentElement?.requestFullscreen && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(() => { fsNativeActive = true; }).catch(() => {});
    }
  }
  if (typeof onChange === "function") onChange();
}

document.addEventListener("fullscreenchange", () => {
  if (!document.fullscreenElement && fsNativeActive) {
    fsNativeActive = false;
    if (document.querySelector(".gantt-card.is-fullscreen")) {
      exitAnyGanttFullscreen(true);
      if (appMode === "professional" && window.MyPlanPro) window.MyPlanPro.renderProGantt();
      else renderGantt(sorted());
    }
  }
});

document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  const hasOpenPop = Boolean(document.querySelector(".gantt-pop-panel:not([hidden]), [data-unif-cal-menu]:not([hidden])"));
  if (hasOpenPop) {
    closeAllGanttPopovers();
    closeAllUnifiedCalMenus();
    return;
  }
  if (document.querySelector(".gantt-card.is-fullscreen")) {
    exitAnyGanttFullscreen();
    if (appMode === "professional" && window.MyPlanPro) window.MyPlanPro.renderProGantt();
    else renderGantt(sorted());
  }
});

$("#ganttModeSeg").querySelectorAll("button").forEach(b => {
  b.onclick = () => {
    ganttMode = b.dataset.gmode;
    $("#ganttModeSeg").querySelectorAll("button").forEach(x => x.classList.toggle("active", x === b));
    closeAllGanttPopovers();
    const s = sorted();
    renderGantt(s);
    renderTimeline(s);
  };
});
if ($("#btnGanttUnified")) $("#btnGanttUnified").onclick = () => { closeAllGanttPopovers(); toggleUnifiedGanttMode(); };
if ($("#btnGanttZoomOut")) $("#btnGanttZoomOut").onclick = () => stepGanttZoom(-1);
if ($("#btnGanttZoomIn")) $("#btnGanttZoomIn").onclick = () => stepGanttZoom(1);
if ($("#btnGanttZoomReset")) {
  $("#btnGanttZoomReset").onclick = () => {
    ganttZoom = 50;
    updateGanttZoomReadout();
    renderGantt(sorted());
  };
}
if ($("#btnGanttFit")) $("#btnGanttFit").onclick = fitGanttZoom;
if ($("#btnGanttFitEvents")) $("#btnGanttFitEvents").onclick = togglePersonalGanttFitEvents;
attachGanttPinchZoom($("#ganttWrap"), {
  getZoom: () => ganttZoom,
  setZoom: z => { ganttZoom = z; updateGanttZoomReadout(); },
  getNameW: () => (ganttSlimRail ? 54 : (window.innerWidth < 720 ? 156 : (ganttZoom <= 4 ? 205 : 265))),
  onRender: () => renderGantt(sorted())
});
if ($("#btnGanttFullscreen")) {
  $("#btnGanttFullscreen").onclick = () => toggleGanttFullscreen($("#view-gantt .gantt-card"), $("#btnGanttFullscreen"), () => renderGantt(sorted()));
  if ($("#btnGanttDensity")) $("#btnGanttDensity").onclick = () => cycleGanttDensity();
  refreshGanttDensityUI();
}
$("#btnGanttToday").onclick = () => {
  closeAllGanttPopovers();
  const wrap = $("#ganttWrap");
  const todayHead = wrap.querySelector(".g-head.today, .g-week-head.today");
  wrap.scrollTo({ left: todayHead ? Math.max(0, todayHead.offsetLeft - 180) : 0, behavior: "smooth" });
};

/* ---------- IMPRIMIR / EXPORTAR GANTT HORIZONTAL (CAPTURA WYSIWYG), TABELA & RELATÓRIO ---------- */
function reportHelpers() {
  return {
    parseD,
    fmtISO,
    fmtBR,
    fmtShortBR,
    days,
    hm,
    hmHuman,
    num,
    money,
    calc,
    getTypeInfo: t => {
      if (window.ACTIVITY_TYPES?.[t] && appMode !== "professional") return getTypeInfo(t);
      const legacy = window.PRO_LEGACY_TYPE_MAP?.[t] || t;
      if (window.MyPlanPro) {
        const allPro = window.MyPlanPro.getAllProTypes?.();
        if (allPro?.[legacy]) return allPro[legacy];
        if (window.PRO_ACTIVITY_TYPES?.[legacy]) return window.MyPlanPro.getProTypeInfo(legacy);
      }
      return getTypeInfo(t);
    },
    getIsoWeekInfo,
    getIsoWeekMonday,
    WD,
    MON_ABBR,
    MON_FULL,
    DAY
  };
}

function captureVisibleGanttSnapshot(wrapEl, filteredRows, opts = {}) {
  const rows = Array.isArray(filteredRows) ? filteredRows : [];
  const fullMinISO = rows.length ? rows[0].start : fmtISO(new Date());
  const fullMaxISO = rows.length ? rows.reduce((m, a) => (a.end || a.start) > m ? (a.end || a.start) : m, fullMinISO) : fullMinISO;

  if (!wrapEl) {
    return { visFromISO: fullMinISO, visToISO: fullMaxISO, fullMinISO, fullMaxISO, visibleRows: rows, filteredRows: rows, ...opts };
  }

  const wrapRect = wrapEl.getBoundingClientRect();
  const corner = wrapEl.querySelector(".g-corner");
  const cornerRight = corner ? corner.getBoundingClientRect().right : wrapRect.left;
  const leftBound = Math.max(wrapRect.left, cornerRight) - 2;
  const rightBound = wrapRect.right + 2;

  const isWeekMode = Boolean(opts.isWeekOnly || wrapEl.querySelector(".gantt.zoom-week-only"));
  const heads = [...wrapEl.querySelectorAll(isWeekMode ? ".g-week-head[data-date]" : ".g-head[data-date]")];
  const visibleHeads = wrapRect.width > 0
    ? heads.filter(h => {
        const r = h.getBoundingClientRect();
        return r.right > leftBound && r.left < rightBound;
      })
    : [];

  const visFromISO = visibleHeads.length ? visibleHeads[0].dataset.date : (heads[0]?.dataset.date || fullMinISO);
  const lastVis = visibleHeads.length ? visibleHeads[visibleHeads.length - 1] : heads[heads.length - 1];
  const visToISO = lastVis ? (lastVis.dataset.endDate || lastVis.dataset.date || fullMaxISO) : fullMaxISO;

  const headBottom = heads[0] ? heads[0].getBoundingClientRect().bottom : wrapRect.top;
  const topBound = Math.max(wrapRect.top, headBottom) - 4;
  const botBound = wrapRect.bottom + 4;
  const nameEls = [...wrapEl.querySelectorAll(".g-name[data-id]")];
  const visIds = new Set();
  if (wrapRect.height > 0) {
    nameEls.forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.bottom > topBound && r.top < botBound) visIds.add(el.dataset.id);
    });
  }
  const visibleRows = visIds.size ? rows.filter(a => visIds.has(a.id)) : rows;

  return {
    visFromISO,
    visToISO,
    fullMinISO,
    fullMaxISO,
    visibleRows,
    filteredRows: rows,
    isWeekOnly: isWeekMode,
    ...opts
  };
}

function openPrintGanttModal(wrapEl, filteredRows, opts = {}) {
  const snap = captureVisibleGanttSnapshot(wrapEl, filteredRows, opts);
  activeGanttPrintCtx = snap;

  $("#gp-from").value = snap.visFromISO;
  $("#gp-to").value = snap.visToISO;

  const zoomPct = Math.round(((snap.zoomPx || 50) / 50) * 100);
  const badge = $("#gpViewportBadge");
  if (badge) {
    badge.hidden = false;
    badge.innerHTML = `<b>Captura exata da tela atual:</b> ${fmtBR(snap.visFromISO)} a ${fmtBR(snap.visToISO)} · <b>${snap.visibleRows.length}</b> de <b>${snap.filteredRows.length}</b> ${snap.isPro ? "cartões" : "itens"} visíveis · Zoom <b>${zoomPct}%${snap.isWeekOnly ? " (Semanal)" : ""}</b>`;
  }

  const onlyWrap = $("#gpOnlyVisibleRowsWrap");
  const onlyChk = $("#gpOnlyVisibleRows");
  const hasVertCrop = snap.visibleRows.length > 0 && snap.visibleRows.length < snap.filteredRows.length;
  if (onlyWrap && onlyChk) {
    onlyWrap.hidden = !hasVertCrop;
    onlyChk.checked = hasVertCrop;
  }

  const chipsEl = $("#gpQuickChips");
  const chips = [
    { lbl: `Tela atual (${fmtShortBR(snap.visFromISO)}–${fmtShortBR(snap.visToISO)})`, from: snap.visFromISO, to: snap.visToISO },
    { lbl: `Tudo filtrado (${fmtShortBR(snap.fullMinISO)}–${fmtShortBR(snap.fullMaxISO)})`, from: snap.fullMinISO, to: snap.fullMaxISO }
  ];
  const startMs = parseD(snap.fullMinISO).getTime(), endMs = parseD(snap.fullMaxISO).getTime();
  const totalSpan = Math.round((endMs - startMs) / DAY) + 1;
  if (totalSpan > 10) {
    let idx = 1;
    for (let t0 = startMs; t0 <= endMs; t0 += 10 * DAY) {
      const f = fmtISO(new Date(t0 + 3600e3));
      const t = fmtISO(new Date(Math.min(endMs, t0 + 9 * DAY) + 3600e3));
      chips.push({ lbl: `Pág. ${idx++} (${fmtShortBR(f)}–${fmtShortBR(t)})`, from: f, to: t });
    }
  }
  chipsEl.innerHTML = chips.map((ch, i) => `<button type="button" class="btn ghost small" data-gpchip="${i}">${esc(ch.lbl)}</button>`).join("");
  chipsEl.querySelectorAll("[data-gpchip]").forEach(btn => {
    btn.onclick = () => {
      const c = chips[parseInt(btn.dataset.gpchip, 10)];
      if (c) { $("#gp-from").value = c.from; $("#gp-to").value = c.to; }
    };
  });
  $("#ganttPrintModal").showModal();
}

function buildPrintGanttParams(fromISO, toISO) {
  const ctx = activeGanttPrintCtx;
  if (!ctx) {
    const isPro = appMode === "professional";
    const rows = (isPro && window.MyPlanPro) ? window.MyPlanPro.getProSortedActivities() : sorted();
    return { rows, opts: { isPro } };
  }
  const useOnlyVis = Boolean($("#gpOnlyVisibleRowsWrap") && !$("#gpOnlyVisibleRowsWrap").hidden && $("#gpOnlyVisibleRows")?.checked);
  const rows = useOnlyVis ? ctx.visibleRows : ctx.filteredRows;
  let cityTrack = null;
  if (!ctx.isPro && !ctx.isUnified && !ctx.isWeekOnly && ctx.showCityRow && !isMultiTripMode()) {
    const dates = [];
    const minTs = parseD(fromISO).getTime();
    const maxTs = parseD(toISO).getTime();
    const nDays = Math.max(1, Math.min(366, Math.round((maxTs - minTs) / DAY) + 1));
    for (let i = 0; i < nDays; i++) {
      dates.push(fmtISO(new Date(minTs + i * DAY + 3600e3)));
    }
    cityTrack = computeDailyCityTimeline(state.activities || [], dates);
  }
  const unifiedLookup = ctx.isUnified
    ? rows.map(r => {
        const m = unifiedMetaMap.get(r);
        const c = unifiedConflictMap.get(r);
        return [r.id, { mode: m?.mode, tripName: m?.tripName, calColor: m?.calColor, conflict: Boolean(c) }];
      })
    : null;
  return {
    rows,
    opts: {
      isPro: Boolean(ctx.isPro),
      zoomPx: ctx.zoomPx,
      isWeekOnly: Boolean(ctx.isWeekOnly || (Number(ctx.zoomPx) > 0 && Number(ctx.zoomPx) < 22)),
      isUnified: Boolean(ctx.isUnified),
      unifiedLookup: unifiedLookup ? new Map(unifiedLookup) : null,
      slimRail: ctx.slimRail,
      colMap: ctx.colMap,
      showCityRow: Boolean(ctx.showCityRow && cityTrack?.spans?.length),
      cityTrack
    }
  };
}

$("#btnPrintGantt").onclick = () => {
  const filtered = ganttUnifiedMode ? getUnifiedFilteredItems().filtered : applyPersonalFilters(sorted());
  if (ganttMode === "annual" && window.MyPlanProAnnual?.exportAnnualPdfLandscape) {
    window.MyPlanProAnnual.exportAnnualPdfLandscape(toast, "personal");
    return;
  }
  if (ganttMode === "timeline") {
    window.FeriasReport.printTimelinePdf(state, filtered, reportHelpers(), { isPro: false });
    return;
  }
  openPrintGanttModal($("#ganttWrap"), filtered, {
    isPro: false,
    isUnified: ganttUnifiedMode,
    isWeekOnly: ganttZoom < 22,
    zoomPx: ganttZoom,
    slimRail: ganttSlimRail,
    showCityRow: !isMultiTripMode() && !ganttUnifiedMode
  });
};
$("#btnCloseGanttPrint").onclick = () => $("#ganttPrintModal").close();
$("#btnGpImage").onclick = () => {
  const f = $("#gp-from").value, t = $("#gp-to").value;
  if (!f || !t) return toast("Selecione as datas.");
  const { rows, opts } = buildPrintGanttParams(f, t);
  const ok = window.FeriasReport.exportGanttImage(state, rows, f, t, reportHelpers(), opts);
  if (!ok) toast("Nenhuma atividade no intervalo selecionado.");
  else { $("#ganttPrintModal").close(); toast("Imagem PNG horizontal baixada!"); }
};
$("#ganttPrintForm").onsubmit = async e => {
  e.preventDefault();
  const f = $("#gp-from").value, t = $("#gp-to").value;
  if (!f || !t) return;
  const { rows, opts } = buildPrintGanttParams(f, t);
  $("#ganttPrintModal").close();
  await window.FeriasReport.exportGanttPdf(state, rows, f, t, reportHelpers(), opts);
};

$("#btnTablePdf").onclick = () => {
  const q = ($("#search").value || "").toLowerCase();
  const rows = filterByTagSet(filterByTypeSet(sorted(), tableFilterTypes), tableFilterTags)
    .filter(a => !q || (label(a) + " " + (a.notes || "") + " " + (Array.isArray(a.tags) ? a.tags.join(" ") : "") + " " + (getActivityMeta(a)?.tripName || "")).toLowerCase().includes(q));
  window.FeriasReport.printTableLandscape(rows, state, totals(), reportHelpers());
};

$("#btnPrintReport").onclick = async () => {
  if (appMode === "professional" && window.MyPlanPro) {
    // v120: o usuário escolhe o que entra no relatório completo
    let sections = null;
    if (window.MyPlanReportSections?.open) {
      sections = await window.MyPlanReportSections.open();
      if (!sections) return;
    }
    toast(window.MyPlanI18n?.t?.("rpt.generating", null, "Gerando relatório executivo A4...") || "Gerando relatório executivo A4...");
    const ctx = window.MyPlanPro.getProReportContext
      ? window.MyPlanPro.getProReportContext()
      : { cards: window.MyPlanPro.getProSortedActivities(), totals: null, travelReport: null, activeFilters: [] };
    ctx.sections = sections;
    ctx.mapsKey = window.FeriasMaps?.getKey?.() || "";
    if (sections?.has("map") && window.MyPlanPro.computeProMapGroupsForReport) {
      try { ctx.mapGroups = await window.MyPlanPro.computeProMapGroupsForReport(ctx.cards); } catch { ctx.mapGroups = []; }
    }
    if (sections?.has("bizagi") && window.MyPlanPro.getProBizagiDiagramsForReport) {
      try { ctx.bizagi = await window.MyPlanPro.getProBizagiDiagramsForReport(); } catch { ctx.bizagi = null; }
    }
    const logoUrl = (state?.appearance?.logoDataUrl || appearancePrefs?.professional?.logoDataUrl || "/icons/icon.svg");
    const appName = getEffectiveAppName("professional");
    await window.FeriasReport.printFullProReport(
      state,
      ctx.cards,
      ctx.totals || window.MyPlanPro.computeProTotals(ctx.cards),
      reportHelpers(),
      { ...ctx, logoUrl, appName }
    );
    return;
  }
  toast("Gerando relatório executivo A4...");
  await window.FeriasReport.printFullTripReport(state, sorted(), totals(), reportHelpers(), window.FeriasMaps ? window.FeriasMaps.getKey() : "");
};

/* ---------- DASHBOARD QUICK ACTIONS & MAP ---------- */
$("#btnDashAddActivity").onclick = () => openModal();
$("#btnDashAddTicket").onclick = () => openModal({ type: "Ingresso" });
$("#btnTableAdd").onclick = () => openModal();

$("#btnRenderFullMap").onclick = async () => {
  const trips = sorted().filter(a => a.type === "Viagem" && a.from && a.to);
  if (!trips.length) return toast("Nenhuma viagem com origem/destino.");
  const pts = [];
  trips.forEach(a => { if (a.from && pts[pts.length - 1] !== a.from) pts.push(a.from); if (a.to && pts[pts.length - 1] !== a.to) pts.push(a.to); });
  if (pts.length < 2) return;
  const container = $("#dashboardMapContainer");
  container.hidden = false;
  container.innerHTML = `<div style="display:grid;place-items:center;height:100%" class="muted"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='12' r='10'/><polyline points='12 6 12 12 16 14'/></svg> Carregando rota completa no Google Maps...</div>`;
  try {
    const res = await window.FeriasMaps.computeTripRoute({
      origin: pts[0], destination: pts[pts.length - 1], intermediates: pts.slice(1, -1).slice(0, 23),
      params: state.params, vehicle: state.vehicle
    });
    await window.FeriasMaps.renderRouteOnMap(container, res.route, isDarkTheme());
  } catch (err) {
    container.innerHTML = `<div style="display:grid;place-items:center;height:100%;padding:16px" class="muted">${esc(err.message || err)}</div>`;
  }
};

/* ---------- PARÂMETROS: AUTOCOMPLETE VEÍCULO, IA VEÍCULO, INGRESSOS & CHAVES ---------- */
function setupVehicleCombobox() {
  const inp = $("#p-vehicleName");
  const list = $("#ac-vehicle");
  if (!inp || !list || !window.FeriasVehicles) return;

  const renderMatches = q => {
    const matches = window.FeriasVehicles.search(q, 24);
    if (!matches.length) {
      list.innerHTML = `<div class="ac-item" style="cursor:default">Nenhum no catálogo rápido — use <b>Explorar 1984–2026</b> abaixo ou <b>Preencher c/ IA</b>.</div>`;
      list.hidden = false;
      return;
    }
    list.innerHTML = matches.map(v => `
      <button type="button" class="ac-item" data-vid="${esc(v.id)}">
        <b>${esc(v.name)}</b> <span class="muted small">· ${esc(v.category || v.powertrain)} · ${v.hevKmL ? v.hevKmL + " km/L" : v.evRange + " km EV"}</span>
      </button>`).join("");
    list.hidden = false;
    list.querySelectorAll("[data-vid]").forEach(btn => {
      btn.onmousedown = ev => {
        ev.preventDefault();
        const item = matches.find(x => x.id === btn.dataset.vid);
        list.hidden = true;
        if (item) applyVehicleSpecToState(item, "catálogo auto");
      };
    });
  };

  inp.addEventListener("focus", () => renderMatches(inp.value));
  inp.addEventListener("input", () => renderMatches(inp.value));
  inp.addEventListener("blur", () => setTimeout(() => { list.hidden = true; }, 180));
}
setupVehicleCombobox();

function setupEpaVehicleBrowser() {
  const det = $("#epaBrowserDetails");
  const ySel = $("#epaYear"), mSel = $("#epaMake"), mdSel = $("#epaModel"), oSel = $("#epaOption");
  const btn = $("#btnApplyEpaVehicle"), st = $("#epaStatus");
  if (!det || !ySel) return;

  let loadedYears = false;
  const fillSelect = (sel, items, placeholder) => {
    sel.innerHTML = `<option value="">${placeholder}</option>` +
      items.map(it => `<option value="${esc(it.value ?? it)}">${esc(it.text ?? it)}</option>`).join("");
  };

  det.addEventListener("toggle", () => {
    if (!det.open || loadedYears) return;
    loadedYears = true;
    const yrs = [];
    for (let y = 2026; y >= 1984; y--) yrs.push(String(y));
    fillSelect(ySel, yrs, "Ano...");
    ySel.value = "2024";
    ySel.dispatchEvent(new Event("change"));
  });

  ySel.onchange = async () => {
    fillSelect(mSel, [], "Carregando marcas...");
    fillSelect(mdSel, [], "Selecione a marca...");
    fillSelect(oSel, [], "Selecione o modelo...");
    try {
      const r = await window.FeriasApi.epaVehicles({ action: "makes", year: ySel.value });
      fillSelect(mSel, r.items || [], "Escolha a marca...");
      st.textContent = `${(r.items || []).length} marcas em ${ySel.value}`;
    } catch {
      fillSelect(mSel, [], "Sem acesso online ao catálogo EPA");
    }
  };

  mSel.onchange = async () => {
    if (!mSel.value) return;
    fillSelect(mdSel, [], "Carregando modelos...");
    fillSelect(oSel, [], "Selecione o modelo...");
    try {
      const r = await window.FeriasApi.epaVehicles({ action: "models", year: ySel.value, make: mSel.value });
      fillSelect(mdSel, r.items || [], "Escolha o modelo...");
      st.textContent = `${(r.items || []).length} modelos de ${mSel.value}`;
    } catch {}
  };

  mdSel.onchange = async () => {
    if (!mdSel.value) return;
    fillSelect(oSel, [], "Carregando versões...");
    try {
      const r = await window.FeriasApi.epaVehicles({ action: "options", year: ySel.value, make: mSel.value, model: mdSel.value });
      fillSelect(oSel, r.items || [], "Escolha motor/versão...");
      if ((r.items || []).length === 1) oSel.value = r.items[0].value;
    } catch {}
  };

  btn.onclick = async () => {
    const vid = oSel.value;
    if (!vid) return toast("Selecione Ano, Marca, Modelo e Versão.");
    st.textContent = "Buscando consumo oficial...";
    try {
      const r = await window.FeriasApi.epaVehicles({ action: "spec", id: vid });
      if (r.vehicle) {
        applyVehicleSpecToState(r.vehicle, "EPA 1984–2026");
        st.textContent = `${r.vehicle.name} aplicado!`;
      }
    } catch (err) {
      st.textContent = "" + (err.message || err);
    }
  };
}
setupEpaVehicleBrowser();

$("#btnLookupVehicleAI").onclick = async () => {
  const model = $("#p-vehicleName").value.trim();
  if (!model) return toast("Digite o nome/modelo do carro primeiro.");
  const localMatch = window.FeriasVehicles ? window.FeriasVehicles.findExactOrBest(model) : null;
  if (localMatch && localMatch.name.toLowerCase().includes(model.toLowerCase())) {
    applyVehicleSpecToState(localMatch, "catálogo auto");
    return;
  }
  toast(`Consultando Gemini AI sobre "${model}"...`);
  try {
    const spec = await window.FeriasApi.aiVehicleSpecs(model);
    applyVehicleSpecToState(spec, "Gemini IA");
  } catch (err) {
    if (localMatch) {
      applyVehicleSpecToState(localMatch, "aproximação catálogo");
    } else if (String(err.message).includes("GEMINI_NOT_CONFIGURED")) {
      toast("Configure sua Gemini API Key para consultar modelos fora do catálogo local.");
    } else {
      toast("" + (err.message || err));
    }
  }
};

$("#paramTicketForm").onsubmit = e => {
  e.preventDefault();
  const type = $("#pt-type").value || "Ingresso";
  const name = $("#pt-name").value.trim();
  const start = $("#pt-start").value;
  const qty = Math.max(1, parseInt($("#pt-qty").value, 10) || 1);
  const unitPrice = parseFloat($("#pt-cost").value) || 0;
  const extraCost = Math.round(qty * unitPrice * 100) / 100;
  const notes = $("#pt-notes").value.trim();
  if (!name || !start) return;
  state.activities.push({
    id: uid(),
    type,
    name,
    start,
    end: start,
    tickets: unitPrice > 0 ? [{ label: "", qty, unitPrice }] : [],
    extraCost,
    notes,
    attachments: []
  });
  $("#pt-name").value = "";
  $("#pt-qty").value = "1";
  $("#pt-cost").value = "";
  $("#pt-notes").value = "";
  save(`${type} "${name}" adicionado ao Cronograma & Custos!`);
};

$("#p-planTitle").onchange = e => {
  state.title = e.target.value.trim() || "Férias";
  if (activeTrip) activeTrip.name = state.title;
  renderTripDropdown();
  save("Nome da viagem atualizado");
};
$("#p-vehicleName").onchange = e => {
  const txt = e.target.value.trim() || "Veículo";
  state.vehicle.name = txt;
  save("Modelo atualizado");
};
$("#p-powertrain").onchange = e => { state.vehicle.powertrain = e.target.value; save("Motorização atualizada"); };

$("#btnSaveGeminiKey").onclick = async () => {
  const val = $("#geminiKeyInput").value.trim();
  if (!val) return toast("Cole sua Gemini API Key (AIza...).");
  try {
    await window.FeriasApi.saveIntegrations({ geminiKey: val });
    $("#geminiKeyInput").value = "";
    renderParams();
    toast("Gemini API Key salva! IA ativada em todo o aplicativo.");
  } catch (err) {
    toast("" + (err.message || err));
  }
};

if ($("#btnPersonalDriveConnect")) {
  $("#btnPersonalDriveConnect").onclick = async () => {
    const clientId = window.FeriasApi?.getGoogleClientId?.() || "";
    if (!clientId) return toast("Google OAuth Client ID não configurado.");
    const btn = $("#btnPersonalDriveConnect");
    btn.disabled = true;
    btn.textContent = "Conectando...";
    try {
      const res = await window.MyPlanDrive.connect(clientId, true);
      state.params = state.params || {};
      state.params.drive = { ...(state.params.drive || {}), connectedEmail: res.email || "" };
      await window.FeriasApi.saveIntegrations({ driveConnectedEmail: res.email || "" }).catch(() => {});
      renderPersonalDriveParams();
      toast(`Google Drive conectado${res.email ? ` (${res.email})` : ""}!`);
    } catch (err) {
      toast("" + (err.message || "Falha ao conectar Google Drive."));
    } finally {
      btn.disabled = false;
      renderPersonalDriveParams();
    }
  };
}
if ($("#btnPersonalDriveDisconnect")) {
  $("#btnPersonalDriveDisconnect").onclick = async () => {
    window.MyPlanDrive?.disconnect?.();
    if (state.params?.drive) state.params.drive.connectedEmail = "";
    await window.FeriasApi.saveIntegrations({ driveConnectedEmail: "" }).catch(() => {});
    renderPersonalDriveParams();
    toast("Google Drive desconectado.");
  };
}
if ($("#btnPersonalDrivePickFolder")) {
  $("#btnPersonalDrivePickFolder").onclick = () => {
    window.MyPlanPro?.openDriveFolderPickerModal?.("personal");
  };
}
if ($("#btnPersonalSaveDriveConfig")) {
  $("#btnPersonalSaveDriveConfig").onclick = async () => {
    const raw = ($("#personalDriveFolderInput")?.value || "").trim();
    const folderId = window.MyPlanDrive?.extractFolderId ? window.MyPlanDrive.extractFolderId(raw) : raw;
    if (raw && !folderId) {
      return toast("URL ou ID de pasta do Google Drive inválido. Cole o link completo ou ID.");
    }
    state.params = state.params || {};
    state.params.drive = { ...(state.params.drive || {}), folderId: folderId || "", folderUrl: raw || "" };
    await window.FeriasApi.saveIntegrations({ personalDriveFolderId: folderId || "", personalDriveFolderUrl: raw || "" }).catch(() => {});
    save("Pasta do Google Drive Pessoal salva!");
    renderPersonalDriveParams();
  };
}
if ($("#btnPersonalSyncDriveNow")) {
  $("#btnPersonalSyncDriveNow").onclick = () => {
    window.MyPlanPro?.syncGoogleDrive?.();
  };
}

$("#btnToggleKey").onclick = () => { const inp = $("#gmapsKeyInput"); inp.type = inp.type === "password" ? "text" : "password"; };
$("#btnSaveKey").onclick = async () => {
  const keyVal = $("#gmapsKeyInput").value.trim();
  const { saved, needsReload } = window.FeriasMaps.setKey(keyVal);
  if (window.FeriasApi.isServer() && window.FeriasApi.getUser()) {
    await window.FeriasApi.saveIntegrations({ gmapsKey: keyVal, clearMaps: !keyVal }).catch(() => {});
  }
  save();
  renderParams();
  renderDashboard(sorted(), totals());
  if (needsReload) { toast("Recarregando..."); setTimeout(() => location.reload(), 600); }
  else toast(saved ? "Chave salva e sincronizada!" : "Chave removida.");
};
$("#btnTestKey").onclick = async () => {
  const val = $("#gmapsKeyInput").value.trim();
  if (!val) return toast("Informe uma Google Maps API Key.");
  const { needsReload } = window.FeriasMaps.setKey(val);
  if (needsReload) { toast("Recarregando..."); setTimeout(() => location.reload(), 600); return; }
  toast("Testando Google Maps Routes API...");
  try {
    const r = await window.FeriasMaps.testApiKey(val);
    toast(`Conexão OK! SP ➔ Campinas: ${r.km} km · ${hmHuman(r.driveMinutes)}`);
    save();
    renderParams();
  } catch (err) {
    toast(`Falha na chave: ${err.message || err}`);
  }
};
$("#btnRecalcAllRoutes").onclick = recalcAllTripsWithMaps;
$("#btnReapplyStops").onclick = () => {
  let count = 0;
  state.activities.forEach(a => {
    if (a.type === "Viagem" && a.drive > 0) {
      const auto = computeAutoStops(a.drive);
      a.stops = auto.stops;
      a.stopTime = auto.stopTime;
      count++;
    }
  });
  save(`Paradas reaplicadas em ${count} viagem(ns)!`);
};

/* ---------- CARTEIRA DO GOOGLE / PASSE POR ATIVIDADE ---------- */
function walletActSig(a) {
  return [
    a.id || "", a.type || "", a.name || "", a.start || "", a.end || "", a.startTime || "",
    a.extraCost || 0, a.airline || "", a.bookingRef || "", a.from || "", a.to || "", a.qrPayload || "", a.notes || ""
  ].join("|");
}

function prefetchWalletPassForActivity(a, tripTitle) {
  prefetchedPkpass = null;
  if (!a || !a.name || !window.FeriasApi || !window.FeriasApi.isServer() || !window.FeriasApi.createPkpassUrl) return;
  if (window.FeriasApi.getServerCaps && window.FeriasApi.getServerCaps().hasWallet) return;
  const sig = walletActSig(a);
  window.FeriasApi.createPkpassUrl(a, tripTitle || state.title)
    .then(pk => {
      if (pk && pk.pkpassUrl) prefetchedPkpass = { sig, pkpassUrl: pk.pkpassUrl, filename: pk.filename };
    })
    .catch(() => {});
}

function prefetchModalWalletPass() {
  const a = readForm();
  a.id = editing || modalDraftId || uid();
  prefetchWalletPassForActivity(a, state.title);
}

function triggerPkpassOpen(url, filename) {
  const fullUrl = new URL(url, window.location.origin).href;
  const isIOS = /iPad|iPhone|iPod/i.test(navigator.userAgent);
  const link = document.createElement("a");
  link.href = fullUrl;
  if (!isIOS) link.download = filename || "passe_my_plan.pkpass";
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  setTimeout(() => link.remove(), 1200);
}

async function setupSharePkpassButton(btn, pkpassUrl, filename, title) {
  if (!btn) return;
  btn.hidden = true;
  btn.onclick = null;
  if (typeof navigator.share !== "function" || typeof File !== "function") return;
  try {
    const probe = new File(["pk"], filename || "passe.pkpass", { type: "application/vnd.apple.pkpass" });
    if (navigator.canShare && !navigator.canShare({ files: [probe] })) return;
  } catch {
    return;
  }
  btn.hidden = false;
  btn.onclick = async () => {
    try {
      btn.disabled = true;
      const fetcher = window.MyPlanUtils?.fetchWithTimeout || ((u, o) => fetch(u, o));
      const resp = await fetcher(pkpassUrl, { credentials: "same-origin" }, 15000);
      if (!resp.ok) throw new Error("Passe expirado. Gere novamente.");
      const blob = await resp.blob();
      const file = new File([blob], filename || "passe_my_plan.pkpass", { type: "application/vnd.apple.pkpass" });
      await navigator.share({ files: [file], title: title || "Carteira do Google — Ziza" });
    } catch (err) {
      if (err?.name !== "AbortError") toast("" + (err.message || "Falha ao compartilhar o passe."));
    } finally {
      btn.disabled = false;
    }
  };
}

async function openWalletPassForCurrentActivity(actOpt = null, titleOpt = null) {
  const a = actOpt || readForm();
  if (!actOpt) {
    if (editing) a.id = editing;
    else a.id = modalDraftId || uid();
  }
  const tripTitle = titleOpt || state.title;
  if (!a.name) return toast("Preencha o título antes de adicionar à Carteira.");

  const modal = $("#walletModal");
  const body = $("#walletBody");
  const openBtn = $("#btnOpenGoogleWallet");
  const pkBtn = $("#btnDownloadPkpass");
  const shareBtn = $("#btnSharePkpass");
  openBtn.hidden = true;
  if (pkBtn) pkBtn.hidden = true;
  if (shareBtn) { shareBtn.hidden = true; shareBtn.onclick = null; }

  const sig = walletActSig(a);
  const hasServerWallet = Boolean(window.FeriasApi.getServerCaps && window.FeriasApi.getServerCaps().hasWallet);

  const showPkpassReady = async pk => {
    triggerPkpassOpen(pk.pkpassUrl, pk.filename);
    if (pkBtn) {
      pkBtn.href = pk.pkpassUrl;
      pkBtn.setAttribute("download", pk.filename || "passe_my_plan.pkpass");
      pkBtn.hidden = false;
    }
    await setupSharePkpassButton(shareBtn, pk.pkpassUrl, pk.filename, a.name);
    const qrMsg = a.qrPayload ? " com o <b>QR Code do bilhete</b> replicado" : "";
    body.innerHTML = `
      <p><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='20 6 9 17 4 12'/></svg> <b>Passe da Carteira do Google gerado${qrMsg}!</b> Toque em <b>Abrir</b> / <b>Abrir na Carteira do Google</b> para adicionar.</p>`;
    window.FeriasReport.renderWalletPassCanvas($("#walletPassCanvas"), a, tripTitle, reportHelpers());
    modal.showModal();
  };

  if (!hasServerWallet && prefetchedPkpass && prefetchedPkpass.sig === sig) {
    const pk = prefetchedPkpass;
    prefetchedPkpass = null;
    await showPkpassReady(pk);
    prefetchWalletPassForActivity(a, tripTitle);
    return;
  }

  try {
    const res = await window.FeriasApi.signWalletPass(a, tripTitle);
    if (res.configured && res.saveUrl) {
      window.open(res.saveUrl, "_blank", "noopener");
      openBtn.href = res.saveUrl;
      openBtn.hidden = false;
      body.innerHTML = `<p><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='20 6 9 17 4 12'/></svg> <b>Carteira do Google aberta!</b> Confirme na tela do Google Wallet.</p>`;
      window.FeriasReport.renderWalletPassCanvas($("#walletPassCanvas"), a, tripTitle, reportHelpers());
      modal.showModal();
      return;
    }

    if (window.FeriasApi.isServer() && window.FeriasApi.createPkpassUrl) {
      const pk = await window.FeriasApi.createPkpassUrl(a, tripTitle);
      if (pk && pk.pkpassUrl) {
        await showPkpassReady(pk);
        return;
      }
    }

    body.innerHTML = `
      <p><b>Cartão pronto!</b> Salve o Passe QR abaixo (<b>Salvar Passe QR</b>), abra o app <b>Carteira do Google</b> e toque em <b>"+ Adicionar à Carteira ➔ Foto"</b>.</p>`;
  } catch (err) {
    body.innerHTML = `<div class="auth-error">${esc(err.message || err)}</div>
      <p class="muted small">Você ainda pode salvar o cartão QR e importar direto pelo app Carteira do Google.</p>`;
  }
  window.FeriasReport.renderWalletPassCanvas($("#walletPassCanvas"), a, tripTitle, reportHelpers());
  modal.showModal();
}

async function openWalletPassDirect(act, tripTitle = "", triggerBtn = null) {
  const a = act || readForm();
  if (!a.id) a.id = editing || modalDraftId || uid();
  const title = tripTitle || state.title || "Ziza";
  if (!a.name) return toast("Preencha o título antes de adicionar à Carteira.");

  const sig = walletActSig(a);
  const hasServerWallet = Boolean(window.FeriasApi.getServerCaps && window.FeriasApi.getServerCaps().hasWallet);
  if (triggerBtn) triggerBtn.disabled = true;

  if (hasServerWallet) {
    let win = null;
    try { win = window.open("", "_blank"); } catch {}
    try {
      const res = await window.FeriasApi.signWalletPass(a, title);
      if (res.configured && res.saveUrl) {
        if (win && !win.closed) {
          win.location.href = res.saveUrl;
        } else {
          window.location.href = res.saveUrl;
        }
        toast("Abrindo Carteira do Google diretamente...");
        if (triggerBtn) triggerBtn.disabled = false;
        return;
      }
    } catch {}
    if (win && !win.closed) { try { win.close(); } catch {} }
  } else if (prefetchedPkpass && prefetchedPkpass.sig === sig) {
    const pk = prefetchedPkpass;
    prefetchedPkpass = null;
    triggerPkpassOpen(pk.pkpassUrl, pk.filename);
    toast("Passe aberto! Confirme na Carteira do Google.");
    prefetchWalletPassForActivity(a, title);
    if (triggerBtn) triggerBtn.disabled = false;
    return;
  } else if (window.FeriasApi.isServer() && window.FeriasApi.createPkpassUrl) {
    try {
      toast("Abrindo Carteira do Google...");
      const pk = await window.FeriasApi.createPkpassUrl(a, title);
      if (pk && pk.pkpassUrl) {
        triggerPkpassOpen(pk.pkpassUrl, pk.filename);
        toast("Passe pronto! Abra o arquivo para inserir na Carteira do Google.");
        if (triggerBtn) triggerBtn.disabled = false;
        return;
      }
    } catch {}
  }

  if (triggerBtn) triggerBtn.disabled = false;
  return openWalletPassForCurrentActivity(a, title);
}

if ($("#btnWalletDirect")) $("#btnWalletDirect").onclick = () => openWalletPassDirect();
if ($("#btnHeadWallet")) {
  $("#btnHeadWallet").onclick = () => {
    const a = readForm();
    if (editing) a.id = editing;
    else a.id = modalDraftId || uid();
    const chosenId = $("#f-targetTrip")?.value;
    const tr = (chosenId && loadedTripsMap.get(chosenId)) || editingTripRef || activeTrip;
    openWalletPassDirect(a, tr?.data?.title || tr?.name || state.title, $("#btnHeadWallet"));
  };
}
$("#btnCloseWallet").onclick = () => $("#walletModal").close();
$("#btnDownloadPassPng").onclick = () => {
  const c = $("#walletPassCanvas");
  const a = document.createElement("a");
  a.href = c.toDataURL("image/png");
  a.download = `passe_carteira_google_my_plan.png`;
  a.click();
  toast("Passe QR salvo!");
};

/* ---------- IA GEMINI NA ATIVIDADE (IMAGEM / ÁUDIO / TEXTO — PREENCHIMENTO IMEDIATO) ---------- */
let actAiRecorder = null;
let actAiChunks = [];
let actAiRecTimer = null;
let actAiRecSec = 0;

function normalizeAiType(rawType) {
  const s = String(rawType || "").trim();
  if (!s) return "";
  if (window.ACTIVITY_TYPES && window.ACTIVITY_TYPES[s]) return s;
  const k = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/\b(voo|aviao|aerea|aereo|flight|embarque)\b/.test(k)) return "Voo";
  if (/\b(navio|cruzeiro|barco|balsa|ferry|boat|ship)\b/.test(k)) return "Navio";
  if (/\b(trem|rail|train|metro|eurostar)\b/.test(k)) return "Trem";
  if (/\b(onibus|bus|rodoviaria|viacao)\b/.test(k)) return "Ônibus";
  if (/\b(carro|automovel|drive|rodoviario|viagem)\b/.test(k)) return "Viagem";
  if (/\b(hotel|hospedagem|pousada|resort|airbnb|hostel|estadia)\b/.test(k)) return "Hospedagem";
  if (/\b(ingresso|ticket|bilhete|entrada)\b/.test(k)) return "Ingresso";
  if (/\b(evento|jogo|show|concerto|festival|teatro)\b/.test(k)) return "Evento";
  if (/\b(passeio|parque|tour|excursao|atracao)\b/.test(k)) return "Passeio";
  if (/\b(restaurante|jantar|almoco|cafe|lazer|gastronomia)\b/.test(k)) return "Restaurante";
  if (/\b(periodo|permanencia)\b/.test(k)) return "Período";
  if (/\b(outro|other)\b/.test(k)) return "Outro";
  return "";
}

function normalizeAiDate(rawDate) {
  const s = String(rawDate || "").trim();
  if (!s) return { iso: "", time: "" };
  const isoMatch = s.match(/(\d{4})-(\d{2})-(\d{2})(?:[T\s]+(\d{2}:\d{2}))?/);
  if (isoMatch) {
    return { iso: `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`, time: isoMatch[4] || "" };
  }
  const brMatch = s.match(/(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})(?:\s+(\d{2}:\d{2}))?/);
  if (brMatch) {
    const dd = brMatch[1].padStart(2, "0");
    const mm = brMatch[2].padStart(2, "0");
    let yy = brMatch[3];
    if (yy.length === 2) yy = "20" + yy;
    return { iso: `${yy}-${mm}-${dd}`, time: brMatch[4] || "" };
  }
  return { iso: "", time: "" };
}

function parseAiNumber(val) {
  if (typeof val === "number") return isFinite(val) ? val : 0;
  let s = String(val ?? "").replace(/[^\d,.-]/g, "").trim();
  if (!s) return 0;
  if (s.includes(",") && s.includes(".")) {
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(/,/g, "");
  } else if (s.includes(",")) {
    s = s.replace(",", ".");
  }
  const n = parseFloat(s);
  return isFinite(n) ? n : 0;
}

function normalizeExtractedActivity(raw) {
  let src = Array.isArray(raw) ? raw[0] : raw;
  if (src && typeof src === "object" && src.activity && typeof src.activity === "object") {
    src = src.activity;
  } else if (src && typeof src === "object" && Array.isArray(src.activities) && src.activities[0]) {
    src = src.activities[0];
  }
  if (!src || typeof src !== "object") return null;
  const st = normalizeAiDate(src.start);
  const en = normalizeAiDate(src.end);
  const tickets = Array.isArray(src.tickets)
    ? src.tickets.map(t => ({
        label: String(t?.label || "Tarifa").slice(0, 40),
        qty: Math.max(1, parseInt(t?.qty, 10) || 1),
        unitPrice: parseAiNumber(t?.unitPrice ?? t?.price ?? 0)
      })).filter(t => t.unitPrice > 0)
    : [];
  const startTimeRaw = String(src.startTime || st.time || "").trim().slice(0, 5);
  return {
    type: normalizeAiType(src.type),
    name: String(src.name || src.title || "").trim(),
    start: st.iso,
    end: en.iso,
    startTime: /^\d{2}:\d{2}$/.test(startTimeRaw) ? startTimeRaw : "",
    from: String(src.from || src.origin || "").trim(),
    to: String(src.to || src.destination || "").trim(),
    airline: String(src.airline || src.carrier || src.company || "").trim(),
    km: parseAiNumber(src.km),
    drive: parseAiNumber(src.drive),
    extraCost: parseAiNumber(src.extraCost ?? src.cost ?? src.price),
    tickets,
    bookingRef: String(src.bookingRef || src.locator || src.pnr || "").trim(),
    qrPayload: String(src.qrPayload || src.barcode || "").trim(),
    qrFormat: String(src.qrFormat || "").trim(),
    notes: String(src.notes || src.description || "").trim()
  };
}

function setActAiBusy(busy, msg = "", kind = "") {
  const btns = ["#btnActAiUpload", "#btnActAiAudio", "#btnActAiText", "#btnActAiTextRun", "#btnSave"];
  btns.forEach(sel => {
    const el = $(sel);
    if (el) el.disabled = Boolean(busy);
  });
  const st = $("#actAiStatus");
  if (!st) return;
  if (!msg) {
    st.hidden = true;
    st.className = "modal-ai-status";
    st.innerHTML = "";
    return;
  }
  st.hidden = false;
  st.className = `modal-ai-status${kind ? " is-" + kind : ""}`;
  st.innerHTML = kind === "loading"
    ? `<span class="ai-spinner" aria-hidden="true"></span><span>${esc(msg)}</span>`
    : `<span>${esc(msg)}</span>`;
}

function flashAiFilledFields(selectors) {
  selectors.forEach(sel => {
    const el = $(sel);
    if (!el) return;
    el.classList.remove("ai-filled-flash");
    void el.offsetWidth;
    el.classList.add("ai-filled-flash");
    setTimeout(() => el.classList.remove("ai-filled-flash"), 1600);
  });
}

function stopActAiRecording(silent = false) {
  clearInterval(actAiRecTimer);
  actAiRecTimer = null;
  const btn = $("#btnActAiAudio");
  if (btn) btn.textContent = "Áudio";
  if (actAiRecorder && actAiRecorder.state === "recording") {
    if (silent) {
      actAiRecorder.onstop = () => {
        try { actAiRecorder.stream?.getTracks().forEach(t => t.stop()); } catch {}
      };
    }
    try { actAiRecorder.stop(); } catch {}
  }
}

async function detectBarcodeFromFile(fileOrBlob) {
  try {
    if (!fileOrBlob || !String(fileOrBlob.type || "").startsWith("image/")) return null;
    if (typeof window.BarcodeDetector !== "function" || typeof createImageBitmap !== "function") return null;
    const formats = ["qr_code", "aztec", "pdf417", "code_128"];
    const detector = new window.BarcodeDetector({ formats });
    const bmp = await createImageBitmap(fileOrBlob);
    try {
      const codes = await detector.detect(bmp);
      const hit = Array.isArray(codes) && codes.find(c => c && c.rawValue);
      if (hit) {
        return {
          rawValue: String(hit.rawValue).slice(0, 1200),
          format: String(hit.format || "qr_code")
        };
      }
    } finally {
      if (bmp && typeof bmp.close === "function") bmp.close();
    }
  } catch {}
  return null;
}

function applyExtractedActivityToForm(rawAct, detectedBarcode) {
  const act = normalizeExtractedActivity(rawAct);
  if (!act) return [];
  const touched = [];
  if (act.type && window.ACTIVITY_TYPES[act.type]) {
    $("#f-type").value = act.type;
    touched.push("#f-type");
  }
  const curType = $("#f-type").value;
  if (isTravelType(curType) && $("#f-diffArrival")) {
    $("#f-diffArrival").checked = Boolean(act.start && act.end && act.end !== act.start);
  }
  toggleTrip();
  if (act.name) {
    $("#f-name").value = act.name;
    touched.push("#f-name");
  } else if (act.from || act.to) {
    $("#f-name").value = `${getTypeInfo(curType).short} ${act.from || ""} - ${act.to || ""}`.trim();
    touched.push("#f-name");
  }
  if (act.start) { $("#f-start").value = act.start; touched.push("#f-start"); }
  if (act.end) {
    $("#f-end").value = act.end;
    touched.push("#f-end");
  } else if (isTravelType(curType) && act.start && !$("#f-diffArrival")?.checked) {
    $("#f-end").value = act.start;
  }
  syncTravelArrivalUI();

  if (act.tickets.length) {
    modalTickets = act.tickets;
    renderTicketRows();
    touched.push("#f-ticketsBox");
  } else if (act.extraCost > 0) {
    modalTickets = [{ label: curType === "Voo" ? "Passagem aérea" : (isTravelType(curType) ? "Passagem" : "IA"), qty: 1, unitPrice: act.extraCost }];
    renderTicketRows();
    touched.push("#f-ticketsBox");
  }

  if (curType === "Voo") {
    if (act.from) { $("#f-flightFrom").value = act.from; touched.push("#f-flightFrom"); }
    if (act.to) { $("#f-flightTo").value = act.to; touched.push("#f-flightTo"); }
    if (act.airline) { $("#f-airline").value = act.airline; touched.push("#f-airline"); }
    if (act.bookingRef) { $("#f-bookingRef").value = act.bookingRef; touched.push("#f-bookingRef"); }
  } else if (isTransitOrShip(curType)) {
    if (act.from) { $("#f-transitFrom").value = act.from; touched.push("#f-transitFrom"); }
    if (act.to) { $("#f-transitTo").value = act.to; touched.push("#f-transitTo"); }
    if (act.km > 0) { $("#f-transitKm").value = act.km; touched.push("#f-transitKm"); }
    if (act.drive > 0) { $("#f-transitDrive").value = hm(act.drive); touched.push("#f-transitDrive"); }
    if (act.airline) { $("#f-transitCarrier").value = act.airline; touched.push("#f-transitCarrier"); }
    if (act.bookingRef) { $("#f-transitRef").value = act.bookingRef; touched.push("#f-transitRef"); }
  } else if (curType === "Viagem") {
    if (act.from) { $("#f-from").value = act.from; touched.push("#f-from"); }
    if (act.to) { $("#f-to").value = act.to; touched.push("#f-to"); }
    if (act.km > 0) { $("#f-km").value = act.km; touched.push("#f-km"); }
    if (act.drive > 0) { $("#f-drive").value = hm(act.drive); touched.push("#f-drive"); }
  } else if (act.bookingRef) {
    $("#f-ticketRef").value = act.bookingRef;
    touched.push("#f-ticketRef");
  }

  modalStartTime = act.startTime || modalStartTime;
  const qrTxt = String(act.qrPayload || detectedBarcode?.rawValue || "").trim();
  if (qrTxt) {
    modalQrPayload = qrTxt.slice(0, 1200);
    modalQrFormat = String(act.qrFormat || detectedBarcode?.format || "qr_code");
  }
  renderModalQrBadge();

  if (act.notes) { $("#f-notes").value = act.notes; touched.push("#f-notes"); }
  updateModalPreview();
  prefetchModalWalletPass();
  flashAiFilledFields(touched);
  return touched;
}

function fileToBase64Obj(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => {
      const rawUrl = String(fr.result || "");
      const idx = rawUrl.indexOf("base64,");
      const cleanBase64 = idx !== -1 ? rawUrl.slice(idx + 7).replace(/\s+/g, "") : rawUrl;
      let cleanMime = String(file.type || "image/jpeg").split(";")[0].trim().toLowerCase();
      if (cleanMime === "audio/x-m4a") cleanMime = "audio/mp4";
      resolve({ fileName: file.name, mimeType: cleanMime || "application/octet-stream", dataBase64: cleanBase64 });
    };
    fr.onerror = () => reject(new Error("Erro ao ler arquivo."));
    fr.readAsDataURL(file);
  });
}

async function runActAiAnalyze({ prompt, media = [], detectedBarcode = null, loadingMsg = "Gemini IA analisando e preenchendo..." }) {
  setActAiBusy(true, loadingMsg, "loading");
  try {
    const act = await window.FeriasApi.aiAnalyzeActivity({
      prompt,
      baseDate: fmtISO(new Date()),
      media,
      detectedBarcode
    });
    const touched = applyExtractedActivityToForm(act, detectedBarcode);
    setActAiBusy(false);
    if (!touched.length) {
      setActAiBusy(false, "Não foi possível identificar os campos desta entrada. Tente outra foto ou texto.", "error");
      return;
    }
    const qrNote = detectedBarcode || (act && act.qrPayload) ? " + QR Code" : "";
    setActAiBusy(false, `Cartão preenchido automaticamente (${touched.length} campo(s)${qrNote})! Confira abaixo e salve quando quiser.`, "ok");
    if ($("#actAiTextRow")) $("#actAiTextRow").hidden = true;
  } catch (err) {
    setActAiBusy(false);
    const msg = String(err.message).includes("GEMINI_NOT_CONFIGURED")
      ? "Configure sua Gemini API Key em Parâmetros ou Planejar com IA."
      : (err.message || "Falha ao analisar com Gemini IA.");
    setActAiBusy(false, "" + msg, "error");
  }
}

$("#btnActAiUpload").onclick = () => $("#actAiFile").click();
$("#actAiFile").onchange = async e => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    setActAiBusy(true, `Lendo "${f.name}" com Gemini IA...`, "loading");
    const [m, detectedBarcode] = await Promise.all([fileToBase64Obj(f), detectBarcodeFromFile(f)]);
    await runActAiAnalyze({
      prompt: "Extraia todos os dados completos deste bilhete/passagem/reserva/áudio/documento (tipo, título, trecho, datas saída/chegada, cia/voo/navio, localizador, valor e QR Code).",
      media: [m],
      detectedBarcode,
      loadingMsg: `Preenchendo cartão a partir de "${f.name}"...`
    });
  } catch (err) {
    setActAiBusy(false, "" + (err.message || err), "error");
  } finally {
    e.target.value = "";
  }
};

function pickSupportedAudioMime() {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4;codecs=mp4a.40.2",
    "audio/mp4",
    "audio/ogg;codecs=opus",
    "audio/ogg"
  ];
  return candidates.find(m => MediaRecorder.isTypeSupported(m)) || "";
}

$("#btnActAiAudio").onclick = async () => {
  const btn = $("#btnActAiAudio");
  if (actAiRecorder && actAiRecorder.state === "recording") {
    stopActAiRecording(false);
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    setActAiBusy(false, "Microfone indisponível neste navegador. Use Ler Imagem / Ticket (aceita áudio gravado) ou Descrever.", "error");
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    actAiChunks = [];
    const prefMime = pickSupportedAudioMime();
    actAiRecorder = window.MyPlanRecGuard?.makeRecorder ? window.MyPlanRecGuard.makeRecorder(stream, prefMime) : (prefMime ? new MediaRecorder(stream, { mimeType: prefMime }) : new MediaRecorder(stream));
    actAiRecorder.ondataavailable = ev => { if (ev.data.size > 0) actAiChunks.push(ev.data); };
    actAiRecorder.onstop = async () => {
      try { stream.getTracks().forEach(t => t.stop()); } catch {}
      clearInterval(actAiRecTimer);
      btn.textContent = "Áudio";
      const cleanMime = String(actAiRecorder.mimeType || prefMime || "audio/webm").split(";")[0].trim() || "audio/webm";
      const ext = cleanMime.includes("mp4") ? "m4a" : cleanMime.includes("ogg") ? "ogg" : "webm";
      const blob = new Blob(actAiChunks, { type: cleanMime });
      if (!blob.size || blob.size < 400) {
        setActAiBusy(false, "Áudio muito curto ou mudo. Verifique o microfone.", "error");
        return;
      }
      const fileObj = await fileToBase64Obj(new File([blob], `atividade_${Date.now()}.${ext}`, { type: cleanMime }));
      await runActAiAnalyze({
        prompt: "Transcreva fielmente este áudio em português e extraia apenas os campos mencionados da atividade/passagem/viagem.",
        media: [fileObj],
        loadingMsg: "Transcrevendo áudio e preenchendo cartão..."
      });
    };
    actAiRecorder.start(1000);
    window.MyPlanRecGuard?.attach(actAiRecorder, stream, { source: "card-ai", autoDone: true });
    actAiRecSec = 0;
    btn.textContent = "Parar 0:00";
    setActAiBusy(false, "Gravando áudio... fale sua atividade/viagem e toque em Parar para preencher automaticamente.", "loading");
    clearInterval(actAiRecTimer);
    actAiRecTimer = setInterval(() => {
      actAiRecSec++;
      const m = Math.floor(actAiRecSec / 60), s = actAiRecSec % 60;
      btn.textContent = `Parar ${m}:${String(s).padStart(2, "0")}`;
    }, 1000);
  } catch (err) {
    setActAiBusy(false, "Permissão de microfone negada ou indisponível: " + (err.message || err), "error");
  }
};

$("#btnActAiText").onclick = () => {
  const row = $("#actAiTextRow");
  if (!row) return;
  row.hidden = !row.hidden;
  if (!row.hidden && $("#actAiTextInput")) $("#actAiTextInput").focus();
};

const runInlineTextFill = async () => {
  const txt = ($("#actAiTextInput")?.value || "").trim();
  if (!txt) {
    setActAiBusy(false, "Digite uma descrição rápida acima (ex: Voo LATAM Brasília para Maceió dia 15/01/2027 R$ 1.850).", "error");
    return;
  }
  await runActAiAnalyze({ prompt: txt, media: [], loadingMsg: "Extraindo informações com Gemini IA..." });
};
if ($("#btnActAiTextRun")) $("#btnActAiTextRun").onclick = runInlineTextFill;
if ($("#actAiTextInput")) {
  $("#actAiTextInput").addEventListener("keydown", e => {
    if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      runInlineTextFill();
    }
  });
}
if ($("#modal")) {
  $("#modal").addEventListener("close", () => {
    stopActAiRecording(true);
    const dlg = $("#modal");
    if (dlg && dlg.open) return;
    if (!personalModalSaving) {
      personalPendingPromoteSubtask = null;
    }
    const pb = $("#actPromoteBanner");
    if (pb) { pb.hidden = true; pb.innerHTML = ""; }
  });
}

/* ---------- MODAL PLANEJAR COM IA (ÁUDIO TRANSCRITO + MÚLTIPLAS IMAGENS + DOCUMENTOS) ---------- */
let aiAttachedMedia = [];
let aiMediaRecorder = null;
let aiAudioChunks = [];
let aiRecordTimerInt = null;
let aiRecordSec = 0;
let aiAudioCtx = null;
let aiMicRaf = null;
let aiRecPeakRms = 0;
let aiAudioPreviewUrl = "";
let aiPendingAudioPromise = null;
let aiAudioStopResolve = null;

function stopAiMicMeter() {
  if (aiMicRaf) { cancelAnimationFrame(aiMicRaf); aiMicRaf = null; }
  if (aiAudioCtx) { try { aiAudioCtx.close(); } catch {} aiAudioCtx = null; }
  const meter = $("#aiMicMeter"), wrap = $("#aiMicMeterWrap");
  if (meter) meter.style.width = "0%";
  if (wrap) wrap.hidden = true;
}

function resetAiAudioUi() {
  stopAiMicMeter();
  if (aiAudioPreviewUrl) { try { URL.revokeObjectURL(aiAudioPreviewUrl); } catch {} aiAudioPreviewUrl = ""; }
  if ($("#aiAudioPreviewBox")) { $("#aiAudioPreviewBox").hidden = true; $("#aiAudioPreviewBox").innerHTML = ""; }
  if ($("#aiTranscriptBox")) { $("#aiTranscriptBox").hidden = true; $("#aiTranscriptBox").className = "ai-transcript-box"; $("#aiTranscriptBox").innerHTML = ""; }
  if ($("#aiRecordTimer")) $("#aiRecordTimer").hidden = true;
  if ($("#btnAiRecordAudio")) $("#btnAiRecordAudio").textContent = "Gravar Áudio";
  clearInterval(aiRecordTimerInt);
}

function renderAiMediaList() {
  const box = $("#aiMediaList");
  if (!box) return;
  if (!aiAttachedMedia.length) {
    box.innerHTML = `<div class="muted small">Nenhum áudio ou imagem anexado ainda.</div>`;
    return;
  }
  box.innerHTML = aiAttachedMedia.map((m, idx) => `
    <div class="attach-item">
      <span>${m.mimeType.startsWith("audio/") ? "" : ""} <b>${esc(m.fileName)}</b> <small class="muted">(${esc(m.mimeType)})</small></span>
      <button type="button" class="icon-btn" data-aimdel="${idx}" title="Remover"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='3 6 5 6 21 6'/><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/><path d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/></svg></button>
    </div>`).join("");
  box.querySelectorAll("[data-aimdel]").forEach(b => {
    b.onclick = () => { aiAttachedMedia.splice(parseInt(b.dataset.aimdel, 10), 1); renderAiMediaList(); };
  });
}

function openAiPlanModal() {
  aiAttachedMedia = [];
  aiPendingAudioPromise = null;
  resetAiAudioUi();
  $("#aiPromptText").value = "";
  $("#aiPlanStatus").innerHTML = "";
  const isPro = appMode === "professional";
  const modal = $("#aiPlanModal");
  const h2 = modal?.querySelector(".modal-head h2");
  const desc = modal?.querySelector(".ai-plan-body > p");
  const runBtn = $("#btnRunAiPlan");
  if (h2) h2.textContent = isPro ? "Estruturar Projeto Profissional com IA (Gemini)" : "Planejar Viagem com IA (Gemini)";
  if (desc) desc.textContent = isPro
    ? "Fale por áudio (com transcrição automática na tela para conferência), envie prints de e-mails/propostas ou descreva seu projeto."
    : "Fale por áudio (com transcrição automática na tela para você confirmar), envie fotos de voos/ingressos/carro ou descreva sua viagem.";
  if ($("#aiPromptText")) {
    $("#aiPromptText").placeholder = isPro
      ? "Ex: Projeto Lançamento E-commerce em dezembro: kickoff dia 03, desenvolvimento até dia 18, viagem para SP dias 10 e 11, recebimento R$ 12.000 dia 20..."
      : "Ex: Vou viajar de 10 a 20 de julho de 2027 com 4 pessoas de Brasília para Gramado usando um Haval H6 PHEV, depois pego voo para Porto Alegre e vou ao Beto Carrero...";
  }
  if (runBtn) runBtn.textContent = isPro ? "Criar Projeto com IA" : "Criar Viagem com IA";
  const caps = window.FeriasApi.getServerCaps ? window.FeriasApi.getServerCaps() : { hasGemini: false };
  $("#aiKeyInlineBox").hidden = caps.hasGemini;
  renderAiMediaList();
  modal.showModal();
}

$("#btnAiPlan").onclick = $("#btnMenuAiPlan").onclick = openAiPlanModal;
$("#btnCloseAiPlan").onclick = $("#btnCancelAiPlan").onclick = () => {
  if (aiMediaRecorder && aiMediaRecorder.state === "recording") {
    try { aiMediaRecorder.stop(); } catch {}
  }
  resetAiAudioUi();
  $("#aiPlanModal").close();
};

$("#btnSaveInlineGemini").onclick = async () => {
  const val = $("#aiInlineKeyInput").value.trim();
  if (!val) return toast("Cole sua Gemini API Key.");
  try {
    await window.FeriasApi.saveIntegrations({ geminiKey: val });
    $("#aiInlineKeyInput").value = "";
    $("#aiKeyInlineBox").hidden = true;
    renderParams();
    toast("Gemini IA ativada em todo o aplicativo!");
  } catch (err) {
    toast("" + (err.message || err));
  }
};

$("#btnAiUploadMedia").onclick = () => $("#aiMediaInput").click();
$("#aiMediaInput").onchange = async e => {
  for (const f of [...e.target.files]) {
    try {
      const obj = await fileToBase64Obj(f);
      const bc = await detectBarcodeFromFile(f);
      if (bc) obj.detectedBarcode = bc;
      aiAttachedMedia.push(obj);
    } catch {}
  }
  renderAiMediaList();
  e.target.value = "";
};

$("#btnAiRecordAudio").onclick = async () => {
  const btn = $("#btnAiRecordAudio");
  const timerEl = $("#aiRecordTimer");
  if (aiMediaRecorder && aiMediaRecorder.state === "recording") {
    aiMediaRecorder.stop();
    btn.textContent = "Gravar Áudio";
    clearInterval(aiRecordTimerInt);
    timerEl.hidden = true;
    stopAiMicMeter();
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    return toast("Seu navegador não liberou gravação de microfone aqui. Use Anexar Áudio ou descreva em texto.");
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    aiAudioChunks = [];
    aiRecPeakRms = 0;

    // Medidor ao vivo de volume do microfone para garantir captação real
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) {
        aiAudioCtx = new Ctx();
        const src = aiAudioCtx.createMediaStreamSource(stream);
        const analyser = aiAudioCtx.createAnalyser();
        analyser.fftSize = 512;
        src.connect(analyser);
        const dataArr = new Uint8Array(analyser.fftSize);
        if ($("#aiMicMeterWrap")) $("#aiMicMeterWrap").hidden = false;
        const tickMeter = () => {
          analyser.getByteTimeDomainData(dataArr);
          let sum = 0;
          for (let i = 0; i < dataArr.length; i++) {
            const v = (dataArr[i] - 128) / 128;
            sum += v * v;
          }
          const rms = Math.sqrt(sum / dataArr.length);
          if (rms > aiRecPeakRms) aiRecPeakRms = rms;
          const pct = Math.min(100, Math.round(rms * 450));
          if ($("#aiMicMeter")) $("#aiMicMeter").style.width = `${pct}%`;
          aiMicRaf = requestAnimationFrame(tickMeter);
        };
        tickMeter();
      }
    } catch {}

    const prefMime = pickSupportedAudioMime();
    aiMediaRecorder = window.MyPlanRecGuard?.makeRecorder ? window.MyPlanRecGuard.makeRecorder(stream, prefMime) : (prefMime ? new MediaRecorder(stream, { mimeType: prefMime }) : new MediaRecorder(stream));
    aiMediaRecorder.ondataavailable = ev => { if (ev.data.size > 0) aiAudioChunks.push(ev.data); };
    aiPendingAudioPromise = new Promise(resolve => { aiAudioStopResolve = resolve; });

    aiMediaRecorder.onstop = async () => {
      try { stream.getTracks().forEach(t => t.stop()); } catch {}
      clearInterval(aiRecordTimerInt);
      stopAiMicMeter();
      timerEl.hidden = true;
      btn.textContent = "Gravar Áudio";

      const cleanMime = String(aiMediaRecorder.mimeType || prefMime || "audio/webm").split(";")[0].trim() || "audio/webm";
      const ext = cleanMime.includes("mp4") ? "m4a" : cleanMime.includes("ogg") ? "ogg" : "webm";
      const blob = new Blob(aiAudioChunks, { type: cleanMime });

      if (aiAudioPreviewUrl) { try { URL.revokeObjectURL(aiAudioPreviewUrl); } catch {} }
      aiAudioPreviewUrl = URL.createObjectURL(blob);
      const prevBox = $("#aiAudioPreviewBox");
      if (prevBox) {
        prevBox.hidden = false;
        prevBox.innerHTML = `<audio controls src="${aiAudioPreviewUrl}"></audio>`;
      }

      const trBox = $("#aiTranscriptBox");
      if (blob.size < 800 || aiRecPeakRms < 0.002) {
        if (trBox) {
          trBox.hidden = false;
          trBox.className = "ai-transcript-box is-warn";
          trBox.innerHTML = `<b>Nenhum som detectado no microfone!</b> Confira nas permissões/configurações se o microfone correto está ativo e tente gravar novamente.`;
        }
        toast("Áudio silencioso — verifique seu microfone.");
        aiAudioStopResolve?.({ ok: false });
        return;
      }

      const fileObj = await fileToBase64Obj(new File([blob], `planejamento_${Date.now()}.${ext}`, { type: cleanMime }));
      if (trBox) {
        trBox.hidden = false;
        trBox.className = "ai-transcript-box";
        trBox.innerHTML = `<b>Transcrevendo o que você falou...</b> aguarde 1–2s para confirmar o texto captado.`;
      }

      try {
        const res = await window.FeriasApi.aiTranscribeAudio(fileObj, "pt-BR");
        if (res && res.audible && res.transcript) {
          aiAttachedMedia.push(fileObj);
          renderAiMediaList();
          const cur = $("#aiPromptText").value.trim();
          $("#aiPromptText").value = cur ? `${cur}\n${res.transcript}` : res.transcript;
          if (trBox) {
            trBox.className = "ai-transcript-box";
            trBox.innerHTML = `<b>Transcrição confirmada do seu áudio</b> (inserida no campo abaixo — pode editar se quiser):<br><i>"${esc(res.transcript)}"</i>`;
          }
          toast("Áudio transcrito com sucesso!");
          aiAudioStopResolve?.({ ok: true, transcript: res.transcript });
        } else {
          if (trBox) {
            trBox.className = "ai-transcript-box is-warn";
            trBox.innerHTML = `<b>Não foi possível entender fala no áudio:</b> ${esc(res?.warning || "áudio mudo ou baixo demais.")} Reproduza acima para conferir e grave novamente.`;
          }
          aiAudioStopResolve?.({ ok: false });
        }
      } catch (err) {
        const isNoKey = String(err.message).includes("GEMINI_NOT_CONFIGURED");
        aiAttachedMedia.push(fileObj);
        renderAiMediaList();
        if (trBox) {
          trBox.className = "ai-transcript-box is-warn";
          trBox.innerHTML = isNoKey
            ? `<b>Áudio gravado!</b> Ative sua Gemini API Key acima para transcrever e gerar automaticamente.`
            : `Áudio gravado e anexado, mas a transcrição falhou (${esc(err.message)}).`;
        }
        aiAudioStopResolve?.({ ok: false });
      }
    };

    aiMediaRecorder.start(1000);
    window.MyPlanRecGuard?.attach(aiMediaRecorder, stream, { source: "plan-ai", autoDone: true });
    aiRecordSec = 0;
    timerEl.textContent = "● Gravando 0:00";
    timerEl.hidden = false;
    btn.textContent = "Parar e Transcrever";
    clearInterval(aiRecordTimerInt);
    aiRecordTimerInt = setInterval(() => {
      aiRecordSec++;
      const m = Math.floor(aiRecordSec / 60), s = aiRecordSec % 60;
      timerEl.textContent = `● Gravando ${m}:${String(s).padStart(2, "0")}`;
    }, 1000);
  } catch (err) {
    stopAiMicMeter();
    toast("Permissão de microfone negada ou indisponível: " + (err.message || err));
  }
};

function buildFallbackOfflineTripPlan(promptText) {
  const today = fmtISO(new Date());
  const dMatch = [...promptText.matchAll(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/g)];
  const toIsoMatch = m => {
    const dd = m[1].padStart(2, "0"), mm = m[2].padStart(2, "0");
    let yy = m[3] || String(new Date().getFullYear());
    if (yy.length === 2) yy = "20" + yy;
    return `${yy}-${mm}-${dd}`;
  };
  const start = dMatch[0] ? toIsoMatch(dMatch[0]) : today;
  const end = dMatch[1] ? toIsoMatch(dMatch[1]) : start;
  let veh = clone(state.vehicle);
  if (window.FeriasVehicles) {
    for (const v of window.FeriasVehicles.CATALOG) {
      if (promptText.toLowerCase().includes(v.name.split(" ").slice(0, 2).join(" ").toLowerCase())) {
        veh = { ...veh, ...v };
        break;
      }
    }
  }
  const hasFlight = /\b(voo|aviao|avião|aerea|aérea|passagem)\b/i.test(promptText);
  return {
    tripName: promptText.split(/[.,\n]/)[0].trim().slice(0, 46) || "Férias Planejadas",
    vehicle: veh,
    params: { travelers: 2, lodgingPerNight: 0, dailyFoodPerPerson: 0 },
    activities: [
      {
        type: hasFlight ? "Voo" : "Período",
        name: promptText.slice(0, 50) || "Roteiro principal",
        start,
        end,
        extraCost: 0,
        notes: promptText
      }
    ],
    checklist: [
      { cat: "Documentos", item: "Conferir reservas, documentos e ingressos", prio: "Alta", notes: "" }
    ]
  };
}

$("#btnRunAiPlan").onclick = async () => {
  if (aiMediaRecorder && aiMediaRecorder.state === "recording") {
    try { aiMediaRecorder.stop(); } catch {}
  }
  if (aiPendingAudioPromise) {
    $("#aiPlanStatus").innerHTML = `<span><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='12' r='10'/><polyline points='12 6 12 12 16 14'/></svg> Finalizando transcrição do áudio gravado...</span>`;
    await aiPendingAudioPromise;
    aiPendingAudioPromise = null;
  }
  const promptText = $("#aiPromptText").value.trim();
  if (!promptText && !aiAttachedMedia.length) {
    return toast("Grave um áudio audível, anexe imagens/documentos ou escreva seu planejamento.");
  }
  const st = $("#aiPlanStatus");
  const btn = $("#btnRunAiPlan");
  btn.disabled = true;
  st.innerHTML = `<span><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='12' r='10'/><polyline points='12 6 12 12 16 14'/></svg> Gemini IA analisando áudios, imagens e roteiro...</span>`;
  let plan = null;
  try {
    const bcNotes = aiAttachedMedia
      .filter(m => m?.detectedBarcode?.rawValue)
      .map(m => `${m.fileName} (${m.detectedBarcode.format}): ${m.detectedBarcode.rawValue}`)
      .join(" | ");
    const fullPrompt = bcNotes ? `${promptText}\n[QR/Códigos lidos dos anexos: ${bcNotes}]`.trim() : promptText;
    plan = await window.FeriasApi.aiPlanTrip({
      mode: appMode,
      prompt: fullPrompt,
      baseDate: fmtISO(new Date()),
      baseVehicle: appMode === "professional" ? undefined : state.vehicle,
      media: aiAttachedMedia
    });
  } catch (err) {
    if (String(err.message).includes("GEMINI_NOT_CONFIGURED") && promptText && !aiAttachedMedia.length && appMode !== "professional") {
      plan = buildFallbackOfflineTripPlan(promptText);
    } else {
      st.innerHTML = `<span class="auth-error">${esc(err.message === "GEMINI_NOT_CONFIGURED" ? "Ative sua Gemini API Key acima para processar áudio e imagens." : err.message)}</span>`;
      btn.disabled = false;
      return;
    }
  }

  try {
    if (appMode === "professional" && window.MyPlanPro) {
      const projTitle = plan.tripName || "Novo Projeto (IA)";
      const proData = window.MyPlanPro.migrateProState({
        mode: "professional",
        title: projTitle,
        params: plan.params || {},
        activities: Array.isArray(plan.activities) ? plan.activities : [],
        checklist: Array.isArray(plan.checklist) ? plan.checklist : []
      });
      const created = await window.FeriasApi.createTrip(projTitle, proData, "", "professional");
      $("#aiPlanModal").close();
      await refreshTripsAndLoad(created.id);
      toast(`Projeto "${projTitle}" criado com ${proData.activities.length} cartão(ões)!`);
      return;
    }
    const tripTitle = plan.tripName || "Nova Viagem (IA)";
    const baseData = window.createBlankTripData(tripTitle, plan.vehicle || state.vehicle);
    if (plan.params) Object.assign(baseData.params, plan.params);
    const firstImgQr = aiAttachedMedia.find(m => m?.detectedBarcode?.rawValue)?.detectedBarcode || null;
    if (Array.isArray(plan.activities)) {
      baseData.activities = plan.activities.map((a, idx) => ({
        id: uid(),
        type: window.ACTIVITY_TYPES[a.type] ? a.type : "Outro",
        name: String(a.name || "Atividade"),
        start: /^\d{4}-\d{2}-\d{2}$/.test(a.start) ? a.start : fmtISO(new Date()),
        end: /^\d{4}-\d{2}-\d{2}$/.test(a.end) ? a.end : (/^\d{4}-\d{2}-\d{2}$/.test(a.start) ? a.start : fmtISO(new Date())),
        ...(a.startTime ? { startTime: String(a.startTime).slice(0, 5) } : {}),
        from: a.from || "",
        to: a.to || "",
        ...(a.airline ? { airline: String(a.airline) } : {}),
        km: Number(a.km) || 0,
        drive: Number(a.drive) || 0,
        stops: a.type === "Viagem" && a.drive ? computeAutoStops(Number(a.drive)).stops : 0,
        stopTime: a.type === "Viagem" && a.drive ? computeAutoStops(Number(a.drive)).stopTime : 0,
        toll: Number(a.toll) || 0,
        charges: a.type === "Viagem" ? 1 : undefined,
        extraCost: Number(a.extraCost) || 0,
        bookingRef: a.bookingRef || "",
        ...((a.qrPayload || (idx === 0 && firstImgQr?.rawValue))
          ? {
              qrPayload: String(a.qrPayload || firstImgQr?.rawValue).slice(0, 1200),
              qrFormat: String(a.qrFormat || firstImgQr?.format || "qr_code")
            }
          : {}),
        notes: a.notes || "",
        attachments: []
      }));
    }
    if (Array.isArray(plan.checklist)) {
      baseData.checklist = plan.checklist.map(c => ({
        id: uid(),
        cat: c.cat || "Geral",
        item: c.item || "Verificar item",
        prio: ["Alta", "Média", "Baixa"].includes(c.prio) ? c.prio : "Média",
        status: "Pendente",
        notes: c.notes || ""
      }));
    }
    const created = await window.FeriasApi.createTrip(tripTitle, baseData, window.FeriasMaps.getKey());
    $("#aiPlanModal").close();
    await refreshTripsAndLoad(created.id);
    toast(`Viagem "${tripTitle}" criada com ${baseData.activities.length} atividade(s)!`);
  } catch (err) {
    st.innerHTML = `<span class="auth-error">${esc(err.message || err)}</span>`;
  } finally {
    btn.disabled = false;
  }
};

/* ---------- MODAL IMPORTAR CALENDÁRIO POR IMAGEM (IA MY PLAN — PRÉVIA + DESTINO) ---------- */
let impCalFiles = [];
let impCalEvents = [];

function getImpCalTargetMode() {
  const dm = $("#impCalDestMode")?.value || "new";
  if (dm === "new") return $("#impCalNewMode")?.value === "professional" ? "professional" : "personal";
  const chosenId = $("#impCalExistingSelect")?.value || "";
  const allRefs = [...(tripsCache.ownTrips || []), ...(tripsCache.sharedTrips || [])];
  const ref = allRefs.find(t => t.id === chosenId) || loadedTripsMap.get(chosenId) || activeTrip;
  return getTripMode(ref);
}

function populateImpCalExistingCalendars() {
  const sel = $("#impCalExistingSelect");
  if (!sel) return;
  const allOwn = (tripsCache.ownTrips || []);
  const allShared = (tripsCache.sharedTrips || []).filter(t => t.role !== "viewer");
  let html = "";
  if (allOwn.length) {
    html += `<optgroup label="Meus Calendários">`;
    allOwn.forEach(t => {
      const m = getTripMode(t) === "professional" ? "Pro" : "Pessoal";
      html += `<option value="${esc(t.id)}">[${m}] ${esc(t.name)}</option>`;
    });
    html += `</optgroup>`;
  }
  if (allShared.length) {
    html += `<optgroup label="Compartilhados comigo (Editor)">`;
    allShared.forEach(t => {
      const m = getTripMode(t) === "professional" ? "Pro" : "Pessoal";
      html += `<option value="${esc(t.id)}">[${m}] ${esc(t.name)} (${esc(t.ownerName || "")})</option>`;
    });
    html += `</optgroup>`;
  }
  if (!html && activeTrip) {
    html = `<option value="${esc(activeTrip.id)}">${esc(state.title || activeTrip.name)}</option>`;
  }
  sel.innerHTML = html;
  if (activeTrip && [...sel.options].some(o => o.value === activeTrip.id)) sel.value = activeTrip.id;
}

function syncImpCalDestUI() {
  const isNew = ($("#impCalDestMode")?.value || "new") === "new";
  if ($("#impCalNewNameWrap")) $("#impCalNewNameWrap").hidden = !isNew;
  if ($("#impCalNewModeWrap")) $("#impCalNewModeWrap").hidden = !isNew;
  if ($("#impCalExistingWrap")) $("#impCalExistingWrap").hidden = isNew;
  renderImpCalPreviewList();
}

function renderImpCalThumbs() {
  const box = $("#impCalThumbs");
  if (!box) return;
  if (!impCalFiles.length) {
    box.innerHTML = `<span class="muted small">Nenhuma imagem adicionada ainda. Aceita prints de Excel, PDFs, calendários mensais e agendas.</span>`;
    return;
  }
  box.innerHTML = impCalFiles.map((f, idx) => `
    <div class="imp-cal-thumb">
      ${f.mimeType.startsWith("image/") ? `<img src="data:${esc(f.mimeType)};base64,${f.dataBase64}" alt="">` : "<span><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z'/><polyline points='14 2 14 8 20 8'/><line x1='16' y1='13' x2='8' y2='13'/><line x1='16' y1='17' x2='8' y2='17'/></svg></span>"}
      <span>${esc(f.fileName)}</span>
      <button type="button" class="icon-btn" data-icdel="${idx}" title="Remover"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
    </div>`).join("");
  box.querySelectorAll("[data-icdel]").forEach(b => {
    b.onclick = () => { impCalFiles.splice(parseInt(b.dataset.icdel, 10), 1); renderImpCalThumbs(); };
  });
}

function updateImpCalSelectedCount() {
  const cnt = impCalEvents.filter(e => e._checked !== false).length;
  if ($("#impCalSelCount")) $("#impCalSelCount").textContent = String(cnt);
}

function renderImpCalPreviewList() {
  const list = $("#impCalPreviewList");
  if (!list) return;
  const targetMode = getImpCalTargetMode();
  const typesDict = targetMode === "professional"
    ? (window.MyPlanPro?.getAllProTypes?.() || window.PRO_ACTIVITY_TYPES || window.ACTIVITY_TYPES)
    : (window.ACTIVITY_TYPES || {});
  const typeOpts = Object.values(typesDict);
  const fallbackType = targetMode === "professional" ? "Outro" : "Evento";

  list.innerHTML = impCalEvents.map((ev, i) => {
    const rawMapped = targetMode === "professional" ? (window.PRO_LEGACY_TYPE_MAP?.[ev.type] || ev.type) : ev.type;
    const mappedType = typesDict[rawMapped] ? rawMapped : fallbackType;
    ev.type = mappedType;
    const typeSelect = typeOpts.map(t => {
      const optTxt = t.iconHtml ? t.short : `${t.icon} ${t.short}`;
      return `<option value="${esc(t.id)}"${t.id === mappedType ? " selected" : ""}>${esc(optTxt)}</option>`;
    }).join("");
    return `<div class="imp-cal-ev-row" data-icrow="${i}">
      <input type="checkbox" data-icchk="${i}" ${ev._checked !== false ? "checked" : ""} aria-label="Selecionar evento">
      <div class="imp-cal-ev-dates">
        <input type="date" data-icstart="${i}" value="${esc(ev.start)}" style="width:100%;font-size:0.74rem;background:var(--bg2);border:1px solid var(--border);border-radius:6px;padding:3px 5px;color:var(--text-strong)">
        ${ev.startTime ? `<div class="muted" style="font-size:0.68rem;margin-top:2px"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='12' r='10'/><polyline points='12 6 12 12 16 14'/></svg> ${esc(ev.startTime)}</div>` : ""}
      </div>
      <div style="min-width:0;display:grid;gap:3px">
        <input type="text" data-icname="${i}" value="${esc(ev.name)}" style="width:100%;font-size:0.8rem;font-weight:600;background:var(--bg2);border:1px solid var(--border);border-radius:6px;padding:4px 7px;color:var(--text-strong)">
        <div class="muted" style="font-size:0.71rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${ev.end && ev.end !== ev.start ? `Até ${fmtBR(ev.end)} · ` : ""}${ev.amount > 0 ? `${ev.finDirection === "income" ? "+" : ""}${money(ev.amount)} · ` : ""}${esc(ev.notes || ev.location || "")}</div>
      </div>
      <select data-ictype="${i}" style="font-size:0.75rem;background:var(--bg2);border:1px solid var(--border);border-radius:6px;padding:4px 6px;color:var(--text-strong)">${typeSelect}</select>
    </div>`;
  }).join("") || `<p class="muted small">Nenhum evento identificado nas imagens.</p>`;

  list.querySelectorAll("[data-icchk]").forEach(cb => {
    cb.onchange = () => { impCalEvents[+cb.dataset.icchk]._checked = cb.checked; updateImpCalSelectedCount(); };
  });
  list.querySelectorAll("[data-icstart]").forEach(inp => {
    inp.onchange = () => {
      const ev = impCalEvents[+inp.dataset.icstart];
      if (inp.value) { ev.start = inp.value; if (!ev.end || ev.end < ev.start) ev.end = ev.start; }
    };
  });
  list.querySelectorAll("[data-icname]").forEach(inp => {
    inp.oninput = () => { impCalEvents[+inp.dataset.icname].name = inp.value; };
  });
  list.querySelectorAll("[data-ictype]").forEach(sel => {
    sel.onchange = () => { impCalEvents[+sel.dataset.ictype].type = sel.value; };
  });
  updateImpCalSelectedCount();
}

async function appendImpCalFiles(fileList) {
  for (const f of [...(fileList || [])]) {
    if (impCalFiles.length >= 10) { toast("Máximo de 10 imagens por importação."); break; }
    try {
      const obj = await fileToBase64Obj(f);
      impCalFiles.push(obj);
    } catch {}
  }
  renderImpCalThumbs();
}

function openImportCalModal() {
  impCalFiles = [];
  impCalEvents = [];
  if ($("#impCalHint")) $("#impCalHint").value = "";
  if ($("#impCalStatus")) $("#impCalStatus").innerHTML = "";
  if ($("#impCalPreviewWrap")) $("#impCalPreviewWrap").hidden = true;
  if ($("#btnImpCalConfirm")) $("#btnImpCalConfirm").hidden = true;
  if ($("#impCalDestMode")) $("#impCalDestMode").value = "new";
  if ($("#impCalNewMode")) $("#impCalNewMode").value = appMode;
  populateImpCalExistingCalendars();
  syncImpCalDestUI();
  renderImpCalThumbs();
  $("#aiImportCalModal")?.showModal();
}

if ($("#btnMenuImportCalImg")) $("#btnMenuImportCalImg").onclick = openImportCalModal;
if ($("#btnCloseImportCal")) $("#btnCloseImportCal").onclick = () => $("#aiImportCalModal").close();
if ($("#btnCancelImportCal")) $("#btnCancelImportCal").onclick = () => $("#aiImportCalModal").close();
if ($("#btnImpCalPick")) $("#btnImpCalPick").onclick = () => $("#impCalFileInput").click();
if ($("#impCalFileInput")) {
  $("#impCalFileInput").onchange = async e => {
    await appendImpCalFiles(e.target.files);
    e.target.value = "";
  };
}
if ($("#impCalDropzone")) {
  const dz = $("#impCalDropzone");
  dz.ondragover = e => { e.preventDefault(); dz.classList.add("dragover"); };
  dz.ondragleave = () => dz.classList.remove("dragover");
  dz.ondrop = async e => {
    e.preventDefault();
    dz.classList.remove("dragover");
    await appendImpCalFiles(e.dataTransfer?.files);
  };
}
document.addEventListener("paste", async e => {
  if (!$("#aiImportCalModal")?.open) return;
  const files = [...(e.clipboardData?.files || [])];
  if (files.length) await appendImpCalFiles(files);
});
if ($("#impCalDestMode")) $("#impCalDestMode").onchange = syncImpCalDestUI;
if ($("#impCalNewMode")) $("#impCalNewMode").onchange = renderImpCalPreviewList;
if ($("#impCalExistingSelect")) $("#impCalExistingSelect").onchange = renderImpCalPreviewList;
if ($("#btnImpCalAll")) {
  $("#btnImpCalAll").onclick = () => { impCalEvents.forEach(e => { e._checked = true; }); renderImpCalPreviewList(); };
}
if ($("#btnImpCalNone")) {
  $("#btnImpCalNone").onclick = () => { impCalEvents.forEach(e => { e._checked = false; }); renderImpCalPreviewList(); };
}

if ($("#btnImpCalAnalyze")) {
  $("#btnImpCalAnalyze").onclick = async () => {
    if (!impCalFiles.length) return toast("Envie ao menos 1 imagem ou PDF de calendário primeiro.");
    const st = $("#impCalStatus");
    const btn = $("#btnImpCalAnalyze");
    btn.disabled = true;
    st.innerHTML = `<span><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='12' r='10'/><polyline points='12 6 12 12 16 14'/></svg> Ziza IA analisando ${impCalFiles.length} imagem(ns) e extraindo datas e eventos...</span>`;
    try {
      const res = await window.FeriasApi.aiImportCalendar({
        mode: appMode,
        baseDate: fmtISO(new Date()),
        hint: ($("#impCalHint")?.value || "").trim(),
        media: impCalFiles
      });
      impCalEvents = (res?.events || []).map(ev => ({ ...ev, _checked: true }));
      if ($("#impCalNewName") && res?.suggestedName) $("#impCalNewName").value = res.suggestedName;
      if ($("#impCalSummaryBanner")) {
        $("#impCalSummaryBanner").innerHTML = `<b>${esc(res?.summary || `${impCalEvents.length} eventos identificados`)}</b>${res?.detectedPeriod ? ` · ${esc(res.detectedPeriod)}` : ""}`;
      }
      if ($("#impCalWarnings")) {
        if (Array.isArray(res?.warnings) && res.warnings.length) {
          $("#impCalWarnings").hidden = false;
          $("#impCalWarnings").textContent = "Observações da leitura: " + res.warnings.join(" · ");
        } else {
          $("#impCalWarnings").hidden = true;
        }
      }
      $("#impCalPreviewWrap").hidden = false;
      $("#btnImpCalConfirm").hidden = impCalEvents.length === 0;
      st.innerHTML = "";
      populateImpCalExistingCalendars();
      renderImpCalPreviewList();
    } catch (err) {
      const msg = String(err.message).includes("GEMINI_NOT_CONFIGURED")
        ? "Configure sua Gemini API Key em Parâmetros ou Planejar com IA para importar calendários por imagem."
        : (err.message || "Falha ao analisar imagens.");
      st.innerHTML = `<span class="auth-error">${esc(msg)}</span>`;
    } finally {
      btn.disabled = false;
    }
  };
}

if ($("#btnImpCalConfirm")) {
  $("#btnImpCalConfirm").onclick = async () => {
    const picked = impCalEvents.filter(e => e._checked !== false && e.name?.trim());
    if (!picked.length) return toast("Marque ao menos 1 evento para importar.");

    const destModeChoice = $("#impCalDestMode")?.value || "new";
    const targetMode = getImpCalTargetMode();
    const isPro = targetMode === "professional";
    const btn = $("#btnImpCalConfirm");
    btn.disabled = true;

    try {
      const allProTypes = isPro ? (window.MyPlanPro?.getAllProTypes?.() || window.PRO_ACTIVITY_TYPES || {}) : {};
      const toActivity = (ev, defaultColId) => {
        if (isPro) {
          const legType = window.PRO_LEGACY_TYPE_MAP?.[ev.type] || ev.type;
          const validType = allProTypes[legType] ? legType : "Outro";
          const finDir = ["income", "expense", "none"].includes(ev.finDirection)
            ? ev.finDirection
            : (validType === "Recebimento" ? "income" : (validType === "Despesa" ? "expense" : "none"));
          return {
            id: uid(),
            type: validType,
            columnId: defaultColId || "todo",
            name: String(ev.name).trim(),
            start: ev.start,
            end: ev.end && ev.end >= ev.start ? ev.end : ev.start,
            ...(ev.startTime ? { startTime: ev.startTime } : {}),
            ...(ev.endTime ? { endTime: ev.endTime } : {}),
            priority: "Média",
            progress: 0,
            client: ev.client || "",
            assignee: "",
            location: ev.location || "",
            coverColor: "",
            labels: [],
            tags: ["Importado IA"],
            finDirection: finDir,
            amount: Number(ev.amount) || 0,
            actualAmount: 0,
            finStatus: "Previsto",
            finDueDate: ev.end || ev.start,
            subtasks: [],
            notes: ev.notes || "",
            attachments: []
          };
        }
        const validType = window.ACTIVITY_TYPES?.[ev.type] ? ev.type : "Evento";
        return {
          id: uid(),
          type: validType,
          name: String(ev.name).trim(),
          start: ev.start,
          end: ev.end && ev.end >= ev.start ? ev.end : ev.start,
          ...(ev.startTime ? { startTime: ev.startTime } : {}),
          extraCost: Number(ev.amount) || 0,
          tickets: Number(ev.amount) > 0 ? [{ label: "Importado", qty: 1, unitPrice: Number(ev.amount) }] : [],
          tags: ["Importado IA"],
          notes: [ev.location ? `Local: ${ev.location}` : "", ev.notes || ""].filter(Boolean).join(" · "),
          attachments: []
        };
      };

      if (destModeChoice === "new") {
        const newName = ($("#impCalNewName")?.value || "").trim() || "Calendário Importado";
        let payloadData;
        if (isPro && window.MyPlanPro) {
          payloadData = window.createBlankProData ? window.createBlankProData(newName) : window.MyPlanPro.migrateProState({ title: newName, mode: "professional", activities: [] });
          const colId = payloadData.columns?.[0]?.id || "todo";
          payloadData.activities = picked.map(ev => toActivity(ev, colId));
        } else {
          payloadData = window.createBlankTripData(newName, state.vehicle);
          payloadData.activities = picked.map(ev => toActivity(ev));
        }
        const created = await window.FeriasApi.createTrip(newName, payloadData, window.FeriasMaps?.getKey?.() || "", targetMode);
        $("#aiImportCalModal").close();
        if (appMode !== targetMode) await setAppMode(targetMode, { skipLoad: true });
        await refreshTripsAndLoad(created.id);
        toast(`Calendário "${newName}" criado com ${picked.length} evento(s)!`);
      } else {
        const destId = $("#impCalExistingSelect")?.value;
        const destTrip = await resolveTripRefById(destId);
        if (!destTrip) throw new Error("Calendário de destino não encontrado.");
        if (destTrip.role === "viewer") throw new Error("Este calendário está em modo somente leitura.");
        const dMode = getTripMode(destTrip);
        const colId = dMode === "professional" ? (destTrip.data?.columns?.[0]?.id || "todo") : "";
        const added = picked.map(ev => toActivity(ev, colId));
        if (!Array.isArray(destTrip.data.activities)) destTrip.data.activities = [];
        destTrip.data.activities.push(...added);
        await window.FeriasApi.updateTrip(destTrip.id, {
          name: destTrip.data.title || destTrip.name,
          mode: dMode,
          data: destTrip.data,
          updatedAt: Date.now()
        });
        $("#aiImportCalModal").close();
        if (appMode !== dMode) await setAppMode(dMode, { skipLoad: true });
        await refreshTripsAndLoad(destTrip.id);
        toast(`${added.length} evento(s) adicionados em "${destTrip.data.title || destTrip.name}"!`);
      }
    } catch (err) {
      toast("" + (err.message || err));
    } finally {
      btn.disabled = false;
    }
  };
}

/* ---------- PERFIL, VALIDAÇÃO WHATSAPP BRASIL & ENVIO WHATSAPP ---------- */
function populateCountriesSelect() {
  const sel = $("#prof-waCountry");
  if (!sel || !window.FeriasCountries) return;
  sel.innerHTML = window.FeriasCountries.COUNTRIES.map(c =>
    `<option value="${esc(c.dial)}">${esc(c.dial)} — ${esc(c.name)}</option>`
  ).join("");
  sel.value = "+55";
}
populateCountriesSelect();

function refreshProfilePasswordSection(u) {
  const details = $("#profPasswordDetails");
  if (!details) return;
  if (!window.FeriasApi?.isServer()) {
    details.hidden = true;
    return;
  }
  details.hidden = false;
  const hasPw = Boolean(u?.hasPassword);
  if ($("#prof-oldPassword")) $("#prof-oldPassword").value = "";
  if ($("#prof-newPassword")) $("#prof-newPassword").value = "";
  if ($("#prof-confirmPassword")) $("#prof-confirmPassword").value = "";
  resetPasswordFieldVisibility($("#profileModal"));
  renderPasswordRules("#prof-pwChecklist", "");

  if ($("#prof-oldPasswordWrap")) $("#prof-oldPasswordWrap").hidden = !hasPw;
  if ($("#prof-confirmPasswordWrap")) $("#prof-confirmPasswordWrap").hidden = !hasPw;
  if ($("#btnProfileForgotPw")) $("#btnProfileForgotPw").hidden = !hasPw;
  if ($("#prof-pwStatusNote")) {
    $("#prof-pwStatusNote").textContent = hasPw
      ? "Sua conta já possui senha cadastrada. Informe a senha atual e digite a nova senha forte duas vezes."
      : "Sua conta está conectada pelo Google e não possui senha cadastrada (você pode continuar entrando apenas pelo Google). Se desejar, insira uma senha forte opcional abaixo:";
  }
  if ($("#btnSaveProfilePassword")) {
    $("#btnSaveProfilePassword").textContent = hasPw ? "Alterar Senha" : "Definir Senha";
  }
}

async function refreshProfileSessionsSection() {
  const listEl = $("#profSessionsList");
  const detailsEl = $("#profSessionsDetails");
  if (!listEl || !detailsEl) return;
  if (!window.FeriasApi.isServer()) {
    detailsEl.hidden = true;
    return;
  }
  detailsEl.hidden = false;
  listEl.innerHTML = `<p class="muted small">Carregando sessões ativas...</p>`;
  try {
    const r = await window.FeriasApi.listSessions();
    const sessions = r.sessions || [];
    if (!sessions.length) {
      listEl.innerHTML = `<p class="muted small">Nenhuma sessão ativa encontrada.</p>`;
      return;
    }
    listEl.innerHTML = sessions.map(s => `
      <div class="prof-session-row">
        <div style="min-width:0">
          <div>${s.current ? `<span class="pill ok">Sessão Atual</span>` : `<span class="pill">Outro Dispositivo</span>`} <b>${esc(s.ip || "IP local")}</b></div>
          <div class="muted small">${esc((s.userAgent || "Navegador").slice(0, 72))} · Acesso: ${fmtDateTimeBR(s.lastSeenAt)}</div>
        </div>
        ${s.current ? "" : `<button type="button" class="btn ghost small" data-rev-sess="${esc(s.id)}">Encerrar</button>`}
      </div>
    `).join("");
    listEl.querySelectorAll("[data-rev-sess]").forEach(btn => {
      btn.onclick = async () => {
        try {
          await window.FeriasApi.revokeSession(btn.dataset.revSess);
          toast("Sessão encerrada.");
          await refreshProfileSessionsSection();
        } catch (err) { toast("" + (err.message || err)); }
      };
    });
  } catch {
    listEl.innerHTML = `<p class="muted small">Não foi possível consultar sessões agora.</p>`;
  }
}

function openProfileModal() {
  {
    const su = window.FeriasApi?.getUser?.() || {};
    const sNick = su.nickname?.trim() || su.displayName || su.name || su.email || "";
    if ($("#profSessionEmail")) $("#profSessionEmail").textContent = su.email || sNick;
    if ($("#profSessionAvatar")) $("#profSessionAvatar").textContent = String(sNick).trim().split(/\s+/).slice(0, 2).map(w => w[0] || "").join("").toUpperCase();
  }
  const u = window.FeriasApi.getUser() || {};
  $("#prof-name").value = u.name || "";
  if ($("#prof-nickname")) $("#prof-nickname").value = u.nickname || "";
  if ($("#prof-email")) $("#prof-email").value = u.email || "";
  $("#prof-waCountry").value = u.whatsappCountry || "+55";
  $("#prof-waNumber").value = u.whatsappNumber ? window.FeriasCountries.formatPhoneMask(u.whatsappCountry || "+55", u.whatsappNumber) : "";
  if ($("#prof-age")) $("#prof-age").value = u.age || "";
  if ($("#prof-doc")) $("#prof-doc").value = u.doc || "";
  if ($("#prof-emergencyContact")) $("#prof-emergencyContact").value = u.emergencyContact || "";
  if ($("#prof-cep")) $("#prof-cep").value = u.cep || "";
  if ($("#prof-state")) $("#prof-state").value = u.state || "";
  if ($("#prof-city")) $("#prof-city").value = u.city || "";
  if ($("#prof-address")) $("#prof-address").value = u.address || "";
  $("#prof-waError").hidden = true;
  if ($("#prof-pwFeedback")) $("#prof-pwFeedback").hidden = true;
  refreshProfilePasswordSection(u);
  refreshProfileSessionsSection();
  window.MyPlanUserAssociationsUI?.renderProfileSecondaryEmails($("#profSecondaryEmailsHost"));
  $("#prof-geminiKey").value = "";
  $("#profileModal").showModal();
}

if ($("#btnRevokeOtherSessions")) {
  $("#btnRevokeOtherSessions").onclick = async () => {
    try {
      const r = await window.FeriasApi.revokeOtherSessions();
      toast(`${r.revoked || 0} outra(s) sessão(ões) encerrada(s).`);
      await refreshProfileSessionsSection();
    } catch (err) { toast("" + (err.message || err)); }
  };
}

if ($("#btnOpenProfile")) $("#btnOpenProfile").onclick = openProfileModal;
$("#btnMenuProfile").onclick = $("#btnParamProfile").onclick = openProfileModal;
$("#btnProfileLogout").onclick = () => { $("#profileModal")?.close?.(); $("#btnLogout").click(); };
/* v194: exclusão da própria conta (Meu Perfil) */
$("#btnProfileDeleteAccount")?.addEventListener("click", async () => {
  const tAcct = (k, fb) => (window.MyPlanI18n?.t ? window.MyPlanI18n.t(`acctDel.${k}`, null, fb) : fb);
  if (!confirm(tAcct("sure", "Excluir sua conta permanentemente? Suas viagens e anexos serão apagados e não há como desfazer."))) return;
  try {
    await window.FeriasApi.deleteOwnAccount({ password: $("#profDelPassword")?.value || "", confirm: $("#profDelConfirm")?.value || "" });
    $("#profileModal")?.close?.();
    toast(tAcct("done", "Conta excluída."));
    $("#btnLogout")?.click();
  } catch (err) { toast("" + (err.message || err)); }
});
if ($("#btnSavePerNickname")) {
  $("#btnSavePerNickname").onclick = () => saveNicknameFromSettings($("#perCfgNickname")?.value || "");
}
if ($("#btnSaveProNickname")) {
  $("#btnSaveProNickname").onclick = () => saveNicknameFromSettings($("#proCfgNickname")?.value || "");
}
if ($("#btnMenuUserAdmin")) {
  $("#btnMenuUserAdmin").onclick = () => {
    $("#menu")?.classList.remove("open");
    window.MyPlanUserAdmin?.open({
      onOpenTrip: async (tripId, mode) => {
        const tgtMode = mode === "personal" ? "personal" : "professional";
        if (appMode !== tgtMode) await setAppMode(tgtMode, { skipLoad: true });
        await refreshTripsAndLoad(tripId);
      },
      onTripsChanged: () => refreshTripsAndLoad()
    });
  };
}
if ($("#syncBadge")) $("#syncBadge").onclick = () => toast($("#menuSyncStatus")?.textContent || "Sincronizado na nuvem");
$("#btnCloseProfile").onclick = $("#btnCancelProfile").onclick = () => $("#profileModal").close();

if ($("#prof-cep")) {
  $("#prof-cep").addEventListener("blur", async () => {
    const clean = $("#prof-cep").value.replace(/\D/g, "");
    if (clean.length !== 8) return;
    try {
      const fetcher = window.MyPlanUtils?.fetchWithTimeout || ((u, o) => fetch(u, o));
      const r = await fetcher(`https://viacep.com.br/ws/${clean}/json/`, {}, 10000);
      const d = await r.json();
      if (!d || d.erro) return;
      if ($("#prof-city") && !$("#prof-city").value) $("#prof-city").value = d.localidade || "";
      if ($("#prof-state") && !$("#prof-state").value) $("#prof-state").value = d.uf || "";
      if ($("#prof-address") && !$("#prof-address").value && d.logradouro) {
        $("#prof-address").value = `${d.logradouro}${d.bairro ? ", " + d.bairro : ""}`;
      }
    } catch {}
  });
}
$("#prof-waCountry").onchange = () => {
  const d = $("#prof-waCountry").value;
  $("#prof-waNumber").placeholder = d === "+55" ? "(11) 99999-8888" : "Número com código de área";
  $("#prof-waNumber").value = window.FeriasCountries.formatPhoneMask(d, $("#prof-waNumber").value);
};
$("#prof-waNumber").addEventListener("input", () => {
  $("#prof-waNumber").value = window.FeriasCountries.formatPhoneMask($("#prof-waCountry").value, $("#prof-waNumber").value);
  $("#prof-waError").hidden = true;
});

// Mostra o erro do perfil junto ao campo certo: destaca o campo, rola até a
// mensagem e repete num aviso flutuante (visível mesmo com a janela rolada).
function profFieldError(message, fieldSel) {
  const errEl = $("#prof-waError");
  document.querySelectorAll("#profileForm .field-invalid").forEach(el => { el.classList.remove("field-invalid"); el.removeAttribute("aria-invalid"); });
  const field = fieldSel ? $(fieldSel) : null;
  if (field) {
    field.classList.add("field-invalid");
    field.setAttribute("aria-invalid", "true");
    field.addEventListener("input", () => { field.classList.remove("field-invalid"); field.removeAttribute("aria-invalid"); }, { once: true });
  }
  errEl.textContent = message;
  errEl.hidden = false;
  try { (field || errEl).scrollIntoView({ behavior: "smooth", block: "center" }); } catch {}
  if (field) { try { field.focus({ preventScroll: true }); } catch {} }
  if (window.MyPlanSaveFeedback?.showToast) window.MyPlanSaveFeedback.showToast(message, "error");
  else toast(message);
  return false;
}
// Mapeia a mensagem do servidor para o campo do perfil a corrigir.
function profFieldFromError(msg) {
  const m = String(msg || "").toLowerCase();
  if (/e-?mail/.test(m)) return "#prof-email";
  if (/whats|telefone|phone|ddd|dígito|digito|número|numero/.test(m)) return "#prof-waNumber";
  if (/nome|name/.test(m)) return "#prof-name";
  return null;
}

async function saveProfileAndCredentials() {
  const name = $("#prof-name").value.trim();
  const email = ($("#prof-email")?.value || "").trim().toLowerCase();
  const dial = $("#prof-waCountry").value;
  const rawWa = $("#prof-waNumber").value.trim();
  $("#prof-waError").hidden = true;

  if (!name) return profFieldError("Informe seu nome completo (campo Nome completo).", "#prof-name");
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return profFieldError("Informe um e-mail válido no campo E-mail.", "#prof-email");
  if (!rawWa) return profFieldError("O campo Telefone / WhatsApp é obrigatório.", "#prof-waNumber");
  const check = window.FeriasCountries.validateWhatsApp(dial, rawWa);
  if (!check.valid) return profFieldError(`Telefone / WhatsApp: ${check.error}`, "#prof-waNumber");

  /* v217: trocar o e-mail principal exige a senha atual (contas com senha) e uma nova confirmação. */
  const tr = (k, fb) => (window.MyPlanI18n?.t ? window.MyPlanI18n.t(k, null, fb) : fb);
  const prevUser = window.FeriasApi.getUser ? window.FeriasApi.getUser() : null;
  const emailChanged = Boolean(prevUser && prevUser.email && String(prevUser.email).toLowerCase() !== email);
  let currentPassword;
  if (emailChanged && prevUser.hasPassword && typeof window.myplanPromptDialog === "function") {
    currentPassword = await window.myplanPromptDialog({
      title: tr("secfix.emailChangeTitle", "Confirmar troca de e-mail"),
      label: tr("secfix.currentPasswordLabel", "Senha atual"),
      inputType: "password",
      submitLabel: tr("secfix.confirm", "Confirmar")
    });
    if (!currentPassword) return profFieldError(tr("secfix.emailChangeNeedsPassword", "Para alterar o e-mail, confirme sua senha atual."), "#prof-email");
  }
  const profRes = await window.FeriasApi.updateProfile({
    ...(currentPassword ? { currentPassword } : {}),
    name,
    nickname: $("#prof-nickname")?.value?.trim() || "",
    email,
    whatsappCountry: dial,
    whatsappNumber: rawWa,
    age: $("#prof-age")?.value?.trim() || "",
    doc: $("#prof-doc")?.value?.trim() || "",
    emergencyContact: $("#prof-emergencyContact")?.value?.trim() || "",
    cep: $("#prof-cep")?.value?.trim() || "",
    state: $("#prof-state")?.value?.trim() || "",
    city: $("#prof-city")?.value?.trim() || "",
    address: $("#prof-address")?.value?.trim() || ""
  });
  if (profRes && profRes.emailVerificationRequired) {
    toast(tr("secfix.emailChangedVerify", "E-mail alterado. Enviamos um link de confirmação para o novo endereço."));
  }
  const gk = $("#prof-geminiKey").value.trim();
  if (gk) {
    await window.FeriasApi.saveIntegrations({ geminiKey: gk });
  }
  // O perfil já está salvo no servidor: uma falha ao redesenhar a tela nunca
  // pode se transformar em "erro ao salvar" e descartar o que foi preenchido.
  try { updateUserMenu(); } catch (err) { console.warn("updateUserMenu", err); }
  try { renderParams(); } catch (err) { console.warn("renderParams", err); }
  return true;
}

// Enter num campo de outra seção do perfil (notificações e Copiloto WhatsApp,
// e-mails secundários, senha...) não pode disparar "Salvar Perfil" sem querer.
$("#profileForm").addEventListener("keydown", e => {
  if (e.key !== "Enter" || e.isComposing) return;
  const t = e.target;
  if (t && t.tagName === "INPUT" && t.closest("details")) e.preventDefault();
});

$("#profileForm").onsubmit = async e => {
  e.preventDefault();
  const btn = e.submitter || $("#profileForm").querySelector('.modal-actions [type="submit"]');
  if (btn?.disabled) return;
  if (btn) btn.disabled = true;
  try {
    const ok = await saveProfileAndCredentials();
    if (!ok) return;
    $("#profileModal").close();
    toast("Perfil e WhatsApp salvos!");
  } catch (err) {
    const msg = String(err?.message || err || "Erro ao salvar perfil.");
    profFieldError(msg, profFieldFromError(msg));
  } finally {
    if (btn) btn.disabled = false;
  }
};

if ($("#prof-newPassword")) {
  $("#prof-newPassword").addEventListener("input", () => {
    renderPasswordRules("#prof-pwChecklist", $("#prof-newPassword").value);
  });
}

if ($("#btnSaveProfilePassword")) {
  $("#btnSaveProfilePassword").onclick = async () => {
    const u = window.FeriasApi.getUser() || {};
    const hasPw = Boolean(u.hasPassword);
    const fb = $("#prof-pwFeedback");
    const btn = $("#btnSaveProfilePassword");
    fb.hidden = true;

    const oldPw = $("#prof-oldPassword")?.value || "";
    const newPw = $("#prof-newPassword")?.value || "";
    const confPw = $("#prof-confirmPassword")?.value || "";

    if (hasPw && !oldPw) {
      fb.className = "auth-error span2";
      fb.textContent = "Informe sua senha atual para alterá-la.";
      fb.hidden = false;
      return;
    }
    const pwCheck = validateStrongPasswordClient(newPw);
    if (!pwCheck.valid) {
      fb.className = "auth-error span2";
      fb.textContent = pwCheck.error;
      fb.hidden = false;
      return;
    }
    if (hasPw) {
      if (newPw !== confPw) {
        fb.className = "auth-error span2";
        fb.textContent = "As duas digitações da nova senha não conferem.";
        fb.hidden = false;
        return;
      }
      if (oldPw === newPw) {
        fb.className = "auth-error span2";
        fb.textContent = "A nova senha deve ser diferente da senha atual.";
        fb.hidden = false;
        return;
      }
    }

    btn.disabled = true;
    try {
      const payload = hasPw
        ? { oldPassword: oldPw, newPassword: newPw, confirmPassword: confPw }
        : { newPassword: newPw };
      const res = await window.FeriasApi.changePassword(payload);
      refreshProfilePasswordSection(res.user);
      fb.className = "auth-success span2";
      fb.textContent = hasPw ? "Senha alterada com sucesso!" : "Senha cadastrada com sucesso! Agora você pode entrar com Google ou com e-mail e senha.";
      fb.hidden = false;
      toast("Senha atualizada!");
    } catch (err) {
      fb.className = "auth-error span2";
      fb.textContent = err.message || "Erro ao atualizar senha.";
      fb.hidden = false;
    } finally {
      btn.disabled = false;
    }
  };
}

if ($("#btnProfileForgotPw")) {
  $("#btnProfileForgotPw").onclick = async () => {
    const u = window.FeriasApi.getUser() || {};
    if (!u.email) return;
    const fb = $("#prof-pwFeedback");
    const btn = $("#btnProfileForgotPw");
    fb.hidden = true;
    btn.disabled = true;
    try {
      const res = await window.FeriasApi.forgotPassword(u.email);
      fb.className = "auth-success span2";
      fb.textContent = "" + (res.message || "Link de redefinição enviado para seu e-mail!");
      fb.hidden = false;
    } catch (err) {
      fb.className = "auth-error span2";
      fb.textContent = err.message || "Não foi possível enviar o link.";
      fb.hidden = false;
    } finally {
      btn.disabled = false;
    }
  };
}

function sendPlanToMyWhatsApp() {
  let text = "";
  if (appMode === "professional" && window.MyPlanPro?.buildProWhatsAppText) {
    text = window.MyPlanPro.buildProWhatsAppText();
  } else {
    const allSorted = sorted();
    const hasUni = typeof countActivePersonalUnifiedFilters === "function" && countActivePersonalUnifiedFilters() > 0;
    const hasLeg = typeof isPersonalFilterActive === "function" && isPersonalFilterActive();
    let acts = allSorted;
    if (hasUni && typeof applyPersonalUnifiedFilter === "function") {
      acts = applyPersonalUnifiedFilter(acts);
    }
    if (hasLeg && typeof applyPersonalFilters === "function") {
      acts = applyPersonalFilters(acts);
    }
    const tot = (hasUni || hasLeg) ? totals(undefined, acts) : totals();
    text = window.FeriasCountries.buildWhatsAppTripMessage(state, acts, tot, calc, reportHelpers());
    const summaryParts = window.MyPlanPersonalFilters?.getFilterSummary ? window.MyPlanPersonalFilters.getFilterSummary() : [];
    if (summaryParts.length || hasUni || hasLeg) {
      const header = [
        summaryParts.length ? `_Filtros aplicados: ${summaryParts.join(" · ")}_` : `_Visualização filtrada_`,
        `_Exibindo ${acts.length} de ${allSorted.length} itens_`
      ].join("\n");
      const firstNl = text.indexOf("\n");
      if (firstNl > 0) {
        text = text.slice(0, firstNl) + "\n" + header + text.slice(firstNl);
      } else {
        text = header + "\n\n" + text;
      }
    }
  }
  window.MyPlanUtils?.openWhatsApp ? window.MyPlanUtils.openWhatsApp(text) : window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  toast("Abrindo WhatsApp para escolher contato ou grupo...");
}

if ($("#btnSendWhatsApp")) $("#btnSendWhatsApp").onclick = sendPlanToMyWhatsApp;
$("#btnMenuWhatsApp").onclick = $("#btnDashWhatsApp").onclick = sendPlanToMyWhatsApp;
$("#btnProfileSendWa").onclick = async () => {
  try {
    const ok = await saveProfileAndCredentials();
    if (!ok) return;
    sendPlanToMyWhatsApp();
  } catch (err) {
    $("#prof-waError").textContent = err.message || err;
    $("#prof-waError").hidden = false;
  }
};

/* ---------- BUSCA, CHECKLIST MODAL, MENU E BACKUP ---------- */
$("#search").oninput = () => {
  if (typeof personalUnifiedFilter !== "undefined") {
    personalUnifiedFilter.search = ($("#search").value || "").trim().toLowerCase();
    if ($("#pf-search")) $("#pf-search").value = $("#search").value || "";
    if (typeof updatePersonalUnifiedFilterBadge === "function") updatePersonalUnifiedFilterBadge();
  }
  const s = typeof applyPersonalUnifiedFilter === "function" ? applyPersonalUnifiedFilter(sorted()) : sorted();
  renderTable(s, totals(undefined, s));
};
if ($("#filterChecklist")) $("#filterChecklist").onchange = e => { checklistFilter = e.target.value; renderChecklist(); };
$("#btnAddScenario").onclick = () => { state.scenarios.push({ id: uid(), name: "Novo cenário", kmL: state.vehicle.hevKmL }); save("Cenário adicionado"); };
$("#btnAddCheck").onclick = () => openCheckModal();
$("#btnCloseCheckModal").onclick = $("#btnCheckCancel").onclick = () => $("#checkModal").close();
$("#checkForm").onsubmit = e => {
  e.preventDefault();
  const itemTxt = $("#c-item").value.trim();
  if (!itemTxt) return;
  const data = {
    item: itemTxt,
    cat: $("#c-cat").value.trim() || "Geral",
    prio: $("#c-prio").value || "Média",
    status: $("#c-status").value || "Pendente",
    notes: $("#c-notes").value.trim()
  };
  if (editingCheckId) {
    const existing = state.checklist.find(x => x.id === editingCheckId);
    if (existing) Object.assign(existing, data);
  } else {
    state.checklist.push({ id: uid(), ...data });
  }
  $("#checkModal").close();
  save(editingCheckId ? "Item atualizado" : "Item adicionado ao checklist");
};
$("#btnCheckDelete").onclick = () => {
  if (!editingCheckId) return;
  state.checklist = state.checklist.filter(x => x.id !== editingCheckId);
  $("#checkModal").close();
  save("Item removido");
};

/* O posicionamento (flutuante, com flip/shift e abertura lateral quando o
   gatilho vive numa sidebar vertical) é 100% responsabilidade da camada global
   de portais (app/portal-layer.js). Aqui só alternamos o estado de abertura. */
$("#btnMenu").onclick = e => {
  e.stopPropagation();
  const menu = $("#menu");
  const open = menu.classList.toggle("open");
  $("#btnMenu").setAttribute("aria-expanded", String(open));
};
document.addEventListener("click", () => {
  const menu = $("#menu");
  menu.classList.remove("open");
  $("#btnMenu").setAttribute("aria-expanded", "false");
});

$("#btnExportXlsx").onclick = () => {
  if (appMode === "professional" && window.MyPlanPro) window.MyPlanPro.exportProXlsx();
  else exportXlsx();
};
$("#btnExportJson").onclick = () => {
  download(`${(state.title || "my_plan").replace(/[\\/:*?"<>|\s\u0000-\u001f]+/g, "_")}.json`, new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }));
  toast("Backup salvo");
};
$("#btnImportJson").onclick = () => $("#fileJson").click();
$("#btnImportXlsx").onclick = () => $("#fileXlsx").click();

$("#fileJson").onchange = async e => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!Array.isArray(d.activities)) throw new Error("inválido");
    if ((appMode === "professional" || d.mode === "professional") && window.MyPlanPro) {
      if (appMode !== "professional") await setAppMode("professional", { skipLoad: true });
      state = window.MyPlanPro.migrateProState(d);
    } else {
      state = migrateState(d);
    }
    save("Backup restaurado");
  } catch { toast("Arquivo JSON inválido"); }
  e.target.value = "";
};
/* ---------- v123: Importar Planejamento (.json) — cria um planejamento NOVO, Pessoal ou Profissional ---------- */
const planImportT = (k, fb, vars) => (window.MyPlanI18n ? window.MyPlanI18n.t(k, vars || null, fb) : String(fb).replace(/\{(\w+)\}/g, (_, x) => (vars && vars[x] != null ? vars[x] : "")));
/** Aceita o Backup (.json) do próprio app ({ activities, ... }) ou um planejamento completo ({ name, mode, data }). */
function parsePlanImportFile(raw) {
  let obj = raw;
  if (obj && typeof obj === "object" && !Array.isArray(obj.activities) && obj.data && typeof obj.data === "object") {
    obj = { ...obj.data, mode: obj.data.mode || obj.mode, title: obj.data.title || obj.name };
  }
  if (!obj || typeof obj !== "object" || !Array.isArray(obj.activities)) return null;
  const fileMode = obj.mode === "professional" ? "professional" : obj.mode === "personal" ? "personal" : "";
  const hints = ["columns", "bizagi", "clients", "proSettings"].some(k => obj[k] != null);
  return { data: obj, fileMode: fileMode || (hints ? "professional" : ""), title: String(obj.title || "").trim() };
}
/** Converte o conteúdo para o modo de destino (cartões, checklist e campos comuns são mantidos). */
function buildImportedPlanData(parsed, name, targetMode) {
  const src = JSON.parse(JSON.stringify(parsed.data));
  const sameMode = (parsed.fileMode || targetMode) === targetMode;
  if (targetMode === "professional") {
    let data;
    if (sameMode && window.MyPlanPro?.migrateProState) data = window.MyPlanPro.migrateProState({ ...src, mode: "professional" });
    else {
      data = window.createBlankProData ? window.createBlankProData(name) : { mode: "professional", title: name, activities: [], checklist: [] };
      const colIds = new Set((data.columns || []).map(c => c.id));
      const firstCol = data.columns?.[0]?.id || "todo";
      data.activities = src.activities.map((a, i) => ({ ...a, columnId: colIds.has(a.columnId) ? a.columnId : firstCol, order: Number.isFinite(a.order) ? a.order : i }));
      if (Array.isArray(src.checklist)) data.checklist = src.checklist;
      if (window.MyPlanPro?.migrateProState) data = window.MyPlanPro.migrateProState(data);
    }
    data.mode = "professional";
    data.title = name;
    return data;
  }
  let data;
  if (sameMode) data = migrateState({ ...src, mode: "personal" });
  else {
    const base = window.createBlankTripData ? window.createBlankTripData(name, null) : { title: name, activities: [] };
    base.activities = src.activities.map(a => { const { columnId, ...rest } = a; return rest; });
    if (Array.isArray(src.checklist)) base.checklist = src.checklist;
    data = migrateState(base);
  }
  data.mode = "personal";
  data.title = name;
  return data;
}
function openPlanImportDialog(parsed, fileName) {
  const P = planImportT;
  const n = parsed.data.activities.length;
  const suggested = parsed.fileMode || appMode;
  const defName = (parsed.title || String(fileName || "").replace(/\.json$/i, "") || P("planImport.defaultName", "Planejamento importado")).slice(0, 120);
  const ico = '<svg class="mp-ico" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>';
  const dlg = document.createElement("dialog");
  dlg.id = "planImportModal";
  dlg.innerHTML = `<form method="dialog" class="plan-import-form">
    <div class="modal-head"><h2>${ico} ${esc(P("planImport.title", "Importar Planejamento"))}</h2>
      <button type="button" class="icon-btn modal-close" data-pi-cancel aria-label="${esc(P("planImport.cancel", "Cancelar"))}"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button></div>
    <p class="muted small plan-import-summary">${esc(P("planImport.summary", "Arquivo \"{file}\": {n} cartão(ões)/atividade(s).", { file: fileName || "", n }))}${parsed.fileMode ? " " + esc(parsed.fileMode === "professional" ? P("planImport.fromPro", "Exportado do modo Profissional.") : P("planImport.fromPersonal", "Exportado do modo Pessoal.")) : ""}</p>
    <div class="form-grid">
      <label class="span2"><span>${esc(P("planImport.name", "Nome do novo planejamento"))}</span><input data-pi-name required maxlength="120" value="${esc(defName)}"></label>
      <fieldset class="span2 plan-import-dest"><legend>${esc(P("planImport.dest", "Salvar em"))}</legend>
        <label><input type="radio" name="piMode" value="personal" ${suggested === "personal" ? "checked" : ""}> <span><b>${esc(P("planImport.personal", "Pessoal"))}</b><small>${esc(P("planImport.personalHint", "Viagens, férias e agenda pessoal"))}</small></span></label>
        <label><input type="radio" name="piMode" value="professional" ${suggested === "professional" ? "checked" : ""}> <span><b>${esc(P("planImport.pro", "Profissional"))}</b><small>${esc(P("planImport.proHint", "Projetos, Quadro, Gantt e Bizagi"))}</small></span></label>
      </fieldset>
      <p class="span2 muted small" data-pi-warn hidden>${esc(P("planImport.convert", "O arquivo é de outro modo: os cartões, datas e o checklist serão convertidos; recursos exclusivos do modo de origem podem ficar de fora."))}</p>
      <p class="span2 muted small">${esc(P("planImport.note", "Será criado um planejamento novo — o atual não é alterado."))}</p>
    </div>
    <div class="modal-actions"><span class="spacer"></span>
      <button type="button" class="btn ghost" data-pi-cancel>${esc(P("planImport.cancel", "Cancelar"))}</button>
      <button type="submit" class="btn primary" data-pi-ok>${esc(P("planImport.go", "Importar"))}</button></div>
  </form>`;
  document.body.appendChild(dlg);
  const warn = dlg.querySelector("[data-pi-warn]");
  const updWarn = () => { const m = dlg.querySelector('input[name="piMode"]:checked')?.value; warn.hidden = !parsed.fileMode || parsed.fileMode === m; };
  dlg.querySelectorAll('input[name="piMode"]').forEach(r => { r.onchange = updWarn; });
  updWarn();
  dlg.querySelectorAll("[data-pi-cancel]").forEach(b => { b.onclick = () => dlg.close(); });
  dlg.addEventListener("close", () => setTimeout(() => dlg.remove(), 0));
  dlg.querySelector("form").onsubmit = async ev => {
    ev.preventDefault();
    const name = dlg.querySelector("[data-pi-name]").value.trim();
    if (!name) return;
    const targetMode = dlg.querySelector('input[name="piMode"]:checked')?.value === "professional" ? "professional" : "personal";
    const okBtn = dlg.querySelector("[data-pi-ok]");
    okBtn.disabled = true;
    okBtn.textContent = P("planImport.going", "Importando...");
    try {
      const data = buildImportedPlanData(parsed, name, targetMode);
      const created = await window.FeriasApi.createTrip(name, data, targetMode === "personal" ? (window.FeriasMaps?.getKey?.() || "") : "", targetMode);
      dlg.close();
      if (appMode !== targetMode) await setAppMode(targetMode, { skipLoad: true });
      await refreshTripsAndLoad(created.id);
      toast(P("planImport.done", "Planejamento \"{name}\" importado com {n} cartão(ões)!", { name, n: data.activities?.length || 0 }));
    } catch (err) {
      okBtn.disabled = false;
      okBtn.textContent = P("planImport.go", "Importar");
      toast(err?.message || P("planImport.fail", "Não foi possível importar o planejamento."));
    }
  };
  dlg.showModal();
}
if ($("#btnImportPlan")) $("#btnImportPlan").onclick = () => $("#filePlanImport").click();
if ($("#nt-importBtn")) $("#nt-importBtn").onclick = () => { $("#newTripModal").close(); $("#filePlanImport").click(); };
if ($("#filePlanImport")) $("#filePlanImport").onchange = async e => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  let raw = null;
  try { raw = JSON.parse(await f.text()); } catch { raw = null; }
  // v197: exportação JSON de um quadro do Trello
  if (raw && window.MyPlanTrelloImport?.isTrelloBoard(raw)) return openTrelloImportDialog(raw, f.name);
  const parsed = raw ? parsePlanImportFile(raw) : null;
  if (!parsed) return toast(planImportT("planImport.invalid", "Arquivo JSON inválido: use um Backup (.json) exportado pelo Ziza."));
  openPlanImportDialog(parsed, f.name);
};
if ($("#btnImportTrello")) $("#btnImportTrello").onclick = () => $("#filePlanImport").click();
if ($("#nt-trelloBtn")) $("#nt-trelloBtn").onclick = () => { $("#newTripModal").close(); $("#filePlanImport").click(); };
if ($("#btnMergeProjects")) $("#btnMergeProjects").onclick = () => openMergeProjectsDialog();

/* ---------- v197: Importar quadro do Trello (.json) — projeto novo ou existente ---------- */
const DLG_CLOSE_ICO = '<svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
/** Projetos em que a pessoa pode gravar (própria ou compartilhada como editora), dos dois modos. */
function writableProjectList() {
  const own = (tripsCache.ownTrips || []).map(t => ({ ...t, role: "owner" }));
  const shared = (tripsCache.sharedTrips || []).filter(t => t.role === "editor" || t.role === "owner");
  return [...own, ...shared].map(t => ({ id: t.id, name: t.name || t.data?.title || "", mode: getTripMode(t), role: t.role || "owner" }));
}
function trelloImportLabels() {
  const P = planImportT;
  return {
    comments: P("trelloImport.secComments", "Comentários do Trello"),
    customFields: P("trelloImport.secFields", "Campos personalizados"),
    origin: P("trelloImport.secOrigin", "Original no Trello"),
    checklistDefault: P("trelloImport.checklist", "Checklist"),
    yes: P("trelloImport.yes", "Sim"),
    no: P("trelloImport.no", "Não")
  };
}
function openTrelloImportDialog(board, fileName) {
  const P = planImportT;
  const TI = window.MyPlanTrelloImport;
  const sum = TI.summarizeBoard(board);
  const projects = writableProjectList();
  const curId = activeTrip?.id || "";
  const optGroup = (m, label) => {
    const list = projects.filter(p => p.mode === m);
    if (!list.length) return "";
    return `<optgroup label="${esc(label)}">${list.map(p => `<option value="${esc(p.id)}" ${p.id === curId ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</optgroup>`;
  };
  const ico = '<svg class="mp-ico" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><rect x="7" y="7" width="3" height="9"/><rect x="14" y="7" width="3" height="5"/></svg>';
  const dlg = document.createElement("dialog");
  dlg.id = "trelloImportModal";
  dlg.className = "plan-import-dialog";
  dlg.innerHTML = `<form method="dialog" class="plan-import-form">
    <div class="modal-head"><h2>${ico} ${esc(P("trelloImport.title", "Importar do Trello"))}</h2>
      <button type="button" class="icon-btn modal-close" data-ti-cancel aria-label="${esc(P("planImport.cancel", "Cancelar"))}">${DLG_CLOSE_ICO}</button></div>
    <p class="muted small plan-import-summary">${esc(P("trelloImport.summary", "Quadro \"{name}\": {lists} lista(s), {cards} cartão(ões) ({archived} arquivado(s)), {items} item(ns) de checklist, {labels} etiqueta(s), {att} anexo(s) e {comments} comentário(s).", { name: sum.name || fileName || "", lists: sum.lists, cards: sum.cards, archived: sum.archivedCards, items: sum.checkItems, labels: sum.labels, att: sum.attachments, comments: sum.comments }))}</p>
    <div class="form-grid">
      <fieldset class="span2 plan-import-dest"><legend>${esc(P("trelloImport.where", "Para onde?"))}</legend>
        <label><input type="radio" name="tiDest" value="new" checked> <span><b>${esc(P("trelloImport.new", "Criar projeto novo"))}</b><small>${esc(P("trelloImport.newHint", "Com as mesmas listas e etiquetas do quadro"))}</small></span></label>
        <label><input type="radio" name="tiDest" value="existing" ${projects.length ? "" : "disabled"}> <span><b>${esc(P("trelloImport.existing", "Adicionar a um projeto existente"))}</b><small>${esc(P("trelloImport.existingHint", "Listas com o mesmo nome são aproveitadas"))}</small></span></label>
      </fieldset>
      <div class="span2 form-grid" data-ti-new>
        <label class="span2"><span>${esc(P("planImport.name", "Nome do novo planejamento"))}</span><input data-ti-name maxlength="120" value="${esc((sum.name || String(fileName || "").replace(/\.json$/i, "") || "Trello").slice(0, 120))}"></label>
        <fieldset class="span2 plan-import-dest"><legend>${esc(P("planImport.dest", "Salvar em"))}</legend>
          <label><input type="radio" name="tiMode" value="professional" checked> <span><b>${esc(P("planImport.pro", "Profissional"))}</b><small>${esc(P("planImport.proHint", "Projetos, Quadro, Gantt e Bizagi"))}</small></span></label>
          <label><input type="radio" name="tiMode" value="personal"> <span><b>${esc(P("planImport.personal", "Pessoal"))}</b><small>${esc(P("planImport.personalHint", "Viagens, férias e agenda pessoal"))}</small></span></label>
        </fieldset>
      </div>
      <label class="span2" data-ti-existing hidden><span>${esc(P("trelloImport.target", "Projeto de destino"))}</span>
        <select data-ti-target>${optGroup("professional", P("planImport.pro", "Profissional"))}${optGroup("personal", P("planImport.personal", "Pessoal"))}</select></label>
      <label class="span2 plan-import-check"><input type="checkbox" data-ti-arch checked> <span>${esc(P("trelloImport.includeArchived", "Trazer também as listas e os cartões arquivados (continuam arquivados no Ziza)"))}</span></label>
      <p class="span2 muted small">${esc(P("trelloImport.note", "Datas, checklists, etiquetas, membros, capas, descrição e comentários são mantidos. Anexos viram links (os que foram enviados ao Trello abrem com você conectado ao Trello). Importar o mesmo quadro de novo no mesmo projeto não duplica cartões."))}</p>
    </div>
    <div class="modal-actions"><span class="spacer"></span>
      <button type="button" class="btn ghost" data-ti-cancel>${esc(P("planImport.cancel", "Cancelar"))}</button>
      <button type="submit" class="btn primary" data-ti-ok>${esc(P("planImport.go", "Importar"))}</button></div>
  </form>`;
  document.body.appendChild(dlg);
  const newBox = dlg.querySelector("[data-ti-new]");
  const exBox = dlg.querySelector("[data-ti-existing]");
  const upd = () => {
    const dest = dlg.querySelector('input[name="tiDest"]:checked')?.value;
    newBox.hidden = dest !== "new";
    exBox.hidden = dest !== "existing";
  };
  dlg.querySelectorAll('input[name="tiDest"]').forEach(r => { r.onchange = upd; });
  upd();
  dlg.querySelectorAll("[data-ti-cancel]").forEach(b => { b.onclick = () => dlg.close(); });
  dlg.addEventListener("close", () => setTimeout(() => dlg.remove(), 0));
  dlg.querySelector("form").onsubmit = async ev => {
    ev.preventDefault();
    const dest = dlg.querySelector('input[name="tiDest"]:checked')?.value;
    const includeArchived = dlg.querySelector("[data-ti-arch]").checked;
    const okBtn = dlg.querySelector("[data-ti-ok]");
    const restore = () => { okBtn.disabled = false; okBtn.textContent = P("planImport.go", "Importar"); };
    okBtn.disabled = true;
    okBtn.textContent = P("planImport.going", "Importando...");
    try {
      if (dest === "existing") {
        const targetId = dlg.querySelector("[data-ti-target]").value;
        const target = projects.find(p => p.id === targetId);
        if (!target) { restore(); return; }
        const conv = TI.convertBoard(board, { mode: target.mode, includeArchived, labels: trelloImportLabels() });
        const out = await window.FeriasApi.absorbIntoTrip(targetId, { data: conv.data, dedupeKey: "trelloId" });
        dlg.close();
        if (appMode !== target.mode) await setAppMode(target.mode, { skipLoad: true });
        await refreshTripsAndLoad(targetId);
        const st = out?.stats || {};
        toast(P("trelloImport.doneExisting", "{n} cartão(ões) do Trello adicionados a \"{name}\"{skip}.", { n: st.added || 0, name: target.name, skip: st.skipped ? P("trelloImport.skipped", " ({n} já existiam)", { n: st.skipped }) : "" }));
        return;
      }
      const name = dlg.querySelector("[data-ti-name]").value.trim() || sum.name || "Trello";
      const targetMode = dlg.querySelector('input[name="tiMode"]:checked')?.value === "personal" ? "personal" : "professional";
      const conv = TI.convertBoard(board, { mode: targetMode, includeArchived, labels: trelloImportLabels() });
      const blank = targetMode === "professional"
        ? (window.createBlankProData ? window.createBlankProData(name) : { mode: "professional", title: name, activities: [], checklist: [] })
        : (window.createBlankTripData ? window.createBlankTripData(name, null) : { mode: "personal", title: name, activities: [] });
      const data = TI.buildNewProjectData(blank, conv, name);
      const created = await window.FeriasApi.createTrip(name, data, targetMode === "personal" ? (window.FeriasMaps?.getKey?.() || "") : "", targetMode);
      dlg.close();
      if (appMode !== targetMode) await setAppMode(targetMode, { skipLoad: true });
      await refreshTripsAndLoad(created.id);
      toast(P("planImport.done", "Planejamento \"{name}\" importado com {n} cartão(ões)!", { name, n: conv.stats.cards }));
    } catch (err) {
      restore();
      toast(err?.message || P("planImport.fail", "Não foi possível importar o planejamento."));
    }
  };
  dlg.showModal();
}

/* ---------- v197: Unificar projetos — vários projetos viram um só ---------- */
function openMergeProjectsDialog() {
  const P = planImportT;
  const mode = appMode === "professional" ? "professional" : "personal";
  const list = writableProjectList().filter(p => p.mode === mode);
  if (list.length < 2) return toast(P("mergeProjects.needTwo", "Você precisa de pelo menos dois projetos neste modo para unificar."));
  const curId = activeTrip?.id || "";
  const ico = '<svg class="mp-ico" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3v5a4 4 0 0 0 4 4h0a4 4 0 0 1 4 4v5"/><path d="M16 3v5a4 4 0 0 1-4 4"/><polyline points="13 18 16 21 19 18"/></svg>';
  const dlg = document.createElement("dialog");
  dlg.id = "mergeProjectsModal";
  dlg.className = "plan-import-dialog";
  dlg.innerHTML = `<form method="dialog" class="plan-import-form">
    <div class="modal-head"><h2>${ico} ${esc(P("mergeProjects.title", "Unificar projetos"))}</h2>
      <button type="button" class="icon-btn modal-close" data-mp-cancel aria-label="${esc(P("planImport.cancel", "Cancelar"))}">${DLG_CLOSE_ICO}</button></div>
    <p class="muted small">${esc(P("mergeProjects.intro", "Marque os projetos que vão virar um só e escolha qual será o principal. Os cartões, listas, etiquetas, checklists e anexos dos outros passam para ele."))}</p>
    <div class="merge-proj-list" role="group">
      ${list.map(p => `<div class="merge-proj-row">
        <label class="merge-proj-check"><input type="checkbox" data-mp-pick value="${esc(p.id)}" ${p.id === curId ? "checked" : ""}> <span>${esc(p.name)}${p.role !== "owner" ? ` <small class="muted">· ${esc(P("mergeProjects.shared", "compartilhado com você"))}</small>` : ""}</span></label>
        <label class="merge-proj-main"><input type="radio" name="mpMain" value="${esc(p.id)}" ${p.id === curId ? "checked" : ""}> <span>${esc(P("mergeProjects.main", "Principal"))}</span></label>
      </div>`).join("")}
    </div>
    <div class="form-grid">
      <label class="span2"><span>${esc(P("mergeProjects.name", "Nome do projeto unificado"))}</span><input data-mp-name maxlength="120"></label>
    </div>
    <p class="muted small" data-mp-warn></p>
    <div class="modal-actions"><span class="spacer"></span>
      <button type="button" class="btn ghost" data-mp-cancel>${esc(P("planImport.cancel", "Cancelar"))}</button>
      <button type="submit" class="btn primary" data-mp-ok disabled>${esc(P("mergeProjects.go", "Unificar"))}</button></div>
  </form>`;
  document.body.appendChild(dlg);
  const nameInp = dlg.querySelector("[data-mp-name]");
  const warn = dlg.querySelector("[data-mp-warn]");
  const okBtn = dlg.querySelector("[data-mp-ok]");
  let lastMain = "";
  const state2 = () => {
    const picked = [...dlg.querySelectorAll("[data-mp-pick]:checked")].map(i => i.value);
    let main = dlg.querySelector('input[name="mpMain"]:checked')?.value || "";
    if (!picked.includes(main)) {
      main = picked[0] || "";
      dlg.querySelectorAll('input[name="mpMain"]').forEach(r => { r.checked = r.value === main; });
    }
    dlg.querySelectorAll('input[name="mpMain"]').forEach(r => { r.disabled = !picked.includes(r.value); });
    if (main !== lastMain) { nameInp.value = list.find(p => p.id === main)?.name || ""; lastMain = main; }
    const sources = picked.filter(id => id !== main).map(id => list.find(p => p.id === id)).filter(Boolean);
    const blocked = sources.filter(s => s.role !== "owner");
    okBtn.disabled = !main || !sources.length || blocked.length > 0;
    warn.textContent = blocked.length
      ? P("mergeProjects.notOwner", "Só quem criou um projeto pode unificá-lo a outro: {names}. Deixe-o como principal ou desmarque.", { names: blocked.map(b => b.name).join(", ") })
      : sources.length
        ? P("mergeProjects.warn", "Depois de unificar, {names} deixa(m) de existir como projeto separado — tudo passa para \"{main}\", e quem tinha acesso a eles passa a ter acesso ao principal.", { names: sources.map(s => `"${s.name}"`).join(", "), main: list.find(p => p.id === main)?.name || "" })
        : P("mergeProjects.pickTwo", "Marque pelo menos dois projetos.");
    return { picked, main, sources };
  };
  dlg.querySelectorAll("[data-mp-pick], input[name=\"mpMain\"]").forEach(el => { el.onchange = state2; });
  state2();
  dlg.querySelectorAll("[data-mp-cancel]").forEach(b => { b.onclick = () => dlg.close(); });
  dlg.addEventListener("close", () => setTimeout(() => dlg.remove(), 0));
  dlg.querySelector("form").onsubmit = async ev => {
    ev.preventDefault();
    const { main, sources } = state2();
    if (!main || !sources.length) return;
    okBtn.disabled = true;
    okBtn.textContent = P("mergeProjects.going", "Unificando...");
    try {
      // salva o que estiver pendente antes de o servidor juntar os projetos
      try { await window.FeriasApi.flushPendingSaves?.(); } catch {}
      const out = await window.FeriasApi.absorbIntoTrip(main, { sourceIds: sources.map(s => s.id), name: nameInp.value.trim() });
      dlg.close();
      sources.forEach(s => { loadedTripsMap.delete(s.id); });
      selectedTripIds = selectedTripIds.filter(id => !sources.some(s => s.id === id));
      loadedTripsMap.delete(main);
      await refreshTripsAndLoad(main);
      toast(P("mergeProjects.done", "Projetos unificados: {n} cartão(ões) foram para \"{name}\".", { n: out?.stats?.added || 0, name: nameInp.value.trim() || list.find(p => p.id === main)?.name || "" }));
    } catch (err) {
      okBtn.disabled = false;
      okBtn.textContent = P("mergeProjects.go", "Unificar");
      toast(err?.message || P("mergeProjects.fail", "Não foi possível unificar os projetos."));
    }
  };
  dlg.showModal();
}
$("#fileXlsx").onchange = async e => {
  const f = e.target.files[0];
  if (f) await importXlsx(f).catch(() => toast("Erro ao ler planilha"));
  e.target.value = "";
};

/* ---------- EVENTOS MENU FINANCEIRO & CONTROLE DIÁRIO ---------- */
[
  ["#fin-food", "dailyFoodPerPerson"],
  ["#fin-lodging", "lodgingPerNight"],
  ["#fin-fixed", "otherFixedBudget"],
  ["#fin-cont", "contingencyPct"]
].forEach(([sel, key]) => {
  const el = $(sel);
  if (el) {
    el.onchange = () => {
      state.params[key] = Math.max(0, parseFloat(el.value) || 0);
      save("Orçamento diário atualizado");
    };
  }
});

if ($("#fin-savingsGoal")) {
  $("#fin-savingsGoal").onchange = () => {
    if (!state.finance) state.finance = { savingsGoal: 0, dailyRecords: {} };
    state.finance.savingsGoal = Math.max(0, parseFloat($("#fin-savingsGoal").value) || 0);
    save("Meta de economia atualizada");
  };
}

if ($("#fin-savingsPctCustom")) {
  $("#fin-savingsPctCustom").onchange = () => {
    const pct = Math.max(0, Math.min(100, parseFloat($("#fin-savingsPctCustom").value) || 0));
    if (!state.finance) state.finance = { savingsGoal: 0, dailyRecords: {} };
    const t = totals();
    state.finance.savingsGoal = pct > 0 ? Math.round((t.grandTotal || 0) * (pct / 100) * 100) / 100 : 0;
    save(pct > 0 ? `Meta de economia personalizada (-${num(pct, 1)}%) aplicada` : "Economia personalizada zerada");
  };
}

if ($("#btnFinExpandAll")) {
  $("#btnFinExpandAll").onclick = () => {
    finExpanded = !finExpanded;
    const sec = $("#finExpandedSection");
    if (sec) sec.hidden = !finExpanded;
    $("#btnFinExpandAll").setAttribute("aria-expanded", String(finExpanded));
    $("#btnFinExpandAll").textContent = finExpanded
      ? "▴ Recolher cards detalhados e composição dos custos"
      : "▾ Ampliar todos os cards e composição dos custos";
  };
}

document.querySelectorAll(".fin-save-preset").forEach(btn => {
  btn.onclick = () => {
    const pct = Number(btn.dataset.savepct || 0);
    if (!state.finance) state.finance = { savingsGoal: 0, dailyRecords: {} };
    const t = totals();
    state.finance.savingsGoal = pct > 0 ? Math.round((t.grandTotal || 0) * (pct / 100) * 100) / 100 : 0;
    save(pct > 0 ? `Meta de economia -${pct}% aplicada` : "Orçamento voltou para a base (0%)");
  };
});

if ($("#finFilterSeg")) {
  $("#finFilterSeg").querySelectorAll("button").forEach(b => {
    b.onclick = () => {
      financeFilter = b.dataset.ffilter || "all";
      $("#finFilterSeg").querySelectorAll("button").forEach(x => x.classList.toggle("active", x === b));
      renderFinance(sorted(), totals());
    };
  });
}

if ($("#btnCloseFinModal")) $("#btnCloseFinModal").onclick = () => $("#financeDayModal").close();
if ($("#btnFinCancel")) $("#btnFinCancel").onclick = () => $("#financeDayModal").close();
if ($("#btnFinAddEntry")) {
  $("#btnFinAddEntry").onclick = () => {
    modalFinEntries.push({ cat: "Alimentação", desc: "", amount: "" });
    renderFinModalEntries();
    const rows = $$("#finModalEntriesRows .fin-entry-row");
    const last = rows[rows.length - 1];
    if (last) last.querySelector('[data-fe="desc"]')?.focus();
  };
}
if ($("#btnFinClearDay")) {
  $("#btnFinClearDay").onclick = () => {
    if (activeFinanceDate && state.finance?.dailyRecords) {
      delete state.finance.dailyRecords[activeFinanceDate];
    }
    $("#financeDayModal").close();
    save("Lançamento do dia removido — orçamento reequilibrado!");
  };
}
if ($("#finDayTotalInput")) {
  $("#finDayTotalInput").oninput = () => {
    const raw = $("#finDayTotalInput").value.trim();
    const res = recalcFinModalTotal(false);
    if (raw === "") {
      modalFinManualTotal = false;
    } else {
      const typed = Math.round((parseFloat(raw) || 0) * 100) / 100;
      modalFinManualTotal = Math.abs(typed - res.combined) > 0.01 || !res.hasAny;
    }
  };
}

if ($("#financeDayForm")) {
  $("#financeDayForm").onsubmit = e => {
    e.preventDefault();
    if (!activeFinanceDate) return;
    if (!state.finance || typeof state.finance !== "object") state.finance = { savingsGoal: 0, dailyRecords: {} };
    if (!state.finance.dailyRecords) state.finance.dailyRecords = {};

    const cleanEntries = modalFinEntries
      .map(en => ({ cat: en.cat || "Alimentação", desc: String(en.desc || "").trim(), amount: Math.max(0, Number(en.amount) || 0) }))
      .filter(en => en.desc || en.amount > 0);

    const checkedPlanned = {};
    let anyChecked = false;
    modalFinPlanned.forEach(it => {
      if (it.checked || Math.abs(it.actualAmount - it.plannedAmount) > 0.005) {
        checkedPlanned[it.key] = {
          checked: Boolean(it.checked),
          actualAmount: Math.round(Math.max(0, Number(it.actualAmount) || 0) * 100) / 100
        };
        if (it.checked) anyChecked = true;
      }
    });

    const totalRaw = $("#finDayTotalInput").value.trim();
    const note = $("#finDayNoteInput").value.trim();

    if (totalRaw === "" && !cleanEntries.length && !anyChecked && !note) {
      delete state.finance.dailyRecords[activeFinanceDate];
      $("#financeDayModal").close();
      save("Dia voltou para o status previsto");
      return;
    }

    const res = recalcFinModalTotal(false);
    const spentVal = totalRaw !== ""
      ? Math.max(0, parseFloat(totalRaw) || 0)
      : res.combined;

    state.finance.dailyRecords[activeFinanceDate] = {
      checkedPlanned,
      entries: cleanEntries,
      manualTotalOverride: Boolean(modalFinManualTotal),
      spent: Math.round(spentVal * 100) / 100,
      note
    };
    $("#financeDayModal").close();
    save("Gasto real lançado e dias restantes redistribuídos!");
  };
}

/* Modo Pessoal: Filtros Unificados & Mapa carregados via app/personal-map.js (v58) */

/* ---------- MODO PESSOAL: QUADROS (VISUAL PRO + EDITAR LISTA ) & RECURSOS AVANÇADOS DO CARTÃO ---------- */
let pboardEventsBound = false;
let modalCompleted = false;
let modalSubtasks = [];
let modalTravelTickets = [];
let modalTravelSegments = [];
let modalMinutes = [];
let editingPersonalColId = null;

function updatePersonalModalDoneBtn() {
  const b = $("#btnHeadDoneToggle");
  if (!b) return;
  b.setAttribute("aria-pressed", String(Boolean(modalCompleted)));
  b.textContent = modalCompleted ? "Concluído" : "☐ Concluir";
  b.classList.toggle("is-done", Boolean(modalCompleted));
}

function populatePersonalModalColumns(selectedId = "") {
  const sel = $("#f-personalCol");
  if (!sel) return;
  const cols = ensurePersonalBoardColumns();
  sel.innerHTML = cols.map(c => `<option value="${esc(c.id)}">${esc(c.title)}</option>`).join("");
  const defCol = cols.find(c => String(c.title || "").trim().toLowerCase() === "assuntos") || cols[0];
  sel.value = (selectedId && cols.some(c => c.id === selectedId)) ? selectedId : (defCol?.id || "");
}

function ensurePersonalCustomTypesInSelect() {
  const sel = $("#f-type");
  if (!sel) return;
  const customs = Array.isArray(state.customPersonalTypes) ? state.customPersonalTypes : [];
  customs.forEach(ct => {
    if (!ct) return;
    if (![...sel.options].some(o => o.value === ct)) {
      const opt = document.createElement("option");
      opt.value = ct;
      opt.textContent = `${ct}`;
      sel.appendChild(opt);
    }
  });
}

function renderPersonalModalSubtasks() {
  const listEl = $("#f-subtasksList");
  const progEl = $("#f-subtasksProgress");
  const barEl = $("#f-subtasksBar");
  const doneCnt = modalSubtasks.filter(s => s.done).length;
  const total = modalSubtasks.length;
  if (progEl) progEl.textContent = total ? `(${doneCnt}/${total})` : "";
  const accChkBadge = $("#pmobAccChkBadge");
  if (accChkBadge) accChkBadge.textContent = total ? `${doneCnt}/${total}` : "0";
  if (barEl) barEl.style.width = `${total ? Math.round((doneCnt / total) * 100) : 0}%`;
  if (!listEl) return;
  if (!total) {
    listEl.innerHTML = `<div class="muted small">Nenhum item no checklist deste cartão.</div>`;
    return;
  }
  const fmtShortDue = iso => {
    const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}` : "";
  };
  /* v194: contexto das opções do item no modal Pessoal (sem etiquetas/responsáveis próprios) */
  const psubOptsCtx = () => ({
    tags: typeof getAllAvailableTags === "function" ? getAllAvailableTags() : [],
    attachments: modalAttachments.filter(a => a && a.id).map(a => ({ id: a.id, fileName: a.fileName || "Anexo" })),
    siblings: modalSubtasks,
    onAttach: () => document.getElementById("f-attachInput")?.click()
  });
  listEl.innerHTML = modalSubtasks.map((st, idx) => {
    const due = String(st.dueDate || "").slice(0, 10);
    const DR = window.MyPlanDateRange;
    const isRange = Boolean(due && st.startDate && DR);
    const dueLabel = DR ? DR.label(st.startDate, due) : fmtShortDue(due);
    const dueTitle = DR ? DR.title(st.startDate, due) : (due ? `Prazo: ${fmtBR(due)}` : "Definir prazo");
    return `
    <div class="pro-subtask-row ${st.done ? "done" : ""} ${due ? "has-due" : ""}" data-psub-row="${idx}">
      <span class="drag-handle subtask-drag-handle" title="Arraste para reordenar">⋮⋮</span>
      <input type="checkbox" data-psub-chk="${idx}" ${st.done ? "checked" : ""}>
      <div class="subtask-main">
        <textarea rows="1" class="pro-subtask-txt pm-checklist-autogrow" data-psub-txt="${idx}" aria-label="Item do checklist">${esc(st.text || "")}</textarea>
        ${window.MyPlanChecklists?.subMetaHtml ? window.MyPlanChecklists.subMetaHtml(st, psubOptsCtx()) : ""}
      </div>
      <span class="subtask-due-wrap ${due ? "has-date" : ""} ${isRange ? "has-range" : ""}">
        <button type="button" class="subtask-due-btn" data-psub-due-trigger="${idx}" title="${esc(dueTitle)}">
          <span class="subtask-due-ico" aria-hidden="true"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='3' y='4' width='18' height='18' rx='2'/><path d='M16 2v4'/><path d='M8 2v4'/><path d='M3 10h18'/></svg></span>${dueLabel ? `<span class="subtask-due-lbl">${esc(dueLabel)}</span>` : ""}
        </button>
        ${due ? `<button type="button" class="subtask-due-clear" data-psub-due-clear="${idx}" title="Remover prazo" aria-label="Remover prazo"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>` : ""}
        <input type="date" class="subtask-due-input" data-psub-due="${idx}" value="${esc(due)}" aria-label="Prazo do item">
      </span>
      ${window.MyPlanChecklists?.subOptsBtnHtml ? window.MyPlanChecklists.subOptsBtnHtml(idx, "data-psub-opts", st) : ""}
      <button type="button" class="icon-btn subtask-promote-btn" data-psub-promote="${idx}" title="Transformar em cartão" aria-label="Transformar em cartão"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><line x1='7' y1='17' x2='17' y2='7'/><polyline points='7 7 17 7 17 17'/></svg></button>
      <button type="button" class="icon-btn" data-psub-del="${idx}" title="Remover item"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
    </div>`;
  }).join("");
  listEl.querySelectorAll("[data-psub-chk]").forEach(cb => {
    cb.onchange = () => {
      const i = parseInt(cb.dataset.psubChk, 10);
      if (modalSubtasks[i]) modalSubtasks[i].done = cb.checked;
      renderPersonalModalSubtasks();
    };
  });
  listEl.querySelectorAll("[data-psub-txt]").forEach(inp => {
    const syncTxt = () => {
      const i = parseInt(inp.dataset.psubTxt, 10);
      if (modalSubtasks[i]) modalSubtasks[i].text = inp.value.trim();
    };
    inp.oninput = syncTxt;
    inp.onchange = syncTxt;
    inp.onkeydown = ev => window.MyPlanUtils?.checklistEnterToBlur?.(ev);
  });
  window.MyPlanUtils?.bindChecklistAutogrow?.(listEl);
  listEl.querySelectorAll("[data-psub-due-trigger]").forEach(btn => {
    btn.onclick = () => {
      const i = parseInt(btn.dataset.psubDueTrigger, 10);
      if (window.MyPlanDateRange && modalSubtasks[i]) {
        const st = modalSubtasks[i];
        window.MyPlanDateRange.open({ anchor: btn, start: st.startDate || "", end: st.dueDate || "", onApply: (s, e) => {
          if (!modalSubtasks[i]) return;
          modalSubtasks[i].dueDate = e;
          if (s) modalSubtasks[i].startDate = s; else delete modalSubtasks[i].startDate;
          renderPersonalModalSubtasks();
        } });
        return;
      }
      const dateInp = listEl.querySelector(`[data-psub-due="${i}"]`);
      if (!dateInp) return;
      if (typeof dateInp.showPicker === "function") {
        try { dateInp.showPicker(); return; } catch {}
      }
      dateInp.focus();
      dateInp.click();
    };
  });
  listEl.querySelectorAll("[data-psub-due]").forEach(inp => {
    inp.onchange = () => {
      const i = parseInt(inp.dataset.psubDue, 10);
      if (modalSubtasks[i]) {
        modalSubtasks[i].dueDate = String(inp.value || "").slice(0, 10);
        renderPersonalModalSubtasks();
      }
    };
  });
  listEl.querySelectorAll("[data-psub-due-clear]").forEach(btn => {
    btn.onclick = () => {
      const i = parseInt(btn.dataset.psubDueClear, 10);
      if (modalSubtasks[i]) {
        modalSubtasks[i].dueDate = "";
        delete modalSubtasks[i].startDate;
        renderPersonalModalSubtasks();
      }
    };
  });
  listEl.querySelectorAll("[data-psub-opts]").forEach(btn => {
    btn.onclick = ev => {
      ev.stopPropagation();
      const i = parseInt(btn.dataset.psubOpts, 10);
      const st = modalSubtasks[i];
      if (!st || !window.MyPlanChecklists?.openSubMenu) return;
      window.MyPlanChecklists.openSubMenu({ anchor: btn, st, ctx: psubOptsCtx(), onChange: () => renderPersonalModalSubtasks() });
    };
  });
  listEl.querySelectorAll("[data-psub-promote]").forEach(btn => {
    btn.onclick = () => {
      const i = parseInt(btn.dataset.psubPromote, 10);
      const sub = modalSubtasks[i];
      if (!sub) return;
      const txtInput = listEl.querySelector(`[data-psub-txt="${i}"]`);
      const liveText = (txtInput ? txtInput.value : sub.text || "").trim();
      if (liveText) sub.text = liveText;
      startPromotePersonalSubtask({
        kind: "card-subtask",
        cardId: editing || "",
        cardName: $("#f-name")?.value?.trim() || "Cartão",
        subtaskId: sub.id || "",
        subtaskIdx: i,
        text: sub.text,
        dueDate: sub.dueDate || ""
      });
    };
  });
  listEl.querySelectorAll("[data-psub-del]").forEach(btn => {
    btn.onclick = () => {
      const i = parseInt(btn.dataset.psubDel, 10);
      modalSubtasks.splice(i, 1);
      renderPersonalModalSubtasks();
    };
  });
  if (modalSubtasks.length > 1 && window.MyPlanChecklists?.bindDragReorder) {
    window.MyPlanChecklists.bindDragReorder(listEl, ".pro-subtask-row", ".subtask-drag-handle", (fromIdx, toIdx) => {
      const [moved] = modalSubtasks.splice(fromIdx, 1);
      modalSubtasks.splice(toIdx, 0, moved);
      renderPersonalModalSubtasks();
    });
  }
}

function renderPersonalModalTravelTickets() {
  const box = $("#f-travelTicketsList");
  const aiBtn = $("#btnActAiReadAttachments");
  if (aiBtn) aiBtn.disabled = (modalAttachments.length + modalTravelTickets.length) === 0;
  if (!box) return;
  if (!modalTravelTickets.length) {
    box.innerHTML = `<div class="muted small" style="padding:2px 0">Nenhum bilhete ou reserva anexado ainda.</div>`;
    return;
  }
  box.innerHTML = modalTravelTickets.map((t, idx) => {
    const href = t.dataUrl || t.url || (t.id && window.FeriasApi?.attachmentHref ? window.FeriasApi.attachmentHref(t) : "");
    return `<div class="pro-ticket-item">
      <div class="pro-ticket-item-main">
        <span></span>
        <div class="pro-ticket-item-info">
          <strong>${esc(t.fileName || "Bilhete")}</strong>
        </div>
      </div>
      <div class="pro-ticket-item-actions">
        ${href ? `<a class="icon-btn" href="${esc(href)}" target="_blank" rel="noopener" title="Abrir"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z'/><circle cx='12' cy='12' r='3'/></svg></a>` : ""}
        <button type="button" class="icon-btn" data-ptk-del="${idx}" title="Remover"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
      </div>
    </div>`;
  }).join("");
  box.querySelectorAll("[data-ptk-del]").forEach(btn => {
    btn.onclick = () => {
      const i = parseInt(btn.dataset.ptkDel, 10);
      modalTravelTickets.splice(i, 1);
      renderPersonalModalTravelTickets();
    };
  });
}

function renderPersonalModalSegments() {
  const box = $("#f-segmentsList");
  const badge = $("#f-segmentsCountBadge");
  if (badge) badge.textContent = `${modalTravelSegments.length} ${modalTravelSegments.length === 1 ? "trecho" : "trechos"}`;
  if (!box) return;
  if (!modalTravelSegments.length) {
    box.innerHTML = `<div class="muted small" style="padding:2px 0">Nenhum trecho cadastrado. Clique em <b>Adicionar Trecho</b> ou use <b>Anexar e Ler com IA</b>.</div>`;
    return;
  }
  box.innerHTML = modalTravelSegments.map((sg, idx) => `
    <div class="pro-seg-card" style="padding:8px 10px;border:1px solid var(--border);border-radius:10px;margin-bottom:6px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
      <div style="min-width:0;flex:1 1 180px">
        <div style="font-weight:700;font-size:0.84rem">${esc(sg.transport || "Avião")}: ${esc(sg.from || "?")} ➔ ${esc(sg.to || "?")}</div>
        <div class="muted small">${sg.departureDate ? fmtShortBR(sg.departureDate) : "Sem data"}${sg.departureTime ? ` ${esc(sg.departureTime)}` : ""}${sg.carrier ? ` · ${esc(sg.carrier)}` : ""}${sg.locator ? ` · Loc: ${esc(sg.locator)}` : ""}</div>
      </div>
      <div class="inline-actions" style="gap:4px">
        <button type="button" class="btn ghost small" data-pseg-wallet="${idx}" title="Abrir na Carteira do Google"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='2' y='5' width='20' height='14' rx='2'/><line x1='2' y1='10' x2='22' y2='10'/></svg> Carteira</button>
        <button type="button" class="icon-btn" data-pseg-del="${idx}" title="Remover trecho" aria-label="Remover trecho"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
      </div>
    </div>`).join("");
  box.querySelectorAll("[data-pseg-wallet]").forEach(btn => {
    btn.onclick = async () => {
      const sg = modalTravelSegments[parseInt(btn.dataset.psegWallet, 10)];
      if (!sg) return;
      try {
        const res = await window.FeriasApi.generateWalletSegmentLink(sg, { name: $("#f-name")?.value || "Viagem" }, state.title || "Ziza");
        if (res?.saveUrl) window.open(res.saveUrl, "_blank", "noopener");
        else toast("Configure Google Wallet em Parâmetros ou use o botão Carteira no topo.");
      } catch (err) { toast("" + (err.message || "Falha ao abrir Carteira.")); }
    };
  });
  box.querySelectorAll("[data-pseg-del]").forEach(btn => {
    btn.onclick = () => {
      modalTravelSegments.splice(parseInt(btn.dataset.psegDel, 10), 1);
      renderPersonalModalSegments();
    };
  });
}

let editingPersonalMinuteIdx = -1;
let acPersonalSegFromCtrl = null;
let acPersonalSegToCtrl = null;

function openPersonalMinuteModal(idx = -1) {
  const dlg = $("#personalMinuteModal");
  if (!dlg) return;
  editingPersonalMinuteIdx = idx;
  const existing = idx >= 0 ? modalMinutes[idx] : null;
  if ($("#pminModalTitle")) $("#pminModalTitle").textContent = existing ? "Editar Ata / Nota" : "Nova Ata / Nota do Cartão";
  if ($("#pmin-title")) $("#pmin-title").value = existing ? (existing.title || "") : `Ata - ${($("#f-name")?.value || "Compromisso").trim()}`;
  if ($("#pmin-body")) $("#pmin-body").value = existing ? (existing.text || "") : "";
  dlg.showModal();
  setTimeout(() => $("#pmin-title")?.focus(), 30);
}

function openPersonalSegmentModal() {
  const dlg = $("#personalSegmentModal");
  if (!dlg) return;
  if (!acPersonalSegFromCtrl && $("#pseg-from") && $("#ac-psegFrom") && window.FeriasMaps?.attachAutocomplete) {
    acPersonalSegFromCtrl = window.FeriasMaps.attachAutocomplete($("#pseg-from"), $("#ac-psegFrom"));
  }
  if (!acPersonalSegToCtrl && $("#pseg-to") && $("#ac-psegTo") && window.FeriasMaps?.attachAutocomplete) {
    acPersonalSegToCtrl = window.FeriasMaps.attachAutocomplete($("#pseg-to"), $("#ac-psegTo"));
  }
  acPersonalSegFromCtrl?.clearSelected?.();
  acPersonalSegToCtrl?.clearSelected?.();
  if ($("#pseg-transport")) $("#pseg-transport").value = "Avião";
  if ($("#pseg-date")) $("#pseg-date").value = $("#f-start")?.value || "";
  if ($("#pseg-from")) $("#pseg-from").value = "";
  if ($("#pseg-to")) $("#pseg-to").value = "";
  if ($("#pseg-time")) $("#pseg-time").value = "";
  if ($("#pseg-carrier")) $("#pseg-carrier").value = "";
  if ($("#pseg-locator")) $("#pseg-locator").value = "";
  dlg.showModal();
  setTimeout(() => $("#pseg-from")?.focus(), 30);
}

function renderPersonalModalMinutes() {
  const box = $("#f-minutesList");
  if (!box) return;
  if (!modalMinutes.length) {
    box.innerHTML = `<div class="muted small">Nenhuma ata registrada neste cartão. Clique em <b>Nova Ata</b> para criar.</div>`;
    return;
  }
  box.innerHTML = modalMinutes.map((m, idx) => `
    <div class="pro-minute-item" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;border:1px solid var(--border);border-radius:10px;margin-bottom:6px">
      <div style="min-width:0;cursor:pointer;flex:1" data-pmin-edit="${idx}">
        <strong style="display:block;font-size:0.84rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z'/><polyline points='14 2 14 8 20 8'/><line x1='16' y1='13' x2='8' y2='13'/><line x1='16' y1='17' x2='8' y2='17'/></svg> ${esc(m.title || "Ata")}</strong>
        <span class="muted small">${m.updatedAt ? new Date(m.updatedAt).toLocaleDateString("pt-BR") : ""}</span>
      </div>
      <div class="inline-actions" style="gap:4px">
        <button type="button" class="icon-btn" data-pmin-edit="${idx}" title="Editar ata" aria-label="Editar ata"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'/></svg></button>
        <button type="button" class="icon-btn" data-pmin-del="${idx}" title="Excluir ata" aria-label="Excluir ata"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='3 6 5 6 21 6'/><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/><path d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/></svg></button>
      </div>
    </div>`).join("");
  box.querySelectorAll("[data-pmin-edit]").forEach(el => {
    el.onclick = () => openPersonalMinuteModal(parseInt(el.dataset.pminEdit, 10));
  });
  box.querySelectorAll("[data-pmin-del]").forEach(btn => {
    btn.onclick = () => {
      const idx = parseInt(btn.dataset.pminDel, 10);
      if (!confirm("Excluir esta ata do cartão?")) return;
      modalMinutes.splice(idx, 1);
      renderPersonalModalMinutes();
    };
  });
}

function openPersonalColModal(colId = null) {
  const dlg = $("#personalColModal");
  if (!dlg) return;
  const cols = ensurePersonalBoardColumns();
  const existing = colId ? cols.find(c => c.id === colId) : null;
  editingPersonalColId = existing ? existing.id : null;
  if ($("#pcolModalTitle")) $("#pcolModalTitle").textContent = existing ? "Editar Lista" : "Nova Lista";
  const nameInp = $("#personalColModal #pcol-name");
  const colorInp = $("#personalColModal #pcol-color");
  if (nameInp) nameInp.value = existing ? existing.title : "";
  if (colorInp) colorInp.value = existing?.color || "#2563eb";
  if ($("#btnPcolDelete")) $("#btnPcolDelete").hidden = !existing || cols.length <= 1;
  window.MyPlanBoardColumns?.syncModalButtons("personal", "pcolArchiveBox", "btnPcolArchive", existing ? existing.id : "");
  dlg.showModal();
  setTimeout(() => nameInp?.focus(), 30);
}

function bindPersonalCardProFeatures() {
  if (window.__myplanPersonalProFeaturesBound) return;
  window.__myplanPersonalProFeaturesBound = true;

  if ($("#btnHeadSave")) $("#btnHeadSave").onclick = () => $("#form")?.requestSubmit();
  if ($("#btnActAiPdf")) $("#btnActAiPdf").onclick = () => $("#actAiFile")?.click();
  if ($("#btnHeadDoneToggle")) {
    $("#btnHeadDoneToggle").onclick = () => {
      modalCompleted = !modalCompleted;
      updatePersonalModalDoneBtn();
      const doneColId = String(state?.params?.personalDoneColumnId || "");
      const cols = ensurePersonalBoardColumns();
      if (modalCompleted && doneColId && cols.some(c => c.id === doneColId) && $("#f-personalCol")) {
        $("#f-personalCol").value = doneColId;
      }
    };
  }
  // v160: menu do WhatsApp no cartão — enviar resumo completo, compartilhar ou copiar o link
  if ($("#btnHeadWhatsApp")) {
    $("#btnHeadWhatsApp").onclick = e => {
      const btn = e.currentTarget;
      const info = () => {
        const trip = editingTripRef || activeTrip;
        const saved = (editing && (trip?.data?.activities || state.activities || []).find(x => x && x.id === editing)) || {};
        const val = id => ($(id)?.value ?? "").toString().trim();
        const card = { ...saved, name: val("#f-name") || saved.name || "", notes: $("#f-notes") ? val("#f-notes") : saved.notes, start: val("#f-start") || saved.start || "", end: val("#f-end") || val("#f-start") || saved.end || "" };
        const cols = ensurePersonalBoardColumns();
        const col = cols.find(c => c.id === (saved.personalColId || ""));
        return { trip, card, mode: "personal", listName: col?.title || "", done: Boolean(saved.completed) };
      };
      if (window.MyPlanCardShare) window.MyPlanCardShare.open(btn, info);
    };
  }
  if ($("#btnHeadNewMinute")) $("#btnHeadNewMinute").onclick = () => openPersonalMinuteModal(-1);
  if ($("#btnActNewMinute")) $("#btnActNewMinute").onclick = () => openPersonalMinuteModal(-1);
  if ($("#btnPminClose")) $("#btnPminClose").onclick = () => $("#personalMinuteModal")?.close();
  if ($("#btnPminCancel")) $("#btnPminCancel").onclick = () => $("#personalMinuteModal")?.close();
  if ($("#personalMinuteForm")) {
    $("#personalMinuteForm").onsubmit = e => {
      e.preventDefault();
      const title = ($("#pmin-title")?.value || "").trim();
      if (!title) return;
      const text = $("#pmin-body")?.value || "";
      const nowIso = new Date().toISOString();
      if (editingPersonalMinuteIdx >= 0 && modalMinutes[editingPersonalMinuteIdx]) {
        modalMinutes[editingPersonalMinuteIdx].title = title;
        modalMinutes[editingPersonalMinuteIdx].text = text;
        modalMinutes[editingPersonalMinuteIdx].updatedAt = nowIso;
        toast("Ata atualizada!");
      } else {
        modalMinutes.push({ id: "pmin_" + uid(), title, text, createdAt: nowIso, updatedAt: nowIso });
        toast("Ata adicionada ao cartão!");
      }
      $("#personalMinuteModal")?.close();
      renderPersonalModalMinutes();
    };
  }

  // Checklist do Cartão
  const addSub = () => {
    const inp = $("#f-newSubtask");
    const txt = (inp?.value || "").trim();
    if (!txt) return;
    modalSubtasks.push({ id: uid(), text: txt, done: false });
    inp.value = "";
    renderPersonalModalSubtasks();
        if (inp && document.activeElement === inp) requestAnimationFrame(() => inp.scrollIntoView({ block: "center", inline: "nearest" }));
  };
  if ($("#btnActAddSubtask")) $("#btnActAddSubtask").onclick = addSub;
  if ($("#f-newSubtask")) {
    $("#f-newSubtask").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); addSub(); } };
  }

  // Quick Add / Edit List & Quick Add Custom Personal Type
  if ($("#btnActQuickAddCol")) $("#btnActQuickAddCol").onclick = () => openPersonalColModal(null);
  if ($("#btnActQuickEditCol")) $("#btnActQuickEditCol").onclick = () => openPersonalColModal($("#f-personalCol")?.value || null);
  if ($("#btnPboardAddCol")) $("#btnPboardAddCol").onclick = () => openPersonalColModal(null);
  if ($("#btnParamAddPersonalCol")) $("#btnParamAddPersonalCol").onclick = () => openPersonalColModal(null);
  if ($("#btnActQuickAddType")) {
    $("#btnActQuickAddType").onclick = () => {
      if ($("#ptype-name")) $("#ptype-name").value = "";
      $("#personalCustomTypeModal")?.showModal();
      setTimeout(() => $("#ptype-name")?.focus(), 30);
    };
  }
  if ($("#btnPtypeClose")) $("#btnPtypeClose").onclick = () => $("#personalCustomTypeModal")?.close();
  if ($("#btnPtypeCancel")) $("#btnPtypeCancel").onclick = () => $("#personalCustomTypeModal")?.close();
  if ($("#personalCustomTypeForm")) {
    $("#personalCustomTypeForm").onsubmit = e => {
      e.preventDefault();
      const clean = ($("#ptype-name")?.value || "").trim();
      if (!clean) return;
      if (!Array.isArray(state.customPersonalTypes)) state.customPersonalTypes = [];
      if (!state.customPersonalTypes.includes(clean)) state.customPersonalTypes.push(clean);
      ensurePersonalCustomTypesInSelect();
      if ($("#f-type")) { $("#f-type").value = clean; toggleTrip(); }
      $("#personalCustomTypeModal")?.close();
      toast(`Tipo "${clean}" adicionado!`);
    };
  }

  // Modal Editar / Criar Lista (Personal Quadros)
  if ($("#btnPcolClose")) $("#btnPcolClose").onclick = () => $("#personalColModal")?.close();
  if ($("#btnPcolCancel")) $("#btnPcolCancel").onclick = () => $("#personalColModal")?.close();
  if ($("#btnPcolDelete")) {
    $("#btnPcolDelete").onclick = () => {
      if (!editingPersonalColId) return;
      const cols = ensurePersonalBoardColumns();
      if (cols.length <= 1) return;
      if (!confirm("Excluir esta lista dos Quadros Pessoais? Os cartões serão movidos para a primeira lista.")) return;
      state.personalColumns = cols.filter(c => c.id !== editingPersonalColId);
      const fb = state.personalColumns[0].id;
      (state.activities || []).forEach(a => { if (a.personalColId === editingPersonalColId) a.personalColId = fb; });
      $("#personalColModal")?.close();
      editingPersonalColId = null;
      populatePersonalModalColumns(fb);
      save("Lista removida dos Quadros.");
    };
  }
  // v118: arquivar coluna / arquivar e recriar com o mesmo nome
  const bindPcolArchive = (btnId, recreate) => {
    if (!$(btnId)) return;
    $(btnId).onclick = () => {
      const id = editingPersonalColId;
      if (!id) return;
      $("#personalColModal")?.close();
      editingPersonalColId = null;
      ensurePersonalBoardColumns();
      if (window.MyPlanBoardColumns?.runArchive("personal", id, recreate)) populatePersonalModalColumns();
    };
  };
  bindPcolArchive("#btnPcolArchive", false);
  bindPcolArchive("#btnPcolArchiveRecreate", true);
  if ($("#personalColForm")) {
    $("#personalColForm").onsubmit = e => {
      e.preventDefault();
      const title = ($("#personalColModal #pcol-name")?.value || "").trim();
      if (!title) return;
      const color = $("#personalColModal #pcol-color")?.value || "#2563eb";
      const cols = ensurePersonalBoardColumns();
      const wasEdit = Boolean(editingPersonalColId);
      let activeColId = editingPersonalColId;
      if (editingPersonalColId) {
        const c = cols.find(x => x.id === editingPersonalColId);
        if (c) { c.title = title; c.color = color; }
      } else {
        activeColId = "pcol_" + uid();
        cols.push({ id: activeColId, title, color });
      }
      editingPersonalColId = null;
      $("#personalColModal")?.close();
      populatePersonalModalColumns(activeColId);
      save(wasEdit ? `Lista "${title}" atualizada!` : `Lista "${title}" criada!`);
    };
  }

  // Ler anexos com IA e inserir na Descrição (preservando texto existente!)
  if ($("#btnActAiReadAttachments")) {
    $("#btnActAiReadAttachments").onclick = async () => {
      const allAtts = [...modalAttachments, ...modalTravelTickets];
      if (!allAtts.length) return toast("Anexe pelo menos 1 arquivo antes de ler com IA.");
      const btn = $("#btnActAiReadAttachments");
      const stEl = $("#f-aiReadStatus");
      const origTxt = btn.textContent;
      btn.disabled = true;
      btn.textContent = "Lendo anexos com IA...";
      if (stEl) {
        stEl.hidden = false;
        stEl.className = "modal-ai-status is-loading";
        stEl.innerHTML = `<span class="ai-spinner" aria-hidden="true"></span><span>Analisando ${allAtts.length} anexo(s) com Gemini AI...</span>`;
      }
      try {
        const res = await window.FeriasApi.aiSummarizeAttachments({
          cardTitle: ($("#f-name")?.value || "").trim(),
          attachments: allAtts.map(a => ({ id: a.id || "", fileName: a.fileName || a.name || "", mimeType: a.mimeType || "", isLink: Boolean(a.url && !a.id), url: a.url || "", dataUrl: a.dataUrl || "" }))
        });
        const summary = String(res?.summary || "").trim();
        if (!summary) throw new Error("A IA não retornou resumo.");
        const notesEl = $("#f-notes");
        if (notesEl) {
          const cur = notesEl.value || "";
          notesEl.value = !cur.trim() ? summary : (cur.replace(/\s+$/, "") + "\n\n" + summary);
        }
        if (stEl) { stEl.className = "modal-ai-status"; stEl.textContent = "Resumo inserido na Descrição."; }
        toast("Resumo dos anexos inserido na Descrição!");
      } catch (err) {
        if (stEl) { stEl.className = "modal-ai-status is-error"; stEl.textContent = "" + (err.message || "Falha ao ler anexos."); }
        toast("" + (err.message || "Falha ao ler anexos."));
      } finally {
        btn.disabled = (modalAttachments.length + modalTravelTickets.length) === 0;
        btn.textContent = origTxt;
      }
    };
  }

  // Detalhes da Viagem: Bilhetes IA incremental + Apenas Anexar + Adicionar Trecho
  const uploadPersonalTickets = async (files, useAi) => {
    if (!files.length) return;
    const stEl = $("#f-ticketStatus");
    const tripId = activeTrip?.id || "local";
    const actId = editing || "draft";
    if (stEl) {
      stEl.hidden = false;
      stEl.className = "modal-ai-status is-loading";
      stEl.innerHTML = `<span class="ai-spinner" aria-hidden="true"></span><span>${useAi ? "Anexando e lendo bilhetes com IA..." : "Anexando bilhetes..."}</span>`;
    }
    const aiFilesPayload = [];
    for (const f of files) {
      try {
        const up = await window.FeriasApi.uploadAttachment(tripId, actId, f);
        if (up?.id) personalModalTempAttIds.push(up.id);
        modalTravelTickets.push({ ...up, fileName: up.fileName || f.name, mimeType: up.mimeType || f.type || "" });
        if (useAi && typeof fileToBase64Obj === "function") {
          aiFilesPayload.push(await fileToBase64Obj(f));
        }
      } catch (err) { toast("" + (err.message || err)); }
    }
    renderPersonalModalTravelTickets();
    if (useAi && aiFilesPayload.length && window.FeriasApi?.aiAnalyzeTickets) {
      try {
        const res = await window.FeriasApi.aiAnalyzeTickets({ files: aiFilesPayload, existingSegments: modalTravelSegments });
        const segs = Array.isArray(res?.segments) ? res.segments : [];
        segs.forEach(sg => { if (sg && typeof sg === "object") modalTravelSegments.push(sg); });
        renderPersonalModalSegments();
        if (stEl) { stEl.className = "modal-ai-status"; stEl.textContent = `${segs.length} trecho(s) extraído(s) incrementalmente!`; }
        toast(`${segs.length} trecho(s) adicionado(s) sem sobrescrever!`);
      } catch (err) {
        if (stEl) { stEl.className = "modal-ai-status is-error"; stEl.textContent = "" + (err.message || "Falha na leitura IA."); }
      }
    } else if (stEl) {
      stEl.className = "modal-ai-status";
      stEl.textContent = `${files.length} bilhete(s) anexado(s).`;
    }
  };
  if ($("#btnActTicketsAiUpload")) $("#btnActTicketsAiUpload").onclick = () => $("#f-ticketsAiInput")?.click();
  if ($("#btnActTicketsOnlyUpload")) $("#btnActTicketsOnlyUpload").onclick = () => $("#f-ticketsOnlyInput")?.click();
  if ($("#f-ticketsAiInput")) $("#f-ticketsAiInput").onchange = async e => { await uploadPersonalTickets([...(e.target.files || [])], true); e.target.value = ""; };
  if ($("#f-ticketsOnlyInput")) $("#f-ticketsOnlyInput").onchange = async e => { await uploadPersonalTickets([...(e.target.files || [])], false); e.target.value = ""; };
  if ($("#btnActAddSegment")) {
    $("#btnActAddSegment").onclick = () => openPersonalSegmentModal();
  }
  if ($("#btnPsegClose")) $("#btnPsegClose").onclick = () => $("#personalSegmentModal")?.close();
  if ($("#btnPsegCancel")) $("#btnPsegCancel").onclick = () => $("#personalSegmentModal")?.close();
  if ($("#personalSegmentForm")) {
    $("#personalSegmentForm").onsubmit = e => {
      e.preventDefault();
      const transport = ($("#pseg-transport")?.value || "Avião").trim();
      const from = ($("#pseg-from")?.value || "").trim();
      const to = ($("#pseg-to")?.value || "").trim();
      if (!from && !to) return toast("Informe a origem ou o destino do trecho.");
      const departureDate = ($("#pseg-date")?.value || "").trim();
      const departureTime = ($("#pseg-time")?.value || "").trim();
      const carrier = ($("#pseg-carrier")?.value || "").trim();
      const locator = ($("#pseg-locator")?.value || "").trim();
      modalTravelSegments.push({ transport, from, to, departureDate, departureTime, carrier, locator });
      $("#personalSegmentModal")?.close();
      renderPersonalModalSegments();
      toast("Trecho adicionado!");
    };
  }

  // Arquivar / Desarquivar Cartão Pessoal
  if ($("#btnActArchive")) {
    $("#btnActArchive").onclick = async () => {
      if (!editing) return;
      const ctx = findActivityContext(editing);
      if (!ctx?.activity) return;
      if (ctx.trip?.role === "viewer") return toast("Somente visualização.");
      const nextArch = !Boolean(ctx.activity.archived);
      ctx.activity.archived = nextArch;
      ctx.activity.archivedAt = nextArch ? new Date().toISOString() : "";
      if (!nextArch) window.MyPlanBoardColumns?.detachCardFromArchivedColumn(ctx.data, ctx.activity, "personal");
      $("#modal")?.close();
      await saveTripRecord(ctx.trip, nextArch ? `Cartão "${ctx.activity.name || "Sem título"}" arquivado!` : `Cartão desarquivado!`);
    };
  }
}

function ensurePersonalBoardColumns() {
  if (!Array.isArray(state.personalColumns) || !state.personalColumns.length) {
    state.personalColumns = [
      { id: "pcol_assuntos", title: "Assuntos", color: "#64748b" },
      { id: "pcol_plan",     title: "Planejando", color: "#0284c7" },
      { id: "pcol_conf",     title: "Reservado / Confirmado", color: "#2563eb" },
      { id: "pcol_done",     title: "Concluído", color: "#10b981" }
    ];
  }
  return state.personalColumns;
}

function isPersonalCardDone(a, colsOpt = null, paramsOpt = null) {
  if (!a || typeof a !== "object") return false;
  if (a.completed === true) return true;
  const p = paramsOpt || state?.params || {};
  const doneColId = String(p.personalDoneColumnId || "");
  if (doneColId && a.personalColId === doneColId) return true;
  return false;
}

function togglePersonalCardDone(cardId) {
  const ctx = findActivityContext(cardId);
  if (!ctx?.activity) return;
  if (ctx.trip?.role === "viewer") return toast("Planejamento compartilhado somente para visualização.");
  const a = ctx.activity;
  const tgtData = ctx.data || state;
  const cols = (Array.isArray(tgtData.personalColumns) && tgtData.personalColumns.length)
    ? tgtData.personalColumns
    : ensurePersonalBoardColumns();
  const params = tgtData.params || state.params || {};
  const doneColId = String(params.personalDoneColumnId || "");
  const validDoneCol = doneColId ? cols.find(c => c.id === doneColId) : null;
  const currentlyDone = isPersonalCardDone(a, cols, params);

  if (!currentlyDone) {
    if (!validDoneCol || a.personalColId !== validDoneCol.id) {
      a.prevPersonalColId = a.personalColId || cols[0]?.id || "";
    }
    a.completed = true;
    if (validDoneCol) {
      a.personalColId = validDoneCol.id;
      saveTripRecord(ctx.trip, `"${a.name || "Cartão"}" concluído e movido para "${validDoneCol.title}"!`);
    } else {
      saveTripRecord(ctx.trip, `"${a.name || "Cartão"}" marcado como concluído!`);
    }
    return;
  }

  a.completed = false;
  if (validDoneCol && a.personalColId === validDoneCol.id) {
    if (a.prevPersonalColId && cols.some(c => c.id === a.prevPersonalColId && c.id !== validDoneCol.id)) {
      a.personalColId = a.prevPersonalColId;
    } else {
      const fb = cols.find(c => c.id !== validDoneCol.id);
      if (fb) a.personalColId = fb.id;
    }
  }
  saveTripRecord(ctx.trip, `"${a.name || "Cartão"}" reaberto.`);
}

/* ---------- v156: MINHA AGENDA — ponte entre a agenda (agenda.js) e os cartões dos dois modos ---------- */
function agendaOtherMode(tr) {
  if (!tr || !(tr.mode || tr.data?.mode)) return false;
  return getTripMode(tr) !== (appMode === "professional" ? "professional" : "personal");
}
function agendaModeTrips() {
  const mode = appMode === "professional" ? "professional" : "personal";
  const seen = new Set();
  const out = [];
  const add = (t, force) => {
    if (!t || !t.id || seen.has(t.id) || (!force && isExampleTrip(t))) return;
    seen.add(t.id);
    out.push({ id: t.id, name: t.name || t.data?.title || "", mode: getTripMode(t) });
  };
  if (activeTrip) add(activeTrip, true);
  getSelectedTrips().forEach(t => add(t, true));
  (tripsCache.ownTrips || []).forEach(t => add(t));
  (tripsCache.sharedTrips || []).forEach(t => add(t));
  loadedTripsMap.forEach(t => add(t));
  // projetos do outro modo entram por último (a Agenda os mostra num grupo próprio, com caixinha)
  return out.sort((a, b) => (a.mode === mode ? 0 : 1) - (b.mode === mode ? 0 : 1));
}
window.MyPlanAgendaHost = {
  otherMode: agendaOtherMode,
  mode: () => (appMode === "professional" ? "professional" : "personal"),
  listProjects: agendaModeTrips,
  activeId: () => activeTrip?.id || "",
  selectedIds: () => {
    const ids = getSelectedTrips().map(t => t.id).filter(Boolean);
    return ids.length ? ids : (activeTrip ? [activeTrip.id] : []);
  },
  getProject(id) {
    if (activeTrip && id === activeTrip.id) { activeTrip.data = state; return activeTrip; }
    return loadedTripsMap.get(id) || null;
  },
  async loadProject(id, force) {
    if (!id || (activeTrip && id === activeTrip.id)) return activeTrip;
    // projetos abertos no app não são recarregados (podem ter envio pendente)
    if (force && loadedTripsMap.has(id) && !selectedTripIds.includes(id)) loadedTripsMap.delete(id);
    try { return await resolveTripRefById(id); } catch { return null; }
  },
  isDone(a, tr) {
    if (agendaOtherMode(tr)) return Boolean(a.completed);
    if (appMode === "professional") return Boolean(window.MyPlanHubCore?.isCardDone?.(a, tr?.data));
    return isPersonalCardDone(a, null, tr?.data?.params || state?.params);
  },
  toggleDone(cardId) {
    if (appMode === "professional") return window.MyPlanPro?.toggleProCardDone?.(cardId);
    return togglePersonalCardDone(cardId);
  },
  save: (tr, msg) => saveTripRecord(tr, msg || ""),
  openCard(cardId, tripId) {
    // cartão de projeto do outro modo: troca de modo e abre (como o link da IA)
    const otherTr = tripId ? (loadedTripsMap.get(tripId) || (activeTrip?.id === tripId ? activeTrip : null)) : null;
    if (agendaOtherMode(otherTr)) return window.MyPlanAgendaHost.openLink(tripId, getTripMode(otherTr), cardId);
    if (appMode === "professional") return window.MyPlanHubCore?.openCard?.(cardId);
    return window.openModal?.(cardId);
  },
  createCard(tr, f = {}) {
    if (!tr || tr.role === "viewer") { toast("Planejamento compartilhado somente para visualização."); return null; }
    const d = tr === activeTrip ? state : tr.data;
    if (!d) return null;
    if (!Array.isArray(d.activities)) d.activities = [];
    const day = f.start || fmtISO(new Date());
    const base = { id: uid(), name: String(f.name || "").slice(0, 200), start: day, end: f.end || day, startTime: f.startTime || "", endTime: f.endTime || "", subtasks: [], attachments: [], notes: "", tags: [], createdAt: new Date().toISOString() };
    let card;
    if (getTripMode(tr) === "professional") {
      const cols = Array.isArray(d.columns) && d.columns.length ? d.columns : (window.PRO_DEFAULT_COLUMNS || []);
      const doneId = String(d.params?.doneColumnId || "");
      const col = cols.find(c => c.id !== doneId && c.id !== "done") || cols[0];
      const colId = col?.id || "";
      const orders = d.activities.filter(x => x && x.columnId === colId).map(x => Number(x.order) || 0);
      card = { ...base, type: f.type || "Tarefa", columnId: colId, order: orders.length ? Math.min(...orders) - 1 : 0, priority: "Média", progress: 0, client: "", assignee: "", location: "", coverColor: "", labels: [], finDirection: "none", amount: 0, actualAmount: 0, finStatus: "Previsto" };
      const me = window.FeriasApi?.getUser?.();
      if (me?.name) card.assignee = me.name;
    } else {
      const cols = Array.isArray(d.personalColumns) && d.personalColumns.length ? d.personalColumns : [{ id: "" }];
      const doneId = String(d.params?.personalDoneColumnId || "");
      const col = cols.find(c => c.id !== doneId) || cols[0];
      card = { ...base, type: f.type === "Reunião" ? "Evento" : (f.type || "Evento"), personalColId: col?.id || "", completed: false, charges: 0, extraCost: 0, includeRouteCost: true, tickets: [] };
    }
    d.activities.unshift(card);
    return card;
  },
  me() {
    const u = window.FeriasApi?.getUser?.() || {};
    const email = String(u.email || "");
    return [u.name, u.nickname, email, email.split("@")[0]].map(x => String(x || "").trim()).filter(Boolean);
  },
  toast: m => { if (m) toast(m); },
  uid: () => uid(),
  /* v167: links da IA "Ziza" abrem o projeto/cartão dentro do app, sem recarregar a página */
  async openLink(tripId, mode, cardId) {
    if ((mode === "professional" || mode === "personal") && mode !== appMode) await setAppMode(mode);
    if (tripId && activeTrip?.id !== tripId) await openTripById(tripId);
    if (cardId) setTimeout(() => window.MyPlanAgendaHost.openCard(cardId), 350);
    return Boolean(!tripId || activeTrip?.id === tripId);
  },
  context: () => {
    const pro = document.getElementById("proCardModal");
    const per = document.getElementById("modal");
    const cardId = pro?.open ? String(window.MyPlanOpenCardId || "") : per?.open ? String(editing || "") : "";
    return { tripId: activeTrip?.id || "", cardId };
  }
};

function loadAgendaModule() {
  const U = window.MyPlanUtils;
  if (!document.getElementById("agendaCss")) {
    const link = document.createElement("link");
    link.id = "agendaCss";
    link.rel = "stylesheet";
    link.href = "agenda.css?v=180";
    document.head.appendChild(link);
  }
  if (!U?.loadLazyModule) return Promise.resolve(null);
  return U.loadLazyModule("agendaCore").then(c => (c ? U.loadLazyModule("agenda") : null));
}
function openAgendaView(viewId, fromRender = false) {
  const host = document.getElementById("view-" + viewId);
  if (!host) return;
  loadAgendaModule().then(m => {
    if (!m) { if (!fromRender) toast("Não foi possível carregar a agenda. Verifique a conexão."); return; }
    if (!host.classList.contains("active")) return;
    if (fromRender) m.render(host); else m.open(host);
  });
}
window.MyPlanAgendaLoader = { load: loadAgendaModule, open: openAgendaView };

function renderPersonalBoardPrefs() {
  const cols = ensurePersonalBoardColumns();
  const sel = $("#p-doneColumnId");
  if (sel) {
    const curVal = String(state?.params?.personalDoneColumnId || "");
    sel.innerHTML = `<option value="">Manter na lista atual</option>`
      + cols.map(c => `<option value="${esc(c.id)}"${c.id === curVal ? " selected" : ""}>${esc(c.title)}</option>`).join("");
    sel.value = cols.some(c => c.id === curVal) ? curVal : "";
    sel.onchange = () => {
      if (!state.params) state.params = {};
      state.params.personalDoneColumnId = sel.value || "";
      const chosen = cols.find(c => c.id === sel.value);
      save(chosen
        ? `Tarefas concluídas serão movidas automaticamente para "${chosen.title}".`
        : "Tarefas concluídas permanecerão na lista atual.");
    };
  }
  const addBtn = $("#btnParamAddPersonalCol");
  if (addBtn && !addBtn.dataset.boundPcol) {
    addBtn.dataset.boundPcol = "1";
    addBtn.onclick = () => openPersonalColModal(null);
  }
  const mgr = $("#personalColumnsManager");
  if (mgr) {
    mgr.innerHTML = cols.map((c, idx) => `
      <div class="pro-col-mgr-row">
        <input type="color" data-permcol-color="${esc(c.id)}" value="${esc(c.color || "#2563eb")}" aria-label="Cor da lista">
        <input type="text" data-permcol-name="${esc(c.id)}" value="${esc(c.title)}" aria-label="Nome da lista">
        <button type="button" class="icon-btn" data-permcol-up="${idx}" ${idx === 0 ? "disabled" : ""} title="Subir">▲</button>
        <button type="button" class="icon-btn" data-permcol-down="${idx}" ${idx === cols.length - 1 ? "disabled" : ""} title="Descer">▼</button>
        <button type="button" class="icon-btn" data-permcol-del="${esc(c.id)}" ${cols.length <= 1 ? "disabled" : ""} title="Remover"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><polyline points='3 6 5 6 21 6'/><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/><path d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/></svg></button>
      </div>`).join("");

    mgr.querySelectorAll("[data-permcol-color]").forEach(el => {
      el.onchange = () => {
        const col = cols.find(x => x.id === el.dataset.permcolColor);
        if (col) { col.color = el.value; save("Cor da lista atualizada!"); }
      };
    });
    mgr.querySelectorAll("[data-permcol-name]").forEach(el => {
      el.onchange = () => {
        const col = cols.find(x => x.id === el.dataset.permcolName);
        if (col && el.value.trim()) { col.title = el.value.trim(); save("Lista renomeada!"); }
      };
    });
    mgr.querySelectorAll("[data-permcol-up]").forEach(b => {
      b.onclick = () => {
        const i = parseInt(b.dataset.permcolUp, 10);
        if (i > 0) { const [m] = cols.splice(i, 1); cols.splice(i - 1, 0, m); save("Ordem das listas atualizada!"); }
      };
    });
    mgr.querySelectorAll("[data-permcol-down]").forEach(b => {
      b.onclick = () => {
        const i = parseInt(b.dataset.permcolDown, 10);
        if (i < cols.length - 1) { const [m] = cols.splice(i, 1); cols.splice(i + 1, 0, m); save("Ordem das listas atualizada!"); }
      };
    });
    mgr.querySelectorAll("[data-permcol-del]").forEach(b => {
      b.onclick = () => {
        if (cols.length <= 1) return toast("Mantenha ao menos 1 lista nos Quadros.");
        const target = cols.find(c => c.id === b.dataset.permcolDel);
        if (!target) return;
        const count = (state.activities || []).filter(a => a.personalColId === target.id).length;
        const msg = count > 0
          ? `Excluir a lista "${target.title}" e mover ${count} cartão(ões) para a primeira lista?`
          : `Excluir a lista "${target.title}" dos Quadros Pessoais?`;
        if (!confirm(msg)) return;
        state.personalColumns = cols.filter(c => c.id !== target.id);
        const fb = state.personalColumns[0].id;
        (state.activities || []).forEach(a => { if (a.personalColId === target.id) a.personalColId = fb; });
        if (state.params?.personalDoneColumnId === target.id) state.params.personalDoneColumnId = "";
        save(`Lista "${target.title}" removida!`);
      };
    });
  }
}

function bindPersonalBoardEvents() {
  bindPersonalCardProFeatures();
  if (pboardEventsBound) return;
  pboardEventsBound = true;
  if ($("#pboardSearch")) {
    $("#pboardSearch").oninput = () => {
      if (typeof personalUnifiedFilter !== "undefined") {
        personalUnifiedFilter.search = ($("#pboardSearch").value || "").trim().toLowerCase();
        if ($("#pf-search")) $("#pf-search").value = $("#pboardSearch").value || "";
        if (typeof updatePersonalUnifiedFilterBadge === "function") updatePersonalUnifiedFilterBadge();
      }
      renderPersonalBoard();
    };
  }
  if ($("#btnPboardAddCard")) $("#btnPboardAddCard").onclick = () => openModal();
  if ($("#btnPboardAddCol")) $("#btnPboardAddCol").onclick = () => openPersonalColModal(null);
}

function renderPersonalBoard() {
  bindPersonalBoardEvents();
  const host = $("#personalBoardCols");
  if (!host) return;
  const cols = ensurePersonalBoardColumns();
  const q = ($("#pboardSearch")?.value || "").trim().toLowerCase();
  const allPersonalPool = sorted();
  const acts = applyPersonalUnifiedFilter(allPersonalPool).filter(a => {
    if (!q) return true;
    const relTxt = window.MyPlanCardRelations?.getRelatedSearchText ? window.MyPlanCardRelations.getRelatedSearchText(a, allPersonalPool) : "";
    const hay = [a.name || "", a.notes || "", a.from || "", a.to || "", a.location || "", a.type || "", relTxt, ...(Array.isArray(a.tags) ? a.tags : [])].join(" ").toLowerCase();
    return hay.includes(q);
  });

  const colIds = new Set(cols.map(c => c.id));
  const defaultColId = cols[0].id;
  const today = fmtISO(new Date());
  const soon = fmtISO(new Date(Date.now() + 3 * DAY));

  host.innerHTML = cols.map(col => {
    const items = acts.filter(a => {
      const cid = (a.personalColId && colIds.has(a.personalColId)) ? a.personalColId : defaultColId;
      return cid === col.id;
    });
    const cardsHtml = items.length
      ? items.map(a => {
          const info = getTypeInfoAny(a);
          const done = isPersonalCardDone(a, cols, state?.params);
          const due = a.end || a.start;
          let dueCls = "";
          if (done) dueCls = "due-ok";
          else if (!a.start) dueCls = "";
          else if (due < today) dueCls = "due-late";
          else if (due <= soon) dueCls = "due-soon";

          const dt = a.start ? (a.end && a.end !== a.start ? `${fmtShortBR(a.start)}–${fmtShortBR(a.end)}` : fmtShortBR(a.start)) : "";
          const route = (a.from || a.to) ? `${a.from || "?"} ➔ ${a.to || "?"}` : (a.location || "");
          const subs = Array.isArray(a.subtasks) ? a.subtasks : [];
          const subsDone = subs.filter(s => s.done).length;
          const pct = done ? 100 : (subs.length ? Math.round((subsDone / subs.length) * 100) : 0);
          const attCnt = (Array.isArray(a.attachments) ? a.attachments.length : 0) + (Array.isArray(a.travelDetails?.tickets) ? a.travelDetails.tickets.length : 0);
          const minCnt = Array.isArray(a.minutes) ? a.minutes.length : 0;
          const relCards = window.MyPlanCardRelations?.resolveRelatedCards ? window.MyPlanCardRelations.resolveRelatedCards(a, allPersonalPool) : [];
          const tags = Array.isArray(a.tags) ? a.tags.slice(0, 3) : [];
          const costInfo = calc(a);
          const totalCost = (costInfo?.total || 0) + (costInfo?.extra || 0);
          const curColId = (a.personalColId && colIds.has(a.personalColId)) ? a.personalColId : defaultColId;
          const moveOpts = cols.map(mc => `<option value="${esc(mc.id)}"${mc.id === curColId ? " selected" : ""}>${esc(mc.title)}</option>`).join("");
          const typeColStyle = info.isCustom && info.color ? ` style="--t-color:${esc(info.color)}"` : "";

          return `<article class="pro-card pboard-card${done ? " is-done" : ""}" draggable="true" data-pb-card="${esc(a.id)}"${typeColStyle}>
            ${tags.length ? `<div class="pro-card-labels">${tags.map(tg => `<span class="pro-lbl-pill pboard-tag-pill">#${esc(tg)}</span>`).join("")}</div>` : ""}
            <div class="pro-card-top">
              <div class="pro-card-title" style="display:flex;align-items:flex-start;gap:7px">
                <button type="button" class="pro-done-btn${done ? " is-done" : ""}" data-pb-toggle-done="${esc(a.id)}" title="${done ? "Reabrir tarefa" : "Marcar como concluída"}" aria-label="${done ? "Reabrir tarefa" : "Marcar como concluída"}" aria-pressed="${done ? "true" : "false"}"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></button>
                <span>${info.icon || ""} ${esc(a.name || "Sem título")}</span>
              </div>
              <span class="chip ${info.cls || ""}"${typeColStyle}>${esc(info.short || a.type || "Evento")}</span>
            </div>
            ${(route || a.startTime) ? `<div class="pro-card-sub">
              ${route ? `<span><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z'/><circle cx='12' cy='10' r='3'/></svg> ${esc(route)}</span>` : ""}
              ${a.startTime ? `<span><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='12' r='10'/><polyline points='12 6 12 12 16 14'/></svg> ${esc(a.startTime)}</span>` : ""}
            </div>` : ""}
            <div class="pro-card-meta">
              ${dt ? `<span class="pro-due-chip ${dueCls}"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='3' y='4' width='18' height='18' rx='2'/><path d='M16 2v4'/><path d='M8 2v4'/><path d='M3 10h18'/></svg> ${esc(dt)}</span>` : `<span class="pro-due-chip"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='12' r='10'/><polyline points='12 6 12 12 16 14'/></svg> Sem data</span>`}
              ${totalCost > 0 ? `<span class="pro-fin-chip fin-out">${esc(money(totalCost))}</span>` : ""}
              ${subs.length ? `<span class="pro-chk-chip"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='3' y='3' width='18' height='18' rx='2'/><path d='m9 12 2 2 4-4'/></svg> ${subsDone}/${subs.length}</span>` : ""}
              ${attCnt ? `<span class="pro-chk-chip"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48'/></svg> ${attCnt}</span>` : ""}
              ${minCnt ? `<span class="pro-chk-chip"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z'/><polyline points='14 2 14 8 20 8'/><line x1='16' y1='13' x2='8' y2='13'/><line x1='16' y1='17' x2='8' y2='17'/></svg> ${minCnt}</span>` : ""}
              ${relCards.length ? `<button type="button" class="pro-rel-chip" data-pb-rel="${esc(a.id)}" title="Relacionados: ${esc(relCards.map(r => r.name || "Sem título").join(", "))}"><svg class='mp-ico' viewBox='0 0 24 24' width='12' height='12' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71'/><path d='M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'/></svg> ${relCards.length}</button>` : ""}
              ${getTripBadgeHTML(a)}
            </div>
            ${pct > 0 ? `<div class="pro-card-prog" title="Progresso: ${pct}%"><i style="width:${pct}%"></i></div>` : ""}
            <div class="pro-card-move-row">
              <span class="muted" style="font-size:0.7rem">${done ? "Concluído" : (subs.length ? `${pct}%` : "")}</span>
              <select class="pro-card-move-select" data-pb-move-card="${esc(a.id)}" title="Mover para outra lista" aria-label="Mover cartão para outra lista">${moveOpts}</select>
            </div>
          </article>`;
        }).join("")
      : `<div class="muted small" style="text-align:center;padding:18px 8px;border:1px dashed var(--border);border-radius:10px">Arraste cartões para cá</div>`;

    return `<section class="pro-col" data-pb-col="${esc(col.id)}" style="--col-c:${esc(col.color || "#2563eb")}">
      <header class="pro-col-head">
        <div class="pro-col-title-wrap">
          <span class="pro-col-title">${esc(col.title)}</span>
          <span class="pro-col-count">${items.length}</span>
        </div>
        <div class="inline-actions">
          <button type="button" class="icon-btn" data-pb-editcol="${esc(col.id)}" title="Editar lista" aria-label="Editar lista ${esc(col.title)}"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'/></svg></button>
        </div>
      </header>
      <div class="pro-col-body" data-pb-drop="${esc(col.id)}">${cardsHtml}</div>
      <footer class="pro-col-foot">
        <button type="button" class="btn ghost small pro-quick-add-btn" data-pb-quick-open="${esc(col.id)}"><svg class='mp-ico' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M12 5v14'/><path d='M5 12h14'/></svg> Adicionar um cartão</button>
        <form class="pro-quick-add-form" data-pb-quick-form="${esc(col.id)}" hidden>
          <input type="text" placeholder="Título do cartão..." required>
          <div class="inline-actions">
            <button type="submit" class="btn primary small">Adicionar</button>
            <button type="button" class="btn ghost small" data-pb-quick-cancel="${esc(col.id)}"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
          </div>
        </form>
      </footer>
    </section>`;
  }).join("");

  host.querySelectorAll("[data-pb-toggle-done]").forEach(btn => {
    btn.onclick = e => {
      e.stopPropagation();
      togglePersonalCardDone(btn.dataset.pbToggleDone);
    };
  });
  host.querySelectorAll("[data-pb-rel]").forEach(btn => {
    btn.onclick = e => {
      e.stopPropagation();
      const cid = btn.dataset.pbRel;
      const cardObj = allPersonalPool.find(x => x.id === cid);
      const rel = (cardObj && window.MyPlanCardRelations?.resolveRelatedCards)
        ? window.MyPlanCardRelations.resolveRelatedCards(cardObj, allPersonalPool)
        : [];
      if (rel.length) {
        window.MyPlanCardRelations.openBoardPopover(btn, rel, (tid) => openModal(tid));
      }
    };
  });
  host.querySelectorAll("[data-pb-move-card]").forEach(sel => {
    sel.onclick = e => e.stopPropagation();
    sel.onchange = e => {
      e.stopPropagation();
      const id = sel.dataset.pbMoveCard;
      const targetCol = sel.value;
      const ctx = findActivityContext(id);
      if (!ctx?.activity || !targetCol) return;
      if (ctx.trip?.role === "viewer") return toast("Somente visualização.");
      ctx.activity.personalColId = targetCol;
      const doneColId = String(ctx.data?.params?.personalDoneColumnId || state?.params?.personalDoneColumnId || "");
      if (doneColId && targetCol === doneColId) ctx.activity.completed = true;
      saveTripRecord(ctx.trip, "Cartão movido no quadro!");
    };
  });
  host.querySelectorAll("[data-pb-card]").forEach(el => {
    el.onclick = e => {
      if (e.target.closest("select, button, input")) return;
      openModal(el.dataset.pbCard);
    };
    el.ondragstart = e => {
      e.dataTransfer.setData("text/plain", el.dataset.pbCard);
      el.classList.add("dragging");
    };
    el.ondragend = () => {
      el.classList.remove("dragging");
      host.querySelectorAll(".pro-col").forEach(x => x.classList.remove("drag-over"));
    };
  });
  host.querySelectorAll("[data-pb-drop]").forEach(zone => {
    const colEl = zone.closest(".pro-col");
    zone.ondragover = e => { e.preventDefault(); colEl?.classList.add("drag-over"); };
    zone.ondragleave = () => colEl?.classList.remove("drag-over");
    zone.ondrop = e => {
      e.preventDefault();
      colEl?.classList.remove("drag-over");
      const id = e.dataTransfer.getData("text/plain");
      const targetCol = zone.dataset.pbDrop;
      const ctx = findActivityContext(id);
      if (ctx?.activity && targetCol) {
        if (ctx.trip?.role === "viewer") return toast("Somente visualização.");
        ctx.activity.personalColId = targetCol;
        const doneColId = String(ctx.data?.params?.personalDoneColumnId || state?.params?.personalDoneColumnId || "");
        if (doneColId && targetCol === doneColId) ctx.activity.completed = true;
        saveTripRecord(ctx.trip, "Cartão movido no quadro!");
      }
    };
  });
  host.querySelectorAll("[data-pb-editcol]").forEach(btn => {
    btn.onclick = () => openPersonalColModal(btn.dataset.pbEditcol);
  });
  // v118: reordenar colunas arrastando o cabeçalho (desktop)
  window.MyPlanBoardColumns?.attachReorder(host, {
    mode: "personal",
    colSelector: ".pro-col[data-pb-col]",
    getId: el => el.dataset.pbCol
  });
  host.querySelectorAll("[data-pb-quick-open]").forEach(btn => {
    btn.onclick = () => {
      const colId = btn.dataset.pbQuickOpen;
      const form = host.querySelector(`[data-pb-quick-form="${colId}"]`);
      if (!form) return;
      btn.hidden = true;
      form.hidden = false;
      form.querySelector("input")?.focus();
    };
  });
  host.querySelectorAll("[data-pb-quick-cancel]").forEach(btn => {
    btn.onclick = () => {
      const colId = btn.dataset.pbQuickCancel;
      const form = host.querySelector(`[data-pb-quick-form="${colId}"]`);
      const openBtn = host.querySelector(`[data-pb-quick-open="${colId}"]`);
      if (form) { form.reset(); form.hidden = true; }
      if (openBtn) openBtn.hidden = false;
    };
  });
  host.querySelectorAll("[data-pb-quick-form]").forEach(form => {
    form.onsubmit = e => {
      e.preventDefault();
      const colId = form.dataset.pbQuickForm;
      const inp = form.querySelector("input");
      const name = (inp?.value || "").trim();
      if (!name) return;
      if (activeTrip?.role === "viewer") return toast("Somente visualização.");
      const baseDate = sorted()[0]?.start || fmtISO(new Date());
      const doneColId = String(state?.params?.personalDoneColumnId || "");
      state.activities.push({
        id: uid(),
        type: "Evento",
        name,
        start: baseDate,
        end: baseDate,
        personalColId: colId,
        completed: Boolean(doneColId && colId === doneColId),
        charges: 0,
        extraCost: 0,
        includeRouteCost: true,
        tickets: [],
        attachments: [],
        subtasks: []
      });
      save(`"${name}" adicionado ao quadro!`);
    };
  });
}

window.addEventListener("resize", () => {
  if (appMode === "professional" && window.MyPlanPro) window.MyPlanPro.renderProGantt();
  else if (ganttMode === "gantt" || ganttMode === "annual") renderGantt(sorted());
});

/* ===== v192: Projeto exemplo opcional, com datas a partir de hoje ===== */
const exT = (k, fb, vars) => (window.MyPlanI18n ? window.MyPlanI18n.t(k, vars || null, fb) : fb);
function buildFirstBlankData(mode) {
  if (mode === "professional") {
    const name = exT("example.firstProject", "Meu primeiro projeto");
    return window.createBlankProData ? window.createBlankProData(name) : { mode: "professional", title: name, activities: [], checklist: [] };
  }
  const name = exT("example.firstPlan", "Meu primeiro planejamento");
  return window.createBlankTripData ? window.createBlankTripData(name) : migrateState({ title: name, activities: [] });
}
function buildExampleData(mode) {
  const raw = mode === "professional"
    ? clone(window.createDefaultProData ? window.createDefaultProData(exT("example.proTitle", "Roadmap & Entregas (Exemplo)")) : window.PRO_DEFAULT_DATA)
    : clone(window.createDefaultPersonalExampleData ? window.createDefaultPersonalExampleData() : window.DEFAULT_DATA);
  const data = mode === "professional" && window.MyPlanPro ? window.MyPlanPro.migrateProState(raw) : migrateState(raw);
  data.isExample = true;
  rebaseExampleDates(data);
  return data;
}
const EX_DATE_SKIP = new Set(["createdAt", "updatedAt", "uploadedAt", "completedAt", "archivedAt", "deletedAt", "sentAt", "readAt"]);
const EX_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})((?:T[\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)?)$/;
function shiftIsoDateStr(v, days) {
  const m = EX_DATE_RE.exec(v);
  if (!m) return v;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days);
  return `${fmtISO(d)}${m[4] || ""}`;
}
/** Desloca todas as datas do exemplo para que o primeiro evento comece HOJE (uma vez por dia). */
function rebaseExampleDates(data) {
  if (!data || !Array.isArray(data.activities) || !data.activities.length) return false;
  const today = fmtISO(new Date());
  if (data.exampleRebasedOn === today) return false;
  const starts = data.activities.map(a => String(a?.start || "").slice(0, 10)).filter(s => /^\d{4}-\d{2}-\d{2}$/.test(s)).sort();
  data.exampleRebasedOn = today;
  if (!starts.length) return true;
  const [y, mo, dd] = starts[0].split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  const delta = Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(y, mo - 1, dd)) / 86400000);
  if (!delta) return true;
  const walk = (o, depth) => {
    if (!o || typeof o !== "object" || depth > 10) return;
    if (Array.isArray(o)) {
      for (let i = 0; i < o.length; i++) {
        if (typeof o[i] === "string") o[i] = shiftIsoDateStr(o[i], delta);
        else walk(o[i], depth + 1);
      }
      return;
    }
    const keys = Object.keys(o);
    const hasDateKeys = keys.some(k => /^\d{4}-\d{2}-\d{2}$/.test(k));
    const entries = keys.map(k => [k, o[k]]);
    entries.forEach(([k, v]) => {
      if (k === "exampleRebasedOn" || EX_DATE_SKIP.has(k)) return;
      if (typeof v === "string") o[k] = shiftIsoDateStr(v, delta);
      else walk(v, depth + 1);
    });
    if (hasDateKeys) {
      const snap = keys.map(k => [k, o[k]]);
      snap.forEach(([k]) => { if (/^\d{4}-\d{2}-\d{2}$/.test(k)) delete o[k]; });
      snap.forEach(([k, v]) => { if (/^\d{4}-\d{2}-\d{2}$/.test(k)) o[shiftIsoDateStr(k, delta)] = v; });
    }
  };
  walk(data, 0);
  return true;
}
/** Abre (ou cria) o projeto exemplo do modo atual. */
async function openExampleProject() {
  const mode = appMode === "professional" ? "professional" : "personal";
  try {
    const own = (tripsCache.ownTrips || []).filter(t => getTripMode(t) === mode);
    const ex = own.find(t => t && (t.isExample || t.data?.isExample));
    if (ex) { await refreshTripsAndLoad(ex.id); return; }
    const data = buildExampleData(mode);
    const created = await window.FeriasApi.createTrip(data.title, data, mode === "personal" ? (window.FeriasMaps?.getKey?.() || "") : "", mode);
    await refreshTripsAndLoad(created?.trip?.id || created?.id);
    toast(exT("example.opened", "Exemplo aberto. As datas começam hoje — edite à vontade ou exclua quando quiser."));
  } catch (err) {
    toast(err?.message || exT("example.openFail", "Não foi possível abrir o exemplo agora."));
  }
}
function exampleOfferKey() {
  const u = window.FeriasApi?.getUser?.();
  return `myplan-example-offer-off-${appMode}-${u?.id || "local"}`;
}
function renderExampleOffer(isEx) {
  const box = $("#exampleOfferBanner");
  if (!box) return;
  let dismissed = false;
  try { dismissed = localStorage.getItem(exampleOfferKey()) === "1"; } catch {}
  const acts = Array.isArray(state?.activities) ? state.activities.length : 0;
  box.hidden = isEx || dismissed || !activeTrip || activeTrip.role !== "owner" || acts > 0 || !window.FeriasApi?.isServer?.();
  if (!box.dataset.bound) {
    box.dataset.bound = "1";
    const open = $("#btnExampleOfferOpen");
    if (open) open.onclick = () => openExampleProject();
    const close = $("#btnExampleOfferDismiss");
    if (close) close.onclick = () => { try { localStorage.setItem(exampleOfferKey(), "1"); } catch {} box.hidden = true; };
  }
}

function renderExampleBanner() {
  const banner = $("#personalExampleBanner");
  if (!banner) return;
  const isEx = Boolean(state?.isExample || activeTrip?.isExample);
  renderExampleOffer(isEx);
  const show = isEx;
  banner.hidden = !show;
  if (!banner.dataset.boundExBanner) {
    banner.dataset.boundExBanner = "1";
    const btnRestore = $("#btnRestoreExampleTrip");
    if (btnRestore) {
      btnRestore.onclick = async () => {
        if (!activeTrip) return;
        if (!confirm(exT("example.restoreConfirm", "Restaurar o projeto de exemplo ao estado original? Suas edições neste exemplo serão substituídas."))) return;
        const fresh = buildExampleData(appMode === "professional" ? "professional" : "personal");
        state = fresh;
        activeTrip.data = fresh;
        activeTrip.isExample = true;
        activeTrip.name = fresh.title;
        if (window.FeriasApi?.renameTrip) {
          try { await window.FeriasApi.renameTrip(activeTrip.id, fresh.title); } catch {}
        }
        await saveTripRecord(activeTrip, exT("example.restored", "Projeto de exemplo restaurado ao original!"));
        renderTripDropdown();
        updateContextBar();
      };
    }
    const btnDelete = $("#btnDeleteExampleTrip");
    if (btnDelete) {
      btnDelete.onclick = async () => {
        if (!activeTrip) return;
        if (!confirm(exT("example.deleteConfirm", "Excluir o projeto de exemplo \"{name}\"? Você pode abrir outro exemplo quando quiser.", { name: activeTrip.name }))) return;
        const delId = activeTrip.id;
        const curUser = window.FeriasApi?.getUser?.();
        const exDelKey = curUser ? `myplan-example-deleted-${curUser.id}` : "myplan-example-deleted-local";
        try { localStorage.setItem(exDelKey, "1"); } catch {}
        try {
          await window.FeriasApi.deleteTrip(delId);
          loadedTripsMap.delete(delId);
          selectedTripIds = selectedTripIds.filter(id => id !== delId);
          toast(exT("example.deleted", "Projeto de exemplo excluído."));
          await refreshTripsAndLoad();
        } catch (err) {
          toast("" + (err.message || "Falha ao excluir projeto de exemplo."));
        }
      };
    }
  }
}

function bindPersonalJourneyButtons() {
  document.querySelectorAll("[data-open-journey]").forEach(btn => {
    if (btn.dataset.boundJourney) return;
    btn.dataset.boundJourney = "1";
    btn.onclick = () => {
      if (appMode !== "personal") return;
      if (!window.MyPlanJourney?.openModal) return toast("Módulo Jornada da Viagem indisponível.");
      window.MyPlanJourney.openModal({ state, activeTrip, toast });
    };
  });
}

boot();
bindPersonalCardProFeatures();
bindPersonalJourneyButtons();
