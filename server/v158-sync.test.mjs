/* ==========================================================================
   v158 — Entrega B: gravação sem perder o trabalho de ninguém
   - o cliente envia a versão em que se baseou e o que mudou (cartões, apagados, campos);
   - se outra pessoa salvou no meio, o servidor junta por cartão;
   - sem internet, as alterações vão para uma fila local e sobem sozinhas.
   ========================================================================== */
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

test("app: fila offline e envio do que mudou", () => {
  const api = read("app/api.js");
  assert.match(api, /const PENDING_KEY = "ziza-pending-saves-v1"/);
  assert.match(api, /function diffAgainstBase\(tripId, data\)/);
  assert.match(api, /queueSave\(tripId, payload, diff\)/);
  assert.match(api, /window\.addEventListener\("online"/);
  assert.match(api, /if \(readPending\(\)\[activeId\]\) \{ flushPendingSaves\(\); return; \}/, "a sondagem não apaga o que está na fila");
  assert.match(read("app/save-feedback.js"), /o projeto sem internet vai para a fila/);
  for (const l of ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"]) {
    assert.ok(JSON.parse(read(`app/locales/${l}.json`)).common?.syncWaiting, `common.syncWaiting em ${l}`);
  }
});

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => { const a = srv.address(); srv.close(() => resolve(a.port)); });
  });
}

test("API: duas gravações a partir da mesma versão são juntadas por cartão", async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-v158s-"));
  t.after(() => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} });
  const port = await getFreePort();
  const base = `http://127.0.0.1:${port}`;
  const env = { ...process.env, SKIP_DOTENV: "1", PORT: String(port), HOST: "127.0.0.1", DATA_DIR: tmp, DISABLE_BACKGROUND_JOBS: "1",
    MASTER_KEY: "test_master_key_32_chars_minimum_ok!!", MYPLAN_NO_ALERT_MAIL: "1" };
  const child = spawn(process.execPath, [path.join(ROOT, "server", "server.js")], { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"] });
  t.after(async () => {
    if (child.exitCode === null) {
      child.kill("SIGTERM");
      await new Promise(r => { const tm = setTimeout(() => { try { child.kill("SIGKILL"); } catch {} r(); }, 4000); child.once("exit", () => { clearTimeout(tm); r(); }); });
    }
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
  let r = await api("POST", "/api/auth/register", null, { name: "Ana", email: "ana.v158@example.test", password: "Forte!Password2026" });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const ana = r.cookie;

  const card = (id, name) => ({ id, name, type: "Tarefa", columnId: "c1", start: "2026-12-14", end: "2026-12-14", notes: "" });
  const data0 = { mode: "professional", title: "Projeto", columns: [{ id: "c1", title: "A fazer" }], activities: [card("a1", "Um"), card("a2", "Dois"), card("a3", "Três")] };
  r = await api("POST", "/api/trips", ana, { name: "Projeto", mode: "professional", data: data0 });
  assert.ok(r.status === 200 || r.status === 201, JSON.stringify(r.data));
  const tripId = r.data.trip.id;
  r = await api("GET", `/api/trips/${tripId}`, ana);
  const baseRev = r.data.trip.revision;
  const baseData = r.data.trip.data;
  const clone = v => JSON.parse(JSON.stringify(v));

  // Pessoa 1 (online) renomeia o cartão a1 e cria a4
  const d1 = clone(baseData);
  d1.activities.find(a => a.id === "a1").name = "Um (editado por 1)";
  d1.activities.unshift(card("a4", "Quatro"));
  r = await api("PUT", `/api/trips/${tripId}`, ana, { mode: "professional", data: d1, baseRevision: baseRev, changes: { cards: ["a1", "a4"], deleted: [], keys: [] } });
  assert.equal(r.status, 200);
  assert.equal(r.data.merged, false, "sem conflito: grava direto");

  // Pessoa 2 (estava sem internet, partiu da mesma versão) edita a2, apaga a3 e muda as listas
  const d2 = clone(baseData);
  d2.activities.find(a => a.id === "a2").name = "Dois (editado por 2)";
  d2.activities = d2.activities.filter(a => a.id !== "a3");
  d2.columns.push({ id: "c2", title: "Feito" });
  r = await api("PUT", `/api/trips/${tripId}`, ana, { mode: "professional", data: d2, baseRevision: baseRev, changes: { cards: ["a2"], deleted: ["a3"], keys: ["columns"] } });
  assert.equal(r.status, 200);
  assert.equal(r.data.merged, true, "versão antiga: junta por cartão");

  r = await api("GET", `/api/trips/${tripId}`, ana);
  const acts = r.data.trip.data.activities;
  const byId = Object.fromEntries(acts.map(a => [a.id, a]));
  assert.equal(byId.a1?.name, "Um (editado por 1)", "edição da pessoa 1 preservada");
  assert.ok(byId.a4, "cartão novo da pessoa 1 preservado");
  assert.equal(byId.a2?.name, "Dois (editado por 2)", "edição da pessoa 2 aplicada");
  assert.equal(byId.a3, undefined, "exclusão da pessoa 2 aplicada");
  assert.equal(r.data.trip.data.columns.length, 2, "lista nova aplicada");

  // Sem "changes" (cliente antigo) continua gravando a versão inteira, como antes
  const d3 = clone(r.data.trip.data);
  d3.activities = [card("z1", "Só este")];
  r = await api("PUT", `/api/trips/${tripId}`, ana, { mode: "professional", data: d3 });
  assert.equal(r.status, 200);
  assert.equal(r.data.merged, false);
});
