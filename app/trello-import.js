/* ==========================================================================
   Ziza — v197: Importar quadro do Trello (.json)
   Lê a exportação JSON de um quadro do Trello (Menu > Imprimir, exportar e
   compartilhar > Exportar como JSON) e converte para um projeto do Ziza:
     listas            -> listas do Quadro (arquivadas continuam arquivadas)
     cartões           -> cartões (posição, arquivado, concluído, capa)
     início / entrega  -> datas e horários (no fuso de quem importa)
     etiquetas         -> etiquetas (Profissional) ou tags (Pessoal)
     membros           -> responsáveis
     checklists        -> checklist do cartão (com prazo e responsável do item)
     descrição         -> notas; comentários e campos personalizados vão junto
     anexos            -> links (os enviados ao Trello abrem logado no Trello)
     local             -> local + coordenadas
   Funções puras (sem DOM) exportadas também para os testes em Node.
   ========================================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root && root.document) root.MyPlanTrelloImport = api;
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";

  const TRELLO_COLORS = {
    green: "#4bce97", yellow: "#e2b203", orange: "#faa53d", red: "#f87462", purple: "#9f8fef",
    blue: "#579dff", sky: "#6cc3e0", lime: "#94c748", pink: "#e774bb", black: "#8590a2",
    green_dark: "#1f845a", yellow_dark: "#946f00", orange_dark: "#c25100", red_dark: "#c9372c", purple_dark: "#6e5dc6",
    blue_dark: "#0c66e4", sky_dark: "#227d9b", lime_dark: "#5b7f24", pink_dark: "#ae4787", black_dark: "#626f86",
    green_light: "#baf3db", yellow_light: "#f8e6a0", orange_light: "#fedec8", red_light: "#ffd5d2", purple_light: "#dfd8fd",
    blue_light: "#cce0ff", sky_light: "#c6edfb", lime_light: "#d3f1a7", pink_light: "#fdd0ec", black_light: "#dcdfe4"
  };
  const COLUMN_PALETTE = ["#0284c7", "#2563eb", "#7c3aed", "#d97706", "#0891b2", "#db2777", "#65a30d", "#64748b"];
  const DONE_RE = /\b(conclu|done|feito|finaliz|complet|termin|hecho|termine|fatto|erledigt|fertig)|完成/i;
  const PRIORITY_RE = /priorid|priorit|urgen|cr[ií]tic|important|prioridad|dringend|紧急|优先/i;
  const DEFAULT_LABELS = {
    comments: "Comentários do Trello",
    customFields: "Campos personalizados",
    origin: "Original no Trello",
    checklistDefault: "Checklist",
    yes: "Sim",
    no: "Não"
  };

  const pad = n => String(n).padStart(2, "0");
  const str = v => (v == null ? "" : String(v));
  function colorOf(name, fallback) {
    const key = str(name).trim().toLowerCase();
    return TRELLO_COLORS[key] || fallback || "";
  }
  function makeUid(prefix) {
    return (prefix || "") + Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  }
  /** Data/hora local (de quem importa) a partir do ISO do Trello. */
  function splitDateTime(iso) {
    if (!iso) return { date: "", time: "" };
    const d = new Date(iso);
    if (isNaN(d.getTime())) return { date: "", time: "" };
    return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
  }
  function fmtStamp(iso) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  /** O id do Trello (ObjectId) guarda a data de criação nos 8 primeiros hex. */
  function createdFromId(id) {
    const s = str(id);
    if (!/^[0-9a-f]{24}$/i.test(s)) return "";
    const ms = parseInt(s.slice(0, 8), 16) * 1000;
    return ms > 0 ? new Date(ms).toISOString() : "";
  }
  function parseCoords(c) {
    if (!c) return null;
    if (typeof c === "string") {
      const m = c.split(",").map(Number);
      return m.length === 2 && m.every(Number.isFinite) ? { lat: m[0], lng: m[1] } : null;
    }
    const lat = Number(c.latitude ?? c.lat), lng = Number(c.longitude ?? c.lng);
    return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
  }

  /** É uma exportação de quadro do Trello? */
  function isTrelloBoard(obj) {
    return Boolean(obj && typeof obj === "object" && !Array.isArray(obj)
      && Array.isArray(obj.cards) && Array.isArray(obj.lists)
      && (Array.isArray(obj.checklists) || Array.isArray(obj.actions) || obj.shortLink || obj.prefs || obj.labelNames));
  }

  function summarizeBoard(board) {
    const lists = board.lists || [];
    const cards = board.cards || [];
    const closedLists = new Set(lists.filter(l => l && l.closed).map(l => l.id));
    const archivedCards = cards.filter(c => c && (c.closed || closedLists.has(c.idList))).length;
    return {
      name: str(board.name).trim(),
      lists: lists.length - closedLists.size,
      archivedLists: closedLists.size,
      cards: cards.length,
      activeCards: cards.length - archivedCards,
      archivedCards,
      checkItems: (board.checklists || []).reduce((n, cl) => n + (Array.isArray(cl?.checkItems) ? cl.checkItems.length : 0), 0),
      labels: (board.labels || []).length,
      members: (board.members || []).length,
      attachments: cards.reduce((n, c) => n + (Array.isArray(c?.attachments) ? c.attachments.length : 0), 0),
      comments: (board.actions || []).filter(a => a && a.type === "commentCard").length,
      withDates: cards.filter(c => c && (c.due || c.start)).length
    };
  }

  /**
   * Converte o quadro em dados de projeto do Ziza.
   * opts: { mode: "professional"|"personal", includeArchived (padrão true), uid, labels (textos traduzidos) }
   * Retorna { data, stats } — data tem colunas, etiquetas e cartões no formato do modo.
   */
  function convertBoard(board, opts = {}) {
    if (!isTrelloBoard(board)) throw new Error("Arquivo não é uma exportação de quadro do Trello.");
    const mode = opts.mode === "personal" ? "personal" : "professional";
    const includeArchived = opts.includeArchived !== false;
    const uid = typeof opts.uid === "function" ? opts.uid : makeUid;
    const L = Object.assign({}, DEFAULT_LABELS, opts.labels || {});
    const now = new Date().toISOString();
    const colPrefix = mode === "personal" ? "pcol_" : "col_";

    const members = new Map((board.members || []).filter(Boolean).map(m => [m.id, str(m.fullName || m.username).trim()]));
    // Membros que só aparecem nas ações (ex.: autores de comentários de quem saiu do quadro)
    (board.actions || []).forEach(a => {
      const mc = a && a.memberCreator;
      if (mc && mc.id && !members.has(mc.id)) members.set(mc.id, str(mc.fullName || mc.username).trim());
    });

    /* listas */
    const sortedLists = (board.lists || []).filter(Boolean).slice().sort((a, b) => (Number(a.pos) || 0) - (Number(b.pos) || 0));
    const listMap = new Map();
    const columns = [];
    const archivedColumns = [];
    sortedLists.forEach((l, i) => {
      if (l.closed && !includeArchived) return;
      const col = { id: uid(colPrefix), title: str(l.name).trim() || "Lista", color: colorOf(l.color, COLUMN_PALETTE[i % COLUMN_PALETTE.length]) };
      listMap.set(l.id, { col, closed: Boolean(l.closed) });
      if (l.closed) archivedColumns.push({ ...col, archived: true, archivedAt: now, archivedIndex: archivedColumns.length });
      else columns.push(col);
    });
    const doneCol = columns.slice().reverse().find(c => DONE_RE.test(c.title)) || null;

    /* etiquetas */
    const labelById = new Map();
    const labels = [];
    (board.labels || []).filter(Boolean).forEach(l => {
      const lab = { id: uid("lbl_"), name: str(l.name).trim(), color: colorOf(l.color, "#64748b") };
      labelById.set(l.id, lab);
      labels.push(lab);
    });

    /* checklists e comentários por cartão */
    const checklistsByCard = new Map();
    (board.checklists || []).filter(Boolean).forEach(cl => {
      if (!checklistsByCard.has(cl.idCard)) checklistsByCard.set(cl.idCard, []);
      checklistsByCard.get(cl.idCard).push(cl);
    });
    const commentsByCard = new Map();
    (board.actions || []).forEach(a => {
      if (!a || a.type !== "commentCard") return;
      const cid = a.data?.card?.id || a.data?.idCard;
      if (!cid) return;
      if (!commentsByCard.has(cid)) commentsByCard.set(cid, []);
      commentsByCard.get(cid).push({
        date: a.date,
        author: members.get(a.idMemberCreator) || str(a.memberCreator?.fullName || a.memberCreator?.username).trim(),
        text: str(a.data?.text).trim()
      });
    });
    const customFields = new Map((board.customFields || []).filter(Boolean).map(f => [f.id, f]));

    const assignees = new Set();
    const tagNames = new Set();
    const activities = [];
    const stats = { cards: 0, archived: 0, checkItems: 0, attachments: 0, comments: 0, skippedArchived: 0 };
    const byList = new Map();
    (board.cards || []).filter(Boolean).forEach(c => {
      const lm = listMap.get(c.idList);
      if (!lm) { stats.skippedArchived++; return; }
      if (c.closed && !includeArchived) { stats.skippedArchived++; return; }
      if (!byList.has(c.idList)) byList.set(c.idList, []);
      byList.get(c.idList).push(c);
    });

    byList.forEach((cards, listId) => {
      const lm = listMap.get(listId);
      cards.sort((a, b) => (Number(a.pos) || 0) - (Number(b.pos) || 0));
      cards.forEach((c, order) => {
        const cardLabels = (Array.isArray(c.idLabels) ? c.idLabels : []).map(id => labelById.get(id)).filter(Boolean);
        const names = (Array.isArray(c.idMembers) ? c.idMembers : []).map(id => members.get(id)).filter(Boolean);
        names.forEach(n => assignees.add(n));

        /* datas */
        const due = splitDateTime(c.due);
        const st = splitDateTime(c.start);
        let start = "", end = "", startTime = "", endTime = "";
        if (st.date && due.date) {
          start = st.date <= due.date ? st.date : due.date;
          end = st.date <= due.date ? due.date : st.date;
          startTime = st.time; endTime = due.time;
        } else if (due.date) { start = end = due.date; startTime = due.time; }
        else if (st.date) { start = end = st.date; startTime = st.time; }

        /* checklist */
        const lists = (checklistsByCard.get(c.id) || []).slice().sort((a, b) => (Number(a.pos) || 0) - (Number(b.pos) || 0));
        const multi = lists.length > 1;
        const subtasks = [];
        lists.forEach(cl => {
          const prefix = multi ? `${str(cl.name).trim() || L.checklistDefault}: ` : "";
          (Array.isArray(cl.checkItems) ? cl.checkItems : []).slice()
            .sort((a, b) => (Number(a.pos) || 0) - (Number(b.pos) || 0))
            .forEach(it => {
              const text = (prefix + str(it.name).trim()).trim();
              if (!text) return;
              const sub = { id: uid("st_"), text, done: it.state === "complete" }; // v212: prioridade herdada do cartão
              const d = splitDateTime(it.due);
              if (d.date) sub.dueDate = d.date;
              const who = members.get(it.idMember);
              if (who) sub.assignee = who;
              subtasks.push(sub);
            });
        });
        stats.checkItems += subtasks.length;

        /* anexos */
        const attachments = (Array.isArray(c.attachments) ? c.attachments : []).filter(a => a && a.url).map(a => ({
          id: "trl_" + str(a.id || uid("")),
          fileName: str(a.name || a.fileName || a.url).trim().slice(0, 240) || "Anexo",
          url: str(a.url),
          isLink: true,
          mimeType: str(a.mimeType),
          size: Math.max(0, Number(a.bytes) || 0),
          uploadedAt: a.date ? new Date(a.date).toISOString() : "",
          label: "",
          ...(a.isUpload ? { trelloUpload: true } : {})
        }));
        stats.attachments += attachments.length;

        /* notas: descrição + campos personalizados + comentários + link */
        const parts = [];
        const desc = str(c.desc).trim();
        if (desc) parts.push(desc);
        const cf = (Array.isArray(c.customFieldItems) ? c.customFieldItems : []).map(item => {
          const f = customFields.get(item.idCustomField);
          if (!f) return "";
          let val = "";
          if (item.idValue) val = str((f.options || []).find(o => o.id === item.idValue)?.value?.text);
          else if (item.value) {
            const v = item.value;
            if (v.text != null) val = str(v.text);
            else if (v.number != null) val = str(v.number);
            else if (v.date) val = splitDateTime(v.date).date.split("-").reverse().join("/");
            else if (v.checked != null) val = v.checked === "true" || v.checked === true ? L.yes : L.no;
          }
          return val ? `- ${str(f.name).trim()}: ${val}` : "";
        }).filter(Boolean);
        if (cf.length) parts.push(`## ${L.customFields}\n${cf.join("\n")}`);
        const comments = (commentsByCard.get(c.id) || []).slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
        if (comments.length) {
          parts.push(`## ${L.comments}\n${comments.map(m => `- ${fmtStamp(m.date)}${m.author ? ` · ${m.author}` : ""}: ${m.text.replace(/\n+/g, " ")}`).join("\n")}`);
          stats.comments += comments.length;
        }
        const url = str(c.shortUrl || c.url);
        if (url) parts.push(`${L.origin}: ${url}`);
        const notes = parts.join("\n\n");

        const isArchived = Boolean(c.closed || lm.closed);
        const inDone = Boolean(doneCol && lm.col.id === doneCol.id);
        const completed = Boolean(c.dueComplete || inDone);
        const doneItems = subtasks.filter(s => s.done).length;
        const coords = parseCoords(c.coordinates);
        const location = str(c.locationName || c.address).trim();
        const cover = c.cover && !c.cover.idAttachment ? colorOf(c.cover.color, "") : "";
        const createdAt = createdFromId(c.id);

        const base = {
          id: uid("a_"),
          trelloId: str(c.id),
          ...(url ? { trelloUrl: url } : {}),
          name: str(c.name).trim() || "Cartão",
          start, end, startTime, endTime,
          order,
          notes,
          subtasks,
          attachments,
          location,
          ...(coords ? { locationLat: coords.lat, locationLng: coords.lng } : {}),
          relatedCardIds: [],
          ...(createdAt ? { createdAt } : {})
        };
        if (isArchived) {
          base.archived = true;
          base.archivedAt = c.dateClosed ? new Date(c.dateClosed).toISOString() : now;
          if (lm.closed) { base.archivedColumnId = lm.col.id; base.archivedViaColumn = true; }
          stats.archived++;
        }

        let act;
        if (mode === "professional") {
          act = {
            ...base,
            type: "Tarefa",
            columnId: lm.col.id,
            priority: cardLabels.some(l => PRIORITY_RE.test(l.name)) ? "Alta" : "Média",
            progress: completed ? 100 : (subtasks.length ? Math.round((doneItems / subtasks.length) * 100) : 0),
            completed,
            client: "",
            assignee: names[0] || "",
            assigneesList: names.map(n => ({ name: n, travels: false })),
            coverColor: cover,
            labels: cardLabels.map(l => l.id),
            tags: [],
            finDirection: "none",
            amount: 0,
            actualAmount: 0,
            finStatus: "Previsto"
          };
        } else {
          const tags = cardLabels.map(l => l.name).filter(Boolean);
          tags.forEach(t => tagNames.add(t));
          act = {
            ...base,
            type: "Outro",
            personalColId: lm.col.id,
            done: completed,
            completed,
            tags,
            extraCost: 0,
            tickets: [],
            ...(names.length ? { assignee: names.join(", ") } : {})
          };
        }
        activities.push(act);
        stats.cards++;
      });
    });

    const data = { mode, title: str(board.name).trim() || "Trello", activities };
    if (mode === "professional") {
      data.columns = columns;
      data.archivedColumns = archivedColumns;
      data.labels = labels;
      data.assignees = [...assignees];
      data.params = { doneColumnId: doneCol ? doneCol.id : "" };
    } else {
      data.personalColumns = columns;
      data.archivedPersonalColumns = archivedColumns;
      data.customTags = [...tagNames];
      data.params = { personalDoneColumnId: doneCol ? doneCol.id : "" };
    }
    stats.lists = columns.length;
    stats.archivedLists = archivedColumns.length;
    stats.labels = labels.length;
    return { data, stats };
  }

  /**
   * Projeto NOVO: parte do projeto em branco do modo, mas usa as listas e as
   * etiquetas do Trello no lugar das padrão (fica igual ao quadro de origem).
   */
  function buildNewProjectData(blank, converted, name) {
    const out = JSON.parse(JSON.stringify(blank || {}));
    const d = converted.data;
    out.mode = d.mode;
    out.title = name || d.title;
    out.activities = d.activities;
    out.params = Object.assign({}, out.params || {}, d.params || {});
    if (d.mode === "professional") {
      if (d.columns.length) out.columns = d.columns;
      out.archivedColumns = d.archivedColumns;
      if (d.labels.length) out.labels = d.labels;
      out.assignees = d.assignees;
    } else {
      if (d.personalColumns.length) out.personalColumns = d.personalColumns;
      out.archivedPersonalColumns = d.archivedPersonalColumns;
      out.customTags = [...new Set([...(out.customTags || []), ...d.customTags])];
    }
    // listas sem nenhuma lista ativa: os cartões ficam na primeira lista do projeto
    const key = d.mode === "professional" ? "columnId" : "personalColId";
    const cols = d.mode === "professional" ? out.columns : out.personalColumns;
    const ids = new Set([...(cols || []), ...(d.mode === "professional" ? out.archivedColumns : out.archivedPersonalColumns) || []].map(c => c.id));
    out.activities.forEach(a => { if (!ids.has(a[key])) a[key] = cols?.[0]?.id || ""; });
    return out;
  }

  return { isTrelloBoard, summarizeBoard, convertBoard, buildNewProjectData, TRELLO_COLORS, splitDateTime };
});
