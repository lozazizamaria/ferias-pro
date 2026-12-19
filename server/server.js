/* ===== Ziza — Servidor Completo (Auth, Modos Pessoal/Profissional, Compartilhamento, Anexos) ===== */
const http = require("node:http");
const fs = require("node:fs");
const net = require("node:net");
const dns = require("node:dns").promises;
const tls = require("node:tls");
const zlib = require("node:zlib");
const path = require("node:path");
const crypto = require("node:crypto");
/* v181: ajustes por chamada de IA (ex.: teto de saída maior para a ata super completa) */
const AI_CALL_OPTS = new (require("node:async_hooks").AsyncLocalStorage)();
const { execFile } = require("node:child_process");
const { buildDocxBuffer, buildPptxBuffer } = require("./ooxml");
const OoxmlReader = require("./ooxml");
const TripMerge = require("./trip-merge");
const { buildReportDocx, extractAcronyms } = require("./docx-builder");
const { createStorage } = require("./storage");
const IdentityResolver = require("../app/user-identity-resolver.js");
const Enterprise = require("./enterprise");
const Bizagi = require("./bizagi");
const WelcomeEmail = require("./welcome-email");
const Mindmap = require("./mindmap");
const DiagramShare = require("./diagram-share");
const Billing = require("./billing");
const BillingStripe = require("./billing-stripe");
const WhatsApp = require("./whatsapp");
const GcalSync = require("./gcal-sync");
const CalendarImport = require("./calendar-import");
const Identity = require("./identity");
const HtmlSanitize = require("./html-sanitize"); // v218 (A-11/M-07)
const Spf = require("./spf"); // v218 (C-13/A-10)
const AssocUndo = require("./association-undo");
const CardMerge = require("./card-merge");
const ProjectMerge = require("../app/project-merge.js");
const BrandIcon = require("./brand-icon");
const BrandKit = require("./brand-kit");
const ZizaLook = require("./ziza-look");
let APP_VERSION = "58.0.0";
try { APP_VERSION = String(require("../package.json").version || APP_VERSION); } catch {}

function loadDotEnv() {
  if (process.env.SKIP_DOTENV === "1") return;
  for (const envPath of [path.join(__dirname, "..", ".env"), path.join(__dirname, ".env")]) {
    try {
      if (!fs.existsSync(envPath)) continue;
      const raw = fs.readFileSync(envPath, "utf8");
      for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eq = trimmed.indexOf("=");
        if (eq <= 0) continue;
        const k = trimmed.slice(0, eq).trim();
        let v = trimmed.slice(eq + 1).trim();
        if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
          v = v.slice(1, -1);
        }
        if (k && process.env[k] === undefined) process.env[k] = v;
      }
    } catch {}
  }
}
loadDotEnv();

const DEFAULT_GOOGLE_CLIENT_ID = "1075987097030-j9htnv6l02rfdbt4spbjp84btj8bopqq.apps.googleusercontent.com";
const PORT = parseInt(process.env.PORT || "3080", 10);
const HOST = process.env.HOST || "127.0.0.1";
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const DB_FILE = process.env.DB_FILE || path.join(DATA_DIR, "db.json");
const SQLITE_FILE = process.env.SQLITE_FILE || path.join(DATA_DIR, "db.sqlite");
const LEGACY_STATE_FILE = process.env.DATA_FILE || path.join(DATA_DIR, "state.json");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
const BACKUPS_DIR = path.join(DATA_DIR, "backups");
const MAIL_LOGS_DIR = path.join(DATA_DIR, "logs", "mail");
const STATIC_DIR = process.env.STATIC_DIR || path.resolve(__dirname, "..", "app");
/* v217: raiz do repositório (fallback de /public/screenshots — antes ReferenceError/500) */
const ROOT_DIR = path.resolve(__dirname, "..");
const SERVE_STATIC = process.env.SERVE_STATIC !== "0";
const GOOGLE_CLIENT_ID = (process.env.GOOGLE_CLIENT_ID || "").trim()
  || (process.env.DISABLE_DEFAULT_GOOGLE_CLIENT_ID === "1" ? "" : DEFAULT_GOOGLE_CLIENT_ID);
const GOOGLE_CLIENT_SECRET = (process.env.GOOGLE_CLIENT_SECRET || "").trim();
const GOOGLE_LOGIN_CLIENT_ID = (process.env.GOOGLE_LOGIN_CLIENT_ID || "").trim();
const SUPER_ADMIN_EMAILS = new Set([
  "adelphi86@gmail.com",
  ...String(process.env.SUPER_ADMIN_EMAILS || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean)
]);
const ENV_GEMINI_KEY = (process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || "").trim();
const ENV_GEMINI_MODEL = (process.env.GEMINI_MODEL || "").trim().replace(/^models\//i, "");
const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";
const GEMINI_FALLBACK_MODELS = ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.0-flash", "gemini-2.5-flash-lite"];
const geminiDiscoveredModelCache = new Map();
const ENV_GMAPS_KEY = (process.env.GOOGLE_MAPS_API_KEY || "").trim();
const ENV_WALLET_ISSUER_ID = (process.env.GOOGLE_WALLET_ISSUER_ID || "").trim();
const ENV_WALLET_SA_JSON = (process.env.GOOGLE_WALLET_SA_JSON || "").trim();
const ENV_WALLET_SA_FILE = (process.env.GOOGLE_WALLET_SA_FILE || "").trim();
const ENV_WALLET_CLIENT_EMAIL = (process.env.GOOGLE_WALLET_CLIENT_EMAIL || "").trim();
const ENV_WALLET_PRIVATE_KEY = String(process.env.GOOGLE_WALLET_PRIVATE_KEY || "").replace(/\\n/g, "\n").trim();
const SMTP_HOST = (process.env.SMTP_HOST || "").trim();
const SMTP_PORT = parseInt(process.env.SMTP_PORT || "587", 10);
const SMTP_USER = (process.env.SMTP_USER || "").trim();
const SMTP_PASS = String(process.env.SMTP_PASS || "");
const SMTP_FROM = (process.env.SMTP_FROM || SMTP_USER || "no-reply@myplan.app").trim();
const SMTP_SECURE = (process.env.SMTP_SECURE || "").trim().toLowerCase();
const RESEND_API_KEY = (process.env.RESEND_API_KEY || "").trim();
const APP_BASE_URL = (process.env.APP_BASE_URL || "").trim().replace(/\/+$/, "");
const ENV_STRIPE_SECRET_KEY = (process.env.STRIPE_SECRET_KEY || "").trim();
const ENV_STRIPE_WEBHOOK_SECRET = (process.env.STRIPE_WEBHOOK_SECRET || "").trim();
const DEFAULT_INBOUND_DOMAIN = (() => {
  try {
    if (APP_BASE_URL) {
      const h = new URL(APP_BASE_URL).hostname.toLowerCase();
      if (h && h !== "localhost" && !/^\d+\.\d+\.\d+\.\d+$/.test(h)) return h;
    }
  } catch {}
  return "myplan.digitalinpulse.com.br";
})();
const INBOUND_EMAIL_DOMAIN = (process.env.INBOUND_EMAIL_DOMAIN || DEFAULT_INBOUND_DOMAIN).trim().toLowerCase().replace(/^@+/, "") || DEFAULT_INBOUND_DOMAIN;
/* v153: domínio dos NOVOS endereços de cartões (ex.: in.zizaplan.com). INBOUND_EMAIL_DOMAIN segue
   sendo o host do servidor de e-mail (TLS, DKIM, no-reply). Todos os domínios aceitos recebem pelo
   mesmo prefixo, então endereços antigos continuam funcionando depois da troca. */
const INBOUND_CARD_DOMAIN = (process.env.INBOUND_CARD_DOMAIN || INBOUND_EMAIL_DOMAIN).trim().toLowerCase().replace(/^@+/, "") || INBOUND_EMAIL_DOMAIN;
const INBOUND_ACCEPTED_DOMAINS = new Set([
  INBOUND_CARD_DOMAIN,
  INBOUND_EMAIL_DOMAIN,
  "myplan.digitalinpulse.com.br",
  ...String(process.env.INBOUND_EMAIL_ALIAS_DOMAINS || "").split(",").map(s => s.trim().toLowerCase().replace(/^@+/, ""))
].filter(Boolean));
const INBOUND_EMAIL_WEBHOOK_SECRET = (process.env.INBOUND_EMAIL_WEBHOOK_SECRET || "").trim();
const INBOUND_SMTP_PORT = process.env.INBOUND_SMTP_PORT !== undefined && process.env.INBOUND_SMTP_PORT !== ""
  ? parseInt(process.env.INBOUND_SMTP_PORT, 10)
  : (process.platform === "linux" ? 25 : -1);
const MAX_BODY_BYTES = 32 * 1024 * 1024; // 32 MB (suporta áudios, imagens IA e anexos)
const SESSION_TTL_HOURS = parseInt(process.env.SESSION_TTL_HOURS || "720", 10); // 30 dias padrão
const SESSION_TTL_MS = Math.max(1, SESSION_TTL_HOURS) * 3600 * 1000;
const PASS_RESET_TTL_MS = 30 * 60 * 1000; // 30 minutos
const LOGIN_MAX_ATTEMPTS = Math.max(3, parseInt(process.env.LOGIN_MAX_ATTEMPTS || "8", 10) || 8);
const LOGIN_IP_MAX_FAILURES = Math.max(5, parseInt(process.env.LOGIN_IP_MAX_FAILURES || "40", 10) || 40);
const INVITES_PER_HOUR = Math.max(1, parseInt(process.env.INVITES_PER_HOUR || "15", 10) || 15);
const WELCOME_REQUIRES_EMAIL_VERIFICATION =process.env.WELCOME_REQUIRES_EMAIL_VERIFICATION !== "0";
const SIGNUP_NEW_PER_DAY =Math.max(1, parseInt(process.env.SIGNUP_NEW_PER_DAY || "3", 10) || 3);
const SIGNUP_MAX_ATTEMPTS =Math.max(5, parseInt(process.env.SIGNUP_MAX_ATTEMPTS || "20", 10) || 20);
const SCHEDULER_TICK_MS = Math.max(5000, parseInt(process.env.SCHEDULER_TICK_MS || "60000", 10) || 60000);
const BACKUP_INTERVAL_HOURS = Math.max(0, parseInt(process.env.BACKUP_INTERVAL_HOURS || "24", 10) || 0);
const BACKUP_RETENTION = Math.max(3, parseInt(process.env.BACKUP_RETENTION || "15", 10) || 15);
const MASK_PLACEHOLDER = "••••••••";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
  ".pkpass": "application/vnd.apple.pkpass",
  ".ico": "image/x-icon"
};

const uid = (prefix = "") => prefix + crypto.randomBytes(8).toString("hex");

function ensureDirs() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  fs.mkdirSync(MAIL_LOGS_DIR, { recursive: true });
}

let cachedMasterKey = null;
function loadMasterKey() {
  if (cachedMasterKey) return cachedMasterKey;
  ensureDirs();
  const envKey = String(process.env.MASTER_KEY || "").trim();
  if (envKey.length >= 32) {
    cachedMasterKey = crypto.createHash("sha256").update(envKey, "utf8").digest();
    return cachedMasterKey;
  }
  if (envKey) console.warn("[master-key] MASTER_KEY no .env tem menos de 32 caracteres e foi ignorada; usando DATA_DIR/.master.key.");
  const keyFile = path.join(DATA_DIR, ".master.key");
  /* v217 (A-04): se o arquivo EXISTE mas não pôde ser lido ou está corrompido,
     NUNCA gerar outra chave por cima (todos os segredos cifrados seriam perdidos
     para sempre). O servidor para com erro claro para o operador corrigir. */
  if (fs.existsSync(keyFile)) {
    let hex = "";
    try {
      hex = fs.readFileSync(keyFile, "utf8").trim();
    } catch (err) {
      throw new Error(`[master-key] ${keyFile} existe mas não pôde ser lido (${err?.code || err?.message || err}). Corrija a permissão do arquivo — ele NÃO foi sobrescrito.`);
    }
    if (!/^[a-f0-9]{64}$/i.test(hex)) {
      throw new Error(`[master-key] ${keyFile} existe mas está em formato inválido. Restaure a cópia de segurança — ele NÃO foi sobrescrito.`);
    }
    try { fs.chmodSync(keyFile, 0o600); } catch {}
    cachedMasterKey = Buffer.from(hex, "hex");
    return cachedMasterKey;
  }
  const fresh = crypto.randomBytes(32);
  fs.writeFileSync(keyFile, fresh.toString("hex"), { mode: 0o600, flag: "wx" });
  cachedMasterKey = fresh;
  return cachedMasterKey;
}

function encryptSecret(plaintext) {
  const s = String(plaintext || "").trim();
  if (!s) return "";
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", loadMasterKey(), iv);
  const enc = Buffer.concat([cipher.update(s, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv.toString("base64url"), tag.toString("base64url"), enc.toString("base64url")].join(".");
}

function decryptSecret(payload) {
  if (!payload) return "";
  const raw = String(payload);
  if (!raw.startsWith("v1.")) return raw; // Fallback transparente para dados legados não cifrados
  const parts = raw.split(".");
  if (parts.length !== 4) return "";
  try {
    // v220 (B-03): fixa a tag em 16 bytes — uma tag truncada não é aceita.
    const tag = Buffer.from(parts[2], "base64url");
    if (tag.length !== 16) return "";
    const decipher = crypto.createDecipheriv("aes-256-gcm", loadMasterKey(), Buffer.from(parts[1], "base64url"), { authTagLength: 16 });
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(Buffer.from(parts[3], "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return "";
  }
}

function isMaskedSecret(val) {
  const s = String(val || "").trim();
  return !s || s === MASK_PLACEHOLDER || /^[•*]{4,}$/.test(s);
}

function emptyDb() {
  return {
    users: {},
    sessions: {},
    trips: {},
    shares: [],
    attachments: {},
    passwordResets: {},
    admins: [],
    deletionRequests: [],
    notifications: [],
    systemSettings: {},
    auditLogs: [],
    meta: {},
    qtPlanningF39: null,
    userAssociations: [],
    emailVerifications: {},
    billing: {},
    whatsapp: {},
    diagramShares: {}
  };
}

let storage = null;

function loadDb() {
  ensureDirs();
  loadMasterKey();
  storage = createStorage({
    dataDir: DATA_DIR,
    dbFile: DB_FILE,
    sqliteFile: SQLITE_FILE,
    emptyDb,
    preferredEngine: process.env.STORAGE_ENGINE || ""
  });
  return storage.load();
}

let db = loadDb();
let dbVersion = 0;

/* ---------- Conta unificada simétrica: cache do resolvedor por versão do banco ---------- */
let identityCache = { v: -1, r: null };
function identity() {
  if (identityCache.v !== dbVersion || !identityCache.r) {
    identityCache = { v: dbVersion, r: Identity.makeResolver(db) };
  }
  return identityCache.r;
}
function invalidateIdentityCache() { identityCache = { v: -1, r: null }; }
let dbWrittenVersion = 0;
let dbDirty = false;
let dbSaveTimer = null;
let dbWriteInFlight = Promise.resolve();

/* ==========================================================================
   CENTRAL DE NOTIFICAÇÕES (v79) — RELEASES & ATIVIDADES COMPARTILHADAS
   ========================================================================== */
const APP_UPDATES = [
  { id: "rel_v80", version: "v80", date: "2026-11-29", titleKey: "notif.rel_v80_title", bodyKey: "notif.rel_v80_body" },
  { id: "rel_v79", version: "v79", date: "2026-11-29", titleKey: "notif.rel_v79_title", bodyKey: "notif.rel_v79_body" },
  { id: "rel_v78", version: "v78", date: "2026-11-28", titleKey: "notif.rel_v78_title", bodyKey: "notif.rel_v78_body" },
  { id: "rel_v77", version: "v77", date: "2026-11-27", titleKey: "notif.rel_v77_title", bodyKey: "notif.rel_v77_body" },
  { id: "rel_v76", version: "v76", date: "2026-11-26", titleKey: "notif.rel_v76_title", bodyKey: "notif.rel_v76_body" },
  { id: "rel_v75", version: "v75", date: "2026-11-25", titleKey: "notif.rel_v75_title", bodyKey: "notif.rel_v75_body" }
];

function getAllTripMemberIds(trip, excludeUserId) {
  if (!trip || !trip.id) return [];
  const recipients = new Set();
  if (trip.ownerId && db.users[trip.ownerId]) recipients.add(trip.ownerId);
  const tripShares = (db.shares || []).filter(s => s && s.tripId === trip.id && s.status === "accepted");
  tripShares.forEach(s => {
    if (s.targetUserId && db.users[s.targetUserId]) {
      recipients.add(s.targetUserId);
    } else if (s.targetEmail) {
      const low = String(s.targetEmail).trim().toLowerCase();
      const found = Object.values(db.users || {}).find(u => u && String(u.email || "").toLowerCase() === low);
      if (found) recipients.add(found.id);
    }
  });
  if (excludeUserId) recipients.delete(excludeUserId);
  return [...recipients];
}

function getSharedTripRecipientIds(trip, excludeUserId) {
  if (!trip || !trip.id) return [];
  const tripShares = (db.shares || []).filter(s => s && s.tripId === trip.id && s.status !== "revoked");
  if (!tripShares.length) return [];
  const recipients = new Set();
  if (trip.ownerId && db.users[trip.ownerId]) recipients.add(trip.ownerId);
  tripShares.forEach(s => {
    if (s.targetUserId && db.users[s.targetUserId]) {
      recipients.add(s.targetUserId);
    } else if (s.targetEmail) {
      const low = String(s.targetEmail).trim().toLowerCase();
      const found = Object.values(db.users || {}).find(u => u && String(u.email || "").toLowerCase() === low);
      if (found) recipients.add(found.id);
    }
  });
  if (excludeUserId) recipients.delete(excludeUserId);
  return [...recipients];
}

function pushNotificationToUser(userId, payload) {
  if (!userId || !db.users[userId]) return null;
  if (!Array.isArray(db.notifications)) db.notifications = [];
  const now = Date.now();
  // Evitar spam duplicado em janela de 5 segundos
  const dup = db.notifications.find(n =>
    n && n.userId === userId &&
    n.kind === payload.kind &&
    n.actionKey === payload.actionKey &&
    n.projectId === payload.projectId &&
    n.entityId === payload.entityId &&
    (now - (n.createdAt || 0)) < 5000
  );
  if (dup) return dup;
  const notif = {
    id: `ntf_${crypto.randomBytes(8).toString("hex")}`,
    userId,
    kind: payload.kind || "share",
    actionKey: payload.actionKey || "updated",
    actorName: String(payload.actorName || "").slice(0, 80),
    actorId: payload.actorId || "",
    entityTitle: String(payload.entityTitle || "").slice(0, 140),
    projectId: payload.projectId || "",
    projectTitle: String(payload.projectTitle || "").slice(0, 140),
    targetMode: payload.targetMode || "professional",
    targetTab: payload.targetTab || "",
    entityType: payload.entityType || "",
    entityId: payload.entityId || "",
    section: payload.section || "",
    releaseId: payload.releaseId || "",
    version: payload.version || "",
    releaseDate: payload.releaseDate || "",
    titleKey: payload.titleKey || "",
    bodyKey: payload.bodyKey || "",
    readAt: null,
    createdAt: payload.createdAt || now
  };
  // v219 (M-13): contagem usada em {count} (lote de cartões, associações) — antes se perdia
  if (Number.isFinite(Number(payload.extraCount)) && payload.extraCount !== "" && payload.extraCount !== null) notif.extraCount = Math.max(0, Math.round(Number(payload.extraCount)));
  db.notifications.unshift(notif);
  if (db.notifications.length > 2000) db.notifications.length = 2000;
  // E4: avisa em tempo real as abas conectadas por SSE (depois que o save atual concluir)
  setImmediate(() => broadcastNotificationEvent(userId, { type: "notification", id: notif.id }));
  return notif;
}

/* ---------- E4: NOTIFICAÇÕES EM TEMPO REAL (Server-Sent Events) ---------- */
// userId → Set<ServerResponse>. O cliente recebe apenas um "ping" e busca /api/notifications.
const notificationStreams = new Map();
const SSE_MAX_STREAMS_PER_USER = 8;
const SSE_HEARTBEAT_MS = 25000;
function broadcastNotificationEvent(userId, data) {
  const set = notificationStreams.get(userId);
  if (!set || !set.size) return;
  const frame = `event: notify\ndata: ${JSON.stringify(data || {})}\n\n`;
  for (const res of set) {
    try { res.write(frame); } catch { set.delete(res); }
  }
}
function openNotificationStream(req, res, userId) {
  let set = notificationStreams.get(userId);
  if (!set) { set = new Set(); notificationStreams.set(userId, set); }
  if (set.size >= SSE_MAX_STREAMS_PER_USER) {
    const oldest = set.values().next().value;
    try { oldest.end(); } catch {}
    set.delete(oldest);
  }
  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-store, no-transform",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no"
  });
  res.write(`retry: 15000\nevent: ready\ndata: {}\n\n`);
  set.add(res);
  const hb = setInterval(() => { try { res.write(`: hb ${Date.now()}\n\n`); } catch {} }, SSE_HEARTBEAT_MS);
  if (typeof hb.unref === "function") hb.unref();
  const cleanup = () => {
    clearInterval(hb);
    set.delete(res);
    if (!set.size) notificationStreams.delete(userId);
  };
  req.on("close", cleanup);
  res.on("error", cleanup);
}

function ensureAppUpdateNotifications(userId) {
  if (!userId || !db.users[userId]) return false;
  if (!Array.isArray(db.notifications)) db.notifications = [];
  const existingRelIds = new Set(
    db.notifications
      .filter(n => n && n.userId === userId && n.kind === "update" && n.releaseId)
      .map(n => n.releaseId)
  );
  let added = false;
  // Inserir do mais antigo para o mais novo para que o mais recente fique no topo
  const list = APP_UPDATES.slice().reverse();
  const baseTs = Date.now() - list.length * 1000;
  list.forEach((rel, i) => {
    if (existingRelIds.has(rel.id)) return;
    pushNotificationToUser(userId, {
      kind: "update",
      actionKey: rel.id,
      releaseId: rel.id,
      version: rel.version,
      releaseDate: rel.date,
      titleKey: rel.titleKey,
      bodyKey: rel.bodyKey,
      createdAt: baseTs + i * 1000
    });
    added = true;
  });
  return added;
}

function diffAndNotifySharedTrip(trip, prevData, nextData, actorUser) {
  if (!trip || !actorUser) return;
  const recipients = getSharedTripRecipientIds(trip, actorUser.id);
  if (!recipients.length) return;

  const actorName = getUserDisplayName(actorUser) || "Colaborador";
  const mode = getTripMode(trip);
  const projectTitle = String(nextData?.title || trip.name || "Planejamento").trim();
  const events = [];

  const prevActs = Array.isArray(prevData?.activities) ? prevData.activities : [];
  const nextActs = Array.isArray(nextData?.activities) ? nextData.activities : [];
  const prevActMap = new Map(prevActs.map(a => [a.id, a]));
  const nextActMap = new Map(nextActs.map(a => [a.id, a]));

  // 1. Cartões criados / editados / excluídos
  for (const a of nextActs) {
    if (!a || !a.id) continue;
    const old = prevActMap.get(a.id);
    if (!old) {
      events.push({
        actionKey: "card_created",
        entityTitle: a.name || "Novo cartão",
        targetTab: mode === "professional" ? "pro-board" : "gantt",
        entityType: "card",
        entityId: a.id,
        section: ""
      });
      continue;
    }
    const oldChk = JSON.stringify(old.checklist || []);
    const newChk = JSON.stringify(a.checklist || []);
    if (oldChk !== newChk) {
      const added = (a.checklist?.length || 0) > (old.checklist?.length || 0);
      events.push({
        actionKey: added ? "card_checklist_added" : "card_checklist_updated",
        entityTitle: a.name || "Cartão",
        targetTab: mode === "professional" ? "pro-board" : "gantt",
        entityType: "card",
        entityId: a.id,
        section: "checklist"
      });
      continue;
    }
    const oldActLog = Array.isArray(old.actionsLog) ? old.actionsLog : [];
    const newActLog = Array.isArray(a.actionsLog) ? a.actionsLog : [];
    if (newActLog.length > oldActLog.length) {
      events.push({
        actionKey: "card_action_added",
        entityTitle: a.name || "Cartão",
        targetTab: mode === "professional" ? "pro-board" : "gantt",
        entityType: "card",
        entityId: a.id,
        section: "actionsLog"
      });
      continue;
    }
    if (String(old.meetUrl || "") !== String(a.meetUrl || "") && a.meetUrl) {
      events.push({
        actionKey: "card_meet_updated",
        entityTitle: a.name || "Cartão",
        targetTab: mode === "professional" ? "pro-board" : "gantt",
        entityType: "card",
        entityId: a.id,
        section: "meet"
      });
      continue;
    }
    const oldAtt = JSON.stringify(old.attachments || []) + JSON.stringify(old.links || []);
    const newAtt = JSON.stringify(a.attachments || []) + JSON.stringify(a.links || []);
    if (oldAtt !== newAtt) {
      events.push({
        actionKey: "card_attachment_updated",
        entityTitle: a.name || "Cartão",
        targetTab: mode === "professional" ? "pro-board" : "gantt",
        entityType: "card",
        entityId: a.id,
        section: "attachments"
      });
      continue;
    }
    if (old.columnId !== a.columnId && mode === "professional") {
      events.push({
        actionKey: "card_moved",
        entityTitle: a.name || "Cartão",
        targetTab: "pro-board",
        entityType: "card",
        entityId: a.id,
        section: ""
      });
      continue;
    }
    if ((Number(old.progress) || 0) < 100 && (Number(a.progress) || 0) >= 100) {
      events.push({
        actionKey: "card_completed",
        entityTitle: a.name || "Cartão",
        targetTab: mode === "professional" ? "pro-board" : "gantt",
        entityType: "card",
        entityId: a.id,
        section: ""
      });
      continue;
    }
    if (JSON.stringify(old) !== JSON.stringify(a)) {
      events.push({
        actionKey: "card_edited",
        entityTitle: a.name || "Cartão",
        targetTab: mode === "professional" ? "pro-board" : "gantt",
        entityType: "card",
        entityId: a.id,
        section: ""
      });
    }
  }
  for (const old of prevActs) {
    if (!old || !old.id) continue;
    if (!nextActMap.has(old.id)) {
      events.push({
        actionKey: "card_deleted",
        entityTitle: old.name || "Cartão",
        targetTab: mode === "professional" ? "pro-board" : "gantt",
        entityType: "card",
        entityId: old.id,
        section: ""
      });
    }
  }

  // 2. Atas de reunião
  const prevMins = Array.isArray(prevData?.minutes) ? prevData.minutes : [];
  const nextMins = Array.isArray(nextData?.minutes) ? nextData.minutes : [];
  const prevMinMap = new Map(prevMins.map(m => [m.id, m]));
  for (const m of nextMins) {
    if (!m || !m.id) continue;
    const old = prevMinMap.get(m.id);
    if (!old) {
      events.push({
        actionKey: "minute_created",
        entityTitle: m.title || "Ata de Reunião",
        targetTab: "pro-minutes",
        entityType: "minute",
        entityId: m.id,
        section: "minutes"
      });
    } else if (JSON.stringify(old) !== JSON.stringify(m)) {
      events.push({
        actionKey: "minute_edited",
        entityTitle: m.title || "Ata de Reunião",
        targetTab: "pro-minutes",
        entityType: "minute",
        entityId: m.id,
        section: "minutes"
      });
    }
  }

  // 3. Splitwise (Dividir Despesas)
  const prevSw = prevData?.splitwise || {};
  const nextSw = nextData?.splitwise || {};
  if (JSON.stringify(prevSw) !== JSON.stringify(nextSw)) {
    const prevExp = Array.isArray(prevSw.expenses) ? prevSw.expenses : [];
    const nextExp = Array.isArray(nextSw.expenses) ? nextSw.expenses : [];
    const prevSet = Array.isArray(prevSw.settlements) ? prevSw.settlements : [];
    const nextSet = Array.isArray(nextSw.settlements) ? nextSw.settlements : [];
    if (nextSet.length > prevSet.length) {
      events.push({
        actionKey: "splitwise_settled",
        entityTitle: projectTitle,
        targetTab: "splitwise",
        entityType: "splitwise",
        entityId: "",
        section: "splitwise"
      });
    } else if (nextExp.length > prevExp.length) {
      const addedExp = nextExp.find(e => !prevExp.some(pe => pe.id === e.id));
      events.push({
        actionKey: "splitwise_expense_added",
        entityTitle: addedExp?.description || projectTitle,
        targetTab: "splitwise",
        entityType: "splitwise",
        entityId: addedExp?.id || "",
        section: "splitwise"
      });
    } else {
      events.push({
        actionKey: "splitwise_updated",
        entityTitle: projectTitle,
        targetTab: "splitwise",
        entityType: "splitwise",
        entityId: "",
        section: "splitwise"
      });
    }
  }

  // 3b. Documentos Nativos Ricos (richDocs)
  const prevDocs = Array.isArray(prevData?.richDocs) ? prevData.richDocs : [];
  const nextDocs = Array.isArray(nextData?.richDocs) ? nextData.richDocs : [];
  const prevDocMap = new Map(prevDocs.filter(Boolean).map(d => [d.id, d]));
  nextDocs.filter(Boolean).forEach(nd => {
    const pd = prevDocMap.get(nd.id);
    if (!pd) {
      events.push({
        actionKey: "doc_created",
        entityTitle: nd.title || "Documento",
        targetTab: mode === "professional" ? "pro-docs" : "gantt",
        entityType: "doc",
        entityId: nd.id,
        section: "docs"
      });
    } else if (pd.title !== nd.title || pd.html !== nd.html) {
      events.push({
        actionKey: "doc_edited",
        entityTitle: nd.title || "Documento",
        targetTab: mode === "professional" ? "pro-docs" : "gantt",
        entityType: "doc",
        entityId: nd.id,
        section: "docs"
      });
    }
  });

  // 4. Configurações / Parâmetros / Listas / Tipos / Aparência
  if (!events.length) {
    const pickCfg = (d) => JSON.stringify({
      title: d?.title,
      params: d?.params,
      columns: d?.columns,
      customTypes: d?.customTypes,
      appearance: d?.appearance,
      menuOrder: d?.menuOrder
    });
    if (pickCfg(prevData) !== pickCfg(nextData)) {
      events.push({
        actionKey: "settings_updated",
        entityTitle: projectTitle,
        targetTab: mode === "professional" ? "pro-params" : "params",
        entityType: "settings",
        entityId: "",
        section: "settings"
      });
    }
  }

  // Limitar a 3 eventos mais relevantes por salvamento para não inundar o sininho.
  // v219 (M-13): edição em lote vira 2 avisos + 1 resumo com o total (antes os demais sumiam).
  let toSend = events.slice(0, 3);
  if (events.length > 3) {
    const cardEvents = events.filter(ev => ev.entityType === "card");
    toSend = events.slice(0, 2);
    toSend.push({
      actionKey: "cards_bulk_updated",
      entityTitle: projectTitle,
      extraCount: cardEvents.length || events.length,
      targetTab: mode === "professional" ? "pro-board" : "gantt",
      entityType: "project",
      entityId: "",
      section: "cards"
    });
  }
  toSend.forEach(ev => {
    recipients.forEach(uid => {
      pushNotificationToUser(uid, {
        kind: "share",
        actionKey: ev.actionKey,
        actorName,
        actorId: actorUser.id,
        entityTitle: ev.entityTitle,
        projectId: trip.id,
        projectTitle,
        targetMode: mode,
        targetTab: ev.targetTab,
        entityType: ev.entityType,
        entityId: ev.entityId,
        section: ev.section,
        ...(ev.extraCount !== undefined ? { extraCount: ev.extraCount } : {})
      });
    });
  });
}

function saveDbSync() {
  if (dbSaveTimer) {
    clearTimeout(dbSaveTimer);
    dbSaveTimer = null;
  }
  ensureDirs();
  dbVersion += 1;
  const targetVersion = dbVersion;
  storage.saveSync(db);
  dbWrittenVersion = Math.max(dbWrittenVersion, targetVersion);
  dbDirty = false;
}

function flushDbAsync() {
  dbSaveTimer = null;
  if (!dbDirty) return dbWriteInFlight;
  dbWriteInFlight = dbWriteInFlight.then(async () => {
    if (!dbDirty) return;
    ensureDirs();
    const snapVersion = dbVersion;
    if (snapVersion <= dbWrittenVersion) {
      dbDirty = false;
      return;
    }
    const written = await storage.saveAsync(db, () => snapVersion <= dbWrittenVersion);
    if (!written) return;
    dbWrittenVersion = Math.max(dbWrittenVersion, snapVersion);
    if (dbVersion <= dbWrittenVersion) {
      dbDirty = false;
    } else if (!dbSaveTimer) {
      dbSaveTimer = setTimeout(() => { flushDbAsync().catch(() => {}); }, 35);
      if (typeof dbSaveTimer.unref === "function") dbSaveTimer.unref();
    }
  }).catch(() => {
    // Fallback síncrono se escrita assíncrona falhar pontualmente
    try { saveDbSync(); } catch {}
  });
  return dbWriteInFlight;
}

function saveDb() {
  dbVersion += 1;
  dbDirty = true;
  if (dbSaveTimer) clearTimeout(dbSaveTimer);
  dbSaveTimer = setTimeout(() => { flushDbAsync().catch(() => {}); }, 35);
  if (typeof dbSaveTimer.unref === "function") dbSaveTimer.unref();
}

function fetchWithTimeout(url, options = {}, timeoutMs = 15000) {
  if (options && options.signal) return fetch(url, options);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(new Error(`Timeout após ${timeoutMs}ms`)), timeoutMs);
  if (typeof timer.unref === "function") timer.unref();
  return fetch(url, { ...options, signal: ctrl.signal }).finally(() => clearTimeout(timer));
}

function buildContentDisposition(disposition, fileName) {
  const mode = disposition === "attachment" ? "attachment" : "inline";
  const raw = String(fileName || "anexo").replace(/[\r\n]/g, " ").trim() || "anexo";
  const asciiFallback = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, "_")
    .replace(/["\\;]/g, "_");
  const encoded = encodeURIComponent(raw).replace(/['()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${mode}; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

/**
 * C1 — Decide como servir um anexo enviado por usuário/remetente externo.
 * Apenas tipos que o navegador não executa como documento ativo abrem inline;
 * todo o resto (HTML, SVG, XML, JS, desconhecidos) vira download opaco.
 */
const INLINE_SAFE_MIME = new Set([
  "application/pdf",
  "image/png", "image/jpeg", "image/jpg", "image/gif", "image/webp", "image/bmp", "image/avif", "image/heic",
  "text/plain", "text/csv",
  "audio/mpeg", "audio/mp3", "audio/wav", "audio/x-wav", "audio/webm", "audio/ogg", "audio/mp4", "audio/aac", "audio/x-m4a",
  "video/mp4", "video/webm", "video/ogg", "video/quicktime"
]);
function resolveSafeAttachmentServing(rawMime) {
  const mime = String(rawMime || "").split(";")[0].trim().toLowerCase();
  if (INLINE_SAFE_MIME.has(mime)) {
    const contentType = mime.startsWith("text/") ? `${mime}; charset=utf-8` : (mime === "image/jpg" ? "image/jpeg" : mime);
    return { inline: true, contentType };
  }
  return { inline: false, contentType: "application/octet-stream" };
}

/* v194: remoção definitiva de uma conta (viagens próprias, compartilhamentos, sessões, reset e assinatura).
   Usada pelo Super Admin (painel) e pelo próprio usuário (Meu Perfil). */
function purgeUserAccount(target, actor, ip) {
  const ownedTrips = Object.values(db.trips).filter(t => t.ownerId === target.id);
  for (const tr of ownedTrips) {
    // C4: anexos usados por cartões movidos para projetos de outros usuários são preservados
    deleteTripAttachmentsSafely(tr.id);
    db.shares = db.shares.filter(s => s.tripId !== tr.id);
    delete db.trips[tr.id];
  }
  db.shares = db.shares.filter(s => s.targetUserId !== target.id && s.targetEmail !== target.email);
  for (const [sid, s] of Object.entries(db.sessions || {})) {
    if (s.userId === target.id) delete db.sessions[sid];
  }
  for (const [rk, r] of Object.entries(db.passwordResets || {})) {
    if (r.userId === target.id) delete db.passwordResets[rk];
  }
  db.admins = (db.admins || []).filter(e => e !== target.email);
  auditLog(actor.self ? "user.account_delete" : "admin.user_delete", {
    userId: actor.id, email: actor.email, ip,
    detail: actor.self ? "Excluiu a própria conta" : `Excluiu ${target.email}`
  });
  delete db.users[target.id];
  if (db.billing?.accounts) delete db.billing.accounts[target.id];
  saveDb();
}

function hashPassword(password) {
  if (isPasswordTooLong(password)) throw new Error("Senha muito longa.");
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

/* v217 (A-03): teto de tamanho ANTES do scryptSync — senha de vários MB travaria o event loop. */
const MAX_PASSWORD_BYTES = 256;
function isPasswordTooLong(password) {
  return Buffer.byteLength(String(password ?? ""), "utf8") > MAX_PASSWORD_BYTES;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(":")) return false;
  if (typeof password !== "string" || isPasswordTooLong(password)) return false;
  const [salt, hex] = storedHash.split(":");
  const expected = Buffer.from(hex, "hex");
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function validateStrongPassword(password) {
  const pw = String(password || "");
  const checks = {
    length: pw.length >= 8,
    upper: /[A-ZÁÀÂÃÉÊÍÓÔÕÚÇ]/.test(pw),
    lower: /[a-záàâãéêíóôõúç]/.test(pw),
    number: /[0-9]/.test(pw),
    special: /[^A-Za-zÀ-ÿ0-9\s]/.test(pw)
  };
  if (isPasswordTooLong(pw)) {
    return { valid: false, checks, error: `Senha muito longa: use no máximo ${MAX_PASSWORD_BYTES} caracteres.` };
  }
  const missing = [];
  if (!checks.length) missing.push("mínimo 8 caracteres");
  if (!checks.upper) missing.push("1 letra maiúscula");
  if (!checks.lower) missing.push("1 letra minúscula");
  if (!checks.number) missing.push("1 número");
  if (!checks.special) missing.push("1 caractere especial (ex: !@#$%)");
  return {
    valid: missing.length === 0,
    checks,
    error: missing.length ? `Senha fraca: inclua ${missing.join(", ")}.` : ""
  };
}

function hashResetToken(rawToken) {
  return crypto.createHash("sha256").update(String(rawToken || "")).digest("hex");
}

function pruneExpiredResets() {
  const now = Date.now();
  let changed = false;
  for (const [k, rec] of Object.entries(db.passwordResets || {})) {
    if (!rec || rec.expiresAt <= now) {
      delete db.passwordResets[k];
      changed = true;
    }
  }
  if (changed) saveDb();
}

function maskEmail(email) {
  const s = String(email || "");
  const at = s.indexOf("@");
  if (at <= 1) return s;
  const local = s.slice(0, at);
  const dom = s.slice(at);
  return `${local[0]}${"*".repeat(Math.min(5, Math.max(2, local.length - 1)))}${dom}`;
}

function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie || "";
  raw.split(";").forEach(part => {
    const idx = part.indexOf("=");
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      // v220 (B-03): um cookie malformado ("%E0%A4%A") não derruba a requisição.
      try { out[k] = decodeURIComponent(v); } catch { out[k] = v; }
    }
  });
  return out;
}

function isTrustedProxyAddr(remoteAddr) {
  if (process.env.TRUST_PROXY === "0") return false;
  if (process.env.TRUST_PROXY === "1") return true;
  const r = String(remoteAddr || "").trim().toLowerCase();
  return r === "127.0.0.1" || r === "::1" || r === "::ffff:127.0.0.1";
}

function getClientIp(req) {
  const remote = req?.socket?.remoteAddress || "unknown";
  if (isTrustedProxyAddr(remote)) {
    // v141: o nginx grava o IP real em X-Real-IP ($remote_addr) e ACRESCENTA ao fim do
    // X-Forwarded-For. O primeiro item do X-Forwarded-For vem do visitante e pode ser forjado.
    const realIp = String(req?.headers?.["x-real-ip"] || "").trim();
    if (realIp && net.isIP(realIp)) return realIp;
    const hops = String(req?.headers?.["x-forwarded-for"] || "").split(",").map(s => s.trim()).filter(Boolean);
    const last = hops[hops.length - 1] || "";
    if (last && net.isIP(last)) return last;
  }
  return remote;
}

function validateSameOriginMutation(req) {
  const method = String(req.method || "GET").toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return true;
  const origin = String(req.headers.origin || "").trim();
  const referer = String(req.headers.referer || "").trim();
  // v220 (B-03): navegadores modernos dizem de onde veio a requisição. Um POST vindo de
  // outro site é recusado mesmo que Origin/Referer tenham sido omitidos.
  // Webhooks servidor-a-servidor (Stripe, WhatsApp, e-mail) não enviam este cabeçalho.
  const fetchSite = String(req.headers["sec-fetch-site"] || "").trim().toLowerCase();
  if (fetchSite === "cross-site") return false;
  if (!origin && !referer) return true;
  if (origin === "null") return false;

  // v220 (B-03): X-Forwarded-Host não entra mais na lista — o nginx já repassa o Host
  // real ($host) e o cabeçalho encaminhado poderia ser injetado pelo cliente.
  const allowedHosts = new Set();
  const directHost = String(req.headers.host || "").split(",")[0].trim().toLowerCase();
  if (directHost) allowedHosts.add(directHost);
  try {
    const baseHost = new URL(getAppBaseUrl(req)).host.toLowerCase();
    if (baseHost) allowedHosts.add(baseHost);
  } catch {}

  const candidate = origin || referer;
  try {
    const parsedHost = new URL(candidate).host.toLowerCase();
    return Boolean(parsedHost && allowedHosts.has(parsedHost));
  } catch {
    return false;
  }
}

function hashSessionToken(rawToken) {
  return crypto.createHash("sha256").update(String(rawToken || "")).digest("hex");
}

function createSession(userId, req, extra = null) {
  const token = crypto.randomBytes(48).toString("base64url");
  const sidHash = hashSessionToken(token);
  const now = Date.now();
  // Limpa sessões expiradas
  for (const [k, s] of Object.entries(db.sessions)) {
    if (!s || s.expiresAt < now) delete db.sessions[k];
  }
  db.sessions[sidHash] = {
    userId,
    createdAt: now,
    lastSeenAt: now,
    expiresAt: now + SESSION_TTL_MS,
    ip: getClientIp(req),
    userAgent: String(req?.headers?.["user-agent"] || "").slice(0, 140)
  };
  // v139: sessão "entrar como usuário" do Super Admin (curta, sem renovação, marcada com quem entrou)
  if (extra && extra.impersonatorId) {
    db.sessions[sidHash].impersonatorId = extra.impersonatorId;
    db.sessions[sidHash].expiresAt = now + (extra.ttlMs || 2 * 3600 * 1000);
  }
  saveDb();
  return token;
}

function revokeUserSessions(userId, keepSessionKey = null) {
  let count = 0;
  for (const [k, s] of Object.entries(db.sessions || {})) {
    if (s && s.userId === userId && k !== keepSessionKey) {
      delete db.sessions[k];
      count++;
    }
  }
  return count;
}

function setSessionCookie(req, res, token) {
  const isHttps = req.headers["x-forwarded-proto"] === "https" || process.env.FORCE_SECURE_COOKIE === "1";
  const parts = [
    `fp_sid=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`
  ];
  if (isHttps) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}

function clearSessionCookie(res) {
  res.setHeader("Set-Cookie", "fp_sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0");
}

function getAuthUser(req) {
  const cookies = parseCookies(req);
  const authHeader = req.headers.authorization || "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const sid = cookies.fp_sid || bearer;
  if (!sid) return null;
  const sidHash = hashSessionToken(sid);
  let sessKey = sidHash;
  let sess = db.sessions[sidHash];
  /* v217 (A-01): nunca aceitar o próprio hash SHA-256 (64 hex) como cookie
     ("pass-the-hash"). Só um token bruto legado (96 hex, gravado antes do hash)
     é aceito — e migrado na hora para a chave com hash. */
  if (!sess && /^[a-f0-9]{96}$/i.test(sid) && db.sessions[sid]) {
    sess = db.sessions[sid];
    delete db.sessions[sid];
    db.sessions[sidHash] = sess;
    saveDb();
  }
  const now = Date.now();
  if (!sess || sess.expiresAt < now) {
    if (sess) { delete db.sessions[sessKey]; saveDb(); }
    return null;
  }
  const user = db.users[sess.userId];
  if (!user) return null;
  // Sliding expiration: renova sessão ativa no máximo a cada 5 min sem I/O excessivo
  if (!sess.impersonatorId && now - (sess.lastSeenAt || sess.createdAt || 0) > 5 * 60 * 1000) {
    sess.lastSeenAt = now;
    sess.expiresAt = now + SESSION_TTL_MS;
    saveDb();
  }
  return { user, sid, sidKey: sessKey, impersonatorId: sess.impersonatorId || null };
}

/* ---------- RATE LIMITING & AUDIT LOGS ---------- */
const rateLimitBuckets = new Map();

function pruneRateLimits() {
  const now = Date.now();
  for (const [k, b] of rateLimitBuckets.entries()) {
    if (!b || b.resetAt <= now) rateLimitBuckets.delete(k);
  }
}

function checkRateLimit(bucketKey, maxHits, windowMs) {
  const now = Date.now();
  if (rateLimitBuckets.size > 500) pruneRateLimits();
  let rec = rateLimitBuckets.get(bucketKey);
  if (!rec || rec.resetAt <= now) {
    rec = { count: 0, resetAt: now + windowMs };
    rateLimitBuckets.set(bucketKey, rec);
  }
  if (rec.count >= maxHits) {
    const retryAfterSec = Math.max(1, Math.ceil((rec.resetAt - now) / 1000));
    return { allowed: false, retryAfterSec };
  }
  rec.count++;
  return { allowed: true, retryAfterSec: 0 };
}

/* v153: gerações de IA em andamento por usuário (libera quando a resposta termina). */
const aiInflight = new Set();
const AI_MAX_PER_MINUTE = Math.max(1, parseInt(process.env.AI_MAX_PER_MINUTE || "15", 10) || 15);

function clearRateLimit(bucketKey) {
  rateLimitBuckets.delete(bucketKey);
}

function auditLog(action, { userId = "", email = "", ip = "", detail = "", actorId = "", actorEmail = "", impersonatorId = "" } = {}) {
  try {
    if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
    const entry = {
      id: uid("aud_"),
      ts: Date.now(),
      action: String(action || "").slice(0, 64),
      /* v217: chamadas antigas passavam actorId/actorEmail (antes descartados) */
      userId: String(userId || actorId || "").slice(0, 64),
      email: String(email || actorEmail || "").slice(0, 120),
      ip: String(ip || "").slice(0, 64),
      detail: String(detail || "").slice(0, 240)
    };
    if (impersonatorId) entry.impersonatorId = String(impersonatorId).slice(0, 64);
    db.auditLogs.unshift(entry);
    if (db.auditLogs.length > 1000) db.auditLogs.length = 1000;
  } catch {}
}

const VALID_BR_DDDS = new Set([
  "11","12","13","14","15","16","17","18","19",
  "21","22","24","27","28","31","32","33","34","35","37","38",
  "41","42","43","44","45","46","47","48","49","51","53","54","55",
  "61","62","63","64","65","66","67","68","69","71","73","74","75","77","79",
  "81","82","83","84","85","86","87","88","89","91","92","93","94","95","96","97","98","99"
]);

function validateServerWhatsApp(dial, rawNumber) {
  const cleanDial = String(dial || "+55").trim();
  const dialDigits = cleanDial.replace(/\D/g, "");
  let local = String(rawNumber || "").replace(/\D/g, "");
  if (!dialDigits) return { valid: false, error: "DDI do país inválido." };
  if (cleanDial === "+55") {
    if (local.startsWith("0") && local.length === 12) local = local.slice(1);
    if (local.startsWith("55") && local.length === 13) local = local.slice(2);
    if (local.length !== 11 || !VALID_BR_DDDS.has(local.slice(0, 2)) || local[2] !== "9" || /^(\d)\1{8}$/.test(local.slice(2))) {
      return { valid: false, error: "WhatsApp Brasil inválido. Use DDD (2 dígitos) + 9 + 8 dígitos: (DD) 9XXXX-XXXX." };
    }
    return {
      valid: true,
      dial: "+55",
      localDigits: local,
      full: `+55 (${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`,
      e164Digits: `55${local}`
    };
  }
  if (local.length < 6 || local.length > 14) {
    return { valid: false, error: "Número internacional inválido (6 a 14 dígitos)." };
  }
  return { valid: true, dial: cleanDial, localDigits: local, full: `${cleanDial} ${local}`, e164Digits: `${dialDigits}${local}` };
}

function getGlobalConfig() {
  const sys = (db.systemSettings && typeof db.systemSettings === "object") ? db.systemSettings : {};
  const envClientId = (process.env.GOOGLE_CLIENT_ID || "").trim();
  const envDefaultClientId = process.env.DISABLE_DEFAULT_GOOGLE_CLIENT_ID === "1" ? "" : DEFAULT_GOOGLE_CLIENT_ID;
  const googleClientId = envClientId || String(sys.googleClientId || "").trim() || envDefaultClientId;
  const googleLoginClientId = GOOGLE_LOGIN_CLIENT_ID || String(sys.googleLoginClientId || "").trim();
  const googleClientSecret = GOOGLE_CLIENT_SECRET || decryptSecret(sys.googleClientSecretEnc);
  const geminiKey = ENV_GEMINI_KEY || decryptSecret(sys.geminiKeyEnc);
  // v158: chave reserva (outro projeto/conta Google) usada só se a principal for recusada
  const geminiKeyBackup = (process.env.GEMINI_API_KEY_BACKUP || "").trim() || decryptSecret(sys.geminiKeyBackupEnc);
  const gmapsKey = ENV_GMAPS_KEY || decryptSecret(sys.gmapsKeyEnc);
  const walletIssuerId = ENV_WALLET_ISSUER_ID || String(sys.walletIssuerId || "").trim();
  let envSaRaw = ENV_WALLET_SA_JSON;
  if (!envSaRaw && ENV_WALLET_SA_FILE && fs.existsSync(ENV_WALLET_SA_FILE)) {
    try { envSaRaw = fs.readFileSync(ENV_WALLET_SA_FILE, "utf8"); } catch {}
  }
  if (!envSaRaw && ENV_WALLET_CLIENT_EMAIL && ENV_WALLET_PRIVATE_KEY) {
    envSaRaw = JSON.stringify({ client_email: ENV_WALLET_CLIENT_EMAIL, private_key: ENV_WALLET_PRIVATE_KEY });
  }
  const walletSaJson = (envSaRaw || decryptSecret(sys.walletSaJsonEnc) || "").trim();

  const smtpHost = SMTP_HOST || String(sys.smtpHost || "").trim();
  const smtpPort = SMTP_HOST ? SMTP_PORT : (parseInt(sys.smtpPort || "587", 10) || 587);
  const smtpSecure = SMTP_HOST ? SMTP_SECURE : String(sys.smtpSecure || "").trim().toLowerCase();
  const smtpUser = SMTP_HOST ? SMTP_USER : String(sys.smtpUser || "").trim();
  const smtpPass = SMTP_HOST ? SMTP_PASS : decryptSecret(sys.smtpPassEnc);
  const rawEnvFrom = (process.env.SMTP_FROM || "").trim();
  const cleanEnvFrom = /@myplan\.app>?\s*$/i.test(rawEnvFrom) ? "" : rawEnvFrom;
  const rawVaultFrom = String(sys.smtpFrom || "").trim();
  const cleanVaultFrom = /@myplan\.app>?\s*$/i.test(rawVaultFrom) ? "" : rawVaultFrom;
  const defaultDomainFrom = `Ziza <no-reply@${INBOUND_EMAIL_DOMAIN}>`;
  const resendApiKey = RESEND_API_KEY || decryptSecret(sys.resendApiKeyEnc);
  const appBaseUrl = (APP_BASE_URL || String(sys.appBaseUrl || "").trim()).replace(/\/+$/, "");
  // v158: com o Resend ativo, o remetente padrão é o domínio principal (o mesmo verificado no Resend)
  let resendDefaultFrom = "";
  if (resendApiKey && !smtpUser) {
    let host = "";
    try { host = new URL(appBaseUrl || "https://zizaplan.com").hostname.replace(/^www\./, ""); } catch {}
    if (host && !/localhost|127\.0\.0\.1/.test(host)) resendDefaultFrom = `Ziza <no-reply@${host}>`;
  }
  const smtpFrom = cleanVaultFrom || cleanEnvFrom || (smtpUser ? `Ziza <${smtpUser}>` : (resendDefaultFrom || defaultDomainFrom));
  const stripeSecretKey = ENV_STRIPE_SECRET_KEY || decryptSecret(sys.stripeSecretKeyEnc);
  const stripeWebhookSecret = ENV_STRIPE_WEBHOOK_SECRET || decryptSecret(sys.stripeWebhookSecretEnc);

  return {
    stripeSecretKey,
    stripeWebhookSecret,
    googleClientId,
    googleLoginClientId,
    googleClientSecret,
    geminiKey,
    geminiKeyBackup,
    gmapsKey,
    walletIssuerId,
    walletSaJson,
    smtpHost,
    smtpPort,
    smtpSecure,
    smtpUser,
    smtpPass,
    smtpFrom,
    resendApiKey,
    appBaseUrl,
    sources: {
      googleClientId: envClientId ? "env" : (sys.googleClientId ? "vault" : (envDefaultClientId ? "default" : "none")),
      googleClientSecret: GOOGLE_CLIENT_SECRET ? "env" : (sys.googleClientSecretEnc ? "vault" : "none"),
      geminiKey: ENV_GEMINI_KEY ? "env" : (sys.geminiKeyEnc ? "vault" : "none"),
      gmapsKey: ENV_GMAPS_KEY ? "env" : (sys.gmapsKeyEnc ? "vault" : "none"),
      wallet: (ENV_WALLET_ISSUER_ID && envSaRaw) ? "env" : ((sys.walletIssuerId && sys.walletSaJsonEnc) ? "vault" : "none"),
      smtp: SMTP_HOST ? "env" : (sys.smtpHost ? "vault" : "none"),
      resend: RESEND_API_KEY ? "env" : (sys.resendApiKeyEnc ? "vault" : "none"),
      stripe: ENV_STRIPE_SECRET_KEY ? "env" : (sys.stripeSecretKeyEnc ? "vault" : "none")
    }
  };
}

function getServerGoogleClientId() {
  const sys = getGlobalConfig();
  /* v217 (A-02): nunca usar o Client ID gravado por um usuário comum como "aud" do login. */
  return sys.googleClientId ? String(sys.googleClientId).trim() : "";
}

function getEffectiveCredentials(user) {
  const integ = (user && user.integrations) || {};
  const sys = getGlobalConfig();
  const userGemini = decryptSecret(integ.geminiKeyEnc || integ.geminiKey);
  const userMaps = decryptSecret(integ.gmapsKeyEnc || integ.gmapsKey);
  const userWalletSa = decryptSecret(integ.walletSaJsonEnc || integ.walletSaJson);
  return {
    geminiKey: (userGemini || sys.geminiKey || "").trim(),
    gmapsKey: (userMaps || sys.gmapsKey || "").trim(),
    googleClientId: (integ.googleClientId || sys.googleClientId || "").trim(),
    walletIssuerId: (integ.walletIssuerId || sys.walletIssuerId || "").trim(),
    walletSaJson: (userWalletSa || sys.walletSaJson || "").trim()
  };
}

function parseGeminiMediaPart(m) {
  let raw = String(m?.dataBase64 || "").trim();
  const b64Idx = raw.indexOf("base64,");
  if (b64Idx !== -1) {
    raw = raw.slice(b64Idx + 7);
  } else {
    raw = raw.replace(/^data:.*?,/i, "");
  }
  raw = raw.replace(/\s+/g, "");
  let mime = String(m?.mimeType || "image/jpeg").split(";")[0].trim().toLowerCase();
  if (mime === "audio/x-m4a") mime = "audio/mp4";
  if (mime === "audio/wave" || mime === "audio/x-wav") mime = "audio/wav";
  if (!mime || !mime.includes("/")) mime = "application/octet-stream";
  return raw ? { inlineData: { mimeType: mime, data: raw } } : null;
}

function maskKeyHint(k) {
  const s = String(k || "").trim();
  if (!s) return "";
  if (s.length <= 10) return "••••";
  return `${s.slice(0, 6)}...${s.slice(-4)}`;
}

function isSuperAdminEmail(email) {
  return SUPER_ADMIN_EMAILS.has(String(email || "").trim().toLowerCase());
}

function isAdminUser(user) {
  if (!user) return false;
  const email = String(user.email || "").trim().toLowerCase();
  if (isSuperAdminEmail(email)) return true;
  if (!(Array.isArray(db.admins) && db.admins.includes(email))) return false;
  /* v217 (C-02): Admin Delegado só vale com e-mail confirmado (ou login Google). */
  return user.emailVerified !== false || Boolean(user.googleSub);
}

/* v220 (M-10 / LGPD): o Admin Delegado vê só o necessário para dar suporte. Documento,
   endereço, CEP, contato de emergência, WhatsApp e dicas de chaves de API saem mascarados;
   o Super Admin continua vendo tudo. */
function maskPiiText(val, keepEnd = 2) {
  const s = String(val ?? "").trim();
  if (!s) return "";
  if (s.length <= keepEnd + 1) return "•".repeat(Math.min(8, s.length));
  return `${"•".repeat(Math.min(8, s.length - keepEnd))}${keepEnd > 0 ? s.slice(-keepEnd) : ""}`;
}

function maskAdminUserSummary(summary) {
  const out = { ...summary, piiMasked: true };
  out.doc = maskPiiText(summary.doc);
  out.emergencyContact = summary.emergencyContact ? "••••" : "";
  out.cep = maskPiiText(summary.cep, 0);
  out.address = summary.address ? "••••" : "";
  out.whatsappNumber = maskPiiText(summary.whatsappNumber);
  out.whatsappFull = maskPiiText(summary.whatsappFull);
  out.integrations = {
    ...summary.integrations,
    geminiHint: "",
    gmapsHint: "",
    googleClientId: "",
    walletIssuerId: ""
  };
  return out;
}

function buildAdminUserSummary(u, opts) {
  if (opts && opts.viewerIsSuper === false) return maskAdminUserSummary(buildAdminUserSummary(u));
  const creds = getEffectiveCredentials(u);
  const ownTrips = Object.values(db.trips).filter(t => t.ownerId === u.id);
  const sharedToUser = db.shares.filter(s => s.status === "accepted" && (s.targetUserId === u.id || s.targetEmail === u.email));
  const sharesSent = db.shares.filter(s => s.ownerId === u.id && s.status !== "declined");
  const totalActivitiesCount = ownTrips.reduce((sum, t) => sum + (Array.isArray(t.data?.activities) ? t.data.activities.length : 0), 0);
  const attachmentsCount = ownTrips.reduce((sum, t) => sum + Object.values(db.attachments).filter(a => a.tripId === t.id).length, 0);
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    avatar: u.avatar || "",
    isSuperAdmin: isSuperAdminEmail(u.email),
    isAdmin: isAdminUser(u),
    isDemo: Boolean(u.isDemo),
    hasGoogle: Boolean(u.googleSub),
    hasPassword: Boolean(u.passwordHash),
    age: u.age ?? "",
    doc: u.doc || "",
    emergencyContact: u.emergencyContact || "",
    cep: u.cep || "",
    address: u.address || "",
    city: u.city || "",
    state: u.state || "",
    whatsappCountry: u.whatsappCountry || "+55",
    whatsappNumber: u.whatsappNumber || "",
    whatsappFull: u.whatsappFull || "",
    nickname: u.nickname || "",
    militaryRank: u.militaryRank || "",
    militaryWarName: u.militaryWarName || "",
    militaryOrg: u.militaryOrg || "",
    timezone: u.timezone || "",
    createdAt: u.createdAt || null,
    lastLoginAt: u.lastLoginAt || u.createdAt || null,
    ownTripsCount: ownTrips.length,
    sharedWithUserCount: sharedToUser.length,
    sharesSentCount: sharesSent.length,
    totalActivitiesCount,
    attachmentsCount,
    integrations: {
      hasGemini: Boolean(creds.geminiKey),
      geminiHint: maskKeyHint(creds.geminiKey),
      hasMaps: Boolean(creds.gmapsKey),
      gmapsHint: maskKeyHint(creds.gmapsKey),
      googleClientId: creds.googleClientId || "",
      hasWallet: Boolean(creds.walletIssuerId && creds.walletSaJson),
      walletIssuerId: creds.walletIssuerId || ""
    }
  };
}

function buildDemoTripData() {
  return {
    title: "Roteiro Sul & Litoral — Rodrigo",
    vehicle: {
      name: "Jeep Compass 1.3 Turbo 2024",
      powertrain: "Flex/Gasolina",
      evRange: 0,
      hevKmL: 12.8,
      bevKwhPer100: 0,
      fuelPrice: 6.39,
      tank: 60,
      kwhPerCharge: 0,
      kwhPrice: 0.92,
      battery: 0
    },
    params: {
      travelers: 2,
      stopIntervalHours: 4,
      stopDurationMin: 45,
      defaultCharges: 0,
      tollPass: "BR_SEM_PARAR",
      trafficAware: true,
      avoidTolls: false,
      avoidHighways: false,
      avoidFerries: false,
      lodgingPerNight: 320,
      lodgingNightsOverride: 10,
      dailyFoodPerPerson: 110,
      otherFixedBudget: 600,
      contingencyPct: 10,
      calendarReminderTime: "09:00"
    },
    scenarios: [
      { id: "s1", name: "Econômico (100 km/h)", kmL: 14.0 },
      { id: "s2", name: "Realista (110 km/h)", kmL: null },
      { id: "s3", name: "Rápido / Serra", kmL: 11.2 }
    ],
    activities: [
      { id: "demo_act_1", type: "Viagem", name: "Campinas ➔ São Paulo", from: "Campinas", to: "São Paulo", start: "2026-12-08", end: "2026-12-08", km: 96, drive: 85, stops: 0, stopTime: 0, toll: 24.4, charges: 0, extraCost: 0, includeRouteCost: true, notes: "Mesma data em São Paulo (08/12)!", attachments: [], tickets: [] },
      { id: "demo_act_2", type: "Viagem", name: "São Paulo ➔ Pirassununga", from: "São Paulo", to: "Pirassununga", start: "2026-12-09", end: "2026-12-09", km: 209, drive: 165, stops: 0, stopTime: 0, toll: 58, charges: 0, extraCost: 0, includeRouteCost: true, notes: "Encontro no interior de SP", attachments: [], tickets: [] },
      { id: "demo_act_3", type: "Evento", name: "Churrasco & Encontro Pirassununga", start: "2026-12-11", end: "2026-12-11", extraCost: 180, tickets: [{ label: "Rateio churrasco", qty: 2, unitPrice: 90 }], notes: "Datas em comum em Pirassununga", attachments: [] },
      { id: "demo_act_4", type: "Viagem", name: "Pirassununga ➔ Navegantes", from: "Pirassununga", to: "Navegantes", start: "2026-12-14", end: "2026-12-14", km: 785, drive: 590, stops: 2, stopTime: 90, toll: 99.5, charges: 0, extraCost: 0, includeRouteCost: true, notes: "Seguindo para SC", attachments: [], tickets: [] },
      { id: "demo_act_5", type: "Hospedagem", name: "Pousada Praia de Navegantes", start: "2026-12-21", end: "2026-12-23", extraCost: 1140, tickets: [{ label: "Diária casal", qty: 3, unitPrice: 380 }], notes: "Coincide com a chegada em Navegantes pré-Natal", attachments: [] },
      { id: "demo_act_6", type: "Passeio", name: "Beto Carrero World (Rodrigo)", start: "2027-01-04", end: "2027-01-04", extraCost: 340, tickets: [{ label: "Passaporte", qty: 2, unitPrice: 170 }], notes: "Mesmo passeio em Penha / Navegantes!", attachments: [] },
      { id: "demo_act_7", type: "Viagem", name: "Retorno Navegantes ➔ Campinas", from: "Navegantes", to: "Campinas", start: "2027-01-05", end: "2027-01-05", km: 720, drive: 540, stops: 1, stopTime: 45, toll: 88, charges: 0, extraCost: 0, includeRouteCost: true, notes: "Retorno para casa", attachments: [], tickets: [] }
    ],
    checklist: [
      { id: "demo_chk_1", cat: "Documentos", item: "CNH, CRLV digital e seguro em dia", prio: "Alta", status: "Concluído", notes: "" },
      { id: "demo_chk_2", cat: "Eventos", item: "Ingressos Beto Carrero 04/01", prio: "Alta", status: "Pendente", notes: "Combinar horário no parque" }
    ],
    finance: {
      savingsGoal: 400,
      dailyRecords: {
        "2026-12-08": {
          checkedPlanned: { "demo_act_1:fuel": { checked: true, actualAmount: 47.93 }, "demo_act_1:toll": { checked: true, actualAmount: 24.4 } },
          entries: [{ cat: "Alimentação", desc: "Almoço em SP", amount: 145 }],
          manualTotalOverride: false,
          spent: 217.33,
          note: "Trecho tranquilo pela Anhanguera"
        }
      }
    }
  };
}

function ensureAdminSeedDemoData(adminUser, forceRecreate = false) {
  if (!adminUser) return null;
  if (!forceRecreate && db.meta?.adelphiDemoSeeded) return null;

  const demoEmail = "rodrigo.simulado@feriaspro.demo";
  let demoUser = Object.values(db.users).find(u => u.email === demoEmail);
  const now = Date.now();
  if (!demoUser) {
    const demoId = uid("u_demo_");
    demoUser = {
      id: demoId,
      name: "Rodrigo Almeida (Simulado)",
      email: demoEmail,
      isDemo: true,
      passwordHash: hashPassword(crypto.randomBytes(16).toString("hex") + "Aa1!"),
      age: "36",
      doc: "",
      emergencyContact: "Camila Almeida (11) 98888-7777",
      cep: "13020-000",
      city: "Campinas",
      state: "SP",
      address: "Av. Brasil, 1450 (Usuário Fictício Demo)",
      whatsappCountry: "+55",
      whatsappNumber: "11987654321",
      whatsappFull: "+55 (11) 98765-4321",
      createdAt: now - 3600 * 1000,
      lastLoginAt: now - 600 * 1000
    };
    db.users[demoId] = demoUser;
  } else {
    demoUser.isDemo = true;
  }

  let demoTrip = Object.values(db.trips).find(t => t.ownerId === demoUser.id && t.isDemoTrip);
  if (!demoTrip || forceRecreate) {
    const tripId = demoTrip ? demoTrip.id : uid("t_demo_");
    demoTrip = {
      id: tripId,
      name: "Roteiro Sul & Litoral — Rodrigo",
      isDemoTrip: true,
      ownerId: demoUser.id,
      calToken: demoTrip?.calToken || crypto.randomBytes(18).toString("hex"),
      createdAt: now - 3000 * 1000,
      updatedAt: now,
      revision: (demoTrip?.revision || 0) + 1,
      gmapsKey: "",
      data: buildDemoTripData()
    };
    db.trips[tripId] = demoTrip;
  }

  const existingShare = db.shares.find(
    s => s.tripId === demoTrip.id && (s.targetUserId === adminUser.id || s.targetEmail === adminUser.email)
  );
  if (!existingShare) {
    db.shares.push({
      id: uid("sh_demo_"),
      tripId: demoTrip.id,
      ownerId: demoUser.id,
      targetEmail: adminUser.email,
      targetUserId: adminUser.id,
      role: "viewer",
      status: "accepted",
      createdAt: now - 1800 * 1000,
      respondedAt: now - 1200 * 1000
    });
  } else {
    existingShare.targetUserId = adminUser.id;
    existingShare.status = "accepted";
    existingShare.respondedAt = existingShare.respondedAt || now;
  }

  db.meta = db.meta || {};
  db.meta.adelphiDemoSeeded = true;
  saveDb();
  return { demoUserId: demoUser.id, demoTripId: demoTrip.id };
}

const ALLOWED_APPEARANCE_PALETTES = new Set([
  "default", "ocean", "emerald", "graphite", "amber", "indigo", "ruby", "neutral", "custom"
]);

function sanitizeLogoDataUrl(raw) {
  if (typeof raw !== "string") return "";
  const s = raw.trim();
  if (!s) return "";
  if (s.length > 360000) return "";
  const m = s.match(/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!m) return "";
  const mime = m[1].toLowerCase();
  const b64 = m[2].replace(/\s+/g, "");
  if (mime === "svg+xml") {
    try {
      const decoded = Buffer.from(b64, "base64").toString("utf8");
      if (/<script\b|javascript:|on[a-z]+\s*=|<foreignObject\b/i.test(decoded)) return "";
    } catch {
      return "";
    }
  }
  return `data:image/${mime};base64,${b64}`;
}

function sanitizeHexOpt(raw, fallback = "") {
  const s = typeof raw === "string" ? raw.trim() : String(fallback || "").trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toLowerCase() : "";
}

function sanitizeModeAppearance(raw, prev = {}) {
  const src = raw && typeof raw === "object" ? raw : {};
  const base = prev && typeof prev === "object" ? prev : {};
  const paletteRaw = typeof src.paletteId === "string" ? src.paletteId.trim().toLowerCase() : (base.paletteId || "default");
  const paletteId = ALLOWED_APPEARANCE_PALETTES.has(paletteRaw) ? paletteRaw : "default";
  const customPrimary = src.customPrimary !== undefined ? sanitizeHexOpt(src.customPrimary) : sanitizeHexOpt(base.customPrimary);
  const customAccent = src.customAccent !== undefined ? sanitizeHexOpt(src.customAccent) : sanitizeHexOpt(base.customAccent);
  const customBg = src.customBg !== undefined ? sanitizeHexOpt(src.customBg) : sanitizeHexOpt(base.customBg);
  const customCard = src.customCard !== undefined ? sanitizeHexOpt(src.customCard) : sanitizeHexOpt(base.customCard);
  const customSidebar = src.customSidebar !== undefined ? sanitizeHexOpt(src.customSidebar) : sanitizeHexOpt(base.customSidebar);
  const radRaw = typeof src.borderRadius === "string" ? src.borderRadius.trim().toLowerCase() : (base.borderRadius || "rounded");
  const borderRadius = ["sharp", "soft", "rounded"].includes(radRaw) ? radRaw : "rounded";
  const logoDataUrl = src.logoDataUrl !== undefined
    ? sanitizeLogoDataUrl(src.logoDataUrl)
    : sanitizeLogoDataUrl(base.logoDataUrl || "");
  const appNameRaw = src.appName !== undefined ? String(src.appName || "") : String(base.appName || "");
  const appName = appNameRaw.replace(/[\r\n\t]+/g, " ").trim().slice(0, 48);
  const densRaw = typeof src.density === "string" ? src.density.trim().toLowerCase() : (base.density || "comfortable");
  const density = densRaw === "compact" ? "compact" : "comfortable";
  const uiStyleRaw = typeof src.uiStyle === "string" ? src.uiStyle.trim().toLowerCase() : (base.uiStyle || "default");
  const ALLOWED_UI_STYLES = [
    "nova", "default", "organic-bento", "glassmorphism", "soft-tactile", "executive-precision", "editorial-swiss",
    "enigma", "remada", "nota", "nordic-mist", "mono-atelier"
  ];
  const uiStyle = ALLOWED_UI_STYLES.includes(uiStyleRaw) ? uiStyleRaw : "default";
  let menuOrder = Array.isArray(base.menuOrder) ? base.menuOrder : [];
  if (Array.isArray(src.menuOrder)) {
    menuOrder = [...new Set(src.menuOrder
      .map(x => String(x || "").trim().slice(0, 40))
      .filter(Boolean))].slice(0, 20);
  }
  return {
    paletteId, customPrimary, customAccent, customBg, customCard, customSidebar, borderRadius,
    logoDataUrl, appName, density, uiStyle, menuOrder
  };
}

function sanitizeLayoutPrefs(raw, prev = {}) {
  const src = raw && typeof raw === "object" ? raw : {};
  const base = prev && typeof prev === "object" ? prev : {};
  const posRaw = typeof src.navPos === "string" ? src.navPos.trim().toLowerCase() : (base.navPos || "left");
  const navPos = ["left", "right", "top"].includes(posRaw) ? posRaw : "left";
  const sidebarCollapsed = src.sidebarCollapsed !== undefined ? Boolean(src.sidebarCollapsed) : Boolean(base.sidebarCollapsed);
  const autoCollapseHeavy = src.autoCollapseHeavy !== undefined ? Boolean(src.autoCollapseHeavy) : Boolean(base.autoCollapseHeavy);
  // v118: barra superior (trilha + busca) no desktop — oculta por padrão
  const showTopBar = src.showTopBar !== undefined ? Boolean(src.showTopBar) : Boolean(base.showTopBar);
  return { navPos, sidebarCollapsed, autoCollapseHeavy, showTopBar };
}

function sanitizeDefaultFilters(raw, prev = {}) {
  const src = raw && typeof raw === "object" ? raw : {};
  const base = prev && typeof prev === "object" ? prev : {};
  const pickStr = (k, max = 80) => {
    const v = src[k] !== undefined ? src[k] : base[k];
    return typeof v === "string" ? v.trim().slice(0, max) : "";
  };
  return {
    search: pickStr("search", 100),
    type: pickStr("type", 60),
    assignee: pickStr("assignee", 80),
    prio: pickStr("prio", 30),
    done: pickStr("done", 30),
    status: pickStr("status", 30),
    tag: pickStr("tag", 60),
    dateFrom: /^\d{4}-\d{2}-\d{2}$/.test(pickStr("dateFrom", 10)) ? pickStr("dateFrom", 10) : "",
    dateTo: /^\d{4}-\d{2}-\d{2}$/.test(pickStr("dateTo", 10)) ? pickStr("dateTo", 10) : ""
  };
}

function sanitizeStartupPrefs(raw, prev = {}) {
  const src = raw && typeof raw === "object" ? raw : {};
  const base = prev && typeof prev === "object" ? prev : {};
  const defModeRaw = typeof src.defaultMode === "string" ? src.defaultMode.trim().toLowerCase() : (base.defaultMode || "last");
  const defaultMode = ["last", "personal", "professional"].includes(defModeRaw) ? defModeRaw : "last";
  const pickView = (val, fallback, allowed) => {
    const v = val !== undefined ? String(val || "").trim() : String(fallback || "").trim();
    return allowed.includes(v) ? v : "";
  };
  const personalView = pickView(src.personalView, base.personalView, ["", "gantt", "personal-map", "dashboard", "finance", "splitwise", "personal-board", "table", "checklist"]);
  const proView = pickView(src.proView, base.proView, ["", "pro-board", "pro-gantt", "pro-map", "pro-travels", "pro-control", "pro-docs", "pro-dashboard", "pro-finance", "pro-table", "pro-checklist"]);
  const proTlRaw = typeof src.proTimelineMode === "string" ? src.proTimelineMode.trim() : (base.proTimelineMode || "gantt");
  const proTimelineMode = ["gantt", "timeline", "annual"].includes(proTlRaw) ? proTlRaw : "gantt";
  const proGrpRaw = typeof src.proTimelineGroup === "string" ? src.proTimelineGroup.trim() : (base.proTimelineGroup || "none");
  const proTimelineGroup = ["none", "column", "type"].includes(proGrpRaw) ? proGrpRaw : "none";
  const proTimelineUnified = src.proTimelineUnified !== undefined ? Boolean(src.proTimelineUnified) : Boolean(base.proTimelineUnified);
  const persTlRaw = typeof src.personalTimelineMode === "string" ? src.personalTimelineMode.trim() : (base.personalTimelineMode || "gantt");
  const personalTimelineMode = ["gantt", "timeline", "annual"].includes(persTlRaw) ? persTlRaw : "gantt";
  const personalTimelineUnified = src.personalTimelineUnified !== undefined ? Boolean(src.personalTimelineUnified) : Boolean(base.personalTimelineUnified);
  const dfSrc = src.defaultFilters && typeof src.defaultFilters === "object" ? src.defaultFilters : {};
  const dfBase = base.defaultFilters && typeof base.defaultFilters === "object" ? base.defaultFilters : {};
  return {
    defaultMode,
    personalView,
    proView,
    proTimelineMode,
    proTimelineGroup,
    proTimelineUnified,
    personalTimelineMode,
    personalTimelineUnified,
    defaultFilters: {
      personal: sanitizeDefaultFilters(dfSrc.personal, dfBase.personal),
      professional: sanitizeDefaultFilters(dfSrc.professional, dfBase.professional)
    }
  };
}

function sanitizeFilterSyncPrefs(raw, prev = {}) {
  const src = raw && typeof raw === "object" ? raw : {};
  const base = prev && typeof prev === "object" ? prev : {};
  return {
    personal: src.personal !== undefined ? Boolean(src.personal) : (base.personal !== undefined ? Boolean(base.personal) : true),
    professional: src.professional !== undefined ? Boolean(src.professional) : (base.professional !== undefined ? Boolean(base.professional) : true)
  };
}

// v138: visual "Nova" — marca a migração única e guarda o estilo/paleta
// anteriores de cada modo para o botão "Voltar ao visual anterior".
function sanitizePreNovaPrefs(raw, prev) {
  const src = raw && typeof raw === "object" ? raw : (prev && typeof prev === "object" ? prev : null);
  if (!src) return null;
  const pick = v => {
    const o = v && typeof v === "object" ? v : {};
    const st = typeof o.uiStyle === "string" ? o.uiStyle.trim().toLowerCase().slice(0, 40) : "default";
    const pal = typeof o.paletteId === "string" ? o.paletteId.trim().slice(0, 40) : "default";
    return { uiStyle: /^[a-z0-9-]+$/.test(st) ? st : "default", paletteId: /^[A-Za-z0-9_-]+$/.test(pal) ? pal : "default" };
  };
  return { personal: pick(src.personal), professional: pick(src.professional) };
}

function sanitizeAppearancePrefs(raw, prev = {}) {
  const src = raw && typeof raw === "object" ? raw : {};
  const base = prev && typeof prev === "object" ? prev : {};
  return {
    personal: sanitizeModeAppearance(src.personal, base.personal),
    professional: sanitizeModeAppearance(src.professional, base.professional),
    layout: sanitizeLayoutPrefs(src.layout, base.layout),
    startup: sanitizeStartupPrefs(src.startup, base.startup),
    filterSync: sanitizeFilterSyncPrefs(src.filterSync, base.filterSync),
    novaV1: src.novaV1 !== undefined ? src.novaV1 === true : base.novaV1 === true,
    preNova: sanitizePreNovaPrefs(src.preNova, base.preNova)
  };
}

const AI_LOCALE_LABELS = {
  "pt-BR": "Portuguese (Brazil / pt-BR — Português do Brasil)",
  "en-US": "English (US / en-US)",
  "es":    "Spanish (es — Español)",
  "fr":    "French (fr — Français)",
  "it":    "Italian (it — Italiano)",
  "de":    "German (de — Deutsch)",
  "zh-CN": "Simplified Chinese (zh-CN — 中文 (简体))"
};

function normalizeServerLocale(raw) {
  const s = String(raw || "").trim().toLowerCase().replace(/_/g, "-");
  if (!s) return "";
  if (s === "pt" || s.startsWith("pt-")) return "pt-BR";
  if (s === "en" || s.startsWith("en-")) return "en-US";
  if (s === "es" || s.startsWith("es-")) return "es";
  if (s === "fr" || s.startsWith("fr-")) return "fr";
  if (s === "it" || s.startsWith("it-")) return "it";
  if (s === "de" || s.startsWith("de-")) return "de";
  if (s === "zh" || s.startsWith("zh-")) return "zh-CN";
  return "";
}

function sanitizeI18nPrefs(raw, prev = {}) {
  const src = raw && typeof raw === "object" ? raw : {};
  const base = prev && typeof prev === "object" ? prev : {};
  const lang = src.lang !== undefined
    ? (normalizeServerLocale(src.lang) || "")
    : (normalizeServerLocale(base.lang) || "");
  const fdRaw = src.firstDayOfWeek !== undefined ? String(src.firstDayOfWeek) : String(base.firstDayOfWeek || "auto");
  const firstDayOfWeek = (fdRaw === "0" || fdRaw === "1" || fdRaw === "auto") ? fdRaw : "auto";
  const militaryProfile = typeof src.militaryProfile === "boolean"
    ? src.militaryProfile
    : (typeof base.militaryProfile === "boolean" ? base.militaryProfile : true);
  return { lang, firstDayOfWeek, militaryProfile };
}

function resolveRequestLang(req, body, user) {
  return normalizeServerLocale(body?.lang)
    || normalizeServerLocale(body?.language)
    || normalizeServerLocale(req?.headers?.["x-myplan-lang"])
    || normalizeServerLocale(user?.i18n?.lang)
    || "en-US";
}

function withAiLanguageDirective(sysPrompt, langCode) {
  const clean = normalizeServerLocale(langCode) || "en-US";
  const label = AI_LOCALE_LABELS[clean] || AI_LOCALE_LABELS["en-US"];
  return `${sysPrompt}\n\nCRITICAL OUTPUT LANGUAGE REQUIREMENT:\n- Target language: ${label}.\n- You MUST write ALL human-readable output text (titles, headlines, summaries, narratives, notes, checklist items, section headers, slide text, and warnings) strictly in ${label}, regardless of the prompt language.\n- Keep JSON property names and fixed schema enum values exactly as defined above.`;
}

function isPrivateOrReservedIp(ip) {
  const clean = String(ip || "").trim().toLowerCase();
  if (!clean) return true;
  if (clean.startsWith("::ffff:")) return isPrivateOrReservedIp(clean.slice(7));
  if (net.isIPv4(clean)) {
    const parts = clean.split(".").map(Number);
    if (parts.length !== 4 || parts.some(n => Number.isNaN(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(clean)) {
    // v218 (A-10): IPv4 embutido em IPv6 (::ffff:7f00:1, ::7f00:1, 64:ff9b::/96, 2002::/16)
    const h = Spf.expandIpv6(clean);
    if (h) {
      const v4 = (hi, lo) => `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
      const zeros5 = h.slice(0, 5).every(x => x === 0);
      if (zeros5 && h[5] === 0xffff) return isPrivateOrReservedIp(v4(h[6], h[7]));
      if (zeros5 && h[5] === 0 && !(h[6] === 0 && h[7] <= 1)) return isPrivateOrReservedIp(v4(h[6], h[7]));
      if (h[0] === 0x64 && h[1] === 0xff9b && h.slice(2, 6).every(x => x === 0)) return isPrivateOrReservedIp(v4(h[6], h[7]));
      if (h[0] === 0x2002) return isPrivateOrReservedIp(v4(h[1], h[2]));
    }
    if (clean === "::1" || clean === "::" || clean.startsWith("fe80:") || clean.startsWith("fc") || clean.startsWith("fd") || clean.startsWith("ff")) {
      return true;
    }
    return false;
  }
  return true;
}

async function assertSafePublicUrl(rawUrl) {
  let u;
  try {
    u = new URL(String(rawUrl || "").trim());
  } catch {
    throw new Error("URL de imagem inválida.");
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") {
    throw new Error("Apenas URLs http:// ou https:// são permitidas.");
  }
  const host = u.hostname.toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new Error("Host não permitido.");
  }
  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) throw new Error("Endereço IP privado/local não permitido.");
    return u;
  }
  let records;
  try {
    records = await dns.lookup(host, { all: true });
  } catch {
    throw new Error("Não foi possível resolver o domínio da imagem.");
  }
  if (!Array.isArray(records) || !records.length) throw new Error("Domínio sem endereço válido.");
  for (const r of records) {
    if (isPrivateOrReservedIp(r.address)) throw new Error("Destino aponta para rede privada/bloqueada.");
  }
  return u;
}

function sniffImageMime(buf, headerMime = "") {
  const h = String(headerMime || "").split(";")[0].trim().toLowerCase();
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length >= 12 && buf.slice(0, 4).toString("ascii") === "RIFF" && buf.slice(8, 12).toString("ascii") === "WEBP") return "image/webp";
  const headTxt = buf.slice(0, 512).toString("utf8").trim();
  if (/^(<\?xml[^>]*>\s*)?<svg[\s>]/i.test(headTxt) || h === "image/svg+xml") return "image/svg+xml";
  if (["image/png", "image/jpeg", "image/jpg", "image/webp"].includes(h)) return h === "image/jpg" ? "image/jpeg" : h;
  return "";
}

function getUserDisplayName(u) {
  if (!u) return "";
  // Conta unificada: o apelido vale para todo o grupo de contas vinculadas.
  try {
    const label = identity().displayNameOf(u);
    if (label) return label;
  } catch {}
  return String(u.nickname || "").trim() || String(u.name || u.email || "").trim();
}

/**
 * Rótulo de exibição de um responsável (nome, apelido ou e-mail):
 * apelido do grupo || apelido || nome completo || e-mail.
 * Nunca devolve o e-mail cru quando existe apelido em qualquer conta do grupo.
 */
function resolveDisplayName(assigneeOrEmail) {
  const raw = String(assigneeOrEmail == null ? "" : assigneeOrEmail).trim();
  if (!raw) return "";
  if (raw.includes("@")) {
    try { return identity().displayNameForEmail(raw) || raw; } catch { return raw; }
  }
  const found = Object.values(db.users || {}).find(u => u && (
    IdentityResolver.normalizeText(u.name) === IdentityResolver.normalizeText(raw)
    || IdentityResolver.normalizeText(u.nickname) === IdentityResolver.normalizeText(raw)
  ));
  return found ? getUserDisplayName(found) : raw;
}

function getUserVerifiedEmails(u) {
  if (!u) return [];
  const out = new Set();
  const pri = String(u.email || "").trim().toLowerCase();
  if (pri) out.add(pri);
  if (Array.isArray(u.secondaryEmails)) {
    u.secondaryEmails.forEach(item => {
      if (item && item.verified && item.email) {
        const em = String(item.email).trim().toLowerCase();
        if (em) out.add(em);
      }
    });
  }
  return [...out];
}

function findUserByAnyEmail(email) {
  const low = String(email || "").trim().toLowerCase();
  if (!low) return null;
  const users = Object.values(db.users || {});
  const direct = users.find(u => u && String(u.email || "").trim().toLowerCase() === low);
  if (direct) return direct;
  return users.find(u => u && Array.isArray(u.secondaryEmails) && u.secondaryEmails.some(se => se && se.verified && String(se.email || "").trim().toLowerCase() === low)) || null;
}

/**
 * v217 (C-04): devolve SOMENTE os vínculos globais que alcançam (direta ou
 * transitivamente) as pessoas daquele projeto — dono, convidados e, se
 * informado, o próprio usuário. Antes o parâmetro `trip` era ignorado e o JSON
 * de qualquer projeto carregava os e-mails secundários de todos os clientes.
 */
function getAllGlobalAssociationsForTrip(trip, extraUser = null) {
  const all = collectAllGlobalAssociations();
  const ids = new Set();
  const emails = new Set();
  const addUser = u => {
    if (!u) return;
    if (u.id) ids.add(String(u.id));
    getUserVerifiedEmails(u).forEach(e => emails.add(e));
  };
  if (trip) {
    addUser(db.users[trip.ownerId]);
    (db.shares || []).forEach(s => {
      if (!s || s.tripId !== trip.id || s.status === "declined" || s.status === "revoked") return;
      if (s.targetUserId) addUser(db.users[s.targetUserId]);
      const em = String(s.targetEmail || "").trim().toLowerCase();
      if (em) {
        emails.add(em);
        addUser(findUserByAnyEmail(em));
      }
    });
  }
  addUser(extraUser);
  if (!ids.size && !emails.size) return [];
  const out = [];
  const taken = new Set();
  for (let guard = 0, grew = true; grew && guard < 12; guard++) {
    grew = false;
    all.forEach((a, idx) => {
      if (taken.has(idx) || !a) return;
      const pId = String(a.primaryUserId || ""), lId = String(a.linkedUserIdOrLocalId || "");
      const pEm = String(a.primaryEmail || "").trim().toLowerCase(), lEm = String(a.linkedEmail || "").trim().toLowerCase();
      const hit = (pId && ids.has(pId)) || (lId && ids.has(lId)) || (pEm && emails.has(pEm)) || (lEm && emails.has(lEm));
      if (!hit) return;
      taken.add(idx);
      out.push(a);
      grew = true;
      [pId, lId].forEach(v => { if (v && !v.includes("@")) { ids.add(v); addUser(db.users[v]); } });
      [pEm, lEm, lId.includes("@") ? lId.toLowerCase() : ""].forEach(v => { if (v) emails.add(v); });
    });
  }
  return out;
}

function collectAllGlobalAssociations() {
  const globalList = Array.isArray(db.userAssociations) ? db.userAssociations : [];
  const secLinks = [];
  Object.values(db.users || {}).forEach(u => {
    if (!u || !Array.isArray(u.secondaryEmails)) return;
    u.secondaryEmails.forEach(se => {
      if (!se || !se.verified || !se.email) return;
      const secEmail = String(se.email).trim().toLowerCase();
      const otherU = Object.values(db.users || {}).find(x => x && x.id !== u.id && String(x.email || "").trim().toLowerCase() === secEmail);
      secLinks.push({
        id: `sec_${u.id}_${secEmail}`,
        scope: "global",
        projectId: "",
        primaryUserId: u.id,
        primaryEmail: u.email,
        primaryName: getUserDisplayName(u),
        linkedUserIdOrLocalId: otherU ? otherU.id : secEmail,
        linkedEmail: secEmail,
        linkedName: otherU ? getUserDisplayName(otherU) : secEmail,
        linkedType: "account",
        createdBy: u.id,
        createdAt: se.verifiedAt || se.addedAt || Date.now(),
        isSecondaryEmailLink: true
      });
    });
  });
  return [...globalList, ...secLinks];
}

function getLinkedUserIdentitySet(user, trip = null) {
  const userIds = new Set();
  const emails = new Set();
  if (!user) return { userIds, emails };
  userIds.add(user.id);
  getUserVerifiedEmails(user).forEach(e => emails.add(e));

  const assocs = [
    ...getAllGlobalAssociationsForTrip(trip, user),
    ...(Array.isArray(trip?.data?.userAssociations) ? trip.data.userAssociations : [])
  ];

  // Expandir transitivamente todos os IDs e e-mails que pertencem à mesma identidade
  let expanded = true;
  let guard = 0;
  while (expanded && guard < 12) {
    expanded = false;
    guard++;
    assocs.forEach(a => {
      if (!a || a.linkedType !== "account") return;
      const pId = String(a.primaryUserId || "");
      const pEm = String(a.primaryEmail || "").trim().toLowerCase();
      const lId = String(a.linkedUserIdOrLocalId || "");
      const lEm = String(a.linkedEmail || "").trim().toLowerCase();
      const matchesPrimary = (pId && userIds.has(pId)) || (pEm && emails.has(pEm));
      const matchesLinked = (lId && userIds.has(lId)) || (lEm && emails.has(lEm));
      if (matchesPrimary || matchesLinked) {
        if (pId && !userIds.has(pId)) { userIds.add(pId); expanded = true; }
        if (pEm && !emails.has(pEm)) { emails.add(pEm); expanded = true; }
        if (lId && db.users[lId] && !userIds.has(lId)) { userIds.add(lId); expanded = true; }
        if (lEm && !emails.has(lEm)) { emails.add(lEm); expanded = true; }
      }
    });
  }
  return { userIds, emails };
}

function getTripParticipants(trip) {
  if (!trip) return [];
  const seen = new Set();
  const out = [];
  const pushUser = (u, role, status = "accepted", fallbackEmail = "") => {
    const emailLow = String(u?.email || fallbackEmail || "").trim().toLowerCase();
    const key = u?.id || emailLow;
    if (!key || seen.has(key)) return;
    seen.add(key);
    const fullName = String(u?.name || fallbackEmail || "Usuário").trim();
    const nickname = String(u?.nickname || "").trim();
    // v140: apelido do projeto (dono) > apelido do usuário > parte do e-mail antes do @
    const projectNickname = getProjectNickname(trip, u, fallbackEmail);
    const displayName = getTripMemberLabel(trip, u, fallbackEmail);
    const secondaryEmails = Array.isArray(u?.secondaryEmails)
      ? u.secondaryEmails.filter(se => se && se.verified && se.email).map(se => String(se.email).trim().toLowerCase())
      : [];
    const labelEntry = (trip.memberLabels && typeof trip.memberLabels === "object") ? trip.memberLabels[key] : null;
    const aliases = Array.isArray(labelEntry?.former)
      ? labelEntry.former.filter(x => IdentityResolver.normalizeText(x) !== IdentityResolver.normalizeText(displayName))
      : [];
    out.push({
      userId: u?.id || "",
      email: u?.email || fallbackEmail || "",
      name: fullName,
      nickname,
      projectNickname,
      displayName,
      aliases,
      role,
      status,
      secondaryEmails
    });
  };
  const owner = db.users[trip.ownerId];
  if (owner) pushUser(owner, "owner", "accepted");
  (db.shares || []).forEach(s => {
    if (!s || s.tripId !== trip.id || s.status === "declined" || s.status === "revoked") return;
    let targetU = s.targetUserId ? db.users[s.targetUserId] : null;
    if (!targetU && s.targetEmail) {
      targetU = findUserByAnyEmail(s.targetEmail);
    }
    pushUser(targetU, s.role || "editor", s.status || "pending", s.targetEmail || "");
  });
  return out;
}

/* ---------- v140: apelidos por projeto e unificação de pessoas ---------- */
function memberNicknameKeys(u, fallbackEmail = "") {
  const keys = [];
  if (u?.id) keys.push(String(u.id));
  (u ? Identity.userEmails(u) : []).forEach(em => keys.push(em));
  const fb = String(fallbackEmail || "").trim().toLowerCase();
  if (fb && !keys.includes(fb)) keys.push(fb);
  return keys;
}

/** Apelido que o dono do projeto definiu para esta pessoa neste projeto. */
function getProjectNickname(trip, u, fallbackEmail = "") {
  const map = (trip && trip.memberNicknames && typeof trip.memberNicknames === "object") ? trip.memberNicknames : null;
  if (!map) return "";
  for (const k of memberNicknameKeys(u, fallbackEmail)) {
    const entry = map[k];
    const nick = String((entry && typeof entry === "object") ? entry.nickname : entry || "").trim();
    if (nick) return nick;
  }
  return "";
}

/** Rótulo único da pessoa no projeto (nunca o e-mail completo). */
function getTripMemberLabel(trip, u, fallbackEmail = "") {
  const projectNick = getProjectNickname(trip, u, fallbackEmail);
  if (projectNick) return projectNick;
  if (u) return getUserDisplayName(u);
  return IdentityResolver.resolveMemberLabel({ email: fallbackEmail });
}

/**
 * Associações que valem para o projeto: as do próprio projeto + as de
 * responsáveis avulsos criadas pelo mesmo dono em outros projetos dele
 * (a mesma pessoa é a mesma em todo o app). primaryName sempre atualizado
 * para o rótulo atual do usuário principal.
 */
function getEffectiveTripAssociations(trip, participants) {
  const own = Array.isArray(trip?.data?.userAssociations) ? trip.data.userAssociations : [];
  const fromOwner = [];
  if (trip?.ownerId) {
    Object.values(db.trips || {}).forEach(t => {
      if (!t || t.id === trip.id || t.ownerId !== trip.ownerId) return;
      (Array.isArray(t.data?.userAssociations) ? t.data.userAssociations : []).forEach(a => {
        if (a && a.linkedType === "local_responsible") fromOwner.push(a);
      });
    });
  }
  const parts = participants || getTripParticipants(trip);
  return [...fromOwner, ...own].map(a => {
    if (!a) return a;
    const pid = String(a.primaryUserId || "");
    const pem = String(a.primaryEmail || "").trim().toLowerCase();
    const p = parts.find(x => (pid && x.userId === pid) || (pem && String(x.email || "").toLowerCase() === pem));
    let label = p ? p.displayName : "";
    if (!label) {
      const u = (pid && db.users[pid]) || (pem ? findUserByAnyEmail(pem) : null);
      if (u) label = getTripMemberLabel(trip, u);
    }
    if (!label || label === a.primaryName) return a;
    return { ...a, primaryName: label, formerPrimaryNames: [a.primaryName].filter(Boolean) };
  });
}

/**
 * Aplica a unificação no projeto: guarda o histórico de rótulos de cada
 * pessoa (para que um apelido antigo continue apontando para ela) e reescreve
 * os dados para que cada pessoa apareça uma única vez, pelo rótulo atual.
 * @returns true se os dados ou o histórico mudaram
 */
function canonicalizeTrip(trip) {
  if (!trip || !trip.data || typeof trip.data !== "object") return false;
  let dirty = false;
  try {
    const participants = getTripParticipants(trip);
    if (!trip.memberLabels || typeof trip.memberLabels !== "object") trip.memberLabels = {};
    participants.forEach(p => {
      const key = p.userId || String(p.email || "").toLowerCase();
      if (!key) return;
      const entry = trip.memberLabels[key] || { label: "", former: [] };
      if (!Array.isArray(entry.former)) entry.former = [];
      const prev = String(entry.label || "").trim();
      if (prev && prev !== p.displayName) {
        const norm = IdentityResolver.normalizeText(prev);
        if (!entry.former.some(x => IdentityResolver.normalizeText(x) === norm)) entry.former.push(prev);
        entry.former = entry.former.slice(-12);
        dirty = true;
      }
      if (entry.label !== p.displayName) { entry.label = p.displayName; dirty = true; }
      trip.memberLabels[key] = entry;
    });
    const fresh = getTripParticipants(trip);
    const r = IdentityResolver.canonicalizeTripIdentities(trip.data, {
      participants: fresh,
      associations: getEffectiveTripAssociations(trip, fresh)
    });
    if (r.changed) dirty = true;
  } catch (err) {
    console.warn("canonicalizeTrip:", err?.message || err);
  }
  return dirty;
}

/** Reaplica a unificação em todos os projetos de um dono (após associar/renomear). */
function canonicalizeTripsOfOwner(ownerId) {
  let n = 0;
  Object.values(db.trips || {}).forEach(t => {
    if (t && t.ownerId === ownerId && canonicalizeTrip(t)) {
      t.revision = (t.revision || 1) + 1;
      t.updatedAt = Date.now();
      n++;
    }
  });
  return n;
}

/** Reaplica a unificação em todos os projetos em que o usuário participa. */
function canonicalizeTripsOfUser(u) {
  if (!u) return 0;
  const emails = new Set(Identity.userEmails(u));
  const tripIds = new Set();
  Object.values(db.trips || {}).forEach(t => { if (t && t.ownerId === u.id) tripIds.add(t.id); });
  (db.shares || []).forEach(s => {
    if (s && (s.targetUserId === u.id || emails.has(String(s.targetEmail || "").toLowerCase()))) tripIds.add(s.tripId);
  });
  let n = 0;
  tripIds.forEach(id => {
    const t = db.trips[id];
    if (t && canonicalizeTrip(t)) {
      t.revision = (t.revision || 1) + 1;
      t.updatedAt = Date.now();
      n++;
    }
  });
  return n;
}

function canManageTripAssociations(trip, user) {
  if (!trip || !user) return false;
  if (isSuperAdminEmail(user.email)) return true;
  if (trip.ownerId === user.id) return true;
  const linked = getLinkedUserIdentitySet(user, trip);
  return linked.userIds.has(trip.ownerId);
}

function buildTripAssociationPayload(trip, user) {
  const participants = getTripParticipants(trip);
  const projectAssociations = Array.isArray(trip?.data?.userAssociations) ? trip.data.userAssociations : [];
  const globalAssociations = getAllGlobalAssociationsForTrip(trip);
  const manualResponsibles = IdentityResolver.extractManualResponsibles(trip?.data || {}, participants, projectAssociations);

  const candidates = [];
  manualResponsibles.forEach(nm => {
    candidates.push({
      id: `local:${nm}`,
      key: nm,
      name: nm,
      email: "",
      userId: "",
      type: "local_responsible",
      role: "manual",
      aliasEmails: []
    });
  });
  participants.forEach(p => {
    candidates.push({
      id: p.userId || p.email,
      key: p.userId || p.email || p.displayName,
      name: p.displayName || p.name || p.email,
      email: p.email || "",
      userId: p.userId || "",
      type: "account",
      role: p.role || "editor",
      status: p.status || "accepted",
      aliasEmails: p.secondaryEmails || []
    });
  });

  // v140: responsáveis avulsos de outros projetos do mesmo dono (ex.: "Ticianelli"
  // usado num cartão de outro planejamento) também podem ser associados aqui.
  const seenManual = new Set(manualResponsibles.map(nm => IdentityResolver.normalizeText(nm)));
  const participantTokens = new Set();
  participants.forEach(p => IdentityResolver.buildTokenSet(p).forEach(tk => participantTokens.add(tk)));
  const otherManualResponsibles = [];
  if (trip?.ownerId) {
    Object.values(db.trips || {}).forEach(t => {
      if (!t || t.id === trip.id || t.ownerId !== trip.ownerId) return;
      const tParts = getTripParticipants(t);
      IdentityResolver.extractManualResponsibles(t.data || {}, tParts, Array.isArray(t.data?.userAssociations) ? t.data.userAssociations : [])
        .forEach(nm => {
          const k = IdentityResolver.normalizeText(nm);
          if (!k || seenManual.has(k) || participantTokens.has(k)) return;
          seenManual.add(k);
          otherManualResponsibles.push(nm);
        });
    });
  }
  otherManualResponsibles.sort((a, b) => a.localeCompare(b));
  otherManualResponsibles.forEach(nm => {
    candidates.push({
      id: `local:${nm}`,
      key: nm,
      name: nm,
      email: "",
      userId: "",
      type: "local_responsible",
      role: "manual",
      otherProject: true,
      aliasEmails: []
    });
  });

  const pendingSuggestions = Array.isArray(trip?.data?.pendingMergeSuggestions)
    ? trip.data.pendingMergeSuggestions.filter(s => s && !s.dismissed)
    : [];

  return {
    canManage: canManageTripAssociations(trip, user),
    associations: projectAssociations,
    globalAssociations,
    candidates,
    manualResponsibles,
    pendingSuggestions
  };
}

/**
 * v217 (C-03): fora dos participantes do projeto, uma CONTA só pode ser
 * associada se for do próprio dono do projeto ou do próprio usuário que está
 * associando (mesma pessoa: id ou e-mail verificado). Nunca a conta de um terceiro.
 */
function canReferenceAccountOutsideTrip(trip, actorUser, foundU) {
  if (!foundU) return false;
  if (foundU.id === trip?.ownerId) return true;
  if (!actorUser) return false;
  if (isSuperAdminEmail(actorUser.email)) return true;
  if (foundU.id === actorUser.id) return true;
  const mine = new Set(getUserVerifiedEmails(actorUser));
  return getUserVerifiedEmails(foundU).some(em => mine.has(em));
}

function resolveCandidateFromPayload(trip, key, type, actorUser = null) {
  const participants = getTripParticipants(trip);
  const cleanKey = String(key || "").trim();
  const normKey = IdentityResolver.normalizeText(cleanKey);
  if (type === "account") {
    const foundP = participants.find(p =>
      (p.userId && IdentityResolver.normalizeText(p.userId) === normKey) ||
      (p.email && IdentityResolver.normalizeText(p.email) === normKey) ||
      IdentityResolver.normalizeText(p.displayName) === normKey ||
      IdentityResolver.normalizeText(p.name) === normKey
    );
    if (foundP) {
      return {
        type: "account",
        userId: foundP.userId || "",
        email: String(foundP.email || "").trim().toLowerCase(),
        name: foundP.displayName || foundP.name || foundP.email,
        key: foundP.userId || foundP.email || foundP.displayName
      };
    }
    const foundU = db.users[cleanKey] || findUserByAnyEmail(cleanKey);
    if (foundU && canReferenceAccountOutsideTrip(trip, actorUser, foundU)) {
      return {
        type: "account",
        userId: foundU.id,
        email: String(foundU.email || "").trim().toLowerCase(),
        name: getUserDisplayName(foundU),
        key: foundU.id
      };
    }
    return null;
  }
  if (!cleanKey) return null;
  return {
    type: "local_responsible",
    userId: "",
    email: "",
    name: cleanKey,
    key: cleanKey
  };
}

/**
 * v148: entre duas CONTAS (a mesma pessoa com dois e-mails), o nome que fica
 * nos cartões é o de quem já "é" a pessoa no projeto: o dono do projeto
 * sempre vence; senão, quem tem apelido definido vence quem só tem a parte
 * do e-mail. Evita que os cartões do dono passem para o nome de um convite.
 * @returns { src, tgt, swapped }
 */
function orientAccountAssociation(trip, src, tgt) {
  if (!trip || !src || !tgt || src.type !== "account" || tgt.type !== "account") return { src, tgt, swapped: false };
  const isOwner = c => Boolean(c.userId && c.userId === trip.ownerId);
  const hasChosenNick = c => {
    const u = c.userId ? db.users[c.userId] : findUserByAnyEmail(c.email);
    return Boolean(getProjectNickname(trip, u, c.email) || String(u?.nickname || "").trim());
  };
  let swap = false;
  if (isOwner(src) && !isOwner(tgt)) swap = true;
  else if (!isOwner(tgt) && hasChosenNick(src) && !hasChosenNick(tgt)) swap = true;
  return swap ? { src: tgt, tgt: src, swapped: true } : { src, tgt, swapped: false };
}

/** v148: as duas entradas de participante são a mesma pessoa (associação de contas ou e-mail secundário)? */
function areSameTripIdentity(trip, a, b) {
  if (!trip || !a || !b) return false;
  const ids = new Set([a.userId].filter(Boolean));
  const emails = new Set([String(a.email || "").toLowerCase(), ...(a.secondaryEmails || [])].filter(Boolean));
  const assocs = [
    ...getAllGlobalAssociationsForTrip(trip),
    ...(Array.isArray(trip.data?.userAssociations) ? trip.data.userAssociations : [])
  ].filter(x => x && x.linkedType === "account");
  for (let guard = 0, grew = true; grew && guard < 12; guard++) {
    grew = false;
    assocs.forEach(x => {
      const pId = String(x.primaryUserId || ""), pEm = String(x.primaryEmail || "").toLowerCase();
      const lId = String(x.linkedUserIdOrLocalId || ""), lEm = String(x.linkedEmail || "").toLowerCase();
      const hit = (pId && ids.has(pId)) || (pEm && emails.has(pEm)) || (lId && ids.has(lId)) || (lEm && emails.has(lEm));
      if (!hit) return;
      [pId, lId].forEach(v => { if (v && !v.includes("@") && !ids.has(v)) { ids.add(v); grew = true; } });
      [pEm, lEm, lId.includes("@") ? lId.toLowerCase() : ""].forEach(v => { if (v && !emails.has(v)) { emails.add(v); grew = true; } });
    });
  }
  if (b.userId && ids.has(b.userId)) return true;
  const bEmails = [String(b.email || "").toLowerCase(), ...(b.secondaryEmails || [])].filter(Boolean);
  return bEmails.some(e => emails.has(e));
}

function executeTripAssociation(trip, actorUser, { sourceKey, sourceType, targetKey, targetType, transferExisting = true, trigger = "manual" }) {
  if (!trip || !trip.data) return { ok: false, status: 404, error: "Planejamento não encontrado." };
  const oriented = orientAccountAssociation(
    trip,
    resolveCandidateFromPayload(trip, sourceKey, sourceType || "local_responsible", actorUser),
    resolveCandidateFromPayload(trip, targetKey, targetType || "account", actorUser)
  );
  const { src, tgt } = oriented;
  if (!src || !tgt) {
    return { ok: false, status: 400, error: "Origem ou destino inválido para associação." };
  }
  // v148: foto dos campos de pessoa para o "Desvincular" voltar ao que era antes
  const undoBefore = AssocUndo.captureState(trip.data);

  if (!Array.isArray(trip.data.userAssociations)) trip.data.userAssociations = [];
  const allExisting = [...getAllGlobalAssociationsForTrip(trip), ...trip.data.userAssociations];
  const check = IdentityResolver.validateAssociation(src, tgt, allExisting);
  if (!check.ok) {
    return { ok: false, status: 400, error: check.error, errorCode: check.errorCode };
  }

  const shouldTransfer = src.type === "local_responsible" || transferExisting !== false;
  let impact = IdentityResolver.computeTransferImpact(trip.data, src);
  if (shouldTransfer) {
    const res = IdentityResolver.applyAssociationTransferToTripData(trip.data, src, tgt, {
      removeSourceFromList: src.type === "local_responsible" || transferExisting !== false
    });
    impact = res.stats;
  }

  const assoc = {
    id: uid("uassoc_"),
    scope: "project",
    projectId: trip.id,
    primaryUserId: tgt.userId || tgt.key,
    primaryEmail: tgt.email || "",
    primaryName: tgt.name,
    linkedUserIdOrLocalId: src.userId || src.key,
    linkedEmail: src.email || "",
    linkedName: src.name,
    linkedType: src.type,
    transferExisting: Boolean(shouldTransfer),
    trigger,
    createdBy: actorUser?.id || trip.ownerId || "",
    createdAt: Date.now(),
    transferSnapshot: impact
  };

  // Evitar duplicar exatamente a mesma associação
  trip.data.userAssociations = trip.data.userAssociations.filter(a => !(
    IdentityResolver.normalizeText(a.linkedUserIdOrLocalId) === IdentityResolver.normalizeText(assoc.linkedUserIdOrLocalId) &&
    IdentityResolver.normalizeText(a.primaryUserId) === IdentityResolver.normalizeText(assoc.primaryUserId)
  ));
  trip.data.userAssociations.push(assoc);

  // v140: a mesma pessoa aparece uma vez só em todos os projetos do dono
  try { canonicalizeTripsOfOwner(trip.ownerId); } catch {}

  // v148: guarda (fora de trip.data, só no servidor) o antes/depois de cada campo alterado
  try {
    if (!trip.associationUndo || typeof trip.associationUndo !== "object") trip.associationUndo = {};
    trip.associationUndo[assoc.id] = AssocUndo.buildUndo(undoBefore, trip.data);
  } catch (err) { console.warn("associationUndo:", err?.message || err); }

  // Limpar sugestões proativas correspondentes
  if (Array.isArray(trip.data.pendingMergeSuggestions)) {
    const srcNorm = IdentityResolver.normalizeText(src.name);
    trip.data.pendingMergeSuggestions = trip.data.pendingMergeSuggestions.filter(s =>
      s && IdentityResolver.normalizeText(s.manualName) !== srcNorm
    );
  }

  trip.revision = (trip.revision || 1) + 1;
  trip.updatedAt = Date.now();

  // Notificação no sininho para o colaborador real quando um responsável manual for associado a ele
  const totalTransferred = (impact.cards || 0) + (impact.checklists || 0) + (impact.travels || 0) + (impact.expenses || 0) + (impact.actionsLog || 0);
  if (src.type === "local_responsible" && tgt.userId && tgt.userId !== actorUser?.id && db.users[tgt.userId]) {
    const mode = getTripMode(trip);
    const projectTitle = String(trip.data?.title || trip.name || "Projeto");
    pushNotificationToUser(tgt.userId, {
      kind: "share",
      actionKey: "user_associated",
      actorName: actorUser ? getUserDisplayName(actorUser) : "Administrador",
      actorId: actorUser?.id || "",
      entityTitle: String(impact.cards || totalTransferred || 0),
      extraCount: impact.cards || totalTransferred || 0,
      sourceManualName: src.name,
      targetAssigneeFilter: tgt.name,
      projectId: trip.id,
      projectTitle,
      targetMode: mode,
      targetTab: mode === "professional" ? "pro-board" : "board",
      entityType: "association",
      entityId: assoc.id,
      section: "associations"
    });
  }

  auditLog("trip.user_associated", {
    actorId: actorUser?.id || "",
    actorEmail: actorUser?.email || "",
    targetId: trip.id,
    detail: `${src.name} (${src.type}) -> ${tgt.name} (${tgt.email || tgt.type}) · ${impact.cards} cartões, ${impact.travels} viagens`
  });

  return { ok: true, association: assoc, impact, swapped: oriented.swapped };
}

function publicUser(u) {
  const creds = getEffectiveCredentials(u);
  return {
    id: u.id,
    name: u.name,
    nickname: u.nickname || "",
    displayName: getUserDisplayName(u),
    email: u.email,
    secondaryEmails: Array.isArray(u.secondaryEmails)
      ? u.secondaryEmails.map(se => ({
          email: String(se?.email || "").trim().toLowerCase(),
          verified: Boolean(se?.verified),
          addedAt: se?.addedAt || null,
          verifiedAt: se?.verifiedAt || null
        })).filter(se => se.email)
      : [],
    avatar: u.avatar || "",
    isAdmin: isAdminUser(u),
    isSuperAdmin: isSuperAdminEmail(u.email),
    isDemo: Boolean(u.isDemo),
    hasGoogle: Boolean(u.googleSub),
    hasPassword: Boolean(u.passwordHash),
    createdAt: u.createdAt || null,
    lastLoginAt: u.lastLoginAt || u.createdAt || null,
    age: u.age ?? "",
    doc: u.doc || "",
    emergencyContact: u.emergencyContact || "",
    cep: u.cep || "",
    address: u.address || "",
    city: u.city || "",
    state: u.state || "",
    whatsappCountry: u.whatsappCountry || "+55",
    whatsappNumber: u.whatsappNumber || "",
    whatsappFull: u.whatsappFull || "",
    militaryRank: u.militaryRank || "",
    militaryWarName: u.militaryWarName || "",
    militaryOrg: u.militaryOrg || "",
    timezone: u.timezone || "",
    appearance: sanitizeAppearancePrefs(u.appearance),
    i18n: sanitizeI18nPrefs(u.i18n),
    integrations: {
      hasGemini: Boolean(creds.geminiKey),
      // v220 (B-04): a dica mascarada só aparece quando a chave é do próprio usuário;
      // a chave global do servidor não tem nem os últimos dígitos expostos.
      geminiHint: decryptSecret(u.integrations?.geminiKeyEnc || u.integrations?.geminiKey) ? maskKeyHint(creds.geminiKey) : "",
      hasMaps: Boolean(creds.gmapsKey),
      gmapsKey: creds.gmapsKey || "",
      googleClientId: creds.googleClientId || "",
      hasWallet: Boolean(creds.walletIssuerId && creds.walletSaJson),
      walletIssuerId: creds.walletIssuerId || "",
      driveFolderId: String(u.integrations?.driveFolderId || ""),
      driveFolderName: String(u.integrations?.driveFolderName || ""),
      driveFolderUrl: String(u.integrations?.driveFolderUrl || ""),
      driveConnectedEmail: String(u.integrations?.driveConnectedEmail || ""),
      personalDriveFolderId: String(u.integrations?.personalDriveFolderId || ""),
      personalDriveFolderName: String(u.integrations?.personalDriveFolderName || ""),
      personalDriveFolderUrl: String(u.integrations?.personalDriveFolderUrl || "")
    }
  };
}

/** v139: campos de perfil editáveis (PUT /api/auth/profile e edição completa do Super Admin). */
function isValidTimeZone(tz) {
  try { new Intl.DateTimeFormat("en-US", { timeZone: String(tz) }); return true; } catch { return false; }
}
/**
 * v217 (C-02): o e-mail principal só troca com a senha atual (autoatendimento),
 * nunca para o do Super Admin, nunca para um e-mail já confirmado em outra conta,
 * e a conta volta a "e-mail não confirmado" até o novo link ser clicado — só então
 * os convites pendentes desse endereço são vinculados (linkSharesForUser).
 * opts.selfService = true no PUT /api/auth/profile; o Super Admin (rota admin) não passa por isso.
 */
function isEmailTakenByAnotherAccount(userId, email) {
  const em = String(email || "").trim().toLowerCase();
  return Object.values(db.users).some(other => {
    if (!other || other.id === userId) return false;
    if (String(other.email || "").trim().toLowerCase() === em) return true;
    return Array.isArray(other.secondaryEmails)
      && other.secondaryEmails.some(se => se && se.verified && String(se.email || "").trim().toLowerCase() === em);
  });
}

function applyProfileFields(u, body, opts = {}) {
  if (typeof body.name === "string" && body.name.trim()) u.name = body.name.trim().slice(0, 80);
  if (body.nickname !== undefined) {
    // Conta unificada: o apelido é compartilhado — alterar em uma conta
    // atualiza TODAS as contas vinculadas (vínculo simétrico).
    const nick = String(body.nickname ?? "").trim().slice(0, 40);
    const members = identity().membersOf(u.id);
    Identity.applyGroupNickname(members.length ? members : [u], nick, Date.now());
    u.nickname = nick;
    u.nicknameUpdatedAt = Date.now();
    invalidateIdentityCache();
    // v140: o novo apelido passa a valer nos cartões de todos os projetos
    try { (members.length ? members : [u]).forEach(m => canonicalizeTripsOfUser(m)); } catch {}
  }
  if (typeof body.email === "string") {
    const nextEmail = body.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) return { status: 400, error: "Informe um e-mail válido." };
    const currentEmail = String(u.email || "").trim().toLowerCase();
    if (nextEmail !== currentEmail) {
      if (opts.selfService) {
        if (opts.impersonated) {
          return { status: 403, code: "IMPERSONATION_FORBIDDEN", error: "Durante o suporte (entrar como usuário) não é possível alterar o e-mail da conta." };
        }
        if (isSuperAdminEmail(currentEmail)) {
          return { status: 403, code: "SUPER_ADMIN_EMAIL_LOCKED", error: "O e-mail do Super Admin não pode ser alterado." };
        }
        if (u.passwordHash) {
          const pw = typeof body.currentPassword === "string" ? body.currentPassword : "";
          if (!pw) return { status: 403, code: "PASSWORD_REQUIRED", error: "Confirme sua senha atual para alterar o e-mail." };
          if (!verifyPassword(pw, u.passwordHash)) return { status: 403, code: "PASSWORD_INVALID", error: "Senha atual incorreta. O e-mail não foi alterado." };
        }
      }
      if (isSuperAdminEmail(nextEmail)) return { status: 409, error: "Este e-mail já está em uso por outra conta." };
      if (isEmailTakenByAnotherAccount(u.id, nextEmail)) return { status: 409, error: "Este e-mail já está em uso por outra conta." };
      const ownVerifiedSecondary = Array.isArray(u.secondaryEmails)
        && u.secondaryEmails.some(se => se && se.verified && String(se.email || "").trim().toLowerCase() === nextEmail);
      u.email = nextEmail;
      if (opts.selfService && !ownVerifiedSecondary) {
        u.emailVerified = false;
        u.emailChangedAt = Date.now();
        if (opts.result) opts.result.emailVerificationRequired = true;
      } else {
        linkSharesForUser(u);
      }
    }
  }
  if (body.age !== undefined) {
    const rawAge = String(body.age ?? "").trim();
    u.age = rawAge ? Math.max(1, Math.min(120, parseInt(rawAge, 10) || 0)) || "" : "";
  }
  if (body.doc !== undefined) u.doc = String(body.doc || "").trim().slice(0, 40);
  if (body.emergencyContact !== undefined) u.emergencyContact = String(body.emergencyContact || "").trim().slice(0, 120);
  if (body.cep !== undefined) u.cep = String(body.cep || "").trim().slice(0, 20);
  if (body.address !== undefined) u.address = String(body.address || "").trim().slice(0, 180);
  if (body.city !== undefined) u.city = String(body.city || "").trim().slice(0, 80);
  if (body.state !== undefined) u.state = String(body.state || "").trim().toUpperCase().slice(0, 10);
  if (body.whatsappCountry !== undefined || body.whatsappNumber !== undefined) {
    const dial = String(body.whatsappCountry || u.whatsappCountry || "+55").trim();
    const raw = String(body.whatsappNumber || "").trim();
    if (!raw) {
      u.whatsappCountry = dial;
      u.whatsappNumber = "";
      u.whatsappFull = "";
    } else {
      const v = validateServerWhatsApp(dial, raw);
      if (!v.valid) return { status: 400, error: v.error };
      u.whatsappCountry = v.dial;
      u.whatsappNumber = v.localDigits;
      u.whatsappFull = v.full;
    }
  }
  if (body.militaryRank !== undefined) u.militaryRank = String(body.militaryRank || "").trim().slice(0, 60);
  if (body.militaryWarName !== undefined) u.militaryWarName = String(body.militaryWarName || "").trim().slice(0, 60);
  if (body.militaryOrg !== undefined) u.militaryOrg = String(body.militaryOrg || "").trim().slice(0, 120);
  if (body.timezone !== undefined) {
    const tz = String(body.timezone || "").trim();
    if (tz && !isValidTimeZone(tz)) return { status: 400, error: "Fuso horário inválido." };
    u.timezone = tz;
  }
  return null;
}

function linkSharesForUser(user) {
  let changed = false;
  const userEmails = new Set(getUserVerifiedEmails(user));
  db.shares.forEach(sh => {
    const shEmail = String(sh.targetEmail || "").trim().toLowerCase();
    if (userEmails.has(shEmail) && sh.targetUserId !== user.id) {
      sh.targetUserId = user.id;
      changed = true;
    }
  });
  if (changed) saveDb();
}

function getLegacyMigrationData() {
  try {
    if (fs.existsSync(LEGACY_STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(LEGACY_STATE_FILE, "utf8"));
      if (parsed && parsed.state && Array.isArray(parsed.state.activities)) {
        return { data: parsed.state, gmapsKey: parsed.gmapsKey || "" };
      }
    }
  } catch {}
  return null;
}

/** v219 (M-11): dono legítimo — o próprio dono ou a mesma pessoa por conta unificada
 *  (e-mails secundários confirmados), exatamente como getTripAccess decide "owner". */
function isTripOwnerUser(trip, user) {
  if (!trip || !user) return false;
  if (trip.ownerId === user.id) return true;
  return getTripAccess(trip, user) === "owner";
}

function getTripAccess(trip, user) {
  if (!trip || !user) return null;
  if (trip.ownerId === user.id) return "owner";
  const linked = getLinkedUserIdentitySet(user, trip);
  if (linked.userIds.has(trip.ownerId)) return "owner";
  const sh = db.shares.find(s =>
    s.tripId === trip.id &&
    s.status === "accepted" &&
    (linked.userIds.has(s.targetUserId) || linked.emails.has(String(s.targetEmail || "").trim().toLowerCase()))
  );
  return sh ? (sh.role || "editor") : null;
}

function applySecurityHeaders(res, extraHeaders = {}) {
  const headers = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "geolocation=(self), microphone=(self), camera=()",
    "Content-Security-Policy":
      "default-src 'self'; img-src 'self' data: blob: https:; style-src 'self' 'unsafe-inline' https:; " +
      // v220 (B-02): scripts só do próprio app e dos domínios realmente usados —
      // Google Identity (login/Agenda/Drive), Google Maps JS e SheetJS (Excel).
      "script-src 'self' 'unsafe-inline' blob: https://accounts.google.com https://apis.google.com " +
      "https://maps.googleapis.com https://*.googleapis.com https://*.gstatic.com https://www.google.com https://cdn.sheetjs.com; connect-src 'self' https:; font-src 'self' data: https:; " +
      "media-src 'self' blob: data:; frame-src 'self' https://accounts.google.com https://content.googleapis.com; frame-ancestors 'self'; base-uri 'self'; object-src 'none'",
    ...extraHeaders
  };
  return headers;
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, applySecurityHeaders(res, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, no-cache, must-revalidate"
  }));
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", chunk => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error("PAYLOAD_TOO_LARGE"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const txt = Buffer.concat(chunks).toString("utf8");
        resolve(txt ? JSON.parse(txt) : {});
      } catch {
        reject(new Error("INVALID_JSON"));
      }
    });
    req.on("error", reject);
  });
}

/** v208: tradução automática dos textos da prévia (pt-BR → en-US) pelo Gemini do sistema. */
async function translateBrandShareToEnglish(pt) {
  const g = getGlobalConfig();
  const key = String(g.geminiKey || g.geminiKeyBackup || "").trim();
  if (!key) {
    const err = new Error("a chave Gemini do sistema não está configurada");
    err.code = "NO_KEY";
    throw err;
  }
  const sys = "Você traduz textos de marca do português do Brasil para o inglês dos Estados Unidos. " +
    "Responda somente com um objeto JSON com exatamente as chaves title, description, brand, tagline1, tagline2 e domain. " +
    "Mantenha a palavra Ziza e o domínio exatamente como estão. Não acrescente fatos, preços nem promessas. " +
    "Limites de caracteres: title até 80, description até 220, brand até 16, tagline1 e tagline2 até 26, domain até 40.";
  const out = await callGeminiJSON(key, [{ text: JSON.stringify(BrandIcon.shareText(pt, "pt")) }], sys);
  if (!out || typeof out !== "object") throw new Error("resposta inválida da tradução");
  return BrandIcon.shareText(out, "en");
}

/* v217 (C-15): stream de arquivo com tratamento de erro — um erro de leitura
   no meio do envio não derruba mais o processo Node inteiro. */
function pipeFileSafe(filePath, res) {
  const stream = fs.createReadStream(filePath);
  stream.on("error", err => {
    console.error("[stream] falha ao ler arquivo:", err?.code || err?.message || err);
    if (!res.headersSent) {
      try { sendJson(res, 500, { ok: false, error: "Falha ao ler o arquivo." }); } catch { try { res.destroy(); } catch {} }
    } else {
      try { res.destroy(); } catch {}
    }
  });
  res.on("close", () => { try { stream.destroy(); } catch {} });
  stream.pipe(res);
  return undefined;
}

function serveStaticFile(req, res, reqPath) {
  let cleanPath = reqPath === "/" ? "/index.html" : reqPath;
  if (cleanPath === "/sobre" || cleanPath === "/como-usar" || cleanPath === "/saiba-mais") {
    cleanPath = "/como-usar.html";
  }
  if (cleanPath === "/privacy" || cleanPath === "/privacidade") cleanPath = "/privacy.html";
  if (cleanPath === "/terms" || cleanPath === "/termos") cleanPath = "/terms.html";
  const baseStatic = path.resolve(STATIC_DIR);
  let resolved = path.resolve(STATIC_DIR, "." + cleanPath);
  if (resolved !== baseStatic && !resolved.startsWith(baseStatic + path.sep)) {
    res.writeHead(403, applySecurityHeaders(res));
    return res.end("Forbidden");
  }
  // v208: página inicial com as tags de prévia (WhatsApp/redes) do Super Admin, no idioma do pedido
  if (cleanPath === "/index.html") {
    let html = null;
    try { html = fs.readFileSync(resolved, "utf8"); } catch {}
    if (html !== null) {
      const lang = /^en\b/i.test(String(req.headers["accept-language"] || "").split(",")[0].trim()) ? "en" : "pt";
      const localized = BrandIcon.localizeShareHtml(html, { lang, dataDir: DATA_DIR, verification: process.env.GOOGLE_SITE_VERIFICATION || "" });
      res.writeHead(200, applySecurityHeaders(res, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-cache"
      }));
      return res.end(localized);
    }
  }
  // v149: ícone da marca definido pelo Super Admin substitui os de app/icons
  const isBrandPath = cleanPath.startsWith("/icons/") && BrandIcon.BRAND_FILES.includes(cleanPath.slice(7));
  if (isBrandPath) {
    const custom = BrandIcon.resolveBrandFile(DATA_DIR, cleanPath.slice(7));
    if (custom) resolved = custom;
  }
  let stat;
  try {
    stat = fs.statSync(resolved);
  } catch {
    // Fallback opcional: se o usuário salvar prints em /public/screenshots na raiz do repositório
    if (cleanPath.startsWith("/public/screenshots/")) {
      const rootPublicBase = path.resolve(ROOT_DIR, "public", "screenshots");
      const altResolved = path.resolve(ROOT_DIR, "." + cleanPath);
      if (altResolved.startsWith(rootPublicBase + path.sep)) {
        try {
          stat = fs.statSync(altResolved);
          resolved = altResolved;
        } catch {}
      }
    }
    if (!stat) {
      res.writeHead(404, applySecurityHeaders(res));
      return res.end("Not Found");
    }
  }
  if (stat.isDirectory()) {
    res.writeHead(404, applySecurityHeaders(res));
    return res.end("Not Found");
  }
  const ext = path.extname(resolved).toLowerCase();
  const isMedia = ext === ".png" || ext === ".jpg" || ext === ".jpeg" || ext === ".webp" || ext === ".svg" || ext === ".ico";
  // Ícones da marca revalidam sempre (troca pelo Super Admin aparece logo)
  const cacheControl = isBrandPath ? "no-cache" : (isMedia ? "public, max-age=86400" : "no-cache");
  const etag = `W/"${stat.size}-${Math.floor(stat.mtimeMs)}"`;
  if (req.headers["if-none-match"] === etag) {
    res.writeHead(304, applySecurityHeaders(res, {
      "ETag": etag,
      "Cache-Control": cacheControl
    }));
    return res.end();
  }
  res.writeHead(200, applySecurityHeaders(res, {
    "Content-Type": MIME[ext] || "application/octet-stream",
    "Cache-Control": cacheControl,
    "ETag": etag,
    "Last-Modified": stat.mtime.toUTCString()
  }));
  pipeFileSafe(resolved, res);
}

const SAFE_FILENAME_MAX = 120;
/** Q5: limpa o nome e, se precisar cortar, corta só o nome-base — a extensão (.pdf/.docx…) é sempre preservada. */
function safeFileName(name) {
  const base = path.basename(String(name || "documento").replace(/\\/g, "/"));
  const cleaned = base
    .replace(/[^\p{L}\p{N}.\-() _]+/gu, "_")
    .replace(/^\.+/, "")
    .trim();
  if (!cleaned) return "documento";
  if (cleaned.length <= SAFE_FILENAME_MAX) return cleaned;
  const dot = cleaned.lastIndexOf(".");
  const ext = dot > 0 && cleaned.length - dot <= 12 ? cleaned.slice(dot) : "";
  const stem = (ext ? cleaned.slice(0, dot) : cleaned).slice(0, SAFE_FILENAME_MAX - ext.length).trim();
  return (stem || "documento") + ext;
}

/** Nome de arquivo para exportações (Content-Disposition): mantém acentos; o header usa filename* UTF-8. */
function exportFileName(raw, fallback, ext) {
  const clean = String(raw || fallback || "arquivo")
    .normalize("NFC")
    .replace(/[\\/:*?"<>|\r\n\t]+/g, "_")
    .replace(/\s+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^[._]+|[._]+$/g, "")
    .slice(0, 80);
  return (clean || fallback || "arquivo") + ext;
}

function addDaysISO(iso, delta) {
  const [y, m, d] = String(iso || "").split("-").map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(y, m - 1, d + delta);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

function escapeIcsText(txt) {
  return String(txt || "")
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function getTripMode(trip) {
  return (trip?.mode || trip?.data?.mode) === "professional" ? "professional" : "personal";
}

function buildTripIcs(trip) {
  const data = trip.data || {};
  const isPro = getTripMode(trip) === "professional";
  const tripName = trip.name || data.title || "Ziza";
  const activities = Array.isArray(data.activities) ? data.activities : [];
  const colMap = new Map((Array.isArray(data.columns) ? data.columns : []).map(c => [c.id, c.title]));
  const remTime = data.params?.calendarReminderTime || "09:00";
  const [hh, mm] = String(remTime).split(":").map(x => String(parseInt(x, 10) || 0).padStart(2, "0"));
  const minsBefore = Math.max(60, 24 * 60 - ((parseInt(hh, 10) || 9) * 60 + (parseInt(mm, 10) || 0)));
  const seq = trip.revision || 1;
  const stamp = new Date(trip.updatedAt || Date.now()).toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Ziza//VPS Feed//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(`Ziza (${isPro ? "Pro" : "Pessoal"}) — ${tripName}`)}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H"
  ];

  activities.forEach(a => {
    if (!a || !a.start) return;
    const isRouteOrTransit = ["Viagem", "Voo", "Trem", "Ônibus", "Navio"].includes(a.type);
    // Q2: prefixos textuais (sem emojis) no feed de agenda
    const modePrefix = a.type === "Voo" ? "[Voo] " : a.type === "Navio" ? "[Navio] " : a.type === "Trem" ? "[Trem] " : a.type === "Ônibus" ? "[Ônibus] " : "";
    const colTitle = isPro ? (colMap.get(a.columnId) || "") : "";
    let summary = isRouteOrTransit && (a.from || a.to)
      ? `${modePrefix}${a.name} (${a.from || "?"} ➔ ${a.to || "?"})`
      : a.name;
    if (isPro && colTitle) summary = `[${colTitle}] ${summary}`;

    const descParts = [`${isPro ? "Projeto" : "Planejamento"}: ${tripName}`, `Tipo: ${a.type}`];
    if (colTitle) descParts.push(`Etapa / Lista: ${colTitle}`);
    if (a.startTime) descParts.push(`Horário: ${String(a.startTime).slice(0, 5)}${a.endTime ? " – " + String(a.endTime).slice(0, 5) : ""}`);
    if (a.priority) descParts.push(`Prioridade: ${a.priority}`);
    if (a.progress != null && a.progress !== "") descParts.push(`Progresso: ${Number(a.progress) || 0}%`);
    if (a.client) descParts.push(`Cliente / Conta: ${a.client}`);
    if (a.assignee) descParts.push(`Responsável: ${a.assignee}`);
    if (a.location) descParts.push(`Local / Link: ${a.location}`);
    if (a.from || a.to) descParts.push(`Trecho: ${a.from || "?"} ➔ ${a.to || "?"}`);
    if (a.airline) descParts.push(`Cia / Empresa / Navio: ${a.airline}`);
    if (a.bookingRef) descParts.push(`Localizador / Reserva: ${a.bookingRef}`);
    if (a.km) descParts.push(`Distância: ${a.km} km`);
    if (a.toll) descParts.push(`Pedágio: R$ ${Number(a.toll).toFixed(2)}`);
    if (a.extraCost) descParts.push(`Custo: R$ ${Number(a.extraCost).toFixed(2)}`);
    if (a.finDirection === "income" && Number(a.amount) > 0) {
      descParts.push(`Recebimento: +R$ ${Number(a.amount).toFixed(2)}${a.finStatus ? ` (${a.finStatus})` : ""}`);
    } else if (a.finDirection === "expense" && Number(a.amount) > 0) {
      descParts.push(`Despesa: -R$ ${Number(a.amount).toFixed(2)}${a.finStatus ? ` (${a.finStatus})` : ""}`);
    }
    if (Array.isArray(a.subtasks) && a.subtasks.length) {
      const doneSub = a.subtasks.filter(s => s && s.done).length;
      descParts.push(`Subtarefas (${doneSub}/${a.subtasks.length}): ${a.subtasks.map(s => `${s.done ? "[x]" : "[ ]"} ${s.text || ""}`).join(" | ")}`);
    }
    if (Array.isArray(a.tags) && a.tags.length) descParts.push(`Tags: ${a.tags.map(t => String(t)).join(", ")}`);
    if (a.notes) descParts.push(`Notas: ${a.notes}`);
    const desc = descParts.join("\n");

    const uidBase = `${trip.id}-${a.id || crypto.createHash("md5").update(summary + a.start).digest("hex").slice(0, 8)}`;
    const dtStart = a.start.replace(/-/g, "");
    const dtEnd = addDaysISO(a.end || a.start, 1).replace(/-/g, "");
    const prevDay = addDaysISO(a.start, -1).replace(/-/g, "");
    const endRemMin = Math.min(59, (parseInt(mm, 10) || 0) + 15);
    const locProp = a.location || a.to || a.from || "";

    lines.push(
      "BEGIN:VEVENT",
      `UID:${uidBase}-main@myplan.app`,
      `SEQUENCE:${seq}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${dtStart}`,
      `DTEND;VALUE=DATE:${dtEnd}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      ...(locProp ? [`LOCATION:${escapeIcsText(locProp)}`] : []),
      `DESCRIPTION:${escapeIcsText(desc)}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeIcsText("Lembrete Ziza: " + summary)}`,
      `TRIGGER:-PT${minsBefore}M`,
      "END:VALARM",
      "END:VEVENT",
      "BEGIN:VEVENT",
      `UID:${uidBase}-rem@myplan.app`,
      `SEQUENCE:${seq}`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${prevDay}T${hh}${mm}00`,
      `DTEND:${prevDay}T${hh}${String(endRemMin).padStart(2, "0")}00`,
      `SUMMARY:${escapeIcsText("Lembrete amanhã: " + summary)}`,
      ...(locProp ? [`LOCATION:${escapeIcsText(locProp)}`] : []),
      `DESCRIPTION:${escapeIcsText(desc)}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeIcsText("Amanhã: " + summary)}`,
      "TRIGGER:-PT0M",
      "END:VALARM",
      "END:VEVENT"
    );
  });

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

async function verifyGoogleIdToken(credential) {
  const sys = getGlobalConfig();
  const cids = [...new Set([getServerGoogleClientId(), sys.googleLoginClientId].filter(Boolean))];
  if (!cids.length) throw new Error("GOOGLE_NOT_CONFIGURED");
  const resp = await fetchWithTimeout(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`, {}, 12000);
  if (!resp.ok) throw new Error("GOOGLE_TOKEN_INVALID");
  const info = await resp.json();
  if (!cids.includes(info.aud)) throw new Error("GOOGLE_AUD_MISMATCH");
  /* v217 (A-02): emissor oficial do Google e assunto (sub) presente. */
  if (info.iss !== "accounts.google.com" && info.iss !== "https://accounts.google.com") throw new Error("GOOGLE_ISS_MISMATCH");
  if (!info.sub) throw new Error("GOOGLE_SUB_MISSING");
  if (info.email_verified !== "true" && info.email_verified !== true) throw new Error("GOOGLE_EMAIL_UNVERIFIED");
  return info;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/* ---------- C3/C4: REFERÊNCIAS DE ANEXOS ENTRE CARTÕES E PROJETOS ---------- */
/** Percorre qualquer estrutura de dados e coleta IDs de anexos registrados em db.attachments. */
function collectReferencedAttachmentIds(data, out = new Set()) {
  const stack = [data];
  let guard = 0;
  while (stack.length) {
    if (guard++ >= 400000) {
      // v219 (M-12): estrutura grande demais — avisa quem chamou que a coleta ficou incompleta
      out.truncated = true;
      break;
    }
    const v = stack.pop();
    if (!v || typeof v !== "object") continue;
    if (Array.isArray(v)) {
      for (const x of v) if (x && typeof x === "object") stack.push(x);
      continue;
    }
    if (typeof v.id === "string" && db.attachments && db.attachments[v.id]) out.add(v.id);
    for (const k of Object.keys(v)) {
      const x = v[k];
      if (x && typeof x === "object") stack.push(x);
      else if (typeof x === "string" && x.includes("/api/attachments/")) {
        // Imagens das atas/documentos e links de ações referenciam o anexo por URL
        for (const m of x.matchAll(/\/api\/attachments\/([a-zA-Z0-9_]+)/g)) {
          if (db.attachments && db.attachments[m[1]]) out.add(m[1]);
        }
      }
    }
  }
  return out;
}

// Carência longa: rascunhos de ata ainda não vinculados (localStorage) podem segurar imagens por alguns dias
const ORPHAN_ATTACHMENT_GRACE_MS = Number.isFinite(Number(process.env.MYPLAN_ORPHAN_GRACE_MS)) && process.env.MYPLAN_ORPHAN_GRACE_MS !== "" ? Number(process.env.MYPLAN_ORPHAN_GRACE_MS) : 7 * 24 * 60 * 60 * 1000;
function attachmentUploadedMs(meta) {
  const raw = meta?.uploadedAt;
  if (typeof raw === "number") return raw;
  if (/^\d{10,}$/.test(String(raw || ""))) return Number(raw);
  const t = Date.parse(String(raw || ""));
  return Number.isFinite(t) ? t : 0;
}

/** true se o anexo ainda é usado em algum cartão (ou parte do projeto) além do cartão/projeto excluídos. */
function isAttachmentReferencedElsewhere(attId, { exceptTripId = "", exceptCardId = "" } = {}) {
  for (const t of Object.values(db.trips || {})) {
    if (!t || !t.data || t.id === exceptTripId) continue;
    const acts = Array.isArray(t.data.activities) ? t.data.activities : [];
    for (const a of acts) {
      if (!a || (exceptCardId && a.id === exceptCardId)) continue;
      const r = collectReferencedAttachmentIds(a);
      if (r.truncated || r.has(attId)) return true; // v219 (M-12): na dúvida, o anexo fica
    }
    const { activities, ...rest } = t.data;
    const rr = collectReferencedAttachmentIds(rest);
    if (rr.truncated || rr.has(attId)) return true;
  }
  return false;
}

/**
 * C4: depois de salvar um projeto, anexos que passaram a pertencer a ele (cartão movido de outro projeto)
 * são transferidos, desde que o usuário tenha acesso ao projeto de origem e a origem não os use mais.
 */
function reconcileTripAttachments(trip, user) {
  if (!trip || !trip.data) return 0;
  let moved = 0;
  const refs = collectReferencedAttachmentIds(trip.data);
  for (const attId of refs) {
    const meta = db.attachments[attId];
    if (!meta || meta.tripId === trip.id) continue;
    const srcTrip = db.trips[meta.tripId];
    // v218 (A-14): só quem edita o projeto de origem leva o anexo (leitor não "rouba" arquivo)
    const srcAccess = srcTrip ? getTripAccess(srcTrip, user) : null;
    if (srcTrip && srcAccess !== "owner" && srcAccess !== "editor") continue;
    if (srcTrip && collectReferencedAttachmentIds(srcTrip.data || {}).has(attId)) continue;
    // …e o arquivo passa a contar na cota do dono do projeto de destino
    if (srcTrip && srcTrip.ownerId !== trip.ownerId) {
      const destOwner = db.users[trip.ownerId] || null;
      try { if (destOwner && getBilling().checkStorage(destOwner, Number(meta.size) || 0)) continue; } catch {}
    }
    meta.tripId = trip.id;
    const owner = (Array.isArray(trip.data.activities) ? trip.data.activities : [])
      .find(a => a && collectReferencedAttachmentIds(a).has(attId));
    if (owner) meta.activityId = String(owner.id || meta.activityId || "");
    moved++;
  }

  // Segunda passada: anexos deste projeto que ele não usa mais
  // v219 (M-12): se a varredura bateu no teto, a lista de referências pode estar incompleta — não apaga nada
  const unreferenced = refs.truncated ? [] : Object.values(db.attachments || {}).filter(m => m && m.tripId === trip.id && !refs.has(m.id));
  if (unreferenced.length) {
    let otherRefs = null;
    const now = Date.now();
    for (const meta of unreferenced) {
      if (!otherRefs) {
        otherRefs = new Map();
        for (const t of Object.values(db.trips || {})) {
          if (!t || t.id === trip.id) continue;
          const r = collectReferencedAttachmentIds(t.data || {});
          if (r.truncated) otherRefs.truncated = true;
          r.forEach(id => { if (!otherRefs.has(id)) otherRefs.set(id, t.id); });
        }
      }
      if (otherRefs.truncated) break;
      if (otherRefs.has(meta.id)) {
        // Cartão foi movido para outro projeto (que salvou antes da origem): o anexo acompanha o cartão
        meta.tripId = otherRefs.get(meta.id);
        moved++;
        continue;
      }
      // Q9: anexo órfão (cartão excluído) é removido após o período de carência; uploads recentes ainda não salvos ficam
      const uploadedMs = attachmentUploadedMs(meta);
      if (uploadedMs && now - uploadedMs > ORPHAN_ATTACHMENT_GRACE_MS) {
        removeAttachmentFile(meta);
        delete db.attachments[meta.id];
      }
    }
  }
  return moved;
}

// v120: deduplicação por hash. O conteúdo fica gravado UMA vez como "sha_<sha256>" e vários
// anexos (cartões/projetos diferentes) apontam para o mesmo arquivo físico via meta.blob.
// Anexos antigos (sem blob) continuam no arquivo com o próprio id.
function attachmentFilePath(meta) {
  if (!meta) return "";
  const name = meta.blob && /^[a-f0-9]{64}$/.test(String(meta.blob)) ? `sha_${meta.blob}` : String(meta.id || "");
  if (!name) return "";
  const base = path.resolve(UPLOADS_DIR) + path.sep;
  const fp = path.resolve(UPLOADS_DIR, name);
  return fp.startsWith(base) ? fp : "";
}
function storeAttachmentBlob(buf) {
  const sha = crypto.createHash("sha256").update(buf).digest("hex");
  const fp = path.join(UPLOADS_DIR, `sha_${sha}`);
  let deduped = false;
  try { deduped = fs.statSync(fp).size === buf.length; } catch {}
  if (!deduped) {
    const tmp = `${fp}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, buf);
    fs.renameSync(tmp, fp);
  }
  return { sha, deduped };
}
/* v180: guarda um arquivo grande já em disco (envio em partes) sem carregá-lo inteiro na memória */
async function storeAttachmentFile(srcPath, { move = false } = {}) {
  const h = crypto.createHash("sha256");
  await new Promise((resolve, reject) => {
    fs.createReadStream(srcPath).on("data", d => h.update(d)).on("end", resolve).on("error", reject);
  });
  const sha = h.digest("hex");
  const size = fs.statSync(srcPath).size;
  const fp = path.join(UPLOADS_DIR, `sha_${sha}`);
  let deduped = false;
  try { deduped = fs.statSync(fp).size === size; } catch {}
  if (!deduped) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    const tmp = `${fp}.${process.pid}.${Date.now()}.tmp`;
    let moved = false;
    if (move) { try { fs.renameSync(srcPath, tmp); moved = true; } catch {} }
    if (!moved) fs.copyFileSync(srcPath, tmp);
    fs.renameSync(tmp, fp);
  } else if (move) { try { fs.unlinkSync(srcPath); } catch {} }
  return { sha, deduped, size };
}
/** Apaga o arquivo físico de um anexo só quando nenhum outro anexo usa o mesmo conteúdo. */
function removeAttachmentFile(meta) {
  if (!meta) return;
  if (meta.blob && Object.values(db.attachments || {}).some(m => m && m.id !== meta.id && m.blob === meta.blob)) return;
  const fp = attachmentFilePath(meta);
  if (fp) { try { fs.unlinkSync(fp); } catch {} }
}

/** Remove os anexos de um projeto, preservando (e transferindo) os que ainda são usados por outro projeto. */
function deleteTripAttachmentsSafely(tripId) {
  const usedElsewhere = new Map();
  for (const t of Object.values(db.trips || {})) {
    if (!t || t.id === tripId) continue;
    collectReferencedAttachmentIds(t.data || {}).forEach(id => { if (!usedElsewhere.has(id)) usedElsewhere.set(id, t.id); });
  }
  for (const [attId, att] of Object.entries(db.attachments || {})) {
    if (!att || att.tripId !== tripId) continue;
    if (usedElsewhere.has(attId)) {
      att.tripId = usedElsewhere.get(attId);
      continue;
    }
    removeAttachmentFile(att);
    delete db.attachments[attId];
  }
}

// A2: imagens de atas/apresentações referenciadas por URL (/api/attachments/<id>) são
// embutidas como data URL apenas no momento da exportação (docx/pptx), com checagem de acesso.
const EXPORT_IMAGE_MAX_BYTES = 8 * 1024 * 1024;
function inlineAttachmentImagesForExport(node, user, depth = 0) {
  if (!node || typeof node !== "object" || depth > 12) return;
  const entries = Array.isArray(node) ? node.map((v, i) => [i, v]) : Object.entries(node);
  for (const [k, v] of entries) {
    if (typeof v === "string") {
      if (!/^(dataUrl|imageDataUrl|src|logo|logoDataUrl|customLogo)$/i.test(String(k))) continue;
      const m = v.match(/^(?:https?:\/\/[^/]+)?\/api\/attachments\/([a-zA-Z0-9_]+)(?:[?#].*)?$/);
      if (!m) continue;
      const att = db.attachments[m[1]];
      if (!att || !/^image\/(png|jpe?g|gif|webp)$/i.test(String(att.mimeType || ""))) continue;
      const trip = db.trips[att.tripId];
      if (!getTripAccess(trip, user) && !isSuperAdminEmail(user?.email)) continue;
      try {
        const fp = attachmentFilePath(att);
        if (!fp) continue;
        const st = fs.statSync(fp);
        if (st.size > EXPORT_IMAGE_MAX_BYTES) continue;
        node[k] = `data:${String(att.mimeType).toLowerCase()};base64,${fs.readFileSync(fp).toString("base64")}`;
      } catch { /* mantém a URL: o gerador ignora */ }
    } else if (v && typeof v === "object") {
      inlineAttachmentImagesForExport(v, user, depth + 1);
    }
  }
}

function executeTripDeletion(tripId) {
  if (!tripId) return false;
  const existed = Boolean(db.trips[tripId]);
  deleteTripAttachmentsSafely(tripId);
  db.shares = (db.shares || []).filter(s => s.tripId !== tripId);
  if (Array.isArray(db.deletionRequests)) {
    for (const r of db.deletionRequests) {
      if (r && r.tripId === tripId && r.status === "pending") {
        r.status = "trip_deleted";
        r.resolvedAt = Date.now();
      }
    }
  }
  delete db.trips[tripId];
  return existed;
}

function processExpiredDeletionRequests() {
  if (!Array.isArray(db.deletionRequests) || !db.deletionRequests.length) return 0;
  const now = Date.now();
  let processed = 0;
  let dirty = false;
  for (const reqEntry of db.deletionRequests) {
    if (!reqEntry || reqEntry.status !== "pending") continue;
    if (!db.trips[reqEntry.tripId]) {
      reqEntry.status = "trip_deleted";
      reqEntry.resolvedAt = now;
      dirty = true;
      continue;
    }
    if (Number(reqEntry.expiresAt || 0) <= now) {
      reqEntry.status = "expired";
      reqEntry.resolvedAt = now;
      executeTripDeletion(reqEntry.tripId);
      auditLog("trip.deletion_auto_expired", {
        userId: reqEntry.ownerId || "",
        email: reqEntry.ownerEmail || "",
        detail: `Exclusão automática após 10 dias: "${reqEntry.tripName}" (${reqEntry.tripId}) solicitada por ${reqEntry.requestedByEmail}`
      });
      processed++;
      dirty = true;
    }
  }
  if (dirty) saveDb();
  return processed;
}

function getAppBaseUrl(req) {
  const sys = getGlobalConfig();
  if (sys.appBaseUrl) return sys.appBaseUrl;
  // v141: nunca usar X-Forwarded-Host aqui — o nginx repassa esse cabeçalho como o visitante
  // mandou, e ele montaria links de redefinição de senha apontando para outro site.
  const rawHost = String(req.headers.host || "").split(",")[0].trim();
  const safeHost = /^[a-z0-9.-]+(:\d+)?$/i.test(rawHost) ? rawHost : `127.0.0.1:${PORT}`;
  const rawProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim().toLowerCase();
  const proto = rawProto === "https" ? "https" : (rawProto === "http" ? "http" : (safeHost.startsWith("127.") || safeHost.startsWith("localhost") ? "http" : "https"));
  return `${proto}://${safeHost}`;
}

function getSendmailPath() {
  for (const p of ["/usr/sbin/sendmail", "/usr/bin/sendmail"]) {
    try { if (fs.existsSync(p)) return p; } catch {}
  }
  return "";
}

function isEmailTransportConfigured() {
  const sys = getGlobalConfig();
  if (sys.resendApiKey || sys.smtpHost || getSendmailPath()) return true;
  return process.env.DISABLE_DIRECT_MX !== "1";
}

/* v220 (B-06): a cópia antiga de extractEmailAddress foi removida — em JS a declaração
   posterior (seção de e-mail de entrada) já valia para o arquivo todo. */

function encodeRfc2047(str) {
  return `=?UTF-8?B?${Buffer.from(String(str || ""), "utf8").toString("base64")}?=`;
}

let cachedDkimInfo = null;
function ensureDkimKeypair() {
  if (cachedDkimInfo) return cachedDkimInfo;
  try {
    ensureDirs();
    const dkimPath = path.join(DATA_DIR, ".dkim.json");
    if (fs.existsSync(dkimPath)) {
      const parsed = JSON.parse(fs.readFileSync(dkimPath, "utf8"));
      if (parsed?.privateKeyPem && parsed?.publicKeyB64) {
        cachedDkimInfo = parsed;
        return cachedDkimInfo;
      }
    }
    const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
      modulusLength: 2048,
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" }
    });
    const pubB64 = publicKey
      .replace(/-----BEGIN PUBLIC KEY-----/g, "")
      .replace(/-----END PUBLIC KEY-----/g, "")
      .replace(/\s+/g, "");
    cachedDkimInfo = {
      selector: "myplan",
      privateKeyPem: privateKey,
      publicKeyB64: pubB64
    };
    fs.writeFileSync(dkimPath, JSON.stringify(cachedDkimInfo, null, 2), { encoding: "utf8", mode: 0o600 });
    return cachedDkimInfo;
  } catch {
    return null;
  }
}

function signMimeWithDkim(rawMime, domain) {
  const dkim = ensureDkimKeypair();
  const signDomain = String(domain || INBOUND_EMAIL_DOMAIN || "").trim().toLowerCase();
  if (!dkim || !signDomain) return rawMime;
  try {
    const sep = rawMime.indexOf("\r\n\r\n");
    if (sep === -1) return rawMime;
    const hdrPart = rawMime.slice(0, sep);
    let bodyPart = rawMime.slice(sep + 4);
    // Canonicalização relaxed do body (RFC 6376 §3.4.4)
    let canonBody = bodyPart
      .replace(/[ \t]+\r\n/g, "\r\n")
      .replace(/[ \t]+/g, " ")
      .replace(/(\r\n)+$/, "\r\n");
    if (!canonBody) canonBody = "\r\n";
    const bh = crypto.createHash("sha256").update(canonBody, "utf8").digest("base64");

    const hdrLines = hdrPart.split("\r\n");
    const targetHdrs = ["from", "to", "subject", "date", "message-id", "mime-version", "content-type"];
    const pickedNames = [];
    const canonHdrs = [];
    for (const hName of targetHdrs) {
      const found = hdrLines.find(l => l.toLowerCase().startsWith(hName + ":"));
      if (!found) continue;
      const idx = found.indexOf(":");
      const k = found.slice(0, idx).trim().toLowerCase();
      const v = found.slice(idx + 1).replace(/\r?\n[ \t]+/g, " ").replace(/[ \t]+/g, " ").trim();
      pickedNames.push(k);
      canonHdrs.push(`${k}:${v}`);
    }
    const ts = Math.floor(Date.now() / 1000);
    const dkimParams = `v=1; a=rsa-sha256; c=relaxed/relaxed; d=${signDomain}; s=${dkim.selector}; t=${ts}; h=${pickedNames.join(":")}; bh=${bh}; b=`;
    const toSign = [...canonHdrs, `dkim-signature:${dkimParams}`].join("\r\n");
    const signer = crypto.createSign("RSA-SHA256");
    signer.update(toSign, "utf8");
    const sigB64 = signer.sign(dkim.privateKeyPem, "base64");
    return `DKIM-Signature: ${dkimParams}${sigB64}\r\n${rawMime}`;
  } catch {
    return rawMime;
  }
}

function buildMimeEmail({ from, replyTo = "", to, subject, text, html, signDkim = false }) {
  const boundary = `=_mp_${crypto.randomBytes(10).toString("hex")}`;
  const cleanFrom = String(from || "").replace(/[\r\n]+/g, " ").trim();
  const fromAddr = extractEmailAddress(cleanFrom);
  const fromDomain = (fromAddr.split("@")[1] || INBOUND_EMAIL_DOMAIN || "myplan.digitalinpulse.com.br").trim();
  const cleanTo = extractEmailAddress(to);
  const cleanReplyTo = extractEmailAddress(replyTo);
  const b64Wrap = s => Buffer.from(String(s || ""), "utf8").toString("base64").replace(/.{1,76}/g, "$&\r\n").trimEnd();
  const headers = [
    `From: ${cleanFrom}`,
    ...(cleanReplyTo && cleanReplyTo !== fromAddr ? [`Reply-To: ${cleanReplyTo}`] : []),
    `To: ${cleanTo}`,
    `Subject: ${encodeRfc2047(subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${uid("msg.")}@${fromDomain}>`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`
  ];
  const raw = [
    ...headers,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    b64Wrap(text),
    "",
    `--${boundary}`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    b64Wrap(html),
    "",
    `--${boundary}--`,
    ""
  ].join("\r\n");
  return signDkim ? signMimeWithDkim(raw, fromDomain) : raw;
}

async function sendSmtpEmail({ host, port, secure, user, pass, from, replyTo = "", to, subject, text, html, connectTimeoutMs = 15000, signDkim = false, family = 0 }) {
  const useImplicitTls = secure === "1" || secure === "true" || (secure !== "0" && secure !== "false" && port === 465);
  const allowStartTls = secure !== "0" && secure !== "false";
  const ehloDomain = INBOUND_EMAIL_DOMAIN || "myplan.digitalinpulse.com.br";

  const makeReader = sock => {
    let buf = "";
    let lines = [];
    let waiter = null;
    const onData = chunk => {
      buf += chunk.toString("utf8");
      const parts = buf.split(/\r?\n/);
      buf = parts.pop() || "";
      for (const ln of parts) {
        if (!ln) continue;
        lines.push(ln);
        if (/^\d{3}(?: |$)/.test(ln) && waiter) {
          const code = parseInt(ln.slice(0, 3), 10);
          const full = lines.join("\n");
          lines = [];
          const w = waiter;
          waiter = null;
          w.resolve({ code, text: full });
        }
      }
    };
    const onErr = err => {
      if (waiter) {
        const w = waiter;
        waiter = null;
        w.reject(err);
      }
    };
    const onClose = () => {
      if (waiter) {
        const w = waiter;
        waiter = null;
        w.reject(new Error("Conexão SMTP encerrada inesperadamente."));
      }
    };
    sock.on("data", onData);
    sock.on("error", onErr);
    sock.on("close", onClose);
    return {
      readReply() {
        for (let i = 0; i < lines.length; i++) {
          if (/^\d{3}(?: |$)/.test(lines[i])) {
            const chunk = lines.slice(0, i + 1);
            lines = lines.slice(i + 1);
            return Promise.resolve({ code: parseInt(chunk[i].slice(0, 3), 10), text: chunk.join("\n") });
          }
        }
        return new Promise((resolve, reject) => { waiter = { resolve, reject }; });
      },
      detach() {
        sock.off("data", onData);
        sock.off("error", onErr);
        sock.off("close", onClose);
      }
    };
  };

  let sock = await new Promise((resolve, reject) => {
    const opts = useImplicitTls ? { host, port, servername: host } : { host, port };
    if (family === 4 || family === 6) opts.family = family;
    const s = useImplicitTls ? tls.connect(opts, () => resolve(s)) : net.connect(opts, () => resolve(s));
    s.setTimeout(connectTimeoutMs, () => {
      s.destroy(new Error(`Tempo esgotado conectando ao servidor de e-mail (${host}:${port}).`));
    });
    s.once("error", reject);
  });

  let reader = makeReader(sock);
  const cmd = async (line, expectedCodes) => {
    if (line !== null) sock.write(line + "\r\n");
    const r = await reader.readReply();
    if (!expectedCodes.includes(r.code)) {
      throw new Error(`Erro SMTP (${r.code}): ${r.text}`);
    }
    return r;
  };

  try {
    await cmd(null, [220]);
    let ehlo = await cmd(`EHLO ${ehloDomain}`, [250]);

    if (!useImplicitTls && allowStartTls && /STARTTLS/i.test(ehlo.text)) {
      try {
        await cmd("STARTTLS", [220]);
        reader.detach();
        sock = await new Promise((resolve, reject) => {
          // v218 (A-15): com usuário/senha, o certificado do servidor SMTP é sempre conferido
          // (SMTP_TLS_INSECURE=1 só para servidores internos com certificado próprio)
          const verifyCert = Boolean(user && pass) && process.env.SMTP_TLS_INSECURE !== "1";
          const ts = tls.connect({ socket: sock, servername: host, rejectUnauthorized: verifyCert }, () => resolve(ts));
          ts.setTimeout(connectTimeoutMs, () => ts.destroy(new Error("Tempo esgotado no STARTTLS.")));
          ts.once("error", reject);
        });
        reader = makeReader(sock);
        ehlo = await cmd(`EHLO ${ehloDomain}`, [250]);
      } catch (tlsErr) {
        if (user && pass) throw tlsErr;
      }
    }

    if (user && pass) {
      const cleanPass = /gmail\.com$/i.test(String(host || "").trim())
        ? String(pass).replace(/\s+/g, "")
        : String(pass);
      if (/\bAUTH\b[^\n]*\bPLAIN\b/i.test(ehlo.text)) {
        const authB64 = Buffer.from(`\0${user}\0${cleanPass}`, "utf8").toString("base64");
        await cmd(`AUTH PLAIN ${authB64}`, [235]);
      } else {
        await cmd("AUTH LOGIN", [334]);
        await cmd(Buffer.from(user, "utf8").toString("base64"), [334]);
        await cmd(Buffer.from(cleanPass, "utf8").toString("base64"), [235]);
      }
    }

    // Alinhar remetente com a conta autenticada (evita 553 Sender address rejected na Hostinger/Gmail/Outlook)
    let effectiveFrom = from;
    if (user && user.includes("@")) {
      const fromAddr = extractEmailAddress(from).toLowerCase();
      const userAddr = extractEmailAddress(user).toLowerCase();
      const isAutoNoReply = fromAddr.startsWith("no-reply@");
      const fromDomain = fromAddr.split("@")[1] || "";
      const userDomain = userAddr.split("@")[1] || "";
      if (!fromAddr || isAutoNoReply || (fromDomain !== userDomain && /gmail\.com|hostinger\.com|outlook\.com|office365\.com|yahoo\.com|titan\.email/i.test(host))) {
        const dispMatch = String(from || "").match(/^([^<]+)</);
        const dispName = (dispMatch ? dispMatch[1].trim() : "Ziza") || "Ziza";
        effectiveFrom = `${dispName} <${userAddr}>`;
      }
    }

    await cmd(`MAIL FROM:<${extractEmailAddress(effectiveFrom)}>`, [250]);
    await cmd(`RCPT TO:<${extractEmailAddress(to)}>`, [250, 251]);
    await cmd("DATA", [354]);
    const mime = buildMimeEmail({ from: effectiveFrom, replyTo, to, subject, text, html, signDkim });
    const stuffed = mime.replace(/^\./gm, "..");
    sock.write(stuffed + (stuffed.endsWith("\r\n") ? "" : "\r\n") + ".\r\n");
    await cmd(null, [250]);
    try { await cmd("QUIT", [221]); } catch {}
  } finally {
    try { reader.detach(); } catch {}
    try { sock.end(); } catch {}
  }
}

function writeMailAuditFile({ to, subject, transport, status, error = "" }) {
  try {
    ensureDirs();
    const day = new Date().toISOString().slice(0, 10);
    const logPath = path.join(MAIL_LOGS_DIR, `mail-${day}.log`);
    const entry = JSON.stringify({
      ts: new Date().toISOString(),
      to: maskEmail(extractEmailAddress(to)),
      subject: String(subject || "").slice(0, 100),
      transport,
      status,
      ...(error ? { error: String(error).slice(0, 200) } : {})
    });
    fs.appendFileSync(logPath, entry + "\n", "utf8");
  } catch {}
}

/** v127: assina com DKIM automaticamente quando a chave pública do seletor está publicada no DNS. */
let dkimDnsCache = { ok: false, exp: 0 };
async function isDkimPublishedInDns() {
  if (process.env.ENABLE_DKIM === "0") return false;
  const now = Date.now();
  if (dkimDnsCache.exp > now) return dkimDnsCache.ok;
  let ok = false;
  try {
    const dkim = ensureDkimKeypair();
    if (dkim && INBOUND_EMAIL_DOMAIN) {
      const recs = await dns.resolveTxt(`${dkim.selector || "myplan"}._domainkey.${INBOUND_EMAIL_DOMAIN}`);
      const joined = recs.map(r => r.join("")).join(" ").replace(/\s+/g, "");
      ok = joined.includes(`p=${dkim.publicKeyB64}`);
    }
  } catch {}
  dkimDnsCache = { ok, exp: now + (ok ? 3600 : 600) * 1000 };
  return ok;
}

async function sendDirectMxEmail({ from, replyTo = "", to, subject, text, html }) {
  const rcptAddr = extractEmailAddress(to);
  const atIdx = rcptAddr.lastIndexOf("@");
  const rcptDomain = atIdx > 0 ? rcptAddr.slice(atIdx + 1).trim().toLowerCase() : "";
  if (!rcptDomain) throw new Error("Domínio de destinatário inválido.");

  const overrideHost = (process.env.DIRECT_MX_OVERRIDE_HOST || "").trim();
  const overridePort = parseInt(process.env.DIRECT_MX_OVERRIDE_PORT || "25", 10) || 25;

  let mxTargets = [];
  if (overrideHost) {
    mxTargets = [{ exchange: overrideHost, priority: 0, port: overridePort }];
  } else {
    try {
      const records = await dns.resolveMx(rcptDomain);
      if (Array.isArray(records) && records.length) {
        const hasNullMx = records.some(r => r && (r.exchange === "." || r.exchange === ""));
        if (hasNullMx) {
          throw new Error(`O domínio ${rcptDomain} não aceita recebimento de e-mails (Null MX).`);
        }
        mxTargets = records
          .filter(r => r && r.exchange && r.exchange !== ".")
          .sort((a, b) => (a.priority || 0) - (b.priority || 0))
          .slice(0, 2)
          .map(r => ({ exchange: r.exchange, priority: r.priority || 0, port: 25 }));
      }
    } catch (dnsErr) {
      if (dnsErr && /Null MX/.test(String(dnsErr.message || ""))) throw dnsErr;
      if (dnsErr && (dnsErr.code === "ENOTFOUND" || dnsErr.code === "NXDOMAIN")) {
        throw new Error(`Domínio de e-mail inexistente (${rcptDomain}).`);
      }
    }
    if (!mxTargets.length) {
      mxTargets = [{ exchange: rcptDomain, priority: 0, port: 25 }];
    }
  }

  const directFrom = `Ziza <no-reply@${INBOUND_EMAIL_DOMAIN}>`;
  const dkimPublished = overrideHost ? false : await isDkimPublishedInDns();
  let lastErr = null;
  for (const mx of mxTargets) {
    try {
      await sendSmtpEmail({
        host: mx.exchange,
        port: mx.port,
        secure: "starttls",
        user: "",
        pass: "",
        from: from && !/@myplan\.app>?\s*$/i.test(from) ? from : directFrom,
        replyTo,
        to: rcptAddr,
        subject,
        text,
        html,
        connectTimeoutMs: 6000,
        // v131: o SPF do subdomínio autoriza só o IPv4 da VPS; por IPv6 o Gmail rejeita (5.7.26)
        family: overrideHost || process.env.DIRECT_MX_IPV6 === "1" ? 0 : 4,
        signDkim: process.env.ENABLE_DKIM === "1" || Boolean(overrideHost) || dkimPublished
      });
      return { transport: "direct-mx", mxHost: mx.exchange };
    } catch (err) {
      lastErr = err;
      // Se o servidor remoto rejeitou explicitamente com 5xx (ex: 550 usuário inexistente ou política SPF), não adianta tentar MX secundário do mesmo provedor
      if (/Erro SMTP \(5\d\d\)/.test(String(err?.message || ""))) break;
    }
  }
  const msg = String(lastErr?.message || "Falha na entrega direta MX");
  if (/Tempo esgotado|ECONNREFUSED|EACCES|ENETUNREACH/i.test(msg)) {
    throw new Error("A hospedagem bloqueou a porta 25 de saída para entrega direta. Configure uma conta SMTP (porta 465/587) ou Resend API no painel Super Admin.");
  }
  if (/5\.7\.26|SPF|DKIM|unauthenticated/i.test(msg)) {
    throw new Error(`O servidor ${rcptDomain} recusou a mensagem por autenticação (SPF/DKIM) de ${INBOUND_EMAIL_DOMAIN}. Configure uma conta SMTP autenticada no Super Admin. Detalhe: ${msg.replace(/\s+/g, " ").slice(0, 160)}`);
  }
  throw lastErr || new Error(msg);
}

async function sendTransactionalEmail({ to, subject, text, html, replyTo = "" }) {
  const sys = getGlobalConfig();
  let primaryError = null;
  if (sys.resendApiKey) {
    try {
      const payload = {
        from: sys.smtpFrom,
        to: [extractEmailAddress(to)],
        subject,
        text,
        html,
        ...(replyTo ? { reply_to: extractEmailAddress(replyTo) } : {})
      };
      const resp = await fetchWithTimeout("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${sys.resendApiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      }, 15000);
      if (!resp.ok) {
        const errBody = await resp.text().catch(() => "");
        throw new Error(`Resend HTTP ${resp.status}: ${errBody.slice(0, 200)}`);
      }
      writeMailAuditFile({ to, subject, transport: "resend", status: "sent" });
      return { transport: "resend" };
    } catch (err) {
      writeMailAuditFile({ to, subject, transport: "resend", status: "failed", error: err.message });
      if (!sys.smtpHost && (process.env.DISABLE_DIRECT_MX === "1")) throw err;
      primaryError = primaryError || err; // v127: tenta o próximo transporte em vez de perder o e-mail
    }
  }

  if (sys.smtpHost) {
    try {
      await sendSmtpEmail({
        host: sys.smtpHost,
        port: Number.isFinite(sys.smtpPort) && sys.smtpPort > 0 ? sys.smtpPort : 587,
        secure: sys.smtpSecure,
        user: sys.smtpUser,
        pass: sys.smtpPass,
        from: sys.smtpFrom,
        replyTo,
        to,
        subject,
        text,
        html
      });
      writeMailAuditFile({ to, subject, transport: "smtp", status: "sent" });
      return { transport: "smtp" };
    } catch (err) {
      writeMailAuditFile({ to, subject, transport: "smtp", status: "failed", error: err.message });
      if (process.env.DISABLE_DIRECT_MX === "1") throw err;
      primaryError = primaryError || err; // v127: SMTP fora do ar não impede a entrega direta
    }
  }

  const sendmail = getSendmailPath();
  if (sendmail) {
    try {
      const mime = buildMimeEmail({ from: sys.smtpFrom, replyTo, to, subject, text, html, signDkim: true });
      await new Promise((resolve, reject) => {
        const child = execFile(sendmail, ["-t", "-i"], err => (err ? reject(err) : resolve()));
        child.stdin.end(mime);
      });
      writeMailAuditFile({ to, subject, transport: "sendmail", status: "sent" });
      return { transport: "sendmail" };
    } catch (err) {
      writeMailAuditFile({ to, subject, transport: "sendmail", status: "failed", error: err.message });
    }
  }

  if (process.env.DISABLE_DIRECT_MX !== "1") {
    try {
      // Na contingência (SMTP/Resend falhou) usa o remetente do próprio subdomínio, cujo SPF autoriza o IP da VPS
      const mxFrom = primaryError ? "" : sys.smtpFrom;
      const mxRes = await sendDirectMxEmail({ from: mxFrom, replyTo, to, subject, text, html });
      writeMailAuditFile({ to, subject, transport: `direct-mx (${mxRes.mxHost})${primaryError ? " fallback" : ""}`, status: "sent" });
      return { transport: primaryError ? "direct-mx-fallback" : "direct-mx", ...(primaryError ? { primaryError: String(primaryError.message || primaryError).slice(0, 300) } : {}) };
    } catch (err) {
      writeMailAuditFile({ to, subject, transport: "direct-mx", status: "failed", error: err.message });
      throw primaryError ? new Error(`${primaryError.message} | contingência: ${err.message}`) : err;
    }
  }
  if (primaryError) throw primaryError;

  writeMailAuditFile({ to, subject, transport: "none", status: "not_configured" });
  throw new Error("EMAIL_NOT_CONFIGURED");
}

function normalizeEmailLang(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (s.startsWith("en")) return "en-US";
  if (s.startsWith("es")) return "es";
  if (s.startsWith("fr")) return "fr";
  if (s.startsWith("it")) return "it";
  if (s.startsWith("de")) return "de";
  if (s.startsWith("zh")) return "zh-CN";
  return "pt-BR";
}

function buildProjectInviteEmail({ lang, inviterName, projectName, mode, role, inviteUrl }) {
  const L = normalizeEmailLang(lang);
  const isPro = mode === "professional";
  const isViewer = role === "viewer";
  const copy = {
    "pt-BR": {
      modeLbl: isPro ? "Modo Profissional" : "Modo Pessoal",
      roleLbl: isViewer ? "Visualizador (somente leitura)" : "Editor (pode editar e colaborar)",
      subject: `Ziza — ${inviterName} convidou você para "${projectName}"`,
      heading: "Convite para colaborar no Ziza",
      intro: `${inviterName} convidou você para participar do planejamento`,
      explain: "Você poderá acompanhar o cronograma, cartões, documentos e atualizações em tempo real diretamente no aplicativo.",
      cta: "Abrir Ziza e Aceitar Convite",
      footer: "Se você ainda não tem conta, basta criar uma conta gratuita com este mesmo e-mail para aceitar automaticamente."
    },
    "en-US": {
      modeLbl: isPro ? "Professional Mode" : "Personal Mode",
      roleLbl: isViewer ? "Viewer (read-only)" : "Editor (can edit and collaborate)",
      subject: `Ziza — ${inviterName} invited you to "${projectName}"`,
      heading: "You're invited to collaborate on Ziza",
      intro: `${inviterName} invited you to join the project`,
      explain: "You will be able to view and collaborate on schedules, cards, documents, and real-time updates directly in the app.",
      cta: "Open Ziza & Accept Invite",
      footer: "If you don't have an account yet, simply sign up with this same email address to accept your invite."
    },
    "es": {
      modeLbl: isPro ? "Modo Profesional" : "Modo Personal",
      roleLbl: isViewer ? "Lector (solo lectura)" : "Editor (puede editar y colaborar)",
      subject: `Ziza — ${inviterName} te invitó a "${projectName}"`,
      heading: "Invitación para colaborar en Ziza",
      intro: `${inviterName} te invitó a participar en el proyecto`,
      explain: "Podrás consultar el cronograma, tarjetas, documentos y actualizaciones en tiempo real directamente en la aplicación.",
      cta: "Abrir Ziza y Aceptar Invitación",
      footer: "Si aún no tienes cuenta, crea una cuenta gratuita con este mismo correo electrónico para aceptar la invitación."
    },
    "fr": {
      modeLbl: isPro ? "Mode Professionnel" : "Mode Personnel",
      roleLbl: isViewer ? "Lecteur (lecture seule)" : "Éditeur (peut modifier et collaborer)",
      subject: `Ziza — ${inviterName} vous a invité à "${projectName}"`,
      heading: "Invitation à collaborer sur Ziza",
      intro: `${inviterName} vous a invité à rejoindre le projet`,
      explain: "Vous pourrez suivre le planning, les cartes, les documents et les mises à jour en temps réel dans l'application.",
      cta: "Ouvrir Ziza et Accepter l'Invitation",
      footer: "Si vous n'avez pas encore de compte, créez un compte gratuit avec cette même adresse e-mail."
    },
    "it": {
      modeLbl: isPro ? "Modalità Professionale" : "Modalità Personale",
      roleLbl: isViewer ? "Visualizzatore (sola lettura)" : "Editor (può modificare e collaborare)",
      subject: `Ziza — ${inviterName} ti ha invitato a "${projectName}"`,
      heading: "Invito a collaborare su Ziza",
      intro: `${inviterName} ti ha invitato a partecipare al progetto`,
      explain: "Potrai seguire il programma, le schede, i documenti e gli aggiornamenti in tempo reale direttamente nell'app.",
      cta: "Apri Ziza e Accetta l'Invito",
      footer: "Se non hai ancora un account, registrati gratuitamente con questo stesso indirizzo email."
    },
    "de": {
      modeLbl: isPro ? "Professioneller Modus" : "Persönlicher Modus",
      roleLbl: isViewer ? "Betrachter (nur lesen)" : "Bearbeiter (kann bearbeiten und mitarbeiten)",
      subject: `Ziza — ${inviterName} hat dich zu "${projectName}" eingeladen`,
      heading: "Einladung zur Zusammenarbeit in Ziza",
      intro: `${inviterName} hat dich eingeladen, dem Projekt beizutreten`,
      explain: "Du kannst Zeitpläne, Karten, Dokumente und Echtzeit-Updates direkt in der App einsehen und bearbeiten.",
      cta: "Ziza öffnen & Einladung annehmen",
      footer: "Wenn du noch kein Konto hast, registriere dich einfach mit dieser E-Mail-Adresse."
    },
    "zh-CN": {
      modeLbl: isPro ? "专业模式" : "个人模式",
      roleLbl: isViewer ? "查看者（仅查看）" : "编辑者（可编辑和协作）",
      subject: `Ziza — ${inviterName} 邀请您加入「${projectName}」`,
      heading: "Ziza 协作邀请",
      intro: `${inviterName} 邀请您加入项目`,
      explain: "您可以直接在应用中查看和协作管理日程、卡片、文档和实时更新。",
      cta: "打开 Ziza 并接受邀请",
      footer: "如果您还没有账号，请使用此邮箱免费注册即可自动接受邀请。"
    }
  }[L];

  const text = [
    copy.heading,
    "",
    `${copy.intro}: "${projectName}" (${copy.modeLbl})`,
    `${copy.roleLbl}`,
    "",
    copy.explain,
    "",
    `${copy.cta}: ${inviteUrl}`,
    "",
    copy.footer
  ].join("\n");

  const html = `
    <div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:560px;margin:0 auto;padding:28px;background:#ffffff;color:#0f172a;border-radius:14px;border:1px solid #e2e8f0">
      <div style="display:inline-block;padding:4px 10px;border-radius:999px;background:#eff6ff;color:#1d4ed8;font-size:12px;font-weight:700;margin-bottom:14px">${escapeHtml(copy.modeLbl)}</div>
      <h2 style="margin:0 0 12px;color:#0f172a;font-size:20px;line-height:1.3">${escapeHtml(copy.heading)}</h2>
      <p style="margin:0 0 12px;line-height:1.6;color:#334155;font-size:15px">
        ${escapeHtml(copy.intro)} <strong style="color:#0f172a">"${escapeHtml(projectName)}"</strong>.
      </p>
      <div style="padding:10px 14px;border-radius:10px;background:#f8fafc;border:1px solid #e2e8f0;margin:0 0 16px;color:#475569;font-size:13px">
        ${escapeHtml(copy.roleLbl)}
      </div>
      <p style="margin:0 0 22px;line-height:1.6;color:#475569;font-size:14px">${escapeHtml(copy.explain)}</p>
      <p style="margin:0 0 22px">
        <a href="${escapeHtml(inviteUrl)}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px">${escapeHtml(copy.cta)}</a>
      </p>
      <p style="margin:0;font-size:12px;color:#64748b;line-height:1.5">${escapeHtml(copy.footer)}</p>
    </div>
  `;
  return { subject: copy.subject, text, html };
}

async function sendProjectInviteEmail({ req, trip, share, inviterUser }) {
  const mode = getTripMode(trip);
  const projectName = String(trip.name || trip.data?.title || (mode === "professional" ? "Projeto" : "Planejamento"));
  const inviterName = String(inviterUser?.nickname || inviterUser?.name || inviterUser?.email || "Ziza").trim();
  const baseUrl = getAppBaseUrl(req);
  const inviteUrl = `${baseUrl}/?project=${encodeURIComponent(trip.id)}&mode=${encodeURIComponent(mode)}&invite=${encodeURIComponent(share.id)}`;
  const lang = req?.headers?.["x-myplan-lang"] || inviterUser?.preferences?.lang || "pt-BR";
  const { subject, text, html } = buildProjectInviteEmail({
    lang,
    inviterName,
    projectName,
    mode,
    role: share.role,
    inviteUrl
  });
  const ts = Date.now();
  try {
    const resMail = await sendTransactionalEmail({
      to: share.targetEmail,
      replyTo: inviterUser?.email || "",
      subject,
      text,
      html
    });
    const emailStatus = { status: "sent", transport: resMail?.transport || "smtp", error: "", timestamp: ts };
    share.emailLog = emailStatus;
    auditLog("share.invite_email_sent", {
      userId: inviterUser?.id || "",
      email: inviterUser?.email || "",
      ip: req ? getClientIp(req) : "",
      detail: `Convite enviado para ${share.targetEmail} (${projectName}) via ${emailStatus.transport}`
    });
    return { ...emailStatus, inviteUrl };
  } catch (err) {
    const errMsg = String(err?.message || "Falha ao enviar e-mail");
    const emailStatus = { status: "failed", transport: "none", error: errMsg, timestamp: ts };
    share.emailLog = emailStatus;
    auditLog("share.invite_email_failed", {
      userId: inviterUser?.id || "",
      email: inviterUser?.email || "",
      ip: req ? getClientIp(req) : "",
      detail: `Falha ao enviar convite para ${share.targetEmail} (${projectName}): ${errMsg.slice(0, 180)}`
    });
    return { ...emailStatus, inviteUrl };
  }
}

/* ---------- EMAIL-TO-CARD (ENDEREÇO ÚNICO POR PROJETO & WEBHOOK INBOUND) ---------- */
/** v153: "Planejamento F-39 2027" -> "planejamento_f-39_2027" (espa\u00e7os viram "_", h\u00edfens ficam). */
function slugifyInboundLocalPart(name, maxLen = 40) {
  const clean = String(name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\s_]+/g, "_")
    .replace(/[^a-z0-9_-]+/g, "")
    .replace(/_{2,}/g, "_")
    .replace(/-{2,}/g, "-")
    .slice(0, maxLen)
    .replace(/^[_-]+|[_-]+$/g, "");
  return clean || "projeto";
}
const inboundLocalPart = addr => String(addr || "").trim().toLowerCase().split("@")[0] || "";
const inboundDomainOf = addr => String(addr || "").trim().toLowerCase().split("@")[1] || "";

function formatDateYYYYMMDD(ms) {
  const d = new Date(Number(ms) || Date.now());
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}${m}${day}`;
}

function isInboundEmailTaken(addr, excludeTripId = "") {
  const low = String(addr || "").trim().toLowerCase();
  if (!low) return false;
  // v153: o mesmo prefixo vale em todos os domínios aceitos — conflito é pelo prefixo.
  const local = inboundLocalPart(low);
  const accepted = INBOUND_ACCEPTED_DOMAINS.has(inboundDomainOf(low));
  return Object.values(db.trips || {}).some(t => {
    if (!t || t.id === excludeTripId) return false;
    const cur = String(t.inboundEmail || "").trim().toLowerCase();
    if (cur === low) return true;
    return accepted && INBOUND_ACCEPTED_DOMAINS.has(inboundDomainOf(cur)) && inboundLocalPart(cur) === local;
  });
}

function generateUniqueInboundEmail(projectName, createdAtMs = Date.now(), excludeTripId = "") {
  const baseSlug = slugifyInboundLocalPart(projectName);
  const cand1 = `${baseSlug}@${INBOUND_CARD_DOMAIN}`;
  if (!isInboundEmailTaken(cand1, excludeTripId)) return cand1;

  const ymd = formatDateYYYYMMDD(createdAtMs);
  const cand2 = `${baseSlug}_${ymd}@${INBOUND_CARD_DOMAIN}`;
  if (!isInboundEmailTaken(cand2, excludeTripId)) return cand2;

  for (let n = 2; n <= 999; n++) {
    const candN = `${baseSlug}_${ymd}-${n}@${INBOUND_CARD_DOMAIN}`;
    if (!isInboundEmailTaken(candN, excludeTripId)) return candN;
  }
  const rnd = crypto.randomBytes(2).toString("hex");
  return `${baseSlug}_${ymd}-${rnd}@${INBOUND_CARD_DOMAIN}`;
}

function ensureTripInboundEmail(trip) {
  if (!trip || typeof trip !== "object") return false;
  let changed = false;
  const curEmail = String(trip.inboundEmail || "").trim().toLowerCase();
  const hasPlaceholderDomain = INBOUND_CARD_DOMAIN !== "in.myplan.app" && curEmail.endsWith("@in.myplan.app");
  // v153: endereço num domínio antigo aceito passa a exibir o domínio novo (mesmo prefixo; o antigo
  // continua recebendo, pois todos os domínios aceitos roteiam pelo prefixo).
  if (curEmail && curEmail.includes("@") && !hasPlaceholderDomain) {
    const curDomain = inboundDomainOf(curEmail);
    if (curDomain !== INBOUND_CARD_DOMAIN && INBOUND_ACCEPTED_DOMAINS.has(curDomain)) {
      const moved = `${inboundLocalPart(curEmail)}@${INBOUND_CARD_DOMAIN}`;
      if (!isInboundEmailTaken(moved, trip.id)) { trip.inboundEmail = moved; changed = true; }
    }
  }
  if (!curEmail || !curEmail.includes("@") || hasPlaceholderDomain) {
    const customPrefix = hasPlaceholderDomain ? curEmail.split("@")[0] : "";
    if (customPrefix && !isInboundEmailTaken(`${customPrefix}@${INBOUND_CARD_DOMAIN}`, trip.id)) {
      trip.inboundEmail = `${customPrefix}@${INBOUND_CARD_DOMAIN}`;
    } else {
      trip.inboundEmail = generateUniqueInboundEmail(
        trip.name || trip.data?.title || "projeto",
        trip.createdAt || Date.now(),
        trip.id
      );
    }
    changed = true;
  }
  if (typeof trip.inboundEmailEnabled !== "boolean") {
    trip.inboundEmailEnabled = true;
    changed = true;
  }
  if (typeof trip.inboundListId !== "string") {
    trip.inboundListId = "";
    changed = true;
  }
  return changed;
}

function ensureAllTripsInboundEmails() {
  let changed = false;
  for (const trip of Object.values(db.trips || {})) {
    if (ensureTripInboundEmail(trip)) changed = true;
  }
  if (changed) saveDb();
}

function extractRecipientAddresses(raw) {
  const out = [];
  const pushStr = (s) => {
    const matches = String(s || "").match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g);
    if (matches) matches.forEach(m => out.push(m.toLowerCase()));
  };
  if (Array.isArray(raw)) {
    raw.forEach(item => {
      if (typeof item === "string") pushStr(item);
      else if (item && typeof item === "object") pushStr(item.Email || item.email || item.address || "");
    });
  } else if (raw && typeof raw === "object") {
    pushStr(raw.Email || raw.email || raw.address || "");
  } else {
    pushStr(raw);
  }
  return [...new Set(out)];
}

function normalizeInboundWebhookPayload(body) {
  // Suporta: Cloudflare Email Routing Worker, Resend Inbound, Mailgun Routes, Postmark Inbound, SendGrid Inbound Parse e JSON genérico
  const src = (body && body.type === "email.received" && body.data && typeof body.data === "object")
    ? body.data
    : (body || {});

  const recipients = [
    ...extractRecipientAddresses(src.to),
    ...extractRecipientAddresses(src.To),
    ...extractRecipientAddresses(src.ToFull),
    ...extractRecipientAddresses(src.OriginalRecipient),
    ...extractRecipientAddresses(src.recipient),
    ...extractRecipientAddresses(src["delivered-to"]),
    ...extractRecipientAddresses(src.deliveredTo),
    ...extractRecipientAddresses(src.envelope?.to)
  ];
  const uniqueTo = [...new Set(recipients)];

  const rawFrom = src.FromFull
    ? `${src.FromFull.Name ? src.FromFull.Name + " " : ""}<${src.FromFull.Email || ""}>`.trim()
    : (src.from || src.From || src.sender || src.Sender || "remetente@externo");
  const from = String(Array.isArray(rawFrom) ? rawFrom[0] : rawFrom).trim().slice(0, 180) || "remetente@externo";

  const subject = String(src.subject || src.Subject || "").trim().slice(0, 180);
  const rawText = String(
    src["stripped-text"] || src.StrippedTextReply || src.text || src.TextBody || src["body-plain"] || ""
  ).trim();
  const rawHtml = String(src.html || src.HtmlBody || src["body-html"] || "").trim();
  const cleanBody = cleanInboundBodyText(rawText || (rawHtml ? stripHtmlToText(rawHtml) : ""));

  const rawAtts = Array.isArray(src.attachments) ? src.attachments : (Array.isArray(src.Attachments) ? src.Attachments : []);
  const attachments = rawAtts
    .filter(a => a && typeof a === "object")
    .map(a => ({
      fileName: String(a.filename || a.fileName || a.Name || a.name || "anexo").trim(),
      mimeType: String(a.contentType || a.mimeType || a.ContentType || a.type || "application/octet-stream").trim(),
      base64Data: String(a.content || a.Content || a.base64Data || a.data || "").replace(/^data:[^;]+;base64,/, "")
    }))
    .filter(a => a.base64Data.length > 0);

  const headers = {};
  const hdrSrc = src.headers && typeof src.headers === "object" ? src.headers : {};
  const hdrList = Array.isArray(hdrSrc) ? hdrSrc : Object.entries(hdrSrc).map(([Name, Value]) => ({ Name, Value }));
  for (const h of hdrList) {
    const k = String(h?.Name || h?.name || h?.[0] || "").trim().toLowerCase();
    if (k) headers[k] = String(h?.Value ?? h?.value ?? h?.[1] ?? "");
  }
  for (const k of ["auto-submitted", "precedence", "x-autoreply", "x-autorespond", "x-auto-response-suppress"]) {
    if (src[k] !== undefined && headers[k] === undefined) headers[k] = String(src[k]);
  }
  return { toList: uniqueTo, from, subject, text: cleanBody, attachments, headers };
}

/* v153: respostas automáticas (férias, "fora do escritório", devoluções) não viram cartões
   — evita loops de e-mail e enxurrada de avisos. */
function isInboundAutoReply(norm, envelopeFrom = "") {
  const h = norm?.headers || {};
  const auto = String(h["auto-submitted"] || "").trim().toLowerCase();
  if (auto && auto !== "no") return true;
  if (/^(auto_reply|bulk|junk)$/i.test(String(h["precedence"] || "").trim())) return true;
  if (String(h["x-autoreply"] || h["x-autorespond"] || "").trim()) return true;
  if (/\b(oof|autoreply)\b/i.test(String(h["x-auto-response-suppress"] || "")) && /^(auto|automatic|out of office|resposta autom|respuesta autom|abwesend|r[ée]ponse automatique|risposta automatica)/i.test(String(norm?.subject || ""))) return true;
  const sender = extractEmailAddress(norm?.from || "") || extractEmailAddress(envelopeFrom || "");
  if (/^(mailer-daemon|postmaster)@/i.test(sender)) return true;
  const subj = String(norm?.subject || "").trim();
  return /^(out of office|automatic reply|auto(matic)?[- ]?reply|resposta autom[áa]tica|respuesta autom[áa]tica|r[ée]ponse automatique|risposta automatica|abwesenheitsnotiz|automatische antwort|undeliverable|delivery status notification|mail delivery (failed|failure)|returned mail|n[ãa]o foi poss[íi]vel entregar)\b/i.test(subj);
}

function findTripForInboundRecipients(toList) {
  if (!Array.isArray(toList) || !toList.length) return null;
  const lowSet = new Set(toList.map(x => String(x || "").trim().toLowerCase()).filter(Boolean));
  const trips = Object.values(db.trips || {}).filter(Boolean);
  // 1. Match exato pelo inboundEmail completo (ou pelo local-part no domínio oficial)
  for (const t of trips) {
    ensureTripInboundEmail(t);
    const full = String(t.inboundEmail || "").trim().toLowerCase();
    if (full && lowSet.has(full)) return t;
  }
  // 1b. v153: mesmo prefixo em qualquer domínio aceito (domínio antigo e novo recebem juntos)
  for (const rcpt of lowSet) {
    if (!INBOUND_ACCEPTED_DOMAINS.has(inboundDomainOf(rcpt))) continue;
    const local = inboundLocalPart(rcpt);
    const byLocal = local && trips.find(t => {
      const cur = String(t.inboundEmail || "").trim().toLowerCase();
      return INBOUND_ACCEPTED_DOMAINS.has(inboundDomainOf(cur)) && inboundLocalPart(cur) === local;
    });
    if (byLocal) return byLocal;
  }
  // 2. Match por subaddressing (+prefixo@qualquerdominio) ou local-part idêntico
  for (const rcpt of lowSet) {
    const local = rcpt.split("@")[0] || "";
    const plusIdx = local.indexOf("+");
    if (plusIdx > 0) {
      const tag = local.slice(plusIdx + 1).trim();
      if (tag) {
        const byTag = trips.find(t => String(t.inboundEmail || "").split("@")[0].toLowerCase() === tag);
        if (byTag) return byTag;
      }
    }
  }
  return null;
}

/* ---------- C2: POLÍTICA DE REMETENTES DO EMAIL-TO-CARD ---------- */
const INBOUND_SENDER_POLICIES = new Set(["members", "any"]);
// v153: 20 por hora e 100 por dia por projeto (ajustáveis no .env)
const INBOUND_MAX_CARDS_PER_HOUR = Math.max(5, parseInt(process.env.INBOUND_MAX_CARDS_PER_HOUR || "20", 10) || 20);
const INBOUND_MAX_CARDS_PER_DAY = Math.max(10, parseInt(process.env.INBOUND_MAX_CARDS_PER_DAY || "100", 10) || 100);
const INBOUND_MAX_TOTAL_ATTACHMENT_BYTES = 25 * 1024 * 1024;

function extractEmailAddress(raw) {
  const s = String(raw || "");
  const angle = s.match(/<\s*([^<>\s@]+@[^<>\s@]+)\s*>/);
  if (angle) return angle[1].trim().toLowerCase();
  const plain = s.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  return plain ? plain[0].trim().toLowerCase() : "";
}

function normalizeInboundAllowedSenders(list) {
  const arr = Array.isArray(list) ? list : String(list || "").split(/[\s,;]+/);
  const out = [];
  for (const raw of arr) {
    const v = String(raw || "").trim().toLowerCase();
    if (!v) continue;
    // Aceita e-mail completo ou domínio inteiro (@empresa.com.br)
    if (/^@[a-z0-9.-]+\.[a-z]{2,}$/.test(v) || /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(v)) {
      if (!out.includes(v)) out.push(v);
    }
    if (out.length >= 100) break;
  }
  return out;
}

/** E-mails autorizados: dono + membros aceitos + e-mails secundários verificados + identidades associadas + lista manual. */
function getTripAllowedSenderEmails(trip) {
  const emails = new Set();
  if (!trip) return emails;
  const addUser = (u) => {
    if (!u) return;
    getLinkedUserIdentitySet(u, trip).emails.forEach(e => emails.add(String(e || "").trim().toLowerCase()));
  };
  const owner = db.users[trip.ownerId];
  addUser(owner);
  // v125: e-mails secundários que o próprio dono cadastrou (mesmo antes de verificar) valem para os projetos DELE.
  (Array.isArray(owner?.secondaryEmails) ? owner.secondaryEmails : []).forEach(se => {
    const e = String(se?.email || se || "").trim().toLowerCase();
    if (e) emails.add(e);
  });
  (db.shares || []).forEach(s => {
    // Convites pendentes também valem: o dono escolheu esse endereço para o projeto. Recusados não.
    if (!s || s.tripId !== trip.id || (s.status !== "accepted" && s.status !== "pending")) return;
    if (s.targetEmail) emails.add(String(s.targetEmail).trim().toLowerCase());
    if (s.targetUserId) addUser(db.users[s.targetUserId]);
  });
  emails.delete("");
  return emails;
}

function isInboundSenderAllowed(trip, senderRaw) {
  const policy = INBOUND_SENDER_POLICIES.has(trip?.inboundSenderPolicy) ? trip.inboundSenderPolicy : "members";
  if (policy === "any") return true;
  const addr = extractEmailAddress(senderRaw);
  if (!addr) return false;
  if (getTripAllowedSenderEmails(trip).has(addr)) return true;
  const allowList = normalizeInboundAllowedSenders(trip.inboundAllowedSenders);
  const domain = "@" + addr.split("@")[1];
  return allowList.includes(addr) || allowList.includes(domain);
}

function processInboundEmailPayload(rawPayload, { forcedTripId = "", envelopeFrom = "" } = {}) {
  const norm = normalizeInboundWebhookPayload(rawPayload);
  let trip = forcedTripId ? db.trips[forcedTripId] : null;
  if (!trip && norm.toList.length) {
    trip = findTripForInboundRecipients(norm.toList);
  }
  if (!trip) {
    return { ok: false, status: 404, error: "Nenhum projeto encontrado para este endereço de e-mail." };
  }
  ensureTripInboundEmail(trip);
  if (trip.inboundEmailEnabled === false && !forcedTripId) {
    return { ok: false, status: 403, error: "Recebimento por e-mail desativado neste projeto." };
  }
  if (!forcedTripId && isInboundAutoReply(norm, envelopeFrom)) {
    // Aceita sem criar cartão nem avisar ninguém: recusar geraria outra resposta automática (loop).
    return { ok: true, ignored: "auto_reply", status: 202 };
  }
  if (!forcedTripId) {
    // Remetente (cabeçalho From; se ausente, o envelope SMTP) precisa ser membro do projeto ou estar na lista permitida.
    // Envelope não é exigido junto porque encaminhamentos (SRS do Gmail, gateways corporativos) reescrevem o MAIL FROM.
    const senderForCheck = extractEmailAddress(norm.from) ? norm.from : envelopeFrom;
    if (!isInboundSenderAllowed(trip, senderForCheck)) {
      auditLog("email_to_card.rejected_sender", {
        detail: `Remetente não autorizado (${extractEmailAddress(norm.from) || "desconhecido"}) para o projeto ${trip.id}`
      });
      // v125: o bloqueio deixa de ser silencioso — o dono recebe um aviso no sininho.
      // v153: no máximo 1 aviso por projeto a cada hora (spam em massa não enche o sininho).
      if (checkRateLimit(`inbound_reject_notice:${trip.id}`, 1, 60 * 60 * 1000).allowed) pushNotificationToUser(trip.ownerId, {
        kind: "share",
        actionKey: "email_card_rejected",
        actorName: extractEmailAddress(senderForCheck) || String(norm.from || ""),
        actorId: "",
        entityTitle: norm.subject || "",
        projectId: trip.id,
        projectTitle: String(trip.data?.title || trip.name || ""),
        targetMode: getTripMode(trip),
        targetTab: "settings",
        entityType: "project",
        entityId: trip.id,
        section: "settings"
      });
      saveDb();
      return { ok: false, status: 403, error: "Remetente não autorizado para este projeto." };
    }
    const rl = checkRateLimit(`inbound_trip:${trip.id}`, INBOUND_MAX_CARDS_PER_HOUR, 60 * 60 * 1000);
    const rlDay = rl.allowed ? checkRateLimit(`inbound_trip_day:${trip.id}`, INBOUND_MAX_CARDS_PER_DAY, 24 * 60 * 60 * 1000) : rl;
    if (!rl.allowed || !rlDay.allowed) {
      return { ok: false, status: 429, error: "Limite de cartões por e-mail atingido. Tente novamente mais tarde." };
    }
  }

  const mode = getTripMode(trip);
  if (!trip.data || typeof trip.data !== "object") trip.data = { mode, activities: [] };
  if (!Array.isArray(trip.data.activities)) trip.data.activities = [];

  // Determinar lista de destino configurada ou 1ª lista do quadro
  const cols = mode === "professional"
    ? (Array.isArray(trip.data.columns) && trip.data.columns.length ? trip.data.columns : [{ id: "assuntos", title: "Assuntos" }])
    : (Array.isArray(trip.data.personalColumns) && trip.data.personalColumns.length ? trip.data.personalColumns : [{ id: "pcol_assuntos", title: "Assuntos" }]);
  // Padrão: 1ª lista ativa da esquerda no Quadro. Uma lista escolhida que foi arquivada/excluída volta para a 1ª.
  const targetCol = (trip.inboundListId && cols.find(c => c && c.id === trip.inboundListId)) || cols.find(c => c && c.id) || cols[0];
  const targetColId = targetCol ? targetCol.id : "";

  const now = Date.now();
  const todayIso = new Date(now).toISOString().slice(0, 10);
  const dtStr = new Date(now).toLocaleString("pt-BR", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"
  });
  const cardTitle = norm.subject || "Sem assunto";
  const footer = `Recebido via e-mail de: ${norm.from} em ${dtStr}`;
  let notes = norm.text ? `${norm.text}\n\n---\n${footer}` : footer;

  const cardId = uid("act_");
  const savedAttachments = [];
  let totalAttBytes = 0;
  let quotaSkipped = 0;
  const storageOwnerUser = db.users[trip.ownerId] || null;
  for (const att of norm.attachments.slice(0, 10)) {
    try {
      const buf = Buffer.from(att.base64Data, "base64");
      if (!buf.length || buf.length > 10 * 1024 * 1024) continue;
      if (totalAttBytes + buf.length > INBOUND_MAX_TOTAL_ATTACHMENT_BYTES) break;
      // v153: respeita a cota de armazenamento do dono do projeto antes de gravar o anexo.
      if (storageOwnerUser && getBilling().checkStorage(storageOwnerUser, buf.length)) { quotaSkipped++; continue; }
      totalAttBytes += buf.length;
      const attId = uid("att_");
      const fileName = safeFileName(att.fileName);
      const mimeType = String(att.mimeType || "application/octet-stream").slice(0, 100);
      const { sha } = storeAttachmentBlob(buf);
      const meta = {
        id: attId,
        blob: sha,
        tripId: trip.id,
        activityId: cardId,
        fileName,
        mimeType,
        size: buf.length,
        uploadedBy: norm.from,
        uploadedAt: now
      };
      db.attachments[attId] = meta;
      savedAttachments.push({
        id: attId,
        fileName,
        mimeType,
        size: buf.length,
        uploadedAt: new Date(now).toISOString()
      });
    } catch {}
  }
  if (quotaSkipped) notes += `\n(${quotaSkipped} anexo(s) não salvo(s): espaço de armazenamento do plano esgotado.)`;

  const newCard = mode === "professional"
    ? {
        id: cardId,
        name: cardTitle,
        type: "Tarefa",
        columnId: targetColId,
        start: todayIso,
        end: todayIso,
        priority: "Média",
        progress: 0,
        completed: false,
        notes,
        subtasks: [],
        labels: [],
        tags: ["Email"],
        attachments: savedAttachments,
        source: "email-to-card",
        inboundFrom: norm.from,
        createdAt: now
      }
    : {
        id: cardId,
        name: cardTitle,
        type: "Tarefa",
        columnId: targetColId,
        personalColId: targetColId,
        start: todayIso,
        end: todayIso,
        notes,
        extraCost: 0,
        subtasks: [],
        tags: ["Email"],
        tickets: [],
        attachments: savedAttachments,
        source: "email-to-card",
        inboundFrom: norm.from,
        createdAt: now
      };

  // v158: cartão novo entra no topo da lista
  const topOrders = trip.data.activities.filter(a => a && (a.columnId === targetColId || a.personalColId === targetColId)).map(a => Number(a.order)).filter(Number.isFinite);
  newCard.order = topOrders.length ? Math.min(...topOrders) - 1 : 0;
  trip.data.activities.unshift(newCard);
  trip.updatedAt = now;
  trip.revision = (trip.revision || 1) + 1;

  // Notificação externa no sininho para todos os membros do projeto
  const projectTitle = String(trip.data.title || trip.name || "Projeto");
  const members = getAllTripMemberIds(trip, null);
  members.forEach(uidMember => {
    pushNotificationToUser(uidMember, {
      kind: "share",
      actionKey: "email_card_created",
      actorName: norm.from,
      actorId: "",
      entityTitle: cardTitle,
      projectId: trip.id,
      projectTitle,
      targetMode: mode,
      targetTab: mode === "professional" ? "pro-board" : "personal-board",
      entityType: "card",
      entityId: cardId,
      section: "card"
    });
  });

  auditLog("email_to_card.created", {
    detail: `Cartão "${cardTitle}" (${cardId}) criado via e-mail de ${norm.from} no projeto "${projectTitle}" (${trip.id}), lista "${targetCol?.title || targetColId}"`
  });
  saveDb();
  return { ok: true, status: 201, tripId: trip.id, card: newCard, columnId: targetColId, attachmentsCount: savedAttachments.length };
}

/* ---------- PARSER MIME NATIVO RFC 5322 + SERVIDOR SMTP INBOUND PORTA 25 + POLLER IMAP ---------- */
// E1: charset (A3), quoted-printable, RFC 2047 e limpeza do corpo (A4) ficam em server/mail-text.js
const {
  decodeBufferCharset,
  decodeQuotedPrintableBuffer,
  decodeRfc2047,
  stripHtmlToText,
  cleanInboundBodyText
} = require("./mail-text");

function parseMimeHeaders(headerBlock) {
  const headers = {};
  const unfolded = String(headerBlock || "").replace(/\r?\n[ \t]+/g, " ");
  for (const line of unfolded.split(/\r?\n/)) {
    const colon = line.indexOf(":");
    if (colon <= 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const val = line.slice(colon + 1).trim();
    if (headers[key]) headers[key] += ", " + val;
    else headers[key] = val;
  }
  return headers;
}

function extractHeaderParam(headerVal, paramName) {
  const raw = String(headerVal || "");
  // RFC 2231 / padrão: param="valor" ou param=valor
  const re = new RegExp(`${paramName}\\*?\\s*=\\s*(?:"([^"]+)"|([^;\\s]+))`, "i");
  const m = raw.match(re);
  if (!m) return "";
  let val = m[1] !== undefined ? m[1] : (m[2] || "");
  if (/^utf-8''/i.test(val)) {
    try { val = decodeURIComponent(val.slice(7)); } catch {}
  }
  return decodeRfc2047(val);
}

function parseRawMimeEmail(rawEmailStrOrBuf, envelopeTo = [], envelopeFrom = "") {
  const rawStr = Buffer.isBuffer(rawEmailStrOrBuf) ? rawEmailStrOrBuf.toString("binary") : String(rawEmailStrOrBuf || "");
  const textParts = [];
  const htmlParts = [];
  const attachments = [];

  function walkPart(partStr, isRoot = false) {
    let sepIdx = partStr.indexOf("\r\n\r\n");
    let sepLen = 4;
    if (sepIdx === -1) {
      sepIdx = partStr.indexOf("\n\n");
      sepLen = 2;
    }
    if (sepIdx === -1) return null;
    const hdrs = parseMimeHeaders(partStr.slice(0, sepIdx));
    const bodyBin = partStr.slice(sepIdx + sepLen);
    const ctFull = hdrs["content-type"] || "text/plain; charset=utf-8";
    const ctMime = ctFull.split(";")[0].trim().toLowerCase() || "text/plain";
    const charset = extractHeaderParam(ctFull, "charset") || "utf-8";
    const cte = (hdrs["content-transfer-encoding"] || "").trim().toLowerCase();
    const disp = hdrs["content-disposition"] || "";
    const dispType = disp.split(";")[0].trim().toLowerCase();
    const fileName = extractHeaderParam(disp, "filename") || extractHeaderParam(ctFull, "name");

    if (ctMime.startsWith("multipart/")) {
      const boundary = extractHeaderParam(ctFull, "boundary");
      if (boundary) {
        const delim = "--" + boundary;
        const segments = bodyBin.split(delim);
        for (let i = 1; i < segments.length; i++) {
          let seg = segments[i];
          if (seg.startsWith("--")) break;
          seg = seg.replace(/^\r?\n/, "").replace(/\r?\n$/, "");
          if (seg) walkPart(seg, false);
        }
      }
      return hdrs;
    }

    let decodedBuf;
    if (cte === "base64") {
      decodedBuf = Buffer.from(bodyBin.replace(/[^A-Za-z0-9+/=]/g, ""), "base64");
    } else if (cte === "quoted-printable") {
      decodedBuf = decodeQuotedPrintableBuffer(bodyBin);
    } else {
      decodedBuf = Buffer.from(bodyBin, "binary");
    }

    const isAttachment = dispType === "attachment" || (Boolean(fileName) && !ctMime.startsWith("text/"));
    if (isAttachment) {
      if (decodedBuf.length > 0 && decodedBuf.length <= 10 * 1024 * 1024) {
        attachments.push({
          filename: fileName || "anexo",
          contentType: ctMime,
          content: decodedBuf.toString("base64")
        });
      }
    } else if (ctMime === "text/plain") {
      textParts.push(decodeBufferCharset(decodedBuf, charset));
    } else if (ctMime === "text/html") {
      htmlParts.push(decodeBufferCharset(decodedBuf, charset));
    } else if (decodedBuf.length > 0 && decodedBuf.length <= 10 * 1024 * 1024) {
      attachments.push({
        filename: fileName || `arquivo.${ctMime.split("/")[1] || "bin"}`,
        contentType: ctMime,
        content: decodedBuf.toString("base64")
      });
    }
    return isRoot ? hdrs : null;
  }

  const rootHeaders = walkPart(rawStr, true) || {};
  const subject = decodeRfc2047(rootHeaders["subject"] || "").trim();
  const fromHdr = decodeRfc2047(rootHeaders["from"] || envelopeFrom || "").trim();
  const toCandidates = [
    ...(Array.isArray(envelopeTo) ? envelopeTo : [envelopeTo]),
    rootHeaders["to"] || "",
    rootHeaders["delivered-to"] || "",
    rootHeaders["x-original-to"] || "",
    rootHeaders["cc"] || ""
  ];
  const textBody = textParts.join("\n").trim();
  const htmlBody = htmlParts.join("\n").trim();

  return {
    to: toCandidates.filter(Boolean).join(", "),
    from: fromHdr || envelopeFrom || "remetente@externo",
    subject,
    text: textBody,
    html: htmlBody,
    attachments,
    // v153: cabeçalhos usados para ignorar respostas automáticas (evita loops de e-mail)
    headers: {
      "auto-submitted": rootHeaders["auto-submitted"] || "",
      "precedence": rootHeaders["precedence"] || "",
      "x-autoreply": rootHeaders["x-autoreply"] || "",
      "x-autorespond": rootHeaders["x-autorespond"] || "",
      "x-auto-response-suppress": rootHeaders["x-auto-response-suppress"] || ""
    }
  };
}

let inboundSmtpServer = null;
let inboundSmtpListeningPort = 0;

function loadInboundTlsCredentials() {
  const candidates = [
    process.env.INBOUND_TLS_CERT && process.env.INBOUND_TLS_KEY
      ? { certPath: process.env.INBOUND_TLS_CERT, keyPath: process.env.INBOUND_TLS_KEY }
      : null,
    {
      certPath: `/etc/letsencrypt/live/${INBOUND_EMAIL_DOMAIN}/fullchain.pem`,
      keyPath: `/etc/letsencrypt/live/${INBOUND_EMAIL_DOMAIN}/privkey.pem`
    }
  ].filter(Boolean);
  for (const c of candidates) {
    try {
      if (fs.existsSync(c.certPath) && fs.existsSync(c.keyPath)) {
        return {
          cert: fs.readFileSync(c.certPath),
          key: fs.readFileSync(c.keyPath)
        };
      }
    } catch {}
  }
  return null;
}

/* v218 (C-13): SPF básico do domínio do remetente (cabeçalho From) contra o IP que entregou.
   Só "fail" (registro com -all sem nenhum mecanismo casando) recusa a mensagem; softfail,
   neutro, sem registro ou erro de DNS seguem o fluxo normal (sem perda de e-mail legítimo). */
async function inboundSpfVerdict(parsed, rcptList, remoteIp) {
  if (process.env.INBOUND_SPF_CHECK === "0" || Spf.isLoopbackOrPrivateIp(remoteIp)) return "skipped";
  const trip = findTripForInboundRecipients(rcptList);
  if (!trip) return "skipped";
  const policy = INBOUND_SENDER_POLICIES.has(trip.inboundSenderPolicy) ? trip.inboundSenderPolicy : "members";
  if (policy !== "members") return "skipped";
  const fromAddr = extractEmailAddress(parsed?.from || "");
  const domain = String(fromAddr.split("@")[1] || "").toLowerCase();
  if (!domain || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain)) return "none";
  const ip = String(remoteIp).replace(/^::ffff:/i, "");
  try { return await Spf.spfCheck(domain, ip); } catch { return "neutral"; }
}

function startInboundSmtpServer(portToBind) {
  if (!Number.isInteger(portToBind) || portToBind < 0) return null;
  const MAX_SMTP_BYTES = 15 * 1024 * 1024;
  const tlsCreds = loadInboundTlsCredentials();

  const srv = net.createServer(rawSocket => {
    let sock = rawSocket;
    let isTls = false;
    let inData = false;
    let buffer = "";
    let dataBuffer = "";
    let mailFrom = "";
    let rcptTo = [];
    let closed = false;
    let rcptFailures = 0;
    const remoteIp = String(rawSocket.remoteAddress || "unknown");

    const sendLine = (line) => {
      if (!closed && sock.writable) {
        try { sock.write(line + "\r\n"); } catch {}
      }
    };

    const rl = checkRateLimit(`smtp_in:${remoteIp}`, 120, 10 * 60 * 1000);
    if (!rl.allowed) {
      sendLine("421 4.7.0 Too many connections, try again later");
      try { sock.end(); } catch {}
      return;
    }

    const handleCommand = (line) => {
      const upper = line.toUpperCase();
      if (upper.startsWith("EHLO") || upper.startsWith("HELO")) {
        sendLine(`250-${INBOUND_EMAIL_DOMAIN} Hello`);
        sendLine(`250-SIZE ${MAX_SMTP_BYTES}`);
        if (tlsCreds && !isTls) sendLine("250-STARTTLS");
        sendLine("250 8BITMIME");
        return;
      }
      if (upper === "STARTTLS" && tlsCreds && !isTls) {
        sendLine("220 2.0.0 Ready to start TLS");
        sock.removeAllListeners("data");
        const tlsSock = new tls.TLSSocket(rawSocket, {
          isServer: true,
          cert: tlsCreds.cert,
          key: tlsCreds.key
        });
        isTls = true;
        sock = tlsSock;
        buffer = "";
        bindSocketEvents(tlsSock);
        return;
      }
      if (upper.startsWith("MAIL FROM:")) {
        const m = line.slice(10).match(/<([^>]*)>/);
        mailFrom = (m ? m[1] : line.slice(10).trim().split(/\s+/)[0]) || "";
        rcptTo = [];
        sendLine("250 2.1.0 OK");
        return;
      }
      if (upper.startsWith("RCPT TO:")) {
        // v218 (C-13): limite a cada RCPT (não só por conexão) e corte após muitas tentativas erradas
        const rcptRl = checkRateLimit(`smtp_rcpt:${remoteIp}`, 200, 10 * 60 * 1000);
        if (!rcptRl.allowed || rcptTo.length >= 50) {
          sendLine("452 4.5.3 Too many recipients, try again later");
          return;
        }
        const m = line.slice(8).match(/<([^>]*)>/);
        const addr = String(m ? m[1] : line.slice(8).trim().split(/\s+/)[0] || "").trim().toLowerCase();
        const matched = findTripForInboundRecipients([addr]);
        if (!matched || matched.inboundEmailEnabled === false) {
          rcptFailures++;
          const failRl = checkRateLimit(`smtp_rcpt_fail:${remoteIp}`, 30, 10 * 60 * 1000);
          if (rcptFailures >= 10 || !failRl.allowed) {
            sendLine("421 4.7.0 Too many invalid recipients, closing connection");
            closed = true;
            try { sock.end(); } catch {}
            return;
          }
          sendLine("550 5.1.1 Project email address not found or disabled");
          return;
        }
        rcptTo.push(addr);
        sendLine("250 2.1.5 OK");
        return;
      }
      if (upper === "DATA") {
        if (!rcptTo.length) {
          sendLine("503 5.5.1 Need RCPT TO before DATA");
          return;
        }
        const dataRl = checkRateLimit(`smtp_data:${remoteIp}`, 60, 10 * 60 * 1000);
        if (!dataRl.allowed) {
          sendLine("421 4.7.0 Too many messages, try again later");
          closed = true;
          try { sock.end(); } catch {}
          return;
        }
        inData = true;
        dataBuffer = "";
        sendLine("354 End data with <CR><LF>.<CR><LF>");
        return;
      }
      if (upper === "RSET") {
        mailFrom = "";
        rcptTo = [];
        inData = false;
        dataBuffer = "";
        sendLine("250 2.0.0 OK");
        return;
      }
      if (upper === "NOOP") {
        sendLine("250 2.0.0 OK");
        return;
      }
      if (upper === "QUIT") {
        sendLine("221 2.0.0 Bye");
        closed = true;
        try { sock.end(); } catch {}
        return;
      }
      sendLine("502 5.5.2 Command not implemented");
    };

    const processChunk = (chunkStr) => {
      if (inData) {
        dataBuffer += chunkStr;
        if (dataBuffer.length > MAX_SMTP_BYTES) {
          inData = false;
          dataBuffer = "";
          sendLine("552 5.3.4 Message size exceeds fixed limit");
          return;
        }
        let endIdx = dataBuffer.indexOf("\r\n.\r\n");
        let termLen = 5;
        if (endIdx === -1 && dataBuffer.startsWith(".\r\n")) {
          endIdx = 0;
          termLen = 3;
        }
        if (endIdx !== -1) {
          const rawMsg = (termLen === 3 ? "" : dataBuffer.slice(0, endIdx)).replace(/^\.\./gm, ".");
          const leftover = dataBuffer.slice(endIdx + termLen);
          inData = false;
          dataBuffer = "";
          const msgRcpt = rcptTo.slice();
          const msgFrom = mailFrom;
          mailFrom = "";
          rcptTo = [];
          // v218 (C-13): a conferência de SPF é assíncrona — pausa a leitura até responder
          const sockNow = sock;
          try { sockNow.pause(); } catch {}
          (async () => {
            try {
              const parsed = parseRawMimeEmail(rawMsg, msgRcpt, msgFrom);
              const spf = await inboundSpfVerdict(parsed, msgRcpt, remoteIp);
              if (spf === "fail") {
                sendLine("550 5.7.23 SPF check failed for the sender domain");
              } else {
                const res = processInboundEmailPayload(parsed, { envelopeFrom: msgFrom });
                if (res.ok) {
                  sendLine(`250 2.0.0 OK queued as card ${res.card?.id || ""}`);
                } else {
                  sendLine(`554 5.7.1 ${res.error || "Rejected"}`);
                }
              }
            } catch (err) {
              sendLine("451 4.3.0 Temporary processing error");
            }
            try { sockNow.resume(); } catch {}
            if (leftover) {
              buffer += leftover;
              drainCommandLines();
            }
          })();
        }
      } else {
        buffer += chunkStr;
        drainCommandLines();
      }
    };

    const drainCommandLines = () => {
      while (!inData && !closed) {
        const nl = buffer.indexOf("\n");
        if (nl === -1) {
          if (buffer.length > 4096) {
            sendLine("500 5.5.2 Line too long");
            closed = true;
            try { sock.end(); } catch {}
          }
          break;
        }
        const line = buffer.slice(0, nl).replace(/\r$/, "");
        buffer = buffer.slice(nl + 1);
        handleCommand(line);
      }
    };

    const bindSocketEvents = (s) => {
      s.setTimeout(45000, () => {
        sendLine("421 4.4.2 Connection timeout");
        closed = true;
        try { s.destroy(); } catch {}
      });
      s.on("data", chunk => processChunk(chunk.toString("binary")));
      s.on("error", () => { closed = true; });
      s.on("close", () => { closed = true; });
    };

    bindSocketEvents(sock);
    sendLine(`220 ${INBOUND_EMAIL_DOMAIN} ESMTP MyPlan Email-to-Card Ready`);
  });

  srv.on("error", (err) => {
    console.warn(`[Email-to-Card SMTP] Não foi possível abrir porta ${portToBind} (${err.code || err.message}). Webhook /api/webhooks/inbound-email continua ativo.`);
  });

  const bindHost = HOST === "127.0.0.1" && portToBind === 0 ? "127.0.0.1" : "0.0.0.0";
  srv.listen(portToBind, bindHost, () => {
    const addr = srv.address();
    inboundSmtpListeningPort = typeof addr === "object" && addr ? addr.port : portToBind;
    console.log(`[Email-to-Card SMTP] Recebimento direto ativo em ${bindHost}:${inboundSmtpListeningPort} (*@${INBOUND_EMAIL_DOMAIN})`);
  });
  return srv;
}

/* ---------- BACKUPS COMPACTADOS (.json.gz + SHA-256, SEM .master.key) ---------- */
function listBackups() {
  ensureDirs();
  const files = fs.readdirSync(BACKUPS_DIR).filter(f => f.endsWith(".json.gz"));
  return files.map(file => {
    const fullPath = path.join(BACKUPS_DIR, file);
    const stat = fs.statSync(fullPath);
    let meta = {};
    try {
      const metaPath = fullPath + ".meta.json";
      if (fs.existsSync(metaPath)) meta = JSON.parse(fs.readFileSync(metaPath, "utf8")) || {};
    } catch {}
    return {
      filename: file,
      bytes: stat.size,
      createdAt: meta.createdAt || stat.mtimeMs,
      reason: meta.reason || "manual",
      sha256: meta.sha256 || "",
      usersCount: meta.usersCount ?? null,
      tripsCount: meta.tripsCount ?? null,
      attachmentsCount: meta.attachmentsCount ?? null,
      filesCount: meta.filesCount ?? null,
      filesBytes: meta.filesBytes ?? null
    };
  }).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

/* v143: cópia protegida dos anexos. Cada arquivo de uploads/ ganha um "espelho" em
   backups/files/ (hard link: não ocupa espaço extra; se o sistema não suportar, copia).
   Apagar o anexo no app não apaga o espelho enquanto algum backup guardado o citar. */
const BACKUP_FILES_DIR = path.join(BACKUPS_DIR, "files");
const BACKUP_SKIP_DB_KEYS = new Set(["sessions", "passwordResets", "emailVerifications"]); // credenciais de acesso vivas não vão para o backup

function backupManifestPath(filename) {
  return path.join(BACKUPS_DIR, filename + ".files.json");
}

function mirrorUploadsForBackup() {
  fs.mkdirSync(BACKUP_FILES_DIR, { recursive: true });
  const names = [];
  let bytes = 0;
  let entries = [];
  try { entries = fs.readdirSync(UPLOADS_DIR, { withFileTypes: true }); } catch {}
  for (const ent of entries) {
    if (!ent.isFile() || ent.name.endsWith(".tmp") || !/^[A-Za-z0-9._-]+$/.test(ent.name)) continue;
    const src = path.join(UPLOADS_DIR, ent.name);
    const dst = path.join(BACKUP_FILES_DIR, ent.name);
    try {
      const st = fs.statSync(src);
      let ok = false;
      try { ok = fs.statSync(dst).size === st.size; } catch {}
      if (!ok) {
        try { fs.unlinkSync(dst); } catch {}
        try { fs.linkSync(src, dst); } catch { fs.copyFileSync(src, dst); }
      }
      names.push(ent.name);
      bytes += st.size;
    } catch (err) {
      console.warn("backup: anexo não protegido:", ent.name, err?.message || err);
    }
  }
  return { names, bytes };
}

/** Remove do espelho os arquivos que nenhum backup guardado cita mais. */
function pruneBackupFiles() {
  let mirrored = [];
  try { mirrored = fs.readdirSync(BACKUP_FILES_DIR); } catch { return; }
  const keep = new Set();
  for (const b of listBackups()) {
    try {
      const list = JSON.parse(fs.readFileSync(backupManifestPath(b.filename), "utf8"));
      if (Array.isArray(list)) list.forEach(n => keep.add(String(n)));
    } catch {}
  }
  for (const name of mirrored) {
    if (!keep.has(name)) { try { fs.unlinkSync(path.join(BACKUP_FILES_DIR, name)); } catch {} }
  }
}

function pruneBackups() {
  const items = listBackups();
  if (items.length > BACKUP_RETENTION) {
    for (const old of items.slice(BACKUP_RETENTION)) {
      try { fs.unlinkSync(path.join(BACKUPS_DIR, old.filename)); } catch {}
      try { fs.unlinkSync(path.join(BACKUPS_DIR, old.filename + ".meta.json")); } catch {}
      try { fs.unlinkSync(backupManifestPath(old.filename)); } catch {}
    }
  }
  pruneBackupFiles();
}

function createBackup(reason = "manual") {
  ensureDirs();
  if (dbDirty) saveDbSync();
  const now = Date.now();
  const stamp = new Date(now).toISOString().replace(/[:.]/g, "-");
  const filename = `ferias-pro-backup-${stamp}.json.gz`;
  // v143: o banco inteiro (assinaturas, créditos, WhatsApp, notificações etc.), não só uma parte
  const dbCopy = {};
  for (const [k, v] of Object.entries(db || {})) {
    if (BACKUP_SKIP_DB_KEYS.has(k)) continue;
    dbCopy[k] = k === "auditLogs" && Array.isArray(v) ? v.slice(0, 300) : v;
  }
  const files = mirrorUploadsForBackup();
  const snapshot = {
    version: 2,
    createdAt: now,
    reason,
    db: dbCopy,
    attachmentFiles: files.names
  };
  const gz = zlib.gzipSync(Buffer.from(JSON.stringify(snapshot), "utf8"), { level: 8 });
  const sha256 = crypto.createHash("sha256").update(gz).digest("hex");
  const fullPath = path.join(BACKUPS_DIR, filename);
  fs.writeFileSync(fullPath, gz, { mode: 0o600 });
  const meta = {
    filename,
    createdAt: now,
    reason,
    bytes: gz.length,
    sha256,
    usersCount: Object.keys(db.users || {}).length,
    tripsCount: Object.keys(db.trips || {}).length,
    attachmentsCount: Object.keys(db.attachments || {}).length,
    filesCount: files.names.length,
    filesBytes: files.bytes
  };
  // a lista de arquivos vem antes da limpeza, para os anexos deste backup não serem apagados do espelho
  fs.writeFileSync(backupManifestPath(filename), JSON.stringify(files.names), { mode: 0o600 });
  fs.writeFileSync(fullPath + ".meta.json", JSON.stringify(meta, null, 2), { mode: 0o600 });
  pruneBackups();
  return meta;
}

function resolveBackupFileSafe(rawName) {
  const clean = path.basename(String(rawName || ""));
  if (!/^ferias-pro-backup-[a-zA-Z0-9._-]+\.json\.gz$/.test(clean)) return null;
  const base = path.resolve(BACKUPS_DIR) + path.sep;
  const resolved = path.resolve(BACKUPS_DIR, clean);
  if (!resolved.startsWith(base) || !fs.existsSync(resolved)) return null;
  return { filename: clean, resolved };
}

/* ---------- v153: anti-abuso no cadastro ---------- */
const DISPOSABLE_EMAIL_DOMAINS = new Set([
  "mailinator.com", "guerrillamail.com", "guerrillamail.net", "guerrillamail.org", "sharklasers.com", "grr.la",
  "10minutemail.com", "10minutemail.net", "tempmail.com", "temp-mail.org", "temp-mail.io", "tempmail.net", "tempmailo.com",
  "tempr.email", "tmpmail.org", "tmpmail.net", "throwawaymail.com", "yopmail.com", "yopmail.fr", "yopmail.net",
  "getnada.com", "nada.email", "dispostable.com", "maildrop.cc", "mailnesia.com", "mintemail.com", "trashmail.com",
  "trashmail.de", "trashmail.net", "mohmal.com", "fakeinbox.com", "emailondeck.com", "spamgourmet.com", "mailcatch.com",
  "moakt.com", "burnermail.io", "discard.email", "emailfake.com", "fakemail.net", "inboxkitten.com", "mytemp.email",
  "tempinbox.com", "spambox.us", "33mail.com", "mail.tm", "mail.gw", "linshiyouxiang.net", "byom.de", "trbvm.com",
  "1secmail.com", "1secmail.net", "1secmail.org", "emltmp.com", "minuteinbox.com", "mailpoof.com", "dropmail.me",
  "harakirimail.com", "spam4.me", "tempail.com", "luxusmail.org", "cuvox.de", "dayrep.com", "einrot.com", "fleckens.hu",
  "gustr.com", "jourrapide.com", "rhyta.com", "superrito.com", "teleworm.us", "armyspy.com"
]);
function isDisposableEmail(email) {
  const domain = String(email || "").trim().toLowerCase().split("@")[1] || "";
  if (!domain) return false;
  const extra = String(process.env.BLOCKED_EMAIL_DOMAINS || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
  const parts = domain.split(".");
  for (let i = 0; i < parts.length - 1; i++) {
    const d = parts.slice(i).join(".");
    if (DISPOSABLE_EMAIL_DOMAINS.has(d) || extra.includes(d)) return true;
  }
  return false;
}
const EMAIL_VERIFY_TTL_MS = 7 * 24 * 3600 * 1000;
function buildVerifyEmailContent(name, verifyUrl, credits) {
  const safeName = String(name || "Usuário").replace(/[<>&"]/g, "");
  const text = [
    `Olá, ${safeName}!`,
    "",
    `Confirme seu e-mail para ativar sua conta no Ziza${credits ? ` e liberar seus ${credits} créditos de IA de boas-vindas` : ""}:`,
    "",
    verifyUrl,
    "",
    "O link vale por 7 dias. Se você não criou esta conta, ignore este e-mail."
  ].join("\n");
  const html = `
  <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#f8fafc;color:#0f172a">
    <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:28px">
      <h2 style="margin:0 0 12px;color:#1e293b">Confirme seu e-mail — Ziza</h2>
      <p style="margin:0 0 14px;line-height:1.55">Olá, <b>${safeName}</b>!</p>
      <p style="margin:0 0 20px;line-height:1.55">Confirme seu e-mail para ativar sua conta${credits ? ` e liberar seus <b>${credits} créditos de IA</b> de boas-vindas` : ""}.</p>
      <p style="margin:0 0 22px;text-align:center">
        <a href="${verifyUrl}" style="display:inline-block;padding:12px 24px;border-radius:10px;background:#1d4ed8;color:#ffffff;font-weight:700;text-decoration:none">Confirmar meu e-mail</a>
      </p>
      <p style="margin:0 0 8px;font-size:13px;color:#475569">Ou copie e cole este endereço no seu navegador:</p>
      <p style="margin:0 0 18px;font-size:12px;word-break:break-all;color:#1d4ed8">${verifyUrl}</p>
      <hr style="border:none;border-top:1px solid #e2e8f0;margin:18px 0">
      <p style="margin:0;font-size:12px;color:#64748b">O link vale por 7 dias. Se você não criou esta conta, ignore este e-mail.</p>
    </div>
  </div>`;
  return { subject: "Ziza — Confirme seu e-mail", text, html };
}
/** Gera um link novo (invalida o anterior) e envia. Lança erro se o envio falhar. */
async function sendEmailVerification(req, user) {
  const rawToken = crypto.randomBytes(32).toString("hex");
  user.emailVerifyTokenHash = hashResetToken(rawToken);
  user.emailVerifyExpiresAt = Date.now() + EMAIL_VERIFY_TTL_MS;
  saveDb();
  const verifyUrl = `${getAppBaseUrl(req)}/api/auth/verify-email?token=${encodeURIComponent(rawToken)}`;
  let credits = 0;
  try { credits = Number(getBilling().account(user.id).welcomePending) || 0; } catch {}
  await sendTransactionalEmail({ to: user.email, ...buildVerifyEmailContent(user.name, verifyUrl, credits) });
}
/* v193: e-mail de boas-vindas — uma vez por conta nova (Google: ao criar; e-mail e senha: ao confirmar). */
function welcomeEmailEnabled() {
  return !(db.systemSettings && db.systemSettings.welcomeEmailDisabled) && process.env.WELCOME_EMAIL !== "0";
}
function welcomeLangFor(req, user, body) {
  return normalizeServerLocale(body?.lang)
    || normalizeServerLocale(req?.headers?.["x-myplan-lang"])
    || normalizeServerLocale(user?.i18n?.lang)
    || normalizeServerLocale(user?.signupLang)
    || WelcomeEmail.langFromAcceptLanguage(req?.headers?.["accept-language"])
    || "pt-BR";
}
function buildWelcomeFor(req, user, { lang, test = false, credits } = {}) {
  let n = credits;
  if (n === undefined) {
    try {
      const acc = getBilling().account(user.id);
      n = acc && acc.welcomeGranted ? Number(getBilling().publicPricing().welcomeCredits) || 0 : 0;
    } catch { n = 0; }
  }
  return WelcomeEmail.buildWelcomeEmail({ name: user.name, lang: lang || welcomeLangFor(req, user), baseUrl: getAppBaseUrl(req), credits: n, test });
}
/** Durante `node --test` nada sai para a internet: só registra no log de e-mail. */
async function deliverWelcomeEmail(to, content) {
  if (process.env.NODE_TEST_CONTEXT || process.env.WELCOME_EMAIL_DRY_RUN === "1") {
    writeMailAuditFile({ to, subject: content.subject, transport: `dry-run:${content.lang}`, status: "skipped" });
    return { transport: "dry-run" };
  }
  return sendTransactionalEmail({ to, subject: content.subject, text: content.text, html: content.html });
}
/** Envia (em segundo plano) se a conta ainda está marcada como pendente. Nunca envia duas vezes. */
function maybeSendWelcomeEmail(req, user, body) {
  if (!user || !user.welcomeEmailPending || user.welcomeEmailSentAt) return;
  if (!welcomeEmailEnabled() || !isEmailTransportConfigured()) return;
  delete user.welcomeEmailPending;
  user.welcomeEmailSentAt = Date.now();
  saveDb();
  const content = buildWelcomeFor(req, user, { lang: welcomeLangFor(req, user, body) });
  deliverWelcomeEmail(user.email, content)
    .then(r => auditLog("auth.welcome_email", { userId: user.id, detail: `Boas-vindas enviadas via ${r.transport} (${content.lang})` }))
    .catch(err => {
      console.error("[welcome-email] falha no envio:", err?.message || err);
      auditLog("auth.welcome_email_failed", { userId: user.id, detail: String(err?.message || err).slice(0, 200) });
    })
    .finally(() => { try { saveDb(); } catch {} });
}

function markEmailVerified(user) {
  if (!user) return 0;
  user.emailVerified = true;
  delete user.welcomeHold;
  delete user.emailVerifyTokenHash;
  delete user.emailVerifyExpiresAt;
  delete user.emailChangedAt;
  let released = 0;
  try { released = getBilling().releaseWelcome(user); } catch {}
  /* v217: convites pendentes do endereço só são vinculados depois da confirmação. */
  try { linkSharesForUser(user); } catch {}
  saveDb();
  return released;
}

function buildResetEmailContent(name, resetUrl) {
  const safeName = String(name || "Usuário").replace(/[<>&"]/g, "");
  const text = [
    `Olá, ${safeName}!`,
    "",
    "Recebemos uma solicitação para redefinir sua senha no Ziza.",
    "Acesse o link abaixo para criar uma nova senha forte (válido por 30 minutos):",
    "",
    resetUrl,
    "",
    "Se você não solicitou esta alteração, pode ignorar este e-mail com segurança."
  ].join("\n");
  const html = `
  <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#f8fafc;color:#0f172a">
    <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:28px">
      <h2 style="margin:0 0 12px;color:#1e293b">Redefinição de Senha — Ziza</h2>
      <p style="margin:0 0 14px;line-height:1.55">Olá, <b>${safeName}</b>!</p>
      <p style="margin:0 0 20px;line-height:1.55">Recebemos uma solicitação para redefinir sua senha. Clique no botão abaixo para cadastrar uma nova senha forte (link válido por <b>30 minutos</b>):</p>
      <p style="margin:0 0 22px;text-align:center">
        <a href="${resetUrl}" style="display:inline-block;padding:12px 24px;border-radius:10px;background:#1d4ed8;color:#ffffff;font-weight:700;text-decoration:none">Redefinir minha senha</a>
      </p>
      <p style="margin:0 0 8px;font-size:13px;color:#475569">Ou copie e cole este endereço no seu navegador:</p>
      <p style="margin:0 0 18px;font-size:12px;word-break:break-all;color:#1d4ed8">${resetUrl}</p>
      <hr style="border:none;border-top:1px solid #e2e8f0;margin:18px 0">
      <p style="margin:0;font-size:12px;color:#64748b">Se você não pediu esta redefinição, ignore este e-mail — sua conta permanece protegida.</p>
    </div>
  </div>`;
  return { subject: "Ziza — Link para redefinir sua senha", text, html };
}

function normalizeGeminiModelId(name) {
  return String(name || "").trim().replace(/^models\//i, "").replace(/[.,;:!?]+$/g, "");
}

function scoreGeminiFlashModel(id) {
  const clean = normalizeGeminiModelId(id).toLowerCase();
  const verMatch = clean.match(/gemini-(\d+)(?:\.(\d+))?/);
  const major = verMatch ? parseInt(verMatch[1], 10) : 0;
  const minor = verMatch && verMatch[2] ? parseInt(verMatch[2], 10) : 0;
  let score = major * 1000 + minor * 50;
  if (clean.includes("flash")) score += 20;
  if (!clean.includes("lite")) score += 10;
  if (clean.includes("preview") || clean.includes("exp")) score -= 3;
  if (clean.includes("8b")) score -= 12;
  return score;
}

async function discoverAvailableGeminiFlashModels(apiKey) {
  try {
    const resp = await fetchWithTimeout("https://generativelanguage.googleapis.com/v1beta/models", { headers: { "x-goog-api-key": apiKey } }, 12000);
    const json = await resp.json().catch(() => null);
    if (!resp.ok || !Array.isArray(json?.models)) return [];
    const list = json.models
      .filter(m => {
        const name = normalizeGeminiModelId(m?.name).toLowerCase();
        const methods = Array.isArray(m?.supportedGenerationMethods) ? m.supportedGenerationMethods : [];
        return methods.includes("generateContent")
          && name.includes("gemini-")
          && name.includes("flash")
          && !/embedding|tts|image-generation|thinking-exp|native-audio/i.test(name);
      })
      .map(m => normalizeGeminiModelId(m.name))
      .filter(Boolean);
    const unique = [...new Set(list)];
    unique.sort((a, b) => scoreGeminiFlashModel(b) - scoreGeminiFlashModel(a));
    return unique;
  } catch {
    return [];
  }
}

/* ---------- v144: TETO GLOBAL DE IA (protege a fatura da chave Gemini do sistema) ----------
   Conta só as chamadas feitas com a chave do sistema (quem usa a própria chave paga a própria
   conta). Limites: .env (AI_DAILY_CALL_LIMIT / AI_MONTHLY_CALL_LIMIT) > Cofre > padrão. 0 = sem limite.
   Dia e mês no horário de Brasília. */
const AI_DEFAULT_DAILY_CALL_LIMIT = 1000;
const AI_DEFAULT_MONTHLY_CALL_LIMIT = 15000;
const AI_DEFAULT_DAILY_USD_LIMIT = 50;
const AI_DEFAULT_MONTHLY_USD_LIMIT = 500;

function aiUsagePeriodKeys(nowMs = Date.now()) {
  const brt = new Date(nowMs - 3 * 3600 * 1000).toISOString();
  return { day: brt.slice(0, 10), month: brt.slice(0, 7) };
}

function aiCallLimits() {
  const sys = (db.systemSettings && typeof db.systemSettings === "object") ? db.systemSettings : {};
  const pick = (envName, sysKey, def) => {
    const envRaw = String(process.env[envName] ?? "").trim();
    if (envRaw !== "" && Number.isFinite(Number(envRaw))) return { value: Math.max(0, Math.floor(Number(envRaw))), source: "env" };
    const v = sys[sysKey];
    if (v !== undefined && v !== null && v !== "" && Number.isFinite(Number(v))) return { value: Math.max(0, Math.floor(Number(v))), source: "vault" };
    return { value: def, source: "default" };
  };
  const daily = pick("AI_DAILY_CALL_LIMIT", "aiDailyCallLimit", AI_DEFAULT_DAILY_CALL_LIMIT);
  const monthly = pick("AI_MONTHLY_CALL_LIMIT", "aiMonthlyCallLimit", AI_DEFAULT_MONTHLY_CALL_LIMIT);
  // v218 (A-13): teto financeiro real, em US$ (custo medido pelos tokens; 0 = sem limite)
  const pickUsd = (envName, sysKey, def) => {
    const envRaw = String(process.env[envName] ?? "").trim();
    if (envRaw !== "" && Number.isFinite(Number(envRaw))) return { value: Math.max(0, Math.round(Number(envRaw) * 100) / 100), source: "env" };
    const v = sys[sysKey];
    if (v !== undefined && v !== null && v !== "" && Number.isFinite(Number(v))) return { value: Math.max(0, Math.round(Number(v) * 100) / 100), source: "vault" };
    return { value: def, source: "default" };
  };
  const dailyUsd = pickUsd("AI_DAILY_USD_LIMIT", "aiDailyUsdLimit", AI_DEFAULT_DAILY_USD_LIMIT);
  const monthlyUsd = pickUsd("AI_MONTHLY_USD_LIMIT", "aiMonthlyUsdLimit", AI_DEFAULT_MONTHLY_USD_LIMIT);
  return {
    daily: daily.value, monthly: monthly.value, dailySource: daily.source, monthlySource: monthly.source,
    dailyUsd: dailyUsd.value, monthlyUsd: monthlyUsd.value, dailyUsdSource: dailyUsd.source, monthlyUsdSource: monthlyUsd.source
  };
}

function aiUsageStore() {
  if (!db.aiUsage || typeof db.aiUsage !== "object") db.aiUsage = {};
  const u = db.aiUsage;
  if (!u.days || typeof u.days !== "object") u.days = {};
  if (!u.months || typeof u.months !== "object") u.months = {};
  return u;
}

function aiUsageBucket(map, key) {
  if (!map[key] || typeof map[key] !== "object") map[key] = { calls: 0, tokens: 0, blocked: 0 };
  return map[key];
}

function isSystemGeminiKey(apiKey) {
  const key = String(apiKey || "").trim();
  if (!key) return false;
  try {
    const g = getGlobalConfig();
    return key === String(g.geminiKey || "").trim() || key === String(g.geminiKeyBackup || "").trim();
  } catch { return false; }
}

/* v158: saúde das chaves do sistema, troca automática para a reserva e aviso ao Super Admin */
const GEMINI_KEY_ERROR_RE = /spending cap|exceeded (its|your) (monthly|current)|quota|RESOURCE_EXHAUSTED|API key not valid|API_KEY_INVALID|API key expired|PERMISSION_DENIED|has been suspended|billing|consumer.*(suspended|disabled)|SERVICE_DISABLED|has not been used in project|is disabled/i;
function isGeminiKeyLevelError(err) {
  if (!err) return false;
  const st = Number(err.geminiStatus || 0);
  return GEMINI_KEY_ERROR_RE.test(String(err.message || "")) || st === 401 || st === 403 || st === 429;
}
function aiKeyHealthStore() {
  if (!db.aiKeyHealth || typeof db.aiKeyHealth !== "object") db.aiKeyHealth = {};
  return db.aiKeyHealth;
}
function noteSystemKeyHealth(which, ok, errMsg = "") {
  const h = aiKeyHealthStore();
  const prev = h[which] || {};
  const at = new Date().toISOString();
  if (ok) {
    if (prev.ok === false) auditLog("ai.key_recovered", { detail: `Chave Gemini ${which === "backup" ? "reserva" : "principal"} voltou a responder` });
    h[which] = { ok: true, checkedAt: at, lastOkAt: at };
    if (prev.ok !== true) saveDb();
    return;
  }
  const msg = String(errMsg || "").slice(0, 300);
  h[which] = { ok: false, checkedAt: at, lastOkAt: prev.lastOkAt || "", error: msg, failingSince: prev.ok === false ? (prev.failingSince || at) : at };
  const lastAlert = Date.parse(prev.alertedAt || "") || 0;
  if (Date.now() - lastAlert > 6 * 3600 * 1000) {
    h[which].alertedAt = at;
    auditLog("ai.key_failed", { detail: `Chave Gemini ${which === "backup" ? "reserva" : "principal"} recusada pelo Google: ${msg}` });
    console.warn(`[ai] chave ${which} recusada:`, msg);
    alertSuperAdminAboutKey(which, msg).catch(() => {});
  } else h[which].alertedAt = prev.alertedAt;
  saveDb();
}
async function alertSuperAdminAboutKey(which, msg) {
  const to = [...SUPER_ADMIN_EMAILS][0];
  if (!to || process.env.NODE_TEST_CONTEXT || process.env.MYPLAN_NO_ALERT_MAIL === "1") return;
  const label = which === "backup" ? "reserva" : "principal";
  const hasBackup = Boolean(getGlobalConfig().geminiKeyBackup);
  const text = [
    `A chave Gemini ${label} do Ziza foi recusada pelo Google.`,
    "",
    `Mensagem do Google: ${msg}`,
    "",
    which === "primary" && hasBackup ? "A IA continua funcionando com a chave reserva." : "A IA do Ziza pode estar indisponível para os usuários.",
    "Confira o limite de gastos e o faturamento do projeto no Google AI Studio e use o botão \"Testar chave\" no Cofre de Credenciais."
  ].join("\n");
  await sendTransactionalEmail({ to, subject: `Ziza: chave Gemini ${label} recusada`, text, html: `<p>${text.split("\n").map(l => l.replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]))).join("<br>")}</p>` });
}

/** Resumo para o painel do Super Admin. */
function aiUsageSummary() {
  const { day, month } = aiUsagePeriodKeys();
  const u = aiUsageStore();
  const d = u.days[day] || { calls: 0, tokens: 0, blocked: 0 };
  const m = u.months[month] || { calls: 0, tokens: 0, blocked: 0 };
  const limits = aiCallLimits();
  return {
    day, month,
    today: { calls: d.calls || 0, tokens: d.tokens || 0, blocked: d.blocked || 0, in: d.in || 0, out: d.out || 0, think: d.think || 0, usd: d.usd || 0 },
    thisMonth: { calls: m.calls || 0, tokens: m.tokens || 0, blocked: m.blocked || 0, in: m.in || 0, out: m.out || 0, think: m.think || 0, usd: m.usd || 0, byAction: m.byAction || {} },
    months: Object.keys(u.months).sort().slice(-6).map(k => ({ month: k, calls: u.months[k].calls || 0, usd: u.months[k].usd || 0, in: u.months[k].in || 0, out: u.months[k].out || 0, think: u.months[k].think || 0 })),
    limits,
    limitReachedToday: Boolean((limits.daily > 0 && (d.calls || 0) >= limits.daily) || (limits.monthly > 0 && (m.calls || 0) >= limits.monthly)
      || (limits.dailyUsd > 0 && (d.usd || 0) >= limits.dailyUsd) || (limits.monthlyUsd > 0 && (m.usd || 0) >= limits.monthlyUsd))
  };
}

/** Lança AI_GLOBAL_LIMIT se a chave do sistema já bateu o teto do dia ou do mês. */
function assertAiGlobalBudget(apiKey) {
  if (!isSystemGeminiKey(apiKey)) return;
  const { day, month } = aiUsagePeriodKeys();
  const u = aiUsageStore();
  const d = aiUsageBucket(u.days, day);
  const m = aiUsageBucket(u.months, month);
  const limits = aiCallLimits();
  const overDay = (limits.daily > 0 && d.calls >= limits.daily) || (limits.dailyUsd > 0 && (d.usd || 0) >= limits.dailyUsd);
  const overMonth = (limits.monthly > 0 && m.calls >= limits.monthly) || (limits.monthlyUsd > 0 && (m.usd || 0) >= limits.monthlyUsd);
  if (!overDay && !overMonth) return;
  d.blocked += 1;
  m.blocked += 1;
  if (u.alertDay !== day) {
    u.alertDay = day;
    auditLog("ai.global_limit_reached", {
      detail: overMonth ? `Teto mensal de IA atingido (${m.calls}/${limits.monthly} chamadas)` : `Teto diário de IA atingido (${d.calls}/${limits.daily} chamadas)`
    });
    console.warn("[ai] teto global atingido:", overMonth ? `mês ${m.calls}/${limits.monthly}` : `dia ${d.calls}/${limits.daily}`);
  }
  saveDb();
  const err = new Error(overMonth
    ? "A IA do Ziza atingiu o limite de uso deste mês. Tente novamente mais tarde ou fale com o administrador."
    : "A IA do Ziza atingiu o limite de uso de hoje. Tente novamente amanhã ou fale com o administrador.");
  err.code = "AI_GLOBAL_LIMIT";
  err.status = 503;
  throw err;
}

/* v150: controle de custo por ação.
   level: quanto o modelo "pensa" (tokens de raciocínio são cobrados como saída).
   Extração de dados (ler bilhete, e-mail, foto) não precisa de raciocínio. */
const AI_COST_PROFILES = {
  minimal: ["analyze-activity", "analyze-tickets", "email-to-card", "vehicle-specs", "import-calendar", "transcribe", "improve-minutes", "improve-text", "audio-to-minutes", "summarize-attachments"],
  medium: ["bizagi", "mindmap", "plan-trip", "report-draft"]
};
const AI_LONG_OUTPUT = new Set(["transcribe", "audio-to-minutes", "report-draft", "bizagi", "mindmap","generate-slides", "summarize-attachments", "plan-trip", "travel-journey", "card-presentation"]);
/* v179: tarefas de IA em segundo plano (resultado guardado por 2 h, só para o dono) */
const AI_JOBS = new Map();
function startAiJob(userId, compute, req = null) {
  const now = Date.now();
  for (const [k, j] of AI_JOBS) if (now - j.createdAt > 2 * 3600 * 1000) AI_JOBS.delete(k);
  const id = "job_" + crypto.randomBytes(12).toString("hex");
  const job = { userId, status: "running", createdAt: now, code: 0, data: null };
  AI_JOBS.set(id, job);
  // v218 (A-13): a vez de IA da conta (aiInflight) só é liberada quando a tarefa termina,
  // não quando o servidor responde 202 — evita várias reuniões longas em paralelo.
  const release = req && typeof req.__aiRelease === "function" ? req.__aiRelease : null;
  if (release) req.__aiHoldForJob = true;
  const safety = release ? setTimeout(release, 2 * 3600 * 1000) : null;
  if (safety && safety.unref) safety.unref();
  Promise.resolve().then(compute).then(out => {
    job.status = "done"; job.code = out?.status || 500; job.data = out?.data || { ok: false, error: "Sem resposta." };
  }).catch(err => {
    job.status = "done"; job.code = 500; job.data = { ok: false, error: String(err?.message || err || "Falha na tarefa de IA.") };
  }).finally(() => {
    if (safety) clearTimeout(safety);
    if (release) release();
  });
  return id;
}
/* v179: envio de áudios grandes em partes (reunião de 4 h ≈ 40 MB). Cada parte tem até 8 MB
   (abaixo do limite do proxy); o arquivo fica em DATA_DIR/tmp-uploads por até 12 h. */
const MEDIA_UPLOAD_MAX = 2048 * 1024 * 1024; // v180: teto técnico; o plano define o limite por arquivo
const MEDIA_CHUNK_MAX = 9 * 1024 * 1024;
const MEDIA_UPLOADS = new Map();
const MEDIA_UPLOADS_PER_USER = 4; // v218 (C-11): envios em andamento ao mesmo tempo, por pessoa
const mediaUploadDir = () => path.join(DATA_DIR, "tmp-uploads");
function cleanupMediaUploads() {
  const now = Date.now();
  for (const [id, u] of MEDIA_UPLOADS) {
    if (now - u.createdAt > 12 * 3600 * 1000) { try { fs.unlinkSync(u.path); } catch {} MEDIA_UPLOADS.delete(id); }
  }
}
/* v219 (A-16): varre o disco — depois de um reinício o Map em memória some e os
   arquivos de DATA_DIR/tmp-uploads ficavam para sempre (inclusive os "keep"). */
function sweepTmpUploadsDir(now = Date.now(), maxAgeMs = 12 * 3600 * 1000) {
  cleanupMediaUploads();
  const live = new Set([...MEDIA_UPLOADS.values()].map(u => path.resolve(u.path)));
  let removed = 0;
  let names = [];
  try { names = fs.readdirSync(mediaUploadDir()); } catch { return 0; }
  for (const name of names) {
    const fp = path.join(mediaUploadDir(), name);
    if (live.has(path.resolve(fp))) continue;
    try {
      const st = fs.statSync(fp);
      if (st.isFile() && now - st.mtimeMs > maxAgeMs) { fs.unlinkSync(fp); removed++; }
    } catch {}
  }
  return removed;
}
/* v219 (M-14): coleções temporárias que só cresciam (confirmações de e-mail vencidas
   e resultados de tarefas de IA). */
function pruneExpiredCollections(now = Date.now()) {
  let dirty = false;
  for (const [k, v] of Object.entries(db.emailVerifications || {})) {
    const exp = Number(v?.expiresAt) || 0;
    if (!v || (exp && exp <= now) || (!exp && now - (Number(v.createdAt) || 0) > 7 * 86400000)) { delete db.emailVerifications[k]; dirty = true; }
  }
  for (const [k, j] of AI_JOBS) if (now - j.createdAt > 2 * 3600 * 1000 && j.status !== "running") AI_JOBS.delete(k);
  return dirty;
}
function getMediaUpload(id, userId) {
  const u = MEDIA_UPLOADS.get(String(id || ""));
  return u && u.userId === userId ? u : null;
}
function readRawBody(req, max) {
  return new Promise((resolve, reject) => {
    const parts = []; let size = 0;
    req.on("data", c => { size += c.length; if (size > max) { reject(new Error("PAYLOAD_TOO_LARGE")); req.destroy(); return; } parts.push(c); });
    req.on("end", () => resolve(Buffer.concat(parts)));
    req.on("error", reject);
  });
}
/* Gemini: até ~14 MB vai junto na chamada (como antes); acima disso usa o envio de arquivos grandes
   do Gemini (aceita horas de áudio) e apaga o arquivo de lá no fim. */
async function geminiMediaFromUpload(apiKey, up) {
  const size = (await fs.promises.stat(up.path)).size;
  if (size <= 14 * 1024 * 1024) {
    return { part: { inlineData: { mimeType: up.mimeType, data: (await fs.promises.readFile(up.path)).toString("base64") } }, cleanup: async () => {} };
  }
  if (size > MEDIA_UPLOAD_MAX) throw new Error("Arquivo grande demais para a IA.");
  /* v219 (A-16): áudios grandes vão do disco direto para a IA (Blob lido sob demanda),
     sem carregar o arquivo inteiro na memória do servidor. */
  const uploadBody = typeof fs.openAsBlob === "function" ? await fs.openAsBlob(up.path) : await fs.promises.readFile(up.path);
  const base = "https://generativelanguage.googleapis.com";
  const start = await fetchWithTimeout(`${base}/upload/v1beta/files`, {
    method: "POST",
    headers: { "x-goog-api-key": apiKey, "X-Goog-Upload-Protocol": "resumable", "X-Goog-Upload-Command": "start", "X-Goog-Upload-Header-Content-Length": String(size), "X-Goog-Upload-Header-Content-Type": up.mimeType, "Content-Type": "application/json" },
    body: JSON.stringify({ file: { display_name: String(up.fileName || "reuniao").slice(0, 120) } })
  }, 60000);
  const upUrl = start.headers.get("x-goog-upload-url");
  if (!start.ok || !upUrl) throw new Error(`Falha ao enviar o áudio para a IA (HTTP ${start.status}).`);
  const sent = await fetchWithTimeout(upUrl, {
    method: "POST",
    headers: { "Content-Length": String(size), "X-Goog-Upload-Offset": "0", "X-Goog-Upload-Command": "upload, finalize" },
    body: uploadBody
  }, 900000);
  const sj = await sent.json().catch(() => null);
  let file = sj?.file;
  if (!sent.ok || !file?.name) throw new Error(sj?.error?.message || `Falha ao enviar o áudio para a IA (HTTP ${sent.status}).`);
  const t0 = Date.now();
  while (file.state === "PROCESSING" && Date.now() - t0 < 15 * 60000) {
    await new Promise(r => setTimeout(r, 4000));
    const g = await fetchWithTimeout(`${base}/v1beta/${file.name}`, { headers: { "x-goog-api-key": apiKey } }, 30000);
    const gj = await g.json().catch(() => null);
    if (gj?.name) file = gj;
  }
  if (file.state !== "ACTIVE") throw new Error("A IA não conseguiu preparar o áudio (arquivo não ficou pronto).");
  return {
    part: { fileData: { mimeType: file.mimeType || up.mimeType, fileUri: file.uri } },
    cleanup: async () => { try { await fetchWithTimeout(`${base}/v1beta/${file.name}`, { method: "DELETE", headers: { "x-goog-api-key": apiKey } }, 20000); } catch {} }
  };
}
/* v181: ata por áudio em três níveis de detalhe.
   - summary  (reduzida): cabe em cerca de 1 página;
   - standard (média): o formato de antes (4 seções);
   - complete (super completa): sem limite de páginas — a IA monta primeiro o esqueleto (resumo,
     pauta, decisões, ações) e depois detalha a reunião em trechos de 15 minutos, cada um com o
     teto inteiro de resposta; no fim tudo vira uma ata só. */
const MINUTES_HTML_RULE = "HTML semântico limpo usando apenas <h2>, <h3>, <p>, <ul>, <ol>, <li>, <strong>, <em>, <blockquote>, <table>, <thead>, <tbody>, <tr>, <th>, <td> (NUNCA use <script>, <style> ou classes inventadas).";
const MINUTES_DETAILS_RULE = "Resumo DETALHADO em texto simples (sem HTML nem markdown), para o campo Descrição / Escopo / Pauta do cartão. Use linhas curtas separadas por \\n: comece com o objetivo da reunião; depois uma linha 'Assuntos tratados:' e cada assunto em uma linha iniciada por '• ' com os pontos principais discutidos; depois 'Decisões:' com cada decisão em '• '; depois 'Próximos passos:' com cada ação em '• ' incluindo responsável e prazo quando citados. Não omita nenhum assunto relevante.";
const MINUTES_ACTIONS_TABLE = "tabela <table><thead><tr><th>Ação / Entrega</th><th>Responsável</th><th>Prazo</th></tr></thead><tbody>...</tbody></table> com responsáveis e prazos se mencionados, ou \"—\" caso não citados";
const MINUTES_SEGMENT_MIN = 15;
function minutesClock(min) {
  const m = Math.max(0, Math.round(min));
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}:00`;
}
function cleanMinutesText(v, max = 20000) { return String(v || "").replace(/<[^>]*>/g, "").trim().slice(0, max); }
/** Executa fn com ajustes só para as chamadas de IA feitas dentro dela. */
function withAiCallOpts(opts, fn) { return AI_CALL_OPTS.run(opts, fn); }
/** Resposta cortada no teto de saída: recupera o {"html": "..."} até onde chegou. */
function salvageTruncatedHtmlJson(raw) {
  const s = String(raw || "").replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trimEnd();
  if (!/"html"\s*:\s*"/.test(s)) return null;
  for (let k = 0; k < 40 && k < s.length; k++) {
    const cut = s.slice(0, s.length - k).replace(/\\+$/, m => (m.length % 2 ? m.slice(1) : m));
    for (const tail of ['"}', '}']) {
      try { const o = JSON.parse(cut + tail); if (o && typeof o.html === "string") return o; } catch {}
    }
  }
  return null;
}
function simpleMinutesShape(detail) {
  return detail === "summary"
    ? `Redija uma ATA REDUZIDA, objetiva, que caiba em cerca de UMA página: só o essencial, sem detalhar discussões.
Estruture obrigatoriamente o HTML nas seções:
- <h2>1. Resumo</h2> (2 a 4 frases)
- <h2>2. Principais Assuntos</h2> (até 6 itens curtos em <ul><li>)
- <h2>3. Decisões</h2> (lista curta em <ul><li>)
- <h2>4. Próximos Passos</h2> (${MINUTES_ACTIONS_TABLE})`
    : `Redija uma Ata Executiva completa, clara, fiel ao que foi dito e muito bem estruturada.
Estruture obrigatoriamente o HTML nas seções:
- <h2>1. Resumo Executivo / Objetivo</h2> (parágrafo objetivo)
- <h2>2. Pauta e Assuntos Tratados</h2> (tópicos claros em <ul><li>)
- <h2>3. Deliberações e Decisões Tomadas</h2> (lista objetiva em <ul><li>)
- <h2>4. Próximos Passos e Encaminhamentos</h2> (${MINUTES_ACTIONS_TABLE})`;
}
async function buildSimpleMinutes({ apiKey, audioPart, ctxLines, lang, detail }) {
  const shape = simpleMinutesShape(detail);
  const sysPrompt = `Você é um secretário executivo sênior. Ouça atentamente toda a gravação de áudio da reunião, transcreva internamente os pontos essenciais e redija a ata.
${shape}
Regras:
- Retorne EXCLUSIVAMENTE um JSON válido no formato:
{
  "title": "Título executivo sugerido e conciso para a ata",
  "html": "${MINUTES_HTML_RULE}",
  "summary": "Resumo em 1 frase do conteúdo gerado.",
  "details": "${MINUTES_DETAILS_RULE}"
}`;
  const result = await callGeminiJSON(apiKey, [
    { text: `${ctxLines ? ctxLines + "\n\n" : ""}Transcreva e gere a ata a partir deste áudio gravado:` },
    audioPart
  ], withAiLanguageDirective(sysPrompt, lang));
  return {
    title: String(result?.title || "").trim(),
    html: String(result?.html || "").trim(),
    summary: String(result?.summary || ""),
    details: cleanMinutesText(result?.details)
  };
}
async function buildCompleteMinutes({ apiKey, audioPart, ctxLines, lang, durationMin }) {
  const ctx = ctxLines ? ctxLines + "\n\n" : "";
  // 1) esqueleto: identificação, resumo, pauta (com tempos), decisões, ações, pendências e números
  const outlinePrompt = `Você é um secretário executivo sênior encarregado de uma ATA SUPER COMPLETA. Ouça a gravação INTEIRA, do primeiro ao último minuto.
Nesta etapa produza as partes de abertura e de fechamento da ata (o desenvolvimento detalhado será escrito depois, em outra etapa).
Retorne EXCLUSIVAMENTE um JSON válido no formato:
{
  "title": "Título executivo sugerido e conciso para a ata",
  "summary": "Resumo em 1 frase do conteúdo gerado.",
  "details": "${MINUTES_DETAILS_RULE}",
  "durationMinutes": número com a duração total real do áudio em minutos,
  "topics": [{ "title": "nome curto do assunto", "start": "hh:mm:ss em que o assunto começa no áudio" }],
  "openingHtml": "seções <h2>1. Identificação da Reunião</h2> (data, duração, participantes identificados pelo nome e papel quando dito; quem não for identificado vira 'Participante 1', 'Participante 2'...), <h2>2. Resumo Executivo</h2> (vários parágrafos cobrindo objetivo, contexto e conclusões) e <h2>3. Pauta e Assuntos Tratados</h2> (<ol> com TODOS os assuntos na ordem em que aconteceram, cada um com o tempo aproximado e uma frase de descrição). ${MINUTES_HTML_RULE}",
  "closingHtml": "seções <h2>5. Deliberações e Decisões Tomadas</h2> (cada decisão com o contexto e a justificativa dada), <h2>6. Próximos Passos e Encaminhamentos</h2> (${MINUTES_ACTIONS_TABLE}), <h2>7. Pendências, Dúvidas e Riscos Levantados</h2> e <h2>8. Números, Datas, Valores e Nomes Citados</h2> (tabela com Item, Valor/Data e Contexto). ${MINUTES_HTML_RULE}"
}
Liste em "topics" TODOS os assuntos, inclusive os rápidos, em ordem cronológica. Não invente nada que não foi dito.`;
  const outline = await withAiCallOpts({ maxOut: 32768 }, () => callGeminiJSON(apiKey, [
    { text: `${ctx}Ouça a gravação inteira e produza o esqueleto da ata super completa:` },
    audioPart
  ], withAiLanguageDirective(outlinePrompt, lang)));

  const topics = (Array.isArray(outline?.topics) ? outline.topics : [])
    .map(t => `- [${String(t?.start || "").slice(0, 12)}] ${String(t?.title || "").slice(0, 200)}`)
    .filter(l => l.length > 6).slice(0, 200).join("\n");
  let total = durationMin || Math.round(Number(outline?.durationMinutes) || 0);
  if (!(total > 0)) total = MINUTES_SEGMENT_MIN;
  total = Math.min(total, 24 * 60);
  const windows = [];
  for (let a = 0; a < total; a += MINUTES_SEGMENT_MIN) windows.push([a, Math.min(total, a + MINUTES_SEGMENT_MIN)]);
  if (windows.length > 1 && windows[windows.length - 1][1] - windows[windows.length - 1][0] < 4) {
    const last = windows.pop(); windows[windows.length - 1][1] = last[1]; // sobra curta junta com o trecho anterior
  }
  const isLast = i => i === windows.length - 1;

  // 2) desenvolvimento detalhado, trecho a trecho (até 3 ao mesmo tempo)
  const segmentPrompt = (a, b, last) => `Você é um secretário executivo sênior escrevendo o DESENVOLVIMENTO DETALHADO de uma ATA SUPER COMPLETA, que será juntado com os demais trechos.
Escreva SOMENTE sobre o trecho do áudio que vai de ${minutesClock(a)} até ${last ? "o FINAL da gravação" : minutesClock(b)}. Não escreva sobre o que acontece fora desse trecho.
Registre TUDO o que foi dito nesse trecho, sem resumir: cada assunto, cada fala relevante e quem a disse (pelo nome; se não souber, 'Participante 1', 'Participante 2'...), explicações, argumentos, exemplos, números, valores, datas, prazos, nomes de pessoas, empresas, sistemas e documentos, perguntas e respostas, dúvidas, discordâncias, combinados e conclusões parciais. Escreva de forma corrida, em ordem cronológica, com parágrafos completos — prefira ficar longo a deixar algo de fora.
Formato: um <h3> para cada assunto com o tempo aproximado no início (ex.: <h3>[00:12:40] Orçamento do 2º semestre</h3>), seguido de <p> e, quando ajudar, <ul><li>. Use <blockquote> para frases marcantes ditas literalmente. Não escreva resumo executivo, lista final de decisões nem tabela de próximos passos (já existem em outra parte da ata). Não invente nada.
Se o trecho estiver em silêncio ou não existir no áudio, retorne "html" vazio.
Retorne EXCLUSIVAMENTE um JSON válido no formato: { "html": "${MINUTES_HTML_RULE}" }`;
  const runSegment = async (i) => {
    const [a, b] = windows[i];
    const parts = [
      { text: `${ctx}${topics ? `Assuntos da reunião inteira (para manter os mesmos nomes):\n${topics}\n\n` : ""}Escreva o desenvolvimento detalhado do trecho ${minutesClock(a)} – ${isLast(i) ? "final" : minutesClock(b)} deste áudio:` },
      audioPart
    ];
    for (let attempt = 0; attempt < 2; attempt++) {
      // v218 (A-13): confere o saldo antes de cada bloco — reunião longa não passa do que a conta tem
      try { if (getBilling().aiBudgetLeft && !getBilling().aiBudgetLeft()) return { ok: false, error: "Créditos de IA insuficientes para detalhar o restante da reunião." }; } catch {}
      try {
        const r = await withAiCallOpts({ maxOut: 65536, salvage: true }, () => callGeminiJSON(apiKey, parts, withAiLanguageDirective(segmentPrompt(a, b, isLast(i)), lang)));
        return { ok: true, html: String(r?.html || "").trim() };
      } catch (err) {
        if (attempt === 1 || err?.code === "AI_GLOBAL_LIMIT" || err?.code === "AI_KEY_UNAVAILABLE") return { ok: false, error: String(err?.message || err) };
      }
    }
    return { ok: false };
  };
  const results = new Array(windows.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(3, windows.length) }, async () => {
    while (next < windows.length) { const i = next++; results[i] = await runSegment(i); }
  }));
  const partsFailed = results.filter(r => !r?.ok).length;
  const body = results.map((r, i) => r?.ok
    ? r.html
    : `<p><em>[${minutesClock(windows[i][0])} – ${isLast(i) ? "final" : minutesClock(windows[i][1])}] Este trecho não pôde ser detalhado pela IA. Gere a ata de novo para completá-lo.</em></p>`
  ).filter(Boolean).join("\n");
  const html = [
    String(outline?.openingHtml || "").trim(),
    body ? `<h2>4. Desenvolvimento Detalhado da Reunião</h2>\n${body}` : "",
    String(outline?.closingHtml || "").trim()
  ].filter(Boolean).join("\n");
  return {
    title: String(outline?.title || "").trim(),
    html,
    summary: String(outline?.summary || ""),
    details: cleanMinutesText(outline?.details),
    partsFailed
  };
}
/* v202: ata a partir de documentos (PowerPoint, PDF, Word, Excel, TXT, anotações e imagens),
   sozinhos ou junto com a gravação. Mesmos três níveis; a super completa detalha o material
   assunto por assunto, cada grupo com o teto inteiro de resposta (sem limite de páginas). */
const MINUTES_DOC_INTRO = "Você é um secretário executivo sênior. O material a seguir (apresentações, documentos, anotações, planilhas, imagens e, quando houver, a gravação da reunião) é a base da reunião. Leia TODO o material com atenção, do início ao fim, e redija a ata com base nele. Quando o material for uma apresentação, documento ou anotação (sem falas), registre o conteúdo apresentado: cada tema, os pontos, números, datas, valores, nomes, decisões, pendências e encaminhamentos que aparecem. Anotações soltas viram frases claras. Não invente nada que não esteja no material.";
async function buildDocMinutes({ apiKey, sourceParts, audioPart, ctxLines, lang, detail }) {
  const ctx = ctxLines ? ctxLines + "\n\n" : "";
  const material = [...sourceParts, ...(audioPart ? [{ text: "[Gravação de áudio da reunião]" }, audioPart] : [])];
  if (detail !== "complete") {
    const sysPrompt = `${MINUTES_DOC_INTRO}
${simpleMinutesShape(detail)}
Regras:
- Retorne EXCLUSIVAMENTE um JSON válido no formato:
{
  "title": "Título executivo sugerido e conciso para a ata",
  "html": "${MINUTES_HTML_RULE}",
  "summary": "Resumo em 1 frase do conteúdo gerado.",
  "details": "${MINUTES_DETAILS_RULE}"
}`;
    const result = await withAiCallOpts({ maxOut: detail === "summary" ? 8192 : 32768 }, () => callGeminiJSON(apiKey, [
      { text: `${ctx}Gere a ata a partir deste material:` }, ...material
    ], withAiLanguageDirective(sysPrompt, lang)));
    return { title: String(result?.title || "").trim(), html: String(result?.html || "").trim(), summary: String(result?.summary || ""), details: cleanMinutesText(result?.details) };
  }
  // 1) esqueleto: identificação, resumo, pauta, decisões, ações, pendências e números + lista de assuntos
  const outlinePrompt = `${MINUTES_DOC_INTRO}
Você vai produzir uma ATA SUPER COMPLETA. Nesta etapa produza as partes de abertura e de fechamento da ata (o desenvolvimento detalhado será escrito depois, em outra etapa).
Retorne EXCLUSIVAMENTE um JSON válido no formato:
{
  "title": "Título executivo sugerido e conciso para a ata",
  "summary": "Resumo em 1 frase do conteúdo gerado.",
  "details": "${MINUTES_DETAILS_RULE}",
  "topics": [{ "title": "nome curto do assunto", "where": "onde ele está no material (ex.: slides 4 a 9 de apresentacao.pptx; seção 2 do relatorio.pdf; anotações)" }],
  "openingHtml": "seções <h2>1. Identificação da Reunião</h2> (data, participantes e documentos usados como base), <h2>2. Resumo Executivo</h2> (vários parágrafos cobrindo objetivo, contexto e conclusões) e <h2>3. Pauta e Assuntos Tratados</h2> (<ol> com TODOS os assuntos na ordem do material, cada um com uma frase de descrição). ${MINUTES_HTML_RULE}",
  "closingHtml": "seções <h2>5. Deliberações e Decisões</h2>, <h2>6. Próximos Passos e Encaminhamentos</h2> (${MINUTES_ACTIONS_TABLE}), <h2>7. Pendências, Dúvidas e Riscos</h2> e <h2>8. Números, Datas, Valores e Nomes Citados</h2> (tabela com Item, Valor/Data e Contexto). ${MINUTES_HTML_RULE}"
}
Liste em "topics" TODOS os assuntos do material, inclusive os curtos, na ordem em que aparecem.`;
  const outline = await withAiCallOpts({ maxOut: 32768 }, () => callGeminiJSON(apiKey, [
    { text: `${ctx}Leia todo o material e produza o esqueleto da ata super completa:` }, ...material
  ], withAiLanguageDirective(outlinePrompt, lang)));
  const topics = (Array.isArray(outline?.topics) ? outline.topics : [])
    .map(t => ({ title: String(t?.title || "").slice(0, 200).trim(), where: String(t?.where || "").slice(0, 300).trim() }))
    .filter(t => t.title).slice(0, 120);
  const list = topics.map((t, i) => `${i + 1}. ${t.title}${t.where ? ` (${t.where})` : ""}`).join("\n");
  const groups = [];
  for (let i = 0; i < topics.length; i += 2) groups.push(topics.slice(i, i + 2));
  if (!groups.length) groups.push([{ title: "Todo o conteúdo do material", where: "" }]);
  // 2) desenvolvimento detalhado, grupo a grupo (até 3 ao mesmo tempo)
  const segPrompt = names => `${MINUTES_DOC_INTRO}
Você está escrevendo o DESENVOLVIMENTO DETALHADO de uma ATA SUPER COMPLETA, que será juntado com os demais trechos.
Escreva SOMENTE sobre estes assuntos: ${names}. Registre TUDO o que o material traz sobre eles, sem resumir: explicações, argumentos, exemplos, números, valores, datas, prazos, nomes de pessoas, empresas, sistemas e documentos, tabelas (reproduza-as em <table>), perguntas, dúvidas, combinados e conclusões. Escreva de forma corrida, com parágrafos completos — prefira ficar longo a deixar algo de fora.
Formato: um <h3> para cada assunto, seguido de <p> e, quando ajudar, <ul><li> e <table>. Use <blockquote> para frases marcantes citadas literalmente. Não escreva resumo executivo, lista final de decisões nem tabela de próximos passos (já existem em outra parte da ata). Não invente nada.
Retorne EXCLUSIVAMENTE um JSON válido no formato: { "html": "${MINUTES_HTML_RULE}" }`;
  const runGroup = async (g) => {
    const names = g.map(t => `"${t.title}"${t.where ? ` (${t.where})` : ""}`).join(" e ");
    const parts = [{ text: `${ctx}${list ? `Assuntos da ata inteira (para manter os mesmos nomes):\n${list}\n\n` : ""}Escreva o desenvolvimento detalhado de: ${names}.` }, ...material];
    for (let attempt = 0; attempt < 2; attempt++) {
      // v218 (A-13): saldo conferido antes de cada bloco
      try { if (getBilling().aiBudgetLeft && !getBilling().aiBudgetLeft()) return { ok: false, error: "Créditos de IA insuficientes para detalhar o restante da ata." }; } catch {}
      try {
        const r = await withAiCallOpts({ maxOut: 65536, salvage: true }, () => callGeminiJSON(apiKey, parts, withAiLanguageDirective(segPrompt(names), lang)));
        return { ok: true, html: String(r?.html || "").trim() };
      } catch (err) {
        if (attempt === 1 || err?.code === "AI_GLOBAL_LIMIT" || err?.code === "AI_KEY_UNAVAILABLE") return { ok: false, error: String(err?.message || err) };
      }
    }
    return { ok: false };
  };
  const results = new Array(groups.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(3, groups.length) }, async () => {
    while (next < groups.length) { const i = next++; results[i] = await runGroup(groups[i]); }
  }));
  const partsFailed = results.filter(r => !r?.ok).length;
  const body = results.map((r, i) => r?.ok
    ? r.html
    : `<p><em>[${groups[i].map(t => t.title).join(" / ")}] Este trecho não pôde ser detalhado pela IA. Gere a ata de novo para completá-lo.</em></p>`
  ).filter(Boolean).join("\n");
  const html = [
    String(outline?.openingHtml || "").trim(),
    body ? `<h2>4. Desenvolvimento Detalhado</h2>\n${body}` : "",
    String(outline?.closingHtml || "").trim()
  ].filter(Boolean).join("\n");
  return { title: String(outline?.title || "").trim(), html, summary: String(outline?.summary || ""), details: cleanMinutesText(outline?.details), partsFailed };
}
function aiCostProfile(action) {
  const a = String(action || "");
  const level = AI_COST_PROFILES.minimal.includes(a) ? "minimal" : AI_COST_PROFILES.medium.includes(a) ? "medium" : "low";
  const long = AI_LONG_OUTPUT.has(a);
  // v179: áudio longo (reunião de 1 h ou mais) precisa de mais tempo na IA
  const slowMedia = a === "audio-to-minutes" || a === "transcribe";
  return { level, maxOut: long ? 32768 : 8192, timeoutMs: slowMedia ? 600000 : long ? 120000 : 45000 };
}
/** Gemini 3.x usa thinkingLevel; 2.x usa thinkingBudget (0 desliga no Flash). */
function thinkingConfigFor(model, level) {
  const m = String(model || "");
  if (/^gemini-2\./.test(m)) {
    if (/pro/.test(m)) return null;
    return { thinkingBudget: level === "minimal" ? 0 : level === "medium" ? 4096 : 1024 };
  }
  if (/^gemini-[3-9]/.test(m)) return { thinkingLevel: level === "minimal" ? "minimal" : level === "medium" ? "medium" : "low" };
  return null;
}

/** Registra uma chamada bem-sucedida (e os tokens informados pelo Gemini). */
function recordAiCall(apiKey, usageMetadata, action = "") {
  if (!isSystemGeminiKey(apiKey)) return;
  const { day, month } = aiUsagePeriodKeys();
  const u = aiUsageStore();
  const tokens = Math.max(0, Number(usageMetadata?.totalTokenCount) || 0);
  const tin = Math.max(0, Number(usageMetadata?.promptTokenCount) || 0);
  const tout = Math.max(0, Number(usageMetadata?.candidatesTokenCount) || 0);
  const tthink = Math.max(0, Number(usageMetadata?.thoughtsTokenCount) || 0);
  const usd = getBilling().costUsdOf ? getBilling().costUsdOf(usageMetadata) : 0;
  const d = aiUsageBucket(u.days, day);
  const m = aiUsageBucket(u.months, month);
  for (const b of [d, m]) {
    b.calls += 1; b.tokens += tokens;
    b.in = (b.in || 0) + tin; b.out = (b.out || 0) + tout; b.think = (b.think || 0) + tthink;
    b.usd = Math.round(((b.usd || 0) + usd) * 1e6) / 1e6;
  }
  const key = String(action || "outros").slice(0, 40);
  if (!m.byAction || typeof m.byAction !== "object") m.byAction = {};
  const ba = m.byAction[key] || (m.byAction[key] = { calls: 0, in: 0, out: 0, think: 0, usd: 0 });
  ba.calls += 1; ba.in += tin; ba.out += tout; ba.think += tthink;
  ba.usd = Math.round((ba.usd + usd) * 1e6) / 1e6;
  const dayKeys = Object.keys(u.days).sort();
  while (dayKeys.length > 62) delete u.days[dayKeys.shift()];
  const monthKeys = Object.keys(u.months).sort();
  while (monthKeys.length > 24) delete u.months[monthKeys.shift()];
  saveDb();
}

/** Toda chamada de IA passa por aqui: cobra os créditos da requisição só após sucesso. */
async function callGeminiJSON(apiKey, parts, systemInstruction) {
  const out = await callGeminiJSONRaw(apiKey, parts, systemInstruction);
  try { getBilling().onAiSuccess(apiKey); } catch (err) { console.error("[billing] falha ao cobrar créditos:", err.message); }
  return out;
}

/**
 * v158: junção por cartão. Parte da versão atual do servidor e aplica só o que o
 * cliente mudou desde a versão em que se baseou: cartões alterados/novos, cartões
 * apagados e campos do projeto (listas, parâmetros…). O resto fica como está no
 * servidor, preservando o que outras pessoas salvaram nesse meio tempo.
 */
function mergeTripDataByCard(serverData, clientData, changes) {
  const out = JSON.parse(JSON.stringify(serverData || {}));
  const ids = v => new Set((Array.isArray(v) ? v : []).map(x => String(x || "")).filter(Boolean).slice(0, 20000));
  const changed = ids(changes.cards);
  const deleted = ids(changes.deleted);
  const keys = ids(changes.keys);
  for (const k of keys) {
    if (k === "activities" || k === "userAssociations" || k === "pendingMergeSuggestions") continue;
    if (!Object.prototype.hasOwnProperty.call(clientData, k)) { delete out[k]; continue; }
    out[k] = clientData[k];
  }
  const clientActs = Array.isArray(clientData.activities) ? clientData.activities : [];
  const clientById = new Map(clientActs.filter(a => a && a.id).map(a => [String(a.id), a]));
  let acts = (Array.isArray(out.activities) ? out.activities : []).filter(a => !(a && a.id && deleted.has(String(a.id)) && !changed.has(String(a.id))));
  const pos = new Map(acts.map((a, i) => [String(a?.id || ""), i]));
  for (const id of changed) {
    const card = clientById.get(id);
    if (!card) continue;
    if (pos.has(id)) acts[pos.get(id)] = card;
    else {
      // cartão novo: entra na mesma posição relativa que tem no cliente
      const idx = clientActs.indexOf(card);
      const at = Math.max(0, Math.min(acts.length, idx));
      acts.splice(at, 0, card);
      acts.forEach((a, i) => pos.set(String(a?.id || ""), i));
    }
  }
  out.activities = acts;
  // v219 (A-20): coleções que não são cartões também juntam item a item (com exclusões)
  if (changes.items && typeof changes.items === "object") TripMerge.mergeCollections(out, serverData || {}, clientData, changes.items);
  return out;
}

/** v158: tenta a chave pedida; se for a principal do sistema e o Google recusar a chave
    (limite de gastos, cota, faturamento, chave inválida), repete com a chave reserva. */
async function callGeminiJSONRaw(apiKey, parts, systemInstruction) {
  const g = getGlobalConfig();
  const primary = String(g.geminiKey || "").trim();
  const backup = String(g.geminiKeyBackup || "").trim();
  const key = String(apiKey || "").trim();
  const which = key && key === primary ? "primary" : key && key === backup ? "backup" : "";
  try {
    const out = await callGeminiJSONOnce(apiKey, parts, systemInstruction);
    if (which) noteSystemKeyHealth(which, true);
    return out;
  } catch (err) {
    if (!which || !isGeminiKeyLevelError(err)) throw err;
    noteSystemKeyHealth(which, false, err.message);
    if (which === "primary" && backup && backup !== primary) {
      try {
        const out = await callGeminiJSONOnce(backup, parts, systemInstruction);
        noteSystemKeyHealth("backup", true);
        return out;
      } catch (err2) {
        if (isGeminiKeyLevelError(err2)) noteSystemKeyHealth("backup", false, err2.message);
        else throw err2;
      }
    }
    const friendly = new Error("A IA do Ziza está temporariamente indisponível. A equipe já foi avisada; tente novamente em alguns minutos.");
    friendly.code = "AI_KEY_UNAVAILABLE";
    friendly.status = 503;
    throw friendly;
  }
}

async function callGeminiJSONOnce(apiKey, parts, systemInstruction) {
  if (!apiKey) throw new Error("GEMINI_NOT_CONFIGURED");
  assertAiGlobalBudget(apiKey);
  const cacheEntry = geminiDiscoveredModelCache.get(apiKey);
  const cachedModel = cacheEntry && cacheEntry.expiresAt > Date.now() ? cacheEntry.model : "";
  const initialCandidates = [
    ENV_GEMINI_MODEL,
    cachedModel,
    DEFAULT_GEMINI_MODEL,
    ...GEMINI_FALLBACK_MODELS
  ].map(normalizeGeminiModelId).filter(Boolean);

  const queue = [];
  const seen = new Set();
  const pushUnique = (m, toFront = false) => {
    const clean = normalizeGeminiModelId(m);
    if (!clean || seen.has(clean) || queue.includes(clean)) return;
    if (toFront) queue.unshift(clean);
    else queue.push(clean);
  };
  initialCandidates.forEach(m => pushUnique(m, false));

  const payload = {
    contents: [{ role: "user", parts }],
    generationConfig: {
      responseMimeType: "application/json",
      temperature: 0.2
    }
  };
  // v150: controle de custo — nível de raciocínio e teto de saída por ação
  const aiProfile = aiCostProfile(getBilling().currentAction ? getBilling().currentAction() : "");
  const callOpts = AI_CALL_OPTS.getStore();
  payload.generationConfig.maxOutputTokens = callOpts?.maxOut || aiProfile.maxOut;
  let thinkingOff = false;
  if (systemInstruction) {
    payload.systemInstruction = { parts: [{ text: systemInstruction }] };
  }

  let didDiscover = false;
  let lastErr = null;

  while (queue.length > 0 || !didDiscover) {
    if (!queue.length && !didDiscover) {
      didDiscover = true;
      const discovered = await discoverAvailableGeminiFlashModels(apiKey);
      discovered.forEach(m => pushUnique(m, false));
      if (!queue.length) break;
    }
    const model = queue.shift();
    if (!model || seen.has(model)) continue;
    seen.add(model);

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const thinking = thinkingOff ? null : thinkingConfigFor(model, aiProfile.level);
    const body = { ...payload, generationConfig: { ...payload.generationConfig, ...(thinking ? { thinkingConfig: thinking } : {}) } };
    const resp = await fetchWithTimeout(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify(body)
    }, aiProfile.timeoutMs);
    const json = await resp.json().catch(() => null);
    if (!resp.ok) {
      const errMsg = json?.error?.message || `Gemini API HTTP ${resp.status}`;
      lastErr = new Error(errMsg);
      lastErr.geminiStatus = resp.status;
      // Modelo que não aceita o ajuste de raciocínio: repete o mesmo modelo sem ele
      if (resp.status === 400 && thinking && /thinking/i.test(errMsg)) {
        thinkingOff = true;
        seen.delete(model);
        queue.unshift(model);
        continue;
      }
      const isModelIssue = [400, 404, 410].includes(resp.status)
        && /no longer available|not found|not supported|deprecated|invalid.*model|models\//i.test(errMsg);
      if (isModelIssue) {
        const suggestedMatches = [...errMsg.matchAll(/models\/(gemini-[a-z0-9._-]+)/gi)].map(m => m[1]);
        for (let i = suggestedMatches.length - 1; i >= 0; i--) {
          pushUnique(suggestedMatches[i], true);
        }
        continue;
      }
      throw lastErr;
    }

    geminiDiscoveredModelCache.set(apiKey, { model, expiresAt: Date.now() + 6 * 3600 * 1000 });
    try { recordAiCall(apiKey, json?.usageMetadata, getBilling().currentAction ? getBilling().currentAction() : ""); } catch {}
    try { getBilling().addAiUsage && getBilling().addAiUsage(json?.usageMetadata); } catch {}
    const rawTxt = json?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    if (!rawTxt) throw new Error("Gemini não retornou resposta estruturada.");
    try {
      return JSON.parse(rawTxt);
    } catch {
      const cleaned = rawTxt.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
      try { return JSON.parse(cleaned); } catch (parseErr) {
        // v181: trecho da ata super completa cortado no teto de saída — aproveita o que veio
        const saved = callOpts?.salvage ? salvageTruncatedHtmlJson(rawTxt) : null;
        if (saved) return saved;
        throw parseErr;
      }
    }
  }

  throw lastErr || new Error("Nenhum modelo Gemini disponível para gerar a resposta.");
}

function base64Url(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), "utf8");
  return buf.toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function buildGoogleWalletSaveUrl(issuerId, saJsonStr, activity, tripName, originHost) {
  let sa;
  try { sa = JSON.parse(saJsonStr); } catch { throw new Error("JSON da Service Account da Carteira do Google inválido."); }
  if (!sa.client_email || !sa.private_key) {
    throw new Error("Service Account precisa conter client_email e private_key.");
  }
  // v219 (M-08): chave colada com "\n" literal (comum em variáveis de ambiente) vira PEM válido
  sa.private_key = String(sa.private_key).replace(/\\n/g, "\n");
  const act = activity && typeof activity === "object" ? activity : {};
  const suffix = crypto.createHash("md5").update(`${act.id || act.name || "pass"}-${act.start || ""}`).digest("hex").slice(0, 12);
  const classId = `${issuerId}.ferias_pro_pass_v1`;
  const objectId = `${issuerId}.fp_${suffix}`;
  const actType = String(act.type || "Atividade");
  const isTravel = ["Viagem", "Voo", "Trem", "Ônibus", "Navio"].includes(actType);
  const typeBgColors = {
    Voo: "#0284c7",
    Navio: "#0e7490",
    Trem: "#0d9488",
    "Ônibus": "#d97706",
    Hospedagem: "#059669",
    Ingresso: "#4f46e5",
    Evento: "#e11d48",
    Passeio: "#9333ea",
    Restaurante: "#ea580c",
    Viagem: "#2563eb",
    Desenvolvimento: "#2563eb",
    "Reunião": "#0284c7",
    "Viagem Corp.": "#d97706",
    Recebimento: "#059669",
    Despesa: "#dc2626",
    Entrega: "#4f46e5",
    Marco: "#0ea5e9",
    Proposta: "#7c3aed",
    "Follow-up": "#7c3aed"
  };
  const dateLabel = act.end && act.end !== act.start ? `${act.start} até ${act.end}` : (act.start || "-");
  const subParts = [actType];
  if (act.from || act.to) subParts.push(`${act.from || "?"} -> ${act.to || "?"}`);
  if (act.startTime) subParts.push(`${String(act.startTime).slice(0, 5)}`);
  if (act.start) subParts.push(dateLabel);

  const ticketsArr = Array.isArray(act.tickets) ? act.tickets.filter(t => (Number(t.qty) || 0) > 0 && (Number(t.unitPrice) || 0) > 0) : [];
  const qrMap = { aztec: "AZTEC", pdf417: "PDF_417", code_128: "CODE_128" };
  const barcodeType = qrMap[String(act.qrFormat || "").toLowerCase()] || "QR_CODE";
  const barcodeValue = String(act.qrPayload || "").trim()
    || `MYPLAN|${act.id || suffix}|${act.name || ""}|${act.start || ""}|${act.bookingRef || ""}`;

  const textModulesData = [
    { id: "tipo", header: "Tipo", body: actType },
    {
      id: "data",
      header: isTravel ? "Saída / Chegada" : "Data",
      body: `${dateLabel}${act.startTime ? ` · ${String(act.startTime).slice(0, 5)}` : ""}`
    }
  ];
  if (act.from || act.to) {
    textModulesData.push({ id: "rota", header: actType === "Navio" ? "Porto / Rota" : "Origem -> Destino", body: `${act.from || "-"} -> ${act.to || "-"}` });
  }
  if (act.airline) {
    textModulesData.push({ id: "companhia", header: actType === "Navio" ? "Navio / Companhia" : "Cia / Transporte", body: String(act.airline).slice(0, 120) });
  }
  if (act.bookingRef) {
    textModulesData.push({ id: "reserva", header: "Localizador / Cabine / Código", body: String(act.bookingRef).slice(0, 120) });
  }
  if (act.client) {
    textModulesData.push({ id: "cliente", header: "Cliente / Conta", body: String(act.client).slice(0, 120) });
  }
  if (act.assignee) {
    textModulesData.push({ id: "responsavel", header: "Responsável", body: String(act.assignee).slice(0, 120) });
  }
  if (act.location) {
    textModulesData.push({ id: "local", header: "Local / Link", body: String(act.location).slice(0, 200) });
  }
  if (act.finDirection && act.finDirection !== "none" && Number(act.amount) > 0) {
    const sign = act.finDirection === "income" ? "+" : "-";
    textModulesData.push({ id: "financeiro", header: act.finDirection === "income" ? "Recebimento" : "Despesa", body: `${sign}R$ ${Number(act.amount).toFixed(2).replace(".", ",")}${act.finStatus ? ` (${act.finStatus})` : ""}` });
  }
  if (act.km || act.drive || act.toll) {
    const parts = [];
    if (act.km) parts.push(`${act.km} km`);
    if (act.drive) parts.push(`${act.drive} min`);
    if (act.toll) parts.push(`Pedágio R$ ${Number(act.toll).toFixed(2).replace(".", ",")}`);
    if (parts.length) textModulesData.push({ id: "rodovia", header: "Percurso", body: parts.join(" · ") });
  }
  if (ticketsArr.length || Number(act.extraCost) > 0) {
    const listTxt = ticketsArr.map(t => `${t.qty}x ${t.label || "Item"} (R$ ${Number(t.unitPrice).toFixed(2).replace(".", ",")})`).join(", ");
    const totalTxt = Number(act.extraCost) > 0 ? `R$ ${Number(act.extraCost).toFixed(2).replace(".", ",")}` : "";
    textModulesData.push({ id: "valores", header: "Ingressos / Valor", body: [listTxt, totalTxt ? `Total: ${totalTxt}` : ""].filter(Boolean).join(" · ") });
  }
  if (Array.isArray(act.tags) && act.tags.length) {
    textModulesData.push({ id: "tags", header: "Tags", body: act.tags.map(t => String(t)).join(", ").slice(0, 120) });
  }
  if (act.notes) {
    textModulesData.push({ id: "notas", header: "Observações", body: String(act.notes).slice(0, 400) });
  }

  const genericObj = {
    id: objectId,
    classId,
    state: "ACTIVE",
    genericType: "GENERIC_TYPE_UNSPECIFIED",
    hexBackgroundColor: typeBgColors[actType] || "#4f46e5",
    cardTitle: { defaultValue: { language: "pt-BR", value: `Ziza · ${tripName || "Planejamento"}` } },
    header: { defaultValue: { language: "pt-BR", value: act.name || "Reserva" } },
    subheader: { defaultValue: { language: "pt-BR", value: subParts.join(" · ") } },
    barcode: {
      type: barcodeType,
      value: barcodeValue,
      alternateText: String(act.bookingRef || act.airline || `MP-${suffix.toUpperCase()}`).slice(0, 36)
    },
    textModulesData
  };

  const claims = {
    iss: sa.client_email,
    aud: "google",
    typ: "savetowallet",
    iat: Math.floor(Date.now() / 1000),
    origins: originHost ? [originHost] : [],
    payload: {
      genericClasses: [{ id: classId, issuerName: "Ziza", reviewStatus: "UNDER_REVIEW" }],
      genericObjects: [genericObj]
    }
  };
  const headerB64 = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claimB64 = base64Url(JSON.stringify(claims));
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(`${headerB64}.${claimB64}`);
  const sig = signer.sign(sa.private_key);
  const jwt = `${headerB64}.${claimB64}.${base64Url(sig)}`;
  return `https://pay.google.com/gp/v/save/${jwt}`;
}

const BR_CITY_IATA = {
  brasilia: "BSB", "sao paulo": "GRU", guarulhos: "GRU", congonhas: "CGH",
  "rio de janeiro": "GIG", galeao: "GIG", "santos dumont": "SDU",
  manaus: "MAO", "porto alegre": "POA", salvador: "SSA", recife: "REC",
  fortaleza: "FOR", "belo horizonte": "CNF", confins: "CNF", curitiba: "CWB",
  florianopolis: "FLN", belem: "BEL", goiania: "GYN", vitoria: "VIX",
  natal: "NAT", maceio: "MCZ", campinas: "VCP", viracopos: "VCP",
  cuiaba: "CGB", "campo grande": "CGR", "joao pessoa": "JPA", aracaju: "AJU",
  "sao luis": "SLZ", teresina: "THE", palmas: "PMW", "porto velho": "PVH",
  macapa: "MCP", "boa vista": "BVB", "rio branco": "RBR", navegantes: "NVT",
  "foz do iguacu": "IGU", "porto seguro": "BPS", ilheus: "IOS", uberlandia: "UDI"
};

function resolveIataAirportCode(rawText) {
  const s = String(rawText || "").trim();
  if (!s) return "";
  const direct = s.match(/\b([A-Z]{3})\b/);
  if (direct && !["IDA", "VOL", "VOO", "DIA", "BUS", "CAR", "PDF", "BRL"].includes(direct[1])) {
    return direct[1];
  }
  const norm = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  for (const [city, code] of Object.entries(BR_CITY_IATA)) {
    if (norm.includes(city)) return code;
  }
  return "";
}

function parseCarrierAndFlightNumber(carrierRaw, flightNumRaw) {
  const combined = `${String(flightNumRaw || "").trim()} ${String(carrierRaw || "").trim()}`.trim();
  const m = combined.match(/\b([A-Z0-9]{2})\s*[-]?\s*(\d{1,5})\b/i);
  if (m) {
    return { carrierIataCode: m[1].toUpperCase(), flightNumber: m[2] };
  }
  const cNorm = String(carrierRaw || "").toLowerCase();
  let code = "MP";
  if (cNorm.includes("latam") || cNorm.includes("tam")) code = "LA";
  else if (cNorm.includes("gol")) code = "G3";
  else if (cNorm.includes("azul")) code = "AD";
  else if (cNorm.includes("voepass") || cNorm.includes("passaredo")) code = "2Z";
  else if (cNorm.includes("tap")) code = "TP";
  else if (cNorm.includes("american")) code = "AA";
  else if (cNorm.includes("united")) code = "UA";
  else if (cNorm.includes("delta")) code = "DL";
  else if (cNorm.includes("copa")) code = "CM";
  else if (cNorm.includes("air france")) code = "AF";
  else if (cNorm.includes("lufthansa")) code = "LH";
  else if (cNorm.includes("iberia")) code = "IB";
  else if (cNorm.includes("emirates")) code = "EK";
  else if (cNorm.includes("qatar")) code = "QR";
  const digits = String(flightNumRaw || "").replace(/\D+/g, "").slice(0, 5) || "0001";
  return { carrierIataCode: code, flightNumber: digits };
}

function normalizeWalletLocalDateTime(dtStr, fallbackDateIso) {
  const clean = String(dtStr || "").trim().replace(" ", "T");
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?/.test(clean)) {
    return clean.length === 16 ? `${clean}:00` : clean.slice(0, 19);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return `${clean}T08:00:00`;
  if (fallbackDateIso && /^\d{4}-\d{2}-\d{2}$/.test(fallbackDateIso)) return `${fallbackDateIso}T08:00:00`;
  return `${new Date().toISOString().slice(0, 10)}T08:00:00`;
}

function buildGoogleWalletSegmentSaveUrl(issuerId, saJsonStr, segment, card, tripName, originHost) {
  let sa;
  try { sa = JSON.parse(saJsonStr); } catch { throw new Error("JSON da Service Account da Carteira do Google inválido."); }
  if (!sa.client_email || !sa.private_key) {
    throw new Error("Service Account precisa conter client_email e private_key.");
  }
  const privateKey = String(sa.private_key).replace(/\\n/g, "\n");
  const seg = segment && typeof segment === "object" ? segment : {};
  const crd = card && typeof card === "object" ? card : {};

  const legLabels = {
    ida: "Ida",
    conexao_ida: "Conexão Ida",
    volta: "Volta",
    conexao_volta: "Conexão Volta",
    outro: "Trecho"
  };
  const legLabel = legLabels[String(seg.legType || "ida").toLowerCase()] || "Trecho";
  const transport = String(seg.transport || crd.travelDetails?.transport || "Avião").trim() || "Avião";
  const originTxt = String(seg.origin || "").trim() || "Origem";
  const destTxt = String(seg.destination || crd.location || "").trim() || "Destino";
  const passenger = String(seg.passengerName || crd.assignee || "Passageiro").trim().slice(0, 80);
  const locator = String(seg.locator || "").trim().toUpperCase().slice(0, 40);
  const seat = String(seg.seat || "").trim().toUpperCase().slice(0, 16);
  const carrier = String(seg.carrier || "").trim().slice(0, 60);
  const flightNum = String(seg.flightNumber || "").trim().slice(0, 24);
  const depDt = normalizeWalletLocalDateTime(seg.departAt, crd.start);
  const arrDt = seg.arriveAt ? normalizeWalletLocalDateTime(seg.arriveAt, crd.end || crd.start) : "";

  const suffix = crypto
    .createHash("md5")
    .update(`${crd.id || "card"}-${seg.id || "seg"}-${originTxt}-${destTxt}-${depDt}`)
    .digest("hex")
    .slice(0, 14);

  const bcMap = {
    aztec: "AZTEC",
    pdf417: "PDF_417",
    pdf_417: "PDF_417",
    code_128: "CODE_128",
    code128: "CODE_128",
    qr_code: "QR_CODE",
    qr: "QR_CODE"
  };
  const barcodeType = bcMap[String(seg.barcodeType || "").toLowerCase()] || "QR_CODE";
  const barcodeValue = String(seg.barcodeValue || "").trim()
    || `MYPLAN|${legLabel.toUpperCase()}|${originTxt}->${destTxt}|${depDt}|${carrier} ${flightNum}|${locator || suffix}|${passenger}`.slice(0, 240);

  const isAir = /avi[aã]o|a[eé]re|voo|flight/i.test(transport) || Boolean(flightNum);
  const origIata = resolveIataAirportCode(originTxt);
  const destIata = resolveIataAirportCode(destTxt);

  let payload;
  let objectType;

  if (isAir && origIata && destIata && origIata !== destIata) {
    objectType = "flightObject";
    const { carrierIataCode, flightNumber } = parseCarrierAndFlightNumber(carrier, flightNum);
    const classId = `${issuerId}.mp_flt_${suffix}`;
    const objectId = `${issuerId}.mp_fltobj_${suffix}`;
    const flightClass = {
      id: classId,
      issuerName: "Ziza",
      reviewStatus: "UNDER_REVIEW",
      localScheduledDepartureDateTime: depDt,
      flightHeader: {
        carrier: {
          carrierIataCode,
          airlineName: carrier ? { defaultValue: { language: "pt-BR", value: carrier } } : undefined
        },
        flightNumber
      },
      origin: {
        airportIataCode: origIata,
        terminal: seg.terminal ? String(seg.terminal).slice(0, 16) : undefined,
        gate: seg.gate ? String(seg.gate).slice(0, 16) : undefined
      },
      destination: {
        airportIataCode: destIata
      }
    };
    if (arrDt) flightClass.localScheduledArrivalDateTime = arrDt;

    const flightObject = {
      id: objectId,
      classId,
      state: "ACTIVE",
      hexBackgroundColor: String(seg.legType || "").includes("volta") ? "#059669" : "#0284c7",
      passengerName: passenger,
      reservationInfo: {
        confirmationCode: locator || `MP${suffix.slice(0, 6).toUpperCase()}`
      },
      boardingAndSeatingInfo: seat ? { seatNumber: seat } : undefined,
      barcode: {
        type: barcodeType,
        value: barcodeValue,
        alternateText: (locator || `${carrierIataCode}${flightNumber}`).slice(0, 32)
      },
      textModulesData: [
        { id: "trecho", header: "Trecho", body: `${legLabel}: ${originTxt} → ${destTxt}` },
        crd.name ? { id: "evento", header: "Evento / Missão", body: String(crd.name).slice(0, 140) } : null,
        seg.notes ? { id: "obs", header: "Observações", body: String(seg.notes).slice(0, 300) } : null
      ].filter(Boolean)
    };
    payload = {
      flightClasses: [flightClass],
      flightObjects: [flightObject]
    };
  } else {
    objectType = "genericObject";
    const classId = `${issuerId}.myplan_travel_seg_v1`;
    const objectId = `${issuerId}.mp_seg_${suffix}`;
    const fmtDtBR = (iso) => {
      if (!iso) return "";
      const [d, t] = iso.split("T");
      const [y, m, day] = (d || "").split("-");
      return `${day}/${m}/${y}${t ? ` ${t.slice(0, 5)}` : ""}`;
    };
    const textModulesData = [
      { id: "passageiro", header: "Passageiro", body: passenger },
      { id: "partida", header: "Partida", body: fmtDtBR(depDt) || "-" }
    ];
    if (arrDt) textModulesData.push({ id: "chegada", header: "Chegada", body: fmtDtBR(arrDt) });
    if (carrier || flightNum) textModulesData.push({ id: "cia", header: "Companhia / Transporte", body: [transport, carrier, flightNum].filter(Boolean).join(" · ") });
    if (locator) textModulesData.push({ id: "localizador", header: "Localizador / Código", body: locator });
    if (seat) textModulesData.push({ id: "assento", header: "Assento", body: seat });
    if (crd.name) textModulesData.push({ id: "evento", header: "Evento / Cartão", body: String(crd.name).slice(0, 140) });
    if (seg.notes) textModulesData.push({ id: "obs", header: "Observações", body: String(seg.notes).slice(0, 300) });

    const bgByTransport = {
      "Avião": "#0284c7",
      "Ônibus": "#d97706",
      "Carro": "#0f766e",
      "Outro": "#4f46e5"
    };
    const genericObj = {
      id: objectId,
      classId,
      state: "ACTIVE",
      genericType: "GENERIC_TYPE_UNSPECIFIED",
      hexBackgroundColor: bgByTransport[transport] || "#2563eb",
      cardTitle: { defaultValue: { language: "pt-BR", value: `Ziza · ${legLabel} (${transport})` } },
      header: { defaultValue: { language: "pt-BR", value: `${originTxt} → ${destTxt}` } },
      subheader: { defaultValue: { language: "pt-BR", value: [fmtDtBR(depDt), carrier, flightNum].filter(Boolean).join(" · ") || (tripName || "Viagem") } },
      barcode: {
        type: barcodeType,
        value: barcodeValue,
        alternateText: (locator || `${carrier} ${flightNum}`.trim() || `MP-${suffix.slice(0, 6).toUpperCase()}`).slice(0, 36)
      },
      textModulesData
    };
    payload = {
      genericClasses: [{ id: classId, issuerName: "Ziza", reviewStatus: "UNDER_REVIEW" }],
      genericObjects: [genericObj]
    };
  }

  const claims = {
    iss: sa.client_email,
    aud: "google",
    typ: "savetowallet",
    iat: Math.floor(Date.now() / 1000),
    origins: originHost ? [originHost] : [],
    payload
  };
  const headerB64 = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claimB64 = base64Url(JSON.stringify(claims));
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(`${headerB64}.${claimB64}`);
  const sig = signer.sign(privateKey);
  const jwt = `${headerB64}.${claimB64}.${base64Url(sig)}`;
  return {
    saveUrl: `https://pay.google.com/gp/v/save/${jwt}`,
    objectType
  };
}

/* ---------- ZERO-DEPENDENCY .PKPASS (ZIP) PARA CARTEIRA DO GOOGLE ---------- */
const CRC32_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipBuffer(entries) {
  const localParts = [];
  const cdParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(String(entry.name || "file"), "utf8");
    const dataBuf = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(String(entry.data || ""), "utf8");
    const crc = crc32(dataBuf);

    const lf = Buffer.alloc(30 + nameBuf.length);
    lf.writeUInt32LE(0x04034b50, 0);
    lf.writeUInt16LE(20, 4);
    lf.writeUInt16LE(0x0800, 6);
    lf.writeUInt16LE(0, 8);
    lf.writeUInt16LE(0, 10);
    lf.writeUInt16LE(0x5421, 12);
    lf.writeUInt32LE(crc, 14);
    lf.writeUInt32LE(dataBuf.length, 18);
    lf.writeUInt32LE(dataBuf.length, 22);
    lf.writeUInt16LE(nameBuf.length, 26);
    lf.writeUInt16LE(0, 28);
    nameBuf.copy(lf, 30);

    const cd = Buffer.alloc(46 + nameBuf.length);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(0, 10);
    cd.writeUInt16LE(0, 12);
    cd.writeUInt16LE(0x5421, 14);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(dataBuf.length, 20);
    cd.writeUInt32LE(dataBuf.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt16LE(0, 30);
    cd.writeUInt16LE(0, 32);
    cd.writeUInt16LE(0, 34);
    cd.writeUInt16LE(0, 36);
    cd.writeUInt32LE(0, 38);
    cd.writeUInt32LE(offset, 42);
    nameBuf.copy(cd, 46);

    localParts.push(lf, dataBuf);
    cdParts.push(cd);
    offset += lf.length + dataBuf.length;
  }

  const cdBuf = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, cdBuf, eocd]);
}

let cachedPassIconPng = null;
function getPassIconPng() {
  if (cachedPassIconPng) return cachedPassIconPng;
  try {
    const p = BrandIcon.resolveBrandFile(DATA_DIR, "icon-192.png") || path.join(STATIC_DIR, "icons", "icon-192.png");
    if (fs.existsSync(p)) cachedPassIconPng = fs.readFileSync(p);
  } catch {}
  return cachedPassIconPng;
}

function buildPkpassBuffer(activity, tripName) {
  const act = activity && typeof activity === "object" ? activity : {};
  const suffix = crypto.createHash("md5").update(`${act.id || act.name || "pass"}-${act.start || ""}`).digest("hex").slice(0, 12);
  const actType = String(act.type || "Atividade");
  const cleanName = String(act.name || "Reserva Ziza").trim();
  const dateLabel = act.end && act.end !== act.start ? `${act.start} a ${act.end}` : (act.start || "-");
  const totalCost = Number(act.extraCost) || 0;
  const ticketsArr = Array.isArray(act.tickets) ? act.tickets.filter(t => (Number(t.qty) || 0) > 0 && (Number(t.unitPrice) || 0) > 0) : [];
  const totalTickets = ticketsArr.reduce((s, t) => s + (Number(t.qty) || 0), 0);

  const bgColors = {
    Voo: "rgb(2, 132, 199)",
    Navio: "rgb(14, 116, 144)",
    Trem: "rgb(13, 148, 136)",
    "Ônibus": "rgb(217, 119, 6)",
    Hospedagem: "rgb(5, 150, 105)",
    Ingresso: "rgb(79, 70, 229)",
    Evento: "rgb(225, 29, 72)",
    Passeio: "rgb(147, 51, 234)",
    Restaurante: "rgb(234, 88, 12)",
    Viagem: "rgb(37, 99, 235)",
    Desenvolvimento: "rgb(37, 99, 235)",
    "Reunião": "rgb(2, 132, 199)",
    "Viagem Corp.": "rgb(217, 119, 6)",
    Recebimento: "rgb(5, 150, 105)",
    Despesa: "rgb(220, 38, 38)",
    Entrega: "rgb(79, 70, 229)",
    Marco: "rgb(14, 165, 233)",
    Proposta: "rgb(124, 58, 237)",
    "Follow-up": "rgb(124, 58, 237)"
  };

  const qrMap = {
    aztec: "PKBarcodeFormatAztec",
    pdf417: "PKBarcodeFormatPDF417",
    code_128: "PKBarcodeFormatCode128"
  };
  const pkBarcodeFormat = qrMap[String(act.qrFormat || "").toLowerCase()] || "PKBarcodeFormatQR";
  const barcodeMsg = String(act.qrPayload || "").trim()
    || `MYPLAN|${act.id || suffix}|${cleanName}|${act.start || ""}|${act.bookingRef || ""}`;
  const mainBarcode = {
    message: barcodeMsg,
    format: pkBarcodeFormat,
    messageEncoding: pkBarcodeFormat === "PKBarcodeFormatQR" ? "utf-8" : "iso-8859-1",
    altText: String(act.bookingRef || act.airline || `MP-${suffix.toUpperCase()}`).slice(0, 36)
  };

  const passObj = {
    formatVersion: 1,
    passTypeIdentifier: "pass.com.myplan.pass",
    serialNumber: `mp-${suffix}`,
    teamIdentifier: "MYPLAN1",
    organizationName: "Ziza",
    description: `${cleanName} — ${tripName || "Planejamento"}`,
    logoText: "Ziza",
    backgroundColor: bgColors[actType] || "rgb(79, 70, 229)",
    foregroundColor: "rgb(255, 255, 255)",
    labelColor: "rgb(224, 231, 255)",
    barcode: mainBarcode,
    barcodes: [mainBarcode]
  };

  if (/^\d{4}-\d{2}-\d{2}$/.test(String(act.start || ""))) {
    const tStr = (act.startTime && /^\d{2}:\d{2}/.test(String(act.startTime))) ? String(act.startTime).slice(0, 5) + ":00" : "09:00:00";
    passObj.relevantDate = `${act.start}T${tStr}-03:00`;
  }

  const isTravel = ["Viagem", "Voo", "Trem", "Ônibus", "Navio"].includes(actType);
  const secondaryFields = [
    { key: "trip", label: "PLANEJAMENTO", value: String(tripName || "Ziza").slice(0, 48) },
    { key: "date", label: isTravel ? "SAÍDA / CHEGADA" : "DATA", value: dateLabel }
  ];
  if (act.airline) {
    secondaryFields.push({ key: "carrier", label: actType === "Navio" ? "NAVIO / CIA" : "CIA / EMPRESA", value: String(act.airline).slice(0, 48) });
  }
  const auxiliaryFields = [];
  if (act.startTime) auxiliaryFields.push({ key: "time", label: "HORÁRIO", value: String(act.startTime).slice(0, 5) });
  if (act.bookingRef) auxiliaryFields.push({ key: "ref", label: "LOCALIZADOR", value: String(act.bookingRef).slice(0, 32) });
  if (act.location) auxiliaryFields.push({ key: "loc", label: "LOCAL", value: String(act.location).slice(0, 40) });
  if (act.client) auxiliaryFields.push({ key: "client", label: "CLIENTE", value: String(act.client).slice(0, 32) });
  if (totalTickets > 0) auxiliaryFields.push({ key: "tickets", label: "INGRESSOS", value: `${totalTickets} un.` });
  if (totalCost > 0) auxiliaryFields.push({ key: "cost", label: "VALOR", value: `R$ ${totalCost.toFixed(2).replace(".", ",")}` });
  else if (act.finDirection && act.finDirection !== "none" && Number(act.amount) > 0) {
    auxiliaryFields.push({ key: "fin", label: act.finDirection === "income" ? "RECEBIMENTO" : "DESPESA", value: `R$ ${Number(act.amount).toFixed(2).replace(".", ",")}` });
  }

  const backFields = [
    { key: "type_full", label: "Tipo de Atividade", value: actType },
    { key: "dates_full", label: isTravel ? "Saída e Chegada" : "Período", value: dateLabel }
  ];
  if (act.from || act.to) backFields.push({ key: "route", label: actType === "Navio" ? "Porto / Rota" : "Origem -> Destino", value: `${act.from || "-"} -> ${act.to || "-"}` });
  if (act.airline) backFields.push({ key: "airline_full", label: actType === "Navio" ? "Navio / Companhia" : "Companhia / Transporte", value: String(act.airline).slice(0, 120) });
  if (act.bookingRef) backFields.push({ key: "booking_full", label: "Localizador / Reserva / Cabine", value: String(act.bookingRef).slice(0, 120) });
  if (act.km || act.drive || act.toll) {
    const road = [];
    if (act.km) road.push(`${act.km} km`);
    if (act.drive) road.push(`${act.drive} min`);
    if (act.toll) road.push(`Pedágio R$ ${Number(act.toll).toFixed(2).replace(".", ",")}`);
    if (road.length) backFields.push({ key: "road_info", label: "Dados do Percurso", value: road.join(" · ") });
  }
  if (ticketsArr.length) {
    backFields.push({
      key: "ticket_detail",
      label: "Detalhamento de Ingressos / Passagens",
      value: ticketsArr.map(t => `${t.qty}x ${t.label || "Item"} @ R$ ${Number(t.unitPrice).toFixed(2).replace(".", ",")}`).join(" | ")
    });
  }
  if (Array.isArray(act.tags) && act.tags.length) {
    backFields.push({ key: "tags", label: "Tags", value: act.tags.map(t => String(t)).join(", ").slice(0, 120) });
  }
  if (act.notes) backFields.push({ key: "notes", label: "Observações", value: String(act.notes).slice(0, 500) });

  const isTransit = actType === "Voo" || actType === "Trem" || actType === "Ônibus" || actType === "Navio";
  if (isTransit) {
    const tType = actType === "Voo"
      ? "PKTransitTypeAir"
      : actType === "Trem"
        ? "PKTransitTypeTrain"
        : actType === "Navio"
          ? "PKTransitTypeBoat"
          : "PKTransitTypeBus";
    passObj.boardingPass = {
      transitType: tType,
      headerFields: [{ key: "type", label: "EMBARQUE", value: actType.toUpperCase() }],
      primaryFields: (act.from || act.to)
        ? [
            { key: "origin", label: "ORIGEM", value: String(act.from || "Origem").slice(0, 28) },
            { key: "dest", label: "DESTINO", value: String(act.to || cleanName).slice(0, 28) }
          ]
        : [{ key: "title", label: "TRECHO", value: cleanName.slice(0, 42) }],
      secondaryFields,
      auxiliaryFields,
      backFields
    };
  } else if (["Ingresso", "Evento", "Passeio", "Restaurante"].includes(actType) || totalTickets > 0) {
    passObj.eventTicket = {
      headerFields: [{ key: "dateh", label: "DATA", value: act.start || "-" }],
      primaryFields: [{ key: "event", label: actType.toUpperCase(), value: cleanName.slice(0, 48) }],
      secondaryFields,
      auxiliaryFields,
      backFields
    };
  } else {
    passObj.generic = {
      headerFields: [{ key: "typeh", label: "ATIVIDADE", value: actType.toUpperCase() }],
      primaryFields: [{ key: "main", label: "TÍTULO", value: cleanName.slice(0, 48) }],
      secondaryFields,
      auxiliaryFields,
      backFields
    };
  }

  const entries = [{ name: "pass.json", data: Buffer.from(JSON.stringify(passObj, null, 2), "utf8") }];
  const iconPng = getPassIconPng();
  if (iconPng) {
    entries.push({ name: "icon.png", data: iconPng });
    entries.push({ name: "icon@2x.png", data: iconPng });
    entries.push({ name: "logo.png", data: iconPng });
  }
  const manifestObj = {};
  entries.forEach(e => {
    manifestObj[e.name] = crypto.createHash("sha1").update(e.data).digest("hex");
  });
  entries.push({ name: "manifest.json", data: Buffer.from(JSON.stringify(manifestObj, null, 2), "utf8") });
  return buildZipBuffer(entries);
}

const walletPassTokens = new Map();
function storeWalletPkpass(buf, activityName) {
  const now = Date.now();
  for (const [k, v] of walletPassTokens.entries()) {
    if (v.expiresAt <= now) walletPassTokens.delete(k);
  }
  if (walletPassTokens.size >= 400) {
    const oldestKey = walletPassTokens.keys().next().value;
    if (oldestKey) walletPassTokens.delete(oldestKey);
  }
  const token = crypto.randomBytes(24).toString("hex");
  const cleanFile = safeFileName(String(activityName || "passe_my_plan").replace(/\s+/g, "_").replace(/[^\w-]/g, "")) || "passe_my_plan";
  walletPassTokens.set(token, {
    buf,
    filename: `${cleanFile}.pkpass`,
    expiresAt: now + 15 * 60 * 1000
  });
  return { token, filename: `${cleanFile}.pkpass` };
}

let enterpriseRoutes = null;
function getEnterpriseRoutes() {
  if (!enterpriseRoutes) {
    enterpriseRoutes = Enterprise.install({
      getDb: () => db, saveDb, getAuthUser, getTripAccess, sendJson, readBody, getEffectiveCredentials,
      callGeminiJSON, resolveRequestLang, withAiLanguageDirective, checkRateLimit, getClientIp,
      applySecurityHeaders, serveStaticFile, crypto, STATIC_DIR
    });
  }
  return enterpriseRoutes;
}

let billingApi = null;
function getBilling() {
  if (!billingApi) {
    billingApi = Billing.install({
      getDb: () => db, saveDb, getAuthUser, sendJson, readBody, isSuperAdminEmail, findUserByAnyEmail, getTripAccess,
      getUserOwnGeminiKey: u => decryptSecret(u?.integrations?.geminiKeyEnc || u?.integrations?.geminiKey),
      auditLog: (action, info) => auditLog(action, info),
      getAppBaseUrl,
      // v128: Stripe (chaves do .env ou do Cofre de Credenciais; nunca registradas em log)
      gateway: BillingStripe.create({
        getKeys: () => {
          const c = getGlobalConfig();
          return { secretKey: c.stripeSecretKey, webhookSecret: c.stripeWebhookSecret };
        },
        log: (action, info) => auditLog(`billing.${action}`, { detail: JSON.stringify(info || {}).slice(0, 200) })
      })
    });
  }
  return billingApi;
}

let whatsAppRoutes = null;
function getWhatsApp() {
  if (!whatsAppRoutes) {
    whatsAppRoutes = WhatsApp.install({
      getDb: () => db, saveDb, getAuthUser, getTripAccess, sendJson, readBody, getEffectiveCredentials,
      getUserOwnGeminiKey: u => decryptSecret(u?.integrations?.geminiKeyEnc || u?.integrations?.geminiKey),
      resolveRequestLang, checkRateLimit, getClientIp, isSuperAdminEmail, getTripMode, uid, storeAttachmentBlob,
      safeFileName, pushNotificationToUser, getAllTripMemberIds, getAppBaseUrl,
      // v188: arquivos da triagem ficam em DATA_DIR/wa-triage até a ação terminar (sobrevivem a reinícios)
      dataDir: DATA_DIR,
      // v132: o Copiloto envia anexos do projeto pelo WhatsApp
      readAttachmentFile: meta => {
        const fp = attachmentFilePath(meta);
        try {
          if (!fp) return null;
          // v218 (M-09): confere o tamanho no disco antes de carregar na memória (limite do envio: 100 MB)
          const st = fs.statSync(fp);
          if (!st.isFile() || st.size > 100 * 1024 * 1024) return null;
          return fs.readFileSync(fp);
        } catch { return null; }
      },
      auditLog: (action, info) => auditLog(action, info),
      getBilling,
      geminiModels: () => [ENV_GEMINI_MODEL, DEFAULT_GEMINI_MODEL, ...GEMINI_FALLBACK_MODELS],
      // v144: teto global de IA também vale para o Copiloto
      aiGuard: {
        assert: assertAiGlobalBudget,
        record: recordAiCall,
        // v158: chave reserva para quando o Google recusa a principal
        backupFor: key => {
          const g = getGlobalConfig();
          const k = String(key || "").trim();
          return k && k === String(g.geminiKey || "").trim() && g.geminiKeyBackup && g.geminiKeyBackup !== k ? g.geminiKeyBackup : "";
        },
        isKeyError: err => isGeminiKeyLevelError(err),
        health: (key, ok, msg) => {
          const g = getGlobalConfig();
          const k = String(key || "").trim();
          const which = k === String(g.geminiKey || "").trim() ? "primary" : k === String(g.geminiKeyBackup || "").trim() ? "backup" : "";
          if (which) noteSystemKeyHealth(which, ok, msg);
        }
      },
      // v136: exportações (.ics) e sincronização automática com o Google Agenda
      buildTripIcs,
      getGcal: () => getGcal()
    });
  }
  return whatsAppRoutes;
}

let gcalRoutes = null;
function getGcal() {
  if (!gcalRoutes) {
    gcalRoutes = GcalSync.install({
      getDb: () => db, saveDb, getAuthUser, getTripAccess, getTripMode, sendJson, readBody, encryptSecret, decryptSecret,
      auditLog: (action, info) => auditLog(action, info),
      appUrl: () => (getGlobalConfig().appBaseUrl || "https://zizaplan.com"),
      getGoogleOAuth: () => {
        const sys = getGlobalConfig();
        return { clientId: sys.googleClientId, clientSecret: sys.googleClientSecret };
      }
    });
  }
  return gcalRoutes;
}

// v161: importar agenda por link ICS (uma vez ou assinatura que se atualiza sozinha)
let calImportRoutes = null;
function getCalendarImport() {
  if (!calImportRoutes) {
    calImportRoutes = CalendarImport.install({
      getDb: () => db, saveDb, getAuthUser, getTripAccess, getTripMode, sendJson, readBody, encryptSecret, decryptSecret,
      assertSafePublicUrl, checkRateLimit, uid: prefix => `${prefix}${crypto.randomBytes(8).toString("hex")}`,
      auditLog: (action, info) => auditLog(action, info)
    });
  }
  return calImportRoutes;
}

let bizagiRoutes = null;
function getBizagiRoutes() {
  if (!bizagiRoutes) {
    bizagiRoutes = Bizagi.install({
      getDb: () => db, getAuthUser, getTripAccess, sendJson, readBody, getEffectiveCredentials,
      callGeminiJSON, resolveRequestLang, withAiLanguageDirective, checkRateLimit
    });
  }
  return bizagiRoutes;
}

let diagramShareRoutes = null;
function getDiagramShareRoutes() {
  if (!diagramShareRoutes) {
    diagramShareRoutes = DiagramShare.install({
      getDb: () => db, getAuthUser, sendJson, readBody, checkRateLimit, findUserByAnyEmail, pushNotificationToUser, saveDb
    });
  }
  return diagramShareRoutes;
}

let mindmapRoutes = null;
function getMindmapRoutes() {
  if (!mindmapRoutes) {
    mindmapRoutes = Mindmap.install({
      getDb: () => db, getAuthUser, getTripAccess, sendJson, readBody, getEffectiveCredentials,
      callGeminiJSON, resolveRequestLang, withAiLanguageDirective, checkRateLimit
    });
  }
  return mindmapRoutes;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const pathname = url.pathname;

  try {
    if (pathname.startsWith("/api/") && !validateSameOriginMutation(req)) {
      return sendJson(res, 403, { ok: false, error: "Origem da requisição não autorizada (CSRF)." });
    }

    /* ---------- MONETIZAÇÃO (v119): créditos de IA + rotas de planos ---------- */
    if (pathname.startsWith("/api/")) {
      const aiGate = getBilling().aiPrecheck(req, pathname);
      if (aiGate?.gate) return sendJson(res, aiGate.gate.status, aiGate.gate.body);
      // v153: uma geração de IA por vez por usuário (clique duplo, várias abas) e no máximo 15 por minuto.
      if (aiGate?.pending) {
        const aiUid = aiGate.pending.userId;
        if (aiInflight.has(aiUid)) {
          return sendJson(res, 429, { ok: false, code: "AI_BUSY", error: "Já existe uma geração de IA em andamento na sua conta. Aguarde ela terminar." });
        }
        const aiRl = checkRateLimit(`ai_min:${aiUid}`, AI_MAX_PER_MINUTE, 60 * 1000);
        if (!aiRl.allowed) {
          res.setHeader("Retry-After", String(aiRl.retryAfterSec));
          return sendJson(res, 429, { ok: false, code: "AI_RATE_LIMIT", error: "Muitas gerações de IA em pouco tempo. Aguarde um instante." });
        }
        aiInflight.add(aiUid);
        let released = false;
        const release = () => { if (!released) { released = true; aiInflight.delete(aiUid); } };
        // v218 (A-13): tarefa em segundo plano (HTTP 202) segura a vez até terminar de verdade
        req.__aiRelease = release;
        const releaseOnResponse = () => { if (!req.__aiHoldForJob) release(); };
        res.once("finish", releaseOnResponse);
        res.once("close", releaseOnResponse);
      }
      if ((pathname.startsWith("/api/billing/") || pathname.startsWith("/api/admin/billing")) && await getBilling().handle(req, res, pathname)) return;
      /* ---------- COPILOTO WHATSAPP (v126): Evolution API v2 ---------- */
      if ((pathname.startsWith("/api/whatsapp/") || pathname.startsWith("/api/admin/whatsapp") || pathname.startsWith("/api/webhooks/evolution")) && await getWhatsApp().handle(req, res, pathname)) return;
      if (pathname.startsWith("/api/gcal/") && await getGcal().handle(req, res, pathname, url)) return;
      if (pathname.startsWith("/api/calendar/") && await getCalendarImport().handle(req, res, pathname, url)) return;
    }

    /* ---------- HEALTH & CONFIG ---------- */
    if (pathname === "/api/health" && req.method === "GET") {
      const sys = getGlobalConfig();
      return sendJson(res, 200, {
        ok: true,
        mode: "multi-user",
        version: APP_VERSION,
        storage: storage ? storage.engine : "json-atomic",
        encryption: "aes-256-gcm",
        googleClientId: getServerGoogleClientId(),
        hasGemini: Boolean(sys.geminiKey),
        hasMaps: Boolean(sys.gmapsKey),
        hasWallet: Boolean(sys.walletIssuerId && sys.walletSaJson),
        hasEmailSender: isEmailTransportConfigured(),
        inboundEmailDomain: INBOUND_CARD_DOMAIN,
        inboundSmtpPort: inboundSmtpListeningPort
      });
    }

    if (pathname === "/api/auth/config" && req.method === "GET") {
      const sys = getGlobalConfig();
      return sendJson(res, 200, {
        ok: true,
        googleClientId: getServerGoogleClientId(),
        hasGemini: Boolean(sys.geminiKey),
        hasMaps: Boolean(sys.gmapsKey),
        hasWallet: Boolean(sys.walletIssuerId && sys.walletSaJson),
        hasEmailSender: isEmailTransportConfigured()
      });
    }

    /* ---------- AUTH ---------- */
    if (pathname === "/api/auth/register" && req.method === "POST") {
      const ip = getClientIp(req);
      const rl = checkRateLimit(`signup:${ip}`, SIGNUP_MAX_ATTEMPTS, 60 * 60 * 1000);
      if (!rl.allowed) {
        return sendJson(res, 429, { ok: false, error: `Muitos cadastros deste endereço. Tente novamente em ${rl.retryAfterSec}s.` });
      }
      const body = await readBody(req);
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return sendJson(res, 400, { ok: false, error: "Informe nome e um e-mail válido." });
      }
      const pwCheck = validateStrongPassword(password);
      if (!pwCheck.valid) {
        return sendJson(res, 400, { ok: false, error: pwCheck.error });
      }
      const exists = Object.values(db.users).find(u => u.email === email);
      if (exists) {
        return sendJson(res, 409, { ok: false, error: "Este e-mail já está cadastrado." });
      }
      // v153: e-mails temporários/descartáveis não criam conta (fazenda de créditos grátis).
      if (isDisposableEmail(email)) {
        auditLog("auth.register_blocked", { email, ip, detail: "E-mail descartável" });
        return sendJson(res, 400, { ok: false, code: "DISPOSABLE_EMAIL", error: "Use um e-mail pessoal ou corporativo permanente. E-mails temporários não são aceitos." });
      }
      // v153: no máximo 3 contas novas por dia vindas do mesmo IP.
      // (loopback = acesso local/testes; atrás do nginx o IP real vem no X-Real-IP)
      const isLoopbackIp = /^(127\.|::1$|::ffff:127\.)/.test(String(ip));
      const rlNew = isLoopbackIp ? { allowed: true } : checkRateLimit(`signup_new:${ip}`, SIGNUP_NEW_PER_DAY, 24 * 60 * 60 * 1000);
      if (!rlNew.allowed) {
        auditLog("auth.register_throttled", { email, ip, detail: "Limite diário de contas por IP" });
        return sendJson(res, 429, { ok: false, error: "Limite de novas contas por dia atingido nesta rede. Tente novamente amanhã ou entre com o Google." });
      }
      const userId = uid("u_");
      const now = Date.now();
      // v153: os créditos de boas-vindas ficam retidos até o e-mail ser confirmado (só quando há envio de e-mail).
      const holdWelcome = WELCOME_REQUIRES_EMAIL_VERIFICATION && isEmailTransportConfigured() && !isSuperAdminEmail(email);
      db.users[userId] = {
        id: userId,
        name,
        email,
        passwordHash: hashPassword(password),
        emailVerified: false,
        ...(holdWelcome ? { welcomeHold: true } : {}),
        welcomeEmailPending: true,
        signupLang: welcomeLangFor(req, null, body),
        createdAt: now,
        lastLoginAt: now
      };
      linkSharesForUser(db.users[userId]);
      try { getBilling().onRegister(db.users[userId], body.ref); } catch {}
      if (isSuperAdminEmail(email)) ensureAdminSeedDemoData(db.users[userId]);
      auditLog("auth.register", { userId, email, ip, detail: "Cadastro com e-mail e senha" });
      if (holdWelcome) {
        sendEmailVerification(req, db.users[userId]).catch(err => console.error("[verify-email] falha no envio:", err?.message || err));
      } else {
        // v193: sem confirmação obrigatória, as boas-vindas saem já no cadastro.
        maybeSendWelcomeEmail(req, db.users[userId], body);
      }
      const token = createSession(userId, req);
      setSessionCookie(req, res, token);
      return sendJson(res, 201, {
        ok: true,
        user: publicUser(db.users[userId]),
        legacyData: Object.keys(db.trips).filter(k => !db.trips[k]?.isDemoTrip).length === 0 ? getLegacyMigrationData() : null
      });
    }

    /* v153: confirmação de e-mail (libera os créditos de boas-vindas) */
    if (pathname === "/api/auth/verify-email" && req.method === "GET") {
      const raw = String(url.searchParams.get("token") || "");
      const h = raw ? hashResetToken(raw) : "";
      const user = h ? Object.values(db.users).find(u => u && u.emailVerifyTokenHash && u.emailVerifyTokenHash === h) : null;
      let status = "invalid";
      if (user && Number(user.emailVerifyExpiresAt) > Date.now()) {
        const released = markEmailVerified(user);
        auditLog("auth.email_verified", { userId: user.id, email: user.email, ip: getClientIp(req), detail: released ? `${released} créditos liberados` : "" });
        maybeSendWelcomeEmail(req, user);
        status = "ok";
      } else if (user) {
        status = "expired";
      }
      res.writeHead(302, { Location: `/?emailVerified=${status}`, "Cache-Control": "no-store" });
      return res.end();
    }
    if (pathname === "/api/auth/verify-email/resend" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Faça login novamente." });
      const user = auth.user;
      if (user.emailVerified !== false && !user.welcomeHold) return sendJson(res, 200, { ok: true, already: true });
      const rl = checkRateLimit(`verify_resend:${user.id}`, 3, 60 * 60 * 1000);
      if (!rl.allowed) return sendJson(res, 429, { ok: false, error: `Aguarde ${Math.ceil(rl.retryAfterSec / 60)} min para pedir outro e-mail.` });
      if (!isEmailTransportConfigured()) return sendJson(res, 503, { ok: false, error: "O envio de e-mails não está configurado neste servidor." });
      try {
        await sendEmailVerification(req, user);
        return sendJson(res, 200, { ok: true });
      } catch (err) {
        console.error("[verify-email] falha no reenvio:", err?.message || err);
        return sendJson(res, 500, { ok: false, error: "Não foi possível enviar o e-mail agora. Tente novamente em alguns minutos." });
      }
    }

    if (pathname === "/api/auth/login" && req.method === "POST") {
      const ip = getClientIp(req);
      const body = await readBody(req);
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const bucket = `login:${ip}:${email}`;
      const rl = checkRateLimit(bucket, LOGIN_MAX_ATTEMPTS, 15 * 60 * 1000);
      if (!rl.allowed) {
        auditLog("auth.login_throttled", { email, ip, detail: `Bloqueado por ${rl.retryAfterSec}s` });
        saveDb();
        return sendJson(res, 429, { ok: false, error: `Muitas tentativas de login. Aguarde ${Math.ceil(rl.retryAfterSec / 60)} min e tente novamente.` });
      }
      // v145: teto de FALHAS por IP somando todos os e-mails (barra testar uma senha em muitas contas).
      // Só falhas contam: muitas pessoas da mesma rede entrando certo não são bloqueadas.
      const ipFailKey = `loginfail:${ip}`;
      const ipFail = rateLimitBuckets.get(ipFailKey);
      if (ipFail && ipFail.resetAt > Date.now() && ipFail.count >= LOGIN_IP_MAX_FAILURES) {
        const retryAfterSec = Math.max(1, Math.ceil((ipFail.resetAt - Date.now()) / 1000));
        auditLog("auth.login_throttled_ip", { email, ip, detail: `Falhas demais deste IP; bloqueado por ${retryAfterSec}s` });
        saveDb();
        return sendJson(res, 429, { ok: false, error: `Muitas tentativas de login. Aguarde ${Math.ceil(retryAfterSec / 60)} min e tente novamente.` });
      }
      const user = Object.values(db.users).find(u => u.email === email);
      if (user && !user.passwordHash) {
        return sendJson(res, 401, { ok: false, error: "Esta conta usa login pelo Google e ainda não possui senha. Entre pelo Google ou clique em 'Esqueci minha senha' para criar uma senha." });
      }
      if (!user || !verifyPassword(password, user.passwordHash)) {
        checkRateLimit(ipFailKey, LOGIN_IP_MAX_FAILURES, 15 * 60 * 1000);
        auditLog("auth.login_failed", { email, ip, detail: "Credenciais inválidas" });
        saveDb();
        return sendJson(res, 401, { ok: false, error: "E-mail ou senha inválidos." });
      }
      clearRateLimit(bucket);
      user.lastLoginAt = Date.now();
      linkSharesForUser(user);
      if (isSuperAdminEmail(user.email)) ensureAdminSeedDemoData(user);
      auditLog("auth.login", { userId: user.id, email: user.email, ip, detail: "Login por senha" });
      const token = createSession(user.id, req);
      setSessionCookie(req, res, token);
      return sendJson(res, 200, { ok: true, user: publicUser(user) });
    }

    if (pathname === "/api/auth/google" && req.method === "POST") {
      const ip = getClientIp(req);
      /* v217 (A-02): rate limit por IP também no login Google. */
      const gRl = checkRateLimit(`google_login:${ip}`, 30, 10 * 60 * 1000);
      if (!gRl.allowed) {
        res.setHeader("Retry-After", String(gRl.retryAfterSec));
        return sendJson(res, 429, { ok: false, error: `Muitas tentativas de login. Aguarde ${Math.ceil(gRl.retryAfterSec / 60)} min e tente novamente.` });
      }
      const body = await readBody(req);
      if (!body.credential) return sendJson(res, 400, { ok: false, error: "Token do Google ausente." });
      let info;
      try {
        info = await verifyGoogleIdToken(body.credential);
      } catch (err) {
        auditLog("auth.google_failed", { ip, detail: err.message });
        saveDb();
        return sendJson(res, 401, { ok: false, error: "Falha ao validar login Google: " + err.message });
      }
      const email = String(info.email || "").trim().toLowerCase();
      let user = Object.values(db.users).find(u => u.email === email || u.googleSub === info.sub);
      const nonDemoUserCount = Object.values(db.users).filter(u => !u.isDemo).length;
      const isFirstUser = nonDemoUserCount === 0;
      const now = Date.now();
      if (!user) {
        const userId = uid("u_");
        user = {
          id: userId,
          name: info.name || email.split("@")[0],
          email,
          googleSub: info.sub,
          avatar: info.picture || "",
          welcomeEmailPending: true,
          signupLang: welcomeLangFor(req, null, body),
          createdAt: now,
          lastLoginAt: now
        };
        db.users[userId] = user;
        try { getBilling().onRegister(user, body.ref); } catch {}
      } else {
        /* v217 (A-02): o googleSub de uma conta nunca troca de dono. */
        if (user.googleSub && user.googleSub !== info.sub) {
          auditLog("auth.google_sub_mismatch", { userId: user.id, email: user.email, ip, detail: "Login Google com outro 'sub' para a mesma conta — recusado" });
          saveDb();
          return sendJson(res, 409, { ok: false, error: "Esta conta já está vinculada a outro login Google." });
        }
        /* v217 (A-02): anti "pre-account takeover" — se alguém cadastrou este e-mail
           com senha e nunca confirmou, o dono real (provado pelo Google) assume a conta:
           a senha do pré-cadastro é apagada e as sessões antigas são encerradas. */
        if (!user.googleSub && user.emailVerified === false) {
          if (user.passwordHash) delete user.passwordHash;
          try { revokeUserSessions(user.id, null); } catch {}
          auditLog("auth.google_takeover_guard", { userId: user.id, email: user.email, ip, detail: "Conta não confirmada assumida via Google: senha antiga removida e sessões encerradas" });
        }
        user.googleSub = info.sub;
        if (!user.avatar && info.picture) user.avatar = info.picture;
        user.lastLoginAt = now;
      }
      // v153: e-mail validado pelo Google libera os créditos de boas-vindas retidos.
      if (info.email_verified !== false && String(info.email_verified) !== "false" && (user.welcomeHold || user.emailVerified === false)) markEmailVerified(user);
      // v193: boas-vindas para conta nova do Google (ou cadastro por senha confirmado agora pelo Google).
      if (!user.welcomeHold && user.emailVerified !== false) maybeSendWelcomeEmail(req, user, body);
      linkSharesForUser(user);
      if (isSuperAdminEmail(user.email)) ensureAdminSeedDemoData(user);
      auditLog("auth.google", { userId: user.id, email: user.email, ip, detail: "Login OAuth Google validado" });
      const token = createSession(user.id, req);
      setSessionCookie(req, res, token);
      return sendJson(res, 200, {
        ok: true,
        user: publicUser(user),
        legacyData: isFirstUser && Object.keys(db.trips).filter(k => !db.trips[k]?.isDemoTrip).length === 0 ? getLegacyMigrationData() : null
      });
    }

    if (pathname === "/api/auth/logout" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (auth) {
        delete db.sessions[auth.sidKey];
        auditLog("auth.logout", { userId: auth.user.id, email: auth.user.email, ip: getClientIp(req) });
        saveDb();
      }
      clearSessionCookie(res);
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === "/api/auth/me" && req.method === "GET") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const meUser = publicUser(auth.user);
      const imp = auth.impersonatorId ? db.users[auth.impersonatorId] : null;
      if (imp) meUser.impersonatedBy = { id: imp.id, name: imp.name || "" };
      return sendJson(res, 200, { ok: true, user: meUser });
    }

    // v139: volta da sessão "entrar como usuário" para a conta do Super Admin
    if (pathname === "/api/auth/impersonate/stop" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const admin = auth.impersonatorId ? db.users[auth.impersonatorId] : null;
      if (!admin || !isSuperAdminEmail(admin.email)) return sendJson(res, 400, { ok: false, error: "Esta sessão não é de personificação." });
      delete db.sessions[auth.sidKey];
      setSessionCookie(req, res, createSession(admin.id, req));
      auditLog("admin.impersonate_stop", { userId: admin.id, ip: getClientIp(req), detail: `Saiu da conta ${auth.user.id}` });
      return sendJson(res, 200, { ok: true, user: publicUser(admin) });
    }

    if (pathname === "/api/auth/sessions" && req.method === "GET") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const now = Date.now();
      const sessions = Object.entries(db.sessions || {})
        /* v217 (A-05): sessões de suporte (Super Admin "entrou como" o usuário) não aparecem — nem o IP do Super Admin. */
        .filter(([k, s]) => s && s.userId === auth.user.id && s.expiresAt > now && (!s.impersonatorId || k === auth.sidKey))
        .map(([k, s]) => ({
          id: k.slice(0, 16),
          current: k === auth.sidKey,
          createdAt: s.createdAt || null,
          lastSeenAt: s.lastSeenAt || s.createdAt || null,
          expiresAt: s.expiresAt,
          ip: s.ip || "",
          userAgent: s.userAgent || ""
        }))
        .sort((a, b) => Number(b.current) - Number(a.current) || (b.lastSeenAt || 0) - (a.lastSeenAt || 0));
      return sendJson(res, 200, { ok: true, sessions });
    }

    if (pathname === "/api/auth/sessions/revoke-others" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const revoked = revokeUserSessions(auth.user.id, auth.sidKey);
      auditLog("auth.sessions_revoke_others", { userId: auth.user.id, email: auth.user.email, ip: getClientIp(req), detail: `${revoked} sessão(ões)` });
      saveDb();
      return sendJson(res, 200, { ok: true, revoked });
    }

    const sessionDelMatch = pathname.match(/^\/api\/auth\/sessions\/([a-zA-Z0-9_-]{8,64})$/);
    if (sessionDelMatch && req.method === "DELETE") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const prefix = sessionDelMatch[1];
      let removed = 0;
      for (const [k, s] of Object.entries(db.sessions || {})) {
        if (s && s.userId === auth.user.id && k.startsWith(prefix) && k !== auth.sidKey) {
          delete db.sessions[k];
          removed++;
        }
      }
      if (removed) saveDb();
      return sendJson(res, 200, { ok: true, removed });
    }

    if (pathname === "/api/auth/password" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const u = auth.user;
      /* v217 (A-05): sessão de suporte (personificação) nunca troca credenciais da conta. */
      if (auth.impersonatorId) {
        return sendJson(res, 403, { ok: false, code: "IMPERSONATION_FORBIDDEN", error: "Durante o suporte (entrar como usuário) não é possível alterar a senha da conta." });
      }
      const pwRl = checkRateLimit(`pw_change:${u.id}`, 10, 15 * 60 * 1000);
      if (!pwRl.allowed) {
        res.setHeader("Retry-After", String(pwRl.retryAfterSec));
        return sendJson(res, 429, { ok: false, error: `Muitas tentativas. Aguarde ${Math.ceil(pwRl.retryAfterSec / 60)} min.` });
      }
      const body = await readBody(req);
      const newPassword = String(body.newPassword || "");
      const oldPassword = String(body.oldPassword || "");
      const hasConfirm = body.confirmPassword !== undefined;
      const confirmPassword = String(body.confirmPassword || "");

      if (u.passwordHash) {
        if (!oldPassword || !verifyPassword(oldPassword, u.passwordHash)) {
          return sendJson(res, 400, { ok: false, error: "Senha atual incorreta." });
        }
        if (confirmPassword !== newPassword) {
          return sendJson(res, 400, { ok: false, error: "A confirmação da nova senha não confere." });
        }
        if (oldPassword === newPassword) {
          return sendJson(res, 400, { ok: false, error: "A nova senha deve ser diferente da senha atual." });
        }
      } else if (hasConfirm && confirmPassword !== newPassword) {
        return sendJson(res, 400, { ok: false, error: "A confirmação da nova senha não confere." });
      }

      const pwCheck = validateStrongPassword(newPassword);
      if (!pwCheck.valid) {
        return sendJson(res, 400, { ok: false, error: pwCheck.error });
      }

      u.passwordHash = hashPassword(newPassword);
      const revokedCount = revokeUserSessions(u.id, auth.sidKey);
      auditLog("auth.password_change", { userId: u.id, email: u.email, ip: getClientIp(req), detail: `Demais sessões revogadas: ${revokedCount}` });
      saveDb();
      return sendJson(res, 200, { ok: true, user: publicUser(u), revokedOtherSessions: revokedCount });
    }

    if (pathname === "/api/auth/forgot-password" && req.method === "POST") {
      const ip = getClientIp(req);
      const body = await readBody(req);
      const email = String(body.email || "").trim().toLowerCase();
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return sendJson(res, 400, { ok: false, error: "Informe um e-mail válido." });
      }
      const rl = checkRateLimit(`reset:${ip}:${email}`, 5, 15 * 60 * 1000);
      if (!rl.allowed) {
        return sendJson(res, 429, { ok: false, error: `Muitas solicitações de redefinição. Aguarde ${Math.ceil(rl.retryAfterSec / 60)} min.` });
      }
      if (!isEmailTransportConfigured()) {
        return sendJson(res, 503, {
          ok: false,
          error: "Envio de e-mail não configurado neste servidor (configure SMTP_HOST/SMTP_USER/SMTP_PASS ou RESEND_API_KEY). Caso use Google, entre diretamente com o botão Google."
        });
      }

      pruneExpiredResets();
      const user = Object.values(db.users).find(u => u.email === email);
      const safeOkMsg = "Se este e-mail estiver cadastrado, enviamos um link para redefinir sua senha (válido por 30 minutos). Verifique também a caixa de spam.";
      if (!user) {
        return sendJson(res, 200, { ok: true, message: safeOkMsg });
      }

      // Remove solicitações anteriores do mesmo usuário para manter apenas o link mais recente
      for (const [k, rec] of Object.entries(db.passwordResets || {})) {
        if (rec.userId === user.id) delete db.passwordResets[k];
      }
      const rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = hashResetToken(rawToken);
      db.passwordResets[tokenHash] = {
        userId: user.id,
        email: user.email,
        createdAt: Date.now(),
        expiresAt: Date.now() + PASS_RESET_TTL_MS
      };
      saveDb();

      const resetUrl = `${getAppBaseUrl(req)}/?resetToken=${encodeURIComponent(rawToken)}`;
      const msg = buildResetEmailContent(user.name, resetUrl);
      try {
        await sendTransactionalEmail({ to: user.email, ...msg });
        return sendJson(res, 200, { ok: true, message: safeOkMsg });
      } catch (err) {
        delete db.passwordResets[tokenHash];
        saveDb();
        // v145: rota pública — detalhe técnico do servidor de e-mail só no log interno
        console.error("[forgot-password] falha no envio:", err?.message || err);
        auditLog("auth.reset_email_failed", { email, ip, detail: String(err?.message || err).slice(0, 160) });
        return sendJson(res, 500, { ok: false, error: "Não foi possível enviar o e-mail de redefinição agora. Tente novamente em alguns minutos." });
      }
    }

    if (pathname === "/api/auth/reset-password/validate" && req.method === "GET") {
      pruneExpiredResets();
      const rawToken = url.searchParams.get("token") || "";
      if (!rawToken) return sendJson(res, 400, { ok: false, error: "Token de redefinição ausente." });
      const rec = db.passwordResets?.[hashResetToken(rawToken)];
      const user = rec ? db.users[rec.userId] : null;
      if (!rec || !user || rec.expiresAt <= Date.now()) {
        return sendJson(res, 400, { ok: false, error: "Link de redefinição inválido ou expirado. Solicite um novo link." });
      }
      return sendJson(res, 200, {
        ok: true,
        emailMasked: maskEmail(user.email),
        hasPassword: Boolean(user.passwordHash)
      });
    }

    if (pathname === "/api/auth/reset-password" && req.method === "POST") {
      pruneExpiredResets();
      const body = await readBody(req);
      const rawToken = String(body.token || "");
      const newPassword = String(body.newPassword || "");
      const confirmPassword = String(body.confirmPassword || "");

      const tokenHash = hashResetToken(rawToken);
      const rec = db.passwordResets?.[tokenHash];
      const user = rec ? db.users[rec.userId] : null;
      if (!rawToken || !rec || !user || rec.expiresAt <= Date.now()) {
        return sendJson(res, 400, { ok: false, error: "Link de redefinição inválido ou expirado. Solicite um novo link." });
      }

      if (newPassword !== confirmPassword) {
        return sendJson(res, 400, { ok: false, error: "As senhas digitadas não conferem." });
      }
      const pwCheck = validateStrongPassword(newPassword);
      if (!pwCheck.valid) {
        return sendJson(res, 400, { ok: false, error: pwCheck.error });
      }

      user.passwordHash = hashPassword(newPassword);
      for (const [k, r] of Object.entries(db.passwordResets || {})) {
        if (r.userId === user.id) delete db.passwordResets[k];
      }
      revokeUserSessions(user.id, null);
      linkSharesForUser(user);
      auditLog("auth.password_reset", { userId: user.id, email: user.email, ip: getClientIp(req), detail: "Redefinição concluída via token" });
      const sidToken = createSession(user.id, req);
      setSessionCookie(req, res, sidToken);
      return sendJson(res, 200, { ok: true, user: publicUser(user) });
    }

    if (pathname === "/api/auth/profile" && req.method === "PUT") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const body = await readBody(req);
      const u = auth.user;
      const profResult = {};
      const perr = applyProfileFields(u, body || {}, { selfService: true, impersonated: Boolean(auth.impersonatorId), result: profResult });
      if (perr) return sendJson(res, perr.status, { ok: false, code: perr.code, error: perr.error });
      if (auth.impersonatorId) {
        auditLog("profile.updated_by_support", { userId: u.id, email: u.email, ip: getClientIp(req), impersonatorId: auth.impersonatorId, detail: "Perfil alterado durante sessão de suporte" });
      }
      if (profResult.emailVerificationRequired) {
        auditLog("auth.email_changed", { userId: u.id, email: u.email, ip: getClientIp(req), detail: "E-mail principal alterado — aguardando confirmação" });
        if (isEmailTransportConfigured()) {
          sendEmailVerification(req, u).catch(err => console.error("[verify-email] falha no envio:", err?.message || err));
        }
      }
      saveDb();
      return sendJson(res, 200, { ok: true, user: publicUser(u), emailVerificationRequired: Boolean(profResult.emailVerificationRequired) });
    }

    if (pathname === "/api/auth/preferences" && req.method === "PUT") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const body = await readBody(req);
      const u = auth.user;
      if (body && typeof body.i18n === "object") {
        u.i18n = sanitizeI18nPrefs(body.i18n, u.i18n);
      }
      if (body && typeof body.appearance === "object") {
        u.appearance = sanitizeAppearancePrefs(body.appearance, u.appearance);
      } else if (body && (body.personal || body.professional || body.layout)) {
        u.appearance = sanitizeAppearancePrefs(body, u.appearance);
      }
      saveDb();
      return sendJson(res, 200, { ok: true, user: publicUser(u) });
    }

    if (pathname === "/api/logo-search" && req.method === "GET") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const q = String(url.searchParams.get("q") || "").trim().slice(0, 120);
      if (!q) return sendJson(res, 400, { ok: false, error: "Informe um termo de busca." });
      const apiKey = String(process.env.GOOGLE_CSE_API_KEY || process.env.GOOGLE_SEARCH_API_KEY || "").trim();
      const cx = String(process.env.GOOGLE_CSE_CX || process.env.GOOGLE_SEARCH_CX || "").trim();
      if (!apiKey || !cx) {
        return sendJson(res, 200, {
          ok: true,
          configured: false,
          items: [],
          message: "Busca integrada de imagens requer GOOGLE_CSE_API_KEY e GOOGLE_CSE_CX no .env. Use o botão Google Imagens ou cole a URL direta da logo abaixo."
        });
      }
      try {
        const apiUrl = `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(apiKey)}&cx=${encodeURIComponent(cx)}&searchType=image&num=10&safe=active&q=${encodeURIComponent(q)}`;
        const ac = new AbortController();
        const timer = setTimeout(() => ac.abort(), 10000);
        const resp = await fetch(apiUrl, { signal: ac.signal, headers: { Accept: "application/json" } }).finally(() => clearTimeout(timer));
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          return sendJson(res, 502, { ok: false, error: data?.error?.message || `Google Custom Search retornou HTTP ${resp.status}.` });
        }
        const items = Array.isArray(data.items)
          ? data.items.map(it => ({
              title: String(it.title || "").slice(0, 100),
              link: String(it.link || ""),
              thumbnail: String(it.image?.thumbnailLink || it.link || ""),
              width: Number(it.image?.width) || 0,
              height: Number(it.image?.height) || 0,
              mime: String(it.mime || "")
            })).filter(it => /^https?:\/\//i.test(it.link))
          : [];
        return sendJson(res, 200, { ok: true, configured: true, items });
      } catch (err) {
        return sendJson(res, 502, { ok: false, error: "Falha ao consultar imagens: " + (err.message || "erro de rede") });
      }
    }

    if (pathname === "/api/logo-fetch" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const body = await readBody(req);
      const rawUrl = String(body?.url || "").trim();
      if (!rawUrl) return sendJson(res, 400, { ok: false, error: "Informe a URL da imagem." });
      const logoRl = checkRateLimit(`logo_fetch:${auth.user.id}`, 30, 10 * 60 * 1000);
      if (!logoRl.allowed) return sendJson(res, 429, { ok: false, error: "Muitas buscas de imagem. Aguarde alguns instantes." });
      try {
        // v218 (A-10): cada redirecionamento é conferido ANTES de ser seguido (nada de 302 para a rede interna)
        let current = await assertSafePublicUrl(rawUrl);
        const ac = new AbortController();
        const timer = setTimeout(() => ac.abort(), 10000);
        let resp = null;
        try {
          for (let hop = 0; hop <= 5; hop++) {
            resp = await fetch(current.toString(), {
              signal: ac.signal,
              redirect: "manual",
              headers: { "User-Agent": "MyPlan-LogoFetcher/1.0", Accept: "image/*,*/*;q=0.5" }
            });
            if (resp.status >= 300 && resp.status < 400 && resp.headers.get("location")) {
              if (hop === 5) throw new Error("Redirecionamentos demais.");
              try { await resp.body?.cancel(); } catch {}
              current = await assertSafePublicUrl(new URL(resp.headers.get("location"), current).toString());
              continue;
            }
            break;
          }
        } finally { clearTimeout(timer); }
        if (!resp || !resp.ok) {
          return sendJson(res, 400, { ok: false, error: `Servidor da imagem retornou HTTP ${resp ? resp.status : 0}.` });
        }
        const ab = await resp.arrayBuffer();
        if (ab.byteLength === 0 || ab.byteLength > 3 * 1024 * 1024) {
          return sendJson(res, 400, { ok: false, error: "Imagem vazia ou maior que 3 MB." });
        }
        let buf = Buffer.from(ab);
        const mime = sniffImageMime(buf, resp.headers.get("content-type") || "");
        if (!mime) {
          return sendJson(res, 400, { ok: false, error: "O link informado não é uma imagem PNG, JPG, WebP ou SVG válida." });
        }
        if (mime === "image/svg+xml") {
          let svgText = HtmlSanitize.sanitizeSvgMarkup(buf.toString("utf8"));
          if (!/<svg[\s>]/i.test(svgText)) {
            return sendJson(res, 400, { ok: false, error: "SVG inválido ou inseguro." });
          }
          buf = Buffer.from(svgText, "utf8");
        }
        const dataUrl = `data:${mime};base64,${buf.toString("base64")}`;
        return sendJson(res, 200, { ok: true, mime, dataUrl });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message || "Falha ao baixar a imagem." });
      }
    }

    if (pathname === "/api/integrations" && req.method === "PUT") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      if (auth.impersonatorId) {
        return sendJson(res, 403, { ok: false, code: "IMPERSONATION_FORBIDDEN", error: "Durante o suporte (entrar como usuário) não é possível alterar as credenciais da conta." });
      }
      const body = await readBody(req);
      const u = auth.user;
      u.integrations = u.integrations || {};
      if (typeof body.geminiKey === "string") {
        if (body.clearGemini) {
          delete u.integrations.geminiKey;
          delete u.integrations.geminiKeyEnc;
        } else if (!isMaskedSecret(body.geminiKey)) {
          u.integrations.geminiKeyEnc = encryptSecret(body.geminiKey.trim());
          delete u.integrations.geminiKey;
        }
      }
      if (typeof body.gmapsKey === "string") {
        if (body.clearMaps) {
          delete u.integrations.gmapsKey;
          delete u.integrations.gmapsKeyEnc;
        } else if (!isMaskedSecret(body.gmapsKey)) {
          u.integrations.gmapsKeyEnc = encryptSecret(body.gmapsKey.trim());
          delete u.integrations.gmapsKey;
        }
      }
      if (typeof body.googleClientId === "string") {
        u.integrations.googleClientId = body.googleClientId.trim();
      }
      if (typeof body.walletIssuerId === "string") {
        u.integrations.walletIssuerId = body.walletIssuerId.trim();
      }
      if (typeof body.walletSaJson === "string") {
        if (body.clearWalletSa) {
          delete u.integrations.walletSaJson;
          delete u.integrations.walletSaJsonEnc;
        } else if (!isMaskedSecret(body.walletSaJson)) {
          u.integrations.walletSaJsonEnc = encryptSecret(body.walletSaJson.trim());
          delete u.integrations.walletSaJson;
        }
      }
      if (typeof body.driveFolderId === "string") {
        u.integrations.driveFolderId = body.driveFolderId.trim().slice(0, 128);
      }
      if (typeof body.driveFolderName === "string") {
        u.integrations.driveFolderName = body.driveFolderName.trim().slice(0, 180);
      }
      if (typeof body.driveFolderUrl === "string") {
        u.integrations.driveFolderUrl = body.driveFolderUrl.trim().slice(0, 320);
      }
      if (typeof body.driveConnectedEmail === "string") {
        u.integrations.driveConnectedEmail = body.driveConnectedEmail.trim().slice(0, 160);
      }
      if (typeof body.personalDriveFolderId === "string") {
        u.integrations.personalDriveFolderId = body.personalDriveFolderId.trim().slice(0, 128);
      }
      if (typeof body.personalDriveFolderName === "string") {
        u.integrations.personalDriveFolderName = body.personalDriveFolderName.trim().slice(0, 180);
      }
      if (typeof body.personalDriveFolderUrl === "string") {
        u.integrations.personalDriveFolderUrl = body.personalDriveFolderUrl.trim().slice(0, 320);
      }
      auditLog("user.integrations_update", { userId: u.id, email: u.email, ip: getClientIp(req), detail: "Integrações criptografadas (AES-256-GCM)" });
      saveDb();
      return sendJson(res, 200, { ok: true, user: publicUser(u) });
    }

    /* ---------- TRIPS ---------- */
    if (pathname === "/api/trips" && req.method === "GET") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      processExpiredDeletionRequests();
      const user = auth.user;
      if (isSuperAdminEmail(user.email) && !db.meta?.adelphiDemoSeeded) {
        ensureAdminSeedDemoData(user);
      }

      const ownTrips = Object.values(db.trips)
        .filter(t => t.ownerId === user.id)
        .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
        .map(t => ({
          id: t.id,
          name: t.name,
          mode: getTripMode(t),
          isExample: Boolean(t.data?.isExample),
          role: "owner",
          ownerName: user.name,
          ownerEmail: user.email,
          updatedAt: t.updatedAt || 0,
          revision: t.revision || 1,
          inboundEmail: t.inboundEmail || "",
          inboundEmailEnabled: t.inboundEmailEnabled !== false,
          inboundListId: t.inboundListId || "",
          inboundSenderPolicy: INBOUND_SENDER_POLICIES.has(t.inboundSenderPolicy) ? t.inboundSenderPolicy : "members",
          inboundAllowedSenders: normalizeInboundAllowedSenders(t.inboundAllowedSenders),
          sharedCount: db.shares.filter(sh => sh.tripId === t.id && sh.status !== "declined").length,
          count: Array.isArray(t.data?.activities) ? t.data.activities.length : 0
        }));

      const linkedGlobal = getLinkedUserIdentitySet(user, null);
      const acceptedShares = db.shares.filter(s => {
        if (s.status !== "accepted") return false;
        const t = db.trips[s.tripId];
        if (!t) return false;
        const linkedForTrip = getLinkedUserIdentitySet(user, t);
        const targetEmailLow = String(s.targetEmail || "").trim().toLowerCase();
        return linkedForTrip.userIds.has(s.targetUserId) || linkedForTrip.emails.has(targetEmailLow);
      });
      const seenSharedTripIds = new Set(ownTrips.map(t => t.id));
      const sharedTrips = acceptedShares
        .map(s => {
          const t = db.trips[s.tripId];
          if (!t || seenSharedTripIds.has(t.id)) return null;
          seenSharedTripIds.add(t.id);
          const owner = db.users[t.ownerId];
          return {
            id: t.id,
            name: t.name,
            mode: getTripMode(t),
            isExample: Boolean(t.data?.isExample),
            role: s.role || "editor",
            shareId: s.id,
            ownerName: owner ? owner.name : "Usuário",
            ownerEmail: owner ? owner.email : "",
            updatedAt: t.updatedAt || 0,
            revision: t.revision || 1,
            inboundEmail: t.inboundEmail || "",
            inboundEmailEnabled: t.inboundEmailEnabled !== false,
            inboundListId: t.inboundListId || "",
            count: Array.isArray(t.data?.activities) ? t.data.activities.length : 0
          };
        })
        .filter(Boolean);

      const pendingShares = db.shares
        .filter(s => s.status === "pending" && (linkedGlobal.userIds.has(s.targetUserId) || linkedGlobal.emails.has(String(s.targetEmail || "").trim().toLowerCase())))
        .map(s => {
          const t = db.trips[s.tripId];
          const owner = db.users[s.ownerId];
          if (!t) return null;
          return {
            id: s.id,
            tripId: t.id,
            tripName: t.name,
            mode: getTripMode(t),
            isExample: Boolean(t.data?.isExample),
            role: s.role || "editor",
            ownerName: owner ? owner.name : "Usuário",
            ownerEmail: owner ? owner.email : "",
            createdAt: s.createdAt
          };
        })
        .filter(Boolean);

      const hasSharedTrips = sharedTrips.length > 0 || ownTrips.some(t => (t.sharedCount || 0) > 0);
      return sendJson(res, 200, { ok: true, ownTrips, sharedTrips, pendingShares, hasSharedTrips });
    }

    /* ---------- SUPER ADMIN & DELEGATED ADMINS ---------- */
    if (pathname === "/api/admin/overview" && req.method === "GET") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      if (!isAdminUser(auth.user)) return sendJson(res, 403, { ok: false, error: "Acesso restrito a administradores." });

      const viewerIsSuperForUsers = isSuperAdminEmail(auth.user.email);
      const usersList = Object.values(db.users)
        .map(u => buildAdminUserSummary(u, { viewerIsSuper: viewerIsSuperForUsers }))
        .sort((a, b) => Number(b.isSuperAdmin) - Number(a.isSuperAdmin) || Number(b.isAdmin) - Number(a.isAdmin) || (b.lastLoginAt || 0) - (a.lastLoginAt || 0));

      const overviewIsSuper = isSuperAdminEmail(auth.user.email);
      const tripsList = Object.values(db.trips)
        .map(t => {
          const owner = db.users[t.ownerId];
          const tripShares = db.shares.filter(s => s.tripId === t.id && s.status !== "declined");
          const tripAtts = Object.values(db.attachments).filter(a => a.tripId === t.id);
          // C6: conteúdo do projeto só para o Super Admin ou para quem já tem acesso a ele
          const canSeeContent = overviewIsSuper || Boolean(getTripAccess(t, auth.user));
          return {
            id: t.id,
            name: t.name,
            mode: getTripMode(t),
            isDemoTrip: Boolean(t.isDemoTrip || owner?.isDemo),
            ownerId: t.ownerId,
            ownerName: owner ? owner.name : "Usuário removido",
            ownerEmail: owner ? owner.email : "",
            createdAt: t.createdAt || null,
            updatedAt: t.updatedAt || null,
            revision: t.revision || 1,
            activitiesCount: Array.isArray(t.data?.activities) ? t.data.activities.length : 0,
            sharesCount: tripShares.length,
            attachmentsCount: tripAtts.length,
            contentRestricted: !canSeeContent,
            data: canSeeContent ? t.data : { mode: t.data?.mode || getTripMode(t), title: t.data?.title || t.name || "", activities: [], restricted: true }
          };
        })
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

      const allAdminEmails = [...new Set([...SUPER_ADMIN_EMAILS, ...(db.admins || [])])];
      const adminsList = allAdminEmails.map(em => {
        const u = Object.values(db.users).find(usr => usr.email === em);
        return {
          email: em,
          isSuperAdmin: isSuperAdminEmail(em),
          registered: Boolean(u),
          userId: u ? u.id : null,
          name: u ? u.name : "",
          hasGoogle: Boolean(u?.googleSub),
          lastLoginAt: u?.lastLoginAt || u?.createdAt || null
        };
      });

      const allAtts = Object.values(db.attachments || {});
      const stats = {
        totalUsers: usersList.length,
        googleUsers: usersList.filter(u => u.hasGoogle).length,
        passwordUsers: usersList.filter(u => u.hasPassword).length,
        demoUsers: usersList.filter(u => u.isDemo).length,
        totalTrips: tripsList.length,
        totalActivities: tripsList.reduce((sum, t) => sum + t.activitiesCount, 0),
        totalShares: db.shares.length,
        acceptedShares: db.shares.filter(s => s.status === "accepted").length,
        pendingShares: db.shares.filter(s => s.status === "pending").length,
        totalAttachments: allAtts.length,
        totalAttachmentBytes: allAtts.reduce((sum, a) => sum + (Number(a.size) || 0), 0),
        delegatedAdminsCount: (db.admins || []).filter(e => !isSuperAdminEmail(e)).length
      };

      const sharesList = db.shares.map(s => {
        const tr = db.trips[s.tripId];
        const owner = db.users[s.ownerId];
        return {
          id: s.id,
          tripId: s.tripId,
          tripName: tr ? tr.name : "(Removida)",
          ownerName: owner ? owner.name : "Usuário",
          ownerEmail: owner ? owner.email : "",
          targetEmail: s.targetEmail,
          role: s.role || "editor",
          status: s.status,
          createdAt: s.createdAt
        };
      });

      return sendJson(res, 200, {
        ok: true,
        isSuperAdmin: isSuperAdminEmail(auth.user.email),
        stats,
        admins: adminsList,
        users: usersList,
        trips: tripsList,
        shares: sharesList
      });
    }

    /* v139: Super Admin edita qualquer campo da conta e entra como o usuário com um clique */
    const adminProfileMatch = pathname.match(/^\/api\/admin\/users\/([a-zA-Z0-9_]+)\/(profile|impersonate)$/);
    if (adminProfileMatch) {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      if (auth.impersonatorId || !isSuperAdminEmail(auth.user.email)) {
        return sendJson(res, 403, { ok: false, error: "Apenas o Super Admin pode editar perfis e entrar como usuário." });
      }
      const target = db.users[adminProfileMatch[1]];
      if (!target) return sendJson(res, 404, { ok: false, error: "Usuário não encontrado." });
      const action = adminProfileMatch[2];
      const wa = () => { try { return getWhatsApp(); } catch { return null; } };
      const view = () => ({
        ...publicUser(target),
        notify: wa()?.adminNotify ? wa().adminNotify(target.id) : { linked: false },
        activeSessions: Object.values(db.sessions || {}).filter(x => x && x.userId === target.id && x.expiresAt > Date.now() && !x.impersonatorId).length
      });
      if (action === "profile" && req.method === "GET") return sendJson(res, 200, { ok: true, profile: view() });
      if (action === "profile" && req.method === "PUT") {
        const body = (await readBody(req)) || {};
        const perr = applyProfileFields(target, body);
        if (perr) return sendJson(res, perr.status, { ok: false, error: perr.error });
        if (body.i18n && typeof body.i18n === "object") target.i18n = sanitizeI18nPrefs(body.i18n, target.i18n);
        if (typeof body.avatar === "string") {
          const av = body.avatar.trim();
          if (av && !/^https:\/\//i.test(av)) return sendJson(res, 400, { ok: false, error: "Foto: use uma URL https." });
          target.avatar = av.slice(0, 2000);
        }
        if (typeof body.isDemo === "boolean" && !isSuperAdminEmail(target.email)) target.isDemo = body.isDemo;
        let passwordReset = false;
        if (typeof body.newPassword === "string" && body.newPassword) {
          const pwCheck = validateStrongPassword(body.newPassword);
          if (!pwCheck.valid) return sendJson(res, 400, { ok: false, error: pwCheck.error });
          target.passwordHash = hashPassword(body.newPassword);
          passwordReset = true;
        }
        const w = wa();
        if (w?.adminNotify) {
          if (body.notify && typeof body.notify === "object") w.adminNotify(target.id, { ...body.notify, ...(target.timezone && !body.notify.tz ? { tz: target.timezone } : {}) });
          else if (body.timezone) w.adminNotify(target.id, { tz: target.timezone });
        }
        // v220 (M-10): redefinir a senha pelo Admin encerra as sessões abertas da conta
        // (quem estava logado com a senha antiga sai). A sessão do próprio Super Admin fica.
        const revoked = (body.revokeSessions === true || passwordReset)
          ? revokeUserSessions(target.id, target.id === auth.user.id ? auth.sidKey : null)
          : 0;
        auditLog("admin.user_edit", { userId: auth.user.id, ip: getClientIp(req), detail: `Editou o perfil da conta ${target.id}` });
        saveDb();
        return sendJson(res, 200, { ok: true, profile: view(), revoked });
      }
      if (action === "impersonate" && req.method === "POST") {
        if (target.id === auth.user.id) return sendJson(res, 400, { ok: false, error: "Você já está na sua própria conta." });
        setSessionCookie(req, res, createSession(target.id, req, { impersonatorId: auth.user.id, ttlMs: 2 * 3600 * 1000 }));
        auditLog("admin.impersonate", { userId: auth.user.id, ip: getClientIp(req), detail: `Entrou como a conta ${target.id}` });
        return sendJson(res, 200, { ok: true, user: { ...publicUser(target), impersonatedBy: { id: auth.user.id, name: auth.user.name || "" } } });
      }
      return sendJson(res, 405, { ok: false, error: "Método não permitido." });
    }

    const adminUserMatch = pathname.match(/^\/api\/admin\/users\/([a-zA-Z0-9_]+)$/);
    if (adminUserMatch && req.method === "GET") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      if (!isAdminUser(auth.user)) return sendJson(res, 403, { ok: false, error: "Acesso restrito a administradores." });

      const target = db.users[adminUserMatch[1]];
      if (!target) return sendJson(res, 404, { ok: false, error: "Usuário não encontrado." });

      // C6: Admin delegado só vê metadados; conteúdo completo só para o Super Admin ou para quem já tem acesso ao projeto
      const viewerIsSuper = isSuperAdminEmail(auth.user.email);
      const mapTripFull = (t, extra = {}) => {
        const canSeeContent = viewerIsSuper || Boolean(getTripAccess(t, auth.user));
        const atts = Object.values(db.attachments || {})
          .filter(a => a.tripId === t.id)
          .map(a => canSeeContent
            ? { id: a.id, activityId: a.activityId, fileName: a.fileName, mimeType: a.mimeType, size: a.size, createdAt: a.createdAt }
            : { id: a.id, mimeType: a.mimeType, size: a.size, createdAt: a.createdAt });
        const acts = Array.isArray(t.data?.activities) ? t.data.activities : [];
        const restrictedData = {
          mode: t.data?.mode || getTripMode(t),
          title: t.data?.title || t.name || "",
          activities: [],
          restricted: true,
          activitiesCount: acts.length
        };
        const shares = db.shares
          .filter(s => s.tripId === t.id)
          .map(s => ({ id: s.id, targetEmail: s.targetEmail, role: s.role, status: s.status, createdAt: s.createdAt }));
        return {
          id: t.id,
          name: t.name,
          mode: getTripMode(t),
          isDemoTrip: Boolean(t.isDemoTrip),
          createdAt: t.createdAt || null,
          updatedAt: t.updatedAt || null,
          revision: t.revision || 1,
          data: canSeeContent ? t.data : restrictedData,
          contentRestricted: !canSeeContent,
          attachments: atts,
          shares,
          ...extra
        };
      };

      const ownTrips = Object.values(db.trips)
        .filter(t => t.ownerId === target.id)
        .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
        .map(t => mapTripFull(t, { role: "owner", ownerName: target.name, ownerEmail: target.email }));

      const sharedTrips = db.shares
        .filter(s => s.status !== "declined" && (s.targetUserId === target.id || s.targetEmail === target.email))
        .map(s => {
          const t = db.trips[s.tripId];
          if (!t) return null;
          const owner = db.users[t.ownerId];
          return mapTripFull(t, {
            role: s.role || "editor",
            shareStatus: s.status,
            ownerName: owner ? owner.name : "Usuário",
            ownerEmail: owner ? owner.email : ""
          });
        })
        .filter(Boolean);

      return sendJson(res, 200, {
        ok: true,
        user: buildAdminUserSummary(target, { viewerIsSuper }),
        ownTrips,
        sharedTrips
      });
    }

    if (adminUserMatch && req.method === "DELETE") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      if (!isSuperAdminEmail(auth.user.email)) {
        return sendJson(res, 403, { ok: false, error: "Apenas o Super Admin pode excluir contas de usuários." });
      }
      const target = db.users[adminUserMatch[1]];
      if (!target) return sendJson(res, 404, { ok: false, error: "Usuário não encontrado." });
      if (target.id === auth.user.id || isSuperAdminEmail(target.email)) {
        return sendJson(res, 400, { ok: false, error: "Não é permitido excluir o Super Admin principal." });
      }

      purgeUserAccount(target, { self: false, id: auth.user.id, email: auth.user.email }, getClientIp(req));
      return sendJson(res, 200, { ok: true });
    }

    /* v194: o próprio usuário exclui a conta (exige senha; contas só-Google confirmam digitando EXCLUIR) */
    if (pathname === "/api/me/account" && req.method === "DELETE") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const me = db.users[auth.user.id];
      if (!me) return sendJson(res, 404, { ok: false, error: "Usuário não encontrado." });
      if (auth.impersonatorId) {
        return sendJson(res, 403, { ok: false, code: "IMPERSONATION_FORBIDDEN", error: "Durante o suporte (entrar como usuário) não é possível excluir a conta." });
      }
      if (isSuperAdminEmail(me.email)) {
        return sendJson(res, 400, { ok: false, error: "A conta do Super Admin principal não pode ser excluída por aqui." });
      }
      const body = await readBody(req);
      if (me.passwordHash) {
        if (!verifyPassword(String(body.password || ""), me.passwordHash)) {
          return sendJson(res, 403, { ok: false, error: "Senha incorreta." });
        }
      } else if (String(body.confirm || "") !== "EXCLUIR") {
        return sendJson(res, 400, { ok: false, error: "Digite EXCLUIR para confirmar." });
      }
      purgeUserAccount(me, { self: true, id: me.id, email: me.email }, getClientIp(req));
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === "/api/admin/delegates" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      if (!isSuperAdminEmail(auth.user.email)) {
        return sendJson(res, 403, { ok: false, error: "Apenas o Super Admin pode delegar ou remover administradores." });
      }
      const body = await readBody(req);
      const email = String(body.email || "").trim().toLowerCase();
      const action = body.action === "remove" ? "remove" : "add";
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return sendJson(res, 400, { ok: false, error: "Informe um e-mail válido." });
      }
      if (isSuperAdminEmail(email)) {
        return sendJson(res, 400, { ok: false, error: "O Super Admin principal já possui privilégios permanentes." });
      }
      db.admins = Array.isArray(db.admins) ? db.admins : [];
      if (action === "add") {
        if (!db.admins.includes(email)) db.admins.push(email);
      } else {
        db.admins = db.admins.filter(e => e !== email);
      }
      auditLog("admin.delegate", { userId: auth.user.id, email: auth.user.email, ip: getClientIp(req), detail: `${action}: ${email}` });
      saveDb();
      return sendJson(res, 200, { ok: true, admins: db.admins });
    }

    if (pathname === "/api/admin/seed-demo" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      if (!isAdminUser(auth.user)) return sendJson(res, 403, { ok: false, error: "Acesso restrito a administradores." });
      const seeded = ensureAdminSeedDemoData(auth.user, true);
      auditLog("admin.seed_demo", { userId: auth.user.id, email: auth.user.email, ip: getClientIp(req) });
      saveDb();
      return sendJson(res, 200, { ok: true, ...(seeded || {}) });
    }

    if (pathname === "/api/admin/audit" && req.method === "GET") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      if (!isAdminUser(auth.user)) return sendJson(res, 403, { ok: false, error: "Acesso restrito a administradores." });
      const limit = Math.min(250, Math.max(10, parseInt(url.searchParams.get("limit") || "120", 10) || 120));
      return sendJson(res, 200, {
        ok: true,
        logs: (db.auditLogs || []).slice(0, limit),
        total: (db.auditLogs || []).length
      });
    }

    // v202: aparência da Ziza (a IA do app) — leitura para quem está logado, alteração só do Super Admin
    if (pathname === "/api/ziza-look" && req.method === "GET") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      return sendJson(res, 200, { ok: true, look: ZizaLook.current(db) });
    }
    if (pathname === "/api/admin/ziza-look") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      if (!isSuperAdminEmail(auth.user.email)) {
        return sendJson(res, 403, { ok: false, error: "Apenas o Super Admin principal altera a aparência da Ziza." });
      }
      const payload = () => ({ ok: true, look: ZizaLook.current(db), defaults: ZizaLook.DEFAULTS, icons: ZizaLook.ICONS });
      if (req.method === "GET") return sendJson(res, 200, payload());
      if (req.method === "PUT") {
        let body;
        try { body = await readBody(req); } catch { return sendJson(res, 400, { ok: false, error: "Corpo inválido." }); }
        const r = ZizaLook.sanitize(body || {});
        if (!r.ok) return sendJson(res, 400, { ok: false, error: r.error });
        ZizaLook.save(db, r.look);
        auditLog("admin.ziza_look", { userId: auth.user.id, email: auth.user.email, icon: r.look.icon, ip: getClientIp(req) });
        saveDb();
        return sendJson(res, 200, payload());
      }
      if (req.method === "DELETE") {
        ZizaLook.reset(db);
        auditLog("admin.ziza_look_reset", { userId: auth.user.id, email: auth.user.email, ip: getClientIp(req) });
        saveDb();
        return sendJson(res, 200, payload());
      }
      return sendJson(res, 405, { ok: false, error: "Método não suportado." });
    }

    // v149: ícone e favicon do app (Super Admin)
    if (pathname === "/api/admin/brand-icon") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      if (!isSuperAdminEmail(auth.user.email)) {
        return sendJson(res, 403, { ok: false, error: "Apenas o Super Admin principal altera o ícone do app." });
      }
      const payload = () => ({
        ok: true,
        meta: BrandIcon.readMeta(DATA_DIR),
        presets: BrandIcon.PRESETS,
        defaultPreset: BrandIcon.DEFAULT_PRESET,
        rsvg: BrandIcon.hasRsvg()
      });
      if (req.method === "GET") return sendJson(res, 200, payload());
      if (req.method === "PUT") {
        let body;
        try { body = await readBody(req); } catch { return sendJson(res, 400, { ok: false, error: "Corpo inválido." }); }
        const r = BrandIcon.applyBrand(DATA_DIR, body || {}, { by: auth.user.email });
        if (!r.ok) return sendJson(res, r.status || 400, { ok: false, error: r.error });
        cachedPassIconPng = null;
        auditLog("admin.brand_icon", { userId: auth.user.id, email: auth.user.email, mode: r.meta.mode, preset: r.meta.preset, ip: getClientIp(req) });
        saveDb();
        return sendJson(res, 200, payload());
      }
      if (req.method === "DELETE") {
        BrandIcon.resetBrand(DATA_DIR);
        cachedPassIconPng = null;
        auditLog("admin.brand_icon_reset", { userId: auth.user.id, email: auth.user.email, ip: getClientIp(req) });
        saveDb();
        return sendJson(res, 200, payload());
      }
      return sendJson(res, 405, { ok: false, error: "Método não suportado." });
    }

    // v208: textos da prévia de links (pt-BR e en-US, com tradução automática para o inglês)
    if (pathname === "/api/admin/brand-share") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      if (!isSuperAdminEmail(auth.user.email)) {
        return sendJson(res, 403, { ok: false, error: "Apenas o Super Admin principal altera a prévia de links." });
      }
      const payload = (extra = {}) => ({
        ok: true,
        share: BrandIcon.readShare(DATA_DIR),
        defaults: BrandIcon.SHARE_DEFAULTS,
        limits: BrandIcon.SHARE_LIMITS,
        rsvg: BrandIcon.hasRsvg(),
        ...extra
      });
      if (req.method === "GET") return sendJson(res, 200, payload());
      if (req.method === "PUT") {
        let body;
        try { body = await readBody(req); } catch { return sendJson(res, 400, { ok: false, error: "Corpo inválido." }); }
        let en = body?.en;
        let enAuto = false;
        const notes = [];
        if (body?.autoEn) {
          try {
            en = await translateBrandShareToEnglish(body.pt);
            enAuto = true;
          } catch (err) {
            notes.push(`Não foi possível traduzir automaticamente (${err.message}). Revise o texto em inglês.`);
          }
        }
        const r = BrandIcon.saveShare(DATA_DIR, { pt: body?.pt, en: en ?? BrandIcon.readShare(DATA_DIR).en }, { by: auth.user.email, enAuto });
        if (!r.rendered) notes.push("Textos salvos. As imagens de link não foram regeneradas porque o servidor não tem o conversor (rsvg-convert).");
        auditLog("admin.brand_share", { userId: auth.user.id, email: auth.user.email, ip: getClientIp(req), detail: enAuto ? "en-auto" : "manual" });
        saveDb();
        return sendJson(res, 200, payload({ rendered: r.rendered, notes }));
      }
      return sendJson(res, 405, { ok: false, error: "Método não suportado." });
    }

    // v208: kit de identidade visual completo (ZIP com SVG, PNG em alta resolução, favicon.ico, cores e textos)
    if (pathname === "/api/admin/brand-kit" && req.method === "GET") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      if (!isSuperAdminEmail(auth.user.email)) {
        return sendJson(res, 403, { ok: false, error: "Apenas o Super Admin principal baixa o kit de identidade." });
      }
      let kit;
      try {
        kit = BrandKit.buildKitZip(DATA_DIR, { by: auth.user.email });
      } catch (err) {
        return sendJson(res, err.code === "NO_RSVG" ? 503 : 500, { ok: false, error: err.message });
      }
      auditLog("admin.brand_kit", { userId: auth.user.id, email: auth.user.email, ip: getClientIp(req), detail: `${kit.count} arquivos` });
      res.writeHead(200, applySecurityHeaders(res, {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="ziza-kit-identidade.zip"',
        "Content-Length": String(kit.zip.length),
        "Cache-Control": "no-store"
      }));
      return res.end(kit.zip);
    }

    if (pathname === "/api/admin/system-settings" && req.method === "GET") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      if (!isSuperAdminEmail(auth.user.email)) {
        return sendJson(res, 403, { ok: false, error: "Apenas o Super Admin principal gerencia credenciais globais." });
      }
      const sys = getGlobalConfig();
      const raw = db.systemSettings || {};
      return sendJson(res, 200, {
        ok: true,
        encryption: "aes-256-gcm",
        hasMasterKeyEnv: String(process.env.MASTER_KEY || "").trim().length >= 32,
        settings: {
          googleClientId: sys.googleClientId || "",
          googleLoginClientId: sys.googleLoginClientId || "",
          googleClientSecretHint: sys.googleClientSecret ? maskKeyHint(sys.googleClientSecret) : "",
          hasGoogleClientSecret: Boolean(sys.googleClientSecret),
          geminiHint: sys.geminiKey ? maskKeyHint(sys.geminiKey) : "",
          hasGemini: Boolean(sys.geminiKey),
          geminiBackupHint: sys.geminiKeyBackup ? maskKeyHint(sys.geminiKeyBackup) : "",
          hasGeminiBackup: Boolean(sys.geminiKeyBackup),
          vaultHasGeminiBackup: Boolean(raw.geminiKeyBackupEnc),
          geminiHealth: { primary: aiKeyHealthStore().primary || null, backup: aiKeyHealthStore().backup || null },
          gmapsHint: sys.gmapsKey ? maskKeyHint(sys.gmapsKey) : "",
          hasMaps: Boolean(sys.gmapsKey),
          walletIssuerId: sys.walletIssuerId || "",
          hasWalletSaJson: Boolean(sys.walletSaJson),
          smtpHost: sys.smtpHost || "",
          smtpPort: String(sys.smtpPort || 587),
          smtpSecure: String(sys.smtpSecure || ""),
          smtpUser: sys.smtpUser || "",
          hasSmtpPass: Boolean(sys.smtpPass),
          smtpPassHint: sys.smtpPass ? maskKeyHint(sys.smtpPass) : "",
          smtpFrom: String(raw.smtpFrom || (process.env.SMTP_FROM && !/@myplan\.app>?\s*$/i.test(process.env.SMTP_FROM) ? process.env.SMTP_FROM : "") || "").trim(),
          hasResendApiKey: Boolean(sys.resendApiKey),
          resendHint: sys.resendApiKey ? maskKeyHint(sys.resendApiKey) : "",
          appBaseUrl: sys.appBaseUrl || "",
          welcomeEmailEnabled: !raw.welcomeEmailDisabled,
          vaultHasGoogleClientSecret: Boolean(raw.googleClientSecretEnc),
          vaultHasGemini: Boolean(raw.geminiKeyEnc),
          vaultHasMaps: Boolean(raw.gmapsKeyEnc),
          vaultHasWalletSaJson: Boolean(raw.walletSaJsonEnc),
          vaultHasSmtpPass: Boolean(raw.smtpPassEnc),
          vaultHasResend: Boolean(raw.resendApiKeyEnc),
          hasStripeSecretKey: Boolean(sys.stripeSecretKey),
          stripeHint: sys.stripeSecretKey ? maskKeyHint(sys.stripeSecretKey) : "",
          stripeLive: /^(sk|rk)_live_/.test(sys.stripeSecretKey || ""),
          hasStripeWebhookSecret: Boolean(sys.stripeWebhookSecret),
          vaultHasStripeSecretKey: Boolean(raw.stripeSecretKeyEnc),
          vaultHasStripeWebhookSecret: Boolean(raw.stripeWebhookSecretEnc),
          stripeWebhookUrl: `${getAppBaseUrl(req)}/api/billing/stripe/webhook`,
          aiDailyCallLimit: aiCallLimits().daily,
          aiMonthlyCallLimit: aiCallLimits().monthly,
          aiDailyUsdLimit: aiCallLimits().dailyUsd,
          aiMonthlyUsdLimit: aiCallLimits().monthlyUsd
        },
        aiUsage: aiUsageSummary(),
        sources: sys.sources
      });
    }

    if (pathname === "/api/admin/system-settings" && req.method === "PUT") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      if (!isSuperAdminEmail(auth.user.email)) {
        return sendJson(res, 403, { ok: false, error: "Apenas o Super Admin principal altera credenciais globais." });
      }
      const body = await readBody(req);
      if (typeof body.stripeSecretKey === "string" && body.stripeSecretKey.trim() && !isMaskedSecret(body.stripeSecretKey)
        && !/^(sk|rk)_(test|live)_[A-Za-z0-9]+$/.test(body.stripeSecretKey.trim())) {
        return sendJson(res, 400, { ok: false, error: "Chave secreta do Stripe inválida (esperado sk_test_…, rk_test_…, sk_live_… ou rk_live_…)." });
      }
      if (typeof body.stripeWebhookSecret === "string" && body.stripeWebhookSecret.trim() && !isMaskedSecret(body.stripeWebhookSecret)
        && !/^whsec_[A-Za-z0-9]+$/.test(body.stripeWebhookSecret.trim())) {
        return sendJson(res, 400, { ok: false, error: "Segredo do webhook do Stripe inválido (esperado whsec_…)." });
      }
      // v144: teto global de IA (0 = sem limite; vazio = volta ao padrão) — validado antes de gravar qualquer coisa
      const aiLimitUpdates = {};
      for (const field of ["aiDailyCallLimit", "aiMonthlyCallLimit"]) {
        if (body[field] === undefined) continue;
        const raw = String(body[field] ?? "").trim();
        if (raw === "") { aiLimitUpdates[field] = null; continue; }
        const n = Number(raw);
        if (!Number.isFinite(n) || n < 0 || n > 10000000) {
          return sendJson(res, 400, { ok: false, error: "Limite de IA inválido: use um número inteiro de 0 a 10.000.000 (0 = sem limite)." });
        }
        aiLimitUpdates[field] = Math.floor(n);
      }
      // v218 (A-13): teto em US$ por dia/mês (0 = sem limite; vazio = padrão)
      for (const field of ["aiDailyUsdLimit", "aiMonthlyUsdLimit"]) {
        if (body[field] === undefined) continue;
        const raw = String(body[field] ?? "").trim().replace(",", ".");
        if (raw === "") { aiLimitUpdates[field] = null; continue; }
        const n = Number(raw);
        if (!Number.isFinite(n) || n < 0 || n > 1000000) {
          return sendJson(res, 400, { ok: false, error: "Teto de IA em US$ inválido: use um valor de 0 a 1.000.000 (0 = sem limite)." });
        }
        aiLimitUpdates[field] = Math.round(n * 100) / 100;
      }
      db.systemSettings = db.systemSettings || {};
      const sys = db.systemSettings;

      const setPlain = (field, maxLen = 200) => {
        if (typeof body[field] === "string") sys[field] = body[field].trim().slice(0, maxLen);
      };
      const setSecret = (bodyField, clearField, encField) => {
        if (body[clearField]) {
          delete sys[encField];
        } else if (typeof body[bodyField] === "string" && !isMaskedSecret(body[bodyField])) {
          sys[encField] = encryptSecret(body[bodyField].trim());
        }
      };

      setPlain("googleClientId", 240);
      setPlain("googleLoginClientId", 240);
      setPlain("walletIssuerId", 120);
      setPlain("smtpHost", 180);
      if (body.smtpPort !== undefined) {
        const p = parseInt(body.smtpPort, 10);
        sys.smtpPort = Number.isFinite(p) && p > 0 && p <= 65535 ? String(p) : "";
      }
      setPlain("smtpSecure", 16);
      setPlain("smtpUser", 180);
      setPlain("smtpFrom", 180);
      if (typeof body.welcomeEmailEnabled === "boolean") {
        if (body.welcomeEmailEnabled) delete sys.welcomeEmailDisabled;
        else sys.welcomeEmailDisabled = true;
      }
      if (typeof body.appBaseUrl === "string") {
        sys.appBaseUrl = body.appBaseUrl.trim().replace(/\/+$/, "").slice(0, 240);
      }
      for (const [field, value] of Object.entries(aiLimitUpdates)) {
        if (value === null) delete sys[field];
        else sys[field] = value;
      }

      setSecret("googleClientSecret", "clearGoogleClientSecret", "googleClientSecretEnc");
      setSecret("geminiKey", "clearGeminiKey", "geminiKeyEnc");
      setSecret("geminiKeyBackup", "clearGeminiKeyBackup", "geminiKeyBackupEnc");
      const keyChanged = v => typeof v === "string" && v.trim() && !isMaskedSecret(v);
      if (keyChanged(body.geminiKey) || body.clearGeminiKey) delete aiKeyHealthStore().primary;
      if (keyChanged(body.geminiKeyBackup) || body.clearGeminiKeyBackup) delete aiKeyHealthStore().backup;
      setSecret("gmapsKey", "clearGmapsKey", "gmapsKeyEnc");
      setSecret("walletSaJson", "clearWalletSaJson", "walletSaJsonEnc");
      setSecret("smtpPass", "clearSmtpPass", "smtpPassEnc");
      setSecret("resendApiKey", "clearResendApiKey", "resendApiKeyEnc");
      setSecret("stripeSecretKey", "clearStripeSecretKey", "stripeSecretKeyEnc");
      setSecret("stripeWebhookSecret", "clearStripeWebhookSecret", "stripeWebhookSecretEnc");

      auditLog("admin.credentials_update", { userId: auth.user.id, email: auth.user.email, ip: getClientIp(req), detail: "Cofre de credenciais atualizado (AES-256-GCM)" });
      saveDb();
      return sendJson(res, 200, { ok: true, message: "Credenciais globais criptografadas e salvas com segurança." });
    }

    /* v158: testa uma chave Gemini do sistema com uma chamada mínima (sem cobrar créditos de ninguém) */
    if (pathname === "/api/admin/test-gemini" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      if (!isSuperAdminEmail(auth.user.email)) {
        return sendJson(res, 403, { ok: false, error: "Apenas o Super Admin testa as chaves do sistema." });
      }
      const body = await readBody(req);
      const which = body.which === "backup" ? "backup" : "primary";
      const g = getGlobalConfig();
      const key = which === "backup" ? g.geminiKeyBackup : g.geminiKey;
      if (!key) return sendJson(res, 400, { ok: false, which, error: which === "backup" ? "Nenhuma chave reserva cadastrada." : "Nenhuma chave principal cadastrada." });
      const t0 = Date.now();
      try {
        const out = await callGeminiJSONOnce(key, [{ text: "Responda apenas o JSON {\"ok\":true}." }], "Você é um teste de conexão. Responda somente JSON.");
        noteSystemKeyHealth(which, true);
        const model = geminiDiscoveredModelCache.get(key)?.model || "";
        return sendJson(res, 200, { ok: true, which, model, ms: Date.now() - t0, reply: out && typeof out === "object" ? out : null });
      } catch (err) {
        if (isGeminiKeyLevelError(err)) noteSystemKeyHealth(which, false, err.message);
        return sendJson(res, 200, { ok: false, which, ms: Date.now() - t0, error: String(err.message || "Falha ao testar a chave.").slice(0, 400), keyProblem: isGeminiKeyLevelError(err) });
      }
    }

    if (pathname === "/api/admin/test-smtp" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      if (!isSuperAdminEmail(auth.user.email)) {
        return sendJson(res, 403, { ok: false, error: "Apenas o Super Admin pode testar envio de e-mail global." });
      }
      const body = await readBody(req);
      const to = String(body.to || auth.user.email || "").trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
        return sendJson(res, 400, { ok: false, error: "Informe um e-mail destinatário válido." });
      }
      if (!isEmailTransportConfigured()) {
        return sendJson(res, 503, { ok: false, error: "Nenhum transporte de e-mail (SMTP, Resend ou sendmail) configurado." });
      }
      try {
        // v193: o teste envia o próprio e-mail de boas-vindas (como uma conta nova recebe), marcado como teste.
        const content = buildWelcomeFor(req, auth.user, {
          lang: welcomeLangFor(req, auth.user, body),
          test: true,
          credits: Number(getBilling().publicPricing().welcomeCredits) || 0
        });
        const result = await deliverWelcomeEmail(to, content);
        auditLog("admin.test_smtp", { userId: auth.user.id, email: auth.user.email, ip: getClientIp(req), detail: `Boas-vindas (teste) via ${result.transport} para ${maskEmail(to)}` });
        saveDb();
        return sendJson(res, 200, { ok: true, transport: result.transport, to, kind: "welcome", lang: content.lang, welcomeEnabled: welcomeEmailEnabled(), ...(result.primaryError ? { primaryError: result.primaryError } : {}) });
      } catch (err) {
        return sendJson(res, 500, { ok: false, error: err.message || "Falha ao enviar e-mail de teste." });
      }
    }

    if (pathname === "/api/admin/backups" && req.method === "GET") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      if (!isSuperAdminEmail(auth.user.email)) {
        return sendJson(res, 403, { ok: false, error: "Apenas o Super Admin principal gerencia backups do banco." });
      }
      return sendJson(res, 200, { ok: true, backups: listBackups() });
    }

    if (pathname === "/api/admin/backups" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      if (!isSuperAdminEmail(auth.user.email)) {
        return sendJson(res, 403, { ok: false, error: "Apenas o Super Admin principal cria backups do banco." });
      }
      const meta = createBackup("manual");
      auditLog("backup.create", { userId: auth.user.id, email: auth.user.email, ip: getClientIp(req), detail: meta.filename });
      saveDb();
      return sendJson(res, 201, { ok: true, backup: meta, backups: listBackups() });
    }

    const backupDlMatch = pathname.match(/^\/api\/admin\/backups\/([a-zA-Z0-9._-]+)\/download$/);
    if (backupDlMatch && req.method === "GET") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      if (!isSuperAdminEmail(auth.user.email)) {
        return sendJson(res, 403, { ok: false, error: "Apenas o Super Admin principal pode baixar backups." });
      }
      const found = resolveBackupFileSafe(backupDlMatch[1]);
      if (!found) return sendJson(res, 404, { ok: false, error: "Backup não encontrado." });
      const stat = fs.statSync(found.resolved);
      res.writeHead(200, applySecurityHeaders(res, {
        "Content-Type": "application/gzip",
        "Content-Disposition": `attachment; filename="${found.filename}"`,
        "Content-Length": stat.size,
        "Cache-Control": "no-store"
      }));
      return pipeFileSafe(found.resolved, res);
    }

    if (pathname === "/api/crossings" && req.method === "GET") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const user = auth.user;

      const ownFull = Object.values(db.trips)
        .filter(t => t.ownerId === user.id && getTripMode(t) === "personal" && !t.data?.isExample)
        .map(t => ({
          id: t.id,
          name: t.name,
          role: "owner",
          isShared: db.shares.some(sh => sh.tripId === t.id && sh.status !== "declined"),
          ownerName: user.name,
          ownerEmail: user.email,
          data: t.data
        }));

      const sharedFull = db.shares
        .filter(s => s.status === "accepted" && (s.targetUserId === user.id || s.targetEmail === user.email))
        .map(s => {
          const t = db.trips[s.tripId];
          if (!t || getTripMode(t) !== "personal" || t.data?.isExample) return null;
          const owner = db.users[t.ownerId];
          return {
            id: t.id,
            name: t.name,
            role: s.role || "viewer",
            isShared: true,
            ownerName: owner ? owner.name : "Usuário",
            ownerEmail: owner ? owner.email : "",
            data: t.data
          };
        })
        .filter(Boolean);

      return sendJson(res, 200, { ok: true, trips: [...ownFull, ...sharedFull] });
    }

    if (pathname === "/api/trips" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const body = await readBody(req);
      const mode = (body.mode === "professional" || body.data?.mode === "professional") ? "professional" : "personal";
      const name = String(body.name || "").trim() || (mode === "professional" ? "Novo Projeto" : "Nova Viagem");
      if (!body.data || !Array.isArray(body.data.activities)) {
        return sendJson(res, 400, { ok: false, error: "Dados do planejamento inválidos." });
      }
      body.data.mode = mode;
      const projGate = getBilling().checkProjectCreate(auth.user, mode);
      if (projGate) return sendJson(res, projGate.status, projGate.body);
      const tripId = uid("t_");
      const now = Date.now();
      const inboundEmail = generateUniqueInboundEmail(name, now, tripId);
      db.trips[tripId] = {
        id: tripId,
        name,
        mode,
        ownerId: auth.user.id,
        calToken: crypto.randomBytes(18).toString("hex"),
        inboundEmail,
        inboundEmailEnabled: true,
        inboundListId: "",
        createdAt: now,
        updatedAt: now,
        revision: 1,
        gmapsKey: typeof body.gmapsKey === "string" ? body.gmapsKey : "",
        data: body.data
      };
      saveDb();
      return sendJson(res, 201, { ok: true, trip: db.trips[tripId] });
    }

    // ---------- CONVITE SEGURO SPLITWISE (MODO PESSOAL — ACESSO RESTRITO AO PROJETO) ----------
    const swInviteMatch = pathname.match(/^\/api\/trips\/([a-zA-Z0-9_]+)\/splitwise-invite$/);
    if (swInviteMatch) {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const trip = db.trips[swInviteMatch[1]];
      if (!trip) return sendJson(res, 404, { ok: false, error: "Planejamento não encontrado." });
      if (getTripMode(trip) === "professional") {
        return sendJson(res, 400, { ok: false, error: "Convite de Dividir Despesas é exclusivo do Modo Pessoal." });
      }
      const access = getTripAccess(trip, auth.user);
      if (!access) return sendJson(res, 403, { ok: false, error: "Sem permissão neste planejamento." });

      if (req.method === "GET") {
        const token = String(trip.splitwiseInviteToken || "");
        return sendJson(res, 200, { ok: true, active: Boolean(token), token, createdAt: trip.splitwiseInviteCreatedAt || 0 });
      }
      if (access !== "owner" && access !== "editor") {
        return sendJson(res, 403, { ok: false, error: "Apenas proprietário ou editor pode gerenciar o link de convite." });
      }
      if (req.method === "POST") {
        const body = await readBody(req).catch(() => ({}));
        const regenerate = Boolean(body && body.regenerate);
        if (!trip.splitwiseInviteToken || regenerate) {
          trip.splitwiseInviteToken = crypto.randomBytes(24).toString("base64url");
          trip.splitwiseInviteCreatedAt = Date.now();
          trip.updatedAt = Date.now();
          saveDb();
        }
        return sendJson(res, 200, { ok: true, active: true, token: trip.splitwiseInviteToken, createdAt: trip.splitwiseInviteCreatedAt || 0 });
      }
      if (req.method === "DELETE") {
        trip.splitwiseInviteToken = "";
        trip.splitwiseInviteCreatedAt = 0;
        trip.updatedAt = Date.now();
        saveDb();
        return sendJson(res, 200, { ok: true, active: false, token: "" });
      }
    }

    const swPubMatch = pathname.match(/^\/api\/public\/splitwise\/([A-Za-z0-9_-]{16,64})(\/action)?$/);
    if (swPubMatch) {
      const reqToken = swPubMatch[1];
      const isAction = Boolean(swPubMatch[2]);
      const ip = getClientIp(req);
      const rl = checkRateLimit(`swpub:${ip}`, 90, 10 * 60 * 1000);
      if (!rl.allowed) return sendJson(res, 429, { ok: false, error: "Muitas solicitações. Aguarde alguns instantes." });

      const tokenBuf = Buffer.from(reqToken, "utf8");
      const matchedTrip = Object.values(db.trips).find(t => {
        if (!t || getTripMode(t) === "professional") return false;
        const cand = String(t.splitwiseInviteToken || "");
        if (!cand || cand.length !== reqToken.length) return false;
        try { return crypto.timingSafeEqual(Buffer.from(cand, "utf8"), tokenBuf); } catch { return false; }
      });
      if (!matchedTrip) {
        return sendJson(res, 404, { ok: false, error: "Link de convite inválido ou revogado." });
      }
      if (!matchedTrip.data || typeof matchedTrip.data !== "object") matchedTrip.data = { activities: [] };
      if (!matchedTrip.data.splitwise || typeof matchedTrip.data.splitwise !== "object") {
        matchedTrip.data.splitwise = { participants: [], expenses: [], settlements: [] };
      }
      const sw = matchedTrip.data.splitwise;
      if (!Array.isArray(sw.participants)) sw.participants = [];
      if (!Array.isArray(sw.expenses)) sw.expenses = [];
      if (!Array.isArray(sw.settlements)) sw.settlements = [];

      if (!isAction && req.method === "GET") {
        return sendJson(res, 200, {
          ok: true,
          tripTitle: matchedTrip.data.title || matchedTrip.name || "Viagem",
          splitwise: {
            participants: sw.participants,
            expenses: sw.expenses,
            settlements: sw.settlements
          }
        });
      }

      if (isAction && req.method === "POST") {
        // v218 (A-08): limites próprios para alterações feitas sem login
        const actRl = checkRateLimit(`swpub_act:${ip}`, 40, 10 * 60 * 1000);
        const tripRl = actRl.allowed ? checkRateLimit(`swpub_trip:${matchedTrip.id}`, 300, 24 * 60 * 60 * 1000) : actRl;
        if (!actRl.allowed || !tripRl.allowed) return sendJson(res, 429, { ok: false, error: "Muitas alterações por este link. Aguarde e tente de novo." });
        const body = await readBody(req);
        const kind = String(body.action || "");
        if (kind === "save_participant") {
          const p = body.participant || {};
          const name = String(p.name || "").trim().slice(0, 60);
          if (!name) return sendJson(res, 400, { ok: false, error: "Nome do participante obrigatório." });
          const clean = {
            id: String(p.id || uid("swp_")).slice(0, 48),
            name,
            pixKey: String(p.pixKey || "").trim().slice(0, 100),
            pixName: String(p.pixName || "").trim().slice(0, 25),
            pixCity: String(p.pixCity || "").trim().slice(0, 15)
          };
          const idx = sw.participants.findIndex(x => x.id === clean.id);
          if (idx >= 0) {
            // v218 (A-08): pelo link público ninguém troca a chave PIX de quem já participa
            const prev = sw.participants[idx];
            const pixChanged = ["pixKey", "pixName", "pixCity"].some(k => String(prev[k] || "") !== clean[k]);
            if (pixChanged) {
              auditLog("splitwise.public_pix_change_blocked", { ip, detail: `${matchedTrip.id}:${prev.id}` });
              return sendJson(res, 403, { ok: false, code: "PIX_LOCKED", error: "A chave PIX de um participante só pode ser alterada pelo organizador, dentro do app." });
            }
            sw.participants[idx] = { ...prev, name: clean.name };
          } else {
            if (sw.participants.length >= 60) return sendJson(res, 400, { ok: false, error: "Limite de participantes atingido." });
            sw.participants.push(clean);
          }
        } else if (kind === "save_expense") {
          if (!body.expense?.id && sw.expenses.length >= 3000) return sendJson(res, 400, { ok: false, error: "Limite de despesas atingido." });
          const exp = body.expense || {};
          const desc = String(exp.desc || "").trim().slice(0, 120);
          const amountCents = Math.max(0, Math.round(Number(exp.amountCents) || 0));
          if (!desc || amountCents <= 0) return sendJson(res, 400, { ok: false, error: "Descrição e valor obrigatórios." });
          const validPIds = new Set(sw.participants.map(x => x.id));
          const payers = (Array.isArray(exp.payers) ? exp.payers : [])
            .filter(py => py && validPIds.has(py.participantId))
            .map(py => ({ participantId: py.participantId, amountCents: Math.max(0, Math.round(Number(py.amountCents) || 0)) }))
            .filter(py => py.amountCents > 0);
          if (!payers.length) return sendJson(res, 400, { ok: false, error: "Informe quem pagou." });
          // v218 (A-08): quem pagou precisa somar o valor da despesa (tolerância de arredondamento)
          const paidSum = payers.reduce((s, py) => s + py.amountCents, 0);
          if (Math.abs(paidSum - amountCents) > payers.length) return sendJson(res, 400, { ok: false, error: "A soma de quem pagou não bate com o valor da despesa." });
          const splitMode = ["equal", "exact", "percent", "shares"].includes(exp.splitMode) ? exp.splitMode : "equal";
          const shares = (Array.isArray(exp.shares) ? exp.shares : [])
            .filter(sh => sh && validPIds.has(sh.participantId))
            .map(sh => ({
              participantId: sh.participantId,
              included: sh.included !== false,
              amountCents: Math.max(0, Math.round(Number(sh.amountCents) || 0)),
              percent: Math.max(0, Number(sh.percent) || 0),
              weight: Math.max(0, Number(sh.weight) || 0)
            }));
          const cleanExp = {
            id: String(exp.id || uid("swe_")).slice(0, 48),
            desc,
            amountCents,
            date: String(exp.date || new Date().toISOString().slice(0, 10)).slice(0, 10),
            cat: String(exp.cat || "Outros").slice(0, 40),
            payers,
            splitMode,
            shares
          };
          const idx = sw.expenses.findIndex(x => x.id === cleanExp.id);
          if (idx >= 0) sw.expenses[idx] = { ...sw.expenses[idx], ...cleanExp };
          else sw.expenses.unshift(cleanExp);
        } else if (kind === "settle") {
          const s = body.settlement || {};
          const amountCents = Math.max(0, Math.round(Number(s.amountCents) || 0));
          const knownP = new Set(sw.participants.map(x => x.id));
          if (!s.fromId || !s.toId || amountCents <= 0 || s.fromId === s.toId || !knownP.has(String(s.fromId)) || !knownP.has(String(s.toId))) {
            return sendJson(res, 400, { ok: false, error: "Dados de quitação inválidos." });
          }
          if (sw.settlements.length >= 3000) return sendJson(res, 400, { ok: false, error: "Limite de quitações atingido." });
          sw.settlements.unshift({
            id: uid("sws_"),
            fromId: String(s.fromId).slice(0, 48),
            toId: String(s.toId).slice(0, 48),
            amountCents,
            date: String(s.date || new Date().toISOString().slice(0, 10)).slice(0, 10)
          });
        } else {
          return sendJson(res, 400, { ok: false, error: "Ação não suportada." });
        }
        matchedTrip.updatedAt = Date.now();
        matchedTrip.revision = (matchedTrip.revision || 1) + 1;
        // Notificar proprietário e colaboradores no sininho sobre interação via link externo
        const swGuestTitle = matchedTrip.data.title || matchedTrip.name || "Viagem";
        const swMembers = getAllTripMemberIds(matchedTrip, null);
        const swActionKey = kind === "settle"
          ? "splitwise_guest_settled"
          : (kind === "save_expense" ? "splitwise_guest_expense" : "splitwise_guest_participant");
        const swEntityTitle = kind === "save_expense"
          ? String(body.expense?.desc || swGuestTitle).slice(0, 120)
          : (kind === "save_participant" ? String(body.participant?.name || swGuestTitle).slice(0, 80) : swGuestTitle);
        swMembers.forEach(uid => {
          pushNotificationToUser(uid, {
            kind: "share",
            actionKey: swActionKey,
            actorName: String(body.guestName || body.participant?.name || "Participante externo").slice(0, 80),
            entityTitle: swEntityTitle,
            projectId: matchedTrip.id,
            projectTitle: swGuestTitle,
            targetMode: "personal",
            targetTab: "splitwise",
            entityType: "splitwise",
            entityId: "",
            section: "splitwise"
          });
        });
        saveDb();
        return sendJson(res, 200, {
          ok: true,
          tripTitle: matchedTrip.data.title || matchedTrip.name || "Viagem",
          splitwise: {
            participants: sw.participants,
            expenses: sw.expenses,
            settlements: sw.settlements
          }
        });
      }
    }

    const tripMatch = pathname.match(/^\/api\/trips\/([a-zA-Z0-9_]+)$/);
    if (tripMatch) {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const trip = db.trips[tripMatch[1]];
      if (!trip) return sendJson(res, 404, { ok: false, error: "Planejamento não encontrado." });
      const access = getTripAccess(trip, auth.user);
      if (!access) return sendJson(res, 403, { ok: false, error: "Sem permissão neste planejamento." });

      if (req.method === "GET") {
        let tripDirty = false;
        if (!trip.calToken) {
          trip.calToken = crypto.randomBytes(18).toString("hex");
          tripDirty = true;
        }
        if (ensureTripInboundEmail(trip)) tripDirty = true;
        // v140: cada pessoa aparece uma vez só, pelo rótulo atual (apelido)
        if (canonicalizeTrip(trip)) {
          trip.revision = (trip.revision || 1) + 1;
          trip.updatedAt = Date.now();
          tripDirty = true;
        }
        if (tripDirty) saveDb();
        const owner = db.users[trip.ownerId];
        const shares = db.shares
          .filter(s => s.tripId === trip.id)
          .map(s => ({
            id: s.id,
            targetEmail: s.targetEmail,
            role: s.role,
            status: s.status,
            pendingMergeResponsible: s.pendingMergeResponsible || "",
            emailLog: s.emailLog || null,
            createdAt: s.createdAt
          }));
        return sendJson(res, 200, {
          ok: true,
          trip: {
            id: trip.id,
            name: trip.name,
            mode: getTripMode(trip),
            ownerId: trip.ownerId,
            ownerName: owner ? getUserDisplayName(owner) : "",
            role: access,
            calToken: trip.calToken,
            inboundEmail: trip.inboundEmail || "",
            inboundEmailEnabled: trip.inboundEmailEnabled !== false,
            inboundListId: trip.inboundListId || "",
            inboundSenderPolicy: INBOUND_SENDER_POLICIES.has(trip.inboundSenderPolicy) ? trip.inboundSenderPolicy : "members",
            inboundAllowedSenders: normalizeInboundAllowedSenders(trip.inboundAllowedSenders),
            updatedAt: trip.updatedAt || 0,
            revision: trip.revision || 1,
            gmapsKey: trip.gmapsKey || "",
            participants: getTripParticipants(trip),
            globalAssociations: getAllGlobalAssociationsForTrip(trip),
            canManageAssociations: canManageTripAssociations(trip, auth.user),
            data: trip.data
          },
          shares
        });
      }

      if (req.method === "PUT") {
        if (access !== "owner" && access !== "editor") {
          return sendJson(res, 403, { ok: false, error: "Permissão somente leitura." });
        }
        const prevDataSnapshot = trip.data ? JSON.parse(JSON.stringify(trip.data)) : {};
        const body = await readBody(req);
        if (body.name !== undefined) trip.name = String(body.name || "").trim() || trip.name;
        const nextMode = (body.mode === "professional" || body.data?.mode === "professional")
          ? "professional"
          : (body.mode === "personal" || body.data?.mode === "personal" ? "personal" : getTripMode(trip));
        trip.mode = nextMode;
        // v158: quem salvou partiu de uma versão antiga (outra pessoa salvou no meio, ou a
        // alteração ficou na fila sem internet): junta por cartão em vez de sobrescrever tudo.
        let mergedSave = false;
        const baseRev = Number(body.baseRevision) || 0;
        if (body.data && Array.isArray(body.data.activities) && baseRev && baseRev < (trip.revision || 1)
          && body.changes && typeof body.changes === "object" && prevDataSnapshot && Array.isArray(prevDataSnapshot.activities)) {
          body.data = mergeTripDataByCard(prevDataSnapshot, body.data, body.changes);
          mergedSave = true;
        }
        if (body.data && Array.isArray(body.data.activities)) {
          body.data.mode = nextMode;
          // v140: associações e sugestões são geridas só pelo servidor — um
          // cliente com cópia antiga não pode apagá-las nem desfazer a unificação.
          ["userAssociations", "pendingMergeSuggestions"].forEach(k => {
            if (prevDataSnapshot && Array.isArray(prevDataSnapshot[k])) body.data[k] = prevDataSnapshot[k];
            else delete body.data[k];
          });
          // v218 (A-14): logo próprio do projeto só entra se o plano de quem salvou tiver o recurso
          try {
            const prevLogo = prevDataSnapshot?.params?.customLogo || "";
            const nextLogo = body.data.params && typeof body.data.params === "object" ? (body.data.params.customLogo || "") : "";
            if (nextLogo && nextLogo !== prevLogo && !getBilling().hasFeature(auth.user, "customLogo")) {
              if (prevLogo) body.data.params.customLogo = prevLogo;
              else delete body.data.params.customLogo;
            }
          } catch {}
          trip.data = body.data;
          canonicalizeTrip(trip);
          // v199: itens de checklist vinculados ↔ cartões arquivados (unidos em checklist)
          try { CardMerge.releaseOrphans(trip, true); CardMerge.syncLinked(trip.data.activities); } catch {}
        }
        if (typeof body.gmapsKey === "string") trip.gmapsKey = body.gmapsKey;
        trip.revision = (trip.revision || 1) + 1;
        trip.updatedAt = Math.max(Date.now(), Number(body.updatedAt) || 0);
        try {
          diffAndNotifySharedTrip(trip, prevDataSnapshot, trip.data || {}, auth.user);
        } catch {}
        // C4: cartões movidos de outro projeto trazem seus anexos junto
        try { reconcileTripAttachments(trip, auth.user); } catch {}
        // v104: trilha de auditoria por cartão (append-only, sem dados financeiros)
        Enterprise.recordTripAudit(trip, prevDataSnapshot, auth.user);
        saveDb();
        return sendJson(res, 200, { ok: true, revision: trip.revision, updatedAt: trip.updatedAt, merged: mergedSave });
      }

      if (req.method === "DELETE") {
        if (access !== "owner") {
          return sendJson(res, 403, { ok: false, error: "Apenas o criador pode excluir imediatamente. Envie uma solicitação de exclusão." });
        }
        executeTripDeletion(trip.id);
        saveDb();
        return sendJson(res, 200, { ok: true });
      }
    }

    /* ---------- PROTEÇÃO CONTRA EXCLUSÃO DE PLANEJAMENTOS COMPARTILHADOS (10 DIAS) ---------- */
    const delReqCreateMatch = pathname.match(/^\/api\/trips\/([a-zA-Z0-9_]+)\/deletion-request$/);
    if (delReqCreateMatch && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      processExpiredDeletionRequests();
      const trip = db.trips[delReqCreateMatch[1]];
      if (!trip) return sendJson(res, 404, { ok: false, error: "Planejamento não encontrado." });
      const access = getTripAccess(trip, auth.user);
      if (!access) return sendJson(res, 403, { ok: false, error: "Sem acesso a este planejamento." });
      if (access === "owner") {
        return sendJson(res, 400, { ok: false, error: "Você é o criador deste planejamento e pode excluí-lo diretamente." });
      }
      // v218 (A-09): só editor pede exclusão — quem só visualiza não agenda apagar o projeto
      if (access !== "editor") {
        return sendJson(res, 403, { ok: false, error: "Somente editores podem solicitar a exclusão deste planejamento." });
      }
      if (!Array.isArray(db.deletionRequests)) db.deletionRequests = [];
      const existing = db.deletionRequests.find(r => r && r.tripId === trip.id && r.status === "pending");
      if (existing) {
        const daysRemaining = Math.max(0, Math.ceil((existing.expiresAt - Date.now()) / (24 * 60 * 60 * 1000)));
        return sendJson(res, 200, { ok: true, alreadyPending: true, request: { ...existing, daysRemaining }, emailSent: false });
      }
      const owner = db.users[trip.ownerId];
      const now = Date.now();
      const TEN_DAYS_MS = 10 * 24 * 60 * 60 * 1000;
      const entry = {
        id: "delreq_" + crypto.randomBytes(10).toString("hex"),
        tripId: trip.id,
        tripName: String(trip.name || trip.data?.title || "Planejamento"),
        tripMode: trip.mode === "professional" ? "professional" : "personal",
        ownerId: trip.ownerId,
        ownerEmail: owner?.email || "",
        requestedById: auth.user.id,
        requestedByName: auth.user.name || auth.user.email,
        requestedByEmail: auth.user.email,
        requestedAt: now,
        expiresAt: now + TEN_DAYS_MS,
        status: "pending"
      };
      db.deletionRequests.push(entry);
      // Notificação no sininho para o dono do planejamento
      if (entry.ownerId) {
        pushNotificationToUser(entry.ownerId, {
          kind: "share",
          actionKey: "deletion_requested",
          actorName: auth.user.nickname || auth.user.name || auth.user.email,
          actorId: auth.user.id,
          entityTitle: entry.tripName,
          projectId: trip.id,
          projectTitle: entry.tripName,
          targetMode: entry.tripMode,
          targetTab: "user-admin",
          entityType: "deletion_request",
          entityId: entry.id,
          section: "deletions"
        });
      }
      auditLog("trip.deletion_requested", {
        userId: auth.user.id,
        email: auth.user.email,
        ip: getClientIp(req),
        detail: `Solicitou exclusão de "${entry.tripName}" (${trip.id}); dono: ${entry.ownerEmail}`
      });
      saveDb();

      // E-mail automático imediato ao criador (assíncrono seguro, não quebra se SMTP não configurado)
      let emailSent = false;
      if (owner?.email) {
        const appUrl = getAppBaseUrl(req);
        const requesterLabel = entry.requestedByName && entry.requestedByName !== entry.requestedByEmail
          ? `${entry.requestedByName} (${entry.requestedByEmail})`
          : entry.requestedByEmail;
        const expDateStr = new Date(entry.expiresAt).toLocaleDateString("pt-BR");
        const subject = `Ziza — Solicitação de exclusão: "${entry.tripName}"`;
        const text = [
          `Olá ${owner.name || ""},`,
          "",
          `${requesterLabel} solicitou a exclusão do planejamento "${entry.tripName}" criado por você no Ziza.`,
          "",
          `Regra de proteção (10 dias): Caso não haja resposta até ${expDateStr}, o planejamento será excluído automaticamente.`,
          "",
          `Acesse o aplicativo para aprovar ou recusar a solicitação:`,
          appUrl
        ].join("\n");
        const html = `
          <div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#0b0f1a;color:#e2ecf8;border-radius:14px;border:1px solid #1e293b">
            <h2 style="margin:0 0 12px;color:#ffffff;font-size:20px">Solicitação de Exclusão de Planejamento</h2>
            <p style="margin:0 0 14px;line-height:1.6;color:#cbd5e1">
              <strong style="color:#ffffff">${escapeHtml(requesterLabel)}</strong> solicitou a exclusão do planejamento
              <strong style="color:#38bdf8">"${escapeHtml(entry.tripName)}"</strong> criado por você no <strong>Ziza</strong>.
            </p>
            <div style="padding:12px 14px;border-radius:10px;background:rgba(245,158,11,0.12);border:1px solid rgba(245,158,11,0.35);margin:0 0 18px;color:#fde68a;font-size:14px;line-height:1.5">
              <strong>Regra de proteção de 10 dias:</strong> sem resposta até <strong>${escapeHtml(expDateStr)}</strong>, o planejamento será excluído automaticamente.
            </div>
            <p style="margin:0 0 18px">
              <a href="${escapeHtml(appUrl)}" style="display:inline-block;padding:11px 20px;border-radius:10px;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:700">Acessar Ziza para Aprovar ou Recusar</a>
            </p>
            <p style="margin:0;font-size:12px;color:#64748b">Se você deseja manter o planejamento, basta clicar em "Recusar" no alerta ao abrir o aplicativo.</p>
          </div>
        `;
        try {
          await sendTransactionalEmail({ to: owner.email, subject, text, html });
          emailSent = true;
        } catch {}
      }
      return sendJson(res, 201, { ok: true, request: { ...entry, daysRemaining: 10 }, emailSent });
    }

    if (pathname === "/api/deletion-requests" && req.method === "GET") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      processExpiredDeletionRequests();
      const now = Date.now();
      const list = Array.isArray(db.deletionRequests) ? db.deletionRequests : [];
      const pendingForOwner = list
        .filter(r => r && r.status === "pending" && r.ownerId === auth.user.id && db.trips[r.tripId])
        .map(r => ({
          ...r,
          daysRemaining: Math.max(0, Math.ceil((r.expiresAt - now) / (24 * 60 * 60 * 1000)))
        }))
        .sort((a, b) => a.expiresAt - b.expiresAt);
      const sentByMe = list
        .filter(r => r && r.status === "pending" && r.requestedById === auth.user.id && db.trips[r.tripId])
        .map(r => ({
          ...r,
          daysRemaining: Math.max(0, Math.ceil((r.expiresAt - now) / (24 * 60 * 60 * 1000)))
        }));
      return sendJson(res, 200, { ok: true, pendingForOwner, sentByMe });
    }

    const delReqRespondMatch = pathname.match(/^\/api\/deletion-requests\/([a-zA-Z0-9_]+)\/respond$/);
    if (delReqRespondMatch && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      processExpiredDeletionRequests();
      const list = Array.isArray(db.deletionRequests) ? db.deletionRequests : [];
      const entry = list.find(r => r && r.id === delReqRespondMatch[1]);
      if (!entry) return sendJson(res, 404, { ok: false, error: "Solicitação não encontrada." });
      if (entry.ownerId !== auth.user.id && !isTripOwnerUser(db.trips[entry.tripId], auth.user)) {
        return sendJson(res, 403, { ok: false, error: "Apenas o criador do planejamento pode responder a esta solicitação." });
      }
      if (entry.status !== "pending") {
        return sendJson(res, 409, { ok: false, error: "Esta solicitação já foi resolvida." });
      }
      const body = await readBody(req);
      const action = String(body.action || "").trim().toLowerCase();
      if (action !== "accept" && action !== "reject") {
        return sendJson(res, 400, { ok: false, error: "Ação inválida (use accept ou reject)." });
      }
      entry.status = action === "accept" ? "accepted" : "rejected";
      entry.resolvedAt = Date.now();
      entry.resolvedById = auth.user.id;
      if (action === "accept" && db.trips[entry.tripId]) {
        executeTripDeletion(entry.tripId);
      }
      // Notificação no sininho para quem solicitou a exclusão
      if (entry.requestedById && entry.requestedById !== auth.user.id) {
        pushNotificationToUser(entry.requestedById, {
          kind: "share",
          actionKey: action === "accept" ? "deletion_accepted" : "deletion_rejected",
          actorName: auth.user.nickname || auth.user.name || auth.user.email,
          actorId: auth.user.id,
          entityTitle: entry.tripName,
          projectId: action === "accept" ? "" : entry.tripId,
          projectTitle: entry.tripName,
          targetMode: entry.tripMode || "professional",
          targetTab: "user-admin",
          entityType: "deletion_request",
          entityId: entry.id,
          section: "deletions"
        });
      }
      auditLog(action === "accept" ? "trip.deletion_accepted" : "trip.deletion_rejected", {
        userId: auth.user.id,
        email: auth.user.email,
        ip: getClientIp(req),
        detail: `${action === "accept" ? "Aceitou" : "Recusou"} exclusão de "${entry.tripName}" (${entry.tripId})`
      });
      saveDb();
      return sendJson(res, 200, { ok: true, action, tripId: entry.tripId });
    }

    /* ---------- COMPARTILHAMENTO ---------- */
    const shareCreateMatch = pathname.match(/^\/api\/trips\/([a-zA-Z0-9_]+)\/share$/);
    if (shareCreateMatch && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const trip = db.trips[shareCreateMatch[1]];
      if (!trip) return sendJson(res, 404, { ok: false, error: "Viagem não encontrada." });
      if (!isTripOwnerUser(trip, auth.user)) {
        return sendJson(res, 403, { ok: false, error: "Apenas o dono da viagem pode compartilhar." });
      }
      const body = await readBody(req);
      const targetEmail = String(body.email || "").trim().toLowerCase();
      const role = body.role === "viewer" ? "viewer" : "editor";
      const pendingMergeResponsible = String(body.pendingMergeResponsible || "").trim().slice(0, 80);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
        return sendJson(res, 400, { ok: false, error: "E-mail inválido." });
      }
      if (getUserVerifiedEmails(auth.user).includes(targetEmail)) {
        return sendJson(res, 400, { ok: false, error: "Você já é o dono desta viagem." });
      }
      // v153: no máximo 15 convites por hora por usuário (o servidor não vira disparador de e-mails).
      const invRl = checkRateLimit(`invites:${auth.user.id}`, INVITES_PER_HOUR, 60 * 60 * 1000);
      if (!invRl.allowed) {
        return sendJson(res, 429, { ok: false, code: "INVITE_RATE_LIMIT", error: `Limite de convites por hora atingido. Tente novamente em ${Math.ceil(invRl.retryAfterSec / 60)} min.` });
      }
      const existing = db.shares.find(s => s.tripId === trip.id && s.targetEmail === targetEmail);
      const recipient = findUserByAnyEmail(targetEmail);
      if (existing) {
        existing.role = role;
        if (existing.status === "declined") existing.status = "pending";
        if (recipient) existing.targetUserId = recipient.id;
        if (pendingMergeResponsible) existing.pendingMergeResponsible = pendingMergeResponsible;
        const emailResult = await sendProjectInviteEmail({ req, trip, share: existing, inviterUser: auth.user });
        saveDb();
        return sendJson(res, 200, { ok: true, share: existing, emailStatus: emailResult, inviteUrl: emailResult.inviteUrl });
      }
      const collabGate = getBilling().checkCollaborator(auth.user, trip);
      if (collabGate) return sendJson(res, collabGate.status, collabGate.body);
      const share = {
        id: uid("sh_"),
        tripId: trip.id,
        ownerId: trip.ownerId || auth.user.id,
        targetEmail,
        targetUserId: recipient ? recipient.id : null,
        role,
        status: "pending",
        pendingMergeResponsible: pendingMergeResponsible || "",
        createdAt: Date.now(),
        respondedAt: null,
        emailLog: null
      };
      db.shares.push(share);
      const emailResult = await sendProjectInviteEmail({ req, trip, share, inviterUser: auth.user });
      saveDb();
      return sendJson(res, 201, { ok: true, share, emailStatus: emailResult, inviteUrl: emailResult.inviteUrl });
    }

    const shareResendMatch = pathname.match(/^\/api\/trips\/([a-zA-Z0-9_]+)\/shares\/([a-zA-Z0-9_]+)\/resend$/);
    if (shareResendMatch && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const trip = db.trips[shareResendMatch[1]];
      if (!trip) return sendJson(res, 404, { ok: false, error: "Planejamento não encontrado." });
      if (!isTripOwnerUser(trip, auth.user)) {
        return sendJson(res, 403, { ok: false, error: "Apenas o criador pode reenviar convites." });
      }
      const share = db.shares.find(s => s.id === shareResendMatch[2] && s.tripId === trip.id);
      if (!share) return sendJson(res, 404, { ok: false, error: "Convite não encontrado." });
      const invRl = checkRateLimit(`invites:${auth.user.id}`, INVITES_PER_HOUR, 60 * 60 * 1000);
      if (!invRl.allowed) {
        return sendJson(res, 429, { ok: false, code: "INVITE_RATE_LIMIT", error: `Limite de convites por hora atingido. Tente novamente em ${Math.ceil(invRl.retryAfterSec / 60)} min.` });
      }
      const emailResult = await sendProjectInviteEmail({ req, trip, share, inviterUser: auth.user });
      saveDb();
      return sendJson(res, 200, { ok: true, share, emailStatus: emailResult, inviteUrl: emailResult.inviteUrl });
    }

    const shareDeleteMatch = pathname.match(/^\/api\/trips\/([a-zA-Z0-9_]+)\/shares\/([a-zA-Z0-9_]+)$/);
    if (shareDeleteMatch && req.method === "DELETE") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const trip = db.trips[shareDeleteMatch[1]];
      if (!trip) return sendJson(res, 404, { ok: false, error: "Viagem não encontrada." });
      const idx = db.shares.findIndex(s => s.id === shareDeleteMatch[2] && s.tripId === trip.id);
      if (idx === -1) return sendJson(res, 404, { ok: false, error: "Compartilhamento não encontrado." });
      const sh = db.shares[idx];
      const isOwnerHere = isTripOwnerUser(trip, auth.user);
      const isShareTarget = sh.targetUserId === auth.user.id
        || getUserVerifiedEmails(auth.user).includes(String(sh.targetEmail || "").trim().toLowerCase());
      if (!isOwnerHere && !isShareTarget) {
        return sendJson(res, 403, { ok: false, error: "Sem permissão." });
      }
      const leftByCollaborator = !isOwnerHere;
      db.shares.splice(idx, 1);
      if (leftByCollaborator && trip.ownerId) {
        const mode = getTripMode(trip);
        const projectTitle = String(trip.data?.title || trip.name || "Projeto");
        pushNotificationToUser(trip.ownerId, {
          kind: "share",
          actionKey: "share_left",
          actorName: auth.user.nickname || auth.user.name || auth.user.email,
          actorId: auth.user.id,
          entityTitle: projectTitle,
          projectId: trip.id,
          projectTitle,
          targetMode: mode,
          targetTab: "user-admin",
          entityType: "share",
          entityId: sh.id,
          section: "shares"
        });
      }
      saveDb();
      return sendJson(res, 200, { ok: true });
    }

    const shareRespondMatch = pathname.match(/^\/api\/shares\/([a-zA-Z0-9_]+)\/respond$/);
    if (shareRespondMatch && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const sh = db.shares.find(s => s.id === shareRespondMatch[1]);
      if (!sh) return sendJson(res, 404, { ok: false, error: "Convite não encontrado." });
      const responderEmails = getUserVerifiedEmails(auth.user);
      if (!responderEmails.includes(String(sh.targetEmail || "").trim().toLowerCase()) && sh.targetUserId !== auth.user.id) {
        return sendJson(res, 403, { ok: false, error: "Este convite não pertence à sua conta." });
      }
      const body = await readBody(req);
      const accepted = body.action === "accept";
      sh.status = accepted ? "accepted" : "declined";
      sh.targetUserId = auth.user.id;
      sh.respondedAt = Date.now();
      const trip = db.trips[sh.tripId];
      let autoMergedAssociation = null;
      let mergeSuggestion = null;
      if (trip) {
        const mode = getTripMode(trip);
        const projectTitle = String(trip.data?.title || trip.name || "Projeto");
        const actorName = auth.user.nickname || auth.user.name || auth.user.email;
        const notifyRecipients = new Set();
        if (trip.ownerId && trip.ownerId !== auth.user.id) notifyRecipients.add(trip.ownerId);
        if (accepted) {
          // 1. Associação preventiva pré-marcada no convite (Ponto 2.2)
          if (sh.pendingMergeResponsible) {
            const ownerUser = db.users[trip.ownerId] || auth.user;
            const mergeRes = executeTripAssociation(trip, ownerUser, {
              sourceKey: sh.pendingMergeResponsible,
              sourceType: "local_responsible",
              targetKey: auth.user.id,
              targetType: "account",
              transferExisting: true,
              trigger: "invite_preventive"
            });
            if (mergeRes.ok) {
              autoMergedAssociation = mergeRes.association;
              sh.mergedAt = Date.now();
            }
          } else if (trip.data) {
            // 2. Sugestão proativa ao aceitar convite (Ponto 2.3)
            const participants = getTripParticipants(trip);
            const projAssocs = Array.isArray(trip.data.userAssociations) ? trip.data.userAssociations : [];
            const manuals = IdentityResolver.extractManualResponsibles(trip.data, participants, projAssocs);
            const matches = IdentityResolver.findSimilarManualResponsibles(manuals, {
              name: auth.user.name,
              nickname: auth.user.nickname,
              email: auth.user.email
            });
            if (matches.length) {
              const best = matches[0];
              const impact = IdentityResolver.computeTransferImpact(trip.data, best.name);
              if (!Array.isArray(trip.data.pendingMergeSuggestions)) trip.data.pendingMergeSuggestions = [];
              const alreadyExists = trip.data.pendingMergeSuggestions.some(s =>
                s && !s.dismissed &&
                IdentityResolver.normalizeText(s.manualName) === IdentityResolver.normalizeText(best.name) &&
                s.targetUserId === auth.user.id
              );
              if (!alreadyExists) {
                mergeSuggestion = {
                  id: uid("msug_"),
                  manualName: best.name,
                  targetUserId: auth.user.id,
                  targetName: actorName,
                  targetEmail: auth.user.email,
                  cardsCount: impact.cards || 0,
                  score: best.score,
                  createdAt: Date.now(),
                  dismissed: false
                };
                trip.data.pendingMergeSuggestions.push(mergeSuggestion);
                if (trip.ownerId && trip.ownerId !== auth.user.id) {
                  pushNotificationToUser(trip.ownerId, {
                    kind: "share",
                    actionKey: "merge_suggestion",
                    actorName,
                    actorId: auth.user.id,
                    entityTitle: best.name,
                    extraCount: impact.cards || 0,
                    suggestionId: mergeSuggestion.id,
                    manualName: best.name,
                    targetUserId: auth.user.id,
                    projectId: trip.id,
                    projectTitle,
                    targetMode: mode,
                    targetTab: mode === "professional" ? "pro-params" : "params",
                    entityType: "merge_suggestion",
                    entityId: mergeSuggestion.id,
                    section: "associations"
                  });
                }
              }
            }
          }

          // Também notifica outros editores/admins do projeto
          (db.shares || []).forEach(other => {
            if (other && other.tripId === trip.id && other.status === "accepted" && other.role !== "viewer" && other.targetUserId && other.targetUserId !== auth.user.id) {
              notifyRecipients.add(other.targetUserId);
            }
          });
        }
        notifyRecipients.forEach(uid => {
          pushNotificationToUser(uid, {
            kind: "share",
            actionKey: accepted ? "share_accepted" : "share_declined",
            actorName,
            actorId: auth.user.id,
            entityTitle: projectTitle,
            projectId: trip.id,
            projectTitle,
            targetMode: mode,
            targetTab: "user-admin",
            entityType: "share",
            entityId: sh.id,
            section: "shares"
          });
        });
      }
      saveDb();
      return sendJson(res, 200, { ok: true, share: sh, autoMergedAssociation, mergeSuggestion });
    }

    /* ---------- ASSOCIAÇÃO E UNIFICAÇÃO DE USUÁRIOS / RESPONSÁVEIS (v95) ---------- */
    const tripAssocMatch = pathname.match(/^\/api\/trips\/([a-zA-Z0-9_]+)\/associations$/);
    if (tripAssocMatch && req.method === "GET") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const trip = db.trips[tripAssocMatch[1]];
      if (!trip) return sendJson(res, 404, { ok: false, error: "Planejamento não encontrado." });
      const access = getTripAccess(trip, auth.user);
      if (!access && !isSuperAdminEmail(auth.user.email)) {
        return sendJson(res, 403, { ok: false, error: "Sem acesso a este planejamento." });
      }
      return sendJson(res, 200, { ok: true, ...buildTripAssociationPayload(trip, auth.user) });
    }

    const tripAssocPreviewMatch = pathname.match(/^\/api\/trips\/([a-zA-Z0-9_]+)\/associations\/preview$/);
    if (tripAssocPreviewMatch && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const trip = db.trips[tripAssocPreviewMatch[1]];
      if (!trip) return sendJson(res, 404, { ok: false, error: "Planejamento não encontrado." });
      if (!canManageTripAssociations(trip, auth.user)) {
        return sendJson(res, 403, { ok: false, error: "Apenas o criador do projeto ou Super Admin pode associar usuários." });
      }
      const body = await readBody(req);
      const { src, tgt, swapped } = orientAccountAssociation(
        trip,
        resolveCandidateFromPayload(trip, body.sourceKey, body.sourceType || "local_responsible", auth.user),
        resolveCandidateFromPayload(trip, body.targetKey, body.targetType || "account", auth.user)
      );
      if (!src || !tgt) {
        return sendJson(res, 400, { ok: false, error: "Selecione origem e destino válidos." });
      }
      const allExisting = [...getAllGlobalAssociationsForTrip(trip), ...(Array.isArray(trip.data?.userAssociations) ? trip.data.userAssociations : [])];
      const check = IdentityResolver.validateAssociation(src, tgt, allExisting);
      if (!check.ok) {
        return sendJson(res, 400, { ok: false, error: check.error, errorCode: check.errorCode });
      }
      const impact = IdentityResolver.computeTransferImpact(trip.data, src);
      return sendJson(res, 200, { ok: true, source: src, target: tgt, impact, swapped });
    }

    if (tripAssocMatch && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const trip = db.trips[tripAssocMatch[1]];
      if (!trip) return sendJson(res, 404, { ok: false, error: "Planejamento não encontrado." });
      if (!canManageTripAssociations(trip, auth.user)) {
        return sendJson(res, 403, { ok: false, error: "Apenas o criador do projeto ou Super Admin pode associar usuários." });
      }
      const body = await readBody(req);
      const result = executeTripAssociation(trip, auth.user, {
        sourceKey: body.sourceKey,
        sourceType: body.sourceType || "local_responsible",
        targetKey: body.targetKey,
        targetType: body.targetType || "account",
        transferExisting: body.transferExisting !== false,
        trigger: String(body.trigger || "manual")
      });
      if (!result.ok) {
        return sendJson(res, result.status || 400, { ok: false, error: result.error, errorCode: result.errorCode });
      }
      saveDb();
      return sendJson(res, 200, {
        ok: true,
        association: result.association,
        impact: result.impact,
        ...buildTripAssociationPayload(trip, auth.user),
        tripData: trip.data,
        revision: trip.revision,
        updatedAt: trip.updatedAt
      });
    }

    const tripAssocDelMatch = pathname.match(/^\/api\/trips\/([a-zA-Z0-9_]+)\/associations\/([a-zA-Z0-9_]+)$/);
    if (tripAssocDelMatch && req.method === "DELETE") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const trip = db.trips[tripAssocDelMatch[1]];
      if (!trip) return sendJson(res, 404, { ok: false, error: "Planejamento não encontrado." });
      if (!canManageTripAssociations(trip, auth.user)) {
        return sendJson(res, 403, { ok: false, error: "Sem permissão para desvincular associações." });
      }
      const assocId = tripAssocDelMatch[2];
      const list = Array.isArray(trip.data?.userAssociations) ? trip.data.userAssociations : [];
      const idx = list.findIndex(a => a && a.id === assocId);
      if (idx === -1) return sendJson(res, 404, { ok: false, error: "Associação não encontrada." });
      const [removed] = list.splice(idx, 1);
      // v148: volta os cartões e listas ao que eram antes da associação
      let undoResult = { restored: 0, kept: 0, available: false };
      const undo = trip.associationUndo && trip.associationUndo[assocId];
      if (undo) {
        undoResult = { ...AssocUndo.applyUndo(trip.data, undo), available: true };
        delete trip.associationUndo[assocId];
      }
      try { canonicalizeTrip(trip); } catch {}
      trip.revision = (trip.revision || 1) + 1;
      trip.updatedAt = Date.now();
      auditLog("trip.user_unassociated", {
        actorId: auth.user.id,
        actorEmail: auth.user.email,
        targetId: trip.id,
        detail: `Desvinculado: ${removed.linkedName || removed.linkedEmail} <-> ${removed.primaryName || removed.primaryEmail} · ${undoResult.restored} campos restaurados, ${undoResult.kept} mantidos`
      });
      saveDb();
      return sendJson(res, 200, {
        ok: true,
        removed,
        undo: undoResult,
        ...buildTripAssociationPayload(trip, auth.user),
        tripData: trip.data,
        revision: trip.revision,
        updatedAt: trip.updatedAt
      });
    }

    /* v140: apelido de uma pessoa neste projeto (definido pelo dono do projeto) */
    const tripMemberNickMatch = pathname.match(/^\/api\/trips\/([a-zA-Z0-9_]+)\/member-nickname$/);
    if (tripMemberNickMatch && (req.method === "PUT" || req.method === "POST")) {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const trip = db.trips[tripMemberNickMatch[1]];
      if (!trip) return sendJson(res, 404, { ok: false, error: "Planejamento não encontrado." });
      if (!canManageTripAssociations(trip, auth.user)) {
        return sendJson(res, 403, { ok: false, error: "Apenas o criador do projeto pode definir apelidos neste projeto." });
      }
      const body = await readBody(req);
      const wantId = String(body.userId || "").trim();
      const wantEmail = String(body.email || "").trim().toLowerCase();
      const participants = getTripParticipants(trip);
      const p = participants.find(x => (wantId && x.userId === wantId) || (wantEmail && String(x.email || "").toLowerCase() === wantEmail));
      if (!p) return sendJson(res, 404, { ok: false, error: "Pessoa não encontrada neste projeto." });
      const nick = String(body.nickname ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
      if (nick.includes("@")) return sendJson(res, 400, { ok: false, error: "O apelido não pode ser um e-mail." });
      const u = p.userId ? db.users[p.userId] : null;
      // v148: contas associadas são a mesma pessoa e podem ter o mesmo apelido
      const clash = nick && participants.find(x => x !== p
        && IdentityResolver.normalizeText(x.displayName) === IdentityResolver.normalizeText(nick)
        && !areSameTripIdentity(trip, p, x));
      if (clash) return sendJson(res, 409, { ok: false, error: "Outra pessoa deste projeto já usa este apelido." });
      if (!trip.memberNicknames || typeof trip.memberNicknames !== "object") trip.memberNicknames = {};
      memberNicknameKeys(u, p.email).forEach(k => { delete trip.memberNicknames[k]; });
      if (nick) {
        trip.memberNicknames[p.userId || String(p.email || "").toLowerCase()] = { nickname: nick, updatedAt: Date.now(), by: auth.user.id };
      }
      canonicalizeTrip(trip);
      trip.revision = (trip.revision || 1) + 1;
      trip.updatedAt = Date.now();
      auditLog("trip.member_nickname", {
        actorId: auth.user.id,
        actorEmail: auth.user.email,
        targetId: trip.id,
        detail: `${p.userId || "convite"} -> ${nick || "(apelido removido)"}`
      });
      saveDb();
      const updated = getTripParticipants(trip).find(x => (p.userId && x.userId === p.userId) || (!p.userId && x.email === p.email));
      return sendJson(res, 200, {
        ok: true,
        displayName: updated?.displayName || "",
        projectNickname: updated?.projectNickname || "",
        participants: getTripParticipants(trip),
        revision: trip.revision,
        updatedAt: trip.updatedAt
      });
    }

    const suggDismissMatch = pathname.match(/^\/api\/trips\/([a-zA-Z0-9_]+)\/merge-suggestions\/([a-zA-Z0-9_]+)\/dismiss$/);
    if (suggDismissMatch && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const trip = db.trips[suggDismissMatch[1]];
      if (!trip) return sendJson(res, 404, { ok: false, error: "Planejamento não encontrado." });
      if (!canManageTripAssociations(trip, auth.user)) {
        return sendJson(res, 403, { ok: false, error: "Sem permissão." });
      }
      const suggId = suggDismissMatch[2];
      if (Array.isArray(trip.data?.pendingMergeSuggestions)) {
        const s = trip.data.pendingMergeSuggestions.find(x => x && x.id === suggId);
        if (s) s.dismissed = true;
      }
      saveDb();
      return sendJson(res, 200, { ok: true });
    }

    /* ---------- E-MAILS SECUNDÁRIOS DO PERFIL (IDENTIDADE UNIFICADA GLOBAL v95) ---------- */
    if (pathname === "/api/profile/secondary-emails" && req.method === "GET") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const u = auth.user;
      const list = Array.isArray(u.secondaryEmails)
        ? u.secondaryEmails.map(se => ({
            email: String(se?.email || "").trim().toLowerCase(),
            verified: Boolean(se?.verified),
            addedAt: se?.addedAt || null,
            verifiedAt: se?.verifiedAt || null
          })).filter(se => se.email)
        : [];
      // Conta unificada: lista SEMPRE todos os e-mails do grupo, inclusive os
      // que pertencem a outras contas vinculadas por associação.
      const id = identity();
      const own = new Set([String(u.email || "").trim().toLowerCase(), ...list.map(x => x.email)]);
      const linkedAccounts = id.membersOf(u.id)
        .filter(m => m && m.id !== u.id)
        .map(m => ({
          userId: m.id,
          email: String(m.email || "").trim().toLowerCase(),
          name: m.name || "",
          displayName: getUserDisplayName(m),
          emails: Identity.userEmails(m)
        }));
      const groupEmails = id.emailsOf(u.id).filter(em => !own.has(em));
      return sendJson(res, 200, {
        ok: true,
        primaryEmail: u.email,
        secondaryEmails: list,
        identityGroupId: id.groupIdOf(u.id),
        groupNickname: id.nicknameOf(u.id),
        displayName: getUserDisplayName(u),
        linkedAccounts,
        groupEmails
      });
    }

    if (pathname === "/api/profile/secondary-emails" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const body = await readBody(req);
      const secEmail = String(body.email || "").trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(secEmail)) {
        return sendJson(res, 400, { ok: false, error: "E-mail secundário inválido." });
      }
      const u = auth.user;
      if (secEmail === String(u.email || "").trim().toLowerCase()) {
        return sendJson(res, 400, { ok: false, error: "Este já é o seu e-mail principal." });
      }
      /* v217 (C-01): rate limit por conta e por IP — impede esgotar a cota de envio. */
      const secRl = checkRateLimit(`sec_email:${u.id}`, 6, 60 * 60 * 1000);
      const secRlIp = secRl.allowed ? checkRateLimit(`sec_email_ip:${getClientIp(req)}`, 20, 60 * 60 * 1000) : secRl;
      if (!secRl.allowed || !secRlIp.allowed) {
        res.setHeader("Retry-After", String((secRl.allowed ? secRlIp : secRl).retryAfterSec));
        return sendJson(res, 429, { ok: false, error: "Muitos pedidos de confirmação. Aguarde alguns minutos e tente novamente." });
      }
      if (!Array.isArray(u.secondaryEmails)) u.secondaryEmails = [];
      const existingEntry = u.secondaryEmails.find(se => se && String(se.email || "").toLowerCase() === secEmail);
      if (existingEntry && existingEntry.verified) {
        return sendJson(res, 400, { ok: false, error: "Este e-mail já está confirmado na sua conta." });
      }
      const rawToken = crypto.randomBytes(24).toString("hex");
      const tokenHash = hashResetToken(rawToken);
      if (!db.emailVerifications || typeof db.emailVerifications !== "object") db.emailVerifications = {};
      db.emailVerifications[tokenHash] = {
        userId: u.id,
        email: secEmail,
        createdAt: Date.now(),
        expiresAt: Date.now() + 24 * 60 * 60 * 1000
      };
      if (!existingEntry) {
        u.secondaryEmails.push({ email: secEmail, verified: false, addedAt: Date.now(), verifiedAt: null });
      }
      // Enviar e-mail de confirmação (se transporte de e-mail configurado)
      let emailStatus = { status: "skipped" };
      const confirmUrl = `${getAppBaseUrl(req)}/api/profile/secondary-emails/confirm?token=${encodeURIComponent(rawToken)}`;
      try {
        if (isEmailTransportConfigured()) {
          await sendTransactionalEmail({
            to: secEmail,
            subject: `Ziza — Confirme seu e-mail secundário (${secEmail})`,
            text: `Olá ${getUserDisplayName(u)},\n\nClique no link abaixo para confirmar ${secEmail} como e-mail secundário associado à sua conta Ziza (${u.email}):\n\n${confirmUrl}\n\nSe você não solicitou isso, ignore este e-mail.`,
            html: `<p>Olá <strong>${escapeHtml(getUserDisplayName(u))}</strong>,</p><p>Clique no botão abaixo para confirmar <strong>${escapeHtml(secEmail)}</strong> como e-mail secundário associado à sua conta Ziza (<code>${escapeHtml(u.email)}</code>):</p><p><a href="${escapeHtml(confirmUrl)}" style="display:inline-block;padding:10px 18px;background:#2563eb;color:#fff;text-decoration:none;border-radius:8px;font-weight:600">Confirmar E-mail Secundário</a></p><p style="font-size:12px;color:#64748b">Ou use o código: <code>${escapeHtml(rawToken)}</code></p>`
          });
          emailStatus = { status: "sent" };
        } else {
          emailStatus = { status: "not_configured" };
        }
      } catch (err) {
        emailStatus = { status: "failed", error: String(err?.message || err) };
      }
      /* v217 (C-01): o token NUNCA volta na resposta HTTP. Se o e-mail não saiu,
         a pendência é desfeita (só quem lê a caixa postal pode confirmar).
         Exceção exclusiva da suíte automatizada: ZIZA_TEST_MODE=1 fora de produção. */
      const exposeForTests = process.env.ZIZA_TEST_MODE === "1" && process.env.NODE_ENV !== "production";
      if (emailStatus.status !== "sent" && !exposeForTests) {
        delete db.emailVerifications[tokenHash];
        if (!existingEntry) {
          u.secondaryEmails = u.secondaryEmails.filter(se => !(se && String(se.email || "").toLowerCase() === secEmail && !se.verified));
        }
        saveDb();
        return sendJson(res, 503, {
          ok: false,
          code: "EMAIL_NOT_SENT",
          emailStatus: { status: emailStatus.status },
          error: "Não foi possível enviar o e-mail de confirmação agora. Tente novamente mais tarde."
        });
      }
      auditLog("profile.secondary_email_added", { actorId: u.id, actorEmail: u.email, detail: `Pendente confirmação: ${secEmail}` });
      saveDb();
      return sendJson(res, 201, {
        ok: true,
        email: secEmail,
        verified: false,
        emailStatus,
        verificationToken: exposeForTests && emailStatus.status !== "sent" ? rawToken : undefined,
        secondaryEmails: publicUser(u).secondaryEmails
      });
    }

    if (pathname === "/api/profile/secondary-emails/confirm" && (req.method === "POST" || req.method === "GET")) {
      let rawToken = "";
      if (req.method === "GET") {
        rawToken = String(url.searchParams.get("token") || "").trim();
      } else {
        const body = await readBody(req);
        rawToken = String(body.token || "").trim();
      }
      if (!rawToken) {
        return sendJson(res, 400, { ok: false, error: "Token de confirmação obrigatório." });
      }
      const tokenHash = hashResetToken(rawToken);
      const entry = db.emailVerifications && db.emailVerifications[tokenHash];
      if (!entry || (entry.expiresAt && entry.expiresAt < Date.now())) {
        if (entry) delete db.emailVerifications[tokenHash];
        saveDb();
        return sendJson(res, 400, { ok: false, error: "Link ou código de confirmação inválido ou expirado." });
      }
      const u = db.users[entry.userId];
      if (!u) return sendJson(res, 404, { ok: false, error: "Usuário não encontrado." });
      if (!Array.isArray(u.secondaryEmails)) u.secondaryEmails = [];
      let rec = u.secondaryEmails.find(se => se && String(se.email || "").toLowerCase() === entry.email);
      if (!rec) {
        rec = { email: entry.email, verified: true, addedAt: entry.createdAt || Date.now(), verifiedAt: Date.now() };
        u.secondaryEmails.push(rec);
      } else {
        rec.verified = true;
        rec.verifiedAt = Date.now();
      }
      delete db.emailVerifications[tokenHash];
      linkSharesForUser(u);
      auditLog("profile.secondary_email_verified", { actorId: u.id, actorEmail: u.email, detail: `Confirmado: ${entry.email}` });
      saveDb();
      if (req.method === "GET") {
        res.writeHead(200, applySecurityHeaders(res, { "Content-Type": "text/html; charset=utf-8" }));
        return res.end(`<!doctype html><html><head><meta charset="utf-8"><title>Ziza</title></head><body style="font-family:system-ui,sans-serif;padding:40px;text-align:center"><h2>E-mail secundário confirmado!</h2><p><strong>${escapeHtml(entry.email)}</strong> agora está vinculado à sua conta Ziza.</p><p><a href="/">Voltar para o Ziza</a></p></body></html>`);
      }
      return sendJson(res, 200, { ok: true, email: entry.email, verified: true, user: publicUser(u) });
    }

    if (pathname === "/api/profile/secondary-emails" && req.method === "DELETE") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const body = await readBody(req);
      const secEmail = String(body.email || url.searchParams.get("email") || "").trim().toLowerCase();
      if (!secEmail) return sendJson(res, 400, { ok: false, error: "Informe o e-mail para remover." });
      const u = auth.user;
      if (Array.isArray(u.secondaryEmails)) {
        u.secondaryEmails = u.secondaryEmails.filter(se => se && String(se.email || "").toLowerCase() !== secEmail);
      }
      if (db.emailVerifications) {
        Object.keys(db.emailVerifications).forEach(k => {
          if (db.emailVerifications[k]?.userId === u.id && db.emailVerifications[k]?.email === secEmail) {
            delete db.emailVerifications[k];
          }
        });
      }
      auditLog("profile.secondary_email_removed", { actorId: u.id, actorEmail: u.email, detail: `Removido: ${secEmail}` });
      saveDb();
      return sendJson(res, 200, { ok: true, user: publicUser(u), secondaryEmails: publicUser(u).secondaryEmails });
    }

    /* ---------- DOCUMENTOS / ANEXOS ---------- */
    // v186: unificação de cartões vinculados (arquivados, reversível)
    const linkGroupMatch = pathname.match(/^\/api\/trips\/([a-zA-Z0-9_]+)\/cards\/([a-zA-Z0-9_]+)\/link-group$/);
    const mergeCardsMatch = pathname.match(/^\/api\/trips\/([a-zA-Z0-9_]+)\/cards\/merge$/);
    const unmergeCardsMatch = pathname.match(/^\/api\/trips\/([a-zA-Z0-9_]+)\/cards\/([a-zA-Z0-9_]+)\/unmerge$/);
    if ((linkGroupMatch && req.method === "GET") || (mergeCardsMatch && req.method === "POST") || (unmergeCardsMatch && req.method === "POST")) {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const tripId = (linkGroupMatch || mergeCardsMatch || unmergeCardsMatch)[1];
      const trip = db.trips[tripId];
      if (!trip) return sendJson(res, 404, { ok: false, error: "Viagem não encontrada." });
      const access = getTripAccess(trip, auth.user);
      if (linkGroupMatch) {
        if (!access) return sendJson(res, 403, { ok: false, error: "Sem acesso a este projeto." });
        const group = CardMerge.linkedGroup(trip.data?.activities || [], linkGroupMatch[2]);
        return sendJson(res, 200, { ok: true, cards: group.map(a => ({ id: a.id, name: a.name || "", type: a.type || "", start: a.start || "" })) });
      }
      if (access !== "owner" && access !== "editor") {
        return sendJson(res, 403, { ok: false, error: "Sem permissão para unificar cartões." });
      }
      const body = await readBody(req);
      if (mergeCardsMatch) {
        const r = body.mode === "checklist"
          ? CardMerge.mergeAsChecklist(trip, db.attachments, body.principalId, body.absorbedIds, { fitDates: body.fitDates !== false, itemsOnly: body.itemsOnly === true })
          : CardMerge.mergeCards(trip, db.attachments, body.principalId, body.absorbedIds);
        if (!r.ok) return sendJson(res, 400, { ok: false, error: r.error });
        saveDb();
        return sendJson(res, 200, { ok: true, mergeId: r.mergeId, absorbed: r.absorbed, revision: trip.revision });
      }
      const r = CardMerge.unmergeCards(trip, db.attachments, unmergeCardsMatch[2], String(body.mergeId || ""));
      if (!r.ok) return sendJson(res, 400, { ok: false, error: r.error });
      saveDb();
      return sendJson(res, 200, { ok: true, restored: r.restored, revision: trip.revision });
    }

    // v197: juntar conteúdo em um projeto — importação do Trello (body.data) ou
    // unificação de projetos (body.sourceIds: os projetos de origem são absorvidos e excluídos)
    const absorbMatch = pathname.match(/^\/api\/trips\/([a-zA-Z0-9_]+)\/absorb$/);
    if (absorbMatch && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const trip = db.trips[absorbMatch[1]];
      if (!trip) return sendJson(res, 404, { ok: false, error: "Projeto não encontrado." });
      const access = getTripAccess(trip, auth.user);
      if (access !== "owner" && access !== "editor") return sendJson(res, 403, { ok: false, error: "Sem permissão para alterar este projeto." });
      const body = await readBody(req);
      const mode = getTripMode(trip);
      if (!trip.data || typeof trip.data !== "object") trip.data = { mode, activities: [] };
      const prevDataSnapshot = JSON.parse(JSON.stringify(trip.data));
      const totals = { added: 0, skipped: 0, columnsAdded: 0, labelsAdded: 0, projects: 0 };
      const addStats = s => Object.keys(s).forEach(k => { totals[k] = (totals[k] || 0) + (Number(s[k]) || 0); });
      if (Array.isArray(body.sourceIds) && body.sourceIds.length) {
        const ids = [...new Set(body.sourceIds.map(x => String(x || "")).filter(x => x && x !== trip.id))];
        if (!ids.length) return sendJson(res, 400, { ok: false, error: "Escolha ao menos um outro projeto." });
        const sources = [];
        for (const id of ids) {
          const src = db.trips[id];
          if (!src) return sendJson(res, 404, { ok: false, error: "Projeto de origem não encontrado." });
          if (getTripAccess(src, auth.user) !== "owner") return sendJson(res, 403, { ok: false, error: `Só quem criou o projeto "${src.name}" pode unificá-lo.` });
          if (getTripMode(src) !== mode) return sendJson(res, 400, { ok: false, error: "Só dá para unificar projetos do mesmo modo (Pessoal ou Profissional)." });
          sources.push(src);
        }
        // v218 (A-14): anexos que mudam de dono entram na cota de quem é dono do projeto de destino
        {
          const destOwner = db.users[trip.ownerId] || auth.user;
          let movingBytes = 0;
          for (const src of sources) {
            if (src.ownerId === trip.ownerId) continue;
            for (const att of Object.values(db.attachments || {})) {
              if (att && att.tripId === src.id) movingBytes += Number(att.size) || 0;
            }
          }
          const storeGate = movingBytes ? getBilling().checkStorage(destOwner, movingBytes) : null;
          if (storeGate) {
            if (destOwner.id !== auth.user.id) storeGate.body.paywall.ownerQuota = true;
            return sendJson(res, storeGate.status, storeGate.body);
          }
        }
        for (const src of sources) {
          addStats(ProjectMerge.mergeProjectData(trip.data, src.data || {}, { mode, sourceName: src.name, uid }));
          totals.projects++;
          for (const att of Object.values(db.attachments || {})) {
            if (att && att.tripId === src.id) att.tripId = trip.id;
          }
          // quem tinha acesso ao projeto de origem passa a ter no unificado
          const targetEmails = new Set((db.shares || []).filter(s => s.tripId === trip.id).map(s => String(s.targetEmail || "").toLowerCase()));
          const ownerEmail = String(db.users[trip.ownerId]?.email || "").toLowerCase();
          (db.shares || []).forEach(s => {
            if (s.tripId !== src.id) return;
            const em = String(s.targetEmail || "").toLowerCase();
            if (!em || targetEmails.has(em) || em === ownerEmail) return;
            s.tripId = trip.id;
            targetEmails.add(em);
          });
          executeTripDeletion(src.id);
        }
      } else if (body.data && typeof body.data === "object" && Array.isArray(body.data.activities)) {
        if (body.data.activities.length > 20000) return sendJson(res, 400, { ok: false, error: "Arquivo grande demais." });
        const dedupeKey = body.dedupeKey === "trelloId" ? "trelloId" : "";
        addStats(ProjectMerge.mergeProjectData(trip.data, body.data, { mode, dedupeKey, uid }));
      } else {
        return sendJson(res, 400, { ok: false, error: "Nada para juntar." });
      }
      if (typeof body.name === "string" && body.name.trim()) {
        trip.name = body.name.trim().slice(0, 160);
        trip.data.title = trip.name;
      }
      trip.data.mode = mode;
      canonicalizeTrip(trip);
      trip.revision = (trip.revision || 1) + 1;
      trip.updatedAt = Date.now();
      try { Enterprise.recordTripAudit(trip, prevDataSnapshot, auth.user); } catch {}
      saveDb();
      return sendJson(res, 200, { ok: true, tripId: trip.id, revision: trip.revision, stats: totals });
    }

    const attUploadMatch = pathname.match(/^\/api\/trips\/([a-zA-Z0-9_]+)\/attachments$/);
    if (attUploadMatch && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const trip = db.trips[attUploadMatch[1]];
      if (!trip) return sendJson(res, 404, { ok: false, error: "Viagem não encontrada." });
      const access = getTripAccess(trip, auth.user);
      if (access !== "owner" && access !== "editor") {
        return sendJson(res, 403, { ok: false, error: "Sem permissão para anexar arquivos." });
      }
      const body = await readBody(req);
      const rawB64 = String(body.base64Data || "").replace(/^data:[^;]+;base64,/, "");
      if (!rawB64) return sendJson(res, 400, { ok: false, error: "Arquivo vazio." });
      const buf = Buffer.from(rawB64, "base64");
      if (buf.length > 10 * 1024 * 1024) {
        return sendJson(res, 413, { ok: false, error: "Arquivo excede o limite de 10 MB deste envio; arquivos maiores sobem em partes." });
      }
      const storageOwner = db.users[trip.ownerId] || auth.user;
      // v180: limite por arquivo do plano do dono do projeto
      const fileGate = getBilling().checkFileSize(storageOwner, buf.length);
      if (fileGate) {
        if (storageOwner.id !== auth.user.id) fileGate.body.paywall.ownerQuota = true;
        return sendJson(res, fileGate.status, fileGate.body);
      }
      const storeGate = getBilling().checkStorage(storageOwner, buf.length);
      if (storeGate) {
        if (storageOwner.id !== auth.user.id) storeGate.body.paywall.ownerQuota = true;
        return sendJson(res, storeGate.status, storeGate.body);
      }
      const attId = uid("att_");
      const fileName = safeFileName(body.fileName);
      const mimeType = String(body.mimeType || "application/octet-stream").slice(0, 100);
      const { sha, deduped } = storeAttachmentBlob(buf);
      const meta = {
        id: attId,
        blob: sha,
        tripId: trip.id,
        activityId: String(body.activityId || ""),
        fileName,
        mimeType,
        size: buf.length,
        uploadedBy: auth.user.name,
        uploadedAt: Date.now()
      };
      db.attachments[attId] = meta;
      saveDb();
      return sendJson(res, 201, { ok: true, attachment: meta, deduped });
    }

    // C3: cópia física de um anexo com novo ID (usada ao duplicar cartões)
    const attCopyMatch = pathname.match(/^\/api\/attachments\/([a-zA-Z0-9_]+)\/copy$/);
    if (attCopyMatch && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const src = db.attachments[attCopyMatch[1]];
      if (!src) return sendJson(res, 404, { ok: false, error: "Anexo não encontrado." });
      if (!getTripAccess(db.trips[src.tripId], auth.user)) {
        return sendJson(res, 403, { ok: false, error: "Sem permissão no anexo de origem." });
      }
      const body = await readBody(req).catch(() => ({}));
      const targetTrip = db.trips[String(body.tripId || src.tripId)];
      const targetAccess = getTripAccess(targetTrip, auth.user);
      if (!targetTrip || (targetAccess !== "owner" && targetAccess !== "editor")) {
        return sendJson(res, 403, { ok: false, error: "Sem permissão no projeto de destino." });
      }
      const srcPath = attachmentFilePath(src);
      if (!srcPath || !fs.existsSync(srcPath)) return sendJson(res, 404, { ok: false, error: "Arquivo ausente no disco." });
      // v120: a cópia só cria um novo registro apontando para o mesmo arquivo (sem duplicar no disco).
      // Anexo antigo (sem hash) é migrado para o arquivo compartilhado nesta hora.
      if (!src.blob) {
        const legacyPath = srcPath;
        const { sha } = storeAttachmentBlob(fs.readFileSync(legacyPath));
        src.blob = sha;
        try { fs.unlinkSync(legacyPath); } catch {}
      }
      const newId = uid("att_");
      const meta = {
        ...src,
        id: newId,
        tripId: targetTrip.id,
        activityId: String(body.activityId || ""),
        uploadedBy: auth.user.name,
        uploadedAt: new Date().toISOString(),
        copiedFrom: src.id
      };
      db.attachments[newId] = meta;
      saveDb();
      return sendJson(res, 201, { ok: true, attachment: meta });
    }

    const attItemMatch = pathname.match(/^\/api\/attachments\/([a-zA-Z0-9_]+)$/);
    if (attItemMatch) {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const att = db.attachments[attItemMatch[1]];
      if (!att) return sendJson(res, 404, { ok: false, error: "Anexo não encontrado." });
      const trip = db.trips[att.tripId];
      const access = getTripAccess(trip, auth.user);
      // C6: somente o Super Admin pode abrir anexos de projetos aos quais não tem acesso
      const isAdminRead = req.method === "GET" && isSuperAdminEmail(auth.user.email);
      if (!access && !isAdminRead) return sendJson(res, 403, { ok: false, error: "Sem permissão." });

      if (req.method === "GET") {
        const filePath = attachmentFilePath(att);
        if (!filePath || !fs.existsSync(filePath)) {
          return sendJson(res, 404, { ok: false, error: "Arquivo ausente no disco." });
        }
        // C1: só tipos seguros abrem inline; HTML/SVG/XML/JS etc. são forçados a download opaco + sandbox CSP
        const safe = resolveSafeAttachmentServing(att.mimeType);
        const attHeaders = {
          "Content-Type": safe.contentType,
          "Content-Disposition": buildContentDisposition(safe.inline ? "inline" : "attachment", att.fileName),
          "Content-Length": fs.statSync(filePath).size,
          "X-Content-Type-Options": "nosniff",
          "X-Frame-Options": "SAMEORIGIN",
          "Cache-Control": "private, no-store"
        };
        // PDF precisa do visualizador nativo do navegador (incompatível com CSP sandbox); demais tipos ficam isolados
        if (safe.contentType !== "application/pdf") {
          attHeaders["Content-Security-Policy"] = "default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'; sandbox";
        }
        res.writeHead(200, attHeaders);
        return pipeFileSafe(filePath, res);
      }

      if (req.method === "PATCH") {
        if (access !== "owner" && access !== "editor") {
          return sendJson(res, 403, { ok: false, error: "Sem permissão para renomear." });
        }
        const body = await readBody(req);
        const rawName = String(body.fileName || "").trim();
        if (!rawName) return sendJson(res, 400, { ok: false, error: "Nome do arquivo inválido." });
        att.fileName = safeFileName(rawName);
        saveDb();
        return sendJson(res, 200, { ok: true, attachment: att });
      }

      if (req.method === "DELETE") {
        if (access !== "owner" && access !== "editor") {
          return sendJson(res, 403, { ok: false, error: "Sem permissão para excluir." });
        }
        // C3: se outro cartão (ex.: cópia duplicada antes da correção) ainda usa este arquivo, apenas desvincula
        const exceptCardId = String(url.searchParams.get("cardId") || "").trim();
        if (exceptCardId && isAttachmentReferencedElsewhere(att.id, { exceptCardId })) {
          return sendJson(res, 200, { ok: true, kept: true });
        }
        removeAttachmentFile(att);
        delete db.attachments[att.id];
        saveDb();
        return sendJson(res, 200, { ok: true });
      }
    }

    /* ---------- GEMINI AI (TRANSCRIÇÃO DE ÁUDIO + PLANEJAMENTO + IMPORTAR CALENDÁRIO POR IMAGEM) ---------- */
    if (pathname === "/api/ai/transcribe" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const creds = getEffectiveCredentials(auth.user);
      if (!creds.geminiKey) {
        return sendJson(res, 412, { ok: false, error: "GEMINI_NOT_CONFIGURED", message: "Configure sua Gemini API Key uma única vez na Central de Integrações." });
      }
      const body = await readBody(req);
      const audioPart = parseGeminiMediaPart(body.audio);
      if (!audioPart) {
        return sendJson(res, 400, { ok: false, error: "Áudio vazio ou inválido." });
      }
      const lang = resolveRequestLang(req, body, auth.user);
      const parts = [
        {
          text: `Transcreva com máxima fidelidade o áudio anexo (idioma principal esperado: ${lang}). Não invente absolutamente nada que não tenha sido falado no áudio.`
        },
        audioPart
      ];
      const sysTranscribe = `Você é um motor de transcrição exata de voz do aplicativo Ziza.
Ouça atentamente o áudio enviado e transcreva palavra por palavra tudo que foi falado pelo usuário (mantendo datas, horários, cidades, nomes próprios, clientes, valores e tarefas exatamente como ditos).
REGRAS INVIOLÁVEIS:
1. Se o áudio estiver mudo, apenas ruído estático, vazio ou completamente incompreensível, retorne audible=false, transcript="" e warning explicando no idioma do usuário (${lang}) que nenhuma fala compreensível foi captada no microfone.
2. NUNCA invente, complete ou adivinhe frases ou viagens/projetos que não estão claramente no áudio.
Retorne EXCLUSIVAMENTE JSON válido:
{
  "audible": true,
  "transcript": "Texto exato transcrito do que o usuário falou.",
  "warning": ""
}`;
      try {
        const out = await callGeminiJSON(creds.geminiKey, parts, withAiLanguageDirective(sysTranscribe, lang));
        const transcript = String(out?.transcript || "").trim();
        const audible = Boolean(out?.audible !== false && transcript.length > 0);
        const warning = String(out?.warning || (!audible ? "Áudio silencioso ou sem fala compreensível. Verifique o microfone e grave novamente." : "")).trim();
        return sendJson(res, 200, { ok: true, audible, transcript: audible ? transcript : "", warning });
      } catch (err) {
        return sendJson(res, 502, { ok: false, error: err.message || "Falha ao transcrever áudio com Gemini AI." });
      }
    }

    if (pathname === "/api/ai/import-calendar" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const creds = getEffectiveCredentials(auth.user);
      if (!creds.geminiKey) {
        return sendJson(res, 412, { ok: false, error: "GEMINI_NOT_CONFIGURED", message: "Configure sua Gemini API Key uma única vez na Central de Integrações." });
      }
      const body = await readBody(req);
      const mediaParts = Array.isArray(body.media)
        ? body.media.slice(0, 10).map(parseGeminiMediaPart).filter(Boolean)
        : [];
      if (!mediaParts.length) {
        return sendJson(res, 400, { ok: false, error: "Envie ao menos uma imagem ou PDF de calendário para analisar." });
      }
      const isPro = body.mode === "professional";
      const todayIso = String(body.baseDate || new Date().toISOString().slice(0, 10));
      const userHint = String(body.hint || "").trim();
      const parts = [
        {
          text: `Data de referência hoje: ${todayIso}. Modo atual do usuário: ${isPro ? "Profissional" : "Pessoal"}.${userHint ? ` Contexto informado pelo usuário: ${userHint}.` : ""} Analise TODAS as imagens/PDFs anexos (planilha Excel, calendário personalizado, agenda impressa, grade semanal/mensal, cronograma de trabalho/viagem) e extraia TODOS os eventos e datas visíveis com precisão absoluta.`
        },
        ...mediaParts
      ];
      const validTypes = isPro
        ? "Desenvolvimento | Reunião | Viagem | Recebimento | Despesa | Entrega | Marco | Proposta | Outro"
        : "Viagem | Voo | Trem | Ônibus | Navio | Hospedagem | Ingresso | Evento | Passeio | Restaurante | Período | Outro";
      const sysImportCal = `Você é o extrator visual de calendários do aplicativo Ziza.
O usuário enviou 1 ou mais imagens/PDFs contendo um calendário ou cronograma (ex.: planilha Excel, tabela de datas, calendário de parede/mensal, print de agenda, Trello, Notion, roteiro ou cronograma customizado).
Leia CADA linha, célula, coluna ou bloco de data nas imagens e extraia TODOS os eventos encontrados em ordem cronológica.
Regras:
1. Converta todas as datas identificadas para YYYY-MM-DD (se o ano não estiver explícito, infira o ano mais lógico em torno de ${todayIso} e avise em "warnings" se assumiu o ano).
2. Se um evento ocupar vários dias consecutivos (ex.: faixa/bloco em calendário ou início e fim na planilha), preencha start e end corretamente. Se for pontual no mesmo dia, end = start.
3. Use APENAS tipos válidos em "type": ${validTypes}.
4. Se houver horário explícito, preencha startTime / endTime em "HH:MM". Se houver valor monetário explícito, informe "finDirection" ("income" ou "expense") e "amount" numérico.
5. Nunca invente eventos que não existam nas imagens. Se algum trecho estiver ilegível, registre em "warnings".
Retorne EXCLUSIVAMENTE JSON válido:
{
  "suggestedName": "Nome sugerido para este calendário",
  "detectedPeriod": "Período detectado (ex: Março a Abril de 2027)",
  "summary": "Resumo claro do que foi encontrado nas imagens",
  "warnings": [],
  "events": [
    {
      "name": "Nome do evento/atividade",
      "start": "YYYY-MM-DD",
      "end": "YYYY-MM-DD",
      "startTime": "",
      "endTime": "",
      "type": "Outro",
      "location": "",
      "client": "",
      "finDirection": "none",
      "amount": 0,
      "notes": ""
    }
  ]
}`;
      try {
        const raw = await callGeminiJSON(creds.geminiKey, parts, withAiLanguageDirective(sysImportCal, resolveRequestLang(req, body, auth.user)));
        const isoRe = /^\d{4}-\d{2}-\d{2}$/;
        const rawEvents = Array.isArray(raw?.events) ? raw.events : [];
        const events = rawEvents
          .filter(ev => ev && (ev.name || ev.start))
          .map(ev => {
            const start = isoRe.test(String(ev.start || "").trim()) ? String(ev.start).trim() : todayIso;
            const endRaw = isoRe.test(String(ev.end || "").trim()) ? String(ev.end).trim() : start;
            const end = endRaw < start ? start : endRaw;
            return {
              name: String(ev.name || "Evento importado").trim().slice(0, 140),
              start,
              end,
              startTime: /^\d{2}:\d{2}/.test(String(ev.startTime || "")) ? String(ev.startTime).slice(0, 5) : "",
              endTime: /^\d{2}:\d{2}/.test(String(ev.endTime || "")) ? String(ev.endTime).slice(0, 5) : "",
              type: String(ev.type || "Outro").trim(),
              location: String(ev.location || "").trim().slice(0, 160),
              client: String(ev.client || "").trim().slice(0, 120),
              finDirection: ["income", "expense", "none"].includes(ev.finDirection) ? ev.finDirection : "none",
              amount: Math.max(0, Number(ev.amount) || 0),
              notes: String(ev.notes || "").trim().slice(0, 500)
            };
          })
          .sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
        return sendJson(res, 200, {
          ok: true,
          result: {
            suggestedName: String(raw?.suggestedName || "Calendário Importado").trim().slice(0, 90),
            detectedPeriod: String(raw?.detectedPeriod || "").trim().slice(0, 120),
            summary: String(raw?.summary || `${events.length} evento(s) identificado(s).`).trim().slice(0, 320),
            warnings: Array.isArray(raw?.warnings) ? raw.warnings.map(w => String(w || "").trim()).filter(Boolean).slice(0, 8) : [],
            events
          }
        });
      } catch (err) {
        return sendJson(res, 502, { ok: false, error: err.message || "Falha ao analisar imagens do calendário com IA." });
      }
    }

    if (pathname === "/api/ai/plan-trip" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const creds = getEffectiveCredentials(auth.user);
      if (!creds.geminiKey) {
        return sendJson(res, 412, { ok: false, error: "GEMINI_NOT_CONFIGURED", message: "Configure sua Gemini API Key uma única vez na Central de Integrações." });
      }
      const body = await readBody(req);
      const isPro = body.mode === "professional";
      const todayIso = String(body.baseDate || new Date().toISOString().slice(0, 10));
      const userPrompt = String(body.prompt || "").trim();
      const parts = [{
        text: `Data de referência hoje: ${todayIso}.
Instruções e/ou transcrição fiel do usuário: ${userPrompt || (isPro ? "Analise rigorosamente os áudios e imagens anexos para estruturar o projeto solicitado." : "Analise rigorosamente os áudios e imagens anexos para criar o planejamento solicitado.")}
REGRA CRÍTICA: Siga EXCLUSIVAMENTE o que o usuário pediu no texto e nos áudios/imagens anexos. NUNCA invente destinos, empresas, valores ou datas aleatórias sem base nas entradas fornecidas.`
      }];
      if (Array.isArray(body.media)) {
        body.media.slice(0, 10).forEach(m => {
          const p = parseGeminiMediaPart(m);
          if (p) parts.push(p);
        });
      }
      const sysPrompt = isPro
        ? `Você é o arquiteto executivo de projetos do aplicativo Ziza (Modo Profissional).
Analise TODOS os áudios, imagens (propostas, contratos, notas fiscais, pautas de reunião, passagens corporativas) e textos enviados pelo usuário.
Baseie-se ESTRITAMENTE nas solicitações reais do usuário (sem inventar projetos genéricos ou dados aleatórios não solicitados).
Retorne EXCLUSIVAMENTE um JSON válido com esta estrutura exata:
{
  "tripName": "Nome claro do projeto ou agenda profissional (ex: Lançamento App Mobile Q4)",
  "mode": "professional",
  "params": {
    "revenueTarget": 0,
    "costBudget": 0,
    "taxRatePct": 0
  },
  "activities": [
    {
      "type": "Desenvolvimento | Reunião | Viagem | Recebimento | Despesa | Entrega | Marco | Proposta | Outro",
      "columnId": "backlog | todo | doing | review | done",
      "name": "Título curto e objetivo do cartão",
      "start": "YYYY-MM-DD",
      "end": "YYYY-MM-DD",
      "startTime": "HH:MM (opcional)",
      "endTime": "HH:MM (opcional)",
      "priority": "Crítica | Alta | Média | Baixa",
      "progress": 0,
      "client": "Cliente ou stakeholder",
      "assignee": "Responsável",
      "location": "Local, sala ou link de reunião",
      "finDirection": "income | expense | none",
      "amount": 0,
      "finStatus": "Previsto | Liquidado",
      "subtasks": [{ "text": "Subtarefa objetiva", "done": false }],
      "notes": "Escopo, entregáveis e observações relevantes"
    }
  ],
  "checklist": [
    { "cat": "Escopo | Financeiro | Operacional | Entrega | Viagem", "item": "Tarefa importante", "prio": "Alta | Média | Baixa", "notes": "" }
  ]
}
Regras: Converta datas relativas usando ${todayIso} no formato YYYY-MM-DD. Se o item for um recebimento/faturamento use type="Recebimento" e finDirection="income". Se for despesa/pagamento/passagem use finDirection="expense".`
        : `Você é o planejador especialista do aplicativo Ziza.
Analise TODOS os áudios, imagens (passagens aéreas, cruzeiros/navios, ingressos, reservas de hotel, documento CRLV de carro) e textos enviados pelo usuário.
Baseie-se ESTRITAMENTE nas solicitações reais do usuário — NUNCA crie uma viagem aleatória diferente do que o usuário ditou/escreveu ou anexou.
Retorne EXCLUSIVAMENTE um JSON válido com esta estrutura exata:
{
  "tripName": "Nome claro do planejamento/viagem baseado exclusivamente no pedido",
  "vehicle": {
    "name": "Modelo completo do carro se identificado ou padrão",
    "powertrain": "PHEV | HEV | COMBUSTION | BEV",
    "evRange": 0,
    "hevKmL": 14,
    "bevKwhPer100": 18,
    "tank": 55,
    "battery": 0,
    "kwhPerCharge": 0
  },
  "params": {
    "travelers": 2,
    "lodgingPerNight": 0,
    "dailyFoodPerPerson": 0
  },
  "activities": [
    {
      "type": "Viagem | Voo | Trem | Ônibus | Navio | Hospedagem | Ingresso | Evento | Passeio | Restaurante | Período | Outro",
      "name": "Nome curto da atividade",
      "start": "YYYY-MM-DD",
      "end": "YYYY-MM-DD",
      "startTime": "HH:MM (se houver horário)",
      "from": "Cidade/Aeroporto/Estação/Porto origem (se Viagem, Voo, Trem, Ônibus ou Navio)",
      "to": "Cidade/Aeroporto/Estação/Porto destino (se Viagem, Voo, Trem, Ônibus ou Navio)",
      "airline": "Companhia aérea / Navio / Empresa + nº voo ou linha se houver",
      "km": 0,
      "drive": 0,
      "toll": 0,
      "extraCost": 0,
      "bookingRef": "Código localizador/cabine/voucher se houver",
      "qrPayload": "Conteúdo exato do QR Code / código de barras / BCBP se legível na imagem, senão vazio",
      "qrFormat": "qr_code | aztec | pdf417 | code_128 | ",
      "notes": "Detalhes úteis (horários, assento, portão, cabine, endereço, dicas)"
    }
  ],
  "checklist": [
    { "cat": "Categoria", "item": "Tarefa importante", "prio": "Alta | Média | Baixa", "notes": "" }
  ]
}
Regras: "drive" é em MINUTOS de direção (somente para type="Viagem"). Converta datas relativas usando ${todayIso} no formato YYYY-MM-DD. Se extrair passagens aéreas, marítimas, ingressos ou hotéis das imagens, identifique o type exato, preencha valores em extraCost, localizadores em bookingRef, qrPayload (se legível) e todas as datas.`;

      try {
        const plan = await callGeminiJSON(creds.geminiKey, parts, withAiLanguageDirective(sysPrompt, resolveRequestLang(req, body, auth.user)));
        return sendJson(res, 200, { ok: true, plan });
      } catch (err) {
        return sendJson(res, 502, { ok: false, error: err.message || "Falha ao consultar Gemini AI." });
      }
    }

    if (pathname === "/api/ai/vehicle-specs" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const creds = getEffectiveCredentials(auth.user);
      if (!creds.geminiKey) {
        return sendJson(res, 412, { ok: false, error: "GEMINI_NOT_CONFIGURED", message: "Configure sua Gemini API Key para consultar modelos fora do catálogo local." });
      }
      const body = await readBody(req);
      const modelName = String(body.modelName || "").trim();
      if (!modelName) return sendJson(res, 400, { ok: false, error: "Informe o modelo do veículo." });
      try {
        const aiLang = resolveRequestLang(req, body, auth.user);
        const vehicle = await callGeminiJSON(
          creds.geminiKey,
          [{ text: `Retorne as especificações técnicas reais para viagens rodoviárias do veículo: "${modelName}".` }],
          withAiLanguageDirective(`Retorne JSON exato:
{
  "name": "Nome oficial formatado do veículo",
  "powertrain": "PHEV | HEV | COMBUSTION | BEV",
  "evRange": número em km de autonomia elétrica real (0 se não for BEV nem PHEV),
  "hevKmL": consumo rodoviário em km/L na gasolina (0 se 100% BEV),
  "bevKwhPer100": consumo elétrico em kWh/100km (ex: 17),
  "tank": litros do tanque de combustível (0 se BEV),
  "battery": kWh nominais da bateria (0 se combustão pura),
  "kwhPerCharge": kWh úteis por recarga ~80% da bateria (0 se não plug-in)
}`, aiLang)
        );
        return sendJson(res, 200, { ok: true, vehicle });
      } catch (err) {
        return sendJson(res, 502, { ok: false, error: err.message || "Erro na consulta do veículo." });
      }
    }

    if (pathname === "/api/ai/analyze-activity" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const creds = getEffectiveCredentials(auth.user);
      if (!creds.geminiKey) {
        return sendJson(res, 412, { ok: false, error: "GEMINI_NOT_CONFIGURED", message: "Configure sua Gemini API Key na Central de Integrações." });
      }
      const body = await readBody(req);
      const todayIso = String(body.baseDate || new Date().toISOString().slice(0, 10));
      const detectedBarcode = (body.detectedBarcode && body.detectedBarcode.rawValue)
        ? {
            rawValue: String(body.detectedBarcode.rawValue).slice(0, 1200),
            format: String(body.detectedBarcode.format || "qr_code").slice(0, 40)
          }
        : null;
      const barcodeHint = detectedBarcode
        ? `\nCódigo de barras/QR detectado no bilhete (${detectedBarcode.format}): ${detectedBarcode.rawValue}`
        : "";
      const isPro = body.mode === "professional";
      const parts = [{ text: `Data de referência hoje: ${todayIso}. Extraia todos os dados completos ${isPro ? "do cartão profissional (tarefa, desenvolvimento, reunião, viagem corporativa, recebimento, despesa, entrega ou marco)" : "de atividade/passagem/bilhete/reserva/viagem"} desta entrada (imagem, áudio, PDF ou texto): ${String(body.prompt || "").trim()}${barcodeHint}` }];
      if (Array.isArray(body.media)) {
        body.media.slice(0, 4).forEach(m => {
          const p = parseGeminiMediaPart(m);
          if (p) parts.push(p);
        });
      }
      try {
        const sysAnalyze = isPro
          ? `Você é especialista em produtividade executiva e extração de dados para o Ziza (Modo Profissional).
Analise áudios, textos, prints de contratos, notas fiscais, convites de reunião e passagens corporativas. Converta datas relativas usando ${todayIso} para YYYY-MM-DD e retorne JSON:
{
  "type": "Desenvolvimento | Reunião | Viagem | Recebimento | Despesa | Entrega | Marco | Proposta | Outro",
  "columnId": "backlog | todo | doing | review | done",
  "name": "Título curto e claro do cartão",
  "start": "YYYY-MM-DD",
  "end": "YYYY-MM-DD",
  "startTime": "HH:MM",
  "endTime": "HH:MM",
  "priority": "Crítica | Alta | Média | Baixa",
  "progress": 0,
  "client": "Cliente ou empresa",
  "assignee": "Responsável",
  "location": "Local, sala ou link da reunião",
  "finDirection": "income | expense | none",
  "amount": 0,
  "finStatus": "Previsto | Liquidado",
  "subtasks": [{ "text": "Subtarefa", "done": false }],
  "notes": "Detalhes, pauta ou escopo"
}`
          : `Você é especialista em leitura de áudios falados, textos, tickets aéreos, cartões de embarque, reservas de navio/cruzeiro, trem, ônibus, hotéis e ingressos para o Ziza.
Interprete automaticamente o meio de transporte ou tipo da atividade ("Voo" para passagem aérea/embarque, "Navio" para cruzeiro/balsa/barco, "Trem", "Ônibus", "Viagem", "Hospedagem", "Ingresso", "Evento", etc.), converta datas relativas usando ${todayIso} para YYYY-MM-DD, e preencha TODOS os campos identificados em JSON:
{
  "type": "Viagem | Voo | Trem | Ônibus | Navio | Hospedagem | Ingresso | Evento | Passeio | Restaurante | Período | Outro",
  "name": "Título curto e claro (ex: Voo LATAM BSB-GRU ou Cruzeiro MSC Santos-Ilhabela)",
  "start": "YYYY-MM-DD (data da saída / início)",
  "end": "YYYY-MM-DD (data da chegada / fim — igual a start salvo se chegar/terminar em outro dia)",
  "startTime": "HH:MM (horário de saída/embarque se houver)",
  "from": "Aeroporto/Porto/Estação/Cidade de origem (se Viagem, Voo, Trem, Ônibus ou Navio)",
  "to": "Aeroporto/Porto/Estação/Cidade de destino (se Viagem, Voo, Trem, Ônibus ou Navio)",
  "airline": "Companhia aérea + nº do voo, navio/companhia ou viação se houver",
  "km": 0,
  "drive": 0,
  "extraCost": 0,
  "tickets": [{ "label": "Descrição tarifa/ingresso se detalhado", "qty": 1, "unitPrice": 0 }],
  "bookingRef": "Código localizador / PNR / cabine / número do ticket",
  "qrPayload": "Texto completo legível do QR Code / Aztec / PDF417 / código de barras do ticket se houver, senão vazio",
  "qrFormat": "qr_code | aztec | pdf417 | code_128 | ",
  "notes": "Horários, terminal/portão, assento, cabine, franquia de bagagem, endereço ou detalhes importantes"
}`;
        const activity = await callGeminiJSON(creds.geminiKey, parts, withAiLanguageDirective(sysAnalyze, resolveRequestLang(req, body, auth.user)));
        if (detectedBarcode && activity && typeof activity === "object") {
          if (!activity.qrPayload) activity.qrPayload = detectedBarcode.rawValue;
          if (!activity.qrFormat) activity.qrFormat = detectedBarcode.format;
        }
        return sendJson(res, 200, { ok: true, activity });
      } catch (err) {
        return sendJson(res, 502, { ok: false, error: err.message || "Erro ao analisar atividade com IA." });
      }
    }

    /* ---------- IA MULTI-BILHETES DE VIAGEM (EXTRATOR INCREMENTAL DE TRECHOS) ---------- */
    if (pathname === "/api/ai/analyze-tickets" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const creds = getEffectiveCredentials(auth.user);
      if (!creds.geminiKey) {
        return sendJson(res, 412, { ok: false, error: "GEMINI_NOT_CONFIGURED", message: "Configure sua Gemini API Key na Central de Integrações ou Parâmetros." });
      }
      const body = await readBody(req);
      const todayIso = String(body.baseDate || new Date().toISOString().slice(0, 10));
      const mediaList = Array.isArray(body.media) ? body.media.slice(0, 8) : [];
      if (!mediaList.length) {
        return sendJson(res, 400, { ok: false, error: "Envie ao menos 1 bilhete (PDF ou imagem) para leitura por IA." });
      }
      const fileNames = Array.isArray(body.fileNames) ? body.fileNames.slice(0, 8).map(n => String(n || "")) : [];
      const existingCtx = body.existingContext && typeof body.existingContext === "object" ? body.existingContext : {};
      const existingSummary = Array.isArray(existingCtx.segments) && existingCtx.segments.length
        ? `\nCONTEXTO JÁ REGISTRADO NO CARTÃO (NÃO repita estes trechos na saída, extraia APENAS os novos arquivos enviados e use o contexto apenas para diferenciar se o novo arquivo é Ida, Conexão ou Volta):\n${JSON.stringify(existingCtx.segments.slice(0, 12))}`
        : "";
      const eventCtx = (existingCtx.eventStart || existingCtx.eventEnd || existingCtx.location)
        ? `\nDados do evento vinculado: Início=${existingCtx.eventStart || "?"}, Fim=${existingCtx.eventEnd || "?"}, Destino/Local=${existingCtx.location || "?"}.`
        : "";
      const fileIdxHint = fileNames.length
        ? `\nArquivos enviados nesta chamada (use fileIndex 0..${fileNames.length - 1}): ${fileNames.map((n, i) => `[${i}] ${n}`).join(", ")}`
        : "";
      const parts = [{
        text: `Data de referência hoje: ${todayIso}. Analise TODOS os bilhetes/passagens/cartões de embarque anexados nesta chamada.${eventCtx}${fileIdxHint}${existingSummary}`
      }];
      mediaList.forEach(m => {
        const p = parseGeminiMediaPart(m);
        if (p) parts.push(p);
      });

      const sysTickets = `Você é um especialista em leitura de passagens aéreas, rodoviárias, ferroviárias e cartões de embarque (PDFs e imagens) para o Ziza.
Você pode receber 1 ou vários bilhetes simultaneamente (ida, conexões e volta).
Analise CADA arquivo enviado e retorne EXCLUSIVAMENTE um JSON válido neste formato exato:
{
  "transport": "Avião | Ônibus | Carro | Outro",
  "costAmount": 0,
  "notes": "Informações úteis novas (bagagem, portão, terminal, política, companhia)",
  "ticketClassifications": [
    {
      "fileIndex": 0,
      "legType": "ida | conexao_ida | volta | conexao_volta | outro",
      "label": "Resumo curto ex: Ida BSB → GRU"
    }
  ],
  "segments": [
    {
      "fileIndex": 0,
      "legType": "ida | conexao_ida | volta | conexao_volta | outro",
      "transport": "Avião | Ônibus | Carro | Outro",
      "origin": "Código IATA e/ou cidade de origem (ex: BSB - Brasília)",
      "destination": "Código IATA e/ou cidade de destino (ex: GRU - São Paulo)",
      "departAt": "YYYY-MM-DDTHH:MM",
      "arriveAt": "YYYY-MM-DDTHH:MM",
      "carrier": "Nome da companhia (ex: LATAM, GOL, Azul, Viação Cometa)",
      "flightNumber": "Número do voo ou linha (ex: LA3210, G31405)",
      "locator": "Código localizador / PNR (ex: X9K4LP)",
      "seat": "Assento (ex: 12A)",
      "terminal": "Terminal se constar",
      "gate": "Portão se constar",
      "passengerName": "Nome do passageiro se constar",
      "barcodeValue": "Texto completo do QR Code/Aztec/PDF417/código de barras se legível, senão vazio",
      "barcodeType": "QR_CODE | AZTEC | PDF_417 | CODE_128",
      "notes": "Detalhes extras do trecho"
    }
  ]
}
Regras importantes:
- Se um único arquivo PDF contiver múltiplos trechos (ex: ida + conexão, ou ida + volta), retorne todos os trechos encontrados em "segments" em ordem cronológica, classificando cada um corretamente como "ida", "conexao_ida", "volta" ou "conexao_volta".
- Use o destino/datas do evento e o contexto já registrado para classificar com precisão se o bilhete é de IDA ou VOLTA.
- Nunca invente horários ou valores se não constarem no bilhete (deixe string vazia "" ou 0).`;
      try {
        const result = await callGeminiJSON(creds.geminiKey, parts, withAiLanguageDirective(sysTickets, resolveRequestLang(req, body, auth.user)));
        return sendJson(res, 200, { ok: true, result: result || {} });
      } catch (err) {
        return sendJson(res, 502, { ok: false, error: err.message || "Erro ao analisar bilhetes com IA." });
      }
    }

    /* ---------- IA: LER ANEXOS DO CARTÃO E GERAR RESUMO PARA DESCRIÇÃO ---------- */
    if (pathname === "/api/ai/summarize-attachments" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const creds = getEffectiveCredentials(auth.user);
      if (!creds.geminiKey) {
        return sendJson(res, 412, { ok: false, error: "GEMINI_NOT_CONFIGURED", message: "Configure sua Gemini API Key em Parâmetros ou no seu Perfil para ler anexos com IA." });
      }
      const body = await readBody(req);
      const cardTitle = String(body.cardTitle || "").trim();
      const rawAtts = Array.isArray(body.attachments) ? body.attachments.slice(0, 12) : [];
      if (!rawAtts.length) {
        return sendJson(res, 400, { ok: false, error: "Nenhum anexo informado para leitura." });
      }

      // v219 (A-19): leitor OOXML único pelo Central Directory (server/ooxml.js)
      const extractOoxmlText = buf => OoxmlReader.extractOoxmlText(buf, { maxChars: 28000, maxXmlEntries: 40 });
      const SUMMARIZE_MAX_FILE_BYTES = 40 * 1024 * 1024;

      const parts = [];
      let totalInlineBytes = 0;
      const MAX_INLINE_BYTES = 14 * 1024 * 1024;
      const uploadsBase = path.resolve(UPLOADS_DIR) + path.sep;
      const readList = [];

      parts.push({
        text: `Cartão: ${cardTitle || "(sem título)"}\nAnalise cuidadosamente todos os anexos fornecidos abaixo e gere um resumo completo, claro, objetivo e bem estruturado em português para ser inserido na Descrição do cartão.`
      });

      for (const item of rawAtts) {
        if (!item || typeof item !== "object") continue;
        const fName = String(item.fileName || item.url || "Anexo").trim();
        if (item.isLink) {
          parts.push({ text: `[Link anexado] ${fName}: ${String(item.url || "")}` });
          readList.push(fName);
          continue;
        }
        let buf = null;
        let mime = String(item.mimeType || "").toLowerCase();
        if (item.id && db.attachments[item.id]) {
          const attMeta = db.attachments[item.id];
          const trip = db.trips[attMeta.tripId];
          const access = getTripAccess(trip, auth.user);
          if (access || isSuperAdminEmail(auth.user.email)) {
            const filePath = attachmentFilePath(attMeta);
            if (filePath && filePath.startsWith(uploadsBase) && fs.existsSync(filePath)) {
              // v219 (A-16): confere o tamanho antes de carregar na memória
              const st = await fs.promises.stat(filePath).catch(() => null);
              if (!st || st.size > SUMMARIZE_MAX_FILE_BYTES) {
                parts.push({ text: `[Arquivo anexo grande demais para leitura direta: ${fName}]` });
                continue;
              }
              buf = await fs.promises.readFile(filePath);
              mime = String(attMeta.mimeType || mime || "").toLowerCase();
            }
          }
        } else if (typeof item.dataUrl === "string" && item.dataUrl.includes("base64,")) {
          const m = item.dataUrl.match(/^data:([^;]+);base64,(.*)$/);
          if (m) {
            mime = (m[1] || mime || "").toLowerCase();
            buf = Buffer.from(m[2], "base64");
          }
        }
        if (!buf || !buf.length) {
          parts.push({ text: `[Anexo listado sem conteúdo binário disponível]: ${fName}` });
          continue;
        }
        const ext = (fName.split(".").pop() || "").toLowerCase();
        const isInlineSupported =
          mime.startsWith("image/") ||
          mime === "application/pdf" ||
          mime.startsWith("audio/") ||
          ["pdf", "png", "jpg", "jpeg", "webp", "gif", "mp3", "wav", "ogg", "m4a"].includes(ext);

        if (isInlineSupported) {
          if (!mime || mime === "application/octet-stream") {
            if (ext === "pdf") mime = "application/pdf";
            else if (["jpg", "jpeg"].includes(ext)) mime = "image/jpeg";
            else if (ext === "png") mime = "image/png";
            else if (ext === "webp") mime = "image/webp";
            else if (ext === "gif") mime = "image/gif";
            else mime = "application/pdf";
          }
          if (totalInlineBytes + buf.length <= MAX_INLINE_BYTES) {
            totalInlineBytes += buf.length;
            parts.push({ text: `[Arquivo anexo: ${fName}]` });
            parts.push({ inlineData: { mimeType: mime, data: buf.toString("base64") } });
            readList.push(fName);
          } else {
            parts.push({ text: `[Arquivo anexo excedeu limite de tamanho para leitura direta: ${fName}]` });
          }
        } else if (["docx", "pptx", "xlsx"].includes(ext) || /officedocument/i.test(mime)) {
          const extracted = extractOoxmlText(buf);
          if (extracted) {
            parts.push({ text: `[Conteúdo extraído do documento "${fName}"]:\n${extracted}` });
            readList.push(fName);
          } else {
            parts.push({ text: `[Documento Office anexado "${fName}" (${buf.length} bytes) — sem texto extraível.]` });
          }
        } else if (mime.startsWith("text/") || ["txt", "md", "csv", "json", "xml", "html", "log", "ics", "yml", "yaml"].includes(ext)) {
          const txt = buf.toString("utf8").slice(0, 28000);
          parts.push({ text: `[Conteúdo do arquivo texto "${fName}"]:\n${txt}` });
          readList.push(fName);
        } else {
          parts.push({ text: `[Anexo "${fName}" (${mime || ext || "binário"}, ${buf.length} bytes)]` });
        }
      }

      if (!readList.length) {
        return sendJson(res, 400, { ok: false, error: "Não foi possível ler o conteúdo dos anexos informados (formato não suportado ou arquivo indisponível)." });
      }

      const sysPrompt = `Você é um analista executivo sênior. Leia o conteúdo dos anexos fornecidos e produza um resumo completo, claro e bem estruturado em português do Brasil para a Descrição de um cartão de projeto/tarefa.
Regras:
- Organize com títulos curtos em texto simples e marcadores ("•"), sem usar tags HTML nem blocos markdown excessivos.
- Destaque objetivo/assunto principal, pontos-chave, datas/prazos, valores financeiros, partes envolvidas, localizadores/códigos e ações/pendências relevantes se existirem nos documentos.
- Se houver múltiplos anexos, sintetize de forma integrada ou por documento de maneira limpa e fácil de ler.
Retorne EXCLUSIVAMENTE um JSON válido no formato:
{
  "summary": "Texto estruturado do resumo completo aqui"
}`;
      try {
        const result = await callGeminiJSON(creds.geminiKey, parts, withAiLanguageDirective(sysPrompt, resolveRequestLang(req, body, auth.user)));
        const summary = String(result?.summary || "").trim();
        if (!summary) return sendJson(res, 502, { ok: false, error: "A IA não retornou um resumo válido." });
        return sendJson(res, 200, { ok: true, summary, filesRead: readList });
      } catch (err) {
        return sendJson(res, 502, { ok: false, error: err.message || "Falha ao ler anexos com Gemini." });
      }
    }

    /* ---------- IA: MELHORAR ATA DE REUNIÃO & GERAR APRESENTAÇÃO CLEAN ---------- */
    /* v174: melhora o texto ditado num campo do cartão (texto simples entra, texto simples sai) */
    if (pathname === "/api/ai/improve-text" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const creds = getEffectiveCredentials(auth.user);
      if (!creds.geminiKey) {
        return sendJson(res, 412, { ok: false, error: "GEMINI_NOT_CONFIGURED", message: "Configure sua Gemini API Key em Parâmetros ou na Central de Integrações para melhorar textos com IA." });
      }
      const body = await readBody(req);
      const textIn = String(body.text || "").trim().slice(0, 8000);
      if (!textIn) return sendJson(res, 400, { ok: false, error: "Nada para melhorar." });
      const isTitle = String(body.field || "") === "title";
      const fieldLabel = String(body.fieldLabel || "").slice(0, 80);
      const sysPrompt = `Você revisa textos DITADOS por voz para um campo de um cartão de planejamento${fieldLabel ? ` (campo: ${fieldLabel})` : ""}.
Corrija pontuação, maiúsculas, ortografia e concordância; tire vícios de fala (né, tipo, é…, então assim), repetições e hesitações; deixe claro e profissional.
NUNCA invente fatos, nomes, datas ou números, e não acrescente nada que não foi dito. Mantenha o idioma do texto.
${isTitle ? "É um TÍTULO: uma única linha curta e objetiva (até 120 caracteres), sem ponto final." : "Mantenha a ordem das ideias; use parágrafos curtos ou itens com '• ' quando houver uma lista falada."}
Retorne EXCLUSIVAMENTE um JSON válido: { "text": "texto revisado, sem HTML nem markdown" }`;
      try {
        const result = await callGeminiJSON(creds.geminiKey, [{ text: `Texto ditado:\n${textIn}` }], withAiLanguageDirective(sysPrompt, resolveRequestLang(req, body, auth.user)));
        let out = String(result?.text || "").replace(/<[^>]*>/g, "").trim();
        if (isTitle) out = out.split(/\n+/)[0].replace(/\.\s*$/, "").slice(0, 160);
        if (!out) return sendJson(res, 502, { ok: false, error: "A IA não devolveu o texto." });
        return sendJson(res, 200, { ok: true, text: out.slice(0, 12000) });
      } catch (err) {
        return sendJson(res, 502, { ok: false, error: err.message || "Falha ao melhorar o texto com IA." });
      }
    }

    if (pathname === "/api/ai/improve-minutes" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const creds = getEffectiveCredentials(auth.user);
      if (!creds.geminiKey) {
        return sendJson(res, 412, { ok: false, error: "GEMINI_NOT_CONFIGURED", message: "Configure sua Gemini API Key em Parâmetros ou na Central de Integrações para melhorar textos com IA." });
      }
      const body = await readBody(req);
      const style = ["clarity", "executive", "bullets"].includes(body.style) ? body.style : "executive";
      const htmlIn = String(body.html || "").slice(0, 60000);
      const plainIn = String(body.plainText || "").slice(0, 40000);
      if (!plainIn.trim() && !htmlIn.trim()) {
        return sendJson(res, 400, { ok: false, error: "Escreva algum conteúdo na ata antes de melhorar com IA." });
      }
      const stylePrompt = style === "clarity"
        ? "Melhore clareza, ortografia, fluidez e tom profissional em português, MANTENDO a estrutura, seções, tabelas e todos os fatos originais."
        : (style === "bullets"
          ? "Resuma e organize o conteúdo em tópicos objetivos, curtos e diretos (<ul><li>), destacando decisões, responsáveis e prazos."
          : "Formate como uma Ata Executiva Profissional completa em português, estruturada em seções claras com <h2>: Pauta, Principais Discussões, Decisões / Deliberações e Próximos Passos / Ações (com responsáveis e prazos quando mencionados).");
      const sysPrompt = `Você é um redator executivo sênior. ${stylePrompt}
Retorne EXCLUSIVAMENTE um JSON válido no formato:
{
  "html": "HTML semântico limpo usando apenas <h2>, <h3>, <p>, <ul>, <ol>, <li>, <strong>, <em>, <u>, <blockquote>, <table>, <thead>, <tbody>, <tr>, <th>, <td>, <hr> (NUNCA use <script>, <style> ou classes inventadas).",
  "summary": "Resumo em 1 frase do que foi melhorado."
}`;
      try {
        const result = await callGeminiJSON(creds.geminiKey, [{
          text: `Cartão: ${String(body.cardName || "")}\nTítulo da Ata: ${String(body.title || "")}\n\nConteúdo atual:\n${plainIn || htmlIn}`
        }], withAiLanguageDirective(sysPrompt, resolveRequestLang(req, body, auth.user)));
        return sendJson(res, 200, { ok: true, html: String(result?.html || htmlIn), summary: String(result?.summary || "Texto aprimorado com IA.") });
      } catch (err) {
        return sendJson(res, 502, { ok: false, error: err.message || "Falha ao melhorar ata com IA." });
      }
    }

    if (pathname === "/api/ai/audio-to-minutes" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const creds = getEffectiveCredentials(auth.user);
      if (!creds.geminiKey) {
        return sendJson(res, 412, { ok: false, error: "GEMINI_NOT_CONFIGURED", message: "Configure sua Gemini API Key em Parâmetros ou na Central de Integrações para gerar Atas por Áudio com IA." });
      }
      const body = await readBody(req);
      let audioPart = body.uploadId ? null : parseGeminiMediaPart(body.audio || body);
      // v179: áudio grande enviado antes em partes (/api/media-uploads)
      const mediaUp = body.uploadId ? getMediaUpload(body.uploadId, auth.user.id) : null;
      if (body.uploadId && (!mediaUp || mediaUp.received !== mediaUp.size)) {
        return sendJson(res, 400, { ok: false, error: "UPLOAD_INCOMPLETE", message: "O áudio não chegou inteiro ao servidor. Tente de novo." });
      }
      // v202: documentos (PowerPoint, PDF, Word, Excel, TXT, anotações, imagens) também viram ata
      const docSrc = Array.isArray(body.sources) && body.sources.length
        ? Bizagi.buildSourceParts(body.sources, { maxText: 400000, maxSources: 12 })
        : null;
      const hasDocs = Boolean(docSrc && docSrc.parts.length);
      if (docSrc && !hasDocs && !audioPart && !mediaUp) {
        return sendJson(res, 400, { ok: false, error: "UNREADABLE_SOURCES", message: `Não foi possível ler: ${docSrc.skipped.join(", ") || "os arquivos enviados"}. Use PDF, Word (.docx), PowerPoint (.pptx), Excel (.xlsx), TXT ou imagem.` });
      }
      if (!audioPart && !mediaUp && !hasDocs) {
        return sendJson(res, 400, { ok: false, error: "Áudio da gravação não enviado ou inválido." });
      }
      const cardName = String(body.cardName || "").trim();
      const curTitle = String(body.title || "").trim();
      const meetingDate = String(body.meetingDate || "").trim();
      const participants = Array.isArray(body.participants) ? body.participants.filter(Boolean).join(", ") : "";
      // v156: anotações feitas na Agenda durante a gravação (guiam prioridades e nomes)
      const userNotes = String(body.notes || "").trim().slice(0, 6000);

      // v181: nível de detalhe da ata — reduzida, média (o padrão de antes) ou super completa
      const detail = ["summary", "standard", "complete"].includes(body.detail) ? body.detail : "standard";
      const durationMin = Math.max(0, Math.min(24 * 60, Math.round((Number(body.durationSec) || 0) / 60)));
      const ctxLines = [
        cardName ? `Cartão/Projeto: ${cardName}` : "",
        curTitle ? `Título atual: ${curTitle}` : "",
        meetingDate ? `Data/Hora: ${meetingDate}` : "",
        participants ? `Participantes: ${participants}` : "",
        durationMin ? `Duração aproximada da gravação: ${durationMin} minutos` : "",
        userNotes ? `Anotações feitas pelo usuário durante a reunião (com marcações de tempo [mm:ss]; use-as para priorizar assuntos, decisões e nomes, sem copiá-las literalmente):\n${userNotes}` : ""
      ].filter(Boolean).join("\n");

      const lang = resolveRequestLang(req, body, auth.user);
      const compute = async () => {
        let media = null;
        try {
          if (mediaUp) { media = await geminiMediaFromUpload(creds.geminiKey, mediaUp); audioPart = media.part; }
          const out = hasDocs
            ? await buildDocMinutes({ apiKey: creds.geminiKey, sourceParts: docSrc.parts, audioPart, ctxLines, lang, detail })
            : detail === "complete"
              ? await buildCompleteMinutes({ apiKey: creds.geminiKey, audioPart, ctxLines, lang, durationMin })
              : await buildSimpleMinutes({ apiKey: creds.geminiKey, audioPart, ctxLines, lang, detail });
          if (!out.html) return { status: 502, data: { ok: false, error: "A IA não retornou conteúdo para a ata." } };
          return { status: 200, data: {
            ok: true,
            detail,
            title: out.title,
            html: HtmlSanitize.sanitizeMinutesHtml(out.html), // v218 (A-11): HTML da IA limpo no servidor
            summary: out.summary || "Ata Executiva gerada a partir do áudio!",
            // v169: resumo detalhado em texto para o campo Descrição / Escopo / Pauta do cartão
            details: out.details,
            partsFailed: out.partsFailed || 0,
            skippedSources: docSrc ? docSrc.skipped : []
          } };
        } catch (err) {
          return { status: 502, data: { ok: false, error: err.message || "Falha ao processar áudio com Gemini." } };
        } finally {
          if (media) media.cleanup().catch(() => {});
        }
      };
      // v179: reunião longa (1 h ou mais) leva mais de 1 minuto na IA — o proxy cortava a espera.
      // Com async, o servidor responde na hora com um número de tarefa e o app consulta até terminar.
      if (body.async === true) return sendJson(res, 202, { ok: true, jobId: startAiJob(auth.user.id, compute, req) });
      const out = await compute();
      return sendJson(res, out.status, out.data);
    }

    /* v179: envio de áudio grande em partes — início */
    if (pathname === "/api/media-uploads" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const body = await readBody(req);
      const size = Math.floor(Number(body.size) || 0);
      const mimeType = String(body.mimeType || "application/octet-stream").slice(0, 100) || "application/octet-stream";
      // v180: "recording" = gravação de reunião feita pelo app (sempre anexada; conta só no espaço total).
      // "attachment" = arquivo escolhido pela pessoa: vale o limite por arquivo do plano do dono do projeto.
      const isAudio = /^(audio|video)\//.test(mimeType);
      const purpose = body.purpose === "attachment" ? "attachment" : "recording";
      if (purpose === "recording" && !isAudio) return sendJson(res, 400, { ok: false, error: "Só arquivos de áudio." });
      if (size <= 0 || size > MEDIA_UPLOAD_MAX) return sendJson(res, 413, { ok: false, error: `O arquivo passa do limite de ${Math.round(MEDIA_UPLOAD_MAX / 1048576)} MB.` });
      if (body.tripId) {
        const trip = db.trips[String(body.tripId)];
        if (!trip) return sendJson(res, 404, { ok: false, error: "Projeto não encontrado." });
        const access = getTripAccess(trip, auth.user);
        if (access !== "owner" && access !== "editor") return sendJson(res, 403, { ok: false, error: "Sem permissão para anexar arquivos." });
        const storageOwner = db.users[trip.ownerId] || auth.user;
        // conferido ANTES de enviar qualquer parte: a janela de upgrade aparece na hora
        const gate = (purpose === "attachment" ? getBilling().checkFileSize(storageOwner, size) : null) || getBilling().checkStorage(storageOwner, size);
        if (gate) {
          if (storageOwner.id !== auth.user.id) gate.body.paywall.ownerQuota = true;
          return sendJson(res, gate.status, gate.body);
        }
      } else {
        // v218 (C-11): sem projeto, o arquivo conta na cota da própria pessoa
        const gate = (purpose === "attachment" ? getBilling().checkFileSize(auth.user, size) : null) || getBilling().checkStorage(auth.user, size);
        if (gate) return sendJson(res, gate.status, gate.body);
      }
      cleanupMediaUploads();
      // v218 (C-11): limite de envios simultâneos por pessoa (evita encher o disco com uploads abertos)
      {
        let open = 0, openBytes = 0;
        for (const u of MEDIA_UPLOADS.values()) {
          if (!u || u.userId !== auth.user.id) continue;
          openBytes += Number(u.size) || 0;
          if ((u.received || 0) < (u.size || 0)) open++; // ainda chegando

        }
        if (open >= MEDIA_UPLOADS_PER_USER || openBytes + size > MEDIA_UPLOAD_MAX * 2) {
          return sendJson(res, 429, { ok: false, code: "TOO_MANY_UPLOADS", error: "Há envios demais em andamento. Aguarde terminar e tente de novo." });
        }
      }
      fs.mkdirSync(mediaUploadDir(), { recursive: true });
      const id = "up_" + crypto.randomBytes(12).toString("hex");
      const p = path.join(mediaUploadDir(), id);
      fs.writeFileSync(p, Buffer.alloc(0));
      MEDIA_UPLOADS.set(id, { id, userId: auth.user.id, size, received: 0, mimeType, purpose, isAudio, fileName: safeFileName(body.fileName || "arquivo"), path: p, createdAt: Date.now() });
      return sendJson(res, 201, { ok: true, uploadId: id, chunkMax: 8 * 1024 * 1024 });
    }
    /* parte do áudio (corpo binário); ?offset= garante a ordem e permite repetir a parte que falhou */
    const mediaPartMatch = pathname.match(/^\/api\/media-uploads\/(up_[a-f0-9]+)$/);
    if (mediaPartMatch && req.method === "PUT") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const up = getMediaUpload(mediaPartMatch[1], auth.user.id);
      if (!up) return sendJson(res, 404, { ok: false, error: "UPLOAD_NOT_FOUND" });
      const offset = Math.floor(Number(url.searchParams.get("offset")) || 0);
      const buf = await readRawBody(req, MEDIA_CHUNK_MAX);
      if (offset < up.received) return sendJson(res, 200, { ok: true, received: up.received }); // parte repetida
      if (offset !== up.received) return sendJson(res, 409, { ok: false, error: "OFFSET_MISMATCH", received: up.received });
      if (up.received + buf.length > up.size) return sendJson(res, 413, { ok: false, error: "Tamanho maior que o informado." });
      fs.appendFileSync(up.path, buf);
      up.received += buf.length;
      return sendJson(res, 200, { ok: true, received: up.received });
    }
    /* anexa o áudio inteiro ao cartão (sem o teto de 10 MB dos anexos comuns; respeita o espaço do plano) */
    const mediaAttachMatch = pathname.match(/^\/api\/media-uploads\/(up_[a-f0-9]+)\/attach$/);
    if (mediaAttachMatch && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const up = getMediaUpload(mediaAttachMatch[1], auth.user.id);
      if (!up || up.received !== up.size) return sendJson(res, 400, { ok: false, error: "UPLOAD_INCOMPLETE" });
      const body = await readBody(req);
      const trip = db.trips[String(body.tripId || "")];
      if (!trip) return sendJson(res, 404, { ok: false, error: "Projeto não encontrado." });
      const access = getTripAccess(trip, auth.user);
      if (access !== "owner" && access !== "editor") return sendJson(res, 403, { ok: false, error: "Sem permissão para anexar arquivos." });
      const storageOwner = db.users[trip.ownerId] || auth.user;
      // gravação de reunião do app (áudio) fica sempre anexada; os demais arquivos seguem o limite do plano
      const fileGate = up.purpose === "recording" && up.isAudio ? null : getBilling().checkFileSize(storageOwner, up.size);
      const storeGate = fileGate || getBilling().checkStorage(storageOwner, up.size);
      if (storeGate) {
        if (storageOwner.id !== auth.user.id) storeGate.body.paywall.ownerQuota = true;
        return sendJson(res, storeGate.status, storeGate.body);
      }
      const attId = uid("att_");
      // a gravação continua disponível para a IA gerar a ata (keep); o resto sai da pasta temporária
      const keep = body.keep === true;
      const { sha, deduped, size } = await storeAttachmentFile(up.path, { move: !keep });
      if (!keep) MEDIA_UPLOADS.delete(up.id);
      const meta = {
        id: attId, blob: sha, tripId: trip.id, activityId: String(body.activityId || ""),
        fileName: safeFileName(body.fileName || up.fileName), mimeType: up.mimeType, size,
        uploadedBy: auth.user.name, uploadedAt: Date.now()
      };
      db.attachments[attId] = meta;
      saveDb();
      return sendJson(res, 201, { ok: true, attachment: meta, deduped });
    }

    /* v179: andamento de uma tarefa de IA demorada (só o dono vê) */
    if (pathname.startsWith("/api/ai/jobs/") && req.method === "GET") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const job = AI_JOBS.get(decodeURIComponent(pathname.slice("/api/ai/jobs/".length)));
      if (!job || job.userId !== auth.user.id) return sendJson(res, 404, { ok: false, error: "JOB_NOT_FOUND", message: "A tarefa não foi encontrada (o servidor pode ter reiniciado). O áudio continua salvo no aparelho; tente de novo." });
      if (job.status === "running") return sendJson(res, 200, { ok: true, status: "running", elapsedMs: Date.now() - job.createdAt });
      return sendJson(res, 200, { ok: true, status: "done", code: job.code, result: job.data });
    }

    if (pathname === "/api/ai/generate-slides" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const creds = getEffectiveCredentials(auth.user);
      const body = await readBody(req);
      const cardName = String(body.cardName || "Apresentação").trim();
      const title = String(body.title || `Ata - ${cardName}`).trim();
      const meetingDate = String(body.meetingDate || "").trim();
      const participants = Array.isArray(body.participants) ? body.participants.filter(Boolean) : [];
      const plainIn = String(body.plainText || "").slice(0, 40000);
      const actions = Array.isArray(body.actions) ? body.actions.slice(0, 20) : [];

      if (!creds.geminiKey) {
        return sendJson(res, 200, { ok: true, usedAi: false, slides: null });
      }
      const sysSlides = `Você é especialista em apresentações executivas ultra clean (fundo branco, texto preto, tópicos claros e fáceis de ler em projetor).
A partir da ata abaixo, gere um JSON válido com slides estruturados seguindo OBRIGATORIAMENTE esta ordem:
1. Slide 1 (kind: "cover"): title = título do cartão ("${cardName}"), subtitle = título da ata, metaLines = [data da reunião, participantes].
2. Slide 2 (kind: "agenda"): title = "Roteiro", bullets = lista curta e clara dos títulos dos slides seguintes.
3. Slides 3..N (kind: "topic"): um slide por grande assunto/tema discutido na ata, com 3 a 5 bullets curtos, explicativos e diretos (sem parágrafos longos).
4. Último slide (kind: "actions", se houver decisões/ações): title = "Decisões e Encaminhamentos", bullets claros com ação + responsável/prazo.
Retorne EXCLUSIVAMENTE JSON:
{
  "slides": [
    { "kind": "cover", "title": "...", "subtitle": "...", "metaLines": ["...", "..."] },
    { "kind": "agenda", "title": "Roteiro", "bullets": ["...", "..."] },
    { "kind": "topic", "title": "...", "bullets": ["...", "..."] },
    { "kind": "actions", "title": "Decisões e Encaminhamentos", "bullets": ["...", "..."] }
  ]
}`;
      try {
        const resAi = await callGeminiJSON(creds.geminiKey, [{
          text: `Cartão: ${cardName}\nAta: ${title}\nData: ${meetingDate}\nParticipantes: ${participants.join(", ")}\nAções já convertidas em checklist/cartões: ${JSON.stringify(actions)}\n\nConteúdo da Ata:\n${plainIn}`
        }], withAiLanguageDirective(sysSlides, resolveRequestLang(req, body, auth.user)));
        const slides = Array.isArray(resAi?.slides) && resAi.slides.length ? resAi.slides : null;
        return sendJson(res, 200, { ok: true, usedAi: Boolean(slides), slides });
      } catch {
        return sendJson(res, 200, { ok: true, usedAi: false, slides: null });
      }
    }

    if (pathname === "/api/ai/travel-journey" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const creds = getEffectiveCredentials(auth.user);
      const body = await readBody(req);
      const toneRaw = String(body.tone || "inspirador").toLowerCase().trim();
      const tone = ["inspirador", "divertido", "minimalista"].includes(toneRaw) ? toneRaw : "inspirador";
      const sIn = (body.summary && typeof body.summary === "object") ? body.summary : {};

      // Privacidade estrita: whitelist exclusivamente de campos não-financeiros
      const cleanSummary = {
        projectTitle: String(sIn.projectTitle || "Minha Viagem").slice(0, 120),
        startIso: String(sIn.startIso || "").slice(0, 16),
        endIso: String(sIn.endIso || "").slice(0, 16),
        totalDays: Math.max(0, Math.min(999, Number(sIn.totalDays) || 0)),
        cities: Array.isArray(sIn.cities) ? sIn.cities.map(c => String(c || "").slice(0, 60)).filter(Boolean).slice(0, 24) : [],
        countries: Array.isArray(sIn.countries) ? sIn.countries.map(c => String(c || "").slice(0, 60)).filter(Boolean).slice(0, 12) : [],
        continents: Array.isArray(sIn.continents) ? sIn.continents.map(c => String(c || "").slice(0, 60)).filter(Boolean).slice(0, 7) : [],
        flightsCount: Math.max(0, Math.min(99, Number(sIn.flightsCount) || 0)),
        roadLegsCount: Math.max(0, Math.min(99, Number(sIn.roadLegsCount) || 0)),
        totalKm: Math.max(0, Math.min(999999, Math.round(Number(sIn.totalKm) || 0))),
        highlights: Array.isArray(sIn.highlights)
          ? sIn.highlights.slice(0, 16).map(h => ({
              date: String(h?.date || "").slice(0, 20),
              city: String(h?.city || "").slice(0, 60),
              title: String(h?.title || "").slice(0, 100),
              type: String(h?.type || "").slice(0, 30)
            }))
          : []
      };

      const aiLang = resolveRequestLang(req, body, auth.user);
      if (!creds.geminiKey) {
        return sendJson(res, 200, { ok: true, usedAi: false, tone, lang: aiLang, journey: null });
      }

      const toneGuide = tone === "divertido"
        ? "Tom DIVERTIDO e LEVE: bem-humorado, caloroso, vibrante, como um amigo empolgado contando os melhores momentos para a família e redes sociais (pode usar poucos emojis com bom gosto)."
        : (tone === "minimalista"
          ? "Tom MINIMALISTA e EDITORIAL: elegante, limpo, poético e direto, estilo revista Kinfolk / Monocle, frases curtas e sofisticadas, sem exageros."
          : "Tom INSPIRADOR e CELEBRATÓRIO: positivo, envolvente e memorável, estilo Spotify Wrapped / cartão-postal moderno que desperta encantamento e orgulho da jornada.");

      const sysJourney = withAiLanguageDirective(`Você é um diretor criativo especialista em narrativas de viagem.
A partir do resumo de roteiro fornecido, crie um "marketing positivo da viagem" para compartilhar com família, amigos e redes sociais.
REGRAS INVIOLÁVEIS:
1. ${toneGuide}
2. PRIVACIDADE ABSOLUTA: JAMAIS mencione dinheiro, custos, orçamento, preços, moedas ou despesas.
3. Retorne EXCLUSIVAMENTE JSON válido no formato exato abaixo:
{
  "headline": "Título / manchete inspiradora e marcante com no máximo 58 caracteres",
  "tagline": "Subtítulo curto (até 85 caracteres) conectando a essência do roteiro",
  "narrative": "Narrativa positiva de 2 a 3 frases curtas (máximo 290 caracteres) celebrando os lugares, estradas, voos e experiências",
  "stopNotes": [
    { "city": "Nome da Cidade", "highlight": "Frase curta (até 90 caracteres) destacando o melhor dessa parada" }
  ],
  "shareCaption": "Legenda pronta e cativante para WhatsApp ou Instagram (até 260 caracteres, sem valores financeiros)"
}`, aiLang);

      try {
        const resAi = await callGeminiJSON(creds.geminiKey, [{
          text: `Resumo da viagem (sem dados financeiros):\n${JSON.stringify(cleanSummary, null, 2)}`
        }], sysJourney);
        const headline = String(resAi?.headline || "").trim().slice(0, 90);
        const narrative = String(resAi?.narrative || "").trim().slice(0, 420);
        if (!headline || !narrative) {
          return sendJson(res, 200, { ok: true, usedAi: false, tone, lang: aiLang, journey: null });
        }
        const journey = {
          headline,
          tagline: String(resAi?.tagline || "").trim().slice(0, 140),
          narrative,
          stopNotes: Array.isArray(resAi?.stopNotes)
            ? resAi.stopNotes.slice(0, 16).map(sn => ({
                city: String(sn?.city || "").trim().slice(0, 60),
                highlight: String(sn?.highlight || "").trim().slice(0, 140)
              })).filter(sn => sn.city && sn.highlight)
            : [],
          shareCaption: String(resAi?.shareCaption || "").trim().slice(0, 380)
        };
        return sendJson(res, 200, { ok: true, usedAi: true, tone, lang: aiLang, journey });
      } catch {
        return sendJson(res, 200, { ok: true, usedAi: false, tone, lang: aiLang, journey: null });
      }
    }

    /* ---------- EXPORTAÇÃO BINÁRIA DE ATAS: WORD (.docx) E POWERPOINT (.pptx) ---------- */
    if (pathname === "/api/minutes/export-docx" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const body = await readBody(req);
      inlineAttachmentImagesForExport(body, auth.user);
      try {
        const { buffer } = buildDocxBuffer(body, buildZipBuffer);
        const safeName = exportFileName(body.fileName || body.title, "Ata_Reuniao", ".docx");
        res.writeHead(200, {
          "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          "Content-Disposition": buildContentDisposition("attachment", safeName),
          "Content-Length": buffer.length,
          "Cache-Control": "no-store"
        });
        return res.end(buffer);
      } catch (err) {
        return sendJson(res, 500, { ok: false, error: err.message || "Falha ao gerar arquivo Word (.docx)." });
      }
    }

    if (pathname === "/api/minutes/export-pptx" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const body = await readBody(req);
      inlineAttachmentImagesForExport(body, auth.user);
      try {
        const { buffer } = buildPptxBuffer(body, buildZipBuffer);
        const safeName = exportFileName(body.fileName || body.title, "Apresentacao_Ata", ".pptx");
        res.writeHead(200, {
          "Content-Type": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
          "Content-Disposition": buildContentDisposition("attachment", safeName),
          "Content-Length": buffer.length,
          "Cache-Control": "no-store"
        });
        return res.end(buffer);
      } catch (err) {
        return sendJson(res, 500, { ok: false, error: err.message || "Falha ao gerar apresentação PowerPoint (.pptx)." });
      }
    }

    /* ---------- CENTRAL DE NOTIFICAÇÕES (v79) ---------- */
    if (pathname === "/api/notifications/stream" && req.method === "GET") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      openNotificationStream(req, res, auth.user.id);
      return;
    }

    if (pathname === "/api/notifications" && req.method === "GET") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const added = ensureAppUpdateNotifications(auth.user.id);
      if (added) saveDb();
      const list = (db.notifications || [])
        .filter(n => n && n.userId === auth.user.id)
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
        .slice(0, 120);
      const unreadCount = list.filter(n => !n.readAt).length;
      return sendJson(res, 200, { ok: true, notifications: list, unreadCount });
    }

    if (pathname === "/api/notifications/mark-read" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const now = Date.now();
      let changed = false;
      (db.notifications || []).forEach(n => {
        if (n && n.userId === auth.user.id && !n.readAt) {
          n.readAt = now;
          changed = true;
        }
      });
      if (changed) saveDb();
      return sendJson(res, 200, { ok: true, unreadCount: 0 });
    }

    /* ---------- PAINEL ADMIN DO USUÁRIO (SEPARADO DO SUPER ADMIN) v80 ---------- */
    if (pathname === "/api/user-admin/overview" && req.method === "GET") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      processExpiredDeletionRequests();
      const me = auth.user;
      const myEmailLow = String(me.email || "").trim().toLowerCase();

      const resolvePerson = (uid, email) => {
        let u = uid ? db.users[uid] : null;
        if (!u && email) {
          const low = String(email).trim().toLowerCase();
          u = Object.values(db.users || {}).find(x => x && String(x.email || "").toLowerCase() === low) || null;
        }
        return {
          userId: u?.id || "",
          email: u?.email || email || "",
          name: u?.name || email || "Usuário",
          nickname: u?.nickname || "",
          displayName: u ? getUserDisplayName(u) : (IdentityResolver.resolveMemberLabel({ email }) || "Usuário")
        };
      };

      const peopleMap = new Map();
      const touchPerson = (p, tripId) => {
        const key = String(p.email || p.userId || "").toLowerCase();
        if (!key || key === myEmailLow || p.userId === me.id) return;
        if (!peopleMap.has(key)) peopleMap.set(key, { ...p, trips: new Set() });
        peopleMap.get(key).trips.add(tripId);
      };

      // 1. Meus Planejamentos Compartilhados (criados por mim com shares ou link Splitwise ativo)
      const mySharedTrips = Object.values(db.trips || {})
        .filter(t => t && t.ownerId === me.id)
        .map(t => {
          const tShares = (db.shares || [])
            .filter(s => s && s.tripId === t.id && s.status !== "declined" && s.status !== "revoked")
            .map(s => {
              const p = resolvePerson(s.targetUserId, s.targetEmail);
              touchPerson(p, t.id);
              const pu = p.userId ? db.users[p.userId] : null;
              return {
                shareId: s.id,
                userId: p.userId || "",
                email: p.email,
                // v140: rótulo do projeto (apelido do dono > apelido próprio > antes do @)
                displayName: getTripMemberLabel(t, pu, p.email),
                nickname: p.nickname,
                projectNickname: getProjectNickname(t, pu, p.email),
                ownLabel: pu ? getUserDisplayName(pu) : IdentityResolver.resolveMemberLabel({ email: p.email }),
                role: s.role || "editor",
                status: s.status || "pending"
              };
            });
          const hasSplitwiseLink = Boolean(t.splitwiseInviteToken || t.data?.splitwise?.publicInviteToken);
          const tParts = getTripParticipants(t);
          const tAssocs = Array.isArray(t.data?.userAssociations) ? t.data.userAssociations : [];
          const manualResponsibles = IdentityResolver.extractManualResponsibles(t.data || {}, tParts, tAssocs);
          return {
            id: t.id,
            name: t.name,
            mode: getTripMode(t),
            shares: tShares,
            manualResponsibles,
            hasSplitwiseLink
          };
        })
        .filter(t => t.shares.length > 0 || t.hasSplitwiseLink);

      // 2. Compartilhados Comigo (criados por terceiros onde eu participo)
      const sharedWithMe = (db.shares || [])
        .filter(s => s && s.status === "accepted" && (s.targetUserId === me.id || String(s.targetEmail || "").toLowerCase() === myEmailLow))
        .map(s => {
          const t = db.trips[s.tripId];
          if (!t || t.ownerId === me.id) return null;
          const owner = resolvePerson(t.ownerId, "");
          touchPerson(owner, t.id);
          return {
            tripId: t.id,
            shareId: s.id,
            name: t.name,
            mode: getTripMode(t),
            role: s.role || "editor",
            ownerDisplayName: owner.displayName,
            ownerEmail: owner.email
          };
        })
        .filter(Boolean);

      // 3. Solicitações de Exclusão Pendentes (10 dias) onde sou criador ou solicitante
      const now = Date.now();
      const pendingDeletions = (db.deletionRequests || [])
        // v219 (M-14): o pedido grava requestedById/requestedAt (requesterId/createdAt ficam como legado)
        .filter(r => r && r.status === "pending" && (r.ownerId === me.id || (r.requestedById || r.requesterId) === me.id))
        .map(r => {
          const t = db.trips[r.tripId];
          const reqUser = resolvePerson(r.requestedById || r.requesterId, r.requestedByEmail || r.requesterEmail);
          const ownUser = resolvePerson(r.ownerId, "");
          const daysRemaining = Math.max(0, Math.ceil(((r.expiresAt || now) - now) / (24 * 60 * 60 * 1000)));
          return {
            id: r.id,
            tripId: r.tripId,
            tripName: t?.name || r.tripName || "Planejamento",
            isOwner: r.ownerId === me.id,
            requesterName: reqUser.displayName,
            requesterEmail: reqUser.email,
            ownerName: ownUser.displayName,
            daysRemaining,
            createdAt: r.requestedAt || r.createdAt
          };
        });

      const connectedPeople = [...peopleMap.values()]
        .map(p => ({
          userId: p.userId || "",
          email: p.email,
          displayName: p.displayName,
          nickname: p.nickname,
          tripsCount: p.trips.size,
          tripIds: [...p.trips]
        }))
        .sort((a, b) => b.tripsCount - a.tripsCount || a.displayName.localeCompare(b.displayName));

      return sendJson(res, 200, {
        ok: true,
        mySharedTrips,
        sharedWithMe,
        pendingDeletions,
        connectedPeople
      });
    }

    const leaveShareMatch = pathname.match(/^\/api\/user-admin\/leave-share\/([a-zA-Z0-9_]+)$/);
    if (leaveShareMatch && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const sid = leaveShareMatch[1];
      // v219 (M-11): convite aceito pelo e-mail secundário confirmado também pode ser deixado
      const myEmails = getUserVerifiedEmails(auth.user);
      const idx = (db.shares || []).findIndex(s => s && s.id === sid && (s.targetUserId === auth.user.id || myEmails.includes(String(s.targetEmail || "").trim().toLowerCase())));
      if (idx === -1) return sendJson(res, 404, { ok: false, error: "Compartilhamento não encontrado." });
      const sh = db.shares[idx];
      db.shares.splice(idx, 1);
      const trip = sh ? db.trips[sh.tripId] : null;
      if (trip && trip.ownerId && trip.ownerId !== auth.user.id) {
        const mode = getTripMode(trip);
        const projectTitle = String(trip.data?.title || trip.name || "Projeto");
        pushNotificationToUser(trip.ownerId, {
          kind: "share",
          actionKey: "share_left",
          actorName: auth.user.nickname || auth.user.name || auth.user.email,
          actorId: auth.user.id,
          entityTitle: projectTitle,
          projectId: trip.id,
          projectTitle,
          targetMode: mode,
          targetTab: "user-admin",
          entityType: "share",
          entityId: sh.id,
          section: "shares"
        });
      }
      saveDb();
      return sendJson(res, 200, { ok: true });
    }

    const revokeSwMatch = pathname.match(/^\/api\/user-admin\/revoke-splitwise-link\/([a-zA-Z0-9_]+)$/);
    if (revokeSwMatch && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const trip = db.trips[revokeSwMatch[1]];
      if (!trip || !isTripOwnerUser(trip, auth.user)) return sendJson(res, 403, { ok: false, error: "Sem permissão." });
      // v218 (A-07): o link público vive em trip.splitwiseInviteToken — revogar apaga de verdade
      trip.splitwiseInviteToken = "";
      trip.splitwiseInviteCreatedAt = 0;
      if (trip.data?.splitwise) delete trip.data.splitwise.publicInviteToken;
      trip.updatedAt = Date.now();
      auditLog("splitwise.link_revoked", { userId: auth.user.id, email: auth.user.email, ip: getClientIp(req), detail: trip.id });
      saveDb();
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === "/api/admin/qt-planning" && req.method === "GET") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      if (!isSuperAdminEmail(auth.user.email)) {
        return sendJson(res, 403, { ok: false, error: "Acesso exclusivo ao Super Admin principal." });
      }
      /* v217 (OPSEC/LGPD): dados-semente privados só saem por aqui, após a checagem de Super Admin. */
      let qtDefaults = null;
      try { qtDefaults = require("./qt-planning-defaults.js"); } catch { qtDefaults = null; }
      return sendJson(res, 200, { ok: true, qtPlanningF39: db.qtPlanningF39 || null, defaults: qtDefaults });
    }

    if (pathname === "/api/admin/qt-planning" && req.method === "PUT") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      if (!isSuperAdminEmail(auth.user.email)) {
        return sendJson(res, 403, { ok: false, error: "Acesso exclusivo ao Super Admin principal." });
      }
      const body = await readBody(req);
      const scenarios = Array.isArray(body?.scenarios) ? body.scenarios.slice(0, 40) : null;
      if (!scenarios || !scenarios.length) {
        return sendJson(res, 400, { ok: false, error: "Lista de cenários inválida." });
      }
      const activeScenarioId = String(body.activeScenarioId || scenarios[0]?.id || "").trim().slice(0, 120);
      db.qtPlanningF39 = {
        activeScenarioId,
        scenarios,
        updatedAt: Date.now(),
        updatedBy: auth.user.email
      };
      auditLog("admin.qt_planning_save", {
        userId: auth.user.id,
        email: auth.user.email,
        ip: getClientIp(req),
        detail: `${scenarios.length} cenário(s) salvo(s)`
      });
      saveDbSync();
      return sendJson(res, 200, { ok: true, qtPlanningF39: db.qtPlanningF39 });
    }

    if (pathname === "/api/admin/qt-planning/ai" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      if (!isSuperAdminEmail(auth.user.email)) {
        return sendJson(res, 403, { ok: false, error: "Acesso exclusivo ao Super Admin principal." });
      }
      const body = await readBody(req);
      const targetId = String(body?.targetId || "dashboard").slice(0, 60);
      const context = body?.context && typeof body.context === "object" ? body.context : {};
      const creds = getEffectiveCredentials(auth.user);
      if (!creds.geminiKey) {
        return sendJson(res, 200, { ok: true, usedFallback: true, reason: "no_gemini_key" });
      }
      const sysPrompt = [
        "Você é um oficial especialista em Planejamento Estratégico de Pessoal da Aviação de Caça da FAB (F-39 Gripen e F-5EM/FM).",
        "Analise rigorosamente os dados numéricos enviados em JSON e responda EXCLUSIVAMENTE em JSON válido no formato:",
        '{ "title": "string curta", "summary": "parágrafo executivo direto (2-3 frases)", "bullets": ["3 a 5 pontos objetivos com números reais do cenário"], "recommendations": ["2 a 3 ações práticas e priorizadas"] }',
        "Regras obrigatórias:",
        "- Nunca invente números; cite apenas valores presentes no contexto.",
        "- Considere que pilotos entram e saem tanto no F-5 quanto no F-39, permanência padrão 5 anos (máx. 8 anos), taxa de atrito, não pular turmas AFA e liderança obrigatória (1 TC Comandante + ≥1 MJ Operações + ideal 1 MJ adicional por base).",
        "- Seja claro, conciso, executivo e em português do Brasil."
      ].join("\n");
      const userPrompt = `Alvo da análise: ${targetId}\nContexto numérico do cenário:\n${JSON.stringify(context).slice(0, 14000)}`;
      try {
        const aiOut = await callGeminiJSON(creds.geminiKey, [{ text: userPrompt }], sysPrompt);
        if (aiOut && typeof aiOut === "object" && aiOut.summary) {
          return sendJson(res, 200, {
            ok: true,
            usedFallback: false,
            analysis: {
              targetId,
              title: String(aiOut.title || "Análise Estratégica IA").slice(0, 140),
              summary: String(aiOut.summary || "").slice(0, 1400),
              bullets: Array.isArray(aiOut.bullets) ? aiOut.bullets.map(x => String(x)).slice(0, 6) : [],
              recommendations: Array.isArray(aiOut.recommendations) ? aiOut.recommendations.map(x => String(x)).slice(0, 5) : [],
              source: "gemini"
            }
          });
        }
        return sendJson(res, 200, { ok: true, usedFallback: true, reason: "empty_ai" });
      } catch (err) {
        return sendJson(res, 200, { ok: true, usedFallback: true, reason: err.message || "ai_error" });
      }
    }

    /* ======================================================================
       ESTÚDIO DE RELATÓRIOS — Word (.docx) nativo e rascunho assistido por IA
       ---------------------------------------------------------------------
       Blindagem: a fonte "Planejamento QT F-39 & F-5" (source "qt") exige
       Super Admin; as demais fontes exigem apenas autenticação.
       ====================================================================== */
    if (pathname === "/api/reports/generate-docx" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const body = await readBody(req);
      const source = String(body?.source || "free").slice(0, 24);
      if (source === "qt" && !isSuperAdminEmail(auth.user.email)) {
        return sendJson(res, 403, { ok: false, error: "Acesso exclusivo ao Super Admin principal." });
      }
      if (!Array.isArray(body?.blocks) || !body.blocks.length) {
        return sendJson(res, 400, { ok: false, error: "Nenhuma seção selecionada para o relatório." });
      }
      try {
        const { buffer, title, figures, tables } = buildReportDocx(body);
        const safeName = exportFileName(body.fileName || title, "Relatorio", ".docx");
        auditLog("reports.generate_docx", {
          userId: auth.user.id,
          email: auth.user.email,
          ip: getClientIp(req),
          detail: `fonte=${source} · ${figures} figura(s) · ${tables} tabela(s) · ${(buffer.length / 1024).toFixed(0)} KB`
        });
        res.writeHead(200, applySecurityHeaders(res, {
          "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          "Content-Disposition": buildContentDisposition("attachment", safeName),
          "Content-Length": buffer.length,
          "Cache-Control": "no-store"
        }));
        return res.end(buffer);
      } catch (err) {
        return sendJson(res, 500, { ok: false, error: err.message || "Falha ao gerar o relatório Word (.docx)." });
      }
    }

    if (pathname === "/api/reports/draft-ai" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const body = await readBody(req);
      const source = String(body?.source || "free").slice(0, 24);
      if (source === "qt" && !isSuperAdminEmail(auth.user.email)) {
        return sendJson(res, 403, { ok: false, error: "Acesso exclusivo ao Super Admin principal." });
      }
      const rlReports = checkRateLimit(`reportsAi:${auth.user.id}`, 30, 10 * 60 * 1000);
      if (!rlReports.allowed) {
        return sendJson(res, 429, {
          ok: false,
          error: "Muitas gerações seguidas. Aguarde alguns minutos.",
          retryAfterSec: rlReports.retryAfterSec
        });
      }
      const creds = getEffectiveCredentials(auth.user);
      if (!creds.geminiKey) {
        return sendJson(res, 200, { ok: true, usedFallback: true, reason: "no_gemini_key", sections: [] });
      }

      const TONES = {
        formal: "Formal Institucional (Estado-Maior): impessoal, terceira pessoa, períodos curtos, sem adjetivação.",
        executive: "Executivo Direto: objetivo, orientado a decisão, uma ideia por parágrafo.",
        technical: "Técnico Analítico: preciso, quantitativo, justifica cada afirmação com os dados."
      };
      const DEPTHS = {
        objective: "Objetivo: 1 a 2 parágrafos por seção (relatório de 3 a 5 páginas).",
        complete: "Completo: 2 a 4 parágrafos por seção (relatório de 6 a 12 páginas).",
        exhaustive: "Exaustivo: 4 ou mais parágrafos por seção, com desdobramentos."
      };
      const tone = TONES[String(body?.tone || "formal")] || TONES.formal;
      const depth = DEPTHS[String(body?.depth || "complete")] || DEPTHS.complete;
      /* Diretrizes livres e instrução rápida sem limite prático: o usuário pode
         digitar ou ditar à vontade, e cada campo tem o SEU teto de 120.000
         caracteres, que só existe como guarda contra abuso. */
      const guidelines = String(body?.guidelines || "").slice(0, 120000);
      const quickInstruction = String(body?.quickInstruction || "").slice(0, 120000);
      /* Seções do documento + uma por gráfico a explicar (ids "figura:..."). */
      const sections = (Array.isArray(body?.sections) ? body.sections : [])
        .slice(0, 48)
        .map(sec => ({
          id: String(sec?.id || "").slice(0, 60),
          title: String(sec?.title || "").slice(0, 160),
          hint: String(sec?.hint || "").slice(0, 900)
        }))
        .filter(sec => sec.id && sec.title);
      if (!sections.length) {
        return sendJson(res, 400, { ok: false, error: "Nenhuma seção informada para o rascunho." });
      }
      /* Figuras e tabelas que a IA DEVE citar explicitamente no texto. */
      const visuals = (Array.isArray(body?.visuals) ? body.visuals : []).slice(0, 24).map(v => ({
        label: String(v?.label || "").slice(0, 60),
        caption: String(v?.caption || "").slice(0, 200),
        section: String(v?.section || "").slice(0, 40)
      })).filter(v => v.label);
      const dataContext = JSON.stringify(body?.data || {}).slice(0, 26000);
      const attachments = (Array.isArray(body?.attachments) ? body.attachments : [])
        .slice(0, 6)
        .map(a => parseGeminiMediaPart(a))
        .filter(Boolean);

      const sysPrompt = [
        "Você redige documentos oficiais em português do Brasil para o aplicativo Ziza.",
        `Tom de voz exigido: ${tone}`,
        `Profundidade exigida: ${depth}`,
        "REGRAS INVIOLÁVEIS:",
        "1. Nunca invente números, datas, nomes, normas, ofícios ou siglas: use SOMENTE o que estiver no contexto enviado.",
        "2. CADA seção recebe texto EXCLUSIVO dela, escrito a partir do seu campo \"hint\". É proibido repetir, parafrasear ou reaproveitar em uma seção qualquer frase já usada em outra: se duas seções tratariam do mesmo ponto, mude o recorte — a primeira apresenta, a seguinte aprofunda, a última conclui. Antes de devolver, releia e reescreva qualquer trecho repetido.",
        "3. Toda seção cujo id começa por \"figura:\" é a LEITURA ANALÍTICA de um único gráfico: descreva o que aquele gráfico mostra, cite-o pelo rótulo exato (\"Figura 1\", \"Figura 2\"), aponte tendência, ponto de inflexão e consequência prática. Jamais fale de outro gráfico nessa seção.",
        "4. Para cada figura e tabela listada em \"visuals\", o documento final deve citá-la ao menos uma vez pelo rótulo exato (ex.: \"conforme demonstrado na Figura 1 e na Tabela 2\").",
        "5. As \"Diretrizes do usuário\" são a instrução de maior peso depois destes limites: elas definem a ênfase, o recorte e o que precisa aparecer em destaque. Reflita-as ao longo do texto inteiro, não em um parágrafo isolado.",
        "6. Seja completo: esgote o assunto dentro da profundidade pedida, explicando causa, consequência e o que decorre de cada dado — nada de parágrafo genérico que serviria a qualquer documento.",
        "7. Não copie trechos de documentos de terceiros; redija texto original a partir dos dados.",
        "8. Não use emojis, markdown, listas com marcadores nem títulos dentro do corpo: devolva apenas parágrafos corridos.",
        "9. Separe parágrafos com uma única quebra de linha (\\n).",
        "Responda EXCLUSIVAMENTE JSON válido no formato:",
        '{ "sections": [ { "id": "id recebido", "paragraphs": ["parágrafo 1", "parágrafo 2"], "alineas": ["item sem numeração e sem pontuação final"] } ] }',
        "Devolva uma entrada para CADA id recebido, sem omitir nenhum.",
        "O campo alineas é opcional e só deve ser preenchido em seções de parecer, recomendações ou conclusão."
      ].join("\n");

      const userPrompt = [
        `Título do documento: ${String(body?.title || "").slice(0, 200)}`,
        `Tipo de documento: ${String(body?.docType || "").slice(0, 120)}`,
        `Assunto / tema: ${String(body?.subject || "").slice(0, 600)}`,
        guidelines
          ? `DIRETRIZES DO USUÁRIO — instrução de maior peso, a ser refletida em todas as seções:\n${guidelines}`
          : "",
        quickInstruction
          ? `INSTRUÇÃO ESPECÍFICA PARA ESTA GERAÇÃO — prevalece sobre as diretrizes gerais no que houver conflito:\n${quickInstruction}`
          : "",
        `Seções a redigir — uma entrada para cada id, com conteúdo exclusivo guiado pelo seu "hint":\n${JSON.stringify(sections)}`,
        visuals.length ? `Figuras e tabelas que DEVEM ser citadas pelo rótulo exato:\n${JSON.stringify(visuals)}` : "",
        `Dados numéricos e factuais disponíveis:\n${dataContext}`
      ].filter(Boolean).join("\n\n");

      try {
        const out = await callGeminiJSON(
          creds.geminiKey,
          [{ text: userPrompt }, ...attachments],
          withAiLanguageDirective(sysPrompt, resolveRequestLang(req, body, auth.user))
        );
        const drafted = (Array.isArray(out?.sections) ? out.sections : [])
          .map(sec => ({
            id: String(sec?.id || "").slice(0, 60),
            paragraphs: (Array.isArray(sec?.paragraphs) ? sec.paragraphs : [])
              .map(x => String(x).trim())
              .filter(Boolean)
              .slice(0, 12),
            alineas: (Array.isArray(sec?.alineas) ? sec.alineas : [])
              .map(x => String(x).trim())
              .filter(Boolean)
              .slice(0, 12)
          }))
          .filter(sec => sec.id && (sec.paragraphs.length || sec.alineas.length));
        if (!drafted.length) {
          return sendJson(res, 200, { ok: true, usedFallback: true, reason: "empty_ai", sections: [] });
        }
        return sendJson(res, 200, { ok: true, usedFallback: false, sections: drafted });
      } catch (err) {
        return sendJson(res, 200, { ok: true, usedFallback: true, reason: err.message || "ai_error", sections: [] });
      }
    }

    /* Rascunhos / modelos salvos do Estúdio de Relatórios (reabrir e regerar v2). */
    if (pathname === "/api/reports/drafts" && req.method === "GET") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const u = db.users[auth.user.id];
      return sendJson(res, 200, { ok: true, drafts: Array.isArray(u?.reportDrafts) ? u.reportDrafts : [] });
    }

    if (pathname === "/api/reports/drafts" && req.method === "PUT") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const body = await readBody(req);
      const drafts = Array.isArray(body?.drafts) ? body.drafts.slice(0, 40) : null;
      if (!drafts) return sendJson(res, 400, { ok: false, error: "Lista de rascunhos inválida." });
      const u = db.users[auth.user.id];
      if (!u) return sendJson(res, 404, { ok: false, error: "Usuário não encontrado." });
      u.reportDrafts = drafts;
      u.updatedAt = Date.now();
      saveDb();
      return sendJson(res, 200, { ok: true, drafts: u.reportDrafts });
    }

    if (pathname === "/api/export/qt-planning-pptx" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      if (!isSuperAdminEmail(auth.user.email)) {
        return sendJson(res, 403, { ok: false, error: "Acesso exclusivo ao Super Admin principal." });
      }
      const body = await readBody(req);
      try {
        const { buffer, slidesCount } = buildPptxBuffer(body, buildZipBuffer);
        const baseName = exportFileName(body.fileName || body.title, "Planejamento_QT_F39", ".pptx");
        res.writeHead(200, applySecurityHeaders(res, {
          "Content-Type": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
          "Content-Disposition": buildContentDisposition("attachment", baseName),
          "Content-Length": buffer.length,
          "X-Slides-Count": String(slidesCount),
          "Cache-Control": "no-store"
        }));
        return res.end(buffer);
      } catch (err) {
        return sendJson(res, 500, { ok: false, error: err.message || "Falha ao gerar PowerPoint (.pptx) do Planejamento QT F-39." });
      }
    }

    /* ---------- GERADOR DE APRESENTAÇÃO DE SLIDES POR CARTÃO (v79) ---------- */
    if (pathname === "/api/export/card-deck-pptx" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const body = await readBody(req);
      try {
        const { buffer, slidesCount } = buildPptxBuffer(body, buildZipBuffer);
        const baseName = exportFileName(body.fileName || body.title, "Apresentacao_Cartao", ".pptx");
        // v220 (B-05): o download leva os mesmos cabeçalhos de segurança das demais rotas.
        res.writeHead(200, applySecurityHeaders(res, {
          "Content-Type": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
          "Content-Disposition": buildContentDisposition("attachment", baseName),
          "Content-Length": buffer.length,
          "X-Slides-Count": String(slidesCount),
          "Cache-Control": "no-store"
        }));
        return res.end(buffer);
      } catch (err) {
        return sendJson(res, 500, { ok: false, error: err.message || "Falha ao gerar apresentação PowerPoint (.pptx)." });
      }
    }

    if (pathname === "/api/ai/card-presentation" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const body = await readBody(req);
      const card = body.card && typeof body.card === "object" ? body.card : null;
      if (!card) return sendJson(res, 400, { ok: false, error: "Dados do cartão ausentes." });

      const tripId = String(body.tripId || "").trim();
      const trip = tripId ? db.trips[tripId] : null;
      if (trip && !getTripAccess(trip, auth.user)) {
        return sendJson(res, 403, { ok: false, error: "Sem acesso a este planejamento." });
      }

      const aiLang = resolveRequestLang(req, body, auth.user);
      const includeFinancial = Boolean(body.includeFinancial);
      const minutes = Array.isArray(body.minutes) ? body.minutes : [];
      const rawAtts = Array.isArray(body.attachments) ? body.attachments : [];

      // Ler TODOS os anexos reais do disco (imagens viram dataUrl para embutir no slide; PDFs/textos vão para o Gemini)
      const aiParts = [];
      const attOutputs = [];
      const resolvedUploadsDir = path.resolve(UPLOADS_DIR) + path.sep;

      for (const item of rawAtts) {
        const entry = {
          id: item.id || "",
          name: String(item.name || "Anexo").slice(0, 160),
          mime: String(item.mime || item.type || ""),
          url: String(item.url || ""),
          date: String(item.createdAt || item.date || ""),
          origin: String(item.origin || ""),
          summary: "",
          imageDataUrl: (typeof item.imageDataUrl === "string" && /^data:image\/(png|jpe?g);base64,/i.test(item.imageDataUrl)) ? item.imageDataUrl : null,
          isLinkOnly: Boolean(item.url && !item.id && !item.imageDataUrl)
        };

        if (item.id && db.attachments[item.id]) {
          const attMeta = db.attachments[item.id];
          // v142: sem projeto informado, o anexo só é lido se o usuário tiver acesso ao projeto dele
          const canReadAtt = trip
            ? attMeta.tripId === trip.id
            : Boolean(getTripAccess(db.trips[attMeta.tripId], auth.user));
          if (canReadAtt) {
            const fullPath = attachmentFilePath(attMeta);
            if (fullPath && fullPath.startsWith(resolvedUploadsDir) && fs.existsSync(fullPath)) {
              try {
                const stat = fs.statSync(fullPath);
                const mime = String(attMeta.mime || item.mime || "").toLowerCase();
                entry.mime = mime || entry.mime;
                if (stat.size > 0 && stat.size <= 6 * 1024 * 1024) {
                  const buf = fs.readFileSync(fullPath);
                  if (/^image\/(png|jpe?g)$/.test(mime)) {
                    const b64 = buf.toString("base64");
                    entry.imageDataUrl = `data:${mime};base64,${b64}`;
                    if (aiParts.length < 16) {
                      aiParts.push({ text: `[Anexo Imagem: ${entry.name}]` });
                      aiParts.push({ inline_data: { mime_type: mime, data: b64 } });
                    }
                  } else if (mime === "application/pdf") {
                    if (aiParts.length < 16) {
                      aiParts.push({ text: `[Anexo PDF: ${entry.name}]` });
                      aiParts.push({ inline_data: { mime_type: "application/pdf", data: buf.toString("base64") } });
                    }
                  } else if (/^text\/|json|csv|xml|markdown/.test(mime) || /\.(txt|md|csv|json|html|log)$/i.test(entry.name)) {
                    const txt = buf.toString("utf8").slice(0, 12000);
                    aiParts.push({ text: `[Anexo Texto: ${entry.name}]\n${txt}` });
                  }
                }
              } catch {}
            }
          }
        }
        attOutputs.push(entry);
      }

      const cardContext = {
        projectTitle: String(body.projectTitle || trip?.name || "Ziza"),
        mode: String(body.mode || "professional"),
        name: String(card.name || ""),
        type: String(card.type || ""),
        status: String(card.columnTitle || card.status || ""),
        start: String(card.start || ""),
        end: String(card.end || ""),
        location: String(card.location || card.to || ""),
        from: String(card.from || ""),
        to: String(card.to || ""),
        assignees: Array.isArray(card.assignees) ? card.assignees.map(x => (typeof x === "string" ? x : x?.name)).filter(Boolean) : [],
        tags: Array.isArray(card.tags) ? card.tags : [],
        progress: Number(card.progress || 0),
        notes: String(card.notes || card.description || "").slice(0, 10000),
        checklist: Array.isArray(card.checklist) ? card.checklist.map(ch => ({ text: ch.text, done: Boolean(ch.done), dueDate: ch.dueDate || "" })) : [],
        actionsLog: Array.isArray(card.actionsLog) ? card.actionsLog.map(al => ({ author: al.authorName || "", date: al.createdAt || "", text: al.text || "", attachments: (al.attachments || []).map(x => x.name) })) : [],
        financial: includeFinancial ? { amount: card.amount || card.cost || card.extraCost || 0, actualAmount: card.actualAmount || 0, direction: card.finDirection || "" } : null,
        minutes: minutes.map(m => ({
          id: m.id || "",
          title: m.title || "",
          date: m.meetingDate || m.date || "",
          content: String(m.plainText || m.html || m.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 5000)
        })),
        attachments: attOutputs.map(a => ({ name: a.name, mime: a.mime, url: a.url, origin: a.origin }))
      };

      const creds = getEffectiveCredentials(auth.user);
      let aiSynthesis = null;
      let aiDeck = null;
      /* v176: a pessoa diz como quer a apresentação (texto ou ditado) e escolhe o nível de detalhe;
         a IA monta os slides (título + tópicos com subtópicos) a partir dos dados reais do cartão */
      const DETAIL_RULES = {
        detailed: "DETALHADO: 8 a 14 slides; cada slide com 4 a 6 tópicos em frases completas e informativas, e 2 a 4 subtópicos sempre que houver detalhes (datas, responsáveis, números, decisões).",
        medium: "INTERMEDIÁRIO: 6 a 9 slides; 3 a 5 tópicos por slide, objetivos; subtópicos só quando forem essenciais (no máximo 2 por tópico).",
        short: "RESUMIDO: 4 a 6 slides; 3 a 4 tópicos curtos por slide; no máximo 1 subtópico, só se indispensável.",
        topics: "SÓ TÓPICOS: 3 a 6 slides; apenas tópicos curtíssimos (até 8 palavras cada), sem frases longas e sem subtópicos.",
        auto: "Siga as instruções da pessoa para decidir a quantidade de slides e o nível de detalhe; na dúvida, use 6 a 9 slides com 3 a 5 tópicos."
      };
      const instructions = String(body.instructions || "").replace(/\s+\n/g, "\n").trim().slice(0, 3000);
      const detailKey = Object.prototype.hasOwnProperty.call(DETAIL_RULES, body.detail) ? String(body.detail) : (instructions ? "auto" : "");
      const wantDeck = Boolean(detailKey);
      const deckPrompt = wantDeck ? `

ALÉM disso, monte o roteiro completo dos slides no campo "deck" (NÃO inclua a capa nem o slide de roteiro/sumário: eles são feitos pelo app).
Nível de detalhe — ${DETAIL_RULES[detailKey]}
${instructions ? `Instruções de quem pediu a apresentação (siga com prioridade quanto a foco, ordem, tom, público e estrutura, sem inventar fatos):\n"""${instructions}"""\nQUANTIDADE DE SLIDES: se as instruções pedirem uma quantidade ou uma regra (ex.: "um slide por participante", "um slide por item", "10 slides"), ELA VALE MAIS do que a faixa de slides do nível de detalhe — faça TODOS os slides pedidos, sem pular nenhum (o nível de detalhe passa a valer só para o tamanho do texto de cada slide).\n` : ""}CONFERÊNCIA OBRIGATÓRIA antes de responder: percorra de novo os dados do cartão e as instruções e confira se todos os itens pedidos estão no deck (por exemplo, todos os participantes listados, todas as etapas, todas as datas); se faltar algum, acrescente o slide que falta.
ORTOGRAFIA: escreva com a ortografia correta e completa do idioma de resposta, com TODOS os acentos e sinais (em português: acentos, cedilha e til — ex.: preparação, mecânicos, lançamentos, segurança), mesmo que o texto de origem esteja sem acentos. Nunca remova acentos.
Cada slide tem um título curto (até 70 caracteres) e tópicos; cada tópico pode ter subtópicos. Tópicos e subtópicos são texto simples, sem marcadores, sem numeração, sem markdown e sem emojis.
Formato do campo "deck": { "slides": [ { "title": "Título do slide", "items": [ { "text": "Tópico", "sub": ["Subtópico"] } ] } ] }
Use apenas informações reais do cartão, das atas e dos anexos; se faltar dado para algo pedido nas instruções, não invente — simplesmente não inclua.` : "";

      if (creds.geminiKey) {
        const sysPres = withAiLanguageDirective(`Você é um consultor executivo sênior. Analise todos os dados deste cartão/atividade, suas atas de reunião e anexos (PDFs, textos e imagens enviadas) para estruturar o conteúdo de uma apresentação executiva de slides limpa e objetiva.${deckPrompt}
Responda EXCLUSIVAMENTE com um JSON válido no formato:
{${wantDeck ? `
  "deck": { "slides": [ { "title": "...", "items": [ { "text": "...", "sub": ["..."] } ] } ] },` : ""}
  "executiveSummary": "Parágrafo executivo claro (3 a 5 frases) sintetizando o objetivo, o que foi planejado e o status real da execução.",
  "highlights": ["3 a 5 pontos-chave objetivos sobre entregas, marcos ou contexto"],
  "minutesSummaries": [
    { "title": "Título/Data da reunião", "summary": "Resumo direto das pautas discutidas", "decisions": ["Decisão ou encaminhamento objetivo"] }
  ],
  "attachmentSummaries": [
    { "name": "Nome exato do anexo", "summary": "Resumo executivo de 2 a 3 frases sobre o que é o documento, principais pontos/conclusões e relevância para a atividade." }
  ],
  "nextSteps": ["3 a 5 próximos passos prioritários e prazos sugeridos com base nas pendências"]
}
Nunca invente dados que não existam. Se não houver atas ou anexos, retorne arrays vazios. Nunca use emojis.`, aiLang);

        try {
          const allParts = [
            { text: `Dados estruturados do cartão:\n${JSON.stringify(cardContext, null, 2)}` },
            ...aiParts
          ];
          const resAi = await callGeminiJSON(creds.geminiKey, allParts, sysPres);
          if (resAi && typeof resAi === "object") {
            aiSynthesis = {
              executiveSummary: String(resAi.executiveSummary || "").trim(),
              highlights: Array.isArray(resAi.highlights) ? resAi.highlights.map(s => String(s || "").trim()).filter(Boolean).slice(0, 6) : [],
              minutesSummaries: Array.isArray(resAi.minutesSummaries) ? resAi.minutesSummaries.slice(0, 12) : [],
              attachmentSummaries: Array.isArray(resAi.attachmentSummaries) ? resAi.attachmentSummaries.slice(0, 12) : [],
              nextSteps: Array.isArray(resAi.nextSteps) ? resAi.nextSteps.map(s => String(s || "").trim()).filter(Boolean).slice(0, 6) : []
            };
            if (wantDeck) {
              const clean = v => String(v ?? "").replace(/<[^>]*>/g, "").replace(/^\s*(?:[-•*–·]|\d+[.)])\s+/, "").replace(/\s+/g, " ").trim();
              const rawSlides = Array.isArray(resAi.deck?.slides) ? resAi.deck.slides : (Array.isArray(resAi.deck) ? resAi.deck : []);
              const slidesOut = rawSlides.slice(0, 60).map(sl => ({
                title: clean(sl?.title).slice(0, 120),
                items: (Array.isArray(sl?.items) ? sl.items : Array.isArray(sl?.bullets) ? sl.bullets : []).slice(0, 10).map(it => {
                  const text = clean(typeof it === "string" ? it : it?.text).slice(0, 400);
                  const sub = (Array.isArray(it?.sub) ? it.sub : []).map(x => clean(x).slice(0, 300)).filter(Boolean).slice(0, 6);
                  return { text, sub };
                }).filter(it => it.text || it.sub.length)
              })).filter(sl => sl.title && sl.items.length);
              if (slidesOut.length) aiDeck = { detail: detailKey, slides: slidesOut };
            }
          }
        } catch {}
      }

      // Mesclar resumos da IA com os metadados/imagens dos anexos
      const attMapAi = new Map((aiSynthesis?.attachmentSummaries || []).map(x => [String(x?.name || "").toLowerCase(), String(x?.summary || "").trim()]));
      const finalAttachments = attOutputs.map(a => ({
        ...a,
        summary: attMapAi.get(a.name.toLowerCase()) || a.summary || ""
      }));

      return sendJson(res, 200, {
        ok: true,
        usedAi: Boolean(aiSynthesis),
        lang: aiLang,
        synthesis: aiSynthesis,
        deck: aiDeck,
        attachments: finalAttachments
      });
    }

    /* ---------- PROXY STATIC ROUTE MAP (EVITA QUEBRA NO RELATÓRIO PDF) ---------- */
    if (pathname === "/api/maps/static-route" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const creds = getEffectiveCredentials(auth.user);
      const body = await readBody(req);
      const key = String(creds.gmapsKey || body.gmapsKey || "").trim();
      const stops = Array.isArray(body.stops) ? body.stops.filter(Boolean).slice(0, 10) : [];
      if (!key || stops.length < 2) {
        return sendJson(res, 200, { ok: true, available: false });
      }
      try {
        // v219 (M-08): region=BR já prefere o Brasil; o sufixo forçado levava "Paris" para cá
        const place = p => String(p || "").trim().slice(0, 200);
        const markers = stops.map((p, i) => `markers=color:${i === 0 ? "green" : (i === stops.length - 1 ? "red" : "blue")}|label:${i + 1}|${encodeURIComponent(place(p))}`).join("&");
        const pathParam = "path=color:0x0284c7ff|weight:4|" + stops.map(p => encodeURIComponent(place(p))).join("|");
        const mapUrl = `https://maps.googleapis.com/maps/api/staticmap?size=640x250&scale=2&language=pt-BR&region=BR&${markers}&${pathParam}&key=${encodeURIComponent(key)}`;
        const mRes = await fetchWithTimeout(mapUrl, {}, 12000);
        const ct = mRes.headers.get("content-type") || "";
        if (!mRes.ok || !ct.startsWith("image/")) {
          return sendJson(res, 200, { ok: true, available: false });
        }
        const buf = Buffer.from(await mRes.arrayBuffer());
        return sendJson(res, 200, {
          ok: true,
          available: true,
          dataUrl: `data:${ct.split(";")[0]};base64,${buf.toString("base64")}`
        });
      } catch {
        return sendJson(res, 200, { ok: true, available: false });
      }
    }

    /* ---------- BANCO ONLINE DE VEÍCULOS (EPA FuelEconomy.gov 1984–2026) ---------- */
    if (pathname === "/api/vehicles/epa" && req.method === "GET") {
      // v145: consulta só para quem está logado (antes servia de proxy aberto)
      if (!getAuthUser(req)) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const action = url.searchParams.get("action") || "makes";
      const year = url.searchParams.get("year") || "2024";
      const make = url.searchParams.get("make") || "";
      const model = url.searchParams.get("model") || "";
      const vid = url.searchParams.get("id") || "";
      try {
        const hdrs = { Accept: "application/json" };
        const normArr = x => Array.isArray(x) ? x : (x ? [x] : []);
        if (action === "years") {
          const r = await fetchWithTimeout("https://www.fueleconomy.gov/ws/rest/vehicle/menu/year", { headers: hdrs }, 12000);
          const j = await r.json();
          return sendJson(res, 200, { ok: true, items: normArr(j.menuItem) });
        }
        if (action === "makes") {
          const r = await fetchWithTimeout(`https://www.fueleconomy.gov/ws/rest/vehicle/menu/make?year=${encodeURIComponent(year)}`, { headers: hdrs }, 12000);
          const j = await r.json();
          return sendJson(res, 200, { ok: true, items: normArr(j.menuItem) });
        }
        if (action === "models") {
          if (!make) return sendJson(res, 200, { ok: true, items: [] });
          const r = await fetchWithTimeout(`https://www.fueleconomy.gov/ws/rest/vehicle/menu/model?year=${encodeURIComponent(year)}&make=${encodeURIComponent(make)}`, { headers: hdrs }, 12000);
          const j = await r.json();
          return sendJson(res, 200, { ok: true, items: normArr(j.menuItem) });
        }
        if (action === "options") {
          if (!make || !model) return sendJson(res, 200, { ok: true, items: [] });
          const r = await fetchWithTimeout(`https://www.fueleconomy.gov/ws/rest/vehicle/menu/options?year=${encodeURIComponent(year)}&make=${encodeURIComponent(make)}&model=${encodeURIComponent(model)}`, { headers: hdrs }, 12000);
          const j = await r.json();
          return sendJson(res, 200, { ok: true, items: normArr(j.menuItem) });
        }
        if (action === "spec" && vid) {
          const r = await fetchWithTimeout(`https://www.fueleconomy.gov/ws/rest/vehicle/${encodeURIComponent(vid)}`, { headers: hdrs }, 12000);
          const v = await r.json();
          const ft = String(v.fuelType1 || v.fuelType || "").toLowerCase();
          const atv = String(v.atvType || "").toLowerCase();
          const isBev = atv === "ev" || ft.includes("electricity") && !v.fuelType2;
          const isPhev = atv.includes("plug");
          const isHev = atv.includes("hybrid") && !isPhev;
          const mpgHwy = Number(v.highway08 || v.highwayA08 || v.comb08 || 28);
          const kmL = isBev ? 0 : Math.round(mpgHwy * 0.425144 * 10) / 10;
          const evMiles = Number(v.range || v.rangeA || 0);
          const evKm = Math.round(evMiles * 1.60934);
          const cls = String(v.VClass || "").toLowerCase();
          const estTank = isBev ? 0 : (cls.includes("truck") || cls.includes("van") ? 80 : cls.includes("suv") ? 60 : cls.includes("compact") ? 48 : 55);
          return sendJson(res, 200, {
            ok: true,
            vehicle: {
              name: `${v.make} ${v.model} (${v.year}${v.displ ? " " + v.displ + "L" : ""})`,
              powertrain: isBev ? "BEV" : isPhev ? "PHEV" : isHev ? "HEV" : "COMBUSTION",
              hevKmL: kmL,
              evRange: evKm,
              tank: estTank,
              battery: isBev ? 65 : isPhev ? 16 : isHev ? 1.5 : 0,
              kwhPerCharge: isBev ? 52 : isPhev ? 13 : 0,
              bevKwhPer100: Number(v.combE) > 0 ? Math.round(Number(v.combE) * 0.621371 * 10) / 10 : 18
            }
          });
        }
        return sendJson(res, 400, { ok: false, error: "Ação inválida." });
      } catch (err) {
        return sendJson(res, 502, { ok: false, error: "Falha ao consultar catálogo EPA: " + (err.message || err) });
      }
    }

    /* ---------- CARTEIRA DO GOOGLE PASS SIGNER ---------- */
    if (pathname === "/api/wallet/generate-link" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const creds = getEffectiveCredentials(auth.user);
      if (!creds.walletIssuerId || !creds.walletSaJson) {
        return sendJson(res, 200, {
          ok: true,
          configured: false,
          message: "Configure GOOGLE_WALLET_ISSUER_ID e a Service Account (GOOGLE_WALLET_CLIENT_EMAIL / GOOGLE_WALLET_PRIVATE_KEY ou JSON) em Parâmetros ou no .env do servidor."
        });
      }
      const body = await readBody(req);
      if (!body.segment || typeof body.segment !== "object") {
        return sendJson(res, 400, { ok: false, error: "Dados do trecho ausentes." });
      }
      try {
        const originHost = req.headers.origin || `${req.headers["x-forwarded-proto"] || "https"}://${req.headers.host}`;
        const built = buildGoogleWalletSegmentSaveUrl(
          creds.walletIssuerId,
          creds.walletSaJson,
          body.segment,
          body.card || {},
          body.tripName || "Ziza",
          originHost
        );
        return sendJson(res, 200, { ok: true, configured: true, saveUrl: built.saveUrl, objectType: built.objectType });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message || "Falha ao gerar link da Carteira do Google." });
      }
    }

    if (pathname === "/api/wallet/sign" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const creds = getEffectiveCredentials(auth.user);
      if (!creds.walletIssuerId || !creds.walletSaJson) {
        return sendJson(res, 200, { ok: true, configured: false });
      }
      const body = await readBody(req);
      if (!body.activity) return sendJson(res, 400, { ok: false, error: "Dados da atividade ausentes." });
      try {
        const originHost = req.headers.origin || `${req.headers["x-forwarded-proto"] || "https"}://${req.headers.host}`;
        const saveUrl = buildGoogleWalletSaveUrl(creds.walletIssuerId, creds.walletSaJson, body.activity, body.tripName || "Ziza", originHost);
        return sendJson(res, 200, { ok: true, configured: true, saveUrl });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message || "Falha ao assinar passe da Carteira do Google." });
      }
    }

    if (pathname === "/api/wallet/pkpass" && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const body = await readBody(req);
      if (!body.activity) return sendJson(res, 400, { ok: false, error: "Dados da atividade ausentes." });
      try {
        const pkBuf = buildPkpassBuffer(body.activity, body.tripName || "Ziza");
        const { token, filename } = storeWalletPkpass(pkBuf, body.activity.name);
        return sendJson(res, 200, {
          ok: true,
          filename,
          pkpassUrl: `/api/wallet/pkpass/${token}.pkpass`
        });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message || "Falha ao gerar passe .pkpass." });
      }
    }

    const pkpassMatch = pathname.match(/^\/api\/wallet\/pkpass\/([a-f0-9]{16,64})\.pkpass$/i);
    if (pkpassMatch && req.method === "GET") {
      const item = walletPassTokens.get(pkpassMatch[1]);
      if (!item || item.expiresAt <= Date.now()) {
        walletPassTokens.delete(pkpassMatch[1]);
        res.writeHead(404);
        return res.end("Pass expired or not found");
      }
      res.writeHead(200, {
        "Content-Type": "application/vnd.apple.pkpass",
        "Content-Disposition": `inline; filename="${item.filename}"`,
        "Content-Length": item.buf.length,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
      });
      return res.end(item.buf);
    }

    /* ---------- CALENDAR FEED (.ics ASSINÁVEL) ---------- */
    /* ---------- EMAIL-TO-CARD: CONFIGURAÇÃO, SIMULAÇÃO E WEBHOOK REAL ---------- */
    if (pathname === "/api/webhooks/inbound-email" && req.method === "POST") {
      // C2: sem segredo configurado o webhook fica desligado (o SMTP nativo continua funcionando)
      if (!INBOUND_EMAIL_WEBHOOK_SECRET) {
        return sendJson(res, 503, { ok: false, error: "Webhook desativado: defina INBOUND_EMAIL_WEBHOOK_SECRET no .env do servidor." });
      }
      {
        const hdrSecret = String(
          req.headers["x-webhook-secret"] ||
          req.headers["x-inbound-secret"] ||
          (String(req.headers.authorization || "").startsWith("Bearer ") ? String(req.headers.authorization).slice(7) : "") ||
          url.searchParams.get("secret") || ""
        ).trim();
        const aBuf = Buffer.from(hdrSecret, "utf8");
        const bBuf = Buffer.from(INBOUND_EMAIL_WEBHOOK_SECRET, "utf8");
        const valid = aBuf.length === bBuf.length && crypto.timingSafeEqual(aBuf, bBuf);
        if (!valid) {
          return sendJson(res, 401, { ok: false, error: "Webhook secret inválido." });
        }
      }
      const body = await readBody(req);
      const result = processInboundEmailPayload(body);
      return sendJson(res, result.status || (result.ok ? 201 : 400), result);
    }

    const inboundCfgMatch = pathname.match(/^\/api\/trips\/([a-zA-Z0-9_]+)\/inbound-email(\/simulate)?$/);
    if (inboundCfgMatch) {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const trip = db.trips[inboundCfgMatch[1]];
      if (!trip) return sendJson(res, 404, { ok: false, error: "Planejamento não encontrado." });
      const access = getTripAccess(trip, auth.user);
      if (!access) return sendJson(res, 403, { ok: false, error: "Sem permissão neste planejamento." });
      ensureTripInboundEmail(trip);

      const isSim = Boolean(inboundCfgMatch[2]);
      if (isSim && req.method === "POST") {
        if (access !== "owner" && access !== "editor") {
          return sendJson(res, 403, { ok: false, error: "Somente visualização." });
        }
        const body = await readBody(req).catch(() => ({}));
        const simPayload = {
          to: trip.inboundEmail,
          from: String(body.from || `${auth.user.name || "Teste"} <${auth.user.email}>`),
          subject: String(body.subject || "Teste Email-to-Card — Nova Tarefa Recebida").trim(),
          text: String(body.text || "Este cartão foi criado automaticamente via teste do recurso Email-to-Card nas Configurações do projeto.").trim()
        };
        const result = processInboundEmailPayload(simPayload, { forcedTripId: trip.id });
        return sendJson(res, result.status || 201, result);
      }

      if (!isSim && req.method === "PUT") {
        if (access !== "owner" && access !== "editor") {
          return sendJson(res, 403, { ok: false, error: "Somente visualização." });
        }
        const body = await readBody(req);
        if (typeof body.enabled === "boolean") {
          trip.inboundEmailEnabled = body.enabled;
        }
        if (typeof body.listId === "string") {
          trip.inboundListId = body.listId.trim().slice(0, 80);
        }
        if (typeof body.senderPolicy === "string" && INBOUND_SENDER_POLICIES.has(body.senderPolicy)) {
          trip.inboundSenderPolicy = body.senderPolicy;
        }
        if (body.allowedSenders !== undefined) {
          trip.inboundAllowedSenders = normalizeInboundAllowedSenders(body.allowedSenders);
        }
        if (typeof body.prefix === "string" && body.prefix.trim()) {
          const cleanPrefix = body.prefix
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/[\s_]+/g, "_")
            .replace(/[^a-z0-9_-]+/g, "")
            .replace(/_{2,}/g, "_")
            .replace(/^[_-]+|[_-]+$/g, "")
            .slice(0, 48)
            .replace(/[_-]+$/g, "");
          if (!cleanPrefix || cleanPrefix.replace(/[_-]/g, "").length < 3) {
            return sendJson(res, 400, { ok: false, error: "O prefixo deve ter ao menos 3 caracteres alfanuméricos." });
          }
          const candidate = `${cleanPrefix}@${INBOUND_CARD_DOMAIN}`;
          if (isInboundEmailTaken(candidate, trip.id)) {
            return sendJson(res, 409, { ok: false, error: "Este endereço de e-mail já está em uso por outro projeto." });
          }
          trip.inboundEmail = candidate;
        }
        trip.updatedAt = Date.now();
        saveDb();
        return sendJson(res, 200, {
          ok: true,
          inboundEmail: trip.inboundEmail,
          inboundEmailEnabled: trip.inboundEmailEnabled !== false,
          inboundListId: trip.inboundListId || "",
          inboundSenderPolicy: INBOUND_SENDER_POLICIES.has(trip.inboundSenderPolicy) ? trip.inboundSenderPolicy : "members",
          inboundAllowedSenders: normalizeInboundAllowedSenders(trip.inboundAllowedSenders)
        });
      }
    }

    const calTokenRotateMatch = pathname.match(/^\/api\/trips\/([a-zA-Z0-9_]+)\/cal-token$/);
    if (calTokenRotateMatch && req.method === "POST") {
      const auth = getAuthUser(req);
      if (!auth) return sendJson(res, 401, { ok: false, error: "Não autenticado." });
      const trip = db.trips[calTokenRotateMatch[1]];
      if (!trip) return sendJson(res, 404, { ok: false, error: "Viagem não encontrada." });
      if (!isTripOwnerUser(trip, auth.user)) return sendJson(res, 403, { ok: false, error: "Sem permissão." });
      trip.calToken = crypto.randomBytes(18).toString("hex");
      saveDb();
      return sendJson(res, 200, { ok: true, calToken: trip.calToken });
    }

    const calFeedMatch = pathname.match(/^\/api\/calendar\/([a-f0-9]{16,64})\.ics$/i);
    if (calFeedMatch && req.method === "GET") {
      const token = calFeedMatch[1].toLowerCase();
      // v218 (C-14): limite por IP e comparação do token em tempo constante
      const feedRl = checkRateLimit(`ics_feed:${getClientIp(req)}`, 120, 10 * 60 * 1000);
      if (!feedRl.allowed) {
        res.writeHead(429, { "Retry-After": String(feedRl.retryAfterSec || 60) });
        return res.end("Too many requests");
      }
      const tokenBuf = Buffer.from(token);
      const trip = Object.values(db.trips).find(t => {
        if (!t || t.deletedAt || typeof t.calToken !== "string") return false;
        const cand = Buffer.from(t.calToken.toLowerCase());
        return cand.length === tokenBuf.length && crypto.timingSafeEqual(cand, tokenBuf);
      });
      if (!trip) {
        res.writeHead(404);
        return res.end("Calendar not found");
      }
      const ics = buildTripIcs(trip);
      res.writeHead(200, {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `inline; filename="my_plan_${trip.id}.ics"`,
        "Cache-Control": "no-cache, no-store, must-revalidate"
      });
      return res.end(ics);
    }

    /* ---------- v103: rotas enterprise (IA do Projeto, auditoria, portal) ---------- */
    if (await getEnterpriseRoutes().handle(req, res, pathname, url)) return;

    /* ---------- v116: Bizagi Pro (IA multi-fonte para fluxogramas BPMN) ---------- */
    if (pathname.startsWith("/api/bizagi/") && await getBizagiRoutes().handle(req, res, pathname, url)) return;
    /* ---------- v155: Mapa Mental (IA a partir de ideia, áudio e documentos) ---------- */
    if (pathname.startsWith("/api/mindmap/") && await getMindmapRoutes().handle(req, res, pathname, url)) return;
    /* ---------- v192: enviar cópia de Visage (Bizagi) / Mapa Mental para outro usuário ---------- */
    if (pathname.startsWith("/api/diagram-shares") && await getDiagramShareRoutes().handle(req, res, pathname, url)) return;

    if (SERVE_STATIC && req.method === "GET") {
      return serveStaticFile(req, res, pathname);
    }

    res.writeHead(404, applySecurityHeaders(res));
    res.end("Not Found");
  } catch (err) {
    if (err?.code === "AI_GLOBAL_LIMIT" || err?.code === "AI_KEY_UNAVAILABLE") {
      return sendJson(res, 503, { ok: false, code: err.code, error: err.message });
    }
    /* v217 (C-15): erros de corpo viram 413/400 e nada é escrito se a resposta já começou. */
    if (res.headersSent || res.writableEnded) {
      console.error("Erro API após início da resposta:", err?.message || err);
      try { res.end(); } catch {}
      return;
    }
    if (err?.message === "PAYLOAD_TOO_LARGE") {
      return sendJson(res, 413, { ok: false, code: "PAYLOAD_TOO_LARGE", error: "Conteúdo grande demais para esta operação." });
    }
    if (err?.message === "INVALID_JSON") {
      return sendJson(res, 400, { ok: false, code: "INVALID_JSON", error: "Requisição inválida (JSON malformado)." });
    }
    console.error("Erro API:", err);
    auditLog("system.error", { ip: getClientIp(req), detail: String(err?.message || err).slice(0, 180) });
    sendJson(res, 500, { ok: false, error: "Erro interno no servidor." });
  }
});

let schedulerTimer = null;
function runSchedulerTick() {
  try {
    processExpiredDeletionRequests();
    const now = Date.now();
    let dirty = false;
    for (const [k, s] of Object.entries(db.sessions || {})) {
      if (!s || s.expiresAt < now) { delete db.sessions[k]; dirty = true; }
    }
    for (const [rk, r] of Object.entries(db.passwordResets || {})) {
      if (!r || r.expiresAt <= now) { delete db.passwordResets[rk]; dirty = true; }
    }
    for (const [tk, v] of walletPassTokens.entries()) {
      if (!v || v.expiresAt <= now) walletPassTokens.delete(tk);
    }
    pruneRateLimits();
    // v219 (A-16/M-14): arquivos temporários esquecidos e coleções vencidas
    try { if (pruneExpiredCollections(now)) dirty = true; } catch {}
    try { sweepTmpUploadsDir(now); } catch {}
    try { if (whatsAppRoutes && typeof whatsAppRoutes.sweepSpool === "function") whatsAppRoutes.sweepSpool(3 * 3600 * 1000); } catch {}
    if (dirty) saveDb();

    // v136: notificações proativas pelo WhatsApp e sincronização automática com o Google Agenda
    if (process.env.DISABLE_BACKGROUND_JOBS !== "1") {
      try { getWhatsApp().notifyTick().catch(() => {}); } catch {}
      try { getGcal().tick().catch(() => {}); } catch {}
      try { getCalendarImport().tick().catch(() => {}); } catch {}
    }

    if (BACKUP_INTERVAL_HOURS > 0 && Object.keys(db.users || {}).length > 0) {
      const existing = listBackups();
      const latestAt = existing[0]?.createdAt || 0;
      if (now - latestAt >= BACKUP_INTERVAL_HOURS * 3600 * 1000) {
        createBackup("scheduled");
      }
    }
  } catch {}
}

schedulerTimer = setInterval(runSchedulerTick, SCHEDULER_TICK_MS);
if (typeof schedulerTimer.unref === "function") schedulerTimer.unref();

/* v217 (C-09): ordem correta no deploy/restart — primeiro para de aceitar
   conexões e drena as requisições em voo, depois espera a escrita assíncrona
   em andamento, grava o que faltou e SÓ ENTÃO fecha o banco. Antes o banco
   era fechado primeiro e as gravações da drenagem (que já tinham respondido
   200 OK) eram descartadas em silêncio. */
let shuttingDown = false;
let shutdownFinished = false;
function finishShutdown() {
  if (shutdownFinished) return;
  shutdownFinished = true;
  Promise.resolve(dbWriteInFlight).catch(() => {}).finally(() => {
    if (dbDirty) { try { saveDbSync(); } catch (err) { console.error("[shutdown] falha ao gravar:", err?.message || err); } }
    if (storage && typeof storage.close === "function") { try { storage.close(); } catch {} }
    process.exit(0);
  });
}
const gracefulShutdown = () => {
  if (shuttingDown) return;
  shuttingDown = true;
  if (schedulerTimer) { clearInterval(schedulerTimer); schedulerTimer = null; }
  if (inboundSmtpServer) { try { inboundSmtpServer.close(); } catch {} inboundSmtpServer = null; }
  for (const set of notificationStreams.values()) {
    for (const r of set) { try { r.end(); } catch {} }
  }
  notificationStreams.clear();
  try { server.close(() => finishShutdown()); } catch { finishShutdown(); }
  try { if (typeof server.closeIdleConnections === "function") server.closeIdleConnections(); } catch {}
  setTimeout(finishShutdown, 3000).unref();
};
process.on("SIGINT", gracefulShutdown);
process.on("SIGTERM", gracefulShutdown);
/* v217 (C-15): erro não tratado → grava o que estiver pendente antes de sair (systemd reinicia). */
process.on("uncaughtException", err => {
  console.error("[fatal] uncaughtException:", err);
  if (dbDirty) { try { saveDbSync(); } catch {} }
  if (storage && typeof storage.close === "function") { try { storage.close(); } catch {} }
  process.exit(1);
});
process.on("unhandledRejection", reason => {
  console.error("[warn] unhandledRejection:", reason?.message || reason);
});
process.on("beforeExit", () => {
  if (dbDirty) { try { saveDbSync(); } catch {} }
  if (storage && typeof storage.close === "function") { try { storage.close(); } catch {} }
});

ensureAllTripsInboundEmails();

/* Migração de reparo (idempotente): grava identityGroupId em todas as contas e
   propaga o apelido já existente para o grupo inteiro de e-mails vinculados. */
(function repairIdentityGroups() {
  try {
    const r = Identity.syncIdentityGroups(db);
    invalidateIdentityCache();
    if (r.groupsChanged || r.nicknamesPropagated) {
      saveDb();
      console.log(`Conta unificada: ${r.groupsChanged} contas agrupadas, ${r.nicknamesPropagated} apelidos propagados.`);
    }
  } catch (err) {
    console.warn("Conta unificada: falha na migração de reparo —", err.message);
  }
})();

inboundSmtpServer = startInboundSmtpServer(INBOUND_SMTP_PORT);

// v208: gera as imagens de link (pt-BR e en-US) se faltarem ou se o Super Admin salvou textos de prévia
try {
  const needsEnImage = !fs.existsSync(path.join(BrandIcon.brandDir(DATA_DIR), "og-image-en.png"));
  if (BrandIcon.readShare(DATA_DIR).customized || needsEnImage) BrandIcon.refreshShareImages(DATA_DIR);
} catch (err) {
  console.warn("Prévia de links: falha ao regenerar as imagens —", err.message);
}

/* v219 (M-14): keep-alive maior que o do Nginx (60 s) evita 502 por conexão reaproveitada
   que o Node já fechou; headersTimeout precisa ser maior que o keepAliveTimeout. */
server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;

server.listen(PORT, HOST, () => {
  const sys = getGlobalConfig();
  console.log(`Ziza Server ativo em http://${HOST}:${PORT}`);
  console.log(`Storage: ${storage.engine} (${storage.filePath}) | Google OAuth: ${sys.googleClientId ? "Ativo" : "Não configurado"} | AES-256-GCM: Ativo`);
});
