import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const IdentityResolver = require("../app/user-identity-resolver.js");
const TravelEngine = require("../app/travel-engine.js");

const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-v95-identity-"));
const PORT = 3495;
const BASE = `http://127.0.0.1:${PORT}`;
let proc = null;

async function waitForServer(timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${BASE}/api/auth/config`);
      if (r.ok) return;
    } catch {}
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error("Servidor de teste v95 não iniciou a tempo");
}

function cookieFromRes(res) {
  const raw = res.headers.get("set-cookie") || "";
  const m = raw.match(/fp_sid=([^;]+)/);
  return m ? `fp_sid=${m[1]}` : "";
}

async function api(pathname, { method = "GET", cookie = "", body = null } = {}) {
  const headers = { Origin: BASE };
  if (cookie) headers.Cookie = cookie;
  if (body !== null) headers["Content-Type"] = "application/json";
  const res = await fetch(`${BASE}${pathname}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined
  });
  let data = null;
  try { data = await res.json(); } catch {}
  return { status: res.status, ok: res.ok, cookie: cookieFromRes(res) || cookie, data };
}

test.before(async () => {
  proc = spawn(process.execPath, ["server/server.js"], {
    cwd: path.resolve("."),
    env: {
      ...process.env,
      PORT: String(PORT),
      HOST: "127.0.0.1",
      DATA_DIR: TMP_DIR,
      ZIZA_TEST_MODE: "1",
      SKIP_DOTENV: "1",
      TRUST_PROXY: "0",
      DISABLE_INBOUND_SMTP: "1"
    },
    stdio: "ignore"
  });
  await waitForServer();
});

test.after(async () => {
  if (proc) {
    proc.kill("SIGTERM");
    await new Promise(r => setTimeout(r, 250));
  }
  try { fs.rmSync(TMP_DIR, { recursive: true, force: true }); } catch {}
});

test("Unit — Prevenção de auto-associação, loops circulares e resolução transitiva (A -> B -> C => C)", () => {
  const existing = [
    { id: "a1", primaryUserId: "uB", primaryName: "Bruno", primaryEmail: "b@test.com", linkedUserIdOrLocalId: "uA", linkedName: "Ana", linkedEmail: "a@test.com", linkedType: "account" },
    { id: "a2", primaryUserId: "uC", primaryName: "Carla", primaryEmail: "c@test.com", linkedUserIdOrLocalId: "uB", linkedName: "Bruno", linkedEmail: "b@test.com", linkedType: "account" }
  ];

  // Auto-associação bloqueada
  const selfChk = IdentityResolver.validateAssociation({ userId: "uA", name: "Ana" }, { userId: "uA", name: "Ana" }, existing);
  assert.equal(selfChk.ok, false);
  assert.equal(selfChk.errorCode, "self");

  // Circular bloqueada (C -> A quando A -> B -> C)
  const cycleChk = IdentityResolver.validateAssociation({ userId: "uC", name: "Carla" }, { userId: "uA", name: "Ana" }, existing);
  assert.equal(cycleChk.ok, false);
  assert.equal(cycleChk.errorCode, "cycle");

  // Resolução transitiva A -> B -> C => Carla
  const ctx = IdentityResolver.createContext({ associations: existing });
  const resolvedA = IdentityResolver.resolveCanonicalUser("a@test.com", ctx);
  assert.equal(resolvedA.canonicalName, "Carla");
  assert.equal(resolvedA.canonicalEmail, "c@test.com");
});

test("Teste 1 — Manual → Convidado (Pós-Aceite em Configurações + Sugestão Proativa + Sininho)", async () => {
  const ownerReg = await api("/api/auth/register", {
    method: "POST",
    body: { name: "Gestor Projeto", email: "gestor1@test.com", password: "StrongPassword!123" }
  });
  assert.equal(ownerReg.status, 201);

  const carlosReg = await api("/api/auth/register", {
    method: "POST",
    body: { name: "Carlos Eduardo", email: "carlos.eduardo@email.com", password: "StrongPassword!123" }
  });
  assert.equal(carlosReg.status, 201);

  // Criar projeto profissional com responsável manual "Carlos" (3 cartões, 1 viagem, 2 checklists, 1 ação)
  const tripCreate = await api("/api/trips", {
    method: "POST",
    cookie: ownerReg.cookie,
    body: {
      name: "Projeto Operacional Teste 1",
      mode: "professional",
      data: {
        mode: "professional",
        title: "Projeto Operacional Teste 1",
        assignees: ["Carlos"],
        activities: [
          {
            id: "c1",
            name: "Reunião Kickoff",
            start: "2026-06-01",
            end: "2026-06-02",
            assignee: "Carlos",
            assigneesList: [{ name: "Carlos", travels: false }],
            checklist: [
              { id: "k1", text: "Preparar pauta", done: false, assignee: "Carlos" },
              { id: "k2", text: "Enviar ata", done: false, assignee: "Carlos" }
            ],
            actionsLog: [{ id: "al1", text: "Iniciou planejamento", authorName: "Carlos" }]
          },
          {
            id: "c2",
            name: "Missão Técnica Brasília",
            start: "2026-06-10",
            end: "2026-06-15",
            location: "Brasília - DF",
            assignee: "Carlos",
            assigneesList: [{ name: "Carlos", travels: true, travelMode: "diaria", travelStart: "2026-06-10T08:00", travelEnd: "2026-06-15T18:00" }]
          },
          {
            id: "c3",
            name: "Relatório Final",
            start: "2026-06-20",
            end: "2026-06-21",
            assignee: "Carlos",
            assigneesList: [{ name: "Carlos", travels: false }]
          }
        ]
      }
    }
  });
  assert.equal(tripCreate.status, 201);
  const tripId = tripCreate.data.trip.id;

  // Convidar carlos.eduardo@email.com SEM associação preventiva (para gerar 2 entradas + sugestão proativa)
  const shareRes = await api(`/api/trips/${tripId}/share`, {
    method: "POST",
    cookie: ownerReg.cookie,
    body: { email: "carlos.eduardo@email.com", role: "editor" }
  });
  assert.equal(shareRes.status, 201);
  const shareId = shareRes.data.share.id;

  // Carlos aceita o convite
  const accRes = await api(`/api/shares/${shareId}/respond`, {
    method: "POST",
    cookie: carlosReg.cookie,
    body: { action: "accept" }
  });
  assert.equal(accRes.status, 200);
  assert.ok(accRes.data.mergeSuggestion, "Deve gerar sugestão proativa ao detectar responsável manual 'Carlos'");
  assert.equal(accRes.data.mergeSuggestion.manualName, "Carlos");
  assert.equal(accRes.data.mergeSuggestion.cardsCount, 3);

  // Verificar prévia de impacto em Configurações
  const prevRes = await api(`/api/trips/${tripId}/associations/preview`, {
    method: "POST",
    cookie: ownerReg.cookie,
    body: {
      sourceKey: "Carlos",
      sourceType: "local_responsible",
      targetKey: carlosReg.data.user.id,
      targetType: "account"
    }
  });
  assert.equal(prevRes.status, 200);
  assert.equal(prevRes.data.impact.cards, 3);
  assert.equal(prevRes.data.impact.travels, 1);
  assert.equal(prevRes.data.impact.checklists, 2);
  assert.equal(prevRes.data.impact.actionsLog, 1);

  // Associar em Configurações
  const assocRes = await api(`/api/trips/${tripId}/associations`, {
    method: "POST",
    cookie: ownerReg.cookie,
    body: {
      sourceKey: "Carlos",
      sourceType: "local_responsible",
      targetKey: carlosReg.data.user.id,
      targetType: "account",
      transferExisting: true
    }
  });
  assert.equal(assocRes.status, 200);
  assert.equal(assocRes.data.manualResponsibles.includes("Carlos"), false, "Entrada manual duplicada deve desaparecer");

  // Confirmar 100% dos registros transferidos para carlos.eduardo (v140: sem apelido, a parte antes do @)
  const getTrip = await api(`/api/trips/${tripId}`, { cookie: ownerReg.cookie });
  const acts = getTrip.data.trip.data.activities;
  assert.equal(acts.every(a => a.assignee === "carlos.eduardo"), true);
  assert.equal(acts[0].checklist.every(k => k.assignee === "carlos.eduardo"), true);
  assert.equal(acts[0].actionsLog[0].authorName, "carlos.eduardo");

  // Confirmar notificação no sininho para Carlos
  const carlosNotifs = await api("/api/notifications", { cookie: carlosReg.cookie });
  assert.ok(
    carlosNotifs.data.notifications.some(n => n.actionKey === "user_associated" && n.projectId === tripId),
    "Carlos deve receber notificação no sininho informando a associação dos cartões"
  );
});

test("Teste 2 — Associação Preventiva no Modal de Convite (Migração Automática no Aceite)", async () => {
  const ownerReg = await api("/api/auth/register", {
    method: "POST",
    body: { name: "Gestor Dois", email: "gestor2@test.com", password: "StrongPassword!123" }
  });
  const anaReg = await api("/api/auth/register", {
    method: "POST",
    body: { name: "Ana Beatriz", email: "ana.beatriz@email.com", password: "StrongPassword!123" }
  });

  const tripCreate = await api("/api/trips", {
    method: "POST",
    cookie: ownerReg.cookie,
    body: {
      name: "Viagem Pessoal Teste 2",
      mode: "personal",
      data: {
        mode: "personal",
        title: "Viagem Pessoal Teste 2",
        assignees: ["Ana"],
        activities: [
          { id: "p1", name: "Reservar Hotel", start: "2026-07-01", end: "2026-07-05", assignee: "Ana", assignees: ["Ana"] },
          { id: "p2", name: "Alugar Carro", start: "2026-07-01", end: "2026-07-05", assignee: "Ana", assignees: ["Ana"] }
        ],
        splitwise: {
          participants: [{ id: "sp_ana", name: "Ana" }],
          expenses: [{ id: "ex1", description: "Hotel", amountCents: 100000, paidBy: "sp_ana", participants: ["sp_ana"] }],
          settlements: []
        }
      }
    }
  });
  const tripId = tripCreate.data.trip.id;

  // Convidar já marcando pendingMergeResponsible: "Ana"
  const shareRes = await api(`/api/trips/${tripId}/share`, {
    method: "POST",
    cookie: ownerReg.cookie,
    body: { email: "ana.beatriz@email.com", role: "editor", pendingMergeResponsible: "Ana" }
  });
  assert.equal(shareRes.status, 201);
  assert.equal(shareRes.data.share.pendingMergeResponsible, "Ana");

  // Ana aceita -> migração automática sem duplicidade!
  const accRes = await api(`/api/shares/${shareRes.data.share.id}/respond`, {
    method: "POST",
    cookie: anaReg.cookie,
    body: { action: "accept" }
  });
  assert.equal(accRes.status, 200);
  assert.ok(accRes.data.autoMergedAssociation, "Associação preventiva deve rodar automaticamente no aceite");

  const getTrip = await api(`/api/trips/${tripId}`, { cookie: ownerReg.cookie });
  const d = getTrip.data.trip.data;
  assert.equal(d.activities.every(a => a.assignee === "ana.beatriz"), true);
  assert.equal(d.splitwise.participants[0].name, "ana.beatriz");

  const assocState = await api(`/api/trips/${tripId}/associations`, { cookie: ownerReg.cookie });
  assert.equal(assocState.data.manualResponsibles.length, 0, "Zero duplicidade manual restante");
});

test("Teste 3 — Dois E-mails do Mesmo Usuário + Deduplicação de Viagens (16 dias reais) + Dual Login + Desvincular", async () => {
  const ownerReg = await api("/api/auth/register", {
    method: "POST",
    body: { name: "Diretor Operações", email: "diretor@test.com", password: "StrongPassword!123" }
  });
  const conta1 = await api("/api/auth/register", {
    method: "POST",
    body: { name: "João Pessoal", email: "conta1@gmail.com", password: "StrongPassword!123" }
  });
  const conta2 = await api("/api/auth/register", {
    method: "POST",
    body: { name: "João Corporativo", email: "conta2@empresa.com", password: "StrongPassword!123" }
  });

  // Criar projeto com viagens sobrepostas na MESMA cidade (10–20/mai + 15–25/mai => 16 dias reais!)
  const tripCreate = await api("/api/trips", {
    method: "POST",
    cookie: ownerReg.cookie,
    body: {
      name: "Plano Viagens Dual Account",
      mode: "professional",
      data: {
        mode: "professional",
        title: "Plano Viagens Dual Account",
        assignees: ["João Pessoal", "João Corporativo"],
        activities: [
          {
            id: "v1",
            name: "Treinamento Fase 1",
            start: "2026-05-10",
            end: "2026-05-20",
            location: "São Paulo - SP",
            assignee: "João Pessoal",
            assigneesList: [{ name: "João Pessoal", travels: true, travelMode: "diaria", travelStart: "2026-05-10T08:00", travelEnd: "2026-05-20T18:00" }]
          },
          {
            id: "v2",
            name: "Treinamento Fase 2",
            start: "2026-05-15",
            end: "2026-05-25",
            location: "São Paulo - SP",
            assignee: "João Corporativo",
            assigneesList: [{ name: "João Corporativo", travels: true, travelMode: "diaria", travelStart: "2026-05-15T08:00", travelEnd: "2026-05-25T18:00" }]
          }
        ]
      }
    }
  });
  const tripId = tripCreate.data.trip.id;

  // Compartilhar com conta1 e conta2 e ambos aceitam
  const sh1 = await api(`/api/trips/${tripId}/share`, { method: "POST", cookie: ownerReg.cookie, body: { email: "conta1@gmail.com", role: "editor" } });
  const sh2 = await api(`/api/trips/${tripId}/share`, { method: "POST", cookie: ownerReg.cookie, body: { email: "conta2@empresa.com", role: "editor" } });
  await api(`/api/shares/${sh1.data.share.id}/respond`, { method: "POST", cookie: conta1.cookie, body: { action: "accept" } });
  await api(`/api/shares/${sh2.data.share.id}/respond`, { method: "POST", cookie: conta2.cookie, body: { action: "accept" } });

  // Associar conta2 -> conta1 SEM sobrescrever texto dos cartões (testando resolução canônica pura no TravelEngine!)
  const assocRes = await api(`/api/trips/${tripId}/associations`, {
    method: "POST",
    cookie: ownerReg.cookie,
    body: {
      sourceKey: conta2.data.user.id,
      sourceType: "account",
      targetKey: conta1.data.user.id,
      targetType: "account",
      transferExisting: false
    }
  });
  assert.equal(assocRes.status, 200);
  const assocId = assocRes.data.association.id;

  // Rodar TravelEngine com identityContext canônico (usado em Viagens, Controle e Dashboard)
  const tripResp = await api(`/api/trips/${tripId}`, { cookie: ownerReg.cookie });
  const tr = tripResp.data.trip;
  const idCtx = IdentityResolver.createContext({
    associations: tr.data.userAssociations,
    globalAssociations: tr.globalAssociations,
    participants: tr.participants
  });
  globalThis.MyPlanIdentityResolver = IdentityResolver;
  const consolidated = TravelEngine.consolidate(tr.data.activities, {
    team: ["João Pessoal", "João Corporativo"],
    identityContext: idCtx,
    financeResolver: () => ({ diariaDaily: 400, gratDailyBruta: 0, irPct: 0 })
  });

  // 1 única pessoa, 16 dias reais (10 a 25 de maio inclusive), zero contagem dupla!
  assert.equal(consolidated.people.length, 1, "Deve consolidar conta1 e conta2 em 1 única pessoa");
  assert.equal(consolidated.people[0].name, "conta1");
  assert.equal(consolidated.people[0].uniqueDays, 16, "10-20/mai + 15-25/mai na mesma cidade = 16 dias reais");
  assert.equal(consolidated.totals.totalDays, 16);
  assert.equal(consolidated.people[0].finance.paidDays, 16);
  assert.equal(consolidated.people[0].finance.diariasQty, 15.5, "15 diárias inteiras + 0.5 no último dia do bloco contínuo");

  // Segurança: ambos os e-mails continuam podendo fazer login normalmente!
  const login1 = await api("/api/auth/login", { method: "POST", body: { email: "conta1@gmail.com", password: "StrongPassword!123" } });
  const login2 = await api("/api/auth/login", { method: "POST", body: { email: "conta2@empresa.com", password: "StrongPassword!123" } });
  assert.equal(login1.status, 200);
  assert.equal(login2.status, 200);

  // Desvincular reverte o vínculo de alias com segurança sem apagar dados
  const unlinkRes = await api(`/api/trips/${tripId}/associations/${assocId}`, {
    method: "DELETE",
    cookie: ownerReg.cookie
  });
  assert.equal(unlinkRes.status, 200);
  assert.equal(unlinkRes.data.associations.length, 0);

  const afterTrip = await api(`/api/trips/${tripId}`, { cookie: ownerReg.cookie });
  assert.equal(afterTrip.data.trip.data.activities.length, 2, "Nenhum dado apagado ao desvincular");
});

test("Teste 4 — E-mails Secundários no Perfil & Integridade i18n nos 7 Idiomas", async () => {
  const userReg = await api("/api/auth/register", {
    method: "POST",
    body: { name: "Marina Silva", email: "marina.pessoal@gmail.com", password: "StrongPassword!123" }
  });
  assert.equal(userReg.status, 201);

  // Adicionar e-mail secundário corporativo
  const addSec = await api("/api/profile/secondary-emails", {
    method: "POST",
    cookie: userReg.cookie,
    body: { email: "marina@empresa.com.br" }
  });
  assert.equal(addSec.status, 201);
  assert.ok(addSec.data.verificationToken, "Deve retornar token de verificação quando SMTP não está configurado em teste");

  // Confirmar e-mail secundário
  const confSec = await api("/api/profile/secondary-emails/confirm", {
    method: "POST",
    cookie: userReg.cookie,
    body: { token: addSec.data.verificationToken }
  });
  assert.equal(confSec.status, 200);
  assert.equal(confSec.data.verified, true);
  assert.equal(confSec.data.user.secondaryEmails[0].verified, true);

  // Validar todas as chaves i18n nos 7 idiomas
  const langs = ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"];
  const requiredKeys = [
    "assoc.cardTitle",
    "assoc.sourceLabel",
    "assoc.targetLabel",
    "assoc.impactSummary",
    "assoc.submitBtn",
    "assoc.unlink",
    "assoc.inviteMergeLabel",
    "assoc.proactiveBannerText",
    "assoc.secEmailsTitle",
    "notif.act_user_associated",
    "notif.act_merge_suggestion"
  ];
  for (const lang of langs) {
    const file = path.resolve("app", "locales", `${lang}.json`);
    const dict = JSON.parse(fs.readFileSync(file, "utf8"));
    for (const k of requiredKeys) {
      assert.ok(typeof dict[k] === "string" && dict[k].trim().length > 0, `Chave ${k} ausente em ${lang}.json`);
    }
  }
});
