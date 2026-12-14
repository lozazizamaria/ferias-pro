/* ==========================================================================
   v164 — Caderno de Reunião: menu dos 3 pontinhos não some no celular.
   Fechar o teclado virtual dispara "resize" (muda só a altura); o caderno
   não pode se redesenhar nessa hora nem com menu/janela aberta.
   ========================================================================== */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.resolve(__dirname, "../app/meeting-notebook.js"), "utf8");

test("caderno: resize só redesenha com mudança de largura e sem menu/janela aberta", () => {
  const i = src.indexOf('root.addEventListener("resize"');
  assert.ok(i > 0, "listener de resize existe");
  const body = src.slice(i, src.indexOf("});", i));
  assert.match(body, /innerWidth/, "compara a largura da janela");
  assert.match(body, /if \(w === lastW\) return;/, "mudança só de altura (teclado) é ignorada");
  assert.match(body, /!N\.modal/, "não redesenha com menu ou janela aberta");
});
