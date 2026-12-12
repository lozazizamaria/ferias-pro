/* ==========================================================================
   My Plan — v139: Super Admin edita o perfil completo de qualquer usuário
   e "entra como" o usuário com um clique (sessão de personificação de 2 h,
   com faixa fixa para voltar ao Super Admin). Vanilla JS, sem dependências.
   ========================================================================== */
(function () {
  "use strict";
  const t = (k, v) => (window.MyPlanI18n?.t ? window.MyPlanI18n.t(`ape.${k}`, v) : k);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ico = d => `<svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    edit: ico("<path d='M12 20h9'/><path d='M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z'/>"),
    login: ico("<path d='M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4'/><polyline points='10 17 15 12 10 7'/><line x1='15' y1='12' x2='3' y2='12'/>"),
    back: ico("<path d='M9 14 4 9l5-5'/><path d='M4 9h11a5 5 0 0 1 0 10h-3'/>"),
    close: ico("<path d='M18 6 6 18'/><path d='m6 6 12 12'/>")
  };
  const LANGS = [["pt-BR", "Português (Brasil)"], ["en-US", "English (US)"], ["es", "Español"], ["fr", "Français"], ["it", "Italiano"], ["de", "Deutsch"], ["zh-CN", "中文 (简体)"]];
  const RANKS = ["Soldado", "Cabo", "Taifeiro", "3º Sargento", "2º Sargento", "1º Sargento", "Subtenente", "Suboficial", "Cadete", "Aspirante", "Guarda-Marinha",
    "2º Tenente", "1º Tenente", "Capitão", "Capitão-Tenente", "Major", "Capitão de Corveta", "Tenente-Coronel", "Capitão de Fragata", "Coronel", "Capitão de Mar e Guerra",
    "General de Brigada", "Brigadeiro", "Contra-Almirante", "General de Divisão", "Major-Brigadeiro", "Vice-Almirante", "General de Exército", "Tenente-Brigadeiro", "Almirante de Esquadra"];

  async function call(url, method = "GET", body) {
    const res = await fetch(url, {
      method, credentials: "same-origin", cache: "no-store",
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined
    });
    let data = {};
    try { data = await res.json(); } catch {}
    if (!res.ok || data.ok === false) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }
  function toastMsg(m) {
    if (typeof window.toast === "function") window.toast(m);
    else if (window.MyPlanSaveFeedback?.toast) window.MyPlanSaveFeedback.toast(m);
    else alert(m);
  }
  function tzList(cur) {
    let list = [];
    try { list = Intl.supportedValuesOf ? Intl.supportedValuesOf("timeZone") : []; } catch {}
    if (!list.length) list = ["America/Sao_Paulo", "America/Manaus", "America/Fortaleza", "America/New_York", "Europe/Lisbon", "Europe/Madrid", "Europe/Paris", "Europe/Berlin", "Europe/Rome", "Asia/Shanghai", "UTC"];
    if (cur && !list.includes(cur)) list.unshift(cur);
    return list;
  }

  /* ---------- Entrar como usuário ---------- */
  async function impersonate(user) {
    if (!user?.id) return;
    if (!confirm(t("impConfirm", { name: user.name || user.email || user.id }))) return;
    try {
      await call(`/api/admin/users/${encodeURIComponent(user.id)}/impersonate`, "POST");
      try { sessionStorage.setItem("myplan-imp-return", "1"); } catch {}
      location.href = "/";
    } catch (err) { toastMsg(err.message || String(err)); }
  }
  async function stopImpersonation() {
    try {
      await call("/api/auth/impersonate/stop", "POST");
      location.href = "/";
    } catch (err) { toastMsg(err.message || String(err)); }
  }
  function renderBanner(user) {
    document.getElementById("mpImpBanner")?.remove();
    if (!user?.impersonatedBy) { document.body.classList.remove("mp-impersonating"); return; }
    const bar = document.createElement("div");
    bar.id = "mpImpBanner";
    bar.className = "mp-imp-banner";
    bar.setAttribute("role", "status");
    bar.innerHTML = `<span>${ICON.login} ${esc(t("impBanner", { name: user.displayName || user.name || "" }))}</span>
      <button type="button" class="btn small" id="mpImpStop">${ICON.back} ${esc(t("impStop"))}</button>`;
    document.body.prepend(bar);
    document.body.classList.add("mp-impersonating");
    bar.querySelector("#mpImpStop").onclick = stopImpersonation;
  }
  async function checkBanner() {
    try {
      const r = await fetch("/api/auth/me", { credentials: "same-origin", cache: "no-store" });
      if (!r.ok) return renderBanner(null);
      const d = await r.json();
      renderBanner(d?.user || null);
    } catch {}
  }

  /* ---------- Editar perfil completo ---------- */
  function dialogEl() {
    let dlg = document.getElementById("mpAdminProfileDialog");
    if (dlg) return dlg;
    dlg = document.createElement("dialog");
    dlg.id = "mpAdminProfileDialog";
    dlg.className = "admin-user-dialog mp-ape-dialog";
    document.body.appendChild(dlg);
    return dlg;
  }
  const field = (id, label, value, { type = "text", attrs = "", full = false } = {}) =>
    `<label class="mp-ape-field${full ? " full" : ""}"><span>${esc(label)}</span><input type="${type}" id="${id}" value="${esc(value ?? "")}" ${attrs}></label>`;
  const check = (id, label, on) => `<label class="mp-ape-check"><input type="checkbox" id="${id}" ${on ? "checked" : ""}><span>${esc(label)}</span></label>`;
  const select = (id, label, opts, cur) =>
    `<label class="mp-ape-field"><span>${esc(label)}</span><select id="${id}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(cur ?? "") ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;

  function formHtml(p) {
    const i18n = p.i18n || {};
    const nw = p.notify || { linked: false };
    const n = nw.notify || {};
    const tzs = tzList(p.timezone);
    return `
      <div class="modal-head">
        <h2>${ICON.edit} ${esc(t("title", { name: p.name || p.email }))}</h2>
        <button type="button" class="icon-btn modal-close" data-ape-close aria-label="${esc(t("close"))}">${ICON.close}</button>
      </div>
      <form id="mpApeForm" class="admin-detail-body mp-ape-form" novalidate>
        <fieldset><legend>${esc(t("secPersonal"))}</legend><div class="mp-ape-grid">
          ${field("apeName", t("name"), p.name, { attrs: 'maxlength="80" required' })}
          ${field("apeNickname", t("nickname"), p.nickname, { attrs: 'maxlength="40"' })}
          ${field("apeEmail", t("email"), p.email, { type: "email", attrs: 'maxlength="160" required' })}
          ${field("apeAge", t("age"), p.age, { type: "number", attrs: 'min="1" max="120"' })}
          ${field("apeDoc", t("doc"), p.doc, { attrs: 'maxlength="40"' })}
          ${field("apeAvatar", t("avatar"), p.avatar, { type: "url", attrs: 'placeholder="https://"', full: true })}
        </div></fieldset>
        <fieldset><legend>${esc(t("secContact"))}</legend><div class="mp-ape-grid">
          ${field("apeWaCountry", t("waCountry"), p.whatsappCountry || "+55", { attrs: 'maxlength="6"' })}
          ${field("apeWaNumber", t("waNumber"), p.whatsappNumber, { type: "tel", attrs: 'maxlength="20"' })}
          ${field("apeEmergency", t("emergency"), p.emergencyContact, { attrs: 'maxlength="120"', full: true })}
          ${field("apeCep", t("cep"), p.cep, { attrs: 'maxlength="20"' })}
          ${field("apeCity", t("city"), p.city, { attrs: 'maxlength="80"' })}
          ${field("apeState", t("state"), p.state, { attrs: 'maxlength="10"' })}
          ${field("apeAddress", t("address"), p.address, { attrs: 'maxlength="180"', full: true })}
        </div></fieldset>
        <fieldset><legend>${esc(t("secMilitary"))}</legend><div class="mp-ape-grid">
          ${check("apeMilitary", t("militaryProfile"), i18n.militaryProfile !== false)}
          ${field("apeRank", t("rank"), p.militaryRank, { attrs: 'list="apeRankList" maxlength="60"' })}
          <datalist id="apeRankList">${RANKS.map(r => `<option value="${esc(r)}">`).join("")}</datalist>
          ${field("apeWarName", t("warName"), p.militaryWarName, { attrs: 'maxlength="60"' })}
          ${field("apeOrg", t("org"), p.militaryOrg, { attrs: 'maxlength="120"' })}
        </div></fieldset>
        <fieldset><legend>${esc(t("secPrefs"))}</legend><div class="mp-ape-grid">
          ${select("apeLang", t("lang"), [["", t("langAuto")], ...LANGS], i18n.lang || "")}
          ${select("apeFirstDay", t("firstDay"), [["auto", t("firstDayAuto")], ["0", t("sunday")], ["1", t("monday")]], i18n.firstDayOfWeek || "auto")}
          ${select("apeTz", t("timezone"), [["", t("tzAuto")], ...tzs.map(z => [z, z])], p.timezone || "")}
        </div></fieldset>
        <fieldset><legend>${esc(t("secNotify"))}</legend>
          ${nw.linked ? `<p class="muted small">${esc(t("waLinked", { phone: nw.phone ? "+" + nw.phone : "-" }))}</p><div class="mp-ape-grid">
            ${check("apeNEnabled", t("nEnabled"), n.enabled)}
            ${check("apeNDaily", t("nDaily"), n.dailyOn)}
            ${field("apeNDailyTime", t("nDailyTime"), n.dailyTime || "08:00", { type: "time" })}
            ${field("apeNDueDays", t("nDueDays"), n.dueDays ?? 1, { type: "number", attrs: 'min="0" max="30"' })}
            ${check("apeNOverdue", t("nOverdue"), n.overdueOn)}
            ${check("apeNEvents", t("nEvents"), n.eventsOn)}
            ${field("apeNEventMin", t("nEventMin"), n.eventMinutes ?? 30, { type: "number", attrs: 'min="5" max="1440"' })}
            ${check("apeNFiles", t("nFiles"), n.eventFiles)}
          </div>` : `<p class="muted small">${esc(t("waNotLinked"))}</p>`}
        </fieldset>
        <fieldset><legend>${esc(t("secAccount"))}</legend><div class="mp-ape-grid">
          ${p.isSuperAdmin ? "" : check("apeDemo", t("demo"), p.isDemo)}
          ${field("apeNewPw", t("newPw"), "", { type: "password", attrs: 'autocomplete="new-password" minlength="8"' })}
          ${check("apeRevoke", t("revoke", { n: p.activeSessions || 0 }), false)}
        </div><p class="muted small">${esc(t("pwHint"))}</p></fieldset>
        <p class="auth-error" id="apeErr" hidden></p>
      </form>
      <div class="modal-actions">
        ${p.isSuperAdmin ? "" : `<button type="button" class="btn ghost" data-ape-imp>${ICON.login} ${esc(t("impersonate"))}</button>`}
        <button type="button" class="btn ghost" data-ape-close>${esc(t("cancel"))}</button>
        <button type="submit" class="btn primary" form="mpApeForm" id="apeSave">${esc(t("save"))}</button>
      </div>`;
  }

  function collect(dlg, p) {
    const v = id => dlg.querySelector(`#${id}`)?.value ?? "";
    const c = id => Boolean(dlg.querySelector(`#${id}`)?.checked);
    const body = {
      name: v("apeName").trim(), nickname: v("apeNickname").trim(), email: v("apeEmail").trim(), age: v("apeAge"), doc: v("apeDoc"),
      avatar: v("apeAvatar").trim(), whatsappCountry: v("apeWaCountry").trim(), whatsappNumber: v("apeWaNumber").trim(),
      emergencyContact: v("apeEmergency"), cep: v("apeCep"), city: v("apeCity"), state: v("apeState"), address: v("apeAddress"),
      militaryRank: v("apeRank"), militaryWarName: v("apeWarName"), militaryOrg: v("apeOrg"), timezone: v("apeTz"),
      i18n: { lang: v("apeLang"), firstDayOfWeek: v("apeFirstDay"), militaryProfile: c("apeMilitary") },
      revokeSessions: c("apeRevoke")
    };
    if (!p.isSuperAdmin) body.isDemo = c("apeDemo");
    if (v("apeNewPw")) body.newPassword = v("apeNewPw");
    if (p.notify?.linked) {
      body.notify = {
        enabled: c("apeNEnabled"), dailyOn: c("apeNDaily"), dailyTime: v("apeNDailyTime"), dueDays: v("apeNDueDays"),
        overdueOn: c("apeNOverdue"), eventsOn: c("apeNEvents"), eventMinutes: v("apeNEventMin"), eventFiles: c("apeNFiles"),
        ...(v("apeTz") ? { tz: v("apeTz") } : {})
      };
    }
    return body;
  }

  async function openEditor(userId, onSaved) {
    const dlg = dialogEl();
    dlg.innerHTML = `<div class="admin-detail-body"><p class="muted">${esc(t("loading"))}</p></div>`;
    if (!dlg.open) dlg.showModal();
    let p;
    try { p = (await call(`/api/admin/users/${encodeURIComponent(userId)}/profile`)).profile; }
    catch (err) { dlg.innerHTML = `<div class="admin-detail-body"><p class="auth-error">${esc(err.message)}</p><div class="modal-actions"><button type="button" class="btn ghost" data-ape-close>${esc(t("close"))}</button></div></div>`; dlg.querySelector("[data-ape-close]").onclick = () => dlg.close(); return; }
    dlg.innerHTML = formHtml(p);
    dlg.querySelectorAll("[data-ape-close]").forEach(b => { b.onclick = () => dlg.close(); });
    dlg.querySelector("[data-ape-imp]")?.addEventListener("click", () => impersonate(p));
    const form = dlg.querySelector("#mpApeForm");
    const err = dlg.querySelector("#apeErr");
    form.onsubmit = async e => {
      e.preventDefault();
      err.hidden = true;
      const btn = dlg.querySelector("#apeSave");
      btn.disabled = true;
      try {
        const r = await call(`/api/admin/users/${encodeURIComponent(userId)}/profile`, "PUT", collect(dlg, p));
        toastMsg(r.revoked ? t("savedRevoked", { n: r.revoked }) : t("saved"));
        dlg.close();
        if (typeof onSaved === "function") onSaved(r.profile);
      } catch (ex) {
        err.textContent = ex.message || String(ex);
        err.hidden = false;
        err.scrollIntoView({ block: "nearest" });
      } finally { btn.disabled = false; }
    };
  }

  window.MyPlanAdminProfile = { openEditor, impersonate, stopImpersonation, checkBanner, renderBanner, ICON };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", checkBanner);
  else checkBanner();
  window.addEventListener("myplan:langchange", checkBanner);
})();
