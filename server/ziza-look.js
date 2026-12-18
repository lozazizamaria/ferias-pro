"use strict";
/* ==========================================================================
   Ziza — Aparência da Ziza, a IA do app (v202)
   O Super Admin escolhe o símbolo (modelos prontos ou imagem própria), as cores
   do degradê, o nome, a saudação, o lado da tela e o tamanho do botão.
   Fica em db.meta.zizaLook (persistido no SQLite) e vale para todos os usuários. Sem nada salvo, o app usa
   o visual original.
   ========================================================================== */

const ICONS = ["spark-bubble", "sparkles", "robot", "brain", "wand", "star", "chat", "headset"];
const DEFAULTS = Object.freeze({
  icon: "spark-bubble",
  image: "",
  c1: "#8b6cff",
  c2: "#6a4bff",
  c3: "#19b39a",
  name: "",
  greeting: "",
  position: "right",
  size: "m"
});
const IMAGE_MAX = 200 * 1024; // imagem própria em data URL (PNG, JPEG, WEBP ou SVG)

const hex = (v, fb) => {
  const s = String(v || "").trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(s)) return s;
  if (/^#[0-9a-f]{3}$/.test(s)) return "#" + s.slice(1).split("").map(c => c + c).join("");
  return fb;
};
const oneLine = (v, max) => String(v || "").replace(/[\u0000-\u001f\u007f<>]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

function cleanImage(v) {
  const s = String(v || "").trim();
  if (!s) return "";
  const m = /^data:(image\/(?:png|jpeg|webp|svg\+xml));base64,([A-Za-z0-9+/]+=*)$/.exec(s);
  if (!m) return null;
  if (Math.floor(m[2].length * 0.75) > IMAGE_MAX) return null;
  return s;
}

/** Normaliza o que veio do Super Admin; devolve { ok, look } ou { ok:false, error } */
function sanitize(input) {
  const b = input && typeof input === "object" ? input : {};
  const image = b.icon === "custom" ? cleanImage(b.image) : "";
  if (image === null) return { ok: false, error: "Imagem inválida: use PNG, JPEG, WEBP ou SVG de até 200 KB." };
  if (b.icon === "custom" && !image) return { ok: false, error: "Escolha a imagem do símbolo." };
  const look = {
    icon: b.icon === "custom" ? "custom" : (ICONS.includes(b.icon) ? b.icon : DEFAULTS.icon),
    image,
    c1: hex(b.c1, DEFAULTS.c1),
    c2: hex(b.c2, DEFAULTS.c2),
    c3: hex(b.c3, DEFAULTS.c3),
    name: oneLine(b.name, 30),
    greeting: String(b.greeting || "").replace(/[\u0000-\u0008\u000b-\u001f\u007f<>]+/g, " ").trim().slice(0, 400),
    position: b.position === "left" ? "left" : "right",
    size: ["s", "m", "l"].includes(b.size) ? b.size : "m"
  };
  return { ok: true, look };
}

/** Visual em uso (o salvo, completado com o padrão) */
function current(db) {
  const z = db && db.meta ? db.meta.zizaLook : null;
  const saved = z && typeof z === "object" ? z : null;
  if (!saved) return { ...DEFAULTS, custom: false };
  const r = sanitize(saved);
  return { ...(r.ok ? r.look : DEFAULTS), custom: true, updatedAt: saved.updatedAt || "" };
}

function save(db, look) {
  db.meta = db.meta && typeof db.meta === "object" ? db.meta : {};
  db.meta.zizaLook = { ...look, updatedAt: new Date().toISOString() };
}
function reset(db) {
  if (db.meta && typeof db.meta === "object") delete db.meta.zizaLook;
}

module.exports = { ICONS, DEFAULTS, IMAGE_MAX, sanitize, current, save, reset };
