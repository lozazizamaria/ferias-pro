/* v125 — Email-to-Card: e-mail secundário (ainda não verificado) do dono e convite pendente
   são remetentes válidos; destino padrão = 1ª lista ativa da esquerda (Pro e Pessoal);
   remetente bloqueado gera aviso no sininho do dono. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-v125-e2c-"));
const PORT = 3525;
const BASE = `http://127.0.0.1:${PORT}`;
let proc = null;
let smtpPort = 0;
let mockMx = null;
let mockMxPort = 0;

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
          if (dataBuf.includes("\r\n.\r\n")) { inData = false; dataBuf = ""; sock.write("250 OK\r\n"); }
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
        if (d.inboundSmtpPort > 0) { smtpPort = d.inboundSmtpPort; return; }
      }
    } catch {}
    await new Promise(r => setTimeout(r, 150));
  }
  throw new Error("Servidor/SMTP não subiu a tempo");
}

async function api(pathname, { method = "GET", body, cookie } = {}) {
  const res = await fetch(`${BASE}${pathname}`, {
    method,
    headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const setCookie = res.headers.get("set-cookie") || "";
  const data = await res.json().catch(() => null);
  return { status: res.status, data, cookie: setCookie.split(";")[0] };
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

const mail = (from, to, subject) => smtp([
  "EHLO mail.test",
  `MAIL FROM:<${from}>`,
  `RCPT TO:<${to}>`,
  "DATA",
  [`From: <${from}>`, `To: <${to}>`, `Subject: ${subject}`, `Content-Type: text/plain; charset="UTF-8"`, "", "Corpo do teste.", "."].join("\r\n"),
  "QUIT"
]);
const queued = t => t.some(l => l.startsWith("250 2.0.0 OK queued as card"));

test.before(async () => {
  mockMx = await startMockMx();
  proc = spawn(process.execPath, ["server/server.js"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(PORT), HOST: "127.0.0.1", DATA_DIR: TMP_DIR,
      APP_BASE_URL: "https://myplan.digitalinpulse.com.br",
      INBOUND_EMAIL_DOMAIN: "", INBOUND_SMTP_PORT: "0",
      DIRECT_MX_OVERRIDE_HOST: "127.0.0.1", DIRECT_MX_OVERRIDE_PORT: String(mockMxPort),
      SMTP_HOST: "", RESEND_API_KEY: ""
    },
    stdio: ["ignore", "pipe", "pipe"]
  });
  await waitForServer();
});

test.after(() => {
  try { proc && proc.kill(); } catch {}
  try { mockMx && mockMx.close(); } catch {}
  try { fs.rmSync(TMP_DIR, { recursive: true, force: true }); } catch {}
});

test("v125: secundário não verificado + convite pendente criam cartão na 1ª lista; estranho é bloqueado e avisado", async () => {
  const owner = await api("/api/auth/register", { method: "POST", body: { name: "Dono", email: "owner@e2c.test", password: "StrongPassword1!" } });
  assert.equal(owner.status, 201);
  const ck = owner.cookie;

  const cols = [{ id: "c_first", title: "Entrada" }, { id: "c_second", title: "Fazendo" }];
  const pro = await api("/api/trips", { method: "POST", cookie: ck, body: { name: "Projeto Fx", mode: "professional", data: { mode: "professional", title: "Projeto Fx", columns: cols, activities: [] } } });
  assert.equal(pro.status, 201);
  const proAddr = pro.data.trip.inboundEmail;
  const pCols = [{ id: "pcol_a", title: "Ideias" }, { id: "pcol_b", title: "Feito" }];
  const per = await api("/api/trips", { method: "POST", cookie: ck, body: { name: "Casa Nova", mode: "personal", data: { mode: "personal", title: "Casa Nova", personalColumns: pCols, activities: [] } } });
  assert.equal(per.status, 201);
  const perAddr = per.data.trip.inboundEmail;

  // E-mail secundário cadastrado pelo dono, ainda sem confirmar
  const sec = await api("/api/profile/secondary-emails", { method: "POST", cookie: ck, body: { email: "owner.work@corp.test" } });
  assert.ok(sec.status < 300, `secundário: ${sec.status} ${JSON.stringify(sec.data)}`);
  // Convite pendente (ainda não aceito)
  const sh = await api(`/api/trips/${pro.data.trip.id}/share`, { method: "POST", cookie: ck, body: { email: "peer@corp.test", role: "editor" } });
  assert.equal(sh.status, 201);

  const t1 = await mail("owner.work@corp.test", proAddr, "Pelo secundario");
  assert.ok(queued(t1), t1.join(" | "));
  const t2 = await mail("peer@corp.test", proAddr, "Pelo convite pendente");
  assert.ok(queued(t2), t2.join(" | "));
  const t3 = await mail("owner.work@corp.test", perAddr, "No pessoal");
  assert.ok(queued(t3), t3.join(" | "));

  const proTrip = (await api(`/api/trips/${pro.data.trip.id}`, { cookie: ck })).data.trip;
  const names = proTrip.data.activities.map(a => a.name);
  assert.ok(names.includes("Pelo secundario") && names.includes("Pelo convite pendente"), names.join(","));
  assert.ok(proTrip.data.activities.every(a => a.columnId === "c_first"), "Pro: 1ª lista da esquerda");

  const perTrip = (await api(`/api/trips/${per.data.trip.id}`, { cookie: ck })).data.trip;
  const pc = perTrip.data.activities.find(a => a.name === "No pessoal");
  assert.ok(pc);
  assert.equal(pc.personalColId, "pcol_a", "Pessoal: 1ª lista da esquerda");

  // Lista escolhida que deixou de existir => volta para a 1ª
  await api(`/api/trips/${pro.data.trip.id}/inbound-email`, { method: "PUT", cookie: ck, body: { listId: "c_second", enabled: true } });
  const cur = (await api(`/api/trips/${pro.data.trip.id}`, { cookie: ck })).data.trip;
  const put = await api(`/api/trips/${pro.data.trip.id}`, { method: "PUT", cookie: ck, body: { name: cur.name, mode: "professional", revision: cur.revision, data: { ...cur.data, columns: [cols[0]] } } });
  assert.equal(put.status, 200, JSON.stringify(put.data));
  const t4 = await mail("owner@e2c.test", proAddr, "Lista removida");
  assert.ok(queued(t4), t4.join(" | "));
  const after = (await api(`/api/trips/${pro.data.trip.id}`, { cookie: ck })).data.trip;
  assert.equal(after.data.activities.find(a => a.name === "Lista removida").columnId, "c_first");

  // Estranho continua bloqueado, mas agora o dono é avisado no sininho
  const t5 = await mail("intruder@spam.test", proAddr, "Spam");
  assert.ok(t5.some(l => l.startsWith("554")), t5.join(" | "));
  const notifs = await api("/api/notifications", { cookie: ck });
  assert.ok(notifs.data.notifications.some(n => n.actionKey === "email_card_rejected" && n.actorName === "intruder@spam.test"));
});

test("v125: i18n do aviso de bloqueio nos 7 idiomas", () => {
  for (const l of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const j = JSON.parse(fs.readFileSync(path.join("app/locales", `${l}.json`), "utf8"));
    assert.ok(j.notif && j.notif.act_email_card_rejected, l);
  }
});
