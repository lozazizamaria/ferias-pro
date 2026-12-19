"use strict";

/* ==========================================================================
   Ziza — Camada de Persistência Zero-Dependências (SQLite WAL + JSON Fallback)
   Usa node:sqlite (DatabaseSync, nativo no Node >= 22.5) em modo WAL com
   migração automática de db.json, ou fallback transparente para db.json atômico.
   ========================================================================== */

const fs = require("node:fs");
const path = require("node:path");

/* v217 (A-24): chaves de topo gravadas em tabelas próprias; TODAS as demais
   chaves de topo do banco vão para kv_store (inclusive gcalSync, icsFeeds,
   aiUsage, aiKeyHealth e qualquer coleção futura) — nada some no restart. */
const TABLE_BACKED_KEYS = new Set(["users", "trips", "shares", "attachments", "sessions", "passwordResets", "auditLogs"]);

/* v217 (A-24): backups gravam o envelope { version: 2, createdAt, db: {...} }.
   Restaurar esse arquivo como db.json antes zerava o banco; agora é desembrulhado. */
function unwrapBackupEnvelope(raw) {
  if (raw && typeof raw === "object" && !Array.isArray(raw)
    && raw.db && typeof raw.db === "object" && !Array.isArray(raw.db)
    && raw.version !== undefined
    && !raw.users && (raw.db.users || raw.db.trips)) {
    return raw.db;
  }
  return raw;
}

function normalizeLoadedDb(raw, emptyDb) {
  const merged = Object.assign(emptyDb(), unwrapBackupEnvelope(raw) || {});
  if (!merged.users || typeof merged.users !== "object") merged.users = {};
  if (!merged.sessions || typeof merged.sessions !== "object") merged.sessions = {};
  if (!merged.trips || typeof merged.trips !== "object") merged.trips = {};
  if (!Array.isArray(merged.shares)) merged.shares = [];
  if (!merged.attachments || typeof merged.attachments !== "object") merged.attachments = {};
  if (!merged.passwordResets || typeof merged.passwordResets !== "object") merged.passwordResets = {};
  if (!Array.isArray(merged.admins)) merged.admins = [];
  if (!Array.isArray(merged.deletionRequests)) merged.deletionRequests = [];
  if (!Array.isArray(merged.notifications)) merged.notifications = [];
  if (!merged.systemSettings || typeof merged.systemSettings !== "object") merged.systemSettings = {};
  if (!Array.isArray(merged.auditLogs)) merged.auditLogs = [];
  if (!merged.meta || typeof merged.meta !== "object") merged.meta = {};
  if (!merged.qtPlanningF39 || typeof merged.qtPlanningF39 !== "object") merged.qtPlanningF39 = null;
  if (!Array.isArray(merged.userAssociations)) merged.userAssociations = [];
  if (!merged.emailVerifications || typeof merged.emailVerifications !== "object") merged.emailVerifications = {};
  if (!merged.billing || typeof merged.billing !== "object") merged.billing = {};
  if (!merged.whatsapp || typeof merged.whatsapp !== "object") merged.whatsapp = {};
  if (!merged.diagramShares || typeof merged.diagramShares !== "object" || Array.isArray(merged.diagramShares)) merged.diagramShares = {};
  return merged;
}

const EXPLICIT_KV_KEYS = new Set([
  "admins", "deletionRequests", "notifications", "systemSettings", "meta", "qtPlanningF39",
  "userAssociations", "emailVerifications", "billing", "whatsapp", "diagramShares"
]);

function tryLoadNodeSqlite() {
  try {
    const mod = require("node:sqlite");
    return mod && typeof mod.DatabaseSync === "function" ? mod : null;
  } catch {
    return null;
  }
}

function createJsonStorage({ dbFile, emptyDb }) {
  let tmpSeq = 0;

  function load() {
    try {
      if (fs.existsSync(dbFile)) {
        const parsed = JSON.parse(fs.readFileSync(dbFile, "utf8"));
        return normalizeLoadedDb(parsed, emptyDb);
      }
    } catch {}
    return emptyDb();
  }

  function saveSync(db) {
    fs.mkdirSync(path.dirname(dbFile), { recursive: true });
    const payload = JSON.stringify(db);
    const tmp = `${dbFile}.${process.pid}.${Date.now()}.${++tmpSeq}.tmp`;
    fs.writeFileSync(tmp, payload, { encoding: "utf8", mode: 0o600 }); // v145: banco legível só pelo dono
    fs.renameSync(tmp, dbFile);
  }

  async function saveAsync(db, isStale) {
    fs.mkdirSync(path.dirname(dbFile), { recursive: true });
    const payload = JSON.stringify(db);
    const tmp = `${dbFile}.${process.pid}.${Date.now()}.${++tmpSeq}.tmp`;
    await fs.promises.writeFile(tmp, payload, { encoding: "utf8", mode: 0o600 }); // v145: banco legível só pelo dono
    if (typeof isStale === "function" && isStale()) {
      await fs.promises.unlink(tmp).catch(() => {});
      return false;
    }
    await fs.promises.rename(tmp, dbFile);
    return true;
  }

  function close() {}

  return {
    engine: "json-atomic",
    filePath: dbFile,
    load,
    saveSync,
    saveAsync,
    close
  };
}

function createSqliteStorage({ sqliteFile, dbFile, emptyDb, DatabaseSync }) {
  fs.mkdirSync(path.dirname(sqliteFile), { recursive: true });
  const conn = new DatabaseSync(sqliteFile);
  /* v217 (A-24): banco SQLite legível só pelo dono do processo (como o db.json). */
  const tightenPerms = () => {
    for (const suffix of ["", "-wal", "-shm"]) {
      try { if (fs.existsSync(sqliteFile + suffix)) fs.chmodSync(sqliteFile + suffix, 0o600); } catch {}
    }
  };
  conn.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 8000;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT,
      data_json TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

    CREATE TABLE IF NOT EXISTS trips (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      mode TEXT,
      updated_at INTEGER,
      data_json TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_trips_owner ON trips(owner_id);

    CREATE TABLE IF NOT EXISTS shares (
      id TEXT PRIMARY KEY,
      trip_id TEXT,
      target_email TEXT,
      data_json TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_shares_trip ON shares(trip_id);

    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      trip_id TEXT,
      data_json TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_attachments_trip ON attachments(trip_id);

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT,
      expires_at INTEGER,
      data_json TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_exp ON sessions(expires_at);

    CREATE TABLE IF NOT EXISTS password_resets (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT,
      expires_at INTEGER,
      data_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      ts INTEGER,
      data_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS kv_store (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL
    );
  `);

  // A1: gravação incremental — cada tabela guarda um cache (chave → JSON persistido) e só
  // faz UPSERT do que mudou e DELETE do que sumiu. O audit log é append-only (nunca reescrito).
  const stmtUpsertUser = conn.prepare("INSERT INTO users (id, email, data_json) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET email = excluded.email, data_json = excluded.data_json");
  const stmtDelUser = conn.prepare("DELETE FROM users WHERE id = ?");
  const stmtUpsertTrip = conn.prepare("INSERT INTO trips (id, owner_id, mode, updated_at, data_json) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET owner_id = excluded.owner_id, mode = excluded.mode, updated_at = excluded.updated_at, data_json = excluded.data_json");
  const stmtDelTrip = conn.prepare("DELETE FROM trips WHERE id = ?");
  const stmtUpsertShare = conn.prepare("INSERT INTO shares (id, trip_id, target_email, data_json) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET trip_id = excluded.trip_id, target_email = excluded.target_email, data_json = excluded.data_json");
  const stmtDelShare = conn.prepare("DELETE FROM shares WHERE id = ?");
  const stmtUpsertAtt = conn.prepare("INSERT INTO attachments (id, trip_id, data_json) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET trip_id = excluded.trip_id, data_json = excluded.data_json");
  const stmtDelAtt = conn.prepare("DELETE FROM attachments WHERE id = ?");
  const stmtUpsertSess = conn.prepare("INSERT INTO sessions (token_hash, user_id, expires_at, data_json) VALUES (?, ?, ?, ?) ON CONFLICT(token_hash) DO UPDATE SET user_id = excluded.user_id, expires_at = excluded.expires_at, data_json = excluded.data_json");
  const stmtDelSess = conn.prepare("DELETE FROM sessions WHERE token_hash = ?");
  const stmtUpsertReset = conn.prepare("INSERT INTO password_resets (token_hash, user_id, expires_at, data_json) VALUES (?, ?, ?, ?) ON CONFLICT(token_hash) DO UPDATE SET user_id = excluded.user_id, expires_at = excluded.expires_at, data_json = excluded.data_json");
  const stmtDelReset = conn.prepare("DELETE FROM password_resets WHERE token_hash = ?");
  const stmtInsAudit = conn.prepare("INSERT INTO audit_logs (ts, data_json) VALUES (?, ?)");
  const stmtUpsertKv = conn.prepare("INSERT INTO kv_store (key, value_json) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json");
  const stmtGetKv = conn.prepare("SELECT value_json FROM kv_store WHERE key = ?");

  tightenPerms();

  const AUDIT_RETENTION_ROWS = Math.max(1000, Number(process.env.AUDIT_RETENTION_ROWS) || 50000);
  const AUDIT_LOAD_ROWS = 1000;

  let closed = false;
  // Caches do último estado persistido (preenchidos em load() e a cada save)
  const persisted = {
    users: new Map(), trips: new Map(), shares: new Map(), attachments: new Map(),
    sessions: new Map(), passwordResets: new Map(), kv: new Map()
  };
  const persistedAuditIds = new Set();
  let cachesPrimed = false;

  function primeCachesFromDisk() {
    for (const [tbl, key, cacheName] of [
      ["users", "id", "users"], ["trips", "id", "trips"], ["shares", "id", "shares"],
      ["attachments", "id", "attachments"], ["sessions", "token_hash", "sessions"],
      ["password_resets", "token_hash", "passwordResets"]
    ]) {
      persisted[cacheName].clear();
      for (const row of conn.prepare(`SELECT ${key} AS k, data_json FROM ${tbl}`).all()) {
        persisted[cacheName].set(row.k, row.data_json);
      }
    }
    persisted.kv.clear();
    for (const row of conn.prepare("SELECT key, value_json FROM kv_store").all()) persisted.kv.set(row.key, row.value_json);
    persistedAuditIds.clear();
    for (const row of conn.prepare(`SELECT data_json FROM audit_logs ORDER BY seq DESC LIMIT ${AUDIT_RETENTION_ROWS}`).all()) {
      try { const e = JSON.parse(row.data_json); if (e && e.id) persistedAuditIds.add(String(e.id)); } catch {}
    }
    cachesPrimed = true;
  }

  function syncTable(cache, entries, upsert, del) {
    const seen = new Set();
    let writes = 0;
    for (const [key, obj, extra] of entries) {
      seen.add(key);
      const json = JSON.stringify(obj);
      if (cache.get(key) === json) continue;
      upsert(key, json, extra);
      cache.set(key, json);
      writes++;
    }
    for (const key of [...cache.keys()]) {
      if (seen.has(key)) continue;
      del.run(key);
      cache.delete(key);
      writes++;
    }
    return writes;
  }

  function upsertKv(key, json) {
    if (persisted.kv.get(key) === json) return;
    stmtUpsertKv.run(key, json);
    persisted.kv.set(key, json);
  }

  function migrateAuditToAppendOnly(db) {
    // Formato antigo: tabela reescrita a cada save, mais novo primeiro e truncada em 500.
    // Reinsere em ordem cronológica (seq crescente = mais antigo → mais novo).
    const flag = stmtGetKv.get("__auditAppendOnly");
    if (flag) return;
    conn.exec("DELETE FROM audit_logs");
    persistedAuditIds.clear();
    const logs = Array.isArray(db.auditLogs) ? db.auditLogs.slice().reverse() : [];
    for (const entry of logs) {
      if (!entry) continue;
      if (!entry.id) entry.id = `aud_legacy_${entry.ts || 0}_${Math.random().toString(36).slice(2, 8)}`;
      stmtInsAudit.run(Number(entry.ts) || Date.now(), JSON.stringify(entry));
      persistedAuditIds.add(String(entry.id));
    }
    stmtUpsertKv.run("__auditAppendOnly", "1");
    persisted.kv.set("__auditAppendOnly", "1");
  }

  function saveSync(db) {
    if (closed) return;
    if (!cachesPrimed) primeCachesFromDisk();
    conn.exec("BEGIN IMMEDIATE");
    try {
      syncTable(persisted.users,
        Object.entries(db.users || {}).filter(([, u]) => u).map(([id, u]) => [id, u]),
        (id, json) => stmtUpsertUser.run(id, String(db.users[id]?.email || ""), json), stmtDelUser);
      syncTable(persisted.trips,
        Object.entries(db.trips || {}).filter(([, t]) => t).map(([id, t]) => [id, t]),
        (id, json) => { const t = db.trips[id]; stmtUpsertTrip.run(id, String(t.ownerId || ""), String(t.mode || "personal"), Number(t.updatedAt) || 0, json); },
        stmtDelTrip);
      let shIdx = 0;
      const shareRows = [];
      const shareById = new Map();
      for (const sh of (db.shares || [])) {
        if (!sh) continue;
        const shId = String(sh.id || `sh_${++shIdx}`);
        shareRows.push([shId, sh]);
        shareById.set(shId, sh);
      }
      syncTable(persisted.shares, shareRows,
        (id, json) => { const sh = shareById.get(id); stmtUpsertShare.run(id, String(sh.tripId || ""), String(sh.targetEmail || ""), json); },
        stmtDelShare);
      syncTable(persisted.attachments,
        Object.entries(db.attachments || {}).filter(([, a]) => a).map(([id, a]) => [id, a]),
        (id, json) => stmtUpsertAtt.run(id, String(db.attachments[id]?.tripId || ""), json), stmtDelAtt);
      syncTable(persisted.sessions,
        Object.entries(db.sessions || {}).filter(([, s]) => s).map(([tk, s]) => [tk, s]),
        (tk, json) => { const s = db.sessions[tk]; stmtUpsertSess.run(tk, String(s.userId || ""), Number(s.expiresAt) || 0, json); },
        stmtDelSess);
      syncTable(persisted.passwordResets,
        Object.entries(db.passwordResets || {}).filter(([, r]) => r).map(([tk, r]) => [tk, r]),
        (tk, json) => { const r = db.passwordResets[tk]; stmtUpsertReset.run(tk, String(r.userId || ""), Number(r.expiresAt) || 0, json); },
        stmtDelReset);

      // Audit log append-only: insere só entradas novas, do mais antigo para o mais novo
      migrateAuditToAppendOnly(db);
      const logs = Array.isArray(db.auditLogs) ? db.auditLogs : [];
      const fresh = [];
      for (const entry of logs) {
        if (!entry) continue;
        if (!entry.id) entry.id = `aud_${entry.ts || Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        if (persistedAuditIds.has(String(entry.id))) continue;
        fresh.push(entry);
      }
      for (let i = fresh.length - 1; i >= 0; i--) {
        stmtInsAudit.run(Number(fresh[i].ts) || Date.now(), JSON.stringify(fresh[i]));
        persistedAuditIds.add(String(fresh[i].id));
      }
      if (fresh.length) {
        conn.prepare(`DELETE FROM audit_logs WHERE seq <= (SELECT seq FROM audit_logs ORDER BY seq DESC LIMIT 1 OFFSET ${AUDIT_RETENTION_ROWS})`).run();
      }

      upsertKv("admins", JSON.stringify(Array.isArray(db.admins) ? db.admins : []));
      upsertKv("deletionRequests", JSON.stringify(Array.isArray(db.deletionRequests) ? db.deletionRequests : []));
      upsertKv("notifications", JSON.stringify(Array.isArray(db.notifications) ? db.notifications.slice(0, 2000) : []));
      upsertKv("systemSettings", JSON.stringify(db.systemSettings || {}));
      upsertKv("meta", JSON.stringify(db.meta || {}));
      upsertKv("qtPlanningF39", JSON.stringify(db.qtPlanningF39 || null));
      upsertKv("userAssociations", JSON.stringify(Array.isArray(db.userAssociations) ? db.userAssociations : []));
      upsertKv("emailVerifications", JSON.stringify(db.emailVerifications || {}));
      upsertKv("billing", JSON.stringify(db.billing || {}));
      upsertKv("whatsapp", JSON.stringify(db.whatsapp || {}));
      upsertKv("diagramShares", JSON.stringify(db.diagramShares || {}));
      /* v217 (C-08): qualquer outra chave de topo (gcalSync, icsFeeds, aiUsage, aiKeyHealth…) */
      for (const key of Object.keys(db || {})) {
        if (TABLE_BACKED_KEYS.has(key) || key.startsWith("__") || EXPLICIT_KV_KEYS.has(key)) continue;
        const val = db[key];
        if (val === undefined || typeof val === "function") continue;
        upsertKv(key, JSON.stringify(val));
      }
      upsertKv("__initialized", "1");

      conn.exec("COMMIT");
    } catch (err) {
      try { conn.exec("ROLLBACK"); } catch {}
      // Em caso de falha os caches podem ter divergido do disco: recarrega na próxima gravação
      cachesPrimed = false;
      throw err;
    }
  }

  async function saveAsync(db, isStale) {
    if (closed) return false;
    await new Promise(resolve => setImmediate(resolve));
    if (closed || (typeof isStale === "function" && isStale())) return false;
    saveSync(db);
    return true;
  }

  function load() {
    const initRow = conn.prepare("SELECT value_json FROM kv_store WHERE key = ?").get("__initialized");
    if (!initRow) {
      if (dbFile && fs.existsSync(dbFile)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(dbFile, "utf8"));
          const migrated = normalizeLoadedDb(parsed, emptyDb);
          saveSync(migrated);
          return migrated;
        } catch {}
      }
      return emptyDb();
    }

    const out = emptyDb();
    for (const row of conn.prepare("SELECT id, data_json FROM users").all()) {
      try { out.users[row.id] = JSON.parse(row.data_json); } catch {}
    }
    for (const row of conn.prepare("SELECT id, data_json FROM trips").all()) {
      try { out.trips[row.id] = JSON.parse(row.data_json); } catch {}
    }
    for (const row of conn.prepare("SELECT data_json FROM shares").all()) {
      try { out.shares.push(JSON.parse(row.data_json)); } catch {}
    }
    for (const row of conn.prepare("SELECT id, data_json FROM attachments").all()) {
      try { out.attachments[row.id] = JSON.parse(row.data_json); } catch {}
    }
    for (const row of conn.prepare("SELECT token_hash, data_json FROM sessions").all()) {
      try { out.sessions[row.token_hash] = JSON.parse(row.data_json); } catch {}
    }
    for (const row of conn.prepare("SELECT token_hash, data_json FROM password_resets").all()) {
      try { out.passwordResets[row.token_hash] = JSON.parse(row.data_json); } catch {}
    }
    // Append-only: seq crescente = cronológico. Memória recebe os mais recentes primeiro.
    // Formato antigo (sem a flag) gravava o mais novo primeiro — mantém a ordem original.
    const appendOnly = Boolean(stmtGetKv.get("__auditAppendOnly"));
    const auditSql = appendOnly
      ? `SELECT data_json FROM audit_logs ORDER BY seq DESC LIMIT ${AUDIT_LOAD_ROWS}`
      : `SELECT data_json FROM audit_logs ORDER BY seq ASC LIMIT ${AUDIT_LOAD_ROWS}`;
    for (const row of conn.prepare(auditSql).all()) {
      try { out.auditLogs.push(JSON.parse(row.data_json)); } catch {}
    }
    for (const row of conn.prepare("SELECT key, value_json FROM kv_store").all()) {
      if (row.key === "admins") { try { out.admins = JSON.parse(row.value_json); } catch {} }
      else if (row.key === "deletionRequests") { try { out.deletionRequests = JSON.parse(row.value_json); } catch {} }
      else if (row.key === "notifications") { try { out.notifications = JSON.parse(row.value_json); } catch {} }
      else if (row.key === "systemSettings") { try { out.systemSettings = JSON.parse(row.value_json); } catch {} }
      else if (row.key === "meta") { try { out.meta = JSON.parse(row.value_json); } catch {} }
      else if (row.key === "qtPlanningF39") { try { out.qtPlanningF39 = JSON.parse(row.value_json); } catch {} }
      else if (row.key === "userAssociations") { try { out.userAssociations = JSON.parse(row.value_json); } catch {} }
      else if (row.key === "emailVerifications") { try { out.emailVerifications = JSON.parse(row.value_json); } catch {} }
      else if (row.key === "billing") { try { out.billing = JSON.parse(row.value_json); } catch {} }
      else if (row.key === "whatsapp") { try { out.whatsapp = JSON.parse(row.value_json); } catch {} }
      else if (row.key === "diagramShares") { try { out.diagramShares = JSON.parse(row.value_json); } catch {} }
      else if (!row.key.startsWith("__") && !TABLE_BACKED_KEYS.has(row.key)) {
        /* v217 (C-08): chaves genéricas (gcalSync, icsFeeds, aiUsage, aiKeyHealth…) */
        try { out[row.key] = JSON.parse(row.value_json); } catch {}
      }
    }
    primeCachesFromDisk();
    return normalizeLoadedDb(out, emptyDb);
  }

  function close() {
    if (closed) return;
    closed = true;
    try { conn.exec("PRAGMA wal_checkpoint(TRUNCATE);"); } catch {}
    try { conn.close(); } catch {}
    tightenPerms();
  }

  return {
    engine: "sqlite-wal",
    filePath: sqliteFile,
    load,
    saveSync,
    saveAsync,
    close
  };
}

function createStorage({ dataDir, dbFile, sqliteFile, emptyDb, preferredEngine = "" }) {
  const pref = String(preferredEngine || "").trim().toLowerCase();
  const targetSqlite = sqliteFile || path.join(dataDir, "db.sqlite");
  if (pref !== "json") {
    const sqlite = tryLoadNodeSqlite();
    if (sqlite) {
      return createSqliteStorage({ sqliteFile: targetSqlite, dbFile, emptyDb, DatabaseSync: sqlite.DatabaseSync });
    }
  }
  return createJsonStorage({ dbFile, emptyDb });
}

module.exports = { createStorage };
