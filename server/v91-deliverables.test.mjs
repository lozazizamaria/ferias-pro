import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-v91-test-"));
const PORT = 3491;
const BASE = `http://127.0.0.1:${PORT}`;
const WEBHOOK_SECRET = "test-v91-inbound-secret-32chars!";
let proc = null;

async function waitForServer(timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) return;
    } catch {}
    await new Promise(r => setTimeout(r, 150));
  }
  throw new Error("Server did not start in time");
}

async function api(pathname, { method = "GET", body, cookie, headers = {} } = {}) {
  const res = await fetch(`${BASE}${pathname}`, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...headers
    },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const setCookie = res.headers.get("set-cookie") || "";
  const data = await res.json().catch(() => null);
  return { status: res.status, ok: res.ok, data, cookie: setCookie.split(";")[0] };
}

test.before(async () => {
  proc = spawn(process.execPath, ["server/server.js"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(PORT),
      HOST: "127.0.0.1",
      DATA_DIR: TMP_DIR,
      INBOUND_EMAIL_DOMAIN: "in.myplan.app",
      INBOUND_EMAIL_WEBHOOK_SECRET: WEBHOOK_SECRET,
      SMTP_HOST: "",
      RESEND_API_KEY: ""
    },
    stdio: ["ignore", "pipe", "pipe"]
  });
  await waitForServer();
});

test.after(() => {
  if (proc) {
    try { proc.kill(); } catch {}
  }
  try { fs.rmSync(TMP_DIR, { recursive: true, force: true }); } catch {}
});

test("v91: Convites com status de e-mail, aceite/saída no sininho, Email-to-Card com colisão + webhook e tipo Tarefa", async () => {
  // 1. Registrar dono e convidado
  const ownerReg = await api("/api/auth/register", {
    method: "POST",
    body: { name: "Dono Teste", email: "dono@v91.test", password: "StrongPassword1!" }
  });
  assert.equal(ownerReg.status, 201);
  const ownerCookie = ownerReg.cookie;

  const guestReg = await api("/api/auth/register", {
    method: "POST",
    body: { name: "Convidado Teste", email: "convidado@v91.test", password: "StrongPassword1!" }
  });
  assert.equal(guestReg.status, 201);
  const guestCookie = guestReg.cookie;

  // 2. Criar 3 projetos com o MESMO nome para testar colisão de Email-to-Card
  const cols = [
    { id: "assuntos", title: "Assuntos", color: "#64748b" },
    { id: "todo", title: "A Fazer", color: "#0284c7" },
    { id: "doing", title: "Em Andamento", color: "#2563eb" }
  ];
  const p1 = await api("/api/trips", {
    method: "POST",
    cookie: ownerCookie,
    body: { name: "Operação Ártemis", mode: "professional", data: { mode: "professional", title: "Operação Ártemis", columns: cols, activities: [] } }
  });
  assert.equal(p1.status, 201);
  assert.equal(p1.data.trip.inboundEmail, "operacaoartemis@in.myplan.app");

  const p2 = await api("/api/trips", {
    method: "POST",
    cookie: ownerCookie,
    body: { name: "Operação Ártemis", mode: "professional", data: { mode: "professional", title: "Operação Ártemis", columns: cols, activities: [] } }
  });
  assert.equal(p2.status, 201);
  assert.match(p2.data.trip.inboundEmail, /^operacaoartemis\d{8}@in\.myplan\.app$/);

  const p3 = await api("/api/trips", {
    method: "POST",
    cookie: ownerCookie,
    body: { name: "Operação Ártemis", mode: "professional", data: { mode: "professional", title: "Operação Ártemis", columns: cols, activities: [] } }
  });
  assert.equal(p3.status, 201);
  assert.match(p3.data.trip.inboundEmail, /^operacaoartemis\d{8}-2@in\.myplan\.app$/);

  const tripId = p1.data.trip.id;

  // 3. Enviar convite -> retorna emailStatus estruturado e inviteUrl
  const shareRes = await api(`/api/trips/${tripId}/share`, {
    method: "POST",
    cookie: ownerCookie,
    body: { email: "convidado@v91.test", role: "editor" }
  });
  assert.equal(shareRes.status, 201);
  assert.ok(shareRes.data.emailStatus);
  assert.ok(shareRes.data.inviteUrl.includes(tripId));
  const shareId = shareRes.data.share.id;

  // 4. Convidado aceita o convite -> dono recebe notificação share_accepted no sininho!
  const accRes = await api(`/api/shares/${shareId}/respond`, {
    method: "POST",
    cookie: guestCookie,
    body: { action: "accept" }
  });
  assert.equal(accRes.status, 200);

  const notifOwner1 = await api("/api/notifications", { cookie: ownerCookie });
  assert.equal(notifOwner1.status, 200);
  const accNotif = notifOwner1.data.notifications.find(n => n.actionKey === "share_accepted" && n.projectId === tripId);
  assert.ok(accNotif, "Dono deve receber notificação share_accepted no sininho");
  assert.ok(notifOwner1.data.unreadCount >= 1, "Bolinha vermelha deve incrementar unreadCount");

  // 5. Configurar lista de destino padrão do Email-to-Card para "doing"
  const cfgRes = await api(`/api/trips/${tripId}/inbound-email`, {
    method: "PUT",
    cookie: ownerCookie,
    body: { listId: "doing", enabled: true }
  });
  assert.equal(cfgRes.status, 200);
  assert.equal(cfgRes.data.inboundListId, "doing");

  // 6. Webhook sem segredo deve retornar 401
  const badWh = await api("/api/webhooks/inbound-email", {
    method: "POST",
    body: { to: "operacaoartemis@in.myplan.app", from: "externo@gmail.com", subject: "Bloqueado" }
  });
  assert.equal(badWh.status, 401);

  // 7. Webhook autenticado com anexo base64 cria cartão na lista "doing", Tipo = "Tarefa", e notifica no sininho!
  const goodWh = await api("/api/webhooks/inbound-email", {
    method: "POST",
    headers: { "X-Webhook-Secret": WEBHOOK_SECRET },
    body: {
      to: "OperacaoArtemis@in.myplan.app",
      from: "Cliente VIP <vip@empresa.com>",
      subject: "Aprovar orçamento Q4",
      text: "Segue o detalhamento do orçamento para aprovação.",
      attachments: [
        {
          filename: "orcamento.txt",
          contentType: "text/plain",
          content: Buffer.from("Conteudo do anexo de teste", "utf8").toString("base64")
        }
      ]
    }
  });
  assert.equal(goodWh.status, 201);
  assert.equal(goodWh.data.card.name, "Aprovar orçamento Q4");
  assert.equal(goodWh.data.card.type, "Tarefa");
  assert.equal(goodWh.data.card.columnId, "doing");
  assert.equal(goodWh.data.attachmentsCount, 1);
  assert.ok(goodWh.data.card.notes.includes("Segue o detalhamento do orçamento"));
  assert.ok(goodWh.data.card.notes.includes("vip@empresa.com"));

  // Verificar notificação email_card_created no sininho do dono e do colaborador
  const notifOwner2 = await api("/api/notifications", { cookie: ownerCookie });
  const emailNotif = notifOwner2.data.notifications.find(n => n.actionKey === "email_card_created" && n.entityId === goodWh.data.card.id);
  assert.ok(emailNotif, "Dono deve receber notificação email_card_created no sininho");

  const notifGuest = await api("/api/notifications", { cookie: guestCookie });
  const emailNotifGuest = notifGuest.data.notifications.find(n => n.actionKey === "email_card_created" && n.entityId === goodWh.data.card.id);
  assert.ok(emailNotifGuest, "Colaborador também deve receber notificação email_card_created no sininho");

  // 8. Marcar todas como lidas zera bolinha vermelha
  const markRes = await api("/api/notifications/mark-read", { method: "POST", cookie: ownerCookie, body: {} });
  assert.equal(markRes.status, 200);
  const notifOwner3 = await api("/api/notifications", { cookie: ownerCookie });
  assert.equal(notifOwner3.data.unreadCount, 0);

  // 9. Colaborador sai do projeto -> dono recebe notificação share_left
  const leaveRes = await api(`/api/user-admin/leave-share/${shareId}`, { method: "POST", cookie: guestCookie, body: {} });
  assert.equal(leaveRes.status, 200);
  const notifOwner4 = await api("/api/notifications", { cookie: ownerCookie });
  const leftNotif = notifOwner4.data.notifications.find(n => n.actionKey === "share_left" && n.projectId === tripId);
  assert.ok(leftNotif, "Dono deve receber notificação share_left quando colaborador sai");
});
