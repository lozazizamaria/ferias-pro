/* ==========================================================================
   v149 — Ícone e favicon do app definidos pelo Super Admin:
   · padrão novo em azul prateado;
   · só o Super Admin altera (/api/admin/brand-icon);
   · o servidor entrega o ícone personalizado em /icons/* sem cache longo;
   · SVG enviado nunca é servido como veio; "Restaurar" volta ao padrão.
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
const Brand = require("./brand-icon.js");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const LOCALES = ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"];

test("módulo: modelos, cores inválidas e SVG enviado sem conversor", () => {
  assert.equal(Brand.DEFAULT_PRESET, "azul-prateado");
  const svg = Brand.iconSvg({ from: "javascript:x", to: "#445566", accent: "#ABCDEF" });
  assert.ok(svg.includes("#22406e"), "cor inválida cai no padrão");
  assert.ok(svg.includes("#445566") && svg.includes("#abcdef"));
  assert.ok(read("app/icons/icon.svg").includes("#22406e"), "ícone padrão azul prateado");
  for (const l of LOCALES) {
    const j = JSON.parse(read(`app/locales/${l}.json`));
    for (const k of ["tab", "title", "lead", "applyColors", "reset", "saved", "p_azul_prateado"]) assert.ok(String(j.brandAdm?.[k] || "").trim(), `${l}: brandAdm.${k}`);
  }
});

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => { const a = srv.address(); srv.close(() => resolve(a.port)); });
  });
}

test("API: só o Super Admin troca o ícone e o servidor entrega o novo", async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ziza-v149-brand-"));
  const port = await getFreePort();
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(ROOT, "server", "server.js")], {
    cwd: ROOT,
    env: { ...process.env, SKIP_DOTENV: "1", PORT: String(port), HOST: "127.0.0.1", DATA_DIR: tmp, DISABLE_BACKGROUND_JOBS: "1",
      SUPER_ADMIN_EMAILS: "dona.v149@example.test", MASTER_KEY: "test_master_key_32_chars_minimum_ok!!", RSVG_CONVERT_BIN: "__sem_rsvg__" },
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
  const icon = async name => { const r = await fetch(`${base}/icons/${name}`); return { status: r.status, cc: r.headers.get("cache-control"), buf: Buffer.from(await r.arrayBuffer()) }; };

  let r = await api("POST", "/api/auth/register", null, { name: "Dona", email: "dona.v149@example.test", password: "Forte!Password2026" });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const sa = r.cookie;
  r = await api("POST", "/api/auth/register", null, { name: "Outra", email: "outra.v149@example.test", password: "Forte!Password2026" });
  assert.equal(r.status, 201);
  const user = r.cookie;

  let ic = await icon("icon.svg");
  assert.equal(ic.status, 200);
  assert.ok(ic.buf.toString("utf8").includes("#22406e"), "padrão azul prateado");
  assert.equal(ic.cc, "no-cache");

  r = await api("PUT", "/api/admin/brand-icon", user, { mode: "colors", from: "#111111", to: "#222222", accent: "#333333" });
  assert.equal(r.status, 403, "usuário comum não altera");
  r = await api("GET", "/api/admin/brand-icon", user);
  assert.equal(r.status, 403);

  r = await api("GET", "/api/admin/brand-icon", sa);
  assert.equal(r.status, 200);
  assert.equal(r.data.meta, null);
  assert.ok(r.data.presets.length >= 4);

  r = await api("PUT", "/api/admin/brand-icon", sa, { mode: "colors", from: "#112233", to: "#445566", accent: "#abcdef" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.meta.mode, "colors");
  ic = await icon("icon.svg");
  assert.ok(ic.buf.toString("utf8").includes("#112233"), "favicon novo servido");

  // SVG com script: recusado sem conversor (nunca servido cru)
  r = await api("PUT", "/api/admin/brand-icon", sa, { mode: "upload", fileName: "x.svg", dataBase64: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').toString("base64") });
  assert.equal(r.status, 422);
  ic = await icon("icon.svg");
  assert.ok(!ic.buf.toString("utf8").includes("<script"));

  // PNG enviado: vira o ícone do app em todos os tamanhos quadrados
  const png = fs.readFileSync(path.join(ROOT, "app/icons/icon-512.png"));
  r = await api("PUT", "/api/admin/brand-icon", sa, { mode: "upload", fileName: "meu-icone.png", dataBase64: png.toString("base64") });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  ic = await icon("icon-192.png");
  assert.equal(ic.buf.length, png.length);
  assert.equal(ic.cc, "no-cache");
  ic = await icon("icon.svg");
  assert.ok(ic.buf.toString("utf8").includes("data:image/png;base64,"));

  r = await api("PUT", "/api/admin/brand-icon", sa, { mode: "upload", fileName: "x.txt", dataBase64: Buffer.from("olá").toString("base64") });
  assert.equal(r.status, 400);

  r = await api("DELETE", "/api/admin/brand-icon", sa);
  assert.equal(r.status, 200);
  assert.equal(r.data.meta, null);
  ic = await icon("icon.svg");
  assert.ok(ic.buf.toString("utf8").includes("#22406e"), "padrão restaurado");
  ic = await icon("icon-192.png");
  assert.equal(ic.buf.length, fs.statSync(path.join(ROOT, "app/icons/icon-192.png")).size);
});
