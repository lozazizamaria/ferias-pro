/* ==========================================================================
   v120 — Menus mais rápidos (Gantt em camadas + cache por visão), telas ocupando
   a altura toda, relatório completo com opções (mapa real, Gantt, Kanban,
   financeiro, checklist, Bizagi, ficha), arrastar cartões no Mapa, ícones
   minimalistas + busca, compressão de imagens no envio e deduplicação por hash.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(ROOT_DIR, rel), "utf8");
const LANGS = ["pt-BR", "en-US", "es", "fr", "it", "de", "zh-CN"];

test("Gantt em camadas: sem uma célula por dia por linha", () => {
  const app = read("app/app.js");
  const pro = read("app/pro.js");
  assert.match(app, /function buildGanttColumnLayer\(/);
  assert.match(app, /function buildGanttRowBand\(/);
  assert.match(pro, /core\.buildGanttColumnLayer\(/);
  assert.match(pro, /core\.buildGanttRowBand\(/);
  const css = read("app/styles.css");
  assert.match(css, /\.g-rowband\s*\{/);
  assert.match(css, /\.g-barcell\s*\{/);
});

test("troca de menus: cache por visão (assinatura) e visões ocultas sem layout", () => {
  const pro = read("app/pro.js");
  assert.match(pro, /function proViewSignature\(/);
  assert.match(pro, /function isProViewFresh\(/);
  assert.match(pro, /isViewFresh: isProViewFresh/);
  const css = read("app/styles.css");
  assert.match(css, /content-visibility:\s*hidden/);
  assert.match(css, /main:has\(> \.view\.active\)/);
});

test("relatório: janela de seções, seções extras e ícones minimalistas", () => {
  const rs = read("app/report-sections.js");
  const ctx = { window: {}, globalThis: {}, localStorage: { getItem: () => null, setItem: () => {} }, document: {} };
  ctx.globalThis = ctx.window;
  vm.runInNewContext(rs, ctx);
  const RS = ctx.window.MyPlanReportSections;
  assert.ok(RS, "módulo exportado");
  const ids = RS.SECTIONS.map(s => s.id);
  for (const k of ["kpis", "charts", "gantt", "board", "map", "travels", "finance", "checklist", "bizagi", "bi", "chrono", "details"]) assert.ok(ids.includes(k), k);
  assert.ok(!rs.match(/class="mp-ico"[^>]*stroke-width="2"/) && rs.includes(`stroke-width="1.75"`), "ícones com stroke 1.75");

  const map = RS.mapSectionHtml([
    { lat: -23.55, lng: -46.63, label: "São Paulo, SP", cityColor: "#2563eb", cards: [{ name: "A", start: "2027-01-01" }] },
    { lat: -22.9, lng: -43.2, label: "Rio de Janeiro, RJ", cityColor: "#ef4444", cards: [{ name: "B", start: "2027-01-05" }] }
  ], { fmtBR: s => s });
  assert.match(map, /tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png/, "mapa de fundo real (blocos OSM)");
  assert.match(map, /OpenStreetMap contributors/, "atribuição");
  assert.match(map, /<polyline/, "trajeto entre locais");
  assert.match(RS.mapSectionHtml([], {}), /Nenhum cartão com local/);

  const board = RS.boardSectionHtml([{ name: "<x>", columnId: "c1" }], [{ id: "c1", title: "A Fazer" }], {});
  assert.match(board, /&lt;x&gt;/, "escapa HTML");
  assert.match(RS.checklistSectionHtml([{ name: "C", subtasks: [{ text: "a", done: true }, { text: "b" }] }]), /1\/2/);
  assert.match(RS.EXTRA_CSS, /@page wide/);

  const report = read("app/report.js");
  assert.match(report, /class=\\?"rtype-ico\\?"/, "ícone do tipo encapsulado");
  assert.match(report, /reportCtx\?\.sections instanceof Set/);
  assert.match(report, /RS\.mapSectionHtml/);
  assert.match(report, /RS\.bizagiSectionHtml/);
  assert.match(report, /buildGanttHtmlBlock\(dated/);

  const app = read("app/app.js");
  assert.match(app, /MyPlanReportSections\.open\(\)/);
  assert.match(app, /computeProMapGroupsForReport/);
  assert.match(app, /getProBizagiDiagramsForReport/);
  const pro = read("app/pro.js");
  assert.match(pro, /computeProMapGroupsForReport/);
  assert.match(pro, /getProBizagiDiagramsForReport/);
});

test("mapa: cartões arrastáveis com posição salva e botão Reorganizar", () => {
  const pro = read("app/pro.js");
  assert.match(pro, /function makeProMapPillDraggable\(/);
  assert.match(pro, /function applyProMapPins\(/);
  assert.match(pro, /myplan-map-pins:/);
  assert.ok((pro.match(/applyProMapPins\(items\)/g) || []).length >= 2, "Google Maps e mapa alternativo");
  assert.match(read("app/index.html"), /id="btnProMapResetPins"/);
});

test("ícones: catálogo ampliado, busca e stroke 1.75", () => {
  const data = read("app/data.js");
  const cat = data.slice(data.indexOf("PRO_ICON_CATALOG = ["), data.indexOf("window.PRO_ICON_MAP"));
  const count = (cat.match(/\bid: "/g) || []).length;
  assert.ok(count >= 100, `catálogo com ${count} ícones`);
  assert.match(data, /stroke-width="1\.75"/);
  assert.match(read("app/pro.js"), /pct-iconSearch/);
});

test("i18n: relatório, ícones e mapa nos 7 idiomas", () => {
  for (const lang of LANGS) {
    const j = JSON.parse(read(`app/locales/${lang}.json`));
    for (const k of ["title", "sub", "all", "none", "default", "generate", "generating", "count"]) assert.ok(j.rpt?.[k], `${lang}: rpt.${k}`);
    for (const k of ["kpis", "charts", "gantt", "board", "map", "travels", "finance", "checklist", "bizagi", "bi", "chrono", "details"]) {
      assert.ok(j.rpt?.s?.[k], `${lang}: rpt.s.${k}`);
      assert.ok(j.rpt?.d?.[k], `${lang}: rpt.d.${k}`);
    }
    for (const k of ["search", "searchLabel", "none"]) assert.ok(j.icons?.[k], `${lang}: icons.${k}`);
    for (const k of ["pinsResetBtn", "pinsResetTitle", "pinsReset"]) assert.ok(j.map?.[k], `${lang}: map.${k}`);
  }
});

test("upload: compressão de imagem no navegador antes do envio", () => {
  const api = read("app/api.js");
  assert.match(api, /async function optimizeImageForUpload\(/);
  assert.match(api, /file = await optimizeImageForUpload\(file\)/);
  assert.match(api, /image\/webp/);
});

test("cache-busting: versão única em index, sw, como-usar e package", () => {
  const ver = JSON.parse(read("package.json")).version.split(".")[0];
  assert.ok(Number(ver) >= 120);
  const html = read("app/index.html");
  assert.ok(html.includes(`src="report-sections.js?v=${ver}"`));
  assert.ok(html.indexOf(`src="report.js?v=${ver}"`) < html.indexOf(`src="report-sections.js?v=${ver}"`));
  const sw = read("app/sw.js");
  assert.ok(sw.includes(`/report-sections.js?v=${ver}`));
  assert.ok(sw.includes(`my-plan-v${ver}`));
});

/* ---------- API real: deduplicação de anexos por hash ---------- */
function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}
async function waitForHealth(baseUrl, child, timeoutMs = 15000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (child.exitCode !== null) throw new Error(`Servidor encerrou com código ${child.exitCode}`);
    try { const resp = await fetch(`${baseUrl}/api/health`); if (resp.ok) return; } catch {}
    await new Promise(r => setTimeout(r, 120));
  }
  throw new Error("Timeout aguardando /api/health");
}
async function api(baseUrl, pathname, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (opts.cookie) headers.Cookie = opts.cookie;
  let body = opts.body;
  if (body && typeof body === "object") { headers["Content-Type"] = "application/json"; body = JSON.stringify(body); }
  const resp = await fetch(`${baseUrl}${pathname}`, { method: opts.method || "GET", headers, body });
  let json = null; let text = "";
  const ct = resp.headers.get("content-type") || "";
  if (ct.includes("json")) { try { json = await resp.json(); } catch {} } else { text = await resp.text(); }
  const raw = typeof resp.headers.getSetCookie === "function" ? resp.headers.getSetCookie() : [];
  return { resp, json, text, setCookie: raw.map(c => c.split(";")[0]).filter(Boolean).join("; ") };
}

test("API: mesmo arquivo em vários cartões é gravado uma única vez; exclusão segura", async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "myplan-test-v120-"));
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const env = { ...process.env, SKIP_DOTENV: "1", PORT: String(port), HOST: "127.0.0.1", DATA_DIR: tmpDir, MASTER_KEY: "test_master_key_32_chars_minimum_ok!!", INBOUND_SMTP_PORT: "", GEMINI_API_KEY: "" };
  const child = spawn(process.execPath, [path.join(ROOT_DIR, "server", "server.js")], { cwd: ROOT_DIR, env, stdio: ["ignore", "pipe", "pipe"] });
  t.after(async () => {
    if (child.exitCode === null) {
      child.kill("SIGTERM");
      await new Promise(resolve => { const tm = setTimeout(() => { try { child.kill("SIGKILL"); } catch {} resolve(); }, 4000); child.once("exit", () => { clearTimeout(tm); resolve(); }); });
    }
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  });
  await waitForHealth(baseUrl, child);

  const reg = await api(baseUrl, "/api/auth/register", { method: "POST", body: { name: "Cliente Teste", email: "cliente120@example.com", password: "Cliente!Forte2026" } });
  assert.equal(reg.resp.status, 201);
  const cookie = reg.setCookie;
  const trip = await api(baseUrl, "/api/trips", { method: "POST", cookie, body: { name: "Dedup", mode: "professional", data: { mode: "professional", activities: [], columns: [] } } });
  assert.ok(trip.json?.trip?.id || trip.json?.id, "projeto criado");
  const tripId = trip.json.trip?.id || trip.json.id;

  const pdf = Buffer.from("%PDF-1.4\n% arquivo de teste v120\n" + "x".repeat(4000));
  const up = (activityId, fileName) => api(baseUrl, `/api/trips/${tripId}/attachments`, { method: "POST", cookie, body: { activityId, fileName, mimeType: "application/pdf", base64Data: pdf.toString("base64") } });
  const a = await up("card_a", "contrato.pdf");
  const b = await up("card_b", "contrato-copia.pdf");
  assert.equal(a.resp.status, 201);
  assert.equal(b.resp.status, 201);
  assert.equal(a.json.deduped, false);
  assert.equal(b.json.deduped, true, "segundo envio reaproveita o arquivo");
  assert.notEqual(a.json.attachment.id, b.json.attachment.id, "registros distintos");
  assert.equal(a.json.attachment.blob, b.json.attachment.blob);

  const uploadsDir = path.join(tmpDir, "uploads");
  const files = () => fs.readdirSync(uploadsDir).filter(f => !f.endsWith(".tmp"));
  assert.equal(files().length, 1, "um único arquivo físico");

  // cópia (duplicar cartão) também não duplica no disco
  const cp = await api(baseUrl, `/api/attachments/${a.json.attachment.id}/copy`, { method: "POST", cookie, body: { tripId, activityId: "card_c" } });
  assert.equal(cp.resp.status, 201);
  assert.equal(files().length, 1);

  // download continua funcionando
  const dl = await api(baseUrl, `/api/attachments/${b.json.attachment.id}`, { cookie });
  assert.equal(dl.resp.status, 200);
  assert.ok(dl.text.startsWith("%PDF-1.4"));

  // apagar dois dos três registros mantém o arquivo; o último apaga de vez
  assert.equal((await api(baseUrl, `/api/attachments/${a.json.attachment.id}`, { method: "DELETE", cookie })).resp.status, 200);
  assert.equal((await api(baseUrl, `/api/attachments/${cp.json.attachment.id}`, { method: "DELETE", cookie })).resp.status, 200);
  assert.equal(files().length, 1, "ainda usado pelo cartão B");
  assert.equal((await api(baseUrl, `/api/attachments/${b.json.attachment.id}`, { cookie })).resp.status, 200);
  assert.equal((await api(baseUrl, `/api/attachments/${b.json.attachment.id}`, { method: "DELETE", cookie })).resp.status, 200);
  assert.equal(files().length, 0, "arquivo removido quando ninguém mais usa");
});
