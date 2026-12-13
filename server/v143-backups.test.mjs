/* ==========================================================================
   v143 — Backups completos:
   - o snapshot leva o banco inteiro (assinaturas/créditos, WhatsApp etc.),
     sem sessões nem tokens de redefinição de senha;
   - os anexos ganham cópia protegida em backups/files/, que sobrevive à
     exclusão no app e só some quando nenhum backup guardado a cita.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const ROOT_ADMIN = "root.v143@example.test";

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => { const a = srv.address(); srv.close(() => resolve(a.port)); });
  });
}

test("API: backup leva o banco inteiro e protege os anexos", async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-v143-"));
  const port = await getFreePort();
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(ROOT, "server", "server.js")], {
    cwd: ROOT,
    env: { ...process.env, SKIP_DOTENV: "1", PORT: String(port), HOST: "127.0.0.1", DATA_DIR: tmp, DISABLE_BACKGROUND_JOBS: "1",
      BACKUP_RETENTION: "3", BACKUP_INTERVAL_HOURS: "0",
      SUPER_ADMIN_EMAILS: ROOT_ADMIN, MASTER_KEY: "test_master_key_32_chars_minimum_ok!!" },
    stdio: ["ignore", "pipe", "pipe"]
  });
  t.after(async () => {
    if (child.exitCode === null) {
      child.kill("SIGTERM");
      await new Promise(r => { const tm = setTimeout(() => { try { child.kill("SIGKILL"); } catch {} r(); }, 4000); child.once("exit", () => { clearTimeout(tm); r(); }); });
    }
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  });
  const t0 = Date.now();
  for (;;) {
    if (child.exitCode !== null) throw new Error("servidor encerrou");
    try { if ((await fetch(`${base}/api/health`)).ok) break; } catch {}
    if (Date.now() - t0 > 10000) throw new Error("timeout /api/health");
    await new Promise(r => setTimeout(r, 120));
  }
  const cookieOf = r => (r.headers.getSetCookie?.() || [r.headers.get("set-cookie")]).map(c => String(c).split(";")[0]).join("; ");
  const api = async (method, url, cookie, body) => {
    const r = await fetch(`${base}${url}`, { method, headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, data: await r.json().catch(() => ({})), cookie: cookieOf(r) };
  };
  let r = await api("POST", "/api/auth/register", null, { name: "Root", email: ROOT_ADMIN, password: "Forte!Password2026" });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const admin = r.cookie;
  r = await api("POST", "/api/auth/register", null, { name: "Comum", email: "comum.v143@example.test", password: "Forte!Password2026" });
  const common = r.cookie;

  // backup continua exclusivo do Super Admin
  assert.equal((await api("POST", "/api/admin/backups", common)).status, 403);

  r = await api("POST", "/api/trips", admin, { name: "Projeto", mode: "professional", data: { mode: "professional", columns: [{ id: "todo", title: "A Fazer" }], activities: [] } });
  assert.equal(r.status, 201);
  const tripId = r.data.trip.id;
  const content = Buffer.from("conteudo do anexo v143 " + Date.now());
  r = await api("POST", `/api/trips/${tripId}/attachments`, admin, { fileName: "relatorio.txt", mimeType: "text/plain", base64Data: content.toString("base64") });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const att = r.data.attachment;
  const blobName = `sha_${att.blob}`;
  const uploadPath = path.join(tmp, "uploads", blobName);
  const mirrorPath = path.join(tmp, "backups", "files", blobName);
  assert.ok(fs.existsSync(uploadPath));

  // 1º backup: banco inteiro + anexo protegido
  r = await api("POST", "/api/admin/backups", admin);
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const first = r.data.backup;
  assert.equal(first.filesCount, 1);
  assert.equal(first.filesBytes, content.length);
  assert.ok(fs.existsSync(mirrorPath), "anexo copiado para backups/files");
  assert.deepEqual(fs.readFileSync(mirrorPath), content);
  const listed = r.data.backups.find(b => b.filename === first.filename);
  assert.equal(listed.filesCount, 1);

  const snap = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(tmp, "backups", first.filename))).toString("utf8"));
  assert.equal(snap.version, 2);
  assert.deepEqual(snap.attachmentFiles, [blobName]);
  for (const k of ["users", "trips", "attachments", "billing"]) assert.ok(k in snap.db, `snapshot sem ${k}`);
  assert.ok(!("sessions" in snap.db), "sessões não vão para o backup");
  assert.ok(!("passwordResets" in snap.db), "tokens de redefinição não vão para o backup");
  assert.ok(snap.db.attachments[att.id]);

  // o download continua funcionando
  const dl = await fetch(`${base}/api/admin/backups/${encodeURIComponent(first.filename)}/download`, { headers: { Cookie: admin } });
  assert.equal(dl.status, 200);
  assert.ok((await dl.arrayBuffer()).byteLength > 0);

  // apagar o anexo no app não apaga a cópia protegida
  r = await api("DELETE", `/api/attachments/${att.id}`, admin);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.ok(!fs.existsSync(uploadPath), "anexo saiu de uploads/");
  assert.ok(fs.existsSync(mirrorPath), "cópia protegida continua");

  // com retenção 3, depois de mais 3 backups o 1º sai e a cópia órfã é limpa
  for (let i = 0; i < 3; i++) {
    await new Promise(res => setTimeout(res, 5));
    r = await api("POST", "/api/admin/backups", admin);
    assert.equal(r.status, 201);
    assert.equal(r.data.backup.filesCount, 0);
  }
  assert.equal(r.data.backups.length, 3);
  assert.ok(!r.data.backups.some(b => b.filename === first.filename), "1º backup saiu pela retenção");
  assert.ok(!fs.existsSync(path.join(tmp, "backups", first.filename + ".files.json")));
  assert.ok(!fs.existsSync(mirrorPath), "cópia que nenhum backup cita é removida");
});
