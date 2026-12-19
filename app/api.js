/* ===== Cliente API (Auth, Multi-Planejamentos, Modos, Compartilhamento, Anexos e Sync) — Ziza ===== */
(function () {
  const ACTIVE_TRIP_KEY = "ferias-pro-active-trip";
  const ACTIVE_PRO_TRIP_KEY = "myplan-active-trip-pro";
  const LOCAL_TRIPS_KEY = "ferias-pro-local-trips-v2";

  let serverAvailable = false;
  let serverCaps = { hasGemini: false, hasMaps: false, hasWallet: false };
  let googleClientId = "";
  let currentUser = null;
  let status = "checking"; // checking | synced | syncing | unauth | offline | local_only
  let currentRevision = 0;
  let currentUpdatedAt = 0;
  let pollTimer = null;
  let pollListenersBound = false;
  let pollCheck = null; // v167: a conversa com a IA pede uma conferência imediata depois de mexer nos cartões
  let pushTimer = null;
  let listeners = [];

  function notify() {
    const info = { status, serverAvailable, googleClientId, currentUser, currentRevision, currentUpdatedAt };
    listeners.forEach(fn => fn(info));
  }

  function onStatus(fn) {
    listeners.push(fn);
    notify();
  }

  async function req(url, opts = {}) {
    const isAi = String(url || "").includes("/api/ai/");
    const timeoutMs = Number(opts.timeoutMs) || (isAi ? 65000 : 25000);
    const fetcher = window.MyPlanUtils?.fetchWithTimeout || ((u, o) => fetch(u, o));
    const activeLang = window.MyPlanI18n?.getLang?.() || "";
    const res = await fetcher(url, {
      credentials: "same-origin",
      cache: "no-store",
      ...opts,
      headers: {
        ...(opts.body ? { "Content-Type": "application/json" } : {}),
        ...(activeLang ? { "X-MyPlan-Lang": activeLang } : {}),
        ...(opts.headers || {})
      }
    }, timeoutMs);
    const isOfflineCached = res.headers.get("X-Offline-Cache") === "1";
    let data = null;
    try { data = await res.json(); } catch {}
    if (isOfflineCached && currentUser && status !== "offline") {
      status = "offline";
      notify();
    } else if (!isOfflineCached && res.ok && currentUser && status === "offline") {
      status = "synced";
      notify();
    }
    return { ok: res.ok, status: res.status, offlineCached: isOfflineCached, data };
  }

  /* v217 (A-20): ao sair (ou sessão expirada) apaga o cache de leituras da conta
     no navegador — o próximo usuário do mesmo aparelho não vê dados do anterior. */
  async function purgeUserDataCaches() {
    try {
      if (typeof caches !== "undefined" && caches.keys) {
        const keys = await caches.keys();
        await Promise.all(keys.filter(k => /^my-plan-data-/.test(k)).map(k => caches.delete(k).catch(() => false)));
      }
    } catch {}
    try { navigator.serviceWorker?.controller?.postMessage({ type: "PURGE_USER_DATA" }); } catch {}
  }

  /* v217 (C-10): a fila offline pausa em 401 e retoma assim que a pessoa entra de novo. */
  let syncPausedForAuth = false;
  function resumeSyncAfterAuth() {
    syncPausedForAuth = false;
    setTimeout(() => { try { flushPendingSaves(); } catch {} }, 800);
  }

  async function initServer() {
    try {
      const r = await req("/api/auth/config");
      if (!r.ok || !r.data?.ok) throw new Error("NO_SERVER");
      serverAvailable = true;
      googleClientId = r.data.googleClientId || "";
      serverCaps = {
        hasGemini: Boolean(r.data.hasGemini),
        hasMaps: Boolean(r.data.hasMaps),
        hasWallet: Boolean(r.data.hasWallet),
        hasEmailSender: Boolean(r.data.hasEmailSender)
      };
      const me = await req("/api/auth/me");
      if (me.ok && me.data?.user) {
        currentUser = me.data.user;
        status = "synced";
      } else {
        currentUser = null;
        status = "unauth";
        if (me.status === 401) purgeUserDataCaches();
      }
      notify();
      return { serverAvailable: true, googleClientId, user: currentUser, caps: serverCaps };
    } catch {
      serverAvailable = false;
      status = "local_only";
      notify();
      return { serverAvailable: false, googleClientId: "", user: null };
    }
  }

  async function login(email, password) {
    const r = await req("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
    if (!r.ok) throw new Error(r.data?.error || "Falha ao entrar.");
    currentUser = r.data.user;
    status = "synced";
    notify();
    resumeSyncAfterAuth();
    return r.data;
  }

  function referralCode() {
    try { return localStorage.getItem("myplan-ref") || ""; } catch { return ""; }
  }

  /* ---------- Monetização (v119) ---------- */
  async function billingCall(url, method = "GET", payload) {
    const r = await req(url, { method, ...(payload !== undefined ? { body: JSON.stringify(payload) } : {}) });
    if (!r.ok && !r.data) throw new Error("Falha de comunicação com o servidor.");
    return { ok: r.ok, status: r.status, ...(r.data || {}) };
  }
  const billingPublic = () => billingCall("/api/billing/public");
  const billingMe = () => billingCall("/api/billing/me");
  const billingCheckout = payload => billingCall("/api/billing/checkout", "POST", payload);
  const billingSimulate = (id, result) => billingCall(`/api/billing/checkout/${encodeURIComponent(id)}/simulate`, "POST", { result });
  const billingCheckoutStatus = id => billingCall(`/api/billing/checkout/${encodeURIComponent(id)}`);
  const billingPortal = () => billingCall("/api/billing/portal", "POST", {});
  const billingTrial = () => billingCall("/api/billing/trial", "POST", {});
  const billingCancel = (resume = false) => billingCall(resume ? "/api/billing/resume" : "/api/billing/cancel", "POST", {});
  const billingSetTeam = members => billingCall("/api/billing/team", "PUT", { members });
  // v153: reenviar o e-mail de confirmação (libera os créditos de boas-vindas)
  const resendEmailVerification = () => billingCall("/api/auth/verify-email/resend", "POST", {});
  const adminBilling = () => billingCall("/api/admin/billing");
  const adminSaveBilling = (config, reset = false) => billingCall("/api/admin/billing/config", "PUT", reset ? { reset: true } : { config });
  const adminBillingGrant = payload => billingCall("/api/admin/billing/grant", "POST", payload);

  async function register(name, email, password) {
    const r = await req("/api/auth/register", { method: "POST", body: JSON.stringify({ name, email, password, ref: referralCode() }) });
    if (!r.ok) throw new Error(r.data?.error || "Falha ao cadastrar.");
    currentUser = r.data.user;
    status = "synced";
    notify();
    resumeSyncAfterAuth();
    return r.data;
  }

  async function loginGoogle(credential) {
    const r = await req("/api/auth/google", { method: "POST", body: JSON.stringify({ credential, ref: referralCode() }) });
    if (!r.ok) throw new Error(r.data?.error || "Falha no login Google.");
    currentUser = r.data.user;
    status = "synced";
    notify();
    resumeSyncAfterAuth();
    return r.data;
  }

  async function changePassword(payload) {
    if (!serverAvailable) throw new Error("Alteração de senha requer servidor online.");
    const r = await req("/api/auth/password", { method: "POST", body: JSON.stringify(payload) });
    if (!r.ok) throw new Error(r.data?.error || "Falha ao atualizar a senha.");
    currentUser = r.data.user;
    notify();
    return r.data;
  }

  async function forgotPassword(email) {
    if (!serverAvailable) throw new Error("Recuperação de senha requer servidor online.");
    const r = await req("/api/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) });
    if (!r.ok) throw new Error(r.data?.error || "Falha ao enviar e-mail de redefinição.");
    return r.data;
  }

  async function validateResetToken(token) {
    if (!serverAvailable) throw new Error("Servidor offline.");
    const r = await req(`/api/auth/reset-password/validate?token=${encodeURIComponent(token || "")}`);
    if (!r.ok) throw new Error(r.data?.error || "Link de redefinição inválido ou expirado.");
    return r.data;
  }

  async function resetPassword(token, newPassword, confirmPassword) {
    if (!serverAvailable) throw new Error("Servidor offline.");
    const r = await req("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ token, newPassword, confirmPassword })
    });
    if (!r.ok) throw new Error(r.data?.error || "Falha ao redefinir a senha.");
    currentUser = r.data.user;
    status = "synced";
    notify();
    resumeSyncAfterAuth();
    return r.data;
  }

  /* ---------- Admin ---------- */
  async function adminOverview() {
    if (!serverAvailable) throw new Error("Servidor offline.");
    const r = await req("/api/admin/overview");
    if (!r.ok) throw new Error(r.data?.error || "Sem permissão de administrador.");
    return r.data;
  }

  async function adminGetUser(userId) {
    if (!serverAvailable) throw new Error("Servidor offline.");
    const r = await req(`/api/admin/users/${encodeURIComponent(userId)}`);
    if (!r.ok) throw new Error(r.data?.error || "Erro ao carregar detalhes do usuário.");
    return r.data;
  }

  /* v194: o próprio usuário exclui a conta (senha, ou "EXCLUIR" em contas só-Google) */
  async function deleteOwnAccount({ password = "", confirm = "" } = {}) {
    if (!serverAvailable) throw new Error("Servidor offline.");
    const r = await req("/api/me/account", { method: "DELETE", body: JSON.stringify({ password, confirm }) });
    if (!r.ok) throw new Error(r.data?.error || "Não foi possível excluir a conta.");
    return r.data;
  }

  async function adminDeleteUser(userId) {
    if (!serverAvailable) throw new Error("Servidor offline.");
    const r = await req(`/api/admin/users/${encodeURIComponent(userId)}`, { method: "DELETE" });
    if (!r.ok) throw new Error(r.data?.error || "Erro ao excluir usuário.");
    return r.data;
  }

  async function adminSetDelegate(email, action = "add") {
    if (!serverAvailable) throw new Error("Servidor offline.");
    const r = await req("/api/admin/delegates", { method: "POST", body: JSON.stringify({ email, action }) });
    if (!r.ok) throw new Error(r.data?.error || "Erro ao atualizar administradores.");
    return r.data;
  }

  async function adminSeedDemo() {
    if (!serverAvailable) throw new Error("Servidor offline.");
    const r = await req("/api/admin/seed-demo", { method: "POST" });
    if (!r.ok) throw new Error(r.data?.error || "Erro ao gerar usuário fictício.");
    return r.data;
  }

  async function listSessions() {
    if (!serverAvailable) return { ok: true, sessions: [] };
    const r = await req("/api/auth/sessions");
    if (!r.ok) throw new Error(r.data?.error || "Erro ao carregar sessões.");
    return r.data;
  }

  async function revokeOtherSessions() {
    if (!serverAvailable) throw new Error("Servidor offline.");
    const r = await req("/api/auth/sessions/revoke-others", { method: "POST" });
    if (!r.ok) throw new Error(r.data?.error || "Erro ao encerrar outras sessões.");
    return r.data;
  }

  async function revokeSession(id) {
    if (!serverAvailable) throw new Error("Servidor offline.");
    const r = await req(`/api/auth/sessions/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!r.ok) throw new Error(r.data?.error || "Erro ao encerrar sessão.");
    return r.data;
  }

  async function adminAudit(limit = 120) {
    if (!serverAvailable) throw new Error("Servidor offline.");
    const r = await req(`/api/admin/audit?limit=${encodeURIComponent(String(limit))}`);
    if (!r.ok) throw new Error(r.data?.error || "Erro ao carregar logs de auditoria.");
    return r.data;
  }

  async function adminGetSystemSettings() {
    if (!serverAvailable) throw new Error("Servidor offline.");
    const r = await req("/api/admin/system-settings");
    if (!r.ok) throw new Error(r.data?.error || "Erro ao carregar credenciais globais.");
    return r.data;
  }

  async function adminSaveSystemSettings(payload) {
    if (!serverAvailable) throw new Error("Servidor offline.");
    const r = await req("/api/admin/system-settings", { method: "PUT", body: JSON.stringify(payload || {}) });
    if (!r.ok) throw new Error(r.data?.error || "Erro ao salvar credenciais globais.");
    return r.data;
  }

  async function adminTestGemini(which) {
    if (!serverAvailable) throw new Error("Servidor offline.");
    const r = await req("/api/admin/test-gemini", { method: "POST", body: JSON.stringify({ which }), timeoutMs: 60000 });
    if (r.status === 401 || r.status === 403) throw new Error(r.data?.error || "Sem permissão.");
    return r.data || { ok: false, error: "Sem resposta do servidor." };
  }

  async function adminTestSmtp(to) {
    if (!serverAvailable) throw new Error("Servidor offline.");
    const r = await req("/api/admin/test-smtp", { method: "POST", body: JSON.stringify({ to }) });
    if (!r.ok) throw new Error(r.data?.error || "Falha ao testar envio de e-mail.");
    return r.data;
  }

  async function adminListBackups() {
    if (!serverAvailable) throw new Error("Servidor offline.");
    const r = await req("/api/admin/backups");
    if (!r.ok) throw new Error(r.data?.error || "Erro ao listar backups.");
    return r.data;
  }

  async function adminCreateBackup() {
    if (!serverAvailable) throw new Error("Servidor offline.");
    const r = await req("/api/admin/backups", { method: "POST" });
    if (!r.ok) throw new Error(r.data?.error || "Erro ao gerar backup.");
    return r.data;
  }

  function adminBackupDownloadHref(filename) {
    return `/api/admin/backups/${encodeURIComponent(filename)}/download`;
  }

  async function logout() {
    if (serverAvailable) await req("/api/auth/logout", { method: "POST" }).catch(() => {});
    currentUser = null;
    status = serverAvailable ? "unauth" : "local_only";
    clearInterval(pollTimer);
    await purgeUserDataCaches();
    notify();
  }

  /* ---------- Viagens ---------- */
  async function listTrips() {
    if (!serverAvailable) return loadLocalTripsIndex();
    const r = await req("/api/trips");
    if (!r.ok) throw new Error(r.data?.error || "Erro ao listar férias.");
    return r.data;
  }

  async function getCrossings() {
    if (!serverAvailable) return { ok: true, trips: [] };
    const r = await req("/api/crossings");
    if (!r.ok) throw new Error(r.data?.error || "Erro ao carregar viagens para cruzamento.");
    return r.data;
  }

  async function createTrip(name, data, gmapsKey = "", mode = "") {
    const resolvedMode = (mode === "professional" || data?.mode === "professional") ? "professional" : "personal";
    if (data && typeof data === "object") data.mode = resolvedMode;
    if (!serverAvailable) {
      const store = getLocalStore();
      const id = "local_" + Math.random().toString(36).slice(2, 10);
      store[id] = { id, name, mode: resolvedMode, role: "owner", updatedAt: Date.now(), revision: 1, data, gmapsKey };
      saveLocalStore(store);
      return store[id];
    }
    const r = await req("/api/trips", { method: "POST", body: JSON.stringify({ name, mode: resolvedMode, data, gmapsKey }) });
    if (!r.ok) throw new Error(r.data?.error || "Erro ao criar planejamento.");
    return r.data.trip;
  }

  async function getTrip(tripId) {
    if (!serverAvailable) {
      const store = getLocalStore();
      return { trip: store[tripId] || null, shares: [] };
    }
    const r = await req(`/api/trips/${encodeURIComponent(tripId)}`);
    if (!r.ok) throw new Error(r.data?.error || "Erro ao carregar viagem.");
    currentRevision = r.data.trip.revision || 1;
    currentUpdatedAt = r.data.trip.updatedAt || 0;
    rememberBase(tripId, r.data.trip.revision || 1, r.data.trip.data);
    status = pendingCount() ? "offline" : "synced";
    notify();
    return r.data;
  }

  /* ---------- v158: gravação segura — envia o que mudou por cartão e guarda na fila sem internet ---------- */
  const PENDING_KEY = "ziza-pending-saves-v1";
  const syncBase = new Map(); // tripId -> { rev, cards: Map(id -> json), keys: Map(key -> json) }
  const stableJson = v => { try { return JSON.stringify(v === undefined ? null : v); } catch { return ""; } };
  function rememberBase(tripId, rev, data) {
    if (!tripId || !data || typeof data !== "object") return;
    const cards = new Map();
    (Array.isArray(data.activities) ? data.activities : []).forEach(a => { if (a && a.id) cards.set(String(a.id), stableJson(a)); });
    const keys = new Map();
    Object.keys(data).forEach(k => { if (k !== "activities") keys.set(k, stableJson(data[k])); });
    syncBase.set(tripId, { rev: Number(rev) || 0, cards, keys });
  }
  /** O que mudou desde a última versão vinda do servidor (null = sem base conhecida). */
  function diffAgainstBase(tripId, data) {
    const base = syncBase.get(tripId);
    if (!base || !data || typeof data !== "object") return null;
    const cards = [], deleted = [], keys = [];
    const seen = new Set();
    (Array.isArray(data.activities) ? data.activities : []).forEach(a => {
      if (!a || !a.id) return;
      const id = String(a.id);
      seen.add(id);
      if (base.cards.get(id) !== stableJson(a)) cards.push(id);
    });
    base.cards.forEach((_, id) => { if (!seen.has(id)) deleted.push(id); });
    const allKeys = new Set([...Object.keys(data).filter(k => k !== "activities"), ...base.keys.keys()]);
    allKeys.forEach(k => { if (base.keys.get(k) !== stableJson(data[k])) keys.push(k); });
    /* v219 (A-20): para as coleções que não são cartões, informa item a item o que mudou
       e o que foi apagado — o servidor junta com o que outras pessoas salvaram. */
    const items = {};
    MERGEABLE_COLLECTIONS.forEach(path => {
      const [k, sub] = path.split(".");
      if (!keys.includes(k)) return;
      let baseVal = null;
      try { baseVal = JSON.parse(base.keys.get(k) || "null"); } catch { baseVal = null; }
      const pick = v => (sub ? (v && typeof v === "object" && !Array.isArray(v) ? v[sub] : undefined) : v);
      const cur = pick(data[k]);
      if (!Array.isArray(cur)) return;
      const d = diffCollectionItems(pick(baseVal), cur);
      if (d.changed.length || d.deleted.length) items[path] = d;
    });
    return { baseRevision: base.rev, changes: { cards, deleted, keys, items } };
  }
  const MERGEABLE_COLLECTIONS = ["richDocs", "mindmaps", "bizagi", "raid", "automations", "checklist", "trash", "splitwise.participants", "splitwise.expenses", "splitwise.settlements"];
  function diffCollectionItems(baseArr, curArr) {
    const isItem = x => x && typeof x === "object" && !Array.isArray(x) && x.id !== undefined && x.id !== null && String(x.id) !== "";
    const baseMap = new Map((Array.isArray(baseArr) ? baseArr : []).filter(isItem).map(x => [String(x.id), stableJson(x)]));
    const changed = [];
    const seen = new Set();
    curArr.forEach(x => {
      if (!isItem(x)) return;
      const id = String(x.id);
      seen.add(id);
      if (baseMap.get(id) !== stableJson(x)) changed.push(id);
    });
    const deleted = [...baseMap.keys()].filter(id => !seen.has(id));
    return { changed, deleted };
  }
  /** Junta as alterações por item de duas gravações seguidas (a mais nova vence). */
  function mergeItemChanges(older, newer) {
    const out = {};
    const paths = new Set([...Object.keys(older || {}), ...Object.keys(newer || {})]);
    paths.forEach(p => {
      const o = (older || {})[p] || { changed: [], deleted: [] };
      const n = (newer || {})[p] || { changed: [], deleted: [] };
      const nDel = new Set(n.deleted || []);
      const nChg = new Set(n.changed || []);
      const changed = [...new Set([...(o.changed || []).filter(id => !nDel.has(id)), ...(n.changed || [])])];
      const deleted = [...new Set([...(o.deleted || []).filter(id => !nChg.has(id)), ...(n.deleted || [])])];
      out[p] = { changed, deleted };
    });
    return out;
  }
  const mergeIds = (a = [], b = []) => [...new Set([...(a || []), ...(b || [])])];
  function readPending() { try { return JSON.parse(localStorage.getItem(PENDING_KEY) || "{}") || {}; } catch { return {}; } }
  function writePending(p) {
    try {
      if (Object.keys(p).length) localStorage.setItem(PENDING_KEY, JSON.stringify(p));
      else localStorage.removeItem(PENDING_KEY);
    } catch {}
  }
  function pendingCount() { return Object.keys(readPending()).length; }
  function queueSave(tripId, payload, diff) {
    const p = readPending();
    const prev = p[tripId];
    const changes = diff ? diff.changes : null;
    p[tripId] = {
      payload,
      baseRevision: prev?.baseRevision || diff?.baseRevision || 0,
      changes: prev?.changes && changes
        ? { cards: mergeIds(prev.changes.cards, changes.cards), deleted: mergeIds(prev.changes.deleted, changes.deleted), keys: mergeIds(prev.changes.keys, changes.keys), items: mergeItemChanges(prev.changes.items, changes.items) }
        : (changes || prev?.changes || null),
      queuedAt: Date.now(),
      ownerId: currentUser?.id || prev?.ownerId || ""
    };
    writePending(p);
  }
  let remoteUpdateHandler = null;
  /* v217 (C-10): 401 (sessão expirou), 408, 429 e 5xx são temporários — a alteração
     fica na fila em vez de ser descartada. Só 400/403/404/409/413… descartam. */
  const isRetryableStatus = st => st === 401 || st === 408 || st === 429 || (Number(st) >= 500 && Number(st) <= 599);
  const isNetworkFailure = err => !err || err.name === "TypeError" || err.name === "AbortError" || /Failed to fetch|NetworkError|network|Load failed|timeout/i.test(String(err.message || ""));

  async function sendTripPut(tripId, payload, diff) {
    const body = diff ? { ...payload, baseRevision: diff.baseRevision, changes: diff.changes } : payload;
    const r = await req(`/api/trips/${encodeURIComponent(tripId)}`, { method: "PUT", body: JSON.stringify(body) });
    if (!r.ok) {
      const e = new Error(r.data?.error || "Erro ao salvar.");
      e.httpStatus = r.status;
      throw e;
    }
    currentRevision = r.data.revision;
    currentUpdatedAt = r.data.updatedAt;
    if (r.data.merged) {
      // Outra pessoa salvou antes: o servidor juntou por cartão. Busca a versão final.
      try {
        const full = await getTrip(tripId);
        if (full?.trip && remoteUpdateHandler) remoteUpdateHandler(full, { merged: true });
      } catch {}
    } else {
      rememberBase(tripId, r.data.revision, payload.data);
    }
    return r.data;
  }

  let flushing = false;
  async function flushPendingSaves() {
    if (flushing || !serverAvailable || !currentUser || syncPausedForAuth) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    const p = readPending();
    const ids = Object.keys(p);
    if (!ids.length) return;
    flushing = true;
    try {
      for (const tripId of ids) {
        const item = p[tripId];
        // Alterações feitas por outra conta neste aparelho esperam o dono entrar de novo.
        if (item?.ownerId && currentUser?.id && item.ownerId !== currentUser.id) continue;
        try {
          const diff = item.changes ? { baseRevision: item.baseRevision, changes: item.changes } : diffAgainstBase(tripId, item.payload?.data);
          await sendTripPut(tripId, item.payload, diff);
          const cur = readPending();
          if (cur[tripId] && cur[tripId].queuedAt === item.queuedAt) { delete cur[tripId]; writePending(cur); }
        } catch (err) {
          if (err.httpStatus === 401) { syncPausedForAuth = true; break; }
          if (isNetworkFailure(err) || isRetryableStatus(err.httpStatus)) break;
          // Recusado de vez (sem permissão, projeto apagado): não fica tentando para sempre.
          const cur = readPending();
          delete cur[tripId];
          writePending(cur);
          console.warn("[sync] alteração descartada:", tripId, err.message);
        }
      }
    } finally {
      flushing = false;
      status = pendingCount() ? "offline" : "synced";
      notify();
    }
  }
  if (typeof window !== "undefined") {
    window.addEventListener("online", () => setTimeout(flushPendingSaves, 800));
    setInterval(() => { if (pendingCount()) flushPendingSaves(); }, 20000);
  }

  async function updateTrip(tripId, payload) {
    if (!serverAvailable) {
      const store = getLocalStore();
      if (store[tripId]) {
        Object.assign(store[tripId], payload, { updatedAt: Date.now(), revision: (store[tripId].revision || 1) + 1 });
        saveLocalStore(store);
      }
      return { ok: true };
    }
    status = "syncing";
    notify();
    const pend = readPending()[tripId];
    let diff = diffAgainstBase(tripId, payload?.data);
    if (pend) {
      // Ainda há alterações antigas na fila: envia tudo junto, a partir da mesma base.
      const merged = { cards: mergeIds(pend.changes?.cards, diff?.changes.cards), deleted: mergeIds(pend.changes?.deleted, diff?.changes.deleted), keys: mergeIds(pend.changes?.keys, diff?.changes.keys), items: mergeItemChanges(pend.changes?.items, diff?.changes.items) };
      diff = { baseRevision: pend.baseRevision || diff?.baseRevision || 0, changes: merged };
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      queueSave(tripId, payload, diff);
      status = "offline";
      notify();
      return { ok: true, queued: true };
    }
    try {
      const out = await sendTripPut(tripId, payload, diff);
      if (pend) { const cur = readPending(); delete cur[tripId]; writePending(cur); }
      status = pendingCount() ? "offline" : "synced";
      notify();
      return out;
    } catch (err) {
      if (isNetworkFailure(err) || isRetryableStatus(err.httpStatus)) {
        queueSave(tripId, payload, diff);
        if (err.httpStatus === 401) syncPausedForAuth = true;
        status = "offline";
        notify();
        return { ok: true, queued: true };
      }
      status = "synced";
      notify();
      throw err;
    }
  }

  async function deleteTrip(tripId) {
    if (!serverAvailable) {
      const store = getLocalStore();
      delete store[tripId];
      saveLocalStore(store);
      return { ok: true };
    }
    const r = await req(`/api/trips/${encodeURIComponent(tripId)}`, { method: "DELETE" });
    if (!r.ok) throw new Error(r.data?.error || "Erro ao excluir.");
    return r.data;
  }

  // v186: unificação de cartões vinculados (o servidor arquiva os absorvidos; desfazer é possível)
  async function linkedCardGroup(tripId, cardId) {
    if (!serverAvailable) throw new Error("Servidor indisponível.");
    const r = await req(`/api/trips/${encodeURIComponent(tripId)}/cards/${encodeURIComponent(cardId)}/link-group`);
    if (!r.ok) throw new Error(r.data?.error || "Erro ao listar cartões vinculados.");
    return Array.isArray(r.data?.cards) ? r.data.cards : [];
  }
  /** opts (v199): { mode: "checklist", fitDates: true } — une os cartões como itens vinculados do principal. */
  async function mergeLinkedCards(tripId, principalId, absorbedIds, opts = {}) {
    if (!serverAvailable) throw new Error("Servidor indisponível.");
    const r = await req(`/api/trips/${encodeURIComponent(tripId)}/cards/merge`, {
      method: "POST",
      body: JSON.stringify({ principalId, absorbedIds, ...(opts && typeof opts === "object" ? opts : {}) })
    });
    if (!r.ok) throw new Error(r.data?.error || "Erro ao unificar cartões.");
    return r.data;
  }
  /** v197: junta conteúdo no projeto — { data, dedupeKey } (Trello) ou { sourceIds, name } (unificar projetos). */
  async function absorbIntoTrip(tripId, payload) {
    if (!serverAvailable) throw new Error("Servidor indisponível.");
    const r = await req(`/api/trips/${encodeURIComponent(tripId)}/absorb`, { method: "POST", body: JSON.stringify(payload || {}) });
    if (!r.ok) throw new Error(r.data?.error || "Erro ao juntar os projetos.");
    return r.data;
  }
  async function unmergeLinkedCards(tripId, principalId, mergeId) {
    if (!serverAvailable) throw new Error("Servidor indisponível.");
    const r = await req(`/api/trips/${encodeURIComponent(tripId)}/cards/${encodeURIComponent(principalId)}/unmerge`, {
      method: "POST",
      body: JSON.stringify({ mergeId })
    });
    if (!r.ok) throw new Error(r.data?.error || "Erro ao desfazer a unificação.");
    return r.data;
  }

  async function requestTripDeletion(tripId) {
    if (!serverAvailable) throw new Error("Servidor indisponível.");
    const r = await req(`/api/trips/${encodeURIComponent(tripId)}/deletion-request`, {
      method: "POST",
      body: JSON.stringify({})
    });
    if (!r.ok) throw new Error(r.data?.error || "Erro ao solicitar exclusão.");
    return r.data;
  }

  async function listDeletionRequests() {
    if (!serverAvailable) return { ok: true, pendingForOwner: [], sentByMe: [] };
    const r = await req("/api/deletion-requests");
    if (!r.ok) return { ok: false, pendingForOwner: [], sentByMe: [] };
    return r.data;
  }

  async function respondDeletionRequest(requestId, action) {
    if (!serverAvailable) throw new Error("Servidor indisponível.");
    const r = await req(`/api/deletion-requests/${encodeURIComponent(requestId)}/respond`, {
      method: "POST",
      body: JSON.stringify({ action })
    });
    if (!r.ok) throw new Error(r.data?.error || "Erro ao responder solicitação.");
    return r.data;
  }

  async function updateInboundEmailConfig(tripId, payload) {
    if (!serverAvailable) {
      const store = getLocalStore();
      const tr = store[tripId];
      if (!tr) throw new Error("Projeto não encontrado.");
      if (typeof payload?.enabled === "boolean") tr.inboundEmailEnabled = payload.enabled;
      if (typeof payload?.listId === "string") tr.inboundListId = payload.listId;
      if (typeof payload?.prefix === "string" && payload.prefix.trim()) {
        const clean = payload.prefix.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[\s_]+/g, "_").replace(/[^a-z0-9_-]+/g, "").replace(/^[_-]+|[_-]+$/g, "").slice(0, 48);
        if (clean.replace(/[_-]/g, "").length >= 3) tr.inboundEmail = `${clean}@${window.MyPlanInboundDomain || "myplan.digitalinpulse.com.br"}`;
      }
      saveLocalStore(store);
      return { ok: true, inboundEmail: tr.inboundEmail, inboundEmailEnabled: tr.inboundEmailEnabled !== false, inboundListId: tr.inboundListId || "" };
    }
    const r = await req(`/api/trips/${encodeURIComponent(tripId)}/inbound-email`, {
      method: "PUT",
      body: JSON.stringify(payload || {})
    });
    if (!r.ok) throw new Error(r.data?.error || "Erro ao salvar configuração de Email-to-Card.");
    return r.data;
  }

  async function simulateInboundEmail(tripId, payload = {}) {
    if (!serverAvailable) {
      const store = getLocalStore();
      const tr = store[tripId];
      if (!tr) throw new Error("Projeto não encontrado.");
      const mode = tr.mode === "professional" || tr.data?.mode === "professional" ? "professional" : "personal";
      if (!tr.data) tr.data = { mode, activities: [] };
      if (!Array.isArray(tr.data.activities)) tr.data.activities = [];
      const cols = mode === "professional" ? (tr.data.columns || [{ id: "assuntos" }]) : (tr.data.personalColumns || [{ id: "pcol_assuntos" }]);
      const colId = (tr.inboundListId && cols.find(c => c.id === tr.inboundListId)?.id) || cols[0]?.id || "";
      const todayIso = new Date().toISOString().slice(0, 10);
      const card = {
        id: "act_" + Date.now().toString(36),
        name: payload.subject || "Teste Email-to-Card — Nova Tarefa Recebida",
        type: "Tarefa",
        columnId: colId,
        start: todayIso,
        end: todayIso,
        priority: "Média",
        progress: 0,
        completed: false,
        notes: payload.text || "Este cartão foi criado automaticamente via teste do recurso Email-to-Card.",
        subtasks: [],
        labels: [],
        tags: ["Email"],
        attachments: []
      };
      tr.data.activities.unshift(card);
      tr.updatedAt = Date.now();
      tr.revision = (tr.revision || 1) + 1;
      saveLocalStore(store);
      return { ok: true, card, columnId: colId };
    }
    const r = await req(`/api/trips/${encodeURIComponent(tripId)}/inbound-email/simulate`, {
      method: "POST",
      body: JSON.stringify(payload || {})
    });
    if (!r.ok) throw new Error(r.data?.error || "Erro ao simular e-mail.");
    return r.data;
  }

  /* ---------- Compartilhamento ---------- */
  async function shareTrip(tripId, email, role = "editor", pendingMergeResponsible = "") {
    const r = await req(`/api/trips/${encodeURIComponent(tripId)}/share`, {
      method: "POST",
      body: JSON.stringify({ email, role, pendingMergeResponsible: pendingMergeResponsible || "" })
    });
    if (!r.ok) throw new Error(r.data?.error || "Não foi possível compartilhar.");
    return {
      ...(r.data.share || {}),
      emailStatus: r.data.emailStatus || null,
      inviteUrl: r.data.inviteUrl || ""
    };
  }

  /* ---------- Associação e Unificação de Usuários & E-mails Secundários (v95) ---------- */
  async function getTripAssociations(tripId) {
    const r = await req(`/api/trips/${encodeURIComponent(tripId)}/associations`);
    if (!r.ok) throw new Error(r.data?.error || "Não foi possível carregar associações.");
    return r.data;
  }

  async function previewTripAssociation(tripId, payload) {
    const r = await req(`/api/trips/${encodeURIComponent(tripId)}/associations/preview`, {
      method: "POST",
      body: JSON.stringify(payload || {})
    });
    if (!r.ok) throw new Error(r.data?.error || "Não foi possível calcular prévia.");
    return r.data;
  }

  async function createTripAssociation(tripId, payload) {
    const r = await req(`/api/trips/${encodeURIComponent(tripId)}/associations`, {
      method: "POST",
      body: JSON.stringify(payload || {})
    });
    if (!r.ok) throw new Error(r.data?.error || "Não foi possível associar usuários.");
    return r.data;
  }

  async function deleteTripAssociation(tripId, assocId) {
    const r = await req(`/api/trips/${encodeURIComponent(tripId)}/associations/${encodeURIComponent(assocId)}`, {
      method: "DELETE"
    });
    if (!r.ok) throw new Error(r.data?.error || "Não foi possível desvincular.");
    return r.data;
  }

  async function dismissMergeSuggestion(tripId, suggId) {
    const r = await req(`/api/trips/${encodeURIComponent(tripId)}/merge-suggestions/${encodeURIComponent(suggId)}/dismiss`, {
      method: "POST",
      body: "{}"
    });
    if (!r.ok) throw new Error(r.data?.error || "Erro ao ignorar sugestão.");
    return r.data;
  }

  async function getSecondaryEmails() {
    const r = await req("/api/profile/secondary-emails");
    if (!r.ok) throw new Error(r.data?.error || "Não foi possível carregar e-mails secundários.");
    return r.data;
  }

  async function addSecondaryEmail(email) {
    const r = await req("/api/profile/secondary-emails", {
      method: "POST",
      body: JSON.stringify({ email })
    });
    if (!r.ok) throw new Error(r.data?.error || "Não foi possível adicionar e-mail secundário.");
    if (currentUser && Array.isArray(r.data?.secondaryEmails)) {
      currentUser.secondaryEmails = r.data.secondaryEmails;
      notify();
    }
    return r.data;
  }

  async function confirmSecondaryEmail(token) {
    const r = await req("/api/profile/secondary-emails/confirm", {
      method: "POST",
      body: JSON.stringify({ token })
    });
    if (!r.ok) throw new Error(r.data?.error || "Código de confirmação inválido ou expirado.");
    if (r.data?.user) {
      currentUser = r.data.user;
      notify();
    }
    return r.data;
  }

  async function removeSecondaryEmail(email) {
    const r = await req("/api/profile/secondary-emails", {
      method: "DELETE",
      body: JSON.stringify({ email })
    });
    if (!r.ok) throw new Error(r.data?.error || "Não foi possível remover e-mail secundário.");
    if (r.data?.user) {
      currentUser = r.data.user;
      notify();
    }
    return r.data;
  }

  async function resendShareEmail(tripId, shareId) {
    const r = await req(`/api/trips/${encodeURIComponent(tripId)}/shares/${encodeURIComponent(shareId)}/resend`, {
      method: "POST",
      body: "{}"
    });
    if (!r.ok) throw new Error(r.data?.error || "Não foi possível reenviar o e-mail.");
    return {
      ...(r.data.share || {}),
      emailStatus: r.data.emailStatus || null,
      inviteUrl: r.data.inviteUrl || ""
    };
  }

  async function removeShare(tripId, shareId) {
    const r = await req(`/api/trips/${encodeURIComponent(tripId)}/shares/${encodeURIComponent(shareId)}`, { method: "DELETE" });
    if (!r.ok) throw new Error(r.data?.error || "Erro ao remover compartilhamento.");
    return r.data;
  }

  async function respondShare(shareId, action) {
    const r = await req(`/api/shares/${encodeURIComponent(shareId)}/respond`, {
      method: "POST",
      body: JSON.stringify({ action })
    });
    if (!r.ok) throw new Error(r.data?.error || "Erro ao responder convite.");
    return r.data.share;
  }

  /* ---------- Anexos ---------- */
  const ATTACH_MAX_BYTES = 10 * 1024 * 1024; // envio direto (de uma vez); acima disso sobe em partes
  const ATTACH_CHUNKED_FROM = 8 * 1024 * 1024; // v180: o limite por arquivo vem do plano do dono do projeto

  // v120: foto do celular (4–8 MB) vira WebP/JPEG nítido de ~300 KB antes do envio.
  // Só imagens JPEG/PNG/WebP acima de 450 KB; GIF (animação), SVG e demais arquivos seguem intactos.
  const IMG_OPT_MIN_BYTES = 450 * 1024;
  const IMG_OPT_TARGET_BYTES = 320 * 1024;
  const IMG_OPT_MAX_SIDE = 2560;
  function canvasToBlob(canvas, type, quality) {
    return new Promise(resolve => {
      try { canvas.toBlob(b => resolve(b), type, quality); } catch { resolve(null); }
    });
  }
  async function optimizeImageForUpload(file) {
    try {
      const type = String(file?.type || "").toLowerCase();
      if (!/^image\/(jpe?g|png|webp)$/.test(type) || file.size < IMG_OPT_MIN_BYTES) return file;
      if (typeof createImageBitmap !== "function" || typeof document === "undefined") return file;
      const bmp = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => createImageBitmap(file));
      let side = Math.max(bmp.width, bmp.height);
      let scale = Math.min(1, IMG_OPT_MAX_SIDE / side);
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      const supportsWebp = await (async () => {
        const c = document.createElement("canvas"); c.width = c.height = 1;
        const b = await canvasToBlob(c, "image/webp", 0.8);
        return Boolean(b && b.type === "image/webp");
      })();
      // PNG transparente sem suporte a WebP fica como está (JPEG perderia a transparência)
      if (!supportsWebp && type === "image/png") { bmp.close?.(); return file; }
      const outType = supportsWebp ? "image/webp" : "image/jpeg";
      let best = null;
      for (let pass = 0; pass < 4 && !best; pass++) {
        canvas.width = Math.max(1, Math.round(bmp.width * scale));
        canvas.height = Math.max(1, Math.round(bmp.height * scale));
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        if (outType === "image/jpeg") { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height); }
        ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
        for (const q of [0.86, 0.8, 0.72, 0.64]) {
          const blob = await canvasToBlob(canvas, outType, q);
          if (!blob) break;
          if (blob.size <= IMG_OPT_TARGET_BYTES || (q === 0.64 && pass === 3)) { best = blob; break; }
        }
        scale *= 0.78;
      }
      bmp.close?.();
      if (!best || best.size >= file.size) return file;
      const ext = outType === "image/webp" ? "webp" : "jpg";
      const baseName = String(file.name || "imagem").replace(/\.[a-z0-9]{2,5}$/i, "");
      const out = new File([best], `${baseName}.${ext}`, { type: outType, lastModified: Date.now() });
      out.originalSize = file.size;
      return out;
    } catch {
      return file;
    }
  }

  async function uploadAttachment(tripId, activityId, file, opts = {}) {
    if (!file || typeof file.size !== "number") throw new Error("Arquivo inválido.");
    file = await optimizeImageForUpload(file);
    // v180: arquivo grande sobe em partes; o servidor confere o limite do plano antes do primeiro byte
    // (acima dele abre a janela de upgrade e, se a pessoa assinar, o envio continua sozinho)
    if (serverAvailable && file.size > ATTACH_CHUNKED_FROM) {
      let uploadId;
      try {
        uploadId = await uploadMedia(file, { fileName: file.name, mimeType: file.type || "application/octet-stream", tripId, purpose: "attachment", onProgress: opts.onProgress });
      } catch (err) {
        if (err?.code === "FILE_LIMIT") {
          const lim = Number(err.paywall?.limitMb) || 10;
          const e = new Error(`"${file.name}" tem ${(file.size / 1048576).toFixed(1)} MB — o seu plano permite anexos de até ${lim >= 1024 ? (lim / 1024).toFixed(lim % 1024 ? 1 : 0) + " GB" : lim + " MB"} por arquivo.`);
          e.code = "FILE_LIMIT"; e.paywall = err.paywall;
          throw e;
        }
        throw err;
      }
      return attachUpload(uploadId, tripId, activityId, file.name);
    }
    if (file.size > ATTACH_MAX_BYTES) {
      throw new Error(`"${file.name}" tem ${(file.size / 1048576).toFixed(1)} MB — sem conexão com o servidor, o limite por arquivo é 10 MB.`);
    }
    const base64Data = await new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result);
      fr.onerror = () => reject(new Error("Erro ao ler arquivo."));
      fr.readAsDataURL(file);
    });

    if (!serverAvailable) {
      if (file.size > 512 * 1024) throw new Error("No modo offline local, anexos devem ter até 500 KB.");
      return {
        id: "loc_" + Math.random().toString(36).slice(2, 10),
        fileName: file.name,
        mimeType: file.type,
        size: file.size,
        dataUrl: base64Data,
        uploadedAt: new Date().toISOString()
      };
    }

    // v114: o envio ganha prazo proporcional ao tamanho (antes eram 25 s fixos,
    // que derrubavam PDFs de alguns MB em conexões de upload mais lentas).
    const uploadTimeoutMs = Math.min(15 * 60000, 60000 + Math.ceil(file.size / (64 * 1024)) * 1000);
    let r;
    try {
      r = await req(`/api/trips/${encodeURIComponent(tripId)}/attachments`, {
      timeoutMs: uploadTimeoutMs,
      method: "POST",
      body: JSON.stringify({
        activityId,
        fileName: file.name,
        mimeType: file.type || "application/octet-stream",
        base64Data
      })
    });
    } catch (err) {
      const msg = String(err?.message || err || "");
      if (err?.name === "AbortError" || /tempo limite|abort/i.test(msg)) {
        throw new Error(`O envio de "${file.name}" demorou demais e foi interrompido. Verifique a conexão e tente de novo.`);
      }
      throw new Error(`Não foi possível enviar "${file.name}": sem conexão com o servidor.`);
    }
    if (!r.ok) {
      if (r.status === 413) throw new Error(`"${file.name}" excede o tamanho aceito pelo servidor (10 MB).`);
      if (r.status === 401) throw new Error("Sua sessão expirou. Entre novamente para anexar arquivos.");
      throw new Error(r.data?.error || `Erro ao enviar "${file.name}" (HTTP ${r.status}).`);
    }
    if (!r.data?.attachment) throw new Error(`Resposta inválida do servidor ao enviar "${file.name}".`);
    return r.data.attachment;
  }

  async function renameAttachment(attId, fileName) {
    if (!serverAvailable || String(attId).startsWith("loc_")) return { ok: true, attachment: { id: attId, fileName } };
    const r = await req(`/api/attachments/${encodeURIComponent(attId)}`, {
      method: "PATCH",
      body: JSON.stringify({ fileName })
    });
    if (!r.ok) throw new Error(r.data?.error || "Erro ao renomear documento.");
    return r.data;
  }

  /**
   * Exclui um anexo. Com `cardId`, o servidor só apaga o arquivo físico se nenhum OUTRO cartão
   * ainda usar o mesmo anexo (proteção contra exclusão cruzada entre cópias).
   */
  async function deleteAttachment(attId, opts = {}) {
    if (!serverAvailable || String(attId).startsWith("loc_")) return { ok: true };
    const qs = opts && opts.cardId ? `?cardId=${encodeURIComponent(opts.cardId)}` : "";
    const r = await req(`/api/attachments/${encodeURIComponent(attId)}${qs}`, { method: "DELETE" });
    if (!r.ok) throw new Error(r.data?.error || "Erro ao excluir documento.");
    return r.data;
  }

  /** Cria uma cópia física independente de um anexo (novo ID), usada ao duplicar cartões. */
  async function copyAttachment(attId, tripId, activityId = "") {
    if (!serverAvailable || String(attId).startsWith("loc_")) return null;
    const r = await req(`/api/attachments/${encodeURIComponent(attId)}/copy`, {
      method: "POST",
      body: JSON.stringify({ tripId, activityId })
    });
    if (!r.ok) throw new Error(r.data?.error || "Erro ao copiar anexo.");
    return r.data.attachment;
  }

  function attachmentHref(att) {
    if (att.dataUrl) return att.dataUrl;
    if (att.url) return att.url;
    return `/api/attachments/${encodeURIComponent(att.id)}`;
  }

  async function rotateCalToken(tripId) {
    if (!serverAvailable) return "";
    const r = await req(`/api/trips/${encodeURIComponent(tripId)}/cal-token`, { method: "POST" });
    if (!r.ok) throw new Error(r.data?.error || "Erro ao gerar link.");
    return r.data.calToken;
  }

  function getCalendarFeedUrl(calToken) {
    if (!calToken) return "";
    return `${location.origin}/api/calendar/${encodeURIComponent(calToken)}.ics`;
  }

  async function updateProfile(payload) {
    if (!serverAvailable) {
      const loc = JSON.parse(localStorage.getItem("ferias-pro-local-profile") || "{}");
      Object.assign(loc, payload);
      localStorage.setItem("ferias-pro-local-profile", JSON.stringify(loc));
      currentUser = Object.assign({}, currentUser || { name: "Viajante", email: "local" }, loc);
      notify();
      return { ok: true, user: currentUser };
    }
    const r = await req("/api/auth/profile", { method: "PUT", body: JSON.stringify(payload) });
    if (!r.ok) throw new Error(r.data?.error || (window.MyPlanSaveFeedback?.friendlyError ? window.MyPlanSaveFeedback.friendlyError(r.status, "") : "Erro ao salvar perfil."));
    currentUser = r.data.user;
    notify();
    return r.data;
  }

  async function saveIntegrations(payload) {
    if (!serverAvailable) return { ok: true, user: currentUser };
    const r = await req("/api/integrations", { method: "PUT", body: JSON.stringify(payload) });
    if (!r.ok) throw new Error(r.data?.error || "Erro ao salvar credenciais.");
    currentUser = r.data.user;
    notify();
    return r.data;
  }

  async function savePreferences(appearance) {
    if (!serverAvailable) {
      if (currentUser) currentUser = Object.assign({}, currentUser, { appearance });
      return { ok: true, user: currentUser };
    }
    const r = await req("/api/auth/preferences", { method: "PUT", body: JSON.stringify({ appearance }) });
    if (!r.ok) throw new Error(r.data?.error || "Erro ao salvar preferências de aparência.");
    currentUser = r.data.user;
    notify();
    return r.data;
  }

  async function saveI18nPreferences(i18n) {
    if (!serverAvailable) {
      if (currentUser) currentUser = Object.assign({}, currentUser, { i18n: Object.assign({}, currentUser.i18n, i18n) });
      return { ok: true, user: currentUser };
    }
    const r = await req("/api/auth/preferences", { method: "PUT", body: JSON.stringify({ i18n }) });
    if (!r.ok) throw new Error(r.data?.error || "Erro ao salvar preferências de idioma.");
    currentUser = r.data.user;
    notify();
    return r.data;
  }

  async function searchLogoImages(query) {
    if (!serverAvailable) {
      return { ok: true, configured: false, items: [], message: "Busca integrada requer servidor online." };
    }
    const r = await req(`/api/logo-search?q=${encodeURIComponent(String(query || "").trim())}`);
    if (!r.ok) throw new Error(r.data?.error || "Erro ao buscar imagens.");
    return r.data;
  }

  async function fetchLogoFromUrl(url) {
    if (!serverAvailable) throw new Error("Download de logo por URL requer servidor online.");
    const r = await req("/api/logo-fetch", { method: "POST", body: JSON.stringify({ url }) });
    if (!r.ok) throw new Error(r.data?.error || "Erro ao baixar a imagem informada.");
    return r.data;
  }

  async function aiPlanTrip(payload) {
    if (!serverAvailable) throw new Error("GEMINI_NOT_CONFIGURED");
    const r = await req("/api/ai/plan-trip", { method: "POST", body: JSON.stringify(payload) });
    if (!r.ok) throw new Error(r.data?.error || r.data?.message || "Falha ao planejar com Gemini.");
    return r.data.plan;
  }

  async function aiTranscribeAudio(audio, language) {
    if (!serverAvailable) throw new Error("GEMINI_NOT_CONFIGURED");
    const lang = language || window.MyPlanI18n?.getLang?.() || "en-US";
    const r = await req("/api/ai/transcribe", { method: "POST", body: JSON.stringify({ audio, language: lang, lang }) });
    if (!r.ok) throw new Error(r.data?.error || r.data?.message || "Falha ao transcrever áudio com Gemini.");
    return r.data;
  }

  async function aiImportCalendar(payload) {
    if (!serverAvailable) throw new Error("GEMINI_NOT_CONFIGURED");
    const r = await req("/api/ai/import-calendar", { method: "POST", body: JSON.stringify(payload) });
    if (!r.ok) throw new Error(r.data?.error || r.data?.message || "Falha ao importar calendário por imagem.");
    return r.data.result;
  }

  async function aiVehicleSpecs(modelName) {
    if (!serverAvailable) throw new Error("GEMINI_NOT_CONFIGURED");
    const r = await req("/api/ai/vehicle-specs", { method: "POST", body: JSON.stringify({ modelName }) });
    if (!r.ok) throw new Error(r.data?.error || r.data?.message || "Falha ao consultar veículo.");
    return r.data.vehicle;
  }

  async function aiAnalyzeActivity(payload) {
    if (!serverAvailable) throw new Error("GEMINI_NOT_CONFIGURED");
    const r = await req("/api/ai/analyze-activity", { method: "POST", body: JSON.stringify(payload) });
    if (!r.ok) throw new Error(r.data?.error || r.data?.message || "Falha ao analisar com Gemini.");
    return r.data.activity;
  }

  async function aiAnalyzeTickets(payload) {
    if (!serverAvailable) throw new Error("GEMINI_NOT_CONFIGURED");
    const r = await req("/api/ai/analyze-tickets", { method: "POST", body: JSON.stringify(payload) });
    if (!r.ok) throw new Error(r.data?.error || r.data?.message || "Falha ao analisar bilhetes com Gemini.");
    return r.data.result || {};
  }

  async function aiSummarizeAttachments(payload) {
    if (!serverAvailable) throw new Error("GEMINI_NOT_CONFIGURED");
    const r = await req("/api/ai/summarize-attachments", { method: "POST", body: JSON.stringify(payload) });
    if (!r.ok) throw new Error(r.data?.message || r.data?.error || "Falha ao ler anexos com IA.");
    return r.data;
  }

  async function aiImproveMinutes(payload) {
    if (!serverAvailable) throw new Error("GEMINI_NOT_CONFIGURED");
    const r = await req("/api/ai/improve-minutes", { method: "POST", body: JSON.stringify(payload) });
    if (!r.ok) throw new Error(r.data?.message || r.data?.error || "Falha ao melhorar ata com IA.");
    return r.data;
  }

  /* v174: melhora o texto ditado num campo do cartão */
  async function aiImproveText(payload) {
    if (!serverAvailable) throw new Error("GEMINI_NOT_CONFIGURED");
    const r = await req("/api/ai/improve-text", { method: "POST", body: JSON.stringify({ ...payload, lang: window.MyPlanI18n?.getLang?.() || "pt-BR" }) });
    if (!r.ok) { const e = new Error(r.data?.message || r.data?.error || "Falha ao melhorar o texto com IA."); e.status = r.status; throw e; }
    return r.data;
  }

  /* v179: reuniões longas — o servidor gera a ata em segundo plano e o app consulta até terminar
     (sem limite de 1 minuto do proxy). Envio do áudio com até 10 min (internet lenta). */
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  async function waitAiJob(jobId, { maxMs = 30 * 60 * 1000, onProgress } = {}) {
    const t0 = Date.now();
    let netFails = 0;
    while (Date.now() - t0 < maxMs) {
      await sleep(Date.now() - t0 < 30000 ? 3000 : 5000);
      let r;
      try { r = await req(`/api/ai/jobs/${encodeURIComponent(jobId)}`, { timeoutMs: 30000 }); }
      catch (err) {
        if (++netFails >= 8) throw err;
        continue;
      }
      netFails = 0;
      if (!r.ok) throw new Error(r.data?.message || r.data?.error || "Falha ao acompanhar a geração da ata.");
      if (r.data?.status === "done") return { ok: r.data.code >= 200 && r.data.code < 300, status: r.data.code, data: r.data.result };
      try { onProgress?.(Date.now() - t0); } catch {}
    }
    throw new Error("A IA demorou demais para gerar a ata. O áudio continua salvo; tente de novo.");
  }
  /* v179: áudio grande (reunião de horas) sobe em partes de 8 MB; parte que falha é repetida. */
  async function uploadMedia(blob, { fileName = "audio.webm", mimeType, onProgress, tripId = "", purpose = "recording" } = {}) {
    if (!serverAvailable) throw new Error("Sem conexão com o servidor.");
    const type = String(mimeType || blob.type || (purpose === "attachment" ? "application/octet-stream" : "audio/webm")).split(";")[0] || "application/octet-stream";
    const st = await req("/api/media-uploads", { method: "POST", body: JSON.stringify({ size: blob.size, mimeType: type, fileName, tripId: tripId || undefined, purpose }), timeoutMs: 30000 });
    if (!st.ok || !st.data?.uploadId) {
      const e = new Error(st.data?.message || st.data?.error || "Não foi possível começar o envio do arquivo.");
      e.status = st.status; e.code = st.data?.code || ""; e.paywall = st.data?.paywall || null;
      throw e;
    }
    const id = st.data.uploadId;
    const CH = Number(st.data.chunkMax) || 8 * 1024 * 1024;
    const fetcher = window.MyPlanUtils?.fetchWithTimeout || ((u, o) => fetch(u, o));
    let off = 0, tries = 0;
    while (off < blob.size) {
      const part = blob.slice(off, Math.min(off + CH, blob.size));
      try {
        const res = await fetcher(`/api/media-uploads/${id}?offset=${off}`, { method: "PUT", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/octet-stream" }, body: part }, 240000);
        const j = await res.json().catch(() => null);
        if (res.ok || res.status === 409) {
          const got = Number(j?.received);
          if (Number.isFinite(got) && got >= 0) off = got; else if (res.ok) off += part.size;
          tries = 0;
          try { onProgress?.(off / blob.size); } catch {}
          continue;
        }
        throw new Error(j?.message || j?.error || `HTTP ${res.status}`);
      } catch (err) {
        if (++tries > 6) throw err;
        await sleep(Math.min(30000, 2000 * tries));
      }
    }
    return id;
  }
  async function attachUpload(uploadId, tripId, activityId, fileName, { keep = false } = {}) {
    const r = await req(`/api/media-uploads/${encodeURIComponent(uploadId)}/attach`, { method: "POST", body: JSON.stringify({ tripId, activityId, fileName, keep }), timeoutMs: 300000 });
    if (!r.ok) { const e = new Error(r.data?.message || r.data?.error || "Não foi possível anexar o áudio."); e.status = r.status; throw e; }
    return r.data?.attachment || null;
  }
  async function aiAudioToMinutes(payload, opts = {}) {
    if (!serverAvailable) throw new Error("GEMINI_NOT_CONFIGURED");
    let r = await req("/api/ai/audio-to-minutes", { method: "POST", body: JSON.stringify({ ...payload, async: true }), timeoutMs: 600000 });
    if (r.ok && r.data?.jobId) r = await waitAiJob(r.data.jobId, opts);
    if (!r.ok) throw new Error(r.data?.message || r.data?.error || "Falha ao gerar ata a partir do áudio.");
    return r.data;
  }

  async function aiGenerateSlides(payload) {
    if (!serverAvailable) return { ok: true, usedAi: false, slides: null };
    const r = await req("/api/ai/generate-slides", { method: "POST", body: JSON.stringify(payload) });
    return r.ok ? r.data : { ok: true, usedAi: false, slides: null };
  }

  async function downloadBinaryExport(endpoint, payload, fallbackFileName) {
    // v220 (B-04): imagens WebP viram PNG antes de chegar ao gerador .docx/.pptx.
    if (window.MyPlanUtils?.convertWebpImagesForOoxml) {
      try { await window.MyPlanUtils.convertWebpImagesForOoxml(payload); } catch {}
    }
    const fetcher = window.MyPlanUtils?.fetchWithTimeout || ((u, o) => fetch(u, o));
    const res = await fetcher(endpoint, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }, 45000);
    if (!res.ok) {
      let msg = "Falha ao exportar arquivo.";
      try { const j = await res.json(); msg = j.error || msg; } catch {}
      throw new Error(msg);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fallbackFileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return blob.size;
  }

  async function exportMinutesDocx(payload, fileName = "Ata_Reuniao.docx") {
    return downloadBinaryExport("/api/minutes/export-docx", payload, fileName);
  }

  async function exportMinutesPptx(payload, fileName = "Apresentacao_Ata.pptx") {
    return downloadBinaryExport("/api/minutes/export-pptx", payload, fileName);
  }

  async function buildMinutesPptxBlob(payload) {
    if (!serverAvailable) throw new Error("Servidor offline para gerar arquivo .pptx.");
    const fetcher = window.MyPlanUtils?.fetchWithTimeout || ((u, o) => fetch(u, o));
    const res = await fetcher("/api/minutes/export-pptx", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }, 45000);
    if (!res.ok) {
      let msg = "Falha ao gerar apresentação .pptx.";
      try { const j = await res.json(); msg = j.error || msg; } catch {}
      throw new Error(msg);
    }
    return await res.blob();
  }

  async function generateWalletSegmentLink(segment, card, tripName) {
    if (!serverAvailable) return { ok: true, configured: false };
    const r = await req("/api/wallet/generate-link", { method: "POST", body: JSON.stringify({ segment, card, tripName }) });
    if (!r.ok) throw new Error(r.data?.error || "Falha ao gerar link da Carteira do Google.");
    return r.data;
  }

  async function signWalletPass(activity, tripName) {
    if (!serverAvailable) return { ok: true, configured: false };
    const r = await req("/api/wallet/sign", { method: "POST", body: JSON.stringify({ activity, tripName }) });
    if (!r.ok) throw new Error(r.data?.error || "Falha ao gerar passe Wallet.");
    return r.data;
  }

  async function aiGenerateTravelJourney(summary, tone = "inspirador", langOpt) {
    const lang = langOpt || window.MyPlanI18n?.getLang?.() || "en-US";
    if (!serverAvailable) return { ok: true, usedAi: false, tone, lang, journey: null };
    const r = await req("/api/ai/travel-journey", {
      method: "POST",
      body: JSON.stringify({ summary: summary || {}, tone, lang })
    });
    if (!r.ok) return { ok: true, usedAi: false, tone, lang, journey: null };
    return r.data;
  }

  /* ---------- v103: rotas enterprise (IA do Projeto, auditoria, portal) ---------- */
  async function enterpriseCall(method, url, body) {
    if (!serverAvailable) throw new Error("OFFLINE");
    const r = await req(url, { method, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
    if (!r.ok) {
      const err = new Error(r.data?.message || r.data?.error || `HTTP ${r.status}`);
      err.status = r.status;
      err.code = r.data?.error || "";
      throw err;
    }
    return r.data || {};
  }
  const aiEmailToCard = payload => enterpriseCall("POST", "/api/ai/email-to-card", payload);
  const aiProjectBriefing = payload => enterpriseCall("POST", "/api/ai/project-briefing", payload);
  const aiAskProject = payload => enterpriseCall("POST", "/api/ai/ask-project", payload);
  const aiRaidSuggest = payload => enterpriseCall("POST", "/api/ai/raid-suggest", payload);
  async function bizagiGenerateAi(payload) {
    if (!serverAvailable) throw new Error("OFFLINE");
    const r = await req("/api/bizagi/generate-ai", { method: "POST", body: JSON.stringify(payload || {}), timeoutMs: 150000 });
    if (!r.ok) {
      const err = new Error(r.data?.message || r.data?.error || `HTTP ${r.status}`);
      err.status = r.status;
      err.code = r.data?.error || "";
      throw err;
    }
    return r.data || {};
  }

  async function mindmapGenerateAi(payload) {
    if (!serverAvailable) throw new Error("OFFLINE");
    const r = await req("/api/mindmap/generate-ai", { method: "POST", body: JSON.stringify(payload || {}), timeoutMs: 150000 });
    if (!r.ok) {
      const err = new Error(r.data?.message || r.data?.error || `HTTP ${r.status}`);
      err.status = r.status;
      err.code = r.data?.error || "";
      throw err;
    }
    return r.data || {};
  }

  async function createPkpassUrl(activity, tripName) {
    if (!serverAvailable) throw new Error("Servidor offline.");
    const r = await req("/api/wallet/pkpass", { method: "POST", body: JSON.stringify({ activity, tripName }) });
    if (!r.ok) throw new Error(r.data?.error || "Falha ao gerar passe .pkpass.");
    return r.data;
  }

  async function epaVehicles(params) {
    if (!serverAvailable) throw new Error("OFFLINE");
    const qs = new URLSearchParams(params).toString();
    const r = await req(`/api/vehicles/epa?${qs}`);
    if (!r.ok) throw new Error(r.data?.error || "Erro ao consultar catálogo online.");
    return r.data;
  }

  async function getStaticRouteMap(stops, gmapsKey) {
    if (!serverAvailable) return { ok: false, available: false };
    const r = await req("/api/maps/static-route", { method: "POST", body: JSON.stringify({ stops, gmapsKey }) });
    return r.ok ? r.data : { ok: false, available: false };
  }

  /* ---------- Local fallback ---------- */
  function getLocalStore() {
    try { return JSON.parse(localStorage.getItem(LOCAL_TRIPS_KEY)) || {}; }
    catch { return {}; }
  }
  function saveLocalStore(store) {
    localStorage.setItem(LOCAL_TRIPS_KEY, JSON.stringify(store));
  }
  function loadLocalTripsIndex() {
    const store = getLocalStore();
    const ownTrips = Object.values(store).map(t => ({
      id: t.id,
      name: t.name,
      mode: (t.mode === "professional" || t.data?.mode === "professional") ? "professional" : "personal",
      isExample: Boolean(t.data?.isExample),
      role: "owner",
      updatedAt: t.updatedAt || 0,
      revision: t.revision || 1,
      count: Array.isArray(t.data?.activities) ? t.data.activities.length : 0
    }));
    return { ownTrips, sharedTrips: [], pendingShares: [] };
  }

  /* v217 (C-10): um temporizador por projeto — salvar um projeto secundário não
     cancela mais o envio pendente do projeto ativo, e os dois usam a fila offline. */
  const pushTimers = new Map();
  function schedulePush(tripId, getPayload, delayMs = 450, onError) {
    clearTimeout(pushTimers.get(tripId));
    clearTimeout(pushTimer);
    pushTimers.set(tripId, setTimeout(() => {
      pushTimers.delete(tripId);
      updateTrip(tripId, getPayload()).catch(err => {
        console.warn("[sync] falha ao salvar:", tripId, err?.message || err);
        if (typeof onError === "function") { try { onError(err); } catch {} }
      });
    }, delayMs));
  }

  function startPolling(getActiveTripId, onRemoteTripUpdate, onPendingSharesChange) {
    clearInterval(pollTimer);
    remoteUpdateHandler = onRemoteTripUpdate;
    setTimeout(flushPendingSaves, 1500);
    const check = async () => {
      if (!serverAvailable || !currentUser || document.hidden) return;
      try {
        const list = await listTrips();
        if (onPendingSharesChange) onPendingSharesChange(list);
        const activeId = getActiveTripId();
        if (!activeId) return;
        const all = [...list.ownTrips, ...list.sharedTrips];
        const summary = all.find(t => t.id === activeId);
        if (readPending()[activeId]) { flushPendingSaves(); return; } // não sobrescreve o que ainda está na fila
        if (summary && (summary.updatedAt > currentUpdatedAt || summary.revision > currentRevision)) {
          const full = await getTrip(activeId);
          if (full && full.trip) onRemoteTripUpdate(full);
        }
      } catch {}
    };
    pollTimer = setInterval(check, 12000);
    pollCheck = check;
    /* v219 (M-13): um único par de ouvintes, sempre chamando a conferência atual —
       antes cada troca de projeto somava mais um (consultas repetidas ao voltar à aba). */
    if (!pollListenersBound) {
      pollListenersBound = true;
      document.addEventListener("visibilitychange", () => { if (!document.hidden && pollCheck) pollCheck(); });
      window.addEventListener("focus", () => { if (pollCheck) pollCheck(); });
    }
    return check;
  }

  function getActiveTripId(mode = "personal") {
    return localStorage.getItem(mode === "professional" ? ACTIVE_PRO_TRIP_KEY : ACTIVE_TRIP_KEY) || "";
  }
  function setActiveTripId(id, mode = "personal") {
    const key = mode === "professional" ? ACTIVE_PRO_TRIP_KEY : ACTIVE_TRIP_KEY;
    if (id) localStorage.setItem(key, id);
    else localStorage.removeItem(key);
  }

  async function getSplitwiseInvite(tripId) {
    if (!serverAvailable || !tripId) return { ok: false, active: false, token: "" };
    const r = await req(`/api/trips/${encodeURIComponent(tripId)}/splitwise-invite`);
    if (!r.ok) throw new Error(r.data?.error || "Falha ao consultar link de convite.");
    return r.data;
  }

  async function createSplitwiseInvite(tripId, regenerate = false) {
    if (!serverAvailable || !tripId) throw new Error("Servidor offline para gerar link de convite.");
    const r = await req(`/api/trips/${encodeURIComponent(tripId)}/splitwise-invite`, {
      method: "POST",
      body: JSON.stringify({ regenerate: Boolean(regenerate) })
    });
    if (!r.ok) throw new Error(r.data?.error || "Falha ao gerar link de convite.");
    return r.data;
  }

  async function revokeSplitwiseInvite(tripId) {
    if (!serverAvailable || !tripId) throw new Error("Servidor offline para revogar link.");
    const r = await req(`/api/trips/${encodeURIComponent(tripId)}/splitwise-invite`, { method: "DELETE" });
    if (!r.ok) throw new Error(r.data?.error || "Falha ao revogar link de convite.");
    return r.data;
  }

  async function getPublicSplitwise(token) {
    const r = await req(`/api/public/splitwise/${encodeURIComponent(token)}`);
    if (!r.ok) throw new Error(r.data?.error || "Convite inválido ou revogado.");
    return r.data;
  }

  async function postPublicSplitwiseAction(token, payload) {
    const r = await req(`/api/public/splitwise/${encodeURIComponent(token)}/action`, {
      method: "POST",
      body: JSON.stringify(payload || {})
    });
    if (!r.ok) throw new Error(r.data?.error || "Não foi possível salvar a alteração.");
    return r.data;
  }

  window.FeriasApi = {
    initServer,
    login,
    register,
    loginGoogle,
    changePassword,
    forgotPassword,
    validateResetToken,
    resetPassword,
    logout,
    listTrips,
    getCrossings,
    adminOverview,
    adminGetUser,
    adminDeleteUser,
    deleteOwnAccount,
    adminSetDelegate,
    adminSeedDemo,
    listSessions,
    revokeOtherSessions,
    revokeSession,
    adminAudit,
    adminGetSystemSettings,
    billingPublic, billingMe, billingCheckout, billingSimulate, billingCheckoutStatus, billingPortal, billingTrial, billingCancel, billingSetTeam, resendEmailVerification,
    adminBilling, adminSaveBilling, adminBillingGrant,
    adminSaveSystemSettings,
    adminTestSmtp,
    adminTestGemini,
    adminListBackups,
    adminCreateBackup,
    adminBackupDownloadHref,
    createTrip,
    getTrip,
    updateTrip,
    deleteTrip,
    requestTripDeletion,
    listDeletionRequests,
    respondDeletionRequest,
    shareTrip,
    getTripAssociations,
    previewTripAssociation,
    createTripAssociation,
    deleteTripAssociation,
    dismissMergeSuggestion,
    getSecondaryEmails,
    addSecondaryEmail,
    confirmSecondaryEmail,
    removeSecondaryEmail,
    resendShareEmail,
    updateInboundEmailConfig,
    simulateInboundEmail,
    removeShare,
    respondShare,
    uploadAttachment,
    linkedCardGroup,
    mergeLinkedCards,
    absorbIntoTrip,
    unmergeLinkedCards,
    renameAttachment,
    deleteAttachment,
    copyAttachment,
    attachmentHref,
    rotateCalToken,
    getCalendarFeedUrl,
    updateProfile,
    saveIntegrations,
    savePreferences,
    saveI18nPreferences,
    searchLogoImages,
    fetchLogoFromUrl,
    aiPlanTrip,
    aiTranscribeAudio,
    enterpriseCall,
    aiEmailToCard,
    aiProjectBriefing,
    aiAskProject,
    aiRaidSuggest,
    bizagiGenerateAi,
    mindmapGenerateAi,
    aiImportCalendar,
    aiVehicleSpecs,
    aiAnalyzeActivity,
    aiAnalyzeTickets,
    aiSummarizeAttachments,
    aiImproveMinutes,
    aiImproveText,
    aiAudioToMinutes,
    uploadMedia,
    attachUpload,
    aiGenerateSlides,
    aiGenerateTravelJourney,
    exportMinutesDocx,
    exportMinutesPptx,
    buildMinutesPptxBlob,
    generateWalletSegmentLink,
    signWalletPass,
    createPkpassUrl,
    epaVehicles,
    getStaticRouteMap,
    schedulePush,
    startPolling,
    syncNow: () => (pollCheck ? pollCheck() : Promise.resolve()),
    onStatus,
    flushPendingSaves,
    purgeUserDataCaches,
    /** v161: busca a versão atual do projeto no servidor e aplica na tela. */
    refreshTrip: async tripId => {
      await flushPendingSaves();
      const full = await getTrip(tripId);
      if (full?.trip && remoteUpdateHandler) remoteUpdateHandler(full, { refreshed: true });
      return full;
    },
    pendingSaveCount: pendingCount,
    getActiveTripId,
    setActiveTripId,
    isServer: () => serverAvailable,
    getServerCaps: () => ({
      hasGemini: Boolean(serverCaps.hasGemini || currentUser?.integrations?.hasGemini),
      hasMaps: Boolean(serverCaps.hasMaps || currentUser?.integrations?.hasMaps),
      hasWallet: Boolean(serverCaps.hasWallet || currentUser?.integrations?.hasWallet),
      hasEmailSender: Boolean(serverCaps.hasEmailSender)
    }),
    getGoogleClientId: () => (currentUser?.integrations?.googleClientId || googleClientId || ""),
    getUser: () => currentUser,
    getSplitwiseInvite,
    createSplitwiseInvite,
    revokeSplitwiseInvite,
    getPublicSplitwise,
    postPublicSplitwiseAction
  };
})();
