import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-v92-test-"));
const PORT = 3492;
const BASE = `http://127.0.0.1:${PORT}`;
const WEBHOOK_SECRET = "test-v92-inbound-secret-32chars!";
let proc = null;
let smtpPort = 0;
let mockMxServer = null;
let mockMxPort = 0;
const capturedOutboundEmails = [];

function startMockRecipientMxServer() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer(sock => {
      let inData = false;
      let buf = "";
      let dataBuf = "";
      let mailFrom = "";
      let rcptTo = [];
      sock.write("220 mx.recipient.test ESMTP MockMX\r\n");
      sock.on("data", chunk => {
        const str = chunk.toString("utf8");
        if (inData) {
          dataBuf += str;
          const endIdx = dataBuf.indexOf("\r\n.\r\n");
          if (endIdx !== -1) {
            capturedOutboundEmails.push({
              mailFrom,
              rcptTo: [...rcptTo],
              rawMime: dataBuf.slice(0, endIdx)
            });
            inData = false;
            dataBuf = "";
            sock.write("250 2.0.0 OK accepted\r\n");
          }
          return;
        }
        buf += str;
        const lines = buf.split("\r\n");
        buf = lines.pop() || "";
        for (const line of lines) {
          const up = line.toUpperCase();
          if (up.startsWith("EHLO") || up.startsWith("HELO")) {
            sock.write("250-mx.recipient.test\r\n250 8BITMIME\r\n");
          } else if (up.startsWith("MAIL FROM:")) {
            mailFrom = line.slice(10).trim();
            sock.write("250 OK\r\n");
          } else if (up.startsWith("RCPT TO:")) {
            rcptTo.push(line.slice(8).trim());
            sock.write("250 OK\r\n");
          } else if (up === "DATA") {
            inData = true;
            dataBuf = "";
            sock.write("354 Start mail input\r\n");
          } else if (up === "QUIT") {
            sock.write("221 Bye\r\n");
            sock.end();
          } else {
            sock.write("250 OK\r\n");
          }
        }
      });
    });
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      mockMxPort = srv.address().port;
      resolve(srv);
    });
  });
}

async function waitForServer(timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) {
        const d = await r.json();
        if (d.inboundSmtpPort > 0) {
          smtpPort = d.inboundSmtpPort;
          return;
        }
      }
    } catch {}
    await new Promise(r => setTimeout(r, 150));
  }
  throw new Error("Server or Inbound SMTP did not start in time");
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

function sendRawSmtpSession(port, steps) {
  return new Promise((resolve, reject) => {
    const transcript = [];
    let stepIdx = -1; // -1 = waiting for 220 banner
    let buf = "";
    const sock = net.createConnection({ host: "127.0.0.1", port });
    sock.setTimeout(8000, () => {
      sock.destroy();
      reject(new Error("SMTP test socket timeout"));
    });
    sock.on("error", reject);
    sock.on("data", chunk => {
      buf += chunk.toString("utf8");
      const lines = buf.split("\r\n");
      buf = lines.pop() || "";
      for (const line of lines) {
        if (!line) continue;
        transcript.push(line);
        // Multi-line SMTP reply (e.g. 250-...) continues until space after 3-digit code
        if (/^\d{3}-/.test(line)) continue;
        stepIdx++;
        if (stepIdx < steps.length) {
          sock.write(steps[stepIdx] + "\r\n");
        } else {
          sock.end();
        }
      }
    });
    sock.on("close", () => resolve(transcript));
  });
}

test.before(async () => {
  mockMxServer = await startMockRecipientMxServer();
  proc = spawn(process.execPath, ["server/server.js"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      WELCOME_REQUIRES_EMAIL_VERIFICATION: "0",
      PORT: String(PORT),
      HOST: "127.0.0.1",
      DATA_DIR: TMP_DIR,
      APP_BASE_URL: "https://myplan.digitalinpulse.com.br",
      INBOUND_EMAIL_DOMAIN: "",
      INBOUND_SMTP_PORT: "0",
      INBOUND_EMAIL_WEBHOOK_SECRET: WEBHOOK_SECRET,
      DIRECT_MX_OVERRIDE_HOST: "127.0.0.1",
      DIRECT_MX_OVERRIDE_PORT: String(mockMxPort),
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
  if (mockMxServer) {
    try { mockMxServer.close(); } catch {}
  }
  try { fs.rmSync(TMP_DIR, { recursive: true, force: true }); } catch {}
});

test("v92: GET /api/trips/:id retorna inboundEmail automático (@myplan.digitalinpulse.com.br), RichDocs persistem, e SMTP nativo cria cartão real por e-mail", async () => {
  // 1. Registrar dono e convidado
  const ownerReg = await api("/api/auth/register", {
    method: "POST",
    body: { name: "Dono Teste", email: "dono@v92.test", password: "StrongPassword1!" }
  });
  assert.equal(ownerReg.status, 201);
  const ownerCookie = ownerReg.cookie;

  const guestReg = await api("/api/auth/register", {
    method: "POST",
    body: { name: "Convidado Teste", email: "convidado@v92.test", password: "StrongPassword1!" }
  });
  assert.equal(guestReg.status, 201);
  const guestCookie = guestReg.cookie;

  // 2. Criar 3 projetos com o MESMO nome -> domínio automático derivado de APP_BASE_URL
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
  assert.equal(p1.data.trip.inboundEmail, "operacao_artemis@myplan.digitalinpulse.com.br");

  // Validar que GET /api/trips/:id retorna inboundEmail, inboundEmailEnabled e inboundListId!
  const getP1 = await api(`/api/trips/${p1.data.trip.id}`, { cookie: ownerCookie });
  assert.equal(getP1.status, 200);
  assert.equal(getP1.data.trip.inboundEmail, "operacao_artemis@myplan.digitalinpulse.com.br");
  assert.equal(getP1.data.trip.inboundEmailEnabled, true);

  const p2 = await api("/api/trips", {
    method: "POST",
    cookie: ownerCookie,
    body: { name: "Operação Ártemis", mode: "professional", data: { mode: "professional", title: "Operação Ártemis", columns: cols, activities: [] } }
  });
  assert.match(p2.data.trip.inboundEmail, /^operacao_artemis_\d{8}@myplan\.digitalinpulse\.com\.br$/);

  const p3 = await api("/api/trips", {
    method: "POST",
    cookie: ownerCookie,
    body: { name: "Operação Ártemis", mode: "professional", data: { mode: "professional", title: "Operação Ártemis", columns: cols, activities: [] } }
  });
  assert.match(p3.data.trip.inboundEmail, /^operacao_artemis_\d{8}-2@myplan\.digitalinpulse\.com\.br$/);

  const tripId = p1.data.trip.id;

  // 3. Salvar Documento Rico (richDocs) e validar envio AUTOMÁTICO de e-mail via Direct-MX (sem SMTP_HOST nem RESEND_API_KEY!)
  const shareRes = await api(`/api/trips/${tripId}/share`, {
    method: "POST",
    cookie: ownerCookie,
    body: { email: "convidado@v92.test", role: "editor" }
  });
  assert.equal(shareRes.status, 201);
  assert.equal(shareRes.data.emailStatus.status, "sent", "Convite deve disparar e-mail automaticamente via Direct-MX mesmo sem SMTP_HOST/Resend");
  assert.equal(shareRes.data.emailStatus.transport, "direct-mx");
  assert.equal(capturedOutboundEmails.length, 1);
  assert.ok(capturedOutboundEmails[0].rawMime.includes("DKIM-Signature:"), "E-mail enviado via Direct-MX deve conter assinatura DKIM-Signature RSA-2048");
  assert.ok(capturedOutboundEmails[0].rawMime.includes("Reply-To: dono@v92.test"), "E-mail deve incluir Reply-To do criador");
  const shareId = shareRes.data.share.id;
  await api(`/api/shares/${shareId}/respond`, { method: "POST", cookie: guestCookie, body: { action: "accept" } });

  const putDoc = await api(`/api/trips/${tripId}`, {
    method: "PUT",
    cookie: ownerCookie,
    body: {
      name: "Operação Ártemis",
      mode: "professional",
      data: {
        mode: "professional",
        title: "Operação Ártemis",
        columns: cols,
        activities: [],
        richDocs: [
          {
            id: "doc_test_1",
            title: "Plano Operacional 2026",
            html: "<h1>Escopo</h1><p>Documento rico criado no Ziza.</p>",
            cardId: "",
            createdAt: Date.now(),
            updatedAt: Date.now(),
            authorName: "Dono Teste"
          }
        ]
      }
    }
  });
  assert.equal(putDoc.status, 200);
  const reloadDoc = await api(`/api/trips/${tripId}`, { cookie: ownerCookie });
  assert.equal(reloadDoc.data.trip.data.richDocs.length, 1);
  assert.equal(reloadDoc.data.trip.data.richDocs[0].title, "Plano Operacional 2026");

  const guestNotifs1 = await api("/api/notifications", { cookie: guestCookie });
  assert.ok(guestNotifs1.data.notifications.some(n => n.actionKey === "doc_created" && n.entityId === "doc_test_1"));

  // 4. Configurar lista padrão do Email-to-Card para "doing"
  await api(`/api/trips/${tripId}/inbound-email`, {
    method: "PUT",
    cookie: ownerCookie,
    body: { listId: "doing", enabled: true }
  });

  // 4.1 C2: remetente externo NÃO autorizado é rejeitado (política padrão "members")
  const spoofMime = [
    `From: "Externo" <intruso@spam.test>`,
    `To: <operacao_artemis@myplan.digitalinpulse.com.br>`,
    `Subject: Tentativa externa`,
    `Content-Type: text/plain; charset="UTF-8"`,
    ``,
    `Mensagem de remetente desconhecido.`,
    `.`
  ].join("\r\n");
  const rejectTranscript = await sendRawSmtpSession(smtpPort, [
    "EHLO spam.test",
    "MAIL FROM:<intruso@spam.test>",
    "RCPT TO:<operacao_artemis@myplan.digitalinpulse.com.br>",
    "DATA",
    spoofMime,
    "QUIT"
  ]);
  assert.ok(rejectTranscript.some(l => l.startsWith("554")), "Remetente fora da lista deve ser rejeitado com 554");
  const afterReject = await api(`/api/trips/${tripId}`, { cookie: ownerCookie });
  assert.equal((afterReject.data.trip.data.activities || []).length, 0, "Nenhum cartão deve ser criado para remetente não autorizado");

  // 4.2 C2: autorizar o domínio externo da diretoria
  const sendersRes = await api(`/api/trips/${tripId}/inbound-email`, {
    method: "PUT",
    cookie: ownerCookie,
    body: { senderPolicy: "members", allowedSenders: ["@empresa.com.br"] }
  });
  assert.equal(sendersRes.status, 200);
  assert.deepEqual(sendersRes.data.inboundAllowedSenders, ["@empresa.com.br"]);

  // 5. ENVIO REAL DE E-MAIL DIRETO VIA PROTOCOLO SMTP NATIVO (RFC 5321 + MIME Multipart + UTF-8 RFC 2047 + Anexo)
  const utf8SubjB64 = Buffer.from("Relatório Urgente: Revisão Final", "utf8").toString("base64");
  const pdfAttachmentB64 = Buffer.from("%PDF-1.4 Conteudo de teste PDF", "utf8").toString("base64");
  const rawMime = [
    `From: "Diretoria Executiva" <diretoria@empresa.com.br>`,
    `To: <operacao_artemis@myplan.digitalinpulse.com.br>`,
    `Subject: =?UTF-8?B?${utf8SubjB64}?=`,
    `MIME-Version: 1.0`,
    `Content-Type: multipart/mixed; boundary="BOUND_MYPLAN_92"`,
    ``,
    `--BOUND_MYPLAN_92`,
    `Content-Type: text/plain; charset="UTF-8"`,
    `Content-Transfer-Encoding: quoted-printable`,
    ``,
    `Ol=C3=A1 equipe, segue em anexo o relat=C3=B3rio para aprova=C3=A7=C3=A3o imediata.`,
    `--BOUND_MYPLAN_92`,
    `Content-Type: application/pdf; name="relatorio_final.pdf"`,
    `Content-Disposition: attachment; filename="relatorio_final.pdf"`,
    `Content-Transfer-Encoding: base64`,
    ``,
    pdfAttachmentB64,
    `--BOUND_MYPLAN_92--`,
    `.`
  ].join("\r\n");

  const smtpTranscript = await sendRawSmtpSession(smtpPort, [
    "EHLO mail.google.com",
    "MAIL FROM:<diretoria@empresa.com.br>",
    "RCPT TO:<inexistente@myplan.digitalinpulse.com.br>",
    "RCPT TO:<operacao_artemis@myplan.digitalinpulse.com.br>",
    "DATA",
    rawMime,
    "QUIT"
  ]);

  assert.ok(smtpTranscript.some(l => l.startsWith("550")), "Endereço inexistente deve ser rejeitado com 550");
  assert.ok(smtpTranscript.some(l => l.startsWith("250 2.0.0 OK queued as card")), "E-mail válido deve ser aceito e convertido em cartão");

  // 6. Confirmar que o cartão foi criado automaticamente no projeto com Título UTF-8, Corpo QP decodificado, Anexo salvo e Tipo = Tarefa!
  const afterSmtp = await api(`/api/trips/${tripId}`, { cookie: ownerCookie });
  const createdCard = afterSmtp.data.trip.data.activities[0];
  assert.ok(createdCard, "Cartão deve existir no projeto após envio do e-mail SMTP");
  assert.equal(createdCard.name, "Relatório Urgente: Revisão Final");
  assert.equal(createdCard.type, "Tarefa");
  assert.equal(createdCard.columnId, "doing");
  assert.ok(createdCard.notes.includes("Olá equipe, segue em anexo o relatório para aprovação imediata."));
  assert.ok(createdCard.notes.includes("diretoria@empresa.com.br"));
  assert.equal(createdCard.attachments.length, 1);
  assert.equal(createdCard.attachments[0].fileName, "relatorio_final.pdf");

  // Confirmar aviso no sininho!
  const ownerNotifs = await api("/api/notifications", { cookie: ownerCookie });
  assert.ok(ownerNotifs.data.notifications.some(n => n.actionKey === "email_card_created" && n.entityId === createdCard.id));
});
