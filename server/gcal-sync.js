"use strict";
/* ==========================================================================
   Ziza — Sincronização automática com o Google Agenda (v136)
   --------------------------------------------------------------------------
   - O usuário autoriza uma vez (Google Identity Services, fluxo "code" em popup,
     redirect_uri=postmessage); o servidor troca o código pelo refresh token e o
     guarda cifrado (AES-256-GCM, mesmo cofre das demais credenciais).
   - Escopo mínimo: calendar.app.created (o app só enxerga as agendas que ele
     mesmo cria). Cada projeto ativado ganha uma agenda própria "Ziza · …".
   - A cada minuto o agendador do servidor compara a revisão do projeto com a
     última sincronizada e aplica as diferenças (criar, alterar, excluir), venha
     a mudança do app, do WhatsApp, do e-mail ou de outro colaborador.
   - Dados em db.gcalSync.users[userId] = { refreshEnc, connectedAt, tz,
     projects: { [tripId]: { enabled, calendarId, events: { tag: {id, hash} },
     syncedSig, syncedAt, lastError } } }
   ========================================================================== */
const crypto = require("node:crypto");

const SCOPE = "https://www.googleapis.com/auth/calendar.app.created";
const API = "https://www.googleapis.com/calendar/v3";
const MAX_OPS_PER_RUN = 150;
const DEBOUNCE_MS = 15000;

function install(ctx) {
  const now = () => (ctx.now ? ctx.now() : Date.now());
  const doFetch = (...a) => (ctx.fetchImpl || globalThis.fetch)(...a);
  const log = (...a) => (ctx.logger || console).error("[gcal]", ...a);
  const tokens = new Map();
  let running = false;

  const oauth = () => {
    const o = ctx.getGoogleOAuth ? ctx.getGoogleOAuth() : {};
    return { clientId: String(o.clientId || "").trim(), clientSecret: String(o.clientSecret || "").trim() };
  };
  const available = () => { const o = oauth(); return Boolean(o.clientId && o.clientSecret); };

  function store() {
    const db = ctx.getDb();
    if (!db.gcalSync || typeof db.gcalSync !== "object") db.gcalSync = {};
    if (!db.gcalSync.users || typeof db.gcalSync.users !== "object") db.gcalSync.users = {};
    return db.gcalSync;
  }
  const connOf = userId => store().users[userId] || null;
  const save = () => ctx.saveDb();

  async function googleForm(url, params) {
    const resp = await doFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(params).toString(),
      signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined
    });
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok) throw Object.assign(new Error(json.error_description || json.error || `HTTP ${resp.status}`), { status: resp.status, code: json.error || "" });
    return json;
  }

  async function exchangeCode(code) {
    const o = oauth();
    return googleForm("https://oauth2.googleapis.com/token", {
      code, client_id: o.clientId, client_secret: o.clientSecret, redirect_uri: "postmessage", grant_type: "authorization_code"
    });
  }

  async function accessToken(userId) {
    const hit = tokens.get(userId);
    if (hit && hit.exp > now() + 60000) return hit.token;
    const conn = connOf(userId);
    const refresh = conn ? ctx.decryptSecret(conn.refreshEnc) : "";
    if (!refresh) throw Object.assign(new Error("GOOGLE_NOT_CONNECTED"), { code: "GOOGLE_NOT_CONNECTED" });
    const o = oauth();
    try {
      const r = await googleForm("https://oauth2.googleapis.com/token", {
        client_id: o.clientId, client_secret: o.clientSecret, refresh_token: refresh, grant_type: "refresh_token"
      });
      tokens.set(userId, { token: r.access_token, exp: now() + (Number(r.expires_in) || 3500) * 1000 });
      if (conn.revoked) { conn.revoked = false; save(); }
      return r.access_token;
    } catch (err) {
      if (err.code === "invalid_grant") { conn.revoked = true; conn.lastError = "GOOGLE_ACCESS_REVOKED"; save(); }
      throw err;
    }
  }

  async function gapi(token, method, path, body) {
    const resp = await doFetch(`${API}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined
    });
    if (resp.status === 204) return { status: 204, data: null };
    const data = await resp.json().catch(() => null);
    if (resp.status === 404 || resp.status === 410) return { status: resp.status, data };
    if (!resp.ok) throw Object.assign(new Error(data?.error?.message || `Google Agenda HTTP ${resp.status}`), { status: resp.status });
    return { status: resp.status, data };
  }

  /* ---------- Eventos desejados a partir dos cartões ---------- */
  const tripMode = t => (ctx.getTripMode ? ctx.getTripMode(t) : ((t?.mode || t?.data?.mode) === "professional" ? "professional" : "personal"));
  const tripTitle = t => String(t?.data?.title || t?.name || "Ziza");
  // v161: cartões importados de outra agenda (ICS) não voltam para o Google em duplicidade
  const liveActs = t => (Array.isArray(t?.data?.activities) ? t.data.activities : []).filter(a => a && !a.archived && !a.deletedAt && a.start && a.source !== "ics");
  const addDays = (iso, n) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const hm = v => (/^\d{2}:\d{2}/.test(String(v || "")) ? String(v).slice(0, 5) : "");
  const signature = t => `${t.revision || 0}:${t.updatedAt || 0}`;
  const hash = obj => crypto.createHash("sha1").update(JSON.stringify(obj)).digest("hex").slice(0, 16);

  function desiredEvents(trip, tz) {
    const isPro = tripMode(trip) === "professional";
    const cols = (isPro ? trip.data?.columns : trip.data?.personalColumns) || [];
    const colName = a => ((Array.isArray(cols) ? cols : []).find(c => c.id === (isPro ? a.columnId : (a.personalColId || a.columnId))) || {}).title || "";
    const rem = String(trip.data?.params?.calendarReminderTime || "09:00");
    const [rh, rm] = rem.split(":").map(x => parseInt(x, 10) || 0);
    const allDayMins = Math.max(60, 24 * 60 - (rh * 60 + rm));
    const base = ctx.appUrl ? ctx.appUrl() : "";
    const out = new Map();
    for (const a of liveActs(trip)) {
      const st = hm(a.startTime), et = hm(a.endTime);
      const endDate = a.end && a.end >= a.start ? a.end : a.start;
      let start, end;
      if (st) {
        let endTime = et;
        if (!endTime || (endDate === a.start && endTime <= st)) {
          const [h, m] = st.split(":").map(Number);
          const e = Math.min(23 * 60 + 59, h * 60 + m + 60);
          endTime = `${String(Math.floor(e / 60)).padStart(2, "0")}:${String(e % 60).padStart(2, "0")}`;
        }
        start = { dateTime: `${a.start}T${st}:00`, timeZone: tz };
        end = { dateTime: `${endDate}T${endTime}:00`, timeZone: tz };
      } else {
        start = { date: a.start };
        end = { date: addDays(endDate, 1) };
      }
      const col = colName(a);
      const lines = [`${isPro ? "Projeto" : "Planejamento"}: ${tripTitle(trip)}`];
      if (col) lines.push(`Lista: ${col}`);
      if (a.type) lines.push(`Tipo: ${a.type}`);
      if (a.assignee) lines.push(`Responsável: ${a.assignee}`);
      if (a.priority) lines.push(`Prioridade: ${a.priority}`);
      if (a.from || a.to) lines.push(`Trecho: ${a.from || "?"} → ${a.to || "?"}`);
      if (a.bookingRef) lines.push(`Reserva: ${a.bookingRef}`);
      if (Array.isArray(a.subtasks) && a.subtasks.length) lines.push(`Subtarefas: ${a.subtasks.map(s => `${s.done ? "[x]" : "[ ]"} ${s.text || ""}`).join(" | ")}`);
      if (a.notes) lines.push("", String(a.notes).slice(0, 3000));
      if (base) lines.push("", `${base}/?${new URLSearchParams({ project: trip.id, mode: tripMode(trip), card: a.id })}`);
      const done = Boolean(a.completed || Number(a.progress) >= 100);
      const payload = {
        summary: `${done ? "[OK] " : ""}${isPro && col ? `[${col}] ` : ""}${a.name || "Sem título"}`.slice(0, 250),
        description: lines.join("\n"),
        location: String(a.location || a.to || a.from || "").slice(0, 500),
        start, end,
        reminders: { useDefault: false, overrides: st ? [{ method: "popup", minutes: 30 }] : [{ method: "popup", minutes: allDayMins }] }
      };
      const tag = `mp_${a.id}`;
      const h = hash(payload);
      payload.extendedProperties = { private: { myplanTag: tag, myplanTrip: String(trip.id), myplanHash: h } };
      out.set(tag, { hash: h, payload });
    }
    return out;
  }

  async function ensureCalendar(token, trip, proj, tz) {
    const summary = `Ziza · ${tripTitle(trip)}${tripMode(trip) === "professional" ? " (Pro)" : ""}`.slice(0, 200);
    if (proj.calendarId) {
      const r = await gapi(token, "GET", `/calendars/${encodeURIComponent(proj.calendarId)}`);
      if (r.status === 200) {
        if (r.data && r.data.summary !== summary) await gapi(token, "PATCH", `/calendars/${encodeURIComponent(proj.calendarId)}`, { summary }).catch(() => {});
        return proj.calendarId;
      }
      proj.calendarId = "";
      proj.events = {};
    }
    const c = await gapi(token, "POST", "/calendars", { summary, description: `Agenda criada e mantida pelo Ziza.\n[MyPlanTrip:${trip.id}]`, timeZone: tz });
    if (!c.data?.id) throw new Error("CALENDAR_CREATE_FAILED");
    proj.calendarId = c.data.id;
    proj.events = {};
    return proj.calendarId;
  }

  /** Sincroniza um projeto de um usuário. Devolve { created, updated, deleted, unchanged, complete }. */
  async function syncProject(userId, tripId) {
    const db = ctx.getDb();
    const conn = connOf(userId);
    const user = db.users?.[userId];
    const trip = db.trips?.[tripId];
    const proj = conn?.projects?.[tripId];
    if (!conn || !user || !proj) return { skipped: "not_enabled" };
    if (!trip || trip.deletedAt || !ctx.getTripAccess(trip, user)) {
      proj.enabled = false;
      proj.lastError = "PROJECT_UNAVAILABLE";
      save();
      return { skipped: "project_unavailable" };
    }
    const sig = signature(trip);
    const tz = conn.tz || "America/Sao_Paulo";
    const stats = { created: 0, updated: 0, deleted: 0, unchanged: 0, complete: true };
    try {
      const token = await accessToken(userId);
      const calId = await ensureCalendar(token, trip, proj, tz);
      const base = `/calendars/${encodeURIComponent(calId)}/events`;
      const want = desiredEvents(trip, tz);
      if (!proj.events || typeof proj.events !== "object") proj.events = {};
      let ops = 0;
      for (const [tag, ev] of want) {
        const have = proj.events[tag];
        if (have && have.hash === ev.hash) { stats.unchanged++; continue; }
        if (ops++ >= MAX_OPS_PER_RUN) { stats.complete = false; break; }
        if (have && have.id) {
          const r = await gapi(token, "PATCH", `${base}/${encodeURIComponent(have.id)}`, ev.payload);
          if (r.status === 200) { proj.events[tag] = { id: have.id, hash: ev.hash }; stats.updated++; continue; }
        }
        const r = await gapi(token, "POST", base, ev.payload);
        if (r.data?.id) { proj.events[tag] = { id: r.data.id, hash: ev.hash }; stats.created++; }
      }
      for (const [tag, have] of Object.entries(proj.events)) {
        if (want.has(tag)) continue;
        if (ops++ >= MAX_OPS_PER_RUN) { stats.complete = false; break; }
        if (have?.id) await gapi(token, "DELETE", `${base}/${encodeURIComponent(have.id)}`);
        delete proj.events[tag];
        stats.deleted++;
      }
      if (stats.complete) proj.syncedSig = sig;
      proj.syncedAt = now();
      proj.lastError = "";
      save();
      return stats;
    } catch (err) {
      proj.lastError = String(err.code || err.message || err).slice(0, 200);
      proj.lastErrorAt = now();
      save();
      log("sync:", tripId, proj.lastError);
      throw err;
    }
  }

  /** Chamado pelo agendador do servidor (a cada minuto). */
  async function tick() {
    if (running || !available()) return;
    running = true;
    try {
      const db = ctx.getDb();
      for (const [userId, conn] of Object.entries(store().users)) {
        if (!conn || conn.revoked || !conn.refreshEnc) continue;
        for (const [tripId, proj] of Object.entries(conn.projects || {})) {
          if (!proj || !proj.enabled) continue;
          const trip = db.trips?.[tripId];
          if (!trip) continue;
          if (proj.syncedSig === signature(trip)) continue;
          if (now() - (Number(trip.updatedAt) || 0) < DEBOUNCE_MS) continue;
          if (proj.lastErrorAt && now() - proj.lastErrorAt < 5 * 60000) continue;
          try { await syncProject(userId, tripId); } catch {}
        }
      }
    } finally {
      running = false;
    }
  }

  function statusFor(user, tripId) {
    const conn = connOf(user.id);
    const o = oauth();
    const proj = tripId && conn?.projects?.[tripId];
    return {
      ok: true,
      available: available(),
      clientId: o.clientId,
      scope: SCOPE,
      connected: Boolean(conn && conn.refreshEnc),
      revoked: Boolean(conn && conn.revoked),
      connectedAt: conn?.connectedAt || null,
      projects: Object.entries(conn?.projects || {}).filter(([, p]) => p && p.enabled).map(([id]) => id),
      project: proj ? { enabled: Boolean(proj.enabled), syncedAt: proj.syncedAt || null, lastError: proj.lastError || "", hasCalendar: Boolean(proj.calendarId) } : null
    };
  }

  function setProject(user, trip, enabled) {
    const conn = connOf(user.id);
    if (!conn || !conn.refreshEnc) return { error: "GOOGLE_NOT_CONNECTED" };
    if (!conn.projects) conn.projects = {};
    const p = conn.projects[trip.id] || (conn.projects[trip.id] = { enabled: false, calendarId: "", events: {} });
    p.enabled = Boolean(enabled);
    p.syncedSig = "";
    p.lastError = "";
    p.lastErrorAt = 0;
    save();
    return { ok: true, enabled: p.enabled };
  }

  /* ---------- v161: sala do Google Meet criada pela API do Google Agenda ---------- */
  async function ensureMeetCalendar(token, conn, tz) {
    if (conn.meetCalendarId) {
      const r = await gapi(token, "GET", `/calendars/${encodeURIComponent(conn.meetCalendarId)}`);
      if (r.status === 200) return conn.meetCalendarId;
    }
    const c = await gapi(token, "POST", "/calendars", { summary: "Ziza · Reuniões", description: "Reuniões com Google Meet criadas pelo Ziza.", timeZone: tz });
    if (!c.data?.id) throw new Error("CALENDAR_CREATE_FAILED");
    conn.meetCalendarId = c.data.id;
    return conn.meetCalendarId;
  }
  const meetOf = ev => (ev?.hangoutLink || (ev?.conferenceData?.entryPoints || []).find(e => e.entryPointType === "video")?.uri || "");

  /** Cria (ou reaproveita) o evento com sala do Meet para um cartão. */
  async function createMeet(user, body) {
    const conn = connOf(user.id);
    if (!conn || !conn.refreshEnc || conn.revoked) throw Object.assign(new Error("GOOGLE_NOT_CONNECTED"), { code: "GOOGLE_NOT_CONNECTED" });
    const tz = conn.tz || "America/Sao_Paulo";
    const token = await accessToken(user.id);
    const db = ctx.getDb();
    const trip = body.tripId ? db.trips?.[body.tripId] : null;
    if (trip && !ctx.getTripAccess(trip, user)) throw Object.assign(new Error("NOT_FOUND"), { code: "NOT_FOUND" });
    const cardId = String(body.cardId || "").slice(0, 80);
    const card = trip && cardId ? (trip.data?.activities || []).find(a => a && a.id === cardId) : null;
    const title = String(body.title || card?.name || "Reunião").trim().slice(0, 250) || "Reunião";
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(body.date || "")) ? body.date : (card?.start || new Date(now()).toISOString().slice(0, 10));
    const time = hm(body.time) || hm(card?.startTime) || "";
    const mins = Math.min(600, Math.max(15, parseInt(body.durationMin, 10) || 60));
    let start, end;
    if (time) {
      const [h, m] = time.split(":").map(Number);
      const e = h * 60 + m + mins;
      const endDate = e >= 24 * 60 ? addDays(date, 1) : date;
      const em = e % (24 * 60);
      start = { dateTime: `${date}T${time}:00`, timeZone: tz };
      end = { dateTime: `${endDate}T${pad2(Math.floor(em / 60))}:${pad2(em % 60)}:00`, timeZone: tz };
    } else {
      start = { date };
      end = { date: addDays(date, 1) };
    }
    const base = ctx.appUrl ? ctx.appUrl() : "";
    const description = [String(body.notes || "").slice(0, 2000), trip && cardId && base ? `${base}/?${new URLSearchParams({ project: trip.id, mode: tripMode(trip), card: cardId })}` : ""].filter(Boolean).join("\n\n");
    const conf = { createRequest: { requestId: crypto.randomUUID(), conferenceSolutionKey: { type: "hangoutsMeet" } } };
    // Projeto já sincronizado: a sala entra no próprio evento do cartão (sem evento duplicado)
    const proj = trip ? conn.projects?.[trip.id] : null;
    let calId, eventId = "";
    if (proj && proj.enabled && card) {
      calId = await ensureCalendar(token, trip, proj, tz);
      const tag = `mp_${card.id}`;
      eventId = proj.events?.[tag]?.id || "";
      if (eventId) {
        const r = await gapi(token, "PATCH", `/calendars/${encodeURIComponent(calId)}/events/${encodeURIComponent(eventId)}?conferenceDataVersion=1`, { conferenceData: conf });
        if (r.status === 200 && meetOf(r.data)) { save(); return { meetUrl: meetOf(r.data), eventId, htmlLink: r.data.htmlLink || "" }; }
        if (r.status !== 200) eventId = "";
      }
      const r = await gapi(token, "POST", `/calendars/${encodeURIComponent(calId)}/events?conferenceDataVersion=1`, { summary: title, description, location: String(card.location || ""), start, end, conferenceData: conf, extendedProperties: { private: { myplanTag: tag, myplanTrip: String(trip.id) } } });
      if (!r.data?.id) throw new Error("MEET_CREATE_FAILED");
      if (!proj.events) proj.events = {};
      proj.events[tag] = { id: r.data.id, hash: "" }; // a próxima sincronização completa os detalhes sem tirar a sala
      save();
      return { meetUrl: await waitMeet(token, calId, r.data), eventId: r.data.id, htmlLink: r.data.htmlLink || "" };
    }
    calId = await ensureMeetCalendar(token, conn, tz);
    if (!conn.meetEvents) conn.meetEvents = {};
    const key = trip && cardId ? `${trip.id}:${cardId}` : "";
    if (key && conn.meetEvents[key]) {
      const r = await gapi(token, "PATCH", `/calendars/${encodeURIComponent(calId)}/events/${encodeURIComponent(conn.meetEvents[key])}?conferenceDataVersion=1`, { summary: title, description, start, end });
      if (r.status === 200 && meetOf(r.data)) return { meetUrl: meetOf(r.data), eventId: r.data.id, htmlLink: r.data.htmlLink || "" };
    }
    const r = await gapi(token, "POST", `/calendars/${encodeURIComponent(calId)}/events?conferenceDataVersion=1`, { summary: title, description, start, end, conferenceData: conf });
    if (!r.data?.id) throw new Error("MEET_CREATE_FAILED");
    if (key) {
      conn.meetEvents[key] = r.data.id;
      const keys = Object.keys(conn.meetEvents);
      if (keys.length > 500) keys.slice(0, keys.length - 500).forEach(k => delete conn.meetEvents[k]);
    }
    save();
    return { meetUrl: await waitMeet(token, calId, r.data), eventId: r.data.id, htmlLink: r.data.htmlLink || "" };
  }
  const pad2 = n => String(n).padStart(2, "0");
  async function waitMeet(token, calId, ev) {
    let link = meetOf(ev);
    for (let i = 0; !link && i < 4; i++) {
      await new Promise(r => setTimeout(r, 900));
      const g = await gapi(token, "GET", `/calendars/${encodeURIComponent(calId)}/events/${encodeURIComponent(ev.id)}`);
      link = meetOf(g.data);
    }
    if (!link) throw Object.assign(new Error("MEET_PENDING"), { code: "MEET_PENDING" });
    return link;
  }

  /* ---------- Rotas ---------- */
  async function handle(req, res, pathname, url) {
    if (!pathname.startsWith("/api/gcal")) return false;
    const send = (status, data) => (ctx.sendJson(res, status, data), true);
    const auth = ctx.getAuthUser(req);
    if (!auth) return send(401, { ok: false, error: "UNAUTHENTICATED" });
    const user = auth.user;
    const tripParam = url?.searchParams?.get("trip") || "";

    if (pathname === "/api/gcal/status" && req.method === "GET") return send(200, statusFor(user, tripParam));

    if (pathname === "/api/gcal/connect" && req.method === "POST") {
      if (!available()) return send(503, { ok: false, error: "GOOGLE_NOT_CONFIGURED" });
      const body = await ctx.readBody(req);
      const code = String(body.code || "").trim();
      if (!code || code.length > 2048) return send(400, { ok: false, error: "INVALID_CODE" });
      let r;
      try { r = await exchangeCode(code); } catch (err) { return send(400, { ok: false, error: "GOOGLE_EXCHANGE_FAILED", detail: String(err.message).slice(0, 160) }); }
      if (!String(r.scope || "").includes("calendar")) return send(400, { ok: false, error: "SCOPE_NOT_GRANTED" });
      const users = store().users;
      const prev = users[user.id];
      const refresh = r.refresh_token || (prev ? ctx.decryptSecret(prev.refreshEnc) : "");
      if (!refresh) return send(400, { ok: false, error: "NO_REFRESH_TOKEN" });
      const tz = /^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+){0,2}$/.test(String(body.tz || "")) ? String(body.tz) : (prev?.tz || "America/Sao_Paulo");
      users[user.id] = { ...(prev || {}), refreshEnc: ctx.encryptSecret(refresh), connectedAt: now(), tz, revoked: false, projects: prev?.projects || {} };
      tokens.set(user.id, { token: r.access_token, exp: now() + (Number(r.expires_in) || 3500) * 1000 });
      if (tripParam && ctx.getDb().trips?.[tripParam] && ctx.getTripAccess(ctx.getDb().trips[tripParam], user)) setProject(user, ctx.getDb().trips[tripParam], true);
      save();
      if (ctx.auditLog) ctx.auditLog("gcal.connected", { userId: user.id, email: user.email });
      if (tripParam) syncProject(user.id, tripParam).catch(() => {});
      return send(200, statusFor(user, tripParam));
    }

    const pm = pathname.match(/^\/api\/gcal\/projects\/([A-Za-z0-9_-]{1,80})(\/sync)?$/);
    if (pm && req.method === "POST") {
      const trip = ctx.getDb().trips?.[pm[1]];
      if (!trip || trip.deletedAt || !ctx.getTripAccess(trip, user)) return send(404, { ok: false, error: "NOT_FOUND" });
      if (pm[2]) {
        try { const s = await syncProject(user.id, trip.id); return send(200, { ...statusFor(user, trip.id), result: s }); } catch (err) {
          return send(502, { ok: false, error: String(err.code || "GOOGLE_SYNC_FAILED"), detail: String(err.message).slice(0, 160) });
        }
      }
      const body = await ctx.readBody(req);
      const r = setProject(user, trip, body.enabled !== false);
      if (r.error) return send(409, { ok: false, error: r.error });
      if (r.enabled) syncProject(user.id, trip.id).catch(() => {});
      return send(200, statusFor(user, trip.id));
    }

    if (pathname === "/api/gcal/meet" && req.method === "POST") {
      if (!available()) return send(409, { ok: false, error: "GOOGLE_NOT_CONFIGURED" }); // 409 (não 503): sem novas tentativas automáticas
      const body = await ctx.readBody(req);
      try {
        const r = await createMeet(user, body);
        if (ctx.auditLog) ctx.auditLog("gcal.meet_created", { userId: user.id, email: user.email, detail: `Sala do Meet para o cartão ${String(body.cardId || "").slice(0, 40)}` });
        return send(200, { ok: true, ...r });
      } catch (err) {
        const code = String(err.code || "");
        if (code === "GOOGLE_NOT_CONNECTED" || code === "invalid_grant") return send(409, { ...statusFor(user, ""), ok: false, error: "GOOGLE_NOT_CONNECTED" });
        if (code === "NOT_FOUND") return send(404, { ok: false, error: "NOT_FOUND" });
        log("meet:", err.message);
        return send(422, { ok: false, error: code === "MEET_PENDING" ? "MEET_PENDING" : "MEET_CREATE_FAILED", detail: String(err.message).slice(0, 160) });
      }
    }

    if (pathname === "/api/gcal/connect" && req.method === "DELETE") {
      const conn = connOf(user.id);
      const refresh = conn ? ctx.decryptSecret(conn.refreshEnc) : "";
      if (refresh) { try { await googleForm("https://oauth2.googleapis.com/revoke", { token: refresh }); } catch {} }
      delete store().users[user.id];
      tokens.delete(user.id);
      save();
      if (ctx.auditLog) ctx.auditLog("gcal.disconnected", { userId: user.id, email: user.email });
      return send(200, statusFor(user, tripParam));
    }
    return send(404, { ok: false, error: "NOT_FOUND" });
  }

  return { handle, tick, syncProject, setProject, statusFor, desiredEvents, available, createMeet, SCOPE };
}

module.exports = { install, SCOPE };
