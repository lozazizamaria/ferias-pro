/* ==========================================================================
   v161 — Entrega D: Google Meet automático e importação de agenda por ICS
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const Cal = require(path.join(ROOT, "server/calendar-import.js"));
const Gcal = require(path.join(ROOT, "server/gcal-sync.js"));
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const NOW = Date.UTC(2026, 11, 14, 12, 0); // 14/12/2026

const ICS = [
  "BEGIN:VCALENDAR", "VERSION:2.0", "X-WR-CALNAME:Trabalho", "X-WR-TIMEZONE:America/Sao_Paulo",
  "BEGIN:VEVENT", "UID:a1@x", "SUMMARY:Reunião\\, diretoria", "DTSTART:20261215T130000Z", "DTEND:20261215T140000Z",
  "DESCRIPTION:Pauta\\nLink: https://meet.google.com/abc-defg-hij", "LOCATION:Sala 3", "BEGIN:VALARM", "TRIGGER:-PT10M", "SUMMARY:alarme", "END:VALARM", "END:VEVENT",
  "BEGIN:VEVENT", "UID:a2@x", "SUMMARY:Feriado", "DTSTART;VALUE=DATE:20261225", "DTEND;VALUE=DATE:20261226", "END:VEVENT",
  "BEGIN:VEVENT", "UID:a3@x", "SUMMARY:Daily", "DTSTART;TZID=America/Sao_Paulo:20261214T090000", "DTEND;TZID=America/Sao_Paulo:20261214T091500",
  "RRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=6", "EXDATE;TZID=America/Sao_Paulo:20261216T090000", "END:VEVENT",
  "BEGIN:VEVENT", "UID:a3@x", "RECURRENCE-ID;TZID=America/Sao_Paulo:20261221T090000", "SUMMARY:Daily (adiada)",
  "DTSTART;TZID=America/Sao_Paulo:20261221T110000", "DTEND;TZID=America/Sao_Paulo:20261221T111500", "END:VEVENT",
  "BEGIN:VEVENT", "UID:a4@x", "SUMMARY:Cancelada", "STATUS:CANCELLED", "DTSTART:20261216T130000Z", "END:VEVENT",
  "BEGIN:VEVENT", "UID:a5@x", "SUMMARY:Muito antiga", "DTSTART:20240101T130000Z", "END:VEVENT",
  "END:VCALENDAR"
].join("\r\n");

test("ICS: fusos, dia inteiro, repetição semanal com exceção e ocorrência alterada", () => {
  const { calName, events } = Cal.icsToOccurrences(ICS, { tz: "America/Sao_Paulo", now: NOW });
  assert.equal(calName, "Trabalho");
  const byName = n => events.filter(e => e.name === n);
  const r = byName("Reunião, diretoria")[0];
  assert.deepEqual([r.start, r.startTime, r.endTime, r.location], ["2026-12-15", "10:00", "11:00", "Sala 3"], "13h UTC = 10h em São Paulo");
  assert.equal(r.meetingLink, "https://meet.google.com/abc-defg-hij");
  assert.match(r.notes, /^Pauta\nLink/);
  const f = byName("Feriado")[0];
  assert.deepEqual([f.start, f.end, f.startTime, f.allDay], ["2026-12-25", "2026-12-25", "", true]);
  const daily = events.filter(e => e.name.startsWith("Daily")).map(e => `${e.start} ${e.startTime}`);
  // 6 ocorrências (seg/qua): 14, 16(excluída), 21(alterada p/ 11h), 23, 28, 30
  assert.deepEqual(daily, ["2026-12-14 09:00", "2026-12-21 11:00", "2026-12-23 09:00", "2026-12-28 09:00", "2026-12-30 09:00"]);
  assert.equal(byName("Daily (adiada)").length, 1);
  assert.equal(byName("Cancelada").length, 0);
  assert.equal(byName("Muito antiga").length, 0, "fora da janela");
});

function fakeCtx(trip) {
  const db = { trips: { [trip.id]: trip }, users: { u1: { id: "u1" } }, icsFeeds: {} };
  let n = 0;
  return { db, ctx: { getDb: () => db, saveDb() {}, getTripMode: t => t.mode, getTripAccess: () => "owner", uid: p => `${p}${++n}`, now: () => NOW } };
}

test("ICS: cria cartões no topo, atualiza só o que ninguém editou e remove o que saiu da agenda", () => {
  const trip = { id: "t1", mode: "professional", revision: 1, data: { mode: "professional", columns: [{ id: "c1", title: "A fazer" }, { id: "c2", title: "Concluído" }], params: { doneColumnId: "c2" },
    activities: [{ id: "x", name: "Existente", columnId: "c1", order: 0 }] } };
  const { ctx } = fakeCtx(trip);
  const api = Cal.install(ctx);
  const { events } = Cal.icsToOccurrences(ICS, { now: NOW });
  let s = api.applyToTrip(trip, "feed1", "Trabalho", events, { removeMissing: true });
  assert.equal(s.created, events.length);
  assert.equal(trip.revision, 2);
  const reun = trip.data.activities.find(a => a.name === "Reunião, diretoria");
  assert.equal(reun.columnId, "c1");
  assert.ok(reun.order < 0, "no topo da lista");
  assert.equal(reun.type, "Reunião");
  assert.deepEqual(reun.tags, ["Trabalho"]);
  assert.equal(reun.source, "ics");

  // reimportar igual não muda nada
  s = api.applyToTrip(trip, "feed1", "Trabalho", events, { removeMissing: true });
  assert.deepEqual([s.created, s.updated, s.removed], [0, 0, 0]);

  // usuário editou a reunião no Ziza; na agenda o título mudou e o feriado sumiu
  reun.notes = "Minhas anotações";
  const changed = events.filter(e => e.name !== "Feriado").map(e => (e.name === "Reunião, diretoria" ? { ...e, name: "Reunião nova" } : e.name === "Daily" && e.start === "2026-12-23" ? { ...e, startTime: "09:30" } : e));
  s = api.applyToTrip(trip, "feed1", "Trabalho", changed, { removeMissing: true });
  assert.equal(reun.name, "Reunião, diretoria", "editado no Ziza: preservado");
  assert.equal(reun.notes, "Minhas anotações");
  assert.ok(trip.data.activities.some(a => a.name === "Daily" && a.start === "2026-12-23" && a.startTime === "09:30"), "não editado: atualizado");
  assert.ok(!trip.data.activities.some(a => a.name === "Feriado"), "removido da agenda: removido");
  assert.ok(trip.data.activities.some(a => a.id === "x"), "cartões do usuário intactos");
});

test("ICS: bloqueia endereços da rede interna e exige https/webcal", () => {
  const s = read("server/server.js");
  assert.match(s, /assertSafePublicUrl, checkRateLimit/);
  assert.match(s, /getCalendarImport\(\)\.tick\(\)/);
  const c = read("server/calendar-import.js");
  assert.match(c, /redirect: "manual"/, "cada redirecionamento é conferido de novo");
  assert.match(c, /await ctx\.assertSafePublicUrl\(url\)/);
  assert.match(c, /urlEnc: ctx\.encryptSecret\(rawUrl\)/, "link secreto guardado cifrado");
  assert.match(read("server/gcal-sync.js"), /a\.source !== "ics"/, "importados não voltam ao Google");
});

test("Meet: cria evento com sala pela API do Google Agenda", async () => {
  const calls = [];
  const db = { users: { u1: { id: "u1", email: "u@example.test" } }, trips: { t1: { id: "t1", mode: "professional", data: { activities: [{ id: "c1", name: "Kickoff", start: "2026-12-20", startTime: "14:00" }] } } },
    gcalSync: { users: { u1: { refreshEnc: "enc", tz: "America/Sao_Paulo", projects: {} } } } };
  const fetchImpl = async (url, opts = {}) => {
    calls.push({ url: String(url), method: opts.method || "GET", body: opts.body ? (String(opts.body).startsWith("{") ? JSON.parse(opts.body) : String(opts.body)) : null });
    const json = body => ({ ok: true, status: 200, json: async () => body });
    if (String(url).includes("oauth2.googleapis.com/token")) return json({ access_token: "tok", expires_in: 3600 });
    if (String(url).endsWith("/calendars") && opts.method === "POST") return json({ id: "cal-meet" });
    if (String(url).includes("/events?conferenceDataVersion=1")) return json({ id: "ev1", hangoutLink: "https://meet.google.com/xyz-abcd-efg", htmlLink: "https://calendar.google.com/ev1" });
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const g = Gcal.install({ getDb: () => db, saveDb() {}, decryptSecret: () => "refresh", encryptSecret: x => x, getTripAccess: () => "owner", getTripMode: t => t.mode,
    getGoogleOAuth: () => ({ clientId: "id", clientSecret: "secret" }), fetchImpl, appUrl: () => "https://zizaplan.com", logger: { error() {} } });
  const r = await g.createMeet(db.users.u1, { tripId: "t1", cardId: "c1", title: "Kickoff", date: "2026-12-20", time: "14:00" });
  assert.equal(r.meetUrl, "https://meet.google.com/xyz-abcd-efg");
  const ev = calls.find(c => c.url.includes("/events?conferenceDataVersion=1"));
  assert.equal(ev.body.conferenceData.createRequest.conferenceSolutionKey.type, "hangoutsMeet");
  assert.deepEqual(ev.body.start, { dateTime: "2026-12-20T14:00:00", timeZone: "America/Sao_Paulo" });
  assert.deepEqual(ev.body.end, { dateTime: "2026-12-20T15:00:00", timeZone: "America/Sao_Paulo" });
  assert.match(ev.body.description, /card=c1/);
  assert.equal(db.gcalSync.users.u1.meetCalendarId, "cal-meet", "agenda \"Ziza · Reuniões\" criada uma vez");
  assert.equal(db.gcalSync.users.u1.meetEvents["t1:c1"], "ev1");

  // sem Google conectado: erro claro para o app pedir a autorização
  delete db.gcalSync.users.u1;
  await assert.rejects(() => g.createMeet(db.users.u1, { tripId: "t1" }), err => err.code === "GOOGLE_NOT_CONNECTED");
});

test("app: botão do Meet usa a API, aba Agenda e traduções", () => {
  const pro = read("app/pro.js");
  assert.match(pro, /await G\.createMeet\(\{/);
  assert.match(pro, /window\.open\("https:\/\/meet\.google\.com\/new"/, "continua como alternativa");
  assert.match(read("app/gcal-auto.js"), /root\.MyPlanGcalAuto = \{ render, createMeet, errText \}/);
  const cal = read("app/pm-calendar.js");
  assert.match(cal, /root\.MyPlanCalendarLinks = \{ mountCardButtons, renderHub/);
  assert.match(read("app/shared-utils.js"), /calendarLinks: \["pm-calendar\.js", "MyPlanCalendarLinks"\]/);
  assert.ok(fs.existsSync(path.join(ROOT, "app/pm-calendar.js")));
  const base = JSON.parse(read("app/locales/pt-BR.json"));
  for (const l of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const j = JSON.parse(read(`app/locales/${l}.json`));
    assert.deepEqual(Object.keys(j.calx).sort(), Object.keys(base.calx).sort(), l);
    assert.ok(j.gcal.meet.created && j.gcal.meet.failed, l);
  }
});
