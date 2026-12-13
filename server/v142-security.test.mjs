/* ==========================================================================
   v142 — Segurança:
   1) /api/ai/card-presentation não lê anexo de projeto alheio quando o pedido
      vem sem projeto (antes devolvia a imagem inteira de qualquer anexo pelo ID);
   2) filtro de endereços do HTML rico (Documentos Ricos) não deixa passar
      "java\tscript:", entidades ou data: perigoso — e mantém o que é legítimo.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("isUnsafeRichUrl: bloqueia esquemas perigosos disfarçados e mantém os legítimos", () => {
  const { isUnsafeRichUrl } = require("../app/shared-utils.js");
  const bad = [
    ["javascript:alert(1)", "href", "a"],
    [" JavaScript:alert(1)", "href", "a"],
    ["java\tscript:alert(1)", "href", "a"],
    ["java\nscript:alert(1)", "href", "a"],
    ["\u0001javascript:alert(1)", "href", "a"],
    ["jav​ascript:alert(1)", "href", "a"],
    ["vbscript:msgbox(1)", "href", "a"],
    ["data:text/html;base64,PHNjcmlwdD4=", "href", "a"],
    ["data:text/html,<script>alert(1)</script>", "src", "iframe"],
    ["data:image/png;base64,AAAA", "href", "a"],
    ["javascript:alert(1)", "src", "img"]
  ];
  for (const [v, a, t] of bad) assert.equal(isUnsafeRichUrl(v, a, t), true, `deveria bloquear ${JSON.stringify(v)} em ${t}[${a}]`);
  const good = [
    ["https://exemplo.com/a?b=1", "href", "a"],
    ["http://exemplo.com", "href", "a"],
    ["mailto:ana@example.com", "href", "a"],
    ["tel:+5511999999999", "href", "a"],
    ["#secao-2", "href", "a"],
    ["/api/attachments/att_0123456789abcdef", "src", "img"],
    ["data:image/png;base64,iVBORw0KGgo=", "src", "img"],
    ["data:image/jpeg;base64,/9j/4AAQ", "src", "img"],
    ["data:image/svg+xml;base64,PHN2Zz4=", "src", "img"],
    ["blob:https://myplan.example/1234", "src", "img"],
    ["", "href", "a"]
  ];
  for (const [v, a, t] of good) assert.equal(isUnsafeRichUrl(v, a, t), false, `deveria manter ${JSON.stringify(v)} em ${t}[${a}]`);
});

test("doc-editor: filtro usa documento inerte, o checador comum e mantém SVG colado", () => {
  const src = read("app/doc-editor.js");
  assert.match(src, /new DOMParser\(\)\.parseFromString/);
  assert.match(src, /MyPlanUtils\?\.isUnsafeRichUrl/);
  assert.match(src, /DOC_FORBIDDEN_LOCAL = new Set\(\[[^\]]*"animate"[^\]]*"foreignobject"|DOC_FORBIDDEN_LOCAL = new Set\(\[[^\]]*"foreignobject"[^\]]*"animate"/);
  const forbiddenTags = src.match(/DOC_FORBIDDEN_TAGS = "([^"]+)"/)[1].split(/\s*,\s*/);
  assert.ok(!forbiddenTags.includes("svg"), "SVG colado continua permitido (só as partes ativas saem)");
  for (const tag of ["script", "iframe", "object", "embed", "form", "base"]) assert.ok(forbiddenTags.includes(tag), tag);
  // as tags que o próprio editor insere continuam fora da lista proibida
  for (const tag of ["figure", "figcaption", "img", "table", "input", "div", "span", "a"]) assert.ok(!forbiddenTags.includes(tag), tag);
});

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => { const a = srv.address(); srv.close(() => resolve(a.port)); });
  });
}

test("API: apresentação com IA não lê anexo de projeto alheio", async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-v142-"));
  const port = await getFreePort();
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(ROOT, "server", "server.js")], {
    cwd: ROOT,
    env: { ...process.env, WELCOME_REQUIRES_EMAIL_VERIFICATION: "0", SKIP_DOTENV: "1", PORT: String(port), HOST: "127.0.0.1", DATA_DIR: tmp, DISABLE_BACKGROUND_JOBS: "1",
      GEMINI_API_KEY: "", SUPER_ADMIN_EMAILS: "root.v142@example.test", MASTER_KEY: "test_master_key_32_chars_minimum_ok!!" },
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
  const reg = async (name, email) => {
    const r = await api("POST", "/api/auth/register", null, { name, email, password: "Forte!Password2026" });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    return r.cookie;
  };
  const owner = await reg("Dona", "dona.v142@example.test");
  const other = await reg("Outra", "outra.v142@example.test");

  const proData = { mode: "professional", columns: [{ id: "todo", title: "A Fazer" }], activities: [] };
  let r = await api("POST", "/api/trips", owner, { name: "Projeto da Dona", mode: "professional", data: proData });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const tripId = r.data.trip.id;
  r = await api("POST", "/api/trips", other, { name: "Projeto da Outra", mode: "professional", data: proData });
  assert.equal(r.status, 201);
  const otherTripId = r.data.trip.id;

  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  r = await api("POST", `/api/trips/${tripId}/attachments`, owner, { fileName: "segredo.png", mimeType: "image/png", base64Data: png.toString("base64") });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const attId = r.data.attachment.id;

  const ask = (cookie, extra) => api("POST", "/api/ai/card-presentation", cookie, {
    card: { name: "Cartão" },
    attachments: [{ id: attId, name: "segredo.png", mime: "image/png" }],
    ...extra
  });

  // outra pessoa, sem informar projeto: não recebe o conteúdo
  r = await ask(other, {});
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.attachments[0].imageDataUrl, null, "não pode devolver a imagem de outro projeto");

  // outra pessoa, informando o próprio projeto: também não
  r = await ask(other, { tripId: otherTripId });
  assert.equal(r.status, 200);
  assert.equal(r.data.attachments[0].imageDataUrl, null);

  // outra pessoa, informando o projeto da dona: 403 (já era assim)
  r = await ask(other, { tripId });
  assert.equal(r.status, 403);

  // a dona continua recebendo a imagem, com ou sem projeto informado
  r = await ask(owner, { tripId });
  assert.equal(r.status, 200);
  assert.match(String(r.data.attachments[0].imageDataUrl), /^data:image\/png;base64,/);
  r = await ask(owner, {});
  assert.equal(r.status, 200);
  assert.match(String(r.data.attachments[0].imageDataUrl), /^data:image\/png;base64,/);
});
