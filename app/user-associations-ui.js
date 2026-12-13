/* ==========================================================================
   Ziza — UI de Associação e Unificação de Usuários & Responsáveis (v95)
   Cobre os 5 pontos integrados:
   1. Configurações (Modo Profissional e Modo Pessoal)
   2. Modal de Convite / Compartilhamento (Prevenção na origem)
   3. Banner de Sugestão Proativa pós-aceite de convite (1 clique)
   4. Modal Rápido no Painel Admin (Compartilhamentos & Pessoas Conectadas)
   5. E-mails Secundários em Meu Perfil e Credenciais
   Ícones minimalistas outline (stroke-width="1.75") — zero emojis.
   ========================================================================== */
(function () {
  "use strict";

  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => window.MyPlanUtils?.esc
    ? window.MyPlanUtils.esc(s)
    : String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));

  const t = (key, fallback, vars) => {
    let s = window.MyPlanI18n?.t ? window.MyPlanI18n.t(key, fallback) : (fallback || key);
    if (s === key && fallback) s = fallback;
    if (vars && typeof vars === "object") {
      Object.entries(vars).forEach(([k, v]) => {
        s = s.replaceAll(`{${k}}`, String(v ?? ""));
      });
    }
    return s;
  };

  const SVG = {
    link2: `<svg class="mp-ico" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 17H7A5 5 0 0 1 7 7h2"/><path d="M15 7h2a5 5 0 1 1 0 10h-2"/><line x1="8" y1="12" x2="16" y2="12"/></svg>`,
    unlink: `<svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m18.84 12.25 1.72-1.71h-.02a5.004 5.004 0 0 0-.12-7.07 5.006 5.006 0 0 0-6.95 0l-1.72 1.71"/><path d="m5.17 11.75-1.71 1.71a5.004 5.004 0 0 0 .12 7.07 5.006 5.006 0 0 0 6.95 0l1.71-1.71"/><line x1="8" y1="2" x2="8" y2="5"/><line x1="2" y1="8" x2="5" y2="8"/><line x1="16" y1="19" x2="16" y2="22"/><line x1="19" y1="16" x2="22" y2="16"/></svg>`,
    users: `<svg class="mp-ico" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
    mail: `<svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>`,
    check: `<svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`,
    arrowRight: `<svg class="mp-ico" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>`,
    trash: `<svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`,
    sparkles: `<svg class="mp-ico" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/></svg>`
  };

  let hostHooks = {
    getActiveTrip: () => null,
    onTripMutated: async () => {},
    toast: (msg) => window.MyPlanUtils?.toast?.(msg)
  };

  let quickAssocCallback = null;

  function configure(hooks = {}) {
    hostHooks = { ...hostHooks, ...hooks };
  }

  /** Avisa o app e, se aberto pelo Admin, o próprio painel (sem empilhar callbacks). */
  async function notifyTripMutated(tripId, res) {
    await hostHooks.onTripMutated?.(tripId, res);
    try { quickAssocCallback?.(tripId, res); } catch {}
  }

  function toast(msg) {
    if (typeof hostHooks.toast === "function") hostHooks.toast(msg);
    else window.MyPlanUtils?.toast?.(msg);
  }

  function fmtDateShort(ts) {
    if (!ts) return "";
    try {
      return new Date(ts).toLocaleDateString(window.MyPlanI18n?.getLang?.() || "pt-BR", {
        day: "2-digit", month: "2-digit", year: "numeric"
      });
    } catch { return ""; }
  }

  function encodeCandVal(c) {
    return `${c.type}|${c.key}`;
  }

  function decodeCandVal(val) {
    const idx = String(val || "").indexOf("|");
    if (idx < 0) return { type: "local_responsible", key: String(val || "") };
    return { type: val.slice(0, idx), key: val.slice(idx + 1) };
  }

  function formatCandidateOption(c) {
    if (c.type === "local_responsible") {
      return `${c.name} (${t("assoc.badgeManual", "Manual")})`;
    }
    const emailPart = c.email ? ` • ${c.email}` : "";
    return `${c.name} (${t("assoc.badgeAccount", "Conta")}${emailPart})`;
  }

  function buildImpactSummaryHtml(targetName, impact) {
    const tpl = t(
      "assoc.impactSummary",
      "Serão unificados para {target}: {cards} cartões, {checklists} itens de checklist, {travels} viagens, {expenses} despesas e {actions} ações adotadas."
    );
    return tpl
      .replace("{target}", `<strong>${esc(targetName)}</strong>`)
      .replace("{cards}", `<code>${Number(impact?.cards || 0)}</code>`)
      .replace("{checklists}", `<code>${Number(impact?.checklists || 0)}</code>`)
      .replace("{travels}", `<code>${Number(impact?.travels || 0)}</code>`)
      .replace("{expenses}", `<code>${Number(impact?.expenses || 0)}</code>`)
      .replace("{actions}", `<code>${Number(impact?.actionsLog || 0)}</code>`);
  }

  /* ---------- Modal de Confirmação Nativo (<dialog>) ---------- */
  function confirmAssociationDialog({ sourceLabel, targetLabel, impactHtml, isAccountToAccount }) {
    return new Promise(resolve => {
      let dlg = $("#assocConfirmDialog");
      if (!dlg) {
        dlg = document.createElement("dialog");
        dlg.id = "assocConfirmDialog";
        dlg.className = "assoc-confirm-dialog";
        dlg.setAttribute("aria-labelledby", "assocConfirmTitle");
        document.body.appendChild(dlg);
      }
      dlg.innerHTML = `
        <form method="dialog" class="assoc-confirm-form">
          <div class="modal-head">
            <h2 id="assocConfirmTitle">${SVG.link2} ${esc(t("assoc.confirmTitle", "Confirmar Associação de Usuários"))}</h2>
            <button type="submit" value="cancel" class="icon-btn modal-close" aria-label="${esc(t("common.close", "Fechar"))}"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
          </div>
          <div class="assoc-confirm-body">
            <p class="assoc-confirm-pair">
              <span class="assoc-chip">${esc(sourceLabel)}</span>
              ${SVG.arrowRight}
              <span class="assoc-chip is-primary">${esc(targetLabel)}</span>
            </p>
            <div class="assoc-impact-box">${impactHtml}</div>
            ${isAccountToAccount ? `<p class="muted small" style="margin-top:8px">${esc(t("assoc.dualLoginNote", "Ambas as contas continuam podendo fazer login normalmente, atuando como uma única identidade unificada."))}</p>` : ""}
          </div>
          <div class="modal-actions">
            <button type="submit" value="cancel" class="btn ghost" autofocus>${esc(t("common.cancel", "Cancelar"))}</button>
            <button type="submit" value="confirm" class="btn primary">${SVG.check} ${esc(t("assoc.confirmBtn", "Confirmar Associação"))}</button>
          </div>
        </form>
      `;
      const onClose = () => {
        const val = dlg.returnValue;
        dlg.returnValue = "";
        dlg.removeEventListener("close", onClose);
        resolve(val === "confirm");
      };
      dlg.addEventListener("close", onClose);
      dlg.showModal();
    });
  }

  /* ==========================================================================
     PONTO 2.1 — Card em Configurações (Modo Profissional e Modo Pessoal)
     ========================================================================== */
  async function renderSettingsCard(hostEl, trip) {
    if (!hostEl) return;
    if (!trip || !trip.id) {
      hostEl.innerHTML = `<p class="muted small">${esc(t("assoc.selectProject", "Abra um planejamento para gerenciar associações de usuários."))}</p>`;
      return;
    }
    if (!window.FeriasApi?.isServer?.()) {
      hostEl.innerHTML = `<p class="muted small">${esc(t("assoc.requiresServer", "A associação de usuários sincronizada requer login no servidor."))}</p>`;
      return;
    }

    hostEl.innerHTML = `<p class="muted small">${esc(t("common.loading", "Carregando..."))}</p>`;
    try {
      const payload = await window.FeriasApi.getTripAssociations(trip.id);
      renderSettingsCardBody(hostEl, trip, payload);
    } catch (err) {
      hostEl.innerHTML = `<p class="muted small">${esc(err.message || t("assoc.loadError", "Não foi possível carregar associações."))}</p>`;
    }
  }

  function renderSettingsCardBody(hostEl, trip, payload, opts = {}) {
    const canManage = Boolean(payload?.canManage);
    const candidates = Array.isArray(payload?.candidates) ? payload.candidates : [];
    const associations = Array.isArray(payload?.associations) ? payload.associations : [];

    // v140: origem agrupada — responsáveis avulsos primeiro (o caso mais comum),
    // depois os de outros projetos do dono e, por fim, as contas.
    const optHtml = c => `<option value="${esc(encodeCandVal(c))}">${esc(formatCandidateOption(c))}</option>`;
    const grp = (label, list) => list.length ? `<optgroup label="${esc(label)}">${list.map(optHtml).join("")}</optgroup>` : "";
    const manualHere = candidates.filter(c => c.type === "local_responsible" && !c.otherProject);
    const manualOther = candidates.filter(c => c.type === "local_responsible" && c.otherProject);
    const accounts = candidates.filter(c => c.type === "account");
    const sourceOptions = grp(t("assoc.groupManual", "Responsáveis avulsos deste projeto"), manualHere)
      + grp(t("assoc.groupManualOther", "Responsáveis avulsos de outros projetos"), manualOther)
      + grp(t("assoc.groupAccounts", "Contas do projeto"), accounts);

    // Destino prioriza contas autenticadas no topo
    const targetOptions = grp(t("assoc.groupAccounts", "Contas do projeto"), accounts)
      + grp(t("assoc.groupManual", "Responsáveis avulsos deste projeto"), manualHere);

    const activeListHtml = associations.length
      ? associations.map(a => {
          const isAcct = a.linkedType === "account";
          const srcTxt = isAcct
            ? `${a.linkedName || String(a.linkedEmail || "").split("@")[0]}`
            : `${a.linkedName} (${t("assoc.badgeManual", "Manual")})`;
          const tgtTxt = a.primaryName || String(a.primaryEmail || "").split("@")[0];
          const sym = isAcct ? "↔" : "→";
          const snap = a.transferSnapshot || {};
          const snapParts = [];
          if (snap.cards) snapParts.push(`${snap.cards} ${t("assoc.lblCards", "cartões")}`);
          if (snap.travels) snapParts.push(`${snap.travels} ${t("assoc.lblTravels", "viagens")}`);
          if (snap.checklists) snapParts.push(`${snap.checklists} ${t("assoc.lblChecklists", "checklists")}`);
          if (snap.expenses) snapParts.push(`${snap.expenses} ${t("assoc.lblExpenses", "despesas")}`);
          return `<div class="assoc-active-row">
            <div class="assoc-active-info">
              <div class="assoc-active-pair">
                <span class="assoc-badge ${isAcct ? "is-account" : "is-manual"}">${esc(srcTxt)}</span>
                <span class="assoc-arrow" aria-hidden="true">${sym}</span>
                <strong class="assoc-target-name">${esc(tgtTxt)}</strong>
              </div>
              <div class="muted small">
                ${fmtDateShort(a.createdAt)}${snapParts.length ? ` · ${esc(snapParts.join(" · "))}` : ""}
              </div>
            </div>
            ${canManage ? `<button type="button" class="btn ghost small" data-assoc-unlink="${esc(a.id)}">${SVG.unlink} ${esc(t("assoc.unlink", "Desvincular"))}</button>` : ""}
          </div>`;
        }).join("")
      : `<p class="muted small" style="margin:6px 0">${esc(t("assoc.noActive", "Nenhuma associação ativa neste projeto."))}</p>`;

    hostEl.innerHTML = `
      <div class="assoc-panel">
        ${canManage ? `
          <div class="assoc-form-grid">
            <label class="assoc-field">
              <span>${esc(t("assoc.sourceLabel", "Usuário / Responsável a associar (Origem)"))}</span>
              <select class="assoc-sel-source">
                <option value="">— ${esc(t("assoc.chooseOrigin", "Selecione a origem"))} —</option>
                ${sourceOptions}
              </select>
            </label>
            <label class="assoc-field">
              <span>${esc(t("assoc.targetLabel", "Associar ao Usuário Principal (Destino)"))}</span>
              <select class="assoc-sel-target">
                <option value="">— ${esc(t("assoc.chooseTarget", "Selecione o destino principal"))} —</option>
                ${targetOptions}
              </select>
            </label>
          </div>
          <label class="assoc-checkbox-row" hidden>
            <input type="checkbox" class="assoc-chk-transfer" checked>
            <span>${esc(t("assoc.transferExisting", "Transferir também atribuições existentes do usuário secundário para o principal"))}</span>
          </label>
          <div class="assoc-preview-box" hidden></div>
          <div class="assoc-error-box auth-error" hidden></div>
          <div class="assoc-actions-row">
            <button type="button" class="btn ghost small assoc-btn-self" title="${esc(t("assoc.selfHint", "Define você como usuário principal do destino — tudo da origem passa a somar na sua conta unificada."))}">${SVG.users} ${esc(t("assoc.selfBtn", "Associar a mim mesmo"))}</button>
            <button type="button" class="btn primary small assoc-btn-submit" disabled>${SVG.link2} ${esc(t("assoc.submitBtn", "Associar Usuários"))}</button>
          </div>
        ` : `<p class="muted small">${esc(t("assoc.ownerOnlyHint", "Apenas o criador do projeto ou Super Admin pode criar ou desfazer associações."))}</p>`}

        <div class="assoc-active-section">
          <h4 class="assoc-subhead">${SVG.users} ${esc(t("assoc.activeListTitle", "Associações Ativas"))}</h4>
          <div class="assoc-active-list">${activeListHtml}</div>
        </div>
      </div>
    `;

    const selSrc = hostEl.querySelector(".assoc-sel-source");
    const selTgt = hostEl.querySelector(".assoc-sel-target");
    const chkRow = hostEl.querySelector(".assoc-checkbox-row");
    const chkTransfer = hostEl.querySelector(".assoc-chk-transfer");
    const previewBox = hostEl.querySelector(".assoc-preview-box");
    const errBox = hostEl.querySelector(".assoc-error-box");
    const btnSubmit = hostEl.querySelector(".assoc-btn-submit");
    const btnSelf = hostEl.querySelector(".assoc-btn-self");

    let latestPreview = null;

    /* "Associar a mim mesmo": escolhe automaticamente a MINHA conta como
       destino (reconhecendo todos os e-mails da identidade unificada). */
    const myCandidate = () => {
      const me = window.FeriasApi?.getUser?.();
      if (!me) return null;
      const mine = new Set([String(me.email || "").toLowerCase(), ...(Array.isArray(me.secondaryEmails) ? me.secondaryEmails.map(x => String((x && x.email) || x || "").toLowerCase()) : [])].filter(Boolean));
      return candidates.find(c => c.type === "account" && (
        String(c.key || "") === String(me.id || "")
        || mine.has(String(c.email || "").toLowerCase())
      )) || null;
    };

    const refreshPreview = async () => {
      if (!selSrc || !selTgt || !previewBox || !errBox || !btnSubmit) return;
      errBox.hidden = true;
      errBox.textContent = "";
      previewBox.hidden = true;
      latestPreview = null;
      btnSubmit.disabled = true;

      if (!selSrc.value || !selTgt.value) {
        if (chkRow) chkRow.hidden = true;
        return;
      }
      const src = decodeCandVal(selSrc.value);
      const tgt = decodeCandVal(selTgt.value);
      if (chkRow) chkRow.hidden = !(src.type === "account" && tgt.type === "account");

      try {
        const res = await window.FeriasApi.previewTripAssociation(trip.id, {
          sourceKey: src.key,
          sourceType: src.type,
          targetKey: tgt.key,
          targetType: tgt.type
        });
        latestPreview = res;
        previewBox.innerHTML = (res.swapped
          ? `<p class="assoc-swap-note small">${esc(t("assoc.swappedNote", "Como é a mesma pessoa, o nome que fica nos cartões é \"{name}\" (dono do projeto ou quem já tem apelido).").replace("{name}", res.target?.name || ""))}</p>`
          : "") + buildImpactSummaryHtml(res.target?.name || tgt.key, res.impact);
        previewBox.hidden = false;
        btnSubmit.disabled = false;
      } catch (err) {
        errBox.textContent = err.message || t("assoc.invalidPair", "Combinação inválida.");
        errBox.hidden = false;
      }
    };

    /* v140: a mesma pessoa nunca aparece como origem e destino ao mesmo tempo */
    const syncExclusion = () => {
      if (!selSrc || !selTgt) return;
      [...selSrc.options].forEach(o => { o.disabled = Boolean(o.value) && o.value === selTgt.value; });
      [...selTgt.options].forEach(o => { o.disabled = Boolean(o.value) && o.value === selSrc.value; });
      if (selSrc.value && selSrc.value === selTgt.value) selSrc.value = "";
    };
    const findOpt = (sel, pre) => {
      if (!sel || !pre || !pre.key) return null;
      const want = `${pre.type || "account"}|${pre.key}`.toLowerCase();
      return [...sel.options].find(o => o.value.toLowerCase() === want)
        || [...sel.options].find(o => o.value && o.value.toLowerCase().endsWith(`|${String(pre.key).toLowerCase()}`))
        || null;
    };
    if (canManage && selSrc && selTgt) {
      const tOpt = findOpt(selTgt, opts.preselectTarget);
      if (tOpt) selTgt.value = tOpt.value;
      const sOpt = findOpt(selSrc, opts.preselectSource);
      if (sOpt && sOpt.value !== selTgt.value) selSrc.value = sOpt.value;
      // Sem origem escolhida: sugere o responsável avulso mais parecido com o destino
      if (!selSrc.value && tOpt) {
        const tgtCand = candidates.find(c => encodeCandVal(c) === tOpt.value);
        const resolver = window.MyPlanIdentityResolver;
        const manualNames = candidates.filter(c => c.type === "local_responsible").map(c => c.name);
        const best = (resolver && tgtCand) ? resolver.findSimilarManualResponsibles(manualNames, {
          name: tgtCand.name, nickname: tgtCand.name, email: tgtCand.email
        })[0] : null;
        const bestCand = best ? candidates.find(c => c.type === "local_responsible" && c.name === best.name) : null;
        if (bestCand) selSrc.value = encodeCandVal(bestCand);
      }
      syncExclusion();
      if (selSrc.value && selTgt.value) refreshPreview();
    }

    if (selSrc) selSrc.onchange = () => { syncExclusion(); refreshPreview(); };
    if (selTgt) selTgt.onchange = () => { syncExclusion(); refreshPreview(); };
    if (btnSelf) {
      const me = myCandidate();
      if (!me) btnSelf.hidden = true;
      else btnSelf.onclick = () => {
        selTgt.value = encodeCandVal(me);
        if (selSrc && decodeCandVal(selSrc.value).key === me.key) selSrc.value = "";
        syncExclusion();
        if (!selSrc.value) {
          const first = [...selSrc.options].find(o => o.value && decodeCandVal(o.value).key !== me.key);
          if (first) selSrc.value = first.value;
        }
        refreshPreview();
      };
    }

    if (btnSubmit) {
      btnSubmit.onclick = async () => {
        if (!selSrc?.value || !selTgt?.value || !latestPreview) return;
        const src = decodeCandVal(selSrc.value);
        const tgt = decodeCandVal(selTgt.value);
        const isAcctToAcct = src.type === "account" && tgt.type === "account";
        const ok = await confirmAssociationDialog({
          sourceLabel: latestPreview.source?.name || src.key,
          targetLabel: latestPreview.target?.name || tgt.key,
          impactHtml: buildImpactSummaryHtml(latestPreview.target?.name || tgt.key, latestPreview.impact),
          isAccountToAccount: isAcctToAcct
        });
        if (!ok) return;
        btnSubmit.disabled = true;
        try {
          const r = await window.FeriasApi.createTripAssociation(trip.id, {
            sourceKey: src.key,
            sourceType: src.type,
            targetKey: tgt.key,
            targetType: tgt.type,
            transferExisting: isAcctToAcct ? Boolean(chkTransfer?.checked) : true
          });
          toast(t("assoc.successToast", "Usuários associados com sucesso!"));
          renderSettingsCardBody(hostEl, trip, r);
          await notifyTripMutated(trip.id, r);
        } catch (err) {
          toast(err.message || t("assoc.errorToast", "Erro ao associar usuários."));
          btnSubmit.disabled = false;
        }
      };
    }

    hostEl.querySelectorAll("[data-assoc-unlink]").forEach(btn => {
      btn.onclick = async () => {
        if (!confirm(t("assoc.confirmUnlink", "Desvincular estas contas? Nenhum dado será apagado."))) return;
        try {
          const r = await window.FeriasApi.deleteTripAssociation(trip.id, btn.dataset.assocUnlink);
          const u = r && r.undo;
          toast(u && u.available
            ? t("assoc.unlinkedRestoredToast", "Vínculo removido. Os cartões voltaram como eram antes da associação.")
              + (u.kept ? " " + t("assoc.unlinkedKeptToast", "{n} campo(s) editados depois foram mantidos.").replace("{n}", String(u.kept)) : "")
            : t("assoc.unlinkedToast", "Vínculo removido com segurança."));
          renderSettingsCardBody(hostEl, trip, r);
          await notifyTripMutated(trip.id, r);
        } catch (err) {
          toast(err.message || t("assoc.unlinkError", "Erro ao desvincular."));
        }
      };
    });
  }

  /* ==========================================================================
     PONTO 2.2 — Seletor Preventivo no Modal de Convite (#shareModal)
     ========================================================================== */
  function renderInviteMergeSelector(trip, emailInputEl, hostEl) {
    if (!hostEl) return;
    const resolver = window.MyPlanIdentityResolver;
    const manuals = resolver
      ? resolver.extractManualResponsibles(trip?.data || {}, trip?.participants || [], trip?.data?.userAssociations || [])
      : [];

    if (!manuals.length) {
      hostEl.hidden = true;
      hostEl.innerHTML = "";
      return;
    }

    hostEl.hidden = false;
    const renderOptions = (emailVal) => {
      const matches = resolver
        ? resolver.findSimilarManualResponsibles(manuals, { email: emailVal })
        : [];
      const bestName = matches.length ? matches[0].name : "";
      const ordered = bestName
        ? [bestName, ...manuals.filter(m => m !== bestName)]
        : manuals.slice();

      const sel = hostEl.querySelector("#sharePendingMergeSelect");
      const prevVal = sel ? sel.value : "";
      const optsHtml = `<option value="">— ${esc(t("assoc.inviteNone", "Não associar agora"))} —</option>` +
        ordered.map(nm => {
          const tag = nm === bestName && emailVal ? ` ★ ${t("assoc.suggested", "Sugerido")}` : "";
          return `<option value="${esc(nm)}">${esc(nm)}${esc(tag)}</option>`;
        }).join("");

      if (sel) {
        sel.innerHTML = optsHtml;
        if (prevVal && ordered.includes(prevVal)) sel.value = prevVal;
      } else {
        hostEl.innerHTML = `
          <label class="assoc-invite-field">
            <span>${SVG.link2} ${esc(t("assoc.inviteMergeLabel", "Associar a um responsável já existente? (opcional)"))}</span>
            <select id="sharePendingMergeSelect">${optsHtml}</select>
            <small class="muted">${esc(t("assoc.inviteMergeHint", "Ao aceitar o convite, cartões, viagens e checklists migram automaticamente sem criar duplicidade."))}</small>
          </label>
        `;
      }
    };

    renderOptions(emailInputEl?.value || "");
    if (emailInputEl && !emailInputEl.dataset.assocBound) {
      emailInputEl.dataset.assocBound = "1";
      emailInputEl.addEventListener("input", () => {
        if (!hostEl.hidden) renderOptions(emailInputEl.value || "");
      });
    }
  }

  /* ==========================================================================
     PONTO 2.3 — Banner de Sugestão Proativa Pós-Aceite de Convite
     ========================================================================== */
  function renderMergeSuggestionBanner(hostEl, trip) {
    if (!hostEl) return;
    const canManage = Boolean(trip?.canManageAssociations || trip?.role === "owner");
    const suggestions = Array.isArray(trip?.data?.pendingMergeSuggestions)
      ? trip.data.pendingMergeSuggestions.filter(s => s && !s.dismissed)
      : [];

    if (!canManage || !suggestions.length) {
      hostEl.hidden = true;
      hostEl.innerHTML = "";
      return;
    }

    const s = suggestions[0];
    const msg = t(
      "assoc.proactiveBannerText",
      "{user} entrou no projeto. Encontramos o responsável '{manual}' ({count} cartões). Deseja associá-los agora?",
      { user: s.targetName || s.targetEmail, manual: s.manualName, count: Number(s.cardsCount || 0) }
    );

    hostEl.hidden = false;
    hostEl.innerHTML = `
      <div class="assoc-proactive-banner" role="region" aria-label="${esc(t("assoc.proactiveTitle", "Sugestão de Associação"))}">
        <div class="assoc-proactive-text">
          ${SVG.sparkles}
          <span>${esc(msg)}</span>
        </div>
        <div class="assoc-proactive-actions">
          <button type="button" class="btn primary small" id="btnProactiveAssocAccept">${SVG.link2} ${esc(t("assoc.associateBtn", "Associar"))}</button>
          <button type="button" class="btn ghost small" id="btnProactiveAssocDismiss">${esc(t("assoc.ignoreBtn", "Ignorar"))}</button>
        </div>
      </div>
    `;

    const btnAcc = hostEl.querySelector("#btnProactiveAssocAccept");
    const btnDis = hostEl.querySelector("#btnProactiveAssocDismiss");
    if (btnAcc) {
      btnAcc.onclick = async () => {
        btnAcc.disabled = true;
        try {
          const r = await window.FeriasApi.createTripAssociation(trip.id, {
            sourceKey: s.manualName,
            sourceType: "local_responsible",
            targetKey: s.targetUserId || s.targetEmail,
            targetType: "account",
            transferExisting: true,
            trigger: "proactive_banner"
          });
          toast(t("assoc.successToast", "Usuários associados com sucesso!"));
          hostEl.hidden = true;
          await notifyTripMutated(trip.id, r);
        } catch (err) {
          toast(err.message || t("assoc.errorToast", "Erro ao associar usuários."));
          btnAcc.disabled = false;
        }
      };
    }
    if (btnDis) {
      btnDis.onclick = async () => {
        try {
          await window.FeriasApi.dismissMergeSuggestion(trip.id, s.id);
          s.dismissed = true;
          renderMergeSuggestionBanner(hostEl, trip);
        } catch (err) {
          toast(err.message || "Erro.");
        }
      };
    }
  }

  /* ==========================================================================
     PONTO 2.4 — Modal Rápido no Painel Admin (Compartilhamentos & Pessoas)
     ========================================================================== */
  async function openQuickAssociateModal({ tripId, preselectSourceKey = "", preselectSourceType = "account", preselectTargetKey = "", preselectTargetType = "account", ownedTrips = [], onAssociated } = {}) {
    let dlg = $("#quickAssocModal");
    if (!dlg) {
      dlg = document.createElement("dialog");
      dlg.id = "quickAssocModal";
      dlg.className = "assoc-quick-dialog";
      dlg.setAttribute("aria-labelledby", "quickAssocTitle");
      document.body.appendChild(dlg);
    }

    const availableTrips = (ownedTrips || []).filter(tr => tr && tr.id);
    let selectedTripId = tripId || availableTrips[0]?.id || "";
    if (!selectedTripId) {
      toast(t("assoc.noOwnedProject", "Nenhum planejamento próprio disponível para associação."));
      return;
    }

    dlg.innerHTML = `
      <div class="modal-head">
        <h2 id="quickAssocTitle">${SVG.link2} ${esc(t("assoc.quickTitle", "Associar Usuário / Responsável"))}</h2>
        <button type="button" class="icon-btn modal-close" id="btnCloseQuickAssoc" aria-label="${esc(t("common.close", "Fechar"))}"><svg class="mp-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
      </div>
      ${availableTrips.length > 1 && !tripId ? `
        <label class="assoc-field" style="margin-bottom:10px">
          <span>${esc(t("assoc.selectProjectLabel", "Planejamento"))}</span>
          <select id="quickAssocTripSel">
            ${availableTrips.map(tr => `<option value="${esc(tr.id)}"${tr.id === selectedTripId ? " selected" : ""}>${esc(tr.name)}</option>`).join("")}
          </select>
        </label>` : ""}
      <div id="quickAssocHost" class="assoc-quick-host"><p class="muted small">${esc(t("common.loading", "Carregando..."))}</p></div>
    `;

    const closeBtn = dlg.querySelector("#btnCloseQuickAssoc");
    if (closeBtn) closeBtn.onclick = () => dlg.close();
    dlg.addEventListener("close", () => { quickAssocCallback = null; }, { once: true });

    const loadTripPayload = async (tid) => {
      const host = dlg.querySelector("#quickAssocHost");
      if (!host) return;
      host.innerHTML = `<p class="muted small">${esc(t("common.loading", "Carregando..."))}</p>`;
      try {
        const payload = await window.FeriasApi.getTripAssociations(tid);
        // v140: a linha clicada no Admin é o DESTINO (usuário principal); a origem
        // fica livre (ou com a sugestão mais parecida), nunca a mesma pessoa.
        renderSettingsCardBody(host, { id: tid }, payload, {
          preselectTarget: preselectTargetKey ? { key: preselectTargetKey, type: preselectTargetType } : null,
          preselectSource: preselectSourceKey ? { key: preselectSourceKey, type: preselectSourceType } : null
        });
        // Hook extra de callback quando completar
        quickAssocCallback = onAssociated || null;
      } catch (err) {
        host.innerHTML = `<p class="muted small">${esc(err.message || "Erro ao carregar.")}</p>`;
      }
    };

    const tripSel = dlg.querySelector("#quickAssocTripSel");
    if (tripSel) {
      tripSel.onchange = () => {
        selectedTripId = tripSel.value;
        loadTripPayload(selectedTripId);
      };
    }

    dlg.showModal();
    await loadTripPayload(selectedTripId);
  }

  /* ==========================================================================
     PONTO 2.5 — E-mails Secundários em Meu Perfil e Credenciais (#profileModal)
     ========================================================================== */
  async function renderProfileSecondaryEmails(hostEl) {
    if (!hostEl) return;
    if (!window.FeriasApi?.isServer?.()) {
      hostEl.innerHTML = `<p class="muted small">${esc(t("assoc.requiresServer", "Requer login no servidor."))}</p>`;
      return;
    }

    try {
      const data = await window.FeriasApi.getSecondaryEmails();
      renderProfileSecondaryEmailsBody(hostEl, data);
    } catch (err) {
      hostEl.innerHTML = `<p class="muted small">${esc(err.message || "Erro ao carregar e-mails.")}</p>`;
    }
  }

  function renderProfileSecondaryEmailsBody(hostEl, data, lastTokenInfo = null) {
    const primary = data?.primaryEmail || window.FeriasApi?.getUser?.()?.email || "";
    const list = Array.isArray(data?.secondaryEmails) ? data.secondaryEmails : [];

    const itemsHtml = list.map(se => `
      <div class="assoc-email-row">
        <div class="assoc-email-info">
          ${SVG.mail}
          <span>${esc(se.email)}</span>
          <span class="assoc-badge ${se.verified ? "is-verified" : "is-pending"}">
            ${se.verified ? esc(t("assoc.emailVerified", "Confirmado")) : esc(t("assoc.emailPending", "Aguardando confirmação"))}
          </span>
        </div>
        <button type="button" class="btn ghost small" data-sec-email-rem="${esc(se.email)}" title="${esc(t("common.remove", "Remover"))}">${SVG.trash}</button>
      </div>
    `).join("");

    const hasPending = list.some(se => !se.verified);

    /* Conta unificada: e-mails que pertencem a outras contas do mesmo grupo.
       Aparecem sempre, mesmo quando o vínculo foi criado pela outra conta. */
    const linked = Array.isArray(data?.linkedAccounts) ? data.linkedAccounts : [];
    const extraEmails = (Array.isArray(data?.groupEmails) ? data.groupEmails : [])
      .filter(em => !linked.some(a => a.email === em));
    const groupNick = String(data?.groupNickname || "").trim();
    const linkedHtml = (linked.length || extraEmails.length) ? `
      <div class="assoc-group-box">
        <p class="muted small" style="margin:0 0 6px">${esc(t("assoc.groupTitle", "Contas vinculadas a esta identidade (tudo se soma e qualquer login administra):"))}</p>
        ${linked.map(a => `
          <div class="assoc-email-row is-linked">
            <div class="assoc-email-info">
              ${SVG.link2}
              <span>${esc(a.email)}</span>
              <span class="assoc-badge is-verified">${esc(a.displayName || a.name || "")}</span>
            </div>
          </div>`).join("")}
        ${extraEmails.map(em => `
          <div class="assoc-email-row is-linked">
            <div class="assoc-email-info">${SVG.mail}<span>${esc(em)}</span>
              <span class="assoc-badge is-verified">${esc(t("assoc.emailVerified", "Confirmado"))}</span></div>
          </div>`).join("")}
        ${groupNick ? `<p class="muted small" style="margin:6px 0 0">${esc(t("assoc.groupNick", "Apelido compartilhado:"))} <strong>${esc(groupNick)}</strong></p>` : ""}
      </div>` : "";

    hostEl.innerHTML = `
      <div class="assoc-emails-panel">
        <div class="assoc-email-row is-primary">
          <div class="assoc-email-info">
            ${SVG.mail}
            <strong>${esc(primary)}</strong>
            <span class="assoc-badge is-primary">${esc(t("assoc.emailPrimary", "Principal"))}</span>
          </div>
        </div>
        ${itemsHtml}
        ${linkedHtml}
        <div class="key-input-row" style="margin-top:8px">
          <input type="email" id="profSecEmailInput" placeholder="${esc(t("assoc.secEmailPlaceholder", "ex: corporativo@empresa.com"))}">
          <button type="button" class="btn primary small" id="btnProfAddSecEmail">${SVG.link2} ${esc(t("assoc.addSecEmailBtn", "Adicionar"))}</button>
        </div>
        ${hasPending ? `
          <div class="assoc-verify-box" style="margin-top:8px">
            <p class="muted small" style="margin:0 0 6px">${esc(t("assoc.verifyCodeHint", "Cole o código enviado por e-mail para confirmar seu e-mail secundário:"))}</p>
            ${lastTokenInfo?.verificationToken ? `<p class="muted small" style="margin:0 0 6px"><code>${esc(lastTokenInfo.verificationToken)}</code></p>` : ""}
            <div class="key-input-row">
              <input type="text" id="profSecEmailTokenInput" placeholder="${esc(t("assoc.verifyCodePlaceholder", "Código de confirmação"))}">
              <button type="button" class="btn ghost small" id="btnProfConfirmSecEmail">${SVG.check} ${esc(t("assoc.confirmCodeBtn", "Confirmar"))}</button>
            </div>
          </div>
        ` : ""}
        <p class="muted small" style="margin-top:6px">${esc(t("assoc.secEmailNote", "Convites enviados para qualquer e-mail confirmado reconhecem automaticamente sua identidade, sem criar duplicidade."))}</p>
      </div>
    `;

    const btnAdd = hostEl.querySelector("#btnProfAddSecEmail");
    const inp = hostEl.querySelector("#profSecEmailInput");
    if (btnAdd && inp) {
      btnAdd.onclick = async () => {
        const email = inp.value.trim();
        if (!email) return;
        btnAdd.disabled = true;
        try {
          const r = await window.FeriasApi.addSecondaryEmail(email);
          toast(r.emailStatus?.status === "sent"
            ? t("assoc.secEmailSent", "E-mail de confirmação enviado!")
            : t("assoc.secEmailAdded", "E-mail adicionado! Use o código de confirmação para validar."));
          renderProfileSecondaryEmailsBody(hostEl, { ...data, primaryEmail: primary, secondaryEmails: r.secondaryEmails }, r);
        } catch (err) {
          toast(err.message || "Erro ao adicionar e-mail.");
          btnAdd.disabled = false;
        }
      };
    }

    const btnConfirm = hostEl.querySelector("#btnProfConfirmSecEmail");
    const inpTok = hostEl.querySelector("#profSecEmailTokenInput");
    if (btnConfirm && inpTok) {
      btnConfirm.onclick = async () => {
        const token = inpTok.value.trim();
        if (!token) return;
        btnConfirm.disabled = true;
        try {
          const r = await window.FeriasApi.confirmSecondaryEmail(token);
          toast(t("assoc.secEmailConfirmed", "E-mail secundário confirmado com sucesso!"));
          renderProfileSecondaryEmails(hostEl);
        } catch (err) {
          toast(err.message || "Código inválido.");
          btnConfirm.disabled = false;
        }
      };
    }

    hostEl.querySelectorAll("[data-sec-email-rem]").forEach(btn => {
      btn.onclick = async () => {
        if (!confirm(t("assoc.confirmRemoveSecEmail", "Remover este e-mail secundário da sua conta?"))) return;
        try {
          const r = await window.FeriasApi.removeSecondaryEmail(btn.dataset.secEmailRem);
          toast(t("assoc.secEmailRemoved", "E-mail secundário removido."));
          renderProfileSecondaryEmailsBody(hostEl, { ...data, primaryEmail: primary, secondaryEmails: r.secondaryEmails || [] });
        } catch (err) {
          toast(err.message || "Erro ao remover e-mail.");
        }
      };
    });
  }

  window.MyPlanUserAssociationsUI = {
    configure,
    renderSettingsCard,
    renderInviteMergeSelector,
    renderMergeSuggestionBanner,
    openQuickAssociateModal,
    renderProfileSecondaryEmails
  };
})();
