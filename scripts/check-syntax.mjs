// Q7: verificação de sintaxe de TODOS os scripts do projeto (app/ e server/),
// sem lista manual que fica desatualizada quando um novo módulo é criado.
import { readdirSync, statSync, readFileSync } from "node:fs";
import { join, relative, extname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const dirs = ["app", "server", "scripts"];
const skipDirs = new Set(["node_modules", "data", "uploads", "vendor", "locales", "icons"]);
const files = [];
// v220 (B-06): JSON e manifestos também são conferidos (locales, manifest, package.json).
const jsonFiles = [];
const jsonSkipDirs = new Set(["node_modules", "data", "uploads", "vendor"]);

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (!skipDirs.has(name)) walk(full);
      continue;
    }
    const ext = extname(name);
    if (ext === ".js" || ext === ".mjs" || ext === ".cjs") files.push(full);
  }
}
function walkJson(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (!jsonSkipDirs.has(name)) walkJson(full);
      continue;
    }
    const ext = extname(name);
    if (ext === ".json" || ext === ".webmanifest") jsonFiles.push(full);
  }
}
dirs.forEach(d => { try { walk(join(root, d)); } catch { /* pasta ausente */ } });
dirs.forEach(d => { try { walkJson(join(root, d)); } catch { /* pasta ausente */ } });
for (const extra of ["package.json"]) {
  try { statSync(join(root, extra)); jsonFiles.push(join(root, extra)); } catch { /* ausente */ }
}

let failed = 0;
for (const f of files.sort()) {
  const r = spawnSync(process.execPath, ["--check", f], { encoding: "utf8" });
  if (r.status !== 0) {
    failed++;
    process.stderr.write(`\n[FALHA] ${relative(root, f)}\n${r.stderr || r.stdout}\n`);
  }
}
let jsonFailed = 0;
for (const f of jsonFiles.sort()) {
  try {
    const raw = readFileSync(f, "utf8");
    JSON.parse(raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw);
  } catch (err) {
    jsonFailed++;
    process.stderr.write(`\n[FALHA JSON] ${relative(root, f)}\n${err.message}\n`);
  }
}
failed += jsonFailed;
console.log(`JSON/manifestos verificados: ${jsonFiles.length} — ${jsonFailed ? jsonFailed + " com erro" : "todos OK"}.`);
console.log(`Sintaxe verificada em ${files.length} arquivos — ${failed ? failed + " com erro" : "todos OK"}.`);
process.exit(failed ? 1 : 0);
