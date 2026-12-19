/* v179 — reuniões longas: áudio grande sobe em partes, é anexado inteiro ao cartão
   (sem o teto de 10 MB) e a ata é gerada em segundo plano (sem o corte de 1 min do proxy). */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => { const a = srv.address(); srv.close(() => resolve(a.port)); });
  });
}

test("v179: código — ata em segundo plano, envio em partes, arquivo grande no Gemini e ata a partir de arquivo", () => {
  const srv = read("server/server.js");
  assert.ok(srv.includes("body.async === true") && srv.includes("startAiJob(") && srv.includes('"/api/ai/jobs/"'));
  assert.ok(srv.includes("upload/v1beta/files") && srv.includes("fileData: { mimeType"));
  assert.match(srv, /slowMedia \? 600000/);
  const api = read("app/api.js");
  assert.ok(api.includes("waitAiJob(") && api.includes("async: true") && api.includes("uploadMedia") && api.includes("attachUpload"));
  const ag = read("app/agenda.js");
  assert.ok(ag.includes("minutesFromFile") && ag.includes('data-r="file"') && ag.includes("attachUpload(") && (ag.includes("const kept = Boolean(html) || attOk;") || ag.includes("const kept = Boolean(html) || (attOk && cardSaved);")));
  assert.ok(read("app/minutes.js").includes("uploadMedia("));
  for (const l of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    const j = JSON.parse(read(`app/locales/${l}.json`));
    for (const k of ["uploading", "workingLong", "audioSavedLocal", "fromFile", "fileHint", "fileOffline"]) assert.ok(j.ag.r[k], `${l}.ag.r.${k}`);
  }
});

test("v179: API — áudio de 10,5 MB sobe em partes e é anexado inteiro; envio e tarefa alheios não aparecem", async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-v179-"));
  const port = await getFreePort();
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(ROOT, "server", "server.js")], {
    cwd: ROOT,
    env: { ...process.env, WELCOME_REQUIRES_EMAIL_VERIFICATION: "0", SKIP_DOTENV: "1", PORT: String(port), HOST: "127.0.0.1", DATA_DIR: tmp, DISABLE_BACKGROUND_JOBS: "1",
      GEMINI_API_KEY: "", MASTER_KEY: "test_master_key_32_chars_minimum_ok!!" },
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
  const api = async (method, url, cookie, body, raw) => {
    const r = await fetch(`${base}${url}`, { method, headers: { "Content-Type": raw ? "application/octet-stream" : "application/json", ...(cookie ? { Cookie: cookie } : {}) }, body: raw || (body ? JSON.stringify(body) : undefined) });
    return { status: r.status, data: await r.json().catch(() => ({})), cookie: cookieOf(r) };
  };
  const reg = async (name, mail) => {
    const r = await api("POST", "/api/auth/register", null, { name, email: mail, password: "Forte!Password2026" });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    return r.cookie;
  };
  const owner = await reg("Dona", "dona.v179@example.test");
  const other = await reg("Outra", "outra.v179@example.test");
  let r = await api("POST", "/api/trips", owner, { name: "Projeto", mode: "professional", data: { mode: "professional", columns: [{ id: "todo", title: "A Fazer" }], activities: [{ id: "c1", name: "Reunião" }] } });
  assert.equal(r.status, 201);
  const tripId = r.data.trip.id;

  const SIZE = Math.round(10.5 * 1024 * 1024);
  const audio = Buffer.alloc(SIZE, 7);
  r = await api("POST", "/api/media-uploads", owner, { size: SIZE, mimeType: "audio/webm", fileName: "reuniao.webm" });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const id = r.data.uploadId;
  const CH = r.data.chunkMax;
  assert.ok(CH <= 9 * 1024 * 1024, "parte abaixo do limite do proxy (35 MB)");
  // outra pessoa não mexe no envio
  r = await api("PUT", `/api/media-uploads/${id}?offset=0`, other, null, audio.subarray(0, 10));
  assert.equal(r.status, 404);
  // parte fora de ordem é recusada e informa a posição certa
  r = await api("PUT", `/api/media-uploads/${id}?offset=${CH}`, owner, null, audio.subarray(CH, CH + 10));
  assert.equal(r.status, 409);
  assert.equal(r.data.received, 0);
  let off = 0;
  while (off < SIZE) {
    r = await api("PUT", `/api/media-uploads/${id}?offset=${off}`, owner, null, audio.subarray(off, Math.min(off + CH, SIZE)));
    assert.equal(r.status, 200, JSON.stringify(r.data));
    off = r.data.received;
  }
  // repetir uma parte já recebida não duplica
  r = await api("PUT", `/api/media-uploads/${id}?offset=0`, owner, null, audio.subarray(0, CH));
  assert.equal(r.data.received, SIZE);
  r = await api("POST", `/api/media-uploads/${id}/attach`, owner, { tripId, activityId: "c1", fileName: "reuniao.webm" });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal(r.data.attachment.size, SIZE, "áudio maior que 10 MB anexado inteiro");
  assert.equal(r.data.attachment.mimeType, "audio/webm");
  // sem chave de IA: responde que falta configurar (não trava)
  r = await api("POST", "/api/ai/audio-to-minutes", owner, { uploadId: id, async: true });
  assert.ok([402, 412].includes(r.status), String(r.status));
  // tarefa inexistente
  r = await api("GET", "/api/ai/jobs/job_naoexiste", owner);
  assert.equal(r.status, 404);
});
