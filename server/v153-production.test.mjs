/* v153 — pronto para produção: créditos de boas-vindas só após confirmar o e-mail, bloqueio de
   e-mails descartáveis, e-mail para cartões com prefixo "nome_do_projeto", domínio novo mantendo o
   antigo, respostas automáticas ignoradas e uma geração de IA por vez. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-v153-"));
const PORT = 3553;
const BASE = `http://127.0.0.1:${PORT}`;
const NEW_DOMAIN = "in.zizaplan.com";
const OLD_DOMAIN = "myplan.digitalinpulse.com.br";
let proc = null;
let smtpPort = 0;
let mockMx = null;
let mockMxPort = 0;
const delivered = [];

function startMockMx() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer(sock => {
      let inData = false;
      let buf = "";
      let dataBuf = "";
      sock.write("220 mx.test ESMTP\r\n");
      sock.on("data", chunk => {
        const str = chunk.toString("utf8");
        if (inData) {
          dataBuf += str;
          if (dataBuf.includes("\r\n.\r\n")) { inData = false; delivered.push(dataBuf); dataBuf = ""; sock.write("250 OK\r\n"); }
          return;
        }
        buf += str;
        const lines = buf.split("\r\n");
        buf = lines.pop() || "";
        for (const line of lines) {
          const up = line.toUpperCase();
          if (up.startsWith("EHLO") || up.startsWith("HELO")) sock.write("250-mx.test\r\n250 8BITMIME\r\n");
          else if (up === "DATA") { inData = true; sock.write("354 go\r\n"); }
          else if (up === "QUIT") { sock.write("221 Bye\r\n"); sock.end(); }
          else sock.write("250 OK\r\n");
        }
      });
    });
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => { mockMxPort = srv.address().port; resolve(srv); });
  });
}

async function waitForServer(timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) {
        const d = await r.json();
        if (d.inboundSmtpPort > 0) { smtpPort = d.inboundSmtpPort; return d; }
      }
    } catch {}
    await new Promise(r => setTimeout(r, 150));
  }
  throw new Error("Servidor/SMTP não subiu a tempo");
}

async function api(pathname, { method = "GET", body, cookie, redirect = "follow" } = {}) {
  const res = await fetch(`${BASE}${pathname}`, {
    method,
    redirect,
    headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const setCookie = res.headers.get("set-cookie") || "";
  const data = await res.json().catch(() => null);
  return { status: res.status, data, cookie: setCookie.split(";")[0], location: res.headers.get("location") || "" };
}

function smtp(steps) {
  return new Promise((resolve, reject) => {
    const transcript = [];
    let idx = -1;
    let buf = "";
    const sock = net.createConnection({ host: "127.0.0.1", port: smtpPort });
    sock.setTimeout(8000, () => { sock.destroy(); reject(new Error("timeout SMTP")); });
    sock.on("error", reject);
    sock.on("data", chunk => {
      buf += chunk.toString("utf8");
      const lines = buf.split("\r\n");
      buf = lines.pop() || "";
      for (const line of lines) {
        if (!line) continue;
        transcript.push(line);
        if (/^\d{3}-/.test(line)) continue;
        idx++;
        if (idx < steps.length) sock.write(steps[idx] + "\r\n");
        else sock.end();
      }
    });
    sock.on("close", () => resolve(transcript));
  });
}
const mail = (from, to, subject, extraHeaders = []) => smtp([
  "EHLO mail.test",
  `MAIL FROM:<${from}>`,
  `RCPT TO:<${to}>`,
  "DATA",
  [`From: <${from}>`, `To: <${to}>`, `Subject: ${subject}`, ...extraHeaders, `Content-Type: text/plain; charset="UTF-8"`, "", "Corpo do teste.", "."].join("\r\n"),
  "QUIT"
]);
const accepted = t => t.some(l => l.startsWith("250 2.0.0 OK"));

test.before(async () => {
  mockMx = await startMockMx();
  proc = spawn(process.execPath, ["server/server.js"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      SKIP_DOTENV: "1",
      PORT: String(PORT), HOST: "127.0.0.1", DATA_DIR: TMP_DIR,
      APP_BASE_URL: `https://${OLD_DOMAIN}`,
      INBOUND_EMAIL_DOMAIN: "", INBOUND_CARD_DOMAIN: NEW_DOMAIN, INBOUND_SMTP_PORT: "0",
      DIRECT_MX_OVERRIDE_HOST: "127.0.0.1", DIRECT_MX_OVERRIDE_PORT: String(mockMxPort),
      SMTP_HOST: "", RESEND_API_KEY: "", GEMINI_API_KEY: "",
      WELCOME_REQUIRES_EMAIL_VERIFICATION: "1", DISABLE_BACKGROUND_JOBS: "1"
    },
    stdio: ["ignore", "pipe", "pipe"]
  });
  const health = await waitForServer();
  assert.equal(health.inboundEmailDomain, NEW_DOMAIN);
});

test.after(() => {
  try { proc && proc.kill(); } catch {}
  try { mockMx && mockMx.close(); } catch {}
  try { fs.rmSync(TMP_DIR, { recursive: true, force: true }); } catch {}
});

test("v153: cadastro retém os 100 créditos até confirmar o e-mail; link confirma e libera", async () => {
  const blocked = await api("/api/auth/register", { method: "POST", body: { name: "Bot", email: "bot@mailinator.com", password: "StrongPassword1!" } });
  assert.equal(blocked.status, 400);
  assert.equal(blocked.data.code, "DISPOSABLE_EMAIL");
  const sub = await api("/api/auth/register", { method: "POST", body: { name: "Sub", email: "x@abc.yopmail.com", password: "StrongPassword1!" } });
  assert.equal(sub.status, 400, "subdomínio de descartável também é bloqueado");

  const reg = await api("/api/auth/register", { method: "POST", body: { name: "Nova Pessoa", email: "nova@empresa.test", password: "StrongPassword1!" } });
  assert.equal(reg.status, 201);
  let me = await api("/api/billing/me", { cookie: reg.cookie });
  assert.equal(me.data.credits.balance, 0);
  assert.equal(me.data.credits.welcomePending, 100);

  // A IA responde 402 com a dica de confirmar o e-mail (créditos retidos)
  const ai = await api("/api/ai/ask-project", { method: "POST", cookie: reg.cookie, body: { question: "oi" } });
  assert.equal(ai.status, 402);
  assert.equal(ai.data.paywall.welcomePending, 100);

  // Link inválido redireciona sem liberar nada
  const bad = await api("/api/auth/verify-email?token=abc", { redirect: "manual" });
  assert.equal(bad.status, 302);
  assert.equal(bad.location, "/?emailVerified=invalid");

  // O e-mail de confirmação chegou ao MX; o link libera os créditos
  const start = Date.now();
  // Decodifica partes base64/quoted-printable do MIME para achar o link
  const readable = d => {
    const b64 = (d.match(/(?:^|\r\n)((?:[A-Za-z0-9+/=]{16,}\r\n)+)/g) || []).map(s => Buffer.from(s.replace(/\s+/g, ""), "base64").toString("utf8")).join("\n");
    return `${d.replace(/=\r\n/g, "").replace(/=3D/gi, "=")}\n${b64}`;
  };
  let msg = "";
  while (Date.now() - start < 5000 && !msg) {
    msg = delivered.map(readable).find(d => /verify-email\?token=/.test(d)) || "";
    if (!msg) await new Promise(r => setTimeout(r, 100));
  }
  assert.ok(msg, "e-mail de confirmação enviado");
  const token = (msg.match(/verify-email\?token=([a-f0-9]{64})/) || [])[1];
  assert.ok(token, "token no link");
  const ok = await api(`/api/auth/verify-email?token=${token}`, { redirect: "manual" });
  assert.equal(ok.status, 302);
  assert.equal(ok.location, "/?emailVerified=ok");
  me = await api("/api/billing/me", { cookie: reg.cookie });
  assert.equal(me.data.credits.balance, 100);
  assert.equal(me.data.credits.welcomePending, 0);
  const again = await api(`/api/auth/verify-email?token=${token}`, { redirect: "manual" });
  assert.equal(again.location, "/?emailVerified=invalid", "link de uso único");
});

test("v153: e-mail para cartões usa nome_do_projeto@domínio novo, aceita o antigo, ignora resposta automática", async () => {
  const owner = await api("/api/auth/register", { method: "POST", body: { name: "Dono", email: "dono@empresa.test", password: "StrongPassword1!" } });
  assert.equal(owner.status, 201);
  const ck = owner.cookie;
  const cols = [{ id: "c1", title: "Entrada" }];
  const p = await api("/api/trips", { method: "POST", cookie: ck, body: { name: "Planejamento F-39 2027", mode: "professional", data: { mode: "professional", title: "Planejamento F-39 2027", columns: cols, activities: [] } } });
  assert.equal(p.status, 201);
  assert.equal(p.data.trip.inboundEmail, `planejamento_f-39_2027@${NEW_DOMAIN}`);

  const t1 = await mail("dono@empresa.test", `planejamento_f-39_2027@${NEW_DOMAIN}`, "Pelo dominio novo");
  assert.ok(accepted(t1), t1.join(" | "));
  const t2 = await mail("dono@empresa.test", `planejamento_f-39_2027@${OLD_DOMAIN}`, "Pelo dominio antigo");
  assert.ok(accepted(t2), t2.join(" | "));
  const t3 = await mail("dono@empresa.test", `planejamento_f-39_2027@${NEW_DOMAIN}`, "Resposta automática: fora do escritório", ["Auto-Submitted: auto-replied"]);
  assert.ok(accepted(t3), "resposta automática é aceita sem gerar devolução");
  const t4 = await mail("MAILER-DAEMON@mx.test", `planejamento_f-39_2027@${NEW_DOMAIN}`, "Undeliverable: teste");
  assert.ok(accepted(t4));

  const trip = (await api(`/api/trips/${p.data.trip.id}`, { cookie: ck })).data.trip;
  const names = trip.data.activities.map(a => a.name);
  assert.ok(names.includes("Pelo dominio novo") && names.includes("Pelo dominio antigo"), names.join(","));
  assert.equal(names.length, 2, "respostas automáticas não viram cartão");

  // Prefixo editável, com espaços virando "_"
  const put = await api(`/api/trips/${p.data.trip.id}/inbound-email`, { method: "PUT", cookie: ck, body: { prefix: "Meu Prefixo Novo" } });
  assert.equal(put.status, 200, JSON.stringify(put.data));
  assert.equal(put.data.inboundEmail, `meu_prefixo_novo@${NEW_DOMAIN}`);
  const short = await api(`/api/trips/${p.data.trip.id}/inbound-email`, { method: "PUT", cookie: ck, body: { prefix: "_-_" } });
  assert.equal(short.status, 400);

  // Outro projeto não pode pegar o mesmo prefixo, nem em outro domínio aceito
  const p2 = await api("/api/trips", { method: "POST", cookie: ck, body: { name: "Outro", mode: "professional", data: { mode: "professional", title: "Outro", columns: cols, activities: [] } } });
  const dup = await api(`/api/trips/${p2.data.trip.id}/inbound-email`, { method: "PUT", cookie: ck, body: { prefix: "meu_prefixo_novo" } });
  assert.equal(dup.status, 409);
});

test("v153: convites limitados a 15 por hora por usuário", async () => {
  const owner = await api("/api/auth/register", { method: "POST", body: { name: "Convida", email: "convida@empresa.test", password: "StrongPassword1!" } });
  const ck = owner.cookie;
  const p = await api("/api/trips", { method: "POST", cookie: ck, body: { name: "Equipe", mode: "professional", data: { mode: "professional", title: "Equipe", columns: [{ id: "c1", title: "A" }], activities: [] } } });
  const statuses = [];
  // O plano grátis limita colaboradores, então reenviar o mesmo convite também conta no limite.
  for (let i = 0; i < 17; i++) {
    const r = await api(`/api/trips/${p.data.trip.id}/share`, { method: "POST", cookie: ck, body: { email: "colega@empresa.test", role: "editor" } });
    statuses.push(r.status);
  }
  assert.equal(statuses.filter(s => s === 429).length, 2, statuses.join(","));
});
