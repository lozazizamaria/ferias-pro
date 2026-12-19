"use strict";
/* ==========================================================================
   Ziza — Importar agenda por link ICS (v161)
   --------------------------------------------------------------------------
   - Funciona com o "Endereço secreto no formato iCal" do Google Agenda, Outlook,
     iCloud e qualquer agenda que publique um link .ics (https:// ou webcal://).
   - "Importar uma vez" cria os cartões; "Manter atualizado" guarda o link
     (cifrado) e o servidor reimporta a cada 30 minutos.
   - Cada evento vira um cartão marcado (source "ics", icsKey). Na reimportação
     o cartão só é atualizado/removido se ninguém o editou no Ziza (icsHash).
   - Eventos repetidos são expandidos (diários, semanais, mensais, anuais) na
     janela de 30 dias atrás até 365 dias à frente, com exceções (EXDATE) e
     ocorrências alteradas (RECURRENCE-ID).
   - Segurança: só endereços públicos (bloqueia rede interna, inclusive em
     redirecionamentos), até 5 MB, 20 s, e no máximo 600 eventos por importação.
   ========================================================================== */
const crypto = require("node:crypto");

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_EVENTS = 600;
const MAX_FEEDS_PER_TRIP = 10;
const REFRESH_MS = 30 * 60 * 1000;
const DAY = 86400000;

/* ---------- Leitura do ICS ---------- */
function unfold(text) {
  return String(text || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/\n[ \t]/g, "");
}
function unescapeText(v) {
  return String(v || "").replace(/\\n/gi, "\n").replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\\\/g, "\\");
}
function parseLine(line) {
  const i = line.indexOf(":");
  if (i < 0) return null;
  const head = line.slice(0, i);
  const value = line.slice(i + 1);
  const [name, ...ps] = head.split(";");
  const params = {};
  for (const p of ps) { const j = p.indexOf("="); if (j > 0) params[p.slice(0, j).toUpperCase()] = p.slice(j + 1).replace(/^"|"$/g, ""); }
  return { name: name.toUpperCase(), params, value };
}
/** Devolve { calName, tz, events: [{ uid, summary, ..., dtstart: {raw, tzid, allDay}, rrule, exdates, recurrenceId }] } */
function parseIcs(text) {
  const lines = unfold(text).split("\n");
  const events = [];
  let cur = null;
  let depth = 0;
  let calName = "";
  let calTz = "";
  for (const raw of lines) {
    if (!raw) continue;
    const ln = parseLine(raw);
    if (!ln) continue;
    if (ln.name === "BEGIN") {
      if (ln.value.toUpperCase() === "VEVENT" && !cur) { cur = { exdates: [] }; depth = 0; continue; }
      if (cur) depth++;
      continue;
    }
    if (ln.name === "END") {
      if (cur && ln.value.toUpperCase() === "VEVENT" && depth === 0) { events.push(cur); cur = null; continue; }
      if (cur && depth > 0) depth--;
      continue;
    }
    if (!cur) {
      if (ln.name === "X-WR-CALNAME") calName = unescapeText(ln.value).slice(0, 120);
      if (ln.name === "X-WR-TIMEZONE") calTz = ln.value.trim();
      continue;
    }
    if (depth > 0) continue; // dentro de VALARM etc.
    const dt = () => ({ raw: ln.value.trim(), tzid: ln.params.TZID || "", allDay: ln.params.VALUE === "DATE" || /^\d{8}$/.test(ln.value.trim()) });
    switch (ln.name) {
      case "UID": cur.uid = ln.value.trim().slice(0, 300); break;
      case "SUMMARY": cur.summary = unescapeText(ln.value).trim(); break;
      case "DESCRIPTION": cur.description = unescapeText(ln.value).trim(); break;
      case "LOCATION": cur.location = unescapeText(ln.value).trim(); break;
      case "STATUS": cur.status = ln.value.trim().toUpperCase(); break;
      case "URL": cur.url = ln.value.trim(); break;
      case "X-GOOGLE-CONFERENCE": cur.conference = ln.value.trim(); break;
      case "DTSTART": cur.dtstart = dt(); break;
      case "DTEND": cur.dtend = dt(); break;
      case "DURATION": cur.duration = ln.value.trim(); break;
      case "RRULE": cur.rrule = ln.value.trim(); break;
      case "EXDATE": for (const v of ln.value.split(",")) cur.exdates.push({ raw: v.trim(), tzid: ln.params.TZID || "", allDay: ln.params.VALUE === "DATE" || /^\d{8}$/.test(v.trim()) }); break;
      case "RECURRENCE-ID": cur.recurrenceId = dt(); break;
      default: break;
    }
  }
  return { calName, tz: calTz, events };
}

/* ---------- Fusos horários (sem dependências) ---------- */
function validTz(tz) { try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return true; } catch { return false; } }
function partsIn(ms, tz) {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const o = {};
  for (const p of f.formatToParts(new Date(ms))) o[p.type] = p.value;
  return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second };
}
function wallToUtc(y, m, d, h, mi, tz) {
  const guess = Date.UTC(y, m - 1, d, h, mi);
  if (!tz || !validTz(tz)) return guess;
  const p = partsIn(guess, tz);
  const off = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi) - guess;
  const first = guess - off;
  const p2 = partsIn(first, tz);
  const off2 = Date.UTC(p2.y, p2.m - 1, p2.d, p2.h, p2.mi) - first;
  return guess - off2;
}
const pad = n => String(n).padStart(2, "0");
const isoDate = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
/** Converte um DTSTART/DTEND em instante (ms) ou data inteira. */
function toInstant(dt, fallbackTz) {
  if (!dt || !dt.raw) return null;
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(dt.raw);
  if (!m) return null;
  const [, Y, M, D, h, mi, , z] = m;
  if (dt.allDay || h == null) return { allDay: true, date: isoDate(+Y, +M, +D), ms: Date.UTC(+Y, +M - 1, +D) };
  const ms = z ? Date.UTC(+Y, +M - 1, +D, +h, +mi) : wallToUtc(+Y, +M, +D, +h, +mi, dt.tzid || fallbackTz);
  return { allDay: false, ms };
}
function durationMs(v) {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(String(v || ""));
  if (!m) return 0;
  const [, sg, w, d, h, mi, s] = m;
  const t = ((+w || 0) * 7 * DAY) + ((+d || 0) * DAY) + ((+h || 0) * 3600000) + ((+mi || 0) * 60000) + ((+s || 0) * 1000);
  return sg === "-" ? -t : t;
}

/* ---------- Repetições ---------- */
const WD = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
function expand(ev, start, winFrom, winTo, tz, limit) {
  const out = [];
  if (!ev.rrule) { out.push(start); return out; }
  const r = {};
  for (const kv of ev.rrule.split(";")) { const [k, v] = kv.split("="); if (k) r[k.toUpperCase()] = v || ""; }
  const freq = r.FREQ;
  const interval = Math.max(1, parseInt(r.INTERVAL, 10) || 1);
  const count = parseInt(r.COUNT, 10) || 0;
  const until = r.UNTIL ? toInstant({ raw: r.UNTIL, allDay: /^\d{8}$/.test(r.UNTIL) }, tz) : null;
  const untilMs = until ? (until.allDay ? until.ms + DAY - 1 : until.ms) : Infinity;
  const byDay = (r.BYDAY || "").split(",").map(x => x.replace(/^[+-]?\d+/, "")).filter(x => x in WD).map(x => WD[x]);
  // Trabalha no "relógio de parede" do fuso para manter o horário no horário de verão
  const wall = start.allDay ? null : partsIn(start.ms, tz);
  const base = start.allDay ? new Date(start.ms) : new Date(Date.UTC(wall.y, wall.m - 1, wall.d));
  const mk = dayUtc => {
    if (start.allDay) return { allDay: true, ms: dayUtc, date: new Date(dayUtc).toISOString().slice(0, 10) };
    const dd = new Date(dayUtc);
    return { allDay: false, ms: wallToUtc(dd.getUTCFullYear(), dd.getUTCMonth() + 1, dd.getUTCDate(), wall.h, wall.mi, tz) };
  };
  let n = 0;
  const push = occ => {
    if (occ.ms > untilMs) return false;
    n++;
    if (count && n > count) return false;
    if (occ.ms >= winFrom && occ.ms <= winTo) out.push(occ);
    return out.length < limit && occ.ms <= winTo;
  };
  const b = base.getTime();
  if (freq === "WEEKLY" && byDay.length) {
    const startDow = new Date(b).getUTCDay();
    const weekStart = b - ((startDow + 6) % 7) * DAY;
    for (let w = 0; w < 2000; w++) {
      const ws = weekStart + w * interval * 7 * DAY;
      const days = byDay.map(dw => ws + ((dw + 6) % 7) * DAY).sort((x, y) => x - y);
      let go = true;
      for (const dms of days) { if (dms < b) continue; if (!push(mk(dms))) { go = false; break; } }
      if (!go) break;
    }
    return out;
  }
  for (let i = 0; i < 5000; i++) {
    let dms;
    const d0 = new Date(b);
    if (freq === "DAILY") dms = b + i * interval * DAY;
    else if (freq === "WEEKLY") dms = b + i * interval * 7 * DAY;
    else if (freq === "MONTHLY") { const t = new Date(Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() + i * interval, d0.getUTCDate())); if (t.getUTCDate() !== d0.getUTCDate()) continue; dms = t.getTime(); }
    else if (freq === "YEARLY") { const t = new Date(Date.UTC(d0.getUTCFullYear() + i * interval, d0.getUTCMonth(), d0.getUTCDate())); if (t.getUTCDate() !== d0.getUTCDate()) continue; dms = t.getTime(); }
    else { out.push(start); break; }
    if (!push(mk(dms))) break;
  }
  return out;
}

/** Eventos do ICS → ocorrências prontas para virar cartão, no fuso tz. */
function icsToOccurrences(text, { tz = "America/Sao_Paulo", now = Date.now() } = {}) {
  const cal = parseIcs(text);
  const zone = validTz(tz) ? tz : "America/Sao_Paulo";
  const winFrom = now - 30 * DAY;
  const winTo = now + 365 * DAY;
  const overrides = new Map();
  for (const ev of cal.events) {
    if (ev.recurrenceId && ev.uid) {
      const rid = toInstant(ev.recurrenceId, cal.tz || zone);
      if (rid) overrides.set(`${ev.uid}|${rid.ms}`, ev);
    }
  }
  const out = [];
  for (const ev of cal.events) {
    if (out.length >= MAX_EVENTS) break;
    if (ev.recurrenceId) continue;
    const start = toInstant(ev.dtstart, cal.tz || zone);
    if (!start) continue;
    const endI = toInstant(ev.dtend, cal.tz || zone);
    const dur = endI ? endI.ms - start.ms : (ev.duration ? durationMs(ev.duration) : (start.allDay ? DAY : 3600000));
    const ex = new Set(ev.exdates.map(x => toInstant(x, cal.tz || zone)?.ms).filter(Number.isFinite));
    const occs = expand(ev, start, winFrom - Math.max(0, dur), winTo, cal.tz || zone, MAX_EVENTS - out.length);
    for (const occ of occs) {
      if (ex.has(occ.ms)) continue;
      const ov = ev.uid ? overrides.get(`${ev.uid}|${occ.ms}`) : null;
      const src = ov || ev;
      const s = ov ? toInstant(ov.dtstart, cal.tz || zone) || occ : occ;
      const e2 = ov ? toInstant(ov.dtend, cal.tz || zone) : null;
      const endMs = e2 ? e2.ms : s.ms + dur;
      if ((src.status || "") === "CANCELLED") continue;
      if (endMs < winFrom) continue;
      let card;
      if (s.allDay) {
        const endDay = new Date(Math.max(s.ms, endMs - DAY)).toISOString().slice(0, 10);
        card = { start: s.date || new Date(s.ms).toISOString().slice(0, 10), end: endDay, startTime: "", endTime: "" };
      } else {
        const a = partsIn(s.ms, zone), b = partsIn(endMs, zone);
        card = { start: isoDate(a.y, a.m, a.d), end: isoDate(b.y, b.m, b.d), startTime: `${pad(a.h)}:${pad(a.mi)}`, endTime: `${pad(b.h)}:${pad(b.mi)}` };
      }
      const desc = String(src.description || "");
      const meet = (String(src.conference || "") + " " + desc + " " + String(src.location || "")).match(/https:\/\/(?:meet\.google\.com|[\w.-]*zoom\.us|teams\.microsoft\.com)\/[^\s<>"]+/i);
      out.push({
        key: `${ev.uid || crypto.createHash("sha1").update(String(ev.summary) + ev.dtstart.raw).digest("hex").slice(0, 16)}|${card.start}${card.startTime ? "T" + card.startTime : ""}`,
        name: String(src.summary || "").slice(0, 160) || "(sem título)",
        notes: desc.replace(/<[^>]+>/g, "").slice(0, 3000),
        location: String(src.location || "").slice(0, 300),
        meetingLink: meet ? meet[0] : "",
        allDay: Boolean(s.allDay),
        ...card
      });
    }
  }
  return { calName: cal.calName, events: out };
}

/* ---------- Rotas e aplicação nos projetos ---------- */
function install(ctx) {
  const now = () => (ctx.now ? ctx.now() : Date.now());
  const doFetch = (...a) => (ctx.fetchImpl || globalThis.fetch)(...a);
  let running = false;

  function store() {
    const db = ctx.getDb();
    if (!db.icsFeeds || typeof db.icsFeeds !== "object") db.icsFeeds = {};
    return db.icsFeeds;
  }
  const hashOf = c => crypto.createHash("sha1").update(JSON.stringify([c.name, c.start, c.end, c.startTime || "", c.endTime || "", c.location || "", c.notes || ""])).digest("hex").slice(0, 16);

  async function download(rawUrl) {
    let url = String(rawUrl || "").trim().replace(/^webcals?:\/\//i, "https://");
    for (let hop = 0; hop < 4; hop++) {
      const u = await ctx.assertSafePublicUrl(url);
      const resp = await doFetch(u.toString(), { redirect: "manual", headers: { Accept: "text/calendar, text/plain, */*", "User-Agent": "Ziza-Calendar-Import/1.0" }, signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined });
      if (resp.status >= 300 && resp.status < 400 && resp.headers.get("location")) { url = new URL(resp.headers.get("location"), u).toString(); continue; }
      if (!resp.ok) throw Object.assign(new Error(`HTTP ${resp.status}`), { code: resp.status === 404 ? "ICS_NOT_FOUND" : "ICS_HTTP" });
      const len = Number(resp.headers.get("content-length") || 0);
      if (len > MAX_BYTES) throw Object.assign(new Error("ICS_TOO_LARGE"), { code: "ICS_TOO_LARGE" });
      const buf = Buffer.from(await resp.arrayBuffer());
      if (buf.length > MAX_BYTES) throw Object.assign(new Error("ICS_TOO_LARGE"), { code: "ICS_TOO_LARGE" });
      const text = buf.toString("utf8");
      if (!/BEGIN:VCALENDAR/i.test(text.slice(0, 2000))) throw Object.assign(new Error("ICS_INVALID"), { code: "ICS_INVALID" });
      return text;
    }
    throw Object.assign(new Error("ICS_REDIRECTS"), { code: "ICS_HTTP" });
  }

  /** Cria/atualiza/remove cartões do projeto a partir das ocorrências. */
  function applyToTrip(trip, feedKey, label, occs, { removeMissing }) {
    const isPro = ctx.getTripMode(trip) === "professional";
    if (!trip.data || typeof trip.data !== "object") trip.data = { mode: isPro ? "professional" : "personal", activities: [] };
    if (!Array.isArray(trip.data.activities)) trip.data.activities = [];
    const acts = trip.data.activities;
    const cols = (isPro ? trip.data.columns : trip.data.personalColumns) || [];
    const doneId = String((isPro ? trip.data.params?.doneColumnId : trip.data.params?.personalDoneColumnId) || "");
    const col = cols.find(c => c && c.id !== doneId && !/conclu|feito|done|finaliz/i.test(String(c.title || ""))) || cols[0] || { id: isPro ? "assuntos" : "pcol_assuntos" };
    const types = new Set([...(trip.data.customCardTypes || []).map(t => t?.id || t?.name), ...acts.map(a => a?.type)].filter(Boolean));
    const byKey = new Map(acts.filter(a => a && a.source === "ics" && a.icsFeed === feedKey && a.icsKey).map(a => [a.icsKey, a]));
    const orders = acts.filter(a => a && (a.columnId === col.id || a.personalColId === col.id)).map(a => Number(a.order)).filter(Number.isFinite);
    let top = orders.length ? Math.min(...orders) : 0;
    const tag = String(label || "Agenda").slice(0, 40);
    const stats = { created: 0, updated: 0, removed: 0, kept: 0 };
    const seen = new Set();
    for (const o of occs) {
      seen.add(o.key);
      const fields = { name: o.name, start: o.start, end: o.end, startTime: o.startTime, endTime: o.endTime, location: o.location, notes: o.notes };
      const h = hashOf(fields);
      const have = byKey.get(o.key);
      if (have) {
        if (have.icsHash === h) { stats.kept++; continue; }
        if (hashOf(have) !== have.icsHash) { stats.kept++; continue; } // editado no Ziza: preserva
        Object.assign(have, fields, { icsHash: h, updatedAt: new Date(now()).toISOString() });
        if (o.meetingLink) have.meetingLink = o.meetingLink;
        stats.updated++;
        continue;
      }
      const type = o.allDay ? (types.has("Evento") || !isPro ? "Evento" : "Tarefa") : (types.has("Reunião") ? "Reunião" : (isPro ? "Reunião" : "Evento"));
      const card = {
        id: ctx.uid("act_"), ...fields, type, columnId: col.id, order: --top,
        tags: [tag], subtasks: [], attachments: [], source: "ics", icsFeed: feedKey, icsKey: o.key, icsHash: h,
        meetingLink: o.meetingLink || "", createdAt: now()
      };
      if (isPro) Object.assign(card, { priority: "Média", progress: 0, completed: false, labels: [] });
      else Object.assign(card, { personalColId: col.id, extraCost: 0, tickets: [], charges: 0 });
      acts.unshift(card);
      stats.created++;
    }
    if (removeMissing) {
      const today = new Date(now() - DAY).toISOString().slice(0, 10);
      for (let i = acts.length - 1; i >= 0; i--) {
        const a = acts[i];
        if (!a || a.source !== "ics" || a.icsFeed !== feedKey || seen.has(a.icsKey)) continue;
        if ((a.end || a.start || "") < today) continue; // passado fica como histórico
        if (hashOf(a) !== a.icsHash) continue; // editado no Ziza
        acts.splice(i, 1);
        stats.removed++;
      }
    }
    if (stats.created || stats.updated || stats.removed) {
      trip.revision = (trip.revision || 1) + 1;
      trip.updatedAt = Math.max(now(), Number(trip.updatedAt) || 0);
    }
    return stats;
  }

  async function runFeed(feed, user) {
    const db = ctx.getDb();
    const trip = db.trips?.[feed.tripId];
    if (!trip || trip.deletedAt || !user || !["owner", "editor"].includes(ctx.getTripAccess(trip, user) || "")) {
      feed.lastError = "PROJECT_UNAVAILABLE";
      feed.lastSyncAt = now();
      return null;
    }
    const url = ctx.decryptSecret(feed.urlEnc);
    const text = await download(url);
    const { calName, events } = icsToOccurrences(text, { tz: feed.tz, now: now() });
    if (calName && !feed.labelSet) feed.label = calName.slice(0, 40);
    const stats = applyToTrip(trip, feed.id, feed.label, events, { removeMissing: true });
    feed.lastSyncAt = now();
    feed.lastError = "";
    feed.count = events.length;
    return stats;
  }

  function view(feed) {
    let host = "";
    try { host = new URL(ctx.decryptSecret(feed.urlEnc).replace(/^webcals?:/i, "https:")).hostname; } catch {}
    return { id: feed.id, tripId: feed.tripId, label: feed.label, host, lastSyncAt: feed.lastSyncAt || null, lastError: feed.lastError || "", count: feed.count || 0, createdAt: feed.createdAt };
  }
  const errCode = err => String(err?.code && /^ICS_/.test(err.code) ? err.code : /privad|bloquead|não permitido|resolver|inválida/i.test(String(err?.message)) ? "ICS_URL_BLOCKED" : "ICS_FAILED");

  async function handle(req, res, pathname, url) {
    if (!pathname.startsWith("/api/calendar/")) return false;
    // v218 (C-14): a assinatura pública .ics (Google Agenda, Apple, Outlook) não tem login —
    // fica com a rota do servidor, que confere o token em tempo constante e limita por IP.
    if (/^\/api\/calendar\/[a-f0-9]{16,64}\.ics$/i.test(pathname)) return false;
    const send = (status, data) => (ctx.sendJson(res, status, data), true);
    const auth = ctx.getAuthUser(req);
    if (!auth) return send(401, { ok: false, error: "UNAUTHENTICATED" });
    const user = auth.user;
    const db = ctx.getDb();
    const canEdit = trip => trip && !trip.deletedAt && ["owner", "editor"].includes(ctx.getTripAccess(trip, user) || "");

    if (pathname === "/api/calendar/import" && req.method === "POST") {
      const body = await ctx.readBody(req);
      const trip = db.trips?.[String(body.tripId || "")];
      if (!canEdit(trip)) return send(403, { ok: false, error: "READ_ONLY_PROJECT" });
      const rawUrl = String(body.url || "").trim();
      if (!/^(https?|webcals?):\/\//i.test(rawUrl) || rawUrl.length > 2000) return send(400, { ok: false, error: "ICS_URL_INVALID" });
      if (ctx.checkRateLimit && !ctx.checkRateLimit(`ics:${user.id}`, 20, 60 * 60 * 1000).allowed) return send(429, { ok: false, error: "RATE_LIMITED" });
      const tz = /^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+){0,2}$/.test(String(body.tz || "")) && validTz(body.tz) ? String(body.tz) : "America/Sao_Paulo";
      let text;
      try { text = await download(rawUrl); } catch (err) { return send(400, { ok: false, error: errCode(err) }); }
      const { calName, events } = icsToOccurrences(text, { tz, now: now() });
      const label = String(body.label || "").trim().slice(0, 40) || calName.slice(0, 40) || "Agenda";
      const feeds = store();
      let feed = null;
      if (body.subscribe) {
        const mine = Object.values(feeds).filter(f => f.tripId === trip.id);
        if (mine.length >= MAX_FEEDS_PER_TRIP) return send(409, { ok: false, error: "ICS_TOO_MANY_FEEDS" });
        feed = { id: ctx.uid("ics_"), tripId: trip.id, userId: user.id, urlEnc: ctx.encryptSecret(rawUrl), label, labelSet: Boolean(String(body.label || "").trim()), tz, createdAt: now(), lastSyncAt: now(), lastError: "", count: events.length };
        feeds[feed.id] = feed;
      }
      const stats = applyToTrip(trip, feed ? feed.id : `once_${crypto.createHash("sha1").update(rawUrl).digest("hex").slice(0, 10)}`, label, events, { removeMissing: false });
      ctx.saveDb();
      if (ctx.auditLog) ctx.auditLog("calendar.import", { userId: user.id, email: user.email, detail: `${stats.created} criados, ${stats.updated} atualizados no projeto ${trip.id}${feed ? " (assinatura)" : ""}` });
      return send(200, { ok: true, total: events.length, ...stats, feed: feed ? view(feed) : null, revision: trip.revision });
    }

    if (pathname === "/api/calendar/feeds" && req.method === "GET") {
      const tripId = url?.searchParams?.get("trip") || "";
      const trip = db.trips?.[tripId];
      if (!trip || !ctx.getTripAccess(trip, user)) return send(404, { ok: false, error: "NOT_FOUND" });
      return send(200, { ok: true, feeds: Object.values(store()).filter(f => f.tripId === tripId).map(view) });
    }

    const fm = pathname.match(/^\/api\/calendar\/feeds\/([A-Za-z0-9_-]{1,80})(\/sync)?$/);
    if (fm) {
      const feed = store()[fm[1]];
      const trip = feed ? db.trips?.[feed.tripId] : null;
      if (!feed || !canEdit(trip)) return send(404, { ok: false, error: "NOT_FOUND" });
      if (req.method === "DELETE" && !fm[2]) {
        delete store()[feed.id];
        ctx.saveDb();
        return send(200, { ok: true });
      }
      if (req.method === "POST" && fm[2]) {
        try {
          const stats = await runFeed(feed, db.users?.[feed.userId] || user);
          ctx.saveDb();
          return send(200, { ok: true, ...(stats || {}), feed: view(feed) });
        } catch (err) {
          feed.lastError = errCode(err);
          ctx.saveDb();
          return send(400, { ok: false, error: feed.lastError, feed: view(feed) });
        }
      }
    }
    return send(404, { ok: false, error: "NOT_FOUND" });
  }

  /** Agendador do servidor: reimporta as assinaturas a cada 30 minutos. */
  async function tick() {
    if (running) return;
    running = true;
    try {
      const db = ctx.getDb();
      let dirty = false;
      for (const feed of Object.values(store())) {
        if (now() - (feed.lastSyncAt || 0) < REFRESH_MS) continue;
        try { await runFeed(feed, db.users?.[feed.userId]); } catch (err) { feed.lastError = errCode(err); feed.lastSyncAt = now(); }
        dirty = true;
      }
      if (dirty) ctx.saveDb();
    } finally { running = false; }
  }

  return { handle, tick, applyToTrip };
}

module.exports = { install, parseIcs, icsToOccurrences, wallToUtc };
