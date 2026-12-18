/* ==========================================================================
   Ziza — Minha Agenda: motor puro (navegador e Node)
   Junta os cartões de vários projetos em páginas por dia, calcula o que
   ficou para trás, a carga do dia, conflitos de horário e janelas livres,
   interpreta linhas escritas à mão ("14h reunião com João") e aplica as
   mudanças feitas na agenda de volta ao cartão (remarcar, anotar).
   ========================================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.MyPlanAgendaCore = api;
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";

  const DAY = 864e5;
  const ISO = /^\d{4}-\d{2}-\d{2}$/;
  const pad = n => String(n).padStart(2, "0");

  /* ---------- datas ---------- */
  function isoOf(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
  function parseIso(s) {
    const v = String(s || "").slice(0, 10);
    if (!ISO.test(v)) return null;
    const [y, m, d] = v.split("-").map(Number);
    return new Date(y, m - 1, d, 12);
  }
  function validIso(s) { return Boolean(parseIso(s)); }
  function todayIso(now) { return isoOf(now ? new Date(now) : new Date()); }
  function addDays(iso, n) { const d = parseIso(iso); d.setDate(d.getDate() + n); return isoOf(d); }
  function diffDays(a, b) { return Math.round((parseIso(b) - parseIso(a)) / DAY); }
  function weekStart(iso) { const d = parseIso(iso); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return isoOf(d); }
  function monthStart(iso) { return String(iso).slice(0, 8) + "01"; }
  function addMonths(iso, n) {
    const d = parseIso(iso);
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + n);
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, last));
    return isoOf(d);
  }
  /** 42 dias (6 semanas, começando na segunda) que cobrem o mês. */
  function monthGrid(iso) {
    const first = weekStart(monthStart(iso));
    return Array.from({ length: 42 }, (_, i) => addDays(first, i));
  }
  function timeMin(t) {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(t || ""));
    if (!m) return null;
    const h = Number(m[1]), mi = Number(m[2]);
    return h < 24 && mi < 60 ? h * 60 + mi : null;
  }
  function fmtMin(n) { return `${pad(Math.floor(n / 60))}:${pad(n % 60)}`; }
  function fold(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim(); }

  /* ---------- cartões → entradas da agenda ---------- */
  function assigneeNames(a) {
    const out = [];
    const push = v => { const s = String(v || "").trim(); if (s && !out.some(x => fold(x) === fold(s))) out.push(s); };
    push(a.assignee);
    (Array.isArray(a.assigneesList) ? a.assigneesList : []).forEach(e => push(e && (e.name || e)));
    (Array.isArray(a.assignees) ? a.assignees : []).forEach(e => push(e && (e.name || e)));
    return out;
  }

  /**
   * projects: [{ id, name, color, data, isDone(a), canEdit }]
   * Retorna entradas de cartões (dia único, início, fim, em andamento) e de
   * itens de checklist com data, só dentro de [from, to].
   */
  function buildEntries(projects, { from, to, showItems = true, showSpans = true } = {}) {
    const out = [];
    for (const p of projects || []) {
      const acts = Array.isArray(p?.data?.activities) ? p.data.activities : [];
      for (const a of acts) {
        if (!a || a.archived || a.deletedAt) continue;
        let s = validIso(a.start) ? String(a.start).slice(0, 10) : (validIso(a.end) ? String(a.end).slice(0, 10) : "");
        let e = validIso(a.end) ? String(a.end).slice(0, 10) : s;
        const done = Boolean(p.isDone ? p.isDone(a) : a.completed);
        const common = {
          kind: "card", tripId: p.id, cardId: String(a.id), projectName: p.name || "", color: p.color || "",
          title: String(a.name || "").trim() || "—", type: a.type || "", tags: Array.isArray(a.tags) ? a.tags : [],
          priority: a.priority || "", location: a.location || "", meetingLink: a.meetingLink || "",
          assignees: assigneeNames(a), done, canEdit: p.canEdit !== false, start: s, end: e,
          time: a.startTime || "", endTime: a.endTime || ""
        };
        if (s) {
          if (e < s) e = s;
          if (s === e) {
            if (s >= from && s <= to) out.push({ ...common, key: `${p.id}:${a.id}:d`, day: s, role: "single" });
          } else {
            if (s >= from && s <= to) out.push({ ...common, key: `${p.id}:${a.id}:s`, day: s, role: "start" });
            if (e >= from && e <= to) out.push({ ...common, key: `${p.id}:${a.id}:e`, day: e, role: "end", time: a.endTime || "", endTime: "" });
            if (showSpans) {
              let d = addDays(s > from ? s : addDays(from, -1), 1);
              const stop = e < to ? addDays(e, -1) : to;
              let guard = 0;
              while (d <= stop && guard++ < 400) {
                if (d > s && d < e) out.push({ ...common, key: `${p.id}:${a.id}:m:${d}`, day: d, role: "span", time: "", endTime: "" });
                d = addDays(d, 1);
              }
            }
          }
        }
        if (showItems && Array.isArray(a.subtasks)) {
          a.subtasks.forEach((st, idx) => {
            const due = String(st?.dueDate || "").slice(0, 10);
            if (!validIso(due) || due < from || due > to) return;
            out.push({
              kind: "item", key: `${p.id}:${a.id}:st:${st.id || idx}`, tripId: p.id, cardId: String(a.id), subtaskId: st.id || "", subtaskIdx: idx,
              projectName: p.name || "", color: p.color || "", title: String(st.text || st.title || "").trim() || "—",
              parentTitle: String(a.name || ""), type: a.type || "", tags: common.tags, priority: ((st && (st.prioManual || (st.prio && st.prio !== "Média")) && st.prio) || a.priority || st.prio || ""), // v212: herda do cartão salvo se manual
              assignees: common.assignees, done: Boolean(st.done), canEdit: common.canEdit, day: due, role: "item", time: "", endTime: ""
            });
          });
        }
      }
    }
    return out;
  }

  const PRIO_RANK = { "crítica": 0, "critica": 0, "alta": 1, "média": 2, "media": 2, "baixa": 3 };
  function sortDay(list) {
    return list.slice().sort((x, y) => {
      const tx = timeMin(x.time), ty = timeMin(y.time);
      if (tx == null && ty != null) return -1;
      if (tx != null && ty == null) return 1;
      if (tx != null && ty != null && tx !== ty) return tx - ty;
      const px = PRIO_RANK[fold(x.priority)] ?? 4, py = PRIO_RANK[fold(y.priority)] ?? 4;
      if (px !== py) return px - py;
      return x.title.localeCompare(y.title);
    });
  }

  /** Agrupa por dia: { [iso]: { lines:[], spans:[] } } já ordenado. */
  function groupByDay(entries) {
    const map = {};
    for (const e of entries) {
      const g = map[e.day] || (map[e.day] = { lines: [], spans: [] });
      (e.role === "span" ? g.spans : g.lines).push(e);
    }
    Object.values(map).forEach(g => { g.lines = sortDay(g.lines); });
    return map;
  }

  /** Filtros da agenda. f: { q, status: all|open|done|late, types[], tags[], onlyMine, me[] } */
  function applyFilters(entries, f = {}, today = todayIso()) {
    const q = fold(f.q);
    const types = new Set((f.types || []).map(fold));
    const tags = new Set((f.tags || []).map(fold));
    const me = (f.me || []).map(fold).filter(Boolean);
    return entries.filter(e => {
      if (f.status === "open" && e.done) return false;
      if (f.status === "done" && !e.done) return false;
      if (f.status === "late" && (e.done || e.day >= today || e.role === "start" || e.role === "span")) return false;
      if (types.size && !types.has(fold(e.type))) return false;
      if (tags.size && !(e.tags || []).some(t => tags.has(fold(t)))) return false;
      if (f.onlyMine && me.length && !(e.assignees || []).some(n => me.includes(fold(n)))) return false;
      if (q) {
        const hay = fold([e.title, e.parentTitle, e.projectName, e.type, e.location, ...(e.tags || []), ...(e.assignees || [])].join(" "));
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  /** Pendências que ficaram para trás (até `days` dias), uma por cartão/item. */
  function carryOver(projects, today = todayIso(), days = 45) {
    const from = addDays(today, -days), to = addDays(today, -1);
    const seen = new Set();
    return buildEntries(projects, { from, to, showSpans: false })
      .filter(e => !e.done && e.role !== "start" && e.canEdit)
      .filter(e => {
        if (e.kind === "card" && e.end && e.end >= today) return false;
        const k = e.kind === "item" ? e.key : `${e.tripId}:${e.cardId}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
  }

  /** Carga do dia, conflitos de horário e janelas livres no expediente. */
  function dayInsights(lines, { workStart = 8 * 60, workEnd = 19 * 60, defaultDur = 60 } = {}) {
    const timed = lines
      .filter(e => e.role !== "span" && timeMin(e.time) != null)
      .map(e => {
        const s = timeMin(e.time);
        const en = timeMin(e.endTime);
        return { key: e.key, s, e: en != null && en > s ? en : s + defaultDur, done: e.done };
      })
      .sort((a, b) => a.s - b.s);
    const conflicts = new Set();
    for (let i = 0; i < timed.length; i++) {
      for (let j = i + 1; j < timed.length && timed[j].s < timed[i].e; j++) {
        conflicts.add(timed[i].key); conflicts.add(timed[j].key);
      }
    }
    const busy = timed.reduce((acc, x) => acc + (x.e - x.s), 0);
    const untimed = lines.filter(e => e.role !== "span" && timeMin(e.time) == null).length;
    const free = [];
    let cur = workStart;
    for (const x of timed) {
      if (x.s - cur >= 60 && x.s <= workEnd) free.push([cur, Math.min(x.s, workEnd)]);
      cur = Math.max(cur, x.e);
    }
    if (workEnd - cur >= 60) free.push([cur, workEnd]);
    const score = busy / 60 + untimed * 0.5;
    const level = score >= 8 ? "full" : score >= 4 ? "medium" : lines.length ? "light" : "empty";
    return {
      conflicts, busyMin: busy, untimed, timedCount: timed.length, free: free.map(([a, b]) => ({ from: fmtMin(a), to: fmtMin(b) })),
      level, pct: Math.min(100, Math.round((score / 10) * 100)),
      done: lines.filter(e => e.done && e.role !== "span").length,
      total: lines.filter(e => e.role !== "span").length
    };
  }

  /* ---------- linha escrita à mão → cartão ---------- */
  const TIME_RX = /(?:^|\s|às\s+|as\s+|a partir das\s+)(\d{1,2})(?:[:h.](\d{2}))?\s*(h|hs|hrs|horas)?(?=\s|$|[-–,])/i;
  /** "14h reunião com João" · "9:30 - 10h30 call" · "às 15h dentista" · "almoço 12h" */
  function parseQuickLine(text) {
    let s = String(text || "").replace(/\s+/g, " ").trim();
    let time = "", endTime = "", dayOffset = 0;
    const rel = /(^|\s)(depois de amanh[ãa]|amanh[ãa]|hoje)(?=\s|$|[,.])/i.exec(s);
    if (rel) {
      const w = fold(rel[2]);
      dayOffset = w.startsWith("depois") ? 2 : w.startsWith("amanh") ? 1 : 0;
      s = (s.slice(0, rel.index) + " " + s.slice(rel.index + rel[0].length)).trim();
    }
    const range = /(^|\s)(\d{1,2})(?:[:h](\d{2}))?\s*h?\s*(?:-|–|até|a)\s*(\d{1,2})(?:[:h](\d{2}))?\s*h?(?=\s|$|,)/i.exec(s);
    const norm = (h, m) => {
      const H = Number(h), M = Number(m || 0);
      return H < 24 && M < 60 ? `${pad(H)}:${pad(M)}` : "";
    };
    if (range) {
      const a = norm(range[2], range[3]), b = norm(range[4], range[5]);
      if (a && b && timeMin(b) > timeMin(a)) {
        time = a; endTime = b;
        s = (s.slice(0, range.index) + " " + s.slice(range.index + range[0].length)).trim();
      }
    }
    if (!time) {
      const m = TIME_RX.exec(s);
      // só aceita número isolado como hora se tiver "h" ou ":" (evita "2 relatórios")
      if (m && (m[2] != null || m[3])) {
        const t = norm(m[1], m[2]);
        if (t) {
          time = t;
          s = (s.slice(0, m.index) + " " + s.slice(m.index + m[0].length)).trim();
        }
      }
    }
    s = s.replace(/^(às|as|-|–|,|:)\s*/i, "").replace(/\s+(às|as)$/i, "").replace(/\s{2,}/g, " ").trim();
    if (s) s = s.charAt(0).toUpperCase() + s.slice(1);
    return { title: s.slice(0, 160), time, endTime, dayOffset };
  }

  /* ---------- mudanças feitas na agenda → cartão ---------- */
  /** Move o cartão inteiro (preserva a duração) para que `fromDay` caia em `toDay`. */
  function shiftCard(a, fromDay, toDay) {
    if (!validIso(fromDay) || !validIso(toDay)) return false;
    const delta = diffDays(fromDay, toDay);
    if (!delta) return false;
    const s = validIso(a.start) ? a.start : toDay;
    const e = validIso(a.end) ? a.end : s;
    a.start = addDays(s, validIso(a.start) ? delta : 0);
    a.end = addDays(e, validIso(a.end) ? delta : diffDays(e, a.start));
    if (a.end < a.start) a.end = a.start;
    return true;
  }
  /** Leva a pendência para `day` (o fim vira o dia escolhido, sem passar do início). */
  function rescheduleTo(a, day) {
    if (!validIso(day)) return false;
    const s = validIso(a.start) ? a.start : day;
    const e = validIso(a.end) ? a.end : s;
    const dur = Math.max(0, diffDays(s, e));
    a.end = day;
    a.start = addDays(day, -dur);
    return true;
  }
  function stampOf(now) {
    const d = now ? new Date(now) : new Date();
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  /** Anotação feita na agenda: entra nas observações do cartão e fica visível no dia. */
  function appendNote(a, text, { day, by = "", now } = {}) {
    const t = String(text || "").trim().slice(0, 2000);
    if (!t) return false;
    const stamp = stampOf(now);
    const foot = `— ${by ? `${by}, ` : ""}Agenda ${stamp}`;
    a.notes = [String(a.notes || "").trim(), `${t}\n${foot}`].filter(Boolean).join("\n\n").slice(0, 12000);
    if (!Array.isArray(a.agendaNotes)) a.agendaNotes = [];
    a.agendaNotes.push({ day: validIso(day) ? day : todayIso(now), text: t, at: new Date(now || Date.now()).toISOString(), by: String(by || "").slice(0, 80), foot });
    if (a.agendaNotes.length > 200) a.agendaNotes = a.agendaNotes.slice(-200);
    return true;
  }
  function notesForDay(a, day) {
    return (Array.isArray(a?.agendaNotes) ? a.agendaNotes : []).filter(n => n && n.day === day);
  }
  /* v173: editar/excluir a anotação da agenda também muda o trecho correspondente nas observações do cartão. */
  function noteFoot(n) { return n.foot || `— ${n.by ? `${n.by}, ` : ""}Agenda ${stampOf(n.at)}`; }
  /** Posição do trecho "texto\n— rodapé" nas observações: [início, fim] ou null. */
  function findNoteBlock(notes, n) {
    const src = String(notes || "");
    const exact = `${n.text}\n${noteFoot(n)}`;
    let i = src.indexOf(exact);
    if (i >= 0) return [i, i + exact.length];
    // rodapé gravado em outro fuso ou por versão antiga: aceita qualquer rodapé "— … Agenda …" logo depois do texto
    const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const m = new RegExp(`${esc(n.text)}\\n— [^\\n]*Agenda [^\\n]*`).exec(src);
    return m ? [m.index, m.index + m[0].length] : null;
  }
  function editNote(a, idx, text) {
    const list = Array.isArray(a?.agendaNotes) ? a.agendaNotes : [];
    const n = list[idx];
    const t = String(text || "").trim().slice(0, 2000);
    if (!n || !t) return { ok: false };
    const pos = findNoteBlock(a.notes, n);
    if (pos) {
      const src = String(a.notes || "");
      a.notes = (src.slice(0, pos[0]) + `${t}\n${noteFoot(n)}` + src.slice(pos[1])).slice(0, 12000);
    }
    n.foot = noteFoot(n);
    n.text = t;
    n.editedAt = new Date().toISOString();
    return { ok: true, synced: Boolean(pos) };
  }
  function deleteNote(a, idx) {
    const list = Array.isArray(a?.agendaNotes) ? a.agendaNotes : [];
    const n = list[idx];
    if (!n) return { ok: false };
    const pos = findNoteBlock(a.notes, n);
    if (pos) {
      const src = String(a.notes || "");
      a.notes = (src.slice(0, pos[0]).replace(/\s+$/, "") + "\n\n" + src.slice(pos[1]).replace(/^\s+/, "")).trim();
    }
    list.splice(idx, 1);
    return { ok: true, synced: Boolean(pos) };
  }

  /** Cor estável por projeto (quando o projeto não define uma). */
  const INKS = ["#2563eb", "#db2777", "#059669", "#d97706", "#7c3aed", "#0891b2", "#dc2626", "#4d7c0f", "#be185d", "#0f766e"];
  function colorFor(id) {
    let h = 0;
    for (const ch of String(id || "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return INKS[h % INKS.length];
  }

  return {
    isoOf, parseIso, validIso, todayIso, addDays, diffDays, weekStart, monthStart, addMonths, monthGrid,
    timeMin, fmtMin, fold, assigneeNames, buildEntries, sortDay, groupByDay, applyFilters, carryOver,
    dayInsights, parseQuickLine, shiftCard, rescheduleTo, appendNote, notesForDay, editNote, deleteNote, findNoteBlock, colorFor, stampOf
  };
});
