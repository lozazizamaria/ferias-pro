/* ==========================================================================
   Ziza — Sincronização automática com o Google Agenda (v136)
   Painel no modal "Sincronizar com Google Agenda": autoriza uma vez (Google
   Identity Services, fluxo "code" em popup) e liga/desliga a sincronização
   do projeto. O servidor aplica cada alteração do Ziza na agenda dedicada.
   ========================================================================== */
(function (root) {
  "use strict";
  const doc = root.document;
  if (!doc) return;
  const T = (k, fb, vars) => {
    const v = root.MyPlanI18n?.t ? root.MyPlanI18n.t(k, vars || null, fb) : fb;
    const out = v && v !== k ? v : fb;
    return vars ? String(out).replace(/\{(\w+)\}/g, (m, n) => (vars[n] ?? m)) : out;
  };
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const SVG = inner => `<svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  const ICO = {
    sync: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/><path d="M3 21v-5h5"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    unlink: '<path d="M18.84 12.25 20.6 10.5a5 5 0 0 0-7.07-7.07l-1.77 1.76"/><path d="m5.17 11.75-1.76 1.76a5 5 0 0 0 7.07 7.07l1.76-1.77"/>'
  };
  const lang = () => root.MyPlanI18n?.getLang?.() || doc.documentElement.lang || "pt-BR";
  async function call(url, opts = {}) {
    const res = await root.fetch(url, {
      method: opts.method || "GET", credentials: "same-origin", cache: "no-store",
      headers: { ...(opts.body ? { "Content-Type": "application/json" } : {}), "X-MyPlan-Lang": lang() },
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    let data = {};
    try { data = await res.json(); } catch {}
    return { ok: res.ok, status: res.status, data: data || {} };
  }
  const toast = t => (typeof root.toast === "function" ? root.toast(t) : root.MyPlanUtils?.toast?.(t));
  function loadGsi() {
    if (root.google?.accounts?.oauth2) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = doc.createElement("script");
      s.src = "https://accounts.google.com/gsi/client";
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("GSI_LOAD_FAILED"));
      doc.head.appendChild(s);
    });
  }
  function errText(code) {
    return ({
      GOOGLE_NOT_CONFIGURED: T("gcal.auto.notConfigured", "Indisponível neste servidor: o administrador precisa cadastrar o Client Secret do Google no Cofre de Credenciais."),
      NO_REFRESH_TOKEN: T("gcal.auto.noRefresh", "O Google não devolveu a autorização permanente. Remova o acesso do Ziza em myaccount.google.com/permissions e conecte de novo."),
      SCOPE_NOT_GRANTED: T("gcal.auto.scope", "A permissão do Google Agenda não foi concedida. Conecte de novo e marque a opção da Agenda."),
      GOOGLE_ACCESS_REVOKED: T("gcal.auto.revoked", "O acesso ao Google Agenda foi revogado. Conecte de novo.")
    })[code] || T("gcal.auto.error", "Não foi possível concluir com o Google Agenda. Tente novamente.");
  }

  const state = { host: null, tripId: "", st: null, busy: false };

  async function render(host, tripId) {
    if (!host) return;
    state.host = host;
    state.tripId = tripId || "";
    host.innerHTML = `<strong>${SVG(ICO.sync)} ${esc(T("gcal.auto.title", "Sincronização automática (recomendado)"))}</strong><p class="muted small">${esc(T("gcal.auto.loading", "Carregando..."))}</p>`;
    const r = await call(`/api/gcal/status?trip=${encodeURIComponent(state.tripId)}`);
    state.st = r.ok ? r.data : null;
    paint();
  }

  function paint(errCode = "") {
    const host = state.host;
    const st = state.st;
    if (!host || !host.isConnected) return;
    let html = `<strong>${SVG(ICO.sync)} ${esc(T("gcal.auto.title", "Sincronização automática (recomendado)"))}</strong>
      <p class="muted small">${esc(T("gcal.auto.desc", "Tudo o que mudar neste projeto (no app, pelo WhatsApp ou por colaboradores) é aplicado sozinho em uma agenda própria do Google Agenda em cerca de 1 minuto: criação, datas, horários e exclusões."))}</p>`;
    if (!st) {
      html += `<div class="wa-note">${SVG(ICO.alert)}<span>${esc(errText(""))}</span></div>`;
    } else if (!st.available) {
      html += `<div class="wa-note subtle">${SVG(ICO.alert)}<span>${esc(errText("GOOGLE_NOT_CONFIGURED"))}</span></div>`;
    } else if (!st.connected || st.revoked) {
      if (st.revoked) html += `<div class="wa-note">${SVG(ICO.alert)}<span>${esc(errText("GOOGLE_ACCESS_REVOKED"))}</span></div>`;
      html += `<div class="key-actions-row"><button type="button" class="btn primary small" data-gcal="connect">${SVG(ICO.link)} ${esc(T("gcal.auto.connect", "Conectar Google Agenda e sincronizar este projeto"))}</button></div>
        <p class="muted small">${esc(T("gcal.auto.privacy", "O Ziza só acessa as agendas que ele mesmo cria. Você pode desconectar quando quiser."))}</p>`;
    } else {
      const p = st.project || {};
      const when = p.syncedAt ? new Date(p.syncedAt).toLocaleString(lang()) : "";
      html += `<div class="gcal-auto">
          <label class="wa-toggle"><input type="checkbox" data-gcal="toggle" ${p.enabled ? "checked" : ""}><span><b>${esc(T("gcal.auto.toggle", "Sincronizar este projeto automaticamente"))}</b><small class="muted">${esc(T("gcal.auto.toggleHint", "Cria a agenda \"Ziza · nome do projeto\" na sua conta Google."))}</small></span></label>
          <div class="gcal-auto-status">
            <span class="wa-badge ok">${SVG(ICO.check)} ${esc(T("gcal.auto.connected", "Google conectado"))}</span>
            ${p.enabled && when ? `<span class="muted small">${esc(T("gcal.auto.lastSync", "Última sincronização: {when}", { when }))}</span>` : ""}
            ${p.enabled && p.lastError ? `<span class="small" style="color:var(--danger,#dc2626)">${esc(errText(p.lastError))}</span>` : ""}
          </div>
          <div class="key-actions-row">
            ${p.enabled ? `<button type="button" class="btn ghost small" data-gcal="sync">${SVG(ICO.sync)} ${esc(T("gcal.auto.syncNow", "Sincronizar agora"))}</button>` : ""}
            <button type="button" class="btn ghost small" data-gcal="disconnect">${SVG(ICO.unlink)} ${esc(T("gcal.auto.disconnect", "Desconectar Google"))}</button>
          </div>
        </div>`;
    }
    if (errCode) html += `<div class="wa-err">${esc(errText(errCode))}</div>`;
    host.innerHTML = html;
  }

  async function connect() {
    const st = state.st;
    if (!st?.clientId) return paint("GOOGLE_NOT_CONFIGURED");
    try { await loadGsi(); } catch { return paint("GSI"); }
    const client = root.google.accounts.oauth2.initCodeClient({
      client_id: st.clientId,
      scope: st.scope,
      ux_mode: "popup",
      callback: async resp => {
        if (!resp || !resp.code) return paint(resp?.error ? "SCOPE_NOT_GRANTED" : "");
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Sao_Paulo";
        const r = await call(`/api/gcal/connect?trip=${encodeURIComponent(state.tripId)}`, { method: "POST", body: { code: resp.code, tz } });
        if (!r.ok) return paint(r.data.error || "");
        state.st = r.data;
        paint();
        toast(T("gcal.auto.connectedToast", "Google Agenda conectado. A sincronização começou."));
      },
      error_callback: () => paint("")
    });
    client.requestCode();
  }

  async function onClick(e) {
    const el = e.target.closest("[data-gcal]");
    if (!el || !state.host?.contains(el) || state.busy) return;
    const act = el.dataset.gcal;
    if (act === "toggle") return;
    e.preventDefault();
    if (act === "connect") return connect();
    state.busy = true;
    el.disabled = true;
    try {
      if (act === "sync") {
        const r = await call(`/api/gcal/projects/${encodeURIComponent(state.tripId)}/sync`, { method: "POST", body: {} });
        if (!r.ok) return paint(r.data.error || "");
        state.st = r.data;
        const res = r.data.result || {};
        toast(T("gcal.auto.syncedToast", "Google Agenda: {c} criados, {u} atualizados, {d} removidos.", { c: res.created || 0, u: res.updated || 0, d: res.deleted || 0 }));
        paint();
      } else if (act === "disconnect") {
        if (!root.confirm(T("gcal.auto.disconnectConfirm", "Desconectar o Google Agenda? As agendas já criadas continuam na sua conta, mas param de ser atualizadas."))) return;
        const r = await call(`/api/gcal/connect?trip=${encodeURIComponent(state.tripId)}`, { method: "DELETE" });
        state.st = r.ok ? r.data : state.st;
        paint();
      }
    } finally {
      state.busy = false;
      if (el.isConnected) el.disabled = false;
    }
  }
  async function onChange(e) {
    const el = e.target.closest?.('[data-gcal="toggle"]');
    if (!el || !state.host?.contains(el)) return;
    el.disabled = true;
    const r = await call(`/api/gcal/projects/${encodeURIComponent(state.tripId)}`, { method: "POST", body: { enabled: el.checked } });
    if (!r.ok) { el.checked = !el.checked; el.disabled = false; return paint(r.data.error || ""); }
    state.st = r.data;
    paint();
    toast(el.checked ? T("gcal.auto.onToast", "Sincronização automática ligada.") : T("gcal.auto.offToast", "Sincronização automática desligada."));
  }
  doc.addEventListener("click", onClick);
  doc.addEventListener("change", onChange);
  /* v161: conecta o Google (se preciso) e cria a sala do Meet pela API do Google Agenda */
  function requestGoogleCode(st, tripId) {
    return new Promise((resolve, reject) => {
      loadGsi().then(() => {
        const client = root.google.accounts.oauth2.initCodeClient({
          client_id: st.clientId,
          scope: st.scope,
          ux_mode: "popup",
          callback: async resp => {
            if (!resp || !resp.code) return reject(Object.assign(new Error("SCOPE_NOT_GRANTED"), { code: "SCOPE_NOT_GRANTED" }));
            const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Sao_Paulo";
            const r = await call(`/api/gcal/connect?trip=${encodeURIComponent(tripId || "")}`, { method: "POST", body: { code: resp.code, tz } });
            if (!r.ok) return reject(Object.assign(new Error(r.data.error || "GOOGLE"), { code: r.data.error || "" }));
            resolve(r.data);
          },
          error_callback: () => reject(Object.assign(new Error("CANCELLED"), { code: "CANCELLED" }))
        });
        client.requestCode();
      }, () => reject(Object.assign(new Error("GSI"), { code: "GSI" })));
    });
  }
  async function createMeet(payload) {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Sao_Paulo";
    let r = await call("/api/gcal/meet", { method: "POST", body: { ...payload, tz } });
    if (!r.ok && r.data.error === "GOOGLE_NOT_CONNECTED") {
      if (!r.data.clientId) throw Object.assign(new Error(errText("GOOGLE_NOT_CONFIGURED")), { code: "GOOGLE_NOT_CONFIGURED" });
      await requestGoogleCode(r.data, payload.tripId);
      r = await call("/api/gcal/meet", { method: "POST", body: { ...payload, tz } });
    }
    if (!r.ok) {
      const code = r.data.error || "";
      const msg = code === "GOOGLE_NOT_CONFIGURED" ? errText(code)
        : code === "MEET_PENDING" ? T("gcal.meet.pending", "O Google ainda está preparando a sala. Tente de novo em alguns segundos.")
        : T("gcal.meet.failed", "Não foi possível criar a sala do Meet agora.");
      throw Object.assign(new Error(msg), { code });
    }
    return r.data;
  }
  root.MyPlanGcalAuto = { render, createMeet, errText };
})(typeof window !== "undefined" ? window : globalThis);
