/* ==========================================================================
   Ziza — Copiloto WhatsApp (v126)
   - Meu Perfil & Credenciais: vincular o próprio WhatsApp (DDI pesquisável,
     pré-selecionado pelo idioma) com código OTP de 6 dígitos.
   - Configurações do projeto: Chip WhatsApp exclusivo (QR Code com polling a
     cada 3 s, respostas com IA, criação automática de cartões, telefones
     permitidos).
   - Super Admin: conexão do número oficial (instância master).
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
  const SVG = (inner, sz = 16) => `<svg class="mp-ico" viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  const ICO = {
    chat: '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
    chip: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M9 7h6v6H9z"/><path d="M12 17h.01"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    unlink: '<path d="M18.84 12.25 20.6 10.5a5 5 0 0 0-7.07-7.07l-1.77 1.76"/><path d="m5.17 11.75-1.76 1.76a5 5 0 0 0 7.07 7.07l1.76-1.77"/><path d="M8 2v3"/><path d="M2 8h3"/><path d="M16 22v-3"/><path d="M22 16h-3"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>',
    plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
    external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>'
  };
  const LANG_ISO = { "pt-BR": "BR", "en-US": "US", es: "ES", fr: "FR", it: "IT", de: "DE", "zh-CN": "CN" };
  const LANG_DIAL = { "pt-BR": "+55", "en-US": "+1", es: "+34", fr: "+33", it: "+39", de: "+49", "zh-CN": "+86" };

  const lang = () => root.MyPlanI18n?.getLang?.() || doc.documentElement.lang || "en-US";
  async function call(url, opts = {}) {
    const res = await root.fetch(url, {
      method: opts.method || "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: { ...(opts.body ? { "Content-Type": "application/json" } : {}), "X-MyPlan-Lang": lang() },
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    let data = null;
    try { data = await res.json(); } catch {}
    return { ok: res.ok, status: res.status, data: data || {} };
  }
  function toast(text) {
    if (typeof root.toast === "function") return root.toast(text);
    if (root.MyPlanUtils?.toast) return root.MyPlanUtils.toast(text);
  }
  function errorText(code, extra = {}) {
    const map = {
      WA_NOT_CONFIGURED: T("wa.err.notConfigured", "O Copiloto WhatsApp ainda não foi ativado neste servidor."),
      INVALID_PHONE: T("wa.err.invalidPhone", "Número inválido. Confira o DDI e o número completo."),
      PHONE_IN_USE: T("wa.err.phoneInUse", "Este número já está vinculado a outra conta."),
      SAME_AS_MASTER: T("wa.err.sameAsMaster", "Este é o número oficial do Ziza. Vincule o seu WhatsApp pessoal, um número diferente do oficial."),
      RATE_LIMIT: T("wa.err.rateLimit", "Muitas tentativas. Aguarde alguns minutos e tente de novo."),
      OTP_NONE: T("wa.err.otpNone", "Peça um novo código primeiro."),
      OTP_EXPIRED: T("wa.err.otpExpired", "O código expirou. Peça um novo código."),
      OTP_INVALID: T("wa.err.otpInvalid", "Código incorreto. Tentativas restantes: {n}.", { n: extra.attemptsLeft ?? "-" }),
      OTP_LOCKED: T("wa.err.otpLocked", "Tentativas esgotadas. Peça um novo código."),
      SEND_FAILED: T("wa.err.sendFailed", "Não foi possível enviar a mensagem pelo WhatsApp agora. Tente novamente mais tarde."),
      NOT_OWNER: T("wa.err.notOwner", "Apenas o dono do projeto pode configurar o chip."),
      EVOLUTION_ERROR: T("wa.err.evolution", "O servidor do WhatsApp não respondeu. Tente novamente em instantes.")
    };
    return map[code] || T("wa.err.generic", "Não foi possível concluir. Tente novamente.");
  }

  /* ======================= Seletor de país (DDI) ======================= */
  function countryList() {
    const base = root.FeriasCountries?.COUNTRIES || [{ dial: "+55", iso: "BR", name: "Brasil" }];
    let dn = null;
    try { dn = new Intl.DisplayNames([lang()], { type: "region" }); } catch {}
    const rows = base.map(c => ({ ...c, label: (dn && c.iso && dn.of(c.iso)) || c.name }));
    if (!rows.some(r => r.iso === "US")) rows.push({ dial: "+1", iso: "US", label: (dn && dn.of("US")) || "United States" });
    if (!rows.some(r => r.iso === "CN")) rows.push({ dial: "+86", iso: "CN", label: (dn && dn.of("CN")) || "China" });
    return rows.sort((a, b) => a.label.localeCompare(b.label, lang()));
  }
  function defaultCountry(list) {
    const iso = LANG_ISO[lang()] || "US";
    return list.find(c => c.iso === iso) || list.find(c => c.dial === (LANG_DIAL[lang()] || "+1")) || list[0];
  }

  function countryPicker(host, onPick) {
    const list = countryList();
    let current = defaultCountry(list);
    host.innerHTML = `
      <div class="wa-cp">
        <button type="button" class="wa-cp-btn" aria-haspopup="listbox" aria-expanded="false">
          <span class="wa-cp-cur"></span>${SVG(ICO.chevron, 14)}
        </button>
        <div class="wa-cp-pop" hidden>
          <label class="wa-cp-search">${SVG(ICO.search, 14)}<input type="search" placeholder="${esc(T("wa.country.search", "Buscar país ou DDI"))}" aria-label="${esc(T("wa.country.search", "Buscar país ou DDI"))}"></label>
          <ul class="wa-cp-list" role="listbox"></ul>
        </div>
      </div>`;
    const btn = host.querySelector(".wa-cp-btn");
    const pop = host.querySelector(".wa-cp-pop");
    const input = host.querySelector("input");
    const ul = host.querySelector(".wa-cp-list");
    const paintCur = () => { host.querySelector(".wa-cp-cur").textContent = `${current.dial} ${current.label}`; };
    const renderList = q => {
      const s = String(q || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
      const hits = list.filter(c => !s || `${c.label} ${c.name} ${c.dial} ${c.iso}`.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").includes(s)).slice(0, 80);
      ul.innerHTML = hits.length
        ? hits.map(c => `<li role="option" tabindex="-1" data-iso="${esc(c.iso)}" data-dial="${esc(c.dial)}" aria-selected="${c === current}"><span>${esc(c.label)}</span><b>${esc(c.dial)}</b></li>`).join("")
        : `<li class="wa-cp-empty">${esc(T("wa.country.none", "Nenhum país encontrado"))}</li>`;
    };
    const close = () => { pop.hidden = true; btn.setAttribute("aria-expanded", "false"); };
    btn.addEventListener("click", () => {
      const open = pop.hidden;
      pop.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
      if (open) { input.value = ""; renderList(""); setTimeout(() => input.focus(), 0); }
    });
    input.addEventListener("input", () => renderList(input.value));
    input.addEventListener("keydown", e => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); btn.focus(); }
      if (e.key === "Enter") { e.preventDefault(); ul.querySelector("li[data-iso]")?.click(); }
    });
    ul.addEventListener("click", e => {
      const li = e.target.closest("li[data-iso]");
      if (!li) return;
      current = list.find(c => c.iso === li.dataset.iso && c.dial === li.dataset.dial) || current;
      paintCur();
      close();
      onPick && onPick(current);
    });
    doc.addEventListener("click", e => { if (!host.contains(e.target)) close(); });
    paintCur();
    return { get: () => current };
  }

  /* ======================= Perfil: Copiloto Central ======================= */
  const prof = { status: null, timer: null, picker: null };

  function ensureProfileSection() {
    const form = doc.getElementById("profileForm");
    if (!form || doc.getElementById("profWaCopilotDetails")) return;
    const det = doc.createElement("details");
    det.className = "help-details wa-prof";
    det.id = "profWaCopilotDetails";
    det.style.marginTop = "14px";
    det.innerHTML = `<summary>${SVG(ICO.chat, 15)} <span class="wa-prof-title"></span></summary><div class="wa-prof-body" id="waProfBody"></div>`;
    const anchor = doc.getElementById("profSecondaryEmailsDetails");
    if (anchor && anchor.parentNode === form) form.insertBefore(det, anchor);
    else form.insertBefore(det, form.querySelector(".modal-actions"));
    det.querySelector(".wa-prof-title").textContent = T("wa.title", "Copiloto WhatsApp");
    det.addEventListener("toggle", () => { if (det.open) loadProfile(); });
  }

  async function loadProfile() {
    const body = doc.getElementById("waProfBody");
    if (!body) return;
    if (!prof.status) body.innerHTML = `<p class="muted small">${esc(T("wa.loading", "Carregando..."))}</p>`;
    const r = await call("/api/whatsapp/status");
    if (!r.ok) { body.innerHTML = `<p class="muted small">${esc(T("wa.err.generic", "Não foi possível concluir. Tente novamente."))}</p>`; return; }
    prof.status = r.data;
    renderProfile();
  }

  /* v138: passo a passo visual e curto da conexão */
  function stepsHtml(cur, steps, titleKey, titleFb) {
    return `<p class="nv-steps-title">${esc(T(titleKey, titleFb))}</p>
      <ol class="nv-steps${cur === 0 ? " is-guide" : ""}">${steps.map(([b, d], i) => {
        const n = i + 1;
        const cls = n < cur ? " is-done" : n === cur ? " is-now" : "";
        return `<li class="nv-step${cls}"><span class="nv-step-n">${n < cur ? SVG(ICO.check, 14) : n}</span><div><b>${esc(b)}</b><span>${esc(d)}</span></div></li>`;
      }).join("")}</ol>`;
  }
  function linkSteps(cur) {
    return stepsHtml(cur, [
      [T("wa.step.s1t", "Digite seu número"), T("wa.step.s1", "Escolha o país e digite seu WhatsApp com DDD. Toque em Enviar código.")],
      [T("wa.step.s2t", "Confirme o código"), T("wa.step.s2", "Ele chega em segundos no seu WhatsApp. Digite os 6 números aqui.")],
      [T("wa.step.s3t", "Pronto: é só conversar"), T("wa.step.s3", "Mande texto, áudio ou foto para o Ziza e ative os avisos.")]
    ], "wa.step.title", "Conecte em 1 minuto");
  }
  function examplesHtml() {
    const ex = [T("wa.step.ex1", "Cria um cartão: reunião amanhã às 10h"), T("wa.step.ex2", "O que vence esta semana?"), T("wa.step.ex3", "Manda o calendário anual em imagem")];
    return `<p class="nv-steps-title">${esc(T("wa.step.tryTitle", "Experimente mandar"))}</p><div class="nv-examples">${ex.map(x => `<span class="nv-example">${esc(x)}</span>`).join("")}</div>`;
  }

  function renderProfile() {
    const body = doc.getElementById("waProfBody");
    const st = prof.status;
    if (!body || !st) return;
    clearInterval(prof.timer);
    const intro = `<p class="muted small wa-intro">${esc(T("wa.intro", "Converse com seus projetos Pessoal e Profissional pelo WhatsApp: texto, áudio, imagem ou PDF. A IA lista projetos, faz resumos, busca e cria cartões."))}</p>`;
    const usage = `<div class="wa-usage">
        <span>${esc(T("wa.freeUsage", "Interações grátis: {used} de {limit}", { used: st.free.used, limit: st.free.limit }))}</span>
        <span>${esc(T("wa.costs", "Depois: texto {text} créditos, mídia {media} créditos", { text: st.costs.text, media: st.costs.media }))}</span>
      </div>`;
    let html = intro;
    if (!st.configured) {
      html += `<div class="wa-note">${SVG(ICO.alert, 15)}<span>${esc(T("wa.err.notConfigured", "O Copiloto WhatsApp ainda não foi ativado neste servidor."))}</span></div>`;
    } else if (st.link) {
      const wa = st.masterNumber ? `https://wa.me/${st.masterNumber.replace(/\D/g, "")}` : "";
      html += `<div class="wa-linked">
          <span class="wa-badge ok">${SVG(ICO.check, 13)} ${esc(T("wa.linked", "Vinculado"))}</span>
          <b class="wa-num">${esc(st.link.e164)}</b>
        </div>
        ${examplesHtml()}
        ${usage}
        <div class="wa-row">
          ${wa ? `<a class="btn wa-pill small" href="${esc(wa)}" target="_blank" rel="noopener">${SVG(ICO.external, 14)} ${esc(T("wa.openChat", "Abrir conversa no WhatsApp"))}</a>` : ""}
          <button type="button" class="btn ghost small" data-wa="unlink">${SVG(ICO.unlink, 14)} ${esc(T("wa.unlink", "Desvincular"))}</button>
        </div>
        ${notifyHtml(st)}`;
    } else if (st.pending) {
      html += linkSteps(2);
      html += `<p class="small">${esc(T("wa.codeSent", "Enviamos um código de 6 dígitos para {phone} no WhatsApp.", { phone: st.pending.e164 }))}</p>
        <div class="wa-row">
          <input type="text" class="wa-otp" id="waOtpInput" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="\\d{6}" placeholder="000000" aria-label="${esc(T("wa.codeLabel", "Código de verificação"))}">
          <button type="button" class="btn primary small" data-wa="verify">${SVG(ICO.check, 14)} ${esc(T("wa.verify", "Confirmar"))}</button>
        </div>
        <p class="muted small" id="waOtpExpiry"></p>
        <div class="wa-row">
          <button type="button" class="link-btn small" data-wa="resend">${esc(T("wa.resend", "Reenviar código"))}</button>
          <button type="button" class="link-btn small" data-wa="change">${esc(T("wa.changeNumber", "Trocar número"))}</button>
        </div>`;
    } else {
      html += linkSteps(1);
      html += `<label class="wa-label">${esc(T("wa.phoneLabel", "Seu número de WhatsApp"))}</label>
        <div class="wa-phone-row">
          <div class="wa-cp-host" id="waCpHost"></div>
          <input type="tel" id="waPhoneInput" autocomplete="tel-national" placeholder="${esc(T("wa.phonePlaceholder", "Número com código de área"))}" aria-label="${esc(T("wa.phoneLabel", "Seu número de WhatsApp"))}">
        </div>
        <div class="wa-row">
          <button type="button" class="btn primary small" data-wa="send">${SVG(ICO.send, 14)} ${esc(T("wa.sendCode", "Enviar código"))}</button>
        </div>
        ${usage}`;
      if (!st.masterConnected) html += `<div class="wa-note">${SVG(ICO.alert, 15)}<span>${esc(T("wa.masterOffline", "O número oficial do Ziza está desconectado no momento. O envio do código pode falhar."))}</span></div>`;
      else if (st.masterNumber) html += `<p class="muted small" style="margin:0">${esc(T("wa.useOtherNumber", "O código chega pelo número oficial {phone}. Informe aqui o seu WhatsApp pessoal, diferente dele.", { phone: st.masterNumber }))}</p>`;
    }
    html += `<div class="wa-err" id="waProfErr" hidden></div>`;
    if (st.isSuperAdmin) {
      html += `<div class="wa-admin">
          <b>${esc(T("wa.admin.title", "Número oficial do SaaS (Super Admin)"))}</b>
          <span class="muted small">${esc(st.masterConnected ? T("wa.admin.connected", "Conectado: {phone}", { phone: st.masterNumber || "-" }) : T("wa.admin.disconnected", "Desconectado. Leia o QR Code com o WhatsApp do número oficial."))}</span>
          <button type="button" class="btn ghost small" data-wa="master">${SVG(ICO.qr, 14)} ${esc(T("wa.admin.connect", "Conectar número oficial"))}</button>
        </div>`;
    }
    body.innerHTML = html;
    if (doc.getElementById("waNfPeople")) refreshPeopleVisibility();
    if (doc.getElementById("waCpHost")) {
      prof.picker = countryPicker(doc.getElementById("waCpHost"));
      const profDial = doc.getElementById("prof-waCountry")?.value;
      const profNum = doc.getElementById("prof-waNumber")?.value;
      const input = doc.getElementById("waPhoneInput");
      if (input && profNum && profDial === prof.picker.get().dial) input.value = profNum;
    }
    if (st.pending) {
      const tick = () => {
        const el = doc.getElementById("waOtpExpiry");
        if (!el) return clearInterval(prof.timer);
        const s = Math.max(0, Math.round((st.pending.expiresAt - Date.now()) / 1000));
        el.textContent = s > 0 ? T("wa.expiresIn", "O código expira em {time}.", { time: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` }) : T("wa.err.otpExpired", "O código expirou. Peça um novo código.");
      };
      tick();
      prof.timer = setInterval(tick, 1000);
      setTimeout(() => doc.getElementById("waOtpInput")?.focus(), 0);
    }
  }

  /* v136: notificações proativas pelo WhatsApp */
  function tzList(cur) {
    let list = [];
    try { list = Intl.supportedValuesOf ? Intl.supportedValuesOf("timeZone") : []; } catch {}
    if (!list.length) list = ["America/Sao_Paulo", "America/Manaus", "America/New_York", "Europe/Lisbon", "Europe/Madrid", "Europe/Paris", "Europe/Berlin", "Europe/Rome", "Asia/Shanghai", "UTC"];
    if (cur && !list.includes(cur)) list.unshift(cur);
    return list;
  }
  function notifyHtml(st) {
    const n = st.notify;
    if (!n) return "";
    const projects = Array.isArray(st.projects) ? st.projects : [];
    const sel = new Set(n.projects || []);
    const tz = n.tz || (Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Sao_Paulo");
    const toggle = (id, on, title, hint) => `<label class="wa-toggle"><input type="checkbox" id="${id}" ${on ? "checked" : ""}><span><b>${esc(title)}</b>${hint ? `<small class="muted">${esc(hint)}</small>` : ""}</span></label>`;
    return `<div class="wa-notify" id="waNotify">
        <b class="wa-notify-h">${SVG(ICO.bell, 15)} ${esc(T("wa.nf.title", "Notificações pelo WhatsApp"))}</b>
        <p class="muted small" style="margin:0">${esc(T("wa.nf.desc", "O Ziza manda mensagens automáticas para o seu WhatsApp, com links e anexos dos cartões."))}</p>
        ${toggle("waNfOn", n.enabled, T("wa.nf.enable", "Ativar notificações"), "")}
        <fieldset class="wa-nf-body" ${n.enabled ? "" : "disabled"}>
          <div class="wa-nf-row">${toggle("waNfDaily", n.dailyOn, T("wa.nf.daily", "Resumo diário"), T("wa.nf.dailyHint", "Hoje, prazos, atrasados e amanhã."))}
            <label class="wa-nf-field"><span>${esc(T("wa.nf.time", "Horário"))}</span><input type="time" id="waNfTime" value="${esc(n.dailyTime || "08:00")}"></label></div>
          <div class="wa-nf-row"><span class="wa-nf-lbl">${esc(T("wa.nf.due", "Avisar prazo com antecedência de (dias)"))}</span>
            <input type="number" id="waNfDue" min="0" max="30" value="${Number(n.dueDays) || 0}" aria-label="${esc(T("wa.nf.due", "Avisar prazo com antecedência de (dias)"))}"></div>
          ${toggle("waNfOverdue", n.overdueOn, T("wa.nf.overdue", "Incluir cartões atrasados"), "")}
          <div class="wa-nf-row">${toggle("waNfEvents", n.eventsOn, T("wa.nf.events", "Lembrete antes de eventos com horário"), T("wa.nf.eventsHint", "Reuniões, voos, embarques: vai o link do cartão e o local ou link da reunião."))}
            <label class="wa-nf-field"><span>${esc(T("wa.nf.minutes", "Minutos antes"))}</span><input type="number" id="waNfMin" min="5" max="1440" value="${Number(n.eventMinutes) || 30}"></label></div>
          ${toggle("waNfFiles", n.eventFiles, T("wa.nf.files", "Enviar anexos do cartão junto com o lembrete"), T("wa.nf.filesHint", "Ex.: cartão de embarque, ingresso, pauta da reunião (até 3 arquivos)."))}
          <label class="wa-nf-field wide"><span>${esc(T("wa.nf.tz", "Fuso horário"))}</span><select id="waNfTz">${tzList(tz).map(z => `<option value="${esc(z)}" ${z === tz ? "selected" : ""}>${esc(z)}</option>`).join("")}</select></label>
          <div class="wa-nf-projects">
            <span class="wa-nf-lbl">${esc(T("wa.nf.projects", "Projetos"))}</span>
            ${toggle("waNfAll", !sel.size, T("wa.nf.allProjects", "Todos os meus projetos"), "")}
            <div class="wa-nf-list" ${sel.size ? "" : "hidden"}>${projects.map(p => `<label class="wa-nf-proj"><input type="checkbox" data-nf-proj="${esc(p.id)}" ${sel.has(p.id) ? "checked" : ""}><span>${esc(p.title)}</span></label>`).join("")}</div>
          </div>
          ${peopleHtml(st, n, toggle)}
        </fieldset>
        <div class="wa-row wa-end"><button type="button" class="btn primary small" data-wa="nf-save">${SVG(ICO.check, 14)} ${esc(T("wa.nf.save", "Salvar notificações"))}</button></div>
      </div>`;
  }
  /* v199: filtro de responsáveis do resumo diário (todos / só eu / escolher) */
  const normName = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
  function peopleIndex(st) {
    const map = new Map();
    (Array.isArray(st.projects) ? st.projects : []).forEach(p => (Array.isArray(p.people) ? p.people : []).forEach(name => {
      const k = normName(name);
      if (!k) return;
      if (!map.has(k)) map.set(k, { name, projects: new Set() });
      map.get(k).projects.add(p.id);
    }));
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }
  function peopleHtml(st, n, toggle) {
    const mode = ["me", "custom"].includes(n.people) ? n.people : "all";
    const people = peopleIndex(st);
    const me = new Set([...(st.meTokens || []), ...(n.meNames || []).map(normName)]);
    const chosen = new Set((n.peopleNames || []).map(normName));
    const extra = (n.peopleNames || []).filter(x => !people.some(p => normName(p.name) === normName(x)));
    const radio = (v, label) => `<label class="wa-nf-radio"><input type="radio" name="waNfPeople" value="${v}" ${mode === v ? "checked" : ""}><span>${esc(label)}</span></label>`;
    const row = (name, attr, on, projs, gone) => `<label class="wa-nf-proj" data-nf-pprojs="${esc([...(projs || [])].join(" "))}"><input type="checkbox" ${attr}="${esc(name)}" ${on ? "checked" : ""}><span>${esc(name)}${gone ? ` <small class="muted">${esc(T("wa.nf.pGone", "sem cartões no momento"))}</small>` : ""}</span></label>`;
    return `<div class="wa-nf-people" id="waNfPeople">
        <span class="wa-nf-lbl">${esc(T("wa.nf.people", "Responsáveis"))}</span>
        <div class="wa-nf-radios">${radio("all", T("wa.nf.pAll", "Todos os responsáveis"))}${radio("me", T("wa.nf.pMe", "Só eu"))}${radio("custom", T("wa.nf.pCustom", "Escolher"))}</div>
        <div class="wa-nf-ppane" data-nf-pane="me" ${mode === "me" ? "" : "hidden"}>
          <small class="muted">${esc(T("wa.nf.pMeHint", "Marque os nomes que são você nos cartões (seu nome, apelido e e-mail já contam)."))}</small>
          <div class="wa-nf-list">${people.map(p => row(p.name, "data-nf-me", me.has(normName(p.name)), p.projects)).join("") || `<small class="muted">${esc(T("wa.nf.pNone", "Nenhum responsável nos cartões destes projetos."))}</small>`}</div>
        </div>
        <div class="wa-nf-ppane" data-nf-pane="custom" ${mode === "custom" ? "" : "hidden"}>
          <div class="wa-row"><button type="button" class="btn ghost small" data-wa="nf-pall">${esc(T("wa.nf.pSelAll", "Selecionar todos"))}</button><button type="button" class="btn ghost small" data-wa="nf-pnone">${esc(T("wa.nf.pClear", "Limpar"))}</button></div>
          <div class="wa-nf-list">${people.map(p => row(p.name, "data-nf-person", chosen.has(normName(p.name)), p.projects)).join("")}${extra.map(x => row(x, "data-nf-person", true, null, true)).join("")}${!people.length && !extra.length ? `<small class="muted">${esc(T("wa.nf.pNone", "Nenhum responsável nos cartões destes projetos."))}</small>` : ""}</div>
        </div>
        <div class="wa-nf-ppane" data-nf-pane="opts" ${mode === "all" ? "hidden" : ""}>
          ${toggle("waNfUnassigned", n.unassigned !== false, T("wa.nf.pUnassigned", "Incluir cartões sem responsável"), "")}
          ${toggle("waNfPeopleRem", n.peopleReminders !== false, T("wa.nf.pReminders", "Aplicar também aos lembretes de eventos"), "")}
        </div>
      </div>`;
  }
  /** Mostra só as pessoas dos projetos marcados (quando não é "Todos os meus projetos"). */
  function refreshPeopleVisibility() {
    const all = doc.getElementById("waNfAll")?.checked;
    const sel = new Set([...doc.querySelectorAll("#waNotify [data-nf-proj]:checked")].map(el => el.dataset.nfProj));
    doc.querySelectorAll("#waNfPeople [data-nf-pprojs]").forEach(l => {
      const ps = l.dataset.nfPprojs.split(" ").filter(Boolean);
      l.hidden = !all && ps.length > 0 && !ps.some(id => sel.has(id));
    });
  }
  function refreshPeopleMode() {
    const mode = doc.querySelector('#waNfPeople input[name="waNfPeople"]:checked')?.value || "all";
    doc.querySelectorAll("#waNfPeople [data-nf-pane]").forEach(p => {
      const k = p.dataset.nfPane;
      p.hidden = k === "opts" ? mode === "all" : k !== mode;
    });
  }
  async function saveNotify(btn) {
    const v = id => doc.getElementById(id);
    const all = v("waNfAll")?.checked;
    const body = {
      enabled: Boolean(v("waNfOn")?.checked), dailyOn: Boolean(v("waNfDaily")?.checked), dailyTime: v("waNfTime")?.value || "08:00",
      dueDays: Number(v("waNfDue")?.value) || 0, overdueOn: Boolean(v("waNfOverdue")?.checked), eventsOn: Boolean(v("waNfEvents")?.checked),
      eventMinutes: Number(v("waNfMin")?.value) || 30, eventFiles: Boolean(v("waNfFiles")?.checked), tz: v("waNfTz")?.value || "",
      projects: all ? [] : [...doc.querySelectorAll("#waNotify [data-nf-proj]:checked")].map(el => el.dataset.nfProj),
      people: doc.querySelector('#waNfPeople input[name="waNfPeople"]:checked')?.value || "all",
      peopleNames: [...doc.querySelectorAll("#waNfPeople [data-nf-person]:checked")].map(el => el.dataset.nfPerson),
      meNames: [...doc.querySelectorAll("#waNfPeople [data-nf-me]:checked")].map(el => el.dataset.nfMe),
      unassigned: Boolean(v("waNfUnassigned")?.checked), peopleReminders: Boolean(v("waNfPeopleRem")?.checked)
    };
    if (body.people === "custom" && !body.peopleNames.length) return showProfErr(T("wa.nf.pPick", "Escolha pelo menos um responsável ou volte para Todos."));
    btn.disabled = true;
    const r = await call("/api/whatsapp/notify", { method: "PUT", body });
    btn.disabled = false;
    if (!r.ok) return showProfErr(errorText(r.data.code));
    prof.status = r.data;
    renderProfile();
    toast(T("wa.nf.saved", "Notificações salvas."));
  }

  function showProfErr(text) {
    const el = doc.getElementById("waProfErr");
    if (!el) return;
    el.hidden = !text;
    el.textContent = text || "";
    if (text) { try { el.scrollIntoView({ behavior: "smooth", block: "center" }); } catch {} }
  }

  async function onProfileAction(action, btn) {
    showProfErr("");
    if (action === "send" || action === "resend") {
      let payload;
      if (action === "send") {
        const num = doc.getElementById("waPhoneInput")?.value || "";
        if (!num.trim()) return showProfErr(errorText("INVALID_PHONE"));
        payload = { dial: prof.picker?.get().dial || "", number: num };
      } else {
        payload = { phone: prof.status?.pending?.e164 || "" };
      }
      btn.disabled = true;
      const r = await call("/api/whatsapp/request-otp", { method: "POST", body: payload });
      btn.disabled = false;
      if (!r.ok) return showProfErr(errorText(r.data.code, r.data));
      prof.status = { ...prof.status, pending: { e164: r.data.e164, expiresAt: r.data.expiresAt } };
      renderProfile();
      toast(T("wa.codeSentToast", "Código enviado pelo WhatsApp."));
    } else if (action === "verify") {
      const code = (doc.getElementById("waOtpInput")?.value || "").replace(/\D/g, "");
      if (code.length !== 6) return showProfErr(T("wa.err.codeLength", "Digite os 6 dígitos do código."));
      btn.disabled = true;
      const r = await call("/api/whatsapp/verify-otp", { method: "POST", body: { code } });
      btn.disabled = false;
      if (!r.ok) {
        if (r.data.code === "OTP_EXPIRED" || r.data.code === "OTP_NONE") { prof.status = { ...prof.status, pending: null }; renderProfile(); }
        return showProfErr(errorText(r.data.code, r.data));
      }
      prof.status = r.data;
      renderProfile();
      toast(T("wa.linkedToast", "WhatsApp vinculado com sucesso."));
    } else if (action === "change") {
      prof.status = { ...prof.status, pending: null };
      renderProfile();
    } else if (action === "unlink") {
      if (!root.confirm(T("wa.unlinkConfirm", "Desvincular este WhatsApp da sua conta?"))) return;
      const r = await call("/api/whatsapp/link", { method: "DELETE" });
      if (!r.ok) return showProfErr(errorText(r.data.code));
      prof.status = r.data;
      renderProfile();
    } else if (action === "master") {
      openChipModal({ master: true });
    } else if (action === "nf-pall" || action === "nf-pnone") {
      doc.querySelectorAll("#waNfPeople [data-nf-person]").forEach(cb => { if (!cb.closest("label")?.hidden) cb.checked = action === "nf-pall"; });
    } else if (action === "nf-save") {
      saveNotify(btn);
    }
  }

  /* ======================= Chip exclusivo por projeto ======================= */
  const chip = { dlg: null, timer: null, tripId: "", master: false, data: null, phones: [], busy: false };

  function ensureChipCards() {
    for (const id of ["proE2cPanel", "personalE2cPanel"]) {
      const panel = doc.getElementById(id);
      if (!panel || panel.nextElementSibling?.classList.contains("wa-chip-card")) continue;
      const card = doc.createElement("div");
      card.className = "e2c-card wa-chip-card";
      card.innerHTML = `<div class="e2c-head"><strong>${SVG(ICO.chip, 15)} <span data-wa-t="chipTitle"></span></strong></div>
        <p class="muted small" style="margin:0" data-wa-t="chipDesc"></p>
        <div class="wa-row"><button type="button" class="btn wa-pill small" data-wa-chip-open>${SVG(ICO.qr, 14)} <span data-wa-t="chipOpen"></span></button></div>`;
      panel.insertAdjacentElement("afterend", card);
    }
    paintChipCards();
  }
  function paintChipCards() {
    const map = {
      chipTitle: T("wa.chip.title", "Chip WhatsApp exclusivo do projeto"),
      chipDesc: T("wa.chip.desc", "Conecte um número dedicado a este projeto. As mensagens recebidas (texto, áudio, imagem ou PDF) ficam presas a ele e podem virar cartões automaticamente."),
      chipOpen: T("wa.chip.open", "Configurar chip")
    };
    doc.querySelectorAll("[data-wa-t]").forEach(el => { el.textContent = map[el.dataset.waT] || ""; });
  }

  function chipDialog() {
    if (chip.dlg) return chip.dlg;
    const dlg = doc.createElement("dialog");
    dlg.id = "waChipModal";
    dlg.className = "wa-chip-modal";
    dlg.innerHTML = `<div class="modal-head"><h2 class="wa-chip-h"></h2><button type="button" class="icon-btn modal-close" data-wa-x aria-label="${esc(T("wa.close", "Fechar"))}">${SVG(ICO.close, 14)}</button></div><div class="wa-chip-body"></div>`;
    doc.body.appendChild(dlg);
    dlg.addEventListener("close", () => {
      clearInterval(chip.timer);
      chip.timer = null;
      if (chip.master && doc.getElementById("profWaCopilotDetails")?.open) loadProfile();
    });
    dlg.addEventListener("click", e => {
      if (e.target.closest("[data-wa-x]")) return dlg.close();
      const b = e.target.closest("[data-wa-c]");
      if (b) onChipAction(b.dataset.waC, b);
    });
    chip.dlg = dlg;
    return dlg;
  }
  const chipUrl = () => (chip.master ? "/api/admin/whatsapp/master" : `/api/whatsapp/instances/${encodeURIComponent(chip.tripId)}`);

  async function openChipModal({ master = false } = {}) {
    chip.master = master;
    if (!master) {
      const trip = root.MyPlanHubCore?.getActiveTrip?.();
      if (!trip || !trip.id) return toast(T("wa.chip.noProject", "Abra um projeto primeiro."));
      if (trip.role && trip.role !== "owner") return toast(errorText("NOT_OWNER"));
      chip.tripId = trip.id;
    }
    const dlg = chipDialog();
    dlg.querySelector(".wa-chip-h").innerHTML = `${SVG(master ? ICO.qr : ICO.chip, 16)} ${esc(master ? T("wa.admin.title", "Número oficial do SaaS (Super Admin)") : T("wa.chip.title", "Chip WhatsApp exclusivo do projeto"))}`;
    dlg.querySelector(".wa-chip-body").innerHTML = `<p class="muted small">${esc(T("wa.loading", "Carregando..."))}</p>`;
    if (!dlg.open) dlg.showModal();
    await refreshChip();
  }

  async function refreshChip() {
    const r = await call(chipUrl());
    if (!chip.dlg?.open) return;
    if (!r.ok) { renderChipError(errorText(r.data.code)); return; }
    chip.data = r.data;
    chip.phones = (r.data.instance?.settings?.allowedPhones || []).slice();
    renderChip();
  }
  function renderChipError(text) {
    const body = chip.dlg?.querySelector(".wa-chip-body");
    if (body) body.innerHTML = `<div class="wa-note">${SVG(ICO.alert, 15)}<span>${esc(text)}</span></div>`;
  }

  function startPolling() {
    if (chip.timer) return;
    chip.timer = setInterval(async () => {
      if (!chip.dlg?.open) { clearInterval(chip.timer); chip.timer = null; return; }
      const r = await call(chipUrl());
      if (!r.ok || !chip.dlg?.open) return;
      const before = chip.data?.instance?.status;
      chip.data = r.data;
      const inst = r.data.instance;
      if (inst?.status === "open") {
        clearInterval(chip.timer);
        chip.timer = null;
        chip.phones = (inst.settings?.allowedPhones || []).slice();
        if (before !== "open") toast(T("wa.chip.connectedToast", "WhatsApp conectado."));
        renderChip();
      } else {
        const img = chip.dlg.querySelector(".wa-qr img");
        if (img && inst?.qr && img.getAttribute("src") !== inst.qr) img.setAttribute("src", inst.qr);
        else if (!img) renderChip();
      }
    }, 3000);
  }

  function statusLabel(s) {
    return {
      open: T("wa.st.open", "Conectado"), qr: T("wa.st.qr", "Aguardando leitura do QR Code"),
      connecting: T("wa.st.connecting", "Conectando..."), close: T("wa.st.close", "Desconectado"), missing: T("wa.st.close", "Desconectado")
    }[s] || s;
  }

  function renderChip() {
    const body = chip.dlg?.querySelector(".wa-chip-body");
    const d = chip.data;
    if (!body || !d) return;
    const inst = d.instance;
    let html = "";
    if (!d.configured) {
      html = `<div class="wa-note">${SVG(ICO.alert, 15)}<span>${esc(T("wa.err.notConfigured", "O Copiloto WhatsApp ainda não foi ativado neste servidor."))}</span></div>`;
    } else if (!inst || inst.status === "missing") {
      html = `<p class="small">${esc(chip.master ? T("wa.admin.help", "Conecte o número oficial do Ziza. É por ele que os usuários recebem o código e conversam com o Copiloto Central.") : T("wa.chip.desc", "Conecte um número dedicado a este projeto. As mensagens recebidas (texto, áudio, imagem ou PDF) ficam presas a ele e podem virar cartões automaticamente."))}</p>
        ${!chip.master && !d.chipEnabled ? `<p class="muted small">${esc(T("wa.chip.addon", "Recurso pago: incluído nos planos Pro e Team ou como add-on."))}</p>` : ""}
        <div class="wa-note subtle">${SVG(ICO.alert, 15)}<span>${esc(T("wa.chip.risk", "Use um número dedicado. A conexão usa o protocolo do WhatsApp Web (não oficial) e o WhatsApp pode restringir números que enviam mensagens em massa."))}</span></div>
        <div class="wa-row"><button type="button" class="btn primary small" data-wa-c="connect">${SVG(ICO.qr, 14)} ${esc(T("wa.chip.connect", "Conectar número"))}</button></div>`;
    } else if (inst.status !== "open") {
      html = `<div class="wa-qr-wrap">
          <div class="wa-qr">${inst.qr ? `<img alt="${esc(T("wa.chip.qrAlt", "QR Code do WhatsApp"))}" src="${esc(inst.qr)}">` : `<span class="muted small">${esc(T("wa.loading", "Carregando..."))}</span>`}</div>
          <div class="wa-qr-steps">${stepsHtml(0, [
            [T("wa.step.q1t", "Abra o WhatsApp"), T("wa.chip.step1", "Abra o WhatsApp no celular do número que será usado.")],
            [T("wa.step.q2t", "Aparelhos conectados"), T("wa.chip.step2", "Toque em Configurações > Aparelhos conectados > Conectar um aparelho.")],
            [T("wa.step.q3t", "Leia o QR Code"), T("wa.chip.step3", "Aponte a câmera para este QR Code.")],
            [T("wa.step.q4t", "Aguarde \"Conectado\""), T("wa.step.q4", "Esta janela atualiza sozinha. O QR Code se renova se expirar.")]
          ], "wa.step.qTitle", "Conecte em 4 passos")}</div>
        </div>
        <p class="wa-status"><span class="wa-dot"></span>${esc(statusLabel(inst.status))}</p>
        <div class="wa-row"><button type="button" class="btn ghost small" data-wa-c="remove">${SVG(ICO.trash, 14)} ${esc(T("wa.chip.cancel", "Cancelar conexão"))}</button></div>`;
      startPolling();
    } else {
      html = `<div class="wa-linked"><span class="wa-badge ok">${SVG(ICO.check, 13)} ${esc(statusLabel("open"))}</span><b class="wa-num">${esc(inst.phone || "")}</b></div>`;
      if (!chip.master) {
        const s = inst.settings || {};
        html += `<div class="wa-toggles">
            <label class="wa-toggle"><input type="checkbox" id="waChipAi" ${s.aiReplies ? "checked" : ""}><span><b>${esc(T("wa.chip.aiReplies", "Respostas com IA"))}</b><small class="muted">${esc(T("wa.chip.aiRepliesHint", "A IA responde, resume o projeto e busca cartões. Consome créditos de IA."))}</small></span></label>
            <label class="wa-toggle"><input type="checkbox" id="waChipAuto" ${s.autoCards ? "checked" : ""}><span><b>${esc(T("wa.chip.autoCards", "Criação automática de cartões"))}</b><small class="muted">${esc(T("wa.chip.autoCardsHint", "Cada pedido recebido vira um cartão na primeira lista do quadro, com o anexo."))}</small></span></label>
          </div>
          <label class="wa-label">${esc(T("wa.chip.allowed", "Telefones permitidos"))}</label>
          <p class="muted small" style="margin:0 0 6px">${esc(T("wa.chip.allowedHint", "Se a lista ficar vazia, só membros do projeto com WhatsApp vinculado podem enviar."))}</p>
          <div class="wa-phones">${chip.phones.map((p, i) => `<span class="wa-phone-chip">${esc(p)}<button type="button" data-wa-c="rm-phone" data-i="${i}" aria-label="${esc(T("wa.chip.removePhone", "Remover telefone"))}">${SVG(ICO.close, 12)}</button></span>`).join("") || `<span class="muted small">${esc(T("wa.chip.noPhones", "Nenhum telefone na lista."))}</span>`}</div>
          <div class="wa-row">
            <input type="tel" id="waChipPhone" placeholder="+55 61 99999-8888" aria-label="${esc(T("wa.chip.addPhone", "Adicionar telefone"))}">
            <button type="button" class="btn ghost small" data-wa-c="add-phone">${SVG(ICO.plus, 14)} ${esc(T("wa.chip.addPhone", "Adicionar telefone"))}</button>
          </div>
          <div class="wa-row wa-end">
            <button type="button" class="btn ghost small" data-wa-c="remove">${SVG(ICO.unlink, 14)} ${esc(T("wa.chip.disconnect", "Desconectar número"))}</button>
            <button type="button" class="btn primary small" data-wa-c="save">${SVG(ICO.check, 14)} ${esc(T("wa.chip.save", "Salvar configurações"))}</button>
          </div>`;
      } else {
        html += `<div class="wa-row wa-end"><button type="button" class="btn ghost small" data-wa-c="remove">${SVG(ICO.unlink, 14)} ${esc(T("wa.chip.disconnect", "Desconectar número"))}</button></div>`;
      }
    }
    html += `<div class="wa-err" id="waChipErr" hidden></div>`;
    body.innerHTML = html;
    const phoneInput = doc.getElementById("waChipPhone");
    if (phoneInput) phoneInput.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); onChipAction("add-phone"); } });
  }
  function chipErr(text) {
    const el = doc.getElementById("waChipErr");
    if (el) { el.hidden = !text; el.textContent = text || ""; }
  }

  async function onChipAction(action, btn) {
    if (chip.busy) return;
    chipErr("");
    if (action === "add-phone") {
      const inp = doc.getElementById("waChipPhone");
      const raw = String(inp?.value || "").trim();
      const digits = raw.replace(/\D/g, "");
      if (!/^\+|^00/.test(raw) || digits.replace(/^00/, "").length < 7 || digits.replace(/^00/, "").length > 15) return chipErr(T("wa.chip.phoneFormat", "Use o formato internacional com DDI, por exemplo +55 61 99999-8888."));
      const e164 = `+${digits.replace(/^00/, "")}`;
      if (!chip.phones.includes(e164)) chip.phones.push(e164);
      renderChip();
      return;
    }
    if (action === "rm-phone") {
      chip.phones.splice(Number(btn.dataset.i), 1);
      renderChip();
      return;
    }
    chip.busy = true;
    if (btn) btn.disabled = true;
    try {
      if (action === "connect") {
        const r = await call(chipUrl(), { method: "POST" });
        if (!r.ok) return chipErr(r.status === 402 ? T("wa.chip.addon", "Recurso pago: incluído nos planos Pro e Team ou como add-on.") : errorText(r.data.code));
        chip.data = { ...chip.data, instance: r.data.instance };
        renderChip();
      } else if (action === "save") {
        const r = await call(`${chipUrl()}/settings`, {
          method: "PUT",
          body: { aiReplies: Boolean(doc.getElementById("waChipAi")?.checked), autoCards: Boolean(doc.getElementById("waChipAuto")?.checked), allowedPhones: chip.phones }
        });
        if (!r.ok) return chipErr(errorText(r.data.code));
        chip.data = { ...chip.data, instance: r.data.instance };
        toast(T("wa.chip.saved", "Configurações do chip salvas."));
      } else if (action === "remove") {
        if (!root.confirm(T("wa.chip.removeConfirm", "Desconectar este número do WhatsApp?"))) return;
        const r = await call(chipUrl(), { method: "DELETE" });
        if (!r.ok) return chipErr(errorText(r.data.code));
        clearInterval(chip.timer);
        chip.timer = null;
        chip.data = { ...chip.data, instance: chip.master ? r.data.instance : null };
        renderChip();
        if (chip.master) loadProfile();
      }
    } finally {
      chip.busy = false;
      if (btn && btn.isConnected) btn.disabled = false;
    }
  }

  /* ======================= Boot ======================= */
  function boot() {
    ensureProfileSection();
    ensureChipCards();
    doc.addEventListener("click", e => {
      const p = e.target.closest("#waProfBody [data-wa]");
      if (p) { e.preventDefault(); onProfileAction(p.dataset.wa, p); return; }
      if (e.target.closest("[data-wa-chip-open]")) { e.preventDefault(); openChipModal(); }
    });
    doc.addEventListener("change", e => {
      const id = e.target && e.target.id;
      if (id === "waNfOn") { const fs = doc.querySelector("#waNotify .wa-nf-body"); if (fs) fs.disabled = !e.target.checked; }
      if (id === "waNfAll") { const l = doc.querySelector("#waNotify .wa-nf-list"); if (l) l.hidden = e.target.checked; refreshPeopleVisibility(); }
      if (e.target?.dataset?.nfProj) refreshPeopleVisibility();
      if (e.target?.name === "waNfPeople") refreshPeopleMode();
    });
    doc.addEventListener("keydown", e => {
      if (e.key === "Enter" && e.target && e.target.id === "waOtpInput") { e.preventDefault(); doc.querySelector('#waProfBody [data-wa="verify"]')?.click(); }
      if (e.key === "Enter" && e.target && e.target.id === "waPhoneInput") { e.preventDefault(); doc.querySelector('#waProfBody [data-wa="send"]')?.click(); }
    });
    const relabel = () => {
      const tt = doc.querySelector("#profWaCopilotDetails .wa-prof-title");
      if (tt) tt.textContent = T("wa.title", "Copiloto WhatsApp");
      paintChipCards();
      if (prof.status) renderProfile();
      if (chip.dlg?.open && chip.data) renderChip();
    };
    if (root.MyPlanI18n?.onChange) root.MyPlanI18n.onChange(relabel);
    else root.addEventListener("myplan:langchange", relabel);
    const profileDlg = doc.getElementById("profileModal");
    if (profileDlg) profileDlg.addEventListener("close", () => clearInterval(prof.timer));
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", boot);
  else boot();

  root.MyPlanWhatsApp = { openChipModal, reloadProfile: loadProfile };
})(typeof window !== "undefined" ? window : globalThis);
